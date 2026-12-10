import { useEffect, useState } from 'react';

let bottomDockHidden = false;
const listeners = new Set<() => void>();

export function setBottomDockHidden(hidden: boolean): void {
  if (bottomDockHidden === hidden) return;
  bottomDockHidden = hidden;
  listeners.forEach((listener) => listener());
}

export function useBottomDockHidden(): boolean {
  const [hidden, setHidden] = useState(bottomDockHidden);

  useEffect(() => {
    const sync = () => setHidden(bottomDockHidden);
    sync();
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
    };
  }, []);

  return hidden;
}
