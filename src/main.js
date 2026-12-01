import { SoundEngine } from './audio/SoundEngine.js';
import { AlbumPlayer } from './audio/AlbumPlayer.js';
import { CrtScreenRenderer } from './tv/CrtScreenRenderer.js';
import { BasicTerminal } from './pc/BasicTerminal.js';
import { RoomScene } from './scene/RoomScene.js';

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// Initialize core engines
const sound = new SoundEngine();
const albumPlayer = new AlbumPlayer(sound);
const crt = new CrtScreenRenderer(sound, albumPlayer);
const basic = new BasicTerminal(sound);

let effectiveFidelity = 'hifi';
let isDraggingSeek = false;

// DOM references
const vhsShelfEl = document.getElementById('vhs-shelf-inline');
const lofiAlbumGridEl = document.getElementById('lofi-album-grid');

const hifiWrap = document.getElementById('hifi-stage-wrap');
const lofiBanner = document.getElementById('lofi-banner');
const roomContainer = document.getElementById('room-canvas-container');
const tooltipEl = document.getElementById('room-tooltip');
const soundInviteBtn = document.getElementById('room-sound-invite');
const pcOverlayBar = document.getElementById('pc-overlay-bar');

const btnAudioStart = document.getElementById('btn-audio-start');
const audioStatusLabel = document.getElementById('audio-status-label');
const headerTrackCode = document.getElementById('header-track-code');
const btnTrackNext = document.getElementById('btn-track-next');
const btnRainToggle = document.getElementById('btn-rain-toggle');
const btnMuteToggle = document.getElementById('btn-mute-toggle');
const headerVuBars = Array.from(document.querySelectorAll('#header-vu span'));

const sliderMasterVol = document.getElementById('slider-master-vol');
const sliderRainVol = document.getElementById('slider-rain-vol');

// TV Controls & Search Input
const btnTvPower = document.getElementById('btn-tv-power');
const tvSearchInput = document.getElementById('tv-search-input');
const btnTvUp = document.getElementById('btn-tv-up');
const btnTvDown = document.getElementById('btn-tv-down');
const btnTvEnter = document.getElementById('btn-tv-enter');
const btnVcrPlay = document.getElementById('btn-vcr-play');

// Synchronized Now-Playing Drawer DOM
const nowPlayingDrawer = document.getElementById('vcr-nowplaying-drawer');
const drawerCoverEl = document.getElementById('drawer-album-cover');
const drawerCodeEl = document.getElementById('drawer-album-code');
const drawerTitleEl = document.getElementById('drawer-album-title');
const drawerNowTrackEl = document.getElementById('drawer-now-track');
const drawerBtnPrev = document.getElementById('drawer-btn-prev');
const drawerBtnPlay = document.getElementById('drawer-btn-play');
const drawerBtnNext = document.getElementById('drawer-btn-next');
const drawerBtnAuto = document.getElementById('drawer-btn-auto');
const drawerBtnEject = document.getElementById('drawer-btn-eject');
const drawerSeekSlider = document.getElementById('drawer-seek-slider');
const drawerTimeCur = document.getElementById('drawer-time-cur');
const drawerTimeDur = document.getElementById('drawer-time-dur');
const drawerTracklistEl = document.getElementById('drawer-tracklist');

// 1. Boot Three.js Interactive 3D Room
const roomScene = new RoomScene({
  container: roomContainer,
  soundEngine: sound,
  albumPlayer,
  crtRenderer: crt,
  basicTerminal: basic,
  onHoverChange: (label) => {
    if (label) {
      tooltipEl.textContent = label;
      tooltipEl.hidden = false;
    } else {
      tooltipEl.hidden = true;
    }
  },
  onStationChange: (station) => {
    document.querySelectorAll('.station-btn').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.station === station);
    });
    pcOverlayBar.hidden = station !== 'pc';
  }
});

// Clicking the Search Box directly on the 3D CRT TV focuses tvSearchInput!
crt.onRequestSearchFocus = () => {
  if (effectiveFidelity === 'hifi' && roomScene.stationKey !== 'tv') {
    roomScene.setStation('tv');
  }
  tvSearchInput.focus();
};

