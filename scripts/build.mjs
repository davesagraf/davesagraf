// npm run build: profile/graph.yml -> assets/*.svg + site/index.html
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { loadGraph } from './lib/data.mjs';
import { layoutMap, renderMap, countOverlaps } from './lib/map.mjs';
import { renderTimeline } from './lib/timeline.mjs';
import { THEMES } from './lib/theme.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = (...p) => join(root, ...p);

const graph = loadGraph(out('profile', 'graph.yml'));
for (const w of graph.warnings) console.warn(`warning: ${w}`);

mkdirSync(out('assets'), { recursive: true });

const layout = layoutMap(graph);
const overlaps = countOverlaps(layout);
if (overlaps) console.warn(`warning: ${overlaps} overlapping labels on the map; try fewer core nodes`);

for (const theme of Object.values(THEMES)) {
  writeFileSync(out('assets', `knowledge-map-${theme.name}.svg`), renderMap(layout, graph, theme));
  writeFileSync(out('assets', `timeline-${theme.name}.svg`), renderTimeline(graph, theme));
}

if (!process.argv.includes('--no-site')) {
  const { buildSite } = await import('./lib/site.mjs');
  mkdirSync(out('site'), { recursive: true });
  writeFileSync(out('site', 'index.html'), await buildSite(graph, root));
}

console.log(
  `map: ${layout.nodes.length} nodes on the README image, ${graph.nodes.length} in the 3D graph, ${graph.links.length} links`,
);
