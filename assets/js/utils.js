// ============================================================
// PR Dashboard — Shared Utilities
// Author: Ajaykumar K
// ============================================================

// ── Per-project currency (INR default for ifluids.com) ─────
// Each project stores its own currency. Pages call setDefaultCurrency()
// on load so fmt.currency works without always passing the param.
let _defaultCurrency = 'INR';
function setDefaultCurrency(cur) { _defaultCurrency = cur || 'INR'; }
function getCurrency()            { return localStorage.getItem('prdb_currency') || _defaultCurrency; }
function getCurrencySymbol(cur)   { return (cur || getCurrency()) === 'USD' ? '$' : '₹'; }

// ── Project Stages (secondary status) ─────────────────────
// An awarded project moves through these stages. `arrow` drives a small
// direction marker shown in the badge — 'up' = green (a deliverable we issue),
// 'down' = red (something we await/receive). Each stage has a unique colour.
// The stage key is stored on the project as `stage`; selecting the final stage
// auto-completes the project (handled in the New/Edit save handlers).
const PROJECT_STAGES = [
  { key: 'kom',                  label: 'KOM',                       arrow: null,   color: '#6366F1' },
  { key: 'input-doc',            label: 'Input Doc',                 arrow: 'up',   color: '#0EA5E9' },
  { key: 'receipt',              label: 'Receipt of Input Doc',      arrow: 'down', color: '#F59E0B' },
  { key: 'draft-report',         label: 'Draft Report',              arrow: 'up',   color: '#8B5CF6' },
  { key: 'comments-meeting',     label: 'Comments & Meeting',        arrow: null,   color: '#EC4899' },
  { key: 'draft-invoice',        label: 'Draft Invoice',             arrow: 'up',   color: '#14B8A6' },
  { key: 'approval-final',       label: 'Approval for Final Report', arrow: 'down', color: '#F97316' },
  { key: 'final-report-invoice', label: 'Final Report & Invoice',    arrow: 'up',   color: '#22C55E' }
];
const FINAL_STAGE_KEY = 'final-report-invoice';

function getStage(key) { return PROJECT_STAGES.find(s => s.key === key) || null; }

// <option> markup for a stage <select>, with `sel` pre-selected. Keeping the
// option list here (not in static HTML) makes PROJECT_STAGES the single source.
// Pass `placeholder` (e.g. 'e.g. KOM') to prepend a muted hint option that
// shows when no real stage is selected — matching the other form fields.
function stageOptionsHTML(sel, placeholder) {
  const hasSel = PROJECT_STAGES.some(s => s.key === sel);
  const ph = placeholder
    ? `<option value="" disabled${hasSel ? '' : ' selected'} hidden>${placeholder}</option>`
    : '';
  return ph + PROJECT_STAGES.map(s =>
    `<option value="${s.key}"${s.key === sel ? ' selected' : ''}>${s.label}</option>`
  ).join('');
}

// Dot-progress strip badge for the current stage.
// Shows a row of 8 dots (past=muted, current=full+larger, future=outline)
// with the stage label below. Returns '' when no stage is set.
function stageBadgeHTML(key) {
  const s = getStage(key);
  if (!s) return '';
  const currentIdx = PROJECT_STAGES.findIndex(st => st.key === key);

  const dots = PROJECT_STAGES.map((st, i) => {
    let cls;
    if (i < currentIdx)      cls = 'sd sd-past';
    else if (i === currentIdx) cls = 'sd sd-current';
    else                      cls = 'sd sd-future';
    return `<span class="${cls}" style="background:${s.color};border-color:${s.color}"></span>`;
  }).join('');

  return `<span class="stage-badge" style="background:${s.color}12;color:${s.color};border-color:${s.color}40">` +
           `<span class="stage-dots">${dots}</span>` +
           `<span class="stage-label">${s.label}</span>` +
         `</span>`;
}

// ── Project Type & Milestones (Design-Engineering projects) ──
// Two project workflows:
//   'standard'  → the fixed KOM→…→Final stage pipeline (PROJECT_STAGES).
//   'milestone' → Design-Engineering: client-defined Milestone 1..N, payment
//                 received per milestone, a comment log per milestone.
const MS_COLOR = '#0D9488'; // teal — unique to milestone projects (Non-MH uses violet)
function getProjectType(p) { return (p && p.projectType === 'milestone') ? 'milestone' : 'standard'; }

