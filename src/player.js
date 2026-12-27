import Hls from 'hls.js';
import { h, iconButton, setIcon } from './dom.js';
import { formatTime } from './sources.js';

const HIDE_MS = 3500;
const FITS = [['Fit', 'contain'], ['Fill', 'cover'], ['Stretch', 'fill']];
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const LIVE_EDGE_S = 20;

/** Build the full-screen player for one match. Returns { el, destroy }. */
export function createPlayer({ match, prev, next, onBack, onOpen }) {
  let hls = null;
  let liveWindow = null; // [start, end] in media time while the stream is live
  let sourceIndex = 0;
  let fit = 0;
  let speed = 1;
  let locked = false;
  let dragging = false;
  let hideTimer;
  let tapTimer;
  let networkRetries = 0;
  let mediaRetries = 0;

  const video = h('video', { playsInline: true, autoplay: true });

  // --- time -------------------------------------------------------------
  const range = () => {
    if (liveWindow) return liveWindow;
    if (Number.isFinite(video.duration)) return [0, video.duration];
    const s = video.seekable; // native live HLS (Safari)
    return s.length ? [s.start(0), s.end(s.length - 1)] : [0, 0];
  };
  const isLive = () => !!liveWindow || video.duration === Infinity;
  const seekTo = (t) => {
    const [a, b] = range();
    if (b > a) video.currentTime = Math.min(Math.max(t, a), b - 0.5);
  };
  const skip = (d) => { seekTo(video.currentTime + d); wake(); };
  const goLive = () => { seekTo(hls?.liveSyncPosition ?? range()[1]); play(); };

  const play = () => video.play().catch((e) => {
    // Browsers block autoplay with sound: start muted rather than not at all.
    if (e.name === 'NotAllowedError' && !video.muted) {
      video.muted = true;
      video.play().catch(() => {});
    }
  });
  const togglePlay = () => { video.paused ? play() : video.pause(); wake(); };

  // --- controls ---------------------------------------------------------
  const playBtn = iconButton('play', 'Play', togglePlay, 'big');
  const prevBtn = iconButton('prev', 'Previous match', () => onOpen(prev), 'big');
  const nextBtn = iconButton('next', 'Next match', () => onOpen(next), 'big');
  prevBtn.disabled = !prev;
  nextBtn.disabled = !next;
  const muteBtn = iconButton('volume', 'Mute', () => { video.muted = !video.muted; });
  const lockBtn = iconButton('unlocked', 'Lock controls', () => {
    locked = !locked;
    el.classList.toggle('locked', locked);
    setIcon(lockBtn, locked ? 'locked' : 'unlocked');
    lockBtn.ariaLabel = lockBtn.title = locked ? 'Unlock controls' : 'Lock controls';
    closeMenu();
    wake();
  }, 'lock');
  const fullBtn = iconButton('full', 'Full screen', toggleFullscreen);
  const fitBtn = h('button', { type: 'button', className: 'text', textContent: 'Fit', 'aria-label': 'Picture size', onclick: () => {
    fit = (fit + 1) % FITS.length;
    fitBtn.textContent = FITS[fit][0];
    video.style.objectFit = FITS[fit][1];
  } });
  const seek = h('input', { type: 'range', min: 0, max: 1000, value: 0, step: 1, className: 'seek', 'aria-label': 'Seek',
    oninput: () => { dragging = true; renderTime(); wake(); },
    onchange: () => { const [a, b] = range(); dragging = false; seekTo(a + (seek.value / 1000) * (b - a)); } });
  const time = h('span', { className: 'time' });
  const liveBtn = h('button', { type: 'button', className: 'live', textContent: 'LIVE', hidden: true, onclick: goLive });
  const chips = h('div', { className: 'chips' }, match.sources.map((s, i) =>
    h('button', { type: 'button', className: 'chip', textContent: s.name, onclick: () => load(i) })));
  const menu = h('div', { className: 'menu', hidden: true });
  const status = h('div', { className: 'status', role: 'status', hidden: true });
  const spinner = h('div', { className: 'spinner', hidden: true });

  function renderTime() {
    const [a, b] = range();
    const span = b - a;
    const pos = dragging ? (seek.value / 1000) * span : video.currentTime - a;
    if (!dragging) seek.value = span > 0 ? (pos / span) * 1000 : 0;
    seek.style.setProperty('--p', `${seek.value / 10}%`);
    time.textContent = `${formatTime(Math.min(pos, span))} / ${formatTime(span)}`;
    liveBtn.hidden = !isLive();
    liveBtn.classList.toggle('on', span - pos < LIVE_EDGE_S);
  }

  // --- menus ------------------------------------------------------------
  const closeMenu = () => { menu.hidden = true; };
  function openMenu(title, items) {
    if (!menu.hidden && menu.dataset.title === title) return closeMenu();
    menu.dataset.title = title;
    menu.replaceChildren(h('strong', {}, title), ...items.map(([label, active, pick]) =>
      h('button', { type: 'button', className: active ? 'active' : '', textContent: label, onclick: () => { pick(); closeMenu(); wake(); } })));
    menu.hidden = false;
    wake();
  }
  const speedMenu = () => openMenu('Speed', SPEEDS.map((r) =>
    [r === 1 ? 'Normal' : `${r}×`, speed === r, () => { speed = r; video.playbackRate = r; }]));
  const qualityMenu = () => {
    const all = hls?.levels ?? [];
    // A single quality leaves nothing to choose.
    const levels = (all.length > 1 ? all : []).map((l, i) => ({ i, l })).sort((a, b) => b.l.bitrate - a.l.bitrate);
    openMenu('Quality', [
      ['Auto', !hls || hls.autoLevelEnabled, () => { if (hls) hls.currentLevel = -1; }],
      ...levels.map(({ i, l }) => [
        `${l.height ? `${l.height}p` : 'Audio'} · ${(l.bitrate / 1e6).toFixed(1)} Mbps`,
        !hls.autoLevelEnabled && hls.currentLevel === i,
        () => { hls.currentLevel = i; },
      ]),
    ]);
  };
  const subsMenu = () => {
    if (hls) {
      const off = hls.subtitleTrack === -1;
      return openMenu('Subtitles', [
        ['Off', off, () => { hls.subtitleTrack = -1; }],
        ...hls.subtitleTracks.map((t, i) => [t.name || t.lang, hls.subtitleTrack === i,
          () => { hls.subtitleDisplay = true; hls.subtitleTrack = i; }]),
      ]);
    }
    const tracks = [...video.textTracks];
    const show = (t) => tracks.forEach((x) => { x.mode = x === t ? 'showing' : 'disabled'; });
    openMenu('Subtitles', [
      ['Off', !tracks.some((t) => t.mode === 'showing'), () => show(null)],
      ...tracks.map((t) => [t.label || t.language, t.mode === 'showing', () => show(t)]),
    ]);
  };

  // --- loading ----------------------------------------------------------
  function teardown() {
    hls?.destroy();
    hls = null;
    liveWindow = null;
    video.removeAttribute('src');
    video.load();
  }

  function fail(reason) {
    teardown();
    spinner.hidden = true;
    const more = match.sources.length > 1;
    status.replaceChildren(
      h('p', {}, `${match.sources[sourceIndex].name}: ${reason}`),
      h('div', {},
        h('button', { type: 'button', textContent: 'Retry', onclick: () => load(sourceIndex) }),
        more && h('button', { type: 'button', textContent: 'Try next source', onclick: () => load((sourceIndex + 1) % match.sources.length) })));
    status.hidden = false;
    wake();
  }

  function load(i) {
    // Alternative sources of a recording share a timeline; live ones do not.
    const resumeAt = i !== sourceIndex && !isLive() ? video.currentTime : 0;
    teardown();
    sourceIndex = i;
    networkRetries = mediaRetries = 0;
    status.hidden = true;
    spinner.hidden = false;
    closeMenu();
    [...chips.children].forEach((c, n) => {
      c.classList.toggle('active', n === i);
      c.setAttribute('aria-pressed', n === i);
    });
    chips.children[i]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });

    const { url } = match.sources[i];
    const isFile = /\.(mp4|webm|mov|m4v)$/i.test(new URL(url).pathname);
    video.addEventListener('loadedmetadata', () => {
      video.playbackRate = speed;
      if (resumeAt && !isLive()) seekTo(resumeAt);
    }, { once: true });

    if (isFile || !Hls.isSupported()) {
      video.src = url;
    } else {
      hls = new Hls({ backBufferLength: 60 });
      hls.on(Hls.Events.LEVEL_UPDATED, (_, { details }) => {
        liveWindow = details.live ? [details.fragmentStart, details.edge] : null;
      });
      hls.on(Hls.Events.ERROR, (_, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRetries++ < 2) return hls.recoverMediaError();
        // Once playing, a dropped connection is worth a few retries.
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR && video.readyState > 0 && networkRetries++ < 3) return hls.startLoad();
        const code = data.response?.code;
        fail(code ? `the server answered ${code}.`
          : data.type === Hls.ErrorTypes.NETWORK_ERROR ? 'could not connect. The link may be down or may not allow playback in a browser.'
          : 'this stream could not be played.');
      });
      hls.loadSource(url);
      hls.attachMedia(video);
    }
    play();
    wake();
  }

  // --- visibility, gestures, keys ----------------------------------------
  function wake() {
    el.classList.remove('idle');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      if ((locked || !video.paused) && menu.hidden && status.hidden && !dragging) el.classList.add('idle');
    }, HIDE_MS);
  }
  function onTap(e) {
    if (tapTimer) { // double tap: skip on the sides, play/pause in the middle
      clearTimeout(tapTimer);
      tapTimer = null;
      if (locked) return wake();
      const x = e.clientX / el.clientWidth;
      return x < 0.35 ? skip(-10) : x > 0.65 ? skip(10) : togglePlay();
    }
    tapTimer = setTimeout(() => {
      tapTimer = null;
      if (!menu.hidden) closeMenu();
      else if (el.classList.contains('idle')) wake();
      else el.classList.add('idle');
    }, 250);
  }
  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) return await document.exitFullscreen();
      if (el.requestFullscreen) {
        await el.requestFullscreen();
        await screen.orientation?.lock?.('landscape');
      } else video.webkitEnterFullscreen?.(); // iPhone
    } catch { /* orientation lock is unsupported on desktop */ }
  }
  const onFullscreen = () => setIcon(fullBtn, document.fullscreenElement ? 'unfull' : 'full');
  const onKey = (e) => {
    wake(); // keyboard users need the controls visible to reach them
    if (locked || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === ' ' && e.target.closest?.('button')) return;
    const act = {
      ' ': togglePlay, k: togglePlay, ArrowLeft: () => skip(-10), ArrowRight: () => skip(10),
      m: () => muteBtn.click(), f: toggleFullscreen,
    }[e.key];
    if (act) { e.preventDefault(); act(); }
  };

  const el = h('section', { className: 'player', onpointermove: (e) => e.pointerType === 'mouse' && wake() },
    video,
    h('div', { className: 'shade', onclick: onTap }),
    spinner,
    h('div', { className: 'top ui' }, iconButton('back', 'Back', onBack), h('h1', {}, match.title)),
    lockBtn,
    h('div', { className: 'middle ui' }, prevBtn, iconButton('rew', 'Back 10 seconds', () => skip(-10), 'big'),
      playBtn, iconButton('fwd', 'Forward 10 seconds', () => skip(10), 'big'), nextBtn),
    h('div', { className: 'bottom ui' }, seek,
      h('div', { className: 'row' }, time, liveBtn, muteBtn, h('span', { className: 'gap' }),
        iconButton('speed', 'Speed', speedMenu), iconButton('subs', 'Subtitles', subsMenu),
        iconButton('quality', 'Quality', qualityMenu), fitBtn, fullBtn),
      chips),
    menu, status);

  const syncPlay = () => {
    setIcon(playBtn, video.paused ? 'play' : 'pause');
    playBtn.ariaLabel = playBtn.title = video.paused ? 'Play' : 'Pause';
    wake();
  };
  const on = (names, fn) => names.split(' ').forEach((n) => video.addEventListener(n, fn));
  on('play pause', syncPlay);
  on('timeupdate durationchange seeked', renderTime);
  on('waiting seeking', () => { spinner.hidden = !status.hidden; });
  on('playing seeked canplay', () => { spinner.hidden = true; });
  on('volumechange', () => {
    setIcon(muteBtn, video.muted ? 'muted' : 'volume');
    muteBtn.ariaLabel = muteBtn.title = video.muted ? 'Unmute' : 'Mute';
  });
  on('error', () => { if (!hls && video.getAttribute('src')) fail('this stream could not be played.'); });
  document.addEventListener('fullscreenchange', onFullscreen);
  document.addEventListener('keydown', onKey);
  onFullscreen();
  renderTime();

  if (match.sources.length) load(0);
  else { status.textContent = 'This match has no sources yet. Go back and edit it to add one.'; status.hidden = false; }

  return {
    el,
    destroy() {
      clearTimeout(hideTimer);
      clearTimeout(tapTimer);
      document.removeEventListener('fullscreenchange', onFullscreen);
      document.removeEventListener('keydown', onKey);
      teardown();
    },
  };
}
