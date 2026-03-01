// ═══════════════════════════════════════════════════════════════
// COSMEON FS-LITE — Global State (Zustand)
// ═══════════════════════════════════════════════════════════════

import { create } from 'zustand';
import type { CosmeonEvent } from '../../../shared/types.js';
import { SATELLITES } from '../config/constellation';

export interface SatelliteState {
  id: string;
  name: string;
  plane: number;
  status: 'online' | 'offline' | 'degraded';
  position: { x: number; y: number; z: number };
}

const INITIAL_SATELLITES: SatelliteState[] = SATELLITES.map((s) => ({
  id: s.id,
  name: s.name,
  plane: s.plane,
  status: 'online' as const,
  position: { x: 0, y: 0, z: 0 },
}));

export interface TransferParticle {
  id: string;
  active: boolean;
  fromId: string;
  toId: string;
  chunkIndex: number;
  progress: number;
  targetProgress: number;
  hopType: 'ground_sat' | 'intra_plane' | 'cross_plane';
}

export interface UploadedFile {
  uploadId: string;   // unique per upload (timestamp + random)
  fileId: string;
  name: string;
  size: number;
  chunkCount: number;
  timestamp: number;
  status: 'uploading' | 'stored' | 'downloading' | 'retrieved' | 'error';
  errorMessage?: string;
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

  // Satellite hover/select
  hoveredSatId: string | null;
  selectedSatId: string | null;
  setHoveredSatId: (id: string | null) => void;
  setSelectedSatId: (id: string | null) => void;

  // Chunk tracking per satellite
  satChunks: Record<string, number>;
  incrementSatChunks: (satId: string) => void;
  clearSatChunks: () => void;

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

  // Uploaded files
  uploadedFiles: UploadedFile[];
  addUploadedFile: (f: UploadedFile) => void;
  updateFileStatus: (uploadId: string, status: UploadedFile['status'], errorMessage?: string) => void;
  resetAllFileStatuses: () => void;
  isUploading: boolean;
  setIsUploading: (v: boolean) => void;

  // Animation state
  animationPlaying: boolean;
  setAnimationPlaying: (v: boolean) => void;

  // File drawer
  fileDrawerOpen: boolean;
  setFileDrawerOpen: (v: boolean) => void;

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
  satellites: INITIAL_SATELLITES,
  setSatellites: (sats) => set({ satellites: sats }),
  updateSatStatus: (id, status) =>
    set((s) => ({
      satellites: s.satellites.map((sat) =>
        sat.id === id ? { ...sat, status } : sat
      ),
    })),

  // Hover/select
  hoveredSatId: null,
  selectedSatId: null,
  setHoveredSatId: (id) => set({ hoveredSatId: id }),
  setSelectedSatId: (id) => set({ selectedSatId: id }),

  // Chunk tracking
  satChunks: {},
  incrementSatChunks: (satId) =>
    set((s) => ({
      satChunks: { ...s.satChunks, [satId]: (s.satChunks[satId] ?? 0) + 1 },
    })),
  clearSatChunks: () => set({ satChunks: {} }),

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
        t.id === id ? { ...t, targetProgress: progress } : t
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

  // Uploaded files
  uploadedFiles: [],
  addUploadedFile: (f) =>
    set((s) => ({ uploadedFiles: [...s.uploadedFiles, f] })),
  updateFileStatus: (uploadId, status, errorMessage?) =>
    set((s) => ({
      uploadedFiles: s.uploadedFiles.map((f) =>
        f.uploadId === uploadId ? { ...f, status, errorMessage } : f
      ),
    })),
  resetAllFileStatuses: () =>
    set((s) => ({
      uploadedFiles: s.uploadedFiles.map((f) => ({ ...f, status: 'stored' as const, errorMessage: undefined })),
    })),
  isUploading: false,
  setIsUploading: (v) => set({ isUploading: v }),

  // Animation state
  animationPlaying: false,
  setAnimationPlaying: (v) => set({ animationPlaying: v }),

  // File drawer
  fileDrawerOpen: false,
  setFileDrawerOpen: (v) => set({ fileDrawerOpen: v }),

  // Controls
  setOrbitalTime: (t) => set({ orbitalTime: t }),
  setOrbitalPlaying: (playing) => set({ orbitalPlaying: playing }),
  setOrbitalSpeed: (speed) => set({ orbitalSpeed: speed }),
  setPlaybackSpeed: (speed) => set({ playbackSpeed: speed }),
  setPlaybackPaused: (paused) => set({ playbackPaused: paused }),
}));
