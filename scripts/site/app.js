// Interactive 3D knowledge graph. Bundled by scripts/lib/site.mjs into site/index.html.
import * as THREE from 'three';
import ForceGraph3D from '3d-force-graph';

const DATA = window.__GRAPH__;
const UNIT = 0.3; // world units per CSS pixel of a label
const PX = 3; // canvas pixels per CSS pixel, for crisp labels

const THEMES = {
  dark: { bg: '#0D1117', pill: '#161B22', text: '#E6EDF3', muted: '#8B949E', spine: 0.55 },
  light: { bg: '#FFFFFF', pill: '#F6F8FA', text: '#1F2328', muted: '#59636E', spine: 0.6 },
};

const prefersDark = window.matchMedia('(prefers-color-scheme: dark)');
// A saved choice wins, then a theme set on <html> by an embedding viewer, then the OS setting.
let themeName = (() => {
  let saved = null;
  try {
    saved = localStorage.getItem('kg-theme');
  } catch {}
  const host = document.documentElement.dataset.theme;
  return saved || (host === 'light' || host === 'dark' ? host : prefersDark.matches ? 'dark' : 'light');
})();
const theme = () => THEMES[themeName];
const groupById = new Map(DATA.groups.map((g) => [g.id, g]));
const nodeById = new Map(DATA.nodes.map((n) => [n.id, n]));

// ---------- adjacency ----------
const neighbors = new Map(DATA.nodes.map((n) => [n.id, new Set()]));
for (const l of DATA.links) {
  neighbors.get(l.source).add(l.target);
  neighbors.get(l.target).add(l.source);
}

// ---------- label sprites ----------
const lum = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  const c = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * c((n >> 16) & 255) + 0.7152 * c((n >> 8) & 255) + 0.0722 * c(n & 255);
};
const iconColor = (hex) => {
  const l = lum(hex);
  if (themeName === 'dark' && l < 0.12) return theme().text;
  if (themeName === 'light' && l > 0.5) return theme().text;
  return hex;
};
const hexA = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

const STYLE = {
  center: { h: 66, size: 24, weight: 700, padX: 26 },
  hub: { h: 44, size: 17, weight: 600, padX: 18, icon: 20 },
  node: { h: 34, size: 15, weight: 500, padX: 13, icon: 17, gap: 8 },
};

const scratch = document.createElement('canvas').getContext('2d');
function textWidth(text, size, weight, family = 'Inter') {
  scratch.font = `${weight} ${size}px "${family}"`;
  return scratch.measureText(text).width;
}

function starPath(ctx, cx, cy, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  ctx.closePath();
}

function drawIcon(ctx, icon, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 24, size / 24);
  ctx.fillStyle = iconColor(icon.hex);
  ctx.fill(new Path2D(icon.path));
  ctx.restore();
}

