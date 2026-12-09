import { SHEETS_CONFIG } from '../config/sheets.config.js';

export async function getSheetRows(spreadsheetId, tabName) {
  const url = `${SHEETS_CONFIG.appsScriptEndpoint}?action=read&client=classroom&sheetId=${encodeURIComponent(spreadsheetId)}&tab=${encodeURIComponent(tabName)}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Error reading tab: ${tabName}`);
  return response.json();
}

export async function appendSheetRow(spreadsheetId, tabName, rowData) {
  const response = await fetch(SHEETS_CONFIG.appsScriptEndpoint, {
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

export async function appendSheetColumn(spreadsheetId, tabName, colData) {
  const response = await fetch(SHEETS_CONFIG.appsScriptEndpoint, {
    method: 'POST',
    body: JSON.stringify({
      action: 'appendColumn',
      client: 'classroom',
      sheetId: spreadsheetId,
      tab: tabName,
      data: colData
    })
  });
  if (!response.ok) throw new Error(`Error adding column to tab: ${tabName}`);
  return response.json();
}
