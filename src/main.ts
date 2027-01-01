import '@fontsource/anton/latin-400.css';
import '@fontsource/libre-baskerville/latin-400.css';
import './style.css';
import { confirmSheet, h, sheet, toast } from './dom';
import { cleanBoard, clueCount, emptyBoard, hasFinal, newId, type Board } from './model';
import { decodeBoard, encodeBoard } from './share';
import { boards, persist } from './state';
import { sample } from './sample';
import { loadDefault, loadGame, saveDefault } from './store';
import { editor } from './editor';
import { play, setup } from './play';

const app = document.getElementById('app')!;

// Screens live in the address (#edit/…, #setup/…, #play), so the phone's back button works.
function route() {
  document.querySelectorAll('dialog').forEach(d => d.remove());
  const [screen, id] = location.hash.slice(1).split('/');
  const board = boards.find(b => b.id === id);
  if (screen.startsWith('b=')) { void receive(screen.slice(2)); return; }
  app.className = screen || 'home';
  if (screen === 'edit' && board) editor(app, board);
  else if (screen === 'setup' && board && clueCount(board)) setup(app, board);
  else if (screen === 'play' && loadGame()) play(app);
  else { app.className = 'home'; home(); }
  scrollTo(0, 0);
}

/** Someone opened a shared link: show what is in it before keeping it. */
async function receive(code: string) {
  const b = await decodeBoard(code);
  history.replaceState(null, '', location.pathname + location.search);
  route();
  if (!b) { toast('That link is incomplete. Ask for it again.'); return; }
  sheet('Add this game?', close => [
    h('p', {}, `“${b.title || 'Untitled game'}” has ${clueCount(b)} questions. It will be saved on this device.`),
    h('div', { class: 'actions' },
      h('button', { class: 'btn', onclick: close }, 'No thanks'),
      h('button', { class: 'btn primary', onclick: () => { close(); boards.unshift(b); persist(); home(); } }, 'Add game')),
  ]);
}

async function share(b: Board) {
  const url = `${location.origin}${location.pathname}#b=${await encodeBoard(b)}`;
  const coarse = matchMedia('(pointer: coarse)').matches;
  if (coarse && navigator.share) {
    try { await navigator.share({ title: b.title || 'Jeopardy Night', url }); return; }
    catch (e) { if ((e as Error).name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url); toast('Link copied. Open it on another device to add this game.'); }
  catch {
    sheet('Copy this link', close => [
      h('textarea', { rows: 4, readonly: true, value: url, 'aria-label': 'Link' }),
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: close }, 'Done')),
    ]);
  }
}

function download(b: Board) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(b, null, 2)], { type: 'application/json' }));
  const name = (b.title || 'game').replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase();
  h('a', { href: url, download: `${name}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function more(b: Board) {
  const item = (label: string, run: () => void, cls = '') => (close: () => void) =>
    h('button', { class: 'btn wide ' + cls, onclick: () => { close(); run(); } }, label);
  const items = [
    b !== defaultBoard() && clueCount(b) > 0 && item('Use as default questions', () => {
      toast(saveDefault(b.id) ? 'New games on this device can now start from these questions.' : 'This browser could not save that.'); home();
    }),
    item('Share link', () => void share(b)),
    item('Make a copy', () => {
      boards.splice(boards.indexOf(b) + 1, 0, { ...structuredClone(b), id: newId(), title: `${b.title || 'Untitled game'} (copy)`.slice(0, 80) });
      persist(); home();
    }),
    item('Save as file', () => download(b)),
    item('Delete', () => confirmSheet('Delete this game?', `“${b.title || 'Untitled game'}” and its questions will be gone from this device.`, 'Delete', () => {
      boards.splice(boards.indexOf(b), 1); persist(); home();
    }), 'danger'),
  ];
  sheet(b.title || 'Untitled game', close => [...items.filter(i => i !== false).map(i => i(close)), h('button', { class: 'btn wide quiet', onclick: close }, 'Close')]);
}

const defaultBoard = () => boards.find(b => b.id === loadDefault()) ?? null;

function make() {
  const from = defaultBoard() ?? sample();
  const begin = (b: Board) => { boards.unshift(b); persist(); location.hash = 'edit/' + b.id; };
  const n = clueCount(from);
  sheet('Make a new game', close => [
    h('button', { class: 'btn gold choice', onclick: () => {
      close(); begin({ ...structuredClone(from), id: newId(), title: `${from.title || 'Untitled game'} (copy)`.slice(0, 80) });
    } }, 'Use the default questions', h('small', {}, `${from.title || 'Untitled game'}, ${n} question${n === 1 ? '' : 's'}. You can change them.`)),
    h('button', { class: 'btn choice', onclick: () => { close(); begin(emptyBoard()); } },
      'Write my own', h('small', {}, 'Start with an empty board.')),
    h('button', { class: 'btn wide quiet', onclick: close }, 'Cancel'),
  ]);
}

function home() {
  const g = loadGame();
  const file = h('input', {
    type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
      const f = file.files?.[0];
      if (!f) return;
      let b: Board | null = null;
      try { b = cleanBoard(JSON.parse(await f.text())); } catch { /* not JSON */ }
      if (!b) { toast('That file is not a saved game.'); return; }
      b.id = newId(); boards.unshift(b); persist(); home(); toast('Game added.');
    },
  });
  app.replaceChildren(
    h('header', { class: 'top' }, h('h1', {}, 'Jeopardy Night'), h('p', {}, 'Write a board, pick your teams, play on one screen.')),
    h('main', {},
      g && g.phase !== 'done' && h('a', { class: 'resume', href: '#play' },
        h('span', {}, h('strong', {}, 'Game in progress'), h('br'), g.board.title || 'Untitled game'), h('span', { class: 'btn primary' }, 'Resume')),
      h('ul', { class: 'boards' }, boards.map(b => {
        const n = clueCount(b);
        return h('li', {},
          h('div', { class: 'about' }, h('h2', {}, b.title || 'Untitled game'),
            h('p', {}, `${n} question${n === 1 ? '' : 's'}${hasFinal(b) ? ' and a final' : ''}${b === defaultBoard() ? '. Default' : ''}`)),
          h('div', { class: 'row' },
            h('button', { class: 'btn primary', disabled: !n, onclick: () => { location.hash = 'setup/' + b.id; } }, 'Play'),
            h('button', { class: 'btn', onclick: () => { location.hash = 'edit/' + b.id; } }, 'Edit'),
            h('button', { class: 'btn', 'aria-label': `More for ${b.title || 'Untitled game'}`, onclick: () => more(b) }, 'More')));
      })),
      !boards.length && h('p', { class: 'hint' }, 'No games yet. Make one and add your own questions.'),
      h('div', { class: 'row' },
        h('button', { class: 'btn gold', onclick: make }, 'Make a new game'),
        h('button', { class: 'btn', onclick: () => file.click() }, 'Open a file'), file),
      h('p', { class: 'hint' }, 'Games are saved in this browser only. Use More, then Share link, to move one to another device.')),
  );
}

addEventListener('hashchange', route);
route();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
