import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppSettings,
  AuthSession,
  AvailabilityBlock,
  Client,
  Instructor,
  InstructorNotice,
  Lesson,
  MeetingLocation,
  PayrollAdjustment,
  SheetTableName,
  SkiSchoolDatabaseState,
  SyncQueueItem,
  UserRole,
} from '../types/skiSchool';
import { createDemoSeedData, DEFAULT_APP_SETTINGS } from '../data/demoSeed';
import { loadPersistedBundle, resetToDemoSeed, savePersistedBundle } from '../services/db';
import { pullFromGoogleSheets, pushQueueToGoogleSheets, seedGoogleSheet } from '../services/sheetsSync';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export type SyncStatusKind = 'synced' | 'syncing' | 'offline-pending' | 'offline' | 'pending' | 'error';

interface ToastMessage {
  id: string;
  text: string;
  tone: 'neutral' | 'success' | 'warning' | 'error';
}

interface SkiSchoolContextValue {
  isHydrated: boolean;
  session: AuthSession | null;
  loginAs: (role: UserRole, instructor: Instructor) => void;
  logout: () => void;
  state: SkiSchoolDatabaseState;
  settings: AppSettings;
  queue: SyncQueueItem[];
  isEffectivelyOnline: boolean;
  syncStatus: SyncStatusKind;
  syncStatusLabel: string;
  syncError: string | null;
  toast: ToastMessage | null;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  upsertLesson: (lesson: Lesson, opts?: { byManager?: boolean; changeSummary?: string }) => void;
  upsertLessonsBatch: (lessons: Lesson[], opts?: { byManager?: boolean; changeSummary?: string }) => void;
  deleteLesson: (lessonId: string) => void;
  saveSessionNotes: (lessonId: string, lessonNotes: string, appendToClientProfile?: boolean) => void;
  upsertInstructor: (instructor: Instructor) => void;
  deleteInstructor: (instructorId: string) => void;
  upsertClient: (client: Client) => void;
  deleteClient: (clientId: string) => void;
  upsertLocation: (location: MeetingLocation) => void;
  deleteLocation: (locationId: string) => void;
  upsertAvailability: (block: AvailabilityBlock) => void;
  deleteAvailability: (availId: string) => void;
  replaceInstructorDayAvailability: (
    instructorId: string,
    date: string,
    windows: Array<{ StartTime: string; EndTime: string }>
  ) => void;
  replaceInstructorRangeAvailability: (
    instructorId: string,
    dates: string[],
    windows: Array<{ StartTime: string; EndTime: string }>
  ) => void;
  sendNotice: (input: {
    targetInstructorId: string;
    title: string;
    message: string;
    priority: 'Normal' | 'Urgent';
  }) => void;
  markNoticeSeen: (noticeId: string, instructorId: string) => void;
  deleteNotice: (noticeId: string) => void;
  togglePayrollApproval: (lessonId: string) => void;
  approveLessonsBatch: (lessonIds: string[], approved: boolean) => void;
  addPayrollAdjustment: (adj: Omit<PayrollAdjustment, 'AdjustmentID' | 'CreatedAt'>) => void;
  deletePayrollAdjustment: (adjustmentId: string) => void;
  syncNow: () => Promise<void>;
  pullSheets: () => Promise<void>;
  seedSheets: () => Promise<void>;
  resetDemoData: () => Promise<void>;
}

const SkiSchoolContext = createContext<SkiSchoolContextValue | null>(null);

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

