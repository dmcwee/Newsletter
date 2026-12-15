import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Field, RichField } from './Fields';
import { SectionEditor, sectionNames, type Confirm } from './SectionEditor';
import {
  MAX_JSON_BYTES, createSample, createSection, duplicateSection, newsletterSchema, parseNewsletter,
  type Newsletter, type Section,
} from './model';
import { availableColors, colors, families, presets, roleLabels, roleNames, type Family, type Role } from './themes';
import { renderNewsletter } from './email';
import { exportFile, exportReference } from './files';
import { readDraft, saveDraft, STORAGE_KEY } from './storage';
import { ImageField } from './ImageField';
import { ColorGuide } from './ColorGuide';

type Panel = 'settings' | 'header' | 'footer' | string;
type Confirmation = { title: string; message: string; action: () => void; label: string };
const descriptions: Record<Family, string> = {
  Human: 'Warm. Grounded. Approachable.',
  Vibrant: 'Bold. Expressive. Full of energy.',
  Dimensional: 'Calm. Layered. Thoughtful.',
};

function ConfirmDialog({ confirmation, close }: { confirmation: Confirmation; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} aria-labelledby={`${id}-title`} aria-describedby={`${id}-description`} onCancel={close}>
    <h2 id={`${id}-title`}>{confirmation.title}</h2>
    <p id={`${id}-description`}>{confirmation.message}</p>
    <div className="dialog-actions">
      <button type="button" autoFocus onClick={close}>Cancel</button>
      <button type="button" className="primary" onClick={() => { close(); confirmation.action(); }}>{confirmation.label}</button>
    </div>
  </dialog>;
}

