import { SHEETS_CONFIG } from '../config/sheets.config.js';
import { getCalendarSchedule, saveCalendarSchedule } from '../services/sheetsService.js';

const HALF_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
const STORAGE_KEY = 'school_master_calendar_state_v1';

// August (month 7) through June (month 5 of next year)
const SCHOOL_MONTHS = [
  { month: 7, yearOffset: 0, name: 'August' },
  { month: 8, yearOffset: 0, name: 'September' },
  { month: 9, yearOffset: 0, name: 'October' },
  { month: 10, yearOffset: 0, name: 'November' },
  { month: 11, yearOffset: 0, name: 'December' },
  { month: 0, yearOffset: 1, name: 'January' },
  { month: 1, yearOffset: 1, name: 'February' },
  { month: 2, yearOffset: 1, name: 'March' },
  { month: 3, yearOffset: 1, name: 'April' },
  { month: 4, yearOffset: 1, name: 'May' },
  { month: 5, yearOffset: 1, name: 'June' }
];

// --- Date Utilities ---
function pad(n) {
  return String(n).padStart(2, '0');
}

function toISO(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function parseISO(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function formatDisplayDate(iso) {
  const d = parseISO(iso);
  return d.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric'
  });
}

function isWeekday(date) {
  const day = date.getDay();
  return day !== 0 && day !== 6;
}

function getJuneEndISO(startYear) {
  return `${startYear + 1}-06-30`;
}

function addDays(date, days) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function getCurrentSchoolYearContext(now = new Date()) {
  const year = now.getFullYear();
  const month = now.getMonth(); // 0 = Jan ... 11 = Dec

  // August (7) through December (11)
  if (month >= 7) {
    return { startYear: year, monthIdx: month - 7 };
  }

  // January (0) through June (5)
  if (month <= 5) {
    return { startYear: year - 1, monthIdx: month + 5 };
  }

  // July (6): between school years — open on upcoming August
  return { startYear: year, monthIdx: 0 };
}

// weekday: 0 = Sun, 1 = Mon, ..., 6 = Sat; nth: 1-based (1 = first, 2 = second, etc.)
function getNthWeekdayOfMonth(year, month, weekday, nth) {
  const firstOfMonth = new Date(year, month, 1);
  const offset = (weekday - firstOfMonth.getDay() + 7) % 7;
  return new Date(year, month, 1 + offset + (nth - 1) * 7);
}

function getLastWeekdayOfMonth(year, month, weekday) {
  const lastOfMonth = new Date(year, month + 1, 0);
  const offset = (lastOfMonth.getDay() - weekday + 7) % 7;
  return new Date(year, month, lastOfMonth.getDate() - offset);
}

function getDefaultOverrides(startYear) {
  const overrides = {};
  const nextYear = startYear + 1;

  function markIfWeekday(date, type) {
    if (isWeekday(date)) {
      overrides[toISO(date)] = type;
    }
  }

  // 1st Monday in September — No School
  markIfWeekday(getNthWeekdayOfMonth(startYear, 8, 1, 1), 'noschool');

  // 2nd Monday in October — No School
  markIfWeekday(getNthWeekdayOfMonth(startYear, 9, 1, 2), 'noschool');

  // 1st Tuesday after the 1st Monday in November — PD Day
  const firstMonNov = getNthWeekdayOfMonth(startYear, 10, 1, 1);
  markIfWeekday(addDays(firstMonNov, 1), 'pd');

  // November 11th — No School
  markIfWeekday(new Date(startYear, 10, 11), 'noschool');

  // 4th Thursday in November + following Friday (No School) & Wednesday before (Half Day - No School PM)
  const fourthThuNov = getNthWeekdayOfMonth(startYear, 10, 4, 4);
  markIfWeekday(addDays(fourthThuNov, -1), 'half');
  markIfWeekday(fourthThuNov, 'noschool');
  markIfWeekday(addDays(fourthThuNov, 1), 'noschool');

  // December 24th through January 1st — No School
  const winterStart = new Date(startYear, 11, 24);
  const winterEnd = new Date(nextYear, 0, 1);
  for (let d = new Date(winterStart); d <= winterEnd; d.setDate(d.getDate() + 1)) {
    markIfWeekday(d, 'noschool');
  }

  // January 6th — No School
  markIfWeekday(new Date(nextYear, 0, 6), 'noschool');

  // 3rd Monday in January — No School
  markIfWeekday(getNthWeekdayOfMonth(nextYear, 0, 1, 3), 'noschool');

  // 3rd Monday in February and the Tuesday following it — No School
  const thirdMonFeb = getNthWeekdayOfMonth(nextYear, 1, 1, 3);
  markIfWeekday(thirdMonFeb, 'noschool');
  markIfWeekday(addDays(thirdMonFeb, 1), 'noschool');

  // Last Monday in May — No School
  markIfWeekday(getLastWeekdayOfMonth(nextYear, 4, 1), 'noschool');

  // June 19th — No School
  markIfWeekday(new Date(nextYear, 5, 19), 'noschool');

  return overrides;
}

