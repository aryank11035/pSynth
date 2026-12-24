"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ChordJoystick from "@/comps/ChordJoystick";
import PocketOLED from "@/comps/PocketOLED";
import PresetPanel from "@/comps/PresetPanel";
import SevenSegment from "@/comps/SevenSegment";
import StaticRotaryKnob from "@/comps/StaticRotaryKnob";
import { usePresetPlayer, type PressedControlId } from "@/hooks/usePresetPlayer";
import { KEY_BINDINGS, useSynthKeyboard } from "@/hooks/useSynthKeyboard";
import {
  buildDiatonicChord,
  CHORD_VOICINGS,
  clamp,
  joystickToVoicingIndex,
  OCTAVE_LEVELS,
  ROOT_KEYS,
  type JoyPos,
  type ScaleType,
} from "@/lib/chords";
import {
  createChordEngine,
  playKnobClick,
  playSwitchClick,
  playToggleClick,
  VOICE_MODES,
  type ChordEngine,
} from "@/lib/sound";

export default function PocketSynth() {
  const [modeIndex, setModeIndex] = useState<number>(5); // Default 06 ANGELIC
  const [keyRootIndex, setKeyRootIndex] = useState<number>(0); // C
  const [scaleType, setScaleType] = useState<ScaleType>("MAJ");
  const [joyPos, setJoyPos] = useState<JoyPos>({ x: 0, y: 0 });
  const [octaveIndex, setOctaveIndex] = useState<number>(1); // 0=LOW, 1=MID, 2=HIGH
  const [volume, setVolume] = useState<number>(60);
  const [muted, setMuted] = useState<boolean>(false);
  const [droneOn, setDroneOn] = useState<boolean>(false);
  const [sfxEnabled, setSfxEnabled] = useState<boolean>(true);
  const [activeDegreeIdx, setActiveDegreeIdx] = useState<number | null>(null);
  const [latchedDegreeIdx, setLatchedDegreeIdx] = useState<number | null>(null);
  const [octVisualOffset, setOctVisualOffset] = useState<number>(0);
  const [volVisualOffset, setVolVisualOffset] = useState<number>(0);

  const activeDegreeIdxRef = useRef<number | null>(null);
  const latchedDegreeIdxRef = useRef<number | null>(null);
  const droneOnRef = useRef<boolean>(false);
  activeDegreeIdxRef.current = activeDegreeIdx;
  latchedDegreeIdxRef.current = latchedDegreeIdx;
  droneOnRef.current = droneOn;

  const [keyPressed, setKeyPressed] = useState<Partial<Record<PressedControlId, boolean>>>({});
  const pulseTimersRef = useRef<Partial<Record<PressedControlId, ReturnType<typeof setTimeout>>>>({});
  const keyDragRef = useRef<boolean>(false);
  const engineRef = useRef<ChordEngine | null>(null);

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

  const activeMode = VOICE_MODES[modeIndex] ?? VOICE_MODES[0];
  const rootName = ROOT_KEYS[keyRootIndex];
  const octaveDef = OCTAVE_LEVELS[octaveIndex] ?? OCTAVE_LEVELS[1];
  const voicingIndex = joystickToVoicingIndex(joyPos.x, joyPos.y);
  const activeVoicing = CHORD_VOICINGS[voicingIndex] ?? CHORD_VOICINGS[0];

  const chordKeys = useMemo(() => {
    return Array.from({ length: 7 }, (_, idx) => ({
      ...buildDiatonicChord(rootName, scaleType, idx, octaveDef.offset, activeVoicing.id),
      key: KEY_BINDINGS[idx],
    }));
  }, [activeVoicing.id, octaveDef.offset, rootName, scaleType]);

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

  const releaseEngineChord = useCallback(() => {
    engineRef.current?.releaseChord();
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

  const onBeforePlay = useCallback(() => {
    setDroneOn(false);
    setLatchedDegreeIdx(null);
  }, []);

  const {
    allPresets,
    selectedPresetId,
    presetLoading,
    presetPlaying,
    presetPlayingRef,
    presetChordLabel,
    presetBpm,
    presetSpeed,
    presetSummary,
    presetError,
    handleSelectPreset,
    handleImportMidiFile,
    handleTogglePresetPlay,
    handleSpeedChange,
  } = usePresetPlayer({
    sfxEnabled,
    rootName,
    scaleType,
    octaveOffset: octaveDef.offset,
    modeIndex,
    getEngine,
    releaseEngineChord,
    flashControl,
    setActiveDegreeIdx,
    setJoyPos,
    setOctVisualOffset,
    setVolVisualOffset,
    setKeyRootIndex,
    setScaleType,
    setModeIndex,
    setOctaveIndex,
    onBeforePlay,
  });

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

  const triggerDegreeStart = useCallback(
    async (idx: number) => {
      if (presetPlayingRef.current) return;
      const chord = chordKeys[idx];
      if (!chord) return;
      if (sfxEnabled) playSwitchClick();
      setActiveDegreeIdx(idx);
      setLatchedDegreeIdx(idx);
      await getEngine().triggerChord(chord.midis);
    },
    [chordKeys, getEngine, presetPlayingRef, sfxEnabled]
  );

  const triggerDegreeEnd = useCallback(() => {
    if (presetPlayingRef.current) return;
    setActiveDegreeIdx(null);
    if (!droneOn) {
      setLatchedDegreeIdx(null);
    }
    engineRef.current?.releaseChord();
  }, [droneOn, presetPlayingRef]);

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

  const prevChordKeysRef = useRef(chordKeys);

  // Re-voice live whenever Key, Scale, Joystick Voicing, or Octave changes
  // while a strike pad is actively pressed OR HOLD is latched.
  useEffect(() => {
    if (prevChordKeysRef.current === chordKeys) return;
    prevChordKeysRef.current = chordKeys;
    if (presetPlayingRef.current) return;
    const liveIdx =
      activeDegreeIdxRef.current ?? (droneOnRef.current ? latchedDegreeIdxRef.current : null);
    if (liveIdx === null) return;
    const chord = chordKeys[liveIdx];
    if (chord) {
      engineRef.current?.triggerChord(chord.midis);
    }
  }, [chordKeys, presetPlayingRef]);

  const handleToggleDrone = useCallback(async () => {
    const next = !droneOn;
    if (sfxEnabled) playToggleClick(next);
    setDroneOn(next);
    const eng = getEngine();
    await eng.setHold(next);
    if (next) {
      const idx = latchedDegreeIdx ?? 0;
      setLatchedDegreeIdx(idx);
      await eng.triggerChord(chordKeys[idx].midis);
    } else {
      setLatchedDegreeIdx(null);
    }
  }, [chordKeys, droneOn, getEngine, latchedDegreeIdx, sfxEnabled]);

  const handleToggleMute = useCallback(() => {
    const next = !muted;
    if (sfxEnabled) playToggleClick(!next);
    setMuted(next);
  }, [muted, sfxEnabled]);

  const handleToggleSfx = useCallback(() => {
    if (!sfxEnabled) playSwitchClick();
    setSfxEnabled((s) => !s);
  }, [sfxEnabled]);

  useSynthKeyboard({
    chordKeys,
    sfxEnabled,
    presetPlayingRef,
    flashControl,
    stepMode,
    cycleKeyRoot,
    toggleScaleType,
    setJoystickPos,
    resetJoystick,
    setOctaveIndex,
    setVolume,
    handleToggleMute,
    handleToggleSfx,
    handleToggleDrone,
    triggerDegreeStart,
    triggerDegreeEnd,
    setActiveDegreeIdx,
    setLatchedDegreeIdx,
    getEngine,
  });

  const renderPad = (chord: (typeof chordKeys)[number]) => {
    const isPressed =
      activeDegreeIdx === chord.degreeIdx || (droneOn && latchedDegreeIdx === chord.degreeIdx);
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
          <div className="gb-h-col-left">
            <div className="gb-top-display-grid">
              <SevenSegment
                code={activeMode.code}
                label={activeMode.short}
                rootName={rootName}
                scaleType={scaleType}
                voicingLabel={activeVoicing.label}
              />

              <PocketOLED modeColor={activeMode.color} getTimeDomainData={getTimeDomainData} />
            </div>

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

              <ChordJoystick
                joyPos={joyPos}
                voicingLabel={activeVoicing.label}
                keyPulse={Boolean(keyPressed["joy"])}
                soundEnabled={sfxEnabled}
                onChange={setJoyPos}
                onReset={resetJoystick}
              />
            </div>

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
        <strong>A–J</strong> chords &bull; <strong>K</strong> hold &bull; <strong>Arrows</strong> joystick (<strong>Shift</strong> center) &bull; <strong>Ctrl+K</strong> key &bull; <strong>Ctrl+M</strong> maj/min &bull; <strong>M/O/V</strong> then <strong>−/+</strong> mode/oct/vol &bull; <strong>X</strong> mute &bull; <strong>Z</strong> sfx
      </p>
    </div>
  );
}
