/* ============================================================
   app.js — wires up UI: navigation, theme, table, modal,
   filters, export, auto-refresh loop, toasts, settings.
   ============================================================ */

let refreshTimer = null;
let editingId = null;

/* ---------------- THEME ---------------- */
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  STATE.theme = theme;
  localStorage.setItem('dad_theme', theme);
  const icon = document.getElementById('themeIcon');
  const label = document.getElementById('themeLabel');
  if (icon) icon.textContent = theme === 'dark' ? '☾' : '☀';
  if (label) label.textContent = theme === 'dark' ? 'Dark' : 'Light';
  if (typeof restyleChartsForTheme === 'function' && barChart) restyleChartsForTheme();
}

function toggleTheme() {
  applyTheme(STATE.theme === 'dark' ? 'light' : 'dark');
}

/* ---------------- NAVIGATION ---------------- */
function switchSection(sectionId) {
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.section === sectionId);
  });
  document.querySelectorAll('.section').forEach((sec) => {
    sec.classList.toggle('active', sec.id === sectionId);
  });
  document.getElementById('sidebar').classList.remove('open');
  if (sectionId === 'ai') renderAIInsights();
  if (sectionId === 'departments') renderDepartmentCards();
}

/* ---------------- KPIs ---------------- */
function renderKPIs() {
  const rows = STATE.allocations;
  const totalAllocated = rows.reduce((s, r) => s + r.allocated, 0);
  const totalUtilized = rows.reduce((s, r) => s + r.utilized, 0);
  const overCount = rows.filter((r) => utilizationPct(r) >= 100).length;
  const pct = totalAllocated > 0 ? (totalUtilized / totalAllocated) * 100 : 0;

  document.getElementById('kpiAllocated').textContent = fmtCompact(totalAllocated);
  document.getElementById('kpiUtilized').textContent = fmtCompact(totalUtilized);
  document.getElementById('kpiVariance').textContent = fmtCompact(totalAllocated - totalUtilized);
  document.getElementById('kpiOverBudget').textContent = overCount;
  renderGauge(pct);
}

/* ---------------- TABLE ---------------- */
function renderTable() {
  const tbody = document.getElementById('allocationTableBody');
  const rows = getFilteredAllocations();
  tbody.innerHTML = '';

  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="empty-row">No allocations match the current filters. Try clearing search or department filter.</td></tr>`;
    return;
  }

  rows.forEach((row) => {
    const pct = utilizationPct(row);
    const statusClass = pct >= 100 ? 'status-critical' : pct >= 90 ? 'status-warn' : 'status-ok';
    const statusText = pct >= 100 ? 'Over budget' : pct >= 90 ? 'Near limit' : 'Healthy';
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><span class="dept-dot" style="background:${row.color}"></span>${row.department}</td>
      <td class="mono">${fmtMoney(row.allocated)}</td>
      <td class="mono">${fmtMoney(row.utilized)}</td>
      <td>
        <div class="mini-bar"><div class="mini-bar-fill ${statusClass}" style="width:${Math.min(100, pct)}%"></div></div>
        <span class="mono mini-bar-label">${pct.toFixed(1)}%</span>
      </td>
      <td>${row.owner}</td>
      <td><span class="pill ${statusClass}">${statusText}</span></td>
      <td class="row-actions">
        <button class="icon-btn" title="Edit" data-action="edit" data-id="${row.id}">✎</button>
        <button class="icon-btn danger" title="Delete" data-action="delete" data-id="${row.id}">🗑</button>
      </td>
    `;
    tbody.appendChild(tr);
  });

  document.getElementById('rowCount').textContent = `${rows.length} record${rows.length === 1 ? '' : 's'}`;
}

function handleTableClick(e) {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const id = btn.dataset.id;
  if (btn.dataset.action === 'edit') openModal(id);
  if (btn.dataset.action === 'delete') {
    const row = STATE.allocations.find((r) => r.id === id);
    if (row && confirm(`Remove the allocation record for ${row.department}?`)) {
      deleteAllocation(id);
      renderAll();
      showToast(`${row.department} record removed`, 'warn');
    }
  }
}

