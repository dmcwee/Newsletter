import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from './App';
import { createSample, serializeNewsletter } from './model';
import { readDraft, STORAGE_KEY } from './storage';
import * as images from './images';
import { colors, presets, roleLabels, roleNames } from './themes';
import * as files from './files';

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, '', '#editor');
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
});

describe('editing a newsletter', () => {
  it('updates the shared preview, switches themes, and restores autosaved changes', async () => {
    const user = userEvent.setup();
    const view = render(<App />);
    await user.click(screen.getByRole('button', { name: /Vibrant.*Bold/ }));
    expect(screen.getByRole('button', { name: /Vibrant.*Bold/ })).toHaveAttribute('aria-pressed', 'true');
    await user.clear(screen.getByLabelText('Email subject'));
    await user.type(screen.getByLabelText('Email subject'), 'Community news');
    expect(screen.getByTitle('Newsletter email preview').getAttribute('srcdoc')).toContain('<title>Community news</title>');
    await waitFor(() => expect(screen.getByText('Saved in this browser')).toBeInTheDocument(), { timeout: 2000 });
    view.unmount();
    render(<App />);
    expect(screen.getByLabelText('Email subject')).toHaveValue('Community news');
    expect(screen.getByRole('button', { name: /Vibrant.*Bold/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('confirms destructive card resizing and leaves content untouched on cancellation', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /The month in numbers/ }));
    await user.selectOptions(screen.getByLabelText('Columns'), '1');
    expect(screen.getByRole('dialog')).toHaveTextContent('2 populated card(s)');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByLabelText('Columns')).toHaveValue('3');
    expect(screen.getAllByLabelText('Value')).toHaveLength(3);
    await user.selectOptions(screen.getByLabelText('Columns'), '1');
    await user.click(screen.getByRole('button', { name: 'Resize and delete' }));
    expect(screen.getByLabelText('Columns')).toHaveValue('1');
    expect(screen.getAllByLabelText('Value')).toHaveLength(1);
    expect(screen.getByLabelText('Value')).toHaveValue('24');
  });

  it('adds, duplicates, reorders, and deletes sections', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: '+ Story' }));
    await user.type(screen.getByLabelText('Section title'), 'New story');
    await user.type(screen.getByLabelText('Story text'), 'Some useful words');
    await user.click(screen.getByRole('button', { name: 'Duplicate' }));
    expect(screen.getAllByRole('button', { name: /New story.*Story/ })).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Move section up' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(screen.getByRole('button', { name: 'Delete section' }));
    expect(screen.getAllByRole('button', { name: /New story.*Story/ })).toHaveLength(1);
  });

  it('confirms removal of table coordinates and keeps remaining cells in place', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /What is on the horizon/ }));
    await user.selectOptions(screen.getByLabelText('Columns'), '2');
    expect(screen.getByRole('dialog')).toHaveTextContent('3 populated cell(s) or heading(s)');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByLabelText('Row 2, column 3')).toHaveValue('Next month');
    await user.selectOptions(screen.getByLabelText('Columns'), '2');
    await user.click(screen.getByRole('button', { name: 'Resize and delete' }));
    expect(screen.queryByLabelText('Row 2, column 3')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Row 2, column 2')).toHaveValue('Choose your next session');
  });

  it('applies toolbar formatting to selected text without accepting raw HTML', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /A note to our community/ }));
    const input = screen.getByLabelText<HTMLTextAreaElement>('Story text');
    fireEvent.change(input, { target: { value: 'Our story' } });
    input.setSelectionRange(0, 3);
    await user.click(within(screen.getByRole('group', { name: 'Story text formatting' })).getByRole('button', { name: 'Bold' }));
    expect(input).toHaveValue('**Our** story');
    expect(screen.getByTitle('Newsletter email preview').getAttribute('srcdoc')).toContain('<strong>Our</strong> story');
  });

  it('rejects invalid imports without replacing the draft and confirms valid replacements', async () => {
    const user = userEvent.setup();
    render(<App />);
    const original = screen.getByLabelText('Email subject').getAttribute('value');
    const input = screen.getByLabelText('Import newsletter JSON');
    await user.upload(input, new File(['{"version":99}'], 'broken.json', { type: 'application/json' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Import failed');
    expect(screen.getByLabelText('Email subject')).toHaveValue(original);
    const imported = createSample(); imported.subject = 'Imported edition';
    await user.upload(input, new File([serializeNewsletter(imported)], 'newsletter.json', { type: 'application/json' }));
    expect(await screen.findByRole('dialog')).toHaveTextContent('Imported edition');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByLabelText('Email subject')).toHaveValue(original);
    await user.upload(input, new File([serializeNewsletter(imported)], 'newsletter.json', { type: 'application/json' }));
    await user.click(await screen.findByRole('button', { name: 'Replace with import' }));
    expect(screen.getByLabelText('Email subject')).toHaveValue('Imported edition');
  });

  it('pauses saving and disables exports for invalid URLs, while keeping preview links safe', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /Footer.*A thoughtful/ }));
    fireEvent.change(screen.getByLabelText('Footer URL'), { target: { value: 'javascript:alert(1)' } });
    expect(screen.getByRole('button', { name: /Export to Outlook/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Copy message' })).toBeDisabled();
    expect(screen.getByTitle('Newsletter email preview').getAttribute('srcdoc')).not.toContain('href="javascript:');
    expect(screen.getByText('Not saved: fix the highlighted fields')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Theme & settings/ }));
    await user.click(screen.getByText('Copy to Gmail', { exact: true }));
    expect(screen.getByRole('button', { name: 'Copy manually' })).toBeDisabled();
  });

  it('edits video layout and formatted text, validates video URLs, and restores autosaved videos', async () => {
    const user = userEvent.setup();
    const view = render(<App />);
    await user.click(screen.getByRole('button', { name: '+ Video/Image' }));
    expect(screen.queryByLabelText('Rows')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Columns')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Section title'), { target: { value: 'Our video' } });
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: '**Highlights** worth sharing.' } });
    fireEvent.change(screen.getByLabelText('Redirection URL'), { target: { value: 'mailto:team@example.com' } });
    expect(screen.getByLabelText('Redirection URL')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('button', { name: /Export to Outlook/ })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Redirection URL'), { target: { value: 'https://example.com/watch' } });
    fireEvent.change(screen.getByLabelText('Link text'), { target: { value: '' } });
    await user.selectOptions(screen.getByLabelText('Video/Image position'), 'right');
    expect(screen.getByTitle('Newsletter email preview').getAttribute('srcdoc')).toContain('class="video-layout video-right"');
    expect(screen.getByTitle('Newsletter email preview').getAttribute('srcdoc')).toContain('<strong>Highlights</strong>');
    expect(screen.getByTitle('Newsletter email preview').getAttribute('srcdoc')).not.toContain('Watch video');
    expect(screen.getByRole('button', { name: /Export to Outlook/ })).toBeEnabled();
    await waitFor(() => expect(screen.getByText('Saved in this browser')).toBeInTheDocument(), { timeout: 2000 });
    view.unmount();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /Our video.*Video/ }));
    expect(screen.getByLabelText('Redirection URL')).toHaveValue('https://example.com/watch');
    expect(screen.getByLabelText('Video/Image position')).toHaveValue('right');
    expect(screen.getByLabelText('Description')).toHaveValue('**Highlights** worth sharing.');
    expect(screen.getByLabelText('Link text')).toHaveValue('');
  });

  it('keeps paragraph and layout edits made while a video thumbnail is being prepared', async () => {
    let finish: ((image: images.NewsletterImage) => void) | undefined;
    vi.spyOn(images, 'loadLocalImage').mockReturnValue(new Promise(resolve => { finish = resolve; }));
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: '+ Video/Image' }));
    await user.upload(screen.getByLabelText('Video thumbnail/Image file'), new File(['image'], 'thumbnail.png', { type: 'image/png' }));
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Edits during upload' } });
    await user.selectOptions(screen.getByLabelText('Video/Image position'), 'above');
    if (!finish) throw new Error('Image preparation did not start');
    finish({ dataUrl: 'data:image/jpeg;base64,/9j/2Q==', alt: '', width: 1600, height: 900 });
    await screen.findByLabelText('Video thumbnail/Image alt text');
    expect(screen.getByLabelText('Description')).toHaveValue('Edits during upload');
    expect(screen.getByLabelText('Video/Image position')).toHaveValue('above');
  });

  it('explains every color role using the active theme and opens the matching color control without losing edits', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /Dimensional.*Calm/ }));
    fireEvent.change(screen.getByLabelText('Email subject'), { target: { value: 'Keep my edition' } });
    await user.click(screen.getByRole('link', { name: 'Color guide' }));
    expect(screen.getByRole('heading', { name: 'Your newsletter, color by color.' })).toBeInTheDocument();
    const reference = within(screen.getByRole('region', { name: 'Which setting should I change?' }));
    for (const role of roleNames) {
      const card = within(reference.getByRole('article', { name: roleLabels[role] }));
      expect(card.getByText(colors[presets.Dimensional.roles[role]].hex)).toBeInTheDocument();
      expect(card.getByRole('button', { name: `Change ${roleLabels[role]}` })).toBeInTheDocument();
    }
    expect(document.querySelector('.guide-sample-header')).toHaveStyle({ backgroundColor: colors[presets.Dimensional.roles.header].hex });
    expect(reference.getByRole('article', { name: 'Accent text' })).toHaveTextContent('Text in a data table heading row');
    await user.click(reference.getByRole('button', { name: 'Change Accent text' }));
    expect(screen.getByLabelText('Accent text')).toHaveFocus();
    expect(screen.getByLabelText('Accent text').closest('details')).toHaveAttribute('open');
    expect(screen.getByLabelText('Email subject')).toHaveValue('Keep my edition');
    expect(screen.getByRole('button', { name: /Dimensional.*Calm/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('supports opening the color guide directly and returning to the editor', async () => {
    window.history.replaceState(null, '', '#color-guide');
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Your newsletter, color by color.' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Email subject')).not.toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Newsletter editor' }));
    expect(screen.getByLabelText('Email subject')).toBeInTheDocument();
  });

  it('downloads reference files from either page without replacing an invalid current draft', async () => {
    const download = vi.spyOn(files, 'exportReference').mockImplementation(() => {});
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /Footer.*A thoughtful/ }));
    fireEvent.change(screen.getByLabelText('Footer URL'), { target: { value: 'javascript:unfinished' } });
    expect(screen.getByRole('button', { name: /Export to Outlook/ })).toBeDisabled();
    const references = within(screen.getByRole('group', { name: 'Generation reference downloads' }));
    await user.click(references.getByRole('button', { name: 'JSON Schema' }));
    expect(download).toHaveBeenLastCalledWith('schema');
    expect(screen.getByLabelText('Footer URL')).toHaveValue('javascript:unfinished');
    await user.click(screen.getByRole('link', { name: 'Color guide' }));
    await user.click(references.getByRole('button', { name: 'Example JSON' }));
    expect(download).toHaveBeenLastCalledWith('example');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Newsletter editor' }));
    expect(screen.getByLabelText('Footer URL')).toHaveValue('javascript:unfinished');
    expect(screen.getByRole('button', { name: /Export to Outlook/ })).toBeDisabled();
  });

  it('reports reference download failures without changing newsletter content', async () => {
    vi.spyOn(files, 'exportReference').mockImplementation(() => { throw new Error('Downloads blocked'); });
    const user = userEvent.setup();
    render(<App />);
    const subject = screen.getByLabelText('Email subject').getAttribute('value');
    await user.click(screen.getByRole('button', { name: 'JSON Schema' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Reference download failed. Downloads blocked');
    expect(screen.getByLabelText('Email subject')).toHaveValue(subject);
  });
});

describe('copying a message for Gmail', () => {
  afterEach(() => vi.unstubAllGlobals());

  function readBlob(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(blob);
    });
  }

  it('copies current rendered HTML and readable text, with success only after the clipboard write', async () => {
    const user = userEvent.setup();
    const payloads: Record<string, Blob>[] = [];
    vi.stubGlobal('isSecureContext', true);
    vi.stubGlobal('ClipboardItem', class {
      constructor(data: Record<string, Blob>) { payloads.push(data); }
    });
    let finish: (() => void) | undefined;
    const write = vi.spyOn(navigator.clipboard, 'write').mockImplementation(() => new Promise<void>(resolve => { finish = resolve; }));
    render(<App />);
    fireEvent.change(screen.getByLabelText('Email subject'), { target: { value: 'Separate subject only' } });
    await user.click(screen.getByRole('button', { name: /A note to our community/ }));
    fireEvent.change(screen.getByLabelText('Story text'), {
      target: { value: '**Latest news** and [read more](https://example.com/news).\n\n- First update\n- Second update' },
    });
    const expectedHtml = screen.getByTitle('Newsletter email preview').getAttribute('srcdoc');
    await user.click(screen.getByRole('button', { name: 'Copy message' }));
    expect(write).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledWith([expect.anything()]);
    expect(screen.getByRole('button', { name: 'Copying...' })).toBeDisabled();
    expect(screen.queryByText(/Message copied/)).not.toBeInTheDocument();
    expect(payloads).toHaveLength(1);
    const html = await readBlob(payloads[0]['text/html']);
    const text = await readBlob(payloads[0]['text/plain']);
    expect(html).toBe(expectedHtml);
    expect(html).toContain('<strong>Latest news</strong>');
    expect(html).toContain('href="https://example.com/news"');
    expect(new DOMParser().parseFromString(html, 'text/html').querySelector('li')?.textContent).toBe('First update');
    expect(html).toContain('<th');
    expect(html).not.toContain('Content editor');
    expect(text).toContain('Latest news');
    expect(text).toContain('https://example.com/news');
    expect(text).not.toMatch(/<strong>|\*\*|Separate subject only|Copy message/);
    if (!finish) throw new Error('Clipboard write did not start');
    finish();
    expect(await screen.findByText(/Message copied/)).toHaveTextContent('enter the subject and recipients separately');
    expect(screen.getByText(/Message copied/)).toHaveTextContent('omit embedded images');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it.each(['denied', 'unsupported', 'insecure'])('reports %s clipboard access and opens a manual fallback without losing edits', async mode => {
    const user = userEvent.setup();
    vi.stubGlobal('isSecureContext', mode !== 'insecure');
    vi.stubGlobal('ClipboardItem', mode === 'unsupported' ? undefined : class {});
    const write = vi.spyOn(navigator.clipboard, 'write').mockRejectedValue(new DOMException('Clipboard permission denied', 'NotAllowedError'));
    render(<App />);
    fireEvent.change(screen.getByLabelText('Email subject'), { target: { value: 'Keep my draft' } });
    const html = screen.getByTitle('Newsletter email preview').getAttribute('srcdoc');
    await user.click(screen.getByRole('button', { name: 'Copy message' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Copy message manually' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Copy failed.');
    expect(screen.queryByText(/Message copied/)).not.toBeInTheDocument();
    expect(write).toHaveBeenCalledTimes(mode === 'denied' ? 1 : 0);
    expect(dialog.getByTitle('Message for manual copying')).toHaveAttribute('srcdoc', html);
    fireEvent.click(dialog.getByText('Plain-text alternative'));
    const text = dialog.getByLabelText<HTMLTextAreaElement>('Plain-text message');
    expect(text).toHaveAttribute('readonly');
    expect(text.value).toContain(createSample().header.title);
    fireEvent.focus(text);
    expect(text.selectionStart).toBe(0);
    expect(text.selectionEnd).toBe(text.value.length);
    await user.click(dialog.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Email subject')).toHaveValue('Keep my draft');
    expect(screen.getByRole('button', { name: 'Copy message' })).toBeEnabled();
  });

  it('opens manual copying explicitly without attempting clipboard access', async () => {
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, 'write');
    render(<App />);
    await user.click(screen.getByText('Copy to Gmail', { exact: true }));
    await user.click(screen.getByRole('button', { name: 'Copy manually' }));
    expect(screen.getByRole('dialog')).toHaveAccessibleName('Copy message manually');
    expect(write).not.toHaveBeenCalled();
  });
});

describe('draft recovery', () => {
  it('does not overwrite a corrupt saved draft until recovery is explicitly resolved', async () => {
    localStorage.setItem(STORAGE_KEY, '{"version":99}');
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getByRole('alert')).toHaveTextContent('has not been overwritten');
    fireEvent.change(screen.getByLabelText('Email subject'), { target: { value: 'Unsaved edits' } });
    await new Promise(resolve => setTimeout(resolve, 600));
    expect(localStorage.getItem(STORAGE_KEY)).toBe('{"version":99}');
    await user.click(screen.getByRole('button', { name: 'Use current draft for autosave' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    expect(localStorage.getItem(STORAGE_KEY)).toBe('{"version":99}');
  });

  it('shows storage quota failures without dropping the editor content', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('Quota exceeded', 'QuotaExceededError'); });
    render(<App />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Autosave failed');
    expect(screen.getByLabelText('Email subject')).toHaveValue('The monthly edit | Team newsletter');
    expect(screen.getByRole('button', { name: 'Save JSON' })).toBeEnabled();
  });

  it('reports inaccessible browser storage explicitly', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new DOMException('Storage blocked', 'SecurityError'); });
    const state = readDraft();
    expect(state.recovery).toBe(true);
    expect(state.storageError).toContain('Storage blocked');
  });

  it('allows removal of saved header and footer images without changing the text', async () => {
    const doc = createSample();
    const image = {
      dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
      alt: 'Team photo', width: 1, height: 1,
    };
    doc.header.image = image;
    doc.footer.image = image;
    localStorage.setItem(STORAGE_KEY, serializeNewsletter(doc));
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /Header.*The opening/ }));
    expect(screen.getByLabelText('Header image alt text')).toHaveValue('Team photo');
    await user.click(screen.getByRole('button', { name: 'Remove header image' }));
    expect(screen.queryByLabelText('Header image alt text')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Newsletter title')).toHaveValue(doc.header.title);
    await user.click(screen.getByRole('button', { name: /Footer.*A thoughtful/ }));
    await user.click(screen.getByRole('button', { name: 'Remove footer image' }));
    expect(screen.getByLabelText('Team / organization')).toHaveValue(doc.footer.organization);
    expect(screen.getByTitle('Newsletter email preview').getAttribute('srcdoc')).not.toContain('data:image/');
  });
});
