// ============================================================
// PR Dashboard — Project Detail Page Logic
// Author: Ajaykumar K
// ============================================================

let project = null;
let gaugeChart    = null;
let gaugeMhChart  = null;   // Overview: man-hours utilisation gauge
let gaugeExpChart = null;   // Overview: non-man-hours utilisation gauge
let mhTabGauge    = null;   // Man-Hours tab gauge
let expTabGauge   = null;   // Non-Man-Hours tab gauge
let overviewChart = null;
let mhPieChart    = null;
let mhBarChart    = null;
let expDonut      = null;
let expBarChart   = null;
let burnChart     = null;

// Reusable semi-donut gauge (matches the Budget Utilisation gauge style).
// `pct` 0–100+, `color` is the band colour. Destroys the prior instance.
function drawSemiGauge(canvasId, prior, pct, color) {
  const el = document.getElementById(canvasId);
  if (!el) return prior;
  if (prior) prior.destroy();
  const track = hexAlpha(cssVar('--text-3') || '#8a93a6', 0.14);
  const shown = Math.max(0, Math.min(100, pct));
  return new Chart(el.getContext('2d'), {
    type: 'doughnut',
    data: { datasets: [{
      data: [shown, 100 - shown],
      backgroundColor: [color, track],
      borderColor: 'transparent', borderWidth: 0, hoverOffset: 0
    }] },
    options: {
      cutout: '72%', rotation: -90, circumference: 180,
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false }, tooltip: { enabled: false } },
      animation: { duration: 900 }
    }
  });
}

let mhPage  = 1;
let expPage = 1;
const PG    = 10;

// Named page-change functions used by pagination onclick handlers
function mhGoPage(p)  { mhPage  = p; renderManHoursTab(); }
function expGoPage(p) { expPage = p; renderExpensesTab(); }

// ── Bootstrap ─────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  applyChartDefaults();
  initSidebar();
  initNavIndicator();
  initPageTransitions();
  // Re-render charts when theme changes
  document.addEventListener('themechange', () => {
    renderOverviewTab();
    const active = document.querySelector('.tab-panel.active');
    if (active && active.id === 'tabManHours') renderManHoursTab();
    if (active && active.id === 'tabExpenses') renderExpensesTab();
    if (active && active.id === 'tabReports')  renderReportsTab();
  });

  const id = new URLSearchParams(window.location.search).get('id');
  if (!id) { window.location.href = 'index.html'; return; }

  project = DB.getProject(id);
  if (!project) { window.location.href = 'index.html'; return; }
  
  if (project.currency) setDefaultCurrency(project.currency);

  renderHeader();
  renderSummaryCards();
  initTabs();
  syncMilestoneTabVisibility();
  renderOverviewTab();

  // Edit modal
  document.getElementById('btnEditProject').addEventListener('click', openEditModal);
  document.getElementById('btnSaveEdit').addEventListener('click', saveEdit);

  // Milestones tab
  document.getElementById('btnAddMilestone').addEventListener('click', addMilestone);
  document.getElementById('btnSaveMsComment').addEventListener('click', saveMsComment);
  document.querySelectorAll('[data-close]').forEach(b =>
    b.addEventListener('click', () => closeModal(b.dataset.close))
  );
  document.querySelectorAll('.modal-overlay').forEach(m =>
    m.addEventListener('click', e => { if (e.target===m) closeModal(m.id); })
  );

  // Manual MH entry form
  document.getElementById('btnAddMhEntry').addEventListener('click',    openMhForm);
  document.getElementById('btnCancelMhEntry').addEventListener('click', closeMhForm);
  document.getElementById('btnSaveMhEntry').addEventListener('click',   saveMhEntry);
  document.getElementById('mhHours').addEventListener('input',  updateMhPreview);
  document.getElementById('mhEmpNumber').addEventListener('change', autofillFromEmployee);

  // Populate dropdown with employees
  populateMhSuggestions();

  // CSV Upload
  const zone  = document.getElementById('uploadZone');
  const input = document.getElementById('csvInput');
  zone.addEventListener('click',  () => input.click());
  zone.addEventListener('dragover',  e => { e.preventDefault(); zone.classList.add('drag-over'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('drag-over'));
  zone.addEventListener('drop', e => {
    e.preventDefault(); zone.classList.remove('drag-over');
    if (e.dataTransfer.files[0]) parseCSV(e.dataTransfer.files[0]);
  });
  input.addEventListener('change', () => { if (input.files[0]) parseCSV(input.files[0]); });

  // Format guide toggle
  document.getElementById('fmtToggle').addEventListener('click', () => {
    document.getElementById('fmtBody').classList.toggle('open');
  });

  // Expenses form
  document.getElementById('btnAddExpense').addEventListener('click',    openAddExpense);
  document.getElementById('btnSaveExpense').addEventListener('click',   saveExpense);
  document.getElementById('btnCancelExpense').addEventListener('click', closeExpenseForm);

  // Export buttons
  document.getElementById('btnExportMH').addEventListener('click',  () => exportMH());

  document.getElementById('btnDeleteAllMH').addEventListener('click', () => {
    confirmAction('Delete ALL timesheet entries for this project? This cannot be undone.', () => {
      const allMh = DB.getManHours(project.id);
      if (allMh.length === 0) {
        showToast('No timesheet entries to delete.', 'info');
        return;
      }
      allMh.forEach(m => DB.deleteManHour(m.id));
      refreshAfterChange();
      showToast('All timesheet entries deleted.');
    });
  });
  document.getElementById('btnExportExp').addEventListener('click', () => exportExp());
  document.getElementById('btnExportAll').addEventListener('click', () => exportFull());

  // Update topbar
  document.getElementById('topbarTitle').textContent = project.id;
  document.getElementById('topbarSub').textContent   = project.name;
  document.getElementById('breadcrumbCurrent').textContent = `${project.id} — ${project.name}`;
  document.title = `${project.id} — ifluids Engineering`;
});

