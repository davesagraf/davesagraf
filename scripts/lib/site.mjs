// Builds site/index.html: one self-contained page (bundled JS, inlined fonts and data).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import { esc } from './theme.mjs';

const require = createRequire(import.meta.url);

const FONT_FACES = [
  ['Inter', 500, '@fontsource/inter/files/inter-latin-500-normal.woff2'],
  ['Inter', 600, '@fontsource/inter/files/inter-latin-600-normal.woff2'],
  ['Inter', 700, '@fontsource/inter/files/inter-latin-700-normal.woff2'],
  ['JetBrains Mono', 500, '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-500-normal.woff2'],
];

function fontCss() {
  return FONT_FACES.map(([family, weight, file]) => {
    const b64 = readFileSync(require.resolve(file)).toString('base64');
    return `@font-face{font-family:"${family}";font-weight:${weight};font-style:normal;font-display:block;src:url(data:font/woff2;base64,${b64}) format("woff2")}`;
  }).join('\n');
}

const safeJson = (value) => JSON.stringify(value).replace(/</g, '\\u003c');

export async function buildSite(graph, root) {
  const bundle = await build({
    entryPoints: [join(root, 'scripts', 'site', 'app.js')],
    bundle: true,
    minify: true,
    format: 'iife',
    target: 'es2020',
    write: false,
    legalComments: 'none',
  });
  const app = bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');

  const data = {
    person: graph.person,
    groups: graph.groups,
    nodes: graph.nodes.map((n) => ({
      id: n.id,
      label: n.label,
      sublabel: n.sublabel ?? null,
      kind: n.kind,
      group: n.group,
      color: n.color,
      icon: n.icon ? { path: n.icon.path, hex: n.icon.hex } : null,
      url: n.url ?? null,
      note: n.note ?? null,
    })),
    links: graph.links.map((l) => ({ source: l.source, target: l.target, type: l.type })),
  };

  const description = `${graph.person.name}'s skills, tools and projects as an interactive 3D graph.`;
  const fill = {
    __TITLE__: esc(`${graph.person.name} · knowledge graph`),
    __DESCRIPTION__: esc(description),
    __NAME__: esc(graph.person.name),
    __HANDLE__: esc(graph.person.handle),
    __FONTS__: fontCss(),
    __DATA__: safeJson(data),
    __APP__: app,
  };
  const template = readFileSync(join(root, 'scripts', 'site', 'template.html'), 'utf8');
  // A replacer function, so "$" sequences in the bundle are left alone.
  return template.replace(/__[A-Z]+__/g, (key) => (key in fill ? fill[key] : key));
}
