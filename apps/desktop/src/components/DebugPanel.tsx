import React from 'react';
import { X } from 'lucide-react';
import { useHudStore } from '../store/useHudStore';
import { useMeetingStore } from '../store/useMeetingStore';

export const DebugPanel: React.FC = () => {
  const { showDebugPanel, setShowDebugPanel } = useHudStore();
  const { state, currentTurn, speechMetrics, simulateFumbleScenario, recoverAbandonedThought } =
    useMeetingStore();

  if (!showDebugPanel) {
    return null;
  }

  const {
    currentTopic,
    activeThought,
    abandonedThoughts,
    unresolvedQuestions,
    answeredQuestions,
    detectedFumble,
    lastIntervention,
    recentTranscript,
  } = state;

  return (
    <div className="absolute inset-0 z-40 bg-slate-950/95 backdrop-blur-md p-3 overflow-y-auto text-[11px] font-mono select-text border border-sky-500/30">
      <div className="flex items-center justify-between pb-1.5 border-b border-white/10 text-sky-400">
        <span className="font-bold uppercase tracking-wider">ENGINE DEBUG MONITOR</span>
        <button
          onClick={() => setShowDebugPanel(false)}
          className="text-slate-400 hover:text-white p-0.5 rounded"
          title="Close Debug Monitor"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="mt-2.5 space-y-2.5">
        {/* Live Speech & Transcript Monitor */}
        <div className="p-2 bg-slate-900/80 border border-sky-500/20 rounded">
          <div className="flex items-center justify-between text-[9px] uppercase tracking-wider text-sky-400 mb-1">
            <span className="font-bold">LIVE TRANSCRIPT</span>
            <div className="flex items-center space-x-2">
              <button
                onClick={simulateFumbleScenario}
                className="text-[9px] px-1.5 py-0.5 bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 rounded border border-purple-500/30 font-sans normal-case"
              >
                Simulate Fumble
              </button>
              <span className="text-slate-400 font-mono">
                {speechMetrics ? `${speechMetrics.wordsPerMinute} WPM` : '0 WPM'}
              </span>
            </div>
          </div>

          <div className="text-slate-200 text-xs bg-black/40 p-1.5 rounded min-h-[30px] border border-white/5 break-words">
            {currentTurn ? (
              <span>
                <span className="text-sky-300 font-bold">You: </span>
                <span className="text-slate-100">&ldquo;{currentTurn.text}&rdquo;</span>
                {!currentTurn.isFinal && <span className="animate-pulse text-sky-400"> ...</span>}
              </span>
            ) : recentTranscript && recentTranscript.length > 0 ? (
              <span>
                <span className="text-sky-300 font-bold">You: </span>
                <span className="text-slate-100">
                  &ldquo;{recentTranscript[recentTranscript.length - 1]?.text}&rdquo;
                </span>
              </span>
            ) : (
              <span className="text-slate-500 italic">
                Listening for speech or simulated turn...
              </span>
            )}
          </div>

          {recentTranscript && recentTranscript.length > 0 && (
            <div className="mt-2 space-y-1">
              <span className="text-[9px] text-slate-500 uppercase tracking-wider block">
                Recent Speech Turns:
              </span>
              <div className="space-y-0.5 max-h-24 overflow-y-auto">
                {recentTranscript.slice(-4).map((t, idx) => (
                  <div key={idx} className="text-[10px] text-slate-300 flex items-start space-x-1">
                    <span className="text-sky-400 font-semibold">
                      {t.speaker === 'user' ? 'You:' : 'Other:'}
                    </span>
                    <span className="text-slate-300 truncate">{t.text}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {speechMetrics && (
            <div className="mt-1.5 grid grid-cols-3 gap-1 text-[9px] text-slate-400">
              <div>
                Pause: <span className="text-amber-300">{speechMetrics.pauseDurationMs}ms</span>
              </div>
              <div>
                Fillers: <span className="text-amber-300">{speechMetrics.fillerCount}</span> (
                {speechMetrics.fillerDensity}%)
              </div>
              <div>
                Restarts: <span className="text-amber-300">{speechMetrics.restartsDetected}</span>
              </div>
            </div>
          )}
        </div>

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

        {/* Abandoned Thoughts (PRD UC4) */}
        <div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500 uppercase text-[9px]">ABANDONED THOUGHTS (UC4)</span>
            <span className="text-amber-400 font-bold">{abandonedThoughts?.length || 0}</span>
          </div>
          {abandonedThoughts && abandonedThoughts.length > 0 ? (
            <div className="mt-1 space-y-1">
              {abandonedThoughts.map((thought) => (
                <div
                  key={thought.id}
                  className="p-1.5 bg-amber-500/10 border border-amber-500/20 rounded flex items-center justify-between"
                >
                  <div className="truncate pr-2">
                    <div className="text-amber-200 font-semibold">{thought.topic}</div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {thought.sentenceStart || thought.intendedClaim}
                    </div>
                  </div>
                  <button
                    onClick={() => recoverAbandonedThought(thought.id)}
                    className="text-[9px] px-1.5 py-0.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 rounded border border-amber-500/40 font-sans flex-shrink-0"
                  >
                    Recover
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <span className="text-slate-500 text-[10px]">None active</span>
          )}
        </div>

        {/* Questions Tracker */}
        <div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500 uppercase text-[9px]">QUESTIONS</span>
            <span className="text-slate-400 font-mono text-[10px]">
              {unresolvedQuestions?.length || 0} open / {answeredQuestions?.length || 0} answered
            </span>
          </div>
          {unresolvedQuestions && unresolvedQuestions.length > 0 && (
            <div className="mt-1 space-y-1">
              {unresolvedQuestions.map((q) => (
                <div
                  key={q.id}
                  className="p-1.5 bg-sky-500/10 border border-sky-500/20 rounded text-[10px]"
                >
                  <div className="text-sky-300 font-semibold">
                    {q.askedBy === 'user' ? 'You' : 'Other'}: &ldquo;{q.questionText}&rdquo;
                  </div>
                </div>
              ))}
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
                Incomplete:{' '}
                <span className="text-red-300">
                  {detectedFumble.signals.sentenceIncompleteness >= 0.6 ? 'HIGH' : 'LOW'}
                </span>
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
