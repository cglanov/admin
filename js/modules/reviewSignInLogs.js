import { SHEETS_CONFIG } from '../config/sheets.config.js';

const STYLE_ELEMENT_ID = 'review-sign-in-logs-styles';

const LOG_ENTRY_REGEX = /^(SIGNED IN|SIGNED OUT):\s*(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2})$/i;

function injectStyles() {
  if (document.getElementById(STYLE_ELEMENT_ID)) return;

  const style = document.createElement('style');
  style.id = STYLE_ELEMENT_ID;
  style.textContent = `
    .sil-layout {
      display: grid;
      grid-template-columns: 280px 1fr;
      gap: 1.5rem;
      align-items: start;
    }

    @media (max-width: 860px) {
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

    .sil-sidebar {
      display: flex;
      flex-direction: column;
      max-height: calc(100vh - 150px);
      min-height: 420px;
    }

    .sil-sidebar-header {
      padding: 1rem;
      border-bottom: 1px solid var(--border, #d0d7de);
      background: #fbfcfd;
    }

    .sil-sidebar-title {
      font-size: 0.95rem;
      font-weight: 700;
      margin-bottom: 0.6rem;
      color: var(--text-main, #1f2328);
    }

    .sil-search-input {
      width: 100%;
      padding: 0.55rem 0.75rem;
      font-size: 0.9rem;
      border: 1px solid var(--border, #d0d7de);
      border-radius: 8px;
      outline: none;
      background: var(--surface, #ffffff);
      color: var(--text-main, #1f2328);
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }

    .sil-search-input:focus {
      border-color: var(--accent, #0969da);
      box-shadow: 0 0 0 3px rgba(9, 105, 218, 0.12);
    }

    .sil-staff-list {
      overflow-y: auto;
      flex: 1;
      padding: 0.4rem;
    }

    .sil-staff-item {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      padding: 0.65rem 0.8rem;
      margin-bottom: 0.25rem;
      border: 1px solid transparent;
      border-radius: 8px;
      background: transparent;
      color: var(--text-main, #1f2328);
      font-size: 0.92rem;
      font-weight: 500;
      text-align: left;
      cursor: pointer;
      transition: background 0.12s ease, border-color 0.12s ease;
    }

    .sil-staff-item:hover {
      background: var(--bg, #f6f8fa);
    }

    .sil-staff-item.is-active {
      background: rgba(9, 105, 218, 0.08);
      border-color: var(--accent, #0969da);
      color: var(--accent, #0969da);
      font-weight: 600;
    }

    .sil-staff-count {
      font-size: 0.78rem;
      color: var(--text-muted, #656d76);
      background: var(--bg, #f6f8fa);
      border: 1px solid var(--border, #d0d7de);
      border-radius: 999px;
      padding: 0.1rem 0.5rem;
      flex-shrink: 0;
    }

    .sil-main {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
      min-width: 0;
    }

    .sil-header-bar {
      padding: 1.1rem 1.4rem;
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

    .sil-person-meta {
      font-size: 0.86rem;
      color: var(--text-muted, #656d76);
      margin-top: 0.15rem;
    }

    .sil-status-pill {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      padding: 0.3rem 0.75rem;
      border-radius: 999px;
      font-size: 0.8rem;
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

    /* Chart Card */
    .sil-chart-card {
      padding: 1.2rem 1.4rem;
    }

    .sil-section-header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      margin-bottom: 0.9rem;
    }

    .sil-section-title {
      font-size: 1rem;
      font-weight: 700;
      color: var(--text-main, #1f2328);
    }

    .sil-legend {
      display: flex;
      align-items: center;
      gap: 1rem;
      font-size: 0.82rem;
      color: var(--text-muted, #656d76);
    }

    .sil-legend-item {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
    }

    .sil-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      display: inline-block;
    }

    .sil-chart-wrapper {
      position: relative;
      width: 100%;
    }

    .sil-chart-svg {
      width: 100%;
      height: 270px;
      display: block;
      overflow: visible;
    }

    .sil-chart-tooltip {
      position: absolute;
      pointer-events: none;
      background: #1f2328;
      color: #ffffff;
      padding: 0.45rem 0.65rem;
      border-radius: 6px;
      font-size: 0.8rem;
      line-height: 1.35;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
      transform: translate(-50%, -115%);
      white-space: nowrap;
      z-index: 10;
      opacity: 0;
      transition: opacity 0.1s ease;
    }

    .sil-chart-tooltip.is-visible {
      opacity: 1;
    }

    /* Filter + Table Grid */
    .sil-lower-grid {
      display: grid;
      grid-template-columns: 270px 1fr;
      gap: 1.25rem;
      align-items: start;
    }

    @media (max-width: 1020px) {
      .sil-lower-grid {
        grid-template-columns: 1fr;
      }
    }

    /* Calendar Widget */
    .sil-calendar-card {
      padding: 1rem;
    }

    .sil-cal-nav {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 0.65rem;
    }

    .sil-cal-month-label {
      font-size: 0.92rem;
      font-weight: 700;
    }

    .sil-cal-nav-btn {
      border: 1px solid var(--border, #d0d7de);
      background: var(--surface, #ffffff);
      border-radius: 6px;
      width: 28px;
      height: 28px;
      cursor: pointer;
      font-weight: 700;
      color: var(--text-main, #1f2328);
    }

    .sil-cal-nav-btn:hover {
      background: var(--bg, #f6f8fa);
    }

    .sil-cal-weekdays,
    .sil-cal-days {
      display: grid;
      grid-template-columns: repeat(7, 1fr);
      gap: 2px;
      text-align: center;
    }

    .sil-cal-weekdays span {
      font-size: 0.72rem;
      font-weight: 700;
      color: var(--text-muted, #656d76);
      padding-bottom: 0.3rem;
    }

    .sil-cal-day {
      position: relative;
      height: 32px;
      border: 1px solid transparent;
      border-radius: 6px;
      background: transparent;
      font-size: 0.82rem;
      color: var(--text-main, #1f2328);
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .sil-cal-day:hover:not(:disabled) {
      background: var(--bg, #f6f8fa);
      border-color: var(--border, #d0d7de);
    }

    .sil-cal-day.is-outside {
      color: #afb8c1;
    }

    .sil-cal-day.has-log::after {
      content: '';
      position: absolute;
      bottom: 3px;
      width: 4px;
      height: 4px;
      border-radius: 50%;
      background: var(--accent, #0969da);
    }

    .sil-cal-day.is-in-range {
      background: rgba(9, 105, 218, 0.12);
    }

    .sil-cal-day.is-selected {
      background: var(--accent, #0969da);
      color: #ffffff;
      font-weight: 700;
    }

    .sil-cal-day.is-selected::after {
      background: #ffffff;
    }

    .sil-cal-inputs {
      margin-top: 0.85rem;
      padding-top: 0.8rem;
      border-top: 1px solid var(--border, #d0d7de);
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }

    .sil-cal-input-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      font-size: 0.8rem;
      color: var(--text-muted, #656d76);
    }

    .sil-cal-input-row input[type="date"] {
      padding: 0.3rem 0.45rem;
      border: 1px solid var(--border, #d0d7de);
      border-radius: 6px;
      font-size: 0.8rem;
      color: var(--text-main, #1f2328);
    }

    .sil-clear-btn {
      margin-top: 0.35rem;
      width: 100%;
      padding: 0.4rem 0.65rem;
      font-size: 0.82rem;
    }

    /* Sortable Table */
    .sil-table-card {
      overflow-x: auto;
    }

    .sil-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.9rem;
    }

    .sil-table th {
      background: #fbfcfd;
      border-bottom: 1px solid var(--border, #d0d7de);
      text-align: left;
      padding: 0;
    }

    .sil-sort-btn {
      width: 100%;
      padding: 0.75rem 1rem;
      border: none;
      background: transparent;
      font-size: 0.84rem;
      font-weight: 700;
      color: var(--text-main, #1f2328);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.4rem;
      cursor: pointer;
      text-align: left;
    }

    .sil-sort-btn:hover {
      background: var(--bg, #f6f8fa);
      color: var(--accent, #0969da);
    }

    .sil-sort-indicator {
      font-size: 0.75rem;
      color: var(--text-muted, #656d76);
    }

    .sil-sort-btn.is-sorted .sil-sort-indicator {
      color: var(--accent, #0969da);
    }

    .sil-table td {
      padding: 0.7rem 1rem;
      border-bottom: 1px solid #eaeef2;
      color: var(--text-main, #1f2328);
    }

    .sil-table tbody tr:last-child td {
      border-bottom: none;
    }

    .sil-table tbody tr:hover {
      background: #f8fafc;
    }

    .sil-event-badge {
      display: inline-block;
      padding: 0.2rem 0.55rem;
      border-radius: 6px;
      font-size: 0.78rem;
      font-weight: 700;
      letter-spacing: 0.02em;
    }

    .sil-event-badge.is-in {
      background: #dafbe1;
      color: #116329;
    }

    .sil-event-badge.is-out {
      background: #fff8c5;
      color: #7d4e00;
    }

    .sil-empty-state {
      padding: 2rem 1.25rem;
      text-align: center;
      color: var(--text-muted, #656d76);
      font-size: 0.92rem;
    }
  `;
  document.head.appendChild(style);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function timeToSeconds(timeStr) {
  const [hh = '0', mm = '0', ss = '0'] = timeStr.split(':');
  return Number(hh) * 3600 + Number(mm) * 60 + Number(ss);
}

function secondsToTimeLabel(totalSeconds, includeSeconds = false) {
  const clamped = Math.max(0, Math.min(86399, Math.round(totalSeconds)));
  const hh = String(Math.floor(clamped / 3600)).padStart(2, '0');
  const mm = String(Math.floor((clamped % 3600) / 60)).padStart(2, '0');
  const ss = String(clamped % 60).padStart(2, '0');
  return includeSeconds ? `${hh}:${mm}:${ss}` : `${hh}:${mm}`;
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
  const date = match[2]; // 'yyyy-mm-dd'
  const time = match[3]; // 'hh:mm:ss'
  const timeSeconds = timeToSeconds(time);
  const dateMs = dateToUtcMs(date);

  return {
    event,
    date,
    time,
    timeSeconds,
    dateMs,
    exactMs: dateMs + timeSeconds * 1000
  };
}

/**
 * Converts the 2D Roster sheet matrix into structured staff objects.
 * Row 0 = First Name, Row 1 = Last Name, Row 2 = Status, Rows 3+ = Sign-In/Out logs.
 */
function parseRosterGrid(grid) {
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

    const rawStatus = String(statuses[c] ?? '').trim().toLowerCase();
    const currentStatus = rawStatus === 'signed in' ? 'signed in' : 'signed out';
    const logs = [];

    for (let r = 3; r < grid.length; r++) {
      const cell = grid[r]?.[c];
      const parsed = parseLogCell(cell);
      if (parsed) {
        logs.push(parsed);
      }
    }

    staffList.push({
      id: c,
      firstName,
      lastName,
      fullName: `${firstName} ${lastName}`.trim(),
      currentStatus,
      logs
    });
  }

  return staffList;
}

