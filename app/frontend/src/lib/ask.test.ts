import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Chat } from '../api/types';
import { answer, ndjson, status } from '../test/fixtures';
import { startAsk, stopAsk } from './ask';
import { keys, queryClient } from './queryClient';
import { NEW_KEY, useStreams } from '../stores/streams';

const settings = {
  model: 'm',
  use_web: false,
  enable_agent: true,
  use_context: true,
  top_k_retrieval: 20,
  top_k_rerank: 5,
};

function gated(events: object[]) {
  // a stream that releases its lines one at a time, so the test can look at the store in between
  const enc = new TextEncoder();
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({ start: (c) => (controller = c) });
  return {
    body,
    push: (i: number) => controller.enqueue(enc.encode(ndjson([events[i] ?? {}]))),
    end: () => controller.close(),
  };
}

beforeEach(() => {
  queryClient.clear();
  queryClient.setQueryData(keys.status, status);
  useStreams.setState({ streams: {}, researched: {} });
  vi.stubGlobal(
    'requestAnimationFrame',
    (cb: FrameRequestCallback) => setTimeout(() => cb(0), 0) as unknown as number,
  );
  vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
});
afterEach(() => vi.unstubAllGlobals());

const tick = () => new Promise((r) => setTimeout(r, 10));

describe('startAsk', () => {
  it('keeps the growing answer under the chat id and folds it into the cache when done', async () => {
    const events = [
      { type: 'chat', chat: { id: 'c1', title: 'What is bail?' } },
      { type: 'step', label: 'Analysing query intent' },
      { type: 'token', text: 'Bail is ' },
      { type: 'token', text: 'release.' },
      { type: 'done', message: { ...answer, content: 'Bail is release.' } },
    ];
    const g = gated(events);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(g.body, { status: 200 })),
    );
    const created = vi.fn();
    const run = startAsk({
      chatId: null,
      question: 'What is bail?',
      settings,
      onChatCreated: created,
    });

    expect(useStreams.getState().streams[NEW_KEY]?.status).toBe('running');
    g.push(0);
    await tick();
    expect(created).toHaveBeenCalledWith('c1');
    expect(useStreams.getState().streams[NEW_KEY]).toBeUndefined();
    expect(useStreams.getState().streams['c1']?.question).toBe('What is bail?');

    g.push(1);
    g.push(2);
    g.push(3);
    await tick();
    const mid = useStreams.getState().streams['c1'];
    expect(mid?.text).toBe('Bail is release.');
    expect(mid?.steps.map((s) => s.label)).toEqual(['Analysing query intent']);

    g.push(4);
    g.end();
    await run;
    expect(useStreams.getState().streams['c1']).toBeUndefined();
    const chat = queryClient.getQueryData<Chat>(keys.chat('c1'));
    expect(chat?.messages.map((m) => m.role)).toEqual(['user', 'assistant']);
    expect(useStreams.getState().researched['c1:1']?.steps).toEqual(['Analysing query intent']);
  });

  it('refuses a second question while one is being answered', async () => {
    const g = gated([]);
    const fetchMock = vi.fn(async () => new Response(g.body, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const first = startAsk({ chatId: 'c1', question: 'one', settings });
    await startAsk({ chatId: 'c2', question: 'two', settings });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    stopAsk('c1');
    g.end();
    await first;
  });

  it('shows the failure and keeps the question when the request fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({ error: 'The search index is still loading. Try again in a moment.' }),
            { status: 503 },
          ),
      ),
    );
    await startAsk({ chatId: null, question: 'hello', settings });
    const s = useStreams.getState().streams[NEW_KEY];
    expect(s?.status).toBe('error');
    expect(s?.error).toMatch(/still loading/);
    expect(s?.question).toBe('hello');
  });
});
