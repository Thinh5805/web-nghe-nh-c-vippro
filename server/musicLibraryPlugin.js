import fs from 'node:fs';
import path from 'node:path';

const AUDIO_EXTS = new Set(['.m4a', '.mp3', '.flac', '.wav', '.ogg', '.aac', '.webm']);
const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

const MIME_BY_EXT = {
  '.m4a': 'audio/mp4',
  '.mp3': 'audio/mpeg',
  '.flac': 'audio/flac',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.aac': 'audio/aac',
  '.webm': 'audio/webm'
};

// Curated retro VHS shell & CRT bounce light palettes cycled across albums
const VHS_PALETTES = [
  {
    shellColor: '#221c29',
    labelBg: '#f4e9ec',
    labelStripe: '#e11d48',
    glowColor: '#fb7185',
    glowRgb: [0.95, 0.36, 0.52]
  },
  {
    shellColor: '#19252b',
    labelBg: '#e4f2f7',
    labelStripe: '#0284c7',
    glowColor: '#38bdf8',
    glowRgb: [0.24, 0.74, 0.98]
  },
  {
    shellColor: '#242018',
    labelBg: '#f6efe0',
    labelStripe: '#d97706',
    glowColor: '#fbbf24',
    glowRgb: [0.98, 0.72, 0.24]
  },
  {
    shellColor: '#1a2620',
    labelBg: '#e6f4ec',
    labelStripe: '#059669',
    glowColor: '#34d399',
    glowRgb: [0.22, 0.84, 0.58]
  },
  {
    shellColor: '#221e2e',
    labelBg: '#ece8f8',
    labelStripe: '#7c3aed',
    glowColor: '#a78bfa',
    glowRgb: [0.65, 0.54, 0.98]
  }
];

function findBox(buf, targetType, start = 0, end = buf.length) {
  let pos = start;
  while (pos + 8 <= end) {
    let size = buf.readUInt32BE(pos);
    const type = buf.toString('latin1', pos + 4, pos + 8);
    let headerSize = 8;
    if (size === 1) {
      if (pos + 16 > end) break;
      size = Number(buf.readBigUInt64BE(pos + 8));
      headerSize = 16;
    } else if (size === 0) {
      size = end - pos;
    }
    if (size < headerSize || pos + size > end) break;
    if (type === targetType) {
      return { offset: pos, dataStart: pos + headerSize, end: pos + size, size };
    }
    pos += size;
  }
  return null;
}

// Fast MP4 metadata reader: skips 100MB+ mdat audio blocks and reads only the moov box
function readM4aMetadata(filePath, extractCover = false) {
  let fd = null;
  try {
    const stat = fs.statSync(filePath);
    fd = fs.openSync(filePath, 'r');
    let pos = 0;
    let moovBuf = null;

    while (pos + 8 <= stat.size) {
      const hdr = Buffer.alloc(16);
      const bytesRead = fs.readSync(fd, hdr, 0, Math.min(16, stat.size - pos), pos);
      if (bytesRead < 8) break;

      let size = hdr.readUInt32BE(0);
      const type = hdr.toString('latin1', 4, 8);
      let headerSize = 8;
      if (size === 1 && bytesRead >= 16) {
        size = Number(hdr.readBigUInt64BE(8));
        headerSize = 16;
      } else if (size === 0) {
        size = stat.size - pos;
      }
      if (size < headerSize) break;

      if (type === 'moov') {
        // Cap read to 12MB safety ceiling
        const readLen = Math.min(size - headerSize, 12 * 1024 * 1024);
        moovBuf = Buffer.alloc(readLen);
        fs.readSync(fd, moovBuf, 0, readLen, pos + headerSize);
        break;
      }
      pos += size;
    }

    fs.closeSync(fd);
    fd = null;
    if (!moovBuf) return {};

    const udta = findBox(moovBuf, 'udta');
    if (!udta) return {};
    const meta = findBox(moovBuf, 'meta', udta.dataStart, udta.end);
    if (!meta) return {};
    // 'meta' is a FullBox (4-byte version/flags after header)
    const ilst = findBox(moovBuf, 'ilst', meta.dataStart + 4, meta.end);
    if (!ilst) return {};

    const result = {};
    let cur = ilst.dataStart;
    while (cur + 8 <= ilst.end) {
      const itemSize = moovBuf.readUInt32BE(cur);
      if (itemSize < 8 || cur + itemSize > ilst.end) break;
      const itemType = moovBuf.toString('latin1', cur + 4, cur + 8);
      const dataBox = findBox(moovBuf, 'data', cur + 8, cur + itemSize);

      if (dataBox && dataBox.dataStart + 8 <= dataBox.end) {
        const dataType = moovBuf.readUInt32BE(dataBox.dataStart);
        const payload = moovBuf.subarray(dataBox.dataStart + 8, dataBox.end);

        if (itemType === '\xa9nam') {
          result.title = payload.toString('utf8').trim().normalize('NFC');
        } else if (itemType === '\xa9ART') {
          result.artist = payload.toString('utf8').trim().normalize('NFC');
        } else if (itemType === 'aART') {
          result.albumArtist = payload.toString('utf8').trim().normalize('NFC');
        } else if (itemType === '\xa9alb') {
          result.album = payload.toString('utf8').trim().normalize('NFC');
        } else if (extractCover && itemType === 'covr' && payload.length > 32) {
          const isPng =
            dataType === 14 || (payload[0] === 0x89 && payload[1] === 0x50 && payload[2] === 0x4e);
          result.cover = {
            mime: isPng ? 'image/png' : 'image/jpeg',
            buffer: Buffer.from(payload)
          };
        }
      }
      cur += itemSize;
    }
    return result;
  } catch {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {}
    }
    return {};
  }
}

