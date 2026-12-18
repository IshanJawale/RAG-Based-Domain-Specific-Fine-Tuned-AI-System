import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './client';
import { askStream, LineBuffer, parseEvent, parseNdjson } from './stream';
import type { AskEvent, AskRequest } from './types';
import { answer, ndjson } from '../test/fixtures';

const request: AskRequest = {
  chat_id: null,
  question: 'What is bail?',
  settings: {
    model: 'm',
    use_web: false,
    enable_agent: true,
    use_context: true,
    top_k_retrieval: 20,
    top_k_rerank: 5,
  },
};

function streamOf(chunks: string[]): ReadableStream<Uint8Array> {
  const enc = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const c of chunks) controller.enqueue(enc.encode(c));
      controller.close();
    },
  });
}

afterEach(() => vi.unstubAllGlobals());

describe('LineBuffer', () => {
  it('keeps an unfinished line until its newline arrives', () => {
    const buf = new LineBuffer();
    expect(buf.push('{"a":1}\n{"b"')).toEqual(['{"a":1}']);
    expect(buf.push(':2}\n')).toEqual(['{"b":2}']);
    expect(buf.flush()).toEqual([]);
  });

  it('flushes a last line that has no newline and skips blank lines', () => {
    const buf = new LineBuffer();
    expect(buf.push('\n\n{"a":1}')).toEqual([]);
    expect(buf.flush()).toEqual(['{"a":1}']);
  });
});

describe('parseNdjson', () => {
  it('parses every event type of /api/ask', () => {
    const events = parseNdjson(
      ndjson([
        { type: 'chat', chat: { id: 'abc', title: 'New chat' } },
        { type: 'step', label: 'Analysing query intent' },
        { type: 'phase', label: 'Drafting the document with the legal agent' },
        { type: 'token', text: 'Anticipatory ' },
        { type: 'replace', text: 'Replaced' },
        { type: 'error', message: 'The model server did not respond.' },
        { type: 'done', message: answer },
      ]),
    );
    expect(events.map((e) => e.type)).toEqual([
      'chat',
      'step',
      'phase',
      'token',
      'replace',
      'error',
      'done',
    ]);
    const done = events[6];
    expect(done?.type === 'done' && done.message.sources?.length).toBe(2);
  });

  it('fails loudly on an unknown event or broken JSON', () => {
    expect(() => parseEvent('{"type":"mystery"}')).toThrow(ApiError);
    expect(() => parseEvent('{"type":"token"}')).toThrow(ApiError);
    expect(() => parseEvent('not json')).toThrow(/broken answer stream/);
  });
});

describe('askStream', () => {
  it('yields events across chunk boundaries, even in the middle of a line', async () => {
    const body = ndjson([
      { type: 'step', label: 'one' },
      { type: 'token', text: 'Hello' },
      { type: 'token', text: ' world' },
    ]);
    const cut = body.indexOf('Hello') + 3;
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () => new Response(streamOf([body.slice(0, cut), body.slice(cut)]), { status: 200 }),
      ),
    );
    const seen: AskEvent[] = [];
    for await (const ev of askStream(request, new AbortController().signal)) seen.push(ev);
    expect(seen).toHaveLength(3);
    expect(
      seen.filter((e) => e.type === 'token').map((e) => (e.type === 'token' ? e.text : '')),
    ).toEqual(['Hello', ' world']);
  });

  it('turns an HTTP error into a readable ApiError', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: 'Type a question first.' }), { status: 400 }),
      ),
    );
    await expect(async () => {
      for await (const ev of askStream(request, new AbortController().signal)) void ev;
    }).rejects.toMatchObject({ status: 400, message: 'Type a question first.' });
  });

  it('ends quietly when the request is aborted (Stop)', async () => {
    const controller = new AbortController();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => {
        const stream = new ReadableStream<Uint8Array>({
          start(c) {
            c.enqueue(new TextEncoder().encode(ndjson([{ type: 'token', text: 'x' }])));
            init.signal?.addEventListener('abort', () =>
              c.error(new DOMException('aborted', 'AbortError')),
            );
          },
        });
        return new Response(stream, { status: 200 });
      }),
    );
    const seen: AskEvent[] = [];
    for await (const ev of askStream(request, controller.signal)) {
      seen.push(ev);
      controller.abort();
    }
    expect(seen).toHaveLength(1);
  });
});
