import { newsletterSchema, serializeNewsletter, type Newsletter } from './model';
import { renderNewsletter } from './email';
import { newsletterImages, rasterData } from './images';
import generationSchema from '../newsletter.schema.json';
import generationExample from '../examples/newsletter.example.json';

function base64Bytes(bytes: Uint8Array): string {
  let result = '';
  for (let i = 0; i < bytes.length; i += 8192) {
    result += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(result);
}
const utf8 = (text: string) => new TextEncoder().encode(text);
const crlf = (text: string) => text.replace(/\r\n?|\n/g, '\r\n');
const mimeBody = (text: string) => base64Bytes(utf8(crlf(text))).match(/.{1,76}/g)?.join('\r\n') ?? '';

function encodedSubject(subject: string): string {
  // RFC 2047 words must fit 75 characters, including the encoding wrapper.
  const chunks: string[] = [];
  let chunk = '';
  for (const character of subject) {
    if (utf8(chunk + character).length > 42) { chunks.push(chunk); chunk = ''; }
    chunk += character;
  }
  if (chunk) chunks.push(chunk);
  return chunks.map(value => `=?UTF-8?B?${base64Bytes(utf8(value))}?=`).join('\r\n ');
}

export function createEml(doc: Newsletter): string {
  newsletterSchema.parse(doc);
  const images = newsletterImages(doc).map(({ key, image }) => {
    const data = rasterData(image.dataUrl);
    if (!data) throw new Error(`The ${key} image is not a valid embedded image.`);
    return { key, ...data };
  });
  const { html, text } = renderNewsletter(doc, { relatedImages: images.length > 0 });
  const boundary = `newsletter_${crypto.randomUUID()}`;
  const relatedBoundary = `images_${crypto.randomUUID()}`;
  const htmlPart = [
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    mimeBody(html),
  ];
  const relatedPart = [
    'Content-Type: multipart/related;',
    ` boundary="${relatedBoundary}"; type="text/html"`,
    '',
    `--${relatedBoundary}`,
    ...htmlPart,
    ...images.flatMap(image => [
      `--${relatedBoundary}`,
      `Content-Type: ${image.mime}`,
      'Content-Transfer-Encoding: base64',
      `Content-ID: <${image.key}@newsletter.studio>`,
      `Content-Disposition: inline; filename="${image.key}.${image.mime === 'image/png' ? 'png' : 'jpg'}"`,
      '',
      image.base64.match(/.{1,76}/g)!.join('\r\n'),
    ]),
    `--${relatedBoundary}--`,
  ];
  return [
    'MIME-Version: 1.0',
    `Date: ${new Date().toUTCString()}`,
    `Subject: ${encodedSubject(doc.subject)}`,
    'X-Unsent: 1',
    'Content-Type: multipart/alternative;',
    ` boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    mimeBody(text),
    `--${boundary}`,
    ...(images.length ? relatedPart : htmlPart),
    `--${boundary}--`,
    '',
  ].join('\r\n');
}

export function filename(subject: string): string {
  const clean = subject.replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, '-')
    .replace(/[. ]+$/g, '').trim().slice(0, 100).replace(/[. ]+$/g, '');
  if (!clean) return 'newsletter';
  return /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(clean) ? `newsletter-${clean}` : clean;
}

export function exportFile(doc: Newsletter, kind: 'json' | 'html' | 'eml'): void {
  newsletterSchema.parse(doc);
  const data = kind === 'json' ? serializeNewsletter(doc)
    : kind === 'html' ? renderNewsletter(doc).html : createEml(doc);
  const types = { json: 'application/json;charset=utf-8', html: 'text/html;charset=utf-8', eml: 'message/rfc822' };
  downloadText(data, types[kind], `${filename(doc.subject)}.${kind}`);
}

export function exportReference(kind: 'schema' | 'example'): void {
  const data = kind === 'schema' ? generationSchema : generationExample;
  const name = kind === 'schema' ? 'newsletter.schema.json' : 'newsletter.example.json';
  downloadText(`${JSON.stringify(data, null, 2)}\n`, 'application/json;charset=utf-8', name);
}

function downloadText(data: string, type: string, name: string): void {
  const blob = new Blob([data], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  try { anchor.click(); }
  finally {
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
