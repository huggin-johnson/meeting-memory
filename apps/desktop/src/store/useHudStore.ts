import { create } from 'zustand';
import { HudSettings, DEFAULT_HUD_SETTINGS } from '@meeting-memory/shared';

interface HudState {
  collapsed: boolean;
  settings: HudSettings;
  showSettingsModal: boolean;
  showMeetingSetupModal: boolean;
  showDebugPanel: boolean;
  setCollapsed: (collapsed: boolean) => Promise<void>;
  toggleCollapsed: () => Promise<void>;
  updateSettings: (settings: Partial<HudSettings>) => Promise<void>;
  setShowSettingsModal: (show: boolean) => void;
  setShowMeetingSetupModal: (show: boolean) => void;
  setShowDebugPanel: (show: boolean) => void;
  initSettings: () => Promise<void>;
}

export const useHudStore = create<HudState>((set, get) => ({
  collapsed: false,
  settings: DEFAULT_HUD_SETTINGS,
  showSettingsModal: false,
  showMeetingSetupModal: false,
  showDebugPanel: false,

  setCollapsed: async (collapsed: boolean) => {
    set({ collapsed });
    if (typeof window !== 'undefined' && window.meetingMemory) {
      await window.meetingMemory.setCollapsed(collapsed);
    }
  },

  toggleCollapsed: async () => {
    const next = !get().collapsed;
    await get().setCollapsed(next);
  },

  updateSettings: async (partial: Partial<HudSettings>) => {
    const nextSettings = { ...get().settings, ...partial };
    set({ settings: nextSettings });
    if (typeof window !== 'undefined' && window.meetingMemory) {
      const updated = await window.meetingMemory.updateSettings(partial);
      set({ settings: updated });
    }
  },

  setShowSettingsModal: (show: boolean) => set({ showSettingsModal: show }),

  setShowMeetingSetupModal: (show: boolean) => set({ showMeetingSetupModal: show }),

  setShowDebugPanel: (show: boolean) => set({ showDebugPanel: show }),

  initSettings: async () => {
    if (typeof window !== 'undefined' && window.meetingMemory) {
      try {
        const settings = await window.meetingMemory.getSettings();
        set({ settings, collapsed: settings.collapsed });
      } catch {
        // Fallback to defaults
      }
    }
  },
}));
