/**
 * Ski With Skis — Google Apps Script Backend Middleware (Code.gs)
 *
 * Paste this entire script into Extensions -> Apps Script inside a Google Sheet.
 * Deploy -> New deployment -> Web app -> Execute as: Me -> Who has access: Anyone.
 * Copy the Web App URL into Ski With Skis -> Sheets Sync & Setup.
 */

const SCHEMA = {
  Lessons_Schedule: [
    'LessonID',
    'Date',
    'StartTime',
    'EndTime',
    'InstructorID',
    'ClientID',
    'LocationID',
    'Status',
    'LessonType',
    'Notes',
    'SeriesID',
    'UpdatedAt',
    'ModifiedByManagerAt',
    'LastChangeSummary',
    'CheckedInAt',
    'PayrollApproved',
  ],
  Instructors: [
    'InstructorID',
    'Name',
    'Phone',
    'Email',
    'Role',
    'Languages',
    'Certifications',
    'ColorCode',
    'HourlyRateEUR',
  ],
  Clients: [
    'ClientID',
    'Name',
    'Phone',
    'WhatsApp',
    'Email',
    'SkillLevel',
    'AgeGroup',
    'EquipmentNotes',
    'GeneralNotes',
  ],
  Locations: [
    'LocationID',
    'Name',
    'ResortArea',
    'PinColor',
    'GPS_Coordinates',
    'Description',
  ],
  Availability: [
    'AvailID',
    'InstructorID',
    'Date',
    'StartTime',
    'EndTime',
    'IsAvailable',
  ],
  Notices: [
    'NoticeID',
    'TargetInstructorID',
    'SenderName',
    'Title',
    'Message',
    'Priority',
    'CreatedAt',
    'SeenBy',
  ],
};

const PRIMARY_KEYS = {
  Lessons_Schedule: 'LessonID',
  Instructors: 'InstructorID',
  Clients: 'ClientID',
  Locations: 'LocationID',
  Availability: 'AvailID',
  Notices: 'NoticeID',
};

function ensureAllSheets_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(SCHEMA).forEach(function (tabName) {
    let sheet = ss.getSheetByName(tabName);
    if (!sheet) {
      sheet = ss.insertSheet(tabName);
    }
    const headers = SCHEMA[tabName];
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.setFrozenRows(1);
    }
  });
  return ss;
}

function readSheetObjects_(sheet, headers) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  const rows = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  return rows
    .filter(function (row) {
      return row[0] !== '' && row[0] !== null;
    })
    .map(function (row) {
      const obj = {};
      headers.forEach(function (key, idx) {
        let val = row[idx];
        if (key === 'SkillLevel') {
          val = Number(val) || 1;
        } else if (key === 'IsAvailable') {
          val = val === true || String(val).toLowerCase() === 'true';
        } else if (val instanceof Date) {
          val = Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd');
        }
        obj[key] = val;
      });
      return obj;
    });
}

function jsonOutput_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function doGet(e) {
  try {
    const ss = ensureAllSheets_();
    const data = {};
    Object.keys(SCHEMA).forEach(function (tabName) {
      const sheet = ss.getSheetByName(tabName);
      data[tabName] = readSheetObjects_(sheet, SCHEMA[tabName]);
    });
    return jsonOutput_({
      ok: true,
      syncedAt: new Date().toISOString(),
      data: data,
    });
  } catch (err) {
    return jsonOutput_({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const body = JSON.parse(e.postData.contents);
    const ss = ensureAllSheets_();

    if (body.action === 'seedAll' && body.data) {
      Object.keys(SCHEMA).forEach(function (tabName) {
        const sheet = ss.getSheetByName(tabName);
        const headers = SCHEMA[tabName];
        const records = body.data[tabName] || [];
        sheet.clearContents();
        sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
        if (records.length > 0) {
          const rows = records.map(function (rec) {
            return headers.map(function (h) {
              return rec[h] !== undefined && rec[h] !== null ? rec[h] : '';
            });
          });
          sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
        }
      });
      return jsonOutput_({ ok: true, message: 'Seeded all 5 tabs.' });
    }

    if (body.action === 'batchSync' && Array.isArray(body.mutations)) {
      body.mutations.forEach(function (mutation) {
        const tabName = mutation.table;
        if (!SCHEMA[tabName]) return;
        const headers = SCHEMA[tabName];
        const pk = PRIMARY_KEYS[tabName];
        const sheet = ss.getSheetByName(tabName);
        const lastRow = sheet.getLastRow();
        const pkValues =
          lastRow >= 2
            ? sheet.getRange(2, 1, lastRow - 1, 1).getValues().map(function (r) {
                return String(r[0]);
              })
            : [];
        const targetId = String(mutation.recordId || (mutation.payload && mutation.payload[pk]) || '');
        const existingIndex = pkValues.indexOf(targetId);

        if (mutation.action === 'delete') {
          if (existingIndex !== -1) {
            sheet.deleteRow(existingIndex + 2);
          }
          return;
        }

        if (mutation.action === 'upsert' && mutation.payload) {
          const rowValues = headers.map(function (h) {
            const v = mutation.payload[h];
            return v !== undefined && v !== null ? v : '';
          });
          if (existingIndex !== -1) {
            sheet.getRange(existingIndex + 2, 1, 1, headers.length).setValues([rowValues]);
          } else {
            sheet.appendRow(rowValues);
          }
        }
      });

      return jsonOutput_({
        ok: true,
        processed: body.mutations.length,
        syncedAt: new Date().toISOString(),
      });
    }

    return jsonOutput_({ ok: false, error: 'Unsupported action.' });
  } catch (err) {
    return jsonOutput_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
