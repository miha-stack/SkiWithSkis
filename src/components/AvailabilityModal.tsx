import React, { useEffect, useState } from 'react';
import { Clock, Plus, Trash2, X } from 'lucide-react';
import { Instructor } from '../types/skiSchool';
import { useSkiSchool } from '../context/SkiSchoolContext';
import { formatReadableDate, timeToMinutes } from '../utils/scheduling';

interface AvailabilityModalProps {
  instructor: Instructor | null;
  date: string;
  onClose: () => void;
}

const TIME_CHOICES = [
  '08:00', '08:30', '09:00', '09:30', '10:00', '10:30',
  '11:00', '11:30', '12:00', '12:30', '13:00', '13:30',
  '14:00', '14:30', '15:00', '15:30', '16:00', '16:30', '17:00',
];

export const AvailabilityModal: React.FC<AvailabilityModalProps> = ({
  instructor,
  date,
  onClose,
}) => {
  const { state, replaceInstructorDayAvailability, showToast } = useSkiSchool();
  const [windows, setWindows] = useState<Array<{ StartTime: string; EndTime: string }>>([]);

  useEffect(() => {
    if (!instructor) return;
    const existing = state.availability
      .filter((a) => a.InstructorID === instructor.InstructorID && a.Date === date && a.IsAvailable)
      .sort((a, b) => timeToMinutes(a.StartTime) - timeToMinutes(b.StartTime))
      .map((a) => ({ StartTime: a.StartTime, EndTime: a.EndTime }));
    setWindows(existing);
  }, [date, instructor, state.availability]);

  if (!instructor) return null;

  const existingLessonsCount = state.lessons.filter(
    (l) => l.InstructorID === instructor.InstructorID && l.Date === date && l.Status !== 'Cancelled'
  ).length;

  const applyPreset = (preset: Array<{ StartTime: string; EndTime: string }>) => {
    setWindows(preset);
  };

  const handleSave = () => {
    const validWindows = windows.filter((w) => timeToMinutes(w.EndTime) > timeToMinutes(w.StartTime));
    replaceInstructorDayAvailability(instructor.InstructorID, date, validWindows);
    showToast(
      validWindows.length === 0
        ? `Closed ${instructor.Name}'s availability on ${formatReadableDate(date)}.`
        : `Saved ${validWindows.length} open window${validWindows.length === 1 ? '' : 's'} for ${instructor.Name}.`,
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
      aria-label={`Manage availability for ${instructor.Name}`}
    >
      <div
        className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Clock className="w-5 h-5 text-sky-700" />
            <div>
              <h2 className="text-base font-extrabold text-slate-950">
                Open Hours · {instructor.Name}
              </h2>
              <p className="text-xs text-slate-500">{formatReadableDate(date)}</p>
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

        <div className="p-6 space-y-5">
          {existingLessonsCount > 0 && (
            <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl p-3">
              {instructor.Name} currently has <strong>{existingLessonsCount}</strong> booked{' '}
              {existingLessonsCount === 1 ? 'lesson' : 'lessons'} on this date. New bookings are strictly restricted to open windows below.
            </p>
          )}

          {/* Quick One-Tap Working Day Presets */}
          <div>
            <div className="text-xs font-bold text-slate-500 mb-2">Quick Presets</div>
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
                Day Off (Block All)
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
                No open hours — bookings are completely blocked for this day.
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
                      <option key={t} value={t}>
                        {t}
                      </option>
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
                      <option key={t} value={t}>
                        {t}
                      </option>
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

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-100"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="min-h-[44px] px-5 rounded-xl bg-slate-950 text-white text-sm font-bold hover:bg-slate-800"
          >
            Save Availability
          </button>
        </div>
      </div>
    </div>
  );
};
