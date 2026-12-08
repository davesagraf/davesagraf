// Career timeline for the README: stages on one line, the skills picked up at each stage,
// and a second "thread" (security) running underneath.
import { measure, textPath, wrap } from './text.mjs';
import { esc, iconColor } from './theme.mjs';

const W = 1280;
const M = 28;
const SIDE = 56;
const LINE_Y = 104;
const PILL = { h: 30, size: 13.5, padX: 11, icon: 15, gap: 7 };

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

function pillWidth(n) {
  const marker = n.icon ? PILL.icon : n.kind === 'project' ? 12 : 9;
  return PILL.padX * 2 + marker + PILL.gap + measure(n.label, PILL.size, 'medium');
}

function pill(n, cx, cy, theme, colorOverride) {
  const w = pillWidth(n);
  const x0 = cx - w / 2;
  const color = (colorOverride ?? n.color)[theme.name];
  const dash = n.kind === 'concept' ? ' stroke-dasharray="4 3"' : '';
  const out = [
    `<rect x="${f1(x0)}" y="${f1(cy - PILL.h / 2)}" width="${f1(w)}" height="${PILL.h}" rx="${PILL.h / 2}" fill="${theme.pill}" stroke="${color}" stroke-opacity="${n.kind === 'project' ? 1 : 0.6}" stroke-width="1.3"${dash}/>`,
  ];
  let tx = x0 + PILL.padX;
  if (n.icon) {
    const s = PILL.icon / 24;
    out.push(`<path transform="translate(${f1(tx)} ${f1(cy - PILL.icon / 2)}) scale(${f1(s * 1000) / 1000})" fill="${iconColor(n.icon.hex, theme)}" d="${n.icon.path}"/>`);
    tx += PILL.icon + PILL.gap;
  } else if (n.kind === 'project') {
    out.push(`<path fill="${color}" d="${star(tx + 6, cy, 6.5)}"/>`);
    tx += 12 + PILL.gap;
  } else if (n.kind === 'concept') {
    out.push(`<circle cx="${f1(tx + 4.5)}" cy="${f1(cy)}" r="3.4" fill="none" stroke="${color}" stroke-width="1.5"/>`);
    tx += 9 + PILL.gap;
  } else {
    out.push(`<circle cx="${f1(tx + 4.5)}" cy="${f1(cy)}" r="4" fill="${color}"/>`);
    tx += 9 + PILL.gap;
  }
  out.push(`<path fill="${theme.text}" d="${textPath(n.label, { x: tx, y: cy + 4.8, size: PILL.size, weight: 'medium' }).d}"/>`);
  return { svg: out.join(''), w };
}