function labelCanvas(n) {
  const t = theme();
  const color = n.color[themeName];
  let w;
  let h;
  if (n.kind === 'center') {
    const s = STYLE.center;
    w = Math.max(textWidth(n.label, s.size, s.weight), textWidth(n.sublabel, 13, 500, 'JetBrains Mono')) + s.padX * 2;
    h = s.h;
  } else if (n.kind === 'hub') {
    const s = STYLE.hub;
    w = textWidth(n.label, s.size, s.weight) + (n.icon ? s.icon + 9 : 0) + s.padX * 2;
    h = s.h;
  } else {
    const s = STYLE.node;
    const marker = n.icon ? s.icon : n.kind === 'project' ? 14 : 9;
    w = s.padX * 2 + marker + s.gap + textWidth(n.label, s.size, s.weight);
    h = s.h;
  }
  const pad = 3;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil((w + pad * 2) * PX);
  canvas.height = Math.ceil((h + pad * 2) * PX);
  const ctx = canvas.getContext('2d');
  ctx.scale(PX, PX);
  ctx.translate(pad, pad);
  const r = h / 2;
  const pill = () => {
    ctx.beginPath();
    ctx.roundRect(0.75, 0.75, w - 1.5, h - 1.5, r);
  };

  pill();
  ctx.fillStyle = t.pill;
  ctx.fill();
  if (n.kind === 'center') {
    ctx.lineWidth = 2;
    ctx.strokeStyle = t.text;
    ctx.stroke();
    ctx.fillStyle = t.text;
    ctx.textAlign = 'center';
    ctx.font = `700 ${STYLE.center.size}px "Inter"`;
    ctx.fillText(n.label, w / 2, h / 2 + 3);
    ctx.fillStyle = t.muted;
    ctx.font = `500 13px "JetBrains Mono"`;
    ctx.fillText(n.sublabel, w / 2, h / 2 + 21);
  } else if (n.kind === 'hub') {
    const s = STYLE.hub;
    ctx.fillStyle = hexA(color, themeName === 'dark' ? 0.22 : 0.14);
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = color;
    ctx.stroke();
    let tx = s.padX;
    if (n.icon) {
      drawIcon(ctx, n.icon, tx, h / 2 - s.icon / 2, s.icon);
      tx += s.icon + 9;
    }
    ctx.fillStyle = t.text;
    ctx.font = `600 ${s.size}px "Inter"`;
    ctx.fillText(n.label, tx, h / 2 + 6);
  } else {
    const s = STYLE.node;
    if (n.kind === 'project') {
      ctx.fillStyle = hexA(color, themeName === 'dark' ? 0.16 : 0.1);
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = color;
    } else {
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = hexA(color, n.kind === 'concept' ? 0.8 : 0.65);
      if (n.kind === 'concept') ctx.setLineDash([4, 3]);
    }
    pill();
    ctx.stroke();
    ctx.setLineDash([]);
    let tx = s.padX;
    if (n.icon) {
      drawIcon(ctx, n.icon, tx, h / 2 - s.icon / 2, s.icon);
      tx += s.icon + s.gap;
    } else if (n.kind === 'project') {
      starPath(ctx, tx + 7, h / 2, 7.5);
      ctx.fillStyle = color;
      ctx.fill();
      tx += 14 + s.gap;
    } else {
      ctx.beginPath();
      ctx.arc(tx + 4.5, h / 2, n.kind === 'concept' ? 3.6 : 4.3, 0, Math.PI * 2);
      if (n.kind === 'concept') {
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = color;
        ctx.stroke();
      } else {
        ctx.fillStyle = color;
        ctx.fill();
      }
      tx += 9 + s.gap;
    }
    ctx.fillStyle = t.text;
    ctx.font = `500 ${s.size}px "Inter"`;
    ctx.fillText(n.label, tx, h / 2 + 5.3);
  }
  return { canvas, w: w + pad * 2, h: h + pad * 2 };
}

function makeSprite(n) {
  const { canvas, w, h } = labelCanvas(n);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(w * UNIT, h * UNIT, 1);
  sprite.renderOrder = n.kind === 'center' ? 3 : n.kind === 'hub' ? 2 : 1;
  n.__sprite = sprite;
  return sprite;
}

// ---------- highlight state ----------
let hovered = null;
let selected = null;
const hiddenGroups = new Set();
const isVisible = (n) => !n.group || n.kind === 'hub' || !hiddenGroups.has(n.group) || n.kind === 'project';
const focusId = () => hovered?.id ?? selected?.id ?? null;
const lit = (id) => {
  const f = focusId();
  return !f || id === f || neighbors.get(f).has(id);
};

function refreshHighlight() {
  if (!graph) return;
  for (const n of DATA.nodes) if (n.__sprite) n.__sprite.material.opacity = lit(n.id) ? 1 : 0.14;
  graph.linkColor(graph.linkColor());
}

function linkColor(l) {
  const a = typeof l.source === 'object' ? l.source : nodeById.get(l.source);
  const b = typeof l.target === 'object' ? l.target : nodeById.get(l.target);
  const f = focusId();
  const on = !f || a.id === f || b.id === f;
  const base =
    l.type === 'related' ? theme().muted : l.type === 'uses' ? a.color[themeName] : b.color[themeName];
  const alpha = { spine: theme().spine, member: 0.5, project: 0.6, uses: 0.45, related: 0.35 }[l.type] ?? 0.4;
  return hexA(base, on ? (f ? Math.min(1, alpha + 0.35) : alpha) : 0.05);
}

// ---------- graph ----------
const el = document.getElementById('graph');
let graph;
let controls;

