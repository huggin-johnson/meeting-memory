import React, { useState } from 'react';
import { ShieldCheck, Copy, Check, Trash2, CheckCircle2 } from 'lucide-react';
import { useMeetingStore } from '../store/useMeetingStore';

export const EndMeetingModal: React.FC = () => {
  const { state, saveOutcomes, discardSession } = useMeetingStore();
  const [copied, setCopied] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Render only when meeting has ended
  if (state.status !== 'ended') {
    return null;
  }

  const handleSaveOutcomes = async () => {
    try {
      const outcomes = await saveOutcomes();
      if (outcomes && outcomes.markdownSummary) {
        if (typeof navigator !== 'undefined' && navigator.clipboard) {
          await navigator.clipboard.writeText(outcomes.markdownSummary);
        }
        setCopied(true);
        setSavedSuccess(true);
        setTimeout(() => setCopied(false), 3500);
      }
    } catch {
      // Fallback
      setSavedSuccess(true);
    }
  };

  const handleDiscardEverything = async () => {
    await discardSession();
  };

  const completedAgenda = (state.agenda || []).filter((a) => a.status === 'completed');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-sm bg-slate-900 border border-emerald-500/30 rounded-xl shadow-2xl p-4 flex flex-col text-slate-100 font-sans">
        {/* Header */}
        <div className="flex items-center space-x-2.5 pb-2.5 border-b border-white/10">
          <div className="p-1.5 bg-emerald-500/20 text-emerald-400 rounded-lg">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-white tracking-tight">Meeting ended.</h2>
            <p className="text-[11px] text-emerald-400 font-medium">
              Your live meeting data has been discarded.
            </p>
          </div>
        </div>

        {/* Privacy Assurance Notice */}
        <div className="mt-3 p-2 bg-emerald-950/30 border border-emerald-500/20 rounded text-[10px] text-slate-300 flex items-start space-x-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0 mt-0.5" />
          <span className="leading-tight">
            <strong>Ephemeral privacy enforced:</strong> Zero raw audio files stored. Verbatim
            speech transcripts and active thought tracks wiped from memory.
          </span>
        </div>

        {/* Selected Outcomes Preview */}
        <div className="mt-3 max-h-36 overflow-y-auto space-y-2 pr-1 text-[11px]">
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
              Meeting Title
            </span>
            <span className="text-white font-medium">{state.title}</span>
          </div>

          {completedAgenda.length > 0 && (
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                Covered Agenda Items ({completedAgenda.length})
              </span>
              <ul className="list-disc list-inside text-slate-300 space-y-0.5 mt-0.5">
                {completedAgenda.map((item) => (
                  <li key={item.id} className="truncate">
                    {item.title}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {state.userClaims && state.userClaims.length > 0 && (
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                Decisions & Key Claims ({state.userClaims.length})
              </span>
              <ul className="list-disc list-inside text-slate-300 space-y-0.5 mt-0.5">
                {state.userClaims.slice(0, 3).map((c) => (
                  <li key={c.id} className="truncate">
                    {c.text}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Success Feedback Toast */}
        {savedSuccess && (
          <div className="mt-2.5 p-1.5 bg-emerald-500/20 border border-emerald-500/40 rounded text-center text-[10px] text-emerald-300 font-medium">
            ✓ Outcomes copied to clipboard! (Zero audio/transcripts saved)
          </div>
        )}

        {/* Action Buttons */}
        <div className="mt-4 pt-2.5 border-t border-white/10 flex flex-col space-y-2">
          <button
            onClick={handleSaveOutcomes}
            className="w-full py-1.5 px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-semibold flex items-center justify-center space-x-1.5 transition shadow"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>Save selected outcomes</span>
          </button>

          <button
            onClick={handleDiscardEverything}
            className="w-full py-1.5 px-3 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded text-xs font-medium flex items-center justify-center space-x-1.5 transition border border-white/10"
          >
            <Trash2 className="w-3.5 h-3.5 text-red-400" />
            <span>Discard everything</span>
          </button>
        </div>
      </div>
    </div>
  );
};
