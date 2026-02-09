let editModeId = null;
let isUrgentFilterActive = false;
let openGroupKey = null;

// --- BAŞLANGIÇ AYARLARI ---
document.addEventListener('DOMContentLoaded', async () => {
    // Tema Yükle (Tema ayarı basit olduğu için localStorage'da kalabilir veya onu da taşıyabiliriz ama şimdilik kalsın)
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark') {
        document.body.classList.add('dark-mode');
        document.getElementById('themeIcon').textContent = 'dark_mode';
    }

    // VERİLERİ BİLGİSAYARDAN ÇEK (Await ile bekle)
    await loadRecords();

    // Arama Kutusu Eventi
    document.getElementById('searchInput').addEventListener('search', filterTable);
});

// Tema Değiştirme
function toggleTheme() {
    const body = document.body;
    const icon = document.getElementById('themeIcon');
    body.classList.toggle('dark-mode');

    if (body.classList.contains('dark-mode')) {
        localStorage.setItem('theme', 'dark');
        icon.textContent = 'dark_mode';
    } else {
        localStorage.setItem('theme', 'light');
        icon.textContent = 'light_mode';
    }
}

document.getElementById('deadline').addEventListener('keypress', function (e) {
    if (e.key === 'Enter') handleRecord();
});

// --- VERİ GİRİŞ İŞLEMLERİ ---
async function checkTcAndAutoFill() {
    const inputTc = document.getElementById('tcNo').value;
    if (inputTc.length > 2) {
        // Verileri anlık çek
        const records = await window.electron.loadData() || [];
        const found = records.find(r => r.tcNo === inputTc);
        if (found) document.getElementById('patientName').value = found.patientName;
    }
}

async function updatePatientDatalist(records) {
    // Kayıtlar parametre olarak gelmezse çek
    if (!records) records = await window.electron.loadData() || [];

    const uniqueNames = [...new Set(records.map(r => r.patientName))];
    const datalist = document.getElementById('patientList');
    datalist.innerHTML = '';
    uniqueNames.forEach(name => {
        const option = document.createElement('option');
        option.value = name;
        datalist.appendChild(option);
    });
}

async function handleRecord() {
    const patientName = document.getElementById('patientName').value.trim();
    const tcNo = document.getElementById('tcNo').value.trim();
    const drugName = document.getElementById('drugName').value.trim();
    const barcode = document.getElementById('barcode').value.trim();
    const deadline = document.getElementById('deadline').value;

    if (!patientName || !drugName || !deadline) {
        alert("Lütfen en az İsim, İlaç ve Tarih bilgilerini doldurun.");
        return;
    }

    // MEVCUT VERİYİ ÇEK
    let records = await window.electron.loadData() || [];

    if (editModeId) {
        const index = records.findIndex(r => r.id === editModeId);
        if (index !== -1) {
            records[index] = { id: editModeId, patientName, tcNo, drugName, barcode, deadline };
        }
        editModeId = null;
        resetFormFull();
    } else {
        const record = { id: Date.now(), patientName, tcNo, drugName, barcode, deadline };
        records.push(record);

        document.getElementById('drugName').value = '';
        document.getElementById('barcode').value = '';
        document.getElementById('deadline').value = '';
        document.getElementById('drugName').focus();

        openGroupKey = tcNo || patientName;
    }

    // VERİYİ DOSYAYA KAYDET
    window.electron.saveData(records);

    // Arayüzü Güncelle
    loadRecords(records); // Okumayı tekrar yapmasın diye listeyi gönderiyoruz
    updateAddButtonState();
}

