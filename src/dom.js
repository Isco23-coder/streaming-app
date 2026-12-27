/** Create an element. Text children are never parsed as HTML. */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el) el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...children.flat().filter((c) => c != null && c !== false));
  return el;
}

const PATHS = {
  back: '<path d="M20 12H5m7-7-7 7 7 7"/>',
  play: '<path class="f" d="M7 4v16l13-8z"/>',
  pause: '<path class="f" d="M6 4h4v16H6zM14 4h4v16h-4z"/>',
  prev: '<path class="f" d="M5 5h2.5v14H5zM19 5v14L9 12z"/>',
  next: '<path class="f" d="M16.500 5H19v14h-2.500zM5 5v14l10-7z"/>',
  rew: '<path d="M12 5a8 8 0 1 1-8 8"/><path class="f" d="M12 1v8L7 5z"/><text x="12" y="16">10</text>',
  fwd: '<path d="M12 5a8 8 0 1 0 8 8"/><path class="f" d="M12 1v8l5-4z"/><text x="12" y="16">10</text>',
  volume: '<path class="f" d="M3 9v6h4l5 5V4L7 9z"/><path d="M15.500 8.500a5 5 0 0 1 0 7M18 5.500a9 9 0 0 1 0 13"/>',
  muted: '<path class="f" d="M3 9v6h4l5 5V4L7 9z"/><path d="m16 9 6 6m0-6-6 6"/>',
  speed: '<path d="M5 19a9 9 0 1 1 14 0zM12 14l4-5"/>',
  subs: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M6 12h5m3 0h4M6 15.500h8m3 0h1"/>',
  quality: '<path d="M4 7h9m5 0h2M4 17h2m5 0h9"/><circle cx="15.500" cy="7" r="2.500"/><circle cx="8.500" cy="17" r="2.500"/>',
  full: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  unfull: '<path d="M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5"/>',
  unlocked: '<rect x="5" y="10" width="14" height="11" rx="1.500"/><path d="M8 10V6a4 4 0 0 1 7.800-1.200"/><circle class="f" cx="12" cy="15.500" r="1.500"/>',
  locked: '<rect x="5" y="10" width="14" height="11" rx="1.500"/><path d="M8 10V6a4 4 0 0 1 8 0v4"/><circle class="f" cx="12" cy="15.500" r="1.500"/>',
  edit: '<path d="m4 20 1-4L16 5l3 3L8 19z"/>',
};

export function setIcon(el, name) {
  if (el.dataset.icon === name) return;
  el.dataset.icon = name;
  el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${PATHS[name]}</svg>`;
}

export function iconButton(name, label, onclick, cls = '') {
  const b = h('button', { type: 'button', className: `icon ${cls}`, 'aria-label': label, title: label, onclick });
  setIcon(b, name);
  return b;
}
