import { useEffect, useRef, useCallback } from 'react';
import { useCosmeonStore } from '../store/useCosmeonStore';
import { EventPlayer } from '../engine/EventPlayer';
import type { CosmeonEvent } from '../../../shared/types.js';

/** Singleton player accessible from components */
let _player: EventPlayer | null = null;
export function getPlayer(): EventPlayer | null { return _player; }

/** Animation queue: sequential playback of event batches */
const _animQueue: { events: CosmeonEvent[]; onDone?: () => void }[] = [];

export function enqueueAnimation(events: CosmeonEvent[], onDone?: () => void) {
  const store = useCosmeonStore.getState();

  if (!store.animationPlaying && _player) {
    // No animation playing — start immediately
    store.setAnimationPlaying(true);
    _player.load(events);
    _player.resume();
    // Store the onDone callback for when this batch completes
    if (onDone) {
      _animQueue.push({ events: [], onDone }); // sentinel: onDone fires on complete
    }
  } else {
    // Animation already playing — queue it
    _animQueue.push({ events, onDone });
  }
}

function playNextInQueue() {
  const store = useCosmeonStore.getState();

  // Check for sentinel entries (onDone callbacks from previous batch)
  while (_animQueue.length > 0 && _animQueue[0].events.length === 0) {
    const sentinel = _animQueue.shift()!;
    sentinel.onDone?.();
  }

  if (_animQueue.length > 0 && _player) {
    const next = _animQueue.shift()!;
    _player.load(next.events);
    _player.resume();
    // If this batch has an onDone, add sentinel
    if (next.onDone) {
      _animQueue.unshift({ events: [], onDone: next.onDone });
    }
  } else {
    store.setAnimationPlaying(false);
  }
}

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

    player.onComplete = () => {
      playNextInQueue();
    };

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
