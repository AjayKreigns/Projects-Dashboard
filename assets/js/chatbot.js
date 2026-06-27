/**
 * Project Intelligence — Chatbot Engine
 * Local-only query engine over LocalStorage data.
 * Returns structured HTML cards (a conversational lead-in + a clean data card).
 * Every dynamic string is escaped before embedding.
 * Author: Ajaykumar K
 */

class ChatbotEngine {
  constructor() {
    this.reload();
  }

  reload() {
    this.projects = this._read('prdb_projects');
    this.employees = this._read('prdb_employees');
    this.manhours = this._read('prdb_manhours');
    this.expenses = this._read('prdb_expenses');
  }

  _read(key) {
    try { return JSON.parse(localStorage.getItem(key)) || []; }
    catch { return []; }
  }

  // ==================== MAIN ENTRY ====================
  processQuery(userInput) {
    this.reload();

    if (!userInput || !userInput.trim()) {
      return this.err('Please ask me something about your projects or employees.');
    }

    const input = userInput.toLowerCase().trim();

    try {
      if (/^(hi|hello|hey|hai|yo|greetings|help|what can you do)\b/.test(input)) {
        return this.handleHelp();
      }
      if (/^(thanks|thank you|thx|ty|cheers|great|cool|nice|awesome|ok|okay|got it|perfect)\b/.test(input)) {
        return this.ok(
          this.textBlock('Happy to help! Ask me anything else — budgets, man-hours, milestones, payments, timelines or employees.'),
          this.defaultSuggestions()
        );
      }

      // Milestones / payments / stage — project-scoped progress (before man-hours
      // so "payment"/"stage" don't get mis-routed).
      if (this.has(input, ['milestone', 'milestones', 'payment', 'payments', 'paid', 'installment',
        'invoice received', 'payment received', 'amount received', 'current stage', 'what stage', 'which stage'])) {
        return this.handleProgress(input);
      }

      // Non-man-hour expenses BEFORE man-hours ("non man hours" contains "man hour").
      if (this.has(input, ['non man', 'non-man', 'non-man-hour', 'non man hour', 'other expense', 'other cost',
        'other spend', 'expense', 'expenses', 'travel', 'accommodation', 'equipment cost', 'materials cost',
        'budgeted non', 'non-mh', 'non mh'])) {
        return this.handleExpenses(input);
      }
      if (this.has(input, ['will', 'forecast', 'exceed', 'projection', 'predict', 'likely to'])) {
        return this.handleForecast(input);
      }
      if (this.has(input, ['highest', 'lowest', 'largest', 'smallest', 'biggest', 'most spent', 'most expensive', 'least', 'top project', 'compare'])) {
        return this.handleComparison(input);
      }
      if (this.has(input, ['summary', 'overall', 'total budget of all', 'all projects total', 'system stats', 'overview of all'])) {
        return this.handleSummary();
      }
      if (this.has(input, ['employee', 'employees', 'engineer list', 'staff', 'who is', 'grade mg', 'mg1', 'mg2', 'mg3', 'mg4', 'mg5', 'mg6'])) {
        return this.handleEmployees(input);
      }
      if (this.has(input, ['critical', 'caution', 'on track', 'over budget', 'at risk', 'health', 'overdue', 'delayed', 'status of projects', 'project status', 'how many projects'])) {
        if (!this.extractProject(input)) return this.handleStatusOverview(input);
      }
      if (this.has(input, ['man-hour', 'man hour', 'manhour', 'mh cost', 'hours cost', 'labor cost', 'labour cost',
        'engineer cost', 'hours logged', 'total hours', 'budgeted hour', 'budgeted man', 'man-hour budget',
        'man hour budget', 'mh budget', 'hours remaining', 'hours left', 'hours burn', 'burn rate', 'consumed hour',
        'over-burn', 'overburn', 'timesheet', 'mh utilisation', 'mh utilization'])) {
        return this.handleManHours(input);
      }
      if (this.has(input, ['budget', 'allocated', 'remaining', 'balance', 'spent', 'work order', 'wo value',
        'order value', 'financial', 'cost so far', 'how much left', 'money'])) {
        return this.handleBudget(input);
      }
      if (this.has(input, ['when', 'end date', 'start date', 'deadline', 'ending', 'starting', 'timeline', 'days remaining', 'days left', 'duration'])) {
        return this.handleTimeline(input);
      }
      if (this.has(input, ['list projects', 'show projects', 'which projects', 'projects in', 'active projects', 'completed projects', 'on hold', 'all projects'])) {
        return this.handleProjectList(input);
      }

      const project = this.extractProject(input);
      if (project) return this.handleProjectInfo(project);

      const emp = this.findEmployee(input);
      if (emp) return this.employeeCard(emp);

      return this.err(
        'I couldn\'t quite understand that. Try: <strong>"What\'s the budget of ' +
        this.esc(this.sampleProjectId()) + '?"</strong>',
        this.defaultSuggestions()
      );
    } catch (e) {
      console.error('Chatbot error:', e);
      return this.err('Something went wrong while processing that. Please try rephrasing.');
    }
  }

  // ==================== INTENT HANDLERS ====================

  handleHelp() {
    const id = this.sampleProjectId();
    const msProject = this.projects.find(p =>
      (typeof getProjectType === 'function' ? getProjectType(p) : p.projectType) === 'milestone');
    const chips = [
      'Budget of ' + id,
      'Man-hour cost of ' + id,
      'Non-man-hour expenses of ' + id
    ];
    if (msProject) chips.push('Milestones of ' + msProject.id);
    chips.push('Which projects are critical?', 'Highest budget project', 'Overall summary');

    const html =
      this.textBlock(
        'Hi! I\'m <strong>Project Intelligence</strong>. I answer questions about your live dashboard data — ' +
        'budgets, man-hours, non-man-hour expenses, milestones &amp; payments, timelines, forecasts and employees.'
      ) +
      '<div class="cb-section-label">Try asking</div>' +
      this.chipList(chips);
    return this.ok(html, this.defaultSuggestions());
  }

