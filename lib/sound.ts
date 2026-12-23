import {
  buildDiatonicChord,
  CHORD_VOICINGS,
  midiNoteToFreq,
  type VoiceMode,
  type VoiceModeId,
} from "./chords";

export { buildDiatonicChord, CHORD_VOICINGS };
export type { VoiceMode, VoiceModeId };

export interface ChordEngineParams {
  mode?: VoiceModeId;
  volume?: number;
  muted?: boolean;
}

export interface ChordEngine {
  triggerChord: (midis: number[]) => Promise<void>;
  releaseChord: () => void;
  setHold: (nextHold: boolean) => Promise<void>;
  setParams: (patch: ChordEngineParams) => void;
  getPeakLevel: () => number;
  getTimeDomainData: (target: Uint8Array<ArrayBuffer>) => boolean;
  dispose: () => void;
}

interface ModeSynthProfile {
  attack: number;
  release: number;
  strum: number;
  stereoWidth: number;
  vibRate: number;
  vibDepth: number;
  filterStart: number;
  filterPeak: number;
  filterSus: number;
  filterDecay: number;
  filterQ: number;
}

let audioContext: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;
let lastKnobClickTime = 0;

export function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") {
    return null;
  }

  if (!audioContext) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    audioContext = new AudioCtx();
  }

  return audioContext;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 0.06);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buffer;
  return buffer;
}

/**
 * Plays a crisp 1980s plastic rotary-encoder click.
 * Pitch subtly rises with the normalized knob position (0..1).
 */
export function playKnobClick(ratio = 0.5): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }

  const now = ctx.currentTime;
  if (now - lastKnobClickTime < 0.028) return;
  lastKnobClickTime = now;

  const t = Math.max(0, Math.min(1, ratio));

  const noise = ctx.createBufferSource();
  noise.buffer = getNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(1450 + t * 880, now);
  filter.Q.setValueAtTime(4.8, now);

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.0001, now);
  noiseGain.gain.linearRampToValueAtTime(0.16, now + 0.0012);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.014);

  noise.connect(filter);
  filter.connect(noiseGain);
  noiseGain.connect(ctx.destination);
  noise.start(now);
  noise.stop(now + 0.018);

  const body = ctx.createOscillator();
  body.type = "triangle";
  body.frequency.setValueAtTime(420 + t * 220, now);
  body.frequency.exponentialRampToValueAtTime(115, now + 0.013);

  const bodyGain = ctx.createGain();
  bodyGain.gain.setValueAtTime(0.075, now);
  bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.015);

  body.connect(bodyGain);
  bodyGain.connect(ctx.destination);
  body.start(now);
  body.stop(now + 0.017);
}

/**
 * Plays a chunky mechanical pushbutton snap ("ka-click").
 */
export function playSwitchClick(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }

  const now = ctx.currentTime;

  const snap = ctx.createBufferSource();
  snap.buffer = getNoiseBuffer(ctx);

  const hp = ctx.createBiquadFilter();
  hp.type = "bandpass";
  hp.frequency.setValueAtTime(2800, now);
  hp.Q.setValueAtTime(2.6, now);

  const snapGain = ctx.createGain();
  snapGain.gain.setValueAtTime(0.0001, now);
  snapGain.gain.linearRampToValueAtTime(0.22, now + 0.0015);
  snapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);

  snap.connect(hp);
  hp.connect(snapGain);
  snapGain.connect(ctx.destination);
  snap.start(now);
  snap.stop(now + 0.025);

  const thock = ctx.createOscillator();
  thock.type = "sine";
  thock.frequency.setValueAtTime(240, now + 0.004);
  thock.frequency.exponentialRampToValueAtTime(75, now + 0.032);

  const thockGain = ctx.createGain();
  thockGain.gain.setValueAtTime(0.0001, now);
  thockGain.gain.linearRampToValueAtTime(0.16, now + 0.005);
  thockGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.036);

  thock.connect(thockGain);
  thockGain.connect(ctx.destination);
  thock.start(now);
  thock.stop(now + 0.04);
}

/**
 * Plays a heavier locking toggle switch clunk for HOLD / MUTE switches.
 */
