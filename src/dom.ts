type Kid = Node | string | number | null | undefined | false;

/** Make an element. Text always goes in as text, never as HTML: boards can come from strangers' links. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, any> = {}, ...kids: (Kid | Kid[])[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked' || k === 'disabled') (el as any)[k] = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

export function toast(text: string) {
  document.querySelector('.toast')?.remove();
  const t = h('div', { class: 'toast', role: 'status' }, text);
  document.body.append(t);
  setTimeout(() => t.remove(), 3500);
}

/** A modal sheet; `build` gets a close function. */
export function sheet(title: string, build: (close: () => void) => (Node | string | null)[]) {
  const d = h('dialog', { class: 'sheet', 'aria-label': title });
  const close = () => d.close();
  d.append(h('h2', {}, title), ...build(close).filter(n => n !== null));
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', e => { if (e.target === d) close(); });
  document.body.append(d);
  d.showModal();
}

export function confirmSheet(title: string, text: string, yes: string, run: () => void) {
  sheet(title, close => [
    h('p', {}, text),
    h('div', { class: 'actions' },
      h('button', { class: 'btn', onclick: close }, 'Cancel'),
      h('button', { class: 'btn primary', onclick: () => { close(); run(); } }, yes)),
  ]);
}
