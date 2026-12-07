import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  MapPin,
  MessageCircle,
  MessageSquare,
  Phone,
  Save,
  X,
} from 'lucide-react';
import { Lesson, LessonStatus, SKILL_LEVELS, SkillLevelNumber } from '../types/skiSchool';
import { useSkiSchool } from '../context/SkiSchoolContext';
import {
  buildQuickMessageTemplates,
  cleanPhoneForWhatsApp,
  formatReadableDate,
  getContrastTextColor,
  getLessonDurationHours,
} from '../utils/scheduling';

interface ClientLessonDrawerProps {
  lesson: Lesson | null;
  onClose: () => void;
}

const STATUS_OPTIONS: LessonStatus[] = ['Scheduled', 'In Progress', 'Completed', 'No-Show'];

export const ClientLessonDrawer: React.FC<ClientLessonDrawerProps> = ({ lesson, onClose }) => {
  const { state, saveSessionNotes, upsertLesson, upsertClient, showToast } = useSkiSchool();
  const [notesDraft, setNotesDraft] = useState('');
  const [appendToProfile, setAppendToProfile] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (lesson) {
      setNotesDraft(lesson.Notes || '');
    }
  }, [lesson]);

  if (!lesson) return null;

  const client = state.clients.find((c) => c.ClientID === lesson.ClientID);
  const location = state.locations.find((l) => l.LocationID === lesson.LocationID);
  const instructor = state.instructors.find((i) => i.InstructorID === lesson.InstructorID);

  if (!client || !location) return null;

  const headerBg = location.PinColor || '#0284C7';
  const headerFg = getContrastTextColor(headerBg);
  const skillMeta = SKILL_LEVELS[client.SkillLevel] || SKILL_LEVELS[1];
  const durationHrs = getLessonDurationHours(lesson.StartTime, lesson.EndTime);
  const whatsappDigits = cleanPhoneForWhatsApp(client.WhatsApp || client.Phone);
  const mapsQuery = encodeURIComponent(location.GPS_Coordinates || `${location.Name} ${location.ResortArea}`);

  const templates = buildQuickMessageTemplates({
    clientName: client.Name,
    instructorName: instructor?.Name || 'Your instructor',
    locationName: location.Name,
    resortArea: location.ResortArea,
    standingHint: location.Description,
    startTime: lesson.StartTime,
  });

  const handleSaveNotes = () => {
    saveSessionNotes(lesson.LessonID, notesDraft, appendToProfile);
  };

  const handleStatusChange = (nextStatus: LessonStatus) => {
    upsertLesson({ ...lesson, Status: nextStatus });
    showToast(`Lesson marked as ${nextStatus}.`, 'success');
  };

  const handleCheckIn = () => {
    const nowIso = new Date().toISOString();
    upsertLesson({
      ...lesson,
      CheckedInAt: nowIso,
      Status: lesson.Status === 'Scheduled' ? 'In Progress' : lesson.Status,
    });
    showToast(`${client.Name} checked in at ${location.Name}.`, 'success');
  };

  const handleLevelUpClient = () => {
    if (client.SkillLevel >= 5) return;
    const nextLevel = (client.SkillLevel + 1) as SkillLevelNumber;
    upsertClient({ ...client, SkillLevel: nextLevel });
    showToast(`Promoted ${client.Name} to ${SKILL_LEVELS[nextLevel].shortLabel}!`, 'success');
  };

  const handleCopyTemplate = async (id: string, body: string) => {
    try {
      await navigator.clipboard.writeText(body);
      setCopiedId(id);
      showToast('Message copied to clipboard.', 'success');
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      showToast('Could not copy automatically.', 'warning');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end lg:items-stretch lg:justify-end bg-slate-950/60 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Lesson details for ${client.Name}`}
    >
      <div
        className="w-full lg:max-w-xl max-h-[92vh] lg:max-h-full bg-white rounded-t-3xl lg:rounded-none lg:rounded-l-2xl flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Color-Coded Meeting Point Top Banner */}
        <div
          style={{ backgroundColor: headerBg, color: headerFg }}
          className="px-5 pt-4 pb-5 shrink-0"
        >
          <div className="w-10 h-1.5 rounded-full bg-current/30 mx-auto mb-3 lg:hidden" />
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="text-xs font-medium opacity-90 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{location.ResortArea}</span>
              </div>
              <h2 className="mt-1 text-xl font-bold tracking-tight leading-snug">
                {location.Name}
              </h2>
              <p className="mt-1 text-sm font-mono tabular-nums opacity-95">
                {lesson.StartTime} – {lesson.EndTime} · {durationHrs}h · {formatReadableDate(lesson.Date)}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close lesson drawer"
              style={{ color: headerFg }}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-black/15 hover:bg-black/25 transition shrink-0"
            >
              <X className="w-6 h-6" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {/* Client Primary Block */}
          <section>
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="text-2xl font-extrabold text-slate-950 tracking-tight">
                {client.Name}
              </h3>
            </div>
            {/* Client Skill Level + 1-Tap Level Up */}
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600 font-medium">
                <span>{client.AgeGroup}</span>
                <span aria-hidden="true">·</span>
                <span className="text-slate-900 font-semibold">{skillMeta.shortLabel}</span>
                <span aria-hidden="true">·</span>
                <span>{lesson.LessonType}</span>
              </div>

              {client.SkillLevel < 5 && (
                <button
                  type="button"
                  onClick={handleLevelUpClient}
                  className="min-h-[34px] px-2.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-900 text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  <span>Level Up → L{client.SkillLevel + 1}</span>
                </button>
              )}
            </div>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
              {skillMeta.description}
            </p>

            {/* Glove-Friendly One-Tap Contact Row */}
            <div className="mt-4 grid grid-cols-3 gap-2.5">
              <a
                href={`tel:${client.Phone.replace(/\s+/g, '')}`}
                className="min-h-[50px] flex items-center justify-center gap-2 rounded-xl bg-slate-900 text-white font-semibold text-sm hover:bg-slate-800 active:scale-[0.98] transition"
              >
                <Phone className="w-4 h-4 shrink-0" />
                <span>Call</span>
              </a>
              <a
                href={`https://wa.me/${whatsappDigits}`}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[50px] flex items-center justify-center gap-2 rounded-xl bg-emerald-600 text-white font-semibold text-sm hover:bg-emerald-700 active:scale-[0.98] transition"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>WhatsApp</span>
              </a>
              <a
                href={`sms:${client.Phone.replace(/\s+/g, '')}`}
                className="min-h-[50px] flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white text-slate-900 font-semibold text-sm hover:bg-slate-50 active:scale-[0.98] transition"
              >
                <MessageSquare className="w-4 h-4 shrink-0" />
                <span>SMS</span>
              </a>
            </div>
          </section>

          {/* Attendance Check-In & Lesson Status */}
          <section className="pt-5 border-t border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h4 className="text-sm font-bold text-slate-900">Attendance &amp; Status</h4>
              {lesson.CheckedInAt ? (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 font-mono tabular-nums">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    Arrived{' '}
                    {new Date(lesson.CheckedInAt).toLocaleTimeString('en-GB', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleCheckIn}
                  className="min-h-[38px] px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Check-In Client</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-slate-100 rounded-xl">
              {STATUS_OPTIONS.map((st) => {
                const active = lesson.Status === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => handleStatusChange(st)}
                    className={`min-h-[42px] px-2 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                      active
                        ? 'bg-white text-slate-950 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {st}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Meeting Point Standing Guide */}
          <section className="pt-5 border-t border-slate-200">
            <div className="flex items-center justify-between gap-3">
              <h4 className="text-sm font-bold text-slate-900">Where to Stand</h4>
              {location.GPS_Coordinates && (
                <a
                  href={`https://maps.google.com/?q=${mapsQuery}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-900"
                >
                  <span className="font-mono tabular-nums">{location.GPS_Coordinates}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
            <p className="mt-2 text-sm text-slate-700 leading-relaxed bg-slate-50 rounded-xl p-3.5 border border-slate-200">
              {location.Description}
            </p>
          </section>

          {/* Client Gear, Medical & Profile Notes */}
          <section className="pt-5 border-t border-slate-200 space-y-3">
            <h4 className="text-sm font-bold text-slate-900">Client Brief &amp; Gear Notes</h4>
            <div className="space-y-3 text-sm">
              <div>
                <div className="text-xs font-semibold text-slate-500">Equipment &amp; Lift Notes</div>
                <p className="mt-1 text-slate-800 leading-relaxed">
                  {client.EquipmentNotes || 'No equipment notes recorded.'}
                </p>
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-500">Medical, Language &amp; Progression History</div>
                <p className="mt-1 text-slate-800 whitespace-pre-line leading-relaxed">
                  {client.GeneralNotes || 'No client notes recorded.'}
                </p>
              </div>
            </div>
          </section>

          {/* One-Tap Quick SMS / WhatsApp Templates */}
          <section className="pt-5 border-t border-slate-200">
            <h4 className="text-sm font-bold text-slate-900">Quick Client Messages</h4>
            <p className="mt-0.5 text-xs text-slate-500">
              One-tap pre-filled updates for meeting point arrivals or lift delays.
            </p>
            <div className="mt-3 space-y-2.5">
              {templates.map((tpl) => {
                const encoded = encodeURIComponent(tpl.body);
                return (
                  <div
                    key={tpl.id}
                    className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/70"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">{tpl.label}</span>
                      <span className="text-xs text-slate-500">{tpl.shortHint}</span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">{tpl.body}</p>
                    <div className="mt-3 flex items-center gap-2">
                      <a
                        href={`https://wa.me/${whatsappDigits}?text=${encoded}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Send WhatsApp</span>
                      </a>
                      <a
                        href={`sms:${client.Phone.replace(/\s+/g, '')}?&body=${encoded}`}
                        className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-100 transition"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Send SMS</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => handleCopyTemplate(tpl.id, tpl.body)}
                        aria-label={`Copy ${tpl.label} text`}
                        className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 transition"
                      >
                        {copiedId === tpl.id ? (
                          <Check className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Editable Session Notes */}
          <section className="pt-5 border-t border-slate-200 pb-4">
            <label htmlFor="session-notes-input" className="block text-sm font-bold text-slate-900">
              Session Notes (Offline-Ready)
            </label>
            <p className="mt-0.5 text-xs text-slate-500">
              Log technique milestones, runs skied, or next-day focus. Saved locally immediately.
            </p>
            <textarea
              id="session-notes-input"
              rows={4}
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              placeholder="e.g., Confident parallel turns on blue Piste B; ready for gentle reds tomorrow..."
              className="mt-2.5 w-full rounded-xl border border-slate-300 bg-white p-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
            />
            <label className="mt-2.5 flex items-center gap-2.5 text-xs text-slate-600 cursor-pointer select-none min-h-[36px]">
              <input
                type="checkbox"
                checked={appendToProfile}
                onChange={(e) => setAppendToProfile(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-sky-700 focus:ring-sky-600"
              />
              <span>Also log this summary to {client.Name}&apos;s client profile for future lessons</span>
            </label>
          </section>
        </div>

        {/* Sticky Bottom Save Bar */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-white pb-safe shrink-0">
          <button
            type="button"
            onClick={handleSaveNotes}
            className="w-full min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-950 text-white text-sm font-bold hover:bg-slate-800 active:scale-[0.99] transition"
          >
            <Save className="w-4 h-4" />
            <span>Save Session Notes</span>
          </button>
        </div>
      </div>
    </div>
  );
};
