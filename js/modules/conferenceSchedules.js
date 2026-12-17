import { getConferenceData } from '../services/sheetsService.js';

const CONSTANTS = {
  TARGET_PER_TEACHER: 22,
  DAY_LABELS: {
    MON: 'Monday',
    TUE: 'Tuesday',
    WED: 'Wednesday',
    THU: 'Thursday',
    FRI: 'Friday'
  },
  DAY_ORDER: { MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5 }
};

let currentData = {
  teachers: [],
  schedules: {},
  meta: { targetConferencesPerTeacher: CONSTANTS.TARGET_PER_TEACHER }
};

export async function render(container) {
  container.innerHTML = `
    <div class="conf-module">
      <div class="module-header">
        <div>
          <h2>Review Conference Schedules</h2>
          <p class="module-subtitle">Main Office &amp; Security &mdash; School-wide conference metrics and printable daily visitor sheets.</p>
        </div>
        <button id="conf-refresh-btn" class="btn-secondary" type="button">Sync Data</button>
      </div>

      <div id="conf-status-banner" class="status-banner hidden" role="status" aria-live="polite"></div>

      <!-- Primary School-Wide KPI Cards -->
      <div class="conf-kpi-grid-primary">
        <div class="conf-kpi-card">
          <span class="conf-kpi-label">Total Scheduled Conferences</span>
          <span id="conf-kpi-total-scheduled" class="conf-kpi-value">0</span>
        </div>

        <div class="conf-kpi-card conf-kpi-card-accent">
          <span class="conf-kpi-label">Percent Scheduled</span>
          <span id="conf-kpi-completion-pct" class="conf-kpi-value">0.0%</span>
        </div>

        <div class="conf-kpi-card">
          <span class="conf-kpi-label">Total In-Person Conferences</span>
          <span id="conf-kpi-total-inperson" class="conf-kpi-value">0</span>
          <span id="conf-kpi-remote-subtext" class="conf-kpi-subtext">0 remote conferences scheduled</span>
        </div>
      </div>

      <!-- Daily In-Person Breakdown (Tuesday through Friday only) -->
      <div class="conf-subsection">
        <h3 class="conf-subsection-heading">In-Person Visitor Counts (Tuesday &ndash; Friday)</h3>
        <div class="conf-kpi-grid-days">
          <div class="conf-day-kpi-card">
            <span class="conf-day-kpi-name">Tuesday</span>
            <span id="conf-kpi-tue-inperson" class="conf-day-kpi-count">0</span>
            <span class="conf-day-kpi-tag">In-Person</span>
          </div>
          <div class="conf-day-kpi-card">
            <span class="conf-day-kpi-name">Wednesday</span>
            <span id="conf-kpi-wed-inperson" class="conf-day-kpi-count">0</span>
            <span class="conf-day-kpi-tag">In-Person</span>
          </div>
          <div class="conf-day-kpi-card">
            <span class="conf-day-kpi-name">Thursday</span>
            <span id="conf-kpi-thu-inperson" class="conf-day-kpi-count">0</span>
            <span class="conf-day-kpi-tag">In-Person</span>
          </div>
          <div class="conf-day-kpi-card">
            <span class="conf-day-kpi-name">Friday</span>
            <span id="conf-kpi-fri-inperson" class="conf-day-kpi-count">0</span>
            <span class="conf-day-kpi-tag">In-Person</span>
          </div>
        </div>
      </div>

      <!-- 8.5" x 11" Letter PDF Print Triggers -->
      <div class="conf-subsection">
        <div class="conf-print-buttons-grid">
          <button type="button" class="conf-btn-print-day" data-print-day="TUE">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="6 9 6 2 18 2 18 9"></polyline>
              <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path>
              <rect x="6" y="14" width="12" height="8"></rect>
            </svg>
            <span>Print Tuesday Conferences</span>
          </button>

          <button type="button" class="conf-btn-print-day" data-print-day="WED">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="6 9 6 2 18 2 18 9"></polyline>
              <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path>
              <rect x="6" y="14" width="12" height="8"></rect>
            </svg>
            <span>Print Wednesday Conferences</span>
          </button>

          <button type="button" class="conf-btn-print-day" data-print-day="THU">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="6 9 6 2 18 2 18 9"></polyline>
              <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path>
              <rect x="6" y="14" width="12" height="8"></rect>
            </svg>
            <span>Print Thursday Conferences</span>
          </button>

          <button type="button" class="conf-btn-print-day" data-print-day="FRI">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="6 9 6 2 18 2 18 9"></polyline>
              <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path>
              <rect x="6" y="14" width="12" height="8"></rect>
            </svg>
            <span>Print Friday Conferences</span>
          </button>
        </div>
      </div>
    </div>
  `;

  container.querySelector('#conf-refresh-btn').addEventListener('click', () => {
    loadData(container, true);
  });

  container.querySelectorAll('.conf-btn-print-day').forEach((btn) => {
    btn.addEventListener('click', () => {
      printDayInPersonSchedule(btn.dataset.printDay);
    });
  });

  await loadData(container, false);
}

async function loadData(container, showSuccessBanner) {
  const banner = container.querySelector('#conf-status-banner');
  const refreshBtn = container.querySelector('#conf-refresh-btn');

  refreshBtn.disabled = true;
  refreshBtn.textContent = 'Syncing...';
  banner.className = 'status-banner hidden';

  try {
    const result = await getConferenceData();
    if (!result.ok || !result.data) {
      throw new Error(result.error || 'Failed to retrieve conference schedule data.');
    }

    currentData = {
      teachers: Array.isArray(result.data.teachers) ? result.data.teachers : [],
      schedules: result.data.schedules || {},
      meta: result.data.meta || { targetConferencesPerTeacher: CONSTANTS.TARGET_PER_TEACHER }
    };

    updateMetrics(container);

    if (showSuccessBanner) {
      banner.textContent = 'Conference schedule data synchronized with Google Sheets.';
      banner.className = 'status-banner status-success';
    }
  } catch (err) {
    banner.textContent = `Unable to load conference data: ${err.message}`;
    banner.className = 'status-banner status-error';
  } finally {
    refreshBtn.disabled = false;
    refreshBtn.textContent = 'Sync Data';
  }
}

