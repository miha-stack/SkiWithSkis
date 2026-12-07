import React, { useMemo } from 'react';
import {
  ArrowRightLeft,
  CalendarClock,
  ChevronRight,
  Clock,
  Edit3,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  User,
  X,
} from 'lucide-react';
import {
  Instructor,
  Lesson,
  SKILL_LEVELS,
} from '../types/skiSchool';
import { useSkiSchool } from '../context/SkiSchoolContext';
import {
  formatDateISO,
  formatReadableDate,
  getDateStrip,
  getLessonDurationHours,
  getMergedOpenWindows,
  minutesToTime,
  timeToMinutes,
} from '../utils/scheduling';

export type DrillDownTarget =
  | { type: 'client'; id: string }
  | { type: 'instructor'; id: string }
  | { type: 'location'; id: string };

interface ManagerDrillDownDrawerProps {
  target: DrillDownTarget | null;
  onNavigate: (next: DrillDownTarget) => void;
  onClose: () => void;
  onSelectLesson?: (lesson: Lesson) => void;
  onTransferLesson?: (lesson: Lesson) => void;
  onBookNew?: (prefill: {
    instructorId?: string;
    clientId?: string;
    locationId?: string;
    date?: string;
  }) => void;
  onOpenAvailability?: (instructor: Instructor, date: string, bulk?: boolean) => void;
  onEditEntity?: (target: DrillDownTarget) => void;
}

