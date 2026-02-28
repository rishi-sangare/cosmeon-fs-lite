import { Link } from 'react-router-dom';
import { useCosmeonStore } from '../store/useCosmeonStore';

const SPEED_PRESETS = [0.1, 0.5, 1, 2, 5, 10];

export function Header() {
  const orbitalTime = useCosmeonStore((s) => s.orbitalTime);
  const orbitalSpeed = useCosmeonStore((s) => s.orbitalSpeed);
  const orbitalPlaying = useCosmeonStore((s) => s.orbitalPlaying);
  const setOrbitalTime = useCosmeonStore((s) => s.setOrbitalTime);
  const setOrbitalSpeed = useCosmeonStore((s) => s.setOrbitalSpeed);
  const setOrbitalPlaying = useCosmeonStore((s) => s.setOrbitalPlaying);
  const playbackSpeed = useCosmeonStore((s) => s.playbackSpeed);
  const playbackPaused = useCosmeonStore((s) => s.playbackPaused);
  const setPlaybackSpeed = useCosmeonStore((s) => s.setPlaybackSpeed);
  const setPlaybackPaused = useCosmeonStore((s) => s.setPlaybackPaused);

  const orbitMinutes = ((orbitalTime % 5400) / 60).toFixed(1);

  return (
    <header className="h-10 bg-header border-b border-border flex items-center px-4 gap-4 text-xs font-mono shrink-0">
      {/* Logo */}
      <div className="flex items-center gap-2">
        <span className="text-cyan-400 font-bold text-sm tracking-wider">COSMEON</span>
        <span className="text-gray-600 text-[10px]">FS-LITE</span>
      </div>

      <div className="w-px h-5 bg-border" />

      {/* Orbital time */}
      <div className="flex items-center gap-2">
        <span className="text-gray-500">ORBIT</span>
        <input
          type="range"
          min={0}
          max={5400}
          step={1}
          value={orbitalTime % 5400}
          onChange={(e) => setOrbitalTime(Number(e.target.value))}
          className="w-24 h-1 accent-cyan-500"
        />
        <span className="text-gray-400 w-14">{orbitMinutes}m</span>
        <button
          onClick={() => setOrbitalPlaying(!orbitalPlaying)}
          className="px-1.5 py-0.5 rounded bg-gray-800 hover:bg-gray-700 text-gray-300"
        >
          {orbitalPlaying ? '⏸' : '▶'}
        </button>
        <select
          value={orbitalSpeed}
          onChange={(e) => setOrbitalSpeed(Number(e.target.value))}
          className="bg-gray-800 text-gray-300 rounded px-1 py-0.5 text-[10px]"
        >
          {[1, 5, 10, 50, 100].map((s) => (
            <option key={s} value={s}>{s}x</option>
          ))}
        </select>
      </div>

      <div className="w-px h-5 bg-border" />

      {/* Playback speed */}
      <div className="flex items-center gap-2">
        <span className="text-gray-500">PLAYBACK</span>
        <button
          onClick={() => setPlaybackPaused(!playbackPaused)}
          className="px-1.5 py-0.5 rounded bg-gray-800 hover:bg-gray-700 text-gray-300"
        >
          {playbackPaused ? '▶' : '⏸'}
        </button>
        {SPEED_PRESETS.map((s) => (
          <button
            key={s}
            onClick={() => setPlaybackSpeed(s)}
            className={`px-1.5 py-0.5 rounded text-[10px] ${
              playbackSpeed === s
                ? 'bg-cyan-900/60 text-cyan-300'
                : 'bg-gray-800 text-gray-500 hover:text-gray-300'
            }`}
          >
            {s}x
          </button>
        ))}
      </div>

      {/* Spacer */}
      <div className="flex-1" />

      {/* Nav */}
      <Link to="/" className="text-gray-500 hover:text-gray-300">Mission</Link>
      <Link to="/details" className="text-gray-500 hover:text-gray-300">Details</Link>
    </header>
  );
}
