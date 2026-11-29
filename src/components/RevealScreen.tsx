import { useEffect, useRef, useState } from 'react';
import { formatNames, roundResult } from '../game.ts';
import type { Actor, LockedGuess, Player } from '../types.ts';
import { EndControl } from './EndControl.tsx';
import { Portraits } from './Portraits.tsx';
import { ScoreStrip } from './ScoreStrip.tsx';

function RatingFigure({ value, active }: { value: number; active: boolean }) {
  const reduced =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (!active || reduced) return;
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / 700);
      const eased = 1 - (1 - progress) ** 3;
      setShown(value * eased);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [active, reduced, value]);
  const display = !active ? '–' : reduced ? value.toFixed(1) : shown.toFixed(1);
  return <span className="rating-num">{display}</span>;
}

export function RevealScreen({
  actor,
  players,
  guesses,
  round,
  alreadyDone,
  onFinished,
  onNext,
  onEnd,
}: {
  actor: Actor;
  players: readonly Player[];
  guesses: readonly LockedGuess[];
  round: number;
  alreadyDone: boolean;
  onFinished: () => void;
  onNext: () => void;
  onEnd: () => void;
}) {
  const [shown, setShown] = useState(alreadyDone ? guesses.length : 0);
  const [finished, setFinished] = useState(alreadyDone);
  const result = roundResult(guesses);
  const names = new Map(players.map((player) => [player.id, player.name]));
  const winnerNames = result.winnerIds.map((id) => names.get(id) ?? 'Player');
  const onFinishedRef = useRef(onFinished);

  useEffect(() => {
    onFinishedRef.current = onFinished;
  }, [onFinished]);

  useEffect(() => {
    if (finished) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (shown < guesses.length) {
      const delay = reduced ? 0 : shown === 0 ? 500 : 1450;
      const id = window.setTimeout(() => setShown((count) => count + 1), delay);
      return () => window.clearTimeout(id);
    }
    const id = window.setTimeout(() => {
      setFinished(true);
      onFinishedRef.current();
    }, reduced ? 0 : 800);
    return () => window.clearTimeout(id);
  }, [finished, guesses.length, shown]);

  const latest = shown > 0 ? guesses[shown - 1] : null;
  const announcement = !latest
    ? ''
    : latest.movie
      ? `${names.get(latest.playerId) ?? 'Player'} guessed ${latest.movie.title}, rated ${latest.movie.rating.toFixed(1)}.`
      : `${names.get(latest.playerId) ?? 'Player'} missed.`;

  let headline = 'Nobody scores this round';
  let detail = `No guessed title matched ${actor.name}’s films.`;
  if (result.winnerIds.length === 1) {
    headline = `${winnerNames[0]} takes the round`;
    detail = `${result.best?.toFixed(1)} is the high rating.`;
  } else if (result.winnerIds.length > 1) {
    headline = `${formatNames(winnerNames)} tie the round`;
    detail = `Each locked ${result.best?.toFixed(1)}.`;
  }

  return (
    <div className="shell reveal">
      <header className="topbar">
        <div>
          <p className="brand">Movie Score</p>
          <p className="round-label">Round {round}</p>
        </div>
        <EndControl detail="This round’s ratings will count." onEnd={onEnd} />
      </header>
      <ScoreStrip players={players} leaders={finished ? result.winnerIds : []} />
      <section className="stage compact">
        <Portraits name={actor.name} images={actor.images.slice(0, 1)} />
        <h1 className="actor-name small">{actor.name}</h1>
      </section>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
      <ol className="tickets">
        {guesses.map((guess, index) => {
          const visible = index < shown;
          const won = finished && guess.movie && result.winnerIds.includes(guess.playerId);
          const seat = players.findIndex((entry) => entry.id === guess.playerId);
          const classes = ['ticket', visible ? '' : 'is-waiting', won ? 'winner' : ''].filter(Boolean).join(' ');
          return (
            <li key={`${guess.playerId}-${index}`} className={classes} data-seat={seat}>
              <div>
                <p className="ticket-name">{names.get(guess.playerId)}</p>
                <p className="ticket-title">
                  {guess.movie ? (
                    <>
                      {guess.movie.title} <span>{guess.movie.year}</span>
                    </>
                  ) : (
                    'No matching film'
                  )}
                </p>
              </div>
              <div className="rating-slot" aria-hidden={!visible}>
                {guess.movie ? (
                  <RatingFigure value={guess.movie.rating} active={visible} />
                ) : (
                  <span className="rating-num miss">{visible ? '—' : '–'}</span>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {finished ? (
        <div className="winner-banner is-pop" role="status">
          <h2>{headline}</h2>
          <p>{detail}</p>
          <button type="button" className="primary wide" onClick={onNext}>
            Next actor
          </button>
        </div>
      ) : (
        <p className="hint center">Ratings, one at a time.</p>
      )}
    </div>
  );
}