// ── Project Header ─────────────────────────────────────────
function renderHeader() {
  const costs = DB.getProjectCosts(project.id);
  const pct   = project.budget > 0 ? (costs.total / project.budget) * 100 : 0;
  const timePct = getTimeElapsedPct(project.startDate, project.revisedDate || project.endDate);
  const h     = getHealth(timePct);
  const bal   = project.budget - costs.total;
  const mh    = getMhConsumption(project); // key delivery metric — man-hours burn
  const nm    = getNonMhConsumption(project); // non-man-hours (expense) burn

  const statusMap = { active:'teal', completed:'gray', 'on-hold':'gold' };
  const sBadge    = statusMap[project.status] || 'gray';
  const sLabel    = project.status === 'on-hold' ? 'On Hold' : project.status.charAt(0).toUpperCase() + project.status.slice(1);

  let alertBanner = '';
  if (bal < 0) {
    alertBanner = `
      <div style="display:flex; align-items:center; gap:12px; margin-bottom:20px; border: 1px solid var(--red); background: var(--red-50); border-radius: 8px; padding:12px 16px;">
        <svg viewBox="0 0 24 24" fill="none" stroke="var(--red)" stroke-width="2" stroke-linecap="round" style="width:20px; height:20px; flex-shrink:0">
          <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
          <line x1="12" y1="9" x2="12" y2="13"/>
          <line x1="12" y1="17" x2="12.01" y2="17"/>
        </svg>
        <div style="flex:1">
          <div style="font-weight:700; color:var(--red); font-size:13px">Over Budget Warning</div>
          <div style="font-size:12px; color:var(--text-2); margin-top:2px">
            This project has exceeded its allocation by <strong>${fmt.currency(Math.abs(bal))}</strong> (utilized ${fmt.pct(pct)} of ${fmt.currency(project.budget)}).
          </div>
        </div>
      </div>
    `;
  }

  document.getElementById('projHeader').innerHTML = `
    ${alertBanner}
    <div class="proj-header-top">
      <div class="proj-header-left">
        <div class="proj-pr-tag">
          <span class="pr-badge" style="font-size:13px;padding:5px 12px">${project.id}</span>
        </div>
        <h1 class="proj-name-heading">${project.name}</h1>
        <div class="proj-client-line">Client: <span>${project.client}</span></div>
        <p class="proj-desc">${project.desc || 'No description provided.'}</p>
      </div>
      <div class="proj-header-right">
        <span class="badge ${sBadge}">
          <span class="badge-dot ${sBadge}"></span>${sLabel}
        </span>
        ${stageDisplayHTML(project) ? `<div style="margin-top:6px">${stageDisplayHTML(project)}</div>` : ''}
        <div class="proj-dates">
          <div><strong>Start:</strong> ${fmt.date(project.startDate)}</div>
          <div><strong>End:</strong>   ${fmt.date(project.endDate)}</div>
          ${project.revisedDate ? `<div style="margin-top:4px; padding-top:4px; border-top:1px dashed var(--border); color:var(--orange); font-weight:600"><strong>Revised:</strong> ${fmt.date(project.revisedDate)}</div>` : ''}
        </div>
        <div style="text-align:right">
          <div style="font-size:11px;color:var(--text-3);text-transform:uppercase;letter-spacing:.6px;margin-bottom:4px">Budget</div>
          <div style="font-weight:700;font-size:22px;color:var(--text-1);letter-spacing:-.5px">${fmt.currency(project.budget)}</div>
        </div>
      </div>
    </div>
    <div class="budget-bar-wrap" style="margin-bottom:18px">
      <div class="budget-bar-header">
        <span class="budget-bar-title">Man-Hours Burn (vs Budgeted) — key delivery metric</span>
        <span class="budget-bar-amounts">
          ${mh.budgetedHours > 0
            ? `<strong style="color:${mh.mhHealth.color}">${fmt.pct(mh.mhPct)} consumed</strong>
               &nbsp;·&nbsp; ${fmt.num(mh.consumedHours)} / ${fmt.num(mh.budgetedHours)} hrs
               &nbsp;·&nbsp; <span style="color:${mh.remainingHours < 0 ? 'var(--red)' : 'var(--text-2)'}">${mh.remainingHours < 0 ? fmt.num(Math.abs(mh.remainingHours)) + ' hrs over' : fmt.num(mh.remainingHours) + ' hrs left'}</span>
               &nbsp;·&nbsp; <span class="badge ${mh.mhHealth.cls}" style="font-size:11px">${mh.mhHealth.label}</span>`
            : `<span style="color:var(--text-3)">No man-hours budget set</span>`}
        </span>
      </div>
      <div class="budget-track">
        <div class="budget-fill ${mh.mhHealth.cls}" style="width:${Math.min(mh.mhPct, 100)}%"></div>
      </div>
    </div>
    <div class="budget-bar-wrap" style="margin-bottom:18px">
      <div class="budget-bar-header">
        <span class="budget-bar-title">Non-Man-Hours Burn (vs Budgeted)</span>
        <span class="budget-bar-amounts">
          ${nm.budgetedNonMh > 0
            ? `<strong style="color:${nm.nonMhHealth.color}">${fmt.pct(nm.nonMhPct)} consumed</strong>
               &nbsp;·&nbsp; ${fmt.currency(nm.spentNonMh)} / ${fmt.currency(nm.budgetedNonMh)}
               &nbsp;·&nbsp; <span style="color:${nm.remainingNonMh < 0 ? 'var(--red)' : 'var(--text-2)'}">${nm.remainingNonMh < 0 ? fmt.currency(Math.abs(nm.remainingNonMh)) + ' over' : fmt.currency(nm.remainingNonMh) + ' remaining'}</span>
               &nbsp;·&nbsp; <span class="badge ${nm.nonMhHealth.cls}" style="font-size:11px">${nm.nonMhHealth.label}</span>`
            : `<span style="color:var(--text-3)">No non-man-hours budget set</span>`}
        </span>
      </div>
      <div class="budget-track">
        <div class="budget-fill ${nm.nonMhHealth.cls}" style="width:${Math.min(nm.nonMhPct, 100)}%"></div>
      </div>
    </div>
    <div class="budget-bar-wrap" style="margin-bottom:18px">
      <div class="budget-bar-header">
        <span class="budget-bar-title">Project Health (Timeline)</span>
        <span class="budget-bar-amounts">
          <strong style="color:${h.color}">${Math.round(timePct)}% time elapsed</strong>
          &nbsp;·&nbsp; <span class="badge ${h.cls}" style="font-size:11px">${h.label}</span>
        </span>
      </div>
      <div class="budget-track">
        <div class="budget-fill ${h.cls}" style="width:${timePct}%"></div>
      </div>
    </div>
    <div class="budget-bar-wrap">
      <div class="budget-bar-header">
        <span class="budget-bar-title">Budget Utilisation</span>
        <span class="budget-bar-amounts">
          <strong style="color:var(--brand)">${fmt.currency(costs.total)} spent</strong>
          &nbsp;·&nbsp; ${fmt.currency(Math.abs(bal))} ${bal < 0 ? 'over budget' : 'remaining'}
          &nbsp;·&nbsp; <span class="badge" style="font-size:11px;background:var(--brand-50);color:var(--brand)">${fmt.pct(pct)} spent</span>
        </span>
      </div>
      <div class="budget-track">
        <div class="budget-fill" style="width:${Math.min(pct,100)}%;background:var(--brand)"></div>
      </div>
    </div>`;
}

// ── Summary Cards ──────────────────────────────────────────
function renderSummaryCards() {
  const costs = DB.getProjectCosts(project.id);
  const pct   = project.budget > 0 ? (costs.total / project.budget) * 100 : 0;
  const timePct = getTimeElapsedPct(project.startDate, project.revisedDate || project.endDate);

  let remainingDays = 0;
  let daysText = 'No date set';
  let daysColor = 'var(--text-3)';
  const targetDate = project.revisedDate || project.endDate;
  if (targetDate) {
    const [y, m, d] = targetDate.split('-');
    const endD = new Date(y, m - 1, d);
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    remainingDays = Math.round((endD.getTime() - now.getTime()) / 86400000);
    if (remainingDays < 0) {
      daysText = Math.abs(remainingDays) + ' days overdue';
      daysColor = 'var(--red)';
    } else if (remainingDays <= 30) {
      daysText = remainingDays + ' days left';
      daysColor = 'var(--orange)';
    } else {
      daysText = remainingDays + ' days left';
      daysColor = 'var(--green)';
    }
  }

  const h     = getHealth(timePct, remainingDays);
  const bal   = project.budget - costs.total;
  const mh    = getMhConsumption(project);
  const mhCount  = DB.getManHours(project.id).length;
  const expCount = DB.getExpenses(project.id).length;

  document.getElementById('mhCount').textContent  = mhCount;

  const mhSub = mh.budgetedHours > 0
    ? `${fmt.num(mh.consumedHours)} of ${fmt.num(mh.budgetedHours)} hrs · ${fmt.pct(mh.mhPct)}`
    : 'No man-hours budget set';

  const cards = [
    { label:'Work Order Value',      rawVal: (project.workOrderValue != null ? project.workOrderValue : project.budget), sub:'Awarded by client', color:'var(--text-1)', curr:true },
    { label:'Budget',                rawVal: project.budget,    sub:'Set to deliver',          color:'var(--text-1)', curr:true },
    { label:'Man-Hours Consumed',    rawVal: mh.consumedHours,  sub: mhSub,                    color: mh.mhHealth.color, curr:false },
    { label:'Man-Hours Cost',        rawVal: costs.manHoursCost, sub:`${mhCount} timesheet entries`,  color:'var(--brand)', curr:true },
    { label:'Non-Man-Hours',         rawVal: costs.expensesCost, sub:`${expCount} expense entries`, color:'var(--accent)', curr:true },
    { label:'Total Spent',           rawVal: costs.total,        sub:`${fmt.pct(pct)} of budget`,  color:'var(--text-1)', curr:true },
    { label:'Remaining Balance',     rawVal: Math.abs(bal),      sub: bal < 0 ? '⚠ Over budget' : 'Available to spend', color: bal < 0 ? 'var(--red)' : 'var(--green)', curr:true },
    { label:'Remaining Days',        rawVal: Math.abs(remainingDays), sub: daysText, color: daysColor, curr:false }
  ];

  document.getElementById('summaryGrid').innerHTML = cards.map((c, i) => `
    <div class="card summary-card delay-${i + 1} animate-entrance">
      <div class="sc-label">${c.label}</div>
      <div class="sc-value animate-num" style="color:${c.color}" ${c.curr ? 'data-currency-compact="true"' : ''} data-target="${c.rawVal}">0</div>
      <div class="sc-sub">${c.sub}</div>
    </div>`).join('');

  document.querySelectorAll('#summaryGrid .animate-num').forEach(el => {
    animateValue(el, 0, parseFloat(el.dataset.target), 1200);
  });
}

// ── Tabs ── always fully re-render the activated tab ───────
function initTabs() {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(target).classList.add('active');
      // Let the browser complete the display:block layout before drawing charts
      requestAnimationFrame(() => {
        if (target === 'tabOverview')  renderOverviewTab();
        if (target === 'tabManHours')  renderManHoursTab();
        if (target === 'tabExpenses')  renderExpensesTab();
        if (target === 'tabMilestones') renderMilestonesTab();
        if (target === 'tabReports')   renderReportsTab();
      });
    });
  });
}

