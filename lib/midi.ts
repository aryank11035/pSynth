export interface MidiChordStep {
  timeSec: number;
  durationSec: number;
  midis: number[];
  label: string;
}

export interface ParsedMidiData {
  format: number;
  ticksPerBeat: number;
  bpm: number;
  loopDurationSec: number;
  steps: MidiChordStep[];
}

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;

const CHORD_SHAPES: Record<string, string> = {
  "0": "",
  "0,7": "5",
  "0,4,7": "",
  "0,3,7": "m",
  "0,3,6": "dim",
  "0,4,8": "aug",
  "0,2,7": "sus2",
  "0,5,7": "sus4",
  "0,4,7,11": "maj7",
  "0,4,7,10": "7",
  "0,3,7,10": "m7",
  "0,3,6,10": "m7b5",
  "0,3,6,9": "dim7",
  "0,4,7,9": "6",
  "0,3,7,9": "m6",
  "0,2,4,7": "add9",
  "0,2,3,7": "madd9",
  "0,2,4,7,10": "9",
  "0,2,3,7,10": "m9",
  "0,2,4,7,11": "maj9",
};

/**
 * Reads a MIDI variable-length quantity (VLQ) starting at `pos`.
 */
export function readVLQ(
  view: DataView,
  pos: number,
  end: number
): { value: number; offset: number } {
  let value = 0;
  let byte = 0;
  let offset = pos;
  do {
    if (offset >= end) break;
    byte = view.getUint8(offset++);
    value = (value << 7) | (byte & 0x7f);
  } while (byte & 0x80);
  return { value, offset };
}

function readAscii(view: DataView, offset: number, length: number): string {
  let out = "";
  for (let i = 0; i < length; i++) {
    out += String.fromCharCode(view.getUint8(offset + i));
  }
  return out;
}

/**
 * Detects a readable chord symbol (e.g., "E", "C#m", "G#", "Am7", "Dsus4")
 * from an array of MIDI note numbers.
 */
export function detectChordName(midis: number[] = []): string {
  if (!midis.length) return "—";
  const sorted = [...midis].sort((a, b) => a - b);
  const rootPc = ((sorted[0] % 12) + 12) % 12;
  const intervals = Array.from(
    new Set(sorted.map((m) => (((m - sorted[0]) % 12) + 12) % 12))
  ).sort((a, b) => a - b);
  const key = intervals.join(",");
  const root = NOTE_NAMES[rootPc];

  if (key in CHORD_SHAPES) {
    return `${root}${CHORD_SHAPES[key]}`;
  }
  if (intervals.includes(4) && intervals.includes(7)) return root;
  if (intervals.includes(3) && intervals.includes(7)) return `${root}m`;
  if (intervals.includes(3) && intervals.includes(6)) return `${root}dim`;
  return root;
}

// Krumhansl-Schmuckler tonal hierarchy profiles (indexed by semitone offset from tonic)
const KS_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KS_MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function pearsonCorrelation(a: readonly number[], b: readonly number[]): number {
  const n = a.length;
  let meanA = 0;
  let meanB = 0;
  for (let i = 0; i < n; i++) {
    meanA += a[i];
    meanB += b[i];
  }
  meanA /= n;
  meanB /= n;

  let num = 0;
  let denA = 0;
  let denB = 0;
  for (let i = 0; i < n; i++) {
    const da = a[i] - meanA;
    const db = b[i] - meanB;
    num += da * db;
    denA += da * da;
    denB += db * db;
  }
  const den = Math.sqrt(denA * denB);
  return den === 0 ? 0 : num / den;
}

/**
 * Detects the most likely musical key (across all 12 chromatic pitch classes)
 * and scale ("MAJ" or "MIN") from parsed MIDI chord steps using Krumhansl-Schmuckler
 * pitch-class duration correlation with a subtle first/last bass-note tie-breaker.
 */
