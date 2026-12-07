import {
  SkiSchoolDatabaseState,
  SyncQueueItem,
} from '../types/skiSchool';

export interface SheetsSyncResponse {
  ok: boolean;
  message: string;
  data?: SkiSchoolDatabaseState;
  syncedCount?: number;
}

/**
 * Fetches all 5 Google Sheets tabs from the deployed Google Apps Script Web App.
 */
export async function pullFromGoogleSheets(appsScriptUrl: string): Promise<SheetsSyncResponse> {
  if (!appsScriptUrl.trim()) {
    return { ok: false, message: 'No Google Apps Script Web App URL configured.' };
  }

  try {
    const response = await fetch(`${appsScriptUrl.trim()}?action=pull`, {
      method: 'GET',
      cache: 'no-store',
    });

    if (!response.ok) {
      return { ok: false, message: `Google Sheets responded with HTTP ${response.status}.` };
    }

    const json = await response.json();
    if (!json.ok || !json.data) {
      return { ok: false, message: json.error || 'Invalid response payload from Apps Script.' };
    }

    return {
      ok: true,
      message: 'Pulled latest schedule from Google Sheets.',
      data: {
        lessons: Array.isArray(json.data.Lessons_Schedule) ? json.data.Lessons_Schedule : [],
        instructors: Array.isArray(json.data.Instructors) ? json.data.Instructors : [],
        clients: Array.isArray(json.data.Clients) ? json.data.Clients : [],
        locations: Array.isArray(json.data.Locations) ? json.data.Locations : [],
        availability: Array.isArray(json.data.Availability) ? json.data.Availability : [],
        notices: Array.isArray(json.data.Notices) ? json.data.Notices : [],
        payrollAdjustments: [],
      },
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Network error reaching Google Sheets.',
    };
  }
}

/**
 * Pushes queued offline mutations to the deployed Google Apps Script Web App.
 * Uses text/plain to bypass unnecessary CORS preflight on Google Apps Script endpoints.
 */
export async function pushQueueToGoogleSheets(
  appsScriptUrl: string,
  queue: SyncQueueItem[]
): Promise<SheetsSyncResponse> {
  if (!appsScriptUrl.trim()) {
    return { ok: false, message: 'No Google Apps Script Web App URL configured.' };
  }

  if (queue.length === 0) {
    return { ok: true, message: 'Already up to date.', syncedCount: 0 };
  }

  try {
    const response = await fetch(appsScriptUrl.trim(), {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        action: 'batchSync',
        mutations: queue,
      }),
    });

    if (!response.ok) {
      return { ok: false, message: `Google Sheets sync failed (HTTP ${response.status}).` };
    }

    const json = await response.json();
    if (!json.ok) {
      return { ok: false, message: json.error || 'Apps Script rejected batch sync.' };
    }

    return {
      ok: true,
      message: `Synced ${queue.length} change${queue.length === 1 ? '' : 's'} to Google Sheets.`,
      syncedCount: queue.length,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Network error syncing to Google Sheets.',
    };
  }
}

/**
 * Seeds an empty Google Sheet with the full current local dataset (including Demo Mode data).
 */
export async function seedGoogleSheet(
  appsScriptUrl: string,
  state: SkiSchoolDatabaseState
): Promise<SheetsSyncResponse> {
  if (!appsScriptUrl.trim()) {
    return { ok: false, message: 'No Google Apps Script Web App URL configured.' };
  }

  try {
    const response = await fetch(appsScriptUrl.trim(), {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        action: 'seedAll',
        data: {
          Lessons_Schedule: state.lessons,
          Instructors: state.instructors,
          Clients: state.clients,
          Locations: state.locations,
          Availability: state.availability,
          Notices: state.notices,
        },
      }),
    });

    if (!response.ok) {
      return { ok: false, message: `Seed failed with HTTP ${response.status}.` };
    }

    const json = await response.json();
    if (!json.ok) {
      return { ok: false, message: json.error || 'Apps Script rejected seed request.' };
    }

    return { ok: true, message: 'Uploaded all 5 tables to your Google Sheet.' };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Network error seeding Google Sheet.',
    };
  }
}
