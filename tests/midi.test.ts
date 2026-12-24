import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { detectChordName, detectMidiKey, parseMidi, readVLQ } from "../lib/midi.ts";
import { PRESET_SONGS } from "../lib/presets.ts";

function u32be(n: number): number[] {
  return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
}

function u16be(n: number): number[] {
  return [(n >>> 8) & 0xff, n & 0xff];
}

function ascii(s: string): number[] {
  return Array.from(s, (ch) => ch.charCodeAt(0));
}

function buildMidiBuffer(
  tracks: number[][],
  { format = 0, ticksPerBeat = 480 }: { format?: number; ticksPerBeat?: number } = {}
): ArrayBuffer {
  const bytes: number[] = [
    ...ascii("MThd"),
    ...u32be(6),
    ...u16be(format),
    ...u16be(tracks.length),
    ...u16be(ticksPerBeat),
  ];
  for (const track of tracks) {
    bytes.push(...ascii("MTrk"), ...u32be(track.length), ...track);
  }
  return new Uint8Array(bytes).buffer;
}

describe("readVLQ", () => {
  it("decodes single-byte and multi-byte MIDI variable-length quantities", () => {
    const view = new DataView(new Uint8Array([0x00, 0x7f, 0x81, 0x00, 0x83, 0x60]).buffer);

    assert.deepEqual(readVLQ(view, 0, view.byteLength), { value: 0, offset: 1 });
    assert.deepEqual(readVLQ(view, 1, view.byteLength), { value: 127, offset: 2 });
    assert.deepEqual(readVLQ(view, 2, view.byteLength), { value: 128, offset: 4 });
    assert.deepEqual(readVLQ(view, 4, view.byteLength), { value: 480, offset: 6 });
  });
});

describe("detectChordName", () => {
  it("identifies common chord symbols accurately", () => {
    assert.equal(detectChordName([]), "—");
    assert.equal(detectChordName([60]), "C");
    assert.equal(detectChordName([60, 67]), "C5");
    assert.equal(detectChordName([60, 64, 67]), "C");
    assert.equal(detectChordName([60, 63, 67]), "Cm");
    assert.equal(detectChordName([60, 63, 66]), "Cdim");
    assert.equal(detectChordName([60, 64, 68]), "Caug");
    assert.equal(detectChordName([62, 64, 69]), "Dsus2");
    assert.equal(detectChordName([62, 67, 69]), "Dsus4");
    assert.equal(detectChordName([60, 64, 67, 71]), "Cmaj7");
    assert.equal(detectChordName([67, 71, 74, 77]), "G7");
    assert.equal(detectChordName([57, 60, 64, 67]), "Am7");
    assert.equal(detectChordName([59, 62, 65, 69]), "Bm7b5");
    assert.equal(detectChordName([60, 63, 66, 69]), "Cdim7");
    assert.equal(detectChordName([60, 64, 67, 69]), "C6");
    assert.equal(detectChordName([60, 63, 67, 69]), "Cm6");
    assert.equal(detectChordName([60, 64, 67, 74]), "Cadd9");
    assert.equal(detectChordName([60, 63, 67, 74]), "Cmadd9");
    assert.equal(detectChordName([60, 64, 67, 70, 74]), "C9");
    assert.equal(detectChordName([60, 63, 67, 70, 74]), "Cm9");
    assert.equal(detectChordName([60, 64, 67, 71, 74]), "Cmaj9");
  });

  it("handles octave doublings via triad fallback", () => {
    assert.equal(detectChordName([48, 60, 64, 67, 72]), "C");
    assert.equal(detectChordName([45, 57, 60, 64, 69]), "Am");
  });
});

