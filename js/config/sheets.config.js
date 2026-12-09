export const SHEETS_CONFIG = {
  appsScriptEndpoint:
    'https://script.google.com/macros/s/AKfycbwuhV1WDETx0R8-MMFaBiXjEkdDCq_jsGH49ALedQuhP6ALcibfC4i9-g6hCMHdCcWu/exec',

  staffRoster: {
    appsScriptEndpoint:
      'https://script.google.com/macros/s/AKfycbzuBXmj7Ou8PMjbP298Rd4sX1qEgOBUJQRZHX46XQYVF2GfSxcNSVdKQGdKovsHCc4EHw/exec',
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
