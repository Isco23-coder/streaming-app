const KEY = 'matchday.matches';

// Public test streams, so the player can be tried before adding anything.
const DEMO = [
  {
    id: 'demo-1', title: 'Demo: Big Buck Bunny', competition: 'Test streams', kickoff: '',
    sources: [
      { name: 'Auto HD', url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8' },
      { name: 'Backup', url: 'https://test-streams.mux.dev/test_001/stream.m3u8' },
    ],
  },
  {
    id: 'demo-2', title: 'Demo: Apple sample with subtitles', competition: 'Test streams', kickoff: '',
    sources: [
      { name: 'Main', url: 'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8' },
    ],
  },
];

function read() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (Array.isArray(saved)) return saved;
  } catch { /* fall through to the demo list */ }
  return DEMO;
}

let matches = read();
const save = () => localStorage.setItem(KEY, JSON.stringify(matches));

// Dated matches first in kickoff order, undated ones last.
export const list = () =>
  [...matches].sort((a, b) => (a.kickoff || '9999').localeCompare(b.kickoff || '9999'));
export const get = (id) => matches.find((m) => m.id === id);

export function upsert(match) {
  if (match.id) matches = matches.map((m) => (m.id === match.id ? match : m));
  else matches = [...matches, { ...match, id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` }];
  save();
}

export function remove(id) {
  matches = matches.filter((m) => m.id !== id);
  save();
}
