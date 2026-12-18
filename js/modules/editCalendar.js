import { SHEETS_CONFIG } from '../config/sheets.config.js';
import { getCalendarSchedule, saveCalendarSchedule } from '../services/sheetsService.js';
import {
  renderStaffPdScheduler,
  normalizeStaffPdRecord,
  DEFAULT_PD_LOCATION,
  isPdKind
} from './staffPdScheduler.js';

const HALF_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
const STORAGE_KEY = 'school_master_calendar_state_v1';
const STAFF_MEETING_PREFIX = 'Staff Meeting: ';
const PD_EVENT_PREFIX = 'PD: ';
const AUTO_PD_SUMMARY_PREFIX = 'PD Schedule: ';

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

// August (month 7) through June (month 5 of next year); July added dynamically if Snow/PD Days extend into July
const BASE_SCHOOL_MONTHS = [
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

function formatSidebarDate(iso) {
  const d = parseISO(iso);
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric'
  });
}

function formatMonthYearLabel(ym) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function escapeHTML(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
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

  const isAutoPdSummary = title.startsWith(AUTO_PD_SUMMARY_PREFIX);

  if (!startPart || startPart.toLowerCase() === 'all day') {
    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      title,
      isAllDay: true,
      startTime: '',
      endTime: '',
      ...(isAutoPdSummary ? { isAutoPdSummary: true } : {})
    };
  }

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title,
    isAllDay: false,
    startTime: parseTimeTo24Hour(startPart) || startPart,
    endTime: endPart ? parseTimeTo24Hour(endPart) || endPart : '',
    ...(isAutoPdSummary ? { isAutoPdSummary: true } : {})
  };
}

function formatEventTimeDisplay(ev) {
  if (ev.isAllDay || !ev.startTime) return 'All Day';
  const startStr = formatTime12Hour(ev.startTime);
  const endStr = ev.endTime ? formatTime12Hour(ev.endTime) : '';
  return endStr ? `${startStr} – ${endStr}` : startStr;
}

// --- Staff Meeting & PD Helpers ---
function normalizeRemovedStaffMeetingsMap(raw) {
  const map = {};
  if (!raw) return map;
  if (Array.isArray(raw)) {
    raw.forEach((iso) => {
      if (iso) map[String(iso)] = true;
    });
  } else if (raw instanceof Set) {
    raw.forEach((iso) => {
      if (iso) map[String(iso)] = true;
    });
  } else if (typeof raw === 'object') {
    Object.entries(raw).forEach(([iso, val]) => {
      if (val) map[iso] = true;
    });
  }
  return map;
}

function isRemovedStaffMeeting(removedStaffMeetings, iso) {
  if (!removedStaffMeetings) return false;
  if (removedStaffMeetings instanceof Set) return removedStaffMeetings.has(iso);
  if (Array.isArray(removedStaffMeetings)) return removedStaffMeetings.includes(iso);
  return Boolean(removedStaffMeetings[iso]);
}

function formatStaffMeetingSummary(record) {
  const titles = (record?.topics || [])
    .map((t) => String(t?.title || '').trim())
    .filter(Boolean);
  return titles.join(' / ');
}

function formatPdSummaryTitle(record) {
  const titles = (record?.topics || [])
    .map((t) => String(t?.title || '').trim())
    .filter(Boolean);
  const loc = String(record?.location || '').trim();
  const hasCustomLocation =
    Boolean(loc) && loc.toLowerCase() !== DEFAULT_PD_LOCATION.toLowerCase();

  if (titles.length === 0 && !hasCustomLocation) return '';

  const topicText = titles.join(' / ');
  if (topicText && hasCustomLocation) {
    return `${AUTO_PD_SUMMARY_PREFIX}${topicText} (${loc})`;
  }
  if (topicText) {
    return `${AUTO_PD_SUMMARY_PREFIX}${topicText}`;
  }
  return `${AUTO_PD_SUMMARY_PREFIX}Location: ${loc}`;
}

function isAutoPdSummaryEvent(ev) {
  return Boolean(
    ev &&
      (ev.isAutoPdSummary ||
        String(ev.title || '').startsWith(AUTO_PD_SUMMARY_PREFIX))
  );
}

function upsertAutoPdSummaryEvent(eventStore, iso, summaryTitle) {
  const existing = (eventStore[iso] || []).filter((ev) => !isAutoPdSummaryEvent(ev));
  if (summaryTitle) {
    eventStore[iso] = [
      {
        id: `spd-${iso}-${Date.now()}`,
        title: summaryTitle,
        isAllDay: true,
        startTime: '',
        endTime: '',
        isAutoPdSummary: true
      },
      ...existing
    ];
  } else if (existing.length > 0) {
    eventStore[iso] = existing;
  } else {
    delete eventStore[iso];
  }
}

function removeAutoPdSummaryEvent(eventStore, iso) {
  upsertAutoPdSummaryEvent(eventStore, iso, '');
}

function isWeekday(date) {
  const day = date.getDay();
  return day !== 0 && day !== 6;
}

function getJuneEndISO(startYear) {
  return `${startYear + 1}-06-30`;
}