// 2. Render Disc / Album Shelves
function renderAlbumShelves(albums, activeAlbumId) {
  if (!albums.length) {
    vhsShelfEl.innerHTML = `<span class="strip-label">ĐĨA NHẠC</span><span class="mono-dim">Chưa có đĩa nhạc trong thư mục nhạc/</span>`;
    if (lofiAlbumGridEl) lofiAlbumGridEl.innerHTML = '';
    return;
  }

  vhsShelfEl.innerHTML =
    `<span class="strip-label">ĐĨA NHẠC</span>` +
    albums
      .map(
        (alb) => `
        <button
          type="button"
          class="vhs-cassette-chip ${alb.id === activeAlbumId ? 'is-loaded' : ''}"
          data-album-id="${alb.id}"
          title="Mở đĩa nhạc ${alb.title} — ${alb.artist}"
        >
          <span class="spine-dot" style="background:${alb.labelStripe}"></span>
          <span>💿 ${alb.title} — ${alb.artist} (${alb.trackCount} bài)</span>
        </button>
      `
      )
      .join('');

  if (lofiAlbumGridEl) {
    lofiAlbumGridEl.innerHTML = albums
      .map(
        (alb) => `
        <button
          type="button"
          class="album-vhs-card ${alb.id === activeAlbumId ? 'is-active' : ''}"
          data-album-id="${alb.id}"
        >
          ${
            alb.coverUrl
              ? `<img src="${alb.coverUrl}" alt="${alb.title}" class="album-vhs-cover" />`
              : `<div class="album-vhs-cover"></div>`
          }
          <div class="album-vhs-info">
            <div class="album-vhs-code">💿 ${alb.code}</div>
            <div class="album-vhs-title">${alb.title}</div>
            <div class="album-vhs-sub">${alb.artist} · ${alb.trackCount} bài hát</div>
          </div>
        </button>
      `
      )
      .join('');
  }
}

let renderedDrawerAlbumId = null;