export const SkiSchoolProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const browserOnline = useOnlineStatus();
  const [isHydrated, setIsHydrated] = useState(false);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [state, setState] = useState<SkiSchoolDatabaseState>(() => createDemoSeedData());
  const [queue, setQueue] = useState<SyncQueueItem[]>([]);
  const [settings, setSettings] = useState<AppSettings>({ ...DEFAULT_APP_SETTINGS });
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const isEffectivelyOnline = browserOnline && !settings.simulateOffline;

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'neutral') => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ id: makeId('TST'), text, tone });
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4200);
  }, []);

  // Hydrate from IndexedDB on boot
  useEffect(() => {
    let active = true;
    loadPersistedBundle().then((bundle) => {
      if (!active) return;
      const demoFallback = createDemoSeedData();
      // Backfill new fields gracefully for users with existing cached IndexedDB data
      const hydratedInstructors = bundle.state.instructors.map((inst) => {
        if (inst.HourlyRateEUR !== undefined) return inst;
        const match = demoFallback.instructors.find((d) => d.InstructorID === inst.InstructorID);
        return { ...inst, HourlyRateEUR: match?.HourlyRateEUR ?? (inst.Role === 'Manager' ? 0 : 55) };
      });
      setState({
        ...bundle.state,
        instructors: hydratedInstructors,
        notices: Array.isArray(bundle.state.notices) ? bundle.state.notices : demoFallback.notices,
        payrollAdjustments: Array.isArray(bundle.state.payrollAdjustments)
          ? bundle.state.payrollAdjustments
          : demoFallback.payrollAdjustments,
      });
      setQueue(bundle.queue || []);
      setSettings(bundle.settings);
      setSession(bundle.session ?? null);
      setIsHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist to IndexedDB whenever state, queue, settings, or session change after hydration
  useEffect(() => {
    if (!isHydrated) return;
    savePersistedBundle({ state, queue, settings, session });
  }, [isHydrated, state, queue, settings, session]);

  const loginAs = useCallback(
    (role: UserRole, instructor: Instructor) => {
      const nextSession: AuthSession = {
        role,
        userId: instructor.InstructorID,
        userName: instructor.Name,
        signedInAt: new Date().toISOString(),
      };
      setSession(nextSession);
      if (role === 'instructor') {
        setSettings((prev) => ({ ...prev, activeInstructorId: instructor.InstructorID }));
      }
      showToast(
        `Signed in as ${instructor.Name} (${role === 'manager' ? 'Manager' : 'Instructor'}).`,
        'success'
      );
    },
    [showToast]
  );

  const logout = useCallback(() => {
    setSession(null);
  }, []);

  const enqueueMutations = useCallback(
    (items: Array<{ table: SheetTableName; action: 'upsert' | 'delete'; recordId: string; payload: Record<string, unknown> }>) => {
      const now = new Date().toISOString();
      const newQueueItems: SyncQueueItem[] = items.map((item) => ({
        id: makeId('Q'),
        table: item.table,
        action: item.action,
        recordId: item.recordId,
        payload: item.payload,
        createdAt: now,
      }));
      setQueue((prev) => [...prev, ...newQueueItems]);
    },
    []
  );

  const syncNow = useCallback(async () => {
    if (!isEffectivelyOnline) {
      showToast('Offline — changes stay queued locally until signal returns.', 'warning');
      return;
    }

    setIsSyncing(true);
    setSyncError(null);

    try {
      if (settings.mode === 'demo' || !settings.appsScriptUrl.trim()) {
        // Simulate quick cloud flush in Demo Mode so instructors/managers experience real offline->sync recovery
        await new Promise((r) => setTimeout(r, 450));
        const flushedCount = queue.length;
        setQueue([]);
        setSettings((prev) => ({ ...prev, lastSyncedAt: new Date().toISOString() }));
        if (flushedCount > 0) {
          showToast(`Synced ${flushedCount} pending change${flushedCount === 1 ? '' : 's'} (Demo Mode).`, 'success');
        }
        return;
      }

      // Live Google Sheets sync via Apps Script Web App
      const pushRes = await pushQueueToGoogleSheets(settings.appsScriptUrl, queue);
      if (!pushRes.ok) {
        setSyncError(pushRes.message);
        showToast(pushRes.message, 'error');
        return;
      }

      setQueue([]);
      setSettings((prev) => ({ ...prev, lastSyncedAt: new Date().toISOString() }));
      showToast(pushRes.message, 'success');
    } finally {
      setIsSyncing(false);
    }
  }, [isEffectivelyOnline, queue, settings.appsScriptUrl, settings.mode, showToast]);

  // Automatic background sync when coming back online with queued offline edits
  useEffect(() => {
    if (!isHydrated) return;
    if (isEffectivelyOnline && queue.length > 0 && !isSyncing) {
      const timer = window.setTimeout(() => {
        syncNow();
      }, 650);
      return () => window.clearTimeout(timer);
    }
  }, [isHydrated, isEffectivelyOnline, queue.length, isSyncing, syncNow]);

  const pullSheets = useCallback(async () => {
    if (!isEffectivelyOnline) {
      showToast('Cannot pull from Google Sheets while offline.', 'warning');
      return;
    }
    if (!settings.appsScriptUrl.trim()) {
      showToast('Enter your Google Apps Script Web App URL first.', 'warning');
      return;
    }
    setIsSyncing(true);
    setSyncError(null);
    try {
      const res = await pullFromGoogleSheets(settings.appsScriptUrl);
      if (!res.ok || !res.data) {
        setSyncError(res.message);
        showToast(res.message, 'error');
        return;
      }
      setState(res.data);
      setSettings((prev) => ({
        ...prev,
        mode: 'sheets',
        lastSyncedAt: new Date().toISOString(),
      }));
      showToast('Pulled latest schedule and rosters from Google Sheets.', 'success');
    } finally {
      setIsSyncing(false);
    }
  }, [isEffectivelyOnline, settings.appsScriptUrl, showToast]);

  const seedSheets = useCallback(async () => {
    if (!isEffectivelyOnline) {
      showToast('Connect online to seed your Google Sheet.', 'warning');
      return;
    }
    if (!settings.appsScriptUrl.trim()) {
      showToast('Enter your Google Apps Script Web App URL first.', 'warning');
      return;
    }
    setIsSyncing(true);
    setSyncError(null);
    try {
      const res = await seedGoogleSheet(settings.appsScriptUrl, state);
      if (!res.ok) {
        setSyncError(res.message);
        showToast(res.message, 'error');
        return;
      }
      setQueue([]);
      setSettings((prev) => ({
        ...prev,
        mode: 'sheets',
        lastSyncedAt: new Date().toISOString(),
      }));
      showToast('Uploaded all 5 tables to your Google Sheet.', 'success');
    } finally {
      setIsSyncing(false);
    }
  }, [isEffectivelyOnline, settings.appsScriptUrl, state, showToast]);

  const resetDemoData = useCallback(async () => {
    const fresh = await resetToDemoSeed({
      weatherLiftUrl: settings.weatherLiftUrl,
      weatherLiftLabel: settings.weatherLiftLabel,
      resortName: settings.resortName,
    });
    setState(fresh.state);
    setQueue([]);
    setSettings(fresh.settings);
    setSyncError(null);
    showToast('Reset to pre-populated Ski With Ease Demo Mode.', 'success');
  }, [settings.resortName, settings.weatherLiftLabel, settings.weatherLiftUrl, showToast]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const upsertLesson = useCallback(
    (lesson: Lesson, opts?: { byManager?: boolean; changeSummary?: string }) => {
      const now = new Date().toISOString();
      const enriched: Lesson = {
        ...lesson,
        LessonID: lesson.LessonID || makeId('LES'),
        UpdatedAt: now,
        ...(opts?.byManager
          ? {
              ModifiedByManagerAt: now,
              LastChangeSummary: opts.changeSummary || lesson.LastChangeSummary || 'Updated by dispatch manager.',
            }
          : {}),
      };

      setState((prev) => {
        const exists = prev.lessons.some((l) => l.LessonID === enriched.LessonID);
        return {
          ...prev,
          lessons: exists
            ? prev.lessons.map((l) => (l.LessonID === enriched.LessonID ? enriched : l))
            : [...prev.lessons, enriched],
        };
      });

      enqueueMutations([
        {
          table: 'Lessons_Schedule',
          action: 'upsert',
          recordId: enriched.LessonID,
          payload: enriched as unknown as Record<string, unknown>,
        },
      ]);
    },
    [enqueueMutations]
  );

  const upsertLessonsBatch = useCallback(
    (lessons: Lesson[], opts?: { byManager?: boolean; changeSummary?: string }) => {
      const now = new Date().toISOString();
      const enrichedList: Lesson[] = lessons.map((lesson) => ({
        ...lesson,
        LessonID: lesson.LessonID || makeId('LES'),
        UpdatedAt: now,
        ...(opts?.byManager
          ? {
              ModifiedByManagerAt: now,
              LastChangeSummary: opts.changeSummary || lesson.LastChangeSummary || 'Updated by dispatch manager.',
            }
          : {}),
      }));

      setState((prev) => {
        const map = new Map(prev.lessons.map((l) => [l.LessonID, l]));
        enrichedList.forEach((l) => map.set(l.LessonID, l));
        return { ...prev, lessons: Array.from(map.values()) };
      });

      enqueueMutations(
        enrichedList.map((l) => ({
          table: 'Lessons_Schedule' as const,
          action: 'upsert' as const,
          recordId: l.LessonID,
          payload: l as unknown as Record<string, unknown>,
        }))
      );
    },
    [enqueueMutations]
  );

  const deleteLesson = useCallback(
    (lessonId: string) => {
      setState((prev) => ({
        ...prev,
        lessons: prev.lessons.filter((l) => l.LessonID !== lessonId),
      }));
      enqueueMutations([
        {
          table: 'Lessons_Schedule',
          action: 'delete',
          recordId: lessonId,
          payload: { LessonID: lessonId },
        },
      ]);
      showToast('Lesson removed from schedule.', 'neutral');
    },
    [enqueueMutations, showToast]
  );

  const saveSessionNotes = useCallback(
    (lessonId: string, lessonNotes: string, appendToClientProfile = true) => {
      const target = state.lessons.find((l) => l.LessonID === lessonId);
      if (!target) return;

      const updatedLesson: Lesson = {
        ...target,
        Notes: lessonNotes,
        UpdatedAt: new Date().toISOString(),
      };

      const mutations: Array<{
        table: SheetTableName;
        action: 'upsert' | 'delete';
        recordId: string;
        payload: Record<string, unknown>;
      }> = [
        {
          table: 'Lessons_Schedule',
          action: 'upsert',
          recordId: updatedLesson.LessonID,
          payload: updatedLesson as unknown as Record<string, unknown>,
        },
      ];

      let updatedClient: Client | null = null;
      if (appendToClientProfile && lessonNotes.trim()) {
        const client = state.clients.find((c) => c.ClientID === target.ClientID);
        if (client) {
          const stamp = `[${target.Date}]`;
          const noteLine = `${stamp} ${lessonNotes.trim()}`;
          const alreadyHas = client.GeneralNotes.includes(lessonNotes.trim());
          if (!alreadyHas) {
            updatedClient = {
              ...client,
              GeneralNotes: client.GeneralNotes
                ? `${client.GeneralNotes}\n${noteLine}`
                : noteLine,
            };
            mutations.push({
              table: 'Clients',
              action: 'upsert',
              recordId: updatedClient.ClientID,
              payload: updatedClient as unknown as Record<string, unknown>,
            });
          }
        }
      }

      setState((prev) => ({
        ...prev,
        lessons: prev.lessons.map((l) => (l.LessonID === lessonId ? updatedLesson : l)),
        clients: updatedClient
          ? prev.clients.map((c) => (c.ClientID === updatedClient!.ClientID ? updatedClient! : c))
          : prev.clients,
      }));

      enqueueMutations(mutations);
      showToast(
        isEffectivelyOnline
          ? 'Session notes saved & queued for sync.'
          : 'Saved offline — notes will sync automatically when signal returns.',
        isEffectivelyOnline ? 'success' : 'warning'
      );
    },
    [enqueueMutations, isEffectivelyOnline, showToast, state.clients, state.lessons]
  );

  const upsertInstructor = useCallback(
    (instructor: Instructor) => {
      const item: Instructor = {
        ...instructor,
        InstructorID: instructor.InstructorID || makeId('INS'),
      };
      setState((prev) => {
        const exists = prev.instructors.some((i) => i.InstructorID === item.InstructorID);
        return {
          ...prev,
          instructors: exists
            ? prev.instructors.map((i) => (i.InstructorID === item.InstructorID ? item : i))
            : [...prev.instructors, item],
        };
      });
      enqueueMutations([
        {
          table: 'Instructors',
          action: 'upsert',
          recordId: item.InstructorID,
          payload: item as unknown as Record<string, unknown>,
        },
      ]);
    },
    [enqueueMutations]
  );

  const deleteInstructor = useCallback(
    (instructorId: string) => {
      setState((prev) => ({
        ...prev,
        instructors: prev.instructors.filter((i) => i.InstructorID !== instructorId),
      }));
      enqueueMutations([
        {
          table: 'Instructors',
          action: 'delete',
          recordId: instructorId,
          payload: { InstructorID: instructorId },
        },
      ]);
    },
    [enqueueMutations]
  );

  const upsertClient = useCallback(
    (client: Client) => {
      const item: Client = {
        ...client,
        ClientID: client.ClientID || makeId('CLI'),
      };
      setState((prev) => {
        const exists = prev.clients.some((c) => c.ClientID === item.ClientID);
        return {
          ...prev,
          clients: exists
            ? prev.clients.map((c) => (c.ClientID === item.ClientID ? item : c))
            : [...prev.clients, item],
        };
      });
      enqueueMutations([
        {
          table: 'Clients',
          action: 'upsert',
          recordId: item.ClientID,
          payload: item as unknown as Record<string, unknown>,
        },
      ]);
    },
    [enqueueMutations]
  );

  const deleteClient = useCallback(
    (clientId: string) => {
      setState((prev) => ({
        ...prev,
        clients: prev.clients.filter((c) => c.ClientID !== clientId),
      }));
      enqueueMutations([
        {
          table: 'Clients',
          action: 'delete',
          recordId: clientId,
          payload: { ClientID: clientId },
        },
      ]);
    },
    [enqueueMutations]
  );

  const upsertLocation = useCallback(
    (location: MeetingLocation) => {
      const item: MeetingLocation = {
        ...location,
        LocationID: location.LocationID || makeId('LOC'),
      };
      setState((prev) => {
        const exists = prev.locations.some((l) => l.LocationID === item.LocationID);
        return {
          ...prev,
          locations: exists
            ? prev.locations.map((l) => (l.LocationID === item.LocationID ? item : l))
            : [...prev.locations, item],
        };
      });
      enqueueMutations([
        {
          table: 'Locations',
          action: 'upsert',
          recordId: item.LocationID,
          payload: item as unknown as Record<string, unknown>,
        },
      ]);
    },
    [enqueueMutations]
  );

  const deleteLocation = useCallback(
    (locationId: string) => {
      setState((prev) => ({
        ...prev,
        locations: prev.locations.filter((l) => l.LocationID !== locationId),
      }));
      enqueueMutations([
        {
          table: 'Locations',
          action: 'delete',
          recordId: locationId,
          payload: { LocationID: locationId },
        },
      ]);
    },
    [enqueueMutations]
  );

  const upsertAvailability = useCallback(
    (block: AvailabilityBlock) => {
      const item: AvailabilityBlock = {
        ...block,
        AvailID: block.AvailID || makeId('AVL'),
      };
      setState((prev) => {
        const exists = prev.availability.some((a) => a.AvailID === item.AvailID);
        return {
          ...prev,
          availability: exists
            ? prev.availability.map((a) => (a.AvailID === item.AvailID ? item : a))
            : [...prev.availability, item],
        };
      });
      enqueueMutations([
        {
          table: 'Availability',
          action: 'upsert',
          recordId: item.AvailID,
          payload: item as unknown as Record<string, unknown>,
        },
      ]);
    },
    [enqueueMutations]
  );

  const deleteAvailability = useCallback(
    (availId: string) => {
      setState((prev) => ({
        ...prev,
        availability: prev.availability.filter((a) => a.AvailID !== availId),
      }));
      enqueueMutations([
        {
          table: 'Availability',
          action: 'delete',
          recordId: availId,
          payload: { AvailID: availId },
        },
      ]);
    },
    [enqueueMutations]
  );

  const replaceInstructorDayAvailability = useCallback(
    (instructorId: string, date: string, windows: Array<{ StartTime: string; EndTime: string }>) => {
      const oldBlocks = state.availability.filter(
        (a) => a.InstructorID === instructorId && a.Date === date
      );
      const newBlocks: AvailabilityBlock[] = windows.map((w) => ({
        AvailID: makeId('AVL'),
        InstructorID: instructorId,
        Date: date,
        StartTime: w.StartTime,
        EndTime: w.EndTime,
        IsAvailable: true,
      }));

      setState((prev) => ({
        ...prev,
        availability: [
          ...prev.availability.filter((a) => !(a.InstructorID === instructorId && a.Date === date)),
          ...newBlocks,
        ],
      }));

      enqueueMutations([
        ...oldBlocks.map((b) => ({
          table: 'Availability' as const,
          action: 'delete' as const,
          recordId: b.AvailID,
          payload: { AvailID: b.AvailID },
        })),
        ...newBlocks.map((b) => ({
          table: 'Availability' as const,
          action: 'upsert' as const,
          recordId: b.AvailID,
          payload: b as unknown as Record<string, unknown>,
        })),
      ]);
    },
    [enqueueMutations, state.availability]
  );

  const replaceInstructorRangeAvailability = useCallback(
    (
      instructorId: string,
      dates: string[],
      windows: Array<{ StartTime: string; EndTime: string }>
    ) => {
      if (dates.length === 0) return;
      const dateSet = new Set(dates);
      const oldBlocks = state.availability.filter(
        (a) => a.InstructorID === instructorId && dateSet.has(a.Date)
      );
      const newBlocks: AvailabilityBlock[] = [];
      dates.forEach((d) => {
        windows.forEach((w) => {
          newBlocks.push({
            AvailID: makeId('AVL'),
            InstructorID: instructorId,
            Date: d,
            StartTime: w.StartTime,
            EndTime: w.EndTime,
            IsAvailable: true,
          });
        });
      });

      setState((prev) => ({
        ...prev,
        availability: [
          ...prev.availability.filter(
            (a) => !(a.InstructorID === instructorId && dateSet.has(a.Date))
          ),
          ...newBlocks,
        ],
      }));

      enqueueMutations([
        ...oldBlocks.map((b) => ({
          table: 'Availability' as const,
          action: 'delete' as const,
          recordId: b.AvailID,
          payload: { AvailID: b.AvailID },
        })),
        ...newBlocks.map((b) => ({
          table: 'Availability' as const,
          action: 'upsert' as const,
          recordId: b.AvailID,
          payload: b as unknown as Record<string, unknown>,
        })),
      ]);
    },
    [enqueueMutations, state.availability]
  );

  const sendNotice = useCallback(
    (input: {
      targetInstructorId: string;
      title: string;
      message: string;
      priority: 'Normal' | 'Urgent';
    }) => {
      const notice: InstructorNotice = {
        NoticeID: makeId('NTC'),
        TargetInstructorID: input.targetInstructorId,
        SenderName: session?.userName || 'Dispatch Manager',
        Title: input.title.trim(),
        Message: input.message.trim(),
        Priority: input.priority,
        CreatedAt: new Date().toISOString(),
        SeenBy: {},
      };
      setState((prev) => ({
        ...prev,
        notices: [notice, ...(prev.notices || [])],
      }));
      enqueueMutations([
        {
          table: 'Notices',
          action: 'upsert',
          recordId: notice.NoticeID,
          payload: { ...notice, SeenBy: JSON.stringify(notice.SeenBy) },
        },
      ]);
      showToast('Notice sent to instructor(s).', 'success');
    },
    [enqueueMutations, session?.userName, showToast]
  );

  const markNoticeSeen = useCallback(
    (noticeId: string, instructorId: string) => {
      const seenAt = new Date().toISOString();
      let updatedNotice: InstructorNotice | null = null;
      setState((prev) => ({
        ...prev,
        notices: (prev.notices || []).map((n) => {
          if (n.NoticeID !== noticeId) return n;
          updatedNotice = {
            ...n,
            SeenBy: { ...n.SeenBy, [instructorId]: seenAt },
          };
          return updatedNotice;
        }),
      }));
      if (updatedNotice) {
        const nObj = updatedNotice as InstructorNotice;
        enqueueMutations([
          {
            table: 'Notices',
            action: 'upsert',
            recordId: nObj.NoticeID,
            payload: { ...nObj, SeenBy: JSON.stringify(nObj.SeenBy) },
          },
        ]);
      }
      showToast('Marked as seen.', 'success');
    },
    [enqueueMutations, showToast]
  );

  const deleteNotice = useCallback(
    (noticeId: string) => {
      setState((prev) => ({
        ...prev,
        notices: (prev.notices || []).filter((n) => n.NoticeID !== noticeId),
      }));
      enqueueMutations([
        {
          table: 'Notices',
          action: 'delete',
          recordId: noticeId,
          payload: { NoticeID: noticeId },
        },
      ]);
    },
    [enqueueMutations]
  );

  const togglePayrollApproval = useCallback(
    (lessonId: string) => {
      const target = state.lessons.find((l) => l.LessonID === lessonId);
      if (!target) return;
      const updated: Lesson = {
        ...target,
        PayrollApproved: !target.PayrollApproved,
        UpdatedAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        lessons: prev.lessons.map((l) => (l.LessonID === lessonId ? updated : l)),
      }));
      enqueueMutations([
        {
          table: 'Lessons_Schedule',
          action: 'upsert',
          recordId: updated.LessonID,
          payload: updated as unknown as Record<string, unknown>,
        },
      ]);
    },
    [enqueueMutations, state.lessons]
  );

  const approveLessonsBatch = useCallback(
    (lessonIds: string[], approved: boolean) => {
      const idSet = new Set(lessonIds);
      const now = new Date().toISOString();
      const updatedList: Lesson[] = [];
      setState((prev) => ({
        ...prev,
        lessons: prev.lessons.map((l) => {
          if (!idSet.has(l.LessonID)) return l;
          const next = { ...l, PayrollApproved: approved, UpdatedAt: now };
          updatedList.push(next);
          return next;
        }),
      }));
      if (updatedList.length > 0) {
        enqueueMutations(
          updatedList.map((l) => ({
            table: 'Lessons_Schedule' as const,
            action: 'upsert' as const,
            recordId: l.LessonID,
            payload: l as unknown as Record<string, unknown>,
          }))
        );
      }
      showToast(
        approved
          ? `Approved ${lessonIds.length} lessons for payroll.`
          : `Unapproved ${lessonIds.length} lessons.`,
        'success'
      );
    },
    [enqueueMutations, showToast]
  );

  const addPayrollAdjustment = useCallback(
    (adj: Omit<PayrollAdjustment, 'AdjustmentID' | 'CreatedAt'>) => {
      const item: PayrollAdjustment = {
        ...adj,
        AdjustmentID: makeId('ADJ'),
        CreatedAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        payrollAdjustments: [item, ...(prev.payrollAdjustments || [])],
      }));
      showToast('Added payroll adjustment.', 'success');
    },
    [showToast]
  );

  const deletePayrollAdjustment = useCallback((adjustmentId: string) => {
    setState((prev) => ({
      ...prev,
      payrollAdjustments: (prev.payrollAdjustments || []).filter(
        (a) => a.AdjustmentID !== adjustmentId
      ),
    }));
  }, []);

  const syncStatus: SyncStatusKind = useMemo(() => {
    if (isSyncing) return 'syncing';
    if (!isEffectivelyOnline && queue.length > 0) return 'offline-pending';
    if (!isEffectivelyOnline) return 'offline';
    if (syncError) return 'error';
    if (queue.length > 0) return 'pending';
    return 'synced';
  }, [isEffectivelyOnline, isSyncing, queue.length, syncError]);

  const syncStatusLabel = useMemo(() => {
    const modePrefix = settings.mode === 'demo' ? 'Demo' : 'Sheets';
    switch (syncStatus) {
      case 'syncing':
        return 'Syncing...';
      case 'offline-pending':
        return `Offline · ${queue.length} Pending`;
      case 'offline':
        return 'Offline · Cached';
      case 'pending':
        return `${queue.length} Pending Sync`;
      case 'error':
        return 'Sync Error';
      case 'synced':
      default:
        return `${modePrefix} · Synced`;
    }
  }, [queue.length, settings.mode, syncStatus]);

  const value = useMemo<SkiSchoolContextValue>(
    () => ({
      isHydrated,
      session,
      loginAs,
      logout,
      state,
      settings,
      queue,
      isEffectivelyOnline,
      syncStatus,
      syncStatusLabel,
      syncError,
      toast,
      showToast,
      updateSettings,
      upsertLesson,
      upsertLessonsBatch,
      deleteLesson,
      saveSessionNotes,
      upsertInstructor,
      deleteInstructor,
      upsertClient,
      deleteClient,
      upsertLocation,
      deleteLocation,
      upsertAvailability,
      deleteAvailability,
      replaceInstructorDayAvailability,
      replaceInstructorRangeAvailability,
      sendNotice,
      markNoticeSeen,
      deleteNotice,
      togglePayrollApproval,
      approveLessonsBatch,
      addPayrollAdjustment,
      deletePayrollAdjustment,
      syncNow,
      pullSheets,
      seedSheets,
      resetDemoData,
    }),
    [
      isHydrated,
      session,
      loginAs,
      logout,
      state,
      settings,
      queue,
      isEffectivelyOnline,
      syncStatus,
      syncStatusLabel,
      syncError,
      toast,
      showToast,
      updateSettings,
      upsertLesson,
      upsertLessonsBatch,
      deleteLesson,
      saveSessionNotes,
      upsertInstructor,
      deleteInstructor,
      upsertClient,
      deleteClient,
      upsertLocation,
      deleteLocation,
      upsertAvailability,
      deleteAvailability,
      replaceInstructorDayAvailability,
      replaceInstructorRangeAvailability,
      sendNotice,
      markNoticeSeen,
      deleteNotice,
      togglePayrollApproval,
      approveLessonsBatch,
      addPayrollAdjustment,
      deletePayrollAdjustment,
      syncNow,
      pullSheets,
      seedSheets,
      resetDemoData,
    ]
  );

  return <SkiSchoolContext.Provider value={value}>{children}</SkiSchoolContext.Provider>;
};

export function useSkiSchool(): SkiSchoolContextValue {
  const ctx = useContext(SkiSchoolContext);
  if (!ctx) throw new Error('useSkiSchool must be used inside SkiSchoolProvider');
  return ctx;
}
