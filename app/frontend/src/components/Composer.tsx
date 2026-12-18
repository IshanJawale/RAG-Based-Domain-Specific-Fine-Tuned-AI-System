import { ArrowUp, Square } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { loadDraft, saveDraft } from '../lib/drafts';
import { ModelChip } from './ModelChip';

export const MAX_QUESTION = 4000;

interface Props {
  /** Chat id, or 'new': keys the unsent text in localStorage */
  draftKey: string;
  /** This chat is producing an answer: Send becomes Stop */
  streaming: boolean;
  /** Another chat is producing an answer, or the index is not ready: sending is off */
  blocked?: string | null;
  onSend: (text: string) => void;
  onStop: () => void;
  /** Text to put into the box (a clicked suggestion) */
  prefill?: { text: string; nonce: number } | null;
  focusOnMount?: boolean;
}

export function Composer({
  draftKey,
  streaming,
  blocked,
  onSend,
  onStop,
  prefill,
  focusOnMount,
}: Props) {
  const [text, setText] = useState(() => loadDraft(draftKey));
  const ref = useRef<HTMLTextAreaElement>(null);
  const [prevKey, setPrevKey] = useState(draftKey);
  if (prevKey !== draftKey) {
    // another chat: bring back what was typed there
    setPrevKey(draftKey);
    setText(loadDraft(draftKey));
  }
  const [prevPrefill, setPrevPrefill] = useState(prefill);
  if (prefill && prefill !== prevPrefill) {
    setPrevPrefill(prefill);
    setText(prefill.text);
  }

  const resize = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, []);
  useLayoutEffect(resize, [text, resize]);

  useEffect(() => {
    if (focusOnMount) ref.current?.focus();
  }, [focusOnMount, draftKey]);

  // Ctrl+/ focuses the box from anywhere
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        e.preventDefault();
        ref.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  function change(value: string) {
    setText(value);
    saveDraft(draftKey, value);
  }

  const canSend = text.trim().length > 0 && !streaming && !blocked;

  function submit() {
    if (!canSend) return;
    const q = text.trim();
    setText('');
    saveDraft(draftKey, '');
    onSend(q);
    requestAnimationFrame(() => ref.current?.focus());
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  }

  return (
    <form
      className="composer"
      autoComplete="off"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <label htmlFor="composer-input" className="sr-only">
        Your question
      </label>
      <textarea
        id="composer-input"
        ref={ref}
        rows={1}
        maxLength={MAX_QUESTION}
        placeholder="Ask a question or request a draft"
        value={text}
        onChange={(e) => change(e.target.value)}
        onKeyDown={onKeyDown}
      />
      <div className="composer__row">
        <ModelChip />
        <span className="composer__hint">
          {blocked ?? 'Enter to send, Shift+Enter for a new line'}
        </span>
        {streaming ? (
          <button
            type="button"
            className="send send--stop"
            aria-label="Stop generating"
            onClick={onStop}
          >
            <Square size={16} fill="currentColor" aria-hidden="true" />
          </button>
        ) : (
          <button type="submit" className="send" aria-label="Send question" disabled={!canSend}>
            <ArrowUp size={20} aria-hidden="true" />
          </button>
        )}
      </div>
    </form>
  );
}