// Build a fresh milestone object. `n` is the 1-based milestone number.
function makeMilestone(n, payment) {
  return {
    id: 'ms-' + n + '-' + Math.random().toString(36).slice(2, 7),
    label: 'Milestone ' + n,
    payment: Number(payment) || 0,
    completed: false, completedDate: '',
    paymentReceived: false, paymentDate: '',
    comments: []   // [{ text, ts }]
  };
}

// Rolled-up milestone figures for a project (safe on non-milestone projects).
function getMilestoneSummary(p) {
  const list = Array.isArray(p && p.milestones) ? p.milestones : [];
  const total = list.length;
  const completed = list.filter(m => m.completed).length;
  const totalPayment    = list.reduce((s, m) => s + (Number(m.payment) || 0), 0);
  const receivedPayment = list.reduce((s, m) => s + (m.paymentReceived ? (Number(m.payment) || 0) : 0), 0);
  // Current = first not-yet-completed milestone; falls back to the last one.
  let currentIndex = list.findIndex(m => !m.completed);
  if (currentIndex === -1) currentIndex = total - 1;
  const allDone = total > 0 && completed >= total;
  return { list, total, completed, totalPayment, receivedPayment, currentIndex, allDone };
}

// Stage/milestone pill for tables and the project header — branches on type.
function stageDisplayHTML(p) {
  if (getProjectType(p) === 'milestone') {
    const s = getMilestoneSummary(p);
    if (!s.total) return `<span class="stage-badge" style="background:${MS_COLOR}12;color:${MS_COLOR};border-color:${MS_COLOR}40"><span class="stage-dots"><span class="sd sd-future" style="background:${MS_COLOR};border-color:${MS_COLOR}"></span></span><span class="stage-label">No milestones</span></span>`;
    const currentIdx = s.allDone ? s.total - 1 : s.currentIndex;
    const label      = s.allDone ? `All ${s.total} complete` : `Milestone ${currentIdx + 1} of ${s.total}`;
    const dots = Array.from({ length: s.total }, (_, i) => {
      let cls;
      if (s.allDone)          cls = 'sd sd-past';
      else if (i < currentIdx)  cls = 'sd sd-past';
      else if (i === currentIdx) cls = 'sd sd-current';
      else                      cls = 'sd sd-future';
      return `<span class="${cls}" style="background:${MS_COLOR};border-color:${MS_COLOR}"></span>`;
    }).join('');
    return `<span class="stage-badge" style="background:${MS_COLOR}12;color:${MS_COLOR};border-color:${MS_COLOR}40"><span class="stage-dots">${dots}</span><span class="stage-label">${label}</span></span>`;
  }
  return stageBadgeHTML(p.stage);
}

// ── Formatting ────────────────────────────────────────────
const fmt = {
  currency(n, compact = false, cur = null) {
    const c = cur || getCurrency() || 'INR';
    const sym = {USD:'$', OMR:'OMR ', QAR:'QAR ', AED:'AED ', MYR:'RM '}[c] || '₹';
    
    if (c === 'INR') {
      if (compact) {
        if (Math.abs(n) >= 1e7) return `₹${(n/1e7).toFixed(2)}Cr`;
        if (Math.abs(n) >= 1e5) return `₹${(n/1e5).toFixed(1)}L`;
        if (Math.abs(n) >= 1e3) return `₹${(n/1e3).toFixed(1)}K`;
        return `₹${Math.round(n).toLocaleString('en-IN')}`;
      }
      return new Intl.NumberFormat('en-IN', { style:'currency', currency:'INR', maximumFractionDigits:0 }).format(n);
    }
    
    // For other currencies
    if (compact) {
      if (Math.abs(n) >= 1e6) return `${sym}${(n/1e6).toFixed(2)}M`;
      if (Math.abs(n) >= 1e3) return `${sym}${(n/1e3).toFixed(1)}K`;
      return `${sym}${Math.round(n).toLocaleString('en-US')}`;
    }
    return new Intl.NumberFormat('en-US', { style:'currency', currency: c, maximumFractionDigits:0 }).format(n);
  },
  pct(n)   { return `${Math.round(n)}%`; },
  num(n)   { return new Intl.NumberFormat('en-US').format(Math.round(n)); },
  date(str){ if (!str) return '—'; const d = new Date(str+'T00:00:00'); return d.toLocaleDateString('en-US',{day:'2-digit',month:'short',year:'numeric'}); },
  hrs(n)   { return `${(+n).toFixed(1)} hrs`; }
};

