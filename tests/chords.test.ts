import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildDiatonicChord,
  CHORD_VOICINGS,
  clamp,
  joystickToVoicingIndex,
  matchMidiChordToControls,
  midiNoteToFreq,
  ROOT_KEYS,
} from "../lib/chords.ts";

describe("ROOT_KEYS", () => {
  it("supports all 12 chromatic keys including sharps", () => {
    assert.equal(ROOT_KEYS.length, 12);
    assert.ok(ROOT_KEYS.includes("C#"));
    assert.ok(ROOT_KEYS.includes("D#"));
    assert.ok(ROOT_KEYS.includes("F#"));
    assert.ok(ROOT_KEYS.includes("G#"));
    assert.ok(ROOT_KEYS.includes("A#"));
  });
});

describe("clamp", () => {
  it("clamps values inside bounds", () => {
    assert.equal(clamp(5, 0, 10), 5);
    assert.equal(clamp(-3, 0, 10), 0);
    assert.equal(clamp(42, 0, 10), 10);
  });
});

describe("midiNoteToFreq", () => {
  it("computes standard equal-temperament frequencies", () => {
    assert.equal(midiNoteToFreq(69), 440);
    assert.equal(midiNoteToFreq(57), 220);
    assert.equal(midiNoteToFreq(81), 880);
    assert.ok(Math.abs(midiNoteToFreq(60) - 261.6256) < 0.001);
  });
});

describe("buildDiatonicChord", () => {
  it("builds all 7 diatonic triads in C major", () => {
    const expected = [
      { roman: "I", short: "C", midis: [48, 60, 64, 67] },
      { roman: "ii", short: "Dm", midis: [50, 62, 65, 69] },
      { roman: "iii", short: "Em", midis: [52, 64, 67, 71] },
      { roman: "IV", short: "F", midis: [53, 65, 69, 72] },
      { roman: "V", short: "G", midis: [55, 67, 71, 74] },
      { roman: "vi", short: "Am", midis: [57, 69, 72, 76] },
      { roman: "vii°", short: "Bdim", midis: [59, 71, 74, 77] },
    ];

    expected.forEach((exp, idx) => {
      const chord = buildDiatonicChord("C", "MAJ", idx, 0, "tri");
      assert.equal(chord.degreeIdx, idx);
      assert.equal(chord.roman, exp.roman);
      assert.equal(chord.shortLabel, exp.short);
      assert.deepEqual(chord.midis, exp.midis);
    });
  });

  it("builds all 7 diatonic triads in A minor", () => {
    const romans = Array.from({ length: 7 }, (_, i) => buildDiatonicChord("A", "MIN", i).roman);
    assert.deepEqual(romans, ["i", "ii°", "III", "iv", "v", "VI", "VII"]);

    const tonic = buildDiatonicChord("A", "MIN", 0, 0, "tri");
    assert.equal(tonic.shortLabel, "Am");
    assert.deepEqual(tonic.midis, [57, 69, 72, 76]);
  });

  it("builds all 8 chord voicings on C major I and V", () => {
    assert.equal(CHORD_VOICINGS.length, 8);

    assert.deepEqual(buildDiatonicChord("C", "MAJ", 0, 0, "7th").midis, [48, 60, 64, 67, 71]);
    assert.equal(buildDiatonicChord("C", "MAJ", 0, 0, "7th").shortLabel, "CΔ7");
    assert.equal(buildDiatonicChord("C", "MAJ", 4, 0, "7th").shortLabel, "G7");
    assert.equal(buildDiatonicChord("C", "MAJ", 1, 0, "7th").shortLabel, "Dm7");
    assert.equal(buildDiatonicChord("C", "MAJ", 6, 0, "7th").shortLabel, "Bø7");

    assert.deepEqual(buildDiatonicChord("C", "MAJ", 0, 0, "sus4").midis, [48, 60, 65, 67]);
    assert.deepEqual(buildDiatonicChord("C", "MAJ", 0, 0, "sus2").midis, [48, 60, 62, 67]);
    assert.deepEqual(buildDiatonicChord("C", "MAJ", 0, 0, "add9").midis, [48, 60, 64, 67, 74]);
    assert.deepEqual(buildDiatonicChord("C", "MAJ", 0, 0, "6th").midis, [48, 60, 64, 67, 69]);
    assert.deepEqual(buildDiatonicChord("C", "MAJ", 0, 0, "9th").midis, [48, 60, 64, 67, 71, 74]);
    assert.deepEqual(buildDiatonicChord("C", "MAJ", 0, 0, "dim").midis, [48, 60, 63, 66, 69]);
  });

  it("shifts MIDI notes cleanly across octave offsets", () => {
    const low = buildDiatonicChord("C", "MAJ", 0, -1, "tri");
    const mid = buildDiatonicChord("C", "MAJ", 0, 0, "tri");
    const high = buildDiatonicChord("C", "MAJ", 0, 1, "tri");

    assert.deepEqual(
      low.midis.map((n) => n + 12),
      mid.midis
    );
    assert.deepEqual(
      high.midis.map((n) => n - 12),
      mid.midis
    );
  });

  it("falls back to C when given an unknown root name", () => {
    const chord = buildDiatonicChord("Z", "MAJ", 0, 0, "tri");
    assert.equal(chord.shortLabel, "C");
  });
});

