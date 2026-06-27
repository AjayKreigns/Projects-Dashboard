// PR Dashboard — Timesheet Bulk Upload
// Handles CSV/XLSX bulk import and manual entry of man-hours

const TS = (() => {
  const UPLOAD_KEY = 'prdb_ts_uploads';

  let _file        = null;
  let _rows        = [];
  let _skipped     = [];
  let _staged      = [];
  let _tab         = 'upload';
  let _savedScroll = 0;

  // ── Storage helpers ───────────────────────────────────────
  function getHistory() {
    try { return JSON.parse(localStorage.getItem(UPLOAD_KEY)) || []; } catch { return []; }
  }
  function findPrev(name) { return getHistory().find(h => h.filename === name) || null; }
  function recordUpload(name, n) {
    const h = getHistory();
    h.push({ filename: name, date: new Date().toISOString().split('T')[0], rowCount: n });
    localStorage.setItem(UPLOAD_KEY, JSON.stringify(h));
  }
  function getEmps() {
    try { return JSON.parse(localStorage.getItem('prdb_employees')) || []; } catch { return []; }
  }

  // ── Normalise row keys ────────────────────────────────────
  // Date cells from XLSX arrive as JS Date objects (cellDates:true); format them
  // to YYYY-MM-DD so parseDateRobust handles them trivially.
  function norm(raw) {
    const out = {};
    Object.keys(raw).forEach(k => {
      const val = raw[k];
      let strVal;
      if (val instanceof Date && !isNaN(val)) {
        const y  = val.getFullYear();
        const mo = String(val.getMonth() + 1).padStart(2, '0');
        const d  = String(val.getDate()).padStart(2, '0');
        strVal = y + '-' + mo + '-' + d;
      } else {
        strVal = (val == null) ? '' : String(val).trim();
      }
      out[k.trim().toLowerCase().replace(/\s+/g, ' ')] = strVal;
    });
    return out;
  }

  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function fmtAmt(n) {
    return Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  // ── Date parsing (type-aware, handles Excel serials) ──────
  // Must be called on the RAW value before norm() stringifies it.
  function _parseDate(val) {
    if (val == null || val === '') return '';
    // JS Date object (from cellDates: true)
    if (val instanceof Date && !isNaN(val)) {
      var y = val.getFullYear();
      var mo = String(val.getMonth() + 1).padStart(2, '0');
      var dy = String(val.getDate()).padStart(2, '0');
      return y + '-' + mo + '-' + dy;
    }
    // Excel serial number (numeric, ~40000–70000 range covers 2009–2091)
    if (typeof val === 'number' && val > 40000 && val < 70000) {
      var dt = new Date(Math.round((val - 25569) * 86400 * 1000));
      return dt.toISOString().split('T')[0];
    }
    // String — delegate to the existing robust parser
    return parseDateRobust(String(val).trim()) || String(val).trim();
  }

  // ── Generate a batch of unique MH IDs ─────────────────────
  // DB.nextMhId() uses length+1 and doesn't change until after save,
  // so every entry in a bulk map would get the same ID. Instead, find
  // the highest existing numeric suffix and count up locally.
  function _nextMhIds(count) {
    var all = DB.getManHours();
    var maxNum = all.reduce(function(mx, m) {
      var n = parseInt((m.id || '').replace(/^MH-0*/, '') || '0', 10);
      return isNaN(n) ? mx : Math.max(mx, n);
    }, 0);
    var ids = [];
    for (var i = 0; i < count; i++) {
      ids.push('MH-' + String(maxNum + i + 1).padStart(6, '0'));
    }
    return ids;
  }

  // ── Modal lifecycle ───────────────────────────────────────
  function open() {
    var pc = document.querySelector('.page-content');
    _savedScroll = pc ? pc.scrollTop : 0;
    _reset();
    document.getElementById('modalTimesheets').classList.add('show');
  }

  function close() {
    document.getElementById('modalTimesheets').classList.remove('show');
    var pc = document.querySelector('.page-content');
    if (pc) pc.scrollTop = _savedScroll;
  }

  function _reset() {
    _file = null; _rows = []; _skipped = []; _staged = []; _tab = 'upload';
    _step(1);
    _switchTab('upload');
    var fi = document.getElementById('tsFileInfo');
    if (fi) fi.innerHTML = '';
    var inp = document.getElementById('tsFileInput');
    if (inp) inp.value = '';
    var dz = document.getElementById('tsDropzone');
    if (dz) dz.classList.remove('drag-over', 'has-file');
    _renderStaging();
    _clearForm();
    _populateDatalists();
  }

  function _step(n) {
    document.getElementById('tsStep1').style.display = n === 1 ? '' : 'none';
    document.getElementById('tsStep2').style.display = n === 2 ? '' : 'none';
  }

  // ── Tab switching ─────────────────────────────────────────
  function _switchTab(tab) {
    _tab = tab;
    document.getElementById('tsPanelUpload').style.display = tab === 'upload' ? '' : 'none';
    document.getElementById('tsPanelManual').style.display = tab === 'manual' ? '' : 'none';
    document.getElementById('tsTabUpload').classList.toggle('active', tab === 'upload');
    document.getElementById('tsTabManual').classList.toggle('active', tab === 'manual');
    document.getElementById('tsFooterUpload').style.display = tab === 'upload' ? '' : 'none';
    document.getElementById('tsFooterManual').style.display = tab === 'manual' ? '' : 'none';
  }
  function switchTab(tab) { _switchTab(tab); }

  // ── Datalists ─────────────────────────────────────────────
  function _populateDatalists() {
    var emps  = getEmps();
    var projs = DB.getProjects();
    var enl = document.getElementById('tsEmpNumList');
    if (enl) enl.innerHTML = emps.map(function(e) {
      return '<option value="' + esc(String(e.empNumber)) + '">';
    }).join('');
    var pcl = document.getElementById('tsProjCodeList');
    if (pcl) pcl.innerHTML = projs.map(function(p) {
      return '<option value="' + esc(p.id) + '">';
    }).join('');
  }

  // ── File selection ────────────────────────────────────────
  function handleDragOver(e) {
    e.preventDefault();
    document.getElementById('tsDropzone').classList.add('drag-over');
  }
  function handleDragLeave() {
    document.getElementById('tsDropzone').classList.remove('drag-over');
  }
  function handleDrop(e) {
    e.preventDefault();
    document.getElementById('tsDropzone').classList.remove('drag-over');
    var f = e.dataTransfer.files[0];
    if (f) _selectFile(f);
  }
  function handleFileInput(e) {
    var f = e.target.files[0];
    if (f) _selectFile(f);
  }

  function _selectFile(f) {
    var ext = f.name.split('.').pop().toLowerCase();
    if (!['csv', 'xlsx', 'xls'].includes(ext)) {
      showToast('Only CSV and XLSX files are supported', 'error'); return;
    }
    _file = f;
    document.getElementById('tsFileInfo').innerHTML =
      '<strong>' + esc(f.name) + '</strong> <span>(' + (f.size / 1024).toFixed(1) + ' KB)</span>';
    document.getElementById('tsDropzone').classList.add('has-file');
  }

  // ── Parse ─────────────────────────────────────────────────
  function parseFile() {
    if (!_file) { showToast('Select a file first', 'error'); return; }

    var prev = findPrev(_file.name);
    if (prev) {
      if (!confirm('"' + _file.name + '" was already uploaded on ' + prev.date + '.\n\nProceed anyway?')) return;
    }

    var ext = _file.name.split('.').pop().toLowerCase();
    var reader = new FileReader();
    reader.onerror = function() { showToast('Could not read file', 'error'); };

    reader.onload = function(e) {
      try {
        if (ext === 'xlsx' || ext === 'xls') {
          var wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
          var ws = wb.Sheets[wb.SheetNames[0]];
          _processRaw(XLSX.utils.sheet_to_json(ws, { defval: '', cellDates: true }));
        } else {
          Papa.parse(_file, {
            header: true, skipEmptyLines: true,
            complete: function(r) { _processRaw(r.data); },
            error: function(er) { showToast('CSV parse error: ' + er.message, 'error'); }
          });
        }
      } catch (err) { showToast('File error: ' + err.message, 'error'); }
    };

    if (ext === 'xlsx' || ext === 'xls') reader.readAsArrayBuffer(_file);
    else reader.readAsText(_file);
  }

  // ── Validate rows ─────────────────────────────────────────
  function _processRaw(rawRows) {
    if (!rawRows.length) { showToast('No data rows found', 'error'); return; }

    var projs  = DB.getProjects();
    var emps   = getEmps();
    var pMap   = {};
    projs.forEach(function(p) { pMap[p.id.trim().toUpperCase()] = p; });
    var eNumMap = {};
    emps.forEach(function(e) { eNumMap[String(e.empNumber).trim()] = e; });

    var ok = [], bad = [];

    rawRows.forEach(function(raw, i) {
      // Extract raw date value BEFORE norm() converts it to a string,
      // so _parseDate() can detect Date objects and numeric Excel serials.
      var rawDateValue = (function() {
        var keys = Object.keys(raw);
        for (var ki = 0; ki < keys.length; ki++) {
          if (keys[ki].trim().toLowerCase() === 'date') return raw[keys[ki]];
        }
        return null;
      })();

      var r        = norm(raw);
      var projCode = (r['project code'] || r['pr number'] || '').toUpperCase().trim();
      var empNum   = r['employee number'] || r['emp number'] || r['empno'] || '';
      var empName  = r['employee name'] || r['engineer name'] || r['name'] || '';
      var hours    = parseFloat(r['total hours'] || r['hours'] || '0');
      var task     = r['task'] || '';
      var comments = r['comments'] || r['comment'] || r['remarks'] || '';

      var proj = pMap[projCode];
      if (!projCode || !proj) {
        bad.push({ row: i + 2, reason: 'unknown_proj', projCode: projCode, empName: empName });
        return;
      }
      var parsedDate = _parseDate(rawDateValue);
      if (!parsedDate || !empName || !hours || hours <= 0) {
        bad.push({ row: i + 2, reason: 'missing', projCode: projCode, empName: empName });
        return;
      }

      var date  = parsedDate;
      var emp   = eNumMap[empNum.trim()] ||
                  emps.find(function(e) {
                    return e.fullName && e.fullName.toLowerCase() === empName.toLowerCase();
                  });
      var rate   = emp ? (parseFloat(emp.mhExpense) || 0) : 0;
      var amount = Math.round(hours * rate * 100) / 100;

      ok.push({
        row: i + 2, projCode: projCode, projectId: proj.id, projectName: proj.name,
        empNum: empNum || (emp ? emp.empNumber : ''),
        engineerName: empName,
        designation: emp ? (emp.jobTitle || '') : '',
        task: task, date: date, hours: hours, rate: rate, amount: amount,
        comments: comments, empFound: !!emp, sourceFile: _file.name
      });
    });

    // Any unknown project codes → hard block
    var unknownProj = bad.filter(function(b) { return b.reason === 'unknown_proj'; });
    if (unknownProj.length) {
      var codes = unknownProj
        .map(function(b) { return b.projCode; })
        .filter(function(v, i, a) { return a.indexOf(v) === i; })
        .join(', ');
      showToast('Upload blocked — unknown project code(s): ' + codes, 'error');
      return;
    }

    if (!ok.length) { showToast('No valid rows found. Check file format.', 'error'); return; }

    _rows    = ok;
    _skipped = bad.filter(function(b) { return b.reason === 'missing'; });
    _showPreview();
  }

  // ── Preview ───────────────────────────────────────────────
  function _showPreview() {
    _step(2);
    var totalHrs = _rows.reduce(function(s, r) { return s + r.hours; }, 0);
    var totalAmt = _rows.reduce(function(s, r) { return s + r.amount; }, 0);
    var projSet  = {};
    _rows.forEach(function(r) { projSet[r.projCode] = 1; });
    var projCount = Object.keys(projSet).length;
    var noEmp    = _rows.filter(function(r) { return !r.empFound; });

    document.getElementById('tsPreviewFilename').textContent = _file ? _file.name : '';
    document.getElementById('tsPreviewSummary').innerHTML =
      '<span><strong>' + _rows.length + '</strong> rows</span>' +
      '<span class="ts-sum-sep">·</span>' +
      '<span><strong>' + projCount + '</strong> project' + (projCount !== 1 ? 's' : '') + '</span>' +
      '<span class="ts-sum-sep">·</span>' +
      '<span><strong>' + totalHrs.toFixed(1) + '</strong> hrs</span>' +
      '<span class="ts-sum-sep">·</span>' +
      '<span><strong>' + fmtAmt(totalAmt) + '</strong></span>';

    var warn = '';
    if (noEmp.length) {
      var names = noEmp
        .map(function(r) { return r.engineerName; })
        .filter(function(v, i, a) { return a.indexOf(v) === i; })
        .slice(0, 5).join(', ');
      warn += '<div class="ts-warn-banner">' +
        '<strong>&#9888; ' + noEmp.length + ' entr' + (noEmp.length > 1 ? 'ies' : 'y') +
        ' with unknown employee</strong> — rate set to &#8377;0. Update manually after import.' +
        '<div class="ts-warn-names">' + esc(names) + (noEmp.length > 5 ? ' …' : '') + '</div>' +
        '</div>';
    }
    if (_skipped.length) {
      warn += '<div class="ts-warn-banner ts-warn-skip">' +
        '<strong>' + _skipped.length + ' row' + (_skipped.length > 1 ? 's' : '') +
        ' skipped</strong> — missing Date, Employee Name, or Hours.' +
        '</div>';
    }
    document.getElementById('tsPreviewWarnings').innerHTML = warn;

    document.getElementById('tsPreviewTableBody').innerHTML = _rows.map(function(r) {
      return '<tr class="' + (r.empFound ? '' : 'ts-row-warn') + '">' +
        '<td>' + esc(r.date) + '</td>' +
        '<td>' + esc(r.empNum || '—') + '</td>' +
        '<td>' + esc(r.engineerName) + '</td>' +
        '<td><span class="ts-proj-badge">' + esc(r.projCode) + '</span></td>' +
        '<td>' + esc(r.task || '—') + '</td>' +
        '<td class="ts-num">' + r.hours + '</td>' +
        '<td class="ts-num">' + (r.rate ? fmtAmt(r.rate) : '<span class="ts-zero">0.00</span>') + '</td>' +
        '<td class="ts-num">' + (r.amount ? fmtAmt(r.amount) : '<span class="ts-zero">0.00</span>') + '</td>' +
        '<td>' + (r.empFound
          ? '<span class="ts-st-ok">&#10003;</span>'
          : '<span class="ts-st-warn">&#9888; No rate</span>') + '</td>' +
        '</tr>';
    }).join('');
  }

  // ── Confirm import ────────────────────────────────────────
  function confirmImport() {
    if (!_rows.length) return;
    var ids = _nextMhIds(_rows.length);
    var entries = _rows.map(function(r, i) {
      return {
        id: ids[i], projectId: r.projectId,
        empNumber: r.empNum, engineerName: r.engineerName,
        designation: r.designation, task: r.task,
        date: r.date, hours: r.hours, rate: r.rate,
        amount: r.amount, comments: r.comments,
        sourceFile: r.sourceFile
      };
    });
    DB.addManHours(entries);
    if (_file) recordUpload(_file.name, entries.length);
    var noRate = entries.filter(function(e) { return !e.rate; }).length;
    var msg = '✓ ' + entries.length + ' timesheet entr' + (entries.length > 1 ? 'ies' : 'y') + ' imported';
    if (noRate) msg += ' · ' + noRate + ' at ₹0 rate (update manually)';
    close();
    renderTable();
    renderStatusStrip();
    showToast(msg);
    // Restore scroll after render (renderTable may reset DOM scroll)
    var pc = document.querySelector('.page-content');
    if (pc) pc.scrollTop = _savedScroll;
  }

  function goBack() { _step(1); }

  // ── Manual entry ──────────────────────────────────────────
  function _clearForm() {
    ['tsManualDate', 'tsManualEmpNum', 'tsManualEmpName', 'tsManualClient',
     'tsManualProjName', 'tsManualProjCode', 'tsManualTask', 'tsManualHours',
     'tsManualComments'].forEach(function(id) {
      var el = document.getElementById(id); if (el) el.value = '';
    });
  }

  function onEmpNumInput() {
    var num = document.getElementById('tsManualEmpNum').value.trim();
    var emp = getEmps().find(function(e) { return String(e.empNumber).trim() === num; });
    if (emp) document.getElementById('tsManualEmpName').value = emp.fullName;
  }

  function onProjCodeInput() {
    var code = document.getElementById('tsManualProjCode').value.trim().toUpperCase();
    var proj = DB.getProject(code);
    if (proj) {
      document.getElementById('tsManualProjName').value = proj.name;
      document.getElementById('tsManualClient').value   = proj.client;
    }
  }

  function addManualEntry() {
    var date     = document.getElementById('tsManualDate').value;
    var empNum   = document.getElementById('tsManualEmpNum').value.trim();
    var empName  = document.getElementById('tsManualEmpName').value.trim();
    var projCode = document.getElementById('tsManualProjCode').value.trim().toUpperCase();
    var task     = document.getElementById('tsManualTask').value.trim();
    var hours    = parseFloat(document.getElementById('tsManualHours').value);
    var comments = document.getElementById('tsManualComments').value.trim();

    if (!date || !empName || !projCode || !hours || hours <= 0) {
      showToast('Date, Employee Name, Project Code and Hours are required', 'error'); return;
    }
    var proj = DB.getProject(projCode);
    if (!proj) { showToast('Project code "' + projCode + '" not found', 'error'); return; }

    var emps = getEmps();
    var emp  = emps.find(function(e) { return String(e.empNumber).trim() === empNum; }) ||
               emps.find(function(e) { return e.fullName && e.fullName.toLowerCase() === empName.toLowerCase(); });
    var rate = emp ? (parseFloat(emp.mhExpense) || 0) : 0;

    _staged.push({
      projectId: proj.id, empNum: empNum, engineerName: empName,
      designation: emp ? (emp.jobTitle || '') : '',
      task: task, date: date, hours: hours, rate: rate,
      amount: Math.round(hours * rate * 100) / 100,
      comments: comments, empFound: !!emp, sourceFile: 'manual'
    });

    _renderStaging();
    _clearForm();
    if (!rate) showToast('Employee "' + empName + '" not found — rate set to ₹0', 'warning');
  }

  function removeStaged(i) { _staged.splice(i, 1); _renderStaging(); }

  function _renderStaging() {
    var el = document.getElementById('tsManualStaging');
    if (!el) return;
    if (!_staged.length) { el.innerHTML = ''; return; }
    var total = _staged.reduce(function(s, e) { return s + e.amount; }, 0);
    el.innerHTML =
      '<div class="ts-staging-head">' + _staged.length +
      ' entr' + (_staged.length > 1 ? 'ies' : 'y') + ' staged &nbsp;&middot;&nbsp; ' +
      fmtAmt(total) + ' total</div>' +
      '<div class="ts-staging-wrap"><table class="ts-staging-table">' +
      '<thead><tr><th>Date</th><th>Engineer</th><th>Project</th><th>Task</th>' +
      '<th class="ts-num">Hrs</th><th class="ts-num">Amount</th><th></th></tr></thead>' +
      '<tbody>' + _staged.map(function(e, i) {
        return '<tr>' +
          '<td>' + esc(e.date) + '</td>' +
          '<td>' + esc(e.engineerName) + '</td>' +
          '<td>' + esc(e.projectId) + '</td>' +
          '<td>' + esc(e.task || '—') + '</td>' +
          '<td class="ts-num">' + e.hours + '</td>' +
          '<td class="ts-num">' + fmtAmt(e.amount) + '</td>' +
          '<td><button class="ts-rm-btn" onclick="TS.removeStaged(' + i + ')">&#215;</button></td>' +
          '</tr>';
      }).join('') + '</tbody></table></div>';
  }

  function saveManualEntries() {
    if (!_staged.length) { showToast('Add at least one entry first', 'error'); return; }
    var ids = _nextMhIds(_staged.length);
    var entries = _staged.map(function(r, i) {
      return {
        id: ids[i], projectId: r.projectId,
        empNumber: r.empNum, engineerName: r.engineerName,
        designation: r.designation, task: r.task,
        date: r.date, hours: r.hours, rate: r.rate,
        amount: r.amount, comments: r.comments, sourceFile: 'manual'
      };
    });
    DB.addManHours(entries);
    var noRate = entries.filter(function(e) { return !e.rate; }).length;
    var msg = '✓ ' + entries.length + ' entr' + (entries.length > 1 ? 'ies' : 'y') + ' saved';
    if (noRate) msg += ' · ' + noRate + ' at ₹0 rate';
    close();
    renderTable();
    renderStatusStrip();
    showToast(msg);
    var pc = document.querySelector('.page-content');
    if (pc) pc.scrollTop = _savedScroll;
  }

  // ── Download template ─────────────────────────────────────
  function downloadTemplate() {
    var header = 'DATE,Employee Number,Employee Name,Client Name,Project Name,Project Code,Task,Total Hours,Comments\n';
    var sample = '2026-06-13,0501,John Doe,Saudi Aramco,Subsurface Flow Modeling,PR-2026-001,CFD Analysis,8,Week 24 work\n';
    var blob = new Blob([header + sample], { type: 'text/csv;charset=utf-8;' });
    var url  = URL.createObjectURL(blob);
    var a    = document.createElement('a');
    a.href = url; a.download = 'Timesheet_Upload_Template.csv';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
  }

  return {
    open, close, switchTab, goBack, parseFile, confirmImport,
    handleDragOver, handleDragLeave, handleDrop, handleFileInput,
    onEmpNumInput, onProjCodeInput,
    addManualEntry, removeStaged, saveManualEntries, downloadTemplate
  };
})();
