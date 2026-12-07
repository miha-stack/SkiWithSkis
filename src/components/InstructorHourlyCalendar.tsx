import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Clock, MapPin } from 'lucide-react';
import { Lesson, SKILL_LEVELS } from '../types/skiSchool';
import { useSkiSchool } from '../context/SkiSchoolContext';
import {
  formatDateISO,
  getContrastTextColor,
  getLocationTransition,
  getMergedOpenWindows,
  timeToMinutes,
} from '../utils/scheduling';

interface InstructorHourlyCalendarProps {
  instructorId: string;
  selectedDate: string;
  dayLessons: Lesson[];
  onSelectLesson: (lessonId: string) => void;
}

const START_HOUR = 8; // 08:00
const END_HOUR = 17; // 17:00
const START_MIN = START_HOUR * 60;
const END_MIN = END_HOUR * 60;
const TOTAL_MIN = END_MIN - START_MIN; // 540 min
const HOUR_HEIGHT_PX = 48; // Ultra-compact snow height: 9h = 432px fits on one phone viewport
const TOTAL_HEIGHT_PX = (END_HOUR - START_HOUR) * HOUR_HEIGHT_PX;
const HOURS = Array.from({ length: END_HOUR - START_HOUR + 1 }, (_, i) => START_HOUR + i);

