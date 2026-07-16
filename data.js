/* ============================================================
   data.js — mock "source database" + in-memory state store
   No external API calls. Everything runs locally in the browser.
   ============================================================ */

const CURRENCY = '$';

const DEPARTMENTS = [
  { id: 'eng',  name: 'Engineering',       color: '#4C8DFF' },
  { id: 'mkt',  name: 'Marketing',         color: '#FFB020' },
  { id: 'sls',  name: 'Sales',             color: '#3FD1C0' },
  { id: 'ops',  name: 'Operations',        color: '#B980F0' },
  { id: 'rnd',  name: 'R&D',               color: '#FF7A59' },
  { id: 'csc',  name: 'Customer Success',  color: '#5CD85A' },
  { id: 'fin',  name: 'Finance',           color: '#F45B8A' },
  { id: 'hrd',  name: 'Human Resources',   color: '#66C7FF' },
];

function seededRandom(seed) {
  let s = seed;
  return function () {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

function genTrend(rand, base, points = 12) {
  const arr = [];
  let v = base * (0.75 + rand() * 0.2);
  for (let i = 0; i < points; i++) {
    v = Math.max(0, v + (rand() - 0.45) * base * 0.08);
    arr.push(Math.round(v));
  }
  return arr;
}

function buildInitialAllocations() {
  const rand = seededRandom(42);
  return DEPARTMENTS.map((dept, i) => {
    const allocated = Math.round((80000 + rand() * 220000) / 1000) * 1000;
    const utilizationRatio = 0.45 + rand() * 0.65; // some over 100%
    const utilized = Math.round(allocated * utilizationRatio);
    return {
      id: dept.id,
      department: dept.name,
      color: dept.color,
      allocated,
      utilized,
      owner: ['A. Rao', 'M. Chen', 'J. Alvarez', 'S. Patel', 'K. Novak', 'T. Brooks'][i % 6],
      lastUpdated: new Date(Date.now() - rand() * 1000 * 60 * 60 * 24 * 3).toISOString(),
      trend: genTrend(rand, allocated / 12),
      status: 'active',
    };
  });
}

const STATE = {
  theme: localStorage.getItem('dad_theme') || 'dark',
  allocations: buildInitialAllocations(),
  activityFeed: [],
  autoRefresh: true,
  refreshIntervalMs: 5000,
  lastRefreshed: new Date(),
  filters: { search: '', department: 'all' },
  totalBudget: 1450000,
  notifications: true,
};

function pushActivity(message, kind = 'info') {
  STATE.activityFeed.unshift({
    id: Date.now() + Math.random(),
    message,
    kind,
    time: new Date(),
  });
  STATE.activityFeed = STATE.activityFeed.slice(0, 40);
}

function fmtMoney(n) {
  return CURRENCY + Math.round(n).toLocaleString('en-US');
}

function fmtCompact(n) {
  if (Math.abs(n) >= 1000000) return CURRENCY + (n / 1000000).toFixed(2) + 'M';
  if (Math.abs(n) >= 1000) return CURRENCY + (n / 1000).toFixed(1) + 'K';
  return CURRENCY + Math.round(n);
}

function fmtTime(d) {
  return new Date(d).toLocaleTimeString('en-US', { hour12: true, hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function fmtDate(d) {
  return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function utilizationPct(row) {
  return row.allocated > 0 ? (row.utilized / row.allocated) * 100 : 0;
}

/* Simulates a "live database write" mutating a random subset of records.
   This is the hook a real deployment would replace with a socket / polling
   call to Power BI's push dataset or a database change-feed. */
function simulateSourceChange() {
  const rand = Math.random;
  const touched = [];
  STATE.allocations.forEach((row) => {
    if (rand() < 0.55) {
      const delta = (rand() - 0.42) * row.allocated * 0.035;
      row.utilized = Math.max(0, Math.round(row.utilized + delta));
      row.trend.push(row.utilized);
      row.trend.shift();
      row.lastUpdated = new Date().toISOString();
      touched.push(row);
    }
  });
  STATE.lastRefreshed = new Date();
  return touched;
}

function addAllocation({ department, allocated, utilized, owner }) {
  const existing = DEPARTMENTS.find((d) => d.name === department);
  const color = existing ? existing.color : '#8B96A7';
  const row = {
    id: 'row_' + Date.now(),
    department,
    color,
    allocated: Number(allocated),
    utilized: Number(utilized) || 0,
    owner: owner || 'Unassigned',
    lastUpdated: new Date().toISOString(),
    trend: genTrend(seededRandom(Date.now() % 1000), Number(allocated) / 12),
    status: 'active',
  };
  STATE.allocations.unshift(row);
  pushActivity(`New allocation record added for ${department}`, 'success');
  return row;
}

function updateAllocation(id, patch) {
  const row = STATE.allocations.find((r) => r.id === id);
  if (!row) return null;
  Object.assign(row, patch, { lastUpdated: new Date().toISOString() });
  pushActivity(`${row.department} allocation edited manually`, 'info');
  return row;
}

function deleteAllocation(id) {
  const row = STATE.allocations.find((r) => r.id === id);
  STATE.allocations = STATE.allocations.filter((r) => r.id !== id);
  if (row) pushActivity(`${row.department} record removed`, 'warn');
}

function resetData() {
  STATE.allocations = buildInitialAllocations();
  STATE.activityFeed = [];
  pushActivity('Dataset reset to baseline snapshot', 'info');
}
