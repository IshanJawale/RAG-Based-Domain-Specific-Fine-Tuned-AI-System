// POST /api/ask streams newline-delimited JSON. `parseNdjson` is the pure line parser; `askStream` is the
// async generator the app consumes. Aborting the signal (the Stop button) ends the generator quietly.
import { ApiError, send } from './client';
import { AskEventSchema, type AskEvent, type AskRequest } from './types';

/** Feed chunks in, get complete lines out. Keeps the unfinished tail between calls. */
export class LineBuffer {
  private tail = '';

  push(chunk: string): string[] {
    this.tail += chunk;
    const parts = this.tail.split('\n');
    this.tail = parts.pop() ?? '';
    return parts.map((p) => p.trim()).filter(Boolean);
  }

  flush(): string[] {
    const rest = this.tail.trim();
    this.tail = '';
    return rest ? [rest] : [];
  }
}

export function parseEvent(line: string): AskEvent {
  let raw: unknown;
  try {
    raw = JSON.parse(line);
  } catch {
    throw new ApiError(0, 'The server sent a broken answer stream.');
  }
  const parsed = AskEventSchema.safeParse(raw);
  if (!parsed.success) {
    console.error('Unexpected stream event', line, parsed.error.issues);
    throw new ApiError(0, 'The server sent an event this page does not understand.');
  }
  return parsed.data;
}

/** Parse a whole NDJSON text at once (used by tests). */
export function parseNdjson(text: string): AskEvent[] {
  const buf = new LineBuffer();
  return [...buf.push(text), ...buf.flush()].map(parseEvent);
}

export async function* askStream(body: AskRequest, signal: AbortSignal): AsyncGenerator<AskEvent> {
  const res = await send('POST', '/api/ask', body, signal);
  if (!res.body) throw new ApiError(0, 'The server sent no answer.');
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  const lines = new LineBuffer();
  try {
    for (;;) {
      let chunk: ReadableStreamReadResult<Uint8Array>;
      try {
        chunk = await reader.read();
      } catch (e) {
        if (signal.aborted) return;
        if (e instanceof ApiError) throw e;
        throw new ApiError(0, 'The connection closed before the answer finished.');
      }
      if (chunk.done) break;
      for (const line of lines.push(decoder.decode(chunk.value, { stream: true }))) {
        yield parseEvent(line);
      }
    }
    for (const line of lines.flush()) yield parseEvent(line);
  } finally {
    reader.cancel().catch(() => {});
  }
}