// ── Animation Utilities ───────────────────────────────────
function animateValue(obj, start, end, duration) {
  let startTimestamp = null;
  const step = (timestamp) => {
    if (!startTimestamp) startTimestamp = timestamp;
    const progress = Math.min((timestamp - startTimestamp) / duration, 1);
    const easeOutQuart = 1 - Math.pow(1 - progress, 4);
    const current = Math.floor(easeOutQuart * (end - start) + start);
    
    if (obj.hasAttribute('data-currency-compact')) {
      obj.innerHTML = fmt.currency(current, true);
    } else if (obj.hasAttribute('data-pct')) {
      obj.innerHTML = fmt.pct(current);
    } else {
      obj.innerHTML = fmt.num(current);
    }
    
    if (progress < 1) window.requestAnimationFrame(step);
    else {
      if (obj.hasAttribute('data-currency-compact')) obj.innerHTML = fmt.currency(end, true);
      else if (obj.hasAttribute('data-pct')) obj.innerHTML = fmt.pct(end);
      else obj.innerHTML = fmt.num(end);
    }
  };
  window.requestAnimationFrame(step);
}

// ── Time & Budget Health ────────────────────────────────────
function getTimeElapsedPct(startDate, endDate) {
  if (!startDate || !endDate) return 0;
  
  // Parse local dates
  const [sy, sm, sd] = startDate.split('-');
  const start = new Date(sy, sm - 1, sd).getTime(); // start of day
  
  const [ey, em, ed] = endDate.split('-');
  const end = new Date(ey, em - 1, ed, 23, 59, 59, 999).getTime(); // end of day
  
  const now = new Date().getTime();
  
  if (end <= start) return 100;
  let pct = ((now - start) / (end - start)) * 100;
  return Math.max(0, Math.min(100, pct));
}

function getHealth(pct, daysRemaining) {
  const g = cssVar('--green')  || '#1F9D57';
  const o = cssVar('--orange') || '#E08A00';
  const r = cssVar('--red')    || '#D23E3E';
  
  let isOverdue = false;
  if (typeof daysRemaining === 'number') {
    isOverdue = daysRemaining < 0;
  } else {
    isOverdue = pct >= 100;
  }

  if (isOverdue) return { cls:'red', label:'Critical', color:r, bg:hexAlpha(r,.12) };
  if (pct <= 60) return { cls:'green',  label:'On Track', color:g, bg:hexAlpha(g,.12) };
  if (pct > 80)  return { cls:'red',    label:'Critical', color:r, bg:hexAlpha(r,.12) };
  return { cls:'orange', label:'Caution',  color:o, bg:hexAlpha(o,.12) };
}

// ── Man-Hours Health ──────────────────────────────────────
// The key delivery metric: how much of the Budgeted Man-Hours is consumed.
// Bands per spec — ≤60% green, 61–80% orange, ≥81% (incl. over-budget) red.
function getMhHealth(consumedPct, hasBudget) {
  const g = cssVar('--green')  || '#1F9D57';
  const o = cssVar('--orange') || '#E08A00';
  const r = cssVar('--red')    || '#D23E3E';
  const n = cssVar('--text-3') || '#8a93a6';
  if (hasBudget === false) return { cls:'gray', label:'No MH budget', color:n, bg:'transparent' };
  if (consumedPct <= 60) return { cls:'green',  label:'Healthy',   color:g, bg:hexAlpha(g,.12) };
  if (consumedPct <= 80) return { cls:'orange', label:'Caution',   color:o, bg:hexAlpha(o,.12) };
  return { cls:'red', label:'Over-burn', color:r, bg:hexAlpha(r,.12) };
}

