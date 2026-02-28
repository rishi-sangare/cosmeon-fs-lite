// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — EventPlayer
// Decoupled playback engine: backend runs at full speed,
// frontend replays events at any speed.
// ═══════════════════════════════════════════════════════════════

import type { CosmeonEvent } from '../../../shared/types.js';

export class EventPlayer {
  private queue: CosmeonEvent[] = [];
  private currentIndex = 0;
  private playbackTime = 0;
  private _speed = 1;
  private _paused = false;
  private _completeFired = false;
  private onEvent: (event: CosmeonEvent) => void;
  private _onComplete: (() => void) | null = null;

  constructor(onEvent: (event: CosmeonEvent) => void) {
    this.onEvent = onEvent;
  }

  get speed(): number { return this._speed; }
  get paused(): boolean { return this._paused; }
  get progress(): number {
    return this.queue.length > 0 ? this.currentIndex / this.queue.length : 0;
  }
  get totalEvents(): number { return this.queue.length; }
  get currentIdx(): number { return this.currentIndex; }
  get isComplete(): boolean {
    return this.currentIndex >= this.queue.length && this.queue.length > 0;
  }

  set onComplete(cb: (() => void) | null) {
    this._onComplete = cb;
  }

  enqueue(events: CosmeonEvent[]): void {
    this.queue.push(...events);
  }

  load(events: CosmeonEvent[]): void {
    this.queue = [...events];
    this.currentIndex = 0;
    this._completeFired = false;
    this.playbackTime = events.length > 0 ? events[0].ts : 0;
  }

  /** Called every frame. Returns fired events. */
  tick(deltaSec: number): CosmeonEvent[] {
    if (this._paused || this.queue.length === 0) return [];

    const fired: CosmeonEvent[] = [];
    this.playbackTime += deltaSec * 1000 * this._speed;

    while (this.currentIndex < this.queue.length) {
      const event = this.queue[this.currentIndex];
      if (event.ts <= this.playbackTime) {
        fired.push(event);
        this.onEvent(event);
        this.currentIndex++;
      } else {
        break;
      }
    }

    // Fire onComplete once when all events have been played
    if (this.currentIndex >= this.queue.length && this.queue.length > 0 && !this._completeFired) {
      this._completeFired = true;
      this._onComplete?.();
    }

    return fired;
  }

  setSpeed(speed: number): void { this._speed = speed; }
  pause(): void { this._paused = true; }
  resume(): void { this._paused = false; }
  togglePause(): void { this._paused = !this._paused; }

  step(): void {
    if (this.currentIndex < this.queue.length) {
      const event = this.queue[this.currentIndex];
      this.onEvent(event);
      this.currentIndex++;
      this.playbackTime = event.ts;
    }
  }

  reset(): void {
    this.currentIndex = 0;
    this._completeFired = false;
    this.playbackTime = this.queue.length > 0 ? this.queue[0].ts : 0;
  }

  clear(): void {
    this.queue = [];
    this.currentIndex = 0;
    this._completeFired = false;
    this.playbackTime = 0;
  }
}
