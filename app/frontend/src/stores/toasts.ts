// Toasts live outside React so a timer (the delete-undo window) survives route changes.
import { create } from 'zustand';

export interface Toast {
  id: number;
  text: string;
  action?: { label: string; run: () => void };
}

interface ToastState {
  toasts: Toast[];
  dismiss: (id: number) => void;
}

export const useToasts = create<ToastState>((set) => ({
  toasts: [],
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

let seq = 0;

/** Show a toast. `onExpire` runs when it times out without the action being used. Returns its id. */
export function toast(
  text: string,
  opts: { action?: Toast['action']; ms?: number; onExpire?: () => void } = {},
): number {
  const id = ++seq;
  const entry: Toast = { id, text, ...(opts.action ? { action: opts.action } : {}) };
  useToasts.setState((s) => ({ toasts: [...s.toasts, entry] }));
  setTimeout(() => {
    const still = useToasts.getState().toasts.some((t) => t.id === id);
    useToasts.getState().dismiss(id);
    if (still) opts.onExpire?.();
  }, opts.ms ?? 4000);
  return id;
}