export function detectMidiKey(
  steps: readonly MidiChordStep[]
): { key: string; scale: "MAJ" | "MIN" } {
  if (!steps.length) return { key: "C", scale: "MAJ" };

  const pcWeights = new Array<number>(12).fill(0);
  for (const step of steps) {
    const dur = Math.max(0.05, step.durationSec || 0.25);
    step.midis.forEach((midi, idx) => {
      const pc = ((midi % 12) + 12) % 12;
      // Give slightly more weight to the bass note of each chord
      pcWeights[pc] += idx === 0 ? dur * 1.4 : dur;
    });
  }

  const firstBassPc = (((steps[0].midis[0] ?? 60) % 12) + 12) % 12;
  const firstIsMinor = /m(?!aj)/.test(steps[0].label ?? "");
  const lastBassPc = (((steps[steps.length - 1].midis[0] ?? 60) % 12) + 12) % 12;
  const lastIsMinor = /m(?!aj)/.test(steps[steps.length - 1].label ?? "");

  let bestScore = -Infinity;
  let bestKey = 0;
  let bestScale: "MAJ" | "MIN" = "MAJ";

  for (let root = 0; root < 12; root++) {
    const rotated = new Array<number>(12);
    for (let i = 0; i < 12; i++) {
      rotated[i] = pcWeights[(root + i) % 12];
    }

    const corr = (scale: "MAJ" | "MIN") => {
      const profile = scale === "MAJ" ? KS_MAJOR : KS_MINOR;
      const isMin = scale === "MIN";
      // Modest tonic cadence cue breaks relative major/minor ties cleanly
      const cadenceBonus =
        (root === firstBassPc ? (isMin === firstIsMinor ? 0.22 : 0.06) : 0) +
        (root === lastBassPc ? (isMin === lastIsMinor ? 0.08 : 0.02) : 0);
      return pearsonCorrelation(rotated, profile) + cadenceBonus;
    };

    const majScore = corr("MAJ");
    if (majScore > bestScore) {
      bestScore = majScore;
      bestKey = root;
      bestScale = "MAJ";
    }

    const minScore = corr("MIN");
    if (minScore > bestScore) {
      bestScore = minScore;
      bestKey = root;
      bestScale = "MIN";
    }
  }

  return { key: NOTE_NAMES[bestKey], scale: bestScale };
}

/**
 * Lightweight zero-dependency Standard MIDI File (.mid) parser.
 * Extracts tempo changes, note events, and groups simultaneous notes into
 * playable chord steps for pSynth's chord engine.
 */