// ── Overview Tab ───────────────────────────────────────────
function renderOverviewTab() {
  const costs  = DB.getProjectCosts(project.id);
  const pct    = project.budget > 0 ? (costs.total / project.budget) * 100 : 0;
  const timePct = getTimeElapsedPct(project.startDate, project.revisedDate || project.endDate);
  const h      = getHealth(timePct);
  const budgetH = getHealth(pct);
  const mh      = getMhConsumption(project);
  const nm      = getNonMhConsumption(project);
  const mhData = DB.getManHours(project.id);

  // Three utilisation gauges: Budget / Man-Hours / Non-Man-Hours
  gaugeChart    = drawSemiGauge('gaugeChart',    gaugeChart,    pct,        budgetH.color);
  gaugeMhChart  = drawSemiGauge('gaugeMhChart',  gaugeMhChart,  mh.mhPct,   mh.mhHealth.color);
  gaugeExpChart = drawSemiGauge('gaugeExpChart', gaugeExpChart, nm.nonMhPct, nm.nonMhHealth.color);

  const setGauge = (pctId, footId, pctVal, color, hasBudget, footText) => {
    const pe = document.getElementById(pctId);
    if (pe) { pe.textContent = hasBudget ? `${Math.round(pctVal)}%` : '—'; pe.style.color = color; }
    const fe = document.getElementById(footId);
    if (fe) fe.innerHTML = footText;
  };
  setGauge('gaugePct', 'gaugeFoot', pct, budgetH.color, project.budget > 0,
    `${fmt.currency(costs.total, true)} <span style="color:var(--text-3)">/ ${fmt.currency(project.budget, true)}</span>`);
  setGauge('gaugeMhPct', 'gaugeMhFoot', mh.mhPct, mh.mhHealth.color, mh.budgetedHours > 0,
    mh.budgetedHours > 0
      ? `${fmt.num(mh.consumedHours)} <span style="color:var(--text-3)">/ ${fmt.num(mh.budgetedHours)} hrs</span>`
      : `<span style="color:var(--text-3)">No MH budget set</span>`);
  setGauge('gaugeExpPct', 'gaugeExpFoot', nm.nonMhPct, nm.nonMhHealth.color, nm.budgetedNonMh > 0,
    nm.budgetedNonMh > 0
      ? `${fmt.currency(nm.spentNonMh, true)} <span style="color:var(--text-3)">/ ${fmt.currency(nm.budgetedNonMh, true)}</span>`
      : `<span style="color:var(--text-3)">No non-MH budget set</span>`);

  // Engineer table
  const gradeClasses = { 'MG1': 'mg1', 'MG2': 'mg2', 'MG3': 'mg3', 'MG4': 'mg4', 'MG5': 'mg5', 'MG6': 'mg6' };
  const engs = engineerSummary(mhData);
  const totalMH = costs.manHoursCost || 1;
  document.getElementById('engTableBody').innerHTML = engs.length
    ? engs.map(e => `
      <tr>
        <td style="font-weight:500">${e.name}</td>
        <td style="color:var(--text-2);font-size:12px">${e.designation || '-'}</td>
        <td>
          <span class="emp-grade-badge ${gradeClasses[e.grade] || 'mg6'}" style="${!e.grade ? 'display:none' : ''}">
            ${e.grade}
          </span>
          <span style="${e.grade ? 'display:none' : 'color:var(--text-3)'}">-</span>
        </td>
        <td class="font-mono" style="font-size:12px">${fmt.hrs(e.hours)}</td>
        <td class="font-mono" style="font-size:12px">${fmt.currency(e.amount)}</td>
        <td>
          <div class="progress-track" style="height:4px;min-width:60px">
            <div class="progress-fill teal" style="width:${Math.round(e.amount/totalMH*100)}%;background:var(--brand);box-shadow:none"></div>
          </div>
          <div style="font-size:10px;color:var(--text-3);margin-top:3px">${Math.round(e.amount/totalMH*100)}%</div>
        </td>
      </tr>`).join('')
    : '<tr><td colspan="6" style="text-align:center;color:var(--text-3);padding:20px">No timesheet data yet. Upload a CSV in the Man-Hours tab.</td></tr>';

  // Monthly stacked bar
  const months   = getProjectMonths(project.startDate, project.revisedDate || project.endDate);
  const displayed = months.slice(-12);
  const mhCosts  = monthlyMhCosts(mhData, displayed);
  const expCosts = monthlyExpCosts(DB.getExpenses(project.id), displayed);

  const obc = brandColors();
  const octx = document.getElementById('overviewChart').getContext('2d');
  if (overviewChart) overviewChart.destroy();
  overviewChart = new Chart(octx, {
    type: 'bar',
    data: {
      labels: displayed.map(monthLabel),
      datasets: [
        { label:'Man-Hours', data:mhCosts,  backgroundColor:hexAlpha(obc.brand,.85),  borderColor:obc.brand,  borderWidth:0, borderRadius:4, stack:'s' },
        { label:'Expenses',  data:expCosts, backgroundColor:hexAlpha(obc.accent,.85), borderColor:obc.accent, borderWidth:0, borderRadius:4, stack:'s' }
      ]
    },
    options: {
      responsive:true, maintainAspectRatio:false,
      interaction:{mode:'index',intersect:false},
      plugins:{
        legend:{ labels:{padding:14,boxWidth:10,usePointStyle:true,pointStyle:'circle'} },
        tooltip:{ callbacks:{ label: c => ` ${c.dataset.label}: ${fmt.currency(c.raw,true)}` } }
      },
      scales:{
        x:{ grid:{display:false}, stacked:true, ticks:{font:{size:11}} },
        y:{ grid:{color:obc.grid}, stacked:true,
            ticks:{ callback: v => fmt.currency(v,true), font:{size:11} } }
      }
    }
  });
}

// ── Man-Hours Tab ─────────────────────────────────────────
function updateRateHeader() {
  const th = document.querySelector('#tabManHours .data-table th:nth-child(6)');
  if (th) th.textContent = `Rate (${getCurrencySymbol()}/hr)`;
}

function renderManHoursTab() {
  const data = DB.getManHours(project.id).sort((a,b)=>b.date.localeCompare(a.date));
  renderMhTabGauge();
  renderMhTable(data);    // table is DOM-only, renders immediately
  updateRateHeader();
  requestAnimationFrame(() => renderMhCharts(data)); // charts need canvas dimensions first
}

function renderMhTabGauge() {
  const mh = getMhConsumption(project);
  requestAnimationFrame(() => {
    mhTabGauge = drawSemiGauge('mhTabGauge', mhTabGauge, mh.mhPct, mh.mhHealth.color);
    const pe = document.getElementById('mhTabGaugePct');
    if (pe) { pe.textContent = mh.budgetedHours > 0 ? `${Math.round(mh.mhPct)}%` : '—'; pe.style.color = mh.mhHealth.color; }
    const fe = document.getElementById('mhTabGaugeFoot');
    if (fe) fe.innerHTML = mh.budgetedHours > 0
      ? `${fmt.num(mh.consumedHours)} <span style="color:var(--text-3)">/ ${fmt.num(mh.budgetedHours)} hrs · ${mh.remainingHours < 0 ? fmt.num(Math.abs(mh.remainingHours)) + ' over' : fmt.num(mh.remainingHours) + ' left'}</span>`
      : `<span style="color:var(--text-3)">No man-hours budget set — add it via Edit Project</span>`;
  });
}

