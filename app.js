const STORAGE = 'pkdYanPOA_v2';
const SWOT_STORAGE = 'pkdYanSWOT_v2';
const RECORD_FIELDS = ['id','program','pic','issue','evidence','strategy','activity','indicator','unit','direction','source','baselineYear','baseline','year','target','actual','outcomeYear','outcome','outcomeTarget','start','end','status','notes','swotNote','teras'];
const SWOT_FIELDS = ['id','program','issue','s','w','o','t','so','wo','st','wt'];
const TERAS = ['HEBAT Governance','HEBAT Sihat','HEBAT Lindung','HEBAT Bersama','HEBAT Digital & Inovasi'];
const STATUS = ['Belum mula','Dalam pelaksanaan','Mengikut sasaran','Tidak mengikut sasaran','Selesai'];
const $ = id => document.getElementById(id);

let records = [];
let swots = [];
let seed = { records: [], swots: [] };
let db = null;
let auth = null;
let cloudActive = false;
let cloudStarted = false;
let stopRecords = null;
let stopSwots = null;

function read(key, fallback) {
  try { const value = JSON.parse(localStorage.getItem(key)); return value ?? fallback; }
  catch { return fallback; }
}

function localMode() { return !hasFirebaseConfig(); }

function saveLocal() {
  if (!localMode()) return;
  localStorage.setItem(STORAGE, JSON.stringify(records));
  localStorage.setItem(SWOT_STORAGE, JSON.stringify(swots));
}

function safe(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' })[character]);
}

