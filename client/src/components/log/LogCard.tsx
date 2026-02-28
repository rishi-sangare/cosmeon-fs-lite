import type { CosmeonEvent } from '../../../../shared/types.js';
import { COLORS } from '../../config/theme';

const borderColors: Record<string, string> = COLORS.log;

function truncHash(hash: string): string {
  return hash ? `${hash.slice(0, 8)}...` : '';
}

export function LogCard({ event }: { event: CosmeonEvent }) {
  const borderColor = borderColors[event.type] ?? '#6b7280';

  return (
    <div
      className="log-card-enter px-3 py-2 mb-1.5 rounded-r text-xs font-mono bg-card"
      style={{ borderLeft: `3px solid ${borderColor}` }}
    >
      {renderContent(event)}
    </div>
  );
}

function renderContent(event: CosmeonEvent) {
  switch (event.type) {
    case 'CHUNK':
      return (
        <div>
          <span className="text-green-400 font-bold">CHUNK</span>
          <span className="text-gray-400 ml-2">
            D{event.chunkIndex + 1} created — {formatBytes(event.sizeBytes)}
          </span>
          <span className="text-gray-600 ml-2">
            ({event.chunkIndex + 1}/{event.totalChunks})
          </span>
        </div>
      );

    case 'HASH':
      return (
        <div>
          <span className="text-gray-400 font-bold">HASH</span>
          <span className="text-gray-500 ml-2">
            {event.variant === 'merkle_root' ? 'Merkle root' : `D${event.chunkIndex + 1}`}:{' '}
            <span className="text-gray-300">{truncHash(event.hash)}</span>
          </span>
        </div>
      );

    case 'ENCODE':
      return (
        <div>
          <span className="text-yellow-400 font-bold">ENCODE</span>
          <span className="text-gray-400 ml-2">
            Reed-Solomon (k={event.k}, m={event.m})
            {event.variant === 'decode' && ' — DECODE'}
            {event.recoveredIndices && ` recovered [${event.recoveredIndices.join(',')}]`}
          </span>
        </div>
      );

    case 'PLACE':
      return (
        <div>
          <span className="text-cyan-400 font-bold">PLACE</span>
          <span className="text-gray-400 ml-2">
            {event.isParity ? 'P' : 'D'}{event.chunkIndex + 1} → {event.targetSat}
          </span>
          <span className="text-gray-600 ml-1">
            (plane {event.plane})
          </span>
        </div>
      );

    case 'ROUTE':
      return (
        <div>
          <span className="text-cyan-300 font-bold">ROUTE</span>
          <span className={`ml-2 px-1.5 py-0.5 rounded text-[10px] font-bold ${
            event.method === 'direct' ? 'bg-cyan-900/50 text-cyan-300' :
            event.method === 'relay' ? 'bg-violet-900/50 text-violet-300' :
            'bg-yellow-900/50 text-yellow-300'
          }`}>
            {event.method.toUpperCase()}
          </span>
          <span className="text-gray-400 ml-2">
            D{event.chunkIndex + 1} | {event.hops} hop{event.hops !== 1 ? 's' : ''} | {event.latencyMs.toFixed(1)}ms
          </span>
          {event.path.length > 2 && (
            <div className="text-gray-600 mt-0.5 pl-2">
              {event.path.join(' → ')}
            </div>
          )}
        </div>
      );

    case 'XFER':
      return (
        <div>
          <span className="text-violet-400 font-bold">XFER</span>
          <span className="text-gray-400 ml-2">
            D{event.chunkIndex + 1}: {event.from} → {event.to}
          </span>
          <span className={`ml-1 text-[10px] ${
            event.hopType === 'ground_sat' ? 'text-cyan-500' : 'text-violet-500'
          }`}>
            [{event.hopType}]
          </span>
          {event.progress < 1 && (
            <div className="mt-1 h-1 bg-gray-800 rounded overflow-hidden">
              <div
                className="h-full bg-violet-500 transition-all duration-200"
                style={{ width: `${event.progress * 100}%` }}
              />
            </div>
          )}
        </div>
      );

    case 'VERIFY':
      return (
        <div>
          <span className="text-green-400 font-bold">VERIFY</span>
          <span className="text-gray-400 ml-2">
            D{event.chunkIndex + 1} @ {event.node}
          </span>
          <span className={`ml-1 ${event.hashMatch ? 'text-green-400' : 'text-red-400'}`}>
            {event.hashMatch ? '✓' : '✗'}
          </span>
        </div>
      );

    case 'IMPACT':
      return (
        <div className="pulse-red rounded">
          <span className="text-red-400 font-bold">⚠ IMPACT</span>
          <span className="text-red-300 ml-2">{event.event}</span>
          <div className="text-gray-400 mt-0.5">{event.description}</div>
          <div className="text-red-400 mt-0.5">
            Affected: {event.affectedSats.join(', ')}
          </div>
        </div>
      );

    case 'DAMAGE':
      return (
        <div>
          <span className="text-yellow-400 font-bold">DAMAGE</span>
          <span className="text-gray-400 ml-2">
            {event.sat} — {event.chunksLost} chunks lost, {event.chunksRecoverable} recoverable
          </span>
        </div>
      );

    case 'DTN':
      return (
        <div>
          <span className="text-yellow-400 font-bold">DTN</span>
          <span className="text-gray-400 ml-2">
            D{event.chunkIndex + 1} waiting at {event.carrier}
          </span>
          <span className="text-yellow-500 ml-1">
            [{event.method}]
          </span>
        </div>
      );

    case 'DONE':
      return (
        <div className="bg-green-950/20 rounded px-1 py-0.5">
          <span className="text-green-400 font-bold">✓ DONE</span>
          <span className="text-gray-300 ml-2">
            {event.variant} complete — {event.totalChunks} chunks, {event.durationMs.toFixed(0)}ms
          </span>
        </div>
      );

    default:
      return (
        <div>
          <span className="text-gray-500">{(event as any).type}</span>
        </div>
      );
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
