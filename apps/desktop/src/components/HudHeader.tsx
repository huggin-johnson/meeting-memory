import React from 'react';
import {
  ChevronUp,
  ChevronDown,
  Settings,
  Terminal,
  X,
  Minus,
  Sparkles,
  BookOpen,
  Mic,
  MicOff,
  Play,
  PhoneOff,
  ShieldCheck,
} from 'lucide-react';
import { useHudStore } from '../store/useHudStore';
import { useMeetingStore } from '../store/useMeetingStore';

export const HudHeader: React.FC = () => {
  const {
    collapsed,
    toggleCollapsed,
    showSettingsModal,
    setShowSettingsModal,
    setShowMeetingSetupModal,
    showDebugPanel,
    setShowDebugPanel,
  } = useHudStore();

  const {
    state,
    isMicActive,
    toggleMicrophone,
    simulateFumbleScenario,
    triggerManualFallback,
    stopMeeting,
  } = useMeetingStore();

  const handleMinimize = () => {
    if (typeof window !== 'undefined' && window.meetingMemory) {
      window.meetingMemory.minimizeHud();
    }
  };

  const handleClose = () => {
    if (typeof window !== 'undefined' && window.meetingMemory) {
      window.meetingMemory.closeHud();
    }
  };

  return (
    <header className="app-drag-region flex items-center justify-between px-3 py-2 border-b border-white/10 select-none">
      {/* Left: Status Indicator & Title */}
      <div className="flex items-center space-x-2">
        <span className="relative flex h-2 w-2">
          {state.status !== 'ended' && (
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
          )}
          <span
            className={`relative inline-flex rounded-full h-2 w-2 ${
              state.status === 'ended' ? 'bg-slate-500' : 'bg-emerald-500'
            }`}
          ></span>
        </span>
        <span
          className={`text-[10px] font-semibold tracking-wider uppercase ${
            state.status === 'ended' ? 'text-slate-400' : 'text-emerald-400'
          }`}
        >
          {state.status === 'listening' ? 'LISTENING' : state.status.toUpperCase()}
        </span>
        <span className="text-white/20 text-xs">|</span>
        <span className="text-xs font-medium text-slate-300 truncate max-w-[130px]">
          {state.title}
        </span>
      </div>

      {/* Right: Controls (No-drag) */}
      <div className="app-no-drag flex items-center space-x-1 text-slate-400">
        {/* Privacy Assurance Indicator */}
        <span
          title="Private & Ephemeral — Zero Audio Persisted"
          className="p-1 text-emerald-400/80 cursor-help"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
        </span>

        {/* Setup New Meeting / Context Brief */}
        <button
          onClick={() => setShowMeetingSetupModal(true)}
          title="Meeting Setup & Prep Brief"
          className="p-1 rounded hover:bg-white/10 hover:text-sky-300 transition"
        >
          <BookOpen className="w-3.5 h-3.5" />
        </button>

        {/* Quick Fallback Trigger Button */}
        <button
          onClick={triggerManualFallback}
          title="Manual Fallback Cue (Ctrl+Space)"
          className="p-1 rounded hover:bg-white/10 hover:text-amber-400 transition"
        >
          <Sparkles className="w-3.5 h-3.5" />
        </button>

        {/* Microphone Toggle */}
        <button
          onClick={toggleMicrophone}
          title={isMicActive ? 'Mute Microphone' : 'Unmute Microphone'}
          className={`p-1 rounded transition ${
            isMicActive
              ? 'text-emerald-400 bg-emerald-950/40 hover:bg-emerald-900/50'
              : 'text-red-400 bg-red-950/30 hover:bg-red-900/40'
          }`}
        >
          {isMicActive ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
        </button>

        {/* Simulate Canonical Fumble Demo */}
        <button
          onClick={simulateFumbleScenario}
          title="Simulate Canonical Fumble (Algolia scenario)"
          className="p-1 rounded hover:bg-white/10 hover:text-purple-400 transition"
        >
          <Play className="w-3.5 h-3.5" />
        </button>

        {/* End Meeting Button */}
        {state.status !== 'ended' && (
          <button
            onClick={stopMeeting}
            title="End Meeting"
            className="p-1 rounded text-rose-400 hover:bg-rose-950/40 hover:text-rose-300 transition"
          >
            <PhoneOff className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Debug Panel Toggle */}
        <button
          onClick={() => setShowDebugPanel(!showDebugPanel)}
          title="Toggle Inspection / Debug Mode"
          className={`p-1 rounded hover:bg-white/10 transition ${
            showDebugPanel ? 'text-sky-400 bg-sky-950/40' : 'hover:text-slate-200'
          }`}
        >
          <Terminal className="w-3.5 h-3.5" />
        </button>

        {/* Settings Toggle */}
        <button
          onClick={() => setShowSettingsModal(!showSettingsModal)}
          title="Settings"
          className="p-1 rounded hover:bg-white/10 hover:text-slate-200 transition"
        >
          <Settings className="w-3.5 h-3.5" />
        </button>

        {/* Collapse / Expand Toggle */}
        <button
          onClick={toggleCollapsed}
          title={collapsed ? 'Expand HUD' : 'Collapse HUD'}
          className="p-1 rounded hover:bg-white/10 hover:text-slate-200 transition"
        >
          {collapsed ? (
            <ChevronDown className="w-3.5 h-3.5" />
          ) : (
            <ChevronUp className="w-3.5 h-3.5" />
          )}
        </button>

        {/* Minimize */}
        <button
          onClick={handleMinimize}
          title="Minimize"
          className="p-1 rounded hover:bg-white/10 hover:text-slate-200 transition"
        >
          <Minus className="w-3 h-3" />
        </button>

        {/* Close */}
        <button
          onClick={handleClose}
          title="Close HUD"
          className="p-1 rounded hover:bg-red-500/20 hover:text-red-400 transition"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
    </header>
  );
};
