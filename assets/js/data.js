// ============================================================
// PR Dashboard — Data Management Layer
// Keys: prdb_projects | prdb_manhours | prdb_expenses
// Author: Ajaykumar K
// ============================================================

const DB = (() => {
  const K = {
    PROJECTS : 'prdb_projects',
    MANHOURS : 'prdb_manhours',
    EXPENSES : 'prdb_expenses',
    SEEDED   : 'prdb_seeded_v4'
  };

  const read  = k => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch { return []; } };
  const write = (k, d) => localStorage.setItem(k, JSON.stringify(d));

  return {
    // ── Projects ──────────────────────────────────────────
    getProjects : ()    => read(K.PROJECTS),
    getProject  : id    => read(K.PROJECTS).find(p => p.id === id) || null,

    saveProject(proj) {
      const all = read(K.PROJECTS);
      const i   = all.findIndex(p => p.id === proj.id);
      if (i >= 0) all[i] = proj; else all.push(proj);
      write(K.PROJECTS, all);
    },

    deleteProject(id) {
      write(K.PROJECTS, read(K.PROJECTS).filter(p => p.id !== id));
      write(K.MANHOURS, read(K.MANHOURS).filter(m => m.projectId !== id));
      write(K.EXPENSES, read(K.EXPENSES).filter(e => e.projectId !== id));
    },

    // ── Man-Hours ─────────────────────────────────────────
    getManHours : (pid = null) => {
      const all = read(K.MANHOURS);
      return pid ? all.filter(m => m.projectId === pid) : all;
    },

    addManHours(entries) {
      write(K.MANHOURS, [...read(K.MANHOURS), ...entries]);
    },

    saveManHour(entry) {
      const all = read(K.MANHOURS);
      const i   = all.findIndex(m => m.id === entry.id);
      if (i >= 0) all[i] = entry; else all.push(entry);
      write(K.MANHOURS, all);
    },

    deleteManHour(id) {
      write(K.MANHOURS, read(K.MANHOURS).filter(m => m.id !== id));
    },

    // ── Expenses ──────────────────────────────────────────
    getExpenses : (pid = null) => {
      const all = read(K.EXPENSES);
      return pid ? all.filter(e => e.projectId === pid) : all;
    },

    saveExpense(exp) {
      const all = read(K.EXPENSES);
      const i   = all.findIndex(e => e.id === exp.id);
      if (i >= 0) all[i] = exp; else all.push(exp);
      write(K.EXPENSES, all);
    },

    deleteExpense(id) {
      write(K.EXPENSES, read(K.EXPENSES).filter(e => e.id !== id));
    },

    // ── Computed ──────────────────────────────────────────
    // Total man-hours (not cost) booked against a project — the figure that
    // burns down the project's Budgeted Man-Hours.
    getProjectHours(pid) {
      return read(K.MANHOURS)
        .filter(m => m.projectId === pid)
        .reduce((s, m) => s + (Number(m.hours) || 0), 0);
    },

    getProjectCosts(pid) {
      const mh  = read(K.MANHOURS).filter(m => m.projectId === pid);
      const exp = read(K.EXPENSES).filter(e => e.projectId === pid);
      const manHoursCost  = mh.reduce((s, m) => s + (m.amount || 0), 0);
      const expensesCost  = exp.reduce((s, e) => s + (e.amount || 0), 0);
      return { manHoursCost, expensesCost, total: manHoursCost + expensesCost };
    },

    // ── ID Generators ─────────────────────────────────────
    nextProjectId() {
      const yr   = new Date().getFullYear();
      const nums = read(K.PROJECTS)
        .filter(p => p.id.startsWith(`PR-${yr}`))
        .map(p => parseInt(p.id.split('-').pop()) || 0);
      return `PR-${yr}-${String((Math.max(0, ...nums) + 1)).padStart(3, '0')}`;
    },

    nextMhId()  { return `MH-${String(read(K.MANHOURS).length  + 1).padStart(6,'0')}`; },
    nextExpId() { return `EXP-${String(read(K.EXPENSES).length + 1).padStart(6,'0')}`; },
    nextEmpId() { return `EMP-${String(read('prdb_employees').length + 1).padStart(6,'0')}`; },

    // ── Seed Helpers ──────────────────────────────────────
    isSeeded : () => localStorage.getItem(K.SEEDED) === '1',
    markSeeded : () => localStorage.setItem(K.SEEDED, '1'),
    reset() { Object.values(K).forEach(k => localStorage.removeItem(k)); location.reload(); }
  };
})();