// Bundle of man-hours figures for a project, used across all pages/tables.
function getMhConsumption(p) {
  const budgeted = Number(p.budgetedHours) || 0;
  const consumed = DB.getProjectHours(p.id);
  const pct      = budgeted > 0 ? (consumed / budgeted) * 100 : 0;
  return {
    budgetedHours : budgeted,
    consumedHours : consumed,
    remainingHours: budgeted - consumed,
    mhPct         : Math.round(pct * 10) / 10,
    mhHealth      : getMhHealth(pct, budgeted > 0)
  };
}

// Bundle of non-man-hours (expense) figures vs the Budgeted Non-Man-Hours.
// Same ≤60 / 61–80 / 81+ health bands as man-hours.
function getNonMhConsumption(p) {
  const budgeted = Number(p.budgetedNonMh) || 0;
  const spent    = DB.getProjectCosts(p.id).expensesCost;
  const pct      = budgeted > 0 ? (spent / budgeted) * 100 : 0;
  return {
    budgetedNonMh : budgeted,
    spentNonMh    : spent,
    remainingNonMh: budgeted - spent,
    nonMhPct      : Math.round(pct * 10) / 10,
    nonMhHealth   : getMhHealth(pct, budgeted > 0)
  };
}

// ── Month Range Utilities ─────────────────────────────────
function getLastNMonths(n) {
  const out = [];
  const d   = new Date();
  for (let i = n-1; i >= 0; i--) {
    const m = new Date(d.getFullYear(), d.getMonth() - i, 1);
    out.push(`${m.getFullYear()}-${String(m.getMonth()+1).padStart(2,'0')}`);
  }
  return out;
}

function getProjectMonths(startDate, endDate) {
  const start = new Date(startDate);
  const end   = new Date(endDate);
  const out   = [];
  const cur   = new Date(start.getFullYear(), start.getMonth(), 1);
  while (cur <= end) {
    out.push(`${cur.getFullYear()}-${String(cur.getMonth()+1).padStart(2,'0')}`);
    cur.setMonth(cur.getMonth() + 1);
  }
  return out;
}

function monthLabel(ym) {
  const [y, m] = ym.split('-');
  return new Date(+y, +m-1, 1).toLocaleDateString('en-US',{month:'short',year:'2-digit'});
}

// ── Aggregate monthly costs ───────────────────────────────
function monthlyMhCosts(manHours, months) {
  return months.map(m => manHours.filter(e=>e.date&&e.date.startsWith(m)).reduce((s,e)=>s+e.amount,0));
}

function monthlyExpCosts(expenses, months) {
  return months.map(m => expenses.filter(e=>e.date&&e.date.startsWith(m)).reduce((s,e)=>s+e.amount,0));
}

// ── Engineer summary ──────────────────────────────────────
function engineerSummary(manHours) {
  const map = {};
  const stored = localStorage.getItem('prdb_employees');
  let employees = [];
  try { employees = JSON.parse(stored || '[]'); } catch(e) {}

  manHours.forEach(m => {
    const key = m.empNumber || m.engineerName;
    if (!map[key]) {
      let grade = '';
      let designation = m.designation || '';
      let name = m.engineerName;
      if (m.empNumber) {
        const emp = employees.find(e => e.empNumber === m.empNumber);
        if (emp) {
          grade = emp.grade || '';
          designation = emp.jobTitle || emp.designation || designation;
          name = emp.fullName || m.engineerName;
        }
      }
      map[key] = { name: name, designation: designation, grade: grade, hours: 0, amount: 0 };
    }
    map[key].hours  += m.hours  || 0;
    map[key].amount += m.amount || 0;
  });
  return Object.values(map).sort((a,b)=>b.amount-a.amount);
}

// ── Category summary ──────────────────────────────────────
function categorySummary(expenses) {
  const map = {};
  expenses.forEach(e => {
    if (!map[e.category]) map[e.category] = 0;
    map[e.category] += e.amount || 0;
  });
  return Object.entries(map).sort((a,b)=>b[1]-a[1]);
}

// ── Theme helpers ─────────────────────────────────────────
function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

