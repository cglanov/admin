import { SHEETS_CONFIG } from '../config/sheets.config.js';
import {
  getSheetRows,
  addStaffMember,
  updateStaffMember,
  deleteStaffMember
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

  let nextId = 1;

  // Object-array fallback
  if (!Array.isArray(rows[0]) && typeof rows[0] === 'object' && rows[0] !== null) {
    return rows
      .map((obj, idx) => {
        const lowerMap = {};
        Object.keys(obj).forEach((k) => {
          lowerMap[k.trim().toLowerCase()] = obj[k];
        });
        const rawFirst = String(lowerMap['first name'] ?? lowerMap['firstname'] ?? '').trim();
        const rawLast = String(lowerMap['last name'] ?? lowerMap['lastname'] ?? '').trim();
        if (!rawFirst && !rawLast) return null;

        const startKey = Object.keys(lowerMap).find((k) => k.includes('start'));
        const endKey = Object.keys(lowerMap).find((k) => k.includes('end'));
        const emailKey = Object.keys(lowerMap).find((k) => k.includes('email'));
        const roleKey = Object.keys(lowerMap).find((k) => k.includes('role'));

        return {
          id: `staff-${nextId++}`,
          sheetRow: idx + 2,
          rawFirstName: rawFirst,
          rawLastName: rawLast,
          firstName: rawFirst.toUpperCase(),
          lastName: rawLast.toUpperCase(),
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
    const rawFirst = String(row[0] ?? '').trim();
    const rawLast = String(row[1] ?? '').trim();
    if (!rawFirst && !rawLast) continue;

    parsed.push({
      id: `staff-${nextId++}`,
      sheetRow: i + 1,
      rawFirstName: rawFirst,
      rawLastName: rawLast,
      firstName: rawFirst.toUpperCase(),
      lastName: rawLast.toUpperCase(),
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
  const staffEndpoint =
    SHEETS_CONFIG.staffRoster.appsScriptEndpoint || SHEETS_CONFIG.appsScriptEndpoint;

  container.innerHTML = `
    <section class="module-panel edit-staff-panel">
      <div class="module-header">
        <div>
          <h2>Edit Staff</h2>
          <p class="module-subtitle">Click a staff member on the left to edit or delete, or add new staff on the right.</p>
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

      <!-- Edit / Delete Existing Staff Modal -->
      <dialog id="edit-staff-modal" class="modal edit-staff-modal">
        <div class="modal-content edit-modal-content">
          <div class="edit-modal-header">
            <h3>Edit Staff Member</h3>
            <button id="close-edit-modal-x" type="button" class="icon-close-btn" aria-label="Close">&times;</button>
          </div>

          <form id="edit-staff-form" class="staff-form" novalidate>
            <div class="form-row-2">
              <div class="form-group">
                <label for="edit-first-name">First Name</label>
                <input id="edit-first-name" name="firstName" type="text" required autocomplete="off" />
              </div>

              <div class="form-group">
                <label for="edit-last-name">Last Name</label>
                <input id="edit-last-name" name="lastName" type="text" required autocomplete="off" />
              </div>
            </div>

            <div class="form-group">
              <label for="edit-email">Email</label>
              <input id="edit-email" name="email" type="email" required autocomplete="off" />
            </div>

            <div class="form-group">
              <label for="edit-role">Role</label>
              <select id="edit-role" name="role" required>
                <option value="" disabled>Select a role...</option>
              </select>
            </div>

            <div id="edit-custom-role-group" class="form-group hidden">
              <label for="edit-custom-role">Custom Role Name</label>
              <input id="edit-custom-role" name="customRole" type="text" placeholder="Enter role title" autocomplete="off" />
            </div>

            <div class="form-row-2">
              <div class="form-group">
                <label for="edit-start-time">Start Time</label>
                <input id="edit-start-time" name="startTime" type="time" required />
              </div>

              <div class="form-group">
                <label for="edit-end-time">End Time</label>
                <input id="edit-end-time" name="endTime" type="time" required />
              </div>
            </div>

            <p id="edit-form-error" class="form-error hidden"></p>
            <p id="edit-form-notice" class="form-notice hidden"></p>

            <div class="edit-modal-actions">
              <button id="delete-staff-btn" type="button" class="btn-danger">Delete Staff</button>
              <div class="edit-modal-right-actions">
                <button id="cancel-edit-btn" type="button" class="btn-secondary">Cancel</button>
                <button type="submit" class="btn-primary">Save Changes</button>
              </div>
            </div>
          </form>
        </div>
      </dialog>

      <!-- Shared Confirmation Modal (Add / Edit / Delete) -->
      <dialog id="confirm-staff-modal" class="modal confirm-staff-modal">
        <div class="modal-content confirm-modal-content">
          <h3 id="confirm-modal-title">Confirm Action</h3>
          <p id="confirm-modal-desc">Please verify that the following information is accurate:</p>
          <dl id="confirm-staff-summary" class="confirm-summary-list"></dl>
          <p id="confirm-modal-error" class="form-error hidden"></p>
          <div class="confirm-modal-actions">
            <button id="cancel-confirm-btn" type="button" class="btn-secondary">Cancel</button>
            <button id="approve-confirm-btn" type="button" class="btn-primary">Confirm</button>
          </div>
        </div>
      </dialog>
    </section>
  `;

  // DOM References: Main List & Add Form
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

  // DOM References: Edit Modal
  const editModal = container.querySelector('#edit-staff-modal');
  const closeEditModalX = container.querySelector('#close-edit-modal-x');
  const editForm = container.querySelector('#edit-staff-form');
  const editFirstNameInput = container.querySelector('#edit-first-name');
  const editLastNameInput = container.querySelector('#edit-last-name');
  const editEmailInput = container.querySelector('#edit-email');
  const editRoleSelect = container.querySelector('#edit-role');
  const editCustomRoleGroup = container.querySelector('#edit-custom-role-group');
  const editCustomRoleInput = container.querySelector('#edit-custom-role');
  const editStartTimeInput = container.querySelector('#edit-start-time');
  const editEndTimeInput = container.querySelector('#edit-end-time');
  const editFormError = container.querySelector('#edit-form-error');
  const editFormNotice = container.querySelector('#edit-form-notice');
  const deleteStaffBtn = container.querySelector('#delete-staff-btn');
  const cancelEditBtn = container.querySelector('#cancel-edit-btn');

  // DOM References: Confirmation Modal
  const confirmModal = container.querySelector('#confirm-staff-modal');
  const confirmModalTitle = container.querySelector('#confirm-modal-title');
  const confirmModalDesc = container.querySelector('#confirm-modal-desc');
  const confirmSummary = container.querySelector('#confirm-staff-summary');
  const confirmModalError = container.querySelector('#confirm-modal-error');
  const cancelConfirmBtn = container.querySelector('#cancel-confirm-btn');
  const approveConfirmBtn = container.querySelector('#approve-confirm-btn');

  // Module State
  let staffList = [];
  let sortState = { key: 'lastName', direction: 'asc' };
  let emailManuallyEdited = false;
  let editingPerson = null;
  let pendingAction = null; // { type: 'add' | 'edit' | 'delete', ... }

  function showBanner(message, type = 'success') {
    statusBanner.textContent = message;
    statusBanner.className = `status-banner status-${type}`;
    statusBanner.classList.remove('hidden');
  }

  function hideBanner() {
    statusBanner.classList.add('hidden');
  }

  function getSortedUniqueRoles() {
    const uniqueRolesMap = new Map();
    for (const person of staffList) {
      if (!person.role) continue;
      const lower = person.role.toLowerCase();
      if (!uniqueRolesMap.has(lower)) {
        uniqueRolesMap.set(lower, person.role);
      }
    }
    return [...uniqueRolesMap.values()].sort((a, b) =>
      a.localeCompare(b, undefined, { sensitivity: 'base' })
    );
  }

  function populateRoleDropdowns() {
    const sortedRoles = getSortedUniqueRoles();

    // 1. Add form role select
    const prevAddSelection = roleSelect.value;
    roleSelect.innerHTML = `
      <option value="" disabled selected>Select a role...</option>
      ${sortedRoles
        .map((role) => `<option value="${escapeHtml(role)}">${escapeHtml(role)}</option>`)
        .join('')}
      <option value="${CUSTOM_ROLE_VALUE}">Custom Role</option>
    `;
    if (prevAddSelection && [...roleSelect.options].some((opt) => opt.value === prevAddSelection)) {
      roleSelect.value = prevAddSelection;
    }

    // 2. Edit modal role select
    const prevEditSelection = editRoleSelect.value;
    editRoleSelect.innerHTML = `
      <option value="" disabled>Select a role...</option>
      ${sortedRoles
        .map((role) => `<option value="${escapeHtml(role)}">${escapeHtml(role)}</option>`)
        .join('')}
      <option value="${CUSTOM_ROLE_VALUE}">Custom Role</option>
    `;
    if (prevEditSelection && [...editRoleSelect.options].some((opt) => opt.value === prevEditSelection)) {
      editRoleSelect.value = prevEditSelection;
    }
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
          <tr class="is-clickable" data-staff-id="${escapeHtml(person.id)}" tabindex="0" role="button" aria-label="Edit ${escapeHtml(person.firstName)} ${escapeHtml(person.lastName)}">
            <td>${escapeHtml(person.firstName)}</td>
            <td>${escapeHtml(person.lastName)}</td>
            <td>${escapeHtml(person.role || '—')}</td>
          </tr>
        `
      )
      .join('');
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

  function openEditModalForStaff(person) {
    editingPerson = person;
    editFormError.classList.add('hidden');
    editFormNotice.classList.add('hidden');

    editFirstNameInput.value = person.firstName;
    editLastNameInput.value = person.lastName;
    editEmailInput.value = person.email;
    editStartTimeInput.value = person.startTime || DEFAULT_START_24H;
    editEndTimeInput.value = person.endTime || DEFAULT_END_24H;

    populateRoleDropdowns();
    const matchingOption = [...editRoleSelect.options].find(
      (opt) => opt.value && opt.value !== CUSTOM_ROLE_VALUE && opt.value.toLowerCase() === person.role.toLowerCase()
    );

    if (matchingOption) {
      editRoleSelect.value = matchingOption.value;
      editCustomRoleGroup.classList.add('hidden');
      editCustomRoleInput.required = false;
      editCustomRoleInput.value = '';
    } else if (person.role) {
      editRoleSelect.value = CUSTOM_ROLE_VALUE;
      editCustomRoleGroup.classList.remove('hidden');
      editCustomRoleInput.required = true;
      editCustomRoleInput.value = person.role;
    } else {
      editRoleSelect.value = '';
      editCustomRoleGroup.classList.add('hidden');
      editCustomRoleInput.required = false;
      editCustomRoleInput.value = '';
    }

    editModal.showModal();
  }

  function openConfirmDialog({ title, description, summaryHtml, confirmText, isDanger = false }) {
    confirmModalTitle.textContent = title;
    confirmModalDesc.textContent = description;
    confirmSummary.innerHTML = summaryHtml;
    confirmModalError.classList.add('hidden');

    approveConfirmBtn.disabled = false;
    cancelConfirmBtn.disabled = false;
    approveConfirmBtn.textContent = confirmText;
    approveConfirmBtn.className = isDanger ? 'btn-danger' : 'btn-primary';

    confirmModal.showModal();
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

  // Event: Click or press Enter/Space on a staff row in the left list
  tableBody.addEventListener('click', (e) => {
    const row = e.target.closest('tr[data-staff-id]');
    if (!row) return;
    const person = staffList.find((s) => s.id === row.dataset.staffId);
    if (person) openEditModalForStaff(person);
  });

  tableBody.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const row = e.target.closest('tr[data-staff-id]');
    if (!row) return;
    e.preventDefault();
    const person = staffList.find((s) => s.id === row.dataset.staffId);
    if (person) openEditModalForStaff(person);
  });

  // Event: Auto-fill email from First + Last Name on Add form unless manually edited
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

  // Event: Add form Role dropdown change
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

  // Event: Edit modal Role dropdown change
  editRoleSelect.addEventListener('change', () => {
    if (editRoleSelect.value === CUSTOM_ROLE_VALUE) {
      editCustomRoleGroup.classList.remove('hidden');
      editCustomRoleInput.required = true;
      editCustomRoleInput.focus();
    } else {
      editCustomRoleGroup.classList.add('hidden');
      editCustomRoleInput.required = false;
      editCustomRoleInput.value = '';
    }
  });

  // Event: Close Edit Modal
  function closeEditModal() {
    editingPerson = null;
    editModal.close();
  }

  closeEditModalX.addEventListener('click', closeEditModal);
  cancelEditBtn.addEventListener('click', closeEditModal);
  editModal.addEventListener('click', (e) => {
    if (e.target === editModal) closeEditModal();
  });

  // Event: Submit Add New Staff form -> validate & open confirmation modal
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    formErrorMsg.classList.add('hidden');
    hideBanner();

    const firstName = firstNameInput.value.trim().toUpperCase();
    const lastName = lastNameInput.value.trim().toUpperCase();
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

    pendingAction = {
      type: 'add',
      staff: {
        firstName,
        lastName,
        email,
        role,
        startTime24,
        endTime24,
        startTimeFormatted,
        endTimeFormatted
      }
    };

    openConfirmDialog({
      title: 'Confirm New Staff Member',
      description: 'Please verify that the following information is accurate before saving:',
      summaryHtml: `
        <div class="confirm-row"><dt>First Name</dt><dd>${escapeHtml(firstName)}</dd></div>
        <div class="confirm-row"><dt>Last Name</dt><dd>${escapeHtml(lastName)}</dd></div>
        <div class="confirm-row"><dt>Email</dt><dd>${escapeHtml(email)}</dd></div>
        <div class="confirm-row"><dt>Role</dt><dd>${escapeHtml(role)}</dd></div>
        <div class="confirm-row"><dt>Start Time</dt><dd>${escapeHtml(startTimeFormatted)}</dd></div>
        <div class="confirm-row"><dt>End Time</dt><dd>${escapeHtml(endTimeFormatted)}</dd></div>
      `,
      confirmText: 'Confirm & Add Staff',
      isDanger: false
    });
  });

  // Event: Submit Edit Staff form -> only confirm if changes were made
  editForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!editingPerson) return;

    editFormError.classList.add('hidden');
    editFormNotice.classList.add('hidden');
    hideBanner();

    const firstName = editFirstNameInput.value.trim().toUpperCase();
    const lastName = editLastNameInput.value.trim().toUpperCase();
    const email = editEmailInput.value.trim().toLowerCase();
    const isCustomRole = editRoleSelect.value === CUSTOM_ROLE_VALUE;
    const role = isCustomRole ? editCustomRoleInput.value.trim() : editRoleSelect.value.trim();
    const startTime24 = editStartTimeInput.value;
    const endTime24 = editEndTimeInput.value;

    if (!firstName || !lastName || !email || !role || !startTime24 || !endTime24) {
      editFormError.textContent = 'Please complete all fields before saving.';
      editFormError.classList.remove('hidden');
      return;
    }

    if (!email.includes('@')) {
      editFormError.textContent = 'Please enter a valid email address.';
      editFormError.classList.remove('hidden');
      return;
    }

    const origStart24 = editingPerson.startTime || DEFAULT_START_24H;
    const origEnd24 = editingPerson.endTime || DEFAULT_END_24H;

    const firstNameChanged = firstName !== editingPerson.firstName;
    const lastNameChanged = lastName !== editingPerson.lastName;
    const emailChanged = email !== editingPerson.email.toLowerCase();
    const roleChanged = role !== editingPerson.role;
    const startChanged = startTime24 !== origStart24;
    const endChanged = endTime24 !== origEnd24;

    const hasAnyChange =
      firstNameChanged ||
      lastNameChanged ||
      emailChanged ||
      roleChanged ||
      startChanged ||
      endChanged;

    if (!hasAnyChange) {
      editFormNotice.textContent = 'No changes were made.';
      editFormNotice.classList.remove('hidden');
      return;
    }

    const startTimeFormatted = format24hTo12h(startTime24);
    const endTimeFormatted = format24hTo12h(endTime24);
    const origStartFormatted = format24hTo12h(origStart24);
    const origEndFormatted = format24hTo12h(origEnd24);

    function renderDiffRow(label, oldVal, newVal, isChanged) {
      if (!isChanged) {
        return `<div class="confirm-row"><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(newVal)}</dd></div>`;
      }
      return `
        <div class="confirm-row is-changed">
          <dt>${escapeHtml(label)}</dt>
          <dd>
            <span class="diff-old">${escapeHtml(oldVal || '—')}</span>
            <span class="diff-arrow">&rarr;</span>
            <span class="diff-new">${escapeHtml(newVal)}</span>
          </dd>
        </div>
      `;
    }

    const rosterWillUpdate = firstNameChanged || lastNameChanged;
    const description = rosterWillUpdate
      ? `Confirm changes below. Both "${tabs.allStaff}" and "${tabs.roster}" will be updated.`
      : `Confirm changes below. "${tabs.allStaff}" will be updated ("${tabs.roster}" will remain unchanged since first and last name were not altered).`;

    pendingAction = {
      type: 'edit',
      targetId: editingPerson.id,
      original: {
        row: editingPerson.sheetRow,
        firstName: editingPerson.rawFirstName || editingPerson.firstName,
        lastName: editingPerson.rawLastName || editingPerson.lastName,
        email: editingPerson.email
      },
      updated: {
        firstName,
        lastName,
        email,
        role,
        startTime24,
        endTime24,
        startTimeFormatted,
        endTimeFormatted
      }
    };

    openConfirmDialog({
      title: 'Confirm Staff Changes',
      description,
      summaryHtml: [
        renderDiffRow('First Name', editingPerson.firstName, firstName, firstNameChanged),
        renderDiffRow('Last Name', editingPerson.lastName, lastName, lastNameChanged),
        renderDiffRow('Email', editingPerson.email, email, emailChanged),
        renderDiffRow('Role', editingPerson.role, role, roleChanged),
        renderDiffRow('Start Time', origStartFormatted, startTimeFormatted, startChanged),
        renderDiffRow('End Time', origEndFormatted, endTimeFormatted, endChanged)
      ].join(''),
      confirmText: 'Confirm Changes',
      isDanger: false
    });
  });

  // Event: Click Delete Staff inside Edit Modal -> always ask for confirmation
  deleteStaffBtn.addEventListener('click', () => {
    if (!editingPerson) return;

    editFormError.classList.add('hidden');
    editFormNotice.classList.add('hidden');
    hideBanner();

    const startFormatted = format24hTo12h(editingPerson.startTime || DEFAULT_START_24H);
    const endFormatted = format24hTo12h(editingPerson.endTime || DEFAULT_END_24H);

    pendingAction = {
      type: 'delete',
      targetId: editingPerson.id,
      staff: {
        row: editingPerson.sheetRow,
        firstName: editingPerson.rawFirstName || editingPerson.firstName,
        lastName: editingPerson.rawLastName || editingPerson.lastName,
        displayFirstName: editingPerson.firstName,
        displayLastName: editingPerson.lastName,
        email: editingPerson.email
      }
    };

    openConfirmDialog({
      title: 'Confirm Delete Staff Member',
      description: `Are you sure you want to delete this staff member? They will be removed from both "${tabs.allStaff}" and "${tabs.roster}".`,
      summaryHtml: `
        <div class="confirm-row"><dt>First Name</dt><dd>${escapeHtml(editingPerson.firstName)}</dd></div>
        <div class="confirm-row"><dt>Last Name</dt><dd>${escapeHtml(editingPerson.lastName)}</dd></div>
        <div class="confirm-row"><dt>Email</dt><dd>${escapeHtml(editingPerson.email || '—')}</dd></div>
        <div class="confirm-row"><dt>Role</dt><dd>${escapeHtml(editingPerson.role || '—')}</dd></div>
        <div class="confirm-row"><dt>Hours</dt><dd>${escapeHtml(startFormatted)} – ${escapeHtml(endFormatted)}</dd></div>
      `,
      confirmText: 'Confirm & Delete',
      isDanger: true
    });
  });

  // Event: Confirmation Modal Cancel / Backdrop click
  cancelConfirmBtn.addEventListener('click', () => {
    pendingAction = null;
    confirmModal.close();
  });

  confirmModal.addEventListener('click', (e) => {
    if (e.target === confirmModal) {
      pendingAction = null;
      confirmModal.close();
    }
  });

  // Event: Execute Confirmed Action (Add / Edit / Delete)
  approveConfirmBtn.addEventListener('click', async () => {
    if (!pendingAction) return;

    const action = pendingAction;
    const defaultBtnLabel = approveConfirmBtn.textContent;

    approveConfirmBtn.disabled = true;
    cancelConfirmBtn.disabled = true;
    approveConfirmBtn.textContent = action.type === 'delete' ? 'Deleting...' : 'Saving...';
    confirmModalError.classList.add('hidden');

    try {
      if (action.type === 'add') {
        const res = await addStaffMember(
          spreadsheetId,
          {
            firstName: action.staff.firstName,
            lastName: action.staff.lastName,
            email: action.staff.email,
            startTime: action.staff.startTimeFormatted,
            endTime: action.staff.endTimeFormatted,
            role: action.staff.role
          },
          staffEndpoint
        );

        if (res && res.status === 'error') {
          throw new Error(res.message || 'Failed to add staff member.');
        }

        staffList.push({
          id: `staff-${Date.now()}`,
          sheetRow: res?.row || staffList.length + 2,
          rawFirstName: action.staff.firstName,
          rawLastName: action.staff.lastName,
          firstName: action.staff.firstName,
          lastName: action.staff.lastName,
          email: action.staff.email,
          startTime: action.staff.startTime24,
          endTime: action.staff.endTime24,
          role: action.staff.role
        });

        const addedName = `${action.staff.firstName} ${action.staff.lastName}`;
        pendingAction = null;

        form.reset();
        emailManuallyEdited = false;
        customRoleGroup.classList.add('hidden');
        customRoleInput.required = false;
        populateRoleDropdowns();
        renderTable();

        confirmModal.close();
        showBanner(`${addedName} has been added to "${tabs.allStaff}" and "${tabs.roster}".`, 'success');
      } else if (action.type === 'edit') {
        const res = await updateStaffMember(
          spreadsheetId,
          action.original,
          {
            firstName: action.updated.firstName,
            lastName: action.updated.lastName,
            email: action.updated.email,
            startTime: action.updated.startTimeFormatted,
            endTime: action.updated.endTimeFormatted,
            role: action.updated.role
          },
          staffEndpoint
        );

        if (res && res.status === 'error') {
          throw new Error(res.message || 'Failed to update staff member.');
        }

        const targetIdx = staffList.findIndex((s) => s.id === action.targetId);
        if (targetIdx !== -1) {
          staffList[targetIdx] = {
            ...staffList[targetIdx],
            sheetRow: res?.row || staffList[targetIdx].sheetRow,
            rawFirstName: action.updated.firstName,
            rawLastName: action.updated.lastName,
            firstName: action.updated.firstName,
            lastName: action.updated.lastName,
            email: action.updated.email,
            startTime: action.updated.startTime24,
            endTime: action.updated.endTime24,
            role: action.updated.role
          };
        }

        const updatedName = `${action.updated.firstName} ${action.updated.lastName}`;
        const rosterUpdated = Boolean(res?.rosterUpdated);
        pendingAction = null;

        populateRoleDropdowns();
        renderTable();
        confirmModal.close();
        closeEditModal();

        const bannerMsg = rosterUpdated
          ? `${updatedName} has been updated on "${tabs.allStaff}" and "${tabs.roster}".`
          : `${updatedName} has been updated on "${tabs.allStaff}".`;
        showBanner(bannerMsg, 'success');
      } else if (action.type === 'delete') {
        const res = await deleteStaffMember(
          spreadsheetId,
          {
            row: action.staff.row,
            firstName: action.staff.firstName,
            lastName: action.staff.lastName,
            email: action.staff.email
          },
          staffEndpoint
        );

        if (res && res.status === 'error') {
          throw new Error(res.message || 'Failed to delete staff member.');
        }

        const deletedRow = res?.deletedRow || action.staff.row;
        staffList = staffList
          .filter((s) => s.id !== action.targetId)
          .map((s) => (deletedRow && s.sheetRow > deletedRow ? { ...s, sheetRow: s.sheetRow - 1 } : s));

        const deletedName = `${action.staff.displayFirstName} ${action.staff.displayLastName}`;
        pendingAction = null;

        populateRoleDropdowns();
        renderTable();
        confirmModal.close();
        closeEditModal();

        showBanner(`${deletedName} has been deleted from "${tabs.allStaff}" and "${tabs.roster}".`, 'success');
      }
    } catch (err) {
      console.error('Error processing staff action:', err);
      confirmModalError.textContent = err.message || 'An error occurred. Please try again.';
      confirmModalError.classList.remove('hidden');
      approveConfirmBtn.disabled = false;
      cancelConfirmBtn.disabled = false;
      approveConfirmBtn.textContent = defaultBtnLabel;
    }
  });

  // Initial Load
  try {
    const rawData = await getSheetRows(spreadsheetId, tabs.allStaff, staffEndpoint);
    if (rawData && rawData.status === 'error') {
      throw new Error(rawData.message || 'Failed to load staff data.');
    }
    staffList = normalizeStaffRows(rawData);
    populateRoleDropdowns();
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