function renderMhCharts(data) {
  // Pie: hours by engineer
  const engs  = engineerSummary(data);
  const pctx  = document.getElementById('mhPieChart').getContext('2d');
  if (mhPieChart) mhPieChart.destroy();
  mhPieChart = new Chart(pctx, {
    type: 'doughnut',
    data: {
      labels: engs.map(e => e.name.split(' ').slice(-1)[0]),
      datasets: [{
        data: engs.map(e => Math.round(e.hours)),
        backgroundColor: getPalette().slice(0, engs.length),
        borderColor: 'transparent', borderWidth: 0, hoverOffset: 4
      }]
    },
    options: {
      cutout: '70%',
      responsive:true, maintainAspectRatio:false,
      plugins:{
        legend:{ position:'right', labels:{padding:10,boxWidth:10,usePointStyle:true,pointStyle:'circle',font:{size:11}} },
        tooltip:{ callbacks:{ label: c => ` ${c.label}: ${c.raw} hrs` } }
      }
    }
  });

  // Bar: daily hours
  const dayMap = {};
  data.forEach(m => { dayMap[m.date] = (dayMap[m.date]||0) + (m.hours||0); });
  const days   = Object.keys(dayMap).sort().slice(-30);
  const dbc    = brandColors();
  const bctx   = document.getElementById('mhBarChart').getContext('2d');
  if (mhBarChart) mhBarChart.destroy();
  mhBarChart = new Chart(bctx, {
    type: 'bar',
    data: {
      labels: days.map(d => { const [,m,dd]=d.split('-'); return `${dd}/${m}`; }),
      datasets: [{
        label:'Hours',
        data: days.map(d => Math.round(dayMap[d]*10)/10),
        backgroundColor:hexAlpha(dbc.brand,.8), borderColor:dbc.brand,
        borderWidth:0, borderRadius:4, barThickness:'flex', maxBarThickness:18
      }]
    },
    options: {
      responsive:true, maintainAspectRatio:false,
      plugins:{ legend:{display:false}, tooltip:{ callbacks:{ label: c=>`  ${c.raw} hrs` } } },
      scales:{
        x:{ grid:{display:false}, ticks:{font:{size:10},maxTicksLimit:15} },
        y:{ grid:{color:dbc.grid}, ticks:{font:{size:11}} }
      }
    }
  });
}

function renderMhTable(data) {
  const tbody = document.getElementById('mhTableBody');
  const dataSorted = DB.getManHours(project.id).sort((a,b) => new Date(b.date) - new Date(a.date));
  const pages = Math.ceil(dataSorted.length / PG);
  const slice = dataSorted.slice((mhPage-1)*PG, mhPage*PG);

  tbody.innerHTML = slice.length > 0
    ? slice.map(m => `
        <tr>
          <td><div class="dt-cell">${fmt.date(m.date)}</div></td>
          <td><strong>${m.empNumber || '-'}</strong></td>
          <td>${m.engineerName || '-'}</td>
          <td>${m.task || '-'}</td>
          <td><strong>${m.hours}</strong> hrs</td>
          <td class="mono">₹${m.rate}</td>
          <td class="mono" style="font-weight:600;color:var(--text-1)">₹${fmt.num(m.amount)}</td>
          <td><span style="font-size:11px;color:var(--text-2);word-break:break-word;">${m.comments || '-'}</span></td>
          <td style="text-align:right">
            <div class="action-menu">
              <button class="btn btn-icon btn-sm" onclick="editMhEntry('${m.id}')" title="Edit">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
              </button>
              <button class="btn btn-icon btn-sm" onclick="deleteMhEntry('${m.id}')" title="Delete">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/></svg>
              </button>
            </div>
          </td>
        </tr>`)
      .join('')
    : '<tr><td colspan="7" style="text-align:center;color:var(--text-3);padding:30px">No timesheet entries yet. Upload a CSV above.</td></tr>';

  renderSmallPagination('mhPagination', data.length, pages, mhPage, 'mhGoPage');
}

function deleteMhEntry(id) {
  confirmAction('Delete this man-hour row? Only this single record will be removed.', () => {
    DB.deleteManHour(id);
    refreshAfterChange();
    showToast('Man-hour record removed');
  });
}

function editMhEntry(id) {
  const all = DB.getManHours(project.id);
  const m = all.find(x => x.id === id);
  if (!m) return;
  
  openMhForm();
  document.getElementById('mhEditId').value = m.id;
  
  // Format date for the input type="date" which requires YYYY-MM-DD
  let dVal = m.date;
  if (dVal && dVal.includes('/')) {
    const parsed = parseDateRobust(dVal);
    if (!isNaN(parsed)) {
      const pd = new Date(parsed);
      const y = pd.getFullYear();
      const mo = String(pd.getMonth() + 1).padStart(2, '0');
      const d = String(pd.getDate()).padStart(2, '0');
      dVal = `${y}-${mo}-${d}`;
    }
  }
  
  document.getElementById('mhDate').value = dVal;
  document.getElementById('mhEmpNumber').value = m.empNumber || '';
  document.getElementById('mhEngineer').value = m.engineerName || '';
  document.getElementById('mhTask').value = m.task || '';
  document.getElementById('mhComments').value = m.comments || '';
  document.getElementById('mhHours').value = m.hours;
  document.getElementById('mhRate').value = m.rate;
  updateMhPreview();
  
  document.getElementById('addMhForm').scrollIntoView({ behavior:'smooth', block:'start' });
}

// ── Manual Man-Hours Entry ────────────────────────────────
function populateMhSuggestions() {
  const empSelect = document.getElementById('mhEmpNumber');
  if (!empSelect) return;
  const stored = localStorage.getItem('prdb_employees');
  let employees = [];
  try { employees = JSON.parse(stored || '[]'); } catch(e) {}
  
  let options = '<option value="">Select Employee</option>';
  employees.forEach(emp => {
    options += `<option value="${emp.empNumber}">${emp.empNumber} - ${emp.fullName}</option>`;
  });
  empSelect.innerHTML = options;
}

function openMhForm() {
  const form = document.getElementById('addMhForm');
  document.getElementById('mhEditId').value  = '';
  document.getElementById('mhDate').value    = new Date().toISOString().split('T')[0];
  document.getElementById('mhEmpNumber').value = '';
  document.getElementById('mhEngineer').value= '';
  document.getElementById('mhTask').value    = '';
  document.getElementById('mhComments').value = '';
  document.getElementById('mhHours').value   = '';
  document.getElementById('mhRate').value    = '';
  document.getElementById('mhAmountPreview').textContent = '$0.00';
  form.classList.add('open');
  form.scrollIntoView({ behavior:'smooth', block:'nearest' });
}

function closeMhForm() {
  document.getElementById('addMhForm').classList.remove('open');
}

function updateMhPreview() {
  const h = parseFloat(document.getElementById('mhHours').value) || 0;
  const r = parseFloat(document.getElementById('mhRate').value)  || 0;
  document.getElementById('mhAmountPreview').textContent = fmt.currency(h * r);
}

function autofillFromEmployee() {
  const empNumber = document.getElementById('mhEmpNumber').value.trim();
  const nameEl = document.getElementById('mhEngineer');
  const rateEl = document.getElementById('mhRate');
  if (!empNumber) {
    nameEl.value = '';
    rateEl.value = '';
    updateMhPreview();
    return;
  }
  
  const stored = localStorage.getItem('prdb_employees');
  let employees = [];
  try { employees = JSON.parse(stored || '[]'); } catch(e) {}
  
  const match = employees.find(e => e.empNumber === empNumber);
  if (match) {
    nameEl.value = match.fullName || '';
    rateEl.value = match.mhExpense || 0;
    updateMhPreview();
  }
}

function saveMhEntry() {
  const editId = document.getElementById('mhEditId').value;
  const date  = document.getElementById('mhDate').value;
  const empNumber = document.getElementById('mhEmpNumber').value;
  const name  = document.getElementById('mhEngineer').value.trim();
  const task  = document.getElementById('mhTask').value.trim();
  const comments = document.getElementById('mhComments').value.trim();
  const hours = parseFloat(document.getElementById('mhHours').value);
  const rate  = parseFloat(document.getElementById('mhRate').value);

  if (!date||!empNumber||!name||!hours||!task) {
    showToast('Please fill in Date, Employee Number, Task, and Hours','error'); return;
  }

  const entry = {
    id          : editId || DB.nextMhId(),
    projectId   : project.id,
    empNumber   : empNumber,
    engineerName: name,
    task        : task,
    comments    : comments,
    date, hours, rate,
    amount: Math.round(hours * rate * 100) / 100
  };
  DB.saveManHour(entry);
  closeMhForm();
  refreshAfterChange();
  showToast(`Entry ${editId ? 'updated' : 'saved'} — ${hours} hrs × ${getCurrencySymbol()}${rate}/hr = ${fmt.currency(entry.amount)}`);
}

function parseCSV(file) {
  if (file.name.endsWith('.xlsx') || file.name.endsWith('.xls')) {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = e.target.result;
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        
        // Parse dates as strings to preserve formatting
        const rows = XLSX.utils.sheet_to_json(worksheet, { raw: false, defval: "" });
        if (rows.length === 0) { showToast('No data found in Excel file', 'error'); return; }
        
        processTimesheetRows(rows);
      } catch (err) {
        showToast(`Excel parse error: ${err.message}`, 'error');
      }
    };
    reader.readAsArrayBuffer(file);
  } else {
    Papa.parse(file, {
      header: true, skipEmptyLines: true,
      complete(results) {
        if (!results.data.length) { showToast('CSV is empty or malformed', 'error'); return; }
        processTimesheetRows(results.data);
      },
      error(err) { showToast('Parse error: ' + err.message, 'error'); }
    });
  }
}