// ── Chart.js Global Defaults (theme-aware) ────────────────
function applyChartDefaults() {
  const dark = document.documentElement.getAttribute('data-theme') === 'dark';
  Chart.defaults.color       = dark ? '#9FB3C8' : '#46586F';
  Chart.defaults.borderColor = dark ? 'rgba(255,255,255,.06)' : 'rgba(20,40,70,.07)';
  Chart.defaults.font.family = "'IBM Plex Sans', sans-serif";
  Chart.defaults.font.size   = 12;
  Chart.defaults.plugins.tooltip.backgroundColor = dark ? '#1B2937' : '#15263B';
  Chart.defaults.plugins.tooltip.titleColor      = '#FFFFFF';
  Chart.defaults.plugins.tooltip.bodyColor       = dark ? '#C5D3E2' : '#D6DEE8';
  Chart.defaults.plugins.tooltip.borderColor     = dark ? 'rgba(65,150,224,.4)' : 'rgba(11,95,174,.3)';
  Chart.defaults.plugins.tooltip.borderWidth     = 1;
  Chart.defaults.plugins.tooltip.cornerRadius    = 10;
  Chart.defaults.plugins.tooltip.padding         = 14;
  Chart.defaults.plugins.tooltip.titleFont       = { weight:'600', size:12 };
  Chart.defaults.plugins.tooltip.boxPadding      = 5;
  Chart.defaults.plugins.tooltip.caretSize       = 6;
  Chart.defaults.plugins.tooltip.displayColors   = true;
  // Spring animation on tooltips
  Chart.defaults.plugins.tooltip.animation       = { duration: 200, easing: 'easeOutBack' };
  // Chart entry animation
  Chart.defaults.animation.duration = 1200;
  Chart.defaults.animation.easing = 'easeOutQuart';
}

// ── Currency Toggle ───────────────────────────────────────
function initCurrency() {
  updateCurrencyBtn();
  const btn = document.getElementById('currencyToggle');
  if (!btn) return;
  btn.addEventListener('click', () => {
    const next = getCurrency() === 'USD' ? 'INR' : 'USD';
    localStorage.setItem('prdb_currency', next);
    updateCurrencyBtn();
    // Update budget label in any open modal
    document.querySelectorAll('.budget-label-cur').forEach(el => {
      el.textContent = next === 'INR' ? '(INR ₹)' : '(USD $)';
    });
    document.dispatchEvent(new CustomEvent('currencychange', { detail:{ currency:next } }));
  });
}

function updateCurrencyBtn() {
  const btn = document.getElementById('currencyToggle');
  if (!btn) return;
  const cur = getCurrency();
  btn.innerHTML = cur === 'INR'
    ? `<span style="font-size:13px">₹</span> INR`
    : `<span style="font-size:13px">$</span> USD`;
  btn.title = `Switch to ${cur === 'INR' ? 'USD $' : 'INR ₹'}`;
}

// ── Theme Toggle ──────────────────────────────────────────
function initTheme() {
  const saved = localStorage.getItem('prdb_theme') || 'light';
  document.documentElement.setAttribute('data-theme', saved);

  const btn = document.getElementById('themeToggle');
  if (btn) {
    btn.addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem('prdb_theme', next);
      applyChartDefaults();
      // Notify pages to re-render their charts with new theme colors
      document.dispatchEvent(new CustomEvent('themechange', { detail:{ theme:next } }));
    });
  }
}

// ── Toast Notification ────────────────────────────────────
function showToast(msg, type = 'success') {
  let wrap = document.getElementById('toastContainer');
  if (!wrap) {
    wrap = document.createElement('div');
    wrap.id = 'toastContainer';
    wrap.style.cssText = 'position:fixed;bottom:24px;right:24px;z-index:9999;display:flex;flex-direction:column;gap:8px';
    document.body.appendChild(wrap);
  }
  const t   = document.createElement('div');
  t.className = `toast toast-${type}`;
  t.innerHTML = `<span>${msg}</span>`;
  wrap.appendChild(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => { t.classList.remove('show'); setTimeout(()=>t.remove(), 300); }, 3500);
}