export const InstructorHourlyCalendar: React.FC<InstructorHourlyCalendarProps> = ({
  instructorId,
  selectedDate,
  dayLessons,
  onSelectLesson,
}) => {
  const { state } = useSkiSchool();
  const [now, setNow] = useState<Date>(() => new Date());

  // Tick every 30 seconds so the live "where we are in the day" line stays accurate
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const todayIso = formatDateISO(now);
  const isToday = selectedDate === todayIso;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const nowFormatted = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const isWithinGrid = isToday && nowMinutes >= START_MIN && nowMinutes <= END_MIN;
  const isBeforeGrid = isToday && nowMinutes < START_MIN;
  const isAfterGrid = isToday && nowMinutes > END_MIN;
  const nowTopPx = ((Math.max(START_MIN, Math.min(END_MIN, nowMinutes)) - START_MIN) / TOTAL_MIN) * TOTAL_HEIGHT_PX;

  const openWindows = useMemo(
    () => getMergedOpenWindows(state.availability, instructorId, selectedDate),
    [instructorId, selectedDate, state.availability]
  );

  // Identify tight (< 15 min) location transitions so instructor sees warning directly on the calendar block
  const tightTransitionMap = useMemo(() => {
    const map = new Map<string, number>();
    for (let i = 1; i < dayLessons.length; i++) {
      const trans = getLocationTransition(dayLessons[i - 1], dayLessons[i], state.locations);
      if (trans?.isTight) {
        map.set(dayLessons[i].LessonID, trans.gapMinutes);
      }
    }
    return map;
  }, [dayLessons, state.locations]);

  // Day progress percentage for the compact top indicator strip on Today
  const dayProgressPct = Math.max(
    0,
    Math.min(100, Math.round(((nowMinutes - START_MIN) / TOTAL_MIN) * 100))
  );

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      {/* Slim Live Time Status Bar */}
      <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-1.5 min-w-0">
          <Clock className={`w-3.5 h-3.5 shrink-0 ${isToday ? 'text-red-600' : 'text-slate-500'}`} />
          {isToday ? (
            <span className="font-bold text-slate-900 truncate">
              Now <span className="font-mono tabular-nums text-red-700">{nowFormatted}</span>
              {' · '}
              <span className="font-normal text-slate-600">
                {isBeforeGrid
                  ? 'Before 08:00'
                  : isAfterGrid
                  ? 'Past 17:00'
                  : `${dayProgressPct}% of ski day`}
              </span>
            </span>
          ) : (
            <span className="font-semibold text-slate-600 truncate">
              Tap any client block for details &amp; notes
            </span>
          )}
        </div>

        {isToday && (
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="w-16 sm:w-24 h-1.5 rounded-full bg-slate-200 overflow-hidden">
              <div
                style={{ width: `${dayProgressPct}%` }}
                className="h-full bg-red-600 transition-all"
              />
            </div>
            <span className="font-mono tabular-nums text-[10px] font-bold text-slate-600">
              {dayProgressPct}%
            </span>
          </div>
        )}
      </div>

      {/* Before-08:00 edge indicator */}
      {isBeforeGrid && (
        <div className="px-3 py-1 bg-red-50 border-b border-red-200 flex items-center justify-between text-[11px] font-bold text-red-800">
          <span>Before 08:00</span>
          <span className="font-mono tabular-nums">{nowFormatted}</span>
        </div>
      )}

      {/* Compact Hourly Calendar Canvas */}
      <div className="relative grid grid-cols-[48px_1fr] select-none">
        {/* Left Time Gutter */}
        <div
          style={{ height: `${TOTAL_HEIGHT_PX}px` }}
          className="relative border-r border-slate-200 bg-slate-50/70"
        >
          {HOURS.slice(0, -1).map((hour, idx) => (
            <div
              key={hour}
              style={{ top: `${idx * HOUR_HEIGHT_PX}px`, height: `${HOUR_HEIGHT_PX}px` }}
              className="absolute left-0 right-0 pr-1.5 pt-0.5 text-right text-[10px] font-mono tabular-nums font-bold text-slate-500"
            >
              {String(hour).padStart(2, '0')}:00
            </div>
          ))}

          {/* Live Time Tag in Time Gutter */}
          {isWithinGrid && (
            <div
              style={{ top: `${nowTopPx}px` }}
              className="absolute right-0 left-0.5 -translate-y-1/2 z-30 bg-red-600 text-white text-[10px] font-mono tabular-nums font-extrabold text-center py-0.5 rounded-sm shadow-xs"
            >
              {nowFormatted}
            </div>
          )}
        </div>

        {/* Right Schedule Track */}
        <div
          style={{ height: `${TOTAL_HEIGHT_PX}px` }}
          className="relative bg-unavailable-hatch overflow-hidden"
        >
          {openWindows.map((win, idx) => {
            const cStart = Math.max(START_MIN, win.start);
            const cEnd = Math.min(END_MIN, win.end);
            if (cEnd <= cStart) return null;
            const topPx = ((cStart - START_MIN) / TOTAL_MIN) * TOTAL_HEIGHT_PX;
            const heightPx = ((cEnd - cStart) / TOTAL_MIN) * TOTAL_HEIGHT_PX;
            return (
              <div
                key={idx}
                style={{ top: `${topPx}px`, height: `${heightPx}px` }}
                className="absolute left-0 right-0 bg-white"
              />
            );
          })}

          {HOURS.slice(0, -1).map((hour, idx) => (
            <React.Fragment key={hour}>
              <div
                style={{ top: `${idx * HOUR_HEIGHT_PX}px` }}
                className="absolute left-0 right-0 border-t border-slate-200 pointer-events-none"
              />
              <div
                style={{ top: `${idx * HOUR_HEIGHT_PX + HOUR_HEIGHT_PX / 2}px` }}
                className="absolute left-0 right-0 border-t border-dashed border-slate-100 pointer-events-none"
              />
            </React.Fragment>
          ))}

          {/* Elapsed-Day Shading on Today */}
          {isToday && nowTopPx > 0 && (
            <div
              style={{ height: `${nowTopPx}px` }}
              className="absolute top-0 left-0 right-0 bg-slate-900/[0.045] pointer-events-none z-10"
            />
          )}

          {/* Booked Lesson Blocks — Tap Client to Open Details Drawer */}
          {dayLessons.map((lesson) => {
            const startMin = Math.max(START_MIN, timeToMinutes(lesson.StartTime));
            const endMin = Math.min(END_MIN, timeToMinutes(lesson.EndTime));
            if (endMin <= startMin) return null;

            const topPx = ((startMin - START_MIN) / TOTAL_MIN) * TOTAL_HEIGHT_PX + 1.5;
            const heightPx = Math.max(
              40,
              ((endMin - startMin) / TOTAL_MIN) * TOTAL_HEIGHT_PX - 3
            );
            const client = state.clients.find((c) => c.ClientID === lesson.ClientID);
            const location = state.locations.find((l) => l.LocationID === lesson.LocationID);
            const bg = location?.PinColor || '#0284C7';
            const fg = getContrastTextColor(bg);
            const skillMeta = client ? SKILL_LEVELS[client.SkillLevel] : null;
            const tightGap = tightTransitionMap.get(lesson.LessonID);
            const isPast = isToday && endMin <= nowMinutes;
            const isCurrent = isToday && startMin <= nowMinutes && endMin > nowMinutes;
            const isCompactBlock = heightPx < 68;

            return (
              <button
                key={lesson.LessonID}
                type="button"
                onClick={() => onSelectLesson(lesson.LessonID)}
                style={{
                  top: `${topPx}px`,
                  height: `${heightPx}px`,
                  backgroundColor: bg,
                  color: fg,
                }}
                className={`absolute left-1 right-1 sm:left-2 sm:right-2 rounded-lg px-2.5 py-1 text-left shadow-xs hover:brightness-105 active:scale-[0.99] transition z-20 flex flex-col justify-between overflow-hidden ${
                  isCurrent ? 'ring-2 ring-slate-950 ring-offset-1' : ''
                } ${isPast ? 'opacity-70' : 'opacity-100'}`}
              >
                <div className="flex items-baseline justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-xs sm:text-sm font-extrabold truncate leading-tight">
                      {client?.Name || 'Client'}
                    </span>
                    {lesson.CheckedInAt && (
                      <span className="text-[10px] font-bold opacity-90 shrink-0">✓</span>
                    )}
                    {tightGap !== undefined && (
                      <AlertTriangle
                        className="w-3 h-3 shrink-0"
                        aria-label={`${tightGap} min transit buffer`}
                      />
                    )}
                  </div>
                  <span className="font-mono tabular-nums text-[10px] sm:text-xs font-bold whitespace-nowrap shrink-0 opacity-95">
                    {lesson.StartTime}–{lesson.EndTime}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 text-[10px] sm:text-xs opacity-95 min-w-0">
                  <span className="inline-flex items-center gap-1 font-bold truncate">
                    <MapPin className="w-3 h-3 shrink-0" />
                    <span className="truncate">{location?.Name}</span>
                  </span>
                  {!isCompactBlock && client && (
                    <span className="truncate hidden sm:inline opacity-90 shrink-0">
                      {skillMeta?.shortLabel} · {client.AgeGroup}
                    </span>
                  )}
                </div>
              </button>
            );
          })}

          {/* Crisp Live Current-Time Horizontal Line */}
          {isWithinGrid && (
            <div
              style={{ top: `${nowTopPx}px` }}
              className="absolute left-0 right-0 z-30 pointer-events-none flex items-center"
              aria-label={`Current time ${nowFormatted}`}
            >
              <div className="w-2.5 h-2.5 -ml-1 rounded-full bg-red-600 ring-2 ring-white shrink-0" />
              <div className="h-[2px] flex-1 bg-red-600 shadow-xs" />
            </div>
          )}
        </div>
      </div>

      {isAfterGrid && (
        <div className="px-3 py-1 bg-slate-100 border-t border-slate-200 flex items-center justify-between text-[11px] font-semibold text-slate-600">
          <span>Past 17:00</span>
          <span className="font-mono tabular-nums font-bold">{nowFormatted}</span>
        </div>
      )}
    </div>
  );
};
