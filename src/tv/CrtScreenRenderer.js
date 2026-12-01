import { TELETEXT_PAGES } from '../data/content.js';

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export class CrtScreenRenderer {
  constructor(soundEngine, albumPlayer) {
    this.sound = soundEngine;
    this.albumPlayer = albumPlayer;

    this.canvas = document.createElement('canvas');
    this.canvas.width = 640;
    this.canvas.height = 480;
    this.ctx = this.canvas.getContext('2d');

    // TV state
    this.powered = true;
    this.powerAnim = 1.0;
    this.channel = 1; // 1: Album VHS Player, 2: Berlin Radar, 3: Teletext Nightfax, 4: Penguin Trek Game
    this.teletextPage = 100;
    this.staticTimer = 0.2;
    this.osdText = 'CH 01 · VHS ALBUM';
    this.osdTimer = 2.6;

    // Interactive CRT Album Tracklist UI state
    this.visibleRows = 8;
    this.scrollOffset = 0;
    this.hoverUv = null; // { x: 0..640, y: 0..480 }

    // Dynamic ambient room bounce color
    this.glowColor = { r: 0.24, g: 0.62, b: 0.98 };
    this.targetGlow = { r: 0.24, g: 0.62, b: 0.98 };

    // Channel 4 Mini-Game: PENGUIN TREK '94
    this.game = {
      gameOver: false,
      score: 0,
      highScore: 120,
      py: 0,
      pvy: 0,
      obstacles: [{ x: 620, w: 32, h: 42, kind: 'ice' }],
      tapes: [{ x: 460, y: 75, collected: false }],
      speed: 215
    };

    this.listeners = new Set();

    // Auto-scroll CRT tracklist when active track changes
    let prevAlbumId = null;
    let prevTrackIdx = -1;
    this.albumPlayer?.onChange((st) => {
      const albId = st.currentAlbum?.id || null;
      if (albId !== prevAlbumId) {
        prevAlbumId = albId;
        this.scrollOffset = 0;
        if (albId) {
          this.powered = true;
          this.channel = 1;
          this.staticTimer = 0.24;
          this.showOsd(`ALBUM: ${st.currentAlbum.title.toUpperCase()}`, 2.8);
        }
      }
      if (st.currentAlbum && st.currentTrackIndex !== prevTrackIdx) {
        prevTrackIdx = st.currentTrackIndex;
        this._ensureTrackVisible(st.currentTrackIndex, st.currentAlbum.tracks.length);
      }
      this.emit();
    });
  }

  _ensureTrackVisible(trackIdx, total) {
    if (trackIdx < this.scrollOffset) {
      this.scrollOffset = trackIdx;
    } else if (trackIdx >= this.scrollOffset + this.visibleRows) {
      this.scrollOffset = Math.max(0, Math.min(total - this.visibleRows, trackIdx - this.visibleRows + 1));
    }
  }

  scrollTracks(deltaRows) {
    const album = this.albumPlayer?.currentAlbum;
    if (!album) return;
    const maxScroll = Math.max(0, album.tracks.length - this.visibleRows);
    this.scrollOffset = Math.max(0, Math.min(maxScroll, this.scrollOffset + deltaRows));
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    this.listeners.forEach((fn) => fn(this.getState()));
  }

  getState() {
    return {
      powered: this.powered,
      channel: this.channel,
      teletextPage: this.teletextPage,
      currentAlbum: this.albumPlayer?.currentAlbum || null,
      playing: this.albumPlayer?.playing || false,
      gameScore: Math.floor(this.game.score),
      gameHighScore: Math.floor(this.game.highScore),
      gameOver: this.game.gameOver
    };
  }

  showOsd(text, duration = 2.4) {
    this.osdText = text;
    this.osdTimer = duration;
  }

  togglePower() {
    this.powered = !this.powered;
    this.sound?.playTvPower(this.powered);
    this.sound?.setTvState(this.powered, this.powered && !!this.albumPlayer?.playing);
    if (!this.powered && this.albumPlayer?.playing) {
      this.albumPlayer.togglePlay();
    }
    if (this.powered) {
      this.staticTimer = 0.2;
      this.showOsd(`CH 0${this.channel} · ON`);
    }
    this.emit();
  }

  setChannel(ch) {
    const wrapped = ((((ch - 1) % 4) + 4) % 4) + 1;
    if (!this.powered) this.powered = true;
    this.channel = wrapped;
    this.staticTimer = 0.22;
    this.sound?.playChannelClick();
    const labels = {
      1: 'CH 01 · VHS ALBUM',
      2: 'CH 02 · BERLIN METEO',
      3: `CH 03 · NIGHTFAX ${this.teletextPage}`,
      4: 'CH 04 · PENGUIN TREK'
    };
    this.showOsd(labels[this.channel]);
    this.emit();
  }

  nextChannel() {
    this.setChannel(this.channel + 1);
  }

  prevChannel() {
    this.setChannel(this.channel - 1);
  }

  setTeletextPage(page) {
    if (TELETEXT_PAGES[page]) {
      this.teletextPage = page;
      this.sound?.playUiClick();
      this.showOsd(`NIGHTFAX P${page}`, 1.6);
      this.emit();
    }
  }

  nextTeletextPage() {
    const pages = Object.keys(TELETEXT_PAGES).map(Number).sort((a, b) => a - b);
    const idx = pages.indexOf(this.teletextPage);
    this.setTeletextPage(pages[(idx + 1) % pages.length]);
  }

  prevTeletextPage() {
    const pages = Object.keys(TELETEXT_PAGES).map(Number).sort((a, b) => a - b);
    const idx = pages.indexOf(this.teletextPage);
    this.setTeletextPage(pages[(idx - 1 + pages.length) % pages.length]);
  }

  triggerGameJump() {
    if (this.channel !== 4 || !this.powered) return;
    if (this.game.gameOver) {
      this.game.gameOver = false;
      this.game.score = 0;
      this.game.py = 0;
      this.game.pvy = 0;
      this.game.speed = 215;
      this.game.obstacles = [{ x: 640, w: 32, h: 42, kind: 'ice' }];
      this.game.tapes = [{ x: 460, y: 78, collected: false }];
      this.sound?.playPcBeep(660, 0.08);
      this.emit();
      return;
    }
    if (this.game.py <= 2) {
      this.game.pvy = 430;
      this.sound?.playPcBeep(540, 0.07);
    }
  }

  // Pointer hover in UV space (0..1) from 3D Raycaster
  handleScreenHover(uvX, uvY) {
    if (uvX == null || uvY == null) {
      this.hoverUv = null;
      return;
    }
    this.hoverUv = {
      x: uvX * 640,
      y: (1 - uvY) * 480
    };
  }

  handleScreenWheel(deltaY) {
    if (!this.powered || this.channel !== 1 || !this.albumPlayer?.currentAlbum) return false;
    this.scrollTracks(deltaY > 0 ? 2 : -2);
    return true;
  }

  // Click in UV space (0..1) directly on the 3D CRT TV Screen!
  handleScreenClick(uvX, uvY) {
    if (!this.powered) {
      this.togglePower();
      return;
    }

    const px = uvX * 640;
    const py = (1 - uvY) * 480;

    if (this.channel === 1) {
      const album = this.albumPlayer?.currentAlbum;
      const albums = this.albumPlayer?.albums || [];

      // If no tape is loaded: allow clicking an album card right on the blue screen!
      if (!album) {
        if (py >= 210 && py <= 390) {
          const idx = Math.floor((py - 210) / 52);
          if (albums[idx]) {
            this.albumPlayer.selectAlbum(albums[idx], { autoStart: true, startTrackIndex: 0 });
          }
        }
        return;
      }

      // 1. Top-right AUTO-PLAY toggle button (x: 458..614, y: 20..52)
      if (px >= 458 && px <= 616 && py >= 18 && py <= 54) {
        this.albumPlayer.toggleAutoPlay();
        this.showOsd(this.albumPlayer.autoPlay ? 'TỰ ĐỘNG PHÁT: BẬT' : 'TỰ ĐỘNG PHÁT: TẮT', 1.8);
        return;
      }

      // 2. Scrollbar Up / Down buttons (x: 582..618, y: 122..382)
      if (px >= 580 && py >= 122 && py <= 382) {
        if (py < 175) {
          this.scrollTracks(-4);
        } else if (py > 330) {
          this.scrollTracks(4);
        } else {
          const ratio = (py - 175) / (330 - 175);
          const maxScroll = Math.max(0, album.tracks.length - this.visibleRows);
          this.scrollOffset = Math.round(ratio * maxScroll);
        }
        this.sound?.playUiClick();
        return;
      }

      // 3. Tracklist rows (x: 24..578, y: 124..380 -> 8 rows * 32px)
      if (px >= 22 && px < 580 && py >= 124 && py <= 380) {
        const row = Math.floor((py - 124) / 32);
        const trackIdx = this.scrollOffset + row;
        if (album.tracks[trackIdx]) {
          this.albumPlayer.playTrack(trackIdx);
        }
        return;
      }

      // 4. Progress Seek Scrubber Bar (x: 26..614, y: 388..414)
      if (px >= 26 && px <= 614 && py >= 386 && py <= 415) {
        const ratio = (px - 92) / (548 - 92);
        if (ratio >= 0 && ratio <= 1) {
          this.albumPlayer.seekToRatio(ratio);
        }
        return;
      }

      // 5. Bottom Transport Buttons (y: 420..462)
      if (py >= 418 && py <= 466) {
        if (px >= 24 && px < 156) {
          this.albumPlayer.prevTrack();
        } else if (px >= 164 && px < 342) {
          this.albumPlayer.togglePlay();
        } else if (px >= 350 && px < 482) {
          this.albumPlayer.nextTrack();
        } else if (px >= 490 && px <= 616) {
          this.albumPlayer.ejectAlbum();
          this.showOsd('EJECT ⏏');
        }
        return;
      }
      return;
    }

    if (this.channel === 3) {
      if (py > 420) {
        if (px < 160) this.setTeletextPage(101);
        else if (px < 320) this.setTeletextPage(102);
        else if (px < 480) this.setTeletextPage(104);
        else this.setTeletextPage(100);
      } else if (this.teletextPage === 100 && py >= 145 && py <= 315) {
        const idx = Math.floor((py - 145) / 28);
        const target = 101 + idx;
        if (TELETEXT_PAGES[target]) this.setTeletextPage(target);
      } else {
        this.nextTeletextPage();
      }
    } else if (this.channel === 4) {
      this.triggerGameJump();
    } else {
      this.nextChannel();
    }
  }

  // =========================================================================
  // FRAME UPDATE & RENDERING (640x480)
  // =========================================================================

  update(dt, elapsed) {
    const targetPower = this.powered ? 1.0 : 0.0;
    this.powerAnim += (targetPower - this.powerAnim) * Math.min(1, dt * 11);

    if (this.staticTimer > 0) this.staticTimer = Math.max(0, this.staticTimer - dt);
    if (this.osdTimer > 0) this.osdTimer = Math.max(0, this.osdTimer - dt);

    const ctx = this.ctx;
    ctx.save();

    if (this.powerAnim < 0.03) {
      ctx.fillStyle = '#07090c';
      ctx.fillRect(0, 0, 640, 480);
      this._setTargetGlow(0.02, 0.03, 0.04);
      ctx.restore();
      this._smoothGlow(dt);
      return;
    }

    if (this.staticTimer > 0.02) {
      this._renderStaticSnow(ctx);
      this._setTargetGlow(0.55, 0.62, 0.72);
    } else if (this.channel === 1) {
      this._renderChannel1AlbumPlayer(ctx, elapsed);
    } else if (this.channel === 2) {
      this._renderChannel2Radar(ctx, elapsed);
    } else if (this.channel === 3) {
      this._renderChannel3Teletext(ctx);
    } else {
      this._renderChannel4Game(ctx, dt, elapsed);
    }

    // OSD overlay (only briefly on channel/action changes so it doesn't cover header)
    if (this.osdTimer > 0 && this.channel !== 1) {
      ctx.font = 'bold 20px "JetBrains Mono", Consolas, monospace';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
      ctx.fillRect(28, 24, ctx.measureText(this.osdText).width + 24, 34);
      ctx.fillStyle = '#5dff7e';
      ctx.fillText(this.osdText, 40, 48);
    }

    this._renderCrtPost(ctx);

    if (this.powerAnim < 0.98) {
      const openH = Math.max(3, 480 * Math.pow(this.powerAnim, 1.8));
      const padY = (480 - openH) * 0.5;
      ctx.fillStyle = '#050709';
      ctx.fillRect(0, 0, 640, padY);
      ctx.fillRect(0, 480 - padY, 640, padY);
      ctx.fillStyle = `rgba(210, 240, 255, ${1 - this.powerAnim})`;
      ctx.fillRect(0, 238, 640, 4);
    }

    ctx.restore();
    this._smoothGlow(dt);
  }

  _setTargetGlow(r, g, b) {
    this.targetGlow.r = r;
    this.targetGlow.g = g;
    this.targetGlow.b = b;
  }

  _smoothGlow(dt) {
    const k = Math.min(1, dt * 6.0);
    this.glowColor.r += (this.targetGlow.r - this.glowColor.r) * k;
    this.glowColor.g += (this.targetGlow.g - this.glowColor.g) * k;
    this.glowColor.b += (this.targetGlow.b - this.glowColor.b) * k;
  }

  _renderStaticSnow(ctx) {
    ctx.fillStyle = '#14181f';
    ctx.fillRect(0, 0, 640, 480);
    for (let y = 0; y < 480; y += 6) {
      for (let x = 0; x < 640; x += 8) {
        const l = Math.floor(40 + Math.random() * 195);
        ctx.fillStyle = `rgb(${l},${l},${Math.min(255, l + 15)})`;
        ctx.fillRect(x, y, 8, 5);
      }
    }
  }

  // -------------------------------------------------------------------------
  // CH 1: INTERACTIVE VHS ALBUM & TRACKLIST PLAYER ON CRT TV
  // -------------------------------------------------------------------------
  _renderChannel1AlbumPlayer(ctx, elapsed) {
    const st = this.albumPlayer?.getState();
    const album = st?.currentAlbum;

    if (!album) {
      // Classic VCR Cobalt Blue Standby Screen with clickable Album list!
      ctx.fillStyle = '#0a227a';
      ctx.fillRect(0, 0, 640, 480);

      ctx.fillStyle = '#e8f1ff';
      ctx.font = 'bold 22px "JetBrains Mono", Consolas, monospace';
      ctx.fillText('AV-1 · HI-FI STEREO VHS ALBUM DECK', 36, 56);

      ctx.fillStyle = '#ffdf6b';
      ctx.font = 'bold 24px "Inter", "Segoe UI", sans-serif';
      ctx.fillText('ẤN VÀO CUỘN BĂNG ALBUM ĐỂ PHÁT NHẠC', 36, 122);

      ctx.fillStyle = '#b4ceff';
      ctx.font = '16px "Inter", "Segoe UI", sans-serif';
      ctx.fillText('Chọn cuộn băng VHS bên cạnh tivi (hoặc bấm trực tiếp bên dưới):', 36, 156);

      const albums = st?.albums || [];
      albums.slice(0, 4).forEach((alb, idx) => {
        const y = 210 + idx * 52;
        const hovered =
          this.hoverUv && this.hoverUv.y >= y && this.hoverUv.y <= y + 44 && this.hoverUv.x >= 36 && this.hoverUv.x <= 604;
        ctx.fillStyle = hovered ? 'rgba(255, 255, 255, 0.22)' : 'rgba(8, 16, 56, 0.58)';
        ctx.fillRect(36, y, 568, 44);
        ctx.fillStyle = alb.labelStripe || '#38bdf8';
        ctx.fillRect(36, y, 8, 44);

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 18px "Inter", "Segoe UI", sans-serif';
        ctx.fillText(`📼 ${alb.code} · ${alb.title} — ${alb.artist}`, 56, y + 28);

        ctx.fillStyle = '#9ec2ff';
        ctx.font = 'bold 15px "JetBrains Mono", monospace';
        ctx.textAlign = 'right';
        ctx.fillText(`${alb.trackCount} bài ▶`, 590, y + 28);
        ctx.textAlign = 'left';
      });

      const clock = new Date().toTimeString().slice(0, 8);
      ctx.fillStyle = '#dce8ff';
      ctx.font = 'bold 17px "JetBrains Mono", monospace';
      ctx.fillText(`SP · READY   ${clock}`, 36, 442);

      this._setTargetGlow(0.14, 0.34, 0.95);
      return;
    }

    // Active Album Backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 0, 480);
    bgGrad.addColorStop(0, '#0d131f');
    bgGrad.addColorStop(0.5, '#090d15');
    bgGrad.addColorStop(1, '#06090f');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 640, 480);

    // Subtle top accent bar in album color
    ctx.fillStyle = album.labelStripe || '#38bdf8';
    ctx.fillRect(0, 0, 640, 5);

    // 1. Album Cover Art Thumbnail (24, 18, 90x90)
    ctx.fillStyle = '#182030';
    ctx.fillRect(24, 18, 90, 90);
    if (album.coverImg) {
      ctx.drawImage(album.coverImg, 24, 18, 90, 90);
    } else {
      ctx.fillStyle = album.labelStripe;
      ctx.fillRect(24, 18, 90, 90);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 22px "JetBrains Mono", monospace';
      ctx.fillText(album.title.slice(0, 4), 40, 70);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(24, 18, 90, 90);

    // 2. Album Title, Artist & Now Playing Header
    ctx.fillStyle = album.glowColor || '#7dd3fc';
    ctx.font = 'bold 13px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(`${album.code} · ALBUM (${album.trackCount} BÀI)`, 126, 33);

    // Auto-play toggle button (top right: 460..616, 18..48)
    const autoHovered =
      this.hoverUv && this.hoverUv.x >= 458 && this.hoverUv.x <= 616 && this.hoverUv.y >= 18 && this.hoverUv.y <= 50;
    ctx.fillStyle = st.autoPlay
      ? autoHovered
        ? '#15803d'
        : '#166534'
      : autoHovered
        ? '#334155'
        : '#1e293b';
    ctx.fillRect(460, 18, 156, 30);
    ctx.strokeStyle = st.autoPlay ? '#4ade80' : '#64748b';
    ctx.strokeRect(460, 18, 156, 30);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px "Inter", "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(st.autoPlay ? '↻ TỰ ĐỘNG: BẬT' : '↻ TỰ ĐỘNG: TẮT', 538, 38);
    ctx.textAlign = 'left';

    // Album Name + Artist
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px "Inter", "Segoe UI", sans-serif';
    const headerTitle = `${album.title} — ${album.artist}`;
    ctx.fillText(headerTitle.slice(0, 26), 126, 64);

    // Currently Selected / Playing Song Banner
    const curTrack = st.currentTrack;
    const statusIcon = st.loading ? '⏳' : st.playing ? '▶' : '⏸';
    ctx.fillStyle = st.playing ? '#fde047' : '#cbd5e1';
    ctx.font = '600 15px "Inter", "Segoe UI", sans-serif';
    const nowText = curTrack ? `${statusIcon} ${curTrack.number}. ${curTrack.title}` : 'Chọn bài hát';
    ctx.fillText(nowText.slice(0, 34), 126, 94);

    // Mini 8-Bar Live Audio Spectrum Visualizer (x: 492..614, y: 58..106)
    const bars = this.sound ? this.sound.getVisualizerBars(8) : new Array(8).fill(0.1);
    bars.forEach((v, i) => {
      const bx = 492 + i * 15.5;
      const bh = Math.max(4, Math.round(v * 44));
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(bx, 62, 11, 44);
      ctx.fillStyle = st.playing ? album.glowColor || '#38bdf8' : '#475569';
      ctx.fillRect(bx, 106 - bh, 11, bh);
    });

    // Divider
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(24, 116, 592, 1.5);

    // 3. Interactive Scrollable Tracklist (8 rows, y: 124..380)
    const tracks = album.tracks;
    const maxScroll = Math.max(0, tracks.length - this.visibleRows);
    this.scrollOffset = Math.max(0, Math.min(maxScroll, this.scrollOffset));

    for (let row = 0; row < this.visibleRows; row++) {
      const tIdx = this.scrollOffset + row;
      const trk = tracks[tIdx];
      if (!trk) break;

      const ry = 124 + row * 32;
      const isCurrent = tIdx === st.currentTrackIndex;
      const isHovered =
        this.hoverUv &&
        this.hoverUv.x >= 24 &&
        this.hoverUv.x < 578 &&
        this.hoverUv.y >= ry &&
        this.hoverUv.y < ry + 31;

      if (isCurrent) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.fillRect(24, ry, 554, 30);
        ctx.fillStyle = album.labelStripe || '#38bdf8';
        ctx.fillRect(24, ry, 6, 30);
      } else if (isHovered) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.fillRect(24, ry, 554, 30);
      } else if (row % 2 === 1) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
        ctx.fillRect(24, ry, 554, 30);
      }

      // Track number or animated equalizer icon
      ctx.font = 'bold 15px "JetBrains Mono", Consolas, monospace';
      if (isCurrent && st.playing) {
        const pulse = Math.floor(elapsed * 8) % 3;
        const eqGlyph = ['ılı', 'lIl', 'ıIl'][pulse];
        ctx.fillStyle = '#4ade80';
        ctx.fillText(eqGlyph, 36, ry + 20);
      } else {
        ctx.fillStyle = isCurrent ? '#fde047' : '#94a3b8';
        ctx.fillText(trk.number, 38, ry + 20);
      }

      // Track title
      ctx.font = `${isCurrent ? '700' : '500'} 16px "Inter", "Segoe UI", sans-serif`;
      ctx.fillStyle = isCurrent ? '#ffffff' : isHovered ? '#f8fafc' : '#cbd5e1';
      const maxTitleChars = trk.artist && trk.artist !== album.artist ? 30 : 42;
      const cleanTitle = trk.title.length > maxTitleChars ? trk.title.slice(0, maxTitleChars - 1) + '…' : trk.title;
      ctx.fillText(cleanTitle, 78, ry + 20);

      // Optional sub-artist badge on right of row
      if (trk.artist && trk.artist !== album.artist) {
        ctx.font = '13px "Inter", "Segoe UI", sans-serif';
        ctx.fillStyle = '#94a3b8';
        ctx.textAlign = 'right';
        ctx.fillText(trk.artist.slice(0, 20), 568, ry + 20);
        ctx.textAlign = 'left';
      }
    }

    // Right Scrollbar & ▲ / ▼ Buttons (x: 584..616, y: 124..380)
    ctx.fillStyle = '#172030';
    ctx.fillRect(584, 124, 32, 34);
    ctx.fillRect(584, 346, 32, 34);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 16px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('▲', 600, 147);
    ctx.fillText('▼', 600, 369);
    ctx.textAlign = 'left';

    // Scroll track groove
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.fillRect(592, 164, 16, 176);
    if (tracks.length > this.visibleRows) {
      const thumbH = Math.max(24, (this.visibleRows / tracks.length) * 176);
      const thumbY = 164 + (this.scrollOffset / maxScroll) * (176 - thumbH);
      ctx.fillStyle = album.glowColor || '#60a5fa';
      ctx.fillRect(592, thumbY, 16, thumbH);
    }

    // 4. Progress Seek Scrubber Bar (y: 392..408)
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 14px "JetBrains Mono", monospace';
    ctx.fillText(formatTime(st.currentTime), 24, 405);
    ctx.textAlign = 'right';
    ctx.fillText(formatTime(st.duration), 616, 405);
    ctx.textAlign = 'left';

    const barX = 92;
    const barW = 456;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(barX, 395, barW, 8);
    const prog = st.duration > 0 ? Math.min(1, st.currentTime / st.duration) : 0;
    ctx.fillStyle = album.glowColor || '#38bdf8';
    ctx.fillRect(barX, 395, barW * prog, 8);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(barX + barW * prog - 3, 392, 6, 14);

    // 5. Bottom Interactive Transport Buttons (y: 420..458)
    const btns = [
      { x: 24, w: 130, txt: '⏮ TRƯỚC', accent: false },
      { x: 164, w: 176, txt: st.playing ? '⏸ TẠM DỪNG' : '▶ PHÁT NHẠC', accent: true },
      { x: 350, w: 130, txt: 'TIẾP ⏭', accent: false },
      { x: 490, w: 126, txt: '⏏ NHẢ BĂNG', accent: false }
    ];
    btns.forEach((b) => {
      const hov =
        this.hoverUv &&
        this.hoverUv.x >= b.x &&
        this.hoverUv.x <= b.x + b.w &&
        this.hoverUv.y >= 420 &&
        this.hoverUv.y <= 458;
      ctx.fillStyle = b.accent
        ? hov
          ? album.glowColor
          : album.labelStripe
        : hov
          ? '#334155'
          : '#1e293b';
      ctx.fillRect(b.x, 420, b.w, 36);
      ctx.strokeStyle = 'rgba(255,255,255,0.2)';
      ctx.strokeRect(b.x, 420, b.w, 36);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 14px "Inter", "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(b.txt, b.x + b.w / 2, 443);
      ctx.textAlign = 'left';
    });

    // Dynamic bass-reactive room glow color!
    const baseRgb = album.glowRgb || [0.24, 0.74, 0.98];
    const bassBoost = st.playing ? (bars[0] || 0) * 0.25 : 0;
    this._setTargetGlow(
      Math.min(1, baseRgb[0] + bassBoost),
      Math.min(1, baseRgb[1] + bassBoost * 0.7),
      Math.min(1, baseRgb[2] + bassBoost * 0.7)
    );
  }

  // -------------------------------------------------------------------------
  // CH 2: 1990s BERLIN LATE-NIGHT WEATHER & DOPPLER RADAR
  // -------------------------------------------------------------------------
  _renderChannel2Radar(ctx, elapsed) {
    ctx.fillStyle = '#081a24';
    ctx.fillRect(0, 0, 640, 480);

    ctx.fillStyle = '#113a4d';
    ctx.fillRect(0, 0, 640, 56);
    ctx.fillStyle = '#7ef9ff';
    ctx.font = 'bold 21px "JetBrains Mono", monospace';
    ctx.fillText('SPÄT-TV BERLIN · REGENRADAR KREUZBERG', 26, 36);

    const rx = 215;
    const ry = 252;
    const rad = 148;

    ctx.strokeStyle = 'rgba(90, 230, 190, 0.32)';
    ctx.lineWidth = 1.5;
    [48, 98, 148].forEach((r) => {
      ctx.beginPath();
      ctx.arc(rx, ry, r, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.beginPath();
    ctx.moveTo(rx - rad, ry);
    ctx.lineTo(rx + rad, ry);
    ctx.moveTo(rx, ry - rad);
    ctx.lineTo(rx, ry + rad);
    ctx.stroke();

    const blobs = [
      { dx: -40 + Math.sin(elapsed * 0.3) * 18, dy: -28, r: 52, c: 'rgba(38, 198, 218, 0.42)' },
      { dx: 34 + Math.cos(elapsed * 0.25) * 20, dy: 22, r: 64, c: 'rgba(0, 230, 118, 0.38)' },
      { dx: 12, dy: -8, r: 28, c: 'rgba(255, 214, 0, 0.45)' }
    ];
    blobs.forEach((b) => {
      ctx.fillStyle = b.c;
      ctx.beginPath();
      ctx.arc(rx + b.dx, ry + b.dy, b.r, 0, Math.PI * 2);
      ctx.fill();
    });

    const angle = elapsed * 1.65;
    ctx.strokeStyle = '#5dff9e';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx + Math.cos(angle) * rad, ry + Math.sin(angle) * rad);
    ctx.stroke();
    ctx.lineWidth = 1;

    ctx.fillStyle = '#d4f7ff';
    ctx.font = 'bold 18px "JetBrains Mono", monospace';
    ctx.fillText('BERLIN-MITTE / 10997', 392, 118);
    ctx.font = '16px "JetBrains Mono", monospace';
    ctx.fillStyle = '#7ce8c8';
    ctx.fillText('TEMP     :  8.2 °C', 392, 162);
    ctx.fillText('NIEDERS. :  4.8 MM/H', 392, 196);
    ctx.fillText('WIND     :  WNW 14 KM/H', 392, 230);
    ctx.fillText('DRUCK    :  1004 HPA', 392, 264);
    ctx.fillText('SICHT    :  3.4 KM', 392, 298);

    ctx.fillStyle = '#0d2e3d';
    ctx.fillRect(0, 432, 640, 48);
    const ticker =
      '+++ DAUERREGEN ÜBER BERLIN BIS 05:00 UHR +++ CH1: VHS ALBUM PLAYER +++ CH3: TELETEXT NIGHTFAX +++ ';
    const offset = (elapsed * 75) % 920;
    ctx.fillStyle = '#ffe066';
    ctx.font = 'bold 17px "JetBrains Mono", monospace';
    ctx.fillText(ticker + ticker, 640 - offset, 462);

    this._setTargetGlow(0.16, 0.72, 0.68);
  }

  // -------------------------------------------------------------------------
  // CH 3: TELETEXT 100 NIGHTFAX
  // -------------------------------------------------------------------------
  _renderChannel3Teletext(ctx) {
    const pageData = TELETEXT_PAGES[this.teletextPage] || TELETEXT_PAGES[100];
    ctx.fillStyle = '#040608';
    ctx.fillRect(0, 0, 640, 480);

    const clock = new Date().toTimeString().slice(0, 8);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(`P${pageData.page}`, 26, 36);
    ctx.fillStyle = pageData.color;
    ctx.fillText(pageData.header, 96, 36);
    ctx.fillStyle = '#ffff55';
    ctx.fillText(clock, 512, 36);

    ctx.fillStyle = '#0038a8';
    ctx.fillRect(24, 48, 592, 42);
    ctx.fillStyle = '#ffff44';
    ctx.font = 'bold 21px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(pageData.banner, 38, 76);

    ctx.font = 'bold 19px "JetBrains Mono", Consolas, monospace';
    pageData.lines.forEach((line, i) => {
      const y = 122 + i * 23;
      if (line.startsWith('►')) ctx.fillStyle = '#ffff55';
      else if (line.startsWith(' ') && /\d{3}/.test(line.slice(0, 6))) ctx.fillStyle = '#55ffff';
      else if (line.includes('─') || line.includes('═')) ctx.fillStyle = '#3b82f6';
      else ctx.fillStyle = '#f2f6fa';
      ctx.fillText(line, 30, y);
    });

    const keys = [
      { bg: '#d92626', fg: '#fff', txt: '101 HUNGER' },
      { bg: '#1ca64c', fg: '#fff', txt: '102 MECH.' },
      { bg: '#e0b400', fg: '#000', txt: '104 VHS' },
      { bg: '#00a8cc', fg: '#000', txt: '100 INDEX' }
    ];
    keys.forEach((k, idx) => {
      const kx = 24 + idx * 149;
      ctx.fillStyle = k.bg;
      ctx.fillRect(kx, 432, 143, 32);
      ctx.fillStyle = k.fg;
      ctx.font = 'bold 16px "JetBrains Mono", monospace';
      ctx.fillText(k.txt, kx + 12, 454);
    });

    this._setTargetGlow(0.22, 0.58, 0.92);
  }

  // -------------------------------------------------------------------------
  // CH 4: PLAYABLE MINI-GAME — "PENGUIN TREK '94"
  // -------------------------------------------------------------------------
  _renderChannel4Game(ctx, dt, elapsed) {
    const g = this.game;
    const groundY = 368;

    if (!g.gameOver) {
      g.score += dt * 14;
      g.speed = Math.min(390, 215 + g.score * 0.25);

      g.py += g.pvy * dt;
      g.pvy -= 1150 * dt;
      if (g.py < 0) {
        g.py = 0;
        g.pvy = 0;
      }

      g.obstacles.forEach((o) => {
        o.x -= g.speed * dt;
      });
      if (g.obstacles[g.obstacles.length - 1].x < 360) {
        const gap = 220 + Math.random() * 170;
        g.obstacles.push({
          x: 660 + gap * 0.3,
          w: 28 + Math.floor(Math.random() * 18),
          h: 36 + Math.floor(Math.random() * 26),
          kind: Math.random() < 0.5 ? 'ice' : 'rack'
        });
      }
      g.obstacles = g.obstacles.filter((o) => o.x > -60);

      g.tapes.forEach((tp) => {
        tp.x -= g.speed * dt;
        if (!tp.collected && Math.abs(tp.x - 118) < 28 && Math.abs(g.py - tp.y) < 34) {
          tp.collected = true;
          g.score += 25;
          this.sound?.playPcBeep(990, 0.08);
        }
      });
      if (g.tapes.length === 0 || g.tapes[g.tapes.length - 1].x < 260) {
        g.tapes.push({ x: 680 + Math.random() * 140, y: 62 + Math.random() * 48, collected: false });
      }
      g.tapes = g.tapes.filter((tp) => tp.x > -40);

      for (const o of g.obstacles) {
        if (128 > o.x + 5 && 104 < o.x + o.w - 5 && g.py < o.h - 6) {
          g.gameOver = true;
          if (g.score > g.highScore) g.highScore = g.score;
          this.sound?.playPcBeep(155, 0.28);
          this.emit();
          break;
        }
      }
    }

    ctx.fillStyle = '#0d152c';
    ctx.fillRect(0, 0, 640, groundY);
    ctx.fillStyle = '#8ef9d0';
    ctx.font = 'bold 20px "JetBrains Mono", monospace';
    ctx.fillText('CH4 · PENGUIN TREK 1994', 28, 42);
    ctx.fillStyle = '#ffe566';
    ctx.fillText(
      `SCORE ${String(Math.floor(g.score)).padStart(4, '0')}   HI ${String(Math.floor(g.highScore)).padStart(4, '0')}`,
      332,
      42
    );

    ctx.fillStyle = '#1e335c';
    for (let i = 0; i < 7; i++) {
      const mx = ((i * 130 - elapsed * 25) % 820) - 120;
      ctx.beginPath();
      ctx.moveTo(mx, groundY);
      ctx.lineTo(mx + 65, 220 + (i % 2) * 35);
      ctx.lineTo(mx + 130, groundY);
      ctx.fill();
    }

    ctx.fillStyle = '#cfe7ff';
    ctx.fillRect(0, groundY, 640, 112);
    ctx.fillStyle = '#7faad4';
    ctx.fillRect(0, groundY, 640, 6);

    g.tapes.forEach((tp) => {
      if (tp.collected) return;
      const ty = groundY - tp.y - 16 + Math.sin(elapsed * 5) * 4;
      ctx.fillStyle = '#222831';
      ctx.fillRect(tp.x - 14, ty, 28, 16);
      ctx.fillStyle = '#ffca28';
      ctx.fillRect(tp.x - 10, ty + 4, 20, 5);
    });

    g.obstacles.forEach((o) => {
      const oy = groundY - o.h;
      if (o.kind === 'ice') {
        ctx.fillStyle = '#4fc3f7';
        ctx.beginPath();
        ctx.moveTo(o.x, groundY);
        ctx.lineTo(o.x + o.w * 0.5, oy);
        ctx.lineTo(o.x + o.w, groundY);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = '#2b3445';
        ctx.fillRect(o.x, oy, o.w, o.h);
        ctx.fillStyle = '#ff5252';
        ctx.fillRect(o.x + 5, oy + 6, 5, 4);
        ctx.fillStyle = '#69f0ae';
        ctx.fillRect(o.x + 14, oy + 6, 5, 4);
      }
    });

    const py = groundY - g.py;
    ctx.fillStyle = '#101622';
    ctx.fillRect(104, py - 36, 24, 34);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(112, py - 28, 13, 22);
    ctx.fillStyle = '#ff9800';
    ctx.fillRect(128, py - 31, 8, 5);
    const stepShift = g.py > 2 ? 0 : Math.sin(elapsed * 18) * 3;
    ctx.fillRect(106 + stepShift, py - 3, 8, 4);
    ctx.fillRect(118 - stepShift, py - 3, 8, 4);

    ctx.font = 'bold 16px "JetBrains Mono", monospace';
    ctx.fillStyle = '#1b3556';
    ctx.fillText('SPACE / UP / CLICK SCREEN TO JUMP · COLLECT VHS TAPES', 52, 438);

    if (g.gameOver) {
      ctx.fillStyle = 'rgba(8, 12, 24, 0.82)';
      ctx.fillRect(130, 165, 380, 118);
      ctx.strokeStyle = '#8ef9d0';
      ctx.strokeRect(130, 165, 380, 118);
      ctx.fillStyle = '#ff6b6b';
      ctx.font = 'bold 26px "JetBrains Mono", monospace';
      ctx.fillText('TREK INTERRUPTED', 188, 212);
      ctx.fillStyle = '#ffffff';
      ctx.font = '17px "JetBrains Mono", monospace';
      ctx.fillText('CLICK TV OR PRESS SPACE TO RETRY', 156, 254);
    }

    this._setTargetGlow(0.32, 0.68, 0.94);
  }

  _renderCrtPost(ctx) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
    for (let y = 0; y < 480; y += 4) {
      ctx.fillRect(0, y, 640, 1.5);
    }
    const vig = ctx.createRadialGradient(320, 240, 205, 320, 240, 420);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, 640, 480);
  }
}
