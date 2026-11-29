import assert from 'node:assert/strict';
import test from 'node:test';
import { applyRoundScores, drawActor, formatNames, roundResult, standings } from './game.ts';
import type { LockedGuess, Player } from './types.ts';

function guess(playerId: string, rating: number | null, title = 'Film'): LockedGuess {
  return {
    playerId,
    query: title,
    movie: rating == null ? null : { id: title, title, year: 2001, rating },
  };
}

test('the highest rating wins and ties share the round', () => {
  const single = roundResult([guess('a', 7.2), guess('b', 8.4), guess('c', null)]);
  assert.deepEqual(single.winnerIds, ['b']);
  assert.equal(single.best, 8.4);

  const tied = roundResult([guess('a', 7.1), guess('b', 7.1), guess('c', 6.4)]);
  assert.deepEqual([...tied.winnerIds].sort(), ['a', 'b']);
  const scored = applyRoundScores(
    [
      { id: 'a', name: 'A', score: 1 },
      { id: 'b', name: 'B', score: 0 },
      { id: 'c', name: 'C', score: 2 },
    ],
    tied.winnerIds,
  );
  assert.deepEqual(
    scored.map((player) => player.score),
    [2, 1, 2],
  );
});

test('a round of misses scores nobody', () => {
  const result = roundResult([guess('a', null), guess('b', null)]);
  assert.deepEqual(result.winnerIds, []);
  assert.equal(result.best, null);
});

test('actors are not repeated until the pool is exhausted', () => {
  const first = drawActor(['nm1', 'nm2', 'nm3'], ['nm1', 'nm2', 'nm3'], null);
  assert.equal(first.actorId, 'nm1');
  assert.deepEqual(first.queue, ['nm2', 'nm3']);

  const refilled = drawActor([], ['nm1', 'nm2', 'nm3', 'nm4'], 'nm1');
  assert.notEqual(refilled.actorId, 'nm1');
  assert.deepEqual([refilled.actorId, ...refilled.queue].sort(), ['nm1', 'nm2', 'nm3', 'nm4']);
});

test('standings and name lists', () => {
  const players: Player[] = [
    { id: 'a', name: 'Ada', score: 1 },
    { id: 'b', name: 'Bea', score: 3 },
    { id: 'c', name: 'Cy', score: 3 },
  ];
  assert.deepEqual(
    standings(players).map((player) => player.id),
    ['b', 'c', 'a'],
  );
  assert.equal(formatNames(['Ada']), 'Ada');
  assert.equal(formatNames(['Ada', 'Bea']), 'Ada and Bea');
  assert.equal(formatNames(['Ada', 'Bea', 'Cy']), 'Ada, Bea, and Cy');
});
