// ============================================================
// PR Dashboard — Dashboard Page Logic
// Author: Ajaykumar K
// ============================================================

let healthChart = null;
let topChart    = null;
let criticalChart = null;
let trendChart  = null;
let mhHealthChart = null;
let nonMhHealthChart = null;

// Draws the count + label at the donut's true ring centre (on-canvas, so it
// stays centred regardless of legend wrapping) and recomputes the total from
// only the *visible* segments — so toggling a legend item updates the number.
const donutCenterText = {
  id: 'donutCenterText',
  afterDraw(chart, args, opts) {
    const meta = chart.getDatasetMeta(0);
    if (!meta || !meta.data || !meta.data.length) return;
    const arc = meta.data[0];                 // all arcs share the donut centre
    const cx = arc.x, cy = arc.y;
    let total = 0;
    chart.data.datasets[0].data.forEach((v, i) => {
      if (chart.getDataVisibility(i)) total += (Number(v) || 0);
    });
    const ctx = chart.ctx;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = cssVar('--text-1') || '#1a2233';
    ctx.font = '700 28px Inter, system-ui, sans-serif';
    ctx.fillText(String(total), cx, cy - 6);
    ctx.fillStyle = cssVar('--text-3') || '#8a93a6';
    ctx.font = '600 10px Inter, system-ui, sans-serif';
    ctx.fillText((opts && opts.label ? opts.label : 'PROJECTS'), cx, cy + 15);
    ctx.restore();
  }
};

let sortCol = 'pct';
let sortDir = 'desc';
let currentPage = 1;
const PAGE_SIZE  = 8;
let filteredRows = [];

// ── Bootstrap ─────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  applyChartDefaults();
  initSidebar();
  initNavIndicator();
  initPageTransitions();
  document.getElementById('topbarDate').textContent = todayStr();

  // Show skeleton loading placeholders
  document.getElementById('kpiGrid').innerHTML = Array.from({length: 4}, (_, i) => `
    <div class="skeleton-card" style="animation-delay:${i * 0.08}s">
      <div style="display:flex;justify-content:space-between;margin-bottom:16px">
        <div class="skeleton-circle shimmer"></div>
        <div class="skeleton-line shimmer" style="width:60px;height:20px;margin:0"></div>
      </div>
      <div class="skeleton-line lg shimmer"></div>
      <div class="skeleton-line w-40 shimmer"></div>
      <div class="skeleton-line w-60 shimmer" style="margin-bottom:0"></div>
    </div>
  `).join('');

  // Simulate async load (gives skeleton time to show)
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      renderAll();
    });
  });

  document.addEventListener('themechange', () => {
    const rows = enrichProjects(DB.getProjects());
    renderCharts(rows);
  });
  const statusFilter = document.getElementById('statusFilter');
  if (statusFilter) statusFilter.addEventListener('change', () => { currentPage=1; renderTable(); });
  const healthFilter = document.getElementById('healthFilter');
  if (healthFilter) healthFilter.addEventListener('change', () => { currentPage=1; renderTable(); });
  const searchInput = document.getElementById('searchInput');
  if (searchInput) searchInput.addEventListener('input', () => { currentPage=1; renderTable(); });


  document.querySelectorAll('[data-close]').forEach(btn =>
    btn.addEventListener('click', () => closeModal(btn.dataset.close))
  );
  document.querySelectorAll('.modal-overlay').forEach(m =>
    m.addEventListener('click', e => { if (e.target === m) closeModal(m.id); })
  );

  document.getElementById('btnNewProject').addEventListener('click', openNewModal);
  document.getElementById('btnSaveNew').addEventListener('click', saveNewProject);
  document.getElementById('btnSaveEdit').addEventListener('click', saveEditProject);

  document.querySelectorAll('.data-table th[data-sort]').forEach(th =>
    th.addEventListener('click', () => {
      const col = th.dataset.sort;
      sortDir = sortCol === col ? (sortDir === 'asc' ? 'desc' : 'asc') : 'desc';
      sortCol = col;
      document.querySelectorAll('.data-table th').forEach(h => h.classList.remove('sorted'));
      th.classList.add('sorted');
      renderTable();
    })
  );

  // navProjects now links directly to projects.html (standard <a> href, no JS needed)
});

// ── Render Everything ─────────────────────────────────────
function renderAll() {
  const all    = DB.getProjects();
  const rows   = enrichProjects(all);
  const active = rows.filter(r => r.status === 'active');
  renderKPIs(rows, active);
  renderCharts(rows);   // charts show aggregate across all projects
  renderTable();        // table shows active only
}