// ── Confirm Dialog ────────────────────────────────────────
function confirmAction(msg, onConfirm) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay show';
  overlay.innerHTML = `
    <div class="modal-panel" style="max-width:400px">
      <div class="modal-header"><h3 class="modal-title">Confirm Action</h3></div>
      <div class="modal-body"><p style="color:var(--text-2);line-height:1.6">${msg}</p></div>
      <div class="modal-footer">
        <button class="btn btn-ghost" id="cfmCancel">Cancel</button>
        <button class="btn btn-danger" id="cfmOk">Delete</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  overlay.querySelector('#cfmCancel').onclick = () => overlay.remove();
  overlay.querySelector('#cfmOk').onclick = () => { overlay.remove(); onConfirm(); };
}

// ── Export CSV ────────────────────────────────────────────
function exportCSV(data, filename) {
  if (!data || !data.length) { showToast('No data to export', 'error'); return; }
  const csv  = Papa.unparse(data);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
  showToast(`Exported ${data.length} rows to ${filename}`);
}

// ── Sidebar collapse & mobile menu ────────────────────────
function initSidebar() {
  const toggle = document.getElementById('sidebarToggle');
  if (toggle) {
    if (localStorage.getItem('sidebarCollapsed') === '1') document.body.classList.add('collapsed');
    toggle.addEventListener('click', () => {
      document.body.classList.toggle('collapsed');
      localStorage.setItem('sidebarCollapsed', document.body.classList.contains('collapsed') ? '1' : '0');
    });
  }

  // Mobile menu
  const mobileBtn = document.getElementById('mobileMenuBtn');
  const mobileOverlay = document.getElementById('mobileOverlay');
  
  if (mobileBtn && mobileOverlay) {
    mobileBtn.addEventListener('click', () => {
      document.body.classList.add('sidebar-open');
    });
    mobileOverlay.addEventListener('click', () => {
      document.body.classList.remove('sidebar-open');
    });
    
    // Close sidebar on nav item click on mobile
    document.querySelectorAll('.nav-item').forEach(item => {
      item.addEventListener('click', () => {
        if (window.innerWidth <= 992) {
          document.body.classList.remove('sidebar-open');
        }
      });
    });
  }
}

// ── Highlight active nav item ─────────────────────────────
function setActiveNav(page) {
  document.querySelectorAll('.nav-item[data-page]').forEach(el => {
    el.classList.toggle('active', el.dataset.page === page);
  });
}

// ── Date helpers ──────────────────────────────────────────
function todayStr() {
  return new Date().toLocaleDateString('en-US',{weekday:'short',day:'numeric',month:'long',year:'numeric'});
}

// ── Chart palette (theme-aware, reads CSS vars) ───────────
function getPalette() {
  const v = n => cssVar(n) || '#0B5FAE';
  return [v('--c1'),v('--c2'),v('--c3'),v('--c4'),v('--c5'),v('--c6'),v('--c7'),v('--c8')];
}
// Brand accessor helpers
function brandColors() {
  return {
    brand : cssVar('--brand')  || '#0B5FAE',
    accent: cssVar('--accent') || '#E07B1E',
    green : cssVar('--green')  || '#1F9D57',
    orange: cssVar('--orange') || '#E08A00',
    red    : cssVar('--red')   || '#D23E3E',
    grid  : cssVar('--grid-line') || 'rgba(20,40,70,.07)',
    text3 : cssVar('--text-3') || '#7689A0'
  };
}
function hexAlpha(hex, a) {
  hex = (hex||'').trim();
  if (!/^#([0-9a-f]{6})$/i.test(hex)) return hex;
  const r=parseInt(hex.slice(1,3),16), g=parseInt(hex.slice(3,5),16), b=parseInt(hex.slice(5,7),16);
  return `rgba(${r},${g},${b},${a})`;
}

// ── Sliding Nav Indicator ─────────────────────────────────
function initNavIndicator() {
  // Removed as per request
}

// ── Page Transitions ──────────────────────────────────────
function initPageTransitions() {
  document.querySelectorAll('a.nav-item[href], .breadcrumb a[href]').forEach(link => {
    const href = link.getAttribute('href');
    if (!href || href === '#' || href.startsWith('javascript:')) return;

    link.addEventListener('click', (e) => {
      // Don't intercept if modifier key held
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();

      const main = document.querySelector('.main');
      if (main) {
        main.classList.add('page-exit');
        setTimeout(() => { window.location.href = href; }, 250);
      } else {
        window.location.href = href;
      }
    });
  });
}

