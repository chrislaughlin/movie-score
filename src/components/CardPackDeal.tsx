import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { shuffle } from '../game.ts';
import type { Player } from '../types.ts';

type Phase = 'shuffle' | 'pick' | 'solo' | 'done';

export function CardPackDeal({
  players,
  order,
  onDone,
}: {
  players: readonly Player[];
  order: readonly string[];
  onDone: () => void;
}) {
  const reduce = useReducedMotion();
  const solo = order.length < 2;
  const [phase, setPhase] = useState<Phase>(() => (solo ? 'solo' : 'shuffle'));
  const [display, setDisplay] = useState<readonly string[]>(() => (solo ? order : shuffle(order)));
  const onDoneRef = useRef(onDone);
  const finalOrder = useRef(order);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  const byId = useMemo(() => new Map(players.map((player) => [player.id, player])), [players]);
  const first = byId.get(order[0]);
  const firstSeat = players.findIndex((entry) => entry.id === order[0]);

  useEffect(() => {
    if (solo) {
      const hold = reduce ? 400 : 900;
      const id = window.setTimeout(() => {
        setPhase('done');
        onDoneRef.current();
      }, hold);
      return () => window.clearTimeout(id);
    }

    if (reduce) {
      setDisplay(finalOrder.current);
      setPhase('pick');
      const id = window.setTimeout(() => {
        setPhase('done');
        onDoneRef.current();
      }, 450);
      return () => window.clearTimeout(id);
    }

    const target = finalOrder.current;
    const swaps = [shuffle(target), shuffle(target), shuffle(target), target] as const;
    const timers: number[] = [];
    let step = 0;

    const tick = () => {
      setDisplay(swaps[step]);
      step += 1;
      if (step < swaps.length) {
        timers.push(window.setTimeout(tick, step === swaps.length - 1 ? 320 : 180));
        return;
      }
      setPhase('pick');
      timers.push(
        window.setTimeout(() => {
          setPhase('done');
          onDoneRef.current();
        }, 1000),
      );
    };

    timers.push(window.setTimeout(tick, 120));
    return () => {
      for (const id of timers) window.clearTimeout(id);
    };
  }, [reduce, solo]);

  if (solo) {
    return (
      <div className="card-pack" data-phase="solo" aria-live="polite">
        <motion.div
          className="name-card is-picked"
          data-seat={firstSeat}
          initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.94, rotate: -3 }}
          animate={{ opacity: 1, scale: 1, rotate: -1.5 }}
          transition={
            reduce
              ? { duration: 0.2, ease: [0.23, 1, 0.32, 1] }
              : { type: 'spring', duration: 0.55, bounce: 0.28 }
          }
        >
          <span className="name-card-label">You’re up</span>
          <span className="name-card-name">{first?.name ?? 'Player'}</span>
        </motion.div>
      </div>
    );
  }

  const picked = phase === 'pick' || phase === 'done';
  const status =
    phase === 'shuffle'
      ? 'Shuffling who goes first…'
      : picked
        ? `${first?.name ?? 'Someone'} goes first`
        : '';

  return (
    <div className="card-pack" data-phase={phase} aria-live="polite">
      <div className="card-pack-stage">
        <AnimatePresence mode="popLayout">
          {display.map((id, index) => {
            const player = byId.get(id);
            const seat = players.findIndex((entry) => entry.id === id);
            const isFirst = picked && id === order[0];
            const stackOffset = picked ? index - 0 : index - (display.length - 1) / 2;
            return (
              <motion.div
                key={id}
                layout
                className={isFirst ? 'name-card is-picked' : 'name-card'}
                data-seat={seat}
                initial={false}
                animate={
                  isFirst
                    ? { opacity: 1, scale: 1.08, y: -12, rotate: -2.5, zIndex: 20 }
                    : picked
                      ? {
                          opacity: 0.35,
                          scale: 0.92,
                          y: 28 + Math.abs(stackOffset) * 6,
                          rotate: stackOffset * 4,
                          zIndex: display.length - index,
                        }
                      : {
                          opacity: 1,
                          scale: 1,
                          y: Math.sin(index + display.length) * 6,
                          rotate: stackOffset * 5.5,
                          zIndex: display.length - index,
                        }
                }
                transition={
                  isFirst
                    ? { type: 'spring', duration: 0.55, bounce: 0.28 }
                    : { type: 'spring', duration: 0.4, bounce: 0.12 }
                }
              >
                <span className="name-card-name">{player?.name}</span>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
      {status ? (
        <p key={status} className="deal-status">
          {status}
        </p>
      ) : null}
    </div>
  );
}
