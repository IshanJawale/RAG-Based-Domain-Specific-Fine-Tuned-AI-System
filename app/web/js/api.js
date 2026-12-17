// Thin fetch wrapper. A 401 anywhere hands control to the password screen.

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

let onAuthRequired = () => {};
export function setAuthHandler(fn) { onAuthRequired = fn; }

const NETWORK_MESSAGE = 'Cannot reach the server. Check the connection and try again.';

async function failure(res) {
  if (res.status === 401) onAuthRequired();
  let message = `Request failed (${res.status}).`;
  try { message = (await res.json()).error || message; } catch { /* not JSON */ }
  return new ApiError(res.status, message);
}

async function request(method, url, body) {
  let res;
  try {
    res = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, NETWORK_MESSAGE);
  }
  if (!res.ok) throw await failure(res);
  return res.json();
}

export const api = {
  get: (url) => request('GET', url),
  post: (url, body) => request('POST', url, body),
  patch: (url, body) => request('PATCH', url, body),
  del: (url) => request('DELETE', url),
};

/** POST /api/ask and call onEvent for every NDJSON line as it arrives. */
export async function ask(body, onEvent) {
  let res;
  try {
    res = await fetch('/api/ask', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, NETWORK_MESSAGE);
  }
  if (!res.ok) throw await failure(res);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let nl;
      while ((nl = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (line) onEvent(JSON.parse(line));
      }
    }
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(0, 'The connection closed before the answer finished.');
  }
  if (buffer.trim()) onEvent(JSON.parse(buffer));
}
