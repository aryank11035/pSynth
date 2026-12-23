import PocketSynth from "@/comps/PocketSynth";

export default function Home() {
  return (
    <main className="gb-stage">
      <PocketSynth />
      <p className="gb-hint">
        <strong>A–J</strong> chords &bull; <strong>K</strong> hold &bull; <strong>Arrows</strong> joystick (<strong>Shift</strong> center) &bull; <strong>Ctrl+K</strong> key &bull; <strong>Ctrl+M</strong> maj/min &bull; <strong>M/O/V</strong> then <strong>−/+</strong> mode/oct/vol &bull; <strong>X</strong> mute &bull; <strong>Z</strong> sfx
      </p>
    </main>
  );
}
