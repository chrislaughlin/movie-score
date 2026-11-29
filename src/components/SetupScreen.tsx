import { useState } from 'react';
import { FooterNote } from './FooterNote.tsx';
import type { Player } from '../types.ts';

export function SetupScreen({
  actorCount,
  onStart,
}: {
  actorCount: number;
  onStart: (players: Player[]) => void;
}) {
  const [count, setCount] = useState(2);
  const [names, setNames] = useState<string[]>(() => Array.from({ length: 8 }, () => ''));

  const start = () => {
    const players = names.slice(0, count).map((name, index) => ({
      id: crypto.randomUUID(),
      name: name.trim().replace(/\s+/g, ' ') || `Player ${index + 1}`,
      score: 0,
    }));
    onStart(players);
  };

  return (
    <div className="shell setup">
      <h1 className="wordmark">Movie Score</h1>
      <p className="deck">
        An actor appears. Each player names one of their films. The highest IMDb rating takes the
        round.
      </p>
      <section className="panel" aria-labelledby="player-count-label">
        <h2 id="player-count-label">How many players?</h2>
        <div className="count-row" role="radiogroup" aria-label="Number of players">
          {Array.from({ length: 8 }, (_, index) => {
            const value = index + 1;
            const selected = count === value;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={selected}
                className={selected ? 'count selected' : 'count'}
                onClick={() => setCount(value)}
              >
                {value}
              </button>
            );
          })}
        </div>
        <div className="names">
          {names.slice(0, count).map((name, index) => (
            <label className="name-field" key={index}>
              <span>Player {index + 1}</span>
              <input
                value={name}
                maxLength={24}
                autoComplete="off"
                placeholder={`Player ${index + 1}`}
                enterKeyHint={index === count - 1 ? 'done' : 'next'}
                onChange={(event) => {
                  const next = names.slice();
                  next[index] = event.target.value;
                  setNames(next);
                }}
              />
            </label>
          ))}
        </div>
        <button type="button" className="primary wide" onClick={start}>
          Start the round
        </button>
        <p className="aside">{actorCount} actors in the deck. No login, no repeats until the deck runs out.</p>
      </section>
      <FooterNote />
    </div>
  );
}