// ── Enrich projects with computed cost data ───────────────
function enrichProjects(projects) {
  return projects.map(p => {
    const costs = DB.getProjectCosts(p.id);
    const pct   = p.budget > 0 ? (costs.total / p.budget) * 100 : 0;
    const timePct = getTimeElapsedPct(p.startDate, p.revisedDate || p.endDate);
    let daysRemaining = -999999;
    const targetDate = p.revisedDate || p.endDate;
    if (targetDate) {
      const [y, m, d] = targetDate.split('-');
      const endD = new Date(y, m - 1, d);
      const now = new Date();
      now.setHours(0, 0, 0, 0);
      daysRemaining = Math.round((endD.getTime() - now.getTime()) / 86400000);
    }
    return { ...p, ...costs, ...getMhConsumption(p), ...getNonMhConsumption(p), pct: Math.round(pct * 10) / 10, health: getHealth(timePct, daysRemaining), timePct, daysRemaining };
  });
}

// ── KPI Cards ─────────────────────────────────────────────
function renderKPIs(rows, active) {
  const totBudget  = active.reduce((s,r) => s + (r.budget||0), 0);
  const totSpent   = active.reduce((s,r) => s + (r.total||0), 0);
  const totRemain  = totBudget - totSpent;
  const overallPct = totBudget > 0 ? (totSpent/totBudget)*100 : 0;
  const avgTimePct = active.length ? active.reduce((s,r) => s + getTimeElapsedPct(r.startDate, r.revisedDate || r.endDate), 0) / active.length : 0;
  const h = getHealth(avgTimePct);
  const allCount   = rows.length;

  const kpis = [
    {
      icon:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z"/></svg>`,
      iconBg:'background:var(--brand-50);color:var(--brand)',
      rawVal: active.length,
      label:'Active Projects',
      sub:`${allCount} total across all statuses`,
      trend:'same', trendLbl:`${allCount} total`
    },
    {
      icon:`<span style="font-weight:600;font-size:20px;font-family:Arial;line-height:1">₹</span>`,
      iconBg:'background:var(--accent-50);color:var(--accent)',
      rawVal: totBudget, compact: true,
      label:'Active Budget',
      sub:`Across ${active.length} active projects`,
      trend:'same', trendLbl:'Active only'
    },
    {
      icon:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M7 15h0M2 9h20"/></svg>`,
      iconBg:`background:var(--orange-50);color:var(--orange)`,
      rawVal: totSpent, compact: true,
      label:'Total Spent',
      sub:`Man-hrs + other expenses`,
      trend: overallPct > 80 ? 'down' : overallPct > 60 ? 'same' : 'up',
      trendLbl:`${fmt.pct(overallPct)} used`
    },
    {
      icon:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
      iconBg:'background:var(--green-50);color:var(--green)',
      rawVal: totRemain, compact: true,
      label:'Remaining Budget',
      sub:`${fmt.pct(100 - overallPct)} of total unspent`,
      trend:'up', trendLbl:`${fmt.pct(100-overallPct)} left`
    }
  ];

  document.getElementById('kpiGrid').innerHTML = kpis.map((k, i) => `
    <div class="card kpi-card delay-${i + 1} animate-entrance">
      <div class="kpi-header">
        <div class="kpi-icon" style="${k.iconBg}">${k.icon}</div>
        <span class="kpi-trend ${k.trend}">${k.trendLbl}</span>
      </div>
      <div class="kpi-value animate-num" data-target="${k.rawVal}" ${k.compact ? 'data-currency-compact="true"' : ''}>0</div>
      <div class="kpi-label">${k.label}</div>
      <div class="kpi-sub">${k.sub}</div>
    </div>
  `).join('');

  document.querySelectorAll('#kpiGrid .animate-num').forEach(el => {
    animateValue(el, 0, parseFloat(el.dataset.target), 1200);
  });
}

// ── Charts ────────────────────────────────────────────────
function renderCharts(rows) {
  renderMhBurn(rows);
  renderNonMhBurn(rows);
  renderHealthDonut(rows);
  renderTopProjects(rows);
  renderCriticalChart(rows);
  renderMonthlyTrend();
}