export function playToggleClick(isOn = true): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }

  const now = ctx.currentTime;

  const noise = ctx.createBufferSource();
  noise.buffer = getNoiseBuffer(ctx);

  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.setValueAtTime(isOn ? 1900 : 1200, now);
  bp.Q.setValueAtTime(1.8, now);

  const nGain = ctx.createGain();
  nGain.gain.setValueAtTime(0.0001, now);
  nGain.gain.linearRampToValueAtTime(0.28, now + 0.002);
  nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.038);

  noise.connect(bp);
  bp.connect(nGain);
  nGain.connect(ctx.destination);
  noise.start(now);
  noise.stop(now + 0.042);

  const clunk = ctx.createOscillator();
  clunk.type = "triangle";
  clunk.frequency.setValueAtTime(isOn ? 320 : 210, now);
  clunk.frequency.exponentialRampToValueAtTime(62, now + 0.045);

  const cGain = ctx.createGain();
  cGain.gain.setValueAtTime(0.22, now);
  cGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

  clunk.connect(cGain);
  cGain.connect(ctx.destination);
  clunk.start(now);
  clunk.stop(now + 0.055);
}

function createSoftClipCurve(samples = 1024): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    curve[i] = Math.tanh(x * 1.5);
  }
  return curve;
}

export const VOICE_MODES: readonly VoiceMode[] = [
  { id: "soft", code: "01", short: "SOFT", name: "SOFT", color: "#fde68a", reverb: 0.42, cutoff: 1200 },
  { id: "bright", code: "02", short: "BRIT", name: "BRIGHT", color: "#38bdf8", reverb: 0.34, cutoff: 8200 },
  { id: "retro", code: "03", short: "RTR", name: "RETRO", color: "#bef264", reverb: 0.0, cutoff: 3800 },
  { id: "pure", code: "04", short: "PURE", name: "PURE", color: "#f4f4f5", reverb: 0.14, cutoff: 12000 },
  { id: "emotional", code: "05", short: "EMOT", name: "EMOTIONAL", color: "#f9a8d4", reverb: 0.56, cutoff: 2300 },
  { id: "angelic", code: "06", short: "ANGL", name: "ANGELIC", color: "#7dd3fc", reverb: 0.7, cutoff: 4500 },
];

const MODE_SYNTH_PROFILES: Record<VoiceModeId, ModeSynthProfile> = {
  soft: {
    attack: 0.075,
    release: 0.72,
    strum: 0.014,
    stereoWidth: 0.8,
    vibRate: 3.8,
    vibDepth: 3.5,
    filterStart: 0.62,
    filterPeak: 1.38,
    filterSus: 0.92,
    filterDecay: 0.45,
    filterQ: 0.9,
  },
  bright: {
    attack: 0.025,
    release: 0.48,
    strum: 0.013,
    stereoWidth: 0.92,
    vibRate: 5.4,
    vibDepth: 2.5,
    filterStart: 0.32,
    filterPeak: 1.65,
    filterSus: 0.82,
    filterDecay: 0.34,
    filterQ: 1.5,
  },
  retro: {
    attack: 0.008,
    release: 0.16,
    strum: 0.018,
    stereoWidth: 0.58,
    vibRate: 6.4,
    vibDepth: 4.0,
    filterStart: 0.38,
    filterPeak: 2.05,
    filterSus: 0.75,
    filterDecay: 0.18,
    filterQ: 2.4,
  },
  pure: {
    attack: 0.02,
    release: 0.42,
    strum: 0.012,
    stereoWidth: 0.45,
    vibRate: 4.5,
    vibDepth: 0,
    filterStart: 1.0,
    filterPeak: 1.0,
    filterSus: 1.0,
    filterDecay: 0.25,
    filterQ: 0.7,
  },
  emotional: {
    attack: 0.065,
    release: 0.85,
    strum: 0.022,
    stereoWidth: 1.0,
    vibRate: 4.3,
    vibDepth: 5.5,
    filterStart: 0.48,
    filterPeak: 1.48,
    filterSus: 0.88,
    filterDecay: 0.58,
    filterQ: 1.15,
  },
  angelic: {
    attack: 0.14,
    release: 1.15,
    strum: 0.022,
    stereoWidth: 1.0,
    vibRate: 5.0,
    vibDepth: 7.5,
    filterStart: 0.52,
    filterPeak: 1.52,
    filterSus: 1.0,
    filterDecay: 0.65,
    filterQ: 1.0,
  },
};

const PAN_SPREAD_PATTERN = [0, -0.34, 0.34, -0.56, 0.56, -0.72, 0.72];

function clampFreq(hz: number): number {
  return Math.max(120, Math.min(18000, hz));
}

function createImpulseResponse(ctx: AudioContext, seconds = 2.6, decay = 2.4): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * seconds);
  const impulse = ctx.createBuffer(2, length, sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const channel = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, decay) * Math.min(1, i / (sampleRate * 0.03));
      channel[i] = (Math.random() * 2 - 1) * env;
    }
  }
  return impulse;
}