function syncAllUiState() {
  const sState = sound.getState();
  const aState = albumPlayer.getState();
  const cState = crt.getState();
  const curAlbum = aState.currentAlbum;
  const curTrack = aState.currentTrack;

  roomScene.refreshAlbumCovers();
  renderAlbumShelves(aState.albums, curAlbum?.id || null);

  // Sync TV Power & Play buttons
  btnTvPower.textContent = cState.powered ? '⏻ TV: BẬT' : '⏻ TV: TẮT';
  btnTvPower.classList.toggle('is-active', cState.powered);
  btnTvPower.classList.toggle('is-tv-off', !cState.powered);

  btnVcrPlay.textContent = aState.playing ? '⏸ Tạm dừng' : '▶ Nghe nhạc';
  btnVcrPlay.classList.toggle('is-active', aState.playing);

  if (document.activeElement !== tvSearchInput && tvSearchInput.value !== cState.searchQuery) {
    tvSearchInput.value = cState.searchQuery;
  }

  // Header Audio Pill
  const anyMusicPlaying = aState.playing || sState.musicPlaying;
  btnAudioStart.classList.toggle('is-pulsing', !sState.initialized && !curAlbum);
  btnAudioStart.classList.toggle('is-playing', anyMusicPlaying && !sState.muted);

  if (sState.muted) {
    audioStatusLabel.textContent = 'Đã tắt tiếng';
  } else if (curAlbum && curTrack) {
    audioStatusLabel.textContent = `${aState.playing ? '▶' : '⏸'} ${curTrack.number}. ${curTrack.title.slice(0, 22)}`;
    headerTrackCode.textContent = curAlbum.title.toUpperCase().slice(0, 10);
  } else if (sState.musicPlaying) {
    audioStatusLabel.textContent = `Synth: ${sState.track.title}`;
    headerTrackCode.textContent = `TRK ${sState.track.number}`;
  } else {
    audioStatusLabel.textContent = sState.initialized ? 'Tạm dừng' : 'Bật nghe nhạc';
    headerTrackCode.textContent = 'NEXT';
  }

  btnRainToggle.classList.toggle('is-on', sState.rainEnabled && !sState.muted);
  btnMuteToggle.textContent = sState.muted ? '🔇' : '🔊';

  const autoText = `↻ Tự động: ${aState.autoPlay ? 'BẬT' : 'TẮT'}`;
  const btnStripAuto = document.getElementById('btn-vcr-autoplay');
  btnStripAuto.textContent = autoText;
  btnStripAuto.classList.toggle('is-active', aState.autoPlay);
  drawerBtnAuto.textContent = autoText;
  drawerBtnAuto.classList.toggle('is-active', aState.autoPlay);

  if (!curAlbum) {
    nowPlayingDrawer.hidden = true;
    renderedDrawerAlbumId = null;
  } else {
    nowPlayingDrawer.hidden = false;
    soundInviteBtn.hidden = true;

    const activeCoverUrl = curTrack?.coverUrl || curAlbum.coverUrl;
    if (activeCoverUrl) {
      if (drawerCoverEl.getAttribute('src') !== activeCoverUrl) {
        drawerCoverEl.src = activeCoverUrl;
      }
      drawerCoverEl.hidden = false;
    } else {
      drawerCoverEl.hidden = true;
    }

    drawerCodeEl.textContent = `${curAlbum.code} · ĐANG PHÁT TRÊN MÀN HÌNH TV (${curAlbum.trackCount} BÀI)`;
    drawerTitleEl.textContent = `${curAlbum.title} — ${curAlbum.artist}`;
    drawerNowTrackEl.textContent = aState.error
      ? `⚠ ${aState.error}`
      : curTrack
        ? `${aState.loading ? '⏳ Đang tải' : aState.playing ? '▶ Đang phát' : '⏸ Tạm dừng'}: ${curTrack.number}. ${curTrack.title}${curTrack.artist && curTrack.artist !== curAlbum.artist ? ` (${curTrack.artist})` : ''}`
        : 'Chọn bài hát bên dưới';

    drawerBtnPlay.textContent = aState.playing ? '⏸ Tạm dừng' : '▶ Phát nhạc';
    drawerTimeCur.textContent = formatTime(aState.currentTime);
    drawerTimeDur.textContent = formatTime(aState.duration);

    if (!isDraggingSeek) {
      const ratio = aState.duration > 0 ? Math.round((aState.currentTime / aState.duration) * 1000) : 0;
      drawerSeekSlider.value = String(ratio);
    }

    if (renderedDrawerAlbumId !== curAlbum.id) {
      renderedDrawerAlbumId = curAlbum.id;
      drawerTracklistEl.innerHTML = curAlbum.tracks
        .map(
          (t, i) => `
          <button type="button" class="drawer-track-btn" data-play-track-idx="${i}">
            <span class="drawer-track-num">${t.number}</span>
            ${t.coverUrl ? `<img src="${t.coverUrl}" alt="" class="drawer-track-thumb" loading="lazy" />` : ''}
            <span class="drawer-track-name">${t.title}</span>
          </button>
        `
        )
        .join('');
    }

    drawerTracklistEl.querySelectorAll('.drawer-track-btn').forEach((btn) => {
      const isCur = Number(btn.dataset.playTrackIdx) === aState.currentTrackIndex;
      btn.classList.toggle('is-playing', isCur);
    });
  }
}

albumPlayer.onChange(syncAllUiState);
sound.onChange(syncAllUiState);
crt.onChange(syncAllUiState);

albumPlayer.loadCatalog().then((albums) => {
  roomScene.setAlbums(albums);
  renderAlbumShelves(albums, null);
});

// 3. Fidelity Mode Controller
function resolveAutoFidelity() {
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const lowCores = navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2;
  return reducedMotion || lowCores ? 'lofi' : 'hifi';
}

function applyFidelity(mode) {
  effectiveFidelity = mode === 'auto' ? resolveAutoFidelity() : mode;
  document.documentElement.dataset.fidelity = effectiveFidelity;

  document.querySelectorAll('.fid-btn').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.mode === mode);
  });

  const isHifi = effectiveFidelity === 'hifi';
  hifiWrap.hidden = !isHifi;
  lofiBanner.hidden = isHifi;
  roomScene.setActive(isHifi);
  sound.playUiClick();
}

document.querySelectorAll('.fid-btn').forEach((btn) => {
  btn.addEventListener('click', () => applyFidelity(btn.dataset.mode));
});
document.getElementById('btn-return-hifi')?.addEventListener('click', () => applyFidelity('hifi'));