/**
 * Fetches the Roster matrix from Apps Script first, with automatic fallback
 * to Google Sheets' public gviz endpoint (headers=0) so rows 1..N are preserved verbatim.
 */
async function fetchRosterGrid() {
  const { appsScriptEndpoint, staffRoster } = SHEETS_CONFIG;
  const spreadsheetId = staffRoster.spreadsheetId;
  const rosterTab = staffRoster.tabs.roster;

  // 1. Attempt Apps Script endpoint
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
      console.warn('Apps Script getSignInLogs unavailable, falling back to Google Sheets gviz feed:', err);
    }
  }

  // 2. Fallback: Google Sheets Visualization JSON feed with headers=0
  const gvizUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(
    spreadsheetId
  )}/gviz/tq?tqx=out:json&headers=0&sheet=${encodeURIComponent(rosterTab)}`;

  const response = await fetch(gvizUrl);
  if (!response.ok) {
    throw new Error(`Failed to fetch Roster sheet (HTTP ${response.status}).`);
  }

  const rawText = await response.text();
  const startIdx = rawText.indexOf('{');
  const endIdx = rawText.lastIndexOf('}');
  if (startIdx === -1 || endIdx === -1) {
    throw new Error('Unexpected response format from Google Sheets.');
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

/**
 * Renders the dynamic SVG line graph scaled by earliest/latest logged dates (X)
 * and earliest/latest logged times (Y), with separate lines for sign-in and sign-out times.
 */
function renderLineGraph(chartContainer, logs) {
  if (!logs || logs.length === 0) {
    chartContainer.innerHTML = `
      <div class="sil-empty-state">No logged times available to graph for this selection.</div>
    `;
    return;
  }

  // Sort chronologically for the line paths
  const ordered = [...logs].sort((a, b) => a.exactMs - b.exactMs);

  // Y-axis bounds: earliest and latest logged time-of-day for this staff member
  let minTimeSec = Math.min(...ordered.map((l) => l.timeSeconds));
  let maxTimeSec = Math.max(...ordered.map((l) => l.timeSeconds));
  if (minTimeSec === maxTimeSec) {
    minTimeSec = Math.max(0, minTimeSec - 1800);
    maxTimeSec = Math.min(86399, maxTimeSec + 1800);
  }

  // X-axis bounds: earliest and latest logged date for this staff member
  const earliestDateStr = ordered[0].date;
  const latestDateStr = ordered[ordered.length - 1].date;
  let minX = ordered[0].exactMs;
  let maxX = ordered[ordered.length - 1].exactMs;
  if (minX === maxX) {
    minX -= 12 * 3600 * 1000;
    maxX += 12 * 3600 * 1000;
  }

  const width = 760;
  const height = 260;
  const pad = { top: 18, right: 26, bottom: 42, left: 68 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const scaleX = (exactMs) =>
    pad.left + ((exactMs - minX) / (maxX - minX)) * plotW;

  const scaleY = (timeSec) =>
    pad.top + plotH - ((timeSec - minTimeSec) / (maxTimeSec - minTimeSec)) * plotH;

  // Build Y-axis ticks (5 evenly spaced ticks from earliest to latest logged time)
  const yTickCount = 4;
  const yTicks = [];
  for (let i = 0; i <= yTickCount; i++) {
    const val = minTimeSec + ((maxTimeSec - minTimeSec) * i) / yTickCount;
    yTicks.push({
      y: scaleY(val),
      label: secondsToTimeLabel(val, true)
    });
  }

  // Build X-axis ticks (up to 5 ticks spanning earliestDateStr to latestDateStr)
  const uniqueDates = [...new Set(ordered.map((l) => l.date))];
  const xTicks = [];
  if (uniqueDates.length === 1) {
    xTicks.push({ x: pad.left + plotW / 2, label: earliestDateStr });
  } else {
    const maxLabels = Math.min(5, uniqueDates.length);
    for (let i = 0; i < maxLabels; i++) {
      const ratio = i / (maxLabels - 1);
      const ms = minX + (maxX - minX) * ratio;
      const d = new Date(ms);
      const label =
        i === 0
          ? earliestDateStr
          : i === maxLabels - 1
          ? latestDateStr
          : d.toISOString().slice(0, 10);
      xTicks.push({
        x: pad.left + plotW * ratio,
        label
      });
    }
  }

  const points = ordered.map((entry) => ({
    x: scaleX(entry.exactMs),
    y: scaleY(entry.timeSeconds),
    entry
  }));

  const signInPoints = points.filter((p) => p.entry.event === 'SIGNED IN');
  const signOutPoints = points.filter((p) => p.entry.event === 'SIGNED OUT');

  const toPolylinePoints = (pts) =>
    pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  const signInLineSvg =
    signInPoints.length >= 2
      ? `
        <polyline
          fill="none"
          stroke="#1a7f37"
          stroke-width="2.2"
          stroke-linejoin="round"
          stroke-linecap="round"
          points="${toPolylinePoints(signInPoints)}"
        />
      `
      : '';

  const signOutLineSvg =
    signOutPoints.length >= 2
      ? `
        <polyline
          fill="none"
          stroke="#bf8700"
          stroke-width="2.2"
          stroke-linejoin="round"
          stroke-linecap="round"
          points="${toPolylinePoints(signOutPoints)}"
        />
      `
      : '';

  chartContainer.innerHTML = `
    <div class="sil-chart-wrapper">
      <div class="sil-chart-tooltip" id="sil-tooltip"></div>
      <svg class="sil-chart-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="Logged sign-in and sign-out times line graph">
        ${yTicks
          .map(
            (t) => `
          <line x1="${pad.left}" y1="${t.y.toFixed(1)}" x2="${width - pad.right}" y2="${t.y.toFixed(1)}" stroke="#eaeef2" stroke-width="1" />
          <text x="${pad.left - 10}" y="${(t.y + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="#656d76" font-family="monospace">${t.label}</text>
        `
          )
          .join('')}

        <line x1="${pad.left}" y1="${pad.top}" x2="${pad.left}" y2="${pad.top + plotH}" stroke="#d0d7de" stroke-width="1.2" />
        <line x1="${pad.left}" y1="${pad.top + plotH}" x2="${width - pad.right}" y2="${pad.top + plotH}" stroke="#d0d7de" stroke-width="1.2" />

        ${xTicks
          .map(
            (t) => `
          <line x1="${t.x.toFixed(1)}" y1="${pad.top + plotH}" x2="${t.x.toFixed(1)}" y2="${pad.top + plotH + 5}" stroke="#8c959f" stroke-width="1" />
          <text x="${t.x.toFixed(1)}" y="${pad.top + plotH + 20}" text-anchor="middle" font-size="11" fill="#656d76">${t.label}</text>
        `
          )
          .join('')}

        ${signInLineSvg}
        ${signOutLineSvg}

        ${points
          .map((p, idx) => {
            const fill = p.entry.event === 'SIGNED IN' ? '#1a7f37' : '#bf8700';
            return `
            <circle
              class="sil-graph-point"
              data-idx="${idx}"
              cx="${p.x.toFixed(1)}"
              cy="${p.y.toFixed(1)}"
              r="4.5"
              fill="${fill}"
              stroke="#ffffff"
              stroke-width="1.5"
              style="cursor: pointer;"
            />
          `;
          })
          .join('')}
      </svg>
    </div>
  `;

  const wrapper = chartContainer.querySelector('.sil-chart-wrapper');
  const tooltip = chartContainer.querySelector('#sil-tooltip');
  const circles = chartContainer.querySelectorAll('.sil-graph-point');

  circles.forEach((circle) => {
    circle.addEventListener('mouseenter', () => {
      const idx = Number(circle.dataset.idx);
      const pt = points[idx];
      if (!pt) return;

      circle.setAttribute('r', '6.5');
      tooltip.innerHTML = `
        <strong>${escapeHtml(pt.entry.event)}</strong><br/>
        ${escapeHtml(pt.entry.date)} &bull; ${escapeHtml(pt.entry.time)}
      `;

      const rect = wrapper.getBoundingClientRect();
      const leftPct = (pt.x / width) * rect.width;
      const topPct = (pt.y / height) * rect.height;
      tooltip.style.left = `${leftPct}px`;
      tooltip.style.top = `${topPct}px`;
      tooltip.classList.add('is-visible');
    });

    circle.addEventListener('mouseleave', () => {
      circle.setAttribute('r', '4.5');
      tooltip.classList.remove('is-visible');
    });
  });
}

/**
 * Renders the interactive monthly calendar filter widget.
 */
function renderCalendarWidget(container, state, loggedDateSet, onDateRangeChange) {
  const year = state.calendarYear;
  const month = state.calendarMonth; // 0-11
  const monthName = new Date(year, month, 1).toLocaleString('en-US', {
    month: 'long',
    year: 'numeric'
  });

  const firstDayOfWeek = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, month, 0).getDate();

  const cells = [];

  // Leading days from previous month
  for (let i = firstDayOfWeek - 1; i >= 0; i--) {
    const d = daysInPrevMonth - i;
    const prevDate = new Date(year, month - 1, d);
    cells.push({ iso: prevDate.toISOString().slice(0, 10), day: d, outside: true });
  }

  // Current month days
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    cells.push({ iso, day: d, outside: false });
  }

  // Trailing days to fill 35 or 42 grid slots
  const totalSlots = cells.length <= 35 ? 35 : 42;
  let nextDay = 1;
  while (cells.length < totalSlots) {
    const nextDate = new Date(year, month + 1, nextDay);
    cells.push({ iso: nextDate.toISOString().slice(0, 10), day: nextDay, outside: true });
    nextDay++;
  }

  container.innerHTML = `
    <div class="sil-cal-nav">
      <button type="button" class="sil-cal-nav-btn" data-cal-nav="-1" aria-label="Previous Month">&lsaquo;</button>
      <span class="sil-cal-month-label">${escapeHtml(monthName)}</span>
      <button type="button" class="sil-cal-nav-btn" data-cal-nav="1" aria-label="Next Month">&rsaquo;</button>
    </div>

    <div class="sil-cal-weekdays">
      <span>Su</span><span>Mo</span><span>Tu</span><span>We</span><span>Th</span><span>Fr</span><span>Sa</span>
    </div>

    <div class="sil-cal-days">
      ${cells
        .map((cell) => {
          const hasLog = loggedDateSet.has(cell.iso);
          const isStart = state.filterStartDate === cell.iso;
          const isEnd = state.filterEndDate === cell.iso;
          const isSelected = isStart || isEnd;
          const isInRange =
            state.filterStartDate &&
            state.filterEndDate &&
            cell.iso > state.filterStartDate &&
            cell.iso < state.filterEndDate;

          const classes = [
            'sil-cal-day',
            cell.outside ? 'is-outside' : '',
            hasLog ? 'has-log' : '',
            isInRange ? 'is-in-range' : '',
            isSelected ? 'is-selected' : ''
          ]
            .filter(Boolean)
            .join(' ');

          return `<button type="button" class="${classes}" data-date="${cell.iso}">${cell.day}</button>`;
        })
        .join('')}
    </div>

    <div class="sil-cal-inputs">
      <div class="sil-cal-input-row">
        <label for="sil-date-from">From</label>
        <input type="date" id="sil-date-from" value="${escapeHtml(state.filterStartDate)}" />
      </div>
      <div class="sil-cal-input-row">
        <label for="sil-date-to">To</label>
        <input type="date" id="sil-date-to" value="${escapeHtml(state.filterEndDate)}" />
      </div>
      <button type="button" class="btn-secondary sil-clear-btn" id="sil-clear-dates">
        Show All Dates
      </button>
    </div>
  `;

  container.querySelectorAll('[data-cal-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const delta = Number(btn.dataset.calNav);
      const updated = new Date(state.calendarYear, state.calendarMonth + delta, 1);
      state.calendarYear = updated.getFullYear();
      state.calendarMonth = updated.getMonth();
      renderCalendarWidget(container, state, loggedDateSet, onDateRangeChange);
    });
  });

  container.querySelectorAll('[data-date]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const clicked = btn.dataset.date;
      if (!state.filterStartDate || (state.filterStartDate && state.filterEndDate && state.filterStartDate !== state.filterEndDate)) {
        // Start a new single-day selection
        onDateRangeChange(clicked, clicked);
      } else if (clicked === state.filterStartDate) {
        // Clicking the already-selected single date clears filter
        onDateRangeChange('', '');
      } else {
        // Complete a range selection
        const [start, end] = clicked < state.filterStartDate
          ? [clicked, state.filterStartDate]
          : [state.filterStartDate, clicked];
        onDateRangeChange(start, end);
      }
    });
  });

  const fromInput = container.querySelector('#sil-date-from');
  const toInput = container.querySelector('#sil-date-to');
  const clearBtn = container.querySelector('#sil-clear-dates');

  fromInput.addEventListener('change', () => {
    const start = fromInput.value;
    const end = state.filterEndDate && start && state.filterEndDate < start ? start : state.filterEndDate;
    onDateRangeChange(start, end);
  });

  toInput.addEventListener('change', () => {
    const end = toInput.value;
    const start = state.filterStartDate && end && state.filterStartDate > end ? end : state.filterStartDate;
    onDateRangeChange(start, end);
  });

  clearBtn.addEventListener('click', () => {
    onDateRangeChange('', '');
  });
}

export async function render(container) {
  injectStyles();
  container.innerHTML = `<p>Loading staff sign-in logs...</p>`;

  let staffList = [];
  try {
    const grid = await fetchRosterGrid();
    staffList = parseRosterGrid(grid);
  } catch (error) {
    console.error('Error loading sign-in logs:', error);
    container.innerHTML = `
      <div class="sil-card sil-empty-state">
        <p><strong>Unable to load sign-in logs.</strong></p>
        <p style="margin-top: 0.4rem;">${escapeHtml(error.message)}</p>
      </div>
    `;
    return;
  }

  if (staffList.length === 0) {
    container.innerHTML = `
      <div class="sil-card sil-empty-state">
        No staff records were found on the <strong>Roster</strong> tab.
      </div>
    `;
    return;
  }

  const now = new Date();
  const state = {
    searchQuery: '',
    selectedStaffId: staffList[0].id,
    sortColumn: 'date', // 'date' | 'event' | 'time'
    sortDirection: 'desc', // 'asc' | 'desc'
    filterStartDate: '',
    filterEndDate: '',
    calendarYear: now.getFullYear(),
    calendarMonth: now.getMonth()
  };

  function syncCalendarMonthToStaff(person) {
    if (!person || person.logs.length === 0) return;
    const latest = [...person.logs].sort((a, b) => b.exactMs - a.exactMs)[0];
    const [y, m] = latest.date.split('-').map(Number);
    state.calendarYear = y;
    state.calendarMonth = m - 1;
  }

  syncCalendarMonthToStaff(staffList[0]);

  container.innerHTML = `
    <div class="sil-layout">
      <aside class="sil-card sil-sidebar">
        <div class="sil-sidebar-header">
          <div class="sil-sidebar-title">Staff Directory</div>
          <input
            type="search"
            id="sil-staff-search"
            class="sil-search-input"
            placeholder="Search staff..."
            autocomplete="off"
          />
        </div>
        <div id="sil-staff-list" class="sil-staff-list"></div>
      </aside>

      <section id="sil-detail-panel" class="sil-main"></section>
    </div>
  `;

  const searchInput = container.querySelector('#sil-staff-search');
  const staffListEl = container.querySelector('#sil-staff-list');
  const detailPanelEl = container.querySelector('#sil-detail-panel');

  function renderSidebar() {
    const q = state.searchQuery.trim().toLowerCase();
    const filtered = staffList.filter((person) => {
      if (!q) return true;
      const full = person.fullName.toLowerCase();
      const reverse = `${person.lastName}, ${person.firstName}`.toLowerCase();
      return full.includes(q) || reverse.includes(q);
    });

    if (filtered.length === 0) {
      staffListEl.innerHTML = `<div class="sil-empty-state">No matching staff</div>`;
      return;
    }

    staffListEl.innerHTML = filtered
      .map((person) => {
        const activeClass = person.id === state.selectedStaffId ? 'is-active' : '';
        return `
          <button type="button" class="sil-staff-item ${activeClass}" data-staff-id="${person.id}">
            <span>${escapeHtml(person.fullName)}</span>
            <span class="sil-staff-count">${person.logs.length}</span>
          </button>
        `;
      })
      .join('');

    staffListEl.querySelectorAll('[data-staff-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.dataset.staffId);
        if (id === state.selectedStaffId) return;
        state.selectedStaffId = id;
        state.filterStartDate = '';
        state.filterEndDate = '';
        const selected = staffList.find((p) => p.id === id);
        syncCalendarMonthToStaff(selected);
        renderSidebar();
        renderDetailPanel();
      });
    });
  }

  function getFilteredAndSortedLogs(person) {
    let logs = person.logs;

    if (state.filterStartDate) {
      logs = logs.filter((l) => l.date >= state.filterStartDate);
    }
    if (state.filterEndDate) {
      logs = logs.filter((l) => l.date <= state.filterEndDate);
    }

    const dir = state.sortDirection === 'asc' ? 1 : -1;
    return [...logs].sort((a, b) => {
      let cmp = 0;
      if (state.sortColumn === 'date') {
        cmp = a.date.localeCompare(b.date) || a.timeSeconds - b.timeSeconds;
      } else if (state.sortColumn === 'event') {
        cmp = a.event.localeCompare(b.event) || a.exactMs - b.exactMs;
      } else if (state.sortColumn === 'time') {
        cmp = a.timeSeconds - b.timeSeconds || a.date.localeCompare(b.date);
      }
      return cmp * dir;
    });
  }

  function renderDetailPanel() {
    const person = staffList.find((p) => p.id === state.selectedStaffId);
    if (!person) return;

    const visibleLogs = getFilteredAndSortedLogs(person);
    const loggedDateSet = new Set(person.logs.map((l) => l.date));
    const isCurrentlyIn = person.currentStatus === 'signed in';

    const sortIndicator = (col) => {
      if (state.sortColumn !== col) return '<span class="sil-sort-indicator">&#8693;</span>';
      return state.sortDirection === 'asc'
        ? '<span class="sil-sort-indicator">&#9650;</span>'
        : '<span class="sil-sort-indicator">&#9660;</span>';
    };

    const filterLabel =
      state.filterStartDate && state.filterEndDate
        ? state.filterStartDate === state.filterEndDate
          ? `Filtered: ${state.filterStartDate}`
          : `Filtered: ${state.filterStartDate} to ${state.filterEndDate}`
        : state.filterStartDate
        ? `From ${state.filterStartDate}`
        : state.filterEndDate
        ? `Through ${state.filterEndDate}`
        : 'All logged dates';

    detailPanelEl.innerHTML = `
      <div class="sil-card sil-header-bar">
        <div>
          <div class="sil-person-name">${escapeHtml(person.fullName)}</div>
          <div class="sil-person-meta">
            Showing ${visibleLogs.length} of ${person.logs.length} log entries &bull; ${escapeHtml(filterLabel)}
          </div>
        </div>
        <span class="sil-status-pill ${isCurrentlyIn ? 'is-in' : 'is-out'}">
          Currently ${escapeHtml(person.currentStatus)}
        </span>
      </div>

      <div class="sil-card sil-chart-card">
        <div class="sil-section-header">
          <div class="sil-section-title">Logged Times Timeline</div>
          <div class="sil-legend">
            <span class="sil-legend-item"><span class="sil-dot" style="background:#1a7f37;"></span> SIGNED IN</span>
            <span class="sil-legend-item"><span class="sil-dot" style="background:#bf8700;"></span> SIGNED OUT</span>
          </div>
        </div>
        <div id="sil-chart-container"></div>
      </div>

      <div class="sil-lower-grid">
        <div class="sil-card sil-calendar-card" id="sil-calendar-container"></div>

        <div class="sil-card sil-table-card">
          <table class="sil-table">
            <thead>
              <tr>
                <th>
                  <button type="button" class="sil-sort-btn ${state.sortColumn === 'date' ? 'is-sorted' : ''}" data-sort-col="date">
                    <span>Date</span>
                    ${sortIndicator('date')}
                  </button>
                </th>
                <th>
                  <button type="button" class="sil-sort-btn ${state.sortColumn === 'event' ? 'is-sorted' : ''}" data-sort-col="event">
                    <span>Status</span>
                    ${sortIndicator('event')}
                  </button>
                </th>
                <th>
                  <button type="button" class="sil-sort-btn ${state.sortColumn === 'time' ? 'is-sorted' : ''}" data-sort-col="time">
                    <span>Time</span>
                    ${sortIndicator('time')}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              ${
                visibleLogs.length === 0
                  ? `<tr><td colspan="3" class="sil-empty-state">No sign-in or sign-out records found for this date selection.</td></tr>`
                  : visibleLogs
                      .map((entry) => {
                        const badgeClass = entry.event === 'SIGNED IN' ? 'is-in' : 'is-out';
                        return `
                          <tr>
                            <td>${escapeHtml(entry.date)}</td>
                            <td><span class="sil-event-badge ${badgeClass}">${escapeHtml(entry.event)}</span></td>
                            <td><code>${escapeHtml(entry.time)}</code></td>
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

    // Render dynamic line graph
    const chartContainer = detailPanelEl.querySelector('#sil-chart-container');
    renderLineGraph(chartContainer, visibleLogs);

    // Render interactive calendar filter
    const calendarContainer = detailPanelEl.querySelector('#sil-calendar-container');
    renderCalendarWidget(calendarContainer, state, loggedDateSet, (newStart, newEnd) => {
      state.filterStartDate = newStart;
      state.filterEndDate = newEnd;
      if (newStart) {
        const [y, m] = newStart.split('-').map(Number);
        state.calendarYear = y;
        state.calendarMonth = m - 1;
      }
      renderDetailPanel();
    });

    // Attach column header sort listeners
    detailPanelEl.querySelectorAll('[data-sort-col]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const col = btn.dataset.sortCol;
        if (state.sortColumn === col) {
          state.sortDirection = state.sortDirection === 'asc' ? 'desc' : 'asc';
        } else {
          state.sortColumn = col;
          state.sortDirection = col === 'event' ? 'asc' : 'desc';
        }
        renderDetailPanel();
      });
    });
  }

  searchInput.addEventListener('input', () => {
    state.searchQuery = searchInput.value;
    renderSidebar();
  });

  renderSidebar();
  renderDetailPanel();
}