/**
 * Polyphonic HiChord-style chord synthesizer with:
 * - Per-note stereo panning (bass centered, chord tones fanned left/right)
 * - Per-chord low-pass filter envelope on attack for expressive timbre
 * - Shared subtle vibrato LFO (pitch drift in cents, tailored per voice mode)
 * - Warm bass root + human-like strummed chord voices
 * - Soft-clipper + gentle bus compressor + parallel stereo algorithmic reverb
 * - Smooth crossfading between chords + hold/latch mode
 */
export function createChordEngine(initial: ChordEngineParams = {}): ChordEngine {
  let state: Required<ChordEngineParams> = {
    mode: "angelic",
    volume: 0.55,
    muted: false,
    ...initial,
  };

  let masterBus: GainNode | null = null;
  let busShaper: WaveShaperNode | null = null;
  let busFilter: BiquadFilterNode | null = null;
  let compressor: DynamicsCompressorNode | null = null;
  let dryGain: GainNode | null = null;
  let wetGain: GainNode | null = null;
  let convolver: ConvolverNode | null = null;
  let reverbTone: BiquadFilterNode | null = null;
  let vibratoLfo: OscillatorNode | null = null;
  let vibratoGain: GainNode | null = null;
  let masterGain: GainNode | null = null;
  let analyser: AnalyserNode | null = null;

  let activeChordStop: (() => void) | null = null;
  let activeMidis: number[] = [];
  let holdOn = false;

  const getModeDef = () => VOICE_MODES.find((m) => m.id === state.mode) ?? VOICE_MODES[0];
  const getModeProfile = () => MODE_SYNTH_PROFILES[state.mode] ?? MODE_SYNTH_PROFILES.angelic;

  const applyModeBus = (now: number) => {
    if (!wetGain || !dryGain || !reverbTone || !vibratoLfo || !vibratoGain) return;
    const def = getModeDef();
    const profile = getModeProfile();
    const wet = def.reverb ?? 0.35;
    wetGain.gain.setTargetAtTime(wet, now, 0.04);
    dryGain.gain.setTargetAtTime(1 - wet * 0.25, now, 0.04);
    reverbTone.frequency.setTargetAtTime(
      state.mode === "bright" ? 7200 : state.mode === "angelic" ? 5400 : 3800,
      now,
      0.04
    );
    vibratoLfo.frequency.setTargetAtTime(profile.vibRate, now, 0.05);
    vibratoGain.gain.setTargetAtTime(profile.vibDepth, now, 0.05);
  };

  const ensureBus = async (): Promise<AudioContext | null> => {
    const ctx = getAudioContext();
    if (!ctx) return null;
    if (ctx.state === "suspended") await ctx.resume();
    if (masterBus) return ctx;

    const now = ctx.currentTime;

    masterBus = ctx.createGain();
    busShaper = ctx.createWaveShaper();
    busFilter = ctx.createBiquadFilter();
    compressor = ctx.createDynamicsCompressor();
    dryGain = ctx.createGain();
    wetGain = ctx.createGain();
    convolver = ctx.createConvolver();
    reverbTone = ctx.createBiquadFilter();
    vibratoLfo = ctx.createOscillator();
    vibratoGain = ctx.createGain();
    masterGain = ctx.createGain();
    analyser = ctx.createAnalyser();

    masterBus.gain.setValueAtTime(0.85, now);
    busShaper.curve = createSoftClipCurve();
    busShaper.oversample = "2x";

    busFilter.type = "lowpass";
    busFilter.frequency.setValueAtTime(14000, now);
    busFilter.Q.setValueAtTime(0.7, now);

    compressor.threshold.setValueAtTime(-16, now);
    compressor.knee.setValueAtTime(18, now);
    compressor.ratio.setValueAtTime(3.2, now);
    compressor.attack.setValueAtTime(0.01, now);
    compressor.release.setValueAtTime(0.18, now);

    convolver.buffer = createImpulseResponse(ctx, 2.8, 2.4);
    reverbTone.type = "lowpass";
    reverbTone.frequency.setValueAtTime(4400, now);

    vibratoLfo.type = "sine";
    vibratoLfo.frequency.setValueAtTime(getModeProfile().vibRate, now);
    vibratoGain.gain.setValueAtTime(getModeProfile().vibDepth, now);
    vibratoLfo.connect(vibratoGain);
    vibratoLfo.start(now);

    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.6;

    masterGain.gain.setValueAtTime(state.muted ? 0 : state.volume, now);

    masterBus.connect(busShaper);
    busShaper.connect(busFilter);
    busFilter.connect(compressor);

    compressor.connect(dryGain);
    dryGain.connect(masterGain);

    compressor.connect(convolver);
    convolver.connect(reverbTone);
    reverbTone.connect(wetGain);
    wetGain.connect(masterGain);

    masterGain.connect(analyser);
    analyser.connect(ctx.destination);

    applyModeBus(now);
    return ctx;
  };

  const spawnChordVoices = (ctx: AudioContext, midis: number[]): (() => void) => {
    const now = ctx.currentTime;
    const def = getModeDef();
    const profile = getModeProfile();
    const baseCutoff = def.cutoff || 3600;

    const chordFilter = ctx.createBiquadFilter();
    chordFilter.type = "lowpass";
    chordFilter.Q.setValueAtTime(profile.filterQ, now);
    const startCut = clampFreq(baseCutoff * profile.filterStart);
    const peakCut = clampFreq(baseCutoff * profile.filterPeak);
    const susCut = clampFreq(baseCutoff * profile.filterSus);
    chordFilter.frequency.setValueAtTime(startCut, now);
    chordFilter.frequency.exponentialRampToValueAtTime(peakCut, now + Math.max(0.012, profile.attack));
    chordFilter.frequency.exponentialRampToValueAtTime(
      susCut,
      now + Math.max(0.012, profile.attack) + profile.filterDecay
    );

    const chordGroup = ctx.createGain();
    chordGroup.gain.setValueAtTime(1.0, now);

    const chordVibGain = ctx.createGain();
    chordVibGain.gain.setValueAtTime(1.0, now);
    vibratoGain?.connect(chordVibGain);

    chordFilter.connect(chordGroup);
    chordGroup.connect(masterBus!);

    const oscs: OscillatorNode[] = [];
    const subNodes: AudioNode[] = [];
    const perNoteLevel = 0.24 / Math.sqrt(Math.max(1, midis.length / 3));
    const canPan = typeof ctx.createStereoPanner === "function";

    const isAngelic = state.mode === "angelic";
    const isEmotional = state.mode === "emotional";
    const isSoft = state.mode === "soft";
    const isBright = state.mode === "bright";
    const isRetro = state.mode === "retro";
    const isPure = state.mode === "pure";

    midis.forEach((midi, idx) => {
      const startAt = now + idx * profile.strum;
      const isBass = idx === 0;
      const freq = midiNoteToFreq(midi);

      const noteGain = ctx.createGain();
      const targetAmp = isBass ? perNoteLevel * 0.92 : perNoteLevel;
      noteGain.gain.setValueAtTime(0.0001, startAt);
      noteGain.gain.linearRampToValueAtTime(targetAmp, startAt + profile.attack);
      if (isEmotional || isSoft) {
        noteGain.gain.setTargetAtTime(targetAmp * 0.72, startAt + profile.attack, 0.32);
      }

      if (canPan) {
        const panner = ctx.createStereoPanner();
        const basePan = PAN_SPREAD_PATTERN[idx % PAN_SPREAD_PATTERN.length] ?? 0;
        panner.pan.setValueAtTime(basePan * profile.stereoWidth, startAt);
        noteGain.connect(panner);
        panner.connect(chordFilter);
        subNodes.push(panner);
      } else {
        noteGain.connect(chordFilter);
      }
      subNodes.push(noteGain);

      const addOsc = (
        type: OscillatorType,
        f: number,
        detuneCents: number,
        gainScale: number,
        vibratoScale = 1
      ) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(f, startAt);
        if (detuneCents) o.detune.setValueAtTime(detuneCents, startAt);
        if (vibratoScale > 0 && !isBass) {
          chordVibGain.connect(o.detune);
        }
        g.gain.setValueAtTime(gainScale, startAt);
        o.connect(g);
        g.connect(noteGain);
        o.start(startAt);
        oscs.push(o);
        subNodes.push(g);
      };

      if (isAngelic) {
        addOsc(isBass ? "sine" : "triangle", freq, -5, 0.72);
        addOsc("sine", freq, 6, 0.55);
        if (!isBass && idx >= 1) {
          addOsc("sine", freq * 2, 9, 0.24);
        }
      } else if (isEmotional) {
        addOsc(isBass ? "sine" : "triangle", freq, -3, 0.78);
        addOsc("sine", freq, 5, 0.48);
        if (!isBass) {
          addOsc("triangle", freq, 0, 0.22);
        }
      } else if (isBright) {
        addOsc(isBass ? "triangle" : "sawtooth", freq, -7, 0.48);
        addOsc(isBass ? "sine" : "sawtooth", freq, 7, 0.44);
        if (!isBass) addOsc("triangle", freq * 2, 4, 0.2);
      } else if (isRetro) {
        addOsc(isBass ? "triangle" : "square", freq, isBass ? 0 : -4, isBass ? 0.8 : 0.46);
        if (!isBass) addOsc("square", freq, 5, 0.24);
      } else if (isSoft) {
        addOsc("triangle", freq, -2, 0.65);
        addOsc("sine", freq, 3, 0.55);
      } else if (isPure) {
        addOsc("sine", freq, 0, 0.9, 0);
      }
    });

    let stopped = false;
    return () => {
      if (stopped) return;
      stopped = true;
      const t = ctx.currentTime;
      const rel = profile.release;

      chordGroup.gain.cancelScheduledValues(t);
      chordGroup.gain.setValueAtTime(Math.max(0.0001, chordGroup.gain.value), t);
      chordGroup.gain.exponentialRampToValueAtTime(0.0001, t + rel);

      chordFilter.frequency.cancelScheduledValues(t);
      chordFilter.frequency.setValueAtTime(Math.max(120, chordFilter.frequency.value), t);
      chordFilter.frequency.exponentialRampToValueAtTime(clampFreq(baseCutoff * 0.55), t + rel);

      const stopAt = t + rel + 0.08;
      oscs.forEach((o) => {
        try {
          o.stop(stopAt);
        } catch {
          // Already stopped
        }
      });

      setTimeout(() => {
        try {
          vibratoGain?.disconnect(chordVibGain);
        } catch {
          // Already disconnected
        }
        try {
          chordVibGain.disconnect();
          oscs.forEach((o) => o.disconnect());
          subNodes.forEach((n) => n.disconnect());
          chordFilter.disconnect();
          chordGroup.disconnect();
        } catch {
          // Safe cleanup
        }
      }, (rel + 0.16) * 1000);
    };
  };

  return {
    async triggerChord(midis) {
      const ctx = await ensureBus();
      if (!ctx) return;

      if (activeChordStop) {
        activeChordStop();
        activeChordStop = null;
      }

      activeMidis = midis;
      activeChordStop = spawnChordVoices(ctx, midis);
    },

    releaseChord() {
      if (holdOn) return;
      if (activeChordStop) {
        activeChordStop();
        activeChordStop = null;
      }
      activeMidis = [];
    },

    async setHold(nextHold) {
      holdOn = nextHold;
      if (!holdOn && activeChordStop) {
        activeChordStop();
        activeChordStop = null;
        activeMidis = [];
      }
    },

    setParams(patch) {
      const modeChanged = patch.mode !== undefined && patch.mode !== state.mode;
      state = { ...state, ...patch };
      const ctx = getAudioContext();
      if (!ctx || !masterBus) return;
      const now = ctx.currentTime;

      if (modeChanged) {
        applyModeBus(now);
        if (holdOn && activeMidis.length > 0 && activeChordStop) {
          activeChordStop();
          activeChordStop = spawnChordVoices(ctx, activeMidis);
        }
      }
      if ((patch.volume !== undefined || patch.muted !== undefined) && masterGain) {
        masterGain.gain.setTargetAtTime(state.muted ? 0 : state.volume, now, 0.015);
      }
    },

    getPeakLevel() {
      if (!analyser) return 0;
      const data = new Uint8Array(analyser.frequencyBinCount);
      analyser.getByteTimeDomainData(data);
      let peak = 0;
      for (let i = 0; i < data.length; i++) {
        const v = Math.abs(data[i] - 128) / 128;
        if (v > peak) peak = v;
      }
      return Math.min(1, peak * 1.45);
    },

    getTimeDomainData(target) {
      if (!analyser) return false;
      analyser.getByteTimeDomainData(target);
      let maxDev = 0;
      for (let i = 0; i < target.length; i++) {
        const dev = Math.abs(target[i] - 128);
        if (dev > maxDev) maxDev = dev;
      }
      return maxDev > 1;
    },

    dispose() {
      if (activeChordStop) {
        activeChordStop();
        activeChordStop = null;
      }
      try {
        vibratoLfo?.stop();
        vibratoLfo?.disconnect();
        vibratoGain?.disconnect();
        masterBus?.disconnect();
        busShaper?.disconnect();
        busFilter?.disconnect();
        compressor?.disconnect();
        dryGain?.disconnect();
        wetGain?.disconnect();
        convolver?.disconnect();
        reverbTone?.disconnect();
        masterGain?.disconnect();
        analyser?.disconnect();
      } catch {
        // Ignore teardown races
      }
      vibratoLfo = null;
      vibratoGain = null;
      masterBus = null;
    },
  };
}