/* ---------------- DEPARTMENT CARDS ---------------- */
function renderDepartmentCards() {
  const grid = document.getElementById('departmentGrid');
  grid.innerHTML = '';
  STATE.allocations.forEach((row) => {
    const pct = utilizationPct(row);
    const card = document.createElement('div');
    card.className = 'dept-card';
    card.style.setProperty('--dept-color', row.color);
    card.innerHTML = `
      <div class="dept-card-head">
        <span class="dept-dot lg" style="background:${row.color}"></span>
        <div>
          <h4>${row.department}</h4>
          <span class="text-dim">Owner: ${row.owner}</span>
        </div>
      </div>
      <div class="dept-card-stats">
        <div><span class="text-dim">Allocated</span><strong class="mono">${fmtMoney(row.allocated)}</strong></div>
        <div><span class="text-dim">Utilized</span><strong class="mono">${fmtMoney(row.utilized)}</strong></div>
      </div>
      <div class="mini-bar lg"><div class="mini-bar-fill ${pct >= 100 ? 'status-critical' : pct >= 90 ? 'status-warn' : 'status-ok'}" style="width:${Math.min(100, pct)}%"></div></div>
      <div class="dept-card-foot">
        <span class="mono">${pct.toFixed(1)}% used</span>
        <span class="text-dim">Updated ${fmtTime(row.lastUpdated)}</span>
      </div>
    `;
    grid.appendChild(card);
  });
}

/* ---------------- AI INSIGHTS ---------------- */
function renderAIInsights() {
  const container = document.getElementById('aiInsightsList');
  container.innerHTML = `<div class="ai-generating">Analyzing allocation records on-device…</div>`;
  // small artificial delay purely for perceived "thinking" — no network call
  setTimeout(() => {
    const insights = generateInsights(STATE.allocations);
    container.innerHTML = '';
    insights.forEach((ins) => {
      const card = document.createElement('div');
      card.className = `ai-card ai-${ins.type}`;
      card.innerHTML = `
        <div class="ai-card-icon">${ins.icon}</div>
        <div>
          <h4>${ins.title}</h4>
          <p>${ins.detail}</p>
        </div>
      `;
      container.appendChild(card);
    });
    document.getElementById('aiLastRun').textContent = `Last analyzed ${fmtTime(new Date())}`;
  }, 450);
}

/* ---------------- TICKER ---------------- */
function renderTicker() {
  const ticker = document.getElementById('tickerTrack');
  const items = STATE.allocations.map((r) => {
    const pct = utilizationPct(r);
    const arrow = pct >= 100 ? '▲' : pct <= 55 ? '▼' : '▬';
    const cls = pct >= 100 ? 'up' : pct <= 55 ? 'down' : 'flat';
    return `<span class="ticker-item"><strong>${r.department}</strong> ${fmtCompact(r.utilized)} <span class="ticker-${cls}">${arrow} ${pct.toFixed(1)}%</span></span>`;
  });
  ticker.innerHTML = items.join('') + items.join(''); // duplicate for seamless loop
}

/* ---------------- ACTIVITY FEED ---------------- */
function renderActivity() {
  const list = document.getElementById('activityFeed');
  if (!STATE.activityFeed.length) {
    list.innerHTML = `<li class="text-dim">No activity yet. Changes will appear here as they happen.</li>`;
    return;
  }
  list.innerHTML = STATE.activityFeed
    .slice(0, 8)
    .map((a) => `<li class="activity-${a.kind}"><span class="dot"></span>${a.message} <time>${fmtTime(a.time)}</time></li>`)
    .join('');
}

/* ---------------- MODAL ---------------- */
function openModal(id = null) {
  editingId = id;
  const modal = document.getElementById('modal');
  const title = document.getElementById('modalTitle');
  const form = document.getElementById('allocationForm');
  form.reset();

  const deptSelect = document.getElementById('fieldDepartment');
  deptSelect.innerHTML = DEPARTMENTS.map((d) => `<option value="${d.name}">${d.name}</option>`).join('');

  if (id) {
    const row = STATE.allocations.find((r) => r.id === id);
    title.textContent = 'Edit Allocation';
    document.getElementById('fieldDepartment').value = row.department;
    document.getElementById('fieldAllocated').value = row.allocated;
    document.getElementById('fieldUtilized').value = row.utilized;
    document.getElementById('fieldOwner').value = row.owner;
  } else {
    title.textContent = 'Add Allocation';
    document.getElementById('fieldUtilized').value = 0;
  }

  modal.classList.add('open');
  document.getElementById('modalOverlay').classList.add('open');
  document.getElementById('fieldDepartment').focus();
}