function getJuneLastWeekdayISO(startYear) {
  const d = parseISO(getJuneEndISO(startYear));
  while (!isWeekday(d)) d.setDate(d.getDate() - 1);
  return toISO(d);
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

function getMonthStaffMeetingDates(year, month, scheduleMap, removedStaffMeetings = {}) {
  const meetingDates = new Set();
  const lastDay = new Date(year, month + 1, 0).getDate();

  for (let day = 1; day <= lastDay; day++) {
    const d = new Date(year, month, day);
    if (d.getDay() !== 2) continue;
    const iso = toISO(d);
    if (isRemovedStaffMeeting(removedStaffMeetings, iso)) continue;
    const entry = scheduleMap[iso];
    if (entry && (entry.type === 'full' || (entry.type === 'half' && entry.pmType !== 'pd'))) {
      meetingDates.add(iso);
    }
  }

  return meetingDates;
}

// --- Core Schedule Calculation Engine ---
function computeSchedule(state) {
  const scheduleMap = {};
  const exportList = [];
  const eventsByDate = state.events || {};
  const pdEventsByDate = state.pdEvents || {};
  const topicsByDate = state.staffMeetingTopics || {};
  const removedStaffMeetings = state.removedStaffMeetings || {};
  const schoolYearStartISO = `${state.startYear}-08-01`;
  const schoolYearEndISO = `${state.startYear + 1}-07-31`;

  let fullDays = 0;
  let halfDays = 0;
  let halfPdDays = 0;
  let halfConfDays = 0;
  let pdDays = 0;
  let snowDays = 0;

  function buildDaySheetEvents(iso, isStaffMeeting, entry) {
    const list = [];
    const topic = isStaffMeeting ? String(topicsByDate[iso] || '').trim() : '';
    if (topic) {
      list.push(`${STAFF_MEETING_PREFIX}${topic} ** All Day`);
    }
    (eventsByDate[iso] || []).forEach((ev) => {
      list.push(serializeEventForSheet(ev));
    });
    if (entry && entry.type === 'half' && entry.pmType === 'pd') {
      (pdEventsByDate[iso] || []).forEach((ev) => {
        list.push(`${PD_EVENT_PREFIX}${serializeEventForSheet(ev)}`);
      });
    }
    return list;
  }

  if (!state.firstDay) {
    Object.entries(state.overrides || {}).forEach(([iso, override]) => {
      if (iso < schoolYearStartISO || iso > schoolYearEndISO) return;
      if (override === 'noschool') {
        scheduleMap[iso] = { type: 'noschool', label: 'No School' };
      } else if (override === 'snow') {
        scheduleMap[iso] = { type: 'snow', label: 'Snow Day' };
      } else if (override === 'pd') {
        scheduleMap[iso] = { type: 'pd', label: 'PD Day' };
        if (isWeekday(parseISO(iso))) {
          pdDays++;
        }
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

    const exportDateSet = new Set([
      ...Object.keys(eventsByDate),
      ...Object.keys(pdEventsByDate),
      ...Object.keys(scheduleMap).filter(
        (iso) =>
          scheduleMap[iso].type === 'pd' ||
          (scheduleMap[iso].type === 'half' && scheduleMap[iso].pmType === 'pd')
      )
    ]);

    Array.from(exportDateSet)
      .sort()
      .forEach((iso) => {
        if (iso < schoolYearStartISO || iso > schoolYearEndISO) return;
        const entry = scheduleMap[iso];
        const dayEvents = buildDaySheetEvents(iso, false, entry);
        if (
          (entry &&
            (entry.type === 'pd' || (entry.type === 'half' && entry.pmType === 'pd'))) ||
          dayEvents.length > 0
        ) {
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
        teacherWorkDays: pdDays,
        fullDays: 0,
        halfDays: 0,
        halfPdDays: 0,
        halfConfDays: 0,
        pdDays,
        snowDays: 0
      }
    };
  }

  const start = parseISO(state.firstDay);
  const juneEnd = parseISO(getJuneEndISO(state.startYear));
  const end = state.lastDay ? parseISO(state.lastDay) : juneEnd;
  const startISO = state.firstDay;
  const endISO = toISO(end);

  let fullCounter = 1; // 1..6
  let halfIndex = 0;   // 0..5 -> A..F

  // First pass: assign day types and rotating Day # / Day A–F within [firstDay..end]
  const rawRows = [];
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    if (!isWeekday(d)) continue;

    const iso = toISO(d);
    const override = state.overrides[iso] || 'full';

    if (override === 'noschool') {
      scheduleMap[iso] = { type: 'noschool', label: 'No School' };
      rawRows.push({ iso, dayType: 'No School', afternoon: '', isNoSchool: true });
    } else if (override === 'snow') {
      scheduleMap[iso] = { type: 'snow', label: 'Snow Day' };
      snowDays++;
      rawRows.push({ iso, dayType: 'Snow Day', afternoon: '', isSnow: true });
    } else if (override === 'pd') {
      scheduleMap[iso] = { type: 'pd', label: 'PD Day' };
      pdDays++;
      rawRows.push({ iso, dayType: 'PD Day', afternoon: '' });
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
      rawRows.push({ iso, dayType: label, afternoon: afternoonLabel });
    } else {
      const label = `Day ${fullCounter}`;
      scheduleMap[iso] = { type: 'full', label };
      fullCounter = (fullCounter % 6) + 1;
      fullDays++;
      rawRows.push({ iso, dayType: label, afternoon: '' });
    }
  }

  // Include standalone PD Days (and standalone Half Day PDs) preceding First Day or following Last Day
  Object.entries(state.overrides || {}).forEach(([iso, override]) => {
    if (override !== 'pd' && override !== 'half-pd') return;
    if (iso >= startISO && iso <= endISO) return;
    if (iso < schoolYearStartISO || iso > schoolYearEndISO) return;
    if (!isWeekday(parseISO(iso))) return;

    if (override === 'pd') {
      scheduleMap[iso] = { type: 'pd', label: 'PD Day' };
      pdDays++;
      rawRows.push({ iso, dayType: 'PD Day', afternoon: '' });
    } else if (override === 'half-pd') {
      scheduleMap[iso] = { type: 'half', pmType: 'pd', label: 'Half Day' };
      rawRows.push({ iso, dayType: 'Half Day', afternoon: 'PD' });
    }
  });

  rawRows.sort((a, b) => a.iso.localeCompare(b.iso));

  // Second pass: determine Staff Meeting days (all eligible non-removed Tuesdays) & build exportList
  const staffMeetingsByMonth = {};
  const exportedDates = new Set();

  rawRows.forEach((row) => {
    const d = parseISO(row.iso);
    const ymKey = `${d.getFullYear()}-${d.getMonth()}`;
    if (!staffMeetingsByMonth[ymKey]) {
      staffMeetingsByMonth[ymKey] = getMonthStaffMeetingDates(
        d.getFullYear(),
        d.getMonth(),
        scheduleMap,
        removedStaffMeetings
      );
    }
    const isStaffMeeting = staffMeetingsByMonth[ymKey].has(row.iso);
    const dayEvents = buildDaySheetEvents(row.iso, isStaffMeeting, scheduleMap[row.iso]);

    if (row.isNoSchool && dayEvents.length === 0) {
      return; // Exclude plain No School days from Master Schedule unless they have events
    }

    exportList.push({
      date: row.iso,
      dayType: row.dayType,
      afternoon: row.afternoon,
      events: dayEvents
    });
    exportedDates.add(row.iso);
  });

  // Include any dates outside [firstDay..lastDay] that have scheduled events
  Object.keys(eventsByDate)
    .sort()
    .forEach((iso) => {
      if (exportedDates.has(iso)) return;
      if (iso < schoolYearStartISO || iso > schoolYearEndISO) return;
      const dayEvents = buildDaySheetEvents(iso, false, scheduleMap[iso]);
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

  const schoolDays = fullDays + halfDays;

  return {
    scheduleMap,
    exportList,
    stats: {
      schoolDays,
      teacherWorkDays: schoolDays + pdDays,
      fullDays,
      halfDays,
      halfPdDays,
      halfConfDays,
      pdDays,
      snowDays
    }
  };
}

function buildStaffPdExportList(state, scheduleMap) {
  const schoolYearStartISO = `${state.startYear}-08-01`;
  const schoolYearEndISO = `${state.startYear + 1}-07-31`;
  const removedMap = normalizeRemovedStaffMeetingsMap(state.removedStaffMeetings);
  const savedRecords = state.staffPdSchedule || {};
  const entriesByDate = new Map();

  Object.entries(savedRecords).forEach(([iso, rawRec]) => {
    if (iso < schoolYearStartISO || iso > schoolYearEndISO) return;
    const sched = scheduleMap[iso];
    if (!sched) return;

    let resolvedKind = null;
    if (sched.type === 'pd') {
      resolvedKind = 'pd-full';
    } else if (sched.type === 'half' && sched.pmType === 'pd') {
      resolvedKind = 'pd-half';
    } else if (
      parseISO(iso).getDay() === 2 &&
      (sched.type === 'full' || (sched.type === 'half' && sched.pmType !== 'pd')) &&
      !removedMap[iso]
    ) {
      resolvedKind = 'staff-meeting';
    }

    if (!resolvedKind) return;

    const normalized = normalizeStaffPdRecord(rawRec, {
      date: iso,
      kind: resolvedKind,
      legacyTopic: resolvedKind === 'staff-meeting' ? state.staffMeetingTopics?.[iso] || '' : ''
    });

    entriesByDate.set(iso, {
      date: normalized.date,
      kind: normalized.kind,
      status: 'active',
      location: normalized.location,
      topics: normalized.topics,
      assignments: normalized.assignments
    });
  });

  Object.keys(removedMap).forEach((iso) => {
    if (iso < schoolYearStartISO || iso > schoolYearEndISO) return;
    if (entriesByDate.has(iso)) return;
    entriesByDate.set(iso, {
      date: iso,
      kind: 'staff-meeting',
      status: 'removed',
      location: '',
      topics: [],
      assignments: {}
    });
  });

  return Array.from(entriesByDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}

export async function render(container, { onBack } = {}) {
  const scriptUrl =
    SHEETS_CONFIG.calendar.appsScriptEndpoint || SHEETS_CONFIG.appsScriptEndpoint || '';
  const currentContext = getCurrentSchoolYearContext();

  let state = {
    startYear: currentContext.startYear,
    currentMonthIdx: currentContext.monthIdx,
    firstDay: null,           // "YYYY-MM-DD"
    lastDay: null,            // "YYYY-MM-DD"
    overrides: getDefaultOverrides(currentContext.startYear),
    events: {},               // { [iso]: Array<{ id, title, isAllDay, startTime, endTime }> }
    pdEvents: {},             // { [iso]: Array<{ id, title, isAllDay, startTime, endTime }> } for Half-Day PM PD
    staffMeetingTopics: {},   // { [iso]: string }
    staffPdSchedule: {},      // { [iso]: { date, kind, location, topics, assignments } }
    removedStaffMeetings: {}  // { [iso]: true }
  };

  function getActiveSchoolMonths() {
    const months = [...BASE_SCHOOL_MONTHS];
    const julyStart = `${state.startYear + 1}-07-01`;
    const julyEnd = `${state.startYear + 1}-07-31`;
    const hasJulyPd = Object.entries(state.overrides || {}).some(
      ([iso, val]) => (val === 'pd' || val === 'half-pd') && iso >= julyStart && iso <= julyEnd
    );
    if ((state.lastDay && state.lastDay >= julyStart) || hasJulyPd) {
      months.push({ month: 6, yearOffset: 1, name: 'July' });
    }
    return months;
  }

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
          const parsedPdEvents =
            parsed.pdEvents && typeof parsed.pdEvents === 'object' ? parsed.pdEvents : {};
          const parsedTopics =
            parsed.staffMeetingTopics && typeof parsed.staffMeetingTopics === 'object'
              ? parsed.staffMeetingTopics
              : {};
          const parsedStaffPd =
            parsed.staffPdSchedule && typeof parsed.staffPdSchedule === 'object'
              ? parsed.staffPdSchedule
              : {};
          const parsedRemoved = normalizeRemovedStaffMeetingsMap(parsed.removedStaffMeetings);

          state = {
            ...state,
            firstDay: parsed.firstDay || null,
            lastDay: parsed.lastDay || null,
            overrides: parsed.firstDay
              ? parsedOverrides
              : { ...getDefaultOverrides(currentContext.startYear), ...parsedOverrides },
            events: parsedEvents,
            pdEvents: parsedPdEvents,
            staffMeetingTopics: parsedTopics,
            staffPdSchedule: parsedStaffPd,
            removedStaffMeetings: parsedRemoved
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
      <div id="cal-calendar-view" class="cal-calendar-view">
        <div class="cal-topbar">
          <div class="cal-topbar-group cal-topbar-left">
            <h2 class="cal-title">Edit Calendar</h2>
            <div class="cal-year-control">
              <label for="cal-school-year-select" class="cal-label">School Year:</label>
              <select id="cal-school-year-select" class="cal-year-select"></select>
            </div>
            <button id="cal-btn-staff-pd" class="cal-staff-pd-launcher-btn" type="button">
              Staff Meeting &amp; PD Scheduling
            </button>
            <button id="cal-btn-sync" class="btn-primary cal-sync-btn" type="button">
              Save to Master Schedule
            </button>
            <button id="cal-btn-reset" class="btn-danger cal-reset-btn" type="button">
              Reset Calendar
            </button>
          </div>
          <div class="cal-topbar-group cal-topbar-right">
            <div class="cal-day-counts">
              <span id="cal-school-day-count" class="cal-day-count-badge">School in Session: 0</span>
              <span id="cal-teacher-day-count" class="cal-day-count-badge cal-teacher-count-badge">Teacher Work Days: 0</span>
            </div>
            <button id="cal-btn-main-menu" class="btn-secondary" type="button">&larr; Main Menu</button>
          </div>
        </div>

        <div class="cal-workspace">
          <aside class="cal-events-sidebar" aria-label="Scheduled Events">
            <div class="cal-sidebar-header">
              <h4>Scheduled Events</h4>
              <span id="cal-sidebar-count" class="cal-sidebar-count">0</span>
            </div>
            <div id="cal-events-sidebar-list" class="cal-sidebar-list"></div>
          </aside>

          <div class="cal-main-pane">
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
          </div>
        </div>

        <div class="cal-legend">
          <span><i class="cal-swatch cal-swatch-full"></i> Full Day (Day 1–6)</span>
          <span><i class="cal-swatch cal-swatch-half-pd"></i> Half Day (PM: PD)</span>
          <span><i class="cal-swatch cal-swatch-half-conf"></i> Half Day (PM: Conferences)</span>
          <span><i class="cal-swatch cal-swatch-half"></i> Half Day (PM: No School)</span>
          <span><i class="cal-swatch cal-swatch-pd"></i> PD Day</span>
          <span><i class="cal-swatch cal-swatch-snow"></i> Snow Day</span>
          <span><i class="cal-swatch cal-swatch-noschool"></i> No School / Weekend / Unscheduled</span>
        </div>
      </div>

      <!-- Dedicated full-viewport view container for Staff Meeting & PD Scheduling -->
      <div id="cal-staff-pd-view" class="cal-staff-pd-view hidden"></div>

      <!-- POPUP 1: Day Type & Schedule Settings Modal (triggered by clicking bottom 'Day #' / PM badge) -->
      <dialog id="cal-day-type-modal" class="modal cal-modal">
        <div class="modal-content cal-modal-content">
          <div class="edit-modal-header">
            <h3 id="cal-type-modal-title">Day Settings</h3>
            <button id="cal-btn-x-type-modal" class="icon-close-btn" type="button" aria-label="Close">&times;</button>
          </div>
          <p id="cal-type-modal-sub" class="cal-modal-sub"></p>

          <div id="cal-type-modal-options" class="cal-type-options-grid"></div>

          <!-- Half Day PM setting sub-panel -->
          <div id="cal-type-modal-pm" class="cal-modal-pm-section hidden"></div>

          <!-- First Day / Last Day boundary buttons -->
          <div id="cal-type-modal-boundaries" class="cal-modal-boundary-actions"></div>

          <div class="cal-modal-footer">
            <button id="cal-btn-close-type-modal" class="btn-secondary" type="button">Close</button>
          </div>
        </div>
      </dialog>

      <!-- POPUP 2: Events & Staff Meeting Modal (triggered by clicking main body of calendar square or right-side of Half-Day PD) -->
      <dialog id="cal-events-modal" class="modal cal-modal">
        <div class="modal-content cal-modal-content">
          <div class="edit-modal-header">
            <h3 id="cal-events-modal-title">Scheduled Events</h3>
            <button id="cal-btn-x-events-modal" class="icon-close-btn" type="button" aria-label="Close">&times;</button>
          </div>
          <p id="cal-events-modal-sub" class="cal-modal-sub"></p>

          <!-- Special Input Slot for Staff Meeting Days -->
          <div id="cal-staff-meeting-slot" class="cal-staff-meeting-slot hidden">
            <label for="cal-staff-meeting-topic-input" class="cal-staff-meeting-label">
              Staff Meeting Topic
            </label>
            <div class="cal-staff-meeting-row">
              <input
                type="text"
                id="cal-staff-meeting-topic-input"
                placeholder="Enter topic for this staff meeting..."
              />
              <button type="button" id="cal-btn-save-topic" class="btn-primary cal-small-btn">
                Save Topic
              </button>
              <button type="button" id="cal-btn-clear-topic" class="btn-secondary cal-small-btn hidden">
                Clear
              </button>
            </div>
          </div>

          <!-- Existing Discrete Events List -->
          <div class="cal-modal-events-section">
            <div class="cal-events-header">
              <h4 id="cal-events-list-heading">Events on This Day</h4>
            </div>
            <div id="cal-modal-events-list" class="cal-modal-events-list"></div>

            <!-- Add New Event Form -->
            <form id="cal-event-form" class="cal-event-form">
              <div class="cal-event-input-row">
                <input
                  type="text"
                  id="cal-event-title-input"
                  placeholder="Event info (e.g., Assembly, Field Trip)"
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
            <button id="cal-btn-close-events-modal" class="btn-secondary" type="button">Done</button>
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
            Warning: This will erase all calendar settings, custom day assignments, scheduled events, Staff Meeting &amp; PD schedules, and synced Master Schedule entries. This action cannot be undone.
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
  const calendarViewEl = root.querySelector('#cal-calendar-view');
  const staffPdViewEl = root.querySelector('#cal-staff-pd-view');
  const staffPdLauncherBtn = root.querySelector('#cal-btn-staff-pd');
  const yearSelect = root.querySelector('#cal-school-year-select');
  const schoolDayCountEl = root.querySelector('#cal-school-day-count');
  const teacherDayCountEl = root.querySelector('#cal-teacher-day-count');
  const mainMenuBtn = root.querySelector('#cal-btn-main-menu');
  const sidebarCountEl = root.querySelector('#cal-sidebar-count');
  const sidebarListEl = root.querySelector('#cal-events-sidebar-list');
  const monthTitle = root.querySelector('#cal-month-title');
  const prevMonthBtn = root.querySelector('#cal-btn-prev-month');
  const nextMonthBtn = root.querySelector('#cal-btn-next-month');
  const grid = root.querySelector('#cal-calendar-grid');
  const syncBtn = root.querySelector('#cal-btn-sync');
  const resetBtn = root.querySelector('#cal-btn-reset');

  // Popup 1: Day Type Modal refs
  const dayTypeModal = root.querySelector('#cal-day-type-modal');
  const typeModalTitle = root.querySelector('#cal-type-modal-title');
  const typeModalSub = root.querySelector('#cal-type-modal-sub');
  const typeModalOptions = root.querySelector('#cal-type-modal-options');
  const typeModalPm = root.querySelector('#cal-type-modal-pm');
  const typeModalBoundaries = root.querySelector('#cal-type-modal-boundaries');
  const closeTypeModalBtn = root.querySelector('#cal-btn-close-type-modal');
  const xTypeModalBtn = root.querySelector('#cal-btn-x-type-modal');

  // Popup 2: Events & Staff Meeting Modal refs
  const eventsModal = root.querySelector('#cal-events-modal');
  const eventsModalTitle = root.querySelector('#cal-events-modal-title');
  const eventsModalSub = root.querySelector('#cal-events-modal-sub');
  const staffMeetingSlot = root.querySelector('#cal-staff-meeting-slot');
  const staffMeetingTopicInput = root.querySelector('#cal-staff-meeting-topic-input');
  const saveTopicBtn = root.querySelector('#cal-btn-save-topic');
  const clearTopicBtn = root.querySelector('#cal-btn-clear-topic');
  const eventsListHeading = root.querySelector('#cal-events-list-heading');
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
  const closeEventsModalBtn = root.querySelector('#cal-btn-close-events-modal');
  const xEventsModalBtn = root.querySelector('#cal-btn-x-events-modal');

  // Reset Modal refs
  const resetModal = root.querySelector('#cal-reset-modal');
  const resetCloseX = root.querySelector('#cal-reset-close-x');
  const resetCancelBtn = root.querySelector('#cal-reset-cancel');
  const resetConfirmBtn = root.querySelector('#cal-reset-confirm');

  let syncLabelTimer = null;
  let activeTypeModalIso = null;
  let activeTypeModalFocusPm = false;
  let activeEventsModalIso = null;
  let activeEventsModalScope = 'general'; // 'general' | 'pm-pd'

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

  function reconstructStateFromRows(rows, staffPdRows = []) {
    const schoolYearStartISO = `${state.startYear}-08-01`;
    const schoolYearEndISO = `${state.startYear + 1}-07-31`;
    const matchingRows = (rows || []).filter(
      (r) => r.date >= schoolYearStartISO && r.date <= schoolYearEndISO
    );
    const matchingStaffPdRows = (staffPdRows || []).filter(
      (r) => r.date >= schoolYearStartISO && r.date <= schoolYearEndISO
    );

    if (matchingRows.length === 0 && matchingStaffPdRows.length === 0) return false;

    const eventsMap = {};
    const pdEventsMap = {};
    const topicsMap = {};
    const staffPdMap = {};
    const removedStaffMap = {};

    matchingRows.forEach((r) => {
      if (Array.isArray(r.events) && r.events.length > 0) {
        const parsedEvents = [];
        const parsedPdEvents = [];
        r.events.forEach((rawEv) => {
          const str = String(rawEv || '').trim();
          if (str.startsWith(STAFF_MEETING_PREFIX)) {
            const topicPart = str.slice(STAFF_MEETING_PREFIX.length).split(' ** ')[0].trim();
            if (topicPart) {
              topicsMap[r.date] = topicPart;
            }
          } else if (str.startsWith(PD_EVENT_PREFIX)) {
            const parsedPd = parseEventFromSheet(str.slice(PD_EVENT_PREFIX.length));
            if (parsedPd) parsedPdEvents.push(parsedPd);
          } else {
            const parsed = parseEventFromSheet(str);
            if (parsed) parsedEvents.push(parsed);
          }
        });
        if (parsedEvents.length > 0) {
          eventsMap[r.date] = parsedEvents;
        }
        if (parsedPdEvents.length > 0) {
          pdEventsMap[r.date] = parsedPdEvents;
        }
      }
    });

    matchingStaffPdRows.forEach((rec) => {
      if (rec.status === 'removed' && rec.kind === 'staff-meeting') {
        removedStaffMap[rec.date] = true;
        delete topicsMap[rec.date];
      } else if (rec.status !== 'removed') {
        const normalized = normalizeStaffPdRecord(rec, {
          date: rec.date,
          kind: rec.kind,
          legacyTopic: rec.kind === 'staff-meeting' ? topicsMap[rec.date] || '' : ''
        });
        staffPdMap[rec.date] = normalized;
        if (normalized.kind === 'staff-meeting') {
          const summary = formatStaffMeetingSummary(normalized);
          if (summary) {
            topicsMap[rec.date] = summary;
          }
        }
      }
    });

    state.events = eventsMap;
    state.pdEvents = pdEventsMap;
    state.staffMeetingTopics = topicsMap;
    state.staffPdSchedule = staffPdMap;
    state.removedStaffMeetings = removedStaffMap;

    // Identify instructional school-in-session days so outer PD days do not shift First/Last Day
    const schoolSessionRows = matchingRows.filter(
      (r) =>
        r.dayType &&
        (/^Day [1-6]$/i.test(r.dayType) || /^Day [A-F]\b/i.test(r.dayType))
    );

    if (schoolSessionRows.length === 0) {
      const overrides = getDefaultOverrides(state.startYear);
      let hasPdRows = false;
      matchingRows.forEach((r) => {
        if (r.dayType === 'PD Day') {
          overrides[r.date] = 'pd';
          hasPdRows = true;
        } else if (r.dayType === 'Half Day' && /^pd/i.test(String(r.afternoon || '').trim())) {
          overrides[r.date] = 'half-pd';
          hasPdRows = true;
        }
      });
      state.firstDay = null;
      state.lastDay = null;
      state.overrides = overrides;
      return (
        hasPdRows ||
        Object.keys(eventsMap).length > 0 ||
        Object.keys(pdEventsMap).length > 0 ||
        Object.keys(topicsMap).length > 0 ||
        Object.keys(staffPdMap).length > 0 ||
        Object.keys(removedStaffMap).length > 0
      );
    }

    const sortedSession = [...schoolSessionRows].sort((a, b) => a.date.localeCompare(b.date));
    const firstDate = sortedSession[0].date;
    const lastDate = sortedSession[sortedSession.length - 1].date;

    const rowLookup = {};
    matchingRows.forEach((r) => {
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
      } else if (dayType === 'Snow Day') {
        overrides[iso] = 'snow';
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

    // Restore standalone PD Days (and Half Day PDs) preceding First Day or following Last Day
    matchingRows.forEach((r) => {
      if (r.date >= firstDate && r.date <= lastDate) return;
      if (r.dayType === 'PD Day') {
        overrides[r.date] = 'pd';
      } else if (r.dayType === 'Half Day' && /^pd/i.test(String(r.afternoon || '').trim())) {
        overrides[r.date] = 'half-pd';
      }
    });

    state.firstDay = firstDate;

    const juneLastWeekday = getJuneLastWeekdayISO(state.startYear);
    state.lastDay = lastDate !== juneLastWeekday ? lastDate : null;
    state.overrides = overrides;
    return true;
  }

  async function syncToGoogleSheet(exportList, staffPdList = []) {
    if (!scriptUrl) {
      setSyncButtonFeedback('Saved Locally');
      return;
    }

    syncBtn.disabled = true;
    setSyncButtonFeedback('Saving...', 0);
    try {
      const data = await saveCalendarSchedule(exportList, scriptUrl, staffPdList);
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
      const rows = Array.isArray(data.rows) ? data.rows : [];
      const staffPdRows = Array.isArray(data.staffPdSchedule) ? data.staffPdSchedule : [];
      if (data.status === 'success' && (rows.length > 0 || staffPdRows.length > 0)) {
        const applied = reconstructStateFromRows(rows, staffPdRows);
        if (applied) {
          saveLocalState();
          renderCalendar({ scrollSidebar: true, smoothScroll: false });
        }
      }
    } catch (err) {
      console.error('Calendar load failed:', err);
    }
  }

  function renderCellEventsHTML(iso, scope = 'general') {
    const dayEvents = scope === 'pm-pd' ? state.pdEvents[iso] || [] : state.events[iso] || [];
    if (dayEvents.length === 0) return '';

    const parts = dayEvents.map((ev) => {
      const timeStr = formatEventTimeDisplay(ev);
      const safeTitle = escapeHTML(ev.title);
      return `<div class="cal-cell-event-item" title="${safeTitle} (${timeStr})"><span class="cal-ev-time">${timeStr}:</span> ${safeTitle}</div>`;
    });

    return `<div class="cal-cell-events">${parts.join('')}</div>`;
  }

  // Dynamically scale event text size so everything fits inside its calendar square
  function fitAllCellEvents() {
    const containers = grid.querySelectorAll('.cal-cell-events');
    containers.forEach((el) => {
      let fontSize = 11.5; // px starting max size
      const minFontSize = 6;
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

  // --- Left-Side Scheduled Events Sidebar ---
  function buildSidebarItems(scheduleMap, holidayLabels, activeMonths) {
    const schoolYearStartISO = `${state.startYear}-08-01`;
    const schoolYearEndISO = `${state.startYear + 1}-07-31`;
    const allStaffMeetingDates = new Set();

    activeMonths.forEach((m) => {
      const year = state.startYear + m.yearOffset;
      const dates = getMonthStaffMeetingDates(
        year,
        m.month,
        scheduleMap,
        state.removedStaffMeetings
      );
      dates.forEach((iso) => allStaffMeetingDates.add(iso));
    });

    const dateSet = new Set([
      ...Object.keys(scheduleMap),
      ...Object.keys(state.events || {}),
      ...Object.keys(state.pdEvents || {}),
      ...allStaffMeetingDates
    ]);

    const sortedDates = Array.from(dateSet)
      .filter((iso) => iso >= schoolYearStartISO && iso <= schoolYearEndISO)
      .sort();

    const items = [];

    sortedDates.forEach((iso) => {
      const entry = scheduleMap[iso];
      const isStaffMeeting = allStaffMeetingDates.has(iso);
      const generalEvents = state.events[iso] || [];
      const pmPdEvents =
        entry && entry.type === 'half' && entry.pmType === 'pd'
          ? state.pdEvents[iso] || []
          : [];
      const ym = iso.slice(0, 7);

      if (entry && entry.type === 'noschool') {
        const holidayName = holidayLabels[iso];
        if (holidayName) {
          const isBreak = /break/i.test(holidayName);
          items.push({
            iso,
            ym,
            kind: isBreak ? 'break' : 'holiday',
            tag: isBreak ? 'Break' : 'Holiday',
            title: holidayName,
            clickTarget: 'type'
          });
        } else {
          items.push({
            iso,
            ym,
            kind: 'break',
            tag: 'Break',
            title: 'No School / Break',
            clickTarget: 'type'
          });
        }
      } else if (entry && entry.type === 'snow') {
        items.push({
          iso,
          ym,
          kind: 'snow',
          tag: 'Snow Day',
          title: 'Snow Day',
          clickTarget: 'type'
        });
      } else if (entry && entry.type === 'pd') {
        items.push({
          iso,
          ym,
          kind: 'pd',
          tag: 'PD Day',
          title: 'Professional Development Day',
          clickTarget: 'events'
        });
      } else if (entry && entry.type === 'half') {
        const pmLabel =
          entry.pmType === 'pd'
            ? 'PM: PD'
            : entry.pmType === 'conf'
              ? 'PM: Conferences'
              : 'PM: No School';
        items.push({
          iso,
          ym,
          kind: 'half',
          tag: 'Half Day',
          title: `${entry.label} (${pmLabel})`,
          clickTarget: entry.pmType === 'pd' ? 'pm-pd' : 'type'
        });
      }

      if (isStaffMeeting) {
        const topic = String(state.staffMeetingTopics[iso] || '').trim();
        items.push({
          iso,
          ym,
          kind: 'staff-meeting',
          tag: 'Staff Meeting',
          title: topic ? `${STAFF_MEETING_PREFIX}${topic}` : 'Staff Meeting',
          clickTarget: 'events'
        });
      }

      generalEvents.forEach((ev) => {
        items.push({
          iso,
          ym,
          kind: 'event',
          tag: formatEventTimeDisplay(ev),
          title: ev.title,
          clickTarget: 'events'
        });
      });

      pmPdEvents.forEach((ev) => {
        items.push({
          iso,
          ym,
          kind: 'pd-event',
          tag: `PM PD • ${formatEventTimeDisplay(ev)}`,
          title: ev.title,
          clickTarget: 'pm-pd'
        });
      });
    });

    return items;
  }

  function scrollSidebarToMonth(year, month, { smooth = true } = {}) {
    const targetYM = `${year}-${pad(month + 1)}`;
    const firstItemInMonth = sidebarListEl.querySelector(
      `.cal-sidebar-item[data-ym="${targetYM}"]`
    );

    let targetEl = firstItemInMonth;
    if (
      firstItemInMonth &&
      firstItemInMonth.previousElementSibling &&
      firstItemInMonth.previousElementSibling.classList.contains('cal-sidebar-month-header') &&
      firstItemInMonth.previousElementSibling.dataset.ym === targetYM
    ) {
      targetEl = firstItemInMonth.previousElementSibling;
    }

    if (!targetEl) {
      const allItems = Array.from(sidebarListEl.querySelectorAll('.cal-sidebar-item'));
      targetEl =
        allItems.find((el) => el.dataset.ym >= targetYM) ||
        allItems[allItems.length - 1] ||
        null;
    }

    if (!targetEl) return;

    const containerRect = sidebarListEl.getBoundingClientRect();
    const targetRect = targetEl.getBoundingClientRect();
    const nextScrollTop = sidebarListEl.scrollTop + (targetRect.top - containerRect.top) - 4;

    sidebarListEl.scrollTo({
      top: Math.max(0, nextScrollTop),
      behavior: smooth ? 'smooth' : 'auto'
    });
  }

  function renderEventsSidebar(scheduleMap, holidayLabels, activeMonths, activeYear, activeMonth) {
    const items = buildSidebarItems(scheduleMap, holidayLabels, activeMonths);
    const activeYM = `${activeYear}-${pad(activeMonth + 1)}`;
    const prevScrollTop = sidebarListEl.scrollTop;

    sidebarCountEl.textContent = String(items.length);
    sidebarListEl.innerHTML = '';

    if (items.length === 0) {
      sidebarListEl.innerHTML =
        '<p class="cal-sidebar-empty">No scheduled events for this school year.</p>';
      return;
    }

    let currentGroupYM = null;

    items.forEach((item) => {
      if (item.ym !== currentGroupYM) {
        currentGroupYM = item.ym;
        const header = document.createElement('div');
        header.className = `cal-sidebar-month-header${item.ym === activeYM ? ' is-active-month' : ''}`;
        header.dataset.ym = item.ym;
        header.textContent = formatMonthYearLabel(item.ym);
        sidebarListEl.appendChild(header);
      }

      const rowBtn = document.createElement('button');
      rowBtn.type = 'button';
      rowBtn.className = `cal-sidebar-item is-kind-${item.kind}${item.ym === activeYM ? ' is-active-month' : ''}`;
      rowBtn.dataset.ym = item.ym;
      rowBtn.dataset.iso = item.iso;
      rowBtn.innerHTML = `
        <div class="cal-sidebar-item-meta">
          <span class="cal-sidebar-date">${escapeHTML(formatSidebarDate(item.iso))}</span>
          <span class="cal-sidebar-tag is-kind-${item.kind}">${escapeHTML(item.tag)}</span>
        </div>
        <div class="cal-sidebar-item-title">${escapeHTML(item.title)}</div>
      `;

      rowBtn.addEventListener('click', () => {
        const d = parseISO(item.iso);
        const targetMonthIdx = activeMonths.findIndex(
          (m) => state.startYear + m.yearOffset === d.getFullYear() && m.month === d.getMonth()
        );
        if (targetMonthIdx !== -1 && targetMonthIdx !== state.currentMonthIdx) {
          state.currentMonthIdx = targetMonthIdx;
          saveLocalState();
          renderCalendar({ scrollSidebar: false });
        }

        if (item.clickTarget === 'pm-pd') {
          openEventsModal(item.iso, { scope: 'pm-pd' });
        } else if (item.clickTarget === 'events') {
          openEventsModal(item.iso, { scope: 'general' });
        } else {
          openDayTypeModal(item.iso, { focusPm: false });
        }
      });

      sidebarListEl.appendChild(rowBtn);
    });

    sidebarListEl.scrollTop = prevScrollTop;
  }

  function renderCalendar({ scrollSidebar = false, smoothScroll = true } = {}) {
    const { scheduleMap, stats } = computeSchedule(state);
    const holidayLabels = getHolidayLabels(state.startYear);
    const activeMonths = getActiveSchoolMonths();
    if (state.currentMonthIdx >= activeMonths.length) {
      state.currentMonthIdx = activeMonths.length - 1;
    }

    const monthInfo = activeMonths[state.currentMonthIdx];
    const year = state.startYear + monthInfo.yearOffset;
    const month = monthInfo.month;
    const staffMeetingDates = getMonthStaffMeetingDates(
      year,
      month,
      scheduleMap,
      state.removedStaffMeetings
    );

    schoolDayCountEl.textContent = `School in Session: ${stats.schoolDays}`;
    teacherDayCountEl.textContent = `Teacher Work Days: ${stats.teacherWorkDays}`;

    const halfNotes = [];
    if (stats.halfPdDays > 0) halfNotes.push(`${stats.halfPdDays} PM PD`);
    if (stats.halfConfDays > 0) halfNotes.push(`${stats.halfConfDays} Conferences`);
    const halfNoteStr = halfNotes.length > 0 ? ` (${halfNotes.join(', ')})` : '';
    const snowNoteStr = stats.snowDays > 0 ? ` | Snow Days: ${stats.snowDays}` : '';
    schoolDayCountEl.title = `Full Days: ${stats.fullDays} | Half Days: ${stats.halfDays}${halfNoteStr}${snowNoteStr}`;
    teacherDayCountEl.title = `School Days: ${stats.schoolDays} + Full PD Days: ${stats.pdDays} = ${stats.teacherWorkDays} Teacher Work Days`;

    monthTitle.textContent = `${monthInfo.name} ${year}`;
    prevMonthBtn.disabled = state.currentMonthIdx === 0;
    nextMonthBtn.disabled = state.currentMonthIdx === activeMonths.length - 1;

    renderEventsSidebar(scheduleMap, holidayLabels, activeMonths, year, month);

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
      const staffTopic = isStaffMeeting
        ? String(state.staffMeetingTopics[iso] || '').trim()
        : '';
      const eventsHTML = renderCellEventsHTML(iso, 'general');

      let badgesHTML = '';
      if (isFirst) badgesHTML += '<span class="cal-badge cal-badge-first">First Day</span>';
      if (isLast) badgesHTML += '<span class="cal-badge cal-badge-last">Last Day</span>';
      if (isStaffMeeting) {
        if (staffTopic) {
          const safeTopic = escapeHTML(staffTopic);
          badgesHTML += `<span class="cal-badge cal-badge-staff-meeting has-topic" title="${STAFF_MEETING_PREFIX}${safeTopic}">${STAFF_MEETING_PREFIX}${safeTopic}</span>`;
        } else {
          badgesHTML += '<span class="cal-badge cal-badge-staff-meeting">Staff Meeting</span>';
        }
      }

      // Split interactive cell for Half Days
      if (entry && entry.type === 'half') {
        const pmType =
          entry.pmType === 'pd' ? 'pd' : entry.pmType === 'conf' ? 'conf' : 'noschool';
        const pmLabel =
          pmType === 'pd' ? 'PD' : pmType === 'conf' ? 'Conferences' : 'No School';
        const pmPdEventsHTML = pmType === 'pd' ? renderCellEventsHTML(iso, 'pm-pd') : '';

        const splitCell = document.createElement('div');
        splitCell.className = `cal-day-cell is-split type-half${pmType !== 'noschool' ? ` type-half-${pmType}` : ''}`;

        // Left side: main body opens general Events modal; bottom 'Day #' badge opens Day Type modal
        const leftSide = document.createElement('div');
        leftSide.className = 'cal-half-side cal-half-left';
        leftSide.title = 'Click square to add/view events';
        leftSide.innerHTML = `
          <div class="cal-cell-top">
            <span class="cal-date-num">${d.getDate()}</span>
          </div>
          ${eventsHTML}
          <button type="button" class="cal-day-label cal-day-type-trigger" title="Click to change day type">${entry.label}</button>
        `;
        leftSide.addEventListener('click', () => openEventsModal(iso, { scope: 'general' }));
        leftSide.querySelector('.cal-day-type-trigger').addEventListener('click', (e) => {
          e.stopPropagation();
          openDayTypeModal(iso, { focusPm: false });
        });

        // Right side: when PM is PD, clicking main body opens PM PD Events modal; bottom badge opens PM settings
        const rightSide = document.createElement('div');
        rightSide.className = `cal-half-side cal-half-right pm-${pmType}`;
        rightSide.title =
          pmType === 'pd'
            ? 'Click right side to add/view afternoon PD events'
            : 'Click right side to set Half Day PM';
        rightSide.innerHTML = `
          <div class="cal-cell-top">
            <div class="cal-badges">${badgesHTML}</div>
          </div>
          ${pmPdEventsHTML}
          <button type="button" class="cal-day-label cal-half-pm-label cal-day-type-trigger" title="Click to change Half Day PM setting">${pmLabel}</button>
        `;
        rightSide.addEventListener('click', () => {
          if (pmType === 'pd') {
            openEventsModal(iso, { scope: 'pm-pd' });
          } else {
            openDayTypeModal(iso, { focusPm: true });
          }
        });
        rightSide.querySelector('.cal-day-type-trigger').addEventListener('click', (e) => {
          e.stopPropagation();
          openDayTypeModal(iso, { focusPm: true });
        });

        splitCell.append(leftSide, rightSide);
        grid.appendChild(splitCell);
        renderedCells++;
        continue;
      }

      // Standard weekday cell: main body opens Events modal; bottom badge opens Day Type modal
      const cell = document.createElement('div');
      cell.className = 'cal-day-cell';
      cell.title = 'Click square to add/view events';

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
            ? `<button type="button" class="cal-day-label cal-day-type-trigger" title="Click to change day type">${entry.label}</button>`
            : `<button type="button" class="cal-unscheduled cal-day-type-trigger" title="Click to schedule day">Not scheduled</button>`
        }
      `;

      cell.addEventListener('click', () => openEventsModal(iso, { scope: 'general' }));
      cell.querySelector('.cal-day-type-trigger').addEventListener('click', (e) => {
        e.stopPropagation();
        openDayTypeModal(iso, { focusPm: false });
      });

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
    requestAnimationFrame(() => {
      fitAllCellEvents();
      if (scrollSidebar) {
        scrollSidebarToMonth(year, month, { smooth: smoothScroll });
      }
    });
  }

  function commitChange({ refreshTypeModal = false, refreshEventsModal = false } = {}) {
    saveLocalState();
    renderCalendar({ scrollSidebar: false });
    if (refreshTypeModal && activeTypeModalIso && dayTypeModal.open) {
      renderDayTypeModalContent(activeTypeModalIso, activeTypeModalFocusPm);
    }
    if (refreshEventsModal && activeEventsModalIso && eventsModal.open) {
      renderEventsModalContent(activeEventsModalIso, activeEventsModalScope);
    }
    const { scheduleMap, exportList } = computeSchedule(state);
    const staffPdList = buildStaffPdExportList(state, scheduleMap);
    syncToGoogleSheet(exportList, staffPdList);
  }

  function restoreDefaultsForRange(startISO, endISO) {
    const defaults = getDefaultOverrides(state.startYear);
    Object.entries(defaults).forEach(([k, v]) => {
      if (k >= startISO && k < endISO && !(k in state.overrides)) {
        state.overrides[k] = v;
      }
    });
  }

  // Push or pull Last Day by 1 school day when Snow Day is added or removed
  function shiftLastDayForSnow(delta) {
    if (!state.firstDay || delta === 0) return;
    const juneLast = getJuneLastWeekdayISO(state.startYear);
    let cursor = parseISO(state.lastDay || juneLast);

    if (delta > 0) {
      cursor = addDays(cursor, 1);
      while (
        !isWeekday(cursor) ||
        state.overrides[toISO(cursor)] === 'noschool' ||
        state.overrides[toISO(cursor)] === 'pd' ||
        state.overrides[toISO(cursor)] === 'snow'
      ) {
        cursor = addDays(cursor, 1);
      }
      state.lastDay = toISO(cursor);
    } else {
      cursor = addDays(cursor, -1);
      while (
        toISO(cursor) > state.firstDay &&
        (!isWeekday(cursor) ||
          state.overrides[toISO(cursor)] === 'noschool' ||
          state.overrides[toISO(cursor)] === 'pd' ||
          state.overrides[toISO(cursor)] === 'snow')
      ) {
        cursor = addDays(cursor, -1);
      }
      const nextLast = toISO(cursor);
      state.lastDay = nextLast === juneLast ? null : nextLast;
    }
  }

  // =========================================================
  // STAFF MEETING & PD SCHEDULING SCREEN INTEGRATION
  // =========================================================
  function closeStaffPdView() {
    staffPdViewEl.classList.add('hidden');
    staffPdViewEl.innerHTML = '';
    calendarViewEl.classList.remove('hidden');
    requestAnimationFrame(() => fitAllCellEvents());
  }

  function applyStaffPdSubmission({
    recordsByDate = {},
    removedStaffMeetings = [],
    removedPds = []
  } = {}) {
    const effectiveEndISO = state.lastDay || getJuneEndISO(state.startYear);
    const isInsideSession = (iso) =>
      Boolean(state.firstDay && iso >= state.firstDay && iso <= effectiveEndISO);

    // 1. Process removed Full Day PDs and Half Day PDs
    removedPds.forEach(({ date: iso, previousKind }) => {
      if (previousKind === 'pd-full') {
        delete state.overrides[iso];
        removeAutoPdSummaryEvent(state.events, iso);
      } else if (previousKind === 'pd-half') {
        if (isInsideSession(iso) && isNoSchoolPmDefaultHalfDay(iso)) {
          state.overrides[iso] = 'half';
        } else {
          delete state.overrides[iso];
        }
        removeAutoPdSummaryEvent(state.pdEvents, iso);
      }
      delete state.staffPdSchedule[iso];
    });

    // 2. Process removed Tuesday Staff Meetings
    const nextRemovedStaffMeetings = {};
    removedStaffMeetings.forEach((iso) => {
      nextRemovedStaffMeetings[iso] = true;
      delete state.staffMeetingTopics[iso];
      delete state.staffPdSchedule[iso];
    });
    state.removedStaffMeetings = nextRemovedStaffMeetings;

    // 3. Process all active Staff Meetings, Full Day PDs, and Half Day PDs
    const nextStaffPdSchedule = {};

    Object.entries(recordsByDate).forEach(([iso, rawRecord]) => {
      const normalized = normalizeStaffPdRecord(rawRecord, {
        date: iso,
        kind: rawRecord.kind
      });
      nextStaffPdSchedule[iso] = normalized;
      delete state.removedStaffMeetings[iso];

      if (normalized.kind === 'pd-full') {
        const wasSnow = isInsideSession(iso) && state.overrides[iso] === 'snow';
        state.overrides[iso] = 'pd';
        if (wasSnow) shiftLastDayForSnow(-1);

        delete state.staffMeetingTopics[iso];
        removeAutoPdSummaryEvent(state.pdEvents, iso);
        upsertAutoPdSummaryEvent(state.events, iso, formatPdSummaryTitle(normalized));
      } else if (normalized.kind === 'pd-half') {
        const wasSnow = isInsideSession(iso) && state.overrides[iso] === 'snow';
        state.overrides[iso] = 'half-pd';
        if (wasSnow) shiftLastDayForSnow(-1);

        delete state.staffMeetingTopics[iso];
        removeAutoPdSummaryEvent(state.events, iso);
        upsertAutoPdSummaryEvent(state.pdEvents, iso, formatPdSummaryTitle(normalized));
      } else {
        // Active Tuesday Staff Meeting
        const topicSummary = formatStaffMeetingSummary(normalized);
        if (topicSummary) {
          state.staffMeetingTopics[iso] = topicSummary;
        } else {
          delete state.staffMeetingTopics[iso];
        }
      }
    });

    state.staffPdSchedule = nextStaffPdSchedule;

    closeStaffPdView();
    commitChange();
  }

  function openStaffPdView() {
    const { scheduleMap } = computeSchedule(state);
    calendarViewEl.classList.add('hidden');
    staffPdViewEl.classList.remove('hidden');

    renderStaffPdScheduler(staffPdViewEl, {
      state,
      scheduleMap,
      onCancel: () => closeStaffPdView(),
      onSubmit: async (draftResult) => {
        applyStaffPdSubmission(draftResult);
      }
    });
  }

  staffPdLauncherBtn.addEventListener('click', openStaffPdView);

  // =========================================================
  // POPUP 1: Day Type Modal (Full Day / Half Day / PD Day / No School / Snow Day)
  // =========================================================
  function applyDayTypeSelection(iso, targetType) {
    const wasFirstDayUnset = !state.firstDay;
    const effectiveEndISO = state.lastDay || getJuneEndISO(state.startYear);
    const isOutsideSession =
      wasFirstDayUnset || iso < state.firstDay || iso > effectiveEndISO;
    const prevOverride = state.overrides[iso] || 'full';
    const wasSnow = !isOutsideSession && prevOverride === 'snow';

    // Clean up auto-synced PD summary events if transitioning away from Full PD or Half-Day PM PD
    if (prevOverride === 'pd' && targetType !== 'pd') {
      removeAutoPdSummaryEvent(state.events, iso);
      if (state.staffPdSchedule[iso]?.kind === 'pd-full') {
        delete state.staffPdSchedule[iso];
      }
    }
    if (prevOverride === 'half-pd' && targetType !== 'half') {
      removeAutoPdSummaryEvent(state.pdEvents, iso);
      if (state.staffPdSchedule[iso]?.kind === 'pd-half') {
        delete state.staffPdSchedule[iso];
      }
    }

    // PD days can precede First Day or follow Last Day without setting or shifting either boundary
    if (targetType === 'pd') {
      state.overrides[iso] = 'pd';
      activeTypeModalFocusPm = false;
      if (wasSnow) {
        shiftLastDayForSnow(-1);
      }
      commitChange({ refreshTypeModal: true });
      return;
    }

    // Clearing a pre-First-Day or post-Last-Day PD Day back to No School leaves boundaries intact
    if (targetType === 'noschool' && isOutsideSession) {
      if (wasFirstDayUnset) {
        if (state.overrides[iso] === 'pd' || state.overrides[iso] === 'half-pd') {
          delete state.overrides[iso];
        } else {
          state.overrides[iso] = 'noschool';
        }
      } else {
        delete state.overrides[iso];
      }
      activeTypeModalFocusPm = false;
      commitChange({ refreshTypeModal: true });
      return;
    }

    if (wasFirstDayUnset) {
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
      activeTypeModalFocusPm = false;
    } else if (targetType === 'half') {
      const existing = state.overrides[iso];
      if (existing !== 'half' && existing !== 'half-pd' && existing !== 'half-conf') {
        state.overrides[iso] = getDefaultHalfDayOverride(iso);
      }
      activeTypeModalFocusPm = true;
    } else if (targetType === 'noschool') {
      state.overrides[iso] = 'noschool';
      activeTypeModalFocusPm = false;
    } else if (targetType === 'snow') {
      state.overrides[iso] = 'snow';
      activeTypeModalFocusPm = false;
    }

    const isNowSnow = targetType === 'snow';
    if (!wasSnow && isNowSnow) {
      shiftLastDayForSnow(1);
    } else if (wasSnow && !isNowSnow) {
      shiftLastDayForSnow(-1);
    }

    if (state.lastDay && iso > state.lastDay && targetType !== 'noschool' && targetType !== 'snow') {
      state.lastDay = iso;
    }

    commitChange({ refreshTypeModal: true });
  }

  function renderDayTypeModalContent(iso, focusPm) {
    typeModalTitle.textContent = formatDisplayDate(iso);
    typeModalOptions.innerHTML = '';
    typeModalPm.innerHTML = '';
    typeModalBoundaries.innerHTML = '';

    const { scheduleMap } = computeSchedule(state);
    const holidayLabels = getHolidayLabels(state.startYear);
    const current = scheduleMap[iso];
    const currentType = current ? current.type : null;

    if (!state.firstDay) {
      typeModalSub.textContent = current
        ? `Currently: ${current.label}. Select Full/Half Day to begin the school year, or PD Day to schedule pre-year PD.`
        : 'Select a day type to begin the school year on this date (PD Days do not set the First Day):';
    } else if (current) {
      const pmLabel =
        current.pmType === 'pd'
          ? 'PD'
          : current.pmType === 'conf'
            ? 'Conferences'
            : 'No School';
      const pmSuffix = current.type === 'half' ? ` — PM: ${pmLabel}` : '';
      const holidaySuffix =
        current.type === 'noschool' && holidayLabels[iso]
          ? ` (${holidayLabels[iso]})`
          : '';
      const boundarySuffix =
        current.type === 'pd' && iso < state.firstDay
          ? ' (Before First Day)'
          : current.type === 'pd' && iso > (state.lastDay || getJuneEndISO(state.startYear))
            ? ' (After Last Day)'
            : '';
      typeModalSub.textContent = `Currently: ${current.label}${pmSuffix}${holidaySuffix}${boundarySuffix}`;
    } else if (iso < state.firstDay) {
      typeModalSub.textContent = 'Currently before the First Day of School.';
    } else {
      typeModalSub.textContent = 'Currently after the Last Day of School.';
    }

    const dayOptions = [
      { id: 'full', label: 'Full Day' },
      { id: 'half', label: 'Half Day' },
      { id: 'pd', label: 'PD Day' },
      { id: 'noschool', label: 'No School' },
      { id: 'snow', label: 'Snow Day', note: '+1 Last Day' }
    ];

    dayOptions.forEach(({ id, label, note }) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cal-type-option-btn${currentType === id ? ' is-selected' : ''}`;
      btn.innerHTML = note
        ? `<span>${label}</span><small class="cal-type-option-note">${note}</small>`
        : `<span>${label}</span>`;
      btn.addEventListener('click', () => applyDayTypeSelection(iso, id));
      typeModalOptions.appendChild(btn);
    });

    // Show Half Day PM settings whenever this day is a Half Day (or opened from right half)
    if (currentType === 'half' || focusPm) {
      typeModalPm.classList.remove('hidden');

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
          if (state.overrides[iso] === 'half-pd' && opt.override !== 'half-pd') {
            removeAutoPdSummaryEvent(state.pdEvents, iso);
            if (state.staffPdSchedule[iso]?.kind === 'pd-half') {
              delete state.staffPdSchedule[iso];
            }
          }
          state.overrides[iso] = opt.override;
          commitChange({ refreshTypeModal: true });
        });
        pmBtnRow.appendChild(pmBtn);
      });

      typeModalPm.append(pmHeading, pmBtnRow);
    } else {
      typeModalPm.classList.add('hidden');
    }

    // First Day / Last Day boundary controls
    if (state.firstDay) {
      if (state.firstDay !== iso) {
        const setFirstBtn = document.createElement('button');
        setFirstBtn.type = 'button';
        setFirstBtn.className = 'cal-boundary-btn';
        setFirstBtn.textContent = 'Set as First Day';
        setFirstBtn.addEventListener('click', () => {
          if (iso < state.firstDay) {
            restoreDefaultsForRange(iso, state.firstDay);
          }
          state.firstDay = iso;
          if (
            state.overrides[iso] === 'noschool' ||
            state.overrides[iso] === 'pd' ||
            state.overrides[iso] === 'snow'
          ) {
            delete state.overrides[iso];
          }
          // Preserve standalone PD days preceding the new First Day
          Object.keys(state.overrides).forEach((k) => {
            if (k < iso && state.overrides[k] !== 'pd' && state.overrides[k] !== 'half-pd') {
              delete state.overrides[k];
            }
          });
          if (state.lastDay && state.lastDay < iso) state.lastDay = null;
          commitChange({ refreshTypeModal: true });
        });
        typeModalBoundaries.appendChild(setFirstBtn);
      }

      if (iso >= state.firstDay) {
        const lastBtn = document.createElement('button');
        lastBtn.type = 'button';
        lastBtn.className = 'cal-boundary-btn';
        if (state.lastDay === iso) {
          lastBtn.textContent = 'Clear Last Day';
          lastBtn.addEventListener('click', () => {
            state.lastDay = null;
            commitChange({ refreshTypeModal: true });
          });
        } else {
          lastBtn.textContent = 'Set as Last Day';
          lastBtn.addEventListener('click', () => {
            state.lastDay = iso;
            commitChange({ refreshTypeModal: true });
          });
        }
        typeModalBoundaries.appendChild(lastBtn);
      }
    }
  }

  function openDayTypeModal(iso, { focusPm = false } = {}) {
    activeTypeModalIso = iso;
    activeTypeModalFocusPm = focusPm;
    renderDayTypeModalContent(iso, focusPm);
    if (!dayTypeModal.open) dayTypeModal.showModal();
  }

  // =========================================================
  // POPUP 2: Events & Staff Meeting Topic Modal (Main Square / Right-Side Half-Day PD Click)
  // =========================================================
  function renderEventsModalContent(iso, scope = activeEventsModalScope) {
    const isPmPd = scope === 'pm-pd';
    eventsModalTitle.textContent = formatDisplayDate(iso);

    const { scheduleMap } = computeSchedule(state);
    const parsedDate = parseISO(iso);
    const staffMeetingDates = getMonthStaffMeetingDates(
      parsedDate.getFullYear(),
      parsedDate.getMonth(),
      scheduleMap,
      state.removedStaffMeetings
    );
    const isStaffMeeting = !isPmPd && staffMeetingDates.has(iso);
    const current = scheduleMap[iso];

    if (isPmPd) {
      eventsModalSub.textContent = `${current ? current.label : 'Half Day'} • Afternoon PD Events`;
      eventsListHeading.textContent = 'Afternoon PD Events';
      eventTitleInput.placeholder = 'PD event info (e.g., Curriculum Workshop, Dept. Meeting)';
    } else {
      eventsModalSub.textContent = current
        ? `${current.label}${isStaffMeeting ? ' • Staff Meeting Day' : ''}`
        : 'Unscheduled Date';
      eventsListHeading.textContent = 'Events on This Day';
      eventTitleInput.placeholder = 'Event info (e.g., Assembly, Field Trip)';
    }

    // Special input slot when this date is a Staff Meeting day
    if (isStaffMeeting) {
      staffMeetingSlot.classList.remove('hidden');
      const structuredRec = state.staffPdSchedule[iso];
      const savedTopic =
        structuredRec && structuredRec.kind === 'staff-meeting' && Array.isArray(structuredRec.topics)
          ? String(structuredRec.topics[0]?.title || '')
          : state.staffMeetingTopics[iso] || '';
      staffMeetingTopicInput.value = savedTopic;
      clearTopicBtn.classList.toggle('hidden', !savedTopic);
    } else {
      staffMeetingSlot.classList.add('hidden');
      staffMeetingTopicInput.value = '';
    }

    // Render existing discrete events with delete buttons
    const eventStore = isPmPd ? state.pdEvents : state.events;
    const dayEvents = eventStore[iso] || [];
    eventsListContainer.innerHTML = '';

    if (dayEvents.length === 0) {
      eventsListContainer.innerHTML = isPmPd
        ? '<p class="cal-events-empty">No afternoon PD events scheduled for this day.</p>'
        : '<p class="cal-events-empty">No events scheduled for this day.</p>';
    } else {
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
          eventStore[iso] = (eventStore[iso] || []).filter((item) => item.id !== ev.id);
          if (eventStore[iso].length === 0) {
            delete eventStore[iso];
          }
          commitChange({ refreshEventsModal: true });
        });

        row.append(info, delBtn);
        eventsListContainer.appendChild(row);
      });
    }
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

  function openEventsModal(iso, { scope = 'general' } = {}) {
    activeEventsModalIso = iso;
    activeEventsModalScope = scope;
    resetEventForm();
    renderEventsModalContent(iso, scope);
    if (!eventsModal.open) eventsModal.showModal();
  }

  // --- Staff Meeting Topic Listeners (synced with structured staffPdSchedule) ---
  function updatePopupStaffMeetingTopic(iso, newFirstTopic) {
    const existing = state.staffPdSchedule[iso];
    const normalized = normalizeStaffPdRecord(
      existing && existing.kind === 'staff-meeting' ? existing : null,
      {
        date: iso,
        kind: 'staff-meeting',
        legacyTopic: newFirstTopic
      }
    );
    normalized.topics[0].title = newFirstTopic;
    state.staffPdSchedule[iso] = normalized;

    const summary = formatStaffMeetingSummary(normalized);
    if (summary) {
      state.staffMeetingTopics[iso] = summary;
    } else {
      delete state.staffMeetingTopics[iso];
    }
  }

  saveTopicBtn.addEventListener('click', () => {
    if (!activeEventsModalIso) return;
    const topic = staffMeetingTopicInput.value.trim();
    updatePopupStaffMeetingTopic(activeEventsModalIso, topic);
    commitChange({ refreshEventsModal: true });
  });

  staffMeetingTopicInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      saveTopicBtn.click();
    }
  });

  clearTopicBtn.addEventListener('click', () => {
    if (!activeEventsModalIso) return;
    staffMeetingTopicInput.value = '';
    updatePopupStaffMeetingTopic(activeEventsModalIso, '');
    commitChange({ refreshEventsModal: true });
  });

  // --- Discrete Event Form Listeners ---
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
    if (!activeEventsModalIso) return;

    const title = eventTitleInput.value.trim();
    if (!title) {
      eventFormError.textContent = 'Please enter event info.';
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

    const eventStore = activeEventsModalScope === 'pm-pd' ? state.pdEvents : state.events;
    if (!eventStore[activeEventsModalIso]) {
      eventStore[activeEventsModalIso] = [];
    }

    eventStore[activeEventsModalIso].push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      title,
      isAllDay,
      startTime,
      endTime
    });

    resetEventForm();
    commitChange({ refreshEventsModal: true });
  });

  // --- General Navigation & Modal Close Listeners ---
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
      renderCalendar({ scrollSidebar: true, smoothScroll: true });
    }
  });

  nextMonthBtn.addEventListener('click', () => {
    const activeMonths = getActiveSchoolMonths();
    if (state.currentMonthIdx < activeMonths.length - 1) {
      state.currentMonthIdx++;
      saveLocalState();
      renderCalendar({ scrollSidebar: true, smoothScroll: true });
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
    state.pdEvents = {};
    state.staffMeetingTopics = {};
    state.staffPdSchedule = {};
    state.removedStaffMeetings = {};
    saveLocalState();
    renderCalendar({ scrollSidebar: true, smoothScroll: false });
  });

  syncBtn.addEventListener('click', () => {
    const { scheduleMap, exportList } = computeSchedule(state);
    const staffPdList = buildStaffPdExportList(state, scheduleMap);
    syncToGoogleSheet(exportList, staffPdList);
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
      state.pdEvents = {};
      state.staffMeetingTopics = {};
      state.staffPdSchedule = {};
      state.removedStaffMeetings = {};
      localStorage.removeItem(STORAGE_KEY);
      renderCalendar({ scrollSidebar: true, smoothScroll: false });
      await syncToGoogleSheet([], []);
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

  closeTypeModalBtn.addEventListener('click', () => dayTypeModal.close());
  xTypeModalBtn.addEventListener('click', () => dayTypeModal.close());
  dayTypeModal.addEventListener('click', (e) => {
    if (e.target === dayTypeModal) dayTypeModal.close();
  });

  closeEventsModalBtn.addEventListener('click', () => eventsModal.close());
  xEventsModalBtn.addEventListener('click', () => eventsModal.close());
  eventsModal.addEventListener('click', (e) => {
    if (e.target === eventsModal) eventsModal.close();
  });

  // Refit event text dynamically when window/grid resizes
  const resizeObserver = new ResizeObserver(() => {
    fitAllCellEvents();
  });
  resizeObserver.observe(grid);

  // Initialize UI on current school year/month and hydrate from Google Sheets
  initSchoolYearDropdown();
  renderCalendar({ scrollSidebar: true, smoothScroll: false });
  await loadFromGoogleSheet();
}