import {
  AvailabilityBlock,
  BookingValidationResult,
  Client,
  Instructor,
  Lesson,
  MeetingLocation,
} from '../types/skiSchool';

export function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMinutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseISODate(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(isoDate: string, days: number): string {
  const dt = parseISODate(isoDate);
  dt.setDate(dt.getDate() + days);
  return formatDateISO(dt);
}

export function getDateStrip(anchorDate: string, count = 7): { iso: string; dayShort: string; dayNum: string; monthShort: string; isToday: boolean }[] {
  const todayIso = formatDateISO(new Date());
  const result = [];
  for (let i = 0; i < count; i++) {
    const iso = addDays(anchorDate, i);
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    result.push({
      iso,
      dayShort: dt.toLocaleDateString('en-GB', { weekday: 'short' }),
      dayNum: String(d),
      monthShort: dt.toLocaleDateString('en-GB', { month: 'short' }),
      isToday: iso === todayIso,
    });
  }
  return result;
}

export function formatReadableDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  });
}

export function getLessonDurationHours(startTime: string, endTime: string): number {
  const diff = timeToMinutes(endTime) - timeToMinutes(startTime);
  return Math.max(0, Math.round((diff / 60) * 100) / 100);
}

/**
 * Merges contiguous or overlapping open availability blocks for an instructor on a date
 * so a lesson spanning e.g. 09:00-12:00 + 12:00-15:00 is properly recognized as covered.
 */
export function getMergedOpenWindows(
  availability: AvailabilityBlock[],
  instructorId: string,
  date: string
): Array<{ start: number; end: number }> {
  const blocks = availability
    .filter((a) => a.InstructorID === instructorId && a.Date === date && a.IsAvailable)
    .map((a) => ({ start: timeToMinutes(a.StartTime), end: timeToMinutes(a.EndTime) }))
    .filter((b) => b.end > b.start)
    .sort((a, b) => a.start - b.start);

  const merged: Array<{ start: number; end: number }> = [];
  for (const b of blocks) {
    const last = merged[merged.length - 1];
    if (last && b.start <= last.end) {
      last.end = Math.max(last.end, b.end);
    } else {
      merged.push({ ...b });
    }
  }
  return merged;
}

export interface ValidateBookingInput {
  instructorId: string;
  date: string;
  startTime: string;
  endTime: string;
  locationId: string;
  excludeLessonId?: string;
  lessons: Lesson[];
  availability: AvailabilityBlock[];
  locations: MeetingLocation[];
  clients: Client[];
}

/**
 * Core Ski With Skis Business Rules:
 * 1. End time must be strictly after Start time.
 * 2. Hard Rule: Lesson must sit completely inside instructor's open availability window.
 * 3. Hard Rule: Strict double-booking prevention (no overlapping non-cancelled lessons).
 * 4. Smart Warning (non-blocking): Location change with < 15 min buffer (flags 0 min explicitly).
 */