describe("joystickToVoicingIndex", () => {
  it("maps every coordinate in the 3x3 grid to the expected voicing index", () => {
    assert.equal(joystickToVoicingIndex(0, 0), 0); // TRI
    assert.equal(joystickToVoicingIndex(0, -1), 1); // 7TH
    assert.equal(joystickToVoicingIndex(1, 0), 2); // SUS4
    assert.equal(joystickToVoicingIndex(-1, 0), 3); // SUS2
    assert.equal(joystickToVoicingIndex(0, 1), 4); // ADD9
    assert.equal(joystickToVoicingIndex(1, -1), 5); // 6TH
    assert.equal(joystickToVoicingIndex(1, 1), 6); // 9TH
    assert.equal(joystickToVoicingIndex(-1, 1), 7); // DIM
    assert.equal(joystickToVoicingIndex(-1, -1), 0); // fallback TRI
  });
});

describe("matchMidiChordToControls", () => {
  it("matches diatonic chords to the correct pad, joystick, and octave angle", () => {
    const match = matchMidiChordToControls({ midis: [48, 60, 64, 67], label: "C" }, "C", "MAJ");
    assert.equal(match.padIdx, 0);
    assert.deepEqual(match.joy, { x: 0, y: 0 });
    assert.equal(match.borrowed, false);
    assert.equal(match.octAngle, -135);

    const fifth = matchMidiChordToControls({ midis: [55, 67, 71, 74], label: "G7" }, "C", "MAJ");
    assert.equal(fifth.padIdx, 4);
    assert.deepEqual(fifth.joy, { x: 0, y: -1 });
    assert.equal(fifth.octAngle, 135);
  });

  it("maps voicing labels to the expected joystick directions", () => {
    assert.deepEqual(
      matchMidiChordToControls({ midis: [52, 64], label: "Emadd9" }, "C", "MAJ").joy,
      { x: 0, y: 1 }
    );
    assert.deepEqual(
      matchMidiChordToControls({ midis: [52, 64], label: "Em9" }, "C", "MAJ").joy,
      { x: 1, y: 1 }
    );
    assert.deepEqual(
      matchMidiChordToControls({ midis: [52, 64], label: "C6" }, "C", "MAJ").joy,
      { x: 1, y: -1 }
    );
    assert.deepEqual(
      matchMidiChordToControls({ midis: [52, 64], label: "Dsus4" }, "C", "MAJ").joy,
      { x: 1, y: 0 }
    );
    assert.deepEqual(
      matchMidiChordToControls({ midis: [52, 64], label: "Gsus2" }, "C", "MAJ").joy,
      { x: -1, y: 0 }
    );
    assert.deepEqual(
      matchMidiChordToControls({ midis: [52, 64], label: "Bdim7" }, "C", "MAJ").joy,
      { x: -1, y: 1 }
    );
  });

  it("flags borrowed chords whose triad quality differs from the diatonic scale", () => {
    // G# major on E major's diatonic iii (G#m)
    const borrowed = matchMidiChordToControls({ midis: [56, 60, 63], label: "G#" }, "E", "MAJ");
    assert.equal(borrowed.padIdx, 2);
    assert.equal(borrowed.borrowed, true);
    assert.deepEqual(borrowed.joy, { x: 1, y: 0 });
  });
});
