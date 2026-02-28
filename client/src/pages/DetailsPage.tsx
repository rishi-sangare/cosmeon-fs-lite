import { Header } from '../components/Header';
import { useCosmeonStore } from '../store/useCosmeonStore';
import { SATELLITES, NUM_PLANES, planeRaanOffset, satellitePositionKm, EARTH_RADIUS_KM } from '../config/constellation';
import { COLORS } from '../config/theme';
import type { CosmeonEvent } from '../../../shared/types.js';

export function DetailsPage() {
  const events = useCosmeonStore((s) => s.events);
  const satellites = useCosmeonStore((s) => s.satellites);
  const satChunks = useCosmeonStore((s) => s.satChunks);
  const orbitalTime = useCosmeonStore((s) => s.orbitalTime);
  const uploadedFiles = useCosmeonStore((s) => s.uploadedFiles);
  const animationPlaying = useCosmeonStore((s) => s.animationPlaying);

  const routeEvents = events.filter((e): e is Extract<CosmeonEvent, { type: 'ROUTE' }> => e.type === 'ROUTE');
  const placeEvents = events.filter((e): e is Extract<CosmeonEvent, { type: 'PLACE' }> => e.type === 'PLACE');
  const doneEvents = events.filter((e): e is Extract<CosmeonEvent, { type: 'DONE' }> => e.type === 'DONE');
  const xferEvents = events.filter((e): e is Extract<CosmeonEvent, { type: 'XFER' }> => e.type === 'XFER');
  const verifyEvents = events.filter((e): e is Extract<CosmeonEvent, { type: 'VERIFY' }> => e.type === 'VERIFY');

  const onlineCount = satellites.filter((s) => s.status === 'online').length;
  const offlineCount = satellites.filter((s) => s.status !== 'online').length;
  const activeXfers = xferEvents.filter((e) => e.progress > 0 && e.progress < 1).length;
  const totalChunks = Object.values(satChunks).reduce((a, b) => a + b, 0);

  return (
    <div className="w-full h-full flex flex-col">
      <Header />
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <h1 className="text-lg font-mono text-cyan-400">Deep Inspection</h1>

        {/* Summary Stats Bar */}
        <div className="grid grid-cols-6 gap-3">
          <StatCard label="Total Files" value={uploadedFiles.length} />
          <StatCard label="Total Chunks" value={totalChunks} />
          <StatCard label="Nodes Online" value={onlineCount} color="text-green-400" />
          <StatCard label="Nodes Offline" value={offlineCount} color="text-red-400" />
          <StatCard label="Events" value={events.length} />
          <StatCard label="Completed" value={doneEvents.length} />
        </div>

        {/* Satellite status table (existing) */}
        <div className="bg-panel rounded border border-border">
          <div className="px-3 py-2 border-b border-border text-[10px] font-mono text-gray-500 tracking-wider">
            SATELLITE STATUS
          </div>
          <table className="w-full text-xs font-mono">
            <thead>
              <tr className="text-gray-500 border-b border-border">
                <th className="px-3 py-1.5 text-left">ID</th>
                <th className="px-3 py-1.5 text-left">Name</th>
                <th className="px-3 py-1.5 text-left">Plane</th>
                <th className="px-3 py-1.5 text-left">Status</th>
              </tr>
            </thead>
            <tbody>
              {satellites.map((sat) => (
                <tr key={sat.id} className="border-b border-border/50">
                  <td className="px-3 py-1 text-gray-400">{sat.id}</td>
                  <td className="px-3 py-1 text-gray-300">{sat.name}</td>
                  <td className="px-3 py-1 text-gray-400">P{sat.plane}</td>
                  <td className="px-3 py-1">
                    <span className={
                      sat.status === 'online' ? 'text-green-400' :
                      sat.status === 'offline' ? 'text-red-400' :
                      'text-yellow-400'
                    }>
                      {sat.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Live Satellite Positions Table */}
        <div className="bg-panel rounded border border-border">
          <div className="px-3 py-2 border-b border-border text-[10px] font-mono text-gray-500 tracking-wider">
            LIVE SATELLITE POSITIONS
          </div>
          <table className="w-full text-xs font-mono">
            <thead>
              <tr className="text-gray-500 border-b border-border">
                <th className="px-3 py-1.5 text-left">Name</th>
                <th className="px-3 py-1.5 text-left">Status</th>
                <th className="px-3 py-1.5 text-right">Lat</th>
                <th className="px-3 py-1.5 text-right">Lon</th>
                <th className="px-3 py-1.5 text-right">Alt (km)</th>
                <th className="px-3 py-1.5 text-right">Speed (km/s)</th>
              </tr>
            </thead>
            <tbody>
              {SATELLITES.map((satDef) => {
                const raan = planeRaanOffset(satDef.plane, NUM_PLANES);
                const p = satellitePositionKm(orbitalTime, satDef.phase, satDef.inclination, satDef.radius, satDef.period, raan);
                const r = Math.sqrt(p.x ** 2 + p.y ** 2 + p.z ** 2);
                const alt = r - EARTH_RADIUS_KM;
                const lat = Math.asin(p.z / r) * (180 / Math.PI);
                const lon = Math.atan2(p.y, p.x) * (180 / Math.PI);
                const speed = (2 * Math.PI * satDef.radius) / satDef.period;
                const satState = satellites.find((s) => s.id === satDef.id);
                const status = satState?.status ?? 'online';
                return (
                  <tr key={satDef.id} className="border-b border-border/50">
                    <td className="px-3 py-1 text-gray-300">{satDef.name}</td>
                    <td className="px-3 py-1">
                      <span className={
                        status === 'online' ? 'text-green-400' :
                        status === 'offline' ? 'text-red-400' :
                        'text-yellow-400'
                      }>
                        {status}
                      </span>
                    </td>
                    <td className="px-3 py-1 text-gray-400 text-right">{lat.toFixed(2)}°</td>
                    <td className="px-3 py-1 text-gray-400 text-right">{lon.toFixed(2)}°</td>
                    <td className="px-3 py-1 text-gray-400 text-right">{alt.toFixed(0)}</td>
                    <td className="px-3 py-1 text-gray-400 text-right">{speed.toFixed(2)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Chunk Distribution Matrix */}
        {placeEvents.length > 0 && (
          <div className="bg-panel rounded border border-border">
            <div className="px-3 py-2 border-b border-border text-[10px] font-mono text-gray-500 tracking-wider">
              CHUNK DISTRIBUTION MATRIX
            </div>
            <div className="p-3">
              <div className="grid gap-2">
                {SATELLITES.map((satDef) => {
                  const satPlaces = placeEvents.filter((e) => e.targetSat === satDef.id);
                  const storedCount = satChunks[satDef.id] ?? 0;
                  return (
                    <div key={satDef.id} className="flex items-center gap-2">
                      <span className="text-gray-400 text-xs font-mono w-20 shrink-0">{satDef.name}</span>
                      <div className="flex gap-1 flex-wrap flex-1">
                        {satPlaces.map((e, i) => (
                          <div
                            key={i}
                            className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                              e.isParity
                                ? 'bg-yellow-900/40 text-yellow-400'
                                : 'bg-green-900/40 text-green-400'
                            }`}
                          >
                            {e.isParity ? 'P' : 'D'}{e.chunkIndex + 1}
                          </div>
                        ))}
                      </div>
                      <span className="text-gray-600 text-[10px] font-mono shrink-0">
                        {storedCount} chunks
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="flex gap-4 mt-3 text-[10px] font-mono text-gray-500">
                <span><span className="inline-block w-2 h-2 rounded bg-green-900/60 mr-1" />Data</span>
                <span><span className="inline-block w-2 h-2 rounded bg-yellow-900/60 mr-1" />Parity</span>
              </div>
            </div>
          </div>
        )}

        {/* Routing decisions table (existing) */}
        {routeEvents.length > 0 && (
          <div className="bg-panel rounded border border-border">
            <div className="px-3 py-2 border-b border-border text-[10px] font-mono text-gray-500 tracking-wider">
              ROUTING DECISIONS
            </div>
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="text-gray-500 border-b border-border">
                  <th className="px-3 py-1.5 text-left">Chunk</th>
                  <th className="px-3 py-1.5 text-left">Method</th>
                  <th className="px-3 py-1.5 text-left">Hops</th>
                  <th className="px-3 py-1.5 text-left">Latency</th>
                  <th className="px-3 py-1.5 text-left">Path</th>
                </tr>
              </thead>
              <tbody>
                {routeEvents.map((r, i) => (
                  <tr key={i} className="border-b border-border/50">
                    <td className="px-3 py-1 text-gray-300">D{r.chunkIndex + 1}</td>
                    <td className="px-3 py-1">
                      <span className={
                        r.method === 'direct' ? 'text-cyan-400' :
                        r.method === 'relay' ? 'text-violet-400' :
                        'text-yellow-400'
                      }>
                        {r.method}
                      </span>
                    </td>
                    <td className="px-3 py-1 text-gray-400">{r.hops}</td>
                    <td className="px-3 py-1 text-gray-400">{r.latencyMs.toFixed(1)}ms</td>
                    <td className="px-3 py-1 text-gray-500">{r.path.join(' → ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Chunk placement table (existing) */}
        {placeEvents.length > 0 && (
          <div className="bg-panel rounded border border-border">
            <div className="px-3 py-2 border-b border-border text-[10px] font-mono text-gray-500 tracking-wider">
              CHUNK PLACEMENT (Consistent Hashing)
            </div>
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="text-gray-500 border-b border-border">
                  <th className="px-3 py-1.5 text-left">Chunk</th>
                  <th className="px-3 py-1.5 text-left">Type</th>
                  <th className="px-3 py-1.5 text-left">Target</th>
                  <th className="px-3 py-1.5 text-left">Plane</th>
                </tr>
              </thead>
              <tbody>
                {placeEvents.map((p, i) => (
                  <tr key={i} className="border-b border-border/50">
                    <td className="px-3 py-1 text-gray-300">
                      {p.isParity ? 'P' : 'D'}{p.chunkIndex + 1}
                    </td>
                    <td className="px-3 py-1">
                      <span className={p.isParity ? 'text-yellow-400' : 'text-green-400'}>
                        {p.isParity ? 'Parity' : 'Data'}
                      </span>
                    </td>
                    <td className="px-3 py-1 text-cyan-400">{p.targetSat}</td>
                    <td className="px-3 py-1 text-gray-400">P{p.plane}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Operation Timeline */}
        {events.length > 0 && (
          <div className="bg-panel rounded border border-border">
            <div className="px-3 py-2 border-b border-border text-[10px] font-mono text-gray-500 tracking-wider">
              OPERATION TIMELINE
            </div>
            <div className="p-3 overflow-x-auto">
              {(() => {
                const maxTs = Math.max(...events.map((e) => e.ts), 1);
                const satIds = SATELLITES.map((s) => s.id);
                const satEventsMap: Record<string, CosmeonEvent[]> = {};
                for (const sid of satIds) {
                  satEventsMap[sid] = events.filter((e) => {
                    if (e.type === 'PLACE') return e.targetSat === sid;
                    if (e.type === 'XFER') return e.from === sid || e.to === sid;
                    if (e.type === 'VERIFY') return e.node === sid;
                    if (e.type === 'IMPACT') return e.affectedSats.includes(sid);
                    return false;
                  });
                }
                return (
                  <div className="space-y-1" style={{ minWidth: '600px' }}>
                    {satIds.map((sid) => {
                      const satDef = SATELLITES.find((s) => s.id === sid);
                      const evts = satEventsMap[sid];
                      return (
                        <div key={sid} className="flex items-center gap-2">
                          <span className="text-gray-400 text-[10px] font-mono w-16 shrink-0">
                            {satDef?.name ?? sid}
                          </span>
                          <div className="flex-1 h-4 bg-gray-800/50 rounded relative">
                            {evts.map((e, i) => {
                              const left = (e.ts / maxTs) * 100;
                              const color = COLORS.log[e.type] ?? '#9ca3af';
                              return (
                                <div
                                  key={i}
                                  className="absolute top-0.5 w-1.5 h-3 rounded-sm"
                                  style={{
                                    left: `${Math.min(left, 99)}%`,
                                    backgroundColor: color,
                                    opacity: 0.8,
                                  }}
                                  title={`${e.type} @ ts=${e.ts}`}
                                />
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          </div>
        )}

        {/* Live Event Feed */}
        <div className="bg-panel rounded border border-border">
          <div className="px-3 py-2 border-b border-border text-[10px] font-mono text-gray-500 tracking-wider flex items-center justify-between">
            <span>LIVE EVENT FEED</span>
            {animationPlaying && (
              <span className="text-cyan-400 animate-pulse">LIVE</span>
            )}
          </div>
          <div className="max-h-64 overflow-y-auto">
            {events.length === 0 ? (
              <div className="px-3 py-4 text-gray-600 text-xs font-mono text-center">
                No events yet. Upload a file or select a scenario.
              </div>
            ) : (
              events.slice(-50).reverse().map((e, i) => (
                <div key={i} className="px-3 py-1 border-b border-border/30 flex items-center gap-2 text-[10px] font-mono">
                  <span className="text-gray-600 w-12 shrink-0 text-right">{e.ts}ms</span>
                  <span
                    className="font-bold w-12 shrink-0"
                    style={{ color: COLORS.log[e.type] ?? '#9ca3af' }}
                  >
                    {e.type}
                  </span>
                  <span className="text-gray-500 truncate">
                    {formatEventSummary(e)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, color }: { label: string; value: number; color?: string }) {
  return (
    <div className="bg-panel rounded border border-border px-3 py-2">
      <div className="text-[10px] font-mono text-gray-500 tracking-wider">{label}</div>
      <div className={`text-xl font-mono mt-0.5 ${color ?? 'text-gray-200'}`}>{value}</div>
    </div>
  );
}

function formatEventSummary(e: CosmeonEvent): string {
  switch (e.type) {
    case 'CHUNK': return `Chunk ${e.chunkIndex + 1}/${e.totalChunks} (${e.sizeBytes}B)`;
    case 'HASH': return `${e.variant ?? 'chunk'} #${e.chunkIndex}`;
    case 'ENCODE': return `${e.variant ?? 'encode'} k=${e.k} m=${e.m}`;
    case 'PLACE': return `${e.isParity ? 'P' : 'D'}${e.chunkIndex + 1} → ${e.targetSat}`;
    case 'XFER': return `D${e.chunkIndex + 1}: ${e.from} → ${e.to} (${(e.progress * 100).toFixed(0)}%)`;
    case 'VERIFY': return `D${e.chunkIndex + 1} @ ${e.node}: ${e.hashMatch ? 'OK' : 'FAIL'}`;
    case 'ROUTE': return `D${e.chunkIndex + 1} via ${e.method} (${e.hops} hops)`;
    case 'IMPACT': return e.description;
    case 'DAMAGE': return `${e.sat}: ${e.chunksLost} lost`;
    case 'DONE': return `${e.variant} complete (${e.totalChunks} chunks)`;
    case 'DTN': return `D${e.chunkIndex + 1} via ${e.method} on ${e.carrier}`;
    default: return '';
  }
}