function ManualCopyDialog({ message, close }: { message: ReturnType<typeof renderNewsletter>; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const id = useId();
  const [ready, setReady] = useState(false);
  const [selectionError, setSelectionError] = useState('');
  useEffect(() => { ref.current?.showModal(); }, []);
  function selectMessage() {
    try {
      const target = frame.current;
      const body = target?.contentDocument?.body;
      const selection = target?.contentWindow?.getSelection();
      if (!body || !selection) throw new Error('Select the rendered message directly, or use the plain-text version below.');
      target.contentWindow?.focus();
      const range = body.ownerDocument.createRange();
      range.selectNodeContents(body);
      selection.removeAllRanges();
      selection.addRange(range);
      setSelectionError('');
    } catch (cause) {
      setSelectionError(`Selection failed. ${cause instanceof Error ? cause.message : String(cause)}`);
    }
  }
  return <dialog ref={ref} className="manual-copy-dialog" aria-labelledby={`${id}-title`} aria-describedby={`${id}-help`} onCancel={close}>
    <h2 id={`${id}-title`}>Copy message manually</h2>
    <p id={`${id}-help`}>Choose Select message, then press Ctrl+C or Command+C. Paste into Gmail&apos;s message body with plain text mode off. Enter the subject and recipients separately. Gmail may change formatting or omit embedded images; review and send yourself a test email.</p>
    <button type="button" onClick={selectMessage} disabled={!ready}>Select message</button>
    {selectionError && <p role="alert">{selectionError}</p>}
    <iframe ref={frame} title="Message for manual copying" sandbox="allow-same-origin" referrerPolicy="no-referrer"
      srcDoc={message.html} onLoad={() => setReady(true)} />
    <details>
      <summary>Plain-text alternative</summary>
      <p>Select the text below and press Ctrl+C or Command+C. This version has no formatting or images.</p>
      <textarea aria-label="Plain-text message" readOnly value={message.text} onFocus={event => event.currentTarget.select()} />
    </details>
    <div className="dialog-actions"><button type="button" autoFocus onClick={close}>Close</button></div>
  </dialog>;
}

export function App() {
  const [initial] = useState(readDraft);
  const [doc, setDoc] = useState(initial.doc);
  const [recovery, setRecovery] = useState(initial.recovery);
  const [storageError, setStorageError] = useState(initial.storageError || '');
  const [saveState, setSaveState] = useState('Saving locally...');
  const [panel, setPanel] = useState<Panel>('settings');
  const [page, setPage] = useState<'editor' | 'color-guide'>(() => window.location.hash === '#color-guide' ? 'color-guide' : 'editor');
  const [colorToFocus, setColorToFocus] = useState<Role>();
  const [mobileView, setMobileView] = useState<'edit' | 'preview'>('edit');
  const [previewWidth, setPreviewWidth] = useState<'desktop' | 'mobile'>('desktop');
  const [confirmation, setConfirmation] = useState<Confirmation>();
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [copying, setCopying] = useState(false);
  const [manualCopy, setManualCopy] = useState<ReturnType<typeof renderNewsletter>>();
  const importRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<HTMLIFrameElement>(null);
  const validation = useMemo(() => newsletterSchema.safeParse(doc), [doc]);
  const preview = useMemo(() => renderNewsletter(doc), [doc]);
  const selected = doc.sections.find(section => `section:${section.id}` === panel);
  const confirm: Confirm = (title, message, action, label = 'Confirm') => setConfirmation({ title, message, action, label });
  const update = (section: Section) => setDoc(old => ({
    ...old, sections: old.sections.map(item => item.id === section.id ? section : item),
  }));
  function scrollPreview() {
    const frame = previewRef.current;
    const targetId = selected ? `email-section-${selected.id}` : panel === 'footer' ? 'email-footer' : 'email-header';
    const target = frame?.contentDocument?.getElementById(targetId);
    if (target && frame?.contentWindow) {
      frame.contentWindow.scrollTo(0, target.getBoundingClientRect().top + frame.contentWindow.scrollY - 16);
    }
  }
  useEffect(scrollPreview, [panel, page]);

  useEffect(() => {
    const navigate = () => setPage(window.location.hash === '#color-guide' ? 'color-guide' : 'editor');
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, []);

  useEffect(() => {
    if (page !== 'editor' || !colorToFocus) return;
    const control = document.getElementById(`theme-color-${colorToFocus}`);
    const details = control?.closest('details');
    if (details) details.open = true;
    control?.focus();
    setColorToFocus(undefined);
  }, [page, colorToFocus]);

  function editColor(role: Role) {
    switchPanel('settings');
    setColorToFocus(role);
    setPage('editor');
    window.location.hash = 'editor';
  }

  useEffect(() => {
    if (recovery) { setSaveState('Autosave paused'); return; }
    if (!validation.success) { setSaveState('Not saved: fix the highlighted fields'); return; }
    setSaveState('Saving locally...');
    const timer = window.setTimeout(() => {
      try { saveDraft(doc); setStorageError(''); setSaveState('Saved in this browser'); }
      catch (cause) {
        setSaveState('Not saved locally');
        setStorageError(`Autosave failed. Your editor content is still here; export JSON to keep it. ${cause instanceof Error ? cause.message : String(cause)}`);
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [doc, recovery, validation.success]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (saveState !== 'Saved in this browser') { event.preventDefault(); event.returnValue = ''; }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [saveState]);

  function switchPanel(next: Panel) { setPanel(next); setMobileView('edit'); }
  function changeTheme(family: Family) {
    setDoc(old => ({ ...old, theme: structuredClone(presets[family]) }));
    setNotice(`${family} preset applied to the entire newsletter.`);
  }
  function addSection(type: Section['type']) {
    if (doc.sections.length >= 40) return;
    const section = createSection(type);
    setDoc(old => ({ ...old, sections: [...old.sections, section] }));
    switchPanel(`section:${section.id}`);
  }
  function moveSection(id: string, delta: number) {
    setDoc(old => {
      const sections = [...old.sections];
      const from = sections.findIndex(section => section.id === id), to = from + delta;
      if (from < 0 || to < 0 || to >= sections.length) return old;
      [sections[from], sections[to]] = [sections[to], sections[from]];
      return { ...old, sections };
    });
  }
  function duplicate(section: Section) {
    if (doc.sections.length >= 40) return;
    const copy = duplicateSection(section);
    setDoc(old => {
      const sections = [...old.sections];
      sections.splice(sections.findIndex(item => item.id === section.id) + 1, 0, copy);
      return { ...old, sections };
    });
    switchPanel(`section:${copy.id}`);
  }
  function remove(section: Section) {
    confirm('Delete this section?', `"${section.title || sectionNames[section.type]}" and all of its content will be removed.`,
      () => {
        setDoc(old => ({ ...old, sections: old.sections.filter(item => item.id !== section.id) }));
        if (panel === `section:${section.id}`) setPanel('settings');
      }, 'Delete section');
  }
  function download(kind: 'json' | 'html' | 'eml') {
    setError(''); setNotice('');
    try {
      exportFile(doc, kind);
      setNotice(kind === 'eml'
        ? 'EML download prepared. Open it in Outlook. Some clients open it as a received message; see the export notes below.'
        : `${kind.toUpperCase()} download prepared.`);
    } catch (cause) {
      setError(`Export failed. ${cause instanceof Error ? cause.message : String(cause)}`);
    }
  }
  async function copyMessage() {
    setError(''); setNotice(''); setCopying(true);
    const message = preview;
    try {
      if (!window.isSecureContext || !navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
        throw new Error('Formatted clipboard copying is unavailable in this browser or page context.');
      }
      await navigator.clipboard.write([new ClipboardItem({
        'text/html': new Blob([message.html], { type: 'text/html' }),
        'text/plain': new Blob([message.text], { type: 'text/plain' }),
      })]);
      setNotice('Message copied. Paste into Gmail\'s message body with plain text mode off; enter the subject and recipients separately. Gmail may change formatting or omit embedded images. Review and send yourself a test email.');
    } catch (cause) {
      setError(`Copy failed. ${cause instanceof Error ? cause.message : String(cause)} Use the manual copy dialog instead.`);
      setManualCopy(message);
    } finally { setCopying(false); }
  }
  function downloadReference(kind: 'schema' | 'example') {
    setError(''); setNotice('');
    try {
      exportReference(kind);
      setNotice(`${kind === 'schema' ? 'JSON Schema' : 'Example JSON'} download prepared. Your current draft has not changed.`);
    } catch (cause) {
      setError(`Reference download failed. ${cause instanceof Error ? cause.message : String(cause)}`);
    }
  }
  async function importJson(file: File) {
    setError(''); setNotice('');
    try {
      if (file.size > MAX_JSON_BYTES) throw new Error('JSON files must be 2 MB or smaller.');
      const imported = parseNewsletter(await file.text());
      confirm('Replace the current draft?',
        `Import "${imported.subject || 'Untitled newsletter'}"? This replaces the editor content and its saved local draft. Export your current JSON first if you want to keep it.`,
        () => {
          setDoc(imported); setRecovery(false); switchPanel('settings');
          setNotice('Newsletter imported.'); setError('');
        }, 'Replace with import');
    } catch (cause) {
      setError(`Import failed. Your current draft has not changed. ${cause instanceof Error ? cause.message : String(cause)}`);
    }
  }
  function resetSample() {
    confirm('Start again with the sample?', 'This replaces the current editor and saved local draft. Export JSON first to keep your work.',
      () => {
        setDoc(createSample()); setRecovery(false); setPanel('settings');
        setError(''); setNotice('Sample newsletter loaded.');
      }, 'Replace draft');
  }
  function downloadRecovery() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw === null) throw new Error('No stored draft was found.');
      const url = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url; a.download = 'newsletter-recovery.json';
      document.body.append(a);
      try { a.click(); } finally { a.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); }
      setNotice('Original stored draft download prepared.');
    } catch (cause) { setError(`Recovery download failed. ${cause instanceof Error ? cause.message : String(cause)}`); }
  }

  return <div className={`app ${page === 'editor' ? 'editor-page' : ''}`}>
    <header className="app-header">
      <div className="brand"><div className="brand-mark" aria-hidden="true">n<span>.</span></div>
        <div><h1>Newsletter Studio</h1><p>A good story deserves a thoughtful email.</p></div>
      </div>
      <div className="top-actions">
        <span className="privacy-badge">Local only <span aria-hidden="true">/</span> No account</span>
        <button type="button" onClick={() => importRef.current?.click()}>Import JSON</button>
        <button type="button" onClick={() => download('json')} disabled={!validation.success}>Save JSON</button>
        <button type="button" onClick={() => void copyMessage()} disabled={!validation.success || copying}
          title="Copy the formatted email body for pasting into Gmail">{copying ? 'Copying...' : 'Copy message'}</button>
        <button type="button" className="primary" onClick={() => download('eml')} disabled={!validation.success}>Export to Outlook <span aria-hidden="true">&#8599;</span></button>
        <input ref={importRef} className="sr-only" type="file" accept=".json,application/json" aria-label="Import newsletter JSON"
          onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void importJson(file);
          }} />
      </div>
    </header>

    <nav className="page-nav" aria-label="App pages">
      <a href="#editor" aria-current={page === 'editor' ? 'page' : undefined} onClick={() => setPage('editor')}>Newsletter editor</a>
      <a href="#color-guide" aria-current={page === 'color-guide' ? 'page' : undefined} onClick={() => setPage('color-guide')}>Color guide</a>
      <div className="reference-downloads" role="group" aria-label="Generation reference downloads">
        <button type="button" onClick={() => downloadReference('schema')} title="Download newsletter.schema.json for generation tools">JSON Schema <span aria-hidden="true">&#8595;</span></button>
        <button type="button" onClick={() => downloadReference('example')} title="Download an example containing all five section types">Example JSON <span aria-hidden="true">&#8595;</span></button>
      </div>
    </nav>

    <div className="status-bar">
      <span className="workspace-label">YOUR NEWSLETTER WORKSPACE</span>
      <span role="status" aria-live="polite">{saveState}</span>
    </div>
    {notice && <div className="notice" role="status">{notice}<button type="button" aria-label="Dismiss notification" onClick={() => setNotice('')}>&times;</button></div>}
    {error && <div className="error-banner" role="alert">{error}<button type="button" aria-label="Dismiss error" onClick={() => setError('')}>&times;</button></div>}
    {storageError && <div className="error-banner" role="alert">
      <span>{storageError}</span>
      {recovery && <div className="recovery-actions">
        <button type="button" onClick={downloadRecovery}>Download stored draft</button>
        <button type="button" onClick={() => confirm('Resume autosave with this draft?',
          'This will overwrite the existing saved draft with what is currently in the editor. Download the stored draft first if you need to recover it.',
          () => { setRecovery(false); setStorageError(''); }, 'Replace saved draft')}>Use current draft for autosave</button>
      </div>}
    </div>}
    {!validation.success && <div className="error-banner" role="alert">
      <strong>Fix these fields before saving or exporting.</strong> The preview shows the current draft with unsafe links disabled.
      <ul>{validation.error.issues.slice(0, 5).map((issue, i) => <li key={i}>{issue.path.join('.')}: {issue.message}</li>)}</ul>
    </div>}

    {page === 'color-guide' ? <ColorGuide theme={doc.theme} onEdit={editColor} /> : <>
    <div className="mobile-tabs" role="group" aria-label="Workspace view">
      <button type="button" aria-pressed={mobileView === 'edit'} onClick={() => setMobileView('edit')}>Edit newsletter</button>
      <button type="button" aria-pressed={mobileView === 'preview'} onClick={() => setMobileView('preview')}>Preview email</button>
    </div>
    <main className="workspace" id="editor" data-mobile-view={mobileView}>
      <aside className="outline" aria-label="Newsletter structure">
        <div className="outline-top"><span className="eyebrow">COMPOSE</span><h2>Make it yours.</h2><p>One newsletter. A clear, consistent story.</p></div>
        <nav aria-label="Newsletter sections">
          <button type="button" className={`outline-link ${panel === 'settings' ? 'selected' : ''}`} onClick={() => switchPanel('settings')} aria-current={panel === 'settings' ? 'page' : undefined}>
            <span className="outline-icon" aria-hidden="true">&#9680;</span><span>Theme &amp; settings<small>Set the tone</small></span>
          </button>
          <button type="button" className={`outline-link ${panel === 'header' ? 'selected' : ''}`} onClick={() => switchPanel('header')} aria-current={panel === 'header' ? 'page' : undefined}>
            <span className="outline-icon" aria-hidden="true">H</span><span>Header<small>The opening impression</small></span>
          </button>
          <div className="outline-section-label">BODY <span>{doc.sections.length} / 40 sections</span></div>
          {doc.sections.map((section, index) => <div className="outline-section" key={section.id}>
            <button type="button" className={`outline-link ${panel === `section:${section.id}` ? 'selected' : ''}`} onClick={() => switchPanel(`section:${section.id}`)} aria-current={panel === `section:${section.id}` ? 'page' : undefined}>
              <span className="section-number">{String(index + 1).padStart(2, '0')}</span>
              <span className="truncate">{section.title || `Untitled ${sectionNames[section.type].toLowerCase()}`}<small>{sectionNames[section.type]}{'rows' in section ? ` / ${section.columns} x ${section.rows}` : ''}</small></span>
            </button>
          </div>)}
          <div className="add-section">
            <span className="eyebrow">ADD A SECTION</span>
            <div className="add-grid">{(Object.keys(sectionNames) as Section['type'][]).map(type =>
              <button type="button" key={type} onClick={() => addSection(type)} disabled={doc.sections.length >= 40}>+ {sectionNames[type]}</button>
            )}</div>
          </div>
          <button type="button" className={`outline-link ${panel === 'footer' ? 'selected' : ''}`} onClick={() => switchPanel('footer')} aria-current={panel === 'footer' ? 'page' : undefined}>
            <span className="outline-icon" aria-hidden="true">F</span><span>Footer<small>A thoughtful sign-off</small></span>
          </button>
        </nav>
        <div className="outline-bottom"><span aria-hidden="true">&#9635;</span> Built for your inbox.<br />Designed to stay on your device.</div>
      </aside>

      <section className="editor-panel" aria-label="Content editor">
        {panel === 'settings' && <>
          <div className="panel-heading"><span className="eyebrow">START WITH A FEELING</span><h2>A theme for every story.</h2><p>Microsoft palette-based themes, applied from the first line to the last.</p></div>
          <div className="theme-list" role="group" aria-label="Newsletter theme">
            {families.map(family => <button type="button" key={family} className={`theme-option ${doc.theme.family === family ? 'active' : ''}`} aria-pressed={doc.theme.family === family} onClick={() => changeTheme(family)}>
              <div className="theme-swatches" aria-hidden="true">
                {['header', 'card', 'surface', 'accent'].map(role => <span key={role} style={{ backgroundColor: colors[presets[family].roles[role as 'header' | 'card' | 'surface' | 'accent']].hex }} />)}
              </div>
              <div><strong>{family}</strong><small>{descriptions[family]}</small></div>
              <span className="theme-check" aria-hidden="true">{doc.theme.family === family ? '\u2713' : ''}</span>
            </button>)}
          </div>
          <p className="help-note">Changing a preset resets all newsletter colors, not your content.</p>
          <details className="color-details"><summary>Fine-tune newsletter colors</summary>
            <p className="help-note">Choices stay within the selected palette and preserve at least 4.5:1 text contrast. Change a paired text color first if a background is unavailable.</p>
            <div className="color-roles">{roleNames.map(role => <label key={role}>
              <span>{roleLabels[role]}</span>
              <div className="color-select"><span className="color-dot" style={{ backgroundColor: colors[doc.theme.roles[role]].hex }} />
                <select id={`theme-color-${role}`} aria-label={roleLabels[role]} value={doc.theme.roles[role]}
                  onChange={event => {
                    const value = availableColors(doc.theme, role).find(color => color === event.target.value);
                    if (value) setDoc(old => ({ ...old, theme: { ...old.theme, roles: { ...old.theme.roles, [role]: value } } }));
                  }}>
                  {availableColors(doc.theme, role).map(color => <option key={color} value={color}>{colors[color].name} {colors[color].hex}</option>)}
                </select>
              </div>
            </label>)}</div>
          </details>
          <div className="editor-divider" />
          <h3>The inbox essentials</h3>
          <Field label="Email subject" value={doc.subject} onChange={subject => setDoc(old => ({ ...old, subject }))} />
          <Field label="Preview text" value={doc.preheader} onChange={preheader => setDoc(old => ({ ...old, preheader }))} hint="A short preheader that may appear next to the subject in an inbox." />
          <details className="export-notes"><summary>Copy to Gmail</summary>
            <p><strong>Copy message</strong> copies the email body as formatted HTML with a plain-text alternative, not the editor controls. In Gmail, turn off <strong>Plain text mode</strong> and paste with Ctrl+V or Command+V. Enter the subject and recipients separately. Nothing is sent automatically and no Gmail connection is needed.</p>
            <p>Clipboard access usually requires HTTPS or localhost and browser permission. If unavailable or blocked, a manual copy dialog opens; you can also open it below.</p>
            <p>Gmail may alter styles, tables, spacing, and responsive layouts. Local images and video thumbnails use embedded data URLs, which Gmail may strip; clipboard copying does not attach or upload them. Insert missing images in Gmail and send yourself a test email. Video links remain links, not playable videos.</p>
            <button type="button" onClick={() => setManualCopy(preview)} disabled={!validation.success}>Copy manually</button>
          </details>
          <details className="export-notes"><summary>About Outlook export</summary>
            <p>Export to Outlook downloads an <strong>.eml</strong> file containing HTML and plain text. It never sends email.</p>
            <p>Open the file with Outlook. The draft hint is best effort: some versions open a received message instead of an editable draft. Where available, use <strong>Actions &gt; Edit Message</strong> or forward the message, then review the result before sending.</p>
            <p>New Outlook / web may not support importing EML as an editable draft. Use the HTML export with your organization&apos;s supported HTML email workflow if needed. No automatic Drafts-folder insertion is provided.</p>
            <p>Classic Outlook, new Outlook, and dark mode can render differently. Always send yourself a test email.</p>
            <button type="button" onClick={() => download('html')} disabled={!validation.success}>Download email HTML</button>
          </details>
          <button type="button" className="text-button reset" onClick={resetSample}>Start over with sample content</button>
        </>}
        {panel === 'header' && <>
          <div className="panel-heading"><span className="eyebrow">THE FIRST IMPRESSION</span><h2>Open with something good.</h2><p>A clear title and a little context set the tone.</p></div>
          <ImageField slot="header" image={doc.header.image} onChange={image => setDoc(old => ({ ...old, header: { ...old.header, image } }))} />
          <Field label="Eyebrow / edition" value={doc.header.eyebrow} onChange={eyebrow => setDoc(old => ({ ...old, header: { ...old.header, eyebrow } }))} />
          <Field label="Newsletter title" value={doc.header.title} onChange={title => setDoc(old => ({ ...old, header: { ...old.header, title } }))} />
          <Field label="Subtitle" value={doc.header.subtitle} multiline maxLength={20_000} onChange={subtitle => setDoc(old => ({ ...old, header: { ...old.header, subtitle } }))} hint="Plain text; line breaks are preserved." />
        </>}
        {selected && <>
          <div className="panel-heading"><span className="eyebrow">{sectionNames[selected.type].toUpperCase()} SECTION</span><h2>{selected.title || `Your next ${sectionNames[selected.type].toLowerCase()}.`}</h2><p>Edit the details. The preview follows along.</p></div>
          <div className="section-actions">
            <button type="button" disabled={doc.sections[0].id === selected.id} onClick={() => moveSection(selected.id, -1)} aria-label="Move section up">&#8593; Move up</button>
            <button type="button" disabled={doc.sections.at(-1)?.id === selected.id} onClick={() => moveSection(selected.id, 1)} aria-label="Move section down">&#8595; Move down</button>
            <button type="button" disabled={doc.sections.length >= 40} onClick={() => duplicate(selected)}>Duplicate</button>
            <button type="button" className="delete-button" onClick={() => remove(selected)}>Delete</button>
          </div>
          <SectionEditor key={selected.id} section={selected} onChange={update} confirm={confirm} />
        </>}
        {panel === 'footer' && <>
          <div className="panel-heading"><span className="eyebrow">LEAVE A LASTING NOTE</span><h2>Close the loop.</h2><p>Let readers know who is behind the story and where to go next.</p></div>
          <ImageField slot="footer" image={doc.footer.image} onChange={image => setDoc(old => ({ ...old, footer: { ...old.footer, image } }))} />
          <Field label="Team / organization" value={doc.footer.organization} onChange={organization => setDoc(old => ({ ...old, footer: { ...old.footer, organization } }))} />
          <RichField label="Footer text" value={doc.footer.text} onChange={text => setDoc(old => ({ ...old, footer: { ...old.footer, text } }))} />
          <Field label="Footer link label" value={doc.footer.linkLabel} onChange={linkLabel => setDoc(old => ({ ...old, footer: { ...old.footer, linkLabel } }))} />
          <Field label="Footer URL" value={doc.footer.url} onChange={url => setDoc(old => ({ ...old, footer: { ...old.footer, url } }))} url />
        </>}
      </section>

      <section className="preview-panel" aria-label="Email preview">
        <div className="preview-toolbar">
          <div><span className="live-dot" aria-hidden="true" /><strong>Live preview</strong><small>{doc.theme.family} palette</small></div>
          <div className="view-switch" role="group" aria-label="Preview width">
            <button type="button" aria-pressed={previewWidth === 'desktop'} onClick={() => setPreviewWidth('desktop')}>Desktop</button>
            <button type="button" aria-pressed={previewWidth === 'mobile'} onClick={() => setPreviewWidth('mobile')}>Mobile</button>
          </div>
        </div>
        <div className="preview-stage">
          <div className={`email-frame ${previewWidth}`}>
            <div className="inbox-header"><span className="inbox-avatar" aria-hidden="true">N</span><div><strong>{doc.subject || 'Untitled newsletter'}</strong><small>{doc.preheader || 'Your preview text appears here'}</small></div><span className="inbox-badge">DRAFT</span></div>
            <iframe ref={previewRef} title="Newsletter email preview" sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" referrerPolicy="no-referrer" srcDoc={preview.html} onLoad={scrollPreview} />
          </div>
        </div>
      </section>
    </main>
    </>}
    {confirmation && <ConfirmDialog confirmation={confirmation} close={() => setConfirmation(undefined)} />}
    {manualCopy && <ManualCopyDialog message={manualCopy} close={() => setManualCopy(undefined)} />}
  </div>;
}
