"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PresetEntry } from "@/comps/PresetPanel";
import {
  clamp,
  matchMidiChordToControls,
  ROOT_KEYS,
  type JoyPos,
  type ScaleType,
} from "@/lib/chords";
import { detectMidiKey, parseMidi, type ParsedMidiData } from "@/lib/midi";
import { PRESET_SONGS } from "@/lib/presets";
import { playSwitchClick, playToggleClick, VOICE_MODES, type ChordEngine } from "@/lib/sound";

export type PressedControlId =
  | "mode-prev"
  | "mode-next"
  | "key"
  | "scale"
  | "oct"
  | "vol"
  | "mute"
  | "sfx"
  | "joy";

export interface UsePresetPlayerOptions {
  sfxEnabled: boolean;
  rootName: string;
  scaleType: ScaleType;
  octaveOffset: number;
  modeIndex: number;
  getEngine: () => ChordEngine;
  releaseEngineChord: () => void;
  flashControl: (id: PressedControlId, ms?: number) => void;
  setActiveDegreeIdx: (idx: number | null) => void;
  setJoyPos: React.Dispatch<React.SetStateAction<JoyPos>>;
  setOctVisualOffset: (angle: number) => void;
  setVolVisualOffset: (angle: number) => void;
  setKeyRootIndex: (idx: number) => void;
  setScaleType: (scale: ScaleType) => void;
  setModeIndex: (idx: number) => void;
  setOctaveIndex: (idx: number) => void;
  onBeforePlay: () => void;
}

/**
 * Manages built-in MIDI presets, user-imported .mid files, playback speed,
 * looping chord scheduling, and synchronized hardware control animations.
 */
