// --- TRACKING LOGIC ---
function calculateCheckDigit(digits) {
  if (digits.length !== 8) return 0;
  const weights = [8, 6, 4, 2, 3, 5, 9, 7];
  let sum = 0;
  for (let i = 0; i < 8; i++) sum += parseInt(digits[i]) * weights[i];
  const remainder = sum % 11;
  if (remainder === 0) return 5;
  if (remainder === 1) return 0;
  return 11 - remainder;
}

function formatTrackingNumber(prefix, digits, checkDigit) {
  const allDigits = digits + checkDigit.toString();
  return `${prefix.toUpperCase()} ${allDigits.substring(0, 4)} ${allDigits.substring(4, 8)} ${allDigits.substring(8, 9)} TH`;
}

function parseTracking(t) {
    if (!t) return { prefix: '', num: 0, full: '' };
    const clean = t.replace(/\s+/g, '');
    const match = clean.match(/^([A-Z]{2})(\d{8})(\d)([A-Z]{2})$/);
    if (match) return { prefix: match[1], num: parseInt(match[2]), full: clean };
    const simpleMatch = clean.match(/^([A-Z]+)(\d+)([A-Z]*)$/);
    if (simpleMatch) return { prefix: simpleMatch[1], num: parseInt(simpleMatch[2]), full: clean };
    return { prefix: clean, num: 0, full: clean };
}

// --- DB LOGIC (IndexedDB — Isolated per ?org= workspace, 100% Local / Zero-PDPA) ---
const _orgParam = new URLSearchParams(window.location.search).get('org');
const CURRENT_ORG_ID = _orgParam ? _orgParam.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '') : '';
const DB_NAME = CURRENT_ORG_ID ? `ThaiPostManifestDB_${CURRENT_ORG_ID}` : 'ThaiPostManifestDB';
const DB_VERSION = 2; // Incremented for archives store

if (CURRENT_ORG_ID) {
    document.title = `[${CURRENT_ORG_ID.toUpperCase()}] Thai Post Bill (TPB)`;
    window.addEventListener('DOMContentLoaded', () => {
        const navBrand = document.querySelector('#nav-dashboard');
        if (navBrand && !document.getElementById('org-workspace-badge')) {
            const badge = document.createElement('span');
            badge.id = 'org-workspace-badge';
            badge.textContent = `🏢 ${CURRENT_ORG_ID.toUpperCase()}`;
            badge.title = 'ฐานข้อมูลแยกอิสระสำหรับองค์กรนี้ (Local 100%)';
            badge.style.cssText = 'margin-left: 8px; background: #0ea5e9; color: white; font-size: 0.7rem; font-weight: bold; padding: 2px 8px; border-radius: 999px; vertical-align: middle;';
            navBrand.parentElement.appendChild(badge);
        }
    });
}

function initDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains('data')) {
                db.createObjectStore('data');
            }
            if (!db.objectStoreNames.contains('archives')) {
                const archiveStore = db.createObjectStore('archives', { keyPath: 'id' });
                archiveStore.createIndex('date', 'date', { unique: false });
            }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

async function saveToDB(key, val) {
    const db = await initDB();
    return new Promise((resolve) => {
        const tx = db.transaction('data', 'readwrite');
        tx.objectStore('data').put(val, key);
        tx.oncomplete = () => resolve();
    });
}

async function loadFromDB(key) {
    const db = await initDB();
    return new Promise((resolve) => {
        const tx = db.transaction('data', 'readonly');
        const req = tx.objectStore('data').get(key);
        req.onsuccess = () => resolve(req.result);
    });
}

async function saveArchive(archive) {
    const db = await initDB();
    return new Promise((resolve) => {
        const tx = db.transaction('archives', 'readwrite');
        tx.objectStore('archives').put(archive);
        tx.oncomplete = () => resolve();
    });
}

async function loadArchivesByMonth(monthStr) {
    const db = await initDB();
    return new Promise((resolve) => {
        const tx = db.transaction('archives', 'readonly');
        const store = tx.objectStore('archives');
        const index = store.index('date');
        
        // monthStr is "YYYY-MM"
        // range from "YYYY-MM-01" to "YYYY-MM-31T..."
        const range = IDBKeyRange.bound(monthStr + "-01T00:00:00.000Z", monthStr + "-31T23:59:59.999Z");
        const req = index.getAll(range);
        req.onsuccess = () => resolve(req.result || []);
    });
}

async function loadAllArchives() {
    const db = await initDB();
    return new Promise((resolve) => {
        const tx = db.transaction('archives', 'readonly');
        const req = tx.objectStore('archives').getAll();
        req.onsuccess = () => resolve(req.result || []);
    });
}

async function loadArchive(id) {
    const db = await initDB();
    return new Promise((resolve) => {
        const tx = db.transaction('archives', 'readonly');
        const req = tx.objectStore('archives').get(id);
        req.onsuccess = () => resolve(req.result);
    });
}

// --- PRICING DATA ---
const rates = {
  EMS: { tiers: [
    [20, 32], [100, 37], [250, 42], [500, 52], [1000, 67], [1500, 82], [2000, 97], [2500, 100], [3000, 105], [3500, 110], 
    [4000, 120], [4500, 120], [5000, 120], [5500, 130], [6000, 140], [6500, 150], [7000, 160], [7500, 170], [8000, 180], [8500, 190], 
    [9000, 200], [9500, 210], [10000, 220], [11000, 230], [12000, 240], [13000, 250], [14000, 260], [15000, 270], [16000, 280], [17000, 290], 
    [18000, 300], [19000, 310], [20000, 320], [21000, 330], [22000, 340], [23000, 350], [24000, 360], [25000, 380], [26000, 400], [27000, 420], 
    [28000, 440], [29000, 460], [30000, 480]
  ], ar: 12 },
  REG_ENVELOPE: { tiers: [[10, 18], [20, 19], [100, 24], [250, 30], [500, 36], [1000, 53], [2000, 75]], ar: 3 },
  REG_BOX: { tiers: [[500, 49], [1000, 60], [2000, 77]], ar: 3 },
  ECO: { tiers: [[20, 20], [100, 22], [250, 26], [500, 30], [1000, 40], [2000, 60], [4000, 80], [6000, 120], [10000, 160]], ar: 3 },
  PARCEL: { base: 25, baseWeight: 1000, perKg: 20, ar: 3 }
};

// --- LICENSE KEY SYSTEM ---
// Simple DJB2-variant hash (client-side validation)
function _hx(s) {
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = Math.imul(h, 33) ^ s.charCodeAt(i);
    return (h >>> 0).toString(36).toUpperCase();
}
// Obfuscated salt — split to prevent easy grep
const _p1='T',_p2='h',_p3='P',_p4='b',_p5='K',_p6='3',_p7='y';
const _LK_SALT = _p1+_p2+_p3+_p4+_p5+_p6+_p7; // only known at runtime

function validateLicenseKey(key) {
    if (!key) return null;
    const parts = key.trim().toUpperCase().replace(/\s+/g,'').split('-');
    if (parts.length !== 4) return null;
    const [thpNum, expiryYYMM, pkgCode, hash] = parts;
    if (!/^\d{8}$/.test(thpNum)) return null;
    if (!/^\d{4}$/.test(expiryYYMM)) return null;
    if (!/^A(1[0-2]|[1-9])$/.test(pkgCode)) return null;
    // Validate checksum
    const payload = `${thpNum}|${expiryYYMM}|${pkgCode}`;
    const expected = _hx(payload + _LK_SALT).substring(0, 6);
    if (hash !== expected) return null;
    // Validate expiry (YYMM: e.g. 2612 = Dec 2026)
    const yy = parseInt(expiryYYMM.substring(0, 2));
    const mm = parseInt(expiryYYMM.substring(2, 4));
    if (mm < 1 || mm > 12) return null;
    const expiryDate = new Date(2000 + yy, mm, 0); // last day of month
    const expired = new Date() > expiryDate;
    return {
        valid: !expired,
        expired,
        thpNum,
        pkgCode,
        expiryYYMM,
        expiryLabel: `${String(mm).padStart(2,'0')}/${2000+yy}`
    };
}

function getActiveSpecialEmsPackage() {
    if (settings.specialEmsLicenseKey) {
        const r = validateLicenseKey(settings.specialEmsLicenseKey);
        if (r && r.valid) return r.pkgCode;
    }
    return settings.specialEmsPackage || 'A12';
}

// --- SPECIAL EMS PRICING ---
const specialEmsTiers = [
    [1000, 17], [2000, 27], [3000, 37], [4000, 47], [5000, 57], [6000, 67], [7000, 77], [8000, 87], [9000, 97], [10000, 107],
    [11000, 112], [12000, 117], [13000, 122], [14000, 127], [15000, 132], [16000, 137], [17000, 142], [18000, 147], [19000, 152], [20000, 157], [30000, 157]
];

const SPECIAL_EMS_OFFSETS = {
    'A1': 0, 'A2': 1, 'A3': 2, 'A4': 3, 'A5': 4, 'A6': 5, 'A7': 6, 'A8': 7, 'A9': 8, 'A10': 9, 'A11': 11, 'A12': 13
};

function isSpecialEmsActive() {
    // Block meter payment type always
    if (settings.paymentType === 'เครื่องประทับไปรษณียากร') return false;

    // Get the current THP number configured based on payment type
    let thpInput = '';
    if (settings.paymentType === 'เงินสด') {
        thpInput = settings.cashThp || '';
    } else if (settings.paymentType === 'เงินเชื่อ') {
        thpInput = settings.creditThp || '';
    }
    const thpMatch = thpInput.match(/(?:THP-)?(\d{8})/i);
    const thpNum = thpMatch ? thpMatch[1] : null;

    // Priority 1: Valid License Key
    if (settings.specialEmsLicenseKey) {
        const r = validateLicenseKey(settings.specialEmsLicenseKey);
        if (r && r.valid) {
            // Require the THP in settings to match the one in the License Key
            if (thpNum && thpNum === r.thpNum) {
                return true;
            }
            return false;
        }
    }

    // Priority 2: Manual admin enable (fallback flow)
    if (!settings.specialEmsEnabled) return false;
    
    // For manual enable, a THP number is still required
    if (settings.paymentType === 'เงินสด') {
        return !!thpNum;
    }
    if (settings.paymentType === 'เงินเชื่อ') {
        const hasLicense = (settings.creditLicense || '').trim().length > 0;
        return hasLicense && !!thpNum;
    }
    return false;
}

function calculateSpecialEmsFee(weight, packageName = 'A12') {
    let baseA1 = 17;
    for (let [tier, price] of specialEmsTiers) {
        if (weight <= tier) {
            baseA1 = price;
            break;
        }
        baseA1 = price;
    }
    
    if (weight > 30000) {
        const extraKg = Math.ceil((weight - 30000) / 1000);
        baseA1 += extraKg * 15;
    }
    
    const offset = SPECIAL_EMS_OFFSETS[packageName] || 0;
    return baseA1 + offset;
}

const REMOTE_AREAS = {
    "20120": 1, "20150": 2, "21160": 3, "23000": 4, "23120": 5, "23170": 6, "50250": 7, "50310": 7, "50350": 7,
    "55130": 8, "55220": 8, "57170": 9, "57180": 9, "57260": 9, "57310": 9, "57340": 9, "58000": 10, "58110": 10,
    "58120": 10, "58130": 10, "58140": 10, "58150": 10, "63150": 11, "63170": 11, "71180": 12, "71240": 12,
    "81130": 13, "81150": 14, "81210": 15, "82000": 16, "82160": 17, "83000": 18, "83100": 18, "83110": 18,
    "83120": 18, "83130": 18, "83150": 18, "84140": 19, "84310": 19, "84320": 19, "84330": 19, "84220": 20,
    "84280": 22, "84360": 23, "85000": 24, "91000": 25, "91110": 27, "92110": 29, "92120": 31,
    "94000": 32, "94110": 32, "94120": 32, "94130": 32, "94140": 32, "94150": 32, "94160": 32, "94170": 32,
    "94180": 32, "94190": 32, "94220": 32, "94230": 32, "95000": 33, "95110": 33, "95120": 33, "95130": 33,
    "95140": 33, "95150": 33, "95160": 33, "95170": 33, "96000": 34, "96110": 34, "96120": 34, "96130": 34,
    "96140": 34, "96150": 34, "96160": 34, "96170": 34, "96180": 34, "96190": 34, "96210": 34, "96220": 34
};

const PARTIAL_REMOTE_ZIPS = ["20150", "21160", "23000", "23120", "81130", "82000", "84220", "85000", "91000", "91110", "92110", "92120"];

// --- SPECIAL AREA RULES 2570 (ปณท รป.(รฝ.1)/1121 ลว. 10 พ.ย. 2569 — มีผลบังคับใช้ 1 มกราคม 2570) ---
const SPECIAL_AREA_2570_EFFECTIVE_DATE = new Date('2027-01-01T00:00:00+07:00');

const SPECIAL_AREAS_2570 = {
    // 1. พื้นที่ท่องเที่ยวพิเศษ (6 รหัสไปรษณีย์ — จ.ภูเก็ต)
    TOURIST: new Set(["83000", "83100", "83110", "83120", "83130", "83150"]),
    // 2. พื้นที่เกาะ ทั้งรหัสไปรษณีย์ (11 รหัสไปรษณีย์)
    ISLAND_FULL: new Set(["20120", "23170", "81150", "81210", "82160", "84140", "84310", "84320", "84330", "84280", "84360"]),
    // 3. พื้นที่เกาะ บางส่วนของรหัสไปรษณีย์ (12 รหัสไปรษณีย์)
    ISLAND_PARTIAL: new Set(PARTIAL_REMOTE_ZIPS),
    // 4. พื้นที่ห่างไกล (52 รหัสไปรษณีย์ — 9 จังหวัด: เชียงใหม่, น่าน, เชียงราย, แม่ฮ่องสอน, ตาก, กาญจนบุรี, ปัตตานี, ยะลา, นราธิวาส)
    REMOTE: new Set([
        "50250", "50310", "50350",
        "55130", "55220",
        "57170", "57180", "57260", "57310", "57340",
        "58000", "58110", "58120", "58130", "58140", "58150",
        "63150", "63170",
        "71180", "71240",
        "94000", "94110", "94120", "94130", "94140", "94150", "94160", "94170", "94180", "94190", "94220", "94230",
        "95000", "95110", "95120", "95130", "95140", "95150", "95160", "95170",
        "96000", "96110", "96120", "96130", "96140", "96150", "96160", "96170", "96180", "96190", "96210", "96220"
    ])
};

function isSpecialArea2570OfficiallyActive() {
    return Date.now() >= SPECIAL_AREA_2570_EFFECTIVE_DATE.getTime();
}

function isSpecialArea2570Active() {
    // เมื่อถึง 1 ม.ค. 2570 บังคับใช้เกณฑ์ใหม่ทันที (ปิดเกณฑ์เดิมออกจากแอปโดยอัตโนมัติ)
    // ก่อนถึงวันดังกล่าว สามารถเปิดโหมดทดลองใช้ล่วงหน้าได้จากหน้าตั้งค่า
    return isSpecialArea2570OfficiallyActive() || !!(settings && settings.previewSpecialArea2570);
}

function getSpecialAreaCategory(zip) {
    if (!zip) return null;
    if (SPECIAL_AREAS_2570.TOURIST.has(zip)) return 'TOURIST';
    if (SPECIAL_AREAS_2570.ISLAND_FULL.has(zip) || SPECIAL_AREAS_2570.ISLAND_PARTIAL.has(zip)) return 'ISLAND';
    if (SPECIAL_AREAS_2570.REMOTE.has(zip)) return 'REMOTE';
    return null;
}

function getSpecialAreaSurcharge(type, zip, options = {}) {
    if (!options || !options.isRemote) return 0;
    // เกณฑ์เดิม (ก่อน 1 ม.ค. 2570): +20 บาท ทุกประเภท
    if (!isSpecialArea2570Active()) return 20;

    // เกณฑ์ใหม่ 2570:
    // 1.2.2 กลุ่มอัตราค่าบริการพิเศษ (EMS Package A1-A12 / เฉพาะราย และไม่ใช่ EMS ขนาดใหญ่)
    const isSpecialRate = (type === 'EMS' && isSpecialEmsActive() && !options.isLarge);
    if (isSpecialRate) {
        const cat = getSpecialAreaCategory(zip);
        if (cat === 'ISLAND') return 50;
        if (cat === 'REMOTE') return 40;
        if (cat === 'TOURIST') return 20;
        return 20;
    }
    // 1.2.1 กลุ่มอัตราค่าบริการปกติ (EMS ปกติ, EMS ขนาดใหญ่, eCo-Post): +20 บาท ทุกประเภทพื้นที่พิเศษ
    return 20;
}

function getSpecialAreaBadgeText(type, zip, options = {}) {
    const fee = getSpecialAreaSurcharge(type, zip, { ...options, isRemote: true });
    if (!isSpecialArea2570Active()) {
        return `บวกพื้นที่ห่างไกล (+${fee} บาท)`;
    }
    const cat = getSpecialAreaCategory(zip);
    if (cat === 'TOURIST') return `บวกพื้นที่ท่องเที่ยวพิเศษ (+${fee} บาท)`;
    if (cat === 'ISLAND') return `บวกพื้นที่เกาะ (+${fee} บาท)`;
    return `บวกพื้นที่ห่างไกล (+${fee} บาท)`;
}

// --- APP STATE ---
let shipments = [];
let history = [];
let historyIndex = 0;
let currentServiceTab = 'EMS';
let settings = { company: '', address: '', phone: '', mobilePhone: '', creditUseOffice: false, creditOfficePhone: '', creditOfficeExt: '', meterUseOffice: false, meterOfficePhone: '', meterOfficeExt: '', license: '', fuelSurcharge: true, paymentType: 'เงินสด', defaultPrefixes: {}, showSignatureNames: false, responsibleName: '', senderName: '', logo: null, logoWidth: 150, logoAlign: 'left', postOffice: 'ไปรษณีย์กลาง 10501', meterDescending: 0, meterAscending: 0, meterTopUps: [], homeZip: '', specialEmsEnabled: false, specialEmsPackage: 'A12', specialEmsLicenseKey: '', hideWeightServices: ['ORD', 'PRINTED'], previewSpecialArea2570: false };
let editingArchiveId = null;
let currentView = 'dashboard';
let currentWeightUnit = 'g';
let bulkBackup = { ar: null, ins: null, 'ar-track': null };
let pendingFocus = null;
let selectedShipmentIndices = new Set();

// --- CELL SELECTION & DRAG-TO-FILL STATE (v7.4.0) ---
let dragStartCell = null;
let isDragSelecting = false;
let selectedCellsRange = null; // { field, startRow, endRow }
let isFillDragging = false;
let fillDragStartCell = null;
let fillDragCurrentCell = null;

const prefixInput = document.getElementById('prefix');
const prefixDropdownToggle = document.getElementById('prefix-dropdown-toggle');
const prefixDropdownList = document.getElementById('prefix-dropdown-list');
const savePrefixBtn = document.getElementById('save-prefix-btn');
const deletePrefixBtn = document.getElementById('delete-prefix-btn');
const prefixHelpText = document.getElementById('prefix-help-text');
const digitsInput = document.getElementById('digits');
const digitsEndInput = document.getElementById('digits-end');
const batchCountInput = document.getElementById('batch-count');
const bulkToggle = document.getElementById('bulk-mode-toggle');
const bulkInputsGroup = document.getElementById('bulk-inputs');
const num8StartInput = document.getElementById('num8-start');
const num8Counter = document.getElementById('num8-counter');
const num8Warn = document.getElementById('num8-warn');
const singleTrackingGroup = document.getElementById('single-tracking-group');

const recipientInput = document.getElementById('recipient');
const destInput = document.getElementById('destination');
const customServiceGroup = document.getElementById('custom-service-group');
const customServiceNameInput = document.getElementById('custom-service-name');
const customServiceManualInput = document.getElementById('custom-service-manual');
const weightInput = document.getElementById('weight');
const feeInput = document.getElementById('fee');
const feeUnitLabel = document.getElementById('fee-unit-label');
const shipmentList = document.getElementById('shipment-list');

const optAR = document.getElementById('opt-ar');
const optInsurance = document.getElementById('opt-insurance');
const insuranceVal = document.getElementById('insurance-val');
const optRemote = document.getElementById('is-remote-check');

const addBtn = document.getElementById('add-btn');
const undoBtn = document.getElementById('undo-btn');
const redoBtn = document.getElementById('redo-btn');
const printBtn = document.getElementById('print-btn');
const dispatchBtn = document.getElementById('dispatch-btn');
const nextNumBtn = document.getElementById('next-num-btn');
const serviceTitle = document.getElementById('service-title');

// Settings Elements
const settingsBtn = document.getElementById('settings-btn');
const settingsModal = document.getElementById('settings-modal');
const saveSettingsBtn = document.getElementById('save-settings-btn');
const closeSettingsBtn = document.getElementById('close-settings-btn');

const setSpecialEmsEnabled = document.getElementById('set-special-ems-enabled');
const setSpecialEmsPackage = document.getElementById('set-special-ems-package');
const adminSpecialEmsFields = document.getElementById('admin-special-ems-fields');
const adminSettingsSection = document.getElementById('admin-settings-section');
const appVersionTrigger = document.getElementById('app-version-trigger');
const specialEmsBadge = document.getElementById('special-ems-badge');
const specialEmsPkgName = document.getElementById('special-ems-pkg-name');

// Nav & Views
const navDashboard = document.getElementById('nav-dashboard');
const navArchive = document.getElementById('nav-archive');
const viewDashboard = document.getElementById('view-dashboard');
const viewArchive = document.getElementById('view-archive');

// Archive Elements
const reportMonthInput = document.getElementById('report-month');
const archiveList = document.getElementById('archive-list');
const exportCsvBtn = document.getElementById('export-csv-btn');

// NEW Elements
const regTypeGroup = document.getElementById('reg-type-group');
const regTypeInput = document.getElementById('reg-type');
const emsDimGroup = document.getElementById('ems-dim-group');
const loadingOverlay = document.getElementById('loading-overlay');
const dimW = document.getElementById('dim-w');
const dimL = document.getElementById('dim-l');
const dimH = document.getElementById('dim-h');
const jumboBadge = document.getElementById('jumbo-badge');
const volumetricWeightStatus = document.getElementById('volumetric-weight-status');
const setFuelSurcharge = document.getElementById('set-fuel-surcharge');
const optArTracking = document.getElementById('opt-ar-tracking');
const optArTrackingRow = document.getElementById('opt-ar-tracking-row');
const optInsuranceRow = document.getElementById('opt-insurance-row');
const optArRow = document.getElementById('opt-ar-row');

// --- HELPERS ---
const THAI_NUM_MAP = {
    'ๅ': '1', '/': '2', '-': '3', 'ภ': '4', 'ถ': '5', 'ุ': '6', 'ึ': '7', 'ค': '8', 'ต': '9', 'จ': '0',
    '๑': '1', '๒': '2', '๓': '3', '๔': '4', '๕': '5', '๖': '6', '๗': '7', '๘': '8', '๙': '9', '๐': '0',
    '๏': '0', '๚': '1', '๛': '2' // Uncommon but possible
};

function sanitizeNumeric(val, allowDecimal = false) {
    let result = '';
    for (let char of val) {
        result += THAI_NUM_MAP[char] || char;
    }
    if (allowDecimal) {
        return result.replace(/[^0-9.]/g, '').replace(/(\..*?)\..*/g, '$1');
    }
    return result.replace(/\D/g, '');
}

window.validateStrictNumericKeyPress = function(e, allowDecimal) {
    if (
        e.ctrlKey || e.metaKey || e.altKey ||
        e.key === 'Backspace' || e.key === 'Delete' || e.key === 'Tab' || e.key === 'Escape' || e.key === 'Enter' ||
        e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown' ||
        e.key === 'Home' || e.key === 'End' || e.key === 'PageUp' || e.key === 'PageDown'
    ) {
        return; // Allow control keys and shortcuts
    }

    if (allowDecimal && (e.key === '.' || e.key === 'Decimal' || e.key === 'Period')) {
        const val = e.target.value !== undefined ? e.target.value : e.target.innerText;
        if (!val.includes('.')) {
            return; // Allow first decimal point
        }
    }

    // Allow Arabic digits, Thai digits, and Thai keyboard characters that map to numbers
    const isDigit = /^[0-9๐-๙ๅ\/\-ภถุึคตจ๏๚๛]$/.test(e.key);
    if (!isDigit) {
        e.preventDefault();
    }
};


function normalizeDestinationText(text) {
    if (!text) return '';
    
    // 1. Translate all Thai numerals globally
    const thaiNumMap = { '๐':'0','๑':'1','๒':'2','๓':'3','๔':'4','๕':'5','๖':'6','๗':'7','๘':'8','๙':'9' };
    let normalized = text.replace(/[๐-๙]/g, m => thaiNumMap[m]);
    
    // 2. Search for mistyped 5-character zip codes and correct them in-place
    const mistypedPattern = /[0-9ๅ\/\-ภถุึคตจ๏๚๛]{5}/g;
    const mistypedMap = {
        'ๅ': '1', '/': '2', '-': '3', 'ภ': '4', 'ถ': '5', 'ุ': '6', 'ึ': '7', 'ค': '8', 'ต': '9', 'จ': '0',
        '๏': '0', '๚': '1', '๛': '2'
    };
    
    normalized = normalized.replace(mistypedPattern, (match) => {
        let translatedZip = '';
        for (let char of match) {
            translatedZip += mistypedMap[char] || char;
        }
        if (/^\d{5}$/.test(translatedZip)) {
            return translatedZip;
        }
        return match;
    });
    
    return normalized;
}
function getServiceType(p) {
  if (currentServiceTab === 'CUSTOM') return 'CUSTOM';
  p = p.toUpperCase();
  if (p.startsWith('E')) return 'EMS';
  if (p.startsWith('R')) return 'REG';
  if (p.startsWith('P')) return 'PARCEL';
  if (p.startsWith('O')) return 'ECO';
  return 'EMS';
}

function calculateBaseFee(type, weight, options = {}) {
    let baseFee = 0;
    if (type === 'CUSTOM') return parseFloat(feeInput.value) || 0; 
    
    // Special EMS: only if active AND item is NOT oversized (isLarge)
    if (type === 'EMS' && isSpecialEmsActive() && !options.isLarge) {
        const pkg = getActiveSpecialEmsPackage();
        baseFee = calculateSpecialEmsFee(weight, pkg);
    } else if (type === 'PARCEL') {
        baseFee = rates.PARCEL.base;
        if (weight > rates.PARCEL.baseWeight) {
            baseFee += Math.ceil((weight - rates.PARCEL.baseWeight) / 1000) * rates.PARCEL.perKg;
        }
    } else {
        let actualType = type;
        if (type === 'REG') {
            actualType = (options.regType === 'BOX') ? 'REG_BOX' : 'REG_ENVELOPE';
        }
        
        const serviceTable = rates[actualType];
        if (serviceTable && serviceTable.tiers) {
            for (let [tier, price] of serviceTable.tiers) {
                if (weight <= tier) {
                    baseFee = price;
                    break;
                }
                baseFee = price;
            }
        }
    }
    
    // Advice of Receipt (AR) logic
    if (options.ar || options.arTracking) {
        if (type === 'EMS') {
            baseFee += 12;
        } else if (type === 'REG') {
            baseFee += options.arTracking ? 8 : 3;
        } else if (type === 'PARCEL' || type === 'ECO') {
            baseFee += 3;
        }
    }
    
    if (options.insurance && type === 'EMS') {
        const v = parseFloat(options.insuranceVal) || 0;
        // Insurance must be between 2,100 and 50,000
        if (v >= 2100) {
            if (v <= 20000) {
                // Formula: 15 (Handling) + (5 THB per 500 THB of value)
                baseFee += 15 + Math.ceil(v / 500) * 5;
            } else {
                // Formula: 215 (Base for 20k) + (10 THB per 500 THB of remaining value)
                const cappedV = Math.min(v, 50000);
                baseFee += 215 + Math.ceil((cappedV - 20000) / 500) * 10;
            }
        }
    }
    
    // Special Area Surcharge (Legacy +20 THB / 2570 Rules: +20/+40/+50 THB) - v8.9.0
    if (options.isRemote) {
        baseFee += getSpecialAreaSurcharge(type, options.zip || null, options);
    }

    return baseFee;
}

function isRemoteArea(zip) {
    return !!REMOTE_AREAS[zip];
}

function isEMSGroup(shipment) {
    const svc = shipment.serviceType;
    if (svc === 'EMS') return true;
    if (svc === 'CUSTOM' && shipment.customServiceName && shipment.customServiceName.toUpperCase().includes('EMS')) return true;
    return false;
}

async function updateHistory() {
  if (historyIndex < history.length - 1) history = history.slice(0, historyIndex + 1);
  history.push(JSON.parse(JSON.stringify(shipments)));
  historyIndex++;
  if (history.length > 50) { history.shift(); historyIndex--; }
  
  await saveToDB('shipments', shipments);
  await saveToDB('history', history);
  await saveToDB('historyIndex', historyIndex);
  await saveToDB('editingArchiveId', editingArchiveId);
  updateHistoryButtons();
  
  // If we are editing, change the dispatch button text to indicate update
  if (editingArchiveId) {
      dispatchBtn.innerHTML = '💾 บันทึกการแก้ไข (Update)';
      dispatchBtn.style.background = '#10b981';
  } else {
      dispatchBtn.innerHTML = '✅ พิมพ์ชุดใบนำส่ง และ บันทึกรายการนำส่ง';
      dispatchBtn.style.background = '#10b981';
  }
}

function updateHistoryButtons() {
  undoBtn.disabled = historyIndex === 0;
  redoBtn.disabled = historyIndex === history.length - 1;
  undoBtn.style.opacity = undoBtn.disabled ? '0.5' : '1';
  redoBtn.style.opacity = redoBtn.disabled ? '0.5' : '1';
}

function updateSummary() {
  const filtered = shipments.filter(s => s.serviceType === currentServiceTab || 
      (currentServiceTab === 'EMS_SPECIAL' && s.serviceType === 'EMS' && s.options?.isSpecialEms));
  
  const totalItems = filtered.reduce((sum, s) => sum + (s.isOrdinaryBulk ? (parseInt(s.quantity) || 1) : 1), 0);
  const totalFee = filtered.reduce((s, x) => s + (parseFloat(x.fee) || 0), 0);
  
  document.getElementById('total-items').textContent = totalItems.toLocaleString();
  document.getElementById('total-fee').textContent = totalFee.toLocaleString() + ' บาท';

  ['EMS', 'REG', 'ECO', 'PARCEL', 'CUSTOM'].forEach(svc => {
      const count = shipments.filter(s => s.serviceType === svc).reduce((sum, s) => sum + (s.isOrdinaryBulk ? (parseInt(s.quantity) || 1) : 1), 0);
      const counterEl = document.getElementById(`count-${svc.toLowerCase()}`);
      if(counterEl) counterEl.textContent = count;
  });

  // EMS Special tab count
  const specialEmsCount = shipments.filter(s => s.serviceType === 'EMS' && s.options?.isSpecialEms).reduce((sum, s) => sum + (s.isOrdinaryBulk ? (parseInt(s.quantity) || 1) : 1), 0);
  const specialTabEl = document.getElementById('count-ems-special');
  if (specialTabEl) specialTabEl.textContent = specialEmsCount;

  // Show/hide EMS Special tab based on setting
  const specialTab = document.getElementById('tab-ems-special');
  if (specialTab) {
      specialTab.style.display = (settings.specialEmsEnabled && isSpecialEmsActive()) ? '' : 'none';
  }
  
  updateMeterStatus();
}

function updateMeterStatus() {
    const isMeter = settings.paymentType === 'เครื่องประทับไปรษณียากร';
    const statusBar = document.getElementById('meter-status-bar');
    const descVal = document.getElementById('meter-descending-val');
    const ascVal = document.getElementById('meter-ascending-val');
    const lowWarn = document.getElementById('meter-low-warn');
    
    if (isMeter) {
        statusBar.classList.remove('hidden');
        
        // Sum total fees of current unsaved shipments in the main dashboard
        const currentSessionFee = shipments.reduce((sum, item) => sum + (parseFloat(item.fee) || 0), 0);
        const predictedDesc = (settings.meterDescending || 0) - currentSessionFee;
        const predictedAsc = (settings.meterAscending || 0) + currentSessionFee;
        
        if (descVal) descVal.textContent = predictedDesc.toLocaleString();
        if (ascVal) ascVal.textContent = predictedAsc.toLocaleString();
        if (lowWarn) lowWarn.style.display = (predictedDesc < 1000) ? 'block' : 'none';
    } else {
        statusBar.classList.add('hidden');
    }
}

// --- MULTI-ROW DELETION HELPERS (v7.4.4) ---
window.toggleRowSelection = (originalIdx, checked) => {
    if (checked) {
        selectedShipmentIndices.add(originalIdx);
    } else {
        selectedShipmentIndices.delete(originalIdx);
    }
    updateSelectAllCheckboxState();
    updateDeleteSelectedBtnVisibility();
};

window.toggleSelectAllShipments = (checked) => {
    const isSpecialTab = currentServiceTab === 'EMS_SPECIAL';
    const activeTabShipments = shipments.map((s, originalIdx) => ({ ...s, originalIdx }))
        .filter(s => {
            if (isSpecialTab) return s.serviceType === 'EMS' && s.options?.isSpecialEms;
            return s.serviceType === currentServiceTab;
        });

    activeTabShipments.forEach(s => {
        if (checked) {
            selectedShipmentIndices.add(s.originalIdx);
        } else {
            selectedShipmentIndices.delete(s.originalIdx);
        }
    });

    renderShipments();
    updateDeleteSelectedBtnVisibility();
};

function updateSelectAllCheckboxState() {
    const selectAllCheckbox = document.getElementById('select-all-shipments');
    if (!selectAllCheckbox) return;

    const isSpecialTab = currentServiceTab === 'EMS_SPECIAL';
    const activeTabShipments = shipments.map((s, originalIdx) => ({ ...s, originalIdx }))
        .filter(s => {
            if (isSpecialTab) return s.serviceType === 'EMS' && s.options?.isSpecialEms;
            return s.serviceType === currentServiceTab;
        });

    if (activeTabShipments.length === 0) {
        selectAllCheckbox.checked = false;
        selectAllCheckbox.indeterminate = false;
        selectAllCheckbox.disabled = true;
        return;
    }
    selectAllCheckbox.disabled = false;

    const selectedCountInActiveTab = activeTabShipments.filter(s => selectedShipmentIndices.has(s.originalIdx)).length;

    if (selectedCountInActiveTab === 0) {
        selectAllCheckbox.checked = false;
        selectAllCheckbox.indeterminate = false;
    } else if (selectedCountInActiveTab === activeTabShipments.length) {
        selectAllCheckbox.checked = true;
        selectAllCheckbox.indeterminate = false;
    } else {
        selectAllCheckbox.checked = false;
        selectAllCheckbox.indeterminate = true;
    }
}

function updateDeleteSelectedBtnVisibility() {
    const deleteBtn = document.getElementById('delete-selected-btn');
    const deleteCount = document.getElementById('delete-selected-count');
    if (!deleteBtn || !deleteCount) return;

    const isSpecialTab = currentServiceTab === 'EMS_SPECIAL';
    const activeTabShipmentIndices = new Set(
        shipments.map((s, originalIdx) => ({ ...s, originalIdx }))
            .filter(s => {
                if (isSpecialTab) return s.serviceType === 'EMS' && s.options?.isSpecialEms;
                return s.serviceType === currentServiceTab;
            })
            .map(s => s.originalIdx)
    );

    const activeSelectedCount = Array.from(selectedShipmentIndices).filter(idx => activeTabShipmentIndices.has(idx)).length;

    if (activeSelectedCount > 0) {
        deleteCount.textContent = activeSelectedCount;
        deleteBtn.style.display = 'flex';
    } else {
        deleteBtn.style.display = 'none';
    }
}

function renderShipments() {
  window.shipments = shipments;
  window.renderShipments = renderShipments;
  window.updateSummary = updateSummary;
  shipmentList.innerHTML = '';

  const isSpecialTab = currentServiceTab === 'EMS_SPECIAL';
  const effectiveTab = isSpecialTab ? 'EMS' : currentServiceTab;

  const filtered = shipments.map((s, originalIdx) => ({ ...s, originalIdx }))
                           .filter(s => {
                               if (isSpecialTab) return s.serviceType === 'EMS' && s.options?.isSpecialEms;
                               return s.serviceType === currentServiceTab;
                           });

  let prevPrefix = null;
  let prevNum = null;
  let prevStep = 1;

  filtered.forEach((s, displayIdx) => {
    const i = s.originalIdx;
    const trackData = parseTracking(s.trackingFormatted);
    let isNewGroup = false;

    if (trackData) {
        if (prevPrefix !== null) {
            // Check for prefix change or gap based on PREVIOUS item's step
            if (trackData.prefix !== prevPrefix || trackData.num !== prevNum + prevStep) {
                isNewGroup = true;
            }
        }
        prevPrefix = trackData.prefix;
        prevNum = trackData.num;
        
        // Determine step for the NEXT item
        prevStep = 1;
        if (s.serviceType === 'EMS' && s.options?.ar) prevStep = 2;
        else if (s.serviceType === 'REG' && s.options?.arTracking) prevStep = 2;
    }

    const displayTracking = s.isOrdinaryBulk 
        ? `(${(parseInt(s.quantity) || 1).toLocaleString()} ฉบับ)`
        : ((!isNewGroup) ? s.trackingFormatted : `<u>${s.trackingFormatted.substring(0, 2)}</u>${s.trackingFormatted.substring(2)}`);

    const destinationVal = s.destination || '';
    const zipMatch = destinationVal.match(/\d{5}/);
    const zip = zipMatch ? zipMatch[0] : null;
    const isAlwaysRemote = zip && !!REMOTE_AREAS[zip] && !PARTIAL_REMOTE_ZIPS.includes(zip);
    const isIslandPotential = zip && PARTIAL_REMOTE_ZIPS.includes(zip);
    const isActuallyRemote = isAlwaysRemote || (isIslandPotential && s.isIsland);

    const isRemoteActive = s.options?.isRemote || isActuallyRemote;
    const base = calculateBaseFee(s.serviceType, s.weight, s.options || {});
    const isPriceNormalWithSurcharge = (!isActuallyRemote && !s.options?.isRemote && (parseFloat(s.fee) === base + 20));
    const priceClass = (isPriceNormalWithSurcharge && s.serviceType !== 'CUSTOM') ? 'price-warn' : '';

    const svcDisplay = s.serviceType === 'CUSTOM' ? (s.customServiceName || 'กำหนดเอง') : s.serviceType;

      const isVolWeight = s.options?.useVolWeight && s.options?.dimensions;
      const volWeightTitle = isVolWeight ? `title="น้ำหนักคิดจากปริมาตร: กว้าง ${s.options.dimensions.w} * ยาว ${s.options.dimensions.l} * สูง ${s.options.dimensions.h} ซม."` : '';
      const volWeightStyle = isVolWeight ? 'font-weight: 800; text-decoration: underline dotted; cursor: help; color: #1e3a8a;' : '';

      const tr = document.createElement('tr');
      tr.innerHTML = `
      <td>${displayIdx + 1}</td>
      <td class="editable-cell" contenteditable="true" data-field="recipient" data-index="${i}" data-placeholder="ระบุผู้รับ...">${s.recipient || ''}</td>
      <td class="editable-cell" contenteditable="true" data-field="destination" data-index="${i}" data-placeholder="ระบุปลายทาง..." style="outline:none;">${highlightPostcode(destinationVal, isRemoteActive)}</td>
      <td class="editable-cell tracking-cell" contenteditable="true" data-field="trackingFormatted" data-index="${i}" style="font-weight: 600; white-space: pre; outline: none;">${displayTracking}</td>
      <td class="services-cell">
        <div style="display: flex; gap: 8px; flex-wrap: nowrap; justify-content: center;">
            ${s.trackingFormatted !== '-' ? `<label class="svc-mini" title="ตอบรับ (AR)"><input type="checkbox" ${s.options?.ar ? 'checked' : ''} onchange="toggleRowService(${i}, 'ar', this.checked)"> AR</label>` : ''}
            ${s.serviceType === 'REG' ? `<label class="svc-mini" title="ตอบรับ Tracking (8 บาท)"><input type="checkbox" ${s.options?.arTracking ? 'checked' : ''} onchange="toggleRowService(${i}, 'arTracking', this.checked)"> AR Track</label>` : ''}
            ${s.serviceType === 'EMS' ? `
                <div style="display: flex; align-items: center; gap: 4px;">
                    <label class="svc-mini" title="ประกัน"><input type="checkbox" ${s.options?.insurance ? 'checked' : ''} onchange="toggleRowService(${i}, 'insurance', this.checked)"> 🛡️</label>
                    ${s.options?.insurance ? `<input type="text" class="mini-input ${ (s.options.insuranceVal < 2100 || s.options.insuranceVal > 50000) ? 'error-input' : '' }" style="width: 60px; font-size: 0.75rem; padding: 2px;" value="${(parseFloat(s.options.insuranceVal) || 0).toLocaleString()}" onkeydown="validateStrictNumericKeyPress(event, false)" oninput="this.value = sanitizeNumeric(this.value); updateRowInsuranceVal(${i}, this.value)" onblur="validateRowInsurance(${i}, this)">` : ''}
                </div>
            ` : ''}
            ${(s.serviceType !== 'PARCEL' && s.serviceType !== 'REG' && destinationVal.includes('เกาะ')) ? `<label class="svc-mini" title="พื้นที่ห่างไกล"><input type="checkbox" ${s.options?.isRemote ? 'checked' : ''} onchange="toggleRowService(${i}, 'isRemote', this.checked)"> 🏝️</label>` : ''}
        </div>
      </td>
      <td class="editable-cell" contenteditable="true" data-field="weight" data-index="${i}" style="${volWeightStyle}" ${volWeightTitle}>${parseFloat(s.weight) > 0 ? parseFloat(s.weight).toLocaleString() : ''}</td>
      <td class="editable-cell ${priceClass}" contenteditable="true" data-field="fee" data-index="${i}" title="${priceClass ? 'พื้นที่ปกติ แต่มีการบวกเพิ่ม 20 บาท?' : ''}">${(parseFloat(s.weight) > 0 || s.serviceType === 'CUSTOM') ? parseFloat(s.fee).toLocaleString() : ''}</td>
      <td contenteditable="false" style="text-align: center; white-space: nowrap;">
        <input type="checkbox" class="row-select-checkbox" data-index="${i}" ${selectedShipmentIndices.has(i) ? 'checked' : ''} onchange="toggleRowSelection(${i}, this.checked)" style="cursor: pointer; transform: scale(1.15); vertical-align: middle; margin-right: 8px;">
        <button class="btn-icon delete-btn" data-index="${i}" style="vertical-align: middle;">ลบ</button>
      </td>
    `;
    shipmentList.appendChild(tr);
  });

  document.querySelectorAll('.delete-btn').forEach(btn => {
    btn.onclick = async (e) => {
      const idx = parseInt(e.currentTarget.dataset.index, 10);
      selectedShipmentIndices.delete(idx);
      shipments.splice(idx, 1);
      
      // Update shifted selection indices
      const newSelected = new Set();
      selectedShipmentIndices.forEach(val => {
        if (val > idx) {
          newSelected.add(val - 1);
        } else if (val < idx) {
          newSelected.add(val);
        }
      });
      selectedShipmentIndices = newSelected;

      await updateHistory();
      renderShipments();
      updateSummary();
    };
  });

  // Update selection UI states after drawing list
  updateSelectAllCheckboxState();
  updateDeleteSelectedBtnVisibility();

  document.querySelectorAll('.editable-cell[contenteditable="true"]').forEach(cell => {
    cell.onfocus = (e) => {
        e.target.setAttribute('data-old-val', e.target.innerText.trim());
        if (tableInputMode === 'horizontal') {
            hideFillHandle();
            return;
        }
        if (e.target.dataset.field === 'fee' && currentServiceTab !== 'CUSTOM') {
            hideFillHandle();
            return;
        }
        positionFillHandle(e.target);
    };

    cell.oninput = async (e) => {
        const field = e.target.dataset.field;
        const idx = e.target.dataset.index;
        let val = e.target.innerText.replace(' บาท', '').trim();
        
        if (field === 'weight' || field === 'fee') {
            const allowDecimal = (field === 'weight' && currentWeightUnit === 'kg');
            const sanitized = sanitizeNumeric(val, allowDecimal);
            if (val !== sanitized) {
                // Save cursor position
                const selection = window.getSelection();
                const range = selection.getRangeAt(0);
                const offset = range.startOffset;
                
                e.target.innerText = sanitized;
                val = sanitized;
                
                // Restore cursor (simple approach)
                try {
                    const newRange = document.createRange();
                    newRange.setStart(e.target.childNodes[0], Math.min(offset, sanitized.length));
                    newRange.collapse(true);
                    selection.removeAllRanges();
                    selection.addRange(newRange);
                } catch(err) {}
            }
        }
        shipments[idx][field] = val;
    };
    
    cell.onkeydown = (e) => {
        const field = e.target.dataset.field;
        if (field === 'weight' || field === 'fee') {
            const allowDecimal = (field === 'weight' && currentWeightUnit === 'kg');
            validateStrictNumericKeyPress(e, allowDecimal);
        }
        if (e.defaultPrevented) return;

        if (e.key === 'Enter') {
            e.preventDefault();
            const field = e.target.dataset.field;
            const idx = parseInt(e.target.dataset.index);
            const tr = e.target.closest('tr');
            
            if (tableInputMode === 'horizontal') {
                const fields = (currentServiceTab === 'CUSTOM')
                    ? ['recipient', 'destination', 'trackingFormatted', 'weight', 'fee']
                    : ['recipient', 'destination', 'trackingFormatted', 'weight'];
                
                const currIdx = fields.indexOf(field);
                if (currIdx !== -1 && currIdx < fields.length - 1) {
                    // Move to the next field in the same row
                    const nextField = fields[currIdx + 1];
                    pendingFocus = {
                        index: idx,
                        field: nextField
                    };
                } else if (tr) {
                    // Last field in row, move to recipient on next row
                    const nextTr = tr.nextElementSibling;
                    if (nextTr) {
                        const nextCell = nextTr.querySelector('[data-field="recipient"]');
                        if (nextCell) {
                            pendingFocus = {
                                index: nextCell.dataset.index,
                                field: 'recipient'
                            };
                        }
                    }
                }
            } else {
                // Vertical (Excel) mode
                if (tr) {
                    const nextTr = tr.nextElementSibling;
                    if (nextTr) {
                        const nextCell = nextTr.querySelector(`[data-field="${field}"]`);
                        if (nextCell) {
                            pendingFocus = {
                                index: nextCell.dataset.index,
                                field: field
                            };
                        }
                    }
                }
            }
            e.target.blur();
        }
    };

    cell.onblur = async (e) => {
        setTimeout(() => {
            if (activeFocusedCell === e.target) {
                hideFillHandle();
                activeFocusedCell = null;
            }
        }, 150);
        const field = e.target.dataset.field;
        const idx = e.target.dataset.index;
        const s = shipments[idx];
        
        let needsRender = false;
        if ((field === 'fee' || field === 'weight') && s.serviceType !== 'CUSTOM') {
            const oldFee = s.fee;
            
            // If weight was changed, recalculate fee first
            if (field === 'weight') {
                const w = parseFloat(s.weight) || 0;
                if (w > 0) {
                    const base = calculateBaseFee(s.serviceType, w, s.options || {});
                    let total = base;
                    if (settings.fuelSurcharge && (s.serviceType === 'EMS' || s.serviceType === 'ECO')) total += 3;
                    s.fee = total;
                } else {
                    s.fee = '';
                }
            }
            
            applySmartPricing(idx);
            if (s.fee !== oldFee) needsRender = true;
        } else if (field === 'destination') {
            s.destination = normalizeDestinationText(s.destination || '');
            if (s.serviceType !== 'CUSTOM') {
                const zipMatch = s.destination.match(/\d{5}/);
                const zip = zipMatch ? zipMatch[0] : null;
                const hasIslandText = s.destination.includes('เกาะ');
                const isAlwaysRemote = zip && !!REMOTE_AREAS[zip] && !PARTIAL_REMOTE_ZIPS.includes(zip);
                const isIslandPotential = zip && PARTIAL_REMOTE_ZIPS.includes(zip);
                
                // Update remote status in options
                if (!s.options) s.options = {};
                s.options.isRemote = isAlwaysRemote || (isIslandPotential && hasIslandText);
                
                // Recalculate fee based on new destination
                const w = parseFloat(s.weight) || 0;
                if (w > 0) {
                    const base = calculateBaseFee(s.serviceType, w, s.options);
                    let total = base;
                    if (settings.fuelSurcharge && (s.serviceType === 'EMS' || s.serviceType === 'ECO')) total += 3;
                    s.fee = total;
                }
                applySmartPricing(idx);
            }
            needsRender = true;
        } else if (field === 'trackingFormatted') {
            // Defer the entire tracking number validation, prompts, and re-rendering to prevent focus-lock / browser freezing.
            const oldVal = e.target.getAttribute('data-old-val');
            setTimeout(async () => {
                let raw = (s.trackingFormatted || '').replace(/\s+/g, '').toUpperCase();
                let parsedTracking = '';
                const match = raw.match(/^([A-Z]{2})(\d{8})(\d)([A-Z]{2})$/);
                if (match) {
                    parsedTracking = formatTrackingNumber(match[1], match[2], match[3]);
                } else {
                    const simpleMatch = raw.match(/^([A-Z]{2})(\d{8})([A-Z]{2})$/);
                    if (simpleMatch) {
                        const cd = calculateCheckDigit(simpleMatch[2]);
                        parsedTracking = formatTrackingNumber(simpleMatch[1], simpleMatch[2], cd);
                    }
                }
                
                if (parsedTracking) {
                    // Check if this new formatted tracking number is already used in shipments (excluding the current index idx)
                    const isDup = shipments.some((ship, sIdx) => sIdx !== parseInt(idx) && ship.trackingFormatted === parsedTracking);
                    if (isDup) {
                        alert(`⚠️ ไม่สามารถใช้เลขที่สิ่งของนี้ได้ เนื่องจากมีการใช้งานเลขนี้ในระบบแล้วเพื่อป้องกันการซ้ำกัน!`);
                        s.trackingFormatted = oldVal || s.trackingFormatted;
                        renderShipments();
                        return;
                    }
                    s.trackingFormatted = parsedTracking;
                    
                    const promptMsg = "ต้องการให้ระบบจัดลำดับเลขพัสดุของรายการถัดๆ ไปโดยอัตโนมัติด้วยหรือไม่ เพื่อป้องกันการใช้เลขซ้ำ?\n\n" +
                                     "- กด 'ตกลง' (OK) เพื่อจัดลำดับใหม่ทั้งหมดจนถึงรายการสุดท้าย\n" +
                                     "- พิมพ์ตัวเลข (เช่น 5) เพื่อจัดลำดับเฉพาะ 5 รายการถัดไป\n" +
                                     "- กด 'ยกเลิก' (Cancel) เพื่อแก้ไขเฉพาะรายการนี้รายการเดียว";
                
                    showSequencePrompt(promptMsg, async (promptVal) => {
                        if (promptVal !== null) {
                            const limit = parseInt(promptVal.trim());
                            recalculateTabSequencesFrom(s.serviceType, parseInt(idx), isNaN(limit) ? null : limit);
                        }
                        updateSummary();
                        await updateHistory();
                        renderShipments();
                    });
                    return;
                } else {
                    s.trackingFormatted = oldVal || s.trackingFormatted;
                    renderShipments();
                    return;
                }
            }, 50);

            return;
        }
        
        updateSummary();
        await updateHistory();
        if (needsRender || pendingFocus) renderShipments();
    }
  });

  if (pendingFocus) {
    const targetCell = shipmentList.querySelector(`[data-index="${pendingFocus.index}"][data-field="${pendingFocus.field}"]`);
    if (targetCell) {
        setTimeout(() => {
            targetCell.focus();
            try {
                const range = document.createRange();
                range.selectNodeContents(targetCell);
                const sel = window.getSelection();
                sel.removeAllRanges();
                sel.addRange(range);
            } catch (err) {}
        }, 50);
    }
    pendingFocus = null;
  }
}

function highlightPostcode(text, isRemote) {
    if (!text) return '';
    return text.replace(/(\d{5})/, (match) => {
        return isRemote ? `<strong>${match}</strong>` : match;
    });
}

function recalculateTabSequencesFrom(tab, startOriginalIdx, countLimit = null) {
    const filtered = shipments.map((s, originalIdx) => ({ ...s, originalIdx }))
                             .filter(s => s.serviceType === tab);
    
    const startIndex = filtered.findIndex(item => item.originalIdx === startOriginalIdx);
    if (startIndex === -1 || startIndex >= filtered.length) return;
    
    let currentItem = filtered[startIndex];
    let trackData = parseTracking(currentItem.trackingFormatted);
    if (!trackData || !trackData.prefix) return;
    
    let prevPrefix = trackData.prefix;
    let prevNum = trackData.num;
    let prevStep = (currentItem.serviceType === 'EMS' && currentItem.options?.ar) ? 2 
                 : (currentItem.serviceType === 'REG' && currentItem.options?.arTracking) ? 2 
                 : 1;
                 
    let endIdx = filtered.length;
    if (countLimit !== null && countLimit > 0) {
        endIdx = Math.min(startIndex + 1 + countLimit, filtered.length);
    }
                 
    for (let j = startIndex + 1; j < endIdx; j++) {
        const item = filtered[j];
        const nextNum = prevNum + prevStep;
        const numStr = nextNum.toString().padStart(8, '0');
        const cd = calculateCheckDigit(numStr);
        const newTracking = formatTrackingNumber(prevPrefix, numStr, cd);
        
        shipments[item.originalIdx].trackingFormatted = newTracking;
        
        prevNum = nextNum;
        prevStep = (item.serviceType === 'EMS' && item.options?.ar) ? 2 
                 : (item.serviceType === 'REG' && item.options?.arTracking) ? 2 
                 : 1;
    }
}

window.toggleRowService = async (i, serviceType, checked) => {
    const s = shipments[i];
    if (!s.options) s.options = {};
    
    let isARChange = false;
    if (serviceType === 'ar') {
        s.options.ar = checked;
        if (checked) s.options.arTracking = false;
        // Prompt only for EMS (which uses double numbers)
        if (s.serviceType === 'EMS') isARChange = true;
    } else if (serviceType === 'arTracking') {
        s.options.arTracking = checked;
        if (checked) s.options.ar = false;
        // Prompt only for REG with AR Track (which uses double numbers)
        if (s.serviceType === 'REG') isARChange = true;
    } else if (serviceType === 'insurance') {
        if (checked) {
            let currentVal = s.options.insuranceVal || "";
            if (!currentVal || currentVal < 2100) {
                const inputVal = prompt("ระบุจำนวนเงินรับประกัน (ตั้งแต่ 2,100 - 50,000 บาท):", "");
                const parsed = parseFloat(sanitizeNumeric(inputVal || ""));
                if (!inputVal || isNaN(parsed) || parsed < 2100 || parsed > 50000) {
                    alert("(เนื่องจาก EMS ให้ความคุ้มครองสูงสุด 2,000 บาทอยู่แล้ว ชดใช้ตามจริง)");
                    renderShipments();
                    return;
                }
                currentVal = parsed;
            }
            s.options.insurance = true;
            s.options.insuranceVal = currentVal;
        } else {
            s.options.insurance = false;
        }
    } else if (serviceType === 'isRemote') {
        s.options.isRemote = checked;
    }
    
    // Recalculate fee
    if (s.serviceType === 'CUSTOM' || parseFloat(s.weight) > 0) {
        const base = calculateBaseFee(s.serviceType, s.weight, s.options);
        let total = base;
        if (settings.fuelSurcharge && (s.serviceType === 'EMS' || s.serviceType === 'ECO')) total += 3;
        s.fee = total;
    } else {
        s.fee = '';
    }
    
    // Store metadata for bolding in manifest
    s.isVolumetric = !!s.useVolWeight;
    s.isRemoteBold = !!s.optRemote;
    
    if (isARChange) {
        const msg = checked
            ? "⚠️ เมื่อเปิดใช้งานบริการตอบรับ รายการนี้จะใช้เลขพัสดุถัดไปด้วยสำหรับใบตอบรับ (รวมเป็น 2 เลข)\n\n" +
              "ต้องการให้ระบบจัดลำดับเลขพัสดุของรายการถัดๆ ไปในตารางใหม่โดยอัตโนมัติ เพื่อไม่ให้มีการใช้เลขซ้ำกันหรือไม่?\n\n" +
              "• กด 'ตกลง' (OK) เพื่อจัดลำดับใหม่ทั้งหมดจนถึงรายการสุดท้าย\n" +
              "• พิมพ์ตัวเลข (เช่น 5) เพื่อจัดลำดับเฉพาะ 5 รายการถัดไป\n" +
              "• กด 'ยกเลิก' (Cancel) เพื่อปล่อยแถวอื่นไว้เหมือนเดิม"
            : "⚠️ เมื่อปิดใช้งานบริการตอบรับ รายการนี้จะเปลี่ยนกลับมาใช้เลขเดี่ยว\n\n" +
              "ต้องการให้ระบบจัดลำดับเลขพัสดุของรายการถัดๆ ไปในตารางใหม่โดยอัตโนมัติ เพื่อกระชับคิวเลขพัสดุหรือไม่?\n\n" +
              "• กด 'ตกลง' (OK) เพื่อจัดลำดับใหม่ทั้งหมดจนถึงรายการสุดท้าย\n" +
              "• พิมพ์ตัวเลข (เช่น 5) เพื่อจัดลำดับเฉพาะ 5 รายการถัดไป\n" +
              "• กด 'ยกเลิก' (Cancel) เพื่อปล่อยแถวอื่นไว้เหมือนเดิม";
              
        renderShipments();
        updateSummary();
        await updateHistory();

        showSequencePrompt(msg, async (promptVal) => {
            if (promptVal !== null) {
                const limit = parseInt(promptVal.trim());
                recalculateTabSequencesFrom(s.serviceType, i, isNaN(limit) ? null : limit);
                renderShipments();
                updateSummary();
                await updateHistory();
            }
        });
    } else {
        renderShipments();
        updateSummary();
        await updateHistory();
    }
};

window.updateRowInsuranceVal = async (i, val) => {
    const s = shipments[i];
    const parsed = parseFloat(val.toString().replace(/,/g, '')) || 0;
    s.options.insuranceVal = parsed;
    
    // Recalculate fee
    if (s.serviceType === 'CUSTOM' || parseFloat(s.weight) > 0) {
        const base = calculateBaseFee(s.serviceType, s.weight, s.options);
        let total = base;
        if (settings.fuelSurcharge && (s.serviceType === 'EMS' || s.serviceType === 'ECO')) total += 3;
        s.fee = total;
    } else {
        s.fee = '';
    }

    updateSummary();
    await updateHistory();
    // No full render here to avoid losing focus while typing
    const feeCell = document.querySelector(`td.editable-cell[data-field="fee"][data-index="${i}"]`);
    if (feeCell) feeCell.innerText = (s.fee !== '') ? parseFloat(s.fee).toLocaleString() : '';

    // Highlight input if exceeds limit
    const input = document.querySelector(`tr td input.mini-input[oninput*="updateRowInsuranceVal(${i},"]`);
    if (input) {
        if (parsed < 2100 || parsed > 50000) {
            input.classList.add('error-input');
            input.title = "⚠️ วงเงินรับประกันต้องอยู่ระหว่าง 2,100 - 50,000 บาท";
        } else {
            input.classList.remove('error-input');
            input.title = "";
        }
    }
};

window.validateRowInsurance = (i, input) => {
    const val = parseFloat(input.value.replace(/,/g, '')) || 0;
    if (val < 2100) {
        setTimeout(() => {
            alert('(เนื่องจาก EMS ให้ความคุ้มครองสูงสุด 2,000 บาทอยู่แล้ว ชดใช้ตามจริง)');
        }, 50);
        input.value = "2,100";
        updateRowInsuranceVal(i, 2100);
    } else if (val > 50000) {
        setTimeout(() => {
            alert('⚠️ วงเงินรับประกันสูงสุดคือ 50,000 บาท ระบบจะปรับยอดเป็น 50,000 ให้อัตโนมัติ');
        }, 50);
        input.value = "50,000";
        updateRowInsuranceVal(i, 50000);
    } else {
        input.value = val.toLocaleString();
        updateRowInsuranceVal(i, val);
    }
};

function applySmartPricing(i) {
    const s = shipments[i];
    if(s.serviceType === 'CUSTOM') return;
    
    if (!(parseFloat(s.weight) > 0)) {
        s.fee = '';
        return;
    }
    
    const destinationVal = s.destination || '';
    const zipMatch = destinationVal.match(/\d{5}/);
    const zip = zipMatch ? zipMatch[0] : null;
    const hasIslandText = destinationVal.includes('เกาะ');
    const canHaveRemote = (s.serviceType !== 'PARCEL' && s.serviceType !== 'REG' && s.serviceType !== 'CUSTOM');
    const isActuallyRemote = zip && isRemoteArea(zip, s.isIsland || hasIslandText) && canHaveRemote && hasIslandText;
    const base = calculateBaseFee(s.serviceType, s.weight, { ...(s.options || {}), zip });
    const currentFee = parseFloat(s.fee);

    if (isActuallyRemote && currentFee === base) {
        s.fee = base + getSpecialAreaSurcharge(s.serviceType, zip, { ...(s.options || {}), isRemote: true });
    }
}

window.toggleRemoteSurcharge = () => {
    optRemote.checked = !optRemote.checked;
    window.isManualRemoteOverride = true;
    updatePreview();
};

function updatePreview() {
  const rawW = parseFloat(weightInput.value) || 0;
  const w = (currentWeightUnit === 'kg') ? Math.round(rawW * 1000) : rawW;
  
  // Show/Hide sub-type groups based on active tab (currentServiceTab)
  const activeSvc = (currentServiceTab === 'EMS_SPECIAL') ? 'EMS' : currentServiceTab;
  const selectedCustomSvc = customServiceNameInput.value;
  const isOrdinary = activeSvc === 'CUSTOM' && (selectedCustomSvc === 'จดหมาย ในประเทศ' || selectedCustomSvc === 'สิ่งพิมพ์ ในประเทศ');

  const bulkOrdinaryPanel = document.getElementById('bulk-ordinary-panel');
  const prefixContainerGroup = document.getElementById('prefix-container-group');
  const bulkToggleGroup = document.getElementById('bulk-toggle-group');
  const weightGroup = document.getElementById('weight-group');
  const feeGroup = document.getElementById('fee-group');
  const singleTrackingGroup = document.getElementById('single-tracking-group');
  const bulkInputs = document.getElementById('bulk-inputs');
  const optionsGroup = document.querySelector('.options-group');
  const singleOnlyEls = document.querySelectorAll('.single-only');

  if (isOrdinary) {
      if (bulkOrdinaryPanel) bulkOrdinaryPanel.style.display = 'flex';
      if (prefixContainerGroup) prefixContainerGroup.style.display = 'none';
      if (bulkToggleGroup) bulkToggleGroup.style.display = 'none';
      if (singleTrackingGroup) singleTrackingGroup.style.display = 'none';
      if (bulkInputs) bulkInputs.style.display = 'none';
      singleOnlyEls.forEach(el => el.style.display = 'none');
      if (weightGroup) weightGroup.style.display = 'none';
      if (optionsGroup) optionsGroup.style.display = 'none';
      if (feeGroup) feeGroup.style.display = 'none';
  } else {
      if (bulkOrdinaryPanel) bulkOrdinaryPanel.style.display = 'none';
      if (prefixContainerGroup) prefixContainerGroup.style.display = 'flex';
      if (bulkToggleGroup) bulkToggleGroup.style.display = '';
      if (bulkToggle.checked) {
          if (singleTrackingGroup) singleTrackingGroup.style.display = 'none';
          if (bulkInputs) bulkInputs.style.display = 'block';
          singleOnlyEls.forEach(el => el.style.display = 'none');
      } else {
          if (singleTrackingGroup) singleTrackingGroup.style.display = 'block';
          if (bulkInputs) bulkInputs.style.display = 'none';
          singleOnlyEls.forEach(el => el.style.display = 'block');
      }
      if (weightGroup) weightGroup.style.display = '';
      if (optionsGroup) optionsGroup.style.display = '';
      if (feeGroup) feeGroup.style.display = '';
  }

  regTypeGroup.style.display = (activeSvc === 'REG') ? 'block' : 'none';
  emsDimGroup.style.display = (activeSvc === 'EMS' || activeSvc === 'EMS_SPECIAL') ? 'block' : 'none';
  
  // Control display of special options depending on the service tab
  if (optArRow) {
      optArRow.style.display = (activeSvc === 'EMS' || activeSvc === 'REG' || activeSvc === 'ECO' || activeSvc === 'PARCEL') ? 'flex' : 'none';
  }
  
  if (optInsuranceRow) {
      optInsuranceRow.style.display = (activeSvc === 'EMS') ? 'flex' : 'none';
  }
  
  if (optArTrackingRow) {
      optArTrackingRow.style.display = (activeSvc === 'REG') ? 'flex' : 'none';
  }

  // --- Dynamic Option Controls for Table Header and Batch Helper (v5.8.1) ---
  const headerArRow = document.getElementById('header-ar-row');
  const headerArTrackRow = document.getElementById('header-ar-track-row');
  const headerInsRow = document.getElementById('header-ins-row');
  
  if (headerArRow) {
      headerArRow.style.display = (activeSvc === 'EMS' || activeSvc === 'REG' || activeSvc === 'ECO' || activeSvc === 'PARCEL') ? 'inline-block' : 'none';
  }
  if (headerArTrackRow) {
      headerArTrackRow.style.display = (activeSvc === 'REG') ? 'inline-block' : 'none';
  }
  if (headerInsRow) {
      headerInsRow.style.display = (activeSvc === 'EMS') ? 'inline-block' : 'none';
  }

  // Batch Helper Groups Visibility
  const batchArGroup = document.getElementById('batch-ar-group');
  const batchInsGroup = document.getElementById('batch-ins-group');
  
  if (batchArGroup) {
      batchArGroup.style.display = (activeSvc === 'CUSTOM') ? 'none' : 'block';
  }
  if (batchInsGroup) {
      batchInsGroup.style.display = (activeSvc === 'EMS') ? 'block' : 'none';
  }

  // Batch Helper AR Dropdown Content Update
  const batchArInput = document.getElementById('batch-ar-input');
  if (batchArInput) {
      if (activeSvc === 'REG') {
          batchArInput.innerHTML = `
              <option value="ar">เปิดใช้งาน ตอบรับ (AR) 3 บ.</option>
              <option value="ar-track">เปิดใช้งาน AR Track 8 บ.</option>
              <option value="false">ปิดการใช้งานตอบรับ</option>
          `;
      } else {
          const arPrice = activeSvc === 'EMS' ? '12 บ.' : '3 บ.';
          batchArInput.innerHTML = `
              <option value="ar">เปิดใช้งาน ตอบรับ (AR) ${arPrice}</option>
              <option value="false">ปิดการใช้งานตอบรับ</option>
          `;
      }
  }
  
  const destinationVal = normalizeDestinationText(destInput.value || '');
  const destinationZip = destinationVal.match(/\d{5}/);
  const zip = destinationZip ? destinationZip[0] : null;
  const badge = document.getElementById('remote-status-badge');
  
  // Track zip changes to reset manual override
  const group = zip ? REMOTE_AREAS[zip] : null;
  const homeGroup = settings.homeZip ? REMOTE_AREAS[settings.homeZip] : null;
  const isRemoteAreaZip = !!group;
  const sameGroup = group && homeGroup && group === homeGroup;

  const remoteStatusBadge = document.getElementById('remote-status-badge');
  const remoteCheckContainer = document.getElementById('remote-check-container');
  const remoteLabelHint = document.getElementById('remote-label-hint');
  
  if (zip !== window.lastZipForRemote || !window.isManualRemoteOverride) {
      if (zip !== window.lastZipForRemote) {
          window.isManualRemoteOverride = false;
          window.lastZipForRemote = zip;
      }
      
      // Auto-set if it's a remote area and NOT same group
      if (isRemoteAreaZip && !sameGroup) {
          const isIsland = PARTIAL_REMOTE_ZIPS.includes(zip);
          if (isIsland && ((activeSvc === 'EMS' && settings.excludeIslandEMS) || (activeSvc === 'ECO' && settings.excludeIslandEco))) {
              optRemote.checked = false;
          } else {
              optRemote.checked = true;
          }
      } else {
          optRemote.checked = false;
      }
  }

  if (isRemoteAreaZip && !sameGroup) {
      if (PARTIAL_REMOTE_ZIPS.includes(zip)) {
          // Partial remote (Island potential) -> Show checkbox (Auto-checked) and hide badge to avoid redundancy
          remoteCheckContainer.classList.remove('hidden');
          remoteLabelHint.textContent = '(เฉพาะพื้นที่ - ติ๊กออกหากไม่ใช่เกาะ)';
          remoteStatusBadge.classList.add('hidden');
      } else {
          // Clear remote area -> Hide checkbox, show badge instead
          remoteCheckContainer.classList.add('hidden');
          remoteStatusBadge.classList.remove('hidden');
          remoteStatusBadge.querySelector('.badge-text').textContent = getSpecialAreaBadgeText(activeSvc, zip, { isLarge: false });
      }
      
      // Secondary check: if it's partial and user unchecked it, badge should definitely be hidden
      if (!optRemote.checked) {
          remoteStatusBadge.classList.add('hidden');
      }
  } else {
      remoteCheckContainer.classList.add('hidden');
      remoteStatusBadge.classList.add('hidden');
  }

  // Fuel Surcharge Note
  const fuelBadge = document.getElementById('fuel-surcharge-badge');
  if (settings.fuelSurcharge && (activeSvc === 'EMS' || activeSvc === 'ECO')) {
      fuelBadge.classList.remove('hidden');
  } else {
      fuelBadge.classList.add('hidden');
  }

  // Insurance detail depends on both EMS tab and checkbox
  const isInsActive = optInsurance.checked && activeSvc === 'EMS';
  const insDetail = document.getElementById('insurance-detail');
  insDetail.style.display = isInsActive ? 'flex' : 'none';
  
  if (isInsActive) {
      const insV = parseFloat(insuranceVal.value) || 0;
      const insWarn = document.getElementById('ins-warn');
      
      if (insuranceVal.value !== '' && (insV < 2100 || insV > 50000)) {
          insuranceVal.style.borderColor = '#ef4444';
          insuranceVal.style.backgroundColor = '#fef2f2';
          if (insWarn) insWarn.style.display = 'block';
      } else {
          insuranceVal.style.borderColor = '#cbd5e1';
          insuranceVal.style.backgroundColor = 'white';
          if (insWarn) insWarn.style.display = 'none';
      }
  }

  let isLarge = false;
  let volWeight = 0;
  let useVolWeight = false;
  let calcWeight = w;

  if (activeSvc === 'EMS') {
      const wDim = parseFloat(dimW.value) || 0;
      const lDim = parseFloat(dimL.value) || 0;
      const hDim = parseFloat(dimH.value) || 0;
      const total = wDim + lDim + hDim;
      const maxSide = Math.max(wDim, lDim, hDim);
      
      // Large item logic: side > 60cm or sum > 120cm
      if (maxSide > 60 || total > 120) isLarge = true;
      jumboBadge.style.display = isLarge ? 'block' : 'none';

      // Volumetric weight calculation (W * L * H / 6 in grams)
      volWeight = Math.ceil((wDim * lDim * hDim) / 6);
      if (volWeight > w && volWeight > 0) {
          useVolWeight = true;
          calcWeight = volWeight;
          if (volumetricWeightStatus) volumetricWeightStatus.style.display = 'block';
      } else {
          if (volumetricWeightStatus) volumetricWeightStatus.style.display = 'none';
      }
      
      const volWarnBadge = document.getElementById('vol-warn-badge');
      if (volWarnBadge) {
          // Warning for both Actual weight and Volumetric weight exceeding 30kg
          volWarnBadge.style.display = (w > 30000 || volWeight > 30000) ? 'block' : 'none';
      }
      
      const dimLimitBadge = document.getElementById('dim-limit-badge');
      if (dimLimitBadge) {
          dimLimitBadge.style.display = (total > 240) ? 'block' : 'none';
      }
  } else {
      if (volumetricWeightStatus) volumetricWeightStatus.style.display = 'none';
  }

  if (activeSvc !== 'CUSTOM') {
      const base = calculateBaseFee(activeSvc, calcWeight, { 
        ar: optAR.checked, 
        arTracking: optArTracking.checked,
        insurance: optInsurance.checked, 
        insuranceVal: parseFloat(insuranceVal.value) || 0,
        regType: regTypeInput.value,
        isLarge: isLarge
      });
      let total = base;
      if (optRemote.checked) total += getSpecialAreaSurcharge(activeSvc, zip, { isRemote: true, isLarge });
      
      if (settings.fuelSurcharge && (activeSvc === 'EMS' || activeSvc === 'ECO')) {
          total += 3;
      }

      // Rule: If weight is 0 and it's not CUSTOM, fee is empty
      if (w === 0 && activeSvc !== 'CUSTOM') {
          feeInput.value = '';
          feeInput.style.color = '#888';
          const fallbacks = { 'EMS': '32', 'REG': '18', 'PARCEL': '25', 'ECO': '20' };
          feeInput.placeholder = fallbacks[activeSvc] || '0';
      } else {
          feeInput.value = total;
          feeInput.style.color = 'inherit';
      }
  }

  // Toggle Special EMS Badge (hidden when jumbo/isLarge)
  if (specialEmsBadge && specialEmsPkgName) {
      if (activeSvc === 'EMS' && isSpecialEmsActive() && w > 0 && !isLarge) {
          specialEmsBadge.style.display = 'block';
          specialEmsPkgName.textContent = settings.specialEmsPackage || 'A12';
      } else {
          specialEmsBadge.style.display = 'none';
      }
  }

  let isWeightOverLimit = false;
  if (activeSvc === 'REG' && calcWeight > 2000) {
      isWeightOverLimit = true;
  } else if (activeSvc === 'ECO' && calcWeight > 10000) {
      isWeightOverLimit = true;
  } else if (activeSvc === 'PARCEL' && calcWeight > 20000) {
      isWeightOverLimit = true;
  } else if (activeSvc === 'EMS' && calcWeight > 30000) {
      isWeightOverLimit = true;
  } else if (activeSvc === 'CUSTOM' && calcWeight > 30000) {
      isWeightOverLimit = true;
  }

  if (isWeightOverLimit && w > 0) {
      weightInput.style.borderColor = '#ef4444';
      weightInput.style.backgroundColor = '#fef2f2';
  } else {
      weightInput.style.borderColor = '';
      weightInput.style.backgroundColor = '';
  }
}

function syncBatchInputs(source) {
    const inputEl = (bulkToggle && bulkToggle.checked) ? num8StartInput : digitsInput;
    let startStr = inputEl.value.replace(/\D/g, '');
    if (currentServiceTab === 'CUSTOM') startStr = inputEl.value;
    
    const startNum = parseInt(startStr);
    if (isNaN(startNum)) return;

    if (source === 'end') {
        let endStr = digitsEndInput.value.replace(/\D/g, '');
        if (currentServiceTab === 'CUSTOM') endStr = digitsEndInput.value;
        const endNum = parseInt(endStr);
        if (!isNaN(endNum) && endNum >= startNum) {
            batchCountInput.value = endNum - startNum + 1;
        }
    } else if (source === 'count') {
        let count = parseInt(batchCountInput.value);
        if (isNaN(count) || count < 1) {
            count = 1;
            batchCountInput.value = 1; // Sync UI to prevent showing 0 or empty
        }
        
        if (currentServiceTab === 'CUSTOM') {
             const match = inputEl.value.match(/(\d+)$/);
             if (match) {
                 const numLen = match[1].length;
                 const baseStr = inputEl.value.substring(0, match.index);
                 const endN = parseInt(match[1]) + count - 1;
                 digitsEndInput.value = baseStr + endN.toString().padStart(numLen, '0');
             } else {
                 digitsEndInput.value = inputEl.value; 
             }
        } else {
             digitsEndInput.value = (startNum + count - 1).toString().padStart(8, '0');
        }
    }
}

function generateShipmentNote(s) {
    const notes = [];
    const hasAR = s.options?.ar || s.options?.arTracking;
    const hasInsurance = s.options?.insurance && (s.serviceType !== 'EMS' || (parseFloat(s.options.insuranceVal) || 0) >= 2100);
    
    // AR/AR Track logic: show last 4 digits + space + check digit instead of text, 
    // but if both AR and Insurance are present, use compact 'AR' to save print space
    if (hasAR) {
        if (hasInsurance) {
            notes.push("AR");
        } else {
            const track = s.trackingFormatted || '';
            const match = track.replace(/\s+/g, '').match(/(\d{4})(\d)TH$/);
            if (match) {
                notes.push(`${match[1]} ${match[2]}`);
            } else {
                notes.push("AR");
            }
        }
    }

    if (hasInsurance) notes.push(`🛡️ ${(parseFloat(s.options.insuranceVal)||0).toLocaleString()}`);
    if (s.serviceType === 'REG') {
        if (s.options?.regType === 'BOX') notes.push("หีบห่อ");
    }
    if (s.options?.isSpecialEms) {
        notes.push(`✨ ${s.options.specialEmsPackage || 'A12'}`);
    }
    return notes.join(", ");
}
function generateLogoHtml(show = true) {
    if (!settings.logo || !show) return '';
    let align = 'flex-start';
    if (settings.logoAlign === 'center') align = 'center';
    if (settings.logoAlign === 'right') align = 'flex-end';
    
    return `
        <div style="position: absolute; top: 2mm; left: 10mm; right: 10mm; display: flex; justify-content: ${align}; z-index: 100;">
            <img src="${settings.logo}" style="width: ${settings.logoWidth}px; max-height: 8mm; object-fit: contain;">
        </div>
    `;
}

function generateMeterLineHtml() {
    if (settings.paymentType !== 'เครื่องประทับไปรษณียากร') return '';
    return `
        <div style="margin-top: 2mm; border-top: 1px dashed #ccc; padding-top: 1mm; font-size: 10pt; display: flex; justify-content: space-between;">
            <div>เลขเครื่องประทับ: <b>${settings.license || ''}</b></div>
            <div style="display: flex; gap: 10mm;">
                <span>แถวบน (คงเหลือ): <b>${(settings.meterDescending || 0).toLocaleString()}</b> บาท</span>
                <span>แถวล่าง (ใช้ไป): <b>${(settings.meterAscending || 0).toLocaleString()}</b> บาท</span>
            </div>
        </div>
    `;
}

// --- PRINTING LOGIC ---
function getFormattedPhoneForPrint(settings) {
    if (!settings) return '......................................';
    const paymentType = settings.paymentType || 'เงินสด';
    const mobile = (settings.mobilePhone || (settings.phone && !settings.phone.includes('ต่อ') ? settings.phone : '')).trim();

    // If mobile phone exists, prioritize and return ONLY mobile phone
    if (mobile) return mobile;

    // If mobile phone does not exist, check and return the office phone
    if (paymentType === 'เงินเชื่อ' && settings.creditUseOffice && settings.creditOfficePhone) {
        return settings.creditOfficePhone.trim() + (settings.creditOfficeExt ? ` ต่อ ${settings.creditOfficeExt.trim()}` : '');
    } else if (paymentType === 'เครื่องประทับไปรษณียากร' && settings.meterUseOffice && settings.meterOfficePhone) {
        return settings.meterOfficePhone.trim() + (settings.meterOfficeExt ? ` ต่อ ${settings.meterOfficeExt.trim()}` : '');
    }
    
    return settings.phone || '......................................';
}

async function computeCarryForwardForCurrentBatch(currentItems, excludeArchiveId = null) {
    let targetMonth = new Date().toISOString().substring(0, 7);
    let cutoffTime = Infinity;
    if (excludeArchiveId) {
        const oldArc = await loadArchive(excludeArchiveId);
        if (oldArc && oldArc.date) {
            targetMonth = oldArc.date.substring(0, 7);
            cutoffTime = new Date(oldArc.date).getTime();
        }
    }
    const monthArchives = await loadArchivesByMonth(targetMonth);
    const priorArchives = monthArchives.filter(a => {
        if (a.isBackup) return false;
        if (excludeArchiveId && a.id === excludeArchiveId) return false;
        const t = new Date(a.date).getTime();
        return t < cutoffTime;
    });
    const priorTotal = priorArchives.reduce((sum, a) => {
        const batchFee = (a.items || []).reduce((s, it) => s + (parseFloat(it.fee) || 0), 0);
        return sum + batchFee;
    }, 0);
    const initial = parseFloat(settings.carryForwardInitial) || 0;
    const broughtForward = initial + priorTotal;
    const currentDeposit = currentItems.reduce((sum, it) => sum + (parseFloat(it.fee) || 0), 0);
    const carriedForward = broughtForward + currentDeposit;
    return { broughtForward, currentDeposit, carriedForward, totalCount: currentItems.length };
}

function formatAccountingAmount(val) {
    const num = parseFloat(val) || 0;
    const hasDecimals = Math.abs(num - Math.round(num)) > 0.0001;
    return num.toLocaleString('th-TH', hasDecimals
        ? { minimumFractionDigits: 2, maximumFractionDigits: 2 }
        : { minimumFractionDigits: 0, maximumFractionDigits: 0 }
    );
}

function renderCarryForwardAccountingBox(cfInfo, { showCount = true } = {}) {
    if (!cfInfo) return '';
    return `
        <div style="margin-top: 8px; margin-bottom: 6px; display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; page-break-inside: avoid;">
            <div style="font-size: 9.5pt; color: #334155; font-weight: 600;">
                ${showCount ? `จำนวนรวมชุดนี้: ${(cfInfo.totalCount || 0).toLocaleString()} ชิ้น` : ''}
            </div>
            <table style="width: 260px !important; flex: none; border-collapse: collapse; font-size: 9pt; color: #1e293b; border: 1px solid #cbd5e1; background: #fafafa;">
                <tr>
                    <td style="padding: 3px 10px; color: #475569; border-bottom: 1px solid #e2e8f0; text-align: left;">ยอดยกมา</td>
                    <td style="padding: 3px 10px; text-align: right; font-variant-numeric: tabular-nums; font-weight: 600; border-bottom: 1px solid #e2e8f0; white-space: nowrap;">${formatAccountingAmount(cfInfo.broughtForward)} บาท</td>
                </tr>
                <tr>
                    <td style="padding: 3px 10px; color: #475569; border-bottom: 1px solid #cbd5e1; text-align: left;">ฝากส่งครั้งนี้</td>
                    <td style="padding: 3px 10px; text-align: right; font-variant-numeric: tabular-nums; font-weight: 600; border-bottom: 1px solid #cbd5e1; white-space: nowrap;">${formatAccountingAmount(cfInfo.currentDeposit)} บาท</td>
                </tr>
                <tr style="background: #f1f5f9;">
                    <td style="padding: 4px 10px; font-weight: 700; color: #0f172a; text-align: left;">ยอดรวมยกไป</td>
                    <td style="padding: 4px 10px; text-align: right; font-variant-numeric: tabular-nums; font-weight: 800; color: #0f172a; border-bottom: 3px double #0f172a; white-space: nowrap;">${formatAccountingAmount(cfInfo.carriedForward)} บาท</td>
                </tr>
            </table>
        </div>
    `;
}

function generatePrintPages(itemsToPrint, titleSuffix = "", copies = 1, carryForwardInfo = null) {
    const ITEMS_PER_PAGE = parseInt(settings.itemsPerPage, 10) || 25;
    const rowStyleMap = {
        20: { rowH: '28px',   fontSize: '11.5pt', noteFont: '8.5pt', sigTop: '15px', sigGap: '28px' },
        25: { rowH: '24px',   fontSize: '11pt',   noteFont: '8pt',   sigTop: '15px', sigGap: '28px' },
        30: { rowH: '20px',   fontSize: '10pt',   noteFont: '7.5pt', sigTop: '10px', sigGap: '24px' },
        35: { rowH: '16.2px', fontSize: '9.2pt',  noteFont: '7pt',   sigTop: '6px',  sigGap: '18px' }
    };
    const layoutCfg = rowStyleMap[ITEMS_PER_PAGE] || rowStyleMap[25];
    const totalPages = Math.ceil(itemsToPrint.length / ITEMS_PER_PAGE) || 1;
    let combinedHtml = '';

    // Pre-calculate decorations for all items to maintain consistency across pages
    let prevPrefixGlobal = null;
    let prevNumGlobal = null;
    let isIndentedGlobal = false;

    const itemsWithIndent = itemsToPrint.map(s => {
        const trackData = parseTracking(s.trackingFormatted);
        const isARTrack8 = (s.serviceType === 'REG' && s.options?.arTracking);
        
        if (trackData) {
            if (prevPrefixGlobal !== null) {
                let step = 1;
                if (s.serviceType === 'EMS' && s.options?.ar) step = 2;
                else if (s.serviceType === 'REG' && s.options?.arTracking) step = 2;

                if (trackData.prefix !== prevPrefixGlobal || trackData.num !== prevNumGlobal + step) {
                    isIndentedGlobal = !isIndentedGlobal;
                }
            }
            prevPrefixGlobal = trackData.prefix;
            prevNumGlobal = trackData.num;
        }
        
        const displayTracking = (!isIndentedGlobal) ? s.trackingFormatted : `<u>${s.trackingFormatted.substring(0, 2)}</u>${s.trackingFormatted.substring(2)}`;
        return { ...s, displayTracking };
    });
    
    const company = settings.company || '......................................';
    const phone = getFormattedPhoneForPrint(settings);
    const address = settings.address || '............................................................................';
    let licenseHeaderHtml = '';
    const paymentType = settings.paymentType || 'เงินสด';
    const postOffice = settings.postOffice || 'ไปรษณีย์กลาง 10501';

    const showPostFam = settings.showPostFamily !== false;
    if (paymentType === 'เงินสด') {
        const thp = settings.cashThp ? settings.cashThp.trim().toUpperCase() : '';
        const name = settings.cashMemberName ? settings.cashMemberName.trim() : '';
        licenseHeaderHtml = `<span style="font-weight: bold; font-size: 11.5pt;">${postOffice}</span>${(showPostFam && thp) ? ` &nbsp;|&nbsp; สมาชิก Post Family: <b>${thp}</b>${name ? ` (<b>${name}</b>)` : ''}` : ''}`;
    } else if (paymentType === 'เงินเชื่อ') {
        const lic = settings.creditLicense ? settings.creditLicense.trim() : 'พ. ...... / 2569';
        const thp = settings.creditThp ? settings.creditThp.trim().toUpperCase() : '';
        const name = settings.creditMemberName ? settings.creditMemberName.trim() : '';
        licenseHeaderHtml = `<span style="font-weight: bold; font-size: 11.5pt;">${postOffice}</span> &nbsp;|&nbsp; ใบอนุญาตพิเศษที่ <b>${lic}</b>${(showPostFam && thp) ? ` &nbsp;|&nbsp; THP: <b>${thp}</b>${name ? ` (<b>${name}</b>)` : ''}` : ''}`;
    } else if (paymentType === 'เครื่องประทับไปรษณียากร') {
        const lic = settings.meterLicense ? settings.meterLicense.trim() : 'พ. ...... / 2569';
        const num = settings.meterNumber ? settings.meterNumber.trim().toUpperCase() : '............';
        licenseHeaderHtml = `<span style="font-weight: bold; font-size: 11.5pt;">${postOffice}</span> &nbsp;|&nbsp; ใบอนุญาตที่ <b>${lic}</b> &nbsp;|&nbsp; เลขหมายอนุญาต: <b>${num}</b>`;
    }
    
    let printDate = settings.date ? settings.date.trim() : '';
    if (!printDate) {
        const d = new Date();
        const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
        printDate = `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear() + 543}`;
    }
    const printSession = settings.session ? settings.session.trim() : '...........';
    
    for (let p = 0; p < totalPages; p++) {
        const pageItems = itemsWithIndent.slice(p * ITEMS_PER_PAGE, (p + 1) * ITEMS_PER_PAGE);
        let rowsHtml = '';
        
        for (let i = 0; i < ITEMS_PER_PAGE; i++) {
            if (i < pageItems.length) {
                const s = pageItems[i];
                
                const displayRecipient = s.recipient || '';
                const displayDestination = highlightPostcode(s.destination, s.options?.isRemote);
                const isWeightEmpty = !s.weight || s.weight == 0;
                
                // Hide weight based on settings (v7.5.7)
                const hideWeightList = settings.hideWeightServices || ['ORD', 'PRINTED'];
                const shouldHideWeight = hideWeightList.includes(s.serviceType);
                const displayWeight = (isWeightEmpty || shouldHideWeight) ? '' : parseFloat(s.weight).toLocaleString();
                const displayFee = (isWeightEmpty && !s.isOrdinaryBulk) ? '' : (parseFloat(s.fee) || 0).toLocaleString();
                const trackingCellContent = s.isOrdinaryBulk 
                    ? `(${(parseInt(s.quantity) || 1).toLocaleString()} ฉบับ)` 
                    : s.displayTracking;
                
                const isVolWeight = s.options?.useVolWeight && s.options?.dimensions;
                const weightStyle = isVolWeight ? 'font-weight: bold;' : '';
                
                rowsHtml += `
                    <tr style="height: ${layoutCfg.rowH};">
                        <td style="padding: 1px 4px; text-align: center;">${p * ITEMS_PER_PAGE + i + 1}</td>
                        <td style="text-align: left; padding: 1px 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${displayRecipient}</td>
                        <td style="text-align: left; padding: 1px 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${displayDestination}</td>
                        <td style="padding: 1px 4px; text-align: left; font-weight: bold; white-space: nowrap;">${trackingCellContent}</td>
                        <td style="padding: 1px 4px; text-align: center; white-space: nowrap; ${weightStyle}">${displayWeight}</td>
                        <td style="padding: 1px 4px; text-align: center; white-space: nowrap;">${displayFee}</td>
                        <td style="padding: 1px 4px; font-size: ${layoutCfg.noteFont}; text-align: center; white-space: nowrap;">${generateShipmentNote(s)}</td>
                    </tr>
                `;
            } else {
                rowsHtml += `<tr style="height: ${layoutCfg.rowH};"><td style="padding: 1px 4px; text-align: center;">&nbsp;</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>`;
            }
        }
        
        const pageTotalItems = pageItems.reduce((sum, item) => sum + (item.isOrdinaryBulk ? (parseInt(item.quantity) || 1) : 1), 0);
        const pageTotalFee = pageItems.reduce((sum, item) => sum + ((!item.weight || item.weight == 0) && !item.isOrdinaryBulk ? 0 : (parseFloat(item.fee) || 0)), 0);
        const grandTotalItems = itemsToPrint.reduce((sum, item) => sum + (item.isOrdinaryBulk ? (parseInt(item.quantity) || 1) : 1), 0);
        const grandTotalFee = itemsToPrint.reduce((sum, item) => sum + ((!item.weight || item.weight == 0) && !item.isOrdinaryBulk ? 0 : (parseFloat(item.fee) || 0)), 0);

        const pageHtml = `
            <div class="print-page">
                ${generateLogoHtml(true)}
                <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-top: 4mm; margin-bottom: 4px;">
                    <div style="line-height: 1.5;">
                        <div style="font-size: 11pt;">บริษัท <b>${company}</b></div>
                        <div style="font-size: 11pt;">โทรศัพท์ <b>${phone}</b></div>
                    </div>
                    <div style="text-align: right;">
                        <h2 style="margin: 0; font-size: 14pt;">ใบนำส่งสิ่งของทางไปรษณีย์ โดยชำระค่าบริการเป็น${settings.paymentType || 'เงินสด'}</h2>
                        ${titleSuffix ? `<div style="font-size: 12pt; font-weight: bold;">(${titleSuffix})</div>` : ''}
                        <div style="font-size: 11pt; margin-top: 5px;">วันที่ <b>${printDate}</b> ฝากส่งครั้งที่ <b>${printSession}</b> ใบที่ <b>${p + 1} / ${totalPages}</b></div>
                        <div style="font-size: 11pt;">${licenseHeaderHtml}</div>
                    </div>
                </div>
                <div style="margin-bottom: 2px;">
                    <table style="width: 100%; border-collapse: collapse; text-align: center; font-size: ${layoutCfg.fontSize}; table-layout: fixed;" border="1">
                        <thead style="background: #f0f0f0;">
                            <tr>
                                <th style="padding: 6px; width: 40px; text-align: center;">ลำดับ</th>
                                <th style="padding: 6px; width: auto; text-align: center;">ผู้รับ</th>
                                <th style="padding: 6px; width: 100px; text-align: center;">ปลายทาง</th>
                                <th style="padding: 6px; width: 160px; text-align: center;">เลขที่สิ่งของ 13 หลัก</th>
                                <th style="padding: 6px; width: 70px; text-align: center;">น้ำหนัก<br>(กรัม)</th>
                                <th style="padding: 6px; width: 80px; text-align: center;">ค่าบริการ<br>(บาท)</th>
                                <th style="padding: 6px; width: 100px; text-align: center;">หมายเหตุ</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${rowsHtml}
                            ${totalPages > 1 ? `
                            <tr style="background: #fafafa; font-weight: bold;">
                                <td colspan="3" style="padding: 4px; text-align: right;">รวมหน้านี้</td>
                                <td style="padding: 4px;">${pageTotalItems} ชิ้น</td>
                                <td colspan="1"></td>
                                <td style="padding: 4px;">${pageTotalFee > 0 ? pageTotalFee.toLocaleString() + ' บาท' : ''}</td>
                                <td></td>
                            </tr>
                            ` : ''}
                            ${(p === totalPages - 1) ? `
                            <tr style="background: #f8fafc; font-weight: bold; border-top: 2px solid #000; font-size: 12pt;">
                                <td colspan="3" style="padding: 4px; text-align: right;">รวมทั้งสิ้น</td>
                                <td style="padding: 4px;">${grandTotalItems} ชิ้น</td>
                                <td colspan="1"></td>
                                <td style="padding: 4px; border-bottom: 3px double #000;">${grandTotalFee > 0 ? grandTotalFee.toLocaleString() + ' บาท' : ''}</td>
                                <td></td>
                            </tr>
                            ` : ''}
                        </tbody>
                    </table>
                </div>
                ${(() => {
                    if (!settings.showCarryForward || !carryForwardInfo) return '';
                    const cfPos = settings.carryForwardPosition || 'summary';
                    const shouldShowOnThisPage = (cfPos === 'first' && p === 0) || (cfPos === 'last' && p === totalPages - 1);
                    return shouldShowOnThisPage ? renderCarryForwardAccountingBox(carryForwardInfo, { showCount: true }) : '';
                })()}
                <div style="display: flex; justify-content: space-between; margin-top: ${layoutCfg.sigTop}; font-size: 9pt; page-break-inside: avoid;">
                    <div style="width: 32%; text-align: center; border: 1px solid #cbd5e1; padding: 4px; border-radius: 4px;">
                        <div style="font-weight: bold; margin-bottom: ${layoutCfg.sigGap};">รับผิดชอบฝากส่ง</div>
                        <div style="margin-bottom: 3px;">.........................................</div>
                        <div>( ${settings.showSignatureNames ? (settings.responsibleName || '..............................') : '..............................'} )</div>
                    </div>
                    <div style="width: 32%; text-align: center; border: 1px solid #cbd5e1; padding: 4px; border-radius: 4px;">
                        <div style="font-weight: bold; margin-bottom: ${layoutCfg.sigGap};">ผู้นำส่ง</div>
                        <div style="margin-bottom: 3px;">.........................................</div>
                        <div>( ${settings.senderName || '..............................'} )</div>
                    </div>
                    <div style="width: 32%; text-align: center; border: 1px solid #cbd5e1; padding: 4px; border-radius: 4px;">
                        <div style="font-weight: bold; margin-bottom: ${layoutCfg.sigGap};">เจ้าหน้าที่รับฝาก</div>
                        <div style="margin-bottom: 3px;">.........................................</div>
                        <div style="font-weight: bold; font-size: 10pt;">${(settings.postOffice && settings.postOffice.trim()) ? settings.postOffice : 'ไปรษณีย์กลาง 10501'}</div>
                    </div>
                </div>
                ${generateMeterLineHtml()}
            </div>
        `;
        for (let c = 0; c < copies; c++) {
            combinedHtml += pageHtml;
        }
    }
    return combinedHtml;
}


function generateSummarySheet(items, titleSuffix, copies = 1, carryForwardInfo = null) {
    const volWeightItems = items.filter(s => s.options?.dimensions && (s.options.dimensions.w || s.options.dimensions.l || s.options.dimensions.h));


    // v7.5.7: EMS items are split into domestic/international sub-groups in the summary table
    function _isIntlForGrouping(item) {
        const type = item.serviceType;
        const name = (item.customServiceName || '').toUpperCase();
        const trk = (item.trackingFormatted || '').replace(/\s+/g, '').toUpperCase();
        const dest = (item.destination || '').trim();
        if (type === 'EPACKET' || name.includes('EPACKET') || name.includes('EPK') || name.includes('WORLD') || name.includes('ระหว่างประเทศ') || name.includes('ต่างประเทศ') || name.includes('INT')) return true;
        if (trk.startsWith('L')) return true;
        
        // Explicit domestic bypasses for bulk/common terms
        if (name.includes('ในประเทศ') || name.includes('DOMESTIC') || name.includes('LOCAL')) return false;
        if (dest.includes('กรุงเทพ') || dest.includes('ปริมณฑล') || dest.includes('ต่างจังหวัด') || dest.includes('ประเทศไทย') || dest.includes('BKK') || dest.includes('UPC')) return false;

        const hasThaiPostcode = /\d{5}/.test(dest);
        if (!hasThaiPostcode && dest.length > 0) return true;
        return false;
    }

    const groups = {};
    items.forEach(item => {
        let svc = item.customServiceName || item.serviceType;
        // Split EMS into domestic/international
        if (item.serviceType === 'EMS' || (item.serviceType === 'CUSTOM' && (item.customServiceName || '').toUpperCase().includes('EMS'))) {
            svc = _isIntlForGrouping(item) ? 'EMS ต่างประเทศ' : 'EMS ในประเทศ';
        }
        if (!groups[svc]) groups[svc] = [];
        groups[svc].push(item);
    });

    let rangeRows = '';
    let totalItemsTrackingOnly = 0;
    let totalItemsAll = items.reduce((sum, s) => sum + (s.isOrdinaryBulk ? (parseInt(s.quantity) || 1) : 1), 0);
    let totalFee = 0;
    const priceMap = {};
    let qrRanges = [];
    let rangeRowsCount = 0;

    for (const [svc, svcItems] of Object.entries(groups)) {
        // Group consecutive items within this service
        const sorted = [...svcItems].sort((a, b) => a.trackingFormatted.localeCompare(b.trackingFormatted));
        const ranges = [];
        if (sorted.length > 0) {
            let currentRange = { start: sorted[0], end: sorted[0], count: 1 };
            for (let i = 1; i < sorted.length; i++) {
                const prev = parseTracking(sorted[i-1].trackingFormatted);
                const curr = parseTracking(sorted[i].trackingFormatted);
                
                // Support both +1 (normal) and +2 (AR tracking, which leaves every other number for the return card)
                const isSequential = prev && curr && prev.prefix === curr.prefix && (curr.num === prev.num + 1 || curr.num === prev.num + 2);
                
                if (isSequential) {
                    currentRange.end = sorted[i];
                    currentRange.count++;
                } else {
                    ranges.push(currentRange);
                    currentRange = { start: sorted[i], end: sorted[i], count: 1 };
                }
            }
            ranges.push(currentRange);
        }

        // Compact: 1 row per service — shows first→last tracking and total count
        // If items span multiple non-consecutive ranges, note the number of 'ชุด'
        const totalSvcItems = svcItems.reduce((sum, s) => sum + (s.isOrdinaryBulk ? (parseInt(s.quantity) || 1) : 1), 0);
        const firstSortedItem = sorted[0];
        const lastSortedItem = sorted[sorted.length - 1];
        const compactStart = firstSortedItem.isOrdinaryBulk ? '-' : firstSortedItem.trackingFormatted;
        const compactEnd = lastSortedItem.isOrdinaryBulk ? '-' : lastSortedItem.trackingFormatted;
        const rangeNote = ranges.length > 1 ? ` <span style="font-size: 8pt; color: #555; font-weight: normal;">(${ranges.length} ชุด)</span>` : '';
        
        // กรอบที่ 1 ข้างบน ไว้แสดง ชุดเลขที่ ที่ใช้ ดังนั้น บริการ ที่ไม่มีเลขที่ จะไม่มี ข้อมูลในนี้
        const hasTracking = firstSortedItem && !firstSortedItem.isOrdinaryBulk && compactStart !== '-' && compactStart !== '';
        if (hasTracking) {
            rangeRowsCount++;
            
            // Format service name to ASCII/English for QR code compatibility
            let qrSvcName = svc;
            if (svc.includes('ในประเทศ')) qrSvcName = svc.replace('ในประเทศ', '(DOM)');
            if (svc.includes('ต่างประเทศ')) qrSvcName = svc.replace('ต่างประเทศ', '(INTL)');
            qrSvcName = qrSvcName.replace('จดหมายธรรมดา', 'ORD')
                                 .replace('สิ่งตีพิมพ์', 'PRINTED')
                                 .replace('ลงทะเบียน', 'REG')
                                 .replace('พัสดุไปรษณีย์', 'PARCEL')
                                 .replace('อื่น ๆ', 'OTHERS');
            qrSvcName = qrSvcName.replace(/[^\x20-\x7E]/g, '').trim() || svc;

            qrRanges.push(`- ${qrSvcName}: ${compactStart}-${compactEnd} (${totalSvcItems})`);

            rangeRows += `
                <tr>
                    <td style="padding: 8px;">${svc}</td>
                    <td style="padding: 8px; font-size: 10.5pt;">${compactStart}</td>
                    <td style="padding: 8px; font-size: 10.5pt;">${compactEnd}</td>
                    <td style="padding: 8px; text-align: left;">${totalSvcItems} ชิ้น${rangeNote}</td>
                    <td style="padding: 8px;"></td>
                </tr>
            `;
            totalItemsTrackingOnly += totalSvcItems;
        }

        svcItems.forEach(s => {
            const f = parseFloat(s.fee) || 0;
            totalFee += f;
            const hasAR = s.options?.ar || s.options?.arTracking;
            if (!s.isOrdinaryBulk) {
                if (f > 0) {
                    const key = `@ ${f.toLocaleString()}${hasAR ? ' (AR)' : ''}`;
                    priceMap[key] = (priceMap[key] || 0) + 1;
                }
            }
        });
    }

    let priceBreakdownHtml = '';
    const sortedPrices = Object.keys(priceMap).sort((a, b) => {
        const valA = parseFloat(a.replace(/[^\d.]/g, '')) || 0;
        const valB = parseFloat(b.replace(/[^\d.]/g, '')) || 0;
        return valA - valB;
    });
    for (const desc of sortedPrices) {
        priceBreakdownHtml += `<div style="margin-bottom: 4px;">- ${desc}: <b>${priceMap[desc]}</b> ชิ้น</div>`;
    }
    
    // Calculate Official Service Stats (v5.8.5)
    const summaryStats = {
        ordinary: { domestic: { count: 0, fee: 0 }, international: { count: 0, fee: 0 } },
        printed: { domestic: { count: 0, fee: 0 }, international: { count: 0, fee: 0 } },
        registered: { domestic: { count: 0, fee: 0 }, international: { count: 0, fee: 0 } },
        eco: { domestic: { count: 0, fee: 0 }, international: { count: 0, fee: 0 } },
        epacket: { domestic: { count: 0, fee: 0 }, international: { count: 0, fee: 0 } },
        parcel: { domestic: { count: 0, fee: 0 }, international: { count: 0, fee: 0 } },
        ems: { domestic: { count: 0, fee: 0 }, international: { count: 0, fee: 0 } },
        others: { domestic: { count: 0, fee: 0 }, international: { count: 0, fee: 0 } }
    };

    function isInternationalShipment(item) {
        const type = item.serviceType;
        const name = (item.customServiceName || '').toUpperCase();
        const trk = (item.trackingFormatted || '').replace(/\s+/g, '').toUpperCase();
        const dest = (item.destination || '').trim();
        
        // 1. If service type or custom name explicitly implies international
        if (type === 'EPACKET' || name.includes('EPACKET') || name.includes('EPK') || name.includes('WORLD') || name.includes('ระหว่างประเทศ') || name.includes('ต่างประเทศ') || name.includes('INT')) {
            return true;
        }
        
        // 2. ePacket is always international (starts with L)
        if (trk.startsWith('L')) {
            return true;
        }
        
        // 3. Explicit domestic bypasses for bulk/common terms
        if (name.includes('ในประเทศ') || name.includes('DOMESTIC') || name.includes('LOCAL')) {
            return false;
        }
        if (dest.includes('กรุงเทพ') || dest.includes('ปริมณฑล') || dest.includes('ต่างจังหวัด') || dest.includes('ประเทศไทย') || dest.includes('BKK') || dest.includes('UPC')) {
            return false;
        }
        
        // 4. If destination postcode does NOT have a 5-digit Thai postcode
        const hasThaiPostcode = /\d{5}/.test(dest);
        if (!hasThaiPostcode && dest.length > 0) {
            return true;
        }
        
        return false;
    }

    items.forEach(item => {
        const fee = parseFloat(item.fee) || 0;
        const type = item.serviceType;
        const name = (item.customServiceName || '').toUpperCase();
        const trk = (item.trackingFormatted || '').replace(/\s+/g, '').toUpperCase();
        const cnt = item.isOrdinaryBulk ? (parseInt(item.quantity) || 1) : 1;
        
        const isIntl = isInternationalShipment(item);
        const region = isIntl ? 'international' : 'domestic';
        
        // Categorize
        if (type === 'EMS' || name.includes('EMS')) {
            summaryStats.ems[region].count += cnt;
            summaryStats.ems[region].fee += fee;
        } else if (type === 'ECO' || name.includes('ECO') || name.includes('อีโค')) {
            summaryStats.eco[region].count += cnt;
            summaryStats.eco[region].fee += fee;
        } else if (type === 'EPACKET' || name.includes('EPACKET') || name.includes('EPK') || trk.startsWith('L')) {
            summaryStats.epacket.international.count += cnt;
            summaryStats.epacket.international.fee += fee;
        } else if (type === 'REG' || name.includes('REG') || name.includes('ลงทะเบียน') || trk.startsWith('R')) {
            summaryStats.registered[region].count += cnt;
            summaryStats.registered[region].fee += fee;
        } else if (type === 'PARCEL' || name.includes('PARCEL') || name.includes('พัสดุ') || trk.startsWith('P')) {
            summaryStats.parcel[region].count += cnt;
            summaryStats.parcel[region].fee += fee;
        } else if (type === 'PRINTED' || name.includes('PRINT') || name.includes('สิ่งตีพิมพ์') || name.includes('สิ่งพิมพ์')) {
            if (isIntl) {
                // For international, printed matter is counted as Ordinary International (ธรรมดา ต่างประเทศ)
                summaryStats.ordinary.international.count += cnt;
                summaryStats.ordinary.international.fee += fee;
            } else {
                summaryStats.printed.domestic.count += cnt;
                summaryStats.printed.domestic.fee += fee;
            }
        } else if (type === 'ORD' || type === 'CUSTOM' || name.includes('ORD') || name.includes('จดหมาย') || name.includes('ธรรมดา')) {
            summaryStats.ordinary[region].count += cnt;
            summaryStats.ordinary[region].fee += fee;
        } else {
            summaryStats.others[region].count += cnt;
            summaryStats.others[region].fee += fee;
        }
    });

    const valStr = (v) => v > 0 ? v.toLocaleString() : '';
    const feeStr = (f) => f > 0 ? f.toLocaleString() : '';

    // เสริมตรรกะ การรวมยอด ว่า ถ้า มีข้อมูล ค่าบริการไม่ครบที่รายการ ทุกบริการ
    let hasIncompleteFees = false;
    for (const cat of Object.values(summaryStats)) {
        if ((cat.domestic.count > 0 && cat.domestic.fee === 0) ||
            (cat.international.count > 0 && cat.international.fee === 0)) {
            hasIncompleteFees = true;
            break;
        }
    }

    const totalDomFeeStr = hasIncompleteFees ? '' : feeStr(
        summaryStats.ordinary.domestic.fee + 
        summaryStats.printed.domestic.fee + 
        summaryStats.registered.domestic.fee + 
        summaryStats.eco.domestic.fee + 
        summaryStats.parcel.domestic.fee + 
        summaryStats.ems.domestic.fee + 
        summaryStats.others.domestic.fee
    );
    
    const totalIntlFeeStr = hasIncompleteFees ? '' : feeStr(
        summaryStats.ordinary.international.fee + 
        summaryStats.registered.international.fee + 
        summaryStats.epacket.international.fee + 
        summaryStats.parcel.international.fee + 
        summaryStats.ems.international.fee + 
        summaryStats.others.international.fee
    );
    
    const totalAllFeeStr = hasIncompleteFees ? '' : (totalFee > 0 ? totalFee.toLocaleString() : '0');

    const company = settings.company || '......................................';
    const address = settings.address || '............................................................................';
    const phone = getFormattedPhoneForPrint(settings);
    let licenseSummaryHtml = '';
    const paymentType = settings.paymentType || 'เงินสด';
    const postOffice = settings.postOffice || 'ไปรษณีย์กลาง 10501';

    const showPostFamSum = settings.showPostFamily !== false;
    if (paymentType === 'เงินสด') {
        const thp = settings.cashThp ? settings.cashThp.trim().toUpperCase() : '';
        const name = settings.cashMemberName ? settings.cashMemberName.trim() : '';
        licenseSummaryHtml = `
            <span style="font-weight: bold; font-size: 12pt;">${postOffice}</span>
            ${(showPostFamSum && thp) ? `<span>สมาชิก Post Family: <b>${thp}</b></span>${name ? `<span>ชื่อสมาชิก: <b>${name}</b></span>` : ''}` : ''}
        `;
    } else if (paymentType === 'เงินเชื่อ') {
        const lic = settings.creditLicense ? settings.creditLicense.trim() : 'พ. ...... / 2569';
        const thp = settings.creditThp ? settings.creditThp.trim().toUpperCase() : '';
        const name = settings.creditMemberName ? settings.creditMemberName.trim() : '';
        licenseSummaryHtml = `
            <span style="font-weight: bold; font-size: 12pt;">${postOffice}</span>
            <span>ใบอนุญาตพิเศษที่ <b>${lic}</b></span>
            ${(showPostFamSum && thp) ? `<span>THP: <b>${thp}</b>${name ? ` (<b>${name}</b>)` : ''}</span>` : ''}
        `;
    } else if (paymentType === 'เครื่องประทับไปรษณียากร') {
        const lic = settings.meterLicense ? settings.meterLicense.trim() : 'พ. ...... / 2569';
        const num = settings.meterNumber ? settings.meterNumber.trim().toUpperCase() : '............';
        licenseSummaryHtml = `
            <span style="font-weight: bold; font-size: 12pt;">${postOffice}</span>
            <span>ใบอนุญาตที่ <b>${lic}</b></span>
            <span>เลขหมายอนุญาต: <b>${num}</b></span>
        `;
    }
    
    let printDate = settings.date ? settings.date.trim() : '';
    if (!printDate) {
        const d = new Date();
        const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
        printDate = `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear() + 543}`;
    }

    // QR Code generation removed as requested

    const tableRowsConfig = [
        {
            label: 'จดหมายธรรมดา',
            domCount: summaryStats.ordinary.domestic.count,
            domFee: summaryStats.ordinary.domestic.fee,
            intlCount: summaryStats.ordinary.international.count,
            intlFee: summaryStats.ordinary.international.fee,
            totalFee: summaryStats.ordinary.domestic.fee + summaryStats.ordinary.international.fee,
            hasIntl: true
        },
        {
            label: 'สิ่งตีพิมพ์',
            domCount: summaryStats.printed.domestic.count,
            domFee: summaryStats.printed.domestic.fee,
            intlCount: 0,
            intlFee: 0,
            totalFee: summaryStats.printed.domestic.fee,
            hasIntl: false
        },
        {
            label: 'ลงทะเบียน',
            domCount: summaryStats.registered.domestic.count,
            domFee: summaryStats.registered.domestic.fee,
            intlCount: summaryStats.registered.international.count,
            intlFee: summaryStats.registered.international.fee,
            totalFee: summaryStats.registered.domestic.fee + summaryStats.registered.international.fee,
            hasIntl: true
        },
        {
            label: 'eCo-Post',
            domCount: summaryStats.eco.domestic.count,
            domFee: summaryStats.eco.domestic.fee,
            intlCount: 0,
            intlFee: 0,
            totalFee: summaryStats.eco.domestic.fee,
            hasIntl: false,
            isEco: true
        },
        {
            label: 'ePacket',
            domCount: 0,
            domFee: 0,
            intlCount: summaryStats.epacket.international.count,
            intlFee: summaryStats.epacket.international.fee,
            totalFee: summaryStats.epacket.international.fee,
            hasIntl: true,
            isEPacket: true
        },
        {
            label: 'พัสดุไปรษณีย์',
            domCount: summaryStats.parcel.domestic.count,
            domFee: summaryStats.parcel.domestic.fee,
            intlCount: summaryStats.parcel.international.count,
            intlFee: summaryStats.parcel.international.fee,
            totalFee: summaryStats.parcel.domestic.fee + summaryStats.parcel.international.fee,
            hasIntl: true
        },
        {
            label: 'ไปรษณีย์ด่วนพิเศษ (EMS)',
            domCount: summaryStats.ems.domestic.count,
            domFee: summaryStats.ems.domestic.fee,
            intlCount: summaryStats.ems.international.count,
            intlFee: summaryStats.ems.international.fee,
            totalFee: summaryStats.ems.domestic.fee + summaryStats.ems.international.fee,
            hasIntl: true
        },
        {
            label: 'อื่น ๆ',
            domCount: summaryStats.others.domestic.count,
            domFee: summaryStats.others.domestic.fee,
            intlCount: summaryStats.others.international.count,
            intlFee: summaryStats.others.international.fee,
            totalFee: summaryStats.others.domestic.fee + summaryStats.others.international.fee,
            hasIntl: true
        }
    ];

    let classificationRowsHtml = '';
    tableRowsConfig.forEach(row => {
        if (row.domCount > 0 || row.intlCount > 0) {
            let cellsHtml = '';
            if (row.isEco) {
                cellsHtml = `
                    <td style="border: 1px solid black; font-size: 9.5pt; text-align: center; padding: 3px 4px;">${valStr(row.domCount)}</td>
                    <td style="border: 1px solid black; font-size: 9.5pt; text-align: center; padding: 3px 4px;">${feeStr(row.domFee)}</td>
                    <td colspan="2" style="border: 1px solid black; text-align: center; padding: 3px 4px; background: #f5f5f5; color: #aaa; font-size: 8pt;">-</td>
                `;
            } else if (row.isEPacket) {
                cellsHtml = `
                    <td colspan="2" style="border: 1px solid black; text-align: center; padding: 3px 4px; background: #f5f5f5; color: #aaa; font-size: 8pt;">-</td>
                    <td style="border: 1px solid black; font-size: 9.5pt; text-align: center; padding: 3px 4px;">${valStr(row.intlCount)}</td>
                    <td style="border: 1px solid black; font-size: 9.5pt; text-align: center; padding: 3px 4px;">${feeStr(row.intlFee)}</td>
                `;
            } else if (!row.hasIntl) {
                cellsHtml = `
                    <td style="border: 1px solid black; font-size: 9.5pt; text-align: center; padding: 3px 4px;">${valStr(row.domCount)}</td>
                    <td style="border: 1px solid black; font-size: 9.5pt; text-align: center; padding: 3px 4px;">${feeStr(row.domFee)}</td>
                    <td style="border: 1px solid black; text-align: center; padding: 3px 4px;"></td>
                    <td style="border: 1px solid black; text-align: center; padding: 3px 4px;"></td>
                `;
            } else {
                cellsHtml = `
                    <td style="border: 1px solid black; font-size: 9.5pt; text-align: center; padding: 3px 4px;">${valStr(row.domCount)}</td>
                    <td style="border: 1px solid black; font-size: 9.5pt; text-align: center; padding: 3px 4px;">${feeStr(row.domFee)}</td>
                    <td style="border: 1px solid black; font-size: 9.5pt; text-align: center; padding: 3px 4px;">${valStr(row.intlCount)}</td>
                    <td style="border: 1px solid black; font-size: 9.5pt; text-align: center; padding: 3px 4px;">${feeStr(row.intlFee)}</td>
                `;
            }
            classificationRowsHtml += `
                <tr>
                    <td style="padding: 2px 5px; text-align: left; border: 1px solid black;">${row.label}</td>
                    ${cellsHtml}
                    <td style="border: 1px solid black; font-weight: bold; font-size: 9.5pt; text-align: center; padding: 3px 4px;">${feeStr(row.totalFee)}</td>
                </tr>
            `;
        }
    });

    const singleSheetHtml = `
        <div class="print-page">
            ${generateLogoHtml()}
            <div style="margin-top: 10mm; text-align: center;">
                <h2 style="font-size: 16pt; margin-bottom: 5px;">ใบสรุปการฝากส่งไปรษณียภัณฑ์ชำระค่าฝากส่งเป็น${settings.paymentType || 'เงินสด'}</h2>
                <div style="color: #444; font-size: 14pt; font-weight: bold; margin-bottom: 15px;">หมวด: ${titleSuffix}</div>
            </div>
            <div style="display: flex; justify-content: space-between; margin-bottom: 20px; font-size: 12pt;">
                <div style="line-height: 1.5;">
                    <div style="font-size: 11pt;">บริษัท <b>${company}</b></div>
                    <div style="font-size: 11pt;">ที่อยู่ <b>${address}</b></div>
                    <div style="font-size: 11pt;">โทรศัพท์ <b>${phone}</b></div>
                </div>
                <div style="text-align: right; font-size: 11pt;">
                    <div style="margin-bottom: 4px;">วันที่ <b>${printDate}</b>${settings.session ? ` <span style="margin-left: 10px;">ฝากส่งครั้งที่ <b>${settings.session}</b></span>` : ''}</div>
                    <div style="display: flex; flex-direction: column; align-items: flex-end;">
                        ${licenseSummaryHtml}
                    </div>
                </div>
            </div>
            <table style="width: 100%; border-collapse: collapse; text-align: center; font-size: 11.5pt; margin-bottom: 15px;" border="1">
                <thead style="background: #f0f0f0;">
                    <tr>
                        <th style="padding: 8px;">บริการ</th>
                        <th style="padding: 8px;">เลขที่เริ่มต้น</th>
                        <th style="padding: 8px;">เลขที่สุดท้าย</th>
                        <th style="padding: 8px;">จำนวนชิ้น</th>
                        <th style="padding: 8px;">หมายเหตุ</th>
                    </tr>
                </thead>
                <tbody>
                    ${rangeRows}
                    <tr style="font-weight: bold;">
                        <th colspan="3" style="text-align: right; padding: 8px 15px;">รวมทั้งหมด</th>
                        <th style="padding: 8px; text-align: left;">${totalItemsTrackingOnly} ชิ้น</th>
                        <th style="padding: 8px;"></th>
                    </tr>
                </tbody>
            </table>
            <div style="display: flex; gap: 16px; font-size: 12pt; align-items: stretch;">
                ${priceBreakdownHtml !== '' ? `
                <div style="flex: 1.5;">
                    <div style="background: #fafafa; padding: 15px; border: 1px solid #ddd; border-radius: 8px; font-size: 11pt; height: 100%; box-sizing: border-box;">
                        <div style="margin-bottom: 8px;"><b>รายละเอียดชิ้นต่อราคา (อ้างอิง):</b></div>
                        ${priceBreakdownHtml}
                    </div>
                </div>
                ` : `<div style="flex: 1.5;"></div>`}

                <div style="flex: 1.5; display: flex; flex-direction: column; justify-content: flex-end; align-items: flex-end; box-sizing: border-box; text-align: right; height: 100%;">
                     ${hasIncompleteFees ? '' : `
                     <div style="font-size: 14pt; font-weight: bold; border-bottom: 2px solid #000; padding-bottom: 5px;">
                        ยอดรวมสุทธิ: ${totalFee > 0 ? totalFee.toLocaleString() : '0'} บาท
                     </div>
                     `}
                </div>
            </div>
            
            <!-- Official Service Classification Table (v7.5.7 — always shown) -->
            <div style="margin-top: 15px; margin-bottom: 15px; page-break-inside: avoid;">
                <table style="width: 100%; border-collapse: collapse; font-size: 8.5pt; text-align: center; font-family: 'Sarabun', sans-serif; border: 1.5px solid black;">
                    <thead>
                        <tr style="background: #f8fafc; font-weight: bold;">
                            <th rowspan="2" style="padding: 4px; width: 30%; text-align: left; border: 1.5px solid black; font-size: 9pt;">รายการ</th>
                            <th colspan="2" style="padding: 4px; width: 28%; border: 1.5px solid black; font-size: 9pt;">ในประเทศ</th>
                            <th colspan="2" style="padding: 4px; width: 28%; border: 1.5px solid black; font-size: 9pt;">ต่างประเทศ</th>
                            <th rowspan="2" style="padding: 4px; width: 14%; border: 1.5px solid black; font-size: 9pt;">รวมเงินทั้งสิ้น<br>(1) + (2)</th>
                        </tr>
                        <tr style="background: #f8fafc; font-weight: bold;">
                            <th style="padding: 4px; width: 10%; border: 1.5px solid black;">ชิ้น</th>
                            <th style="padding: 4px; width: 18%; border: 1.5px solid black;">เงิน (1)</th>
                            <th style="padding: 4px; width: 10%; border: 1.5px solid black;">ชิ้น</th>
                            <th style="padding: 4px; width: 18%; border: 1.5px solid black;">เงิน (2)</th>
                        </tr>
                    </thead>
                    <tbody style="text-align: center;">
                        ${classificationRowsHtml}
                        <tr style="background: #fafafa; font-weight: bold; font-size: 9.5pt;">
                            <td style="padding: 3px 5px; text-align: left; border: 1.5px solid black;">ยอดรวม</td>
                            <td style="border: 1.5px solid black; text-align: center; padding: 3px 4px;">${valStr(summaryStats.ordinary.domestic.count + summaryStats.printed.domestic.count + summaryStats.registered.domestic.count + summaryStats.eco.domestic.count + summaryStats.parcel.domestic.count + summaryStats.ems.domestic.count + summaryStats.others.domestic.count)}</td>
                            <td style="border: 1.5px solid black; text-align: center; padding: 3px 4px;">${totalDomFeeStr}</td>
                            <td style="border: 1.5px solid black; text-align: center; padding: 3px 4px;">${valStr(summaryStats.ordinary.international.count + summaryStats.registered.international.count + summaryStats.epacket.international.count + summaryStats.parcel.international.count + summaryStats.ems.international.count + summaryStats.others.international.count)}</td>
                            <td style="border: 1.5px solid black; text-align: center; padding: 3px 4px;">${totalIntlFeeStr}</td>
                            <td style="border: 1.5px solid black; text-align: center; padding: 3px 4px;">${totalAllFeeStr}</td>
                        </tr>
                    </tbody>
                </table>
            </div>
            ${(settings.showCarryForward && carryForwardInfo) ? renderCarryForwardAccountingBox(carryForwardInfo, { showCount: false }) : ''}
            
            ${paymentType === 'เครื่องประทับไปรษณียากร' ? `
            <div style="margin-top: 18px; margin-bottom: 18px; font-size: 11.5pt; border: 1.5px dashed #bbb; padding: 12px 20px; border-radius: 8px; background: #fafafa; display: flex; justify-content: center; gap: 40px; align-items: center; width: fit-content; margin-left: auto; margin-right: auto; page-break-inside: avoid;">
                <div>แถวบน (คงเหลือ): <b>${(settings.meterDescending || 0).toLocaleString()}</b> บาท</div>
                <div>แถวล่าง (ใช้ไป): <b>${(settings.meterAscending || 0).toLocaleString()}</b> บาท</div>
            </div>
            ` : ''}
            
            <div style="display: flex; justify-content: space-between; margin-top: auto; padding-top: 20px; font-size: 9pt; page-break-inside: avoid;">
                <div style="width: 32%; text-align: center; border: 1px solid #eee; padding: 4px; border-radius: 4px;">
                    <div style="font-weight: bold; margin-bottom: 28px;">รับผิดชอบฝากส่ง</div>
                    <div style="margin-bottom: 3px;">.........................................</div>
                    <div>( ${settings.showSignatureNames ? (settings.responsibleName || '..............................') : '..............................'} )</div>
                </div>
                <div style="width: 32%; text-align: center; border: 1px solid #eee; padding: 4px; border-radius: 4px;">
                    <div style="font-weight: bold; margin-bottom: 28px;">ผู้นำส่ง</div>
                    <div style="margin-bottom: 3px;">.........................................</div>
                    <div>( ${settings.senderName || '..............................'} )</div>
                </div>
                <div style="width: 32%; text-align: center; border: 1px solid #eee; padding: 4px; border-radius: 4px;">
                    <div style="font-weight: bold; margin-bottom: 28px;">เจ้าหน้าที่รับฝาก</div>
                    <div style="margin-bottom: 3px;">.........................................</div>
                    <div style="font-weight: bold; font-size: 10pt;">${(settings.postOffice && settings.postOffice.trim()) ? settings.postOffice : 'ไปรษณีย์กลาง 10501'}</div>
                </div>
            </div>
        </div>
    `;

    let result = '';
    for (let c = 0; c < copies; c++) {
        result += singleSheetHtml;
    }
    return result;
}

// --- EVENT HANDLERS ---

prefixInput.oninput = (e) => {
  if (currentServiceTab !== 'CUSTOM') {
      const thaiMap = {
        'พ': 'R', '่': 'J', 'ำ': 'E', 'ร': 'I', 'น': 'O', 'ย': 'P',
        'ะ': 'T', 'ั': 'Y', 'ี': 'U', 'เ': 'G', 'ห': 'H', 'ก': 'D',
        'ด': 'F', 'ส': 'L', 'ว': 'K', 'ง': 'O', 'ผ': 'Z', 'ป': 'X'
      };
      let m = '';
      for (let c of e.target.value) m += thaiMap[c] || c;
      e.target.value = m.replace(/[^a-zA-Z]/g, '').toUpperCase().substring(0, 2);
  }
  updatePreview();
  updatePrefixListUI();
};

digitsInput.oninput = (e) => {
  if (currentServiceTab !== 'CUSTOM') {
      e.target.value = sanitizeNumeric(e.target.value).substring(0, 8);
  }
  updatePreview();
  if (bulkToggle.checked) syncBatchInputs('count');
};

digitsEndInput.oninput = (e) => {
    if (currentServiceTab !== 'CUSTOM') e.target.value = sanitizeNumeric(e.target.value).substring(0, 8);
    syncBatchInputs('end');
};

batchCountInput.oninput = (e) => {
    e.target.value = sanitizeNumeric(e.target.value);
    syncBatchInputs('count');
};
weightInput.onkeydown = (e) => {
    validateStrictNumericKeyPress(e, currentWeightUnit === 'kg');
};
weightInput.oninput = (e) => {
    e.target.value = sanitizeNumeric(e.target.value, currentWeightUnit === 'kg');
    updatePreview();
};
feeInput.onkeydown = (e) => {
    validateStrictNumericKeyPress(e, false);
};
feeInput.oninput = (e) => {
    e.target.value = sanitizeNumeric(e.target.value, false);
    updatePreview();
};
optAR.onchange = () => {
    adjustSidebarTrackingNumberForStep();
    updatePreview();
};
optInsurance.onchange = () => {
    if (optInsurance.checked) {
        const currentVal = parseFloat(insuranceVal.value) || 0;
        if (currentVal < 2100) insuranceVal.value = 2100;
    }
    updatePreview();
};
insuranceVal.onkeydown = (e) => {
    validateStrictNumericKeyPress(e, false);
};
insuranceVal.oninput = (e) => {
    e.target.value = sanitizeNumeric(e.target.value);
    updatePreview();
};
insuranceVal.onblur = (e) => {
    const val = parseFloat(e.target.value.replace(/,/g, '')) || 0;
    if (val > 50000) {
        alert('⚠️ วงเงินรับประกันสูงสุดไม่เกิน 50,000 บาท ระบบจะปรับยอดเป็น 50,000 ให้อัตโนมัติ');
        e.target.value = "50,000";
        updatePreview();
    } else {
        e.target.value = val.toLocaleString();
    }
};
recipientInput.oninput = updatePreview;
destInput.oninput = (e) => {
    e.target.value = normalizeDestinationText(e.target.value);
    updatePreview();
};
optArTracking.onchange = () => {
    adjustSidebarTrackingNumberForStep();
    updatePreview();
};
dimW.onkeydown = (e) => {
    validateStrictNumericKeyPress(e, false);
};
dimW.oninput = (e) => {
    e.target.value = sanitizeNumeric(e.target.value);
    updatePreview();
};
dimL.onkeydown = (e) => {
    validateStrictNumericKeyPress(e, false);
};
dimL.oninput = (e) => {
    e.target.value = sanitizeNumeric(e.target.value);
    updatePreview();
};
dimH.onkeydown = (e) => {
    validateStrictNumericKeyPress(e, false);
};
dimH.oninput = (e) => {
    e.target.value = sanitizeNumeric(e.target.value);
    updatePreview();
};
regTypeInput.onchange = updatePreview;

function getOrdinaryMailFee(serviceName, weight) {
    if (weight <= 0) return 0;
    if (serviceName.includes('จดหมาย')) {
        if (weight <= 10) return 5;
        if (weight <= 20) return 6;
        if (weight <= 100) return 11;
        if (weight <= 250) return 17;
        if (weight <= 500) return 23;
        if (weight <= 1000) return 40;
        if (weight <= 2000) return 62;
        return 62;
    } else if (serviceName.includes('สิ่งพิมพ์') || serviceName.includes('สิ่งตีพิมพ์')) {
        if (weight <= 50) return 4;
        if (weight <= 100) return 5;
        if (weight <= 250) return 8;
        if (weight <= 500) return 11;
        if (weight <= 1000) return 17;
        if (weight <= 2000) return 33;
        const kg = Math.ceil(weight / 1000);
        return kg * 16;
    }
    return 0;
}

customServiceNameInput.onchange = () => {
    customServiceManualInput.style.display = (customServiceNameInput.value === '') ? 'block' : 'none';
    const svc = customServiceNameInput.value;
    const bkkWInput = document.getElementById('ordinary-bkk-weight');
    const bkkFeeInput = document.getElementById('ordinary-bkk-fee');
    const upcWInput = document.getElementById('ordinary-upc-weight');
    const upcFeeInput = document.getElementById('ordinary-upc-fee');
    
    if (bkkWInput) {
        const w = parseFloat(bkkWInput.value) || 0;
        const fee = getOrdinaryMailFee(svc, w);
        if (bkkFeeInput) bkkFeeInput.value = fee > 0 ? fee : '';
    }
    if (upcWInput) {
        const w = parseFloat(upcWInput.value) || 0;
        const fee = getOrdinaryMailFee(svc, w);
        if (upcFeeInput) upcFeeInput.value = fee > 0 ? fee : '';
    }
    updatePreview();
};

const bkkWInput = document.getElementById('ordinary-bkk-weight');
const bkkQtyInput = document.getElementById('ordinary-bkk-qty');
const bkkFeeInput = document.getElementById('ordinary-bkk-fee');
const upcWInput = document.getElementById('ordinary-upc-weight');
const upcQtyInput = document.getElementById('ordinary-upc-qty');
const upcFeeInput = document.getElementById('ordinary-upc-fee');

const submitBkkItem = async () => {
    const selectedCustomSvc = customServiceNameInput.value;
    const bkkW = parseFloat(bkkWInput.value) || 0;
    const bkkQty = parseInt(bkkQtyInput.value) || 0;
    const bkkFee = parseFloat(bkkFeeInput.value) || 0;

    if (bkkQty > 0) {
        shipments.push({
            recipient: 'กรุงเทพฯ และปริมณฑล',
            destination: 'กรุงเทพฯ และปริมณฑล',
            serviceType: 'CUSTOM',
            customServiceName: selectedCustomSvc,
            weight: bkkW,
            isOrdinaryBulk: true,
            quantity: bkkQty,
            unitFee: bkkFee,
            trackingFormatted: '-',
            fee: bkkQty * bkkFee,
            options: {}
        });

        bkkWInput.value = '';
        bkkQtyInput.value = '';
        bkkFeeInput.value = '';

        if (currentServiceTab !== 'CUSTOM') {
            currentServiceTab = 'CUSTOM';
            document.querySelectorAll('.service-tab').forEach(t => {
                t.classList.toggle('active', t.dataset.service === 'CUSTOM');
            });
            serviceTitle.textContent = `จัดการรายการ: อื่นๆ`;
        }

        await updateHistory();
        renderShipments();
        updateSummary();
        updatePreview();

        const container = document.querySelector('.table-container');
        if (container) container.scrollTop = container.scrollHeight;
    }
};

const submitUpcItem = async () => {
    const selectedCustomSvc = customServiceNameInput.value;
    const upcW = parseFloat(upcWInput.value) || 0;
    const upcQty = parseInt(upcQtyInput.value) || 0;
    const upcFee = parseFloat(upcFeeInput.value) || 0;

    if (upcQty > 0) {
        shipments.push({
            recipient: 'ต่างจังหวัด',
            destination: 'ต่างจังหวัด',
            serviceType: 'CUSTOM',
            customServiceName: selectedCustomSvc,
            weight: upcW,
            isOrdinaryBulk: true,
            quantity: upcQty,
            unitFee: upcFee,
            trackingFormatted: '-',
            fee: upcQty * upcFee,
            options: {}
        });

        upcWInput.value = '';
        upcQtyInput.value = '';
        upcFeeInput.value = '';

        if (currentServiceTab !== 'CUSTOM') {
            currentServiceTab = 'CUSTOM';
            document.querySelectorAll('.service-tab').forEach(t => {
                t.classList.toggle('active', t.dataset.service === 'CUSTOM');
            });
            serviceTitle.textContent = `จัดการรายการ: อื่นๆ`;
        }

        await updateHistory();
        renderShipments();
        updateSummary();
        updatePreview();

        const container = document.querySelector('.table-container');
        if (container) container.scrollTop = container.scrollHeight;
    }
};

if (bkkWInput) {
    bkkWInput.onkeydown = (e) => {
        validateStrictNumericKeyPress(e, false);
        if (e.key === 'Enter') {
            e.preventDefault();
            const val = bkkWInput.value.trim();
            if (val !== '' && parseFloat(val) > 0) {
                if (bkkQtyInput) {
                    bkkQtyInput.focus();
                    bkkQtyInput.select();
                }
            } else {
                if (upcWInput) {
                    upcWInput.focus();
                    upcWInput.select();
                }
            }
        }
    };
    bkkWInput.oninput = (e) => {
        e.target.value = sanitizeNumeric(e.target.value);
        const w = parseFloat(e.target.value) || 0;
        const svc = customServiceNameInput.value;
        const fee = getOrdinaryMailFee(svc, w);
        if (bkkFeeInput) {
            bkkFeeInput.value = fee > 0 ? fee : '';
        }
        updatePreview();
    };
}
if (upcWInput) {
    upcWInput.onkeydown = (e) => {
        validateStrictNumericKeyPress(e, false);
        if (e.key === 'Enter') {
            e.preventDefault();
            const val = upcWInput.value.trim();
            if (val !== '' && parseFloat(val) > 0) {
                if (upcQtyInput) {
                    upcQtyInput.focus();
                    upcQtyInput.select();
                }
            } else {
                if (bkkWInput) {
                    bkkWInput.focus();
                    bkkWInput.select();
                }
            }
        }
    };
    upcWInput.oninput = (e) => {
        e.target.value = sanitizeNumeric(e.target.value);
        const w = parseFloat(e.target.value) || 0;
        const svc = customServiceNameInput.value;
        const fee = getOrdinaryMailFee(svc, w);
        if (upcFeeInput) {
            upcFeeInput.value = fee > 0 ? fee : '';
        }
        updatePreview();
    };
}
if (bkkQtyInput) {
    bkkQtyInput.onkeydown = async (e) => {
        validateStrictNumericKeyPress(e, false);
        if (e.key === 'Enter') {
            e.preventDefault();
            const val = bkkQtyInput.value.trim();
            if (val !== '' && parseInt(val) > 0 && parseFloat(bkkWInput.value) > 0) {
                await submitBkkItem();
                if (upcWInput) {
                    upcWInput.focus();
                    upcWInput.select();
                }
            } else {
                if (upcWInput) {
                    upcWInput.focus();
                    upcWInput.select();
                }
            }
        }
    };
    bkkQtyInput.oninput = (e) => { e.target.value = sanitizeNumeric(e.target.value); };
}
if (bkkFeeInput) {
    bkkFeeInput.onkeydown = async (e) => {
        validateStrictNumericKeyPress(e, false);
        if (e.key === 'Enter') {
            e.preventDefault();
            const val = bkkQtyInput.value.trim();
            if (val !== '' && parseInt(val) > 0 && parseFloat(bkkWInput.value) > 0) {
                await submitBkkItem();
            }
            if (upcWInput) {
                upcWInput.focus();
                upcWInput.select();
            }
        }
    };
    bkkFeeInput.oninput = (e) => { e.target.value = sanitizeNumeric(e.target.value); };
}
if (upcQtyInput) {
    upcQtyInput.onkeydown = async (e) => {
        validateStrictNumericKeyPress(e, false);
        if (e.key === 'Enter') {
            e.preventDefault();
            const val = upcQtyInput.value.trim();
            if (val !== '' && parseInt(val) > 0 && parseFloat(upcWInput.value) > 0) {
                await submitUpcItem();
                if (bkkWInput) {
                    bkkWInput.focus();
                    bkkWInput.select();
                }
            } else {
                if (bkkWInput) {
                    bkkWInput.focus();
                    bkkWInput.select();
                }
            }
        }
    };
    upcQtyInput.oninput = (e) => { e.target.value = sanitizeNumeric(e.target.value); };
}
if (upcFeeInput) {
    upcFeeInput.onkeydown = async (e) => {
        validateStrictNumericKeyPress(e, false);
        if (e.key === 'Enter') {
            e.preventDefault();
            const val = upcQtyInput.value.trim();
            if (val !== '' && parseInt(val) > 0 && parseFloat(upcWInput.value) > 0) {
                await submitUpcItem();
            }
            if (bkkWInput) {
                bkkWInput.focus();
                bkkWInput.select();
            }
        }
    };
    upcFeeInput.oninput = (e) => { e.target.value = sanitizeNumeric(e.target.value); };
}

customServiceManualInput.oninput = updatePreview;

// --- UNIQUE TRACKING NUMBER GENERATOR & ADJUSTER (v5.8.2) ---
async function checkTrackingDuplicateHistory(prefix, d, cd, cachedArchives = null) {
    const trackingFormatted = formatTrackingNumber(prefix, d, cd);
    
    // Check local shipments (current manifest)
    const currentMatches = shipments.map((s, idx) => ({ ...s, idx }))
                                     .filter(s => s.trackingFormatted === trackingFormatted);
    if (currentMatches.length > 0) {
        return {
            trackingFormatted,
            source: 'current',
            matches: currentMatches.map(m => {
                const tabIndex = shipments.slice(0, m.idx).filter(s => s.serviceType === m.serviceType).length + 1;
                return {
                    recipient: m.recipient || '(ยังไม่ได้ระบุ)',
                    destination: m.destination || '(ยังไม่ได้ระบุ)',
                    serviceType: m.serviceType,
                    index: tabIndex
                };
            })
        };
    }
    
    // Check all archives
    try {
        const allArchives = cachedArchives || await loadAllArchives();
        const archiveMatches = [];
        
        for (const arch of allArchives) {
            if (arch.items && Array.isArray(arch.items)) {
                arch.items.forEach((item, itemIdx) => {
                    if (item.trackingFormatted === trackingFormatted) {
                        archiveMatches.push({
                            archiveId: arch.id,
                            date: arch.date,
                            recipient: item.recipient || '(ยังไม่ได้ระบุ)',
                            destination: item.destination || '(ยังไม่ได้ระบุ)',
                            index: itemIdx + 1,
                            totalItems: arch.items.length
                        });
                    }
                });
            }
        }
        
        if (archiveMatches.length > 0) {
            return {
                trackingFormatted,
                source: 'archive',
                matches: archiveMatches
            };
        }
    } catch (e) {
        console.error('Error loading archives for duplicate check', e);
    }
    
    return null;
}

// Renamed and refactored to just format and check once
async function generateAndCheckTrackingNumber(prefix, d, cachedArchives = null) {
    const cd = calculateCheckDigit(d);
    const trackingFormatted = formatTrackingNumber(prefix, d, cd);
    const dupInfo = await checkTrackingDuplicateHistory(prefix, d, cd, cachedArchives);
    return { d, cd, trackingFormatted, duplicateRecord: dupInfo };
}

async function adjustSidebarTrackingNumberForStep() {
    const p = prefixInput.value.trim().toUpperCase();
    const type = getServiceType(p);
    if (type === 'CUSTOM') return;
    
    const startD = (bulkToggle.checked ? num8StartInput.value : digitsInput.value).trim();
    if (startD.length !== 8) return;
    
    const d = startD;
    const cd = calculateCheckDigit(d);
    const trackingFormatted = formatTrackingNumber(p, d, cd);
    // Don't auto increment here anymore, let user fix it if it's dup.
    // If we wanted to, we could, but for simplicity, we do nothing to the inputs.
    num8StartInput.dispatchEvent(new Event('input'));
}

let isAddingItem = false;
addBtn.onclick = async (e) => {
  e.preventDefault();

  // Guard against double-click / rapid-click causing duplicate entries
  if (isAddingItem) return;
  isAddingItem = true;
  addBtn.disabled = true;

  try {

  const selectedCustomSvc = customServiceNameInput.value;
  const isOrdinary = currentServiceTab === 'CUSTOM' && (selectedCustomSvc === 'จดหมาย ในประเทศ' || selectedCustomSvc === 'สิ่งพิมพ์ ในประเทศ');

  if (isOrdinary) {
      const bkkW = parseFloat(document.getElementById('ordinary-bkk-weight').value) || 0;
      const bkkQty = parseInt(document.getElementById('ordinary-bkk-qty').value) || 0;
      const bkkFee = parseFloat(document.getElementById('ordinary-bkk-fee').value) || 0;

      const upcW = parseFloat(document.getElementById('ordinary-upc-weight').value) || 0;
      const upcQty = parseInt(document.getElementById('ordinary-upc-qty').value) || 0;
      const upcFee = parseFloat(document.getElementById('ordinary-upc-fee').value) || 0;

      if (bkkQty === 0 && upcQty === 0) {
          alert('กรุณากรอกจำนวนฉบับอย่างน้อย 1 รายการ');
          return;
      }

      if (bkkQty > 0) {
          shipments.push({
              recipient: 'กรุงเทพฯ และปริมณฑล',
              destination: 'กรุงเทพฯ และปริมณฑล',
              serviceType: 'CUSTOM',
              customServiceName: selectedCustomSvc,
              weight: bkkW,
              isOrdinaryBulk: true,
              quantity: bkkQty,
              unitFee: bkkFee,
              trackingFormatted: '-',
              fee: bkkQty * bkkFee,
              options: {}
          });
      }

      if (upcQty > 0) {
          shipments.push({
              recipient: 'ต่างจังหวัด',
              destination: 'ต่างจังหวัด',
              serviceType: 'CUSTOM',
              customServiceName: selectedCustomSvc,
              weight: upcW,
              isOrdinaryBulk: true,
              quantity: upcQty,
              unitFee: upcFee,
              trackingFormatted: '-',
              fee: upcQty * upcFee,
              options: {}
          });
      }

      // Reset inputs
      document.getElementById('ordinary-bkk-weight').value = '';
      document.getElementById('ordinary-bkk-qty').value = '';
      document.getElementById('ordinary-bkk-fee').value = '';
      document.getElementById('ordinary-upc-weight').value = '';
      document.getElementById('ordinary-upc-qty').value = '';
      document.getElementById('ordinary-upc-fee').value = '';

      // Switch tab to CUSTOM so the added items are visible in the table on the right!
      if (currentServiceTab !== 'CUSTOM') {
          currentServiceTab = 'CUSTOM';
          document.querySelectorAll('.service-tab').forEach(t => {
              t.classList.toggle('active', t.dataset.service === 'CUSTOM');
          });
          serviceTitle.textContent = `จัดการรายการ: อื่นๆ`;
      }

      await updateHistory();
      renderShipments();
      updateSummary();
      updatePreview();

      // Scroll to bottom to show new items
      const container = document.querySelector('.table-container');
      if (container) container.scrollTop = container.scrollHeight;

      // Auto-focus back to ordinary-bkk-weight after adding so user can continue keying!
      setTimeout(() => {
          const firstInput = document.getElementById('ordinary-bkk-weight');
          if (firstInput) {
              firstInput.focus();
              firstInput.select();
          }
      }, 50);

      return;
  }

  const p = prefixInput.value.trim().toUpperCase();
  const startD = (bulkToggle.checked ? num8StartInput.value : digitsInput.value).trim();
  const type = getServiceType(p);
  const rawW = parseFloat(weightInput.value) || 0;
  const w = (currentWeightUnit === 'kg') ? Math.round(rawW * 1000) : rawW;
  
  // Insurance Validation
  if (optInsurance.checked && type === 'EMS') {
      const insV = parseFloat(insuranceVal.value.replace(/,/g, '')) || 0;
      if (insV < 2100) {
          alert('(เนื่องจาก EMS ให้ความคุ้มครองสูงสุด 2,000 บาทอยู่แล้ว ชดใช้ตามจริง)');
          insuranceVal.focus();
          return;
      }
      if (insV > 50000) {
          alert('⚠️ ไม่สามารถบันทึกรายการได้: วงเงินรับประกันสูงสุดคือ 50,000 บาท');
          insuranceVal.focus();
          return;
      }
  }
  if (bulkToggle.checked) {
      const endD = digitsEndInput.value.trim();
      const count = parseInt(batchCountInput.value);
      
      if (!startD || !endD || isNaN(count)) return alert('กรุณากรอกข้อมูลลำดับให้ครบถ้วน');
      if (type !== 'CUSTOM' && (p.length !== 2 || startD.length !== 8 || endD.length !== 8)) return alert('รูปแบบเลข 8 หลักไม่ถูกต้อง');
      
      if (count > 100 && !confirm(`คุณกำลังจะเพิ่ม ${count} รายการ ต้องการดำเนินการต่อหรือไม่?`)) return;

      // Show Loading Overlay
      if (loadingOverlay) {
          const titleEl = loadingOverlay.querySelector('div:nth-of-type(2)');
          const detailEl = loadingOverlay.querySelector('div:nth-of-type(3)');
          if (titleEl) titleEl.textContent = 'กำลังประมวลผลเพิ่มรายการแบบชุด...';
          if (detailEl) detailEl.textContent = `กรุณารอสักครู่ กำลังจัดสร้างข้อมูล ${count} รายการ`;
          loadingOverlay.style.display = 'flex';
      }

      // Let DOM render loader
      await new Promise(resolve => setTimeout(resolve, 50));
      
      const cachedArchives = await loadAllArchives();

      const step = ((type === 'REG' && optArTracking.checked) || (type === 'EMS' && optAR.checked)) ? 2 : 1;
      let currentNum = parseInt(startD);
      let lastGeneratedD = startD;
      
      const allBulkSkipped = [];

      for (let i = 0; i < count; i++) {
          let trackingFormatted = '';
          if (type === 'CUSTOM') {
              const match = startD.match(/(\d+)$/);
              if (match) {
                 const numLen = match[1].length;
                 const baseStr = startD.substring(0, match.index);
                 const currentNum = parseInt(match[1]) + (i * step);
                 trackingFormatted = baseStr + currentNum.toString().padStart(numLen, '0');
              } else {
                 trackingFormatted = startD + (i > 0 ? `-${i}` : ''); 
              }
          } else {
              const currentD = currentNum.toString().padStart(8, '0');
              const checkResult = await generateAndCheckTrackingNumber(p, currentD, cachedArchives);
              trackingFormatted = checkResult.trackingFormatted;
              lastGeneratedD = checkResult.d;
              currentNum = parseInt(checkResult.d) + step;
              
              if (checkResult.duplicateRecord) {
                  allBulkSkipped.push(checkResult.duplicateRecord);
              }
          }
          
          let isLarge = false;
          let useVolWeight = false;
          let finalWeight = w;
          if (type === 'EMS') {
              const wDim = parseFloat(dimW.value) || 0;
              const lDim = parseFloat(dimL.value) || 0;
              const hDim = parseFloat(dimH.value) || 0;
              const total = wDim + lDim + hDim;
              const maxSide = Math.max(wDim, lDim, hDim);
              
              if (maxSide > 60 || total > 120) isLarge = true;
              
              const volWeight = Math.ceil((wDim * lDim * hDim) / 6);
              if (volWeight > w) {
                  useVolWeight = true;
                  finalWeight = volWeight;
              }
              
              // 30kg Limit Hard Block for EMS
              if (finalWeight > 30000) {
                  alert(`⚠️ ไม่สามารถดำเนินการต่อได้: บริการ EMS มีน้ำหนักสูงสุดได้ไม่เกิน 30 กิโลกรัม`);
                  return;
              }
          } else if (type === 'REG') {
              // 2kg Limit Hard Block for Register
              if (finalWeight > 2000) {
                  alert(`⚠️ ไม่สามารถดำเนินการต่อได้: บริการลงทะเบียน (R) มีน้ำหนักสูงสุดได้ไม่เกิน 2 กิโลกรัม`);
                  return;
              }
          } else if (type === 'ECO') {
              // 10kg Limit Hard Block for eCo-Post
              if (finalWeight > 10000) {
                  alert(`⚠️ ไม่สามารถดำเนินการต่อได้: บริการ eCo-post มีน้ำหนักสูงสุดได้ไม่เกิน 10 กิโลกรัม`);
                  return;
              }
          } else if (type === 'PARCEL') {
              // 20kg Limit Hard Block for Parcel
              if (finalWeight > 20000) {
                  alert(`⚠️ ไม่สามารถดำเนินการต่อได้: บริการพัสดุไปรษณีย์ (P) มีน้ำหนักสูงสุดได้ไม่เกิน 20 กิโลกรัม`);
                  return;
              }
          } else if (type === 'CUSTOM') {
              // Warning but allow for CUSTOM if weight > 30kg
              if (finalWeight > 30000) {
                  if (!confirm(`⚠️ คำเตือน: รายการนี้มีน้ำหนักรวม (${(finalWeight/1000).toFixed(2)} กก.) เกิน 30 กก. ต้องการดำเนินการต่อหรือไม่?`)) {
                      return;
                  }
              }
          }

          shipments.push({
              recipient: '',
              destination: '',
              serviceType: type,
              customServiceName: type === 'CUSTOM' ? (customServiceNameInput.value || customServiceManualInput.value || 'กำหนดเอง') : null,
              weight: finalWeight,
              options: { 
                ar: optAR.checked, 
                arTracking: optArTracking.checked,
                insurance: optInsurance.checked, 
                insuranceVal: parseFloat(insuranceVal.value.replace(/,/g, '')) || 0,
                regType: regTypeInput.value,
                isLarge: isLarge,
                useVolWeight: useVolWeight,
                dimensions: { w: parseFloat(dimW.value), l: parseFloat(dimL.value), h: parseFloat(dimH.value) },
                isRemote: optRemote.checked,
                isSpecialEms: (type === 'EMS' && isSpecialEmsActive()),
                specialEmsPackage: settings.specialEmsPackage || 'A12'
              },
              isIsland: false,
              trackingFormatted: trackingFormatted,
              fee: (w > 0 || type === 'CUSTOM') ? (feeInput.value || '0').toString().replace(/[^0-9.]/g, '') : ''
          });
      }
      
      if (type !== 'CUSTOM') {
          const nextStartD = (parseInt(lastGeneratedD) + step).toString().padStart(8, '0');
          num8StartInput.value = nextStartD;
          digitsInput.value = nextStartD;
          num8StartInput.dispatchEvent(new Event('input'));
      }
      
      // Alert if any duplicates were found and ABORT!
      if (allBulkSkipped.length > 0) {
          if (loadingOverlay) loadingOverlay.style.display = 'none';
          showDuplicateWarningModal(allBulkSkipped);
          
          // Revert shipments if we need to? Or wait, since shipments were ALREADY pushed in the loop
          // we need to NOT push them if there's an error.
          // Let's pop the last `count` elements!
          shipments.splice(-count, count);
          
          return;
      }
  } else {
      if (!startD) return alert('กรุณากรอกข้อมูลเลขที่');
      if (type !== 'CUSTOM' && (p.length !== 2 || startD.length !== 8)) return alert('รูปแบบเลข 8 หลักไม่ถูกต้อง');
      
      let finalD = startD;
      let nextAvail = null;
      let trackingFormatted = startD;
      
      const cachedArchives = await loadAllArchives();
      if (type !== 'CUSTOM') {
          const step = ((type === 'REG' && optArTracking.checked) || (type === 'EMS' && optAR.checked)) ? 2 : 1;
          nextAvail = await generateAndCheckTrackingNumber(p, startD, cachedArchives);
          finalD = nextAvail.d;
          trackingFormatted = nextAvail.trackingFormatted;
          
          // Alert if duplicate found and ABORT!
          if (nextAvail && nextAvail.duplicateRecord) {
              showDuplicateWarningModal([nextAvail.duplicateRecord]);
              return;
          }
      }
      
      let isLarge = false;
      let useVolWeight = false;
      let finalWeight = w;
      if (type === 'EMS') {
          const wDim = parseFloat(dimW.value) || 0;
          const lDim = parseFloat(dimL.value) || 0;
          const hDim = parseFloat(dimH.value) || 0;
          const total = wDim + lDim + hDim;
          const maxSide = Math.max(wDim, lDim, hDim);
          
          if (maxSide > 60 || total > 120) isLarge = true;
          
          const volWeight = Math.ceil((wDim * lDim * hDim) / 6);
          if (volWeight > w) {
              useVolWeight = true;
              finalWeight = volWeight;
          }

          // 30kg Limit Hard Block for EMS
          if (finalWeight > 30000) {
              alert(`⚠️ ไม่สามารถดำเนินการต่อได้: บริการ EMS มีน้ำหนักสูงสุดได้ไม่เกิน 30 กิโลกรัม`);
              return;
          }
      } else if (type === 'REG') {
          // 2kg Limit Hard Block for Register
          if (finalWeight > 2000) {
              alert(`⚠️ ไม่สามารถดำเนินการต่อได้: บริการลงทะเบียน (R) มีน้ำหนักสูงสุดได้ไม่เกิน 2 กิโลกรัม`);
              return;
          }
      } else if (type === 'ECO') {
          // 10kg Limit Hard Block for eCo-Post
          if (finalWeight > 10000) {
              alert(`⚠️ ไม่สามารถดำเนินการต่อได้: บริการ eCo-post มีน้ำหนักสูงสุดได้ไม่เกิน 10 กิโลกรัม`);
              return;
          }
      } else if (type === 'PARCEL') {
          // 20kg Limit Hard Block for Parcel
          if (finalWeight > 20000) {
              alert(`⚠️ ไม่สามารถดำเนินการต่อได้: บริการพัสดุไปรษณีย์ (P) มีน้ำหนักสูงสุดได้ไม่เกิน 20 กิโลกรัม`);
              return;
          }
      } else if (type === 'CUSTOM') {
          // Warning but allow for CUSTOM if weight > 30kg
          if (finalWeight > 30000) {
              if (!confirm(`⚠️ คำเตือน: รายการนี้มีน้ำหนักรวม (${(finalWeight/1000).toFixed(2)} กก.) เกิน 30 กก. ต้องการดำเนินการต่อหรือไม่?`)) {
                  return;
              }
          }
      }

          const normDest = normalizeDestinationText(destInput.value || '');
          shipments.push({
              recipient: recipientInput.value || '',
              destination: normDest,
              serviceType: type,
              customServiceName: type === 'CUSTOM' ? (customServiceNameInput.value || customServiceManualInput.value || 'กำหนดเอง') : null,
              weight: finalWeight,
              options: { 
                ar: optAR.checked, 
                arTracking: optArTracking.checked,
                insurance: optInsurance.checked, 
                insuranceVal: parseFloat(insuranceVal.value.replace(/,/g, '')) || 0,
                regType: regTypeInput.value,
                isLarge: isLarge,
                useVolWeight: useVolWeight,
                dimensions: { w: parseFloat(dimW.value), l: parseFloat(dimL.value), h: parseFloat(dimH.value) },
                isRemote: optRemote.checked,
                isSpecialEms: (type === 'EMS' && isSpecialEmsActive()),
                specialEmsPackage: settings.specialEmsPackage || 'A12'
              },
              isIsland: optRemote.checked && PARTIAL_REMOTE_ZIPS.includes(normDest.match(/\d{5}/)?.[0]),
              trackingFormatted: trackingFormatted,
              fee: (w > 0 || type === 'CUSTOM') ? (feeInput.value || '0').toString().replace(/[^0-9.]/g, '') : ''
          });
      
      if (type !== 'CUSTOM') {
          const step = ((type === 'REG' && optArTracking.checked) || (type === 'EMS' && optAR.checked)) ? 2 : 1;
          const nextStartD = (parseInt(finalD) + step).toString().padStart(8, '0');
          digitsInput.value = nextStartD;
          num8StartInput.value = nextStartD;
      }
      recipientInput.value = '';
      destInput.value = '';
      weightInput.value = '';
      dimW.value = '0';
      dimL.value = '0';
      dimH.value = '0';
      optRemote.checked = false;
      updatePreview();
      
      setTimeout(() => {
          recipientInput.focus();
      }, 50);
  }

  // If on EMS_SPECIAL tab and adding EMS item, stay on EMS_SPECIAL
  const stayOnSpecialTab = (currentServiceTab === 'EMS_SPECIAL' && type === 'EMS');
  if (!stayOnSpecialTab && currentServiceTab !== type) {
      currentServiceTab = type;
      document.querySelectorAll('.service-tab').forEach(t => {
          t.classList.toggle('active', t.dataset.service === type);
      });
      serviceTitle.textContent = `จัดการรายการ: ${type === 'CUSTOM' ? 'อื่นๆ' : type}`;
  }

  await updateHistory();
  renderShipments();
  updateSummary();
  updatePreview();
  
  // Scroll to bottom to show new items
  const container = document.querySelector('.table-container');
  if (container) container.scrollTop = container.scrollHeight;
  
  if (bulkToggle.checked) {
      syncBatchInputs('count');
      setTimeout(() => {
          const startField = document.getElementById('num8-start');
          if (startField) {
              startField.focus();
              startField.select();
          }
      }, 50);
  }

  } finally {
      // Always re-enable button after processing completes or errors
      isAddingItem = false;
      addBtn.disabled = false;
      if (loadingOverlay) loadingOverlay.style.display = 'none';
  }
};

undoBtn.onclick = async () => {
  if (historyIndex > 0) {
    historyIndex--;
    shipments = JSON.parse(JSON.stringify(history[historyIndex]));
    await saveToDB('shipments', shipments);
    await saveToDB('historyIndex', historyIndex);
    renderShipments();
    updateSummary();
    updateHistoryButtons();
  }
};

redoBtn.onclick = async () => {
  if (historyIndex < history.length - 1) {
    historyIndex++;
    shipments = JSON.parse(JSON.stringify(history[historyIndex]));
    await saveToDB('shipments', shipments);
    await saveToDB('historyIndex', historyIndex);
    renderShipments();
    updateSummary();
    updateHistoryButtons();
  }
};

printBtn.onclick = () => {
  const filtered = shipments.filter(s => s.serviceType === currentServiceTab);
  if (!filtered.length) return alert(`ไม่มีรายการในหมวด ${currentServiceTab} สำหรับพิมพ์`);
  
  const printSection = document.getElementById('print-section');
  const paymentType = settings.paymentType || 'เงินสด';
  let manifestCopies = 1;
  
  if (paymentType === 'เงินเชื่อ') {
      manifestCopies = 3;
  } else if (paymentType === 'เครื่องประทับไปรษณียากร') {
      const isEMS = currentServiceTab === 'EMS' || (currentServiceTab === 'CUSTOM' && filtered.some(s => s.customServiceName && s.customServiceName.toUpperCase().includes('EMS')));
      manifestCopies = isEMS ? 2 : 1;
  }

  loadingOverlay.style.display = 'flex';
  
  // Use setTimeout to allow UI to show loader
  setTimeout(async () => {
    const cfInfo = settings.showCarryForward ? await computeCarryForwardForCurrentBatch(filtered, editingArchiveId) : null;
    printSection.innerHTML = generatePrintPages(filtered, currentServiceTab, manifestCopies, cfInfo);
    loadingOverlay.style.display = 'none';
    window.print();
  }, 100);
};

dispatchBtn.onclick = async () => {
    if (!shipments.length) return alert('ไม่มีรายการให้จัดส่ง/บันทึก');
    
    // Final check for insurance limit
    const invalidItem = shipments.find(s => s.options?.insurance && s.options?.insuranceVal > 50000);
    if (invalidItem) {
        alert(`⚠️ ไม่สามารถปิดยอดได้: ตรวจพบรายการ ${invalidItem.trackingFormatted} มีวงเงินรับประกันเกิน 50,000 บาท โปรดแก้ไขให้ถูกต้องก่อน`);
        return;
    }
    
    // v7.5.7: GENERATE SPLIT SUMMARY SHEETS + 3-WAY SPLIT MANIFESTS
    // Helper to detect international (same logic as inside generateSummarySheet)
    function _isIntlDispatch(item) {
        const type = item.serviceType;
        const name = (item.customServiceName || '').toUpperCase();
        const trk = (item.trackingFormatted || '').replace(/\s+/g, '').toUpperCase();
        const dest = (item.destination || '').trim();
        if (type === 'EPACKET' || name.includes('EPACKET') || name.includes('EPK') || name.includes('WORLD') || name.includes('ระหว่างประเทศ') || name.includes('ต่างประเทศ') || name.includes('INT')) return true;
        if (trk.startsWith('L')) return true;
        
        // Explicit domestic bypasses for bulk/common terms
        if (name.includes('ในประเทศ') || name.includes('DOMESTIC') || name.includes('LOCAL')) return false;
        if (dest.includes('กรุงเทพ') || dest.includes('ปริมณฑล') || dest.includes('ต่างจังหวัด') || dest.includes('ประเทศไทย') || dest.includes('BKK') || dest.includes('UPC')) return false;

        const hasThaiPostcode = /\d{5}/.test(dest);
        if (!hasThaiPostcode && dest.length > 0) return true;
        return false;
    }

    const emsDomesticGroup = shipments.filter(s => isEMSGroup(s) && !_isIntlDispatch(s));
    const emsIntlGroup    = shipments.filter(s => isEMSGroup(s) && _isIntlDispatch(s));
    const otherGroup      = shipments.filter(s => !isEMSGroup(s));
    
    const printSection = document.getElementById('print-section');
    loadingOverlay.style.display = 'flex';
    
    setTimeout(async () => {
        let finalHtml = '';
        const paymentType = settings.paymentType || 'เงินสด';
        const cfInfo = settings.showCarryForward ? await computeCarryForwardForCurrentBatch(shipments, editingArchiveId) : null;
        let hasRenderedFirstManifest = false;
        const consumeFirstManifestCf = () => {
            if (!hasRenderedFirstManifest && cfInfo) {
                hasRenderedFirstManifest = true;
                return cfInfo;
            }
            return null;
        };

        // --- Split Summary Sheets & Manifests (Reordered to group EMS and Others — v7.6.1) ---
        let sumCopies = 1;
        if (paymentType === 'เงินเชื่อ') { sumCopies = 2; }
        else if (paymentType === 'เครื่องประทับไปรษณียากร') { sumCopies = 3; }

        let emsManCopies = 1;
        if (paymentType === 'เงินเชื่อ') { emsManCopies = 3; }
        else if (paymentType === 'เครื่องประทับไปรษณียากร') { emsManCopies = 2; }

        let otherManCopies = 1;
        if (paymentType === 'เงินเชื่อ') { otherManCopies = 3; }

        // 1. ใบสรุป EMS
        const emsGroup = [...emsDomesticGroup, ...emsIntlGroup];
        if (emsGroup.length > 0) {
            finalHtml += generateSummarySheet(emsGroup, "EMS", sumCopies, cfInfo);
        }

        // 2. ใบนำส่ง EMS (ในประเทศ & ต่างประเทศ)
        if (emsDomesticGroup.length > 0) {
            finalHtml += generatePrintPages(emsDomesticGroup, "EMS ในประเทศ", emsManCopies, consumeFirstManifestCf());
        }
        if (emsIntlGroup.length > 0) {
            finalHtml += generatePrintPages(emsIntlGroup, "EMS ต่างประเทศ", emsManCopies, consumeFirstManifestCf());
        }

        // 3. ใบสรุป ลงทะเบียน และอื่นๆ
        if (otherGroup.length > 0) {
            finalHtml += generateSummarySheet(otherGroup, "ลงทะเบียน และอื่นๆ", sumCopies, cfInfo);
        }

        // 4. ใบนำส่ง กลุ่มบริการอื่น ๆ (REG, ECO, PARCEL, CUSTOM)
        if (otherGroup.length > 0) {
            const regItems    = otherGroup.filter(s => s.serviceType === 'REG');
            const ecoItems    = otherGroup.filter(s => s.serviceType === 'ECO');
            const parcelItems = otherGroup.filter(s => s.serviceType === 'PARCEL');
            const customItems = otherGroup.filter(s => s.serviceType === 'CUSTOM');

            if (regItems.length > 0)    finalHtml += generatePrintPages(regItems,    "ลงทะเบียน", otherManCopies, consumeFirstManifestCf());
            if (ecoItems.length > 0)    finalHtml += generatePrintPages(ecoItems,    "eco-Post",  otherManCopies, consumeFirstManifestCf());
            if (parcelItems.length > 0) finalHtml += generatePrintPages(parcelItems, "พัสดุ",     otherManCopies, consumeFirstManifestCf());
            if (customItems.length > 0) finalHtml += generatePrintPages(customItems, "อื่นๆ",     otherManCopies, consumeFirstManifestCf());
        }
        
        printSection.innerHTML = finalHtml;
        loadingOverlay.style.display = 'none';
        window.print();
        
        // DEFERRED SAVE TRANSACTION
        setTimeout(async () => {
            const confirmSave = confirm(
                'ต้องการบันทึกข้อมูล? กดตกลง หรือ กดยกเลิก เพื่อกลับไปแผงควบคุมใบนำส่ง'
            );
            
            if (confirmSave) {
                // User confirmed: Commit the transaction!
                if (editingArchiveId) {
                    // Update existing archive
                    const oldArchive = await loadArchive(editingArchiveId);
                    if (oldArchive) {
                        oldArchive.items = [...shipments];
                        await saveArchive(oldArchive);
                    }
                } else {
                    // Create new archive
                    const archiveId = 'M-' + Date.now();
                    const dateStr = new Date().toISOString();
                    
                    // Handle Meter Update
                    let meterBefore = null;
                    let meterAfter = null;
                    if (settings.paymentType === 'เครื่องประทับไปรษณียากร') {
                        const totalFee = shipments.reduce((sum, item) => sum + (parseFloat(item.fee) || 0), 0);
                        meterBefore = { desc: settings.meterDescending, asc: settings.meterAscending };
                        
                        settings.meterDescending -= totalFee;
                        settings.meterAscending += totalFee;
                        meterAfter = { desc: settings.meterDescending, asc: settings.meterAscending };
                        
                        await saveToDB('settings', settings);
                        updateMeterStatus();
                    }

                    await saveArchive({
                        id: archiveId,
                        date: dateStr,
                        items: [...shipments],
                        paymentType: settings.paymentType,
                        meterBefore,
                        meterAfter
                    });
                }
                
                // Clear the main table screen
                shipments = [];
                history = [[]];
                historyIndex = 0;
                editingArchiveId = null;
                await saveToDB('shipments', shipments);
                await saveToDB('history', history);
                await saveToDB('historyIndex', historyIndex);
                await saveToDB('editingArchiveId', editingArchiveId);
                
                renderShipments();
                updateSummary();
                updateHistoryButtons();
                
                alert('🎉 ปิดยอดและบันทึกประวัติการส่งเรียบร้อยสมบูรณ์แล้วครับ!');
            }
        }, 1000);
    }, 100);
};

nextNumBtn.onclick = async () => {
  const v = digitsInput.value;
  if (currentServiceTab !== 'CUSTOM' && v.length === 8) {
    const p = prefixInput.value.trim().toUpperCase();
    const type = getServiceType(p);
    const step = ((type === 'REG' && optArTracking.checked) || (type === 'EMS' && optAR.checked)) ? 2 : 1;
    const startVal = (parseInt(v) + step) % 100000000;
    const nextAvail = await generateAndCheckTrackingNumber(p, startVal.toString().padStart(8, '0'));
    digitsInput.value = nextAvail.d;
    num8StartInput.value = nextAvail.d;
    updatePreview();
    if (bulkToggle.checked) syncBatchInputs('count');
  }
};

// NEW: 8-digit tracking validation for bulk mode
if (num8StartInput) {
    num8StartInput.oninput = () => {
        const val = num8StartInput.value.replace(/\D/g, ''); // only digits
        num8StartInput.value = val;
        
        const len = val.length;
        num8Counter.textContent = `${len}/8 หลัก`;
        
        if (len === 8) {
            num8Counter.style.color = '#10b981'; // Green
            num8Warn.style.display = 'none';
            if (bulkToggle.checked) syncBatchInputs('count');
        } else {
            num8Counter.style.color = '#ef4444'; // Red
            num8Warn.style.display = 'block';
        }
    };
}

bulkToggle.onchange = () => {
    const isBulk = bulkToggle.checked;
    bulkInputsGroup.style.display = isBulk ? 'block' : 'none';
    singleTrackingGroup.style.display = isBulk ? 'none' : 'block';
    feeUnitLabel.style.display = isBulk ? 'inline' : 'none';
    document.querySelectorAll('.single-only').forEach(el => el.style.display = isBulk ? 'none' : 'block');
    
    if (isBulk) {
        // อนุมัติ: ถ้ามีการพิมพ์ เลข 8 หลักไว้ก่อนแล้ว ดึง ค่านั้นลงมาให้ด้วย
        if (digitsInput.value.length === 8) {
            num8StartInput.value = digitsInput.value;
            // Trigger input event to update validation UI
            num8StartInput.dispatchEvent(new Event('input'));
        }
        
        if (num8StartInput.value.length === 8) syncBatchInputs('count');
    }
    updatePreview();
};

// Service Tabs Switching
document.querySelectorAll('.service-tab').forEach(tab => {
    tab.onclick = () => {
        currentServiceTab = tab.dataset.service;
        document.querySelectorAll('.service-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        // EMS_SPECIAL tab: show EMS form but filter by isSpecialEms
        const displayTab = currentServiceTab === 'EMS_SPECIAL' ? 'EMS (ราคาพิเศษ)' : (currentServiceTab === 'CUSTOM' ? 'อื่นๆ' : currentServiceTab);
        serviceTitle.textContent = `จัดการรายการ: ${displayTab}`;
        
        const prefixes = settings.defaultPrefixes?.[currentServiceTab];
        if (prefixes && (Array.isArray(prefixes) ? prefixes.length > 0 : !!prefixes)) {
            const list = Array.isArray(prefixes) ? prefixes : [prefixes];
            prefixInput.value = list[0];
            prefixHelpText.style.display = 'none';
        } else {
            const fallbacks = { 'EMS': 'EX', 'REG': 'RX', 'PARCEL': 'PX', 'ECO': 'OX', 'CUSTOM': 'อื่นๆ' };
            prefixInput.value = fallbacks[currentServiceTab] || '';
            prefixHelpText.style.display = 'block';
        }
        updatePrefixListUI();
        
        customServiceGroup.style.display = (currentServiceTab === 'CUSTOM') ? 'block' : 'none';
        // EMS_SPECIAL: treat like EMS for input form
        const effectiveTab = (currentServiceTab === 'EMS_SPECIAL') ? 'EMS' : currentServiceTab;
        if (effectiveTab !== currentServiceTab) {
            // Switch input context to EMS
            const fallbacks = { 'EMS': 'EX' };
            if (!prefixInput.value || prefixInput.value === 'EX') {
                prefixInput.value = settings.defaultPrefixes?.['EMS']?.[0] || 'EX';
            }
        }
        if (currentServiceTab === 'CUSTOM') {
            feeInput.placeholder = "ระบุค่าบริการ...";
            if (feeInput.value.startsWith('เริ่มต้น')) feeInput.value = '';
            feeInput.style.color = 'inherit';
        }
        
        recipientInput.value = '';
        destInput.value = '';
        weightInput.value = '';
        dimW.value = '0';
        dimL.value = '0';
        dimH.value = '0';
        insuranceVal.value = '2000';
        optAR.checked = false;
        optInsurance.checked = false;
        optArTracking.checked = false;
        optRemote.checked = false;
        
        selectedShipmentIndices.clear();
        renderShipments();
        updateSummary();
        adjustSidebarTrackingNumberForStep(); // Adjust number on tab switch
        updatePreview(); // Fix: Ensure UI fields hide/show immediately on tab change
    };
});

function updatePrefixListUI() {
    if (!settings.defaultPrefixes) settings.defaultPrefixes = {};
    let list = settings.defaultPrefixes[currentServiceTab] || [];
    if (!Array.isArray(list)) list = [list];
    
    // Update Custom Dropdown (Always shows all favorites)
    prefixDropdownList.innerHTML = list.map(p => `
        <div class="dropdown-item" onclick="selectPrefix('${p}')">${p}</div>
    `).join('');
    
    if (list.length === 0) {
        prefixDropdownList.innerHTML = '<div class="dropdown-item" style="font-size: 0.8rem; color: #94a3b8; font-style: italic;">ไม่มีรายการโปรด</div>';
    }
    
    // Toggle Save/Delete buttons based on current input value
    const currentVal = prefixInput.value.trim().toUpperCase();
    const isInList = list.includes(currentVal);
    
    if (currentVal) {
        savePrefixBtn.style.display = isInList ? 'none' : 'flex';
        deletePrefixBtn.style.display = isInList ? 'flex' : 'none';
    } else {
        savePrefixBtn.style.display = 'none';
        deletePrefixBtn.style.display = 'none';
    }
}

prefixDropdownToggle.onclick = (e) => {
    e.stopPropagation();
    const isVisible = prefixDropdownList.style.display === 'block';
    prefixDropdownList.style.display = isVisible ? 'none' : 'block';
};

document.addEventListener('click', () => {
    prefixDropdownList.style.display = 'none';
});

deletePrefixBtn.onclick = async () => {
    const val = prefixInput.value.trim().toUpperCase();
    if (!val) return;
    
    if (!confirm(`ยืนยันการลบหมวด "${val}" ออกจากรายการโปรด?`)) return;
    
    if (!settings.defaultPrefixes) settings.defaultPrefixes = {};
    let list = settings.defaultPrefixes[currentServiceTab] || [];
    if (!Array.isArray(list)) list = [list];
    
    const index = list.indexOf(val);
    if (index > -1) {
        list.splice(index, 1);
        settings.defaultPrefixes[currentServiceTab] = list;
        await saveToDB('settings', settings);
        updatePrefixListUI();
        
        // Visual feedback for deletion
        prefixInput.style.borderColor = '#ef4444';
        setTimeout(() => prefixInput.style.borderColor = '', 500);
    }
};

window.selectPrefix = (p) => {
    prefixInput.value = p;
    prefixDropdownList.style.display = 'none';
    updatePreview();
    updatePrefixListUI();
};

window.toggleWeightUnit = () => {
    const label = document.getElementById('weight-unit-label');
    const btn = document.getElementById('unit-toggle-btn');
    let val = parseFloat(weightInput.value) || 0;
    
    if (currentWeightUnit === 'g') {
        currentWeightUnit = 'kg';
        weightInput.value = (val / 1000);
        label.textContent = 'กิโลกรัม';
        btn.textContent = 'สลับเป็น G';
    } else {
        currentWeightUnit = 'g';
        weightInput.value = Math.round(val * 1000);
        label.textContent = 'กรัม';
        btn.textContent = 'สลับเป็น KG';
    }
    updatePreview();
    updatePrefixListUI();
};

// --- BULK SERVICE TOGGLE (Smart Logic v5.0.5) ---
window.toggleAllService = (type) => {
    const headerCheck = document.getElementById(`toggle-all-${type}`);
    const isChecked = headerCheck.checked;
    
    // Filter items in current tab
    const currentItems = shipments.filter(s => s.serviceType === currentServiceTab);
    
    if (isChecked) {
        // Mode: Select All
        // 1. Backup current states if not already backed up
        bulkBackup[type] = currentItems.map(s => ({ id: s.id, val: s.options?.[type === 'ar' ? 'ar' : (type === 'ins' ? 'insurance' : 'arTracking')] }));
        
        // 2. Apply TRUE to all
        currentItems.forEach(s => {
            if (!s.options) s.options = {};
            if (type === 'ar') s.options.ar = true;
            if (type === 'ar-track') s.options.arTracking = true;
            if (type === 'ins') s.options.insurance = true;
            s.fee = (s.serviceType === 'CUSTOM' || parseFloat(s.weight) > 0) ? calculateBaseFee(s.serviceType, s.weight, s.options) : '';
        });
    } else {
        // Mode: Unselect (Smart Logic v5.0.6)
        if (bulkBackup[type]) {
            if (confirm(`ยกเลิกบริการเสริมทั้งหมดในหมวด ${currentServiceTab}? (กดยกเลิกเพื่อคืนค่าเดิม)`)) {
                // User said OK -> Clear All
                currentItems.forEach(s => {
                    if (!s.options) s.options = {};
                    if (type === 'ar') s.options.ar = false;
                    if (type === 'ar-track') s.options.arTracking = false;
                    if (type === 'ins') s.options.insurance = false;
                    s.fee = (s.serviceType === 'CUSTOM' || parseFloat(s.weight) > 0) ? calculateBaseFee(s.serviceType, s.weight, s.options) : '';
                });
                bulkBackup[type] = null; // Clear backup
            } else {
                // User said Cancel -> Restore from backup
                currentItems.forEach(s => {
                    const backup = bulkBackup[type].find(b => b.id === s.id);
                    if (backup) {
                        if (!s.options) s.options = {};
                        if (type === 'ar') s.options.ar = backup.val;
                        if (type === 'ar-track') s.options.arTracking = backup.val;
                        if (type === 'ins') s.options.insurance = backup.val;
                        s.fee = (s.serviceType === 'CUSTOM' || parseFloat(s.weight) > 0) ? calculateBaseFee(s.serviceType, s.weight, s.options) : '';
                    }
                });
                bulkBackup[type] = null; // Clear backup after restoration
                headerCheck.checked = false; // Keep unchecked since it might be a mixed state now
            }
        } else {
            // No backup exists (e.g. they uncheck a state that was already empty or manually filled)
            if (confirm(`ยกเลิกบริการเสริมทั้งหมดในหมวด ${currentServiceTab}?`)) {
                currentItems.forEach(s => {
                    if (!s.options) s.options = {};
                    if (type === 'ar') s.options.ar = false;
                    if (type === 'ar-track') s.options.arTracking = false;
                    if (type === 'ins') s.options.insurance = false;
                    s.fee = (s.serviceType === 'CUSTOM' || parseFloat(s.weight) > 0) ? calculateBaseFee(s.serviceType, s.weight, s.options) : '';
                });
            } else {
                headerCheck.checked = true;
                return;
            }
        }
    }

    // Strictly enforce tracking number step (+2 for AR 12/8 baht, +1 when off) so AR & tracking never desync
    const needsStepRerun = (type === 'ar' && currentServiceTab === 'EMS') || (type === 'ar-track' && currentServiceTab === 'REG');
    if (needsStepRerun && currentItems.length > 1) {
        const firstParsed = parseTracking(currentItems[0].trackingFormatted);
        if (firstParsed && firstParsed.prefix && !isNaN(firstParsed.num)) {
            const allOn = currentItems.every(s => type === 'ar' ? s.options?.ar : s.options?.arTracking);
            const allOff = currentItems.every(s => type === 'ar' ? !s.options?.ar : !s.options?.arTracking);
            if (allOn || allOff) {
                const newStep = allOn ? 2 : 1;
                let cur = firstParsed.num;
                currentItems.forEach((s) => {
                    const dStr = cur.toString().padStart(8, '0');
                    const cd = calculateCheckDigit(dStr);
                    s.trackingFormatted = formatTrackingNumber(firstParsed.prefix, dStr, cd);
                    cur += newStep;
                });
                const nextStr = cur.toString().padStart(8, '0');
                if (digitsInput) digitsInput.value = nextStr;
                if (num8StartInput) num8StartInput.value = nextStr;
            }
        }
    }
    
    saveToDB();
    renderShipments();
    updateSummary();
    saveHistory();
};

savePrefixBtn.onclick = async () => {
    const val = prefixInput.value.trim().toUpperCase();
    if (!val) return;
    
    if (!settings.defaultPrefixes) settings.defaultPrefixes = {};
    let list = settings.defaultPrefixes[currentServiceTab] || [];
    if (!Array.isArray(list)) list = [list];
    
    // Add to list if not exists
    if (!list.includes(val)) {
        list.unshift(val); // Add to front
        
        // Limit: 2 for standard, 10 for CUSTOM (reverted as requested)
        const max = (currentServiceTab === 'CUSTOM') ? 10 : 2;
        if (list.length > max) list = list.slice(0, max);
        
        settings.defaultPrefixes[currentServiceTab] = list;
        await saveToDB('settings', settings);
    }
    
    prefixHelpText.style.display = 'none';
    updatePrefixListUI();
    
    const oldBg = savePrefixBtn.style.background;
    savePrefixBtn.style.background = '#86efac';
    setTimeout(() => {
        savePrefixBtn.style.background = oldBg;
    }, 500);
};

// Settings Modal Backup & Rollback logic (v7.7.7-custom)
let settingsBackup = null;

function populateSettingsUI() {
    document.getElementById('set-date').value = settings.date || '';
    document.getElementById('set-session').value = settings.session || '';
    document.getElementById('set-company').value = settings.company || '';
    document.getElementById('set-address').value = settings.address || '';
    
    // Set mobile phone (with backward compatibility migration)
    settings.mobilePhone = settings.mobilePhone || (settings.phone && !settings.phone.includes('ต่อ') ? settings.phone : '') || '';
    document.getElementById('set-phone').value = settings.mobilePhone;
    
    // Set values in dedicated inputs
    document.getElementById('set-cash-thp').value = settings.cashThp || '';
    document.getElementById('set-cash-member-name').value = settings.cashMemberName || '';
    document.getElementById('set-credit-license').value = settings.creditLicense || '';
    document.getElementById('set-credit-thp').value = settings.creditThp || '';
    document.getElementById('set-credit-member-name').value = settings.creditMemberName || '';
    document.getElementById('set-meter-number').value = settings.meterNumber || '';
    document.getElementById('set-meter-license').value = settings.meterLicense || '';
    
    // Load Office Phone settings for Credit
    document.getElementById('set-credit-use-office').checked = settings.creditUseOffice || false;
    document.getElementById('set-credit-office-phone').value = settings.creditOfficePhone || '';
    document.getElementById('set-credit-office-ext').value = settings.creditOfficeExt || '';
    document.getElementById('credit-office-wrapper').style.display = settings.creditUseOffice ? 'flex' : 'none';
    
    // Load Office Phone settings for Meter
    document.getElementById('set-meter-use-office').checked = settings.meterUseOffice || false;
    document.getElementById('set-meter-office-phone').value = settings.meterOfficePhone || '';
    document.getElementById('set-meter-office-ext').value = settings.meterOfficeExt || '';
    document.getElementById('meter-office-wrapper').style.display = settings.meterUseOffice ? 'flex' : 'none';
    
    // Bind checkbox event listeners to toggle wrappers in settings UI
    document.getElementById('set-credit-use-office').onchange = (e) => {
        document.getElementById('credit-office-wrapper').style.display = e.target.checked ? 'flex' : 'none';
    };
    document.getElementById('set-meter-use-office').onchange = (e) => {
        document.getElementById('meter-office-wrapper').style.display = e.target.checked ? 'flex' : 'none';
    };

    // Bind real-time input listeners
    document.getElementById('set-cash-thp').oninput = validatePaymentLicenseRealtime;
    document.getElementById('set-credit-thp').oninput = validatePaymentLicenseRealtime;

    document.getElementById('set-payment-type').value = settings.paymentType || 'เงินสด';
    togglePaymentFields(settings.paymentType || 'เงินสด');
    setFuelSurcharge.checked = settings.fuelSurcharge;
    document.getElementById('set-post-office').value = settings.postOffice || 'ไปรษณีย์กลาง 10501';
    document.getElementById('settings-home-zip').value = settings.homeZip || '';
    
    document.getElementById('set-show-sig-names').checked = settings.showSignatureNames || false;
    document.getElementById('set-res-name').value = settings.responsibleName || '';
    document.getElementById('set-sender-name').value = settings.senderName || '';
    document.getElementById('settings-home-zip').value = settings.homeZip || '';
    document.getElementById('sig-names-fields').style.display = settings.showSignatureNames ? 'block' : 'none';
    document.getElementById('set-exclude-island-ems').checked = settings.excludeIslandEMS || false;
    document.getElementById('set-exclude-island-eco').checked = settings.excludeIslandEco || false;
    const setPreview2570 = document.getElementById('set-preview-special-area-2570');
    const ruleStatusEl = document.getElementById('special-area-rule-status');
    if (setPreview2570) {
        const official2570 = isSpecialArea2570OfficiallyActive();
        setPreview2570.checked = official2570 || !!settings.previewSpecialArea2570;
        setPreview2570.disabled = official2570;
        if (ruleStatusEl) {
            if (official2570) {
                ruleStatusEl.innerHTML = '✅ <b>บังคับใช้เกณฑ์พื้นที่พิเศษ 2570 อย่างเป็นทางการแล้ว</b> (ปิดหลักเกณฑ์เดิมออกจากระบบ — เก็บไว้เป็นข้อมูลอ้างอิงในคู่มือเท่านั้น)';
                ruleStatusEl.style.color = '#065f46';
            } else if (settings.previewSpecialArea2570) {
                ruleStatusEl.innerHTML = '🧪 <b>กำลังเปิดโหมดทดลองใช้เกณฑ์ 2570 ล่วงหน้า</b> (อัตราปกติ +20฿ / อัตราพิเศษ: ท่องเที่ยว +20฿, ห่างไกล +40฿, เกาะ +50฿)';
                ruleStatusEl.style.color = '#b45309';
            } else {
                ruleStatusEl.innerHTML = '📌 สถานะปัจจุบัน: <b>ใช้เกณฑ์เดิม (+20฿ ทุกพื้นที่)</b> • เมื่อถึง 1 ม.ค. 2570 ระบบจะเปิดใช้เกณฑ์ใหม่และปิดเกณฑ์เดิมอัตโนมัติ';
                ruleStatusEl.style.color = '#1e3a8a';
            }
        }
    }
    const cfChk = document.getElementById('set-show-carry-forward');
    const pfChk = document.getElementById('set-show-post-family');
    if (pfChk) pfChk.checked = (settings.showPostFamily !== false);
    const cfFields = document.getElementById('carry-forward-fields');
    const cfInit = document.getElementById('set-carry-forward-initial');
    if (cfChk) {
        cfChk.checked = settings.showCarryForward || false;
        cfChk.onchange = () => {
            if (cfFields) cfFields.style.display = cfChk.checked ? 'block' : 'none';
        };
    }
    if (cfFields) cfFields.style.display = settings.showCarryForward ? 'block' : 'none';
    if (cfInit) cfInit.value = settings.carryForwardInitial || 0;
    const cfPosEl = document.getElementById('set-carry-forward-position');
    if (cfPosEl) cfPosEl.value = settings.carryForwardPosition || 'summary';
    
    document.getElementById('set-special-ems-enabled').checked = settings.specialEmsEnabled || false;
    document.getElementById('set-special-ems-package').value = settings.specialEmsPackage || 'A12';
    document.getElementById('admin-special-ems-fields').style.display = settings.specialEmsEnabled ? 'flex' : 'none';

    // License Key UI
    const licKeyEl = document.getElementById('set-license-key');
    if (licKeyEl) {
        licKeyEl.value = settings.specialEmsLicenseKey || '';
        updateLicenseKeyStatus();
    }

    // Logo setup
    document.getElementById('set-logo-width').value = settings.logoWidth || 150;
    document.getElementById('logo-width-val').textContent = (settings.logoWidth || 150) + 'px';
    document.getElementById('set-logo-align').value = settings.logoAlign || 'left';
    updateLogoPreview();

    // Meter setup
    document.getElementById('set-meter-desc').value = settings.meterDescending || 0;
    document.getElementById('set-meter-asc').value = settings.meterAscending || 0;
    updateTopupHistoryUI();
    document.getElementById('meter-settings-fields').style.display = (settings.paymentType === 'เครื่องประทับไปรษณียากร') ? 'block' : 'none';

    // Load weight hiding checkboxes (v7.5.7)
    const hideWeightList = settings.hideWeightServices || ['ORD', 'PRINTED'];
    document.querySelectorAll('.hide-weight-chk').forEach(chk => {
        const type = chk.dataset.type;
        chk.checked = hideWeightList.includes(type);
    });

    if (!reportMonthInput.value) {
        const now = new Date();
        reportMonthInput.value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    }

    // Lock/Unlock Meter Inputs if there are active unsaved shipments in the table
    const hasUnsavedShipments = shipments.length > 0;
    const descInput = document.getElementById('set-meter-desc');
    const ascInput = document.getElementById('set-meter-asc');
    const topupBtn = document.getElementById('btn-topup');
    const topupDateInput = document.getElementById('topup-date');
    const topupAmountInput = document.getElementById('topup-amount');
    
    let warningEl = document.getElementById('meter-unsaved-warning');
    if (!warningEl) {
        warningEl = document.createElement('div');
        warningEl.id = 'meter-unsaved-warning';
        warningEl.style.fontSize = '0.75rem';
        warningEl.style.color = '#ef4444';
        warningEl.style.marginTop = '0.5rem';
        warningEl.style.fontWeight = 'bold';
        warningEl.style.lineHeight = '1.3';
        const meterSettingsContainer = document.getElementById('meter-settings-fields');
        if (meterSettingsContainer) {
            meterSettingsContainer.insertBefore(warningEl, meterSettingsContainer.firstChild.nextSibling);
        }
    }

    if (hasUnsavedShipments) {
        descInput.disabled = true;
        ascInput.disabled = true;
        topupBtn.disabled = true;
        topupDateInput.disabled = true;
        topupAmountInput.disabled = true;
        warningEl.innerHTML = '⚠️ ไม่สามารถแก้ไขยอดเงินหรือเติมเงินชั่วคราวได้ เนื่องจากมีพัสดุรอส่งอยู่ในตารางนำส่งขณะนี้ กรุณาบันทึกหรือเคลียร์รายการพัสดุในตารางก่อนปรับปรุงยอดเงินครับ';
        warningEl.style.display = 'block';
    } else {
        descInput.disabled = false;
        ascInput.disabled = false;
        topupBtn.disabled = false;
        topupDateInput.disabled = false;
        topupAmountInput.disabled = false;
        warningEl.style.display = 'none';
    }
}

function rollbackSettings() {
    if (settingsBackup) {
        settings = settingsBackup;
        settingsBackup = null;
        updateLogoPreview();
        updateMeterStatus();
    }
    settingsModal.style.display = 'none';
}

settingsBtn.onclick = () => {
    settingsBackup = JSON.parse(JSON.stringify(settings));
    populateSettingsUI();
    settingsModal.style.display = 'flex';
};

closeSettingsBtn.onclick = rollbackSettings;

window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && settingsModal.style.display === 'flex') {
        rollbackSettings();
    }
});

// 📠 Postage Meter Transaction & Adjustment Manager logic (v8.0.1-custom)
const meterTxModal = document.getElementById('meter-transaction-modal');
const btnMeterAdjustment = document.getElementById('btn-meter-adjustment');
const closeMeterTxModal = document.getElementById('close-meter-tx-modal');
const txDateInput = document.getElementById('tx-date');
const txServiceSelect = document.getElementById('tx-service-select');
const txServiceCustomGroup = document.getElementById('tx-service-custom-group');
const txServiceCustom = document.getElementById('tx-service-custom');
const txTrackingGroup = document.getElementById('tx-tracking-group');
const txTracking = document.getElementById('tx-tracking');
const txType = document.getElementById('tx-type');
const txQuantity = document.getElementById('tx-quantity');
const txAmount = document.getElementById('tx-amount');
const btnSaveMeterTx = document.getElementById('btn-save-meter-tx');
const meterTxHistoryList = document.getElementById('meter-tx-history-list');

// Open / Close modal
if (btnMeterAdjustment) {
    btnMeterAdjustment.onclick = () => {
        if (!settings.meterAdjustments) settings.meterAdjustments = [];
        
        // Set default date to local today
        const now = new Date();
        const tzOffset = now.getTimezoneOffset() * 60000;
        txDateInput.value = (new Date(now - tzOffset)).toISOString().split('T')[0];
        
        // Reset inputs
        txServiceSelect.value = 'ธรรมดา/สิ่งพิมพ์';
        txServiceCustomGroup.style.display = 'none';
        txServiceCustom.value = '';
        txTrackingGroup.style.display = 'none';
        txTracking.value = '';
        txType.value = 'ใช้งานนอกระบบ';
        txQuantity.value = '1';
        txAmount.value = '';
        
        renderMeterTransactions();
        meterTxModal.style.display = 'flex';
    };
}

if (closeMeterTxModal) {
    closeMeterTxModal.onclick = () => {
        meterTxModal.style.display = 'none';
    };
}

// Toggle custom service input field and tracking number group
if (txServiceSelect) {
    txServiceSelect.onchange = () => {
        const serviceVal = txServiceSelect.value;
        const showTracking = (serviceVal !== 'ธรรมดา/สิ่งพิมพ์' && serviceVal !== 'จดหมายระหว่างประเทศ');
        
        txServiceCustomGroup.style.display = (serviceVal === 'อื่นๆ') ? 'flex' : 'none';
        txTrackingGroup.style.display = showTracking ? 'flex' : 'none';
        
        if (serviceVal === 'อื่นๆ') {
            txServiceCustom.focus();
        } else if (showTracking) {
            txTracking.focus();
        }
    };
}

// Automatically calculate package quantity based on tracking numbers entered
if (txTracking) {
    txTracking.oninput = () => {
        const text = txTracking.value.trim().toUpperCase();
        if (!text) {
            txQuantity.value = '1';
            return;
        }
        
        // 1. Check for standard 13-character tracking codes (e.g. EJ123456789TH)
        const trackingRegex = /[A-Z]{2}\d{9}[A-Z]{2}/g;
        const matches = text.match(trackingRegex);
        
        if (matches) {
            if (matches.length >= 2 && (text.includes('-') || text.includes('ถึง') || text.includes('TO'))) {
                const first = matches[0];
                const last = matches[matches.length - 1];
                
                // Sequence is the first 8 digits (excluding check digit at index 8 of the 9-digit block)
                const seq1 = parseInt(first.substring(2, 10), 10);
                const seq2 = parseInt(last.substring(2, 10), 10);
                
                if (!isNaN(seq1) && !isNaN(seq2)) {
                    const count = Math.abs(seq2 - seq1) + 1;
                    if (count > 0 && count <= 2000) {
                        txQuantity.value = count.toString();
                        return;
                    }
                }
            } else {
                txQuantity.value = matches.length.toString();
                return;
            }
        }
        
        // 2. Fallback to raw 8-9 digit number ranges (e.g. 123456789 - 123456800 or 12345678 - 12345680)
        const numberRegex = /\b\d{8,9}\b/g;
        const numMatches = text.match(numberRegex);
        if (numMatches) {
            if (numMatches.length >= 2 && (text.includes('-') || text.includes('ถึง') || text.includes('TO'))) {
                const firstNumStr = numMatches[0];
                const lastNumStr = numMatches[numMatches.length - 1];
                
                // If it's a 9-digit number range, we extract the first 8 digits as sequence (in case of check digit)
                const s1 = parseInt(firstNumStr.length === 9 ? firstNumStr.substring(0, 8) : firstNumStr, 10);
                const s2 = parseInt(lastNumStr.length === 9 ? lastNumStr.substring(0, 8) : lastNumStr, 10);
                
                if (!isNaN(s1) && !isNaN(s2)) {
                    const count = Math.abs(s2 - s1) + 1;
                    if (count > 0 && count <= 2000) {
                        txQuantity.value = count.toString();
                        return;
                    }
                }
            } else {
                txQuantity.value = numMatches.length.toString();
                return;
            }
        }
        
        txQuantity.value = '1';
    };
}

// Save transaction
if (btnSaveMeterTx) {
    btnSaveMeterTx.onclick = async () => {
        const dateVal = txDateInput.value;
        const amountVal = parseFloat(txAmount.value);
        const qtyVal = parseInt(txQuantity.value) || 1;
        const typeVal = txType.value;
        const sessionVal = document.querySelector('input[name="tx-session"]:checked').value;
        
        let serviceVal = txServiceSelect.value;
        if (serviceVal === 'อื่นๆ') {
            serviceVal = txServiceCustom.value.trim() || 'อื่นๆ';
        }
        
        const trackingVal = (txServiceSelect.value !== 'ธรรมดา/สิ่งพิมพ์' && txServiceSelect.value !== 'จดหมายระหว่างประเทศ') ? txTracking.value.trim() : '';
        
        if (!dateVal) {
            alert('⚠️ กรุณาระบุวันที่ทำรายการ');
            return;
        }
        if (isNaN(amountVal) || amountVal <= 0) {
            alert('⚠️ กรุณาระบุจำนวนเงินที่ถูกต้อง (มากกว่า 0 บาท)');
            txAmount.focus();
            return;
        }
        if (qtyVal < 1) {
            alert('⚠️ จำนวนพัสดุต้องไม่ต่ำกว่า 1 ชิ้น');
            txQuantity.focus();
            return;
        }

        // Deduct from Descending, Add to Ascending
        settings.meterDescending = (settings.meterDescending || 0) - amountVal;
        settings.meterAscending = (settings.meterAscending || 0) + amountVal;
        
        if (!settings.meterAdjustments) settings.meterAdjustments = [];
        
        // Push transaction
        const tx = {
            id: 'TX-' + Date.now(),
            date: dateVal,
            session: sessionVal,
            type: typeVal,
            service: serviceVal,
            tracking: trackingVal, // Save tracking info
            qty: qtyVal,
            amount: amountVal
        };
        settings.meterAdjustments.push(tx);
        
        await saveToDB('settings', settings);
        
        // Reset inputs
        txAmount.value = '';
        txServiceCustom.value = '';
        txTracking.value = '';
        txQuantity.value = '1';
        
        updateMeterStatus();
        renderMeterTransactions();
        
        // Brief success indicator
        const origText = btnSaveMeterTx.innerHTML;
        btnSaveMeterTx.innerHTML = '✅ บันทึกสำเร็จ!';
        btnSaveMeterTx.style.background = '#10b981';
        setTimeout(() => {
            btnSaveMeterTx.innerHTML = origText;
            btnSaveMeterTx.style.background = '#0284c7';
        }, 1200);
    };
}

// Render history list inside modal
function renderMeterTransactions() {
    if (!meterTxHistoryList) return;
    meterTxHistoryList.innerHTML = '';
    
    const list = settings.meterAdjustments || [];
    // Sort descending by date, then ID
    const sorted = [...list].sort((a, b) => {
        if (a.date !== b.date) {
            return b.date.localeCompare(a.date);
        }
        return b.id.localeCompare(a.id);
    });
    
    if (sorted.length === 0) {
        meterTxHistoryList.innerHTML = `
            <tr>
                <td colspan="6" style="padding: 15px; text-align: center; color: #94a3b8;">ยังไม่มีประวัติการหักเงิน/ปรับยอดแมนนวล</td>
            </tr>
        `;
        return;
    }
    
    sorted.forEach(tx => {
        const tr = document.createElement('tr');
        tr.style.borderBottom = '1px solid #f1f5f9';
        
        const typeColor = tx.type === 'ปรับปรุงยอดเงินขาด' ? '#be123c' : '#1e293b';
        const typeLabel = tx.type === 'ปรับปรุงยอดเงินขาด' ? '⚠️ ปรับยอดเงินขาด' : '📋 คีย์นอก';
        
        tr.innerHTML = `
            <td style="padding: 8px 10px;">${tx.date}<br><span style="color: #64748b; font-size: 0.7rem; font-weight: bold;">รอบ${tx.session}</span></td>
            <td style="padding: 8px 10px; color: ${typeColor}; font-weight: 600;">${typeLabel}</td>
            <td style="padding: 8px 10px; font-weight: 500;">
                ${tx.service}
                ${tx.tracking ? `<br><span style="color: #0284c7; font-size: 0.7rem; font-weight: bold;">${tx.tracking}</span>` : ''}
            </td>
            <td style="padding: 8px 10px; text-align: right; font-weight: 600;">${tx.qty.toLocaleString()}</td>
            <td style="padding: 8px 10px; text-align: right; font-weight: bold; color: #be123c;">-${tx.amount.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})} บ.</td>
            <td style="padding: 8px 10px; text-align: center;">
                <button type="button" class="btn-icon delete-tx-btn" data-id="${tx.id}" style="padding: 2px 6px; background: #fff1f2; color: #ef4444; border: 1px solid #fecaca; border-radius: 4px; font-size: 0.7rem; cursor: pointer; display: inline-flex; align-items: center; justify-content: center;" title="ลบรายการนี้เพื่อคืนยอดเงิน">🗑️</button>
            </td>
        `;
        meterTxHistoryList.appendChild(tr);
    });
    
    // Bind delete events
    document.querySelectorAll('.delete-tx-btn').forEach(btn => {
        btn.onclick = async (e) => {
            const id = e.currentTarget.dataset.id;
            const tx = settings.meterAdjustments.find(t => t.id === id);
            if (!tx) return;
            
            if (confirm(`⚠️ ยืนยันการลบประวัติรายการนี้?\n\n(ยอดเงินที่เคยหักไปจำนวน ${tx.amount.toLocaleString()} บาท จะถูกกู้คืนกลับเข้าเครื่องประทับอัตโนมัติ)`)) {
                // Refund
                settings.meterDescending = (settings.meterDescending || 0) + tx.amount;
                settings.meterAscending = (settings.meterAscending || 0) - tx.amount;
                
                // Filter out
                settings.meterAdjustments = settings.meterAdjustments.filter(t => t.id !== id);
                
                await saveToDB('settings', settings);
                updateMeterStatus();
                renderMeterTransactions();
            }
        };
    });
}

// Bind Escape key event to close this modal too
window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && meterTxModal.style.display === 'flex') {
        meterTxModal.style.display = 'none';
    }
});

// Warn user of unsaved changes on tab close/refresh (v7.7.7-custom)
window.addEventListener('beforeunload', (e) => {
    const hasUnsavedSettings = settingsBackup !== null;
    const hasUnsavedShipments = shipments.length > 0;
    
    if (hasUnsavedSettings || hasUnsavedShipments) {
        e.preventDefault();
        e.returnValue = '⚠️ คุณยังไม่ได้บันทึกข้อมูลนำส่งหรือตั้งค่าการใช้งาน หากปิดหรือรีเฟรชหน้าจอนี้ ข้อมูลจะสูญหายทันที';
    }
});

// Postal Service Guide Modal Initialization
const postalGuideBtn = document.getElementById('postal-guide-btn');
const postalGuideModal = document.getElementById('postal-guide-modal');
const closeGuideBtn = document.getElementById('close-guide-btn');

postalGuideBtn.onclick = () => {
    postalGuideModal.style.display = 'flex';
};

closeGuideBtn.onclick = () => {
    postalGuideModal.style.display = 'none';
};

postalGuideModal.onclick = (e) => {
    if (e.target === postalGuideModal) {
        postalGuideModal.style.display = 'none';
    }
};

window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && postalGuideModal.style.display === 'flex') {
        postalGuideModal.style.display = 'none';
    }
});

// Guide Modal Tabs Navigation
const guideTabs = document.querySelectorAll('.guide-tab');
const guideSections = document.querySelectorAll('.guide-section');

guideTabs.forEach(tab => {
    tab.onclick = () => {
        // Remove active class from all tabs
        guideTabs.forEach(t => {
            t.classList.remove('active');
            t.style.borderBottomColor = 'transparent';
            t.style.color = '#64748b';
        });
        
        // Add active class to clicked tab
        tab.classList.add('active');
        tab.style.borderBottomColor = 'var(--primary-color)';
        tab.style.color = 'var(--primary-color)';
        
        // Hide all sections
        guideSections.forEach(sec => sec.style.display = 'none');
        
        // Show selected section
        const targetSec = document.getElementById(`guide-sec-${tab.dataset.guide}`);
        if (targetSec) {
            targetSec.style.display = 'block';
        }
    };
});

// Brochure Toggle View Image Handler
const toggleViewBtns = document.querySelectorAll('.toggle-view-btn');
toggleViewBtns.forEach(btn => {
    btn.onclick = () => {
        const parentSec = btn.closest('.guide-section');
        const imgViewer = parentSec.querySelector('.brochure-img-viewer');
        if (imgViewer.style.display === 'none' || !imgViewer.style.display) {
            imgViewer.style.display = 'block';
            if (!btn.dataset.originalHtml) {
                btn.dataset.originalHtml = btn.innerHTML;
            }
            btn.innerHTML = '❌ ซ่อนรูปภาพแผ่นพับ';
            btn.style.backgroundColor = '#fee2e2';
            btn.style.color = '#ef4444';
            btn.style.borderColor = '#fecaca';
        } else {
            imgViewer.style.display = 'none';
            btn.innerHTML = btn.dataset.originalHtml || '📷 ดูโบรชัวร์ต้นฉบับ';
            btn.style.backgroundColor = '#eff6ff';
            btn.style.color = '#1d4ed8';
            btn.style.borderColor = '#bfdbfe';
        }
    };
});

saveSettingsBtn.onclick = async () => {
    settings.date = document.getElementById('set-date').value;
    settings.session = document.getElementById('set-session').value;
    settings.company = document.getElementById('set-company').value;
    settings.address = document.getElementById('set-address').value;
    
    const paymentType = document.getElementById('set-payment-type').value;
    const phoneInput = document.getElementById('set-phone');
    const rawMobile = phoneInput.value.trim();
    const mobileDigits = rawMobile.replace(/\D/g, '');

    // Validate phone number constraints based on payment type and office selection
    let needsMobileValidation = false;
    let needsOfficeValidation = false;
    let officePhoneVal = '';
    let officeExtVal = '';

    if (paymentType === 'เงินสด') {
        needsMobileValidation = true;
    } else if (paymentType === 'เงินเชื่อ') {
        const useOffice = document.getElementById('set-credit-use-office').checked;
        if (useOffice) {
            needsOfficeValidation = true;
            officePhoneVal = document.getElementById('set-credit-office-phone').value.trim();
            officeExtVal = document.getElementById('set-credit-office-ext').value.trim();
        } else {
            needsMobileValidation = true;
        }
    } else if (paymentType === 'เครื่องประทับไปรษณียากร') {
        const useOffice = document.getElementById('set-meter-use-office').checked;
        if (useOffice) {
            needsOfficeValidation = true;
            officePhoneVal = document.getElementById('set-meter-office-phone').value.trim();
            officeExtVal = document.getElementById('set-meter-office-ext').value.trim();
        } else {
            needsMobileValidation = true;
        }
    }

    if (needsMobileValidation) {
        if (mobileDigits.length !== 10) {
            alert(`⚠️ เบอร์โทรศัพท์มือถือต้องมีครบ 10 หลัก\n\n(ขณะนี้กรอกมา ${mobileDigits.length} หลัก: "${rawMobile}")\nกรุณาตรวจสอบและกรอกให้ถูกต้องครับ`);
            phoneInput.focus();
            return;
        }
    }

    if (needsOfficeValidation) {
        const officeDigits = officePhoneVal.replace(/\D/g, '');
        if (officeDigits.length !== 9) {
            alert(`⚠️ เบอร์โทรศัพท์สำนักงานต้องมีครบ 9 หลัก\n\n(ขณะนี้กรอกมา ${officeDigits.length} หลัก: "${officePhoneVal}")\nกรุณาตรวจสอบและกรอกให้ถูกต้องครับ`);
            const officeInputId = paymentType === 'เงินเชื่อ' ? 'set-credit-office-phone' : 'set-meter-office-phone';
            document.getElementById(officeInputId).focus();
            return;
        }
    }

    // Validate payment type constraints
    if (paymentType === 'เงินสด') {
        const thp = document.getElementById('set-cash-thp').value.trim();
        const digits = thp.replace(/\D/g, '');
        if (digits.length > 8) {
            alert('⚠️ เลขสมาชิก Post Family ต้องไม่เกิน 8 หลัก');
            return;
        }
    } else if (paymentType === 'เงินเชื่อ') {
        const creditLicense = document.getElementById('set-credit-license').value.trim();
        if (!creditLicense) {
            alert('⚠️ สำหรับประเภทเงินเชื่อ กรุณาระบุ "ใบอนุญาตพิเศษที่"');
            return;
        }
        const thp = document.getElementById('set-credit-thp').value.trim();
        const digits = thp.replace(/\D/g, '');
        if (digits.length > 8) {
            alert('⚠️ เลขสมาชิก Post Family ต้องไม่เกิน 8 หลัก');
            return;
        }
    } else if (paymentType === 'เครื่องประทับไปรษณียากร') {
        const meterNumber = document.getElementById('set-meter-number').value.trim();
        const meterLicense = document.getElementById('set-meter-license').value.trim();
        if (!meterNumber || !meterLicense) {
            alert('⚠️ สำหรับเครื่องประทับไปรษณียากร กรุณาระบุทั้ง "เลขหมายอนุญาต" และ "ใบอนุญาตที่" ให้ครบถ้วน');
            return;
        }
    }

    settings.paymentType = paymentType;
    settings.cashThp = document.getElementById('set-cash-thp').value.trim();
    settings.cashMemberName = document.getElementById('set-cash-member-name').value.trim();
    settings.creditLicense = document.getElementById('set-credit-license').value.trim();
    settings.creditThp = document.getElementById('set-credit-thp').value.trim();
    settings.creditMemberName = document.getElementById('set-credit-member-name').value.trim();
    settings.meterNumber = document.getElementById('set-meter-number').value.trim();
    settings.meterLicense = document.getElementById('set-meter-license').value.trim();

    // Save phone properties
    settings.mobilePhone = rawMobile;
    settings.creditUseOffice = document.getElementById('set-credit-use-office').checked;
    settings.creditOfficePhone = document.getElementById('set-credit-office-phone').value.trim();
    settings.creditOfficeExt = document.getElementById('set-credit-office-ext').value.trim();
    settings.meterUseOffice = document.getElementById('set-meter-use-office').checked;
    settings.meterOfficePhone = document.getElementById('set-meter-office-phone').value.trim();
    settings.meterOfficeExt = document.getElementById('set-meter-office-ext').value.trim();

    if (paymentType === 'เงินสด') {
        settings.phone = rawMobile;
    } else if (paymentType === 'เงินเชื่อ') {
        if (settings.creditUseOffice) {
            settings.phone = settings.creditOfficePhone + (settings.creditOfficeExt ? ` ต่อ ${settings.creditOfficeExt}` : '');
        } else {
            settings.phone = rawMobile;
        }
    } else if (paymentType === 'เครื่องประทับไปรษณียากร') {
        if (settings.meterUseOffice) {
            settings.phone = settings.meterOfficePhone + (settings.meterOfficeExt ? ` ต่อ ${settings.meterOfficeExt}` : '');
        } else {
            settings.phone = rawMobile;
        }
    }

    // Map settings.license for backward compatibility
    if (paymentType === 'เงินสด') {
        settings.license = settings.cashThp;
    } else if (paymentType === 'เงินเชื่อ') {
        let lic = settings.creditLicense;
        if (settings.creditThp) {
            lic += (lic ? ', ' : '') + settings.creditThp;
        }
        settings.license = lic;
    } else if (paymentType === 'เครื่องประทับไปรษณียากร') {
        settings.license = settings.meterLicense;
    }
    settings.fuelSurcharge = setFuelSurcharge.checked;
    settings.postOffice = document.getElementById('set-post-office').value || 'ไปรษณีย์กลาง 10501';
    
    settings.showSignatureNames = document.getElementById('set-show-sig-names').checked;
    settings.responsibleName = document.getElementById('set-res-name').value;
    settings.senderName = document.getElementById('set-sender-name').value;
    settings.homeZip = document.getElementById('settings-home-zip').value;
    settings.excludeIslandEMS = document.getElementById('set-exclude-island-ems').checked;
    settings.excludeIslandEco = document.getElementById('set-exclude-island-eco').checked;
    const setPreview2570Save = document.getElementById('set-preview-special-area-2570');
    if (setPreview2570Save) {
        settings.previewSpecialArea2570 = isSpecialArea2570OfficiallyActive() ? true : !!setPreview2570Save.checked;
    }
    const cfChkSave = document.getElementById('set-show-carry-forward');
    const pfChkSave = document.getElementById('set-show-post-family');
    if (pfChkSave) settings.showPostFamily = pfChkSave.checked;
    const cfInitSave = document.getElementById('set-carry-forward-initial');
    if (cfChkSave) settings.showCarryForward = cfChkSave.checked;
    if (cfInitSave) settings.carryForwardInitial = parseFloat(cfInitSave.value) || 0;
    const cfPosSave = document.getElementById('set-carry-forward-position');
    if (cfPosSave) settings.carryForwardPosition = cfPosSave.value || 'summary';
    
    settings.specialEmsEnabled = document.getElementById('set-special-ems-enabled').checked;
    settings.specialEmsPackage = document.getElementById('set-special-ems-package').value;
    const keyInput = document.getElementById('set-license-key');
    if (keyInput) settings.specialEmsLicenseKey = keyInput.value.trim().toUpperCase();
    // Auto-apply package from key if valid
    if (settings.specialEmsLicenseKey) {
        const keyR = validateLicenseKey(settings.specialEmsLicenseKey);
        if (keyR && keyR.valid) {
            settings.specialEmsEnabled = true;
            settings.specialEmsPackage = keyR.pkgCode;
        }
    }

    settings.logoWidth = parseInt(document.getElementById('set-logo-width').value) || 150;
    settings.logoAlign = document.getElementById('set-logo-align').value;
    // Note: settings.logo is updated directly on file select
    
    settings.meterDescending = parseFloat(document.getElementById('set-meter-desc').value) || 0;
    settings.meterAscending = parseFloat(document.getElementById('set-meter-asc').value) || 0;

    // Save weight hiding settings (v7.5.7)
    const hideWeightList = [];
    document.querySelectorAll('.hide-weight-chk').forEach(chk => {
        if (chk.checked) {
            hideWeightList.push(chk.dataset.type);
        }
    });
    settings.hideWeightServices = hideWeightList;

    // Recalculate remote surcharge and fees of all active shipments based on new settings
    for (let s of shipments) {
        if (s.serviceType === 'EMS') {
            if (!s.options) s.options = {};
            s.options.isSpecialEms = isSpecialEmsActive();
            s.options.specialEmsPackage = settings.specialEmsPackage || 'A12';
        }
        if (!s.options) s.options = {};
        const zipMatch = s.destination ? s.destination.match(/\d{5}/) : null;
        const zip = zipMatch ? zipMatch[0] : null;
        s.options.zip = zip;
        const isRemoteZip = zip && !!REMOTE_AREAS[zip];
        const homeZipGroup = settings.homeZip ? REMOTE_AREAS[settings.homeZip] : null;
        const zipGroup = zip ? REMOTE_AREAS[zip] : null;
        const sameGroup = zipGroup && homeZipGroup && zipGroup === homeZipGroup;

        if (isRemoteZip && !sameGroup) {
            const isIsland = PARTIAL_REMOTE_ZIPS.includes(zip);
            if (isIsland && ((s.serviceType === 'EMS' && settings.excludeIslandEMS) || (s.serviceType === 'ECO' && settings.excludeIslandEco))) {
                s.options.isRemote = false;
                s.isIsland = true;
            } else {
                s.options.isRemote = true;
                s.isIsland = isIsland;
            }
        } else {
            s.options.isRemote = false;
            s.isIsland = false;
        }

        // Recalculate fee
        let calcW = s.weight;
        if (s.options.dimensions) {
            const { w, l, h } = s.options.dimensions;
            if (w > 0 && l > 0 && h > 0) {
                const volWeight = Math.ceil((w * l * h) / 6000) * 1000;
                calcW = Math.max(s.weight, volWeight);
            }
        }
        let base = calculateBaseFee(s.serviceType, calcW, s.options);
        if (settings.fuelSurcharge && (s.serviceType === 'EMS' || s.serviceType === 'ECO')) {
            base += 3;
        }
        s.fee = (s.serviceType === 'CUSTOM' || parseFloat(s.weight) > 0) ? base : '';
    }

    await saveToDB('settings', settings);
    await saveToDB('shipments', shipments);
    settingsBackup = null; // Clear backup on successful save
    settingsModal.style.display = 'none';
    if (archiveFilterType) {
        archiveFilterType.value = settings.paymentType || 'เงินสด';
    }
    updatePreview();
    updateMeterStatus();
    renderShipments();
    updateSummary();
    renderStats();
    renderArchiveView();
    alert('บันทึกการตั้งค่าสำเร็จ');
};

function validatePaymentLicenseRealtime() {
    const paymentType = document.getElementById('set-payment-type').value;
    const key = (settings.specialEmsLicenseKey || '').trim().toUpperCase();
    const keyR = key ? validateLicenseKey(key) : null;
    
    const cashStatus = document.getElementById('cash-license-status');
    const creditStatus = document.getElementById('credit-license-status');
    if (cashStatus) cashStatus.innerHTML = '';
    if (creditStatus) creditStatus.innerHTML = '';
    
    if (paymentType === 'เงินสด') {
        const thpVal = document.getElementById('set-cash-thp').value.trim();
        const digitsOnly = thpVal.replace(/\D/g, '');
        
        if (digitsOnly.length > 8) {
            cashStatus.innerHTML = `<span style="color: #dc2626;">❌ เลขสมาชิกต้องไม่เกิน 8 หลัก</span>`;
            return;
        }
        
        const thpMatch = thpVal.match(/(?:THP-)?(\d{8})/i);
        const thpNum = thpMatch ? thpMatch[1] : null;
        
        if (keyR && keyR.valid) {
            if (thpNum === keyR.thpNum) {
                cashStatus.innerHTML = `<span style="color: #059669;">✓ เลขสมาชิกตรงกับ License Key (เรทพิเศษ ${keyR.pkgCode} เปิดใช้งานแล้ว)</span>`;
            } else if (!thpVal) {
                cashStatus.innerHTML = `<span style="color: #d97706;">⚠️ กรุณาใส่ข้อมูลเลขสมาชิก Post Family</span>`;
            } else {
                cashStatus.innerHTML = `<span style="color: #dc2626;">❌ ข้อมูล Post Family ไม่ตรงตามสิทธิ์</span>`;
            }
        } else if (key) {
            cashStatus.innerHTML = `<span style="color: #dc2626;">❌ มีการระบุ License Key แต่คีย์ไม่ถูกต้องหรือหมดอายุ</span>`;
        } else {
            cashStatus.innerHTML = '';
        }
    } else if (paymentType === 'เงินเชื่อ') {
        const thpVal = document.getElementById('set-credit-thp').value.trim();
        const digitsOnly = thpVal.replace(/\D/g, '');
        
        if (digitsOnly.length > 8) {
            creditStatus.innerHTML = `<span style="color: #dc2626;">❌ เลขสมาชิกต้องไม่เกิน 8 หลัก</span>`;
            return;
        }
        
        const thpMatch = thpVal.match(/(?:THP-)?(\d{8})/i);
        const thpNum = thpMatch ? thpMatch[1] : null;
        
        if (keyR && keyR.valid) {
            if (thpNum === keyR.thpNum) {
                creditStatus.innerHTML = `<span style="color: #059669;">✓ เลขสมาชิกตรงกับ License Key (เรทพิเศษ ${keyR.pkgCode} เปิดใช้งานแล้วสำหรับเงินเชื่อ)</span>`;
            } else if (!thpVal) {
                creditStatus.innerHTML = `<span style="color: #d97706;">⚠️ กรุณาใส่ข้อมูลเลขสมาชิก Post Family</span>`;
            } else {
                creditStatus.innerHTML = `<span style="color: #dc2626;">❌ ข้อมูล Post Family ไม่ตรงตามสิทธิ์</span>`;
            }
        } else if (key) {
            creditStatus.innerHTML = `<span style="color: #dc2626;">❌ มีการระบุ License Key แต่คีย์ไม่ถูกต้องหรือหมดอายุ</span>`;
        } else {
            creditStatus.innerHTML = '';
        }
    }
}

function togglePaymentFields(val) {
    // Hide all payment fields
    document.querySelectorAll('.payment-fields').forEach(el => el.style.display = 'none');
    
    // Show selected payment fields
    if (val === 'เงินสด') {
        const cashEl = document.getElementById('license-fields-cash');
        if (cashEl) cashEl.style.display = 'block';
    } else if (val === 'เงินเชื่อ') {
        const creditEl = document.getElementById('license-fields-credit');
        if (creditEl) creditEl.style.display = 'block';
        
        // Dynamic visibility of Credit THP wrapper based on presence of License Key
        const hasKey = !!(settings.specialEmsLicenseKey || '').trim();
        const creditThpWrapper = document.getElementById('credit-thp-wrapper');
        if (creditThpWrapper) {
            creditThpWrapper.style.display = hasKey ? 'block' : 'none';
        }
    } else if (val === 'เครื่องประทับไปรษณียากร') {
        const meterEl = document.getElementById('license-fields-meter');
        if (meterEl) meterEl.style.display = 'block';
    }
    
    validatePaymentLicenseRealtime();
}

document.getElementById('set-payment-type').addEventListener('change', (e) => {
    const val = e.target.value;
    const oldVal = settings.paymentType || 'เงินสด';
    
    if (val !== oldVal && shipments.length > 0) {
        alert(`⚠️ ไม่สามารถเปลี่ยนประเภทการชำระเงินได้เนื่องจากมีข้อมูลพัสดุค้างอยู่ในตาราง ${shipments.length} รายการ\n\nกรุณาจัดการพิมพ์ใบนำส่ง/ใบสรุปเพื่อปิดยอด หรือลบข้อมูลพัสดุชุดเดิมออกจากตารางให้เรียบร้อยก่อนทำการเปลี่ยนประเภทการชำระเงิน`);
        // Wrap in setTimeout to ensure browser repaints and visually reverts select value to oldVal
        setTimeout(() => {
            e.target.value = oldVal;
        }, 50);
        return;
    }
    
    document.getElementById('meter-settings-fields').style.display = (val === 'เครื่องประทับไปรษณียากร') ? 'block' : 'none';
    togglePaymentFields(val);
});



function updateTopupHistoryUI() {
    const historyDiv = document.getElementById('topup-history');
    if (!settings.meterTopUps || settings.meterTopUps.length === 0) {
        historyDiv.innerHTML = '<div style="text-align: center; color: #94a3b8; padding: 5px;">ไม่มีประวัติการเติมเงิน</div>';
        return;
    }
    historyDiv.innerHTML = settings.meterTopUps.slice().reverse().map(t => {
        const thaiDate = new Date(t.date).toLocaleDateString('th-TH', { year: 'numeric', month: 'short', day: 'numeric' });
        return `<div style="display: flex; justify-content: space-between; border-bottom: 1px solid #f1f5f9; padding: 3px 0;">
            <span>${thaiDate}</span>
            <span style="color: #059669; font-weight: bold;">+${t.amount.toLocaleString('en-US', {minimumFractionDigits: 2})} ฿</span>
        </div>`;
    }).join('');
}

document.getElementById('topup-amount').oninput = (e) => {
    const btn = document.getElementById('btn-topup');
    if (e.target.value.trim() !== '') {
        btn.style.display = 'block';
    } else {
        btn.style.display = 'none';
    }
};

document.getElementById('btn-topup').onclick = () => {
    const dateVal = document.getElementById('topup-date').value;
    const amountVal = parseFloat(document.getElementById('topup-amount').value);
    
    if (!dateVal || isNaN(amountVal) || amountVal <= 0) {
        alert('กรุณาระบุวันที่และจำนวนเงินให้ถูกต้อง');
        return;
    }
    
    if (!settings.meterTopUps) settings.meterTopUps = [];
    settings.meterTopUps.push({ date: dateVal, amount: amountVal });
    
    const descInput = document.getElementById('set-meter-desc');
    let currentDesc = parseFloat(descInput.value) || 0;
    currentDesc += amountVal;
    descInput.value = currentDesc.toFixed(2);
    
    document.getElementById('topup-date').value = '';
    document.getElementById('topup-amount').value = '';
    document.getElementById('btn-topup').style.display = 'none';
    
    updateTopupHistoryUI();
};

document.getElementById('set-show-sig-names').onchange = (e) => {
    document.getElementById('sig-names-fields').style.display = e.target.checked ? 'block' : 'none';
};

// Logo Upload Logic
document.getElementById('set-logo-file').onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (event) => {
        settings.logo = event.target.result;
        updateLogoPreview();
    };
    reader.readAsDataURL(file);
};

document.getElementById('set-logo-clear').onclick = () => {
    settings.logo = null;
    document.getElementById('set-logo-file').value = '';
    updateLogoPreview();
};

document.getElementById('set-logo-width').oninput = (e) => {
    const val = e.target.value;
    document.getElementById('logo-width-val').textContent = val + 'px';
    document.getElementById('logo-preview-img').style.width = val + 'px';
};

document.getElementById('set-logo-align').onchange = (e) => {
    const val = e.target.value;
    const container = document.getElementById('logo-preview-container');
    if (val === 'left') container.style.textAlign = 'left';
    else if (val === 'center') container.style.textAlign = 'center';
    else if (val === 'right') container.style.textAlign = 'right';
};

document.getElementById('export-data-btn').onclick = async () => {
    const db = await initDB();
    const archives = await loadAllArchives();
    const data = await new Promise((resolve) => {
        const tx = db.transaction('data', 'readonly');
        const store = tx.objectStore('data');
        const req = store.getAll();
        const keysReq = store.getAllKeys();
        req.onsuccess = () => {
            keysReq.onsuccess = () => {
                const result = {};
                keysReq.result.forEach((key, i) => result[key] = req.result[i]);
                resolve(result);
            };
        };
    });

    const backup = {
        version: "5.1.1",
        exportDate: new Date().toISOString(),
        settings: settings,
        archives: archives,
        data: data
    };

    const jsonContent = JSON.stringify(backup, null, 2);
    const defaultName = `ThaiPost_Backup_${CURRENT_ORG_ID ? CURRENT_ORG_ID + '_' : ''}${new Date().toISOString().substring(0, 10)}.json`;
    let savedFileName = defaultName;

    if (typeof window.showSaveFilePicker === 'function') {
        try {
            const handle = await window.showSaveFilePicker({
                id: 'tpb-backup-folder',
                suggestedName: defaultName,
                types: [{
                    description: 'TPB Backup File (.json)',
                    accept: { 'application/json': ['.json'] }
                }]
            });
            const writable = await handle.createWritable();
            await writable.write(jsonContent);
            await writable.close();
            savedFileName = handle.name || defaultName;
        } catch (err) {
            if (err && err.name === 'AbortError') return; // User cancelled Save As dialog
            console.warn('showSaveFilePicker fallback:', err);
            const blob = new Blob([jsonContent], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = defaultName;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        }
    } else {
        const blob = new Blob([jsonContent], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = defaultName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        if (!settings.backupLocationNote) settings.backupLocationNote = 'โฟลเดอร์ Downloads ของเครื่อง';
    }

    settings.lastBackupAt = Date.now();
    settings.lastBackupFileName = savedFileName;
    await saveToDB('settings', settings);
    const bannerEl = document.getElementById('backup-reminder-banner');
    if (bannerEl) bannerEl.style.display = 'none';
    if (typeof window.refreshLastBackupInfoUI === 'function') window.refreshLastBackupInfoUI();

    alert(`✅ สำรองข้อมูลสำเร็จ!\n\n📄 ชื่อไฟล์: ${savedFileName}${settings.backupLocationNote ? `\n📁 ตำแหน่งที่บันทึกไว้: ${settings.backupLocationNote}` : ''}\n\n(ระบบจะจำโฟลเดอร์ล่าสุดให้สำหรับการสำรองครั้งถัดไป)`);
};

document.getElementById('import-data-btn').onclick = () => {
    document.getElementById('import-data-file').click();
};

document.getElementById('import-data-file').onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (!confirm('คำเตือน: การนำเข้าข้อมูลจะเขียนทับข้อมูลและการตั้งค่าปัจจุบันทั้งหมด!\n\nคุณต้องการดำเนินการต่อหรือไม่?')) {
        e.target.value = '';
        return;
    }

    const reader = new FileReader();
    reader.onload = async (event) => {
        try {
            const backup = JSON.parse(event.target.result);
            
            // Basic validation
            if (!backup.archives || !backup.settings || !backup.data) {
                throw new Error('รูปแบบไฟล์สำรองไม่ถูกต้อง');
            }

            const db = await initDB();
            
            // 1. Clear and Restore 'data' store (settings, shipments, history etc.)
            const txData = db.transaction('data', 'readwrite');
            const dataStore = txData.objectStore('data');
            await new Promise((resolve) => {
                dataStore.clear().onsuccess = () => {
                    for (const [key, val] of Object.entries(backup.data)) {
                        dataStore.put(val, key);
                    }
                    // Also explicitly ensure the current 'settings' from JSON are saved
                    dataStore.put(backup.settings, 'settings');
                    resolve();
                };
            });

            // 2. Clear and Restore 'archives' store
            const txArchive = db.transaction('archives', 'readwrite');
            const archiveStore = txArchive.objectStore('archives');
            await new Promise((resolve) => {
                archiveStore.clear().onsuccess = () => {
                    backup.archives.forEach(arc => archiveStore.put(arc));
                    resolve();
                };
            });

            alert('นำเข้าข้อมูลสำเร็จ! ระบบจะทำการรีโหลดหน้าเว็บบูรณะข้อมูลใหม่');
            location.reload();

        } catch (err) {
            console.error(err);
            alert('เกิดข้อผิดพลาดในการนำเข้าข้อมูล: ' + err.message);
        }
    };
    reader.readAsText(file);
    e.target.value = ''; // Reset for next selection
};


function updateLogoPreview() {
    const container = document.getElementById('logo-preview-container');
    const img = document.getElementById('logo-preview-img');
    const controls = document.getElementById('logo-controls');
    const clearBtn = document.getElementById('set-logo-clear');
    
    if (settings.logo) {
        img.src = settings.logo;
        img.style.width = settings.logoWidth + 'px';
        container.style.display = 'block';
        controls.style.display = 'block';
        clearBtn.style.display = 'inline-block';
        
        // Match align preview
        const val = settings.logoAlign;
        if (val === 'left') container.style.textAlign = 'left';
        else if (val === 'center') container.style.textAlign = 'center';
        else if (val === 'right') container.style.textAlign = 'right';
    } else {
        container.style.display = 'none';
        controls.style.display = 'none';
        clearBtn.style.display = 'none';
    }
}

// --- NAVIGATION & ARCHIVE VIEW ---
navDashboard.onclick = () => {
    navDashboard.style.borderBottomColor = 'var(--primary-color)';
    navDashboard.style.color = 'white';
    navArchive.style.borderBottomColor = 'transparent';
    navArchive.style.color = '#cbd5e1';
    viewDashboard.style.display = 'flex';
    viewArchive.style.display = 'none';
    currentView = 'dashboard';
};

navArchive.onclick = () => {
    navArchive.style.borderBottomColor = 'var(--primary-color)';
    navArchive.style.color = 'white';
    navDashboard.style.borderBottomColor = 'transparent';
    navDashboard.style.color = '#cbd5e1';
    viewDashboard.style.display = 'none';
    viewArchive.style.display = 'flex';
    currentView = 'archive';
    
    // set to current month if empty
    if (!reportMonthInput.value) {
        const now = new Date();
        reportMonthInput.value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    }
    if (archiveFilterType) {
        archiveFilterType.value = settings.paymentType || 'เงินสด';
    }
    renderArchiveView();
    renderStats();
};

reportMonthInput.onchange = () => {
    renderArchiveView();
    renderStats();
};

const archiveFilterType = document.getElementById('archive-filter-type');
archiveFilterType.onchange = () => {
    renderArchiveView();
    renderStats();
};

async function renderStats() {
    const archives = await loadAllArchives();
    const monthStr = reportMonthInput.value; // "YYYY-MM"
    if (!monthStr) return; // Don't run if no month selected

    const statsPayment = document.getElementById('stats-payment-types');
    const statsYearly = document.getElementById('stats-yearly');
    if (!statsPayment || !statsYearly) return;
    
    // Monthly Stats
    const filterType = archiveFilterType.value;
    const monthlyArchives = archives.filter(a => a.date && a.date.startsWith(monthStr) && !a.isBackup);
    const payGroup = { 'เงินสด': 0, 'เงินเชื่อ': 0, 'เครื่องประทับไปรษณียากร': 0 };
    
    monthlyArchives.forEach(a => {
        if (!a.items) return;
        const pType = a.paymentType || 'เงินสด'; // fallback
        const fee = a.items.reduce((s, item) => s + (parseFloat(item.fee) || 0), 0);
        if (payGroup.hasOwnProperty(pType)) payGroup[pType] += fee;
    });
    
    const filteredStats = (filterType === 'ทั้งหมด') 
        ? Object.entries(payGroup) 
        : Object.entries(payGroup).filter(([type]) => type === filterType);

    statsPayment.innerHTML = filteredStats.map(([type, total]) => `
        <div style="display: flex; justify-content: space-between; border-bottom: 1px solid #f1f5f9; padding: 4px 0;">
            <span style="font-weight: 600;">${type}:</span>
            <span style="color: #0f766e; font-weight: bold;">${total.toLocaleString()}</span>
        </div>
    `).join('');

    // Yearly Stats
    const currentYear = monthStr.substring(0, 4);
    const yearlyArchives = archives.filter(a => a.date && a.date.startsWith(currentYear) && !a.isBackup);
    const yearTotal = yearlyArchives.reduce((s, a) => {
        if (!a.items) return s;
        return s + a.items.reduce((sum, item) => sum + (parseFloat(item.fee) || 0), 0);
    }, 0);
    const yearItems = yearlyArchives.reduce((s, a) => s + (a.items ? a.items.reduce((sum, item) => sum + (item.isOrdinaryBulk ? (parseInt(item.quantity) || 1) : 1), 0) : 0), 0);

    statsYearly.innerHTML = `
        <div style="background: #f8fafc; padding: 10px; border-radius: 6px;">
            <div style="font-size: 1.25rem; font-weight: bold; color: var(--primary-color);">${yearTotal.toLocaleString()}</div>
            <div style="font-size: 0.85rem; margin-top: 5px;">จำนวนชิ้นทั้งหมด: <b>${yearItems.toLocaleString()}</b> ชิ้น</div>
        </div>
    `;
}

window.closeArchiveBillDetail = () => {
    const selects = document.querySelectorAll('.view-batch-select');
    selects.forEach(sel => {
        sel.value = "";
        sel.dispatchEvent(new Event('change'));
    });
    const panel = document.getElementById('archive-bill-detail-panel');
    if (panel) {
        panel.style.display = 'none';
    }
};

window.editArchiveBatch = async (batchId, batches) => {
    if (!batchId) return;
    const batch = batches.find(b => b.id === batchId);
    if (!batch) return;
    
    // Check if we need to auto-backup active shipments on dashboard
    if (shipments.length > 0) {
        const activeBatchIdx = batches.findIndex(b => b.id === batchId);
        const batchLabel = batches[activeBatchIdx] && !batches[activeBatchIdx].isBackup ? `บิลที่ ${activeBatchIdx + 1}` : 'บิล';
        if (!confirm(`ต้องการโหลดรายการนี้เข้าไปในแผงควบคุมหลักใช่หรือไม่?\n\n(ระบบตรวจพบพัสดุเดิมค้างอยู่บนจอหลักจำนวน ${shipments.length} รายการ ระบบจะทำการ [สำรองข้อมูลเดิมให้อัตโนมัติ] ไปยังประวัติรายงานก่อนเพื่อความปลอดภัย)`)) return;
        
        // Perform Auto-Backup of dashboard state
        const backupId = 'M-BACKUP-' + Date.now();
        const dateStr = new Date().toISOString();
        await saveArchive({
            id: backupId,
            date: dateStr,
            items: [...shipments],
            paymentType: settings.paymentType,
            isBackup: true,
            remarks: `ระบบสำรองอัตโนมัติก่อนแก้ไข ${batchLabel}`
        });
    } else {
        if (!confirm('ต้องการโหลดรายการนี้เข้าไปในแผงควบคุมหลัก เพื่อแก้ไขและพิมพ์ใช่หรือไม่?')) return;
    }
    
    shipments = [...batch.items];
    history = [JSON.parse(JSON.stringify(shipments))];
    historyIndex = 0;
    editingArchiveId = batchId;
    
    await Promise.all([
        saveToDB('shipments', shipments),
        saveToDB('history', history),
        saveToDB('historyIndex', historyIndex),
        saveToDB('editingArchiveId', editingArchiveId)
    ]);
    
    // Re-sync global state to be safe
    await initApp(); 

    navDashboard.click(); // switch to dashboard view
    
    setTimeout(() => {
        renderShipments();
        updateSummary();
        updateHistoryButtons();
        updatePreview();
    }, 50);
};

window.deleteArchiveBatch = async (batchId, batches) => {
    if (!batchId) return;
    const batch = batches.find(b => b.id === batchId);
    if (!batch) return;
    
    const passcode = prompt('🔑 กรุณากรอกรหัสผ่านเพื่อยืนยันการลบประวัติบิลนี้ (รหัสผ่านเริ่มต้น: 10501):');
    if (passcode === null) return; // cancelled
    if (passcode !== '10501') {
        alert('❌ รหัสผ่านไม่ถูกต้อง ไม่สามารถลบข้อมูลบิลประวัติได้ครับ');
        return;
    }
    
    if (!confirm(`⚠️ ยืนยันการลบประวัติบิลนี้ออกจากระบบ?\n\n(หากระบบชำระเงินเป็นเครื่องประทับไปรษณียากร ยอดเงินที่หักไปจะถูกคืนกลับเข้าเครื่องประทับฯ อัตโนมัติ)`)) return;
    
    // Refund meter balance if applicable
    if (batch.paymentType === 'เครื่องประทับไปรษณียากร') {
        const refundFee = batch.items.reduce((sum, item) => sum + (parseFloat(item.fee) || 0), 0);
        settings.meterDescending += refundFee;
        settings.meterAscending -= refundFee;
        await saveToDB('settings', settings);
        updateMeterStatus();
    }
    
    await deleteArchive(batchId);
    alert('🗑️ ลบข้อมูลบิลประวัติและคืนยอดเครื่องประทับฯ เรียบร้อยแล้วครับ!');
    
    await renderStats();
    await renderArchiveView();
};

async function updateArchiveBillDetail(batchId, batches) {
    const panel = document.getElementById('archive-bill-detail-panel');
    if (!panel) return;
    
    if (!batchId) {
        panel.style.display = 'none';
        return;
    }
    
    const batch = batches.find(b => b.id === batchId);
    if (!batch) {
        panel.style.display = 'none';
        return;
    }
    
    // Group and calculate detailed fee per service type
    const serviceGroups = {};
    let totalItems = 0;
    let totalFee = 0;
    
    batch.items.forEach(item => {
        const svc = item.serviceType === 'CUSTOM' ? (item.customServiceName || 'อื่นๆ') : item.serviceType;
        const fee = parseFloat(item.fee) || 0;
        const qty = item.isOrdinaryBulk ? (parseInt(item.quantity) || 1) : 1;
        
        if (!serviceGroups[svc]) {
            serviceGroups[svc] = { count: 0, totalFee: 0 };
        }
        serviceGroups[svc].count += qty;
        serviceGroups[svc].totalFee += fee;
        
        totalItems += qty;
        totalFee += fee;
    });
    
    const timeStr = batch.date ? new Date(batch.date).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) + ' น.' : '-';
    const dateStr = batch.date ? new Date(batch.date).toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' }) : '-';
    
    let meterInfo = '';
    if (batch.meterBefore && batch.meterAfter) {
        meterInfo = `
            <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 10px; font-size: 0.85rem; color: #166534; display: flex; gap: 15px; margin-top: 10px;">
                <span>📠 <b>เครื่องประทับ:</b></span>
                <span><b>ก่อนปิดยอด:</b> ${batch.meterBefore.desc.toLocaleString()} บ.</span>
                <span><b>หลังปิดยอด:</b> ${batch.meterAfter.desc.toLocaleString()} บ.</span>
                <span><b>ใช้ไปในบิลนี้:</b> ${totalFee.toLocaleString()} บ.</span>
            </div>
        `;
    }
    
    let html = `
        <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #f1f5f9; padding-bottom: 12px; margin-bottom: 15px; flex-wrap: wrap; gap: 10px;">
            <div style="display: flex; gap: 12px; align-items: flex-start; flex-wrap: wrap;">
                <button onclick="closeArchiveBillDetail()" style="background: #f1f5f9; color: #475569; border: 1px solid #cbd5e1; border-radius: 8px; padding: 6px 12px; font-size: 0.8rem; font-weight: bold; cursor: pointer; transition: all 0.2s; display: flex; align-items: center; gap: 4px; height: 36px; margin-top: 4px;" onmouseover="this.style.background='#e2e8f0'" onmouseout="this.style.background='#f1f5f9'">
                    ✕ ปิดหน้านี้
                </button>
                <button class="detail-edit-btn" style="background: #e0f2fe; color: #0284c7; border: 1px solid #bae6fd; border-radius: 8px; padding: 6px 12px; font-size: 0.8rem; font-weight: bold; cursor: pointer; transition: all 0.2s; display: flex; align-items: center; gap: 4px; height: 36px; margin-top: 4px;" onmouseover="this.style.background='#bae6fd'" onmouseout="this.style.background='#e0f2fe'">
                    ✏️ แก้ไข / พิมพ์
                </button>
                <button class="detail-delete-btn" style="background: #fee2e2; color: #ef4444; border: 1px solid #fecaca; border-radius: 8px; padding: 6px 12px; font-size: 0.8rem; font-weight: bold; cursor: pointer; transition: all 0.2s; display: flex; align-items: center; gap: 4px; height: 36px; margin-top: 4px;" onmouseover="this.style.background='#fecaca'" onmouseout="this.style.background='#fee2e2'">
                    🗑️ ลบข้อมูลบิลนี้
                </button>
                <div>
                    <h3 style="margin: 0; color: #1e293b; font-size: 1.15rem; font-weight: bold; display: flex; align-items: center; gap: 6px;">
                        📄 รายละเอียดบิลนำส่ง <span style="background: #e0f2fe; color: #0369a1; font-size: 0.75rem; padding: 2px 8px; border-radius: 12px; font-weight: bold;">${batch.isBackup ? '🔄 สำรองอัตโนมัติ' : 'รายการปกติ'}</span>
                    </h3>
                    <p style="margin: 4px 0 0 0; color: #64748b; font-size: 0.8rem;">
                        📅 วันที่: <b>${dateStr}</b> เวลา <b>${timeStr}</b> | 💳 การชำระเงิน: <b>${batch.paymentType || 'เงินสด'}</b>
                    </p>
                </div>
            </div>
            <div style="display: flex; gap: 12px; align-items: center;">
                <div style="background: #fdf2f8; border: 1.5px solid #fbcfe8; border-radius: 8px; padding: 6px 12px; text-align: right;">
                    <span style="font-size: 0.7rem; color: #db2777; display: block; font-weight: bold;">จำนวนทั้งหมด</span>
                    <strong style="font-size: 1.1rem; color: #be123c;">${totalItems.toLocaleString()} <span style="font-size: 0.75rem; font-weight: normal; color: #64748b;">ชิ้น</span></strong>
                </div>
                <div style="background: #f0fdf4; border: 1.5px solid #bbf7d0; border-radius: 8px; padding: 6px 12px; text-align: right;">
                    <span style="font-size: 0.7rem; color: #16a34a; display: block; font-weight: bold;">ยอดเงินรวมบิลนี้</span>
                    <strong style="font-size: 1.1rem; color: #15803d;">${totalFee.toLocaleString()} <span style="font-size: 0.75rem; font-weight: normal; color: #64748b;">บาท</span></strong>
                </div>
            </div>
        </div>
        
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 15px;">
            <!-- Service Breakdown Table -->
            <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px;">
                <h4 style="margin: 0 0 8px 0; color: #475569; font-size: 0.85rem; font-weight: bold; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px;">📊 แจกแจงยอดบริการ</h4>
                <table style="width: 100%; border-collapse: collapse; font-size: 0.85rem;">
                    <thead>
                        <tr style="color: #64748b; font-weight: bold; text-align: left;">
                            <th style="padding: 4px 0;">ประเภทบริการ</th>
                            <th style="text-align: right; padding: 4px 0;">จำนวน (ชิ้น)</th>
                            <th style="text-align: right; padding: 4px 0;">ค่าบริการ (บาท)</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${Object.keys(serviceGroups).sort().map(svc => {
                            const g = serviceGroups[svc];
                            return `
                                <tr style="border-bottom: 1px dashed #e2e8f0;">
                                     <td style="padding: 6px 0; font-weight: 600; color: #1e293b;">${svc}</td>
                                     <td style="text-align: right; padding: 6px 0; color: #475569;">${g.count.toLocaleString()}</td>
                                     <td style="text-align: right; padding: 6px 0; font-weight: bold; color: #0f766e;">${g.totalFee.toLocaleString()}</td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            </div>
            
            <!-- Quick item search within this bill -->
            <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; display: flex; flex-direction: column; gap: 8px;">
                <h4 style="margin: 0; color: #475569; font-size: 0.85rem; font-weight: bold; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px;">🔍 ตรวจสอบรายการในบิล</h4>
                <div style="max-height: 180px; overflow-y: auto; font-size: 0.78rem; display: flex; flex-direction: column; gap: 4px; padding-right: 4px;">
                    ${batch.items.map((item, i) => {
                        const insBadge = item.options?.insurance ? ' 🛡️' : '';
                        const arBadge = item.options?.ar || item.options?.arTracking ? ' ✉️ AR' : '';
                        const details = [item.weight ? item.weight + ' กรัม' : '', item.fee ? item.fee + ' บ.' : ''].filter(Boolean).join(' | ');
                        return `
                            <div style="display: flex; justify-content: space-between; align-items: center; background: white; padding: 5px 8px; border-radius: 4px; border: 1px solid #e2e8f0; gap: 8px;">
                                <div style="font-family: monospace; font-weight: bold; color: #0f172a;">${i+1}. ${item.trackingFormatted || '-'}</div>
                                <div style="color: #475569; text-align: right;">${item.recipient || 'ไม่ระบุผู้รับ'}${insBadge}${arBadge} (${details})</div>
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
        </div>
        ${meterInfo}
    `;
    
    panel.innerHTML = html;
    
    // Attach event listeners
    const editBtn = panel.querySelector('.detail-edit-btn');
    const deleteBtn = panel.querySelector('.detail-delete-btn');
    if (editBtn) {
        editBtn.onclick = () => window.editArchiveBatch(batchId, batches);
    }
    if (deleteBtn) {
        deleteBtn.onclick = () => window.deleteArchiveBatch(batchId, batches);
    }
    
    panel.style.display = 'block';
}

async function renderArchiveView() {
    const detailPanel = document.getElementById('archive-bill-detail-panel');
    if (detailPanel) detailPanel.style.display = 'none';

    const monthStr = reportMonthInput.value; // "YYYY-MM"
    if (!monthStr) return;
    
    // Optimized: Only load data for this month from DB index
    let filtered = await loadArchivesByMonth(monthStr);
    
    const filterType = archiveFilterType.value;
    if (filterType !== 'ทั้งหมด') {
        filtered = filtered.filter(a => (a.paymentType || 'เงินสด') === filterType);
    }
    
    // group by day
    const dayGroups = {};
    filtered.forEach(a => {
        const day = a.date.substring(0, 10); // YYYY-MM-DD
        if (!dayGroups[day]) dayGroups[day] = [];
        dayGroups[day].push(a);
    });
    
    const days = Object.keys(dayGroups).sort();
    
    let totalEmsCount = 0, totalEmsFee = 0;
    let totalOtherCount = 0, totalOtherFee = 0;
    
    archiveList.innerHTML = '';
    
    if (days.length === 0) {
        archiveList.innerHTML = `<tr><td colspan="7" style="text-align: center; padding: 20px;">ไม่มีข้อมูลประวัติในเดือนนี้</td></tr>`;
    }
    
    days.forEach(day => {
        let dayEmsCount = 0, dayEmsFee = 0;
        let dayOtherCount = 0, dayOtherFee = 0;
        
        const batches = dayGroups[day];
        
        batches.forEach(b => {
            b.items.forEach(item => {
                const fee = parseFloat(item.fee) || 0;
                if (isEMSGroup(item)) {
                    dayEmsCount++;
                    dayEmsFee += fee;
                } else {
                    dayOtherCount++;
                    dayOtherFee += fee;
                }
            });
        });
        
        totalEmsCount += dayEmsCount;
        totalEmsFee += dayEmsFee;
        totalOtherCount += dayOtherCount;
        totalOtherFee += dayOtherFee;
        
        const dayTotalFee = dayEmsFee + dayOtherFee;
        
        const displayDate = new Date(day).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
        
        const tr = document.createElement('tr');
        tr.style.borderBottom = "1px solid #e2e8f0";
        tr.innerHTML = `
            <td style="text-align: center; padding: 12px; font-weight: 600;">${displayDate}</td>
            <td style="text-align: right; padding: 12px; color: #be123c;">${dayEmsCount.toLocaleString()}</td>
            <td style="text-align: right; padding: 12px; color: #be123c; border-right: 1px solid #e2e8f0;">${dayEmsFee.toLocaleString()}</td>
            <td style="text-align: right; padding: 12px; color: #0369a1;">${dayOtherCount.toLocaleString()}</td>
            <td style="text-align: right; padding: 12px; color: #0369a1; border-right: 1px solid #e2e8f0;">${dayOtherFee.toLocaleString()}</td>
            <td style="text-align: right; padding: 12px; font-weight: bold; color: #0f766e;">${dayTotalFee.toLocaleString()}</td>
            <td style="text-align: center; padding: 12px; min-width: 250px;">
                <div style="display: flex; flex-direction: column; align-items: center; gap: 6px; justify-content: center;">
                    <select class="view-batch-select" style="padding: 6px; border-radius: 6px; border: 1px solid #cbd5e1; width: 100%; max-width: 240px; font-size: 0.85rem; height: 32px; background: white; cursor: pointer;">
                        <option value="">-- เลือกรายการบิล --</option>
                        ${batches.map((b, idx) => {
                            let typeStr = b.isBackup ? '🔄 สำรองอัตโนมัติ' : `บิลที่ ${idx + 1}`;
                            let timeStr = '';
                            if (b.date) {
                                try {
                                    const d = new Date(b.date);
                                    const h = String(d.getHours()).padStart(2, '0');
                                    const m = String(d.getMinutes()).padStart(2, '0');
                                    timeStr = ` [เวลา ${h}:${m}]`;
                                } catch(e) {}
                            }
                            let meterStr = '';
                            if (b.meterAfter) {
                                meterStr = ` [แถวบน: ${(b.meterAfter.desc || 0).toLocaleString()} บ. / แถวล่าง: ${(b.meterAfter.asc || 0).toLocaleString()}]`;
                            }
                            let remarkStr = b.remarks ? ` - ${b.remarks}` : '';
                            return `<option value="${b.id}">${typeStr}${timeStr} (${b.items.length} รายการ)${meterStr}${remarkStr}</option>`;
                        }).join('')}
                    </select>
                    <div style="display: flex; gap: 6px; justify-content: center; width: 100%;">
                        <button class="btn-icon edit-batch-btn" style="display: none; background: #e0f2fe; color: #0284c7; font-weight: bold; padding: 5px 12px; font-size: 0.75rem; border: 1px solid #bae6fd; border-radius: 6px; cursor: pointer; transition: all 0.2s;" onmouseover="this.style.background='#bae6fd'" onmouseout="this.style.background='#e0f2fe'">แก้ไข / พิมพ์</button>
                        <button class="btn-icon delete-batch-btn" style="display: none; background: #fee2e2; color: #ef4444; font-weight: bold; padding: 5px 12px; font-size: 0.75rem; border: 1px solid #fecaca; border-radius: 6px; cursor: pointer; transition: all 0.2s;" onmouseover="this.style.background='#fecaca'" onmouseout="this.style.background='#fee2e2'">🗑️ ลบข้อมูล</button>
                    </div>
                </div>
            </td>
        `;
        
        const select = tr.querySelector('.view-batch-select');
        const editBtn = tr.querySelector('.edit-batch-btn');
        const deleteBtn = tr.querySelector('.delete-batch-btn');
        
        select.onchange = () => {
            const hasVal = !!select.value;
            editBtn.style.display = hasVal ? 'inline-block' : 'none';
            deleteBtn.style.display = hasVal ? 'inline-block' : 'none';
            updateArchiveBillDetail(select.value, batches);
        };
        
        editBtn.onclick = () => window.editArchiveBatch(select.value, batches);
        deleteBtn.onclick = () => window.deleteArchiveBatch(select.value, batches);
        
        archiveList.appendChild(tr);
    });
    
    document.getElementById('monthly-ems-count').textContent = totalEmsCount.toLocaleString();
    document.getElementById('monthly-ems-fee').textContent = totalEmsFee.toLocaleString();
    document.getElementById('monthly-other-count').textContent = totalOtherCount.toLocaleString();
    document.getElementById('monthly-other-fee').textContent = totalOtherFee.toLocaleString();
    document.getElementById('monthly-total-fee').textContent = (totalEmsFee + totalOtherFee).toLocaleString();

    // Update Mini Dashboard KPI Cards (v8.12.0)
    const kpiItems = totalEmsCount + totalOtherCount;
    const kpiFee = totalEmsFee + totalOtherFee;
    const kpiItemsEl = document.getElementById('kpi-month-items');
    const kpiBatchesEl = document.getElementById('kpi-month-batches');
    const kpiFeeEl = document.getElementById('kpi-month-fee');
    const kpiAvgEl = document.getElementById('kpi-month-avg');
    const kpiBarEms = document.getElementById('kpi-bar-ems');
    const kpiBarOther = document.getElementById('kpi-bar-other');
    const kpiLegend = document.getElementById('kpi-service-legend');
    const kpiBackup = document.getElementById('kpi-backup-status');

    if (kpiItemsEl) kpiItemsEl.textContent = kpiItems.toLocaleString();
    if (kpiBatchesEl) kpiBatchesEl.textContent = `${filtered.length.toLocaleString()} รอบฝากส่ง (${days.length} วัน)`;
    if (kpiFeeEl) kpiFeeEl.textContent = formatAccountingAmount(kpiFee);
    if (kpiAvgEl) kpiAvgEl.textContent = kpiItems > 0 ? `เฉลี่ย ${formatAccountingAmount(Math.round(kpiFee / kpiItems))} บาท/ชิ้น` : 'ยังไม่มีรายการในเดือนนี้';

    const emsPct = kpiItems > 0 ? Math.round((totalEmsCount / kpiItems) * 100) : 0;
    const otherPct = kpiItems > 0 ? (100 - emsPct) : 0;
    if (kpiBarEms) kpiBarEms.style.width = `${emsPct}%`;
    if (kpiBarOther) kpiBarOther.style.width = `${otherPct}%`;
    if (kpiLegend) kpiLegend.innerHTML = `<span>🔵 EMS ${emsPct}% (${totalEmsCount.toLocaleString()})</span><span>🟢 อื่นๆ ${otherPct}% (${totalOtherCount.toLocaleString()})</span>`;

    if (kpiBackup) {
        const lastBak = parseInt(localStorage.getItem('tpb_last_backup_ts') || '0', 10);
        if (lastBak > 0) {
            const diffDays = Math.floor((Date.now() - lastBak) / (1000 * 60 * 60 * 24));
            const dateStr = new Date(lastBak).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });
            kpiBackup.textContent = diffDays === 0 ? `✅ สำรองวันนี้ (${dateStr})` : (diffDays >= 7 ? `⚠️ ${diffDays} วันที่แล้ว (${dateStr})` : `✅ ${diffDays} วันที่แล้ว (${dateStr})`);
            kpiBackup.style.color = diffDays >= 7 ? '#b45309' : '#065f46';
        } else {
            kpiBackup.textContent = '⚠️ ยังไม่เคยสำรองข้อมูล';
            kpiBackup.style.color = '#b45309';
        }
    }

    renderDailyComparisonStrip(days, dayGroups);
}

function renderDailyComparisonStrip(days, dayGroups) {
    const strip = document.getElementById('archive-daily-compare-strip');
    const summaryBadge = document.getElementById('archive-cf-summary-badge');
    if (!strip) return;

    const initialCf = parseFloat(settings.carryForwardInitial) || 0;
    let runningCf = initialCf;
    let monthDepositTotal = 0;

    if (days.length === 0) {
        strip.innerHTML = `<div style="width: 100%; text-align: center; padding: 32px; background: white; border-radius: 10px; border: 1px dashed #cbd5e1; color: #64748b;">ไม่มีข้อมูลประวัติการส่งในเดือนนี้</div>`;
        if (summaryBadge) summaryBadge.style.display = 'none';
        return;
    }

    strip.innerHTML = '';

    days.forEach((day, idx) => {
        const batches = (dayGroups[day] || []).slice().sort((a, b) => new Date(a.date) - new Date(b.date));
        const activeBatches = batches.filter(b => !b.isBackup);

        let dayEmsCount = 0, dayEmsFee = 0;
        let dayOtherCount = 0, dayOtherFee = 0;

        activeBatches.forEach(b => {
            (b.items || []).forEach(item => {
                const fee = parseFloat(item.fee) || 0;
                if (isEMSGroup(item)) {
                    dayEmsCount++;
                    dayEmsFee += fee;
                } else {
                    dayOtherCount++;
                    dayOtherFee += fee;
                }
            });
        });

        const dayBroughtForward = runningCf;
        const dayDeposit = dayEmsFee + dayOtherFee;
        const dayCarriedForward = dayBroughtForward + dayDeposit;
        runningCf = dayCarriedForward;
        monthDepositTotal += dayDeposit;

        const displayDate = new Date(day).toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
        const totalItems = dayEmsCount + dayOtherCount;

        const card = document.createElement('div');
        card.style.cssText = 'min-width: 295px; max-width: 315px; flex-shrink: 0; background: white; border-radius: 12px; border: 1.5px solid #e2e8f0; box-shadow: 0 4px 10px rgba(0,0,0,0.04); display: flex; flex-direction: column; overflow: hidden;';

        let batchesHtml = '';
        activeBatches.forEach((b, bIdx) => {
            const bTime = new Date(b.date).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
            const bCount = (b.items || []).length;
            const bFee = (b.items || []).reduce((s, it) => s + (parseFloat(it.fee) || 0), 0);
            batchesHtml += `
                <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 10px; display: flex; flex-direction: column; gap: 6px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; font-size: 0.8rem;">
                        <span style="font-weight: 700; color: #334155;">ใบที่ ${bIdx + 1} <span style="font-weight: normal; color: #64748b;">(${bTime} น.)</span></span>
                        <span style="font-weight: 700; color: #0f766e;">${bFee.toLocaleString(undefined, {minimumFractionDigits: 0, maximumFractionDigits: 2})} บ.</span>
                    </div>
                    <div style="display: flex; justify-content: space-between; align-items: center; font-size: 0.72rem; color: #64748b;">
                        <span>${bCount} ชิ้น • ${b.paymentType || 'เงินสด'}</span>
                        <div style="display: flex; gap: 4px;">
                            <button type="button" class="daily-view-btn" data-bid="${b.id}" style="background: #e0f2fe; color: #0369a1; border: 1px solid #bae6fd; padding: 2px 7px; border-radius: 5px; font-size: 0.72rem; font-weight: bold; cursor: pointer;">🔍 ดู</button>
                            <button type="button" class="daily-edit-btn" data-bid="${b.id}" style="background: #fef3c7; color: #b45309; border: 1px solid #fde68a; padding: 2px 7px; border-radius: 5px; font-size: 0.72rem; font-weight: bold; cursor: pointer;">✏️ แก้ไข</button>
                        </div>
                    </div>
                </div>
            `;
        });

        card.innerHTML = `
            <div style="background: linear-gradient(135deg, #1e293b 0%, #334155 100%); color: white; padding: 10px 12px; display: flex; justify-content: space-between; align-items: center;">
                <div style="font-weight: bold; font-size: 0.92rem;">📅 ${displayDate}</div>
                <span style="background: #10b981; color: white; font-size: 0.68rem; font-weight: bold; padding: 2px 7px; border-radius: 999px;">วันที่ ${idx + 1}</span>
            </div>
            <div style="padding: 10px 12px; background: #fefce8; border-bottom: 1px solid #fde047; font-size: 0.82rem; display: flex; flex-direction: column; gap: 4px;">
                <div style="display: flex; justify-content: space-between; color: #713f12;">
                    <span>ยกมา:</span>
                    <b>${dayBroughtForward.toLocaleString(undefined, {minimumFractionDigits: 0, maximumFractionDigits: 2})} บาท</b>
                </div>
                <div style="display: flex; justify-content: space-between; color: #0369a1;">
                    <span>ฝากส่งครั้งนี้ (${totalItems} ชิ้น):</span>
                    <b>+${dayDeposit.toLocaleString(undefined, {minimumFractionDigits: 0, maximumFractionDigits: 2})} บาท</b>
                </div>
                <div style="display: flex; justify-content: space-between; border-top: 1px dashed #ca8a04; padding-top: 4px; margin-top: 2px; color: #166534; font-size: 0.9rem;">
                    <span style="font-weight: bold;">รวม / ยกไป:</span>
                    <b style="border-bottom: 2px double #166534;">${dayCarriedForward.toLocaleString(undefined, {minimumFractionDigits: 0, maximumFractionDigits: 2})} บาท</b>
                </div>
            </div>
            <div style="padding: 8px 12px; border-bottom: 1px solid #f1f5f9; display: grid; grid-template-columns: 1fr 1fr; gap: 6px; font-size: 0.75rem;">
                <div style="background: #fff1f2; color: #be123c; padding: 5px 8px; border-radius: 6px; text-align: center;">
                    <div style="font-weight: bold;">EMS</div>
                    <div>${dayEmsCount} ชิ้น • ${dayEmsFee.toLocaleString()} บ.</div>
                </div>
                <div style="background: #f0f9ff; color: #0369a1; padding: 5px 8px; border-radius: 6px; text-align: center;">
                    <div style="font-weight: bold;">อื่นๆ</div>
                    <div>${dayOtherCount} ชิ้น • ${dayOtherFee.toLocaleString()} บ.</div>
                </div>
            </div>
            <div style="padding: 10px 12px; display: flex; flex-direction: column; gap: 8px; flex: 1; max-height: 260px; overflow-y: auto;">
                ${batchesHtml || '<div style="text-align:center; color:#94a3b8; font-size:0.8rem;">ไม่มีรายการฝากส่ง</div>'}
            </div>
        `;

        card.querySelectorAll('.daily-edit-btn').forEach(btn => {
            btn.onclick = () => window.editArchiveBatch(btn.dataset.bid, batches);
        });
        card.querySelectorAll('.daily-view-btn').forEach(btn => {
            btn.onclick = () => {
                renderBillDetailPanel(btn.dataset.bid, batches);
                const detailEl = document.getElementById('archive-bill-detail-panel');
                if (detailEl) detailEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            };
        });

        strip.appendChild(card);
    });

    if (summaryBadge) {
        summaryBadge.style.display = 'inline-block';
        summaryBadge.innerHTML = `📊 ยกมาต้นเดือน: <b>${initialCf.toLocaleString()}</b> &nbsp;|&nbsp; ฝากส่งทั้งเดือน: <b>+${monthDepositTotal.toLocaleString()}</b> &nbsp;|&nbsp; รวม/ยกไป: <b style="color:#166534;">${runningCf.toLocaleString()} บาท</b>`;
    }
}

// Archive View Switcher (Monthly Table vs Left-to-Right Daily Comparison)
const archiveTabTableBtn = document.getElementById('archive-tab-table-btn');
const archiveTabDailyBtn = document.getElementById('archive-tab-daily-btn');
const archiveTableWrapper = document.getElementById('archive-table-wrapper');
const archiveDailyCompareWrapper = document.getElementById('archive-daily-compare-wrapper');

function switchArchiveSubTab(mode) {
    if (!archiveTableWrapper || !archiveDailyCompareWrapper) return;
    if (mode === 'daily') {
        archiveTableWrapper.style.display = 'none';
        archiveDailyCompareWrapper.style.display = 'block';
        if (archiveTabDailyBtn) {
            archiveTabDailyBtn.style.background = 'white';
            archiveTabDailyBtn.style.color = '#0f172a';
            archiveTabDailyBtn.style.boxShadow = '0 1px 3px rgba(0,0,0,0.1)';
        }
        if (archiveTabTableBtn) {
            archiveTabTableBtn.style.background = 'transparent';
            archiveTabTableBtn.style.color = '#475569';
            archiveTabTableBtn.style.boxShadow = 'none';
        }
    } else {
        archiveTableWrapper.style.display = 'block';
        archiveDailyCompareWrapper.style.display = 'none';
        if (archiveTabTableBtn) {
            archiveTabTableBtn.style.background = 'white';
            archiveTabTableBtn.style.color = '#0f172a';
            archiveTabTableBtn.style.boxShadow = '0 1px 3px rgba(0,0,0,0.1)';
        }
        if (archiveTabDailyBtn) {
            archiveTabDailyBtn.style.background = 'transparent';
            archiveTabDailyBtn.style.color = '#475569';
            archiveTabDailyBtn.style.boxShadow = 'none';
        }
    }
}

if (archiveTabTableBtn) archiveTabTableBtn.onclick = () => switchArchiveSubTab('table');
if (archiveTabDailyBtn) archiveTabDailyBtn.onclick = () => switchArchiveSubTab('daily');

exportCsvBtn.onclick = () => {
    const rows = Array.from(archiveList.querySelectorAll('tr'));
    if (rows.length === 0 || (rows.length === 1 && rows[0].innerText.includes('ไม่มีข้อมูล'))) return alert('ไม่มีข้อมูลสำหรับ Export');
    
    let csv = "วันที่,EMS จำนวนชิ้น,EMS ค่าบริการ,อื่นๆ จำนวนชิ้น,อื่นๆ ค่าบริการ,ยอดรวม\n";
    rows.forEach(row => {
        const cols = row.querySelectorAll('td');
        if (cols.length >= 6) {
            const date = cols[0].innerText;
            const emsC = cols[1].innerText.replace(/,/g, '');
            const emsF = cols[2].innerText.replace(/,/g, '');
            const othC = cols[3].innerText.replace(/,/g, '');
            const othF = cols[4].innerText.replace(/,/g, '');
            const tot = cols[5].innerText.replace(/,/g, '');
            csv += `"${date}",${emsC},${emsF},${othC},${othF},${tot}\n`;
        }
    });
    
    const blob = new Blob(["\ufeff" + csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `report_${reportMonthInput.value}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
};

// --- LICENSE MODAL FUNCTIONS ---
function _getKeyStatusHtml(key) {
    if (!key) return null;
    const r = validateLicenseKey(key);
    if (!r) return { bg:'#fef2f2', color:'#dc2626', border:'#fecaca', html:'❌ รูปแบบ Key ไม่ถูกต้อง หรือ Checksum ผิด' };
    if (r.expired) return { bg:'#fff7ed', color:'#c2410c', border:'#fed7aa', html:`⏰ Key หมดอายุแล้ว (${r.expiryLabel}) — THP-${r.thpNum} [${r.pkgCode}]` };
    return { bg:'#f0fdf4', color:'#166534', border:'#bbf7d0', html:`✅ Key ถูกต้อง — THP-${r.thpNum} • Package <b>${r.pkgCode}</b> • หมดอายุ ${r.expiryLabel}` };
}

// Update navbar dot + status
function updateNavLicenseDot() {
    const dot = document.getElementById('license-nav-dot');
    const btn = document.getElementById('btn-open-license');
    if (!dot || !btn) return;
    if (settings.specialEmsLicenseKey) {
        const r = validateLicenseKey(settings.specialEmsLicenseKey);
        if (r && r.valid) {
            dot.style.background = '#22c55e';
            btn.style.color = '#22c55e';
            btn.style.borderColor = '#166534';
            btn.title = `License ใช้งานได้ — THP-${r.thpNum} [${r.pkgCode}] หมดอายุ ${r.expiryLabel}`;
            return;
        } else if (r && r.expired) {
            dot.style.background = '#f97316';
            btn.style.color = '#f97316';
            btn.style.borderColor = '#c2410c';
            btn.title = 'License หมดอายุแล้ว — กดเพื่ออัปเดต';
            return;
        }
    }
    dot.style.background = '#334155';
    btn.style.color = '#94a3b8';
    btn.style.borderColor = '#334155';
    btn.title = 'ใส่ License Key เพื่อเปิดใช้ราคาพิเศษ EMS';
}

// Modal input realtime status
window.updateLicenseModalStatus = function() {
    const el = document.getElementById('license-modal-input');
    const statusEl = document.getElementById('license-modal-status');
    if (!el || !statusEl) return;
    const key = el.value.trim();
    if (!key) { statusEl.style.display = 'none'; return; }
    const info = _getKeyStatusHtml(key);
    statusEl.style.display = 'block';
    statusEl.style.background = info.bg;
    statusEl.style.color = info.color;
    statusEl.style.border = `1px solid ${info.border}`;
    statusEl.innerHTML = info.html;
};

// Save from modal
window.saveLicenseFromModal = async function() {
    const el = document.getElementById('license-modal-input');
    const statusEl = document.getElementById('license-modal-status');
    const key = el ? el.value.trim().toUpperCase() : '';
    const r = validateLicenseKey(key);
    if (!r) {
        statusEl.style.display = 'block';
        statusEl.style.background = '#fef2f2'; statusEl.style.color = '#dc2626'; statusEl.style.border = '1px solid #fecaca';
        statusEl.innerHTML = '❌ Key ไม่ถูกต้อง กรุณาตรวจสอบและลองใหม่';
        return;
    }
    if (r.expired) {
        statusEl.style.display = 'block';
        statusEl.style.background = '#fff7ed'; statusEl.style.color = '#c2410c'; statusEl.style.border = '1px solid #fed7aa';
        statusEl.innerHTML = `⏰ Key หมดอายุแล้ว (${r.expiryLabel}) — กรุณาขอ Key ใหม่จากผู้ดูแลระบบ`;
        return;
    }
    // Save key
    settings.specialEmsLicenseKey = key;
    settings.specialEmsEnabled = true;
    settings.specialEmsPackage = r.pkgCode;
    await saveToDB('settings', settings);
    
    // Check for matching THP in settings
    let currentThp = '';
    if (settings.paymentType === 'เงินสด') {
        currentThp = settings.cashThp || '';
    } else if (settings.paymentType === 'เงินเชื่อ') {
        currentThp = settings.creditThp || '';
    }
    const thpMatch = currentThp.match(/(?:THP-)?(\d{8})/i);
    const thpNum = thpMatch ? thpMatch[1] : null;

    let warningMsg = '';
    if (!thpNum) {
        warningMsg = `<br><span style="color:#d97706; font-size:0.75rem;">💡 อย่าลืมไปที่ "⚙️ ตั้งค่า" เพื่อกรอกเลขสมาชิก Post Family ให้ตรงตามสิทธิ์เพื่อเปิดใช้เรทราคาพิเศษ</span>`;
    } else if (thpNum !== r.thpNum) {
        warningMsg = `<br><span style="color:#dc2626; font-size:0.75rem;">⚠️ ข้อมูล Post Family ที่ระบุไว้ในระบบไม่ตรงตามสิทธิ์คีย์ กรุณาแก้ไขในการตั้งค่าเพื่อเปิดใช้เรทราคาพิเศษ</span>`;
    }

    // Sync settings modal fields
    const settingsKeyEl = document.getElementById('set-license-key');
    if (settingsKeyEl) settingsKeyEl.value = key;
    
    // Trigger real-time status update in settings modal if it is open
    togglePaymentFields(document.getElementById('set-payment-type').value);
    
    updateNavLicenseDot();
    updateSummary();
    renderShipments();
    updatePreview();
    
    // Show success then close
    statusEl.style.display = 'block';
    statusEl.style.background = '#f0fdf4'; statusEl.style.color = '#166534'; statusEl.style.border = '1px solid #bbf7d0';
    statusEl.innerHTML = `✅ เปิดใช้งานสำเร็จ! Package <b>${r.pkgCode}</b> — หมดอายุ ${r.expiryLabel}${warningMsg}`;
    setTimeout(() => { document.getElementById('license-modal').style.display = 'none'; }, warningMsg ? 3500 : 1800);
};

// Clear license key
window.clearLicenseKey = async function() {
    if (!confirm('ต้องการลบ License Key ออกจากระบบหรือไม่?')) return;
    settings.specialEmsLicenseKey = '';
    settings.specialEmsEnabled = false;
    await saveToDB('settings', settings);
    const el = document.getElementById('license-modal-input');
    if (el) el.value = '';
    const statusEl = document.getElementById('license-modal-status');
    if (statusEl) statusEl.style.display = 'none';
    updateNavLicenseDot();
    togglePaymentFields(document.getElementById('set-payment-type').value);
    updateSummary();
    updatePreview();
};

// Legacy: updateLicenseKeyStatus (for settings modal if still present)
window.updateLicenseKeyStatus = function() {
    const el = document.getElementById('set-license-key');
    if (!el) return;
    const key = el.value.trim();
    const info = _getKeyStatusHtml(key);
    const statusEl = document.getElementById('license-key-status');
    if (!statusEl) return;
    if (!info) { statusEl.style.display = 'none'; return; }
    statusEl.style.display = 'block';
    statusEl.style.background = info.bg; statusEl.style.color = info.color; statusEl.style.border = `1px solid ${info.border}`;
    statusEl.innerHTML = info.html;
};


// Initial setup
async function initApp() {
    // Request persistent storage to safeguard database from browser cleanup under low disk space
    if (navigator.storage && navigator.storage.persist) {
        navigator.storage.persist().then(persisted => {
            console.log(persisted ? "Storage persistence granted" : "Storage persistence best-effort");
        }).catch(e => console.warn("Storage persistence check warning:", e));
    }

    shipments = await loadFromDB('shipments') || [];
    history = await loadFromDB('history') || [JSON.parse(JSON.stringify(shipments))];
    historyIndex = await loadFromDB('historyIndex') || 0;
    editingArchiveId = await loadFromDB('editingArchiveId') || null;
    
    const savedSettings = await loadFromDB('settings');
    if (savedSettings) {
        if (savedSettings.paymentType === 'เงินเชื่อ' && !localStorage.getItem('paymentTypeDefaultMigrated')) {
            savedSettings.paymentType = 'เงินสด';
            await saveToDB('settings', savedSettings);
        }
        settings = { ...settings, ...savedSettings };
        if (!settings.defaultPrefixes) settings.defaultPrefixes = {};

        // Migrate settings.license to new specific fields if not already done
        if (settings.license && !settings.licenseFieldsMigrated) {
            const val = settings.license.trim();
            const payType = settings.paymentType || 'เงินสด';
            
            if (payType === 'เงินสด') {
                settings.cashThp = val;
            } else if (payType === 'เงินเชื่อ') {
                const thpMatch = val.match(/THP-[\w\d]+/i);
                if (thpMatch) {
                    settings.creditThp = thpMatch[0];
                    settings.creditLicense = val.replace(/THP-[\w\d]+/gi, '').trim().replace(/^[,\s]+|[,\s]+$/g, '');
                } else {
                    settings.creditLicense = val;
                }
            } else if (payType === 'เครื่องประทับไปรษณียากร') {
                settings.meterLicense = val;
                settings.meterNumber = 'H130';
            }
            settings.licenseFieldsMigrated = true;
        }
    }
    localStorage.setItem('paymentTypeDefaultMigrated', 'true');
    
    const prefixes = settings.defaultPrefixes?.[currentServiceTab];
    if (prefixes && (Array.isArray(prefixes) ? prefixes.length > 0 : !!prefixes)) {
        const list = Array.isArray(prefixes) ? prefixes : [prefixes];
        prefixInput.value = list[0];
        prefixHelpText.style.display = 'none';
    } else {
        const fallbacks = { 'EMS': 'EX', 'REG': 'RX', 'PARCEL': 'PX', 'ECO': 'OX', 'CUSTOM': 'อื่นๆ' };
        prefixInput.value = fallbacks[currentServiceTab] || '';
        prefixHelpText.style.display = 'block';
    }
    updatePrefixListUI();
    
    populateSettingsUI();
    
    // Auto-set archive filter to current global payment type
    if (archiveFilterType) {
        archiveFilterType.value = settings.paymentType || 'เงินสด';
    }
    
    updatePreview();
    renderShipments();
    updateSummary();
    updateHistoryButtons();
    updateMeterStatus();
    renderStats();
    
    // Setup Fluent Navigation (Enter Key)
    setupFluentNavigation();

    // --- License Modal Init ---
    const licModalInput = document.getElementById('license-modal-input');
    if (licModalInput && settings.specialEmsLicenseKey) {
        licModalInput.value = settings.specialEmsLicenseKey;
        updateLicenseModalStatus();
    }
    updateNavLicenseDot();

    // Open license modal button
    const btnOpenLicense = document.getElementById('btn-open-license');
    if (btnOpenLicense) {
        btnOpenLicense.onclick = () => {
            const modal = document.getElementById('license-modal');
            if (modal) modal.style.display = 'flex';
            // Pre-fill if key exists
            if (licModalInput && settings.specialEmsLicenseKey) {
                licModalInput.value = settings.specialEmsLicenseKey;
                updateLicenseModalStatus();
            }
        };
    }
    // Close modal on backdrop click
    const licModal = document.getElementById('license-modal');
    if (licModal) {
        licModal.onclick = (e) => { if (e.target === licModal) licModal.style.display = 'none'; };
    }

    // set dispatch btn state if editing
    if (editingArchiveId) {
        dispatchBtn.innerHTML = '💾 บันทึกการแก้ไข (Update)';
        dispatchBtn.style.background = '#0ea5e9';
    }
    
    // Admin Settings UI Event Listeners
    if (setSpecialEmsEnabled && adminSpecialEmsFields) {
        setSpecialEmsEnabled.onchange = (e) => {
            adminSpecialEmsFields.style.display = e.target.checked ? 'flex' : 'none';
        };
    }

    // Hide Admin section when payment type = เครื่องประทับ
    const paymentTypeSelect = document.getElementById('set-payment-type');
    function syncAdminSectionVisibility() {
        const isMeter = paymentTypeSelect && paymentTypeSelect.value === 'เครื่องประทับไปรษณียากร';
        if (adminSettingsSection) {
            // Only affect visibility of the admin section toggle area
            // The section itself may be unlocked; just disable display when meter
            if (isMeter) {
                adminSettingsSection.style.opacity = '0.4';
                adminSettingsSection.style.pointerEvents = 'none';
                adminSettingsSection.title = 'ราคาพิเศษ EMS ใช้ได้เฉพาะ เงินสด และ เงินเชื่อ เท่านั้น';
            } else {
                adminSettingsSection.style.opacity = '';
                adminSettingsSection.style.pointerEvents = '';
                adminSettingsSection.title = '';
            }
        }
        // meter-settings-fields
        const meterFields = document.getElementById('meter-settings-fields');
        if (meterFields) {
            meterFields.style.display = isMeter ? 'block' : 'none';
        }
    }
    if (paymentTypeSelect) {
        paymentTypeSelect.addEventListener('change', syncAdminSectionVisibility);
        syncAdminSectionVisibility(); // run once on init
    }

    if (appVersionTrigger) {
        appVersionTrigger.ondblclick = () => {
            const pass = prompt("กรุณากรอกรหัสผ่านผู้ดูแลระบบ (Admin Password) เพื่อแก้ไขการตั้งค่าขั้นสูง:");
            if (pass === 'admin1234' || pass === 'mraek') {
                if (adminSettingsSection) {
                    adminSettingsSection.style.display = 'block';
                }
                settingsModal.style.display = 'flex';
                alert("🔓 ปลดล็อคระบบการตั้งค่าขั้นสูงสำหรับ Admin เรียบร้อยแล้ว!");
            } else if (pass !== null) {
                alert("❌ รหัสผ่านไม่ถูกต้อง");
            }
        };
    }
    
    // Initialize Table Input Mode Toggle (v7.4.3)
    setTableInputMode(tableInputMode);
    
    const verticalBtn = document.getElementById('edit-mode-vertical-btn');
    const horizontalBtn = document.getElementById('edit-mode-horizontal-btn');
    if (verticalBtn && horizontalBtn) {
        verticalBtn.addEventListener('click', () => setTableInputMode('vertical'));
        horizontalBtn.addEventListener('click', () => setTableInputMode('horizontal'));
    }

    // Initialize Table Selection and Drag-to-Fill (v7.4.0)
    initTableSelectionAndDrag();

    // Initialize Multi-Row Deletion (v7.4.4)
    const deleteSelectedBtn = document.getElementById('delete-selected-btn');
    if (deleteSelectedBtn) {
        deleteSelectedBtn.onclick = async () => {
            const isSpecialTab = currentServiceTab === 'EMS_SPECIAL';
            const activeTabShipmentIndices = new Set(
                shipments.map((s, originalIdx) => ({ ...s, originalIdx }))
                    .filter(s => {
                        if (isSpecialTab) return s.serviceType === 'EMS' && s.options?.isSpecialEms;
                        return s.serviceType === currentServiceTab;
                    })
                    .map(s => s.originalIdx)
            );

            const indicesToDelete = Array.from(selectedShipmentIndices).filter(idx => activeTabShipmentIndices.has(idx));
            if (indicesToDelete.length === 0) return;

            let tabName = currentServiceTab;
            if (currentServiceTab === 'EMS') tabName = 'EMS';
            else if (currentServiceTab === 'REG') tabName = 'ลงทะเบียน';
            else if (currentServiceTab === 'ECO') tabName = 'eCo-Post';
            else if (currentServiceTab === 'PARCEL') tabName = 'พัสดุ';
            else if (currentServiceTab === 'CUSTOM') tabName = 'อื่นๆ (กำหนดเอง)';
            else if (currentServiceTab === 'EMS_SPECIAL') tabName = 'EMS ราคาพิเศษ';

            const confirmDelete = confirm(`⚠️ คุณต้องการลบพัสดุที่เลือกทั้งหมดจำนวน ${indicesToDelete.length} รายการ ในแท็บ [${tabName}] ใช่หรือไม่?\n\n(คุณสามารถกดปุ่ม "ย้อนกลับ" เพื่อกู้คืนข้อมูลได้หากลบผิดพลาด)`);
            
            if (confirmDelete) {
                // Sort descending to prevent shifting issue
                indicesToDelete.sort((a, b) => b - a);

                indicesToDelete.forEach(idx => {
                    shipments.splice(idx, 1);
                });

                selectedShipmentIndices.clear();

                await updateHistory();
                renderShipments();
                updateSummary();
            }
        };
    }
}

// --- EXCEL-STYLE CELL RANGE SELECTION & DRAG-TO-FILL (v7.4.0) ---
let tableInputMode = localStorage.getItem('tpb_table_input_mode') || 'vertical';
let activeFocusedCell = null;

function setTableInputMode(mode) {
    tableInputMode = mode;
    localStorage.setItem('tpb_table_input_mode', mode);
    
    const verticalBtn = document.getElementById('edit-mode-vertical-btn');
    const horizontalBtn = document.getElementById('edit-mode-horizontal-btn');
    
    if (verticalBtn && horizontalBtn) {
        if (mode === 'vertical') {
            verticalBtn.style.background = '#3b82f6';
            verticalBtn.style.color = 'white';
            horizontalBtn.style.background = 'transparent';
            horizontalBtn.style.color = '#475569';
        } else {
            horizontalBtn.style.background = '#3b82f6';
            horizontalBtn.style.color = 'white';
            verticalBtn.style.background = 'transparent';
            verticalBtn.style.color = '#475569';
            
            // Clean up active Excel selections and drag handle when switching to horizontal mode
            hideFillHandle();
            clearCellSelection();
            hideFloatingPill();
        }
    }
}

function getRowNumber(cell) {
    const row = cell.closest('tr');
    if (row && row.cells[0]) {
        return parseInt(row.cells[0].innerText) || 1;
    }
    return 1;
}

function positionFillHandle(cell) {
    if (tableInputMode === 'horizontal') {
        hideFillHandle();
        return;
    }
    if (cell.dataset.field === 'fee' && currentServiceTab !== 'CUSTOM') {
        hideFillHandle();
        return;
    }
    let handle = document.getElementById('tpb-fill-handle');
    if (!handle) {
        handle = document.createElement('div');
        handle.id = 'tpb-fill-handle';
        handle.className = 'tpb-fill-handle';
        handle.title = 'ลากเพื่อคัดลอกค่าลงด้านล่าง (Drag to copy down)';
        document.body.appendChild(handle);
        
        handle.addEventListener('mousedown', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (activeFocusedCell) {
                isFillDragging = true;
                fillDragStartCell = activeFocusedCell;
                fillDragCurrentCell = activeFocusedCell;
                initDragOverlay(activeFocusedCell);
            }
        });
    }
    
    const rect = cell.getBoundingClientRect();
    handle.style.left = (window.scrollX + rect.right - 5) + 'px';
    handle.style.top = (window.scrollY + rect.bottom - 5) + 'px';
    handle.style.display = 'block';
    
    activeFocusedCell = cell;
}

function hideFillHandle() {
    const handle = document.getElementById('tpb-fill-handle');
    if (handle) handle.style.display = 'none';
}

function initDragOverlay(startCell) {
    let overlay = document.getElementById('tpb-drag-overlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'tpb-drag-overlay';
        overlay.className = 'tpb-drag-overlay';
        document.body.appendChild(overlay);
    }
    const rect = startCell.getBoundingClientRect();
    overlay.style.left = (window.scrollX + rect.left) + 'px';
    overlay.style.top = (window.scrollY + rect.top) + 'px';
    overlay.style.width = rect.width + 'px';
    overlay.style.height = rect.height + 'px';
    overlay.style.display = 'block';
}

function updateDragOverlay(startCell, currentCell) {
    const overlay = document.getElementById('tpb-drag-overlay');
    if (!overlay) return;
    
    const rectStart = startCell.getBoundingClientRect();
    const rectEnd = currentCell.getBoundingClientRect();
    
    const top = Math.min(rectStart.top, rectEnd.top);
    const bottom = Math.max(rectStart.bottom, rectEnd.bottom);
    
    overlay.style.left = (window.scrollX + rectStart.left) + 'px';
    overlay.style.width = rectStart.width + 'px';
    overlay.style.top = (window.scrollY + top) + 'px';
    overlay.style.height = (bottom - top) + 'px';
    overlay.style.display = 'block';
}

function clearCellSelection() {
    document.querySelectorAll('.tpb-cell-selected').forEach(el => {
        el.classList.remove('tpb-cell-selected');
    });
    selectedCellsRange = null;
}

function highlightRange(field, startRow, endRow) {
    clearCellSelection();
    
    const minRow = Math.min(startRow, endRow);
    const maxRow = Math.max(startRow, endRow);
    
    const rows = shipmentList.querySelectorAll('tr');
    rows.forEach(row => {
        const rowNum = parseInt(row.cells[0].innerText);
        if (rowNum >= minRow && rowNum <= maxRow) {
            const targetCell = row.querySelector(`[data-field="${field}"]`);
            if (targetCell) {
                targetCell.classList.add('tpb-cell-selected');
            }
        }
    });
    
    selectedCellsRange = { field, startRow: minRow, endRow: maxRow };
    syncSelectionToBatchEdit(minRow, maxRow, field);
}

function syncSelectionToBatchEdit(startRow, endRow, field) {
    const rangeTypeSelect = document.getElementById('batch-range-type');
    const rangeInputs = document.getElementById('batch-range-inputs');
    const startIdxInput = document.getElementById('batch-start-idx');
    const endIdxInput = document.getElementById('batch-end-idx');
    
    if (rangeTypeSelect) {
        rangeTypeSelect.value = 'range';
        const event = new Event('change');
        rangeTypeSelect.dispatchEvent(event);
    }
    
    if (rangeInputs) rangeInputs.style.display = 'flex';
    if (startIdxInput) startIdxInput.value = startRow;
    if (endIdxInput) endIdxInput.value = endRow;
    
    // Auto-tick appropriate batch edit checkbox and activate input
    if (field === 'weight') {
        const enableWeightChk = document.getElementById('batch-enable-weight');
        const weightInputVal = document.getElementById('batch-weight-input');
        if (enableWeightChk && !enableWeightChk.checked) {
            enableWeightChk.checked = true;
            const chgEvent = new Event('change');
            enableWeightChk.dispatchEvent(chgEvent);
            if (weightInputVal) {
                weightInputVal.focus();
                weightInputVal.select();
            }
        }
    }
}

async function fillRangeValues(field, startRow, endRow, sourceValue) {
    if (field === 'fee' && currentServiceTab !== 'CUSTOM') return;
    const isSpecialTab = currentServiceTab === 'EMS_SPECIAL';
    const filtered = shipments.map((s, originalIdx) => ({ ...s, originalIdx }))
                             .filter(s => {
                                 if (isSpecialTab) return s.serviceType === 'EMS' && s.options?.isSpecialEms;
                                 return s.serviceType === currentServiceTab;
                             });
                             
    if (filtered.length === 0) return;
    
    const minRow = Math.max(1, Math.min(startRow, endRow));
    const maxRow = Math.min(filtered.length, Math.max(startRow, endRow));
    
    let updatedCount = 0;
    
    for (let rowNum = minRow; rowNum <= maxRow; rowNum++) {
        const filteredIdx = rowNum - 1;
        const originalIdx = filtered[filteredIdx].originalIdx;
        const s = shipments[originalIdx];
        if (!s) continue;
        
        s[field] = sourceValue;
        
        if (field === 'weight') {
            const w = parseFloat(sourceValue) || 0;
            if (w > 0) {
                const base = calculateBaseFee(s.serviceType, w, s.options || {});
                let total = base;
                if (settings.fuelSurcharge && (s.serviceType === 'EMS' || s.serviceType === 'ECO')) total += 3;
                s.fee = total;
            } else {
                s.fee = '';
            }
            applySmartPricing(originalIdx);
        } else if (field === 'destination') {
            s.destination = normalizeDestinationText(sourceValue || '');
            if (s.serviceType !== 'CUSTOM') {
                const zipMatch = s.destination.match(/\d{5}/);
                const zip = zipMatch ? zipMatch[0] : null;
                const hasIslandText = s.destination.includes('เกาะ');
                const isAlwaysRemote = zip && !!REMOTE_AREAS[zip] && !PARTIAL_REMOTE_ZIPS.includes(zip);
                const isIslandPotential = zip && PARTIAL_REMOTE_ZIPS.includes(zip);
                
                if (!s.options) s.options = {};
                s.options.isRemote = isAlwaysRemote || (isIslandPotential && hasIslandText);
                
                const w = parseFloat(s.weight) || 0;
                if (w > 0) {
                    const base = calculateBaseFee(s.serviceType, w, s.options);
                    let total = base;
                    if (settings.fuelSurcharge && (s.serviceType === 'EMS' || s.serviceType === 'ECO')) total += 3;
                    s.fee = total;
                }
                applySmartPricing(originalIdx);
            }
        } else if (field === 'fee') {
            s.fee = parseFloat(sourceValue) || 0;
        }
        
        updatedCount++;
    }
    
    if (updatedCount > 0) {
        await updateHistory();
        updateSummary();
        renderShipments();
        renderStats();
        updateMeterStatus();
    }
    
    clearCellSelection();
    hideFloatingPill();
}

function showFloatingPill(field, maxRow) {
    let pill = document.getElementById('tpb-floating-pill');
    if (!pill) {
        pill = document.createElement('button');
        pill.id = 'tpb-floating-pill';
        pill.className = 'tpb-floating-pill';
        pill.innerHTML = `<span>⚡ คัดลอกลงข้างล่าง (Fill Down)</span>`;
        document.body.appendChild(pill);
        
        pill.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            triggerFillDown();
        });
    }
    
    const rows = shipmentList.querySelectorAll('tr');
    let targetCell = null;
    rows.forEach(row => {
        const rowNum = parseInt(row.cells[0].innerText);
        if (rowNum === maxRow) {
            targetCell = row.querySelector(`[data-field="${field}"]`);
        }
    });
    
    if (targetCell) {
        const rect = targetCell.getBoundingClientRect();
        pill.style.left = (window.scrollX + rect.left + (rect.width - 155) / 2) + 'px';
        pill.style.top = (window.scrollY + rect.bottom + 8) + 'px';
        pill.style.display = 'flex';
    }
}

function hideFloatingPill() {
    const pill = document.getElementById('tpb-floating-pill');
    if (pill) pill.style.display = 'none';
}

function triggerFillDown() {
    if (!selectedCellsRange) return;
    
    const { field, startRow, endRow } = selectedCellsRange;
    
    const rows = shipmentList.querySelectorAll('tr');
    let topCell = null;
    rows.forEach(row => {
        const rowNum = parseInt(row.cells[0].innerText);
        if (rowNum === startRow) {
            topCell = row.querySelector(`[data-field="${field}"]`);
        }
    });
    
    if (topCell) {
        const sourceValue = topCell.innerText.trim();
        fillRangeValues(field, startRow, endRow, sourceValue);
    }
}

function initTableSelectionAndDrag() {
    window.addEventListener('scroll', () => {
        if (tableInputMode === 'horizontal') return;
        if (activeFocusedCell && activeFocusedCell.offsetParent !== null) {
            positionFillHandle(activeFocusedCell);
        }
    }, { passive: true });
    
    window.addEventListener('resize', () => {
        if (tableInputMode === 'horizontal') return;
        if (activeFocusedCell && activeFocusedCell.offsetParent !== null) {
            positionFillHandle(activeFocusedCell);
        }
    });

    shipmentList.addEventListener('mousedown', (e) => {
        if (tableInputMode === 'horizontal') return;
        const cell = e.target.closest('.editable-cell[contenteditable="true"]');
        if (!cell) return;
        if (cell.dataset.field === 'fee' && currentServiceTab !== 'CUSTOM') return;
        
        if (e.shiftKey && activeFocusedCell && activeFocusedCell.dataset.field === cell.dataset.field) {
            e.preventDefault();
            const startRow = getRowNumber(activeFocusedCell);
            const currRow = getRowNumber(cell);
            highlightRange(cell.dataset.field, startRow, currRow);
        } else {
            dragStartCell = {
                element: cell,
                field: cell.dataset.field,
                index: parseInt(cell.dataset.index),
                rowNum: getRowNumber(cell)
            };
            isDragSelecting = true;
            
            clearCellSelection();
            hideFloatingPill();
        }
    });
    
    shipmentList.addEventListener('mouseover', (e) => {
        if (tableInputMode === 'horizontal') return;
        if (!isDragSelecting || !dragStartCell) return;
        
        const cell = e.target.closest('.editable-cell[contenteditable="true"]');
        if (!cell || cell.dataset.field !== dragStartCell.field) return;
        if (cell.dataset.field === 'fee' && currentServiceTab !== 'CUSTOM') return;
        
        const currRow = getRowNumber(cell);
        highlightRange(dragStartCell.field, dragStartCell.rowNum, currRow);
        
        window.getSelection().removeAllRanges();
    });
    
    document.addEventListener('mouseup', (e) => {
        if (tableInputMode === 'horizontal') return;
        if (isDragSelecting) {
            isDragSelecting = false;
            if (selectedCellsRange && selectedCellsRange.startRow !== selectedCellsRange.endRow) {
                showFloatingPill(selectedCellsRange.field, selectedCellsRange.endRow);
            }
        }
        
        if (isFillDragging) {
            isFillDragging = false;
            const overlay = document.getElementById('tpb-drag-overlay');
            if (overlay) overlay.style.display = 'none';
            
            if (fillDragStartCell && fillDragCurrentCell && fillDragStartCell !== fillDragCurrentCell) {
                const field = fillDragStartCell.dataset.field;
                const startRow = getRowNumber(fillDragStartCell);
                const endRow = getRowNumber(fillDragCurrentCell);
                const sourceValue = fillDragStartCell.innerText.trim();
                
                fillRangeValues(field, startRow, endRow, sourceValue);
            }
            
            fillDragStartCell = null;
            fillDragCurrentCell = null;
        }
    });
    
    document.addEventListener('mousemove', (e) => {
        if (tableInputMode === 'horizontal') return;
        if (!isFillDragging || !fillDragStartCell) return;
        
        const hoverEl = document.elementFromPoint(e.clientX, e.clientY);
        const cell = hoverEl ? hoverEl.closest('.editable-cell[contenteditable="true"]') : null;
        
        if (cell && cell.dataset.field === fillDragStartCell.dataset.field) {
            if (cell.dataset.field === 'fee' && currentServiceTab !== 'CUSTOM') return;
            fillDragCurrentCell = cell;
            updateDragOverlay(fillDragStartCell, fillDragCurrentCell);
        }
    });
    
    document.addEventListener('keydown', (e) => {
        if (tableInputMode === 'horizontal') return;
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
            if (selectedCellsRange && selectedCellsRange.startRow !== selectedCellsRange.endRow) {
                e.preventDefault();
                triggerFillDown();
            }
        }
    });
}


function setupFluentNavigation() {
    const fields = [
        prefixInput, digitsInput, num8StartInput, digitsEndInput, batchCountInput,
        recipientInput, destInput, dimW, dimL, dimH, weightInput, feeInput
    ];

    fields.forEach((f, index) => {
        if (!f) return;
        f.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();

                // 1. BULK MODE Logic
                if (bulkToggle.checked) {
                    if (f === prefixInput) {
                        console.log(`[Fluent Navigation] Bulk: prefixInput -> num8StartInput`);
                        num8StartInput.focus();
                        num8StartInput.select();
                        return;
                    }
                    if (f === num8StartInput) {
                        console.log(`[Fluent Navigation] Bulk: num8StartInput -> batchCountInput`);
                        batchCountInput.focus();
                        batchCountInput.select();
                        return;
                    }
                    if (f === digitsEndInput) {
                        console.log(`[Fluent Navigation] Bulk: digitsEndInput -> weightInput`);
                        weightInput.focus();
                        weightInput.select();
                        return;
                    }
                    if (f === batchCountInput) {
                        console.log(`[Fluent Navigation] Bulk: batchCountInput -> weightInput`);
                        weightInput.focus();
                        weightInput.select();
                        return;
                    }
                    if (f === dimW) {
                        console.log(`[Fluent Navigation] Bulk: dimW -> dimL`);
                        dimL.focus();
                        dimL.select();
                        return;
                    }
                    if (f === dimL) {
                        console.log(`[Fluent Navigation] Bulk: dimL -> dimH`);
                        dimH.focus();
                        dimH.select();
                        return;
                    }
                    if (f === dimH) {
                        console.log(`[Fluent Navigation] Bulk: dimH -> weightInput`);
                        weightInput.focus();
                        weightInput.select();
                        return;
                    }
                    if (f === weightInput) {
                        if (currentServiceTab === 'CUSTOM') {
                            console.log(`[Fluent Navigation] Bulk: weightInput -> feeInput`);
                            feeInput.focus();
                            feeInput.select();
                        } else {
                            console.log(`[Fluent Navigation] Bulk: weightInput -> addBtn.click`);
                            addBtn.click();
                        }
                        return;
                    }
                    if (f === feeInput) {
                        console.log(`[Fluent Navigation] Bulk: feeInput -> addBtn.click`);
                        addBtn.click();
                        return;
                    }
                } 
                // 2. SINGLE MODE Logic
                else {
                    if (f === prefixInput) {
                        console.log(`[Fluent Navigation] Single: prefixInput -> digitsInput`);
                        digitsInput.focus();
                        digitsInput.select();
                        return;
                    }
                    if (f === digitsInput) {
                        console.log(`[Fluent Navigation] Single: digitsInput -> recipientInput`);
                        recipientInput.focus();
                        return;
                    }
                    if (f === recipientInput) {
                        console.log(`[Fluent Navigation] Single: recipientInput -> destInput`);
                        destInput.focus();
                        return;
                    }
                    if (f === destInput) {
                        console.log(`[Fluent Navigation] Single: destInput -> weightInput`);
                        weightInput.focus();
                        weightInput.select();
                        return;
                    }
                    if (f === dimW) {
                        console.log(`[Fluent Navigation] Single: dimW -> dimL`);
                        dimL.focus();
                        dimL.select();
                        return;
                    }
                    if (f === dimL) {
                        console.log(`[Fluent Navigation] Single: dimL -> dimH`);
                        dimH.focus();
                        dimH.select();
                        return;
                    }
                    if (f === dimH) {
                        console.log(`[Fluent Navigation] Single: dimH -> weightInput`);
                        weightInput.focus();
                        weightInput.select();
                        return;
                    }
                    if (f === weightInput) {
                        if (currentServiceTab === 'CUSTOM') {
                            console.log(`[Fluent Navigation] Single: weightInput -> feeInput`);
                            feeInput.focus();
                            feeInput.select();
                        } else {
                            console.log(`[Fluent Navigation] Single: weightInput -> addBtn.click`);
                            addBtn.click();
                        }
                        return;
                    }
                    if (f === feeInput) {
                        console.log(`[Fluent Navigation] Single: feeInput -> addBtn.click`);
                        addBtn.click();
                        return;
                    }
                }

                // Fallback: Navigation to next visible field
                let nextIdx = index + 1;
                while (nextIdx < fields.length) {
                    const nextField = fields[nextIdx];
                    if (nextField && nextField.offsetParent !== null) {
                        nextField.focus();
                        if (nextField.select) nextField.select();
                        return;
                    }
                    nextIdx++;
                }
            }
        });
    });
}

window.onload = initApp;

// --- CLEAR TAB (NEW MANIFEST) EVENT LISTENER ---
const clearTabBtn = document.getElementById('clear-tab-btn');
if (clearTabBtn) {
    clearTabBtn.onclick = async () => {
        // Find tab display name for confirmation message
        let tabName = currentServiceTab;
        if (currentServiceTab === 'EMS') tabName = 'EMS';
        else if (currentServiceTab === 'REG') tabName = 'ลงทะเบียน';
        else if (currentServiceTab === 'ECO') tabName = 'eCo-Post';
        else if (currentServiceTab === 'PARCEL') tabName = 'พัสดุ';
        else if (currentServiceTab === 'CUSTOM') tabName = 'อื่นๆ (กำหนดเอง)';
        else if (currentServiceTab === 'EMS_SPECIAL') tabName = 'EMS ราคาพิเศษ';

        const tabShipments = shipments.filter(s => {
            if (currentServiceTab === 'EMS_SPECIAL') {
                return s.serviceType === 'EMS' && s.options?.isSpecialEms;
            }
            return s.serviceType === currentServiceTab;
        });

        if (tabShipments.length === 0) {
            alert(`📝 ไม่มีข้อมูลพัสดุในแท็บ [${tabName}] ให้ล้างข้อมูลครับ`);
            return;
        }

        const confirmClear = confirm(`⚠️ คุณต้องการล้างข้อมูลพัสดุทั้งหมดในแท็บ [${tabName}] เพื่อเริ่มต้นสร้างใบนำส่งใหม่ใช่หรือไม่?\n\n(ระบบจะล้างเฉพาะพัสดุในตารางของแท็บนี้จำนวน ${tabShipments.length} รายการเท่านั้น และสามารถกดปุ่ม "ย้อนกลับ" เพื่อกู้คืนข้อมูลได้หากต้องการ)`);
        
        if (confirmClear) {
            // Keep shipments that do NOT belong to the current tab
            shipments = shipments.filter(s => {
                if (currentServiceTab === 'EMS_SPECIAL') {
                    return !(s.serviceType === 'EMS' && s.options?.isSpecialEms);
                }
                return s.serviceType !== currentServiceTab;
            });
            
            selectedShipmentIndices.clear();
            
            // Save & Update history
            await updateHistory();
            
            // Refresh UI
            renderShipments();
            updateSummary();
        }
    };
}

// --- BATCH OPERATIONS HELPER EVENT LISTENERS ---
const toggleBatchBtn = document.getElementById('toggle-batch-btn');
const batchHelperPanel = document.getElementById('batch-helper-panel');

// Segmented Tabs Elements
const batchTabEditBtn = document.getElementById('batch-tab-edit-btn');
const batchTabImportBtn = document.getElementById('batch-tab-import-btn');
const batchEditSection = document.getElementById('batch-edit-section');
const batchImportSection = document.getElementById('batch-import-section');

function switchBatchTab(tab) {
    if (tab === 'edit') {
        if (batchEditSection) batchEditSection.style.display = 'grid';
        if (batchImportSection) batchImportSection.style.display = 'none';
        
        if (batchTabEditBtn) {
            batchTabEditBtn.style.background = 'white';
            batchTabEditBtn.style.boxShadow = '0 1px 3px rgba(0,0,0,0.08)';
        }
        if (batchTabImportBtn) {
            batchTabImportBtn.style.background = 'transparent';
            batchTabImportBtn.style.boxShadow = 'none';
        }
    } else if (tab === 'import') {
        if (batchEditSection) batchEditSection.style.display = 'none';
        if (batchImportSection) batchImportSection.style.display = 'flex';
        
        if (batchTabImportBtn) {
            batchTabImportBtn.style.background = 'white';
            batchTabImportBtn.style.boxShadow = '0 1px 3px rgba(0,0,0,0.08)';
        }
        if (batchTabEditBtn) {
            batchTabEditBtn.style.background = 'transparent';
            batchTabEditBtn.style.boxShadow = 'none';
        }
    }
}

if (batchTabEditBtn) {
    batchTabEditBtn.onclick = () => switchBatchTab('edit');
}
if (batchTabImportBtn) {
    batchTabImportBtn.onclick = () => switchBatchTab('import');
}

function updateToggleButtonsState() {
    const batchPanel = document.getElementById('batch-helper-panel');
    const excelPanel = document.getElementById('excel-import-panel');
    const toggleBatch = document.getElementById('toggle-batch-btn');
    const toggleExcel = document.getElementById('toggle-excel-import-btn');
    
    const isBatchOpen = batchPanel && batchPanel.style.display === 'block';
    const isExcelOpen = excelPanel && excelPanel.style.display === 'block';
    
    // Batch helper button styling
    if (toggleBatch) {
        if (isBatchOpen) {
            toggleBatch.style.background = '#2563eb'; // Royal Blue (solid active)
            toggleBatch.style.color = '#ffffff';
            toggleBatch.style.borderColor = '#2563eb';
            toggleBatch.style.boxShadow = '0 0 0 3px rgba(37, 99, 235, 0.25)';
        } else {
            toggleBatch.style.background = '#eff6ff'; // Default light blue state
            toggleBatch.style.color = '#1d4ed8';
            toggleBatch.style.borderColor = '#bfdbfe';
            toggleBatch.style.boxShadow = 'none';
        }
    }
    
    // Excel import button styling
    if (toggleExcel) {
        if (isExcelOpen) {
            toggleExcel.style.background = '#16a34a'; // Vibrant Green (solid active)
            toggleExcel.style.color = '#ffffff';
            toggleExcel.style.borderColor = '#16a34a';
            toggleExcel.style.boxShadow = '0 0 0 3px rgba(22, 163, 74, 0.25)';
        } else {
            toggleExcel.style.background = '#f0fdf4'; // Default light green state
            toggleExcel.style.color = '#15803d';
            toggleExcel.style.borderColor = '#bbf7d0';
            toggleExcel.style.boxShadow = 'none';
        }
    }
}

if (toggleBatchBtn && batchHelperPanel) {
    toggleBatchBtn.onclick = () => {
        const isOpen = batchHelperPanel.style.display === 'block';
        if (isOpen) {
            batchHelperPanel.style.display = 'none';
        } else {
            batchHelperPanel.style.display = 'block';
            const excelImportPanel = document.getElementById('excel-import-panel');
            if (excelImportPanel) excelImportPanel.style.display = 'none';
            // Default to the first tab (Edit) when opened
            switchBatchTab('edit');
        }
        updateToggleButtonsState();
    };
}

// --- EXCEL/CSV IMPORT OPERATION HELPER LOGIC ---
function loadSheetJS() {
    return new Promise((resolve, reject) => {
        if (window.XLSX) {
            resolve(window.XLSX);
            return;
        }
        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
        script.onload = () => resolve(window.XLSX);
        script.onerror = () => reject(new Error('Failed to load SheetJS'));
        document.head.appendChild(script);
    });
}

function loadExcelJS() {
    return new Promise((resolve, reject) => {
        if (window.ExcelJS) {
            resolve(window.ExcelJS);
            return;
        }
        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';
        script.onload = () => resolve(window.ExcelJS);
        script.onerror = () => reject(new Error('Failed to load ExcelJS'));
        document.head.appendChild(script);
    });
}

async function generateExcelTemplate() {
    try {
        if (loadingOverlay) {
            loadingOverlay.querySelector('div:nth-of-type(2)').textContent = 'กำลังโหลดเครื่องมือจัดเตรียมเทมเพลต...';
            loadingOverlay.querySelector('div:nth-of-type(3)').textContent = 'โปรดรอสักครู่ ระบบกำลังจัดเตรียมเทมเพลตพร้อมตัวเลือกบริการ';
            loadingOverlay.style.display = 'flex';
        }
        
        const ExcelJS = await loadExcelJS();
        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet('Template');
        
        // Define columns
        worksheet.columns = [
            { header: 'บริการ (EMS / ลงทะเบียน / eco-Post / พัสดุ)', key: 'service', width: 45 },
            { header: 'ชื่อผู้รับ', key: 'recipient', width: 25 },
            { header: 'รหัสไปรษณีย์', key: 'zipcode', width: 15 },
            { header: 'น้ำหนัก (กรัม)', key: 'weight', width: 15 },
            { header: 'กว้าง (ซม.)', key: 'width', width: 12 },
            { header: 'ยาว (ซม.)', key: 'length', width: 12 },
            { header: 'สูง (ซม.)', key: 'height', width: 12 },
            { header: 'เลขที่พัสดุ (ไม่บังคับ - ว่างไว้เพื่อรันเลขต่ออัตโนมัติ)', key: 'tracking', width: 45 }
        ];

        // Define options for service dropdown
        const serviceOptions = [
            'ลงทะเบียน',
            'eCo-Post',
            'EMS',
            'พัสดุ',
            'จดหมายระหว่างประเทศ',
            'ลงทะเบียนระหว่างประเทศทางอากาศ',
            'EMS World',
            'อื่นๆ (ระบุเอง)'
        ];
        
        // Add sample rows according to specifications
        worksheet.addRow({ service: 'EMS', recipient: 'นายสมชาย รักดี', zipcode: '10500', weight: 550, width: 15, length: 20, height: 10, tracking: '' });

        // Format Header row styling (beautiful premium header)
        const headerRow = worksheet.getRow(1);
        headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        headerRow.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FF166534' } // green-800
        };
        headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
        headerRow.height = 26;

        // Apply dropdown data validation to Service Column (Column A, rows 2 to 500)
        for (let i = 2; i <= 500; i++) {
            worksheet.getCell(`A${i}`).dataValidation = {
                type: 'list',
                allowBlank: true,
                formulae: [`"${serviceOptions.join(',')}"`],
                showErrorMessage: true,
                errorTitle: 'ชื่อบริการไม่ถูกต้อง',
                error: 'กรุณาเลือกชื่อบริการจากในรายการที่กำหนดให้เท่านั้น'
            };
            
            // Format cell text alignments for better visuals
            worksheet.getCell(`C${i}`).alignment = { horizontal: 'center' }; // zip
            worksheet.getCell(`D${i}`).alignment = { horizontal: 'right' };  // weight
            worksheet.getCell(`E${i}`).alignment = { horizontal: 'right' };  // width
            worksheet.getCell(`F${i}`).alignment = { horizontal: 'right' };  // length
            worksheet.getCell(`G${i}`).alignment = { horizontal: 'right' };  // height
        }

        // Save workbook and trigger browser download
        const buffer = await workbook.xlsx.writeBuffer();
        const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = 'tpb_import_template.xlsx';
        link.click();
        URL.revokeObjectURL(link.href);
        
        if (loadingOverlay) loadingOverlay.style.display = 'none';
    } catch (err) {
        console.error(err);
        if (loadingOverlay) loadingOverlay.style.display = 'none';
        alert('❌ ไม่สามารถดาวน์โหลดไฟล์ต้นแบบได้ กรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ตครับ');
    }
}

async function parseAndImportPastedExcel() {
    const pasteInput = document.getElementById('excel-paste-input');
    const text = pasteInput.value.trim();
    if (!text) {
        alert('⚠️ กรุณาวางข้อมูลที่คัดลอกมาจาก Excel ก่อนครับ');
        return;
    }
    
    // Parse rows and columns from pasted spreadsheet cells
    const lines = text.split(/\r?\n/);
    const rows = lines.map(line => line.split('\t').map(c => c.trim()));
    
    if (rows.length === 0 || (rows.length === 1 && rows[0].length === 1 && !rows[0][0])) {
        alert('❌ ไม่พบข้อมูลที่คัดลอกจาก Excel');
        return;
    }
    
    // Show loading overlay
    if (loadingOverlay) {
        const titleEl = loadingOverlay.querySelector('div:nth-of-type(2)');
        const detailEl = loadingOverlay.querySelector('div:nth-of-type(3)');
        if (titleEl) titleEl.textContent = 'กำลังประมวลผลข้อมูลที่วาง...';
        if (detailEl) detailEl.textContent = 'ระบบกำลังวิเคราะห์ข้อมูลพัสดุและจัดเก็บลงรายการอัตโนมัติ';
        loadingOverlay.style.display = 'flex';
    }
    await new Promise(resolve => setTimeout(resolve, 50));
    
    // Determine active service type based on active tab
    const isSpecialTab = currentServiceTab === 'EMS_SPECIAL';
    const activeServiceType = isSpecialTab ? 'EMS' : currentServiceTab;
    
    // Get sidebar digits for consecutive generation
    const startD = (bulkToggle.checked ? num8StartInput.value : digitsInput.value).trim();
    let currentNum = parseInt(startD);
    if (isNaN(currentNum)) currentNum = 10000001;
    
    let importedCount = 0;
    let skippedCount = 0;
    
    // Auto-detect columns structure:
    // Case 1: 1 column -> Recipient Name
    // Case 2: 2 columns -> Recipient Name | Zipcode
    // Case 3: 3 columns -> Recipient Name | Zipcode | Weight (g)
    // Case 4: 4 columns -> Service Name | Recipient Name | Zipcode | Weight (g)
    // Case 5: 8 columns -> Full Template: Service Name | Recipient Name | Zipcode | Weight | Width | Length | Height | Tracking
    
    for (let row of rows) {
        if (row.length === 0 || (row.length === 1 && !row[0])) continue;
        
        // Skip header if it contains header keywords
        const firstCell = row[0].toLowerCase();
        if (firstCell.includes('บริการ') || firstCell.includes('ชื่อผู้รับ') || firstCell.includes('service') || firstCell.includes('recipient')) {
            continue;
        }
        
        let targetServiceType = activeServiceType;
        let recipient = '';
        let rawZip = '';
        let rawWeight = 0;
        let dimW = 0, dimL = 0, dimH = 0;
        let trackingFormatted = '';
        
        const colCount = row.length;

        function extractTracking(text) {
            if (!text) return '';
            const rawTracking = text.toString().toUpperCase().replace(/[^A-Z0-9]/g, '');
            if (rawTracking.length >= 5 && /^[A-Z]{2}/.test(rawTracking)) {
                const match = rawTracking.match(/^([A-Z]{2})(\d{8})(\d)([A-Z]{2})$/);
                if (match) {
                    return formatTrackingNumber(match[1], match[2], match[3]);
                } else {
                    const simpleMatch = rawTracking.match(/^([A-Z]{2})(\d{8})([A-Z]{2})$/);
                    if (simpleMatch) {
                        const cd = calculateCheckDigit(simpleMatch[2]);
                        return formatTrackingNumber(simpleMatch[1], simpleMatch[2], cd);
                    } else if (rawTracking.length >= 13) {
                        return rawTracking;
                    }
                }
            }
            return '';
        }

        if (colCount === 1) {
            recipient = row[0];
        } else if (colCount === 2) {
            recipient = row[0];
            rawZip = row[1];
        } else if (colCount === 3) {
            recipient = row[0];
            rawZip = row[1];
            const possibleTracking = extractTracking(row[2]);
            if (possibleTracking) {
                trackingFormatted = possibleTracking;
            } else {
                rawWeight = parseFloat(row[2]) || 0;
            }
        } else if (colCount === 4) {
            const rawSvc = row[0].toUpperCase();
            if (rawSvc === 'EMS') targetServiceType = 'EMS';
            else if (rawSvc.includes('ลงทะเบียน') || rawSvc === 'REG') targetServiceType = 'REG';
            else if (rawSvc.includes('ECO') || rawSvc === 'ECO-POST') targetServiceType = 'ECO';
            else if (rawSvc.includes('พัสดุ') || rawSvc === 'PARCEL') targetServiceType = 'PARCEL';
            else if (rawSvc.includes('อื่น') || rawSvc === 'CUSTOM') targetServiceType = 'CUSTOM';
            
            recipient = row[1];
            rawZip = row[2];
            const possibleTracking = extractTracking(row[3]);
            if (possibleTracking) {
                trackingFormatted = possibleTracking;
            } else {
                rawWeight = parseFloat(row[3]) || 0;
            }
        } else {
            // Full template or multi-column layout
            const rawSvc = row[0].toUpperCase();
            if (rawSvc === 'EMS') targetServiceType = 'EMS';
            else if (rawSvc.includes('ลงทะเบียน') || rawSvc === 'REG') targetServiceType = 'REG';
            else if (rawSvc.includes('ECO') || rawSvc === 'ECO-POST') targetServiceType = 'ECO';
            else if (rawSvc.includes('พัสดุ') || rawSvc === 'PARCEL') targetServiceType = 'PARCEL';
            else if (rawSvc.includes('อื่น') || rawSvc === 'CUSTOM') targetServiceType = 'CUSTOM';
            
            recipient = row[1] || '';
            rawZip = row[2] || '';
            rawWeight = parseFloat(row[3]) || 0;
            
            if (colCount >= 7) {
                dimW = parseFloat(row[4]) || 0;
                dimL = parseFloat(row[5]) || 0;
                dimH = parseFloat(row[6]) || 0;
            }
            if (colCount >= 8 && row[7]) {
                trackingFormatted = extractTracking(row[7]);
            }
        }

        // Auto-detect service from tracking prefix if not explicitly provided
        if (trackingFormatted && targetServiceType === activeServiceType) {
            const p = trackingFormatted.substring(0, 2).toUpperCase();
            let matchedService = null;
            
            const defaults = settings.defaultPrefixes || {};
            for (const [svc, prefixes] of Object.entries(defaults)) {
                if (prefixes && prefixes.includes(p)) {
                    matchedService = svc;
                    break;
                }
            }
            
            if (!matchedService) {
                if (p.startsWith('EE')) matchedService = 'CUSTOM';
                else if (p.startsWith('E')) matchedService = 'EMS';
                else if (p.startsWith('R')) matchedService = 'REG';
                else if (p.startsWith('O') || p.startsWith('C')) matchedService = 'ECO';
                else if (p.startsWith('P')) matchedService = 'PARCEL';
            }
            
            if (matchedService) {
                targetServiceType = matchedService;
            }
        }
        
        if (!recipient) {
            skippedCount++;
            continue;
        }
        
        const normZip = normalizeDestinationText(rawZip);
        
        // Generate tracking if not provided
        if (!trackingFormatted) {
            let servicePrefix = 'EX';
            if (targetServiceType === 'REG') servicePrefix = 'RE';
            else if (targetServiceType === 'ECO') servicePrefix = 'DX';
            else if (targetServiceType === 'PARCEL') servicePrefix = 'PD';
            
            if (targetServiceType === activeServiceType) {
                const sidebarPrefix = prefixInput.value.trim().toUpperCase();
                if (sidebarPrefix) servicePrefix = sidebarPrefix;
            } else {
                const defaults = settings.defaultPrefixes || {};
                if (defaults[targetServiceType] && defaults[targetServiceType][0]) {
                    servicePrefix = defaults[targetServiceType][0];
                }
            }

            const step = ((targetServiceType === 'REG' && optArTracking.checked) || (targetServiceType === 'EMS' && optAR.checked)) ? 2 : 1;
            const nextAvail = await generateAndCheckTrackingNumber(servicePrefix, currentNum.toString().padStart(8, '0'));
            trackingFormatted = nextAvail.trackingFormatted;
            currentNum = parseInt(nextAvail.d) + step;
        }
        
        // Remote area flags
        const zipMatch = normZip.match(/\d{5}/);
        const extractedZip = zipMatch ? zipMatch[0] : '';
        const isAlwaysRemote = !!REMOTE_AREAS[extractedZip] && !PARTIAL_REMOTE_ZIPS.includes(extractedZip);
        const isIslandPotential = PARTIAL_REMOTE_ZIPS.includes(extractedZip);
        
        let calcWeight = rawWeight;
        let useVolWeight = false;
        let dimensions = null;

        if (dimW > 0 && dimL > 0 && dimH > 0) {
            dimensions = { w: dimW, l: dimL, h: dimH };
            const volWeight = Math.ceil((dimW * dimL * dimH) / 6);
            if (volWeight > rawWeight) {
                useVolWeight = true;
                calcWeight = volWeight;
            }
        }

        const s = {
            serviceType: targetServiceType,
            trackingFormatted: trackingFormatted,
            recipient: recipient,
            destination: normZip,
            weight: calcWeight > 0 ? calcWeight : '',
            fee: '',
            isIsland: false,
            options: {
                ar: false,
                arTracking: false,
                insurance: false,
                insuranceValue: 0,
                isRemote: isAlwaysRemote,
                isSpecialEms: isSpecialTab && targetServiceType === 'EMS'
            }
        };

        if (dimensions) {
            s.options.dimensions = dimensions;
            s.options.useVolWeight = useVolWeight;
        }

        if (calcWeight > 0 && targetServiceType !== 'CUSTOM') {
            let base = calculateBaseFee(targetServiceType, calcWeight, s.options);
            if (settings.fuelSurcharge && (targetServiceType === 'EMS' || targetServiceType === 'ECO')) {
                base += 3;
            }
            s.fee = base;
        }

        shipments.push(s);
        importedCount++;
    }
    
    // After loop finishes, update the sidebar input fields to the NEXT available tracking number!
    const step = ((activeServiceType === 'REG' && optArTracking.checked) || (activeServiceType === 'EMS' && optAR.checked)) ? 2 : 1;
    const nextAvailNum = await generateAndCheckTrackingNumber(prefixInput.value.trim().toUpperCase(), currentNum.toString().padStart(8, '0'));
    digitsInput.value = nextAvailNum.d;
    num8StartInput.value = nextAvailNum.d;
    
    // Save and Refresh UI
    await updateHistory();
    updatePreview();
    renderShipments();
    updateSummary();
    updateMeterStatus();
    renderStats();
    
    if (loadingOverlay) loadingOverlay.style.display = 'none';
    
    pasteInput.value = '';
    if (importedCount === 0) {
        alert(skippedCount > 0 ? `⚠️ ไม่พบข้อมูลที่นำเข้าได้เลย (ข้ามรายการที่ไม่สมบูรณ์ ${skippedCount} รายการ)` : '⚠️ ไม่พบข้อมูลสำหรับนำเข้า');
    } else {
        let msg = `🎉 นำเข้าข้อมูลจากการวางสำเร็จ ${importedCount} รายการ`;
        if (skippedCount > 0) {
            msg += ` (ข้ามรายการว่าง ${skippedCount} รายการ)`;
        }
        alert(msg);
    }
}

async function parseAndImportExcelFile() {
    const fileInput = document.getElementById('excel-file-input');
    const file = fileInput.files[0];
    if (!file) {
        alert('⚠️ กรุณาเลือกไฟล์ Excel หรือ CSV ก่อนเริ่มนำเข้าครับ');
        return;
    }

    const statusEl = document.getElementById('excel-import-status');
    statusEl.style.display = 'block';
    statusEl.textContent = '⏳ กำลังประมวลผลไฟล์...';

    // Show Loading Overlay
    if (loadingOverlay) {
        const titleEl = loadingOverlay.querySelector('div:nth-of-type(2)');
        const detailEl = loadingOverlay.querySelector('div:nth-of-type(3)');
        if (titleEl) titleEl.textContent = 'กำลังประมวลผลไฟล์และนำเข้าข้อมูล...';
        if (detailEl) detailEl.textContent = 'ระบบกำลังวิเคราะห์ข้อมูลพัสดุและรันลำดับเลขแทรคกิ้งให้อัตโนมัติ';
        loadingOverlay.style.display = 'flex';
    }

    // Let DOM render loader
    await new Promise(resolve => setTimeout(resolve, 50));

    const isCSV = file.name.endsWith('.csv');
    
    // Tracking formatting helper
    const formatParsedTracking = (raw) => {
        if (!raw) return '';
        raw = raw.replace(/\s+/g, '').toUpperCase();
        const match = raw.match(/^([A-Z]{2})(\d{8})(\d)([A-Z]{2})$/);
        if (match) {
            return formatTrackingNumber(match[1], match[2], match[3]);
        }
        const simpleMatch = raw.match(/^([A-Z]{2})(\d{8})([A-Z]{2})$/);
        if (simpleMatch) {
            const cd = calculateCheckDigit(simpleMatch[2]);
            return formatTrackingNumber(simpleMatch[1], simpleMatch[2], cd);
        }
        return raw;
    };

    try {
        let rows = [];

        if (isCSV) {
            // Native CSV parser
            const text = await file.text();
            const lines = text.split('\n');
            for (let line of lines) {
                const cols = line.split(',').map(c => c.replace(/^["']|["']$/g, '').trim());
                if (cols.length > 0 && cols[0]) {
                    rows.push(cols);
                }
            }
        } else {
            // SheetJS XLSX parser
            const XLSX = await loadSheetJS();
            const data = await file.arrayBuffer();
            const workbook = XLSX.read(data, { type: 'array' });
            const firstSheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[firstSheetName];
            rows = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
        }

        if (rows.length <= 1) {
            alert('❌ ไม่พบข้อมูลพัสดุในไฟล์ หรือไฟล์ไม่มีข้อมูล');
            statusEl.style.display = 'none';
            return;
        }

        let importedCount = 0;
        let skippedCount = 0;

        // Determine current service type based on active tab
        const isSpecialTab = currentServiceTab === 'EMS_SPECIAL';
        const activeServiceType = isSpecialTab ? 'EMS' : currentServiceTab;

        // Get sidebar digits for consecutive generation
        const startD = (bulkToggle.checked ? num8StartInput.value : digitsInput.value).trim();
        let currentNum = parseInt(startD);
        if (isNaN(currentNum)) currentNum = 10000001;

        for (let i = 1; i < rows.length; i++) {
            const row = rows[i];
            if (!row || row.length === 0) continue;

            // Column 0: Service (e.g. EMS, ลงทะเบียน, eco-Post, พัสดุ)
            const rawService = (row[0] || '').toString().trim().toUpperCase();
            let targetServiceType = activeServiceType;
            if (rawService) {
                if (rawService === 'EMS') targetServiceType = 'EMS';
                else if (rawService.includes('ลงทะเบียน') || rawService === 'REG') targetServiceType = 'REG';
                else if (rawService.includes('ECO') || rawService === 'ECO-POST') targetServiceType = 'ECO';
                else if (rawService.includes('พัสดุ') || rawService === 'PARCEL') targetServiceType = 'PARCEL';
                else if (rawService.includes('อื่น') || rawService === 'CUSTOM') targetServiceType = 'CUSTOM';
            }

            const recipient = (row[1] || '').toString().trim();
            const rawZip = (row[2] || '').toString().trim();
            const normZip = normalizeDestinationText(rawZip);
            const rawWeight = parseFloat(row[3]) || 0;
            
            // Dimensions
            const dimW = parseFloat(row[4]) || 0;
            const dimL = parseFloat(row[5]) || 0;
            const dimH = parseFloat(row[6]) || 0;

            // Tracking Number
            let trackingFormatted = '';
            const rawTracking = (row[7] || '').toString().trim().toUpperCase();
            if (rawTracking) {
                const tracking = rawTracking.replace(/[^A-Z0-9]/g, '');
                if (tracking.length >= 5) {
                    trackingFormatted = formatParsedTracking(tracking);
                }
            }

            // If no tracking number provided, we will generate one dynamically!
            if (!trackingFormatted) {
                let servicePrefix = 'EX';
                if (targetServiceType === 'REG') servicePrefix = 'RE';
                else if (targetServiceType === 'ECO') servicePrefix = 'DX';
                else if (targetServiceType === 'PARCEL') servicePrefix = 'PD';
                
                if (targetServiceType === activeServiceType) {
                    const sidebarPrefix = prefixInput.value.trim().toUpperCase();
                    if (sidebarPrefix) servicePrefix = sidebarPrefix;
                } else {
                    const defaults = settings.defaultPrefixes || {};
                    if (defaults[targetServiceType] && defaults[targetServiceType][0]) {
                        servicePrefix = defaults[targetServiceType][0];
                    }
                }

                const step = ((targetServiceType === 'REG' && optArTracking.checked) || (targetServiceType === 'EMS' && optAR.checked)) ? 2 : 1;
                const nextAvail = await generateAndCheckTrackingNumber(servicePrefix, currentNum.toString().padStart(8, '0'));
                trackingFormatted = nextAvail.trackingFormatted;
                currentNum = parseInt(nextAvail.d) + step;
            }

            // Remote area flags
            const zipMatch = normZip.match(/\d{5}/);
            const extractedZip = zipMatch ? zipMatch[0] : '';
            const isAlwaysRemote = !!REMOTE_AREAS[extractedZip] && !PARTIAL_REMOTE_ZIPS.includes(extractedZip);
            const isIslandPotential = PARTIAL_REMOTE_ZIPS.includes(extractedZip);

            // Volumetric Weight calculation
            let calcWeight = rawWeight;
            let useVolWeight = false;
            let dimensions = null;

            if (dimW > 0 && dimL > 0 && dimH > 0) {
                dimensions = { w: dimW, l: dimL, h: dimH };
                const volWeight = Math.ceil((dimW * dimL * dimH) / 6);
                if (volWeight > rawWeight) {
                    useVolWeight = true;
                    calcWeight = volWeight;
                }
            }

            // Create shipment object
            const s = {
                serviceType: targetServiceType,
                trackingFormatted: trackingFormatted,
                recipient: recipient,
                destination: normZip,
                weight: calcWeight > 0 ? calcWeight : '',
                fee: '',
                isIsland: false,
                options: {
                    ar: false,
                    arTracking: false,
                    insurance: false,
                    insuranceValue: 0,
                    isRemote: isAlwaysRemote,
                    isSpecialEms: isSpecialTab && targetServiceType === 'EMS'
                }
            };

            if (dimensions) {
                s.options.dimensions = dimensions;
                s.options.useVolWeight = useVolWeight;
            }

            // Calculate base fee
            if (calcWeight > 0 && targetServiceType !== 'CUSTOM') {
                let base = calculateBaseFee(targetServiceType, calcWeight, s.options);
                if (settings.fuelSurcharge && (targetServiceType === 'EMS' || targetServiceType === 'ECO')) {
                    base += 3;
                }
                s.fee = base;
            }

            // Append to global shipments
            shipments.push(s);
            importedCount++;
        }

        // After loop finishes, update the sidebar input fields to the NEXT available tracking number!
        const step = ((activeServiceType === 'REG' && optArTracking.checked) || (activeServiceType === 'EMS' && optAR.checked)) ? 2 : 1;
        const nextAvailNum = await generateAndCheckTrackingNumber(prefixInput.value.trim().toUpperCase(), currentNum.toString().padStart(8, '0'));
        digitsInput.value = nextAvailNum.d;
        num8StartInput.value = nextAvailNum.d;

        // Save and Refresh UI
        await updateHistory();
        updatePreview();
        renderShipments();
        updateSummary();
        updateMeterStatus();
        renderStats();

        statusEl.textContent = `🎉 นำเข้าพัสดุสำเร็จ ${importedCount} รายการ!`;
        
        let msg = `🎉 นำเข้าข้อมูลพัสดุจากไฟล์สำเร็จเรียบร้อยแล้ว!\n\nนำเข้าสำเร็จ: ${importedCount} รายการ\nรันเลขแทรคกิ้งต่อให้อัตโนมัติเรียบร้อยครับ`;
        if (skippedCount > 0) {
            msg += `\n\n(ข้ามรายการว่างหรือไม่สมบูรณ์ ${skippedCount} รายการ)`;
        }
        alert(msg);

        // Reset file input and dropzone
        fileInput.value = '';
        document.getElementById('excel-file-dropzone').textContent = '📁 คลิกที่นี่ หรือลากไฟล์ Excel / CSV มาวางเพื่อเลือกไฟล์';
    } catch (err) {
        console.error(err);
        statusEl.textContent = '❌ เกิดข้อผิดพลาดในการอ่านไฟล์';
        alert('❌ เกิดข้อผิดพลาดในการอ่านไฟล์ กรุณาตรวจสอบความถูกต้องของไฟล์ Excel หรือใช้ไฟล์ CSV แทนครับ');
    } finally {
        if (loadingOverlay) loadingOverlay.style.display = 'none';
    }
}

// Bind Excel UI Elements
const toggleExcelImportBtn = document.getElementById('toggle-excel-import-btn');
const excelImportPanel = document.getElementById('excel-import-panel');

if (toggleExcelImportBtn && excelImportPanel) {
    toggleExcelImportBtn.onclick = () => {
        const isOpen = excelImportPanel.style.display === 'block';
        if (isOpen) {
            excelImportPanel.style.display = 'none';
        } else {
            excelImportPanel.style.display = 'block';
            const batchHelperPanel = document.getElementById('batch-helper-panel');
            if (batchHelperPanel) batchHelperPanel.style.display = 'none';
        }
        updateToggleButtonsState();
    };
}

const downloadTemplateBtn = document.getElementById('download-template-btn');
if (downloadTemplateBtn) {
    downloadTemplateBtn.onclick = generateExcelTemplate;
}

const excelUploadBtn = document.getElementById('excel-upload-btn');
if (excelUploadBtn) {
    excelUploadBtn.onclick = openSmartImportFromFile;
}

const excelPasteImportBtn = document.getElementById('excel-paste-import-btn');
if (excelPasteImportBtn) {
    excelPasteImportBtn.onclick = openSmartImportFromPaste;
}

// --- 🤖 SMART EXCEL / GOOGLE SHEET IMPORT ENGINE (v8.2.0) ---
let smartImportState = { rows: [], source: 'file', hasHeader: true, colMap: [] };

const SMART_FIELD_OPTIONS = [
    { value: 'ignore',      label: '— ข้ามคอลัมน์นี้ —' },
    { value: 'recipient',   label: '👤 ชื่อผู้รับ' },
    { value: 'destination', label: '📮 รหัสไปรษณีย์ / ปลายทาง' },
    { value: 'tracking',    label: '🔖 เลขที่พัสดุ (13 หลัก)' },
    { value: 'weight',      label: '⚖️ น้ำหนัก (กรัม)' },
    { value: 'fee',         label: '💰 ราคา / ค่าบริการ (บาท)' },
    { value: 'service',     label: '📦 บริการ (EMS/ลงทะเบียน/...)' },
    { value: 'remarks',     label: '📝 หมายเหตุ' },
    { value: 'width',       label: '📐 กว้าง (ซม.)' },
    { value: 'length',      label: '📐 ยาว (ซม.)' },
    { value: 'height',      label: '📐 สูง (ซม.)' }
];

function detectSmartColumns(rows) {
    if (!rows || rows.length === 0) return { hasHeader: false, colMap: [] };
    const maxCols = Math.max(...rows.slice(0, 20).map(r => r.length));
    const firstRow = rows[0] || [];

    const headerRules = [
        { field: 'service',     re: /บริการ|ประเภท|service|type/i },
        { field: 'tracking',    re: /เลขที่|แทรค|บาร์โค้ด|tracking|barcode|item\s*no/i },
        { field: 'destination', re: /รหัสไปรษณีย์|ไปรษณีย์|ปณ\.?|ปลายทาง|จังหวัด|zip|postal|postcode|dest/i },
        { field: 'recipient',   re: /ชื่อ|ผู้รับ|นาม|ลูกค้า|name|recipient|customer/i },
        { field: 'weight',      re: /น้ำหนัก|นน\.?|กรัม|weight|gram|kg/i },
        { field: 'fee',         re: /ราคา|ค่าบริการ|ค่าส่ง|ยอดเงิน|บาท|price|fee|cost|amount/i },
        { field: 'remarks',     re: /หมายเหตุ|บันทึก|note|remark|comment|ref/i },
        { field: 'width',       re: /กว้าง|width/i },
        { field: 'length',      re: /ยาว|length/i },
        { field: 'height',      re: /สูง|height/i }
    ];

    let headerMatches = 0;
    const colMap = new Array(maxCols).fill('ignore');
    const usedFields = new Set();

    // Pass 1: Match by Header Row text
    for (let c = 0; c < maxCols; c++) {
        const hText = (firstRow[c] || '').toString().trim();
        if (!hText) continue;
        for (const rule of headerRules) {
            if (!usedFields.has(rule.field) && rule.re.test(hText)) {
                colMap[c] = rule.field;
                usedFields.add(rule.field);
                headerMatches++;
                break;
            }
        }
    }

    const hasHeader = headerMatches > 0;
    const dataStart = hasHeader ? 1 : 0;
    const sampleRows = rows.slice(dataStart, dataStart + 10);

    // Pass 2: Content pattern heuristics for any unmapped columns
    for (let c = 0; c < maxCols; c++) {
        if (colMap[c] !== 'ignore') continue;
        const vals = sampleRows.map(r => (r[c] || '').toString().trim()).filter(Boolean);
        if (vals.length === 0) continue;

        const isTracking = vals.some(v => /^[A-Z]{2}\s*\d{4}\s*\d{4,5}\s*[A-Z]{2}$/i.test(v));
        const isZip      = vals.every(v => /\b[1-9]\d{4}\b/.test(v) && v.length <= 25);
        const isService  = vals.every(v => /^(EMS|REG|ECO|ECO-POST|PARCEL|ลงทะเบียน|พัสดุ|ธรรมดา|อื่นๆ)/i.test(v));
        const isNumeric  = vals.every(v => /^\d+(\.\d+)?$/.test(v.replace(/,/g, '')));

        if (isTracking && !usedFields.has('tracking')) {
            colMap[c] = 'tracking'; usedFields.add('tracking');
        } else if (isService && !usedFields.has('service')) {
            colMap[c] = 'service'; usedFields.add('service');
        } else if (isZip && !usedFields.has('destination')) {
            colMap[c] = 'destination'; usedFields.add('destination');
        } else if (isNumeric && !usedFields.has('weight')) {
            colMap[c] = 'weight'; usedFields.add('weight');
        } else if (!isNumeric && !usedFields.has('recipient')) {
            colMap[c] = 'recipient'; usedFields.add('recipient');
        }
    }

    return { hasHeader, colMap };
}

function renderSmartImportPreview() {
    const table = document.getElementById('smart-import-preview-table');
    const countEl = document.getElementById('smart-import-row-count');
    const hasHeaderChk = document.getElementById('smart-import-has-header');
    if (!table) return;

    const { rows, colMap } = smartImportState;
    const hasHeader = hasHeaderChk ? hasHeaderChk.checked : smartImportState.hasHeader;
    const maxCols = colMap.length;
    const dataRows = hasHeader ? rows.slice(1) : rows;
    const nonEmptyCount = dataRows.filter(r => r && r.some(c => (c || '').toString().trim() !== '')).length;

    if (countEl) countEl.textContent = `พบข้อมูลพร้อมนำเข้า ${nonEmptyCount.toLocaleString()} รายการ`;

    const colLetters = (idx) => String.fromCharCode(65 + (idx % 26));
    let theadHtml = '<thead style="background: #f8fafc; position: sticky; top: 0;"><tr>';
    for (let c = 0; c < maxCols; c++) {
        const hLabel = hasHeader && rows[0] && rows[0][c] ? rows[0][c].toString().trim() : `คอลัมน์ ${colLetters(c)}`;
        const optsHtml = SMART_FIELD_OPTIONS.map(o => `<option value="${o.value}" ${colMap[c] === o.value ? 'selected' : ''}>${o.label}</option>`).join('');
        const isMapped = colMap[c] !== 'ignore';
        theadHtml += `
            <th style="padding: 8px; border-bottom: 2px solid #e2e8f0; border-right: 1px solid #e2e8f0; min-width: 145px; vertical-align: top; background: ${isMapped ? '#f0fdf4' : '#f8fafc'};">
                <div style="font-size: 0.72rem; color: #64748b; margin-bottom: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 160px;" title="${hLabel}">
                    ${colLetters(c)}: <b>${hLabel}</b>
                </div>
                <select class="smart-col-map" data-col="${c}" style="width: 100%; padding: 4px 6px; font-size: 0.76rem; border: 1.5px solid ${isMapped ? '#16a34a' : '#cbd5e1'}; border-radius: 6px; background: white; font-weight: ${isMapped ? 'bold' : 'normal'}; color: ${isMapped ? '#15803d' : '#475569'};">
                    ${optsHtml}
                </select>
            </th>
        `;
    }
    theadHtml += '</tr></thead>';

    let tbodyHtml = '<tbody>';
    const previewRows = dataRows.slice(0, 6);
    previewRows.forEach((r, rIdx) => {
        tbodyHtml += `<tr style="border-bottom: 1px solid #f1f5f9; background: ${rIdx % 2 === 0 ? 'white' : '#fafafa'};">`;
        for (let c = 0; c < maxCols; c++) {
            const val = (r && r[c] !== undefined) ? r[c].toString().trim() : '';
            tbodyHtml += `<td style="padding: 6px 8px; border-right: 1px solid #f1f5f9; color: ${colMap[c] !== 'ignore' ? '#0f172a' : '#94a3b8'}; white-space: nowrap; max-width: 180px; overflow: hidden; text-overflow: ellipsis;">${val || '<span style="color:#cbd5e1;">-</span>'}</td>`;
        }
        tbodyHtml += '</tr>';
    });
    if (dataRows.length > 6) {
        tbodyHtml += `<tr><td colspan="${maxCols}" style="text-align: center; padding: 6px; font-size: 0.75rem; color: #64748b; background: #f8fafc;">... และอีก ${(dataRows.length - 6).toLocaleString()} รายการ ...</td></tr>`;
    }
    tbodyHtml += '</tbody>';

    table.innerHTML = theadHtml + tbodyHtml;

    table.querySelectorAll('.smart-col-map').forEach(sel => {
        sel.onchange = () => {
            const colIdx = parseInt(sel.dataset.col, 10);
            smartImportState.colMap[colIdx] = sel.value;
            renderSmartImportPreview();
        };
    });
}

function openSmartImportModal(rows, source) {
    if (!rows || rows.length === 0) {
        alert('❌ ไม่พบข้อมูลสำหรับนำเข้าครับ');
        return;
    }
    const { hasHeader, colMap } = detectSmartColumns(rows);
    smartImportState = { rows, source, hasHeader, colMap };

    const hasHeaderChk = document.getElementById('smart-import-has-header');
    if (hasHeaderChk) {
        hasHeaderChk.checked = hasHeader;
        hasHeaderChk.onchange = () => {
            smartImportState.hasHeader = hasHeaderChk.checked;
            renderSmartImportPreview();
        };
    }

    renderSmartImportPreview();
    const modal = document.getElementById('smart-import-modal');
    if (modal) modal.style.display = 'flex';
}

async function openSmartImportFromFile() {
    const fileInput = document.getElementById('excel-file-input');
    const file = fileInput ? fileInput.files[0] : null;
    if (!file) {
        alert('⚠️ กรุณาเลือกไฟล์ Excel หรือ CSV ก่อนเริ่มนำเข้าครับ');
        return;
    }
    try {
        let rows = [];
        if (file.name.toLowerCase().endsWith('.csv')) {
            const text = await file.text();
            rows = text.split(/\r?\n/).filter(l => l.trim()).map(line =>
                line.split(',').map(c => c.replace(/^["']|["']$/g, '').trim())
            );
        } else {
            const XLSX = await loadSheetJS();
            const data = await file.arrayBuffer();
            const workbook = XLSX.read(data, { type: 'array' });
            const worksheet = workbook.Sheets[workbook.SheetNames[0]];
            rows = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
        }
        rows = rows.filter(r => r && r.some(c => (c !== undefined && c !== null && c.toString().trim() !== '')));
        openSmartImportModal(rows, 'file');
    } catch (err) {
        console.error(err);
        alert('❌ ไม่สามารถอ่านไฟล์ได้ กรุณาตรวจสอบไฟล์ Excel / CSV ครับ');
    }
}

function openSmartImportFromPaste() {
    const pasteInput = document.getElementById('excel-paste-input');
    const text = pasteInput ? pasteInput.value.trim() : '';
    if (!text) {
        alert('⚠️ กรุณาวางข้อมูลที่คัดลอกมาจาก Excel หรือ Google Sheets ก่อนครับ');
        return;
    }
    const rows = text.split(/\r?\n/)
        .map(line => line.split('\t').map(c => c.trim()))
        .filter(r => r.some(c => c !== ''));
    openSmartImportModal(rows, 'paste');
}

async function executeSmartImport() {
    const { rows, source, colMap } = smartImportState;
    const hasHeaderChk = document.getElementById('smart-import-has-header');
    const hasHeader = hasHeaderChk ? hasHeaderChk.checked : smartImportState.hasHeader;
    const dataRows = hasHeader ? rows.slice(1) : rows;

    const modal = document.getElementById('smart-import-modal');
    if (modal) modal.style.display = 'none';
    if (loadingOverlay) loadingOverlay.style.display = 'flex';

    await new Promise(r => setTimeout(r, 40));

    try {
        const isSpecialTab = currentServiceTab === 'EMS_SPECIAL';
        const activeServiceType = isSpecialTab ? 'EMS' : currentServiceTab;
        const startD = (bulkToggle.checked ? num8StartInput.value : digitsInput.value).trim();
        let currentNum = parseInt(startD, 10);
        if (isNaN(currentNum)) currentNum = 10000001;

        const formatParsedTracking = (raw) => {
            if (!raw) return '';
            raw = raw.replace(/\s+/g, '').toUpperCase();
            const match = raw.match(/^([A-Z]{2})(\d{8})(\d)([A-Z]{2})$/);
            if (match) return formatTrackingNumber(match[1], match[2], match[3]);
            const simpleMatch = raw.match(/^([A-Z]{2})(\d{8})([A-Z]{2})$/);
            if (simpleMatch) return formatTrackingNumber(simpleMatch[1], simpleMatch[2], calculateCheckDigit(simpleMatch[2]));
            return raw;
        };

        let importedCount = 0;
        let skippedCount = 0;

        for (const row of dataRows) {
            if (!row || !row.some(c => (c !== undefined && c !== null && c.toString().trim() !== ''))) continue;

            const getVal = (field) => {
                const idx = colMap.indexOf(field);
                return (idx !== -1 && row[idx] !== undefined && row[idx] !== null) ? row[idx].toString().trim() : '';
            };

            const rawSvc      = getVal('service').toUpperCase();
            const recipient   = getVal('recipient');
            const rawZip      = getVal('destination');
            const rawTracking = getVal('tracking').toUpperCase();
            const rawWeight   = parseFloat(getVal('weight').replace(/,/g, '')) || 0;
            const rawFee      = parseFloat(getVal('fee').replace(/,/g, '')) || 0;
            const remarks     = getVal('remarks');
            const dimW        = parseFloat(getVal('width')) || 0;
            const dimL        = parseFloat(getVal('length')) || 0;
            const dimH        = parseFloat(getVal('height')) || 0;

            if (!recipient && !rawZip && !rawTracking) {
                skippedCount++;
                continue;
            }

            let targetServiceType = activeServiceType;
            if (rawSvc) {
                if (rawSvc.includes('EMS')) targetServiceType = 'EMS';
                else if (rawSvc.includes('ลงทะเบียน') || rawSvc === 'REG') targetServiceType = 'REG';
                else if (rawSvc.includes('ECO')) targetServiceType = 'ECO';
                else if (rawSvc.includes('พัสดุ') || rawSvc === 'PARCEL') targetServiceType = 'PARCEL';
                else if (rawSvc.includes('อื่น') || rawSvc === 'CUSTOM') targetServiceType = 'CUSTOM';
            }

            let trackingFormatted = '';
            if (rawTracking) {
                const cleanTrk = rawTracking.replace(/[^A-Z0-9]/g, '');
                if (cleanTrk.length >= 5) {
                    trackingFormatted = formatParsedTracking(cleanTrk);
                    if (!rawSvc) {
                        const pfx = cleanTrk.substring(0, 2);
                        if (pfx.startsWith('E')) targetServiceType = 'EMS';
                        else if (pfx.startsWith('R')) targetServiceType = 'REG';
                        else if (pfx.startsWith('D')) targetServiceType = 'ECO';
                        else if (pfx.startsWith('P')) targetServiceType = 'PARCEL';
                    }
                }
            }

            if (!trackingFormatted) {
                let servicePrefix = 'EX';
                if (targetServiceType === 'REG') servicePrefix = 'RE';
                else if (targetServiceType === 'ECO') servicePrefix = 'DX';
                else if (targetServiceType === 'PARCEL') servicePrefix = 'PD';

                if (targetServiceType === activeServiceType) {
                    const sidebarPrefix = prefixInput.value.trim().toUpperCase();
                    if (sidebarPrefix) servicePrefix = sidebarPrefix;
                } else {
                    const defaults = settings.defaultPrefixes || {};
                    if (defaults[targetServiceType] && defaults[targetServiceType][0]) {
                        servicePrefix = defaults[targetServiceType][0];
                    }
                }
                const step = ((targetServiceType === 'REG' && optArTracking.checked) || (targetServiceType === 'EMS' && optAR.checked)) ? 2 : 1;
                const nextAvail = await generateAndCheckTrackingNumber(servicePrefix, currentNum.toString().padStart(8, '0'));
                trackingFormatted = nextAvail.trackingFormatted;
                currentNum = parseInt(nextAvail.d, 10) + step;
            }

            const normZip = normalizeDestinationText(rawZip);
            const zipMatch = normZip.match(/\d{5}/);
            const extractedZip = zipMatch ? zipMatch[0] : '';
            const isAlwaysRemote = !!REMOTE_AREAS[extractedZip] && !PARTIAL_REMOTE_ZIPS.includes(extractedZip);

            let calcWeight = rawWeight;
            let useVolWeight = false;
            let dimensions = null;
            if (dimW > 0 && dimL > 0 && dimH > 0) {
                dimensions = { w: dimW, l: dimL, h: dimH };
                const volWeight = Math.ceil((dimW * dimL * dimH) / 6);
                if (volWeight > rawWeight) {
                    useVolWeight = true;
                    calcWeight = volWeight;
                }
            }

            const s = {
                serviceType: targetServiceType,
                trackingFormatted,
                recipient,
                destination: normZip,
                weight: calcWeight > 0 ? calcWeight : '',
                fee: rawFee > 0 ? rawFee : '',
                remarks: remarks || '',
                isIsland: false,
                options: {
                    ar: false,
                    arTracking: false,
                    insurance: false,
                    insuranceValue: 0,
                    isRemote: isAlwaysRemote,
                    isSpecialEms: isSpecialTab && targetServiceType === 'EMS'
                }
            };

            if (dimensions) {
                s.options.dimensions = dimensions;
                s.options.useVolWeight = useVolWeight;
            }

            // Auto-calculate fee if file didn't provide an explicit price
            if (!rawFee && calcWeight > 0 && targetServiceType !== 'CUSTOM') {
                let base = calculateBaseFee(targetServiceType, calcWeight, s.options);
                if (settings.fuelSurcharge && (targetServiceType === 'EMS' || targetServiceType === 'ECO')) {
                    base += 3;
                }
                s.fee = base;
            }

            shipments.push(s);
            importedCount++;
        }

        const nextAvailNum = await generateAndCheckTrackingNumber(prefixInput.value.trim().toUpperCase(), currentNum.toString().padStart(8, '0'));
        digitsInput.value = nextAvailNum.d;
        num8StartInput.value = nextAvailNum.d;

        await updateHistory();
        updatePreview();
        renderShipments();
        updateSummary();
        updateMeterStatus();
        renderStats();

        if (source === 'file') {
            const fileInput = document.getElementById('excel-file-input');
            if (fileInput) fileInput.value = '';
        } else {
            const pasteInput = document.getElementById('excel-paste-input');
            if (pasteInput) pasteInput.value = '';
        }

        let msg = `🎉 นำเข้าข้อมูลอัจฉริยะสำเร็จ ${importedCount} รายการ!`;
        if (skippedCount > 0) msg += `\n(ข้ามรายการว่าง ${skippedCount} รายการ)`;
        alert(msg);
    } catch (err) {
        console.error(err);
        alert('❌ เกิดข้อผิดพลาดระหว่างนำเข้าข้อมูล กรุณาลองใหม่อีกครั้งครับ');
    } finally {
        if (loadingOverlay) loadingOverlay.style.display = 'none';
    }
}

const closeSmartImportModalBtn = document.getElementById('close-smart-import-modal');
const cancelSmartImportBtn = document.getElementById('cancel-smart-import-btn');
const confirmSmartImportBtn = document.getElementById('confirm-smart-import-btn');
if (closeSmartImportModalBtn) closeSmartImportModalBtn.onclick = () => { document.getElementById('smart-import-modal').style.display = 'none'; };
if (cancelSmartImportBtn) cancelSmartImportBtn.onclick = () => { document.getElementById('smart-import-modal').style.display = 'none'; };
if (confirmSmartImportBtn) confirmSmartImportBtn.onclick = executeSmartImport;

const excelFileDropzone = document.getElementById('excel-file-dropzone');
const excelFileInput = document.getElementById('excel-file-input');

if (excelFileDropzone && excelFileInput) {
    excelFileDropzone.onclick = () => excelFileInput.click();
    
    excelFileInput.onchange = (e) => {
        const file = e.target.files[0];
        if (file) {
            excelFileDropzone.textContent = `📄 ไฟล์ที่เลือก: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
        }
    };

    // Drag & Drop
    excelFileDropzone.ondragover = (e) => {
        e.preventDefault();
        excelFileDropzone.style.borderColor = '#22c55e';
        excelFileDropzone.style.background = '#f0fdf4';
    };

    excelFileDropzone.ondragleave = (e) => {
        e.preventDefault();
        excelFileDropzone.style.borderColor = '#86efac';
        excelFileDropzone.style.background = 'white';
    };

    excelFileDropzone.ondrop = (e) => {
        e.preventDefault();
        excelFileDropzone.style.borderColor = '#86efac';
        excelFileDropzone.style.background = 'white';
        const file = e.dataTransfer.files[0];
        if (file) {
            excelFileInput.files = e.dataTransfer.files;
            excelFileDropzone.textContent = `📄 ไฟล์ที่เลือก: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
        }
    };
}

// Range selection toggle
const batchRangeType = document.getElementById('batch-range-type');
const batchRangeInputs = document.getElementById('batch-range-inputs');
if (batchRangeType && batchRangeInputs) {
    batchRangeType.onchange = (e) => {
        batchRangeInputs.style.display = e.target.value === 'range' ? 'flex' : 'none';
    };
}

// Enable/Disable input triggers
const checkboxesWithInputs = [
    { cb: 'batch-enable-weight', input: 'batch-weight-input' },
    { cb: 'batch-enable-ar', input: 'batch-ar-input' }
];

checkboxesWithInputs.forEach(({ cb, input }) => {
    const cbEl = document.getElementById(cb);
    const inputEl = document.getElementById(input);
    if (cbEl && inputEl) {
        cbEl.onchange = (e) => {
            inputEl.disabled = !e.target.checked;
            inputEl.style.background = e.target.checked ? '#ffffff' : '#f1f5f9';
        };
    }
});

// Insurance enable/disable trigger
const batchEnableIns = document.getElementById('batch-enable-ins');
const batchInsInput = document.getElementById('batch-ins-input');
const batchInsVal = document.getElementById('batch-ins-val');
if (batchEnableIns && batchInsInput && batchInsVal) {
    batchEnableIns.onchange = (e) => {
        const active = e.target.checked;
        batchInsInput.disabled = !active;
        batchInsInput.style.background = active ? '#ffffff' : '#f1f5f9';
        batchInsVal.disabled = !active;
        batchInsVal.style.background = active ? '#ffffff' : '#f1f5f9';
    };
}

// --- BATCH OPERATIONS HELPER APPLY LOGIC ---
async function applyBatchChanges() {
    if (!shipments || shipments.length === 0) {
        alert('❌ ไม่มีรายการพัสดุในตารางที่จะแก้ไข');
        return;
    }

    // Filter to get only the shipments currently visible in the active tab
    const isSpecialTab = currentServiceTab === 'EMS_SPECIAL';
    const filtered = shipments.map((s, originalIdx) => ({ ...s, originalIdx }))
                             .filter(s => {
                                 if (isSpecialTab) return s.serviceType === 'EMS' && s.options?.isSpecialEms;
                                 return s.serviceType === currentServiceTab;
                             });

    if (filtered.length === 0) {
        alert('❌ ไม่มีรายการพัสดุในตารางของแท็บปัจจุบันที่จะแก้ไข');
        return;
    }

    const enableWeight = document.getElementById('batch-enable-weight').checked;
    const enableAR = document.getElementById('batch-enable-ar').checked;
    const enableIns = document.getElementById('batch-enable-ins').checked;

    if (!enableWeight && !enableAR && !enableIns) {
        alert('⚠️ กรุณาเลือกอย่างน้อยหนึ่งตัวเลือก (น้ำหนัก, AR, หรือ การรับประกัน) เพื่อทำการปรับปรุงข้อมูลแบบกลุ่ม');
        return;
    }

    const rangeType = document.getElementById('batch-range-type').value;
    let startIdx = 1;
    let endIdx = filtered.length;

    if (rangeType === 'range') {
        const startVal = parseInt(document.getElementById('batch-start-idx').value);
        const endVal = parseInt(document.getElementById('batch-end-idx').value);

        if (isNaN(startVal) || isNaN(endVal) || startVal < 1 || endVal < 1 || startVal > endVal) {
            alert('❌ กรุณาระบุช่วงลำดับพัสดุ (จาก - ถึง) ให้ถูกต้องตามหลักคณิตศาสตร์');
            return;
        }

        if (startVal > filtered.length || endVal > filtered.length) {
            alert(`❌ ลำดับที่คุณระบุเกินจำนวนรายการพัสดุจริงในแท็บปัจจุบัน (ปัจจุบันมี ${filtered.length} รายการ)`);
            return;
        }

        startIdx = startVal;
        endIdx = endVal;
    }

    // Parsed options values
    const newWeight = enableWeight ? parseFloat(document.getElementById('batch-weight-input').value) || 0 : null;
    const batchArVal = enableAR ? document.getElementById('batch-ar-input').value : null;
    const newInsActive = enableIns ? (document.getElementById('batch-ins-input').value === 'true') : null;
    const newInsVal = enableIns ? parseFloat(document.getElementById('batch-ins-val').value) || 0 : null;

    if (enableWeight && isNaN(newWeight)) {
        alert('❌ กรุณาระบุน้ำหนักพัสดุให้เป็นตัวเลขที่ถูกต้อง');
        return;
    }
    if (enableIns && newInsActive && isNaN(newInsVal)) {
        alert('❌ กรุณาระบุวงเงินการรับประกันพัสดุให้เป็นตัวเลขที่ถูกต้อง');
        return;
    }

    try {
        // Show Loading Overlay
        if (loadingOverlay) {
            const titleEl = loadingOverlay.querySelector('div:nth-of-type(2)');
            const detailEl = loadingOverlay.querySelector('div:nth-of-type(3)');
            if (titleEl) titleEl.textContent = 'กำลังปรับปรุงข้อมูลพัสดุแบบกลุ่ม...';
            if (detailEl) detailEl.textContent = 'ระบบกำลังคำนวณอัตราค่าบริการและปรับเปลี่ยนคุณสมบัติแบบ Real-time';
            loadingOverlay.style.display = 'flex';
        }

        // Let DOM render loader
        await new Promise(resolve => setTimeout(resolve, 50));

        let updatedCount = 0;

    // Standard arrays are 0-based, range indices are 1-based
    for (let i = startIdx - 1; i <= endIdx - 1; i++) {
        const originalIdx = filtered[i].originalIdx;
        const s = shipments[originalIdx];
        if (!s) continue;
        if (!s.options) s.options = {};

        // 1. Update Weight
        if (enableWeight) {
            let calcWeight = newWeight;
            if (s.options.dimensions) {
                const { w, l, h } = s.options.dimensions;
                if (w > 0 && l > 0 && h > 0) {
                    const volWeight = Math.ceil((w * l * h) / 6000) * 1000;
                    if (volWeight > newWeight) {
                        s.options.useVolWeight = true;
                        calcWeight = volWeight;
                    } else {
                        s.options.useVolWeight = false;
                    }
                }
            }
            s.weight = newWeight;
        }

        // 2. Update AR
        if (enableAR) {
            if (s.serviceType === 'CUSTOM') {
                s.options.ar = false;
                s.options.arTracking = false;
            } else if (batchArVal === 'ar') {
                s.options.ar = true;
                s.options.arTracking = false;
            } else if (batchArVal === 'ar-track' && s.serviceType === 'REG') {
                s.options.ar = false;
                s.options.arTracking = true;
            } else {
                s.options.ar = false;
                s.options.arTracking = false;
            }
        }

        // 3. Update Insurance
        if (enableIns) {
            if (s.serviceType === 'EMS') {
                const maxIns = 50000;
                if (newInsActive) {
                    s.options.insurance = true;
                    s.options.insuranceVal = Math.min(newInsVal, maxIns);
                } else {
                    s.options.insurance = false;
                    s.options.insuranceVal = 0;
                }
            } else {
                s.options.insurance = false;
                s.options.insuranceVal = 0;
            }
        }

        // 4. Update remote & island surcharge status
        const zipMatch = s.destination ? s.destination.match(/\d{5}/) : null;
        const zip = zipMatch ? zipMatch[0] : null;
        s.options.zip = zip;
        const isRemoteZip = zip && !!REMOTE_AREAS[zip];
        const homeZipGroup = settings.homeZip ? REMOTE_AREAS[settings.homeZip] : null;
        const zipGroup = zip ? REMOTE_AREAS[zip] : null;
        const sameGroup = zipGroup && homeZipGroup && zipGroup === homeZipGroup;

        if (isRemoteZip && !sameGroup) {
            const isIsland = PARTIAL_REMOTE_ZIPS.includes(zip);
            if (isIsland && ((s.serviceType === 'EMS' && settings.excludeIslandEMS) || (s.serviceType === 'ECO' && settings.excludeIslandEco))) {
                s.options.isRemote = false;
                s.isIsland = true;
            } else {
                s.options.isRemote = true;
                s.isIsland = isIsland;
            }
        } else {
            s.options.isRemote = false;
            s.isIsland = false;
        }

        // 5. Recalculate Fee
        let calcW = s.weight;
        if (s.options.dimensions) {
            const { w, l, h } = s.options.dimensions;
            if (w > 0 && l > 0 && h > 0) {
                const volWeight = Math.ceil((w * l * h) / 6000) * 1000;
                calcW = Math.max(s.weight, volWeight);
            }
        }

        let base = calculateBaseFee(s.serviceType, calcW, s.options);
        
        // Add fuel surcharge if applicable
        if (settings.fuelSurcharge && (s.serviceType === 'EMS' || s.serviceType === 'ECO')) {
            base += 3;
        }

        s.fee = (s.serviceType === 'CUSTOM' || parseFloat(s.weight) > 0) ? base : '';
        updatedCount++;
    }

    // Save and Refresh
    await updateHistory();
    updatePreview();
    renderShipments();
    updateSummary();
    updateMeterStatus();
    renderStats();

    } finally {
        if (loadingOverlay) loadingOverlay.style.display = 'none';
    }

    if (enableAR && updatedCount > 0 && (currentServiceTab === 'EMS' || currentServiceTab === 'REG' || currentServiceTab === 'EMS_SPECIAL')) {
        const firstModifiedOriginalIdx = filtered[startIdx - 1].originalIdx;
        
        // Auto-recalculate sequences without prompting, as requested by user
        recalculateTabSequencesFrom(shipments[firstModifiedOriginalIdx].serviceType, firstModifiedOriginalIdx, null);
        await updateHistory();
        updatePreview();
        renderShipments();
        updateSummary();
        
        alert(`🎉 ปรับปรุงข้อมูลแบบกลุ่มสำเร็จเรียบร้อยแล้ว จำนวน ${updatedCount} รายการ!\n\n💡 เมื่อคุณปรับเปลี่ยนสถานะใบตอบรับ (AR) ผ่านเครื่องมือแบบกลุ่ม ระบบจะจัดลำดับเลขที่ในตารางใหม่ให้ถูกต้อง`);
    } else {
        alert(`🎉 ปรับปรุงข้อมูลแบบกลุ่มสำเร็จเรียบร้อยแล้ว จำนวน ${updatedCount} รายการ!`);
    }
}

async function applyBulkImport() {
    const textarea = document.getElementById('batch-import-textarea');
    if (!textarea) return;

    const text = textarea.value;
    if (!text.trim()) {
        alert('⚠️ กรุณากรอกหรือวางข้อมูลผู้รับและรหัสไปรษณีย์ในช่องนำเข้าก่อนครับ');
        return;
    }

    // Filter to get only the shipments currently visible in the active tab
    const isSpecialTab = currentServiceTab === 'EMS_SPECIAL';
    const filtered = shipments.map((s, originalIdx) => ({ ...s, originalIdx }))
                             .filter(s => {
                                 if (isSpecialTab) return s.serviceType === 'EMS' && s.options?.isSpecialEms;
                                 return s.serviceType === currentServiceTab;
                             });

    if (filtered.length === 0) {
        alert('❌ ไม่มีรายการพัสดุในตารางของแท็บปัจจุบันที่จะนำเข้าข้อมูลผู้รับ');
        return;
    }

    // Parse the pasted lines
    const lines = text.split('\n');
    const parsedData = [];
    for (let line of lines) {
        line = normalizeDestinationText(line.trim());
        if (!line) continue;

        // Find a 5-digit number in the line using regex
        const zipMatch = line.match(/\b\d{5}\b/);
        let zip = '';
        let name = line;

        if (zipMatch) {
            zip = zipMatch[0];
            // Remove the zip code from the name
            name = line.replace(zip, '').trim();
        } else {
            // Fallback: If no 5-digit zip code is found, see if there is any number at the end
            const lastNumberMatch = line.match(/\b\d+\b$/);
            if (lastNumberMatch) {
                zip = lastNumberMatch[0];
                name = line.substring(0, line.lastIndexOf(zip)).trim();
            }
        }

        // Clean up name: remove commas, hyphens, tabs, spaces at the ends
        name = name.replace(/^[,-\s\t]+|[,-\s\t]+$/g, '').trim();
        name = name.replace(/[\s\t]+/g, ' ');

        parsedData.push({ name, zip });
    }

    if (parsedData.length === 0) {
        alert('❌ ไม่สามารถวิเคราะห์ข้อมูลผู้รับและรหัสไปรษณีย์จากข้อความที่วางได้ กรุณาตรวจสอบรูปแบบข้อความอีกครั้งครับ');
        return;
    }

    const clearExisting = document.getElementById('batch-import-clear-existing').checked;

    // Respect the range type if the user specified a range in the Batch Helper
    const rangeType = document.getElementById('batch-range-type').value;
    let startIdx = 1;
    let endIdx = filtered.length;

    if (rangeType === 'range') {
        const startVal = parseInt(document.getElementById('batch-start-idx').value);
        const endVal = parseInt(document.getElementById('batch-end-idx').value);

        if (!isNaN(startVal) && !isNaN(endVal) && startVal >= 1 && endVal >= startVal && startVal <= filtered.length) {
            startIdx = startVal;
            endIdx = Math.min(endVal, filtered.length);
        }
    }

    try {
        // Show Loading Overlay
        if (loadingOverlay) {
            const titleEl = loadingOverlay.querySelector('div:nth-of-type(2)');
            const detailEl = loadingOverlay.querySelector('div:nth-of-type(3)');
            if (titleEl) titleEl.textContent = 'กำลังนำเข้าข้อมูลผู้รับแบบกลุ่ม...';
            if (detailEl) detailEl.textContent = 'ระบบกำลังประมวลรายชื่อ ปลายทาง และตรวจสอบรหัสไปรษณีย์';
            loadingOverlay.style.display = 'flex';
        }

        // Let DOM render loader
        await new Promise(resolve => setTimeout(resolve, 50));

        let updatedCount = 0;
    let dataIdx = 0;

    // Loop through the selected range of visible items
    for (let i = startIdx - 1; i <= endIdx - 1; i++) {
        if (dataIdx >= parsedData.length) break; // Paste data exhausted

        const originalIdx = filtered[i].originalIdx;
        const targetShipment = shipments[originalIdx];
        const data = parsedData[dataIdx];

        let appliedAnything = false;

        // Apply recipient name
        if (clearExisting || !targetShipment.recipient) {
            targetShipment.recipient = data.name;
            appliedAnything = true;
        }

        // Apply zip code
        if (clearExisting || !targetShipment.destination) {
            targetShipment.destination = data.zip;
            appliedAnything = true;
        }

        if (!appliedAnything) {
            continue; // Skip this row, don't consume the pasted data
        }

        // Trigger remote area updates if any
        const zip = data.zip;
        if (zip) {
            const isAlwaysRemote = !!REMOTE_AREAS[zip] && !PARTIAL_REMOTE_ZIPS.includes(zip);
            const isIslandPotential = PARTIAL_REMOTE_ZIPS.includes(zip);
            if (!targetShipment.options) targetShipment.options = {};
            targetShipment.options.isRemote = isAlwaysRemote;
            if (isAlwaysRemote) {
                targetShipment.isIsland = false;
            } else if (!isIslandPotential) {
                targetShipment.isIsland = false;
            }
        }

        // Recalculate fee if weight is set
        const w = parseFloat(targetShipment.weight) || 0;
        if (w > 0 && targetShipment.serviceType !== 'CUSTOM') {
            let base = calculateBaseFee(targetShipment.serviceType, w, targetShipment.options || {});
            if (settings.fuelSurcharge && (targetShipment.serviceType === 'EMS' || targetShipment.serviceType === 'ECO')) {
                base += 3;
            }
            targetShipment.fee = base;
        }

        updatedCount++;
        dataIdx++;
    }

    // Save and Refresh UI
    await updateHistory();
    updatePreview();
    renderShipments();
    updateSummary();
    updateMeterStatus();
    renderStats();

    } finally {
        if (loadingOverlay) loadingOverlay.style.display = 'none';
    }

    alert(`🎉 นำเข้าข้อมูลผู้รับและรหัสไปรษณีย์แบบกลุ่มสำเร็จเรียบร้อยแล้ว จำนวน ${updatedCount} รายการ!`);
    textarea.value = '';
}

const batchApplyBtn = document.getElementById('batch-apply-btn');
if (batchApplyBtn) {
    batchApplyBtn.onclick = applyBatchChanges;
}

const batchImportBtn = document.getElementById('batch-import-btn');
if (batchImportBtn) {
    batchImportBtn.onclick = applyBulkImport;
}

updateToggleButtonsState();

window.copyTrackingNumbers = function() {
    const isSpecialTab = currentServiceTab === 'EMS_SPECIAL';
    const activeTabShipments = shipments.map((s, originalIdx) => ({ ...s, originalIdx }))
                             .filter(s => {
                                 if (isSpecialTab) return s.serviceType === 'EMS' && s.options?.isSpecialEms;
                                 return s.serviceType === currentServiceTab;
                             });
                             
    if (activeTabShipments.length === 0) {
        alert('❌ ไม่มีพัสดุในหน้าต่างนี้ให้คัดลอกครับ');
        return;
    }

    let toCopy = [];
    if (selectedShipmentIndices.size > 0) {
        toCopy = activeTabShipments.filter(s => selectedShipmentIndices.has(s.originalIdx));
        if (toCopy.length === 0) {
            toCopy = activeTabShipments;
        }
    } else {
        toCopy = activeTabShipments;
    }

    const trackingList = toCopy
        .map(s => (s.trackingFormatted || '').replace(/[\s-]/g, '').toUpperCase())
        .filter(t => t && t.length >= 13); // valid THP tracking format is 13 chars

    if (trackingList.length === 0) {
        alert('❌ ไม่พบเลขแทร็กกิ้งที่ถูกต้องให้คัดลอก (อาจเป็นพัสดุธรรมดา หรือยังไม่ได้รันเลข)');
        return;
    }

    if (trackingList.length <= 300) {
        const textToCopy = trackingList.join(', ');
        const trackUrl = 'https://track.thailandpost.co.th/dashboard';
        
        navigator.clipboard.writeText(textToCopy).catch(err => {
            console.error('Clipboard copy failed:', err);
        });
        
        alert(`✅ คัดลอกเลขแทร็กสำเร็จ ${trackingList.length} รายการ!\n\nขั้นตอนต่อไป:\n1. ระบบจะเปิดหน้าเว็บ Track.thailandpost ให้\n2. เมื่อหน้าเว็บเปิดขึ้นมา ให้คลิกที่ "ช่องค้นหาสีขาว"\n3. กดปุ่ม "Ctrl + V" (วาง) บนคีย์บอร์ดเพื่อกรอกเลขทั้งหมด\n\n👉 กด "ตกลง/OK" เพื่อเปิดหน้าเว็บได้เลยครับ`);
        window.open(trackUrl, '_blank');
        
    } else {
        showBatchCopyModal(trackingList);
    }
};

window.showBatchCopyModal = function(trackingList) {
    let modal = document.getElementById('batch-copy-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'batch-copy-modal';
        modal.style.cssText = 'display: flex; position: fixed; inset: 0; background: rgba(0,0,0,0.6); z-index: 3000; justify-content: center; align-items: center; backdrop-filter: blur(4px);';
        document.body.appendChild(modal);
    }
    
    const chunks = [];
    const chunkSize = 300;
    for (let i = 0; i < trackingList.length; i += chunkSize) {
        chunks.push(trackingList.slice(i, i + chunkSize));
    }
    
    let buttonsHtml = chunks.map((chunk, index) => {
        const start = index * chunkSize + 1;
        const end = start + chunk.length - 1;
        return `<button onclick="copyBatch(${index})" style="width: 100%; padding: 12px; margin-bottom: 8px; background: #fdf4ff; border: 1px solid #f5d0fe; border-radius: 8px; color: #a21caf; font-size: 0.95rem; font-weight: bold; cursor: pointer; text-align: left; transition: all 0.2s; box-shadow: 0 2px 4px rgba(0,0,0,0.05);" onmouseover="this.style.background='#fae8ff'; this.style.transform='translateY(-1px)';" onmouseout="this.style.background='#fdf4ff'; this.style.transform='none';">
            📋 คัดลอกชุดที่ ${index + 1} (ลำดับที่ ${start} - ${end}) [${chunk.length} รายการ]
        </button>`;
    }).join('');
    
    modal.innerHTML = `
        <div style="background: white; padding: 2rem; border-radius: 16px; width: 500px; max-width: 90%; max-height: 85vh; overflow-y: auto; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.25); display: flex; flex-direction: column;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.2rem; border-bottom: 2px solid #f8fafc; padding-bottom: 0.8rem;">
                <h2 style="margin: 0; color: #0f172a; font-size: 1.2rem; display: flex; align-items: center; gap: 8px;">📦 แบ่งชุดคัดลอกแทร็กกิ้ง</h2>
                <button onclick="document.getElementById('batch-copy-modal').style.display='none'" style="background: none; border: none; font-size: 1.8rem; line-height: 1; color: #94a3b8; cursor: pointer; padding: 0 4px;" onmouseover="this.style.color='#ef4444'" onmouseout="this.style.color='#94a3b8'">&times;</button>
            </div>
            <div style="color: #475569; font-size: 0.9rem; margin-bottom: 1.5rem; line-height: 1.5; background: #f8fafc; padding: 12px; border-radius: 8px; border-left: 4px solid #3b82f6;">
                คุณเลือกหรือมีเลขแทร็กกิ้งทั้งหมด <b>${trackingList.length}</b> รายการ<br>
                ระบบ Track.thailandpost รองรับสูงสุด 300 รายการต่อครั้ง กรุณากดคัดลอกทีละชุดครับ
            </div>
            <div id="batch-copy-buttons-container" style="display: flex; flex-direction: column; gap: 4px;">
                ${buttonsHtml}
            </div>
        </div>
    `;
    
    window._batchCopyChunks = chunks;
    modal.style.display = 'flex';
};

window.copyBatch = function(index) {
    if (!window._batchCopyChunks || !window._batchCopyChunks[index]) return;
    const chunk = window._batchCopyChunks[index];
    const textToCopy = chunk.join(', ');
    const trackUrl = 'https://track.thailandpost.co.th/dashboard';
    
    navigator.clipboard.writeText(textToCopy).catch(err => {
        console.error('Clipboard copy failed:', err);
    });
    
    alert(`✅ คัดลอกชุดที่ ${index + 1} สำเร็จ! (${chunk.length} รายการ)\n\nขั้นตอนต่อไป:\n1. ระบบจะเปิดหน้าเว็บ Track.thailandpost ให้\n2. เมื่อหน้าเว็บเปิดขึ้นมา ให้คลิกที่ "ช่องค้นหาสีขาว"\n3. กดปุ่ม "Ctrl + V" (วาง) บนคีย์บอร์ดเพื่อกรอกเลขทั้งหมด\n\n👉 กด "ตกลง/OK" เพื่อเปิดหน้าเว็บได้เลยครับ`);
    window.open(trackUrl, '_blank');
};

window.showSequencePrompt = function(message, onConfirm) {
    let modal = document.getElementById('sequence-prompt-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'sequence-prompt-modal';
        modal.style.cssText = 'display: flex; position: fixed; inset: 0; background: rgba(0,0,0,0.6); z-index: 3000; justify-content: center; align-items: center; backdrop-filter: blur(4px);';
        document.body.appendChild(modal);
    }
    
    // Extract only the header text before the first bullet point
    const headerText = message.split('- กด')[0].replace(/\n/g, '<br>').trim();
    
    modal.innerHTML = `
        <div style="background: white; padding: 2rem; border-radius: 16px; width: 480px; max-width: 90%; max-height: 85vh; overflow-y: auto; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.25); display: flex; flex-direction: column; text-align: center;">
            <div style="margin-bottom: 1.5rem;">
                <div style="font-size: 3.5rem; margin-bottom: 1rem;">🔄</div>
                <h3 style="margin: 0 0 0.75rem 0; color: #0f172a; font-size: 1.3rem;">จัดลำดับเลขพัสดุรายการถัดไปไหม?</h3>
                <div style="color: #475569; font-size: 0.95rem; line-height: 1.5; background: #f8fafc; padding: 12px; border-radius: 8px;">
                    ${headerText}
                </div>
            </div>
            
            <div style="display: flex; flex-direction: column; gap: 10px;">
                <button id="seq-prompt-all-btn" style="width: 100%; padding: 14px; background: #0ea5e9; border: none; border-radius: 10px; color: white; font-size: 1.05rem; font-weight: bold; cursor: pointer; transition: all 0.2s; box-shadow: 0 4px 6px -1px rgba(14,165,233,0.2);" onmouseover="this.style.background='#0284c7'; this.style.transform='translateY(-2px)';" onmouseout="this.style.background='#0ea5e9'; this.style.transform='none';">
                    🔄 รันเลขใหม่ตั้งแต่รายการถัดไปทั้งหมด
                </button>
                <div style="display: flex; gap: 8px; align-items: stretch;">
                    <input type="number" id="seq-prompt-limit-input" placeholder="ระบุจำนวนรายการ" min="1" style="flex: 1; padding: 12px; border: 1px solid #cbd5e1; border-radius: 10px; text-align: center; font-size: 1rem;">
                    <button id="seq-prompt-limit-btn" style="padding: 12px 20px; background: #f1f5f9; border: 1px solid #e2e8f0; border-radius: 10px; color: #334155; font-size: 0.95rem; font-weight: bold; cursor: pointer; transition: all 0.2s;" onmouseover="this.style.background='#e2e8f0'" onmouseout="this.style.background='#f1f5f9'">
                        รันแค่จำนวนนี้
                    </button>
                </div>
                <button id="seq-prompt-cancel-btn" style="width: 100%; padding: 14px; margin-top: 8px; background: #fef2f2; border: 1px solid #fecaca; border-radius: 10px; color: #dc2626; font-size: 1.05rem; font-weight: bold; cursor: pointer; transition: all 0.2s;" onmouseover="this.style.background='#fee2e2'; this.style.transform='translateY(-1px)';" onmouseout="this.style.background='#fef2f2'; this.style.transform='none';">
                    ❌ ไม่รัน (คงเลขเดิมไว้ แก้แค่บรรทัดเดียว)
                </button>
            </div>
        </div>
    `;
    
    modal.style.display = 'flex';
    // Focus the cancel button by default so Enter closes it
    setTimeout(() => {
        const cancelBtn = document.getElementById('seq-prompt-cancel-btn');
        if (cancelBtn) cancelBtn.focus();
    }, 50);
    
    document.getElementById('seq-prompt-all-btn').onclick = () => {
        modal.style.display = 'none';
        onConfirm("");
    };
    
    document.getElementById('seq-prompt-limit-btn').onclick = () => {
        const val = document.getElementById('seq-prompt-limit-input').value;
        if (!val) {
            alert('โปรดระบุจำนวนรายการที่ต้องการรัน');
            return;
        }
        modal.style.display = 'none';
        onConfirm(val);
    };
    
    document.getElementById('seq-prompt-cancel-btn').onclick = () => {
        modal.style.display = 'none';
        onConfirm(null);
    };
};

// Secret 10-click trigger on © MrAEK (resets if gap > 3 seconds) to toggle License Key button
(function initMrAekSecretTrigger() {
    const triggerEl = document.getElementById('mraek-secret-trigger');
    const licenseBtn = document.getElementById('btn-open-license');
    if (!triggerEl || !licenseBtn) return;

    let clickCount = 0;
    let lastClickTime = 0;

    triggerEl.addEventListener('click', () => {
        const now = Date.now();
        if (now - lastClickTime > 3000) {
            clickCount = 1;
        } else {
            clickCount++;
        }
        lastClickTime = now;

        if (clickCount >= 10) {
            clickCount = 0;
            const isHidden = licenseBtn.style.display === 'none' || getComputedStyle(licenseBtn).display === 'none';
            licenseBtn.style.display = isHidden ? 'flex' : 'none';
        }
    });
})();

// --- 📊 EXPORT CURRENT MANIFEST & SUMMARY TO EXCEL (.xlsx) WITH LIVE FORMULAS (v8.3.0) ---
async function exportCurrentManifestToExcel() {
    if (!shipments || shipments.length === 0) {
        alert('⚠️ ไม่มีรายการพัสดุในหน้าจอสำหรับส่งออกเป็น Excel ครับ');
        return;
    }

    try {
        if (loadingOverlay) {
            const tEl = loadingOverlay.querySelector('div:nth-of-type(2)');
            const dEl = loadingOverlay.querySelector('div:nth-of-type(3)');
            if (tEl) tEl.textContent = 'กำลังสร้างไฟล์ Excel ใบนำส่งและใบสรุป...';
            if (dEl) dEl.textContent = 'จัดเตรียมชีต ใบสรุป และ ใบนำส่ง พร้อมสูตรคำนวณอัตโนมัติ';
            loadingOverlay.style.display = 'flex';
        }

        const ExcelJS = await loadExcelJS();
        const wb = new ExcelJS.Workbook();
        wb.creator = 'Thai Post Bill (TPB)';
        wb.created = new Date();

        const todayStr = new Date().toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' });
        const companyName = settings.company || 'ไม่ระบุชื่อบริษัท';
        const paymentType = settings.paymentType || 'เงินสด';

        // ===== SHEET 1: ใบสรุป =====
        const wsSum = wb.addWorksheet('ใบสรุป');
        wsSum.columns = [
            { width: 32 },
            { width: 16 },
            { width: 20 }
        ];

        wsSum.mergeCells('A1:C1');
        wsSum.getCell('A1').value = `ใบสรุปรายการฝากส่งไปรษณีย์ภัณฑ์ — ${companyName}`;
        wsSum.getCell('A1').font = { bold: true, size: 13, color: { argb: 'FFFFFFFF' } };
        wsSum.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF166534' } };
        wsSum.getCell('A1').alignment = { vertical: 'middle', horizontal: 'center' };
        wsSum.getRow(1).height = 28;

        wsSum.mergeCells('A2:C2');
        wsSum.getCell('A2').value = `วันที่: ${todayStr} | ประเภทการชำระ: ${paymentType}`;
        wsSum.getCell('A2').alignment = { horizontal: 'center' };
        wsSum.getCell('A2').font = { size: 10, color: { argb: 'FF475569' } };

        const sumHeader = wsSum.addRow(['ประเภทบริการ', 'จำนวน (ชิ้น)', 'ค่าบริการรวม (บาท)']);
        sumHeader.font = { bold: true };
        sumHeader.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
        sumHeader.alignment = { horizontal: 'center' };

        const svcGroups = [
            { key: 'EMS',    label: 'EMS (ด่วนพิเศษ)' },
            { key: 'REG',    label: 'ลงทะเบียน (Registered)' },
            { key: 'ECO',    label: 'eCo-Post' },
            { key: 'PARCEL', label: 'พัสดุไปรษณีย์' },
            { key: 'CUSTOM', label: 'บริการอื่นๆ' }
        ];

        const startSumRow = 4;
        svcGroups.forEach(g => {
            const items = shipments.filter(s => (s.serviceType || 'EMS') === g.key);
            const cnt = items.length;
            const fee = items.reduce((acc, it) => acc + (parseFloat(it.fee) || 0), 0);
            const r = wsSum.addRow([g.label, cnt, fee]);
            r.getCell(2).numFmt = '#,##0';
            r.getCell(3).numFmt = '#,##0.00';
        });
        const endSumRow = startSumRow + svcGroups.length - 1;

        const totalRow = wsSum.addRow([
            'รวมทั้งสิ้น',
            { formula: `SUM(B${startSumRow}:B${endSumRow})` },
            { formula: `SUM(C${startSumRow}:C${endSumRow})` }
        ]);
        totalRow.font = { bold: true, size: 11 };
        totalRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
        totalRow.getCell(2).numFmt = '#,##0';
        totalRow.getCell(3).numFmt = '#,##0.00';

        // Optional Carry-Forward block on ใบสรุป
        if (settings.showCarryForward) {
            const cf = await computeCarryForwardForCurrentBatch(shipments, editingArchiveId);
            wsSum.addRow([]);
            const cfTitle = wsSum.addRow(['สรุปยอดสะสมประจำเดือน (ยกมา / ฝากส่งครั้งนี้ / รวมยกไป)', '', '']);
            cfTitle.font = { bold: true, color: { argb: 'FF854D0E' } };
            const rBf = wsSum.addRow(['ยอดยกมา', '', cf.broughtForward]);
            const rCur = wsSum.addRow(['ฝากส่งครั้งนี้', '', { formula: `C${endSumRow + 1}` }]);
            const rTot = wsSum.addRow(['รวม / ยกไป', '', { formula: `C${rBf.number}+C${rCur.number}` }]);
            rTot.font = { bold: true, color: { argb: 'FF166534' } };
            [rBf, rCur, rTot].forEach(r => { r.getCell(3).numFmt = '#,##0.00'; });
        }

        // ===== SHEET 2: ใบนำส่ง =====
        const wsMan = wb.addWorksheet('ใบนำส่ง');
        wsMan.columns = [
            { header: 'ลำดับ', key: 'no', width: 8 },
            { header: 'บริการ', key: 'service', width: 14 },
            { header: 'ผู้รับ', key: 'recipient', width: 28 },
            { header: 'ปลายทาง', key: 'destination', width: 18 },
            { header: 'เลขที่สิ่งของ 13 หลัก', key: 'tracking', width: 22 },
            { header: 'น้ำหนัก (กรัม)', key: 'weight', width: 15 },
            { header: 'ค่าบริการ (บาท)', key: 'fee', width: 16 },
            { header: 'หมายเหตุ', key: 'remarks', width: 24 }
        ];

        const manHeader = wsMan.getRow(1);
        manHeader.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        manHeader.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
        manHeader.alignment = { vertical: 'middle', horizontal: 'center' };
        manHeader.height = 24;

        shipments.forEach((s, i) => {
            const r = wsMan.addRow({
                no: i + 1,
                service: s.serviceType || 'EMS',
                recipient: s.recipient || '',
                destination: s.destination || '',
                tracking: s.trackingFormatted || '',
                weight: parseFloat(s.weight) || 0,
                fee: parseFloat(s.fee) || 0,
                remarks: s.remarks || ''
            });
            r.getCell(1).alignment = { horizontal: 'center' };
            r.getCell(4).alignment = { horizontal: 'center' };
            r.getCell(5).alignment = { horizontal: 'center' };
            r.getCell(6).numFmt = '#,##0';
            r.getCell(7).numFmt = '#,##0.00';
        });

        const lastManRow = shipments.length + 1;
        const manTotal = wsMan.addRow({
            no: '',
            service: '',
            recipient: 'รวมทั้งสิ้น',
            destination: `${shipments.length} ชิ้น`,
            tracking: '',
            weight: { formula: `SUM(F2:F${lastManRow})` },
            fee: { formula: `SUM(G2:G${lastManRow})` },
            remarks: ''
        });
        manTotal.font = { bold: true };
        manTotal.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
        manTotal.getCell(6).numFmt = '#,##0';
        manTotal.getCell(7).numFmt = '#,##0.00';

        // Trigger download
        const buffer = await wb.xlsx.writeBuffer();
        const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const link = document.createElement('a');
        const dateTag = new Date().toISOString().split('T')[0];
        link.href = URL.createObjectURL(blob);
        link.download = `TPB_ใบนำส่ง_${dateTag}.xlsx`;
        link.click();
        URL.revokeObjectURL(link.href);
    } catch (err) {
        console.error(err);
        alert('❌ ไม่สามารถสร้างไฟล์ Excel ได้ กรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ตครับ');
    } finally {
        if (loadingOverlay) loadingOverlay.style.display = 'none';
    }
}

const exportManifestExcelBtn = document.getElementById('export-manifest-excel-btn');
if (exportManifestExcelBtn) {
    exportManifestExcelBtn.onclick = exportCurrentManifestToExcel;
}

// --- 🔔 AUTO-BACKUP REMINDER & 🔗 MAGIC SETUP LINK FOR CORPORATE CLIENTS (v8.4.0) ---
(function initBackupReminderAndMagicSetup() {
    const REMINDER_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
    const SNOOZE_MS = 24 * 60 * 60 * 1000; // 24 hours

    const banner = document.getElementById('backup-reminder-banner');
    const bannerText = document.getElementById('backup-reminder-text');
    const nowBtn = document.getElementById('backup-reminder-now-btn');
    const laterBtn = document.getElementById('backup-reminder-later-btn');
    const exportDataBtn = document.getElementById('export-data-btn');
    const copySetupLinkBtn = document.getElementById('copy-setup-link-btn');
    const lastBackupInfo = document.getElementById('last-backup-info');

    const backupLocInput = document.getElementById('set-backup-location-note');

    function updateLastBackupText() {
        if (backupLocInput && document.activeElement !== backupLocInput) {
            backupLocInput.value = settings.backupLocationNote || '';
        }
        if (!lastBackupInfo) return;
        if (settings && settings.lastBackupAt) {
            const dStr = new Date(settings.lastBackupAt).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' });
            const fName = settings.lastBackupFileName || '-';
            const loc = settings.backupLocationNote || 'โฟลเดอร์ที่เลือกตอนบันทึก (หรือ Downloads)';
            lastBackupInfo.innerHTML = `✅ <b>สำรองล่าสุด:</b> ${dStr}<br>📄 <b>ไฟล์ล่าสุด:</b> ${fName}<br>📁 <b>ตำแหน่งที่เก็บ:</b> ${loc}`;
        } else {
            lastBackupInfo.innerHTML = `ℹ️ ยังไม่เคยสำรองข้อมูลบนเครื่องนี้`;
        }
    }
    window.refreshLastBackupInfoUI = updateLastBackupText;

    if (backupLocInput) {
        backupLocInput.addEventListener('input', async () => {
            settings.backupLocationNote = backupLocInput.value.trim();
            await saveToDB('settings', settings);
            updateLastBackupText();
        });
    }

    if (nowBtn && exportDataBtn) {
        nowBtn.onclick = () => exportDataBtn.click();
    }

    if (laterBtn) {
        laterBtn.onclick = async () => {
            settings.backupSnoozeUntil = Date.now() + SNOOZE_MS;
            await saveToDB('settings', settings);
            if (banner) banner.style.display = 'none';
        };
    }

    // Copy Magic Setup Link (Zero-attachment Email/LINE friendly config link)
    if (copySetupLinkBtn) {
        copySetupLinkBtn.onclick = async () => {
            const configKeys = [
                'company', 'address', 'phone', 'postOffice', 'paymentType',
                'cashThp', 'cashMemberName', 'creditLicense', 'creditThp', 'creditMemberName',
                'meterLicense', 'meterNumber', 'fuelSurcharge', 'showSignatureNames',
                'responsibleName', 'senderName', 'homeZip', 'excludeIslandEMS',
                'excludeIslandEco', 'showCarryForward', 'carryForwardInitial', 'carryForwardPosition', 'hideWeightServices'
            ];
            const payload = {};
            configKeys.forEach(k => {
                if (settings[k] !== undefined && settings[k] !== '') payload[k] = settings[k];
            });
            try {
                const jsonStr = JSON.stringify(payload);
                const bytes = new TextEncoder().encode(jsonStr);
                let bin = '';
                bytes.forEach(b => { bin += String.fromCharCode(b); });
                const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
                const baseUrl = window.location.origin + window.location.pathname;
                const orgQuery = CURRENT_ORG_ID ? `org=${encodeURIComponent(CURRENT_ORG_ID)}&` : '';
                const magicUrl = `${baseUrl}?${orgQuery}setup=${b64}`;

                await navigator.clipboard.writeText(magicUrl);
                alert(`🔗 คัดลอกลิงก์ตั้งค่าฟอร์มของ "${settings.company || 'บริษัทนี้'}" เรียบร้อยแล้ว!\n\nสามารถส่งลิงก์นี้ทาง Email หรือ LINE ให้ลูกค้าคลิกเปิดได้เลยโดยไม่ต้องแนบไฟล์ครับ`);
            } catch (err) {
                console.error(err);
                alert('❌ ไม่สามารถคัดลอกลิงก์ได้ กรุณาลองใหม่อีกครั้งครับ');
            }
        };
    }

    // Check Magic Setup URL & Backup Reminder after app finishes initializing
    setTimeout(async () => {
        try {
            updateLastBackupText();

            // 1. Handle ?setup=... Magic Setup Link
            const params = new URLSearchParams(window.location.search);
            const setupParam = params.get('setup');
            if (setupParam) {
                const b64 = setupParam.replace(/-/g, '+').replace(/_/g, '/');
                const bin = atob(b64);
                const bytes = new Uint8Array(bin.length);
                for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
                const decoded = JSON.parse(new TextDecoder().decode(bytes));
                const compLabel = decoded.company || 'บริษัทที่กำหนด';
                if (confirm(`🔗 ตรวจพบลิงก์ตั้งค่าฟอร์มสำหรับ "${compLabel}"\n\nต้องการนำเข้าการตั้งค่าหัวกระดาษและรูปแบบใบนำส่งนี้ใช่หรือไม่?`)) {
                    Object.assign(settings, decoded);
                    await saveToDB('settings', settings);
                    if (typeof populateSettingsUI === 'function') populateSettingsUI();
                    if (typeof updateMeterStatus === 'function') updateMeterStatus();
                    alert(`✅ ตั้งค่าฟอร์มสำหรับ "${compLabel}" เรียบร้อยพร้อมใช้งานแล้วครับ!`);
                }
                // Clean ?setup=... from URL while preserving ?org=...
                const cleanUrl = CURRENT_ORG_ID ? `${window.location.pathname}?org=${encodeURIComponent(CURRENT_ORG_ID)}` : window.location.pathname;
                window.history.replaceState({}, document.title, cleanUrl);
            }

            // 2. Check Auto-Backup Reminder
            if (!banner) return;
            const now = Date.now();
            if (settings.backupSnoozeUntil && now < settings.backupSnoozeUntil) return;

            const archives = await loadAllArchives();
            const activeArchives = (archives || []).filter(a => !a.isBackup);
            if (activeArchives.length === 0) return;

            const lastBk = settings.lastBackupAt || 0;
            const daysSince = lastBk ? Math.floor((now - lastBk) / 86400000) : null;

            if (!lastBk || (now - lastBk) >= REMINDER_INTERVAL_MS) {
                if (bannerText) {
                    bannerText.innerHTML = lastBk
                        ? `<b>แจ้งเตือนสำรองข้อมูล:</b> คุณไม่ได้สำรองข้อมูลมาแล้ว <b>${daysSince} วัน</b> (มีประวัติ ${activeArchives.length} รายการ) แนะนำให้กดสำรองเก็บไว้ใน Google Drive / OneDrive ของบริษัท`
                        : `<b>แจ้งเตือนสำรองข้อมูล:</b> คุณมีประวัติใบนำส่งในเครื่อง <b>${activeArchives.length} รายการ</b> และยังไม่เคยสำรองข้อมูล แนะนำให้กดสำรองเก็บไว้เพื่อป้องกันข้อมูลสูญหาย`;
                }
                banner.style.display = 'flex';
            }
        } catch (err) {
            console.warn('Backup reminder / Magic setup check skipped:', err);
        }
    }, 1500);
})();

// --- 📅 PROMINENT DASHBOARD QUICK DATE / ROUND / COMPANY BAR SYNC (v8.7.0) ---
(function initDashboardQuickMetaBar() {
    const qDate = document.getElementById('quick-date-input');
    const qSession = document.getElementById('quick-session-input');
    const qItemsPerPage = document.getElementById('quick-items-per-page');
    const qBadge = document.getElementById('quick-company-payment-badge');
    const setDateEl = document.getElementById('set-date');
    const setSessionEl = document.getElementById('set-session');
    const saveSettingsBtn = document.getElementById('save-settings-btn');

    function syncQuickMetaUI() {
        if (qDate && document.activeElement !== qDate) qDate.value = settings.date || '';
        if (qSession && document.activeElement !== qSession) qSession.value = settings.session || '';
        if (qItemsPerPage) qItemsPerPage.value = String(settings.itemsPerPage || 25);
        if (qBadge) {
            const comp = settings.company ? settings.company.trim() : 'ยังไม่ระบุบริษัท';
            const pay = settings.paymentType || 'เงินสด';
            const payIcon = pay === 'เงินเชื่อ' ? '💳' : (pay === 'เครื่องประทับไปรษณียากร' ? '📠' : '💵');
            qBadge.innerHTML = `<span>🏢 ${comp}</span><span style="color:#cbd5e1;">|</span><span style="color:#0369a1;">${payIcon} ${pay}</span>`;
        }
    }

    if (qDate) {
        qDate.addEventListener('input', async () => {
            settings.date = qDate.value;
            if (setDateEl) setDateEl.value = qDate.value;
            await saveToDB('settings', settings);
        });
    }
    if (qSession) {
        qSession.addEventListener('input', async () => {
            settings.session = qSession.value;
            if (setSessionEl) setSessionEl.value = qSession.value;
            await saveToDB('settings', settings);
        });
    }
    if (qItemsPerPage) {
        qItemsPerPage.addEventListener('change', async () => {
            settings.itemsPerPage = parseInt(qItemsPerPage.value, 10) || 25;
            await saveToDB('settings', settings);
        });
    }
    if (saveSettingsBtn) {
        saveSettingsBtn.addEventListener('click', () => setTimeout(syncQuickMetaUI, 150));
    }

    // Initial sync after DB loads
    setTimeout(syncQuickMetaUI, 800);
    setTimeout(syncQuickMetaUI, 1800);
})();
