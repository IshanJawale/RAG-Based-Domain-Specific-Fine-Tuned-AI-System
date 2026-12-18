// Answers that are being written, keyed by chat id ('new' until the server has created the chat), so
// switching chats mid-answer and coming back shows the answer still growing.
import { create } from 'zustand';

export const NEW_KEY = 'new';

export type StreamStatus = 'running' | 'stopping' | 'error';

export interface Step {
  label: string;
  at: number;
}

export interface StreamState {
  question: string;
  baseCount: number;
  steps: Step[];
  text: string;
  startedAt: number;
  firstTokenAt: number | null;
  status: StreamStatus;
  error: string | null;
  controller: AbortController;
}

export interface Researched {
  steps: string[];
  seconds: number;
}

interface StreamsState {
  streams: Record<string, StreamState>;
  /** "How this was answered" details kept for answers written in this session, keyed `${chatId}:${idx}` */
  researched: Record<string, Researched>;
  put: (key: string, stream: StreamState) => void;
  patch: (key: string, patch: Partial<StreamState>) => void;
  rekey: (from: string, to: string) => void;
  remove: (key: string) => void;
  addResearched: (key: string, info: Researched) => void;
}

export const useStreams = create<StreamsState>((set) => ({
  streams: {},
  researched: {},
  put: (key, stream) => set((s) => ({ streams: { ...s.streams, [key]: stream } })),
  patch: (key, patch) =>
    set((s) => {
      const current = s.streams[key];
      return current ? { streams: { ...s.streams, [key]: { ...current, ...patch } } } : s;
    }),
  rekey: (from, to) =>
    set((s) => {
      const current = s.streams[from];
      if (!current) return s;
      const { [from]: _moved, ...rest } = s.streams;
      return { streams: { ...rest, [to]: current } };
    }),
  remove: (key) =>
    set((s) => {
      const { [key]: _gone, ...rest } = s.streams;
      return { streams: rest };
    }),
  addResearched: (key, info) => set((s) => ({ researched: { ...s.researched, [key]: info } })),
}));

/** True while an answer is being written or stopped: the server writes one answer at a time. */
export const selectBusy = (s: StreamsState): boolean =>
  Object.values(s.streams).some((x) => x.status !== 'error');
