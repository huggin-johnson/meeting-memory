import React from 'react';
import { X } from 'lucide-react';
import { useHudStore } from '../store/useHudStore';
import { useMeetingStore } from '../store/useMeetingStore';

export const DebugPanel: React.FC = () => {
  const { showDebugPanel, setShowDebugPanel } = useHudStore();
  const { state } = useMeetingStore();

  if (!showDebugPanel) {
    return null;
  }

  const { currentTopic, activeThought, detectedFumble, lastIntervention } = state;

  return (
    <div className="absolute inset-0 z-40 bg-slate-950/95 backdrop-blur-md p-3 overflow-y-auto text-[11px] font-mono select-text border border-sky-500/30">
      <div className="flex items-center justify-between pb-1.5 border-b border-white/10 text-sky-400">
        <span className="font-bold uppercase tracking-wider">ENGINE DEBUG MONITOR</span>
        <button
          onClick={() => setShowDebugPanel(false)}
          className="text-slate-400 hover:text-white p-0.5 rounded"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="mt-2.5 space-y-2.5">
        {/* Current Topic */}
        <div>
          <span className="text-slate-500 block uppercase text-[9px]">CURRENT TOPIC</span>
          <span className="text-slate-200 font-semibold">{currentTopic || 'None'}</span>
        </div>

        {/* Active Thought */}
        <div>
          <span className="text-slate-500 block uppercase text-[9px]">ACTIVE THOUGHT</span>
          <span className="text-amber-300">
            {activeThought?.intendedClaim || activeThought?.topic || 'None'}
          </span>
          {activeThought && (
            <div className="text-[10px] text-slate-400 mt-0.5">
              Completion: {(activeThought.completionConfidence * 100).toFixed(0)}% | Status:{' '}
              {activeThought.status}
            </div>
          )}
        </div>

        {/* Fumble Confidence & Signals */}
        <div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500 uppercase text-[9px]">FUMBLE CONFIDENCE</span>
            <span
              className={`font-bold ${
                (detectedFumble?.confidence || 0) > 70 ? 'text-red-400' : 'text-emerald-400'
              }`}
            >
              {detectedFumble
                ? `${(detectedFumble.confidence / 100).toFixed(2)} (${detectedFumble.level})`
                : '0.00'}
            </span>
          </div>

          {detectedFumble?.signals && (
            <div className="mt-1 grid grid-cols-2 gap-1 text-[10px] bg-white/5 p-1.5 rounded">
              <div>
                Pause:{' '}
                <span className="text-amber-300">{detectedFumble.signals.pauseDurationMs}ms</span>
              </div>
              <div>
                Fillers:{' '}
                <span className="text-amber-300">{detectedFumble.signals.fillerDensity}</span>
              </div>
              <div>
                Incomplete: <span className="text-red-300">HIGH</span>
              </div>
              <div>
                Restart:{' '}
                <span className="text-amber-300">
                  {detectedFumble.signals.restartDetected ? 'YES' : 'NO'}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Intervention & Source */}
        {lastIntervention && (
          <div className="p-1.5 bg-amber-500/10 border border-amber-500/20 rounded">
            <span className="text-amber-400 block uppercase text-[9px]">ACTIVE INTERVENTION</span>
            <div className="text-white font-semibold">{lastIntervention.text}</div>
            <div className="text-[10px] text-slate-400 mt-1">
              Sources: {lastIntervention.sourceIds.join(', ')}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
