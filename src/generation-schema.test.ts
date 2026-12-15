import { describe, expect, it } from 'vitest';
import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import schema from '../newsletter.schema.json';
import example from '../examples/newsletter.example.json';
import { createSample, createSection, newsletterSchema, parseNewsletter, resizeSection, type Newsletter } from './model';
import { colors, families, palettes, presets, type Color } from './themes';

const ajv = new Ajv2020({ allErrors: true });
addFormats(ajv);
const validate = ajv.compile(schema);

function fixture(): Newsletter {
  return parseNewsletter(JSON.stringify(example));
}

describe('generator-facing JSON Schema', () => {
  it('accepts the all-section example in both standard validation and app import', () => {
    expect(validate(example), JSON.stringify(validate.errors)).toBe(true);
    const imported = parseNewsletter(JSON.stringify(example));
    expect(imported).toEqual(example);
    expect(imported.sections.map(section => section.type)).toEqual(['paragraph', 'metrics', 'events', 'table', 'video']);
  });

  it('provides complete accessible theme examples matching the application presets', () => {
    expect(schema.$defs.theme.examples).toEqual(families.map(family => presets[family]));
    for (const theme of schema.$defs.theme.examples) {
      const doc = { ...fixture(), theme };
      expect(validate(doc), JSON.stringify(validate.errors)).toBe(true);
      expect(newsletterSchema.safeParse(doc).success).toBe(true);
    }
  });

  it.each(families)('enforces the actual %s palette, without pretending to validate contrast', family => {
    const doc = fixture();
    doc.theme = structuredClone(presets[family]);
    for (const color of Object.keys(colors) as Color[]) {
      doc.theme.roles.header = color;
      expect(validate(doc), `${family}: ${color}`).toBe(palettes[family].includes(color));
    }
  });

  it.each(['metrics', 'events', 'table'] as const)('checks every supported %s grid and rejects mismatched lengths', type => {
    const initial = createSection(type);
    if (!('rows' in initial)) throw new Error('Expected grid');
    for (let rows = 1; rows <= 8; rows++) {
      for (let columns = 1; columns <= 4; columns++) {
        const section = resizeSection(initial, rows, columns).section;
        const doc = { ...fixture(), sections: [section] };
        expect(validate(doc), JSON.stringify(validate.errors)).toBe(true);
        expect(newsletterSchema.safeParse(doc).success).toBe(true);
        if (section.type === 'table') {
          section.cells.pop();
          expect(validate(doc)).toBe(false);
          section.cells.push(Array(columns).fill(''));
          section.headings.pop();
          expect(validate(doc)).toBe(false);
          section.headings.push('');
          section.cells[0].pop();
          expect(validate(doc)).toBe(false);
        } else {
          section.items.pop();
          expect(validate(doc)).toBe(false);
        }
      }
    }
  });

  it.each([
    ['unsupported version', (doc: Newsletter) => ({ ...doc, version: 2 })],
    ['schema metadata inside the generated document', (doc: Newsletter) => ({ ...doc, $schema: schema.$id })],
    ['unknown header field', (doc: Newsletter) => ({ ...doc, header: { ...doc.header, html: '<h1>Title</h1>' } })],
    ['missing theme roles', (doc: Newsletter) => ({ ...doc, theme: { family: 'Human', roles: {} } })],
    ['hex values instead of color names', (doc: Newsletter) => ({ ...doc, theme: { ...doc.theme, roles: { ...doc.theme.roles, text: '#5C4738' } } })],
    ['subject header injection', (doc: Newsletter) => ({ ...doc, subject: 'Hi\r\nBcc: other@example.com' })],
    ['nonblank URL with blank label', (doc: Newsletter) => ({ ...doc, footer: { ...doc.footer, url: 'https://example.com', linkLabel: ' ' } })],
    ['remote image URL', (doc: Newsletter) => ({ ...doc, header: { ...doc.header, image: { dataUrl: 'https://example.com/photo.png', alt: '', width: 10, height: 10 } } })],
    ['null optional image', (doc: Newsletter) => ({ ...doc, header: { ...doc.header, image: null } })],
  ])('rejects %s', (_, mutate) => {
    const doc = mutate(fixture());
    expect(validate(doc)).toBe(false);
    expect(newsletterSchema.safeParse(doc).success).toBe(false);
  });

  it.each(['javascript:alert(1)', '//example.com/watch', 'https://user:password@example.com/watch', 'https://example.com/%0a', 'https://example.com/a b'])('rejects unsafe destination %s', url => {
    const doc = fixture();
    doc.footer.url = url;
    doc.footer.linkLabel = 'Read more';
    expect(validate(doc)).toBe(false);
    expect(newsletterSchema.safeParse(doc).success).toBe(false);
  });

  it('allows ordinary mail links but restricts video links to HTTP(S) and validates their layouts', () => {
    const doc = fixture();
    const video = doc.sections.find(section => section.type === 'video');
    if (!video || video.type !== 'video') throw new Error('Missing example video');
    doc.footer.url = 'mailto:team@example.com';
    doc.footer.linkLabel = 'Contact the team';
    for (const position of ['left', 'right', 'above'] as const) {
      video.position = position;
      video.url = 'https://example.com/watch?edition=1&video=highlights';
      expect(validate(doc), JSON.stringify(validate.errors)).toBe(true);
      expect(newsletterSchema.safeParse(doc).success).toBe(true);
    }
    video.url = 'mailto:team@example.com';
    expect(validate(doc)).toBe(false);
    expect(newsletterSchema.safeParse(doc).success).toBe(false);
    expect(validate({ ...doc, sections: [{ ...video, url: '', position: 'below' }] })).toBe(false);
  });

  it('documents why app-level validation remains necessary for duplicate IDs and contrast', () => {
    const duplicated = fixture();
    duplicated.sections.push(structuredClone(duplicated.sections[0]));
    expect(validate(duplicated)).toBe(true);
    expect(newsletterSchema.safeParse(duplicated).success).toBe(false);
    const lowContrast = fixture();
    lowContrast.theme.roles.headerText = lowContrast.theme.roles.header;
    expect(validate(lowContrast)).toBe(true);
    expect(newsletterSchema.safeParse(lowContrast).success).toBe(false);
  });

  it.each(['', '   '])('allows a video/image without visible link text (%j)', linkLabel => {
    const section = createSection('video');
    const doc = { ...fixture(), sections: [{ ...section, url: 'https://example.com/watch', linkLabel }] };
    expect(validate(doc), JSON.stringify(validate.errors)).toBe(true);
    expect(parseNewsletter(JSON.stringify(doc))).toEqual(doc);
  });

  it('continues to accept the editor sample with all supported family presets', () => {
    for (const family of families) {
      const doc = { ...createSample(), theme: structuredClone(presets[family]) };
      expect(validate(doc), JSON.stringify(validate.errors)).toBe(true);
    }
  });
});
