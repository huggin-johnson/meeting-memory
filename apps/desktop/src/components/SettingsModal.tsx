import React from 'react';
import { X, ShieldCheck, Pin, Eye, Trash2, Command } from 'lucide-react';
import { useHudStore } from '../store/useHudStore';
import { useMeetingStore } from '../store/useMeetingStore';

export const SettingsModal: React.FC = () => {
  const { settings, updateSettings, showSettingsModal, setShowSettingsModal } = useHudStore();
  const { discardSession } = useMeetingStore();

  if (!showSettingsModal) {
    return null;
  }

  return (
    <div className="absolute inset-0 z-50 bg-black/70 backdrop-blur-md p-4 flex flex-col justify-between animate-in fade-in zoom-in-95 duration-200">
      <div>
        <div className="flex items-center justify-between pb-2 border-b border-white/10">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">
            HUD Settings & Privacy
          </h2>
          <button
            onClick={() => setShowSettingsModal(false)}
            className="p-1 rounded text-slate-400 hover:text-white transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-3 space-y-3 text-xs">
          {/* Always on top */}
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2 text-slate-200">
              <Pin className="w-3.5 h-3.5 text-sky-400" />
              <span>Always on Top</span>
            </div>
            <input
              type="checkbox"
              checked={settings.alwaysOnTop}
              onChange={(e) => updateSettings({ alwaysOnTop: e.target.checked })}
              className="accent-sky-500 cursor-pointer"
            />
          </div>

          {/* Screen Share Privacy (WDA_EXCLUDEFROMCAPTURE) */}
          <div className="flex items-center justify-between">
            <div className="flex items-start space-x-2 text-slate-200">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 mt-0.5 flex-shrink-0" />
              <div>
                <span>Screen-Share Protection</span>
                <p className="text-[10px] text-slate-400">
                  Hides HUD during Windows screen shares (WDA_EXCLUDEFROMCAPTURE).
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.captureProtection}
              onChange={(e) => updateSettings({ captureProtection: e.target.checked })}
              className="accent-emerald-500 cursor-pointer mt-0.5"
            />
          </div>

          {/* Opacity slider */}
          <div>
            <div className="flex items-center justify-between text-slate-200 mb-1">
              <div className="flex items-center space-x-2">
                <Eye className="w-3.5 h-3.5 text-amber-400" />
                <span>HUD Opacity</span>
              </div>
              <span className="font-mono text-[10px] text-slate-400">
                {Math.round(settings.opacity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min="0.3"
              max="1.0"
              step="0.05"
              value={settings.opacity}
              onChange={(e) => updateSettings({ opacity: parseFloat(e.target.value) })}
              className="w-full h-1 bg-white/20 rounded-lg appearance-none cursor-pointer accent-sky-500"
            />
          </div>

          {/* Fallback Shortcut */}
          <div className="pt-2 border-t border-white/10 flex items-center justify-between text-slate-300">
            <div className="flex items-center space-x-2">
              <Command className="w-3.5 h-3.5 text-slate-400" />
              <span>Manual Cue Shortcut</span>
            </div>
            <kbd className="px-1.5 py-0.5 text-[10px] bg-white/10 rounded border border-white/10 font-mono text-slate-200">
              Ctrl + Space
            </kbd>
          </div>
        </div>
      </div>

      {/* Ephemeral Wipe / Discard */}
      <div className="pt-3 border-t border-white/10">
        <button
          onClick={async () => {
            await discardSession();
            setShowSettingsModal(false);
          }}
          className="w-full flex items-center justify-center space-x-2 py-1.5 px-3 bg-red-500/20 hover:bg-red-500/30 text-red-300 border border-red-500/30 rounded text-xs transition"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Discard Live Session Data Now</span>
        </button>
        <p className="mt-1.5 text-[9px] text-center text-slate-500">
          Ephemeral by default: live audio & transcripts are destroyed.
        </p>
      </div>
    </div>
  );
};
