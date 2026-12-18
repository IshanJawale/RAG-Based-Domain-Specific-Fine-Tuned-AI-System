// Answer options, saved in this browser. The model and web-search flags are reconciled with /api/status.
import { create } from 'zustand';
import type { AskSettings, Status } from '../api/types';

const KEY = 'seva-settings';

export interface StoredSettings {
  model: string | null;
  use_web: boolean;
  enable_agent: boolean;
  use_context: boolean;
  top_k_retrieval: number;
  top_k_rerank: number;
  show_sources: boolean;
  show_routing: boolean;
}

export const DEFAULT_SETTINGS: StoredSettings = {
  model: null,
  use_web: true,
  enable_agent: true,
  use_context: true,
  top_k_retrieval: 20,
  top_k_rerank: 5,
  show_sources: true,
  show_routing: true,
};

function load(): StoredSettings {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (raw && typeof raw === 'object')
      return { ...DEFAULT_SETTINGS, ...(raw as Partial<StoredSettings>) };
  } catch {
    // first run or blocked storage
  }
  return { ...DEFAULT_SETTINGS };
}

interface SettingsState extends StoredSettings {
  set: (patch: Partial<StoredSettings>) => void;
}

export const useSettings = create<SettingsState>((set, get) => ({
  ...load(),
  set: (patch) => {
    set(patch);
    const { set: _set, ...stored } = get();
    try {
      localStorage.setItem(KEY, JSON.stringify(stored));
    } catch {
      // storage blocked: the settings last for this session only
    }
  },
}));

/** The settings as they apply, given what the server offers. */
export function effectiveSettings(
  s: StoredSettings,
  status: Status | undefined,
): StoredSettings & { model: string } {
  const models = status?.models ?? [];
  const model =
    s.model && models.includes(s.model) ? s.model : (status?.default_model ?? s.model ?? '');
  return { ...s, model, use_web: status?.web_search_available === false ? false : s.use_web };
}

export function toAskSettings(s: StoredSettings & { model: string }): AskSettings {
  return {
    model: s.model,
    use_web: s.use_web,
    enable_agent: s.enable_agent,
    use_context: s.use_context,
    top_k_retrieval: s.top_k_retrieval,
    top_k_rerank: s.top_k_rerank,
  };
}