describe("detectMidiKey", () => {
  it("defaults to C MAJ for empty steps", () => {
    assert.deepEqual(detectMidiKey([]), { key: "C", scale: "MAJ" });
  });

  it("detects sharp and flat keys across full progressions", () => {
    // F#m - D - A - E progression
    const fSharpMinor = [
      { timeSec: 0, durationSec: 1, midis: [42, 54, 57, 61], label: "F#m" },
      { timeSec: 1, durationSec: 1, midis: [50, 57, 62, 66], label: "D" },
      { timeSec: 2, durationSec: 1, midis: [45, 57, 61, 64], label: "A" },
      { timeSec: 3, durationSec: 1, midis: [52, 56, 59, 64], label: "E" },
    ];
    assert.deepEqual(detectMidiKey(fSharpMinor), { key: "F#", scale: "MIN" });

    // Eb (D#) major: starts on IV (G# / Ab) so first-note guessing would fail
    const eFlatMajor = [
      { timeSec: 0, durationSec: 1, midis: [44, 56, 60, 63], label: "G#" },
      { timeSec: 1, durationSec: 1, midis: [46, 58, 62, 65], label: "A#" },
      { timeSec: 2, durationSec: 1, midis: [48, 60, 63, 67], label: "Cm" },
      { timeSec: 3, durationSec: 2, midis: [39, 51, 55, 58], label: "D#" },
    ];
    assert.deepEqual(detectMidiKey(eFlatMajor), { key: "D#", scale: "MAJ" });
  });

  it("detects C major when starting on the IV chord (F)", () => {
    const steps = [
      { timeSec: 0, durationSec: 1, midis: [41, 53, 57, 60], label: "F" },
      { timeSec: 1, durationSec: 1, midis: [43, 55, 59, 62], label: "G" },
      { timeSec: 2, durationSec: 1, midis: [45, 57, 60, 64], label: "Am" },
      { timeSec: 3, durationSec: 2, midis: [48, 60, 64, 67], label: "C" },
    ];
    assert.deepEqual(detectMidiKey(steps), { key: "C", scale: "MAJ" });
  });
});

