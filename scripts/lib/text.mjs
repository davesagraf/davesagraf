// Turns text into SVG path outlines so the images look the same everywhere:
// GitHub shows README SVGs through <img>, which can't load web fonts.
import { openSync } from 'fontkit';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const fontFile = (pkg, file) => require.resolve(`${pkg}/files/${file}`);

const FONTS = {
  regular: fontFile('@fontsource/inter', 'inter-latin-400-normal.woff2'),
  medium: fontFile('@fontsource/inter', 'inter-latin-500-normal.woff2'),
  semibold: fontFile('@fontsource/inter', 'inter-latin-600-normal.woff2'),
  bold: fontFile('@fontsource/inter', 'inter-latin-700-normal.woff2'),
  mono: fontFile('@fontsource/jetbrains-mono', 'jetbrains-mono-latin-500-normal.woff2'),
};

const cache = new Map();
const font = (weight) => {
  if (!cache.has(weight)) cache.set(weight, openSync(FONTS[weight]));
  return cache.get(weight);
};

const round = (d) => d.replace(/-?\d+\.\d+/g, (n) => String(Math.round(parseFloat(n) * 10) / 10));

/** Width in px of `text` at `size` px. */
export function measure(text, size, weight = 'medium') {
  const f = font(weight);
  return (f.layout(text).advanceWidth / f.unitsPerEm) * size;
}

/**
 * Path data for `text` with its baseline at (x, y).
 * anchor: 'start' | 'middle' | 'end'
 */
export function textPath(text, { x, y, size, weight = 'medium', anchor = 'start' }) {
  const f = font(weight);
  const run = f.layout(text);
  const scale = size / f.unitsPerEm;
  const width = run.advanceWidth * scale;
  let penX = anchor === 'middle' ? x - width / 2 : anchor === 'end' ? x - width : x;
  let d = '';
  if (run.glyphs.some((g) => g.id === 0)) console.warn(`warning: font has no glyph for some character in "${text}"`);
  run.glyphs.forEach((glyph, i) => {
    const pos = run.positions[i];
    const gx = penX + pos.xOffset * scale;
    const gy = y - pos.yOffset * scale;
    const p = glyph.path.scale(scale, -scale).translate(gx, gy);
    d += p.toSVG();
    penX += pos.xAdvance * scale;
  });
  return { d: round(d), width };
}

/** Splits text into lines no wider than maxWidth. */
export function wrap(text, size, weight, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (line && measure(next, size, weight) > maxWidth) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}