// 4. Audio, TV Power, Search & Arrow Controls
soundInviteBtn.addEventListener('click', async () => {
  soundInviteBtn.hidden = true;
  if (albumPlayer.albums.length > 0 && !albumPlayer.currentAlbum) {
    roomScene.notifyTapeInserted();
    roomScene.setStation('tv');
    await albumPlayer.selectAlbum(albumPlayer.albums[0], { autoStart: true, startTrackIndex: 0 });
  } else {
    await sound.startAll();
  }
});

btnAudioStart.addEventListener('click', async () => {
  soundInviteBtn.hidden = true;
  if (!crt.powered) crt.togglePower();
  if (albumPlayer.currentAlbum) {
    await albumPlayer.togglePlay();
  } else if (albumPlayer.albums.length > 0) {
    roomScene.notifyTapeInserted();
    roomScene.setStation('tv');
    await albumPlayer.selectAlbum(albumPlayer.albums[0], { autoStart: true, startTrackIndex: 0 });
  } else {
    await sound.toggleMusic();
  }
});

btnTrackNext.addEventListener('click', async () => {
  soundInviteBtn.hidden = true;
  if (albumPlayer.currentAlbum) {
    await albumPlayer.nextTrack();
  } else {
    await sound.nextTrack();
  }
});

btnRainToggle.addEventListener('click', async () => {
  soundInviteBtn.hidden = true;
  await sound.toggleRain();
});

btnMuteToggle.addEventListener('click', async () => {
  await sound.toggleMute();
});

sliderMasterVol.addEventListener('input', (e) => {
  sound.setMasterVolume(Number(e.target.value) / 100);
});

sliderRainVol.addEventListener('input', (e) => {
  sound.setRainVolume(Number(e.target.value) / 100);
});

function updateHeaderVu() {
  const vals = sound.getVisualizerBars(5);
  headerVuBars.forEach((bar, i) => {
    bar.style.height = `${Math.max(3, Math.round(vals[i] * 12))}px`;
  });
  requestAnimationFrame(updateHeaderVu);
}
requestAnimationFrame(updateHeaderVu);

// TV Power, Search & Up/Down Arrow Buttons
btnTvPower.addEventListener('click', () => {
  sound.ensureContext();
  crt.togglePower();
});

tvSearchInput.addEventListener('focus', () => {
  crt.searchFocused = true;
  if (effectiveFidelity === 'hifi' && roomScene.stationKey === 'overview') {
    roomScene.setStation('tv');
  }
});

tvSearchInput.addEventListener('blur', () => {
  crt.searchFocused = false;
});

tvSearchInput.addEventListener('input', (e) => {
  crt.setSearchQuery(e.target.value);
});

tvSearchInput.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowUp') {
    e.preventDefault();
    sound.ensureContext();
    crt.moveCursor(-1);
  } else if (e.key === 'ArrowDown') {
    e.preventDefault();
    sound.ensureContext();
    crt.moveCursor(1);
  } else if (e.key === 'Enter') {
    e.preventDefault();
    sound.ensureContext();
    soundInviteBtn.hidden = true;
    crt.activateCursor();
  } else if (e.key === 'Escape') {
    if (tvSearchInput.value) {
      tvSearchInput.value = '';
      crt.clearSearch();
    } else {
      tvSearchInput.blur();
    }
  }
});

btnTvUp.addEventListener('click', () => {
  sound.ensureContext();
  crt.moveCursor(-1);
});

btnTvDown.addEventListener('click', () => {
  sound.ensureContext();
  crt.moveCursor(1);
});

btnTvEnter.addEventListener('click', () => {
  sound.ensureContext();
  soundInviteBtn.hidden = true;
  crt.activateCursor();
});

// 5. Room Camera Tabs & Player Transport
document.getElementById('station-tabs').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-station]');
  if (!btn) return;
  roomScene.setStation(btn.dataset.station);
});

document.getElementById('btn-lamp-quick').addEventListener('click', () => roomScene.toggleLamp());
document.getElementById('btn-window-quick').addEventListener('click', () => roomScene.toggleWindow());

const btnFullscreenRoom = document.getElementById('btn-fullscreen-room');
btnFullscreenRoom.addEventListener('click', () => {
  const expanded = hifiWrap.classList.toggle('is-fullscreen');
  btnFullscreenRoom.textContent = expanded ? '✕ Thu nhỏ' : '⛶ Toàn màn hình';
  setTimeout(() => roomScene.resize(), 30);
});

