import { SHEETS_CONFIG } from '../config/sheets.config.js';

const STYLE_ELEMENT_ID = 'review-sign-in-logs-styles';
const LOG_ENTRY_REGEX =
  /^(SIGNED IN|SIGNED OUT):\s*(\d{4}-\d{2}-\d{2})\s+(\d{1,2}:\d{2}(?::\d{2})?)(?:\s*(am|pm))?$/i;

function injectStyles() {
  const existing = document.getElementById(STYLE_ELEMENT_ID);
  if (existing) existing.remove();

  const style = document.createElement('style');
  style.id = STYLE_ELEMENT_ID;
  style.textContent = `
    .sil-shell {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
    }

    /* Top Header & Prominent Action */
    .sil-topbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      padding: 1rem 1.25rem;
      background: var(--surface, #ffffff);
      border: 1px solid var(--border, #d0d7de);
      border-radius: var(--radius, 12px);
      box-shadow: var(--shadow, 0 2px 8px rgba(31, 35, 40, 0.06));
    }

    .sil-topbar-title {
      font-size: 1.2rem;
      font-weight: 700;
      color: var(--text-main, #1f2328);
      line-height: 1.25;
    }

    .sil-topbar-sub {
      font-size: 0.86rem;
      color: var(--text-muted, #656d76);
      margin-top: 0.15rem;
    }

    .sil-see-all-btn {
      display: inline-flex;
      align-items: center;
      gap: 0.55rem;
      padding: 0.72rem 1.35rem;
      font-size: 0.96rem;
      font-weight: 700;
      color: #ffffff;
      background: var(--accent, #0969da);
      border: 1px solid var(--accent, #0969da);
      border-radius: 9px;
      cursor: pointer;
      box-shadow: 0 3px 10px rgba(9, 105, 218, 0.24);
      transition: background 0.15s ease, transform 0.12s ease, box-shadow 0.15s ease;
    }

    .sil-see-all-btn:hover {
      background: var(--accent-hover, #0550ae);
      transform: translateY(-1px);
      box-shadow: 0 5px 14px rgba(9, 105, 218, 0.3);
    }

    .sil-see-all-btn svg {
      width: 18px;
      height: 18px;
      flex-shrink: 0;
    }

    /* Main Split Layout */
    .sil-layout {
      display: grid;
      grid-template-columns: minmax(340px, 415px) minmax(0, 1fr);
      gap: 1.25rem;
      align-items: start;
    }

    @media (max-width: 960px) {
      .sil-layout {
        grid-template-columns: 1fr;
      }
    }

    .sil-card {
      background: var(--surface, #ffffff);
      border: 1px solid var(--border, #d0d7de);
      border-radius: var(--radius, 12px);
      box-shadow: var(--shadow, 0 2px 8px rgba(31, 35, 40, 0.06));
      overflow: hidden;
    }

    /* Left Staff Directory Panel */
    .sil-directory {
      display: flex;
      flex-direction: column;
      max-height: calc(100vh - 210px);
      min-height: 460px;
    }

    .sil-directory-top {
      padding: 0.9rem 1rem;
      border-bottom: 1px solid var(--border, #d0d7de);
      background: #fbfcfd;
      display: flex;
      flex-direction: column;
      gap: 0.55rem;
    }

    .sil-directory-heading {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 0.85rem;
      font-weight: 700;
      color: var(--text-muted, #656d76);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

    .sil-search-input {
      width: 100%;
      padding: 0.55rem 0.78rem;
      font-size: 0.9rem;
      font-family: inherit;
      border: 1px solid var(--border, #d0d7de);
      border-radius: 8px;
      background: var(--surface, #ffffff);
      color: var(--text-main, #1f2328);
      outline: none;
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }

    .sil-search-input:focus {
      border-color: var(--accent, #0969da);
      box-shadow: 0 0 0 3px rgba(9, 105, 218, 0.12);
    }

    .sil-staff-scroll {
      overflow-y: auto;
      flex: 1;
    }

    .sil-staff-table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
      font-size: 0.88rem;
    }

    .sil-staff-table thead th {
      position: sticky;
      top: 0;
      z-index: 2;
      background: #f6f8fa;
      border-bottom: 1px solid var(--border, #d0d7de);
      padding: 0;
      text-align: left;
    }

    .sil-th-btn {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.3rem;
      padding: 0.65rem 0.7rem;
      border: none;
      background: transparent;
      font: inherit;
      font-size: 0.8rem;
      font-weight: 700;
      color: var(--text-main, #1f2328);
      cursor: pointer;
      text-align: left;
      white-space: nowrap;
    }

    .sil-th-btn:hover {
      background: #eaeef2;
      color: var(--accent, #0969da);
    }

    .sil-th-btn.is-sorted {
      color: var(--accent, #0969da);
    }

    .sil-sort-arrow {
      font-size: 0.7rem;
      color: var(--text-muted, #656d76);
      flex-shrink: 0;
    }

    .sil-th-btn.is-sorted .sil-sort-arrow {
      color: var(--accent, #0969da);
    }

    .sil-staff-table tbody tr {
      cursor: pointer;
      border-left: 3px solid transparent;
      transition: background 0.1s ease;
    }

    .sil-staff-table tbody tr:hover {
      background: #f6f8fa;
    }

    .sil-staff-table tbody tr.is-active {
      background: #eef6ff;
      border-left-color: var(--accent, #0969da);
    }

    .sil-staff-table tbody tr.is-active td {
      color: var(--accent-hover, #0550ae);
      font-weight: 600;
    }

    .sil-staff-table tbody td {
      padding: 0.62rem 0.7rem;
      border-bottom: 1px solid #eef1f4;
      color: var(--text-main, #1f2328);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .sil-staff-table tbody tr:last-child td {
      border-bottom: none;
    }

    .sil-role-cell {
      color: var(--text-muted, #656d76);
      font-size: 0.83rem;
    }

    /* Right Detail Panel */
    .sil-detail {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      min-width: 0;
    }

    .sil-person-header {
      padding: 1.05rem 1.25rem;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
    }

    .sil-person-name {
      font-size: 1.25rem;
      font-weight: 700;
      color: var(--text-main, #1f2328);
    }

    .sil-person-sub {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
      margin-top: 0.2rem;
      font-size: 0.86rem;
      color: var(--text-muted, #656d76);
    }

    .sil-role-tag {
      display: inline-block;
      padding: 0.12rem 0.55rem;
      border-radius: 999px;
      background: #f3f4f6;
      border: 1px solid var(--border, #d0d7de);
      color: var(--text-main, #1f2328);
      font-size: 0.78rem;
      font-weight: 600;
    }

    .sil-status-pill {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      padding: 0.3rem 0.75rem;
      border-radius: 999px;
      font-size: 0.78rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }

    .sil-status-pill.is-in {
      background: #dafbe1;
      color: #116329;
      border: 1px solid #aceebb;
    }

    .sil-status-pill.is-out {
      background: #fff8c5;
      color: #7d4e00;
      border: 1px solid #fae17d;
    }

    /* Compact Date Filter Bar */
    .sil-filter-bar {
      padding: 0.85rem 1.15rem;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
    }

    .sil-segmented {
      display: inline-flex;
      background: #f3f4f6;
      border: 1px solid var(--border, #d0d7de);
      border-radius: 8px;
      padding: 2px;
      gap: 2px;
    }

    .sil-seg-btn {
      padding: 0.38rem 0.72rem;
      border: none;
      border-radius: 6px;
      background: transparent;
      font: inherit;
      font-size: 0.82rem;
      font-weight: 600;
      color: var(--text-muted, #656d76);
      cursor: pointer;
      transition: background 0.12s ease, color 0.12s ease;
    }

    .sil-seg-btn:hover {
      color: var(--text-main, #1f2328);
    }

    .sil-seg-btn.is-active {
      background: var(--surface, #ffffff);
      color: var(--accent, #0969da);
      box-shadow: 0 1px 3px rgba(31, 35, 40, 0.1);
    }

    .sil-date-inputs {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.55rem;
    }

    .sil-date-field {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      font-size: 0.82rem;
      font-weight: 600;
      color: var(--text-muted, #656d76);
    }

    .sil-date-field input[type="date"] {
      padding: 0.36rem 0.55rem;
      font-family: inherit;
      font-size: 0.84rem;
      border: 1px solid var(--border, #d0d7de);
      border-radius: 7px;
      background: var(--surface, #ffffff);
      color: var(--text-main, #1f2328);
    }

    .sil-date-field input[type="date"]:focus {
      outline: none;
      border-color: var(--accent, #0969da);
      box-shadow: 0 0 0 3px rgba(9, 105, 218, 0.12);
    }

    .sil-link-btn {
      background: transparent;
      border: none;
      color: var(--accent, #0969da);
      font: inherit;
      font-size: 0.82rem;
      font-weight: 600;
      cursor: pointer;
      padding: 0.25rem 0.4rem;
    }

    .sil-link-btn:hover {
      text-decoration: underline;
    }

    /* Paired Sign-In & Sign-Out Columns */
    .sil-logs-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 1rem;
      align-items: start;
    }

    @media (max-width: 720px) {
      .sil-logs-grid {
        grid-template-columns: 1fr;
      }
    }

    .sil-log-card-head {
      padding: 0.95rem 1.05rem;
      border-bottom: 1px solid var(--border, #d0d7de);
      background: #fbfcfd;
      display: flex;
      flex-direction: column;
      gap: 0.7rem;
    }

    .sil-log-card-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
    }

    .sil-log-label {
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
      font-size: 0.94rem;
      font-weight: 700;
      color: var(--text-main, #1f2328);
    }

    .sil-dot {
      width: 9px;
      height: 9px;
      border-radius: 50%;
      flex-shrink: 0;
    }

    .sil-dot-in {
      background: #1a7f37;
    }

    .sil-dot-out {
      background: #bf8700;
    }

    .sil-count-pill {
      font-size: 0.76rem;
      font-weight: 600;
      color: var(--text-muted, #656d76);
      background: var(--bg, #f6f8fa);
      border: 1px solid var(--border, #d0d7de);
      border-radius: 999px;
      padding: 0.12rem 0.55rem;
    }

    .sil-median-box {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 0.5rem;
      padding: 0.65rem 0.8rem;
      border-radius: 8px;
      border: 1px solid #e5e9ef;
      background: #ffffff;
    }

    .sil-median-label {
      font-size: 0.78rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      color: var(--text-muted, #656d76);
    }

    .sil-median-value {
      font-size: 1.15rem;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      color: var(--text-main, #1f2328);
    }

    .sil-sort-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      font-size: 0.8rem;
      color: var(--text-muted, #656d76);
    }

    .sil-sort-select {
      flex: 1;
      max-width: 215px;
      padding: 0.34rem 0.55rem;
      font-family: inherit;
      font-size: 0.82rem;
      font-weight: 600;
      color: var(--text-main, #1f2328);
      background: #ffffff;
      border: 1px solid var(--border, #d0d7de);
      border-radius: 6px;
      cursor: pointer;
    }

    .sil-log-table-wrap {
      max-height: 430px;
      overflow-y: auto;
    }

    .sil-log-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.88rem;
      font-variant-numeric: tabular-nums;
    }

    .sil-log-table thead th {
      position: sticky;
      top: 0;
      background: #f6f8fa;
      border-bottom: 1px solid var(--border, #d0d7de);
      padding: 0;
      text-align: left;
    }

    .sil-log-table tbody td {
      padding: 0.6rem 0.85rem;
      border-bottom: 1px solid #eef1f4;
      color: var(--text-main, #1f2328);
    }

    .sil-log-table tbody tr:last-child td {
      border-bottom: none;
    }

    .sil-log-table tbody tr:hover {
      background: #f8fafc;
    }

    .sil-weekday {
      display: inline-block;
      width: 2.3rem;
      color: var(--text-muted, #656d76);
      font-size: 0.8rem;
      font-weight: 600;
    }

    .sil-time-val {
      font-weight: 600;
      white-space: nowrap;
    }

    .sil-na {
      color: #adb5bd;
      font-weight: 400;
    }

    .sil-empty {
      padding: 1.8rem 1rem;
      text-align: center;
      color: var(--text-muted, #656d76);
      font-size: 0.88rem;
    }

    /* ======================================================
       Fullscreen Spreadsheet Overlay ("See All Data")
       ====================================================== */
    .sil-sheet-overlay {
      position: fixed;
      inset: 0;
      z-index: 1000;
      background: #ffffff;
      display: flex;
      flex-direction: column;
    }

    .sil-sheet-toolbar {
      flex-shrink: 0;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 0.75rem 1.25rem;
      background: #f6f8fa;
      border-bottom: 1px solid var(--border, #d0d7de);
    }

    .sil-sheet-title-group {
      display: flex;
      align-items: baseline;
      gap: 0.75rem;
    }

    .sil-sheet-title {
      font-size: 1.08rem;
      font-weight: 700;
      color: var(--text-main, #1f2328);
    }

    .sil-sheet-meta {
      font-size: 0.82rem;
      color: var(--text-muted, #656d76);
    }

    .sil-sheet-controls {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.6rem;
    }

    .sil-sheet-search {
      width: 190px;
      padding: 0.38rem 0.65rem;
      font-size: 0.84rem;
      font-family: inherit;
      border: 1px solid var(--border, #d0d7de);
      border-radius: 7px;
      background: #ffffff;
      color: var(--text-main, #1f2328);
    }

    .sil-sheet-btn {
      padding: 0.42rem 0.8rem;
      font-size: 0.84rem;
      font-weight: 600;
      font-family: inherit;
      border-radius: 7px;
      border: 1px solid var(--border, #d0d7de);
      background: #ffffff;
      color: var(--text-main, #1f2328);
      cursor: pointer;
    }

    .sil-sheet-btn:hover {
      background: #eaeef2;
    }

    .sil-sheet-close {
      background: var(--text-main, #1f2328);
      border-color: var(--text-main, #1f2328);
      color: #ffffff;
    }

    .sil-sheet-close:hover {
      background: #32383f;
    }

    .sil-sheet-scroll {
      flex: 1;
      overflow: auto;
      position: relative;
    }

    .sil-sheet-table {
      border-collapse: separate;
      border-spacing: 0;
      width: max-content;
      min-width: 100%;
      font-size: 0.84rem;
      font-variant-numeric: tabular-nums;
    }

    .sil-sheet-table th,
    .sil-sheet-table td {
      padding: 0.48rem 0.7rem;
      border-bottom: 1px solid #e5e9ef;
      border-right: 1px solid #eef1f4;
      white-space: nowrap;
      text-align: center;
      background: #ffffff;
    }

    /* Sticky Top-Left Corner */
    .sil-sheet-corner {
      position: sticky;
      top: 0;
      left: 0;
      z-index: 5;
      background: #eaeef2 !important;
      border-right: 2px solid #cbd5e1 !important;
      border-bottom: 2px solid #cbd5e1 !important;
      text-align: left !important;
      font-weight: 700;
      min-width: 150px;
      vertical-align: middle;
    }

    /* Sticky Row 1: Staff Names */
    .sil-sheet-group-row th {
      position: sticky;
      top: 0;
      z-index: 3;
      height: 46px;
      box-sizing: border-box;
      background: #f0f3f7;
      border-bottom: 1px solid #d0d7de;
      border-right: 2px solid #cbd5e1;
      padding: 0.35rem 0.75rem;
      vertical-align: middle;
    }

    .sil-sheet-staff-name {
      display: block;
      font-weight: 700;
      font-size: 0.86rem;
      color: var(--text-main, #1f2328);
      max-width: 185px;
      margin: 0 auto;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .sil-sheet-staff-role {
      display: block;
      font-size: 0.72rem;
      font-weight: 500;
      color: var(--text-muted, #656d76);
      max-width: 185px;
      margin: 0 auto;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    /* Sticky Row 2: Sign In / Sign Out subheaders */
    .sil-sheet-sub-row th {
      position: sticky;
      top: 46px;
      z-index: 3;
      background: #f8fafc;
      border-bottom: 2px solid #cbd5e1;
      font-size: 0.74rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      color: var(--text-muted, #656d76);
      min-width: 86px;
    }

    .sil-sheet-sub-row th.is-group-end,
    .sil-sheet-table tbody td.is-group-end {
      border-right: 2px solid #cbd5e1;
    }

    /* Sticky Left Date Column */
    .sil-sheet-date-cell {
      position: sticky;
      left: 0;
      z-index: 2;
      background: #fbfcfd !important;
      border-right: 2px solid #cbd5e1 !important;
      text-align: left !important;
      font-weight: 600;
      color: var(--text-main, #1f2328);
    }

    .sil-sheet-table tbody tr:nth-child(even) td {
      background: #fafbfc;
    }

    .sil-sheet-table tbody tr:nth-child(even) .sil-sheet-date-cell {
      background: #f4f6f9 !important;
    }

    .sil-sheet-table tbody tr:hover td {
      background: #eef6ff !important;
    }

    .sil-sheet-table tbody tr:hover .sil-sheet-date-cell {
      background: #e1effe !important;
    }

    .sil-sheet-multi {
      display: flex;
      flex-direction: column;
      gap: 2px;
      line-height: 1.25;
    }
  `;
  document.head.appendChild(style);
}

