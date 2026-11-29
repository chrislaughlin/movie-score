import { useEffect, useMemo, useRef, useState } from 'react';
import { makeHint } from '../hint.ts';
import { matchBest, prepareMovies } from '../match.ts';
import type { Actor, LockedGuess, Player } from '../types.ts';
import { useSpeech } from '../useSpeech.ts';
import { CardPackDeal } from './CardPackDeal.tsx';
import { EndControl } from './EndControl.tsx';
import { Portraits } from './Portraits.tsx';
import { RoundIntro } from './RoundIntro.tsx';
import { ScoreStrip } from './ScoreStrip.tsx';
import { TurnHandoff } from './TurnHandoff.tsx';

type Beat = 'intro' | 'deal' | 'photos' | 'handoff' | 'ready';

function MicIcon() {
  return (
    <svg className="mic" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2Z"
      />
    </svg>
  );
}

function initialBeat(skipCeremony: boolean, turnIndex: number): Beat {
  if (turnIndex > 0) return 'handoff';
  if (skipCeremony) return 'ready';
  return 'intro';
}

export function PlayScreen({
  actor,
  players,
  order,
  turnIndex,
  round,
  skipCeremony = false,
  onLock,
  onEnd,
}: {
  actor: Actor;
  players: readonly Player[];
  order: readonly string[];
  turnIndex: number;
  round: number;
  skipCeremony?: boolean;
  onLock: (guess: LockedGuess) => void;
  onEnd: () => void;
}) {
  const [beat, setBeat] = useState<Beat>(() => initialBeat(skipCeremony, turnIndex));
  const [seenTurn, setSeenTurn] = useState(turnIndex);
  if (turnIndex !== seenTurn) {
    setSeenTurn(turnIndex);
    if (turnIndex > 0) setBeat('handoff');
  }
  const player = players.find((entry) => entry.id === order[turnIndex]);
  const next = players.find((entry) => entry.id === order[turnIndex + 1]);
  const ready = beat === 'ready';
  const showStage = beat === 'photos' || beat === 'handoff' || beat === 'ready';
  const ceremony = beat === 'intro' || beat === 'deal';

  if (!player) return null;

  return (
    <div className="shell play" data-beat={beat} data-dealing={ceremony ? '' : undefined}>
      <header className="topbar">
        <div>
          <p className="brand">Movie Score</p>
          <p className="round-label">Round {round}</p>
        </div>
        <EndControl detail="This round won’t be scored." onEnd={onEnd} />
      </header>
      <ScoreStrip players={players} currentId={ready ? player.id : null} />

      {beat === 'intro' ? (
        <RoundIntro round={round} onDone={() => setBeat('deal')} />
      ) : null}

      {beat === 'deal' ? (
        <CardPackDeal
          key={`${actor.id}-${round}-deal`}
          players={players}
          order={order}
          onDone={() => setBeat('photos')}
        />
      ) : null}

      {showStage ? (
        <>
          <section className="stage">
            <h1 className="actor-name">{actor.name}</h1>
            <Portraits
              name={actor.name}
              images={actor.images}
              animateIn={beat === 'photos'}
              onReady={beat === 'photos' ? () => setBeat('ready') : undefined}
            />
          </section>
          {beat === 'handoff' ? (
            <TurnHandoff
              key={`${actor.id}-${player.id}-${turnIndex}`}
              name={player.name}
              seat={players.findIndex((entry) => entry.id === player.id)}
              onDone={() => setBeat('ready')}
            />
          ) : null}
          {ready ? (
            <TurnPanel
              key={`${actor.id}-${player.id}-${turnIndex}`}
              actor={actor}
              player={player}
              seat={players.findIndex((entry) => entry.id === player.id)}
              nextName={next?.name ?? null}
              isLast={turnIndex >= order.length - 1}
              onLock={onLock}
            />
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function TurnPanel({
  actor,
  player,
  seat,
  nextName,
  isLast,
  onLock,
}: {
  actor: Actor;
  player: Player;
  seat: number;
  nextName: string | null;
  isLast: boolean;
  onLock: (guess: LockedGuess) => void;
}) {
  const movies = useMemo(() => prepareMovies(actor.movies), [actor.movies]);
  const [typed, setTyped] = useState('');
  const [clue, setClue] = useState<string | null>(null);
  const [clueSpent, setClueSpent] = useState(false);
  const [review, setReview] = useState<{
    query: string;
    movieTitle: string | null;
    year: number | null;
    movieId: string | null;
    rating: number | null;
  } | null>(null);
  const [holding, setHolding] = useState<string | null>(null);
  const live = useRef(true);

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  const consider = (phrases: string[]) => {
    const cleaned = phrases.map((phrase) => phrase.trim()).filter(Boolean);
    if (!cleaned.length) return;
    const hit = matchBest(cleaned, movies);
    setReview({
      query: hit?.query ?? cleaned[0],
      movieTitle: hit?.movie.title ?? null,
      year: hit?.movie.year ?? null,
      movieId: hit?.movie.id ?? null,
      rating: hit?.movie.rating ?? null,
    });
  };

  const speech = useSpeech(consider);

  const lock = (asMiss: boolean) => {
    if (!review || holding) return;
    const guess: LockedGuess = {
      playerId: player.id,
      query: review.query,
      movie:
        !asMiss && review.movieId && review.movieTitle && review.year != null && review.rating != null
          ? {
              id: review.movieId,
              title: review.movieTitle,
              year: review.year,
              rating: review.rating,
            }
          : null,
    };
    const message = isLast
      ? 'Locked in. Here come the ratings.'
      : `Locked in. Hand it to ${nextName ?? 'the next player'}.`;
    setHolding(message);
    window.setTimeout(() => {
      if (live.current) onLock(guess);
    }, 700);
  };

  const reviewTone = review ? (review.movieTitle ? 'hit' : 'miss') : undefined;

  return (
    <section className="turn" data-seat={seat} aria-live="polite">
      <h2>{player.name}</h2>
      <p className="hint">Name any feature film they acted in.</p>
      <div className="clue-row">
        <button
          type="button"
          className="clue-btn"
          onClick={() => {
            if (clue) {
              setClueSpent(true);
              return;
            }
            setClue(makeHint(actor, player.id).text);
          }}
        >
          Hint
        </button>
        {clue ? (
          <p className="clue" role="status">
            {clue}
          </p>
        ) : null}
        {clueSpent ? <p className="clue spent">You've used your hint.</p> : null}
      </div>
      {holding ? (
        <p className="hold is-lock">{holding}</p>
      ) : (
        <>
          {speech.supported ? (
            <button
              type="button"
              className={speech.listening ? 'speak is-listening' : 'speak'}
              aria-pressed={speech.listening}
              onClick={() => {
                setReview(null);
                if (speech.listening) speech.stop();
                else speech.start();
              }}
            >
              <MicIcon />
              {speech.listening ? 'Listening…' : 'Speak'}
            </button>
          ) : (
            <p className="help">This browser can’t use the microphone. Type a title below.</p>
          )}
          <p className="heard" aria-live="polite">
            {speech.listening ? speech.interim || 'Say a movie title…' : speech.interim}
          </p>
          {speech.error ? <p className="help error">{speech.error}</p> : null}
          <p className="speech-note">The microphone uses your browser’s speech recognition.</p>
          <form
            className="type-row"
            onSubmit={(event) => {
              event.preventDefault();
              const query = typed.trim();
              if (query) consider([query]);
            }}
          >
            <label className="grow" htmlFor="title-entry">
              <span className="sr-only">Type a movie title</span>
              <input
                id="title-entry"
                value={typed}
                placeholder="or type a title"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="done"
                onChange={(event) => setTyped(event.target.value)}
              />
            </label>
            <button type="submit" className="secondary">
              Check
            </button>
          </form>
          {review ? (
            <div
              key={`${reviewTone}-${review.query}-${review.movieId ?? 'miss'}`}
              className={`review is-${reviewTone}`}
              data-tone={reviewTone}
            >
              <p className="heard">Heard “{review.query}”</p>
              {review.movieTitle ? (
                <>
                  <p className="match-label">That’s this film</p>
                  <p className="match-title">
                    {review.movieTitle}
                    <span>{review.year}</span>
                  </p>
                  <div className="review-actions">
                    <button type="button" className="primary" onClick={() => lock(false)}>
                      Lock it in
                    </button>
                    <button type="button" className="text-btn" onClick={() => setReview(null)}>
                      Try again
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="match-label">No film by that title for {actor.name}.</p>
                  <div className="review-actions">
                    <button type="button" className="primary" onClick={() => setReview(null)}>
                      Try again
                    </button>
                    <button type="button" className="text-btn" onClick={() => lock(true)}>
                      Take the miss
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
