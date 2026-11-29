import { useEffect, useRef } from 'react';

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function RoundIntro({ round, onDone }: { round: number; onDone: () => void }) {
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    const ms = prefersReducedMotion() ? 600 : 2000;
    const id = window.setTimeout(() => onDoneRef.current(), ms);
    return () => window.clearTimeout(id);
  }, []);

  return (
    <button
      type="button"
      className="round-intro"
      onClick={() => onDoneRef.current()}
      aria-label={`Round ${round}. Tap to continue.`}
    >
      <span className="round-intro-label">Round</span>
      <span className="round-intro-num">{round}</span>
    </button>
  );
}
