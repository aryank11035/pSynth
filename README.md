# pSynth

A compact horizontal pocket chord synthesizer built with Next.js, TypeScript, and the Web Audio API, inspired by classic DMG-01 hardware and HiChord chord workflows.

## Features

- **6 Sound Modes** (`01`–`06` on the 7-segment display): `SOFT`, `BRIGHT`, `RETRO`, `PURE`, `EMOTIONAL`, `ANGELIC`
- **8 Chord Voicings** via the 8-direction chord joystick: `TRI` (center), `7TH` (↑), `SUS4` (→), `SUS2` (←), `ADD9` (↓), `6TH` (↗), `9TH` (↘), `DIM` (↙)
- **Diatonic Key & Scale**: Cycle root notes (`C`–`B`) and toggle `MAJ` / `MIN` with automatic chord rebuilding
- **Playable 4×2 Strike Pads**: 7 diatonic chord pads + green `HOLD` latch pad (live re-voicing when mode, key, scale, voicing, or octave changes)
- **MIDI Preset Player & `.mid` Import** (`lib/midi.ts`, `comps/PresetPanel.tsx`):
  - Zero-dependency Standard MIDI File (`.mid`) parser using `DataView` (VLQ decoding, running status, multi-tempo maps, Format 0/1 tracks, chord clustering, and chord symbol detection)
  - Built-in preset catalog including original compositions (`Preset 01`–`06`) tailored to each sound mode
  - Drag-and-drop or file-picker `.mid` import with live playback speed slider (`0.5×`–`2.5×`)
  - Hardware controls animate in sync with preset playback (pads, joystick, knobs, and borrowed-chord indicator) while locking manual input
- **Live Waveform Display**: Real-time 60fps HiDPI oscilloscope powered by `AnalyserNode` with rising zero-crossing trigger stabilization
- **Web Audio Engine** (`lib/sound.ts`):
  - Per-note stereo panning (`StereoPannerNode`)
  - Per-chord low-pass filter envelope (`BiquadFilterNode`)
  - Shared subtle vibrato LFO tailored per mode
  - Human-like chord strum staggering, `tanh` soft-clipper (`2x` oversample), bus compressor, and stereo algorithmic reverb
  - Tactile synthesized mechanical click SFX (`MUTE` and `SFX` switches) — zero external audio assets

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `A` – `J` | Trigger chord pads 1–7 |
| `K` | Toggle `HOLD` latch |
| `Space` | Trigger chord pad 1 |
| `Arrow keys` | Move chord joystick (supports diagonals, e.g. `↑` + `→` → `6TH`) |
| `Shift` *(tap)* | Reset chord joystick to center (`TRI`) |
| `Ctrl` + `K` | Cycle root key (`C`–`B`) |
| `Ctrl` + `M` | Toggle `MAJ` / `MIN` |
| `M` then `−` / `+` | Previous / next sound mode |
| `O` then `−` / `+` | Octave down / up (`LOW` / `MID` / `HIGH`) |
| `V` then `−` / `+` | Volume down / up |
| `X` | Toggle `MUTE` |
| `Z` | Toggle mechanical `SFX` clicks |

## Project Structure

```text
app/
  layout.tsx            # Root layout and metadata
  page.tsx              # Entry page rendering PocketSynth
  globals.css           # Hardware-inspired styling and responsive layout
comps/
  PocketSynth.tsx       # Main synthesizer shell and state orchestration
  PocketOLED.tsx        # Real-time 60fps HiDPI oscilloscope canvas
  SevenSegment.tsx      # 7-segment mode, key, scale, and voicing display
  StaticRotaryKnob.tsx  # Accessible rotary knob (drag, wheel, keys, reset)
  ChordJoystick.tsx     # 8-direction chord voicing joystick
  PresetPanel.tsx       # MIDI preset selector, speed slider, and .mid import
hooks/
  usePresetPlayer.ts    # Preset loading, import, loop scheduling, animation
  useSynthKeyboard.ts   # Global keyboard bindings and prefix shortcuts
lib/
  chords.ts             # Pure diatonic chord engine and control mapping
  midi.ts               # Zero-dependency Standard MIDI File (.mid) parser
  presets.ts            # Built-in preset song catalog
  sound.ts              # Web Audio API polyphonic synth and click SFX
tests/
  chords.test.ts        # Unit tests for chord theory and joystick mapping
  midi.test.ts          # Unit tests for VLQ, chord detection, and MIDI parsing
  presets.test.ts       # Catalog integrity and preset asset checks
```

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Testing, Typechecking & Build

```bash
npm test
npm run typecheck
npm run build
npm start
```

## Tech Stack

- **Next.js 16** (App Router, Turbopack)
- **React 19** + **TypeScript**
- **Web Audio API** (zero external audio or MIDI dependencies)
- **Node Test Runner** (`node:test`) for zero-dependency unit tests
