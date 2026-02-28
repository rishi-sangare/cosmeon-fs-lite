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
};

interface FileCardProps {
  file: UploadedFile;
  onRetrieve?: (fileId: string) => void;
}

export function FileCard({ file, onRetrieve }: FileCardProps) {
  const style = STATUS_STYLES[file.status] ?? STATUS_STYLES.stored;
  const timeStr = new Date(file.timestamp).toLocaleTimeString();

  return (
    <div className="px-3 py-2.5 border-b border-gray-800 hover:bg-gray-800/30 transition-colors">
      <div className="flex items-center justify-between mb-1">
        <span className="text-gray-200 text-xs font-mono truncate max-w-[140px]" title={file.name}>
          {file.name}
        </span>
        <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded ${style.bg} ${style.text}`}>
          {style.label}
        </span>
      </div>
      <div className="flex items-center gap-3 text-[10px] font-mono text-gray-500">
        <span>{formatBytes(file.size)}</span>
        <span>{file.chunkCount} chunks</span>
        <span>{timeStr}</span>
      </div>
      {file.status === 'stored' && onRetrieve && (
        <button
          onClick={() => onRetrieve(file.fileId)}
          className="mt-1.5 w-full px-2 py-1 rounded text-[10px] font-mono font-bold bg-violet-900/40 text-violet-400 hover:bg-violet-800/50 hover:text-violet-300 transition-colors"
        >
          RETRIEVE
        </button>
      )}
      {file.status === 'downloading' && (
        <div className="mt-1.5 w-full px-2 py-1 rounded text-[10px] font-mono font-bold bg-violet-900/30 text-violet-400 text-center animate-pulse">
          RETRIEVING...
        </div>
      )}
    </div>
  );
}
