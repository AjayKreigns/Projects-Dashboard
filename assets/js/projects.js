// ============================================================
// PR Dashboard — Project Registry Page
// Author: Ajaykumar K
// ============================================================

let sortCol    = 'status';
let sortDir    = 'asc';
let statusChipFilter = '';
let activeMhProjectId = null;

// ── Infinite scroll state ──────────────────────────────────
const BATCH   = 20;
let allRows   = [];   // full filtered+sorted result set
let rendered  = 0;    // how many rows currently in DOM
let scrollObserver = null;

// ── Bootstrap ─────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  applyChartDefaults();
  initSidebar();
  initNavIndicator();
  initPageTransitions();
  document.getElementById('topbarDate').textContent = todayStr();

  renderStatusStrip();
  renderTable();

  // Re-render on theme change so JS-generated row colors match the new theme
  document.addEventListener('themechange', () => {
    applyChartDefaults();
    renderTable();
  });

  // Search + filters
  document.getElementById('searchInput').addEventListener('input', () => { currentPage=1; renderTable(); });
  document.getElementById('statusFilter').addEventListener('change',  () => { currentPage=1; renderTable(); });
  document.getElementById('healthFilter').addEventListener('change',  () => { currentPage=1; renderTable(); });

  // Modal close buttons
  document.querySelectorAll('[data-close]').forEach(btn =>
    btn.addEventListener('click', () => closeModal(btn.dataset.close))
  );
  document.querySelectorAll('.modal-overlay').forEach(m =>
    m.addEventListener('click', e => { if (e.target===m) closeModal(m.id); })
  );

  // New project
  document.getElementById('btnNewProject').addEventListener('click', openNewModal);
  document.getElementById('btnSaveNew').addEventListener('click', saveNewProject);
  document.getElementById('btnSaveEdit').addEventListener('click', saveEditProject);

  // Picking the final stage flips the Status dropdown to Completed live, so the
  // auto-complete is visible before saving (the save handlers enforce it too).
  [['newStage','newStatus'], ['editStage','editStatus']].forEach(([stageId, statusId]) => {
    const stageEl = document.getElementById(stageId);
    if (stageEl) stageEl.addEventListener('change', () => {
      if (stageEl.value === FINAL_STAGE_KEY) document.getElementById(statusId).value = 'completed';
    });
  });

  // Bulk import
  const importInput = document.getElementById('importProjectsInput');
  if (importInput) {
    document.getElementById('btnImportProjects').addEventListener('click', () => importInput.click());
    importInput.addEventListener('change', (e) => {
      if (e.target.files[0]) parseProjectExcel(e.target.files[0]);
      importInput.value = '';
    });
  }

  // Manual MH
  document.getElementById('btnSaveMH').addEventListener('click', saveManualMH);
  document.getElementById('mhHours').addEventListener('input', updateMhAmount);
  document.getElementById('mhRate').addEventListener('input',  updateMhAmount);
  document.getElementById('mhEngineer').addEventListener('change', fillDesignationFromHistory);
  // Sort columns
  document.querySelectorAll('.data-table th[data-sort]').forEach(th =>
    th.addEventListener('click', () => {
      const col = th.dataset.sort;
      sortDir = sortCol===col ? (sortDir==='asc'?'desc':'asc') : 'asc';
      sortCol = col;
      document.querySelectorAll('.data-table th').forEach(h=>h.classList.remove('sorted'));
      th.classList.add('sorted');
      renderTable();
    })
  );
});

// ── Status summary strip ───────────────────────────────────
function renderStatusStrip() {
  const all       = DB.getProjects();
  const counts    = {
    all      : all.length,
    active   : all.filter(p=>p.status==='active').length,
    'on-hold': all.filter(p=>p.status==='on-hold').length,
    completed: all.filter(p=>p.status==='completed').length
  };
  const chips = [
    { key:'',          label:'All Projects',  num: counts.all,         dot:'var(--brand)',  dotBg:'var(--brand-50)' },
    { key:'active',    label:'Active',        num: counts.active,      dot:'var(--green)',  dotBg:'var(--green-50)' },
    { key:'on-hold',   label:'On Hold',       num: counts['on-hold'],  dot:'var(--orange)', dotBg:'var(--orange-50)' },
    { key:'completed', label:'Completed',     num: counts.completed,   dot:'var(--text-3)', dotBg:'var(--surface-3)' }
  ];

  document.getElementById('statusStrip').innerHTML = chips.map(c => `
    <div class="status-chip ${statusChipFilter===c.key?'active-filter':''}" onclick="setChipFilter('${c.key}')">
      <div style="width:8px;height:8px;border-radius:50%;background:${c.dot};flex-shrink:0"></div>
      <div>
        <div class="status-chip-num">${c.num}</div>
        <div class="status-chip-label">${c.label}</div>
      </div>
    </div>`).join('');
}

