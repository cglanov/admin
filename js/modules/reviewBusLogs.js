import { SHEETS_CONFIG } from '../config/sheets.config.js';
import { getSheetRows } from '../services/sheetsService.js';

const STYLE_ID = 'review-bus-logs-styles';

// Schedule thresholds (in seconds since midnight)
const HALF_DAY_CUTOFF_SECONDS = 14 * 3600;             // 2:00 PM
const HALF_DAY_DISMISSAL_SECONDS = 12 * 3600 + 5 * 60; // 12:05 PM
const FULL_DAY_DISMISSAL_SECONDS = 15 * 3600 + 5 * 60; // 3:05 PM

const BUS_PALETTE = [
  '#0969da', '#d1242f', '#1a7f37', '#8250df', '#bc4c00',
  '#0e8a8a', '#bf3989', '#6e7781', '#218bff', '#e5534b',
  '#2da44e', '#a475f9', '#d4a72c', '#1b7c83', '#db61a2',
  '#4c2889', '#9a6700', '#0a3069', '#82071e', '#116329'
];

/* -------------------------------------------------------------------------- */
/*  Scoped Styles                                                             */
/* -------------------------------------------------------------------------- */

function injectStyles() {
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .rbl-module {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
    }

    .rbl-header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
    }

    .rbl-header-title-wrap {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.65rem;
    }

    .rbl-header h2 {
      font-size: 1.35rem;
      font-weight: 700;
      color: var(--text-main);
    }

    .rbl-mode-badge {
      display: inline-flex;
      align-items: center;
      padding: 0.2rem 0.65rem;
      border-radius: 999px;
      font-size: 0.78rem;
      font-weight: 600;
      border: 1px solid #b6e3ff;
      background: #ddf4ff;
      color: #0969da;
    }

    .rbl-mode-badge.is-half-day {
      border-color: #f4c67a;
      background: #fff8c5;
      color: #9a6700;
    }

    .rbl-header-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.55rem;
    }

    .rbl-mode-toggle.is-half-day {
      background: #9a6700;
      border-color: #9a6700;
      color: #ffffff;
    }

    .rbl-mode-toggle.is-half-day:hover {
      background: #7d5300;
      border-color: #7d5300;
    }

    .rbl-tabs {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      border-bottom: 1px solid var(--border);
      padding-bottom: 0.75rem;
    }

    .rbl-tab-btn {
      padding: 0.5rem 1rem;
      font-size: 0.92rem;
      font-weight: 600;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text-main);
      cursor: pointer;
      transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
    }

    .rbl-tab-btn:hover {
      background: var(--bg);
      border-color: var(--accent);
    }

    .rbl-tab-btn.is-active {
      background: var(--accent);
      border-color: var(--accent);
      color: #ffffff;
    }

    .rbl-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      box-shadow: var(--shadow);
      padding: 1.25rem;
    }

    .rbl-stats-row {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
      gap: 0.9rem;
    }

    .rbl-stat-box {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 0.9rem 1.1rem;
      box-shadow: var(--shadow);
    }

    .rbl-stat-label {
      font-size: 0.78rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--text-muted);
    }

    .rbl-stat-value {
      font-size: 1.45rem;
      font-weight: 700;
      color: var(--text-main);
      margin-top: 0.15rem;
    }

    .rbl-toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      margin-bottom: 1rem;
    }

    .rbl-control-group {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }

    .rbl-label {
      font-size: 0.88rem;
      font-weight: 600;
      color: var(--text-main);
    }

    .rbl-input,
    .rbl-select {
      padding: 0.45rem 0.7rem;
      font-size: 0.9rem;
      font-family: inherit;
      color: var(--text-main);
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 8px;
    }

    .rbl-input:focus,
    .rbl-select:focus {
      outline: 2px solid rgba(9, 105, 218, 0.25);
      border-color: var(--accent);
    }

    .rbl-table-wrap {
      overflow-x: auto;
    }

    .rbl-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.92rem;
    }

    .rbl-table th,
    .rbl-table td {
      padding: 0.7rem 0.85rem;
      text-align: left;
      border-bottom: 1px solid var(--border);
      white-space: nowrap;
    }

    .rbl-table th {
      font-size: 0.8rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      color: var(--text-muted);
      background: var(--bg);
      user-select: none;
    }

    .rbl-table th.is-sortable {
      cursor: pointer;
    }

    .rbl-table th.is-sortable:hover {
      color: var(--accent);
    }

    .rbl-table tbody tr.is-clickable {
      cursor: pointer;
      transition: background 0.12s ease;
    }

    .rbl-table tbody tr.is-clickable:hover {
      background: #f0f6fc;
    }

    .rbl-bus-badge {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      font-weight: 700;
      color: var(--accent);
    }

    .rbl-swatch {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      display: inline-block;
      flex-shrink: 0;
    }

    .rbl-muted {
      color: var(--text-muted);
      font-size: 0.84rem;
    }

    .rbl-rank-pill {
      display: inline-block;
      padding: 0.15rem 0.55rem;
      border-radius: 999px;
      background: var(--bg);
      border: 1px solid var(--border);
      font-weight: 600;
      font-size: 0.84rem;
      color: var(--text-main);
    }

    /* Bus Detail Modal */
    .rbl-modal {
      max-width: 700px;
      width: 92%;
      max-height: 85vh;
      overflow: hidden;
    }

    .rbl-modal-inner {
      display: flex;
      flex-direction: column;
      max-height: 85vh;
    }

    .rbl-modal-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      padding: 1.1rem 1.4rem;
      border-bottom: 1px solid var(--border);
      background: var(--bg);
    }

    .rbl-modal-title {
      display: flex;
      align-items: center;
      gap: 0.6rem;
      font-size: 1.15rem;
      font-weight: 700;
    }

    .rbl-close-x {
      background: transparent;
      border: none;
      font-size: 1.5rem;
      line-height: 1;
      color: var(--text-muted);
      cursor: pointer;
      padding: 0.15rem 0.4rem;
      border-radius: 6px;
    }

    .rbl-close-x:hover {
      background: var(--border);
      color: var(--text-main);
    }

    .rbl-modal-summary {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
      gap: 0.65rem;
      padding: 0.9rem 1.4rem;
      border-bottom: 1px solid var(--border);
      background: var(--surface);
    }

    .rbl-modal-stat-label {
      font-size: 0.72rem;
      text-transform: uppercase;
      color: var(--text-muted);
      font-weight: 600;
    }

    .rbl-modal-stat-val {
      font-size: 0.95rem;
      font-weight: 700;
      color: var(--text-main);
    }

    .rbl-modal-body {
      padding: 1rem 1.4rem 1.4rem;
      overflow-y: auto;
    }

    /* Graph View */
    .rbl-graph-layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 230px;
      gap: 1.25rem;
      align-items: start;
    }

    @media (max-width: 820px) {
      .rbl-graph-layout {
        grid-template-columns: 1fr;
      }
    }

    .rbl-chart-stage {
      position: relative;
      width: 100%;
      min-height: 400px;
      border: 1px solid var(--border);
      border-radius: 10px;
      background: #ffffff;
      padding: 0.5rem;
      overflow: hidden;
    }

    .rbl-chart-svg {
      display: block;
      width: 100%;
      height: auto;
    }

    .rbl-chart-point {
      cursor: pointer;
      transition: r 0.12s ease;
    }

    .rbl-tooltip {
      position: absolute;
      pointer-events: none;
      background: rgba(31, 35, 40, 0.94);
      color: #ffffff;
      padding: 0.55rem 0.75rem;
      border-radius: 8px;
      font-size: 0.82rem;
      line-height: 1.4;
      box-shadow: 0 6px 18px rgba(0, 0, 0, 0.2);
      z-index: 10;
      max-width: 260px;
      white-space: nowrap;
    }

    .rbl-bus-filter-panel {
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 0.85rem;
      background: var(--bg);
      display: flex;
      flex-direction: column;
      gap: 0.65rem;
    }

    .rbl-bus-filter-actions {
      display: flex;
      gap: 0.4rem;
    }

    .rbl-mini-btn {
      flex: 1;
      padding: 0.35rem 0.5rem;
      font-size: 0.78rem;
      font-weight: 600;
      border-radius: 6px;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text-main);
      cursor: pointer;
    }

    .rbl-mini-btn:hover {
      border-color: var(--accent);
      color: var(--accent);
    }

    .rbl-bus-checklist {
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
      max-height: 360px;
      overflow-y: auto;
      padding-right: 0.25rem;
    }

    .rbl-bus-check-item {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      font-size: 0.88rem;
      padding: 0.25rem 0.35rem;
      border-radius: 6px;
      cursor: pointer;
      user-select: none;
    }

    .rbl-bus-check-item:hover {
      background: rgba(9, 105, 218, 0.07);
    }

    .rbl-empty {
      padding: 2.25rem 1rem;
      text-align: center;
      color: var(--text-muted);
      font-size: 0.95rem;
    }

    .rbl-diag {
      margin-top: 0.75rem;
      padding: 0.75rem;
      background: var(--bg);
      border: 1px solid var(--border);
      border-radius: 8px;
      text-align: left;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 0.78rem;
      overflow-x: auto;
      color: var(--text-main);
    }
  `;
  document.head.appendChild(style);
}

/* -------------------------------------------------------------------------- */
/*  Formatting & Utility Helpers                                              */
/* -------------------------------------------------------------------------- */

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getBusColor(index) {
  if (index < BUS_PALETTE.length) return BUS_PALETTE[index];
  const hue = (index * 137.508) % 360;
  return `hsl(${Math.round(hue)}, 65%, 42%)`;
}

function formatOrdinal(n) {
  const num = Math.round(n);
  const mod100 = num % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${num}th`;
  switch (num % 10) {
    case 1: return `${num}st`;
    case 2: return `${num}nd`;
    case 3: return `${num}rd`;
    default: return `${num}th`;
  }
}

