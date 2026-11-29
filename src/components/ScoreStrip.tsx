import type { Player } from '../types.ts';

export function ScoreStrip({
  players,
  currentId,
  leaders,
}: {
  players: readonly Player[];
  currentId?: string | null;
  leaders?: readonly string[];
}) {
  const lead = new Set(leaders ?? []);
  return (
    <div className="scores" aria-label="Scores">
      {players.map((player, index) => {
        const classes = [
          'chip',
          player.id === currentId ? 'current' : '',
          lead.has(player.id) ? 'leader' : '',
        ]
          .filter(Boolean)
          .join(' ');
        return (
          <div key={player.id} className={classes} data-seat={index}>
            <span>{player.name}</span>
            <strong>{player.score}</strong>
          </div>
        );
      })}
    </div>
  );
}
