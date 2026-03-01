import { useState, useRef } from 'react';
import { useCosmeonStore } from '../store/useCosmeonStore';
import { getPlayer, enqueueAnimation } from '../hooks/useEventStream';
import { SATELLITES } from '../config/constellation';
import type { UploadedFile } from '../store/useCosmeonStore';

const SCENARIOS = [
  { id: 'golden_path',        label: 'Golden Path',     color: 'text-green-400',  desc: 'All satellites online, all links active' },
  { id: 'partial_eclipse',    label: 'Eclipse',          color: 'text-yellow-400', desc: '2 satellites lose power in Earth\'s shadow' },
  { id: 'solar_flare',        label: 'Solar Flare',      color: 'text-red-400',    desc: 'Solar flare disables 2 satellites' },
  { id: 'cascade_failure',    label: 'Cascade',          color: 'text-red-500',    desc: 'Cascading hardware failure across planes' },
  { id: 'orbital_shift',      label: 'Orbital Shift',    color: 'text-violet-400', desc: 'Orbital correction changes ISL topology' },
  { id: 'data_mule',          label: 'Data Mule',        color: 'text-cyan-400',   desc: 'Most satellites out of range' },
  { id: 'satellite_recovery', label: 'Recovery',          color: 'text-emerald-400', desc: 'Random offline satellite reboots and comes back online', isRecovery: true },
];

export function BottomBar() {
  const activeScenario = useCosmeonStore((s) => s.activeScenario);
  const setActiveScenario = useCosmeonStore((s) => s.setActiveScenario);
  const clearEvents = useCosmeonStore((s) => s.clearEvents);
  const clearTransfers = useCosmeonStore((s) => s.clearTransfers);
  const clearSatChunks = useCosmeonStore((s) => s.clearSatChunks);
  const setSatellites = useCosmeonStore((s) => s.setSatellites);
  const updateSatStatus = useCosmeonStore((s) => s.updateSatStatus);
  const events = useCosmeonStore((s) => s.events);
  const addUploadedFile = useCosmeonStore((s) => s.addUploadedFile);
  const animationPlaying = useCosmeonStore((s) => s.animationPlaying);
  const setAnimationPlaying = useCosmeonStore((s) => s.setAnimationPlaying);
  const setFileDrawerOpen = useCosmeonStore((s) => s.setFileDrawerOpen);
  const uploadedFiles = useCosmeonStore((s) => s.uploadedFiles);
  const resetAllFileStatuses = useCosmeonStore((s) => s.resetAllFileStatuses);
  const [loading, setLoading] = useState(false);
  const [scenarioDesc, setScenarioDesc] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const busy = loading || animationPlaying;

  async function applyScenario(scenarioId: string) {
    setLoading(true);

    const scenarioDef = SCENARIOS.find((s) => s.id === scenarioId);
    const isRecovery = !!(scenarioDef as any)?.isRecovery;

    // For non-recovery scenarios, reset all sats to online first
    if (!isRecovery) {
      setSatellites(SATELLITES.map((s) => ({
        id: s.id,
        name: s.name,
        plane: s.plane,
        status: 'online' as const,
        position: { x: 0, y: 0, z: 0 },
      })));
    }

    try {
      const res = await fetch('/api/scenario/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scenarioId }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      setActiveScenario(scenarioId);

      // Reset all file statuses back to 'stored' so they're selectable again
      resetAllFileStatuses();

      if (isRecovery) {
        // Recovery: bring one sat back online in the 3D view
        if (data.recoveredNode) {
          updateSatStatus(data.recoveredNode, 'online');
          setScenarioDesc(`Recovery: ${data.recoveredNode} is back online`);
        } else {
          setScenarioDesc('Recovery: No offline satellites to recover');
        }
      } else {
        // Normal scenario: mark affected sats offline
        for (const satId of data.affectedNodes) {
          updateSatStatus(satId, 'offline');
        }
        setScenarioDesc(scenarioDef ? `${scenarioDef.label}: ${scenarioDef.desc}` : null);
      }
    } catch (err) {
      console.error('[COSMEON] Scenario apply error:', err);
    } finally {
      setLoading(false);
    }
  }

  async function handleFileUpload(file: File) {
    setLoading(true);
    clearEvents();
    clearTransfers();
    clearSatChunks();

    try {
      const formData = new FormData();
      formData.append('file', file, file.name);

      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      const chunkCount = data.events?.filter((e: any) => e.type === 'CHUNK').length ?? 0;
      addUploadedFile({
        uploadId: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        fileId: data.fileId,
        name: file.name,
        size: file.size,
        chunkCount,
        timestamp: Date.now(),
        status: 'stored',
      });

      // Auto-open file drawer
      setFileDrawerOpen(true);

      // Enqueue animation
      enqueueAnimation(data.events);
    } catch (err) {
      console.error('[COSMEON] Upload error:', err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="h-9 bg-header border-t border-border flex items-center px-4 gap-3 text-xs font-mono shrink-0">
      {/* Upload button */}
      <button
        onClick={() => fileInputRef.current?.click()}
        disabled={busy}
        className="px-2 py-0.5 rounded bg-cyan-900/50 text-cyan-400 hover:bg-cyan-800/50 hover:text-cyan-300 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
      >
        Upload
      </button>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={async (e) => {
          const fileList = e.target.files;
          if (!fileList || fileList.length === 0) return;
          for (let i = 0; i < fileList.length; i++) {
            await handleFileUpload(fileList[i]);
          }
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
          onClick={() => applyScenario(s.id)}
          disabled={busy}
          className={`px-2 py-0.5 rounded transition-colors ${
            activeScenario === s.id
              ? `bg-gray-700 ${s.color} font-bold ring-1 ring-current/30`
              : 'bg-gray-800/50 text-gray-500 hover:text-gray-300 hover:bg-gray-800'
          } ${busy ? 'opacity-40 cursor-not-allowed' : ''}`}
        >
          {s.label}
        </button>
      ))}

      <div className="flex-1" />

      {/* Scenario description */}
      {scenarioDesc && (
        <span className="text-gray-500 truncate max-w-[300px]" title={scenarioDesc}>
          {scenarioDesc}
        </span>
      )}

      {/* Status indicators */}
      <span className="text-gray-600">
        {events.length} events
      </span>
      {animationPlaying && (
        <span className="text-cyan-400 animate-pulse">Playing...</span>
      )}
      {loading && (
        <span className="text-cyan-400 animate-pulse">Loading...</span>
      )}
    </div>
  );
}
