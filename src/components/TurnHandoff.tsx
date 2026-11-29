import { useEffect, useRef } from 'react';

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function TurnHandoff({
  name,
  seat,
  onDone,
}: {
  name: string;
  seat: number;
  onDone: () => void;
}) {
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    const ms = prefersReducedMotion() ? 350 : 1000;
    const id = window.setTimeout(() => onDoneRef.current(), ms);
    return () => window.clearTimeout(id);
  }, []);

  return (
    <p className="turn-handoff" data-seat={seat} aria-live="polite">
      {name}’s turn
    </p>
  );
}
