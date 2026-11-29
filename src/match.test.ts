import assert from 'node:assert/strict';
import test from 'node:test';
import { matchBest, prepareMovies } from './match.ts';
import type { Movie } from './types.ts';

const movies = prepareMovies([
  { id: 'inception', title: 'Inception', year: 2010, rating: 8.8, votes: 2500000 },
  { id: 'dk', title: 'The Dark Knight', year: 2008, rating: 9.0, votes: 3000000 },
  { id: 'dkr', title: 'The Dark Knight Rises', year: 2012, rating: 8.4, votes: 1900000 },
  { id: 'jw2', title: 'John Wick: Chapter 2', year: 2017, rating: 7.5, votes: 500000 },
  { id: 'jw3', title: 'John Wick: Chapter 3 – Parabellum', year: 2019, rating: 7.4, votes: 450000 },
  { id: 'dune21', title: 'Dune', year: 2021, rating: 8.0, votes: 900000 },
  { id: 'dune84', title: 'Dune', year: 1984, rating: 6.3, votes: 180000 },
  { id: 'dune2', title: 'Dune: Part Two', year: 2024, rating: 8.5, votes: 700000 },
  { id: 'up', title: 'Up', year: 2009, rating: 8.3, votes: 1100000 },
  { id: 'heat', title: 'Heat', year: 1995, rating: 8.3, votes: 750000 },
  { id: 'theheat', title: 'The Heat', year: 2013, rating: 6.6, votes: 200000 },
  { id: 'it', title: 'It', year: 2017, rating: 7.3, votes: 600000 },
  { id: 'parasite', title: 'Parasite', alias: 'Gisaengchung', year: 2019, rating: 8.5, votes: 1000000 },
] satisfies Movie[]);

function idOf(query: string): string | null {
  return matchBest([query], movies)?.movie.id ?? null;
}

test('exact and article-free titles match the intended film', () => {
  assert.equal(idOf('Inception'), 'inception');
  assert.equal(idOf('the dark knight'), 'dk');
  assert.equal(idOf('dark knight'), 'dk');
  assert.equal(idOf('dark knight rises'), 'dkr');
  assert.equal(idOf('Up'), 'up');
  assert.equal(idOf('it'), 'it');
});

test('a one-character miss still matches', () => {
  assert.equal(idOf('incepton'), 'inception');
  assert.equal(idOf('dark knigh'), 'dk');
});

test('sequels and years stay distinct', () => {
  assert.equal(idOf('john wick 2'), 'jw2');
  assert.equal(idOf('john wick chapter two'), 'jw2');
  assert.equal(idOf('dune'), 'dune21');
  assert.equal(idOf('dune part two'), 'dune2');
  assert.equal(idOf('dune 2024'), 'dune2');
  assert.equal(idOf('dune 1984'), 'dune84');
});

test('short titles do not collapse into a different film', () => {
  assert.equal(idOf('heat'), 'heat');
  assert.equal(idOf('the heat'), 'theheat');
});

test('original-language aliases match', () => {
  assert.equal(idOf('gisaengchung'), 'parasite');
});

test('unrelated speech scores nothing', () => {
  assert.equal(idOf('zzzz banana phone'), null);
  assert.equal(idOf('avatar'), null);
  assert.equal(idOf(''), null);
});

test('speech alternatives prefer the phrase that actually matches', () => {
  const hit = matchBest(['exception', 'inception'], movies);
  assert.equal(hit?.movie.id, 'inception');
});
