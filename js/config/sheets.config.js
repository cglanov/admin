export const SHEETS_CONFIG = {
  // Paste your deployed Google Apps Script Web App URL here when ready to connect
  appsScriptEndpoint: 'YOUR_GOOGLE_APPS_SCRIPT_WEB_APP_URL',

  staffRoster: {
    spreadsheetId: '1vo787wUtjZdUgh8vtmejUJp8nWkFA9niuhU6L2tKePk',
    tabs: {
      allStaff: 'all staff',
      roster: 'Roster'
    }
  },
  dismissal: {
    spreadsheetId: '1PIH1cglK98N8aOY75hWEfnrKSq2cCDYNiDZWVgTEfas',
    tabs: {
      buses: 'Buses',
      busLog: 'Bus Log',
      allStudents: 'All Students',
      forCafe: 'For Cafe'
    }
  },
  calendar: {
    spreadsheetId: '1fZphDSFRd6fS6HdbgSl7atIL5wp1S4M-FygllCWfV7E',
    tabs: {
      default: 'Sheet1' // Update if your Calendar tab has a custom name
    }
  }
};
