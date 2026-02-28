import { useEffect } from 'react';
import { useCosmeonStore } from '../../store/useCosmeonStore';
import { SATELLITES } from '../../config/constellation';
import { COLORS } from '../../config/theme';

export function SatellitePanel() {
  const selectedSatId = useCosmeonStore((s) => s.selectedSatId);
  const setSelectedSatId = useCosmeonStore((s) => s.setSelectedSatId);
  const satellites = useCosmeonStore((s) => s.satellites);
  const satChunks = useCosmeonStore((s) => s.satChunks);
  const events = useCosmeonStore((s) => s.events);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedSatId(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [setSelectedSatId]);

  if (!selectedSatId) return null;

  const satDef = SATELLITES.find((s) => s.id === selectedSatId);
  if (!satDef) return null;

  const satState = satellites.find((s) => s.id === selectedSatId);
  const status = satState?.status ?? 'online';
  const statusColor = COLORS.sat[status] ?? COLORS.sat.online;
  const chunks = satChunks[selectedSatId] ?? 0;

  // Get PLACE events for this satellite
  const placeEvents = events.filter(
    (e) => e.type === 'PLACE' && e.targetSat === selectedSatId
  );

  // Get XFER events involving this satellite
  const xferEvents = events.filter(
    (e) => e.type === 'XFER' && (e.from === selectedSatId || e.to === selectedSatId)
  );

  return (
    <div className="absolute right-0 top-0 bottom-0 w-72 bg-gray-900/95 border-l border-gray-700 backdrop-blur-sm z-10 flex flex-col">
      {/* Header */}
      <div className="px-4 py-3 border-b border-gray-700 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div
            className="w-3 h-3 rounded-full"
            style={{ backgroundColor: statusColor }}
          />
          <span className="text-white font-mono font-bold text-sm">{satDef.name}</span>
        </div>
        <button
          onClick={() => setSelectedSatId(null)}
          className="text-gray-500 hover:text-white text-lg leading-none"
        >
          ×
        </button>
      </div>

      {/* Details */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4 text-xs font-mono">
        {/* Status */}
        <div className="space-y-1">
          <div className="text-gray-500 text-[10px] tracking-wider">STATUS</div>
          <div className="flex items-center gap-2">
            <span style={{ color: statusColor }} className="font-bold">{status.toUpperCase()}</span>
          </div>
        </div>

        {/* Orbital */}
        <div className="space-y-1">
          <div className="text-gray-500 text-[10px] tracking-wider">ORBITAL PARAMS</div>
          <div className="text-gray-400 space-y-0.5">
            <div>ID: <span className="text-gray-300">{satDef.id}</span></div>
            <div>Plane: <span className="text-gray-300">{satDef.plane}</span></div>
            <div>Altitude: <span className="text-gray-300">{satDef.radius - 6371} km</span></div>
            <div>Period: <span className="text-gray-300">{(satDef.period / 60).toFixed(0)} min</span></div>
          </div>
        </div>

        {/* Storage */}
        <div className="space-y-1">
          <div className="text-gray-500 text-[10px] tracking-wider">STORAGE</div>
          <div className="text-cyan-400">{chunks} chunks stored</div>
          {placeEvents.length > 0 && (
            <div className="space-y-1 mt-1">
              {placeEvents.map((e, i) => (
                <div key={i} className="text-gray-500 pl-2 border-l border-gray-700">
                  {e.type === 'PLACE' && (
                    <span>{e.isParity ? 'P' : 'D'}{e.chunkIndex + 1}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Transfer history */}
        {xferEvents.length > 0 && (
          <div className="space-y-1">
            <div className="text-gray-500 text-[10px] tracking-wider">TRANSFERS</div>
            <div className="space-y-1">
              {xferEvents.slice(-8).map((e, i) => (
                <div key={i} className="text-gray-500 pl-2 border-l border-violet-700/50">
                  {e.type === 'XFER' && (
                    <span className="text-violet-400">
                      D{e.chunkIndex + 1}: {e.from} → {e.to}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
