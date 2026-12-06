import { SHEETS_CONFIG } from '../config/sheets.config.js';
import { getSheetRows } from '../services/sheetsService.js';

export async function render(container) {
  const { spreadsheetId, tabs } = SHEETS_CONFIG.staffRoster;

  container.innerHTML = `
    <section class="module-panel">
      <h2>Student Pick Up Change</h2>
      <p>Connected to tab: <strong>${tabs.allStaff}</strong></p>
      <div id="staff-content">Ready to build UI...</div>
    </section>
  `;

  // Example of how you will fetch data once your Apps Script URL is added:
  // const staffRows = await getSheetRows(spreadsheetId, tabs.allStaff);
}