/* =========================================================
   Formatting & Math Helpers
   ========================================================= */

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeNameKey(firstName, lastName) {
  const f = String(firstName ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  const l = String(lastName ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  return `${f}|${l}`;
}

function timeToSeconds(timeStr, meridiem = '') {
  const [rawH = '0', rawM = '0', rawS = '0'] = String(timeStr).split(':');
  let hh = Number(rawH);
  const mm = Number(rawM);
  const ss = Number(rawS);
  const period = String(meridiem || '').trim().toLowerCase();

  if (period === 'pm' && hh < 12) {
    hh += 12;
  } else if (period === 'am' && hh === 12) {
    hh = 0;
  }

  return hh * 3600 + mm * 60 + ss;
}

function formatTime12h(totalSeconds, includeSeconds = false) {
  if (totalSeconds == null || Number.isNaN(totalSeconds)) return null;
  const clamped = Math.max(0, Math.min(86399, Math.round(totalSeconds)));
  const hours24 = Math.floor(clamped / 3600) % 24;
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  const period = hours24 >= 12 ? 'pm' : 'am';
  const hours12 = hours24 % 12 || 12;

  const base = `${hours12}:${String(minutes).padStart(2, '0')}`;
  return includeSeconds
    ? `${base}:${String(seconds).padStart(2, '0')} ${period}`
    : `${base} ${period}`;
}

function formatDisplayDate(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const weekday = dt.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
  const formatted = dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC'
  });
  return { weekday, formatted };
}