document.getElementById('btn-vcr-prev').addEventListener('click', () => albumPlayer.prevTrack());
btnVcrPlay.addEventListener('click', () => {
  soundInviteBtn.hidden = true;
  if (!crt.powered) crt.togglePower();
  albumPlayer.togglePlay();
});
document.getElementById('btn-vcr-next').addEventListener('click', () => albumPlayer.nextTrack());
document.getElementById('btn-vcr-autoplay').addEventListener('click', () => albumPlayer.toggleAutoPlay());
document.getElementById('btn-vcr-eject').addEventListener('click', () => albumPlayer.ejectAlbum());

drawerBtnPrev.addEventListener('click', () => albumPlayer.prevTrack());
drawerBtnPlay.addEventListener('click', () => albumPlayer.togglePlay());
drawerBtnNext.addEventListener('click', () => albumPlayer.nextTrack());
drawerBtnAuto.addEventListener('click', () => albumPlayer.toggleAutoPlay());
drawerBtnEject.addEventListener('click', () => albumPlayer.ejectAlbum());

drawerSeekSlider.addEventListener('pointerdown', () => {
  isDraggingSeek = true;
});
drawerSeekSlider.addEventListener('change', (e) => {
  albumPlayer.seekToRatio(Number(e.target.value) / 1000);
  isDraggingSeek = false;
});
drawerSeekSlider.addEventListener('input', (e) => {
  if (albumPlayer.duration > 0) {
    drawerTimeCur.textContent = formatTime((Number(e.target.value) / 1000) * albumPlayer.duration);
  }
});

drawerTracklistEl.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-play-track-idx]');
  if (!btn) return;
  albumPlayer.playTrack(Number(btn.dataset.playTrackIdx));
});

document.addEventListener('click', (e) => {
  const trigger = e.target.closest('[data-album-id]');
  if (!trigger) return;
  const albumId = trigger.dataset.albumId;
  soundInviteBtn.hidden = true;
  roomScene.notifyTapeInserted();
  if (effectiveFidelity === 'hifi') {
    roomScene.setStation('tv');
  }
  albumPlayer.selectAlbum(albumId, { autoStart: true, startTrackIndex: 0 });
});

// 6. Global Keyboard Shortcuts (Up/Down Arrows + Enter on TV, or BASIC PC when focused)
pcOverlayBar.addEventListener('click', (e) => {
  const chip = e.target.closest('[data-basic-cmd]');
  if (!chip) return;
  sound.ensureContext();
  basic.print(`> ${chip.dataset.basicCmd}`);
  basic.executeCommand(chip.dataset.basicCmd);
});

document.getElementById('pc-cmd-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = document.getElementById('pc-cmd-input');
  const val = input.value.trim();
  if (!val) return;
  sound.ensureContext();
  basic.print(`> ${val.toUpperCase()}`);
  basic.executeCommand(val);
  input.value = '';
});

window.addEventListener('keydown', (e) => {
  const activeEl = document.activeElement;
  const tag = activeEl?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;

  if (e.key === 'Escape') {
    if (crt.searchQuery) {
      tvSearchInput.value = '';
      crt.clearSearch();
      return;
    }
    if (hifiWrap.classList.contains('is-fullscreen')) {
      hifiWrap.classList.remove('is-fullscreen');
      btnFullscreenRoom.textContent = '⛶ Toàn màn hình';
      roomScene.resize();
      return;
    }
    if (roomScene.stationKey !== 'overview' && basic.mode === 'shell') {
      roomScene.setStation('overview');
      return;
    }
  }

  if (roomScene.stationKey === 'pc') {
    sound.ensureContext();
    if (basic.handleKeyDown(e)) return;
  }

  // Up / Down Arrows & Enter control the TV Song Selector!
  if (e.key === 'ArrowUp') {
    e.preventDefault();
    sound.ensureContext();
    crt.moveCursor(-1);
  } else if (e.key === 'ArrowDown') {
    e.preventDefault();
    sound.ensureContext();
    crt.moveCursor(1);
  } else if (e.key === 'Enter') {
    e.preventDefault();
    sound.ensureContext();
    soundInviteBtn.hidden = true;
    crt.activateCursor();
  }
});
