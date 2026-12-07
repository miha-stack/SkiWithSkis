import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CalendarRange,
  CheckCircle2,
  Clock,
  Minus,
  Plus,
  SlidersHorizontal,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  AgeGroup,
  Client,
  Instructor,
  Lesson,
  LessonStatus,
  LessonType,
  SKILL_LEVELS,
  SkillLevelNumber,
} from '../types/skiSchool';
import { useSkiSchool } from '../context/SkiSchoolContext';
import {
  addDays,
  formatReadableDate,
  getDateStrip,
  getLessonDurationHours,
  minutesToTime,
  timeToMinutes,
  validateBooking,
} from '../utils/scheduling';

interface BookingModalProps {
  isOpen: boolean;
  initialLesson?: Lesson | null;
  prefill?: {
    instructorId?: string;
    clientId?: string;
    locationId?: string;
    date?: string;
    startTime?: string;
    endTime?: string;
  };
  onClose: () => void;
}

interface DayOverride {
  startTime: string;
  endTime: string;
  instructorId: string;
  locationId: string;
}

const LESSON_TYPES: LessonType[] = [
  'Private 1-to-1',
  'Family Private',
  'Small Group Private',
  'Off-Piste Guiding',
  'Technical Clinic',
];

const LESSON_STATUSES: LessonStatus[] = [
  'Scheduled',
  'In Progress',
  'Completed',
  'No-Show',
  'Cancelled',
];

const TIME_SLOTS = [
  '07:30', '08:00', '08:15', '08:30', '08:45',
  '09:00', '09:15', '09:30', '09:45',
  '10:00', '10:15', '10:30', '10:45',
  '11:00', '11:15', '11:30', '11:45',
  '12:00', '12:15', '12:30', '12:45',
  '13:00', '13:15', '13:30', '13:45',
  '14:00', '14:15', '14:30', '14:45',
  '15:00', '15:15', '15:30', '15:45',
  '16:00', '16:15', '16:30', '16:45',
  '17:00', '17:30',
];

const DURATION_PRESETS = [
  { label: '1h', minutes: 60 },
  { label: '2h', minutes: 120 },
  { label: '3h', minutes: 180 },
  { label: '4h', minutes: 240 },
  { label: 'AM 09–12', start: '09:00', end: '12:00' },
  { label: 'PM 13–16', start: '13:00', end: '16:00' },
  { label: 'Full 09–16', start: '09:00', end: '16:00' },
];

const INSTRUCTOR_COLORS = ['#0284C7', '#059669', '#D97706', '#7C3AED', '#DC2626', '#0891B2'];

