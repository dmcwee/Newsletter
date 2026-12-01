import { z } from 'zod';
import type { Newsletter } from './model';

export const MAX_IMAGE_BYTES = 512 * 1024;
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const MAX_DIMENSION = 1600;

export function rasterData(value: string): { mime: 'image/png' | 'image/jpeg'; base64: string } | undefined {
  const match = /^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match || match[2].length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4) return undefined;
  try {
    const raw = atob(match[2]);
    if (raw.length > MAX_IMAGE_BYTES || btoa(raw) !== match[2]) return undefined;
    const png = raw.startsWith('\x89PNG\r\n\x1a\n');
    const jpeg = raw.startsWith('\xff\xd8\xff');
    if ((match[1] === 'image/png' && !png) || (match[1] === 'image/jpeg' && !jpeg)) return undefined;
    return { mime: match[1] as 'image/png' | 'image/jpeg', base64: match[2] };
  } catch {
    return undefined;
  }
}

export const newsletterImageSchema = z.strictObject({
  dataUrl: z.string().max(Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 30)
    .refine(value => !!rasterData(value), 'Use an embedded PNG or JPEG image no larger than 512 KB.'),
  alt: z.string().max(500),
  width: z.number().int().min(1).max(MAX_DIMENSION),
  height: z.number().int().min(1).max(MAX_DIMENSION),
});
export type NewsletterImage = z.infer<typeof newsletterImageSchema>;
export type ImageSlot = 'header' | 'footer' | 'thumbnail';

export function newsletterImages(doc: Newsletter): { key: string; image: NewsletterImage }[] {
  return [
    ...(doc.header.image ? [{ key: 'header', image: doc.header.image }] : []),
    ...(doc.footer.image ? [{ key: 'footer', image: doc.footer.image }] : []),
    ...doc.sections.flatMap((section, index) => section.type === 'video' && section.thumbnail
      ? [{ key: `video-${index}`, image: section.thumbnail }] : []),
  ];
}

export async function loadLocalImage(file: File): Promise<NewsletterImage> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    throw new Error('Choose a PNG, JPEG, or WebP image. SVG and animated formats are not supported.');
  }
  if (file.size > MAX_UPLOAD_BYTES) throw new Error('Choose an image no larger than 10 MB.');
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = objectUrl;
    try { await image.decode(); }
    catch { throw new Error('This image could not be read. Choose a valid PNG, JPEG, or WebP file.'); }
    if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 40_000_000) {
      throw new Error('Choose an image with at most 40 million pixels.');
    }
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Your browser could not prepare this image. Try another modern browser.');
    let scale = Math.min(1, MAX_DIMENSION / Math.max(image.naturalWidth, image.naturalHeight));
    for (let attempt = 0; attempt < 8; attempt++) {
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL(file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', 0.85);
      if (rasterData(dataUrl)) {
        return newsletterImageSchema.parse({ dataUrl, alt: '', width: canvas.width, height: canvas.height });
      }
      scale *= 0.7;
    }
    throw new Error('This image could not be reduced below 512 KB. Choose a smaller image.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
