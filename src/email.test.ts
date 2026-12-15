import { describe, expect, it, vi } from 'vitest';
import { createSample, createSection, duplicateSection, resizeSection } from './model';
import { renderNewsletter } from './email';
import { createEml, filename } from './files';
import { formattedHtml } from './format';
import { families, presets } from './themes';

function dom(html: string) { return new DOMParser().parseFromString(html, 'text/html'); }
function decodeMimePart(eml: string, type: 'text/plain' | 'text/html') {
  const match = eml.match(new RegExp(`Content-Type: ${type}; charset=UTF-8\\r\\nContent-Transfer-Encoding: base64\\r\\n\\r\\n([\\s\\S]*?)\\r\\n--`));
  if (!match) throw new Error(`Missing ${type} part`);
  return new TextDecoder().decode(Uint8Array.from(atob(match[1].replace(/\r\n/g, '')), c => c.charCodeAt(0)));
}

describe('email rendering', () => {
  it('renders every section with table layouts, inline colors, and semantic data headers', () => {
    const { html, text } = renderNewsletter(createSample());
    const document = dom(html);
    expect(document.querySelector('h1')?.textContent).toBe('Good things, shared.');
    expect(document.querySelectorAll('h2')).toHaveLength(4);
    expect(document.querySelectorAll('table:not([role="presentation"])')).toHaveLength(1);
    expect(document.querySelectorAll('th[scope="col"]')).toHaveLength(3);
    expect(html).toContain('<!--[if mso]>');
    expect(html).not.toMatch(/display:(?:grid|flex)|var\(--|<script|<iframe|<img/i);
    expect(text).toContain('24 - Ideas shared');
    expect(text).toContain('See the details: https://www.microsoft.com/');
    expect(text).toContain('Focus | Next step | When');
  });

  it.each(families)('renders %s with resolved colors and no editor chrome', family => {
    const doc = createSample();
    doc.theme = presets[family];
    const html = renderNewsletter(doc).html;
    expect(html).not.toMatch(/--cp-|Newsletter Studio|localhost|fonts\.googleapis/);
    expect(dom(html).querySelector('td[bgcolor]')).toBeTruthy();
  });

  it.each([1, 2, 3, 4])('produces exactly %i columns and eight rows for card grids', columns => {
    for (const type of ['metrics', 'events'] as const) {
      const section = createSection(type);
      if (!('rows' in section)) throw new Error('Expected grid');
      const grid = resizeSection(section, 8, columns).section;
      const rendered = dom(renderNewsletter({ ...createSample(), sections: [grid] }).html);
      const cells = rendered.querySelectorAll('td.stack-cell');
      expect(cells).toHaveLength(columns * 8);
      expect(cells[0].getAttribute('width')).toBe(`${100 / columns}%`);
      expect(cells[0].parentElement?.children).toHaveLength(columns);
    }
  });

  it('uses the tallest metric across all rows, independently per section, in HTML and EML', () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return new DOMRect(0, 0, 100, this.textContent?.includes('Tallest metric') ? 180.5 : 90.2);
    });
    const doc = createSample();
    const section = createSection('metrics');
    if (section.type !== 'metrics') throw new Error('Expected metrics');
    const grid = resizeSection(section, 2, 2).section;
    if (grid.type !== 'metrics') throw new Error('Expected metrics');
    grid.items[3].label = 'Tallest metric';
    const other = createSection('metrics');
    doc.sections = [grid, other, createSection('events')];
    const document = dom(renderNewsletter(doc).html);
    expect([...document.querySelectorAll('.metric-height-0')].map(card => card.getAttribute('height')))
      .toEqual(['181', '181', '181', '181']);
    expect([...document.querySelectorAll('.metric-height-1')].map(card => card.getAttribute('height')))
      .toEqual(['91', '91', '91']);
    expect(document.querySelectorAll('.metric-card')).toHaveLength(7);
    expect(dom(decodeMimePart(createEml(doc), 'text/html')).querySelector('.metric-height-0')?.getAttribute('height')).toBe('181');
    grid.items[3].label = 'Short again';
    expect(dom(renderNewsletter(doc).html).querySelector('.metric-height-0')?.getAttribute('height')).toBe('91');
  });

  it('escapes content and attributes and disables unsafe links even in an invalid in-memory draft', () => {
    const doc = createSample();
    doc.header.title = '<img src=x onerror=alert(1)>';
    doc.footer.url = 'javascript:alert(1)';
    doc.footer.linkLabel = '" onclick="alert(1)';
    const html = renderNewsletter(doc).html;
    expect(dom(html).querySelector('img,script,[onclick],[onerror]')).toBeNull();
    expect(dom(html).querySelector('h1')?.textContent).toBe(doc.header.title);
    expect(html).not.toContain('href="javascript:');
  });

  it.each(['left', 'right', 'above'] as const)('renders a linked thumbnail %s of formatted video text', position => {
    const section = createSection('video');
    if (section.type !== 'video') throw new Error('Expected video');
    Object.assign(section, {
      title: 'Team highlights', position, url: 'https://example.com/watch?a=1&b=2',
      content: '**A great month.**\n\nHere are our highlights.',
      thumbnail: { dataUrl: 'data:image/jpeg;base64,/9j/2Q==', alt: 'A "team" & friends', width: 1600, height: 900 },
    });
    const result = renderNewsletter({ ...createSample(), sections: [section] });
    const document = dom(result.html);
    const table = document.querySelector('.video-layout');
    expect(table?.getAttribute('role')).toBe('presentation');
    expect(table?.querySelector('strong')?.textContent).toBe('A great month.');
    expect([...table!.querySelectorAll('a')].map(a => a.getAttribute('href'))).toEqual([section.url, section.url]);
    for (const anchor of table!.querySelectorAll('a')) {
      expect(anchor.getAttribute('target')).toBe('_blank');
      expect(anchor.getAttribute('rel')).toBe('noopener noreferrer');
    }
    expect(table?.querySelector('img')?.getAttribute('alt')).toBe('A "team" & friends');
    expect(table?.querySelector('img')?.getAttribute('width')).toBe(position === 'above' ? '584' : '280');
    if (position === 'above') expect(table?.children[0].children).toHaveLength(2);
    else {
      const firstCell = table?.querySelector('tr > td');
      expect(firstCell?.classList.contains(position === 'left' ? 'video-media' : 'video-copy')).toBe(true);
    }
    expect(document.querySelector('video,iframe,script,[onclick]')).toBeNull();
    expect(result.text).toContain('A great month.\n\nHere are our highlights.');
    expect(result.text).toContain(`Watch video: ${section.url}`);
  });

  it('keeps a visible text link without a thumbnail and never links unsafe video drafts', () => {
    const section = createSection('video');
    if (section.type !== 'video') throw new Error('Expected video');
    section.url = 'https://example.com/watch';
    const doc = { ...createSample(), sections: [section] };
    const table = dom(renderNewsletter(doc).html).querySelector('.video-layout');
    expect(table?.querySelector('img')).toBeNull();
    expect(table?.querySelector('a')?.textContent).toBe('Watch video');
    section.url = 'javascript:alert(1)';
    section.linkLabel = '<img src=x onerror=alert(1)>';
    expect(dom(renderNewsletter(doc).html).querySelector('.video-layout a,img,script,[onerror]')).toBeNull();
    expect(renderNewsletter(doc).text).not.toContain('javascript:');
  });

  it.each([
    ['', ''],
    ['   ', ''],
    ['', 'https://example.com/watch'],
    ['   ', 'https://example.com/watch'],
  ])('omits blank video/image link labels (%j, %j) from HTML and EML', (linkLabel, url) => {
    const section = createSection('video');
    if (section.type !== 'video') throw new Error('Expected video');
    section.linkLabel = linkLabel;
    section.url = url;
    section.content = 'Our team highlights.';
    section.thumbnail = { dataUrl: 'data:image/jpeg;base64,/9j/2Q==', alt: 'Our team', width: 1600, height: 900 };
    const doc = { ...createSample(), sections: [section] };
    const result = renderNewsletter(doc);
    const eml = createEml(doc);
    for (const html of [result.html, decodeMimePart(eml, 'text/html')]) {
      const table = dom(html).querySelector('.video-layout');
      expect(table?.querySelector('img')?.getAttribute('alt')).toBe('Our team');
      expect(table?.querySelector('.video-media p')).toBeNull();
      expect(table?.querySelectorAll('a')).toHaveLength(url ? 1 : 0);
      if (url) expect(table?.querySelector('a')?.getAttribute('href')).toBe(url);
      expect(table?.textContent?.trim()).toBe('Our team highlights.');
    }
    for (const text of [result.text, decodeMimePart(eml, 'text/plain')]) {
      expect(text).toContain('Our team highlights.');
      expect(text).not.toContain('Watch video');
      expect(text).not.toContain('https://example.com/watch');
    }
  });

  it('renders limited formatting, bullets and line breaks while treating HTML as text', () => {
    const html = formattedHtml('**Bold** and *italic*\nNext line\n\n- One\n- [Two](https://example.com/?a=1&b=2)\n\n<script>x</script>', '#454142');
    const document = dom(html);
    expect(document.querySelector('strong')?.textContent).toBe('Bold');
    expect(document.querySelector('em')?.textContent).toBe('italic');
    expect(document.querySelectorAll('li')).toHaveLength(2);
    expect(document.querySelectorAll('br')).toHaveLength(1);
    expect(document.querySelector('a')?.getAttribute('href')).toBe('https://example.com/?a=1&b=2');
    expect(document.querySelector('script')).toBeNull();
    expect(formattedHtml('[bad](javascript:bad)', '#454142')).not.toContain('<a');
  });
});

