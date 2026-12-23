"use client";

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  buildDiatonicChord,
  buildExtensionChords,
  CHORD_VOICINGS,
  createChordEngine,
  playKnobClick,
  playSwitchClick,
  playToggleClick,
  VOICE_MODES,
} from "@/lib/sound";
import PocketOLED from "@/comps/PocketOLED";
import SevenSegment from "@/comps/SevenSegment";
import PresetPanel, { type PresetEntry } from "@/comps/PresetPanel";
import ExtensionBoard, { type ExtensionPadItem } from "@/comps/ExtensionBoard";
import { parseMidi } from "@/lib/midi";
import { PRESET_SONGS } from "@/lib/presets";

type VoicingId = "tri" | "7th" | "sus4" | "sus2" | "add9" | "6th" | "9th" | "dim";

interface MidiChordStep {
  timeSec: number;
  durationSec: number;
  midis: number[];
  label: string;
}

interface ParsedMidiData {
  bpm: number;
  loopDurationSec: number;
  steps: MidiChordStep[];
}

const ROOT_KEYS = ["C", "D", "E", "F", "G", "A", "B"];
const KEY_BINDINGS = ["a", "s", "d", "f", "g", "h", "j"];
const EXT_KEY_BINDINGS = ["q", "w", "e", "r", "t", "y", "u", "i"];
const OCTAVE_LEVELS: { label: "LOW" | "MID" | "HIGH"; offset: number }[] = [
  { label: "LOW", offset: -1 },
  { label: "MID", offset: 0 },
  { label: "HIGH", offset: 1 },
];

// 3x3 joystick coordinate grid -> 8 chord types (center 0,0 = TRI; Shift resets to center)
function joystickToVoicingIndex(x: number, y: number): number {
  if (x === 0 && y === 0) return 0; // TRI
  if (x === 0 && y === -1) return 1; // 7TH  (↑)
  if (x === 1 && y === 0) return 2; // SUS4 (→)
  if (x === -1 && y === 0) return 3; // SUS2 (←)
  if (x === 0 && y === 1) return 4; // ADD9 (↓)
  if (x === 1 && y === -1) return 5; // 6TH  (↗)
  if (x === 1 && y === 1) return 6; // 9TH  (↘)
  if (x === -1 && y === 1) return 7; // DIM  (↙)
  return 0; // (-1, -1) falls back cleanly to TRI
}

function clamp(n: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, n));
}

function round(n: number, dec = 3) {
  const f = Math.pow(10, dec);
  const v = Math.round(n * f) / f;
  return Object.is(v, -0) ? 0 : v;
}

function polar(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: round(cx + r * Math.cos(rad)),
    y: round(cy + r * Math.sin(rad)),
  };
}

const CHROMATIC_PCS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const SCALE_INTERVALS = {
  MAJ: [0, 2, 4, 5, 7, 9, 11],
  MIN: [0, 2, 3, 5, 7, 8, 10],
};

/**
 * Maps a parsed MIDI chord step to the closest strike pad (0..6),
 * joystick coordinate (x,y), and subtle borrowed-chord flag so presets
 * visibly play the hardware controls in real time.
 */
