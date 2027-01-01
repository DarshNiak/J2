// Boards (the questions) and games (one play-through). Pure logic, no DOM.

export interface Clue { q: string; a: string; dd: boolean }
export interface Category { name: string; clues: Clue[] }
export interface Final { cat: string; q: string; a: string }
/** `step` is the value of the first row; the rows go up by it. */
export interface Board { id: string; title: string; step: number; rounds: Category[][]; final: Final | null }

export interface Player { name: string; score: number }
/** The clue on screen. Marks only count once it is closed, so a mis-tap can be changed. */
export interface Active {
  cat: number; row: number;
  stage: 'wager' | 'clue' | 'answer';
  player: number | null; wager: number;
  marks: (boolean | null)[];
}
export interface FinalState { stage: 'wager' | 'clue' | 'answer'; wagers: number[]; marks: (boolean | null)[] }
interface Snapshot { scores: number[]; used: string[]; active: Active; control: number }
export interface Game {
  board: Board; players: Player[]; timer: number;
  phase: 'board' | 'final' | 'done';
  round: number; used: string[]; control: number;
  active: Active | null; final: FinalState | null;
  undo: Snapshot[];
}

export const ROWS = 5, MAX_CATS = 6, MAX_PLAYERS = 6;
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const emptyCategory = (): Category => ({ name: '', clues: Array.from({ length: ROWS }, () => ({ q: '', a: '', dd: false })) });
export const emptyBoard = (): Board => ({ id: newId(), title: '', step: 200, rounds: [Array.from({ length: MAX_CATS }, emptyCategory)], final: null });

export const STEPS = [1, 10, 100, 200];
export const clueValue = (b: Board, round: number, row: number) => (round + 1) * b.step * (row + 1);
export const money = (n: number) => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US');
export const hasClue = (c: Clue) => c.q.trim() !== '';
export const clueCount = (b: Board) => b.rounds.flat().flatMap(c => c.clues).filter(hasClue).length;
export const hasFinal = (b: Board) => !!b.final?.q.trim();

/** Turn anything (a file, a shared link, old storage) into a valid board, or null. */
export function cleanBoard(x: any): Board | null {
  if (!x || typeof x !== 'object' || !Array.isArray(x.rounds)) return null;
  const s = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
  const rounds: Category[][] = x.rounds.slice(0, 2).filter(Array.isArray).map((r: any[]) => r.slice(0, MAX_CATS).map(c => ({
    name: s(c?.name, 80),
    clues: Array.from({ length: ROWS }, (_, i) => {
      const k = Array.isArray(c?.clues) ? c.clues[i] : null;
      return { q: s(k?.q, 600), a: s(k?.a, 300), dd: k?.dd === true };
    }),
  })));
  if (!rounds.length || rounds.some(r => !r.length)) return null;
  const f = x.final;
  return {
    id: s(x.id, 40) || newId(), title: s(x.title, 80), step: STEPS.includes(x.step) ? x.step : 200, rounds,
    final: f && typeof f === 'object' ? { cat: s(f.cat, 80), q: s(f.q, 600), a: s(f.a, 300) } : null,
  };
}

export function newGame(src: Board, names: string[], timer: number, randomDoubles: boolean, rnd = Math.random): Game {
  const board: Board = structuredClone(src);
  // a round without a single question is not played
  board.rounds = board.rounds.map(r => r.filter(c => c.clues.some(hasClue)));
  if (randomDoubles) board.rounds.forEach((r, ri) => {
    const open = r.flatMap(c => c.clues);
    open.forEach(c => { c.dd = false; });
    const pool = open.filter(hasClue);
    for (let n = 0; n <= ri && pool.length; n++) pool.splice(Math.floor(rnd() * pool.length), 1)[0].dd = true;
  });
  const g: Game = {
    board, players: names.map(name => ({ name, score: 0 })), timer, phase: 'board',
    round: -1, used: [], control: 0, active: null, final: null, undo: [],
  };
  nextRound(g);
  return g;
}

