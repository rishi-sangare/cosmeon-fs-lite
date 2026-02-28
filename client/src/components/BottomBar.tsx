import { useState, useRef } from 'react';
import { useCosmeonStore } from '../store/useCosmeonStore';
import { getPlayer } from '../hooks/useEventStream';
import { SATELLITES } from '../config/constellation';
import type { UploadedFile } from '../store/useCosmeonStore';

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
  const clearSatChunks = useCosmeonStore((s) => s.clearSatChunks);
  const setSatellites = useCosmeonStore((s) => s.setSatellites);
  const events = useCosmeonStore((s) => s.events);
  const addUploadedFile = useCosmeonStore((s) => s.addUploadedFile);
  const isUploading = useCosmeonStore((s) => s.isUploading);
  const setIsUploading = useCosmeonStore((s) => s.setIsUploading);
  const setFileDrawerOpen = useCosmeonStore((s) => s.setFileDrawerOpen);
  const uploadedFiles = useCosmeonStore((s) => s.uploadedFiles);
  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function runScenario(scenarioId: string) {
    setLoading(true);
    setActiveScenario(scenarioId);
    clearEvents();
    clearTransfers();
    clearSatChunks();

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

  async function handleFileUpload(file: File) {
    setIsUploading(true);
    setLoading(true);
    setActiveScenario('upload');
    clearEvents();
    clearTransfers();
    clearSatChunks();

    setSatellites(SATELLITES.map((s) => ({
      id: s.id,
      name: s.name,
      plane: s.plane,
      status: 'online' as const,
      position: { x: 0, y: 0, z: 0 },
    })));

    try {
      const formData = new FormData();
      formData.append('file', file, file.name);
      formData.append('scenarioId', 'golden_path');

      const res = await fetch('/api/scenario', {
        method: 'POST',
        body: formData,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      const chunkCount = data.events?.filter((e: any) => e.type === 'CHUNK').length ?? 0;
      addUploadedFile({
        fileId: data.fileId,
        name: file.name,
        size: file.size,
        chunkCount,
        timestamp: Date.now(),
        status: 'stored',
      });

      // Auto-open file drawer
      setFileDrawerOpen(true);

      const player = getPlayer();
      if (player) {
        player.clear();
        player.load(data.events);
        player.resume();
      }
    } catch (err) {
      console.error('[COSMEON] Upload error:', err);
    } finally {
      setLoading(false);
      setIsUploading(false);
    }
  }

  return (
    <div className="h-9 bg-header border-t border-border flex items-center px-4 gap-3 text-xs font-mono shrink-0">
      {/* Upload button */}
      <button
        onClick={() => fileInputRef.current?.click()}
        disabled={loading}
        className="px-2 py-0.5 rounded bg-cyan-900/50 text-cyan-400 hover:bg-cyan-800/50 hover:text-cyan-300 transition-colors disabled:opacity-50"
      >
        Upload
      </button>
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFileUpload(file);
          e.target.value = '';
        }}
      />

      {uploadedFiles.length > 0 && (
        <button
          onClick={() => setFileDrawerOpen(true)}
          className="px-2 py-0.5 rounded bg-gray-800/50 text-gray-400 hover:text-gray-300 transition-colors"
        >
          Files ({uploadedFiles.length})
        </button>
      )}

      <div className="w-px h-4 bg-gray-700" />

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