// ── Man-Hours Burn vs Budget (highest-priority delivery metric) ──
function renderMhBurn(rows) {
  // Only projects with a man-hours budget participate in this view.
  const tracked = rows.filter(r => r.budgetedHours > 0);
  const green  = tracked.filter(r => r.mhHealth.cls === 'green').length;
  const orange = tracked.filter(r => r.mhHealth.cls === 'orange').length;
  const red    = tracked.filter(r => r.mhHealth.cls === 'red').length;
  const bc = brandColors();

  const canvas = document.getElementById('mhHealthChart');
  if (canvas) {
    const ctx = canvas.getContext('2d');
    if (mhHealthChart) mhHealthChart.destroy();
    mhHealthChart = new Chart(ctx, {
      type: 'doughnut',
      plugins: [donutCenterText],
      data: {
        labels: ['Healthy (≤60%)', 'Caution (61–80%)', 'Over-burn (81%+)'],
        datasets: [{
          data: [green, orange, red],
          backgroundColor: [bc.green, bc.orange, bc.red],
          borderColor: cssVar('--surface'), hoverOffset: 6, borderWidth: 2
        }]
      },
      options: {
        cutout: '74%', responsive: true, maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { padding:14, boxWidth:10, boxHeight:10, usePointStyle:true, pointStyle:'circle' } },
          tooltip: { callbacks: { label: c => ` ${c.label}: ${c.raw} project${c.raw !== 1 ? 's' : ''}` } }
        }
      }
    });
  }

  // Per-project bars, sorted by % of budgeted man-hours consumed (worst first).
  const wrap = document.getElementById('mhBarsWrap');
  if (!wrap) return;
  if (!tracked.length) {
    wrap.innerHTML = `<div style="padding:40px 0;text-align:center;color:var(--text-3);font-size:13px;font-style:italic;">No projects have budgeted man-hours set.</div>`;
    return;
  }
  const sorted = [...tracked].sort((a, b) => b.mhPct - a.mhPct);
  wrap.innerHTML = sorted.map((p, i) => {
    const c = p.mhHealth.color;
    const over = p.remainingHours < 0;
    return `
      <div class="custom-bar-item" style="animation-delay:${i * 0.04}s" onclick="openProject('${p.id}')">
        <div class="custom-bar-header">
          <div class="custom-bar-label" style="display:flex;align-items:center;gap:8px">
            ${p.id} <span style="font-weight:400;color:var(--text-3);font-size:12px">${p.name}</span>
          </div>
          <div class="custom-bar-value" style="color:${c}">
            <strong>${fmt.pct(p.mhPct)}</strong> · ${fmt.num(p.consumedHours)}/${fmt.num(p.budgetedHours)} hrs
            ${over ? `· ${fmt.num(Math.abs(p.remainingHours))} over` : ''}
          </div>
        </div>
        <div class="custom-bar-track">
          <div class="custom-bar-fill" style="width:${Math.min(100, p.mhPct)}%; background:linear-gradient(90deg, ${c}, ${c}dd);"></div>
        </div>
      </div>`;
  }).join('');
}

// ── Non-Man-Hours Burn vs Budget (expense budget delivery metric) ──
function renderNonMhBurn(rows) {
  // Only projects with a non-man-hours (expense) budget participate.
  const tracked = rows.filter(r => r.budgetedNonMh > 0);
  const green  = tracked.filter(r => r.nonMhHealth.cls === 'green').length;
  const orange = tracked.filter(r => r.nonMhHealth.cls === 'orange').length;
  const red    = tracked.filter(r => r.nonMhHealth.cls === 'red').length;
  const bc = brandColors();

  const canvas = document.getElementById('nonMhHealthChart');
  if (canvas) {
    const ctx = canvas.getContext('2d');
    if (nonMhHealthChart) nonMhHealthChart.destroy();
    nonMhHealthChart = new Chart(ctx, {
      type: 'doughnut',
      plugins: [donutCenterText],
      data: {
        labels: ['Healthy (≤60%)', 'Caution (61–80%)', 'Over-burn (81%+)'],
        datasets: [{
          data: [green, orange, red],
          backgroundColor: [bc.green, bc.orange, bc.red],
          borderColor: cssVar('--surface'), hoverOffset: 6, borderWidth: 2
        }]
      },
      options: {
        cutout: '74%', responsive: true, maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { padding:14, boxWidth:10, boxHeight:10, usePointStyle:true, pointStyle:'circle' } },
          tooltip: { callbacks: { label: c => ` ${c.label}: ${c.raw} project${c.raw !== 1 ? 's' : ''}` } }
        }
      }
    });
  }

  // Per-project bars, sorted by % of budgeted non-man-hours consumed (worst first).
  const wrap = document.getElementById('nonMhBarsWrap');
  if (!wrap) return;
  if (!tracked.length) {
    wrap.innerHTML = `<div style="padding:40px 0;text-align:center;color:var(--text-3);font-size:13px;font-style:italic;">No projects have budgeted non-man-hours set.</div>`;
    return;
  }
  const sorted = [...tracked].sort((a, b) => b.nonMhPct - a.nonMhPct);
  wrap.innerHTML = sorted.map((p, i) => {
    const c = p.nonMhHealth.color;
    const over = p.remainingNonMh < 0;
    return `
      <div class="custom-bar-item" style="animation-delay:${i * 0.04}s" onclick="openProject('${p.id}')">
        <div class="custom-bar-header">
          <div class="custom-bar-label" style="display:flex;align-items:center;gap:8px">
            ${p.id} <span style="font-weight:400;color:var(--text-3);font-size:12px">${p.name}</span>
          </div>
          <div class="custom-bar-value" style="color:${c}">
            <strong>${fmt.pct(p.nonMhPct)}</strong> · ${fmt.currency(p.spentNonMh,true,p.currency)}/${fmt.currency(p.budgetedNonMh,true,p.currency)}
            ${over ? `· ${fmt.currency(Math.abs(p.remainingNonMh),true,p.currency)} over` : ''}
          </div>
        </div>
        <div class="custom-bar-track">
          <div class="custom-bar-fill" style="width:${Math.min(100, p.nonMhPct)}%; background:linear-gradient(90deg, ${c}, ${c}dd);"></div>
        </div>
      </div>`;
  }).join('');
}

