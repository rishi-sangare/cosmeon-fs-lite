import { useEffect, useRef } from 'react';
import { useCosmeonStore } from '../store/useCosmeonStore';

export function useOrbitalTime() {
  const lastRef = useRef(performance.now());

  useEffect(() => {
    let raf: number;

    const tick = (now: number) => {
      const delta = (now - lastRef.current) / 1000;
      lastRef.current = now;

      const store = useCosmeonStore.getState();
      if (store.orbitalPlaying) {
        store.setOrbitalTime(store.orbitalTime + delta * store.orbitalSpeed);
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
}
