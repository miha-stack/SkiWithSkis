import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Bell,
  CalendarClock,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Edit3,
  GripVertical,
  Inbox,
  List,
  MapPin,
  Plus,
  Search,
  Sparkles,
  Undo2,
  User,
  Users,
} from 'lucide-react';
import { Instructor, Lesson, SKILL_LEVELS } from '../types/skiSchool';
import { useSkiSchool } from '../context/SkiSchoolContext';
import {
  addDays,
  formatDateISO,
  formatReadableDate,
  getContrastTextColor,
  getDateStrip,
  getInstructorFreeGaps,
  getLessonDurationHours,
  getLocationTransition,
  getMergedOpenWindows,
  minutesToTime,
  timeToMinutes,
  validateBooking,
} from '../utils/scheduling';
import { BookingModal } from './BookingModal';
import { TransferLessonModal, TransferScopeMode } from './TransferLessonModal';
import { AvailabilityModal } from './AvailabilityModal';
import { ClientLessonDrawer } from './ClientLessonDrawer';
import { NoticesModal } from './NoticesModal';
import { FamilySaleModal } from './FamilySaleModal';
import { DrillDownTarget, ManagerDrillDownDrawer } from './ManagerDrillDownDrawer';

type DispatchViewMode =
  | 'timeline'
  | 'week'
  | 'by-client'
  | 'by-instructor'
  | 'by-location'
  | 'open-hours'
  | 'free-hours'
  | 'list';
type AvailabilityFilter = 'all' | 'has-free' | 'fully-booked';
type DispatchScope = 'day' | 'week' | 'all';

const GRID_START_MIN = 8 * 60; // 08:00
const GRID_END_MIN = 17 * 60; // 17:00
const TOTAL_GRID_MIN = GRID_END_MIN - GRID_START_MIN; // 540 min
const HOUR_MARKERS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17];