function formatTime(totalSeconds) {
  const sec = Math.max(0, Math.round(totalSeconds));
  const hours24 = Math.floor(sec / 3600) % 24;
  const minutes = Math.floor((sec % 3600) / 60);
  const seconds = sec % 60;
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 || 12;
  return `${hours12}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')} ${period}`;
}

function formatShortTime(totalSeconds) {
  const sec = Math.max(0, Math.round(totalSeconds));
  const hours24 = Math.floor(sec / 3600) % 24;
  const minutes = Math.floor((sec % 3600) / 60);
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 || 12;
  return `${hours12}:${String(minutes).padStart(2, '0')} ${period}`;
}

function formatDurationOffset(deltaSeconds) {
  const s = Math.max(0, Math.round(deltaSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  if (mins === 0 && secs === 0) return 'First';
  return `+${mins}m ${String(secs).padStart(2, '0')}s`;
}

/**
 * Determines whether an arrival falls on a half day (before 2:00 PM, dismissal 12:05 PM)
 * or a full day (at/after 2:00 PM, dismissal 3:05 PM) and returns the offset in seconds.
 */
function getDismissalInfo(timeSeconds) {
  const isHalfDay = timeSeconds < HALF_DAY_CUTOFF_SECONDS;
  const dismissalSeconds = isHalfDay
    ? HALF_DAY_DISMISSAL_SECONDS
    : FULL_DAY_DISMISSAL_SECONDS;
  return {
    isHalfDay,
    dismissalSeconds,
    offsetSeconds: timeSeconds - dismissalSeconds
  };
}

/**
 * Formats an offset in seconds relative to dismissal as minutes after (or before) dismissal.
 */
function formatDismissalOffset(offsetSeconds) {
  const mins = Math.round(offsetSeconds / 60);
  if (mins < 0) {
    return `${Math.abs(mins)} min before dismissal`;
  }
  return `${mins} min after dismissal`;
}

function naturalCompare(a, b) {
  return String(a).localeCompare(String(b), undefined, {
    numeric: true,
    sensitivity: 'base'
  });
}

function normKey(key) {
  return String(key ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

/* -------------------------------------------------------------------------- */
/*  Data Parsing (Col A: Date, Col B: Time, Col C: Bus Name)                  */
/* -------------------------------------------------------------------------- */

/**
 * Strips everything from the first '-' onward, trims whitespace, and ignores
 * any entry starting with 'AC' (case-insensitive).
 */
function cleanBusName(rawName) {
  if (rawName === null || rawName === undefined) return null;
  const trimmed = String(rawName).trim();
  if (!trimmed) return null;
  if (trimmed.toUpperCase().startsWith('AC')) return null;

  const dashIndex = trimmed.search(/[-–—]/);
  const baseName = (dashIndex >= 0 ? trimmed.slice(0, dashIndex) : trimmed).trim();
  if (!baseName) return null;
  if (baseName.toUpperCase().startsWith('AC')) return null;

  return baseName;
}

function parseDateValue(rawDate) {
  if (rawDate === null || rawDate === undefined || rawDate === '') return null;

  let year;
  let month;
  let day;

  if (rawDate instanceof Date && !Number.isNaN(rawDate.getTime())) {
    year = rawDate.getFullYear();
    month = rawDate.getMonth() + 1;
    day = rawDate.getDate();
  } else if (typeof rawDate === 'number' && !Number.isNaN(rawDate) && rawDate > 1) {
    // Google Sheets / Excel serial date (days since 1899-12-30)
    const utcMs = Date.UTC(1899, 11, 30) + Math.floor(rawDate) * 86400000;
    const d = new Date(utcMs);
    year = d.getUTCFullYear();
    month = d.getUTCMonth() + 1;
    day = d.getUTCDate();
  } else {
    const str = String(rawDate).replace(/[\u202F\u00A0]/g, ' ').trim();
    if (!str) return null;

    // Exact YYYY-MM-DD (avoid UTC midnight shifting back a day)
    const isoDateOnly = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    // M/D/YYYY or M-D-YYYY (with optional time following)
    const usDate = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})(?:\s+.*)?$/);

    if (isoDateOnly) {
      year = Number(isoDateOnly[1]);
      month = Number(isoDateOnly[2]);
      day = Number(isoDateOnly[3]);
    } else if (usDate) {
      month = Number(usDate[1]);
      day = Number(usDate[2]);
      year = Number(usDate[3]);
      if (year < 100) year += 2000;
    } else {
      const parsed = new Date(str);
      if (Number.isNaN(parsed.getTime())) return null;
      year = parsed.getFullYear();
      month = parsed.getMonth() + 1;
      day = parsed.getDate();
    }
  }

  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null;

  const key = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const display = `${month}/${day}/${year}`;
  return { key, display };
}

function parseTimeSeconds(rawTime) {
  if (rawTime === null || rawTime === undefined || rawTime === '') return null;

  // Fractional Google Sheets day serial (0 <= n < 1, or serial with time fraction)
  if (typeof rawTime === 'number' && !Number.isNaN(rawTime)) {
    const frac = rawTime >= 1 ? rawTime % 1 : rawTime;
    return Math.round(frac * 86400);
  }

  if (rawTime instanceof Date && !Number.isNaN(rawTime.getTime())) {
    return rawTime.getHours() * 3600 + rawTime.getMinutes() * 60 + rawTime.getSeconds();
  }

  const str = String(rawTime)
    .replace(/[\u202F\u00A0]/g, ' ')
    .replace(/a\.m\./i, 'AM')
    .replace(/p\.m\./i, 'PM')
    .trim();
  if (!str) return null;

  // 12-hour time: "3:08:07 PM", "3:08 PM", or preceded by a date
  const match12 = str.match(/(?:^|\s)(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)\b/i);
  if (match12) {
    let hours = Number(match12[1]);
    const minutes = Number(match12[2]);
    const seconds = Number(match12[3] || 0);
    const period = match12[4].toUpperCase();
    if (period === 'PM' && hours < 12) hours += 12;
    if (period === 'AM' && hours === 12) hours = 0;
    return hours * 3600 + minutes * 60 + seconds;
  }

  // Pure 24-hour time: "15:08:07" or "15:08"
  const match24 = str.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (match24) {
    const hours = Number(match24[1]);
    const minutes = Number(match24[2]);
    const seconds = Number(match24[3] || 0);
    return hours * 3600 + minutes * 60 + seconds;
  }

  // ISO timestamp or JS Date string from Apps Script (e.g. "1899-12-30T20:08:07.000Z")
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.getHours() * 3600 + parsed.getMinutes() * 60 + parsed.getSeconds();
  }

  return null;
}

