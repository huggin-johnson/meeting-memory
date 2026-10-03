import React, { useEffect } from 'react';
import { HudHeader } from './components/HudHeader';
import { AgendaTracker } from './components/AgendaTracker';
import { ActiveThoughtCue } from './components/ActiveThoughtCue';
import { SettingsModal } from './components/SettingsModal';
import { DebugPanel } from './components/DebugPanel';
import { MeetingSetupModal } from './components/MeetingSetupModal';
import { EndMeetingModal } from './components/EndMeetingModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useHudStore } from './store/useHudStore';
import { useMeetingStore } from './store/useMeetingStore';
import { ChevronDown, AlertCircle, X } from 'lucide-react';

export const App: React.FC = () => {
  const {
    collapsed,
    toggleCollapsed,
    initSettings,
    settings,
    showMeetingSetupModal,
    setShowMeetingSetupModal,
  } = useHudStore();
  const { initSession, state, currentTurn, micError, dismissMicError, toggleMicrophone } =
    useMeetingStore();

  useEffect(() => {
    initSettings();
    initSession();
  }, [initSettings, initSession]);

  return (
    <ErrorBoundary>
      <div
        className="relative w-screen h-screen overflow-hidden p-1.5 transition-opacity duration-200"
        style={{ opacity: settings.opacity }}
      >
        {collapsed ? (
          // Compact Pill Mode
          <div
            onClick={toggleCollapsed}
            className="app-drag-region h-12 hud-glass-panel rounded-full flex items-center justify-between px-3.5 cursor-pointer hover:bg-slate-900/90 transition shadow-lg border border-white/10"
          >
            <div className="flex items-center space-x-2">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              <span className="text-[11px] font-semibold tracking-wider text-slate-200">
                {state.title}
              </span>
            </div>
            <div className="app-no-drag flex items-center space-x-1 text-slate-400">
              <ChevronDown className="w-4 h-4" />
            </div>
          </div>
        ) : (
          // Full HUD Panel Mode
          <div className="hud-glass-panel rounded-xl h-full flex flex-col overflow-hidden">
            <HudHeader />
            <main className="flex-1 overflow-y-auto">
              {micError && (
                <div
                  role="alert"
                  className="mx-3 mt-2 px-3 py-2 bg-rose-950/80 border border-rose-500/50 rounded-lg flex items-center justify-between text-xs text-rose-200 animate-in fade-in"
                >
                  <div className="flex items-center space-x-2 truncate mr-2">
                    <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0" />
                    <span className="truncate">{micError}</span>
                  </div>
                  <div className="flex items-center space-x-1 flex-shrink-0">
                    <button
                      onClick={toggleMicrophone}
                      className="px-2 py-0.5 bg-rose-500/30 hover:bg-rose-500/50 rounded text-[10px] text-rose-200 font-medium transition"
                    >
                      Retry
                    </button>
                    <button onClick={dismissMicError} className="p-0.5 hover:text-white transition">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
              {currentTurn && (
                <div className="mx-3 mt-2 px-2.5 py-1.5 bg-slate-900/90 border border-sky-500/40 rounded-lg flex items-center space-x-2 text-xs animate-in fade-in slide-in-from-top-1">
                  <span className="relative flex h-2 w-2 flex-shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-sky-500"></span>
                  </span>
                  <span className="text-[10px] font-bold text-sky-400 uppercase tracking-wider flex-shrink-0">
                    You:
                  </span>
                  <span className="text-slate-100 italic truncate font-medium">
                    &ldquo;{currentTurn.text}&rdquo;
                  </span>
                  {!currentTurn.isFinal && (
                    <span className="text-sky-400 animate-pulse font-bold">...</span>
                  )}
                </div>
              )}
              <ActiveThoughtCue />
              <AgendaTracker />
            </main>
            <SettingsModal />
            <DebugPanel />
            <MeetingSetupModal
              isOpen={showMeetingSetupModal}
              onClose={() => setShowMeetingSetupModal(false)}
            />
          </div>
        )}
        <EndMeetingModal />
      </div>
    </ErrorBoundary>
  );
};
