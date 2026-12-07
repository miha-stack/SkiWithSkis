import React, { useMemo, useState } from 'react';
import { AlertCircle, AlertTriangle, ArrowRightLeft, CheckCircle2, X } from 'lucide-react';
import { Lesson } from '../types/skiSchool';
import { useSkiSchool } from '../context/SkiSchoolContext';
import { evaluateTransferCandidates, formatReadableDate } from '../utils/scheduling';

interface TransferLessonModalProps {
  lesson: Lesson | null;
  onClose: () => void;
}

export const TransferLessonModal: React.FC<TransferLessonModalProps> = ({ lesson, onClose }) => {
  const { state, upsertLessonsBatch, showToast } = useSkiSchool();
  const [transferWholeSeries, setTransferWholeSeries] = useState(false);

  const seriesLessons = useMemo(() => {
    if (!lesson || !lesson.SeriesID) return lesson ? [lesson] : [];
    return state.lessons
      .filter(
        (l) =>
          l.SeriesID === lesson.SeriesID &&
          l.InstructorID === lesson.InstructorID &&
          l.Date >= lesson.Date &&
          l.Status !== 'Cancelled'
      )
      .sort((a, b) => a.Date.localeCompare(b.Date));
  }, [lesson, state.lessons]);

  const targetLessons = useMemo(() => {
    if (!lesson) return [];
    return transferWholeSeries && seriesLessons.length > 1 ? seriesLessons : [lesson];
  }, [lesson, seriesLessons, transferWholeSeries]);

  const candidates = useMemo(() => {
    if (targetLessons.length === 0) return [];
    return evaluateTransferCandidates(
      targetLessons,
      state.instructors,
      state.lessons,
      state.availability,
      state.locations,
      state.clients
    );
  }, [
    state.availability,
    state.clients,
    state.instructors,
    state.lessons,
    state.locations,
    targetLessons,
  ]);

  if (!lesson) return null;

  const currentInstructor = state.instructors.find((i) => i.InstructorID === lesson.InstructorID);
  const client = state.clients.find((c) => c.ClientID === lesson.ClientID);
  const location = state.locations.find((l) => l.LocationID === lesson.LocationID);

  const handleConfirmTransfer = (newInstructorId: string, newInstructorName: string) => {
    const updated = targetLessons.map((item) => ({
      ...item,
      InstructorID: newInstructorId,
    }));
    upsertLessonsBatch(updated, {
      byManager: true,
      changeSummary: `${lesson.InstructorID === 'UNASSIGNED' ? 'Assigned from pool' : `Transferred from ${currentInstructor?.Name || 'instructor'}`} to ${newInstructorName} (${client?.Name || 'client'}).`,
    });
    showToast(
      `Transferred ${updated.length} ${updated.length === 1 ? 'lesson' : 'lessons'} to ${newInstructorName}.`,
      'success'
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Transfer Lesson to Another Instructor"
    >
      <div
        className="w-full sm:max-w-lg max-h-[90vh] bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ArrowRightLeft className="w-5 h-5 text-sky-700 shrink-0" />
            <div>
              <h2 className="text-base font-extrabold text-slate-950">Transfer Lesson</h2>
              <p className="text-xs text-slate-500">
                Reassign with automatic availability &amp; conflict checks
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close transfer modal"
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Current Assignment Summary */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
            <div className="text-sm font-extrabold text-slate-950">{client?.Name}</div>
            <div className="mt-1 text-xs text-slate-600 font-mono tabular-nums">
              {formatReadableDate(lesson.Date)} · {lesson.StartTime}–{lesson.EndTime}
            </div>
            <div className="mt-1 text-xs text-slate-600">
              {lesson.InstructorID === 'UNASSIGNED' ? (
                <>
                  Currently in <strong className="text-amber-800">Unassigned Dispatch Pool</strong> at{' '}
                  <strong className="text-slate-900">{location?.Name}</strong>
                </>
              ) : (
                <>
                  Currently assigned to <strong className="text-slate-900">{currentInstructor?.Name}</strong> at{' '}
                  <strong className="text-slate-900">{location?.Name}</strong>
                </>
              )}
            </div>
          </div>

          {/* Optional Multi-Day Series Scope */}
          {seriesLessons.length > 1 && (
            <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3.5">
              <div className="text-xs font-bold text-sky-950">Multi-Day Block Detected</div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTransferWholeSeries(false)}
                  className={`min-h-[42px] px-3 rounded-lg text-xs font-bold transition ${
                    !transferWholeSeries
                      ? 'bg-slate-950 text-white'
                      : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  This Day Only
                </button>
                <button
                  type="button"
                  onClick={() => setTransferWholeSeries(true)}
                  className={`min-h-[42px] px-3 rounded-lg text-xs font-bold transition ${
                    transferWholeSeries
                      ? 'bg-slate-950 text-white'
                      : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  All {seriesLessons.length} Remaining Days
                </button>
              </div>
            </div>
          )}

          {/* Candidate Instructors (1-Click Reassignment) */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold text-slate-500">
              Select Target Instructor ({targetLessons.length} {targetLessons.length === 1 ? 'lesson' : 'lessons'})
            </h3>
            {candidates.map((cand) => {
              const isBlocked = cand.status === 'blocked';
              const hasWarning = cand.status === 'warning';
              return (
                <div
                  key={cand.instructor.InstructorID}
                  className={`rounded-xl border p-4 transition ${
                    isBlocked
                      ? 'bg-slate-50 border-slate-200 opacity-75'
                      : hasWarning
                      ? 'bg-amber-50/50 border-amber-300'
                      : 'bg-white border-slate-200 hover:border-slate-400'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-3 h-3 rounded-sm shrink-0"
                          style={{ backgroundColor: cand.instructor.ColorCode }}
                        />
                        <span className="text-sm font-extrabold text-slate-950 truncate">
                          {cand.instructor.Name}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 truncate">
                        {cand.instructor.Languages} · {cand.instructor.Certifications}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isBlocked}
                      onClick={() =>
                        handleConfirmTransfer(cand.instructor.InstructorID, cand.instructor.Name)
                      }
                      className={`min-h-[42px] px-4 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition ${
                        isBlocked
                          ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                          : hasWarning
                          ? 'bg-amber-600 text-white hover:bg-amber-700'
                          : 'bg-slate-950 text-white hover:bg-slate-800'
                      }`}
                    >
                      {isBlocked ? 'Unavailable' : hasWarning ? 'Transfer Anyway' : 'Transfer Here'}
                    </button>
                  </div>

                  {/* Validation Feedback */}
                  {cand.status === 'available' && (
                    <div className="mt-2.5 flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Open availability &amp; zero conflicts</span>
                    </div>
                  )}

                  {cand.warnings.length > 0 && (
                    <div className="mt-2.5 space-y-1 text-xs text-amber-900">
                      {cand.warnings.map((w, idx) => (
                        <div key={idx} className="flex items-start gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                          <span>{w}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {cand.errors.length > 0 && (
                    <div className="mt-2.5 space-y-1 text-xs text-red-700">
                      {cand.errors.map((err, idx) => (
                        <div key={idx} className="flex items-start gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" />
                          <span>{err}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