function findColumnIndex(headers, candidates, fallbackIndex) {
  if (!Array.isArray(headers)) return fallbackIndex;
  const normalized = headers.map((h) => normKey(h));
  for (const candidate of candidates) {
    const idx = normalized.indexOf(candidate);
    if (idx !== -1) return idx;
  }
  return fallbackIndex;
}

function looksLikeHeaderRow(cells) {
  if (!Array.isArray(cells) || cells.length === 0) return false;
  const joined = cells.map((c) => normKey(c));
  const hasHeaderWord = joined.some((k) =>
    ['date', 'time', 'busname', 'bus', 'arrivaltime'].includes(k)
  );
  if (hasHeaderWord) return true;

  // If Col A does NOT parse as a date and Col B does NOT parse as a time,
  // treat row 0 as a header row rather than data.
  return parseDateValue(cells[0]) === null && parseTimeSeconds(cells[1]) === null;
}

function getObjectField(row, normalizedCandidates, fallbackPositionalIndex) {
  const entries = Object.entries(row);
  for (const candidate of normalizedCandidates) {
    const found = entries.find(([k]) => normKey(k) === candidate);
    if (found !== undefined) return found[1];
  }
  // Fallback to column position (Col A = 0, Col B = 1, Col C = 2)
  const values = Object.values(row);
  return values[fallbackPositionalIndex];
}

/**
 * Normalizes any Apps Script JSON payload shape into an array of
 * { rawDate, rawTime, rawBus } tuples corresponding to Col A, Col B, Col C.
 */
function extractNormalizedRows(payload) {
  if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
    if (payload.error || payload.status === 'error' || payload.ok === false || payload.success === false) {
      throw new Error(payload.error || payload.message || 'Apps Script returned an error');
    }
  }

  let headers = null;
  let rows = null;

  if (Array.isArray(payload)) {
    rows = payload;
  } else if (payload && typeof payload === 'object') {
    if (Array.isArray(payload.headers)) headers = payload.headers;
    else if (Array.isArray(payload.columns)) headers = payload.columns;

    const preferredKeys = ['rows', 'data', 'values', 'records', 'items', 'result', 'entries', 'sheetData', 'body'];
    for (const key of preferredKeys) {
      if (Array.isArray(payload[key])) {
        rows = payload[key];
        break;
      }
    }

    if (!rows) {
      for (const [key, val] of Object.entries(payload)) {
        if (key !== 'headers' && key !== 'columns' && Array.isArray(val)) {
          rows = val;
          break;
        }
      }
    }
  }

  if (!Array.isArray(rows) || rows.length === 0) {
    return { normalizedRows: [], rawCount: 0, sampleRow: null };
  }

  const normalizedRows = [];

  if (Array.isArray(rows[0])) {
    // 2D array: either [headers, ...data] or [...data] (when headers came separately or were stripped)
    let startIdx = 0;
    let effectiveHeaders = headers;

    if (looksLikeHeaderRow(rows[0])) {
      effectiveHeaders = rows[0];
      startIdx = 1;
    }

    const dateIdx = findColumnIndex(effectiveHeaders, ['date', 'arrivaldate', 'logdate', 'day'], 0);
    const timeIdx = findColumnIndex(effectiveHeaders, ['time', 'arrivaltime', 'logtime', 'timestamp'], 1);
    const busIdx = findColumnIndex(effectiveHeaders, ['busname', 'bus', 'name', 'route'], 2);

    for (let i = startIdx; i < rows.length; i += 1) {
      const cells = rows[i];
      if (!Array.isArray(cells)) continue;
      normalizedRows.push({
        rawDate: cells[dateIdx],
        rawTime: cells[timeIdx],
        rawBus: cells[busIdx]
      });
    }
  } else if (rows[0] && typeof rows[0] === 'object') {
    // Array of row objects
    for (const row of rows) {
      if (!row || typeof row !== 'object') continue;
      normalizedRows.push({
        rawDate: getObjectField(row, ['date', 'arrivaldate', 'logdate', 'day', 'a', 'cola'], 0),
        rawTime: getObjectField(row, ['time', 'arrivaltime', 'logtime', 'timestamp', 'b', 'colb'], 1),
        rawBus: getObjectField(row, ['busname', 'bus', 'name', 'busnumber', 'route', 'c', 'colc'], 2)
      });
    }
  }

  return {
    normalizedRows,
    rawCount: rows.length,
    sampleRow: rows[0]
  };
}

function computeMedian(sortedNumbers) {
  const n = sortedNumbers.length;
  if (n === 0) return 0;
  const mid = Math.floor(n / 2);
  return n % 2 === 1
    ? sortedNumbers[mid]
    : Math.round((sortedNumbers[mid - 1] + sortedNumbers[mid]) / 2);
}

/* -------------------------------------------------------------------------- */
/*  Data Aggregation                                                          */
/* -------------------------------------------------------------------------- */

