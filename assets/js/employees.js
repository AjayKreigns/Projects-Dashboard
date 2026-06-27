// ============================================================
// PR Dashboard — Employees Management
// Author: Ajaykumar K
// ============================================================

let allEmployees = [];
let filteredEmployees = [];
let currentPage = 1;
let pageSize = localStorage.getItem('prdb_pageSize') ? parseInt(localStorage.getItem('prdb_pageSize')) : 10;

document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  initSidebar();
  document.getElementById('topbarDate').textContent = todayStr();

  // Load employees from LocalStorage
  loadEmployees();
  renderSummary();
  populateFilters();
  renderTable();

  // Excel upload
  const excelZone = document.getElementById('excelDropZone');
  const excelInput = document.getElementById('excelInput');

  excelZone.addEventListener('click', () => excelInput.click());
  excelZone.addEventListener('dragover', e => {
    e.preventDefault();
    excelZone.classList.add('drag-over');
  });
  excelZone.addEventListener('dragleave', () => excelZone.classList.remove('drag-over'));
  excelZone.addEventListener('drop', e => {
    e.preventDefault();
    excelZone.classList.remove('drag-over');
    if (e.dataTransfer.files[0]) parseExcel(e.dataTransfer.files[0]);
  });
  excelInput.addEventListener('change', () => { if (excelInput.files[0]) parseExcel(excelInput.files[0]); });

  // Manual form
  document.getElementById('btnSaveEmployee').addEventListener('click', saveManualEmployee);
  document.getElementById('btnClearForm').addEventListener('click', clearForm);
  document.getElementById('btnToggleForm').addEventListener('click', toggleForm);

  // Filters
  document.getElementById('searchInput').addEventListener('input', () => { currentPage = 1; applyFilters(); });
  document.getElementById('filterLocation').addEventListener('change', () => { currentPage = 1; applyFilters(); });
  document.getElementById('filterGrade').addEventListener('change', () => { currentPage = 1; applyFilters(); });
  // Set initial page size selector value
  const pageSizeSelect = document.getElementById('pageSize');
  if (pageSize === 10) pageSizeSelect.value = '10';
  else if (pageSize === 50) pageSizeSelect.value = '50';
  else if (pageSize === 100) pageSizeSelect.value = '100';

  pageSizeSelect.addEventListener('change', (e) => {
    const val = e.target.value;
    pageSize = val === 'all' ? filteredEmployees.length : parseInt(val);
    localStorage.setItem('prdb_pageSize', pageSize);
    currentPage = 1;
    renderTable();
  });

  // Export & Delete All
  document.getElementById('btnExport').addEventListener('click', exportEmployees);
  document.getElementById('btnDeleteAll').addEventListener('click', deleteAllEmployees);
});

// ── Load Employees from LocalStorage ──────────────────────
function loadEmployees() {
  const stored = localStorage.getItem('prdb_employees') || '[]';
  try {
    allEmployees = JSON.parse(stored);
  } catch (e) {
    allEmployees = [];
  }
  filteredEmployees = [...allEmployees];
}

// ── Save Employees to LocalStorage ────────────────────────
function saveEmployees() {
  localStorage.setItem('prdb_employees', JSON.stringify(allEmployees));
  renderSummary();
  populateFilters();
  applyFilters();
}