function closeModal() {
  document.getElementById('modal').classList.remove('open');
  document.getElementById('modalOverlay').classList.remove('open');
  editingId = null;
}

function handleFormSubmit(e) {
  e.preventDefault();
  const department = document.getElementById('fieldDepartment').value;
  const allocated = parseFloat(document.getElementById('fieldAllocated').value);
  const utilized = parseFloat(document.getElementById('fieldUtilized').value) || 0;
  const owner = document.getElementById('fieldOwner').value.trim() || 'Unassigned';

  if (!department || !allocated || allocated <= 0) {
    showToast('Enter a department and a positive allocated amount.', 'critical');
    return;
  }

  if (editingId) {
    updateAllocation(editingId, { department, allocated, utilized, owner });
    showToast(`${department} allocation updated`, 'success');
  } else {
    addAllocation({ department, allocated, utilized, owner });
    showToast(`${department} allocation added`, 'success');
  }

  closeModal();
  renderAll();
}

/* ---------------- FILTERS ---------------- */
function populateDepartmentFilter() {
  const select = document.getElementById('filterDepartment');
  select.innerHTML = '<option value="all">All departments</option>' + DEPARTMENTS.map((d) => `<option value="${d.name}">${d.name}</option>`).join('');
}

function handleSearch(e) {
  STATE.filters.search = e.target.value;
  renderTable();
  updateCharts();
}

function handleDepartmentFilter(e) {
  STATE.filters.department = e.target.value;
  renderTable();
  updateCharts();
}