function buildDatasetFromEntries(sourceEntries, busColorMap, diagnostics) {
  const entries = sourceEntries.map((entry) => ({
    ...entry,
    rank: 0,
    totalOnDate: 0
  }));

  // Group entries by date and assign 1-based arrival order per date
  const entriesByDate = new Map();
  entries.forEach((entry) => {
    if (!entriesByDate.has(entry.dateKey)) {
      entriesByDate.set(entry.dateKey, []);
    }
    entriesByDate.get(entry.dateKey).push(entry);
  });

  const sortedDateKeys = Array.from(entriesByDate.keys()).sort();
  const dates = sortedDateKeys.map((dateKey) => {
    const dayEntries = entriesByDate.get(dateKey);
    dayEntries.sort((a, b) => a.timeSeconds - b.timeSeconds || a.rowIndex - b.rowIndex);
    dayEntries.forEach((entry, idx) => {
      entry.rank = idx + 1;
      entry.totalOnDate = dayEntries.length;
    });
    return {
      key: dateKey,
      display: dayEntries[0].dateDisplay,
      entries: dayEntries
    };
  });

  // Aggregate metrics per unique bus (case-insensitive merge)
  const busMap = new Map();
  entries.forEach((entry) => {
    if (!busMap.has(entry.busKey)) {
      busMap.set(entry.busKey, {
        key: entry.busKey,
        name: entry.busName,
        instances: []
      });
    }
    busMap.get(entry.busKey).instances.push(entry);
  });

  const buses = Array.from(busMap.values())
    .sort((a, b) => naturalCompare(a.name, b.name))
    .map((bus, index) => {
      bus.instances.forEach((inst) => {
        inst.busName = bus.name;
      });

      const sortedInstances = [...bus.instances].sort(
        (a, b) => a.dateKey.localeCompare(b.dateKey) || a.timeSeconds - b.timeSeconds
      );
      const times = sortedInstances.map((i) => i.timeSeconds).sort((a, b) => a - b);
      const offsets = sortedInstances.map((i) => i.dismissalOffsetSeconds).sort((a, b) => a - b);
      const ranks = sortedInstances.map((i) => i.rank);
      const avgRank = ranks.reduce((sum, r) => sum + r, 0) / ranks.length;

      return {
        key: bus.key,
        name: bus.name,
        color: busColorMap.get(bus.key) || getBusColor(index),
        count: sortedInstances.length,
        medianSeconds: computeMedian(times),
        earliestSeconds: times[0],
        latestSeconds: times[times.length - 1],
        earliestOffsetSeconds: offsets[0],
        latestOffsetSeconds: offsets[offsets.length - 1],
        avgRank,
        instances: sortedInstances
      };
    });

  const busByKey = new Map(buses.map((b) => [b.key, b]));
  const dateByKey = new Map(dates.map((d) => [d.key, d]));

  return {
    entries,
    dates,
    buses,
    busByKey,
    dateByKey,
    diagnostics
  };
}

function processBusLogs(rawPayload) {
  const { normalizedRows, rawCount, sampleRow } = extractNormalizedRows(rawPayload);
  const allEntries = [];

  normalizedRows.forEach((row, rowIndex) => {
    const busName = cleanBusName(row.rawBus);
    if (!busName) return;

    const dateInfo = parseDateValue(row.rawDate);
    const timeSeconds = parseTimeSeconds(row.rawTime);
    if (!dateInfo || timeSeconds === null) return;

    const { isHalfDay, dismissalSeconds, offsetSeconds } = getDismissalInfo(timeSeconds);

    allEntries.push({
      rowIndex,
      busKey: busName.toLowerCase(),
      busName,
      rawBusName: String(row.rawBus).trim(),
      dateKey: dateInfo.key,
      dateDisplay: dateInfo.display,
      timeSeconds,
      timeFormatted: formatTime(timeSeconds),
      isHalfDay,
      dismissalSeconds,
      dismissalOffsetSeconds: offsetSeconds,
      dismissalOffsetFormatted: formatDismissalOffset(offsetSeconds)
    });
  });

  // Assign stable bus colors across both Full Day and Half Day datasets
  const uniqueBusNames = new Map();
  allEntries.forEach((entry) => {
    if (!uniqueBusNames.has(entry.busKey)) {
      uniqueBusNames.set(entry.busKey, entry.busName);
    }
  });
  const sortedBusKeys = Array.from(uniqueBusNames.entries())
    .sort((a, b) => naturalCompare(a[1], b[1]))
    .map(([key]) => key);
  const busColorMap = new Map(
    sortedBusKeys.map((key, idx) => [key, getBusColor(idx)])
  );

  const diagnostics = {
    rawCount,
    totalParsedCount: allEntries.length,
    sampleRow
  };

  const fullDayEntries = allEntries.filter((e) => !e.isHalfDay);
  const halfDayEntries = allEntries.filter((e) => e.isHalfDay);

  return {
    full: buildDatasetFromEntries(fullDayEntries, busColorMap, diagnostics),
    half: buildDatasetFromEntries(halfDayEntries, busColorMap, diagnostics)
  };
}

/* -------------------------------------------------------------------------- */
/*  Module Entry Point                                                        */
/* -------------------------------------------------------------------------- */