export const ManagerDrillDownDrawer: React.FC<ManagerDrillDownDrawerProps> = ({
  target,
  onNavigate,
  onClose,
  onSelectLesson,
  onTransferLesson,
  onBookNew,
  onOpenAvailability,
  onEditEntity,
}) => {
  const { state } = useSkiSchool();
  const todayIso = useMemo(() => formatDateISO(new Date()), []);
  const next7Days = useMemo(() => getDateStrip(todayIso, 7), [todayIso]);

  const client = useMemo(
    () => (target?.type === 'client' ? state.clients.find((c) => c.ClientID === target.id) || null : null),
    [state.clients, target]
  );
  const instructor = useMemo(
    () =>
      target?.type === 'instructor'
        ? state.instructors.find((i) => i.InstructorID === target.id) || null
        : null,
    [state.instructors, target]
  );
  const location = useMemo(
    () =>
      target?.type === 'location'
        ? state.locations.find((l) => l.LocationID === target.id) || null
        : null,
    [state.locations, target]
  );

  const entityLessons = useMemo(() => {
    if (!target) return [];
    return state.lessons
      .filter((l) => {
        if (l.Status === 'Cancelled') return false;
        if (target.type === 'client') return l.ClientID === target.id;
        if (target.type === 'instructor') return l.InstructorID === target.id;
        return l.LocationID === target.id;
      })
      .sort((a, b) => a.Date.localeCompare(b.Date) || timeToMinutes(a.StartTime) - timeToMinutes(b.StartTime));
  }, [state.lessons, target]);

  if (!target || (!client && !instructor && !location)) return null;

  const totalHours = entityLessons.reduce(
    (sum, l) => sum + getLessonDurationHours(l.StartTime, l.EndTime),
    0
  );
  const upcomingLessons = entityLessons.filter((l) => l.Date >= todayIso);
  const pastLessons = entityLessons.filter((l) => l.Date < todayIso);
  const unassignedCount = entityLessons.filter((l) => l.InstructorID === 'UNASSIGNED').length;

  const cleanPhone = (p?: string) => (p || '').replace(/[^\d+]/g, '');
  const cleanWa = (p?: string) => (p || '').replace(/\D/g, '');

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/55 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Entity drill-down details"
    >
      <div
        className="w-full sm:max-w-xl h-full bg-white shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-950 text-white flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
              {target.type === 'client'
                ? 'Client Drill-Down'
                : target.type === 'instructor'
                ? 'Instructor Drill-Down'
                : 'Meeting Point Drill-Down'}
            </p>
            <div className="mt-1 flex items-center gap-2">
              {(instructor || location) && (
                <span
                  className="w-3.5 h-3.5 rounded-sm shrink-0 ring-1 ring-white/40"
                  style={{
                    backgroundColor: instructor?.ColorCode || location?.PinColor || '#0284C7',
                  }}
                />
              )}
              <h2 className="text-xl font-extrabold truncate">
                {client?.Name || instructor?.Name || location?.Name}
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-300 truncate">
              {client && `${SKILL_LEVELS[client.SkillLevel]?.shortLabel} · ${client.AgeGroup}`}
              {instructor &&
                `${instructor.Role} · ${instructor.Languages} · €${instructor.HourlyRateEUR ?? 55}/h`}
              {location && `${location.ResortArea} · ${location.GPS_Coordinates || 'Resort meeting point'}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drill-down"
            className="min-h-[40px] min-w-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 text-white flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* KPI Summary Strip */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-[11px] font-semibold text-slate-500">Total Hours</div>
              <div className="mt-0.5 text-lg font-extrabold font-mono tabular-nums text-slate-950">
                {totalHours.toFixed(1)}h
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-[11px] font-semibold text-slate-500">Upcoming</div>
              <div className="mt-0.5 text-lg font-extrabold font-mono tabular-nums text-sky-800">
                {upcomingLessons.length}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-[11px] font-semibold text-slate-500">
                {unassignedCount > 0 ? 'Unassigned' : 'Past / Done'}
              </div>
              <div
                className={`mt-0.5 text-lg font-extrabold font-mono tabular-nums ${
                  unassignedCount > 0 ? 'text-amber-700' : 'text-emerald-700'
                }`}
              >
                {unassignedCount > 0 ? unassignedCount : pastLessons.length}
              </div>
            </div>
          </div>

          {/* Action Bar */}
          <div className="flex flex-wrap items-center gap-2">
            {onBookNew && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onBookNew({
                    instructorId: instructor?.InstructorID,
                    clientId: client?.ClientID,
                    locationId: location?.LocationID,
                    date: todayIso,
                  });
                }}
                className="min-h-[40px] px-3.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Book Hours</span>
              </button>
            )}

            {instructor && onOpenAvailability && (
              <button
                type="button"
                onClick={() => onOpenAvailability(instructor, todayIso, true)}
                className="min-h-[40px] px-3.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <CalendarClock className="w-3.5 h-3.5" />
                <span>Set Open Hours (Advance)</span>
              </button>
            )}

            {onEditEntity && (
              <button
                type="button"
                onClick={() => onEditEntity(target)}
                className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit Profile</span>
              </button>
            )}

            {(client?.Phone || instructor?.Phone) && (
              <>
                <a
                  href={`tel:${cleanPhone(client?.Phone || instructor?.Phone)}`}
                  className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Phone className="w-3.5 h-3.5 text-sky-700" />
                  <span>Call</span>
                </a>
                <a
                  href={`https://wa.me/${cleanWa(client?.WhatsApp || client?.Phone || instructor?.Phone)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[40px] px-3 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </a>
              </>
            )}
          </div>

          {/* Profile Details Box */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-2 text-xs text-slate-700">
            {client && (
              <>
                {client.Phone && (
                  <div className="font-mono tabular-nums">
                    <strong className="text-slate-900 font-sans">Phone:</strong> {client.Phone}
                    {client.Email ? ` · ${client.Email}` : ''}
                  </div>
                )}
                {client.EquipmentNotes && (
                  <div>
                    <strong className="text-slate-900">Gear / Lift Notes:</strong> {client.EquipmentNotes}
                  </div>
                )}
                {client.GeneralNotes && (
                  <div>
                    <strong className="text-slate-900">Progression &amp; General Notes:</strong>{' '}
                    {client.GeneralNotes}
                  </div>
                )}
              </>
            )}
            {instructor && (
              <>
                <div>
                  <strong className="text-slate-900">Certifications:</strong>{' '}
                  {instructor.Certifications || '—'}
                </div>
                <div className="font-mono tabular-nums flex items-center gap-2">
                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                  <span>{instructor.Email || '—'}</span>
                </div>
              </>
            )}
            {location && (
              <>
                <div>
                  <strong className="text-slate-900">Standing Point:</strong> {location.Description}
                </div>
                {location.GPS_Coordinates && (
                  <div className="font-mono tabular-nums text-slate-500">
                    GPS: {location.GPS_Coordinates}
                  </div>
                )}
              </>
            )}
          </section>

          {/* Instructor Next 7-Day Working Hours Snapshot (Clickable to Edit!) */}
          {instructor && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  Next 7 Days Open Working Hours
                </h3>
                {onOpenAvailability && (
                  <button
                    type="button"
                    onClick={() => onOpenAvailability(instructor, todayIso, true)}
                    className="text-xs font-bold text-sky-700 hover:underline"
                  >
                    Bulk Open Range →
                  </button>
                )}
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {next7Days.map((d) => {
                  const wins = getMergedOpenWindows(state.availability, instructor.InstructorID, d.iso);
                  return (
                    <button
                      key={d.iso}
                      type="button"
                      onClick={() => onOpenAvailability?.(instructor, d.iso, false)}
                      className={`p-2 rounded-xl border text-center transition ${
                        wins.length > 0
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-950 hover:border-sky-500'
                          : 'bg-slate-50 border-slate-200 text-slate-400 hover:border-slate-400'
                      }`}
                    >
                      <div className="text-[10px] font-bold">{d.dayShort}</div>
                      <div className="text-xs font-mono font-extrabold">{d.dayNum}</div>
                      <div className="mt-1 text-[9px] font-mono leading-tight">
                        {wins.length > 0 ? `${minutesToTime(wins[0].start).slice(0, 2)}–${minutesToTime(wins[wins.length - 1].end).slice(0, 2)}` : 'Off'}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Chronological Drill-Down Lessons List */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              All Linked Bookings ({entityLessons.length})
            </h3>
            {entityLessons.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
                No active bookings linked yet.
              </div>
            ) : (
              <div className="space-y-2">
                {entityLessons.map((lesson) => {
                  const lClient = state.clients.find((c) => c.ClientID === lesson.ClientID);
                  const lInst = state.instructors.find((i) => i.InstructorID === lesson.InstructorID);
                  const lLoc = state.locations.find((loc) => loc.LocationID === lesson.LocationID);
                  const dur = getLessonDurationHours(lesson.StartTime, lesson.EndTime);

                  return (
                    <div
                      key={lesson.LessonID}
                      className="rounded-xl border border-slate-200 bg-white p-3.5 hover:border-slate-300 transition space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-extrabold text-slate-950 font-mono tabular-nums">
                            {formatReadableDate(lesson.Date)} · {lesson.StartTime}–{lesson.EndTime} ({dur.toFixed(1)}h)
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                            {/* Cross-drill clickable Client */}
                            {target.type !== 'client' && lClient && (
                              <button
                                type="button"
                                onClick={() => onNavigate({ type: 'client', id: lClient.ClientID })}
                                className="inline-flex items-center gap-1 font-bold text-slate-900 hover:text-sky-700"
                              >
                                <User className="w-3 h-3 text-slate-400" />
                                <span className="underline decoration-slate-300">{lClient.Name}</span>
                              </button>
                            )}

                            {/* Cross-drill clickable Instructor */}
                            {target.type !== 'instructor' && (
                              lesson.InstructorID === 'UNASSIGNED' ? (
                                <span className="font-bold text-amber-800">Unassigned Pool</span>
                              ) : lInst ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onNavigate({ type: 'instructor', id: lInst.InstructorID })
                                  }
                                  className="inline-flex items-center gap-1 font-bold text-slate-800 hover:text-sky-700"
                                >
                                  <span
                                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                                    style={{ backgroundColor: lInst.ColorCode }}
                                  />
                                  <span className="underline decoration-slate-300">{lInst.Name}</span>
                                </button>
                              ) : null
                            )}

                            {/* Cross-drill clickable Location */}
                            {target.type !== 'location' && lLoc && (
                              <button
                                type="button"
                                onClick={() => onNavigate({ type: 'location', id: lLoc.LocationID })}
                                className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-sky-700"
                              >
                                <MapPin className="w-3 h-3" style={{ color: lLoc.PinColor }} />
                                <span className="underline decoration-slate-300">{lLoc.Name}</span>
                              </button>
                            )}
                          </div>
                        </div>

                        <span className="text-[11px] font-bold text-slate-500 shrink-0">
                          {lesson.Status}
                        </span>
                      </div>

                      {lesson.Notes && (
                        <p className="text-[11px] text-slate-600 leading-relaxed">{lesson.Notes}</p>
                      )}

                      <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-slate-100">
                        {onTransferLesson && (
                          <button
                            type="button"
                            onClick={() => onTransferLesson(lesson)}
                            className="min-h-[32px] px-2.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-900 text-[11px] font-bold inline-flex items-center gap-1"
                          >
                            <ArrowRightLeft className="w-3 h-3" />
                            <span>{lesson.InstructorID === 'UNASSIGNED' ? 'Assign' : 'Transfer'}</span>
                          </button>
                        )}
                        {onSelectLesson && (
                          <button
                            type="button"
                            onClick={() => onSelectLesson(lesson)}
                            className="min-h-[32px] px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[11px] font-bold inline-flex items-center gap-1"
                          >
                            <Clock className="w-3 h-3" />
                            <span>Manage</span>
                            <ChevronRight className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
