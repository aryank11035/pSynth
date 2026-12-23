export type ScaleType = "MAJ" | "MIN";
export type VoicingId = "tri" | "7th" | "sus4" | "sus2" | "add9" | "6th" | "9th" | "dim";
export type VoiceModeId = "soft" | "bright" | "retro" | "pure" | "emotional" | "angelic";

export interface VoiceMode {
  id: VoiceModeId;
  code: string;
  short: string;
  name: string;
  color: string;
  reverb: number;
  cutoff: number;
}

export interface ChordVoicing {
  id: VoicingId;
  label: string;
}

export interface BuiltChord {
  degreeIdx: number;
  roman: string;
  shortLabel: string;
  fullName: string;
  midis: number[];
}

export interface JoyPos {
  x: number;
  y: number;
}

export interface ControlMatch {
  padIdx: number;
  joy: JoyPos;
  borrowed: boolean;
  octAngle: number;
}

export const CHROMATIC_NOTES = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
] as const;

export const ROOT_KEYS = ["C", "D", "E", "F", "G", "A", "B"] as const;

export const OCTAVE_LEVELS: readonly { label: "LOW" | "MID" | "HIGH"; offset: number }[] = [
  { label: "LOW", offset: -1 },
  { label: "MID", offset: 0 },
  { label: "HIGH", offset: 1 },
];

export const DIATONIC_SCALES: Record<ScaleType, readonly number[]> = {
  MAJ: [0, 2, 4, 5, 7, 9, 11],
  MIN: [0, 2, 3, 5, 7, 8, 10],
};

const ROMAN_MAJ = ["I", "ii", "iii", "IV", "V", "vi", "vii°"] as const;
const ROMAN_MIN = ["i", "ii°", "III", "iv", "v", "VI", "VII"] as const;

export const CHORD_VOICINGS: readonly ChordVoicing[] = [
  { id: "tri", label: "TRI" },
  { id: "7th", label: "7TH" },
  { id: "sus4", label: "SUS4" },
  { id: "sus2", label: "SUS2" },
  { id: "add9", label: "ADD9" },
  { id: "6th", label: "6TH" },
  { id: "9th", label: "9TH" },
  { id: "dim", label: "DIM" },
];

export function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

export function midiNoteToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Maps a 3x3 joystick coordinate grid to one of the 8 chord voicing indices.
 * Center (0, 0) = TRI; (-1, -1) falls back cleanly to TRI.
 */
export function joystickToVoicingIndex(x: number, y: number): number {
  if (x === 0 && y === 0) return 0; // TRI
  if (x === 0 && y === -1) return 1; // 7TH  (↑)
  if (x === 1 && y === 0) return 2; // SUS4 (→)
  if (x === -1 && y === 0) return 3; // SUS2 (←)
  if (x === 0 && y === 1) return 4; // ADD9 (↓)
  if (x === 1 && y === -1) return 5; // 6TH  (↗)
  if (x === 1 && y === 1) return 6; // 9TH  (↘)
  if (x === -1 && y === 1) return 7; // DIM  (↙)
  return 0;
}

/**
 * Builds a real diatonic HiChord chord (root bass + chord tones) for a scale degree (0..6).
 */
export function buildDiatonicChord(
  rootName = "C",
  scaleType: ScaleType = "MAJ",
  degreeIdx = 0,
  octaveOffset = 0,
  voicing: VoicingId = "tri"
): BuiltChord {
  const rootPc = Math.max(0, CHROMATIC_NOTES.indexOf(rootName as (typeof CHROMATIC_NOTES)[number]));
  const scale = DIATONIC_SCALES[scaleType] ?? DIATONIC_SCALES.MAJ;
  const baseMidi = 60 + rootPc + octaveOffset * 12;

  const degreeMidi = (offset: number): number => {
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

/**
 * Maps a parsed MIDI chord step to the closest strike pad (0..6),
 * joystick coordinate (x, y), borrowed-chord flag, and octave dial angle
 * so presets visibly play the hardware controls in real time.
 */
export function matchMidiChordToControls(
  step: { midis: number[]; label: string },
  rootName: string,
  scaleType: ScaleType
): ControlMatch {
  const bassMidi = step.midis[0] ?? 60;
  const bassPc = ((bassMidi % 12) + 12) % 12;
  const keyPc = Math.max(0, CHROMATIC_NOTES.indexOf(rootName as (typeof CHROMATIC_NOTES)[number]));
  const scale = DIATONIC_SCALES[scaleType];

  let padIdx = 0;
  let bestDist = 12;
  for (let i = 0; i < 7; i++) {
    const pc = (keyPc + scale[i]) % 12;
    const raw = Math.abs(pc - bassPc);
    const dist = Math.min(raw, 12 - raw);
    if (dist < bestDist) {
      bestDist = dist;
      padIdx = i;
    }
  }

  const lbl = step.label || "";
  let joy: JoyPos = { x: 0, y: 0 };
  let borrowed = false;
  if (lbl.includes("dim")) joy = { x: -1, y: 1 };
  else if (lbl.includes("add9")) joy = { x: 0, y: 1 };
  else if (lbl.includes("9")) joy = { x: 1, y: 1 };
  else if (lbl.includes("6")) joy = { x: 1, y: -1 };
  else if (lbl.includes("sus4")) joy = { x: 1, y: 0 };
  else if (lbl.includes("sus2")) joy = { x: -1, y: 0 };
  else if (lbl.includes("7")) joy = { x: 0, y: -1 };
  else {
    const isMinorChord = /m(?!aj)/.test(lbl);
    const expectedMinor =
      scaleType === "MAJ" ? [1, 2, 5].includes(padIdx) : [0, 3, 4].includes(padIdx);
    if (isMinorChord !== expectedMinor) {
      joy = { x: 1, y: 0 };
      borrowed = true;
    }
  }

  const octAngle = bassMidi <= 50 ? -135 : bassMidi >= 55 ? 135 : 0;
  return { padIdx, joy, borrowed, octAngle };
}
