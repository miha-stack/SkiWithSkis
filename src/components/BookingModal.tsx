import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, AlertTriangle, CalendarRange, CheckCircle2, Trash2, X } from 'lucide-react';
import { Lesson, LessonStatus, LessonType, SKILL_LEVELS } from '../types/skiSchool';
import { useSkiSchool } from '../context/SkiSchoolContext';
import {
  addDays,
  formatReadableDate,
  getDateStrip,
  validateBooking,
} from '../utils/scheduling';

interface BookingModalProps {
  isOpen: boolean;
  initialLesson?: Lesson | null;
  prefill?: {
    instructorId?: string;
    date?: string;
    startTime?: string;
    endTime?: string;
  };
  onClose: () => void;
}

const LESSON_TYPES: LessonType[] = [
  'Private 1-to-1',
  'Family Private',
  'Small Group Private',
  'Off-Piste Guiding',
  'Technical Clinic',
];

const LESSON_STATUSES: LessonStatus[] = ['Scheduled', 'In Progress', 'Completed', 'No-Show', 'Cancelled'];

const TIME_SLOTS = [
  '08:00', '08:30', '09:00', '09:30', '10:00', '10:30',
  '11:00', '11:30', '12:00', '12:30', '13:00', '13:30',
  '14:00', '14:30', '15:00', '15:30', '16:00', '16:30', '17:00',
];

