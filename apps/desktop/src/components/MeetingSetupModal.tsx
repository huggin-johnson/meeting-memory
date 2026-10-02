import React, { useState } from 'react';
import {
  X,
  FileText,
  Plus,
  Play,
  CheckCircle2,
  ListOrdered,
  BookOpen,
  Sparkles,
} from 'lucide-react';
import { MeetingPrepBrief } from '@meeting-memory/shared';
import { useMeetingStore } from '../store/useMeetingStore';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export const MeetingSetupModal: React.FC<Props> = ({ isOpen, onClose }) => {
  const { setMeetingState } = useMeetingStore();

  const [step, setStep] = useState<'form' | 'brief'>('form');
  const [title, setTitle] = useState('Sprint Demo — Search Improvements');
  const [objective, setObjective] = useState(
    'Demonstrate the new search experience and architecture decisions.',
  );
  const [agendaInput, setAgendaInput] = useState('');
  const [agendaList, setAgendaList] = useState<string[]>([
    'Search redesign',
    'Suggested searches',
    'Why Algolia',
    'Mobile search',
    'Accessibility',
  ]);
  const [contextText, setContextText] = useState(
    `# Search Improvements Rationale\nAlgolia was selected because:\n- Existing infrastructure\n- Reduced database load\n- Faster search under 50ms\n\nMobile search features touch optimized keyboard navigation.\nAccessibility includes ARIA combobox pattern.\nLegacy sync latency is a known limitation.`,
  );
  const [isLoading, setIsLoading] = useState(false);
  const [generatedBrief, setGeneratedBrief] = useState<MeetingPrepBrief | null>(null);

  if (!isOpen) return null;

  const handleAddAgenda = () => {
    if (agendaInput.trim()) {
      setAgendaList([...agendaList, agendaInput.trim()]);
      setAgendaInput('');
    }
  };

  const handleRemoveAgenda = (idx: number) => {
    setAgendaList(agendaList.filter((_, i) => i !== idx));
  };

  const handlePrepareMeeting = async () => {
    setIsLoading(true);
    try {
      if (window.meetingMemory) {
        const brief = await window.meetingMemory.createMeeting({
          title,
          objective,
          agenda: agendaList,
          contextText,
        });
        setGeneratedBrief(brief);
        setStep('brief');
      }
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error('Failed to prepare meeting:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleStartMeeting = async () => {
    if (window.meetingMemory && generatedBrief) {
      const updatedState = await window.meetingMemory.startMeeting(generatedBrief.meetingId);
      setMeetingState(updatedState);
      onClose();
    }
  };

  return (
    <div className="absolute inset-0 z-50 bg-black/85 backdrop-blur-lg p-3.5 flex flex-col justify-between overflow-hidden text-slate-100 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex items-center justify-between pb-2 border-b border-white/10">
        <div className="flex items-center space-x-2">
          <BookOpen className="w-4 h-4 text-sky-400" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">
            {step === 'form' ? 'New Meeting Setup' : 'Pre-Meeting Brief'}
          </h2>
        </div>
        <button
          onClick={onClose}
          className="p-1 rounded text-slate-400 hover:text-white transition"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto py-2.5 pr-1 space-y-3 text-xs">
        {step === 'form' ? (
          <>
            {/* Title */}
            <div>
              <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1">
                Meeting Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full bg-slate-900 border border-white/10 rounded px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-sky-500"
                placeholder="e.g. Architecture Review"
              />
            </div>

            {/* Objective */}
            <div>
              <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1">
                Meeting Objective
              </label>
              <textarea
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                rows={2}
                className="w-full bg-slate-900 border border-white/10 rounded px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-sky-500 resize-none"
                placeholder="What is the goal of this conversation?"
              />
            </div>

            {/* Agenda */}
            <div>
              <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1">
                Agenda Items
              </label>
              <div className="flex space-x-1.5 mb-2">
                <input
                  type="text"
                  value={agendaInput}
                  onChange={(e) => setAgendaInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAddAgenda()}
                  className="flex-1 bg-slate-900 border border-white/10 rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-sky-500"
                  placeholder="Add agenda topic..."
                />
                <button
                  onClick={handleAddAgenda}
                  className="px-2.5 py-1 bg-white/10 hover:bg-white/20 rounded text-slate-200"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="space-y-1 max-h-24 overflow-y-auto">
                {agendaList.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between bg-white/5 px-2 py-1 rounded text-[11px] text-slate-300"
                  >
                    <span>
                      {idx + 1}. {item}
                    </span>
                    <button
                      onClick={() => handleRemoveAgenda(idx)}
                      className="text-slate-500 hover:text-red-400 p-0.5"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Context Notes */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                  Preparation Material & Talking Points
                </label>
                <span className="text-[9px] text-sky-400 font-mono">Markdown / Notes</span>
              </div>
              <textarea
                value={contextText}
                onChange={(e) => setContextText(e.target.value)}
                rows={5}
                className="w-full bg-slate-900 border border-white/10 rounded px-2.5 py-1.5 text-[11px] font-mono text-slate-200 focus:outline-none focus:border-sky-500 resize-none"
                placeholder="Paste presentation notes, facts, rationale..."
              />
            </div>
          </>
        ) : (
          /* Step 2: Extracted Pre-Meeting Brief */
          generatedBrief && (
            <div className="space-y-3">
              <div>
                <span className="text-[9px] font-bold text-sky-400 uppercase tracking-wider block">
                  Objective
                </span>
                <p className="text-xs text-slate-200 mt-0.5 font-medium">
                  {generatedBrief.objective}
                </p>
              </div>

              <div>
                <div className="flex items-center space-x-1.5 text-slate-300 font-semibold mb-1">
                  <ListOrdered className="w-3.5 h-3.5 text-sky-400" />
                  <span className="text-[10px] uppercase tracking-wider">Agenda</span>
                </div>
                <ul className="space-y-1">
                  {generatedBrief.agenda.map((item, i) => (
                    <li
                      key={i}
                      className="text-[11px] text-slate-300 flex items-center space-x-1.5"
                    >
                      <span className="text-sky-400 font-mono">{i + 1}.</span>
                      <span>{item.title}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {generatedBrief.talkingPoints.length > 0 && (
                <div>
                  <div className="flex items-center space-x-1.5 text-slate-300 font-semibold mb-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-[10px] uppercase tracking-wider">Key Talking Points</span>
                  </div>
                  <ul className="space-y-1 bg-white/5 p-2 rounded">
                    {generatedBrief.talkingPoints.slice(0, 5).map((point, i) => (
                      <li
                        key={i}
                        className="text-[11px] text-slate-200 flex items-start space-x-1.5"
                      >
                        <span className="text-emerald-400 mt-0.5">•</span>
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {generatedBrief.importantFacts.length > 0 && (
                <div>
                  <div className="flex items-center space-x-1.5 text-slate-300 font-semibold mb-1">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    <span className="text-[10px] uppercase tracking-wider">
                      Important Facts to Remember
                    </span>
                  </div>
                  <ul className="space-y-1 bg-amber-500/10 border border-amber-500/20 p-2 rounded">
                    {generatedBrief.importantFacts.slice(0, 4).map((fact, i) => (
                      <li
                        key={i}
                        className="text-[11px] text-amber-100 flex items-start space-x-1.5"
                      >
                        <span className="text-amber-400 mt-0.5">→</span>
                        <span>{fact.text}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {generatedBrief.technicalTerms.length > 0 && (
                <div>
                  <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                    Technical Terminology
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {generatedBrief.technicalTerms.slice(0, 8).map((term, i) => (
                      <span
                        key={i}
                        className="px-1.5 py-0.5 bg-white/10 rounded font-mono text-[10px] text-sky-300"
                      >
                        {term}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )
        )}
      </div>

      {/* Footer Actions */}
      <div className="pt-2 border-t border-white/10">
        {step === 'form' ? (
          <button
            onClick={handlePrepareMeeting}
            disabled={isLoading || !title.trim()}
            className="w-full flex items-center justify-center space-x-2 py-2 px-3 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white rounded font-medium text-xs transition"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{isLoading ? 'Processing Context...' : 'Prepare Meeting Brief'}</span>
          </button>
        ) : (
          <div className="flex space-x-2">
            <button
              onClick={() => setStep('form')}
              className="px-3 py-2 bg-white/10 hover:bg-white/20 text-slate-200 rounded text-xs transition"
            >
              Back
            </button>
            <button
              onClick={handleStartMeeting}
              className="flex-1 flex items-center justify-center space-x-2 py-2 px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded font-medium text-xs transition shadow-lg shadow-emerald-900/30"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Start Meeting HUD</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
