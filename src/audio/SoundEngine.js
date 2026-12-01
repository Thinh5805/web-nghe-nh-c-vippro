import { SOUNDTRACKS } from '../data/content.js';

// MIDI to Hz helper
function mtof(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.initialized = false;
    this.muted = false;
    this.musicPlaying = false;
    this.rainEnabled = true;
    this.windowOpen = false;
    this.tvPowered = true;
    this.vhsSpinning = false;

    this.masterVolume = 0.78;
    this.musicVolume = 0.62;
    this.rainVolume = 0.48;
    this.sfxVolume = 0.72;

    this.trackIndex = 0;
    this.schedulerTimer = null;
    this.stepIndex = 0;
    this.nextStepTime = 0;

    // Nodes
    this.masterGain = null;
    this.musicBus = null;
    this.rainBus = null;
    this.rainFilter = null;
    this.sfxBus = null;
    this.humGain = null;
    this.reverbSend = null;
    this.delaySend = null;
    this.analyser = null;
    this.freqData = new Uint8Array(32);

    // Continuous oscillators / sources
    this.droneNodes = null;
    this.activeStepVoices = [];
    this.rainDropletTimer = null;

    this.listeners = new Set();
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    const state = this.getState();
    this.listeners.forEach((fn) => fn(state));
  }

  getState() {
    return {
      initialized: this.initialized,
      muted: this.muted,
      musicPlaying: this.musicPlaying,
      rainEnabled: this.rainEnabled,
      windowOpen: this.windowOpen,
      masterVolume: this.masterVolume,
      musicVolume: this.musicVolume,
      rainVolume: this.rainVolume,
      trackIndex: this.trackIndex,
      track: SOUNDTRACKS[this.trackIndex]
    };
  }

  async ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx();
      this._buildAudioGraph();
      this.initialized = true;
    }
    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        // Ignore if not inside user gesture yet
      }
    }
    this.emit();
    return this.ctx.state === 'running';
  }

  async startAll() {
    const ok = await this.ensureContext();
    if (!ok) return false;
    if (!this.musicPlaying) {
      this.startMusic();
    }
    this._updateBusGains();
    this.emit();
    return true;
  }

  _buildAudioGraph() {
    const ctx = this.ctx;

    // Master chain with gentle warm saturation
    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;

    const shaper = ctx.createWaveShaper();
    shaper.curve = this._makeSoftClipCurve(400);
    shaper.oversample = '2x';

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 64;
    this.analyser.smoothingTimeConstant = 0.82;
    this.freqData = new Uint8Array(this.analyser.frequencyBinCount);

    this.masterGain.connect(shaper);
    shaper.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    // Sub-buses
    this.albumBus = ctx.createGain();
    this.albumBus.gain.value = 0.95;
    this.albumBus.connect(this.masterGain);

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicVolume;
    this.musicBus.connect(this.masterGain);

    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = this.sfxVolume;
    this.sfxBus.connect(this.masterGain);

    // Lush procedural stereo hall reverb
    const convolver = ctx.createConvolver();
    convolver.buffer = this._createReverbImpulse(2.9, 2.4);
    const reverbReturn = ctx.createGain();
    reverbReturn.gain.value = 0.44;
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 1.0;
    this.reverbSend.connect(convolver);
    convolver.connect(reverbReturn);
    reverbReturn.connect(this.musicBus);

    // Stereo analog tape delay with subtle wow/flutter
    this.delaySend = ctx.createGain();
    this.delaySend.gain.value = 0.32;
    const delayL = ctx.createDelay(1.0);
    const delayR = ctx.createDelay(1.0);
    delayL.delayTime.value = 0.375;
    delayR.delayTime.value = 0.52;

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.45;
    lfoGain.gain.value = 0.0022;
    lfo.connect(lfoGain);
    lfoGain.connect(delayL.delayTime);
    lfoGain.connect(delayR.delayTime);
    lfo.start();

    const fbFilter = ctx.createBiquadFilter();
    fbFilter.type = 'lowpass';
    fbFilter.frequency.value = 1650;
    const fbGain = ctx.createGain();
    fbGain.gain.value = 0.36;

    const merger = ctx.createChannelMerger(2);
    this.delaySend.connect(delayL);
    this.delaySend.connect(delayR);
    delayL.connect(merger, 0, 0);
    delayR.connect(merger, 0, 1);
    merger.connect(fbFilter);
    fbFilter.connect(fbGain);
    fbGain.connect(delayL);
    fbFilter.connect(this.musicBus);
    fbFilter.connect(this.reverbSend);

    // Continuous Rain Atmosphere
    this._setupRainEngine();

    // Subtle CRT / VCR Room Tone
    this._setupRoomHum();
  }

  _makeSoftClipCurve(samples = 256) {
    const curve = new Float32Array(samples);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = Math.tanh(x * 1.35) / Math.tanh(1.35);
    }
    return curve;
  }

  _createReverbImpulse(duration = 2.8, decay = 2.3) {
    const ctx = this.ctx;
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * duration);
    const impulse = ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let prev = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.pow(1 - t, decay);
        const white = Math.random() * 2 - 1;
        // Gentle lowpass smoothing inside the impulse so reverb is warm, never harsh
        prev = prev * 0.72 + white * 0.28;
        data[i] = prev * env * 0.85;
      }
    }
    return impulse;
  }

  _createPinkNoiseBuffer(seconds = 4) {
    const ctx = this.ctx;
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const out = buffer.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
        b6 = white * 0.115926;
      }
      // Crossfade loop seam smoothly
      const fade = Math.floor(ctx.sampleRate * 0.08);
      for (let i = 0; i < fade; i++) {
        const a = i / fade;
        out[i] = out[i] * a + out[length - fade + i] * (1 - a);
      }
    }
    return buffer;
  }

  _setupRainEngine() {
    const ctx = this.ctx;
    this.noiseBuffer = this._createPinkNoiseBuffer(5);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 160;

    this.rainFilter = ctx.createBiquadFilter();
    this.rainFilter.type = 'lowpass';
    this.rainFilter.frequency.value = this.windowOpen ? 3100 : 1050;
    this.rainFilter.Q.value = 0.65;

    this.rainBus = ctx.createGain();
    this.rainBus.gain.value = this.rainEnabled ? this.rainVolume * 0.55 : 0;

    src.connect(highpass);
    highpass.connect(this.rainFilter);
    this.rainFilter.connect(this.rainBus);
    this.rainBus.connect(this.masterGain);
    src.start();

    // Subtle randomized raindrop hits on windowpane + rare distant thunder
    this.rainDropletTimer = setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || this.muted || !this.rainEnabled) return;
      if (Math.random() < 0.68) {
        this._triggerRainDroplet();
      }
      if (Math.random() < 0.025) {
        this._triggerDistantThunder();
      }
    }, 260);
  }

  _triggerRainDroplet() {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    const panner = ctx.createStereoPanner();

    const baseFreq = 900 + Math.random() * 1900;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.52, now + 0.038);

    filter.type = 'bandpass';
    filter.frequency.value = baseFreq;
    filter.Q.value = 4.0;

    const amp = (0.008 + Math.random() * 0.016) * (this.windowOpen ? 1.5 : 0.85) * this.rainVolume;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(amp, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);

    panner.pan.value = (Math.random() * 2 - 1) * 0.75;

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(panner);
    panner.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.055);
  }

  _triggerDistantThunder() {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(115, now);
    lp.frequency.exponentialRampToValueAtTime(48, now + 3.6);

    const gain = ctx.createGain();
    const peak = 0.14 * this.rainVolume * (this.windowOpen ? 1.35 : 0.9);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.65);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.8);

    src.connect(lp);
    lp.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 4.0);
  }

  _setupRoomHum() {
    const ctx = this.ctx;
    this.humGain = ctx.createGain();
    this.humGain.gain.value = 0.012;

    const hum50 = ctx.createOscillator();
    hum50.type = 'sine';
    hum50.frequency.value = 50; // European 50Hz mains warmth

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 120;

    hum50.connect(lp);
    lp.connect(this.humGain);
    this.humGain.connect(this.masterGain);
    hum50.start();
  }

  _updateBusGains() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.masterVolume, now, 0.06);
    this.musicBus.gain.setTargetAtTime(this.musicPlaying ? this.musicVolume : 0, now, 0.12);
    this.rainBus.gain.setTargetAtTime(
      this.rainEnabled ? this.rainVolume * (this.windowOpen ? 0.82 : 0.54) : 0,
      now,
      0.15
    );
    this.rainFilter.frequency.setTargetAtTime(this.windowOpen ? 3200 : 1050, now, 0.22);
    const humTarget = this.tvPowered ? (this.vhsSpinning ? 0.018 : 0.01) : 0.002;
    this.humGain.gain.setTargetAtTime(humTarget, now, 0.15);
  }

  // =========================================================================
  // SOUNDTRACK SEQUENCER & SYNTHESIS ENGINE
  // =========================================================================

  startMusic() {
    if (!this.ctx) return;
    this.stopMusic(false);
    this.musicPlaying = true;
    this.stepIndex = 0;
    this.nextStepTime = this.ctx.currentTime + 0.06;
    this._updateBusGains();

    if (this.trackIndex === 0) {
      // Deep Field continuous C#1 drone at 34.65 Hz
      this._startDeepFieldDrone();
    }

    this.schedulerTimer = setInterval(() => this._schedulerTick(), 60);
    this.emit();
  }

  stopMusic(shouldEmit = true) {
    this.musicPlaying = false;
    if (this.schedulerTimer) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    this._stopDeepFieldDrone();
    if (this.ctx) {
      this._updateBusGains();
    }
    if (shouldEmit) this.emit();
  }

  async toggleMusic() {
    await this.ensureContext();
    if (this.musicPlaying) {
      this.stopMusic();
    } else {
      this.startMusic();
    }
    this.playUiClick();
  }

  async selectTrack(index) {
    await this.ensureContext();
    const clamped = ((index % SOUNDTRACKS.length) + SOUNDTRACKS.length) % SOUNDTRACKS.length;
    this.trackIndex = clamped;
    this.playVcrButton();
    if (this.musicPlaying) {
      this.startMusic();
    } else {
      this.startMusic();
    }
    this.emit();
  }

  async nextTrack() {
    await this.selectTrack(this.trackIndex + 1);
  }

  async prevTrack() {
    await this.selectTrack(this.trackIndex - 1);
  }

  async toggleMute() {
    await this.ensureContext();
    this.muted = !this.muted;
    this._updateBusGains();
    this.emit();
  }

  async toggleRain() {
    await this.ensureContext();
    this.rainEnabled = !this.rainEnabled;
    this._updateBusGains();
    this.playUiClick();
    this.emit();
  }

  setWindowOpen(isOpen) {
    this.windowOpen = isOpen;
    this._updateBusGains();
    this.emit();
  }

  setTvState(powered, vhsSpinning = false) {
    this.tvPowered = powered;
    this.vhsSpinning = vhsSpinning;
    this._updateBusGains();
  }

  setMasterVolume(val) {
    this.masterVolume = Math.max(0, Math.min(1, val));
    if (this.masterVolume > 0 && this.muted) this.muted = false;
    this._updateBusGains();
    this.emit();
  }

  setRainVolume(val) {
    this.rainVolume = Math.max(0, Math.min(1, val));
    this.rainEnabled = this.rainVolume > 0.02;
    this._updateBusGains();
    this.emit();
  }

  _startDeepFieldDrone() {
    this._stopDeepFieldDrone();
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Exact 34.65 Hz C#1 drone + subtle 69.3 Hz octave warmth
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = 34.65;

    const warm = ctx.createOscillator();
    warm.type = 'triangle';
    warm.frequency.value = 69.3;

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.09;
    lfoGain.gain.value = 32;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 115;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 2.4);

    const warmGain = ctx.createGain();
    warmGain.gain.value = 0.35;

    sub.connect(filter);
    warm.connect(warmGain);
    warmGain.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicBus);

    sub.start(now);
    warm.start(now);
    lfo.start(now);

    this.droneNodes = { sub, warm, lfo, gain };
  }

  _stopDeepFieldDrone() {
    if (!this.droneNodes || !this.ctx) return;
    const now = this.ctx.currentTime;
    const { sub, warm, lfo, gain } = this.droneNodes;
    try {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
      sub.stop(now + 0.65);
      warm.stop(now + 0.65);
      lfo.stop(now + 0.65);
    } catch {
      // Already stopped
    }
    this.droneNodes = null;
  }

  _schedulerTick() {
    if (!this.ctx || !this.musicPlaying) return;
    const track = SOUNDTRACKS[this.trackIndex];
    const secondsPerBeat = 60 / track.bpm;
    const stepDur = secondsPerBeat / 2; // 8th-note grid

    while (this.nextStepTime < this.ctx.currentTime + 0.2) {
      if (this.trackIndex === 0) {
        this._scheduleDeepFieldStep(this.stepIndex, this.nextStepTime, stepDur);
      } else if (this.trackIndex === 1) {
        this._scheduleLateShiftStep(this.stepIndex, this.nextStepTime, stepDur);
      } else {
        this._scheduleHerzogStep(this.stepIndex, this.nextStepTime, stepDur);
      }
      this.nextStepTime += stepDur;
      this.stepIndex++;
    }
  }

  // -------------------------------------------------------------------------
  // TRACK 01: "Deep Field" — Six 4-bar chords in C# minor + 34.6Hz C#1 drone
  // Chords: C#m(add9), Amaj7(#11), F#m9, F#m(add9)/G#, C#m(add9), B
  // 8th-note steps: 1 bar = 8 steps, 4 bars = 32 steps, 6 chords = 192 steps
  // -------------------------------------------------------------------------
  _scheduleDeepFieldStep(step, time, stepDur) {
    const chords = [
      // C#m(add9): C#3, G#3, B3, D#4, E4
      [49, 56, 59, 63, 64],
      // Amaj7(#11): A2, E3, G#3, C#4, D#4
      [45, 52, 56, 61, 63],
      // F#m9: F#2, C#3, E3, G#3, A3
      [42, 49, 52, 56, 57],
      // F#m(add9)/G#: G#2, F#3, G#3, A3, C#4
      [44, 54, 56, 57, 61],
      // C#m(add9): C#3, G#3, B3, D#4, E4
      [49, 56, 59, 63, 64],
      // B: B2, F#3, B3, D#4, F#4
      [47, 54, 59, 63, 66]
    ];

    const cycleStep = step % 192;
    const chordIdx = Math.floor(cycleStep / 32);
    const localStep = cycleStep % 32;
    const chord = chords[chordIdx];

    // Trigger lush 4-bar analog poly-pad at start of each 4-bar chord (and gentle swell on bar 3)
    if (localStep === 0) {
      const dur = stepDur * 31.5;
      chord.forEach((midi, i) => {
        this._playWarmPadVoice(mtof(midi), time + i * 0.04, dur, 0.052);
      });
    }

    // Sparse crystalline FM-glass bell droplets on selected 8th steps
    const arpPattern = [2, 7, 11, 14, 18, 23, 27, 30];
    const patIdx = arpPattern.indexOf(localStep);
    if (patIdx !== -1) {
      const notePool = [chord[1] + 12, chord[2] + 12, chord[3] + 12, chord[4] + 12, 73, 76];
      const note = notePool[(chordIdx * 3 + patIdx) % notePool.length];
      this._playGlassBell(mtof(note), time, stepDur * 3.8, 0.036);
    }
  }

  // -------------------------------------------------------------------------
  // TRACK 02: "Late Shift" — 32-Bar AABA Nocturne in F# Minor (76 BPM)
  // 32 bars * 8 eighth-notes = 256 steps
  // A (bars 0..7), A (bars 8..15), B bridge (bars 16..23), A (bars 24..31)
  // -------------------------------------------------------------------------
  _scheduleLateShiftStep(step, time, stepDur) {
    const cycleStep = step % 256;
    const bar = Math.floor(cycleStep / 8);
    const beatStep = cycleStep % 8; // 0..7 eighth notes in bar
    const section = Math.floor(bar / 8); // 0=A1, 1=A2, 2=B, 3=A3
    const sectionBar = bar % 8;
    const chordSlot = Math.floor(sectionBar / 2); // 2 bars per chord

    const progA = [
      { bass: 42, notes: [54, 57, 61, 64, 68], lead: [73, 76, 73, 69] }, // F#m9
      { bass: 47, notes: [54, 57, 61, 62, 66], lead: [74, 73, 69, 66] }, // Bm9
      { bass: 40, notes: [52, 56, 59, 63, 66], lead: [71, 75, 76, 71] }, // Emaj9
      { bass: 49, notes: [53, 56, 59, 62, 65], lead: [68, 71, 68, 65] }  // C#7(b9)
    ];

    const progB = [
      { bass: 38, notes: [50, 54, 57, 61, 64], lead: [76, 78, 76, 73] }, // Dmaj9
      { bass: 44, notes: [52, 56, 59, 62, 65], lead: [74, 71, 68, 71] }, // G#m7b5 -> C#7
      { bass: 42, notes: [54, 57, 61, 64, 68], lead: [73, 76, 80, 78] }, // F#m9
      { bass: 49, notes: [53, 57, 59, 62, 68], lead: [77, 73, 71, 68] }  // C#7alt
    ];

    const harmony = section === 2 ? progB[chordSlot] : progA[chordSlot];

    // Fender Rhodes chords on beat 1 (step 0) and syncopated push on step 5 of first bar
    if (sectionBar % 2 === 0 && beatStep === 0) {
      harmony.notes.forEach((n, idx) => {
        this._playRhodesVoice(mtof(n), time + idx * 0.018, stepDur * 11, 0.048);
      });
    } else if (sectionBar % 2 === 1 && beatStep === 3) {
      harmony.notes.slice(1).forEach((n, idx) => {
        this._playRhodesVoice(mtof(n), time + idx * 0.015, stepDur * 4.5, 0.032);
      });
    }

    // Warm upright/synth bass on steps 0, 3, 6
    if (beatStep === 0) {
      this._playWarmBass(mtof(harmony.bass), time, stepDur * 2.8, 0.12);
    } else if (beatStep === 3 && sectionBar % 2 === 0) {
      this._playWarmBass(mtof(harmony.bass + 7), time, stepDur * 2.2, 0.085);
    } else if (beatStep === 6) {
      this._playWarmBass(mtof(harmony.bass + (sectionBar % 2 === 1 ? 5 : 12)), time, stepDur * 1.8, 0.08);
    }

    // Brushed lo-fi late-night drums
    const swing = beatStep % 2 === 1 ? stepDur * 0.14 : 0;
    if (beatStep === 0 || (beatStep === 5 && sectionBar % 2 === 0)) {
      this._playSoftKick(time + swing, 0.15);
    }
    if (beatStep === 4) {
      this._playBrushedSnare(time, 0.055);
    }
    if (beatStep % 2 === 0 || beatStep === 7) {
      this._playBrushedHat(time + swing, beatStep % 4 === 0 ? 0.022 : 0.013);
    }

    // Nocturnal analog lead on A2, B, and A3
    if (section >= 1 && (beatStep === 2 || beatStep === 6)) {
      const noteIdx = ((sectionBar % 2) * 2 + (beatStep === 6 ? 1 : 0)) % harmony.lead.length;
      if (Math.random() < 0.82) {
        this._playNoirLead(mtof(harmony.lead[noteIdx]), time + swing, stepDur * 3.4, 0.038);
      }
    }
  }

  // -------------------------------------------------------------------------
  // TRACK 03: "Encounters (Tape Loop)" — Herzog Bowed Cello & Felt Piano (54 BPM)
  // -------------------------------------------------------------------------
  _scheduleHerzogStep(step, time, stepDur) {
    const suites = [
      { cello: 50, pad: [50, 57, 62, 65], piano: [74, 69, 65, 62] }, // Dm
      { cello: 46, pad: [46, 53, 58, 62], piano: [72, 69, 65, 58] }, // BbMaj7
      { cello: 43, pad: [43, 50, 55, 58], piano: [70, 67, 62, 58] }, // Gm7
      { cello: 45, pad: [45, 52, 57, 61], piano: [69, 64, 61, 57] }  // Asus4 -> A
    ];

    const cycleStep = step % 128;
    const idx = Math.floor(cycleStep / 32);
    const local = cycleStep % 32;
    const cur = suites[idx];

    if (local === 0) {
      this._playBowedCello(mtof(cur.cello), time, stepDur * 28, 0.085);
      cur.pad.forEach((m, i) => {
        this._playWarmPadVoice(mtof(m), time + i * 0.05, stepDur * 29, 0.036);
      });
    }
    if (local === 16) {
      this._playBowedCello(mtof(cur.cello + 7), time, stepDur * 14, 0.055);
    }
    if (local % 8 === 4) {
      const pNote = cur.piano[Math.floor(local / 8) % cur.piano.length];
      this._playFeltPiano(mtof(pNote), time, stepDur * 6.5, 0.045);
    }
  }

  // =========================================================================
  // INSTRUMENT VOICE SYNTHESIZERS
  // =========================================================================

  _playWarmPadVoice(freq, time, dur, peak = 0.05) {
    const ctx = this.ctx;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq, time);
    osc1.detune.value = -7;
    osc2.detune.value = 7;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(340, time);
    filter.frequency.linearRampToValueAtTime(980, time + dur * 0.45);
    filter.frequency.linearRampToValueAtTime(420, time + dur);
    filter.Q.value = 1.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + Math.min(2.2, dur * 0.28));
    gain.gain.setValueAtTime(peak * 0.85, time + dur * 0.72);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicBus);
    gain.connect(this.reverbSend);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + dur + 0.05);
    osc2.stop(time + dur + 0.05);
  }

  _playGlassBell(freq, time, dur, peak = 0.035) {
    const ctx = this.ctx;
    const carrier = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    const gain = ctx.createGain();

    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(freq, time);
    mod.type = 'sine';
    mod.frequency.setValueAtTime(freq * 2.0, time);

    modGain.gain.setValueAtTime(freq * 1.1, time);
    modGain.gain.exponentialRampToValueAtTime(1, time + 0.35);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(gain);
    gain.connect(this.musicBus);
    gain.connect(this.delaySend);
    gain.connect(this.reverbSend);

    carrier.start(time);
    mod.start(time);
    carrier.stop(time + dur + 0.05);
    mod.stop(time + dur + 0.05);
  }

  _playRhodesVoice(freq, time, dur, peak = 0.048) {
    const ctx = this.ctx;
    const body = ctx.createOscillator();
    const tine = ctx.createOscillator();
    const tineGain = ctx.createGain();
    const gain = ctx.createGain();

    body.type = 'sine';
    body.frequency.setValueAtTime(freq, time);
    tine.type = 'triangle';
    tine.frequency.setValueAtTime(freq * 3, time);

    tineGain.gain.setValueAtTime(0.18, time);
    tineGain.gain.exponentialRampToValueAtTime(0.001, time + 0.18);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    tine.connect(tineGain);
    tineGain.connect(gain);
    body.connect(gain);
    gain.connect(this.musicBus);
    gain.connect(this.reverbSend);

    body.start(time);
    tine.start(time);
    body.stop(time + dur + 0.05);
    tine.stop(time + 0.25);
  }

  _playWarmBass(freq, time, dur, peak = 0.11) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(420, time);
    lp.frequency.exponentialRampToValueAtTime(160, time + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.musicBus);
    osc.start(time);
    osc.stop(time + dur + 0.04);
  }

  _playNoirLead(freq, time, dur, peak = 0.038) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const vib = ctx.createOscillator();
    const vibG = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq * 0.992, time);
    osc.frequency.linearRampToValueAtTime(freq, time + 0.08);

    vib.frequency.value = 5.2;
    vibG.gain.value = 2.4;
    vib.connect(vibG);
    vibG.connect(osc.frequency);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1250, time);
    lp.Q.value = 1.8;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.07);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.delaySend);
    gain.connect(this.reverbSend);
    gain.connect(this.musicBus);

    osc.start(time);
    vib.start(time);
    osc.stop(time + dur + 0.05);
    vib.stop(time + dur + 0.05);
  }

  _playBowedCello(freq, time, dur, peak = 0.08) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);

    const vib = ctx.createOscillator();
    const vibG = ctx.createGain();
    vib.frequency.value = 4.8;
    vibG.gain.value = freq * 0.008;
    vib.connect(vibG);
    vibG.connect(osc.frequency);

    const bodyFilter = ctx.createBiquadFilter();
    bodyFilter.type = 'lowpass';
    bodyFilter.frequency.setValueAtTime(480, time);
    bodyFilter.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + Math.min(1.6, dur * 0.3));
    gain.gain.setValueAtTime(peak * 0.8, time + dur * 0.72);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(bodyFilter);
    bodyFilter.connect(gain);
    gain.connect(this.musicBus);
    gain.connect(this.reverbSend);

    osc.start(time);
    vib.start(time);
    osc.stop(time + dur + 0.06);
    vib.stop(time + dur + 0.06);
  }

  _playFeltPiano(freq, time, dur, peak = 0.045) {
    const ctx = this.ctx;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.value = freq;
    osc2.frequency.value = freq * 1.0015;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900, time);
    lp.frequency.exponentialRampToValueAtTime(320, time + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc1.connect(lp);
    osc2.connect(lp);
    lp.connect(gain);
    gain.connect(this.musicBus);
    gain.connect(this.reverbSend);
    gain.connect(this.delaySend);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + dur + 0.05);
    osc2.stop(time + dur + 0.05);
  }

  _playSoftKick(time, peak = 0.14) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(112, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.14);

    gain.gain.setValueAtTime(peak, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.22);

    osc.connect(gain);
    gain.connect(this.musicBus);
    osc.start(time);
    osc.stop(time + 0.24);
  }

  _playBrushedSnare(time, peak = 0.05) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1450;
    bp.Q.value = 0.9;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.17);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.musicBus);
    gain.connect(this.reverbSend);
    src.start(time, Math.random() * 2, 0.2);
  }

  _playBrushedHat(time, peak = 0.02) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 5200;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(peak, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.065);

    src.connect(hp);
    hp.connect(gain);
    gain.connect(this.musicBus);
    src.start(time, Math.random() * 2, 0.08);
  }

  // =========================================================================
  // MECHANICAL & FOLEY HARDWARE SOUND EFFECTS
  // =========================================================================

  _canPlaySfx() {
    return this.ctx && this.ctx.state === 'running' && !this.muted;
  }

  playUiClick() {
    if (!this._canPlaySfx()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.024);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.026);
    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  playVcrButton() {
    if (!this._canPlaySfx()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    // Tactile mechanical solenoid clack
    [0, 0.032].forEach((offset, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(i === 0 ? 420 : 280, now + offset);
      osc.frequency.exponentialRampToValueAtTime(95, now + offset + 0.028);
      gain.gain.setValueAtTime(0.09, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.032);
      osc.connect(gain);
      gain.connect(this.sfxBus);
      osc.start(now + offset);
      osc.stop(now + offset + 0.036);
    });
  }

  async playVcrInsert() {
    await this.ensureContext();
    if (!this._canPlaySfx()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // 1. Plastic VHS casing push-in thud
    this._clunk(now, 155, 0.16);
    // 2. Motorized VCR carriage loading servo whir
    const servo = ctx.createOscillator();
    const servoGain = ctx.createGain();
    const servoLp = ctx.createBiquadFilter();
    servo.type = 'sawtooth';
    servo.frequency.setValueAtTime(185, now + 0.1);
    servo.frequency.linearRampToValueAtTime(132, now + 0.55);
    servoLp.type = 'lowpass';
    servoLp.frequency.value = 540;
    servoGain.gain.setValueAtTime(0.0001, now + 0.09);
    servoGain.gain.linearRampToValueAtTime(0.075, now + 0.15);
    servoGain.gain.setValueAtTime(0.07, now + 0.48);
    servoGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.58);
    servo.connect(servoLp);
    servoLp.connect(servoGain);
    servoGain.connect(this.sfxBus);
    servo.start(now + 0.09);
    servo.stop(now + 0.6);

    // 3. Final head-drum drop latch & tape thread click
    this._clunk(now + 0.58, 110, 0.2);
    this._clunk(now + 0.72, 620, 0.07);
  }

  async playVcrEject() {
    await this.ensureContext();
    if (!this._canPlaySfx()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    this._clunk(now, 240, 0.12);
    const servo = ctx.createOscillator();
    const servoGain = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    servo.type = 'sawtooth';
    servo.frequency.setValueAtTime(138, now + 0.06);
    servo.frequency.linearRampToValueAtTime(225, now + 0.44);
    lp.type = 'lowpass';
    lp.frequency.value = 600;
    servoGain.gain.setValueAtTime(0.07, now + 0.06);
    servoGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.46);
    servo.connect(lp);
    lp.connect(servoGain);
    servoGain.connect(this.sfxBus);
    servo.start(now + 0.06);
    servo.stop(now + 0.48);

    // Hinged dust-flap spring pop
    this._clunk(now + 0.45, 340, 0.16);
  }

  async playRewind() {
    await this.ensureContext();
    if (!this._canPlaySfx()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    this.playVcrButton();

    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now + 0.05);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.55);
    osc.frequency.exponentialRampToValueAtTime(310, now + 0.78);
    lp.type = 'bandpass';
    lp.frequency.value = 900;
    gain.gain.setValueAtTime(0.001, now + 0.05);
    gain.gain.linearRampToValueAtTime(0.085, now + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now + 0.05);
    osc.stop(now + 0.82);
    this._clunk(now + 0.8, 190, 0.14);
  }

  async playTvPower(turningOn) {
    await this.ensureContext();
    if (!this._canPlaySfx()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    this._clunk(now, 310, 0.14);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    if (turningOn) {
      // Degauss thump + CRT high-voltage rise
      this._clunk(now + 0.04, 68, 0.25);
      osc.frequency.setValueAtTime(3200, now + 0.05);
      osc.frequency.exponentialRampToValueAtTime(11800, now + 0.45);
      gain.gain.setValueAtTime(0.035, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
    } else {
      osc.frequency.setValueAtTime(9500, now);
      osc.frequency.exponentialRampToValueAtTime(180, now + 0.28);
      gain.gain.setValueAtTime(0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
    }
    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.52);
  }

  async playChannelClick() {
    await this.ensureContext();
    if (!this._canPlaySfx()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Rotary detent click + brief VHF static snow burst
    this._clunk(now, 520, 0.13);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2400;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.09, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.sfxBus);
    src.start(now + 0.01, Math.random(), 0.12);
  }

  async playLampSwitch() {
    await this.ensureContext();
    if (!this._canPlaySfx()) return;
    const now = this.ctx.currentTime;
    // Brass pull-chain metallic chink-click
    this._clunk(now, 1850, 0.08);
    this._clunk(now + 0.055, 760, 0.13);
  }

  playKeyClick() {
    if (!this._canPlaySfx()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const pitch = 680 + Math.random() * 240;
    this._clunk(now, pitch, 0.075);
  }

  playPcBeep(freq = 880, dur = 0.09) {
    if (!this._canPlaySfx()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, now);
    lp.type = 'lowpass';
    lp.frequency.value = 2400;
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playFloppySeek() {
    if (!this._canPlaySfx()) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 5; i++) {
      this._clunk(now + i * 0.045, 220 + (i % 2) * 90, 0.065);
    }
  }

  async playStampCard() {
    await this.ensureContext();
    if (!this._canPlaySfx()) return;
    const now = this.ctx.currentTime;
    this._clunk(now, 140, 0.22);
    this._clunk(now + 0.07, 480, 0.09);
  }

  _clunk(time, freq = 220, amp = 0.12) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    osc.frequency.exponentialRampToValueAtTime(Math.max(35, freq * 0.28), time + 0.045);
    gain.gain.setValueAtTime(amp, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(time);
    osc.stop(time + 0.055);
  }

  connectMediaElement(audioEl) {
    if (!this.ctx || !audioEl || this._connectedAudioEl === audioEl) return;
    try {
      const mediaSource = this.ctx.createMediaElementSource(audioEl);
      mediaSource.connect(this.albumBus);
      this._connectedAudioEl = audioEl;
      this._albumMediaActive = true;
    } catch {
      // Element already connected or unsupported
    }
  }

  setAlbumPlayingState(isPlaying) {
    this._albumPlaying = isPlaying;
    this.emit();
  }

  getVisualizerBars(count = 8) {
    const out = new Array(count).fill(0.08);
    const hasSignal = this.musicPlaying || this._albumPlaying || this.rainEnabled;
    if (!this.analyser || !this.initialized || this.muted || !hasSignal) {
      return out;
    }
    this.analyser.getByteFrequencyData(this.freqData);
    const step = Math.max(1, Math.floor(this.freqData.length / count));
    for (let i = 0; i < count; i++) {
      let sum = 0;
      for (let j = 0; j < step; j++) {
        sum += this.freqData[i * step + j] || 0;
      }
      out[i] = Math.max(0.08, Math.min(1, (sum / step) / 215));
    }
    return out;
  }
}