// --- LİSTELEME VE RENDER ---
async function loadRecords(passedRecords = null) {
    // Eğer dışarıdan veri gelmediyse dosyadan oku
    const records = passedRecords || await window.electron.loadData() || [];

    // Datalist'i de güncelle
    updatePatientDatalist(records);

    const container = document.getElementById('listContainer');
    container.innerHTML = '';

    let urgentTotalCount = 0;
    const groupedData = {};

    records.forEach(rec => {
        const key = rec.tcNo || rec.patientName;
        if (!groupedData[key]) {
            groupedData[key] = { patientName: rec.patientName, tcNo: rec.tcNo, drugs: [] };
        }
        groupedData[key].drugs.push(rec);
    });

    Object.keys(groupedData).forEach((key, index) => {
        const group = groupedData[key];
        group.drugs.sort((a, b) => new Date(a.deadline) - new Date(b.deadline));

        let groupUrgentCount = 0;
        const today = new Date(); today.setHours(0, 0, 0, 0);

        group.drugs.forEach(d => {
            const diff = Math.ceil((new Date(d.deadline) - today) / (1000 * 60 * 60 * 24));
            if (diff <= 3) groupUrgentCount++;
        });
        urgentTotalCount += groupUrgentCount;

        const isUrgent = groupUrgentCount > 0;
        const rowClass = isUrgent ? 'has-urgent' : 'safe';
        const nearestDate = group.drugs[0].deadline.split('-').reverse().join('.');

        const isOpen = (key === openGroupKey) || (isUrgentFilterActive && isUrgent);
        const activeClass = isOpen ? 'active' : '';
        const childDisplay = isOpen ? 'open' : '';

        const parentRow = `
            <div class="parent-row ${rowClass} ${activeClass}" onclick="toggleChildRow('${key}', 'child-${index}', this)" data-urgent="${isUrgent}">
                <span class="material-symbols-rounded toggle-icon">chevron_right</span>
                <strong>${group.patientName}</strong>
                <span style="color:var(--text-muted); font-size:0.9em;">${group.tcNo}</span>
                <span style="font-size:0.85em; color:${isUrgent ? 'var(--accent)' : 'var(--primary)'}; font-weight:700;">
                    ${groupUrgentCount > 0 ? groupUrgentCount + ' Acil' : 'Temiz'}
                </span>
                <span style="color:var(--text-muted); font-size:0.9em;">${nearestDate}</span>
                <div style="text-align: right;">
                    <button class="icon-btn-add" onclick="quickAdd(event, '${group.patientName}', '${group.tcNo}')" title="Hızlı Ekle">
                        <span class="material-symbols-rounded">add</span>
                    </button>
                </div>
            </div>
        `;

        let drugItems = '';
        group.drugs.forEach(drug => {
            const diff = Math.ceil((new Date(drug.deadline) - today) / (1000 * 60 * 60 * 24));
            let badgeClass = diff <= 3 ? 'urgent' : 'safe';
            let statusText = diff <= 3 ? `${diff} gün kaldı` : `${diff} gün var`;
            let statusIcon = diff <= 3 ? 'warning' : 'check_circle';

            drugItems += `
                <div class="drug-item">
                    <div class="drug-main">${drug.drugName}</div>
                    <div class="drug-meta">
                        <span><span class="material-symbols-rounded meta-icon">barcode</span> ${drug.barcode || '-'}</span>
                        <span><span class="material-symbols-rounded meta-icon">calendar_month</span> ${drug.deadline.split('-').reverse().join('.')}</span>
                    </div>
                    <div class="drug-actions">
                        <div class="status-badge ${badgeClass}">
                            <span class="material-symbols-rounded" style="font-size:16px">${statusIcon}</span>
                            ${statusText}
                        </div>
                        <div class="action-icons">
                            <button class="icon-btn edit" onclick="editRecord(${drug.id})" title="Düzenle">
                                <span class="material-symbols-rounded">edit</span>
                            </button>
                            <button class="icon-btn delete" onclick="deleteRecord(${drug.id})" title="Sil">
                                <span class="material-symbols-rounded">delete</span>
                            </button>
                        </div>
                    </div>
                </div>
            `;
        });

        const childRow = `<div id="child-${index}" class="child-row ${childDisplay}">${drugItems}</div>`;
        container.innerHTML += parentRow + childRow;
    });

    updateNotificationArea(urgentTotalCount);
    if (isUrgentFilterActive) applyFilterLogic(true);
}

