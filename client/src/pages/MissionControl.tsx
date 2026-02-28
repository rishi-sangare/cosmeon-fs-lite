import { Header } from '../components/Header';
import { BottomBar } from '../components/BottomBar';
import { NetworkView } from '../components/network/NetworkView';
import { LiveLog } from '../components/log/LiveLog';
import { FileDropZone } from '../components/upload/FileDropZone';
import { FileDrawer } from '../components/upload/FileDrawer';
import { SatellitePanel } from '../components/ui/SatellitePanel';

export function MissionControl() {
  return (
    <FileDropZone>
      <div className="w-full h-full flex flex-col">
        <Header />
        <div className="flex-1 flex min-h-0">
          {/* 3D view — 60% */}
          <div className="w-[60%] h-full relative">
            <NetworkView />
            <FileDrawer />
            <SatellitePanel />
          </div>
          {/* Log panel — 40% */}
          <div className="w-[40%] h-full border-l border-border">
            <LiveLog />
          </div>
        </div>
        <BottomBar />
      </div>
    </FileDropZone>
  );
}
