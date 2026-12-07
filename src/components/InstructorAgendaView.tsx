import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  MessageCircle,
  Phone,
  Sun,
  X,
} from 'lucide-react';
import { Lesson, SKILL_LEVELS } from '../types/skiSchool';
import { useSkiSchool } from '../context/SkiSchoolContext';
import {
  addDays,
  cleanPhoneForWhatsApp,
  formatDateISO,
  formatReadableDate,
  getContrastTextColor,
  getDateStrip,
  getInstructorFreeGaps,
  getLessonDurationHours,
  getLocationTransition,
  isModifiedWithinHours,
  timeToMinutes,
} from '../utils/scheduling';
import { ClientLessonDrawer } from './ClientLessonDrawer';
import { InstructorHourlyCalendar } from './InstructorHourlyCalendar';
import { PWAInstallButton } from './PWAInstallButton';

type InstructorViewMode = 'calendar' | 'cards' | 'week';

export const InstructorAgendaView: React.FC = () => {
  const { state, session, settings, updateSettings, markNoticeSeen } = useSkiSchool();
  const todayIso = useMemo(() => formatDateISO(new Date()), []);
  const [viewMode, setViewMode] = useState<InstructorViewMode>('calendar');
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
  const [mobileHandoverOpen, setMobileHandoverOpen] = useState(false);

  const isManagerPreview = session?.role === 'manager';

  const teachingInstructors = useMemo(
    () => state.instructors.filter((i) => i.Role !== 'Manager'),
    [state.instructors]
  );

  const activeInstructor = useMemo(() => {
    if (session?.role === 'instructor') {
      return (
        state.instructors.find((i) => i.InstructorID === session.userId) ||
        teachingInstructors[0]
      );
    }
    return (
      teachingInstructors.find((i) => i.InstructorID === settings.activeInstructorId) ||
      teachingInstructors[0]
    );
  }, [session, settings.activeInstructorId, state.instructors, teachingInstructors]);

  const activeInstId = activeInstructor?.InstructorID || '';

  const stripAnchor = useMemo(() => {
    const endOfTodayWeek = addDays(todayIso, 6);
    if (selectedDate >= todayIso && selectedDate <= endOfTodayWeek) {
      return todayIso;
    }
    return selectedDate;
  }, [selectedDate, todayIso]);

  const dateStrip = useMemo(() => getDateStrip(stripAnchor, 7), [stripAnchor]);

  // IMPORTANT OPERATIONAL RULE:
  // Do NOT filter lessons by location in the Instructor View.
  const dayLessons = useMemo(() => {
    if (!activeInstId) return [];
    return state.lessons
      .filter(
        (l) =>
          l.InstructorID === activeInstId &&
          l.Date === selectedDate &&
          l.Status !== 'Cancelled'
      )
      .sort((a, b) => timeToMinutes(a.StartTime) - timeToMinutes(b.StartTime));
  }, [activeInstId, selectedDate, state.lessons]);

  // Unread Manager Notices for this instructor
  const unreadNotices = useMemo(() => {
    if (!activeInstId) return [];
    return (state.notices || [])
      .filter(
        (n) =>
          (n.TargetInstructorID === 'ALL' || n.TargetInstructorID === activeInstId) &&
          !n.SeenBy?.[activeInstId]
      )
      .sort((a, b) => b.CreatedAt.localeCompare(a.CreatedAt));
  }, [activeInstId, state.notices]);

  const weekSummary = useMemo(() => {
    if (!activeInstId) {
      return {
        totalHours: 0,
        totalLessons: 0,
        uniqueClients: 0,
        byDay: [] as Array<{
          day: (typeof dateStrip)[number];
          lessons: Lesson[];
          freeGaps: ReturnType<typeof getInstructorFreeGaps>;
        }>,
      };
    }
    const clientIds = new Set<string>();
    let totalHours = 0;
    let totalLessons = 0;

    const byDay = dateStrip.map((day) => {
      const lessons = state.lessons
        .filter(
          (l) =>
            l.InstructorID === activeInstId &&
            l.Date === day.iso &&
            l.Status !== 'Cancelled'
        )
        .sort((a, b) => timeToMinutes(a.StartTime) - timeToMinutes(b.StartTime));

      lessons.forEach((l) => {
        totalHours += getLessonDurationHours(l.StartTime, l.EndTime);
        totalLessons += 1;
        clientIds.add(l.ClientID);
      });

      const freeGaps = getInstructorFreeGaps(
        activeInstId,
        day.iso,
        state.availability,
        state.lessons,
        30
      );

      return { day, lessons, freeGaps };
    });

    return { totalHours, totalLessons, uniqueClients: clientIds.size, byDay };
  }, [activeInstId, dateStrip, state.availability, state.lessons]);

  const totalHoursToday = useMemo(
    () =>
      dayLessons.reduce(
        (sum, lesson) => sum + getLessonDurationHours(lesson.StartTime, lesson.EndTime),
        0
      ),
    [dayLessons]
  );

  const firstLesson = dayLessons[0] || null;
  const firstLocation = firstLesson
    ? state.locations.find((l) => l.LocationID === firstLesson.LocationID)
    : null;

  const recentManagerChanges = useMemo(() => {
    if (!activeInstId) return [];
    return state.lessons
      .filter(
        (l) =>
          l.InstructorID === activeInstId &&
          isModifiedWithinHours(l.ModifiedByManagerAt, 12)
      )
      .sort((a, b) => (b.ModifiedByManagerAt || '').localeCompare(a.ModifiedByManagerAt || ''));
  }, [activeInstId, state.lessons]);

  const selectedLesson = useMemo<Lesson | null>(
    () => state.lessons.find((l) => l.LessonID === selectedLessonId) || null,
    [selectedLessonId, state.lessons]
  );

  const uniqueLocationCount = useMemo(
    () => new Set(dayLessons.map((l) => l.LocationID)).size,
    [dayLessons]
  );

  const isViewingToday = selectedDate === todayIso;
  const shortDateLabel = useMemo(() => {
    const [y, m, d] = selectedDate.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  }, [selectedDate]);

  const jumpToToday = () => {
    setSelectedDate(todayIso);
    if (viewMode === 'week') setViewMode('calendar');
  };

  return (
    <div className="max-w-6xl mx-auto px-2.5 sm:px-6 lg:px-8 py-2 sm:py-4 space-y-2 sm:space-y-3.5">
      {/* RAZOR-COMPACT SINGLE-ROW SNOW TOOLBAR (Minimizes vertical space above calendar) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Left: Prev / Today / Next + Compact Date & Day Hours */}
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="inline-flex items-center rounded-lg border border-slate-300 bg-white overflow-hidden shrink-0">
            <button
              type="button"
              onClick={() => setSelectedDate((d) => addDays(d, -1))}
              aria-label="Previous day"
              className="h-9 w-8 flex items-center justify-center text-slate-700 hover:bg-slate-100"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={jumpToToday}
              className={`h-9 px-2.5 text-xs font-extrabold border-x border-slate-200 transition whitespace-nowrap ${
                isViewingToday
                  ? 'bg-sky-700 text-white'
                  : 'bg-white text-slate-900 hover:bg-slate-100'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate((d) => addDays(d, 1))}
              aria-label="Next day"
              className="h-9 w-8 flex items-center justify-center text-slate-700 hover:bg-slate-100"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="min-w-0 leading-tight pl-0.5">
            <div className="text-sm sm:text-base font-extrabold text-slate-950 truncate">
              {viewMode === 'week' ? `Week · ${weekSummary.totalHours.toFixed(1)}h` : shortDateLabel}
            </div>
            <div className="text-[11px] font-mono tabular-nums text-slate-500 truncate">
              {totalHoursToday.toFixed(1)}h · {dayLessons.length} {dayLessons.length === 1 ? 'slot' : 'slots'}
            </div>
          </div>
        </div>

        {/* Right: Compact View Toggle + Mobile Handover Trigger */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setMobileHandoverOpen(true)}
            className="lg:hidden h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-800 inline-flex items-center gap-1"
            title="Morning Handover Summary"
          >
            <Sun className="w-3.5 h-3.5 text-amber-600" />
            <span className="hidden xs:inline">Brief</span>
            {recentManagerChanges.length > 0 && (
              <span className="font-mono text-[10px] text-amber-700 font-extrabold">
                ({recentManagerChanges.length})
              </span>
            )}
          </button>

          <div className="inline-flex p-0.5 bg-slate-200/80 rounded-lg">
            {(
              [
                { id: 'calendar', label: 'Hours' },
                { id: 'cards', label: 'Cards' },
                { id: 'week', label: 'Week' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewMode(tab.id)}
                className={`h-8 px-2.5 sm:px-3 rounded-md text-xs font-bold transition whitespace-nowrap ${
                  viewMode === tab.id
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {isManagerPreview && (
            <select
              aria-label="Preview instructor schedule"
              value={activeInstId}
              onChange={(e) => updateSettings({ activeInstructorId: e.target.value })}
              className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs font-bold text-slate-900"
            >
              {teachingInstructors.map((inst) => (
                <option key={inst.InstructorID} value={inst.InstructorID}>
                  {inst.Name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* ULTRA-SLIM 7-DAY MICRO STRIP (36px tall — keeps calendar immediately visible!) */}
      {viewMode !== 'week' && (
        <div
          className="grid grid-cols-7 gap-1"
          role="tablist"
          aria-label="Select schedule day"
        >
          {dateStrip.map((day) => {
            const isSelected = day.iso === selectedDate;
            const countForDay = activeInstId
              ? state.lessons.filter(
                  (l) =>
                    l.InstructorID === activeInstId &&
                    l.Date === day.iso &&
                    l.Status !== 'Cancelled'
                ).length
              : 0;
            return (
              <button
                key={day.iso}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setSelectedDate(day.iso)}
                className={`h-9 rounded-lg border text-center transition flex items-center justify-center gap-1 text-[11px] font-bold ${
                  isSelected
                    ? 'bg-slate-950 text-white border-slate-950'
                    : day.isToday
                    ? 'bg-sky-50 text-sky-950 border-sky-300'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                }`}
              >
                <span className="opacity-75 hidden sm:inline">
                  {day.isToday ? 'Today' : day.dayShort}
                </span>
                <span className="opacity-75 sm:hidden">{day.dayShort.slice(0, 2)}</span>
                <span className="font-mono tabular-nums">{day.dayNum}</span>
                {countForDay > 0 && (
                  <span
                    className={`hidden md:inline text-[10px] font-mono ${
                      isSelected ? 'text-sky-300' : 'text-slate-400'
                    }`}
                  >
                    ({countForDay})
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* SLIM UNREAD MANAGER NOTICE BAR (Only renders when an unread notice exists!) */}
      {unreadNotices.length > 0 && session?.role === 'instructor' && (
        <div className="space-y-1.5">
          {unreadNotices.map((notice) => (
            <div
              key={notice.NoticeID}
              className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2.5 text-xs ${
                notice.Priority === 'Urgent'
                  ? 'bg-amber-50 border-amber-300 text-amber-950'
                  : 'bg-sky-50 border-sky-200 text-sky-950'
              }`}
            >
              <div className="flex items-start gap-2 min-w-0">
                <Bell
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    notice.Priority === 'Urgent' ? 'text-amber-600' : 'text-sky-700'
                  }`}
                />
                <div className="min-w-0">
                  <span className="font-extrabold">{notice.Title}: </span>
                  <span className="text-slate-800">{notice.Message}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => markNoticeSeen(notice.NoticeID, activeInstId)}
                className="h-9 px-3 rounded-lg bg-slate-950 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Seen</span>
              </button>
            </div>
          ))}
        </div>
      )}

      {/* ================= HOURLY CALENDAR & DAY CARDS LAYOUT ================= */}
      {viewMode !== 'week' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Main Calendar / Cards Area */}
          <section className="lg:col-span-8 space-y-2.5" aria-label="Instructor daily schedule">
            {viewMode === 'calendar' && activeInstId && (
              <InstructorHourlyCalendar
                instructorId={activeInstId}
                selectedDate={selectedDate}
                dayLessons={dayLessons}
                onSelectLesson={(id) => setSelectedLessonId(id)}
              />
            )}

            {viewMode === 'cards' && (
              <div className="space-y-2.5">
                {dayLessons.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
                    <p className="text-sm font-bold text-slate-900">
                      No lessons scheduled for {activeInstructor?.Name}
                    </p>
                  </div>
                ) : (
                  dayLessons.map((lesson, idx) => {
                    const client = state.clients.find((c) => c.ClientID === lesson.ClientID);
                    const location = state.locations.find((l) => l.LocationID === lesson.LocationID);
                    const prevLesson = idx > 0 ? dayLessons[idx - 1] : null;
                    const transition = prevLesson
                      ? getLocationTransition(prevLesson, lesson, state.locations)
                      : null;

                    const locColor = location?.PinColor || '#0284C7';
                    const locTextColor = getContrastTextColor(locColor);
                    const skillMeta = client ? SKILL_LEVELS[client.SkillLevel] : null;
                    const whatsappDigits = cleanPhoneForWhatsApp(client?.WhatsApp || client?.Phone || '');
                    const recentlyChanged = isModifiedWithinHours(lesson.ModifiedByManagerAt, 12);

                    return (
                      <React.Fragment key={lesson.LessonID}>
                        {transition && (
                          <div
                            className={`rounded-xl px-3.5 py-2 border flex flex-wrap items-center justify-between gap-2 text-xs font-semibold ${
                              transition.isTight
                                ? 'bg-amber-50 border-amber-300 text-amber-950'
                                : 'bg-slate-100 border-slate-200 text-slate-700'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              {transition.isTight ? (
                                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                              ) : (
                                <Clock className="w-4 h-4 text-slate-500 shrink-0" />
                              )}
                              <span className="truncate">{transition.fromLocation.Name}</span>
                              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{transition.toLocation.Name}</span>
                            </div>
                            <span className="font-mono tabular-nums whitespace-nowrap">
                              {transition.gapMinutes === 0
                                ? '0 min buffer'
                                : `${transition.gapMinutes} min buffer`}
                            </span>
                          </div>
                        )}

                        <article className="rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xs hover:border-slate-300 transition">
                          <div
                            style={{ backgroundColor: locColor, color: locTextColor }}
                            className="px-3.5 py-2 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <MapPin className="w-3.5 h-3.5 shrink-0" />
                              <span className="font-bold text-xs sm:text-sm truncate">
                                {location?.Name || 'Meeting Point'}
                              </span>
                            </div>
                            <span className="font-mono tabular-nums text-xs sm:text-sm font-bold whitespace-nowrap shrink-0">
                              {lesson.StartTime} – {lesson.EndTime}
                            </span>
                          </div>

                          <div className="p-3.5">
                            <button
                              type="button"
                              onClick={() => setSelectedLessonId(lesson.LessonID)}
                              className="w-full text-left group focus:outline-none"
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <h2 className="text-base sm:text-lg font-extrabold text-slate-950 group-hover:text-sky-800 transition truncate">
                                    {client?.Name || 'Unknown Client'}
                                  </h2>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-600">
                                    <span className="font-semibold text-slate-800">
                                      {skillMeta?.shortLabel || 'Level 1'}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>{client?.AgeGroup}</span>
                                    <span aria-hidden="true">·</span>
                                    <span>{lesson.LessonType}</span>
                                  </div>
                                </div>
                                <ChevronRight className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                              </div>

                              {recentlyChanged && lesson.LastChangeSummary && (
                                <p className="mt-1.5 text-xs font-semibold text-amber-800">
                                  Dispatch update: {lesson.LastChangeSummary}
                                </p>
                              )}
                            </button>

                            {client && (
                              <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center gap-2">
                                <a
                                  href={`tel:${client.Phone.replace(/\s+/g, '')}`}
                                  className="min-h-[40px] px-3 inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-bold"
                                >
                                  <Phone className="w-3.5 h-3.5" />
                                  <span>Call</span>
                                </a>
                                <a
                                  href={`https://wa.me/${whatsappDigits}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="min-h-[40px] px-3 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                  <span>WhatsApp</span>
                                </a>
                                <button
                                  type="button"
                                  onClick={() => setSelectedLessonId(lesson.LessonID)}
                                  className="ml-auto min-h-[40px] px-3.5 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
                                >
                                  Details
                                </button>
                              </div>
                            )}
                          </div>
                        </article>
                      </React.Fragment>
                    );
                  })
                )}
              </div>
            )}
          </section>

          {/* Desktop Right Column: Morning Handover Summary */}
          <aside className="hidden lg:block lg:col-span-4 space-y-4">
            <section className="rounded-2xl bg-slate-950 text-white p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sky-300 text-xs font-semibold">
                  <Sun className="w-4 h-4 shrink-0" />
                  <span>Morning Handover</span>
                </div>
                <span className="text-xs text-slate-400 font-mono tabular-nums">
                  {activeInstructor?.Name.split(' ')[0]}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-4 pb-4 border-b border-slate-800">
                <div>
                  <div className="text-xs text-slate-400">Teaching Hours</div>
                  <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-white">
                    {totalHoursToday.toFixed(1)}h
                  </div>
                  <div className="text-xs text-slate-400 tabular-nums">
                    {dayLessons.length} {dayLessons.length === 1 ? 'lesson' : 'lessons'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Meeting Points</div>
                  <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-white">
                    {uniqueLocationCount}
                  </div>
                  <div className="text-xs text-slate-400">
                    {uniqueLocationCount > 1
                      ? 'Multi-location'
                      : uniqueLocationCount === 1
                      ? 'Single point'
                      : 'Open day'}
                  </div>
                </div>
              </div>

              <div className="mt-4">
                <div className="text-xs text-slate-400">First Meeting Point</div>
                {firstLesson && firstLocation ? (
                  <div className="mt-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-3.5 h-3.5 rounded-sm shrink-0"
                        style={{ backgroundColor: firstLocation.PinColor }}
                      />
                      <span className="font-bold text-base text-white leading-snug">
                        {firstLocation.Name}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-slate-300 font-mono tabular-nums">
                      {firstLesson.StartTime} · {firstLocation.ResortArea}
                    </div>
                    <p className="mt-2 text-xs text-slate-300 leading-relaxed">
                      {firstLocation.Description}
                    </p>
                  </div>
                ) : (
                  <p className="mt-1.5 text-sm text-slate-300">No lessons booked on this date.</p>
                )}
              </div>

              <div className="mt-5 pt-4 border-t border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-amber-300">
                    Dispatch Changes (12h)
                  </span>
                  <span className="text-xs font-mono tabular-nums text-slate-400">
                    {recentManagerChanges.length}
                  </span>
                </div>
                {recentManagerChanges.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-400">No changes in the last 12 hours.</p>
                ) : (
                  <ul className="mt-2.5 space-y-2">
                    {recentManagerChanges.map((item) => {
                      const c = state.clients.find((cl) => cl.ClientID === item.ClientID);
                      return (
                        <li
                          key={item.LessonID}
                          className="rounded-xl bg-slate-900 border border-slate-800 p-3"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedDate(item.Date);
                              setSelectedLessonId(item.LessonID);
                            }}
                            className="w-full text-left"
                          >
                            <div className="text-xs font-semibold text-white">
                              {c?.Name || 'Lesson'} ·{' '}
                              <span className="font-mono tabular-nums text-sky-300">
                                {item.StartTime}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                              {item.LastChangeSummary || 'Updated by dispatch manager.'}
                            </p>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </section>
          </aside>
        </div>
      )}

      {/* ================= WEEK ROSTER VIEW ================= */}
      {viewMode === 'week' && (
        <section className="space-y-3" aria-label="Weekly client roster">
          <div className="grid grid-cols-3 gap-2.5 rounded-xl bg-slate-950 text-white p-3.5 sm:p-4">
            <div>
              <div className="text-[11px] text-slate-400">7-Day Hours</div>
              <div className="text-xl font-extrabold font-mono tabular-nums">
                {weekSummary.totalHours.toFixed(1)}h
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Lessons</div>
              <div className="text-xl font-extrabold font-mono tabular-nums">
                {weekSummary.totalLessons}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Clients</div>
              <div className="text-xl font-extrabold font-mono tabular-nums">
                {weekSummary.uniqueClients}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            {weekSummary.byDay.map(({ day, lessons, freeGaps }) => {
              const dayHours = lessons.reduce(
                (sum, l) => sum + getLessonDurationHours(l.StartTime, l.EndTime),
                0
              );
              return (
                <div
                  key={day.iso}
                  className="rounded-xl border border-slate-200 bg-white overflow-hidden"
                >
                  <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDate(day.iso);
                        setViewMode('calendar');
                      }}
                      className="inline-flex items-center gap-1.5 text-left group"
                    >
                      <Calendar className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                      <span className="text-xs sm:text-sm font-extrabold text-slate-950 group-hover:text-sky-800">
                        {day.isToday
                          ? `Today · ${formatReadableDate(day.iso)}`
                          : formatReadableDate(day.iso)}
                      </span>
                    </button>
                    <div className="flex items-center gap-2.5 text-xs font-mono tabular-nums text-slate-600">
                      <span>
                        {lessons.length} · {dayHours.toFixed(1)}h
                      </span>
                      {freeGaps.length > 0 && (
                        <span className="text-emerald-700 font-semibold hidden sm:inline">
                          Free: {freeGaps.map((g) => `${g.startTime}–${g.endTime}`).join(', ')}
                        </span>
                      )}
                    </div>
                  </div>

                  {lessons.length === 0 ? (
                    <div className="px-3.5 py-2.5 text-xs text-slate-500">No clients booked.</div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {lessons.map((lesson) => {
                        const client = state.clients.find((c) => c.ClientID === lesson.ClientID);
                        const loc = state.locations.find((l) => l.LocationID === lesson.LocationID);
                        const skillMeta = client ? SKILL_LEVELS[client.SkillLevel] : null;
                        const locColor = loc?.PinColor || '#0284C7';
                        const locFg = getContrastTextColor(locColor);

                        return (
                          <button
                            key={lesson.LessonID}
                            type="button"
                            onClick={() => setSelectedLessonId(lesson.LessonID)}
                            className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 transition flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                          >
                            <div className="flex items-start sm:items-center gap-3 min-w-0">
                              <div className="font-mono tabular-nums text-xs font-extrabold text-slate-950 whitespace-nowrap shrink-0 w-24">
                                {lesson.StartTime}–{lesson.EndTime}
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm font-extrabold text-slate-950 truncate">
                                  {client?.Name || 'Client'}
                                </div>
                                <div className="text-xs text-slate-600">
                                  {skillMeta?.shortLabel} · {client?.AgeGroup}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                              <span
                                style={{ backgroundColor: locColor, color: locFg }}
                                className="px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1 max-w-[220px] truncate"
                              >
                                <MapPin className="w-3 h-3 shrink-0" />
                                <span className="truncate">{loc?.Name}</span>
                              </span>
                              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Mobile On-Demand Morning Handover Sheet (Keeps 0px overhead above calendar!) */}
      {mobileHandoverOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex items-end bg-slate-950/60 backdrop-blur-xs"
          onClick={() => setMobileHandoverOpen(false)}
        >
          <div
            className="w-full rounded-t-3xl bg-slate-950 text-white p-5 pb-safe max-h-[82vh] overflow-y-auto space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sky-300 text-sm font-bold">
                <Sun className="w-4 h-4" />
                <span>Morning Handover · {shortDateLabel}</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileHandoverOpen(false)}
                aria-label="Close handover brief"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-slate-800 text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {firstLesson && firstLocation ? (
              <div className="rounded-xl bg-slate-900 border border-slate-800 p-3.5">
                <div className="text-xs text-slate-400">First Meeting Point</div>
                <div className="mt-1 flex items-center gap-2">
                  <span
                    className="w-3 h-3 rounded-sm shrink-0"
                    style={{ backgroundColor: firstLocation.PinColor }}
                  />
                  <span className="font-bold text-sm">{firstLocation.Name}</span>
                  <span className="font-mono text-xs text-sky-300 ml-auto">
                    {firstLesson.StartTime}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
                  {firstLocation.Description}
                </p>
              </div>
            ) : (
              <p className="text-xs text-slate-400">No lessons booked on this date.</p>
            )}

            <div className="space-y-2">
              <div className="text-xs font-bold text-amber-300">
                Dispatch Changes (Last 12h): {recentManagerChanges.length}
              </div>
              {recentManagerChanges.length === 0 ? (
                <p className="text-xs text-slate-400">No recent changes from dispatch.</p>
              ) : (
                recentManagerChanges.map((item) => {
                  const c = state.clients.find((cl) => cl.ClientID === item.ClientID);
                  return (
                    <button
                      key={item.LessonID}
                      type="button"
                      onClick={() => {
                        setMobileHandoverOpen(false);
                        setSelectedDate(item.Date);
                        setSelectedLessonId(item.LessonID);
                      }}
                      className="w-full text-left rounded-xl bg-slate-900 border border-slate-800 p-3"
                    >
                      <div className="text-xs font-bold text-white">
                        {c?.Name} · <span className="font-mono text-sky-300">{item.StartTime}</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-300">
                        {item.LastChangeSummary || 'Updated by dispatch.'}
                      </p>
                    </button>
                  );
                })
              )}
            </div>

            <div className="pt-3 border-t border-slate-800">
              <PWAInstallButton fullWidth />
            </div>
          </div>
        </div>
      )}

      {/* Actionable Client Slide-Over / Bottom Sheet */}
      <ClientLessonDrawer lesson={selectedLesson} onClose={() => setSelectedLessonId(null)} />
    </div>
  );
};