function start() {
  if (!hasWebGL()) {
    document.getElementById('nogl').hidden = false;
    return;
  }
  graph = new ForceGraph3D(el, { controlType: 'orbit' })
    .backgroundColor(theme().bg)
    .showNavInfo(false)
    .nodeId('id')
    .nodeThreeObject(makeSprite)
    .nodeThreeObjectExtend(false)
    .nodeVisibility(isVisible)
    .linkVisibility((l) => {
      const a = typeof l.source === 'object' ? l.source : nodeById.get(l.source);
      const b = typeof l.target === 'object' ? l.target : nodeById.get(l.target);
      return isVisible(a) && isVisible(b);
    })
    .linkColor(linkColor)
    .linkOpacity(1)
    .linkWidth((l) => (l.type === 'spine' ? 0.9 : l.type === 'project' ? 0.6 : 0))
    .linkDirectionalParticles((l) => (l.type === 'spine' || l.type === 'project' ? 2 : 0))
    .linkDirectionalParticleWidth(1.4)
    .linkDirectionalParticleSpeed(0.004)
    .linkDirectionalParticleColor((l) => linkColor(l))
    .onNodeHover((n) => {
      hovered = n || null;
      el.style.cursor = n ? 'pointer' : 'grab';
      refreshHighlight();
    })
    .onNodeClick((n) => select(n))
    .onBackgroundClick(() => select(null))
    .graphData({
      nodes: DATA.nodes,
      links: DATA.links.map((l) => ({ ...l })),
    });

  graph
    .d3Force('link')
    .distance((l) => ({ spine: 125, member: 58, project: 80 })[l.type] ?? 110)
    .strength((l) => ({ spine: 0.6, member: 0.7, project: 0.4 })[l.type] ?? 0.04);
  graph.d3Force('charge').strength((n) => (n.kind === 'hub' ? -350 : n.kind === 'center' ? -500 : -120));

  controls = graph.controls();
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.5;
  controls.addEventListener('start', () => {
    controls.autoRotate = false;
  });

  // Settle most of the layout before the first frame, then frame the whole graph.
  graph.warmupTicks(120).cooldownTime(5000);
  setTimeout(() => frame(0), 60);
  let fitted = false;
  graph.onEngineStop(() => {
    if (fitted) return;
    fitted = true;
    if (!selected) frame(900);
  });

  window.addEventListener('resize', () => graph.width(window.innerWidth).height(window.innerHeight));
  document.getElementById('count').textContent = String(DATA.nodes.length);
  applyTheme();
  window.__kg = { graph, select, nodeById };
}

// Frames the whole graph. Tighter than zoomToFit, which leaves a lot of empty space in 3D.
function frame(ms = 0) {
  const nodes = DATA.nodes.filter((n) => Number.isFinite(n.x));
  if (!nodes.length) return;
  const c = nodes.reduce((a, n) => ({ x: a.x + n.x / nodes.length, y: a.y + n.y / nodes.length, z: a.z + n.z / nodes.length }), { x: 0, y: 0, z: 0 });
  const r = Math.max(...nodes.map((n) => Math.hypot(n.x - c.x, n.y - c.y, n.z - c.z)));
  const cam = graph.camera();
  const vFov = (cam.fov * Math.PI) / 180;
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * cam.aspect);
  const dist = (r / Math.sin(Math.min(vFov, hFov) / 2)) * 0.92;
  const dir = cam.position.clone().sub(new THREE.Vector3(c.x, c.y, c.z)).normalize();
  if (!Number.isFinite(dir.x)) dir.set(0, 0, 1);
  graph.cameraPosition({ x: c.x + dir.x * dist, y: c.y + dir.y * dist, z: c.z + dir.z * dist }, c, ms);
}

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return Boolean(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
}

