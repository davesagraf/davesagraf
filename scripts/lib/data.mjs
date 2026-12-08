// Loads profile/graph.yml and turns it into a flat graph: nodes, links, timeline.
import { readFileSync } from 'node:fs';
import { load } from 'js-yaml';
import * as simpleIcons from 'simple-icons';

const iconsBySlug = new Map(
  Object.values(simpleIcons)
    .filter((icon) => icon && typeof icon === 'object' && icon.slug)
    .map((icon) => [icon.slug, icon]),
);

export const CENTER_ID = '__me__';
const PROJECTS_COLOR = { dark: '#F0B72F', light: '#9A6700' };

function resolveIcon(slug, ownerId, warnings) {
  if (!slug) return null;
  const icon = iconsBySlug.get(slug);
  if (!icon) {
    warnings.push(`"${ownerId}": no Simple Icons slug "${slug}", showing a plain label instead`);
    return null;
  }
  return { slug, path: icon.path, hex: `#${icon.hex}` };
}

export function loadGraph(file) {
  const raw = load(readFileSync(file, 'utf8'));
  const warnings = [];
  const nodes = [];
  const links = [];
  const byId = new Map();

  const add = (node) => {
    if (byId.has(node.id)) throw new Error(`Duplicate node id "${node.id}"`);
    byId.set(node.id, node);
    nodes.push(node);
  };

  add({
    id: CENTER_ID,
    label: raw.person.name,
    sublabel: `@${raw.person.handle}`,
    kind: 'center',
    group: null,
    core: true,
    color: { dark: '#E6EDF3', light: '#1F2328' },
    note: raw.person.title,
  });

  const groups = raw.groups.map((g) => ({ id: g.id, label: g.label, color: g.color }));
  for (const g of raw.groups) {
    const hubId = `hub:${g.id}`;
    add({
      id: hubId,
      label: g.label,
      kind: 'hub',
      group: g.id,
      core: true,
      color: g.color,
      icon: resolveIcon(g.icon, hubId, warnings),
    });
    links.push({ source: CENTER_ID, target: hubId, type: 'spine' });
    for (const n of g.nodes) {
      add({
        id: n.id,
        label: n.label,
        kind: n.kind ?? 'tool',
        group: g.id,
        core: Boolean(n.core),
        color: g.color,
        icon: resolveIcon(n.icon, n.id, warnings),
        url: n.url ?? null,
        note: n.note ?? null,
        related: n.related ?? [],
      });
      links.push({ source: hubId, target: n.id, type: 'member' });
    }
  }

  for (const p of raw.projects ?? []) {
    add({
      id: p.id,
      label: p.label,
      kind: 'project',
      group: 'projects',
      core: Boolean(p.core),
      color: PROJECTS_COLOR,
      icon: resolveIcon(p.icon, p.id, warnings),
      url: p.url ?? null,
      note: p.note ?? null,
      related: p.related ?? [],
    });
    links.push({ source: CENTER_ID, target: p.id, type: 'project' });
  }

  // Map the special id "quality" etc. (group ids) in `related` to their hubs.
  const refId = (id) => (byId.has(id) ? id : byId.has(`hub:${id}`) ? `hub:${id}` : null);
  const seen = new Set(links.map((l) => [l.source, l.target].sort().join('|')));
  const addRelated = (a, b, type) => {
    const ra = refId(a);
    const rb = refId(b);
    if (!ra || !rb) {
      warnings.push(`link ${a} -> ${b}: unknown id "${!ra ? a : b}", skipped`);
      return;
    }
    const key = [ra, rb].sort().join('|');
    if (ra === rb || seen.has(key)) return;
    seen.add(key);
    links.push({ source: ra, target: rb, type });
  };
  for (const n of nodes) for (const r of n.related ?? []) addRelated(n.id, r, n.kind === 'project' ? 'uses' : 'related');
  for (const [a, b] of raw.links ?? []) addRelated(a, b, 'related');

  const timeline = (raw.timeline ?? []).map((t) => ({
    when: String(t.when),
    title: t.title,
    color: groups.find((g) => g.id === t.group)?.color ?? PROJECTS_COLOR,
    items: t.items.map((id) => {
      const n = byId.get(id);
      if (!n) throw new Error(`timeline item "${id}" is not a node id`);
      return n;
    }),
  }));
  const thread = raw.timeline_thread
    ? {
        label: raw.timeline_thread.label,
        items: raw.timeline_thread.items.map((id) => {
          const n = byId.get(id);
          if (!n) throw new Error(`timeline_thread item "${id}" is not a node id`);
          return n;
        }),
      }
    : null;

  return { person: raw.person, groups, nodes, links, byId, timeline, thread, warnings, projectsColor: PROJECTS_COLOR };
}
