import { SHEETS_CONFIG } from '../config/sheets.config.js';
import { getCalendarSchedule, saveCalendarSchedule } from '../services/sheetsService.js';

const HALF_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
const STORAGE_KEY = 'school_master_calendar_state_v1';
const URL_STORAGE_KEY = 'school_master_script_url_v1';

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

  // 4th Thursday in November + following Friday (No School) & Wednesday before (Half Day)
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

  // Preview pre-marked holidays/PD/half days even before the First Day is picked
  if (!state.firstDay) {
    Object.entries(state.overrides || {}).forEach(([iso, override]) => {
      if (override === 'noschool') {
        scheduleMap[iso] = { type: 'noschool', label: 'No School' };
      } else if (override === 'pd') {
        scheduleMap[iso] = { type: 'pd', label: 'PD Day' };
      } else if (override === 'half') {
        scheduleMap[iso] = { type: 'half', label: 'Half Day' };
      }
    });
    return { scheduleMap, exportList };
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
      // Does not advance fullCounter or halfIndex; included in spreadsheet
      exportList.push({ date: iso, dayType: 'PD Day' });
    } else if (override === 'half') {
      const letter = HALF_LETTERS[halfIndex];
      const label = `Day ${letter}`;
      scheduleMap[iso] = { type: 'half', label };
      halfIndex = (halfIndex + 1) % 6;
      // Full day number pauses and shifts forward to the next full school day
      exportList.push({ date: iso, dayType: label });
    } else {
      const label = `Day ${fullCounter}`;
      scheduleMap[iso] = { type: 'full', label };
      fullCounter = (fullCounter % 6) + 1;
      exportList.push({ date: iso, dayType: label });
    }
  }

  return { scheduleMap, exportList };
}

