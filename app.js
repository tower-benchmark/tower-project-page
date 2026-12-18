(() => {
'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const SVGNS = 'http://www.w3.org/2000/svg';

function el(tag, attrs = {}, parent, text) {
 const node = document.createElement(tag);
 for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
 if (text != null) node.textContent = text;
 if (parent) parent.appendChild(node);
 return node;
}
function sv(tag, attrs = {}, parent, text) {
 const node = document.createElementNS(SVGNS, tag);
 for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
 if (text != null) node.textContent = text;
 if (parent) parent.appendChild(node);
 return node;
}
function scrollToEl(node) {
 node.scrollIntoView({behavior: reduceMotion ? 'auto' : 'smooth', block: 'start'});
}

// Keyboard users get tooltips on focus; pointer users get them on hover.
let keyboardMode = false;
if (document.addEventListener) {
 document.addEventListener('keydown', e => { if (e.key === 'Tab' || e.key.startsWith('Arrow')) keyboardMode = true; });
 document.addEventListener('pointerdown', () => { keyboardMode = false; });
}

/* ------------------------------------------------------------------ tasks */

// Descriptions and operation plans follow the paper (Appendix A.2, Table 5). Recording lengths
// come from the media inventory of the real-world clips (original timeline).
const tasks = [
 {id: 'task2', letter: 'A', name: 'Cross Transfer', level: 'Easy', ops: {2: [2, 2], 3: [3, 3]}, seconds: {2: 83.0, 3: 107.5},
  plan: 'Per source layer: grasp → place',
  description: 'Each source layer holds one target block, with adjacent layers rotated by about 90°. The robot transfers blocks one by one and rebuilds the layer order and cross orientation on the destination base.'},
 {id: 'task1', letter: 'B', name: 'Two-Block Transfer', level: 'Easy', ops: {2: [4, 4], 3: [6, 6]}, seconds: {2: 113.7, 3: 160.8},
  plan: 'Per block: grasp → place; two blocks per layer',
  description: 'Each layer holds two side blocks in alternating orientation. The robot must preserve within-layer spacing and layer-to-layer orientation while rebuilding the tower; an early placement error changes the support for every later block.'},
 {id: 'task6', letter: 'C', name: 'Extract and Stack', level: 'Medium', ops: {2: [1, 1], 3: [2, 2]}, seconds: {2: 34.6, 3: 64.4},
  plan: 'Per target: grasp → extract → place',
  description: 'A protruding center block exposes a limited grasping surface. The robot grasps its end, extracts it horizontally without destabilizing neighboring supports, and places it at the prescribed pose on top of the tower.'},
 {id: 'task5', letter: 'D', name: 'Lateral Insertion', level: 'Medium', ops: {2: [1, 1], 3: [2, 2]}, seconds: {2: 43.4, 3: 109.0},
  plan: 'Per block: grasp → insert',
  description: 'The robot grasps an additional block, aligns it with the narrow gap between two side blocks, inserts it, and pushes it to the required depth. Small angular errors can jam the block or disturb the surrounding structure.'},
 {id: 'task4', letter: 'E', name: 'Layerwise Pushdown', level: 'Hard', ops: {2: [3, 3], 3: [6, 3]}, seconds: {2: 78.2, 3: 111.2},
  plan: 'Each prescribed push is one step, layer by layer',
  description: 'Starting at the top of a full tower, the robot pushes designated blocks in a prescribed arm-specific order before moving to the next layer. Each contact changes the structure presented to later actions.'},
 {id: 'task7', letter: 'F', name: 'Tool-Assisted Extraction', level: 'Hard', ops: {2: [5, 3], 3: [10, 6]}, seconds: {2: 126.2, 3: 204.8},
  plan: 'Per cycle: grasp tool → two pushes → place tool → two × (grasp → extract → place)',
  description: 'One arm grasps a dedicated red tool, pushes two designated side blocks into graspable configurations, and returns the tool. The other arm then extracts the exposed blocks and places them in the destination region.'}
];
const taskByLetter = Object.fromEntries(tasks.map(t => [t.letter, t]));
let task = 0, layer = 3, mediaMode = 'cinematic';
const cinematicSeconds = [15.2,15.733,14.5,14.6,15.767,16.467];
const player = document.getElementById('task-video');
const trailerVideo = document.getElementById('trailer-video');
const unmuteBtn = document.getElementById('trailer-unmute');
const fmtTime = s => { const r = Math.round(s); return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}`; };
const setText = (id, text) => { const n = document.getElementById(id); if (n) n.textContent = text; };

/* Hero trailer muted autoplay + 1-click sound toggle + off-screen pause */
let trailerUserPaused = false;
let trailerAutoPausing = false;
if (trailerVideo) {
 trailerVideo.muted = true;
 trailerVideo.defaultMuted = true;
 const tryTrailerPlay = () => { trailerVideo.play().catch(() => {}); };
 if (trailerVideo.readyState >= 1) tryTrailerPlay();
 else trailerVideo.addEventListener('loadedmetadata', tryTrailerPlay, {once: true});
 if (unmuteBtn) {
  const syncMuteUi = () => {
   const soundOn = !trailerVideo.muted && trailerVideo.volume > 0;
   unmuteBtn.setAttribute('aria-pressed', String(soundOn));
   unmuteBtn.setAttribute('aria-label', soundOn ? 'Mute trailer audio' : 'Unmute trailer audio');
   unmuteBtn.textContent = soundOn ? '🔊 Sound on' : '🔇 Unmute';
  };
  unmuteBtn.addEventListener('click', () => {
   trailerVideo.muted = !trailerVideo.muted;
   if (!trailerVideo.muted && trailerVideo.paused) trailerVideo.play().catch(() => {});
   syncMuteUi();
  });
  trailerVideo.addEventListener('volumechange', syncMuteUi);
 }
 trailerVideo.addEventListener('pause', () => {
  if (!trailerAutoPausing && !trailerVideo.ended) trailerUserPaused = true;
 });
 trailerVideo.addEventListener('play', () => { trailerUserPaused = false; });
}
if (trailerVideo && 'IntersectionObserver' in window) {
 new IntersectionObserver(entries => {
  for (const e of entries) {
   if (!e.isIntersecting && !trailerVideo.paused) {
    trailerAutoPausing = true;
    trailerVideo.pause();
    trailerAutoPausing = false;
   } else if (e.isIntersecting && trailerVideo.paused && !trailerUserPaused) {
    trailerVideo.play().catch(() => {});
   }
  }
 }, {threshold: 0.12}).observe(trailerVideo);
}

/* Task Suite viewport autoplay + automatic A -> B -> C -> D -> E -> F -> A switching */
let taskVideoActivated = false;
let taskAutoPausing = false;
let taskSwitchingSrc = false;
let taskUserPaused = false;
let taskInView = false;
const prefetchedVideos = new Set();

function videoSrcForTask(idx) {
 const t = tasks[idx], key = `${t.id}-${layer}`;
 const cinematic = mediaMode === 'cinematic';
 const mediaKey = cinematic ? `cinematic-${t.letter}` : key;
 return cinematic ? `assets/${mediaKey}-no-footer.mp4` : `assets/${mediaKey}.mp4`;
}

function prefetchNextTaskVideo() {
 const nextIdx = (task + 1) % tasks.length;
 const url = videoSrcForTask(nextIdx);
 if (prefetchedVideos.has(url)) return;
 prefetchedVideos.add(url);
 const link = document.createElement('link');
 link.rel = 'prefetch';
 link.as = 'video';
 link.href = url;
 document.head.appendChild(link);
}

function setTaskCardProgress(pct) {
 document.querySelectorAll('[data-task]').forEach(b => {
  const active = Number(b.dataset.task) === task;
  b.style.setProperty('--tp-prog', active ? `${pct.toFixed(1)}%` : '0%');
 });
}

if (player) {
 player.muted = true;
 player.defaultMuted = true;
 player.loop = false;
 player.addEventListener('pause', () => {
  if (player.currentTime > 0.05 && !taskAutoPausing && !taskSwitchingSrc && !player.ended && document.visibilityState !== 'hidden') {
   taskUserPaused = true;
  }
 });
 player.addEventListener('play', () => { taskUserPaused = false; });
 player.addEventListener('timeupdate', () => {
  if (!player.duration || !isFinite(player.duration)) return;
  const ratio = player.currentTime / player.duration;
  setTaskCardProgress(Math.min(100, Math.max(0, ratio * 100)));
  if (ratio > 0.5) prefetchNextTaskVideo();
 });
 player.addEventListener('ended', () => {
  setTaskCardProgress(100);
  task = (task + 1) % tasks.length;
  taskUserPaused = false;
  updateTask(true);
 });
}

function safePlayTaskVideo() {
 if (!player) return;
 player.muted = true;
 player.defaultMuted = true;
 player.playsInline = true;
 const p = player.play();
 if (p && typeof p.catch === 'function') {
  p.catch(() => {
   player.addEventListener('canplay', () => {
    if (taskInView && !taskUserPaused) {
     player.muted = true;
     player.play().catch(() => {});
    }
   }, {once: true});
  });
 }
}

function activateAndPlayTaskVideo(forcePlay = false) {
 if (!player) return;
 taskVideoActivated = true;
 const nextSrc = videoSrcForTask(task);
 if (player.getAttribute('src') !== nextSrc) {
  taskSwitchingSrc = true;
  player.setAttribute('src', nextSrc);
  player.load();
  taskSwitchingSrc = false;
 }
 if (forcePlay) taskUserPaused = false;
 if (forcePlay || !taskUserPaused) {
  safePlayTaskVideo();
 }
}

function updateTask(shouldPlay = false) {
 const t = tasks[task], key = `${t.id}-${layer}`, [g, p] = t.ops[layer];
 const cinematic = mediaMode === 'cinematic';
 const mediaKey = cinematic ? `cinematic-${t.letter}` : key;
 const nextPoster = `assets/${mediaKey}.jpg`;
 if (player && player.getAttribute('poster') !== nextPoster) player.setAttribute('poster', nextPoster);
 if (player) player.classList.toggle('cinematic', cinematic);
 setText('task-media-caption', cinematic ? 'Simulation (3 layers) · Scripted replay, speed labeled · Auto-cycles A → F' : 'Real world · 4 synchronized cameras, 1× speed · Auto-cycles A → F');
 document.querySelectorAll('[data-media]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.media === mediaMode)));
 document.querySelectorAll('[data-layer]').forEach(b => { b.disabled = cinematic && b.dataset.layer === '2'; });
 if (player) player.setAttribute('aria-label', `${t.name}, ${layer} layers, ${cinematic ? 'cinematic simulation' : 'real-world four camera views'}`);
 setTaskCardProgress(0);
 if (shouldPlay || taskVideoActivated) {
  activateAndPlayTaskVideo(shouldPlay);
 }
 setText('task-title', t.name);
 setText('task-description', t.description);
 setText('task-letter', t.letter);
 setText('task-level', `Task ${t.letter} · ${t.level}`);
 setText('task-ops', `${g + p} (${g} G + ${p} P)`);
 setText('task-plan', t.plan);
 setText('task-duration', fmtTime(cinematic ? cinematicSeconds[task] : t.seconds[layer]));
 const compare = document.getElementById('task-compare');
 if (compare && compare.firstChild) compare.firstChild.textContent = `Compare policies on Task ${t.letter}, ${layer} layers `;
 document.querySelectorAll('[data-task]').forEach(b => {
  const i = Number(b.dataset.task);
  b.setAttribute('aria-pressed', String(i === task));
  const img = b.querySelector && b.querySelector('img');
  const nextThumb = cinematic ? `assets/thumb-cinematic-${tasks[i].letter}.jpg` : `assets/${tasks[i].id}-${layer}.jpg`;
  if (img && img.getAttribute('src') !== nextThumb) img.setAttribute('src', nextThumb);
 });
 document.querySelectorAll('[data-layer]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.layer) === layer)));
}
document.querySelectorAll('[data-task]').forEach(b => b.addEventListener('click', () => { task = Number(b.dataset.task); updateTask(true); }));
document.querySelectorAll('[data-layer]').forEach(b => b.addEventListener('click', () => { layer = Number(b.dataset.layer); updateTask(true); }));

document.querySelectorAll('[data-media]').forEach(b => b.addEventListener('click', () => {
 mediaMode = b.dataset.media;
 if (mediaMode === 'cinematic') layer = 3;
 updateTask(true);
}));
updateTask(false);

const tasksSection = document.getElementById('tasks');
if (tasksSection && player) {
 const onTasksVisibility = visible => {
  taskInView = visible;
  if (visible) {
   if (!taskVideoActivated) activateAndPlayTaskVideo(true);
   else if (player.paused && !taskUserPaused) safePlayTaskVideo();
  } else if (taskVideoActivated && !player.paused) {
   taskAutoPausing = true;
   player.pause();
   taskAutoPausing = false;
  }
 };
 if ('IntersectionObserver' in window) {
  new IntersectionObserver(entries => {
   for (const e of entries) onTasksVisibility(e.isIntersecting);
  }, {rootMargin: '120px 0px', threshold: 0.05}).observe(player);
 } else {
  onTasksVisibility(true);
 }
}

/* ------------------------------------------------------------------ citation */

const copyButton = document.getElementById('copy-citation');
if (copyButton) copyButton.addEventListener('click', async () => {
 const status = document.getElementById('copy-status');
 const citation = document.getElementById('citation-text') || document.getElementById('citation');
 try { await navigator.clipboard.writeText(citation.textContent); status.textContent = 'Citation copied.'; }
 catch {
  const range = document.createRange(); range.selectNodeContents(citation);
  const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range);
  status.textContent = 'Citation selected. Use your browser’s Copy command.';
 }
});

/* ------------------------------------------------------------------ results data */

const DATA = typeof window !== 'undefined' ? window.TOWER_RESULTS : undefined;
const explorerEl = document.getElementById('explorer-chart');
const scatterEl = document.getElementById('scatter-chart');
if (!DATA || !explorerEl || !scatterEl || !document.createElementNS) return;

// Colours and marker shapes follow the paper's Figure 4; order follows Appendix Tables 18-21.
const POLICIES = [
 {id: 'pi05', name: 'π0.5', base: 'π', sub: '0.5', color: '#36C2F2', shape: 'circle'},
 {id: 'starvla', name: 'StarVLA-α', color: '#6D3DEB', shape: 'triangle'},
 {id: 'openwam', name: 'OpenWAM', color: '#16252E', shape: 'diamond'},
 {id: 'fastwam', name: 'Fast-WAM', color: '#FF5A67', shape: 'square'}
];
const policyById = Object.fromEntries(POLICIES.map(p => [p.id, p]));
const METRICS = {
 LHPR: {long: 'Long-horizon progress rate', unit: '%', max: 100, step: 25, better: 'higher', digits: 1},
 TSR: {long: 'Task success rate', unit: '%', max: 100, step: 25, better: 'higher', digits: 1},
 ODR: {long: 'Operation disturbance rate', unit: 'per counted step', max: 5, step: 1, better: 'lower', digits: 2},
 GSR: {long: 'G-operation success rate', unit: '%', max: 100, step: 25, better: 'higher', digits: 1},
 PSR: {long: 'P-operation success rate', unit: '%', max: 100, step: 25, better: 'higher', digits: 1}
};
const METRIC_ORDER = ['TSR', 'GSR', 'PSR', 'LHPR', 'ODR'];
const LETTERS = 'ABCDEF'.split('');
const index = new Map();
for (const row of DATA.rows) {
 const r = Object.fromEntries(DATA.fields.map((f, i) => [f, row[i]]));
 index.set(`${r.policy}|${r.task}|${r.layers}|${r.domain}`, r);
}
const get = (policy, letter, layers, domain) => index.get(`${policy}|${letter}|${layers}|${domain}`);
const fmt = (metric, v) => v.toFixed(METRICS[metric].digits);

function policyName(p, parent) {
 if (p.id === 'pi05') {
  el('span', {class: 'tw-greek'}, parent, 'π');
  el('sub', {}, parent, '0.5');
  return parent;
 }
 if (p.id === 'starvla') {
  parent.appendChild(document.createTextNode('StarVLA-'));
  el('span', {class: 'tw-greek'}, parent, 'α');
  return parent;
 }
 parent.appendChild(document.createTextNode(p.base || p.name));
 if (p.sub) el('sub', {}, parent, p.sub);
 return parent;
}
function policyNameSvg(p, textNode) {
 sv('tspan', {}, textNode, p.base || p.name);
 if (p.sub) sv('tspan', {dy: '3', 'font-size': '9.5'}, textNode, p.sub);
}
function shapeAt(parent, shape, x, y, size, attrs) {
 const s = size;
 if (shape === 'circle') return sv('circle', {cx: x, cy: y, r: s * 0.52, ...attrs}, parent);
 if (shape === 'square') return sv('rect', {x: x - s * 0.46, y: y - s * 0.46, width: s * 0.92, height: s * 0.92, ...attrs}, parent);
 if (shape === 'triangle') return sv('path', {d: `M${x} ${y - s * 0.62}L${x + s * 0.6} ${y + s * 0.42}L${x - s * 0.6} ${y + s * 0.42}Z`, ...attrs}, parent);
 return sv('path', {d: `M${x} ${y - s * 0.66}L${x + s * 0.62} ${y}L${x} ${y + s * 0.66}L${x - s * 0.62} ${y}Z`, ...attrs}, parent);
}
function glyphSvg(parent, kind, color, label) {
 const g = sv('svg', {viewBox: '0 0 14 14', 'aria-hidden': 'true', focusable: 'false'}, parent);
 if (kind === 'dot') sv('circle', {cx: 7, cy: 7, r: 4.6, fill: color}, g);
 else if (kind === 'hollow') sv('rect', {x: 2, y: 2, width: 10, height: 10, fill: 'none', stroke: color, 'stroke-width': 2.2}, g);
 else shapeAt(g, kind, 7, 7, 11, {fill: color});
 if (label) parent.appendChild(document.createTextNode(label));
 return g;
}
function tooltipFor(container) {
 let tip = container.querySelector('.tooltip');
 if (!tip) { tip = el('div', {class: 'tooltip', role: 'presentation'}, container); tip.hidden = true; }
 return tip;
}
function placeTooltip(container, tip, x, y) {
 tip.hidden = false;
 const cw = container.clientWidth, tw = tip.offsetWidth || 260, th = tip.offsetHeight || 160;
 let left = x + 16; if (left + tw > cw) left = Math.max(0, x - tw - 16);
 let top = y + 14; const ch = container.clientHeight; if (top + th > ch && y - th - 14 > 0) top = y - th - 14;
 tip.style.left = `${left}px`; tip.style.top = `${top}px`;
}
function keyLine(parent, color) { el('i', {class: 'tt-key', style: `background:${color}`, 'aria-hidden': 'true'}, parent); }
function setPressed(selector, attr, value) {
 $$(selector).forEach(b => b.setAttribute('aria-pressed', String(b.getAttribute(attr) === String(value))));
}
function observeWidth(node, fn) {
 let last = 0, raf = 0;
 const run = () => { raf = 0; const w = node.clientWidth; if (w && Math.abs(w - last) > 1) { last = w; fn(); } };
 if ('ResizeObserver' in window) new ResizeObserver(() => { if (!raf) raf = requestAnimationFrame(run); }).observe(node);
 else window.addEventListener('resize', () => { if (!raf) raf = requestAnimationFrame(run); });
}

/* ------------------------------------------------------------------ per-level policy leaderboard */

const ALL_ROWS = DATA.rows.map(row => Object.fromEntries(DATA.fields.map((f, i) => [f, row[i]])));
const LEVELS = Array.from(new Set(ALL_ROWS.map(r => r.layers))).sort((a, b) => a - b);

const LB_META = {
 openwam: {html: 'OpenWAM', sub: 'WAM · OpenWAM-Alpha'},
 fastwam: {html: 'Fast-WAM', sub: 'WAM · Wan2.2-TI2V-5B'},
 starvla: {html: 'StarVLA-<span class="tw-greek">α</span>', sub: 'VLA · Qwen3-VL-4B-Instruct'},
 pi05:    {html: '<span class="tw-greek">π</span><sub>0.5</sub>', sub: 'VLA · <span class="tw-greek">π</span><sub>0.5</sub> Base'}
};

const lb = {
 levelFilter: 'all', // 'all' or stringified layer number ('2', '3', ...)
 dom: 'real',        // 'real' | 'sim'
 met: 'LHPR',        // 'LHPR' | 'TSR' | 'ODR' | 'GSR' | 'PSR' | 'OPS'
 sortByLevel: {},    // per-level sort column: 'overall' | 'A'..'F' | 'odr'
 focusTask: null
};

function stackIconHtml(n) {
 const count = Math.min(n, 6);
 return `<span class="tw-stack-icon" aria-hidden="true">${'<i></i>'.repeat(count)}</span>`;
}

const levelSegEl = document.getElementById('level-seg');
if (levelSegEl) {
 levelSegEl.innerHTML = [
  `<button type="button" class="is-on" data-lvl="all" aria-pressed="true">All Levels (${LEVELS.length})</button>`,
  ...LEVELS.map(L => `<button type="button" data-lvl="${L}" aria-pressed="false">${stackIconHtml(L)}${L} Layers</button>`)
 ].join('');
 levelSegEl.querySelectorAll('button').forEach(btn => {
  btn.addEventListener('click', () => {
   lb.levelFilter = btn.dataset.lvl;
   lb.focusTask = null;
   syncLeaderboardControls();
   renderExplorer();
  });
 });
}

function syncLeaderboardControls() {
 $$('#level-seg button').forEach(b => {
  const on = b.dataset.lvl === lb.levelFilter;
  b.classList.toggle('is-on', on);
  b.setAttribute('aria-pressed', String(on));
 });
 $$('#dom-seg button').forEach(b => {
  const on = b.dataset.dom === lb.dom;
  b.classList.toggle('is-on', on);
  b.setAttribute('aria-pressed', String(on));
 });
 $$('#met-seg button').forEach(b => {
  const on = b.dataset.met === lb.met;
  b.classList.toggle('is-on', on);
  b.setAttribute('aria-pressed', String(on));
 });
}

$$('#dom-seg button').forEach(btn => btn.addEventListener('click', () => {
 lb.dom = btn.dataset.dom;
 syncLeaderboardControls();
 renderExplorer();
}));
$$('#met-seg button').forEach(btn => btn.addEventListener('click', () => {
 lb.met = btn.dataset.met;
 syncLeaderboardControls();
 renderExplorer();
}));

function exactTaskMetric(r, met) {
 if (r.C10 != null) {
  if (met === 'TSR')  return (r.S10 / 10) * 100;
  if (met === 'GSR')  return (r.G10 / (10 * r.nG)) * 100;
  if (met === 'PSR')  return (r.P10 / (10 * r.nP)) * 100;
  if (met === 'LHPR') return (r.C10 / (10 * r.planned)) * 100;
  if (met === 'ODR')  return r.D10 / (r.C10 + (10 - r.S10));
  if (met === 'OPS')  return r.C10 / 10;
 }
 return met === 'OPS' ? r.C : r[met];
}

function aggLevelMetric(sub, met) {
 if (!sub.length) return 0;
 if (met === 'ODR') {
  let num = 0, den = 0;
  for (const r of sub) {
   if (r.D10 != null) {
    num += r.D10;
    den += r.C10 + (10 - r.S10);
   } else {
    const w = r.C + (1 - r.TSR / 100);
    num += r.ODR * w;
    den += w;
   }
  }
  return den > 0 ? num / den : 0;
 }
 if (met === 'OPS') return sub.reduce((s, r) => s + exactTaskMetric(r, 'OPS'), 0);
 return sub.reduce((s, r) => s + exactTaskMetric(r, met), 0) / sub.length;
}

function fmtLbOverall(met, val, totalOps) {
 if (met === 'ODR') return val.toFixed(3);
 if (met === 'OPS') return `${val.toFixed(1)}/${totalOps}`;
 return `${val.toFixed(1)}%`;
}

function fmtLbTask(met, row) {
 if (met === 'ODR') return row.ODR.toFixed(2);
 if (met === 'OPS') return `${row.C.toFixed(1)}/${row.planned}`;
 return `${row[met].toFixed(1)}%`;
}

function renderLevelReportCard(L) {
 const m = lb.met, d = lb.dom, other = d === 'real' ? 'sim' : 'real';
 const dUp = d.toUpperCase(), oUp = other.toUpperCase();
 const sortCol = lb.sortByLevel[L] || 'overall';

 const plannedByTask = {};
 let totalPlanned = 0;
 for (const t of LETTERS) {
  const sample = get('openwam', t, L, 'real');
  plannedByTask[t] = sample ? sample.planned : 0;
  totalPlanned += plannedByTask[t];
 }

 const entries = POLICIES.map(p => {
  const realSub = LETTERS.map(t => get(p.id, t, L, 'real')).filter(Boolean);
  const simSub  = LETTERS.map(t => get(p.id, t, L, 'sim')).filter(Boolean);
  const activeSub = d === 'real' ? realSub : simSub;
  const realOv = aggLevelMetric(realSub, m);
  const simOv  = aggLevelMetric(simSub, m);
  const taskMap = {}, otherMap = {};
  for (const t of LETTERS) {
   taskMap[t]  = get(p.id, t, L, d);
   otherMap[t] = get(p.id, t, L, other);
  }
  const obj = {
   pol: p,
   meta: LB_META[p.id],
   realOv,
   simOv,
   overall: d === 'real' ? realOv : simOv,
   secondary: d === 'real' ? simOv : realOv,
   odr: aggLevelMetric(activeSub, 'ODR'),
   taskMap,
   otherMap
  };
  for (const t of LETTERS) obj[t] = exactTaskMetric(taskMap[t], m);
  return obj;
 });

 const isAsc = (sortCol === 'odr') || (m === 'ODR');
 entries.sort((a, b) => isAsc ? (a[sortCol] - b[sortCol]) : (b[sortCol] - a[sortCol]));
 entries.forEach((e, idx) => {
  if (idx > 0 && Math.abs(e[sortCol] - entries[idx - 1][sortCol]) < 1e-9) e.rank = entries[idx - 1].rank;
  else e.rank = idx + 1;
 });

 const cols = ['overall', ...LETTERS, ...(m !== 'ODR' ? ['odr'] : [])];
 const best = {};
 for (const c of cols) {
  const vals = entries.map(e => e[c]);
  const asc = (c === 'odr') || (m === 'ODR');
  best[c] = asc ? Math.min(...vals) : Math.max(...vals);
 }

 const meanReal = entries.reduce((s, e) => s + e.realOv, 0) / entries.length;
 const meanSim  = entries.reduce((s, e) => s + e.simOv, 0)  / entries.length;
 const mLabel = m === 'OPS' ? 'Ops' : m;

 const thSort = (key, label, extraCls = '') => {
  const on = sortCol === key;
  const isFocus = lb.focusTask === key;
  const asc = (key === 'odr') || (m === 'ODR');
  const ariaSort = on ? (asc ? 'ascending' : 'descending') : 'none';
  const arr = on ? `<span class="tw-arrow" aria-hidden="true">${asc ? '↑' : '↓'}</span>` : '';
  return `<th scope="col" aria-sort="${ariaSort}" tabindex="0" role="columnheader" class="is-sort ${extraCls} ${on ? 'is-active' : ''} ${isFocus ? 'is-focus-col' : ''}" data-lvl-sort="${L}:${key}">${label}${arr}</th>`;
 };

 return `<section class="tw-level-card" aria-label="${L}-Layer Benchmark Report">
  <div class="tw-level-head">
   <div class="tw-level-id">
    <span class="tw-level-badge">${stackIconHtml(L)}${L}L</span>
    <h4 class="tw-level-title">${L}-Layer Benchmark Report<span class="tw-level-sub">· ${totalPlanned} planned ops across Tasks A–F · 240 episodes / domain</span></h4>
   </div>
   <div class="tw-level-stats">
    <span>${L}L Mean ${mLabel}: <b>REAL ${fmtLbOverall(m, meanReal, totalPlanned)}</b> · <b>SIM ${fmtLbOverall(m, meanSim, totalPlanned)}</b></span>
   </div>
  </div>
  <div class="tw-table-scroll">
   <table class="tw-table">
    <thead>
     <tr class="tw-tier-row">
      <th colspan="2"></th>
      <th>Level Score</th>
      <th colspan="2" class="tw-group-sep"><span class="tw-tier-line">Easy</span></th>
      <th colspan="2" class="tw-group-sep"><span class="tw-tier-line">Medium</span></th>
      <th colspan="2" class="tw-group-sep"><span class="tw-tier-line">Hard</span></th>
      ${m !== 'ODR' ? '<th class="tw-group-sep">Safety</th>' : ''}
     </tr>
     <tr class="tw-col-row">
      <th scope="col" class="is-center">#</th>
      <th scope="col" class="is-left">Policy</th>
      ${thSort('overall', `${dUp} / ${oUp}`, 'is-left')}
      ${LETTERS.map((t, idx) => thSort(t, `${t}<span class="tw-ops-hint">(${plannedByTask[t]})</span>`, idx % 2 === 0 ? 'tw-group-sep' : '')).join('')}
      ${m !== 'ODR' ? thSort('odr', 'ODR ↓', 'tw-group-sep tw-odr-td') : ''}
     </tr>
    </thead>
    <tbody>
     ${entries.map(e => {
      const p = e.pol;
      const winOv = Math.abs(e.overall - best.overall) < 1e-6;
      const maxOdrScale = L >= 3 ? 1.5 : 1.0;
      const realPct = m === 'ODR' ? Math.max(0, Math.min(100, (1 - e.realOv / maxOdrScale) * 100))
                    : m === 'OPS' ? Math.max(0, (e.realOv / totalPlanned) * 100)
                    : Math.max(0, e.realOv);
      const simPct  = m === 'ODR' ? Math.max(0, Math.min(100, (1 - e.simOv / maxOdrScale) * 100))
                    : m === 'OPS' ? Math.max(0, (e.simOv / totalPlanned) * 100)
                    : Math.max(0, e.simOv);

      const taskCells = LETTERS.map((t, idx) => {
       const r = e.taskMap[t], ro = e.otherMap[t];
       const v = e[t];
       const win = Math.abs(v - best[t]) < 1e-6;
       const pct = m === 'ODR' ? Math.max(0, Math.min(100, (1 - r.ODR / 5.0) * 100))
                 : m === 'OPS' ? Math.max(0, (r.C / r.planned) * 100)
                 : Math.max(0, r[m]);
       const tip = `${p.name} · Task ${t} (${taskByLetter[t].name}, ${L}L) — ${dUp}: ${fmtLbTask(m, r)} | ${oUp}: ${fmtLbTask(m, ro)} | Ops: ${r.C.toFixed(1)}/${r.planned}`;
       return `<td class="tw-task-td ${idx % 2 === 0 ? 'tw-group-sep' : ''} ${win ? 'is-best' : ''} ${lb.focusTask === t ? 'tw-focus-td' : ''}" title="${tip}">
        <div class="tw-val">${win ? '<i class="tw-dot"></i>' : ''}${fmtLbTask(m, r)}</div>
        <div class="tw-micro-track"><div class="tw-micro-fill" style="width:${pct.toFixed(1)}%"></div></div>
       </td>`;
      }).join('');

      const winOdr = m !== 'ODR' && Math.abs(e.odr - best.odr) < 1e-6;
      return `<tr class="tw-row ${e.rank === 1 ? 'is-top' : ''}">
       <td class="tw-rank-td"><span class="tw-rank-box">0${e.rank}</span></td>
       <td class="tw-pol-td">
        <div class="tw-pol-line">
         <span class="tw-glyph" data-shape="${p.shape}" style="background:${p.color};--g-col:${p.color}"></span>
         <span class="tw-pol-name">${e.meta.html}</span>
        </div>
        <div class="tw-pol-sub">${e.meta.sub}</div>
       </td>
       <td class="tw-ov-td">
        <div class="tw-ov-nums">
         <span class="tw-ov-pri ${winOv ? 'is-best' : ''}">${winOv ? '<i class="tw-dot"></i>' : ''}${fmtLbOverall(m, e.overall, totalPlanned)}</span>
         <span class="tw-ov-sec">${oUp} ${fmtLbOverall(m, e.secondary, totalPlanned)}</span>
        </div>
        <div class="tw-dual-bars">
         <div class="tw-bar-bg" title="REAL: ${fmtLbOverall(m, e.realOv, totalPlanned)}"><div class="tw-bar-real" style="width:${realPct.toFixed(1)}%"></div></div>
         <div class="tw-bar-bg" title="SIM: ${fmtLbOverall(m, e.simOv, totalPlanned)}"><div class="tw-bar-sim" style="width:${simPct.toFixed(1)}%"></div></div>
        </div>
       </td>
       ${taskCells}
       ${m !== 'ODR' ? `<td class="tw-odr-td tw-group-sep ${winOdr ? 'is-best' : ''}"><span class="tw-val">${winOdr ? '<i class="tw-dot"></i>' : ''}${e.odr.toFixed(3)}</span></td>` : ''}
      </tr>`;
     }).join('')}
    </tbody>
   </table>
  </div>
 </section>`;
}

function renderExplorer() {
 const shownLevels = lb.levelFilter === 'all' ? LEVELS : [Number(lb.levelFilter)];
 explorerEl.innerHTML = shownLevels.map(L => renderLevelReportCard(L)).join('');
 explorerEl.querySelectorAll('[data-lvl-sort]').forEach(th => {
  const trigger = () => {
   const [lvl, col] = th.dataset.lvlSort.split(':');
   lb.sortByLevel[Number(lvl)] = col;
   lb.focusTask = LETTERS.includes(col) ? col : null;
   renderExplorer();
  };
  th.addEventListener('click', trigger);
  th.addEventListener('keydown', e => {
   if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); trigger(); }
  });
 });
}

function focusChart(node) {
 scrollToEl(node.closest('.chart-card, .explorer-block') || node);
}
const compareBtn = document.getElementById('task-compare');
if (compareBtn) compareBtn.addEventListener('click', () => {
 const letter = tasks[task].letter;
 lb.levelFilter = String(layer);
 lb.focusTask = letter;
 lb.sortByLevel[layer] = letter;
 syncLeaderboardControls();
 renderExplorer();
 focusChart(explorerEl);
});
$$('[data-show]').forEach(b => b.addEventListener('click', () => {
 const what = b.dataset.show;
 if (what === 'partial') {
  lb.levelFilter = '3';
  lb.dom = 'real';
  lb.met = 'LHPR';
  lb.focusTask = 'D';
  lb.sortByLevel[3] = 'D';
  syncLeaderboardControls();
  renderExplorer();
  focusChart(explorerEl);
 } else if (what === 'height') {
  lb.levelFilter = 'all';
  lb.met = 'LHPR';
  lb.focusTask = null;
  syncLeaderboardControls();
  renderExplorer();
  focusChart(explorerEl);
 } else if (what === 'correspondence') {
  focusChart(scatterEl);
  scatterEl.focus({preventScroll: true});
 }
}));

/* ------------------------------------------------------------------ SIM-REAL scatter */

const sc = {visible: new Set(POLICIES.map(p => p.id)), layer: 'all', active: null, points: []};
for (const p of POLICIES) for (const layers of LEVELS) for (const letter of LETTERS) {
 const s = get(p.id, letter, layers, 'sim'), r = get(p.id, letter, layers, 'real');
 sc.points.push({policy: p, letter, layers, sim: s.C, real: r.C, planned: s.planned, lhprSim: s.LHPR, lhprReal: r.LHPR});
}
const isShown = pt => sc.visible.has(pt.policy.id) && (sc.layer === 'all' || String(pt.layers) === sc.layer);

const chipBox = document.getElementById('policy-chips');
for (const p of POLICIES) {
 const b = el('button', {type: 'button', 'aria-pressed': 'true', 'data-policy-chip': p.id}, chipBox);
 glyphSvg(b, p.shape, p.color);
 policyName(p, el('span', {}, b));
 b.addEventListener('click', () => {
  if (sc.visible.has(p.id)) sc.visible.delete(p.id); else sc.visible.add(p.id);
  if (!sc.visible.size) POLICIES.forEach(q => sc.visible.add(q.id));
  sc.active = null; renderScatter();
 });
}
$$('[data-sc-layer]').forEach(b => b.addEventListener('click', () => { sc.layer = b.dataset.scLayer; sc.active = null; renderScatter(); }));

function renderScatter() {
 $$('[data-policy-chip]').forEach(b => b.setAttribute('aria-pressed', String(sc.visible.has(b.dataset.policyChip))));
 setPressed('[data-sc-layer]', 'data-sc-layer', sc.layer);
 $$('#policy-stats tr[data-policy]').forEach(tr => tr.classList.toggle('is-dim', !sc.visible.has(tr.dataset.policy)));

 const S = Math.max(280, Math.min(scatterEl.clientWidth || 520, 560));
 const ml = 50, mr = 14, mt = 24, mb = 48, pw = S - ml - mr, ph = S - mt - mb;
 const X = v => ml + (v / 12) * pw, Y = v => mt + ph - (v / 12) * ph;
 scatterEl.textContent = '';
 const shown = sc.points.filter(isShown);
 const svgEl = sv('svg', {width: S, height: S, viewBox: `0 0 ${S} ${S}`, role: 'img',
  'aria-label': `Scatter plot of mean successful operations per episode, SIM on the horizontal axis and REAL on the vertical axis, ${shown.length} of 48 settings shown.`}, scatterEl);
 for (let v = 0; v <= 12; v += 2) {
  sv('line', {x1: X(v), x2: X(v), y1: mt, y2: mt + ph, stroke: '#E5E9ED'}, svgEl);
  sv('line', {x1: ml, x2: ml + pw, y1: Y(v), y2: Y(v), stroke: '#E5E9ED'}, svgEl);
  sv('text', {class: 'tick', x: X(v), y: mt + ph + 18, 'text-anchor': 'middle'}, svgEl, String(v));
  sv('text', {class: 'tick', x: ml - 10, y: Y(v) + 4, 'text-anchor': 'end'}, svgEl, String(v));
 }
 sv('line', {x1: X(0), y1: Y(0), x2: X(12), y2: Y(12), stroke: '#8E99A3', 'stroke-width': 1.2, 'stroke-dasharray': '4 3'}, svgEl);
 sv('text', {x: X(12), y: mt - 8, 'text-anchor': 'end', 'font-size': 11.5}, svgEl, 'dashed line: SIM = REAL');
 sv('text', {x: ml + pw / 2, y: S - 8, 'text-anchor': 'middle', class: 'ink', 'font-weight': 600}, svgEl, 'SIM · successful operations per episode');
 sv('text', {x: 14, y: mt + ph / 2, 'text-anchor': 'middle', class: 'ink', 'font-weight': 600, transform: `rotate(-90 14 ${mt + ph / 2})`}, svgEl, 'REAL · successful operations per episode');

 const dim = sv('g', {opacity: 0.16}, svgEl), live = sv('g', {}, svgEl);
 for (const pt of sc.points) {
  pt.x = X(pt.sim); pt.y = Y(pt.real); pt.shown = isShown(pt);
  if (!pt.shown) shapeAt(dim, pt.policy.shape, pt.x, pt.y, 10, {fill: pt.policy.color});
 }
 for (const pt of sc.points.filter(p => p.shown)) {
  shapeAt(live, pt.policy.shape, pt.x, pt.y, 11, {fill: pt.policy.color, stroke: '#fff', 'stroke-width': 1.4});
 }
 sc.ring = sv('circle', {r: 11, fill: 'none', stroke: '#0866D9', 'stroke-width': 2, opacity: 0}, svgEl);

 const names = POLICIES.filter(p => sc.visible.has(p.id)).map(p => p.name);
 document.getElementById('scatter-summary').textContent =
  `${shown.length} of 48 settings shown · ${names.length === 4 ? 'all four policies' : names.join(', ')} · ${sc.layer === 'all' ? 'both heights' : `${sc.layer} layers`}. Each point averages ten episodes per domain.`;
 renderScatterTable(shown);
 if (sc.active != null && sc.points[sc.active] && sc.points[sc.active].shown) showScatterTip(sc.active);
 else hideScatterTip();
}

function showScatterTip(i) {
 const pt = sc.points[i]; if (!pt) return;
 sc.active = i;
 sc.ring.setAttribute('cx', pt.x); sc.ring.setAttribute('cy', pt.y); sc.ring.setAttribute('opacity', 1);
 const matches = sc.points.filter(q => q.shown && Math.abs(q.sim - pt.sim) < 1e-6 && Math.abs(q.real - pt.real) < 1e-6);
 const list = matches.length ? matches : [pt];
 const tip = tooltipFor(scatterEl);
 tip.textContent = '';
 list.forEach((mPt, idx) => {
  if (idx > 0) el('div', {style: 'border-top:1px solid #E2E8F0;margin:8px 0 6px'}, tip);
  const title = el('div', {class: 'tt-title'}, tip);
  policyName(mPt.policy, title);
  title.appendChild(document.createTextNode(` · Task ${mPt.letter}, ${mPt.layers} layers`));
  el('div', {class: 'tt-sub'}, tip, taskByLetter[mPt.letter].name);
  const table = el('table', {}, tip);
  const head = el('tr', {}, el('thead', {}, table));
  el('th', {scope: 'col'}, head, '');
  for (const [label, color] of [['SIM', '#2765C5'], ['REAL', '#986B15']]) { const th = el('th', {scope: 'col'}, head); keyLine(th, color); th.appendChild(document.createTextNode(label)); }
  const body = el('tbody', {}, table);
  let tr = el('tr', {class: 'is-metric'}, body);
  el('th', {scope: 'row'}, tr, 'Ops / episode'); el('td', {}, tr, mPt.sim.toFixed(1)); el('td', {}, tr, mPt.real.toFixed(1));
  tr = el('tr', {}, body);
  el('th', {scope: 'row'}, tr, 'LHPR'); el('td', {}, tr, `${mPt.lhprSim.toFixed(1)}%`); el('td', {}, tr, `${mPt.lhprReal.toFixed(1)}%`);
  tr = el('tr', {}, body);
  el('th', {scope: 'row'}, tr, 'Planned ops'); el('td', {colspan: 2}, tr, String(mPt.planned));
 });
 placeTooltip(scatterEl, tip, pt.x, pt.y);
 if (keyboardMode) document.getElementById('scatter-live').textContent =
  list.map(mPt => `${mPt.policy.name}, Task ${mPt.letter}, ${mPt.layers} layers: SIM ${mPt.sim.toFixed(1)}, REAL ${mPt.real.toFixed(1)} of ${mPt.planned} planned`).join('; ') + '.';
}
function hideScatterTip() {
 sc.active = null;
 tooltipFor(scatterEl).hidden = true;
 if (sc.ring) sc.ring.setAttribute('opacity', 0);
}
function nearestPoint(e) {
 const rect = scatterEl.querySelector('svg').getBoundingClientRect();
 const mx = e.clientX - rect.left, my = e.clientY - rect.top;
 let best = null, bestD = 26 * 26;
 sc.points.forEach((pt, i) => { if (!pt.shown) return; const d = (pt.x - mx) ** 2 + (pt.y - my) ** 2; if (d < bestD) { bestD = d; best = i; } });
 return best;
}
scatterEl.addEventListener('pointermove', e => {
 if (e.pointerType === 'touch') return;
 const i = nearestPoint(e);
 if (i == null) hideScatterTip(); else if (i !== sc.active) showScatterTip(i);
});
scatterEl.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch' && !keyboardMode) hideScatterTip(); });
scatterEl.addEventListener('pointerdown', e => {
 if (e.pointerType !== 'touch') return;
 const i = nearestPoint(e);
 if (i == null || i === sc.active) hideScatterTip(); else showScatterTip(i);
});
document.addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && !scatterEl.contains(e.target)) hideScatterTip(); });
function shownOrder() { return sc.points.map((p, i) => [p, i]).filter(([p]) => p.shown).map(([, i]) => i); }
scatterEl.addEventListener('focus', () => { if (sc.active == null && keyboardMode) { const o = shownOrder(); if (o.length) showScatterTip(o[0]); } });
scatterEl.addEventListener('blur', hideScatterTip);
scatterEl.addEventListener('keydown', e => {
 const order = shownOrder(); if (!order.length) return;
 let k = order.indexOf(sc.active);
 if (e.key === 'ArrowRight' || e.key === 'ArrowDown') k = Math.min(order.length - 1, k + 1);
 else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') k = Math.max(0, k < 0 ? 0 : k - 1);
 else if (e.key === 'Home') k = 0;
 else if (e.key === 'End') k = order.length - 1;
 else if (e.key === 'Escape') { hideScatterTip(); return; }
 else return;
 e.preventDefault(); keyboardMode = true; showScatterTip(order[k]);
});

function renderScatterTable() {
 const box = document.getElementById('scatter-table');
 if (!box) return;
 const shownLevels = sc.layer === 'all' ? LEVELS : [Number(sc.layer)];
 const activePols = POLICIES.filter(p => sc.visible.has(p.id));
 box.innerHTML = `<div class="tw-step-levels">${shownLevels.map(L => {
  const plannedByTask = {};
  let totalPlanned = 0;
  for (const t of LETTERS) {
   const s = get('openwam', t, L, 'real');
   plannedByTask[t] = s ? s.planned : 0;
   totalPlanned += plannedByTask[t];
  }
  const entries = activePols.map(p => {
   let simSum = 0, realSum = 0;
   const pairs = {};
   for (const t of LETTERS) {
    const rs = get(p.id, t, L, 'sim'), rr = get(p.id, t, L, 'real');
    simSum += rs.C; realSum += rr.C;
    pairs[t] = {sim: rs.C, real: rr.C, planned: rr.planned};
   }
   return {pol: p, meta: LB_META[p.id], simSum, realSum, pairs};
  }).sort((a, b) => b.realSum - a.realSum);
  const bestReal = Math.max(...entries.map(e => e.realSum));
  const bestTask = {};
  for (const t of LETTERS) bestTask[t] = Math.max(...entries.map(e => e.pairs[t].real));

  return `<section class="tw-level-card" aria-label="${L}-Layer Step Counts">
   <div class="tw-level-head">
    <div class="tw-level-id">
     <span class="tw-level-badge">${stackIconHtml(L)}${L}L</span>
     <h4 class="tw-level-title">${L}-Layer Successful Operations per Episode<span class="tw-level-sub">· REAL (SIM) out of ${totalPlanned} planned ops</span></h4>
    </div>
    <div class="tw-level-stats"><span>Appendix Tables 20–21</span></div>
   </div>
   <div class="tw-table-scroll">
    <table class="tw-table">
     <thead>
      <tr class="tw-col-row">
       <th scope="col" class="is-center">#</th>
       <th scope="col" class="is-left">Policy</th>
       <th scope="col" class="is-left">Total REAL (SIM)</th>
       ${LETTERS.map((t, idx) => `<th scope="col" class="${idx % 2 === 0 ? 'tw-group-sep' : ''}">${t}<span class="tw-ops-hint">(/${plannedByTask[t]})</span></th>`).join('')}
      </tr>
     </thead>
     <tbody>
      ${entries.map((e, idx) => {
       const rank = idx + 1;
       const winTot = entries.length > 1 && Math.abs(e.realSum - bestReal) < 1e-6;
       return `<tr class="tw-row ${rank === 1 ? 'is-top' : ''}">
        <td class="tw-rank-td"><span class="tw-rank-box">0${rank}</span></td>
        <td class="tw-pol-td">
         <div class="tw-pol-line">
          <span class="tw-glyph" data-shape="${e.pol.shape}" style="background:${e.pol.color};--g-col:${e.pol.color}"></span>
          <span class="tw-pol-name">${e.meta.html}</span>
         </div>
        </td>
        <td class="tw-ov-td">
         <span class="tw-ov-pri ${winTot ? 'is-best' : ''}">${winTot ? '<i class="tw-dot"></i>' : ''}${e.realSum.toFixed(1)}/${totalPlanned}</span>
         <span class="tw-ov-sec"> (SIM ${e.simSum.toFixed(1)})</span>
        </td>
        ${LETTERS.map((t, ti) => {
         const pr = e.pairs[t];
         const win = entries.length > 1 && Math.abs(pr.real - bestTask[t]) < 1e-6;
         return `<td class="tw-task-td ${ti % 2 === 0 ? 'tw-group-sep' : ''} ${win ? 'is-best' : ''}">
          <span class="tw-val">${win ? '<i class="tw-dot"></i>' : ''}${pr.real.toFixed(1)}</span>
          <span class="tw-step-subpair"> (${pr.sim.toFixed(1)})</span>
         </td>`;
        }).join('')}
       </tr>`;
      }).join('')}
     </tbody>
    </table>
   </div>
  </section>`;
 }).join('')}</div>`;
}

const paperView = document.getElementById('paper-view');
$$('[data-view]').forEach(b => b.addEventListener('click', () => {
 const paper = b.dataset.view === 'paper';
 setPressed('[data-view]', 'data-view', b.dataset.view);
 paperView.hidden = !paper;
 scatterEl.hidden = paper;
 $('#correspondence .corr-main .controls').hidden = paper;
 document.getElementById('scatter-summary').hidden = paper;
}));

renderExplorer();
renderScatter();
observeWidth(scatterEl, renderScatter);

/* ------------------------------------------- Real2Sim metrology explorer */
const r2sStages = [
 {
  letter: 'A', tone: 'blue', eyebrow: 'Stage A · Geometry', title: 'Scene Reconstruction',
  summary: 'Station CAD, mounting photos, and measured block dimensions and mass are assembled into SimReady USD assets via an agent-assisted CAD-to-USD workflow.',
  kpis: [
   ['Block size', '150 × 50 × 30 mm'],
   ['Block mass', '105.6 g'],
   ['Solver', 'TGS GPU · 16/4'],
   ['Output', 'SimReady USD']
  ],
  views: [
   {id: 'usd', label: 'USD Assets', title: 'Workstation & Jenga USD', src: 'assets/r2s-scene-usd.jpg', alt: 'Simulated Isaac Sim workstation and textured Jenga block USD asset.'},
   {id: 'diag', label: 'Pipeline', title: 'CAD-to-USD Pipeline', src: 'assets/r2s-panel-A.jpg', alt: 'Panel A of Figure 3: CAD and photo inputs assembled into workstation and block USD assets.'}
  ]
 },
 {
  letter: 'B', tone: 'purple', eyebrow: 'Stage B · Vision Metrology', title: 'Camera Alignment',
  summary: 'Point-to-plane ICP with silhouette, contour, and depth losses aligns static RGB-D views without fiducials; wrist cameras fit multi-pose gripper silhouettes.',
  kpis: [
   ['Static IoU', '0.935 / 0.910'],
   ['Table depth P50', '2.39 mm'],
   ['Left wrist IoU', '0.727 → 0.855'],
   ['Back wrist IoU', '0.912 (2.35 px)']
  ],
  views: [
   {id: 'fixed', label: 'Fixed Overlay', title: 'Fixed Camera Overlay', src: 'assets/r2s-camera-fixed.jpg', alt: 'Fixed camera alignment comparing reality, simulation, and red-cyan overlay with 0.935 Jenga IoU.'},
   {id: 'wrist', label: 'Wrist Masks', title: 'Wrist Silhouette Masks', src: 'assets/r2s-camera-wrist.jpg', alt: 'Wrist camera multi-pose silhouette alignment before and after optimization.'},
   {id: 'diag', label: 'Diagram', title: 'Calibration Pipeline', src: 'assets/r2s-panel-B.jpg', alt: 'Panel B of Figure 3: fixed and wrist camera alignment stages.'}
  ]
 },
 {
  letter: 'C', tone: 'blue', eyebrow: 'Stage C · System ID', title: 'Robot Dynamics Alignment',
  summary: 'Two-stage CMA-ES fits armature, joint friction, command delay, and PD gains per arm against free-motion step and sine joint trajectories in Isaac Lab.',
  kpis: [
   ['Pos RMSE drop', '−28.0% / −18.5%'],
   ['Vel RMSE drop', '−45.2% / −51.1%'],
   ['Fitted delay', '5 ms / 10 ms'],
   ['Trajectories / arm', '28 fit · 28 test']
  ],
  views: [
   {id: 'cma', label: 'CMA-ES Curves', title: 'Two-Stage CMA-ES & Held-Out Response', src: 'assets/r2s-panel-C.jpg', alt: 'Panel C of Figure 3: two-stage CMA-ES dynamics identification and simulated vs recorded joint motion.'}
  ]
 },
 {
  letter: 'D', tone: 'purple', eyebrow: 'Stage D · Contact Physics', title: 'Physics Alignment',
  summary: 'A robot-held digital force gauge measures breakaway and sliding tangential forces across ten static and ten dynamic trials per contact pair.',
  kpis: [
   ['Jenga–Jenga μs', '0.551 ± 0.046'],
   ['Jenga–Jenga μd', '0.263 ± 0.029'],
   ['Jenga–PLA μs / μd', '0.392 / 0.242'],
   ['Trials / pair', '10 static · 10 dyn']
  ],
  views: [
   {id: 'curve', label: 'Friction Curves', title: 'Breakaway & Sliding Friction', src: 'assets/r2s-panel-D.jpg', alt: 'Panel D of Figure 3: force-gauge friction measurement equations and breakaway-to-sliding curve.'},
   {id: 'photos', label: 'Apparatus', title: 'Force-Gauge Setup', src: 'assets/r2s-friction-photos.jpg', alt: 'Physical force-gauge friction tests on Jenga-Jenga and Jenga-PLA surfaces.'}
  ]
 }
];

const r2sPanel = document.getElementById('r2s-panel');
const r2sFigureWrap = document.getElementById('r2s-figure-wrap');
const r2sTabs = $$('[data-r2s-stage]');
const r2sQuads = $$('[data-r2s-quad]');
const r2sModeBtns = $$('[data-r2s-mode]');
const r2sSubtabs = document.getElementById('r2s-subtabs');
const r2sImg = document.getElementById('r2s-img');
const r2sVisualLabel = document.getElementById('r2s-visual-label');
const r2sKpis = document.getElementById('r2s-kpis');
const r2sSpotBtn = document.getElementById('r2s-spotlight-btn');

let r2sStageIdx = 0;
let r2sMode = 'inspector';
const r2sViewIdx = [0, 0, 0, 0];

function renderR2sView() {
 const st = r2sStages[r2sStageIdx];
 const v = st.views[r2sViewIdx[r2sStageIdx]] || st.views[0];
 if (r2sImg) { r2sImg.src = v.src; r2sImg.alt = v.alt; }
 if (r2sVisualLabel) r2sVisualLabel.textContent = v.title;
 if (r2sSubtabs) {
  if (st.views.length <= 1) {
   r2sSubtabs.hidden = true;
   r2sSubtabs.innerHTML = '';
  } else {
   r2sSubtabs.hidden = false;
   r2sSubtabs.innerHTML = '';
   st.views.forEach((vw, idx) => {
    const b = el('button', {type: 'button', 'aria-pressed': String(idx === r2sViewIdx[r2sStageIdx])}, r2sSubtabs, vw.label);
    b.addEventListener('click', () => { r2sViewIdx[r2sStageIdx] = idx; renderR2sView(); });
   });
  }
 }
}

function renderR2s() {
 const st = r2sStages[r2sStageIdx];
 r2sTabs.forEach((b, idx) => {
  const on = idx === r2sStageIdx;
  b.setAttribute('aria-selected', String(on));
  b.tabIndex = on ? 0 : -1;
 });
 r2sQuads.forEach((q, idx) => q.classList.toggle('is-active', idx === r2sStageIdx));
 if (r2sPanel) {
  r2sPanel.dataset.tone = st.tone;
  r2sPanel.setAttribute('aria-labelledby', `r2s-tab-${r2sStageIdx}`);
  r2sPanel.hidden = r2sMode !== 'inspector';
 }
 if (r2sFigureWrap) r2sFigureWrap.hidden = r2sMode !== 'figure';
 r2sModeBtns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.r2sMode === r2sMode)));
 setText('r2s-badge', st.letter);
 setText('r2s-eyebrow', st.eyebrow);
 setText('r2s-title', st.title);
 setText('r2s-summary', st.summary);
 if (r2sSpotBtn && r2sSpotBtn.firstChild) r2sSpotBtn.firstChild.textContent = `Spotlight Stage ${st.letter} in Figure 3 `;
 if (r2sKpis) {
  r2sKpis.innerHTML = '';
  for (const [k, val] of st.kpis) {
   const box = el('div', {}, r2sKpis);
   el('dt', {}, box, k);
   el('dd', {}, box, val);
  }
 }
 renderR2sView();
}

if (r2sPanel) {
 r2sTabs.forEach((b, idx) => {
  b.addEventListener('click', () => { r2sStageIdx = idx; renderR2s(); });
  b.addEventListener('keydown', e => {
   if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
   e.preventDefault();
   r2sStageIdx = (r2sStageIdx + (e.key === 'ArrowRight' ? 1 : r2sStages.length - 1)) % r2sStages.length;
   renderR2s();
   r2sTabs[r2sStageIdx].focus();
  });
 });
 r2sModeBtns.forEach(b => b.addEventListener('click', () => {
  r2sMode = b.dataset.r2sMode;
  renderR2s();
 }));
 r2sQuads.forEach((q, idx) => q.addEventListener('click', () => {
  r2sStageIdx = idx;
  r2sMode = 'inspector';
  renderR2s();
 }));
 if (r2sSpotBtn) r2sSpotBtn.addEventListener('click', () => {
  r2sMode = 'figure';
  renderR2s();
 });
 renderR2s();
}

/* ----------------------------------------------------- topbar & left TOC */
const topbar = document.getElementById('topbar');
const heroResourceBar = $('.hero .resource-bar');
const tocLinks = $$('#toc-nav a[href^="#"]');
const tocTargets = tocLinks.map(a => ({
 link: a,
 target: document.getElementById(a.getAttribute('href').slice(1))
})).filter(x => x.target);

let tocTick = false;
function syncScrollChrome() {
 tocTick = false;
 if (topbar) {
  topbar.dataset.scrolled = window.scrollY > 12 ? 'true' : 'false';
  const passed = heroResourceBar ? heroResourceBar.getBoundingClientRect().bottom < 56 : window.scrollY > 360;
  topbar.dataset.heroPassed = passed ? 'true' : 'false';
 }
 if (!tocTargets.length) return;
 const atBottom = window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 24;
 let active = tocTargets[0].link;
 if (atBottom) {
  active = tocTargets[tocTargets.length - 1].link;
 } else {
  const cutoff = 148;
  for (const item of tocTargets) {
   if (item.target.getBoundingClientRect().top <= cutoff) active = item.link;
  }
 }
 for (const item of tocTargets) {
  if (item.link === active) item.link.setAttribute('aria-current', 'true');
  else item.link.removeAttribute('aria-current');
 }
}
function queueScrollChrome() {
 if (!tocTick) {
  tocTick = true;
  requestAnimationFrame(syncScrollChrome);
 }
}
window.addEventListener('scroll', queueScrollChrome, {passive: true});
window.addEventListener('resize', queueScrollChrome, {passive: true});
tocLinks.forEach(a => a.addEventListener('click', () => {
 tocLinks.forEach(x => x.removeAttribute('aria-current'));
 a.setAttribute('aria-current', 'true');
}));
syncScrollChrome();
})();
