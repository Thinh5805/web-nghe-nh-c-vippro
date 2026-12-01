function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function normalizeSearchText(str = '') {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .trim();
}

export class CrtScreenRenderer {
  constructor(soundEngine, albumPlayer) {
    this.sound = soundEngine;
    this.albumPlayer = albumPlayer;

    this.canvas = document.createElement('canvas');
    this.canvas.width = 640;
    this.canvas.height = 480;
    this.ctx = this.canvas.getContext('2d');

    // Pure Music TV state (Only Power On/Off + Music Player!)
    this.powered = true;
    this.powerAnim = 1.0;
    this.staticTimer = 0.16;

    // Song Search & Up/Down Arrow Cursor state
    this.searchQuery = '';
    this.searchFocused = false;
    this.onRequestSearchFocus = null;

    this.visibleRows = 7;
    this.scrollOffset = 0;
    this.cursorIndex = 0; // Highlighted row controlled by Up/Down arrows!
    this.hoverUv = null;

    // Dynamic ambient room bounce color
    this.glowColor = { r: 0.24, g: 0.68, b: 0.96 };
    this.targetGlow = { r: 0.24, g: 0.68, b: 0.96 };

    this.listeners = new Set();

    let prevAlbumId = null;
    let prevTrackIdx = -1;
    this.albumPlayer?.onChange((st) => {
      const albId = st.currentAlbum?.id || null;
      if (albId !== prevAlbumId) {
        prevAlbumId = albId;
        this.scrollOffset = 0;
        this.cursorIndex = st.currentTrackIndex || 0;
        if (albId) {
          this.powered = true;
          this.staticTimer = 0.18;
        }
      }
      if (st.currentAlbum && st.currentTrackIndex !== prevTrackIdx) {
        prevTrackIdx = st.currentTrackIndex;
        if (!this.searchQuery.trim()) {
          this.cursorIndex = st.currentTrackIndex;
          this._ensureCursorVisible(st.currentAlbum.tracks.length);
        }
      }
      this.emit();
    });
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
      searchQuery: this.searchQuery,
      cursorIndex: this.cursorIndex,
      currentAlbum: this.albumPlayer?.currentAlbum || null,
      playing: this.albumPlayer?.playing || false
    };
  }

  // Returns current list of selectable items on the TV screen:
  // - If searching: matching songs across current album first, then other albums
  // - Else if an album is loaded: all songs in currentAlbum
  // - Else (standby disc menu): all available albums/discs
  getDisplayItems() {
    const st = this.albumPlayer?.getState();
    const albums = st?.albums || [];
    const curAlbum = st?.currentAlbum || null;
    const q = normalizeSearchText(this.searchQuery);

    if (q) {
      const results = [];
      const orderedAlbums = curAlbum
        ? [curAlbum, ...albums.filter((a) => a.id !== curAlbum.id)]
        : albums;

      orderedAlbums.forEach((alb) => {
        alb.tracks.forEach((trk, tIdx) => {
          const hay = normalizeSearchText(`${trk.title} ${trk.artist} ${alb.title}`);
          if (hay.includes(q)) {
            results.push({
              kind: 'track',
              album: alb,
              track: trk,
              trackIndex: tIdx,
              fromOtherAlbum: !curAlbum || alb.id !== curAlbum.id
            });
          }
        });
      });
      return results;
    }

    if (curAlbum) {
      return curAlbum.tracks.map((trk, tIdx) => ({
        kind: 'track',
        album: curAlbum,
        track: trk,
        trackIndex: tIdx,
        fromOtherAlbum: false
      }));
    }

    return albums.map((alb, aIdx) => ({
      kind: 'album',
      album: alb,
      albumIndex: aIdx
    }));
  }

  setSearchQuery(query) {
    this.searchQuery = query || '';
    this.cursorIndex = 0;
    this.scrollOffset = 0;
    if (!this.powered && this.searchQuery) {
      this.powered = true;
    }
    this.emit();
  }

  clearSearch() {
    if (!this.searchQuery) return;
    this.searchQuery = '';
    const curIdx = this.albumPlayer?.currentTrackIndex || 0;
    this.cursorIndex = curIdx;
    const total = this.getDisplayItems().length;
    this._ensureCursorVisible(total);
    this.sound?.playUiClick();
    this.emit();
  }

  _ensureCursorVisible(totalItems) {
    if (totalItems <= 0) {
      this.scrollOffset = 0;
      return;
    }
    this.cursorIndex = Math.max(0, Math.min(totalItems - 1, this.cursorIndex));
    if (this.cursorIndex < this.scrollOffset) {
      this.scrollOffset = this.cursorIndex;
    } else if (this.cursorIndex >= this.scrollOffset + this.visibleRows) {
      this.scrollOffset = Math.max(
        0,
        Math.min(totalItems - this.visibleRows, this.cursorIndex - this.visibleRows + 1)
      );
    }
  }

  // Up / Down Arrow Selection!
  moveCursor(delta) {
    if (!this.powered) {
      this.togglePower();
      return;
    }
    const items = this.getDisplayItems();
    if (!items.length) return;

    this.cursorIndex = (this.cursorIndex + delta + items.length) % items.length;
    this._ensureCursorVisible(items.length);
    this.sound?.playUiClick();
    this.emit();
  }

  // Play whichever song or disc is currently highlighted by the Up/Down arrow cursor!
  async activateCursor() {
    if (!this.powered) {
      this.togglePower();
      return;
    }
    const items = this.getDisplayItems();
    const chosen = items[this.cursorIndex];
    if (!chosen) return;

    if (chosen.kind === 'album') {
      await this.albumPlayer.selectAlbum(chosen.album, { autoStart: true, startTrackIndex: 0 });
    } else if (chosen.kind === 'track') {
      if (this.albumPlayer.currentAlbum?.id !== chosen.album.id) {
        await this.albumPlayer.selectAlbum(chosen.album, {
          autoStart: true,
          startTrackIndex: chosen.trackIndex
        });
      } else {
        await this.albumPlayer.playTrack(chosen.trackIndex);
      }
    }
    this.emit();
  }

  scrollTracks(deltaRows) {
    const items = this.getDisplayItems();
    const maxScroll = Math.max(0, items.length - this.visibleRows);
    this.scrollOffset = Math.max(0, Math.min(maxScroll, this.scrollOffset + deltaRows));
  }

  togglePower() {
    this.powered = !this.powered;
    this.sound?.playTvPower(this.powered);
    this.sound?.setTvState(this.powered, this.powered && !!this.albumPlayer?.playing);
    if (!this.powered && this.albumPlayer?.playing) {
      this.albumPlayer.togglePlay();
    }
    if (this.powered) {
      this.staticTimer = 0.16;
    }
    this.emit();
  }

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
    if (!this.powered) return false;
    this.moveCursor(deltaY > 0 ? 1 : -1);
    return true;
  }

  // Click directly on the 3D CRT TV Screen
  handleScreenClick(uvX, uvY) {
    if (!this.powered) {
      this.togglePower();
      return;
    }

    const px = uvX * 640;
    const py = (1 - uvY) * 480;
    const items = this.getDisplayItems();
    const curAlbum = this.albumPlayer?.currentAlbum;

    // 1. Top-right Power Off button [⏻ TẮT] (x: 556..618, y: 14..44)
    if (px >= 556 && px <= 620 && py >= 12 && py <= 46) {
      this.togglePower();
      return;
    }

    // 2. Top-right Auto-play toggle [↻ TỰ ĐỘNG] (x: 422..550, y: 14..44)
    if (curAlbum && px >= 420 && px <= 552 && py >= 12 && py <= 46) {
      this.albumPlayer.toggleAutoPlay();
      return;
    }

    // 3. Search Bar on CRT TV (x: 22..618, y: 100..138)
    if (px >= 20 && px <= 620 && py >= 98 && py <= 138) {
      if (this.searchQuery && px >= 574) {
        this.clearSearch();
      } else {
        this.onRequestSearchFocus?.();
      }
      return;
    }

    // 4. Right-Side Up / Down Arrow Buttons on TV (x: 570..620, y: 144..376)
    if (px >= 570 && px <= 622 && py >= 142 && py <= 376) {
      if (py <= 220) {
        this.moveCursor(-1);
      } else if (py >= 298) {
        this.moveCursor(1);
      } else {
        const maxScroll = Math.max(1, items.length - this.visibleRows);
        const ratio = (py - 220) / (298 - 220);
        this.scrollOffset = Math.max(0, Math.min(maxScroll, Math.round(ratio * maxScroll)));
      }
      return;
    }

    // 5. Tracklist / Disc rows (x: 22..568, y: 144..375 -> 7 rows * 33px)
    if (px >= 20 && px < 570 && py >= 144 && py <= 376) {
      const row = Math.floor((py - 144) / 33);
      const itemIdx = this.scrollOffset + row;
      if (items[itemIdx]) {
        this.cursorIndex = itemIdx;
        this.activateCursor();
      }
      return;
    }

    // 6. Seek Progress Bar (x: 22..618, y: 382..408)
    if (curAlbum && px >= 84 && px <= 556 && py >= 380 && py <= 410) {
      const ratio = (px - 88) / (552 - 88);
      this.albumPlayer.seekToRatio(ratio);
      return;
    }

    // 7. Bottom Transport Buttons (y: 414..462)
    if (py >= 414 && py <= 464) {
      if (!curAlbum) {
        if (px >= 22 && px < 190) this.moveCursor(-1);
        else if (px >= 198 && px < 442) this.activateCursor();
        else if (px >= 450 && px <= 618) this.moveCursor(1);
        return;
      }

      if (px >= 22 && px < 118) {
        this.albumPlayer.prevTrack();
      } else if (px >= 124 && px < 286) {
        // If user moved arrow cursor to a different track, Enter/Play starts that track; otherwise toggle Play/Pause!
        const sel = items[this.cursorIndex];
        if (
          sel?.kind === 'track' &&
          (sel.album.id !== curAlbum.id || sel.trackIndex !== this.albumPlayer.currentTrackIndex)
        ) {
          this.activateCursor();
        } else {
          this.albumPlayer.togglePlay();
        }
      } else if (px >= 292 && px < 388) {
        this.albumPlayer.nextTrack();
      } else if (px >= 394 && px < 462) {
        this.moveCursor(-1);
      } else if (px >= 468 && px < 536) {
        this.moveCursor(1);
      } else if (px >= 542 && px <= 618) {
        this.albumPlayer.ejectAlbum();
      }
    }
  }

  // =========================================================================
  // FRAME UPDATE & RENDERING (640x480)
  // =========================================================================

  update(dt, elapsed) {
    const targetPower = this.powered ? 1.0 : 0.0;
    this.powerAnim += (targetPower - this.powerAnim) * Math.min(1, dt * 11);
    if (this.staticTimer > 0) this.staticTimer = Math.max(0, this.staticTimer - dt);

    const ctx = this.ctx;
    ctx.save();

    if (this.powerAnim < 0.03) {
      ctx.fillStyle = '#05070a';
      ctx.fillRect(0, 0, 640, 480);
      if (this.hoverUv) {
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.font = 'bold 18px "Inter", "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('⏻ NHẤP ĐỂ BẬT TV NGHE NHẠC', 320, 246);
        ctx.textAlign = 'left';
      }
      this._setTargetGlow(0.02, 0.03, 0.04);
      ctx.restore();
      this._smoothGlow(dt);
      return;
    }

    if (this.staticTimer > 0.02) {
      this._renderStaticSnow(ctx);
      this._setTargetGlow(0.45, 0.55, 0.68);
    } else {
      this._renderMusicPlayerScreen(ctx, elapsed);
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

  _renderMusicPlayerScreen(ctx, elapsed) {
    const st = this.albumPlayer?.getState();
    const album = st?.currentAlbum;
    const curTrack = st?.currentTrack;
    const items = this.getDisplayItems();

    const accent = album?.labelStripe || '#0284c7';
    const glowHex = album?.glowColor || '#38bdf8';

    // Deep dark CRT backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 0, 480);
    bgGrad.addColorStop(0, '#0d1524');
    bgGrad.addColorStop(0.55, '#090e18');
    bgGrad.addColorStop(1, '#060910');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 640, 480);

    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, 640, 5);

    // -----------------------------------------------------------------------
    // 1. HEADER BAR (Active Song Cover + Title + Auto-Play + Power Off + Spectrum)
    // -----------------------------------------------------------------------
    ctx.fillStyle = '#162032';
    ctx.fillRect(22, 15, 76, 76);

    // Show the cover art of whichever song is highlighted by cursor (if on a song) or currently playing!
    const cursorItem = items[this.cursorIndex];
    const previewTrackCoverImg =
      cursorItem?.kind === 'track' && cursorItem.track?.coverUrl
        ? this.albumPlayer.getCoverImage(cursorItem.track.coverUrl)
        : null;
    const activeCoverImg =
      previewTrackCoverImg || this.albumPlayer?.getActiveCoverImage() || album?.coverImg || null;

    if (activeCoverImg) {
      ctx.drawImage(activeCoverImg, 22, 15, 76, 76);
    } else {
      ctx.fillStyle = accent;
      ctx.fillRect(22, 15, 76, 76);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 26px "Inter", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('♪', 60, 63);
      ctx.textAlign = 'left';
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(22, 15, 76, 76);

    if (album) {
      ctx.fillStyle = glowHex;
      ctx.font = 'bold 12px "JetBrains Mono", Consolas, monospace';
      ctx.fillText(`${album.code} · ${album.title.toUpperCase()} (${album.trackCount} BÀI)`, 110, 29);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 19px "Inter", "Segoe UI", sans-serif';
      const songHeading = curTrack ? `${curTrack.number}. ${curTrack.title}` : album.title;
      ctx.fillText(songHeading.slice(0, 25), 110, 55);

      const statusIcon = st.loading ? '⏳' : st.playing ? '▶' : '⏸';
      ctx.fillStyle = st.playing ? '#fde047' : '#94a3b8';
      ctx.font = '600 14px "Inter", "Segoe UI", sans-serif';
      const subArtist = curTrack?.artist || album.artist;
      ctx.fillText(`${statusIcon} ${subArtist}`.slice(0, 32), 110, 79);

      // [↻ TỰ ĐỘNG] button (424..550, 15..43)
      ctx.fillStyle = st.autoPlay ? '#166534' : '#1e293b';
      ctx.fillRect(424, 15, 126, 28);
      ctx.strokeStyle = st.autoPlay ? '#4ade80' : '#475569';
      ctx.strokeRect(424, 15, 126, 28);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 12px "Inter", "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(st.autoPlay ? '↻ TỰ ĐỘNG: BẬT' : '↻ TỰ ĐỘNG: TẮT', 487, 34);
      ctx.textAlign = 'left';
    } else {
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 13px "JetBrains Mono", monospace';
      ctx.fillText('TV MUSIC PLAYER · SẴN SÀNG', 110, 32);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 21px "Inter", "Segoe UI", sans-serif';
      ctx.fillText('CHỌN ĐĨA NHẠC HOẶC TÌM BÀI HÁT', 110, 60);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '14px "Inter", "Segoe UI", sans-serif';
      ctx.fillText('Dùng phím ▲ / ▼ + Enter hoặc ấn đĩa bên trái TV', 110, 82);
    }

    // [⏻ TẮT] Power Off button on TV top-right (556..618, 15..43)
    ctx.fillStyle = '#3f1d24';
    ctx.fillRect(556, 15, 62, 28);
    ctx.strokeStyle = '#f87171';
    ctx.strokeRect(556, 15, 62, 28);
    ctx.fillStyle = '#fecaca';
    ctx.font = 'bold 12px "Inter", "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⏻ TẮT', 587, 34);
    ctx.textAlign = 'left';

    // Live 6-Bar Spectrum Visualizer (x: 526..618, y: 50..90)
    const bars = this.sound ? this.sound.getVisualizerBars(6) : new Array(6).fill(0.1);
    bars.forEach((v, i) => {
      const bx = 528 + i * 15.5;
      const bh = Math.max(4, Math.round(v * 38));
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      ctx.fillRect(bx, 52, 11, 38);
      ctx.fillStyle = st?.playing ? glowHex : '#475569';
      ctx.fillRect(bx, 90 - bh, 11, bh);
    });

    // -----------------------------------------------------------------------
    // 2. SONG SEARCH BAR RIGHT ON CRT TV (x: 22..618, y: 100..134)
    // -----------------------------------------------------------------------
    const searchHovered =
      this.hoverUv &&
      this.hoverUv.x >= 22 &&
      this.hoverUv.x <= 618 &&
      this.hoverUv.y >= 100 &&
      this.hoverUv.y <= 136;

    ctx.fillStyle = this.searchFocused ? '#13233b' : searchHovered ? '#111d30' : '#0c1422';
    ctx.fillRect(22, 100, 596, 34);
    ctx.strokeStyle = this.searchFocused ? '#38bdf8' : 'rgba(255,255,255,0.22)';
    ctx.lineWidth = this.searchFocused ? 2 : 1;
    ctx.strokeRect(22, 100, 596, 34);
    ctx.lineWidth = 1;

    const blinkCaret = this.searchFocused && Math.floor(elapsed * 2.5) % 2 === 0 ? '|' : '';
    ctx.font = '500 15px "Inter", "Segoe UI", sans-serif';
    if (this.searchQuery) {
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`🔍 ${this.searchQuery}${blinkCaret}`, 34, 122);

      // Clear [✕] button
      ctx.fillStyle = '#334155';
      ctx.fillRect(580, 104, 34, 26);
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.fillText('✕', 597, 122);
      ctx.textAlign = 'left';
    } else {
      ctx.fillStyle = this.searchFocused ? '#bae6fd' : '#64748b';
      ctx.fillText(
        `🔍 Tìm bài hát hoặc ca sĩ trên TV...${blinkCaret}`,
        34,
        122
      );
    }

    // -----------------------------------------------------------------------
    // 3. SCROLLABLE SONG / DISC LIST WITH ▲ / ▼ CURSOR SELECTION (y: 144..375)
    // -----------------------------------------------------------------------
    const maxScroll = Math.max(0, items.length - this.visibleRows);
    this.cursorIndex = items.length ? Math.max(0, Math.min(items.length - 1, this.cursorIndex)) : 0;
    this.scrollOffset = Math.max(0, Math.min(maxScroll, this.scrollOffset));

    if (items.length === 0) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '16px "Inter", "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`Không tìm thấy bài hát nào khớp với "${this.searchQuery}"`, 295, 255);
      ctx.textAlign = 'left';
    } else {
      for (let row = 0; row < this.visibleRows; row++) {
        const idx = this.scrollOffset + row;
        const item = items[idx];
        if (!item) break;

        const ry = 144 + row * 33;
        const isCursor = idx === this.cursorIndex;
        const isHovered =
          this.hoverUv &&
          this.hoverUv.x >= 22 &&
          this.hoverUv.x < 568 &&
          this.hoverUv.y >= ry &&
          this.hoverUv.y < ry + 31;

        if (item.kind === 'album') {
          const alb = item.album;
          ctx.fillStyle = isCursor
            ? 'rgba(56, 189, 248, 0.22)'
            : isHovered
              ? 'rgba(255,255,255,0.09)'
              : 'rgba(255,255,255,0.035)';
          ctx.fillRect(22, ry, 544, 31);
          ctx.fillStyle = alb.labelStripe || '#38bdf8';
          ctx.fillRect(22, ry, 6, 31);
          if (isCursor) {
            ctx.strokeStyle = '#38bdf8';
            ctx.strokeRect(22, ry, 544, 31);
          }

          ctx.fillStyle = isCursor ? '#fde047' : '#94a3b8';
          ctx.font = 'bold 15px "JetBrains Mono", monospace';
          ctx.fillText(isCursor ? '►' : '💿', 34, ry + 21);

          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 16px "Inter", "Segoe UI", sans-serif';
          ctx.fillText(`${alb.title} — ${alb.artist}`, 64, ry + 21);

          ctx.fillStyle = '#7dd3fc';
          ctx.font = 'bold 14px "JetBrains Mono", monospace';
          ctx.textAlign = 'right';
          ctx.fillText(`${alb.trackCount} bài`, 554, ry + 21);
          ctx.textAlign = 'left';
        } else {
          const trk = item.track;
          const isPlayingTrack =
            album?.id === item.album.id && item.trackIndex === st.currentTrackIndex;

          ctx.fillStyle = isCursor
            ? 'rgba(56, 189, 248, 0.22)'
            : isPlayingTrack
              ? 'rgba(255, 255, 255, 0.12)'
              : isHovered
                ? 'rgba(255, 255, 255, 0.07)'
                : row % 2 === 1
                  ? 'rgba(255, 255, 255, 0.025)'
                  : 'transparent';
          ctx.fillRect(22, ry, 544, 31);

          if (isPlayingTrack) {
            ctx.fillStyle = accent;
            ctx.fillRect(22, ry, 5, 31);
          }
          if (isCursor) {
            ctx.strokeStyle = '#7dd3fc';
            ctx.strokeRect(22, ry, 544, 31);
          }

          // Cursor arrow + Track number / Equalizer
          ctx.font = 'bold 14px "JetBrains Mono", Consolas, monospace';
          if (isPlayingTrack && st.playing) {
            const eqGlyph = ['ılı', 'lIl', 'ıIl'][Math.floor(elapsed * 8) % 3];
            ctx.fillStyle = '#4ade80';
            ctx.fillText(eqGlyph, 32, ry + 20);
          } else {
            ctx.fillStyle = isCursor ? '#fde047' : '#94a3b8';
            ctx.fillText(isCursor ? `►${trk.number}` : ` ${trk.number}`, 30, ry + 20);
          }

          // Song Title
          ctx.font = `${isPlayingTrack || isCursor ? '700' : '500'} 15.5px "Inter", "Segoe UI", sans-serif`;
          ctx.fillStyle = isPlayingTrack || isCursor ? '#ffffff' : '#cbd5e1';
          const rightTag = item.fromOtherAlbum
            ? `[${item.album.title}]`
            : trk.artist && trk.artist !== item.album.artist
              ? trk.artist
              : '';
          const maxChars = rightTag ? 29 : 41;
          const cleanTitle =
            trk.title.length > maxChars ? trk.title.slice(0, maxChars - 1) + '…' : trk.title;
          ctx.fillText(cleanTitle, 76, ry + 20);

          if (rightTag) {
            ctx.font = '12.5px "Inter", "Segoe UI", sans-serif';
            ctx.fillStyle = item.fromOtherAlbum ? '#7dd3fc' : '#94a3b8';
            ctx.textAlign = 'right';
            ctx.fillText(rightTag.slice(0, 19), 556, ry + 20);
            ctx.textAlign = 'left';
          }
        }
      }
    }

    // Right-Side Large ▲ / ▼ Arrow Buttons on CRT TV (x: 574..618, y: 144..375)
    const upHov =
      this.hoverUv &&
      this.hoverUv.x >= 572 &&
      this.hoverUv.x <= 620 &&
      this.hoverUv.y >= 144 &&
      this.hoverUv.y <= 218;
    const dnHov =
      this.hoverUv &&
      this.hoverUv.x >= 572 &&
      this.hoverUv.x <= 620 &&
      this.hoverUv.y >= 300 &&
      this.hoverUv.y <= 375;

    ctx.fillStyle = upHov ? '#2563eb' : '#17253b';
    ctx.fillRect(574, 144, 44, 72);
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.35)';
    ctx.strokeRect(574, 144, 44, 72);

    ctx.fillStyle = dnHov ? '#2563eb' : '#17253b';
    ctx.fillRect(574, 303, 44, 72);
    ctx.strokeRect(574, 303, 44, 72);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('▲', 596, 188);
    ctx.fillText('▼', 596, 347);
    ctx.textAlign = 'left';

    // Scroll thumb between ▲ and ▼
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(588, 222, 16, 75);
    if (items.length > this.visibleRows) {
      const thumbH = Math.max(16, (this.visibleRows / items.length) * 75);
      const thumbY = 222 + (this.scrollOffset / maxScroll) * (75 - thumbH);
      ctx.fillStyle = glowHex;
      ctx.fillRect(588, thumbY, 16, thumbH);
    }

    // -----------------------------------------------------------------------
    // 4. PROGRESS BAR & BOTTOM TRANSPORT BAR (y: 386..458)
    // -----------------------------------------------------------------------
    if (album) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 13px "JetBrains Mono", monospace';
      ctx.fillText(formatTime(st.currentTime), 22, 401);
      ctx.textAlign = 'right';
      ctx.fillText(formatTime(st.duration), 618, 401);
      ctx.textAlign = 'left';

      const barX = 88;
      const barW = 464;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(barX, 392, barW, 7);
      const prog = st.duration > 0 ? Math.min(1, st.currentTime / st.duration) : 0;
      ctx.fillStyle = glowHex;
      ctx.fillRect(barX, 392, barW * prog, 7);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(barX + barW * prog - 3, 389, 6, 13);

      const sel = items[this.cursorIndex];
      const cursorOnDifferentSong =
        sel?.kind === 'track' &&
        (sel.album.id !== album.id || sel.trackIndex !== st.currentTrackIndex);

      const btns = [
        { x: 22, w: 94, txt: '⏮ TRƯỚC', primary: false },
        {
          x: 124,
          w: 160,
          txt: cursorOnDifferentSong ? '⏎ PHÁT CHỌN' : st.playing ? '⏸ TẠM DỪNG' : '▶ PHÁT NHẠC',
          primary: true
        },
        { x: 292, w: 94, txt: 'TIẾP ⏭', primary: false },
        { x: 394, w: 66, txt: '▲ LÊN', primary: false },
        { x: 468, w: 66, txt: '▼ XUỐNG', primary: false },
        { x: 542, w: 76, txt: '⏏ ĐĨA', primary: false }
      ];

      btns.forEach((b) => {
        const hov =
          this.hoverUv &&
          this.hoverUv.x >= b.x &&
          this.hoverUv.x <= b.x + b.w &&
          this.hoverUv.y >= 418 &&
          this.hoverUv.y <= 458;
        ctx.fillStyle = b.primary ? (hov ? glowHex : accent) : hov ? '#334155' : '#1b2434';
        ctx.fillRect(b.x, 418, b.w, 38);
        ctx.strokeStyle = 'rgba(255,255,255,0.2)';
        ctx.strokeRect(b.x, 418, b.w, 38);

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 12.5px "Inter", "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(b.txt, b.x + b.w / 2, 442);
        ctx.textAlign = 'left';
      });
    } else {
      // Standby Disc Selector bottom bar
      const btns = [
        { x: 22, w: 164, txt: '▲ LÊN', primary: false },
        { x: 198, w: 244, txt: '⏎ MỞ ĐĨA ĐANG CHỌN', primary: true },
        { x: 454, w: 164, txt: '▼ XUỐNG', primary: false }
      ];
      btns.forEach((b) => {
        ctx.fillStyle = b.primary ? '#0284c7' : '#1b2434';
        ctx.fillRect(b.x, 416, b.w, 40);
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.strokeRect(b.x, 416, b.w, 40);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 14px "Inter", "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(b.txt, b.x + b.w / 2, 441);
        ctx.textAlign = 'left';
      });
    }

    const baseRgb = album?.glowRgb || [0.2, 0.58, 0.96];
    const bassBoost = st?.playing ? (bars[0] || 0) * 0.25 : 0;
    this._setTargetGlow(
      Math.min(1, baseRgb[0] + bassBoost),
      Math.min(1, baseRgb[1] + bassBoost * 0.7),
      Math.min(1, baseRgb[2] + bassBoost * 0.7)
    );
  }

  _renderCrtPost(ctx) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.13)';
    for (let y = 0; y < 480; y += 4) {
      ctx.fillRect(0, y, 640, 1.5);
    }
    const vig = ctx.createRadialGradient(320, 240, 210, 320, 240, 420);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.4)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, 640, 480);
  }
}
