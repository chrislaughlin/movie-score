import { useEffect, useMemo, useReducer, useState } from 'react';
import { dataset } from './data/dataset.ts';
import { initialState } from './game.ts';
import { reducer } from './reducer.ts';
import type { GameState, Player } from './types.ts';
import { FinalScreen } from './components/FinalScreen.tsx';
import { PlayScreen } from './components/PlayScreen.tsx';
import { RevealScreen } from './components/RevealScreen.tsx';
import { SetupScreen } from './components/SetupScreen.tsx';

const storageKey = `movie-score:${dataset.generatedAt}`;

function restore(actorIds: Set<string>): GameState {
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return initialState;
    const parsed = JSON.parse(raw) as Partial<GameState>;
    if (!parsed || (parsed.phase !== 'turn' && parsed.phase !== 'reveal' && parsed.phase !== 'done')) {
      return initialState;
    }
    if (!parsed.actorId || !actorIds.has(parsed.actorId)) return initialState;
    if (!Array.isArray(parsed.players) || parsed.players.length < 1 || parsed.players.length > 8) {
      return initialState;
    }
    return { ...initialState, ...parsed, players: parsed.players };
  } catch {
    return initialState;
  }
}

export default function App() {
  const actors = useMemo(() => new Map(dataset.actors.map((actor) => [actor.id, actor])), []);
  const actorIds = useMemo(() => [...actors.keys()], [actors]);
  const [state, dispatch] = useReducer(reducer, undefined, () => restore(new Set(actorIds)));
  const [skipCeremony, setSkipCeremony] = useState(
    () => state.phase === 'turn' || state.phase === 'reveal' || state.phase === 'done',
  );

  useEffect(() => {
    if (state.phase === 'setup') sessionStorage.removeItem(storageKey);
    else sessionStorage.setItem(storageKey, JSON.stringify(state));
  }, [state]);

  const actor = state.actorId ? actors.get(state.actorId) : undefined;
  const phase = state.phase === 'setup' || !actor ? 'setup' : state.phase;
  useEffect(() => {
    document.body.dataset.phase = phase;
    const chrome: Record<string, string> = {
      setup: '#3ecf62',
      turn: '#ffd23a',
      reveal: '#4d5cff',
      done: '#ff8a3d',
    };
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', chrome[phase] ?? '#3ecf62');
  }, [phase]);

  if (state.phase === 'setup' || !actor) {
    return (
      <SetupScreen
        actorCount={dataset.actorCount}
        onStart={(players: Player[]) => {
          setSkipCeremony(false);
          dispatch({ type: 'start', players, actorIds });
        }}
      />
    );
  }

  if (state.phase === 'done') {
    return (
      <FinalScreen
        players={state.players}
        rounds={state.completedRounds}
        onAgain={() => {
          setSkipCeremony(false);
          dispatch({ type: 'again', actorIds });
        }}
        onMenu={() => dispatch({ type: 'menu' })}
      />
    );
  }

  if (state.phase === 'reveal') {
    return (
      <RevealScreen
        key={`${actor.id}-${state.round}`}
        actor={actor}
        players={state.players}
        guesses={state.guesses}
        round={state.round}
        alreadyDone={state.revealDone}
        onFinished={() => dispatch({ type: 'reveal-finished' })}
        onNext={() => {
          setSkipCeremony(false);
          dispatch({ type: 'next', actorIds });
        }}
        onEnd={() => dispatch({ type: 'end' })}
      />
    );
  }

  return (
    <PlayScreen
      key={`${actor.id}-${state.round}`}
      actor={actor}
      players={state.players}
      order={state.order}
      turnIndex={state.turnIndex}
      round={state.round}
      skipCeremony={skipCeremony}
      onLock={(guess) => dispatch({ type: 'lock', guess })}
      onEnd={() => dispatch({ type: 'end' })}
    />
  );
}
