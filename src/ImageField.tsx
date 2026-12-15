import { useEffect, useId, useRef, useState } from 'react';
import { Field } from './Fields';
import { loadLocalImage, type ImageSlot, type NewsletterImage } from './images';

export function ImageField({ slot, image, onChange }: {
  slot: ImageSlot; image: NewsletterImage | undefined;
  onChange: (image: NewsletterImage | undefined) => void;
}) {
  const id = useId();
  const ref = useRef<HTMLInputElement>(null);
  const active = useRef(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const noun = slot === 'thumbnail' ? 'video thumbnail/Image' : `${slot} image`;
  const label = noun[0].toUpperCase() + noun.slice(1);
  const latest = useRef({ image, onChange });
  latest.current = { image, onChange };
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  async function select(file: File) {
    setBusy(true); setError('');
    try {
      const result = await loadLocalImage(file);
      if (active.current) latest.current.onChange({ ...result, alt: latest.current.image?.alt ?? '' });
    } catch (cause) {
      if (active.current) setError(`${cause instanceof Error ? cause.message : String(cause)} Your existing image has not changed.`);
    } finally { if (active.current) setBusy(false); }
  }

  return <fieldset className="image-field">
    <legend>{label}</legend>
    <p className="help-note">{slot === 'header'
      ? 'One image, cropped to fill the full-height left panel. Use a portrait image and keep important details near its center.'
      : slot === 'footer'
        ? 'One image, to the right of your text and flush with the newsletter edge. The whole image is shown without cropping.'
        : 'Choose a video thumbnail or image from your computer. A wide image (16:9) works well. If a redirection URL is provided, readers click the image to open it.'}</p>
    {image && <img className="image-thumbnail" src={image.dataUrl} alt={image.alt || `${label} preview`} />}
    <div className="image-actions">
      <button type="button" disabled={busy} onClick={() => ref.current?.click()}>{busy ? 'Preparing image...' : image ? `Replace ${noun}` : `Choose ${noun}`}</button>
      {image && <button type="button" disabled={busy} onClick={() => { onChange(undefined); setError(''); }}>Remove {noun}</button>}
    </div>
    <input id={id} ref={ref} className="sr-only" type="file" accept="image/png,image/jpeg,image/webp"
      aria-label={`${label} file`} disabled={busy} onChange={event => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (file) void select(file);
      }} />
    <p className="help-note">PNG, JPEG, or WebP, up to 10 MB. Stored locally as a resized PNG/JPEG, at most 512 KB. Included in JSON and email exports.</p>
    {image && <Field label={`${label} alt text`} value={image.alt}
      hint="Describe meaningful images. Leave blank for a purely decorative image."
      onChange={alt => onChange({ ...image, alt })} />}
    {error && <p className="field-error" role="alert">{error}</p>}
    {busy && <span role="status">Preparing {noun} locally...</span>}
  </fieldset>;
}
