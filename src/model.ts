import { z } from 'zod';
import { colors, families, palettes, presets, roleNames, themeErrors, type Color, type Role } from './themes';
import { newsletterImageSchema } from './images';

export const MAX_JSON_BYTES = 2 * 1024 * 1024;
export function safeUrl(value: string): boolean {
  if (!value) return true;
  if (/[\u0000-\u0020\u007f]/.test(value) || /%0[ad]/i.test(value)) return false;
  try {
    const url = new URL(value);
    return ['http:', 'https:', 'mailto:'].includes(url.protocol)
      && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function safeVideoUrl(value: string): boolean {
  return /^https?:\/\//i.test(value) && safeUrl(value);
}

const short = z.string().max(500);
export function formattingError(value: string): string | undefined {
  for (const match of value.matchAll(/\[[^\]\n]*\]\(([^)\n]*)\)/g)) {
    if (!match[1] || !safeUrl(match[1])) return 'Formatting links need a valid http://, https://, or mailto: URL.';
  }
  return undefined;
}
const plainContent = z.string().max(20_000);
const content = plainContent.refine(value => !formattingError(value), 'Formatting links need a valid http://, https://, or mailto: URL.');
const id = z.string().min(1).max(100).regex(/^[a-zA-Z0-9_-]+$/);
const url = z.string().max(2048).refine(safeUrl, 'Use an http://, https://, or mailto: link without spaces or control characters.');
const dimension = z.number().int().min(1);
const color = z.enum(Object.keys(colors) as [Color, ...Color[]]);
const roles = z.strictObject(Object.fromEntries(roleNames.map(role => [role, color])) as Record<Role, typeof color>);
const themeSchema = z.strictObject({
  family: z.enum(families as ['Human', 'Vibrant', 'Dimensional']),
  roles,
}).superRefine((theme, ctx) => {
  for (const role of roleNames) {
    if (!palettes[theme.family].includes(theme.roles[role])) {
      ctx.addIssue({ code: 'custom', path: ['roles', role], message: 'Color must belong to the selected palette.' });
    }
  }
  for (const message of themeErrors(theme)) ctx.addIssue({ code: 'custom', message });
});
const base = { id, title: short };
const grid = { columns: dimension.max(4), rows: dimension.max(8) };
const metricSchema = z.strictObject({ id, value: short, label: short, detail: content });
const eventSchema = z.strictObject({
  id, title: short, when: short, where: short, description: content, linkLabel: short, url,
}).refine(item => !item.url || !!item.linkLabel.trim(), { message: 'Give the event link a label.', path: ['linkLabel'] });
const paragraphSchema = z.strictObject({ ...base, type: z.literal('paragraph'), content });
const metricsSchema = z.strictObject({ ...base, ...grid, type: z.literal('metrics'), items: z.array(metricSchema).max(32) });
const eventsSchema = z.strictObject({ ...base, ...grid, type: z.literal('events'), items: z.array(eventSchema).max(32) });
const tableSchema = z.strictObject({
  ...base, ...grid, type: z.literal('table'), showHeader: z.boolean(),
  headings: z.array(short).max(4), cells: z.array(z.array(content).max(4)).max(8),
});
const videoSchema = z.strictObject({
  ...base, type: z.literal('video'), content,
  position: z.enum(['left', 'right', 'above']),
  url: z.string().max(2048).refine(value => !value || safeVideoUrl(value), 'Use a full http:// or https:// video URL.'),
  linkLabel: short,
  thumbnail: newsletterImageSchema.optional(),
}).refine(section => !section.url || !!section.linkLabel.trim(), { message: 'Give the video link a label.', path: ['linkLabel'] });
const sectionSchema = z.discriminatedUnion('type', [paragraphSchema, metricsSchema, eventsSchema, tableSchema, videoSchema]);
export const newsletterSchema = z.strictObject({
  version: z.literal(1),
  subject: short.refine(value => !/[\r\n\u0000]/.test(value), 'Subject cannot contain line breaks or null characters.'),
  preheader: short,
  theme: themeSchema,
  header: z.strictObject({ eyebrow: short, title: short, subtitle: plainContent, image: newsletterImageSchema.optional() }),
  sections: z.array(sectionSchema).max(40),
  footer: z.strictObject({ organization: short, text: content, linkLabel: short, url, image: newsletterImageSchema.optional() })
    .refine(item => !item.url || !!item.linkLabel.trim(), { message: 'Give the footer link a label.', path: ['linkLabel'] }),
}).superRefine((doc, ctx) => {
  if (new TextEncoder().encode(JSON.stringify(doc, null, 2)).length > MAX_JSON_BYTES) {
    ctx.addIssue({ code: 'custom', message: 'This draft is too large for portable JSON. Shorten text or remove sections (2 MB maximum).' });
  }
  const ids = new Set<string>();
  doc.sections.forEach((section, index) => {
    if (ids.has(section.id)) ctx.addIssue({ code: 'custom', path: ['sections', index, 'id'], message: 'Duplicate section ID.' });
    ids.add(section.id);
    if (section.type === 'metrics' || section.type === 'events') {
      if (section.items.length !== section.rows * section.columns) {
        ctx.addIssue({ code: 'custom', path: ['sections', index, 'items'], message: 'Item count must equal rows times columns.' });
      }
      if (new Set(section.items.map(item => item.id)).size !== section.items.length) {
        ctx.addIssue({ code: 'custom', path: ['sections', index, 'items'], message: 'Item IDs must be unique within the section.' });
      }
    }
    if (section.type === 'table' && (
      section.headings.length !== section.columns || section.cells.length !== section.rows
      || section.cells.some(row => row.length !== section.columns)
    )) {
      ctx.addIssue({ code: 'custom', path: ['sections', index, 'cells'], message: 'Table cells and headings must match its dimensions.' });
    }
  });
});