function downloadTimesheetTemplate() {
  const headers = "Date,Employee Number,Employee Name,Client Name,Project Name,Project Code,Task,Total Hours,Comments\n";
  const sampleRow = "27-Jan-2026,0501,John Doe,Acme Corp,Project X,PR 9500,Preparation,8.5,Sample comments\n";
  const blob = new Blob([headers + sampleRow], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", "Timesheet_Template.csv");
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function parseDateRobust(str) {
  if (!str) return NaN;
  // Try default JS parser first (works for YYYY-MM-DD or MM/DD/YYYY or DD-MMM-YYYY usually)
  let d = Date.parse(str);
  if (!isNaN(d)) return d;
  
  // Try common DD/MM/YYYY or DD-MMM-YYYY or DD.MM.YYYY
  const parts = str.split(/[\/\-\s\.]/);
  if (parts.length >= 3) {
    let day = parseInt(parts[0], 10);
    let month = parts[1];
    let year = parseInt(parts[2], 10);
    
    if (year < 100) year += 2000;
    
    if (isNaN(month)) {
       const m = {jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11}[month.toLowerCase().substring(0,3)];
       if (m !== undefined) {
         d = new Date(year, m, day).getTime();
       }
    } else {
       month = parseInt(month, 10) - 1;
       d = new Date(year, month, day).getTime();
    }
  }
  return d;
}

function processTimesheetRows(rows) {
  let added = 0;
  const entries = [];
  const validationErrors = [];

  const stored = localStorage.getItem('prdb_employees');
  let employees = [];
  try { employees = JSON.parse(stored || '[]'); } catch(e) {}

  rows.forEach((row, i) => {
    const rowNum = i + 2; // 1-indexed header is row 1

    // Normalize column names to handle casing, trailing spaces, and BOM
    const normalized = {};
    Object.keys(row).forEach(key => {
      const cleanKey = key.replace(/^\uFEFF/, '').trim().toLowerCase().replace(/\s+/g, ' ');
      normalized[cleanKey] = row[key];
    });

    const date  = (normalized['date'] || '').trim();
    const empNumber = (normalized['employee number'] || normalized['emp #'] || '').trim();
    const name  = (normalized['employee name'] || '').trim();
    const task  = (normalized['task'] || '').trim();
    const comments = (normalized['comments'] || '').trim();
    const hrsStr = normalized['total hours'] || normalized['hours'];

    const hrs   = parseFloat(hrsStr);
    let rate = 0;

    let finalDate = date;
    const rowErrors = [];
    if (!date) rowErrors.push('Missing Date');
    else {
      const parsed = parseDateRobust(date);
      if (isNaN(parsed)) rowErrors.push(`Invalid Date: "${date}"`);
      else {
        // Standardize to YYYY-MM-DD for UI rendering
        const pd = new Date(parsed);
        const y = pd.getFullYear();
        const m = String(pd.getMonth() + 1).padStart(2, '0');
        const d = String(pd.getDate()).padStart(2, '0');
        finalDate = `${y}-${m}-${d}`;
      }
    }

    if (!empNumber) rowErrors.push('Missing Employee Number');
    else {
      const match = employees.find(e => e.empNumber === empNumber);
      if (!match) rowErrors.push(`Employee Number not found in database: "${empNumber}"`);
      else rate = match.mhExpense || 0;
    }
    
    if (hrsStr === undefined || hrsStr === null || hrsStr === '') rowErrors.push('Missing Hours');
    else if (isNaN(hrs) || hrs <= 0) rowErrors.push(`Invalid Hours: "${hrsStr}"`);

    if (!task) rowErrors.push('Missing Task');

    if (rowErrors.length > 0) {
      validationErrors.push({ row: rowNum, errors: rowErrors });
      return;
    }

    entries.push({
      id         : `MH-${Date.now()}-${i}`,
      projectId  : project.id,
      empNumber  : empNumber,
      engineerName: name,
      task       : task,
      comments   : comments,
      date: finalDate, hours: hrs, rate, amount: Math.round(hrs*rate*100)/100
    });
    added++;
  });

  if (validationErrors.length > 0) {
    showCSVValidationModal(added, validationErrors);
  } else {
    showToast(`✓ Successfully imported all ${added} timesheet entries.`);
  }

  if (added > 0) {
    DB.addManHours(entries);
    refreshAfterChange();
  }
  document.getElementById('csvInput').value = '';
}

function showCSVValidationModal(successCount, validationErrors) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay show';
  overlay.style.zIndex = '1100';
  
  const errorRowsHTML = validationErrors.map(e => `
    <div style="padding: 10px 12px; background: var(--surface-2); border: 1px solid var(--border); border-radius: 6px; margin-bottom: 8px; font-size: 12px;">
      <strong style="color: var(--red)">Row ${e.row}:</strong>
      <ul style="margin-top: 4px; padding-left: 16px; list-style-type: disc;">
        ${e.errors.map(err => `<li>${err}</li>`).join('')}
      </ul>
    </div>
  `).join('');

  overlay.innerHTML = `
    <div class="modal-panel" style="max-width: 500px;">
      <div class="modal-header" style="border-bottom: 1px solid var(--border)">
        <h3 class="modal-title" style="color: var(--text-1)">CSV Import Results</h3>
        <button class="modal-close" id="closeCsvValModal">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="width:16px; height:16px"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      <div class="modal-body" style="padding: 20px; max-height: 60vh; overflow-y: auto;">
        <div style="margin-bottom: 16px; padding: 12px; border-radius: 8px; background: ${successCount > 0 ? 'var(--green-50)' : 'var(--red-50)'}; color: ${successCount > 0 ? 'var(--green)' : 'var(--red)'}; font-weight: 600; font-size: 13px;">
          ${successCount > 0 ? `✓ Imported ${successCount} entries successfully.` : '⚠ No entries were imported.'}
          ${validationErrors.length} row(s) failed validation.
        </div>
        <div style="font-weight: 600; font-size: 11px; text-transform: uppercase; color: var(--text-3); margin-bottom: 10px; letter-spacing: 0.5px">Validation Error Log</div>
        <div style="display: flex; flex-direction: column;">
          ${errorRowsHTML}
        </div>
      </div>
      <div class="modal-footer" style="border-top: 1px solid var(--border)">
        <button class="btn btn-primary" id="btnOkCsvVal">Close</button>
      </div>
    </div>
  `;
  
  document.body.appendChild(overlay);
  
  const dismiss = () => overlay.remove();
  overlay.querySelector('#closeCsvValModal').onclick = dismiss;
  overlay.querySelector('#btnOkCsvVal').onclick = dismiss;
}


// ── Non-Man-Hours (Expenses) Tab ───────────────────────────
function renderExpensesTab() {
  const data = DB.getExpenses(project.id).sort((a,b)=>b.date.localeCompare(a.date));
  renderExpTabGauge();
  renderExpTable(data);   // table is DOM-only, renders immediately
  requestAnimationFrame(() => renderExpCharts(data));
}

function renderExpTabGauge() {
  const nm = getNonMhConsumption(project);
  requestAnimationFrame(() => {
    expTabGauge = drawSemiGauge('expTabGauge', expTabGauge, nm.nonMhPct, nm.nonMhHealth.color);
    const pe = document.getElementById('expTabGaugePct');
    if (pe) { pe.textContent = nm.budgetedNonMh > 0 ? `${Math.round(nm.nonMhPct)}%` : '—'; pe.style.color = nm.nonMhHealth.color; }
    const fe = document.getElementById('expTabGaugeFoot');
    if (fe) fe.innerHTML = nm.budgetedNonMh > 0
      ? `${fmt.currency(nm.spentNonMh, true)} <span style="color:var(--text-3)">/ ${fmt.currency(nm.budgetedNonMh, true)} · ${nm.remainingNonMh < 0 ? fmt.currency(Math.abs(nm.remainingNonMh), true) + ' over' : fmt.currency(nm.remainingNonMh, true) + ' left'}</span>`
      : `<span style="color:var(--text-3)">No non-man-hours budget set — add it via Edit Project</span>`;
  });
}

function renderExpCharts(data) {
  // Donut by category
  const cats  = categorySummary(data);
  const dctx  = document.getElementById('expDonut').getContext('2d');
  if (expDonut) expDonut.destroy();
  expDonut = new Chart(dctx, {
    type: 'doughnut',
    data: {
      labels: cats.map(c=>c[0]),
      datasets:[{
        data: cats.map(c=>c[1]),
        backgroundColor: getPalette().slice(0, cats.length),
        borderColor:'transparent', borderWidth:0, hoverOffset:6
      }]
    },
    options:{
      cutout:'68%', responsive:true, maintainAspectRatio:false,
      plugins:{
        legend:{ position:'right', labels:{padding:10,boxWidth:10,usePointStyle:true,pointStyle:'circle',font:{size:11}} },
        tooltip:{ callbacks:{ label: c => ` ${c.label}: ${fmt.currency(c.raw,true)}` } }
      }
    }
  });

  // Bar by month
  const months  = getProjectMonths(project.startDate, project.endDate).slice(-12);
  const mCosts  = monthlyExpCosts(data, months);
  const ebc     = brandColors();
  const bctx    = document.getElementById('expBarChart').getContext('2d');
  if (expBarChart) expBarChart.destroy();
  expBarChart = new Chart(bctx, {
    type: 'bar',
    data: {
      labels: months.map(monthLabel),
      datasets:[{
        label:'Expenses',
        data: mCosts,
        backgroundColor:hexAlpha(ebc.accent,.8), borderColor:ebc.accent,
        borderWidth:0, borderRadius:4, barThickness:'flex', maxBarThickness:24
      }]
    },
    options:{
      responsive:true, maintainAspectRatio:false,
      plugins:{ legend:{display:false}, tooltip:{ callbacks:{ label: c => ` ${fmt.currency(c.raw,true)}` } } },
      scales:{
        x:{ grid:{display:false}, ticks:{font:{size:11}} },
        y:{ grid:{color:ebc.grid}, ticks:{ callback:v=>fmt.currency(v,true), font:{size:11} } }
      }
    }
  });
}

function renderExpTable(data) {
  const pages = Math.max(1, Math.ceil(data.length/PG));
  expPage     = Math.min(expPage, pages);
  const slice = data.slice((expPage-1)*PG, expPage*PG);

  const catColors = {
    Travel:'teal', Accommodation:'gold', Equipment:'green', Materials:'orange', Miscellaneous:'gray'
  };

  document.getElementById('expTableBody').innerHTML = slice.length
    ? slice.map(e => `
        <tr>
          <td class="font-mono" style="font-size:12px">${e.date}</td>
          <td><span class="badge ${catColors[e.category]||'gray'}" style="font-size:11px">${e.category}</span></td>
          <td style="color:var(--text-2)">${e.description}</td>
          <td class="money">${fmt.currency(e.amount)}</td>
          <td class="font-mono" style="font-size:11px;color:var(--text-3)">${e.receipt||'—'}</td>
          <td>
            <div class="action-btns">
              <button class="btn btn-ghost btn-sm btn-icon" onclick="openEditExpense('${e.id}')">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
              </button>
              <button class="btn btn-danger btn-sm btn-icon" onclick="deleteExpEntry('${e.id}')">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/></svg>
              </button>
            </div>
          </td>
        </tr>`)
      .join('')
    : '<tr><td colspan="6" style="text-align:center;color:var(--text-3);padding:30px">No expense entries yet. Click "Add Expense" to record one.</td></tr>';

  renderSmallPagination('expPagination', data.length, pages, expPage, 'expGoPage');
}

function openAddExpense() {
  const form = document.getElementById('addExpenseForm');
  document.getElementById('expFormTitle').textContent = 'Add Expense';
  document.getElementById('editExpId').value   = '';
  document.getElementById('expCategory').value = '';
  document.getElementById('expDate').value     = new Date().toISOString().split('T')[0];
  document.getElementById('expDesc').value     = '';
  document.getElementById('expAmount').value   = '';
  document.getElementById('expReceipt').value  = '';
  form.classList.add('open');
  form.scrollIntoView({ behavior:'smooth', block:'nearest' });
}

function openEditExpense(id) {
  const e = DB.getExpenses(project.id).find(x=>x.id===id);
  if (!e) return;
  document.getElementById('expFormTitle').textContent = 'Edit Expense';
  document.getElementById('editExpId').value   = e.id;
  document.getElementById('expCategory').value = e.category;
  document.getElementById('expDate').value     = e.date;
  document.getElementById('expDesc').value     = e.description;
  document.getElementById('expAmount').value   = e.amount;
  document.getElementById('expReceipt').value  = e.receipt || '';
  document.getElementById('addExpenseForm').classList.add('open');
}

function saveExpense() {
  const cat    = document.getElementById('expCategory').value;
  const date   = document.getElementById('expDate').value;
  const desc   = document.getElementById('expDesc').value.trim();
  const amount = parseFloat(document.getElementById('expAmount').value);
  const receipt= document.getElementById('expReceipt').value.trim();
  const editId = document.getElementById('editExpId').value;

  if (!cat||!date||!desc||!amount) {
    showToast('Please fill in all required fields','error'); return;
  }

  const exp = {
    id         : editId || DB.nextExpId(),
    projectId  : project.id,
    date, category:cat, description:desc, amount, receipt
  };

  DB.saveExpense(exp);
  closeExpenseForm();
  refreshAfterChange();
  showToast(editId ? 'Expense updated' : 'Expense added');
}

function closeExpenseForm() {
  document.getElementById('addExpenseForm').classList.remove('open');
}

function deleteExpEntry(id) {
  confirmAction('Remove this expense entry?', () => {
    DB.deleteExpense(id);
    refreshAfterChange();
    showToast('Expense removed');
  });
}

// ── Reports Tab ────────────────────────────────────────────
function renderReportsTab() {
  const costs   = DB.getProjectCosts(project.id);
  const mhData  = DB.getManHours(project.id);
  const expData = DB.getExpenses(project.id);

  // Budget burn-down chart
  const months     = getProjectMonths(project.startDate, project.endDate);
  const mhMon      = monthlyMhCosts(mhData,  months);
  const expMon     = monthlyExpCosts(expData, months);
  const actualCum  = [];
  let runSum = 0;
  months.forEach((_, i) => {
    runSum += (mhMon[i]||0) + (expMon[i]||0);
    actualCum.push(runSum);
  });

  // Planned = straight line from 0 → budget over project months
  const planned = months.map((_, i) => Math.round(project.budget / (months.length-1 || 1) * i));

  const rbc  = brandColors();
  const bctx = document.getElementById('burnChart').getContext('2d');
  if (burnChart) burnChart.destroy();
  burnChart = new Chart(bctx, {
    type: 'line',
    data: {
      labels: months.map(monthLabel),
      datasets: [
        {
          label:'Planned Spend', data:planned,
          borderColor:rbc.text3, backgroundColor:'transparent',
          borderWidth:1.5, borderDash:[6,4], pointRadius:0, tension:0
        },
        {
          label:'Actual Cumulative', data:actualCum,
          borderColor:rbc.brand, backgroundColor:hexAlpha(rbc.brand,.08),
          borderWidth:2.5, fill:true, tension:.4, pointRadius:0, pointHoverRadius:5,
          pointBackgroundColor:rbc.brand, pointBorderColor:'#fff', pointBorderWidth:2
        }
      ]
    },
    options:{
      responsive:true, maintainAspectRatio:false,
      interaction:{mode:'index',intersect:false},
      plugins:{
        legend:{ labels:{padding:16,boxWidth:10,usePointStyle:true,pointStyle:'circle'} },
        tooltip:{ callbacks:{ label: c => ` ${c.dataset.label}: ${fmt.currency(c.raw,true)}` } }
      },
      scales:{
        x:{ grid:{color:rbc.grid}, ticks:{font:{size:11}} },
        y:{ grid:{color:rbc.grid},
            ticks:{ callback:v=>fmt.currency(v,true), font:{size:11} },
            max: project.budget * 1.05 }
      }
    }
  });

  // Summary table
  document.getElementById('reportSummaryBody').innerHTML = [
    { cat:'Budget', amt: project.budget,       pct:100 },
    { cat:'Man-Hours Cost',  amt: costs.manHoursCost,    pct: costs.total > 0 ? costs.manHoursCost/costs.total*100 : 0 },
    { cat:'Non-Man-Hours',   amt: costs.expensesCost,    pct: costs.total > 0 ? costs.expensesCost/costs.total*100 : 0 },
    { cat:'Total Spent',     amt: costs.total,           pct: project.budget > 0 ? costs.total/project.budget*100 : 0 },
    { cat:'Balance',         amt: project.budget-costs.total, pct: project.budget > 0 ? (project.budget-costs.total)/project.budget*100 : 0 }
  ].map(r => `
    <tr>
      <td style="font-weight:500">${r.cat}</td>
      <td class="money">${fmt.currency(r.amt)}</td>
      <td><div class="progress-track" style="height:4px;min-width:70px">
        <div class="progress-fill teal" style="width:${Math.min(Math.abs(r.pct),100).toFixed(1)}%;background:var(--brand);box-shadow:none"></div>
      </div><span style="font-size:10px;color:var(--text-3)">${r.pct.toFixed(1)}%</span></td>
    </tr>`).join('');

  // Category breakdown
  const cats = categorySummary(expData);
  document.getElementById('reportCatBody').innerHTML = cats.length
    ? cats.map(([cat, total]) => {
        const count = expData.filter(e=>e.category===cat).length;
        return `<tr>
          <td><span class="badge gray" style="font-size:11px">${cat}</span></td>
          <td class="money">${fmt.currency(total)}</td>
          <td style="font-family:'IBM Plex Mono',monospace;font-size:12px;color:var(--text-2)">${count}</td>
        </tr>`;
      }).join('')
    : '<tr><td colspan="3" style="text-align:center;color:var(--text-3);padding:20px">No expense data</td></tr>';
}

// ── Edit Modal ─────────────────────────────────────────────
function openEditModal() {
  const p = project;
  document.getElementById('editProjId').value = p.id;
  document.getElementById('editPrId').value   = p.id;
  document.getElementById('editName').value   = p.name;
  document.getElementById('editClient').value = p.client;
  document.getElementById('editStart').value  = p.startDate || '';
  document.getElementById('editEnd').value    = p.endDate   || '';
  if(document.getElementById('editRevised')) document.getElementById('editRevised').value = p.revisedDate || '';
  if (document.getElementById('editWorkOrder')) document.getElementById('editWorkOrder').value = (p.workOrderValue != null ? p.workOrderValue : (p.budget || ''));
  document.getElementById('editBudget').value = p.budget    || '';
  if (document.getElementById('editBudgetedHours')) document.getElementById('editBudgetedHours').value = p.budgetedHours || '';
  if (document.getElementById('editBudgetedNonMh')) document.getElementById('editBudgetedNonMh').value = (p.budgetedNonMh != null ? p.budgetedNonMh : '');
  document.getElementById('editDesc').value   = p.desc      || '';
  document.getElementById('editStatus').value = p.status    || 'active';
  const stageEl = document.getElementById('editStage');
  if (stageEl) {
    stageEl.innerHTML = stageOptionsHTML(p.stage || 'kom');
    stageEl.onchange = () => {
      if (stageEl.value === FINAL_STAGE_KEY) document.getElementById('editStatus').value = 'completed';
    };
  }
  if (document.getElementById('editProjectType')) {
    document.getElementById('editProjectType').value = getProjectType(p);
    projToggleType();
  }
  openModal('modalEdit');
}

// Toggle stage vs milestone-note in the project-detail edit modal.
function projToggleType() {
  const sel = document.getElementById('editProjectType');
  if (!sel) return;
  const isMs = sel.value === 'milestone';
  if (document.getElementById('editStageGroup'))   document.getElementById('editStageGroup').style.display   = isMs ? 'none' : '';
  if (document.getElementById('editMilestoneNote')) document.getElementById('editMilestoneNote').style.display = isMs ? '' : 'none';
}

function saveEdit() {
  const stageEl = document.getElementById('editStage');
  const stage   = stageEl ? stageEl.value : project.stage;
  const projectType = document.getElementById('editProjectType') ? document.getElementById('editProjectType').value : getProjectType(project);
  let status    = document.getElementById('editStatus').value;
  if (projectType === 'standard' && stage === FINAL_STAGE_KEY) status = 'completed'; // final stage → completed
  const updated = {
    ...project,
    name     : document.getElementById('editName').value.trim(),
    client   : document.getElementById('editClient').value.trim(),
    startDate: document.getElementById('editStart').value,
    endDate  : document.getElementById('editEnd').value,
    revisedDate: document.getElementById('editRevised') ? document.getElementById('editRevised').value : project.revisedDate,
    workOrderValue: parseFloat(document.getElementById('editWorkOrder') ? document.getElementById('editWorkOrder').value : '') || project.workOrderValue || project.budget,
    budget   : parseFloat(document.getElementById('editBudget').value)||project.budget,
    budgetedHours: parseFloat(document.getElementById('editBudgetedHours') ? document.getElementById('editBudgetedHours').value : '') || project.budgetedHours,
    budgetedNonMh: (document.getElementById('editBudgetedNonMh') && document.getElementById('editBudgetedNonMh').value !== '' ? parseFloat(document.getElementById('editBudgetedNonMh').value) : project.budgetedNonMh),
    status, stage, projectType,
    desc     : document.getElementById('editDesc').value.trim()
  };
  if (projectType === 'milestone' && !(Array.isArray(updated.milestones) && updated.milestones.length)) {
    updated.milestones = [makeMilestone(1, 0)];
  }
  DB.saveProject(updated);
  project = updated;
  closeModal('modalEdit');
  refreshAfterChange();
  showToast('Project updated');
}

// ── Refresh After Data Change ──────────────────────────────
function refreshAfterChange() {
  project = DB.getProject(project.id);
  renderHeader();
  renderSummaryCards();
  syncMilestoneTabVisibility();
  const activeTab = document.querySelector('.tab-panel.active');
  if (!activeTab) return;
  const id = activeTab.id;
  // renderManHoursTab / renderExpensesTab already use RAF internally for charts
  if (id==='tabOverview')  renderOverviewTab();
  if (id==='tabManHours')  renderManHoursTab();
  if (id==='tabExpenses')  renderExpensesTab();
  if (id==='tabMilestones') renderMilestonesTab();
  if (id==='tabReports')   renderReportsTab();
}

// ── Milestones Tab (Design-Engineering projects) ───────────
// Show the Milestones tab button only for milestone-type projects.
function syncMilestoneTabVisibility() {
  const btn = document.getElementById('tabBtnMilestones');
  if (!btn) return;
  const isMs = getProjectType(project) === 'milestone';
  btn.style.display = isMs ? '' : 'none';
  if (isMs) {
    const s = getMilestoneSummary(project);
    document.getElementById('msCount').textContent = `${s.completed}/${s.total}`;
  } else if (document.getElementById('tabMilestones').classList.contains('active')) {
    // If type was switched away while on the tab, fall back to Overview.
    document.querySelector('.tab-btn[data-tab="tabOverview"]').click();
  }
}

function _saveMilestones(milestones) {
  project = { ...project, milestones };
  // Auto-complete the project once every milestone is done.
  const s = getMilestoneSummary(project);
  if (s.total > 0 && s.allDone) project.status = 'completed';
  DB.saveProject(project);
  refreshAfterChange();
}

function addMilestone() {
  const list = Array.isArray(project.milestones) ? project.milestones.slice() : [];
  list.push(makeMilestone(list.length + 1, 0));
  _saveMilestones(list);
  showToast(`Milestone ${list.length} added`);
}

// Inline payment edit (called on input change in the table).
function updateMilestonePayment(id, value) {
  const list = (project.milestones || []).map(m =>
    m.id === id ? { ...m, payment: Number(value) || 0 } : m);
  _saveMilestones(list);
}

// Mark a milestone complete → prompt for a comment first (stage change).
function completeMilestone(id) {
  openMsCommentModal(id, 'complete');
}

// Toggle payment received for a milestone (stamps/clears the date).
function toggleMilestonePayment(id) {
  const today = new Date().toISOString().split('T')[0];
  const list = (project.milestones || []).map(m => {
    if (m.id !== id) return m;
    const received = !m.paymentReceived;
    return { ...m, paymentReceived: received, paymentDate: received ? today : '' };
  });
  _saveMilestones(list);
  const m = list.find(x => x.id === id);
  showToast(m.paymentReceived ? `Payment received for ${m.label}` : `Payment cleared for ${m.label}`);
}

function deleteMilestone(id) {
  const m = (project.milestones || []).find(x => x.id === id);
  confirmAction(`Delete <strong>${m ? m.label : 'this milestone'}</strong>? Its payment and comments will be removed.`, () => {
    let list = (project.milestones || []).filter(x => x.id !== id);
    // Re-label so they stay sequential (Milestone 1..N).
    list = list.map((mm, i) => ({ ...mm, label: 'Milestone ' + (i + 1) }));
    _saveMilestones(list);
    showToast('Milestone removed', 'error');
  });
}

// ── Comment modal (complete-with-comment + comment log) ────
function openMsCommentModal(id, mode) {
  const m = (project.milestones || []).find(x => x.id === id);
  if (!m) return;
  document.getElementById('msCommentMsId').value = id;
  document.getElementById('msCommentMode').value = mode;
  document.getElementById('msCommentTitle').textContent =
    mode === 'complete' ? `Complete ${m.label}` : `${m.label} — Comments`;
  document.getElementById('msCommentLabel').textContent =
    mode === 'complete' ? 'What worked in this milestone? (saved to the log)' : 'Add a comment';
  document.getElementById('msCommentText').value = '';
  // Render existing comment log
  const log = document.getElementById('msCommentLog');
  const comments = Array.isArray(m.comments) ? m.comments : [];
  log.innerHTML = comments.length
    ? comments.map(c => `
        <div class="ms-comment-item">
          <div class="ms-comment-meta">${fmt.date(c.ts)}</div>
          <div class="ms-comment-text">${(c.text || '').replace(/</g,'&lt;')}</div>
        </div>`).join('')
    : '<div style="color:var(--text-3);font-size:12px;font-style:italic;padding:4px 0 10px">No comments yet.</div>';
  openModal('modalMsComment');
}

function saveMsComment() {
  const id   = document.getElementById('msCommentMsId').value;
  const mode = document.getElementById('msCommentMode').value;
  const text = document.getElementById('msCommentText').value.trim();
  const today = new Date().toISOString().split('T')[0];

  if (mode === 'complete' && !text) {
    showToast('Please add a brief comment on what worked before completing.', 'error');
    return;
  }
  const list = (project.milestones || []).map(m => {
    if (m.id !== id) return m;
    const comments = Array.isArray(m.comments) ? m.comments.slice() : [];
    if (text) comments.push({ text, ts: today });
    const next = { ...m, comments };
    if (mode === 'complete') { next.completed = true; next.completedDate = today; }
    return next;
  });
  closeModal('modalMsComment');
  _saveMilestones(list);
  showToast(mode === 'complete' ? 'Milestone completed' : 'Comment added');
}

function renderMilestonesTab() {
  const s = getMilestoneSummary(project);
  const cur = getCurrency();

  // Payment summary + WO-value reconciliation warning (payments reconcile to
  // the Work Order Value — the contract value the client pays in instalments).
  const wo = Number(project.workOrderValue != null ? project.workOrderValue : project.budget) || 0;
  const diff = s.totalPayment - wo;
  const mism = wo > 0 && Math.abs(diff) > 0.5;
  const recvPct = s.totalPayment > 0 ? (s.receivedPayment / s.totalPayment) * 100 : 0;
  document.getElementById('msSummary').innerHTML = `
    <div class="ms-summary-stats">
      <div><div class="ms-stat-val">${s.completed}/${s.total}</div><div class="ms-stat-lbl">Milestones done</div></div>
      <div><div class="ms-stat-val">${fmt.currency(s.receivedPayment, true, cur)}</div><div class="ms-stat-lbl">Payment received</div></div>
      <div><div class="ms-stat-val">${fmt.currency(s.totalPayment, true, cur)}</div><div class="ms-stat-lbl">Planned payments</div></div>
      <div><div class="ms-stat-val">${fmt.currency(wo, true, cur)}</div><div class="ms-stat-lbl">Work Order Value</div></div>
    </div>
    <div class="ms-pay-track"><div class="ms-pay-fill" style="width:${Math.min(100, recvPct)}%"></div></div>
    <div style="font-size:11px;color:var(--text-3);margin-top:4px">${fmt.pct(recvPct)} of planned payments received</div>
    ${mism ? `<div class="ms-warn">⚠ Planned milestone payments (${fmt.currency(s.totalPayment, true, cur)}) ${diff > 0 ? 'exceed' : 'fall short of'} the Work Order Value by ${fmt.currency(Math.abs(diff), true, cur)}.</div>` : ''}
  `;

  // Milestone rows
  const body = document.getElementById('milestonesBody');
  if (!s.total) {
    body.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-3);padding:20px">No milestones yet. Click “Add Milestone”.</td></tr>`;
    return;
  }
  body.innerHTML = s.list.map((m, i) => {
    const isCurrent = i === s.currentIndex && !s.allDone;
    const statusBadge = m.completed
      ? '<span class="badge green" style="font-size:10px">Completed</span>'
      : isCurrent
        ? '<span class="badge" style="font-size:10px;background:#0D94881A;color:#0D9488;border-color:#0D948855">In progress</span>'
        : '<span class="badge gray" style="font-size:10px">Pending</span>';
    const payBadge = m.paymentReceived
      ? `<span class="badge green" style="font-size:10px">Received ${m.paymentDate ? '· ' + fmt.date(m.paymentDate) : ''}</span>`
      : '<span class="badge gold" style="font-size:10px">Awaiting</span>';
    const cCount = Array.isArray(m.comments) ? m.comments.length : 0;
    return `
      <tr>
        <td style="font-weight:600">${m.label}${m.completedDate ? `<div style="font-size:10px;color:var(--text-3);font-weight:400">done ${fmt.date(m.completedDate)}</div>` : ''}</td>
        <td><input type="number" class="form-input ms-pay-input" value="${m.payment || 0}" min="0" onchange="updateMilestonePayment('${m.id}', this.value)"></td>
        <td>${statusBadge}</td>
        <td>
          <label class="ms-pay-toggle">
            <input type="checkbox" ${m.paymentReceived ? 'checked' : ''} onchange="toggleMilestonePayment('${m.id}')">
            ${payBadge}
          </label>
        </td>
        <td><button class="btn btn-ghost btn-sm" onclick="openMsCommentModal('${m.id}','log')">💬 ${cCount}</button></td>
        <td style="text-align:right;white-space:nowrap">
          ${m.completed ? '' : `<button class="btn btn-outline btn-sm" onclick="completeMilestone('${m.id}')" title="Mark complete">Complete</button>`}
          <button class="btn btn-danger btn-sm btn-icon" onclick="deleteMilestone('${m.id}')" title="Delete">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/></svg>
          </button>
        </td>
      </tr>`;
  }).join('');
}

