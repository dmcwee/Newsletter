import { Field, RichField } from './Fields';
import { resizeSection, type Section } from './model';
import { ImageField } from './ImageField';

export const sectionNames = {
  paragraph: 'Story', metrics: 'Metrics', events: 'Events', table: 'Data table', video: 'Video/Image',
} as const;
export type Confirm = (title: string, message: string, action: () => void, label?: string) => void;

export function SectionEditor({ section, onChange, confirm }: {
  section: Section; onChange: (section: Section) => void; confirm: Confirm;
}) {
  function resize(rows: number, columns: number) {
    if (!('rows' in section)) return;
    const result = resizeSection(section, rows, columns);
    if (result.lost) {
      confirm('Remove content outside this layout?',
        `This change will permanently remove ${result.lost} populated ${section.type === 'table' ? 'cell(s) or heading(s)' : 'card(s)'}. Export JSON first if you need a backup. Cancel keeps the current layout and all content.`,
        () => onChange(result.section), 'Resize and delete');
    } else onChange(result.section);
  }
  return <div className="section-fields">
    <Field label="Section title" value={section.title} onChange={title => onChange({ ...section, title })} />
    {'rows' in section && <div className="dimensions">
      <label>Columns<select aria-label="Columns" value={section.columns} onChange={event => resize(section.rows, Number(event.target.value))}>
        {[1, 2, 3, 4].map(value => <option key={value} value={value}>{value}</option>)}
      </select></label>
      <label>{section.type === 'table' ? 'Body rows' : 'Rows'}<select aria-label="Rows" value={section.rows} onChange={event => resize(Number(event.target.value), section.columns)}>
        {[1, 2, 3, 4, 5, 6, 7, 8].map(value => <option key={value} value={value}>{value}</option>)}
      </select></label>
      <small>{section.type === 'table' ? 'Existing table cells keep their row and column.' : 'Cards flow left to right, then onto the next row.'}</small>
    </div>}
    {section.type === 'paragraph' && <RichField label="Story text" value={section.content} onChange={content => onChange({ ...section, content })} />}
    {section.type === 'video' && <>
      <p className="help-note">Use a thumbnail for a video or a standalone image. A redirection URL makes the image clickable. Video playback and video-file uploads are not embedded in the email.</p>
      <Field label="Redirection URL" value={section.url} maxLength={2048} url="video"
        hint="Paste a website, video, or other content URL. Viewers may need permission to access it. Leave blank for an image without a link."
        onChange={url => onChange({ ...section, url })} />
      <Field label="Link text" value={section.linkLabel} hint="Leave blank to omit the text link."
        onChange={linkLabel => onChange({ ...section, linkLabel })} />
      <div className="field"><label htmlFor={`video-position-${section.id}`}>Video/Image position</label>
        <select id={`video-position-${section.id}`} value={section.position} onChange={event => {
          const position = event.target.value;
          if (position === 'left' || position === 'right' || position === 'above') onChange({ ...section, position });
        }}>
          <option value="left">Left of paragraph</option>
          <option value="right">Right of paragraph</option>
          <option value="above">Above paragraph</option>
        </select>
      </div>
      <ImageField slot="thumbnail" image={section.thumbnail} onChange={thumbnail => onChange({ ...section, thumbnail })} />
      <RichField label="Description" value={section.content} onChange={content => onChange({ ...section, content })} />
    </>}
    {section.type === 'metrics' && section.items.map((item, index) => <fieldset className="item-editor" key={item.id}>
      <legend>Metric {index + 1}</legend>
      <div className="two-fields">
        <Field label="Value" value={item.value} onChange={value => onChange({ ...section, items: section.items.map((old, i) => i === index ? { ...old, value } : old) })} />
        <Field label="Label" value={item.label} onChange={label => onChange({ ...section, items: section.items.map((old, i) => i === index ? { ...old, label } : old) })} />
      </div>
      <RichField label="Supporting text" value={item.detail} onChange={detail => onChange({ ...section, items: section.items.map((old, i) => i === index ? { ...old, detail } : old) })} />
    </fieldset>)}
    {section.type === 'events' && section.items.map((item, index) => {
      const update = (patch: Partial<typeof item>) => onChange({
        ...section, items: section.items.map((old, i) => i === index ? { ...old, ...patch } : old),
      });
      return <fieldset className="item-editor" key={item.id}>
        <legend>Event {index + 1}</legend>
        <Field label="Event title" value={item.title} onChange={title => update({ title })} />
        <div className="two-fields">
          <Field label="Date and time" value={item.when} onChange={when => update({ when })} hint="Include a time zone when relevant." />
          <Field label="Location" value={item.where} onChange={where => update({ where })} />
        </div>
        <RichField label="Event description" value={item.description} onChange={description => update({ description })} />
        <div className="two-fields">
          <Field label="Event link label" value={item.linkLabel} onChange={linkLabel => update({ linkLabel })} />
          <Field label="Event URL" value={item.url} onChange={url => update({ url })} url />
        </div>
      </fieldset>;
    })}
    {section.type === 'table' && <>
      <label className="checkbox"><input type="checkbox" checked={section.showHeader} onChange={event => onChange({ ...section, showHeader: event.target.checked })} />Include column headings</label>
      {section.showHeader && <fieldset className="item-editor"><legend>Column headings</legend>
        {section.headings.map((value, col) => <Field key={col} label={`Column ${col + 1} heading`} value={value}
          onChange={text => onChange({ ...section, headings: section.headings.map((old, c) => c === col ? text : old) })} />)}
      </fieldset>}
      {section.cells.map((row, r) => <fieldset key={r} className="item-editor"><legend>Row {r + 1}</legend>
        {row.map((value, c) => <RichField key={c} label={`Row ${r + 1}, column ${c + 1}`} value={value}
          onChange={text => onChange({ ...section, cells: section.cells.map((old, rowIndex) =>
            rowIndex === r ? old.map((cell, colIndex) => colIndex === c ? text : cell) : old) })} />)}
      </fieldset>)}
    </>}
  </div>;
}
