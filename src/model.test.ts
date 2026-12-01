import { describe, expect, it } from 'vitest';
import {
  MAX_JSON_BYTES, createSample, createSection, duplicateSection, newsletterSchema, parseNewsletter,
  resizeSection, safeUrl, serializeNewsletter,
} from './model';
import { availableColors, families, palettes, presets, roleNames, themeErrors } from './themes';

describe('portable newsletter documents', () => {
  it('round-trips the sample without losing section types or text', () => {
    const doc = createSample();
    doc.subject = 'News from 東京 🌍';
    expect(parseNewsletter(serializeNewsletter(doc))).toEqual(doc);
    expect(doc.sections.map(section => section.type)).toEqual(['paragraph', 'metrics', 'events', 'table']);
  });

  it.each([
    ['unsupported version', (doc: ReturnType<typeof createSample>) => ({ ...doc, version: 2 })],
    ['unknown root properties', (doc: ReturnType<typeof createSample>) => ({ ...doc, script: 'bad' })],
    ['excessive rows', (doc: ReturnType<typeof createSample>) => ({ ...doc, sections: [{ ...createSection('metrics'), rows: 9 }] })],
    ['fractional columns', (doc: ReturnType<typeof createSample>) => ({ ...doc, sections: [{ ...createSection('events'), columns: 1.5 }] })],
    ['missing grid cells', (doc: ReturnType<typeof createSample>) => ({ ...doc, sections: [{ ...createSection('metrics'), items: [] }] })],
    ['duplicate sections', (doc: ReturnType<typeof createSample>) => ({ ...doc, sections: [doc.sections[0], doc.sections[0]] })],
    ['header injection', (doc: ReturnType<typeof createSample>) => ({ ...doc, subject: 'Hi\r\nBcc: other@example.com' })],
    ['unsafe formatted links', (doc: ReturnType<typeof createSample>) => ({ ...doc, footer: { ...doc.footer, text: '[bad](javascript:alert)' } })],
    ['inconsistent table', (doc: ReturnType<typeof createSample>) => ({ ...doc, sections: [{ ...createSection('table'), cells: [[]] }] })],
  ])('rejects %s', (_, mutate) => {
    expect(() => parseNewsletter(JSON.stringify(mutate(createSample())))).toThrow();
  });

  it('rejects oversized or malformed JSON', () => {
    expect(() => parseNewsletter('{')).toThrow('not valid JSON');
    expect(() => parseNewsletter(' '.repeat(MAX_JSON_BYTES + 1))).toThrow('2 MB');
  });

  it('gives copies independent identities without modifying the original', () => {
    const section = createSection('events');
    const original = structuredClone(section);
    const copy = duplicateSection(section);
    expect(section).toEqual(original);
    expect(copy.id).not.toEqual(section.id);
    expect(copy.type === 'events' && section.type === 'events' && copy.items[0].id).not.toEqual(section.type === 'events' && section.items[0].id);
  });

  it.each(['left', 'right', 'above'] as const)('round-trips and duplicates a video positioned %s', position => {
    const section = createSection('video');
    if (section.type !== 'video') throw new Error('Expected video');
    section.position = position;
    section.url = 'https://example.com/watch?v=123';
    section.content = '**Highlights** from our team.';
    section.thumbnail = { dataUrl: 'data:image/jpeg;base64,/9j/2Q==', alt: 'Team highlights', width: 1600, height: 900 };
    const doc = { ...createSample(), sections: [section] };
    expect(parseNewsletter(serializeNewsletter(doc))).toEqual(doc);
    const copy = duplicateSection(section);
    expect(copy).toEqual({ ...section, id: copy.id });
    expect(copy.id).not.toBe(section.id);
    if (copy.type !== 'video' || !copy.thumbnail) throw new Error('Expected thumbnail');
    copy.thumbnail.alt = 'Independent copy';
    expect(section.thumbnail.alt).toBe('Team highlights');
  });

  it('allows incomplete video drafts but rejects invalid layouts, URLs, labels, and thumbnails', () => {
    const section = createSection('video');
    const valid = { ...createSample(), sections: [section] };
    expect(newsletterSchema.safeParse(valid).success).toBe(true);
    for (const change of [
      { position: 'below' }, { url: 'javascript:alert(1)' }, { url: 'mailto:team@example.com' },
      { url: 'data:video/mp4,abc' }, { url: '//example.com/watch' },
      { url: 'https://example.com/watch', linkLabel: ' ' },
      { thumbnail: { dataUrl: 'data:image/svg+xml;base64,abc', alt: '', width: 10, height: 10 } },
    ]) {
      expect(newsletterSchema.safeParse({ ...valid, sections: [{ ...section, ...change }] }).success).toBe(false);
    }
  });
});