export function renderTimeline(graph, theme) {
  const stages = graph.timeline;
  const colW = (W - SIDE * 2) / stages.length;
  const cxOf = (i) => SIDE + colW * (i + 0.5);
  const parts = [];
  let bottom = 0;

  // line segments between stages, each in the color of the stage it leads to
  parts.push(
    `<line x1="${SIDE - 10}" y1="${LINE_Y}" x2="${f1(cxOf(0))}" y2="${LINE_Y}" stroke="${theme.border}" stroke-width="3" stroke-linecap="round"/>`,
  );
  stages.forEach((s, i) => {
    if (i === 0) return;
    parts.push(
      `<line x1="${f1(cxOf(i - 1))}" y1="${LINE_Y}" x2="${f1(cxOf(i))}" y2="${LINE_Y}" stroke="${s.color[theme.name]}" stroke-opacity="0.65" stroke-width="3" stroke-linecap="round"/>`,
    );
  });
  const endX = W - SIDE + 6;
  const last = stages[stages.length - 1].color[theme.name];
  parts.push(`<line x1="${f1(cxOf(stages.length - 1))}" y1="${LINE_Y}" x2="${endX}" y2="${LINE_Y}" stroke="${last}" stroke-opacity="0.65" stroke-width="3" stroke-dasharray="2 6" stroke-linecap="round"/>`);
  parts.push(`<path fill="${last}" d="M${endX + 2} ${LINE_Y - 6}L${endX + 12} ${LINE_Y}L${endX + 2} ${LINE_Y + 6}Z"/>`);

  const titleLines = stages.map((s) => wrap(s.title, 17, 'semibold', colW - 18));
  const itemsTop = LINE_Y + 46 + (Math.max(...titleLines.map((l) => l.length)) - 1) * 22 + 18;

  stages.forEach((s, i) => {
    const cx = cxOf(i);
    const color = s.color[theme.name];
    const isNow = i === stages.length - 1;
    parts.push(`<path fill="${color}" d="${textPath(s.when, { x: cx, y: LINE_Y - 24, size: 15, weight: 'mono', anchor: 'middle' }).d}"/>`);
    parts.push(`<circle cx="${f1(cx)}" cy="${LINE_Y}" r="${isNow ? 16 : 13}" fill="${color}" fill-opacity="0.18" stroke="${color}" stroke-opacity="0.5" stroke-width="1.2"/>`);
    parts.push(`<circle cx="${f1(cx)}" cy="${LINE_Y}" r="${isNow ? 7.5 : 6.5}" fill="${color}"/>`);

    let y = LINE_Y + 46;
    for (const line of titleLines[i]) {
      parts.push(`<path fill="${theme.text}" d="${textPath(line, { x: cx, y, size: 17, weight: 'semibold', anchor: 'middle' }).d}"/>`);
      y += 22;
    }
    y = itemsTop;
    for (const item of s.items) {
      y += PILL.h / 2;
      parts.push(pill(item, cx, y, theme).svg);
      y += PILL.h / 2 + 9;
    }
    bottom = Math.max(bottom, y);
  });

  // second thread
  let H = bottom + 40;
  if (graph.thread) {
    const ty = bottom + 44;
    const color = graph.groups.find((g) => g.label === graph.thread.label)?.color ?? graph.projectsColor;
    const c = color[theme.name];
    const threadX = cxOf(Math.min(2, stages.length - 1)) - colW * 0.45;
    const label = textPath(graph.thread.label.toLowerCase(), { x: threadX - 16, y: ty + 5, size: 14, weight: 'mono', anchor: 'end' });
    parts.push(`<path fill="${c}" d="${label.d}"/>`);
    parts.push(`<line x1="${f1(threadX)}" y1="${ty}" x2="${endX}" y2="${ty}" stroke="${c}" stroke-opacity="0.55" stroke-width="2.2" stroke-linecap="round"/>`);
    parts.push(`<path fill="${c}" d="M${endX + 2} ${ty - 5}L${endX + 11} ${ty}L${endX + 2} ${ty + 5}Z"/>`);
    const n = graph.thread.items.length;
    const span = endX - 20 - threadX;
    graph.thread.items.forEach((item, i) => {
      const cx = threadX + (span * (i + 0.5)) / n;
      parts.push(pill(item, cx, ty, theme, color).svg);
    });
    H = ty + 44;
  }

  const title = textPath(`~/${graph.person.handle}/path`, { x: M + 8, y: M + 14, size: 14, weight: 'mono' });
  const desc = `Career timeline: ${stages.map((s) => `${s.when} ${s.title}`).join(', ')}.`;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${f1(H)}" width="${W}" height="${f1(H)}" role="img" aria-labelledby="t d">`,
    `<title id="t">${esc(graph.person.name)}'s path</title><desc id="d">${esc(desc)}</desc>`,
    `<rect x="1" y="1" width="${W - 2}" height="${f1(H - 2)}" rx="14" fill="${theme.panel}" stroke="${theme.border}" stroke-width="1.5"/>`,
    `<path fill="${theme.muted}" d="${title.d}"/>`,
    ...parts,
    `</svg>`,
  ].join('\n');
}
