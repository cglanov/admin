import { SHEETS_CONFIG } from '../config/sheets.config.js';
import {
  getSheetRows,
  appendSheetRow,
  appendSheetColumn
} from '../services/sheetsService.js';

const DEFAULT_START_24H = '07:30';
const DEFAULT_END_24H = '15:30';
const CUSTOM_ROLE_VALUE = '__custom_role__';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Normalizes spreadsheet time strings or ISO date strings into 24h "HH:MM" for <input type="time">
function parseTimeTo24h(raw) {
  if (raw === null || raw === undefined || raw === '') return '';
  const str = String(raw).trim();
  if (!str) return '';

  // Handle ISO date strings returned by Google Sheets for time-formatted cells
  if (/^\d{4}-\d{2}-\d{2}T/.test(str)) {
    const d = new Date(str);
    if (!isNaN(d.getTime())) {
      let hours = d.getHours();
      let minutes = d.getMinutes();
      if (d.getSeconds() >= 30) {
        minutes += 1;
        if (minutes >= 60) {
          minutes = 0;
          hours = (hours + 1) % 24;
        }
      }
      return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
    }
  }

  // Handle "7:30 AM", "3:30 PM", "07:30", "15:30:00"
  const match = str.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?$/i);
  if (!match) return '';

  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const meridiem = match[3] ? match[3].toLowerCase() : '';

  if (meridiem === 'pm' && hours < 12) hours += 12;
  if (meridiem === 'am' && hours === 12) hours = 0;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return '';

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

// Formats 24h "HH:MM" into "7:30 AM" / "3:30 PM" for display and sheet storage
function format24hTo12h(time24) {
  const match = String(time24 || '').match(/^(\d{2}):(\d{2})$/);
  if (!match) return String(time24 || '').trim();
  const hours24 = parseInt(match[1], 10);
  const minutes = match[2];
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 || 12;
  return `${hours12}:${minutes} ${period}`;
}

function getMode(values) {
  const counts = new Map();
  let bestVal = '';
  let bestCount = 0;

  for (const val of values) {
    if (!val) continue;
    const next = (counts.get(val) || 0) + 1;
    counts.set(val, next);
    if (next > bestCount) {
      bestCount = next;
      bestVal = val;
    }
  }
  return bestVal;
}

function buildAutoEmail(firstName, lastName) {
  const cleanFirst = firstName.toLowerCase().replace(/[^a-z0-9]/g, '');
  const cleanLast = lastName.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!cleanFirst && !cleanLast) return '';
  return `${cleanFirst.charAt(0)}${cleanLast}@crec.org`;
}

// Handles 2D arrays, { data/rows/values: [...] }, or header-keyed object arrays
function normalizeStaffRows(rawResponse) {
  const rows = Array.isArray(rawResponse)
    ? rawResponse
    : (rawResponse?.data || rawResponse?.rows || rawResponse?.values || []);

  if (!Array.isArray(rows) || rows.length === 0) return [];

  // Object-array fallback
  if (!Array.isArray(rows[0]) && typeof rows[0] === 'object' && rows[0] !== null) {
    return rows
      .map((obj) => {
        const lowerMap = {};
        Object.keys(obj).forEach((k) => {
          lowerMap[k.trim().toLowerCase()] = obj[k];
        });
        const firstName = String(lowerMap['first name'] ?? lowerMap['firstname'] ?? '').trim();
        const lastName = String(lowerMap['last name'] ?? lowerMap['lastname'] ?? '').trim();
        if (!firstName && !lastName) return null;

        const startKey = Object.keys(lowerMap).find((k) => k.includes('start'));
        const endKey = Object.keys(lowerMap).find((k) => k.includes('end'));
        const emailKey = Object.keys(lowerMap).find((k) => k.includes('email'));
        const roleKey = Object.keys(lowerMap).find((k) => k.includes('role'));

        return {
          firstName,
          lastName,
          email: String(emailKey ? lowerMap[emailKey] : '').trim(),
          startTime: parseTimeTo24h(startKey ? lowerMap[startKey] : ''),
          endTime: parseTimeTo24h(endKey ? lowerMap[endKey] : ''),
          role: String(roleKey ? lowerMap[roleKey] : '').trim()
        };
      })
      .filter(Boolean);
  }

  // Standard 2D array (Cols A-F)
  let startIdx = 0;
  const firstRow = rows[0].map((c) => String(c ?? '').trim().toLowerCase());
  if (firstRow[0] === 'first name' || firstRow[1] === 'last name') {
    startIdx = 1;
  }

  const parsed = [];
  for (let i = startIdx; i < rows.length; i++) {
    const row = rows[i] || [];
    const firstName = String(row[0] ?? '').trim();
    const lastName = String(row[1] ?? '').trim();
    if (!firstName && !lastName) continue;

    parsed.push({
      firstName,
      lastName,
      email: String(row[2] ?? '').trim(),
      startTime: parseTimeTo24h(row[3]),
      endTime: parseTimeTo24h(row[4]),
      role: String(row[5] ?? '').trim()
    });
  }
  return parsed;
}

