import { useState, useCallback, useRef } from 'react';
import { useCosmeonStore } from '../../store/useCosmeonStore';
import { enqueueAnimation } from '../../hooks/useEventStream';

export function FileDropZone({ children }: { children: React.ReactNode }) {
  const [isDragging, setIsDragging] = useState(false);
  const dragCounter = useRef(0);
  const addUploadedFile = useCosmeonStore((s) => s.addUploadedFile);
  const clearEvents = useCosmeonStore((s) => s.clearEvents);
  const clearTransfers = useCosmeonStore((s) => s.clearTransfers);
  const clearSatChunks = useCosmeonStore((s) => s.clearSatChunks);
  const setFileDrawerOpen = useCosmeonStore((s) => s.setFileDrawerOpen);

  const handleUpload = useCallback(async (file: File) => {
    clearEvents();
    clearTransfers();
    clearSatChunks();

    try {
      const formData = new FormData();
      formData.append('file', file, file.name);

      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      const chunkCount = data.events?.filter((e: any) => e.type === 'CHUNK').length ?? 0;
      addUploadedFile({
        uploadId: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        fileId: data.fileId,
        name: file.name,
        size: file.size,
        chunkCount,
        timestamp: Date.now(),
        status: 'stored',
      });

      setFileDrawerOpen(true);
      enqueueAnimation(data.events);
    } catch (err) {
      console.error('[COSMEON] Upload error:', err);
    }
  }, [addUploadedFile, clearEvents, clearTransfers, clearSatChunks, setFileDrawerOpen]);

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

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    dragCounter.current = 0;

    const droppedFiles = e.dataTransfer.files;
    for (let i = 0; i < droppedFiles.length; i++) {
      await handleUpload(droppedFiles[i]);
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
