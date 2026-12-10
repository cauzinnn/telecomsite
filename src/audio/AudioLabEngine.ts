import { FORMAT_BY_ID, type FormatId } from '../data/formats';
import { computeRiaaIirCoefficients } from './riaaMath';

export type SignalSourceId = 'music' | 'sweep' | 'pink' | 'file';

function createSoftSaturationCurve(drive: number, asymmetric = false): Float32Array<ArrayBuffer> {
  const samples = 2048;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  const k = Math.max(drive, 0.001) * 8;
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    if (asymmetric) {
      // Simulate mechanical groove-wall asymmetry + hard clipping on excessive bass excursion
      const shifted = x + 0.08 * x * x;
      curve[i] = Math.tanh(shifted * (1 + k * 0.9)) * 0.92;
    } else {
      curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
    }
  }
  return curve;
}

function createQuantizerCurve(bits: number): Float32Array<ArrayBuffer> {
  const samples = 4096;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  const levels = Math.pow(2, bits);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    curve[i] = Math.round(x * levels) / levels;
  }
  return curve;
}

function buildSynthesizedMusicBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const duration = 8.0;
  const length = Math.floor(sr * duration);
  const buffer = ctx.createBuffer(2, length, sr);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);

  // Chord progression: Am9 -> Fmaj7 -> Dm9 -> E7sus4 (2s each)
  const chords = [
    [220.0, 261.63, 329.63, 392.0, 493.88], // Am9
    [174.61, 220.0, 261.63, 329.63, 392.0], // Fmaj7
    [146.83, 174.61, 220.0, 261.63, 329.63], // Dm9
    [164.81, 220.0, 246.94, 293.66, 329.63], // E7sus4
  ];
  const bassNotes = [55.0, 43.65, 73.42, 82.41]; // A1 (55Hz), F1 (43.6Hz), D2, E2

  // Deterministic PRNG for crisp hi-hat / brilliance layer
  let seed = 133742;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 0xffffffff) * 2 - 1;
  };

  // Simple 1-pole highpass state for hi-hat transients (energy 6kHz - 19kHz)
  let hpPrevIn = 0;
  let hpPrevOut = 0;

  for (let i = 0; i < length; i++) {
    const t = i / sr;
    const chordIdx = Math.min(3, Math.floor(t / 2.0));
    const localT = t - chordIdx * 2.0;

    // Smooth chord envelope
    const padEnv =
      Math.min(1, localT / 0.04) * Math.min(1, (2.0 - localT) / 0.08) * Math.exp(-localT * 0.45);

    // Sub-bass pulse every 0.5s to clearly stress low-frequency groove excursion
    const beatT = t % 0.5;
    const bassEnv = Math.min(1, beatT / 0.012) * Math.exp(-beatT * 4.2);
    const fBass = bassNotes[chordIdx];
    const bassSample =
      (Math.sin(2 * Math.PI * fBass * t) * 0.8 +
        Math.sin(2 * Math.PI * fBass * 2 * t) * 0.25) *
      bassEnv *
      0.34;

    // Electric piano / acoustic harmonic pad
    let padL = 0;
    let padR = 0;
    const chord = chords[chordIdx];
    for (let n = 0; n < chord.length; n++) {
      const f = chord[n];
      const harmonicSum =
        Math.sin(2 * Math.PI * f * t) * 0.55 +
        Math.sin(2 * Math.PI * f * 2 * t) * 0.22 +
        Math.sin(2 * Math.PI * f * 3 * t) * 0.1 +
        Math.sin(2 * Math.PI * f * 5 * t) * 0.04;
      const pan = 0.35 + (n / (chord.length - 1)) * 0.3;
      padL += harmonicSum * (1 - pan);
      padR += harmonicSum * pan;
    }
    padL = (padL / chord.length) * padEnv * 0.48;
    padR = (padR / chord.length) * padEnv * 0.48;

    // Crisp plucked bell/arpeggio harmonics (2kHz - 10kHz) every 0.25s
    const arpStep = Math.floor(t / 0.25);
    const arpT = t % 0.25;
    const arpFreq = chord[arpStep % chord.length] * 4;
    const arpEnv = Math.min(1, arpT / 0.004) * Math.exp(-arpT * 14);
    const arpSig =
      (Math.sin(2 * Math.PI * arpFreq * t) * 0.65 +
        Math.sin(2 * Math.PI * arpFreq * 2.0 * t) * 0.35) *
      arpEnv *
      0.11;

    // Brushed hi-hat / air transients (6kHz - 18kHz) every 0.25s for bitrate cutoff comparison
    const hatT = t % 0.25;
    const isAccent = Math.floor(t / 0.25) % 2 === 1;
    const hatEnv = Math.min(1, hatT / 0.0015) * Math.exp(-hatT * (isAccent ? 28 : 55));
    const white = nextRand();
    // High-pass filter around ~7 kHz
    const hpOut = 0.52 * (hpPrevOut + white - hpPrevIn);
    hpPrevIn = white;
    hpPrevOut = hpOut;
    const hatSig = hpOut * hatEnv * (isAccent ? 0.18 : 0.1);

    // Subtle stereo spread on hat/arp
    left[i] = Math.max(-0.95, Math.min(0.95, bassSample + padL + arpSig * 0.8 + hatSig * 0.9));
    right[i] = Math.max(-0.95, Math.min(0.95, bassSample + padR + arpSig * 1.1 + hatSig * 0.7));
  }

  return buffer;
}

function buildSweepBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const duration = 6.0;
  const length = Math.floor(sr * duration);
  const buffer = ctx.createBuffer(2, length, sr);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);

  const fStart = 25;
  const fEnd = Math.min(20500, sr * 0.45);
  const k = Math.log(fEnd / fStart) / duration;

  for (let i = 0; i < length; i++) {
    const t = i / sr;
    const phase = (2 * Math.PI * fStart * (Math.exp(k * t) - 1)) / k;
    const fade = Math.min(1, t / 0.04) * Math.min(1, (duration - t) / 0.04);
    const val = Math.sin(phase) * 0.36 * fade;
    left[i] = val;
    right[i] = val;
  }

  return buffer;
}

function buildPinkNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const duration = 5.0;
  const length = Math.floor(sr * duration);
  const buffer = ctx.createBuffer(2, length, sr);

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let b0 = 0,
      b1 = 0,
      b2 = 0,
      b3 = 0,
      b4 = 0,
      b5 = 0,
      b6 = 0;
    let seed = ch === 0 ? 918273 : 372819;
    for (let i = 0; i < length; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const white = (seed / 0xffffffff) * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.055;
      b6 = white * 0.115926;
      data[i] = Math.max(-0.9, Math.min(0.9, pink));
    }
  }

  return buffer;
}

function buildVinylCrackleBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const duration = 4.0;
  const length = Math.floor(sr * duration);
  const buffer = ctx.createBuffer(2, length, sr);

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let seed = ch === 0 ? 551122 : 884411;
    let b0 = 0,
      b1 = 0,
      b2 = 0;
    for (let i = 0; i < length; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const white = (seed / 0xffffffff) * 2 - 1;
      b0 = 0.997 * b0 + white * 0.04;
      b1 = 0.95 * b1 + white * 0.12;
      b2 = 0.7 * b2 + white * 0.2;
      let sample = (b0 + b1 + b2) * 0.25;

      // Occasional micro dust pop
      seed = (seed * 1664525 + 1013904223) >>> 0;
      if (seed / 0xffffffff > 0.99965) {
        sample += (ch === 0 ? 0.45 : -0.35) * ((seed % 100) / 100);
      }
      data[i] = Math.max(-0.8, Math.min(0.8, sample));
    }
  }
  return buffer;
}

export class AudioLabEngine {
  private ctx: AudioContext | null = null;
  private sourceBus: GainNode | null = null;
  private chainOutputBus: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;

