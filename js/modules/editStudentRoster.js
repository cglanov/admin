const CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vTco_rV-RVjA2n4Ak4J73IjH5cLcp_Ixeh5HwQPwkNSoGY5AtfBLW8Yq-kb5KvBkTtPpmG1t0fJHxGi/pub?gid=0&single=true&output=csv';

// Separate URLs for Email notifications vs Direct Spreadsheet updates
const EMAIL_WEB_APP_URL =
  'https://script.google.com/macros/s/AKfycbwzA3HzeNfI-P8ZfgrogNkWiIIScSD8_WViZb8KkAOfb5FddBmE_ybCep23ckf9TvWTMQ/exec';
const UPDATE_SPREADSHEET_WEB_APP_URL =
  'https://script.google.com/macros/s/AKfycbwuhV1WDETx0R8-MMFaBiXjEkdDCq_jsGH49ALedQuhP6ALcibfC4i9-g6hCMHdCcWu/exec';
const VIEW_DATABASE_URL =
  'https://docs.google.com/spreadsheets/d/1T0wLi4A6oX_dMB4FSNKJCNsYAkVVXFapBuMHv6qL6hc/edit?gid=0#gid=0';

const MODULE_STYLES = `
  .esr-panel {
    background: var(--surface, #ffffff);
    border: 1px solid var(--border, #d0d7de);
    border-radius: var(--radius, 12px);
    box-shadow: var(--shadow, 0 2px 8px rgba(31, 35, 40, 0.06));
    padding: 2rem;
  }

  .esr-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    margin-bottom: 1.5rem;
    padding-bottom: 1rem;
    border-bottom: 1px solid var(--border, #d0d7de);
  }

  .esr-header h2 {
    font-size: 1.35rem;
    font-weight: 700;
    color: var(--text-main, #1f2328);
  }

  .esr-menu-list {
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
    max-width: 280px;
  }

  .esr-menu-btn {
    width: 100%;
    padding: 0.85rem 1.1rem;
    font-size: 0.95rem;
    font-weight: 600;
    text-align: left;
    background: var(--accent, #0969da);
    color: #ffffff;
    border: none;
    border-radius: 8px;
    cursor: pointer;
    transition: background-color 0.15s ease;
  }

  .esr-menu-btn:hover {
    background: var(--accent-hover, #0550ae);
  }

  .esr-label {
    display: block;
    font-size: 0.9rem;
    font-weight: 600;
    color: var(--text-main, #1f2328);
    margin-bottom: 0.45rem;
  }

  .esr-subtext {
    font-size: 0.85rem;
    color: var(--text-muted, #656d76);
    margin-bottom: 0.65rem;
  }

  .esr-inline-group {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.65rem;
    margin-bottom: 1.25rem;
  }

  .esr-input,
  .esr-select {
    height: 38px;
    padding: 0.45rem 0.75rem;
    font-size: 0.92rem;
    color: var(--text-main, #1f2328);
    background: #ffffff;
    border: 1px solid var(--border, #d0d7de);
    border-radius: 6px;
  }

  .esr-input:focus,
  .esr-select:focus {
    outline: 2px solid rgba(9, 105, 218, 0.25);
    border-color: var(--accent, #0969da);
  }

  .esr-search-input {
    width: 240px;
  }

  .esr-pickup-input {
    width: 280px;
  }

  .esr-results-list {
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
    max-width: 520px;
    margin-bottom: 1.5rem;
  }

  .esr-checkbox-card {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    padding: 0.65rem 0.9rem;
    font-size: 0.93rem;
    background: #f6f8fa;
    border: 1px solid var(--border, #d0d7de);
    border-radius: 6px;
    cursor: pointer;
    user-select: none;
  }

  .esr-checkbox-card:hover {
    border-color: var(--accent, #0969da);
  }

  .esr-rows-container {
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
    margin-bottom: 1.25rem;
  }

  .esr-student-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.65rem;
  }

  .esr-student-row .esr-input {
    width: 190px;
  }

  .esr-student-row .esr-select {
    width: 230px;
  }

  .esr-btn-success {
    padding: 0.55rem 1.1rem;
    font-size: 0.92rem;
    font-weight: 600;
    background: #1a7f37;
    color: #ffffff;
    border: none;
    border-radius: 8px;
    cursor: pointer;
  }

  .esr-btn-success:hover:not(:disabled) {
    background: #116329;
  }

  .esr-btn-danger {
    width: 36px;
    height: 38px;
    font-size: 0.95rem;
    font-weight: 700;
    background: #cf222e;
    color: #ffffff;
    border: none;
    border-radius: 6px;
    cursor: pointer;
  }

  .esr-btn-danger:hover:not(:disabled) {
    background: #a40e26;
  }

  .esr-btn-danger:disabled,
  .btn-primary:disabled {
    background: #d0d7de;
    color: #656d76;
    cursor: not-allowed;
  }

  .esr-status {
    margin-top: 1rem;
    font-size: 0.92rem;
    font-weight: 500;
    color: var(--text-main, #1f2328);
  }

  .esr-error {
    color: #cf222e;
    font-size: 0.92rem;
  }
`;

