import './style.css';
import { h, iconButton } from './dom.js';
import { createPlayer } from './player.js';
import { formatSources, parseSources } from './sources.js';
import * as store from './store.js';

const COMPETITIONS = ['Premier League', 'Champions League'];
const MATCH_LENGTH_MS = 2.25 * 3600e3;
const app = document.getElementById('app');
let player = null;
let filter = 'All';

function kickoffLabel(kickoff) {
  if (!kickoff) return 'Any time';
  const start = new Date(kickoff);
  const since = Date.now() - start;
  if (since >= 0 && since < MATCH_LENGTH_MS) return 'Live now';
  return start.toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function renderHome() {
  const all = store.list();
  const names = ['All', ...new Set([...COMPETITIONS, ...all.map((m) => m.competition).filter(Boolean)])];
  if (!names.includes(filter)) filter = 'All';
  const shown = all.filter((m) => filter === 'All' || m.competition === filter);
  app.replaceChildren(h('main', { className: 'home' },
    h('header', {}, h('h1', {}, 'Matchday'),
      h('button', { type: 'button', className: 'primary', textContent: 'Add match', onclick: () => openEditor() })),
    h('nav', { className: 'tabs', 'aria-label': 'Competition' }, names.map((n) =>
      h('button', { type: 'button', textContent: n, 'aria-pressed': n === filter, onclick: () => { filter = n; renderHome(); } }))),
    shown.length
      ? h('ul', { className: 'matches' }, shown.map((m) => {
        const label = kickoffLabel(m.kickoff);
        const n = m.sources.length;
        return h('li', {},
          h('a', { href: `#/watch/${encodeURIComponent(m.id)}` },
            h('span', { className: label === 'Live now' ? 'when now' : 'when' }, label),
            h('strong', {}, m.title),
            h('span', { className: 'meta' }, [m.competition, `${n} source${n === 1 ? '' : 's'}`].filter(Boolean).join(' · '))),
          iconButton('edit', `Edit ${m.title}`, () => openEditor(m)));
      }))
      : h('p', { className: 'empty' }, 'No matches here yet. Add one with its stream links.')));
}

function openEditor(match) {
  const field = (label, input) => h('label', {}, label, input);
  const title = h('input', { required: true, value: match?.title ?? '', placeholder: 'Home vs Away' });
  const competition = h('input', { value: match?.competition ?? (filter === 'All' ? COMPETITIONS[0] : filter) });
  competition.setAttribute('list', 'competitions');
  const kickoff = h('input', { type: 'datetime-local', value: match?.kickoff ?? '' });
  const sources = h('textarea', { rows: 6, spellcheck: false, value: formatSources(match?.sources ?? []),
    placeholder: 'Main HD | https://example.com/live.m3u8\nBackup | https://example.com/backup.m3u8' });
  const error = h('p', { className: 'error', role: 'alert' });
  const dialog = h('dialog', { onclose: () => dialog.remove() },
    h('form', { onsubmit: (e) => {
      e.preventDefault();
      const parsed = parseSources(sources.value);
      if (parsed.errors.length) {
        error.textContent = `Not a valid http(s) link: ${parsed.errors[0]}`;
        return;
      }
      store.upsert({ id: match?.id, title: title.value.trim(), competition: competition.value.trim(), kickoff: kickoff.value, sources: parsed.sources });
      dialog.close();
      renderHome();
    } },
    h('h2', {}, match ? 'Edit match' : 'Add match'),
    field('Match', title), field('Competition', competition),
    h('datalist', { id: 'competitions' }, COMPETITIONS.map((c) => h('option', { value: c }))),
    field('Kick-off (your time)', kickoff),
    field('Sources: one “Name | URL” per line, or paste an M3U playlist', sources),
    error,
    h('div', { className: 'actions' },
      match && h('button', { type: 'button', className: 'danger', textContent: 'Delete', onclick: () => {
        if (!confirm(`Delete “${match.title}”?`)) return;
        store.remove(match.id);
        dialog.close();
        renderHome();
      } }),
      h('span', { className: 'gap' }),
      h('button', { type: 'button', textContent: 'Cancel', onclick: () => dialog.close() }),
      h('button', { className: 'primary', textContent: 'Save' }))));
  document.body.append(dialog);
  dialog.showModal();
}

function route() {
  player?.destroy();
  player = null;
  const id = location.hash.match(/^#\/watch\/(.+)$/)?.[1];
  const match = id && store.get(decodeURIComponent(id));
  if (!match) {
    if (document.fullscreenElement) document.exitFullscreen();
    return renderHome();
  }
  const all = store.list();
  const i = all.indexOf(match);
  player = createPlayer({
    match, prev: all[i - 1], next: all[i + 1],
    onBack: () => { location.hash = '#/'; },
    // Replace, so Back always returns to the list.
    onOpen: (m) => location.replace(`#/watch/${encodeURIComponent(m.id)}`),
  });
  app.replaceChildren(player.el);
}

addEventListener('hashchange', route);
route();