describe("parseMidi", () => {
  it("parses a single-track chord progression with tempo, VLQ, and running status", () => {
    const track = [
      // Set tempo = 120 BPM (500,000 us/beat = 0x07A120)
      0x00, 0xff, 0x51, 0x03, 0x07, 0xa1, 0x20,
      // C major chord at tick 0 using running status for second and third notes
      0x00, 0x90, 60, 100,
      0x00, 64, 100,
      0x00, 67, 100,
      // Release C major at tick 480 (0.5s) using Note-On velocity 0
      0x83, 0x60, 0x90, 60, 0,
      0x00, 64, 0,
      0x00, 67, 0,
      // Am chord at tick 480 (0.5s)
      0x00, 0x90, 57, 100,
      0x00, 60, 100,
      0x00, 64, 100,
      // Release Am at tick 960 (1.0s) using explicit Note-Off
      0x83, 0x60, 0x80, 57, 0,
      0x00, 60, 0,
      0x00, 64, 0,
      // End of track
      0x00, 0xff, 0x2f, 0x00,
    ];

    const parsed = parseMidi(buildMidiBuffer([track], { format: 0, ticksPerBeat: 480 }));

    assert.equal(parsed.format, 0);
    assert.equal(parsed.ticksPerBeat, 480);
    assert.equal(parsed.bpm, 120);
    assert.equal(parsed.steps.length, 2);

    assert.deepEqual(parsed.steps[0].midis, [60, 64, 67]);
    assert.equal(parsed.steps[0].label, "C");
    assert.ok(Math.abs(parsed.steps[0].timeSec - 0) < 0.001);
    assert.ok(Math.abs(parsed.steps[0].durationSec - 0.5) < 0.001);

    assert.deepEqual(parsed.steps[1].midis, [57, 60, 64]);
    assert.equal(parsed.steps[1].label, "Am");
    assert.ok(Math.abs(parsed.steps[1].timeSec - 0.5) < 0.001);
    assert.ok(Math.abs(parsed.steps[1].durationSec - 0.5) < 0.001);
    assert.ok(Math.abs(parsed.loopDurationSec - 1.0) < 0.001);
  });

  it("handles mid-song tempo changes accurately", () => {
    const track = [
      // Beat 0: 120 BPM (500,000 us/beat) -> 480 ticks = 0.5s
      0x00, 0xff, 0x51, 0x03, 0x07, 0xa1, 0x20,
      0x00, 0x90, 60, 90,
      0x83, 0x60, 0x80, 60, 0,
      // Beat 1: 60 BPM (1,000,000 us/beat = 0x0F4240) -> 480 ticks = 1.0s
      0x00, 0xff, 0x51, 0x03, 0x0f, 0x42, 0x40,
      0x00, 0x90, 67, 90,
      0x83, 0x60, 0x80, 67, 0,
      0x00, 0xff, 0x2f, 0x00,
    ];

    const parsed = parseMidi(buildMidiBuffer([track], { ticksPerBeat: 480 }));
    assert.equal(parsed.steps.length, 2);
    assert.ok(Math.abs(parsed.steps[0].durationSec - 0.5) < 0.001);
    assert.ok(Math.abs(parsed.steps[1].timeSec - 0.5) < 0.001);
    assert.ok(Math.abs(parsed.steps[1].durationSec - 1.0) < 0.001);
  });

  it("clusters slightly strummed notes within 25ms into one chord across Format 1 tracks", () => {
    // At 120 BPM and 480 tpq, 10 ticks ≈ 10.4ms (< 25ms threshold)
    const tempoTrack = [
      0x00, 0xff, 0x51, 0x03, 0x07, 0xa1, 0x20,
      0x00, 0xff, 0x2f, 0x00,
    ];
    const bassTrack = [
      0x00, 0x90, 48, 100,
      0x83, 0x60, 0x80, 48, 0,
      0x00, 0xff, 0x2f, 0x00,
    ];
    const upperTrack = [
      10, 0x90, 64, 100,
      10, 0x90, 67, 100,
      0x83, 0x4c, 0x80, 64, 0,
      0x00, 0x80, 67, 0,
      0x00, 0xff, 0x2f, 0x00,
    ];

    const parsed = parseMidi(buildMidiBuffer([tempoTrack, bassTrack, upperTrack], { format: 1 }));
    assert.equal(parsed.format, 1);
    assert.equal(parsed.steps.length, 1);
    assert.deepEqual(parsed.steps[0].midis, [48, 64, 67]);
    assert.equal(parsed.steps[0].label, "C");
  });

  it("rejects invalid headers and SMPTE time divisions", () => {
    assert.throws(() => parseMidi(new Uint8Array(ascii("NOTAMIDI123456")).buffer), /Invalid MIDI/);

    const smpteBytes = new Uint8Array([
      ...ascii("MThd"),
      ...u32be(6),
      ...u16be(0),
      ...u16be(1),
      ...u16be(0x8000 | 25),
    ]);
    assert.throws(() => parseMidi(smpteBytes.buffer), /SMPTE/);
  });

  it("parses every built-in preset .mid file in public/presets/", () => {
    for (const song of PRESET_SONGS) {
      const filePath = path.join(process.cwd(), "public", song.file.replace(/^\//, ""));
      const buf = readFileSync(filePath);
      const arrayBuf = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
      const parsed = parseMidi(arrayBuf);

      assert.ok(parsed.bpm > 0, `${song.id}: expected positive BPM`);
      assert.ok(parsed.steps.length > 0, `${song.id}: expected at least one chord step`);
      assert.ok(parsed.loopDurationSec > 0, `${song.id}: expected positive loop duration`);

      for (const step of parsed.steps) {
        assert.ok(step.midis.length > 0, `${song.id}: empty step`);
        assert.ok(step.label.length > 0, `${song.id}: missing chord label`);
        for (const midi of step.midis) {
          assert.ok(midi >= 0 && midi <= 127, `${song.id}: invalid MIDI note ${midi}`);
        }
      }
    }
  });
});
