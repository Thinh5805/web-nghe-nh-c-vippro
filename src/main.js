import {
  BLOG_POSTS,
  ONLINE_LINKS,
  OPEN_SOURCE_PROJECTS,
  SITE_META,
  SOUNDTRACKS,
  WORK_HISTORY
} from './data/content.js';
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
let activeModalPost = null;
let isDraggingSeek = false;

// DOM references
const heroIntroEl = document.getElementById('hero-intro-text');
const albumGridEl = document.getElementById('album-grid');
const trackCardsEl = document.getElementById('track-cards');
const workListEl = document.getElementById('work-list');
const projectListEl = document.getElementById('project-list');
const postsListEl = document.getElementById('posts-list');
const onlineListEl = document.getElementById('online-list');
const vhsShelfEl = document.getElementById('vhs-shelf-inline');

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

// Companion Now-Playing VCR Drawer DOM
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

// 1. Populate Static Editorial Content
function renderEditorialContent() {
  heroIntroEl.textContent = SITE_META.intro;

  trackCardsEl.innerHTML = SOUNDTRACKS.map(
    (t, idx) => `
      <button type="button" class="track-card" data-track-idx="${idx}">
        <div class="track-card-top">
          <span>SYNTH ${t.number} · ${t.keySignature}</span>
          <span>${t.bpm} BPM</span>
        </div>
        <div class="track-card-title">${t.title}</div>
        <div class="track-card-sub">${t.subtitle}</div>
      </button>
    `
  ).join('');

  workListEl.innerHTML = WORK_HISTORY.map(
    (w) => `
      <div class="work-item">
        <div class="item-top">
          <div>
            <span class="item-title">${w.company}</span>
            <div class="item-sub">${w.role}</div>
          </div>
          <span class="mono-dim">${w.period}</span>
        </div>
        <p class="item-desc">${w.description}</p>
      </div>
    `
  ).join('');

  projectListEl.innerHTML = OPEN_SOURCE_PROJECTS.map(
    (p) => `
      <div class="project-item">
        <div class="item-top">
          <div>
            <a href="${p.url}" target="_blank" rel="noopener noreferrer" class="item-title">${p.name} ↗</a>
            <div class="item-sub">${p.tag}</div>
          </div>
          <span class="mono-dim">${p.year}</span>
        </div>
        <p class="item-desc">${p.description}</p>
      </div>
    `
  ).join('');

  postsListEl.innerHTML = BLOG_POSTS.map(
    (post) => `
      <article class="post-item" data-post-slug="${post.slug}" tabindex="0" role="button">
        <div class="item-top">
          <span class="item-title">${post.title}</span>
          <span class="mono-dim">${post.date} · P${post.teletextPage}</span>
        </div>
        <p class="item-desc">${post.excerpt}</p>
      </article>
    `
  ).join('');

  onlineListEl.innerHTML = ONLINE_LINKS.map(
    (link) => `
      <li>
        <div>
          <a
            href="${link.url}"
            ${link.url.startsWith('http') ? 'target="_blank" rel="noopener noreferrer"' : ''}
            class="online-link"
          >${link.label}</a>
          <span class="online-handle">${link.handle}</span>
        </div>
        <span class="online-note">${link.note}</span>
      </li>
    `
  ).join('');
}

renderEditorialContent();

// 2. Boot Three.js Interactive 3D Room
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

