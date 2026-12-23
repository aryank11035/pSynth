import type { ScaleType, VoiceModeId } from "./chords";

export interface PresetSong {
  id: string;
  title: string;
  file: string;
  bpm: number;
  key: string;
  scale: ScaleType;
  modeId: VoiceModeId;
  octaveIndex: number;
  summary: string;
}

/**
 * Preset song catalog.
 * Drop any Standard MIDI File (.mid) into /public/presets/ and add an entry here.
 *
 * Preset 01–06 are original 8-bar compositions tailored to each pSynth sound mode.
 */
export const PRESET_SONGS: PresetSong[] = [
  {
    id: "preset-01-soft",
    title: "Preset 01 — Soft",
    file: "/presets/preset-01-soft.mid",
    bpm: 78,
    key: "C",
    scale: "MAJ",
    modeId: "soft",
    octaveIndex: 1,
    summary: "Cmaj7 · Am7 · Fmaj7 · G6 · Dm7 · Em7 · Fmaj7 · Gsus4",
  },
  {
    id: "preset-02-bright",
    title: "Preset 02 — Bright",
    file: "/presets/preset-02-bright.mid",
    bpm: 116,
    key: "D",
    scale: "MIN",
    modeId: "bright",
    octaveIndex: 1,
    summary: "Dm · Bb · F · C · Dm7 · Bbadd9 · F · Csus4",
  },
  {
    id: "preset-03-retro",
    title: "Preset 03 — Retro",
    file: "/presets/preset-03-retro.mid",
    bpm: 124,
    key: "A",
    scale: "MIN",
    modeId: "retro",
    octaveIndex: 1,
    summary: "Am · G · F · E · Am · C · Dm · E7",
  },
  {
    id: "preset-04-pure",
    title: "Preset 04 — Pure",
    file: "/presets/preset-04-pure.mid",
    bpm: 84,
    key: "G",
    scale: "MAJ",
    modeId: "pure",
    octaveIndex: 1,
    summary: "Gsus2 · G · Em7 · Cmaj7 · Am7 · Dsus4 · D · Gmaj7",
  },
  {
    id: "preset-05-emotional",
    title: "Preset 05 — Emotional",
    file: "/presets/preset-05-emotional.mid",
    bpm: 74,
    key: "E",
    scale: "MIN",
    modeId: "emotional",
    octaveIndex: 1,
    summary: "Em · Cmaj7 · G · Dsus4 · Em7 · C · Am9 · B7",
  },
  {
    id: "preset-06-angelic",
    title: "Preset 06 — Angelic",
    file: "/presets/preset-06-angelic.mid",
    bpm: 72,
    key: "F",
    scale: "MAJ",
    modeId: "angelic",
    octaveIndex: 1,
    summary: "Fmaj7 · Dm7 · Am7 · Cmaj7 · Bbmaj7 · Gm7 · Csus4 · C",
  },
  {
    id: "creep",
    title: "Creep — Radiohead",
    file: "/presets/creep.mid",
    bpm: 92,
    key: "G",
    scale: "MAJ",
    modeId: "emotional",
    octaveIndex: 1,
    summary: "G · B · C · Cm chord loop",
  },
  {
    id: "where-is-my-mind",
    title: "Where Is My Mind? — Pixies",
    file: "/presets/where-is-my-mind.mid",
    bpm: 81,
    key: "E",
    scale: "MAJ",
    modeId: "emotional",
    octaveIndex: 1,
    summary: "E · C#m · G# · A chord loop",
  },
  {
    id: "blinding-lights",
    title: "Blinding Lights — The Weeknd",
    file: "/presets/blinding-lights.mid",
    bpm: 86,
    key: "F",
    scale: "MIN",
    modeId: "bright",
    octaveIndex: 1,
    summary: "Fm · Cm · Eb · Bb chord loop",
  },
  {
    id: "running-up-that-hill",
    title: "Running Up That Hill — Kate Bush",
    file: "/presets/running-up-that-hill.mid",
    bpm: 108,
    key: "C",
    scale: "MIN",
    modeId: "angelic",
    octaveIndex: 1,
    summary: "Cm · Ab · Bb · Cm chord loop",
  },
  {
    id: "dreams",
    title: "Dreams — Fleetwood Mac",
    file: "/presets/dreams.mid",
    bpm: 120,
    key: "C",
    scale: "MAJ",
    modeId: "angelic",
    octaveIndex: 1,
    summary: "Fmaj7 · G6 dreamy loop",
  },
  {
    id: "let-it-be",
    title: "Let It Be — The Beatles",
    file: "/presets/let-it-be.mid",
    bpm: 76,
    key: "C",
    scale: "MAJ",
    modeId: "soft",
    octaveIndex: 1,
    summary: "C · G · Am · F chord loop",
  },
  {
    id: "take-on-me",
    title: "Take On Me — a-ha",
    file: "/presets/take-on-me.mid",
    bpm: 84,
    key: "A",
    scale: "MAJ",
    modeId: "retro",
    octaveIndex: 1,
    summary: "A · E · F#m · D retro loop",
  },
  {
    id: "gymnopedie-1",
    title: "Gymnopédie No. 1 — Erik Satie",
    file: "/presets/gymnopedie-1.mid",
    bpm: 72,
    key: "G",
    scale: "MAJ",
    modeId: "pure",
    octaveIndex: 1,
    summary: "Gmaj7 · Dmaj7 waltz loop",
  },
];