export function validateBooking(input: ValidateBookingInput): BookingValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const startMin = timeToMinutes(input.startTime);
  const endMin = timeToMinutes(input.endTime);

  if (endMin <= startMin) {
    errors.push('End time must be later than start time.');
    return { isValid: false, errors, warnings };
  }

  // Rule 1: Strict Availability Window Check
  const openWindows = getMergedOpenWindows(input.availability, input.instructorId, input.date);
  const isCovered = openWindows.some((w) => startMin >= w.start && endMin <= w.end);

  if (!isCovered) {
    if (openWindows.length === 0) {
      errors.push(`Instructor has no open availability on ${input.date}. Open working hours first.`);
    } else {
      const formatted = openWindows
        .map((w) => `${minutesToTime(w.start)}–${minutesToTime(w.end)}`)
        .join(', ');
      errors.push(
        `Outside instructor open availability (${formatted}). Booking strictly blocked.`
      );
    }
  }

  // Rule 2: Strict Double-Booking Prevention
  const dayLessons = input.lessons
    .filter(
      (l) =>
        l.InstructorID === input.instructorId &&
        l.Date === input.date &&
        l.Status !== 'Cancelled' &&
        l.LessonID !== input.excludeLessonId
    )
    .sort((a, b) => timeToMinutes(a.StartTime) - timeToMinutes(b.StartTime));

  for (const existing of dayLessons) {
    const exStart = timeToMinutes(existing.StartTime);
    const exEnd = timeToMinutes(existing.EndTime);
    if (startMin < exEnd && endMin > exStart) {
      const client = input.clients.find((c) => c.ClientID === existing.ClientID);
      errors.push(
        `Double-booking conflict with ${client?.Name ?? 'existing lesson'} (${existing.StartTime}–${existing.EndTime}).`
      );
    }
  }

  // Rule 3: Transit Buffer Warning (Non-blocking Smart Logistics)
  const targetLoc = input.locations.find((loc) => loc.LocationID === input.locationId);
  for (const existing of dayLessons) {
    const exStart = timeToMinutes(existing.StartTime);
    const exEnd = timeToMinutes(existing.EndTime);
    if (startMin < exEnd && endMin > exStart) continue; // Already flagged as double-booking

    if (existing.LocationID !== input.locationId) {
      const exLoc = input.locations.find((loc) => loc.LocationID === existing.LocationID);

      // Existing lesson ends just before new lesson starts
      if (exEnd <= startMin) {
        const gap = startMin - exEnd;
        if (gap < 15) {
          warnings.push(
            `Location change detected with ${gap} min buffer: ${exLoc?.Name ?? existing.LocationID} (${existing.EndTime}) → ${targetLoc?.Name ?? input.locationId} (${input.startTime}).`
          );
        }
      }

      // New lesson ends just before existing lesson starts
      if (endMin <= exStart) {
        const gap = exStart - endMin;
        if (gap < 15) {
          warnings.push(
            `Location change detected with ${gap} min buffer: ${targetLoc?.Name ?? input.locationId} (${input.endTime}) → ${exLoc?.Name ?? existing.LocationID} (${existing.StartTime}).`
          );
        }
      }
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
  };
}

export interface TransferCandidateStatus {
  instructor: Instructor;
  status: 'available' | 'warning' | 'blocked';
  errors: string[];
  warnings: string[];
}

export function evaluateTransferCandidates(
  targetLessons: Lesson[],
  instructors: Instructor[],
  allLessons: Lesson[],
  availability: AvailabilityBlock[],
  locations: MeetingLocation[],
  clients: Client[]
): TransferCandidateStatus[] {
  const currentInstructorId = targetLessons[0]?.InstructorID;
  const excludeIds = new Set(targetLessons.map((l) => l.LessonID));

  return instructors
    .filter((ins) => ins.InstructorID !== currentInstructorId && ins.Role !== 'Manager')
    .map((instructor) => {
      const errors: string[] = [];
      const warnings: string[] = [];

      for (const lesson of targetLessons) {
        const result = validateBooking({
          instructorId: instructor.InstructorID,
          date: lesson.Date,
          startTime: lesson.StartTime,
          endTime: lesson.EndTime,
          locationId: lesson.LocationID,
          excludeLessonId: lesson.LessonID,
          lessons: allLessons.filter((l) => !excludeIds.has(l.LessonID) || l.InstructorID !== instructor.InstructorID),
          availability,
          locations,
          clients,
        });
        for (const err of result.errors) {
          errors.push(`${lesson.Date}: ${err}`);
        }
        for (const warn of result.warnings) {
          warnings.push(`${lesson.Date}: ${warn}`);
        }
      }

      const status: TransferCandidateStatus['status'] =
        errors.length > 0 ? 'blocked' : warnings.length > 0 ? 'warning' : 'available';

      return { instructor, status, errors, warnings };
    });
}

export interface LocationTransitionInfo {
  fromLocation: MeetingLocation;
  toLocation: MeetingLocation;
  gapMinutes: number;
  isTight: boolean;
}

export function getLocationTransition(
  prevLesson: Lesson,
  nextLesson: Lesson,
  locations: MeetingLocation[]
): LocationTransitionInfo | null {
  if (prevLesson.LocationID === nextLesson.LocationID) return null;
  const fromLocation = locations.find((l) => l.LocationID === prevLesson.LocationID);
  const toLocation = locations.find((l) => l.LocationID === nextLesson.LocationID);
  if (!fromLocation || !toLocation) return null;
  const gapMinutes = timeToMinutes(nextLesson.StartTime) - timeToMinutes(prevLesson.EndTime);
  return {
    fromLocation,
    toLocation,
    gapMinutes,
    isTight: gapMinutes < 15,
  };
}