// --- Core Schedule Calculation Engine ---
function computeSchedule(state) {
  const scheduleMap = {};
  const exportList = [];
  let fullDays = 0;
  let halfDays = 0;
  let halfPdDays = 0;
  let pdDays = 0;

  // Preview pre-marked holidays/PD/half days even before the First Day is picked
  if (!state.firstDay) {
    Object.entries(state.overrides || {}).forEach(([iso, override]) => {
      if (override === 'noschool') {
        scheduleMap[iso] = { type: 'noschool', label: 'No School' };
      } else if (override === 'pd') {
        scheduleMap[iso] = { type: 'pd', label: 'PD Day' };
      } else if (override === 'half' || override === 'half-pd') {
        scheduleMap[iso] = {
          type: 'half',
          pmType: override === 'half-pd' ? 'pd' : 'noschool',
          label: 'Half Day'
        };
      }
    });
    return {
      scheduleMap,
      exportList,
      stats: { schoolDays: 0, fullDays: 0, halfDays: 0, halfPdDays: 0, pdDays: 0 }
    };
  }

  const start = parseISO(state.firstDay);
  const juneEnd = parseISO(getJuneEndISO(state.startYear));
  const end = state.lastDay ? parseISO(state.lastDay) : juneEnd;

  let fullCounter = 1; // 1..6
  let halfIndex = 0;   // 0..5 -> A..F

  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    if (!isWeekday(d)) continue;

    const iso = toISO(d);
    const override = state.overrides[iso] || 'full';

    if (override === 'noschool') {
      scheduleMap[iso] = { type: 'noschool', label: 'No School' };
      // Does not advance fullCounter or halfIndex; excluded from spreadsheet
    } else if (override === 'pd') {
      scheduleMap[iso] = { type: 'pd', label: 'PD Day' };
      pdDays++;
      // Does not advance fullCounter or halfIndex; included in spreadsheet
      exportList.push({ date: iso, dayType: 'PD Day', afternoon: '' });
    } else if (override === 'half' || override === 'half-pd') {
      const letter = HALF_LETTERS[halfIndex];
      const label = `Day ${letter}`;
      const isPmPd = override === 'half-pd';
      scheduleMap[iso] = {
        type: 'half',
        pmType: isPmPd ? 'pd' : 'noschool',
        label
      };
      halfIndex = (halfIndex + 1) % 6;
      halfDays++;
      if (isPmPd) halfPdDays++;
      // Full day number pauses and shifts forward to the next full school day
      exportList.push({
        date: iso,
        dayType: label,
        afternoon: isPmPd ? 'PD' : 'No School'
      });
    } else {
      const label = `Day ${fullCounter}`;
      scheduleMap[iso] = { type: 'full', label };
      fullCounter = (fullCounter % 6) + 1;
      fullDays++;
      exportList.push({ date: iso, dayType: label, afternoon: '' });
    }
  }

  return {
    scheduleMap,
    exportList,
    stats: {
      schoolDays: fullDays + halfDays,
      fullDays,
      halfDays,
      halfPdDays,
      pdDays
    }
  };
}