export async function render(container) {
  const { spreadsheetId, tabs } = SHEETS_CONFIG.staffRoster;

  container.innerHTML = `
    <section class="module-panel edit-staff-panel">
      <div class="module-header">
        <div>
          <h2>Edit Staff</h2>
          <p class="module-subtitle">View current staff and add new staff members to the roster.</p>
        </div>
        <span id="staff-count-badge" class="count-badge">Loading...</span>
      </div>

      <div id="staff-status-banner" class="status-banner hidden" role="status"></div>

      <div class="edit-staff-layout">
        <!-- Left: Sortable, Scrollable Staff List -->
        <div class="staff-list-card">
          <div class="staff-table-scroll">
            <table class="staff-table">
              <thead>
                <tr>
                  <th>
                    <button type="button" class="sort-btn" data-sort-key="firstName">
                      First Name <span class="sort-indicator" aria-hidden="true"></span>
                    </button>
                  </th>
                  <th>
                    <button type="button" class="sort-btn" data-sort-key="lastName">
                      Last Name <span class="sort-indicator" aria-hidden="true"></span>
                    </button>
                  </th>
                  <th>
                    <button type="button" class="sort-btn" data-sort-key="role">
                      Role <span class="sort-indicator" aria-hidden="true"></span>
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody id="staff-table-body">
                <tr>
                  <td colspan="3" class="table-empty">Loading staff list...</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Right: Add New Staff Form -->
        <div class="staff-form-card">
          <h3>Add New Staff Member</h3>
          <form id="add-staff-form" class="staff-form" novalidate>
            <div class="form-group">
              <label for="staff-first-name">First Name</label>
              <input id="staff-first-name" name="firstName" type="text" required autocomplete="off" />
            </div>

            <div class="form-group">
              <label for="staff-last-name">Last Name</label>
              <input id="staff-last-name" name="lastName" type="text" required autocomplete="off" />
            </div>

            <div class="form-group">
              <label for="staff-email">Email</label>
              <input id="staff-email" name="email" type="email" required placeholder="jdoe@crec.org" autocomplete="off" />
            </div>

            <div class="form-group">
              <label for="staff-role">Role</label>
              <select id="staff-role" name="role" required>
                <option value="" disabled selected>Select a role...</option>
              </select>
            </div>

            <div id="custom-role-group" class="form-group hidden">
              <label for="staff-custom-role">Custom Role Name</label>
              <input id="staff-custom-role" name="customRole" type="text" placeholder="Enter role title" autocomplete="off" />
            </div>

            <div class="form-row-2">
              <div class="form-group">
                <label for="staff-start-time">Start Time</label>
                <input id="staff-start-time" name="startTime" type="time" required />
              </div>

              <div class="form-group">
                <label for="staff-end-time">End Time</label>
                <input id="staff-end-time" name="endTime" type="time" required />
              </div>
            </div>

            <p id="form-error-msg" class="form-error hidden"></p>

            <button type="submit" class="btn-primary submit-staff-btn">
              SUBMIT NEW STAFF
            </button>
          </form>
        </div>
      </div>

      <!-- Confirmation Modal -->
      <dialog id="confirm-staff-modal" class="modal confirm-staff-modal">
        <div class="modal-content confirm-modal-content">
          <h3>Confirm New Staff Member</h3>
          <p>Please verify that the following information is accurate before saving:</p>
          <dl id="confirm-staff-summary" class="confirm-summary-list"></dl>
          <p id="confirm-modal-error" class="form-error hidden"></p>
          <div class="confirm-modal-actions">
            <button id="cancel-confirm-btn" type="button" class="btn-secondary">Cancel</button>
            <button id="approve-confirm-btn" type="button" class="btn-primary">Confirm &amp; Add Staff</button>
          </div>
        </div>
      </dialog>
    </section>
  `;

  // DOM References
  const tableBody = container.querySelector('#staff-table-body');
  const countBadge = container.querySelector('#staff-count-badge');
  const statusBanner = container.querySelector('#staff-status-banner');
  const sortButtons = container.querySelectorAll('.sort-btn');

  const form = container.querySelector('#add-staff-form');
  const firstNameInput = container.querySelector('#staff-first-name');
  const lastNameInput = container.querySelector('#staff-last-name');
  const emailInput = container.querySelector('#staff-email');
  const roleSelect = container.querySelector('#staff-role');
  const customRoleGroup = container.querySelector('#custom-role-group');
  const customRoleInput = container.querySelector('#staff-custom-role');
  const startTimeInput = container.querySelector('#staff-start-time');
  const endTimeInput = container.querySelector('#staff-end-time');
  const formErrorMsg = container.querySelector('#form-error-msg');

  const confirmModal = container.querySelector('#confirm-staff-modal');
  const confirmSummary = container.querySelector('#confirm-staff-summary');
  const confirmModalError = container.querySelector('#confirm-modal-error');
  const cancelConfirmBtn = container.querySelector('#cancel-confirm-btn');
  const approveConfirmBtn = container.querySelector('#approve-confirm-btn');

  // Module State
  let staffList = [];
  let sortState = { key: 'lastName', direction: 'asc' };
  let emailManuallyEdited = false;
  let pendingStaff = null;

  function showBanner(message, type = 'success') {
    statusBanner.textContent = message;
    statusBanner.className = `status-banner status-${type}`;
    statusBanner.classList.remove('hidden');
  }

  function hideBanner() {
    statusBanner.classList.add('hidden');
  }

  function renderTable() {
    countBadge.textContent = `${staffList.length} Staff`;

    sortButtons.forEach((btn) => {
      const indicator = btn.querySelector('.sort-indicator');
      const key = btn.dataset.sortKey;
      if (key === sortState.key) {
        btn.classList.add('is-active');
        indicator.textContent = sortState.direction === 'asc' ? '▲' : '▼';
      } else {
        btn.classList.remove('is-active');
        indicator.textContent = '⇅';
      }
    });

    if (staffList.length === 0) {
      tableBody.innerHTML = `
        <tr>
          <td colspan="3" class="table-empty">No staff members found.</td>
        </tr>
      `;
      return;
    }

    const dir = sortState.direction === 'asc' ? 1 : -1;
    const sorted = [...staffList].sort((a, b) => {
      const primary = a[sortState.key].localeCompare(b[sortState.key], undefined, { sensitivity: 'base' });
      if (primary !== 0) return primary * dir;

      const lastCmp = a.lastName.localeCompare(b.lastName, undefined, { sensitivity: 'base' });
      if (lastCmp !== 0) return lastCmp;

      return a.firstName.localeCompare(b.firstName, undefined, { sensitivity: 'base' });
    });

    tableBody.innerHTML = sorted
      .map(
        (person) => `
          <tr>
            <td>${escapeHtml(person.firstName)}</td>
            <td>${escapeHtml(person.lastName)}</td>
            <td>${escapeHtml(person.role || '—')}</td>
          </tr>
        `
      )
      .join('');
  }

  function populateRoleDropdown() {
    const previousSelection = roleSelect.value;
    const uniqueRolesMap = new Map();

    for (const person of staffList) {
      if (!person.role) continue;
      const lower = person.role.toLowerCase();
      if (!uniqueRolesMap.has(lower)) {
        uniqueRolesMap.set(lower, person.role);
      }
    }

    const sortedRoles = [...uniqueRolesMap.values()].sort((a, b) =>
      a.localeCompare(b, undefined, { sensitivity: 'base' })
    );

    roleSelect.innerHTML = `
      <option value="" disabled selected>Select a role...</option>
      ${sortedRoles
        .map((role) => `<option value="${escapeHtml(role)}">${escapeHtml(role)}</option>`)
        .join('')}
      <option value="${CUSTOM_ROLE_VALUE}">Custom Role</option>
    `;

    if (previousSelection && [...roleSelect.options].some((opt) => opt.value === previousSelection)) {
      roleSelect.value = previousSelection;
    }
  }

  function autofillTimesForRole(selectedRole) {
    const overallStart = getMode(staffList.map((s) => s.startTime)) || DEFAULT_START_24H;
    const overallEnd = getMode(staffList.map((s) => s.endTime)) || DEFAULT_END_24H;

    if (!selectedRole || selectedRole === CUSTOM_ROLE_VALUE) {
      startTimeInput.value = overallStart;
      endTimeInput.value = overallEnd;
      return;
    }

    const targetLower = selectedRole.trim().toLowerCase();
    const roleMatches = staffList.filter(
      (s) => s.role && s.role.trim().toLowerCase() === targetLower
    );

    if (roleMatches.length === 0) {
      startTimeInput.value = overallStart;
      endTimeInput.value = overallEnd;
      return;
    }

    const roleStart = getMode(roleMatches.map((s) => s.startTime)) || overallStart;
    const roleEnd = getMode(roleMatches.map((s) => s.endTime)) || overallEnd;

    startTimeInput.value = roleStart;
    endTimeInput.value = roleEnd;
  }

  // Event: Sort column clicks
  sortButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.sortKey;
      if (sortState.key === key) {
        sortState.direction = sortState.direction === 'asc' ? 'desc' : 'asc';
      } else {
        sortState = { key, direction: 'asc' };
      }
      renderTable();
    });
  });

  // Event: Auto-fill email from First + Last Name unless user manually edited it
  function handleNameChange() {
    if (!emailManuallyEdited) {
      emailInput.value = buildAutoEmail(firstNameInput.value, lastNameInput.value);
    }
  }

  firstNameInput.addEventListener('input', handleNameChange);
  lastNameInput.addEventListener('input', handleNameChange);

  emailInput.addEventListener('input', () => {
    const expected = buildAutoEmail(firstNameInput.value, lastNameInput.value);
    emailManuallyEdited = emailInput.value.trim() !== '' && emailInput.value !== expected;
  });

  // Event: Role dropdown change -> toggle custom role & autofill start/end times
  roleSelect.addEventListener('change', () => {
    const selected = roleSelect.value;
    if (selected === CUSTOM_ROLE_VALUE) {
      customRoleGroup.classList.remove('hidden');
      customRoleInput.required = true;
      customRoleInput.focus();
      autofillTimesForRole(CUSTOM_ROLE_VALUE);
    } else {
      customRoleGroup.classList.add('hidden');
      customRoleInput.required = false;
      customRoleInput.value = '';
      autofillTimesForRole(selected);
    }
  });

  // Event: Submit form -> validate & open confirmation modal
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    formErrorMsg.classList.add('hidden');
    hideBanner();

    const firstName = firstNameInput.value.trim();
    const lastName = lastNameInput.value.trim();
    const email = emailInput.value.trim().toLowerCase();
    const isCustomRole = roleSelect.value === CUSTOM_ROLE_VALUE;
    const role = isCustomRole ? customRoleInput.value.trim() : roleSelect.value.trim();
    const startTime24 = startTimeInput.value;
    const endTime24 = endTimeInput.value;

    if (!firstName || !lastName || !email || !role || !startTime24 || !endTime24) {
      formErrorMsg.textContent = 'Please complete all fields before submitting.';
      formErrorMsg.classList.remove('hidden');
      return;
    }

    if (!email.includes('@')) {
      formErrorMsg.textContent = 'Please enter a valid email address.';
      formErrorMsg.classList.remove('hidden');
      return;
    }

    const startTimeFormatted = format24hTo12h(startTime24);
    const endTimeFormatted = format24hTo12h(endTime24);

    pendingStaff = {
      firstName,
      lastName,
      email,
      role,
      startTime24,
      endTime24,
      startTimeFormatted,
      endTimeFormatted
    };

    confirmSummary.innerHTML = `
      <div class="confirm-row"><dt>First Name</dt><dd>${escapeHtml(firstName)}</dd></div>
      <div class="confirm-row"><dt>Last Name</dt><dd>${escapeHtml(lastName)}</dd></div>
      <div class="confirm-row"><dt>Email</dt><dd>${escapeHtml(email)}</dd></div>
      <div class="confirm-row"><dt>Role</dt><dd>${escapeHtml(role)}</dd></div>
      <div class="confirm-row"><dt>Start Time</dt><dd>${escapeHtml(startTimeFormatted)}</dd></div>
      <div class="confirm-row"><dt>End Time</dt><dd>${escapeHtml(endTimeFormatted)}</dd></div>
    `;

    confirmModalError.classList.add('hidden');
    approveConfirmBtn.disabled = false;
    approveConfirmBtn.textContent = 'Confirm & Add Staff';
    confirmModal.showModal();
  });

  // Event: Modal Cancel / Backdrop click
  cancelConfirmBtn.addEventListener('click', () => {
    confirmModal.close();
  });

  confirmModal.addEventListener('click', (e) => {
    if (e.target === confirmModal) confirmModal.close();
  });

  // Event: Confirm & Save to both 'all staff' (row) and 'Roster' (column)
  approveConfirmBtn.addEventListener('click', async () => {
    if (!pendingStaff) return;

    approveConfirmBtn.disabled = true;
    cancelConfirmBtn.disabled = true;
    approveConfirmBtn.textContent = 'Saving...';
    confirmModalError.classList.add('hidden');

    try {
      // 1. Add new row to 'all staff': A=First, B=Last, C=Email, D=Start, E=End, F=Role
      const rowRes = await appendSheetRow(spreadsheetId, tabs.allStaff, [
        pendingStaff.firstName,
        pendingStaff.lastName,
        pendingStaff.email,
        pendingStaff.startTimeFormatted,
        pendingStaff.endTimeFormatted,
        pendingStaff.role
      ]);

      if (rowRes && rowRes.status === 'error') {
        throw new Error(rowRes.message || 'Failed to add row to "all staff".');
      }

      // 2. Add new column to 'Roster': Row 1=First, Row 2=Last, Row 3='signed out'
      const colRes = await appendSheetColumn(spreadsheetId, tabs.roster, [
        pendingStaff.firstName,
        pendingStaff.lastName,
        'signed out'
      ]);

      if (colRes && colRes.status === 'error') {
        throw new Error(colRes.message || 'Failed to add column to "Roster".');
      }

      // Update local state immediately
      staffList.push({
        firstName: pendingStaff.firstName,
        lastName: pendingStaff.lastName,
        email: pendingStaff.email,
        startTime: pendingStaff.startTime24,
        endTime: pendingStaff.endTime24,
        role: pendingStaff.role
      });

      const addedName = `${pendingStaff.firstName} ${pendingStaff.lastName}`;
      pendingStaff = null;

      // Reset form & refresh table + dropdown
      form.reset();
      emailManuallyEdited = false;
      customRoleGroup.classList.add('hidden');
      customRoleInput.required = false;
      populateRoleDropdown();
      renderTable();

      confirmModal.close();
      showBanner(`${addedName} has been added to "${tabs.allStaff}" and "${tabs.roster}".`, 'success');
    } catch (err) {
      console.error('Error adding staff member:', err);
      confirmModalError.textContent = err.message || 'An error occurred while saving. Please try again.';
      confirmModalError.classList.remove('hidden');
    } finally {
      approveConfirmBtn.disabled = false;
      cancelConfirmBtn.disabled = false;
      approveConfirmBtn.textContent = 'Confirm & Add Staff';
    }
  });

  // Initial Load
  try {
    const rawData = await getSheetRows(spreadsheetId, tabs.allStaff);
    if (rawData && rawData.status === 'error') {
      throw new Error(rawData.message || 'Failed to load staff data.');
    }
    staffList = normalizeStaffRows(rawData);
    populateRoleDropdown();
    renderTable();
  } catch (err) {
    console.error('Failed to load staff list:', err);
    countBadge.textContent = 'Error';
    tableBody.innerHTML = `
      <tr>
        <td colspan="3" class="table-empty table-error">
          Unable to load staff list: ${escapeHtml(err.message)}
        </td>
      </tr>
    `;
  }
}