export function getContrastTextColor(hexColor: string): '#FFFFFF' | '#0F172A' {
  const clean = hexColor.replace('#', '');
  if (clean.length !== 6) return '#FFFFFF';
  const r = parseInt(clean.substring(0, 2), 16);
  const g = parseInt(clean.substring(2, 4), 16);
  const b = parseInt(clean.substring(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#0F172A' : '#FFFFFF';
}

export interface QuickMessageTemplate {
  id: string;
  label: string;
  shortHint: string;
  body: string;
}

export function buildQuickMessageTemplates(params: {
  clientName: string;
  instructorName: string;
  locationName: string;
  resortArea: string;
  standingHint: string;
  startTime: string;
}): QuickMessageTemplate[] {
  const firstName = params.clientName.split(' ')[0] || params.clientName;
  const instFirst = params.instructorName.split(' ')[0] || params.instructorName;
  return [
    {
      id: 'waiting',
      label: 'Waiting at Meeting Point',
      shortHint: 'Let client know you are ready in uniform',
      body: `Hi ${firstName}, this is ${instFirst} from Ski With Skis. I'm waiting for you at ${params.locationName} (${params.resortArea}) — look out for our green & blue jacket!`,
    },
    {
      id: 'on-my-way',
      label: 'On My Way (5 min)',
      shortHint: 'Quick heads-up during piste transit',
      body: `Hi ${firstName}, ${instFirst} from Ski With Skis here! Just skiing over to ${params.locationName} now — I'll be with you in about 5 minutes for our ${params.startTime} session.`,
    },
    {
      id: 'running-late',
      label: 'Running 10 min Late',
      shortHint: 'Lift queue delay notice',
      body: `Hi ${firstName}, ${instFirst} from Ski With Skis. Slight lift queue delay on the mountain — I'll reach ${params.locationName} about 10 minutes after ${params.startTime}, and we'll make sure you get your full lesson time!`,
    },
  ];
}

export function cleanPhoneForWhatsApp(phone: string): string {
  return phone.replace(/[^\d]/g, '');
}

export function isModifiedWithinHours(isoTimestamp: string | undefined, hours = 12): boolean {
  if (!isoTimestamp) return false;
  const diffMs = Date.now() - new Date(isoTimestamp).getTime();
  return diffMs >= 0 && diffMs <= hours * 60 * 60 * 1000;
}

/**
 * Computes exact unbooked free time slots for an instructor on a specific date
 * by subtracting active lessons from merged open availability windows.
 */
export function getInstructorFreeGaps(
  instructorId: string,
  date: string,
  availability: AvailabilityBlock[],
  lessons: Lesson[],
  minGapMinutes = 30
): Array<{
  instructorId: string;
  date: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
}> {
  const openWindows = getMergedOpenWindows(availability, instructorId, date);
  if (openWindows.length === 0) return [];

  const booked = lessons
    .filter(
      (l) =>
        l.InstructorID === instructorId &&
        l.Date === date &&
        l.Status !== 'Cancelled'
    )
    .map((l) => ({
      start: timeToMinutes(l.StartTime),
      end: timeToMinutes(l.EndTime),
    }))
    .filter((b) => b.end > b.start)
    .sort((a, b) => a.start - b.start);

  const gaps: Array<{
    instructorId: string;
    date: string;
    startTime: string;
    endTime: string;
    durationMinutes: number;
  }> = [];

  for (const win of openWindows) {
    let cursor = win.start;
    for (const b of booked) {
      if (b.end <= cursor) continue;
      if (b.start >= win.end) break;
      if (b.start > cursor) {
        const gapEnd = Math.min(b.start, win.end);
        const dur = gapEnd - cursor;
        if (dur >= minGapMinutes) {
          gaps.push({
            instructorId,
            date,
            startTime: minutesToTime(cursor),
            endTime: minutesToTime(gapEnd),
            durationMinutes: dur,
          });
        }
      }
      cursor = Math.max(cursor, b.end);
      if (cursor >= win.end) break;
    }

    if (cursor < win.end) {
      const dur = win.end - cursor;
      if (dur >= minGapMinutes) {
        gaps.push({
          instructorId,
          date,
          startTime: minutesToTime(cursor),
          endTime: minutesToTime(win.end),
          durationMinutes: dur,
        });
      }
    }
  }

  return gaps;
}

