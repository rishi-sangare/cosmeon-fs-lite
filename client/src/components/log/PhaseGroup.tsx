import type { CosmeonEvent } from '../../../../shared/types.js';
import { PipelineStage } from './PipelineStage';

const PHASE_STYLES: Record<string, { border: string; header: string; bg: string }> = {
  UPLOAD: {
    border: 'border-green-500/20',
    header: 'text-green-400',
    bg: 'bg-green-950/10',
  },
  FAILURE: {
    border: 'border-red-500/20',
    header: 'text-red-400',
    bg: 'bg-red-950/10',
  },
  DOWNLOAD: {
    border: 'border-cyan-500/20',
    header: 'text-cyan-400',
    bg: 'bg-cyan-950/10',
  },
};

interface PhaseGroupProps {
  phase: string;
  eventsByType: Record<string, CosmeonEvent[]>;
  activeType: string | null;
}

// Define stage order per phase
const STAGE_ORDER: Record<string, string[]> = {
  UPLOAD: ['CHUNK', 'HASH', 'ENCODE', 'PLACE', 'XFER', 'VERIFY', 'DONE'],
  FAILURE: ['IMPACT', 'DAMAGE'],
  DOWNLOAD: ['ROUTE', 'XFER', 'VERIFY', 'DTN', 'DONE'],
};

export function PhaseGroup({ phase, eventsByType, activeType }: PhaseGroupProps) {
  const style = PHASE_STYLES[phase] ?? PHASE_STYLES.UPLOAD;
  const stageOrder = STAGE_ORDER[phase] ?? Object.keys(eventsByType);

  const stages = stageOrder.filter((type) => eventsByType[type]?.length > 0);
  if (stages.length === 0) return null;

  return (
    <div className={`rounded border ${style.border} ${style.bg} p-2 animate-in fade-in duration-300`}>
      {/* Phase header */}
      <div className={`text-[10px] font-mono font-bold tracking-widest ${style.header} mb-2`}>
        {phase}
      </div>

      {/* Vertical stage cards */}
      <div className="space-y-0">
        {stages.map((type, i) => (
          <div key={type}>
            {i > 0 && (
              <div className="pl-5">
                <div className="w-px h-3 bg-gray-700" />
              </div>
            )}
            <PipelineStage
              type={type}
              events={eventsByType[type]}
              isActive={activeType === type}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