// ---------- details panel ----------
const panel = document.getElementById('panel');
function select(n) {
  selected = n;
  refreshHighlight();
  if (!n) {
    panel.hidden = true;
    return;
  }
  controls.autoRotate = false;
  const dist = n.kind === 'center' || n.kind === 'hub' ? 300 : 190;
  const r = Math.hypot(n.x, n.y, n.z) || 1;
  const k = 1 + dist / r;
  graph.cameraPosition({ x: n.x * k, y: n.y * k, z: n.z * k }, n, 1100);

  const group = groupById.get(n.group);
  const kind = { tool: 'Tool', concept: 'Concept', project: 'Project', hub: 'Area', center: 'Me' }[n.kind];
  const links = [...neighbors.get(n.id)]
    .map((id) => nodeById.get(id))
    .sort((a, b) => (a.kind === 'hub') - (b.kind === 'hub') || a.label.localeCompare(b.label));
  panel.innerHTML = '';
  const h = document.createElement('div');
  h.className = 'p-head';
  const dot = document.createElement('span');
  dot.className = 'p-dot';
  dot.style.background = n.color[themeName];
  const title = document.createElement('h2');
  title.textContent = n.kind === 'center' ? `${n.label} ${n.sublabel}` : n.label;
  const close = document.createElement('button');
  close.className = 'p-close';
  close.setAttribute('aria-label', 'Close');
  close.textContent = '×';
  close.onclick = () => select(null);
  h.append(dot, title, close);
  const meta = document.createElement('p');
  meta.className = 'p-meta';
  // Tools and concepts show their area; the center, hubs and projects have none to show.
  meta.textContent = group && n.kind !== 'hub' ? `${kind} · ${group.label}` : kind;
  panel.append(h, meta);
  if (n.note) {
    const note = document.createElement('p');
    note.className = 'p-note';
    note.textContent = n.note;
    panel.append(note);
  }
  if (n.url) {
    const a = document.createElement('a');
    a.href = n.url;
    a.target = '_blank';
    a.rel = 'noopener';
    a.className = 'p-link';
    a.textContent = `${new URL(n.url).hostname.replace(/^www\./, '')} ↗`;
    panel.append(a);
  }
  if (links.length) {
    const lbl = document.createElement('p');
    lbl.className = 'p-sub';
    lbl.textContent = `Connected (${links.length})`;
    const list = document.createElement('div');
    list.className = 'p-chips';
    for (const m of links) {
      const b = document.createElement('button');
      b.className = 'chip';
      b.style.setProperty('--c', m.color[themeName]);
      b.textContent = m.label;
      b.onclick = () => select(m);
      list.append(b);
    }
    panel.append(lbl, list);
  }
  panel.hidden = false;
}

// ---------- search ----------
const input = document.getElementById('search');
const results = document.getElementById('results');
function showResults() {
  const q = input.value.trim().toLowerCase();
  results.innerHTML = '';
  if (!q) {
    results.hidden = true;
    return;
  }
  const hits = DATA.nodes
    .filter((n) => n.label.toLowerCase().includes(q))
    .sort((a, b) => a.label.toLowerCase().indexOf(q) - b.label.toLowerCase().indexOf(q))
    .slice(0, 7);
  for (const n of hits) {
    const b = document.createElement('button');
    b.className = 'chip';
    b.style.setProperty('--c', n.color[themeName]);
    b.textContent = n.label;
    b.onclick = () => {
      input.value = '';
      results.hidden = true;
      select(n);
    };
    results.append(b);
  }
  results.hidden = hits.length === 0;
}
input.addEventListener('input', showResults);
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') results.querySelector('button')?.click();
  if (e.key === 'Escape') {
    input.value = '';
    showResults();
  }
});

// ---------- legend / filters ----------
const legend = document.getElementById('legend');
function renderLegend() {
  legend.innerHTML = '';
  for (const g of DATA.groups) {
    const b = document.createElement('button');
    b.className = 'chip legend-chip';
    b.style.setProperty('--c', g.color[themeName]);
    b.setAttribute('aria-pressed', String(!hiddenGroups.has(g.id)));
    const count = DATA.nodes.filter((n) => n.group === g.id && n.kind !== 'hub').length;
    b.textContent = `${g.label} ${count}`;
    b.onclick = () => {
      if (hiddenGroups.has(g.id)) hiddenGroups.delete(g.id);
      else hiddenGroups.add(g.id);
      graph.nodeVisibility(graph.nodeVisibility()).linkVisibility(graph.linkVisibility());
      renderLegend();
    };
    legend.append(b);
  }
}

// ---------- theme ----------
const themeBtn = document.getElementById('theme');
function applyTheme() {
  document.documentElement.dataset.theme = themeName;
  if (!graph) return;
  themeBtn.textContent = themeName === 'dark' ? '☀︎' : '☾';
  themeBtn.setAttribute('aria-label', `Switch to ${themeName === 'dark' ? 'light' : 'dark'} theme`);
  graph.backgroundColor(theme().bg).nodeThreeObject(makeSprite);
  refreshHighlight();
  renderLegend();
  if (selected) select(selected);
}
themeBtn.onclick = () => {
  themeName = themeName === 'dark' ? 'light' : 'dark';
  try {
    localStorage.setItem('kg-theme', themeName);
  } catch {}
  applyTheme();
};

const fonts = ['500 15px "Inter"', '600 17px "Inter"', '700 24px "Inter"', '500 13px "JetBrains Mono"'];
Promise.all(fonts.map((f) => document.fonts.load(f)))
  .catch(() => {})
  .finally(start);
