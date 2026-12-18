// One fetch wrapper: sends JSON, validates the response with zod, turns failures into readable ApiErrors.
import { z } from 'zod';

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

const NETWORK_MESSAGE = 'Cannot reach the server. Check the connection and try again.';

let onUnauthorized: () => void = () => {};
/** The app registers a handler that shows the login screen when any request answers 401. */
export function setUnauthorizedHandler(fn: () => void): void {
  onUnauthorized = fn;
}

function messageFor(status: number, serverMessage: string | undefined): string {
  if (serverMessage) return serverMessage;
  switch (status) {
    case 401:
      return 'A password is required.';
    case 403:
      return 'The server blocked this request. Open the app from its own address and try again.';
    case 404:
      return 'Not found. It may have been deleted.';
    case 415:
      return 'The server did not accept this request.';
    case 429:
      return 'Too many attempts. Wait a minute and try again.';
    case 503:
      return 'The server is not ready yet. Try again in a moment.';
    default:
      return `Request failed (${status}).`;
  }
}

export async function failure(res: Response): Promise<ApiError> {
  if (res.status === 401) onUnauthorized();
  let serverMessage: string | undefined;
  try {
    const body: unknown = await res.json();
    if (body && typeof body === 'object' && 'error' in body && typeof body.error === 'string') {
      serverMessage = body.error;
    }
  } catch {
    // not JSON
  }
  return new ApiError(res.status, messageFor(res.status, serverMessage));
}

export async function send(
  method: string,
  url: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<Response> {
  let res: Response;
  try {
    const init: RequestInit = { method, credentials: 'same-origin' };
    if (signal) init.signal = signal;
    if (body !== undefined) {
      init.headers = { 'Content-Type': 'application/json' };
      init.body = JSON.stringify(body);
    }
    res = await fetch(url, init);
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new ApiError(0, NETWORK_MESSAGE);
  }
  if (!res.ok) throw await failure(res);
  return res;
}

async function request<S extends z.ZodType>(
  method: string,
  url: string,
  schema: S,
  body?: unknown,
): Promise<z.infer<S>> {
  const res = await send(method, url, body);
  const data: unknown = await res.json();
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    console.error(`Unexpected response from ${method} ${url}`, parsed.error.issues);
    throw new ApiError(500, 'The server answered in a format this page does not understand.');
  }
  return parsed.data;
}

export const api = {
  get: <S extends z.ZodType>(url: string, schema: S) => request('GET', url, schema),
  post: <S extends z.ZodType>(url: string, schema: S, body: unknown) =>
    request('POST', url, schema, body),
  patch: <S extends z.ZodType>(url: string, schema: S, body: unknown) =>
    request('PATCH', url, schema, body),
  del: <S extends z.ZodType>(url: string, schema: S) => request('DELETE', url, schema),
};

export const chatUrl = (id: string, tail = ''): string =>
  `/api/chats/${encodeURIComponent(id)}${tail}`;
export const documentUrl = (chatId: string, idx: number, tail = ''): string =>
  chatUrl(chatId, `/messages/${idx}/document${tail}`);