  handleBudget(input) {
    const project = this.extractProject(input);
    if (!project) return this.needProject(input, 'Budget of ' + this.sampleProjectId());

    const c = this.costs(project.id);
    const pct = project.budget > 0 ? (c.total / project.budget) * 100 : 0;
    const t = this.timeInfo(project);
    const bal = project.budget - c.total;
    const cur = project.currency;

    const stance = pct > 100 ? 'already over budget' : pct > 80 ? 'running tight on budget'
      : pct > 60 ? 'on a steady spend' : 'comfortably within budget';
    const intro = this.intro(
      this.pick([
        'Here’s where <strong>' + this.esc(project.name) + '</strong> stands financially. ',
        'Quick budget read on <strong>' + this.esc(project.name) + '</strong>. ',
        'Sure — looking at <strong>' + this.esc(project.name) + '</strong>’s budget. '
      ]) +
      'It has spent ' + this.money(c.total, cur, true) + ' of its ' + this.money(project.budget, cur, true) +
      ' budget (' + pct.toFixed(0) + '%), which leaves it ' + stance + '.'
    );

    const html = intro +
      this.cardHead(project, t) +
      this.statGrid([
        { label: 'Budget', val: this.money(project.budget, cur, true) },
        { label: 'Total spent', val: this.money(c.total, cur, true) },
        { label: bal < 0 ? 'Over budget' : 'Remaining', val: this.money(Math.abs(bal), cur, true), accent: bal < 0 ? 'red' : 'green' },
        { label: 'Budget health', val: this.healthLabel(pct), accent: this.healthCls(pct) }
      ]) +
      this.barBlock('Budget used', pct) +
      this.miniSplit([
        { label: 'Man-hours', val: this.money(c.manHoursCost, cur, true), cls: 'brand' },
        { label: 'Non-man-hours', val: this.money(c.expensesCost, cur, true), cls: 'accent' }
      ]) +
      this.scheduleNote(t);

    return this.ok(html, this.projSuggestions(project, ['budget']));
  }

  handleManHours(input) {
    const project = this.extractProject(input);
    if (!project) return this.needProject(input, 'Man-hour cost of ' + this.sampleProjectId());

    const c = this.costs(project.id);
    const cur = project.currency;
    const mh = this.mhInfo(project);
    const engineers = c.engineers.sort((a, b) => b.cost - a.cost);

    let lead;
    if (!engineers.length) {
      lead = 'No man-hours have been logged against <strong>' + this.esc(project.name) + '</strong> yet.';
      if (mh.budgetedHours > 0) lead += ' Its budget is ' + this.num(mh.budgetedHours) + ' man-hours.';
    } else {
      lead = this.pick([
        'Here’s the man-hour breakdown for <strong>' + this.esc(project.name) + '</strong>. ',
        'On the labour side of <strong>' + this.esc(project.name) + '</strong> — ',
        'Sure — man-hours for <strong>' + this.esc(project.name) + '</strong>. '
      ]) +
        engineers.length + ' engineer' + (engineers.length > 1 ? 's have' : ' has') + ' logged ' +
        this.num(c.totalHours) + ' hours, costing ' + this.money(c.manHoursCost, cur, true) + ' so far.';
      if (mh.budgetedHours > 0) {
        lead += ' That’s ' + mh.mhPct.toFixed(0) + '% of the ' + this.num(mh.budgetedHours) + ' h budgeted (' +
          (mh.remainingHours < 0
            ? this.num(Math.abs(mh.remainingHours)) + ' h over'
            : this.num(mh.remainingHours) + ' h left') + ').';
      }
    }

    const stats = [
      { label: 'Man-hour cost', val: this.money(c.manHoursCost, cur, true), accent: 'brand' },
      { label: 'Hours logged', val: this.num(c.totalHours) + ' h' }
    ];
    if (mh.budgetedHours > 0) {
      stats.push({ label: 'Budgeted', val: this.num(mh.budgetedHours) + ' h' });
      stats.push({ label: 'MH health', val: mh.mhHealth.label, accent: mh.mhHealth.cls });
    } else {
      stats.push({ label: 'Engineers', val: String(engineers.length) });
    }

    let html = this.intro(lead) +
      this.cardHead(project, this.timeInfo(project), 'Man-Hours') +
      this.statGrid(stats);

    if (mh.budgetedHours > 0) {
      html += this.barBlock('Man-hours consumed', mh.mhPct, mh.mhHealth.cls);
    }

    if (engineers.length) {
      const max = engineers[0].cost || 1;
      html += '<div class="cb-section-label">Breakdown by engineer</div>' +
        this.breakdownRows(engineers.slice(0, 6).map(e => ({
          label: e.name,
          val: this.money(e.cost, cur),
          meta: this.num(e.hours) + ' h',
          share: c.manHoursCost > 0 ? Math.round(e.cost / c.manHoursCost * 100) : 0,
          barPct: Math.round(e.cost / max * 100),
          cls: 'brand'
        })));
      if (engineers.length > 6) html += this.moreNote(engineers.length - 6 + ' more engineers');
    }
    return this.ok(html, this.projSuggestions(project, ['man-hour']));
  }

  handleExpenses(input) {
    const project = this.extractProject(input);
    if (!project) return this.needProject(input, 'Non-man-hour expenses of ' + this.sampleProjectId());

    const c = this.costs(project.id);
    const cur = project.currency;
    const byCat = {};
    this.expenses.filter(e => e.projectId === project.id).forEach(e => {
      byCat[e.category || 'Other'] = (byCat[e.category || 'Other'] || 0) + (e.amount || 0);
    });
    const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);

    const lead = cats.length
      ? this.pick([
        'Here are the non-man-hour expenses for <strong>' + this.esc(project.name) + '</strong>. ',
        'On the non-man-hour side of <strong>' + this.esc(project.name) + '</strong> — ',
        'Sure — other expenses for <strong>' + this.esc(project.name) + '</strong>. '
      ]) +
        'They total ' + this.money(c.expensesCost, cur, true) + ' across ' + cats.length +
        ' categor' + (cats.length > 1 ? 'ies' : 'y') + ', with ' + this.esc(cats[0][0]) + ' the largest.'
      : 'No non-man-hour expenses have been recorded against <strong>' + this.esc(project.name) + '</strong> yet.';

    let html = this.intro(lead) +
      this.cardHead(project, this.timeInfo(project), 'Non-Man-Hour Expenses') +
      this.statGrid([
        { label: 'Total expenses', val: this.money(c.expensesCost, cur, true), accent: 'accent' },
        { label: 'Categories', val: String(Object.keys(byCat).length) }
      ]);

