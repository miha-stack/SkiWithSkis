export type UserRole = 'instructor' | 'manager';

export type LessonStatus = 'Scheduled' | 'In Progress' | 'Completed' | 'No-Show' | 'Cancelled';

export type LessonType =
  | 'Private 1-to-1'
  | 'Family Private'
  | 'Small Group Private'
  | 'Off-Piste Guiding'
  | 'Technical Clinic';

export type AgeGroup = 'Child' | 'Teen' | 'Adult';

export type SkillLevelNumber = 1 | 2 | 3 | 4 | 5;

export interface SkillLevelMeta {
  level: SkillLevelNumber;
  shortLabel: string;
  description: string;
}

export const SKILL_LEVELS: Record<SkillLevelNumber, SkillLevelMeta> = {
  1: {
    level: 1,
    shortLabel: 'Level 1 · First-timer',
    description: 'Never skied before; building balance, gliding, and safe stops on gentle greens.',
  },
  2: {
    level: 2,
    shortLabel: 'Level 2 · Snowplough',
    description: 'Linked snowplough turns on green and easy blue runs; building chairlift confidence.',
  },
  3: {
    level: 3,
    shortLabel: 'Level 3 · Parallel Beginner',
    description: 'Transitioning to parallel turns on blue runs and comfortable gentle red slopes.',
  },
  4: {
    level: 4,
    shortLabel: 'Level 4 · Red Runs',
    description: 'Confident parallel skiing across varied red terrain; refining rhythm and pole plant.',
  },
  5: {
    level: 5,
    shortLabel: 'Level 5 · Off-Piste / Carving',
    description: 'Dynamic carving on blacks, moguls, steeps, and guided off-piste powder descents.',
  },
};

export interface Lesson {
  LessonID: string;
  Date: string; // YYYY-MM-DD
  StartTime: string; // HH:mm
  EndTime: string; // HH:mm
  InstructorID: string; // Empty string or 'UNASSIGNED' when in unassigned dispatch pool
  ClientID: string;
  LocationID: string;
  Status: LessonStatus;
  LessonType: LessonType;
  Notes: string;
  SeriesID?: string;
  FamilyBookingID?: string; // Links multiple split ski groups belonging to one family booking
  GroupSize?: number; // Number of skiers in this lesson group (e.g., 3 kids beginners)
  UpdatedAt: string; // ISO timestamp
  ModifiedByManagerAt?: string; // ISO timestamp for 12-hour handover alerts
  LastChangeSummary?: string; // Human-readable summary of recent manager change
  CheckedInAt?: string; // ISO timestamp when client arrived at meeting point
  PayrollApproved?: boolean; // Manager billing approval flag
}

export interface Instructor {
  InstructorID: string;
  Name: string;
  Phone: string;
  Email: string;
  Role: 'Instructor' | 'Lead Instructor' | 'Manager';
  Languages: string; // Comma-separated e.g. "English, French"
  Certifications: string;
  ColorCode: string; // HEX
  HourlyRateEUR?: number; // Demo/configurable gross hourly rate for payroll calculations
}

export interface Client {
  ClientID: string;
  Name: string;
  Phone: string;
  WhatsApp: string;
  Email: string;
  SkillLevel: SkillLevelNumber;
  AgeGroup: AgeGroup;
  EquipmentNotes: string;
  GeneralNotes: string;
}

export interface MeetingLocation {
  LocationID: string;
  Name: string;
  ResortArea: string;
  PinColor: string; // HEX
  GPS_Coordinates: string; // "lat, lng"
  Description: string;
}

export interface AvailabilityBlock {
  AvailID: string;
  InstructorID: string;
  Date: string; // YYYY-MM-DD
  StartTime: string; // HH:mm
  EndTime: string; // HH:mm
  IsAvailable: boolean;
}

export interface InstructorNotice {
  NoticeID: string;
  TargetInstructorID: string; // 'ALL' or specific InstructorID
  SenderName: string;
  Title: string;
  Message: string;
  Priority: 'Normal' | 'Urgent';
  CreatedAt: string; // ISO timestamp
  SeenBy: Record<string, string>; // InstructorID -> ISO timestamp when marked seen
}

export interface PayrollAdjustment {
  AdjustmentID: string;
  InstructorID: string;
  Date: string; // YYYY-MM-DD
  HoursDelta: number; // e.g. +1.5 for training or mountain prep
  BonusEUR: number; // e.g. +30 for off-piste guiding surcharge
  Reason: string;
  CreatedAt: string;
}

export type SheetTableName =
  | 'Lessons_Schedule'
  | 'Instructors'
  | 'Clients'
  | 'Locations'
  | 'Availability'
  | 'Notices';

export interface SyncQueueItem {
  id: string;
  table: SheetTableName;
  action: 'upsert' | 'delete';
  recordId: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface AppSettings {
  mode: 'demo' | 'sheets';
  appsScriptUrl: string;
  weatherLiftUrl: string;
  weatherLiftLabel: string;
  resortName: string;
  activeInstructorId: string;
  simulateOffline: boolean;
  lastSyncedAt: string | null;
}

export interface SkiSchoolDatabaseState {
  lessons: Lesson[];
  instructors: Instructor[];
  clients: Client[];
  locations: MeetingLocation[];
  availability: AvailabilityBlock[];
  notices: InstructorNotice[];
  payrollAdjustments: PayrollAdjustment[];
}

export interface BookingValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
}

export interface AuthSession {
  role: UserRole;
  userId: string; // InstructorID (for both Instructor and Manager records)
  userName: string;
  signedInAt: string;
}

export interface FreeTimeGap {
  instructorId: string;
  date: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
}

