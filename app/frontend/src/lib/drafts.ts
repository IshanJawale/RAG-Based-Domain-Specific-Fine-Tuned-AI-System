// Unsent composer text, kept per chat so switching chats or refreshing never loses a long question.
const prefix = 'seva-draft:';

export function loadDraft(key: string): string {
  try {
    return localStorage.getItem(prefix + key) ?? '';
  } catch {
    return '';
  }
}

export function saveDraft(key: string, text: string): void {
  try {
    if (text) localStorage.setItem(prefix + key, text);
    else localStorage.removeItem(prefix + key);
  } catch {
    // storage blocked
  }
}