export async function render(container) {
  injectStyles();

  const state = {
    datasets: null,       // { full, half }
    data: null,           // active dataset reference
    dayMode: 'full',      // 'full' (after 2:00 PM) | 'half' (before 2:00 PM)
    activeTab: 'summary', // 'summary' | 'by-date' | 'graph'
    sortCol: 'name',
    sortDir: 'asc',
    searchQuery: '',
    selectedDateKey: '',
    graphFromDate: '',
    graphToDate: '',
    checkedBusKeys: new Set()
  };

  container.innerHTML = `
    <section class="rbl-module">
      <div class="rbl-header">
        <div class="rbl-header-title-wrap">
          <h2>Review Bus Logs</h2>
          <span id="rbl-mode-badge" class="rbl-mode-badge">
            Full Days (After 2:00 PM &bull; Dismissal 3:05 PM)
          </span>
        </div>
        <div class="rbl-header-actions">
          <button id="rbl-day-mode-btn" class="btn-secondary rbl-mode-toggle" type="button">
            View Half Day Data
          </button>
          <button id="rbl-refresh-btn" class="btn-secondary" type="button">Refresh Data</button>
        </div>
      </div>

      <nav class="rbl-tabs" role="tablist" aria-label="Bus Log Views">
        <button class="rbl-tab-btn is-active" data-tab="summary" type="button" role="tab">
          Bus Summary
        </button>
        <button class="rbl-tab-btn" data-tab="by-date" type="button" role="tab">
          Arrivals by Date
        </button>
        <button class="rbl-tab-btn" data-tab="graph" type="button" role="tab">
          Arrival Trends Graph
        </button>
      </nav>

      <div id="rbl-content">
        <div class="rbl-card rbl-empty">Loading bus log entries...</div>
      </div>

      <dialog id="rbl-bus-modal" class="modal rbl-modal">
        <div class="rbl-modal-inner" id="rbl-bus-modal-content"></div>
      </dialog>
    </section>
  `;

  const contentEl = container.querySelector('#rbl-content');
  const refreshBtn = container.querySelector('#rbl-refresh-btn');
  const dayModeBtn = container.querySelector('#rbl-day-mode-btn');
  const modeBadgeEl = container.querySelector('#rbl-mode-badge');
  const tabBtns = Array.from(container.querySelectorAll('.rbl-tab-btn'));
  const modalEl = container.querySelector('#rbl-bus-modal');
  const modalContentEl = container.querySelector('#rbl-bus-modal-content');

  modalEl.addEventListener('click', (e) => {
    if (e.target === modalEl) modalEl.close();
  });

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeTab = btn.dataset.tab;
      tabBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
      renderActiveView();
    });
  });

  function updateDayModeHeader() {
    const isHalf = state.dayMode === 'half';
    dayModeBtn.textContent = isHalf ? 'View Full Day Data' : 'View Half Day Data';
    dayModeBtn.classList.toggle('is-half-day', isHalf);
    modeBadgeEl.classList.toggle('is-half-day', isHalf);
    modeBadgeEl.innerHTML = isHalf
      ? 'Half Days (Before 2:00 PM &bull; Dismissal 12:05 PM)'
      : 'Full Days (After 2:00 PM &bull; Dismissal 3:05 PM)';
  }

  function applyActiveDataset() {
    if (!state.datasets) return;
    state.data = state.datasets[state.dayMode];

    if (state.data.dates.length > 0) {
      const minDate = state.data.dates[0].key;
      const maxDate = state.data.dates[state.data.dates.length - 1].key;
      state.selectedDateKey = maxDate;
      state.graphFromDate = minDate;
      state.graphToDate = maxDate;
    } else {
      state.selectedDateKey = '';
      state.graphFromDate = '';
      state.graphToDate = '';
    }

    state.checkedBusKeys = new Set(state.data.buses.map((b) => b.key));
    updateDayModeHeader();
  }

  dayModeBtn.addEventListener('click', () => {
    state.dayMode = state.dayMode === 'full' ? 'half' : 'full';
    applyActiveDataset();
    renderActiveView();
  });

  refreshBtn.addEventListener('click', () => loadData());

  /* --------------------------- Modal Renderer --------------------------- */

  function openBusModal(busKey) {
    const bus = state.data?.busByKey.get(busKey);
    if (!bus) return;

    const avgRounded = formatOrdinal(bus.avgRank);
    const avgExact = bus.avgRank.toFixed(1);
    const rowsNewestFirst = [...bus.instances].reverse();

    modalContentEl.innerHTML = `
      <div class="rbl-modal-header">
        <div class="rbl-modal-title">
          <span class="rbl-swatch" style="background:${bus.color}; width:13px; height:13px;"></span>
          <span>Bus ${escapeHtml(bus.name)} — Arrival History</span>
        </div>
        <button type="button" class="rbl-close-x" aria-label="Close">&times;</button>
      </div>

      <div class="rbl-modal-summary">
        <div>
          <div class="rbl-modal-stat-label">Median Arrival</div>
          <div class="rbl-modal-stat-val">${formatTime(bus.medianSeconds)}</div>
        </div>
        <div>
          <div class="rbl-modal-stat-label">Average Order</div>
          <div class="rbl-modal-stat-val">${avgRounded} <span class="rbl-muted">(${avgExact})</span></div>
        </div>
        <div>
          <div class="rbl-modal-stat-label">Earliest</div>
          <div class="rbl-modal-stat-val">${escapeHtml(formatDismissalOffset(bus.earliestOffsetSeconds))}</div>
        </div>
        <div>
          <div class="rbl-modal-stat-label">Latest</div>
          <div class="rbl-modal-stat-val">${escapeHtml(formatDismissalOffset(bus.latestOffsetSeconds))}</div>
        </div>
      </div>

      <div class="rbl-modal-body">
        <div class="rbl-table-wrap">
          <table class="rbl-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Arrival Time</th>
                <th>Vs. Dismissal</th>
                <th>Order on Date</th>
              </tr>
            </thead>
            <tbody>
              ${rowsNewestFirst
                .map(
                  (inst) => `
                <tr>
                  <td>${escapeHtml(inst.dateDisplay)}</td>
                  <td>${escapeHtml(inst.timeFormatted)}</td>
                  <td class="rbl-muted">${escapeHtml(inst.dismissalOffsetFormatted)}</td>
                  <td>
                    <span class="rbl-rank-pill">${formatOrdinal(inst.rank)}</span>
                    <span class="rbl-muted">of ${inst.totalOnDate}</span>
                  </td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    modalContentEl.querySelector('.rbl-close-x').addEventListener('click', () => modalEl.close());
    modalEl.showModal();
  }

  /* --------------------------- Summary View ----------------------------- */

  function renderSummaryView() {
    const { buses, dates, entries, diagnostics } = state.data;
    if (buses.length === 0) {
      if (diagnostics.totalParsedCount > 0) {
        const modeDesc =
          state.dayMode === 'half'
            ? 'half-day arrivals (before 2:00 PM)'
            : 'full-day arrivals (after 2:00 PM)';
        contentEl.innerHTML = `
          <div class="rbl-card rbl-empty">
            No ${modeDesc} found in the Bus Log.
          </div>
        `;
        return;
      }

      const sampleJson = diagnostics.sampleRow
        ? JSON.stringify(diagnostics.sampleRow, null, 2)
        : 'none';
      contentEl.innerHTML = `
        <div class="rbl-card rbl-empty">
          <p>No valid bus log entries found (received ${diagnostics.rawCount} raw row(s) from the Apps Script).</p>
          <pre class="rbl-diag">Sample first row:\n${escapeHtml(sampleJson)}</pre>
        </div>
      `;
      return;
    }

    const filteredBuses = buses.filter((b) =>
      b.name.toLowerCase().includes(state.searchQuery.trim().toLowerCase())
    );

    const sortedBuses = [...filteredBuses].sort((a, b) => {
      let cmp = 0;
      switch (state.sortCol) {
        case 'name':
          cmp = naturalCompare(a.name, b.name);
          break;
        case 'median':
          cmp = a.medianSeconds - b.medianSeconds;
          break;
        case 'avgRank':
          cmp = a.avgRank - b.avgRank;
          break;
        case 'earliest':
          cmp = a.earliestOffsetSeconds - b.earliestOffsetSeconds;
          break;
        case 'latest':
          cmp = a.latestOffsetSeconds - b.latestOffsetSeconds;
          break;
        case 'count':
          cmp = a.count - b.count;
          break;
        default:
          cmp = naturalCompare(a.name, b.name);
      }
      return state.sortDir === 'asc' ? cmp : -cmp;
    });

    const sortArrow = (col) => {
      if (state.sortCol !== col) return '';
      return state.sortDir === 'asc' ? ' &#9650;' : ' &#9660;';
    };

    contentEl.innerHTML = `
      <div class="rbl-stats-row">
        <div class="rbl-stat-box">
          <div class="rbl-stat-label">Unique Buses</div>
          <div class="rbl-stat-value">${buses.length}</div>
        </div>
        <div class="rbl-stat-box">
          <div class="rbl-stat-label">Dates Logged</div>
          <div class="rbl-stat-value">${dates.length}</div>
        </div>
        <div class="rbl-stat-box">
          <div class="rbl-stat-label">Total Arrivals</div>
          <div class="rbl-stat-value">${entries.length}</div>
        </div>
      </div>

      <div class="rbl-card" style="margin-top: 1rem;">
        <div class="rbl-toolbar">
          <span class="rbl-muted">Click any bus row to inspect every arrival instance.</span>
          <div class="rbl-control-group">
            <label class="rbl-label" for="rbl-bus-search">Filter:</label>
            <input
              id="rbl-bus-search"
              class="rbl-input"
              type="search"
              placeholder="Search bus..."
              value="${escapeHtml(state.searchQuery)}"
            />
          </div>
        </div>

        <div class="rbl-table-wrap">
          <table class="rbl-table">
            <thead>
              <tr>
                <th class="is-sortable" data-sort="name">Bus${sortArrow('name')}</th>
                <th class="is-sortable" data-sort="median">Median Arrival${sortArrow('median')}</th>
                <th class="is-sortable" data-sort="avgRank">Avg. Arrival Order${sortArrow('avgRank')}</th>
                <th class="is-sortable" data-sort="earliest">Earliest Arrival${sortArrow('earliest')}</th>
                <th class="is-sortable" data-sort="latest">Latest Arrival${sortArrow('latest')}</th>
                <th class="is-sortable" data-sort="count">Logs${sortArrow('count')}</th>
              </tr>
            </thead>
            <tbody>
              ${
                sortedBuses.length === 0
                  ? `<tr><td colspan="6" class="rbl-empty">No buses match "${escapeHtml(state.searchQuery)}".</td></tr>`
                  : sortedBuses
                      .map((bus) => {
                        const avgOrdinal = formatOrdinal(bus.avgRank);
                        const avgExact = Number.isInteger(bus.avgRank)
                          ? ''
                          : ` <span class="rbl-muted">(${bus.avgRank.toFixed(1)})</span>`;
                        return `
                          <tr class="is-clickable" data-bus-key="${escapeHtml(bus.key)}">
                            <td>
                              <span class="rbl-bus-badge">
                                <span class="rbl-swatch" style="background:${bus.color};"></span>
                                ${escapeHtml(bus.name)}
                              </span>
                            </td>
                            <td>${formatTime(bus.medianSeconds)}</td>
                            <td>
                              <span class="rbl-rank-pill">${avgOrdinal}</span>${avgExact}
                            </td>
                            <td>${escapeHtml(formatDismissalOffset(bus.earliestOffsetSeconds))}</td>
                            <td>${escapeHtml(formatDismissalOffset(bus.latestOffsetSeconds))}</td>
                            <td>${bus.count}</td>
                          </tr>
                        `;
                      })
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </div>
    `;

    const searchInput = contentEl.querySelector('#rbl-bus-search');
    searchInput.addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      const pos = e.target.selectionStart;
      renderSummaryView();
      const refreshed = contentEl.querySelector('#rbl-bus-search');
      refreshed.focus();
      refreshed.setSelectionRange(pos, pos);
    });

    contentEl.querySelectorAll('th.is-sortable').forEach((th) => {
      th.addEventListener('click', () => {
        const col = th.dataset.sort;
        if (state.sortCol === col) {
          state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
        } else {
          state.sortCol = col;
          state.sortDir = 'asc';
        }
        renderSummaryView();
      });
    });

    contentEl.querySelectorAll('tr[data-bus-key]').forEach((row) => {
      row.addEventListener('click', () => openBusModal(row.dataset.busKey));
    });
  }

  /* --------------------------- By-Date View ----------------------------- */

  function renderByDateView() {
    const { dates, busByKey } = state.data;
    if (dates.length === 0) {
      const modeDesc =
        state.dayMode === 'half'
          ? 'half-day dates (before 2:00 PM)'
          : 'full-day dates (after 2:00 PM)';
      contentEl.innerHTML = `<div class="rbl-card rbl-empty">No ${modeDesc} found in Bus Log.</div>`;
      return;
    }

    if (!state.selectedDateKey || !state.data.dateByKey.has(state.selectedDateKey)) {
      state.selectedDateKey = dates[dates.length - 1].key;
    }

    const currentIndex = dates.findIndex((d) => d.key === state.selectedDateKey);
    const activeDate = dates[currentIndex];
    const firstTime = activeDate.entries[0]?.timeSeconds ?? 0;

    const dateOptions = [...dates].reverse();

    contentEl.innerHTML = `
      <div class="rbl-card">
        <div class="rbl-toolbar">
          <div class="rbl-control-group">
            <label class="rbl-label" for="rbl-date-select">Choose Date:</label>
            <button
              id="rbl-prev-date"
              class="btn-secondary"
              type="button"
              ${currentIndex <= 0 ? 'disabled' : ''}
            >&larr; Prev</button>
            <select id="rbl-date-select" class="rbl-select">
              ${dateOptions
                .map(
                  (d) => `
                <option value="${d.key}" ${d.key === activeDate.key ? 'selected' : ''}>
                  ${escapeHtml(d.display)} (${d.entries.length} arrivals)
                </option>
              `
                )
                .join('')}
            </select>
            <button
              id="rbl-next-date"
              class="btn-secondary"
              type="button"
              ${currentIndex >= dates.length - 1 ? 'disabled' : ''}
            >Next &rarr;</button>
          </div>
          <span class="rbl-muted">Click any bus to view its full arrival history.</span>
        </div>

        <div class="rbl-table-wrap">
          <table class="rbl-table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Bus</th>
                <th>Arrival Time</th>
                <th>Since 1st Bus</th>
              </tr>
            </thead>
            <tbody>
              ${activeDate.entries
                .map((entry) => {
                  const bus = busByKey.get(entry.busKey);
                  return `
                    <tr class="is-clickable" data-bus-key="${escapeHtml(entry.busKey)}">
                      <td><span class="rbl-rank-pill">${formatOrdinal(entry.rank)}</span></td>
                      <td>
                        <span class="rbl-bus-badge">
                          <span class="rbl-swatch" style="background:${bus?.color || '#0969da'};"></span>
                          ${escapeHtml(entry.busName)}
                        </span>
                      </td>
                      <td>${escapeHtml(entry.timeFormatted)}</td>
                      <td class="rbl-muted">${formatDurationOffset(entry.timeSeconds - firstTime)}</td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    contentEl.querySelector('#rbl-date-select').addEventListener('change', (e) => {
      state.selectedDateKey = e.target.value;
      renderByDateView();
    });

    contentEl.querySelector('#rbl-prev-date').addEventListener('click', () => {
      if (currentIndex > 0) {
        state.selectedDateKey = dates[currentIndex - 1].key;
        renderByDateView();
      }
    });

    contentEl.querySelector('#rbl-next-date').addEventListener('click', () => {
      if (currentIndex < dates.length - 1) {
        state.selectedDateKey = dates[currentIndex + 1].key;
        renderByDateView();
      }
    });

    contentEl.querySelectorAll('tr[data-bus-key]').forEach((row) => {
      row.addEventListener('click', () => openBusModal(row.dataset.busKey));
    });
  }

  /* ---------------------------- Graph View ------------------------------ */

  function renderGraphView() {
    const { dates, buses } = state.data;
    if (dates.length === 0 || buses.length === 0) {
      const modeDesc =
        state.dayMode === 'half'
          ? 'half-day arrival data (before 2:00 PM)'
          : 'full-day arrival data (after 2:00 PM)';
      contentEl.innerHTML = `<div class="rbl-card rbl-empty">No ${modeDesc} available to graph.</div>`;
      return;
    }

    const minDateKey = dates[0].key;
    const maxDateKey = dates[dates.length - 1].key;
    if (!state.graphFromDate) state.graphFromDate = minDateKey;
    if (!state.graphToDate) state.graphToDate = maxDateKey;

    contentEl.innerHTML = `
      <div class="rbl-card">
        <div class="rbl-toolbar">
          <div class="rbl-control-group">
            <label class="rbl-label" for="rbl-from-date">From:</label>
            <input
              id="rbl-from-date"
              class="rbl-input"
              type="date"
              min="${minDateKey}"
              max="${maxDateKey}"
              value="${state.graphFromDate}"
            />
            <label class="rbl-label" for="rbl-to-date">To:</label>
            <input
              id="rbl-to-date"
              class="rbl-input"
              type="date"
              min="${minDateKey}"
              max="${maxDateKey}"
              value="${state.graphToDate}"
            />
            <button id="rbl-reset-dates" class="btn-secondary" type="button">Reset Range</button>
          </div>
          <span class="rbl-muted">Hover points for details; click a point to open bus history.</span>
        </div>

        <div class="rbl-graph-layout">
          <div class="rbl-chart-stage" id="rbl-chart-stage"></div>

          <aside class="rbl-bus-filter-panel">
            <div class="rbl-label">Buses Shown (<span id="rbl-checked-count">${state.checkedBusKeys.size}</span>/${buses.length})</div>
            <div class="rbl-bus-filter-actions">
              <button id="rbl-select-all" class="rbl-mini-btn" type="button">Select All</button>
              <button id="rbl-uncheck-all" class="rbl-mini-btn" type="button">Uncheck All</button>
            </div>
            <div class="rbl-bus-checklist" id="rbl-bus-checklist">
              ${buses
                .map(
                  (bus) => `
                <label class="rbl-bus-check-item">
                  <input
                    type="checkbox"
                    data-bus-key="${escapeHtml(bus.key)}"
                    ${state.checkedBusKeys.has(bus.key) ? 'checked' : ''}
                  />
                  <span class="rbl-swatch" style="background:${bus.color};"></span>
                  <span>${escapeHtml(bus.name)}</span>
                </label>
              `
                )
                .join('')}
            </div>
          </aside>
        </div>
      </div>
    `;

    const fromInput = contentEl.querySelector('#rbl-from-date');
    const toInput = contentEl.querySelector('#rbl-to-date');
    const resetBtn = contentEl.querySelector('#rbl-reset-dates');
    const selectAllBtn = contentEl.querySelector('#rbl-select-all');
    const uncheckAllBtn = contentEl.querySelector('#rbl-uncheck-all');
    const checkedCountEl = contentEl.querySelector('#rbl-checked-count');
    const checklistEl = contentEl.querySelector('#rbl-bus-checklist');

    const updateCheckedCounter = () => {
      checkedCountEl.textContent = String(state.checkedBusKeys.size);
    };

    fromInput.addEventListener('change', () => {
      state.graphFromDate = fromInput.value || minDateKey;
      if (state.graphFromDate > state.graphToDate) {
        state.graphToDate = state.graphFromDate;
        toInput.value = state.graphToDate;
      }
      drawLineChart();
    });

    toInput.addEventListener('change', () => {
      state.graphToDate = toInput.value || maxDateKey;
      if (state.graphToDate < state.graphFromDate) {
        state.graphFromDate = state.graphToDate;
        fromInput.value = state.graphFromDate;
      }
      drawLineChart();
    });

    resetBtn.addEventListener('click', () => {
      state.graphFromDate = minDateKey;
      state.graphToDate = maxDateKey;
      fromInput.value = minDateKey;
      toInput.value = maxDateKey;
      drawLineChart();
    });

    selectAllBtn.addEventListener('click', () => {
      buses.forEach((b) => state.checkedBusKeys.add(b.key));
      checklistEl.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
        cb.checked = true;
      });
      updateCheckedCounter();
      drawLineChart();
    });

    uncheckAllBtn.addEventListener('click', () => {
      state.checkedBusKeys.clear();
      checklistEl.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
        cb.checked = false;
      });
      updateCheckedCounter();
      drawLineChart();
    });

    checklistEl.addEventListener('change', (e) => {
      const cb = e.target;
      if (cb.type !== 'checkbox') return;
      const key = cb.dataset.busKey;
      if (cb.checked) state.checkedBusKeys.add(key);
      else state.checkedBusKeys.delete(key);
      updateCheckedCounter();
      drawLineChart();
    });

    drawLineChart();
  }

  function drawLineChart() {
    const stageEl = contentEl.querySelector('#rbl-chart-stage');
    if (!stageEl) return;

    const { dates, buses } = state.data;
    const activeDates = dates.filter(
      (d) => d.key >= state.graphFromDate && d.key <= state.graphToDate
    );

    if (activeDates.length === 0) {
      stageEl.innerHTML = `<div class="rbl-empty">No bus arrivals recorded in the selected date range.</div>`;
      return;
    }

    const activeBuses = buses.filter((b) => state.checkedBusKeys.has(b.key));
    if (activeBuses.length === 0) {
      stageEl.innerHTML = `<div class="rbl-empty">Check one or more buses on the right to display lines.</div>`;
      return;
    }

    const dateIndexMap = new Map(activeDates.map((d, idx) => [d.key, idx]));
    const series = [];
    const allPlottedSeconds = [];

    activeBuses.forEach((bus) => {
      const byDate = new Map();
      bus.instances.forEach((inst) => {
        if (!dateIndexMap.has(inst.dateKey)) return;
        if (!byDate.has(inst.dateKey)) byDate.set(inst.dateKey, []);
        byDate.get(inst.dateKey).push(inst);
      });

      const points = [];
      activeDates.forEach((d, xIdx) => {
        const dayInsts = byDate.get(d.key);
        if (!dayInsts || dayInsts.length === 0) return;
        const primary = dayInsts[0];
        allPlottedSeconds.push(primary.timeSeconds);
        points.push({
          xIdx,
          dateKey: d.key,
          dateDisplay: d.display,
          timeSeconds: primary.timeSeconds,
          timeFormatted: primary.timeFormatted,
          rank: primary.rank,
          totalOnDate: primary.totalOnDate,
          allDayInstances: dayInsts
        });
      });

      if (points.length > 0) {
        series.push({ bus, points });
      }
    });

    if (series.length === 0) {
      stageEl.innerHTML = `<div class="rbl-empty">None of the checked buses have arrivals in this date range.</div>`;
      return;
    }

    const rawMin = Math.min(...allPlottedSeconds);
    const rawMax = Math.max(...allPlottedSeconds);
    const stepBase = rawMax - rawMin > 3600 ? 600 : 300;
    let yMin = Math.floor(rawMin / stepBase) * stepBase;
    let yMax = Math.ceil(rawMax / stepBase) * stepBase;
    if (yMax <= yMin) {
      yMin = Math.max(0, yMin - 300);
      yMax = yMin + 600;
    }

    const width = 760;
    const height = 410;
    const pad = { top: 22, right: 24, bottom: 56, left: 74 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const getX = (xIdx) => {
      if (activeDates.length === 1) return pad.left + plotW / 2;
      return pad.left + (xIdx / (activeDates.length - 1)) * plotW;
    };

    const getY = (sec) => {
      const ratio = (sec - yMin) / (yMax - yMin);
      return pad.top + plotH - ratio * plotH;
    };

    let tickStep = stepBase;
    while ((yMax - yMin) / tickStep > 8) {
      tickStep += stepBase;
    }
    const yTicks = [];
    for (let t = yMin; t <= yMax; t += tickStep) {
      yTicks.push(t);
    }

    const maxXLabels = 8;
    const xLabelEvery = Math.max(1, Math.ceil(activeDates.length / maxXLabels));

    const yGridSvg = yTicks
      .map((t) => {
        const y = getY(t);
        return `
          <line x1="${pad.left}" y1="${y}" x2="${width - pad.right}" y2="${y}" stroke="#e6ebf1" stroke-width="1" />
          <text x="${pad.left - 10}" y="${y + 4}" text-anchor="end" font-size="11" fill="#656d76">
            ${escapeHtml(formatShortTime(t))}
          </text>
        `;
      })
      .join('');

    const xTicksSvg = activeDates
      .map((d, idx) => {
        const x = getX(idx);
        const showLabel =
          idx === 0 || idx === activeDates.length - 1 || idx % xLabelEvery === 0;
        return `
          <line x1="${x}" y1="${pad.top}" x2="${x}" y2="${pad.top + plotH}" stroke="#f2f4f7" stroke-width="1" />
          ${
            showLabel
              ? `<text x="${x}" y="${pad.top + plotH + 22}" text-anchor="middle" font-size="11" fill="#656d76">${escapeHtml(d.display)}</text>`
              : ''
          }
        `;
      })
      .join('');

    const linesSvg = series
      .map(({ bus, points }) => {
        if (points.length < 2) return '';
        const polyPoints = points
          .map((p) => `${getX(p.xIdx).toFixed(1)},${getY(p.timeSeconds).toFixed(1)}`)
          .join(' ');
        return `
          <polyline
            fill="none"
            stroke="${bus.color}"
            stroke-width="2.2"
            stroke-linejoin="round"
            stroke-linecap="round"
            opacity="0.88"
            points="${polyPoints}"
          />
        `;
      })
      .join('');

    const pointMetadata = [];
    const pointsSvg = series
      .map(({ bus, points }) =>
        points
          .map((p) => {
            const ptId = pointMetadata.length;
            pointMetadata.push({ bus, point: p });
            const cx = getX(p.xIdx).toFixed(1);
            const cy = getY(p.timeSeconds).toFixed(1);
            return `
              <circle
                class="rbl-chart-point"
                data-pt-id="${ptId}"
                cx="${cx}"
                cy="${cy}"
                r="4.5"
                fill="${bus.color}"
                stroke="#ffffff"
                stroke-width="1.5"
              />
            `;
          })
          .join('')
      )
      .join('');

    stageEl.innerHTML = `
      <svg
        class="rbl-chart-svg"
        viewBox="0 0 ${width} ${height}"
        role="img"
        aria-label="Bus arrival times line graph"
      >
        ${yGridSvg}
        ${xTicksSvg}
        <line x1="${pad.left}" y1="${pad.top}" x2="${pad.left}" y2="${pad.top + plotH}" stroke="#afb8c1" stroke-width="1.2" />
        <line x1="${pad.left}" y1="${pad.top + plotH}" x2="${width - pad.right}" y2="${pad.top + plotH}" stroke="#afb8c1" stroke-width="1.2" />
        ${linesSvg}
        ${pointsSvg}
      </svg>
      <div class="rbl-tooltip hidden" id="rbl-chart-tooltip"></div>
    `;

    const tooltipEl = stageEl.querySelector('#rbl-chart-tooltip');

    stageEl.querySelectorAll('.rbl-chart-point').forEach((circle) => {
      const { bus, point } = pointMetadata[Number(circle.dataset.ptId)];

      circle.addEventListener('mouseenter', (e) => {
        circle.setAttribute('r', '7');

        const extraArrivals =
          point.allDayInstances.length > 1
            ? `<div style="margin-top:3px; color:#d0d7de;">All logs that day: ${point.allDayInstances
                .map((i) => `${i.timeFormatted} (${formatOrdinal(i.rank)})`)
                .join(', ')}</div>`
            : '';

        tooltipEl.innerHTML = `
          <div style="font-weight:700; display:flex; align-items:center; gap:6px;">
            <span class="rbl-swatch" style="background:${bus.color};"></span>
            Bus ${escapeHtml(bus.name)}
          </div>
          <div>${escapeHtml(point.dateDisplay)} &bull; ${escapeHtml(point.timeFormatted)}</div>
          <div>Order: ${formatOrdinal(point.rank)} of ${point.totalOnDate}</div>
          ${extraArrivals}
        `;
        tooltipEl.classList.remove('hidden');
        positionTooltip(e, stageEl, tooltipEl);
      });

      circle.addEventListener('mousemove', (e) => {
        positionTooltip(e, stageEl, tooltipEl);
      });

      circle.addEventListener('mouseleave', () => {
        circle.setAttribute('r', '4.5');
        tooltipEl.classList.add('hidden');
      });

      circle.addEventListener('click', () => {
        openBusModal(bus.key);
      });
    });
  }

  function positionTooltip(event, stageEl, tooltipEl) {
    const rect = stageEl.getBoundingClientRect();
    const offset = 12;
    let left = event.clientX - rect.left + offset;
    let top = event.clientY - rect.top - tooltipEl.offsetHeight - offset;

    if (left + tooltipEl.offsetWidth > rect.width - 8) {
      left = event.clientX - rect.left - tooltipEl.offsetWidth - offset;
    }
    if (left < 8) left = 8;
    if (top < 8) {
      top = event.clientY - rect.top + offset;
    }

    tooltipEl.style.left = `${left}px`;
    tooltipEl.style.top = `${top}px`;
  }

  /* --------------------------- View Router ------------------------------ */

  function renderActiveView() {
    if (!state.data) return;
    if (state.activeTab === 'summary') renderSummaryView();
    else if (state.activeTab === 'by-date') renderByDateView();
    else if (state.activeTab === 'graph') renderGraphView();
  }

  /* ---------------------------- Data Loader ----------------------------- */

  async function loadData() {
    refreshBtn.disabled = true;
    dayModeBtn.disabled = true;
    contentEl.innerHTML = `<div class="rbl-card rbl-empty">Loading bus log entries...</div>`;

    try {
      const { spreadsheetId, tabs } = SHEETS_CONFIG.dismissal;
      const rawPayload = await getSheetRows(spreadsheetId, tabs.busLog);
      state.datasets = processBusLogs(rawPayload);

      if (state.datasets.full.diagnostics.totalParsedCount === 0) {
        console.warn('[reviewBusLogs] Parsed 0 entries. Raw payload:', rawPayload);
      }

      applyActiveDataset();
      renderActiveView();
    } catch (error) {
      console.error('Failed to load Bus Log data:', error);
      contentEl.innerHTML = `
        <div class="rbl-card rbl-empty">
          Failed to read the <strong>Bus Log</strong> tab: ${escapeHtml(error.message || 'Unknown error')}.
        </div>
      `;
    } finally {
      refreshBtn.disabled = false;
      dayModeBtn.disabled = false;
    }
  }

  await loadData();
}