export async function render(container, { onBack } = {}) {
  const scriptUrl =
    SHEETS_CONFIG.calendar.appsScriptEndpoint || SHEETS_CONFIG.appsScriptEndpoint || '';
  const currentContext = getCurrentSchoolYearContext();

  let state = {
    startYear: currentContext.startYear,
    currentMonthIdx: currentContext.monthIdx,
    firstDay: null, // "YYYY-MM-DD"
    lastDay: null,  // "YYYY-MM-DD"
    overrides: getDefaultOverrides(currentContext.startYear)
  };

  function saveLocalState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function loadLocalState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        // Only restore saved schedule data if it matches the current school year;
        // always keep the initial view on the current school year and current month.
        if (Number(parsed.startYear) === currentContext.startYear) {
          const parsedOverrides =
            parsed.overrides && typeof parsed.overrides === 'object' ? parsed.overrides : {};
          const hasOverrides = Object.keys(parsedOverrides).length > 0;

          state = {
            ...state,
            firstDay: parsed.firstDay || null,
            lastDay: parsed.lastDay || null,
            overrides:
              parsed.firstDay || hasOverrides
                ? parsedOverrides
                : getDefaultOverrides(currentContext.startYear)
          };
        }
      }
    } catch (err) {
      console.warn('Could not parse local calendar state:', err);
    }
  }

  loadLocalState();

  container.innerHTML = `
    <section class="cal-module">
      <div class="cal-topbar">
        <div class="cal-topbar-group cal-topbar-left">
          <h2 class="cal-title">Edit Calendar</h2>
          <div class="cal-year-control">
            <label for="cal-school-year-select" class="cal-label">School Year:</label>
            <select id="cal-school-year-select" class="cal-year-select"></select>
          </div>
          <button id="cal-btn-sync" class="btn-primary cal-sync-btn" type="button">
            Save to Master Schedule
          </button>
          <button id="cal-btn-reset" class="btn-danger cal-reset-btn" type="button">
            Reset Calendar
          </button>
        </div>
        <div class="cal-topbar-group cal-topbar-right">
          <span id="cal-school-day-count" class="cal-day-count-badge">Total School Days: 0</span>
          <button id="cal-btn-main-menu" class="btn-secondary" type="button">&larr; Main Menu</button>
        </div>
      </div>

      <div class="cal-month-nav">
        <button id="cal-btn-prev-month" class="btn-secondary cal-nav-btn" type="button">&larr; Previous Month</button>
        <h3 id="cal-month-title"></h3>
        <button id="cal-btn-next-month" class="btn-secondary cal-nav-btn" type="button">Next Month &rarr;</button>
      </div>

      <div class="cal-grid-wrap">
        <div class="cal-weekday-headers">
          <div>Sunday</div>
          <div>Monday</div>
          <div>Tuesday</div>
          <div>Wednesday</div>
          <div>Thursday</div>
          <div>Friday</div>
          <div>Saturday</div>
        </div>
        <div id="cal-calendar-grid" class="cal-calendar-grid"></div>
      </div>

      <div class="cal-legend">
        <span><i class="cal-swatch cal-swatch-full"></i> Full Day (Day 1–6)</span>
        <span><i class="cal-swatch cal-swatch-half"></i> Half Day (PM: No School)</span>
        <span><i class="cal-swatch cal-swatch-half-pd"></i> Half Day (PM: PD)</span>
        <span><i class="cal-swatch cal-swatch-pd"></i> PD Day</span>
        <span><i class="cal-swatch cal-swatch-noschool"></i> No School / Weekend / Unscheduled</span>
      </div>

      <!-- Day Action Modal -->
      <dialog id="cal-day-modal" class="modal cal-modal">
        <div class="modal-content cal-modal-content">
          <div class="edit-modal-header">
            <h3 id="cal-modal-date-title">Selected Date</h3>
            <button id="cal-btn-x-day-modal" class="icon-close-btn" type="button" aria-label="Close">&times;</button>
          </div>
          <p id="cal-modal-date-sub" class="cal-modal-sub">Choose an action for this school day</p>
          <div id="cal-modal-actions" class="cal-modal-actions"></div>
          <div class="cal-modal-footer">
            <button id="cal-btn-close-modal" class="btn-secondary" type="button">Cancel</button>
          </div>
        </div>
      </dialog>

      <!-- Reset Calendar Confirmation Modal -->
      <dialog id="cal-reset-modal" class="modal cal-modal">
        <div class="modal-content cal-modal-content">
          <div class="edit-modal-header">
            <h3>Reset Calendar?</h3>
            <button id="cal-reset-close-x" class="icon-close-btn" type="button" aria-label="Close">&times;</button>
          </div>
          <p class="cal-modal-sub">
            Are you sure you want to reset the entire calendar and clear all scheduled days?
          </p>
          <div class="cal-reset-warning">
            Warning: This will erase all calendar settings, custom day assignments, and synced Master Schedule entries. This action cannot be undone.
          </div>
          <div class="cal-modal-footer">
            <button id="cal-reset-cancel" class="btn-secondary" type="button">Cancel</button>
            <button id="cal-reset-confirm" class="btn-danger" type="button">Yes, Reset Everything</button>
          </div>
        </div>
      </dialog>
    </section>
  `;

  // Scoped DOM references
  const root = container.querySelector('.cal-module');
  const yearSelect = root.querySelector('#cal-school-year-select');
  const schoolDayCountEl = root.querySelector('#cal-school-day-count');
  const mainMenuBtn = root.querySelector('#cal-btn-main-menu');
  const monthTitle = root.querySelector('#cal-month-title');
  const prevMonthBtn = root.querySelector('#cal-btn-prev-month');
  const nextMonthBtn = root.querySelector('#cal-btn-next-month');
  const grid = root.querySelector('#cal-calendar-grid');
  const syncBtn = root.querySelector('#cal-btn-sync');
  const resetBtn = root.querySelector('#cal-btn-reset');

  const dayModal = root.querySelector('#cal-day-modal');
  const dayModalTitle = root.querySelector('#cal-modal-date-title');
  const dayModalSub = root.querySelector('#cal-modal-date-sub');
  const dayModalActions = root.querySelector('#cal-modal-actions');
  const closeDayModalBtn = root.querySelector('#cal-btn-close-modal');
  const xDayModalBtn = root.querySelector('#cal-btn-x-day-modal');

  const resetModal = root.querySelector('#cal-reset-modal');
  const resetCloseX = root.querySelector('#cal-reset-close-x');
  const resetCancelBtn = root.querySelector('#cal-reset-cancel');
  const resetConfirmBtn = root.querySelector('#cal-reset-confirm');

  let syncLabelTimer = null;

  function setSyncButtonFeedback(label, durationMs = 2000) {
    if (!root.isConnected) return;
    if (syncLabelTimer) clearTimeout(syncLabelTimer);
    syncBtn.textContent = label;
    if (durationMs > 0) {
      syncLabelTimer = setTimeout(() => {
        if (root.isConnected) syncBtn.textContent = 'Save to Master Schedule';
      }, durationMs);
    }
  }

  function initSchoolYearDropdown() {
    yearSelect.innerHTML = '';
    const minYear = Math.min(2024, currentContext.startYear - 2);
    const maxYear = Math.max(2032, currentContext.startYear + 5);
    for (let y = minYear; y <= maxYear; y++) {
      const opt = document.createElement('option');
      opt.value = String(y);
      opt.textContent = `${y}–${y + 1}`;
      yearSelect.appendChild(opt);
    }
    yearSelect.value = String(state.startYear);
  }

  function reconstructStateFromRows(rows) {
    const schoolYearStartISO = `${state.startYear}-08-01`;
    const schoolYearEndISO = getJuneEndISO(state.startYear);
    const matchingRows = rows.filter(
      (r) => r.date >= schoolYearStartISO && r.date <= schoolYearEndISO
    );

    if (matchingRows.length === 0) return false;

    const sorted = [...matchingRows].sort((a, b) => a.date.localeCompare(b.date));
    const firstDate = sorted[0].date;
    const lastDate = sorted[sorted.length - 1].date;

    const rowLookup = {};
    sorted.forEach((r) => {
      rowLookup[r.date] = r;
    });

    const overrides = {};
    const start = parseISO(firstDate);
    const end = parseISO(lastDate);

    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      if (!isWeekday(d)) continue;
      const iso = toISO(d);
      const row = rowLookup[iso];
      const dayType = row ? row.dayType : '';

      if (!dayType) {
        // Weekday between first day and last day absent from sheet = No School
        overrides[iso] = 'noschool';
      } else if (dayType === 'PD Day') {
        overrides[iso] = 'pd';
      } else if (/^Day [A-F]$/i.test(dayType)) {
        const pm = String(row.afternoon || '').trim().toLowerCase();
        overrides[iso] = pm === 'pd' || pm === 'pd day' ? 'half-pd' : 'half';
      } else if (/^Day [A-F]\s*(?:\/|-|\()?\s*PD\)?$/i.test(dayType)) {
        overrides[iso] = 'half-pd';
      }
    }

    state.firstDay = firstDate;

    // Only treat last row as explicit Last Day if it isn't the final weekday of June
    const juneLastWeekday = (() => {
      const d = parseISO(getJuneEndISO(state.startYear));
      while (!isWeekday(d)) d.setDate(d.getDate() - 1);
      return toISO(d);
    })();

    state.lastDay = lastDate !== juneLastWeekday ? lastDate : null;
    state.overrides = overrides;
    return true;
  }

  async function syncToGoogleSheet(exportList) {
    if (!scriptUrl) {
      setSyncButtonFeedback('Saved Locally');
      return;
    }

    syncBtn.disabled = true;
    setSyncButtonFeedback('Saving...', 0);
    try {
      const data = await saveCalendarSchedule(exportList, scriptUrl);
      if (!root.isConnected) return;
      if (data.status === 'success') {
        setSyncButtonFeedback(`Saved (${data.savedCount} days)`);
      } else {
        setSyncButtonFeedback('Save Failed', 2500);
        console.error('Calendar sync error:', data.message || 'Unknown');
      }
    } catch (err) {
      setSyncButtonFeedback('Save Failed', 2500);
      console.error('Calendar sync failed:', err);
    } finally {
      if (root.isConnected) syncBtn.disabled = false;
    }
  }

  async function loadFromGoogleSheet() {
    if (!scriptUrl) return;

    try {
      const data = await getCalendarSchedule(scriptUrl);
      if (!root.isConnected) return;
      if (data.status === 'success' && Array.isArray(data.rows) && data.rows.length > 0) {
        const applied = reconstructStateFromRows(data.rows);
        if (applied) {
          saveLocalState();
          renderCalendar();
        }
      }
    } catch (err) {
      console.error('Calendar load failed:', err);
    }
  }

  function renderCalendar() {
    const { scheduleMap, stats } = computeSchedule(state);
    const monthInfo = SCHOOL_MONTHS[state.currentMonthIdx];
    const year = state.startYear + monthInfo.yearOffset;
    const month = monthInfo.month;

    schoolDayCountEl.textContent = `Total School Days: ${stats.schoolDays}`;
    const halfPdNote = stats.halfPdDays > 0 ? ` (${stats.halfPdDays} w/ PM PD)` : '';
    schoolDayCountEl.title = `Full Days: ${stats.fullDays} | Half Days: ${stats.halfDays}${halfPdNote} | PD Days: ${stats.pdDays}`;

    monthTitle.textContent = `${monthInfo.name} ${year}`;
    prevMonthBtn.disabled = state.currentMonthIdx === 0;
    nextMonthBtn.disabled = state.currentMonthIdx === SCHOOL_MONTHS.length - 1;

    grid.innerHTML = '';

    const firstOfMonth = new Date(year, month, 1);
    const lastOfMonth = new Date(year, month + 1, 0);

    // Leading empty cells so Sunday=0 .. Saturday=6 align properly
    const leadingBlanks = firstOfMonth.getDay();
    for (let i = 0; i < leadingBlanks; i++) {
      const blank = document.createElement('div');
      blank.className = 'cal-day-cell is-empty';
      grid.appendChild(blank);
    }

    let renderedCells = leadingBlanks;

    for (let d = new Date(firstOfMonth); d <= lastOfMonth; d.setDate(d.getDate() + 1)) {
      if (!isWeekday(d)) {
        const weekendCell = document.createElement('div');
        weekendCell.className = 'cal-day-cell is-weekend';
        weekendCell.innerHTML = `
          <div class="cal-cell-top">
            <span class="cal-date-num">${d.getDate()}</span>
          </div>
        `;
        grid.appendChild(weekendCell);
        renderedCells++;
        continue;
      }

      const iso = toISO(d);
      const entry = scheduleMap[iso];
      const isFirst = state.firstDay === iso;
      const isLast = state.lastDay === iso;

      let badgesHTML = '';
      if (isFirst) badgesHTML += '<span class="cal-badge cal-badge-first">First Day</span>';
      if (isLast) badgesHTML += '<span class="cal-badge cal-badge-last">Last Day</span>';

      // Split interactive cell for Half Days (Left: Day settings | Right: Second-half PM settings)
      if (entry && entry.type === 'half') {
        const pmType = entry.pmType === 'pd' ? 'pd' : 'noschool';
        const pmLabel = pmType === 'pd' ? 'PD' : 'No School';

        const splitCell = document.createElement('div');
        splitCell.className = `cal-day-cell is-split type-half${pmType === 'pd' ? ' type-half-pd' : ''}`;

        const leftBtn = document.createElement('button');
        leftBtn.type = 'button';
        leftBtn.className = 'cal-half-side cal-half-left';
        leftBtn.title = 'Click to edit day settings';
        leftBtn.innerHTML = `
          <div class="cal-cell-top">
            <span class="cal-date-num">${d.getDate()}</span>
          </div>
          <div class="cal-day-label">${entry.label}</div>
        `;
        leftBtn.addEventListener('click', () => openDayModal(iso));

        const rightBtn = document.createElement('button');
        rightBtn.type = 'button';
        rightBtn.className = `cal-half-side cal-half-right pm-${pmType}`;
        rightBtn.title = 'Click right side to set second half (No School or PD)';
        rightBtn.innerHTML = `
          <div class="cal-cell-top">
            <div class="cal-badges">${badgesHTML}</div>
          </div>
          <div class="cal-day-label cal-half-pm-label">${pmLabel}</div>
        `;
        rightBtn.addEventListener('click', () => openHalfDayPmModal(iso));

        splitCell.append(leftBtn, rightBtn);
        grid.appendChild(splitCell);
        renderedCells++;
        continue;
      }

      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'cal-day-cell';

      if (entry) {
        cell.classList.add(`type-${entry.type}`);
      } else {
        cell.classList.add('is-inactive');
      }

      cell.innerHTML = `
        <div class="cal-cell-top">
          <span class="cal-date-num">${d.getDate()}</span>
          <div class="cal-badges">${badgesHTML}</div>
        </div>
        ${
          entry
            ? `<div class="cal-day-label">${entry.label}</div>`
            : '<div class="cal-unscheduled">Not scheduled</div>'
        }
      `;

      cell.addEventListener('click', () => openDayModal(iso));
      grid.appendChild(cell);
      renderedCells++;
    }

    // Trailing empty cells to complete the 7-column row cleanly
    const remainder = renderedCells % 7;
    if (remainder !== 0) {
      for (let i = 0; i < 7 - remainder; i++) {
        const blank = document.createElement('div');
        blank.className = 'cal-day-cell is-empty';
        grid.appendChild(blank);
        renderedCells++;
      }
    }

    // Divide available viewport height evenly across this month's week rows (4, 5, or 6)
    grid.style.setProperty('--cal-rows', String(renderedCells / 7));
  }

  function makeActionBtn(label, onClick, { isSelected = false, keepOpen = false } = {}) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `cal-action-btn${isSelected ? ' is-selected' : ''}`;
    btn.textContent = label;
    btn.addEventListener('click', () => {
      if (!keepOpen) dayModal.close();
      onClick();
    });
    return btn;
  }

  function commitChange() {
    saveLocalState();
    renderCalendar();
    const { exportList } = computeSchedule(state);
    syncToGoogleSheet(exportList);
  }

  function restoreDefaultsForRange(startISO, endISO) {
    const defaults = getDefaultOverrides(state.startYear);
    Object.entries(defaults).forEach(([k, v]) => {
      if (k >= startISO && k < endISO && !(k in state.overrides)) {
        state.overrides[k] = v;
      }
    });
  }

  function openHalfDayPmModal(iso) {
    const currentPm = state.overrides[iso] === 'half-pd' ? 'pd' : 'noschool';
    dayModalTitle.textContent = `${formatDisplayDate(iso)} — Second Half`;
    dayModalSub.textContent = `Currently set to: ${currentPm === 'pd' ? 'PD (Afternoon)' : 'No School (Afternoon)'}`;
    dayModalActions.innerHTML = '';

    dayModalActions.appendChild(
      makeActionBtn(
        'Afternoon: No School (Dark Grey)',
        () => {
          state.overrides[iso] = 'half';
          commitChange();
        },
        { isSelected: currentPm === 'noschool' }
      )
    );

    dayModalActions.appendChild(
      makeActionBtn(
        'Afternoon: PD (Vibrant Purple)',
        () => {
          state.overrides[iso] = 'half-pd';
          commitChange();
        },
        { isSelected: currentPm === 'pd' }
      )
    );

    dayModalActions.appendChild(
      makeActionBtn(
        'Edit Full Day Settings...',
        () => {
          openDayModal(iso);
        },
        { keepOpen: true }
      )
    );

    if (!dayModal.open) dayModal.showModal();
  }

  function openDayModal(iso) {
    dayModalTitle.textContent = formatDisplayDate(iso);
    dayModalActions.innerHTML = '';

    // Case 1: First day of school has not been set yet
    if (!state.firstDay) {
      dayModalSub.textContent = 'Set this date as the First Day of School:';
      dayModalActions.appendChild(
        makeActionBtn('Set as First Day — Day 1 (Full Day)', () => {
          state.firstDay = iso;
          state.overrides = { ...getDefaultOverrides(state.startYear), ...state.overrides };
          delete state.overrides[iso];
          state.lastDay = null;
          commitChange();
        })
      );
      dayModalActions.appendChild(
        makeActionBtn('Set as First Day — Day A (Half Day / No School PM)', () => {
          state.firstDay = iso;
          state.overrides = {
            ...getDefaultOverrides(state.startYear),
            ...state.overrides,
            [iso]: 'half'
          };
          state.lastDay = null;
          commitChange();
        })
      );
      dayModalActions.appendChild(
        makeActionBtn('Set as First Day — Day A (Half Day / PD PM)', () => {
          state.firstDay = iso;
          state.overrides = {
            ...getDefaultOverrides(state.startYear),
            ...state.overrides,
            [iso]: 'half-pd'
          };
          state.lastDay = null;
          commitChange();
        })
      );
      if (!dayModal.open) dayModal.showModal();
      return;
    }

    // Case 2: Clicked a date before the current First Day
    if (iso < state.firstDay) {
      const prevFirstDay = state.firstDay;
      dayModalSub.textContent = 'This date is before the current First Day of School.';
      dayModalActions.appendChild(
        makeActionBtn('Move First Day Here — Day 1 (Full Day)', () => {
          restoreDefaultsForRange(iso, prevFirstDay);
          state.firstDay = iso;
          delete state.overrides[iso];
          commitChange();
        })
      );
      dayModalActions.appendChild(
        makeActionBtn('Move First Day Here — Day A (Half Day / No School PM)', () => {
          restoreDefaultsForRange(iso, prevFirstDay);
          state.firstDay = iso;
          state.overrides[iso] = 'half';
          commitChange();
        })
      );
      dayModalActions.appendChild(
        makeActionBtn('Move First Day Here — Day A (Half Day / PD PM)', () => {
          restoreDefaultsForRange(iso, prevFirstDay);
          state.firstDay = iso;
          state.overrides[iso] = 'half-pd';
          commitChange();
        })
      );
      if (!dayModal.open) dayModal.showModal();
      return;
    }

    // Case 3: Active school day (or after Last Day)
    const { scheduleMap } = computeSchedule(state);
    const current = scheduleMap[iso];
    if (current) {
      const pmSuffix =
        current.type === 'half'
          ? ` — PM: ${current.pmType === 'pd' ? 'PD' : 'No School'}`
          : '';
      dayModalSub.textContent = `Currently scheduled as: ${current.label}${pmSuffix}`;
    } else {
      dayModalSub.textContent = 'Currently after the Last Day of School.';
    }

    dayModalActions.appendChild(
      makeActionBtn('Full Day (Rotating Day 1–6)', () => {
        delete state.overrides[iso];
        if (state.lastDay && iso > state.lastDay) state.lastDay = iso;
        commitChange();
      })
    );

    dayModalActions.appendChild(
      makeActionBtn('Half Day — PM: No School (Auto-assigns Day A–F & shifts days)', () => {
        state.overrides[iso] = 'half';
        if (state.lastDay && iso > state.lastDay) state.lastDay = iso;
        commitChange();
      })
    );

    dayModalActions.appendChild(
      makeActionBtn('Half Day — PM: PD (Auto-assigns Day A–F & shifts days)', () => {
        state.overrides[iso] = 'half-pd';
        if (state.lastDay && iso > state.lastDay) state.lastDay = iso;
        commitChange();
      })
    );

    dayModalActions.appendChild(
      makeActionBtn('PD Day (Shifts day numbers forward)', () => {
        state.overrides[iso] = 'pd';
        if (state.lastDay && iso > state.lastDay) state.lastDay = iso;
        commitChange();
      })
    );

    dayModalActions.appendChild(
      makeActionBtn('No School (Excluded from Master Schedule & shifts days)', () => {
        state.overrides[iso] = 'noschool';
        if (state.lastDay && iso > state.lastDay) state.lastDay = iso;
        commitChange();
      })
    );

    if (state.lastDay === iso) {
      dayModalActions.appendChild(
        makeActionBtn('Clear Last Day Marker (Extend back through June)', () => {
          state.lastDay = null;
          commitChange();
        })
      );
    } else {
      dayModalActions.appendChild(
        makeActionBtn('Set as Last Day of School', () => {
          state.lastDay = iso;
          commitChange();
        })
      );
    }

    if (state.firstDay !== iso) {
      dayModalActions.appendChild(
        makeActionBtn('Set as New First Day (Day 1)', () => {
          state.firstDay = iso;
          delete state.overrides[iso];
          Object.keys(state.overrides).forEach((k) => {
            if (k < iso) delete state.overrides[k];
          });
          if (state.lastDay && state.lastDay < iso) state.lastDay = null;
          commitChange();
        })
      );
      dayModalActions.appendChild(
        makeActionBtn('Set as New First Day (Day A — Half Day)', () => {
          state.firstDay = iso;
          state.overrides[iso] = 'half';
          Object.keys(state.overrides).forEach((k) => {
            if (k < iso) delete state.overrides[k];
          });
          if (state.lastDay && state.lastDay < iso) state.lastDay = null;
          commitChange();
        })
      );
    }

    if (!dayModal.open) dayModal.showModal();
  }

  // --- Event Listeners ---
  mainMenuBtn.addEventListener('click', () => {
    if (typeof onBack === 'function') {
      onBack();
    } else {
      document.getElementById('back-to-hub-btn')?.click();
    }
  });

  prevMonthBtn.addEventListener('click', () => {
    if (state.currentMonthIdx > 0) {
      state.currentMonthIdx--;
      saveLocalState();
      renderCalendar();
    }
  });

  nextMonthBtn.addEventListener('click', () => {
    if (state.currentMonthIdx < SCHOOL_MONTHS.length - 1) {
      state.currentMonthIdx++;
      saveLocalState();
      renderCalendar();
    }
  });

  yearSelect.addEventListener('change', (e) => {
    state.startYear = Number(e.target.value);
    state.currentMonthIdx =
      state.startYear === currentContext.startYear ? currentContext.monthIdx : 0;
    state.firstDay = null;
    state.lastDay = null;
    state.overrides = getDefaultOverrides(state.startYear);
    saveLocalState();
    renderCalendar();
  });

  syncBtn.addEventListener('click', () => {
    const { exportList } = computeSchedule(state);
    syncToGoogleSheet(exportList);
  });

  resetBtn.addEventListener('click', () => {
    resetModal.showModal();
  });

  const closeResetModal = () => {
    if (!resetConfirmBtn.disabled) resetModal.close();
  };
  resetCloseX.addEventListener('click', closeResetModal);
  resetCancelBtn.addEventListener('click', closeResetModal);
  resetModal.addEventListener('click', (e) => {
    if (e.target === resetModal) closeResetModal();
  });

  resetConfirmBtn.addEventListener('click', async () => {
    resetConfirmBtn.disabled = true;
    resetCancelBtn.disabled = true;
    resetCloseX.disabled = true;
    resetConfirmBtn.textContent = 'Resetting...';

    try {
      state.firstDay = null;
      state.lastDay = null;
      state.overrides = getDefaultOverrides(state.startYear);
      localStorage.removeItem(STORAGE_KEY);
      renderCalendar();
      await syncToGoogleSheet([]);
      if (root.isConnected) resetModal.close();
    } finally {
      if (root.isConnected) {
        resetConfirmBtn.disabled = false;
        resetCancelBtn.disabled = false;
        resetCloseX.disabled = false;
        resetConfirmBtn.textContent = 'Yes, Reset Everything';
      }
    }
  });

  closeDayModalBtn.addEventListener('click', () => dayModal.close());
  xDayModalBtn.addEventListener('click', () => dayModal.close());
  dayModal.addEventListener('click', (e) => {
    if (e.target === dayModal) dayModal.close();
  });

  // Initialize UI on current school year/month and hydrate from Google Sheets
  initSchoolYearDropdown();
  renderCalendar();
  await loadFromGoogleSheet();
}