// ── Parse Excel File ─────────────────────────────────────
function parseExcel(file) {
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const data = e.target.result;

      // Try parsing as Excel first
      if (file.name.endsWith('.xlsx') || file.name.endsWith('.xls')) {
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json(worksheet);

        if (rows.length === 0) {
          showToast('No data found in Excel file', 'error');
          return;
        }

        const newEmployees = parseRows(rows);
        addEmployees(newEmployees);
      } else {
        // Parse as CSV
        Papa.parse(file, {
          header: true,
          skipEmptyLines: true,
          complete: (results) => {
            if (results.data.length === 0) {
              showToast('No data found in CSV file', 'error');
              return;
            }
            const newEmployees = parseRows(results.data);
            addEmployees(newEmployees);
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

// ── Parse Rows (Excel or CSV) ────────────────────────────
function parseRows(rows) {
  const newEmployees = [];
  let added = 0;
  let skipped = 0;

  rows.forEach(row => {
    // Normalize column names (trim spaces, lowercase)
    const normalized = {};
    Object.keys(row).forEach(key => {
      const lowerKey = key.trim().toLowerCase().replace(/\s+/g, ' ');
      normalized[lowerKey] = row[key];
    });

    // Extract fields
    const empNumber = (normalized['employee number'] || normalized['employee #'] || '').trim();
    const fullName = (normalized['full name'] || normalized['name'] || '').trim();
    const workEmail = (normalized['work email'] || normalized['email'] || '').trim();
    const location = (normalized['location'] || '').trim();
    const jobTitle = (normalized['job title'] || normalized['title'] || '').trim();
    const grade = (normalized['employee grade'] || normalized['grade'] || '').trim();
    const mhExpense = parseFloat(normalized['man-hour expenses'] || normalized['man-hour expense'] || normalized['mh expense'] || normalized['mh expenses'] || 0) || 0;

    // Validate required fields
    if (!empNumber || !fullName || !workEmail || !location || !jobTitle || !grade) {
      skipped++;
      return;
    }

    // Check for duplicates
    if (allEmployees.some(e => e.empNumber === empNumber)) {
      skipped++;
      return;
    }

    newEmployees.push({
      id: DB.nextEmpId ? DB.nextEmpId() : `EMP-${Date.now()}`,
      empNumber,
      fullName,
      workEmail,
      location,
      jobTitle,
      grade,
      mhExpense
    });
    added++;
  });

  if (added > 0) showToast(`✓ ${added} employees imported${skipped ? ` (${skipped} skipped)` : ''}`);
  else showToast(`0 employees imported. ${skipped} rows skipped (check format).`, 'error');

  return newEmployees;
}

// ── Download Template ──────────────────────────────────────
function downloadEmployeeTemplate() {
  const headers = "Employee Number,Full Name,Work Email,Location,Job Title,Employee Grade,MH Expenses\n";
  const sampleRow = "0501,John Doe,john.doe@ifluids.com,Chennai,Senior Engineer,MG3,100\n";
  const blob = new Blob([headers + sampleRow], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", "Employee_Template.csv");
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// ── Add Employees ────────────────────────────────────────
function addEmployees(newEmployees) {
  allEmployees.push(...newEmployees);
  saveEmployees();
  document.getElementById('excelInput').value = '';
}

// ── Save Manual Employee ─────────────────────────────────
function saveManualEmployee() {
  const empNumber = document.getElementById('empNumber').value.trim();
  const fullName = document.getElementById('empName').value.trim();
  const workEmail = document.getElementById('empEmail').value.trim();
  const location = document.getElementById('empLocation').value.trim();
  const jobTitle = document.getElementById('empJobTitle').value.trim();
  const grade = document.getElementById('empGrade').value;
  const mhExpense = parseFloat(document.getElementById('empMHExpense').value) || 0;

  if (!empNumber || !fullName || !workEmail || !location || !jobTitle || !grade) {
    showToast('Please fill all required fields', 'error');
    return;
  }

  if (allEmployees.some(e => e.empNumber === empNumber)) {
    showToast(`Employee # ${empNumber} already exists`, 'error');
    return;
  }

  const emp = {
    id: `EMP-${Date.now()}`,
    empNumber,
    fullName,
    workEmail,
    location,
    jobTitle,
    grade,
    mhExpense
  };

  allEmployees.push(emp);
  saveEmployees();
  clearForm();

  // Reset filters and go to page 1 to see the new employee
  document.getElementById('searchInput').value = '';
  document.getElementById('filterLocation').value = '';
  document.getElementById('filterGrade').value = '';
  currentPage = 1;
  applyFilters();

  showToast(`✓ Employee ${fullName} added`);

  // Scroll to table
  setTimeout(() => {
    const tableCard = document.querySelector('.table-card');
    if (tableCard) {
      tableCard.scrollIntoView({ behavior: 'smooth' });
    }
  }, 300);
}

// ── Clear Form ───────────────────────────────────────────
function clearForm() {
  document.getElementById('empNumber').value = '';
  document.getElementById('empName').value = '';
  document.getElementById('empEmail').value = '';
  document.getElementById('empLocation').value = '';
  document.getElementById('empJobTitle').value = '';
  document.getElementById('empGrade').value = '';
  document.getElementById('empMHExpense').value = '';
}

// ── Toggle Form ──────────────────────────────────────────
function toggleForm() {
  const container = document.getElementById('manualFormContainer');
  const btn = document.getElementById('btnToggleForm');
  const isHidden = container.style.display === 'none';
  container.style.display = isHidden ? 'grid' : 'none';
  btn.textContent = isHidden ? 'Hide' : 'Show';
}

// ── Render Summary Cards ─────────────────────────────────
function renderSummary() {
  document.getElementById('totalEmps').textContent = allEmployees.length;

  const locations = [...new Set(allEmployees.map(e => e.location))].length;
  document.getElementById('totalLocations').textContent = locations;

  const grades = [...new Set(allEmployees.map(e => e.grade))].length;
  document.getElementById('totalGrades').textContent = grades;

  const totalExpense = allEmployees.reduce((s, e) => s + (e.mhExpense || 0), 0);
  document.getElementById('totalMHExpense').textContent = fmt.currency(totalExpense, true);
}

// ── Populate Filter Dropdowns ────────────────────────────
function populateFilters() {
  const locations = [...new Set(allEmployees.map(e => e.location).filter(Boolean))].sort();
  const locationSelect = document.getElementById('filterLocation');
  const currentValue = locationSelect.value;

  locationSelect.innerHTML = '<option value="">All Locations</option>';
  locations.forEach(loc => {
    const opt = document.createElement('option');
    opt.value = loc;
    opt.textContent = loc;
    locationSelect.appendChild(opt);
  });
  locationSelect.value = currentValue;

  // Populate location datalist for manual form
  const locationList = document.getElementById('locationList');
  locationList.innerHTML = '';
  locations.forEach(loc => {
    const opt = document.createElement('option');
    opt.value = loc;
    locationList.appendChild(opt);
  });
}

// ── Apply Filters ────────────────────────────────────────
function applyFilters() {
  const search = document.getElementById('searchInput').value.toLowerCase();
  const locFilter = document.getElementById('filterLocation').value;
  const gradeFilter = document.getElementById('filterGrade').value;

  filteredEmployees = allEmployees.filter(emp => {
    const matchSearch = !search ||
      emp.fullName.toLowerCase().includes(search) ||
      emp.workEmail.toLowerCase().includes(search) ||
      emp.empNumber.toLowerCase().includes(search);

    const matchLoc = !locFilter || emp.location === locFilter;
    const matchGrade = !gradeFilter || emp.grade === gradeFilter;

    return matchSearch && matchLoc && matchGrade;
  });

  currentPage = 1;
  renderTable();
}

// ── Render Table ─────────────────────────────────────────
function renderTable() {
  const tbody = document.getElementById('tableBody');

  if (filteredEmployees.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9"><div class="empty-state">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/></svg>
      <h3>No employees found</h3>
      <p>Try adjusting your filters or add new employees</p>
    </div></td></tr>`;
    return;
  }

  const total = filteredEmployees.length;
  const pages = Math.ceil(total / pageSize);
  currentPage = Math.min(currentPage, pages);

  const start = (currentPage - 1) * pageSize;
  const slice = filteredEmployees.slice(start, start + pageSize);

  // Render pagination controls
  renderPaginationControls(total, pages);

  const gradeClasses = {
    'MG1': 'mg1',
    'MG2': 'mg2',
    'MG3': 'mg3',
    'MG4': 'mg4',
    'MG5': 'mg5',
    'MG6': 'mg6'
  };

  tbody.innerHTML = slice.map((emp, idx) => `
    <tr>
      <td class="emp-srno">${start + idx + 1}</td>
      <td><strong>${emp.empNumber}</strong></td>
      <td>${emp.fullName}</td>
      <td style="font-family:'IBM Plex Mono',monospace;font-size:12px">${emp.workEmail}</td>
      <td>${emp.location}</td>
      <td>${emp.jobTitle}</td>
      <td>
        <span class="emp-grade-badge ${gradeClasses[emp.grade] || 'mg6'}">
          ${emp.grade}
        </span>
      </td>
      <td style="text-align:right;font-family:'IBM Plex Mono',monospace">₹${fmt.num(Math.round(emp.mhExpense))}</td>
      <td class="emp-actions">
        <button class="emp-action-btn" onclick="editEmployee('${emp.id}')">Edit</button>
        <button class="emp-action-btn" onclick="deleteEmployee('${emp.id}','${emp.fullName.replace(/'/g, "\\'")}')">Delete</button>
      </td>
    </tr>
  `).join('');
}

// ── Edit Employee ────────────────────────────────────────
function editEmployee(id) {
  const emp = allEmployees.find(e => e.id === id);
  if (!emp) return;

  document.getElementById('empNumber').value = emp.empNumber;
  document.getElementById('empName').value = emp.fullName;
  document.getElementById('empEmail').value = emp.workEmail;
  document.getElementById('empLocation').value = emp.location;
  document.getElementById('empJobTitle').value = emp.jobTitle;
  document.getElementById('empGrade').value = emp.grade;
  document.getElementById('empMHExpense').value = emp.mhExpense || 0;

  // Show form and scroll to it
  const container = document.getElementById('manualFormContainer');
  if (container.style.display === 'none') {
    container.style.display = 'grid';
    document.getElementById('btnToggleForm').textContent = 'Hide';
  }

  // Update button to save changes
  const saveBtn = document.getElementById('btnSaveEmployee');
  const originalText = saveBtn.textContent;
  saveBtn.textContent = 'Update Employee';
  saveBtn.onclick = () => {
    const empNumber = document.getElementById('empNumber').value.trim();
    const fullName = document.getElementById('empName').value.trim();
    const workEmail = document.getElementById('empEmail').value.trim();
    const location = document.getElementById('empLocation').value.trim();
    const jobTitle = document.getElementById('empJobTitle').value.trim();
    const grade = document.getElementById('empGrade').value;
    const mhExpense = parseFloat(document.getElementById('empMHExpense').value) || 0;

    if (!empNumber || !fullName || !workEmail || !location || !jobTitle || !grade) {
      showToast('Please fill all required fields', 'error');
      return;
    }

    const idx = allEmployees.findIndex(e => e.id === id);
    allEmployees[idx] = { id, empNumber, fullName, workEmail, location, jobTitle, grade, mhExpense };
    saveEmployees();
    clearForm();
    saveBtn.textContent = originalText;
    saveBtn.onclick = saveManualEmployee;

    // Refresh table to show updates
    currentPage = 1;
    applyFilters();

    showToast(`✓ ${fullName} updated`);
  };

  container.scrollIntoView({ behavior: 'smooth' });
}

// ── Delete Employee ─────────────────────────────────────
function deleteEmployee(id, name) {
  confirmAction(`Delete <strong>${name}</strong>?`, () => {
    allEmployees = allEmployees.filter(e => e.id !== id);
    saveEmployees();
    currentPage = 1;
    applyFilters();
    showToast(`${name} removed`, 'error');
  });
}

// ── Delete All Employees ────────────────────────────────
function deleteAllEmployees() {
  if (allEmployees.length === 0) {
    showToast('No employees to delete', 'error');
    return;
  }

  const count = allEmployees.length;
  const modal = document.createElement('div');
  modal.style.cssText = `
    position: fixed; top: 0; left: 0; right: 0; bottom: 0;
    background: rgba(0,0,0,0.5); display: flex; align-items: center;
    justify-content: center; z-index: 9999;
  `;

  modal.innerHTML = `
    <div style="
      background: var(--surface); border-radius: 12px; padding: 32px;
      max-width: 420px; box-shadow: 0 10px 40px rgba(0,0,0,0.3);
    ">
      <div style="margin-bottom: 24px;">
        <div style="
          font-size: 18px; font-weight: 700; color: var(--text-1);
          margin-bottom: 8px;
        ">⚠️ Delete All Employees</div>
        <div style="
          font-size: 13px; color: var(--text-2); line-height: 1.6;
          margin-bottom: 16px;
        ">
          You are about to delete <strong>${count} employee${count !== 1 ? 's' : ''}</strong>.
          This action <strong>cannot be undone</strong>.
          <br/><br/>
          Type <strong style="color: var(--red)">DELETE ALL</strong> to confirm:
        </div>
        <input type="text" id="deleteConfirmInput" placeholder="Type DELETE ALL to confirm" style="
          width: 100%; padding: 10px 12px; border: 1px solid var(--border);
          border-radius: 8px; background: var(--surface-2); color: var(--text-1);
          font-family: 'IBM Plex Sans', sans-serif; margin-bottom: 16px;
        " />
      </div>
      <div style="display: flex; gap: 8px; justify-content: flex-end;">
        <button onclick="this.closest('[style*=z-index]').remove()" style="
          padding: 10px 16px; border: 1px solid var(--border); background: var(--surface);
          color: var(--text-1); border-radius: 8px; cursor: pointer;
          font-size: 13px; font-weight: 500;
        ">Cancel</button>
        <button onclick="confirmDeleteAll('${count}')" style="
          padding: 10px 16px; background: var(--red); color: white;
          border: none; border-radius: 8px; cursor: pointer;
          font-size: 13px; font-weight: 600;
        ">Delete All</button>
      </div>
    </div>
  `;

  document.body.appendChild(modal);
  document.getElementById('deleteConfirmInput').focus();
  document.getElementById('deleteConfirmInput').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') confirmDeleteAll(count);
  });
}

function confirmDeleteAll(count) {
  const input = document.getElementById('deleteConfirmInput');
  if (input.value !== 'DELETE ALL') {
    showToast('Type "DELETE ALL" exactly to confirm', 'error');
    input.style.borderColor = 'var(--red)';
    return;
  }

  allEmployees = [];
  saveEmployees();
  document.querySelector('[style*=z-index]').remove();
  showToast(`All ${count} employee${count !== 1 ? 's' : ''} deleted`, 'error');
}

// ── Export Employees to CSV ──────────────────────────────
function exportEmployees() {
  if (allEmployees.length === 0) {
    showToast('No employees to export', 'error');
    return;
  }

  const headers = ['Sr.No', 'Employee Number', 'Full Name', 'Work Email', 'Location', 'Job Title', 'Employee Grade', 'Man-Hour Expense'];
  const rows = allEmployees.map((emp, idx) => [
    idx + 1,
    emp.empNumber,
    emp.fullName,
    emp.workEmail,
    emp.location,
    emp.jobTitle,
    emp.grade,
    emp.mhExpense || 0
  ]);

  const csv = [
    headers.join(','),
    ...rows.map(r => r.map(cell => {
      if (typeof cell === 'string' && cell.includes(',')) return `"${cell}"`;
      return cell;
    }).join(','))
  ].join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);

  link.setAttribute('href', url);
  link.setAttribute('download', `employees_${new Date().toISOString().split('T')[0]}.csv`);
  link.style.visibility = 'hidden';

  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  showToast(`✓ Exported ${allEmployees.length} employees`);
}

// ── Pagination Controls ──────────────────────────────────
function renderPaginationControls(total, pages) {
  const paginationInfo = document.getElementById('paginationInfo');
  const pageNumbers = document.getElementById('pageNumbers');
  const prevBtn = document.getElementById('prevPageBtn');
  const nextBtn = document.getElementById('nextPageBtn');

  // Update info text
  const start = Math.min((currentPage - 1) * pageSize + 1, total);
  const end = Math.min(currentPage * pageSize, total);
  paginationInfo.textContent = `Showing ${start}-${end} of ${total}`;

  // Disable/enable previous button
  prevBtn.disabled = currentPage === 1;
  prevBtn.style.opacity = currentPage === 1 ? '0.5' : '1';
  prevBtn.style.cursor = currentPage === 1 ? 'not-allowed' : 'pointer';

  // Disable/enable next button
  nextBtn.disabled = currentPage === pages;
  nextBtn.style.opacity = currentPage === pages ? '0.5' : '1';
  nextBtn.style.cursor = currentPage === pages ? 'not-allowed' : 'pointer';

  // Render page number buttons (max 5 visible)
  pageNumbers.innerHTML = '';
  const maxButtons = 5;
  let startPage = Math.max(1, currentPage - Math.floor(maxButtons / 2));
  let endPage = Math.min(pages, startPage + maxButtons - 1);
  if (endPage - startPage < maxButtons - 1) {
    startPage = Math.max(1, endPage - maxButtons + 1);
  }

  if (startPage > 1) {
    const btn = document.createElement('button');
    btn.textContent = '1';
    btn.style.cssText = `
      padding: 4px 8px; border: 1px solid var(--border);
      background: var(--surface); color: var(--text-1);
      border-radius: 4px; cursor: pointer; font-size: 11px;
      font-weight: 500;
    `;
    btn.onclick = () => { currentPage = 1; renderTable(); };
    pageNumbers.appendChild(btn);

    if (startPage > 2) {
      const dots = document.createElement('span');
      dots.textContent = '...';
      dots.style.padding = '0 4px';
      pageNumbers.appendChild(dots);
    }
  }

  for (let i = startPage; i <= endPage; i++) {
    const btn = document.createElement('button');
    btn.textContent = i;
    const isActive = i === currentPage;
    btn.style.cssText = `
      padding: 4px 8px; border: 1px solid ${isActive ? 'var(--brand)' : 'var(--border)'};
      background: ${isActive ? 'var(--brand)' : 'var(--surface)'};
      color: ${isActive ? 'white' : 'var(--text-1)'};
      border-radius: 4px; cursor: pointer; font-size: 11px;
      font-weight: 500;
    `;
    btn.onclick = () => { currentPage = i; renderTable(); };
    pageNumbers.appendChild(btn);
  }

  if (endPage < pages) {
    if (endPage < pages - 1) {
      const dots = document.createElement('span');
      dots.textContent = '...';
      dots.style.padding = '0 4px';
      pageNumbers.appendChild(dots);
    }

    const btn = document.createElement('button');
    btn.textContent = pages;
    btn.style.cssText = `
      padding: 4px 8px; border: 1px solid var(--border);
      background: var(--surface); color: var(--text-1);
      border-radius: 4px; cursor: pointer; font-size: 11px;
      font-weight: 500;
    `;
    btn.onclick = () => { currentPage = pages; renderTable(); };
    pageNumbers.appendChild(btn);
  }
}

function previousPage() {
  const pages = Math.ceil(filteredEmployees.length / pageSize);
  if (currentPage > 1) {
    currentPage--;
    renderTable();
    document.querySelector('.table-card').scrollIntoView({ behavior: 'smooth' });
  }
}

function nextPage() {
  const pages = Math.ceil(filteredEmployees.length / pageSize);
  if (currentPage < pages) {
    currentPage++;
    renderTable();
    document.querySelector('.table-card').scrollIntoView({ behavior: 'smooth' });
  }
}

// ── Helper: Get next employee ID ─────────────────────────
DB.nextEmpId = function() {
  const maxId = allEmployees
    .filter(e => e.id && e.id.startsWith('EMP-'))
    .map(e => parseInt(e.id.replace('EMP-', '')))
    .filter(n => !isNaN(n))
    .sort((a, b) => b - a)[0] || 0;
  return `EMP-${maxId + 1}`;
};