function computeMedianSeconds(logs) {
  if (!logs || logs.length === 0) return null;
  const sorted = logs.map((l) => l.timeSeconds).sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

function dateToUtcMs(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function parseLogCell(rawValue) {
  const text = String(rawValue ?? '').trim();
  if (!text) return null;

  const match = text.match(LOG_ENTRY_REGEX);
  if (!match) return null;

  const event = match[1].toUpperCase(); // 'SIGNED IN' or 'SIGNED OUT'
  const date = match[2]; // 'YYYY-MM-DD'
  const time = match[3];
  const meridiem = match[4] || '';
  const timeSeconds = timeToSeconds(time, meridiem);
  const dateMs = dateToUtcMs(date);

  return {
    event,
    date,
    time: formatTime12h(timeSeconds, true),
    timeSeconds,
    dateMs,
    exactMs: dateMs + timeSeconds * 1000
  };
}

/* =========================================================
   Sheet Fetching & Parsing
   ========================================================= */

async function fetchGvizGrid(spreadsheetId, tabName) {
  const gvizUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(
    spreadsheetId
  )}/gviz/tq?tqx=out:json&headers=0&sheet=${encodeURIComponent(tabName)}`;

  const response = await fetch(gvizUrl);
  if (!response.ok) {
    throw new Error(`Failed to fetch "${tabName}" sheet (HTTP ${response.status}).`);
  }

  const rawText = await response.text();
  const startIdx = rawText.indexOf('{');
  const endIdx = rawText.lastIndexOf('}');
  if (startIdx === -1 || endIdx === -1) {
    throw new Error(`Unexpected response format from Google Sheets for "${tabName}".`);
  }

  const gvizPayload = JSON.parse(rawText.slice(startIdx, endIdx + 1));
  const rows = gvizPayload?.table?.rows || [];

  return rows.map((row) =>
    (row.c || []).map((cell) => {
      if (!cell) return '';
      return cell.f != null && String(cell.v ?? '').startsWith('Date(')
        ? String(cell.f)
        : String(cell.v ?? '');
    })
  );
}

async function fetchRosterGrid() {
  const { appsScriptEndpoint, staffRoster } = SHEETS_CONFIG;
  const spreadsheetId = staffRoster.spreadsheetId;
  const rosterTab = staffRoster.tabs.roster;

  if (appsScriptEndpoint) {
    try {
      const url = new URL(appsScriptEndpoint);
      url.searchParams.set('action', 'getSignInLogs');
      url.searchParams.set('spreadsheetId', spreadsheetId);
      url.searchParams.set('tab', rosterTab);

      const res = await fetch(url.toString());
      if (res.ok) {
        const json = await res.json();
        if (json.status === 'success' && Array.isArray(json.grid)) {
          return json.grid;
        }
      }
    } catch (err) {
      console.warn('Apps Script getSignInLogs unavailable, falling back to gviz:', err);
    }
  }

  return fetchGvizGrid(spreadsheetId, rosterTab);
}

function buildRoleMapFromRows(rows) {
  const byFullKey = new Map();
  const byCombinedName = new Map();
  if (!Array.isArray(rows) || rows.length === 0) {
    return { byFullKey, byCombinedName };
  }

  const normHeader = (h) => String(h ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

  // Case 1: Array of objects (Apps Script JSON rows)
  if (!Array.isArray(rows[0]) && typeof rows[0] === 'object' && rows[0] !== null) {
    rows.forEach((row) => {
      let firstName = '';
      let lastName = '';
      let fullName = '';
      let role = '';

      Object.entries(row).forEach(([k, v]) => {
        const nk = normHeader(k);
        const val = String(v ?? '').trim();
        if (!val) return;
        if (nk === 'firstname' || nk === 'first') firstName = val;
        else if (nk === 'lastname' || nk === 'last') lastName = val;
        else if (nk === 'name' || nk === 'fullname' || nk === 'staffname') fullName = val;
        else if (nk === 'role' || nk === 'position' || nk === 'title' || nk === 'jobtitle') role = val;
      });

      if (!role) return;
      if (firstName || lastName) {
        byFullKey.set(normalizeNameKey(firstName, lastName), role);
        byCombinedName.set(`${firstName} ${lastName}`.trim().toLowerCase(), role);
      }
      if (fullName) {
        byCombinedName.set(fullName.toLowerCase(), role);
      }
    });
    return { byFullKey, byCombinedName };
  }

  // Case 2: 2D array (header row + data rows)
  const headers = (rows[0] || []).map(normHeader);
  const firstIdx = headers.findIndex((h) => h === 'firstname' || h === 'first');
  const lastIdx = headers.findIndex((h) => h === 'lastname' || h === 'last');
  const fullIdx = headers.findIndex((h) => h === 'name' || h === 'fullname' || h === 'staffname');
  const roleIdx = headers.findIndex((h) => h === 'role' || h === 'position' || h === 'title' || h === 'jobtitle');

  if (roleIdx === -1) return { byFullKey, byCombinedName };

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const role = String(r[roleIdx] ?? '').trim();
    if (!role) continue;

    const firstName = firstIdx !== -1 ? String(r[firstIdx] ?? '').trim() : '';
    const lastName = lastIdx !== -1 ? String(r[lastIdx] ?? '').trim() : '';
    const fullName = fullIdx !== -1 ? String(r[fullIdx] ?? '').trim() : '';

    if (firstName || lastName) {
      byFullKey.set(normalizeNameKey(firstName, lastName), role);
      byCombinedName.set(`${firstName} ${lastName}`.trim().toLowerCase(), role);
    }
    if (fullName) {
      byCombinedName.set(fullName.toLowerCase(), role);
    }
  }

  return { byFullKey, byCombinedName };
}

async function fetchStaffRoles() {
  const { appsScriptEndpoint, staffRoster } = SHEETS_CONFIG;
  const spreadsheetId = staffRoster.spreadsheetId;
  const allStaffTab = staffRoster.tabs.allStaff;

  const endpointsToTry = [
    staffRoster.appsScriptEndpoint,
    appsScriptEndpoint
  ].filter(Boolean);

  for (const endpoint of endpointsToTry) {
    try {
      const url = `${endpoint}?action=read&client=classroom&sheetId=${encodeURIComponent(
        spreadsheetId
      )}&tab=${encodeURIComponent(allStaffTab)}`;
      const res = await fetch(url);
      if (res.ok) {
        const json = await res.json();
        const rows = Array.isArray(json)
          ? json
          : Array.isArray(json?.data)
          ? json.data
          : Array.isArray(json?.rows)
          ? json.rows
          : null;
        if (rows && rows.length > 0) {
          const map = buildRoleMapFromRows(rows);
          if (map.byFullKey.size > 0 || map.byCombinedName.size > 0) {
            return map;
          }
        }
      }
    } catch (err) {
      console.warn('Apps Script role lookup fallback triggered:', err);
    }
  }

  try {
    const grid = await fetchGvizGrid(spreadsheetId, allStaffTab);
    return buildRoleMapFromRows(grid);
  } catch (err) {
    console.warn('Unable to fetch roles from "all staff" tab:', err);
    return { byFullKey: new Map(), byCombinedName: new Map() };
  }
}

/**
 * Row 0 = First Name, Row 1 = Last Name, Row 2 = Status, Rows 3+ = Sign-In/Out logs.
 */
function parseRosterGrid(grid, roleLookup) {
  if (!Array.isArray(grid) || grid.length < 2) return [];

  const firstNames = grid[0] || [];
  const lastNames = grid[1] || [];
  const statuses = grid[2] || [];
  const colCount = Math.max(firstNames.length, lastNames.length);
  const staffList = [];

  for (let c = 0; c < colCount; c++) {
    const firstName = String(firstNames[c] ?? '').trim();
    const lastName = String(lastNames[c] ?? '').trim();
    if (!firstName && !lastName) continue;

    const fullName = `${firstName} ${lastName}`.trim();
    const rawStatus = String(statuses[c] ?? '').trim().toLowerCase();
    const currentStatus = rawStatus === 'signed in' ? 'signed in' : 'signed out';

    const role =
      roleLookup.byFullKey.get(normalizeNameKey(firstName, lastName)) ||
      roleLookup.byCombinedName.get(fullName.toLowerCase()) ||
      '';

    const logs = [];
    const logsByDate = new Map();

    for (let r = 3; r < grid.length; r++) {
      const parsed = parseLogCell(grid[r]?.[c]);
      if (!parsed) continue;
      logs.push(parsed);

      if (!logsByDate.has(parsed.date)) {
        logsByDate.set(parsed.date, { ins: [], outs: [] });
      }
      const bucket = logsByDate.get(parsed.date);
      if (parsed.event === 'SIGNED IN') bucket.ins.push(parsed);
      else bucket.outs.push(parsed);
    }

    logsByDate.forEach((bucket) => {
      bucket.ins.sort((a, b) => a.timeSeconds - b.timeSeconds);
      bucket.outs.sort((a, b) => a.timeSeconds - b.timeSeconds);
    });

    staffList.push({
      id: c,
      firstName,
      lastName,
      fullName,
      role,
      currentStatus,
      logs,
      logsByDate
    });
  }

  return staffList;
}

/* =========================================================
   Main Module Render
   ========================================================= */

export async function render(container) {
  injectStyles();
  container.innerHTML = `<p>Loading staff sign-in logs...</p>`;

  let staffList = [];
  try {
    const [grid, roleLookup] = await Promise.all([
      fetchRosterGrid(),
      fetchStaffRoles()
    ]);
    staffList = parseRosterGrid(grid, roleLookup);
  } catch (error) {
    console.error('Error loading sign-in logs:', error);
    container.innerHTML = `
      <div class="sil-card sil-empty">
        <p><strong>Unable to load sign-in logs.</strong></p>
        <p style="margin-top: 0.4rem;">${escapeHtml(error.message)}</p>
      </div>
    `;
    return;
  }

  if (staffList.length === 0) {
    container.innerHTML = `
      <div class="sil-card sil-empty">
        No staff records were found on the <strong>Roster</strong> tab.
      </div>
    `;
    return;
  }

  const allDatesSet = new Set();
  staffList.forEach((person) => {
    person.logsByDate.forEach((_, dateStr) => allDatesSet.add(dateStr));
  });
  const allDatesSortedDesc = [...allDatesSet].sort((a, b) => b.localeCompare(a));

  const state = {
    searchQuery: '',
    staffSortCol: 'lastName', // 'firstName' | 'lastName' | 'role'
    staffSortDir: 'asc', // 'asc' | 'desc'
    selectedStaffId: null,

    // Detail date filter
    dateFilterMode: 'all', // 'all' | 'single' | 'range'
    singleDate: '',
    rangeStart: '',
    rangeEnd: '',

    // Independent sort settings for sign-ins and sign-outs
    // 'time-desc' (Latest -> Earliest), 'time-asc' (Earliest -> Latest),
    // 'date-desc' (Newest -> Oldest),   'date-asc' (Oldest -> Newest)
    signInSort: 'date-desc',
    signOutSort: 'date-desc',

    // Fullscreen spreadsheet state
    sheetOpen: false,
    sheetDateOrder: 'desc', // 'desc' | 'asc'
    sheetFromDate: '',
    sheetToDate: '',
    sheetStaffSearch: ''
  };

  function getSortedStaff(query = '') {
    const q = query.trim().toLowerCase();
    const filtered = staffList.filter((person) => {
      if (!q) return true;
      return (
        person.firstName.toLowerCase().includes(q) ||
        person.lastName.toLowerCase().includes(q) ||
        person.fullName.toLowerCase().includes(q) ||
        `${person.lastName}, ${person.firstName}`.toLowerCase().includes(q) ||
        person.role.toLowerCase().includes(q)
      );
    });

    const dir = state.staffSortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (state.staffSortCol === 'firstName') {
        cmp = a.firstName.localeCompare(b.firstName) || a.lastName.localeCompare(b.lastName);
      } else if (state.staffSortCol === 'lastName') {
        cmp = a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName);
      } else if (state.staffSortCol === 'role') {
        const ra = a.role || 'zzz';
        const rb = b.role || 'zzz';
        cmp = ra.localeCompare(rb) || a.lastName.localeCompare(b.lastName);
      }
      return cmp * dir;
    });
  }

  const initialOrdered = getSortedStaff();
  state.selectedStaffId = initialOrdered[0]?.id ?? staffList[0].id;

  container.innerHTML = `
    <div class="sil-shell">
      <div class="sil-topbar">
        <div>
          <div class="sil-topbar-title">Staff Sign-In Logs</div>
          <div class="sil-topbar-sub">
            ${staffList.length} staff members &bull; ${allDatesSortedDesc.length} recorded dates
          </div>
        </div>
        <button type="button" id="sil-open-sheet-btn" class="sil-see-all-btn">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="3" y="3" width="18" height="18" rx="2"></rect>
            <line x1="3" y1="9" x2="21" y2="9"></line>
            <line x1="3" y1="15" x2="21" y2="15"></line>
            <line x1="9" y1="3" x2="9" y2="21"></line>
            <line x1="15" y1="9" x2="15" y2="21"></line>
          </svg>
          <span>See All Data</span>
        </button>
      </div>

      <div class="sil-layout">
        <aside class="sil-card sil-directory">
          <div class="sil-directory-top">
            <div class="sil-directory-heading">
              <span>Staff Members</span>
              <span id="sil-staff-count-label"></span>
            </div>
            <input
              type="search"
              id="sil-staff-search"
              class="sil-search-input"
              placeholder="Search first name, last name, or role..."
              autocomplete="off"
            />
          </div>
          <div class="sil-staff-scroll" id="sil-staff-table-wrap"></div>
        </aside>

        <section id="sil-detail-panel" class="sil-detail"></section>
      </div>
    </div>

    <div id="sil-sheet-mount"></div>
  `;

  const searchInput = container.querySelector('#sil-staff-search');
  const staffCountLabel = container.querySelector('#sil-staff-count-label');
  const staffTableWrap = container.querySelector('#sil-staff-table-wrap');
  const detailPanelEl = container.querySelector('#sil-detail-panel');
  const openSheetBtn = container.querySelector('#sil-open-sheet-btn');
  const sheetMount = container.querySelector('#sil-sheet-mount');

  /* ---------------- Staff List Table ---------------- */

  function sortIndicator(activeCol, activeDir, col) {
    if (activeCol !== col) return '<span class="sil-sort-arrow">&#8693;</span>';
    return activeDir === 'asc'
      ? '<span class="sil-sort-arrow">&#9650;</span>'
      : '<span class="sil-sort-arrow">&#9660;</span>';
  }

  function renderStaffTable() {
    const visibleStaff = getSortedStaff(state.searchQuery);
    staffCountLabel.textContent =
      visibleStaff.length === staffList.length
        ? `${staffList.length}`
        : `${visibleStaff.length} of ${staffList.length}`;

    staffTableWrap.innerHTML = `
      <table class="sil-staff-table">
        <colgroup>
          <col style="width: 31%;" />
          <col style="width: 34%;" />
          <col style="width: 35%;" />
        </colgroup>
        <thead>
          <tr>
            <th>
              <button type="button" class="sil-th-btn ${state.staffSortCol === 'firstName' ? 'is-sorted' : ''}" data-staff-sort="firstName">
                <span>First Name</span>
                ${sortIndicator(state.staffSortCol, state.staffSortDir, 'firstName')}
              </button>
            </th>
            <th>
              <button type="button" class="sil-th-btn ${state.staffSortCol === 'lastName' ? 'is-sorted' : ''}" data-staff-sort="lastName">
                <span>Last Name</span>
                ${sortIndicator(state.staffSortCol, state.staffSortDir, 'lastName')}
              </button>
            </th>
            <th>
              <button type="button" class="sil-th-btn ${state.staffSortCol === 'role' ? 'is-sorted' : ''}" data-staff-sort="role">
                <span>Role</span>
                ${sortIndicator(state.staffSortCol, state.staffSortDir, 'role')}
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          ${
            visibleStaff.length === 0
              ? `<tr><td colspan="3" class="sil-empty">No matching staff members.</td></tr>`
              : visibleStaff
                  .map((person) => {
                    const isActive = person.id === state.selectedStaffId;
                    return `
                      <tr class="${isActive ? 'is-active' : ''}" data-staff-id="${person.id}" tabindex="0">
                        <td title="${escapeHtml(person.firstName)}">${escapeHtml(person.firstName)}</td>
                        <td title="${escapeHtml(person.lastName)}">${escapeHtml(person.lastName)}</td>
                        <td class="sil-role-cell" title="${escapeHtml(person.role || 'Unassigned')}">
                          ${person.role ? escapeHtml(person.role) : '<span class="sil-na">&mdash;</span>'}
                        </td>
                      </tr>
                    `;
                  })
                  .join('')
          }
        </tbody>
      </table>
    `;

    staffTableWrap.querySelectorAll('[data-staff-sort]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const col = btn.dataset.staffSort;
        if (state.staffSortCol === col) {
          state.staffSortDir = state.staffSortDir === 'asc' ? 'desc' : 'asc';
        } else {
          state.staffSortCol = col;
          state.staffSortDir = 'asc';
        }
        renderStaffTable();
      });
    });

    staffTableWrap.querySelectorAll('tbody tr[data-staff-id]').forEach((row) => {
      const selectRow = () => {
        const id = Number(row.dataset.staffId);
        if (id === state.selectedStaffId) return;
        state.selectedStaffId = id;
        renderStaffTable();
        renderDetailPanel();
      };
      row.addEventListener('click', selectRow);
      row.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectRow();
        }
      });
    });
  }

  /* ---------------- Staff Detail Panel ---------------- */

  function filterLogsByActiveDates(logs) {
    if (state.dateFilterMode === 'single' && state.singleDate) {
      return logs.filter((l) => l.date === state.singleDate);
    }
    if (state.dateFilterMode === 'range') {
      return logs.filter((l) => {
        if (state.rangeStart && l.date < state.rangeStart) return false;
        if (state.rangeEnd && l.date > state.rangeEnd) return false;
        return true;
      });
    }
    return logs;
  }

  function sortInstanceLogs(logs, sortMode) {
    return [...logs].sort((a, b) => {
      switch (sortMode) {
        case 'time-desc':
          return b.timeSeconds - a.timeSeconds || b.date.localeCompare(a.date);
        case 'time-asc':
          return a.timeSeconds - b.timeSeconds || b.date.localeCompare(a.date);
        case 'date-asc':
          return a.date.localeCompare(b.date) || a.timeSeconds - b.timeSeconds;
        case 'date-desc':
        default:
          return b.date.localeCompare(a.date) || b.timeSeconds - a.timeSeconds;
      }
    });
  }

  function buildInstanceCardHtml({ type, title, dotClass, logs, sortMode, selectId, colKeyPrefix }) {
    const sorted = sortInstanceLogs(logs, sortMode);
    const medianSec = computeMedianSeconds(logs);
    const medianFormatted = formatTime12h(medianSec);

    const [activeField, activeDir] = sortMode.split('-');

    return `
      <div class="sil-card">
        <div class="sil-log-card-head">
          <div class="sil-log-card-top">
            <span class="sil-log-label">
              <span class="sil-dot ${dotClass}"></span>
              ${escapeHtml(title)}
            </span>
            <span class="sil-count-pill">${logs.length} ${logs.length === 1 ? 'entry' : 'entries'}</span>
          </div>

          <div class="sil-median-box">
            <span class="sil-median-label">Median ${type === 'in' ? 'Sign-In' : 'Sign-Out'}</span>
            <span class="sil-median-value">
              ${medianFormatted ? escapeHtml(medianFormatted) : '<span class="sil-na">NA</span>'}
            </span>
          </div>

          <div class="sil-sort-row">
            <label for="${selectId}">Sort by</label>
            <select id="${selectId}" class="sil-sort-select" data-instance-sort="${type}">
              <option value="time-desc" ${sortMode === 'time-desc' ? 'selected' : ''}>Time: Latest &rarr; Earliest</option>
              <option value="time-asc" ${sortMode === 'time-asc' ? 'selected' : ''}>Time: Earliest &rarr; Latest</option>
              <option value="date-desc" ${sortMode === 'date-desc' ? 'selected' : ''}>Date: Newest &rarr; Oldest</option>
              <option value="date-asc" ${sortMode === 'date-asc' ? 'selected' : ''}>Date: Oldest &rarr; Newest</option>
            </select>
          </div>
        </div>

        <div class="sil-log-table-wrap">
          <table class="sil-log-table">
            <thead>
              <tr>
                <th>
                  <button
                    type="button"
                    class="sil-th-btn ${activeField === 'date' ? 'is-sorted' : ''}"
                    data-col-toggle="${colKeyPrefix}:date"
                  >
                    <span>Date</span>
                    ${sortIndicator(activeField, activeDir, 'date')}
                  </button>
                </th>
                <th style="width: 120px;">
                  <button
                    type="button"
                    class="sil-th-btn ${activeField === 'time' ? 'is-sorted' : ''}"
                    data-col-toggle="${colKeyPrefix}:time"
                  >
                    <span>Time</span>
                    ${sortIndicator(activeField, activeDir, 'time')}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              ${
                sorted.length === 0
                  ? `<tr><td colspan="2" class="sil-empty">No ${title.toLowerCase()} for this date selection.</td></tr>`
                  : sorted
                      .map((entry) => {
                        const { weekday, formatted } = formatDisplayDate(entry.date);
                        const timeLabel = formatTime12h(entry.timeSeconds);
                        return `
                          <tr>
                            <td><span class="sil-weekday">${escapeHtml(weekday)}</span>${escapeHtml(formatted)}</td>
                            <td class="sil-time-val" title="${escapeHtml(entry.time)}">${escapeHtml(timeLabel)}</td>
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
  }

  function renderDetailPanel() {
    const person = staffList.find((p) => p.id === state.selectedStaffId);
    if (!person) return;

    const filteredLogs = filterLogsByActiveDates(person.logs);
    const signIns = filteredLogs.filter((l) => l.event === 'SIGNED IN');
    const signOuts = filteredLogs.filter((l) => l.event === 'SIGNED OUT');
    const isCurrentlyIn = person.currentStatus === 'signed in';

    const hasActiveDateFilter =
      (state.dateFilterMode === 'single' && Boolean(state.singleDate)) ||
      (state.dateFilterMode === 'range' && (Boolean(state.rangeStart) || Boolean(state.rangeEnd)));

    let dateControlsHtml = '';
    if (state.dateFilterMode === 'single') {
      dateControlsHtml = `
        <div class="sil-date-inputs">
          <label class="sil-date-field">
            Date
            <input type="date" id="sil-single-date" value="${escapeHtml(state.singleDate)}" />
          </label>
          ${state.singleDate ? `<button type="button" class="sil-link-btn" id="sil-reset-dates">Clear</button>` : ''}
        </div>
      `;
    } else if (state.dateFilterMode === 'range') {
      dateControlsHtml = `
        <div class="sil-date-inputs">
          <label class="sil-date-field">
            From
            <input type="date" id="sil-range-start" value="${escapeHtml(state.rangeStart)}" />
          </label>
          <label class="sil-date-field">
            To
            <input type="date" id="sil-range-end" value="${escapeHtml(state.rangeEnd)}" />
          </label>
          ${
            state.rangeStart || state.rangeEnd
              ? `<button type="button" class="sil-link-btn" id="sil-reset-dates">Clear</button>`
              : ''
          }
        </div>
      `;
    } else {
      dateControlsHtml = `<span style="font-size: 0.82rem; color: var(--text-muted, #656d76);">Showing all logged dates</span>`;
    }

    detailPanelEl.innerHTML = `
      <div class="sil-card sil-person-header">
        <div>
          <div class="sil-person-name">${escapeHtml(person.fullName)}</div>
          <div class="sil-person-sub">
            ${person.role ? `<span class="sil-role-tag">${escapeHtml(person.role)}</span>` : ''}
            <span>${filteredLogs.length} of ${person.logs.length} total logs shown</span>
          </div>
        </div>
        <span class="sil-status-pill ${isCurrentlyIn ? 'is-in' : 'is-out'}">
          Currently ${escapeHtml(person.currentStatus)}
        </span>
      </div>

      <div class="sil-card sil-filter-bar">
        <div class="sil-segmented" role="tablist" aria-label="Date filter mode">
          <button type="button" class="sil-seg-btn ${state.dateFilterMode === 'all' ? 'is-active' : ''}" data-filter-mode="all">
            All Dates
          </button>
          <button type="button" class="sil-seg-btn ${state.dateFilterMode === 'single' ? 'is-active' : ''}" data-filter-mode="single">
            Specific Date
          </button>
          <button type="button" class="sil-seg-btn ${state.dateFilterMode === 'range' ? 'is-active' : ''}" data-filter-mode="range">
            Date Range
          </button>
        </div>
        ${dateControlsHtml}
      </div>

      <div class="sil-logs-grid">
        ${buildInstanceCardHtml({
          type: 'in',
          title: 'Sign-Ins',
          dotClass: 'sil-dot-in',
          logs: signIns,
          sortMode: state.signInSort,
          selectId: 'sil-sort-in',
          colKeyPrefix: 'in'
        })}
        ${buildInstanceCardHtml({
          type: 'out',
          title: 'Sign-Outs',
          dotClass: 'sil-dot-out',
          logs: signOuts,
          sortMode: state.signOutSort,
          selectId: 'sil-sort-out',
          colKeyPrefix: 'out'
        })}
      </div>

      ${
        hasActiveDateFilter && filteredLogs.length === 0
          ? `<div style="text-align: center;">
               <button type="button" class="sil-link-btn" id="sil-empty-reset">Reset to All Dates</button>
             </div>`
          : ''
      }
    `;

    detailPanelEl.querySelectorAll('[data-filter-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.filterMode;
        if (mode === state.dateFilterMode) return;
        state.dateFilterMode = mode;
        if (mode === 'all') {
          state.singleDate = '';
          state.rangeStart = '';
          state.rangeEnd = '';
        }
        renderDetailPanel();
      });
    });

    const singleDateInput = detailPanelEl.querySelector('#sil-single-date');
    if (singleDateInput) {
      singleDateInput.addEventListener('change', () => {
        state.singleDate = singleDateInput.value;
        renderDetailPanel();
      });
    }

    const rangeStartInput = detailPanelEl.querySelector('#sil-range-start');
    const rangeEndInput = detailPanelEl.querySelector('#sil-range-end');
    if (rangeStartInput) {
      rangeStartInput.addEventListener('change', () => {
        state.rangeStart = rangeStartInput.value;
        if (state.rangeEnd && state.rangeStart && state.rangeEnd < state.rangeStart) {
          state.rangeEnd = state.rangeStart;
        }
        renderDetailPanel();
      });
    }
    if (rangeEndInput) {
      rangeEndInput.addEventListener('change', () => {
        state.rangeEnd = rangeEndInput.value;
        if (state.rangeStart && state.rangeEnd && state.rangeStart > state.rangeEnd) {
          state.rangeStart = state.rangeEnd;
        }
        renderDetailPanel();
      });
    }

    const resetBtn = detailPanelEl.querySelector('#sil-reset-dates');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        state.singleDate = '';
        state.rangeStart = '';
        state.rangeEnd = '';
        renderDetailPanel();
      });
    }

    const emptyResetBtn = detailPanelEl.querySelector('#sil-empty-reset');
    if (emptyResetBtn) {
      emptyResetBtn.addEventListener('click', () => {
        state.dateFilterMode = 'all';
        state.singleDate = '';
        state.rangeStart = '';
        state.rangeEnd = '';
        renderDetailPanel();
      });
    }

    detailPanelEl.querySelectorAll('[data-instance-sort]').forEach((select) => {
      select.addEventListener('change', () => {
        if (select.dataset.instanceSort === 'in') {
          state.signInSort = select.value;
        } else {
          state.signOutSort = select.value;
        }
        renderDetailPanel();
      });
    });

    detailPanelEl.querySelectorAll('[data-col-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [side, field] = btn.dataset.colToggle.split(':');
        const current = side === 'in' ? state.signInSort : state.signOutSort;
        const [curField, curDir] = current.split('-');
        const nextDir = curField === field && curDir === 'desc' ? 'asc' : 'desc';
        const nextVal = `${field}-${nextDir}`;

        if (side === 'in') state.signInSort = nextVal;
        else state.signOutSort = nextVal;
        renderDetailPanel();
      });
    });
  }

  /* ---------------- Fullscreen Spreadsheet Overlay ---------------- */

  function handleSheetEscape(e) {
    if (!state.sheetOpen || !document.body.contains(sheetMount)) {
      document.removeEventListener('keydown', handleSheetEscape);
      document.body.style.overflow = '';
      return;
    }
    if (e.key === 'Escape') {
      closeSpreadsheet();
    }
  }

  function closeSpreadsheet() {
    state.sheetOpen = false;
    sheetMount.innerHTML = '';
    document.body.style.overflow = '';
    document.removeEventListener('keydown', handleSheetEscape);
  }

  function formatCellEntries(entries) {
    if (!entries || entries.length === 0) {
      return '<span class="sil-na">NA</span>';
    }
    if (entries.length === 1) {
      const label = formatTime12h(entries[0].timeSeconds);
      return `<span title="${escapeHtml(entries[0].time)}">${escapeHtml(label)}</span>`;
    }
    return `<div class="sil-sheet-multi">${entries
      .map((e) => `<span title="${escapeHtml(e.time)}">${escapeHtml(formatTime12h(e.timeSeconds))}</span>`)
      .join('')}</div>`;
  }

  function renderSpreadsheetBody(tableWrap) {
    const q = state.sheetStaffSearch.trim().toLowerCase();
    const sheetStaff = [...staffList]
      .sort((a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName))
      .filter((p) => {
        if (!q) return true;
        return p.fullName.toLowerCase().includes(q) || p.role.toLowerCase().includes(q);
      });

    let dates = [...allDatesSortedDesc];
    if (state.sheetFromDate) dates = dates.filter((d) => d >= state.sheetFromDate);
    if (state.sheetToDate) dates = dates.filter((d) => d <= state.sheetToDate);
    if (state.sheetDateOrder === 'asc') dates.reverse();

    const metaEl = sheetMount.querySelector('#sil-sheet-meta');
    if (metaEl) {
      metaEl.textContent = `${sheetStaff.length} staff · ${dates.length} dates`;
    }

    if (sheetStaff.length === 0 || dates.length === 0) {
      tableWrap.innerHTML = `
        <div class="sil-empty" style="padding-top: 3rem;">
          No records match the current spreadsheet filters.
        </div>
      `;
      return;
    }

    const groupHeaders = sheetStaff
      .map(
        (person) => `
          <th colspan="2" title="${escapeHtml(person.fullName)}${person.role ? ` (${escapeHtml(person.role)})` : ''}">
            <span class="sil-sheet-staff-name">${escapeHtml(person.fullName)}</span>
            ${person.role ? `<span class="sil-sheet-staff-role">${escapeHtml(person.role)}</span>` : ''}
          </th>
        `
      )
      .join('');

    const subHeaders = sheetStaff
      .map(
        () => `
          <th>Sign In</th>
          <th class="is-group-end">Sign Out</th>
        `
      )
      .join('');

    const bodyRows = dates
      .map((dateStr) => {
        const { weekday, formatted } = formatDisplayDate(dateStr);
        const cells = sheetStaff
          .map((person) => {
            const dayData = person.logsByDate.get(dateStr);
            return `
              <td>${formatCellEntries(dayData?.ins)}</td>
              <td class="is-group-end">${formatCellEntries(dayData?.outs)}</td>
            `;
          })
          .join('');

        return `
          <tr>
            <td class="sil-sheet-date-cell">
              <span class="sil-weekday">${escapeHtml(weekday)}</span>${escapeHtml(formatted)}
            </td>
            ${cells}
          </tr>
        `;
      })
      .join('');

    tableWrap.innerHTML = `
      <table class="sil-sheet-table">
        <thead>
          <tr class="sil-sheet-group-row">
            <th rowspan="2" class="sil-sheet-corner">Date</th>
            ${groupHeaders}
          </tr>
          <tr class="sil-sheet-sub-row">
            ${subHeaders}
          </tr>
        </thead>
        <tbody>
          ${bodyRows}
        </tbody>
      </table>
    `;
  }

  function openSpreadsheet() {
    state.sheetOpen = true;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleSheetEscape);

    sheetMount.innerHTML = `
      <div class="sil-sheet-overlay" role="dialog" aria-modal="true" aria-label="All Staff Sign-In Data Spreadsheet">
        <div class="sil-sheet-toolbar">
          <div class="sil-sheet-title-group">
            <span class="sil-sheet-title">All Staff Sign-In Data</span>
            <span class="sil-sheet-meta" id="sil-sheet-meta"></span>
          </div>

          <div class="sil-sheet-controls">
            <input
              type="search"
              id="sil-sheet-staff-search"
              class="sil-sheet-search"
              placeholder="Filter staff columns..."
              value="${escapeHtml(state.sheetStaffSearch)}"
              autocomplete="off"
            />
            <label class="sil-date-field">
              From
              <input type="date" id="sil-sheet-from" value="${escapeHtml(state.sheetFromDate)}" />
            </label>
            <label class="sil-date-field">
              To
              <input type="date" id="sil-sheet-to" value="${escapeHtml(state.sheetToDate)}" />
            </label>
            <button type="button" id="sil-sheet-order-btn" class="sil-sheet-btn">
              Dates: ${state.sheetDateOrder === 'desc' ? 'Newest &rarr; Oldest' : 'Oldest &rarr; Newest'}
            </button>
            <button type="button" id="sil-sheet-clear-btn" class="sil-sheet-btn">Reset</button>
            <button type="button" id="sil-sheet-close-btn" class="sil-sheet-btn sil-sheet-close">
              Close (Esc)
            </button>
          </div>
        </div>

        <div class="sil-sheet-scroll" id="sil-sheet-table-wrap"></div>
      </div>
    `;

    const tableWrap = sheetMount.querySelector('#sil-sheet-table-wrap');
    const sheetSearch = sheetMount.querySelector('#sil-sheet-staff-search');
    const fromInput = sheetMount.querySelector('#sil-sheet-from');
    const toInput = sheetMount.querySelector('#sil-sheet-to');
    const orderBtn = sheetMount.querySelector('#sil-sheet-order-btn');
    const clearBtn = sheetMount.querySelector('#sil-sheet-clear-btn');
    const closeBtn = sheetMount.querySelector('#sil-sheet-close-btn');

    renderSpreadsheetBody(tableWrap);

    sheetSearch.addEventListener('input', () => {
      state.sheetStaffSearch = sheetSearch.value;
      renderSpreadsheetBody(tableWrap);
    });

    fromInput.addEventListener('change', () => {
      state.sheetFromDate = fromInput.value;
      if (state.sheetToDate && state.sheetFromDate && state.sheetToDate < state.sheetFromDate) {
        state.sheetToDate = state.sheetFromDate;
        toInput.value = state.sheetToDate;
      }
      renderSpreadsheetBody(tableWrap);
    });

    toInput.addEventListener('change', () => {
      state.sheetToDate = toInput.value;
      if (state.sheetFromDate && state.sheetToDate && state.sheetFromDate > state.sheetToDate) {
        state.sheetFromDate = state.sheetToDate;
        fromInput.value = state.sheetFromDate;
      }
      renderSpreadsheetBody(tableWrap);
    });

    orderBtn.addEventListener('click', () => {
      state.sheetDateOrder = state.sheetDateOrder === 'desc' ? 'asc' : 'desc';
      orderBtn.innerHTML = `Dates: ${
        state.sheetDateOrder === 'desc' ? 'Newest &rarr; Oldest' : 'Oldest &rarr; Newest'
      }`;
      renderSpreadsheetBody(tableWrap);
    });

    clearBtn.addEventListener('click', () => {
      state.sheetStaffSearch = '';
      state.sheetFromDate = '';
      state.sheetToDate = '';
      state.sheetDateOrder = 'desc';
      sheetSearch.value = '';
      fromInput.value = '';
      toInput.value = '';
      orderBtn.innerHTML = 'Dates: Newest &rarr; Oldest';
      renderSpreadsheetBody(tableWrap);
    });

    closeBtn.addEventListener('click', closeSpreadsheet);
  }

  /* ---------------- Wire Top-Level Listeners ---------------- */

  searchInput.addEventListener('input', () => {
    state.searchQuery = searchInput.value;
    renderStaffTable();
  });

  openSheetBtn.addEventListener('click', openSpreadsheet);

  renderStaffTable();
  renderDetailPanel();
}
