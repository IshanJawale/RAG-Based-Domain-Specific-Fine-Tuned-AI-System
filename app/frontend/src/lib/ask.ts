// Runs one question end to end: streams the NDJSON events into the streams store (one batched update per
// animation frame), then folds the finished answer into the TanStack Query cache.
import { askStream } from '../api/stream';
import { api, chatUrl, ApiError } from '../api/client';
import { ChatSchema, type AskSettings, type Chat, type Message } from '../api/types';
import { keys, queryClient } from './queryClient';
import { NEW_KEY, useStreams } from '../stores/streams';

export interface AskOptions {
  chatId: string | null;
  question: string;
  settings: AskSettings;
  /** The server created a chat for this question; the caller may move the URL to it. */
  onChatCreated?: (id: string) => void;
}

const nowSeconds = () => Date.now() / 1000;

function appendMessages(chatId: string, add: Message[]): void {
  queryClient.setQueryData<Chat>(keys.chat(chatId), (chat) =>
    chat ? { ...chat, messages: [...chat.messages, ...add] } : chat,
  );
}

async function waitForSavedAnswer(chatId: string, expected: number): Promise<void> {
  // After Stop the server saves the partial answer a moment later: poll until it is there.
  for (let i = 0; i < 16; i++) {
    await new Promise((r) => setTimeout(r, 600));
    try {
      const chat = await api.get(chatUrl(chatId), ChatSchema);
      if (chat.messages.length >= expected) {
        queryClient.setQueryData(keys.chat(chatId), chat);
        return;
      }
    } catch {
      return;
    }
  }
  await queryClient.invalidateQueries({ queryKey: keys.chat(chatId) });
}

export async function startAsk(opts: AskOptions): Promise<void> {
  const streams = useStreams.getState();
  if (Object.values(streams.streams).some((s) => s.status !== 'error')) return;

  let key = opts.chatId ?? NEW_KEY;
  const question = opts.question.trim();
  const baseCount = opts.chatId
    ? (queryClient.getQueryData<Chat>(keys.chat(opts.chatId))?.messages.length ?? 0)
    : 0;
  const controller = new AbortController();
  const startedAt = Date.now();
  streams.put(key, {
    question,
    baseCount,
    steps: [],
    text: '',
    startedAt,
    firstTokenAt: null,
    status: 'running',
    error: null,
    controller,
  });

  let text = '';
  let frame = 0;
  let createdId: string | null = opts.chatId;
  let final: Message | null = null;
  let failure: string | null = null;

  const flush = () => {
    frame = 0;
    useStreams.getState().patch(key, { text });
  };
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(flush);
  };

  try {
    for await (const ev of askStream(
      { chat_id: opts.chatId, question, settings: opts.settings },
      controller.signal,
    )) {
      const s = useStreams.getState();
      switch (ev.type) {
        case 'chat': {
          createdId = ev.chat.id;
          s.rekey(key, ev.chat.id);
          key = ev.chat.id;
          const now = nowSeconds();
          queryClient.setQueryData<Chat>(keys.chat(ev.chat.id), {
            id: ev.chat.id,
            title: ev.chat.title,
            updated: now,
            label: 'Today',
            group: 'Today',
            messages: [],
          });
          void queryClient.invalidateQueries({ queryKey: keys.chats });
          opts.onChatCreated?.(ev.chat.id);
          break;
        }
        case 'step':
        case 'phase': {
          const current = s.streams[key];
          if (current)
            s.patch(key, { steps: [...current.steps, { label: ev.label, at: Date.now() }] });
          break;
        }
        case 'token':
          text += ev.text;
          if (s.streams[key]?.firstTokenAt == null) s.patch(key, { firstTokenAt: Date.now() });
          schedule();
          break;
        case 'replace':
          text = ev.text;
          if (s.streams[key]?.firstTokenAt == null) s.patch(key, { firstTokenAt: Date.now() });
          flush();
          break;
        case 'error':
          failure = ev.message;
          break;
        case 'done':
          final = ev.message;
          break;
      }
    }
  } catch (e) {
    if (!(e instanceof DOMException && e.name === 'AbortError') && !controller.signal.aborted) {
      failure = e instanceof ApiError ? e.message : 'Something went wrong. Try again.';
    }
  }
  if (frame) cancelAnimationFrame(frame);
  const store = useStreams.getState();
  const stream = store.streams[key];
  const seconds = (Date.now() - startedAt) / 1000;

  if (final && createdId) {
    const idx = baseCount + 1;
    store.addResearched(`${createdId}:${idx}`, {
      steps: stream?.steps.map((s) => s.label) ?? [],
      seconds,
    });
    appendMessages(createdId, [{ role: 'user', content: question, ts: nowSeconds() }, final]);
    store.remove(key);
    void queryClient.invalidateQueries({ queryKey: keys.chats });
    return;
  }
  if (controller.signal.aborted) {
    store.patch(key, { text, status: 'stopping' });
    if (createdId) {
      appendMessages(createdId, [{ role: 'user', content: question, ts: nowSeconds() }]);
      // the user message is saved by the server before streaming starts; the answer follows
      await waitForSavedAnswer(createdId, baseCount + 2);
    }
    useStreams.getState().remove(key);
    void queryClient.invalidateQueries({ queryKey: keys.chats });
    return;
  }
  store.patch(key, { text, status: 'error', error: failure ?? 'Something went wrong. Try again.' });
  if (createdId) void queryClient.invalidateQueries({ queryKey: keys.chat(createdId) });
}

export function stopAsk(key: string): void {
  useStreams.getState().streams[key]?.controller.abort();
}

export function dismissStream(key: string): void {
  useStreams.getState().remove(key);
}