describe('EML downloads', () => {
  it('packages distinct video thumbnails alongside header/footer images after copying and reordering', () => {
    const doc = createSample();
    const video = createSection('video');
    if (video.type !== 'video') throw new Error('Expected video');
    video.url = 'https://example.com/watch';
    video.thumbnail = { dataUrl: 'data:image/jpeg;base64,/9j/2Q==', alt: 'Watch highlights', width: 1600, height: 900 };
    video.id = 'v'.repeat(100);
    const copy = duplicateSection(video);
    doc.header.image = video.thumbnail;
    doc.footer.image = video.thumbnail;
    doc.sections = [copy, createSection('paragraph'), video, createSection('video')];
    for (const sections of [doc.sections, [...doc.sections].reverse()]) {
      doc.sections = sections;
      const eml = createEml(doc);
      const html = decodeMimePart(eml, 'text/html');
      const ids = [...eml.matchAll(/Content-ID: <([^>]+)>/g)].map(match => match[1]);
      expect(ids).toHaveLength(4);
      expect(new Set(ids).size).toBe(4);
      expect(html).not.toContain('data:image/');
      for (const cid of ids) {
        expect(html).toContain(`cid:${cid}`);
        const key = cid.split('@')[0];
        expect(eml).toContain(`filename="${key}.jpg"\r\n\r\n/9j/2Q==\r\n`);
      }
      for (const reference of html.matchAll(/cid:([^"'()\s<>]+)/g)) expect(ids).toContain(reference[1]);
      expect(eml.split('\r\n').every(line => line.length <= 78)).toBe(true);
      expect(decodeMimePart(eml, 'text/plain')).toContain(`Watch video: ${video.url}`);
    }
  });

  it('embeds both image bytes as related MIME parts with matching CID references', () => {
    const doc = createSample();
    const dataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
    doc.header.image = { dataUrl, alt: 'Header & "landscape"', width: 1, height: 1 };
    doc.footer.image = { dataUrl, alt: 'Our logo', width: 1, height: 1 };
    const html = renderNewsletter(doc).html;
    const document = dom(html);
    const headerImage = document.querySelector('.header-image');
    expect(headerImage?.getAttribute('background')).toBe(dataUrl);
    expect(headerImage?.getAttribute('aria-label')).toBe(doc.header.image.alt);
    expect(headerImage?.nextElementSibling?.classList.contains('header-text')).toBe(true);
    expect(html).toContain('<v:fill type="frame" aspect="atleast"');
    const footerImage = document.querySelector('.footer-image');
    expect(footerImage?.previousElementSibling?.classList.contains('footer-text')).toBe(true);
    expect(footerImage?.getAttribute('align')).toBe('right');
    expect(footerImage?.getAttribute('style')).toContain('padding:0');
    expect(document.querySelector('.footer-image img')?.getAttribute('alt')).toBe('Our logo');
    const eml = createEml(doc);
    const emailHtml = decodeMimePart(eml, 'text/html');
    expect(emailHtml).toContain('cid:header@newsletter.studio');
    expect(emailHtml).toContain('cid:footer@newsletter.studio');
    expect(emailHtml).not.toContain('data:image/');
    expect(eml).toContain('Content-Type: multipart/related;');
    for (const slot of ['header', 'footer']) {
      expect(eml).toContain(`Content-ID: <${slot}@newsletter.studio>`);
      const attachment = eml.match(new RegExp(`Content-ID: <${slot}@newsletter.studio>\\r\\nContent-Disposition: inline; filename="${slot}.png"\\r\\n\\r\\n([\\s\\S]*?)\\r\\n--`));
      expect(attachment?.[1].replace(/\r\n/g, '')).toBe(dataUrl.split(',')[1]);
    }
    expect(decodeMimePart(eml, 'text/plain')).toContain('[Image: Our logo]');
    expect(eml.split('\r\n').every(line => line.length <= 78)).toBe(true);
    expect(eml).not.toMatch(/(?<!\r)\n|\r(?!\n)/);
  });

  it.each(['header', 'footer'] as const)('supports an image in only the %s without phantom CID references', slot => {
    const doc = createSample();
    doc[slot].image = {
      dataUrl: 'data:image/jpeg;base64,/9j/2Q==', alt: '', width: 1, height: 1,
    };
    const eml = createEml(doc);
    expect(eml.match(/Content-ID: /g)).toHaveLength(1);
    expect(eml).toContain(`Content-ID: <${slot}@newsletter.studio>`);
    expect(eml).toContain(`filename="${slot}.jpg"`);
  });

  it('references the attached header image in a normal img element, not only backgrounds or VML', () => {
    const doc = createSample();
    doc.header.image = {
      dataUrl: 'data:image/jpeg;base64,/9j/2Q==', alt: 'Our community', width: 450, height: 477,
    };
    const preview = dom(renderNewsletter(doc).html).querySelector('.header-image img');
    expect(preview?.getAttribute('src')).toBe(doc.header.image.dataUrl);
    const eml = createEml(doc);
    const image = dom(decodeMimePart(eml, 'text/html')).querySelector('.header-image img');
    expect(image?.getAttribute('src')).toBe('cid:header@newsletter.studio');
    expect(image?.getAttribute('alt')).toBe('Our community');
    expect(eml).toContain('Content-ID: <header@newsletter.studio>');
  });

  it('encodes Unicode and long subjects in bounded RFC 2047 words and uses CRLF throughout', () => {
    const doc = createSample();
    doc.subject = 'Hello 東京 🌍 '.repeat(30);
    doc.header.title = 'News for everyone — こんにちは 🌍';
    const eml = createEml(doc);
    expect(eml).not.toMatch(/(?<!\r)\n|\r(?!\n)/);
    expect(eml).toContain('X-Unsent: 1\r\n');
    const words = [...eml.matchAll(/=\?UTF-8\?B\?([^?]*)\?=/g)];
    expect(words.length).toBeGreaterThan(1);
    expect(words.every(match => match[0].length <= 75)).toBe(true);
    const subject = words.map(match => new TextDecoder().decode(Uint8Array.from(atob(match[1]), c => c.charCodeAt(0)))).join('');
    expect(subject).toBe(doc.subject);
    const render = renderNewsletter(doc);
    expect(decodeMimePart(eml, 'text/html')).toBe(render.html.replace(/\r\n?|\n/g, '\r\n'));
    expect(decodeMimePart(eml, 'text/plain')).toContain(doc.header.title);
    expect(eml.split('\r\n').every(line => line.length <= 78)).toBe(true);
    const boundary = eml.match(/boundary="([^"]+)"/)?.[1];
    expect(eml.split(`--${boundary}`).length - 1).toBe(3);
    expect(eml.endsWith(`--${boundary}--\r\n`)).toBe(true);
  });

  it('does not allow header injection or unsafe imported URLs', () => {
    const doc = createSample();
    doc.subject = 'Hello\r\nBcc: other@example.com';
    expect(() => createEml(doc)).toThrow();
    doc.subject = 'Fine';
    doc.footer.url = 'data:text/html,<script>x</script>';
    expect(() => createEml(doc)).toThrow();
  });

  it('preserves an intentionally empty subject rather than inventing one', () => {
    const doc = createSample();
    doc.subject = '';
    expect(createEml(doc)).toContain('\r\nSubject: \r\n');
  });

  it('makes safe portable download filenames', () => {
    expect(filename('CON')).toBe('newsletter-CON');
    expect(filename('a/b\\c:d?e*')).toBe('a-b-c-d-e-');
    expect(filename('   ')).toBe('newsletter');
    expect(filename('a'.repeat(200))).toHaveLength(100);
    expect(filename('Name... ')).toBe('Name');
  });
});