export async function render(container) {
  const tabName = SHEETS_CONFIG.calendar.tabs.masterSchedule || 'master schedule';

  let state = {
    startYear: 2026,
    currentMonthIdx: 0, // 0 = August, 10 = June
    firstDay: null,     // "YYYY-MM-DD"
    lastDay: null,      // "YYYY-MM-DD"
    overrides: getDefaultOverrides(2026) // { "YYYY-MM-DD": "half" | "noschool" | "pd" }
  };

  function getScriptUrl() {
    return localStorage.getItem(URL_STORAGE_KEY) || SHEETS_CONFIG.calendar.appsScriptEndpoint || '';
  }

  function saveLocalState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function loadLocalState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const startYear = Number(parsed.startYear) || state.startYear;
        const parsedOverrides =
          parsed.overrides && typeof parsed.overrides === 'object' ? parsed.overrides : {};
        const hasOverrides = Object.keys(parsedOverrides).length > 0;

        state = {
          ...state,
          ...parsed,
          startYear,
          overrides:
            parsed.firstDay || hasOverrides ? parsedOverrides : getDefaultOverrides(startYear)
        };
      }
    } catch (err) {
      console.warn('Could not parse local calendar state:', err);
    }
  }

  loadLocalState();

  container.innerHTML = `
    <section class="cal-module">
      <div class="module-header">
        <div>
          <h2>Edit Calendar</h2>
          <p class="module-subtitle">Configure the August–June school rotation synced to <strong>${tabName}</strong>.</p>
        </div>
        <span id="cal-sync-status" class="count-badge">Not synced</span>
      </div>

      <div class="cal-topbar">
        <div class="cal-topbar-group">
          <label for="cal-school-year-select" class="cal-label">School Year:</label>
          <select id="cal-school-year-select" class="cal-year-select"></select>
          <button id="cal-btn-settings" class="btn-secondary" type="button">Sheets Sync URL</button>
        </div>
        <div class="cal-topbar-group">
          <button id="cal-btn-reload" class="btn-secondary" type="button">Load from Sheet</button>
          <button id="cal-btn-sync" class="btn-primary" type="button">Save to Master Schedule</button>
        </div>
      </div>

      <div id="cal-status-banner" class="cal-banner">
        <span id="cal-banner-text">Step 1: Click any weekday square below to set it as the First Day of School.</span>
        <button id="cal-btn-reset" class="btn-secondary cal-btn-compact" type="button">Reset Calendar</button>
      </div>

      <div class="cal-month-nav">
        <button id="cal-btn-prev-month" class="btn-secondary" type="button">&larr; Previous Month</button>
        <h3 id="cal-month-title">August 2026</h3>
        <button id="cal-btn-next-month" class="btn-secondary" type="button">Next Month &rarr;</button>
      </div>

      <div class="cal-grid-scroll">
        <div class="cal-weekday-headers">
          <div>Monday</div>
          <div>Tuesday</div>
          <div>Wednesday</div>
          <div>Thursday</div>
          <div>Friday</div>
        </div>
        <div id="cal-calendar-grid" class="cal-calendar-grid"></div>
      </div>

      <div class="cal-legend">
        <span><i class="cal-swatch cal-swatch-full"></i> Full Day (Day 1–6)</span>
        <span><i class="cal-swatch cal-swatch-half"></i> Half Day (Day A–F)</span>
        <span><i class="cal-swatch cal-swatch-pd"></i> PD Day</span>
        <span><i class="cal-swatch cal-swatch-noschool"></i> No School (Excluded from Sheet)</span>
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

      <!-- Google Apps Script URL Modal -->
      <dialog id="cal-url-modal" class="modal cal-modal">
        <div class="modal-content cal-modal-content">
          <div class="edit-modal-header">
            <h3>Google Apps Script Web App URL</h3>
            <button id="cal-btn-x-url-modal" class="icon-close-btn" type="button" aria-label="Close">&times;</button>
          </div>
          <p class="cal-modal-sub">
            Override the deployed Apps Script Web App URL if needed. Leave blank to use the default configured URL for <strong>${tabName}</strong>.
          </p>
          <div class="form-group">
            <label for="cal-script-url-input">Web App URL (ends in /exec)</label>
            <input
              type="url"
              id="cal-script-url-input"
              placeholder="https://script.google.com/macros/s/.../exec"
            />
          </div>
          <div class="cal-modal-footer">
            <button id="cal-btn-cancel-url" class="btn-secondary" type="button">Cancel</button>
            <button id="cal-btn-save-url" class="btn-primary" type="button">Save URL</button>
          </div>
        </div>
      </dialog>
    </section>
  `;

  // Scoped DOM references
  const root = container.querySelector('.cal-module');
  const yearSelect = root.querySelector('#cal-school-year-select');
  const syncStatusEl = root.querySelector('#cal-sync-status');
  const banner = root.querySelector('#cal-status-banner');
  const bannerText = root.querySelector('#cal-banner-text');
  const monthTitle = root.querySelector('#cal-month-title');
  const prevMonthBtn = root.querySelector('#cal-btn-prev-month');
  const nextMonthBtn = root.querySelector('#cal-btn-next-month');
  const grid = root.querySelector('#cal-calendar-grid');
  const resetBtn = root.querySelector('#cal-btn-reset');
  const reloadBtn = root.querySelector('#cal-btn-reload');
  const syncBtn = root.querySelector('#cal-btn-sync');
  const settingsBtn = root.querySelector('#cal-btn-settings');

  const dayModal = root.querySelector('#cal-day-modal');
  const dayModalTitle = root.querySelector('#cal-modal-date-title');
  const dayModalSub = root.querySelector('#cal-modal-date-sub');
  const dayModalActions = root.querySelector('#cal-modal-actions');
  const closeDayModalBtn = root.querySelector('#cal-btn-close-modal');
  const xDayModalBtn = root.querySelector('#cal-btn-x-day-modal');

  const urlModal = root.querySelector('#cal-url-modal');
  const urlInput = root.querySelector('#cal-script-url-input');
  const cancelUrlBtn = root.querySelector('#cal-btn-cancel-url');
  const xUrlModalBtn = root.querySelector('#cal-btn-x-url-modal');
  const saveUrlBtn = root.querySelector('#cal-btn-save-url');

  function initSchoolYearDropdown() {
    yearSelect.innerHTML = '';
    for (let y = 2024; y <= 2032; y++) {
      const opt = document.createElement('option');
      opt.value = String(y);
      opt.textContent = `${y}–${y + 1}`;
      yearSelect.appendChild(opt);
    }
    yearSelect.value = String(state.startYear);
  }

  function setSyncStatus(text) {
    if (!root.isConnected) return;
    syncStatusEl.textContent = text;
  }

  function reconstructStateFromRows(rows) {
    const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date));
    const firstDate = sorted[0].date;
    const lastDate = sorted[sorted.length - 1].date;

    const firstObj = parseISO(firstDate);
    const inferredStartYear =
      firstObj.getMonth() >= 6 ? firstObj.getFullYear() : firstObj.getFullYear() - 1;

    const rowLookup = {};
    sorted.forEach((r) => {
      rowLookup[r.date] = r.dayType;
    });

    const overrides = {};
    const start = parseISO(firstDate);
    const end = parseISO(lastDate);

    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      if (!isWeekday(d)) continue;
      const iso = toISO(d);
      const dayType = rowLookup[iso];

      if (!dayType) {
        // Weekday between first day and last day absent from sheet = No School
        overrides[iso] = 'noschool';
      } else if (dayType === 'PD Day') {
        overrides[iso] = 'pd';
      } else if (/^Day [A-F]$/i.test(dayType)) {
        overrides[iso] = 'half';
      }
    }

    state.startYear = inferredStartYear;
    state.firstDay = firstDate;

    // Only treat last row as explicit Last Day if it isn't the final weekday of June
    const juneLastWeekday = (() => {
      const d = parseISO(getJuneEndISO(inferredStartYear));
      while (!isWeekday(d)) d.setDate(d.getDate() - 1);
      return toISO(d);
    })();

    state.lastDay = lastDate !== juneLastWeekday ? lastDate : null;
    state.overrides = overrides;

    if (!yearSelect.querySelector(`option[value="${state.startYear}"]`)) {
      const opt = document.createElement('option');
      opt.value = String(state.startYear);
      opt.textContent = `${state.startYear}–${state.startYear + 1}`;
      yearSelect.appendChild(opt);
    }
    yearSelect.value = String(state.startYear);
  }

  async function syncToGoogleSheet(exportList) {
    const url = getScriptUrl();
    if (!url) {
      setSyncStatus('Saved locally (set Sheets URL to sync)');
      return;
    }

    setSyncStatus('Syncing to Google Sheet...');
    syncBtn.disabled = true;
    try {
      const data = await saveCalendarSchedule(exportList, url);
      if (!root.isConnected) return;
      if (data.status === 'success') {
        setSyncStatus(`Synced ${data.savedCount} days to '${tabName}'`);
      } else {
        setSyncStatus(`Sync error: ${data.message || 'Unknown'}`);
      }
    } catch (err) {
      setSyncStatus('Sync failed (check Web App URL & permissions)');
      console.error('Calendar sync failed:', err);
    } finally {
      if (root.isConnected) syncBtn.disabled = false;
    }
  }

  async function loadFromGoogleSheet() {
    const url = getScriptUrl();
    if (!url) {
      setSyncStatus('No Sheets URL configured');
      return;
    }

    setSyncStatus('Loading from Google Sheet...');
    reloadBtn.disabled = true;
    try {
      const data = await getCalendarSchedule(url);
      if (!root.isConnected) return;
      if (data.status === 'success' && Array.isArray(data.rows) && data.rows.length > 0) {
        reconstructStateFromRows(data.rows);
        saveLocalState();
        renderCalendar();
        setSyncStatus(`Loaded ${data.rows.length} days from sheet`);
      } else {
        setSyncStatus('Sheet ready (no schedule rows yet)');
      }
    } catch (err) {
      setSyncStatus('Could not load from sheet');
      console.error('Calendar load failed:', err);
    } finally {
      if (root.isConnected) reloadBtn.disabled = false;
    }
  }

  function renderCalendar() {
    const { scheduleMap } = computeSchedule(state);
    const monthInfo = SCHOOL_MONTHS[state.currentMonthIdx];
    const year = state.startYear + monthInfo.yearOffset;
    const month = monthInfo.month;

    monthTitle.textContent = `${monthInfo.name} ${year}`;
    prevMonthBtn.disabled = state.currentMonthIdx === 0;
    nextMonthBtn.disabled = state.currentMonthIdx === SCHOOL_MONTHS.length - 1;

    if (!state.firstDay) {
      banner.classList.remove('is-ready');
      bannerText.textContent =
        'Step 1: Click any weekday square below to set it as the First Day of School.';
    } else {
      banner.classList.add('is-ready');
      const lastInfo = state.lastDay
        ? ` | Last Day: ${state.lastDay}`
        : ' | Runs through end of June';
      bannerText.textContent = `First Day: ${state.firstDay}${lastInfo} — Click any day to edit.`;
    }

    grid.innerHTML = '';

    const firstOfMonth = new Date(year, month, 1);
    const lastOfMonth = new Date(year, month + 1, 0);

    const firstWeekday = new Date(firstOfMonth);
    while (!isWeekday(firstWeekday)) {
      firstWeekday.setDate(firstWeekday.getDate() + 1);
    }

    // Leading empty cells so Monday=0 .. Friday=4 align properly
    const leadingBlanks = firstWeekday.getDay() - 1;
    for (let i = 0; i < leadingBlanks; i++) {
      const blank = document.createElement('div');
      blank.className = 'cal-day-cell is-empty';
      grid.appendChild(blank);
    }

    let renderedCells = leadingBlanks;

    for (let d = new Date(firstOfMonth); d <= lastOfMonth; d.setDate(d.getDate() + 1)) {
      if (!isWeekday(d)) continue;

      const iso = toISO(d);
      const entry = scheduleMap[iso];
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'cal-day-cell';

      if (entry) {
        cell.classList.add(`type-${entry.type}`);
      } else {
        cell.classList.add('is-inactive');
      }

      const isFirst = state.firstDay === iso;
      const isLast = state.lastDay === iso;

      let badgesHTML = '';
      if (isFirst) badgesHTML += '<span class="cal-badge cal-badge-first">First Day</span>';
      if (isLast) badgesHTML += '<span class="cal-badge cal-badge-last">Last Day</span>';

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

    // Trailing empty cells to complete the 5-column row cleanly
    const remainder = renderedCells % 5;
    if (remainder !== 0) {
      for (let i = 0; i < 5 - remainder; i++) {
        const blank = document.createElement('div');
        blank.className = 'cal-day-cell is-empty';
        grid.appendChild(blank);
      }
    }
  }

  function makeActionBtn(label, onClick) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cal-action-btn';
    btn.textContent = label;
    btn.addEventListener('click', () => {
      dayModal.close();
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

  function openDayModal(iso) {
    dayModalTitle.textContent = formatDisplayDate(iso);
    dayModalActions.innerHTML = '';

    // Case 1: First day of school has not been set yet
    if (!state.firstDay) {
      dayModalSub.textContent = 'Set this date as the First Day of School:';
      dayModalActions.appendChild(
        makeActionBtn('Set as First Day — Day 1 (Full Day)', () => {
          state.firstDay = iso;
          state.overrides = getDefaultOverrides(state.startYear);
          delete state.overrides[iso];
          state.lastDay = null;
          commitChange();
        })
      );
      dayModalActions.appendChild(
        makeActionBtn('Set as First Day — Day A (Half Day)', () => {
          state.firstDay = iso;
          state.overrides = {
            ...getDefaultOverrides(state.startYear),
            [iso]: 'half'
          };
          state.lastDay = null;
          commitChange();
        })
      );
      dayModal.showModal();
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
        makeActionBtn('Move First Day Here — Day A (Half Day)', () => {
          restoreDefaultsForRange(iso, prevFirstDay);
          state.firstDay = iso;
          state.overrides[iso] = 'half';
          commitChange();
        })
      );
      dayModal.showModal();
      return;
    }

    // Case 3: Active school day (or after Last Day)
    const { scheduleMap } = computeSchedule(state);
    const current = scheduleMap[iso];
    dayModalSub.textContent = current
      ? `Currently scheduled as: ${current.label}`
      : 'Currently after the Last Day of School.';

    dayModalActions.appendChild(
      makeActionBtn('Full Day (Rotating Day 1–6)', () => {
        delete state.overrides[iso];
        if (state.lastDay && iso > state.lastDay) state.lastDay = iso;
        commitChange();
      })
    );

    dayModalActions.appendChild(
      makeActionBtn('Half Day (Auto-assigns Day A–F & shifts following days)', () => {
        state.overrides[iso] = 'half';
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

    dayModal.showModal();
  }

  // --- Event Listeners ---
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
    state.currentMonthIdx = 0;
    state.firstDay = null;
    state.lastDay = null;
    state.overrides = getDefaultOverrides(state.startYear);
    saveLocalState();
    renderCalendar();
    setSyncStatus('Unsaved (new school year selected)');
  });

  resetBtn.addEventListener('click', () => {
    if (!confirm('Reset the entire calendar for this school year?')) return;
    state.firstDay = null;
    state.lastDay = null;
    state.overrides = getDefaultOverrides(state.startYear);
    commitChange();
  });

  syncBtn.addEventListener('click', () => {
    const { exportList } = computeSchedule(state);
    syncToGoogleSheet(exportList);
  });

  reloadBtn.addEventListener('click', () => {
    loadFromGoogleSheet();
  });

  closeDayModalBtn.addEventListener('click', () => dayModal.close());
  xDayModalBtn.addEventListener('click', () => dayModal.close());
  dayModal.addEventListener('click', (e) => {
    if (e.target === dayModal) dayModal.close();
  });

  settingsBtn.addEventListener('click', () => {
    urlInput.value = getScriptUrl();
    urlModal.showModal();
  });

  cancelUrlBtn.addEventListener('click', () => urlModal.close());
  xUrlModalBtn.addEventListener('click', () => urlModal.close());
  urlModal.addEventListener('click', (e) => {
    if (e.target === urlModal) urlModal.close();
  });

  saveUrlBtn.addEventListener('click', () => {
    const val = urlInput.value.trim();
    if (val) {
      localStorage.setItem(URL_STORAGE_KEY, val);
    } else {
      localStorage.removeItem(URL_STORAGE_KEY);
    }
    urlModal.close();
    if (getScriptUrl()) loadFromGoogleSheet();
  });

  // Initialize UI and hydrate from Google Sheets
  initSchoolYearDropdown();
  renderCalendar();
  await loadFromGoogleSheet();
}