// ============================================================
// Seed Data — 6 demo projects with full man-hours & expenses
// ============================================================
function initSeedData() {
  if (DB.isSeeded()) return;

  // Clear any old key data to avoid issues
  localStorage.removeItem('prdb_projects');
  localStorage.removeItem('prdb_manhours');
  localStorage.removeItem('prdb_expenses');

  const ENG = [
    { name: 'Dr. James Harrington',  designation: 'Principal Engineer',       rate: 145 },
    { name: 'Eng. Sarah Al-Mansouri',designation: 'Sr. Reservoir Engineer',    rate: 115 },
    { name: 'Dr. Michael Chen',      designation: 'CFD Specialist',            rate: 130 },
    { name: 'Eng. Fatima Hassan',    designation: 'Process Engineer',          rate: 95  },
    { name: 'Eng. Robert Silva',     designation: 'Pipeline Engineer',         rate: 100 },
    { name: 'Dr. Aisha Patel',       designation: 'Fluid Dynamics Expert',     rate: 140 },
    { name: 'Eng. Kevin O\'Brien',   designation: 'Mechanical Engineer',       rate: 85  },
    { name: 'Eng. Layla Nasser',     designation: 'Geotechnical Engineer',     rate: 90  }
  ];

  const EXP_LIB = {
    Travel        : ['Flight to client office','Site mobilization travel','Field visit airfare','Business travel'],
    Accommodation : ['Hotel — client site visit','Extended field accommodation','Team lodging','Conference hotel stay'],
    Equipment     : ['Specialized instrumentation rental','Lab equipment','Field measurement devices','Data acquisition hardware'],
    Materials     : ['Test specimens and samples','Chemical reagents','Consumables','Printing & documentation'],
    Miscellaneous : ['Software license','Communication & courier','Regulatory submission fees','Training materials']
  };
  const CATS = Object.keys(EXP_LIB);

  const locations = [
    { country: 'Oman', branch: 'Muscat', currency: 'OMR' },
    { country: 'Qatar', branch: 'Doha', currency: 'QAR' },
    { country: 'Abu Dhabi', branch: 'Abu Dhabi', currency: 'AED' },
    { country: 'Sharjah', branch: 'Sharjah', currency: 'AED' },
    { country: 'Malaysia', branch: 'Kuala Lumpur', currency: 'MYR' },
    { country: 'India', branch: 'Chennai', currency: 'INR' },
    { country: 'USA', branch: 'Houston', currency: 'USD' }
  ];

  const templates = [
    { name: 'Subsurface Flow Modeling', client: 'Saudi Aramco', desc: 'Advanced reservoir simulation and multiphase flow characterization. Includes wellbore trajectory optimisation.' },
    { name: 'Pipeline Integrity Assessment', client: 'ADNOC Distribution', desc: 'Structural integrity evaluation of high-pressure gas transmission pipeline. Corrosion analysis.' },
    { name: 'Offshore Platform CFD Analysis', client: 'QatarEnergy', desc: 'Computational fluid dynamics for topsides redesign. Wind loading, blast overpressure study.' },
    { name: 'Wellhead Pressure Optimisation', client: 'Kuwait Oil Company', desc: 'Dynamic wellhead pressure management and choke performance optimisation.' },
    { name: 'Gas Compression System Study', client: 'BP Iraq', desc: 'Engineering study for centrifugal compressor train expansion. Thermodynamic analysis.' },
    { name: 'Water Injection System Design', client: 'Oman Oil Company', desc: 'Detailed engineering for secondary recovery water injection scheme. Pump station design.' },
    { name: 'Risk Assessment & HAZOP Study', client: 'Petronas', desc: 'HAZOP review and safety integrity level classification for refinery expansion.' },
    { name: 'Subsea Flow Assurance Study', client: 'Shell Malaysia', desc: 'Thermal and hydraulic analysis for deepwater production pipelines.' }
  ];

  // We want 32 projects total: 18 Red, 7 Orange, 7 Green
  const healthTargets = [];
  for (let i = 0; i < 18; i++) healthTargets.push('red');
  for (let i = 0; i < 7; i++) healthTargets.push('orange');
  for (let i = 0; i < 7; i++) healthTargets.push('green');

  const today = new Date();
  const fmtYmd = d => d.toISOString().split('T')[0];

  const projects = [];
  const allMH = [];
  const allExp = [];
  let mhCtr = 1, expCtr = 1;

  for (let i = 0; i < 32; i++) {
    const tpl = templates[i % templates.length];
    const loc = locations[i % locations.length];
    const targetHealth = healthTargets[i];
    
    const prId = `PR-2026-${String(i + 1).padStart(3, '0')}`;
    const pName = `${tpl.name} (${loc.branch})`;
    
    let start, end;
    if (targetHealth === 'red') {
      const startOffset = 100 + i;
      const endOffset = 5 + (i % 3);
      start = fmtYmd(new Date(today.getTime() - startOffset * 24 * 60 * 60 * 1000));
      end = fmtYmd(new Date(today.getTime() - endOffset * 24 * 60 * 60 * 1000));
    } else if (targetHealth === 'orange') {
      const startOffset = 70;
      const endOffset = 30;
      start = fmtYmd(new Date(today.getTime() - startOffset * 24 * 60 * 60 * 1000));
      end = fmtYmd(new Date(today.getTime() + endOffset * 24 * 60 * 60 * 1000));
    } else {
      const startOffset = 40;
      const endOffset = 60;
      start = fmtYmd(new Date(today.getTime() - startOffset * 24 * 60 * 60 * 1000));
      end = fmtYmd(new Date(today.getTime() + endOffset * 24 * 60 * 60 * 1000));
    }

    let budget;
    if (loc.currency === 'INR') {
      budget = 10000000 + (i * 2000000) % 30000000;
    } else if (loc.currency === 'OMR') {
      budget = 30000 + (i * 5000) % 90000;
    } else if (loc.currency === 'QAR' || loc.currency === 'AED') {
      budget = 200000 + (i * 30000) % 800000;
    } else {
      budget = 80000 + (i * 10000) % 400000;
    }

    const spendPct = 0.35 + (i % 6) * 0.1;
    const targetSpend = budget * spendPct;

    projects.push({
      id: prId,
      name: pName,
      client: tpl.client,
      desc: tpl.desc + ` Managed from ${loc.branch} branch.`,
      startDate: start,
      endDate: end,
      budget: budget,
      currency: loc.currency,
      location: loc.country,
      status: targetHealth === 'red' && i % 3 === 0 ? 'on-hold' : 'active',
      createdAt: start
    });

    const projectMonths = getProjectMonthsForSeed(start, end);
    const engIndices = [i % 8, (i + 2) % 8, (i + 5) % 8].slice(0, 2 + (i % 2));
    const projectEngs = engIndices.map(idx => ENG[idx]);
    
    const mhTarget = targetSpend * 0.75;
    const expTarget = targetSpend * 0.25;
    
    const avgRate = projectEngs.reduce((s, e) => s + e.rate, 0) / projectEngs.length;
    const totalHrs = mhTarget / (avgRate || 1);
    const hrsPerEngPerMonth = projectMonths.length ? totalHrs / (projectEngs.length * projectMonths.length) : 0;
    
    projectMonths.forEach((month, mi) => {
      projectEngs.forEach(eng => {
        const entryHours = Math.round(Math.max(4, hrsPerEngPerMonth) * 10) / 10;
        allMH.push({
          id: `MH-${String(mhCtr++).padStart(6, '0')}`,
          projectId: prId,
          engineerName: eng.name,
          designation: eng.designation,
          date: `${month}-15`,
          hours: entryHours,
          rate: eng.rate,
          amount: Math.round(entryHours * eng.rate * 100) / 100
        });
      });

      const cat = CATS[(i + mi) % CATS.length];
      const lib = EXP_LIB[cat];
      const expAmt = Math.round((expTarget / (projectMonths.length || 1)) * 100) / 100;
      allExp.push({
        id: `EXP-${String(expCtr++).padStart(6, '0')}`,
        projectId: prId,
        date: `${month}-20`,
        category: cat,
        description: lib[mi % lib.length],
        amount: expAmt,
        receipt: `RCP-${month.replace('-', '')}-${String(expCtr).padStart(3, '0')}`
      });
    });
  }

  localStorage.setItem('prdb_projects', JSON.stringify(projects));
  localStorage.setItem('prdb_manhours', JSON.stringify(allMH));
  localStorage.setItem('prdb_expenses', JSON.stringify(allExp));
  DB.markSeeded();
}