    if (cats.length) {
      const max = cats[0][1] || 1;
      html += '<div class="cb-section-label">By category</div>' +
        this.breakdownRows(cats.map(([cat, amt]) => ({
          label: cat,
          val: this.money(amt, cur),
          share: c.expensesCost > 0 ? Math.round(amt / c.expensesCost * 100) : 0,
          barPct: Math.round(amt / max * 100),
          cls: 'accent'
        })));
    }
    return this.ok(html, this.projSuggestions(project, ['expense']));
  }

  handleStatusOverview(input) {
    const budgetMode = this.has(input, ['over budget', 'budget critical', 'exceeded budget', 'spent more']);

    const enriched = this.projects.map(p => {
      const c = this.costs(p.id);
      const budgetPct = p.budget > 0 ? (c.total / p.budget) * 100 : 0;
      const t = this.timeInfo(p);
      return { ...p, budgetPct, spent: c.total, ...t };
    });

    const key = budgetMode
      ? (p => p.budgetPct <= 60 ? 'green' : p.budgetPct <= 80 ? 'orange' : 'red')
      : (p => p.health === 'On Track' ? 'green' : p.health === 'Caution' ? 'orange' : 'red');

    const green = enriched.filter(p => key(p) === 'green');
    const orange = enriched.filter(p => key(p) === 'orange');
    const red = enriched.filter(p => key(p) === 'red');

    const basis = budgetMode ? 'budget used' : 'time elapsed';
    let bucket = null, label = '', cls = 'red';
    if (this.has(input, ['critical', 'over budget', 'at risk', 'overdue', 'delayed'])) {
      bucket = red; cls = 'red'; label = 'Critical';
    } else if (this.has(input, ['caution'])) {
      bucket = orange; cls = 'orange'; label = 'Caution';
    } else if (this.has(input, ['on track'])) {
      bucket = green; cls = 'green'; label = 'On Track';
    }

    if (bucket) {
      if (!bucket.length) {
        return this.ok(this.textBlock('No projects are currently <strong>' + label + '</strong> (' + basis + ').'), this.defaultSuggestions());
      }
      const sorted = budgetMode
        ? bucket.sort((a, b) => b.budgetPct - a.budgetPct)
        : bucket.sort((a, b) => a.daysRemaining - b.daysRemaining);
      const overdue = sorted.filter(p => p.daysRemaining < 0).length;

      const lead = 'You have <strong>' + bucket.length + '</strong> project' + (bucket.length > 1 ? 's' : '') +
        ' in the ' + label + ' band (' + basis + ')' +
        (label === 'Critical' && overdue ? ', ' + overdue + ' already overdue' : '') +
        '. ' + (label === 'Critical' ? 'These need attention first:' : 'Here they are:');

      let html = this.intro(lead) +
        '<div class="cb-card-title"><span class="cb-badge ' + cls + '">' + label + '</span>' +
        '<span class="cb-count">' + bucket.length + ' project' + (bucket.length > 1 ? 's' : '') + '</span></div>' +
        this.projectMiniList(sorted.slice(0, 12));
      if (bucket.length > 12) html += this.moreNote(bucket.length - 12 + ' more — see the Projects page');
      return this.ok(html, this.defaultSuggestions());
    }

    const total = this.projects.length || 1;
    const lead = 'Across your <strong>' + this.projects.length + '</strong> projects (by ' + basis + '), ' +
      green.length + ' ' + (green.length === 1 ? 'is' : 'are') + ' on track, ' +
      orange.length + ' need caution and ' + red.length + ' ' + (red.length === 1 ? 'is' : 'are') + ' critical.' +
      (red.length ? ' Here’s the picture, most urgent first:' : ' Everything looks healthy:');
    const html = this.intro(lead) +
      '<div class="cb-card-title">Project Health Overview</div>' +
      '<div class="cb-stat-sub">' + this.projects.length + ' projects · by ' + basis + '</div>' +
      this.healthStack([
        { label: 'On Track', cls: 'green', n: green.length, pct: green.length / total * 100 },
        { label: 'Caution', cls: 'orange', n: orange.length, pct: orange.length / total * 100 },
        { label: 'Critical', cls: 'red', n: red.length, pct: red.length / total * 100 }
      ]) +
      (red.length ? '<div class="cb-section-label">Most urgent</div>' +
        this.projectMiniList(red.sort((a, b) => a.daysRemaining - b.daysRemaining).slice(0, 4)) : '');

    return this.ok(html, [
      { label: 'Critical projects', q: 'List critical projects' },
      { label: 'Caution projects', q: 'List caution projects' },
      { label: 'Overall summary', q: 'Overall summary' }
    ]);
  }

  handleProjectList(input) {
    let filtered = [...this.projects];
    const labels = [];

    const locations = [...new Set(this.projects.map(p => (p.location || '')).filter(Boolean))];
    for (const loc of locations) {
      if (input.includes(loc.toLowerCase())) {
        filtered = filtered.filter(p => (p.location || '').toLowerCase() === loc.toLowerCase());
        labels.push('in ' + loc);
        break;
      }
    }

    if (input.includes('active')) { filtered = filtered.filter(p => p.status === 'active'); labels.push('Active'); }
    else if (input.includes('completed')) { filtered = filtered.filter(p => p.status === 'completed'); labels.push('Completed'); }
    else if (input.includes('on hold') || input.includes('on-hold')) { filtered = filtered.filter(p => p.status === 'on-hold'); labels.push('On Hold'); }

    const suffix = labels.length ? ' (' + labels.join(', ') + ')' : '';
    if (!filtered.length) {
      return this.ok(this.textBlock('No projects found' + this.esc(suffix) + '.<br>Total in system: ' + this.projects.length), this.defaultSuggestions());
    }

    const enriched = filtered.map(p => {
      const c = this.costs(p.id);
      return { ...p, spent: c.total, budgetPct: p.budget > 0 ? c.total / p.budget * 100 : 0, ...this.timeInfo(p) };
    });

    const lead = this.pick([
      'Here ' + (filtered.length === 1 ? 'is the project' : 'are the projects') + ' I found' + this.esc(suffix) + '. ',
      'Found <strong>' + filtered.length + '</strong> matching ' + (filtered.length === 1 ? 'project' : 'projects') + this.esc(suffix) + '. '
    ]) + 'Tap any row to dig into that project.';

    let html = this.intro(lead) +
      '<div class="cb-card-title">Projects' + this.esc(suffix) + '<span class="cb-count">' + filtered.length + '</span></div>' +
      this.projectMiniList(enriched.slice(0, 10));
    if (filtered.length > 10) html += this.moreNote(filtered.length - 10 + ' more — see the Projects page');
    return this.ok(html, this.defaultSuggestions());
  }

  handleEmployees(input) {
    if (!this.employees.length) {
      return this.ok(this.textBlock('No employees found. Add or upload employees on the <strong>Employees</strong> page first.'));
    }

    const emp = this.findEmployee(input);
    if (emp) return this.employeeCard(emp);

    let filtered = [...this.employees];
    const labels = [];

    const locations = [...new Set(this.employees.map(e => (e.location || '')).filter(Boolean))];
    for (const loc of locations) {
      if (input.includes(loc.toLowerCase())) {
        filtered = filtered.filter(e => (e.location || '').toLowerCase() === loc.toLowerCase());
        labels.push('in ' + loc);
        break;
      }
    }

    const gradeMatch = input.match(/mg\s?([1-6])/i);
    if (gradeMatch) {
      const grade = 'MG' + gradeMatch[1];
      filtered = filtered.filter(e => (e.grade || '').toUpperCase() === grade);
      labels.push('grade ' + grade);
    }

    const suffix = labels.length ? ' (' + labels.join(', ') + ')' : '';
    if (!filtered.length) {
      return this.ok(this.textBlock('No employees found' + this.esc(suffix) + '.<br>Total in system: ' + this.employees.length));
    }

    const lead = 'Found <strong>' + filtered.length + '</strong> ' +
      (filtered.length === 1 ? 'employee' : 'employees') + this.esc(suffix) + ':';

    let html = this.intro(lead) +
      '<div class="cb-card-title">Employees' + this.esc(suffix) + '<span class="cb-count">' + filtered.length + '</span></div>' +
      '<div class="cb-emp-list">' +
      filtered.slice(0, 10).map(e =>
        '<div class="cb-emp-row">' +
        '<div class="cb-emp-avatar">' + this.initials(e.fullName) + '</div>' +
        '<div class="cb-emp-info">' +
        '<div class="cb-emp-name">' + this.esc(e.fullName) + '</div>' +
        '<div class="cb-emp-meta">' + this.esc(e.jobTitle || '-') + ' · ' + this.esc(e.location || '-') + '</div>' +
        '</div>' +
        (e.grade ? '<span class="cb-grade">' + this.esc(e.grade) + '</span>' : '') +
        '</div>'
      ).join('') +
      '</div>';
    if (filtered.length > 10) html += this.moreNote(filtered.length - 10 + ' more — see the Employees page');
    return this.ok(html);
  }

  employeeCard(e) {
    const html =
      this.intro(this.pick([
        'Here’s the profile for <strong>' + this.esc(e.fullName) + '</strong>.',
        'This is what I have on <strong>' + this.esc(e.fullName) + '</strong>.'
      ])) +
      '<div class="cb-card-title">' +
      '<div class="cb-emp-avatar lg">' + this.initials(e.fullName) + '</div>' +
      '<div><div class="cb-name">' + this.esc(e.fullName) + '</div>' +
      '<div class="cb-client">#' + this.esc(e.empNumber) + '</div></div></div>' +
      this.defGrid([
        ['Job title', e.jobTitle || '-'],
        ['Grade', e.grade || '-'],
        ['Location', e.location || '-'],
        ['Email', e.workEmail || '-'],
        ['Man-hour rate', e.mhExpense != null ? Number(e.mhExpense).toLocaleString('en-IN') : '-']
      ]);
    return this.ok(html);
  }

  handleTimeline(input) {
    const project = this.extractProject(input);
    if (!project) return this.needProject(input, 'When does ' + this.sampleProjectId() + ' end?');

    const t = this.timeInfo(project);
    const start = new Date(project.startDate + 'T00:00:00');
    const end = new Date(t.endStr + 'T00:00:00');
    const totalDays = Math.max(1, Math.round((end - start) / 86400000));

    const schedule = t.daysRemaining >= 0
      ? t.daysRemaining + ' days remaining'
      : 'Overdue by ' + Math.abs(t.daysRemaining) + ' days';

    const lead = t.daysRemaining < 0
      ? '<strong>' + this.esc(project.name) + '</strong> is past its deadline — overdue by ' + Math.abs(t.daysRemaining) + ' days. Here’s the timeline:'
      : this.pick([
        'Here’s the schedule for <strong>' + this.esc(project.name) + '</strong>. ',
        'Timeline-wise, <strong>' + this.esc(project.name) + '</strong> is '
      ]) + 'It’s ' + Math.round(t.tPct) + '% through its planned duration with ' + t.daysRemaining + ' days to go.';

    let html = this.intro(lead) +
      this.cardHead(project, t, 'Timeline') +
      this.defGrid([
        ['Start date', this.dateStr(project.startDate)],
        ['End date', this.dateStr(project.endDate)],
        ...(project.revisedDate ? [['Revised end', this.dateStr(project.revisedDate)]] : []),
        ['Total duration', totalDays + ' days'],
        ['Status', this.statusLabel(project.status)]
      ]) +
      this.barBlock('Time elapsed', t.tPct, this.healthClsFromLabel(t.health)) +
      '<div class="cb-schedule ' + this.healthClsFromLabel(t.health) + '">' + this.esc(schedule) + '</div>';

    return this.ok(html, this.projSuggestions(project, ['timeline']));
  }

  handleComparison(input) {
    if (!this.projects.length) return this.ok(this.textBlock('No projects available to compare.'));

    const wantLowest = this.has(input, ['lowest', 'smallest', 'least', 'cheapest']);
    const bySpend = this.has(input, ['spent', 'cost', 'expensive', 'spending']);

    let ranked, metricLabel;
    if (bySpend) {
      ranked = this.projects.map(p => ({ p, val: this.costs(p.id).total }))
        .sort((a, b) => wantLowest ? a.val - b.val : b.val - a.val);
      metricLabel = 'Spent';
    } else {
      ranked = this.projects.map(p => ({ p, val: p.budget || 0 }))
        .sort((a, b) => wantLowest ? a.val - b.val : b.val - a.val);
      metricLabel = 'Budget';
    }

    const max = ranked.length ? (wantLowest ? ranked[ranked.length - 1].val : ranked[0].val) || 1 : 1;
    const top = ranked.slice(0, 5);

    const lead = top[0]
      ? (wantLowest ? 'The lowest by ' : 'Topping the list by ') + metricLabel.toLowerCase() + ' is <strong>' +
        this.esc(top[0].p.name) + '</strong> at ' + this.money(top[0].val, top[0].p.currency, true) + '. Here’s the ranking:'
      : 'Here’s the ranking:';

    const html = this.intro(lead) +
      '<div class="cb-card-title">' + (wantLowest ? 'Lowest' : 'Highest') + ' by ' + metricLabel.toLowerCase() + '</div>' +
      this.breakdownRows(top.map((r, i) => ({
        label: (i + 1) + '. ' + r.p.id + ' — ' + r.p.name,
        val: this.money(r.val, r.p.currency, true),
        barPct: Math.round(r.val / max * 100),
        cls: i === 0 ? 'brand' : 'accent',
        pid: r.p.id
      })));

    return this.ok(html, [
      { label: 'Highest budget', q: 'Which project has the highest budget?' },
      { label: 'Most spent', q: 'Which project has spent the most?' },
      { label: 'Critical projects', q: 'List critical projects' }
    ]);
  }

  handleForecast(input) {
    const project = this.extractProject(input);
    if (!project) return this.needProject(input, 'Will ' + this.sampleProjectId() + ' exceed budget?');

    const c = this.costs(project.id);
    const cur = project.currency;
    const pct = project.budget > 0 ? (c.total / project.budget) * 100 : 0;
    const t = this.timeInfo(project);
    const start = new Date(project.startDate + 'T00:00:00');
    const daysElapsed = Math.max(1, (new Date() - start) / 86400000);
    const daysRemaining = Math.max(0, t.daysRemaining);
    const dailyBurn = c.total / daysElapsed;
    const projectedTotal = c.total + dailyBurn * daysRemaining;
    const willExceed = projectedTotal > project.budget;

    let verdict, vCls, lead;
    if (pct > 100) {
      verdict = 'Budget already exceeded'; vCls = 'red';
      lead = '<strong>' + this.esc(project.name) + '</strong> has already gone past its budget, at ' + pct.toFixed(0) + '% spent. Here’s the breakdown:';
    } else if (willExceed) {
      verdict = 'Likely to EXCEED budget at current pace'; vCls = 'red';
      lead = 'At its current burn rate, <strong>' + this.esc(project.name) + '</strong> is on track to <strong>overshoot</strong> its budget. Here’s my projection:';
    } else {
      verdict = 'On course to stay WITHIN budget'; vCls = 'green';
      lead = 'Good news — at the current pace, <strong>' + this.esc(project.name) + '</strong> should finish <strong>within</strong> budget. Here’s the projection:';
    }

    let html = this.intro(lead) +
      this.cardHead(project, t, 'Forecast') +
      '<div class="cb-verdict ' + vCls + '">' + this.esc(verdict) + '</div>' +
      this.statGrid([
        { label: 'Spent so far', val: this.money(c.total, cur, true) },
        { label: 'Spent %', val: pct.toFixed(0) + '%', accent: this.healthCls(pct) },
        { label: 'Remaining', val: this.money(project.budget - c.total, cur, true), accent: (project.budget - c.total) < 0 ? 'red' : 'green' }
      ]) +
      this.barBlock('Budget used', pct);

    if (daysRemaining > 0) {
      html += this.miniSplit([
        { label: 'Projected total at end date', val: this.money(projectedTotal, cur, true), cls: willExceed ? 'red' : 'green' }
      ]);
    } else if (t.daysRemaining < 0) {
      html += this.emptyNote('Past its end date — figures reflect the final total.');
    }

    return this.ok(html, this.projSuggestions(project, ['forecast']));
  }

  handleProjectInfo(project) {
    const c = this.costs(project.id);
    const cur = project.currency;
    const pct = project.budget > 0 ? (c.total / project.budget) * 100 : 0;
    const t = this.timeInfo(project);
    const bal = project.budget - c.total;

    const lead = this.pick([
      'Here’s the full snapshot of <strong>' + this.esc(project.name) + '</strong> for ' + this.esc(project.client) + '. ',
      'Sure — everything I have on <strong>' + this.esc(project.name) + '</strong>. ',
      'Here’s where <strong>' + this.esc(project.name) + '</strong> stands right now. '
    ]) + 'It’s ' + pct.toFixed(0) + '% spent and ' + Math.round(t.tPct) + '% through its schedule (' + t.health.toLowerCase() + ').';

    let html = this.intro(lead) +
      this.cardHead(project, t) +
      this.statGrid([
        { label: 'Budget', val: this.money(project.budget, cur, true) },
        { label: 'Total spent', val: this.money(c.total, cur, true) },
        { label: bal < 0 ? 'Over budget' : 'Remaining', val: this.money(Math.abs(bal), cur, true), accent: bal < 0 ? 'red' : 'green' },
        { label: 'Status', val: this.statusLabel(project.status) }
      ]) +
      this.barBlock('Budget used', pct) +
      this.miniSplit([
        { label: 'Man-hours', val: this.money(c.manHoursCost, cur, true) + ' · ' + this.num(c.totalHours) + ' h', cls: 'brand' },
        { label: 'Non-man-hours', val: this.money(c.expensesCost, cur, true), cls: 'accent' }
      ]) +
      this.defGrid([
        ['Client', project.client],
        ['Location', project.location || '-'],
        ['Start', this.dateStr(project.startDate)],
        [project.revisedDate ? 'Revised end' : 'End', this.dateStr(project.revisedDate || project.endDate)]
      ]) +
      this.scheduleNote(t);
    if (project.desc) html += '<div class="cb-about">' + this.esc(project.desc) + '</div>';

    return this.ok(html, this.projSuggestions(project, []));
  }

  // ── Milestones / payments / stage ────────────────────────
  handleProgress(input) {
    const project = this.extractProject(input);
    if (!project) return this.needProject(input, 'Milestones of ' + this.sampleProjectId());
    const type = (typeof getProjectType === 'function')
      ? getProjectType(project)
      : (project.projectType === 'milestone' ? 'milestone' : 'standard');
    return type === 'milestone' ? this.milestoneCard(project) : this.stageCard(project);
  }

  milestoneCard(project) {
    const list = Array.isArray(project.milestones) ? project.milestones : [];
    const total = list.length;
    const completed = list.filter(m => m.completed).length;
    const totalPayment = list.reduce((s, m) => s + (Number(m.payment) || 0), 0);
    const receivedPayment = list.reduce((s, m) => s + (m.paymentReceived ? (Number(m.payment) || 0) : 0), 0);
    let currentIndex = list.findIndex(m => !m.completed);
    if (currentIndex === -1) currentIndex = total - 1;
    const cur = project.currency;
    const woValue = Number(project.workOrderValue != null ? project.workOrderValue : project.budget) || 0;
    const t = this.timeInfo(project);

    if (!total) {
      return this.ok(
        this.intro('No milestones have been set up for <strong>' + this.esc(project.name) + '</strong> yet — add them in its Milestones tab.') +
        this.cardHead(project, t, 'Milestones'),
        this.projSuggestions(project, [])
      );
    }

    const pendingPay = totalPayment - receivedPayment;
    const lead = this.pick([
      'Here are the milestones and payments for <strong>' + this.esc(project.name) + '</strong>. ',
      'On the milestone side of <strong>' + this.esc(project.name) + '</strong> — ',
      'Sure — milestone progress for <strong>' + this.esc(project.name) + '</strong>. '
    ]) + completed + ' of ' + total + ' milestone' + (total > 1 ? 's' : '') + ' complete, with ' +
      this.money(receivedPayment, cur, true) + ' of ' + this.money(totalPayment, cur, true) + ' received' +
      (pendingPay > 0.5 ? ' (' + this.money(pendingPay, cur, true) + ' still due).' : '.');

    let html = this.intro(lead) +
      this.cardHead(project, t, 'Milestones & Payments') +
      this.statGrid([
        { label: 'Milestones done', val: completed + ' / ' + total },
        { label: 'Payment received', val: this.money(receivedPayment, cur, true), accent: 'green' },
        { label: 'Planned payments', val: this.money(totalPayment, cur, true) },
        { label: 'Work Order Value', val: this.money(woValue, cur, true) }
      ]) +
      this.barBlock('Payments received', totalPayment > 0 ? receivedPayment / totalPayment * 100 : 0, 'green') +
      '<div class="cb-section-label">Milestones</div>' +
      this.breakdownRows(list.map((m, i) => {
        const pay = Number(m.payment) || 0;
        const status = m.completed
          ? 'Completed' + (m.completedDate ? ' · ' + this.dateStr(m.completedDate) : '')
          : (i === currentIndex ? 'In progress' : 'Pending');
        const payTag = m.paymentReceived
          ? 'Paid' + (m.paymentDate ? ' ' + this.dateStr(m.paymentDate) : '')
          : 'Awaiting payment';
        return {
          label: m.label || ('Milestone ' + (i + 1)),
          val: this.money(pay, cur, true),
          meta: status + ' · ' + payTag,
          barPct: m.paymentReceived ? 100 : (m.completed ? 60 : 12),
          cls: m.paymentReceived ? 'green' : (m.completed ? 'orange' : 'accent')
        };
      }));

    if (woValue > 0 && Math.abs(totalPayment - woValue) > 0.5) {
      html += this.moreNote('Planned payments ' + (totalPayment > woValue ? 'exceed' : 'fall short of') +
        ' the Work Order Value by ' + this.money(Math.abs(totalPayment - woValue), cur, true));
    }
    return this.ok(html, this.projSuggestions(project, []));
  }

  stageCard(project) {
    const t = this.timeInfo(project);
    const c = this.costs(project.id);
    const cur = project.currency;
    const pct = project.budget > 0 ? c.total / project.budget * 100 : 0;

    let stageLabel = '—';
    if (project.stage && typeof getStage === 'function') {
      const s = getStage(project.stage);
      if (s) stageLabel = s.label;
    } else if (project.stage) {
      stageLabel = project.stage;
    }

    const lead = '<strong>' + this.esc(project.name) + '</strong> is a standard (stage-pipeline) project — it doesn’t use ' +
      'milestone payments. Its current stage is <strong>' + this.esc(stageLabel) + '</strong>.';

    const html = this.intro(lead) +
      this.cardHead(project, t, 'Stage') +
      this.statGrid([
        { label: 'Current stage', val: stageLabel },
        { label: 'Status', val: this.statusLabel(project.status) },
        { label: 'Budget used', val: pct.toFixed(0) + '%', accent: this.healthCls(pct) },
        { label: 'Schedule', val: Math.round(t.tPct) + '% · ' + t.health, accent: this.healthClsFromLabel(t.health) }
      ]) +
      this.scheduleNote(t);
    return this.ok(html, this.projSuggestions(project, []));
  }

  // Man-hours consumption for a project (uses utils.js getMhConsumption when present).
  mhInfo(p) {
    if (typeof getMhConsumption === 'function') return getMhConsumption(p);
    const consumed = this.costs(p.id).totalHours;
    const budgeted = Number(p.budgetedHours) || 0;
    const pct = budgeted > 0 ? consumed / budgeted * 100 : 0;
    return {
      budgetedHours: budgeted, consumedHours: consumed, remainingHours: budgeted - consumed,
      mhPct: Math.round(pct * 10) / 10,
      mhHealth: { label: budgeted > 0 ? this.mhBand(pct) : '—', cls: this.healthCls(pct) }
    };
  }
  mhBand(pct) { return pct <= 60 ? 'Healthy' : pct <= 80 ? 'Caution' : 'Over-burn'; }

  handleSummary() {
    const byCur = {};
    this.projects.forEach(p => {
      const cur = p.currency || 'INR';
      if (!byCur[cur]) byCur[cur] = { budget: 0, spent: 0, count: 0 };
      byCur[cur].budget += p.budget;
      byCur[cur].spent += this.costs(p.id).total;
      byCur[cur].count++;
    });
    const curs = Object.entries(byCur);

    const lead = 'Here’s the high-level view of your workspace: <strong>' + this.projects.length + '</strong> project' +
      (this.projects.length === 1 ? '' : 's') + ' and <strong>' + this.employees.length + '</strong> employee' +
      (this.employees.length === 1 ? '' : 's') +
      (curs.length > 1 ? ', spanning ' + curs.length + ' currencies' : '') + '.';

    let html = this.intro(lead) +
      '<div class="cb-card-title">System Summary</div>' +
      this.statGrid([
        { label: 'Projects', val: String(this.projects.length) },
        { label: 'Employees', val: String(this.employees.length) },
        { label: 'Man-hour entries', val: String(this.manhours.length) },
        { label: 'Expense entries', val: String(this.expenses.length) }
      ]);

    if (curs.length) {
      html += '<div class="cb-section-label">Budget vs spent by currency</div>' +
        this.breakdownRows(curs.map(([cur, v]) => {
          const pct = v.budget > 0 ? v.spent / v.budget * 100 : 0;
          return {
            label: cur + ' · ' + v.count + ' project' + (v.count > 1 ? 's' : ''),
            val: this.money(v.spent, cur, true) + ' / ' + this.money(v.budget, cur, true),
            share: Math.round(pct),
            barPct: Math.min(100, Math.round(pct)),
            cls: this.healthCls(pct)
          };
        }));
    }
    return this.ok(html, this.defaultSuggestions());
  }

  // ==================== HTML BUILDERS ====================

  intro(html) { return '<div class="cb-intro">' + html + '</div>'; }
  pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  textBlock(html) { return '<div class="cb-text">' + html + '</div>'; }

  cardHead(project, t, kicker) {
    const cls = this.healthClsFromLabel(t.health);
    return '<div class="cb-head">' +
      '<div class="cb-head-row">' +
      '<span class="cb-pr">' + this.esc(project.id) + '</span>' +
      '<span class="cb-badge ' + cls + '">' + this.esc(t.health) + '</span>' +
      '</div>' +
      (kicker ? '<div class="cb-kicker">' + this.esc(kicker) + '</div>' : '') +
      '<div class="cb-name">' + this.esc(project.name) + '</div>' +
      '<div class="cb-client">' + this.esc(project.client) + '</div>' +
      '</div>';
  }

  statGrid(items) {
    return '<div class="cb-stats">' +
      items.map(s =>
        '<div class="cb-stat">' +
        '<div class="cb-stat-label">' + this.esc(s.label) + '</div>' +
        '<div class="cb-stat-val ' + (s.accent || '') + '">' + this.esc(s.val) + '</div>' +
        '</div>'
      ).join('') +
      '</div>';
  }

  defGrid(pairs) {
    return '<div class="cb-def">' +
      pairs.map(([k, v]) =>
        '<div class="cb-def-row"><span class="cb-def-k">' + this.esc(k) + '</span>' +
        '<span class="cb-def-v">' + this.esc(v) + '</span></div>'
      ).join('') +
      '</div>';
  }

  barBlock(label, pct, cls) {
    const c = cls || this.healthCls(pct);
    const w = Math.min(100, Math.max(0, pct));
    return '<div class="cb-bar-wrap">' +
      '<div class="cb-bar-head"><span>' + this.esc(label) + '</span><span>' + Math.round(pct) + '%</span></div>' +
      '<div class="cb-bar"><div class="cb-bar-fill ' + c + '" style="width:' + w + '%"></div></div>' +
      '</div>';
  }

  miniSplit(items) {
    return '<div class="cb-split">' +
      items.map(i =>
        '<div class="cb-split-item">' +
        '<span class="cb-dot ' + (i.cls || 'brand') + '"></span>' +
        '<span class="cb-split-label">' + this.esc(i.label) + '</span>' +
        '<span class="cb-split-val ' + (i.cls || '') + '">' + this.esc(i.val) + '</span>' +
        '</div>'
      ).join('') +
      '</div>';
  }

  breakdownRows(rows) {
    return '<div class="cb-rows">' +
      rows.map(r =>
        '<div class="cb-row"' + (r.pid ? ' data-pid="' + this.esc(r.pid) + '"' : '') + '>' +
        '<div class="cb-row-top">' +
        '<span class="cb-row-label">' + this.esc(r.label) + '</span>' +
        '<span class="cb-row-val">' + this.esc(r.val) + '</span>' +
        '</div>' +
        '<div class="cb-row-bar"><div class="cb-row-fill ' + (r.cls || 'brand') + '" style="width:' + Math.min(100, Math.max(2, r.barPct || 0)) + '%"></div></div>' +
        ((r.meta != null || r.share != null) ?
          '<div class="cb-row-meta">' +
          (r.meta != null ? this.esc(r.meta) : '') +
          (r.meta != null && r.share != null ? ' · ' : '') +
          (r.share != null ? r.share + '%' : '') +
          '</div>' : '') +
        '</div>'
      ).join('') +
      '</div>';
  }

  projectMiniList(projects) {
    return '<div class="cb-rows">' +
      projects.map(p => {
        const cls = this.healthClsFromLabel(p.health);
        const sched = p.daysRemaining < 0
          ? Math.abs(p.daysRemaining) + 'd overdue'
          : p.daysRemaining + 'd left';
        const budgetPct = p.budgetPct != null ? p.budgetPct : 0;
        return '<div class="cb-row" data-pid="' + this.esc(p.id) + '">' +
          '<div class="cb-row-top">' +
          '<span class="cb-row-label"><strong>' + this.esc(p.id) + '</strong> ' + this.esc(p.name) + '</span>' +
          '<span class="cb-badge ' + cls + ' sm">' + this.esc(p.health) + '</span>' +
          '</div>' +
          '<div class="cb-row-bar"><div class="cb-row-fill ' + this.healthCls(budgetPct) + '" style="width:' + Math.min(100, Math.max(2, budgetPct)) + '%"></div></div>' +
          '<div class="cb-row-meta">' + Math.round(budgetPct) + '% budget · ' + Math.round(p.tPct) + '% time · ' + sched + '</div>' +
          '</div>';
      }).join('') +
      '</div>';
  }

  healthStack(items) {
    return '<div class="cb-rows">' +
      items.map(i =>
        '<div class="cb-row">' +
        '<div class="cb-row-top"><span class="cb-row-label"><span class="cb-dot ' + i.cls + '"></span>' + this.esc(i.label) + '</span>' +
        '<span class="cb-row-val">' + i.n + '</span></div>' +
        '<div class="cb-row-bar"><div class="cb-row-fill ' + i.cls + '" style="width:' + Math.min(100, Math.max(2, i.pct)) + '%"></div></div>' +
        '</div>'
      ).join('') +
      '</div>';
  }

  scheduleNote(t) {
    const cls = this.healthClsFromLabel(t.health);
    const sched = t.daysRemaining < 0
      ? Math.round(t.tPct) + '% time elapsed · ' + Math.abs(t.daysRemaining) + ' days overdue'
      : Math.round(t.tPct) + '% time elapsed · ' + t.daysRemaining + ' days remaining';
    return '<div class="cb-schedule ' + cls + '">' + this.esc(sched) + '</div>';
  }

  emptyNote(msg) { return '<div class="cb-empty">' + this.esc(msg) + '</div>'; }
  moreNote(msg) { return '<div class="cb-more">…and ' + this.esc(msg) + '</div>'; }
  chipList(items) {
    return '<div class="cb-chips">' + items.map(i => '<span class="cb-chip">' + this.esc(i) + '</span>').join('') + '</div>';
  }

  // ==================== SUGGESTIONS ====================

  defaultSuggestions() {
    const id = this.sampleProjectId();
    return [
      { label: 'Budget of ' + id, q: 'What is the budget of ' + id + '?' },
      { label: 'Critical projects', q: 'Which projects are critical?' },
      { label: 'Highest budget', q: 'Which project has the highest budget?' },
      { label: 'Overall summary', q: 'Give me an overall summary' }
    ];
  }

  projSuggestions(p, exclude) {
    const ex = new Set(exclude || []);
    const all = [
      { key: 'budget', label: 'Budget', q: 'Budget of ' + p.id },
      { key: 'man-hour', label: 'Man-hours', q: 'Man-hour cost of ' + p.id },
      { key: 'expense', label: 'Expenses', q: 'Non-man-hour expenses of ' + p.id },
      { key: 'timeline', label: 'Timeline', q: 'Timeline of ' + p.id },
      { key: 'forecast', label: 'Forecast', q: 'Will ' + p.id + ' exceed budget?' }
    ];
    const out = all.filter(s => !ex.has(s.key)).map(s => ({ label: s.label, q: s.q }));
    const isMilestone = (typeof getProjectType === 'function')
      ? getProjectType(p) === 'milestone'
      : p.projectType === 'milestone';
    if (isMilestone && !ex.has('milestone')) {
      out.unshift({ label: 'Milestones', q: 'Milestones of ' + p.id });
    }
    out.push({ label: 'Critical projects', q: 'Which projects are critical?' });
    return out;
  }

  // ==================== PROJECT / EMPLOYEE MATCHING ====================

  extractProject(input) {
    if (!this.projects.length) return null;

    // Direct ID match first — handles any real project ID (incl. alphanumeric
    // ones like PR-2026-DE1) regardless of hyphens/spaces/case.
    const norm = s => (s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const ninput = norm(input);
    const byId = this.projects.find(p => p.id && ninput.includes(norm(p.id)));
    if (byId) return byId;

    let m = input.match(/pr[\s-]*(\d{4})[\s-]*(\d{1,3})/i);
    if (m) {
      const id = 'PR-' + m[1] + '-' + String(parseInt(m[2], 10)).padStart(3, '0');
      const found = this.projects.find(p => p.id.toUpperCase() === id.toUpperCase());
      if (found) return found;
    }

    m = input.match(/pr[\s-]*(\d{1,3})(?!\d)/i);
    if (m) {
      const num = parseInt(m[1], 10);
      const found = this.projects.find(p => parseInt(p.id.split('-').pop(), 10) === num);
      if (found) return found;
    }

    const stop = new Set(['what', 'whats', 'is', 'the', 'of', 'for', 'a', 'an', 'in', 'on', 'to', 'me', 'my',
      'show', 'tell', 'about', 'project', 'budget', 'cost', 'costs', 'man', 'hour', 'hours', 'manhour',
      'expense', 'expenses', 'when', 'does', 'do', 'end', 'start', 'date', 'how', 'much', 'will', 'and',
      'total', 'list', 'status', 'spent', 'remaining', 'exceed', 'with', 'are', 'this', 'that', 'non']);
    const tokens = input.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/)
      .filter(t => t.length >= 3 && !stop.has(t));

    if (!tokens.length) return null;

    let best = null, bestScore = 0;
    for (const p of this.projects) {
      const hay = (p.name + ' ' + p.client + ' ' + (p.location || '')).toLowerCase();
      let score = 0;
      for (const t of tokens) {
        if (hay.includes(t)) score += t.length >= 5 ? 2 : 1;
      }
      if (score > bestScore) { bestScore = score; best = p; }
    }
    return bestScore >= 2 ? best : null;
  }

  findEmployee(input) {
    if (!this.employees.length) return null;
    const clean = input.replace(/[^a-z0-9\s@.]/gi, ' ').toLowerCase();
    const tokens = clean.split(/\s+/).filter(t => t.length >= 3);

    let best = null, bestScore = 0;
    for (const e of this.employees) {
      const name = (e.fullName || '').toLowerCase();
      const email = (e.workEmail || '').toLowerCase();
      let score = 0;
      for (const t of tokens) {
        if (name.includes(t)) score += (t.length >= 5 ? 3 : 2);
        else if (email.includes(t)) score += 1;
      }
      if (e.empNumber && clean.includes(String(e.empNumber).toLowerCase())) score += 3;
      if (score > bestScore) { bestScore = score; best = e; }
    }
    return bestScore >= 3 ? best : null;
  }

  // ==================== DATA HELPERS ====================

  has(input, keywords) {
    return keywords.some(kw => input.includes(kw));
  }

  timeInfo(p) {
    const endStr = p.revisedDate || p.endDate;
    let tPct = 0;
    if (typeof getTimeElapsedPct === 'function') {
      tPct = getTimeElapsedPct(p.startDate, endStr);
    } else if (p.startDate && endStr) {
      const start = new Date(p.startDate + 'T00:00:00').getTime();
      const end = new Date(endStr + 'T23:59:59').getTime();
      tPct = end <= start ? 100 : Math.max(0, Math.min(100, (Date.now() - start) / (end - start) * 100));
    }
    const end = new Date(endStr + 'T23:59:59');
    const daysRemaining = Math.ceil((end - new Date()) / 86400000);

    let health;
    if (daysRemaining < 0 || tPct > 80) health = 'Critical';
    else if (tPct <= 60) health = 'On Track';
    else health = 'Caution';

    return { tPct, daysRemaining, health, endStr };
  }

  costs(projectId) {
    const mh = this.manhours.filter(m => m.projectId === projectId);
    const exp = this.expenses.filter(e => e.projectId === projectId);
    const manHoursCost = mh.reduce((s, m) => s + (m.amount || 0), 0);
    const totalHours = mh.reduce((s, m) => s + (m.hours || 0), 0);
    const expensesCost = exp.reduce((s, e) => s + (e.amount || 0), 0);

    const engMap = {};
    mh.forEach(m => {
      const name = m.engineerName || 'Unknown';
      if (!engMap[name]) engMap[name] = { name, hours: 0, cost: 0 };
      engMap[name].hours += m.hours || 0;
      engMap[name].cost += m.amount || 0;
    });

    return { manHoursCost, expensesCost, total: manHoursCost + expensesCost, totalHours, engineers: Object.values(engMap) };
  }

  money(n, currency, compact) {
    if (typeof fmt !== 'undefined' && fmt.currency) {
      return fmt.currency(n || 0, !!compact, currency || 'INR');
    }
    return (currency === 'USD' ? '$' : '₹') + Math.round(n || 0).toLocaleString('en-IN');
  }

  num(n) {
    return Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 1 });
  }

  dateStr(s) {
    if (!s) return '-';
    return new Date(s + 'T00:00:00').toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  initials(name) {
    const parts = String(name || '?').replace(/[^a-zA-Z\s]/g, '').trim().split(/\s+/);
    if (!parts[0]) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  healthLabel(pct) {
    if (pct <= 60) return 'On Track';
    if (pct <= 80) return 'Caution';
    return 'Critical';
  }

  healthCls(pct) {
    if (pct <= 60) return 'green';
    if (pct <= 80) return 'orange';
    return 'red';
  }

  healthClsFromLabel(label) {
    return ({ 'On Track': 'green', 'Caution': 'orange', 'Critical': 'red' })[label] || 'green';
  }

  statusLabel(s) {
    return ({ 'active': 'Active', 'on-hold': 'On Hold', 'completed': 'Completed' })[s] || s || '-';
  }

  sampleProjectId() {
    return this.projects.length ? this.projects[0].id : 'PR-2026-001';
  }

  needProject(input, example) {
    const html = 'Which project do you mean? Try: <strong>"' + this.esc(example) + '"</strong>';
    const sugg = this.projects.slice(0, 6).map(p => ({ label: p.id, q: example.replace(this.sampleProjectId(), p.id) }));
    return this.err(html, sugg.length ? sugg : this.defaultSuggestions());
  }

  // ==================== ESCAPING + RETURN ====================

  esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // `card` flag tells the UI to render this as a borderless structured card
  // (no chat bubble around it). True whenever the HTML contains a card block.
  isCard(html) {
    return /class="cb-(head|card-title|stats|rows|def|bar-wrap|emp-list)"/.test(html || '');
  }

  ok(html, suggestions) { return { isError: false, html, suggestions: suggestions || [], card: this.isCard(html) }; }
  err(html, suggestions) { const h = this.textBlock(html); return { isError: true, html: h, suggestions: suggestions || [], card: false }; }
}