function renderHealthDonut(rows) {
  const green  = rows.filter(r => r.health.cls === 'green').length;
  const orange = rows.filter(r => r.health.cls === 'orange').length;
  const red    = rows.filter(r => r.health.cls === 'red').length;
  const bc = brandColors();

  const ctx = document.getElementById('healthChart').getContext('2d');
  if (healthChart) healthChart.destroy();
  healthChart = new Chart(ctx, {
    type: 'doughnut',
    plugins: [donutCenterText],
    data: {
      labels: ['On Track (0–60% time)', 'Caution (61–80% time)', 'Critical (>80% time)'],
      datasets: [{
        data: [green, orange, red],
        backgroundColor: [bc.green, bc.orange, bc.red],
        borderColor: cssVar('--surface'),
        hoverOffset: 6,
        borderWidth: 2
      }]
    },
    options: {
      cutout: '74%',
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'bottom',
          labels: { padding:16, boxWidth:10, boxHeight:10, usePointStyle:true, pointStyle:'circle' }
        },
        tooltip: {
          callbacks: { label: ctx => ` ${ctx.label}: ${ctx.raw} project${ctx.raw !== 1 ? 's':''}`  }
        }
      },
      onClick: (e, elements) => {
        if (elements.length > 0) {
          const index = elements[0].index;
          const clsMap = ['green', 'orange', 'red'];
          const filterCls = clsMap[index];
          const healthFilter = document.getElementById('healthFilter');
          if (healthFilter && filterCls) {
            healthFilter.value = filterCls;
            currentPage = 1;
            renderTable();
            const tableEl = document.getElementById('projects');
            if (tableEl) {
              const y = tableEl.getBoundingClientRect().top + window.scrollY - 80;
              window.scrollTo({ top: y, behavior: 'smooth' });
            }
          }
        }
      }
    }
  });
}

function renderTopProjects(rows) {
  const sorted = rows.filter(r => r.pct > 80).sort((a,b) => b.pct - a.pct);
  const getBudgetColor = pct => {
    if (pct <= 60) return cssVar('--green') || '#1F9D57';
    if (pct <= 80) return cssVar('--orange') || '#E08A00';
    return cssVar('--red') || '#D23E3E';
  };
  
  const container = document.getElementById('topChartWrap');
  if (!container) return;
  
  if (!sorted.length) {
    container.innerHTML = `<div style="padding:40px 0; text-align:center; color:var(--text-3); font-size:13px; font-style:italic;">No projects > 80% budget utilized.</div>`;
    return;
  }
  
  container.innerHTML = sorted.map((p, i) => {
    const color = getBudgetColor(p.pct);
    return `
      <div class="custom-bar-item" style="animation-delay:${i * 0.05}s" onclick="openProject('${p.id}')">
        <div class="custom-bar-header">
          <div class="custom-bar-label">${p.id}</div>
          <div class="custom-bar-value"><strong>${fmt.pct(p.pct)}</strong> — ${fmt.currency(p.total,true,p.currency)} of ${fmt.currency(p.budget,true,p.currency)}</div>
        </div>
        <div class="custom-bar-track">
          <div class="custom-bar-fill" style="width:${Math.min(100, p.pct)}%; background:linear-gradient(90deg, ${color}, ${color}dd);"></div>
        </div>
      </div>
    `;
  }).join('');
}