export const ManagerDispatchBoard: React.FC = () => {
  const { state, upsertLesson, showToast } = useSkiSchool();
  const todayIso = useMemo(() => formatDateISO(new Date()), []);

  // View & Filter State
  const [viewMode, setViewMode] = useState<DispatchViewMode>('timeline');
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [scope, setScope] = useState<DispatchScope>('day');
  const [instructorFilter, setInstructorFilter] = useState<string>('all');
  const [locationFilter, setLocationFilter] = useState<string>('all');
  const [availabilityFilter, setAvailabilityFilter] = useState<AvailabilityFilter>('all');
  const [minFreeMinutes, setMinFreeMinutes] = useState<number>(60);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Modal & Drag States
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [editingLesson, setEditingLesson] = useState<Lesson | null>(null);
  const [bookingPrefill, setBookingPrefill] = useState<{
    instructorId?: string;
    clientId?: string;
    locationId?: string;
    date?: string;
    startTime?: string;
    endTime?: string;
  }>({});
  const [actionLesson, setActionLesson] = useState<Lesson | null>(null);
  const [transferLesson, setTransferLesson] = useState<Lesson | null>(null);
  const [transferScope, setTransferScope] = useState<TransferScopeMode>('single');
  const [drawerLesson, setDrawerLesson] = useState<Lesson | null>(null);
  const [availTarget, setAvailTarget] = useState<{
    instructor: Instructor | null;
    date: string;
    bulk?: boolean;
  } | null>(null);
  const [drillTarget, setDrillTarget] = useState<DrillDownTarget | null>(null);
  const [noticesOpen, setNoticesOpen] = useState(false);
  const [familyModalOpen, setFamilyModalOpen] = useState(false);
  const [dragLessonId, setDragLessonId] = useState<string | null>(null);
  const [dragOverInstId, setDragOverInstId] = useState<string | null>(null);

  const teachingInstructors = useMemo(
    () => state.instructors.filter((i) => i.Role !== 'Manager'),
    [state.instructors]
  );

  // Count how many unread manager-to-instructor notice receipts remain pending
  const pendingNoticeReceipts = useMemo(() => {
    let pending = 0;
    state.notices.forEach((n) => {
      const targets =
        n.TargetInstructorID === 'ALL'
          ? teachingInstructors
          : teachingInstructors.filter((i) => i.InstructorID === n.TargetInstructorID);
      targets.forEach((inst) => {
        if (!n.SeenBy[inst.InstructorID]) pending += 1;
      });
    });
    return pending;
  }, [state.notices, teachingInstructors]);

  // Unassigned bookings waiting in dispatch pool, grouped cleanly by SeriesID so multi-day packages stay compact
  const unassignedLessons = useMemo(() => {
    return state.lessons
      .filter((l) => l.InstructorID === 'UNASSIGNED' && l.Status !== 'Cancelled')
      .sort((a, b) => a.Date.localeCompare(b.Date) || timeToMinutes(a.StartTime) - timeToMinutes(b.StartTime));
  }, [state.lessons]);

  const unassignedGroups = useMemo(() => {
    const map = new Map<string, Lesson[]>();
    unassignedLessons.forEach((l) => {
      const key = l.SeriesID ? `SER:${l.SeriesID}` : `LES:${l.LessonID}`;
      const list = map.get(key) || [];
      list.push(l);
      map.set(key, list);
    });
    return Array.from(map.entries()).map(([key, items]) => ({
      key,
      lead: items[0],
      items,
      totalHours: items.reduce((s, item) => s + getLessonDurationHours(item.StartTime, item.EndTime), 0),
    }));
  }, [unassignedLessons]);

  const openTransfer = (lesson: Lesson, scopeMode: TransferScopeMode = 'single') => {
    setTransferScope(scopeMode);
    setTransferLesson(lesson);
  };

  const weekDays = useMemo(() => getDateStrip(selectedDate, 7), [selectedDate]);
  const isWeekBasedView = viewMode === 'week' || viewMode === 'open-hours' || scope === 'week';
  const activeDates = useMemo(
    () => (isWeekBasedView ? weekDays.map((d) => d.iso) : [selectedDate]),
    [isWeekBasedView, selectedDate, weekDays]
  );

  // Compute free gaps across activeDates for filtering & Free Hours view
  const instructorFreeMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getInstructorFreeGaps>>();
    teachingInstructors.forEach((inst) => {
      const gaps = activeDates.flatMap((d) =>
        getInstructorFreeGaps(inst.InstructorID, d, state.availability, state.lessons, minFreeMinutes)
      );
      map.set(inst.InstructorID, gaps);
    });
    return map;
  }, [activeDates, minFreeMinutes, state.availability, state.lessons, teachingInstructors]);

  // Filtered Instructors List
  const filteredInstructors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return teachingInstructors.filter((inst) => {
      if (instructorFilter !== 'all' && inst.InstructorID !== instructorFilter) return false;

      const gaps = instructorFreeMap.get(inst.InstructorID) || [];
      if (availabilityFilter === 'has-free' && gaps.length === 0) return false;
      if (availabilityFilter === 'fully-booked' && gaps.length > 0) return false;

      if (q) {
        const matchesInst =
          inst.Name.toLowerCase().includes(q) || inst.Languages.toLowerCase().includes(q);
        const matchesClient = state.lessons.some((l) => {
          if (l.InstructorID !== inst.InstructorID || !activeDates.includes(l.Date) || l.Status === 'Cancelled') {
            return false;
          }
          const client = state.clients.find((c) => c.ClientID === l.ClientID);
          return client?.Name.toLowerCase().includes(q);
        });
        if (!matchesInst && !matchesClient) return false;
      }

      return true;
    });
  }, [
    activeDates,
    availabilityFilter,
    instructorFilter,
    instructorFreeMap,
    searchQuery,
    state.clients,
    state.lessons,
    teachingInstructors,
  ]);

  // Filtered Lessons across activeDates (assigned to visible instructors)
  const filteredLessons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const allowedInstructorIds = new Set(filteredInstructors.map((i) => i.InstructorID));
    return state.lessons
      .filter((l) => {
        if (l.Status === 'Cancelled') return false;
        if (!activeDates.includes(l.Date)) return false;
        if (!allowedInstructorIds.has(l.InstructorID)) return false;
        if (locationFilter !== 'all' && l.LocationID !== locationFilter) return false;

        if (q) {
          const client = state.clients.find((c) => c.ClientID === l.ClientID);
          const inst = state.instructors.find((i) => i.InstructorID === l.InstructorID);
          const loc = state.locations.find((locItem) => locItem.LocationID === l.LocationID);
          const hay = `${client?.Name || ''} ${inst?.Name || ''} ${loc?.Name || ''} ${l.Notes || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.Date.localeCompare(b.Date) || timeToMinutes(a.StartTime) - timeToMinutes(b.StartTime));
  }, [
    activeDates,
    filteredInstructors,
    locationFilter,
    searchQuery,
    state.clients,
    state.instructors,
    state.lessons,
    state.locations,
  ]);

  // Comprehensive lessons list for By Client / By Instructor / By Location / List views (includes Unassigned when showing All Instructors & respects Day/Week/All scope)
  const scopedLessonsForViews = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.lessons
      .filter((l) => {
        if (l.Status === 'Cancelled') return false;
        if (scope !== 'all' && !activeDates.includes(l.Date)) return false;
        if (instructorFilter !== 'all' && l.InstructorID !== instructorFilter) return false;
        if (locationFilter !== 'all' && l.LocationID !== locationFilter) return false;

        if (q) {
          const client = state.clients.find((c) => c.ClientID === l.ClientID);
          const inst = state.instructors.find((i) => i.InstructorID === l.InstructorID);
          const loc = state.locations.find((locItem) => locItem.LocationID === l.LocationID);
          const hay = `${client?.Name || ''} ${inst?.Name || 'unassigned'} ${loc?.Name || ''} ${loc?.ResortArea || ''} ${l.Notes || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.Date.localeCompare(b.Date) || timeToMinutes(a.StartTime) - timeToMinutes(b.StartTime));
  }, [
    activeDates,
    instructorFilter,
    locationFilter,
    scope,
    searchQuery,
    state.clients,
    state.instructors,
    state.lessons,
    state.locations,
  ]);

  // Groupings for By Client / By Instructor / By Location views
  const groupedByClient = useMemo(() => {
    const map = new Map<string, Lesson[]>();
    scopedLessonsForViews.forEach((l) => {
      const list = map.get(l.ClientID) || [];
      list.push(l);
      map.set(l.ClientID, list);
    });
    return Array.from(map.entries())
      .map(([clientId, lessons]) => {
        const client = state.clients.find((c) => c.ClientID === clientId) || null;
        const totalHours = lessons.reduce((s, l) => s + getLessonDurationHours(l.StartTime, l.EndTime), 0);
        const unassignedCount = lessons.filter((l) => l.InstructorID === 'UNASSIGNED').length;
        return { clientId, client, lessons, totalHours, unassignedCount };
      })
      .sort((a, b) => b.totalHours - a.totalHours || (a.client?.Name || '').localeCompare(b.client?.Name || ''));
  }, [scopedLessonsForViews, state.clients]);

  const groupedByInstructor = useMemo(() => {
    const rows = filteredInstructors.map((inst) => {
      const lessons = scopedLessonsForViews.filter((l) => l.InstructorID === inst.InstructorID);
      const bookedHours = lessons.reduce((s, l) => s + getLessonDurationHours(l.StartTime, l.EndTime), 0);
      const openHours = activeDates.reduce((sum, d) => {
        const wins = getMergedOpenWindows(state.availability, inst.InstructorID, d);
        return sum + wins.reduce((ws, w) => ws + (w.end - w.start) / 60, 0);
      }, 0);
      const freeHours = (instructorFreeMap.get(inst.InstructorID) || []).reduce(
        (s, g) => s + g.durationMinutes / 60,
        0
      );
      return { inst, lessons, bookedHours, openHours, freeHours };
    });
    return rows;
  }, [activeDates, filteredInstructors, instructorFreeMap, scopedLessonsForViews, state.availability]);

  const groupedByLocation = useMemo(() => {
    const targetLocations =
      locationFilter === 'all'
        ? state.locations
        : state.locations.filter((loc) => loc.LocationID === locationFilter);
    return targetLocations
      .map((loc) => {
        const lessons = scopedLessonsForViews.filter((l) => l.LocationID === loc.LocationID);
        const totalHours = lessons.reduce((s, l) => s + getLessonDurationHours(l.StartTime, l.EndTime), 0);
        const totalSkiers = lessons.reduce((s, l) => s + (l.GroupSize || 1), 0);
        const instructorCount = new Set(
          lessons.filter((l) => l.InstructorID !== 'UNASSIGNED').map((l) => l.InstructorID)
        ).size;
        return { loc, lessons, totalHours, totalSkiers, instructorCount };
      })
      .filter((g) => searchQuery.trim() === '' || g.lessons.length > 0 || g.loc.Name.toLowerCase().includes(searchQuery.trim().toLowerCase()));
  }, [locationFilter, scopedLessonsForViews, searchQuery, state.locations]);

  // Flat list of Free Time Gaps for the Free Hours View
  const allFreeGaps = useMemo(() => {
    return filteredInstructors
      .flatMap((inst) => {
        const gaps = instructorFreeMap.get(inst.InstructorID) || [];
        return gaps.map((gap) => ({ ...gap, instructor: inst }));
      })
      .sort((a, b) => a.date.localeCompare(b.date) || timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
  }, [filteredInstructors, instructorFreeMap]);

  const totalBookedHours = useMemo(
    () => filteredLessons.reduce((sum, l) => sum + getLessonDurationHours(l.StartTime, l.EndTime), 0),
    [filteredLessons]
  );

  const totalFreeHours = useMemo(
    () => allFreeGaps.reduce((sum, g) => sum + g.durationMinutes / 60, 0),
    [allFreeGaps]
  );

  const hasActiveFilters =
    instructorFilter !== 'all' ||
    locationFilter !== 'all' ||
    availabilityFilter !== 'all' ||
    searchQuery.trim() !== '';

  const resetFilters = () => {
    setInstructorFilter('all');
    setLocationFilter('all');
    setAvailabilityFilter('all');
    setSearchQuery('');
  };

  const openNewBooking = (prefill?: {
    instructorId?: string;
    clientId?: string;
    locationId?: string;
    date?: string;
    startTime?: string;
    endTime?: string;
  }) => {
    setEditingLesson(null);
    setBookingPrefill({
      date: prefill?.date || selectedDate,
      ...prefill,
    });
    setBookingModalOpen(true);
  };

  const openEditBooking = (lesson: Lesson) => {
    setActionLesson(null);
    setEditingLesson(lesson);
    setBookingModalOpen(true);
  };

  const handleOpenWindowClick = (
    e: React.MouseEvent<HTMLButtonElement>,
    instructorId: string,
    winStart: number,
    winEnd: number
  ) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const clickedMin = winStart + ratio * (winEnd - winStart);
    const snappedStart = Math.max(winStart, Math.floor(clickedMin / 30) * 30);
    const proposedEnd = Math.min(winEnd, snappedStart + 120);
    openNewBooking({
      instructorId,
      date: selectedDate,
      startTime: minutesToTime(snappedStart),
      endTime: minutesToTime(proposedEnd > snappedStart ? proposedEnd : winEnd),
    });
  };

  // Drag-and-Drop handler for flexible reassign & reschedule on Day Timeline
  const handleTimelineDrop = (e: React.DragEvent<HTMLDivElement>, targetInstructor: Instructor) => {
    e.preventDefault();
    setDragOverInstId(null);
    const droppedId = e.dataTransfer.getData('text/plain') || dragLessonId;
    setDragLessonId(null);
    if (!droppedId) return;

    const lesson = state.lessons.find((l) => l.LessonID === droppedId);
    if (!lesson) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const durationMin = Math.max(30, timeToMinutes(lesson.EndTime) - timeToMinutes(lesson.StartTime));
    const rawStartMin = GRID_START_MIN + ratio * TOTAL_GRID_MIN;
    const snappedStart = Math.max(
      GRID_START_MIN,
      Math.min(GRID_END_MIN - durationMin, Math.round(rawStartMin / 30) * 30)
    );
    const newStartTime = minutesToTime(snappedStart);
    const newEndTime = minutesToTime(snappedStart + durationMin);

    if (
      lesson.InstructorID === targetInstructor.InstructorID &&
      lesson.Date === selectedDate &&
      lesson.StartTime === newStartTime &&
      lesson.EndTime === newEndTime
    ) {
      return;
    }

    const check = validateBooking({
      instructorId: targetInstructor.InstructorID,
      date: selectedDate,
      startTime: newStartTime,
      endTime: newEndTime,
      locationId: lesson.LocationID,
      excludeLessonId: lesson.LessonID,
      lessons: state.lessons,
      availability: state.availability,
      locations: state.locations,
      clients: state.clients,
    });

    if (!check.isValid) {
      showToast(`Move blocked: ${check.errors[0]}`, 'error');
      return;
    }

    const clientName = state.clients.find((c) => c.ClientID === lesson.ClientID)?.Name || 'Client';
    upsertLesson(
      {
        ...lesson,
        InstructorID: targetInstructor.InstructorID,
        Date: selectedDate,
        StartTime: newStartTime,
        EndTime: newEndTime,
      },
      {
        byManager: true,
        changeSummary: `Moved ${clientName} to ${targetInstructor.Name} (${newStartTime}–${newEndTime}).`,
      }
    );

    if (check.warnings.length > 0) {
      showToast(`Moved to ${targetInstructor.Name} (${newStartTime}–${newEndTime}). Warning: ${check.warnings[0]}`, 'warning');
    } else {
      showToast(`Assigned ${clientName} → ${targetInstructor.Name} (${newStartTime}–${newEndTime}).`, 'success');
    }
  };

  // Quick -30m / +30m shift inside Action Sheet
  const handleQuickTimeShift = (lesson: Lesson, deltaMin: number) => {
    const nextStart = timeToMinutes(lesson.StartTime) + deltaMin;
    const nextEnd = timeToMinutes(lesson.EndTime) + deltaMin;
    if (nextStart < GRID_START_MIN || nextEnd > GRID_END_MIN) {
      showToast('Shift outside 08:00–17:00 mountain hours.', 'error');
      return;
    }
    const newStart = minutesToTime(nextStart);
    const newEnd = minutesToTime(nextEnd);

    if (lesson.InstructorID !== 'UNASSIGNED') {
      const check = validateBooking({
        instructorId: lesson.InstructorID,
        date: lesson.Date,
        startTime: newStart,
        endTime: newEnd,
        locationId: lesson.LocationID,
        excludeLessonId: lesson.LessonID,
        lessons: state.lessons,
        availability: state.availability,
        locations: state.locations,
        clients: state.clients,
      });
      if (!check.isValid) {
        showToast(`Cannot shift: ${check.errors[0]}`, 'error');
        return;
      }
      const updated = { ...lesson, StartTime: newStart, EndTime: newEnd };
      upsertLesson(updated, {
        byManager: true,
        changeSummary: `Shifted lesson time to ${newStart}–${newEnd}.`,
      });
      setActionLesson(updated);
      showToast(
        check.warnings.length > 0 ? `Shifted to ${newStart}–${newEnd} (tight transfer warning).` : `Shifted to ${newStart}–${newEnd}.`,
        check.warnings.length > 0 ? 'warning' : 'success'
      );
    } else {
      const updated = { ...lesson, StartTime: newStart, EndTime: newEnd };
      upsertLesson(updated, { byManager: true, changeSummary: `Shifted pool booking to ${newStart}–${newEnd}.` });
      setActionLesson(updated);
      showToast(`Shifted to ${newStart}–${newEnd}.`, 'success');
    }
  };

  // Duplicate lesson to next day (validating availability)
  const handleDuplicateNextDay = (lesson: Lesson) => {
    const nextDate = addDays(lesson.Date, 1);
    const clientName = state.clients.find((c) => c.ClientID === lesson.ClientID)?.Name || 'Client';

    if (lesson.InstructorID !== 'UNASSIGNED') {
      const check = validateBooking({
        instructorId: lesson.InstructorID,
        date: nextDate,
        startTime: lesson.StartTime,
        endTime: lesson.EndTime,
        locationId: lesson.LocationID,
        lessons: state.lessons,
        availability: state.availability,
        locations: state.locations,
        clients: state.clients,
      });
      if (!check.isValid) {
        setActionLesson(null);
        openNewBooking({
          instructorId: lesson.InstructorID,
          date: nextDate,
          startTime: lesson.StartTime,
          endTime: lesson.EndTime,
        });
        showToast(`Next day conflict (${check.errors[0]}) — adjust time or instructor below.`, 'warning');
        return;
      }
    }

    const cloned: Lesson = {
      ...lesson,
      LessonID: `LES-${Date.now().toString(36).toUpperCase()}`,
      Date: nextDate,
      Status: 'Scheduled',
      CheckedInAt: undefined,
      PayrollApproved: false,
      UpdatedAt: new Date().toISOString(),
    };
    upsertLesson(cloned, {
      byManager: true,
      changeSummary: `Duplicated ${clientName} to ${formatReadableDate(nextDate)} (${lesson.StartTime}–${lesson.EndTime}).`,
    });
    setActionLesson(null);
    showToast(`Duplicated ${clientName} to ${formatReadableDate(nextDate)}.`, 'success');
  };

  // Move assigned lesson back to Unassigned Pool for flexible reshuffling
  const handleMoveToUnassigned = (lesson: Lesson) => {
    const clientName = state.clients.find((c) => c.ClientID === lesson.ClientID)?.Name || 'Client';
    upsertLesson(
      { ...lesson, InstructorID: 'UNASSIGNED' },
      { byManager: true, changeSummary: `Moved ${clientName} to Unassigned Pool.` }
    );
    setActionLesson(null);
    showToast(`${clientName} moved to Unassigned Pool.`, 'neutral');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-5">
      {/* Top Dispatch Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-slate-500">
            Master Dispatch ·{' '}
            <span className="font-mono tabular-nums">{filteredLessons.length}</span> lessons ·{' '}
            <span className="font-mono tabular-nums">{totalBookedHours.toFixed(1)}h</span> booked ·{' '}
            <span className="font-mono tabular-nums text-emerald-700">{totalFreeHours.toFixed(1)}h</span> open free
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight">
            {scope === 'all' &&
            (viewMode === 'by-client' ||
              viewMode === 'by-instructor' ||
              viewMode === 'by-location' ||
              viewMode === 'list')
              ? 'All Active Season Bookings'
              : isWeekBasedView
              ? `Week of ${formatReadableDate(selectedDate)}`
              : formatReadableDate(selectedDate)}
          </h1>
        </div>

        {/* Date Navigation & Primary Manager CTAs */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-slate-300 bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => setSelectedDate((d) => addDays(d, isWeekBasedView ? -7 : -1))}
              aria-label="Previous period"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-700 hover:bg-slate-100"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(todayIso)}
              className="min-h-[44px] px-3 text-xs font-bold text-slate-800 hover:bg-slate-100 border-x border-slate-200 whitespace-nowrap"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate((d) => addDays(d, isWeekBasedView ? 7 : 1))}
              aria-label="Next period"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-700 hover:bg-slate-100"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <input
            type="date"
            value={selectedDate}
            onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            aria-label="Pick dispatch date"
            className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-mono tabular-nums font-semibold text-slate-900"
          />

          <button
            type="button"
            onClick={() =>
              setAvailTarget({
                instructor: teachingInstructors[0] || null,
                date: selectedDate,
                bulk: true,
              })
            }
            className="min-h-[44px] px-3.5 inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-950 text-xs font-extrabold hover:bg-emerald-100 transition whitespace-nowrap"
          >
            <CalendarClock className="w-4 h-4 text-emerald-700" />
            <span>Open Hours</span>
          </button>

          <button
            type="button"
            onClick={() => setNoticesOpen(true)}
            className="min-h-[44px] px-3.5 inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs font-bold hover:bg-slate-50 transition whitespace-nowrap"
          >
            <Bell className="w-4 h-4 text-sky-700" />
            <span>Notices</span>
            {pendingNoticeReceipts > 0 && (
              <span className="font-mono tabular-nums text-[11px] font-extrabold text-amber-700">
                · {pendingNoticeReceipts} unread
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setFamilyModalOpen(true)}
            className="min-h-[44px] px-3.5 inline-flex items-center gap-2 rounded-xl border border-sky-300 bg-sky-50 text-sky-950 text-xs font-extrabold hover:bg-sky-100 transition whitespace-nowrap"
          >
            <Users className="w-4 h-4 text-sky-700" />
            <span>Family / Sell Hours</span>
          </button>

          <button
            type="button"
            onClick={() => openNewBooking()}
            className="min-h-[44px] px-4 inline-flex items-center gap-2 rounded-xl bg-slate-950 text-white text-sm font-bold hover:bg-slate-800 active:scale-[0.99] transition whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>New Booking</span>
          </button>
        </div>
      </div>

      {/* Unassigned Bookings Pool (Grouped by Package — Assign Whole Period OR Day-by-Day / Drag-and-Drop) */}
      {unassignedGroups.length > 0 && (
        <section className="rounded-2xl border border-amber-300 bg-amber-50/70 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Inbox className="w-4 h-4 text-amber-800 shrink-0" />
              <h2 className="text-xs font-extrabold text-amber-950">
                Unassigned Sold Hours Pool ({unassignedGroups.length}{' '}
                {unassignedGroups.length === 1 ? 'package' : 'packages'} · {unassignedLessons.length}d)
              </h2>
              <span className="text-[11px] text-amber-900/80 hidden sm:inline">
                Assign whole period, split day-by-day, or drag any day chip onto an instructor row
              </span>
            </div>
          </div>
          <div className="flex gap-2.5 overflow-x-auto pb-0.5">
            {unassignedGroups.map((group) => {
              const lesson = group.lead;
              const client = state.clients.find((c) => c.ClientID === lesson.ClientID);
              const loc = state.locations.find((l) => l.LocationID === lesson.LocationID);
              const isMultiDay = group.items.length > 1;
              return (
                <div
                  key={group.key}
                  draggable={!isMultiDay}
                  onDragStart={(e) => {
                    if (isMultiDay) return;
                    e.dataTransfer.setData('text/plain', lesson.LessonID);
                    e.dataTransfer.effectAllowed = 'move';
                    setDragLessonId(lesson.LessonID);
                  }}
                  onDragEnd={() => {
                    setDragLessonId(null);
                    setDragOverInstId(null);
                  }}
                  className="shrink-0 w-[300px] rounded-xl border border-amber-300 bg-white p-3 shadow-2xs flex flex-col justify-between gap-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <GripVertical className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <button
                          type="button"
                          onClick={() => client && setDrillTarget({ type: 'client', id: client.ClientID })}
                          className="text-xs font-extrabold text-slate-950 hover:text-sky-700 hover:underline truncate text-left"
                        >
                          {client?.Name || 'Client'}
                        </button>
                      </div>
                      <span className="text-[11px] font-mono tabular-nums font-extrabold text-amber-900 shrink-0">
                        {group.totalHours.toFixed(1)}h
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-600">
                      {lesson.StartTime}–{lesson.EndTime} · {group.items.length}{' '}
                      {group.items.length === 1 ? 'day' : 'days'}
                      {lesson.FamilyBookingID ? ' · Family Split' : ''}
                    </div>
                    <button
                      type="button"
                      onClick={() => loc && setDrillTarget({ type: 'location', id: loc.LocationID })}
                      className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-600 hover:text-sky-700 hover:underline truncate max-w-full"
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: loc?.PinColor || '#0284C7' }}
                      />
                      <span className="truncate">{loc?.Name}</span>
                    </button>

                    {/* Draggable & Clickable Day Chips for Per-Day Assignment */}
                    <div className="mt-2 flex flex-wrap gap-1">
                      {group.items.map((dayLesson) => (
                        <button
                          key={dayLesson.LessonID}
                          type="button"
                          draggable
                          title="Click to assign this day or drag onto an instructor row"
                          onDragStart={(e) => {
                            e.stopPropagation();
                            e.dataTransfer.setData('text/plain', dayLesson.LessonID);
                            e.dataTransfer.effectAllowed = 'move';
                            setDragLessonId(dayLesson.LessonID);
                          }}
                          onDragEnd={() => {
                            setDragLessonId(null);
                            setDragOverInstId(null);
                          }}
                          onClick={() => openTransfer(dayLesson, 'single')}
                          className="px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 hover:border-sky-400 hover:bg-sky-50 text-[10px] font-mono tabular-nums font-bold text-slate-800 cursor-grab active:cursor-grabbing transition"
                        >
                          {formatReadableDate(dayLesson.Date).replace(/,.*$/, '')}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => openTransfer(lesson, isMultiDay ? 'all' : 'single')}
                      className="flex-1 min-h-[34px] px-2 rounded-lg bg-slate-950 hover:bg-slate-800 text-white text-[11px] font-bold transition whitespace-nowrap"
                    >
                      {isMultiDay ? `Assign All (${group.items.length}d)` : 'Assign Instructor'}
                    </button>
                    {isMultiDay && (
                      <button
                        type="button"
                        onClick={() => openTransfer(lesson, 'custom')}
                        className="min-h-[34px] px-2.5 rounded-lg border border-sky-300 bg-sky-50 hover:bg-sky-100 text-sky-950 text-[11px] font-bold whitespace-nowrap"
                      >
                        By Day
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditBooking(lesson)}
                      className="min-h-[34px] px-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-bold"
                    >
                      Edit
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* View Mode Tabs + Rich Multi-Filter Bar */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3.5">
        {/* Row 1: View Mode Switcher + Day/Week/All Scope */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl overflow-x-auto no-scrollbar max-w-full">
            {(
              [
                { id: 'timeline', label: 'By Day', icon: Clock },
                { id: 'week', label: 'By Week', icon: CalendarDays },
                { id: 'by-client', label: 'By Client', icon: Users },
                { id: 'by-instructor', label: 'By Instructor', icon: User },
                { id: 'by-location', label: 'By Location', icon: MapPin },
                { id: 'open-hours', label: 'Open Hours', icon: CalendarClock },
                { id: 'free-hours', label: 'Free Slots', icon: Sparkles },
                { id: 'list', label: 'List', icon: List },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = viewMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setViewMode(tab.id);
                    if (tab.id === 'timeline') setScope('day');
                    if (tab.id === 'week' || tab.id === 'open-hours') setScope('week');
                    if (tab.id === 'free-hours' && scope === 'all') setScope('week');
                  }}
                  className={`min-h-[40px] px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Scope Toggle (Day / Week / All) for grouped, list, and free-hours views */}
          {(viewMode === 'by-client' ||
            viewMode === 'by-instructor' ||
            viewMode === 'by-location' ||
            viewMode === 'free-hours' ||
            viewMode === 'list') && (
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setScope('day')}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                  scope === 'day' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'
                }`}
              >
                Selected Day
              </button>
              <button
                type="button"
                onClick={() => setScope('week')}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                  scope === 'week' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'
                }`}
              >
                Full Week (7d)
              </button>
              {viewMode !== 'free-hours' && (
                <button
                  type="button"
                  onClick={() => setScope('all')}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                    scope === 'all' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  All Active
                </button>
              )}
            </div>
          )}
        </div>

        {/* Row 2: Multi-Criteria Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-3 border-t border-slate-100">
          {/* Search */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search client or instructor..."
              className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
            />
          </div>

          {/* Filter by Instructor */}
          <select
            aria-label="Filter by instructor"
            value={instructorFilter}
            onChange={(e) => setInstructorFilter(e.target.value)}
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 focus:border-sky-600 focus:outline-none"
          >
            <option value="all">All Instructors ({teachingInstructors.length})</option>
            {teachingInstructors.map((inst) => (
              <option key={inst.InstructorID} value={inst.InstructorID}>
                {inst.Name}
              </option>
            ))}
          </select>

          {/* Filter by Meeting Point / Location */}
          <select
            aria-label="Filter by meeting point"
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value)}
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 focus:border-sky-600 focus:outline-none"
          >
            <option value="all">All Meeting Points</option>
            {state.locations.map((loc) => (
              <option key={loc.LocationID} value={loc.LocationID}>
                {loc.Name} ({loc.ResortArea})
              </option>
            ))}
          </select>

          {/* Filter by Availability State */}
          <select
            aria-label="Filter by free hours"
            value={availabilityFilter}
            onChange={(e) => setAvailabilityFilter(e.target.value as AvailabilityFilter)}
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 focus:border-sky-600 focus:outline-none"
          >
            <option value="all">Availability: All</option>
            <option value="has-free">Only With Free Hours</option>
            <option value="fully-booked">Fully Booked / No Free Slots</option>
          </select>

          {/* Minimum Free Slot Length (for Free Hours & Availability Filtering) */}
          <div className="flex items-center gap-2">
            <select
              aria-label="Minimum free slot duration"
              value={minFreeMinutes}
              onChange={(e) => setMinFreeMinutes(Number(e.target.value))}
              className="flex-1 min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 focus:border-sky-600 focus:outline-none"
            >
              <option value={30}>Free gap: 30m+</option>
              <option value={60}>Free gap: 1h+</option>
              <option value={120}>Free gap: 2h+</option>
              <option value={180}>Free gap: 3h+</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-[42px] px-3 rounded-xl text-xs font-bold text-sky-700 hover:bg-sky-50 whitespace-nowrap"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </section>

      {/* ================= VIEW 1: DAY TIMELINE GRID ================= */}
      {viewMode === 'timeline' && (
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <div className="min-w-[860px]">
              <div className="grid grid-cols-[215px_1fr] border-b border-slate-200 bg-slate-50">
                <div className="px-4 py-3 text-xs font-bold text-slate-600 border-r border-slate-200 flex items-center justify-between">
                  <span>Instructor</span>
                  <span className="font-normal text-slate-400">Free / Booked</span>
                </div>
                <div className="relative h-10">
                  {HOUR_MARKERS.map((hour, idx) => {
                    const leftPct = ((hour * 60 - GRID_START_MIN) / TOTAL_GRID_MIN) * 100;
                    return (
                      <div
                        key={hour}
                        style={{ left: `${leftPct}%` }}
                        className={`absolute top-0 bottom-0 flex items-center text-[11px] font-mono tabular-nums font-semibold text-slate-500 ${
                          idx === HOUR_MARKERS.length - 1 ? '-translate-x-full pr-2' : 'pl-1.5'
                        }`}
                      >
                        {String(hour).padStart(2, '0')}:00
                      </div>
                    );
                  })}
                </div>
              </div>

              {filteredInstructors.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  No instructors match the active filters.
                </div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {filteredInstructors.map((inst) => {
                    const instLessons = state.lessons
                      .filter(
                        (l) =>
                          l.InstructorID === inst.InstructorID &&
                          l.Date === selectedDate &&
                          l.Status !== 'Cancelled'
                      )
                      .sort((a, b) => timeToMinutes(a.StartTime) - timeToMinutes(b.StartTime));
                    const openWindows = getMergedOpenWindows(
                      state.availability,
                      inst.InstructorID,
                      selectedDate
                    );
                    const freeGaps = getInstructorFreeGaps(
                      inst.InstructorID,
                      selectedDate,
                      state.availability,
                      state.lessons,
                      minFreeMinutes
                    );
                    const instHours = instLessons.reduce(
                      (sum, l) => sum + getLessonDurationHours(l.StartTime, l.EndTime),
                      0
                    );
                    const openTotalHours = openWindows.reduce((s, w) => s + (w.end - w.start) / 60, 0);
                    const utilizationPct =
                      openTotalHours > 0 ? Math.min(100, Math.round((instHours / openTotalHours) * 100)) : 0;
                    const instFreeHours = freeGaps.reduce((s, g) => s + g.durationMinutes / 60, 0);

                    const tightLessonIds = new Set<string>();
                    for (let i = 1; i < instLessons.length; i++) {
                      const trans = getLocationTransition(instLessons[i - 1], instLessons[i], state.locations);
                      if (trans?.isTight) tightLessonIds.add(instLessons[i].LessonID);
                    }

                    const isDropTarget = dragOverInstId === inst.InstructorID;

                    return (
                      <div
                        key={inst.InstructorID}
                        className="grid grid-cols-[215px_1fr] min-h-[88px] items-stretch"
                      >
                        <div className="px-4 py-3 border-r border-slate-200 bg-white flex flex-col justify-between">
                          <div>
                            <div className="flex items-center justify-between gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setDrillTarget({ type: 'instructor', id: inst.InstructorID })
                                }
                                className="flex items-center gap-2 min-w-0 text-left group"
                              >
                                <span
                                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                                  style={{ backgroundColor: inst.ColorCode }}
                                />
                                <span className="text-sm font-extrabold text-slate-950 group-hover:text-sky-700 group-hover:underline truncate">
                                  {inst.Name}
                                </span>
                              </button>
                              {openTotalHours > 0 && (
                                <span className="text-[10px] font-mono tabular-nums font-bold text-slate-500 shrink-0">
                                  {utilizationPct}%
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-600">
                              <span>{instHours.toFixed(1)}h booked</span>
                              {' · '}
                              <span className={instFreeHours > 0 ? 'text-emerald-700 font-semibold' : 'text-slate-400'}>
                                {instFreeHours.toFixed(1)}h free
                              </span>
                            </div>
                          </div>

                          <div className="mt-2 flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() =>
                                setAvailTarget({ instructor: inst, date: selectedDate, bulk: false })
                              }
                              className="inline-flex items-center gap-1 text-xs font-bold text-sky-700 hover:text-sky-900"
                            >
                              <Clock className="w-3.5 h-3.5" />
                              <span>Edit Hours</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setAvailTarget({ instructor: inst, date: selectedDate, bulk: true })
                              }
                              className="text-[11px] font-bold text-emerald-700 hover:underline"
                            >
                              Bulk →
                            </button>
                          </div>
                        </div>

                        <div
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'move';
                            if (dragOverInstId !== inst.InstructorID) {
                              setDragOverInstId(inst.InstructorID);
                            }
                          }}
                          onDragLeave={(e) => {
                            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                              setDragOverInstId(null);
                            }
                          }}
                          onDrop={(e) => handleTimelineDrop(e, inst)}
                          className={`relative bg-unavailable-hatch transition ${
                            isDropTarget ? 'ring-2 ring-inset ring-sky-500' : ''
                          }`}
                        >
                          {HOUR_MARKERS.slice(1, -1).map((hour) => {
                            const leftPct = ((hour * 60 - GRID_START_MIN) / TOTAL_GRID_MIN) * 100;
                            return (
                              <div
                                key={hour}
                                style={{ left: `${leftPct}%` }}
                                className="absolute top-0 bottom-0 w-px bg-slate-200/90 pointer-events-none"
                              />
                            );
                          })}

                          {openWindows.map((win, wIdx) => {
                            const clampedStart = Math.max(GRID_START_MIN, win.start);
                            const clampedEnd = Math.min(GRID_END_MIN, win.end);
                            if (clampedEnd <= clampedStart) return null;
                            const leftPct = ((clampedStart - GRID_START_MIN) / TOTAL_GRID_MIN) * 100;
                            const widthPct = ((clampedEnd - clampedStart) / TOTAL_GRID_MIN) * 100;
                            return (
                              <button
                                key={wIdx}
                                type="button"
                                title={`Open ${minutesToTime(win.start)}–${minutesToTime(win.end)}. Click to book or drop a lesson here.`}
                                onClick={(e) =>
                                  handleOpenWindowClick(e, inst.InstructorID, clampedStart, clampedEnd)
                                }
                                style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                                className={`absolute top-1.5 bottom-1.5 border rounded-lg transition cursor-pointer ${
                                  isDropTarget
                                    ? 'bg-sky-50/70 border-sky-400'
                                    : 'bg-white border-emerald-200/90 hover:border-sky-400 hover:bg-sky-50/40'
                                }`}
                              >
                                <span className="sr-only">
                                  Book {inst.Name} between {minutesToTime(win.start)} and {minutesToTime(win.end)}
                                </span>
                              </button>
                            );
                          })}

                          {instLessons.map((lesson) => {
                            const startMin = Math.max(GRID_START_MIN, timeToMinutes(lesson.StartTime));
                            const endMin = Math.min(GRID_END_MIN, timeToMinutes(lesson.EndTime));
                            const leftPct = ((startMin - GRID_START_MIN) / TOTAL_GRID_MIN) * 100;
                            const widthPct = Math.max(6, ((endMin - startMin) / TOTAL_GRID_MIN) * 100);
                            const client = state.clients.find((c) => c.ClientID === lesson.ClientID);
                            const loc = state.locations.find((l) => l.LocationID === lesson.LocationID);
                            const bgColor = loc?.PinColor || '#0284C7';
                            const fgColor = getContrastTextColor(bgColor);
                            const isDimmed =
                              locationFilter !== 'all' && locationFilter !== lesson.LocationID;
                            const isTight = tightLessonIds.has(lesson.LessonID);
                            const isDraggingThis = dragLessonId === lesson.LessonID;

                            return (
                              <button
                                key={lesson.LessonID}
                                type="button"
                                draggable
                                onDragStart={(e) => {
                                  e.dataTransfer.setData('text/plain', lesson.LessonID);
                                  e.dataTransfer.effectAllowed = 'move';
                                  setDragLessonId(lesson.LessonID);
                                }}
                                onDragEnd={() => {
                                  setDragLessonId(null);
                                  setDragOverInstId(null);
                                }}
                                onClick={() => setActionLesson(lesson)}
                                style={{
                                  left: `${leftPct}%`,
                                  width: `${widthPct}%`,
                                  backgroundColor: bgColor,
                                  color: fgColor,
                                }}
                                className={`absolute top-2 bottom-2 px-2 py-1.5 rounded-lg text-left overflow-hidden shadow-xs hover:brightness-105 active:scale-[0.99] transition flex flex-col justify-between z-10 cursor-grab active:cursor-grabbing ${
                                  isDraggingThis ? 'opacity-45 ring-2 ring-slate-950' : isDimmed ? 'opacity-25' : 'opacity-100'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1 min-w-0">
                                  <span className="inline-flex items-center gap-1 text-xs font-extrabold truncate">
                                    <GripVertical className="w-3 h-3 opacity-60 shrink-0" />
                                    <span className="truncate">{client?.Name || 'Client'}</span>
                                  </span>
                                  <span className="inline-flex items-center gap-0.5 shrink-0">
                                    {lesson.CheckedInAt && (
                                      <Check className="w-3.5 h-3.5" aria-label="Client checked in" />
                                    )}
                                    {isTight && (
                                      <AlertTriangle
                                        className="w-3.5 h-3.5"
                                        aria-label="Tight location transfer buffer"
                                      />
                                    )}
                                  </span>
                                </div>
                                <div className="text-[11px] font-mono tabular-nums opacity-95 truncate pl-4">
                                  {lesson.StartTime}–{lesson.EndTime} · {loc?.Name}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 h-3 rounded-xs bg-white border border-emerald-300 inline-block" />
                <span>Open availability (click to book or drop lesson)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 h-3 rounded-xs bg-unavailable-hatch border border-slate-300 inline-block" />
                <span>Unavailable (strictly blocked)</span>
              </span>
            </div>
            <span className="text-slate-500">Drag lessons to reassign/reschedule · Click for quick shift &amp; transfer</span>
          </div>
        </div>
      )}

      {/* ================= VIEW 2: WEEK MATRIX GRID (7 Days × Instructors) ================= */}
      {viewMode === 'week' && (
        <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto">
          <table className="w-full min-w-[920px] text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
                <th className="py-3.5 px-4 w-48">Instructor</th>
                {weekDays.map((d) => (
                  <th key={d.iso} className="py-3.5 px-2.5 font-mono tabular-nums">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDate(d.iso);
                        setViewMode('timeline');
                        setScope('day');
                      }}
                      className="text-left hover:text-sky-700 transition"
                    >
                      <div className="text-slate-500">{d.isToday ? 'Today' : d.dayShort}</div>
                      <div className="text-slate-950">
                        {d.dayNum} {d.monthShort}
                      </div>
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredInstructors.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-sm text-slate-500">
                    No instructors match your filters.
                  </td>
                </tr>
              ) : (
                filteredInstructors.map((inst) => (
                  <tr key={inst.InstructorID} className="align-top">
                    <td className="py-3.5 px-4">
                      <button
                        type="button"
                        onClick={() => setDrillTarget({ type: 'instructor', id: inst.InstructorID })}
                        className="flex items-center gap-2 text-left group"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: inst.ColorCode }}
                        />
                        <span className="text-sm font-extrabold text-slate-950 group-hover:text-sky-700 group-hover:underline">
                          {inst.Name}
                        </span>
                      </button>
                      <div className="mt-1 text-[11px] font-mono tabular-nums text-emerald-700 font-semibold">
                        {(
                          (instructorFreeMap.get(inst.InstructorID) || []).reduce(
                            (s, g) => s + g.durationMinutes,
                            0
                          ) / 60
                        ).toFixed(1)}
                        h free this week
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setAvailTarget({ instructor: inst, date: selectedDate, bulk: true })
                        }
                        className="mt-1.5 text-[11px] font-bold text-sky-700 hover:underline"
                      >
                        Set Open Hours →
                      </button>
                    </td>

                    {weekDays.map((d) => {
                      const dayLessons = state.lessons
                        .filter(
                          (l) =>
                            l.InstructorID === inst.InstructorID &&
                            l.Date === d.iso &&
                            l.Status !== 'Cancelled' &&
                            (locationFilter === 'all' || l.LocationID === locationFilter)
                        )
                        .sort((a, b) => timeToMinutes(a.StartTime) - timeToMinutes(b.StartTime));

                      const openWins = getMergedOpenWindows(state.availability, inst.InstructorID, d.iso);
                      const freeGaps = getInstructorFreeGaps(
                        inst.InstructorID,
                        d.iso,
                        state.availability,
                        state.lessons,
                        minFreeMinutes
                      );

                      return (
                        <td key={d.iso} className="p-2 space-y-1.5">
                          {openWins.length === 0 ? (
                            <button
                              type="button"
                              onClick={() => setAvailTarget({ instructor: inst, date: d.iso })}
                              className="w-full rounded-lg bg-unavailable-hatch border border-slate-200 px-2 py-2.5 text-center text-[11px] text-slate-500 hover:border-slate-400"
                            >
                              Day Off
                            </button>
                          ) : (
                            <>
                              {dayLessons.map((lesson) => {
                                const client = state.clients.find((c) => c.ClientID === lesson.ClientID);
                                const loc = state.locations.find((l) => l.LocationID === lesson.LocationID);
                                const bg = loc?.PinColor || '#0284C7';
                                const fg = getContrastTextColor(bg);
                                return (
                                  <button
                                    key={lesson.LessonID}
                                    type="button"
                                    onClick={() => setActionLesson(lesson)}
                                    style={{ backgroundColor: bg, color: fg }}
                                    className="w-full rounded-lg px-2 py-1.5 text-left hover:brightness-105 transition"
                                  >
                                    <div className="text-[11px] font-mono tabular-nums font-bold">
                                      {lesson.StartTime}–{lesson.EndTime}
                                    </div>
                                    <div className="text-[11px] font-extrabold truncate">
                                      {client?.Name}
                                    </div>
                                  </button>
                                );
                              })}

                              {freeGaps.map((gap, gIdx) => (
                                <button
                                  key={gIdx}
                                  type="button"
                                  onClick={() =>
                                    openNewBooking({
                                      instructorId: inst.InstructorID,
                                      date: d.iso,
                                      startTime: gap.startTime,
                                      endTime: gap.endTime,
                                    })
                                  }
                                  className="w-full rounded-lg border border-dashed border-emerald-300 bg-emerald-50/70 hover:bg-emerald-100/70 px-2 py-1 text-left text-[11px] font-mono tabular-nums text-emerald-900 transition"
                                >
                                  + {gap.startTime}–{gap.endTime}
                                </button>
                              ))}
                            </>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ================= VIEW 3: FREE HOURS FINDER (Day / Week) ================= */}
      {viewMode === 'free-hours' && (
        <section className="space-y-4">
          {allFreeGaps.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
              <p className="text-base font-bold text-slate-900">
                No open free slots found ({Math.round(minFreeMinutes / 60 * 10) / 10}h+ minimum)
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Try switching to Full Week (7d), lowering the minimum gap duration, or opening more instructor hours.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {allFreeGaps.map((gap, idx) => {
                const hours = (gap.durationMinutes / 60).toFixed(1);
                return (
                  <div
                    key={`${gap.instructorId}-${gap.date}-${gap.startTime}-${idx}`}
                    className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4 hover:border-emerald-400 transition"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setDrillTarget({ type: 'instructor', id: gap.instructor.InstructorID })
                          }
                          className="flex items-center gap-2 min-w-0 text-left group"
                        >
                          <span
                            className="w-3 h-3 rounded-xs shrink-0"
                            style={{ backgroundColor: gap.instructor.ColorCode }}
                          />
                          <h3 className="text-base font-extrabold text-slate-950 group-hover:text-sky-700 group-hover:underline truncate">
                            {gap.instructor.Name}
                          </h3>
                        </button>
                        <span className="font-mono tabular-nums text-xs font-extrabold text-emerald-700 whitespace-nowrap">
                          {hours}h free
                        </span>
                      </div>

                      <div className="mt-2 text-xs text-slate-500">
                        {gap.instructor.Languages} · {gap.instructor.Certifications}
                      </div>

                      <div className="mt-3 pt-3 border-t border-slate-100 flex items-baseline justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-700">
                          {formatReadableDate(gap.date)}
                        </span>
                        <span className="text-sm font-extrabold font-mono tabular-nums text-slate-950">
                          {gap.startTime} – {gap.endTime}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        openNewBooking({
                          instructorId: gap.instructorId,
                          date: gap.date,
                          startTime: gap.startTime,
                          endTime: gap.endTime,
                        })
                      }
                      className="w-full min-h-[44px] rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Book This Free Slot</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ================= VIEW 4: BY CLIENT (Drill-Down Grouped) ================= */}
      {viewMode === 'by-client' && (
        <section className="space-y-4">
          {groupedByClient.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              No client bookings found for this period. Try switching scope to Full Week (7d) or All Active.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {groupedByClient.map(({ clientId, client, lessons, totalHours, unassignedCount }) => (
                <div
                  key={clientId}
                  className="rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col"
                >
                  <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/70 flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => client && setDrillTarget({ type: 'client', id: client.ClientID })}
                      className="text-left min-w-0 group"
                    >
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-extrabold text-slate-950 group-hover:text-sky-700 group-hover:underline truncate">
                          {client?.Name || 'Client'}
                        </h3>
                        <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-sky-700 shrink-0" />
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {client ? `${SKILL_LEVELS[client.SkillLevel]?.shortLabel} · ${client.AgeGroup}` : ''}
                        {' · '}
                        <span className="font-mono tabular-nums font-bold text-slate-900">
                          {totalHours.toFixed(1)}h
                        </span>
                        {unassignedCount > 0 && (
                          <span className="text-amber-700 font-bold"> · {unassignedCount} unassigned</span>
                        )}
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => openNewBooking({ clientId, date: selectedDate })}
                      className="min-h-[36px] px-3 rounded-lg bg-slate-950 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1 shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Book</span>
                    </button>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {lessons.map((lesson) => {
                      const inst = state.instructors.find((i) => i.InstructorID === lesson.InstructorID);
                      const loc = state.locations.find((l) => l.LocationID === lesson.LocationID);
                      const dur = getLessonDurationHours(lesson.StartTime, lesson.EndTime);
                      return (
                        <div
                          key={lesson.LessonID}
                          className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50/70"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="text-xs font-extrabold font-mono tabular-nums text-slate-900">
                              {formatReadableDate(lesson.Date)} · {lesson.StartTime}–{lesson.EndTime} ({dur.toFixed(1)}h)
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs">
                              {lesson.InstructorID === 'UNASSIGNED' ? (
                                <span className="font-bold text-amber-800">Unassigned Pool</span>
                              ) : inst ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDrillTarget({ type: 'instructor', id: inst.InstructorID })
                                  }
                                  className="inline-flex items-center gap-1 font-bold text-slate-800 hover:text-sky-700 hover:underline"
                                >
                                  <span
                                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                                    style={{ backgroundColor: inst.ColorCode }}
                                  />
                                  <span>{inst.Name}</span>
                                </button>
                              ) : null}
                              {loc && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDrillTarget({ type: 'location', id: loc.LocationID })
                                  }
                                  className="inline-flex items-center gap-1 text-slate-600 hover:text-sky-700 hover:underline"
                                >
                                  <MapPin className="w-3 h-3" style={{ color: loc.PinColor }} />
                                  <span>{loc.Name}</span>
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openTransfer(lesson, 'single')}
                              className="min-h-[32px] px-2.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-900 text-[11px] font-bold"
                            >
                              {lesson.InstructorID === 'UNASSIGNED' ? 'Assign' : 'Transfer'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setActionLesson(lesson)}
                              className="min-h-[32px] px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-[11px] font-bold"
                            >
                              Manage
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ================= VIEW 5: BY INSTRUCTOR (Drill-Down Grouped) ================= */}
      {viewMode === 'by-instructor' && (
        <section className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {groupedByInstructor.map(({ inst, lessons, bookedHours, openHours, freeHours }) => (
              <div
                key={inst.InstructorID}
                className="rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col"
              >
                <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setDrillTarget({ type: 'instructor', id: inst.InstructorID })}
                    className="text-left min-w-0 group"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="w-3 h-3 rounded-xs shrink-0"
                        style={{ backgroundColor: inst.ColorCode }}
                      />
                      <h3 className="text-base font-extrabold text-slate-950 group-hover:text-sky-700 group-hover:underline truncate">
                        {inst.Name}
                      </h3>
                      <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-sky-700 shrink-0" />
                    </div>
                    <p className="text-xs font-mono tabular-nums text-slate-600 mt-0.5">
                      <strong className="text-slate-900">{bookedHours.toFixed(1)}h</strong> booked ·{' '}
                      <span>{openHours.toFixed(1)}h open</span> ·{' '}
                      <span className="text-emerald-700 font-bold">{freeHours.toFixed(1)}h free</span>
                    </p>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setAvailTarget({ instructor: inst, date: selectedDate, bulk: true })
                      }
                      className="min-h-[36px] px-2.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-950 text-xs font-bold inline-flex items-center gap-1"
                    >
                      <CalendarClock className="w-3.5 h-3.5" />
                      <span>Open Hours</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openNewBooking({ instructorId: inst.InstructorID, date: selectedDate })}
                      className="min-h-[36px] px-2.5 rounded-lg bg-slate-950 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Book</span>
                    </button>
                  </div>
                </div>

                {lessons.length === 0 ? (
                  <div className="p-5 text-xs text-slate-500">
                    No booked lessons in this period. Click <strong>Open Hours</strong> to adjust availability or <strong>Book</strong> to assign.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {lessons.map((lesson) => {
                      const client = state.clients.find((c) => c.ClientID === lesson.ClientID);
                      const loc = state.locations.find((l) => l.LocationID === lesson.LocationID);
                      return (
                        <div
                          key={lesson.LessonID}
                          className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50/70"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="text-xs font-extrabold font-mono tabular-nums text-slate-900">
                              {formatReadableDate(lesson.Date)} · {lesson.StartTime}–{lesson.EndTime}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs">
                              {client && (
                                <button
                                  type="button"
                                  onClick={() => setDrillTarget({ type: 'client', id: client.ClientID })}
                                  className="font-bold text-slate-900 hover:text-sky-700 hover:underline"
                                >
                                  {client.Name}
                                </button>
                              )}
                              {loc && (
                                <button
                                  type="button"
                                  onClick={() => setDrillTarget({ type: 'location', id: loc.LocationID })}
                                  className="inline-flex items-center gap-1 text-slate-600 hover:text-sky-700 hover:underline"
                                >
                                  <MapPin className="w-3 h-3" style={{ color: loc.PinColor }} />
                                  <span>{loc.Name}</span>
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openTransfer(lesson, 'single')}
                              className="min-h-[32px] px-2.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-900 text-[11px] font-bold"
                            >
                              Transfer
                            </button>
                            <button
                              type="button"
                              onClick={() => setActionLesson(lesson)}
                              className="min-h-[32px] px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-[11px] font-bold"
                            >
                              Manage
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ================= VIEW 6: BY MEETING POINT / LOCATION (Drill-Down Grouped) ================= */}
      {viewMode === 'by-location' && (
        <section className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {groupedByLocation.map(({ loc, lessons, totalHours, totalSkiers, instructorCount }) => (
              <div
                key={loc.LocationID}
                className="rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col"
              >
                <div className="h-2 w-full" style={{ backgroundColor: loc.PinColor }} />
                <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/70 flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setDrillTarget({ type: 'location', id: loc.LocationID })}
                    className="text-left min-w-0 group"
                  >
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-extrabold text-slate-950 group-hover:text-sky-700 group-hover:underline truncate">
                        {loc.Name}
                      </h3>
                      <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-sky-700 shrink-0" />
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {loc.ResortArea} ·{' '}
                      <span className="font-mono tabular-nums font-bold text-slate-900">
                        {lessons.length} lessons · {totalHours.toFixed(1)}h · {totalSkiers} skiers · {instructorCount} inst.
                      </span>
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => openNewBooking({ locationId: loc.LocationID, date: selectedDate })}
                    className="min-h-[36px] px-3 rounded-lg bg-slate-950 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Book Here</span>
                  </button>
                </div>

                {lessons.length === 0 ? (
                  <div className="p-5 text-xs text-slate-500">
                    No active lessons at {loc.Name} for this period.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {lessons.map((lesson) => {
                      const client = state.clients.find((c) => c.ClientID === lesson.ClientID);
                      const inst = state.instructors.find((i) => i.InstructorID === lesson.InstructorID);
                      return (
                        <div
                          key={lesson.LessonID}
                          className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50/70"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="text-xs font-extrabold font-mono tabular-nums text-slate-900">
                              {formatReadableDate(lesson.Date)} · {lesson.StartTime}–{lesson.EndTime}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs">
                              {client && (
                                <button
                                  type="button"
                                  onClick={() => setDrillTarget({ type: 'client', id: client.ClientID })}
                                  className="font-bold text-slate-900 hover:text-sky-700 hover:underline"
                                >
                                  {client.Name}
                                </button>
                              )}
                              {lesson.InstructorID === 'UNASSIGNED' ? (
                                <span className="font-bold text-amber-800">Unassigned Pool</span>
                              ) : inst ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDrillTarget({ type: 'instructor', id: inst.InstructorID })
                                  }
                                  className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-sky-700 hover:underline"
                                >
                                  <span
                                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                                    style={{ backgroundColor: inst.ColorCode }}
                                  />
                                  <span>{inst.Name}</span>
                                </button>
                              ) : null}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => setActionLesson(lesson)}
                            className="min-h-[32px] px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-[11px] font-bold"
                          >
                            Manage
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ================= VIEW 7: ADVANCE OPEN WORKING HOURS MATRIX ================= */}
      {viewMode === 'open-hours' && (
        <section className="space-y-3.5">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <CalendarClock className="w-5 h-5 text-emerald-800 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-extrabold text-emerald-950">
                  Instructor Working Hours — Advance Schedule
                </h2>
                <p className="text-xs text-emerald-900/80">
                  Click any day cell to open/close hours, use the top <strong>← / →</strong> arrows to jump weeks ahead, or click <strong>Bulk Open Range</strong> to open 7–60 days at once.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                setAvailTarget({
                  instructor: filteredInstructors[0] || teachingInstructors[0] || null,
                  date: selectedDate,
                  bulk: true,
                })
              }
              className="min-h-[40px] px-4 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <CalendarClock className="w-4 h-4" />
              <span>Bulk Open Range (7–60d)</span>
            </button>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full min-w-[840px] text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
                  <th className="py-3.5 px-4 w-56">Instructor</th>
                  {weekDays.map((d) => (
                    <th key={d.iso} className="py-3.5 px-2.5 text-center font-mono tabular-nums">
                      <div className="text-slate-500">{d.isToday ? 'Today' : d.dayShort}</div>
                      <div className="text-slate-950">
                        {d.dayNum} {d.monthShort}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredInstructors.map((inst) => (
                  <tr key={inst.InstructorID}>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => setDrillTarget({ type: 'instructor', id: inst.InstructorID })}
                        className="flex items-center gap-2 text-left group"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: inst.ColorCode }}
                        />
                        <span className="text-sm font-extrabold text-slate-950 group-hover:text-sky-700 group-hover:underline">
                          {inst.Name}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setAvailTarget({ instructor: inst, date: selectedDate, bulk: true })
                        }
                        className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:underline"
                      >
                        <CalendarClock className="w-3 h-3" />
                        <span>Bulk Open Range →</span>
                      </button>
                    </td>
                    {weekDays.map((d) => {
                      const windows = getMergedOpenWindows(state.availability, inst.InstructorID, d.iso);
                      const dayBookedCount = state.lessons.filter(
                        (l) =>
                          l.InstructorID === inst.InstructorID &&
                          l.Date === d.iso &&
                          l.Status !== 'Cancelled'
                      ).length;
                      return (
                        <td key={d.iso} className="p-2 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              setAvailTarget({ instructor: inst, date: d.iso, bulk: false })
                            }
                            className={`w-full min-h-[58px] px-2 py-1.5 rounded-xl border text-[11px] font-mono tabular-nums font-semibold transition flex flex-col items-center justify-center ${
                              windows.length === 0
                                ? 'bg-unavailable-hatch border-slate-200 text-slate-500 hover:border-slate-400'
                                : 'bg-emerald-50/80 border-emerald-200 text-emerald-950 hover:border-sky-500'
                            }`}
                          >
                            {windows.length === 0 ? (
                              <span>Day Off</span>
                            ) : (
                              <>
                                {windows.map((w, idx) => (
                                  <div key={idx}>
                                    {minutesToTime(w.start)}–{minutesToTime(w.end)}
                                  </div>
                                ))}
                                {dayBookedCount > 0 && (
                                  <div className="mt-0.5 text-[10px] font-sans font-bold text-sky-800">
                                    {dayBookedCount} booked
                                  </div>
                                )}
                              </>
                            )}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ================= VIEW 8: FILTERED LIST VIEW (Day / Week / All) ================= */}
      {viewMode === 'list' && (
        <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto">
          <table className="w-full min-w-[780px] text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
                <th className="py-3.5 px-4">Date &amp; Time</th>
                <th className="py-3.5 px-4">Instructor</th>
                <th className="py-3.5 px-4">Client &amp; Level</th>
                <th className="py-3.5 px-4">Meeting Point</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {scopedLessonsForViews.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-sm text-slate-500">
                    No bookings match the selected filters.
                  </td>
                </tr>
              ) : (
                scopedLessonsForViews.map((lesson) => {
                  const inst = state.instructors.find((i) => i.InstructorID === lesson.InstructorID);
                  const client = state.clients.find((c) => c.ClientID === lesson.ClientID);
                  const loc = state.locations.find((l) => l.LocationID === lesson.LocationID);
                  const skill = client ? SKILL_LEVELS[client.SkillLevel]?.shortLabel : '';

                  return (
                    <tr key={lesson.LessonID} className="hover:bg-slate-50/70 transition">
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="text-xs font-semibold text-slate-900">
                          {formatReadableDate(lesson.Date)}
                        </div>
                        <div className="text-xs font-mono tabular-nums text-slate-600">
                          {lesson.StartTime} – {lesson.EndTime}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {lesson.InstructorID === 'UNASSIGNED' ? (
                          <span className="text-xs font-extrabold text-amber-800">Unassigned Pool</span>
                        ) : inst ? (
                          <button
                            type="button"
                            onClick={() => setDrillTarget({ type: 'instructor', id: inst.InstructorID })}
                            className="flex items-center gap-2 text-left hover:text-sky-700 hover:underline"
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-xs shrink-0"
                              style={{ backgroundColor: inst.ColorCode }}
                            />
                            <span className="font-bold text-slate-950">{inst.Name}</span>
                          </button>
                        ) : null}
                      </td>
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => client && setDrillTarget({ type: 'client', id: client.ClientID })}
                          className="font-bold text-slate-950 hover:text-sky-700 hover:underline text-left"
                        >
                          {client?.Name}
                        </button>
                        <div className="text-xs text-slate-500">
                          {skill} · {client?.AgeGroup} · {lesson.LessonType}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => loc && setDrillTarget({ type: 'location', id: loc.LocationID })}
                          className="flex items-center gap-2 text-left hover:text-sky-700 hover:underline"
                        >
                          <span
                            className="w-3 h-3 rounded-xs shrink-0"
                            style={{ backgroundColor: loc?.PinColor || '#0284C7' }}
                          />
                          <span className="text-xs font-bold text-slate-900">{loc?.Name}</span>
                        </button>
                        <div className="text-[11px] text-slate-500 pl-5">{loc?.ResortArea}</div>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openTransfer(lesson, 'single')}
                            className="min-h-[36px] px-3 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-900 text-xs font-bold"
                          >
                            {lesson.InstructorID === 'UNASSIGNED' ? 'Assign' : 'Transfer'}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditBooking(lesson)}
                            className="min-h-[36px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold"
                          >
                            Edit
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Quick Lesson Action Sheet */}
      {actionLesson && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
          onClick={() => setActionLesson(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <p className="text-xs font-mono tabular-nums text-slate-500">
                {formatReadableDate(actionLesson.Date)} · {actionLesson.StartTime}–{actionLesson.EndTime}
              </p>
              <button
                type="button"
                onClick={() => {
                  const id = actionLesson.ClientID;
                  setActionLesson(null);
                  setDrillTarget({ type: 'client', id });
                }}
                className="mt-1 text-lg font-extrabold text-slate-950 hover:text-sky-700 hover:underline text-left"
              >
                {state.clients.find((c) => c.ClientID === actionLesson.ClientID)?.Name}
              </button>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-600">
                {actionLesson.InstructorID !== 'UNASSIGNED' ? (
                  <button
                    type="button"
                    onClick={() => {
                      const id = actionLesson.InstructorID;
                      setActionLesson(null);
                      setDrillTarget({ type: 'instructor', id });
                    }}
                    className="font-semibold hover:text-sky-700 hover:underline"
                  >
                    {state.instructors.find((i) => i.InstructorID === actionLesson.InstructorID)?.Name}
                  </button>
                ) : (
                  <span className="font-bold text-amber-800">Unassigned Pool</span>
                )}
                <span>·</span>
                <button
                  type="button"
                  onClick={() => {
                    const id = actionLesson.LocationID;
                    setActionLesson(null);
                    setDrillTarget({ type: 'location', id });
                  }}
                  className="font-semibold hover:text-sky-700 hover:underline"
                >
                  {state.locations.find((l) => l.LocationID === actionLesson.LocationID)?.Name}
                </button>
              </div>
            </div>

            {/* Flexible Manager Controls: Quick Time Shift (-30m / +30m) */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleQuickTimeShift(actionLesson, -30)}
                className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-900 text-xs font-bold font-mono tabular-nums transition"
              >
                ← Shift -30m
              </button>
              <button
                type="button"
                onClick={() => handleQuickTimeShift(actionLesson, 30)}
                className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-900 text-xs font-bold font-mono tabular-nums transition"
              >
                Shift +30m →
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => {
                  const target = actionLesson;
                  setActionLesson(null);
                  openTransfer(target, 'single');
                }}
                className="min-h-[46px] px-4 rounded-xl bg-sky-700 text-white text-sm font-bold hover:bg-sky-800 inline-flex items-center justify-center gap-2 transition"
              >
                <ArrowRightLeft className="w-4 h-4" />
                <span>
                  {actionLesson.InstructorID === 'UNASSIGNED'
                    ? 'Assign to Instructor'
                    : 'Transfer to Another Instructor'}
                </span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleDuplicateNextDay(actionLesson)}
                  className="min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-bold hover:bg-slate-50 inline-flex items-center justify-center gap-1.5 transition"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Next Day</span>
                </button>
                {actionLesson.InstructorID !== 'UNASSIGNED' ? (
                  <button
                    type="button"
                    onClick={() => handleMoveToUnassigned(actionLesson)}
                    className="min-h-[42px] px-3 rounded-xl border border-amber-300 bg-amber-50 text-amber-950 text-xs font-bold hover:bg-amber-100 inline-flex items-center justify-center gap-1.5 transition"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    <span>Move to Pool</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => openEditBooking(actionLesson)}
                    className="min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-bold hover:bg-slate-50 inline-flex items-center justify-center gap-1.5 transition"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => openEditBooking(actionLesson)}
                className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-bold hover:bg-slate-50 inline-flex items-center justify-center gap-2 transition"
              >
                <Edit3 className="w-4 h-4" />
                <span>Edit Time, Location or Notes</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = actionLesson;
                  setActionLesson(null);
                  setDrawerLesson(target);
                }}
                className="min-h-[44px] px-4 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 text-sm font-semibold hover:bg-slate-100 inline-flex items-center justify-center gap-2 transition"
              >
                <User className="w-4 h-4" />
                <span>Open Client Card &amp; Quick SMS</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <BookingModal
        isOpen={bookingModalOpen}
        initialLesson={editingLesson}
        prefill={bookingPrefill}
        onClose={() => setBookingModalOpen(false)}
      />

      <TransferLessonModal
        lesson={transferLesson}
        initialScope={transferScope}
        onClose={() => setTransferLesson(null)}
      />

      <FamilySaleModal
        isOpen={familyModalOpen}
        defaultDate={selectedDate}
        onClose={() => setFamilyModalOpen(false)}
      />

      {availTarget && (
        <AvailabilityModal
          instructor={availTarget.instructor}
          date={availTarget.date}
          initialBulkMode={availTarget.bulk}
          onClose={() => setAvailTarget(null)}
        />
      )}

      <ManagerDrillDownDrawer
        target={drillTarget}
        onNavigate={(next) => setDrillTarget(next)}
        onClose={() => setDrillTarget(null)}
        onSelectLesson={(lesson) => {
          setDrillTarget(null);
          setActionLesson(lesson);
        }}
        onTransferLesson={(lesson) => {
          setDrillTarget(null);
          openTransfer(lesson, 'single');
        }}
        onBookNew={(prefill) => openNewBooking(prefill)}
        onOpenAvailability={(instructor, date, bulk) =>
          setAvailTarget({ instructor, date, bulk })
        }
      />

      <ClientLessonDrawer
        lesson={drawerLesson}
        onClose={() => setDrawerLesson(null)}
      />

      <NoticesModal
        isOpen={noticesOpen}
        onClose={() => setNoticesOpen(false)}
      />
    </div>
  );
};
