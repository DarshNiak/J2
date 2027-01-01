// Choose the teams, then play: board → question → score, and the final.
import { confirmSheet, h, sheet, toast } from './dom';
import {
  activeClue, closeClue, clueValue, finalists, finishFinal, hasClue, isOpen, liveScore, mark, MAX_PLAYERS, maxWager, minWager,
  money, newGame, nextRound, openClue, roundDone, ROWS, setScore, stake, undoClue, upNext, type Board, type Game,
} from './model';
import { loadGame, loadNames, saveGame, saveNames } from './store';

export function setup(app: HTMLElement, b: Board) {
  const names = loadNames();
  let timer = 0;
  const marked = b.rounds.flat().some(c => c.clues.some(k => k.dd && hasClue(k)));
  const random = h('input', { type: 'checkbox', checked: !marked });
  const list = h('ul', { class: 'names' });
  const draw = (focus = -1) => {
    list.replaceChildren(...names.map((n, i) => {
      const inp = h('input', { value: n, maxlength: 24, 'aria-label': `Name ${i + 1}`, oninput: () => { names[i] = inp.value; } });
      return h('li', {}, inp, names.length > 1 && h('button', { class: 'btn', 'aria-label': `Remove ${n || `name ${i + 1}`}`, onclick: () => { names.splice(i, 1); draw(); } }, 'Remove'));
    }));
    add.hidden = names.length >= MAX_PLAYERS;
    if (focus >= 0) list.querySelectorAll('input')[focus]?.select();
  };
  const add = h('button', { class: 'btn', onclick: () => { names.push(`Team ${names.length + 1}`); draw(names.length - 1); } }, 'Add a team or player');
  const times = h('div', { class: 'tabs', role: 'group', 'aria-label': 'Time to answer' });
  const drawTimes = () => times.replaceChildren(...[0, 15, 30, 60].map(t =>
    h('button', { 'aria-pressed': String(t === timer), onclick: () => { timer = t; drawTimes(); } }, t ? `${t} sec` : 'No timer')));
  const start = () => {
    const clean = names.map((n, i) => n.trim() || `Team ${i + 1}`);
    saveNames(clean);
    saveGame(newGame(b, clean, timer, random.checked));
    location.hash = 'play';
  };
  app.replaceChildren(
    h('header', { class: 'bar' }, h('a', { class: 'btn quiet', href: '#' }, 'Back'), h('h1', {}, b.title || 'Untitled game')),
    h('main', {},
      h('h2', {}, 'Who is playing?'), list, add,
      h('h2', {}, 'Time to answer'), times,
      h('label', { class: 'check' }, random, 'Hide the Daily Doubles in random places'),
      h('button', { class: 'btn gold big', onclick: () => {
        const g = loadGame();
        g && g.phase !== 'done' ? confirmSheet('Start a new game?', 'The game in progress will end and its scores will be lost.', 'Start', start) : start();
      } }, 'Start game')));
  draw(); drawTimes();
}

let audio: AudioContext | null = null;
function beep() {
  try {
    audio ??= new AudioContext();
    const o = audio.createOscillator(), v = audio.createGain(), t = audio.currentTime;
    o.frequency.value = 220; o.type = 'triangle';
    v.gain.setValueAtTime(0.25, t); v.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
    o.connect(v).connect(audio.destination); o.start(t); o.stop(t + 0.7);
  } catch { /* no sound: the screen says it too */ }
}

const textSize = (s: string) => (s.length > 220 ? 'long' : s.length > 110 ? 'mid' : 'short');

