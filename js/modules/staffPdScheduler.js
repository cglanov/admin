export const STAFF_TYPES = [
  'preK',
  'K',
  '1st',
  '2nd',
  '3rd',
  '4th',
  '5th',
  'SPED',
  'MLL',
  'Related Services',
  'Specials',
  'AIs',
  'Paras'
];

export const DEFAULT_PD_LOCATION = 'Building-based';

// --- Local Date & Formatting Utilities ---
function parseISO(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return new Date(y, m - 1, d);
}

function isWeekday(date) {
  const day = date.getDay();
  return day !== 0 && day !== 6;
}

function formatCardDate(iso) {
  const d = parseISO(iso);
  return d.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric'
  });
}

function formatShortDate(iso) {
  const d = parseISO(iso);
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

function formatMonthGroupLabel(ym) {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric'
  });
}

function escapeHTML(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function makeTopicId(existingTopics = []) {
  let maxNum = 0;
  existingTopics.forEach((t) => {
    const m = /^t(\d+)$/.exec(String(t?.id || ''));
    if (m) maxNum = Math.max(maxNum, Number(m[1]));
  });
  return `t${maxNum + 1}`;
}

export function isPdKind(kind) {
  return kind === 'pd-full' || kind === 'pd-half';
}

export function getKindBadgeLabel(kind) {
  if (kind === 'pd-full') return 'Full Day PD';
  if (kind === 'pd-half') return 'Half Day PD';
  return 'Staff Meeting';
}

export function createDefaultAssignments(firstTopicId = 't1') {
  const assignments = {};
  STAFF_TYPES.forEach((staffType) => {
    if (staffType === 'Paras') {
      assignments[staffType] = {
        mode: 'na',
        topicId: null,
        customText: ''
      };
    } else {
      assignments[staffType] = {
        mode: 'topic',
        topicId: firstTopicId,
        customText: ''
      };
    }
  });
  return assignments;
}

export function normalizeStaffPdRecord(raw, { date, kind, legacyTopic = '' } = {}) {
  const resolvedDate = date || raw?.date || '';
  const resolvedKind = kind || raw?.kind || 'staff-meeting';

  let topics = [];
  if (raw && Array.isArray(raw.topics) && raw.topics.length > 0) {
    topics = raw.topics.map((t, idx) => ({
      id: String(t?.id || `t${idx + 1}`),
      title: String(t?.title ?? '')
    }));
  } else {
    topics = [{ id: 't1', title: String(legacyTopic || '') }];
  }

  const validTopicIds = new Set(topics.map((t) => t.id));
  const firstTopicId = topics[0].id;
  const rawAssignments = raw && typeof raw.assignments === 'object' && raw.assignments ? raw.assignments : {};
  const assignments = {};

  STAFF_TYPES.forEach((staffType) => {
    const saved = rawAssignments[staffType];
    if (!saved || typeof saved !== 'object') {
      assignments[staffType] =
        staffType === 'Paras'
          ? { mode: 'na', topicId: null, customText: '' }
          : { mode: 'topic', topicId: firstTopicId, customText: '' };
      return;
    }

    const mode = saved.mode;
    if (mode === 'na') {
      assignments[staffType] = { mode: 'na', topicId: null, customText: '' };
    } else if (mode === 'team-time') {
      assignments[staffType] = { mode: 'team-time', topicId: null, customText: '' };
    } else if (mode === 'other') {
      assignments[staffType] = {
        mode: 'other',
        topicId: null,
        customText: String(saved.customText ?? '')
      };
    } else {
      const targetTopicId = validTopicIds.has(saved.topicId) ? saved.topicId : firstTopicId;
      assignments[staffType] = {
        mode: 'topic',
        topicId: targetTopicId,
        customText: ''
      };
    }
  });

  const location = isPdKind(resolvedKind)
    ? String(raw?.location ?? '').trim() || DEFAULT_PD_LOCATION
    : '';

  return {
    date: resolvedDate,
    kind: resolvedKind,
    location,
    topics,
    assignments
  };
}

export function getStaffAssignmentDisplay(record, staffType) {
  const assignment = record.assignments?.[staffType];
  if (!assignment || assignment.mode === 'na') {
    return { text: 'NA', isPlaceholder: false, variant: 'na' };
  }
  if (assignment.mode === 'team-time') {
    return { text: 'Team Time', isPlaceholder: false, variant: 'team-time' };
  }
  if (assignment.mode === 'other') {
    return { text: 'Other', isPlaceholder: false, variant: 'other' };
  }

  const idx = record.topics.findIndex((t) => t.id === assignment.topicId);
  const resolvedIdx = idx >= 0 ? idx : 0;
  const topic = record.topics[resolvedIdx];
  const trimmed = String(topic?.title || '').trim();
  if (trimmed) {
    return { text: trimmed, isPlaceholder: false, variant: 'topic' };
  }
  return {
    text: `Topic ${resolvedIdx + 1} (untitled)`,
    isPlaceholder: true,
    variant: 'topic'
  };
}

function countCustomAssignments(record) {
  const firstTopicId = record.topics[0]?.id || 't1';
  let count = 0;
  STAFF_TYPES.forEach((staffType) => {
    const a = record.assignments[staffType];
    if (!a) return;
    if (staffType === 'Paras') {
      if (a.mode !== 'na') count++;
    } else if (a.mode !== 'topic' || a.topicId !== firstTopicId) {
      count++;
    }
  });
  return count;
}

function getRemovedDateSet(removedStaffMeetings) {
  if (!removedStaffMeetings) return new Set();
  if (removedStaffMeetings instanceof Set) return new Set(removedStaffMeetings);
  if (Array.isArray(removedStaffMeetings)) return new Set(removedStaffMeetings);
  if (typeof removedStaffMeetings === 'object') {
    return new Set(
      Object.entries(removedStaffMeetings)
        .filter(([, val]) => Boolean(val))
        .map(([iso]) => iso)
    );
  }
  return new Set();
}

function buildInitialDraft(state, scheduleMap) {
  const schoolYearStartISO = `${state.startYear}-08-01`;
  const schoolYearEndISO = `${state.startYear + 1}-07-31`;
  const savedRecords = state.staffPdSchedule || {};
  const legacyTopics = state.staffMeetingTopics || {};
  const removedTuesdays = getRemovedDateSet(state.removedStaffMeetings);

  const itemsByDate = new Map();
  const initialPdKinds = new Map(); // iso -> 'pd-full' | 'pd-half'
  const eligibleTuesdaySet = new Set();

  Object.entries(scheduleMap || {})
    .filter(([iso]) => iso >= schoolYearStartISO && iso <= schoolYearEndISO)
    .sort(([a], [b]) => a.localeCompare(b))
    .forEach(([iso, entry]) => {
      if (!entry) return;

      if (entry.type === 'pd') {
        initialPdKinds.set(iso, 'pd-full');
        const saved = savedRecords[iso];
        itemsByDate.set(
          iso,
          normalizeStaffPdRecord(saved, { date: iso, kind: 'pd-full' })
        );
        return;
      }

      if (entry.type === 'half' && entry.pmType === 'pd') {
        initialPdKinds.set(iso, 'pd-half');
        const saved = savedRecords[iso];
        itemsByDate.set(
          iso,
          normalizeStaffPdRecord(saved, { date: iso, kind: 'pd-half' })
        );
        return;
      }

      // Any Tuesday that is not No School, Snow Day, Full PD, or Half-Day PM PD
      const isTuesday = parseISO(iso).getDay() === 2;
      const isEligibleSchoolDay =
        entry.type === 'full' || (entry.type === 'half' && entry.pmType !== 'pd');

      if (isTuesday && isEligibleSchoolDay) {
        eligibleTuesdaySet.add(iso);
        if (!removedTuesdays.has(iso)) {
          const saved = savedRecords[iso];
          itemsByDate.set(
            iso,
            normalizeStaffPdRecord(saved, {
              date: iso,
              kind: 'staff-meeting',
              legacyTopic: legacyTopics[iso] || ''
            })
          );
        }
      }
    });

  return {
    itemsByDate,
    initialPdKinds,
    eligibleTuesdaySet,
    removedStaffMeetings: removedTuesdays,
    removedPds: new Map(), // iso -> { date, previousKind, snapshot }
    removedStaffSnapshots: new Map() // iso -> snapshot for same-session restore
  };
}

export function renderStaffPdScheduler(
  container,
  { state, scheduleMap, onCancel, onSubmit } = {}
) {
  const schoolYearStartISO = `${state.startYear}-08-01`;
  const schoolYearEndISO = `${state.startYear + 1}-07-31`;
  const draft = buildInitialDraft(state, scheduleMap);

  let activeFilter = 'all'; // 'all' | 'staff-meeting' | 'pd-full' | 'pd-half'
  const expandedDropdowns = new Set(); // Set of iso strings with open staff-type dropdown
  let openPicker = null; // { iso, staffType } | null
  let isRestoreMenuOpen = false;
  let isSubmitting = false;

  container.innerHTML = `
    <div class="spd-screen">
      <div class="spd-topbar">
        <div class="spd-topbar-left">
          <div class="spd-title-wrap">
            <h2 class="spd-title">Staff Meeting &amp; PD Scheduling</h2>
            <span class="spd-year-pill">${state.startYear}&ndash;${state.startYear + 1}</span>
          </div>
          <div class="spd-filters" role="tablist" aria-label="Filter scheduled dates">
            <button type="button" class="spd-filter-btn is-active" data-filter="all">All</button>
            <button type="button" class="spd-filter-btn" data-filter="staff-meeting">Staff Meetings</button>
            <button type="button" class="spd-filter-btn" data-filter="pd-full">Full Day PDs</button>
            <button type="button" class="spd-filter-btn" data-filter="pd-half">Half Day PDs</button>
          </div>
        </div>
        <div class="spd-topbar-right">
          <div class="spd-restore-wrap">
            <button id="spd-btn-restore" class="btn-secondary spd-small-btn hidden" type="button">
              Removed (<span id="spd-removed-count">0</span>)
            </button>
            <div id="spd-restore-menu" class="spd-restore-menu hidden"></div>
          </div>
          <button id="spd-btn-add-pd" class="btn-secondary spd-add-pd-btn" type="button">
            + Add PD
          </button>
          <button id="spd-btn-cancel" class="btn-secondary" type="button">
            Cancel
          </button>
          <button id="spd-btn-submit" class="btn-primary spd-submit-btn" type="button">
            SUBMIT
          </button>
        </div>
      </div>

      ${
        !state.firstDay
          ? `<div class="spd-notice-banner">
              No First Day of School is set yet. Set a First Day on the calendar to automatically populate Tuesday Staff Meetings, or add standalone PD Days below.
            </div>`
          : ''
      }

      <div id="spd-list-scroll" class="spd-list-scroll">
        <div id="spd-list-container" class="spd-list-container"></div>
      </div>

      <!-- Add PD Modal -->
      <dialog id="spd-add-pd-modal" class="modal cal-modal spd-add-modal">
        <div class="modal-content cal-modal-content">
          <div class="edit-modal-header">
            <h3>Add Professional Development</h3>
            <button id="spd-add-close-x" class="icon-close-btn" type="button" aria-label="Close">&times;</button>
          </div>
          <form id="spd-add-pd-form" class="spd-add-form">
            <div class="form-group">
              <label for="spd-new-date">Date</label>
              <input
                type="date"
                id="spd-new-date"
                min="${schoolYearStartISO}"
                max="${schoolYearEndISO}"
                required
              />
            </div>

            <div class="form-group">
              <label for="spd-new-kind">PD Type</label>
              <select id="spd-new-kind">
                <option value="pd-full">Full Day PD</option>
                <option value="pd-half">Half Day PD (PM: PD)</option>
              </select>
            </div>

            <div class="form-group">
              <label for="spd-new-location">Location</label>
              <input
                type="text"
                id="spd-new-location"
                value="${DEFAULT_PD_LOCATION}"
                placeholder="${DEFAULT_PD_LOCATION}"
              />
            </div>

            <div class="form-group">
              <label for="spd-new-topic">Topic 1 (Optional)</label>
              <input
                type="text"
                id="spd-new-topic"
                placeholder="Enter primary PD topic..."
              />
            </div>

            <p id="spd-add-error" class="form-error"></p>

            <div class="cal-modal-footer">
              <button id="spd-add-cancel" class="btn-secondary" type="button">Cancel</button>
              <button type="submit" class="btn-primary">Add PD</button>
            </div>
          </form>
        </div>
      </dialog>
    </div>
  `;

  const screenEl = container.querySelector('.spd-screen');
  const filterBtns = Array.from(screenEl.querySelectorAll('.spd-filter-btn'));
  const restoreBtn = screenEl.querySelector('#spd-btn-restore');
  const removedCountEl = screenEl.querySelector('#spd-removed-count');
  const restoreMenuEl = screenEl.querySelector('#spd-restore-menu');
  const addPdBtn = screenEl.querySelector('#spd-btn-add-pd');
  const cancelBtn = screenEl.querySelector('#spd-btn-cancel');
  const submitBtn = screenEl.querySelector('#spd-btn-submit');
  const listScrollEl = screenEl.querySelector('#spd-list-scroll');
  const listContainerEl = screenEl.querySelector('#spd-list-container');

  const addPdModal = screenEl.querySelector('#spd-add-pd-modal');
  const addPdCloseX = screenEl.querySelector('#spd-add-close-x');
  const addPdCancelBtn = screenEl.querySelector('#spd-add-cancel');
  const addPdForm = screenEl.querySelector('#spd-add-pd-form');
  const newDateInput = screenEl.querySelector('#spd-new-date');
  const newKindSelect = screenEl.querySelector('#spd-new-kind');
  const newLocationInput = screenEl.querySelector('#spd-new-location');
  const newTopicInput = screenEl.querySelector('#spd-new-topic');
  const addErrorEl = screenEl.querySelector('#spd-add-error');

  function getSortedRecords() {
    return Array.from(draft.itemsByDate.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    );
  }

  function updateFilterCounts() {
    const all = Array.from(draft.itemsByDate.values());
    const counts = {
      all: all.length,
      'staff-meeting': all.filter((r) => r.kind === 'staff-meeting').length,
      'pd-full': all.filter((r) => r.kind === 'pd-full').length,
      'pd-half': all.filter((r) => r.kind === 'pd-half').length
    };
    const labels = {
      all: 'All',
      'staff-meeting': 'Staff Meetings',
      'pd-full': 'Full Day PDs',
      'pd-half': 'Half Day PDs'
    };
    filterBtns.forEach((btn) => {
      const f = btn.dataset.filter;
      btn.textContent = `${labels[f]} (${counts[f]})`;
      btn.classList.toggle('is-active', f === activeFilter);
    });
  }

  function getRestorableEntries() {
    const entries = [];
    draft.removedPds.forEach((info, iso) => {
      if (!draft.itemsByDate.has(iso)) {
        entries.push({
          iso,
          kind: info.previousKind,
          source: 'pd'
        });
      }
    });
    draft.removedStaffMeetings.forEach((iso) => {
      if (draft.eligibleTuesdaySet.has(iso) && !draft.itemsByDate.has(iso)) {
        entries.push({
          iso,
          kind: 'staff-meeting',
          source: 'staff-meeting'
        });
      }
    });
    return entries.sort((a, b) => a.iso.localeCompare(b.iso));
  }

  function renderRestoreControl() {
    const restorable = getRestorableEntries();
    removedCountEl.textContent = String(restorable.length);
    restoreBtn.classList.toggle('hidden', restorable.length === 0);

    if (restorable.length === 0) {
      isRestoreMenuOpen = false;
      restoreMenuEl.classList.add('hidden');
      restoreMenuEl.innerHTML = '';
      return;
    }

    restoreMenuEl.classList.toggle('hidden', !isRestoreMenuOpen);
    if (!isRestoreMenuOpen) return;

    restoreMenuEl.innerHTML = `
      <div class="spd-restore-menu-header">Restore Removed Date</div>
      <div class="spd-restore-menu-list"></div>
    `;
    const menuList = restoreMenuEl.querySelector('.spd-restore-menu-list');

    restorable.forEach((entry) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'spd-restore-item-btn';
      btn.innerHTML = `
        <span>${escapeHTML(formatShortDate(entry.iso))}</span>
        <span class="spd-mini-tag is-${entry.kind}">${escapeHTML(getKindBadgeLabel(entry.kind))}</span>
      `;
      btn.addEventListener('click', () => {
        if (entry.source === 'pd') {
          const saved = draft.removedPds.get(entry.iso);
          draft.removedPds.delete(entry.iso);
          const restoredRecord = saved?.snapshot
            ? normalizeStaffPdRecord(saved.snapshot, {
                date: entry.iso,
                kind: entry.kind
              })
            : normalizeStaffPdRecord(state.staffPdSchedule?.[entry.iso], {
                date: entry.iso,
                kind: entry.kind
              });
          draft.itemsByDate.set(entry.iso, restoredRecord);
        } else {
          draft.removedStaffMeetings.delete(entry.iso);
          const snap = draft.removedStaffSnapshots.get(entry.iso);
          const restoredRecord = normalizeStaffPdRecord(
            snap || state.staffPdSchedule?.[entry.iso],
            {
              date: entry.iso,
              kind: 'staff-meeting',
              legacyTopic: state.staffMeetingTopics?.[entry.iso] || ''
            }
          );
          draft.itemsByDate.set(entry.iso, restoredRecord);
        }
        isRestoreMenuOpen = false;
        renderList();
      });
      menuList.appendChild(btn);
    });
  }

  function closeOpenPicker() {
    if (!openPicker) return;
    openPicker = null;
    screenEl.querySelectorAll('.spd-choice-menu').forEach((el) => el.remove());
  }

  function refreshStaffRowUI(cardEl, record, staffType) {
    const rowEl = cardEl.querySelector(
      `.spd-staff-row[data-staff-type="${CSS.escape(staffType)}"]`
    );
    if (!rowEl) return;

    const triggerBtn = rowEl.querySelector('.spd-assign-trigger');
    const otherInput = rowEl.querySelector('.spd-other-input');
    const display = getStaffAssignmentDisplay(record, staffType);
    const assignment = record.assignments[staffType];

    triggerBtn.textContent = display.text;
    triggerBtn.className = `spd-assign-trigger is-variant-${display.variant}${
      display.isPlaceholder ? ' is-placeholder' : ''
    }`;

    if (assignment.mode === 'other') {
      otherInput.classList.remove('hidden');
      if (otherInput.value !== assignment.customText) {
        otherInput.value = assignment.customText;
      }
    } else {
      otherInput.classList.add('hidden');
    }
  }

  function refreshAllStaffRowsInCard(cardEl, record) {
    STAFF_TYPES.forEach((staffType) => refreshStaffRowUI(cardEl, record, staffType));

    const summaryEl = cardEl.querySelector('.spd-dropdown-summary');
    if (summaryEl) {
      const customCount = countCustomAssignments(record);
      summaryEl.textContent =
        customCount > 0 ? `${customCount} customized` : 'Default assignments';
      summaryEl.classList.toggle('is-customized', customCount > 0);
    }
  }

  function openAssignmentPicker(cardEl, rowEl, record, staffType) {
    const isSame =
      openPicker &&
      openPicker.iso === record.date &&
      openPicker.staffType === staffType;
    closeOpenPicker();
    if (isSame) return;

    openPicker = { iso: record.date, staffType };
    const current = record.assignments[staffType];

    const menu = document.createElement('div');
    menu.className = 'spd-choice-menu';
    menu.setAttribute('role', 'menu');

    const options = [];

    record.topics.forEach((topic, idx) => {
      const trimmed = String(topic.title || '').trim();
      const label = trimmed ? `Topic ${idx + 1}: ${trimmed}` : `Topic ${idx + 1} (untitled)`;
      options.push({
        label,
        isSelected: current.mode === 'topic' && current.topicId === topic.id,
        onSelect: () => {
          record.assignments[staffType] = {
            mode: 'topic',
            topicId: topic.id,
            customText: ''
          };
        }
      });
    });

    options.push({
      label: 'Team Time',
      isSelected: current.mode === 'team-time',
      onSelect: () => {
        record.assignments[staffType] = {
          mode: 'team-time',
          topicId: null,
          customText: ''
        };
      }
    });

    options.push({
      label: 'NA',
      isSelected: current.mode === 'na',
      onSelect: () => {
        record.assignments[staffType] = {
          mode: 'na',
          topicId: null,
          customText: ''
        };
      }
    });

    options.push({
      label: 'Other (custom text)',
      isSelected: current.mode === 'other',
      focusOther: true,
      onSelect: () => {
        record.assignments[staffType] = {
          mode: 'other',
          topicId: null,
          customText: current.mode === 'other' ? current.customText : ''
        };
      }
    });

    options.forEach((opt) => {
      const optBtn = document.createElement('button');
      optBtn.type = 'button';
      optBtn.className = `spd-choice-option${opt.isSelected ? ' is-selected' : ''}`;
      optBtn.textContent = opt.label;
      optBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        opt.onSelect();
        closeOpenPicker();
        refreshAllStaffRowsInCard(cardEl, record);
        if (opt.focusOther) {
          const otherInput = rowEl.querySelector('.spd-other-input');
          if (otherInput) otherInput.focus();
        }
      });
      menu.appendChild(optBtn);
    });

    const controlWrap = rowEl.querySelector('.spd-staff-control');
    controlWrap.appendChild(menu);
  }

  function renderCardTopics(cardEl, record) {
    const topicsWrap = cardEl.querySelector('.spd-topics-list');
    topicsWrap.innerHTML = '';

    record.topics.forEach((topic, idx) => {
      const row = document.createElement('div');
      row.className = 'spd-topic-row';

      const label = document.createElement('label');
      label.className = 'spd-field-label';
      label.textContent = `Topic ${idx + 1}`;

      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'spd-text-input';
      input.value = topic.title;
      input.placeholder =
        idx === 0
          ? record.kind === 'staff-meeting'
            ? 'Enter staff meeting topic...'
            : 'Enter PD topic...'
          : `Enter additional topic ${idx + 1}...`;

      input.addEventListener('input', () => {
        topic.title = input.value;
        refreshAllStaffRowsInCard(cardEl, record);
      });

      row.append(label, input);

      if (record.topics.length > 1) {
        const removeTopicBtn = document.createElement('button');
        removeTopicBtn.type = 'button';
        removeTopicBtn.className = 'spd-topic-remove-btn';
        removeTopicBtn.title = `Remove Topic ${idx + 1}`;
        removeTopicBtn.setAttribute('aria-label', `Remove Topic ${idx + 1}`);
        removeTopicBtn.innerHTML = '&times;';
        removeTopicBtn.addEventListener('click', () => {
          const removedId = topic.id;
          record.topics = record.topics.filter((t) => t.id !== removedId);
          const nextFirstId = record.topics[0].id;
          STAFF_TYPES.forEach((staffType) => {
            const a = record.assignments[staffType];
            if (a && a.mode === 'topic' && a.topicId === removedId) {
              record.assignments[staffType] =
                staffType === 'Paras'
                  ? { mode: 'na', topicId: null, customText: '' }
                  : { mode: 'topic', topicId: nextFirstId, customText: '' };
            }
          });
          closeOpenPicker();
          renderCardTopics(cardEl, record);
          refreshAllStaffRowsInCard(cardEl, record);
        });
        row.appendChild(removeTopicBtn);
      }

      topicsWrap.appendChild(row);
    });
  }

  function buildCardElement(record) {
    const cardEl = document.createElement('article');
    cardEl.className = `spd-card is-${record.kind}`;
    cardEl.dataset.iso = record.date;

    const isExpanded = expandedDropdowns.has(record.date);
    const customCount = countCustomAssignments(record);

    cardEl.innerHTML = `
      <div class="spd-card-header">
        <div class="spd-card-heading">
          <span class="spd-kind-badge is-${record.kind}">${escapeHTML(getKindBadgeLabel(record.kind))}</span>
          <h3 class="spd-card-date">${escapeHTML(formatCardDate(record.date))}</h3>
        </div>
        <button type="button" class="spd-remove-card-btn" title="Remove this ${escapeHTML(getKindBadgeLabel(record.kind))}">
          Remove
        </button>
      </div>

      <div class="spd-card-body">
        ${
          isPdKind(record.kind)
            ? `<div class="spd-location-row">
                <label class="spd-field-label" for="spd-loc-${record.date}">Location</label>
                <input
                  type="text"
                  id="spd-loc-${record.date}"
                  class="spd-text-input spd-location-input"
                  value="${escapeHTML(record.location)}"
                  placeholder="${DEFAULT_PD_LOCATION}"
                />
              </div>`
            : ''
        }

        <div class="spd-topics-section">
          <div class="spd-topics-list"></div>
          <div class="spd-topics-actions">
            <button type="button" class="btn-secondary spd-small-btn spd-add-topic-btn">
              + Add Topic
            </button>
          </div>
        </div>

        <div class="spd-staff-dropdown">
          <button
            type="button"
            class="spd-dropdown-toggle${isExpanded ? ' is-open' : ''}"
            aria-expanded="${isExpanded ? 'true' : 'false'}"
          >
            <span class="spd-dropdown-toggle-left">
              <span class="spd-dropdown-chevron" aria-hidden="true">${isExpanded ? '&#9662;' : '&#9656;'}</span>
              <span>Staff Type Assignments (${STAFF_TYPES.length})</span>
            </span>
            <span class="spd-dropdown-summary${customCount > 0 ? ' is-customized' : ''}">
              ${customCount > 0 ? `${customCount} customized` : 'Default assignments'}
            </span>
          </button>

          <div class="spd-staff-panel${isExpanded ? '' : ' hidden'}">
            <div class="spd-staff-hint">
              Click any staff group&rsquo;s assignment to switch topics, select Team Time, NA, or enter Other custom text.
            </div>
            <div class="spd-staff-grid"></div>
          </div>
        </div>
      </div>
    `;

    // Remove card handler
    const removeCardBtn = cardEl.querySelector('.spd-remove-card-btn');
    removeCardBtn.addEventListener('click', () => {
      closeOpenPicker();
      expandedDropdowns.delete(record.date);
      draft.itemsByDate.delete(record.date);

      if (draft.initialPdKinds.has(record.date)) {
        draft.removedPds.set(record.date, {
          date: record.date,
          previousKind: draft.initialPdKinds.get(record.date),
          snapshot: record
        });
      }

      if (draft.eligibleTuesdaySet.has(record.date)) {
        draft.removedStaffMeetings.add(record.date);
        if (record.kind === 'staff-meeting') {
          draft.removedStaffSnapshots.set(record.date, record);
        }
      }

      renderList();
    });

    // Location input (PD only)
    const locInput = cardEl.querySelector('.spd-location-input');
    if (locInput) {
      locInput.addEventListener('input', () => {
        record.location = locInput.value;
      });
      locInput.addEventListener('blur', () => {
        if (!locInput.value.trim()) {
          locInput.value = DEFAULT_PD_LOCATION;
          record.location = DEFAULT_PD_LOCATION;
        }
      });
    }

    // Topics list & "+ Add Topic" button
    renderCardTopics(cardEl, record);
    const addTopicBtn = cardEl.querySelector('.spd-add-topic-btn');
    addTopicBtn.addEventListener('click', () => {
      const nextId = makeTopicId(record.topics);
      record.topics.push({ id: nextId, title: '' });
      renderCardTopics(cardEl, record);
      const inputs = cardEl.querySelectorAll('.spd-topics-list .spd-text-input');
      if (inputs.length > 0) inputs[inputs.length - 1].focus();
    });

    // Staff-type dropdown toggle
    const dropdownToggle = cardEl.querySelector('.spd-dropdown-toggle');
    const staffPanel = cardEl.querySelector('.spd-staff-panel');
    const chevronEl = cardEl.querySelector('.spd-dropdown-chevron');
    dropdownToggle.addEventListener('click', () => {
      const nowOpen = staffPanel.classList.toggle('hidden') === false;
      dropdownToggle.classList.toggle('is-open', nowOpen);
      dropdownToggle.setAttribute('aria-expanded', nowOpen ? 'true' : 'false');
      chevronEl.innerHTML = nowOpen ? '&#9662;' : '&#9656;';
      if (nowOpen) {
        expandedDropdowns.add(record.date);
      } else {
        expandedDropdowns.delete(record.date);
        if (openPicker && openPicker.iso === record.date) {
          closeOpenPicker();
        }
      }
    });

    // Render all 13 staff-type rows
    const staffGrid = cardEl.querySelector('.spd-staff-grid');
    STAFF_TYPES.forEach((staffType) => {
      const rowEl = document.createElement('div');
      rowEl.className = 'spd-staff-row';
      rowEl.dataset.staffType = staffType;

      const nameEl = document.createElement('span');
      nameEl.className = 'spd-staff-name';
      nameEl.textContent = staffType;

      const controlWrap = document.createElement('div');
      controlWrap.className = 'spd-staff-control';

      const triggerBtn = document.createElement('button');
      triggerBtn.type = 'button';
      triggerBtn.className = 'spd-assign-trigger';
      triggerBtn.title = `Change assignment for ${staffType}`;
      triggerBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openAssignmentPicker(cardEl, rowEl, record, staffType);
      });

      const otherInput = document.createElement('input');
      otherInput.type = 'text';
      otherInput.className = 'spd-other-input hidden';
      otherInput.placeholder = 'Enter custom assignment...';
      otherInput.setAttribute('aria-label', `Custom assignment for ${staffType}`);
      otherInput.addEventListener('click', (e) => e.stopPropagation());
      otherInput.addEventListener('input', () => {
        record.assignments[staffType].customText = otherInput.value;
      });

      controlWrap.append(triggerBtn, otherInput);
      rowEl.append(nameEl, controlWrap);
      staffGrid.appendChild(rowEl);
    });

    refreshAllStaffRowsInCard(cardEl, record);
    return cardEl;
  }

  function renderList({ highlightIso = null } = {}) {
    const prevScrollTop = listScrollEl.scrollTop;
    closeOpenPicker();
    updateFilterCounts();
    renderRestoreControl();

    const allRecords = getSortedRecords();
    const visibleRecords =
      activeFilter === 'all'
        ? allRecords
        : allRecords.filter((r) => r.kind === activeFilter);

    listContainerEl.innerHTML = '';

    if (visibleRecords.length === 0) {
      listContainerEl.innerHTML = `
        <div class="spd-empty-state">
          <p>No ${
            activeFilter === 'all'
              ? 'Staff Meetings or PDs'
              : `${getKindBadgeLabel(activeFilter)}s`
          } to display.</p>
        </div>
      `;
      return;
    }

    let currentYM = null;
    visibleRecords.forEach((record) => {
      const ym = record.date.slice(0, 7);
      if (ym !== currentYM) {
        currentYM = ym;
        const monthHeading = document.createElement('div');
        monthHeading.className = 'spd-month-divider';
        monthHeading.textContent = formatMonthGroupLabel(ym);
        listContainerEl.appendChild(monthHeading);
      }

      const cardEl = buildCardElement(record);
      listContainerEl.appendChild(cardEl);
    });

    if (highlightIso) {
      const targetCard = listContainerEl.querySelector(
        `.spd-card[data-iso="${CSS.escape(highlightIso)}"]`
      );
      if (targetCard) {
        targetCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
        targetCard.classList.add('is-highlighted');
        setTimeout(() => targetCard.classList.remove('is-highlighted'), 1400);
        return;
      }
    }

    listScrollEl.scrollTop = prevScrollTop;
  }

  // --- Event Listeners ---
  filterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeFilter = btn.dataset.filter;
      renderList();
    });
  });

  restoreBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    closeOpenPicker();
    isRestoreMenuOpen = !isRestoreMenuOpen;
    renderRestoreControl();
  });

  function openAddPdModal() {
    closeOpenPicker();
    isRestoreMenuOpen = false;
    renderRestoreControl();
    addErrorEl.textContent = '';
    newDateInput.value = '';
    newKindSelect.value = 'pd-full';
    newLocationInput.value = DEFAULT_PD_LOCATION;
    newTopicInput.value = '';
    addPdModal.showModal();
    newDateInput.focus();
  }

  addPdBtn.addEventListener('click', openAddPdModal);
  addPdCloseX.addEventListener('click', () => addPdModal.close());
  addPdCancelBtn.addEventListener('click', () => addPdModal.close());
  addPdModal.addEventListener('click', (e) => {
    if (e.target === addPdModal) addPdModal.close();
  });

  addPdForm.addEventListener('submit', (e) => {
    e.preventDefault();
    addErrorEl.textContent = '';

    const iso = newDateInput.value.trim();
    const kind = newKindSelect.value === 'pd-half' ? 'pd-half' : 'pd-full';
    const location = newLocationInput.value.trim() || DEFAULT_PD_LOCATION;
    const topicTitle = newTopicInput.value.trim();

    if (!iso) {
      addErrorEl.textContent = 'Please select a date.';
      return;
    }

    if (iso < schoolYearStartISO || iso > schoolYearEndISO) {
      addErrorEl.textContent = `Date must fall within the ${state.startYear}–${state.startYear + 1} school year.`;
      return;
    }

    if (!isWeekday(parseISO(iso))) {
      addErrorEl.textContent = 'Please select a weekday (Monday–Friday).';
      return;
    }

    const existing = draft.itemsByDate.get(iso);
    if (existing && isPdKind(existing.kind)) {
      addErrorEl.textContent = `A ${getKindBadgeLabel(existing.kind)} is already scheduled on ${formatShortDate(iso)}.`;
      return;
    }

    // If converting an existing Tuesday Staff Meeting into a PD, preserve its topics unless a new topic was typed
    let record;
    if (existing && existing.kind === 'staff-meeting') {
      record = normalizeStaffPdRecord(
        {
          ...existing,
          location,
          topics: topicTitle
            ? [{ id: 't1', title: topicTitle }, ...existing.topics.slice(1)]
            : existing.topics
        },
        { date: iso, kind }
      );
    } else {
      record = normalizeStaffPdRecord(
        {
          location,
          topics: [{ id: 't1', title: topicTitle }]
        },
        { date: iso, kind }
      );
    }

    draft.itemsByDate.set(iso, record);
    draft.removedPds.delete(iso);
    draft.removedStaffMeetings.delete(iso);

    if (activeFilter !== 'all' && activeFilter !== kind) {
      activeFilter = 'all';
    }

    addPdModal.close();
    renderList({ highlightIso: iso });
  });

  function handleDocumentClick(e) {
    if (!screenEl.isConnected) {
      document.removeEventListener('click', handleDocumentClick);
      return;
    }
    if (openPicker && !e.target.closest('.spd-staff-control')) {
      closeOpenPicker();
    }
    if (isRestoreMenuOpen && !e.target.closest('.spd-restore-wrap')) {
      isRestoreMenuOpen = false;
      renderRestoreControl();
    }
  }

  function handleDocumentKeydown(e) {
    if (!screenEl.isConnected) {
      document.removeEventListener('keydown', handleDocumentKeydown);
      return;
    }
    if (e.key === 'Escape') {
      if (openPicker) {
        closeOpenPicker();
      } else if (isRestoreMenuOpen) {
        isRestoreMenuOpen = false;
        renderRestoreControl();
      }
    }
  }

  document.addEventListener('click', handleDocumentClick);
  document.addEventListener('keydown', handleDocumentKeydown);

  function cleanupListeners() {
    document.removeEventListener('click', handleDocumentClick);
    document.removeEventListener('keydown', handleDocumentKeydown);
  }

  cancelBtn.addEventListener('click', () => {
    cleanupListeners();
    if (typeof onCancel === 'function') onCancel();
  });

  submitBtn.addEventListener('click', async () => {
    if (isSubmitting) return;
    isSubmitting = true;
    submitBtn.disabled = true;
    cancelBtn.disabled = true;
    submitBtn.textContent = 'Submitting...';

    try {
      const recordsByDate = {};
      const addedPds = [];

      getSortedRecords().forEach((rec) => {
        const cleaned = normalizeStaffPdRecord(
          {
            ...rec,
            location: isPdKind(rec.kind)
              ? String(rec.location || '').trim() || DEFAULT_PD_LOCATION
              : '',
            topics: rec.topics.map((t) => ({
              id: t.id,
              title: String(t.title || '').trim()
            }))
          },
          { date: rec.date, kind: rec.kind }
        );
        recordsByDate[cleaned.date] = cleaned;

        if (isPdKind(cleaned.kind)) {
          const initialKind = draft.initialPdKinds.get(cleaned.date);
          if (initialKind !== cleaned.kind) {
            addedPds.push({ date: cleaned.date, kind: cleaned.kind });
          }
        }
      });

      const removedPds = [];
      draft.removedPds.forEach((info, iso) => {
        if (!recordsByDate[iso] || !isPdKind(recordsByDate[iso].kind)) {
          removedPds.push({ date: iso, previousKind: info.previousKind });
        }
      });

      const removedStaffMeetings = Array.from(draft.removedStaffMeetings)
        .filter((iso) => !recordsByDate[iso])
        .sort();

      cleanupListeners();

      if (typeof onSubmit === 'function') {
        await onSubmit({
          recordsByDate,
          removedStaffMeetings,
          removedPds,
          addedPds
        });
      }
    } finally {
      if (screenEl.isConnected) {
        isSubmitting = false;
        submitBtn.disabled = false;
        cancelBtn.disabled = false;
        submitBtn.textContent = 'SUBMIT';
      }
    }
  });

  renderList();
}