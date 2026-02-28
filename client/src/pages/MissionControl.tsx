import { Header } from '../components/Header';
import { BottomBar } from '../components/BottomBar';
import { NetworkView } from '../components/network/NetworkView';
import { LiveLog } from '../components/log/LiveLog';

export function MissionControl() {
  return (
    <div className="w-full h-full flex flex-col">
      <Header />
      <div className="flex-1 flex min-h-0">
        {/* 3D view — 60% */}
        <div className="w-[60%] h-full">
          <NetworkView />
        </div>
        {/* Log panel — 40% */}
        <div className="w-[40%] h-full border-l border-border">
          <LiveLog />
        </div>
      </div>
      <BottomBar />
    </div>
  );
}
