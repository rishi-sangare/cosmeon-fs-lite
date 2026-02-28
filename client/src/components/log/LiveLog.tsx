import { useRef, useEffect } from 'react';
import { useCosmeonStore } from '../../store/useCosmeonStore';
import { LogCard } from './LogCard';

export function LiveLog() {
  const events = useCosmeonStore((s) => s.events);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [events.length]);

  return (
    <div className="h-full flex flex-col bg-panel">
      {/* Header */}
      <div className="px-3 py-1.5 border-b border-border flex items-center justify-between shrink-0">
        <span className="text-[10px] font-mono text-gray-500 tracking-wider">ALGORITHM LOG</span>
        <span className="text-[10px] font-mono text-gray-600">{events.length}</span>
      </div>
      {/* Scrollable log */}
      <div className="flex-1 overflow-y-auto log-panel px-1 py-1">
        {events.length === 0 && (
          <div className="text-gray-600 text-xs font-mono px-3 py-4 text-center">
            Select a scenario to begin...
          </div>
        )}
        {events.map((event, i) => (
          <LogCard key={`${event.type}-${event.ts}-${i}`} event={event} />
        ))}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