function makeId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,8)}`;
}

function stableId(prefix, value) {
  let hash = 5381;
  for (const character of String(value)) hash = ((hash * 33) ^ character.charCodeAt(0)) >>> 0;
  return `${prefix}-${hash.toString(36)}`;
}

function cleanRecord(input = {}) {
  const record = {};
  RECORD_FIELDS.forEach(field => { record[field] = String(input[field] ?? ''); });
  record.id = record.id || makeId('POA');
  record.direction = record.direction || 'Meningkat';
  record.status = record.status || 'Belum mula';
  return record;
}

function cleanSwot(input = {}, index = 0) {
  const swot = {};
  SWOT_FIELDS.forEach(field => { swot[field] = String(input[field] ?? ''); });
  swot.id = swot.id || stableId('SWOT', JSON.stringify([swot.program,swot.issue,swot.s,swot.w,swot.o,swot.t,index]));
  return swot;
}

function updateConnection(title, detail, kind = '') {
  const banner = $('connectionBanner');
  banner.className = `connection ${kind}`.trim();
  $('connectionTitle').textContent = title;
  $('connectionDetail').textContent = detail;
}

function setStorageGuide() {
  if (cloudActive) {
    $('storageHeading').textContent = 'Pangkalan data bersama:';
    $('storageMessage').textContent = 'Rekod disimpan dalam Firebase Firestore dan akan dipaparkan kepada pengguna yang diluluskan.';
  } else if (localMode()) {
    $('storageHeading').textContent = 'Simpanan peranti:';
    $('storageMessage').textContent = 'Rekod disimpan pada pelayar ini. Lengkapkan firebase-config.js untuk simpanan bersama.';
  } else {
    $('storageHeading').textContent = 'Log masuk diperlukan:';
    $('storageMessage').textContent = 'Data organisasi hanya dibaca atau diubah selepas log masuk Google berjaya.';
  }
}

function go(tab) {
  document.querySelectorAll('.section').forEach(section => section.classList.toggle('hide', section.id !== tab));
  document.querySelectorAll('.tabs button').forEach(button => button.classList.toggle('active', button.dataset.tab === tab));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function hasFirebaseConfig() {
  const config = window.FIREBASE_CONFIG;
  return Boolean(config && typeof config === 'object' && config.apiKey && config.projectId && !String(config.apiKey).includes('PASTE'));
}

function requiresLogin() { return window.FIREBASE_REQUIRE_LOGIN !== false; }

async function loadSeed() {
  try {
    const response = await fetch('./seed-data.json', { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (!Array.isArray(data.records) || !Array.isArray(data.swots)) throw new Error('Struktur sandaran tidak sah');
    seed = { records: data.records.map(cleanRecord), swots: data.swots.map(cleanSwot) };
  } catch (error) {
    console.warn('Seed data tidak dapat dimuatkan:', error);
  }
}

function filtered() {
  const query = $('q').value.trim().toLowerCase();
  const program = $('programFilter').value;
  const status = $('statusFilter').value;
  const year = $('yearFilter').value;
  const teras = $('terasFilter').value;
  return records.filter(record =>
    (!program || record.program === program) &&
    (!status || record.status === status) &&
    (!year || record.year === year) &&
    (!teras || record.teras.split(' | ').includes(teras)) &&
    (!query || RECORD_FIELDS.some(field => record[field].toLowerCase().includes(query)))
  );
}

function options(id, items, label) {
  const element = $(id);
  const previous = element.value;
  element.innerHTML = `<option value="">${safe(label)}</option>${items.map(item => `<option value="${safe(item)}">${safe(item)}</option>`).join('')}`;
  element.value = items.includes(previous) ? previous : '';
}

function bars(target, entries) {
  const maximum = Math.max(...entries.map(entry => entry[1]), 1);
  $(target).innerHTML = entries.length
    ? entries.map(([label, amount]) => `<div class="barrow"><span class="small">${safe(label)}</span><div class="track"><div class="fill" style="width:${Math.round(amount / maximum * 100)}%"></div></div><strong>${amount}</strong></div>`).join('')
    : '<p class="muted">Tiada rekod untuk dipaparkan.</p>';
}

function render() {
  options('programFilter', [...new Set(records.map(record => record.program).filter(Boolean))].sort(), 'Semua program / unit');
  options('statusFilter', STATUS, 'Semua status');
  options('yearFilter', [...new Set(records.map(record => record.year).filter(Boolean))].sort(), 'Semua tahun');
  options('terasFilter', TERAS, 'Semua Teras HEBAT');
  const shown = filtered();
  $('terasTiles').innerHTML = TERAS.map((teras, index) => `<div class="terastile"><span class="terasnum">0${index + 1}</span><strong>${safe(teras)}</strong><b>${shown.filter(record => record.teras.split(' | ').includes(teras)).length}</b><small>aktiviti bertag</small></div>`).join('');
  const byStatus = Object.fromEntries(STATUS.map(status => [status, shown.filter(record => record.status === status).length]));
  $('kpis').innerHTML = [
    ['Jumlah aktiviti', shown.length],
    ['Belum mula', byStatus['Belum mula']],
    ['Dalam pelaksanaan', byStatus['Dalam pelaksanaan']],
    ['Mengikut sasaran', byStatus['Mengikut sasaran']],
    ['Tidak ikut sasaran', byStatus['Tidak mengikut sasaran']]
  ].map(([label, amount]) => `<div class="kpi"><b>${amount}</b><span>${safe(label)}</span></div>`).join('');
  bars('statusBars', STATUS.map(status => [status, byStatus[status]]));
  const byProgram = {};
  shown.forEach(record => { const key = record.program || 'Tidak dinyatakan'; byProgram[key] = (byProgram[key] || 0) + 1; });
  bars('programBars', Object.entries(byProgram).sort((a, b) => b[1] - a[1]));
  $('tbody').innerHTML = shown.length ? shown.map(record => `
    <tr>
      <td>${safe(record.id)}</td>
      <td><b>${safe(record.program)}</b><div class="muted small">${safe(record.pic)}</div></td>
      <td><b>${safe(record.issue)}</b><div class="muted small">${safe(record.strategy)}</div><div class="taglist">${record.teras.split(' | ').filter(Boolean).map(tag => `<span class="pill">${safe(tag)}</span>`).join('')}</div></td>
      <td>${safe(record.activity)}</td>
      <td>${safe(record.indicator)}<div class="muted small">${safe(record.direction)}</div></td>
      <td><b>${safe(record.target)}</b> (${safe(record.year)})<div class="small">Sebenar: ${safe(record.actual || 'Belum dilapor')}</div></td>
      <td>${safe(record.outcome)}<div><b>${safe(record.outcomeTarget)}</b> (${safe(record.outcomeYear)})</div></td>
      <td><span class="pill">${safe(record.status)}</span></td>
      <td><div class="actions"><button class="btn" type="button" data-edit-record="${safe(record.id)}">Edit</button><button class="btn danger" type="button" data-delete-record="${safe(record.id)}">Padam</button></div></td>
    </tr>`).join('') : '<tr><td colspan="9" class="muted">Tiada rekod. Log masuk atau buka tab Borang POA untuk mula mengisi.</td></tr>';
  document.querySelectorAll('[data-edit-record]').forEach(button => button.addEventListener('click', () => editRecord(button.dataset.editRecord)));
  document.querySelectorAll('[data-delete-record]').forEach(button => button.addEventListener('click', () => deleteRecord(button.dataset.deleteRecord)));
  renderSwots();
}

function renderSwots() {
  $('swotEntries').innerHTML = swots.length ? swots.map(swot => `<article><strong>${safe(swot.program)} — ${safe(swot.issue)}</strong><div class="small"><b>S:</b> ${safe(swot.s)}</div><div class="small"><b>W:</b> ${safe(swot.w)}</div><div class="small"><b>O:</b> ${safe(swot.o)}</div><div class="small"><b>T:</b> ${safe(swot.t)}</div><div class="toolbar"><button class="btn" type="button" data-edit-swot="${safe(swot.id)}">Edit</button><button class="btn danger" type="button" data-delete-swot="${safe(swot.id)}">Padam</button></div></article>`).join('') : '<p class="muted">Belum ada SWOT.</p>';
  document.querySelectorAll('[data-edit-swot]').forEach(button => button.addEventListener('click', () => editSwot(button.dataset.editSwot)));
  document.querySelectorAll('[data-delete-swot]').forEach(button => button.addEventListener('click', () => deleteSwot(button.dataset.deleteSwot)));
}

function canWrite() {
  if (localMode() || cloudActive) return true;
  alert('Sila log masuk terlebih dahulu supaya rekod disimpan ke pangkalan data bersama.');
  return false;
}

async function saveRecord(record) {
  if (cloudActive) {
    await db.collection('poaRecords').doc(record.id).set({ ...record, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
  } else {
    const index = records.findIndex(item => item.id === record.id);
    if (index === -1) records.push(record); else records[index] = record;
    saveLocal();
    render();
  }
}

async function deleteRecord(id) {
  if (!confirm('Padam rekod ini?')) return;
  try {
    if (cloudActive) await db.collection('poaRecords').doc(id).delete();
    else { records = records.filter(record => record.id !== id); saveLocal(); render(); }
  } catch (error) { alert(`Rekod tidak dapat dipadam: ${error.message}`); }
}

function editRecord(id) {
  const record = records.find(item => item.id === id);
  if (!record) return;
  const form = $('poaForm');
  RECORD_FIELDS.filter(field => field !== 'teras').forEach(field => { if (form.elements[field]) form.elements[field].value = record[field] || ''; });
  form.querySelectorAll('input[name="teras"]').forEach(input => { input.checked = record.teras.split(' | ').includes(input.value); });
  $('formHeading').textContent = 'Kemaskini Pelan Tindakan';
  go('formPanel');
}

function swotValues() {
  return cleanSwot(Object.fromEntries(SWOT_FIELDS.map(field => [field, field === 'id' ? $('swotId').value : $(field === 'program' ? 'swotProgram' : field === 'issue' ? 'swotIssue' : field).value.trim()])));
}

function clearSwotForm() {
  $('swotId').value = '';
  SWOT_FIELDS.filter(field => field !== 'id').forEach(field => { $(field === 'program' ? 'swotProgram' : field === 'issue' ? 'swotIssue' : field).value = ''; });
}

async function saveSwot() {
  if (!canWrite()) return;
  const swot = swotValues();
  if (!swot.program) { alert('Sila isi program/unit.'); return; }
  try {
    if (cloudActive) await db.collection('poaSwots').doc(swot.id).set({ ...swot, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
    else { const index = swots.findIndex(item => item.id === swot.id); if (index === -1) swots.push(swot); else swots[index] = swot; saveLocal(); render(); }
    clearSwotForm();
  } catch (error) { alert(`SWOT tidak dapat disimpan: ${error.message}`); }
}

function editSwot(id) {
  const swot = swots.find(item => item.id === id);
  if (!swot) return;
  $('swotId').value = swot.id;
  SWOT_FIELDS.filter(field => field !== 'id').forEach(field => { $(field === 'program' ? 'swotProgram' : field === 'issue' ? 'swotIssue' : field).value = swot[field] || ''; });
  go('swotPanel');
}

async function deleteSwot(id) {
  if (!confirm('Padam SWOT ini?')) return;
  try {
    if (cloudActive) await db.collection('poaSwots').doc(id).delete();
    else { swots = swots.filter(swot => swot.id !== id); saveLocal(); render(); }
  } catch (error) { alert(`SWOT tidak dapat dipadam: ${error.message}`); }
}

function download(filename, data, mime) {
  const blob = new Blob([data], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvValue(value) {
  let text = String(value ?? '');
  if (/^[=+@\-]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"','""')}"`;
}