function renderCriticalChart(rows) {
  const critical = rows.filter(r => r.health.cls === 'red');
  const container = document.getElementById('criticalChartWrap');
  if (!container) return;
  
  if (!critical.length) {
    container.innerHTML = `<div style="padding:40px 0; text-align:center; color:var(--text-3); font-size:13px; font-style:italic;">No critical projects right now.</div>`;
    return;
  }
  
  const color = brandColors().red;
  container.innerHTML = critical.map((p, i) => {
    const pct = getTimeElapsedPct(p.startDate, p.revisedDate || p.endDate);
    let extraStr = '';
    if (p.daysRemaining < 0) {
      extraStr = `(${Math.abs(p.daysRemaining)} days overdue)`;
    }
    return `
      <div class="custom-bar-item" style="animation-delay:${i * 0.05}s" onclick="openProject('${p.id}')">
        <div class="custom-bar-header">
          <div class="custom-bar-label" style="display:flex;align-items:center;gap:8px;">
            ${p.id} <span style="font-weight:400;color:var(--text-3);font-size:12px;">${p.name}</span>
          </div>
          <div class="custom-bar-value" style="color:var(--red)"><strong>${fmt.pct(pct)} time elapsed</strong> ${extraStr}</div>
        </div>
        <div class="custom-bar-track">
          <div class="custom-bar-fill" style="width:${Math.min(100, pct)}%; background:linear-gradient(90deg, ${color}, ${color}dd);"></div>
        </div>
      </div>
    `;
  }).join('');
}

function renderMonthlyTrend() {
  const months   = getLastNMonths(12);
  const allMH    = DB.getManHours();
  const allExp   = DB.getExpenses();
  const mhData   = monthlyMhCosts(allMH, months);
  const expData  = monthlyExpCosts(allExp, months);
  const labels   = months.map(monthLabel);
  const bc = brandColors();

  const ctx = document.getElementById('trendChart').getContext('2d');
  if (trendChart) trendChart.destroy();
  trendChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Man-Hours Cost',
          data: mhData,
          borderColor: bc.brand, backgroundColor: hexAlpha(bc.brand,.1),
          fill: true, tension: .4, borderWidth: 2.5, pointRadius: 0, pointHoverRadius: 5,
          pointBackgroundColor: bc.brand, pointBorderColor: '#fff', pointBorderWidth: 2
        },
        {
          label: 'Non-Man-Hours',
          data: expData,
          borderColor: bc.accent, backgroundColor: hexAlpha(bc.accent,.08),
          fill: true, tension: .4, borderWidth: 2.5, pointRadius: 0, pointHoverRadius: 5,
          pointBackgroundColor: bc.accent, pointBorderColor: '#fff', pointBorderWidth: 2
        }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: { label: ctx => ` ${ctx.dataset.label}: ${fmt.currency(ctx.raw,true)}` }
        }
      },
      scales: {
        x: { grid: { color:bc.grid }, ticks:{ font:{size:11} } },
        y: {
          grid: { color:bc.grid },
          ticks: { callback: v => fmt.currency(v, true), font:{size:11} }
        }
      }
    }
  });
}