function setChipFilter(key) {
  statusChipFilter = key;
  // Sync the dropdown too
  const dd = document.getElementById('statusFilter');
  if (dd) dd.value = key;
  currentPage = 1;
  renderStatusStrip();
  renderTable();
}

// ── Projects Table with Infinite Scroll ───────────────────
function renderTable() {
  const query  = document.getElementById('searchInput').value.toLowerCase();
  const status = document.getElementById('statusFilter').value || statusChipFilter;
  const health = document.getElementById('healthFilter').value;

  let rows = DB.getProjects().map(p => {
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
    return { ...p, ...costs, ...getMhConsumption(p), ...getNonMhConsumption(p), pct: Math.round(pct*10)/10, health: getHealth(timePct, daysRemaining), timePct, daysRemaining };
  });

  if (query)  rows = rows.filter(r =>
    (r.id || '').toLowerCase().includes(query) ||
    (r.name || '').toLowerCase().includes(query) ||
    (r.client || '').toLowerCase().includes(query)
  );
  if (status) rows = rows.filter(r => r.status === status);
  if (health) rows = rows.filter(r => r.health.cls === health);

  rows.sort((a,b) => {
    let av = a[sortCol], bv = b[sortCol];
    if (['pct','budget','total','daysRemaining','timePct'].includes(sortCol)) { av=+av||0; bv=+bv||0; }
    else { av=String(av||'').toLowerCase(); bv=String(bv||'').toLowerCase(); }
    if (av < bv) return sortDir==='asc'?-1:1;
    if (av > bv) return sortDir==='asc'?1:-1;
    return 0;
  });

  allRows  = rows;
  rendered = 0;

  document.getElementById('tableCount').textContent =
    `${rows.length} project${rows.length!==1?'s':''} · sorted by ${sortCol}`;

  const tbody = document.getElementById('tableBody');
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="13"><div class="empty-state">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z"/></svg>
      <h3>No projects found</h3><p>Try adjusting your search or filters.</p>
    </div></td></tr>`;
    hideSentinel();
    return;
  }

  tbody.innerHTML = '';
  appendRows();          // render first batch
  initScrollObserver();  // watch for bottom
}

function rowHTML(r) {
  const h   = r.health;
  const bal = r.budget - r.total;
  const statusMap = { active:'teal', completed:'gray', 'on-hold':'gold' };
  const sbadge = statusMap[r.status] || 'gray';
  const slabel = r.status==='on-hold' ? 'On Hold' : r.status.charAt(0).toUpperCase()+r.status.slice(1);

  let daysHtml = '';
  if (r.daysRemaining === -999999) {
    daysHtml = '<span style="color:var(--text-3)">—</span>';
  } else if (r.daysRemaining < 0) {
    daysHtml = `<span style="color:var(--red);font-weight:600">${Math.abs(r.daysRemaining)} days overdue</span>`;
  } else {
    daysHtml = `<span style="color:var(--${h.cls});font-weight:600">${r.daysRemaining === 0 ? 'Today' : r.daysRemaining + ' days left'}</span>`;
  }

  return `
  <tr onclick="openProject('${r.id}')">
    <td><span class="pr-badge">${r.id}</span></td>
    <td>
      <div class="proj-name truncate" style="max-width:200px">${r.name}</div>
      <div class="proj-client">${r.client}</div>
    </td>
    <td style="color:var(--text-2);font-size:12px">${r.client}</td>
    <td style="color:var(--text-2);font-size:12px">${fmt.date(r.startDate)}</td>
    <td style="color:var(--text-2);font-size:12px">
      ${fmt.date(r.endDate)}
      ${r.revisedDate ? `<br><span style="color:var(--orange);font-weight:500">${fmt.date(r.revisedDate)}</span>` : ''}
    </td>
    <td style="color:var(--text-2);font-size:12px">${daysHtml}</td>
    <td class="money">${fmt.currency(r.budget,true,r.currency)}</td>
    <td class="money muted">${fmt.currency(r.manHoursCost,true,r.currency)}</td>
    <td class="money muted">${fmt.currency(r.expensesCost,true,r.currency)}</td>
    <td class="money">${fmt.currency(r.total,true,r.currency)}</td>
    <td class="money ${bal<0?'red':'green'}">${fmt.currency(Math.abs(bal),true,r.currency)}${bal<0?' over':''}</td>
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
      <div style="display:flex;flex-direction:column;gap:4px;align-items:flex-start">
        <span class="badge ${sbadge}"><span class="badge-dot ${sbadge}"></span>${slabel}</span>
        ${stageDisplayHTML(r)}
      </div>
    </td>
    <td onclick="event.stopPropagation()">
      <div style="display:flex;gap:4px">
        <button class="btn btn-ghost btn-sm btn-icon" title="View" onclick="openProject('${r.id}')">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
        </button>
        <button class="btn btn-outline btn-sm btn-icon" title="Add man-hours" onclick="openMhModal('${r.id}')">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
        </button>
        <button class="btn btn-ghost btn-sm btn-icon" title="Edit" onclick="openEditModal('${r.id}')">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
        </button>
        <button class="btn btn-danger btn-sm btn-icon" title="Delete" onclick="deleteProject('${r.id}','${(r.name||'').replace(/'/g,"\\'")}')">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/></svg>
        </button>
      </div>
    </td>
  </tr>`;
}

function appendRows() {
  const batch  = allRows.slice(rendered, rendered + BATCH);
  if (!batch.length) { hideSentinel(); return; }
  const tbody  = document.getElementById('tableBody');
  tbody.insertAdjacentHTML('beforeend', batch.map(rowHTML).join(''));
  rendered += batch.length;
  if (rendered >= allRows.length) hideSentinel();
  else showSentinel();
}

function initScrollObserver() {
  if (scrollObserver) scrollObserver.disconnect();
  const sentinel = document.getElementById('scrollSentinel');
  if (!sentinel) return;
  scrollObserver = new IntersectionObserver(entries => {
    if (entries[0].isIntersecting && rendered < allRows.length) appendRows();
  }, { rootMargin:'120px' });
  scrollObserver.observe(sentinel);
}

function showSentinel() {
  const s = document.getElementById('scrollSentinel');
  if (s) s.style.display = 'flex';
}
function hideSentinel() {
  const s = document.getElementById('scrollSentinel');
  if (s) s.style.display = 'none';
}

function openProject(id) { window.location.href = `project.html?id=${id}`; }

// Show/hide stage vs milestone controls based on the chosen Project Type.
function toggleProjType(which) {
  if (which === 'new') {
    const isMs = document.getElementById('newProjectType').value === 'milestone';
    document.getElementById('newStageGroup').style.display     = isMs ? 'none' : '';
    document.getElementById('newMilestoneGroup').style.display = isMs ? '' : 'none';
  } else {
    const isMs = document.getElementById('editProjectType').value === 'milestone';
    document.getElementById('editStageGroup').style.display    = isMs ? 'none' : '';
    document.getElementById('editMilestoneNote').style.display = isMs ? '' : 'none';
  }
}

// ── New Project ────────────────────────────────────────────
function openNewModal() {
  document.getElementById('newPrId').value   = '';
  document.getElementById('newName').value   = '';
  document.getElementById('newClient').value = '';
  document.getElementById('newDesc').value   = '';
  document.getElementById('newWorkOrder').value = '';
  document.getElementById('newBudget').value = '';
  document.getElementById('newStatus').value = 'active';
  document.getElementById('newStage').innerHTML = stageOptionsHTML('', 'e.g. KOM'); // hint; defaults to KOM if untouched
  document.getElementById('newProjectType').value = 'standard';
  if (document.getElementById('newMilestoneCount')) document.getElementById('newMilestoneCount').value = '3';
  toggleProjType('new');
  const today = new Date().toISOString().split('T')[0];
  document.getElementById('newStart').value  = today;
  document.getElementById('newEnd').value    = '';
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
  let status = document.getElementById('newStatus').value;
  const projectType = document.getElementById('newProjectType').value;
  const stage  = document.getElementById('newStage').value || 'kom'; // default if left on the hint
  const currencyEl = document.getElementById('newCurrency');
  const currency = currencyEl ? currencyEl.value : 'INR';
  const locEl = document.getElementById('newLocation');
  const location = locEl ? locEl.value.trim() : 'India';
  const desc   = document.getElementById('newDesc').value.trim();

  if (!name||!client||!start||!end||!workOrderValue||!budget||!budgetedHours||isNaN(budgetedNonMh)) {
    showToast('Please fill in all required fields (incl. Work Order Value, Budget & Budgeted hours)','error'); return;
  }
  // Standard projects: reaching the final stage marks the project completed.
  if (projectType === 'standard' && stage === FINAL_STAGE_KEY) status = 'completed';
  const typedId = document.getElementById('newPrId').value.trim();
  const finalId = typedId || DB.nextProjectId();
  if (DB.getProject(finalId)) {
    showToast(`PR number "${finalId}" already exists.`,'error'); return;
  }
  const proj = {
    id: finalId, name, client, desc,
    startDate:start, endDate:end, revisedDate:revised, workOrderValue, budget, budgetedHours, budgetedNonMh, currency, status,
    projectType,
    stage: projectType === 'milestone' ? '' : stage,
    location,
    createdAt: new Date().toISOString().split('T')[0]
  };
  if (projectType === 'milestone') {
    const n = Math.max(1, parseInt(document.getElementById('newMilestoneCount').value, 10) || 1);
    proj.milestones = Array.from({ length: n }, (_, i) => makeMilestone(i + 1, 0));
  }
  DB.saveProject(proj);
  closeModal('modalNew');
  showToast(`Project ${proj.id} created`);
  renderStatusStrip();
  renderTable();
}

// ── Edit Project ───────────────────────────────────────────
function openEditModal(id) {
  const p = DB.getProject(id);
  if (!p) return;
  document.getElementById('editProjId').value = p.id;
  document.getElementById('editPrId').value   = p.id;
  document.getElementById('editName').value   = p.name   || '';
  document.getElementById('editClient').value = p.client || '';
  document.getElementById('editStart').value  = p.startDate || '';
  document.getElementById('editEnd').value    = p.endDate   || '';
  if(document.getElementById('editRevised')) document.getElementById('editRevised').value = p.revisedDate || '';
  document.getElementById('editWorkOrder').value = (p.workOrderValue != null ? p.workOrderValue : (p.budget || ''));
  document.getElementById('editBudget').value = p.budget    || '';
  document.getElementById('editBudgetedHours').value = p.budgetedHours || '';
  document.getElementById('editBudgetedNonMh').value = (p.budgetedNonMh != null ? p.budgetedNonMh : '');
  if(document.getElementById('editCurrency')) document.getElementById('editCurrency').value = p.currency || 'INR';
  document.getElementById('editDesc').value   = p.desc      || '';
  document.getElementById('editStatus').value = p.status    || 'active';
  document.getElementById('editStage').innerHTML = stageOptionsHTML(p.stage || 'kom');
  document.getElementById('editProjectType').value = getProjectType(p);
  toggleProjType('edit');
  openModal('modalEdit');
}

function saveEditProject() {
  const id = document.getElementById('editProjId').value;
  const p  = DB.getProject(id);
  if (!p) return;
  const currencyEl = document.getElementById('editCurrency');
  const projectType = document.getElementById('editProjectType').value;
  const stage  = document.getElementById('editStage').value;
  let status   = document.getElementById('editStatus').value || p.status;
  if (projectType === 'standard' && stage === FINAL_STAGE_KEY) status = 'completed'; // final stage → completed
  const updated = {
    ...p,
    name     : document.getElementById('editName').value.trim()   || p.name,
    client   : document.getElementById('editClient').value.trim() || p.client,
    startDate: document.getElementById('editStart').value  || p.startDate,
    endDate  : document.getElementById('editEnd').value    || p.endDate,
    revisedDate: document.getElementById('editRevised') ? document.getElementById('editRevised').value : p.revisedDate,
    workOrderValue : parseFloat(document.getElementById('editWorkOrder').value) || p.workOrderValue || p.budget,
    budget   : parseFloat(document.getElementById('editBudget').value) || p.budget,
    budgetedHours: parseFloat(document.getElementById('editBudgetedHours').value) || p.budgetedHours,
    budgetedNonMh: (document.getElementById('editBudgetedNonMh').value !== '' ? parseFloat(document.getElementById('editBudgetedNonMh').value) : p.budgetedNonMh),
    currency : currencyEl ? currencyEl.value : (p.currency || 'INR'),
    status, stage, projectType,
    desc     : document.getElementById('editDesc').value.trim()
  };
  // Switching to milestone type with none defined yet → seed Milestone 1.
  if (projectType === 'milestone' && !(Array.isArray(updated.milestones) && updated.milestones.length)) {
    updated.milestones = [makeMilestone(1, 0)];
  }
  DB.saveProject(updated);
  closeModal('modalEdit');
  showToast(`${id} updated`);
  renderStatusStrip();
  renderTable();
}

// ── Delete Project ─────────────────────────────────────────
function deleteProject(id, name) {
  confirmAction(`Delete <strong>${name}</strong>?<br><span style="font-size:12px;color:var(--text-3)">All man-hours and expenses will also be removed.</span>`, () => {
    DB.deleteProject(id);
    showToast(`Project ${id} deleted`, 'error');
    renderStatusStrip();
    renderTable();
  });
}

// ── Manual Man-Hours Modal ─────────────────────────────────
function openMhModal(projectId) {
  activeMhProjectId = projectId;
  const proj = DB.getProject(projectId);
  document.getElementById('mhProjectId').value    = projectId;
  document.getElementById('mhProjectLabel').textContent = proj ? `${proj.id} — ${proj.name}` : projectId;
  document.getElementById('mhDate').value         = new Date().toISOString().split('T')[0];
  document.getElementById('mhEngineer').value     = '';
  document.getElementById('mhDesignation').value  = '';
  document.getElementById('mhHours').value        = '';
  document.getElementById('mhRate').value         = '';
  document.getElementById('mhAmountDisplay').textContent = '$0.00';

  // Populate datalist suggestions from existing man-hours
  populateMhSuggestions(projectId);
  openModal('modalMH');
}

function populateMhSuggestions(projectId) {
  const allMH = DB.getManHours(); // all projects' entries for suggestions
  const engineers   = [...new Set(allMH.map(m=>m.engineerName).filter(Boolean))];
  const designations= [...new Set(allMH.map(m=>m.designation).filter(Boolean))];

  document.getElementById('engineerSuggest').innerHTML =
    engineers.map(n=>`<option value="${n}">`).join('');
  document.getElementById('designationSuggest').innerHTML =
    designations.map(d=>`<option value="${d}">`).join('');
}

function fillDesignationFromHistory() {
  const name = document.getElementById('mhEngineer').value.trim();
  if (!name) return;
  const entry = DB.getManHours().find(m => m.engineerName === name && m.designation);
  if (entry) {
    if (!document.getElementById('mhDesignation').value)
      document.getElementById('mhDesignation').value = entry.designation;
    if (!document.getElementById('mhRate').value) {
      document.getElementById('mhRate').value = entry.rate;
      updateMhAmount();
    }
  }
}

function updateMhAmount() {
  const h = parseFloat(document.getElementById('mhHours').value) || 0;
  const r = parseFloat(document.getElementById('mhRate').value)  || 0;
  document.getElementById('mhAmountDisplay').textContent = fmt.currency(h * r);
}

function saveManualMH() {
  const pid   = document.getElementById('mhProjectId').value;
  const date  = document.getElementById('mhDate').value;
  const name  = document.getElementById('mhEngineer').value.trim();
  const desig = document.getElementById('mhDesignation').value.trim();
  const hours = parseFloat(document.getElementById('mhHours').value);
  const rate  = parseFloat(document.getElementById('mhRate').value);

  if (!pid||!date||!name||!hours||!rate) {
    showToast('Please fill in Date, Engineer, Hours and Rate','error'); return;
  }

  const entry = {
    id          : DB.nextMhId(),
    projectId   : pid,
    engineerName: name,
    designation : desig,
    date, hours,
    rate,
    amount: Math.round(hours * rate * 100) / 100
  };
  DB.addManHours([entry]);
  closeModal('modalMH');
  showToast(`Man-hours entry added — ${hours} hrs @ $${rate}/hr = ${fmt.currency(entry.amount)}`);
  renderTable(); // refresh budget columns
}

// ── Modal helpers ──────────────────────────────────────────
function openModal(id)  { document.getElementById(id).classList.add('show'); }
function closeModal(id) { document.getElementById(id).classList.remove('show'); }

// ── Import Projects ──────────────────────────────────────────
function parseProjectExcel(file) {
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      if (file.name.endsWith('.xlsx') || file.name.endsWith('.xls')) {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(firstSheet);
        if (rows.length === 0) {
          showToast('No data found in Excel file', 'error');
          return;
        }
        processProjectRows(rows);
      } else {
        Papa.parse(file, {
          header: true,
          skipEmptyLines: true,
          complete: (results) => {
            if (results.data.length === 0) {
              showToast('No data found in CSV file', 'error');
              return;
            }
            processProjectRows(results.data);
          },
          error: (err) => {
            showToast(`Parse error: ${err.message}`, 'error');
          }
        });
      }
    } catch (error) {
      showToast(`File parse error: ${error.message}`, 'error');
    }
  };

  if (file.name.endsWith('.xlsx') || file.name.endsWith('.xls')) {
    reader.readAsArrayBuffer(file);
  } else {
    reader.readAsText(file);
  }
}

function processProjectRows(rows) {
  let added = 0;
  let skipped = 0;
  rows.forEach(row => {
    const normalized = {};
    Object.keys(row).forEach(key => {
      const lowerKey = key.trim().toLowerCase().replace(/\s+/g, ' ');
      normalized[lowerKey] = row[key];
    });

    const prId = normalized['pr number'] || normalized['project id'] || DB.nextProjectId();
    const name = normalized['project name'] || normalized['name'];
    const client = normalized['client'] || normalized['company'];
    const startDate = normalized['start date'];
    const endDate = normalized['end date'];
    const budget = parseFloat(normalized['budget']) || 0;
    const workOrderValue = parseFloat(normalized['work order value'] || normalized['wo value']) || budget;

    if (!name || !client || !startDate || !endDate || !budget) {
      skipped++;
      return;
    }

    const proj = {
      id: prId,
      name,
      client,
      startDate: parseDateRobust(startDate) || startDate,
      endDate: parseDateRobust(endDate) || endDate,
      revisedDate: normalized['revised date'] ? parseDateRobust(normalized['revised date']) : '',
      currency: normalized['currency'] || 'INR',
      workOrderValue,
      budget,
      status: normalized['status'] || 'active',
      desc: normalized['description'] || ''
    };
    
    DB.saveProject(proj);
    added++;
  });
  
  if (added > 0) {
    showToast(`✓ ${added} projects imported${skipped ? ` (${skipped} skipped)` : ''}`);
    renderStatusStrip();
    currentPage = 1;
    renderTable();
  } else {
    showToast(`0 projects imported. ${skipped} rows skipped (check format).`, 'error');
  }
}

function parseDateRobust(str) {
  if (!str) return '';
  if (typeof str === 'number') {
    const d = new Date(Math.round((str - 25569)*86400*1000));
    return d.toISOString().split('T')[0];
  }
  str = str.toString().trim();
  if (str.match(/^\d{4}-\d{2}-\d{2}$/)) return str;
  const parts = str.split(/[\/\-\s\.]/);
  if (parts.length >= 3) {
    let y = parts[2], m = parts[1], d = parts[0];
    if (y.length === 2) y = '20' + y;
    if (m.length > 2) {
      const months = { jan:'01',feb:'02',mar:'03',apr:'04',may:'05',jun:'06',jul:'07',aug:'08',sep:'09',oct:'10',nov:'11',dec:'12' };
      m = months[m.substring(0,3).toLowerCase()] || '01';
    }
    return `${y}-${m.padStart(2,'0')}-${d.padStart(2,'0')}`;
  }
  const d = new Date(str);
  if (!isNaN(d)) return d.toISOString().split('T')[0];
  return str;
}

function downloadProjectTemplate() {
  const headers = "PR Number,Project Name,Client,Start Date,End Date,Revised Date,Currency,Budget,Status,Description\n";
  const sampleRow = "PR-OLD-001,Offshore Platform CFD,QatarEnergy,01-Jan-2023,31-Dec-2024,,QAR,500000,completed,Old legacy project import\n";
  const blob = new Blob([headers + sampleRow], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", "Project_Import_Template.csv");
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