export function parseMidi(buffer: ArrayBuffer): ParsedMidiData {
  const view = new DataView(buffer);
  if (view.byteLength < 14 || readAscii(view, 0, 4) !== "MThd") {
    throw new Error("Invalid MIDI file header");
  }

  const headerLen = view.getUint32(4);
  const format = view.getUint16(8);
  const numTracks = view.getUint16(10);
  const division = view.getUint16(12);
  if (division & 0x8000) {
    throw new Error("SMPTE MIDI time division is not supported");
  }
  const ticksPerBeat = division || 480;

  let cursor = 8 + headerLen;
  const rawEvents: { type: "on" | "off"; tick: number; note: number; velocity: number }[] = [];
  const tempoEvents: { tick: number; microsPerBeat: number }[] = [
    { tick: 0, microsPerBeat: 500000 },
  ];
  let maxTick = 0;

  for (let t = 0; t < numTracks && cursor + 8 <= view.byteLength; t++) {
    const chunkId = readAscii(view, cursor, 4);
    const chunkLen = view.getUint32(cursor + 4);
    const trackStart = cursor + 8;
    const trackEnd = Math.min(view.byteLength, trackStart + chunkLen);
    cursor = trackEnd;

    if (chunkId !== "MTrk") continue;

    let pos = trackStart;
    let tick = 0;
    let runningStatus = 0;

    while (pos < trackEnd) {
      const delta = readVLQ(view, pos, trackEnd);
      tick += delta.value;
      pos = delta.offset;
      if (pos >= trackEnd) break;

      let status = view.getUint8(pos);
      if (status < 0x80) {
        status = runningStatus;
      } else {
        pos++;
        if (status < 0xf0) runningStatus = status;
      }

      if (status === 0xff) {
        if (pos >= trackEnd) break;
        const metaType = view.getUint8(pos++);
        const lenInfo = readVLQ(view, pos, trackEnd);
        pos = lenInfo.offset;
        if (metaType === 0x51 && lenInfo.value === 3 && pos + 3 <= trackEnd) {
          const micros =
            (view.getUint8(pos) << 16) |
            (view.getUint8(pos + 1) << 8) |
            view.getUint8(pos + 2);
          tempoEvents.push({ tick, microsPerBeat: micros });
        } else if (metaType === 0x2f) {
          if (tick > maxTick) maxTick = tick;
          break;
        }
        pos = Math.min(trackEnd, pos + lenInfo.value);
      } else if (status === 0xf0 || status === 0xf7) {
        const lenInfo = readVLQ(view, pos, trackEnd);
        pos = Math.min(trackEnd, lenInfo.offset + lenInfo.value);
      } else {
        const type = status & 0xf0;
        const dataLen = type === 0xc0 || type === 0xd0 ? 1 : 2;
        if (pos + dataLen > trackEnd) break;
        const d1 = view.getUint8(pos);
        const d2 = dataLen === 2 ? view.getUint8(pos + 1) : 0;
        pos += dataLen;

        if (type === 0x90 && d2 > 0) {
          rawEvents.push({ type: "on", tick, note: d1, velocity: d2 });
        } else if (type === 0x80 || (type === 0x90 && d2 === 0)) {
          rawEvents.push({ type: "off", tick, note: d1, velocity: 0 });
        }
      }
      if (tick > maxTick) maxTick = tick;
    }
  }

  tempoEvents.sort((a, b) => a.tick - b.tick);
  const dedupedTempos: { tick: number; microsPerBeat: number }[] = [];
  for (const te of tempoEvents) {
    if (
      dedupedTempos.length &&
      dedupedTempos[dedupedTempos.length - 1].tick === te.tick
    ) {
      dedupedTempos[dedupedTempos.length - 1] = te;
    } else {
      dedupedTempos.push(te);
    }
  }

  const tickToSec = (targetTick: number): number => {
    let sec = 0;
    let prevTick = 0;
    let micros = dedupedTempos[0]?.microsPerBeat ?? 500000;
    for (let i = 1; i < dedupedTempos.length; i++) {
      const te = dedupedTempos[i];
      if (te.tick >= targetTick) break;
      sec += ((te.tick - prevTick) * micros) / (ticksPerBeat * 1_000_000);
      prevTick = te.tick;
      micros = te.microsPerBeat;
    }
    sec += ((targetTick - prevTick) * micros) / (ticksPerBeat * 1_000_000);
    return sec;
  };

  rawEvents.sort((a, b) => a.tick - b.tick || (a.type === "off" ? -1 : 1));
  const activeNotes = new Map<number, number[]>();
  const notes: { note: number; startSec: number; durationSec: number }[] = [];

  for (const ev of rawEvents) {
    if (ev.type === "on") {
      if (!activeNotes.has(ev.note)) activeNotes.set(ev.note, []);
      activeNotes.get(ev.note)!.push(ev.tick);
    } else {
      const starts = activeNotes.get(ev.note);
      if (starts && starts.length) {
        const startTick = starts.shift()!;
        const startSec = tickToSec(startTick);
        const endSec = tickToSec(Math.max(startTick, ev.tick));
        notes.push({
          note: ev.note,
          startSec,
          durationSec: Math.max(0.05, endSec - startSec),
        });
      }
    }
  }

  notes.sort((a, b) => a.startSec - b.startSec || a.note - b.note);
  const steps: MidiChordStep[] = [];
  for (const n of notes) {
    const last = steps[steps.length - 1];
    if (last && Math.abs(n.startSec - last.timeSec) < 0.025) {
      if (!last.midis.includes(n.note)) last.midis.push(n.note);
      last.durationSec = Math.max(last.durationSec, n.durationSec);
    } else {
      steps.push({
        timeSec: n.startSec,
        durationSec: n.durationSec,
        midis: [n.note],
        label: "",
      });
    }
  }

  for (const step of steps) {
    step.midis.sort((a, b) => a - b);
    step.label = detectChordName(step.midis);
  }

  const bpm = Math.round(60_000_000 / (dedupedTempos[0]?.microsPerBeat ?? 500000));
  const loopDurationSec = Math.max(
    tickToSec(maxTick),
    steps.length
      ? steps[steps.length - 1].timeSec + steps[steps.length - 1].durationSec
      : 0
  );

  return {
    format,
    ticksPerBeat,
    bpm,
    loopDurationSec,
    steps,
  };
}
