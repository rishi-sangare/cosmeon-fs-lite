export function PipelineConnector() {
  return (
    <div className="flex justify-center py-1">
      <div className="flex flex-col items-center">
        <div className="w-px h-3 bg-gray-700" />
        <div className="text-gray-600 text-[10px]">▼</div>
      </div>
    </div>
  );
}

export function StageArrow() {
  return (
    <div className="pl-5">
      <div className="w-px h-3 bg-gray-700" />
    </div>
  );
}
