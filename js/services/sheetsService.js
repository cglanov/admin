import { SHEETS_CONFIG } from '../config/sheets.config.js';

export async function getSheetRows(
  spreadsheetId,
  tabName,
  endpoint = SHEETS_CONFIG.appsScriptEndpoint
) {
  const url = `${endpoint}?action=read&client=classroom&sheetId=${encodeURIComponent(spreadsheetId)}&tab=${encodeURIComponent(tabName)}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Error reading tab: ${tabName}`);
  return response.json();
}

export async function appendSheetRow(
  spreadsheetId,
  tabName,
  rowData,
  endpoint = SHEETS_CONFIG.appsScriptEndpoint
) {
  const response = await fetch(endpoint, {
    method: 'POST',
    body: JSON.stringify({
      action: 'append',
      client: 'classroom',
      sheetId: spreadsheetId,
      tab: tabName,
      data: rowData
    })
  });
  if (!response.ok) throw new Error(`Error writing to tab: ${tabName}`);
  return response.json();
}

export async function addStaffMember(
  spreadsheetId,
  staffData,
  endpoint = SHEETS_CONFIG.staffRoster.appsScriptEndpoint || SHEETS_CONFIG.appsScriptEndpoint
) {
  const response = await fetch(endpoint, {
    method: 'POST',
    body: JSON.stringify({
      action: 'addStaff',
      sheetId: spreadsheetId,
      staff: staffData
    })
  });
  if (!response.ok) throw new Error('Error adding new staff member.');
  return response.json();
}

export async function updateStaffMember(
  spreadsheetId,
  originalStaff,
  updatedStaff,
  endpoint = SHEETS_CONFIG.staffRoster.appsScriptEndpoint || SHEETS_CONFIG.appsScriptEndpoint
) {
  const response = await fetch(endpoint, {
    method: 'POST',
    body: JSON.stringify({
      action: 'updateStaff',
      sheetId: spreadsheetId,
      original: originalStaff,
      staff: updatedStaff
    })
  });
  if (!response.ok) throw new Error('Error updating staff member.');
  return response.json();
}

export async function deleteStaffMember(
  spreadsheetId,
  staffIdentifier,
  endpoint = SHEETS_CONFIG.staffRoster.appsScriptEndpoint || SHEETS_CONFIG.appsScriptEndpoint
) {
  const response = await fetch(endpoint, {
    method: 'POST',
    body: JSON.stringify({
      action: 'deleteStaff',
      sheetId: spreadsheetId,
      staff: staffIdentifier
    })
  });
  if (!response.ok) throw new Error('Error deleting staff member.');
  return response.json();
}

export async function getCalendarSchedule(
  endpoint = SHEETS_CONFIG.calendar.appsScriptEndpoint || SHEETS_CONFIG.appsScriptEndpoint
) {
  const url = `${endpoint}?action=getCalendar`;
  const response = await fetch(url);
  if (!response.ok) throw new Error('Error loading calendar schedule.');
  return response.json();
}

export async function saveCalendarSchedule(
  entries,
  endpoint = SHEETS_CONFIG.calendar.appsScriptEndpoint || SHEETS_CONFIG.appsScriptEndpoint,
  staffPdSchedule = []
) {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'saveCalendar',
      entries,
      staffPdSchedule
    })
  });
  if (!response.ok) throw new Error('Error saving calendar schedule.');
  return response.json();
}

export async function getConferenceData(
  endpoint = SHEETS_CONFIG.conferences.appsScriptEndpoint
) {
  const url = `${endpoint}?action=getAllData&_t=${Date.now()}`;
  const response = await fetch(url, { method: 'GET' });
  if (!response.ok) throw new Error('Error loading conference schedules.');
  return response.json();
}