import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CalendarRange,
  CheckCircle2,
  Clock,
  Inbox,
  Minus,
  Plus,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  AgeGroup,
  Client,
  Lesson,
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
  timeToMinutes,
  validateBooking,
} from '../utils/scheduling';

interface FamilySaleModalProps {
  isOpen: boolean;
  defaultDate: string;
  onClose: () => void;
}

interface SkiGroupDraft {
  id: string;
  label: string;
  existingClientId: string; // '' = auto-create sub-group under family name, or pick an existing ClientID
  skierCount: number;
  ageGroup: AgeGroup;
  skillLevel: SkillLevelNumber;
  lessonType: LessonType;
  instructorId: string; // 'UNASSIGNED' or specific InstructorID
  startTime: string; // Can differ per group!
  endTime: string;
  locationId: string; // Can differ per group!
  dates: string[] | null; // null = inherit family dates, or custom subset of dates
  notes: string;
}

const TIME_SLOTS = [
  '07:30', '08:00', '08:30', '09:00', '09:30', '10:00', '10:30',
  '11:00', '11:30', '12:00', '12:30', '13:00', '13:30',
  '14:00', '14:30', '15:00', '15:30', '16:00', '16:30', '17:00',
];

const LESSON_TYPES: LessonType[] = [
  'Private 1-to-1',
  'Family Private',
  'Small Group Private',
  'Off-Piste Guiding',
  'Technical Clinic',
];

