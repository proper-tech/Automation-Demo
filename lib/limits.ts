// Maximum lengths (in characters) for every text input in the app.
// Used twice: as maxLength on the form inputs (so people can't type past it),
// and on the server when saving (so a hand-crafted request can't either).
export const LIMITS = {
  // Account
  agentName: 20,
  email: 100,
  passwordMin: 8,
  passwordMax: 15,
  phone: 20,
  agency: 60,

  // Listings
  title: 150,
  district: 50,
  address: 200,
  floor: 10,
  areaSqm: 8,
  yearBuilt: 4,
  price: 15,
  description: 5000,

  // Clients
  clientName: 40,
  budget: 15,
  rooms: 2,
  clientNote: 2000,

  // Viewings
  viewingNote: 1000,
  feedback: 1000,

  // Facebook post screen
  postMessage: 5000,
  link: 2000,
  token: 2000,

  // Facebook groups for sharing
  groupName: 80,
  groupsPerAgent: 50,

  // Nearby listings an agent compares with
  comparablePlace: 80,
  comparablesPerListing: 20,

  // To-do list and monthly goal
  task: 200,
  openTasks: 200,
  goalCount: 3,

  // Search boxes and small numeric fields
  search: 60,
  commissionPct: 5,
} as const;
