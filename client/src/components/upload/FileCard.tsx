import type { UploadedFile } from '../../store/useCosmeonStore';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const STATUS_STYLES: Record<string, { bg: string; text: string; label: string }> = {
  uploading:   { bg: 'bg-cyan-900/30', text: 'text-cyan-400', label: 'UPLOADING' },
  stored:      { bg: 'bg-green-900/30', text: 'text-green-400', label: 'STORED' },
  downloading: { bg: 'bg-violet-900/30', text: 'text-violet-400', label: 'DOWNLOADING' },
  retrieved:   { bg: 'bg-blue-900/30', text: 'text-blue-400', label: 'RETRIEVED' },
  error:       { bg: 'bg-red-900/30', text: 'text-red-400', label: 'ERROR' },
};

interface FileCardProps {
  file: UploadedFile;
  selected: boolean;
  onToggle: (uploadId: string) => void;
}

export function FileCard({ file, selected, onToggle }: FileCardProps) {
  const style = STATUS_STYLES[file.status] ?? STATUS_STYLES.stored;
  const timeStr = new Date(file.timestamp).toLocaleTimeString();
  const canSelect = file.status === 'stored' || file.status === 'retrieved';

  return (
    <div className="px-3 py-2.5 border-b border-gray-800 hover:bg-gray-800/30 transition-colors">
      <div className="flex items-center gap-2 mb-1">
        {canSelect && (
          <input
            type="checkbox"
            checked={selected}
            onChange={() => onToggle(file.uploadId)}
            className="w-3.5 h-3.5 rounded border-gray-600 bg-gray-800 text-cyan-500 focus:ring-cyan-500/30 focus:ring-offset-0 cursor-pointer shrink-0"
          />
        )}
        {!canSelect && <div className="w-3.5 shrink-0" />}
        <span className="text-gray-200 text-xs font-mono truncate flex-1" title={file.name}>
          {file.name}
        </span>
        <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded shrink-0 ${style.bg} ${style.text}`}>
          {style.label}
        </span>
      </div>
      <div className="flex items-center gap-3 text-[10px] font-mono text-gray-500 pl-5.5">
        <span>{formatBytes(file.size)}</span>
        <span>{file.chunkCount} chunks</span>
        <span>{timeStr}</span>
      </div>
      {file.status === 'downloading' && (
        <div className="mt-1.5 w-full px-2 py-1 rounded text-[10px] font-mono font-bold bg-violet-900/30 text-violet-400 text-center animate-pulse">
          RETRIEVING...
        </div>
      )}
      {file.status === 'error' && file.errorMessage && (
        <div className="mt-1.5 w-full px-2 py-1 rounded text-[10px] font-mono font-bold bg-red-900/30 text-red-400 text-center">
          {file.errorMessage}
        </div>
      )}
    </div>
  );
}
