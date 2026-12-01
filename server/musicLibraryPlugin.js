import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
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

const VHS_PALETTES = [
  {
    shellColor: '#221c29',
    labelBg: '#f4e9ec',
    labelStripe: '#e11d48',
    glowColor: '#fb7185',
    glowRgb: [0.95, 0.36, 0.52]
  },
  {
    shellColor: '#1a2620',
    labelBg: '#e6f4ec',
    labelStripe: '#059669',
    glowColor: '#34d399',
    glowRgb: [0.22, 0.84, 0.58]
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
    shellColor: '#221e2e',
    labelBg: '#ece8f8',
    labelStripe: '#7c3aed',
    glowColor: '#a78bfa',
    glowRgb: [0.65, 0.54, 0.98]
  }
];

function slugifyVi(str) {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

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

export function readM4aMetadata(filePath, extractCover = false) {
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

    const hasAlac = moovBuf.includes(Buffer.from('alac', 'latin1'));
    const hasMp4a = moovBuf.includes(Buffer.from('mp4a', 'latin1'));
    const result = {
      isAlac: hasAlac && !hasMp4a
    };

    const udta = findBox(moovBuf, 'udta');
    if (!udta) return result;
    const meta = findBox(moovBuf, 'meta', udta.dataStart, udta.end);
    if (!meta) return result;
    const ilst = findBox(moovBuf, 'ilst', meta.dataStart + 4, meta.end);
    if (!ilst) return result;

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

export async function transcodeAlacToAac(srcPath, destPath) {
  const { default: ffmpegInstaller } = await import('@ffmpeg-installer/ffmpeg');
  const ffmpegPath = ffmpegInstaller.path;

  return new Promise((resolve, reject) => {
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    const tmpPath = `${destPath}.${process.pid}.${Date.now()}.tmp.m4a`;

    const args = [
      '-y',
      '-v',
      'error',
      '-i',
      srcPath,
      '-vn',
      '-c:a',
      'aac',
      '-b:a',
      '256k',
      '-ar',
      '44100',
      '-movflags',
      '+faststart',
      tmpPath
    ];

    const proc = spawn(ffmpegPath, args, { windowsHide: true });
    let errLog = '';
    proc.stderr.on('data', (chunk) => {
      errLog += chunk.toString();
    });
    proc.on('error', (err) => reject(err));
    proc.on('close', (code) => {
      if (code === 0 && fs.existsSync(tmpPath)) {
        try {
          fs.renameSync(tmpPath, destPath);
          resolve(destPath);
        } catch (err) {
          reject(err);
        }
      } else {
        try {
          if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
        } catch {}
        reject(new Error(errLog || `FFmpeg exited with code ${code}`));
      }
    });
  });
}

function parseFilenameFallback(fileName) {
  const base = path.basename(fileName, path.extname(fileName)).normalize('NFC');
  const m = base.match(/^(\d{1,3})\s*[-._)\s]\s*(.+)$/);
  const trackNo = m ? parseInt(m[1], 10) : null;
  const rest = m ? m[2].trim() : base.trim();
  return { trackNo, cleanTitle: rest };
}

export function musicLibraryPlugin(musicRootDir, photosRootDir) {
  // Content-addressed cover art cache: key (e.g. "a1b2c3d4e5f6.jpg") -> { mime, buffer }
  const coverCache = new Map();
  const alacFileSet = new Set();
  const inFlightTranscodes = new Map();
  const cacheRootDir = path.resolve(musicRootDir, '..', '.audio-cache');

  let cachedCatalog = null;
  let lastScanAt = 0;
  let resolvedOutDir = 'dist';

  function registerCoverAsset(mime, buffer) {
    if (!buffer || buffer.length < 32) return null;
    const hash = crypto.createHash('sha1').update(buffer).digest('hex').slice(0, 12);
    const ext = mime === 'image/png' ? '.png' : mime === 'image/webp' ? '.webp' : '.jpg';
    const fileName = `${hash}${ext}`;
    if (!coverCache.has(fileName)) {
      coverCache.set(fileName, { mime, buffer });
    }
    return `./api/cover/${fileName}`;
  }

  function scanPhotosFolder() {
    if (!photosRootDir || !fs.existsSync(photosRootDir)) return [];
    try {
      return fs
        .readdirSync(photosRootDir)
        .filter((f) => IMAGE_EXTS.has(path.extname(f).toLowerCase()))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }))
        .map((fileName) => ({
          fileName: fileName.normalize('NFC'),
          srcPath: path.join(photosRootDir, fileName),
          url: `./photos/${encodeURIComponent(fileName)}`
        }));
    } catch {
      return [];
    }
  }

  function scanMusicLibrary() {
    const now = Date.now();
    if (cachedCatalog && now - lastScanAt < 4000) {
      return cachedCatalog;
    }

    const entries = fs.existsSync(musicRootDir)
      ? fs.readdirSync(musicRootDir, { withFileTypes: true })
      : [];
    const cacheEntries = fs.existsSync(cacheRootDir)
      ? fs.readdirSync(cacheRootDir, { withFileTypes: true })
      : [];

    const folderSources = new Map();
    entries
      .filter((ent) => ent.isDirectory() || ent.isSymbolicLink())
      .forEach((ent) => folderSources.set(ent.name, path.join(musicRootDir, ent.name)));
    cacheEntries
      .filter((ent) => ent.isDirectory() || ent.isSymbolicLink())
      .forEach((ent) => {
        if (!folderSources.has(ent.name)) {
          folderSources.set(ent.name, path.join(cacheRootDir, ent.name));
        }
      });

    const albums = [];

    Array.from(folderSources.entries())
      .sort(([a], [b]) => a.localeCompare(b, 'vi'))
      .forEach(([folderName, folderPath], albumIdx) => {
        let files = [];
        try {
          files = fs.readdirSync(folderPath);
        } catch {
          return;
        }

        const audioFiles = files
          .filter((f) => AUDIO_EXTS.has(path.extname(f).toLowerCase()) && !f.endsWith('.tmp.m4a'))
          .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));

        if (audioFiles.length === 0) return;

        const cleanFolderTitle = folderName.normalize('NFC');
        const albumId = slugifyVi(cleanFolderTitle) || `album-${albumIdx + 1}`;

        let manifest = null;
        const manifestPath = path.join(folderPath, 'album.json');
        if (fs.existsSync(manifestPath)) {
          try {
            manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
          } catch {}
        } else {
          const cacheManifest = path.join(cacheRootDir, folderName, 'album.json');
          if (fs.existsSync(cacheManifest)) {
            try {
              manifest = JSON.parse(fs.readFileSync(cacheManifest, 'utf8'));
            } catch {}
          }
        }
        const manifestTrackMap = new Map(
          (manifest?.tracks || []).map((t) => [t.fileName.normalize('NFC'), t])
        );

        let folderCoverUrl = null;
        const coverFile = files.find((f) => IMAGE_EXTS.has(path.extname(f).toLowerCase()));
        if (coverFile) {
          try {
            const ext = path.extname(coverFile).toLowerCase();
            const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
            folderCoverUrl = registerCoverAsset(mime, fs.readFileSync(path.join(folderPath, coverFile)));
          } catch {}
        } else {
          const cachedCoverPath = path.join(cacheRootDir, folderName, 'cover.jpg');
          if (fs.existsSync(cachedCoverPath)) {
            try {
              folderCoverUrl = registerCoverAsset('image/jpeg', fs.readFileSync(cachedCoverPath));
            } catch {}
          }
        }

        const seenAlbumTags = new Set();
        const seenMainArtists = new Set();
        let firstEmbeddedCoverUrl = null;

        const rawTracks = audioFiles.map((fileName, tIdx) => {
          const fullPath = path.resolve(folderPath, fileName);
          const ext = path.extname(fileName).toLowerCase();
          // Extract embedded cover for every track (skipping only if folder already has a pre-extracted uniform album.json cover like HVL)
          const extractTrackCover = ext === '.m4a' && (!manifest || !folderCoverUrl);
          const meta = ext === '.m4a' ? readM4aMetadata(fullPath, extractTrackCover) : {};
          const mTrack = manifestTrackMap.get(fileName.normalize('NFC'));

          if (meta.isAlac) {
            alacFileSet.add(fullPath);
          }

          let trackCoverUrl = null;
          if (meta.cover) {
            trackCoverUrl = registerCoverAsset(meta.cover.mime, meta.cover.buffer);
            if (!firstEmbeddedCoverUrl) firstEmbeddedCoverUrl = trackCoverUrl;
          }

          if (meta.album) seenAlbumTags.add(meta.album.toLowerCase());
          if (meta.albumArtist) {
            seenMainArtists.add(meta.albumArtist);
          } else if (meta.artist) {
            seenMainArtists.add(meta.artist.split(',')[0].trim());
          }

          const fallback = parseFilenameFallback(fileName);
          const number = fallback.trackNo || tIdx + 1;
          const title = meta.title || mTrack?.title || fallback.cleanTitle;
          const artist = meta.artist || meta.albumArtist || mTrack?.artist || '';
          const mediaUrl = `./media/${encodeURIComponent(folderName)}/${encodeURIComponent(fileName)}`;

          return {
            index: tIdx,
            number: String(number).padStart(2, '0'),
            title,
            artist,
            fileName: fileName.normalize('NFC'),
            rawFolder: folderName,
            rawFileName: fileName,
            fullPath,
            coverUrl: trackCoverUrl,
            url: mediaUrl
          };
        });

        const albumCoverUrl = folderCoverUrl || firstEmbeddedCoverUrl || null;
        const tracks = rawTracks.map((t) => ({
          ...t,
          coverUrl: t.coverUrl || albumCoverUrl
        }));

        const albumTitle = manifest?.title || cleanFolderTitle;
        const isCompilation =
          !manifest?.artist && (seenAlbumTags.size > 1 || seenMainArtists.size > 2);
        const albumArtist =
          manifest?.artist ||
          (isCompilation ? 'Nhiều nghệ sĩ' : Array.from(seenMainArtists)[0] || 'Nhiều nghệ sĩ');

        const palette = VHS_PALETTES[albums.length % VHS_PALETTES.length];

        albums.push({
          id: albumId,
          code: `DISC-${String(albums.length + 1).padStart(2, '0')}`,
          folderName: cleanFolderTitle,
          title: albumTitle,
          artist: albumArtist,
          spineTitle: `${albumTitle.toUpperCase()} · ${albumArtist.toUpperCase()}`.slice(0, 26),
          trackCount: tracks.length,
          hasCover: !!albumCoverUrl,
          coverUrl: albumCoverUrl,
          ...palette,
          tracks
        });
      });

    cachedCatalog = albums;
    lastScanAt = now;
    return albums;
  }

  async function resolvePlayableAudioPath(resolvedSrcPath, relParts) {
    const ext = path.extname(resolvedSrcPath).toLowerCase();
    if (ext !== '.m4a') return resolvedSrcPath;

    let isAlac = alacFileSet.has(resolvedSrcPath);
    if (!isAlac && !cachedCatalog) {
      const meta = readM4aMetadata(resolvedSrcPath, false);
      if (meta.isAlac) {
        alacFileSet.add(resolvedSrcPath);
        isAlac = true;
      }
    }
    if (!isAlac) return resolvedSrcPath;

    const cachedFile = path.join(cacheRootDir, ...relParts);
    if (fs.existsSync(cachedFile) && fs.statSync(cachedFile).size > 1024) {
      return cachedFile;
    }

    if (!inFlightTranscodes.has(cachedFile)) {
      const job = transcodeAlacToAac(resolvedSrcPath, cachedFile).finally(() => {
        inFlightTranscodes.delete(cachedFile);
      });
      inFlightTranscodes.set(cachedFile, job);
    }

    return await inFlightTranscodes.get(cachedFile);
  }

  function stripInternalFields(albums) {
    return albums.map((alb) => ({
      ...alb,
      tracks: alb.tracks.map(({ rawFolder, rawFileName, fullPath, ...pub }) => pub)
    }));
  }

  function attachMiddlewares(middlewares) {
    middlewares.use('/api/photos', (req, res) => {
      const photos = scanPhotosFolder().map(({ srcPath, ...pub }) => pub);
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
        const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
        res.setHeader('Content-Type', mime);
        res.setHeader('Cache-Control', 'no-cache');
        fs.createReadStream(resolved).pipe(res);
      } catch {
        res.statusCode = 500;
        res.end('Photo read error');
      }
    });

    middlewares.use('/api/albums', (req, res) => {
      const albums = stripInternalFields(scanMusicLibrary());
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.end(JSON.stringify({ albums }));
    });

    middlewares.use('/api/cover/', (req, res) => {
      scanMusicLibrary();
      const fileKey = decodeURIComponent((req.url || '').split('?')[0].replace(/^\/+/, ''));
      const entry = coverCache.get(fileKey);
      if (!entry) {
        res.statusCode = 404;
        res.end('Not found');
        return;
      }
      res.setHeader('Content-Type', entry.mime);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.end(entry.buffer);
    });

    middlewares.use('/media/', async (req, res) => {
      try {
        const cleanUrl = (req.url || '').split('?')[0].replace(/^\/+/, '');
        const parts = cleanUrl.split('/').map((seg) => decodeURIComponent(seg));
        const resolvedSrc = path.resolve(musicRootDir, ...parts);
        const rootResolved = path.resolve(musicRootDir);
        const resolvedCache = path.resolve(cacheRootDir, ...parts);
        const cacheRootResolved = path.resolve(cacheRootDir);

        let playablePath = null;
        if (
          resolvedSrc.startsWith(rootResolved) &&
          fs.existsSync(resolvedSrc) &&
          fs.statSync(resolvedSrc).isFile()
        ) {
          playablePath = await resolvePlayableAudioPath(resolvedSrc, parts);
        } else if (
          resolvedCache.startsWith(cacheRootResolved) &&
          fs.existsSync(resolvedCache) &&
          fs.statSync(resolvedCache).isFile()
        ) {
          playablePath = resolvedCache;
        }

        if (!playablePath) {
          res.statusCode = 404;
          res.end('Audio file not found');
          return;
        }

        const stat = fs.statSync(playablePath);
        const ext = path.extname(playablePath).toLowerCase();
        const contentType = MIME_BY_EXT[ext] || 'audio/mp4';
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

          const stream = fs.createReadStream(playablePath, { start, end });
          req.on('close', () => stream.destroy());
          stream.pipe(res);
        } else {
          res.statusCode = 200;
          res.setHeader('Content-Length', total);
          const stream = fs.createReadStream(playablePath);
          req.on('close', () => stream.destroy());
          stream.pipe(res);
        }
      } catch (err) {
        console.error('Audio streaming/transcode error:', err);
        if (!res.headersSent) {
          res.statusCode = 500;
          res.end('Streaming error');
        }
      }
    });
  }

  return {
    name: 'felix-music-library-plugin',
    configResolved(config) {
      resolvedOutDir = path.resolve(config.root, config.build.outDir);
    },
    configureServer(server) {
      attachMiddlewares(server.middlewares);
    },
    configurePreviewServer(server) {
      attachMiddlewares(server.middlewares);
    },
    async closeBundle() {
      const exportStaticMedia =
        process.env.STATIC_EXPORT === '1' || process.env.GITHUB_ACTIONS === 'true';
      if (!exportStaticMedia) return;

      const apiDir = path.join(resolvedOutDir, 'api');
      const coverDir = path.join(apiDir, 'cover');
      const outPhotosDir = path.join(resolvedOutDir, 'photos');
      const outMediaDir = path.join(resolvedOutDir, 'media');

      fs.mkdirSync(coverDir, { recursive: true });
      fs.mkdirSync(outPhotosDir, { recursive: true });
      fs.mkdirSync(outMediaDir, { recursive: true });
      fs.writeFileSync(path.join(resolvedOutDir, '.nojekyll'), '');

      const rawPhotos = scanPhotosFolder();
      const staticPhotos = rawPhotos.map((p, idx) => {
        const ext = path.extname(p.fileName).toLowerCase() || '.jpg';
        const safeName = `photo-${String(idx + 1).padStart(2, '0')}${ext}`;
        fs.copyFileSync(p.srcPath, path.join(outPhotosDir, safeName));
        return {
          fileName: p.fileName,
          url: `./photos/${safeName}`
        };
      });
      fs.writeFileSync(
        path.join(apiDir, 'photos.json'),
        JSON.stringify({ photos: staticPhotos }, null, 2)
      );

      const rawAlbums = scanMusicLibrary();

      // Write all deduplicated album & per-track cover images to dist/api/cover/
      for (const [fileKey, entry] of coverCache.entries()) {
        fs.writeFileSync(path.join(coverDir, fileKey), entry.buffer);
      }

      const staticAlbums = [];
      for (const alb of rawAlbums) {
        const albumOutDir = path.join(outMediaDir, alb.id);
        fs.mkdirSync(albumOutDir, { recursive: true });

        const staticTracks = [];
        for (let i = 0; i < alb.tracks.length; i++) {
          const t = alb.tracks[i];
          const playable = await resolvePlayableAudioPath(t.fullPath, [
            t.rawFolder,
            t.rawFileName
          ]);
          const ext = path.extname(playable).toLowerCase() || '.m4a';
          const safeTrackFile = `track-${String(i + 1).padStart(2, '0')}${ext}`;
          fs.copyFileSync(playable, path.join(albumOutDir, safeTrackFile));

          staticTracks.push({
            index: t.index,
            number: t.number,
            title: t.title,
            artist: t.artist,
            fileName: t.fileName,
            coverUrl: t.coverUrl || alb.coverUrl,
            url: `./media/${alb.id}/${safeTrackFile}`
          });
        }

        const { tracks, ...rest } = alb;
        staticAlbums.push({
          ...rest,
          tracks: staticTracks
        });
      }

      fs.writeFileSync(
        path.join(apiDir, 'albums.json'),
        JSON.stringify({ albums: staticAlbums }, null, 2)
      );
      console.log(
        `[static-export] Exported ${staticAlbums.length} albums (${coverCache.size} unique covers) and ${staticPhotos.length} photos to ${resolvedOutDir}`
      );
    }
  };
}
