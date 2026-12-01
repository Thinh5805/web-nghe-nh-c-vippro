export class AlbumPlayer {
  constructor(soundEngine) {
    this.sound = soundEngine;
    this.albums = [];
    this.currentAlbum = null;
    this.currentTrackIndex = 0;
    this.playing = false;
    this.loading = false;
    this.autoPlay = true; // Play automatically from top to bottom!
    this.currentTime = 0;
    this.duration = 0;
    this.error = null;

    this.audio = new Audio();
    this.audio.preload = 'metadata';
    this.audio.playsInline = true;
    this.coverImages = new Map(); // coverUrl -> HTMLImageElement
    this.listeners = new Set();

    this._bindAudioEvents();
    this._setupMediaSession();
  }

  _setupMediaSession() {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.setActionHandler('play', () => this.togglePlay());
      navigator.mediaSession.setActionHandler('pause', () => this.togglePlay());
      navigator.mediaSession.setActionHandler('previoustrack', () => this.prevTrack());
      navigator.mediaSession.setActionHandler('nexttrack', () => this.nextTrack());
    } catch {}
  }

  _updateMediaSessionMetadata() {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') {
      return;
    }
    const trk = this.getCurrentTrack();
    if (!this.currentAlbum || !trk) return;
    const coverUrl = this.getActiveCoverUrl();
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: trk.title,
        artist: trk.artist || this.currentAlbum.artist,
        album: this.currentAlbum.title,
        artwork: coverUrl
          ? [{ src: new URL(coverUrl, window.location.href).href, sizes: '512x512', type: 'image/jpeg' }]
          : []
      });
      navigator.mediaSession.playbackState = this.playing ? 'playing' : 'paused';
    } catch {}
  }

  getCoverImage(url) {
    if (!url) return null;
    const existing = this.coverImages.get(url);
    if (existing) {
      return existing.complete && existing.naturalWidth > 0 ? existing : null;
    }
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      this.emit();
    };
    img.src = url;
    this.coverImages.set(url, img);
    return null;
  }

  getActiveCoverUrl() {
    const trk = this.getCurrentTrack();
    return trk?.coverUrl || this.currentAlbum?.coverUrl || null;
  }

  getActiveCoverImage() {
    const url = this.getActiveCoverUrl();
    return this.getCoverImage(url) || this.currentAlbum?.coverImg || null;
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    this._updateMediaSessionMetadata();
    const state = this.getState();
    this.listeners.forEach((fn) => fn(state));
  }

  getState() {
    const track = this.getCurrentTrack();
    return {
      albums: this.albums,
      currentAlbum: this.currentAlbum,
      currentTrackIndex: this.currentTrackIndex,
      currentTrack: track,
      playing: this.playing,
      loading: this.loading,
      autoPlay: this.autoPlay,
      currentTime: this.currentTime,
      duration: this.duration,
      error: this.error
    };
  }

  getCurrentTrack() {
    if (!this.currentAlbum || !this.currentAlbum.tracks) return null;
    return this.currentAlbum.tracks[this.currentTrackIndex] || null;
  }

  async loadCatalog() {
    try {
      const res = await fetch('./api/albums.json');
      const data = await res.json();
      this.albums = (data.albums || []).map((alb) => {
        const albumObj = { ...alb, coverImg: null };
        if (alb.coverUrl) {
          const img = new Image();
          img.decoding = 'async';
          img.onload = () => {
            albumObj.coverImg = img;
            this.emit();
          };
          img.src = alb.coverUrl;
        }
        return albumObj;
      });
      this.emit();
      return this.albums;
    } catch (err) {
      console.error('Failed to load album catalog:', err);
      return [];
    }
  }

  _bindAudioEvents() {
    this.audio.addEventListener('loadstart', () => {
      this.loading = true;
      this.error = null;
      this.emit();
    });

    this.audio.addEventListener('loadedmetadata', () => {
      this.duration = Number.isFinite(this.audio.duration) ? this.audio.duration : 0;
      this.loading = false;
      this.emit();
    });

    this.audio.addEventListener('canplay', () => {
      this.loading = false;
      this.emit();
    });

    this.audio.addEventListener('playing', () => {
      this.playing = true;
      this.loading = false;
      this.sound?.setAlbumPlayingState(true);
      this.emit();
    });

    this.audio.addEventListener('pause', () => {
      if (!this.audio.ended) {
        this.playing = false;
        this.sound?.setAlbumPlayingState(false);
        this.emit();
      }
    });

    this.audio.addEventListener('timeupdate', () => {
      this.currentTime = this.audio.currentTime || 0;
      if (Number.isFinite(this.audio.duration) && this.audio.duration > 0) {
        this.duration = this.audio.duration;
      }
      this.emit();
    });

    // Auto-advance top-to-bottom through the album when a song finishes!
    this.audio.addEventListener('ended', () => {
      if (!this.currentAlbum) return;
      if (this.autoPlay) {
        const nextIdx = this.currentTrackIndex + 1;
        if (nextIdx < this.currentAlbum.tracks.length) {
          this.playTrack(nextIdx);
        } else {
          // Loop back to Track 01 when reaching the bottom of the album
          this.playTrack(0);
        }
      } else {
        this.playing = false;
        this.sound?.setAlbumPlayingState(false);
        this.emit();
      }
    });

    this.audio.addEventListener('error', () => {
      this.loading = false;
      this.playing = false;
      this.sound?.setAlbumPlayingState(false);
      this.error = 'Không thể giải mã định dạng âm thanh này trên trình duyệt hiện tại.';
      this.emit();
    });
  }

  async _prepareWebAudioRouting() {
    if (!this.sound) return;
    await this.sound.ensureContext();
    this.sound.connectMediaElement(this.audio);
    // Stop procedural background synth score so album music plays cleanly
    if (this.sound.musicPlaying) {
      this.sound.stopMusic();
    }
  }

  async selectAlbum(albumIdOrObj, { autoStart = true, startTrackIndex = 0 } = {}) {
    const album =
      typeof albumIdOrObj === 'string'
        ? this.albums.find((a) => a.id === albumIdOrObj)
        : albumIdOrObj;
    if (!album) return;

    const isSameAlbum = this.currentAlbum?.id === album.id;
    this.currentAlbum = album;
    this.error = null;

    // Warm per-track cover images into memory so CRT TV switches song covers with zero delay
    album.tracks?.forEach((t) => {
      if (t.coverUrl) this.getCoverImage(t.coverUrl);
    });

    if (!isSameAlbum) {
      await this.sound?.playVcrInsert();
    } else {
      this.sound?.playVcrButton();
    }

    if (autoStart) {
      await this.playTrack(startTrackIndex);
    } else {
      this.currentTrackIndex = startTrackIndex;
      const trk = album.tracks[startTrackIndex];
      if (trk) {
        this.audio.src = trk.url;
        this.currentTime = 0;
        this.duration = 0;
      }
      this.emit();
    }
  }

  async playTrack(index) {
    if (!this.currentAlbum || !this.currentAlbum.tracks.length) return;
    const clamped =
      ((index % this.currentAlbum.tracks.length) + this.currentAlbum.tracks.length) %
      this.currentAlbum.tracks.length;

    const track = this.currentAlbum.tracks[clamped];
    if (!track) return;

    await this._prepareWebAudioRouting();

    this.currentTrackIndex = clamped;
    this.currentTime = 0;
    this.duration = 0;
    this.loading = true;
    this.error = null;

    // Preload current & next track's individual cover art immediately
    if (track.coverUrl) this.getCoverImage(track.coverUrl);
    const nextTrk = this.currentAlbum.tracks[(clamped + 1) % this.currentAlbum.tracks.length];
    if (nextTrk?.coverUrl) this.getCoverImage(nextTrk.coverUrl);

    this.audio.src = track.url;
    this.emit();

    try {
      await this.audio.play();
      this.playing = true;
      this.sound?.setAlbumPlayingState(true);
    } catch (err) {
      if (err?.name !== 'AbortError') {
        console.warn('Playback start warning:', err);
        this.playing = false;
      }
    }
    this.emit();
  }

  async togglePlay() {
    if (!this.currentAlbum) {
      if (this.albums.length > 0) {
        await this.selectAlbum(this.albums[0], { autoStart: true, startTrackIndex: 0 });
      }
      return;
    }

    await this._prepareWebAudioRouting();
    this.sound?.playVcrButton();

    if (!this.audio.src) {
      await this.playTrack(this.currentTrackIndex);
      return;
    }

    if (this.audio.paused) {
      try {
        await this.audio.play();
        this.playing = true;
        this.sound?.setAlbumPlayingState(true);
      } catch {}
    } else {
      this.audio.pause();
      this.playing = false;
      this.sound?.setAlbumPlayingState(false);
    }
    this.emit();
  }

  stop() {
    if (!this.currentAlbum) return;
    this.sound?.playVcrButton();
    this.audio.pause();
    this.audio.currentTime = 0;
    this.currentTime = 0;
    this.playing = false;
    this.sound?.setAlbumPlayingState(false);
    this.emit();
  }

  async nextTrack() {
    if (!this.currentAlbum) return;
    this.sound?.playVcrButton();
    await this.playTrack(this.currentTrackIndex + 1);
  }

  async prevTrack() {
    if (!this.currentAlbum) return;
    this.sound?.playVcrButton();
    if (this.audio.currentTime > 3.5) {
      this.audio.currentTime = 0;
      this.currentTime = 0;
      this.emit();
    } else {
      await this.playTrack(this.currentTrackIndex - 1);
    }
  }

  seekToRatio(ratio) {
    if (!this.currentAlbum || !Number.isFinite(this.audio.duration) || this.audio.duration <= 0) {
      return;
    }
    const clamped = Math.max(0, Math.min(1, ratio));
    this.audio.currentTime = clamped * this.audio.duration;
    this.currentTime = this.audio.currentTime;
    this.emit();
  }

  toggleAutoPlay() {
    this.autoPlay = !this.autoPlay;
    this.sound?.playUiClick();
    this.emit();
  }

  ejectAlbum() {
    if (!this.currentAlbum) {
      this.sound?.playVcrButton();
      return;
    }
    this.audio.pause();
    this.audio.removeAttribute('src');
    this.audio.load();
    this.currentAlbum = null;
    this.playing = false;
    this.loading = false;
    this.currentTime = 0;
    this.duration = 0;
    this.sound?.setAlbumPlayingState(false);
    this.sound?.playVcrEject();
    this.emit();
  }
}