// 3. Load Real Albums from nhạc/ Folder and Populate 3D VHS Stack & Shelves
function renderAlbumShelves(albums, activeAlbumId) {
  if (!albums.length) {
    vhsShelfEl.innerHTML = `<span class="strip-label">CUỘN BĂNG ALBUM</span><span class="mono-dim">Chưa có album trong thư mục nhạc/</span>`;
    albumGridEl.innerHTML = `<p class="mono-dim">Hãy thêm thư mục album vào thư mục <code>nhạc/</code>.</p>`;
    return;
  }

  vhsShelfEl.innerHTML =
    `<span class="strip-label">CUỘN BĂNG ALBUM</span>` +
    albums
      .map(
        (alb) => `
        <button
          type="button"
          class="vhs-cassette-chip ${alb.id === activeAlbumId ? 'is-loaded' : ''}"
          data-album-id="${alb.id}"
          title="Đưa cuộn băng Album ${alb.title} — ${alb.artist} vào TV"
        >
          <span class="spine-dot" style="background:${alb.labelStripe}"></span>
          <span>📼 ${alb.code}: ${alb.title} — ${alb.artist} (${alb.trackCount} bài)</span>
        </button>
      `
      )
      .join('');

  albumGridEl.innerHTML = albums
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
          <div class="album-vhs-code">📼 ${alb.code} · VHS HI-FI</div>
          <div class="album-vhs-title">${alb.title}</div>
          <div class="album-vhs-sub">${alb.artist} · ${alb.trackCount} bài hát</div>
        </div>
      </button>
    `
    )
    .join('');
}

let renderedDrawerAlbumId = null;

function syncAllUiState() {
  const sState = sound.getState();
  const aState = albumPlayer.getState();
  const curAlbum = aState.currentAlbum;
  const curTrack = aState.currentTrack;

  // Refresh 3D VHS cover art whenever images finish decoding
  roomScene.refreshAlbumCovers();
  renderAlbumShelves(aState.albums, curAlbum?.id || null);

  // Header Audio Pill
  const anyMusicPlaying = aState.playing || sState.musicPlaying;
  btnAudioStart.classList.toggle('is-pulsing', !sState.initialized && !curAlbum);
  btnAudioStart.classList.toggle('is-playing', anyMusicPlaying && !sState.muted);

  if (sState.muted) {
    audioStatusLabel.textContent = 'Đã tắt tiếng';
  } else if (curAlbum && curTrack) {
    audioStatusLabel.textContent = `${aState.playing ? '▶' : '⏸'} ${curTrack.number}. ${curTrack.title.slice(0, 20)}`;
    headerTrackCode.textContent = curAlbum.title.toUpperCase().slice(0, 8);
  } else if (sState.musicPlaying) {
    audioStatusLabel.textContent = `Synth: ${sState.track.title}`;
    headerTrackCode.textContent = `TRK ${sState.track.number}`;
  } else {
    audioStatusLabel.textContent = sState.initialized ? 'Tạm dừng' : 'Bật âm thanh';
    headerTrackCode.textContent = 'NEXT';
  }

  btnRainToggle.classList.toggle('is-on', sState.rainEnabled && !sState.muted);
  btnMuteToggle.textContent = sState.muted ? '🔇' : '🔊';

  document.querySelectorAll('.track-card').forEach((el) => {
    el.classList.toggle('is-active', Number(el.dataset.trackIdx) === sState.trackIndex && sState.musicPlaying);
  });

  // Auto-play buttons
  const autoText = `↻ Tự động: ${aState.autoPlay ? 'BẬT' : 'TẮT'}`;
  const btnStripAuto = document.getElementById('btn-vcr-autoplay');
  btnStripAuto.textContent = autoText;
  btnStripAuto.classList.toggle('is-active', aState.autoPlay);
  drawerBtnAuto.textContent = autoText;
  drawerBtnAuto.classList.toggle('is-active', aState.autoPlay);

  // Synchronized Now-Playing Album Tracklist Drawer
  if (!curAlbum) {
    nowPlayingDrawer.hidden = true;
    renderedDrawerAlbumId = null;
  } else {
    nowPlayingDrawer.hidden = false;
    soundInviteBtn.hidden = true;

    if (curAlbum.coverUrl) {
      drawerCoverEl.src = curAlbum.coverUrl;
      drawerCoverEl.hidden = false;
    } else {
      drawerCoverEl.hidden = true;
    }

    drawerCodeEl.textContent = `${curAlbum.code} · ĐANG PHÁT TRÊN MÀN HÌNH TV CRT (${curAlbum.trackCount} BÀI)`;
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

albumPlayer.loadCatalog().then((albums) => {
  roomScene.setAlbums(albums);
  renderAlbumShelves(albums, null);
});

// 4. Fidelity Mode Controller (HI-FI / LO-FI / AUTO)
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

// 5. Audio, Synth & Album Controls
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
  if (albumPlayer.currentAlbum) {
    await albumPlayer.togglePlay();
  } else if (!sound.initialized) {
    await sound.startAll();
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

trackCardsEl.addEventListener('click', async (e) => {
  const card = e.target.closest('[data-track-idx]');
  if (!card) return;
  soundInviteBtn.hidden = true;
  if (albumPlayer.playing) {
    albumPlayer.stop();
  }
  await sound.selectTrack(Number(card.dataset.trackIdx));
});

// Header mini VU meter animation
function updateHeaderVu() {
  const vals = sound.getVisualizerBars(5);
  headerVuBars.forEach((bar, i) => {
    bar.style.height = `${Math.max(3, Math.round(vals[i] * 12))}px`;
  });
  requestAnimationFrame(updateHeaderVu);
}
requestAnimationFrame(updateHeaderVu);

// 6. Room Camera Tabs, VCR Strip & Album Shelf Click Handlers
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

document.querySelectorAll('[data-tv-ch]').forEach((btn) => {
  btn.addEventListener('click', () => crt.setChannel(Number(btn.dataset.tvCh)));
});

document.getElementById('btn-vcr-prev').addEventListener('click', () => albumPlayer.prevTrack());
document.getElementById('btn-vcr-play').addEventListener('click', () => albumPlayer.togglePlay());
document.getElementById('btn-vcr-next').addEventListener('click', () => albumPlayer.nextTrack());
document.getElementById('btn-vcr-autoplay').addEventListener('click', () => albumPlayer.toggleAutoPlay());
document.getElementById('btn-vcr-eject').addEventListener('click', () => albumPlayer.ejectAlbum());
document.getElementById('btn-game-jump').addEventListener('click', () => crt.triggerGameJump());
document.getElementById('btn-ttx-prev').addEventListener('click', () => crt.prevTeletextPage());
document.getElementById('btn-ttx-next').addEventListener('click', () => crt.nextTeletextPage());

// Companion Drawer Controls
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

function syncCrtControls(state) {
  document.querySelectorAll('[data-tv-ch]').forEach((btn) => {
    btn.classList.toggle('is-active', Number(btn.dataset.tvCh) === state.channel && state.powered);
  });
  document.getElementById('btn-game-jump').hidden = state.channel !== 4;
  document.getElementById('nightfax-inline').hidden = state.channel !== 3;
  document.getElementById('ttx-readout').textContent = `P${state.teletextPage}`;
}

crt.onChange(syncCrtControls);
syncCrtControls(crt.getState());

// Clicking any VHS Album Chip or Editorial Album Card loads it onto the TV & plays!
document.addEventListener('click', (e) => {
  const trigger = e.target.closest('[data-album-id]');
  if (!trigger) return;
  const albumId = trigger.dataset.albumId;
  soundInviteBtn.hidden = true;
  roomScene.notifyTapeInserted();
  crt.setChannel(1);
  if (effectiveFidelity === 'hifi') {
    roomScene.setStation('tv');
    if (window.scrollY > 360) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }
  albumPlayer.selectAlbum(albumId, { autoStart: true, startTrackIndex: 0 });
});

// 7. BASIC 1.10 Computer Keyboard & Quick Commands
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
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;

  if (e.key === 'Escape') {
    if (!document.getElementById('post-modal').hidden) {
      closeModal();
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

  if (crt.channel === 4 && (e.code === 'Space' || e.key === 'ArrowUp')) {
    e.preventDefault();
    sound.ensureContext();
    crt.triggerGameJump();
  }
});

// 8. Essay Reader & RSS Modal
const modalEl = document.getElementById('post-modal');
const modalTitleEl = document.getElementById('modal-post-title');
const modalMetaEl = document.getElementById('modal-post-meta');
const modalBodyEl = document.getElementById('modal-post-body');
const btnModalTeletext = document.getElementById('btn-modal-teletext');

function openPostModal(slug) {
  const post = BLOG_POSTS.find((p) => p.slug === slug);
  if (!post) return;
  activeModalPost = post;
  sound.playUiClick();
  modalMetaEl.textContent = `${post.date.toUpperCase()} · ${post.readTime.toUpperCase()} · NIGHTFAX P${post.teletextPage}`;
  modalTitleEl.textContent = post.title;
  modalBodyEl.innerHTML = post.content.map((para) => `<p>${para}</p>`).join('');
  btnModalTeletext.hidden = false;
  modalEl.hidden = false;
}

function openRssModal() {
  activeModalPost = null;
  sound.playUiClick();
  modalMetaEl.textContent = 'ATOM / RSS 2.0 FEED · /RSS.XML';
  modalTitleEl.textContent = 'Syndication Feed';
  const itemsXml = BLOG_POSTS.slice(0, 3)
    .map(
      (p) =>
        `  &lt;item&gt;\n    &lt;title&gt;${p.title}&lt;/title&gt;\n    &lt;pubDate&gt;${p.date}&lt;/pubDate&gt;\n  &lt;/item&gt;`
    )
    .join('\n');
  modalBodyEl.innerHTML = `
    <p>Subscribe in NetNewsWire, Feedbin, or any RSS reader:</p>
    <pre class="lofi-ascii-art">&lt;rss version="2.0"&gt;\n&lt;channel&gt;\n  &lt;title&gt;Felix Rieseberg&lt;/title&gt;\n${itemsXml}\n&lt;/channel&gt;\n&lt;/rss&gt;</pre>
  `;
  btnModalTeletext.hidden = true;
  modalEl.hidden = false;
}

function closeModal() {
  modalEl.hidden = true;
}

postsListEl.addEventListener('click', (e) => {
  const item = e.target.closest('[data-post-slug]');
  if (item) openPostModal(item.dataset.postSlug);
});

document.getElementById('btn-open-rss').addEventListener('click', openRssModal);
document.getElementById('btn-modal-close').addEventListener('click', closeModal);
modalEl.addEventListener('click', (e) => {
  if (e.target === modalEl) closeModal();
});

btnModalTeletext.addEventListener('click', () => {
  if (!activeModalPost) return;
  const page = activeModalPost.teletextPage;
  closeModal();
  if (effectiveFidelity !== 'hifi') applyFidelity('hifi');
  crt.setChannel(3);
  crt.setTeletextPage(page);
  roomScene.setStation('tv');
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

// 9. Vintage Reply Card Form
document.getElementById('reply-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const emailInput = document.getElementById('reply-email');
  const sendBtn = document.getElementById('btn-send-card');
  const stampBox = document.getElementById('stamp-box');
  const footnote = document.getElementById('reply-footnote');

  if (!emailInput.value.trim()) return;

  sendBtn.disabled = true;
  sendBtn.textContent = 'Posting...';
  await sound.playStampCard();

  setTimeout(() => {
    stampBox.classList.add('is-stamped');
    stampBox.innerHTML = '<span>POSTED</span><span>BERLIN</span>';
    sendBtn.textContent = 'Card Sent ✓';
    footnote.textContent = `Dispatched to ${emailInput.value.trim()}. Check your inbox—one link to confirm, then you're on the list.`;
    emailInput.value = '';
  }, 520);
});