function csv(items) {
  return `\ufeff${[RECORD_FIELDS.join(','), ...items.map(record => RECORD_FIELDS.map(field => csvValue(record[field])).join(','))].join('\r\n')}`;
}

async function importData(file) {
  const imported = JSON.parse(await file.text());
  if (!Array.isArray(imported.records) || !Array.isArray(imported.swots)) throw new Error('Format data tidak sah');
  const importedRecords = imported.records.map(cleanRecord);
  const importedSwots = imported.swots.map(cleanSwot);
  if (!confirm(`Gabungkan ${importedRecords.length} rekod POA dan ${importedSwots.length} SWOT ke data sedia ada? Rekod dengan ID sama akan dikemas kini.`)) return;
  if (cloudActive) {
    await writeInBatches('poaRecords', importedRecords);
    await writeInBatches('poaSwots', importedSwots);
  } else {
    const recordMap = new Map(records.map(record => [record.id, record]));
    importedRecords.forEach(record => recordMap.set(record.id, record));
    records = [...recordMap.values()];
    const swotMap = new Map(swots.map(swot => [swot.id, swot]));
    importedSwots.forEach(swot => swotMap.set(swot.id, swot));
    swots = [...swotMap.values()];
    saveLocal();
    render();
  }
}

async function writeInBatches(collection, items) {
  for (let start = 0; start < items.length; start += 400) {
    const batch = db.batch();
    items.slice(start, start + 400).forEach(item => batch.set(db.collection(collection).doc(item.id), item, { merge: true }));
    await batch.commit();
  }
}

