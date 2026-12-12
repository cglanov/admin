import { SHEETS_CONFIG } from '../config/sheets.config.js';
import { getCalendarSchedule, saveCalendarSchedule } from '../services/sheetsService.js';

const HALF_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
const STORAGE_KEY = 'school_master_calendar_state_v1';

// Next 25 Good Fridays (2027–2051), 2 days before Gregorian Easter Sunday
const GOOD_FRIDAY_DATES = {
  2027: '2027-03-26',
  2028: '2028-04-14',
  2029: '2029-03-30',
  2030: '2030-04-19',
  2031: '2031-04-11',
  2032: '2032-03-26',
  2033: '2033-04-15',
  2034: '2034-04-07',
  2035: '2035-03-23',
  2036: '2036-04-11',
  2037: '2037-04-03',
  2038: '2038-04-23',
  2039: '2039-04-08',
  2040: '2040-03-30',
  2041: '2041-04-19',
  2042: '2042-04-04',
  2043: '2043-03-27',
  2044: '2044-04-15',
  2045: '2045-04-07',
  2046: '2046-03-23',
  2047: '2047-04-12',
  2048: '2048-04-03',
  2049: '2049-04-16',
  2050: '2050-04-08',
  2051: '2051-03-31'
};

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

// --- Date & Time Utilities ---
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