/* ---------------- EXPORT ---------------- */
function exportCSV() {
  const rows = getFilteredAllocations();
  const header = ['Department', 'Allocated', 'Utilized', 'Utilization %', 'Owner', 'Last Updated'];
  const lines = rows.map((r) => [
    r.department,
    r.allocated,
    r.utilized,
    utilizationPct(r).toFixed(1),
    r.owner,
    fmtDate(r.lastUpdated),
  ].join(','));
  const csv = [header.join(','), ...lines].join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `allocation-export-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast('CSV export downloaded', 'success');
  pushActivity('Allocation data exported to CSV', 'info');
}

/* ---------------- TOASTS ---------------- */
function showToast(message, kind = 'info') {
  const wrap = document.getElementById('toastWrap');
  const toast = document.createElement('div');
  toast.className = `toast toast-${kind}`;
  toast.textContent = message;
  wrap.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('show'));
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

/* ---------------- AUTO REFRESH ---------------- */
function startAutoRefresh() {
  stopAutoRefresh();
  refreshTimer = setInterval(() => {
    const touched = simulateSourceChange();
    touched.forEach((row) => {
      const pct = utilizationPct(row);
      if (pct >= 100) pushActivity(`${row.department} crossed 100% utilization`, 'critical');
    });
    renderAll(true);
  }, STATE.refreshIntervalMs);
  STATE.autoRefresh = true;
  updateRefreshUI();
}

function stopAutoRefresh() {
  if (refreshTimer) clearInterval(refreshTimer);
  refreshTimer = null;
  STATE.autoRefresh = false;
  updateRefreshUI();
}

function toggleAutoRefresh() {
  if (STATE.autoRefresh) {
    stopAutoRefresh();
    showToast('Auto-refresh paused', 'info');
  } else {
    startAutoRefresh();
    showToast('Auto-refresh resumed', 'success');
  }
}

function manualRefresh() {
  simulateSourceChange();
  renderAll(true);
  showToast('Data refreshed from source', 'success');
}

function updateRefreshUI() {
  const dot = document.getElementById('liveDot');
  const btn = document.getElementById('toggleRefreshBtn');
  dot.classList.toggle('live', STATE.autoRefresh);
  btn.textContent = STATE.autoRefresh ? '⏸ Pause live sync' : '▶ Resume live sync';
  document.getElementById('lastSync').textContent = `Synced ${fmtTime(STATE.lastRefreshed)}`;
}

/* ---------------- SETTINGS ---------------- */
function initSettings() {
  const slider = document.getElementById('refreshIntervalSlider');
  const sliderLabel = document.getElementById('refreshIntervalLabel');
  slider.value = STATE.refreshIntervalMs / 1000;
  sliderLabel.textContent = `${slider.value}s`;
  slider.addEventListener('input', () => {
    sliderLabel.textContent = `${slider.value}s`;
    STATE.refreshIntervalMs = Number(slider.value) * 1000;
    if (STATE.autoRefresh) startAutoRefresh();
  });

  document.getElementById('notifyToggle').checked = STATE.notifications;
  document.getElementById('notifyToggle').addEventListener('change', (e) => {
    STATE.notifications = e.target.checked;
    showToast(`Notifications ${STATE.notifications ? 'enabled' : 'disabled'}`, 'info');
  });

  document.getElementById('resetDataBtn').addEventListener('click', () => {
    if (confirm('Reset all allocation data back to the original baseline snapshot?')) {
      resetData();
      renderAll();
      showToast('Data reset to baseline', 'success');
    }
  });
}

/* ---------------- MASTER RENDER ---------------- */
function renderAll(fromRefresh = false) {
  renderKPIs();
  renderTable();
  renderTicker();
  renderActivity();
  updateCharts();
  updateRefreshUI();
  if (document.getElementById('departments').classList.contains('active')) renderDepartmentCards();
  if (fromRefresh) {
    const dot = document.getElementById('liveDot');
    dot.classList.remove('pulse-once');
    void dot.offsetWidth;
    dot.classList.add('pulse-once');
  }
}

/* ---------------- INIT ---------------- */
document.addEventListener('DOMContentLoaded', () => {
  applyTheme(STATE.theme);
  populateDepartmentFilter();
  initSettings();

  // Chart rendering is wrapped separately: if the charting library fails to
  // load or a canvas fails to init, the rest of the dashboard (KPIs, table,
  // buttons, AI insights, auto-refresh) must still work.
  try {
    if (typeof Chart === 'undefined') throw new Error('Chart.js did not load');
    initCharts();
  } catch (err) {
    console.error('Chart rendering disabled:', err);
    document.querySelectorAll('.chart-box').forEach((box) => {
      box.innerHTML = '<div class="chart-fallback">Chart library unavailable — data is still live in the table and KPIs.</div>';
    });
  }

  renderAll();
  renderAIInsights();
  startAutoRefresh();

  document.getElementById('themeToggle').addEventListener('click', toggleTheme);
  document.getElementById('menuToggle').addEventListener('click', () => document.getElementById('sidebar').classList.toggle('open'));
  document.querySelectorAll('.nav-item').forEach((btn) => btn.addEventListener('click', () => switchSection(btn.dataset.section)));

  document.getElementById('addAllocationBtn').addEventListener('click', () => openModal());
  document.getElementById('addAllocationBtn2').addEventListener('click', () => openModal());
  document.getElementById('modalClose').addEventListener('click', closeModal);
  document.getElementById('modalCancel').addEventListener('click', closeModal);
  document.getElementById('modalOverlay').addEventListener('click', (e) => { if (e.target.id === 'modalOverlay') closeModal(); });
  document.getElementById('allocationForm').addEventListener('submit', handleFormSubmit);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

  document.getElementById('allocationTableBody').addEventListener('click', handleTableClick);
  document.getElementById('searchInput').addEventListener('input', handleSearch);
  document.getElementById('filterDepartment').addEventListener('change', handleDepartmentFilter);
  document.getElementById('exportBtn').addEventListener('click', exportCSV);

  document.getElementById('toggleRefreshBtn').addEventListener('click', toggleAutoRefresh);
  document.getElementById('manualRefreshBtn').addEventListener('click', manualRefresh);

  document.getElementById('generateInsightsBtn').addEventListener('click', renderAIInsights);
});
