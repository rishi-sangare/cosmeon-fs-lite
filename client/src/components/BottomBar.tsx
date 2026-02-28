import { useState } from 'react';
import { useCosmeonStore } from '../store/useCosmeonStore';
import { getPlayer } from '../hooks/useEventStream';
import { SATELLITES } from '../config/constellation';

const SCENARIOS = [
  { id: 'golden_path',     label: 'Golden Path',     color: 'text-green-400' },
  { id: 'partial_eclipse', label: 'Eclipse',          color: 'text-yellow-400' },
  { id: 'solar_flare',     label: 'Solar Flare',      color: 'text-red-400' },
  { id: 'cascade_failure', label: 'Cascade',          color: 'text-red-500' },
  { id: 'orbital_shift',   label: 'Orbital Shift',    color: 'text-violet-400' },
  { id: 'data_mule',       label: 'Data Mule',        color: 'text-cyan-400' },
];

export function BottomBar() {
  const activeScenario = useCosmeonStore((s) => s.activeScenario);
  const setActiveScenario = useCosmeonStore((s) => s.setActiveScenario);
  const clearEvents = useCosmeonStore((s) => s.clearEvents);
  const clearTransfers = useCosmeonStore((s) => s.clearTransfers);
  const setSatellites = useCosmeonStore((s) => s.setSatellites);
  const events = useCosmeonStore((s) => s.events);
  const [loading, setLoading] = useState(false);

  async function runScenario(scenarioId: string) {
    setLoading(true);
    setActiveScenario(scenarioId);
    clearEvents();
    clearTransfers();

    // Initialize satellite state
    setSatellites(SATELLITES.map((s) => ({
      id: s.id,
      name: s.name,
      plane: s.plane,
      status: 'online' as const,
      position: { x: 0, y: 0, z: 0 },
    })));

    try {
      // Create a sample file for the simulation
      const sampleContent = `COSMEON demo payload — scenario: ${scenarioId}\n` +
        'This file demonstrates orbital file distribution, erasure coding, and relay routing.\n' +
        `Timestamp: ${Date.now()}\n` +
        'x'.repeat(1024 * 256); // ~256KB to get multiple chunks
      const blob = new Blob([sampleContent], { type: 'application/octet-stream' });
      const formData = new FormData();
      formData.append('scenarioId', scenarioId);
      formData.append('file', blob, 'demo-payload.bin');
      const res = await fetch('/api/scenario', {
        method: 'POST',
        body: formData,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      console.log(`[COSMEON] Scenario ${scenarioId}: ${data.events.length} events`);

      // Feed events to the playback engine
      const player = getPlayer();
      if (player) {
        player.clear();
        player.load(data.events);
        player.resume();
      }
    } catch (err) {
      console.error('[COSMEON] Scenario error:', err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="h-9 bg-header border-t border-border flex items-center px-4 gap-3 text-xs font-mono shrink-0">
      {/* Scenario buttons */}
      <span className="text-gray-600">SCENARIO</span>
      {SCENARIOS.map((s) => (
        <button
          key={s.id}
          onClick={() => runScenario(s.id)}
          disabled={loading}
          className={`px-2 py-0.5 rounded transition-colors ${
            activeScenario === s.id
              ? `bg-gray-700 ${s.color} font-bold`
              : 'bg-gray-800/50 text-gray-500 hover:text-gray-300 hover:bg-gray-800'
          } ${loading ? 'opacity-50 cursor-not-allowed' : ''}`}
        >
          {s.label}
        </button>
      ))}

      <div className="flex-1" />

      {/* Status indicators */}
      <span className="text-gray-600">
        {events.length} events
      </span>
      {loading && (
        <span className="text-cyan-400 animate-pulse">Running...</span>
      )}
    </div>
  );
}
