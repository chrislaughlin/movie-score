export type Movie = {
  id: string;
  title: string;
  alias?: string;
  year: number;
  rating: number;
  votes: number;
};

export type Actor = {
  id: string;
  name: string;
  images: string[];
  movies: Movie[];
};

export type Dataset = {
  generatedAt: string;
  imdbDumpDate: string;
  source: string;
  licenseNote: string;
  selection: {
    tier: string;
    minVotes: number;
    recentYear: number;
    maxMoviesPerActor: number;
    livingOrDiedAfter: number;
  };
  actorCount: number;
  creditCount: number;
  uniqueMovieCount: number;
  photoCounts: { threeOrMore: number; atLeastOne: number; none: number };
  actors: Actor[];
};

export type Player = {
  id: string;
  name: string;
  score: number;
};

export type LockedMovie = {
  id: string;
  title: string;
  year: number;
  rating: number;
};

export type LockedGuess = {
  playerId: string;
  query: string;
  movie: LockedMovie | null;
};

export type Phase = 'setup' | 'turn' | 'reveal' | 'done';

export type GameState = {
  players: Player[];
  phase: Phase;
  queue: string[];
  actorId: string | null;
  order: string[];
  turnIndex: number;
  guesses: LockedGuess[];
  round: number;
  roundScored: boolean;
  revealDone: boolean;
  completedRounds: number;
};