async function clearAllData() {
  if (!confirm(cloudActive ? 'Padam SEMUA rekod POA dan SWOT dalam pangkalan data bersama? Tindakan ini menjejaskan semua pengguna.' : 'Padam SEMUA POA dan SWOT pada pelayar ini? Eksport backup dahulu jika diperlukan.')) return;
  try {
    if (cloudActive) {
      await deleteInBatches('poaRecords', records);
      await deleteInBatches('poaSwots', swots);
      await db.collection('poaSystem').doc('seed').set({ clearedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
    } else { records = []; swots = []; saveLocal(); render(); }
  } catch (error) { alert(`Data tidak dapat dipadam: ${error.message}`); }
}

async function deleteInBatches(collection, items) {
  for (let start = 0; start < items.length; start += 400) {
    const batch = db.batch();
    items.slice(start, start + 400).forEach(item => batch.delete(db.collection(collection).doc(item.id)));
    await batch.commit();
  }
}

async function seedCloudOnce() {
  const marker = db.collection('poaSystem').doc('seed');
  await db.runTransaction(async transaction => {
    const exists = await transaction.get(marker);
    if (exists.exists) return;
    transaction.set(marker, { seededAt: firebase.firestore.FieldValue.serverTimestamp(), source: 'seed-data.json' });
    seed.records.forEach(record => transaction.set(db.collection('poaRecords').doc(record.id), record));
    seed.swots.forEach(swot => transaction.set(db.collection('poaSwots').doc(swot.id), swot));
  });
}

function subscribeToCloud() {
  stopRecords = db.collection('poaRecords').onSnapshot(snapshot => {
    records = snapshot.docs.map(document => cleanRecord({ ...document.data(), id: document.id }));
    render();
  }, error => cloudError(error));
  stopSwots = db.collection('poaSwots').onSnapshot(snapshot => {
    swots = snapshot.docs.map((document, index) => cleanSwot({ ...document.data(), id: document.id }, index));
    render();
  }, error => cloudError(error));
}

function cloudError(error) {
  console.error(error);
  updateConnection('Sambungan awan gagal', `Firebase menolak permintaan: ${error.message}`, 'warn');
}

async function beginCloud() {
  if (cloudStarted) return;
  cloudStarted = true;
  updateConnection('Menyambung ke data bersama...', 'Menyemak akses dan data permulaan.');
  try {
    await seedCloudOnce();
    cloudActive = true;
    updateConnection('Data bersama aktif', 'Rekod baharu akan dipaparkan secara masa nyata kepada pengguna yang diluluskan.', 'cloud');
    $('signOut').classList.toggle('hide', !requiresLogin());
    setStorageGuide();
    subscribeToCloud();
  } catch (error) {
    cloudStarted = false;
    cloudActive = false;
    updateConnection('Tidak dapat mengakses data bersama', `Semak Firebase Rules atau konfigurasi: ${error.message}`, 'warn');
    setStorageGuide();
  }
}

function stopCloudListeners() {
  if (stopRecords) stopRecords();
  if (stopSwots) stopSwots();
  stopRecords = null;
  stopSwots = null;
  cloudActive = false;
  cloudStarted = false;
}

function startFirebase() {
  if (!hasFirebaseConfig()) {
    updateConnection('Mod simpanan peranti', 'Data awal tersedia pada pelayar ini sahaja. Lengkapkan firebase-config.js untuk data bersama.', 'warn');
    setStorageGuide();
    return;
  }
  try {
    firebase.initializeApp(window.FIREBASE_CONFIG);
    db = firebase.firestore();
    auth = firebase.auth();
    if (!requiresLogin()) { beginCloud(); return; }
    $('signIn').classList.remove('hide');
    auth.onAuthStateChanged(user => {
      if (user) {
        $('signIn').classList.add('hide');
        $('signOut').classList.remove('hide');
        beginCloud();
      } else {
        stopCloudListeners();
        records = [];
        swots = [];
        render();
        $('signIn').classList.remove('hide');
        $('signOut').classList.add('hide');
        updateConnection('Log masuk diperlukan', 'Log masuk dengan akaun Google yang dibenarkan untuk melihat atau mengisi data bersama.', 'warn');
        setStorageGuide();
      }
    });
  } catch (error) {
    updateConnection('Konfigurasi Firebase tidak sah', error.message, 'warn');
    setStorageGuide();
  }
}

async function signIn() {
  try {
    const provider = new firebase.auth.GoogleAuthProvider();
    await auth.signInWithPopup(provider);
  } catch (error) { updateConnection('Log masuk tidak berjaya', error.message, 'warn'); }
}

async function signOut() {
  try { await auth.signOut(); } catch (error) { alert(`Log keluar tidak berjaya: ${error.message}`); }
}

function wireEvents() {
  document.querySelectorAll('.tabs button').forEach(button => button.addEventListener('click', () => go(button.dataset.tab)));
  ['q','programFilter','statusFilter','yearFilter','terasFilter'].forEach(id => $(id).addEventListener(id === 'q' ? 'input' : 'change', render));
  $('poaForm').addEventListener('submit', async event => {
    event.preventDefault();
    if (!canWrite()) return;
    const form = event.currentTarget;
    const record = cleanRecord(Object.fromEntries(new FormData(form).entries()));
    record.teras = [...form.querySelectorAll('input[name="teras"]:checked')].map(input => input.value).join(' | ');
    if (!record.teras) { alert('Sila pilih sekurang-kurangnya satu Teras HEBAT.'); return; }
    try {
      await saveRecord(record);
      form.reset();
      form.elements.id.value = '';
      $('formHeading').textContent = 'Tambah Pelan Tindakan';
      go('dashboardPanel');
    } catch (error) { alert(`Rekod tidak dapat disimpan: ${error.message}`); }
  });
  $('resetForm').addEventListener('click', () => { $('poaForm').reset(); $('poaForm').elements.id.value = ''; $('formHeading').textContent = 'Tambah Pelan Tindakan'; });
  $('saveSwot').addEventListener('click', saveSwot);
  $('clearSwot').addEventListener('click', clearSwotForm);
  $('exportCsv').addEventListener('click', () => download('Data_POA_PKD_Yan.csv', csv(records), 'text/csv;charset=utf-8'));
  $('downloadTemplate').addEventListener('click', () => download('Template_Kosong_POA_PKD_Yan.csv', csv([]), 'text/csv;charset=utf-8'));
  $('exportJson').addEventListener('click', () => download('Backup_POA_PKD_Yan.json', JSON.stringify({ version: 2, exportedAt: new Date().toISOString(), records, swots }, null, 2), 'application/json'));
  $('importJson').addEventListener('change', async event => {
    const file = event.target.files?.[0];
    if (!file || !canWrite()) return;
    try { await importData(file); alert('Import berjaya.'); }
    catch (error) { alert(`Import gagal: ${error.message}`); }
    finally { event.target.value = ''; }
  });
  $('clearData').addEventListener('click', clearAllData);
  $('printDash').addEventListener('click', () => { go('dashboardPanel'); window.print(); });
  $('signIn').addEventListener('click', signIn);
  $('signOut').addEventListener('click', signOut);
}

async function init() {
  wireEvents();
  await loadSeed();
  if (localMode()) {
    const savedRecords = read(STORAGE, null);
    const savedSwots = read(SWOT_STORAGE, null);
    records = Array.isArray(savedRecords) ? savedRecords.map(cleanRecord) : seed.records;
    swots = Array.isArray(savedSwots) ? savedSwots.map(cleanSwot) : seed.swots;
    saveLocal();
  }
  render();
  startFirebase();
}

init();