function getProjectMonthsForSeed(startDate, endDate) {
  const start = new Date(startDate);
  const end = new Date(endDate);
  const out = [];
  const cur = new Date(start.getFullYear(), start.getMonth(), 1);
  const today = new Date();
  const cap = end > today ? today : end;
  const capMonth = new Date(cap.getFullYear(), cap.getMonth() + 1, 1);
  
  while (cur < capMonth) {
    out.push(`${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}`);
    cur.setMonth(cur.getMonth() + 1);
  }
  return out;
}

// ── One-time backfill: Budgeted Man-Hours ─────────────────
// Projects created before this field existed get an estimated value derived
// from their Work Order Value and the project's own blended labour rate
// (falling back to a per-currency nominal rate when no time has been booked).
// This is non-destructive — it only fills a missing value and never resets or
// overwrites a figure the user has set. New projects supply their own value.
function migrateBudgetedHours() {
  const NOMINAL_RATE = { INR: 1500, USD: 110, OMR: 45, QAR: 110, AED: 110, MYR: 120 };
  const LABOR_FRACTION = 0.7; // share of the Work Order Value assumed to be labour
  const projects = DB.getProjects();
  let changed = false;

  projects.forEach(p => {
    // Work Order Value — the awarded contract value. For projects created before
    // this field existed, default it to the Budget (they were entered as one figure).
    if (p.workOrderValue == null || p.workOrderValue === '') {
      p.workOrderValue = Number(p.budget) || 0;
      changed = true;
    }
    // Budgeted Man-Hours — from the Budget and the project's own blended labour rate.
    if (p.budgetedHours == null || p.budgetedHours === '') {
      const consumed = DB.getProjectHours(p.id);
      const cost     = DB.getProjectCosts(p.id).manHoursCost;
      const rate     = (consumed > 0 && cost > 0) ? cost / consumed : (NOMINAL_RATE[p.currency] || 110);
      const hours    = ((p.budget || 0) * LABOR_FRACTION) / rate;
      p.budgetedHours = Math.max(10, Math.round(hours / 10) * 10); // tidy to nearest 10
      changed = true;
    }
    // Budgeted Non-Man-Hours — the non-labour share of the Work Order Value.
    if (p.budgetedNonMh == null || p.budgetedNonMh === '') {
      const nonLabour = (p.budget || 0) * (1 - LABOR_FRACTION);
      p.budgetedNonMh = Math.max(0, Math.round(nonLabour / 100) * 100); // tidy to nearest 100
      changed = true;
    }
  });

  if (changed) localStorage.setItem('prdb_projects', JSON.stringify(projects));
}