function injectStyles() {
  if (document.getElementById('esr-module-styles')) return;
  const styleTag = document.createElement('style');
  styleTag.id = 'esr-module-styles';
  styleTag.textContent = MODULE_STYLES;
  document.head.appendChild(styleTag);
}

function parseCSVRow(str) {
  const result = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < str.length; i++) {
    const char = str[i];
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current);
  return result;
}

export async function render(container) {
  injectStyles();

  // Module state
  let currentState = 'MENU';
  let validStudents = [];
  let validTeachers = [];
  let teacherEmailMap = {};
  let dataLoaded = false;
  let loadError = '';

  // ADD_STUDENT state
  let rows = [];
  let isSubmitting = false;

  // NEW_PICKUP state
  let searchResults = [];
  let isSubmittingPickup = false;

  container.innerHTML = `<section class="esr-panel" id="esr-root"></section>`;
  const root = container.querySelector('#esr-root');

  // Fetch CSV roster & teacher mappings in background
  async function fetchTeachersData() {
    try {
      const cacheBusterUrl = `${CSV_URL}&t=${Date.now()}`;
      const response = await fetch(cacheBusterUrl);
      if (!response.ok) throw new Error(`HTTP Error ${response.status}`);

      const rawText = await response.text();
      const cleanData = rawText.replace(/^\uFEFF/, '').trim();
      const csvRows = cleanData.split(/\r?\n/);

      validTeachers = [];
      validStudents = [];
      teacherEmailMap = {};

      for (let i = 1; i < csvRows.length; i++) {
        const rowStr = csvRows[i].trim();
        if (!rowStr) continue;

        const cols = parseCSVRow(rowStr);
        if (cols.length >= 3) {
          const firstName = cols[0].replace(/^"|"$/g, '').trim();
          const lastName = cols[1].replace(/^"|"$/g, '').trim();
          const fullTeacher = cols[2].replace(/^"|"$/g, '').trim();
          const teacherEmail =
            cols.length >= 12 ? cols[11].replace(/^"|"$/g, '').trim() : '';

          if (firstName && lastName) {
            validStudents.push({ firstName, lastName, teacher: fullTeacher });
          }

          if (fullTeacher && !validTeachers.includes(fullTeacher)) {
            validTeachers.push(fullTeacher);
            if (teacherEmail) {
              teacherEmailMap[fullTeacher] = teacherEmail;
            }
          }
        }
      }

      dataLoaded = true;
      loadError = '';

      // If user already opened ADD_STUDENT while loading, populate selects now
      if (currentState === 'ADD_STUDENT') {
        rows.forEach((r) => populateTeacherSelect(r.teacherSelect, r.teacherSelect.value));
        validateAddStudentForm();
      }
    } catch (err) {
      console.error('Error fetching sheet CSV data:', err);
      loadError = 'Unable to load student/teacher data from Google Sheets.';
      if (currentState === 'MENU') renderMenu();
    }
  }

  function populateTeacherSelect(selectEl, selectedValue = '') {
    selectEl.innerHTML = '';
    const defaultOpt = document.createElement('option');
    defaultOpt.value = '';
    defaultOpt.textContent = dataLoaded ? '-- Select Teacher --' : 'Loading teachers...';
    selectEl.appendChild(defaultOpt);

    validTeachers.forEach((teacher) => {
      const opt = document.createElement('option');
      opt.value = teacher;
      opt.textContent = teacher;
      if (teacher === selectedValue) opt.selected = true;
      selectEl.appendChild(opt);
    });
  }

  function setState(newState) {
    currentState = newState;
    if (currentState === 'MENU') {
      renderMenu();
    } else if (currentState === 'ADD_STUDENT') {
      renderAddStudent();
    } else if (currentState === 'NEW_PICKUP') {
      renderNewPickup();
    }
  }

  // -------------------------
  // VIEW 1: MENU
  // -------------------------
  function renderMenu() {
    root.innerHTML = `
      <div class="esr-header">
        <h2>Student Management System</h2>
      </div>
      <div class="esr-menu-list">
        <button type="button" class="esr-menu-btn" id="esr-btn-add-student">
          Add New Students
        </button>
        <button type="button" class="esr-menu-btn" id="esr-btn-new-pickup">
          New Pick-Up Authorization
        </button>
        <button type="button" class="esr-menu-btn" id="esr-btn-view-db">
          View Student Database
        </button>
      </div>
      ${loadError ? `<p class="esr-status esr-error">${loadError}</p>` : ''}
    `;

    root.querySelector('#esr-btn-add-student').addEventListener('click', () => {
      setState('ADD_STUDENT');
    });

    root.querySelector('#esr-btn-new-pickup').addEventListener('click', () => {
      setState('NEW_PICKUP');
    });

    root.querySelector('#esr-btn-view-db').addEventListener('click', () => {
      window.open(VIEW_DATABASE_URL, '_blank', 'noopener,noreferrer');
    });
  }

  // -------------------------
  // VIEW 2: ADD_STUDENT
  // -------------------------
  let submitStudentsBtn = null;
  let addStudentStatusEl = null;

  function validateAddStudentForm() {
    if (!submitStudentsBtn) return;

    if (isSubmitting || !dataLoaded || rows.length === 0) {
      submitStudentsBtn.disabled = true;
      return;
    }

    const allValid = rows.every((r) => {
      const first = r.firstNameInput.value.trim();
      const last = r.lastNameInput.value.trim();
      const teacher = r.teacherSelect.value;
      return (
        first.length > 0 &&
        last.length > 0 &&
        teacher !== '' &&
        validTeachers.includes(teacher)
      );
    });

    submitStudentsBtn.disabled = !allValid;
  }

  function updateRemoveButtonsState() {
    const disableRemove = rows.length <= 1;
    rows.forEach((r) => {
      r.removeBtn.disabled = disableRemove;
    });
  }

  function createStudentRow(rowsContainer) {
    const rowEl = document.createElement('div');
    rowEl.className = 'esr-student-row';

    const firstNameInput = document.createElement('input');
    firstNameInput.type = 'text';
    firstNameInput.className = 'esr-input';
    firstNameInput.placeholder = 'First Name';

    const lastNameInput = document.createElement('input');
    lastNameInput.type = 'text';
    lastNameInput.className = 'esr-input';
    lastNameInput.placeholder = 'Last Name';

    const teacherSelect = document.createElement('select');
    teacherSelect.className = 'esr-select';
    populateTeacherSelect(teacherSelect);

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'esr-btn-danger';
    removeBtn.title = 'Remove row';
    removeBtn.textContent = '✕';

    const rowObj = { rowEl, firstNameInput, lastNameInput, teacherSelect, removeBtn };

    firstNameInput.addEventListener('input', validateAddStudentForm);
    lastNameInput.addEventListener('input', validateAddStudentForm);
    teacherSelect.addEventListener('change', validateAddStudentForm);
    removeBtn.addEventListener('click', () => {
      if (rows.length <= 1) return;
      const idx = rows.indexOf(rowObj);
      if (idx !== -1) {
        rows.splice(idx, 1);
        rowEl.remove();
        updateRemoveButtonsState();
        validateAddStudentForm();
      }
    });

    rowEl.append(firstNameInput, lastNameInput, teacherSelect, removeBtn);
    rowsContainer.appendChild(rowEl);
    rows.push(rowObj);

    updateRemoveButtonsState();
    validateAddStudentForm();
  }

  async function handleAddStudentSubmit() {
    if (isSubmitting) return;

    const submissionList = [];
    for (const r of rows) {
      const first = r.firstNameInput.value.trim();
      const last = r.lastNameInput.value.trim();
      const teacher = r.teacherSelect.value;
      const teacherEmail = teacherEmailMap[teacher] || '';

      if (first && last && teacher && validTeachers.includes(teacher)) {
        submissionList.push({
          firstName: first,
          lastName: last,
          teacher,
          teacherEmail
        });
      }
    }

    if (submissionList.length === 0) return;

    isSubmitting = true;
    validateAddStudentForm();

    let successCount = 0;
    for (let i = 0; i < submissionList.length; i++) {
      addStudentStatusEl.textContent = `Submitting record ${i + 1} of ${submissionList.length}...`;
      try {
        await fetch(EMAIL_WEB_APP_URL, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(submissionList[i])
        });
        successCount++;
      } catch (err) {
        console.error(`Error submitting record ${i + 1}:`, err);
      }
    }

    if (successCount === submissionList.length) {
      addStudentStatusEl.textContent = `✓ Successfully submitted ${successCount} record(s)!`;
      rows.forEach((r) => {
        r.firstNameInput.value = '';
        r.lastNameInput.value = '';
        r.teacherSelect.value = '';
      });
    } else {
      addStudentStatusEl.textContent = `Submitted ${successCount} of ${submissionList.length} record(s).`;
    }

    isSubmitting = false;
    validateAddStudentForm();
  }

  function renderAddStudent() {
    rows = [];
    root.innerHTML = `
      <div class="esr-header">
        <h2>Add New Students</h2>
        <button type="button" class="btn-secondary" id="esr-back-btn">&larr; Back to Menu</button>
      </div>
      <div class="esr-rows-container" id="esr-rows-container"></div>
      <div class="esr-inline-group">
        <button type="button" class="esr-btn-success" id="esr-add-row-btn">+ Add Row</button>
        <button type="button" class="btn-primary" id="esr-submit-students-btn" disabled>Submit &amp; Send</button>
      </div>
      <p class="esr-status" id="esr-add-status"></p>
    `;

    const rowsContainer = root.querySelector('#esr-rows-container');
    submitStudentsBtn = root.querySelector('#esr-submit-students-btn');
    addStudentStatusEl = root.querySelector('#esr-add-status');

    root.querySelector('#esr-back-btn').addEventListener('click', () => setState('MENU'));
    root
      .querySelector('#esr-add-row-btn')
      .addEventListener('click', () => createStudentRow(rowsContainer));
    submitStudentsBtn.addEventListener('click', handleAddStudentSubmit);

    // Initialize with one blank row
    createStudentRow(rowsContainer);
  }

  // -------------------------
  // VIEW 3: NEW_PICKUP
  // -------------------------
  function renderNewPickup() {
    searchResults = [];

    root.innerHTML = `
      <div class="esr-header">
        <h2>New Pick-Up Authorization</h2>
        <button type="button" class="btn-secondary" id="esr-back-btn">&larr; Back to Menu</button>
      </div>

      <label class="esr-label" for="esr-search-input">Search student by last name:</label>
      <div class="esr-inline-group">
        <input
          type="text"
          id="esr-search-input"
          class="esr-input esr-search-input"
          placeholder="Enter last name..."
        />
        <button type="button" class="btn-primary" id="esr-search-btn">Search</button>
      </div>

      <div id="esr-search-results-area"></div>
    `;

    const searchInput = root.querySelector('#esr-search-input');
    const searchBtn = root.querySelector('#esr-search-btn');
    const resultsArea = root.querySelector('#esr-search-results-area');

    root.querySelector('#esr-back-btn').addEventListener('click', () => setState('MENU'));

    function performPickupSearch() {
      searchResults = [];
      resultsArea.innerHTML = '';

      const query = searchInput.value.trim().toLowerCase();
      if (!query) return;

      const matches = validStudents.filter((s) =>
        s.lastName.toLowerCase().includes(query)
      );

      if (matches.length === 0) {
        resultsArea.innerHTML = `<p class="esr-error">No matching students found.</p>`;
        return;
      }

      const instruction = document.createElement('p');
      instruction.className = 'esr-subtext';
      instruction.textContent = 'Select student(s) to authorize for pick-up:';
      resultsArea.appendChild(instruction);

      const listEl = document.createElement('div');
      listEl.className = 'esr-results-list';

      matches.forEach((match) => {
        const label = document.createElement('label');
        label.className = 'esr-checkbox-card';

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';

        const textSpan = document.createElement('span');
        textSpan.textContent = `${match.firstName} ${match.lastName} (${match.teacher})`;

        label.append(checkbox, textSpan);
        listEl.appendChild(label);

        searchResults.push({ student: match, checkbox });
      });

      resultsArea.appendChild(listEl);

      // Pick-up person controls
      const pickupLabel = document.createElement('label');
      pickupLabel.className = 'esr-label';
      pickupLabel.setAttribute('for', 'esr-pickup-person-input');
      pickupLabel.textContent = 'Enter New Approved Pick-Up Person *';

      const controlsRow = document.createElement('div');
      controlsRow.className = 'esr-inline-group';

      const pickupPersonInput = document.createElement('input');
      pickupPersonInput.type = 'text';
      pickupPersonInput.id = 'esr-pickup-person-input';
      pickupPersonInput.className = 'esr-input esr-pickup-input';
      pickupPersonInput.placeholder = 'Full name of pick-up person...';

      const pickupSubmitBtn = document.createElement('button');
      pickupSubmitBtn.type = 'button';
      pickupSubmitBtn.className = 'esr-btn-success';
      pickupSubmitBtn.textContent = 'Submit Pick-Up Update';

      const statusEl = document.createElement('p');
      statusEl.className = 'esr-status';

      controlsRow.append(pickupPersonInput, pickupSubmitBtn);
      resultsArea.append(pickupLabel, controlsRow, statusEl);

      pickupSubmitBtn.addEventListener('click', async () => {
        if (isSubmittingPickup) return;

        const selectedStudents = searchResults
          .filter((res) => res.checkbox.checked)
          .map((res) => res.student);

        const newPickupPerson = pickupPersonInput.value.trim();

        if (selectedStudents.length === 0) {
          statusEl.textContent = '⚠️ Please select at least one student.';
          return;
        }

        if (!newPickupPerson) {
          statusEl.textContent =
            '⚠️ Please enter the name of the approved pick-up person.';
          return;
        }

        isSubmittingPickup = true;
        pickupSubmitBtn.disabled = true;
        let successCount = 0;

        for (let i = 0; i < selectedStudents.length; i++) {
          statusEl.textContent = `Updating pick-up authorization for student ${i + 1} of ${selectedStudents.length}...`;

          const payload = {
            type: 'NEW_PICKUP',
            firstName: selectedStudents[i].firstName,
            lastName: selectedStudents[i].lastName,
            teacher: selectedStudents[i].teacher,
            pickupPerson: newPickupPerson
          };

          try {
            const updateSheetReq = fetch(UPDATE_SPREADSHEET_WEB_APP_URL, {
              method: 'POST',
              mode: 'no-cors',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload)
            });

            const sendEmailReq = fetch(EMAIL_WEB_APP_URL, {
              method: 'POST',
              mode: 'no-cors',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload)
            });

            await Promise.all([updateSheetReq, sendEmailReq]);
            successCount++;
          } catch (err) {
            console.error(`Error updating pickup for student ${i + 1}:`, err);
          }
        }

        if (successCount === selectedStudents.length) {
          statusEl.textContent = `✓ Successfully added ${newPickupPerson} to Column K and sent email notifications for ${successCount} student(s)!`;
          pickupPersonInput.value = '';
          searchResults.forEach((res) => {
            res.checkbox.checked = false;
          });
        } else {
          statusEl.textContent = `Submitted ${successCount} of ${selectedStudents.length} pick-up update(s).`;
        }

        isSubmittingPickup = false;
        pickupSubmitBtn.disabled = false;
      });
    }

    searchBtn.addEventListener('click', performPickupSearch);
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        performPickupSearch();
      }
    });
  }

  // Initialize view and load CSV data
  renderMenu();
  await fetchTeachersData();
}
