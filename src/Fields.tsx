import { useId, useRef } from 'react';
import { formattingError, safeUrl, safeVideoUrl } from './model';

type Props = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  multiline?: boolean;
  maxLength?: number;
  url?: boolean | 'video';
};

export function Field({ label, value, onChange, hint, multiline, maxLength = 500, url }: Props) {
  const id = useId();
  const error = url === 'video' && value && !safeVideoUrl(value)
    ? 'Use a full http:// or https:// redirection URL with no spaces.'
    : url && !safeUrl(value) ? 'Use a full http://, https://, or mailto: URL with no spaces.' : undefined;
  const props = {
    id, value, maxLength, onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(event.target.value),
    'aria-describedby': hint || error ? `${id}-help` : undefined,
    'aria-invalid': error ? true : undefined,
  };
  return <div className="field">
    <label htmlFor={id}>{label}</label>
    {multiline ? <textarea {...props} rows={3} /> : <input {...props} type="text" />}
    {(hint || error) && <small className={error ? 'field-error' : ''} id={`${id}-help`}>{error || hint}</small>}
  </div>;
}

export function RichField({ label, value, onChange, hint }: Props) {
  const id = useId();
  const ref = useRef<HTMLTextAreaElement>(null);
  const error = formattingError(value);
  function format(kind: 'bold' | 'italic' | 'link' | 'bullet') {
    const textarea = ref.current;
    if (!textarea) return;
    const start = textarea.selectionStart, end = textarea.selectionEnd;
    const selected = value.slice(start, end);
    let insert = '';
    if (kind === 'bold') insert = `**${selected || 'bold text'}**`;
    if (kind === 'italic') insert = `*${selected || 'italic text'}*`;
    if (kind === 'link') insert = `[${selected || 'link text'}](https://example.com)`;
    if (kind === 'bullet') insert = `${start && value[start - 1] !== '\n' ? '\n' : ''}${(selected || 'List item').split('\n').map(line => `- ${line}`).join('\n')}`;
    if (value.length - (end - start) + insert.length > 20_000) return;
    onChange(value.slice(0, start) + insert + value.slice(end));
    requestAnimationFrame(() => { textarea.focus(); textarea.setSelectionRange(start, start + insert.length); });
  }
  return <div className="field">
    <label htmlFor={id}>{label}</label>
    <div className="format-toolbar" role="group" aria-label={`${label} formatting`}>
      <button type="button" aria-label="Bold" onClick={() => format('bold')}><strong>B</strong></button>
      <button type="button" aria-label="Italic" onClick={() => format('italic')}><em>I</em></button>
      <button type="button" onClick={() => format('link')}>Link</button>
      <button type="button" onClick={() => format('bullet')}>List</button>
      <span>Simple formatting</span>
    </div>
    <textarea id={id} ref={ref} value={value} rows={5} maxLength={20_000}
      onChange={event => onChange(event.target.value)} aria-invalid={!!error}
      aria-describedby={`${id}-help`} />
    <small id={`${id}-help`} className={error ? 'field-error' : ''}>
      {error || hint || '**bold**, *italic*, [link text](https://...), and - bullet items. Blank lines start paragraphs. HTML is treated as text.'}
    </small>
  </div>;
}
