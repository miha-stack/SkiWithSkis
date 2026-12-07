import React, { useMemo, useState } from 'react';
import { Bell, Check, CheckCircle2, Clock } from 'lucide-react';
import { useSkiSchool } from '../context/SkiSchoolContext';
import {
  addDays,
  formatDateISO,
  formatReadableDate,
  getLessonDurationHours,
  timeToMinutes,
} from '../utils/scheduling';

type RangePreset = 'today' | 'week-around' | 'month' | 'all';

export const InstructorHoursView: React.FC = () => {
  const { state, session, markNoticeSeen } = useSkiSchool();
  const todayIso = useMemo(() => formatDateISO(new Date()), []);
  const [range, setRange] = useState<RangePreset>('week-around');

  const instructor = useMemo(
    () =>
      state.instructors.find((i) => i.InstructorID === session?.userId) ||
      state.instructors.find((i) => i.Role !== 'Manager'),
    [session?.userId, state.instructors]
  );

  const instructorId = instructor?.InstructorID || '';
  const hourlyRate = instructor?.HourlyRateEUR || 0;

  const { startIso, endIso } = useMemo(() => {
    if (range === 'today') return { startIso: todayIso, endIso: todayIso };
    if (range === 'week-around') {
      return { startIso: addDays(todayIso, -6), endIso: addDays(todayIso, 6) };
    }
    if (range === 'month') {
      const [y, m] = todayIso.split('-');
      return { startIso: `${y}-${m}-01`, endIso: `${y}-${m}-31` };
    }
    return { startIso: '0000-01-01', endIso: '9999-12-31' };
  }, [range, todayIso]);

  const myLessons = useMemo(() => {
    return state.lessons
      .filter(
        (l) =>
          l.InstructorID === instructorId &&
          l.Status !== 'Cancelled' &&
          l.Date >= startIso &&
          l.Date <= endIso
      )
      .sort((a, b) => b.Date.localeCompare(a.Date) || timeToMinutes(a.StartTime) - timeToMinutes(b.StartTime));
  }, [endIso, instructorId, startIso, state.lessons]);

  const myAdjustments = useMemo(() => {
    return (state.payrollAdjustments || []).filter(
      (a) => a.InstructorID === instructorId && a.Date >= startIso && a.Date <= endIso
    );
  }, [endIso, instructorId, startIso, state.payrollAdjustments]);

  const totals = useMemo(() => {
    let completedHours = 0;
    let scheduledHours = 0;
    let approvedHours = 0;
    const byType: Record<string, number> = {};

    myLessons.forEach((l) => {
      const hrs = getLessonDurationHours(l.StartTime, l.EndTime);
      byType[l.LessonType] = (byType[l.LessonType] || 0) + hrs;
      if (l.Status === 'Completed' || l.Status === 'No-Show') {
        completedHours += hrs;
        if (l.PayrollApproved) approvedHours += hrs;
      } else {
        scheduledHours += hrs;
      }
    });

    const adjHours = myAdjustments.reduce((s, a) => s + a.HoursDelta, 0);
    const adjBonus = myAdjustments.reduce((s, a) => s + a.BonusEUR, 0);
    const totalHours = completedHours + scheduledHours + adjHours;
    const estGross = (completedHours + adjHours) * hourlyRate + adjBonus;

    return {
      completedHours,
      scheduledHours,
      approvedHours,
      adjHours,
      adjBonus,
      totalHours,
      estGross,
      byType,
    };
  }, [hourlyRate, myAdjustments, myLessons]);

  const myNotices = useMemo(() => {
    return (state.notices || [])
      .filter((n) => n.TargetInstructorID === 'ALL' || n.TargetInstructorID === instructorId)
      .sort((a, b) => b.CreatedAt.localeCompare(a.CreatedAt));
  }, [instructorId, state.notices]);

  const unreadCount = myNotices.filter((n) => !n.SeenBy?.[instructorId]).length;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-5">
      {/* Header + Period Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-slate-500">
            Personal Hours Summary &amp; Notices · {instructor?.Name}
          </p>
          <h1 className="mt-0.5 text-2xl font-extrabold text-slate-950 tracking-tight">
            My Teaching Hours
          </h1>
        </div>

        <div className="inline-flex p-1 bg-slate-200/80 rounded-xl self-start sm:self-auto">
          {(
            [
              { id: 'today', label: 'Today' },
              { id: 'week-around', label: 'This Week' },
              { id: 'month', label: 'This Month' },
              { id: 'all', label: 'All' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setRange(item.id)}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                range === item.id
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Primary Hours Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-slate-950 text-white p-4">
          <div className="text-xs text-slate-400">Total Hours (Period)</div>
          <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums">
            {totals.totalHours.toFixed(1)}h
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400 font-mono tabular-nums">
            {myLessons.length} {myLessons.length === 1 ? 'lesson' : 'lessons'}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Completed / Billable</div>
          <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-emerald-700">
            {totals.completedHours.toFixed(1)}h
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums">
            {totals.approvedHours.toFixed(1)}h manager approved
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Upcoming Scheduled</div>
          <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-sky-700">
            {totals.scheduledHours.toFixed(1)}h
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Planned in selected range</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Est. Gross (Completed)</div>
          <div className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-slate-950">
            €{totals.estGross.toFixed(0)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums">
            Rate: €{hourlyRate}/h{totals.adjBonus !== 0 ? ` · +€${totals.adjBonus}` : ''}
          </div>
        </div>
      </div>

      {/* Breakdown by Lesson Type */}
      {Object.keys(totals.byType).length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-bold text-slate-500 mb-2.5">Breakdown by Lesson Type</div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
            {Object.entries(totals.byType).map(([type, hrs]) => (
              <div key={type} className="flex items-baseline gap-2">
                <span className="font-semibold text-slate-800">{type}</span>
                <span className="font-mono tabular-nums font-extrabold text-slate-950">
                  {hrs.toFixed(1)}h
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Manager Notices Inbox (Mark as Seen) */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-extrabold text-slate-950">
            <Bell className="w-4 h-4 text-sky-700" />
            <span>Manager Notices</span>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-600">
            {unreadCount > 0 ? `${unreadCount} unread` : 'All read'}
          </span>
        </div>

        {myNotices.length === 0 ? (
          <div className="p-5 text-xs text-slate-500">No manager notices yet.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {myNotices.map((notice) => {
              const seenAt = notice.SeenBy?.[instructorId];
              return (
                <div
                  key={notice.NoticeID}
                  className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    !seenAt ? 'bg-amber-50/50' : 'bg-white'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span className="font-extrabold text-slate-950 text-sm">{notice.Title}</span>
                      {notice.Priority === 'Urgent' && (
                        <span className="font-bold text-red-700">· Urgent</span>
                      )}
                      <span className="text-slate-500">· From {notice.SenderName}</span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">{notice.Message}</p>
                  </div>

                  <div className="shrink-0">
                    {seenAt ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 font-mono tabular-nums">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          Seen{' '}
                          {new Date(seenAt).toLocaleTimeString('en-GB', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => markNoticeSeen(notice.NoticeID, instructorId)}
                        className="min-h-[42px] px-4 rounded-xl bg-slate-950 text-white text-xs font-bold hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Check className="w-4 h-4" />
                        <span>Mark as Seen</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Personal Timesheet Log */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-extrabold text-slate-950">
            <Clock className="w-4 h-4 text-slate-600" />
            <span>Session Log</span>
          </div>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            {myLessons.length} sessions
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-bold">
                <th className="py-2.5 px-4">Date &amp; Time</th>
                <th className="py-2.5 px-4">Client &amp; Type</th>
                <th className="py-2.5 px-4 text-right">Hours</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Payroll</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {myLessons.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-slate-500">
                    No sessions in this date range.
                  </td>
                </tr>
              ) : (
                myLessons.map((lesson) => {
                  const client = state.clients.find((c) => c.ClientID === lesson.ClientID);
                  const hrs = getLessonDurationHours(lesson.StartTime, lesson.EndTime);
                  return (
                    <tr key={lesson.LessonID}>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-semibold text-slate-900">
                          {formatReadableDate(lesson.Date)}
                        </div>
                        <div className="font-mono tabular-nums text-slate-500">
                          {lesson.StartTime}–{lesson.EndTime}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-950">{client?.Name || 'Client'}</div>
                        <div className="text-slate-500">{lesson.LessonType}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-extrabold text-slate-950">
                        {hrs.toFixed(1)}h
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`font-semibold ${
                            lesson.Status === 'Completed'
                              ? 'text-emerald-700'
                              : lesson.Status === 'No-Show'
                              ? 'text-amber-700'
                              : 'text-slate-700'
                          }`}
                        >
                          {lesson.Status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {lesson.PayrollApproved ? (
                          <span className="font-semibold text-emerald-700">Approved</span>
                        ) : (
                          <span className="text-slate-400">Pending</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