function matchMidiChordToControls(step: MidiChordStep, rootName: string, scaleType: "MAJ" | "MIN") {
  const bassMidi = step.midis[0] ?? 60;
  const bassPc = ((bassMidi % 12) + 12) % 12;
  const keyPc = Math.max(0, CHROMATIC_PCS.indexOf(rootName));
  const scale = SCALE_INTERVALS[scaleType];

  // Match bass pitch class to diatonic degree 0..6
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

  // Detect voicing for joystick position
  const lbl = step.label || "";
  let joy = { x: 0, y: 0 };
  let borrowed = false;
  if (lbl.includes("dim")) joy = { x: -1, y: 1 };
  else if (lbl.includes("add9")) joy = { x: 0, y: 1 };
  else if (lbl.includes("9")) joy = { x: 1, y: 1 };
  else if (lbl.includes("6")) joy = { x: 1, y: -1 };
  else if (lbl.includes("sus4")) joy = { x: 1, y: 0 };
  else if (lbl.includes("sus2")) joy = { x: -1, y: 0 };
  else if (lbl.includes("7")) joy = { x: 0, y: -1 };
  else {
    // Check if triad quality differs from diatonic quality (e.g. G# major on E major's G#m degree III)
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

interface StaticRotaryKnobProps {
  label: string;
  readout: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  defaultValue: number;
  ticks?: number;
  tickLabels?: [string, string, string];
  muted?: boolean;
  keyPulse?: boolean;
  visualAngleOffset?: number;
  soundEnabled: boolean;
  onChange: (next: number) => void;
}

/**
 * Analog rotary knob with STATIC printed tick marks (indicators NEVER brighten or glow).
 */
function StaticRotaryKnob({
  label,
  readout,
  value,
  min,
  max,
  step = 1,
  defaultValue,
  ticks = 11,
  tickLabels,
  muted = false,
  keyPulse = false,
  visualAngleOffset = 0,
  soundEnabled,
  onChange,
}: StaticRotaryKnobProps) {
  const gradId = useId();
  const dragRef = useRef<{ y: number; startVal: number } | null>(null);
  const lastStepRef = useRef<number>(-1);
  const [dragging, setDragging] = useState(false);

  const minAngle = -135;
  const maxAngle = 135;
  const ratio = clamp((value - min) / (max - min), 0, 1);
  const angle = round(
    clamp(minAngle + ratio * (maxAngle - minAngle) + visualAngleOffset, minAngle, maxAngle),
    2
  );

  const tickMarks = useMemo(() => {
    return Array.from({ length: ticks }, (_, i) => {
      const t = i / Math.max(1, ticks - 1);
      const deg = minAngle + t * (maxAngle - minAngle);
      const major = i === 0 || i === ticks - 1 || i === Math.floor((ticks - 1) / 2);
      const inner = polar(50, 50, major ? 38 : 40, deg);
      const outer = polar(50, 50, major ? 46 : 44.5, deg);
      return { i, major, x1: inner.x, y1: inner.y, x2: outer.x, y2: outer.y };
    });
  }, [ticks]);

  const knurls = useMemo(() => {
    const count = 18;
    return Array.from({ length: count }, (_, i) => {
      const deg = (i / count) * 360;
      const p1 = polar(50, 50, 27.5, deg);
      const p2 = polar(50, 50, 32.5, deg);
      return { i, x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y };
    });
  }, []);

  const commitValue = (rawNext: number) => {
    const snapped = clamp(Math.round(rawNext / step) * step, min, max);
    if (snapped !== lastStepRef.current) {
      lastStepRef.current = snapped;
      if (soundEnabled) playKnobClick((snapped - min) / (max - min));
    }
    onChange(snapped);
  };

  return (
    <div className="gb-knob-unit">
      <div className="gb-knob-dial-wrap">
        {tickLabels && (
          <>
            <span className="gb-tick-lbl lbl-top">{tickLabels[1]}</span>
            <span className="gb-tick-lbl lbl-bl">{tickLabels[0]}</span>
            <span className="gb-tick-lbl lbl-br">{tickLabels[2]}</span>
          </>
        )}

        <div
          role="slider"
          tabIndex={0}
          aria-label={label}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={value}
          aria-valuetext={readout}
          className={`gb-vol-knob${dragging ? " is-dragging" : ""}${keyPulse ? " is-key-pressed" : ""}`}
          title={`Drag up/down, scroll, or double-click to reset ${label}`}
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            dragRef.current = { y: e.clientY, startVal: value };
            lastStepRef.current = value;
            setDragging(true);
          }}
          onPointerMove={(e) => {
            if (!dragRef.current) return;
            const dy = dragRef.current.y - e.clientY;
            const range = max - min;
            const pixels = range <= 3 ? 90 : 140;
            commitValue(dragRef.current.startVal + (dy / pixels) * range);
          }}
          onPointerUp={(e) => {
            if (!dragRef.current) return;
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
            dragRef.current = null;
            setDragging(false);
          }}
          onPointerCancel={() => {
            dragRef.current = null;
            setDragging(false);
          }}
          onWheel={(e) => {
            e.preventDefault();
            commitValue(value + (e.deltaY < 0 ? step : -step));
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") {
              e.preventDefault();
              commitValue(value + step);
            } else if (e.key === "ArrowLeft") {
              e.preventDefault();
              commitValue(value - step);
            }
          }}
          onDoubleClick={() => {
            if (soundEnabled) playKnobClick((defaultValue - min) / (max - min));
            onChange(defaultValue);
          }}
        >
          <svg viewBox="0 0 100 100" className="gb-vol-svg" aria-hidden="true">
            {/* Static matte printed ticks — NEVER brighten or glow */}
            {tickMarks.map((tm) => (
              <line
                key={tm.i}
                x1={tm.x1}
                y1={tm.y1}
                x2={tm.x2}
                y2={tm.y2}
                stroke="#6b675f"
                strokeWidth={tm.major ? 2.8 : 1.9}
                strokeLinecap="round"
              />
            ))}

            <circle cx={50} cy={50} r={34} fill="#25272d" stroke="#7d7a74" strokeWidth={1.5} />

            <g
              style={{
                transform: `rotate(${angle}deg)`,
                transformBox: "view-box",
                transformOrigin: "50% 50%",
                transition: dragging
                  ? "none"
                  : "transform 280ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}
            >
              <circle cx={50} cy={50} r={32.5} fill="#2f3138" stroke="#18191e" strokeWidth={1.2} />
              {knurls.map((k) => (
                <line
                  key={k.i}
                  x1={k.x1}
                  y1={k.y1}
                  x2={k.x2}
                  y2={k.y2}
                  stroke="#494c56"
                  strokeWidth={2}
                  strokeLinecap="round"
                />
              ))}
              <circle
                cx={50}
                cy={50}
                r={24.5}
                fill={`url(#${gradId})`}
                stroke="#14151a"
                strokeWidth={1.2}
              />
              <line
                x1={50}
                y1={27}
                x2={50}
                y2={39}
                stroke={muted ? "#71717a" : "#e6e4de"}
                strokeWidth={3.4}
                strokeLinecap="round"
              />
            </g>

            <defs>
              <radialGradient id={gradId} cx="36%" cy="30%" r="72%">
                <stop offset="0%" stopColor="#52555f" />
                <stop offset="58%" stopColor="#2c2e35" />
                <stop offset="100%" stopColor="#17181d" />
              </radialGradient>
            </defs>
          </svg>
        </div>
      </div>

      <span className="gb-ctrl-caption">{label}</span>
    </div>
  );
}

type PressedControlId =
  | "mode-prev"
  | "mode-next"
  | "key"
  | "scale"
  | "oct"
  | "vol"
  | "mute"
  | "sfx"
  | "joy";

export default function PocketSynth() {
  const [modeIndex, setModeIndex] = useState<number>(5); // Default 06 ANGELIC
  const [keyRootIndex, setKeyRootIndex] = useState<number>(0); // C
  const [scaleType, setScaleType] = useState<"MAJ" | "MIN">("MAJ");
  const [joyPos, setJoyPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 }); // 3x3 grid -> 8 chords
  const [octaveIndex, setOctaveIndex] = useState<number>(1); // 0=LOW, 1=MID, 2=HIGH
  const [volume, setVolume] = useState<number>(60);
  const [muted, setMuted] = useState<boolean>(false);
  const [droneOn, setDroneOn] = useState<boolean>(false);
  const [sfxEnabled, setSfxEnabled] = useState<boolean>(true);
  const [activeDegreeIdx, setActiveDegreeIdx] = useState<number | null>(null);
  const [latchedDegreeIdx, setLatchedDegreeIdx] = useState<number | null>(null);
  const [activeExtIdx, setActiveExtIdx] = useState<number | null>(null);
  const [latchedExtIdx, setLatchedExtIdx] = useState<number | null>(null);

  // MIDI preset playback state (rendered beside the synth board, not on it)
  const [importedPresets, setImportedPresets] = useState<PresetEntry[]>([]);
  const [selectedPresetId, setSelectedPresetId] = useState<string>("");
  const [presetLoading, setPresetLoading] = useState<boolean>(false);
  const [presetPlaying, setPresetPlaying] = useState<boolean>(false);
  const [presetChordLabel, setPresetChordLabel] = useState<string>("");
  const [presetBpm, setPresetBpm] = useState<number | null>(null);
  const [presetSpeed, setPresetSpeed] = useState<number>(1);
  const presetSpeedRef = useRef<number>(1);
  const [presetSummary, setPresetSummary] = useState<string | null>(null);
  const [presetError, setPresetError] = useState<string | null>(null);
  const parsedMidiRef = useRef<ParsedMidiData | null>(null);
  const importedMidiCacheRef = useRef<Map<string, ParsedMidiData>>(new Map());
  const presetTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const presetPlayingRef = useRef<boolean>(false);
  const presetStopRef = useRef<(() => void) | null>(null);
  const octaveOffsetRef = useRef<number>(0);
  const rootNameRef = useRef<string>("C");
  const scaleTypeRef = useRef<"MAJ" | "MIN">("MAJ");
  const modeIndexRef = useRef<number>(5);
  const [octVisualOffset, setOctVisualOffset] = useState<number>(0);
  const [volVisualOffset, setVolVisualOffset] = useState<number>(0);

  const allPresets = useMemo<PresetEntry[]>(
    () => [...(PRESET_SONGS as PresetEntry[]), ...importedPresets],
    [importedPresets]
  );

  // Brief tactile press animation state triggered when keybinds are pressed
  const [keyPressed, setKeyPressed] = useState<Partial<Record<PressedControlId, boolean>>>({});
  const pulseTimersRef = useRef<Partial<Record<PressedControlId, ReturnType<typeof setTimeout>>>>({});

  const flashControl = useCallback((id: PressedControlId, ms = 140) => {
    setKeyPressed((prev) => ({ ...prev, [id]: true }));
    const existing = pulseTimersRef.current[id];
    if (existing) clearTimeout(existing);
    pulseTimersRef.current[id] = setTimeout(() => {
      setKeyPressed((prev) => ({ ...prev, [id]: false }));
    }, ms);
  }, []);

  useEffect(() => {
    const timers = pulseTimersRef.current;
    return () => {
      Object.values(timers).forEach((t) => {
        if (t) clearTimeout(t);
      });
    };
  }, []);

  const joyDragRef = useRef<{ cx: number; cy: number; r: number } | null>(null);

  const activeMode = VOICE_MODES[modeIndex] ?? VOICE_MODES[0];
  modeIndexRef.current = modeIndex;
  const rootName = ROOT_KEYS[keyRootIndex];
  rootNameRef.current = rootName;
  scaleTypeRef.current = scaleType;
  const octaveDef = OCTAVE_LEVELS[octaveIndex] ?? OCTAVE_LEVELS[1];
  octaveOffsetRef.current = octaveDef.offset;
  const voicingIndex = joystickToVoicingIndex(joyPos.x, joyPos.y);
  const activeVoicing = CHORD_VOICINGS[voicingIndex] ?? CHORD_VOICINGS[0];

  // Build all 7 diatonic HiChord chords dynamically from Key + Scale + Octave + Joystick Voicing
  const chordKeys = useMemo(() => {
    return Array.from({ length: 7 }, (_, idx) => {
      const chord = buildDiatonicChord(
        rootName,
        scaleType,
        idx,
        octaveDef.offset,
        activeVoicing.id as VoicingId
      );
      return {
        ...chord,
        key: KEY_BINDINGS[idx],
      };
    });
  }, [activeVoicing.id, octaveDef.offset, rootName, scaleType]);

  // Build 8 modular Extension Board strike pads dynamically from Key + Scale + Octave + Voicing
  const extensionPads = useMemo<ExtensionPadItem[]>(() => {
    return buildExtensionChords(
      rootName,
      scaleType,
      octaveDef.offset,
      activeVoicing.id as VoicingId
    ).map((pad, idx) => ({
      ...(pad as Omit<ExtensionPadItem, "keyBind">),
      keyBind: EXT_KEY_BINDINGS[idx],
    }));
  }, [activeVoicing.id, octaveDef.offset, rootName, scaleType]);

  const engineRef = useRef<ReturnType<typeof createChordEngine> | null>(null);

  const getEngine = useCallback(() => {
    if (!engineRef.current) {
      engineRef.current = createChordEngine({
        mode: activeMode.id,
        volume: volume / 100,
        muted,
      });
    }
    return engineRef.current;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.setParams({
      mode: activeMode.id,
      volume: volume / 100,
      muted,
    });
  }, [activeMode.id, volume, muted]);

  const getTimeDomainData = useCallback((target: Uint8Array<ArrayBuffer>) => {
    return engineRef.current ? engineRef.current.getTimeDomainData(target) : false;
  }, []);

  useEffect(() => {
    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  const stepMode = useCallback(
    (delta: number) => {
      if (sfxEnabled) playSwitchClick();
      setModeIndex((prev) => (prev + delta + VOICE_MODES.length) % VOICE_MODES.length);
    },
    [sfxEnabled]
  );

  const cycleKeyRoot = useCallback(() => {
    if (sfxEnabled) playSwitchClick();
    setKeyRootIndex((prev) => (prev + 1) % ROOT_KEYS.length);
  }, [sfxEnabled]);

  const toggleScaleType = useCallback(() => {
    if (sfxEnabled) playSwitchClick();
    setScaleType((prev) => (prev === "MAJ" ? "MIN" : "MAJ"));
  }, [sfxEnabled]);

  const heldArrowsRef = useRef<Set<string>>(new Set());

  const setJoystickPos = useCallback(
    (nx: number, ny: number) => {
      const cx = clamp(nx, -1, 1);
      const cy = clamp(ny, -1, 1);
      setJoyPos((prev) => {
        if (cx !== prev.x || cy !== prev.y) {
          if (sfxEnabled) playKnobClick(joystickToVoicingIndex(cx, cy) / (CHORD_VOICINGS.length - 1));
          flashControl("joy");
        }
        return { x: cx, y: cy };
      });
    },
    [flashControl, sfxEnabled]
  );

  const resetJoystick = useCallback(() => {
    setJoyPos((prev) => {
      if (prev.x !== 0 || prev.y !== 0) {
        if (sfxEnabled) playSwitchClick();
        flashControl("joy");
      }
      return { x: 0, y: 0 };
    });
  }, [flashControl, sfxEnabled]);

  const keyDragRef = useRef<boolean>(false);

  const clearPresetTimers = useCallback(() => {
    presetTimersRef.current.forEach((t) => clearTimeout(t));
    presetTimersRef.current = [];
  }, []);

  const stopPreset = useCallback(
    (releaseAudio = true) => {
      clearPresetTimers();
      presetPlayingRef.current = false;
      setPresetPlaying(false);
      setPresetChordLabel("");
      setActiveDegreeIdx(null);
      setOctVisualOffset(0);
      setVolVisualOffset(0);
      setJoyPos({ x: 0, y: 0 });
      if (releaseAudio) {
        engineRef.current?.releaseChord();
      }
    },
    [clearPresetTimers]
  );

  presetStopRef.current = () => stopPreset(false);

  const schedulePresetLoop = useCallback(
    (midi: ParsedMidiData) => {
      if (!presetPlayingRef.current || !midi.steps.length) return;
      clearPresetTimers();

      const speed = Math.max(0.25, presetSpeedRef.current);
      const eng = getEngine();
      for (const step of midi.steps) {
        const startMs = Math.max(0, Math.round((step.timeSec / speed) * 1000));
        const durMs = Math.max(70, Math.round((step.durationSec / speed) * 1000));

        const startTimer = setTimeout(() => {
          if (!presetPlayingRef.current) return;
          const shift = octaveOffsetRef.current * 12;
          setPresetChordLabel(step.label);

          // Animate the physical hardware controls in sync with the chord
          const { padIdx, joy, borrowed, octAngle } = matchMidiChordToControls(
            step,
            rootNameRef.current,
            scaleTypeRef.current
          );
          setActiveDegreeIdx(padIdx);
          setJoyPos((prev) => {
            if (prev.x !== joy.x || prev.y !== joy.y) {
              flashControl("joy", 180);
            }
            return joy;
          });
          if (borrowed) {
            flashControl("scale", 220);
          }
          setOctVisualOffset(octAngle);
          setVolVisualOffset(20);
          flashControl("vol", 150);
          flashControl("oct", 150);

          eng.triggerChord(step.midis.map((m) => clamp(m + shift, 24, 108)));
        }, startMs);
        presetTimersRef.current.push(startTimer);

        // Gently settle the VOL knob back midway through each chord sustain
        const settleTimer = setTimeout(() => {
          if (!presetPlayingRef.current) return;
          setVolVisualOffset(0);
        }, startMs + Math.round(durMs * 0.45));
        presetTimersRef.current.push(settleTimer);

        const releaseTimer = setTimeout(() => {
          if (!presetPlayingRef.current) return;
          setActiveDegreeIdx(null);
          eng.releaseChord();
        }, startMs + durMs);
        presetTimersRef.current.push(releaseTimer);
      }

      const loopMs = Math.max(180, Math.round((midi.loopDurationSec / speed) * 1000));
      const loopTimer = setTimeout(() => {
        if (presetPlayingRef.current) {
          schedulePresetLoop(midi);
        }
      }, loopMs);
      presetTimersRef.current.push(loopTimer);
    },
    [clearPresetTimers, flashControl, getEngine]
  );

  const handleSpeedChange = useCallback(
    (nextSpeed: number) => {
      const clamped = clamp(nextSpeed, 0.5, 2.5);
      presetSpeedRef.current = clamped;
      setPresetSpeed(clamped);
      // Immediately reschedule running loop at the new tempo
      if (presetPlayingRef.current && parsedMidiRef.current) {
        schedulePresetLoop(parsedMidiRef.current);
      }
    },
    [schedulePresetLoop]
  );

  const applyPresetHardwareHints = useCallback(
    (song: PresetEntry) => {
      if (song.key) {
        const targetKeyIdx = ROOT_KEYS.indexOf(song.key);
        if (targetKeyIdx !== -1) {
          setKeyRootIndex(targetKeyIdx);
          flashControl("key", 180);
        }
      }
      if (song.scale === "MAJ" || song.scale === "MIN") {
        setScaleType(song.scale);
        flashControl("scale", 180);
      }
      if (song.modeId) {
        const targetModeIdx = VOICE_MODES.findIndex((m) => m.id === song.modeId);
        if (targetModeIdx !== -1 && targetModeIdx !== modeIndexRef.current) {
          flashControl(targetModeIdx > modeIndexRef.current ? "mode-next" : "mode-prev", 180);
          setModeIndex(targetModeIdx);
        }
      }
      if (typeof song.octaveIndex === "number") {
        setOctaveIndex(song.octaveIndex);
        flashControl("oct", 180);
      }
    },
    [flashControl]
  );

  const handleSelectPreset = useCallback(
    async (id: string) => {
      stopPreset(true);
      setSelectedPresetId(id);
      setPresetError(null);
      parsedMidiRef.current = null;

      if (!id) {
        setPresetBpm(null);
        setPresetSummary(null);
        return;
      }

      const song = allPresets.find((s) => s.id === id);
      if (!song) return;

      if (sfxEnabled) playSwitchClick();
      setPresetBpm(song.bpm ?? null);
      setPresetSummary(song.summary ?? null);
      applyPresetHardwareHints(song);

      // Instant lookup for user-imported .mid files stored in memory
      const cached = importedMidiCacheRef.current.get(id);
      if (cached) {
        parsedMidiRef.current = cached;
        setPresetBpm(cached.bpm || song.bpm || null);
        return;
      }

      if (!song.file) {
        setPresetError("MIDI source missing");
        return;
      }

      setPresetLoading(true);
      try {
        const res = await fetch(song.file);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const buf = await res.arrayBuffer();
        const parsed = parseMidi(buf) as ParsedMidiData;
        parsedMidiRef.current = parsed;
        setPresetBpm(parsed.bpm || song.bpm || null);
      } catch {
        setPresetError("Could not load MIDI file");
      } finally {
        setPresetLoading(false);
      }
    },
    [allPresets, applyPresetHardwareHints, sfxEnabled, stopPreset]
  );

  const handleImportMidiFile = useCallback(
    async (file: File) => {
      stopPreset(true);
      setPresetError(null);
      setPresetLoading(true);

      try {
        const buf = await file.arrayBuffer();
        const parsed = parseMidi(buf) as ParsedMidiData;
        if (!parsed.steps.length) {
          throw new Error("No playable notes found in MIDI");
        }

        const cleanTitle = file.name
          .replace(/\.(midi?|MID|MIDI)$/i, "")
          .replace(/[_-]+/g, " ")
          .trim() || "Imported MIDI";

        // Infer nearest natural root key from first note for nicer pad mapping
        const firstMidi = parsed.steps[0]?.midis[0] ?? 60;
        const firstPc = ((firstMidi % 12) + 12) % 12;
        const firstNote = CHROMATIC_PCS[firstPc] ?? "C";
        const rootMatch = ROOT_KEYS.includes(firstNote) ? firstNote : undefined;
        const isMinor = /m(?!aj)/.test(parsed.steps[0]?.label ?? "");

        const id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const entry: PresetEntry = {
          id,
          title: cleanTitle,
          bpm: parsed.bpm,
          key: rootMatch,
          scale: isMinor ? "MIN" : "MAJ",
          summary: `${parsed.steps.length} steps · ${Math.round(parsed.loopDurationSec)}s`,
          isCustom: true,
        };

        importedMidiCacheRef.current.set(id, parsed);
        parsedMidiRef.current = parsed;
        setImportedPresets((prev) => [...prev, entry]);
        setSelectedPresetId(id);
        setPresetBpm(parsed.bpm || null);
        setPresetSummary(entry.summary ?? null);
        applyPresetHardwareHints(entry);
        if (sfxEnabled) playSwitchClick();
      } catch (err) {
        setPresetError(
          err instanceof Error && err.message
            ? err.message
            : "Could not read MIDI file"
        );
      } finally {
        setPresetLoading(false);
      }
    },
    [applyPresetHardwareHints, sfxEnabled, stopPreset]
  );

  const handleTogglePresetPlay = useCallback(async () => {
    if (presetPlayingRef.current) {
      if (sfxEnabled) playToggleClick(false);
      stopPreset(true);
      return;
    }

    const midi = parsedMidiRef.current;
    if (!midi || !midi.steps.length) return;

    if (sfxEnabled) playToggleClick(true);
    setDroneOn(false);
    setLatchedDegreeIdx(null);
    await getEngine().setHold(false);
    presetPlayingRef.current = true;
    setPresetPlaying(true);
    schedulePresetLoop(midi);
  }, [getEngine, schedulePresetLoop, sfxEnabled, stopPreset]);

  useEffect(() => {
    return () => {
      clearPresetTimers();
      presetPlayingRef.current = false;
    };
  }, [clearPresetTimers]);

  const triggerDegreeStart = useCallback(
    async (idx: number) => {
      if (presetPlayingRef.current) return;
      const chord = chordKeys[idx];
      if (!chord) return;
      if (sfxEnabled) playSwitchClick();
      setActiveExtIdx(null);
      setLatchedExtIdx(null);
      setActiveDegreeIdx(idx);
      setLatchedDegreeIdx(idx);
      await getEngine().triggerChord(chord.midis);
    },
    [chordKeys, getEngine, sfxEnabled]
  );

  const triggerExtStart = useCallback(
    async (idx: number) => {
      if (presetPlayingRef.current) return;
      const pad = extensionPads[idx];
      if (!pad) return;
      if (sfxEnabled) playSwitchClick();
      setActiveDegreeIdx(null);
      setLatchedDegreeIdx(null);
      setActiveExtIdx(idx);
      setLatchedExtIdx(idx);
      await getEngine().triggerChord(pad.midis);
    },
    [extensionPads, getEngine, sfxEnabled]
  );

  const triggerDegreeEnd = useCallback(() => {
    if (presetPlayingRef.current) return;
    setActiveDegreeIdx(null);
    setActiveExtIdx(null);
    if (!droneOn) {
      setLatchedDegreeIdx(null);
      setLatchedExtIdx(null);
    }
    engineRef.current?.releaseChord();
  }, [droneOn]);

  useEffect(() => {
    const endDrag = () => {
      if (!keyDragRef.current) return;
      keyDragRef.current = false;
      triggerDegreeEnd();
    };
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);
    return () => {
      window.removeEventListener("pointerup", endDrag);
      window.removeEventListener("pointercancel", endDrag);
    };
  }, [triggerDegreeEnd]);

  // If HOLD is latched and user changes Key, Scale, Joystick Chord, or Octave, re-voice live!
  useEffect(() => {
    if (!droneOn) return;
    if (latchedExtIdx !== null) {
      const pad = extensionPads[latchedExtIdx];
      if (pad) engineRef.current?.triggerChord(pad.midis);
      return;
    }
    if (latchedDegreeIdx !== null) {
      const chord = chordKeys[latchedDegreeIdx];
      if (chord) engineRef.current?.triggerChord(chord.midis);
    }
  }, [chordKeys, droneOn, extensionPads, latchedDegreeIdx, latchedExtIdx]);

  const handleToggleDrone = useCallback(async () => {
    const next = !droneOn;
    if (sfxEnabled) playToggleClick(next);
    setDroneOn(next);
    const eng = getEngine();
    await eng.setHold(next);
    if (next) {
      if (latchedExtIdx !== null && extensionPads[latchedExtIdx]) {
        await eng.triggerChord(extensionPads[latchedExtIdx].midis);
      } else {
        const idx = latchedDegreeIdx ?? 0;
        setLatchedDegreeIdx(idx);
        await eng.triggerChord(chordKeys[idx].midis);
      }
    } else {
      setLatchedDegreeIdx(null);
      setLatchedExtIdx(null);
    }
  }, [chordKeys, droneOn, extensionPads, getEngine, latchedDegreeIdx, latchedExtIdx, sfxEnabled]);

  const handleToggleMute = useCallback(() => {
    const next = !muted;
    if (sfxEnabled) playToggleClick(!next);
    setMuted(next);
  }, [muted, sfxEnabled]);

  const handleToggleSfx = useCallback(() => {
    if (!sfxEnabled) playSwitchClick();
    setSfxEnabled((s) => !s);
  }, [sfxEnabled]);

  // Joystick pointer drag handlers (snaps cleanly across the 3x3 grid of 8 chord types)
  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    joyDragRef.current = {
      cx: rect.left + rect.width / 2,
      cy: rect.top + rect.height / 2,
      r: rect.width * 0.34,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    const nx = clamp(Math.round((e.clientX - (rect.left + rect.width / 2)) / (rect.width * 0.22)), -1, 1);
    const ny = clamp(Math.round((e.clientY - (rect.top + rect.height / 2)) / (rect.width * 0.22)), -1, 1);
    setJoyPos({ x: nx, y: ny });
    if (sfxEnabled) playKnobClick(joystickToVoicingIndex(nx, ny) / (CHORD_VOICINGS.length - 1));
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joyDragRef.current) return;
    const { cx, cy, r } = joyDragRef.current;
    const nx = clamp(Math.round((e.clientX - cx) / (r * 0.7)), -1, 1);
    const ny = clamp(Math.round((e.clientY - cy) / (r * 0.7)), -1, 1);
    setJoyPos((prev) => {
      if (prev.x !== nx || prev.y !== ny) {
        if (sfxEnabled) playKnobClick(joystickToVoicingIndex(nx, ny) / (CHORD_VOICINGS.length - 1));
      }
      return { x: nx, y: ny };
    });
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joyDragRef.current) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    joyDragRef.current = null;
  };

  // Prefix chord state for M/O/V + (- / +) shortcuts
  const prefixRef = useRef<"m" | "o" | "v" | null>(null);
  const prefixTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (prefixTimerRef.current) clearTimeout(prefixTimerRef.current);
    };
  }, []);

  // Keyboard bindings:
  //   A-J        : Strike pads 1-7
  //   K          : HOLD pad
  //   Arrow keys : Move chord joystick (8 chords)
  //   Shift      : Reset chord joystick back to center (TRI)
  //   Ctrl+K     : KEY (cycle root C-B)
  //   Ctrl+M     : MAJ/MIN (toggle scale)
  //   M then -/+ : MODE (- / +)
  //   O then -/+ : OCTAVE (- / +)
  //   V then -/+ : VOLUME (- / +)
  //   X          : MUTE toggle
  //   Z          : SFX toggle
  //   Space      : Trigger chord 1
  useEffect(() => {
    const held: number[] = [];
    let shiftTappedAlone = false;

    const setPrefix = (p: "m" | "o" | "v" | null) => {
      prefixRef.current = p;
      if (prefixTimerRef.current) clearTimeout(prefixTimerRef.current);
      if (p) {
        prefixTimerRef.current = setTimeout(() => {
          prefixRef.current = null;
        }, 2500);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return;
      }

      // Lock all synth keyboard shortcuts while a preset song is playing
      if (presetPlayingRef.current) return;

      const lower = e.key.toLowerCase();

      // Track Shift tap so Shift+= (+) for M/O/V doesn't accidentally reset the joystick
      if (e.key === "Shift") {
        if (!e.repeat) shiftTappedAlone = true;
        return;
      }
      if (shiftTappedAlone) shiftTappedAlone = false;

      // Ctrl shortcuts
      if (e.ctrlKey && !e.metaKey && !e.altKey) {
        if (lower === "k") {
          e.preventDefault();
          if (!e.repeat) {
            flashControl("key");
            cycleKeyRoot();
          }
          return;
        }
        if (lower === "m") {
          e.preventDefault();
          if (!e.repeat) {
            flashControl("scale");
            toggleScaleType();
          }
          return;
        }
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;

      // Prefix + (- / + or =) adjustments for Mode, Octave, Volume
      const isMinus = e.key === "-" || e.key === "_";
      const isPlus = e.key === "+" || e.key === "=";

      if (prefixRef.current && (isMinus || isPlus)) {
        e.preventDefault();
        const delta = isPlus ? 1 : -1;
        const p = prefixRef.current;
        if (p === "m") {
          flashControl(delta > 0 ? "mode-next" : "mode-prev");
          stepMode(delta);
        } else if (p === "o") {
          flashControl("oct");
          setOctaveIndex((prev) => {
            const next = clamp(prev + delta, 0, OCTAVE_LEVELS.length - 1);
            if (next !== prev && sfxEnabled) playKnobClick(next / 2);
            return next;
          });
        } else if (p === "v") {
          flashControl("vol");
          setVolume((prev) => {
            const next = clamp(prev + delta * 5, 0, 100);
            if (next !== prev && sfxEnabled) playKnobClick(next / 100);
            return next;
          });
        }
        setPrefix(p);
        return;
      }

      if (e.repeat) return;

      // Arrow keys drive the chord joystick directly (supports diagonals like Up+Right)
      if (
        e.key === "ArrowUp" ||
        e.key === "ArrowDown" ||
        e.key === "ArrowLeft" ||
        e.key === "ArrowRight"
      ) {
        e.preventDefault();
        heldArrowsRef.current.add(e.key);
        const arrows = heldArrowsRef.current;
        const nx = (arrows.has("ArrowRight") ? 1 : 0) - (arrows.has("ArrowLeft") ? 1 : 0);
        const ny = (arrows.has("ArrowDown") ? 1 : 0) - (arrows.has("ArrowUp") ? 1 : 0);
        if (nx !== 0 || ny !== 0) {
          setJoystickPos(nx, ny);
        }
        return;
      }

      // Arm prefix keys
      if (lower === "m" || lower === "o" || lower === "v") {
        e.preventDefault();
        setPrefix(lower);
        return;
      }

      // Utility toggles
      if (lower === "x") {
        e.preventDefault();
        flashControl("mute");
        handleToggleMute();
        return;
      }
      if (lower === "z") {
        e.preventDefault();
        flashControl("sfx");
        handleToggleSfx();
        return;
      }

      if (lower === "k") {
        e.preventDefault();
        handleToggleDrone();
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        triggerDegreeStart(0);
        return;
      }

      const idx = KEY_BINDINGS.indexOf(lower);
      if (idx !== -1) {
        e.preventDefault();
        held.push(idx);
        triggerDegreeStart(idx);
        return;
      }

      const extIdx = EXT_KEY_BINDINGS.indexOf(lower);
      if (extIdx !== -1) {
        e.preventDefault();
        triggerExtStart(extIdx);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (
        e.key === "ArrowUp" ||
        e.key === "ArrowDown" ||
        e.key === "ArrowLeft" ||
        e.key === "ArrowRight"
      ) {
        // Release arrow without snapping back so diagonal chords stay latched; Shift resets to center
        heldArrowsRef.current.delete(e.key);
        return;
      }
      if (presetPlayingRef.current) return;
      if (e.key === "Shift") {
        if (shiftTappedAlone) {
          shiftTappedAlone = false;
          resetJoystick();
        }
        return;
      }
      if (e.code === "Space") {
        triggerDegreeEnd();
        return;
      }
      const lowerUp = e.key.toLowerCase();
      if (EXT_KEY_BINDINGS.includes(lowerUp)) {
        triggerDegreeEnd();
        return;
      }
      const idx = KEY_BINDINGS.indexOf(lowerUp);
      if (idx !== -1) {
        const pos = held.indexOf(idx);
        if (pos !== -1) held.splice(pos, 1);
        const fallback = held[held.length - 1];
        if (fallback !== undefined) {
          setActiveDegreeIdx(fallback);
          setLatchedDegreeIdx(fallback);
          getEngine().triggerChord(chordKeys[fallback].midis);
        } else {
          triggerDegreeEnd();
        }
      }
    };

    const onBlur = () => {
      heldArrowsRef.current.clear();
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [
    chordKeys,
    cycleKeyRoot,
    flashControl,
    getEngine,
    handleToggleDrone,
    handleToggleMute,
    handleToggleSfx,
    resetJoystick,
    setJoystickPos,
    sfxEnabled,
    stepMode,
    toggleScaleType,
    triggerDegreeEnd,
    triggerDegreeStart,
    triggerExtStart,
  ]);

  const renderPad = (chord: (typeof chordKeys)[number]) => {
    const isPressed = activeDegreeIdx === chord.degreeIdx || (droneOn && latchedDegreeIdx === chord.degreeIdx);
    return (
      <button
        key={chord.degreeIdx}
        type="button"
        className={`gb-strike-pad${isPressed ? " is-pressed" : ""}`}
        aria-label={`Play chord ${chord.degreeIdx + 1}`}
        aria-pressed={isPressed}
        onPointerDown={(e) => {
          e.preventDefault();
          keyDragRef.current = true;
          triggerDegreeStart(chord.degreeIdx);
        }}
        onPointerEnter={() => {
          if (keyDragRef.current && activeDegreeIdx !== chord.degreeIdx) {
            triggerDegreeStart(chord.degreeIdx);
          }
        }}
      >
        <span className="gb-pad-led" aria-hidden="true" />
        <span className="gb-pad-num">{chord.degreeIdx + 1}</span>
        <span className="gb-pad-bind">{chord.key.toUpperCase()}</span>
      </button>
    );
  };

  return (
    <div className="gb-workspace">
      <section
        className={`gb-shell-h${presetPlaying ? " is-preset-locked" : ""}`}
        aria-label="pSynth Horizontal Pocket Synthesizer"
        aria-disabled={presetPlaying}
      >
      <div className="gb-h-grid">
        {/* LEFT COLUMN: Combined Display (Mode + Wave) + Controls/Joystick + MUTE/SFX */}
        <div className="gb-h-col-left">
          {/* Combined top display grid: left = mode changes, right = live wave */}
          <div className="gb-top-display-grid">
            <SevenSegment
              code={activeMode.code}
              label={activeMode.short}
              rootName={rootName}
              scaleType={scaleType}
              voicingLabel={activeVoicing.label}
            />

            <PocketOLED
              modeColor={activeMode.color}
              getTimeDomainData={getTimeDomainData}
            />
          </div>

          {/* Controls row: MODE (-/+) + KEY MODE (KEY / MAJ/MIN) on left, Chord Joystick on right */}
          <div className="gb-left-controls-row">
            <div className="gb-left-btns-stack">
              <div className="gb-ctrl-block">
                <div className="seg-btn-pair">
                  <button
                    type="button"
                    className={`seg-btn${keyPressed["mode-prev"] ? " is-key-pressed" : ""}`}
                    onClick={() => stepMode(-1)}
                    aria-label="Previous mode"
                    title="Previous mode (M then -)"
                  >
                    −
                  </button>
                  <button
                    type="button"
                    className={`seg-btn${keyPressed["mode-next"] ? " is-key-pressed" : ""}`}
                    onClick={() => stepMode(1)}
                    aria-label="Next mode"
                    title="Next mode (M then +)"
                  >
                    +
                  </button>
                </div>
                <span className="gb-ctrl-caption">MODE</span>
              </div>

              <div className="gb-key-mode-row" aria-label="Key and scale controls">
                <div className="gb-key-btns">
                  <button
                    type="button"
                    className={`gb-key-btn${keyPressed["key"] ? " is-key-pressed" : ""}`}
                    onClick={cycleKeyRoot}
                    aria-label="Cycle key"
                    title="Cycle root note (Ctrl + K)"
                  >
                    KEY
                  </button>
                  <button
                    type="button"
                    className={`gb-key-btn is-scale${keyPressed["scale"] ? " is-key-pressed" : ""}`}
                    onClick={toggleScaleType}
                    aria-label="Toggle major or minor"
                    title="Toggle Major / Minor (Ctrl + M)"
                  >
                    MAJ/MIN
                  </button>
                </div>

                <svg
                  className="gb-key-connector"
                  viewBox="0 0 14 55"
                  width="14"
                  height="55"
                  aria-hidden="true"
                >
                  <path
                    d="M 13 42.5 L 1 42.5 M 13 42.5 C 5.5 42.5 8.5 12.5 1 12.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.35"
                    strokeLinecap="round"
                  />
                </svg>

                <span className="gb-ctrl-caption gb-key-mode-lbl">
                  KEY
                  <br />
                  MODE
                </span>
              </div>
            </div>

            {/* Chord Joystick (8 chord types, arrows to move, Shift to center) */}
            <div className="gb-joy-unit">
              <div
                role="group"
                aria-label={`Chord joystick: ${activeVoicing.label}`}
                className={`gb-joy-well${keyPressed["joy"] ? " is-key-pressed" : ""}`}
                title="Arrow keys or drag to pick chord (8 types) • Shift resets to center (TRI)"
                onPointerDown={handleJoyDown}
                onPointerMove={handleJoyMove}
                onPointerUp={handleJoyUp}
                onPointerCancel={handleJoyUp}
                onDoubleClick={resetJoystick}
              >
                <span className={`gb-joy-dot dot-n${joyPos.x === 0 && joyPos.y === -1 ? " is-active" : ""}`} aria-hidden="true" />
                <span className={`gb-joy-dot dot-s${joyPos.x === 0 && joyPos.y === 1 ? " is-active" : ""}`} aria-hidden="true" />
                <span className={`gb-joy-dot dot-w${joyPos.x === -1 && joyPos.y === 0 ? " is-active" : ""}`} aria-hidden="true" />
                <span className={`gb-joy-dot dot-e${joyPos.x === 1 && joyPos.y === 0 ? " is-active" : ""}`} aria-hidden="true" />
                <span className={`gb-joy-dot dot-ne${joyPos.x === 1 && joyPos.y === -1 ? " is-active" : ""}`} aria-hidden="true" />
                <span className={`gb-joy-dot dot-se${joyPos.x === 1 && joyPos.y === 1 ? " is-active" : ""}`} aria-hidden="true" />
                <span className={`gb-joy-dot dot-sw${joyPos.x === -1 && joyPos.y === 1 ? " is-active" : ""}`} aria-hidden="true" />
                <span className={`gb-joy-dot dot-nw${joyPos.x === -1 && joyPos.y === -1 ? " is-active" : ""}`} aria-hidden="true" />
                <div
                  className="gb-joy-cap"
                  style={{
                    transform: `translate(${round(joyPos.x * 22, 1)}px, ${round(joyPos.y * 22, 1)}px)`,
                  }}
                >
                  <span className="gb-joy-dish" />
                </div>
              </div>
              <span className="gb-joy-readout">{activeVoicing.label}</span>
            </div>
          </div>

          {/* Bottom utility pills aligned with strike pad bay */}
          <div className="gb-pill-row" role="group" aria-label="Utility switches">
            <button
              type="button"
              className={`gb-slanted-wrap${muted ? " is-muted" : ""}${keyPressed["mute"] ? " is-key-pressed" : ""}`}
              onClick={handleToggleMute}
              aria-pressed={muted}
              title="Mute output (Key X)"
            >
              <span className="gb-slanted-pill" />
              <span className="gb-slanted-txt">MUTE</span>
            </button>

            <button
              type="button"
              className={`gb-slanted-wrap${sfxEnabled ? " is-sfx" : ""}${keyPressed["sfx"] ? " is-key-pressed" : ""}`}
              onClick={handleToggleSfx}
              aria-pressed={sfxEnabled}
              title="Toggle mechanical click sounds (Key Z)"
            >
              <span className="gb-slanted-pill" />
              <span className="gb-slanted-txt">SFX</span>
            </button>
          </div>
        </div>

        {/* CENTER COLUMN: Big Static Matte OCT & VOL Knobs */}
        <div className="gb-h-col-knobs">
          <StaticRotaryKnob
            label="OCT"
            readout={octaveDef.label}
            value={octaveIndex}
            min={0}
            max={2}
            step={1}
            defaultValue={1}
            ticks={3}
            tickLabels={["LOW", "MID", "HI"]}
            keyPulse={Boolean(keyPressed["oct"])}
            visualAngleOffset={octVisualOffset}
            soundEnabled={sfxEnabled}
            onChange={(next) => {
              setOctVisualOffset(0);
              setOctaveIndex(next);
            }}
          />

          <StaticRotaryKnob
            label="VOL"
            readout={muted ? "MUTE" : `${volume}%`}
            value={volume}
            min={0}
            max={100}
            step={1}
            defaultValue={55}
            ticks={11}
            tickLabels={["0", "5", "10"]}
            muted={muted}
            keyPulse={Boolean(keyPressed["vol"])}
            visualAngleOffset={volVisualOffset}
            soundEnabled={sfxEnabled}
            onChange={(next) => {
              setVolVisualOffset(0);
              setVolume(next);
            }}
          />
        </div>

        {/* RIGHT COLUMN: 8 Tactile Rubber Strike Pads (1–7 chords + 8 HOLD) */}
        <div className="gb-h-col-pads">
          <div className="gb-pad-bay" role="group" aria-label="Chord strike pads">
            <div className="gb-strike-row">{chordKeys.slice(0, 4).map(renderPad)}</div>
            <div className="gb-strike-row">
              {chordKeys.slice(4).map(renderPad)}
              <button
                type="button"
                className={`gb-strike-pad is-hold-pad${droneOn ? " is-pressed" : ""}`}
                aria-label="Toggle chord hold"
                aria-pressed={droneOn}
                title="Latch / hold active chord (Key K)"
                onClick={handleToggleDrone}
              >
                <span className="gb-pad-led" aria-hidden="true" />
                <span className="gb-pad-num gb-pad-hold-txt">HOLD</span>
                <span className="gb-pad-bind">K</span>
              </button>
            </div>
          </div>
        </div>
      </div>
      </section>

      <ExtensionBoard
        pads={extensionPads}
        activeExtIdx={activeExtIdx ?? (droneOn ? latchedExtIdx : null)}
        locked={presetPlaying}
        onPadDown={(idx) => {
          keyDragRef.current = true;
          triggerExtStart(idx);
        }}
        onPadEnter={(idx) => {
          if (keyDragRef.current && activeExtIdx !== idx) {
            triggerExtStart(idx);
          }
        }}
      />

      <PresetPanel
        presets={allPresets}
        selectedId={selectedPresetId}
        isPlaying={presetPlaying}
        isLoading={presetLoading}
        activeChordLabel={presetChordLabel}
        bpm={presetBpm}
        speed={presetSpeed}
        summary={presetSummary}
        error={presetError}
        onSelect={handleSelectPreset}
        onTogglePlay={handleTogglePresetPlay}
        onSpeedChange={handleSpeedChange}
        onImportFile={handleImportMidiFile}
      />

      <p className="gb-hint">
        <strong>A–J</strong> chords &bull; <strong>Q–I</strong> ext pads &bull; <strong>K</strong> hold &bull; <strong>Arrows</strong> joystick (<strong>Shift</strong> center) &bull; <strong>Ctrl+K</strong> key &bull; <strong>Ctrl+M</strong> maj/min &bull; <strong>M/O/V</strong> then <strong>−/+</strong> mode/oct/vol &bull; <strong>X</strong> mute &bull; <strong>Z</strong> sfx
      </p>
    </div>
  );
}
