import { create } from 'zustand';

interface UiState {
  /** Phone-width menu */
  navOpen: boolean;
  settingsOpen: boolean;
  settingsFocus: 'model' | null;
  phoneOpen: boolean;
  loginRequired: boolean;
  /** Chats hidden while their delete is waiting out the undo window */
  pendingDeletes: string[];
  setNavOpen: (open: boolean) => void;
  openSettings: (focus?: 'model') => void;
  closeSettings: () => void;
  setPhoneOpen: (open: boolean) => void;
  setLoginRequired: (required: boolean) => void;
  hideChat: (id: string) => void;
  unhideChat: (id: string) => void;
}

export const useUi = create<UiState>((set) => ({
  navOpen: false,
  settingsOpen: false,
  settingsFocus: null,
  phoneOpen: false,
  loginRequired: false,
  pendingDeletes: [],
  setNavOpen: (navOpen) => set({ navOpen }),
  openSettings: (focus) => set({ settingsOpen: true, settingsFocus: focus ?? null }),
  closeSettings: () => set({ settingsOpen: false, settingsFocus: null }),
  setPhoneOpen: (phoneOpen) => set({ phoneOpen }),
  setLoginRequired: (loginRequired) => set({ loginRequired }),
  hideChat: (id) => set((s) => ({ pendingDeletes: [...s.pendingDeletes, id] })),
  unhideChat: (id) => set((s) => ({ pendingDeletes: s.pendingDeletes.filter((x) => x !== id) })),
}));