describe('layout resizing', () => {
  it.each(['metrics', 'events'] as const)('supports every allowed %s layout and counts destructive reductions', type => {
    let section = createSection(type);
    if (section.type !== 'metrics' && section.type !== 'events') throw new Error('Expected grid');
    const first = section.items[0].id;
    for (const columns of [1, 2, 3, 4]) {
      for (const rows of [1, 8]) {
        const result = resizeSection(section, rows, columns);
        expect(result.section.type !== 'table' && result.section.items).toHaveLength(rows * columns);
        const doc = { ...createSample(), sections: [result.section] };
        expect(newsletterSchema.safeParse(doc).success).toBe(true);
      }
    }
    section = { ...section, items: section.items.map((item, index) => type === 'metrics'
      ? { ...item, value: index === 2 ? '42' : '' } : { ...item, title: index === 1 ? 'Keep me' : '' }) } as typeof section;
    expect(resizeSection(section, 1, 1).lost).toBe(1);
    const result = resizeSection(section, 1, 1).section;
    expect(result.type !== 'table' && result.items[0].id).toBe(first);
  });

  it('preserves table coordinates and reports removed headings/cells', () => {
    const section = createSection('table');
    if (section.type !== 'table') throw new Error('Expected table');
    section.headings = ['A', 'B', 'C'];
    section.cells = [['a1', 'b1', 'c1'], ['a2', 'b2', 'c2']];
    const result = resizeSection(section, 1, 2);
    expect(result.lost).toBe(5);
    expect(result.section.type === 'table' && result.section.cells).toEqual([['a1', 'b1']]);
    expect(section.cells).toHaveLength(2);
    const large = resizeSection(section, 8, 4).section;
    expect(large.type === 'table' && large.cells).toHaveLength(8);
    expect(newsletterSchema.safeParse({ ...createSample(), sections: [large] }).success).toBe(true);
    expect(() => resizeSection(section, 0, 4)).toThrow('1-8');
    expect(() => resizeSection(section, 1, 5)).toThrow('1-4');
  });
});

describe('Microsoft palette accessibility', () => {
  it.each(families)('validates %s presets and every available single-role change', family => {
    const theme = presets[family];
    expect(themeErrors(theme)).toEqual([]);
    expect(newsletterSchema.safeParse({ ...createSample(), theme }).success).toBe(true);
    for (const role of roleNames) {
      for (const color of availableColors(theme, role)) {
        expect(palettes[family]).toContain(color);
        expect(themeErrors({ ...theme, roles: { ...theme.roles, [role]: color } })).toEqual([]);
      }
    }
  });

  it('rejects low contrast and out-of-family colors on import', () => {
    const doc = createSample();
    doc.theme.roles.text = doc.theme.roles.surface;
    expect(() => serializeNewsletter(doc)).toThrow('contrast');
    doc.theme.roles.text = 'darkPurple';
    expect(() => serializeNewsletter(doc)).toThrow('palette');
  });
});

it.each([
  ['https://example.com/a?b=c&d=e', true], ['mailto:team@example.com', true],
  ['http://example.com', true], ['', true], ['javascript:alert(1)', false],
  ['data:text/html,test', false], ['https://me:secret@example.com', false],
  ['https://example.com/\nhello', false], ['//example.com', false],
  ['mailto:team@example.com?subject=hello%0ABcc:bad', false],
])('validates URL %s', (value, valid) => expect(safeUrl(value)).toBe(valid));
