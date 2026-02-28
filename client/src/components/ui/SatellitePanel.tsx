import { useEffect } from 'react';
import { useCosmeonStore } from '../../store/useCosmeonStore';
import { SATELLITES, NUM_PLANES, planeRaanOffset, satellitePositionKm, EARTH_RADIUS_KM } from '../../config/constellation';
import { COLORS } from '../../config/theme';
import type { CosmeonEvent } from '../../../../shared/types.js';

export function SatellitePanel() {
  const selectedSatId = useCosmeonStore((s) => s.selectedSatId);
  const setSelectedSatId = useCosmeonStore((s) => s.setSelectedSatId);
  const satellites = useCosmeonStore((s) => s.satellites);
  const satChunks = useCosmeonStore((s) => s.satChunks);
  const events = useCosmeonStore((s) => s.events);
  const orbitalTime = useCosmeonStore((s) => s.orbitalTime);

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

  // Live position
  const raan = planeRaanOffset(satDef.plane, NUM_PLANES);
  const pos = satellitePositionKm(orbitalTime, satDef.phase, satDef.inclination, satDef.radius, satDef.period, raan);
  const alt = Math.sqrt(pos.x ** 2 + pos.y ** 2 + pos.z ** 2) - EARTH_RADIUS_KM;
  const lat = Math.asin(pos.z / (alt + EARTH_RADIUS_KM)) * (180 / Math.PI);
  const lon = Math.atan2(pos.y, pos.x) * (180 / Math.PI);
  const speed = (2 * Math.PI * satDef.radius) / satDef.period; // km/s

  // Get PLACE events for this satellite
  const placeEvents = events.filter(
    (e) => e.type === 'PLACE' && e.targetSat === selectedSatId
  ) as Extract<CosmeonEvent, { type: 'PLACE' }>[];

  // Get ALL events involving this satellite
  const satEvents = events.filter((e) => {
    if (e.type === 'PLACE') return e.targetSat === selectedSatId;
    if (e.type === 'XFER') return e.from === selectedSatId || e.to === selectedSatId;
    if (e.type === 'VERIFY') return e.node === selectedSatId;
    if (e.type === 'IMPACT') return e.affectedSats.includes(selectedSatId);
    if (e.type === 'DAMAGE') return e.sat === selectedSatId;
    return false;
  });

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
          <span style={{ color: statusColor }} className="font-bold">{status.toUpperCase()}</span>
        </div>

        {/* Live Position */}
        <div className="space-y-1">
          <div className="text-gray-500 text-[10px] tracking-wider">LIVE POSITION</div>
          <div className="text-gray-400 space-y-0.5">
            <div>Lat: <span className="text-gray-300">{lat.toFixed(2)}°</span></div>
            <div>Lon: <span className="text-gray-300">{lon.toFixed(2)}°</span></div>
            <div>Alt: <span className="text-gray-300">{alt.toFixed(0)} km</span></div>
            <div>Speed: <span className="text-gray-300">{speed.toFixed(2)} km/s</span></div>
          </div>
        </div>

        {/* Orbital */}
        <div className="space-y-1">
          <div className="text-gray-500 text-[10px] tracking-wider">ORBITAL PARAMS</div>
          <div className="text-gray-400 space-y-0.5">
            <div>ID: <span className="text-gray-300">{satDef.id}</span></div>
            <div>Plane: <span className="text-gray-300">{satDef.plane}</span></div>
            <div>Period: <span className="text-gray-300">{(satDef.period / 60).toFixed(0)} min</span></div>
          </div>
        </div>

        {/* Chunk Distribution Grid */}
        <div className="space-y-1">
          <div className="text-gray-500 text-[10px] tracking-wider">CHUNK STORAGE ({chunks})</div>
          {placeEvents.length > 0 ? (
            <div className="flex flex-wrap gap-1">
              {placeEvents.map((e, i) => (
                <div
                  key={i}
                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                    e.isParity
                      ? 'bg-yellow-900/40 text-yellow-400'
                      : 'bg-green-900/40 text-green-400'
                  }`}
                  title={`Chunk ${e.chunkIndex} (${e.isParity ? 'Parity' : 'Data'})`}
                >
                  {e.isParity ? 'P' : 'D'}{e.chunkIndex + 1}
                </div>
              ))}
            </div>
          ) : (
            <div className="text-gray-600">No chunks stored</div>
          )}
        </div>

        {/* Full Operation History */}
        {satEvents.length > 0 && (
          <div className="space-y-1">
            <div className="text-gray-500 text-[10px] tracking-wider">EVENT HISTORY ({satEvents.length})</div>
            <div className="space-y-0.5 max-h-60 overflow-y-auto">
              {satEvents.map((e, i) => (
                <div key={i} className="text-[10px] pl-2 border-l border-gray-700 flex items-center gap-1.5">
                  <span
                    className="font-bold shrink-0"
                    style={{ color: COLORS.log[e.type] ?? '#9ca3af' }}
                  >
                    {e.type}
                  </span>
                  <span className="text-gray-500 truncate">
                    {formatEventDetail(e)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function formatEventDetail(e: CosmeonEvent): string {
  switch (e.type) {
    case 'PLACE': return `D${e.chunkIndex + 1} ${e.isParity ? '(parity)' : '(data)'}`;
    case 'XFER': return `D${e.chunkIndex + 1}: ${e.from} → ${e.to} (${(e.progress * 100).toFixed(0)}%)`;
    case 'VERIFY': return `D${e.chunkIndex + 1}: ${e.hashMatch ? 'OK' : 'FAIL'}`;
    case 'IMPACT': return e.description;
    case 'DAMAGE': return `${e.chunksLost} lost, ${e.chunksRecoverable} recoverable`;
    default: return '';
  }
}
