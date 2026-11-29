import type { GameState, LockedGuess, Player } from './types.ts';

export function shuffle<T>(items: readonly T[]): T[] {
  const next = items.slice();
  for (let index = next.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    const current = next[index];
    next[index] = next[swapIndex];
    next[swapIndex] = current;
  }
  return next;
}

export function drawActor(
  queue: readonly string[],
  allIds: readonly string[],
  previousId: string | null,
): { actorId: string; queue: string[] } {
  let next = queue.slice();
  if (next.length === 0) {
    next = shuffle(allIds);
    if (previousId && next.length > 1 && next[0] === previousId) {
      const first = next.shift();
      if (first) next.push(first);
    }
  }
  const actorId = next[0];
  if (!actorId) throw new Error('The dataset has no actors.');
  return { actorId, queue: next.slice(1) };
}

export function roundResult(guesses: readonly LockedGuess[]): {
  winnerIds: string[];
  best: number | null;
} {
  let bestTenths: number | null = null;
  for (const guess of guesses) {
    if (!guess.movie) continue;
    const tenths = Math.round(guess.movie.rating * 10);
    if (bestTenths === null || tenths > bestTenths) bestTenths = tenths;
  }
  if (bestTenths === null) return { winnerIds: [], best: null };
  const winnerIds = [
    ...new Set(
      guesses
        .filter((guess) => guess.movie && Math.round(guess.movie.rating * 10) === bestTenths)
        .map((guess) => guess.playerId),
    ),
  ];
  return { winnerIds, best: bestTenths / 10 };
}

export function applyRoundScores(players: readonly Player[], winnerIds: readonly string[]): Player[] {
  const winners = new Set(winnerIds);
  return players.map((player) =>
    winners.has(player.id) ? { ...player, score: player.score + 1 } : player,
  );
}

export function standings(players: readonly Player[]): Player[] {
  return players
    .map((player, index) => ({ player, index }))
    .sort((a, b) => b.player.score - a.player.score || a.index - b.index)
    .map((entry) => entry.player);
}

export function formatNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`;
}

export const initialState: GameState = {
  players: [],
  phase: 'setup',
  queue: [],
  actorId: null,
  order: [],
  turnIndex: 0,
  guesses: [],
  round: 0,
  roundScored: false,
  revealDone: false,
  completedRounds: 0,
};

export function freshRound(
  players: Player[],
  actorIds: readonly string[],
  previousActorId: string | null,
  queue: readonly string[],
  round: number,
  completedRounds: number,
): GameState {
  const drawn = drawActor(queue, actorIds, previousActorId);
  return {
    players,
    phase: 'turn',
    queue: drawn.queue,
    actorId: drawn.actorId,
    order: shuffle(players.map((player) => player.id)),
    turnIndex: 0,
    guesses: [],
    round,
    roundScored: false,
    revealDone: false,
    completedRounds,
  };
}
