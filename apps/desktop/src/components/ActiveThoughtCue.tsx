import React from 'react';
import { ArrowRight, Check, X } from 'lucide-react';
import { useMeetingStore } from '../store/useMeetingStore';

export const ActiveThoughtCue: React.FC = () => {
  const { activeCue, dismissCue } = useMeetingStore();

  if (!activeCue) {
    return null;
  }

  return (
    <div className="relative mx-3 my-2.5 p-3 rounded-lg hud-cue-card transition-all duration-300 animate-in fade-in slide-in-from-top-2">
      {/* Header bar */}
      <div className="flex items-center justify-between pb-1.5 border-b border-amber-500/20">
        <span className="text-[10px] font-bold tracking-wider uppercase text-amber-400">
          {activeCue.title || 'YOU WERE SAYING...'}
        </span>
        <button
          onClick={dismissCue}
          className="text-slate-400 hover:text-white p-0.5 rounded transition"
          title="Dismiss Cue"
        >
          <X className="w-3 h-3" />
        </button>
      </div>

      {/* Main recovery statement */}
      <div className="mt-2 text-sm font-semibold text-white tracking-tight">{activeCue.text}</div>

      {/* Supporting context points (Glanceable 2-5 words) */}
      {activeCue.supportingPoints && activeCue.supportingPoints.length > 0 && (
        <ul className="mt-2.5 space-y-1.5 text-xs text-slate-200">
          {activeCue.supportingPoints.map((point, index) => (
            <li key={index} className="flex items-start space-x-1.5">
              <ArrowRight className="w-3.5 h-3.5 text-amber-400 mt-0.5 flex-shrink-0" />
              <span className="leading-tight text-slate-100">{point}</span>
            </li>
          ))}
        </ul>
      )}

      {/* Subtle footer */}
      <div className="mt-2 pt-1 flex items-center justify-between text-[10px] text-amber-400/60 font-mono">
        <span>Grounded in context</span>
        <div className="flex items-center space-x-1 text-slate-400">
          <Check className="w-3 h-3 text-emerald-400" />
          <span>Continues naturally</span>
        </div>
      </div>
    </div>
  );
};
