import React, { useEffect, useMemo, useState } from 'react';
import { CalendarRange, Clock, Plus, Trash2, X } from 'lucide-react';
import { Instructor } from '../types/skiSchool';
import { useSkiSchool } from '../context/SkiSchoolContext';
import { addDays, formatReadableDate, parseISODate, timeToMinutes } from '../utils/scheduling';

interface AvailabilityModalProps {
  instructor: Instructor | null;
  date: string;
  initialBulkMode?: boolean;
  onClose: () => void;
}

const TIME_CHOICES = [
  '07:30', '08:00', '08:30', '09:00', '09:30', '10:00', '10:30',
  '11:00', '11:30', '12:00', '12:30', '13:00', '13:30',
  '14:00', '14:30', '15:00', '15:30', '16:00', '16:30', '17:00', '17:30',
];

const WEEKDAYS = [
  { day: 1, label: 'Mon' },
  { day: 2, label: 'Tue' },
  { day: 3, label: 'Wed' },
  { day: 4, label: 'Thu' },
  { day: 5, label: 'Fri' },
  { day: 6, label: 'Sat' },
  { day: 0, label: 'Sun' },
];

export const AvailabilityModal: React.FC<AvailabilityModalProps> = ({
  instructor,
  date,
  initialBulkMode = false,
  onClose,
}) => {
  const { state, replaceInstructorDayAvailability, replaceInstructorRangeAvailability, showToast } =
    useSkiSchool();

  const teachingInstructors = useMemo(
    () => state.instructors.filter((i) => i.Role !== 'Manager'),
    [state.instructors]
  );

  const [selectedInstId, setSelectedInstId] = useState<string>(instructor?.InstructorID || '');
  const [applyMode, setApplyMode] = useState<'single' | 'range'>(
    initialBulkMode ? 'range' : 'single'
  );
  const [fromDate, setFromDate] = useState<string>(date);
  const [toDate, setToDate] = useState<string>(addDays(date, 6));
  const [activeWeekdays, setActiveWeekdays] = useState<number[]>([1, 2, 3, 4, 5, 6, 0]);
  const [windows, setWindows] = useState<Array<{ StartTime: string; EndTime: string }>>([]);

  const activeInstructor = useMemo(
    () =>
      teachingInstructors.find((i) => i.InstructorID === selectedInstId) ||
      instructor ||
      teachingInstructors[0] ||
      null,
    [instructor, selectedInstId, teachingInstructors]
  );

  useEffect(() => {
    setSelectedInstId(instructor?.InstructorID || teachingInstructors[0]?.InstructorID || '');
    setApplyMode(initialBulkMode ? 'range' : 'single');
    setFromDate(date);
    setToDate(addDays(date, 6));
    setActiveWeekdays([1, 2, 3, 4, 5, 6, 0]);
  }, [date, initialBulkMode, instructor, teachingInstructors]);

  useEffect(() => {
    if (!activeInstructor) return;
    const existing = state.availability
      .filter(
        (a) =>
          a.InstructorID === activeInstructor.InstructorID &&
          a.Date === fromDate &&
          a.IsAvailable
      )
      .sort((a, b) => timeToMinutes(a.StartTime) - timeToMinutes(b.StartTime))
      .map((a) => ({ StartTime: a.StartTime, EndTime: a.EndTime }));
    setWindows(existing.length > 0 ? existing : [{ StartTime: '09:00', EndTime: '16:30' }]);
  }, [activeInstructor, fromDate, state.availability]);

  // Compute all dates matching From -> To + Weekday checkboxes
  const targetDates = useMemo(() => {
    if (applyMode === 'single') return [fromDate];
    if (!fromDate || !toDate || toDate < fromDate) return [];
    const list: string[] = [];
    let cursor = fromDate;
    let safety = 0;
    while (cursor <= toDate && safety < 90) {
      const dow = parseISODate(cursor).getDay();
      if (activeWeekdays.includes(dow)) {
        list.push(cursor);
      }
      cursor = addDays(cursor, 1);
      safety += 1;
    }
    return list;
  }, [activeWeekdays, applyMode, fromDate, toDate]);

  if (!activeInstructor) return null;

  const existingLessonsCount = state.lessons.filter(
    (l) =>
      l.InstructorID === activeInstructor.InstructorID &&
      targetDates.includes(l.Date) &&
      l.Status !== 'Cancelled'
  ).length;

  const applyPreset = (preset: Array<{ StartTime: string; EndTime: string }>) => {
    setWindows(preset);
  };

  const applyRangeShortcut = (daysCount: number) => {
    setApplyMode('range');
    setToDate(addDays(fromDate, daysCount - 1));
  };

  const toggleWeekday = (dow: number) => {
    setActiveWeekdays((prev) =>
      prev.includes(dow) ? (prev.length > 1 ? prev.filter((x) => x !== dow) : prev) : [...prev, dow]
    );
  };

  const handleSave = () => {
    if (targetDates.length === 0) return;
    const validWindows = windows.filter(
      (w) => timeToMinutes(w.EndTime) > timeToMinutes(w.StartTime)
    );
    if (targetDates.length === 1) {
      replaceInstructorDayAvailability(activeInstructor.InstructorID, targetDates[0], validWindows);
    } else {
      replaceInstructorRangeAvailability(activeInstructor.InstructorID, targetDates, validWindows);
    }
    showToast(
      validWindows.length === 0
        ? `Closed ${activeInstructor.Name}'s availability for ${targetDates.length} ${targetDates.length === 1 ? 'day' : 'days'}.`
        : `Opened working hours for ${activeInstructor.Name} across ${targetDates.length} ${targetDates.length === 1 ? 'day' : 'days'}.`,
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
      aria-label={`Manage working hours for ${activeInstructor.Name}`}
    >
      <div
        className="w-full sm:max-w-xl max-h-[94vh] bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Clock className="w-5 h-5 text-sky-700 shrink-0" />
            <div>
              <h2 className="text-base font-extrabold text-slate-950">
                Instructor Working Hours (Advance Planner)
              </h2>
              <p className="text-xs text-slate-500">
                Define when an instructor is open for bookings — single day or weeks ahead
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close availability modal"
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Instructor Picker */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Instructor</label>
              <select
                value={activeInstructor.InstructorID}
                onChange={(e) => setSelectedInstId(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-950"
              >
                {teachingInstructors.map((inst) => (
                  <option key={inst.InstructorID} value={inst.InstructorID}>
                    {inst.Name} ({inst.Languages})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Apply To</label>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setApplyMode('single')}
                  className={`min-h-[36px] rounded-lg text-xs font-bold transition ${
                    applyMode === 'single'
                      ? 'bg-white text-slate-950 shadow-2xs'
                      : 'text-slate-600'
                  }`}
                >
                  Single Day
                </button>
                <button
                  type="button"
                  onClick={() => setApplyMode('range')}
                  className={`min-h-[36px] rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1 transition ${
                    applyMode === 'range'
                      ? 'bg-white text-slate-950 shadow-2xs'
                      : 'text-slate-600'
                  }`}
                >
                  <CalendarRange className="w-3.5 h-3.5" />
                  <span>Date Range</span>
                </button>
              </div>
            </div>
          </div>

          {/* Date or Advance Range Selector */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  {applyMode === 'single' ? 'Date' : 'From Date'}
                </label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => {
                    const next = e.target.value;
                    setFromDate(next);
                    if (toDate < next) setToDate(addDays(next, 6));
                  }}
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-mono tabular-nums font-bold text-slate-950"
                />
              </div>

              {applyMode === 'range' && (
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">To Date</label>
                  <input
                    type="date"
                    value={toDate}
                    min={fromDate}
                    onChange={(e) => setToDate(e.target.value)}
                    className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-mono tabular-nums font-bold text-slate-950"
                  />
                </div>
              )}
            </div>

            {applyMode === 'range' && (
              <>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-500 mr-1">Quick span:</span>
                  {[
                    { label: '7 Days', days: 7 },
                    { label: '14 Days', days: 14 },
                    { label: '30 Days', days: 30 },
                    { label: '60 Days', days: 60 },
                  ].map((s) => (
                    <button
                      key={s.days}
                      type="button"
                      onClick={() => applyRangeShortcut(s.days)}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-bold text-slate-800"
                    >
                      {s.label}
                    </button>
                  ))}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-bold text-slate-600">
                      Apply on weekdays ({targetDates.length} days matched)
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveWeekdays([1, 2, 3, 4, 5, 6])}
                      className="text-[11px] font-bold text-sky-700 hover:underline"
                    >
                      Mon–Sat
                    </button>
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {WEEKDAYS.map((wd) => {
                      const active = activeWeekdays.includes(wd.day);
                      return (
                        <button
                          key={wd.day}
                          type="button"
                          onClick={() => toggleWeekday(wd.day)}
                          className={`min-h-[36px] rounded-lg border text-xs font-bold transition ${
                            active
                              ? 'bg-slate-950 border-slate-950 text-white'
                              : 'bg-white border-slate-300 text-slate-500'
                          }`}
                        >
                          {wd.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>

          {existingLessonsCount > 0 && (
            <p className="text-xs text-slate-600 bg-sky-50 border border-sky-200 rounded-xl p-3">
              {activeInstructor.Name} currently has <strong>{existingLessonsCount}</strong> booked{' '}
              {existingLessonsCount === 1 ? 'lesson' : 'lessons'} in the selected{' '}
              {targetDates.length === 1 ? 'date' : `${targetDates.length}-day range`}. New bookings are strictly restricted to open windows below.
            </p>
          )}

          {/* Quick One-Tap Working Day Presets */}
          <div>
            <div className="text-xs font-bold text-slate-500 mb-2">Working Shift Presets</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => applyPreset([{ StartTime: '09:00', EndTime: '16:30' }])}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 text-left"
              >
                Full Day · 09:00–16:30
              </button>
              <button
                type="button"
                onClick={() =>
                  applyPreset([
                    { StartTime: '09:00', EndTime: '12:30' },
                    { StartTime: '14:00', EndTime: '16:30' },
                  ])
                }
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 text-left"
              >
                Split w/ Lunch Break
              </button>
              <button
                type="button"
                onClick={() => applyPreset([{ StartTime: '09:00', EndTime: '12:30' }])}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 text-left"
              >
                Morning · 09:00–12:30
              </button>
              <button
                type="button"
                onClick={() => applyPreset([])}
                className="min-h-[40px] px-3 rounded-xl border border-red-200 bg-red-50/50 hover:bg-red-50 text-xs font-semibold text-red-700 text-left"
              >
                Day Off (Close All)
              </button>
            </div>
          </div>

          {/* Editable Open Windows */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">Open Booking Windows</span>
              <button
                type="button"
                onClick={() => setWindows((prev) => [...prev, { StartTime: '13:00', EndTime: '16:00' }])}
                className="inline-flex items-center gap-1 text-xs font-bold text-sky-700 hover:text-sky-900"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Window</span>
              </button>
            </div>

            {windows.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-xs text-slate-500">
                No open hours — bookings will be completely blocked on selected{' '}
                {targetDates.length === 1 ? formatReadableDate(fromDate) : `${targetDates.length} days`}.
              </div>
            ) : (
              windows.map((w, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <select
                    value={w.StartTime}
                    onChange={(e) =>
                      setWindows((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, StartTime: e.target.value } : item))
                      )
                    }
                    className="flex-1 min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono tabular-nums"
                  >
                    {TIME_CHOICES.slice(0, -1).map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                  <span className="text-xs text-slate-400 font-semibold">to</span>
                  <select
                    value={w.EndTime}
                    onChange={(e) =>
                      setWindows((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, EndTime: e.target.value } : item))
                      )
                    }
                    className="flex-1 min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono tabular-nums"
                  >
                    {TIME_CHOICES.slice(1).map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setWindows((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Remove window"
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2.5">
          <span className="text-xs font-mono tabular-nums text-slate-600">
            {targetDates.length} {targetDates.length === 1 ? 'day' : 'days'} selected
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={targetDates.length === 0}
              onClick={handleSave}
              className="min-h-[44px] px-5 rounded-xl bg-slate-950 text-white text-sm font-bold hover:bg-slate-800 disabled:bg-slate-300"
            >
              Save for {targetDates.length} {targetDates.length === 1 ? 'Day' : 'Days'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
