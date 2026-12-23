// Separate URLs for Email notifications vs Direct Spreadsheet updates
const EMAIL_WEB_APP_URL =
  'https://script.google.com/macros/s/AKfycbwzA3HzeNfI-P8ZfgrogNkWiIIScSD8_WViZb8KkAOfb5FddBmE_ybCep23ckf9TvWTMQ/exec';
const UPDATE_SPREADSHEET_WEB_APP_URL =
  'https://script.google.com/macros/s/AKfycbwuhV1WDETx0R8-MMFaBiXjEkdDCq_jsGH49ALedQuhP6ALcibfC4i9-g6hCMHdCcWu/exec';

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

  // Fetch roster & teacher mappings directly from the target 'All Students' web app
  async function fetchTeachersData() {
    try {
      const url = `${UPDATE_SPREADSHEET_WEB_APP_URL}?client=classroom&t=${Date.now()}`;
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP Error ${response.status}`);

      const result = await response.json();
      if (!result.ok || !result.data || !Array.isArray(result.data.students)) {
        throw new Error(result.error || 'Invalid response from spreadsheet web app.');
      }

      validTeachers = [];
      validStudents = [];
      teacherEmailMap = {};

      for (const s of result.data.students) {
        const firstName = String(s.first || '').trim();
        const lastName = String(s.last || '').trim();
        const fullTeacher = String(s.classInfo || '').trim();
        const teacherEmail = String(s.teacherEmail || '').trim();

        if (firstName || lastName) {
          validStudents.push({
            rowIndex: s.rowIndex,
            firstName,
            lastName,
            teacher: fullTeacher
          });
        }

        if (fullTeacher && !validTeachers.includes(fullTeacher)) {
          validTeachers.push(fullTeacher);
        }

        if (fullTeacher && teacherEmail && !teacherEmailMap[fullTeacher]) {
          teacherEmailMap[fullTeacher] = teacherEmail;
        }
      }

      validTeachers.sort((a, b) => a.localeCompare(b));
      dataLoaded = true;
      loadError = '';

      if (currentState === 'ADD_STUDENT') {
        rows.forEach((r) => populateTeacherSelect(r.teacherSelect, r.teacherSelect.value));
        validateAddStudentForm();
      }
    } catch (err) {
      console.error('Error fetching student/teacher data:', err);
      loadError = 'Unable to load student/teacher data from Google Sheets.';
      if (currentState === 'MENU') renderMenu();
    }
  }

  async function postToSpreadsheet(payloadObj) {
    const response = await fetch(UPDATE_SPREADSHEET_WEB_APP_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payloadObj)
    });

    if (!response.ok) {
      throw new Error(`Spreadsheet HTTP error ${response.status}`);
    }

    const data = await response.json();
    if (!data.ok && data.status !== 'success') {
      throw new Error(data.error || data.message || 'Spreadsheet update failed.');
    }
    return data;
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
      </div>
      ${loadError ? `<p class="esr-status esr-error">${loadError}</p>` : ''}
    `;

    root.querySelector('#esr-btn-add-student').addEventListener('click', () => {
      setState('ADD_STUDENT');
    });

    root.querySelector('#esr-btn-new-pickup').addEventListener('click', () => {
      setState('NEW_PICKUP');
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
          type: 'ADD_STUDENT',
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
    let lastError = '';
    for (let i = 0; i < submissionList.length; i++) {
      addStudentStatusEl.textContent = `Submitting record ${i + 1} of ${submissionList.length}...`;
      const payloadStr = JSON.stringify(submissionList[i]);

      try {
        // 1. Add row to 'All Students' + sync to Firebase via authenticated endpoint
        await postToSpreadsheet({
          action: 'addStudent',
          client: 'classroom',
          firstName: submissionList[i].firstName,
          lastName: submissionList[i].lastName,
          teacher: submissionList[i].teacher,
          teacherEmail: submissionList[i].teacherEmail
        });

        // 2. Send email notification via Web Mail App (unchanged payload)
        await fetch(EMAIL_WEB_APP_URL, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: payloadStr
        });

        successCount++;
      } catch (err) {
        console.error(`Error submitting record ${i + 1}:`, err);
        lastError = err.message;
        addStudentStatusEl.textContent = `❌ Error on record ${i + 1}: ${err.message}`;
      }
    }

    if (successCount === submissionList.length) {
      addStudentStatusEl.textContent = `✓ Successfully added ${successCount} student(s) to All Students and sent email notification(s)!`;
      rows.forEach((r) => {
        r.firstNameInput.value = '';
        r.lastNameInput.value = '';
        r.teacherSelect.value = '';
      });
      // Refresh local roster so newly added students appear immediately
      fetchTeachersData();
    } else {
      addStudentStatusEl.textContent = `Submitted ${successCount} of ${submissionList.length} record(s).${lastError ? ` ❌ ${lastError}` : ''}`;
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
        let lastError = '';

        for (let i = 0; i < selectedStudents.length; i++) {
          statusEl.textContent = `Updating pick-up authorization for student ${i + 1} of ${selectedStudents.length}...`;

          const payload = {
            type: 'NEW_PICKUP',
            firstName: selectedStudents[i].firstName,
            lastName: selectedStudents[i].lastName,
            teacher: selectedStudents[i].teacher,
            pickupPerson: newPickupPerson
          };
          const payloadStr = JSON.stringify(payload);

          try {
            // 1. Append pickup person directly to the exact student row + sync to Firebase
            await postToSpreadsheet({
              action: 'addContact',
              client: 'classroom',
              rowIndex: selectedStudents[i].rowIndex,
              firstName: newPickupPerson,
              lastName: ''
            });

            // 2. Send email notification via Web Mail App (unchanged payload)
            await fetch(EMAIL_WEB_APP_URL, {
              method: 'POST',
              mode: 'no-cors',
              headers: { 'Content-Type': 'text/plain;charset=utf-8' },
              body: payloadStr
            });

            successCount++;
          } catch (err) {
            console.error(`Error updating pickup for student ${i + 1}:`, err);
            lastError = err.message;
            statusEl.textContent = `❌ Failed to update spreadsheet: ${err.message}`;
          }
        }

        if (successCount === selectedStudents.length) {
          statusEl.textContent = `✓ Successfully added ${newPickupPerson} to Column K and sent email notifications for ${successCount} student(s)!`;
          pickupPersonInput.value = '';
          searchResults.forEach((res) => {
            res.checkbox.checked = false;
          });
        } else {
          statusEl.textContent = `Submitted ${successCount} of ${selectedStudents.length} pick-up update(s).${lastError ? ` ❌ ${lastError}` : ''}`;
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

  // Initialize view and load roster data
  renderMenu();
  await fetchTeachersData();
}
