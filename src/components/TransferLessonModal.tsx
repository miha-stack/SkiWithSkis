import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, AlertTriangle, ArrowRightLeft, CheckCircle2, X } from 'lucide-react';
import { Lesson } from '../types/skiSchool';
import { useSkiSchool } from '../context/SkiSchoolContext';
import { evaluateTransferCandidates, formatReadableDate } from '../utils/scheduling';

export type TransferScopeMode = 'single' | 'all' | 'custom';

interface TransferLessonModalProps {
  lesson: Lesson | null;
  initialScope?: TransferScopeMode;
  onClose: () => void;
}

export const TransferLessonModal: React.FC<TransferLessonModalProps> = ({
  lesson,
  initialScope = 'single',
  onClose,
}) => {
  const { state, upsertLessonsBatch, showToast } = useSkiSchool();
  const [scopeMode, setScopeMode] = useState<TransferScopeMode>(initialScope);
  const [selectedLessonIds, setSelectedLessonIds] = useState<string[]>([]);

  // All active lessons in the same series currently sharing the same assignment (e.g. all UNASSIGNED days of a sold package)
  const seriesLessons = useMemo(() => {
    if (!lesson || !lesson.SeriesID) return lesson ? [lesson] : [];
    return state.lessons
      .filter(
        (l) =>
          l.SeriesID === lesson.SeriesID &&
          l.InstructorID === lesson.InstructorID &&
          l.Status !== 'Cancelled'
      )
      .sort((a, b) => a.Date.localeCompare(b.Date));
  }, [lesson, state.lessons]);

  useEffect(() => {
    if (!lesson) return;
    if (seriesLessons.length <= 1) {
      setScopeMode('single');
      setSelectedLessonIds([lesson.LessonID]);
      return;
    }
    setScopeMode(initialScope);
    if (initialScope === 'all') {
      setSelectedLessonIds(seriesLessons.map((l) => l.LessonID));
    } else {
      setSelectedLessonIds([lesson.LessonID]);
    }
  }, [initialScope, lesson, seriesLessons]);

  const targetLessons = useMemo(() => {
    if (!lesson) return [];
    if (seriesLessons.length <= 1 || scopeMode === 'single') return [lesson];
    if (scopeMode === 'all') return seriesLessons;
    const picked = seriesLessons.filter((l) => selectedLessonIds.includes(l.LessonID));
    return picked.length > 0 ? picked : [lesson];
  }, [lesson, scopeMode, selectedLessonIds, seriesLessons]);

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

  const isFromPool = lesson.InstructorID === 'UNASSIGNED';
  const currentInstructor = state.instructors.find((i) => i.InstructorID === lesson.InstructorID);
  const client = state.clients.find((c) => c.ClientID === lesson.ClientID);
  const location = state.locations.find((l) => l.LocationID === lesson.LocationID);

  const toggleDayLesson = (lessonId: string) => {
    setScopeMode('custom');
    setSelectedLessonIds((prev) => {
      if (prev.includes(lessonId)) {
        if (prev.length <= 1) return prev;
        return prev.filter((id) => id !== lessonId);
      }
      return [...prev, lessonId];
    });
  };

  const handleConfirmTransfer = (newInstructorId: string, newInstructorName: string) => {
    const updated = targetLessons.map((item) => ({
      ...item,
      InstructorID: newInstructorId,
    }));
    upsertLessonsBatch(updated, {
      byManager: true,
      changeSummary: `${
        isFromPool
          ? 'Assigned from pool'
          : `Transferred from ${currentInstructor?.Name || 'instructor'}`
      } to ${newInstructorName} (${client?.Name || 'client'} · ${updated.length}d).`,
    });
    showToast(
      `${isFromPool ? 'Assigned' : 'Transferred'} ${updated.length} ${
        updated.length === 1 ? 'day' : 'days'
      } to ${newInstructorName}.`,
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
      aria-label={isFromPool ? 'Assign Instructor to Sold Hours' : 'Transfer Lesson to Another Instructor'}
    >
      <div
        className="w-full sm:max-w-lg max-h-[90vh] bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ArrowRightLeft className="w-5 h-5 text-sky-700 shrink-0" />
            <div>
              <h2 className="text-base font-extrabold text-slate-950">
                {isFromPool ? 'Assign Instructor' : 'Transfer Lesson'}
              </h2>
              <p className="text-xs text-slate-500">
                Assign whole period or split day-by-day with live availability checks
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
              {isFromPool ? (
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

          {/* Multi-Day Period vs Day-by-Day Selector */}
          {seriesLessons.length > 1 && (
            <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-extrabold text-sky-950">
                  Multi-Day Package ({seriesLessons.length} days)
                </div>
                <span className="text-[11px] font-mono tabular-nums font-bold text-sky-800">
                  Assigning {targetLessons.length}/{seriesLessons.length}d
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setScopeMode('all');
                    setSelectedLessonIds(seriesLessons.map((l) => l.LessonID));
                  }}
                  className={`min-h-[40px] px-2 rounded-lg text-xs font-bold transition ${
                    scopeMode === 'all'
                      ? 'bg-slate-950 text-white'
                      : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Whole Period ({seriesLessons.length}d)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScopeMode('single');
                    setSelectedLessonIds([lesson.LessonID]);
                  }}
                  className={`min-h-[40px] px-2 rounded-lg text-xs font-bold transition ${
                    scopeMode === 'single'
                      ? 'bg-slate-950 text-white'
                      : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  This Day Only
                </button>
                <button
                  type="button"
                  onClick={() => setScopeMode('custom')}
                  className={`min-h-[40px] px-2 rounded-lg text-xs font-bold transition ${
                    scopeMode === 'custom'
                      ? 'bg-slate-950 text-white'
                      : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Pick Days
                </button>
              </div>

              {/* Per-day checkboxes when splitting day-by-day */}
              {scopeMode === 'custom' && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {seriesLessons.map((sl) => {
                    const checked = selectedLessonIds.includes(sl.LessonID);
                    return (
                      <button
                        key={sl.LessonID}
                        type="button"
                        onClick={() => toggleDayLesson(sl.LessonID)}
                        className={`min-h-[36px] px-2.5 rounded-lg border text-xs font-bold font-mono tabular-nums transition ${
                          checked
                            ? 'bg-sky-700 border-sky-700 text-white'
                            : 'bg-white border-slate-300 text-slate-700 hover:border-slate-400'
                        }`}
                      >
                        {formatReadableDate(sl.Date)}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Candidate Instructors (1-Click Assignment / Reassignment) */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold text-slate-500">
              Select Target Instructor ({targetLessons.length}{' '}
              {targetLessons.length === 1 ? 'day' : 'days'})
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
                      {isBlocked
                        ? 'Unavailable'
                        : hasWarning
                        ? 'Assign Anyway'
                        : isFromPool
                        ? `Assign (${targetLessons.length}d)`
                        : 'Transfer Here'}
                    </button>
                  </div>

                  {/* Validation Feedback */}
                  {cand.status === 'available' && (
                    <div className="mt-2.5 flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Open availability &amp; zero conflicts for all {targetLessons.length}d</span>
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
