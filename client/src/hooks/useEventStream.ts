import { useEffect, useRef } from 'react';
import { useCosmeonStore } from '../store/useCosmeonStore';
import { EventPlayer } from '../engine/EventPlayer';
import type { CosmeonEvent } from '../../../shared/types.js';

/** Singleton player accessible from components */
let _player: EventPlayer | null = null;
export function getPlayer(): EventPlayer | null { return _player; }

export function useEventStream() {
  const rafRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);

  const addEvent = useCosmeonStore((s) => s.addEvent);
  const startTransfer = useCosmeonStore((s) => s.startTransfer);
  const updateTransfer = useCosmeonStore((s) => s.updateTransfer);
  const endTransfer = useCosmeonStore((s) => s.endTransfer);
  const updateSatStatus = useCosmeonStore((s) => s.updateSatStatus);

  useEffect(() => {
    const player = new EventPlayer((event: CosmeonEvent) => {
      handleEvent(event);
    });
    _player = player;

    lastTimeRef.current = performance.now();
    const animate = (time: number) => {
      const delta = (time - lastTimeRef.current) / 1000;
      lastTimeRef.current = time;

      const speed = useCosmeonStore.getState().playbackSpeed;
      const paused = useCosmeonStore.getState().playbackPaused;
      player.setSpeed(speed);
      if (paused) player.pause();
      else player.resume();

      player.tick(delta);
      rafRef.current = requestAnimationFrame(animate);
    };
    rafRef.current = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafRef.current);
      _player = null;
    };
  }, []);

  function handleEvent(event: CosmeonEvent) {
    addEvent(event);

    if (event.type === 'XFER') {
      const transferId = `xfer-${event.chunkIndex}-${event.from}-${event.to}`;
      const existing = useCosmeonStore.getState().transfers.find((t) => t.id === transferId);

      if (event.progress >= 1) {
        endTransfer(transferId);
      } else if (!existing) {
        // First time seeing this transfer — create particle regardless of progress value
        startTransfer({
          id: transferId,
          active: true,
          fromId: event.from,
          toId: event.to,
          chunkIndex: event.chunkIndex,
          progress: event.progress,
          targetProgress: event.progress,
          hopType: event.hopType,
        });
      } else {
        updateTransfer(transferId, event.progress);
      }
    }

    if (event.type === 'PLACE') {
      useCosmeonStore.getState().incrementSatChunks(event.targetSat);
    }

    if (event.type === 'IMPACT') {
      for (const satId of event.affectedSats) {
        updateSatStatus(satId, 'offline');
      }
    }
  }
}