function getAllFlattenedConferences() {
  const all = [];
  currentData.teachers.forEach((teacher) => {
    const list = currentData.schedules[teacher] || [];
    list.forEach((item) => {
      all.push({ ...item, teacher });
    });
  });
  return all;
}

function updateMetrics(container) {
  const all = getAllFlattenedConferences();
  const totalScheduled = all.length;
  const teacherCount = currentData.teachers.length;
  const targetPerTeacher = currentData.meta.targetConferencesPerTeacher || CONSTANTS.TARGET_PER_TEACHER;
  const denominator = teacherCount * targetPerTeacher;
  const completionPct = denominator > 0 ? ((totalScheduled / denominator) * 100).toFixed(1) : '0.0';

  const inPersonAll = all.filter((c) => c.modality === 'in-person');
  const remoteCount = totalScheduled - inPersonAll.length;

  const tueInPerson = inPersonAll.filter((c) => c.day === 'TUE').length;
  const wedInPerson = inPersonAll.filter((c) => c.day === 'WED').length;
  const thuInPerson = inPersonAll.filter((c) => c.day === 'THU').length;
  const friInPerson = inPersonAll.filter((c) => c.day === 'FRI').length;

  container.querySelector('#conf-kpi-total-scheduled').textContent = String(totalScheduled);
  container.querySelector('#conf-kpi-completion-pct').textContent = `${completionPct}%`;
  container.querySelector('#conf-kpi-total-inperson').textContent = String(inPersonAll.length);
  container.querySelector('#conf-kpi-remote-subtext').textContent =
    `${remoteCount} remote ${remoteCount === 1 ? 'conference' : 'conferences'} scheduled`;

  container.querySelector('#conf-kpi-tue-inperson').textContent = String(tueInPerson);
  container.querySelector('#conf-kpi-wed-inperson').textContent = String(wedInPerson);
  container.querySelector('#conf-kpi-thu-inperson').textContent = String(thuInPerson);
  container.querySelector('#conf-kpi-fri-inperson').textContent = String(friInPerson);
}

function printDayInPersonSchedule(dayCode) {
  const dayUpper = String(dayCode || '').toUpperCase();
  const dayFullName = CONSTANTS.DAY_LABELS[dayUpper] || dayUpper;

  const matching = getAllFlattenedConferences().filter(
    (c) => c.day === dayUpper && c.modality === 'in-person'
  );
  const sorted = sortConferencesChronologically(matching);

  const nowStr = new Date().toLocaleString([], {
    dateStyle: 'medium',
    timeStyle: 'short'
  });

  const rowsHtml = sorted.map((c) => `
    <tr>
      <td style="width: 18%; font-weight: 700;">${escapeHtml(c.time)}</td>
      <td style="width: 44%;">${escapeHtml(c.name)}</td>
      <td style="width: 38%;">${escapeHtml(c.teacher)}</td>
    </tr>
  `).join('');

  const bodyContent = sorted.length > 0
    ? `
      <table class="print-table">
        <thead>
          <tr>
            <th style="width: 18%;">Time</th>
            <th style="width: 44%;">Conference Name</th>
            <th style="width: 38%;">Classroom Teacher</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
    `
    : `<div class="print-empty-msg">No in-person conferences scheduled for ${escapeHtml(dayFullName)}.</div>`;

  let printArea = document.getElementById('print-area');
  if (!printArea) {
    printArea = document.createElement('div');
    printArea.id = 'print-area';
    printArea.className = 'print-area';
    printArea.setAttribute('aria-hidden', 'true');
    document.body.appendChild(printArea);
  }

  printArea.innerHTML = `
    <div class="print-banner">
      <h1 class="print-banner-title">AAEE Conferences &mdash; ${escapeHtml(dayFullName.toUpperCase())} IN-PERSON SCHEDULE</h1>
    </div>
    <div class="print-meta-bar">
      <span><strong>Total In-Person Visitors:</strong> ${sorted.length}</span>
      <span><strong>Printed:</strong> ${escapeHtml(nowStr)}</span>
    </div>
    ${bodyContent}
  `;

  window.print();
}

function parseTimeStringToMinutes(timeStr) {
  const match = String(timeStr || '').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return 9999;

  const h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  const period = match[3].toUpperCase();

  if (period === 'AM') {
    return (h === 12 ? 0 : h * 60) + m;
  }
  return (h === 12 ? 720 : (h + 12) * 60) + m;
}

function sortConferencesChronologically(list) {
  return [...list].sort((a, b) => {
    const dayA = CONSTANTS.DAY_ORDER[a.day] || 99;
    const dayB = CONSTANTS.DAY_ORDER[b.day] || 99;
    if (dayA !== dayB) return dayA - dayB;

    const minA = parseTimeStringToMinutes(a.time);
    const minB = parseTimeStringToMinutes(b.time);
    if (minA !== minB) return minA - minB;

    const teacherCmp = String(a.teacher || '').localeCompare(String(b.teacher || ''), undefined, {
      sensitivity: 'base'
    });
    if (teacherCmp !== 0) return teacherCmp;

    return String(a.name || '').localeCompare(String(b.name || ''), undefined, {
      sensitivity: 'base'
    });
  });
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