export const BookingModal: React.FC<BookingModalProps> = ({
  isOpen,
  initialLesson,
  prefill,
  onClose,
}) => {
  const { state, upsertLesson, upsertLessonsBatch, deleteLesson, showToast } = useSkiSchool();

  const teachingInstructors = useMemo(
    () => state.instructors.filter((i) => i.Role !== 'Manager'),
    [state.instructors]
  );

  const isEditing = !!initialLesson;
  const [instructorId, setInstructorId] = useState('');
  const [clientId, setClientId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [date, setDate] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('12:00');
  const [lessonType, setLessonType] = useState<LessonType>('Private 1-to-1');
  const [status, setStatus] = useState<LessonStatus>('Scheduled');
  const [notes, setNotes] = useState('');
  const [multiDayEnabled, setMultiDayEnabled] = useState(false);
  const [selectedDates, setSelectedDates] = useState<string[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    if (initialLesson) {
      setInstructorId(initialLesson.InstructorID);
      setClientId(initialLesson.ClientID);
      setLocationId(initialLesson.LocationID);
      setDate(initialLesson.Date);
      setStartTime(initialLesson.StartTime);
      setEndTime(initialLesson.EndTime);
      setLessonType(initialLesson.LessonType);
      setStatus(initialLesson.Status);
      setNotes(initialLesson.Notes || '');
      setMultiDayEnabled(false);
      setSelectedDates([initialLesson.Date]);
    } else {
      const defaultDate = prefill?.date || new Date().toISOString().slice(0, 10);
      setInstructorId(prefill?.instructorId || teachingInstructors[0]?.InstructorID || '');
      setClientId(state.clients[0]?.ClientID || '');
      setLocationId(state.locations[0]?.LocationID || '');
      setDate(defaultDate);
      setStartTime(prefill?.startTime || '09:00');
      setEndTime(prefill?.endTime || '12:00');
      setLessonType('Private 1-to-1');
      setStatus('Scheduled');
      setNotes('');
      setMultiDayEnabled(false);
      setSelectedDates([defaultDate]);
    }
  }, [initialLesson, isOpen, prefill, state.clients, state.locations, teachingInstructors]);

  const multiDayOptions = useMemo(() => {
    if (!date) return [];
    return getDateStrip(date, 7);
  }, [date]);

  const activeDates = useMemo(() => {
    if (isEditing || !multiDayEnabled) return date ? [date] : [];
    return selectedDates.length > 0 ? [...selectedDates].sort() : [date];
  }, [date, isEditing, multiDayEnabled, selectedDates]);

  const validationsByDate = useMemo(() => {
    if (instructorId === 'UNASSIGNED') {
      const startParts = startTime.split(':').map(Number);
      const endParts = endTime.split(':').map(Number);
      const validRange = startParts[0] * 60 + startParts[1] < endParts[0] * 60 + endParts[1];
      return activeDates.map((d) => ({
        date: d,
        result: {
          isValid: validRange,
          errors: validRange ? [] : ['End time must be after start time.'],
          warnings: [],
        },
      }));
    }
    return activeDates.map((d) => ({
      date: d,
      result: validateBooking({
        instructorId,
        date: d,
        startTime,
        endTime,
        locationId,
        excludeLessonId: initialLesson?.LessonID,
        lessons: state.lessons,
        availability: state.availability,
        locations: state.locations,
        clients: state.clients,
      }),
    }));
  }, [
    activeDates,
    endTime,
    initialLesson?.LessonID,
    instructorId,
    locationId,
    startTime,
    state.availability,
    state.clients,
    state.lessons,
    state.locations,
  ]);

  const hasHardErrors = validationsByDate.some((v) => !v.result.isValid);
  const allWarnings = validationsByDate.flatMap((v) =>
    v.result.warnings.map((w) => (activeDates.length > 1 ? `${v.date}: ${w}` : w))
  );

  if (!isOpen) return null;

  const toggleDateSelection = (iso: string) => {
    setSelectedDates((prev) => {
      if (prev.includes(iso)) {
        if (prev.length === 1) return prev;
        return prev.filter((x) => x !== iso);
      }
      return [...prev, iso].sort();
    });
  };

  const applyConsecutivePreset = (daysCount: number) => {
    const list: string[] = [];
    for (let i = 0; i < daysCount; i++) {
      list.push(addDays(date, i));
    }
    setSelectedDates(list);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (hasHardErrors || !instructorId || !clientId || !locationId) return;

    const loc = state.locations.find((l) => l.LocationID === locationId);
    const client = state.clients.find((c) => c.ClientID === clientId);

    if (isEditing && initialLesson) {
      upsertLesson(
        {
          ...initialLesson,
          InstructorID: instructorId,
          ClientID: clientId,
          LocationID: locationId,
          Date: date,
          StartTime: startTime,
          EndTime: endTime,
          LessonType: lessonType,
          Status: status,
          Notes: notes,
        },
        {
          byManager: true,
          changeSummary: `Updated ${client?.Name || 'lesson'} (${startTime}–${endTime} at ${loc?.Name || 'meeting point'}).`,
        }
      );
      showToast('Lesson updated and queued for sync.', 'success');
      onClose();
      return;
    }

    const seriesId = activeDates.length > 1 ? `SER-${Date.now().toString(36).toUpperCase()}` : undefined;
    const newLessons: Lesson[] = activeDates.map((d, idx) => ({
      LessonID: `LES-${Date.now().toString(36).toUpperCase()}-${idx + 1}`,
      Date: d,
      StartTime: startTime,
      EndTime: endTime,
      InstructorID: instructorId,
      ClientID: clientId,
      LocationID: locationId,
      Status: 'Scheduled',
      LessonType: lessonType,
      Notes: notes,
      SeriesID: seriesId,
      UpdatedAt: new Date().toISOString(),
    }));

    upsertLessonsBatch(newLessons, {
      byManager: true,
      changeSummary: `New booking: ${client?.Name || 'Client'} at ${loc?.Name || 'Location'} (${startTime}–${endTime}).`,
    });

    showToast(
      newLessons.length > 1
        ? `Booked ${newLessons.length}-day series for ${client?.Name}.`
        : `Booked lesson for ${client?.Name}.`,
      'success'
    );
    onClose();
  };

  const handleDelete = () => {
    if (!initialLesson) return;
    deleteLesson(initialLesson.LessonID);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? 'Edit Lesson Booking' : 'New Lesson Booking'}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[94vh] bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-extrabold text-slate-950">
              {isEditing ? 'Edit Lesson Booking' : 'New Lesson Booking'}
            </h2>
            <p className="text-xs text-slate-500">
              Strict availability &amp; double-booking validation active
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking modal"
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Instructor & Client */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Ski Instructor
              </label>
              <select
                value={instructorId}
                onChange={(e) => setInstructorId(e.target.value)}
                required
                className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
              >
                <option value="UNASSIGNED">Unassigned (Hold in Dispatch Pool)</option>
                {teachingInstructors.map((inst) => (
                  <option key={inst.InstructorID} value={inst.InstructorID}>
                    {inst.Name} ({inst.Languages})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Client
              </label>
              <select
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                required
                className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
              >
                {state.clients.map((c) => (
                  <option key={c.ClientID} value={c.ClientID}>
                    {c.Name} · {SKILL_LEVELS[c.SkillLevel].shortLabel}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Meeting Point Selector with Color Swatch Preview */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Meeting Point / Location
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {state.locations.map((loc) => {
                const selected = loc.LocationID === locationId;
                return (
                  <button
                    key={loc.LocationID}
                    type="button"
                    onClick={() => setLocationId(loc.LocationID)}
                    className={`min-h-[50px] px-3 py-2 rounded-xl border text-left transition flex items-center gap-2.5 ${
                      selected
                        ? 'border-slate-950 bg-slate-950 text-white'
                        : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-sm shrink-0 ring-1 ring-white/40"
                      style={{ backgroundColor: loc.PinColor }}
                    />
                    <span className="min-w-0">
                      <span className="block text-xs font-bold truncate">{loc.Name}</span>
                      <span
                        className={`block text-[11px] truncate ${
                          selected ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {loc.ResortArea}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Date & Time Range */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                {multiDayEnabled ? 'Start Date' : 'Date'}
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => {
                  const next = e.target.value;
                  setDate(next);
                  if (!multiDayEnabled) {
                    setSelectedDates([next]);
                  } else {
                    setSelectedDates([next, addDays(next, 1), addDays(next, 2)]);
                  }
                }}
                required
                className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono tabular-nums text-slate-900 focus:border-sky-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Start Time
              </label>
              <select
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono tabular-nums text-slate-900 focus:border-sky-600 focus:outline-none"
              >
                {TIME_SLOTS.slice(0, -1).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                End Time
              </label>
              <select
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono tabular-nums text-slate-900 focus:border-sky-600 focus:outline-none"
              >
                {TIME_SLOTS.slice(1).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Multi-Day Booking Generator (Create Mode) */}
          {!isEditing && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={multiDayEnabled}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setMultiDayEnabled(next);
                      if (next && date) {
                        setSelectedDates([date, addDays(date, 1), addDays(date, 2)]);
                      } else if (date) {
                        setSelectedDates([date]);
                      }
                    }}
                    className="w-4 h-4 rounded border-slate-300 text-sky-700 focus:ring-sky-600"
                  />
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                    <CalendarRange className="w-4 h-4 text-sky-700" />
                    <span>Multi-Day Booking Generator</span>
                  </span>
                </label>

                {multiDayEnabled && (
                  <div className="flex items-center gap-1.5">
                    {[3, 5, 6].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => applyConsecutivePreset(n)}
                        className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        {n} Days
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {multiDayEnabled && (
                <div className="grid grid-cols-7 gap-1.5 pt-1">
                  {multiDayOptions.map((d) => {
                    const checked = selectedDates.includes(d.iso);
                    const dayCheck = validationsByDate.find((v) => v.date === d.iso);
                    const hasErr = checked && dayCheck && !dayCheck.result.isValid;
                    return (
                      <button
                        key={d.iso}
                        type="button"
                        onClick={() => toggleDateSelection(d.iso)}
                        className={`min-h-[56px] rounded-xl border text-center flex flex-col items-center justify-center transition ${
                          hasErr
                            ? 'bg-red-50 border-red-400 text-red-900'
                            : checked
                            ? 'bg-sky-700 border-sky-700 text-white'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <span className="text-[11px] font-medium opacity-80">{d.dayShort}</span>
                        <span className="text-sm font-bold font-mono tabular-nums">{d.dayNum}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Lesson Type & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Lesson Type
              </label>
              <select
                value={lessonType}
                onChange={(e) => setLessonType(e.target.value as LessonType)}
                className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 focus:border-sky-600 focus:outline-none"
              >
                {LESSON_TYPES.map((lt) => (
                  <option key={lt} value={lt}>
                    {lt}
                  </option>
                ))}
              </select>
            </div>

            {isEditing && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as LessonStatus)}
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 focus:border-sky-600 focus:outline-none"
                >
                  {LESSON_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Dispatch / Session Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Meeting details, chalet pickup note, or focus areas..."
              className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
            />
          </div>

          {/* LIVE VALIDATION RESULTS (Hard Blocking vs Non-Blocking Transit Warnings) */}
          <div className="space-y-2.5">
            {hasHardErrors ? (
              <div className="rounded-xl border border-red-300 bg-red-50 p-4 text-red-900 space-y-2">
                <div className="flex items-center gap-2 text-sm font-bold">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>Booking Strictly Blocked</span>
                </div>
                <ul className="text-xs space-y-1 list-disc list-inside leading-relaxed">
                  {validationsByDate.map((v) =>
                    v.result.errors.map((err, i) => (
                      <li key={`${v.date}-${i}`}>
                        {activeDates.length > 1 ? <strong>{formatReadableDate(v.date)}: </strong> : null}
                        {err}
                      </li>
                    ))
                  )}
                </ul>
              </div>
            ) : (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-900 flex items-center gap-2 text-xs font-semibold">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  {instructorId === 'UNASSIGNED'
                    ? `Ready: Will be queued in the Unassigned Dispatch Pool (${activeDates.length} ${activeDates.length === 1 ? 'day' : 'days'}) for drag-and-drop assignment.`
                    : `Verified: Instructor availability open & zero double-booking conflicts across ${activeDates.length} ${activeDates.length === 1 ? 'day' : 'days'}.`}
                </span>
              </div>
            )}

            {allWarnings.length > 0 && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950 space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-bold">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Transit Buffer Warning (Non-Blocking)</span>
                </div>
                <ul className="text-xs space-y-1 list-disc list-inside leading-relaxed">
                  {allWarnings.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </form>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          {isEditing ? (
            <button
              type="button"
              onClick={handleDelete}
              className="min-h-[44px] px-3.5 inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white text-red-700 text-xs font-bold hover:bg-red-50 transition"
            >
              <Trash2 className="w-4 h-4" />
              <span>Delete</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-100 transition"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={hasHardErrors}
              onClick={handleSubmit}
              className={`min-h-[44px] px-5 rounded-xl text-sm font-bold transition whitespace-nowrap ${
                hasHardErrors
                  ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                  : allWarnings.length > 0
                  ? 'bg-amber-600 text-white hover:bg-amber-700'
                  : 'bg-slate-950 text-white hover:bg-slate-800'
              }`}
            >
              {isEditing
                ? 'Save Changes'
                : activeDates.length > 1
                ? `Book ${activeDates.length} Days`
                : allWarnings.length > 0
                ? 'Book Anyway'
                : 'Confirm Booking'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