  private activeChainNodes: AudioNode[] = [];
  private activeNoiseSource: AudioBufferSourceNode | null = null;
  private activeMainSource: AudioBufferSourceNode | null = null;

  private buffers: Partial<Record<SignalSourceId, AudioBuffer>> = {};
  private vinylNoiseBuffer: AudioBuffer | null = null;

  private currentFormat: FormatId = 'cd';
  private currentSource: SignalSourceId = 'music';
  private currentVolume = 0.8;
  /** 1.0 = outer edge of vinyl (fast linear velocity), 0.0 = inner groove */
  private grooveRadius = 0.85;
  private isPlaying = false;
  private customFileName = '';

  public getSampleRate(): number {
    return this.ctx?.sampleRate ?? 48000;
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }

  public getCustomFileName(): string {
    return this.customFileName;
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.sourceBus = this.ctx.createGain();
      this.chainOutputBus = this.ctx.createGain();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.currentVolume;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 4096;
      this.analyser.smoothingTimeConstant = 0.72;
      this.analyser.minDecibels = -100;
      this.analyser.maxDecibels = -6;

      this.chainOutputBus.connect(this.analyser);
      this.analyser.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.vinylNoiseBuffer = buildVinylCrackleBuffer(this.ctx);
      this.rebuildChain();
    }
    return this.ctx;
  }

  public async loadCustomFile(file: File): Promise<string> {
    const ctx = this.ensureContext();
    const arr = await file.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arr);
    this.buffers.file = decoded;
    this.customFileName = file.name;
    if (this.isPlaying && this.currentSource === 'file') {
      this.startSource('file');
    }
    return file.name;
  }

  public setVolume(vol: number): void {
    this.currentVolume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.currentVolume, this.ctx.currentTime, 0.02);
    }
  }

  public setFormat(formatId: FormatId): void {
    this.currentFormat = formatId;
    if (this.ctx) {
      this.rebuildChain();
    }
  }

  public setGrooveRadius(radiusNorm: number): void {
    this.grooveRadius = Math.max(0, Math.min(1, radiusNorm));
    if (this.ctx && FORMAT_BY_ID[this.currentFormat].category === 'vinyl') {
      this.rebuildChain();
    }
  }

  public setSource(sourceId: SignalSourceId): void {
    this.currentSource = sourceId;
    if (this.isPlaying) {
      this.startSource(sourceId);
    }
  }

  public async play(): Promise<void> {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    this.isPlaying = true;
    this.startSource(this.currentSource);
  }

  public stop(): void {
    this.isPlaying = false;
    if (this.activeMainSource) {
      try {
        this.activeMainSource.stop();
        this.activeMainSource.disconnect();
      } catch {
        // Ignore already stopped
      }
      this.activeMainSource = null;
    }
  }

  private getBufferForSource(sourceId: SignalSourceId): AudioBuffer {
    const ctx = this.ensureContext();
    if (sourceId === 'file' && this.buffers.file) {
      return this.buffers.file;
    }
    if (!this.buffers[sourceId]) {
      if (sourceId === 'sweep') {
        this.buffers.sweep = buildSweepBuffer(ctx);
      } else if (sourceId === 'pink') {
        this.buffers.pink = buildPinkNoiseBuffer(ctx);
      } else {
        this.buffers.music = buildSynthesizedMusicBuffer(ctx);
      }
    }
    return this.buffers[sourceId]!;
  }

  private startSource(sourceId: SignalSourceId): void {
    const ctx = this.ensureContext();
    if (!this.sourceBus) return;

    if (this.activeMainSource) {
      try {
        this.activeMainSource.stop();
        this.activeMainSource.disconnect();
      } catch {
        // Ignore
      }
    }

    const buf = this.getBufferForSource(sourceId);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(this.sourceBus);
    src.start(0);
    this.activeMainSource = src;
  }

  private cleanupChain(): void {
    if (this.activeNoiseSource) {
      try {
        this.activeNoiseSource.stop();
        this.activeNoiseSource.disconnect();
      } catch {
        // Ignore
      }
      this.activeNoiseSource = null;
    }
    for (const node of this.activeChainNodes) {
      try {
        node.disconnect();
      } catch {
        // Ignore
      }
    }
    this.activeChainNodes = [];
  }

  private rebuildChain(): void {
    if (!this.ctx || !this.sourceBus || !this.chainOutputBus) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const spec = FORMAT_BY_ID[this.currentFormat];

    // Smooth micro cross-fade to avoid clicks on format switch
    this.chainOutputBus.gain.cancelScheduledValues(now);
    this.chainOutputBus.gain.setValueAtTime(0.05, now);
    this.chainOutputBus.gain.linearRampToValueAtTime(1.0, now + 0.03);

    this.sourceBus.disconnect();
    this.cleanupChain();

    const nodes: AudioNode[] = [];
    let head: AudioNode = this.sourceBus;

    const connectNext = (node: AudioNode) => {
      head.connect(node);
      nodes.push(node);
      head = node;
    };

    const sr = ctx.sampleRate;
    const { dsp } = spec;

    if (dsp.riaaMode === 'none') {
      // Digital formats (MP3 64/128/320, CD, DVD, FLAC)
      if (dsp.bitDepth < 24) {
        const shaper = ctx.createWaveShaper();
        shaper.curve = createQuantizerCurve(dsp.bitDepth);
        connectNext(shaper);
      }

      if (dsp.perceptualSmear > 0) {
        // Subtle mid-high comb/ringing characteristic of low-bitrate perceptual codecs
        const gritShaper = ctx.createWaveShaper();
        gritShaper.curve = createSoftSaturationCurve(dsp.harmonicDrive, false);
        connectNext(gritShaper);

        const presenceDip = ctx.createBiquadFilter();
        presenceDip.type = 'peaking';
        presenceDip.frequency.value = 5200;
        presenceDip.Q.value = 2.4;
        presenceDip.gain.value = -dsp.perceptualSmear * 4.5;
        connectNext(presenceDip);
      }

      const maxCutoff = Math.min(dsp.lowpassHz, sr * 0.46);
      // 24 dB/oct Butterworth steep brickwall filter
      const lp1 = ctx.createBiquadFilter();
      lp1.type = 'lowpass';
      lp1.frequency.value = maxCutoff;
      lp1.Q.value = 0.707;
      connectNext(lp1);

      const lp2 = ctx.createBiquadFilter();
      lp2.type = 'lowpass';
      lp2.frequency.value = maxCutoff;
      lp2.Q.value = 0.707;
      connectNext(lp2);
    } else if (dsp.riaaMode === 'full-riaa') {
      // Headroom attenuation before +19.6 dB pre-emphasis so highs never clip the groove shaper
      const cutHeadroom = ctx.createGain();
      cutHeadroom.gain.value = 0.25;
      connectNext(cutHeadroom);

      // 1. RIAA Pre-emphasis (recording stage)
      const preCoeffs = computeRiaaIirCoefficients(sr, 'pre-emphasis');
      const preFilter = ctx.createIIRFilter(preCoeffs.feedforward, preCoeffs.feedback);
      connectNext(preFilter);

      // 2. Vinyl mechanical groove nonlinearity + inner-groove linear velocity rolloff (v = w * r)
      const grooveSat = ctx.createWaveShaper();
      grooveSat.curve = createSoftSaturationCurve(dsp.harmonicDrive + (1 - this.grooveRadius) * 0.08, false);
      connectNext(grooveSat);

      const grooveCutoff = 10500 + this.grooveRadius * 7000; // 10.5 kHz (miolo) -> 17.5 kHz (borda externa)
      const grooveLp = ctx.createBiquadFilter();
      grooveLp.type = 'lowpass';
      grooveLp.frequency.value = Math.min(grooveCutoff, sr * 0.45);
      grooveLp.Q.value = 0.707;
      connectNext(grooveLp);

      // 3. Inject subtle surface noise BEFORE de-emphasis (just like real vinyl)
      const noiseSum = ctx.createGain();
      connectNext(noiseSum);

      if (this.vinylNoiseBuffer) {
        const noiseSrc = ctx.createBufferSource();
        noiseSrc.buffer = this.vinylNoiseBuffer;
        noiseSrc.loop = true;
        const noiseGain = ctx.createGain();
        noiseGain.gain.value = Math.pow(10, dsp.surfaceNoiseDb / 20) * 0.35;
        noiseSrc.connect(noiseGain);
        noiseGain.connect(noiseSum);
        noiseSrc.start(0);
        this.activeNoiseSource = noiseSrc;
        nodes.push(noiseGain);
      }

      // 4. RIAA De-emphasis (phono preamp playback stage)
      const deCoeffs = computeRiaaIirCoefficients(sr, 'de-emphasis');
      const deFilter = ctx.createIIRFilter(deCoeffs.feedforward, deCoeffs.feedback);
      connectNext(deFilter);

      // Restore unity playback level
      const makeupGain = ctx.createGain();
      makeupGain.gain.value = 4.0;
      connectNext(makeupGain);

      // Subsonic turntable rumble guard below 24 Hz
      const subsonic = ctx.createBiquadFilter();
      subsonic.type = 'highpass';
      subsonic.frequency.value = 24;
      subsonic.Q.value = 0.707;
      connectNext(subsonic);
    } else if (dsp.riaaMode === 'no-eq-raw') {
      // No RIAA Pre-emphasis & No RIAA De-emphasis:
      // Bass displacement x ~ 1/f causes groove-wall saturation; highs fall into surface noise floor
      const bassExcursion = ctx.createBiquadFilter();
      bassExcursion.type = 'lowshelf';
      bassExcursion.frequency.value = 240;
      bassExcursion.gain.value = 12.5;
      connectNext(bassExcursion);

      const mechanicalClip = ctx.createWaveShaper();
      mechanicalClip.curve = createSoftSaturationCurve(dsp.harmonicDrive, true);
      connectNext(mechanicalClip);

      const trebleLoss = ctx.createBiquadFilter();
      trebleLoss.type = 'highshelf';
      trebleLoss.frequency.value = 1600;
      trebleLoss.gain.value = -13.0;
      connectNext(trebleLoss);

      const rawLp = ctx.createBiquadFilter();
      rawLp.type = 'lowpass';
      rawLp.frequency.value = 8200;
      rawLp.Q.value = 0.65;
      connectNext(rawLp);

      const noiseSum = ctx.createGain();
      connectNext(noiseSum);
      if (this.vinylNoiseBuffer) {
        const noiseSrc = ctx.createBufferSource();
        noiseSrc.buffer = this.vinylNoiseBuffer;
        noiseSrc.loop = true;
        const noiseGain = ctx.createGain();
        noiseGain.gain.value = Math.pow(10, dsp.surfaceNoiseDb / 20);
        noiseSrc.connect(noiseGain);
        noiseGain.connect(noiseSum);
        noiseSrc.start(0);
        this.activeNoiseSource = noiseSrc;
        nodes.push(noiseGain);
      }

      const normalizeGain = ctx.createGain();
      normalizeGain.gain.value = 0.58;
      connectNext(normalizeGain);
    } else if (dsp.riaaMode === 'pre-only') {
      // Recorded WITH RIAA pre-emphasis, played WITHOUT RIAA de-emphasis (+19 dB @ 20 kHz, -19 dB @ 20 Hz)
      const preCoeffs = computeRiaaIirCoefficients(sr, 'pre-emphasis');
      const preFilter = ctx.createIIRFilter(preCoeffs.feedforward, preCoeffs.feedback);
      connectNext(preFilter);

      // Protect listener's speakers/ears from +19 dB treble clipping while keeping exact spectral shape
      const headroom = ctx.createGain();
      headroom.gain.value = 0.28;
      connectNext(headroom);
    }

    head.connect(this.chainOutputBus);
    this.activeChainNodes = nodes;
  }

  public dispose(): void {
    this.stop();
    this.cleanupChain();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
