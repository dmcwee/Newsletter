import { createSample, parseNewsletter, serializeNewsletter, type Newsletter } from './model';

export const STORAGE_KEY = 'newsletter-studio.draft.v1';
export type DraftState = { doc: Newsletter; storageError?: string; recovery: boolean };
export function readDraft(): DraftState {
  let saved: string | null;
  try { saved = localStorage.getItem(STORAGE_KEY); }
  catch (error) {
    return { doc: createSample(), recovery: true,
      storageError: `Browser storage could not be read. Use JSON export to keep your work. ${error instanceof Error ? error.message : String(error)}` };
  }
  if (!saved) return { doc: createSample(), recovery: false };
  try { return { doc: parseNewsletter(saved), recovery: false }; }
  catch (error) {
    return { doc: createSample(), recovery: true,
      storageError: `Your saved draft could not be opened and has not been overwritten. ${error instanceof Error ? error.message : String(error)}` };
  }
}
export function saveDraft(doc: Newsletter): void {
  localStorage.setItem(STORAGE_KEY, serializeNewsletter(doc));
}
