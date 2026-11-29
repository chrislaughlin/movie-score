import { applyRoundScores, freshRound, initialState, roundResult } from './game.ts';
import type { GameState, LockedGuess, Player } from './types.ts';

export type Action =
  | { type: 'start'; players: Player[]; actorIds: string[] }
  | { type: 'lock'; guess: LockedGuess }
  | { type: 'reveal-finished' }
  | { type: 'next'; actorIds: string[] }
  | { type: 'end' }
  | { type: 'again'; actorIds: string[] }
  | { type: 'menu' }
  | { type: 'restore'; state: GameState };

function scoreIfNeeded(state: GameState): GameState {
  if (state.roundScored) return state;
  const { winnerIds } = roundResult(state.guesses);
  return {
    ...state,
    players: applyRoundScores(state.players, winnerIds),
    roundScored: true,
    revealDone: true,
    completedRounds: state.completedRounds + 1,
  };
}

export function reducer(state: GameState, action: Action): GameState {
  switch (action.type) {
    case 'restore':
      return action.state;
    case 'start':
      return freshRound(
        action.players.map((player) => ({ ...player, score: 0 })),
        action.actorIds,
        null,
        [],
        1,
        0,
      );
    case 'lock': {
      const guesses = [...state.guesses, action.guess];
      if (guesses.length >= state.order.length) {
        return { ...state, guesses, phase: 'reveal', revealDone: false, roundScored: false };
      }
      return { ...state, guesses, turnIndex: state.turnIndex + 1 };
    }
    case 'reveal-finished':
      return scoreIfNeeded({ ...state, revealDone: true });
    case 'next': {
      if (!state.actorId) return state;
      const scored = state.phase === 'reveal' ? scoreIfNeeded(state) : state;
      return freshRound(
        scored.players,
        action.actorIds,
        scored.actorId,
        scored.queue,
        scored.round + 1,
        scored.completedRounds,
      );
    }
    case 'end': {
      const scored = state.phase === 'reveal' ? scoreIfNeeded(state) : state;
      return { ...scored, phase: 'done' };
    }
    case 'again':
      return freshRound(
        state.players.map((player) => ({ ...player, score: 0 })),
        action.actorIds,
        null,
        [],
        1,
        0,
      );
    case 'menu':
      return initialState;
    default:
      return state;
  }
}