// ── Demo: two Design-Engineering (milestone) projects ─────
// One-time, flag-guarded so you can delete them and they won't return.
// Remove this function + its call once you've reviewed the milestone feature.
function seedMilestoneDemos() {
  if (localStorage.getItem('prdb_de_demo') === '2') return; // v2 adds man-hours + expenses
  const today = new Date();
  const ymd = d => new Date(today.getTime() + d * 86400000).toISOString().split('T')[0];
  const c = (text, day) => ({ text, ts: ymd(day) });

  const projects = DB.getProjects();
  const add = proj => { if (!DB.getProject(proj.id)) projects.push(proj); };

  // DE-1 — milestone payments reconcile exactly to the Work Order Value.
  add({
    id: 'PR-2026-DE1', name: 'Detailed Piping Design — Ras Laffan Expansion', client: 'QatarEnergy LNG',
    desc: 'Design-Engineering scope: piping detailed design and IFC deliverables. Milestone-based payments.',
    startDate: ymd(-75), endDate: ymd(60), revisedDate: '', budget: 800000,
    budgetedHours: 2600, budgetedNonMh: 90000, currency: 'QAR', location: 'Qatar',
    status: 'active', projectType: 'milestone', stage: '', createdAt: ymd(-75),
    milestones: [
      { id: 'ms-1-de1', label: 'Milestone 1', payment: 240000, completed: true,  completedDate: ymd(-55), paymentReceived: true,  paymentDate: ymd(-45), comments: [c('Basis of design approved; P&ID markups frozen with client.', -55)] },
      { id: 'ms-2-de1', label: 'Milestone 2', payment: 240000, completed: true,  completedDate: ymd(-15), paymentReceived: false, paymentDate: '',        comments: [c('60% detailed design issued; stress analysis complete. Invoice raised — payment pending.', -15)] },
      { id: 'ms-3-de1', label: 'Milestone 3', payment: 160000, completed: false, completedDate: '',       paymentReceived: false, paymentDate: '',        comments: [] },
      { id: 'ms-4-de1', label: 'Milestone 4', payment: 160000, completed: false, completedDate: '',       paymentReceived: false, paymentDate: '',        comments: [] }
    ]
  });

  // DE-2 — milestone payments (450k WO, 400k planned) intentionally mismatch
  // to demonstrate the reconciliation warning.
  add({
    id: 'PR-2026-DE2', name: 'Structural Steel Detailing — Ruwais Petrochem', client: 'Borouge',
    desc: 'Design-Engineering scope: structural steel detailing and as-built deliverables. Milestone-based payments.',
    startDate: ymd(-40), endDate: ymd(80), revisedDate: '', budget: 450000,
    budgetedHours: 1500, budgetedNonMh: 40000, currency: 'AED', location: 'Abu Dhabi',
    status: 'active', projectType: 'milestone', stage: '', createdAt: ymd(-40),
    milestones: [
      { id: 'ms-1-de2', label: 'Milestone 1', payment: 150000, completed: true,  completedDate: ymd(-20), paymentReceived: true,  paymentDate: ymd(-12), comments: [c('Preliminary design & GA drawings approved by client.', -20)] },
      { id: 'ms-2-de2', label: 'Milestone 2', payment: 150000, completed: false, completedDate: '',       paymentReceived: false, paymentDate: '',        comments: [] },
      { id: 'ms-3-de2', label: 'Milestone 3', payment: 100000, completed: false, completedDate: '',       paymentReceived: false, paymentDate: '',        comments: [] }
    ]
  });

  localStorage.setItem('prdb_projects', JSON.stringify(projects));

  // Man-hours & non-man-hour expenses so the burn gauges/charts show real %.
  const mh  = (id, pid, name, desig, day, hours, rate) =>
    ({ id, projectId: pid, empNumber: '', engineerName: name, designation: desig, task: 'Design',
       date: ymd(day), hours, rate, amount: Math.round(hours * rate * 100) / 100, comments: '' });
  const ex  = (id, pid, day, category, description, amount) =>
    ({ id, projectId: pid, date: ymd(day), category, description, amount, receipt: id });

  // DE-1: 1,690 of 2,600 hrs (≈65%, caution) · QAR 74k of 90k expenses (≈82%, over-burn)
  const newMH = [
    mh('MH-DE1-01', 'PR-2026-DE1', 'Dr. James Harrington',   'Principal Engineer',    -60, 480, 200),
    mh('MH-DE1-02', 'PR-2026-DE1', 'Eng. Sarah Al-Mansouri', 'Sr. Piping Engineer',   -45, 420, 180),
    mh('MH-DE1-03', 'PR-2026-DE1', 'Dr. Michael Chen',       'Stress Analyst',        -30, 400, 160),
    mh('MH-DE1-04', 'PR-2026-DE1', 'Eng. Fatima Hassan',     'Design Engineer',       -12, 390, 150),
    // DE-2: 720 of 1,500 hrs (≈48%, healthy)
    mh('MH-DE2-01', 'PR-2026-DE2', 'Eng. Robert Silva',      'Lead Structural Eng.',  -30, 260, 170),
    mh('MH-DE2-02', 'PR-2026-DE2', 'Eng. Layla Nasser',      'Structural Engineer',   -18, 240, 150),
    mh('MH-DE2-03', 'PR-2026-DE2', 'Eng. Kevin O\'Brien',    'Steel Detailer',        -8,  220, 140)
  ];
  const newEX = [
    ex('EXP-DE1-01', 'PR-2026-DE1', -58, 'Travel',    'Client kickoff — site mobilisation',  28000),
    ex('EXP-DE1-02', 'PR-2026-DE1', -40, 'Equipment', 'Specialised analysis software licence', 26000),
    ex('EXP-DE1-03', 'PR-2026-DE1', -16, 'Materials', 'Survey & documentation',                20000),
    // DE-2: AED 21k of 40k (≈52%, healthy)
    ex('EXP-DE2-01', 'PR-2026-DE2', -28, 'Travel',    'Site survey visits',                    12000),
    ex('EXP-DE2-02', 'PR-2026-DE2', -10, 'Materials', 'Drawing prints & consumables',           9000)
  ];
  // Append only entries that aren't already present (safe if v1 partially ran).
  const haveMH = new Set(DB.getManHours().map(m => m.id));
  const haveEX = new Set(DB.getExpenses().map(e => e.id));
  localStorage.setItem('prdb_manhours', JSON.stringify([...DB.getManHours(), ...newMH.filter(m => !haveMH.has(m.id))]));
  localStorage.setItem('prdb_expenses', JSON.stringify([...DB.getExpenses(),  ...newEX.filter(e => !haveEX.has(e.id))]));

  localStorage.setItem('prdb_de_demo', '2');
}

// Run on every page load
initSeedData();
migrateBudgetedHours();
seedMilestoneDemos();