function formatTime12Hour(time24) {
  if (!time24) return '';
  const match = String(time24).trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return String(time24).trim();
  let h = parseInt(match[1], 10);
  const m = match[2];
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m} ${ampm}`;
}

function parseTimeTo24Hour(timeStr) {
  if (!timeStr || timeStr.toLowerCase() === 'all day') return '';
  const trimmed = timeStr.trim();
  if (/^\d{2}:\d{2}$/.test(trimmed)) return trimmed;
  const match = trimmed.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return '';
  let h = parseInt(match[1], 10);
  const m = match[2];
  const period = match[3].toUpperCase();
  if (period === 'PM' && h < 12) h += 12;
  if (period === 'AM' && h === 12) h = 0;
  return `${pad(h)}:${m}`;
}

// Spreadsheet format: "Event Info ** Start Time (or All Day)" + optional " ** End Time"
function serializeEventForSheet(ev) {
  const title = String(ev.title || '').trim();
  const startLabel =
    ev.isAllDay || !ev.startTime ? 'All Day' : formatTime12Hour(ev.startTime);
  const endLabel =
    !ev.isAllDay && ev.endTime ? formatTime12Hour(ev.endTime) : '';
  return endLabel
    ? `${title} ** ${startLabel} ** ${endLabel}`
    : `${title} ** ${startLabel}`;
}

function parseEventFromSheet(raw) {
  const parts = String(raw || '').split(' ** ');
  const title = (parts[0] || '').trim();
  const startPart = (parts[1] || 'All Day').trim();
  const endPart = (parts[2] || '').trim();

  if (!title) return null;

  if (!startPart || startPart.toLowerCase() === 'all day') {
    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      title,
      isAllDay: true,
      startTime: '',
      endTime: ''
    };
  }

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title,
    isAllDay: false,
    startTime: parseTimeTo24Hour(startPart) || startPart,
    endTime: endPart ? parseTimeTo24Hour(endPart) || endPart : ''
  };
}

function formatEventTimeDisplay(ev) {
  if (ev.isAllDay || !ev.startTime) return 'All Day';
  const startStr = formatTime12Hour(ev.startTime);
  const endStr = ev.endTime ? formatTime12Hour(ev.endTime) : '';
  return endStr ? `${startStr} – ${endStr}` : startStr;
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

function isConferenceMonth(iso) {
  const month = parseISO(iso).getMonth();
  return month === 8 || month === 11 || month === 2; // September (8), December (11), March (2)
}

function getCurrentSchoolYearContext(now = new Date()) {
  const year = now.getFullYear();
  const month = now.getMonth();

  if (month >= 7) {
    return { startYear: year, monthIdx: month - 7 };
  }
  if (month <= 5) {
    return { startYear: year - 1, monthIdx: month + 5 };
  }
  return { startYear: year, monthIdx: 0 };
}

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

function getGoodFridayDate(year) {
  if (GOOD_FRIDAY_DATES[year]) {
    return parseISO(GOOD_FRIDAY_DATES[year]);
  }
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return addDays(new Date(year, month - 1, day), -2);
}

function isNoSchoolPmDefaultHalfDay(iso) {
  const d = parseISO(iso);
  const year = d.getFullYear();

  const fourthThuNov = getNthWeekdayOfMonth(year, 10, 4, 4);
  if (iso === toISO(addDays(fourthThuNov, -1))) return true;
  if (d.getMonth() === 11 && d.getDate() === 23) return true;

  return false;
}

function getDefaultHalfDayOverride(iso) {
  return isNoSchoolPmDefaultHalfDay(iso) ? 'half' : 'half-pd';
}

function getHolidayLabels(startYear) {
  const labels = {};
  const nextYear = startYear + 1;

  function setLabel(date, text) {
    labels[toISO(date)] = text;
  }

  setLabel(getNthWeekdayOfMonth(startYear, 8, 1, 1), 'Labor Day');
  setLabel(getNthWeekdayOfMonth(startYear, 9, 1, 2), "Indigenous Peoples' Day");
  setLabel(new Date(startYear, 10, 11), 'Veterans Day');

  const fourthThuNov = getNthWeekdayOfMonth(startYear, 10, 4, 4);
  setLabel(fourthThuNov, 'Thanksgiving');
  setLabel(addDays(fourthThuNov, 1), 'Thanksgiving Break');

  setLabel(new Date(startYear, 11, 24), 'Christmas Eve');
  setLabel(new Date(startYear, 11, 25), 'Christmas Day');
  for (let day = 26; day <= 30; day++) {
    setLabel(new Date(startYear, 11, day), 'Winter Break');
  }
  setLabel(new Date(startYear, 11, 31), "New Year's Eve");
  setLabel(new Date(nextYear, 0, 1), "New Year's Day");
  setLabel(new Date(nextYear, 0, 6), "Three Kings' Day");
  setLabel(getNthWeekdayOfMonth(nextYear, 0, 1, 3), 'MLK Jr. Day');

  const thirdMonFeb = getNthWeekdayOfMonth(nextYear, 1, 1, 3);
  setLabel(thirdMonFeb, "Presidents' Day");
  setLabel(addDays(thirdMonFeb, 1), 'Winter Break');

  setLabel(getGoodFridayDate(nextYear), 'Good Friday');
  setLabel(getLastWeekdayOfMonth(nextYear, 4, 1), 'Memorial Day');
  setLabel(new Date(nextYear, 5, 19), 'Juneteenth');

  return labels;
}

function getDefaultOverrides(startYear) {
  const overrides = {};
  const nextYear = startYear + 1;

  function markIfWeekday(date, type) {
    if (isWeekday(date)) {
      overrides[toISO(date)] = type;
    }
  }

  markIfWeekday(getNthWeekdayOfMonth(startYear, 8, 1, 1), 'noschool');
  markIfWeekday(getNthWeekdayOfMonth(startYear, 9, 1, 2), 'noschool');

  const firstMonNov = getNthWeekdayOfMonth(startYear, 10, 1, 1);
  markIfWeekday(addDays(firstMonNov, 1), 'pd');

  markIfWeekday(new Date(startYear, 10, 11), 'noschool');

  const fourthThuNov = getNthWeekdayOfMonth(startYear, 10, 4, 4);
  markIfWeekday(addDays(fourthThuNov, -1), 'half');
  markIfWeekday(fourthThuNov, 'noschool');
  markIfWeekday(addDays(fourthThuNov, 1), 'noschool');

  markIfWeekday(new Date(startYear, 11, 23), 'half');

  const winterStart = new Date(startYear, 11, 24);
  const winterEnd = new Date(nextYear, 0, 1);
  for (let d = new Date(winterStart); d <= winterEnd; d.setDate(d.getDate() + 1)) {
    markIfWeekday(d, 'noschool');
  }

  markIfWeekday(new Date(nextYear, 0, 6), 'noschool');
  markIfWeekday(getNthWeekdayOfMonth(nextYear, 0, 1, 3), 'noschool');

  const thirdMonFeb = getNthWeekdayOfMonth(nextYear, 1, 1, 3);
  markIfWeekday(thirdMonFeb, 'noschool');
  markIfWeekday(addDays(thirdMonFeb, 1), 'noschool');

  markIfWeekday(getGoodFridayDate(nextYear), 'noschool');
  markIfWeekday(getLastWeekdayOfMonth(nextYear, 4, 1), 'noschool');
  markIfWeekday(new Date(nextYear, 5, 19), 'noschool');

  return overrides;
}

function getMonthStaffMeetingDates(year, month, scheduleMap) {
  const meetingDates = new Set();
  const lastDay = new Date(year, month + 1, 0).getDate();
  let fullTuesdayCount = 0;

  for (let day = 1; day <= lastDay; day++) {
    const d = new Date(year, month, day);
    if (d.getDay() !== 2) continue;
    const iso = toISO(d);
    const entry = scheduleMap[iso];
    if (entry && entry.type === 'full') {
      fullTuesdayCount++;
      if (fullTuesdayCount <= 4) {
        meetingDates.add(iso);
      }
    }
  }

  return meetingDates;
}

// --- Core Schedule Calculation Engine ---
function computeSchedule(state) {
  const scheduleMap = {};
  const exportList = [];
  const eventsByDate = state.events || {};
  let fullDays = 0;
  let halfDays = 0;
  let halfPdDays = 0;
  let halfConfDays = 0;
  let pdDays = 0;

  if (!state.firstDay) {
    Object.entries(state.overrides || {}).forEach(([iso, override]) => {
      if (override === 'noschool') {
        scheduleMap[iso] = { type: 'noschool', label: 'No School' };
      } else if (override === 'pd') {
        scheduleMap[iso] = { type: 'pd', label: 'PD Day' };
      } else if (override === 'half' || override === 'half-pd' || override === 'half-conf') {
        const pmType =
          override === 'half-pd' ? 'pd' : override === 'half-conf' ? 'conf' : 'noschool';
        scheduleMap[iso] = {
          type: 'half',
          pmType,
          label: 'Half Day'
        };
      }
    });

    // Export any standalone events added even before First Day is set
    Object.keys(eventsByDate)
      .sort()
      .forEach((iso) => {
        const dayEvents = (eventsByDate[iso] || []).map(serializeEventForSheet);
        if (dayEvents.length > 0) {
          const entry = scheduleMap[iso];
          exportList.push({
            date: iso,
            dayType: entry ? entry.label : 'No School',
            afternoon:
              entry && entry.type === 'half'
                ? entry.pmType === 'pd'
                  ? 'PD'
                  : entry.pmType === 'conf'
                    ? 'Conferences'
                    : 'No School'
                : '',
            events: dayEvents
          });
        }
      });

    return {
      scheduleMap,
      exportList,
      stats: {
        schoolDays: 0,
        fullDays: 0,
        halfDays: 0,
        halfPdDays: 0,
        halfConfDays: 0,
        pdDays: 0
      }
    };
  }

  const start = parseISO(state.firstDay);
  const juneEnd = parseISO(getJuneEndISO(state.startYear));
  const end = state.lastDay ? parseISO(state.lastDay) : juneEnd;
  const exportedDates = new Set();

  let fullCounter = 1; // 1..6
  let halfIndex = 0;   // 0..5 -> A..F

  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    if (!isWeekday(d)) continue;

    const iso = toISO(d);
    const override = state.overrides[iso] || 'full';
    const dayEvents = (eventsByDate[iso] || []).map(serializeEventForSheet);

    if (override === 'noschool') {
      scheduleMap[iso] = { type: 'noschool', label: 'No School' };
      // Only include No School days in sheet if they contain scheduled events
      if (dayEvents.length > 0) {
        exportList.push({
          date: iso,
          dayType: 'No School',
          afternoon: '',
          events: dayEvents
        });
        exportedDates.add(iso);
      }
    } else if (override === 'pd') {
      scheduleMap[iso] = { type: 'pd', label: 'PD Day' };
      pdDays++;
      exportList.push({
        date: iso,
        dayType: 'PD Day',
        afternoon: '',
        events: dayEvents
      });
      exportedDates.add(iso);
    } else if (override === 'half' || override === 'half-pd' || override === 'half-conf') {
      const letter = HALF_LETTERS[halfIndex];
      const label = `Day ${letter}`;
      const pmType =
        override === 'half-pd' ? 'pd' : override === 'half-conf' ? 'conf' : 'noschool';
      scheduleMap[iso] = {
        type: 'half',
        pmType,
        label
      };
      halfIndex = (halfIndex + 1) % 6;
      halfDays++;
      if (pmType === 'pd') halfPdDays++;
      if (pmType === 'conf') halfConfDays++;
      const afternoonLabel =
        pmType === 'pd' ? 'PD' : pmType === 'conf' ? 'Conferences' : 'No School';
      exportList.push({
        date: iso,
        dayType: label,
        afternoon: afternoonLabel,
        events: dayEvents
      });
      exportedDates.add(iso);
    } else {
      const label = `Day ${fullCounter}`;
      scheduleMap[iso] = { type: 'full', label };
      fullCounter = (fullCounter % 6) + 1;
      fullDays++;
      exportList.push({
        date: iso,
        dayType: label,
        afternoon: '',
        events: dayEvents
      });
      exportedDates.add(iso);
    }
  }

  // Include any dates outside [firstDay..lastDay] that have scheduled events
  Object.keys(eventsByDate)
    .sort()
    .forEach((iso) => {
      if (exportedDates.has(iso)) return;
      const dayEvents = (eventsByDate[iso] || []).map(serializeEventForSheet);
      if (dayEvents.length > 0) {
        exportList.push({
          date: iso,
          dayType: 'No School',
          afternoon: '',
          events: dayEvents
        });
      }
    });

  exportList.sort((a, b) => a.date.localeCompare(b.date));

  return {
    scheduleMap,
    exportList,
    stats: {
      schoolDays: fullDays + halfDays,
      fullDays,
      halfDays,
      halfPdDays,
      halfConfDays,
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
    overrides: getDefaultOverrides(currentContext.startYear),
    events: {}      // { [iso]: Array<{ id, title, isAllDay, startTime, endTime }> }
  };

  function saveLocalState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function loadLocalState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Number(parsed.startYear) === currentContext.startYear) {
          const parsedOverrides =
            parsed.overrides && typeof parsed.overrides === 'object' ? parsed.overrides : {};
          const parsedEvents =
            parsed.events && typeof parsed.events === 'object' ? parsed.events : {};

          state = {
            ...state,
            firstDay: parsed.firstDay || null,
            lastDay: parsed.lastDay || null,
            overrides: parsed.firstDay
              ? parsedOverrides
              : { ...getDefaultOverrides(currentContext.startYear), ...parsedOverrides },
            events: parsedEvents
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
        <span><i class="cal-swatch cal-swatch-half-pd"></i> Half Day (PM: PD)</span>
        <span><i class="cal-swatch cal-swatch-half-conf"></i> Half Day (PM: Conferences)</span>
        <span><i class="cal-swatch cal-swatch-half"></i> Half Day (PM: No School)</span>
        <span><i class="cal-swatch cal-swatch-pd"></i> PD Day</span>
        <span><i class="cal-swatch cal-swatch-noschool"></i> No School / Weekend / Unscheduled</span>
      </div>

      <!-- Unified Day & Event Modal -->
      <dialog id="cal-day-modal" class="modal cal-modal">
        <div class="modal-content cal-modal-content">
          <div class="edit-modal-header">
            <h3 id="cal-modal-date-title">Selected Date</h3>
            <button id="cal-btn-x-day-modal" class="icon-close-btn" type="button" aria-label="Close">&times;</button>
          </div>
          <p id="cal-modal-date-sub" class="cal-modal-sub"></p>

          <!-- Top Day Type Buttons -->
          <div id="cal-modal-top-types" class="cal-modal-top-types"></div>

          <!-- Half Day PM Setting (appears when right side of a Half Day is clicked) -->
          <div id="cal-modal-pm-section" class="cal-modal-pm-section hidden"></div>

          <!-- Optional First/Last Day Boundary Actions -->
          <div id="cal-modal-boundary-actions" class="cal-modal-boundary-actions"></div>

          <!-- Discrete Events Section -->
          <div class="cal-modal-events-section">
            <div class="cal-events-header">
              <h4>Scheduled Events</h4>
            </div>
            <div id="cal-modal-events-list" class="cal-modal-events-list"></div>

            <form id="cal-event-form" class="cal-event-form">
              <div class="cal-event-input-row">
                <input
                  type="text"
                  id="cal-event-title-input"
                  placeholder="Event description (e.g., Assembly, Field Trip)"
                  required
                />
                <select id="cal-event-time-mode" aria-label="Event timing">
                  <option value="allday" selected>All Day</option>
                  <option value="specific">Start Time</option>
                </select>
              </div>

              <div id="cal-event-time-fields" class="cal-event-time-fields hidden">
                <label class="cal-time-field">
                  <span>Start Time</span>
                  <input type="time" id="cal-event-start-input" />
                </label>
                <div class="cal-end-time-wrap">
                  <button type="button" id="cal-btn-toggle-endtime" class="btn-secondary cal-small-btn">
                    + Add End Time
                  </button>
                  <label id="cal-event-end-label" class="cal-time-field hidden">
                    <span>End Time</span>
                    <input type="time" id="cal-event-end-input" />
                  </label>
                </div>
              </div>

              <div class="cal-event-form-footer">
                <span id="cal-event-form-error" class="form-error"></span>
                <button type="submit" class="btn-primary cal-small-btn">Add Event</button>
              </div>
            </form>
          </div>

          <div class="cal-modal-footer">
            <button id="cal-btn-close-modal" class="btn-secondary" type="button">Done</button>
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
            Warning: This will erase all calendar settings, custom day assignments, scheduled events, and synced Master Schedule entries. This action cannot be undone.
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
  const topTypesContainer = root.querySelector('#cal-modal-top-types');
  const pmSectionContainer = root.querySelector('#cal-modal-pm-section');
  const boundaryActionsContainer = root.querySelector('#cal-modal-boundary-actions');
  const eventsListContainer = root.querySelector('#cal-modal-events-list');
  const eventForm = root.querySelector('#cal-event-form');
  const eventTitleInput = root.querySelector('#cal-event-title-input');
  const eventTimeMode = root.querySelector('#cal-event-time-mode');
  const eventTimeFields = root.querySelector('#cal-event-time-fields');
  const eventStartInput = root.querySelector('#cal-event-start-input');
  const toggleEndTimeBtn = root.querySelector('#cal-btn-toggle-endtime');
  const eventEndLabel = root.querySelector('#cal-event-end-label');
  const eventEndInput = root.querySelector('#cal-event-end-input');
  const eventFormError = root.querySelector('#cal-event-form-error');
  const closeDayModalBtn = root.querySelector('#cal-btn-close-modal');
  const xDayModalBtn = root.querySelector('#cal-btn-x-day-modal');

  const resetModal = root.querySelector('#cal-reset-modal');
  const resetCloseX = root.querySelector('#cal-reset-close-x');
  const resetCancelBtn = root.querySelector('#cal-reset-cancel');
  const resetConfirmBtn = root.querySelector('#cal-reset-confirm');

  let syncLabelTimer = null;
  let activeModalIso = null;
  let activeModalShowPm = false;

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
    const maxYear = Math.max(2050, currentContext.startYear + 24);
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

    const eventsMap = {};
    matchingRows.forEach((r) => {
      if (Array.isArray(r.events) && r.events.length > 0) {
        const parsed = r.events.map(parseEventFromSheet).filter(Boolean);
        if (parsed.length > 0) {
          eventsMap[r.date] = parsed;
        }
      }
    });

    const instructionalRows = matchingRows.filter(
      (r) => r.dayType && r.dayType !== 'No School'
    );

    state.events = eventsMap;

    if (instructionalRows.length === 0) {
      return Object.keys(eventsMap).length > 0;
    }

    const sorted = [...instructionalRows].sort((a, b) => a.date.localeCompare(b.date));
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

      if (!dayType || dayType === 'No School') {
        overrides[iso] = 'noschool';
      } else if (dayType === 'PD Day') {
        overrides[iso] = 'pd';
      } else if (/^Day [A-F]$/i.test(dayType)) {
        const pm = String(row.afternoon || '').trim().toLowerCase();
        if (pm === 'no school' || pm === 'noschool') {
          overrides[iso] = 'half';
        } else if (pm === 'pd' || pm === 'pd day') {
          overrides[iso] = 'half-pd';
        } else if (pm === 'conferences' || pm === 'conference' || pm === 'conf') {
          overrides[iso] = 'half-conf';
        } else {
          overrides[iso] = getDefaultHalfDayOverride(iso);
        }
      } else if (/^Day [A-F]\s*(?:\/|-|\()?\s*(?:conferences|conference|conf)\)?$/i.test(dayType)) {
        overrides[iso] = 'half-conf';
      } else if (/^Day [A-F]\s*(?:\/|-|\()?\s*PD\)?$/i.test(dayType)) {
        overrides[iso] = 'half-pd';
      }
    }

    state.firstDay = firstDate;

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

  function renderCellEventsHTML(iso) {
    const dayEvents = state.events[iso] || [];
    if (dayEvents.length === 0) return '';

    const items = dayEvents
      .map((ev) => {
        const timeStr = formatEventTimeDisplay(ev);
        const safeTitle = ev.title
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;');
        return `<div class="cal-cell-event-item" title="${safeTitle} (${timeStr})"><span class="cal-ev-time">${timeStr}:</span> ${safeTitle}</div>`;
      })
      .join('');

    return `<div class="cal-cell-events">${items}</div>`;
  }

  // Dynamically scale event text size so all scheduled event info fits inside its calendar square
  function fitAllCellEvents() {
    const containers = grid.querySelectorAll('.cal-cell-events');
    containers.forEach((el) => {
      let fontSize = 11.5; // px starting max size
      const minFontSize = 6.5;
      el.style.fontSize = `${fontSize}px`;
      el.style.lineHeight = '1.15';

      while (
        fontSize > minFontSize &&
        (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1)
      ) {
        fontSize -= 0.5;
        el.style.fontSize = `${fontSize}px`;
      }
    });
  }

  function renderCalendar() {
    const { scheduleMap, stats } = computeSchedule(state);
    const holidayLabels = getHolidayLabels(state.startYear);
    const monthInfo = SCHOOL_MONTHS[state.currentMonthIdx];
    const year = state.startYear + monthInfo.yearOffset;
    const month = monthInfo.month;
    const staffMeetingDates = getMonthStaffMeetingDates(year, month, scheduleMap);

    schoolDayCountEl.textContent = `Total School Days: ${stats.schoolDays}`;
    const halfNotes = [];
    if (stats.halfPdDays > 0) halfNotes.push(`${stats.halfPdDays} PM PD`);
    if (stats.halfConfDays > 0) halfNotes.push(`${stats.halfConfDays} Conferences`);
    const halfNoteStr = halfNotes.length > 0 ? ` (${halfNotes.join(', ')})` : '';
    schoolDayCountEl.title = `Full Days: ${stats.fullDays} | Half Days: ${stats.halfDays}${halfNoteStr} | PD Days: ${stats.pdDays}`;

    monthTitle.textContent = `${monthInfo.name} ${year}`;
    prevMonthBtn.disabled = state.currentMonthIdx === 0;
    nextMonthBtn.disabled = state.currentMonthIdx === SCHOOL_MONTHS.length - 1;

    grid.innerHTML = '';

    const firstOfMonth = new Date(year, month, 1);
    const lastOfMonth = new Date(year, month + 1, 0);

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
      const isStaffMeeting = staffMeetingDates.has(iso);
      const eventsHTML = renderCellEventsHTML(iso);

      let badgesHTML = '';
      if (isFirst) badgesHTML += '<span class="cal-badge cal-badge-first">First Day</span>';
      if (isLast) badgesHTML += '<span class="cal-badge cal-badge-last">Last Day</span>';
      if (isStaffMeeting) {
        badgesHTML += '<span class="cal-badge cal-badge-staff-meeting">Staff Meeting</span>';
      }

      // Split interactive cell for Half Days (Left: Day settings | Right: Half Day PM + Day settings)
      if (entry && entry.type === 'half') {
        const pmType =
          entry.pmType === 'pd' ? 'pd' : entry.pmType === 'conf' ? 'conf' : 'noschool';
        const pmLabel =
          pmType === 'pd' ? 'PD' : pmType === 'conf' ? 'Conferences' : 'No School';

        const splitCell = document.createElement('div');
        splitCell.className = `cal-day-cell is-split type-half${pmType !== 'noschool' ? ` type-half-${pmType}` : ''}`;

        const leftBtn = document.createElement('button');
        leftBtn.type = 'button';
        leftBtn.className = 'cal-half-side cal-half-left';
        leftBtn.title = 'Click to edit day settings & events';
        leftBtn.innerHTML = `
          <div class="cal-cell-top">
            <span class="cal-date-num">${d.getDate()}</span>
          </div>
          ${eventsHTML}
          <div class="cal-day-label">${entry.label}</div>
        `;
        leftBtn.addEventListener('click', () => openDayModal(iso, { showPmSettings: false }));

        const rightBtn = document.createElement('button');
        rightBtn.type = 'button';
        rightBtn.className = `cal-half-side cal-half-right pm-${pmType}`;
        rightBtn.title = 'Click right side to configure Half Day PM & events';
        rightBtn.innerHTML = `
          <div class="cal-cell-top">
            <div class="cal-badges">${badgesHTML}</div>
          </div>
          <div class="cal-day-label cal-half-pm-label">${pmLabel}</div>
        `;
        rightBtn.addEventListener('click', () => openDayModal(iso, { showPmSettings: true }));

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

      const holidayName =
        entry && entry.type === 'noschool' ? holidayLabels[iso] || '' : '';

      cell.innerHTML = `
        <div class="cal-cell-top">
          <span class="cal-date-num">${d.getDate()}</span>
          <div class="cal-badges">${badgesHTML}</div>
        </div>
        ${
          holidayName
            ? `<div class="cal-holiday-label" title="${holidayName}">${holidayName}</div>`
            : ''
        }
        ${eventsHTML}
        ${
          entry
            ? `<div class="cal-day-label">${entry.label}</div>`
            : '<div class="cal-unscheduled">Not scheduled</div>'
        }
      `;

      cell.addEventListener('click', () => openDayModal(iso, { showPmSettings: false }));
      grid.appendChild(cell);
      renderedCells++;
    }

    const remainder = renderedCells % 7;
    if (remainder !== 0) {
      for (let i = 0; i < 7 - remainder; i++) {
        const blank = document.createElement('div');
        blank.className = 'cal-day-cell is-empty';
        grid.appendChild(blank);
        renderedCells++;
      }
    }

    grid.style.setProperty('--cal-rows', String(renderedCells / 7));
    requestAnimationFrame(fitAllCellEvents);
  }

  function commitChange({ refreshModal = false } = {}) {
    saveLocalState();
    renderCalendar();
    if (refreshModal && activeModalIso && dayModal.open) {
      renderDayModalContent(activeModalIso, activeModalShowPm);
    }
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

  function applyDayTypeSelection(iso, targetType) {
    if (!state.firstDay) {
      state.firstDay = iso;
      state.overrides = { ...getDefaultOverrides(state.startYear), ...state.overrides };
      state.lastDay = null;
    } else if (iso < state.firstDay) {
      const prevFirstDay = state.firstDay;
      restoreDefaultsForRange(iso, prevFirstDay);
      state.firstDay = iso;
    }

    if (targetType === 'full') {
      delete state.overrides[iso];
      activeModalShowPm = false;
    } else if (targetType === 'half') {
      const existing = state.overrides[iso];
      if (existing !== 'half' && existing !== 'half-pd' && existing !== 'half-conf') {
        state.overrides[iso] = getDefaultHalfDayOverride(iso);
      }
    } else if (targetType === 'pd') {
      state.overrides[iso] = 'pd';
      activeModalShowPm = false;
    } else if (targetType === 'noschool') {
      state.overrides[iso] = 'noschool';
      activeModalShowPm = false;
    }

    if (state.lastDay && iso > state.lastDay && targetType !== 'noschool') {
      state.lastDay = iso;
    }

    commitChange({ refreshModal: true });
  }

  function renderModalEventsList(iso) {
    const dayEvents = state.events[iso] || [];
    eventsListContainer.innerHTML = '';

    if (dayEvents.length === 0) {
      eventsListContainer.innerHTML =
        '<p class="cal-events-empty">No discrete events scheduled for this date.</p>';
      return;
    }

    dayEvents.forEach((ev) => {
      const row = document.createElement('div');
      row.className = 'cal-event-item-row';

      const info = document.createElement('div');
      info.className = 'cal-event-item-info';

      const titleSpan = document.createElement('span');
      titleSpan.className = 'cal-event-item-title';
      titleSpan.textContent = ev.title;

      const timeBadge = document.createElement('span');
      timeBadge.className = 'cal-event-item-time';
      timeBadge.textContent = formatEventTimeDisplay(ev);

      info.append(titleSpan, timeBadge);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'cal-event-delete-btn';
      delBtn.title = 'Delete event';
      delBtn.setAttribute('aria-label', `Delete ${ev.title}`);
      delBtn.innerHTML = '&times;';
      delBtn.addEventListener('click', () => {
        state.events[iso] = (state.events[iso] || []).filter((item) => item.id !== ev.id);
        if (state.events[iso].length === 0) {
          delete state.events[iso];
        }
        commitChange({ refreshModal: true });
      });

      row.append(info, delBtn);
      eventsListContainer.appendChild(row);
    });
  }

  function renderDayModalContent(iso, showPmSettings) {
    dayModalTitle.textContent = formatDisplayDate(iso);
    topTypesContainer.innerHTML = '';
    pmSectionContainer.innerHTML = '';
    boundaryActionsContainer.innerHTML = '';

    const { scheduleMap } = computeSchedule(state);
    const holidayLabels = getHolidayLabels(state.startYear);
    const current = scheduleMap[iso];
    const currentType = current ? current.type : null;

    if (!state.firstDay) {
      dayModalSub.textContent = 'Select a day type to start the school year on this date, or add events below.';
    } else if (current) {
      const pmLabel =
        current.pmType === 'pd'
          ? 'PD'
          : current.pmType === 'conf'
            ? 'Conferences'
            : 'No School';
      const pmSuffix = current.type === 'half' ? ` (PM: ${pmLabel})` : '';
      const holidaySuffix =
        current.type === 'noschool' && holidayLabels[iso]
          ? ` — ${holidayLabels[iso]}`
          : '';
      dayModalSub.textContent = `Current status: ${current.label}${pmSuffix}${holidaySuffix}`;
    } else {
      dayModalSub.textContent = 'Currently outside active school days.';
    }

    // Top row: 'Full Day', 'Half Day', 'PD Day', and 'No School' without parenthetical text
    const dayTypeButtons = [
      { id: 'full', label: 'Full Day' },
      { id: 'half', label: 'Half Day' },
      { id: 'pd', label: 'PD Day' },
      { id: 'noschool', label: 'No School' }
    ];

    dayTypeButtons.forEach(({ id, label }) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cal-top-type-btn${currentType === id ? ' is-selected' : ''}`;
      btn.textContent = label;
      btn.addEventListener('click', () => applyDayTypeSelection(iso, id));
      topTypesContainer.appendChild(btn);
    });

    // Half Day PM Setting (appears when user clicked the right side of a Half Day)
    if (showPmSettings && currentType === 'half') {
      pmSectionContainer.classList.remove('hidden');

      const pmHeading = document.createElement('div');
      pmHeading.className = 'cal-pm-heading';
      pmHeading.textContent = 'Half Day PM Setting:';

      const pmBtnRow = document.createElement('div');
      pmBtnRow.className = 'cal-pm-btn-row';

      const currentOverride = state.overrides[iso];
      const currentPm =
        currentOverride === 'half-pd'
          ? 'pd'
          : currentOverride === 'half-conf'
            ? 'conf'
            : 'noschool';

      const pmOptions = [
        { id: 'pd', override: 'half-pd', label: 'PD' },
        ...(isConferenceMonth(iso)
          ? [{ id: 'conf', override: 'half-conf', label: 'Conferences' }]
          : []),
        { id: 'noschool', override: 'half', label: 'No School' }
      ];

      pmOptions.forEach((opt) => {
        const pmBtn = document.createElement('button');
        pmBtn.type = 'button';
        pmBtn.className = `cal-pm-btn${currentPm === opt.id ? ' is-selected' : ''}`;
        pmBtn.textContent = opt.label;
        pmBtn.addEventListener('click', () => {
          state.overrides[iso] = opt.override;
          commitChange({ refreshModal: true });
        });
        pmBtnRow.appendChild(pmBtn);
      });

      pmSectionContainer.append(pmHeading, pmBtnRow);
    } else {
      pmSectionContainer.classList.add('hidden');
    }

    // Compact secondary boundary controls when First Day is already set
    if (state.firstDay && iso >= state.firstDay) {
      if (state.firstDay !== iso) {
        const setFirstBtn = document.createElement('button');
        setFirstBtn.type = 'button';
        setFirstBtn.className = 'cal-boundary-btn';
        setFirstBtn.textContent = 'Set as First Day';
        setFirstBtn.addEventListener('click', () => {
          state.firstDay = iso;
          if (state.overrides[iso] === 'noschool' || state.overrides[iso] === 'pd') {
            delete state.overrides[iso];
          }
          Object.keys(state.overrides).forEach((k) => {
            if (k < iso) delete state.overrides[k];
          });
          if (state.lastDay && state.lastDay < iso) state.lastDay = null;
          commitChange({ refreshModal: true });
        });
        boundaryActionsContainer.appendChild(setFirstBtn);
      }

      const lastBtn = document.createElement('button');
      lastBtn.type = 'button';
      lastBtn.className = 'cal-boundary-btn';
      if (state.lastDay === iso) {
        lastBtn.textContent = 'Clear Last Day';
        lastBtn.addEventListener('click', () => {
          state.lastDay = null;
          commitChange({ refreshModal: true });
        });
      } else {
        lastBtn.textContent = 'Set as Last Day';
        lastBtn.addEventListener('click', () => {
          state.lastDay = iso;
          commitChange({ refreshModal: true });
        });
      }
      boundaryActionsContainer.appendChild(lastBtn);
    }

    renderModalEventsList(iso);
  }

  function resetEventForm() {
    eventTitleInput.value = '';
    eventTimeMode.value = 'allday';
    eventTimeFields.classList.add('hidden');
    eventStartInput.value = '';
    eventEndInput.value = '';
    eventEndLabel.classList.add('hidden');
    toggleEndTimeBtn.classList.remove('hidden');
    eventFormError.textContent = '';
  }

  function openDayModal(iso, { showPmSettings = false } = {}) {
    activeModalIso = iso;
    activeModalShowPm = showPmSettings;
    resetEventForm();
    renderDayModalContent(iso, showPmSettings);
    if (!dayModal.open) dayModal.showModal();
  }

  // --- Event Form Listeners ---
  eventTimeMode.addEventListener('change', () => {
    eventFormError.textContent = '';
    if (eventTimeMode.value === 'specific') {
      eventTimeFields.classList.remove('hidden');
      eventStartInput.focus();
    } else {
      eventTimeFields.classList.add('hidden');
      eventStartInput.value = '';
      eventEndInput.value = '';
      eventEndLabel.classList.add('hidden');
      toggleEndTimeBtn.classList.remove('hidden');
    }
  });

  toggleEndTimeBtn.addEventListener('click', () => {
    toggleEndTimeBtn.classList.add('hidden');
    eventEndLabel.classList.remove('hidden');
    eventEndInput.focus();
  });

  eventForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!activeModalIso) return;

    const title = eventTitleInput.value.trim();
    if (!title) {
      eventFormError.textContent = 'Please enter an event description.';
      return;
    }

    const isAllDay = eventTimeMode.value === 'allday';
    const startTime = isAllDay ? '' : eventStartInput.value.trim();
    const endTime =
      !isAllDay && !eventEndLabel.classList.contains('hidden')
        ? eventEndInput.value.trim()
        : '';

    if (!isAllDay && !startTime) {
      eventFormError.textContent = 'Please select a start time or switch to All Day.';
      return;
    }

    if (!state.events[activeModalIso]) {
      state.events[activeModalIso] = [];
    }

    state.events[activeModalIso].push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      title,
      isAllDay,
      startTime,
      endTime
    });

    resetEventForm();
    commitChange({ refreshModal: true });
  });

  // --- General Event Listeners ---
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
    state.events = {};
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
      state.events = {};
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

  // Refit event text dynamically when window/grid resizes
  const resizeObserver = new ResizeObserver(() => {
    fitAllCellEvents();
  });
  resizeObserver.observe(grid);

  // Initialize UI on current school year/month and hydrate from Google Sheets
  initSchoolYearDropdown();
  renderCalendar();
  await loadFromGoogleSheet();
}
