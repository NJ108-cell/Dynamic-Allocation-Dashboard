/* ============================================================
   charts.js — Chart.js rendering + live update helpers
   ============================================================ */

let barChart, trendChart, donutChart;

function themeColors() {
  const dark = document.documentElement.getAttribute('data-theme') === 'dark';
  return {
    grid: dark ? 'rgba(231,236,243,0.08)' : 'rgba(27,35,48,0.08)',
    text: dark ? '#8B96A7' : '#5B6472',
    font: "'JetBrains Mono', monospace",
  };
}

function getFilteredAllocations() {
  const { search, department } = STATE.filters;
  return STATE.allocations.filter((r) => {
    const matchesDept = department === 'all' || r.department === department;
    const matchesSearch = !search || r.department.toLowerCase().includes(search.toLowerCase()) || r.owner.toLowerCase().includes(search.toLowerCase());
    return matchesDept && matchesSearch;
  });
}

function initCharts() {
  const tc = themeColors();
  const rows = getFilteredAllocations();

  Chart.defaults.font.family = "'Inter', sans-serif";

  const barCtx = document.getElementById('barChart').getContext('2d');
  barChart = new Chart(barCtx, {
    type: 'bar',
    data: {
      labels: rows.map((r) => r.department),
      datasets: [
        { label: 'Allocated', data: rows.map((r) => r.allocated), backgroundColor: 'rgba(76,141,255,0.35)', borderColor: '#4C8DFF', borderWidth: 1.5, borderRadius: 4 },
        { label: 'Utilized', data: rows.map((r) => r.utilized), backgroundColor: rows.map((r) => (utilizationPct(r) >= 100 ? 'rgba(255,92,92,0.75)' : 'rgba(63,209,192,0.75)')), borderRadius: 4 },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 500 },
      plugins: {
        legend: { labels: { color: tc.text, font: { family: tc.font, size: 11 } } },
        tooltip: { callbacks: { label: (ctx) => `${ctx.dataset.label}: ${fmtMoney(ctx.raw)}` } },
      },
      scales: {
        x: { ticks: { color: tc.text, font: { size: 10 } }, grid: { display: false } },
        y: { ticks: { color: tc.text, callback: (v) => fmtCompact(v), font: { family: tc.font, size: 10 } }, grid: { color: tc.grid } },
      },
    },
  });

  const trendCtx = document.getElementById('trendChart').getContext('2d');
  const aggregateTrend = Array.from({ length: 12 }, (_, i) =>
    STATE.allocations.reduce((sum, r) => sum + (r.trend[i] || 0), 0)
  );
  trendChart = new Chart(trendCtx, {
    type: 'line',
    data: {
      labels: aggregateTrend.map((_, i) => `P${i + 1}`),
      datasets: [{
        label: 'Total Utilized',
        data: aggregateTrend,
        borderColor: '#FFB020',
        backgroundColor: 'rgba(255,176,32,0.12)',
        fill: true,
        tension: 0.35,
        pointRadius: 2,
        pointBackgroundColor: '#FFB020',
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 400 },
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: (ctx) => fmtMoney(ctx.raw) } } },
      scales: {
        x: { ticks: { color: tc.text, font: { size: 10 } }, grid: { display: false } },
        y: { ticks: { color: tc.text, callback: (v) => fmtCompact(v), font: { family: tc.font, size: 10 } }, grid: { color: tc.grid } },
      },
    },
  });

  const donutCtx = document.getElementById('donutChart').getContext('2d');
  donutChart = new Chart(donutCtx, {
    type: 'doughnut',
    data: {
      labels: rows.map((r) => r.department),
      datasets: [{ data: rows.map((r) => r.allocated), backgroundColor: rows.map((r) => r.color), borderWidth: 0, hoverOffset: 6 }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '68%',
      animation: { duration: 500 },
      plugins: {
        legend: { position: 'bottom', labels: { color: tc.text, boxWidth: 10, font: { size: 10 } } },
        tooltip: { callbacks: { label: (ctx) => `${ctx.label}: ${fmtMoney(ctx.raw)}` } },
      },
    },
  });
}

function updateCharts() {
  const rows = getFilteredAllocations();

  barChart.data.labels = rows.map((r) => r.department);
  barChart.data.datasets[0].data = rows.map((r) => r.allocated);
  barChart.data.datasets[1].data = rows.map((r) => r.utilized);
  barChart.data.datasets[1].backgroundColor = rows.map((r) => (utilizationPct(r) >= 100 ? 'rgba(255,92,92,0.75)' : 'rgba(63,209,192,0.75)'));
  barChart.update();

  const aggregateTrend = Array.from({ length: 12 }, (_, i) =>
    STATE.allocations.reduce((sum, r) => sum + (r.trend[i] || 0), 0)
  );
  trendChart.data.datasets[0].data = aggregateTrend;
  trendChart.update();

  donutChart.data.labels = rows.map((r) => r.department);
  donutChart.data.datasets[0].data = rows.map((r) => r.allocated);
  donutChart.data.datasets[0].backgroundColor = rows.map((r) => r.color);
  donutChart.update();
}

function restyleChartsForTheme() {
  const tc = themeColors();
  [barChart, trendChart, donutChart].forEach((chart) => {
    if (!chart || !chart.options) return;
    const legend = chart.options.plugins && chart.options.plugins.legend;
    if (legend && legend.labels) legend.labels.color = tc.text;
    if (chart.options.scales) {
      Object.values(chart.options.scales).forEach((scale) => {
        if (scale.ticks) scale.ticks.color = tc.text;
        if (scale.grid) scale.grid.color = tc.grid;
      });
    }
    chart.update();
  });
}

/* ---- Radial gauge (hand-built SVG, not Chart.js) ---- */
function renderGauge(pct) {
  const clamped = Math.max(0, Math.min(130, pct));
  const circumference = 2 * Math.PI * 70;
  const offset = circumference * (1 - Math.min(clamped, 100) / 100);
  const arc = document.getElementById('gaugeArc');
  const overArc = document.getElementById('gaugeOverArc');
  if (!arc) return;
  arc.style.strokeDasharray = `${circumference}`;
  arc.style.strokeDashoffset = `${offset}`;
  arc.setAttribute('stroke', pct >= 100 ? '#FF5C5C' : pct >= 90 ? '#FFB020' : '#3FD1C0');

  if (overArc) {
    const overPct = Math.max(0, Math.min(30, clamped - 100));
    const overOffset = circumference * (1 - overPct / 100);
    overArc.style.strokeDasharray = `${circumference}`;
    overArc.style.strokeDashoffset = pct > 100 ? `${overOffset}` : `${circumference}`;
  }

  const label = document.getElementById('gaugeValue');
  if (label) label.textContent = pct.toFixed(1) + '%';
}
