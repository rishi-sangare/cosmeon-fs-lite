import { Routes, Route } from 'react-router-dom';
import { MissionControl } from './pages/MissionControl';
import { DetailsPage } from './pages/DetailsPage';
import { useEventStream } from './hooks/useEventStream';
import { useOrbitalTime } from './hooks/useOrbitalTime';

export function App() {
  useEventStream();
  useOrbitalTime();

  return (
    <Routes>
      <Route path="/" element={<MissionControl />} />
      <Route path="/details" element={<DetailsPage />} />
    </Routes>
  );
}