function makeDraftId(): string {
  return `GRP-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

function defaultLessonTypeForCount(count: number, ageGroup: AgeGroup): LessonType {
  if (count <= 1) return 'Private 1-to-1';
  if (ageGroup === 'Child') return 'Small Group Private';
  return 'Family Private';
}

const QUICK_GROUP_PRESETS: Array<{
  title: string;
  label: string;
  skierCount: number;
  ageGroup: AgeGroup;
  skillLevel: SkillLevelNumber;
}> = [
  { title: '+ Kids Beginners (L1)', label: 'Kids Beginners', skierCount: 2, ageGroup: 'Child', skillLevel: 1 },
  { title: '+ Kids Snowplough (L2)', label: 'Kids Snowplough', skierCount: 2, ageGroup: 'Child', skillLevel: 2 },
  { title: '+ Adults Beginner (L1)', label: 'Adult Beginner', skierCount: 1, ageGroup: 'Adult', skillLevel: 1 },
  { title: '+ Adults Intermediate (L3)', label: 'Adults Parallel', skierCount: 2, ageGroup: 'Adult', skillLevel: 3 },
  { title: '+ Adults Advanced (L4)', label: 'Adults Red Runs', skierCount: 2, ageGroup: 'Adult', skillLevel: 4 },
  { title: '+ Off-Piste / Carving (L5)', label: 'Advanced L5', skierCount: 1, ageGroup: 'Adult', skillLevel: 5 },
];

export const FamilySaleModal: React.FC<FamilySaleModalProps> = ({
  isOpen,
  defaultDate,
  onClose,
}) => {
  const { state, upsertClient, upsertLessonsBatch, showToast } = useSkiSchool();

  const teachingInstructors = useMemo(
    () => state.instructors.filter((i) => i.Role !== 'Manager'),
    [state.instructors]
  );

  // Client mode: inline new family/client OR existing client
  const [clientMode, setClientMode] = useState<'new' | 'existing'>('new');
  const [existingClientId, setExistingClientId] = useState<string>('');
  const [familyName, setFamilyName] = useState<string>('');
  const [contactPhone, setContactPhone] = useState<string>('');
  const [contactEmail, setContactEmail] = useState<string>('');
  const [generalNotes, setGeneralNotes] = useState<string>('');

  // Shared default period, hours & meeting point (each group can override its own hours, location, days & instructor!)
  const [startDate, setStartDate] = useState<string>(defaultDate);
  const [selectedDates, setSelectedDates] = useState<string[]>([defaultDate]);
  const [startTime, setStartTime] = useState<string>('09:00');
  const [endTime, setEndTime] = useState<string>('12:00');
  const [locationId, setLocationId] = useState<string>('');

  // Split ski groups
  const [groups, setGroups] = useState<SkiGroupDraft[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    const defaultLoc = state.locations[0]?.LocationID || '';
    setClientMode('new');
    setExistingClientId(state.clients[0]?.ClientID || '');
    setFamilyName('');
    setContactPhone('');
    setContactEmail('');
    setGeneralNotes('');
    setStartDate(defaultDate);
    setSelectedDates([defaultDate, addDays(defaultDate, 1), addDays(defaultDate, 2)]);
    setStartTime('09:00');
    setEndTime('12:00');
    setLocationId(defaultLoc);
    setGroups([
      {
        id: makeDraftId(),
        label: 'Kids Beginners',
        existingClientId: '',
        skierCount: 3,
        ageGroup: 'Child',
        skillLevel: 1,
        lessonType: 'Small Group Private',
        instructorId: 'UNASSIGNED',
        startTime: '09:00',
        endTime: '12:00',
        locationId: defaultLoc,
        dates: null,
        notes: '',
      },
    ]);
  }, [defaultDate, isOpen, state.clients, state.locations]);

  const dateStrip = useMemo(() => (startDate ? getDateStrip(startDate, 7) : []), [startDate]);

  const activeDates = useMemo(() => {
    if (selectedDates.length === 0) return startDate ? [startDate] : [];
    return [...selectedDates].sort();
  }, [selectedDates, startDate]);

  // Apply shared default start/end/location to all groups in 1 click
  const applySharedHoursToAll = (nextStart: string, nextEnd: string) => {
    setStartTime(nextStart);
    setEndTime(nextEnd);
    setGroups((prev) => prev.map((g) => ({ ...g, startTime: nextStart, endTime: nextEnd })));
  };

  const applySharedLocationToAll = (nextLoc: string) => {
    setLocationId(nextLoc);
    setGroups((prev) => prev.map((g) => ({ ...g, locationId: nextLoc })));
  };

  const addPresetGroup = (preset: (typeof QUICK_GROUP_PRESETS)[number]) => {
    setGroups((prev) => [
      ...prev,
      {
        id: makeDraftId(),
        label: preset.label,
        existingClientId: '',
        skierCount: preset.skierCount,
        ageGroup: preset.ageGroup,
        skillLevel: preset.skillLevel,
        lessonType: defaultLessonTypeForCount(preset.skierCount, preset.ageGroup),
        instructorId: 'UNASSIGNED',
        startTime,
        endTime,
        locationId,
        dates: null,
        notes: '',
      },
    ]);
  };

  const applyExampleFamily = () => {
    if (!familyName.trim()) {
      setFamilyName('Družina 1');
    }
    const loc1 = locationId || state.locations[0]?.LocationID || '';
    const loc2 = state.locations[1]?.LocationID || loc1;
    setGroups([
      {
        id: makeDraftId(),
        label: '3 Kids Beginners',
        existingClientId: '',
        skierCount: 3,
        ageGroup: 'Child',
        skillLevel: 1,
        lessonType: 'Small Group Private',
        instructorId: 'UNASSIGNED',
        startTime: '09:00',
        endTime: '12:00',
        locationId: loc1,
        dates: null,
        notes: '3 children first-timers — gentle nursery slope',
      },
      {
        id: makeDraftId(),
        label: '2 Adults Advanced',
        existingClientId: '',
        skierCount: 2,
        ageGroup: 'Adult',
        skillLevel: 4,
        lessonType: 'Family Private',
        instructorId: 'UNASSIGNED',
        startTime: '09:00',
        endTime: '13:00',
        locationId: loc2,
        dates: null,
        notes: '2 advanced adults — red runs & carving',
      },
      {
        id: makeDraftId(),
        label: '1 Adult Beginner',
        existingClientId: '',
        skierCount: 1,
        ageGroup: 'Adult',
        skillLevel: 1,
        lessonType: 'Private 1-to-1',
        instructorId: 'UNASSIGNED',
        startTime: '13:30',
        endTime: '16:00',
        locationId: loc1,
        dates: null,
        notes: '1 adult first-timer — afternoon progression',
      },
    ]);
  };

  const updateGroup = (id: string, patch: Partial<SkiGroupDraft>) => {
    setGroups((prev) => prev.map((g) => (g.id === id ? { ...g, ...patch } : g)));
  };

  const removeGroup = (id: string) => {
    setGroups((prev) => (prev.length <= 1 ? prev : prev.filter((g) => g.id !== id)));
  };

  const setAllUnassigned = () => {
    setGroups((prev) => prev.map((g) => ({ ...g, instructorId: 'UNASSIGNED' })));
  };

  const toggleDate = (iso: string) => {
    setSelectedDates((prev) => {
      if (prev.includes(iso)) {
        if (prev.length === 1) return prev;
        return prev.filter((d) => d !== iso);
      }
      return [...prev, iso].sort();
    });
  };

  const toggleGroupDate = (group: SkiGroupDraft, iso: string) => {
    const current = group.dates ?? activeDates;
    if (current.includes(iso)) {
      if (current.length <= 1) return;
      updateGroup(group.id, { dates: current.filter((d) => d !== iso) });
    } else {
      updateGroup(group.id, { dates: [...current, iso].sort() });
    }
  };

  const applyDaysPreset = (count: number) => {
    const list: string[] = [];
    for (let i = 0; i < count; i++) {
      list.push(addDays(startDate, i));
    }
    setSelectedDates(list);
  };

  // Helper: evaluate whether a specific instructor is free for a given group's dates & hours
  const getInstructorStatusForGroup = (
    instId: string,
    group: SkiGroupDraft
  ): 'free' | 'warning' | 'busy' => {
    const gDates = group.dates ?? activeDates;
    let hasWarn = false;
    for (const d of gDates) {
      const res = validateBooking({
        instructorId: instId,
        date: d,
        startTime: group.startTime,
        endTime: group.endTime,
        locationId: group.locationId || locationId,
        lessons: state.lessons,
        availability: state.availability,
        locations: state.locations,
        clients: state.clients,
      });
      if (!res.isValid) return 'busy';
      if (res.warnings.length > 0) hasWarn = true;
    }
    return hasWarn ? 'warning' : 'free';
  };

  // Full validation across all groups (checks time ranges, external conflicts, AND intra-family overlaps on same date & time!)
  const validation = useMemo(() => {
    const errors: string[] = [];
    const warnings: string[] = [];
    const perGroupErrors: Record<string, string[]> = {};

    const addGroupErr = (gid: string, msg: string) => {
      if (!perGroupErrors[gid]) perGroupErrors[gid] = [];
      perGroupErrors[gid].push(msg);
    };

    // 1. Check each group's time range and availability/existing lessons
    groups.forEach((g) => {
      const gDates = g.dates ?? activeDates;
      const dur = getLessonDurationHours(g.startTime, g.endTime);
      if (dur <= 0) {
        const msg = 'End time must be after start time.';
        addGroupErr(g.id, msg);
        errors.push(`${g.label}: ${msg}`);
        return;
      }

      if (g.instructorId === 'UNASSIGNED') return;

      gDates.forEach((d) => {
        const res = validateBooking({
          instructorId: g.instructorId,
          date: d,
          startTime: g.startTime,
          endTime: g.endTime,
          locationId: g.locationId || locationId,
          lessons: state.lessons,
          availability: state.availability,
          locations: state.locations,
          clients: state.clients,
        });
        if (!res.isValid) {
          res.errors.forEach((err) => {
            addGroupErr(g.id, `${formatReadableDate(d)}: ${err}`);
          });
        }
        res.warnings.forEach((w) => {
          warnings.push(`${g.label} (${formatReadableDate(d)}): ${w}`);
        });
      });

      if (perGroupErrors[g.id]?.length) {
        errors.push(`${g.label}: ${perGroupErrors[g.id][0]}`);
      }
    });

    // 2. Check intra-family overlaps ONLY when two groups share instructor, date, AND overlapping time!
    for (let i = 0; i < groups.length; i++) {
      for (let j = i + 1; j < groups.length; j++) {
        const a = groups[i];
        const b = groups[j];
        if (a.instructorId === 'UNASSIGNED' || a.instructorId !== b.instructorId) continue;
        const aDates = new Set(a.dates ?? activeDates);
        const bDates = b.dates ?? activeDates;
        const sharedDate = bDates.find((d) => aDates.has(d));
        if (!sharedDate) continue;
        const aStart = timeToMinutes(a.startTime);
        const aEnd = timeToMinutes(a.endTime);
        const bStart = timeToMinutes(b.startTime);
        const bEnd = timeToMinutes(b.endTime);
        if (aStart < bEnd && aEnd > bStart) {
          const instName =
            teachingInstructors.find((inst) => inst.InstructorID === a.instructorId)?.Name ||
            a.instructorId;
          const msg = `${instName} overlaps between "${a.label}" (${a.startTime}–${a.endTime}) and "${b.label}" (${b.startTime}–${b.endTime}) on ${formatReadableDate(sharedDate)}.`;
          addGroupErr(b.id, msg);
          errors.push(msg);
        }
      }
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
      perGroupErrors,
    };
  }, [
    activeDates,
    groups,
    locationId,
    state.availability,
    state.clients,
    state.lessons,
    state.locations,
    teachingInstructors,
  ]);

  const totalSkiers = groups.reduce((s, g) => s + g.skierCount, 0);
  const totalLessonBlocks = groups.reduce((s, g) => s + (g.dates ?? activeDates).length, 0);
  const totalSoldHours = groups.reduce((s, g) => {
    const gDays = (g.dates ?? activeDates).length;
    const gHours = Math.max(0, getLessonDurationHours(g.startTime, g.endTime));
    return s + gDays * gHours;
  }, 0);
  const unassignedGroupCount = groups.filter((g) => g.instructorId === 'UNASSIGNED').length;

  if (!isOpen) return null;

  const selectedExistingClient = state.clients.find((c) => c.ClientID === existingClientId);
  const effectiveLeadName =
    clientMode === 'new' ? familyName.trim() : selectedExistingClient?.Name || '';

  const canSubmit =
    validation.isValid &&
    effectiveLeadName.length > 0 &&
    locationId.length > 0 &&
    groups.length > 0 &&
    activeDates.length > 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    const nowIso = new Date().toISOString();
    const batchStamp = Date.now().toString(36).toUpperCase();
    const familyBookingId = `FAM-${batchStamp}`;
    const leadPhone =
      clientMode === 'new'
        ? contactPhone.trim() || '+386 40 000 000'
        : selectedExistingClient?.Phone || '';
    const leadWhatsApp =
      clientMode === 'new'
        ? contactPhone.trim() || '+386 40 000 000'
        : selectedExistingClient?.WhatsApp || selectedExistingClient?.Phone || '';
    const leadEmail =
      clientMode === 'new' ? contactEmail.trim() : selectedExistingClient?.Email || '';

    const familySummaryText = groups
      .map((g) => `${g.skierCount}× ${g.ageGroup} L${g.skillLevel}`)
      .join(' + ');

    const createdLessons: Lesson[] = [];

    groups.forEach((group, gIdx) => {
      let targetClientId = group.existingClientId || existingClientId;
      const shouldCreateGroupClient =
        !group.existingClientId && (clientMode === 'new' || groups.length > 1);

      if (shouldCreateGroupClient) {
        const newClientId = `CLI-${batchStamp}-${gIdx + 1}`;
        const groupSuffix =
          groups.length > 1
            ? ` (${group.skierCount}× ${group.ageGroup} · L${group.skillLevel})`
            : group.skierCount > 1
            ? ` (${group.skierCount}× ${group.ageGroup})`
            : '';

        const newClient: Client = {
          ClientID: newClientId,
          Name: `${effectiveLeadName}${groupSuffix}`,
          Phone: leadPhone,
          WhatsApp: leadWhatsApp,
          Email: leadEmail,
          SkillLevel: group.skillLevel,
          AgeGroup: group.ageGroup,
          EquipmentNotes:
            clientMode === 'existing' && selectedExistingClient?.EquipmentNotes
              ? selectedExistingClient.EquipmentNotes
              : `${group.skierCount} ${group.skierCount === 1 ? 'skier' : 'skiers'} (${group.ageGroup})`,
          GeneralNotes: [
            groups.length > 1 ? `Family Booking (${familySummaryText})` : '',
            generalNotes.trim(),
            group.notes.trim(),
          ]
            .filter(Boolean)
            .join(' · '),
        };
        upsertClient(newClient);
        targetClientId = newClientId;
      }

      const seriesId = `SER-${batchStamp}-G${gIdx + 1}`;
      const gDates = group.dates ?? activeDates;
      const gLocId = group.locationId || locationId;

      gDates.forEach((d, dIdx) => {
        createdLessons.push({
          LessonID: `LES-${batchStamp}-${gIdx + 1}-${dIdx + 1}`,
          Date: d,
          StartTime: group.startTime,
          EndTime: group.endTime,
          InstructorID: group.instructorId,
          ClientID: targetClientId,
          LocationID: gLocId,
          Status: 'Scheduled',
          LessonType: group.lessonType,
          Notes: [
            `${group.skierCount}× ${group.ageGroup} · ${SKILL_LEVELS[group.skillLevel].shortLabel}`,
            group.notes.trim() || generalNotes.trim(),
          ]
            .filter(Boolean)
            .join(' — '),
          SeriesID: seriesId,
          FamilyBookingID: groups.length > 1 ? familyBookingId : undefined,
          GroupSize: group.skierCount,
          UpdatedAt: nowIso,
        });
      });
    });

    upsertLessonsBatch(createdLessons, {
      byManager: true,
      changeSummary: `Booked ${effectiveLeadName} (${familySummaryText}) · ${totalLessonBlocks} lessons · ${totalSoldHours.toFixed(1)}h.`,
    });

    showToast(
      `Saved ${effectiveLeadName}: ${groups.length} ${groups.length === 1 ? 'group' : 'groups'} · ${totalSoldHours.toFixed(1)}h sold (${unassignedGroupCount} in pool).`,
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
      aria-label="Sell Hours & Family Group Booking"
    >
      <div
        className="w-full sm:max-w-4xl max-h-[95vh] bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-950 text-white flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-950">
                Sell Hours &amp; Family Group Booking
              </h2>
              <p className="text-xs text-slate-500">
                Set clients, instructors (or Unassigned), custom hours &amp; meeting points per group
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close family booking modal"
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* STEP 1: CLIENT / FAMILY CONTACT */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                1. Lead Client / Family Contact
              </h3>
              <div className="inline-flex p-0.5 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setClientMode('new')}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold inline-flex items-center gap-1.5 transition ${
                    clientMode === 'new'
                      ? 'bg-white text-slate-950 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>New Client / Family</span>
                </button>
                <button
                  type="button"
                  onClick={() => setClientMode('existing')}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold transition ${
                    clientMode === 'existing'
                      ? 'bg-white text-slate-950 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Existing Client
                </button>
              </div>
            </div>

            {clientMode === 'new' ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Family / Client Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={familyName}
                    onChange={(e) => setFamilyName(e.target.value)}
                    placeholder="e.g. Družina 1 / Novak Family"
                    className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-950 focus:border-sky-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Phone / WhatsApp
                  </label>
                  <input
                    type="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="+386 41 123 456"
                    className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-sm font-mono text-slate-950 focus:border-sky-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    General Notes / Hotel
                  </label>
                  <input
                    type="text"
                    value={generalNotes}
                    onChange={(e) => setGeneralNotes(e.target.value)}
                    placeholder="Chalet, language, rental notes..."
                    className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-950 focus:border-sky-600 focus:outline-none"
                  />
                </div>
              </div>
            ) : (
              <select
                value={existingClientId}
                onChange={(e) => setExistingClientId(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-950 focus:border-sky-600 focus:outline-none"
              >
                {state.clients.map((c) => (
                  <option key={c.ClientID} value={c.ClientID}>
                    {c.Name} · {c.Phone} ({SKILL_LEVELS[c.SkillLevel].shortLabel})
                  </option>
                ))}
              </select>
            )}
          </section>

          {/* STEP 2: DEFAULT PERIOD, HOURS & MEETING POINT (Propagates to groups, overridable per group!) */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                2. Default Period, Hours &amp; Meeting Point
              </h3>
              <div className="flex items-center gap-1.5">
                {[1, 3, 5, 6].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => applyDaysPreset(n)}
                    className={`px-2.5 py-1 rounded-lg border text-xs font-bold transition ${
                      activeDates.length === n
                        ? 'bg-slate-950 text-white border-slate-950'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {n} {n === 1 ? 'Day' : 'Days'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Start Date</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    const next = e.target.value;
                    if (!next) return;
                    const count = Math.max(1, activeDates.length);
                    setStartDate(next);
                    const list: string[] = [];
                    for (let i = 0; i < count; i++) list.push(addDays(next, i));
                    setSelectedDates(list);
                  }}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-mono tabular-nums font-semibold text-slate-950"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Default Start</label>
                <select
                  value={startTime}
                  onChange={(e) => applySharedHoursToAll(e.target.value, endTime)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-mono tabular-nums font-semibold text-slate-950"
                >
                  {TIME_SLOTS.slice(0, -1).map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Default End</label>
                <select
                  value={endTime}
                  onChange={(e) => applySharedHoursToAll(startTime, e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-mono tabular-nums font-semibold text-slate-950"
                >
                  {TIME_SLOTS.slice(1).map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Default Meeting Point</label>
                <select
                  value={locationId}
                  onChange={(e) => applySharedLocationToAll(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-950"
                >
                  {state.locations.map((loc) => (
                    <option key={loc.LocationID} value={loc.LocationID}>
                      {loc.Name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Interactive 7-day strip */}
            <div className="grid grid-cols-7 gap-1.5">
              {dateStrip.map((d) => {
                const selected = selectedDates.includes(d.iso);
                return (
                  <button
                    key={d.iso}
                    type="button"
                    onClick={() => toggleDate(d.iso)}
                    className={`min-h-[46px] rounded-xl border flex flex-col items-center justify-center transition ${
                      selected
                        ? 'bg-sky-700 border-sky-700 text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <span className="text-[10px] font-semibold opacity-80">{d.dayShort}</span>
                    <span className="text-xs font-extrabold font-mono tabular-nums">{d.dayNum}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* STEP 3: PER-GROUP SKIERS, CLIENTS, INSTRUCTORS, HOURS & MEETING POINTS */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  3. Ski Groups — Set Clients, Instructors &amp; Hours Per Group ({groups.length} groups · {totalSkiers} skiers)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Each group can have its own <strong>hours</strong>, <strong>meeting point</strong>, <strong>client</strong>, and <strong>instructor</strong> (or stay Unassigned).
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={applyExampleFamily}
                  className="px-2.5 py-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-900 text-[11px] font-bold transition"
                >
                  Fill 3+2+1 Example
                </button>
                <button
                  type="button"
                  onClick={setAllUnassigned}
                  className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-[11px] font-bold inline-flex items-center gap-1 transition"
                >
                  <Inbox className="w-3.5 h-3.5" />
                  <span>All Unassigned</span>
                </button>
              </div>
            </div>

            {/* 1-Tap Quick-Add Group Chips */}
            <div className="flex flex-wrap gap-1.5">
              {QUICK_GROUP_PRESETS.map((preset) => (
                <button
                  key={preset.title}
                  type="button"
                  onClick={() => addPresetGroup(preset)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold transition"
                >
                  {preset.title}
                </button>
              ))}
            </div>

            {/* Group Cards */}
            <div className="space-y-3">
              {groups.map((group, idx) => {
                const groupErrs = validation.perGroupErrors[group.id] || [];
                const isUnassigned = group.instructorId === 'UNASSIGNED';
                const gDates = group.dates ?? activeDates;
                const gHours = Math.max(0, getLessonDurationHours(group.startTime, group.endTime));

                return (
                  <div
                    key={group.id}
                    className={`rounded-xl border p-3.5 space-y-3 transition ${
                      groupErrs.length > 0
                        ? 'border-red-300 bg-red-50/40'
                        : isUnassigned
                        ? 'border-amber-300 bg-amber-50/30'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    {/* Row 1: Group Name, Skier Count, Group Hours Total & Delete */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span className="w-6 h-6 rounded-md bg-slate-950 text-white text-xs font-mono font-extrabold flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <input
                          type="text"
                          value={group.label}
                          onChange={(e) => updateGroup(group.id, { label: e.target.value })}
                          placeholder="Group label (e.g. Kids Beginners)"
                          className="flex-1 min-w-[140px] min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-950 focus:border-sky-600 focus:outline-none"
                        />
                      </div>

                      <span className="text-[11px] font-mono tabular-nums font-extrabold text-slate-700">
                        {gDates.length}d × {gHours.toFixed(1)}h = {(gDates.length * gHours).toFixed(1)}h
                      </span>

                      {/* Skier Count Stepper */}
                      <div className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white p-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            const nextCount = Math.max(1, group.skierCount - 1);
                            updateGroup(group.id, {
                              skierCount: nextCount,
                              lessonType: defaultLessonTypeForCount(nextCount, group.ageGroup),
                            });
                          }}
                          aria-label="Decrease skiers"
                          className="w-7 h-7 rounded-md flex items-center justify-center text-slate-700 hover:bg-slate-100"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-2 text-xs font-mono tabular-nums font-extrabold text-slate-950">
                          {group.skierCount} {group.skierCount === 1 ? 'skier' : 'skiers'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const nextCount = Math.min(12, group.skierCount + 1);
                            updateGroup(group.id, {
                              skierCount: nextCount,
                              lessonType: defaultLessonTypeForCount(nextCount, group.ageGroup),
                            });
                          }}
                          aria-label="Increase skiers"
                          className="w-7 h-7 rounded-md flex items-center justify-center text-slate-700 hover:bg-slate-100"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {groups.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeGroup(group.id)}
                          aria-label="Remove ski group"
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    {/* Row 2: Age, Skill, Lesson Type & Instructor (with LIVE availability status!) */}
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <select
                        aria-label="Age group"
                        value={group.ageGroup}
                        onChange={(e) => {
                          const age = e.target.value as AgeGroup;
                          updateGroup(group.id, {
                            ageGroup: age,
                            lessonType: defaultLessonTypeForCount(group.skierCount, age),
                          });
                        }}
                        className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900"
                      >
                        <option value="Child">Child</option>
                        <option value="Teen">Teen</option>
                        <option value="Adult">Adult</option>
                      </select>

                      <select
                        aria-label="Skill level"
                        value={group.skillLevel}
                        onChange={(e) =>
                          updateGroup(group.id, { skillLevel: Number(e.target.value) as SkillLevelNumber })
                        }
                        className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900"
                      >
                        {([1, 2, 3, 4, 5] as SkillLevelNumber[]).map((lvl) => (
                          <option key={lvl} value={lvl}>
                            {SKILL_LEVELS[lvl].shortLabel}
                          </option>
                        ))}
                      </select>

                      <select
                        aria-label="Lesson type"
                        value={group.lessonType}
                        onChange={(e) => updateGroup(group.id, { lessonType: e.target.value as LessonType })}
                        className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900"
                      >
                        {LESSON_TYPES.map((lt) => (
                          <option key={lt} value={lt}>{lt}</option>
                        ))}
                      </select>

                      <select
                        aria-label="Instructor assignment"
                        value={group.instructorId}
                        onChange={(e) => updateGroup(group.id, { instructorId: e.target.value })}
                        className={`min-h-[38px] rounded-lg border px-2.5 text-xs font-bold ${
                          isUnassigned
                            ? 'border-amber-400 bg-amber-50 text-amber-950'
                            : 'border-slate-300 bg-white text-slate-950'
                        }`}
                      >
                        <option value="UNASSIGNED">Unassigned (Sell Hours Pool)</option>
                        {teachingInstructors.map((inst) => {
                          const st = getInstructorStatusForGroup(inst.InstructorID, group);
                          const tag = st === 'free' ? '✓ Free' : st === 'warning' ? '⚠ Tight' : '✕ Busy';
                          return (
                            <option key={inst.InstructorID} value={inst.InstructorID}>
                              {tag} · {inst.Name}
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    {/* Row 3: Per-Group Hours (Start / End), Per-Group Meeting Point & Optional Existing Client */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 border-t border-slate-200/70">
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <select
                          aria-label="Group start time"
                          value={group.startTime}
                          onChange={(e) => updateGroup(group.id, { startTime: e.target.value })}
                          className="w-full min-h-[36px] rounded-lg border border-slate-300 bg-white px-2 text-xs font-mono tabular-nums font-bold text-slate-900"
                        >
                          {TIME_SLOTS.slice(0, -1).map((t) => (
                            <option key={t} value={t}>{t}</option>
                          ))}
                        </select>
                      </div>

                      <select
                        aria-label="Group end time"
                        value={group.endTime}
                        onChange={(e) => updateGroup(group.id, { endTime: e.target.value })}
                        className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-2 text-xs font-mono tabular-nums font-bold text-slate-900"
                      >
                        {TIME_SLOTS.slice(1).map((t) => (
                          <option key={t} value={t}>{t}</option>
                        ))}
                      </select>

                      <select
                        aria-label="Group meeting point"
                        value={group.locationId || locationId}
                        onChange={(e) => updateGroup(group.id, { locationId: e.target.value })}
                        className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-800"
                      >
                        {state.locations.map((loc) => (
                          <option key={loc.LocationID} value={loc.LocationID}>
                            {loc.Name}
                          </option>
                        ))}
                      </select>

                      <select
                        aria-label="Group client link"
                        value={group.existingClientId}
                        onChange={(e) => updateGroup(group.id, { existingClientId: e.target.value })}
                        className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-medium text-slate-700"
                      >
                        <option value="">Auto-create under family</option>
                        {state.clients.map((c) => (
                          <option key={c.ClientID} value={c.ClientID}>
                            Client: {c.Name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Optional per-group days override if multi-day */}
                    {activeDates.length > 1 && (
                      <div className="flex flex-wrap items-center gap-1 text-[10px]">
                        <span className="font-bold text-slate-500 mr-1">Days:</span>
                        {activeDates.map((d) => {
                          const active = gDates.includes(d);
                          return (
                            <button
                              key={d}
                              type="button"
                              onClick={() => toggleGroupDate(group, d)}
                              className={`px-2 py-0.5 rounded-md border font-mono font-bold transition ${
                                active
                                  ? 'bg-slate-900 border-slate-900 text-white'
                                  : 'bg-white border-slate-300 text-slate-400 hover:text-slate-700'
                              }`}
                            >
                              {formatReadableDate(d).replace(/,.*$/, '')}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <input
                      type="text"
                      value={group.notes}
                      onChange={(e) => updateGroup(group.id, { notes: e.target.value })}
                      placeholder="Optional group note (e.g. kids ages 6–8, chairlift assistance, language)..."
                      className="w-full min-h-[34px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
                    />

                    {groupErrs.length > 0 && (
                      <div className="text-xs text-red-700 font-semibold flex items-start gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{groupErrs[0]}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* VALIDATION & SUMMARY BANNER */}
          <div className="space-y-2">
            {!validation.isValid ? (
              <div className="rounded-xl border border-red-300 bg-red-50 p-3.5 text-red-900 space-y-1">
                <div className="flex items-center gap-2 text-xs font-extrabold">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>Resolve instructor conflicts (or switch group to Unassigned)</span>
                </div>
                <ul className="text-xs list-disc list-inside space-y-0.5">
                  {validation.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-950 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    Ready: <strong>{groups.length}</strong> {groups.length === 1 ? 'group' : 'groups'} ·{' '}
                    <strong className="font-mono tabular-nums">{totalLessonBlocks}</strong> lessons ·{' '}
                    <strong className="font-mono tabular-nums">{totalSoldHours.toFixed(1)}h</strong> total sold
                  </span>
                </span>
                {unassignedGroupCount > 0 && (
                  <span className="text-amber-900 font-bold">
                    {unassignedGroupCount} {unassignedGroupCount === 1 ? 'group' : 'groups'} → Unassigned Pool
                  </span>
                )}
              </div>
            )}

            {validation.warnings.length > 0 && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-amber-950 text-xs space-y-1">
                <div className="flex items-center gap-1.5 font-bold">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Transit Buffer Warning (Non-Blocking)</span>
                </div>
                <ul className="list-disc list-inside">
                  {validation.warnings.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </form>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-600 inline-flex items-center gap-1.5">
            <CalendarRange className="w-4 h-4 text-slate-400" />
            <span className="font-mono tabular-nums font-bold text-slate-900">
              {totalLessonBlocks} lessons · {totalSoldHours.toFixed(1)}h
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!canSubmit}
              onClick={handleSubmit}
              className={`min-h-[44px] px-5 rounded-xl text-sm font-bold transition whitespace-nowrap ${
                !canSubmit
                  ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                  : 'bg-slate-950 text-white hover:bg-slate-800'
              }`}
            >
              Confirm &amp; Save ({totalSoldHours.toFixed(1)}h)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
