// Static knowledge map for the README: layout with d3-force, then hand-written SVG.
import { forceSimulation, forceLink, forceManyBody, forceX, forceY } from 'd3-force';
import { CENTER_ID } from './data.mjs';
import { measure, textPath } from './text.mjs';
import { esc, iconColor } from './theme.mjs';

export const W = 1280;
export const H = 900;
const MARGIN = 28;

const STYLE = {
  center: { h: 66, size: 24, weight: 'bold', padX: 26 },
  hub: { h: 44, size: 17, weight: 'semibold', padX: 18, icon: 20 },
  node: { h: 34, size: 15, weight: 'medium', padX: 13, icon: 17, gap: 8 },
};

function sizeNode(n) {
  if (n.kind === 'center') {
    const s = STYLE.center;
    const w = Math.max(measure(n.label, s.size, s.weight), measure(n.sublabel, 13, 'mono')) + s.padX * 2;
    return { w, h: s.h };
  }
  if (n.kind === 'hub') {
    const s = STYLE.hub;
    const iconW = n.icon ? s.icon + 9 : 0;
    return { w: measure(n.label, s.size, s.weight) + iconW + s.padX * 2, h: s.h };
  }
  const s = STYLE.node;
  const markerW = n.icon ? s.icon : n.kind === 'project' ? 14 : 9;
  return { w: s.padX * 2 + markerW + s.gap + measure(n.label, s.size, s.weight), h: s.h };
}

/** Rectangle collision: pushes overlapping pills apart along the axis that needs the smallest move. */
function rectCollide(pad, strength = 0.8) {
  let nodes = [];
  function force() {
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const ox = (a.w + b.w) / 2 + pad - Math.abs(dx);
        const oy = (a.h + b.h) / 2 + pad - Math.abs(dy);
        if (ox <= 0 || oy <= 0) continue;
        const aFixed = a.fx != null;
        const bFixed = b.fx != null;
        if (aFixed && bFixed) continue;
        const share = aFixed ? 0 : bFixed ? 1 : 0.5;
        // Pills are wide, so moving vertically is usually cheaper; weight it a little.
        if (ox < oy * 1.6) {
          const m = ox * strength * Math.sign(dx || (i % 2 ? 1 : -1));
          a.x -= m * share;
          b.x += m * (1 - share);
        } else {
          const m = oy * strength * Math.sign(dy || (j % 2 ? 1 : -1));
          a.y -= m * share;
          b.y += m * (1 - share);
        }
      }
    }
  }
  force.initialize = (ns) => {
    nodes = ns;
  };
  return force;
}

function bounds() {
  let nodes = [];
  function force() {
    for (const n of nodes) {
      if (n.fx != null) continue;
      n.x = Math.max(MARGIN + n.w / 2, Math.min(W - MARGIN - n.w / 2, n.x));
      n.y = Math.max(MARGIN + 34 + n.h / 2, Math.min(H - MARGIN - 34 - n.h / 2, n.y));
    }
  }
  force.initialize = (ns) => {
    nodes = ns;
  };
  return force;
}

export function layoutMap(graph) {
  const nodes = graph.nodes.filter((n) => n.core).map((n) => ({ ...n, ...sizeNode(n) }));
  const ids = new Set(nodes.map((n) => n.id));
  const links = graph.links
    .filter((l) => ids.has(l.source) && ids.has(l.target))
    .map((l) => ({ ...l }));

  const cx = W / 2;
  const cy = H / 2;
  const hubs = nodes.filter((n) => n.kind === 'hub');
  const anchor = new Map();
  hubs.forEach((h, i) => {
    const a = -Math.PI / 2 + (i / hubs.length) * Math.PI * 2;
    anchor.set(h.id, { x: cx + Math.cos(a) * 400, y: cy + Math.sin(a) * 255 });
  });

  // Start every node near its hub, spread on a golden-angle spiral, so the result is stable.
  const golden = Math.PI * (3 - Math.sqrt(5));
  let k = 0;
  for (const n of nodes) {
    if (n.kind === 'center') Object.assign(n, { x: cx, y: cy, fx: cx, fy: cy });
    else if (n.kind === 'hub') Object.assign(n, anchor.get(n.id));
    else {
      const base = n.kind === 'project' ? { x: cx, y: cy } : anchor.get(`hub:${n.group}`);
      const r = 60 + (k % 7) * 14;
      n.x = base.x + Math.cos(k * golden) * r;
      n.y = base.y + Math.sin(k * golden) * r * 0.7;
      k++;
    }
  }

  const sim = forceSimulation(nodes)
    .force(
      'link',
      forceLink(links)
        .id((d) => d.id)
        .distance((l) => ({ spine: 270, member: 105, project: 150 })[l.type] ?? 260)
        .strength((l) => ({ spine: 0.25, member: 0.55, project: 0.35 })[l.type] ?? 0.015),
    )
    .force('charge', forceManyBody().strength((d) => (d.kind === 'hub' ? -500 : -140)))
    .force('ax', forceX((d) => anchor.get(d.id)?.x ?? cx).strength((d) => (d.kind === 'hub' ? 0.35 : 0)))
    .force('ay', forceY((d) => anchor.get(d.id)?.y ?? cy).strength((d) => (d.kind === 'hub' ? 0.35 : 0)))
    .force('gx', forceX(cx).strength(0.012))
    .force('gy', forceY(cy).strength(0.02))
    .force('collide', rectCollide(10))
    .force('bounds', bounds())
    .stop();

  for (let i = 0; i < 900; i++) sim.tick();

  // Final clean-up: only collisions and bounds, until nothing overlaps.
  const collide = rectCollide(8, 1);
  const clamp = bounds();
  collide.initialize(nodes);
  clamp.initialize(nodes);
  for (let i = 0; i < 400; i++) {
    collide();
    clamp();
  }

  const byId = new Map(nodes.map((n) => [n.id, n]));
  const resolved = links.map((l) => ({
    ...l,
    source: byId.get(typeof l.source === 'object' ? l.source.id : l.source),
    target: byId.get(typeof l.target === 'object' ? l.target.id : l.target),
  }));
  return { nodes, links: resolved, total: graph.nodes.length };
}