// ... (Geri kalan toggleChildRow, quickAdd vb. fonksiyonlar aynen kalabilir, 
// sadece deleteRecord ve editRecord'u aşağıda revize ettim) ...

function toggleChildRow(key, rowId, parentElement) {
    const child = document.getElementById(rowId);
    if (child.classList.contains('open')) {
        child.classList.remove('open');
        parentElement.classList.remove('active');
        openGroupKey = null;
    } else {
        child.classList.add('open');
        parentElement.classList.add('active');
        openGroupKey = key;
    }
}

function quickAdd(event, name, tc) {
    event.stopPropagation();
    document.getElementById('patientName').value = name;
    document.getElementById('tcNo').value = tc;
    document.getElementById('drugName').focus();
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function updateNotificationArea(count) {
    const area = document.getElementById('notification-area');
    const msg = document.getElementById('alert-msg');

    if (count > 0) {
        area.style.display = 'flex';
        msg.innerHTML = `<strong>${count}</strong> İlaç için süre kritik!`;
    } else {
        area.style.display = 'none';
        isUrgentFilterActive = false;
    }
}

function toggleUrgentFilter() {
    isUrgentFilterActive = !isUrgentFilterActive;
    applyFilterLogic(isUrgentFilterActive);
}

function applyFilterLogic(isActive) {
    const rows = document.querySelectorAll('.parent-row');
    const area = document.getElementById('notification-area');

    if (isActive) {
        area.classList.add('active-filter');
        rows.forEach(row => {
            if (row.getAttribute('data-urgent') === "true") {
                row.style.display = "grid";
            } else {
                row.style.display = "none";
            }
        });
    } else {
        area.classList.remove('active-filter');
        filterTable();
    }
}

function filterTable() {
    const input = document.getElementById("searchInput");
    const filter = input.value.toLocaleLowerCase('tr-TR');
    const rows = document.querySelectorAll(".parent-row");

    rows.forEach(row => {
        const text = row.textContent.toLocaleLowerCase('tr-TR');
        row.style.display = text.includes(filter) ? "grid" : "none";
    });
}

async function editRecord(id) {
    const records = await window.electron.loadData() || [];
    const record = records.find(r => r.id === id);
    if (record) {
        document.getElementById('patientName').value = record.patientName;
        document.getElementById('tcNo').value = record.tcNo;
        document.getElementById('drugName').value = record.drugName;
        document.getElementById('barcode').value = record.barcode;
        document.getElementById('deadline').value = record.deadline;

        editModeId = id;
        updateAddButtonState();
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }
}

async function deleteRecord(id) {
    if (confirm('Silmek istediğinize emin misiniz?')) {
        let records = await window.electron.loadData() || [];
        records = records.filter(r => r.id !== id);

        // KAYDET
        window.electron.saveData(records);

        // YENİLE
        loadRecords(records);
        if (editModeId === id) { editModeId = null; resetFormFull(); }
    }
}

function resetFormFull() {
    document.getElementById('patientName').value = '';
    document.getElementById('tcNo').value = '';
    document.getElementById('drugName').value = '';
    document.getElementById('barcode').value = '';
    document.getElementById('deadline').value = '';
    editModeId = null;
    updateAddButtonState();
}

function updateAddButtonState() {
    const btn = document.getElementById('addBtn');
    if (editModeId) {
        btn.innerHTML = '<span class="material-symbols-rounded">save</span> Kaydı Güncelle';
        btn.classList.add('update-mode');
    } else {
        btn.innerHTML = '<span class="material-symbols-rounded">add_circle</span> Listeye Ekle';
        btn.classList.remove('update-mode');
    }
}