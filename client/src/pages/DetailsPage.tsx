import { Header } from '../components/Header';
import { useCosmeonStore } from '../store/useCosmeonStore';
import type { CosmeonEvent } from '../../../shared/types.js';

export function DetailsPage() {
  const events = useCosmeonStore((s) => s.events);
  const satellites = useCosmeonStore((s) => s.satellites);

  const routeEvents = events.filter((e): e is Extract<CosmeonEvent, { type: 'ROUTE' }> => e.type === 'ROUTE');
  const placeEvents = events.filter((e): e is Extract<CosmeonEvent, { type: 'PLACE' }> => e.type === 'PLACE');
  const doneEvents = events.filter((e): e is Extract<CosmeonEvent, { type: 'DONE' }> => e.type === 'DONE');

  return (
    <div className="w-full h-full flex flex-col">
      <Header />
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <h1 className="text-lg font-mono text-cyan-400">Deep Inspection</h1>

        {/* Summary stats */}
        <div className="grid grid-cols-4 gap-3">
          <StatCard label="Total Events" value={events.length} />
          <StatCard label="Routes" value={routeEvents.length} />
          <StatCard label="Placements" value={placeEvents.length} />
          <StatCard label="Completed" value={doneEvents.length} />
        </div>

        {/* Satellite status table */}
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

        {/* Route events table */}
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

        {/* Chunk placement table */}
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
      </div>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="bg-panel rounded border border-border px-3 py-2">
      <div className="text-[10px] font-mono text-gray-500 tracking-wider">{label}</div>
      <div className="text-xl font-mono text-gray-200 mt-0.5">{value}</div>
    </div>
  );
}