// ── Projects Table (active-only on dashboard) ─────────────
function renderTable() {
  const query  = document.getElementById('searchInput').value.toLowerCase();
  const health = document.getElementById('healthFilter').value;

  // Dashboard only shows active projects
  let rows = enrichProjects(DB.getProjects().filter(p => p.status === 'active'));

  if (query)  rows = rows.filter(r =>
    (r.id || '').toLowerCase().includes(query) ||
    (r.name || '').toLowerCase().includes(query) ||
    (r.client || '').toLowerCase().includes(query)
  );
  if (health) rows = rows.filter(r => r.health.cls === health);

  // Sort
  rows.sort((a,b) => {
    let av = a[sortCol], bv = b[sortCol];
    if (['pct','budget','total','daysRemaining','timePct'].includes(sortCol)) { av=+av||0; bv=+bv||0; }
    else { av=String(av).toLowerCase(); bv=String(bv).toLowerCase(); }
    if (av < bv) return sortDir==='asc' ? -1 : 1;
    if (av > bv) return sortDir==='asc' ? 1  : -1;
    return 0;
  });

  filteredRows = rows;
  const total  = rows.length;
  const pages  = Math.max(1, Math.ceil(total / PAGE_SIZE));
  currentPage  = Math.min(currentPage, pages);
  const start  = (currentPage - 1) * PAGE_SIZE;
  const slice  = rows.slice(start, start + PAGE_SIZE);

  document.getElementById('tableCount').textContent =
    `${total} active project${total!==1?'s':''} · sorted by ${sortCol}`;

  const tbody = document.getElementById('tableBody');
  if (!slice.length) {
    tbody.innerHTML = `<tr><td colspan="11"><div class="empty-state">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z"/></svg>
      <h3>No projects found</h3><p>Try adjusting your search or filters.</p>
    </div></td></tr>`;
    renderPagination(0, 1);
    return;
  }

  tbody.innerHTML = slice.map(r => {
    const h     = r.health;
    const bal   = r.budget - r.total;

    const statusMap = { active:'teal', completed:'gray', 'on-hold':'gold' };
    const sBadge = statusMap[r.status] || 'gray';
    const sLabel = r.status === 'on-hold' ? 'On Hold' : r.status.charAt(0).toUpperCase()+r.status.slice(1);

    let daysHtml = '';
    if (r.daysRemaining === -999999) {
      daysHtml = '<span style="color:var(--text-3)">—</span>';
    } else if (r.daysRemaining < 0) {
      daysHtml = `<span style="color:var(--red);font-weight:600">${Math.abs(r.daysRemaining)} days overdue</span>`;
    } else {
      daysHtml = `<span style="color:${h.color};font-weight:600">${r.daysRemaining === 0 ? 'Today' : r.daysRemaining + ' days left'}</span>`;
    }

    return `
    <tr onclick="openProject('${r.id}')">
      <td><span class="pr-badge">${r.id}</span></td>
      <td>
        <div class="proj-name truncate" style="max-width:220px">${r.name}</div>
        <div class="proj-client">${r.client}</div>
      </td>
      <td style="color:var(--text-2);font-size:12px">${r.client}</td>
      <td class="money">${fmt.currency(r.budget,true)}</td>
      <td class="money muted">${fmt.currency(r.manHoursCost,true)}</td>
      <td class="money muted">${fmt.currency(r.expensesCost,true)}</td>
      <td class="money">${fmt.currency(r.total,true)}</td>
      <td class="money ${bal<0?'red':'green'}">${fmt.currency(Math.abs(bal),true)}${bal<0?' over':''}</td>
      <td style="color:var(--text-2);font-size:12px">${daysHtml}</td>
      <td>
        <div class="progress-wrap" style="gap:4px;min-width:140px;padding:4px 0">
          <!-- Man-Hours Burn Bar (key delivery metric) -->
          <div style="display:flex;justify-content:space-between;font-size:10px;margin-bottom:2px">
            <span class="badge ${r.mhHealth.cls}" style="font-size:9px;padding:1px 5px">MH ${r.budgetedHours>0?r.mhHealth.label:'—'}</span>
            <span style="color:var(--text-3);font-size:10px">${r.budgetedHours>0?fmt.pct(r.mhPct):'—'}</span>
          </div>
          <div class="progress-track" style="height:5px;margin-bottom:6px"><div class="progress-fill ${r.mhHealth.cls}" style="width:${Math.min(r.mhPct,100)}%"></div></div>

          <!-- Non-Man-Hours Burn Bar (violet category badge; bar fill stays health-colored) -->
          <div style="display:flex;justify-content:space-between;font-size:10px;margin-bottom:2px">
            <span class="badge violet" style="font-size:9px;padding:1px 5px">Non-MH ${r.budgetedNonMh>0?r.nonMhHealth.label:'—'}</span>
            <span style="color:var(--text-3);font-size:10px">${r.budgetedNonMh>0?fmt.pct(r.nonMhPct):'—'}</span>
          </div>
          <div class="progress-track" style="height:5px;margin-bottom:6px"><div class="progress-fill ${r.nonMhHealth.cls}" style="width:${Math.min(r.nonMhPct,100)}%"></div></div>

          <!-- Project Health Bar (timeline) -->
          <div style="display:flex;justify-content:space-between;font-size:10px;margin-bottom:2px">
            <span class="badge ${h.cls}" style="font-size:9px;padding:1px 5px">${h.label}</span>
            <span style="color:var(--text-3);font-size:10px">${Math.round(r.timePct)}% time</span>
          </div>
          <div class="progress-track" style="height:5px;margin-bottom:6px"><div class="progress-fill ${h.cls}" style="width:${r.timePct}%"></div></div>

          <!-- Budget Utilisation Bar -->
          <div style="display:flex;justify-content:space-between;font-size:10px;margin-bottom:2px">
            <span style="color:var(--text-2);font-size:10px">Budget Spent</span>
            <span class="progress-pct" style="color:var(--brand);font-size:10px">${fmt.pct(r.pct)}</span>
          </div>
          <div class="progress-track" style="height:5px"><div class="progress-fill" style="width:${Math.min(r.pct,100)}%;background:var(--brand)"></div></div>
        </div>
      </td>
      <td>
        <span class="badge ${sBadge}">
          <span class="badge-dot ${sBadge}"></span>${sLabel}
        </span>
      </td>
      <td onclick="event.stopPropagation()">
        <div class="action-btns">
          <button class="btn btn-ghost btn-sm btn-icon" title="View" onclick="openProject('${r.id}')">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
          </button>
          <button class="btn btn-ghost btn-sm btn-icon" title="Edit" onclick="openEditModal('${r.id}')">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          </button>
          <button class="btn btn-danger btn-sm btn-icon" title="Delete" onclick="deleteProject('${r.id}','${r.name.replace(/'/g,"\\'")}')">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
          </button>
        </div>
      </td>
    </tr>`;
  }).join('');

  renderPagination(total, pages);
}

