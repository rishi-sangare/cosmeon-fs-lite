import { useRef, useEffect, useState } from 'react';
import { useCosmeonStore } from '../../store/useCosmeonStore';
import { PipelineFlow } from './PipelineFlow';
import { LogCard } from './LogCard';

export function LiveLog() {
  const events = useCosmeonStore((s) => s.events);
  const bottomRef = useRef<HTMLDivElement>(null);
  const [showRawLog, setShowRawLog] = useState(false);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [events.length]);

  return (
    <div className="h-full flex flex-col bg-panel">
      {/* Header */}
      <div className="px-3 py-1.5 border-b border-border flex items-center justify-between shrink-0">
        <span className="text-[10px] font-mono text-gray-500 tracking-wider">PIPELINE</span>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowRawLog(!showRawLog)}
            className={`text-[9px] font-mono px-1.5 py-0.5 rounded transition-colors ${
              showRawLog ? 'bg-gray-700 text-gray-300' : 'text-gray-600 hover:text-gray-400'
            }`}
          >
            {showRawLog ? 'FLOW' : 'RAW'}
          </button>
          <span className="text-[10px] font-mono text-gray-600">{events.length}</span>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto log-panel px-2 py-2">
        {events.length === 0 && (
          <div className="text-gray-600 text-xs font-mono px-3 py-4 text-center">
            Select a scenario or upload a file to begin...
          </div>
        )}

        {events.length > 0 && !showRawLog && (
          <PipelineFlow events={events} />
        )}

        {events.length > 0 && showRawLog && (
          <div className="space-y-0.5">
            {events.map((event, i) => (
              <LogCard key={`${event.type}-${event.ts}-${i}`} event={event} />
            ))}
          </div>
        )}

        <div ref={bottomRef} />
      </div>
    </div>
  );
}
