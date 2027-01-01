// Write the questions. Every keystroke is saved; inputs are never rebuilt while typing.
import { confirmSheet, h } from './dom';
import { clueCount, clueValue, emptyCategory, hasClue, MAX_CATS, money, STEPS, type Board } from './model';
import { persist } from './state';

export function editor(app: HTMLElement, b: Board) {
  let tab: number | 'final' = 0; // round, or the final question
  let ci = 0;
  let saving = 0;
  const save = () => { clearTimeout(saving); saving = window.setTimeout(persist, 250); };
  // leaving the page inside those 250 ms must not lose the last words
  const flush = () => { clearTimeout(saving); persist(); };
  addEventListener('pagehide', flush);
  addEventListener('hashchange', () => { removeEventListener('pagehide', flush); flush(); }, { once: true });

  const body = h('main', {});
  const playBtn = h('button', { class: 'btn primary', onclick: () => { location.hash = 'setup/' + b.id; } }, 'Play');
  const title = h('input', { value: b.title, maxlength: 80, placeholder: 'Name this game', 'aria-label': 'Game name', class: 'title', oninput: () => { b.title = title.value; save(); } });
  app.replaceChildren(
    h('header', { class: 'bar' }, h('a', { class: 'btn quiet', href: '#' }, 'Done'), title, playBtn),
    body);

  function area(label: string, value: string, max: number, placeholder: string, set: (v: string) => void) {
    const t = h('textarea', { rows: 2, maxlength: max, value, placeholder, oninput: () => { set(t.value); save(); refresh(); } });
    return h('label', { class: 'field' }, h('span', {}, label), t);
  }

  let chips: HTMLButtonElement[] = [];
  function refresh() {
    playBtn.disabled = !clueCount(b);
    if (tab === 'final') return;
    b.rounds[tab].forEach((c, i) => {
      chips[i]?.replaceChildren(h('b', {}, c.name || `Category ${i + 1}`), h('small', {}, `${c.clues.filter(hasClue).length} of 5`));
    });
  }

  function draw() {
    const round = tab === 'final' ? null : b.rounds[tab];
    if (round) ci = Math.min(ci, round.length - 1);
    const tabBtn = (t: number | 'final', label: string) =>
      h('button', { 'aria-pressed': String(tab === t), onclick: () => { tab = t; ci = 0; draw(); } }, label);
    chips = [];
    body.replaceChildren(
      h('div', { class: 'tabs', role: 'group', 'aria-label': 'Rounds' },
        tabBtn(0, 'Round 1'),
        b.rounds.length > 1 ? tabBtn(1, 'Round 2')
          : h('button', { class: 'add', onclick: () => { b.rounds.push(b.rounds[0].map(emptyCategory)); tab = 1; ci = 0; save(); draw(); } }, 'Add round 2'),
        tabBtn('final', 'Final')),
      ...(round ? roundBody(round, tab as number) : finalBody()));
    refresh();
  }

  function roundBody(round: Board['rounds'][0], r: number) {
    const cat = round[ci];
    chips = round.map((_, i) => h('button', { 'aria-pressed': String(i === ci), onclick: () => { ci = i; draw(); } }));
    const name = h('input', { value: cat.name, maxlength: 80, placeholder: 'For example: Family trips', oninput: () => { cat.name = name.value; save(); refresh(); } });
    const step = h('select', { onchange: () => { b.step = Number(step.value); save(); draw(); } },
      STEPS.map(s => h('option', { value: s }, `${money(s * (r + 1))} to ${money(s * (r + 1) * 5)}`)));
    step.value = String(b.step);
    return [
      h('div', { class: 'chips', role: 'group', 'aria-label': 'Categories' }, chips,
        round.length < MAX_CATS && h('button', { class: 'add', onclick: () => { round.push(emptyCategory()); ci = round.length - 1; save(); draw(); } }, 'Add category')),
      h('label', { class: 'field' }, h('span', {}, 'Category name'), name),
      h('label', { class: 'field' }, h('span', {}, 'Dollar values'), step),
      h('ol', { class: 'clues' }, cat.clues.map((c, i) => {
        const dd = h('input', { type: 'checkbox', checked: c.dd, onchange: () => { c.dd = dd.checked; save(); } });
        return h('li', {},
          h('div', { class: 'head' }, h('span', { class: 'value' }, money(clueValue(b, r, i))), h('label', { class: 'check' }, dd, 'Daily Double')),
          area('Question', c.q, 600, 'What players see', v => { c.q = v; }),
          area('Answer', c.a, 300, 'Shown when you reveal it', v => { c.a = v; }));
      })),
      h('div', { class: 'row' },
        ci < round.length - 1 && h('button', { class: 'btn primary', onclick: () => { ci++; draw(); scrollTo(0, 0); } }, 'Next category'),
        round.length > 1 && h('button', { class: 'btn danger', onclick: () => {
          const gone = () => { round.splice(ci, 1); save(); draw(); };
          cat.name || cat.clues.some(c => c.q || c.a) ? confirmSheet('Remove this category?', `“${cat.name || `Category ${ci + 1}`}” and its questions will be deleted.`, 'Remove', gone) : gone();
        } }, 'Remove category'),
        r === 1 && h('button', { class: 'btn danger', onclick: () =>
          confirmSheet('Remove round 2?', 'All the questions in round 2 will be deleted.', 'Remove', () => { b.rounds.pop(); tab = 0; ci = 0; save(); draw(); }) }, 'Remove round 2')),
      h('p', { class: 'hint' }, 'Questions you leave empty do not appear on the board.'),
    ];
  }

  function finalBody() {
    const f = b.final ??= { cat: '', q: '', a: '' };
    const cat = h('input', { value: f.cat, maxlength: 80, placeholder: 'Shown before players bet', oninput: () => { f.cat = cat.value; save(); } });
    return [
      h('p', { class: 'hint' }, 'One last question. Everyone bets in secret, then answers. Leave it empty to play without a final.'),
      h('label', { class: 'field' }, h('span', {}, 'Category'), cat),
      area('Question', f.q, 600, 'What players see', v => { f.q = v; }),
      area('Answer', f.a, 300, 'Shown when you reveal it', v => { f.a = v; }),
    ];
  }
  draw();
}