function renderPagination(total, pages) {
  const el = document.getElementById('pagination');
  const start = (currentPage-1)*PAGE_SIZE+1;
  const end   = Math.min(currentPage*PAGE_SIZE, total);
  if (total === 0) { el.innerHTML=''; return; }

  let btns = `
    <button class="page-btn" onclick="goPage(${currentPage-1})" ${currentPage<=1?'disabled':''}>‹</button>`;
  for (let i=1;i<=pages;i++) {
    if (pages > 7 && i>2 && i<pages-1 && Math.abs(i-currentPage)>1) {
      if (i===3||i===pages-2) btns+='<span style="color:var(--text-3);padding:0 4px">…</span>';
      continue;
    }
    btns += `<button class="page-btn ${i===currentPage?'active':''}" onclick="goPage(${i})">${i}</button>`;
  }
  btns += `<button class="page-btn" onclick="goPage(${currentPage+1})" ${currentPage>=pages?'disabled':''}>›</button>`;

  el.innerHTML = `
    <span class="page-info">Showing ${start}–${end} of ${total} projects</span>
    <div class="page-btns">${btns}</div>`;
}

function goPage(p) { currentPage = p; renderTable(); }

// ── Navigation ────────────────────────────────────────────
function openProject(id) {
  window.location.href = `project.html?id=${id}`;
}

// ── New Project Modal ─────────────────────────────────────
function toggleNewType() {
  const isMs = document.getElementById('newProjectType').value === 'milestone';
  document.getElementById('newMilestoneGroup').style.display = isMs ? '' : 'none';
}

function openNewModal() {
  document.getElementById('newPrId').value = DB.nextProjectId();
  document.getElementById('formNew').reset();
  document.getElementById('newPrId').value = DB.nextProjectId();
  toggleNewType();
  // Set today as default start
  const today = new Date().toISOString().split('T')[0];
  document.getElementById('newStart').value = today;
  openModal('modalNew');
}

