import { useState, useCallback, useRef } from 'react';
import { useCosmeonStore } from '../../store/useCosmeonStore';
import { getPlayer } from '../../hooks/useEventStream';
import { SATELLITES } from '../../config/constellation';

export function FileDropZone({ children }: { children: React.ReactNode }) {
  const [isDragging, setIsDragging] = useState(false);
  const dragCounter = useRef(0);
  const setIsUploading = useCosmeonStore((s) => s.setIsUploading);
  const addUploadedFile = useCosmeonStore((s) => s.addUploadedFile);
  const clearEvents = useCosmeonStore((s) => s.clearEvents);
  const clearTransfers = useCosmeonStore((s) => s.clearTransfers);
  const clearSatChunks = useCosmeonStore((s) => s.clearSatChunks);
  const setSatellites = useCosmeonStore((s) => s.setSatellites);
  const setActiveScenario = useCosmeonStore((s) => s.setActiveScenario);
  const setFileDrawerOpen = useCosmeonStore((s) => s.setFileDrawerOpen);

  const handleUpload = useCallback(async (file: File) => {
    setIsUploading(true);
    setActiveScenario('upload');
    clearEvents();
    clearTransfers();
    clearSatChunks();

    setSatellites(SATELLITES.map((s) => ({
      id: s.id,
      name: s.name,
      plane: s.plane,
      status: 'online' as const,
      position: { x: 0, y: 0, z: 0 },
    })));

    try {
      const formData = new FormData();
      formData.append('file', file, file.name);
      formData.append('scenarioId', 'golden_path');

      const res = await fetch('/api/scenario', {
        method: 'POST',
        body: formData,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      const chunkCount = data.events?.filter((e: any) => e.type === 'CHUNK').length ?? 0;
      addUploadedFile({
        fileId: data.fileId,
        name: file.name,
        size: file.size,
        chunkCount,
        timestamp: Date.now(),
        status: 'stored',
      });

      setFileDrawerOpen(true);

      const player = getPlayer();
      if (player) {
        player.clear();
        player.load(data.events);
        player.resume();
      }
    } catch (err) {
      console.error('[COSMEON] Upload error:', err);
    } finally {
      setIsUploading(false);
    }
  }, [setIsUploading, addUploadedFile, clearEvents, clearTransfers, clearSatChunks, setSatellites, setActiveScenario, setFileDrawerOpen]);

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    dragCounter.current++;
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    dragCounter.current--;
    if (dragCounter.current === 0) setIsDragging(false);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    dragCounter.current = 0;

    const files = e.dataTransfer.files;
    if (files.length > 0) {
      handleUpload(files[0]);
    }
  }, [handleUpload]);

  return (
    <div
      className="relative w-full h-full"
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {children}
      {isDragging && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="border-2 border-dashed border-cyan-400 rounded-xl p-12 text-center animate-pulse">
            <div className="text-cyan-400 text-2xl font-mono font-bold mb-2">
              DROP TO UPLOAD
            </div>
            <div className="text-cyan-600 text-sm font-mono">
              File will be chunked, encoded, and distributed to satellites
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