export function play(app: HTMLElement) {
  const g: Game = loadGame()!;
  let deadline = 0, ticking = 0;
  const stopTimer = () => { clearTimeout(ticking); deadline = 0; };
  const go = (change: () => void) => { change(); saveGame(g); draw(); };
  const roundName = (r: number) => (g.board.rounds.length > 1 ? `Round ${r + 1}` : 'the board');

  const keys = (e: KeyboardEvent) => {
    if (document.querySelector('dialog') || (e.target as HTMLElement).closest('input, textarea')) return;
    if (e.key === 'Escape' && g.active) go(() => { g.active = null; stopTimer(); });
    if (e.key === ' ' && g.active?.stage === 'clue' && !(e.target as HTMLElement).closest('button')) { e.preventDefault(); reveal(); }
  };
  addEventListener('keydown', keys);
  addEventListener('hashchange', () => { removeEventListener('keydown', keys); stopTimer(); }, { once: true });

  const reveal = () => go(() => { g.active!.stage = 'answer'; stopTimer(); });

  function draw() {
    // keep keyboard focus on the same control after a redraw
    const k = (document.activeElement as HTMLElement | null)?.dataset?.k;
    app.replaceChildren(...(g.phase === 'done' ? results() : g.phase === 'final' ? finalScreen() : g.active ? clueScreen() : boardScreen()));
    if (k) app.querySelector<HTMLElement>(`[data-k="${k}"]`)?.focus();
  }

  const scores = () => h('ul', { class: 'scores', 'aria-label': 'Scores' }, g.players.map((p, i) =>
    h('li', {}, h('button', { 'data-k': `s${i}`, class: i === g.control && g.phase === 'board' ? 'control' : '', 'aria-label': `${p.name}, ${money(p.score)}. Change`, onclick: () => editPlayer(i) },
      h('span', { class: 'who' }, p.name), h('span', { class: p.score < 0 ? 'sum minus' : 'sum' }, money(p.score))))));

  function editPlayer(i: number) {
    const p = g.players[i];
    const name = h('input', { value: p.name, maxlength: 24 });
    const score = h('input', { value: String(p.score), inputmode: 'text', autocomplete: 'off' });
    sheet('Change a score', close => [
      h('label', { class: 'field' }, h('span', {}, 'Name'), name),
      h('label', { class: 'field' }, h('span', {}, 'Score'), score),
      h('div', { class: 'actions' },
        h('button', { class: 'btn', onclick: close }, 'Cancel'),
        h('button', { class: 'btn primary', onclick: () => {
          const n = Number(score.value.replace(/[$,\s]/g, ''));
          if (score.value.trim() === '' || !Number.isSafeInteger(n)) { toast('The score must be a whole number.'); return; }
          close(); go(() => { p.name = name.value.trim() || p.name; setScore(g, i, n); });
        } }, 'Save')),
    ]);
  }

  function boardScreen() {
    const round = g.board.rounds[g.round];
    const next = upNext(g), done = roundDone(g);
    const nextLabel = next === 'final' ? 'Go to the final' : next === 'done' ? 'See the results' : `Go to round ${next + 1}`;
    const advance = () => done ? go(() => nextRound(g)) : confirmSheet(`${nextLabel}?`, `There are still questions left on ${roundName(g.round)}.`, 'Continue', () => go(() => nextRound(g)));
    return [
      h('header', { class: 'bar' },
        h('a', { class: 'btn quiet', href: '#' }, 'Home'),
        h('h1', {}, g.board.title || 'Jeopardy Night', g.board.rounds.length > 1 && h('small', {}, ` Round ${g.round + 1}`)),
        h('button', { class: 'btn quiet', disabled: !g.undo.length, onclick: () => go(() => undoClue(g)) }, 'Undo')),
      h('main', { class: 'board', style: `--cats:${round.length}` }, round.map((c, ci) =>
        h('section', { class: 'cat' }, h('h2', {}, h('span', {}, c.name || `Category ${ci + 1}`)),
          Array.from({ length: ROWS }, (_, r) => isOpen(g, ci, r)
            ? h('button', { class: 'cell', 'data-k': `c${ci}-${r}`, 'aria-label': `${c.name || `Category ${ci + 1}`}, ${money(clueValue(g.board, g.round, r))}`, onclick: () => go(() => openClue(g, ci, r)) }, money(clueValue(g.board, g.round, r)))
            : h('div', { class: 'cell gone' }))))),
      h('footer', {}, scores(), h('button', { class: done ? 'btn gold' : 'btn quiet', onclick: advance }, nextLabel)),
    ];
  }

  function markRows(who: number[], marks: (boolean | null)[], amount: (i: number) => number, total: (i: number) => number, set: (i: number, right: boolean) => void) {
    return h('ul', { class: 'marks' }, who.map(i => h('li', {},
      h('span', { class: 'who' }, g.players[i].name, h('small', { class: total(i) < 0 ? 'minus' : '' }, money(total(i)))),
      h('button', { class: 'no', 'data-k': `n${i}`, 'aria-pressed': String(marks[i] === false), 'aria-label': `${g.players[i].name} is wrong, lose ${money(amount(i))}`, onclick: () => set(i, false) }, 'Wrong'),
      h('button', { class: 'yes', 'data-k': `y${i}`, 'aria-pressed': String(marks[i] === true), 'aria-label': `${g.players[i].name} is right, win ${money(amount(i))}`, onclick: () => set(i, true) }, 'Right'))));
  }

  function clueScreen() {
    const a = g.active!, clue = activeClue(g);
    const catName = g.board.rounds[g.round][a.cat].name || `Category ${a.cat + 1}`;
    const head = h('header', { class: 'bar' },
      h('button', { class: 'btn quiet', onclick: () => go(() => { g.active = null; stopTimer(); }) }, 'Cancel'),
      h('h1', {}, catName, h('small', {}, ' ' + (a.stage === 'wager' ? 'Daily Double' : money(stake(g))))));
    if (a.stage === 'wager') return [head, doubleScreen()];

    const shown = a.stage === 'answer';
    const who = a.player !== null ? [a.player] : g.players.map((_, i) => i);
    let timer: HTMLElement | null = null;
    if (g.timer && !shown) {
      const fresh = !deadline;
      if (fresh) deadline = Date.now() + g.timer * 1000;
      const left = Math.max(0, deadline - Date.now());
      const bar = h('div', { class: 'timer' }, h('i', { style: `animation-duration:${g.timer}s;animation-delay:${(left / 1000 - g.timer).toFixed(2)}s` }));
      const over = () => bar.replaceChildren(h('span', { role: 'status' }, 'Time is up'));
      clearTimeout(ticking);
      if (left) ticking = window.setTimeout(() => { over(); beep(); }, left); else over();
      timer = bar;
    }
    return [head,
      h('main', { class: 'clue' }, timer,
        h('div', { class: 'text' }, h('p', { class: 'q ' + textSize(clue.q) }, clue.q), shown && h('p', { class: 'a', role: 'status' }, clue.a || 'No answer was written for this one')),
        h('div', { class: 'calls' },
          markRows(who, a.marks, () => stake(g), i => liveScore(g, i), (i, right) => go(() => {
            mark(g, i, right);
            if (a.marks[i]) { a.stage = 'answer'; stopTimer(); }
          })),
          shown
            ? h('button', { class: 'btn gold big', 'data-k': 'next', onclick: () => go(() => closeClue(g)) }, a.marks.some(m => m !== null) ? 'Save and go back' : 'Nobody got it')
            : h('button', { class: 'btn gold big', 'data-k': 'next', onclick: reveal }, 'Show answer')))];
  }

  function doubleScreen() {
    const a = g.active!;
    const bet = h('input', { inputmode: 'numeric', autocomplete: 'off', placeholder: '0' });
    const limit = () => `Bet between ${money(minWager(g))} and ${money(maxWager(g, a.player!))}`;
    return h('form', { class: 'panel', onsubmit: (e: Event) => {
      e.preventDefault();
      const n = Number(bet.value.replace(/[$,\s]/g, ''));
      if (!Number.isInteger(n) || n < minWager(g) || n > maxWager(g, a.player!)) { toast(limit() + '.'); bet.focus(); return; }
      go(() => { a.wager = n; a.stage = 'clue'; });
    } },
      h('h2', { class: 'shout' }, 'Daily Double'),
      h('p', {}, 'Only the team that picked this one may answer.'),
      h('div', { class: 'tabs wrap', role: 'group', 'aria-label': 'Who picked it' }, g.players.map((p, i) =>
        h('button', { type: 'button', 'data-k': `p${i}`, 'aria-pressed': String(i === a.player), onclick: () => go(() => { a.player = i; }) }, p.name))),
      h('label', { class: 'field' }, h('span', {}, limit()), bet),
      h('button', { class: 'btn gold big' }, 'Show question'));
  }

  function finalScreen() {
    const f = g.final!, q = g.board.final!, who = finalists(g);
    const head = h('header', { class: 'bar' }, h('a', { class: 'btn quiet', href: '#' }, 'Home'), h('h1', {}, 'Final', f.stage !== 'wager' && h('small', {}, ' ' + q.cat)));
    if (f.stage === 'wager') {
      const bets = who.map(() => h('input', { class: 'secret', inputmode: 'numeric', autocomplete: 'off', placeholder: '0' }));
      return [head, h('form', { class: 'panel', onsubmit: (e: Event) => {
        e.preventDefault();
        const n = bets.map(b => Number(b.value.replace(/[$,\s]/g, '')));
        const bad = n.findIndex((v, k) => !Number.isInteger(v) || v < 0 || v > g.players[who[k]].score);
        if (bad >= 0) { toast(`${g.players[who[bad]].name} can bet up to ${money(g.players[who[bad]].score)}.`); bets[bad].focus(); return; }
        go(() => { who.forEach((i, k) => { f.wagers[i] = n[k]; }); f.stage = 'clue'; });
      } },
        h('p', {}, 'The category is'), h('h2', { class: 'shout' }, q.cat || 'A mystery'),
        h('p', {}, who.length ? 'Pass the device around. Each bet stays hidden.' : 'Nobody has money to bet, so this one is just for fun.'),
        who.map((i, k) => h('label', { class: 'field' }, h('span', {}, `${g.players[i].name}, up to ${money(g.players[i].score)}`), bets[k])),
        h('button', { class: 'btn gold big' }, 'Show question'))];
    }
    const shown = f.stage === 'answer';
    const ready = who.every(i => f.marks[i] !== null);
    return [head, h('main', { class: 'clue' },
      h('div', { class: 'text' }, h('p', { class: 'q ' + textSize(q.q) }, q.q), shown && h('p', { class: 'a', role: 'status' }, q.a || 'No answer was written for this one')),
      h('div', { class: 'calls' },
        shown && markRows(who, f.marks, i => f.wagers[i], i => g.players[i].score + (f.marks[i] === null ? 0 : f.marks[i] ? f.wagers[i] : -f.wagers[i]),
          (i, right) => go(() => { f.marks[i] = f.marks[i] === right ? null : right; })),
        shown
          ? h('button', { class: 'btn gold big', 'data-k': 'next', disabled: !ready, onclick: () => go(() => finishFinal(g)) }, ready ? 'See the results' : 'Mark everyone to finish')
          : h('button', { class: 'btn gold big', 'data-k': 'next', onclick: () => go(() => { f.stage = 'answer'; }) }, 'Show answer')))];
  }

  function results() {
    const rank = [...g.players].sort((a, b) => b.score - a.score);
    const top = rank.filter(p => p.score === rank[0].score);
    return [h('header', { class: 'bar' }, h('a', { class: 'btn quiet', href: '#' }, 'Home'), h('h1', {}, g.board.title || 'Jeopardy Night')),
      h('main', { class: 'panel' },
        h('h2', { class: 'shout' }, top.length > 1 ? 'It is a tie' : `${top[0].name} wins`),
        h('ol', { class: 'rank' }, rank.map(p => h('li', { class: top.includes(p) ? 'first' : '' }, h('span', {}, p.name), h('span', { class: p.score < 0 ? 'sum minus' : 'sum' }, money(p.score))))),
        h('a', { class: 'btn gold big', href: '#setup/' + g.board.id }, 'Play again'))];
  }
  draw();
}
