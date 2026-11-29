import { formatNames, standings } from '../game.ts';
import type { Player } from '../types.ts';
import { FooterNote } from './FooterNote.tsx';

export function FinalScreen({
  players,
  rounds,
  onAgain,
  onMenu,
}: {
  players: readonly Player[];
  rounds: number;
  onAgain: () => void;
  onMenu: () => void;
}) {
  const ranked = standings(players);
  const top = ranked[0]?.score ?? 0;
  const winners = ranked.filter((player) => player.score === top && top > 0);
  const headline =
    winners.length === 0
      ? 'Nobody scored.'
      : winners.length === 1
        ? `${winners[0].name} wins the night.`
        : `${formatNames(winners.map((player) => player.name))} share the night.`;

  return (
    <div className="shell final">
      <h1 className="wordmark">{headline}</h1>
      <p className="deck">
        Movie Score · {rounds} {rounds === 1 ? 'round' : 'rounds'}
      </p>
      <ol className="standings">
        {ranked.map((player) => (
          <li key={player.id} className={player.score === top && top > 0 ? 'champ' : ''}>
            <span>{player.name}</span>
            <strong>{player.score}</strong>
          </li>
        ))}
      </ol>
      <div className="final-actions">
        <button type="button" className="primary wide" onClick={onAgain}>
          Same players, new game
        </button>
        <button type="button" className="secondary wide" onClick={onMenu}>
          New players
        </button>
      </div>
      <FooterNote />
    </div>
  );
}