export function countOverlaps(layout, pad = 0) {
  let c = 0;
  const ns = layout.nodes;
  for (let i = 0; i < ns.length; i++)
    for (let j = i + 1; j < ns.length; j++) {
      const a = ns[i];
      const b = ns[j];
      if (Math.abs(a.x - b.x) < (a.w + b.w) / 2 + pad && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + pad) c++;
    }
  return c;
}

// ---------- rendering ----------

const f1 = (n) => Math.round(n * 10) / 10;

function star(cx, cy, r) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    pts.push(`${f1(cx + Math.cos(a) * rr)},${f1(cy + Math.sin(a) * rr)}`);
  }
  return `M${pts.join('L')}Z`;
}

function icon(iconData, x, y, size, theme) {
  const s = size / 24;
  return `<path transform="translate(${f1(x)} ${f1(y)}) scale(${f1(s * 1000) / 1000})" fill="${iconColor(iconData.hex, theme)}" d="${iconData.path}"/>`;
}

function renderNode(n, theme) {
  const x0 = n.x - n.w / 2;
  const y0 = n.y - n.h / 2;
  const color = n.color[theme.name];
  const out = [];
  const rect = (attrs) =>
    `<rect x="${f1(x0)}" y="${f1(y0)}" width="${f1(n.w)}" height="${f1(n.h)}" rx="${f1(n.h / 2)}" ${attrs}/>`;

  if (n.kind === 'center') {
    const s = STYLE.center;
    out.push(rect(`fill="${theme.pill}" stroke="${theme.text}" stroke-width="2"`));
    out.push(`<path fill="${theme.text}" d="${textPath(n.label, { x: n.x, y: n.y + 3, size: s.size, weight: s.weight, anchor: 'middle' }).d}"/>`);
    out.push(`<path fill="${theme.muted}" d="${textPath(n.sublabel, { x: n.x, y: n.y + 21, size: 13, weight: 'mono', anchor: 'middle' }).d}"/>`);
    return out.join('');
  }

  if (n.kind === 'hub') {
    const s = STYLE.hub;
    out.push(rect(`fill="${theme.pill}"`));
    out.push(rect(`fill="${color}" fill-opacity="${theme.tint * 1.4}" stroke="${color}" stroke-width="1.8"`));
    let tx = x0 + s.padX;
    if (n.icon) {
      out.push(icon(n.icon, tx, n.y - s.icon / 2, s.icon, theme));
      tx += s.icon + 9;
    }
    out.push(`<path fill="${theme.text}" d="${textPath(n.label, { x: tx, y: n.y + 6, size: s.size, weight: s.weight }).d}"/>`);
    return out.join('');
  }

  const s = STYLE.node;
  if (n.kind === 'project') {
    out.push(rect(`fill="${theme.pill}"`));
    out.push(rect(`fill="${color}" fill-opacity="${theme.tint}" stroke="${color}" stroke-width="1.6"`));
  } else if (n.kind === 'concept') {
    out.push(rect(`fill="${theme.pill}" stroke="${color}" stroke-opacity="0.75" stroke-width="1.3" stroke-dasharray="4 3"`));
  } else {
    out.push(rect(`fill="${theme.pill}" stroke="${color}" stroke-opacity="0.6" stroke-width="1.3"`));
  }

  let tx = x0 + s.padX;
  if (n.icon) {
    out.push(icon(n.icon, tx, n.y - s.icon / 2, s.icon, theme));
    tx += s.icon + s.gap;
  } else if (n.kind === 'project') {
    out.push(`<path fill="${color}" d="${star(tx + 7, n.y, 7.5)}"/>`);
    tx += 14 + s.gap;
  } else if (n.kind === 'concept') {
    out.push(`<circle cx="${f1(tx + 4.5)}" cy="${f1(n.y)}" r="3.6" fill="none" stroke="${color}" stroke-width="1.6"/>`);
    tx += 9 + s.gap;
  } else {
    out.push(`<circle cx="${f1(tx + 4.5)}" cy="${f1(n.y)}" r="4.3" fill="${color}"/>`);
    tx += 9 + s.gap;
  }
  out.push(`<path fill="${theme.text}" d="${textPath(n.label, { x: tx, y: n.y + 5.3, size: s.size, weight: s.weight }).d}"/>`);
  return out.join('');
}

