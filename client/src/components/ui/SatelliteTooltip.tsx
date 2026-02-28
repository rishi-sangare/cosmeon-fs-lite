import { Html } from '@react-three/drei';
import { useCosmeonStore } from '../../store/useCosmeonStore';
import { SATELLITES, NUM_PLANES, planeRaanOffset, satellitePositionKm } from '../../config/constellation';
import { SCENE_SCALE, COLORS } from '../../config/theme';

export function SatelliteTooltip() {
  const hoveredSatId = useCosmeonStore((s) => s.hoveredSatId);
  const orbitalTime = useCosmeonStore((s) => s.orbitalTime);
  const satellites = useCosmeonStore((s) => s.satellites);
  const satChunks = useCosmeonStore((s) => s.satChunks);

  if (!hoveredSatId) return null;

  const satDef = SATELLITES.find((s) => s.id === hoveredSatId);
  if (!satDef) return null;

  const satState = satellites.find((s) => s.id === hoveredSatId);
  const status = satState?.status ?? 'online';
  const statusColor = COLORS.sat[status] ?? COLORS.sat.online;

  const raan = planeRaanOffset(satDef.plane, NUM_PLANES);
  const pos = satellitePositionKm(orbitalTime, satDef.phase, satDef.inclination, satDef.radius, satDef.period, raan);
  const chunks = satChunks[hoveredSatId] ?? 0;

  return (
    <Html
      position={[
        pos.x * SCENE_SCALE,
        pos.y * SCENE_SCALE + 0.08,
        pos.z * SCENE_SCALE,
      ]}
      center
      style={{ pointerEvents: 'none' }}
    >
      <div className="bg-gray-900/95 border border-gray-700 rounded px-3 py-2 text-xs font-mono shadow-lg backdrop-blur-sm min-w-[140px]">
        <div className="flex items-center gap-2 mb-1">
          <div
            className="w-2 h-2 rounded-full"
            style={{ backgroundColor: statusColor }}
          />
          <span className="text-white font-bold">{satDef.name}</span>
          <span className="text-gray-500 text-[10px]">{satDef.id}</span>
        </div>
        <div className="text-gray-400 space-y-0.5">
          <div>Plane {satDef.plane} | Status: <span style={{ color: statusColor }}>{status}</span></div>
          <div>Chunks stored: <span className="text-cyan-400">{chunks}</span></div>
        </div>
      </div>
    </Html>
  );
}