export const BookingModal: React.FC<BookingModalProps> = ({
  isOpen,
  initialLesson,
  prefill,
  onClose,
}) => {
  const {
    state,
    upsertClient,
    upsertInstructor,
    replaceInstructorDayAvailability,
    upsertLesson,
    upsertLessonsBatch,
    deleteLesson,
    showToast,
  } = useSkiSchool();

  const teachingInstructors = useMemo(
    () => state.instructors.filter((i) => i.Role !== 'Manager'),
    [state.instructors]
  );

  const isEditing = !!initialLesson;
  const [instructorId, setInstructorId] = useState('');
  const [clientId, setClientId] = useState('');
  const [groupSize, setGroupSize] = useState<number>(1);
  const [extraClientIds, setExtraClientIds] = useState<string[]>([]);

  // Inline New Client state
  const [creatingNewClient, setCreatingNewClient] = useState(false);
  const [newClientName, setNewClientName] = useState('');
  const [newClientPhone, setNewClientPhone] = useState('');
  const [newClientAgeGroup, setNewClientAgeGroup] = useState<AgeGroup>('Adult');
  const [newClientSkillLevel, setNewClientSkillLevel] = useState<SkillLevelNumber>(1);
  const [newClientEquipNotes, setNewClientEquipNotes] = useState('');

  // Inline New Instructor state
  const [creatingNewInstructor, setCreatingNewInstructor] = useState(false);
  const [newInstName, setNewInstName] = useState('');
  const [newInstLanguages, setNewInstLanguages] = useState('English, Slovenian');
  const [newInstRate, setNewInstRate] = useState('55');

  const [locationId, setLocationId] = useState('');
  const [date, setDate] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('12:00');
  const [lessonType, setLessonType] = useState<LessonType>('Private 1-to-1');
  const [status, setStatus] = useState<LessonStatus>('Scheduled');
  const [notes, setNotes] = useState('');
  const [multiDayEnabled, setMultiDayEnabled] = useState(false);
  const [selectedDates, setSelectedDates] = useState<string[]>([]);
  const [customizePerDay, setCustomizePerDay] = useState(false);
  const [dayOverrides, setDayOverrides] = useState<Record<string, DayOverride>>({});

  useEffect(() => {
    if (!isOpen) return;
    if (initialLesson) {
      setInstructorId(initialLesson.InstructorID);
      setClientId(initialLesson.ClientID);
      setGroupSize(initialLesson.GroupSize || 1);
      setExtraClientIds([]);
      setCreatingNewClient(false);
      setNewClientName('');
      setNewClientPhone('');
      setNewClientEquipNotes('');
      setCreatingNewInstructor(false);
      setNewInstName('');
      setLocationId(initialLesson.LocationID);
      setDate(initialLesson.Date);
      setStartTime(initialLesson.StartTime);
      setEndTime(initialLesson.EndTime);
      setLessonType(initialLesson.LessonType);
      setStatus(initialLesson.Status);
      setNotes(initialLesson.Notes || '');
      setMultiDayEnabled(false);
      setCustomizePerDay(false);
      setDayOverrides({});
      setSelectedDates([initialLesson.Date]);
    } else {
      const defaultDate = prefill?.date || new Date().toISOString().slice(0, 10);
      setInstructorId(prefill?.instructorId || 'UNASSIGNED');
      setClientId(prefill?.clientId || state.clients[0]?.ClientID || '');
      setGroupSize(1);
      setExtraClientIds([]);
      setCreatingNewClient(false);
      setNewClientName('');
      setNewClientPhone('');
      setNewClientAgeGroup('Adult');
      setNewClientSkillLevel(1);
      setNewClientEquipNotes('');
      setCreatingNewInstructor(false);
      setNewInstName('');
      setNewInstLanguages('English, Slovenian');
      setNewInstRate('55');
      setLocationId(prefill?.locationId || state.locations[0]?.LocationID || '');
      setDate(defaultDate);
      setStartTime(prefill?.startTime || '09:00');
      setEndTime(prefill?.endTime || '12:00');
      setLessonType('Private 1-to-1');
      setStatus('Scheduled');
      setNotes('');
      setMultiDayEnabled(false);
      setCustomizePerDay(false);
      setDayOverrides({});
      setSelectedDates([defaultDate]);
    }
  }, [initialLesson, isOpen, prefill, state.clients, state.locations]);

  const multiDayOptions = useMemo(() => {
    if (!date) return [];
    return getDateStrip(date, 7);
  }, [date]);

  const activeDates = useMemo(() => {
    if (isEditing || !multiDayEnabled) return date ? [date] : [];
    return selectedDates.length > 0 ? [...selectedDates].sort() : [date];
  }, [date, isEditing, multiDayEnabled, selectedDates]);

  const getEffectiveDayPlan = (d: string): DayOverride => {
    if (customizePerDay && dayOverrides[d]) return dayOverrides[d];
    return {
      startTime,
      endTime,
      instructorId,
      locationId,
    };
  };

  // Evaluate live availability status for EVERY instructor across the selected date(s) & hours
  const instructorAvailabilityStatus = useMemo(() => {
    const statusMap = new Map<string, 'free' | 'warning' | 'busy'>();
    teachingInstructors.forEach((inst) => {
      let hasErr = false;
      let hasWarn = false;
      for (const d of activeDates) {
        const res = validateBooking({
          instructorId: inst.InstructorID,
          date: d,
          startTime,
          endTime,
          locationId,
          excludeLessonId: initialLesson?.LessonID,
          lessons: state.lessons,
          availability: state.availability,
          locations: state.locations,
          clients: state.clients,
        });
        if (!res.isValid) {
          hasErr = true;
          break;
        }
        if (res.warnings.length > 0) hasWarn = true;
      }
      statusMap.set(inst.InstructorID, hasErr ? 'busy' : hasWarn ? 'warning' : 'free');
    });
    return statusMap;
  }, [
    activeDates,
    endTime,
    initialLesson?.LessonID,
    locationId,
    startTime,
    state.availability,
    state.clients,
    state.lessons,
    state.locations,
    teachingInstructors,
  ]);

  const validationsByDate = useMemo(() => {
    return activeDates.map((d) => {
      const plan = getEffectiveDayPlan(d);
      if (plan.instructorId === 'UNASSIGNED') {
        const validRange = timeToMinutes(plan.endTime) > timeToMinutes(plan.startTime);
        return {
          date: d,
          plan,
          result: {
            isValid: validRange,
            errors: validRange ? [] : ['End time must be after start time.'],
            warnings: [],
          },
        };
      }
      return {
        date: d,
        plan,
        result: validateBooking({
          instructorId: plan.instructorId,
          date: d,
          startTime: plan.startTime,
          endTime: plan.endTime,
          locationId: plan.locationId,
          excludeLessonId: initialLesson?.LessonID,
          lessons: state.lessons,
          availability: state.availability,
          locations: state.locations,
          clients: state.clients,
        }),
      };
    });
  }, [
    activeDates,
    customizePerDay,
    dayOverrides,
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

  const totalHours = useMemo(
    () =>
      validationsByDate.reduce(
        (sum, v) => sum + Math.max(0, getLessonDurationHours(v.plan.startTime, v.plan.endTime)),
        0
      ),
    [validationsByDate]
  );

  const hasHardErrors = validationsByDate.some((v) => !v.result.isValid);
  const allWarnings = validationsByDate.flatMap((v) =>
    v.result.warnings.map((w) => (activeDates.length > 1 ? `${formatReadableDate(v.date)}: ${w}` : w))
  );

  if (!isOpen) return null;

  const applyDurationPreset = (preset: (typeof DURATION_PRESETS)[number]) => {
    if ('start' in preset && preset.start && preset.end) {
      setStartTime(preset.start);
      setEndTime(preset.end);
      return;
    }
    if ('minutes' in preset && preset.minutes) {
      const startMin = timeToMinutes(startTime);
      const nextEnd = Math.min(18 * 60, startMin + preset.minutes);
      setEndTime(minutesToTime(nextEnd));
    }
  };

  const handleQuickCreateInstructor = () => {
    const trimmed = newInstName.trim();
    if (!trimmed) return;
    const newId = `INS-${Date.now().toString(36).toUpperCase()}`;
    const color = INSTRUCTOR_COLORS[state.instructors.length % INSTRUCTOR_COLORS.length];
    const parsedRate = Number(newInstRate);
    const created: Instructor = {
      InstructorID: newId,
      Name: trimmed,
      Phone: '',
      Email: '',
      Role: 'Instructor',
      Languages: newInstLanguages.trim() || 'English',
      Certifications: 'Alpine Ski Instructor',
      ColorCode: color,
      HourlyRateEUR: Number.isFinite(parsedRate) && parsedRate > 0 ? parsedRate : 55,
    };
    upsertInstructor(created);
    // Open standard 08:00–17:00 availability on the selected booking days so the manager can book them immediately
    activeDates.forEach((d) => {
      replaceInstructorDayAvailability(newId, d, [{ StartTime: '08:00', EndTime: '17:00' }]);
    });
    setInstructorId(newId);
    setCreatingNewInstructor(false);
    setNewInstName('');
    showToast(`Added ${trimmed} with open 08:00–17:00 availability.`, 'success');
  };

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

  const updateDayOverride = (d: string, patch: Partial<DayOverride>) => {
    setDayOverrides((prev) => {
      const base = prev[d] || { startTime, endTime, instructorId, locationId };
      return { ...prev, [d]: { ...base, ...patch } };
    });
  };

  const toggleExtraClient = (id: string) => {
    setExtraClientIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const hasValidClient = creatingNewClient ? newClientName.trim().length > 0 : !!clientId;
    if (hasHardErrors || !hasValidClient || !locationId) return;

    let resolvedClientId = clientId;
    let resolvedClientName = state.clients.find((c) => c.ClientID === clientId)?.Name || 'Client';

    if (creatingNewClient && !isEditing) {
      const newId = `CLI-${Date.now().toString(36).toUpperCase()}`;
      const newClient: Client = {
        ClientID: newId,
        Name: newClientName.trim(),
        Phone: newClientPhone.trim() || '+386 40 000 000',
        WhatsApp: newClientPhone.trim() || '+386 40 000 000',
        Email: '',
        SkillLevel: newClientSkillLevel,
        AgeGroup: newClientAgeGroup,
        EquipmentNotes: newClientEquipNotes.trim(),
        GeneralNotes: notes.trim(),
      };
      upsertClient(newClient);
      resolvedClientId = newId;
      resolvedClientName = newClient.Name;
    }

    const extraNames = extraClientIds
      .map((id) => state.clients.find((c) => c.ClientID === id)?.Name)
      .filter(Boolean) as string[];
    const combinedNotes = [
      extraNames.length > 0 ? `Additional skiers: ${extraNames.join(', ')}` : '',
      notes.trim(),
    ]
      .filter(Boolean)
      .join(' · ');

    const effectiveGroupSize = Math.max(groupSize, 1 + extraNames.length);

    if (isEditing && initialLesson) {
      const loc = state.locations.find((l) => l.LocationID === locationId);
      upsertLesson(
        {
          ...initialLesson,
          InstructorID: instructorId,
          ClientID: resolvedClientId,
          LocationID: locationId,
          Date: date,
          StartTime: startTime,
          EndTime: endTime,
          LessonType: lessonType,
          Status: status,
          GroupSize: effectiveGroupSize,
          Notes: combinedNotes,
        },
        {
          byManager: true,
          changeSummary: `Updated ${resolvedClientName} (${startTime}–${endTime} at ${loc?.Name || 'meeting point'}).`,
        }
      );
      showToast('Lesson updated and queued for sync.', 'success');
      onClose();
      return;
    }

    const seriesId = activeDates.length > 1 ? `SER-${Date.now().toString(36).toUpperCase()}` : undefined;
    const nowIso = new Date().toISOString();
    const newLessons: Lesson[] = validationsByDate.map((v, idx) => ({
      LessonID: `LES-${Date.now().toString(36).toUpperCase()}-${idx + 1}`,
      Date: v.date,
      StartTime: v.plan.startTime,
      EndTime: v.plan.endTime,
      InstructorID: v.plan.instructorId,
      ClientID: resolvedClientId,
      LocationID: v.plan.locationId,
      Status: 'Scheduled',
      LessonType: lessonType,
      GroupSize: effectiveGroupSize,
      Notes: combinedNotes,
      SeriesID: seriesId,
      UpdatedAt: nowIso,
    }));

    const firstLoc = state.locations.find((l) => l.LocationID === newLessons[0].LocationID);
    upsertLessonsBatch(newLessons, {
      byManager: true,
      changeSummary: `New booking: ${resolvedClientName} (${totalHours.toFixed(1)}h across ${newLessons.length}d at ${firstLoc?.Name || 'Location'}).`,
    });

    showToast(
      `Booked ${resolvedClientName}: ${newLessons.length} ${newLessons.length === 1 ? 'day' : 'days'} · ${totalHours.toFixed(1)}h.`,
      'success'
    );
    onClose();
  };

  const handleDelete = () => {
    if (!initialLesson) return;
    deleteLesson(initialLesson.LessonID);
    onClose();
  };

  const otherClients = state.clients.filter((c) => c.ClientID !== clientId);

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
              Choose clients, instructors (with live availability), hours &amp; meeting points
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
          {/* 1. CLIENT(S) & INSTRUCTOR */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Client selector + inline + New Client */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-slate-700">Client(s)</label>
                {!isEditing && (
                  <button
                    type="button"
                    onClick={() => setCreatingNewClient((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-700 hover:text-sky-900"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{creatingNewClient ? 'Use Existing' : '+ New Client'}</span>
                  </button>
                )}
              </div>

              {creatingNewClient && !isEditing ? (
                <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50/50 p-2.5">
                  <input
                    type="text"
                    required
                    value={newClientName}
                    onChange={(e) => setNewClientName(e.target.value)}
                    placeholder="Client full name *"
                    className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-950"
                  />
                  <div className="grid grid-cols-3 gap-1.5">
                    <input
                      type="tel"
                      value={newClientPhone}
                      onChange={(e) => setNewClientPhone(e.target.value)}
                      placeholder="Phone"
                      className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-2 text-xs font-mono text-slate-950"
                    />
                    <select
                      value={newClientAgeGroup}
                      onChange={(e) => setNewClientAgeGroup(e.target.value as AgeGroup)}
                      className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-1.5 text-xs font-semibold text-slate-900"
                    >
                      <option value="Child">Child</option>
                      <option value="Teen">Teen</option>
                      <option value="Adult">Adult</option>
                    </select>
                    <select
                      value={newClientSkillLevel}
                      onChange={(e) => setNewClientSkillLevel(Number(e.target.value) as SkillLevelNumber)}
                      className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-1.5 text-xs font-semibold text-slate-900"
                    >
                      {([1, 2, 3, 4, 5] as SkillLevelNumber[]).map((lvl) => (
                        <option key={lvl} value={lvl}>L{lvl}</option>
                      ))}
                    </select>
                  </div>
                  <input
                    type="text"
                    value={newClientEquipNotes}
                    onChange={(e) => setNewClientEquipNotes(e.target.value)}
                    placeholder="Gear / language / medical notes (optional)"
                    className="w-full min-h-[34px] rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-800"
                  />
                </div>
              ) : (
                <div className="space-y-2">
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

                  {/* Optional extra clients on the same lesson */}
                  {!isEditing && otherClients.length > 0 && (
                    <details className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs">
                      <summary className="cursor-pointer font-bold text-slate-700 select-none">
                        + Add co-skiers to this lesson
                        {extraClientIds.length > 0 ? ` (${extraClientIds.length} added)` : ''}
                      </summary>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {otherClients.slice(0, 10).map((c) => {
                          const picked = extraClientIds.includes(c.ClientID);
                          return (
                            <button
                              key={c.ClientID}
                              type="button"
                              onClick={() => toggleExtraClient(c.ClientID)}
                              className={`px-2 py-1 rounded-md border text-[11px] font-semibold transition ${
                                picked
                                  ? 'bg-sky-700 border-sky-700 text-white'
                                  : 'bg-white border-slate-300 text-slate-700 hover:border-slate-400'
                              }`}
                            >
                              {picked ? '✓ ' : '+ '}
                              {c.Name}
                            </button>
                          );
                        })}
                      </div>
                    </details>
                  )}
                </div>
              )}
            </div>

            {/* Instructor selector with LIVE availability + inline + New Instructor */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-slate-700">Ski Instructor</label>
                <button
                  type="button"
                  onClick={() => setCreatingNewInstructor((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-700 hover:text-sky-900"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{creatingNewInstructor ? 'Cancel' : '+ New Instructor'}</span>
                </button>
              </div>

              {creatingNewInstructor ? (
                <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/50 p-2.5">
                  <input
                    type="text"
                    value={newInstName}
                    onChange={(e) => setNewInstName(e.target.value)}
                    placeholder="Instructor full name *"
                    className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-950"
                  />
                  <div className="grid grid-cols-3 gap-1.5">
                    <input
                      type="text"
                      value={newInstLanguages}
                      onChange={(e) => setNewInstLanguages(e.target.value)}
                      placeholder="Languages"
                      className="col-span-2 min-h-[36px] rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900"
                    />
                    <input
                      type="number"
                      min={1}
                      value={newInstRate}
                      onChange={(e) => setNewInstRate(e.target.value)}
                      placeholder="€/h"
                      className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-2 text-xs font-mono text-slate-950"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleQuickCreateInstructor}
                    disabled={!newInstName.trim()}
                    className="w-full min-h-[36px] rounded-lg bg-slate-950 text-white text-xs font-bold hover:bg-slate-800 disabled:bg-slate-300"
                  >
                    Create &amp; Select Instructor (Open 08–17)
                  </button>
                </div>
              ) : (
                <select
                  value={instructorId}
                  onChange={(e) => setInstructorId(e.target.value)}
                  required
                  className={`w-full min-h-[46px] rounded-xl border px-3 text-sm font-semibold focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 ${
                    instructorId === 'UNASSIGNED'
                      ? 'border-amber-400 bg-amber-50 text-amber-950'
                      : 'border-slate-300 bg-white text-slate-900'
                  }`}
                >
                  <option value="UNASSIGNED">Unassigned (Hold in Sold Hours Pool)</option>
                  {teachingInstructors.map((inst) => {
                    const st = instructorAvailabilityStatus.get(inst.InstructorID);
                    const tag =
                      st === 'free' ? '✓ Free' : st === 'warning' ? '⚠ Tight transit' : '✕ Busy / Off';
                    return (
                      <option key={inst.InstructorID} value={inst.InstructorID}>
                        {tag} · {inst.Name} ({inst.Languages})
                      </option>
                    );
                  })}
                </select>
              )}
            </div>
          </div>

          {/* 2. DATE & HOURS (with 1-tap Duration Presets) */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                <Clock className="w-3.5 h-3.5 text-sky-700" />
                <span>Date &amp; Hours</span>
                <span className="font-mono tabular-nums text-sky-700">
                  ({totalHours.toFixed(1)}h total)
                </span>
              </span>
              <div className="flex flex-wrap items-center gap-1">
                {DURATION_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => applyDurationPreset(p)}
                    className="px-2 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-mono font-bold text-slate-800 transition"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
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
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono tabular-nums text-slate-900 focus:border-sky-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Start Time
                </label>
                <select
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono tabular-nums text-slate-900 focus:border-sky-600 focus:outline-none"
                >
                  {TIME_SLOTS.slice(0, -1).map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  End Time
                </label>
                <select
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono tabular-nums text-slate-900 focus:border-sky-600 focus:outline-none"
                >
                  {TIME_SLOTS.slice(1).map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* 3. MULTI-DAY GENERATOR & PER-DAY CUSTOM HOURS/INSTRUCTOR */}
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
                        setCustomizePerDay(false);
                      }
                    }}
                    className="w-4 h-4 rounded border-slate-300 text-sky-700 focus:ring-sky-600"
                  />
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                    <CalendarRange className="w-4 h-4 text-sky-700" />
                    <span>Multi-Day Booking</span>
                  </span>
                </label>

                {multiDayEnabled && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[2, 3, 5, 6].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => applyConsecutivePreset(n)}
                        className={`px-2.5 py-1 rounded-lg border text-xs font-bold transition ${
                          selectedDates.length === n
                            ? 'bg-slate-950 text-white border-slate-950'
                            : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {n} Days
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {multiDayEnabled && (
                <>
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
                          className={`min-h-[52px] rounded-xl border text-center flex flex-col items-center justify-center transition ${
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

                  {/* Per-day custom hours / instructor toggle */}
                  {activeDates.length > 1 && (
                    <div className="pt-2 border-t border-slate-200 space-y-2.5">
                      <button
                        type="button"
                        onClick={() => setCustomizePerDay((v) => !v)}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-700 hover:text-sky-900"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        <span>
                          {customizePerDay
                            ? 'Use same hours & instructor for all days'
                            : 'Customize hours, instructor or location per day'}
                        </span>
                      </button>

                      {customizePerDay && (
                        <div className="space-y-2">
                          {activeDates.map((d) => {
                            const plan = getEffectiveDayPlan(d);
                            const v = validationsByDate.find((item) => item.date === d);
                            const hasErr = v && !v.result.isValid;
                            return (
                              <div
                                key={d}
                                className={`grid grid-cols-1 sm:grid-cols-[110px_88px_88px_1fr] gap-2 items-center p-2 rounded-lg border ${
                                  hasErr ? 'border-red-300 bg-red-50/50' : 'border-slate-200 bg-white'
                                }`}
                              >
                                <span className="text-xs font-bold text-slate-900 truncate">
                                  {formatReadableDate(d).replace(/,.*$/, '')}
                                </span>
                                <select
                                  aria-label={`Start time ${d}`}
                                  value={plan.startTime}
                                  onChange={(e) => updateDayOverride(d, { startTime: e.target.value })}
                                  className="min-h-[34px] rounded-md border border-slate-300 bg-white px-2 text-xs font-mono tabular-nums"
                                >
                                  {TIME_SLOTS.slice(0, -1).map((t) => (
                                    <option key={t} value={t}>{t}</option>
                                  ))}
                                </select>
                                <select
                                  aria-label={`End time ${d}`}
                                  value={plan.endTime}
                                  onChange={(e) => updateDayOverride(d, { endTime: e.target.value })}
                                  className="min-h-[34px] rounded-md border border-slate-300 bg-white px-2 text-xs font-mono tabular-nums"
                                >
                                  {TIME_SLOTS.slice(1).map((t) => (
                                    <option key={t} value={t}>{t}</option>
                                  ))}
                                </select>
                                <select
                                  aria-label={`Instructor ${d}`}
                                  value={plan.instructorId}
                                  onChange={(e) => updateDayOverride(d, { instructorId: e.target.value })}
                                  className="min-h-[34px] rounded-md border border-slate-300 bg-white px-2 text-xs font-semibold"
                                >
                                  <option value="UNASSIGNED">Unassigned Pool</option>
                                  {teachingInstructors.map((inst) => (
                                    <option key={inst.InstructorID} value={inst.InstructorID}>
                                      {inst.Name}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* 4. MEETING POINT */}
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
                    className={`min-h-[48px] px-3 py-2 rounded-xl border text-left transition flex items-center gap-2.5 ${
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

          {/* 5. LESSON TYPE, SKIERS COUNT & STATUS */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Lesson Type
              </label>
              <select
                value={lessonType}
                onChange={(e) => setLessonType(e.target.value as LessonType)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 focus:border-sky-600 focus:outline-none"
              >
                {LESSON_TYPES.map((lt) => (
                  <option key={lt} value={lt}>{lt}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Number of Skiers
              </label>
              <div className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-2 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setGroupSize((n) => Math.max(1, n - 1))}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-700 hover:bg-slate-100"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="text-sm font-mono tabular-nums font-extrabold text-slate-950">
                  {Math.max(groupSize, 1 + extraClientIds.length)}
                </span>
                <button
                  type="button"
                  onClick={() => setGroupSize((n) => Math.min(12, n + 1))}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-700 hover:bg-slate-100"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {isEditing ? (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as LessonStatus)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 focus:border-sky-600 focus:outline-none"
                >
                  {LESSON_STATUSES.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="flex flex-col justify-end">
                <div className="min-h-[44px] rounded-xl bg-slate-100 px-3 flex items-center justify-between text-xs">
                  <span className="text-slate-600 font-semibold">Total Hours</span>
                  <span className="font-mono tabular-nums font-extrabold text-slate-950">
                    {totalHours.toFixed(1)}h
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* 6. NOTES */}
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

          {/* LIVE VALIDATION RESULTS */}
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
                  Ready: {activeDates.length} {activeDates.length === 1 ? 'day' : 'days'} ·{' '}
                  <strong className="font-mono tabular-nums">{totalHours.toFixed(1)}h</strong> total
                  {validationsByDate.every((v) => v.plan.instructorId === 'UNASSIGNED')
                    ? ' (queued in Unassigned Sold Hours Pool)'
                    : ' · verified open availability & zero conflicts'}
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
              disabled={hasHardErrors || (creatingNewClient && !newClientName.trim())}
              onClick={handleSubmit}
              className={`min-h-[44px] px-5 rounded-xl text-sm font-bold transition whitespace-nowrap ${
                hasHardErrors || (creatingNewClient && !newClientName.trim())
                  ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                  : allWarnings.length > 0
                  ? 'bg-amber-600 text-white hover:bg-amber-700'
                  : 'bg-slate-950 text-white hover:bg-slate-800'
              }`}
            >
              {isEditing
                ? 'Save Changes'
                : activeDates.length > 1
                ? `Book ${activeDates.length} Days (${totalHours.toFixed(1)}h)`
                : allWarnings.length > 0
                ? 'Book Anyway'
                : `Confirm (${totalHours.toFixed(1)}h)`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
