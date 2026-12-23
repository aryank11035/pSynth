let audioContext = null;
let noiseBuffer = null;
let lastKnobClickTime = 0;

export function getAudioContext() {
  if (typeof window === "undefined") {
    return null;
  }

  if (!audioContext) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    audioContext = new AudioCtx();
  }

  return audioContext;
}

function getNoiseBuffer(ctx) {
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
 * Plays a crisp, slightly cheap/tacky 1980s plastic rotary-encoder click.
 * Pitch subtly rises with the normalized knob position (0..1).
 *
 * @param {number} [ratio=0.5]
 */
export function playKnobClick(ratio = 0.5) {
  const ctx = getAudioContext();
  if (!ctx) return;

  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }

  const now = ctx.currentTime;
  if (now - lastKnobClickTime < 0.028) return;
  lastKnobClickTime = now;

  const t = Math.max(0, Math.min(1, ratio));

  // 1. Short band-passed noise burst (plastic detent pawl snap)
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

  // 2. Hollow ABS plastic housing tick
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
export function playSwitchClick() {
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
 *
 * @param {boolean} isOn
 */
export function playToggleClick(isOn = true) {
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

/**
 * Generates a gentle tanh soft-clip curve to keep stacked chords warm and unclipped.
 */
function createSoftClipCurve(samples = 1024) {
  const curve = new Float32Array(samples);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    curve[i] = Math.tanh(x * 1.5);
  }
  return curve;
}

/**
 * Voice mode definitions exposed to the 7-segment selector and waveform display.
 */
export const VOICE_MODES = [
  { id: "soft", code: "01", short: "SOFT", name: "SOFT", color: "#fde68a", reverb: 0.42, cutoff: 1200 },
  { id: "bright", code: "02", short: "BRIT", name: "BRIGHT", color: "#38bdf8", reverb: 0.34, cutoff: 8200 },
  { id: "retro", code: "03", short: "RTR", name: "RETRO", color: "#bef264", reverb: 0.0, cutoff: 3800 },
  { id: "pure", code: "04", short: "PURE", name: "PURE", color: "#f4f4f5", reverb: 0.14, cutoff: 12000 },
  { id: "emotional", code: "05", short: "EMOT", name: "EMOTIONAL", color: "#f9a8d4", reverb: 0.56, cutoff: 2300 },
  { id: "angelic", code: "06", short: "ANGL", name: "ANGELIC", color: "#7dd3fc", reverb: 0.7, cutoff: 4500 },
];

const MODE_SYNTH_PROFILES = {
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

function createImpulseResponse(ctx, seconds = 2.6, decay = 2.4) {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * seconds);
  const impulse = ctx.createBuffer(2, length, sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const channel = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      // Soft fade-in removes harsh pre-attack snap for silky reverb tails
      const env = Math.pow(1 - i / length, decay) * Math.min(1, i / (sampleRate * 0.03));
      channel[i] = (Math.random() * 2 - 1) * env;
    }
  }
  return impulse;
}

/* =========================================================================
 * HiChord-Style Polyphonic Diatonic Chord Engine
 * ========================================================================= */

const CHROMATIC_NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

const DIATONIC_SCALES = {
  MAJ: [0, 2, 4, 5, 7, 9, 11],
  MIN: [0, 2, 3, 5, 7, 8, 10],
};

const ROMAN_MAJ = ["I", "ii", "iii", "IV", "V", "vi", "vii°"];
const ROMAN_MIN = ["i", "ii°", "III", "iv", "v", "VI", "VII"];

export const CHORD_VOICINGS = [
  { id: "tri", label: "TRI" },
  { id: "7th", label: "7TH" },
  { id: "sus4", label: "SUS4" },
  { id: "sus2", label: "SUS2" },
  { id: "add9", label: "ADD9" },
  { id: "6th", label: "6TH" },
  { id: "9th", label: "9TH" },
  { id: "dim", label: "DIM" },
];

const PAN_SPREAD_PATTERN = [0, -0.34, 0.34, -0.56, 0.56, -0.72, 0.72];

function midiNoteToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function clampFreq(hz) {
  return Math.max(120, Math.min(18000, hz));
}

/**
 * Builds a real diatonic HiChord chord (root bass + chord tones) for a scale degree (0..6).
 *
 * @param {string} rootName - "C" | "D" | "E" | "F" | "G" | "A" | "B"
 * @param {"MAJ" | "MIN"} scaleType
 * @param {number} degreeIdx - 0..6
 * @param {number} octaveOffset - -1 (LOW) | 0 (MID) | +1 (HIGH)
 * @param {"tri" | "7th" | "sus4" | "sus2" | "add9" | "6th" | "9th" | "dim"} voicing
 */
export function buildDiatonicChord(
  rootName = "C",
  scaleType = "MAJ",
  degreeIdx = 0,
  octaveOffset = 0,
  voicing = "tri"
) {
  const rootPc = Math.max(0, CHROMATIC_NOTES.indexOf(rootName));
  const scale = DIATONIC_SCALES[scaleType] || DIATONIC_SCALES.MAJ;
  const baseMidi = 60 + rootPc + octaveOffset * 12;

  const degreeMidi = (offset) => {
    const idx = degreeIdx + offset;
    const octShift = Math.floor(idx / 7);
    const wrapped = ((idx % 7) + 7) % 7;
    return baseMidi + octShift * 12 + scale[wrapped];
  };

  const root = degreeMidi(0);
  const second = degreeMidi(1);
  const third = degreeMidi(2);
  const fourth = degreeMidi(3);
  const fifth = degreeMidi(4);
  const sixth = degreeMidi(5);
  const seventh = degreeMidi(6);
  const ninth = degreeMidi(8);

  const thirdInt = third - root;
  const fifthInt = fifth - root;
  const seventhInt = seventh - root;

  const noteName = CHROMATIC_NOTES[((root % 12) + 12) % 12];
  let quality = "";
  if (thirdInt === 4 && fifthInt === 7) quality = "";
  else if (thirdInt === 3 && fifthInt === 7) quality = "m";
  else if (thirdInt === 3 && fifthInt === 6) quality = "dim";

  const bassMidi = root - 12;
  let midis = [bassMidi, root, third, fifth];
  let shortLabel = `${noteName}${quality}`;
  let fullName = `${noteName}${quality === "" ? "maj" : quality === "m" ? "min" : "dim"}`;

  if (voicing === "7th") {
    midis = [bassMidi, root, third, fifth, seventh];
    if (quality === "") {
      if (seventhInt === 11) {
        shortLabel = `${noteName}Δ7`;
        fullName = `${noteName}maj7`;
      } else {
        shortLabel = `${noteName}7`;
        fullName = `${noteName}7`;
      }
    } else if (quality === "m") {
      shortLabel = `${noteName}m7`;
      fullName = `${noteName}min7`;
    } else {
      shortLabel = `${noteName}ø7`;
      fullName = `${noteName}m7b5`;
    }
  } else if (voicing === "sus4") {
    midis = [bassMidi, root, fourth, fifth];
    shortLabel = `${noteName}sus4`;
    fullName = `${noteName}sus4`;
  } else if (voicing === "sus2") {
    midis = [bassMidi, root, second, fifth];
    shortLabel = `${noteName}sus2`;
    fullName = `${noteName}sus2`;
  } else if (voicing === "add9") {
    midis = [bassMidi, root, third, fifth, ninth];
    shortLabel = `${noteName}${quality}add9`;
    fullName = `${noteName}${quality === "m" ? "m" : ""}add9`;
  } else if (voicing === "6th") {
    midis = [bassMidi, root, third, fifth, sixth];
    shortLabel = `${noteName}${quality}6`;
    fullName = `${noteName}${quality === "m" ? "m" : ""}6`;
  } else if (voicing === "9th") {
    midis = [bassMidi, root, third, fifth, seventh, ninth];
    shortLabel = `${noteName}${quality}9`;
    fullName = `${noteName}${quality === "m" ? "m" : ""}9`;
  } else if (voicing === "dim") {
    midis = [bassMidi, root, root + 3, root + 6, root + 9];
    shortLabel = `${noteName}dim7`;
    fullName = `${noteName}dim7`;
  }

  return {
    degreeIdx,
    roman: (scaleType === "MIN" ? ROMAN_MIN : ROMAN_MAJ)[degreeIdx],
    shortLabel,
    fullName,
    midis,
  };
}

function buildVoicedChord(rootMidi, isMinor, voicing = "tri") {
  const bassMidi = rootMidi - 12;
  const third = rootMidi + (isMinor ? 3 : 4);
  const fifth = rootMidi + 7;
  const seventh = rootMidi + (isMinor ? 10 : 11);
  const noteName = CHROMATIC_NOTES[((rootMidi % 12) + 12) % 12];
  const quality = isMinor ? "m" : "";

  if (voicing === "7th") {
    return {
      midis: [bassMidi, rootMidi, third, fifth, seventh],
      label: isMinor ? `${noteName}m7` : `${noteName}Δ7`,
    };
  }
  if (voicing === "sus4") {
    return {
      midis: [bassMidi, rootMidi, rootMidi + 5, fifth],
      label: `${noteName}sus4`,
    };
  }
  if (voicing === "sus2") {
    return {
      midis: [bassMidi, rootMidi, rootMidi + 2, fifth],
      label: `${noteName}sus2`,
    };
  }
  if (voicing === "add9") {
    return {
      midis: [bassMidi, rootMidi, third, fifth, rootMidi + 14],
      label: `${noteName}${quality}add9`,
    };
  }
  if (voicing === "6th") {
    return {
      midis: [bassMidi, rootMidi, third, fifth, rootMidi + 9],
      label: `${noteName}${quality}6`,
    };
  }
  if (voicing === "9th") {
    return {
      midis: [bassMidi, rootMidi, third, fifth, seventh, rootMidi + 14],
      label: `${noteName}${quality}9`,
    };
  }
  if (voicing === "dim") {
    return {
      midis: [bassMidi, rootMidi, rootMidi + 3, rootMidi + 6, rootMidi + 9],
      label: `${noteName}dim7`,
    };
  }
  return {
    midis: [bassMidi, rootMidi, third, fifth],
    label: `${noteName}${quality}`,
  };
}

/**
 * Builds 8 expansion strike pads for the modular Extension Board:
 * - First 4 pads: borrowed / non-diatonic chords used in famous songs
 * - Next 3 pads: I, IV, and V shifted up +1 octave for chorus lifts
 * - Last pad: deep root-only sub bass + octave power pad
 */
export function buildExtensionChords(
  rootName = "C",
  scaleType = "MAJ",
  octaveOffset = 0,
  voicing = "tri"
) {
  const rootPc = Math.max(0, CHROMATIC_NOTES.indexOf(rootName));
  const baseMidi = 60 + rootPc + octaveOffset * 12;

  const borrowedSpecs =
    scaleType === "MIN"
      ? [
          { tag: "V", semi: 7, minor: false },
          { tag: "IV", semi: 5, minor: false },
          { tag: "ii", semi: 2, minor: true },
          { tag: "bII", semi: 1, minor: false },
        ]
      : [
          { tag: "III", semi: 4, minor: false },
          { tag: "iv", semi: 5, minor: true },
          { tag: "bVI", semi: 8, minor: false },
          { tag: "bVII", semi: 10, minor: false },
        ];

  const borrowedPads = borrowedSpecs.map((spec, idx) => {
    const built = buildVoicedChord(baseMidi + spec.semi, spec.minor, voicing);
    return {
      extIdx: idx,
      tag: spec.tag,
      label: built.label,
      midis: built.midis,
      kind: "borrowed",
    };
  });

  const liftI = buildDiatonicChord(rootName, scaleType, 0, octaveOffset + 1, voicing);
  const liftIV = buildDiatonicChord(rootName, scaleType, 3, octaveOffset + 1, voicing);
  const liftV = buildDiatonicChord(rootName, scaleType, 4, octaveOffset + 1, voicing);
  const rootLabel = CHROMATIC_NOTES[((baseMidi % 12) + 12) % 12];

  const liftPads = [
    { extIdx: 4, tag: "I↑", label: liftI.shortLabel, midis: liftI.midis, kind: "lift" },
    { extIdx: 5, tag: "IV↑", label: liftIV.shortLabel, midis: liftIV.midis, kind: "lift" },
    { extIdx: 6, tag: "V↑", label: liftV.shortLabel, midis: liftV.midis, kind: "lift" },
    {
      extIdx: 7,
      tag: "BASS",
      label: `${rootLabel}·SUB`,
      midis: [Math.max(24, baseMidi - 24), Math.max(36, baseMidi - 12), baseMidi],
      kind: "bass",
    },
  ];

  return [...borrowedPads, ...liftPads];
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
export function createChordEngine(initial = {}) {
  let state = {
    mode: "angelic",
    volume: 0.55,
    muted: false,
    ...initial,
  };

  let masterBus = null;
  let busShaper = null;
  let busFilter = null;
  let compressor = null;
  let dryGain = null;
  let wetGain = null;
  let convolver = null;
  let reverbTone = null;
  let vibratoLfo = null;
  let vibratoGain = null;
  let masterGain = null;
  let analyser = null;

  let activeChordStop = null;
  let activeMidis = [];
  let holdOn = false;

  const getModeDef = () => VOICE_MODES.find((m) => m.id === state.mode) || VOICE_MODES[0];
  const getModeProfile = () => MODE_SYNTH_PROFILES[state.mode] || MODE_SYNTH_PROFILES.angelic;

  const ensureBus = async () => {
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

    // Gentle high-end safety filter; expressive sweeps run per-chord so crossfades stay clean
    busFilter.type = "lowpass";
    busFilter.frequency.setValueAtTime(14000, now);
    busFilter.Q.setValueAtTime(0.7, now);

    // Gentle studio glue compressor so stacked chords stay warm & punchy
    compressor.threshold.setValueAtTime(-16, now);
    compressor.knee.setValueAtTime(18, now);
    compressor.ratio.setValueAtTime(3.2, now);
    compressor.attack.setValueAtTime(0.01, now);
    compressor.release.setValueAtTime(0.18, now);

    convolver.buffer = createImpulseResponse(ctx, 2.8, 2.4);
    reverbTone.type = "lowpass";
    reverbTone.frequency.setValueAtTime(4400, now);

    // Shared musical vibrato LFO feeding per-chord detune gain nodes (cents)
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

  const applyModeBus = (now) => {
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

  const spawnChordVoices = (ctx, midis) => {
    const now = ctx.currentTime;
    const def = getModeDef();
    const profile = getModeProfile();
    const baseCutoff = def.cutoff || 3600;

    // Per-chord filter envelope + amp group so crossfading chords stay independent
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

    // Per-chord vibrato tap so detaching on release is O(1) and leak-free
    const chordVibGain = ctx.createGain();
    chordVibGain.gain.setValueAtTime(1.0, now);
    vibratoGain?.connect(chordVibGain);

    chordFilter.connect(chordGroup);
    chordGroup.connect(masterBus);

    const oscs = [];
    const subNodes = [];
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

      let noteOut = noteGain;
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

      const addOsc = (type, f, detuneCents, gainScale, vibratoScale = 1) => {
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
        g.connect(noteOut);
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