function parseFilenameFallback(fileName) {
  const base = path.basename(fileName, path.extname(fileName)).normalize('NFC');
  // Match leading track number like "01 - Title" or "07 - Love Game - Low G, tlinh"
  const m = base.match(/^(\d{1,3})\s*[-._)\s]\s*(.+)$/);
  const trackNo = m ? parseInt(m[1], 10) : null;
  const rest = m ? m[2].trim() : base.trim();
  return { trackNo, cleanTitle: rest };
}

export function musicLibraryPlugin(musicRootDir, photosRootDir) {
  const coverCache = new Map(); // albumId -> { mime, buffer }
  let cachedCatalog = null;
  let lastScanAt = 0;

  function scanPhotosFolder() {
    if (!photosRootDir || !fs.existsSync(photosRootDir)) return [];
    try {
      return fs
        .readdirSync(photosRootDir)
        .filter((f) => IMAGE_EXTS.has(path.extname(f).toLowerCase()))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }))
        .map((fileName) => ({
          fileName: fileName.normalize('NFC'),
          url: `/photos/${encodeURIComponent(fileName)}`
        }));
    } catch {
      return [];
    }
  }

  function scanMusicLibrary() {
    const now = Date.now();
    if (cachedCatalog && now - lastScanAt < 2500) {
      return cachedCatalog;
    }

    if (!fs.existsSync(musicRootDir)) {
      cachedCatalog = [];
      lastScanAt = now;
      return cachedCatalog;
    }

    const entries = fs.readdirSync(musicRootDir, { withFileTypes: true });
    const albums = [];

    entries
      .filter((ent) => ent.isDirectory() || ent.isSymbolicLink())
      .sort((a, b) => a.name.localeCompare(b.name, 'vi'))
      .forEach((dirEnt, albumIdx) => {
        const folderName = dirEnt.name;
        const folderPath = path.join(musicRootDir, folderName);
        let files = [];
        try {
          files = fs.readdirSync(folderPath);
        } catch {
          return;
        }

        const audioFiles = files
          .filter((f) => AUDIO_EXTS.has(path.extname(f).toLowerCase()))
          .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));

        if (audioFiles.length === 0) return;

        const albumId = folderName
          .normalize('NFC')
          .toLowerCase()
          .replace(/[^a-z0-9]+/gi, '-')
          .replace(/^-|-$/g, '') || `album-${albumIdx + 1}`;

        // Check if folder has a standalone cover image first
        const coverFile = files.find((f) => IMAGE_EXTS.has(path.extname(f).toLowerCase()));
        if (coverFile && !coverCache.has(albumId)) {
          try {
            const ext = path.extname(coverFile).toLowerCase();
            coverCache.set(albumId, {
              mime: ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg',
              buffer: fs.readFileSync(path.join(folderPath, coverFile))
            });
          } catch {}
        }

        let detectedAlbumTitle = null;
        let detectedAlbumArtist = null;

        const tracks = audioFiles.map((fileName, tIdx) => {
          const fullPath = path.join(folderPath, fileName);
          const ext = path.extname(fileName).toLowerCase();
          const needCover = !coverCache.has(albumId) && tIdx < 2;
          const meta = ext === '.m4a' ? readM4aMetadata(fullPath, needCover) : {};

          if (meta.cover && !coverCache.has(albumId)) {
            coverCache.set(albumId, meta.cover);
          }
          if (!detectedAlbumTitle && meta.album) detectedAlbumTitle = meta.album;
          if (meta.albumArtist) {
            detectedAlbumArtist = meta.albumArtist;
          } else if (!detectedAlbumArtist && meta.artist) {
            detectedAlbumArtist = meta.artist;
          }

          const fallback = parseFilenameFallback(fileName);
          const number = fallback.trackNo || tIdx + 1;
          const title = meta.title || fallback.cleanTitle;
          const artist = meta.artist || meta.albumArtist || detectedAlbumArtist || '';

          const mediaUrl = `/media/${encodeURIComponent(folderName)}/${encodeURIComponent(fileName)}`;

          return {
            index: tIdx,
            number: String(number).padStart(2, '0'),
            title,
            artist,
            fileName: fileName.normalize('NFC'),
            url: mediaUrl
          };
        });

        const palette = VHS_PALETTES[albums.length % VHS_PALETTES.length];
        const albumTitle = detectedAlbumTitle || folderName.normalize('NFC');
        const albumArtist = detectedAlbumArtist || 'Various Artists';

        albums.push({
          id: albumId,
          code: `VHS-${String(albums.length + 1).padStart(2, '0')}`,
          folderName: folderName.normalize('NFC'),
          title: albumTitle,
          artist: albumArtist,
          spineTitle: `${albumTitle.toUpperCase()} · ${albumArtist.toUpperCase()}`.slice(0, 26),
          trackCount: tracks.length,
          hasCover: coverCache.has(albumId),
          coverUrl: coverCache.has(albumId) ? `/api/cover/${encodeURIComponent(albumId)}` : null,
          ...palette,
          tracks
        });
      });

    cachedCatalog = albums;
    lastScanAt = now;
    return albums;
  }

  function attachMiddlewares(middlewares) {
    // 0. Dynamic Wall Frame Photos endpoint: GET /api/photos & GET /photos/:file
    middlewares.use('/api/photos', (req, res) => {
      const photos = scanPhotosFolder();
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.end(JSON.stringify({ photos }));
    });

    middlewares.use('/photos/', (req, res) => {
      try {
        if (!photosRootDir) {
          res.statusCode = 404;
          res.end('Not found');
          return;
        }
        const cleanUrl = (req.url || '').split('?')[0].replace(/^\/+/, '');
        const parts = cleanUrl.split('/').map((seg) => decodeURIComponent(seg));
        const resolved = path.resolve(photosRootDir, ...parts);
        const rootResolved = path.resolve(photosRootDir);

        if (!resolved.startsWith(rootResolved) || !fs.existsSync(resolved)) {
          res.statusCode = 404;
          res.end('Photo not found');
          return;
        }
        const ext = path.extname(resolved).toLowerCase();
        const mime =
          ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
        res.setHeader('Content-Type', mime);
        res.setHeader('Cache-Control', 'no-cache');
        fs.createReadStream(resolved).pipe(res);
      } catch {
        res.statusCode = 500;
        res.end('Photo read error');
      }
    });

    // 1. Dynamic JSON catalog endpoint: GET /api/albums
    middlewares.use('/api/albums', (req, res) => {
      const albums = scanMusicLibrary();
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.end(JSON.stringify({ albums }));
    });

    // 2. Embedded Album Cover endpoint: GET /api/cover/:albumId
    middlewares.use('/api/cover/', (req, res) => {
      scanMusicLibrary();
      const slug = decodeURIComponent((req.url || '').split('?')[0].replace(/^\/+/, ''));
      const entry = coverCache.get(slug);
      if (!entry) {
        res.statusCode = 404;
        res.end('Not found');
        return;
      }
      res.setHeader('Content-Type', entry.mime);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.end(entry.buffer);
    });

    // 3. RFC-compliant HTTP 206 Byte-Range Audio Streaming: GET /media/:folder/:file
    middlewares.use('/media/', (req, res) => {
      try {
        const cleanUrl = (req.url || '').split('?')[0].replace(/^\/+/, '');
        const parts = cleanUrl.split('/').map((seg) => decodeURIComponent(seg));
        const resolved = path.resolve(musicRootDir, ...parts);
        const rootResolved = path.resolve(musicRootDir);

        if (!resolved.startsWith(rootResolved) || !fs.existsSync(resolved)) {
          res.statusCode = 404;
          res.end('Audio file not found');
          return;
        }

        const stat = fs.statSync(resolved);
        if (!stat.isFile()) {
          res.statusCode = 404;
          res.end('Not a file');
          return;
        }

        const ext = path.extname(resolved).toLowerCase();
        const contentType = MIME_BY_EXT[ext] || 'application/octet-stream';
        const total = stat.size;
        const range = req.headers.range;

        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Content-Type', contentType);

        if (range) {
          const match = /^bytes=(\d*)-(\d*)$/.exec(range);
          if (!match) {
            res.statusCode = 416;
            res.setHeader('Content-Range', `bytes */${total}`);
            res.end();
            return;
          }
          const start = match[1] ? parseInt(match[1], 10) : 0;
          const end = match[2] ? Math.min(total - 1, parseInt(match[2], 10)) : total - 1;

          if (start >= total || start > end) {
            res.statusCode = 416;
            res.setHeader('Content-Range', `bytes */${total}`);
            res.end();
            return;
          }

          res.statusCode = 206;
          res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
          res.setHeader('Content-Length', end - start + 1);

          const stream = fs.createReadStream(resolved, { start, end });
          req.on('close', () => stream.destroy());
          stream.pipe(res);
        } else {
          res.statusCode = 200;
          res.setHeader('Content-Length', total);
          const stream = fs.createReadStream(resolved);
          req.on('close', () => stream.destroy());
          stream.pipe(res);
        }
      } catch {
        res.statusCode = 500;
        res.end('Streaming error');
      }
    });
  }

  return {
    name: 'felix-music-library-plugin',
    configureServer(server) {
      attachMiddlewares(server.middlewares);
    },
    configurePreviewServer(server) {
      attachMiddlewares(server.middlewares);
    }
  };
}
