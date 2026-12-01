import { describe, expect, it, vi } from 'vitest';
import { loadLocalImage, MAX_IMAGE_BYTES, MAX_UPLOAD_BYTES, newsletterImageSchema, rasterData } from './images';
import { createSample, parseNewsletter, serializeNewsletter } from './model';

const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';

describe('portable local images', () => {
  it('round-trips both images and keeps existing text-only JSON compatible', () => {
    const doc = createSample();
    expect(parseNewsletter(serializeNewsletter(doc)).header.image).toBeUndefined();
    doc.header.image = { dataUrl: png, alt: 'A green landscape', width: 1, height: 1 };
    doc.footer.image = { dataUrl: png, alt: 'Our logo', width: 1, height: 1 };
    expect(parseNewsletter(serializeNewsletter(doc))).toEqual(doc);
  });

  it.each([
    'https://example.com/image.png', 'file:///C:/Users/me/Desktop/image.png',
    'data:image/svg+xml;base64,PHN2Zy8+', 'data:text/html;base64,PHNjcmlwdD4=',
    'data:image/png;base64,SGVsbG8=', 'data:image/jpeg;base64,iVBORw0KGgo=',
    'data:image/png;base64,iVBORw0KGgo===',
  ])('rejects unsafe or invalid image sources: %s', dataUrl => {
    expect(newsletterImageSchema.safeParse({ dataUrl, alt: '', width: 1, height: 1 }).success).toBe(false);
  });

  it('rejects oversized or invalid dimension metadata on JSON import', () => {
    const doc = createSample();
    doc.header.image = { dataUrl: png, alt: '', width: 0, height: 1 };
    expect(() => serializeNewsletter(doc)).toThrow();
    expect(rasterData(`data:image/png;base64,${'A'.repeat(Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 4)}`)).toBeUndefined();
  });

  it('rejects unsupported and excessive upload files before allocating a URL', async () => {
    await expect(loadLocalImage(new File(['<svg/>'], 'logo.svg', { type: 'image/svg+xml' }))).rejects.toThrow('PNG, JPEG, or WebP');
    await expect(loadLocalImage(new File([new Uint8Array(MAX_UPLOAD_BYTES + 1)], 'big.png', { type: 'image/png' }))).rejects.toThrow('10 MB');
  });

  it('reports corrupt files and releases the temporary blob URL', async () => {
    const createUrl = vi.fn(() => 'blob:local-image');
    const revokeUrl = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createUrl });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeUrl });
    Object.defineProperty(Image.prototype, 'decode', {
      configurable: true, value: vi.fn().mockRejectedValue(new Error('Invalid image')),
    });
    try {
      await expect(loadLocalImage(new File(['bad'], 'bad.png', { type: 'image/png' }))).rejects.toThrow('could not be read');
      expect(revokeUrl).toHaveBeenCalledWith('blob:local-image');
    } finally { Reflect.deleteProperty(Image.prototype, 'decode'); }
  });
});
