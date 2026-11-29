import assert from 'node:assert/strict';
import test from 'node:test';
import { dataset } from './data/dataset.ts';
import { cueFor, distinctiveTokens, makeHint } from './hint.ts';
import type { Movie } from './types.ts';

function movie(partial: Partial<Movie> & Pick<Movie, 'title'>): Movie {
  return {
    id: partial.id ?? partial.title,
    title: partial.title,
    alias: partial.alias,
    year: partial.year ?? 2001,
    rating: partial.rating ?? 7.4,
    votes: partial.votes ?? 1000,
  };
}

test('a crafted hint does not quote the title or the rating', () => {
  const darkKnight = movie({ title: 'The Dark Knight', year: 2008, rating: 9.0, votes: 3000000 });
  const text = cueFor(darkKnight);
  assert.match(text, /clown|city/i);
  assert.equal(distinctiveTokens(text).some((token) => distinctiveTokens(darkKnight.title).includes(token)), false);
  assert.equal(text.includes('9.0'), false);
  assert.equal(text.toLowerCase().includes('dark knight'), false);
});

test('an unknown title falls back to the year', () => {
  const text = cueFor(movie({ title: 'Zzyzx Road', year: 2006, rating: 4.2 }));
  assert.match(text, /2006/);
  assert.equal(text.includes('4.2'), false);
  assert.equal(text.toLowerCase().includes('zzyzx'), false);
});

test('every shipped film gets a hint that hides the title and the rating', () => {
  const leaks: string[] = [];
  for (const actor of dataset.actors) {
    for (const film of actor.movies) {
      const text = cueFor(film);
      if (!text || text.length > 90) leaks.push(`${film.title}: length ${text.length}`);
      if (text.includes(film.rating.toFixed(1))) leaks.push(`${film.title}: rating in ${text}`);
      const blocked = new Set([...distinctiveTokens(film.title), ...distinctiveTokens(film.alias ?? '')]);
      for (const token of distinctiveTokens(text)) {
        if (blocked.has(token)) leaks.push(`${film.title}: cue "${text}" uses ${token}`);
      }
      const folded = film.title.toLowerCase();
      if (folded.length >= 6 && text.toLowerCase().includes(folded)) {
        leaks.push(`${film.title}: cue quotes the title`);
      }
    }
    const hint = makeHint(actor, 'player-1');
    assert.equal(actor.movies.some((film) => film.id === hint.movieId), true);
    assert.equal(hint.text, makeHint(actor, 'player-1').text);
  }
  assert.deepEqual(leaks.slice(0, 12), []);
});