// ── Export ─────────────────────────────────────────────────
function exportMH() {
  exportCSV(DB.getManHours(project.id).map(m => ({
    Date: m.date, 'Engineer Name': m.engineerName, Designation: m.designation,
    Hours: m.hours, 'Rate (USD/hr)': m.rate, 'Amount (USD)': m.amount
  })), `${project.id}_manhours.csv`);
}

function exportExp() {
  exportCSV(DB.getExpenses(project.id).map(e => ({
    Date: e.date, Category: e.category, Description: e.description,
    'Amount (USD)': e.amount, 'Receipt #': e.receipt
  })), `${project.id}_expenses.csv`);
}

function exportFull() {
  const costs = DB.getProjectCosts(project.id);
  const rows  = [
    { Section:'PROJECT', Field:'PR Number',   Value: project.id },
    { Section:'PROJECT', Field:'Name',        Value: project.name },
    { Section:'PROJECT', Field:'Client',      Value: project.client },
    { Section:'PROJECT', Field:'Budget (USD)',Value: project.budget },
    { Section:'PROJECT', Field:'Status',      Value: project.status },
    { Section:'COSTS',   Field:'Man-Hrs Cost',Value: costs.manHoursCost },
    { Section:'COSTS',   Field:'Other Exp.',  Value: costs.expensesCost },
    { Section:'COSTS',   Field:'Total Spent', Value: costs.total },
    { Section:'COSTS',   Field:'Remaining',   Value: project.budget - costs.total },
    ...DB.getManHours(project.id).map(m => ({ Section:'MAN-HOURS', Field:`${m.date} — ${m.engineerName}`, Value: m.amount })),
    ...DB.getExpenses(project.id).map(e => ({ Section:'EXPENSES',  Field:`${e.date} — ${e.category}`,     Value: e.amount }))
  ];
  exportCSV(rows, `${project.id}_full_report.csv`);
}

// ── Helpers ────────────────────────────────────────────────
function renderSmallPagination(containerId, total, pages, current, fnName) {
  const el = document.getElementById(containerId);
  if (total <= PG) { el.innerHTML=''; return; }
  const s = (current-1)*PG+1, e = Math.min(current*PG, total);
  let btns = `<button class="page-btn" onclick="${fnName}(${current-1})" ${current<=1?'disabled':''}>‹</button>`;
  for (let i=1;i<=pages;i++)
    btns += `<button class="page-btn ${i===current?'active':''}" onclick="${fnName}(${i})">${i}</button>`;
  btns += `<button class="page-btn" onclick="${fnName}(${current+1})" ${current>=pages?'disabled':''}>›</button>`;
  el.innerHTML = `<span class="page-info">Showing ${s}–${e} of ${total}</span><div class="page-btns">${btns}</div>`;
}

function openModal(id)  { document.getElementById(id).classList.add('show'); }
function closeModal(id) { document.getElementById(id).classList.remove('show'); }
