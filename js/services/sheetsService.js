import { SHEETS_CONFIG } from '../config/sheets.config.js';

export async function getSheetRows(spreadsheetId, tabName) {
  const url = `${SHEETS_CONFIG.appsScriptEndpoint}?action=read&sheetId=${encodeURIComponent(spreadsheetId)}&tab=${encodeURIComponent(tabName)}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Error reading tab: ${tabName}`);
  return response.json();
}

export async function getSheetRows(spreadsheetId, tabName) {
  const url =
    `${SHEETS_CONFIG.appsScriptEndpoint}?action=read` +
    `&client=classroom` +
    `&sheetId=${encodeURIComponent(spreadsheetId)}` +
    `&tab=${encodeURIComponent(tabName)}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Error reading tab: ${tabName}`);
  return response.json();
}