function saveNewProject() {
  const name   = document.getElementById('newName').value.trim();
  const client = document.getElementById('newClient').value.trim();
  const start  = document.getElementById('newStart').value;
  const end    = document.getElementById('newEnd').value;
  const revised= document.getElementById('newRevised') ? document.getElementById('newRevised').value : '';
  const workOrderValue = parseFloat(document.getElementById('newWorkOrder').value);
  const budget = parseFloat(document.getElementById('newBudget').value);
  const budgetedHours = parseFloat(document.getElementById('newBudgetedHours').value);
  const budgetedNonMh = parseFloat(document.getElementById('newBudgetedNonMh').value);
  const status = document.getElementById('newStatus').value;
  const locEl = document.getElementById('newLocation');
  const location = locEl ? locEl.value.trim() : 'India';
  const desc   = document.getElementById('newDesc').value.trim();

  if (!name||!client||!start||!end||!workOrderValue||!budget||!budgetedHours||isNaN(budgetedNonMh)) {
    showToast('Please fill in all required fields (incl. Work Order Value, Budget & Budgeted hours)','error'); return;
  }

  const typedId = document.getElementById('newPrId').value.trim();
  const finalId = typedId || DB.nextProjectId();
  // Prevent duplicate IDs
  if (DB.getProject(finalId)) {
    showToast(`PR number "${finalId}" already exists. Choose a different one.`,'error'); return;
  }
  const projectType = document.getElementById('newProjectType').value;
  const proj = {
    id: finalId, name, client, desc,
    startDate: start, endDate: end, revisedDate: revised, workOrderValue, budget, budgetedHours, budgetedNonMh, status, location,
    projectType,
    createdAt: new Date().toISOString().split('T')[0]
  };
  if (projectType === 'milestone') {
    const n = Math.max(1, parseInt(document.getElementById('newMilestoneCount').value, 10) || 1);
    proj.milestones = Array.from({ length: n }, (_, i) => makeMilestone(i + 1, 0));
    proj.stage = '';
  }

  DB.saveProject(proj);
  closeModal('modalNew');
  showToast(`Project ${proj.id} created successfully`);
  renderAll();
}

// ── Edit Project Modal ────────────────────────────────────
function openEditModal(id) {
  const p = DB.getProject(id);
  if (!p) return;
  document.getElementById('editProjId').value  = p.id;
  document.getElementById('editPrId').value    = p.id;
  document.getElementById('editName').value    = p.name;
  document.getElementById('editClient').value  = p.client;
  document.getElementById('editStart').value   = p.startDate || '';
  document.getElementById('editEnd').value     = p.endDate   || '';
  if(document.getElementById('editRevised')) document.getElementById('editRevised').value = p.revisedDate || '';
  document.getElementById('editWorkOrder').value = (p.workOrderValue != null ? p.workOrderValue : (p.budget || ''));
  document.getElementById('editBudget').value  = p.budget    || '';
  document.getElementById('editBudgetedHours').value = p.budgetedHours || '';
  document.getElementById('editBudgetedNonMh').value = (p.budgetedNonMh != null ? p.budgetedNonMh : '');
  document.getElementById('editDesc').value    = p.desc      || '';
  document.getElementById('editStatus').value  = p.status    || 'active';
  document.getElementById('editProjectType').value = getProjectType(p);
  openModal('modalEdit');
}

function saveEditProject() {
  const id     = document.getElementById('editProjId').value;
  const p      = DB.getProject(id);
  if (!p) return;

  const newType = document.getElementById('editProjectType').value;
  const updated = {
    ...p,
    name   : document.getElementById('editName').value.trim(),
    client : document.getElementById('editClient').value.trim(),
    startDate: document.getElementById('editStart').value,
    endDate  : document.getElementById('editEnd').value,
    revisedDate: document.getElementById('editRevised') ? document.getElementById('editRevised').value : p.revisedDate,
    workOrderValue : parseFloat(document.getElementById('editWorkOrder').value) || p.workOrderValue || p.budget,
    budget : parseFloat(document.getElementById('editBudget').value) || p.budget,
    budgetedHours: parseFloat(document.getElementById('editBudgetedHours').value) || p.budgetedHours,
    budgetedNonMh: (document.getElementById('editBudgetedNonMh').value !== '' ? parseFloat(document.getElementById('editBudgetedNonMh').value) : p.budgetedNonMh),
    status : document.getElementById('editStatus').value,
    projectType: newType,
    desc   : document.getElementById('editDesc').value.trim()
  };
  // Switching to milestone type with no milestones yet → seed Milestone 1.
  if (newType === 'milestone' && !(Array.isArray(updated.milestones) && updated.milestones.length)) {
    updated.milestones = [makeMilestone(1, 0)];
  }

  DB.saveProject(updated);
  closeModal('modalEdit');
  showToast(`Project ${id} updated`);
  renderAll();
}

// ── Delete Project ────────────────────────────────────────
function deleteProject(id, name) {
  confirmAction(`Delete <strong>${name}</strong>? All man-hours and expenses for this project will also be removed. This cannot be undone.`, () => {
    DB.deleteProject(id);
    showToast(`Project ${id} deleted`,'error');
    renderAll();
  });
}

// ── Modal Helpers ─────────────────────────────────────────
function openModal(id)  { document.getElementById(id).classList.add('show'); }
function closeModal(id) { document.getElementById(id).classList.remove('show'); }
