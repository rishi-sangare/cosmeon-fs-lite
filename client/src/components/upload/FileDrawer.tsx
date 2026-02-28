import { useCallback } from 'react';
import { useCosmeonStore } from '../../store/useCosmeonStore';
import { getPlayer } from '../../hooks/useEventStream';
import { SATELLITES } from '../../config/constellation';
import { FileCard } from './FileCard';

export function FileDrawer() {
  const isOpen = useCosmeonStore((s) => s.fileDrawerOpen);
  const setOpen = useCosmeonStore((s) => s.setFileDrawerOpen);
  const files = useCosmeonStore((s) => s.uploadedFiles);
  const updateFileStatus = useCosmeonStore((s) => s.updateFileStatus);
  const clearEvents = useCosmeonStore((s) => s.clearEvents);
  const clearTransfers = useCosmeonStore((s) => s.clearTransfers);
  const clearSatChunks = useCosmeonStore((s) => s.clearSatChunks);
  const setSatellites = useCosmeonStore((s) => s.setSatellites);
  const setActiveScenario = useCosmeonStore((s) => s.setActiveScenario);

  const handleRetrieve = useCallback(async (fileId: string) => {
    updateFileStatus(fileId, 'downloading');
    setActiveScenario('download');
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
      const res = await fetch(`/api/download/${fileId}/simulate`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      const player = getPlayer();
      if (player) {
        player.clear();
        player.load(data.events);
        player.resume();
      }

      updateFileStatus(fileId, 'retrieved');
    } catch (err) {
      console.error('[COSMEON] Retrieve error:', err);
      updateFileStatus(fileId, 'stored');
    }
  }, [updateFileStatus, setActiveScenario, clearEvents, clearTransfers, clearSatChunks, setSatellites]);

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
              <FileCard key={f.fileId} file={f} onRetrieve={handleRetrieve} />
            ))
          )}
        </div>
      </div>
    </>
  );
}