function renderLink(l, theme) {
  const { source: a, target: b } = l;
  if (l.type === 'spine')
    return `<line x1="${f1(a.x)}" y1="${f1(a.y)}" x2="${f1(b.x)}" y2="${f1(b.y)}" stroke="${b.color[theme.name]}" stroke-opacity="0.55" stroke-width="2.2"/>`;
  if (l.type === 'member')
    return `<line x1="${f1(a.x)}" y1="${f1(a.y)}" x2="${f1(b.x)}" y2="${f1(b.y)}" stroke="${b.color[theme.name]}" stroke-opacity="0.42" stroke-width="1.3"/>`;
  if (l.type === 'project')
    return `<line x1="${f1(a.x)}" y1="${f1(a.y)}" x2="${f1(b.x)}" y2="${f1(b.y)}" stroke="${b.color[theme.name]}" stroke-opacity="0.6" stroke-width="1.6" stroke-dasharray="6 4"/>`;
  // related / uses: a gentle curve so cross-links read as secondary
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const bend = Math.min(60, len * 0.18);
  const qx = mx - (dy / len) * bend;
  const qy = my + (dx / len) * bend;
  const color = l.type === 'uses' ? a.color[theme.name] : theme.muted;
  return `<path d="M${f1(a.x)} ${f1(a.y)}Q${f1(qx)} ${f1(qy)} ${f1(b.x)} ${f1(b.y)}" fill="none" stroke="${color}" stroke-opacity="${l.type === 'uses' ? 0.38 : 0.3}" stroke-width="1.1" stroke-dasharray="3 4"/>`;
}

function legend(theme, projectsColor) {
  const items = [];
  let x = W - MARGIN - 8;
  const y = MARGIN + 14;
  const entries = [
    ['project', (cx) => `<path fill="${projectsColor[theme.name]}" d="${star(cx, y - 4.5, 6.5)}"/>`],
    ['concept', (cx) => `<circle cx="${cx}" cy="${y - 4.5}" r="4" fill="none" stroke="${theme.muted}" stroke-width="1.6"/>`],
    ['tool', (cx) => `<circle cx="${cx}" cy="${y - 4.5}" r="4.3" fill="${theme.muted}"/>`],
  ];
  for (const [label, mark] of entries) {
    const t = textPath(label, { x, y, size: 13, weight: 'mono', anchor: 'end' });
    items.push(`<path fill="${theme.muted}" d="${t.d}"/>`);
    items.push(mark(f1(x - t.width - 11)));
    x -= t.width + 34;
  }
  return items.join('');
}

export function renderMap(layout, graph, theme) {
  const site = graph.person.site.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const title = textPath(`~/${graph.person.handle}/knowledge-map`, { x: MARGIN + 8, y: MARGIN + 14, size: 14, weight: 'mono' });
  const footer = textPath(`$ open ${site}   # all ${layout.total} nodes in 3D`, {
    x: W - MARGIN - 8,
    y: H - MARGIN - 6,
    size: 14,
    weight: 'mono',
    anchor: 'end',
  });
  const desc = `Knowledge map of ${graph.person.name}'s skills: ${graph.groups.map((g) => g.label).join(', ')}.`;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="t d">`,
    `<title id="t">${esc(graph.person.name)}'s knowledge map</title><desc id="d">${esc(desc)}</desc>`,
    `<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="14" fill="${theme.panel}" stroke="${theme.border}" stroke-width="1.5"/>`,
    `<path fill="${theme.muted}" d="${title.d}"/>`,
    legend(theme, graph.projectsColor),
    `<g>${layout.links.map((l) => renderLink(l, theme)).join('')}</g>`,
    `<g>${layout.nodes.map((n) => renderNode(n, theme)).join('')}</g>`,
    `<path fill="${theme.muted}" d="${footer.d}"/>`,
    `</svg>`,
  ].join('\n');
}
