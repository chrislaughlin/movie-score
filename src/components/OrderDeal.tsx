import { useEffect, useRef, useState } from 'react';
import { shuffle } from '../game.ts';
import type { Player } from '../types.ts';

type Phase = 'shuffle' | 'pick' | 'ready';

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function OrderDeal({
  players,
  order,
  turnIndex,
  onReady,
}: {
  players: readonly Player[];
  order: readonly string[];
  turnIndex: number;
  onReady: () => void;
}) {
  const skipCeremony = turnIndex > 0 || order.length < 2;
  const [phase, setPhase] = useState<Phase>(() => (skipCeremony ? 'ready' : 'shuffle'));
  const [display, setDisplay] = useState<readonly string[]>(() =>
    skipCeremony ? order : shuffle(order),
  );
  const [picked, setPicked] = useState(skipCeremony);
  const onReadyRef = useRef(onReady);
  const finalOrder = useRef(order);

  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);

  useEffect(() => {
    if (skipCeremony) {
      onReadyRef.current();
      return;
    }

    if (prefersReducedMotion()) {
      setDisplay(finalOrder.current);
      setPhase('pick');
      setPicked(true);
      const id = window.setTimeout(() => {
        setPhase('ready');
        onReadyRef.current();
      }, 200);
      return () => window.clearTimeout(id);
    }

    const target = finalOrder.current;
    const swaps = [shuffle(target), shuffle(target), shuffle(target), target] as const;
    const timers: number[] = [];
    let step = 0;

    const runSwap = () => {
      setDisplay(swaps[step]);
      step += 1;
      if (step < swaps.length) {
        timers.push(window.setTimeout(runSwap, step === swaps.length - 1 ? 280 : 160));
        return;
      }
      setPhase('pick');
      setPicked(true);
      timers.push(
        window.setTimeout(() => {
          setPhase('ready');
          onReadyRef.current();
        }, 420),
      );
    };

    timers.push(window.setTimeout(runSwap, 180));
    return () => {
      for (const id of timers) window.clearTimeout(id);
    };
  }, [skipCeremony]);

  const firstName = players.find((entry) => entry.id === order[0])?.name ?? 'Someone';
  const status =
    phase === 'shuffle'
      ? 'Shuffling who goes first…'
      : phase === 'pick'
        ? `${firstName} goes first`
        : '';

  return (
    <div className="order-deal" data-phase={phase}>
      <p className="order" aria-label="Order this round" data-dealing={phase !== 'ready' ? '' : undefined}>
        {display.map((id, index) => {
          const name = players.find((entry) => entry.id === id)?.name;
          const seat = players.findIndex((entry) => entry.id === id);
          const isFirst = picked && id === order[0];
          const state =
            phase === 'ready'
              ? index === turnIndex
                ? 'now'
                : index < turnIndex
                  ? 'done'
                  : ''
              : isFirst
                ? 'now is-picked'
                : phase === 'shuffle'
                  ? 'is-shuffling'
                  : 'is-landing';
          return (
            <span
              key={id}
              className={state}
              data-seat={seat}
              style={
                phase === 'pick'
                  ? { animationDelay: `${index * 45}ms` }
                  : undefined
              }
            >
              {name}
            </span>
          );
        })}
      </p>
      {status ? (
        <p key={status} className="deal-status" aria-live="polite">
          {status}
        </p>
      ) : null}
    </div>
  );
}
