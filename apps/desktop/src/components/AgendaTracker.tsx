import React from 'react';
import { Check, ArrowRight, Circle } from 'lucide-react';
import { useMeetingStore } from '../store/useMeetingStore';

export const AgendaTracker: React.FC = () => {
  const { state } = useMeetingStore();
  const { agenda, title } = state;

  return (
    <div className="px-3 py-2 select-none">
      <div className="flex items-center justify-between mb-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
          {title}
        </span>
        <span className="text-[10px] text-slate-500 font-mono">
          {state.coveredItems.length}/{agenda.length}
        </span>
      </div>

      <div className="space-y-1">
        {agenda.map((item) => {
          const isCompleted = item.status === 'completed';
          const isInProgress = item.status === 'in_progress';
          const isPending = item.status === 'pending';

          return (
            <div
              key={item.id}
              className={`flex items-center space-x-2 text-xs py-1 px-1.5 rounded transition ${
                isInProgress
                  ? 'bg-sky-500/15 text-sky-200 font-medium border-l-2 border-sky-400'
                  : isCompleted
                    ? 'text-slate-400'
                    : 'text-slate-400 opacity-75'
              }`}
            >
              {isCompleted && <Check className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />}
              {isInProgress && <ArrowRight className="w-3.5 h-3.5 text-sky-400 flex-shrink-0" />}
              {isPending && <Circle className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />}

              <span className="truncate">{item.title}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
