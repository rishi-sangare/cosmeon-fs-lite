import { useMemo } from 'react';
import type { CosmeonEvent } from '../../../../shared/types.js';
import { PhaseGroup } from './PhaseGroup';
import { PipelineConnector } from './PipelineConnector';

// Classify event types into phases
const UPLOAD_TYPES = new Set(['CHUNK', 'HASH', 'ENCODE', 'PLACE']);
const FAILURE_TYPES = new Set(['IMPACT', 'DAMAGE']);
const DOWNLOAD_TYPES = new Set(['ROUTE', 'DTN']);
// XFER can appear in both upload and download — classified contextually below
// VERIFY and DONE can appear in either upload or download phase

interface PipelineFlowProps {
  events: CosmeonEvent[];
}

interface PhaseData {
  phase: string;
  eventsByType: Record<string, CosmeonEvent[]>;
}

export function PipelineFlow({ events }: PipelineFlowProps) {
  const { phases, activeType } = useMemo(() => {
    const upload: Record<string, CosmeonEvent[]> = {};
    const failure: Record<string, CosmeonEvent[]> = {};
    const download: Record<string, CosmeonEvent[]> = {};

    let seenFailure = false;
    let lastType: string | null = null;

    for (const event of events) {
      lastType = event.type;

      if (FAILURE_TYPES.has(event.type)) {
        seenFailure = true;
        (failure[event.type] ??= []).push(event);
      } else if (DOWNLOAD_TYPES.has(event.type)) {
        (download[event.type] ??= []).push(event);
      } else if (UPLOAD_TYPES.has(event.type)) {
        (upload[event.type] ??= []).push(event);
      } else if (event.type === 'XFER') {
        // XFER goes to download if we've seen download/failure events, otherwise upload
        if (Object.keys(download).length > 0 || seenFailure) {
          (download[event.type] ??= []).push(event);
        } else {
          (upload[event.type] ??= []).push(event);
        }
      } else if (event.type === 'VERIFY' || event.type === 'DONE') {
        // VERIFY/DONE go to download phase if we've seen download events, otherwise upload
        if (Object.keys(download).length > 0 || seenFailure) {
          (download[event.type] ??= []).push(event);
        } else {
          (upload[event.type] ??= []).push(event);
        }
      }
    }

    const phases: PhaseData[] = [];
    if (Object.keys(upload).length > 0) {
      phases.push({ phase: 'UPLOAD', eventsByType: upload });
    }
    if (Object.keys(failure).length > 0) {
      phases.push({ phase: 'FAILURE', eventsByType: failure });
    }
    if (Object.keys(download).length > 0) {
      phases.push({ phase: 'DOWNLOAD', eventsByType: download });
    }

    return { phases, activeType: lastType };
  }, [events]);

  if (phases.length === 0) return null;

  return (
    <div className="space-y-0">
      {phases.map((p, i) => (
        <div key={p.phase}>
          {i > 0 && <PipelineConnector />}
          <PhaseGroup
            phase={p.phase}
            eventsByType={p.eventsByType}
            activeType={activeType}
          />
        </div>
      ))}
    </div>
  );
}
