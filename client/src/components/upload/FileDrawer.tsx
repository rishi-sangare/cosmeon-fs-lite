import { useState, useCallback } from 'react';
import { useCosmeonStore } from '../../store/useCosmeonStore';
import { enqueueAnimation } from '../../hooks/useEventStream';
import { FileCard } from './FileCard';

export function FileDrawer() {
  const isOpen = useCosmeonStore((s) => s.fileDrawerOpen);
  const setOpen = useCosmeonStore((s) => s.setFileDrawerOpen);
  const files = useCosmeonStore((s) => s.uploadedFiles);
  const updateFileStatus = useCosmeonStore((s) => s.updateFileStatus);
  const animationPlaying = useCosmeonStore((s) => s.animationPlaying);
  const clearEvents = useCosmeonStore((s) => s.clearEvents);
  const clearTransfers = useCosmeonStore((s) => s.clearTransfers);
  const clearSatChunks = useCosmeonStore((s) => s.clearSatChunks);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [retrieveError, setRetrieveError] = useState<string | null>(null);

  const toggleSelection = useCallback((uploadId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(uploadId)) next.delete(uploadId);
      else next.add(uploadId);
      return next;
    });
  }, []);

  const handleRetrieveSelected = useCallback(async () => {
    setRetrieveError(null);
    clearEvents();
    clearTransfers();
    clearSatChunks();

    const selected = files.filter((f) => selectedIds.has(f.uploadId));
    if (selected.length === 0) return;

    // Mark all as downloading
    for (const f of selected) {
      updateFileStatus(f.uploadId, 'downloading');
    }

    for (const f of selected) {
      try {
        // Call simulate endpoint
        const res = await fetch(`/api/download/${f.fileId}/simulate`);
        if (!res.ok) {
          const errData = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
          throw new Error(errData.error || `HTTP ${res.status}`);
        }
        const data = await res.json();

        // Enqueue animation; on completion, trigger browser download
        const uploadId = f.uploadId;
        enqueueAnimation(data.events, () => {
          // Trigger actual browser download
          const link = document.createElement('a');
          link.href = `/api/download/${f.fileId}`;
          link.download = f.name;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);

          updateFileStatus(uploadId, 'retrieved');
        });
      } catch (err: any) {
        console.error(`[COSMEON] Retrieve error for ${f.fileId}:`, err);
        updateFileStatus(f.uploadId, 'error', err.message || 'Retrieval failed');
      }
    }

    // Clear selection
    setSelectedIds(new Set());
  }, [selectedIds, files, updateFileStatus, clearEvents, clearTransfers, clearSatChunks]);

  const selectableCount = files.filter(
    (f) => (f.status === 'stored' || f.status === 'retrieved') && selectedIds.has(f.uploadId)
  ).length;

  return (
    <>
      {/* Toggle button */}
      <button
        onClick={() => setOpen(!isOpen)}
        className="absolute left-0 top-1/2 -translate-y-1/2 z-20 bg-gray-800/90 border border-gray-700 border-l-0 rounded-r px-1.5 py-3 text-gray-400 hover:text-cyan-400 transition-colors flex items-center gap-1"
        title={isOpen ? 'Close file drawer' : 'Open file drawer'}
      >
        <span className="text-[10px] font-mono writing-mode-vertical" style={{ writingMode: 'vertical-lr' }}>
          FILES
        </span>
        {files.length > 0 && (
          <span className="absolute -top-1 -right-1 bg-cyan-600 text-white text-[8px] font-mono rounded-full w-4 h-4 flex items-center justify-center">
            {files.length}
          </span>
        )}
      </button>

      {/* Drawer */}
      <div
        className={`absolute left-0 top-0 bottom-0 z-10 bg-gray-900/95 border-r border-gray-700 backdrop-blur-sm flex flex-col transition-all duration-300 ${
          isOpen ? 'w-64 opacity-100' : 'w-0 opacity-0 overflow-hidden'
        }`}
      >
        {/* Header */}
        <div className="px-3 py-2 border-b border-gray-700 flex items-center justify-between shrink-0">
          <span className="text-[10px] font-mono text-gray-500 tracking-wider">UPLOADED FILES</span>
          <button
            onClick={() => setOpen(false)}
            className="text-gray-500 hover:text-white text-sm"
          >
            ×
          </button>
        </div>

        {/* Error message */}
        {retrieveError && (
          <div className="px-3 py-2 bg-red-900/30 border-b border-red-800/50 text-red-400 text-[10px] font-mono">
            {retrieveError}
            <button
              onClick={() => setRetrieveError(null)}
              className="ml-2 text-red-500 hover:text-red-300"
            >
              ×
            </button>
          </div>
        )}

        {/* File list */}
        <div className="flex-1 overflow-y-auto">
          {files.length === 0 ? (
            <div className="text-gray-600 text-xs font-mono px-3 py-6 text-center">
              No files uploaded yet.
              <br />
              <span className="text-gray-700">Drag & drop or use the upload button.</span>
            </div>
          ) : (
            files.map((f) => (
              <FileCard
                key={f.uploadId}
                file={f}
                selected={selectedIds.has(f.uploadId)}
                onToggle={toggleSelection}
              />
            ))
          )}
        </div>

        {/* Retrieve selected button */}
        {selectableCount > 0 && (
          <div className="px-3 py-2 border-t border-gray-700 shrink-0">
            <button
              onClick={handleRetrieveSelected}
              disabled={animationPlaying}
              className="w-full px-3 py-1.5 rounded text-[10px] font-mono font-bold bg-violet-900/50 text-violet-400 hover:bg-violet-800/50 hover:text-violet-300 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              RETRIEVE SELECTED ({selectableCount})
            </button>
          </div>
        )}
      </div>
    </>
  );
}
