const isHttp = (s) => {
  try { return /^https?:$/.test(new URL(s).protocol); } catch { return false; }
};

/**
 * Parse pasted sources. Accepts one per line as "Name | URL" or a bare URL,
 * or the contents of an M3U playlist (names come from #EXTINF lines).
 * Returns { sources: [{name, url}], errors: [line] }.
 */
export function parseSources(text) {
  const sources = [];
  const errors = [];
  let pendingName = '';
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#')) {
      if (line.startsWith('#EXTINF')) {
        // The name follows the first comma that is outside quoted attributes.
        const m = line.replace(/"[^"]*"/g, '').match(/,(.*)$/);
        pendingName = m ? m[1].trim() : '';
      }
      continue;
    }
    let name = pendingName;
    let url = line;
    pendingName = '';
    if (!isHttp(line) || / \| /.test(line)) {
      const i = line.indexOf('|');
      if (i >= 0) {
        name = line.slice(0, i).trim();
        url = line.slice(i + 1).trim();
      }
    }
    if (!isHttp(url)) { errors.push(line); continue; }
    sources.push({ name: name || `Source ${sources.length + 1}`, url });
  }
  return { sources, errors };
}

export const formatSources = (sources) =>
  sources.map((s) => `${s.name} | ${s.url}`).join('\n');

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const p = (n) => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600);
  const m = Math.floor(s / 60) % 60;
  return h ? `${h}:${p(m)}:${p(s % 60)}` : `${p(m)}:${p(s % 60)}`;
}
