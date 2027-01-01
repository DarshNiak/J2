import { expect, it } from 'vitest';
import { cleanBoard, closeClue, emptyBoard, finalists, finishFinal, isOpen, liveScore, mark, maxWager, minWager, newGame, nextRound, openClue, roundDone, setScore, undoClue } from '../src/model';
import { sample } from '../src/sample';
import { decodeBoard, encodeBoard } from '../src/share';

const start = () => newGame(sample(), ['A', 'B'], 0, false);

it('the sample board is complete, with one Daily Double', () => {
  const clues = sample().rounds.flat().flatMap(c => c.clues);
  expect(clues.length).toBe(30);
  expect(clues.every(c => c.q && c.a)).toBe(true);
  expect(clues.filter(c => c.dd).length).toBe(1);
});
it('wrong loses, right wins, and the winner picks next', () => {
  const g = start();
  openClue(g, 0, 1); mark(g, 0, false); mark(g, 1, true);
  expect([liveScore(g, 0), liveScore(g, 1)]).toEqual([-400, 400]);
  closeClue(g);
  expect(g.players.map(p => p.score)).toEqual([-400, 400]);
  expect(g.control).toBe(1);
  expect(isOpen(g, 0, 1)).toBe(false);
});
it('only one player can be right, and a mark can be taken back', () => {
  const g = start();
  openClue(g, 0, 0); mark(g, 0, true); mark(g, 1, true);
  expect(g.active!.marks).toEqual([null, true]);
  mark(g, 1, true);
  expect(g.active!.marks).toEqual([null, null]);
});
it('undo re-opens the clue and keeps hand-set scores', () => {
  const g = start();
  openClue(g, 0, 0); mark(g, 0, true); closeClue(g);
  setScore(g, 0, 700); // +500 by hand
  undoClue(g);
  expect(g.players[0].score).toBe(500);
  expect(g.active!.marks[0]).toBe(true);
  expect(isOpen(g, 0, 0)).toBe(true);
});
it('a Daily Double scores the bet', () => {
  const g = start();
  openClue(g, 1, 3);
  expect(g.active!.stage).toBe('wager');
  expect(maxWager(g, 0)).toBe(1000);
  g.active!.wager = 850; mark(g, 0, true); closeClue(g);
  expect(g.players[0].score).toBe(850);
});
it('random doubles: one in round 1, two in round 2', () => {
  const b = sample(); b.rounds.push(sample().rounds[0]);
  const g = newGame(b, ['A'], 0, true);
  expect(g.board.rounds.map(r => r.flatMap(c => c.clues).filter(c => c.dd).length)).toEqual([1, 2]);
  expect(b.rounds[0][1].clues[3].dd).toBe(true); // the board itself is not changed
});
it('final: only players with money take part', () => {
  const g = start();
  g.players[0].score = 1000; g.players[1].score = -200;
  nextRound(g);
  expect(g.phase).toBe('final');
  expect(finalists(g)).toEqual([0]);
  g.final!.wagers[0] = 1000; g.final!.marks[0] = false;
  finishFinal(g);
  expect(g.players.map(p => p.score)).toEqual([0, -200]);
  expect(g.phase).toBe('done');
});
it('empty questions and categories are left out; an empty round is skipped', () => {
  const b = emptyBoard();
  b.rounds.push(emptyBoard().rounds[0]);
  b.rounds[1][2].clues[4].q = 'Only one';
  const g = newGame(b, ['A'], 0, false);
  expect(g.round).toBe(1);
  expect(g.board.rounds[1].length).toBe(1);
  openClue(g, 0, 4); mark(g, 0, true); closeClue(g);
  expect(g.players[0].score).toBe(2000);
  expect(roundDone(g)).toBe(true);
  nextRound(g);
  expect(g.phase).toBe('done');
});
it('a shared link carries the whole board, in any script', async () => {
  const b = sample(); b.title = 'घर का खेल 🎉';
  const code = await encodeBoard(b);
  expect(code).toMatch(/^[\w-]+$/);
  const { id: _, ...got } = (await decodeBoard(code))!;
  const { id: __, ...want } = b;
  expect(got).toEqual(want);
  expect(await decodeBoard(code.slice(0, 200))).toBeNull();
});
it('junk is refused or repaired', () => {
  expect(cleanBoard(null)).toBeNull();
  expect(cleanBoard({ rounds: [] })).toBeNull();
  expect(cleanBoard({ rounds: [[{ name: 5, clues: 'x' }]] })!.rounds[0][0].clues.length).toBe(5);
});
it('values can start at $1, and older boards keep $200', () => {
  const b = { ...sample(), step: 1 };
  const g = newGame(b, ['A'], 0, false);
  openClue(g, 0, 4); mark(g, 0, true); closeClue(g);
  expect(g.players[0].score).toBe(5);
  expect([minWager(g), maxWager(g, 0)]).toEqual([1, 5]);
  const { step: _, ...old } = sample();
  expect(cleanBoard(old)!.step).toBe(200);
});