const key = (round: number, cat: number, row: number) => `${round}-${cat}-${row}`;
export const isOpen = (g: Game, cat: number, row: number) =>
  hasClue(g.board.rounds[g.round][cat].clues[row]) && !g.used.includes(key(g.round, cat, row));
export const roundDone = (g: Game) =>
  g.board.rounds[g.round].every((c, ci) => c.clues.every((_, i) => !isOpen(g, ci, i)));

/** What comes after this round. */
export function upNext(g: Game): number | 'final' | 'done' {
  for (let r = g.round + 1; r < g.board.rounds.length; r++) if (g.board.rounds[r].length) return r;
  return hasFinal(g.board) ? 'final' : 'done';
}
export function nextRound(g: Game) {
  const n = upNext(g);
  g.active = null; g.undo = [];
  if (n === 'done') g.phase = 'done';
  else if (n === 'final') {
    g.phase = 'final';
    g.final = { stage: 'wager', wagers: g.players.map(() => 0), marks: g.players.map(() => null) };
  } else {
    // the player in last place picks first in the second round
    if (g.round >= 0) g.control = g.players.reduce((lo, p, i) => (p.score < g.players[lo].score ? i : lo), 0);
    g.round = n;
  }
}

export const activeClue = (g: Game) => g.board.rounds[g.round][g.active!.cat].clues[g.active!.row];
export function openClue(g: Game, cat: number, row: number) {
  if (!isOpen(g, cat, row)) return;
  const dd = g.board.rounds[g.round][cat].clues[row].dd;
  g.active = { cat, row, stage: dd ? 'wager' : 'clue', player: dd ? g.control : null, wager: 0, marks: g.players.map(() => null) };
}
/** A Daily Double player may bet all they have, or the top value of the round if that is more. */
export const maxWager = (g: Game, player: number) => Math.max(g.players[player].score, clueValue(g.board, g.round, ROWS - 1));
export const minWager = (g: Game) => (g.board.step < 5 ? 1 : 5);
export const stake = (g: Game) => (g.active!.player !== null ? g.active!.wager : clueValue(g.board, g.round, g.active!.row));

export function mark(g: Game, player: number, right: boolean) {
  const m = g.active!.marks;
  if (m[player] === right) { m[player] = null; return; }
  if (right) m.forEach((v, i) => { if (v) m[i] = null; }); // only one player can be right
  m[player] = right;
}
export const liveScore = (g: Game, i: number) => {
  const m = g.active?.marks[i];
  return g.players[i].score + (m == null ? 0 : m ? stake(g) : -stake(g));
};
export function closeClue(g: Game) {
  const a = g.active!;
  g.undo.push({ scores: g.players.map(p => p.score), used: [...g.used], active: structuredClone(a), control: g.control });
  const scores = g.players.map((_, i) => liveScore(g, i));
  g.players.forEach((p, i) => { p.score = scores[i]; });
  const winner = a.marks.indexOf(true);
  if (winner >= 0) g.control = winner;
  g.used.push(key(g.round, a.cat, a.row));
  g.active = null;
}
/** Re-open the last closed clue with its marks, so a wrong call can be fixed. */
export function undoClue(g: Game) {
  const s = g.undo.pop();
  if (!s) return;
  g.players.forEach((p, i) => { p.score = s.scores[i]; });
  g.used = s.used; g.active = s.active; g.control = s.control;
}
/** Hand-set a score. The change also goes into the undo steps, so undo does not lose it. */
export function setScore(g: Game, i: number, score: number) {
  const d = score - g.players[i].score;
  g.players[i].score = score;
  g.undo.forEach(s => { s.scores[i] += d; });
}

export const finalists = (g: Game) => g.players.map((_, i) => i).filter(i => g.players[i].score > 0);
export function finishFinal(g: Game) {
  const f = g.final!;
  for (const i of finalists(g)) g.players[i].score += f.marks[i] ? f.wagers[i] : -f.wagers[i];
  g.phase = 'done';
}