export type Newsletter = z.infer<typeof newsletterSchema>;
export type Section = Newsletter['sections'][number];
export type Metric = z.infer<typeof metricSchema>;
export type EventCard = z.infer<typeof eventSchema>;
export type GridSection = Extract<Section, { rows: number }>;

export function newId(): string {
  return crypto.randomUUID();
}
export const emptyMetric = (): Metric => ({ id: newId(), value: '', label: '', detail: '' });
export const emptyEvent = (): EventCard => ({
  id: newId(), title: '', when: '', where: '', description: '', linkLabel: '', url: '',
});
export function createSection(type: Section['type']): Section {
  const common = { id: newId(), title: '' };
  switch (type) {
    case 'paragraph': return { ...common, type, content: '' };
    case 'video': return { ...common, type, content: '', position: 'left', url: '', linkLabel: 'Watch video' };
    case 'metrics': return { ...common, type, rows: 1, columns: 3, items: Array.from({ length: 3 }, emptyMetric) };
    case 'events': return { ...common, type, rows: 1, columns: 2, items: Array.from({ length: 2 }, emptyEvent) };
    case 'table': return { ...common, type, rows: 2, columns: 3, showHeader: true,
      headings: ['', '', ''], cells: [['', '', ''], ['', '', '']] };
  }
}