export function usePresetPlayer({
  sfxEnabled,
  rootName,
  scaleType,
  octaveOffset,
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
}: UsePresetPlayerOptions) {
  const [importedPresets, setImportedPresets] = useState<PresetEntry[]>([]);
  const [selectedPresetId, setSelectedPresetId] = useState<string>("");
  const [presetLoading, setPresetLoading] = useState<boolean>(false);
  const [presetPlaying, setPresetPlaying] = useState<boolean>(false);
  const [presetChordLabel, setPresetChordLabel] = useState<string>("");
  const [presetBpm, setPresetBpm] = useState<number | null>(null);
  const [presetSpeed, setPresetSpeed] = useState<number>(1);
  const [presetSummary, setPresetSummary] = useState<string | null>(null);
  const [presetError, setPresetError] = useState<string | null>(null);

  const presetSpeedRef = useRef<number>(1);
  const parsedMidiRef = useRef<ParsedMidiData | null>(null);
  const importedMidiCacheRef = useRef<Map<string, ParsedMidiData>>(new Map());
  const presetTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const presetPlayingRef = useRef<boolean>(false);

  const octaveOffsetRef = useRef<number>(octaveOffset);
  const rootNameRef = useRef<string>(rootName);
  const scaleTypeRef = useRef<ScaleType>(scaleType);
  const modeIndexRef = useRef<number>(modeIndex);
  const baseKeyRef = useRef<string>(rootName);
  const baseScaleRef = useRef<ScaleType>(scaleType);
  octaveOffsetRef.current = octaveOffset;
  rootNameRef.current = rootName;
  scaleTypeRef.current = scaleType;
  modeIndexRef.current = modeIndex;

  const allPresets = useMemo<PresetEntry[]>(
    () => [...PRESET_SONGS, ...importedPresets],
    [importedPresets]
  );

  const clearPresetTimers = useCallback(() => {
    presetTimersRef.current.forEach((t) => clearTimeout(t));
    presetTimersRef.current = [];
  }, []);

  const stopPreset = useCallback(
    (releaseAudio = true) => {
      const wasPlaying = presetPlayingRef.current;
      clearPresetTimers();
      presetPlayingRef.current = false;
      setPresetPlaying(false);
      setPresetChordLabel("");
      setActiveDegreeIdx(null);
      setOctVisualOffset(0);
      setVolVisualOffset(0);
      setJoyPos({ x: 0, y: 0 });
      if (wasPlaying && scaleTypeRef.current !== baseScaleRef.current) {
        scaleTypeRef.current = baseScaleRef.current;
        setScaleType(baseScaleRef.current);
      }
      if (releaseAudio) {
        releaseEngineChord();
      }
    },
    [
      clearPresetTimers,
      releaseEngineChord,
      setActiveDegreeIdx,
      setJoyPos,
      setOctVisualOffset,
      setScaleType,
      setVolVisualOffset,
    ]
  );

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

          const baseKey = baseKeyRef.current;
          const baseScale = baseScaleRef.current;
          const { padIdx, joy, borrowed, octAngle } = matchMidiChordToControls(
            step,
            baseKey,
            baseScale
          );
          setActiveDegreeIdx(padIdx);
          setJoyPos((prev) => {
            if (prev.x !== joy.x || prev.y !== joy.y) {
              flashControl("joy", 180);
            }
            return joy;
          });
          // Keep displayed SCL in sync whenever the MAJ/MIN button animates for a borrowed chord
          const targetScale: ScaleType = borrowed
            ? baseScale === "MAJ"
              ? "MIN"
              : "MAJ"
            : baseScale;
          if (targetScale !== scaleTypeRef.current) {
            scaleTypeRef.current = targetScale;
            setScaleType(targetScale);
            flashControl("scale", 220);
          }
          setOctVisualOffset(octAngle);
          setVolVisualOffset(20);
          flashControl("vol", 150);
          flashControl("oct", 150);

          eng.triggerChord(step.midis.map((m) => clamp(m + shift, 24, 108)));
        }, startMs);
        presetTimersRef.current.push(startTimer);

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
    [
      clearPresetTimers,
      flashControl,
      getEngine,
      setActiveDegreeIdx,
      setJoyPos,
      setOctVisualOffset,
      setScaleType,
      setVolVisualOffset,
    ]
  );

  const handleSpeedChange = useCallback(
    (nextSpeed: number) => {
      const clamped = clamp(nextSpeed, 0.5, 2.5);
      presetSpeedRef.current = clamped;
      setPresetSpeed(clamped);
      if (presetPlayingRef.current && parsedMidiRef.current) {
        schedulePresetLoop(parsedMidiRef.current);
      }
    },
    [schedulePresetLoop]
  );

  const applyPresetHardwareHints = useCallback(
    (song: PresetEntry) => {
      if (song.key) {
        const targetKeyIdx = (ROOT_KEYS as readonly string[]).indexOf(song.key);
        if (targetKeyIdx !== -1) {
          baseKeyRef.current = song.key;
          if (song.key !== rootNameRef.current) {
            rootNameRef.current = song.key;
            setKeyRootIndex(targetKeyIdx);
            flashControl("key", 180);
          }
        }
      }
      if (song.scale === "MAJ" || song.scale === "MIN") {
        baseScaleRef.current = song.scale;
        if (song.scale !== scaleTypeRef.current) {
          scaleTypeRef.current = song.scale;
          setScaleType(song.scale);
          flashControl("scale", 180);
        }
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
    [flashControl, setKeyRootIndex, setModeIndex, setOctaveIndex, setScaleType]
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
        const parsed = parseMidi(buf);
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
        const parsed = parseMidi(buf);
        if (!parsed.steps.length) {
          throw new Error("No playable notes found in MIDI");
        }

        const cleanTitle =
          file.name
            .replace(/\.(midi?|MID|MIDI)$/i, "")
            .replace(/[_-]+/g, " ")
            .trim() || "Imported MIDI";

        const detected = detectMidiKey(parsed.steps);

        const id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const entry: PresetEntry = {
          id,
          title: cleanTitle,
          bpm: parsed.bpm,
          key: detected.key,
          scale: detected.scale,
          summary: `${parsed.steps.length} steps · ${detected.key} ${detected.scale} · ${Math.round(parsed.loopDurationSec)}s`,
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
          err instanceof Error && err.message ? err.message : "Could not read MIDI file"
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
    onBeforePlay();
    await getEngine().setHold(false);
    presetPlayingRef.current = true;
    setPresetPlaying(true);
    schedulePresetLoop(midi);
  }, [getEngine, onBeforePlay, schedulePresetLoop, sfxEnabled, stopPreset]);

  useEffect(() => {
    return () => {
      clearPresetTimers();
      presetPlayingRef.current = false;
    };
  }, [clearPresetTimers]);

  return {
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
  };
}
