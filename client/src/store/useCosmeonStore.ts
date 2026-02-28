// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Global State (Zustand)
// ═══════════════════════════════════════════════════════════════

import { create } from 'zustand';
import type { CosmeonEvent } from '../../../shared/types.js';

export interface SatelliteState {
  id: string;
  name: string;
  plane: number;
  status: 'online' | 'offline' | 'degraded';
  position: { x: number; y: number; z: number };
}

export interface TransferParticle {
  id: string;
  active: boolean;
  fromId: string;
  toId: string;
  chunkIndex: number;
  progress: number;
  hopType: 'ground_sat' | 'intra_plane' | 'cross_plane';
}

interface CosmeonStore {
  // Clock 1: Orbital time
  orbitalTime: number;
  orbitalPlaying: boolean;
  orbitalSpeed: number;

  // Clock 2: Event playback
  playbackSpeed: number;
  playbackPaused: boolean;

  // Satellites
  satellites: SatelliteState[];
  setSatellites: (sats: SatelliteState[]) => void;
  updateSatStatus: (id: string, status: SatelliteState['status']) => void;

  // Events / Log
  events: CosmeonEvent[];
  addEvent: (event: CosmeonEvent) => void;
  addEvents: (events: CosmeonEvent[]) => void;
  clearEvents: () => void;

  // Active transfers (for particles)
  transfers: TransferParticle[];
  startTransfer: (t: TransferParticle) => void;
  updateTransfer: (id: string, progress: number) => void;
  endTransfer: (id: string) => void;
  clearTransfers: () => void;

  // Scenario
  activeScenario: string | null;
  setActiveScenario: (id: string | null) => void;

  // File
  activeFileId: string | null;
  setActiveFileId: (id: string | null) => void;

  // Orbital controls
  setOrbitalTime: (t: number) => void;
  setOrbitalPlaying: (playing: boolean) => void;
  setOrbitalSpeed: (speed: number) => void;

  // Playback controls
  setPlaybackSpeed: (speed: number) => void;
  setPlaybackPaused: (paused: boolean) => void;
}

export const useCosmeonStore = create<CosmeonStore>((set) => ({
  // Clock 1
  orbitalTime: 0,
  orbitalPlaying: true,
  orbitalSpeed: 10,

  // Clock 2
  playbackSpeed: 1,
  playbackPaused: false,

  // Satellites
  satellites: [],
  setSatellites: (sats) => set({ satellites: sats }),
  updateSatStatus: (id, status) =>
    set((s) => ({
      satellites: s.satellites.map((sat) =>
        sat.id === id ? { ...sat, status } : sat
      ),
    })),

  // Events
  events: [],
  addEvent: (event) => set((s) => ({ events: [...s.events, event] })),
  addEvents: (events) => set((s) => ({ events: [...s.events, ...events] })),
  clearEvents: () => set({ events: [] }),

  // Transfers
  transfers: [],
  startTransfer: (t) =>
    set((s) => ({ transfers: [...s.transfers, t] })),
  updateTransfer: (id, progress) =>
    set((s) => ({
      transfers: s.transfers.map((t) =>
        t.id === id ? { ...t, progress } : t
      ),
    })),
  endTransfer: (id) =>
    set((s) => ({
      transfers: s.transfers.filter((t) => t.id !== id),
    })),
  clearTransfers: () => set({ transfers: [] }),

  // Scenario
  activeScenario: null,
  setActiveScenario: (id) => set({ activeScenario: id }),

  // File
  activeFileId: null,
  setActiveFileId: (id) => set({ activeFileId: id }),

  // Controls
  setOrbitalTime: (t) => set({ orbitalTime: t }),
  setOrbitalPlaying: (playing) => set({ orbitalPlaying: playing }),
  setOrbitalSpeed: (speed) => set({ orbitalSpeed: speed }),
  setPlaybackSpeed: (speed) => set({ playbackSpeed: speed }),
  setPlaybackPaused: (paused) => set({ playbackPaused: paused }),
}));
