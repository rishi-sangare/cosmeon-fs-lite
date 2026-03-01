import { useState } from 'react';
import type { CosmeonEvent } from '../../../../shared/types.js';
import { LogCard } from './LogCard';

const STAGE_ICONS: Record<string, string> = {
  CHUNK: '□',
  HASH: '#',
  ENCODE: '⚡',
  PLACE: '◎',
  VERIFY: '✓',
  DONE: '●',
  ROUTE: '⇢',
  XFER: '↗',
  DTN: '⏳',
  IMPACT: '⚠',
  DAMAGE: '✗',
};

const STAGE_DOT_COLORS: Record<string, string> = {
  CHUNK: 'bg-green-500',
  HASH: 'bg-gray-400',
  ENCODE: 'bg-yellow-500',
  PLACE: 'bg-cyan-500',
  VERIFY: 'bg-green-500',
  DONE: 'bg-green-500',
  ROUTE: 'bg-cyan-400',
  XFER: 'bg-violet-500',
  DTN: 'bg-yellow-500',
  IMPACT: 'bg-red-500',
  DAMAGE: 'bg-yellow-500',
};

const STAGE_TEXT_COLORS: Record<string, string> = {
  CHUNK: 'text-green-400',
  HASH: 'text-gray-400',
  ENCODE: 'text-yellow-400',
  PLACE: 'text-cyan-400',
  VERIFY: 'text-green-400',
  DONE: 'text-green-400',
  ROUTE: 'text-cyan-300',
  XFER: 'text-violet-400',
  DTN: 'text-yellow-400',
  IMPACT: 'text-red-400',
  DAMAGE: 'text-yellow-400',
};

function getStageSummary(type: string, events: CosmeonEvent[]): string {
  switch (type) {
    case 'CHUNK': {
      const totalBytes = events.reduce((sum, e) => {
        if ('size' in e) return sum + ((e as any).size ?? 0);
        return sum;
      }, 0);
      const sizeStr = totalBytes > 0
        ? `, ${(totalBytes / 1024).toFixed(0)}KB total`
        : '';
      return `${events.length} data chunks${sizeStr}`;
    }
    case 'HASH':
      return `${events.length} hashes computed`;
    case 'ENCODE':
      return 'Reed-Solomon k=4 m=2';
    case 'PLACE': {
      const uniqueSats = new Set(events.map((e) => (e as any).targetSat)).size;
      return `${events.length} shards across ${uniqueSats} satellite${uniqueSats !== 1 ? 's' : ''}`;
    }
    case 'XFER': {
      const completed = events.filter((e) => 'progress' in e && (e as any).progress >= 1).length;
      const unique = new Set(events.map((e) => `${(e as any).from}-${(e as any).to}-${(e as any).chunkIndex}`)).size;
      return `${completed}/${unique} transfers complete`;
    }
    case 'VERIFY': {
      const matched = events.filter((e) => 'hashMatch' in e && (e as any).hashMatch).length;
      return `${matched}/${events.length} verified`;
    }
    case 'ROUTE':
      return `${events.length} routes planned`;
    case 'DTN':
      return `${events.length} store-and-forward`;
    case 'IMPACT':
      return `${events.length} impact events`;
    case 'DAMAGE':
      return `${events.length} damage reports`;
    case 'DONE':
      return 'pipeline complete';
    default:
      return `${events.length} events`;
  }
}

interface PipelineStageProps {
  type: string;
  events: CosmeonEvent[];
  isActive: boolean;
}

export function PipelineStage({ type, events, isActive }: PipelineStageProps) {
  const [expanded, setExpanded] = useState(false);
  const icon = STAGE_ICONS[type] ?? '?';
  const dotColor = STAGE_DOT_COLORS[type] ?? 'bg-gray-500';
  const textColor = STAGE_TEXT_COLORS[type] ?? 'text-gray-400';
  const summary = getStageSummary(type, events);

  return (
    <div className="w-full">
      <button
        onClick={() => setExpanded(!expanded)}
        className={`
          w-full flex items-center gap-2.5 px-3 py-2 rounded text-left
          transition-all duration-200 cursor-pointer
          ${isActive
            ? 'bg-gray-800/80 border-l-2 border-current ' + textColor
            : 'bg-gray-900/40 border-l-2 border-transparent hover:bg-gray-800/40'
          }
        `}
      >
        {/* Colored dot */}
        <div className={`w-2 h-2 rounded-full shrink-0 ${dotColor} ${isActive ? 'animate-pulse' : ''}`} />

        {/* Icon + name */}
        <span className={`text-[10px] font-mono font-bold ${textColor} shrink-0`}>
          {icon} {type}
        </span>

        {/* Summary */}
        <span className="text-[10px] font-mono text-gray-500 truncate flex-1">
          {summary}
        </span>

        {/* Count badge */}
        <span className="text-[9px] font-mono text-gray-600 bg-gray-800 px-1.5 py-0.5 rounded shrink-0">
          {events.length}
        </span>
      </button>

      {expanded && (
        <div className="ml-5 mt-0.5 space-y-0.5 max-h-48 overflow-y-auto border-l border-gray-800 pl-2">
          {events.map((event, i) => (
            <LogCard key={`${event.type}-${event.ts}-${i}`} event={event} />
          ))}
        </div>
      )}
    </div>
  );
}