export function createSample(): Newsletter {
  return {
    version: 1,
    subject: 'The monthly edit | Team newsletter',
    preheader: 'A few highlights, a little momentum, and what comes next.',
    theme: structuredClone(presets.Human),
    header: { eyebrow: 'THE MONTHLY EDIT', title: 'Good things, shared.',
      subtitle: 'Your team. Your stories. A little inspiration for the month ahead.' },
    sections: [
      { id: newId(), type: 'paragraph', title: 'A note to our community',
        content: 'Great work starts with **people**. This month, we are celebrating the ideas, connections, and small wins that move us forward.\n\nHere is a look at what we have been building together.' },
      { id: newId(), type: 'metrics', title: 'The month in numbers', rows: 1, columns: 3, items: [
        { id: newId(), value: '24', label: 'Ideas shared', detail: 'Fresh perspectives from across the team' },
        { id: newId(), value: '8', label: 'Milestones reached', detail: 'Progress worth celebrating' },
        { id: newId(), value: '96%', label: 'Looking ahead', detail: 'Sample data: replace with your own' },
      ] },
      { id: newId(), type: 'events', title: 'Make room for connection', rows: 1, columns: 2, items: [
        { id: newId(), title: 'Community conversation', when: 'December 10 | 10:00 AM', where: 'Online',
          description: 'Bring a question, share an idea, and meet someone new.', linkLabel: 'See the details', url: 'https://www.microsoft.com/' },
        { id: newId(), title: 'A moment to learn', when: 'December 17 | 2:00 PM', where: 'Online',
          description: 'A practical session for curious minds. Everyone is welcome.', linkLabel: 'Find out more', url: 'https://www.microsoft.com/' },
      ] },
      { id: newId(), type: 'table', title: 'What is on the horizon', rows: 2, columns: 3, showHeader: true,
        headings: ['Focus', 'Next step', 'When'], cells: [
          ['Community', 'Share your story', 'This month'], ['Learning', 'Choose your next session', 'Next month'],
        ] },
    ],
    footer: { organization: 'Your team at Microsoft', text: 'Made for our community. Thanks for being part of it.',
      linkLabel: 'Visit our community', url: 'https://www.microsoft.com/' },
  };
}

export function parseNewsletter(json: string): Newsletter {
  if (new TextEncoder().encode(json).length > MAX_JSON_BYTES) throw new Error('JSON files must be 2 MB or smaller.');
  let value: unknown;
  try { value = JSON.parse(json); }
  catch { throw new Error('This file is not valid JSON. Your current draft has not changed.'); }
  const result = newsletterSchema.safeParse(value);
  if (!result.success) {
    throw new Error(result.error.issues.slice(0, 5)
      .map(issue => `${issue.path.join('.') || 'Newsletter'}: ${issue.message}`).join('\n'));
  }
  return result.data;
}

export function serializeNewsletter(doc: Newsletter): string {
  return JSON.stringify(newsletterSchema.parse(doc), null, 2);
}

function populated(item: Metric | EventCard): boolean {
  return Object.entries(item).some(([key, value]) => key !== 'id' && value.trim() !== '');
}

export function resizeSection(section: GridSection, rows: number, columns: number): { section: GridSection; lost: number } {
  if (!Number.isInteger(rows) || rows < 1 || rows > 8 || !Number.isInteger(columns) || columns < 1 || columns > 4) {
    throw new Error('Use 1-8 rows and 1-4 columns.');
  }
  if (section.type === 'table') {
    let lost = section.headings.filter((text, col) => col >= columns && !!text.trim()).length;
    section.cells.forEach((row, r) => row.forEach((text, c) => {
      if ((r >= rows || c >= columns) && text.trim()) lost++;
    }));
    return { lost, section: { ...section, rows, columns,
      headings: Array.from({ length: columns }, (_, c) => section.headings[c] ?? ''),
      cells: Array.from({ length: rows }, (_, r) =>
        Array.from({ length: columns }, (_, c) => section.cells[r]?.[c] ?? '')),
    } };
  }
  // Cards flow left-to-right; changing columns reflows rather than discards them.
  const count = rows * columns;
  const lost = section.items.slice(count).filter(populated).length;
  if (section.type === 'metrics') return { lost, section: { ...section, rows, columns,
    items: Array.from({ length: count }, (_, i) => section.items[i] ?? emptyMetric()) } };
  return { lost, section: { ...section, rows, columns,
    items: Array.from({ length: count }, (_, i) => section.items[i] ?? emptyEvent()) } };
}

export function duplicateSection(section: Section): Section {
  const copy = structuredClone(section);
  copy.id = newId();
  if (copy.type === 'metrics' || copy.type === 'events') {
    copy.items.forEach(item => { item.id = newId(); });
  }
  return copy;
}
