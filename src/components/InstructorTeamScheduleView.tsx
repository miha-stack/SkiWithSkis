import React, { useMemo, useState } from 'react';
import { CalendarDays, Clock, Lock, MapPin } from 'lucide-react';
import { useSkiSchool } from '../context/SkiSchoolContext';
import {
  formatDateISO,
  formatReadableDate,
  getContrastTextColor,
  getDateStrip,
  getInstructorFreeGaps,
  getMergedOpenWindows,
  minutesToTime,
  timeToMinutes,
} from '../utils/scheduling';

/**
 * Privacy-Protected Team Schedule View for Instructors.
 *
 * STRICT PRIVACY RULE:
 * Displays ONLY other instructors' teaching hours, open windows, and color-coded meeting points.
 * Client names, phone numbers, emails, skill levels, and session notes are NEVER read or rendered.
 */
export const InstructorTeamScheduleView: React.FC = () => {
  const { state, session } = useSkiSchool();
  const todayIso = useMemo(() => formatDateISO(new Date()), []);
  const [viewMode, setViewMode] = useState<'day' | 'week'>('day');
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);

  const dateStrip = useMemo(() => getDateStrip(todayIso, 7), [todayIso]);

  // Show all other active teaching instructors (excluding the currently signed-in instructor)
  const otherInstructors = useMemo(
    () =>
      state.instructors.filter(
        (i) => i.Role !== 'Manager' && i.InstructorID !== session?.userId
      ),
    [session?.userId, state.instructors]
  );

  // Build strictly sanitized lesson slots (NO client fields whatsoever)
  const getSanitizedSlots = (instructorId: string, date: string) => {
    return state.lessons
      .filter(
        (l) =>
          l.InstructorID === instructorId &&
          l.Date === date &&
          l.Status !== 'Cancelled'
      )
      .sort((a, b) => timeToMinutes(a.StartTime) - timeToMinutes(b.StartTime))
      .map((l) => {
        const loc = state.locations.find((locItem) => locItem.LocationID === l.LocationID);
        return {
          slotId: l.LessonID,
          startTime: l.StartTime,
          endTime: l.EndTime,
          locationName: loc?.Name || 'Meeting Point',
          resortArea: loc?.ResortArea || '',
          pinColor: loc?.PinColor || '#0284C7',
        };
      });
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span>Colleague Locations &amp; Hours Only · Client Details Hidden</span>
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight">
            {viewMode === 'day'
              ? `Team Locations · ${formatReadableDate(selectedDate)}`
              : 'Team Weekly Locations'}
          </h1>
        </div>

        {/* Day / Week Switcher */}
        <div className="inline-flex p-1 bg-slate-200/80 rounded-xl self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setViewMode('day')}
            className={`min-h-[42px] px-4 rounded-lg text-xs font-bold transition whitespace-nowrap ${
              viewMode === 'day'
                ? 'bg-white text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Day View
          </button>
          <button
            type="button"
            onClick={() => setViewMode('week')}
            className={`min-h-[42px] px-4 rounded-lg text-xs font-bold transition whitespace-nowrap ${
              viewMode === 'week'
                ? 'bg-white text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Week View
          </button>
        </div>
      </div>

      {/* Day View */}
      {viewMode === 'day' && (
        <>
          <div
            className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
            role="tablist"
            aria-label="Select team schedule day"
          >
            {dateStrip.map((day) => {
              const active = day.iso === selectedDate;
              return (
                <button
                  key={day.iso}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedDate(day.iso)}
                  className={`min-w-[74px] min-h-[62px] flex-1 sm:flex-none px-3 py-2 rounded-2xl border text-center transition flex flex-col items-center justify-center shrink-0 ${
                    active
                      ? 'bg-slate-950 text-white border-slate-950 shadow-sm'
                      : 'bg-white text-slate-800 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <span className={`text-xs font-medium ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                    {day.isToday ? 'Today' : day.dayShort}
                  </span>
                  <span className="mt-0.5 text-lg font-extrabold font-mono tabular-nums leading-none">
                    {day.dayNum}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {otherInstructors.map((inst) => {
              const slots = getSanitizedSlots(inst.InstructorID, selectedDate);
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
                30
              );

              return (
                <article
                  key={inst.InstructorID}
                  className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-3.5 h-3.5 rounded-sm shrink-0"
                          style={{ backgroundColor: inst.ColorCode }}
                        />
                        <h2 className="text-base font-extrabold text-slate-950 truncate">
                          {inst.Name}
                        </h2>
                      </div>
                      <span className="text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {openWindows.length === 0
                          ? 'Day off'
                          : openWindows
                              .map((w) => `${minutesToTime(w.start)}–${minutesToTime(w.end)}`)
                              .join(', ')}
                      </span>
                    </div>

                    {/* Teaching Blocks (Locations & Hours ONLY) */}
                    <div className="mt-3.5 space-y-2.5">
                      {slots.length === 0 ? (
                        <p className="text-xs text-slate-500 py-3">
                          {openWindows.length === 0
                            ? 'Not scheduled to work today.'
                            : 'No assigned teaching blocks yet.'}
                        </p>
                      ) : (
                        slots.map((slot) => {
                          const fg = getContrastTextColor(slot.pinColor);
                          return (
                            <div
                              key={slot.slotId}
                              style={{ backgroundColor: slot.pinColor, color: fg }}
                              className="rounded-xl px-3.5 py-2.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono tabular-nums text-xs font-extrabold">
                                  {slot.startTime} – {slot.endTime}
                                </span>
                                <span className="text-[11px] opacity-90">Booked</span>
                              </div>
                              <div className="mt-1 flex items-center gap-1.5 text-xs font-bold">
                                <MapPin className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">{slot.locationName}</span>
                              </div>
                              {slot.resortArea && (
                                <div className="text-[11px] opacity-85 truncate pl-5">
                                  {slot.resortArea}
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Free Hours Summary */}
                  {freeGaps.length > 0 && (
                    <div className="pt-3 border-t border-slate-100 text-xs text-emerald-800 flex items-start gap-1.5">
                      <Clock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span className="font-mono tabular-nums">
                        Free:{' '}
                        {freeGaps.map((g) => `${g.startTime}–${g.endTime}`).join(', ')}
                      </span>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </>
      )}

      {/* Week View (7-Day Matrix — Locations & Hours ONLY) */}
      {viewMode === 'week' && (
        <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto">
          <table className="w-full min-w-[820px] text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
                <th className="py-3.5 px-4 w-48">Instructor</th>
                {dateStrip.map((d) => (
                  <th key={d.iso} className="py-3.5 px-2.5 font-mono tabular-nums">
                    <div className="text-slate-500">{d.isToday ? 'Today' : d.dayShort}</div>
                    <div className="text-slate-950">
                      {d.dayNum} {d.monthShort}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {otherInstructors.map((inst) => (
                <tr key={inst.InstructorID} className="align-top">
                  <td className="py-3.5 px-4 font-bold text-sm text-slate-950">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: inst.ColorCode }}
                      />
                      <span>{inst.Name}</span>
                    </div>
                  </td>
                  {dateStrip.map((d) => {
                    const slots = getSanitizedSlots(inst.InstructorID, d.iso);
                    const openWindows = getMergedOpenWindows(
                      state.availability,
                      inst.InstructorID,
                      d.iso
                    );
                    return (
                      <td key={d.iso} className="p-2">
                        {openWindows.length === 0 ? (
                          <div className="rounded-lg bg-unavailable-hatch px-2 py-3 text-center text-[11px] text-slate-500 font-medium">
                            Day Off
                          </div>
                        ) : slots.length === 0 ? (
                          <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 px-2 py-2.5 text-center text-[11px] font-mono tabular-nums text-emerald-800">
                            Open
                          </div>
                        ) : (
                          <div className="space-y-1.5">
                            {slots.map((slot) => {
                              const fg = getContrastTextColor(slot.pinColor);
                              return (
                                <div
                                  key={slot.slotId}
                                  style={{ backgroundColor: slot.pinColor, color: fg }}
                                  className="rounded-lg px-2 py-1.5"
                                >
                                  <div className="text-[11px] font-mono tabular-nums font-bold">
                                    {slot.startTime}–{slot.endTime}
                                  </div>
                                  <div className="text-[11px] font-semibold truncate">
                                    {slot.locationName}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Privacy Notice */}
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <CalendarDays className="w-4 h-4 shrink-0" />
        <span>
          Only meeting points and lesson times are visible for colleagues. Client names, contacts, and progression notes remain private to their assigned instructor and dispatch manager.
        </span>
      </div>
    </div>
  );
};
