import Fuse from 'fuse.js';
import type { Movie } from './types.ts';

const NUMBER_WORDS: Record<string, string> = {
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  nine: '9',
  ten: '10',
  ii: '2',
  iii: '3',
  iv: '4',
  vi: '6',
  vii: '7',
  viii: '8',
  ix: '9',
};

const ARTICLES = new Set(['the', 'a', 'an']);
const ACCEPT = 0.78;

export type MatchMovie = Movie & { forms: string[] };

type FuseDoc = { id: string; form: string };

const fuseCache = new WeakMap<MatchMovie[], Fuse<FuseDoc>>();

export function normalizeTitle(input: string): string {
  const cleaned = input
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .replace(/&/g, ' and ')
    .replace(/['’]/g, '')
    .replace(/\b(chapter|part|volume|vol)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (!cleaned) return '';
  return cleaned
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => NUMBER_WORDS[token] ?? token)
    .join(' ');
}

function stripArticle(input: string): string {
  return input.replace(/^(the|a|an)\s+/, '');
}

export function prepareMovies(movies: readonly Movie[]): MatchMovie[] {
  return movies.map((movie) => {
    const forms = new Set<string>();
    for (const raw of [movie.title, movie.alias]) {
      if (!raw) continue;
      const norm = normalizeTitle(raw);
      if (!norm) continue;
      forms.add(norm);
      const stripped = stripArticle(norm);
      if (stripped) forms.add(stripped);
    }
    return { ...movie, forms: [...forms] };
  });
}

function levenshtein(left: string, right: string): number {
  if (left === right) return 0;
  if (!left.length) return right.length;
  if (!right.length) return left.length;
  const row = new Array<number>(right.length + 1);
  for (let column = 0; column <= right.length; column += 1) row[column] = column;
  for (let i = 1; i <= left.length; i += 1) {
    let previous = i - 1;
    row[0] = i;
    for (let j = 1; j <= right.length; j += 1) {
      const saved = row[j];
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + cost);
      previous = saved;
    }
  }
  return row[right.length];
}

function ratio(left: string, right: string): number {
  const max = Math.max(left.length, right.length);
  if (!max) return 1;
  return 1 - levenshtein(left, right) / max;
}

function contentTokens(input: string): string[] {
  return input.split(' ').filter((token) => token && !ARTICLES.has(token));
}

function tokenScore(queryTokens: string[], titleTokens: string[]): number {
  const used = new Set<number>();
  let matched = 0;
  for (const queryToken of queryTokens) {
    let bestIndex = -1;
    let best = 0;
    for (let index = 0; index < titleTokens.length; index += 1) {
      if (used.has(index)) continue;
      const titleToken = titleTokens[index];
      let similarity = 0;
      if (queryToken === titleToken) similarity = 1;
      else if (queryToken.length >= 4 && titleToken.length >= 4) {
        similarity = ratio(queryToken, titleToken);
      }
      if (similarity > best) {
        best = similarity;
        bestIndex = index;
      }
    }
    if (best >= 0.78 && bestIndex >= 0) {
      matched += best;
      used.add(bestIndex);
    }
  }
  if (!matched) return 0;
  const coverage = matched / queryTokens.length;
  const extras = Math.max(0, titleTokens.length - used.size);
  return Math.max(0, coverage - extras * 0.07);
}

function stringScore(query: string, title: string): number {
  if (!query || !title) return 0;
  if (query === title) return 1;
  const compactQuery = query.replace(/ /g, '');
  const compactTitle = title.replace(/ /g, '');
  if (compactQuery.length >= 4 && compactQuery === compactTitle) return 1;

  const queryStripped = stripArticle(query);
  const titleStripped = stripArticle(title);
  if (queryStripped && queryStripped === titleStripped) {
    const singleShort = !queryStripped.includes(' ') && queryStripped.length <= 5;
    if (query !== title && singleShort) return 0.78;
    return 1;
  }

  const queryTokens = contentTokens(queryStripped);
  const titleTokens = contentTokens(titleStripped);
  if (!queryTokens.length || !titleTokens.length) return 0;
  const edit = ratio(queryTokens.join(' '), titleTokens.join(' '));
  if (queryTokens.length === 1) {
    if (
      titleTokens.length > 1 &&
      queryTokens[0] === titleTokens[0] &&
      queryTokens[0].length >= 4 &&
      titleTokens.length <= 4
    ) {
      return Math.max(edit, 0.9 - (titleTokens.length - 1) * 0.06);
    }
    return edit;
  }
  return Math.max(edit, tokenScore(queryTokens, titleTokens));
}

function fuseFor(movies: MatchMovie[]): Fuse<FuseDoc> {
  const cached = fuseCache.get(movies);
  if (cached) return cached;
  const docs = movies.flatMap((movie) => movie.forms.map((form) => ({ id: movie.id, form })));
  const fuse = new Fuse(docs, {
    keys: ['form'],
    threshold: 0.4,
    ignoreLocation: true,
    includeScore: true,
    minMatchCharLength: 2,
  });
  fuseCache.set(movies, fuse);
  return fuse;
}

function fuseScores(query: string, movies: MatchMovie[]): Map<string, number> {
  const scores = new Map<string, number>();
  if (query.replace(/ /g, '').length < 3) return scores;
  for (const hit of fuseFor(movies).search(query, { limit: 8 })) {
    if (hit.score == null) continue;
    const previous = scores.get(hit.item.id);
    if (previous == null || hit.score < previous) scores.set(hit.item.id, hit.score);
  }
  return scores;
}

export function rankTitle(
  rawQuery: string,
  movies: readonly MatchMovie[],
): { movie: MatchMovie; score: number } | null {
  const queryNorm = normalizeTitle(rawQuery);
  const yearToken = queryNorm.split(' ').find((token) => /^(19|20)\d{2}$/.test(token)) ?? null;
  const queryWords = queryNorm
    .split(' ')
    .filter((token) => token && !/^(19|20)\d{2}$/.test(token))
    .join(' ')
    .trim();
  if (!queryWords || queryWords.replace(/ /g, '').length < 2) return null;

  const fuse = fuseScores(queryWords, movies as MatchMovie[]);
  const ranked: { movie: MatchMovie; score: number }[] = [];
  for (const movie of movies) {
    let bestString = 0;
    for (const form of movie.forms) {
      bestString = Math.max(bestString, stringScore(queryWords, form));
    }
    let score = bestString;
    const fuseScore = fuse.get(movie.id);
    if (fuseScore != null && fuseScore <= 0.32 && bestString >= 0.55) {
      const fuseSimilarity = 1 - fuseScore;
      if (fuseSimilarity > score) score = score * 0.6 + fuseSimilarity * 0.4;
    }
    const titleHasYear = yearToken
      ? movie.forms.some((form) => form.split(' ').includes(yearToken))
      : false;
    if (bestString >= 0.6 && yearToken && !titleHasYear) {
      score += movie.year === Number(yearToken) ? 0.12 : -0.16;
    }
    if (score >= ACCEPT) ranked.push({ movie, score });
  }
  if (!ranked.length) return null;
  ranked.sort((a, b) => b.score - a.score || (b.movie.votes ?? 0) - (a.movie.votes ?? 0));
  const best = ranked[0];
  const close = ranked.filter((entry) => best.score - entry.score <= 0.04);
  close.sort((a, b) => (b.movie.votes ?? 0) - (a.movie.votes ?? 0) || b.score - a.score);
  return close[0] ?? best;
}

export function matchBest(
  queries: readonly string[],
  movies: readonly MatchMovie[],
): { movie: MatchMovie; query: string; score: number } | null {
  let best: { movie: MatchMovie; query: string; score: number } | null = null;
  for (const query of queries) {
    const hit = rankTitle(query, movies);
    if (!hit) continue;
    if (!best || hit.score > best.score) best = { ...hit, query };
  }
  return best;
}
