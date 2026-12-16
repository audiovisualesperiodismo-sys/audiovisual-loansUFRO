// ==========================================
// CONFIGURACIÓN Y ESTADO DE LA APLICACIÓN
// ==========================================

const DEFAULT_FIREBASE_CONFIG = {
    apiKey: "AIzaSyBVgdTvfTsxQzn91I0NK1aJh6KnFHe-KJM",
    authDomain: "avp-ufro.firebaseapp.com",
    projectId: "avp-ufro",
    storageBucket: "avp-ufro.firebasestorage.app",
    messagingSenderId: "343848021421",
    appId: "1:343848021421:web:6247a0392bea3f1a36c524"
};

const DEFAULT_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycby9yUnO4S7n2b80Lm65aKjWV_xe5CZI3Lkq3NkyNrKwi-hJ-rvKfcXfUp5ziVRqOHg4/exec';

const CONFIG = {
    demoMode: false,
    backendMode: localStorage.getItem('audiolend_backend_mode') || 'sheets',
    firebaseConfig: (() => {
        try {
            const raw = localStorage.getItem('audiolend_firebase_config');
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && parsed.projectId) return parsed;
            }
            return { ...DEFAULT_FIREBASE_CONFIG };
        } catch (e) {
            return { ...DEFAULT_FIREBASE_CONFIG };
        }
    })(),
    scriptUrl: localStorage.getItem('audiolend_script_url') || DEFAULT_SCRIPT_URL,
    sheetUrl: localStorage.getItem('audiolend_sheet_url') || 'https://docs.google.com/spreadsheets/d/1HTRMz15UmVqTHgGkU95OjK7wihZJgEm05G7QfgNqNeg/edit',
    adminPassword: 'adminfelipe',
};

let firestoreDb = null;
let firebaseAuth = null;
let firestoreConfigured = false;
let firestoreUnsubscribers = [];
let firestoreAdminUnsubscribers = [];
let firebaseAuthListenerRegistered = false;

// Base de Datos en Memoria para el MODO DEMO (Columnas reales de la UFRO)
const DEMO_DATABASE = {
    inventory: [
        { id: 1, category: "Cámaras", name: "Sony Alpha 7 III", total: 5, available: 5, codes: ["SONY-01", "SONY-02", "SONY-03", "SONY-04", "SONY-05"], image: "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=500&auto=format&fit=crop&q=60", description: "Cámara mirrorless Full Frame ideal para video y fotografía profesional." },
        { id: 2, category: "Cámaras", name: "Canon EOS R6", total: 3, available: 2, codes: ["CAN-01", "CAN-02", "CAN-03"], image: "https://images.unsplash.com/photo-1502982720700-bfff97f2ecac?w=500&auto=format&fit=crop&q=60", description: "Cámara mirrorless Full Frame con excelente estabilización e ideal para tomas de acción." },
        { id: 3, category: "Trípodes", name: "Manfrotto Pro", total: 6, available: 5, codes: ["MAN-01", "MAN-02", "MAN-03", "MAN-04", "MAN-05", "MAN-06"], image: "https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?w=500&auto=format&fit=crop&q=60", description: "Trípode de video profesional con cabezal fluido y gran capacidad de carga." },
        { id: 4, category: "Trípodes", name: "Benro Aero Video", total: 4, available: 4, codes: ["BEN-01", "BEN-02", "BEN-03", "BEN-04"], image: "https://images.unsplash.com/photo-1590233649088-e81e12a897b1?w=500&auto=format&fit=crop&q=60", description: "Trípode compacto para viajes y grabaciones rápidas con paneo suave." },
        { id: 5, category: "Audio", name: "Micrófono Røde Wireless Go", total: 8, available: 8, codes: ["RODE-01", "RODE-02", "RODE-03", "RODE-04", "RODE-05", "RODE-06", "RODE-07", "RODE-08"], image: "https://images.unsplash.com/photo-1590602847861-f357a9332bbc?w=500&auto=format&fit=crop&q=60", description: "Sistema de micrófono inalámbrico ultracompacto ideal para entrevistas rápidas." },
        { id: 6, category: "Audio", name: "Boom Sennheiser ME66", total: 3, available: 1, codes: ["SENN-01", "SENN-02", "SENN-03"], image: "https://images.unsplash.com/photo-1590602846989-e2458b330d3b?w=500&auto=format&fit=crop&q=60", description: "Micrófono de cañón profesional con excelente direccionalidad y rechazo de ruido ambiente." },
        { id: 7, category: "Luces", name: "Foco Led Aputure 300d II", total: 4, available: 4, codes: ["AP-01", "AP-02", "AP-03", "AP-04"], image: "https://images.unsplash.com/photo-1507679799987-c73779587ccf?w=500&auto=format&fit=crop&q=60", description: "Luz LED de alta potencia para iluminación de sets de grabación profesional." },
        { id: 8, category: "Luces", name: "Kit Led Neewer 480", total: 5, available: 5, codes: ["NW-01", "NW-02", "NW-03", "NW-04", "NW-05"], image: "https://images.unsplash.com/photo-1616440347437-b1c73416efc2?w=500&auto=format&fit=crop&q=60", description: "Kit de focos LED portátiles con temperatura de color regulable para estudio de retrato y entrevistas." }
    ],
    students: [],
    loans: []
};

// Estado Local
let appState = {
    inventory: [],
    students: [],
    loans: [],
    cart: [],
    subjects: [],
    categories: [],
    selectedCategory: "Cámaras",
    validatedStudent: null,
    isAdminLoggedIn: false,
    activeAdminSubtab: "admin-tab-loans",
    activeAdminLoanFilter: "all",
    adminLoanCategoryFilter: "",
    adminLoanEquipmentFilter: "",
    adminLoanStudentFilter: "",
    currentDeliveryLoanId: null,
    currentReturnLoanId: null,
    currentContactLoanId: null,
    tempDeliveryItems: [],
    adminStudentsSearchQuery: "",
    adminStudentsFilter: "all",
    expandedLoanIds: new Set(),
    adminEqSearch: "",
    adminEqCategory: "all",
    adminEqStatus: "all",
    currentMaintItem: null,
    currentDecomItem: null,
    currentEditItem: null
};

// Referencias DOM
const dom = {
    navButtons: document.querySelectorAll('.nav-btn'),
    tabContents: document.querySelectorAll('.tab-content'),
    currentSectionTitle: document.getElementById('current-section-title'),
    currentSectionSubtitle: document.getElementById('current-section-subtitle'),
    connectionStatus: document.getElementById('connection-status'),
    modeToggle: document.getElementById('mode-toggle'),
    modeSwitchContainer: document.getElementById('mode-switch-container'),
    btnRefresh: document.getElementById('btn-refresh'),
    offlineSyncBanner: document.getElementById('offline-sync-banner'),
    offlineSyncText: document.getElementById('offline-sync-text'),
    btnSyncNow: document.getElementById('btn-sync-now'),
    btnClearQueue: document.getElementById('btn-clear-queue'),
    categoryTabs: document.getElementById('category-tabs-list'),
    equipmentGrid: document.getElementById('equipment-grid-container'),
    selectedItems: document.getElementById('selected-items-container'),
    studentRut: document.getElementById('student-rut'),
    btnVerifyStudent: document.getElementById('btn-verify-student'),
    studentValidationForm: document.getElementById('student-validation-form'),
    studentInfoBox: document.getElementById('student-info-box'),
    studentStatusBadge: document.getElementById('student-status-badge'),
    studentStatusText: document.getElementById('student-status-text'),
    displayStudentName: document.getElementById('display-student-name'),
    displayStudentEmail: document.getElementById('display-student-email'),
    displayStudentCareer: document.getElementById('display-student-career'), // Usado para mostrar Fono
    studentDebtWarning: document.getElementById('student-debt-warning'),
    displayStudentDebt: document.getElementById('display-student-debt'),
    inventoryCodesGroup: document.getElementById('inventory-codes-group'),
    inventoryInputsList: document.getElementById('inventory-inputs-list'),
    btnConfirmLoan: document.getElementById('btn-confirm-loan'),
    loanDetailsGroup: document.getElementById('loan-details-group'),
    loanDateOut: document.getElementById('loan-date-out'),
    loanDateIn: document.getElementById('loan-date-in'),
    loanSubject: document.getElementById('loan-subject'),
    adminLoginForm: document.getElementById('admin-login-form'),
    adminEmail: document.getElementById('admin-email'),
    adminEmailHelper: document.getElementById('admin-email-helper'),
    adminPassword: document.getElementById('admin-password'),
    btnAdminLoginSubmit: document.getElementById('btn-admin-login-submit'),
    adminLoginContainer: document.getElementById('admin-login-container'),
    adminDashboardContainer: document.getElementById('admin-dashboard-container'),
    adminSubnavButtons: document.querySelectorAll('.admin-subnav-btn'),
    adminTabContents: document.querySelectorAll('.admin-tab-content'),
    adminLoansTableBody: document.getElementById('admin-loans-table-body'),
    adminLoanFilterBtns: document.querySelectorAll('.btn-filter'),
    adminFilterStudent: document.getElementById('admin-filter-student'),
    btnClearStudentFilter: document.getElementById('btn-clear-student-filter'),
    adminFilterCategory: document.getElementById('admin-filter-category'),
    adminFilterEquipment: document.getElementById('admin-filter-equipment'),
    btnClearEquipmentFilter: document.getElementById('btn-clear-equipment-filter'),
    adminEquipmentStatusCard: document.getElementById('admin-equipment-status-card'),
    formAddEquipment: document.getElementById('form-add-equipment'),
    eqCategory: document.getElementById('eq-category'),
    newCategoryWrapper: document.getElementById('new-category-wrapper'),
    eqNewCategory: document.getElementById('eq-new-category'),
    btnToggleNewCat: document.getElementById('btn-toggle-new-cat'),
    btnCancelNewCat: document.getElementById('btn-cancel-new-cat'),
    formAddStudent: document.getElementById('form-add-student'),
    stStatusSelect: document.getElementById('st-status'),
    stDebtGroup: document.getElementById('st-debt-group'),
    stBlockDateGroup: document.getElementById('st-block-date-group'),
    stBlockDate: document.getElementById('st-block-date'),
    adminEquipmentList: document.getElementById('admin-equipment-list'),
    adminStudentsList: document.getElementById('admin-students-list'),
    adminStudentsSearch: document.getElementById('admin-students-search'),
    
    // Gestión Especializada de Equipos y Stock (Fase 37)
    adminTabEquipment: document.getElementById('admin-tab-equipment'),
    adminTabStudents: document.getElementById('admin-tab-students'),
    adminTabSettings: document.getElementById('admin-tab-settings'),
    adminEquipmentStockContainer: document.getElementById('admin-equipment-stock-container'),
    btnOpenAddEquipmentModal: document.getElementById('btn-open-add-equipment-modal'),
    adminEqSearchInput: document.getElementById('admin-eq-search-input'),
    adminEqCategoryFilter: document.getElementById('admin-eq-category-filter'),
    btnEqFilters: document.querySelectorAll('.btn-eq-filter'),
    kpiEqModels: document.getElementById('kpi-eq-models'),
    kpiEqTotalUnits: document.getElementById('kpi-eq-total-units'),
    kpiEqAvailableUnits: document.getElementById('kpi-eq-available-units'),
    kpiEqLoanedUnits: document.getElementById('kpi-eq-loaned-units'),
    kpiEqMaintenanceUnits: document.getElementById('kpi-eq-maintenance-units'),
    kpiEqDecommissionedUnits: document.getElementById('kpi-eq-decommissioned-units'),
    countEqAll: document.getElementById('count-eq-all'),
    countEqAvailable: document.getElementById('count-eq-available'),
    countEqLoan: document.getElementById('count-eq-loan'),
    countEqMaintenance: document.getElementById('count-eq-maintenance'),
    countEqOut: document.getElementById('count-eq-out'),
    modalAddEquipment: document.getElementById('modal-add-equipment'),
    btnCloseModalAddEquipment: document.getElementById('btn-close-modal-add-equipment'),
    btnCancelAddEquipment: document.getElementById('btn-cancel-add-equipment'),
    formAddEquipmentModal: document.getElementById('form-add-equipment-modal'),
    modalEqCategory: document.getElementById('modal-eq-category'),
    modalNewCategoryWrapper: document.getElementById('modal-new-category-wrapper'),
    modalEqNewCategory: document.getElementById('modal-eq-new-category'),
    btnModalToggleNewCat: document.getElementById('btn-modal-toggle-new-cat'),
    btnModalCancelNewCat: document.getElementById('btn-modal-cancel-new-cat'),
    modalMaintenance: document.getElementById('modal-maintenance'),
    btnCloseModalMaintenance: document.getElementById('btn-close-modal-maintenance'),
    btnCancelMaintSend: document.getElementById('btn-cancel-maint-send'),
    formSendMaintenance: document.getElementById('form-send-maintenance'),
    btnTabSendMaint: document.getElementById('btn-tab-send-maint'),
    btnTabViewMaint: document.getElementById('btn-tab-view-maint'),
    maintViewSend: document.getElementById('maint-view-send'),
    maintViewList: document.getElementById('maint-view-list'),
    modalDecommission: document.getElementById('modal-decommission'),
    btnCloseModalDecommission: document.getElementById('btn-close-modal-decommission'),
    btnCancelDecom: document.getElementById('btn-cancel-decom'),
    formDecommissionUnit: document.getElementById('form-decommission-unit'),
    modalEditEquipment: document.getElementById('modal-edit-equipment'),
    btnCloseModalEditEquipment: document.getElementById('btn-close-modal-edit-equipment'),
    btnCancelEditEq: document.getElementById('btn-cancel-edit-eq'),
    formEditEquipment: document.getElementById('form-edit-equipment'),
    btnSaveSettings: document.getElementById('btn-save-settings'),
    scriptUrlInput: document.getElementById('script-url-input'),
    sheetUrlInput: document.getElementById('sheet-url-input'),
    linkGoogleSheet: document.getElementById('link-google-sheet'),
    btnLogout: document.getElementById('btn-logout'),
    btnLogoutSubnav: document.getElementById('btn-logout-subnav'),
    btnToggleAllLoans: document.getElementById('btn-toggle-all-loans'),
    btnToggleAllLoansText: document.getElementById('btn-toggle-all-loans-text'),
    btnSyncInventoryStock: document.getElementById('btn-sync-inventory-stock'),
    btnExportExcel: document.getElementById('btn-export-excel'),
    btnManualBackupSheet: document.getElementById('btn-manual-backup-sheet'),
    btnReorderSheetLoans: document.getElementById('btn-reorder-sheet-loans'),
    btnReorderSheet: document.getElementById('btn-reorder-sheet'),
    firebaseStatusBadge: document.getElementById('firebase-status-badge'),
    selectBackendMode: document.getElementById('select-backend-mode'),
    firebaseConfigInput: document.getElementById('firebase-config-input'),
    btnSaveFirebaseConfig: document.getElementById('btn-save-firebase-config'),
    btnTestFirebase: document.getElementById('btn-test-firebase'),
    btnSeedFirebase: document.getElementById('btn-seed-firebase'),
    firebaseAuthStatusText: document.getElementById('firebase-auth-status-text'),
    firebaseInlineSignin: document.getElementById('firebase-inline-signin'),
    firebaseSettingsEmail: document.getElementById('firebase-settings-email'),
    firebaseSettingsPassword: document.getElementById('firebase-settings-password'),
    btnFirebaseInlineSignin: document.getElementById('btn-firebase-inline-signin'),
    btnFirebaseSignout: document.getElementById('btn-firebase-signout'),
    displayLastBackupTime: document.getElementById('display-last-backup-time'),
    btnTriggerBackupNow: document.getElementById('btn-trigger-backup-now'),
    toastContainer: document.getElementById('toast-container'),
    chartPopularCategory: document.getElementById('chart-popular-category'),
    
    // Modales
    scannerModal: document.getElementById('scanner-modal'),
    btnCloseScanner: document.getElementById('btn-close-scanner'),
    deliveryModal: document.getElementById('delivery-modal'),
    btnCloseDelivery: document.getElementById('btn-close-delivery'),
    btnCancelDelivery: document.getElementById('btn-cancel-delivery'),
    deliveryInputsContainer: document.getElementById('delivery-inputs-container'),
    deliveryGlobalObs: document.getElementById('delivery-global-obs'),
    btnConfirmDelivery: document.getElementById('btn-confirm-delivery'),
    deliveryAddEquipmentSelect: document.getElementById('delivery-add-equipment-select'),
    btnDeliveryAddEquipment: document.getElementById('btn-delivery-add-equipment'),
    successModal: document.getElementById('success-modal'),
    btnCloseSuccess: document.getElementById('btn-close-success'),
    successLoanSummary: document.getElementById('success-loan-summary'),
    
    // Devolución Modal
    returnModal: document.getElementById('return-modal'),
    btnCloseReturn: document.getElementById('btn-close-return'),
    btnCancelReturn: document.getElementById('btn-cancel-return'),
    btnConfirmReturn: document.getElementById('btn-confirm-return'),
    returnItemsContainer: document.getElementById('return-items-container'),
    returnGlobalObs: document.getElementById('return-global-obs'),
    
    // Contactar Alumno Modal (Fase 52)
    contactModal: document.getElementById('contact-modal'),
    btnCloseContact: document.getElementById('btn-close-contact'),
    btnCancelContact: document.getElementById('btn-cancel-contact'),
    contactLoanSummary: document.getElementById('contact-loan-summary'),
    contactTemplateSelect: document.getElementById('contact-template-select'),
    contactEmailInput: document.getElementById('contact-email-input'),
    contactSubjectInput: document.getElementById('contact-subject-input'),
    contactMessageInput: document.getElementById('contact-message-input'),
    btnSendContactEmail: document.getElementById('btn-send-contact-email'),
    btnContactWhatsappLink: document.getElementById('btn-contact-whatsapp-link'),
    
    // Métricas
    metricTotalEquipos: document.getElementById('metric-total-equipos'),
    metricPrestamosActivos: document.getElementById('metric-prestamos-activos'),
    metricPrestamosAtrasados: document.getElementById('metric-prestamos-atrasados'),
    metricAlumnosBloqueados: document.getElementById('metric-alumnos-bloqueados'),
    metricTotalHistorico: document.getElementById('metric-total-historico'),
};

let charts = {
    popularItems: null,
    flowDays: null,
    topStudents: null,
    subjectDistribution: null,
    overdueStatus: null
};

let html5QrReader = null;

// ==========================================
// INICIALIZACIÓN
// ==========================================

document.addEventListener('DOMContentLoaded', () => {
    CONFIG.demoMode = dom.modeToggle.checked;
    dom.scriptUrlInput.value = CONFIG.scriptUrl;
    if (dom.sheetUrlInput) {
        dom.sheetUrlInput.value = CONFIG.sheetUrl.includes('1_YOUR_SHEET_ID') ? '' : CONFIG.sheetUrl;
    }
    
    // Rollback limpio y unificado a Google Sheets en TODOS los dispositivos (alumnos, Mac, iPad y teléfonos)
    if (!localStorage.getItem('audiolend_rollback_sheets_v1')) {
        localStorage.setItem('audiolend_backend_mode', 'sheets');
        localStorage.removeItem('audiolend_offline_cache');
        localStorage.removeItem('audiolend_offline_queue');
        const savedUrl = localStorage.getItem('audiolend_script_url') || '';
        if (!savedUrl || savedUrl.includes('AKfycbywwlkVaHLmOA')) {
            localStorage.setItem('audiolend_script_url', DEFAULT_SCRIPT_URL);
            CONFIG.scriptUrl = DEFAULT_SCRIPT_URL;
            if (dom.scriptUrlInput) dom.scriptUrlInput.value = DEFAULT_SCRIPT_URL;
        }
        localStorage.setItem('audiolend_rollback_sheets_v1', 'true');
        CONFIG.backendMode = 'sheets';
    }

    // Forzar limpieza de base demo antigua para empezar de cero
    if (!localStorage.getItem('audiolend_clean_slate_v1')) {
        localStorage.removeItem('audiolend_demo_inventory');
        localStorage.removeItem('audiolend_demo_students');
        localStorage.removeItem('audiolend_demo_loans');
        localStorage.setItem('audiolend_clean_slate_v1', 'true');
    }
    
    // Configurar fecha mínima de retiro (hoy) y máxima (hoy + 2 días de antelación)
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    const minDateStr = `${yyyy}-${mm}-${dd}`;
    
    const maxAdvanceDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 2);
    const maxY = maxAdvanceDate.getFullYear();
    const maxM = String(maxAdvanceDate.getMonth() + 1).padStart(2, '0');
    const maxD = String(maxAdvanceDate.getDate()).padStart(2, '0');
    const maxDateStr = `${maxY}-${maxM}-${maxD}`;
    
    if (dom.loanDateOut) {
        dom.loanDateOut.min = minDateStr;
        dom.loanDateOut.max = maxDateStr;
    }
    
    initEventListeners();
    loadData();
    setupNetworkListeners();
    startHeartbeat();
    setTimeout(() => checkAndTriggerScheduledBackup(), 5000);
    lucide.createIcons();
    
    // Registro de Service Worker para PWA (Fase 23)
    if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('./sw.js')
                .then(reg => console.log('Service Worker registrado con éxito', reg))
                .catch(err => console.warn('Error al registrar Service Worker', err));
        });
    }
});

function getDirectImageUrl(url) {
    if (!url) return '';
    url = url.trim();
    if (url.includes('drive.google.com') || url.includes('docs.google.com')) {
        let fileId = '';
        const dMatch = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
        if (dMatch && dMatch[1]) {
            fileId = dMatch[1];
        } else {
            const idMatch = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
            if (idMatch && idMatch[1]) {
                fileId = idMatch[1];
            }
        }
        if (fileId) {
            return `https://lh3.googleusercontent.com/d/${fileId}`;
        }
    }
    return url;
}

function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return str.toString()
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function normalizeEquipName(str) {
    if (!str) return '';
    return str.toString()
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\s+/g, ' ');
}

function cleanCategoryName(cat) {
    if (!cat) return "Otros";
    const clean = cat.toString().trim().replace(/\s+/g, ' ').normalize("NFC");
    const norm = clean.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    if (norm === "camaras" || norm === "camara") return "Cámaras";
    if (norm === "tripodes" || norm === "tripode") return "Trípodes";
    if (norm === "microfonos" || norm === "microfono") return "Micrófonos";
    if (norm === "iluminacion" || norm === "iluminaciones" || norm === "luces") return "Iluminación";
    return clean;
}

function groupInventoryItems(rawInventory) {
    const grouped = [];
    if (!rawInventory || !Array.isArray(rawInventory)) return [];
    
    rawInventory.forEach(item => {
        if (!item || !item.name) return;
        const normalizedName = item.name.trim();
        const existing = grouped.find(i => i.name.toLowerCase() === normalizedName.toLowerCase());
        const cleanCat = cleanCategoryName(item.category);
        
        if (existing) {
            existing.total += parseInt(item.total) || 0;
            existing.available += parseInt(item.available) || 0;
            existing.maintenance = (existing.maintenance || 0) + (parseInt(item.maintenance) || 0);
            existing.decommissioned = (existing.decommissioned || 0) + (parseInt(item.decommissioned) || 0);
            if (item.maintenanceNotes && Array.isArray(item.maintenanceNotes)) {
                existing.maintenanceNotes = [...(existing.maintenanceNotes || []), ...item.maintenanceNotes];
            }
            if (item.decommissionedNotes && Array.isArray(item.decommissionedNotes)) {
                existing.decommissionedNotes = [...(existing.decommissionedNotes || []), ...item.decommissionedNotes];
            }
            if (item.codes && Array.isArray(item.codes)) {
                item.codes.forEach(c => {
                    const cleanCode = c.trim();
                    if (cleanCode && !existing.codes.includes(cleanCode)) {
                        existing.codes.push(cleanCode);
                    }
                });
            }
            if (!existing.image && item.image) {
                existing.image = getDirectImageUrl(item.image);
            }
            if (!existing.description && item.description) {
                existing.description = item.description;
            }
            if (cleanCat && (!existing.category || existing.category === "Otros")) {
                existing.category = cleanCat;
            }
        } else {
            grouped.push({
                id: item.id,
                category: cleanCat,
                name: normalizedName,
                total: parseInt(item.total) || 0,
                available: parseInt(item.available) || 0,
                maintenance: parseInt(item.maintenance) || 0,
                decommissioned: parseInt(item.decommissioned) || 0,
                maintenanceNotes: Array.isArray(item.maintenanceNotes) ? [...item.maintenanceNotes] : [],
                decommissionedNotes: Array.isArray(item.decommissionedNotes) ? [...item.decommissionedNotes] : [],
                codes: item.codes ? [...item.codes].map(c => c.trim()) : [],
                image: item.image ? getDirectImageUrl(item.image) : "",
                description: item.description || ""
            });
        }
    });
    return grouped;
}

// ==========================================
// MOTOR DE CONECTIVIDAD, CACHÉ Y COLA OFFLINE
// ==========================================

async function fetchWithTimeout(resource, options = {}, timeoutMs = 12000) {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const response = await fetch(resource, {
            ...options,
            signal: controller.signal
        });
        clearTimeout(id);
        return response;
    } catch (err) {
        clearTimeout(id);
        throw err;
    }
}

async function fetchWithRetry(resource, options = {}, retries = 2, delayMs = 1000, timeoutMs = 12000) {
    let lastError = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
        try {
            const res = await fetchWithTimeout(resource, options, timeoutMs);
            if (!res.ok) {
                throw new Error(`HTTP ${res.status}`);
            }
            return res;
        } catch (err) {
            lastError = err;
            if (attempt < retries) {
                await new Promise(resolve => setTimeout(resolve, delayMs * (attempt + 1)));
            }
        }
    }
    throw lastError;
}

const OFFLINE_QUEUE_KEY = 'audiolend_offline_queue';

function getOfflineQueue() {
    try {
        const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
        return raw ? JSON.parse(raw) : [];
    } catch (e) {
        console.error("Error leyendo offline queue:", e);
        return [];
    }
}

function saveOfflineQueue(queue) {
    try {
        localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
    } catch (e) {
        console.error("Error guardando offline queue:", e);
    }
    updateOfflineBanner();
}

function addToOfflineQueue(item) {
    const queue = getOfflineQueue();
    const isDup = queue.some(q => q.action === item.action && q.payload && q.payload.loanId === item.payload.loanId);
    if (!isDup) {
        queue.push({
            id: 'sync_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6),
            action: item.action,
            payload: item.payload,
            description: item.description || item.action,
            createdAt: Date.now()
        });
        saveOfflineQueue(queue);
    }
    setConnectionState("pending");
}

let isFlushingQueue = false;
async function flushOfflineQueue() {
    if (isFlushingQueue) return;
    if (CONFIG.demoMode || !CONFIG.scriptUrl) return;
    if (!navigator.onLine) {
        updateOfflineBanner();
        return;
    }

    let queue = getOfflineQueue();
    if (queue.length === 0) {
        updateOfflineBanner();
        return;
    }

    isFlushingQueue = true;
    setConnectionState("syncing");
    if (dom.btnSyncNow) {
        dom.btnSyncNow.disabled = true;
        dom.btnSyncNow.innerHTML = '<i data-lucide="loader" class="spin"></i> Sincronizando...';
    }
    if (dom.btnClearQueue) {
        dom.btnClearQueue.disabled = true;
    }
    if (window.lucide) lucide.createIcons();

    let syncedCount = 0;
    let discardedCount = 0;

    // Purgar operaciones obsoletas (> 24 horas)
    const freshQueue = queue.filter(item => !item.createdAt || (Date.now() - item.createdAt <= 86400000));
    if (freshQueue.length !== queue.length) {
        queue = freshQueue;
        saveOfflineQueue(queue);
    }

    for (const op of [...queue]) {
        op.attempts = (op.attempts || 0) + 1;
        try {
            const url = `${CONFIG.scriptUrl}?action=${op.action}`;
            const res = await fetchWithRetry(url, {
                method: 'POST',
                mode: 'cors',
                headers: { 'Content-Type': 'text/plain' },
                body: JSON.stringify(op.payload)
            }, 1, 1500, 35000);

            const rawText = await res.text();
            let json;
            try {
                json = JSON.parse(rawText);
            } catch (parseError) {
                console.warn(`Respuesta no es JSON válido al sincronizar (${op.action}):`, rawText);
                if (rawText.includes("<!DOCTYPE") || rawText.includes("<html") || rawText.includes("Error") || rawText.includes("authorization")) {
                    json = { status: "error", message: "Error interno del script de Google Sheets" };
                } else {
                    throw parseError;
                }
            }

            const msg = (json.message || "").toLowerCase();

            if (json.status === "success" || json.status === "warning" || json.alreadyProcessed) {
                syncedCount++;
                queue = queue.filter(item => item.id !== op.id);
                saveOfflineQueue(queue);
            } else {
                console.warn(`Operación en cola ${op.action} retornó:`, json);
                const isIrrecoverable = msg.includes("ya se encontraba") ||
                                       msg.includes("ya fue") ||
                                       msg.includes("ya figuraba") ||
                                       msg.includes("no se encontraron registros") ||
                                       msg.includes("no se encontró") ||
                                       msg.includes("no existe") ||
                                       msg.includes("no hay stock") ||
                                       msg.includes("duplicad") ||
                                       (op.createdAt && (Date.now() - op.createdAt > 86400000)) ||
                                       op.attempts >= 2;

                if (isIrrecoverable) {
                    console.log(`Depurando operación en cola ${op.action} (${op.id}): ${json.message}`);
                    discardedCount++;
                    queue = queue.filter(item => item.id !== op.id);
                    saveOfflineQueue(queue);
                } else {
                    saveOfflineQueue(queue);
                    break;
                }
            }
        } catch (netErr) {
            console.warn(`Error de red al sincronizar cola (${op.action}):`, netErr);
            if (op.attempts >= 2) {
                console.log(`Depurando operación tras ${op.attempts} intentos fallidos de red: ${op.action}`);
                discardedCount++;
                queue = queue.filter(item => item.id !== op.id);
            }
            saveOfflineQueue(queue);
            break;
        }
    }

    isFlushingQueue = false;
    if (dom.btnSyncNow) {
        dom.btnSyncNow.disabled = false;
        dom.btnSyncNow.innerHTML = '<i data-lucide="refresh-cw"></i> Sincronizar ahora';
    }
    if (dom.btnClearQueue) {
        dom.btnClearQueue.disabled = false;
    }
    if (window.lucide) lucide.createIcons();

    if (syncedCount > 0) {
        showToast(`Se sincronizaron ${syncedCount} cambios con Google Sheets`, "success");
        loadData(false);
    } else if (discardedCount > 0) {
        showToast(`Se depuraron ${discardedCount} cambio(s) pendientes de la cola local`, "info");
        loadData(false);
    } else if (queue.length > 0) {
        showToast("No se pudo conectar con Google Sheets tras reintentar. Revisa la conexión o pulsa 'Descartar' si la acción ya se realizó.", "warning");
    }

    if (queue.length === 0) {
        setConnectionState("connected");
    } else {
        setConnectionState("pending");
    }
    updateOfflineBanner();
}

function updateOfflineBanner() {
    if (!dom.offlineSyncBanner) return;
    const queue = getOfflineQueue();
    const isOffline = !navigator.onLine;

    if (CONFIG.demoMode) {
        dom.offlineSyncBanner.classList.add('hidden');
        return;
    }

    if (queue.length > 0) {
        dom.offlineSyncBanner.classList.remove('hidden');
        if (dom.offlineSyncText) {
            dom.offlineSyncText.textContent = isOffline
                ? `Sin conexión a Internet: ${queue.length} cambio(s) guardados localmente.`
                : `${queue.length} cambio(s) pendientes por sincronizar con Google Sheets.`;
        }
        if (dom.btnSyncNow) {
            dom.btnSyncNow.style.display = isOffline ? 'none' : 'inline-flex';
        }
        if (dom.btnClearQueue) {
            dom.btnClearQueue.style.display = 'inline-flex';
        }
    } else if (isOffline) {
        dom.offlineSyncBanner.classList.remove('hidden');
        if (dom.offlineSyncText) {
            dom.offlineSyncText.textContent = "Trabajando sin conexión a Internet. Los cambios se guardarán localmente.";
        }
        if (dom.btnSyncNow) {
            dom.btnSyncNow.style.display = 'none';
        }
        if (dom.btnClearQueue) {
            dom.btnClearQueue.style.display = 'none';
        }
    } else {
        dom.offlineSyncBanner.classList.add('hidden');
    }
    if (window.lucide) lucide.createIcons();
}

function setConnectionState(state) {
    if (!dom.connectionStatus) return;
    const label = dom.connectionStatus.querySelector('.status-label');

    if (CONFIG.demoMode) {
        dom.connectionStatus.className = "status-indicator demo-active";
        if (label) label.textContent = "Modo Demo Activo";
        return;
    }

    if (state === "firebase" || (CONFIG.backendMode === "firebase" && firestoreDb && navigator.onLine)) {
        dom.connectionStatus.className = "status-indicator firebase-active";
        if (label) label.textContent = "Firebase En Vivo ⚡";
        return;
    }

    const queue = getOfflineQueue();
    if (state === "pending" || (queue.length > 0 && state !== "offline")) {
        dom.connectionStatus.className = "status-indicator pending-active";
        if (label) label.textContent = `Pendiente sincronizar (${queue.length})`;
        return;
    }

    if (state === "offline" || !navigator.onLine) {
        dom.connectionStatus.className = "status-indicator offline-active";
        if (label) label.textContent = "Sin conexión (Local)";
        return;
    }

    if (state === "syncing") {
        dom.connectionStatus.className = "status-indicator";
        if (label) label.textContent = "Sincronizando...";
        return;
    }

    if (state === "connected") {
        dom.connectionStatus.className = "status-indicator live-active";
        if (label) label.textContent = "Conectado a Google Sheets";
        return;
    }
}

function updateConnectionStatus(isDemo) {
    if (isDemo === true) {
        setConnectionState("demo");
    } else if (isDemo === false) {
        const queue = getOfflineQueue();
        if (queue.length > 0) {
            setConnectionState("pending");
        } else {
            setConnectionState("connected");
        }
    } else {
        setConnectionState("syncing");
    }
}

let heartbeatInterval = null;
function startHeartbeat() {
    if (heartbeatInterval) clearInterval(heartbeatInterval);
    heartbeatInterval = setInterval(async () => {
        checkAndTriggerScheduledBackup();
        if (CONFIG.demoMode || !CONFIG.scriptUrl || document.hidden || !navigator.onLine) return;
        try {
            const res = await fetchWithTimeout(`${CONFIG.scriptUrl}?action=ping&_t=${Date.now()}`, { cache: 'no-store' }, 7000);
            if (res.ok) {
                const queue = getOfflineQueue();
                if (queue.length > 0) {
                    flushOfflineQueue();
                } else {
                    setConnectionState("connected");
                }
            } else {
                setConnectionState("offline");
            }
        } catch (e) {
            setConnectionState("offline");
        }
    }, 90000);
}

function setupNetworkListeners() {
    window.addEventListener('online', () => {
        showToast("Conexión a Internet restablecida", "success");
        setConnectionState("syncing");
        flushOfflineQueue();
        loadData(false);
    });

    window.addEventListener('offline', () => {
        showToast("Se perdió la conexión a Internet. Modo local activo.", "warning");
        setConnectionState("offline");
        updateOfflineBanner();
    });

    document.addEventListener('visibilitychange', () => {
        if (!document.hidden && navigator.onLine && !CONFIG.demoMode) {
            const queue = getOfflineQueue();
            if (queue.length > 0) {
                flushOfflineQueue();
            }
        }
    });

    if (dom.btnSyncNow) {
        dom.btnSyncNow.addEventListener('click', () => {
            flushOfflineQueue();
        });
    }

    if (dom.btnClearQueue) {
        dom.btnClearQueue.addEventListener('click', () => {
            const queue = getOfflineQueue();
            if (queue.length === 0) return;
            if (confirm(`¿Deseas descartar los ${queue.length} cambio(s) pendientes de la cola local? Usa esta opción si ya se reflejan en Google Sheets o si están atascados.`)) {
                saveOfflineQueue([]);
                setConnectionState("connected");
                updateOfflineBanner();
                showToast("Cola de cambios locales descartada.", "info");
                loadData(false);
            }
        });
    }
}

function saveCurrentStateToOfflineCache() {
    try {
        // Protección de datos: NUNCA sobreescribir una caché válida con un estado completamente vacío
        if ((!appState.inventory || appState.inventory.length === 0) && (!appState.loans || appState.loans.length === 0)) {
            const existing = localStorage.getItem('audiolend_offline_cache');
            if (existing) {
                try {
                    const parsed = JSON.parse(existing);
                    if (parsed && ((parsed.inventory && parsed.inventory.length > 0) || (parsed.loans && parsed.loans.length > 0))) {
                        console.warn("Protección de datos: Se evitó sobreescribir la memoria local con un estado vacío.");
                        return;
                    }
                } catch (e) {}
            }
        }
        localStorage.setItem('audiolend_offline_cache', JSON.stringify({
            inventory: appState.inventory,
            students: appState.students,
            loans: appState.loans,
            subjects: appState.subjects,
            categories: appState.categories,
            timestamp: Date.now()
        }));
    } catch (storageErr) {
        console.warn("Aviso: No se pudo guardar caché local:", storageErr);
    }
}

function auditAndHealLocalInventory() {
    if (!appState.inventory || !appState.loans) return;
    // En modo Firebase público (estudiante sin sesión admin), appState.loans no se carga por privacidad;
    // evitar restaurar stock disponible basándose en una lista vacía de préstamos.
    if (CONFIG.backendMode === 'firebase' && !CONFIG.demoMode && !isFirebaseAdminAuthenticated() && appState.loans.length === 0) {
        return;
    }
    
    appState.inventory.forEach(inv => {
        if (!inv || !inv.name) return;
        const cleanName = inv.name.trim().toLowerCase();
        const activeOut = appState.loans.filter(l => 
            (l.item || '').trim().toLowerCase() === cleanName && 
            (l.status === 'Retirado' || l.status === 'Solicitado')
        ).length;
        
        const total = parseInt(inv.total) || 0;
        if (total > 0) {
            // Si ningún alumno tiene el equipo solicitado o retirado y disponible quedó en 0 o negativo, restaurar
            if (activeOut === 0 && inv.available <= 0) {
                inv.available = total;
            } else if (inv.available < 0 || inv.available > total) {
                inv.available = Math.max(0, total - activeOut);
            }
        }
    });
}

function applyDeliverOptimisticState(loanId, activeItems, itemsPayload, cancelledItems, globalObsVal) {
    const dateStr = getNowFormatted();
    if (Array.isArray(activeItems)) {
        // Clonar itemsPayload para emparejar y consumir elementos 1 a 1 de forma segura (evita colisiones con múltiples unidades del mismo equipo)
        const unusedPayload = [...(itemsPayload || [])];
        
        activeItems.forEach((tempItem, idx) => {
            const cleanName = (tempItem.item || '').trim().toLowerCase();
            let payloadIdx = unusedPayload.findIndex(p => 
                (p.name || '').trim().toLowerCase() === cleanName && 
                (tempItem.assignedCode ? p.code === tempItem.assignedCode : true)
            );
            if (payloadIdx === -1) {
                payloadIdx = unusedPayload.findIndex(p => (p.name || '').trim().toLowerCase() === cleanName);
            }
            const assigned = payloadIdx !== -1 ? unusedPayload.splice(payloadIdx, 1)[0] : (itemsPayload[idx] || null);
            
            if (tempItem.isNew) {
                const newLoanRecord = {
                    id: loanId,
                    rut: tempItem.rut,
                    name: tempItem.name,
                    email: tempItem.email,
                    item: tempItem.item,
                    code: assigned ? assigned.code : (tempItem.assignedCode || "Pte. Entrega"),
                    status: "Retirado",
                    dateOut: tempItem.dateOut,
                    dateDeliver: dateStr,
                    dateIn: "",
                    progRetiro: tempItem.progRetiro,
                    progDevolucion: tempItem.progDevolucion,
                    subject: tempItem.subject,
                    obs: globalObsVal,
                    obsReturn: "",
                    daysOverdue: 0
                };
                appState.loans.push(newLoanRecord);
                const invItem = appState.inventory.find(i => (i.name || '').trim().toLowerCase() === cleanName);
                if (invItem) {
                    invItem.available = Math.max(0, (parseInt(invItem.available) || 0) - 1);
                }
            } else {
                const loanItem = appState.loans.find(l => l.id === loanId && (l.item || '').trim().toLowerCase() === cleanName && l.status === "Solicitado");
                if (loanItem) {
                    loanItem.status = "Retirado";
                    loanItem.code = assigned ? assigned.code : (tempItem.assignedCode || loanItem.code);
                    loanItem.obs = globalObsVal;
                    loanItem.dateDeliver = dateStr;
                }
            }
        });
    }

    if (Array.isArray(cancelledItems)) {
        cancelledItems.forEach(tempItem => {
            const cleanName = (tempItem.item || '').trim().toLowerCase();
            if (!tempItem.isNew) {
                const loanItem = appState.loans.find(l => l.id === loanId && (l.item || '').trim().toLowerCase() === cleanName && l.status === "Solicitado");
                if (loanItem) {
                    loanItem.status = "Anulado";
                    loanItem.code = "Anulado";
                    const invItem = appState.inventory.find(i => (i.name || '').trim().toLowerCase() === cleanName);
                    if (invItem) {
                        const maxTotal = parseInt(invItem.total) || 0;
                        invItem.available = maxTotal > 0 ? Math.min(maxTotal, (parseInt(invItem.available) || 0) + 1) : ((parseInt(invItem.available) || 0) + 1);
                    }
                }
            }
        });
    }
}

function applyReturnOptimisticState(loanId, obsReturnVal) {
    const dateStr = getNowFormatted();
    const loanItems = appState.loans.filter(l => l.id === loanId && l.status === "Retirado");
    if (loanItems.length === 0) return;

    loanItems.forEach(loan => {
        const days = getDaysOverdue(loan);
        loan.status = "Devuelto";
        loan.dateIn = dateStr;
        loan.daysOverdue = days;
        loan.obsReturn = obsReturnVal || '';

        const cleanItemName = (loan.item || '').trim().toLowerCase();
        const invItem = appState.inventory.find(i => (i.name || '').trim().toLowerCase() === cleanItemName);
        if (invItem) {
            const maxTotal = parseInt(invItem.total) || 0;
            invItem.available = maxTotal > 0 ? Math.min(maxTotal, (parseInt(invItem.available) || 0) + 1) : ((parseInt(invItem.available) || 0) + 1);
        }
    });
}

function applyCancelOptimisticState(loanId) {
    const loanItems = appState.loans.filter(l => l.id === loanId);
    const activeItems = loanItems.filter(l => l.status === "Solicitado" || l.status === "Retirado");
    if (activeItems.length === 0) return false;

    activeItems.forEach(loan => {
        loan.status = "Anulado";
        if (loan.code === "Pte. Entrega" || !loan.code) {
            loan.code = "Anulado";
        }
        const cleanItemName = (loan.item || '').trim().toLowerCase();
        const invItem = appState.inventory.find(i => (i.name || '').trim().toLowerCase() === cleanItemName);
        if (invItem) {
            const maxTotal = parseInt(invItem.total) || 0;
            invItem.available = maxTotal > 0 ? Math.min(maxTotal, (parseInt(invItem.available) || 0) + 1) : ((parseInt(invItem.available) || 0) + 1);
        }
    });
    return true;
}

let isFetchingSheetsData = false;
async function loadData(forceRefresh = false, isUserInitiated = false, forceSheetsImport = false) {
    if (CONFIG.demoMode) {
        if (appState.inventory.length === 0) {
            let rawInv = JSON.parse(localStorage.getItem('audiolend_demo_inventory'));
            if (rawInv && Array.isArray(rawInv) && rawInv.length > 0 && !rawInv.some(i => i.description || i.image)) {
                localStorage.removeItem('audiolend_demo_inventory');
                rawInv = null;
            }
            if (!rawInv) {
                rawInv = JSON.parse(JSON.stringify(DEMO_DATABASE.inventory));
            }
            appState.inventory = groupInventoryItems(rawInv);
            appState.students = JSON.parse(localStorage.getItem('audiolend_demo_students')) || JSON.parse(JSON.stringify(DEMO_DATABASE.students));
            appState.loans = JSON.parse(localStorage.getItem('audiolend_demo_loans')) || JSON.parse(JSON.stringify(DEMO_DATABASE.loans));
        }
        appState.subjects = ["Periodismo Escrito", "Periodismo Radial", "Periodismo Televisivo", "Fotoperiodismo", "Comunicación Digital", "Cine y Documental", "Proyecto de Título", "Ninguna (Proyecto Personal)"];
        appState.categories = [...new Set(appState.inventory.map(i => i.category))];
        
        recalculateDemoStock();
        setConnectionState("demo");
        renderLoansModule();
        renderSubjectsDropdown();
        renderCategoryDropdown();
        
        if (appState.isAdminLoggedIn) {
            updateAdminDashboard();
            renderAdminLoanEquipmentFilters();
            renderAdminLoans(appState.activeAdminLoanFilter);
        }
        showToast("Datos demo activos (AVP UFRO)", "info");
    } else {
        // --- 1. SWR (Stale-While-Revalidate): Carga instantánea desde caché local segura ---
        let hasRenderedFromCache = false;
        const cachedStr = localStorage.getItem('audiolend_offline_cache');
        if (cachedStr) {
            try {
                const cachedData = JSON.parse(cachedStr);
                if (cachedData && cachedData.inventory && cachedData.inventory.length > 0) {
                    appState.inventory = groupInventoryItems(cachedData.inventory);
                    appState.students = cachedData.students || [];
                    appState.loans = cachedData.loans || [];
                    auditAndHealLocalInventory();
                    appState.subjects = cachedData.subjects || [];
                    appState.categories = (cachedData.categories && Array.isArray(cachedData.categories))
                        ? cachedData.categories.map(cleanCategoryName)
                        : [...new Set(appState.inventory.map(i => i.category))];
                    
                    renderLoansModule();
                    renderSubjectsDropdown();
                    renderCategoryDropdown();
                    
                    if (appState.isAdminLoggedIn) {
                        updateAdminDashboard();
                        renderAdminLoanEquipmentFilters();
                        renderAdminLoans(appState.activeAdminLoanFilter);
                        if (typeof renderAdminEquipmentStockModule === 'function') {
                            renderAdminEquipmentStockModule();
                        }
                        if (typeof renderAdminStudentsList === 'function') {
                            renderAdminStudentsList();
                        }
                    }
                    hasRenderedFromCache = true;
                }
            } catch (cacheErr) {
                console.warn("Aviso: No se pudo leer caché offline:", cacheErr);
            }
        }

        // --- 2. Servicio Firebase Firestore (si está configurado y activo) ---
        let isFirebaseActive = false;
        if (CONFIG.backendMode === 'firebase' && CONFIG.firebaseConfig && CONFIG.firebaseConfig.projectId) {
            isFirebaseActive = initFirebaseService();
        }

        // --- 3. Sincronización Backend ---
        // Si Firebase Firestore está activo y conectado, NO consultar Google Sheets ni al cargar ni al pulsar Refrescar
        // (solo se consulta Sheets si el administrador pulsa explícitamente "Sincronizar Bóveda Sheets hacia Firebase").
        const shouldFetchSheets = forceSheetsImport || !isFirebaseActive;

        if (isFirebaseActive && forceRefresh && isUserInitiated && !forceSheetsImport) {
            await refreshFirestoreFromServer(false);
            return;
        }

        if (shouldFetchSheets) {
            if (isFetchingSheetsData) {
                console.log("[AVP] Sincronización con Google Sheets ya en curso; evitando petición duplicada.");
                return;
            }
            if (!CONFIG.scriptUrl) {
                if (appState.inventory.length === 0) {
                    showToast("Especifica la URL del Apps Script en el Panel Admin.", "warning");
                    setDemoMode(true);
                }
                return;
            }
            
            isFetchingSheetsData = true;
            const queue = getOfflineQueue();
            if (queue.length > 0) {
                setConnectionState("pending");
            } else if (hasRenderedFromCache) {
                setConnectionState(isFirebaseActive ? "firebase" : "connected");
            } else {
                setConnectionState("syncing");
            }
            updateOfflineBanner();
            
            if (forceRefresh && isUserInitiated) {
                showToast("Actualizando datos desde Google Sheets...", "info");
            }
            
            try {
                setConnectionState("syncing");
                const fetchUrl = `${CONFIG.scriptUrl}?action=getInitData&_t=${Date.now()}&fresh=${forceRefresh ? '1' : '0'}`;
                const response = await fetchWithRetry(fetchUrl, { cache: 'no-store' }, 2, 1200, 24000);
                
                const data = await response.json();
                if (data.status === "error") throw new Error(data.message);
                
                const rawInv = data.inventory || [];
                if (rawInv.length > 0 || appState.inventory.length === 0) {
                    appState.inventory = groupInventoryItems(rawInv);
                    appState.categories = (data.categories && Array.isArray(data.categories))
                        ? data.categories.map(cleanCategoryName)
                        : [...new Set(appState.inventory.map(i => i.category))];
                }
                if (data.students && (data.students.length > 0 || appState.students.length === 0)) {
                    appState.students = data.students;
                }
                if (data.loans && (data.loans.length > 0 || appState.loans.length === 0)) {
                    appState.loans = data.loans;
                }
                auditAndHealLocalInventory();
                if (data.subjects && data.subjects.length > 0) {
                    appState.subjects = data.subjects;
                }
                
                saveCurrentStateToOfflineCache();
                
                if (data.sheetUrl) {
                    CONFIG.sheetUrl = data.sheetUrl;
                    localStorage.setItem('audiolend_sheet_url', data.sheetUrl);
                    if (dom.sheetUrlInput) {
                        dom.sheetUrlInput.value = data.sheetUrl;
                    }
                }
                
                renderLoansModule();
                renderSubjectsDropdown();
                renderCategoryDropdown();
                
                if (appState.isAdminLoggedIn) {
                    updateAdminDashboard();
                    renderAdminLoanEquipmentFilters();
                    renderAdminLoans(appState.activeAdminLoanFilter);
                    if (typeof renderAdminEquipmentStockModule === 'function') {
                        renderAdminEquipmentStockModule();
                    }
                    if (typeof renderAdminStudentsList === 'function') {
                        renderAdminStudentsList();
                    }
                }
                
                if (queue.length > 0) {
                    setConnectionState("pending");
                    flushOfflineQueue();
                } else {
                    setConnectionState(isFirebaseActive ? "firebase" : "connected");
                }
                updateOfflineBanner();
                
                if (forceRefresh && isUserInitiated) {
                    showToast("Datos actualizados desde Google Sheets", "success");
                }
            } catch (error) {
                console.error("Error al cargar datos desde Google Sheets:", error);
                setConnectionState(hasRenderedFromCache ? (isFirebaseActive ? "firebase" : "connected") : "offline");
                updateOfflineBanner();
                if (hasRenderedFromCache || appState.inventory.length > 0) {
                    if (forceRefresh && isUserInitiated) {
                        showToast("Sin conexión directa con Google Sheets. Mostrando datos locales seguros.", "warning");
                    }
                } else {
                    showToast(`Error de conexión con Google Sheets: ${error.message || "Red no disponible"}.`, "danger");
                }
            } finally {
                isFetchingSheetsData = false;
            }
        }
    }
}

function saveDemoState() {
    if (CONFIG.demoMode) {
        localStorage.setItem('audiolend_demo_inventory', JSON.stringify(appState.inventory));
        localStorage.setItem('audiolend_demo_students', JSON.stringify(appState.students));
        localStorage.setItem('audiolend_demo_loans', JSON.stringify(appState.loans));
    }
}

function recalculateDemoStock() {
    appState.inventory.forEach(item => {
        item.available = item.total;
    });
    appState.loans.forEach(loan => {
        if (loan.status === "Solicitado" || loan.status === "Retirado") {
            const item = appState.inventory.find(i => i.name === loan.item);
            if (item && item.available > 0) {
                item.available--;
            }
        }
    });
}

async function recalculateAndSyncStock() {
    if (CONFIG.demoMode) {
        recalculateDemoStock();
        saveDemoState();
        renderLoansModule();
        if (appState.isAdminLoggedIn) {
            updateAdminDashboard();
            renderAdminLoans(appState.activeAdminLoanFilter);
        }
        showToast("Stock de inventario auditado y sincronizado (Modo Demo).", "success");
        return;
    }
    
    showToast("Auditando préstamos activos y sincronizando stock con Google Sheets...", "info");
    try {
        const response = await fetchWithRetry(`${CONFIG.scriptUrl}?action=recalculateStock`, {
            method: 'POST',
            mode: 'cors',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({ timestamp: getNowFormatted() })
        }, 1, 1500, 30000);
        
        const data = await response.json();
        if (data.status === "success") {
            showToast(data.message || "Stock auditado y corregido con éxito en la planilla.", "success");
            await loadData(true);
        } else {
            showToast(data.message || "Aviso al sincronizar stock.", "warning");
            auditAndHealLocalInventory();
            renderLoansModule();
            if (appState.isAdminLoggedIn) {
                updateAdminDashboard();
                renderAdminLoans(appState.activeAdminLoanFilter);
            }
        }
    } catch (err) {
        console.error("Error sincronizando stock:", err);
        auditAndHealLocalInventory();
        renderLoansModule();
        if (appState.isAdminLoggedIn) {
            updateAdminDashboard();
            renderAdminLoans(appState.activeAdminLoanFilter);
        }
        showToast("Stock ajustado localmente según préstamos activos.", "info");
    }
}

function setDemoMode(active) {
    CONFIG.demoMode = active;
    dom.modeToggle.checked = active;
    updateConnectionStatus(active);
    loadData();
}

// ==========================================
// SERVICIO FIREBASE FIRESTORE (TIEMPO REAL)
// ==========================================

function updateFirebaseBadge(status, text) {
    if (!dom.firebaseStatusBadge) return;
    if (!status || !text) {
        if (CONFIG.backendMode !== 'firebase') {
            status = 'pending';
            text = 'Inactivo (Modo Sheets)';
        } else if (!CONFIG.firebaseConfig || !CONFIG.firebaseConfig.projectId) {
            status = 'offline';
            text = 'No configurado';
        } else if (firestoreDb && isFirebaseAdminAuthenticated()) {
            status = 'online';
            text = 'En línea (Tiempo Real · v61)';
        } else if (firestoreDb) {
            status = 'online';
            text = 'En línea (Lectura Pública · v61)';
        } else {
            status = 'pending';
            text = 'Conectando...';
        }
    }
    dom.firebaseStatusBadge.className = `firebase-config-badge ${status}`;
    let iconName = 'alert-circle';
    if (status === 'online') iconName = 'check-circle';
    else if (status === 'pending') iconName = 'loader';
    dom.firebaseStatusBadge.innerHTML = `<i data-lucide="${iconName}" style="width:13px; height:13px;"></i> ${text}`;
    if (window.lucide) lucide.createIcons();
}

function updateLastBackupDisplay(timestamp) {
    if (dom.displayLastBackupTime) {
        dom.displayLastBackupTime.textContent = timestamp ? formatDisplayDate(timestamp) : "Sin registros recientes";
    }
}

function parseFirebaseConfigInput(rawText) {
    if (!rawText || !rawText.trim()) throw new Error("El campo de configuración está vacío.");
    let text = rawText.trim();
    
    // Si viene en formato JS "const firebaseConfig = { ... };"
    if (text.includes('{') && text.includes('}')) {
        const start = text.indexOf('{');
        const end = text.lastIndexOf('}');
        text = text.substring(start, end + 1);
    }
    
    // Intentar JSON directo
    try {
        return JSON.parse(text);
    } catch (e) {
        // Normalizar claves JS no entrecomilladas (ej: apiKey: "..." -> "apiKey": "...")
        try {
            const normalized = text
                .replace(/([{,]\s*)([a-zA-Z0-9_]+)\s*:/g, '$1"$2":')
                .replace(/'/g, '"')
                .replace(/,\s*}/g, '}');
            return JSON.parse(normalized);
        } catch (e2) {
            throw new Error("No se pudo interpretar el formato de configuración. Asegúrate de copiar el objeto completo { apiKey: ..., projectId: ... }");
        }
    }
}

function isFirebaseAdminAuthenticated() {
    return !!(firebaseAuth && firebaseAuth.currentUser);
}

function formatFirebaseAuthError(err) {
    const code = err && err.code ? err.code : '';
    switch (code) {
        case 'auth/invalid-email':
            return 'El formato del correo electrónico no es válido.';
        case 'auth/user-disabled':
            return 'Esta cuenta de administrador ha sido deshabilitada.';
        case 'auth/user-not-found':
        case 'auth/wrong-password':
        case 'auth/invalid-credential':
        case 'auth/invalid-login-credentials':
            return 'Correo o contraseña incorrectos en Firebase Auth.';
        case 'auth/too-many-requests':
            return 'Demasiados intentos fallidos. Espera unos minutos e intenta nuevamente.';
        case 'auth/network-request-failed':
            return 'Error de conexión con Firebase Auth. Revisa tu internet.';
        case 'auth/operation-not-allowed':
            return 'El acceso con Correo/Contraseña no está activado en tu consola de Firebase (Authentication → Sign-in method).';
        default:
            return (err && err.message) ? err.message : 'Error al iniciar sesión en Firebase.';
    }
}

function updateFirebaseAuthUI(user) {
    if (dom.firebaseAuthStatusText) {
        if (user) {
            dom.firebaseAuthStatusText.innerHTML = `Sesión activa como <strong style="color:#059669;">${user.email || 'Administrador'}</strong>. Permisos completos de lectura y escritura habilitados.`;
        } else if (CONFIG.firebaseConfig && CONFIG.firebaseConfig.projectId) {
            dom.firebaseAuthStatusText.textContent = 'Sin sesión iniciada en Firebase Auth. Inicia sesión abajo para habilitar lectura y escritura con reglas permanentes.';
        } else {
            dom.firebaseAuthStatusText.textContent = 'Configura tu objeto firebaseConfig primero para activar Firebase Auth.';
        }
    }
    if (dom.firebaseInlineSignin) {
        dom.firebaseInlineSignin.classList.toggle('hidden', !!user);
    }
    if (dom.btnFirebaseSignout) {
        dom.btnFirebaseSignout.classList.toggle('hidden', !user);
    }
    const savedEmail = localStorage.getItem('audiolend_admin_email') || '';
    if (dom.adminEmail && !dom.adminEmail.value && savedEmail) {
        dom.adminEmail.value = savedEmail;
    }
    if (dom.firebaseSettingsEmail && !dom.firebaseSettingsEmail.value && savedEmail) {
        dom.firebaseSettingsEmail.value = savedEmail;
    }
}

function detachAdminFirestoreListeners() {
    firestoreAdminUnsubscribers.forEach(fn => { try { fn(); } catch(e){} });
    firestoreAdminUnsubscribers = [];
}

async function refreshFirestoreFromServer(silent = true) {
    if (!firestoreDb || CONFIG.backendMode !== 'firebase' || isSeedingInProgress) return;
    try {
        const invSnap = await firestoreDb.collection('inventory').get();
        if (!invSnap.empty) {
            const items = [];
            invSnap.forEach(doc => items.push({ id: doc.id, ...doc.data() }));
            appState.inventory = groupInventoryItems(items);
            appState.categories = [...new Set(appState.inventory.map(i => i.category))];
        }

        if (isFirebaseAdminAuthenticated()) {
            const [loansSnap, studentsSnap] = await Promise.all([
                firestoreDb.collection('loans').get(),
                firestoreDb.collection('students').get()
            ]);

            const loans = [];
            loansSnap.forEach(doc => loans.push({ docId: doc.id, ...doc.data() }));
            appState.loans = loans;

            const students = [];
            studentsSnap.forEach(doc => students.push({ ...doc.data() }));
            if (students.length > 0 || !studentsSnap.metadata.fromCache) {
                appState.students = students;
            }
        }

        auditAndHealLocalInventory();
        saveCurrentStateToOfflineCache();
        renderLoansModule();
        renderCategoryDropdown();
        if (appState.isAdminLoggedIn) {
            updateAdminDashboard();
            renderAdminLoanEquipmentFilters();
            renderAdminLoans(appState.activeAdminLoanFilter);
            renderAdminStudentsList();
            if (typeof renderAdminEquipmentStockModule === 'function') {
                renderAdminEquipmentStockModule();
            }
        }
        updateFirebaseBadge();
        if (!silent) {
            showToast(`Datos actualizados desde Firebase (${appState.loans.length} registros).`, "success");
        }
    } catch (err) {
        console.error("Error refrescando desde servidor Firestore:", err);
        if (!silent) {
            showToast(`Error al leer Firebase: ${err.message}`, "danger");
        }
    }
}

function attachAdminFirestoreListeners() {
    if (!firestoreDb || CONFIG.backendMode !== 'firebase' || !isFirebaseAdminAuthenticated()) {
        return;
    }
    detachAdminFirestoreListeners();

    // Lectura directa inicial desde el servidor (evita bloqueos de caché vacía en Safari y Chrome)
    refreshFirestoreFromServer(true);

    // Escuchador Admin 1: Préstamos en Tiempo Real (Firestore es la fuente de verdad en modo Firebase)
    const unsubLoans = firestoreDb.collection('loans').onSnapshot(snap => {
        if (CONFIG.backendMode !== 'firebase' || isSeedingInProgress) return;
        if (snap.empty && snap.metadata.fromCache) return;
        const loans = [];
        snap.forEach(doc => {
            loans.push({ docId: doc.id, ...doc.data() });
        });

        appState.loans = loans;
        auditAndHealLocalInventory();
        saveCurrentStateToOfflineCache();
        renderLoansModule();
        if (appState.isAdminLoggedIn) {
            updateAdminDashboard();
            renderAdminLoans(appState.activeAdminLoanFilter);
        }
    }, err => {
        console.error("Error escuchador préstamos Firestore:", err);
        showToast(`Error leyendo préstamos de Firebase: ${err.message}`, "danger");
    });
    firestoreAdminUnsubscribers.push(unsubLoans);

    // Escuchador Admin 2: Alumnos en Tiempo Real
    const unsubStudents = firestoreDb.collection('students').onSnapshot(snap => {
        if (CONFIG.backendMode !== 'firebase' || isSeedingInProgress) return;
        if (snap.empty && snap.metadata.fromCache) return;
        const students = [];
        snap.forEach(doc => {
            students.push({ ...doc.data() });
        });
        if (students.length > 0 || !snap.metadata.fromCache) {
            appState.students = students;
            saveCurrentStateToOfflineCache();
            if (appState.isAdminLoggedIn) {
                renderAdminStudentsList();
            }
        }
    }, err => {
        console.error("Error escuchador alumnos Firestore:", err);
    });
    firestoreAdminUnsubscribers.push(unsubStudents);
}

async function signInFirebaseAdmin(email, password) {
    if (typeof firebase === 'undefined' || !firebase.auth) {
        throw new Error('SDK de Firebase Auth no está disponible.');
    }
    if (!CONFIG.firebaseConfig || !CONFIG.firebaseConfig.projectId) {
        throw new Error('Primero configura tu objeto firebaseConfig en Ajustes.');
    }
    if (!firebase.apps.length) {
        firebase.initializeApp(CONFIG.firebaseConfig);
    }
    firebaseAuth = firebase.auth();
    const credential = await firebaseAuth.signInWithEmailAndPassword(email.trim(), password);
    localStorage.setItem('audiolend_admin_email', email.trim());
    updateFirebaseAuthUI(credential.user);
    if (CONFIG.backendMode === 'firebase') {
        if (!firestoreDb) initFirebaseService();
        attachAdminFirestoreListeners();
    }
    return credential.user;
}

function initFirebaseService() {
    if (typeof firebase === 'undefined') {
        console.warn("SDK de Firebase no cargado aún en el navegador.");
        updateFirebaseBadge('offline', 'SDK no disponible');
        return false;
    }

    if (!CONFIG.firebaseConfig || !CONFIG.firebaseConfig.projectId) {
        updateFirebaseBadge('offline', 'No configurado');
        updateFirebaseAuthUI(null);
        return false;
    }

    if (CONFIG.backendMode !== 'firebase') {
        updateFirebaseBadge('pending', 'Inactivo (Modo Sheets)');
        return false;
    }

    try {
        updateFirebaseBadge('pending', 'Conectando...');
        
        // Inicializar app si no existe
        if (!firebase.apps.length) {
            firebase.initializeApp(CONFIG.firebaseConfig);
        }
        
        firestoreDb = firebase.firestore();
        if (!firestoreConfigured) {
            firestoreConfigured = true;
            try {
                // Evita bloqueos de WebChannel en Safari y redes universitarias (UFRO Wi-Fi / proxies)
                firestoreDb.settings({ experimentalAutoDetectLongPolling: true });
            } catch (settingsErr) {
                console.warn("Aviso settings Firestore:", settingsErr);
            }
        }

        if (typeof firebase.auth === 'function') {
            firebaseAuth = firebase.auth();
            if (!firebaseAuthListenerRegistered) {
                firebaseAuthListenerRegistered = true;
                firebaseAuth.onAuthStateChanged(user => {
                    updateFirebaseAuthUI(user);
                    updateFirebaseBadge();
                    if (user) {
                        if (CONFIG.backendMode === 'firebase') {
                            attachAdminFirestoreListeners();
                        }
                        if (!appState.isAdminLoggedIn && typeof window.enterAdminDashboard === 'function') {
                            window.enterAdminDashboard(true);
                        }
                    } else {
                        detachAdminFirestoreListeners();
                    }
                });
            }
            updateFirebaseAuthUI(firebaseAuth.currentUser);
        }

        // Limpiar escuchadores previos
        firestoreUnsubscribers.forEach(fn => { try { fn(); } catch(e){} });
        firestoreUnsubscribers = [];
        detachAdminFirestoreListeners();

        // 1. Escuchar Inventario en Tiempo Real (Público: visible para catálogo de alumnos y admin)
        const unsubInv = firestoreDb.collection('inventory').onSnapshot(snap => {
            if (CONFIG.backendMode !== 'firebase' || isSeedingInProgress) return;
            if (snap.empty && snap.metadata.fromCache) return;
            const items = [];
            snap.forEach(doc => {
                const data = doc.data();
                items.push({ id: doc.id, ...data });
            });
            if (items.length > 0 || !snap.metadata.fromCache) {
                appState.inventory = groupInventoryItems(items);
                appState.categories = [...new Set(appState.inventory.map(i => i.category))];
                auditAndHealLocalInventory();
                saveCurrentStateToOfflineCache();
                renderLoansModule();
                renderCategoryDropdown();
                if (appState.isAdminLoggedIn) {
                    updateAdminDashboard();
                    renderAdminLoanEquipmentFilters();
                    renderAdminEquipmentList();
                    if (typeof renderAdminEquipmentStockModule === 'function') {
                        renderAdminEquipmentStockModule();
                    }
                }
            }
        }, err => {
            console.error("Error escuchador inventario Firestore:", err);
            updateFirebaseBadge('offline', 'Permiso denegado');
        });
        firestoreUnsubscribers.push(unsubInv);

        // 2. Escuchar Metadatos (Asignaturas, Último respaldo) - Lectura pública
        const unsubMeta = firestoreDb.collection('settings').doc('metadata').onSnapshot(doc => {
            if (doc.exists) {
                const meta = doc.data();
                if (meta.subjects && Array.isArray(meta.subjects)) {
                    appState.subjects = meta.subjects;
                    renderSubjectsDropdown();
                }
                if (meta.lastBackupToSheets) {
                    updateLastBackupDisplay(meta.lastBackupToSheets);
                }
            }
        }, err => {
            console.warn("Aviso escuchador metadata Firestore:", err);
        });
        firestoreUnsubscribers.push(unsubMeta);

        // 3. Escuchadores privados (Préstamos y Alumnos): solo si el Administrador está autenticado en Firebase Auth
        if (isFirebaseAdminAuthenticated()) {
            attachAdminFirestoreListeners();
        }

        updateFirebaseBadge();
        setConnectionState('firebase');
        return true;
    } catch (e) {
        console.error("Error al inicializar Firebase Firestore:", e);
        updateFirebaseBadge('offline', 'Error de conexión');
        return false;
    }
}

async function testFirebaseConnection() {
    if (!CONFIG.firebaseConfig) {
        showToast("Primero ingresa y guarda la configuración de Firebase.", "warning");
        return;
    }
    
    updateFirebaseBadge('pending', 'Probando...');
    showToast("Probando conexión con Firestore...", "info");
    
    try {
        if (!firebase.apps.length) {
            firebase.initializeApp(CONFIG.firebaseConfig);
        }
        const db = firebase.firestore();
        if (typeof firebase.auth === 'function') {
            firebaseAuth = firebase.auth();
        }
        if (isFirebaseAdminAuthenticated()) {
            // Prueba de lectura y escritura autenticada (Admin)
            const testRef = db.collection('settings').doc('ping');
            await testRef.set({ timestamp: getNowFormatted(), agent: 'AVP UFRO PWA', admin: firebaseAuth.currentUser.email || '' }, { merge: true });
            updateFirebaseBadge('online', 'En línea (Tiempo Real)');
            setConnectionState('firebase');
            showToast("¡Conexión con Firebase Firestore y Auth verificada con éxito!", "success");
        } else {
            // Prueba de lectura pública cuando aún no ha iniciado sesión en Firebase Auth
            await db.collection('inventory').limit(1).get();
            updateFirebaseBadge('online', 'Lectura pública OK');
            showToast("Lectura pública OK. Inicia sesión abajo en 'Autenticación Segura (Firebase Auth)' para habilitar permisos de administrador.", "info");
        }
    } catch (err) {
        console.error("Error probando Firebase:", err);
        updateFirebaseBadge('offline', 'Fallo conexión');
        showToast(`Fallo en Firebase: ${err.message}. Revisa tus reglas de seguridad e inicio de sesión.`, "danger");
    }
}

let isAutoSeedingActive = false;
async function autoSeedCurrentDataToFirebase() {
    if (isAutoSeedingActive || !firestoreDb || !isFirebaseAdminAuthenticated()) return;
    if (!appState.inventory || appState.inventory.length === 0) return;
    isAutoSeedingActive = true;
    try {
        console.log("Auto-sembrando catálogo en Firestore en segundo plano...");
        await seedCurrentDataToFirebase(true);
    } catch (e) {
        console.warn("Aviso auto-sembrando:", e);
    } finally {
        isAutoSeedingActive = false;
    }
}

let isSeedingInProgress = false;
async function seedCurrentDataToFirebase(isSilent = false, skipConfirm = false) {
    if (isSeedingInProgress) {
        if (!isSilent) showToast("Ya hay una sincronización hacia Firebase en curso.", "info");
        return;
    }
    if (!firestoreDb) {
        const ok = initFirebaseService();
        if (!ok || !firestoreDb) {
            if (!isSilent) showToast("Debes conectar Firebase antes de sembrar los datos.", "warning");
            return;
        }
    }

    if (!isFirebaseAdminAuthenticated()) {
        if (!isSilent) {
            showToast("Inicia sesión con tu cuenta de Administrador en Firebase Auth (en esta misma sección) para sincronizar la nube.", "warning");
        }
        return;
    }

    // Congelar copias locales ANTES de tocar Firestore para que ningún onSnapshot intermedio borre la memoria
    const snapshotInventory = [...(appState.inventory || [])];
    const snapshotStudents = [...(appState.students || [])];
    const snapshotLoans = [...(appState.loans || [])];
    const snapshotSubjects = [...(appState.subjects || [])];
    const snapshotCategories = [...(appState.categories || [])];

    if (snapshotInventory.length === 0 && snapshotLoans.length === 0 && snapshotStudents.length === 0) {
        if (!isSilent) showToast("No hay datos cargados para subir a Firebase. Verifica la conexión con Google Sheets primero.", "warning");
        return;
    }

    if (!isSilent && !skipConfirm) {
        if (!confirm(`¿Deseas migrar todo el catálogo actual (${snapshotInventory.length} equipos, ${snapshotStudents.length} alumnos y ${snapshotLoans.length} préstamos) a Firebase Firestore? Esta acción pondrá la nube al día.`)) {
            return;
        }
    }
    if (!isSilent) {
        showToast(`Subiendo ${snapshotInventory.length} equipos, ${snapshotStudents.length} alumnos y ${snapshotLoans.length} préstamos a Firebase...`, "info");
    }

    isSeedingInProgress = true;
    try {
        let totalBatches = 0;

        // 0. FUSIÓN NO DESTRUCTIVA: leer los préstamos que ya existen en Firestore para JAMÁS borrarlos
        const existingFirestoreLoans = [];
        const existingLoanIds = new Set();
        let maxLoanNum = 1000;
        try {
            const existingLoansSnap = await firestoreDb.collection('loans').get();
            existingLoansSnap.forEach(d => {
                const data = d.data();
                existingFirestoreLoans.push({ docId: d.id, ...data });
                if (data.id) {
                    const normId = String(data.id).trim().toUpperCase();
                    existingLoanIds.add(normId);
                    const num = extractLoanIdNumber(normId);
                    if (num > maxLoanNum) maxLoanNum = num;
                }
            });
        } catch (readErr) {
            console.warn("Aviso al leer préstamos existentes en Firestore:", readErr);
        }

        // 1. Subir Inventario (merge)
        const invChunks = chunkArray(snapshotInventory, 300);
        for (const chunk of invChunks) {
            const batch = firestoreDb.batch();
            chunk.forEach(item => {
                const docId = (item.id || item.name).toString().replace(/[\/\s]/g, '_');
                const docRef = firestoreDb.collection('inventory').doc(docId);
                batch.set(docRef, {
                    category: item.category || "Otros",
                    name: item.name || "",
                    total: parseInt(item.total) || 0,
                    available: parseInt(item.available) || 0,
                    maintenance: parseInt(item.maintenance) || 0,
                    decommissioned: parseInt(item.decommissioned) || 0,
                    maintenanceNotes: Array.isArray(item.maintenanceNotes) ? item.maintenanceNotes : [],
                    decommissionedNotes: Array.isArray(item.decommissionedNotes) ? item.decommissionedNotes : [],
                    codes: Array.isArray(item.codes) ? item.codes : [],
                    image: item.image || "",
                    description: item.description || ""
                }, { merge: true });
            });
            await batch.commit();
            totalBatches++;
        }

        // 2. Subir Alumnos (merge con RUT en minúsculas)
        const studentChunks = chunkArray(snapshotStudents, 300);
        for (const chunk of studentChunks) {
            const batch = firestoreDb.batch();
            chunk.forEach(st => {
                const cleanRutKey = (st.rut || '').replace(/[^0-9kK]/g, '').toLowerCase() || 'st_' + Math.random().toString(36).substr(2, 6);
                const docRef = firestoreDb.collection('students').doc(cleanRutKey);
                batch.set(docRef, {
                    rut: st.rut || "",
                    name: st.name || "",
                    lastname: st.lastname || "",
                    email: st.email || "",
                    fono: st.fono || "",
                    status: st.status || "Activo",
                    debt: st.debt || "",
                    blockDate: st.blockDate || ""
                }, { merge: true });
            });
            await batch.commit();
            totalBatches++;
        }

        // 3. Subir SOLO los préstamos de Sheets cuyo ID todavía no existe en Firestore (sin borrar ni duplicar)
        const missingLoansToUpload = snapshotLoans.filter(l => {
            const normId = String(l.id || '').trim().toUpperCase();
            if (!normId) return false;
            const num = extractLoanIdNumber(normId);
            if (num > maxLoanNum) maxLoanNum = num;
            return !existingLoanIds.has(normId);
        });

        const loanChunks = chunkArray(missingLoansToUpload, 300);
        let globalLoanIdx = 0;
        for (const chunk of loanChunks) {
            const batch = firestoreDb.batch();
            chunk.forEach((l) => {
                const idx = globalLoanIdx++;
                const cleanId = (l.id || '').toString().trim().replace(/[\/\s]/g, '_');
                const cleanItem = (l.item || '').toString().trim().replace(/[\/\s]/g, '_');
                const cleanCode = (l.code || '').toString().trim().replace(/[\/\s]/g, '_');
                const docKey = `${cleanId}_${idx}_${cleanItem}_${cleanCode}`.slice(0, 120) || (`loan_${idx}_` + Math.random().toString(36).substr(2, 6));
                const docRef = firestoreDb.collection('loans').doc(docKey);
                batch.set(docRef, {
                    id: String(l.id || ""),
                    rut: String(l.rut || ""),
                    name: String(l.name || ""),
                    email: String(l.email || ""),
                    item: String(l.item || ""),
                    code: String(l.code || "Pte. Entrega"),
                    status: String(l.status || "Solicitado"),
                    dateOut: String(l.dateOut || ""),
                    dateDeliver: String(l.dateDeliver || ""),
                    dateIn: String(l.dateIn || ""),
                    progRetiro: String(l.progRetiro || ""),
                    progDevolucion: String(l.progDevolucion || ""),
                    subject: String(l.subject || ""),
                    obs: String(l.obs || ""),
                    obsReturn: String(l.obsReturn || ""),
                    daysOverdue: Number(l.daysOverdue) || 0
                });
            });
            await batch.commit();
            totalBatches++;
        }

        // 4. Subir Metadatos y Contador Atómico de Préstamos (nunca retrocede el contador)
        let currentCounterNum = 0;
        try {
            const cDoc = await firestoreDb.collection('settings').doc('counter').get();
            if (cDoc.exists && typeof cDoc.data().nextNumber === 'number') {
                currentCounterNum = cDoc.data().nextNumber;
            }
        } catch (ce) {}

        await firestoreDb.collection('settings').doc('metadata').set({
            subjects: snapshotSubjects,
            categories: snapshotCategories,
            lastSeeded: getNowFormatted(),
            lastBackupToSheets: getNowFormatted()
        }, { merge: true });

        await firestoreDb.collection('settings').doc('counter').set({
            nextNumber: Math.max(maxLoanNum + 1, currentCounterNum)
        }, { merge: true });

        // Combinar memoria (préstamos previos en Firestore + recién importados desde Sheets)
        const mergedLoans = [...existingFirestoreLoans, ...missingLoansToUpload];
        appState.inventory = snapshotInventory;
        appState.students = snapshotStudents;
        appState.loans = mergedLoans;
        auditAndHealLocalInventory();
        saveCurrentStateToOfflineCache();

        localStorage.setItem('audiolend_firebase_migrated_v4', 'true');
        localStorage.setItem('audiolend_backend_mode', 'firebase');
        CONFIG.backendMode = 'firebase';
        if (dom.selectBackendMode) dom.selectBackendMode.value = 'firebase';
        updateFirebaseBadge();
        setConnectionState('firebase');

        renderLoansModule();
        if (appState.isAdminLoggedIn) {
            updateAdminDashboard();
            renderAdminLoans(appState.activeAdminLoanFilter);
            renderAdminStudentsList();
            if (typeof renderAdminEquipmentStockModule === 'function') {
                renderAdminEquipmentStockModule();
            }
        }

        if (!isSilent) {
            showToast(`¡Fusión completa! ${missingLoansToUpload.length} registros nuevos importados desde Sheets (Total en Firebase: ${mergedLoans.length}).`, "success");
        } else {
            console.log(`Auto-migración completada: ${mergedLoans.length} registros en Firebase.`);
        }
    } catch (err) {
        console.error("Error al sembrar en Firestore:", err);
        if (!isSilent) showToast(`Error durante la migración: ${err.message}`, "danger");
    } finally {
        isSeedingInProgress = false;
        if (CONFIG.backendMode === 'firebase' && isFirebaseAdminAuthenticated()) {
            attachAdminFirestoreListeners();
        }
    }
}

function chunkArray(arr, size) {
    const chunks = [];
    for (let i = 0; i < arr.length; i += size) {
        chunks.push(arr.slice(i, i + size));
    }
    return chunks;
}

// ------------------------------------------
// OPERACIONES TRANSACCIONALES DE PRÉSTAMO EN FIRESTORE
// ------------------------------------------

let isSubmittingCheckout = false;
async function executeCheckoutFirebase(loanItems, progRetiro, progDevolucion, subject) {
    if (isSubmittingCheckout) return;
    isSubmittingCheckout = true;
    if (dom.btnConfirmLoan) {
        dom.btnConfirmLoan.disabled = true;
        dom.btnConfirmLoan.innerHTML = '<i data-lucide="loader" class="spin"></i> Registrando en tiempo real...';
        if (window.lucide) lucide.createIcons();
    }

    try {
        const studentFullName = appState.validatedStudent.name + " " + (appState.validatedStudent.lastname || "");
        const dateStr = getNowFormatted();
        
        // Calcular próximo ID de préstamo mediante contador atómico en Firestore
        let nextNumber = null;
        try {
            const counterRef = firestoreDb.collection('settings').doc('counter');
            nextNumber = await firestoreDb.runTransaction(async (tx) => {
                const counterDoc = await tx.get(counterRef);
                if (counterDoc.exists && typeof counterDoc.data().nextNumber === 'number') {
                    const current = counterDoc.data().nextNumber;
                    tx.update(counterRef, { nextNumber: current + 1 });
                    return current;
                }
                return null;
            });
        } catch (counterErr) {
            console.warn("Aviso contador atómico Firestore (usando respaldo determinista):", counterErr);
            nextNumber = null;
        }

        if (!nextNumber) {
            let fallbackNum = 1001;
            if (appState.loans && appState.loans.length > 0) {
                appState.loans.forEach(l => {
                    if (l.id) {
                        const num = extractLoanIdNumber(l.id);
                        if (num >= fallbackNum) fallbackNum = num + 1;
                    }
                });
            } else {
                // Si el estudiante no tiene préstamos cargados y el contador aún no se sembró, usar ID único numérico
                fallbackNum = 50000 + (Math.floor(Date.now() / 1000) % 49000);
            }
            nextNumber = fallbackNum;
        }
        const loanId = "L-" + nextNumber;

        const batch = firestoreDb.batch();

        // 1. Crear documento de préstamo para cada ítem (tipos estrictos compatibles con Firestore Rules)
        loanItems.forEach(item => {
            const loanRef = firestoreDb.collection('loans').doc();
            batch.set(loanRef, {
                id: String(loanId),
                rut: String(appState.validatedStudent.rut || ""),
                name: String(studentFullName || "").trim(),
                email: String(appState.validatedStudent.email || ""),
                item: String(item.name || "").trim(),
                code: "Pte. Entrega",
                status: "Solicitado",
                dateOut: String(dateStr || ""),
                dateDeliver: "",
                dateIn: "",
                progRetiro: String(progRetiro || ""),
                progDevolucion: String(progDevolucion || ""),
                subject: String(subject || ""),
                obs: "",
                obsReturn: "",
                daysOverdue: 0
            });
        });

        // 2. Descontar stock disponible en la colección de inventario (agrupado por documento para cumplir reglas estrictas)
        const invSnap = await firestoreDb.collection('inventory').get();
        const qtyByName = {};
        for (const item of loanItems) {
            const cleanName = item.name.trim().toLowerCase();
            qtyByName[cleanName] = (qtyByName[cleanName] || 0) + 1;
        }
        invSnap.forEach(doc => {
            const d = doc.data();
            const cleanName = (d.name || '').trim().toLowerCase();
            const qty = qtyByName[cleanName] || 0;
            if (qty > 0) {
                const currentAvail = parseInt(d.available, 10) || 0;
                const newAvail = Math.max(0, currentAvail - qty);
                if (newAvail < currentAvail) {
                    batch.update(doc.ref, { available: newAvail });
                }
            }
        });

        await batch.commit();

        showToast("¡Solicitud registrada en tiempo real en Firebase!", "success");
        resetCheckoutFlow();
        
        showSuccessModal({
            id: loanId,
            student: studentFullName,
            email: appState.validatedStudent.email,
            items: loanItems,
            progRetiro: progRetiro,
            progDevolucion: progDevolucion
        });

        // Envío asíncrono de correo mediante Google Apps Script sin tocar las filas de Sheets
        if (CONFIG.scriptUrl) {
            fetchWithTimeout(`${CONFIG.scriptUrl}?action=createLoan`, {
                method: 'POST',
                mode: 'cors',
                headers: { 'Content-Type': 'text/plain' },
                body: JSON.stringify({
                    requestId: 'fs_' + Date.now(),
                    loanId: loanId,
                    student: appState.validatedStudent,
                    items: loanItems,
                    progRetiro: progRetiro,
                    progDevolucion: progDevolucion,
                    subject: subject,
                    timestamp: dateStr,
                    skipSheetWrite: true
                })
            }, 6000).catch(err => console.log("Notificación correo segundo plano enviada"));
        }
    } catch (e) {
        console.error("Error en checkout Firebase:", e);
        showToast(`Error al procesar solicitud: ${e.message}`, "danger");
        if (dom.btnConfirmLoan) dom.btnConfirmLoan.disabled = false;
    } finally {
        isSubmittingCheckout = false;
        if (dom.btnConfirmLoan) {
            dom.btnConfirmLoan.innerHTML = '<i data-lucide="send"></i> Enviar Solicitud de Préstamo';
            if (window.lucide) lucide.createIcons();
        }
    }
}

async function executeDeliverLoanFirebase(loanId, activeItems, itemsPayload, cancelledItems, globalObsVal) {
    showToast("Confirmando entrega en tiempo real...", "info");
    const dateStr = getNowFormatted();

    try {
        const batch = firestoreDb.batch();
        const unusedPayload = [...(itemsPayload || [])];

        // 1. Obtener documentos actuales de este préstamo
        const loansSnap = await firestoreDb.collection('loans').where('id', '==', loanId).get();
        const existingDocs = [];
        loansSnap.forEach(d => existingDocs.push({ ref: d.ref, data: d.data() }));

        // 2. Procesar ítems activos entregados
        for (const tempItem of activeItems) {
            const cleanName = (tempItem.item || '').trim().toLowerCase();
            let payloadIdx = unusedPayload.findIndex(p => 
                (p.name || '').trim().toLowerCase() === cleanName && 
                (tempItem.assignedCode ? p.code === tempItem.assignedCode : true)
            );
            if (payloadIdx === -1) {
                payloadIdx = unusedPayload.findIndex(p => (p.name || '').trim().toLowerCase() === cleanName);
            }
            const assigned = payloadIdx !== -1 ? unusedPayload.splice(payloadIdx, 1)[0] : null;
            const finalCode = assigned ? assigned.code : (tempItem.assignedCode || "Pte. Entrega");

            if (tempItem.isNew) {
                // Equipo extra agregado en ventanilla
                const newDocRef = firestoreDb.collection('loans').doc();
                batch.set(newDocRef, {
                    id: loanId,
                    rut: tempItem.rut,
                    name: tempItem.name,
                    email: tempItem.email,
                    item: tempItem.item,
                    code: finalCode,
                    status: "Retirado",
                    dateOut: tempItem.dateOut,
                    dateDeliver: dateStr,
                    dateIn: "",
                    progRetiro: tempItem.progRetiro,
                    progDevolucion: tempItem.progDevolucion,
                    subject: tempItem.subject,
                    obs: globalObsVal,
                    obsReturn: "",
                    daysOverdue: 0
                });

                // Descontar stock del extra
                const invSnap = await firestoreDb.collection('inventory').get();
                invSnap.forEach(d => {
                    if ((d.data().name || '').trim().toLowerCase() === cleanName) {
                        batch.update(d.ref, { available: firebase.firestore.FieldValue.increment(-1) });
                    }
                });
            } else {
                // Actualizar ítem solicitado existente
                const matchDoc = existingDocs.find(ed => 
                    (ed.data.item || '').trim().toLowerCase() === cleanName && 
                    ed.data.status === 'Solicitado'
                );
                if (matchDoc) {
                    batch.update(matchDoc.ref, {
                        status: "Retirado",
                        code: finalCode,
                        dateDeliver: dateStr,
                        obs: globalObsVal
                    });
                }
            }
        }

        // 3. Procesar ítems anulados en la entrega
        if (Array.isArray(cancelledItems)) {
            for (const tempItem of cancelledItems) {
                if (!tempItem.isNew) {
                    const cleanName = (tempItem.item || '').trim().toLowerCase();
                    const matchDoc = existingDocs.find(ed => 
                        (ed.data.item || '').trim().toLowerCase() === cleanName && 
                        ed.data.status === 'Solicitado'
                    );
                    if (matchDoc) {
                        batch.update(matchDoc.ref, {
                            status: "Anulado",
                            code: "Anulado"
                        });
                        // Reincorporar stock
                        const invSnap = await firestoreDb.collection('inventory').get();
                        invSnap.forEach(d => {
                            if ((d.data().name || '').trim().toLowerCase() === cleanName) {
                                batch.update(d.ref, { available: firebase.firestore.FieldValue.increment(1) });
                            }
                        });
                    }
                }
            }
        }

        await batch.commit();
        showToast("¡Entrega física confirmada en tiempo real!", "success");

        // Enviar comprobante por correo si Apps Script está configurado
        if (CONFIG.scriptUrl && itemsPayload && itemsPayload.length > 0) {
            const firstItem = activeItems[0] || {};
            fetchWithTimeout(`${CONFIG.scriptUrl}?action=deliverLoan`, {
                method: 'POST',
                mode: 'cors',
                headers: { 'Content-Type': 'text/plain' },
                body: JSON.stringify({
                    loanId: loanId,
                    studentName: firstItem.name || "",
                    studentEmail: firstItem.email || "",
                    items: itemsPayload,
                    cancelledItems: cancelledItems || [],
                    timestamp: dateStr,
                    skipSheetWrite: true
                })
            }, 6000).catch(e => console.log("Correo de retiro enviado"));
        }
    } catch (e) {
        console.error("Error confirmando entrega en Firebase:", e);
        showToast(`Error al confirmar entrega: ${e.message}`, "danger");
    }
}

async function executeReturnLoanFirebase(loanId, obsReturnVal) {
    showToast("Procesando devolución en tiempo real...", "info");
    const dateStr = getNowFormatted();

    try {
        const batch = firestoreDb.batch();
        const loansSnap = await firestoreDb.collection('loans').where('id', '==', loanId).get();
        const returnedItems = [];

        for (const doc of loansSnap.docs) {
            const data = doc.data();
            if (data.status === 'Retirado') {
                const days = getDaysOverdue(data);
                batch.update(doc.ref, {
                    status: "Devuelto",
                    dateIn: dateStr,
                    daysOverdue: days,
                    obsReturn: obsReturnVal || ''
                });

                returnedItems.push({ name: data.item, code: data.code });

                // Devolver stock en Inventario
                const cleanName = (data.item || '').trim().toLowerCase();
                const invSnap = await firestoreDb.collection('inventory').get();
                invSnap.forEach(d => {
                    if ((d.data().name || '').trim().toLowerCase() === cleanName) {
                        batch.update(d.ref, { available: firebase.firestore.FieldValue.increment(1) });
                    }
                });
            }
        }

        if (returnedItems.length === 0) {
            showToast("No se encontraron ítems activos para devolver.", "warning");
            return;
        }

        await batch.commit();
        showToast(`¡Devolución de ${returnedItems.length} equipo(s) procesada en tiempo real!`, "success");

        // Enviar correo de comprobante de devolución
        if (CONFIG.scriptUrl && returnedItems.length > 0) {
            const firstLoanDoc = loansSnap.docs[0] ? loansSnap.docs[0].data() : {};
            fetchWithTimeout(`${CONFIG.scriptUrl}?action=returnLoan`, {
                method: 'POST',
                mode: 'cors',
                headers: { 'Content-Type': 'text/plain' },
                body: JSON.stringify({
                    loanId: loanId,
                    studentName: firstLoanDoc.name || "",
                    studentEmail: firstLoanDoc.email || "",
                    timestamp: dateStr,
                    obsReturn: obsReturnVal || '',
                    items: returnedItems,
                    skipSheetWrite: true
                })
            }, 6000).catch(e => console.log("Correo de devolución enviado"));
        }
    } catch (e) {
        console.error("Error en devolución Firebase:", e);
        showToast(`Error al procesar devolución: ${e.message}`, "danger");
    }
}

async function executeCancelLoanFirebase(loanId) {
    showToast("Anulando préstamo en tiempo real...", "info");

    try {
        const batch = firestoreDb.batch();
        const loansSnap = await firestoreDb.collection('loans').where('id', '==', loanId).get();

        for (const doc of loansSnap.docs) {
            const data = doc.data();
            if (data.status === 'Solicitado' || data.status === 'Retirado') {
                batch.update(doc.ref, {
                    status: "Anulado",
                    code: "Anulado"
                });

                // Devolver stock a Inventario
                const cleanName = (data.item || '').trim().toLowerCase();
                const invSnap = await firestoreDb.collection('inventory').get();
                invSnap.forEach(d => {
                    if ((d.data().name || '').trim().toLowerCase() === cleanName) {
                        batch.update(d.ref, { available: firebase.firestore.FieldValue.increment(1) });
                    }
                });
            }
        }

        await batch.commit();
        showToast("Solicitud/Préstamo anulado y stock liberado en tiempo real.", "success");
    } catch (e) {
        console.error("Error al anular en Firebase:", e);
        showToast(`Error al anular préstamo: ${e.message}`, "danger");
    }
}

// ------------------------------------------
// RESPALDO DE SEGURIDAD A GOOGLE SHEETS
// ------------------------------------------

async function backupFirestoreToGoogleSheets(silent = false) {
    if (!CONFIG.scriptUrl) {
        if (!silent) showToast("Configura la URL de Google Apps Script para respaldar.", "warning");
        return;
    }

    if (!silent) showToast("Generando respaldo de seguridad en Google Sheets...", "info");
    const timestamp = getNowFormatted();

    try {
        const payload = {
            timestamp: timestamp,
            loans: appState.loans || [],
            inventory: appState.inventory || [],
            students: appState.students || []
        };

        const response = await fetchWithRetry(`${CONFIG.scriptUrl}?action=backupSnapshot`, {
            method: 'POST',
            mode: 'cors',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify(payload)
        }, 1, 1500, 35000);

        const data = await response.json();
        if (data.status === 'success') {
            updateLastBackupDisplay(timestamp);
            localStorage.setItem('audiolend_last_auto_backup_ts', Date.now().toString());
            if (firestoreDb) {
                firestoreDb.collection('settings').doc('metadata').set({
                    lastBackupToSheets: timestamp
                }, { merge: true }).catch(e => {});
            }
            if (!silent) {
                showToast(`¡Respaldo exitoso! Se sincronizaron ${payload.loans.length} préstamos en Google Sheets.`, "success");
            } else {
                console.log(`Respaldo silencioso a Google Sheets completado: ${payload.loans.length} préstamos.`);
            }
        } else {
            if (!silent) showToast(`Aviso en respaldo: ${data.message || 'Error del servidor'}`, "warning");
        }
    } catch (err) {
        console.error("Error al respaldar en Google Sheets:", err);
        if (!silent) showToast(`Fallo al respaldar en Google Sheets: ${err.message}`, "danger");
    }
}

function checkAndTriggerScheduledBackup() {
    if (CONFIG.backendMode !== 'firebase' || !firestoreDb) return;
    if (!appState.isAdminLoggedIn || !isFirebaseAdminAuthenticated()) return;
    if (!appState.loans || appState.loans.length === 0) return;
    
    const lastBackupStr = localStorage.getItem('audiolend_last_auto_backup_ts');
    const lastBackup = lastBackupStr ? parseInt(lastBackupStr, 10) : 0;
    const now = Date.now();
    // Respaldo automático 3 veces al día (cada 8 horas = 28,800,000 ms)
    const EIGHT_HOURS_MS = 8 * 60 * 60 * 1000;
    
    if (now - lastBackup >= EIGHT_HOURS_MS) {
        console.log("Ejecutando respaldo automático de la Bóveda en Google Sheets (3 veces al día)...");
        backupFirestoreToGoogleSheets(true);
    }
}

async function triggerReorderGoogleSheet() {
    if (!CONFIG.scriptUrl) {
        showToast("Configura la URL de Google Apps Script para reordenar la planilla.", "warning");
        return;
    }
    
    if (!confirm("¿Deseas reordenar automáticamente todas las filas de la hoja 'Préstamos' en Google Sheets por ID de registro (L-1001 a L-9999)? Esta acción restaura el orden físico ascendente original.")) {
        return;
    }
    
    showToast("Reordenando filas de Google Sheets por ID cronológico...", "info");
    try {
        const response = await fetchWithRetry(`${CONFIG.scriptUrl}?action=sortSheet`, {
            method: 'POST',
            mode: 'cors',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({ timestamp: getNowFormatted() })
        }, 1, 1500, 25000);
        const data = await response.json();
        if (data.status === 'success') {
            showToast(data.message || "¡Hoja 'Préstamos' de Google Sheets reordenada por ID exitosamente!", "success");
            loadData(true);
        } else {
            showToast(data.message || "Aviso al reordenar la hoja.", "warning");
        }
    } catch (e) {
        console.error("Error al reordenar hoja:", e);
        showToast("Error de conexión al reordenar la hoja de cálculo.", "danger");
    }
}

// ==========================================
// REGISTRO DE EVENTOS
// ==========================================

function initEventListeners() {
    dom.modeToggle.addEventListener('change', (e) => {
        setDemoMode(e.target.checked);
    });
    
    if (dom.adminStudentsSearch) {
        dom.adminStudentsSearch.addEventListener('input', (e) => {
            appState.adminStudentsSearchQuery = e.target.value.toLowerCase().trim();
            renderAdminStudentsList();
        });
    }
    
    dom.btnRefresh.addEventListener('click', () => {
        loadData(true, true);
    });
    
    dom.navButtons.forEach(btn => {
        btn.addEventListener('click', (e) => {
            const targetButton = e.currentTarget;
            const targetSection = targetButton.getAttribute('data-target');
            
            showSection(targetSection);
            dom.navButtons.forEach(b => b.classList.remove('active'));
            targetButton.classList.add('active');
            
            const titleMap = {
                'section-loans': { title: 'Formulario de Solicitud', subtitle: 'Selecciona los equipos y valida tu RUT para enviar tu solicitud de préstamo.' },
                'section-protocols': { title: 'Protocolos de Uso', subtitle: 'Revisa las condiciones y normativas de préstamo de equipos AVP UFRO.' },
                'section-admin': { title: 'Panel de Administración AVP', subtitle: 'Gestiona solicitudes, registra retiros físicos, administra catálogo y estadísticas.' }
            };
            
            dom.currentSectionTitle.textContent = titleMap[targetSection].title;
            dom.currentSectionSubtitle.textContent = titleMap[targetSection].subtitle;
        });
    });
    
    dom.adminSubnavButtons.forEach(btn => {
        btn.addEventListener('click', (e) => {
            const target = e.currentTarget.getAttribute('data-admin-target');
            appState.activeAdminSubtab = target;
            
            dom.adminSubnavButtons.forEach(b => b.classList.remove('active'));
            e.currentTarget.classList.add('active');
            
            dom.adminTabContents.forEach(tab => {
                if (tab.id === target) tab.classList.add('active');
                else tab.classList.remove('active');
            });
            
            if (target === 'admin-tab-stats') {
                setTimeout(() => updateCharts(), 100);
            } else if (target === 'admin-tab-loans') {
                renderAdminLoanEquipmentFilters();
                renderAdminLoans(appState.activeAdminLoanFilter);
                if (!CONFIG.demoMode && CONFIG.backendMode !== 'firebase') {
                    loadData(false);
                }
            } else if (target === 'admin-tab-equipment') {
                renderAdminEquipmentStockModule();
            } else if (target === 'admin-tab-students') {
                renderAdminStudentsList();
            } else if (target === 'admin-tab-settings') {
                updateFirebaseBadge();
            } else if (target === 'admin-tab-config') {
                renderAdminConfigLists();
            }
        });
    });
    
    dom.adminLoanFilterBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            dom.adminLoanFilterBtns.forEach(b => b.classList.remove('active'));
            e.currentTarget.classList.add('active');
            const filterValue = e.currentTarget.getAttribute('data-filter');
            appState.activeAdminLoanFilter = filterValue;
            renderAdminLoans(filterValue);
        });
    });

    if (dom.adminFilterStudent) {
        dom.adminFilterStudent.addEventListener('input', (e) => {
            appState.adminLoanStudentFilter = e.target.value;
            updateClearStudentFilterBtn();
            renderAdminLoans(appState.activeAdminLoanFilter);
        });
    }

    if (dom.btnClearStudentFilter) {
        dom.btnClearStudentFilter.addEventListener('click', () => {
            appState.adminLoanStudentFilter = "";
            if (dom.adminFilterStudent) {
                dom.adminFilterStudent.value = "";
                dom.adminFilterStudent.focus();
            }
            updateClearStudentFilterBtn();
            renderAdminLoans(appState.activeAdminLoanFilter);
        });
    }

    if (dom.adminFilterCategory) {
        dom.adminFilterCategory.addEventListener('change', (e) => {
            appState.adminLoanCategoryFilter = e.target.value;
            renderAdminEquipmentSelectOptions();
            appState.adminLoanEquipmentFilter = dom.adminFilterEquipment ? dom.adminFilterEquipment.value : "";
            updateClearEquipmentFilterBtn();
            renderAdminLoans(appState.activeAdminLoanFilter);
        });
    }

    if (dom.adminFilterEquipment) {
        dom.adminFilterEquipment.addEventListener('change', (e) => {
            appState.adminLoanEquipmentFilter = e.target.value;
            updateClearEquipmentFilterBtn();
            renderAdminLoans(appState.activeAdminLoanFilter);
        });
    }

    if (dom.btnClearEquipmentFilter) {
        dom.btnClearEquipmentFilter.addEventListener('click', () => {
            appState.adminLoanCategoryFilter = "";
            appState.adminLoanEquipmentFilter = "";
            if (dom.adminFilterCategory) dom.adminFilterCategory.value = "";
            renderAdminEquipmentSelectOptions();
            if (dom.adminFilterEquipment) dom.adminFilterEquipment.value = "";
            updateClearEquipmentFilterBtn();
            renderAdminLoans(appState.activeAdminLoanFilter);
        });
    }
    
    if (dom.formAddEquipment) {
        dom.formAddEquipment.addEventListener('submit', (e) => {
            e.preventDefault();
            saveEquipmentConfig();
        });
        
        dom.formAddEquipment.addEventListener('reset', () => {
            setTimeout(() => {
                if (dom.newCategoryWrapper) dom.newCategoryWrapper.style.display = 'none';
                if (dom.eqNewCategory) dom.eqNewCategory.value = '';
                renderCategoryDropdown();
            }, 50);
        });
    }

    // Buscador y Filtros de la Pestaña Especializada de Equipos (Fase 37)
    if (dom.adminEqSearchInput) {
        dom.adminEqSearchInput.addEventListener('input', (e) => {
            appState.adminEqSearch = e.target.value;
            renderAdminEquipmentStockModule();
        });
    }

    if (dom.adminEqCategoryFilter) {
        dom.adminEqCategoryFilter.addEventListener('change', (e) => {
            appState.adminEqCategory = e.target.value;
            renderAdminEquipmentStockModule();
        });
    }

    if (dom.btnEqFilters) {
        dom.btnEqFilters.forEach(btn => {
            btn.addEventListener('click', (e) => {
                dom.btnEqFilters.forEach(b => b.classList.remove('active'));
                e.currentTarget.classList.add('active');
                appState.adminEqStatus = e.currentTarget.getAttribute('data-filter') || 'all';
                renderAdminEquipmentStockModule();
            });
        });
    }

    // Modal Registrar Nuevo Equipo
    if (dom.btnOpenAddEquipmentModal) {
        dom.btnOpenAddEquipmentModal.addEventListener('click', () => {
            openAddEquipmentModal();
        });
    }
    if (dom.btnCloseModalAddEquipment) {
        dom.btnCloseModalAddEquipment.addEventListener('click', () => {
            if (dom.modalAddEquipment) dom.modalAddEquipment.classList.add('hidden');
        });
    }
    if (dom.btnCancelAddEquipment) {
        dom.btnCancelAddEquipment.addEventListener('click', () => {
            if (dom.modalAddEquipment) dom.modalAddEquipment.classList.add('hidden');
        });
    }
    if (dom.formAddEquipmentModal) {
        dom.formAddEquipmentModal.addEventListener('submit', (e) => {
            e.preventDefault();
            saveEquipmentFromModal();
        });
    }
    if (dom.btnModalToggleNewCat) {
        dom.btnModalToggleNewCat.addEventListener('click', () => {
            if (dom.modalNewCategoryWrapper) {
                dom.modalNewCategoryWrapper.style.display = 'block';
                if (dom.modalEqNewCategory) {
                    dom.modalEqNewCategory.value = '';
                    dom.modalEqNewCategory.focus();
                }
            }
        });
    }
    if (dom.btnModalCancelNewCat) {
        dom.btnModalCancelNewCat.addEventListener('click', () => {
            if (dom.modalNewCategoryWrapper) {
                dom.modalNewCategoryWrapper.style.display = 'none';
                if (dom.modalEqNewCategory) dom.modalEqNewCategory.value = '';
            }
        });
    }

    // Modal Mantención
    if (dom.btnCloseModalMaintenance) {
        dom.btnCloseModalMaintenance.addEventListener('click', () => {
            if (dom.modalMaintenance) dom.modalMaintenance.classList.add('hidden');
        });
    }
    if (dom.btnCancelMaintSend) {
        dom.btnCancelMaintSend.addEventListener('click', () => {
            if (dom.modalMaintenance) dom.modalMaintenance.classList.add('hidden');
        });
    }
    if (dom.btnTabSendMaint) {
        dom.btnTabSendMaint.addEventListener('click', () => showMaintView('send'));
    }
    if (dom.btnTabViewMaint) {
        dom.btnTabViewMaint.addEventListener('click', () => showMaintView('list'));
    }
    if (dom.formSendMaintenance) {
        dom.formSendMaintenance.addEventListener('submit', confirmSendToMaintenance);
    }

    // Modal Dar de Baja
    if (dom.btnCloseModalDecommission) {
        dom.btnCloseModalDecommission.addEventListener('click', () => {
            if (dom.modalDecommission) dom.modalDecommission.classList.add('hidden');
        });
    }
    if (dom.btnCancelDecom) {
        dom.btnCancelDecom.addEventListener('click', () => {
            if (dom.modalDecommission) dom.modalDecommission.classList.add('hidden');
        });
    }
    if (dom.formDecommissionUnit) {
        dom.formDecommissionUnit.addEventListener('submit', confirmDecommissionUnit);
    }

    // Modal Editar Equipo y Ajustar Stock
    if (dom.btnCloseModalEditEquipment) {
        dom.btnCloseModalEditEquipment.addEventListener('click', () => {
            if (dom.modalEditEquipment) dom.modalEditEquipment.classList.add('hidden');
        });
    }
    if (dom.btnCancelEditEq) {
        dom.btnCancelEditEq.addEventListener('click', () => {
            if (dom.modalEditEquipment) dom.modalEditEquipment.classList.add('hidden');
        });
    }
    if (dom.formEditEquipment) {
        dom.formEditEquipment.addEventListener('submit', confirmSaveEditEquipment);
    }
    
    if (dom.eqCategory) {
        dom.eqCategory.addEventListener('change', () => {
            if (dom.eqCategory.value === '__NEW__') {
                if (dom.newCategoryWrapper) {
                    dom.newCategoryWrapper.style.display = 'block';
                    if (dom.eqNewCategory) {
                        dom.eqNewCategory.value = '';
                        dom.eqNewCategory.focus();
                    }
                }
            } else {
                if (dom.newCategoryWrapper) {
                    dom.newCategoryWrapper.style.display = 'none';
                    if (dom.eqNewCategory) dom.eqNewCategory.value = '';
                }
            }
        });
    }
    
    if (dom.btnToggleNewCat) {
        dom.btnToggleNewCat.addEventListener('click', () => {
            if (dom.eqCategory) {
                dom.eqCategory.value = '__NEW__';
            }
            if (dom.newCategoryWrapper) {
                dom.newCategoryWrapper.style.display = 'block';
                if (dom.eqNewCategory) {
                    dom.eqNewCategory.value = '';
                    dom.eqNewCategory.focus();
                }
            }
        });
    }
    
    if (dom.btnCancelNewCat) {
        dom.btnCancelNewCat.addEventListener('click', () => {
            if (dom.newCategoryWrapper) {
                dom.newCategoryWrapper.style.display = 'none';
                if (dom.eqNewCategory) dom.eqNewCategory.value = '';
            }
            if (dom.eqCategory) {
                const cats = getAvailableCategories();
                dom.eqCategory.value = cats.length > 0 ? cats[0] : '';
            }
        });
    }
    
    dom.formAddStudent.addEventListener('submit', (e) => {
        e.preventDefault();
        saveStudentConfig();
    });
    
    dom.stStatusSelect.addEventListener('change', (e) => {
        if (e.target.value === 'Bloqueado') {
            dom.stDebtGroup.classList.remove('hidden');
            if (dom.stBlockDateGroup) {
                dom.stBlockDateGroup.classList.remove('hidden');
                if (dom.stBlockDate && !dom.stBlockDate.value) {
                    dom.stBlockDate.value = new Date().toISOString().split('T')[0];
                }
            }
            document.getElementById('st-debt').required = true;
        } else {
            dom.stDebtGroup.classList.add('hidden');
            if (dom.stBlockDateGroup) {
                dom.stBlockDateGroup.classList.add('hidden');
                if (dom.stBlockDate) dom.stBlockDate.value = '';
            }
            document.getElementById('st-debt').required = false;
        }
    });
    
    document.querySelectorAll('.btn-student-filter').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const filter = e.currentTarget.getAttribute('data-student-filter');
            appState.adminStudentsFilter = filter;
            document.querySelectorAll('.btn-student-filter').forEach(b => b.classList.remove('active'));
            e.currentTarget.classList.add('active');
            renderAdminStudentsList();
        });
    });
    
    if (dom.studentValidationForm) {
        dom.studentValidationForm.addEventListener('submit', (e) => {
            e.preventDefault();
            verifyStudent();
        });
    } else {
        dom.btnVerifyStudent.addEventListener('click', () => {
            verifyStudent();
        });
        dom.studentRut.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') verifyStudent();
        });
    }
    
    dom.btnConfirmLoan.addEventListener('click', () => {
        processLoanCheckout();
    });

    dom.loanDateOut.addEventListener('change', () => {
        const dateOut = dom.loanDateOut.value;
        if (dateOut) {
            // Validar límites de fecha de retiro: hoy y máx 2 días de antelación
            const t = new Date();
            const todayZero = new Date(t.getFullYear(), t.getMonth(), t.getDate());
            const maxAdvance = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 2);
            
            const partsOut = dateOut.split('-').map(Number);
            const dateOutObj = new Date(partsOut[0], partsOut[1] - 1, partsOut[2]);
            
            if (dateOutObj < todayZero) {
                showToast("No puedes seleccionar una fecha de retiro anterior a hoy.", "warning");
                dom.loanDateOut.value = "";
                dom.loanDateIn.min = "";
                dom.loanDateIn.max = "";
                return;
            }
            if (dateOutObj > maxAdvance) {
                showToast("No se pueden solicitar equipos con más de 2 días de antelación.", "warning");
                dom.loanDateOut.value = "";
                dom.loanDateIn.min = "";
                dom.loanDateIn.max = "";
                return;
            }

            // Poner la fecha mínima de entrega igual a la de retiro (permite retiro y devolución el mismo día)
            dom.loanDateIn.min = dateOut;
            
            // Calcular la fecha máxima (retiro + 4 días)
            const y = partsOut[0];
            const m = partsOut[1] - 1;
            const d = partsOut[2];
            
            const maxDate = new Date(y, m, d + 4);
            const maxYear = maxDate.getFullYear();
            const maxMonth = String(maxDate.getMonth() + 1).padStart(2, '0');
            const maxDay = String(maxDate.getDate()).padStart(2, '0');
            const maxDateStr = `${maxYear}-${maxMonth}-${maxDay}`;
            
            dom.loanDateIn.max = maxDateStr;
            
            // Si la fecha actual de entrega ya no calza con el rango, restablecerla
            const dateIn = dom.loanDateIn.value;
            if (dateIn) {
                if (dateIn < dateOut || dateIn > maxDateStr) {
                    dom.loanDateIn.value = "";
                    showToast("La fecha de devolución se ha restablecido por estar fuera del límite de 4 días.", "warning");
                }
            }
        } else {
            dom.loanDateIn.min = "";
            dom.loanDateIn.max = "";
        }
    });

    dom.loanDateIn.addEventListener('change', () => {
        const dateOut = dom.loanDateOut.value;
        const dateIn = dom.loanDateIn.value;
        if (!dateOut && dateIn) {
            showToast("Por favor, selecciona primero la fecha de retiro.", "warning");
            dom.loanDateIn.value = "";
            return;
        }
        if (dateOut && dateIn) {
            const partsOut = dateOut.split('-').map(Number);
            const partsIn = dateIn.split('-').map(Number);
            const dateOutObj = new Date(partsOut[0], partsOut[1] - 1, partsOut[2]);
            const dateInObj = new Date(partsIn[0], partsIn[1] - 1, partsIn[2]);
            
            if (dateInObj < dateOutObj) {
                showToast("La fecha de devolución no puede ser anterior a la de retiro.", "warning");
                dom.loanDateIn.value = "";
            } else {
                const diffTime = dateInObj - dateOutObj;
                const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
                if (diffDays > 4) {
                    showToast("El período de préstamo no puede ser superior a 4 días.", "warning");
                    dom.loanDateIn.value = "";
                }
            }
        }
    });
    
    dom.btnConfirmDelivery.addEventListener('click', () => {
        confirmPhysicalDelivery();
    });
    
    [dom.btnCloseDelivery, dom.btnCancelDelivery].forEach(btn => {
        if (btn) {
            btn.addEventListener('click', () => {
                dom.deliveryModal.classList.add('hidden');
            });
        }
    });
    
    if (dom.btnDeliveryAddEquipment) {
        dom.btnDeliveryAddEquipment.addEventListener('click', (e) => {
            e.preventDefault();
            const loanId = appState.currentDeliveryLoanId;
            if (!loanId) return;
            const selectedName = dom.deliveryAddEquipmentSelect.value;
            if (!selectedName) {
                showToast("Por favor selecciona un equipo.", "warning");
                return;
            }
            
            const firstItem = appState.loans.find(l => l.id === loanId);
            if (!firstItem) return;
            
            saveCurrentDeliveryModalInputs();
            
            const extraItem = {
                id: loanId,
                rut: firstItem.rut,
                name: firstItem.name,
                email: firstItem.email,
                item: selectedName,
                code: "",
                status: "Solicitado",
                dateOut: firstItem.dateOut,
                dateDeliver: "",
                dateIn: "",
                progRetiro: firstItem.progRetiro,
                progDevolucion: firstItem.progDevolucion,
                subject: firstItem.subject,
                obs: "",
                obsReturn: "",
                daysOverdue: 0,
                isNew: true,
                isCancelled: false
            };
            
            appState.tempDeliveryItems.push(extraItem);
            renderDeliveryModalInputs();
        });
    }
    
    dom.btnConfirmReturn.addEventListener('click', () => {
        confirmReturnCheckout();
    });
    
    [dom.btnCloseReturn, dom.btnCancelReturn].forEach(btn => {
        if (btn) {
            btn.addEventListener('click', () => {
                dom.returnModal.classList.add('hidden');
            });
        }
    });
    
    [dom.btnCloseContact, dom.btnCancelContact].forEach(btn => {
        if (btn) {
            btn.addEventListener('click', () => {
                if (dom.contactModal) dom.contactModal.classList.add('hidden');
            });
        }
    });

    // Cerrar cualquier modal al hacer clic en el fondo oscuro exterior
    document.querySelectorAll('.modal-overlay').forEach(modal => {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.classList.add('hidden');
            }
        });
    });

    // Cerrar cualquier modal abierto al presionar la tecla Escape
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            document.querySelectorAll('.modal-overlay:not(.hidden)').forEach(modal => {
                modal.classList.add('hidden');
            });
        }
    });
    
    if (dom.contactTemplateSelect) {
        dom.contactTemplateSelect.addEventListener('change', (e) => {
            applyContactTemplate(e.target.value);
        });
    }
    
    if (dom.btnSendContactEmail) {
        dom.btnSendContactEmail.addEventListener('click', () => {
            executeSendContactEmailApi();
        });
    }
    
    function enterAdminDashboard(silent = false) {
        appState.isAdminLoggedIn = true;
        if (dom.adminLoginContainer) dom.adminLoginContainer.classList.add('hidden');
        if (dom.adminDashboardContainer) dom.adminDashboardContainer.classList.remove('hidden');
        if (dom.adminPassword) dom.adminPassword.value = '';
        
        if (dom.modeSwitchContainer) {
            dom.modeSwitchContainer.classList.remove('hidden');
        }
        if (dom.btnRefresh) {
            dom.btnRefresh.classList.remove('hidden');
        }
        
        const activeSubtabBtn = document.querySelector(`.admin-subnav-btn[data-admin-target="${appState.activeAdminSubtab}"]`);
        if (activeSubtabBtn) activeSubtabBtn.click();
        updateAdminDashboard();
        if (firebaseAuth) updateFirebaseAuthUI(firebaseAuth.currentUser);
        if (!silent) {
            showToast(isFirebaseAdminAuthenticated() ? "Acceso Administrador verificado con Firebase Auth" : "Acceso Administrador AVP verificado", "success");
        }
    }
    window.enterAdminDashboard = enterAdminDashboard;

    // Pre-cargar último correo de administrador utilizado
    const savedAdminEmail = localStorage.getItem('audiolend_admin_email');
    if (savedAdminEmail) {
        if (dom.adminEmail) dom.adminEmail.value = savedAdminEmail;
        if (dom.firebaseSettingsEmail) dom.firebaseSettingsEmail.value = savedAdminEmail;
    }

    // Mostrar campo de correo Firebase solo si está en modo Firebase
    const adminEmailGroup = document.getElementById('admin-email-group');
    if (adminEmailGroup) {
        adminEmailGroup.classList.toggle('hidden', CONFIG.backendMode !== 'firebase');
    }

    dom.adminLoginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const emailVal = dom.adminEmail ? dom.adminEmail.value.trim() : '';
        const passVal = dom.adminPassword ? dom.adminPassword.value : '';

        // En Modo Google Sheets o Demo: acceso directo inmediato con contraseña de administrador
        if (CONFIG.demoMode || CONFIG.backendMode !== 'firebase') {
            if (passVal === CONFIG.adminPassword) {
                enterAdminDashboard(false);
            } else {
                showToast("Contraseña incorrecta", "danger");
            }
            return;
        }

        const hasFirebaseConfig = !!(CONFIG.firebaseConfig && CONFIG.firebaseConfig.projectId && typeof firebase !== 'undefined' && typeof firebase.auth === 'function');

        if (hasFirebaseConfig && emailVal) {
            if (dom.btnAdminLoginSubmit) {
                dom.btnAdminLoginSubmit.disabled = true;
                dom.btnAdminLoginSubmit.innerHTML = '<i data-lucide="loader" class="spin"></i> Verificando con Firebase...';
                if (window.lucide) lucide.createIcons();
            }
            try {
                await signInFirebaseAdmin(emailVal, passVal);
                enterAdminDashboard(false);
            } catch (authErr) {
                console.error("Error Firebase Auth login:", authErr);
                showToast(formatFirebaseAuthError(authErr), "danger");
            } finally {
                if (dom.btnAdminLoginSubmit) {
                    dom.btnAdminLoginSubmit.disabled = false;
                    dom.btnAdminLoginSubmit.innerHTML = '<i data-lucide="log-in"></i> Iniciar Sesión';
                    if (window.lucide) lucide.createIcons();
                }
            }
            return;
        }

        // Respaldo: acceso con clave local
        if (passVal === CONFIG.adminPassword) {
            enterAdminDashboard(false);
        } else {
            showToast("Contraseña incorrecta", "danger");
        }
    });
    
    [dom.btnLogout, dom.btnLogoutSubnav].forEach(btn => {
        if (btn) {
            btn.addEventListener('click', async () => {
                appState.isAdminLoggedIn = false;
                detachAdminFirestoreListeners();
                if (firebaseAuth && firebaseAuth.currentUser) {
                    try {
                        await firebaseAuth.signOut();
                    } catch (e) {
                        console.warn("Aviso al cerrar sesión Firebase:", e);
                    }
                }
                dom.adminLoginContainer.classList.remove('hidden');
                dom.adminDashboardContainer.classList.add('hidden');
                
                if (dom.modeSwitchContainer) {
                    dom.modeSwitchContainer.classList.add('hidden');
                }
                if (dom.btnRefresh) {
                    dom.btnRefresh.classList.add('hidden');
                }
                
                dom.navButtons[0].click();
                showToast("Sesión Admin cerrada", "info");
            });
        }
    });

    if (dom.btnFirebaseInlineSignin) {
        dom.btnFirebaseInlineSignin.addEventListener('click', async () => {
            const emailVal = dom.firebaseSettingsEmail ? dom.firebaseSettingsEmail.value.trim() : '';
            const passVal = dom.firebaseSettingsPassword ? dom.firebaseSettingsPassword.value : '';
            if (!emailVal || !passVal) {
                showToast("Ingresa tu correo y contraseña de administrador Firebase.", "warning");
                return;
            }
            dom.btnFirebaseInlineSignin.disabled = true;
            try {
                await signInFirebaseAdmin(emailVal, passVal);
                if (dom.firebaseSettingsPassword) dom.firebaseSettingsPassword.value = '';
                showToast("¡Cuenta Administrador conectada con Firebase Auth!", "success");
            } catch (authErr) {
                console.error("Error conectando Firebase Auth:", authErr);
                showToast(formatFirebaseAuthError(authErr), "danger");
            } finally {
                dom.btnFirebaseInlineSignin.disabled = false;
            }
        });
    }

    if (dom.btnFirebaseSignout) {
        dom.btnFirebaseSignout.addEventListener('click', async () => {
            if (firebaseAuth && firebaseAuth.currentUser) {
                await firebaseAuth.signOut();
                detachAdminFirestoreListeners();
                updateFirebaseAuthUI(null);
                showToast("Sesión de Firebase Auth cerrada.", "info");
            }
        });
    }
    
    if (dom.btnToggleAllLoans) {
        dom.btnToggleAllLoans.addEventListener('click', () => {
            toggleAllLoansExpansion();
        });
    }
    
    if (dom.btnSyncInventoryStock) {
        dom.btnSyncInventoryStock.addEventListener('click', () => {
            recalculateAndSyncStock();
        });
    }
    
    if (dom.btnExportExcel) {
        dom.btnExportExcel.addEventListener('click', () => {
            exportLoansToExcel();
        });
    }

    if (dom.btnManualBackupSheet) {
        dom.btnManualBackupSheet.addEventListener('click', () => {
            backupFirestoreToGoogleSheets();
        });
    }

    [dom.btnReorderSheet, dom.btnReorderSheetLoans].forEach(btn => {
        if (btn) {
            btn.addEventListener('click', () => {
                triggerReorderGoogleSheet();
            });
        }
    });

    if (dom.btnTriggerBackupNow) {
        dom.btnTriggerBackupNow.addEventListener('click', () => {
            backupFirestoreToGoogleSheets();
        });
    }

    if (dom.selectBackendMode) {
        dom.selectBackendMode.value = CONFIG.backendMode || 'sheets';
        dom.selectBackendMode.addEventListener('change', (e) => {
            const mode = e.target.value;
            CONFIG.backendMode = mode;
            localStorage.setItem('audiolend_backend_mode', mode);
            if (mode === 'firebase') {
                const ok = initFirebaseService();
                if (ok) {
                    showToast("Cambiado a modo Firebase Firestore en tiempo real", "success");
                } else {
                    showToast("Modo Firebase seleccionado. Ingresa las credenciales abajo para conectar.", "info");
                }
            } else {
                if (firestoreUnsubscribers) {
                    firestoreUnsubscribers.forEach(fn => { try { fn(); } catch(err){} });
                    firestoreUnsubscribers = [];
                }
                detachAdminFirestoreListeners();
                updateFirebaseBadge('pending', 'Inactivo (Modo Sheets)');
                loadData(true);
                showToast("Cambiado a modo Google Sheets tradicional", "info");
            }
        });
    }

    if (dom.firebaseConfigInput && CONFIG.firebaseConfig) {
        dom.firebaseConfigInput.value = JSON.stringify(CONFIG.firebaseConfig, null, 2);
    }

    if (dom.btnSaveFirebaseConfig) {
        dom.btnSaveFirebaseConfig.addEventListener('click', () => {
            try {
                const val = dom.firebaseConfigInput ? dom.firebaseConfigInput.value : '';
                const parsed = parseFirebaseConfigInput(val);
                if (!parsed.projectId) {
                    showToast("La configuración debe incluir al menos el 'projectId'.", "danger");
                    return;
                }
                CONFIG.firebaseConfig = parsed;
                localStorage.setItem('audiolend_firebase_config', JSON.stringify(parsed));
                showToast("Configuración de Firebase guardada con éxito.", "success");
                initFirebaseService();
            } catch (err) {
                showToast(`Error de configuración: ${err.message}`, "danger");
            }
        });
    }

    if (dom.btnTestFirebase) {
        dom.btnTestFirebase.addEventListener('click', () => {
            testFirebaseConnection();
        });
    }

    if (dom.btnSeedFirebase) {
        dom.btnSeedFirebase.addEventListener('click', async () => {
            if (!isFirebaseAdminAuthenticated()) {
                showToast("Primero inicia sesión en 'Autenticación Segura de Administrador (Firebase Auth)' abajo en esta misma pantalla.", "warning");
                return;
            }
            if (!confirm(`¿Deseas descargar los datos más recientes de la Bóveda de Google Sheets y sincronizarlos a Firebase Firestore? Esto actualizará todos los equipos, alumnos y préstamos históricos hasta hoy.`)) {
                return;
            }
            // Pausar escuchadores de Firestore mientras descargamos de Sheets para que un snapshot vacío no pise la descarga
            isSeedingInProgress = true;
            try {
                showToast("Descargando datos frescos desde Google Sheets...", "info");
                await loadData(true, true, true);
            } finally {
                isSeedingInProgress = false;
            }
            await seedCurrentDataToFirebase(false, true);
        });
    }
    
    if (dom.chartPopularCategory) {
        dom.chartPopularCategory.addEventListener('change', () => {
            updateCharts();
        });
    }
    
    dom.btnSaveSettings.addEventListener('click', () => {
        const url = dom.scriptUrlInput.value.trim();
        if (url) {
            if (url.includes('/edit')) {
                showToast("Error: Has copiado la URL de edición del script. Debes usar la URL de implementación que termina en '/exec'.", "danger");
                return;
            }
            if (!url.includes('/macros/s/') || (!url.includes('/exec') && !url.includes('/dev'))) {
                showToast("Advertencia: Asegúrate de que la URL corresponda a la Web App y termine en '/exec'.", "warning");
            }
        }
        CONFIG.scriptUrl = url;
        localStorage.setItem('audiolend_script_url', url);
        
        const sheetUrl = dom.sheetUrlInput ? dom.sheetUrlInput.value.trim() : '';
        if (sheetUrl) {
            CONFIG.sheetUrl = sheetUrl;
            localStorage.setItem('audiolend_sheet_url', sheetUrl);
        } else {
            localStorage.removeItem('audiolend_sheet_url');
            CONFIG.sheetUrl = 'https://docs.google.com/spreadsheets/d/1_YOUR_SHEET_ID/edit';
        }
        
        showToast("Configuración guardada", "success");
        if (url) setDemoMode(false);
    });
    
    const btnRunDiagnostics = document.getElementById('btn-run-diagnostics');
    const diagnosticsResult = document.getElementById('diagnostics-result');
    if (btnRunDiagnostics && diagnosticsResult) {
        btnRunDiagnostics.addEventListener('click', async () => {
            diagnosticsResult.style.display = "block";
            diagnosticsResult.textContent = "Ejecutando diagnóstico... Por favor espera.";
            
            if (CONFIG.demoMode) {
                diagnosticsResult.textContent = "Modo Demo Activo.\n\nPara ejecutar el diagnóstico, ingresa tu URL de Google Apps Script y desactiva el switch de Modo Demo.";
                return;
            }
            
            try {
                const response = await fetchWithRetry(`${CONFIG.scriptUrl}?action=getInitData&fresh=1&_t=${Date.now()}`, { cache: 'no-store' }, 1, 1000, 15000);
                const data = await response.json();
                
                if (data.status === "error") {
                    diagnosticsResult.textContent = `Error del Servidor:\n${data.message}`;
                    return;
                }
                
                if (data.debugInfo) {
                    const info = data.debugInfo;
                    let text = `Columnas detectadas en 'Inventario':\n${JSON.stringify(info.detectedHeaders, null, 2)}\n\n`;
                    text += `Índices detectados:\n`;
                    text += `- Categoría: ${info.indices.categoryIdx !== -1 ? 'OK (col ' + (info.indices.categoryIdx + 1) + ')' : 'No encontrado (-1)'}\n`;
                    text += `- Nombre (Equipo): ${info.indices.nameIdx !== -1 ? 'OK (col ' + (info.indices.nameIdx + 1) + ')' : 'No encontrado (-1)'}\n`;
                    text += `- Cantidad Total: ${info.indices.totalIdx !== -1 ? 'OK (col ' + (info.indices.totalIdx + 1) + ')' : 'No encontrado (-1)'}\n`;
                    text += `- Disponible: ${info.indices.availableIdx !== -1 ? 'OK (col ' + (info.indices.availableIdx + 1) + ')' : 'No encontrado (-1)'}\n`;
                    text += `- Códigos: ${info.indices.codesIdx !== -1 ? 'OK (col ' + (info.indices.codesIdx + 1) + ')' : 'No encontrado (-1)'}\n`;
                    text += `- Imagen: ${info.indices.imageIdx !== -1 ? 'OK (col ' + (info.indices.imageIdx + 1) + ')' : 'No encontrado (-1)'}\n`;
                    text += `- Descripción: ${info.indices.descriptionIdx !== -1 ? 'OK (col ' + (info.indices.descriptionIdx + 1) + ')' : 'No encontrado (-1)'}\n\n`;
                    
                    if (info.sampleRows && info.sampleRows.length > 0) {
                        text += `📦 Estado actual de equipos en la planilla Google Sheets:\n`;
                        info.sampleRows.forEach(sr => {
                            const icon = sr.disponible > 0 ? "✅" : "❌ (SIN STOCK DISPONIBLE)";
                            text += `• Fila ${sr.row}: ${sr.name} | Total: ${sr.total} | Disponible: ${sr.disponible} ${icon}\n`;
                        });
                        text += `\n`;
                    }
                    
                    if (info.indices.availableIdx === -1) {
                        text += `⚠️ ATENCIÓN: No se encuentra la columna 'Disponible' en la hoja 'Inventario'. Agrega una columna llamada 'Disponible' en la fila 1 de tu Google Sheets.\n\n`;
                    } else if (info.sampleRows && info.sampleRows.some(sr => sr.disponible <= 0)) {
                        text += `ℹ️ NOTA DE STOCK: Uno o más equipos tienen '0' en la columna 'Disponible' de Google Sheets. Si deseas que los alumnos puedan solicitarlos, abre tu Google Sheet y escribe la cantidad disponible (ej: 1, 2, etc.) en esa columna.\n\n`;
                    }
                    
                    if (info.indices.imageIdx === -1 || info.indices.descriptionIdx === -1) {
                        text += `⚠️ ATENCIÓN: El script no está encontrando las columnas de Imagen o Descripción. Asegúrate de agregarlas en la fila 1 de la pestaña 'Inventario' de tu Google Sheets con los nombres recomendados (Imagen, Descripción) y publicar una 'Nueva versión' del código en Apps Script.`;
                    } else {
                        text += `✅ TODO CORRECTO: Las columnas e índices han sido detectados correctamente.`;
                    }
                    diagnosticsResult.textContent = text;
                } else {
                    diagnosticsResult.textContent = `Conectado, pero el script no retornó la información de diagnóstico.\nEsto confirma que el script web en Google Sheets no tiene la última versión del código. Realiza un despliegue de "Nueva versión" en Apps Script.`;
                }
            } catch (e) {
                diagnosticsResult.textContent = `Error de conexión:\n${e.message || e}\n\nVerifica que la URL del script sea la correcta y que esté configurada para permitir accesos externos (CORS).`;
            }
        });
    }
    
    dom.btnCloseScanner.addEventListener('click', () => {
        stopScanner();
    });
    
    if (dom.btnCloseSuccess) {
        dom.btnCloseSuccess.addEventListener('click', () => {
            dom.successModal.classList.add('hidden');
            resetCheckoutFlow();
        });
    }
}

function showSection(sectionId) {
    dom.tabContents.forEach(content => {
        if (content.id === sectionId) content.classList.add('active');
        else content.classList.remove('active');
    });
    
    if (sectionId === 'section-admin') {
        if (appState.isAdminLoggedIn) {
            dom.adminLoginContainer.classList.add('hidden');
            dom.adminDashboardContainer.classList.remove('hidden');
            document.querySelector(`.admin-subnav-btn[data-admin-target="${appState.activeAdminSubtab}"]`).click();
        } else {
            dom.adminLoginContainer.classList.remove('hidden');
            dom.adminDashboardContainer.classList.add('hidden');
        }
    }
}

// ==========================================
// SELECCIÓN DE EQUIPOS
// ==========================================

function renderLoansModule() {
    // 1. Contar equipos por categoría normalizada para descartar categorías vacías
    const categoryItemCount = {};
    appState.inventory.forEach(item => {
        const cat = cleanCategoryName(item.category);
        if (cat) {
            categoryItemCount[cat] = (categoryItemCount[cat] || 0) + 1;
        }
    });

    const rawCandidates = [
        ...(appState.categories || []),
        ...appState.inventory.map(i => i.category)
    ].map(cleanCategoryName).filter(Boolean);

    // 2. Desduplicar preservando formato canónico y descartando categorías que no tengan equipos registrados
    const uniqueCategories = [];
    const seenNorm = new Set();
    rawCandidates.forEach(cat => {
        const norm = cat.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
        if (!seenNorm.has(norm) && norm !== "") {
            const count = categoryItemCount[cat] || 0;
            // Solo incluir si tiene equipos en inventario (o si el inventario general está vacío)
            if (count > 0 || appState.inventory.length === 0) {
                seenNorm.add(norm);
                uniqueCategories.push(cat);
            }
        }
    });

    // 3. Reordenar: Cámaras SIEMPRE de primera pestaña
    const camIdx = uniqueCategories.findIndex(c => 
        c.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim() === "camaras"
    );
    if (camIdx > 0) {
        const [camCat] = uniqueCategories.splice(camIdx, 1);
        uniqueCategories.unshift(camCat);
    }

    const categories = uniqueCategories.length > 0 ? uniqueCategories : ["Cámaras", "Trípodes", "Audio", "Luces"];

    // 4. Asegurar selección de categoría: si la actual no existe o no tiene equipos, seleccionar la primera (Cámaras)
    const currentNorm = (appState.selectedCategory || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
    const matchedCategory = categories.find(c => 
        c.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim() === currentNorm
    );

    if (matchedCategory) {
        appState.selectedCategory = matchedCategory;
    } else {
        appState.selectedCategory = categories[0];
    }

    dom.categoryTabs.innerHTML = '';
    categories.forEach(cat => {
        const li = document.createElement('li');
        const btn = document.createElement('button');
        btn.className = `category-tab-btn ${cat === appState.selectedCategory ? 'active' : ''}`;
        btn.textContent = cat;
        btn.addEventListener('click', () => {
            appState.selectedCategory = cat;
            document.querySelectorAll('.category-tab-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            renderEquipmentGrid();
        });
        li.appendChild(btn);
        dom.categoryTabs.appendChild(li);
    });

    renderEquipmentGrid();
    renderCart();
}

function renderEquipmentGrid() {
    dom.equipmentGrid.innerHTML = '';
    const selNorm = (appState.selectedCategory || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
    
    const filtered = appState.inventory.filter(item => {
        const itemCat = cleanCategoryName(item.category);
        const itemNorm = itemCat.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
        return itemNorm === selNorm || item.category === appState.selectedCategory;
    });

    if (filtered.length === 0) {
        dom.equipmentGrid.innerHTML = '<div class="empty-state"><p>No hay equipos registrados en esta categoría.</p></div>';
        return;
    }
    
    filtered.forEach(item => {
        const isSelected = appState.cart.some(cartItem => cartItem.id === item.id);
        const card = document.createElement('div');
        card.className = `equipment-item-card ${isSelected ? 'selected' : ''}`;
        
        let iconName = 'package';
        const catNorm = (item.category || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        if (catNorm.includes('camara') || catNorm.includes('foto')) iconName = 'camera';
        else if (catNorm.includes('tripode') || catNorm.includes('video') || catNorm.includes('estabiliz')) iconName = 'video';
        else if (catNorm.includes('audio') || catNorm.includes('micro') || catNorm.includes('sonido') || catNorm.includes('boom')) iconName = 'mic';
        else if (catNorm.includes('luz') || catNorm.includes('luces') || catNorm.includes('iluminac') || catNorm.includes('foco') || catNorm.includes('led')) iconName = 'sun';
        else if (catNorm.includes('lente') || catNorm.includes('optica') || catNorm.includes('objetivo')) iconName = 'aperture';
        else if (catNorm.includes('dron')) iconName = 'navigation';
        else if (catNorm.includes('bater') || catNorm.includes('carga') || catNorm.includes('pila')) iconName = 'battery-charging';
        else if (catNorm.includes('cable') || catNorm.includes('conector') || catNorm.includes('adaptador')) iconName = 'cable';
        else if (catNorm.includes('comput') || catNorm.includes('pantalla') || catNorm.includes('monitor') || catNorm.includes('notebook') || catNorm.includes('laptop')) iconName = 'monitor';
        else if (catNorm.includes('accesorio') || catNorm.includes('bolso') || catNorm.includes('mochila') || catNorm.includes('maleta')) iconName = 'briefcase';
        else iconName = 'box';
        
        const isAvailable = item.available > 0;
        const imgStyle = isAvailable ? 'width:100%; height:100%; object-fit:contain; transition: var(--transition-smooth);' : 'width:100%; height:100%; object-fit:contain; filter: grayscale(100%); opacity: 0.6; transition: var(--transition-smooth);';
        
        const mediaHtml = item.image
            ? `<div class="item-image-wrapper" style="width:100%; height:120px; overflow:hidden; border-radius:var(--border-radius-sm); margin-bottom:8px; display:flex; align-items:center; justify-content:center; background:#ffffff; border:none;">
                   <img src="${item.image}" alt="${item.name}" style="${imgStyle}">
               </div>`
            : `<div class="item-icon-wrapper" style="margin-bottom:8px;${isAvailable ? '' : ' filter: grayscale(100%); opacity: 0.5;'}">
                   <i data-lucide="${iconName}"></i>
               </div>`;
        
        card.innerHTML = `
            <div class="item-card-header" style="position:relative; display:block; width:100%;">
                ${mediaHtml}
                <span class="item-status-badge ${isAvailable ? 'available' : 'out-of-stock'}" style="position:absolute; top:8px; right:8px; z-index:2;">
                    ${isAvailable ? `${item.available} disp.` : 'Agotado'}
                </span>
            </div>
            <div class="item-card-body" style="margin-top:6px;">
                <h4 style="font-size:0.9rem; font-weight:700; margin:0 0 4px 0; line-height:1.2;">${item.name}</h4>
                ${item.description 
                    ? `<p class="item-card-desc" style="font-size:0.75rem; color:var(--text-secondary); margin:4px 0 0 0; line-height:1.3; overflow:hidden; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical;">${item.description}</p>`
                    : `<p style="font-size:0.75rem; color:var(--text-secondary); margin:4px 0 0 0;">Categoría: ${item.category}</p>`}
            </div>
        `;
        
        card.addEventListener('click', () => {
            if (!isAvailable && !isSelected) {
                showToast("Sin stock disponible en este momento.", "warning");
                return;
            }
            toggleCartItem(item);
        });
        
        dom.equipmentGrid.appendChild(card);
    });
    
    lucide.createIcons();
}

function toggleCartItem(item) {
    const index = appState.cart.findIndex(cartItem => cartItem.id === item.id);
    if (index > -1) {
        appState.cart.splice(index, 1);
        showToast(`${item.name} eliminado de la selección`, "info");
    } else {
        appState.cart.push(item);
        showToast(`${item.name} seleccionado`, "success");
    }
    renderEquipmentGrid();
    renderCart();
}

function renderCart() {
    dom.selectedItems.innerHTML = '';
    
    if (appState.cart.length === 0) {
        dom.selectedItems.innerHTML = `
            <div class="empty-state">
                <i data-lucide="plus-circle"></i>
                <p>No has seleccionado ningún equipo.</p>
            </div>
        `;
        dom.inventoryCodesGroup.classList.add('hidden');
        dom.btnConfirmLoan.disabled = true;
        lucide.createIcons();
        return;
    }
    
    appState.cart.forEach(item => {
        const row = document.createElement('div');
        row.className = 'selected-item-row';
        row.innerHTML = `
            <div class="selected-item-info">
                <h5>${item.name}</h5>
                <span>${item.category}</span>
            </div>
            <button class="btn-remove-item" data-id="${item.id}">
                <i data-lucide="trash-2"></i>
            </button>
        `;
        
        row.querySelector('.btn-remove-item').addEventListener('click', (e) => {
            e.stopPropagation();
            toggleCartItem(item);
        });
        
        dom.selectedItems.appendChild(row);
    });
    
    lucide.createIcons();
    renderInventoryCodeInputs();
}

// ==========================================
// VALIDACIÓN Y SOLICITUD (EMAIL 1/3)
// ==========================================

function verifyStudent() {
    const rawRut = dom.studentRut.value.trim();
    if (!rawRut) {
        showToast("Ingresa el RUT del alumno.", "warning");
        return;
    }
    
    const formattedRut = formatRut(rawRut);
    dom.studentRut.value = formattedRut;
    
    const cleanSearch = cleanRut(formattedRut);
    const localStudent = appState.students.find(s => cleanRut(s.rut) === cleanSearch);
    if (localStudent) {
        processStudentVerificationResult(localStudent);
        return;
    }
    
    if (CONFIG.demoMode) {
        showToast("Estudiante no registrado en la carrera de Periodismo.", "danger");
        resetStudentValidation();
    } else if (CONFIG.backendMode === 'firebase' && firestoreDb) {
        // Búsqueda privada de un único documento por RUT exacto (no expone el padrón completo)
        executeVerifyStudentFirebase(formattedRut, cleanSearch);
    } else {
        // Fallback a Google Sheets en caso de que el alumno haya sido agregado recientemente
        executeVerifyStudentApi(formattedRut);
    }
}

async function executeVerifyStudentFirebase(formattedRut, cleanSearch) {
    if (dom.btnVerifyStudent) dom.btnVerifyStudent.disabled = true;
    try {
        const lowerRut = (cleanSearch || '').toLowerCase();
        let docSnap = await firestoreDb.collection('students').doc(lowerRut).get();
        if (!docSnap.exists && cleanSearch !== lowerRut) {
            docSnap = await firestoreDb.collection('students').doc(cleanSearch).get();
        }
        if (docSnap.exists) {
            const studentData = docSnap.data();
            processStudentVerificationResult(studentData);
        } else {
            // Si no existe en Firestore y hay scriptUrl configurada, comprobar respaldo en Sheets
            if (CONFIG.scriptUrl) {
                executeVerifyStudentApi(formattedRut);
            } else {
                showToast("Estudiante no registrado en la carrera de Periodismo.", "danger");
                resetStudentValidation();
            }
        }
    } catch (e) {
        console.warn("Error al verificar RUT en Firestore:", e);
        if (CONFIG.scriptUrl) {
            executeVerifyStudentApi(formattedRut);
        } else {
            showToast("No se pudo verificar el RUT en Firebase.", "danger");
            resetStudentValidation();
        }
    } finally {
        if (dom.btnVerifyStudent) dom.btnVerifyStudent.disabled = false;
    }
}

async function executeVerifyStudentApi(rut) {
    showToast("Verificando estudiante en Google Sheets...", "info");
    dom.btnVerifyStudent.disabled = true;
    try {
        const response = await fetchWithRetry(`${CONFIG.scriptUrl}?action=checkStudent&rut=${encodeURIComponent(rut)}`, {}, 1, 800, 8000);
        const data = await response.json();
        
        if (data.status === "success" && data.student) {
            if (!appState.students.some(s => cleanRut(s.rut) === cleanRut(data.student.rut))) {
                appState.students.push(data.student);
                saveCurrentStateToOfflineCache();
            }
            processStudentVerificationResult(data.student);
        } else {
            showToast(data.message || "RUT no registrado.", "danger");
            resetStudentValidation();
        }
    } catch (e) {
        console.error("Error al verificar estudiante:", e);
        showToast("Error de conexión al verificar RUT con Google Sheets.", "danger");
        resetStudentValidation();
    } finally {
        dom.btnVerifyStudent.disabled = false;
    }
}

function getDaysOverdue(loan) {
    if (loan.status !== "Retirado" || !loan.progDevolucion) return 0;
    
    const dueDate = parseDateString(loan.progDevolucion);
    if (!dueDate) return 0;
    
    // Current date (midnight to be fair)
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    dueDate.setHours(0, 0, 0, 0);
    
    const diffTime = today - dueDate;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays > 0 ? diffDays : 0;
}

function checkStudentOverdueLoans(studentRut) {
    if (!studentRut) return [];
    const cleanSearch = studentRut.replace(/[^0-9kK]/g, '').toLowerCase();
    
    const studentLoans = appState.loans.filter(l => l.rut.replace(/[^0-9kK]/g, '').toLowerCase() === cleanSearch);
    const overdueLoans = [];
    
    studentLoans.forEach(loan => {
        const days = getDaysOverdue(loan);
        if (days > 0) {
            overdueLoans.push({ loan, days });
        }
    });
    
    return overdueLoans;
}

function processStudentVerificationResult(student) {
    appState.validatedStudent = student;
    dom.studentInfoBox.classList.remove('hidden');
    
    // Verificar si el alumno tiene préstamos atrasados activos
    const overdue = checkStudentOverdueLoans(student.rut);
    if (overdue.length > 0) {
        student.status = "Bloqueado";
        const listMsg = overdue.map(o => `${o.loan.item} (Debió entregarse el ${formatDisplayDate(o.loan.progDevolucion).split(' ')[0]}, ${o.days} días de atraso)`).join(', ');
        student.debt = `Bloqueo Automático: Préstamo atrasado de ${listMsg}`;
    }
    
    // Unir nombre y apellido para mostrar
    const fullName = student.name + " " + (student.lastname || "");
    dom.displayStudentName.textContent = fullName;
    dom.displayStudentEmail.textContent = student.email;
    dom.displayStudentCareer.textContent = "Fono: " + (student.fono || "-");
    
    // En las columnas UFRO, si Observaciones (debt) no está vacío, el alumno está bloqueado
    if (student.status === "Bloqueado" || (student.debt && student.debt.trim() !== "")) {
        student.status = "Bloqueado"; // Forzar estado si tiene observación
        dom.studentStatusBadge.className = "student-status-badge blocked";
        dom.studentStatusText.textContent = "Bloqueado";
        dom.studentDebtWarning.classList.remove('hidden');
        dom.displayStudentDebt.textContent = student.debt || "Posee observaciones de deuda activas.";
        dom.loanDetailsGroup.classList.add('hidden');
        dom.btnConfirmLoan.disabled = true;
        showToast("Estudiante bloqueado. Proceso de solicitud congelado.", "danger");
    } else {
        dom.studentStatusBadge.className = "student-status-badge success";
        dom.studentStatusText.textContent = "Estudiante Regular";
        dom.studentDebtWarning.classList.add('hidden');
        dom.loanDetailsGroup.classList.remove('hidden');
        showToast("Estudiante regular validado.", "success");
        checkCheckoutValidity();
    }
    
    lucide.createIcons();
}

function resetStudentValidation() {
    appState.validatedStudent = null;
    dom.studentInfoBox.classList.add('hidden');
    dom.loanDetailsGroup.classList.add('hidden');
    dom.loanDateOut.value = '';
    dom.loanDateIn.value = '';
    dom.loanSubject.value = '';
    dom.btnConfirmLoan.disabled = true;
}

function resetCheckoutFlow() {
    appState.cart = [];
    appState.validatedStudent = null;
    dom.studentRut.value = '';
    dom.studentInfoBox.classList.add('hidden');
    dom.loanDetailsGroup.classList.add('hidden');
    dom.loanDateOut.value = '';
    dom.loanDateIn.value = '';
    dom.loanSubject.value = '';
    renderLoansModule();
}

function showSuccessModal(details) {
    if (dom.successLoanSummary) {
        const itemsHtml = details.items.map(it => `<li>${it.name}</li>`).join('');
        dom.successLoanSummary.innerHTML = `
            <div><strong>ID Préstamo:</strong> <span style="color:var(--primary); font-weight:700;">${details.id}</span></div>
            <div><strong>Alumno:</strong> ${details.student}</div>
            <div><strong>E-mail:</strong> ${details.email}</div>
            <div style="margin-top: 4px;">
                <strong>Equipos Solicitados:</strong>
                <ul style="margin-left: 16px; margin-top: 2px; list-style-type: disc;">
                    ${itemsHtml}
                </ul>
            </div>
            <div style="margin-top: 4px; display:flex; flex-wrap:wrap; gap:8px; justify-content:space-between; font-size:0.75rem; border-top:1px solid #e2e8f0; padding-top:8px; color:var(--text-secondary);">
                <span><strong>Retiro Programado:</strong><br>${formatDisplayDate(details.progRetiro)}</span>
                <span style="text-align:right; min-width:120px;"><strong>Devolución Programada:</strong><br>${formatDisplayDate(details.progDevolucion)}</span>
            </div>
        `;
    }
    
    if (dom.successModal) {
        dom.successModal.classList.remove('hidden');
    }
    lucide.createIcons();
}

function renderInventoryCodeInputs() {
    dom.inventoryInputsList.innerHTML = '';
    dom.inventoryCodesGroup.classList.add('hidden');
    checkCheckoutValidity();
}

function checkCheckoutValidity() {
    if (appState.cart.length > 0 && appState.validatedStudent && appState.validatedStudent.status === "Activo") {
        dom.btnConfirmLoan.disabled = false;
    } else {
        dom.btnConfirmLoan.disabled = true;
    }
}

async function processLoanCheckout() {
    if (dom.btnConfirmLoan.disabled) return;
    
    const dateOut = dom.loanDateOut.value;
    const dateIn = dom.loanDateIn.value;
    const subject = dom.loanSubject.value;
    
    if (!dateOut || !dateIn || !subject) {
        showToast("Por favor completa las fechas y selecciona la asignatura.", "warning");
        return;
    }
    
    const partsOut = dateOut.split('-').map(Number);
    const partsIn = dateIn.split('-').map(Number);
    const dateOutObj = new Date(partsOut[0], partsOut[1] - 1, partsOut[2]);
    const dateInObj = new Date(partsIn[0], partsIn[1] - 1, partsIn[2]);
    
    // Validar que la fecha de retiro sea hoy o hasta 2 días de antelación
    const t = new Date();
    const todayZero = new Date(t.getFullYear(), t.getMonth(), t.getDate());
    const maxAdvanceZero = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 2);
    
    if (dateOutObj < todayZero) {
        showToast("No puedes seleccionar una fecha de retiro anterior a hoy.", "warning");
        return;
    }
    if (dateOutObj > maxAdvanceZero) {
        showToast("No se pueden solicitar equipos con más de 2 días de antelación.", "warning");
        return;
    }
    
    if (dateInObj < dateOutObj) {
        showToast("La fecha de devolución no puede ser anterior a la de retiro.", "warning");
        return;
    }
    
    // Validar duración máxima de 4 días
    const diffTime = dateInObj - dateOutObj;
    const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
    if (diffDays > 4) {
        showToast("El período de préstamo no puede ser superior a 4 días.", "warning");
        return;
    }
    
    const loanItems = appState.cart.map(item => {
        return {
            itemId: item.id,
            name: item.name,
            category: item.category,
            code: "Pte. Entrega"
        };
    });
    
    dom.btnConfirmLoan.disabled = true;
    
    const formattedDateOut = dateOut.replace('T', ' ');
    const formattedDateIn = dateIn.replace('T', ' ');
    
    if (CONFIG.demoMode) {
        const dateStr = getNowFormatted();
        const studentFullName = appState.validatedStudent.name + " " + (appState.validatedStudent.lastname || "");
        
        let nextIdNumber = 1006;
        if (appState.loans.length > 0) {
            const lastIds = appState.loans.map(l => {
                const numMatch = l.id.match(/\d+/);
                return numMatch ? parseInt(numMatch[0]) : 1000;
            });
            nextIdNumber = Math.max(...lastIds) + 1;
        }
        const loanId = "L-" + nextIdNumber;
        
        loanItems.forEach(loanItem => {
            // Crea el préstamo con estado "Solicitado"
            appState.loans.push({
                id: loanId,
                rut: appState.validatedStudent.rut,
                name: studentFullName,
                email: appState.validatedStudent.email,
                item: loanItem.name,
                code: loanItem.code,
                dateOut: dateStr,
                dateIn: "",
                status: "Solicitado",
                progRetiro: formattedDateOut,
                progDevolucion: formattedDateIn,
                subject: subject
            });
            
            const invItem = appState.inventory.find(i => i.id === loanItem.itemId);
            if (invItem && invItem.available > 0) {
                invItem.available--;
            }
        });
        
        saveDemoState();
        
        // Simulación Email 1 (Solicitud agrupada)
        console.log(`[SIMULACIÓN GMAIL 1/3] Enviando Comprobante de Solicitud de Préstamo a ${appState.validatedStudent.email}:`, {
            alumno: studentFullName,
            equipos: loanItems.map(i => `${i.name} [${i.code}]`),
            fechaSolicitud: dateStr,
            progRetiro: formattedDateOut,
            progDevolucion: formattedDateIn,
            subject: subject
        });
        
        showToast(`Solicitud recibida. Comprobante enviado a ${appState.validatedStudent.email}`, "success");
        showSuccessModal({
            id: loanId,
            student: studentFullName,
            email: appState.validatedStudent.email,
            items: loanItems,
            progRetiro: formattedDateOut,
            progDevolucion: formattedDateIn
        });
        loadData();
    } else if (CONFIG.backendMode === 'firebase' && firestoreDb) {
        executeCheckoutFirebase(loanItems, formattedDateOut, formattedDateIn, subject);
    } else {
        executeCheckoutApi(loanItems, formattedDateOut, formattedDateIn, subject);
    }
}

async function executeCheckoutApi(loanItems, progRetiro, progDevolucion, subject) {
    if (isSubmittingCheckout) return;
    if (!CONFIG.scriptUrl) {
        showToast("No hay servidor configurado para registrar la solicitud.", "danger");
        return;
    }
    if (!navigator.onLine) {
        showToast("Sin conexión a internet. Conéctate a Wi-Fi o datos móviles e intenta enviar nuevamente.", "warning");
        return;
    }

    isSubmittingCheckout = true;
    if (dom.btnConfirmLoan) {
        dom.btnConfirmLoan.disabled = true;
        dom.btnConfirmLoan.innerHTML = '<i data-lucide="loader" class="spin"></i> Enviando solicitud...';
        if (window.lucide) lucide.createIcons();
    }

    const dateStr = getNowFormatted();
    const studentFullName = appState.validatedStudent.name + " " + (appState.validatedStudent.lastname || "");
    const studentEmail = appState.validatedStudent.email;
    const studentRut = appState.validatedStudent.rut;

    // Request ID determinista en ventana de 3 minutos para evitar duplicados aunque haya reintento
    const sortedNames = loanItems.map(i => (i.name || '').trim().toLowerCase()).sort().join('|');
    const timeBucket = Math.floor(Date.now() / 180000);
    const requestId = `req_${cleanRut(studentRut)}_${timeBucket}_${sortedNames.length}_${progRetiro.replace(/\s+/g, '')}`;

    const payload = {
        requestId: requestId,
        student: { rut: studentRut, name: studentFullName, email: studentEmail },
        items: loanItems,
        timestamp: dateStr,
        progRetiro: progRetiro,
        progDevolucion: progDevolucion,
        subject: subject
    };

    try {
        let data = null;
        // Hasta 2 intentos automáticos si el servidor responde "Servidor ocupado" (contención de lock en Apps Script)
        for (let attempt = 0; attempt < 2; attempt++) {
            const response = await fetchWithTimeout(`${CONFIG.scriptUrl}?action=createLoan`, {
                method: 'POST',
                mode: 'cors',
                headers: { 'Content-Type': 'text/plain' },
                body: JSON.stringify(payload)
            }, 30000);
            data = await response.json();
            if (data.status === "success") break;
            if (data.message && data.message.toLowerCase().includes("ocupado") && attempt === 0) {
                await new Promise(r => setTimeout(r, 1800));
                continue;
            }
            break;
        }

        if (!data || data.status !== "success") {
            throw new Error((data && data.message) ? data.message : "No se pudo confirmar la solicitud en el servidor.");
        }

        const confirmedLoanId = data.loanId || ("L-" + Date.now().toString().slice(-4));

        // Actualizar estado local con el ID real confirmado por el servidor
        loanItems.forEach(loanItem => {
            appState.loans.push({
                id: confirmedLoanId,
                rut: studentRut,
                name: studentFullName,
                email: studentEmail,
                item: loanItem.name,
                code: loanItem.code || "Pte. Entrega",
                dateOut: dateStr,
                dateDeliver: "",
                dateIn: "",
                status: "Solicitado",
                progRetiro: progRetiro,
                progDevolucion: progDevolucion,
                subject: subject,
                obs: "",
                obsReturn: "",
                daysOverdue: 0
            });

            const invItem = appState.inventory.find(i => (i.id && i.id === loanItem.itemId) || (i.name && i.name.toLowerCase().trim() === loanItem.name.toLowerCase().trim()));
            if (invItem && invItem.available > 0) {
                invItem.available--;
            }
        });

        saveCurrentStateToOfflineCache();
        renderLoansModule();
        if (appState.isAdminLoggedIn) {
            updateAdminDashboard();
            renderAdminLoans(appState.activeAdminLoanFilter);
        }

        showToast("¡Solicitud registrada y confirmada con éxito!", "success");
        showSuccessModal({
            id: confirmedLoanId,
            student: studentFullName,
            email: studentEmail,
            items: loanItems,
            progRetiro: progRetiro,
            progDevolucion: progDevolucion
        });
        resetCheckoutFlow();
    } catch (err) {
        console.error("[AVP] Error al confirmar solicitud:", err);
        showToast(`No se pudo enviar la solicitud: ${err.message || "Error de conexión"}. Intenta nuevamente sin cerrar esta pantalla.`, "danger");
    } finally {
        isSubmittingCheckout = false;
        if (dom.btnConfirmLoan) {
            dom.btnConfirmLoan.disabled = false;
            dom.btnConfirmLoan.innerHTML = '<i data-lucide="send"></i> Enviar Solicitud de Préstamo';
            if (window.lucide) lucide.createIcons();
        }
    }
}

// ==========================================
// ENTREGA FÍSICA Y CAMBIO A RETIRADO (EMAIL 2/3)
// ==========================================

function openDeliveryModal(loanId) {
    appState.currentDeliveryLoanId = loanId;
    if (dom.deliveryGlobalObs) {
        dom.deliveryGlobalObs.value = '';
    }
    
    const loanItems = appState.loans.filter(l => l.id === loanId && l.status === "Solicitado");
    if (loanItems.length === 0) {
        showToast("No hay equipos pendientes de entrega para esta solicitud.", "warning");
        return;
    }
    
    appState.tempDeliveryItems = loanItems.map(item => ({ ...item, isNew: false, isCancelled: false }));
    renderDeliveryModalInputs();
    
    dom.deliveryModal.classList.remove('hidden');
}

function saveCurrentDeliveryModalInputs() {
    if (!appState.tempDeliveryItems) return;
    appState.tempDeliveryItems.forEach((loanItem, index) => {
        if (loanItem.isCancelled) return;
        const select = document.getElementById(`delivery-code-select-${index}`);
        const input = document.getElementById(`delivery-code-input-${index}`);
        if (select && input) {
            loanItem.assignedCode = input.value.trim().toUpperCase();
            loanItem.isCustomCode = (select.value === 'custom');
        }
    });
}

function renderDeliveryModalInputs() {
    const loanId = appState.currentDeliveryLoanId;
    dom.deliveryInputsContainer.innerHTML = '';
    
    const allCancelled = appState.tempDeliveryItems.length > 0 && appState.tempDeliveryItems.every(item => item.isCancelled);
    if (dom.btnConfirmDelivery) {
        if (allCancelled) {
            dom.btnConfirmDelivery.className = "btn btn-danger";
            dom.btnConfirmDelivery.style.flex = "2";
            dom.btnConfirmDelivery.style.marginTop = "0";
            dom.btnConfirmDelivery.innerHTML = '<i data-lucide="x-circle"></i> Confirmar Anulación de la Solicitud';
        } else {
            dom.btnConfirmDelivery.className = "btn btn-success";
            dom.btnConfirmDelivery.style.flex = "2";
            dom.btnConfirmDelivery.style.marginTop = "0";
            dom.btnConfirmDelivery.innerHTML = '<i data-lucide="check-circle"></i> Confirmar Entrega Física';
        }
        if (window.lucide) lucide.createIcons();
    }
    
    // Banner informativo con fechas de solicitud y devolución pactada
    const firstItem = appState.tempDeliveryItems[0] || {};
    const infoHeader = document.createElement('div');
    infoHeader.style.cssText = "background: rgba(79, 70, 229, 0.06); border: 1px solid rgba(79, 70, 229, 0.15); border-radius: 8px; padding: 10px 14px; margin-bottom: 14px; font-size: 0.82rem; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px;";
    infoHeader.innerHTML = `
        <div><strong style="color:var(--text-primary);">Alumno:</strong> ${firstItem.name || '-'} (<code>${firstItem.rut || '-'}</code>)</div>
        <div style="display:flex; gap:14px; flex-wrap:wrap;">
            <div><strong style="color:var(--primary);">F. Retiro Solicitada:</strong> ${firstItem.progRetiro ? formatDisplayDate(firstItem.progRetiro) : 'Hoy'}</div>
            <div><strong style="color:var(--text-primary);">F. Devolución Pactada:</strong> ${firstItem.progDevolucion ? formatDisplayDate(firstItem.progDevolucion) : '-'}</div>
        </div>
    `;
    dom.deliveryInputsContainer.appendChild(infoHeader);
    
    appState.tempDeliveryItems.forEach((loanItem, index) => {
        const row = document.createElement('div');
        row.className = 'inventory-code-row';
        row.style.marginBottom = '16px';
        row.style.padding = '12px';
        row.style.borderRadius = '8px';
        row.style.transition = 'all 0.2s ease';
        
        const itemLabel = loanItem.isNew ? `[EXTRA] ${loanItem.item}` : loanItem.item;
        
        if (loanItem.isCancelled) {
            row.style.background = 'rgba(239, 68, 68, 0.03)';
            row.style.border = '1px dashed rgba(239, 68, 68, 0.4)';
            row.innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: center;">
                    <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                        <label style="font-weight: 700; color: var(--text-secondary); font-size: 0.95rem; text-decoration: line-through;">
                            ${index + 1}. ${itemLabel}
                        </label>
                        <span style="background: rgba(239, 68, 68, 0.12); color: var(--danger); font-size: 0.72rem; font-weight: 700; padding: 2px 8px; border-radius: 4px; border: 1px solid rgba(239, 68, 68, 0.25);">
                            ANULADO (No se entregará)
                        </span>
                    </div>
                    <button class="btn btn-secondary btn-restore-item-delivery" data-index="${index}" style="padding: 4px 10px; border-radius: 4px; font-size: 0.75rem; display: flex; align-items: center; gap: 4px;" title="Restaurar este equipo para entrega">
                        <i data-lucide="rotate-ccw" style="width: 14px; height: 14px;"></i> Restaurar
                    </button>
                </div>
                <p style="font-size: 0.75rem; color: var(--text-secondary); margin: 6px 0 0 0;">
                    Este equipo quedará anulado y su stock reservado se liberará automáticamente al confirmar.
                </p>
            `;
            
            const restoreBtn = row.querySelector('.btn-restore-item-delivery');
            restoreBtn.addEventListener('click', (e) => {
                e.preventDefault();
                saveCurrentDeliveryModalInputs();
                const idx = parseInt(e.currentTarget.getAttribute('data-index'));
                appState.tempDeliveryItems[idx].isCancelled = false;
                renderDeliveryModalInputs();
            });
            
            dom.deliveryInputsContainer.appendChild(row);
            return;
        }
        
        row.style.border = '1px solid var(--glass-border)';
        row.style.background = 'rgba(15, 23, 42, 0.01)';
        
        const itemInv = appState.inventory.find(i => i.name === loanItem.item);
        const allCodes = itemInv && itemInv.codes ? itemInv.codes : [];
        
        const rentedCodes = appState.loans
            .filter(l => l.item === loanItem.item && l.status === "Retirado")
            .map(l => l.code.toUpperCase().trim());
            
        const selectedInModal = [];
        for (let i = 0; i < index; i++) {
            if (appState.tempDeliveryItems[i] && !appState.tempDeliveryItems[i].isCancelled) {
                const prevAssigned = appState.tempDeliveryItems[i].assignedCode;
                if (prevAssigned) selectedInModal.push(prevAssigned);
            }
        }
            
        const availableCodes = allCodes.filter(c => !rentedCodes.includes(c.toUpperCase().trim()) && !selectedInModal.includes(c.toUpperCase().trim()));
        
        let selectOptionsHtml = '<option value="">-- Seleccionar código disponible --</option>';
        availableCodes.forEach(code => {
            selectOptionsHtml += `<option value="${code}">${code}</option>`;
        });
        selectOptionsHtml += `<option value="custom">Otro / Escanear código...</option>`;
        
        row.innerHTML = `
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; border-bottom: 1px solid var(--glass-border); padding-bottom: 6px;">
                <label style="font-weight: 700; color: var(--text-primary); font-size: 0.95rem;">
                    ${index + 1}. ${itemLabel}
                </label>
                <button class="btn btn-danger btn-icon-only btn-remove-item-delivery" data-index="${index}" style="padding: 4px 8px; border-radius: 4px; font-size: 0.72rem; display: flex; align-items: center; gap: 4px; border: 1px solid rgba(239, 68, 68, 0.2);" title="Anular este equipo de la entrega">
                    <i data-lucide="trash-2" style="width: 14px; height: 14px;"></i> Anular
                </button>
            </div>
            
            <div style="margin-bottom: 12px;">
                <label style="font-size: 0.75rem; color: var(--text-secondary); font-weight: 600;">Seleccionar Código en Stock:</label>
                <select id="delivery-code-select-${index}" class="select-input" style="width: 100%; margin-top: 4px; padding: 8px; border-radius: 6px; border: 1px solid var(--glass-border);">
                    ${selectOptionsHtml}
                </select>
            </div>
            
            <div id="custom-code-container-${index}" style="display: none; margin-top: 8px;">
                <label style="font-size: 0.75rem; color: var(--text-secondary); font-weight: 600;">Escribir o Escanear Código:</label>
                <div class="input-with-button" style="margin-top: 4px;">
                    <input type="text" id="delivery-code-input-${index}" placeholder="Escribe o escanea el código" class="select-input" style="background:#fff;" autocomplete="off">
                    <button class="btn btn-secondary btn-icon-only" id="btn-scan-delivery-trigger-${index}">
                        <i data-lucide="scan-line"></i>
                    </button>
                </div>
            </div>
        `;
        
        const select = row.querySelector(`#delivery-code-select-${index}`);
        const customContainer = row.querySelector(`#custom-code-container-${index}`);
        const input = row.querySelector(`#delivery-code-input-${index}`);
        const scanBtn = row.querySelector(`#btn-scan-delivery-trigger-${index}`);
        const removeBtn = row.querySelector('.btn-remove-item-delivery');
        
        // Restore previously selected code or use first available
        if (loanItem.assignedCode) {
            if (loanItem.isCustomCode || !availableCodes.includes(loanItem.assignedCode)) {
                select.value = "custom";
                customContainer.style.display = "block";
                input.value = loanItem.assignedCode;
            } else {
                select.value = loanItem.assignedCode;
                input.value = loanItem.assignedCode;
            }
        } else if (availableCodes.length > 0) {
            select.value = availableCodes[0];
            input.value = availableCodes[0];
            loanItem.assignedCode = availableCodes[0];
        } else {
            select.value = "custom";
            customContainer.style.display = "block";
        }
        
        select.addEventListener('change', (e) => {
            if (e.target.value === 'custom') {
                customContainer.style.display = "block";
                input.value = '';
                loanItem.assignedCode = '';
                loanItem.isCustomCode = true;
                input.focus();
            } else {
                customContainer.style.display = "none";
                input.value = e.target.value;
                loanItem.assignedCode = e.target.value;
                loanItem.isCustomCode = false;
            }
        });
        
        input.addEventListener('input', (e) => {
            loanItem.assignedCode = e.target.value.trim().toUpperCase();
        });
        
        scanBtn.addEventListener('click', (e) => {
            e.preventDefault();
            startScanner(`delivery-code-input-${index}`);
        });
        
        removeBtn.addEventListener('click', (e) => {
            e.preventDefault();
            saveCurrentDeliveryModalInputs();
            const idx = parseInt(e.currentTarget.getAttribute('data-index'));
            const targetItem = appState.tempDeliveryItems[idx];
            if (targetItem.isNew) {
                appState.tempDeliveryItems.splice(idx, 1);
            } else {
                targetItem.isCancelled = true;
            }
            renderDeliveryModalInputs();
        });
        
        dom.deliveryInputsContainer.appendChild(row);
    });
    
    if (dom.deliveryAddEquipmentSelect) {
        dom.deliveryAddEquipmentSelect.innerHTML = '';
        
        const addable = appState.inventory.filter(item => {
            const tempAddedCount = appState.tempDeliveryItems.filter(temp => temp.item === item.name && temp.isNew).length;
            const availableCount = item.available - tempAddedCount;
            return availableCount > 0;
        });
        
        if (addable.length === 0) {
            const opt = document.createElement('option');
            opt.value = "";
            opt.textContent = "No hay equipos con stock disponible";
            opt.disabled = true;
            opt.selected = true;
            dom.deliveryAddEquipmentSelect.appendChild(opt);
        } else {
            const defOpt = document.createElement('option');
            defOpt.value = "";
            defOpt.textContent = "-- Seleccionar equipo a agregar --";
            defOpt.disabled = true;
            defOpt.selected = true;
            dom.deliveryAddEquipmentSelect.appendChild(defOpt);
            
            addable.forEach(item => {
                const tempAddedCount = appState.tempDeliveryItems.filter(temp => temp.item === item.name && temp.isNew).length;
                const availableCount = item.available - tempAddedCount;
                
                const opt = document.createElement('option');
                opt.value = item.name;
                opt.textContent = `${item.name} (Disponibles: ${availableCount})`;
                dom.deliveryAddEquipmentSelect.appendChild(opt);
            });
        }
    }
    
    lucide.createIcons();
}

async function confirmPhysicalDelivery() {
    const loanId = appState.currentDeliveryLoanId;
    if (!loanId || !appState.tempDeliveryItems || appState.tempDeliveryItems.length === 0) return;
    
    saveCurrentDeliveryModalInputs();
    
    const activeItems = appState.tempDeliveryItems.filter(item => !item.isCancelled);
    const cancelledItems = appState.tempDeliveryItems.filter(item => item.isCancelled);
    
    // Caso 1: Todos los equipos fueron anulados en la entrega
    if (activeItems.length === 0) {
        if (!confirm("Todos los equipos de esta solicitud han sido anulados. ¿Deseas confirmar la anulación completa de la solicitud? Esta acción liberará todo el stock reservado al inventario.")) {
            return;
        }
        
        dom.deliveryModal.classList.add('hidden');
        applyCancelOptimisticState(loanId);
        
        if (CONFIG.demoMode) {
            saveDemoState();
            showToast("Solicitud anulada con éxito y stock liberado (Modo Demo).", "info");
            if (appState.isAdminLoggedIn) {
                updateAdminDashboard();
                renderAdminLoans(appState.activeAdminLoanFilter);
            }
            renderLoansModule();
        } else if (CONFIG.backendMode === 'firebase' && firestoreDb) {
            executeCancelLoanFirebase(loanId);
        } else {
            saveCurrentStateToOfflineCache();
            showToast("Solicitud anulada con éxito.", "info");
            if (appState.isAdminLoggedIn) {
                updateAdminDashboard();
                renderAdminLoans(appState.activeAdminLoanFilter);
            }
            renderLoansModule();
            executeCancelApi(loanId);
        }
        return;
    }
    
    // Caso 2: Hay equipos activos para entregar
    const globalObsVal = dom.deliveryGlobalObs ? dom.deliveryGlobalObs.value.trim() : '';
    const itemsPayload = [];
    const selectedCodes = new Set();
    
    for (let index = 0; index < appState.tempDeliveryItems.length; index++) {
        const item = appState.tempDeliveryItems[index];
        if (item.isCancelled) continue;
        
        const codeInput = document.getElementById(`delivery-code-input-${index}`);
        const inputVal = codeInput ? codeInput.value.trim().toUpperCase() : (item.assignedCode || '');
        if (!inputVal) {
            showToast(`Ingresa el código para el equipo: ${item.item}`, "warning");
            return;
        }
        if (selectedCodes.has(inputVal)) {
            showToast(`El código de inventario "${inputVal}" está asignado más de una vez en esta entrega.`, "warning");
            return;
        }
        selectedCodes.add(inputVal);
        
        itemsPayload.push({
            name: item.item,
            code: inputVal,
            obs: globalObsVal,
            isNew: !!item.isNew
        });
    }
    
    const cancelledPayload = cancelledItems.map(item => ({
        name: item.item,
        isNew: !!item.isNew
    }));
    
    console.log("[DEBUG AVP] Confirmando entrega física:", { loanId, itemsPayload, cancelledPayload });
    dom.deliveryModal.classList.add('hidden');
    
    applyDeliverOptimisticState(loanId, activeItems, itemsPayload, cancelledItems, globalObsVal);
    
    if (CONFIG.demoMode) {
        saveDemoState();
        showToast(`Retiro físico confirmado (Modo Demo).`, "success");
        if (appState.isAdminLoggedIn) {
            updateAdminDashboard();
            renderAdminLoans(appState.activeAdminLoanFilter);
        }
        renderLoansModule();
    } else if (CONFIG.backendMode === 'firebase' && firestoreDb) {
        executeDeliverLoanFirebase(loanId, activeItems, itemsPayload, cancelledPayload, globalObsVal);
    } else {
        saveCurrentStateToOfflineCache();
        showToast("¡Retiro físico confirmado exitosamente!", "success");
        if (appState.isAdminLoggedIn) {
            updateAdminDashboard();
            renderAdminLoans(appState.activeAdminLoanFilter);
        }
        renderLoansModule();
        executeDeliverLoanApi(loanId, itemsPayload, cancelledPayload);
    }
}

async function executeDeliverLoanApi(loanId, items, cancelledItems) {
    const payload = {
        loanId: loanId,
        items: items,
        cancelledItems: cancelledItems || [],
        timestamp: getNowFormatted()
    };
    
    if (!CONFIG.scriptUrl) return;

    fetchWithTimeout(`${CONFIG.scriptUrl}?action=deliverLoan`, {
        method: 'POST',
        mode: 'cors',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify(payload)
    }, 32000).then(res => res.json()).then(data => {
        if (data.status === "success") {
            console.log("[AVP] Entrega física confirmada en Google Sheets en segundo plano:", data);
        } else {
            console.warn("[AVP] Aviso del servidor al registrar entrega:", data);
        }
    }).catch(err => {
        console.warn("[AVP] Error de red al registrar entrega física, encolando:", err);
        addToOfflineQueue({
            action: 'deliverLoan',
            payload: payload,
            description: `Entrega física préstamo #${loanId}`
        });
    });
}

// ==========================================
// DEVOLUCIÓN Y ANULACIÓN DE EQUIPOS
// ==========================================

function openReturnModal(loanId) {
    appState.currentReturnLoanId = loanId;
    const loanItems = appState.loans.filter(l => l.id === loanId && l.status === "Retirado");
    if (loanItems.length === 0) {
        showToast("No se encontraron equipos en tránsito para esta solicitud.", "warning");
        return;
    }
    
    if (dom.returnItemsContainer) {
        dom.returnItemsContainer.innerHTML = loanItems.map(item => `
            <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid rgba(0,0,0,0.05); padding-bottom:6px;">
                <span style="font-weight:600; font-size:0.85rem;">• ${item.item}</span>
                <span class="loan-code-badge" style="margin:0;">${item.code}</span>
            </div>
        `).join('');
    }
    
    if (dom.returnGlobalObs) {
        dom.returnGlobalObs.value = '';
    }
    
    if (dom.returnModal) {
        dom.returnModal.classList.remove('hidden');
        lucide.createIcons();
    }
}

async function confirmReturnCheckout() {
    const loanId = appState.currentReturnLoanId;
    if (!loanId) return;
    
    const obsReturnVal = dom.returnGlobalObs ? dom.returnGlobalObs.value.trim() : '';
    
    if (dom.returnModal) {
        dom.returnModal.classList.add('hidden');
    }
    
    if (CONFIG.demoMode) {
        const loanItems = appState.loans.filter(l => l.id === loanId && l.status === "Retirado");
        if (loanItems.length === 0) return;
        
        applyReturnOptimisticState(loanId, obsReturnVal);
        saveDemoState();
        showToast(`Devolución exitosa (Modo Demo). Comprobante simulado para ${loanItems[0].email}`, "success");
        if (appState.isAdminLoggedIn) {
            updateAdminDashboard();
            renderAdminLoans(appState.activeAdminLoanFilter);
        }
        renderLoansModule();
    } else if (CONFIG.backendMode === 'firebase' && firestoreDb) {
        executeReturnLoanFirebase(loanId, obsReturnVal);
    } else {
        applyReturnOptimisticState(loanId, obsReturnVal);
        saveCurrentStateToOfflineCache();
        showToast("¡Devolución registrada con éxito!", "success");
        if (appState.isAdminLoggedIn) {
            updateAdminDashboard();
            renderAdminLoans(appState.activeAdminLoanFilter);
        }
        renderLoansModule();
        executeReturnApi(loanId, obsReturnVal);
    }
}

async function executeReturnApi(loanId, obsReturn) {
    const loanItems = appState.loans.filter(l => l.id === loanId);
    const payload = {
        loanId: loanId,
        timestamp: getNowFormatted(),
        obsReturn: obsReturn || '',
        items: loanItems.map(it => ({ name: it.item, code: it.code }))
    };
    
    if (!CONFIG.scriptUrl) return;

    fetchWithTimeout(`${CONFIG.scriptUrl}?action=returnLoan`, {
        method: 'POST',
        mode: 'cors',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify(payload)
    }, 32000).then(res => res.json()).then(data => {
        if (data.status === "success") {
            console.log("[AVP] Devolución procesada en Google Sheets en segundo plano:", data);
        } else {
            console.warn("[AVP] Aviso del servidor en devolución:", data);
        }
    }).catch(err => {
        console.warn("[AVP] Error de red al procesar devolución, encolando:", err);
        addToOfflineQueue({
            action: 'returnLoan',
            payload: payload,
            description: `Devolución préstamo #${loanId}`
        });
    });
}

async function processCancelLoan(loanId) {
    if (!confirm(`¿Estás seguro de que deseas anular la solicitud/préstamo completa ${loanId}? Esta acción devolverá los equipos al stock.`)) {
        return;
    }
    
    const activeItems = appState.loans.filter(l => l.id === loanId && (l.status === "Solicitado" || l.status === "Retirado"));
    if (activeItems.length === 0) {
        showToast("No se encontraron ítems activos para anular.", "warning");
        return;
    }
    
    applyCancelOptimisticState(loanId);
    
    if (CONFIG.demoMode) {
        saveDemoState();
        showToast("Préstamo anulado con éxito en modo Demo.", "success");
        if (appState.isAdminLoggedIn) {
            updateAdminDashboard();
            renderAdminLoans(appState.activeAdminLoanFilter);
        }
        renderLoansModule();
    } else if (CONFIG.backendMode === 'firebase' && firestoreDb) {
        executeCancelLoanFirebase(loanId);
    } else {
        saveCurrentStateToOfflineCache();
        showToast("¡Préstamo anulado con éxito!", "success");
        if (appState.isAdminLoggedIn) {
            updateAdminDashboard();
            renderAdminLoans(appState.activeAdminLoanFilter);
        }
        renderLoansModule();
        executeCancelApi(loanId);
    }
}

async function executeCancelApi(loanId) {
    const payload = {
        loanId: loanId,
        timestamp: getNowFormatted()
    };
    
    if (!CONFIG.scriptUrl) return;

    fetchWithTimeout(`${CONFIG.scriptUrl}?action=cancelLoan`, {
        method: 'POST',
        mode: 'cors',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify(payload)
    }, 32000).then(res => res.json()).then(data => {
        if (data.status === "success") {
            console.log("[AVP] Préstamo anulado en Google Sheets en segundo plano:", data);
        } else {
            console.warn("[AVP] Aviso del servidor en anulación:", data);
        }
    }).catch(err => {
        console.warn("[AVP] Error de red al anular préstamo, encolando:", err);
        addToOfflineQueue({
            action: 'cancelLoan',
            payload: payload,
            description: `Anulación préstamo #${loanId}`
        });
    });
}

// ==========================================
// CONTACTO / NOTIFICACIÓN OFICIAL A ALUMNOS (FASE 52)
// ==========================================

function openContactModal(loanId) {
    appState.currentContactLoanId = loanId;
    const loanGroup = groupLoansById(appState.loans).find(l => l.id === loanId);
    if (!loanGroup) {
        showToast("No se encontró la información del préstamo.", "danger");
        return;
    }
    
    // Buscar datos del estudiante en catálogo para complementar teléfono y correo
    const cleanLoanRut = (loanGroup.rut || "").replace(/[^0-9kK]/g, '').toLowerCase();
    const studentDb = appState.students.find(s => (s.rut || "").replace(/[^0-9kK]/g, '').toLowerCase() === cleanLoanRut);
    
    const targetEmail = loanGroup.email || (studentDb ? studentDb.email : "");
    const targetFono = studentDb ? studentDb.fono : "";
    
    if (dom.contactLoanSummary) {
        const itemsSummary = loanGroup.items.map(it => `• ${it.name} (${it.code || 'Pte. Entrega'})`).join('<br>');
        dom.contactLoanSummary.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #e2e8f0; padding-bottom:6px; margin-bottom:6px;">
                <span style="font-weight:800; color:var(--text-primary); font-size:0.95rem;">ID: ${loanGroup.id}</span>
                <span class="table-badge ${loanGroup.status.toLowerCase()}">${loanGroup.status}</span>
            </div>
            <div><strong>Alumno:</strong> ${loanGroup.name} <code>${loanGroup.rut}</code></div>
            <div style="margin-top:2px;"><strong>Equipos:</strong><br><small style="color:var(--text-secondary); line-height:1.4; display:block; padding-left:4px;">${itemsSummary}</small></div>
            ${loanGroup.subject ? `<div><strong>Asignatura:</strong> ${loanGroup.subject}</div>` : ''}
            ${loanGroup.progRetiro ? `<div><strong>Retiro Solicitado:</strong> ${formatDisplayDate(loanGroup.progRetiro)}</div>` : ''}
            ${loanGroup.progDevolucion ? `<div><strong>Devolución Prevista:</strong> ${formatDisplayDate(loanGroup.progDevolucion)}</div>` : ''}
        `;
    }
    
    if (dom.contactEmailInput) {
        dom.contactEmailInput.value = targetEmail || "";
    }
    
    // Auto-seleccionar la plantilla según estado y atraso
    let initialTemplate = "recordatorio";
    if (loanGroup.status === "Solicitado") {
        initialTemplate = "retiro";
    } else if (loanGroup.status === "Devuelto" || loanGroup.status === "Anulado") {
        initialTemplate = "accesorio";
    } else if (loanGroup.status === "Retirado") {
        const overdue = getDaysOverdue(loanGroup);
        if (overdue > 0) {
            initialTemplate = "urgente";
        } else {
            initialTemplate = "recordatorio";
        }
    }
    
    if (dom.contactTemplateSelect) {
        dom.contactTemplateSelect.value = initialTemplate;
    }
    applyContactTemplate(initialTemplate, loanGroup);
    
    // Configurar botón WhatsApp si hay teléfono
    if (dom.btnContactWhatsappLink) {
        if (targetFono && targetFono.trim() !== "") {
            const cleanPhone = targetFono.replace(/[^0-9]/g, '');
            let finalPhone = cleanPhone;
            if (cleanPhone.length === 9) {
                finalPhone = "56" + cleanPhone;
            } else if (cleanPhone.length === 8) {
                finalPhone = "569" + cleanPhone;
            }
            const defaultMsg = encodeURIComponent(`Hola ${loanGroup.name}, te contactamos desde el Pañol Audiovisual (AVP) de Periodismo UFRO en relación a tu préstamo ID ${loanGroup.id}.`);
            dom.btnContactWhatsappLink.href = `https://wa.me/${finalPhone}?text=${defaultMsg}`;
            dom.btnContactWhatsappLink.classList.remove('hidden');
        } else {
            dom.btnContactWhatsappLink.classList.add('hidden');
        }
    }
    
    if (dom.contactModal) {
        dom.contactModal.classList.remove('hidden');
        lucide.createIcons();
    }
}

function applyContactTemplate(templateKey, loan = null) {
    if (!loan && appState.currentContactLoanId) {
        loan = groupLoansById(appState.loans).find(l => l.id === appState.currentContactLoanId);
    }
    if (!loan) return;
    
    const loanId = loan.id;
    const studentName = loan.name;
    const itemsList = loan.items.map(it => it.name).join(', ');
    
    let subject = "";
    let message = "";
    
    switch (templateKey) {
        case "recordatorio":
            subject = `Recordatorio de Devolución de Equipos - Préstamo ID: ${loanId}`;
            message = `Hola ${studentName},\n\nTe recordamos que tu préstamo de equipos AVP UFRO (${itemsList}) está próximo a vencer o requiere ser devuelto al pañol audiovisual.\n\nPor favor acércate a la brevedad dentro del horario de atención para verificar y reingresar los equipos al stock activo.`;
            break;
        case "retiro":
            subject = `Aviso de Retiro Pendiente - Solicitud ID: ${loanId}`;
            message = `Hola ${studentName},\n\nTu solicitud de equipos (${itemsList}) se encuentra lista en el pañol audiovisual para su retiro físico.\n\nRecuerda que cuentas con un plazo máximo de 12 horas desde la solicitud para retirar los equipos, de lo contrario la reserva se anulará automáticamente para liberar el inventario a otros estudiantes.`;
            break;
        case "accesorio":
            subject = `Observación sobre Devolución de Equipos - Préstamo ID: ${loanId}`;
            message = `Hola ${studentName},\n\nTe escribimos tras la recepción y chequeo técnico de los equipos correspondientes a tu préstamo ${loanId}.\n\nSe detectó un detalle o accesorio pendiente de entrega (ej. tapa de lente, cable, cargador, batería o bolso). Por favor acércate o comunícate con nosotros para regularizarlo.`;
            break;
        case "urgente":
            subject = `URGENTE: Devolución Pendiente de Equipos AVP - Préstamo ID: ${loanId}`;
            message = `Estimado(a) ${studentName},\n\nNos comunicamos de forma urgente debido a que tu préstamo ${loanId} registra días de atraso en la devolución de los equipos (${itemsList}).\n\nTe solicitamos presentarte de inmediato en el pañol AVP para devolver los equipos y evitar sanciones académicas o bloqueos de cuenta de acuerdo al reglamento institucional.`;
            break;
        case "personalizado":
            subject = `Comunicación del Pañol AVP UFRO - Préstamo ID: ${loanId}`;
            message = `Estimado(a) ${studentName},\n\n`;
            break;
    }
    
    if (dom.contactSubjectInput) dom.contactSubjectInput.value = subject;
    if (dom.contactMessageInput) dom.contactMessageInput.value = message;
}

async function executeSendContactEmailApi() {
    const loanId = appState.currentContactLoanId;
    if (!loanId) return;
    
    const loanGroup = groupLoansById(appState.loans).find(l => l.id === loanId);
    if (!loanGroup) return;
    
    const targetEmail = dom.contactEmailInput ? dom.contactEmailInput.value.trim() : "";
    const subject = dom.contactSubjectInput ? dom.contactSubjectInput.value.trim() : "";
    const message = dom.contactMessageInput ? dom.contactMessageInput.value.trim() : "";
    
    if (!targetEmail || !targetEmail.includes('@')) {
        showToast("Por favor ingresa un correo electrónico de destino válido.", "warning");
        if (dom.contactEmailInput) dom.contactEmailInput.focus();
        return;
    }
    if (!message) {
        showToast("Por favor redacta un mensaje para el estudiante.", "warning");
        if (dom.contactMessageInput) dom.contactMessageInput.focus();
        return;
    }
    
    const originalBtnText = dom.btnSendContactEmail.innerHTML;
    dom.btnSendContactEmail.disabled = true;
    dom.btnSendContactEmail.innerHTML = `<i data-lucide="loader-2" class="spin"></i> Enviando correo...`;
    lucide.createIcons();
    
    const payload = {
        loanId: loanGroup.id,
        studentName: loanGroup.name,
        studentEmail: targetEmail,
        subject: subject || `Notificación Oficial - Pañol AVP UFRO - ID: ${loanGroup.id}`,
        message: message,
        items: loanGroup.items.map(it => ({ name: it.name, code: it.code || 'Pte. Entrega' })),
        progRetiro: loanGroup.progRetiro || "",
        progDevolucion: loanGroup.progDevolucion || "",
        subjectName: loanGroup.subject || "",
        loanStatus: loanGroup.status || "Activo",
        timestamp: getNowFormatted()
    };
    
    if (CONFIG.demoMode) {
        console.log(`[SIMULACIÓN GMAIL - CONTACTO VOUCHER] Enviando correo a ${targetEmail}:`, payload);
        setTimeout(() => {
            showToast(`Correo oficial enviado con éxito a ${targetEmail} (Simulado en modo Demo)`, "success");
            dom.btnSendContactEmail.disabled = false;
            dom.btnSendContactEmail.innerHTML = originalBtnText;
            if (dom.contactModal) dom.contactModal.classList.add('hidden');
            lucide.createIcons();
        }, 500);
        return;
    }
    
    try {
        showToast("Enviando correo oficial con formato voucher...", "info");
        const response = await fetchWithRetry(`${CONFIG.scriptUrl}?action=sendContactEmail`, {
            method: 'POST',
            mode: 'cors',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify(payload)
        }, 1, 1000, 16000);
        
        const data = await response.json();
        if (data.status === "success") {
            showToast(data.message || `Correo oficial enviado con éxito a ${targetEmail}`, "success");
            if (dom.contactModal) dom.contactModal.classList.add('hidden');
        } else {
            showToast(data.message || "Error al enviar el correo.", "danger");
        }
    } catch (err) {
        console.error("Error al enviar correo de contacto:", err);
        showToast(`Error de conexión al enviar correo: ${err.message || 'Error de red.'}`, "danger");
    } finally {
        dom.btnSendContactEmail.disabled = false;
        dom.btnSendContactEmail.innerHTML = originalBtnText;
        lucide.createIcons();
    }
}

// ==========================================
// PANEL DE ADMINISTRACIÓN Y SUBTABS
// ==========================================

function updateAdminDashboard() {
    if (!appState.isAdminLoggedIn) return;
    
    const totalEquipos = appState.inventory.reduce((sum, item) => sum + item.total, 0);
    const uniqueLoans = groupLoansById(appState.loans);
    const prestamosActivos = uniqueLoans.filter(l => l.status === "Retirado" || l.status === "Solicitado").length;
    const prestamosAtrasados = uniqueLoans.filter(l => l.status === "Retirado" && getDaysOverdue(l) > 0).length;
    // Si un alumno tiene observaciones (debt), se considera bloqueado
    const alumnosBloqueados = appState.students.filter(s => s.status === "Bloqueado" || (s.debt && s.debt.trim() !== "")).length;
    const totalHistorico = new Set(appState.loans.map(l => l.id)).size;
    
    dom.metricTotalEquipos.textContent = totalEquipos;
    dom.metricPrestamosActivos.textContent = prestamosActivos;
    if (dom.metricPrestamosAtrasados) {
        dom.metricPrestamosAtrasados.textContent = prestamosAtrasados;
    }
    dom.metricAlumnosBloqueados.textContent = alumnosBloqueados;
    dom.metricTotalHistorico.textContent = totalHistorico;
    
    const hasValidSheetUrl = CONFIG.sheetUrl && !CONFIG.sheetUrl.includes('1_YOUR_SHEET_ID');
    if (hasValidSheetUrl) {
        dom.linkGoogleSheet.href = CONFIG.sheetUrl;
        dom.linkGoogleSheet.classList.remove('hidden');
    } else {
        dom.linkGoogleSheet.classList.add('hidden');
    }
}

function getGroupStatus(items) {
    if (items.some(it => it.status === "Retirado")) return "Retirado";
    if (items.some(it => it.status === "Solicitado")) return "Solicitado";
    if (items.every(it => it.status === "Anulado")) return "Anulado";
    return "Devuelto";
}

// ------------------------------------------
// ORDENAMIENTO CRONOLÓGICO Y DETERMINISTA DE PRÉSTAMOS
// ------------------------------------------
function extractLoanIdNumber(idStr) {
    if (!idStr) return 0;
    const match = idStr.toString().match(/\d+/);
    return match ? parseInt(match[0], 10) : 0;
}

function parseLoanDateToTimestamp(dateStr) {
    if (!dateStr) return 0;
    if (typeof dateStr === 'object') {
        if (dateStr instanceof Date) return isNaN(dateStr.getTime()) ? 0 : dateStr.getTime();
        if (typeof dateStr.toDate === 'function') {
            const d = dateStr.toDate();
            return d && !isNaN(d.getTime()) ? d.getTime() : 0;
        }
    }

    const raw = dateStr.toString().trim();
    if (!raw) return 0;

    // 1. Formato ISO con 'T' (ej: 2026-12-15T14:30:00.000Z)
    if (/^\d{4}-\d{2}-\d{2}T/.test(raw)) {
        const isoDate = new Date(raw);
        if (!isNaN(isoDate.getTime())) return isoDate.getTime();
    }

    // 2. Formatos DD/MM/YYYY HH:MM:SS, DD-MM-YYYY HH:MM, YYYY-MM-DD HH:MM:SS
    const match = raw.match(/^(\d{1,4})[\/\-](\d{1,2})[\/\-](\d{1,4})(?:[,\s]+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
    if (match) {
        let p1 = parseInt(match[1], 10);
        let p2 = parseInt(match[2], 10);
        let p3 = parseInt(match[3], 10);
        const hh = match[4] ? parseInt(match[4], 10) : 0;
        const mm = match[5] ? parseInt(match[5], 10) : 0;
        const ss = match[6] ? parseInt(match[6], 10) : 0;

        let year, month, day;
        if (match[1].length === 4) {
            // YYYY-MM-DD
            year = p1; month = p2 - 1; day = p3;
        } else {
            // DD/MM/YYYY o DD/MM/YY
            day = p1; month = p2 - 1; year = p3 < 100 ? (2000 + p3) : p3;
        }
        const dt = new Date(year, month, day, hh, mm, ss);
        if (!isNaN(dt.getTime())) return dt.getTime();
    }

    const fallback = parseDateString(raw);
    return fallback ? fallback.getTime() : 0;
}

function sortLoansChronological(loans, newestFirst = true) {
    if (!Array.isArray(loans)) return [];
    return [...loans].sort((a, b) => {
        // 1. Criterio Maestro: Fecha y hora exacta de registro (dateOut) — siempre lo más reciente arriba
        const timeA = parseLoanDateToTimestamp(a.dateOut || a.dateDeliver || a.progRetiro);
        const timeB = parseLoanDateToTimestamp(b.dateOut || b.dateDeliver || b.progRetiro);
        if (timeA !== timeB) {
            return newestFirst ? (timeB - timeA) : (timeA - timeB);
        }

        // 2. Criterio de Desempate: Número de ID (ej: L-1130 > L-1129)
        const numA = extractLoanIdNumber(a.id);
        const numB = extractLoanIdNumber(b.id);
        if (numA !== numB) {
            return newestFirst ? (numB - numA) : (numA - numB);
        }
        
        return 0;
    });
}

function groupLoansById(loans) {
    const groups = {};
    loans.forEach(loan => {
        if (!groups[loan.id]) {
            groups[loan.id] = {
                id: loan.id,
                rut: loan.rut,
                name: loan.name,
                email: loan.email,
                dateOut: loan.dateOut,
                dateDeliver: loan.dateDeliver || "",
                dateIn: loan.dateIn,
                progRetiro: loan.progRetiro,
                progDevolucion: loan.progDevolucion,
                subject: loan.subject,
                obs: loan.obs || "",
                daysOverdue: parseInt(loan.daysOverdue) || 0,
                obsReturn: loan.obsReturn || "",
                items: []
            };
        } else if (loan.obs && !groups[loan.id].obs) {
            groups[loan.id].obs = loan.obs;
        }
        if (loan.obsReturn && !groups[loan.id].obsReturn) {
            groups[loan.id].obsReturn = loan.obsReturn;
        }
        
        // Deduplicación en cliente: evitar mostrar dos veces el mismo ítem con el mismo código físico en la misma solicitud
        const itemCodeTrimmed = (loan.code || '').trim().toUpperCase();
        const isDedupeEligible = itemCodeTrimmed && itemCodeTrimmed !== 'PTE. ENTREGA' && itemCodeTrimmed !== 'ANULADO';
        const alreadyInGroup = isDedupeEligible && groups[loan.id].items.some(it => 
            it.name.trim().toUpperCase() === (loan.item || '').trim().toUpperCase() && 
            (it.code || '').trim().toUpperCase() === itemCodeTrimmed
        );
        
        if (!alreadyInGroup) {
            groups[loan.id].items.push({
                name: loan.item,
                code: loan.code,
                status: loan.status,
                dateIn: loan.dateIn,
                obs: loan.obs || ""
            });
        }
    });
    
    const list = Object.values(groups).map(group => {
        group.status = getGroupStatus(group.items);
        const returnedItems = group.items.filter(it => it.status === "Devuelto" && it.dateIn);
        if (returnedItems.length > 0) {
            group.dateIn = returnedItems[0].dateIn;
        }
        return group;
    });

    // Ordenamiento determinista: siempre los préstamos más recientes (mayor ID) primero
    return sortLoansChronological(list, true);
}

// ==========================================
// FILTROS DE ALUMNOS, EQUIPOS Y FICHA DE POSESIÓN (ADMIN)
// ==========================================

function updateClearStudentFilterBtn() {
    if (!dom.btnClearStudentFilter) return;
    const hasFilter = Boolean(appState.adminLoanStudentFilter && appState.adminLoanStudentFilter.trim() !== '');
    if (hasFilter) {
        dom.btnClearStudentFilter.classList.remove('hidden');
    } else {
        dom.btnClearStudentFilter.classList.add('hidden');
    }
}

function updateClearEquipmentFilterBtn() {
    if (!dom.btnClearEquipmentFilter) return;
    const hasFilter = Boolean(appState.adminLoanCategoryFilter || appState.adminLoanEquipmentFilter);
    if (hasFilter) {
        dom.btnClearEquipmentFilter.classList.remove('hidden');
    } else {
        dom.btnClearEquipmentFilter.classList.add('hidden');
    }
}

function renderAdminLoanEquipmentFilters() {
    if (!dom.adminFilterCategory || !dom.adminFilterEquipment) return;
    
    // Obtener categorías únicas presentes en el inventario
    const catCounts = {};
    appState.inventory.forEach(item => {
        const cat = cleanCategoryName(item.category);
        if (cat) catCounts[cat] = (catCounts[cat] || 0) + 1;
    });
    
    const rawCategories = Object.keys(catCounts);
    // Ordenar con Cámaras de primero
    const sortedCategories = [...rawCategories].sort((a, b) => {
        const normA = a.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
        const normB = b.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
        if (normA === "camaras") return -1;
        if (normB === "camaras") return 1;
        return a.localeCompare(b);
    });
    
    // Guardar selección previa
    const currentCat = appState.adminLoanCategoryFilter || dom.adminFilterCategory.value || "";
    
    dom.adminFilterCategory.innerHTML = '<option value="">Todas las categorías</option>';
    sortedCategories.forEach(cat => {
        const opt = document.createElement('option');
        opt.value = cat;
        opt.textContent = `${cat} (${catCounts[cat]})`;
        if (cat.toLowerCase() === currentCat.toLowerCase()) {
            opt.selected = true;
            appState.adminLoanCategoryFilter = cat;
        }
        dom.adminFilterCategory.appendChild(opt);
    });
    
    renderAdminEquipmentSelectOptions();
    updateClearEquipmentFilterBtn();
}

function renderAdminEquipmentSelectOptions() {
    if (!dom.adminFilterEquipment) return;
    
    const selectedCat = appState.adminLoanCategoryFilter;
    const currentEq = appState.adminLoanEquipmentFilter || dom.adminFilterEquipment.value || "";
    
    let candidateItems = appState.inventory;
    if (selectedCat) {
        const normCat = selectedCat.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
        candidateItems = candidateItems.filter(item => {
            const itemCat = cleanCategoryName(item.category).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
            return itemCat === normCat;
        });
    }
    
    // Obtener nombres únicos de equipos ordenados alfabéticamente
    const uniqueEqNames = [...new Set(candidateItems.map(i => (i.name || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    
    dom.adminFilterEquipment.innerHTML = '<option value="">Todos los equipos</option>';
    let eqStillExists = false;
    
    uniqueEqNames.forEach(name => {
        const opt = document.createElement('option');
        opt.value = name;
        opt.textContent = name;
        if (name.toLowerCase() === currentEq.toLowerCase()) {
            opt.selected = true;
            eqStillExists = true;
        }
        dom.adminFilterEquipment.appendChild(opt);
    });
    
    if (!eqStillExists && currentEq !== "") {
        appState.adminLoanEquipmentFilter = "";
        dom.adminFilterEquipment.value = "";
    }
    
    updateClearEquipmentFilterBtn();
}

function renderAdminEquipmentStatusCard() {
    if (!dom.adminEquipmentStatusCard) return;
    
    const eqName = (appState.adminLoanEquipmentFilter || "").trim();
    if (!eqName) {
        dom.adminEquipmentStatusCard.classList.add('hidden');
        dom.adminEquipmentStatusCard.innerHTML = '';
        return;
    }
    
    // Buscar equipo en inventario
    const invItem = appState.inventory.find(i => (i.name || '').toLowerCase() === eqName.toLowerCase()) || {
        name: eqName,
        category: appState.adminLoanCategoryFilter || 'Equipo',
        total: 0,
        available: 0,
        codes: []
    };
    
    // Préstamos directos con este equipo
    const matchingLoans = appState.loans.filter(l => 
        l.item && l.item.trim().toLowerCase() === eqName.toLowerCase()
    );
    
    // Alumnos que lo tienen actualmente en su poder (Retirado)
    const activeLoans = matchingLoans.filter(l => l.status === "Retirado");
    // Solicitudes pendientes de entrega (Solicitado)
    const pendingLoans = matchingLoans.filter(l => l.status === "Solicitado");
    
    // Agrupar préstamos activos por RUT o código para visualización limpia
    let borrowersHtml = '';
    if (activeLoans.length > 0) {
        borrowersHtml = `
            <div class="aesc-section">
                <div class="aesc-section-title">
                    <i data-lucide="user-check" style="width:14px; height:14px; color:var(--primary);"></i>
                    Alumnos en posesión del equipo actualmente (${activeLoans.length})
                </div>
                <div class="aesc-borrowers-list">
                    ${activeLoans.map(loan => {
                        const overdue = getDaysOverdue(loan);
                        let statusBadge = '';
                        if (overdue > 0) {
                            statusBadge = `<span class="table-badge danger" style="background: rgba(239,68,68,0.1); color:#ef4444; border:1px solid rgba(239,68,68,0.25); font-size:0.7rem; font-weight:700;"><i data-lucide="alert-triangle" style="width:10px; height:10px;"></i> +${overdue} d atraso</span>`;
                        } else {
                            statusBadge = `<span class="table-badge success" style="background: rgba(16,185,129,0.1); color:#10b981; border:1px solid rgba(16,185,129,0.25); font-size:0.7rem; font-weight:700;"><i data-lucide="clock" style="width:10px; height:10px;"></i> Al día</span>`;
                        }
                        
                        const codeBadge = loan.code 
                            ? `<span class="loan-code-badge" style="font-size:0.72rem; font-weight:800; background:#f0f9ff; color:#0369a1; border:1px solid #bae6fd;">Cód: ${loan.code}</span>` 
                            : `<span class="loan-code-badge" style="font-size:0.72rem; color:var(--text-secondary);">S/C</span>`;
                            
                        return `
                            <div class="aesc-borrower-item">
                                <div class="aesc-borrower-header">
                                    <div>
                                        <div class="aesc-borrower-name">${loan.name}</div>
                                        <div class="aesc-borrower-rut">${loan.rut} ${loan.email ? `• ${loan.email}` : ''}</div>
                                    </div>
                                    <div style="display:flex; flex-direction:column; align-items:flex-end; gap:4px;">
                                        ${codeBadge}
                                        ${statusBadge}
                                    </div>
                                </div>
                                <div class="aesc-borrower-dates">
                                    <span><strong>Retirado:</strong> ${formatDisplayDate(loan.dateDeliver || loan.dateOut)}</span>
                                    <span><strong>Devolución:</strong> ${loan.progDevolucion ? formatDisplayDate(loan.progDevolucion) : '-'}</span>
                                </div>
                                <div class="aesc-borrower-actions">
                                    <button type="button" class="btn btn-sm btn-contact-loan" data-loan-id="${loan.id}" style="background:rgba(2, 132, 199, 0.08); border:1px solid rgba(2, 132, 199, 0.25); color:#0284c7; padding:4px 8px; font-size:0.72rem; font-weight:600; border-radius:6px; cursor:pointer; display:inline-flex; align-items:center; gap:4px;">
                                        <i data-lucide="mail" style="width:12px; height:12px;"></i> Contactar Alumno
                                    </button>
                                    <button type="button" class="btn btn-sm btn-return-loan" data-loan-id="${loan.id}" style="background:rgba(16, 185, 129, 0.08); border:1px solid rgba(16, 185, 129, 0.25); color:#10b981; padding:4px 8px; font-size:0.72rem; font-weight:600; border-radius:6px; cursor:pointer; display:inline-flex; align-items:center; gap:4px;">
                                        <i data-lucide="rotate-ccw" style="width:12px; height:12px;"></i> Registrar Devolución
                                    </button>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
        `;
    } else {
        borrowersHtml = `
            <div class="aesc-empty-banner">
                <i data-lucide="check-circle-2" style="width:24px; height:24px; flex-shrink:0; color:#10b981;"></i>
                <div>
                    <strong>Equipo 100% disponible en Pañol (Sin préstamos activos en este momento)</strong>
                    <div style="font-size:0.75rem; color:#047857; margin-top:2px;">No hay ningún alumno que tenga actualmente este equipo en su poder.</div>
                </div>
            </div>
        `;
    }
    
    // Solicitudes pendientes de retiro (Solicitado)
    let pendingHtml = '';
    if (pendingLoans.length > 0) {
        pendingHtml = `
            <div class="aesc-section" style="margin-top:4px;">
                <div class="aesc-section-title" style="color:#d97706;">
                    <i data-lucide="calendar" style="width:14px; height:14px; color:#d97706;"></i>
                    Solicitudes pendientes de retiro físico (${pendingLoans.length})
                </div>
                <div style="display:flex; flex-wrap:wrap; gap:8px;">
                    ${pendingLoans.map(p => `
                        <div style="background:#fffbeb; border:1px solid #fde68a; border-radius:6px; padding:6px 10px; font-size:0.74rem; display:inline-flex; align-items:center; gap:8px;">
                            <strong>${p.name}</strong> (${p.rut})
                            <span style="color:#92400e;">F. Retiro: ${p.progRetiro ? formatDisplayDate(p.progRetiro) : '-'}</span>
                            <button type="button" class="btn-deliver-loan" data-loan-id="${p.id}" style="background:var(--primary); color:#fff; border:none; border-radius:4px; padding:3px 8px; font-size:0.68rem; font-weight:700; cursor:pointer; display:inline-flex; align-items:center; gap:3px;">
                                <i data-lucide="check-square" style="width:11px; height:11px;"></i> Entregar
                            </button>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
    }
    
    // Mapeo de inventario físico (Códigos)
    let codesHtml = '';
    if (invItem.codes && Array.isArray(invItem.codes) && invItem.codes.length > 0) {
        codesHtml = `
            <div class="aesc-codes-inventory">
                <span style="font-weight:700; color:var(--text-secondary); margin-right:4px;">Estado de códigos de inventario:</span>
                ${invItem.codes.map(code => {
                    const activeLoan = activeLoans.find(l => l.code && l.code.trim().toUpperCase() === code.trim().toUpperCase());
                    if (activeLoan) {
                        return `<span class="aesc-code-chip chip-busy" title="En poder de ${activeLoan.name} (${activeLoan.rut})"><i data-lucide="user" style="width:11px; height:11px;"></i> ${code}: Prestado (${activeLoan.name.split(' ')[0]})</span>`;
                    } else {
                        return `<span class="aesc-code-chip chip-free" title="Disponible en pañol"><i data-lucide="check" style="width:11px; height:11px;"></i> ${code}: En Pañol</span>`;
                    }
                }).join('')}
            </div>
        `;
    }
    
    dom.adminEquipmentStatusCard.innerHTML = `
        <div class="aesc-header">
            <div class="aesc-title-group">
                <span class="aesc-category-badge">${cleanCategoryName(invItem.category)}</span>
                <h4 class="aesc-name">${invItem.name}</h4>
            </div>
            <div class="aesc-stock-pills">
                <span class="aesc-pill total">Total: <strong>${invItem.total}</strong></span>
                <span class="aesc-pill available">En Pañol: <strong>${invItem.available}</strong></span>
                <span class="aesc-pill borrowed">Prestados: <strong>${activeLoans.length}</strong></span>
                ${pendingLoans.length > 0 ? `<span class="aesc-pill pending">Solicitados: <strong>${pendingLoans.length}</strong></span>` : ''}
            </div>
        </div>
        <div class="aesc-body">
            ${borrowersHtml}
            ${pendingHtml}
            ${codesHtml}
        </div>
    `;
    
    dom.adminEquipmentStatusCard.classList.remove('hidden');
    
    // Delegar eventos de los botones dentro de la card
    dom.adminEquipmentStatusCard.querySelectorAll('.btn-contact-loan').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const id = e.currentTarget.getAttribute('data-loan-id');
            openContactModal(id);
        });
    });
    
    dom.adminEquipmentStatusCard.querySelectorAll('.btn-return-loan').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const id = e.currentTarget.getAttribute('data-loan-id');
            openReturnModal(id);
        });
    });
    
    dom.adminEquipmentStatusCard.querySelectorAll('.btn-deliver-loan').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const id = e.currentTarget.getAttribute('data-loan-id');
            openDeliveryModal(id);
        });
    });
    
    lucide.createIcons();
}

function toggleLoanItemsExpansion(loanId) {
    if (!loanId) return;
    if (appState.expandedLoanIds.has(loanId)) {
        appState.expandedLoanIds.delete(loanId);
    } else {
        appState.expandedLoanIds.add(loanId);
    }
    
    const isExp = appState.expandedLoanIds.has(loanId);
    const itemsExtra = document.getElementById(`loan-items-extra-${loanId}`);
    const codesExtra = document.getElementById(`loan-codes-extra-${loanId}`);
    const codesSummary = document.getElementById(`loan-codes-summary-${loanId}`);
    const toggleBtn = document.querySelector(`.btn-toggle-loan-items[data-loan-id="${loanId}"]`);
    
    if (itemsExtra) itemsExtra.classList.toggle('collapsed', !isExp);
    if (codesExtra) codesExtra.classList.toggle('collapsed', !isExp);
    if (codesSummary) codesSummary.classList.toggle('hidden', isExp);
    
    if (toggleBtn) {
        const hiddenCount = parseInt(toggleBtn.getAttribute('data-hidden-count')) || 0;
        toggleBtn.setAttribute('title', isExp ? 'Minimizar lista de equipos' : 'Ver todos los equipos');
        toggleBtn.innerHTML = `
            <i data-lucide="${isExp ? 'chevron-up' : 'chevron-down'}"></i>
            <span>${isExp ? 'Ver menos' : `+${hiddenCount} más (Ver todos)`}</span>
        `;
        if (window.lucide) lucide.createIcons();
    }
    
    updateToggleAllLoansButton();
}

function updateToggleAllLoansButton() {
    const btn = dom.btnToggleAllLoans;
    if (!btn) return;
    
    const grouped = groupLoansById(appState.loans);
    const loansWithMoreThan3 = grouped.filter(l => l.items && l.items.length > 3);
    
    if (loansWithMoreThan3.length === 0) {
        btn.classList.add('hidden');
        return;
    }
    btn.classList.remove('hidden');
    
    const allExpanded = loansWithMoreThan3.every(l => appState.expandedLoanIds.has(l.id));
    btn.setAttribute('title', allExpanded ? 'Minimizar todas las solicitudes a 3 equipos' : 'Desplegar todos los equipos en todas las solicitudes');
    btn.innerHTML = `
        <i data-lucide="${allExpanded ? 'chevrons-down-up' : 'chevrons-up-down'}" style="width:15px; height:15px;"></i>
        <span id="btn-toggle-all-loans-text">${allExpanded ? 'Minimizar Todo' : 'Expandir Todo'}</span>
    `;
    if (window.lucide) lucide.createIcons();
}

function toggleAllLoansExpansion() {
    const grouped = groupLoansById(appState.loans);
    const loansWithMoreThan3 = grouped.filter(l => l.items && l.items.length > 3);
    if (loansWithMoreThan3.length === 0) return;
    
    const allExpanded = loansWithMoreThan3.every(l => appState.expandedLoanIds.has(l.id));
    
    if (allExpanded) {
        appState.expandedLoanIds.clear();
    } else {
        loansWithMoreThan3.forEach(l => appState.expandedLoanIds.add(l.id));
    }
    
    renderAdminLoans(appState.activeAdminLoanFilter || "all");
}

function renderAdminLoans(filter = "all") {
    dom.adminLoansTableBody.innerHTML = '';
    
    const grouped = groupLoansById(appState.loans);
    
    // 1. Filtrar por estado de préstamo
    let filtered = grouped;
    if (filter === "solicitado") {
        filtered = grouped.filter(l => l.status === "Solicitado");
    } else if (filter === "retirado") {
        filtered = grouped.filter(l => l.status === "Retirado");
    } else if (filter === "returned") {
        filtered = grouped.filter(l => l.status === "Devuelto" || l.status === "Anulado");
    }
    
    // 2. Filtrado por Alumno (Nombre, RUT, Correo o ID)
    if (appState.adminLoanStudentFilter && appState.adminLoanStudentFilter.trim() !== '') {
        const rawQ = appState.adminLoanStudentFilter.trim().toLowerCase();
        const cleanQ = cleanRut(rawQ).toLowerCase();
        filtered = filtered.filter(l => {
            const nameMatch = l.name && l.name.toLowerCase().includes(rawQ);
            const rutRaw = l.rut ? l.rut.toLowerCase() : '';
            const rutClean = l.rut ? cleanRut(l.rut).toLowerCase() : '';
            const rutMatch = rutRaw.includes(rawQ) || (cleanQ.length > 2 && rutClean.includes(cleanQ));
            const emailMatch = l.email && l.email.toLowerCase().includes(rawQ);
            const idMatch = l.id && l.id.toLowerCase().includes(rawQ);
            return nameMatch || rutMatch || emailMatch || idMatch;
        });
    }

    // 3. Filtrado por Equipo y/o Categoría seleccionada
    if (appState.adminLoanEquipmentFilter) {
        const targetEq = appState.adminLoanEquipmentFilter.toLowerCase().trim();
        filtered = filtered.filter(l => 
            l.items && l.items.some(it => it.name && it.name.toLowerCase().trim() === targetEq)
        );
    } else if (appState.adminLoanCategoryFilter) {
        const targetCat = appState.adminLoanCategoryFilter.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
        filtered = filtered.filter(l => {
            return l.items && l.items.some(it => {
                const inv = appState.inventory.find(i => (i.name || '').toLowerCase().trim() === (it.name || '').toLowerCase().trim());
                if (inv) {
                    const invCat = cleanCategoryName(inv.category).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
                    return invCat === targetCat;
                }
                return false;
            });
        });
    }
    
    // Ordenamiento cronológico garantizado (el préstamo más reciente con mayor ID siempre primero)
    filtered = sortLoansChronological(filtered, true);
    
    if (filtered.length === 0) {
        let emptyMsg = "No hay solicitudes registradas.";
        if (appState.adminLoanStudentFilter && appState.adminLoanEquipmentFilter) {
            emptyMsg = `No se encontraron préstamos del alumno "${appState.adminLoanStudentFilter}" con el equipo "${appState.adminLoanEquipmentFilter}".`;
        } else if (appState.adminLoanStudentFilter) {
            emptyMsg = `No se encontraron préstamos para el alumno o RUT "${appState.adminLoanStudentFilter}".`;
        } else if (appState.adminLoanEquipmentFilter) {
            emptyMsg = `No se encontraron préstamos para "${appState.adminLoanEquipmentFilter}" con el filtro de estado actual.`;
        } else if (appState.adminLoanCategoryFilter) {
            emptyMsg = `No se encontraron préstamos en la categoría "${appState.adminLoanCategoryFilter}".`;
        }
        dom.adminLoansTableBody.innerHTML = `
            <tr>
                <td colspan="12" class="table-empty">
                    <i data-lucide="search-x"></i>
                    <p>${emptyMsg}</p>
                </td>
            </tr>
        `;
        lucide.createIcons();
        renderAdminEquipmentStatusCard();
        updateToggleAllLoansButton();
        return;
    }
    
    filtered.forEach(loan => {
        let actionBtn = '-';
        if (loan.status === 'Solicitado') {
            actionBtn = `
                <div class="action-buttons-cell" style="display:flex; gap:8px; justify-content:center;">
                    <button class="btn btn-primary btn-icon-only btn-deliver-loan" data-loan-id="${loan.id}" title="Confirmar Retiro Físico">
                        <i data-lucide="check-square"></i> Entregar
                    </button>
                    <button class="btn btn-danger btn-icon-only btn-cancel-loan" data-loan-id="${loan.id}" title="Anular Solicitud">
                        <i data-lucide="x-circle"></i> Anular
                    </button>
                </div>
            `;
        } else if (loan.status === 'Retirado') {
            actionBtn = `
                <div class="action-buttons-cell" style="display:flex; gap:8px; justify-content:center;">
                    <button class="btn btn-success btn-icon-only btn-return-loan" data-loan-id="${loan.id}" title="Registrar Devolución">
                        <i data-lucide="rotate-ccw"></i> Devolver
                    </button>
                    <button class="btn btn-danger btn-icon-only btn-cancel-loan" data-loan-id="${loan.id}" title="Anular Préstamo">
                        <i data-lucide="x-circle"></i> Anular
                    </button>
                </div>
            `;
        }
        
        const daysOverdue = getDaysOverdue(loan);
        const finalOverdue = loan.status === 'Retirado' ? daysOverdue : (loan.daysOverdue || 0);
        const isStudentMatch = Boolean(appState.adminLoanStudentFilter && appState.adminLoanStudentFilter.trim());
        
        const totalItems = (loan.items || []).length;
        const hasMoreThan3 = totalItems > 3;
        const hiddenItemsCount = totalItems - 3;
        
        // Si hay un filtro de equipo activo y el equipo coincide con algún ítem a partir del 4to, expandir automáticamente
        const hasMatchingHiddenItem = hasMoreThan3 && loan.items.slice(3).some(it => 
            appState.adminLoanEquipmentFilter && (it.name || '').trim().toLowerCase() === appState.adminLoanEquipmentFilter.toLowerCase()
        );
        const isExpanded = hasMoreThan3 && (appState.expandedLoanIds.has(loan.id) || hasMatchingHiddenItem);
        
        const visibleItems = hasMoreThan3 ? loan.items.slice(0, 3) : loan.items;
        const hiddenItems = hasMoreThan3 ? loan.items.slice(3) : [];
        
        const renderItemEntry = (it) => {
            const isMatch = appState.adminLoanEquipmentFilter && (it.name || '').trim().toLowerCase() === appState.adminLoanEquipmentFilter.toLowerCase();
            return `<span class="loan-item-entry ${isMatch ? 'match-highlight' : ''}">• ${it.name}</span>`;
        };
        
        const renderCodeEntry = (it) => {
            const isMatch = appState.adminLoanEquipmentFilter && (it.name || '').trim().toLowerCase() === appState.adminLoanEquipmentFilter.toLowerCase();
            let displayCode = it.code;
            let extraStyle = "";
            if ((it.status === "Anulado" || loan.status === "Anulado") && (displayCode === "Pte. Entrega" || !displayCode)) {
                displayCode = "Anulado";
                extraStyle = "background: rgba(239, 68, 68, 0.05); border-color: rgba(239, 68, 68, 0.15); color: var(--danger);";
            }
            return `<span class="loan-code-badge ${isMatch ? 'match-code-highlight' : ''}" style="${extraStyle}">${displayCode}</span>`;
        };
        
        const row = document.createElement('tr');
        row.innerHTML = `
            <td><strong>${loan.id}</strong></td>
            <td><code class="${isStudentMatch ? 'match-highlight' : ''}">${loan.rut}</code></td>
            <td>
                <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
                    <span class="${isStudentMatch ? 'match-highlight' : ''}">${loan.name}</span>
                    <button class="btn-icon-subtle btn-contact-loan" data-loan-id="${loan.id}" title="Contactar a ${loan.name} (${loan.email || ''})" style="background:rgba(2, 132, 199, 0.08); border:1px solid rgba(2, 132, 199, 0.25); border-radius:6px; color:#0284c7; cursor:pointer; padding:3px 6px; display:inline-flex; align-items:center; gap:3px; font-size:0.7rem; font-weight:600; flex-shrink:0; transition:all 0.2s;">
                        <i data-lucide="mail" style="width:12px; height:12px;"></i>
                    </button>
                </div>
            </td>
            <td>
                <div class="loan-items-list" id="loan-items-list-${loan.id}">
                    <div class="loan-items-primary">
                        ${visibleItems.map(renderItemEntry).join('')}
                    </div>
                    ${hasMoreThan3 ? `
                        <div class="loan-items-extra ${isExpanded ? '' : 'collapsed'}" id="loan-items-extra-${loan.id}">
                            ${hiddenItems.map(renderItemEntry).join('')}
                        </div>
                        <button type="button" class="btn-toggle-loan-items" data-loan-id="${loan.id}" data-hidden-count="${hiddenItemsCount}" title="${isExpanded ? 'Minimizar lista de equipos' : 'Ver todos los equipos'}">
                            <i data-lucide="${isExpanded ? 'chevron-up' : 'chevron-down'}"></i>
                            <span>${isExpanded ? 'Ver menos' : `+${hiddenItemsCount} más (Ver todos)`}</span>
                        </button>
                    ` : ''}
                    ${loan.subject ? `<small style="color:var(--text-secondary); font-size:0.72rem; font-weight:500; margin-top:2px;">Asig: ${loan.subject}</small>` : ''}
                    ${loan.obs ? `<small style="color:var(--text-secondary); font-style:italic; font-size:0.72rem; font-weight:500; margin-top:2px; word-break:break-word; max-width:200px; line-height:1.2; display:block;">Obs: ${loan.obs}</small>` : ''}
                    ${loan.obsReturn ? `<small style="color:var(--danger); font-style:italic; font-size:0.72rem; font-weight:500; margin-top:2px; word-break:break-word; max-width:200px; line-height:1.2; display:block;">Obs. Dev: ${loan.obsReturn}</small>` : ''}
                </div>
            </td>
            <td>
                <div class="loan-codes-list" id="loan-codes-list-${loan.id}">
                    <div class="loan-codes-primary">
                        ${visibleItems.map(renderCodeEntry).join('')}
                    </div>
                    ${hasMoreThan3 ? `
                        <div class="loan-codes-extra ${isExpanded ? '' : 'collapsed'}" id="loan-codes-extra-${loan.id}">
                            ${hiddenItems.map(renderCodeEntry).join('')}
                        </div>
                        <div class="loan-codes-summary ${isExpanded ? 'hidden' : ''}" id="loan-codes-summary-${loan.id}">
                            <span class="loan-code-badge loan-code-badge-more btn-toggle-loan-codes" data-loan-id="${loan.id}" title="Click para ver los ${totalItems} códigos">
                                +${hiddenItemsCount} cód.
                            </span>
                        </div>
                    ` : ''}
                </div>
            </td>
            <td>
                <div style="display:flex; flex-direction:column; align-items:flex-start;">
                    <span>${formatDisplayDate(loan.dateOut)}</span>
                </div>
            </td>
            <td>
                <div style="display:flex; flex-direction:column; align-items:flex-start;">
                    <span style="font-weight:600; color:var(--primary);">${loan.progRetiro ? formatDisplayDate(loan.progRetiro) : '-'}</span>
                </div>
            </td>
            <td>
                <div style="display:flex; flex-direction:column; align-items:flex-start;">
                    <span>${loan.status === 'Solicitado' ? '<span style="color:var(--text-secondary); font-style:italic;">Pendiente</span>' : formatDisplayDate(loan.dateDeliver || loan.dateOut)}</span>
                </div>
            </td>
            <td>
                <div style="display:flex; flex-direction:column; align-items:flex-start; gap: 2px;">
                    ${(() => {
                        const prevDate = loan.progDevolucion ? formatDisplayDate(loan.progDevolucion) : '-';
                        if (loan.status === 'Devuelto') {
                            return `
                                <span style="font-weight: 500; color: var(--success);">Devuelto: ${formatDisplayDate(loan.dateIn)}</span>
                                <small style="color: var(--text-secondary); font-size: 0.72rem;">Pactado: ${prevDate}</small>
                            `;
                        } else if (loan.status === 'Retirado') {
                            return `
                                <span style="font-weight: 500; color: var(--primary);">En Tránsito</span>
                                <small style="color: var(--text-secondary); font-size: 0.72rem;">Pactado: ${prevDate}</small>
                            `;
                        } else if (loan.status === 'Solicitado') {
                            return `
                                <span style="font-weight: 500; color: var(--text-secondary);">Pendiente</span>
                                <small style="color: var(--text-secondary); font-size: 0.72rem;">Pactado: ${prevDate}</small>
                            `;
                        } else {
                            return `<span style="color: var(--text-secondary); font-weight: 500;">-</span>`;
                        }
                    })()}
                </div>
            </td>
            <td>
                <div style="display:flex; flex-direction:column; align-items:flex-start;">
                    ${(() => {
                        if (loan.status === 'Solicitado' || loan.status === 'Anulado') {
                            return '<span style="color:var(--text-secondary); font-weight:500;">-</span>';
                        }
                        if (loan.status === 'Retirado') {
                            if (daysOverdue > 0) {
                                return `
                                    <span class="table-badge danger" style="background: rgba(239, 68, 68, 0.08); color: #ef4444; border: 1px solid rgba(239, 68, 68, 0.2); font-size: 0.7rem; font-weight: 700; display:flex; align-items:center; gap:3px; text-align:left; justify-content:flex-start; margin-left:0; width:fit-content;">
                                        <i data-lucide="alert-triangle" style="width:11px; height:11px; flex-shrink:0;"></i> +${daysOverdue} d atraso
                                    </span>
                                `;
                            } else {
                                if (loan.progDevolucion) {
                                    const progDate = parseDateString(loan.progDevolucion);
                                    if (progDate) {
                                        const now = new Date();
                                        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                                        progDate.setHours(0, 0, 0, 0);
                                        const diffTime = progDate - today;
                                        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                                        if (diffDays > 0) {
                                            return `
                                                <span class="table-badge success" style="background: rgba(16, 185, 129, 0.08); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.2); font-size: 0.7rem; font-weight: 700; display:flex; align-items:center; gap:3px; text-align:left; justify-content:flex-start; margin-left:0; width:fit-content;">
                                                    <i data-lucide="check" style="width:11px; height:11px; flex-shrink:0;"></i> Quedan ${diffDays} d
                                                </span>
                                            `;
                                        } else if (diffDays === 0) {
                                            return `
                                                <span class="table-badge warning" style="background: rgba(245, 158, 11, 0.08); color: #d97706; border: 1px solid rgba(245, 158, 11, 0.2); font-size: 0.7rem; font-weight: 700; display:flex; align-items:center; gap:3px; text-align:left; justify-content:flex-start; margin-left:0; width:fit-content;">
                                                    <i data-lucide="clock" style="width:11px; height:11px; flex-shrink:0;"></i> Vence hoy
                                                </span>
                                            `;
                                        }
                                    }
                                }
                                return '<span class="table-badge success" style="background: rgba(16, 185, 129, 0.08); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.2); font-size: 0.7rem; font-weight: 700;">A tiempo</span>';
                            }
                        }
                        if (loan.status === 'Devuelto') {
                            if (finalOverdue > 0) {
                                return `
                                    <span class="table-badge danger" style="background: rgba(239, 68, 68, 0.08); color: #ef4444; border: 1px solid rgba(239, 68, 68, 0.2); font-size: 0.7rem; font-weight: 700; display:flex; align-items:center; gap:3px; text-align:left; justify-content:flex-start; margin-left:0; width:fit-content;">
                                        <i data-lucide="alert-triangle" style="width:11px; height:11px; flex-shrink:0;"></i> Tarde (${finalOverdue} d)
                                    </span>
                                `;
                            } else {
                                return `
                                    <span class="table-badge success" style="background: rgba(16, 185, 129, 0.08); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.2); font-size: 0.7rem; font-weight: 700; display:flex; align-items:center; gap:3px; text-align:left; justify-content:flex-start; margin-left:0; width:fit-content;">
                                        <i data-lucide="check" style="width:11px; height:11px; flex-shrink:0;"></i> Al día (0 d)
                                    </span>
                                `;
                            }
                        }
                        return '-';
                    })()}
                </div>
            </td>
            <td>
                <div style="display:flex; flex-direction:column; align-items:center; gap:2px;">
                    <span class="table-badge ${loan.status.toLowerCase()}">${loan.status}</span>
                </div>
            </td>
            <td>${actionBtn}</td>
        `;
        
        if (loan.status === 'Solicitado') {
            row.querySelector('.btn-deliver-loan').addEventListener('click', (e) => {
                const id = e.currentTarget.getAttribute('data-loan-id');
                openDeliveryModal(id);
            });
            row.querySelector('.btn-cancel-loan').addEventListener('click', (e) => {
                const id = e.currentTarget.getAttribute('data-loan-id');
                processCancelLoan(id);
            });
        } else if (loan.status === 'Retirado') {
            row.querySelector('.btn-return-loan').addEventListener('click', (e) => {
                const id = e.currentTarget.getAttribute('data-loan-id');
                openReturnModal(id);
            });
            row.querySelector('.btn-cancel-loan').addEventListener('click', (e) => {
                const id = e.currentTarget.getAttribute('data-loan-id');
                processCancelLoan(id);
            });
        }
        
        row.querySelectorAll('.btn-contact-loan').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = e.currentTarget.getAttribute('data-loan-id');
                openContactModal(id);
            });
        });
        
        row.querySelectorAll('.btn-toggle-loan-items, .btn-toggle-loan-codes').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const id = e.currentTarget.getAttribute('data-loan-id');
                toggleLoanItemsExpansion(id);
            });
        });
        
        dom.adminLoansTableBody.appendChild(row);
    });
    
    lucide.createIcons();
    renderAdminEquipmentStatusCard();
    updateToggleAllLoansButton();
}

function renderSubjectsDropdown() {
    const select = document.getElementById('loan-subject');
    if (!select) return;
    
    select.innerHTML = '<option value="" disabled selected>Selecciona una asignatura...</option>';
    
    const subjects = appState.subjects && appState.subjects.length > 0
        ? appState.subjects
        : ["Periodismo Escrito", "Periodismo Radial", "Periodismo Televisivo", "Fotoperiodismo", "Comunicación Digital", "Cine y Documental", "Proyecto de Título", "Ninguna (Proyecto Personal)"];
        
    subjects.forEach(sub => {
        const option = document.createElement('option');
        option.value = sub;
        option.textContent = sub;
        select.appendChild(option);
    });
}

function updateCharts() {
    if (!appState.isAdminLoggedIn) return;
    
    // Configurar y poblar dinámicamente el selector de categorías del gráfico popular
    if (dom.chartPopularCategory) {
        const currentSelected = dom.chartPopularCategory.value;
        const categories = [...new Set(appState.inventory.map(item => item.category))].filter(Boolean);
        
        // Reconstruir opciones si cambiaron las categorías de los equipos
        const optionValues = Array.from(dom.chartPopularCategory.options).map(o => o.value);
        const categoriesChanged = categories.length !== optionValues.length - 1 || 
                                  !categories.every(cat => optionValues.includes(cat));
                                  
        if (categoriesChanged) {
            dom.chartPopularCategory.innerHTML = '<option value="all">Todas las Categorías</option>';
            categories.forEach(cat => {
                const opt = document.createElement('option');
                opt.value = cat;
                opt.textContent = cat;
                dom.chartPopularCategory.appendChild(opt);
            });
            
            if (categories.includes(currentSelected)) {
                dom.chartPopularCategory.value = currentSelected;
            } else {
                dom.chartPopularCategory.value = "all";
            }
        }
    }
    
    const selectedCat = dom.chartPopularCategory ? dom.chartPopularCategory.value : "all";
    
    const itemCounts = {};
    appState.loans.forEach(loan => {
        const invItem = appState.inventory.find(i => i.name.toLowerCase().trim() === loan.item.toLowerCase().trim());
        const category = invItem ? invItem.category : "Otros";
        
        if (selectedCat === "all" || category === selectedCat) {
            itemCounts[loan.item] = (itemCounts[loan.item] || 0) + 1;
        }
    });
    
    const sortedItems = Object.entries(itemCounts)
        .sort((a, b) => b[1] - a[1]);
        
    const popularLabels = sortedItems.map(item => item[0]);
    const popularData = sortedItems.map(item => item[1]);
    renderBarChart('chart-popular-items', 'popularItems', popularLabels, popularData, 'Préstamos Totales', '#4f46e5');
    
    const dayNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    const flowDays = { 'Lunes': 0, 'Martes': 0, 'Miércoles': 0, 'Jueves': 0, 'Viernes': 0, 'Sábado': 0, 'Domingo': 0 };
    
    appState.loans.forEach(loan => {
        if (loan.dateOut) {
            const cleanDate = loan.dateOut.split(' ')[0];
            const d = new Date(cleanDate);
            if (!isNaN(d.getDay())) {
                const dayName = dayNames[d.getDay()];
                flowDays[dayName] = (flowDays[dayName] || 0) + 1;
            }
        }
    });
    renderLineChart('chart-flow-days', 'flowDays', Object.keys(flowDays), Object.values(flowDays), 'Préstamos', '#7c3aed');
    
    const studentCounts = {};
    appState.loans.forEach(loan => {
        studentCounts[loan.name] = (studentCounts[loan.name] || 0) + 1;
    });
    
    const sortedStudents = Object.entries(studentCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5);
        
    const studentLabels = sortedStudents.map(s => s[0]);
    const studentData = sortedStudents.map(s => s[1]);
    renderHorizontalBarChart('chart-top-students', 'topStudents', studentLabels, studentData, 'Préstamos', '#10b981');

    // Préstamos por Asignatura (Doughnut)
    const subjectCounts = {};
    appState.loans.forEach(loan => {
        const sub = loan.subject || "No Especificada";
        subjectCounts[sub] = (subjectCounts[sub] || 0) + 1;
    });
    const sortedSubjects = Object.entries(subjectCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8);
    const subjectLabels = sortedSubjects.map(s => s[0]);
    const subjectData = sortedSubjects.map(s => s[1]);
    const subjectColors = ['#4f46e5', '#7c3aed', '#10b981', '#f59e0b', '#ef4444', '#06b6d4', '#ec4899', '#64748b'];
    renderDoughnutChart('chart-subject-distribution', 'subjectDistribution', subjectLabels, subjectData, subjectColors);
    
    // Cumplimiento y Retrasos (Doughnut)
    let devueltoOK = 0;
    let devueltoLate = 0;
    let retiradoOK = 0;
    let retiradoLate = 0;
    appState.loans.forEach(loan => {
        if (loan.status === "Devuelto") {
            if (isLoanReturnedLate(loan)) devueltoLate++;
            else devueltoOK++;
        } else if (loan.status === "Retirado") {
            if (getDaysOverdue(loan) > 0) retiradoLate++;
            else retiradoOK++;
        }
    });
    const complianceLabels = ["Devuelto a Tiempo", "Devuelto con Atraso", "Activo (A Tiempo)", "Activo (Atrasado)"];
    const complianceData = [devueltoOK, devueltoLate, retiradoOK, retiradoLate];
    const complianceColors = ["#10b981", "#f59e0b", "#3b82f6", "#ef4444"];
    renderDoughnutChart('chart-overdue-status', 'overdueStatus', complianceLabels, complianceData, complianceColors);
    
    // Tabla de Detalles de Alumnos con Mayor Demanda
    const groupedLoans = groupLoansById(appState.loans);
    const studentStats = {};
    
    groupedLoans.forEach(loan => {
        const key = loan.name;
        if (!studentStats[key]) {
            studentStats[key] = {
                name: loan.name,
                rut: loan.rut,
                total: 0,
                onTime: 0,
                late: 0,
                activeLate: 0
            };
        }
        
        studentStats[key].total++;
        
        if (loan.status === "Devuelto") {
            const finalOverdue = loan.daysOverdue || 0;
            if (finalOverdue > 0) {
                studentStats[key].late++;
            } else {
                studentStats[key].onTime++;
            }
        } else if (loan.status === "Retirado") {
            const daysOverdue = getDaysOverdue(loan);
            if (daysOverdue > 0) {
                studentStats[key].activeLate++;
                studentStats[key].late++; // También cuenta como entrega con retraso para las tasas de mora
            } else {
                studentStats[key].onTime++;
            }
        } else if (loan.status === "Solicitado") {
            studentStats[key].onTime++; // Se asume a tiempo temporalmente
        }
    });
    
    const sortedStudentsStats = Object.values(studentStats)
        .sort((a, b) => b.total - a.total)
        .slice(0, 5); // Tomamos el Top 5
        
    const tbody = document.getElementById('admin-top-students-table-body');
    if (tbody) {
        tbody.innerHTML = '';
        if (sortedStudentsStats.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:20px; color:var(--text-secondary);">No hay registros de alumnos.</td></tr>';
        } else {
            sortedStudentsStats.forEach(st => {
                const totalEvaluados = st.onTime + st.late;
                const tasaRetraso = totalEvaluados > 0 ? Math.round((st.late / totalEvaluados) * 100) : 0;
                
                let tasaColor = 'var(--success)';
                if (tasaRetraso > 50) tasaColor = 'var(--danger)';
                else if (tasaRetraso > 20) tasaColor = 'var(--warning)';
                
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td><strong>${st.name}</strong><br><small style="color:var(--text-secondary); font-size:0.72rem;">RUT: ${st.rut}</small></td>
                    <td><span class="loan-code-badge" style="background:rgba(79, 70, 229, 0.05); color:var(--primary); font-weight:700; font-size:0.75rem;">${st.total} pedidos</span></td>
                    <td><span style="color:var(--success); font-weight:600;">${st.onTime - st.activeLate}</span></td>
                    <td><span style="color:var(--danger); font-weight:600;">${st.late - st.activeLate}</span></td>
                    <td>
                        ${st.activeLate > 0 ? `
                            <span class="table-badge danger" style="background: rgba(239, 68, 68, 0.08); color: #ef4444; border: 1px solid rgba(239, 68, 68, 0.2); font-size: 0.65rem; font-weight:700;">
                                ${st.activeLate} activo(s)
                            </span>
                        ` : '<span style="color:var(--text-secondary); font-size:0.8rem;">-</span>'}
                    </td>
                    <td>
                        <span style="color:${tasaColor}; font-weight:700;">${tasaRetraso}%</span>
                    </td>
                `;
                tbody.appendChild(tr);
            });
        }
    }
}

function renderBarChart(canvasId, chartKey, labels, data, label, color) {
    const ctx = document.getElementById(canvasId).getContext('2d');
    if (charts[chartKey]) charts[chartKey].destroy();
    
    charts[chartKey] = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: label,
                data: data,
                backgroundColor: color + '22',
                borderColor: color,
                borderWidth: 2,
                borderRadius: 4,
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                y: { grid: { color: '#f1f5f9' }, ticks: { color: '#64748b', stepSize: 1 } },
                x: { grid: { display: false }, ticks: { color: '#64748b' } }
            }
        }
    });
}

function renderLineChart(canvasId, chartKey, labels, data, label, color) {
    const ctx = document.getElementById(canvasId).getContext('2d');
    if (charts[chartKey]) charts[chartKey].destroy();
    
    charts[chartKey] = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: label,
                data: data,
                borderColor: color,
                backgroundColor: color + '11',
                fill: true,
                tension: 0.35,
                borderWidth: 3,
                pointBackgroundColor: color,
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                y: { grid: { color: '#f1f5f9' }, ticks: { color: '#64748b', stepSize: 1 } },
                x: { grid: { display: false }, ticks: { color: '#64748b' } }
            }
        }
    });
}

function renderHorizontalBarChart(canvasId, chartKey, labels, data, label, color) {
    const ctx = document.getElementById(canvasId).getContext('2d');
    if (charts[chartKey]) charts[chartKey].destroy();
    
    charts[chartKey] = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: label,
                data: data,
                backgroundColor: color + '22',
                borderColor: color,
                borderWidth: 2,
                borderRadius: 4,
            }]
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                x: { grid: { color: '#f1f5f9' }, ticks: { color: '#64748b', stepSize: 1 } },
                y: { grid: { display: false }, ticks: { color: '#64748b' } }
            }
        }
    });
}

function getAvailableCategories() {
    const list = [];
    if (appState.categories && Array.isArray(appState.categories)) {
        list.push(...appState.categories.map(cleanCategoryName));
    }
    if (appState.inventory && Array.isArray(appState.inventory)) {
        appState.inventory.forEach(item => {
            const c = cleanCategoryName(item.category);
            if (c) list.push(c);
        });
    }
    if (list.length === 0) {
        list.push("Cámaras", "Trípodes", "Audio", "Luces");
    }
    
    // Desduplicar sin distinguir tildes/mayúsculas pero preservando el formato canónico
    const unique = [];
    const seen = new Set();
    list.forEach(c => {
        const norm = c.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        if (!seen.has(norm) && norm !== "") {
            seen.add(norm);
            unique.push(c.trim());
        }
    });

    // Asegurar que Cámaras esté siempre de primera posición
    const camIdx = unique.findIndex(c => 
        c.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim() === "camaras"
    );
    if (camIdx > 0) {
        const [camCat] = unique.splice(camIdx, 1);
        unique.unshift(camCat);
    }

    return unique;
}

function renderCategoryDropdown(selectedCat = null) {
    const select = document.getElementById('eq-category');
    if (!select) return;
    
    const categories = getAvailableCategories();
    const currentVal = selectedCat || select.value;
    
    select.innerHTML = '<option value="" disabled>Selecciona una categoría...</option>';
    categories.forEach(cat => {
        const opt = document.createElement('option');
        opt.value = cat;
        opt.textContent = cat;
        select.appendChild(opt);
    });
    
    // Opción para registrar nueva categoría
    const newOpt = document.createElement('option');
    newOpt.value = '__NEW__';
    newOpt.textContent = '➕ Agregar Nueva Categoría...';
    newOpt.style.fontWeight = '700';
    newOpt.style.color = 'var(--primary)';
    select.appendChild(newOpt);
    
    if (currentVal && categories.includes(currentVal)) {
        select.value = currentVal;
    } else if (categories.length > 0) {
        select.value = categories[0];
    }
    
    const newCatWrapper = document.getElementById('new-category-wrapper');
    if (newCatWrapper && select.value !== '__NEW__') {
        newCatWrapper.style.display = 'none';
        const newCatInput = document.getElementById('eq-new-category');
        if (newCatInput) newCatInput.value = '';
    }
}

function renderAdminConfigLists() {
    renderAdminEquipmentStockModule();
    renderAdminStudentsList();
    renderCategoryDropdown();
}

function renderAdminEquipmentList() {
    if (dom.adminEquipmentList) {
        dom.adminEquipmentList.innerHTML = '';
        if (appState.inventory.length === 0) {
            dom.adminEquipmentList.innerHTML = '<li class="table-empty"><p>No hay equipos registrados.</p></li>';
        } else {
            appState.inventory.forEach(item => {
                const li = document.createElement('li');
                li.className = 'admin-list-item';
                li.innerHTML = `
                    <div class="admin-item-info">
                        <h5>${item.name}</h5>
                        <p>Categoría: ${item.category} | Stock Total: ${item.total} (Disp: ${item.available})</p>
                    </div>
                    <button class="btn-delete-item" data-id="${item.id}" data-name="${item.name}">
                        <i data-lucide="trash-2"></i>
                    </button>
                `;
                li.querySelector('.btn-delete-item').addEventListener('click', (e) => {
                    const id = parseInt(e.currentTarget.getAttribute('data-id'));
                    const name = e.currentTarget.getAttribute('data-name');
                    deleteEquipmentConfig(id, name);
                });
                dom.adminEquipmentList.appendChild(li);
            });
        }
    }
    renderAdminEquipmentStockModule();
}

function getActiveLoansCountByItemName(name) {
    if (!name || !appState.loans) return 0;
    const clean = normalizeEquipName(name);
    return appState.loans.filter(l => 
        (l.status === 'Solicitado' || l.status === 'Retirado') && 
        normalizeEquipName(l.item || '') === clean
    ).length;
}

function renderAdminEquipmentStockModule() {
    if (!dom.adminEquipmentStockContainer) return;
    
    // 1. Calcular KPIs globales de inventario
    const totalModels = appState.inventory.length;
    let totalUnits = 0;
    let availableUnits = 0;
    let maintenanceUnits = 0;
    let decommissionedUnits = 0;
    
    appState.inventory.forEach(i => {
        totalUnits += (parseInt(i.total) || 0);
        availableUnits += (parseInt(i.available) || 0);
        maintenanceUnits += (parseInt(i.maintenance) || 0);
        decommissionedUnits += (parseInt(i.decommissioned) || 0);
    });
    
    const activeLoanItems = appState.loans.filter(l => l.status === "Retirado" || l.status === "Solicitado");
    const loanedUnits = activeLoanItems.length;

    if (dom.kpiEqModels) dom.kpiEqModels.textContent = totalModels;
    if (dom.kpiEqTotalUnits) dom.kpiEqTotalUnits.textContent = totalUnits;
    if (dom.kpiEqAvailableUnits) dom.kpiEqAvailableUnits.textContent = availableUnits;
    if (dom.kpiEqLoanedUnits) dom.kpiEqLoanedUnits.textContent = loanedUnits;
    if (dom.kpiEqMaintenanceUnits) dom.kpiEqMaintenanceUnits.textContent = maintenanceUnits;
    if (dom.kpiEqDecommissionedUnits) dom.kpiEqDecommissionedUnits.textContent = decommissionedUnits;

    // 2. Poblar dropdown de categorías del módulo de inventario
    if (dom.adminEqCategoryFilter) {
        const currentSelected = appState.adminEqCategory || 'all';
        const uniqueCategories = [...new Set(appState.inventory.map(i => cleanCategoryName(i.category)))].filter(Boolean).sort();
        dom.adminEqCategoryFilter.innerHTML = '<option value="all">Todas las Categorías</option>' + 
            uniqueCategories.map(cat => `<option value="${escapeHtml(cat)}" ${cat === currentSelected ? 'selected' : ''}>${escapeHtml(cat)}</option>`).join('');
    }

    // 3. Conteo de filtros de estado
    let countAll = appState.inventory.length;
    let countAvailable = 0;
    let countInLoan = 0;
    let countMaint = 0;
    let countOut = 0;

    appState.inventory.forEach(item => {
        const itemActiveLoans = getActiveLoansCountByItemName(item.name);
        const itemMaint = parseInt(item.maintenance) || 0;
        const itemAvail = parseInt(item.available) || 0;
        
        if (itemAvail > 0) countAvailable++;
        if (itemActiveLoans > 0) countInLoan++;
        if (itemMaint > 0) countMaint++;
        if (itemAvail <= 0) countOut++;
    });

    if (dom.countEqAll) dom.countEqAll.textContent = countAll;
    if (dom.countEqAvailable) dom.countEqAvailable.textContent = countAvailable;
    if (dom.countEqLoan) dom.countEqLoan.textContent = countInLoan;
    if (dom.countEqMaintenance) dom.countEqMaintenance.textContent = countMaint;
    if (dom.countEqOut) dom.countEqOut.textContent = countOut;

    // 4. Filtrar inventario
    const query = (appState.adminEqSearch || '').trim().toLowerCase();
    const catFilter = appState.adminEqCategory || 'all';
    const statusFilter = appState.adminEqStatus || 'all';

    const filtered = appState.inventory.filter(item => {
        const cleanName = (item.name || '').toLowerCase();
        const cleanCat = (item.category || '').toLowerCase();
        const codesStr = (item.codes || []).join(' ').toLowerCase();

        // Búsqueda de texto
        if (query) {
            const matchesQuery = cleanName.includes(query) || cleanCat.includes(query) || codesStr.includes(query);
            if (!matchesQuery) return false;
        }

        // Filtro de categoría
        if (catFilter !== 'all') {
            if (cleanCategoryName(item.category) !== catFilter) return false;
        }

        // Filtro de estado
        const itemActiveLoans = getActiveLoansCountByItemName(item.name);
        const itemMaint = parseInt(item.maintenance) || 0;
        const itemAvail = parseInt(item.available) || 0;

        if (statusFilter === 'available' && itemAvail <= 0) return false;
        if (statusFilter === 'in_loan' && itemActiveLoans <= 0) return false;
        if (statusFilter === 'maintenance' && itemMaint <= 0) return false;
        if (statusFilter === 'out_of_stock' && itemAvail > 0) return false;

        return true;
    });

    // 5. Renderizar tarjetas
    dom.adminEquipmentStockContainer.innerHTML = '';
    if (filtered.length === 0) {
        dom.adminEquipmentStockContainer.innerHTML = `
            <div style="grid-column: 1 / -1; padding: 40px 20px; text-align: center; color: var(--text-secondary); background: #f8fafc; border-radius: 8px; border: 1px dashed #cbd5e1;">
                <i data-lucide="package-search" style="width: 44px; height: 44px; margin-bottom: 12px; color: #94a3b8;"></i>
                <h4 style="margin: 0 0 6px 0; font-size: 1rem; color: var(--text-primary); font-weight: 700;">No se encontraron equipos</h4>
                <p style="margin: 0; font-size: 0.85rem;">Prueba ajustando los términos de búsqueda o los filtros de categoría y estado.</p>
            </div>
        `;
        lucide.createIcons();
        return;
    }

    filtered.forEach(item => {
        const itemTotal = parseInt(item.total) || 0;
        const itemAvail = parseInt(item.available) || 0;
        const itemMaint = parseInt(item.maintenance) || 0;
        const itemDecom = parseInt(item.decommissioned) || 0;
        const itemActiveLoans = getActiveLoansCountByItemName(item.name);

        const availPct = itemTotal > 0 ? Math.min(100, Math.round((itemAvail / itemTotal) * 100)) : 0;
        const loanPct = itemTotal > 0 ? Math.min(100, Math.round((itemActiveLoans / itemTotal) * 100)) : 0;
        const maintPct = itemTotal > 0 ? Math.min(100, Math.round((itemMaint / itemTotal) * 100)) : 0;

        const card = document.createElement('div');
        card.className = 'equipment-stock-card';
        card.innerHTML = `
            <div class="equipment-stock-header">
                ${item.image ? `<img src="${item.image}" alt="${escapeHtml(item.name)}" class="equipment-stock-thumb" onerror="this.onerror=null; this.src='BOYA%20K2%20MANO%202.jpeg';">` : `<div class="equipment-stock-thumb"><i data-lucide="camera" style="width:24px; height:24px;"></i></div>`}
                <div class="equipment-stock-meta">
                    <span class="equipment-category-pill">${escapeHtml(item.category || 'Otros')}</span>
                    <h4 class="equipment-stock-title" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</h4>
                    <div class="stock-badges-row">
                        <span class="stock-pill stock-pill-total" title="Stock Total">Total: ${itemTotal}</span>
                        <span class="stock-pill stock-pill-available ${itemAvail <= 0 ? 'zero' : ''}" title="Unidades disponibles en pañol">
                            ${itemAvail <= 0 ? 'Agotado (0)' : `Disp: ${itemAvail}`}
                        </span>
                        ${itemActiveLoans > 0 ? `<span class="stock-pill stock-pill-loaned" title="Unidades actualmente prestadas">Prestados: ${itemActiveLoans}</span>` : ''}
                        ${itemMaint > 0 ? `<span class="stock-pill stock-pill-maintenance" title="Unidades en taller o mantención">En Taller: ${itemMaint}</span>` : ''}
                        ${itemDecom > 0 ? `<span class="stock-pill stock-pill-decommissioned" title="Unidades dadas de baja">Bajas: ${itemDecom}</span>` : ''}
                    </div>
                </div>
            </div>

            <div class="stock-progress-container" title="Disponibles: ${itemAvail} | Prestados: ${itemActiveLoans} | Mantención: ${itemMaint}">
                <div class="stock-prog-available" style="width: ${availPct}%;"></div>
                <div class="stock-prog-loaned" style="width: ${loanPct}%;"></div>
                <div class="stock-prog-maint" style="width: ${maintPct}%;"></div>
            </div>

            <div>
                <span style="font-size:0.7rem; font-weight:700; color:var(--text-secondary); text-transform:uppercase; letter-spacing:0.5px; display:block; margin-bottom:4px;">
                    Códigos Asignados (${(item.codes || []).length}):
                </span>
                <div class="stock-codes-box">
                    ${(item.codes && item.codes.length > 0) ? item.codes.map(c => {
                        const cleanCode = c.trim().toUpperCase();
                        const isMaintCode = (item.maintenanceNotes || []).some(m => (m.code || '').trim().toUpperCase() === cleanCode);
                        const isLoanedCode = appState.loans.some(l => (l.status === 'Retirado') && (l.code || '').trim().toUpperCase() === cleanCode);
                        let cls = '';
                        let tip = 'Disponible';
                        if (isMaintCode) { cls = 'is-maint'; tip = 'En Mantención'; }
                        else if (isLoanedCode) { cls = 'is-loaned'; tip = 'En Préstamo'; }
                        return `<span class="equipment-code-chip ${cls}" title="${tip}">${escapeHtml(cleanCode)}</span>`;
                    }).join('') : '<span style="font-size:0.75rem; color:var(--text-secondary); font-style:italic;">Sin códigos individuales</span>'}
                </div>
            </div>

            <div class="equipment-card-actions">
                <button type="button" class="btn-card-action btn-action-maint" data-action="maintenance" data-id="${item.id}" title="Enviar a taller o reintegrar unidades reparadas">
                    <i data-lucide="wrench"></i> Mantención
                </button>
                <button type="button" class="btn-card-action btn-action-decom" data-action="decommission" data-id="${item.id}" title="Dar de baja unidades rotas o extraviadas">
                    <i data-lucide="archive"></i> De Baja
                </button>
                <button type="button" class="btn-card-action btn-action-edit" data-action="edit" data-id="${item.id}" title="Editar datos y ajustar stock">
                    <i data-lucide="edit-3"></i> Editar
                </button>
                <button type="button" class="btn-card-action btn-action-del" data-action="delete" data-id="${item.id}" data-name="${escapeHtml(item.name)}" title="Eliminar equipo del catálogo">
                    <i data-lucide="trash-2"></i>
                </button>
            </div>
        `;

        card.querySelector('[data-action="maintenance"]').addEventListener('click', () => openMaintenanceModal(item));
        card.querySelector('[data-action="decommission"]').addEventListener('click', () => openDecommissionModal(item));
        card.querySelector('[data-action="edit"]').addEventListener('click', () => openEditEquipmentModal(item));
        card.querySelector('[data-action="delete"]').addEventListener('click', () => deleteEquipmentConfig(item.id, item.name));

        dom.adminEquipmentStockContainer.appendChild(card);
    });

    lucide.createIcons();
}

function openMaintenanceModal(item) {
    appState.currentMaintItem = item;
    
    document.getElementById('maint-equipment-id').value = item.id;
    document.getElementById('maint-equipment-name').value = item.name;
    document.getElementById('maint-modal-item-name').textContent = item.name;
    document.getElementById('maint-modal-category-badge').textContent = item.category || 'Equipo';
    document.getElementById('maint-modal-total-count').textContent = item.total || 0;
    document.getElementById('maint-modal-available-count').textContent = item.available || 0;
    document.getElementById('maint-modal-current-maint-count').textContent = item.maintenance || 0;
    document.getElementById('maint-count-badge').textContent = item.maintenance || 0;

    const codeSelect = document.getElementById('maint-send-code');
    codeSelect.innerHTML = '<option value="">Descontar 1 unidad disponible (sin código específico)</option>';
    if (item.codes && Array.isArray(item.codes)) {
        item.codes.forEach(c => {
            const cleanC = c.trim().toUpperCase();
            const isAlreadyMaint = (item.maintenanceNotes || []).some(m => (m.code || '').trim().toUpperCase() === cleanC);
            if (!isAlreadyMaint) {
                codeSelect.innerHTML += `<option value="${escapeHtml(cleanC)}">Unidad código: ${escapeHtml(cleanC)}</option>`;
            }
        });
    }

    document.getElementById('maint-send-reason').value = '';
    renderMaintenanceActiveRecords(item);
    showMaintView('send');

    dom.modalMaintenance.classList.remove('hidden');
    lucide.createIcons();
}

function showMaintView(view) {
    if (!dom.btnTabSendMaint || !dom.btnTabViewMaint) return;
    if (view === 'send') {
        dom.btnTabSendMaint.classList.add('active');
        dom.btnTabViewMaint.classList.remove('active');
        dom.maintViewSend.classList.remove('hidden');
        dom.maintViewList.classList.add('hidden');
    } else {
        dom.btnTabSendMaint.classList.remove('active');
        dom.btnTabViewMaint.classList.add('active');
        dom.maintViewSend.classList.add('hidden');
        dom.maintViewList.classList.remove('hidden');
    }
}

function renderMaintenanceActiveRecords(item) {
    const listEl = document.getElementById('maint-active-records-list');
    if (!listEl) return;
    listEl.innerHTML = '';
    const records = item.maintenanceNotes || [];

    if (records.length === 0) {
        listEl.innerHTML = `
            <div style="padding: 24px; text-align: center; color: var(--text-secondary); font-size: 0.82rem;">
                <i data-lucide="check-circle" style="width: 28px; height: 28px; color: #10b981; margin-bottom: 6px;"></i>
                <p style="margin: 0;">No hay unidades registradas en mantención para este equipo.</p>
            </div>
        `;
        lucide.createIcons();
        return;
    }

    records.forEach((rec, idx) => {
        const row = document.createElement('div');
        row.className = 'maint-record-card';
        row.innerHTML = `
            <div class="maint-record-info">
                <strong style="color:var(--text-primary); font-size:0.85rem;">
                    ${rec.code ? `Código: ${escapeHtml(rec.code)}` : '1 Unidad en Taller'}
                </strong>
                <span style="color:var(--text-secondary); font-size:0.75rem;">Motivo: ${escapeHtml(rec.reason || 'Sin detalle')}</span>
                <span style="color:#94a3b8; font-size:0.7rem;">Fecha ingreso: ${escapeHtml(rec.date || 'Reciente')}</span>
            </div>
            <button type="button" class="btn btn-secondary btn-reintegrate" data-index="${idx}" style="font-size:0.75rem; padding:6px 10px; color:#059669; border-color:#10b981; font-weight:700; white-space:nowrap;">
                <i data-lucide="check-circle-2" style="width:14px; height:14px;"></i> Reintegrar
            </button>
        `;
        row.querySelector('.btn-reintegrate').addEventListener('click', () => {
            confirmReturnFromMaintenance(item, idx);
        });
        listEl.appendChild(row);
    });
    lucide.createIcons();
}

async function confirmSendToMaintenance(e) {
    e.preventDefault();
    const item = appState.currentMaintItem;
    if (!item) return;

    if (item.available <= 0) {
        showToast("No hay unidades disponibles en pañol para enviar a mantención.", "warning");
        return;
    }

    const selectedCode = document.getElementById('maint-send-code').value.trim();
    const reason = document.getElementById('maint-send-reason').value.trim();

    if (!reason) {
        showToast("Por favor ingresa el motivo o diagnóstico del fallo.", "warning");
        return;
    }

    item.available = Math.max(0, item.available - 1);
    item.maintenance = (parseInt(item.maintenance) || 0) + 1;
    if (!Array.isArray(item.maintenanceNotes)) item.maintenanceNotes = [];

    const newRecord = {
        id: 'm_' + Date.now(),
        code: selectedCode,
        reason: reason,
        date: getNowFormatted()
    };
    item.maintenanceNotes.push(newRecord);

    showToast(`Unidad de "${item.name}" enviada a mantención.`, "info");
    dom.modalMaintenance.classList.add('hidden');

    await saveEquipmentUpdateToBackend(item);
    renderAdminEquipmentStockModule();
    renderLoansModule();
}

async function confirmReturnFromMaintenance(item, recordIndex) {
    if (!confirm(`¿Confirmas que esta unidad de "${item.name}" fue reparada y se reintegra disponible al pañol?`)) return;

    if (Array.isArray(item.maintenanceNotes) && item.maintenanceNotes[recordIndex]) {
        item.maintenanceNotes.splice(recordIndex, 1);
    }
    item.maintenance = Math.max(0, (parseInt(item.maintenance) || 1) - 1);
    item.available = Math.min(item.total, (parseInt(item.available) || 0) + 1);

    showToast(`Unidad de "${item.name}" reintegrada con éxito al stock disponible.`, "success");
    dom.modalMaintenance.classList.add('hidden');

    await saveEquipmentUpdateToBackend(item);
    renderAdminEquipmentStockModule();
    renderLoansModule();
}

function openDecommissionModal(item) {
    appState.currentDecomItem = item;
    document.getElementById('decom-equipment-id').value = item.id;
    document.getElementById('decom-equipment-name').value = item.name;
    document.getElementById('decom-modal-item-name').textContent = item.name;
    document.getElementById('decom-reason').value = '';

    const codeSelect = document.getElementById('decom-code');
    codeSelect.innerHTML = '<option value="">Descontar 1 unidad sin código asignado</option>';
    if (item.codes && Array.isArray(item.codes)) {
        item.codes.forEach(c => {
            codeSelect.innerHTML += `<option value="${escapeHtml(c.trim().toUpperCase())}">Unidad código: ${escapeHtml(c.trim().toUpperCase())}</option>`;
        });
    }

    dom.modalDecommission.classList.remove('hidden');
    lucide.createIcons();
}

async function confirmDecommissionUnit(e) {
    e.preventDefault();
    const item = appState.currentDecomItem;
    if (!item) return;

    const code = document.getElementById('decom-code').value.trim();
    const fromState = document.getElementById('decom-from-state').value;
    const reason = document.getElementById('decom-reason').value.trim();

    if (!reason) {
        showToast("Ingresa el motivo detallado de la baja.", "warning");
        return;
    }

    if (!confirm(`¿Estás 100% seguro de dar de baja definitiva esta unidad de "${item.name}"? Esta acción no se puede deshacer.`)) {
        return;
    }

    item.total = Math.max(0, (parseInt(item.total) || 1) - 1);
    if (fromState === 'maintenance') {
        item.maintenance = Math.max(0, (parseInt(item.maintenance) || 1) - 1);
        if (Array.isArray(item.maintenanceNotes) && code) {
            item.maintenanceNotes = item.maintenanceNotes.filter(m => (m.code || '').trim().toUpperCase() !== code.toUpperCase());
        }
    } else {
        item.available = Math.max(0, (parseInt(item.available) || 1) - 1);
    }

    item.decommissioned = (parseInt(item.decommissioned) || 0) + 1;
    if (!Array.isArray(item.decommissionedNotes)) item.decommissionedNotes = [];

    item.decommissionedNotes.push({
        id: 'd_' + Date.now(),
        code: code,
        reason: reason,
        fromState: fromState,
        date: getNowFormatted()
    });

    if (code && Array.isArray(item.codes)) {
        item.codes = item.codes.filter(c => c.trim().toUpperCase() !== code.toUpperCase());
    }

    showToast(`Unidad de "${item.name}" dada de baja correctamente.`, "info");
    dom.modalDecommission.classList.add('hidden');

    await saveEquipmentUpdateToBackend(item);
    renderAdminEquipmentStockModule();
    renderLoansModule();
}

function openEditEquipmentModal(item) {
    appState.currentEditItem = item;
    document.getElementById('edit-eq-id').value = item.id;
    document.getElementById('edit-eq-original-name').value = item.name;
    document.getElementById('edit-eq-name').value = item.name;
    
    const catSelect = document.getElementById('edit-eq-category');
    catSelect.innerHTML = '';
    const uniqueCategories = [...new Set(appState.inventory.map(i => cleanCategoryName(i.category)))].filter(Boolean).sort();
    uniqueCategories.forEach(cat => {
        catSelect.innerHTML += `<option value="${escapeHtml(cat)}" ${cat === item.category ? 'selected' : ''}>${escapeHtml(cat)}</option>`;
    });

    document.getElementById('edit-eq-total').value = item.total || 0;
    document.getElementById('edit-eq-available').value = item.available || 0;
    document.getElementById('edit-eq-codes').value = (item.codes || []).join(', ');
    document.getElementById('edit-eq-image').value = item.image || '';
    document.getElementById('edit-eq-description').value = item.description || '';

    dom.modalEditEquipment.classList.remove('hidden');
    lucide.createIcons();
}

async function confirmSaveEditEquipment(e) {
    e.preventDefault();
    const item = appState.currentEditItem;
    if (!item) return;

    const originalName = document.getElementById('edit-eq-original-name').value;
    const newName = document.getElementById('edit-eq-name').value.trim();
    const newCategory = cleanCategoryName(document.getElementById('edit-eq-category').value);
    const newTotal = parseInt(document.getElementById('edit-eq-total').value) || 0;
    const newAvail = parseInt(document.getElementById('edit-eq-available').value) || 0;
    const codesRaw = document.getElementById('edit-eq-codes').value.trim();
    const newCodes = codesRaw ? codesRaw.split(',').map(c => c.trim().toUpperCase()).filter(Boolean) : [];
    const newImage = getDirectImageUrl(document.getElementById('edit-eq-image').value.trim());
    const newDesc = document.getElementById('edit-eq-description').value.trim();

    if (!newName) {
        showToast("El nombre del equipo no puede estar vacío.", "warning");
        return;
    }

    item.name = newName;
    item.category = newCategory;
    item.total = newTotal;
    item.available = newAvail;
    item.codes = newCodes;
    item.image = newImage;
    item.description = newDesc;

    showToast(`Equipo "${newName}" actualizado con éxito.`, "success");
    dom.modalEditEquipment.classList.add('hidden');

    await saveEquipmentUpdateToBackend(item, originalName);
    renderAdminEquipmentStockModule();
    renderLoansModule();
}

function openAddEquipmentModal() {
    if (!dom.modalAddEquipment) return;
    
    if (dom.modalEqCategory) {
        const uniqueCategories = [...new Set(appState.inventory.map(i => cleanCategoryName(i.category)))].filter(Boolean).sort();
        dom.modalEqCategory.innerHTML = uniqueCategories.map(cat => `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`).join('');
    }
    if (dom.modalNewCategoryWrapper) dom.modalNewCategoryWrapper.style.display = 'none';
    if (dom.modalEqNewCategory) dom.modalEqNewCategory.value = '';
    
    dom.modalAddEquipment.classList.remove('hidden');
    lucide.createIcons();
}

async function saveEquipmentFromModal() {
    const name = document.getElementById('modal-eq-name').value.trim();
    const selectCat = document.getElementById('modal-eq-category').value;
    const newCatInput = document.getElementById('modal-eq-new-category');
    const newCatWrapper = document.getElementById('modal-new-category-wrapper');
    
    let category = selectCat;
    if (newCatWrapper && newCatWrapper.style.display !== 'none') {
        const typedCat = newCatInput ? newCatInput.value.trim() : '';
        if (!typedCat) {
            showToast("Por favor escribe el nombre de la nueva categoría.", "warning");
            if (newCatInput) newCatInput.focus();
            return;
        }
        category = typedCat.charAt(0).toUpperCase() + typedCat.slice(1);
    }
    
    if (!category) {
        showToast("Selecciona o escribe una categoría.", "warning");
        return;
    }
    
    const total = parseInt(document.getElementById('modal-eq-qty').value);
    const codesRaw = document.getElementById('modal-eq-codes').value.trim();
    const codes = codesRaw ? codesRaw.split(',').map(c => c.trim().toUpperCase()).filter(Boolean) : [];
    const imageRaw = document.getElementById('modal-eq-image') ? document.getElementById('modal-eq-image').value.trim() : '';
    const image = getDirectImageUrl(imageRaw);
    const description = document.getElementById('modal-eq-description') ? document.getElementById('modal-eq-description').value.trim() : '';
    
    if (!name || isNaN(total) || total <= 0) {
        showToast("Completa los campos requeridos correctamente.", "warning");
        return;
    }
    
    const cleanCat = cleanCategoryName(category);
    const newId = appState.inventory.length > 0 ? Math.max(...appState.inventory.map(i => parseInt(i.id) || 0)) + 1 : 1;
    const newEquipment = {
        id: newId,
        category: cleanCat,
        name: name,
        total: total,
        available: total,
        maintenance: 0,
        decommissioned: 0,
        maintenanceNotes: [],
        decommissionedNotes: [],
        codes: codes,
        image: image,
        description: description
    };
    
    appState.inventory.push(newEquipment);
    if (!appState.categories.some(c => cleanCategoryName(c) === cleanCat)) {
        appState.categories.push(cleanCat);
    }

    if (dom.modalAddEquipment) dom.modalAddEquipment.classList.add('hidden');
    if (dom.formAddEquipmentModal) dom.formAddEquipmentModal.reset();
    if (dom.modalNewCategoryWrapper) dom.modalNewCategoryWrapper.style.display = 'none';

    showToast(`Equipo "${name}" guardado exitosamente.`, "success");
    await saveEquipmentUpdateToBackend(newEquipment);

    renderAdminEquipmentStockModule();
    renderLoansModule();
    renderAdminLoanEquipmentFilters();
    updateAdminDashboard();
}

async function saveEquipmentUpdateToBackend(item, originalName) {
    const payload = {
        originalName: originalName || item.name,
        name: item.name,
        category: item.category,
        total: item.total,
        available: item.available,
        maintenance: item.maintenance || 0,
        decommissioned: item.decommissioned || 0,
        maintenanceNotes: item.maintenanceNotes || [],
        decommissionedNotes: item.decommissionedNotes || [],
        codes: item.codes || [],
        image: item.image || '',
        description: item.description || ''
    };

    if (CONFIG.demoMode) {
        saveDemoState();
        return;
    }

    if (CONFIG.backendMode === 'firebase' && firestoreDb) {
        try {
            const docId = (item.id || item.name).toString().replace(/[\/\s]/g, '_');
            await firestoreDb.collection('inventory').doc(docId).set(payload, { merge: true });
        } catch (err) {
            console.error("Error guardando actualización en Firestore:", err);
            showToast(`Error al sincronizar con Firebase: ${err.message}`, "danger");
        }
    } else if (CONFIG.scriptUrl) {
        try {
            await fetchWithRetry(`${CONFIG.scriptUrl}?action=updateEquipment`, {
                method: 'POST',
                mode: 'cors',
                headers: { 'Content-Type': 'text/plain' },
                body: JSON.stringify(payload)
            }, 1, 1000, 15000);
        } catch (e) {
            console.error("Error actualizando equipo en Sheets:", e);
        }
    }
}

function isStudentBlocked(student) {
    if (!student) return false;
    return student.status === 'Bloqueado' || (student.debt && student.debt.trim() !== "");
}

function getStudentDaysBlocked(student) {
    if (!isStudentBlocked(student)) return 0;
    
    // 1. Si tiene fecha registrada explícita de bloqueo
    if (student.blockDate) {
        const d = parseDateString(student.blockDate);
        if (d) {
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            d.setHours(0, 0, 0, 0);
            const diffTime = today - d;
            return Math.max(0, Math.floor(diffTime / (1000 * 60 * 60 * 24)));
        }
    }
    
    // 2. Si la observación contiene una fecha legible (YYYY-MM-DD o DD/MM/YYYY)
    if (student.debt) {
        const match = student.debt.match(/(\d{4}-\d{2}-\d{2})/) || student.debt.match(/(\d{2}\/\d{2}\/\d{4})/);
        if (match) {
            const d = parseDateString(match[1]);
            if (d) {
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                d.setHours(0, 0, 0, 0);
                const diffTime = today - d;
                return Math.max(0, Math.floor(diffTime / (1000 * 60 * 60 * 24)));
            }
        }
    }
    
    // 3. Si tiene préstamos con atraso activo
    if (typeof checkStudentOverdueLoans === 'function' && student.rut) {
        const overdue = checkStudentOverdueLoans(student.rut);
        if (overdue && overdue.length > 0) {
            let maxDays = 0;
            overdue.forEach(o => {
                if (o.days > maxDays) maxDays = o.days;
            });
            if (maxDays > 0) return maxDays;
        }
    }
    
    return 0; // Bloqueado hoy o sin fecha
}

function renderAdminStudentsList() {
    dom.adminStudentsList.innerHTML = '';
    
    const totalCount = appState.students.length;
    const blockedCount = appState.students.filter(isStudentBlocked).length;
    const activeCount = totalCount - blockedCount;
    
    const countAllEl = document.getElementById('count-students-all');
    const countBlockedEl = document.getElementById('count-students-blocked');
    const countActiveEl = document.getElementById('count-students-active');
    if (countAllEl) countAllEl.textContent = totalCount;
    if (countBlockedEl) countBlockedEl.textContent = blockedCount;
    if (countActiveEl) countActiveEl.textContent = activeCount;
    
    // Reflejar botón activo en la barra de filtros
    document.querySelectorAll('.btn-student-filter').forEach(btn => {
        if (btn.getAttribute('data-student-filter') === appState.adminStudentsFilter) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });

    if (totalCount === 0) {
        dom.adminStudentsList.innerHTML = '<li class="table-empty"><p>No hay estudiantes registrados.</p></li>';
        return;
    }
    
    let filteredStudents = appState.students;
    
    // Filtrar por pestaña (Todos / Bloqueados / Activos)
    if (appState.adminStudentsFilter === 'blocked') {
        filteredStudents = filteredStudents.filter(isStudentBlocked);
    } else if (appState.adminStudentsFilter === 'active') {
        filteredStudents = filteredStudents.filter(s => !isStudentBlocked(s));
    }
    
    // Filtrar por texto de búsqueda (nombre, apellido, rut o motivo)
    if (appState.adminStudentsSearchQuery) {
        const query = appState.adminStudentsSearchQuery.toLowerCase();
        filteredStudents = filteredStudents.filter(student => {
            const fullName = `${student.name} ${student.lastname || ""}`.toLowerCase();
            const rut = student.rut.replace(/[^0-9kK]/g, '').toLowerCase();
            const rawRut = student.rut.toLowerCase();
            const debt = (student.debt || '').toLowerCase();
            return fullName.includes(query) || rut.includes(query) || rawRut.includes(query) || debt.includes(query);
        });
    }
    
    if (filteredStudents.length === 0) {
        if (appState.adminStudentsFilter === 'blocked') {
            dom.adminStudentsList.innerHTML = `
                <li class="table-empty" style="padding: 24px 16px; text-align: center;">
                    <i data-lucide="check-circle" style="width: 32px; height: 32px; color: var(--success); margin: 0 auto 8px auto; display: block;"></i>
                    <p style="font-weight: 700; color: var(--text-primary); margin-bottom: 2px;">¡No hay alumnos bloqueados!</p>
                    <small style="color: var(--text-secondary);">Todos los estudiantes se encuentran actualmente en condición regular y habilitados para préstamos.</small>
                </li>
            `;
        } else {
            dom.adminStudentsList.innerHTML = '<li class="table-empty"><p>No se encontraron alumnos que coincidan con la búsqueda o filtro.</p></li>';
        }
        lucide.createIcons();
        return;
    }
    
    filteredStudents.forEach(student => {
        const li = document.createElement('li');
        li.className = 'admin-list-item';
        
        const isBlocked = isStudentBlocked(student);
        const displayStatus = isBlocked ? 'Bloqueado' : 'Activo';
        const daysBlocked = isBlocked ? getStudentDaysBlocked(student) : 0;
        
        let daysBadgeHtml = '';
        if (isBlocked) {
            let label = `${daysBlocked} d bloqueado`;
            if (daysBlocked === 0) label = 'Bloqueado hoy (0 d)';
            else if (daysBlocked === 1) label = '1 día bloqueado';
            
            daysBadgeHtml = `
                <span class="badge-days-blocked" title="Tiempo que lleva con sanción activa">
                    <i data-lucide="clock" style="width: 11px; height: 11px;"></i> ${label}
                </span>
            `;
        }
        
        li.innerHTML = `
            <div class="admin-item-info">
                <h5 style="font-size: 0.9rem; font-weight: 700; color: var(--text-primary); margin: 0 0 2px 0;">${student.name} ${student.lastname || ""}</h5>
                <p style="font-size: 0.78rem; color: var(--text-secondary); margin: 0;">RUT: <code>${student.rut}</code> | Fono: ${student.fono || '-'}</p>
                <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 5px;">
                    <span class="table-badge ${isBlocked ? 'danger' : 'success'}" style="${isBlocked ? 'background: rgba(239, 68, 68, 0.1); color: #ef4444; border: 1px solid rgba(239, 68, 68, 0.25); font-weight: 700; font-size: 0.72rem; padding: 2px 7px;' : 'background: rgba(16, 185, 129, 0.1); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.25); font-weight: 700; font-size: 0.72rem; padding: 2px 7px;'}">
                        <i data-lucide="${isBlocked ? 'lock' : 'check'}" style="width: 11px; height: 11px; margin-right: 2px;"></i> ${displayStatus}
                    </span>
                    ${daysBadgeHtml}
                    ${isBlocked && student.blockDate ? `<small style="color: var(--text-secondary); font-size: 0.7rem;">(Desde: ${formatDisplayDate(student.blockDate).split(' ')[0]})</small>` : ''}
                </div>
                ${isBlocked && student.debt ? `<small style="color: var(--danger); display: block; margin-top: 4px; font-style: italic; font-size: 0.73rem; line-height: 1.25; word-break: break-word;">Motivo: ${student.debt}</small>` : ''}
            </div>
            <div style="display: flex; gap: 8px; align-items: center;">
                <button class="btn-lock-toggle-student" data-rut="${student.rut}" data-name="${student.name}" data-blocked="${isBlocked}" style="background: ${isBlocked ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)'}; color: ${isBlocked ? 'var(--success)' : 'var(--danger)'}; border: none; width: 34px; height: 34px; border-radius: 50%; display: flex; align-items: center; justify-content: center; cursor: pointer; transition: all 0.2s; padding: 0;" title="${isBlocked ? 'Levantar Sanción / Desbloquear Alumno' : 'Bloquear / Sancionar Alumno'}">
                    <i data-lucide="${isBlocked ? 'unlock' : 'lock'}" style="width: 16px; height: 16px;"></i>
                </button>
                <button class="btn-delete-item" data-rut="${student.rut}" data-name="${student.name}" title="Eliminar alumno de la base de datos">
                    <i data-lucide="trash-2"></i>
                </button>
            </div>
        `;
        
        li.querySelector('.btn-lock-toggle-student').addEventListener('click', (e) => {
            const rut = e.currentTarget.getAttribute('data-rut');
            const name = e.currentTarget.getAttribute('data-name');
            const blocked = e.currentTarget.getAttribute('data-blocked') === 'true';
            toggleStudentSanction(rut, name, blocked);
        });
        li.querySelector('.btn-delete-item').addEventListener('click', (e) => {
            const rut = e.currentTarget.getAttribute('data-rut');
            const name = e.currentTarget.getAttribute('data-name');
            deleteStudentConfig(rut, name);
        });
        dom.adminStudentsList.appendChild(li);
    });
    lucide.createIcons();
}

async function saveEquipmentConfig() {
    const name = document.getElementById('eq-name').value.trim();
    const selectCat = document.getElementById('eq-category').value;
    const newCatInput = document.getElementById('eq-new-category');
    const newCatWrapper = document.getElementById('new-category-wrapper');
    
    let category = selectCat;
    if (selectCat === '__NEW__' || (newCatWrapper && newCatWrapper.style.display !== 'none')) {
        const typedCat = newCatInput ? newCatInput.value.trim() : '';
        if (!typedCat) {
            showToast("Por favor escribe el nombre de la nueva categoría.", "warning");
            if (newCatInput) newCatInput.focus();
            return;
        }
        category = typedCat.charAt(0).toUpperCase() + typedCat.slice(1);
    }
    
    if (!category || category === '__NEW__') {
        showToast("Selecciona o escribe una categoría.", "warning");
        return;
    }
    
    const total = parseInt(document.getElementById('eq-qty').value);
    const codesRaw = document.getElementById('eq-codes').value.trim();
    const codes = codesRaw.split(',').map(c => c.trim().toUpperCase()).filter(c => c.length > 0);
    const imageRaw = document.getElementById('eq-image') ? document.getElementById('eq-image').value.trim() : '';
    const image = getDirectImageUrl(imageRaw);
    const description = document.getElementById('eq-description') ? document.getElementById('eq-description').value.trim() : '';
    
    if (!name || codes.length === 0 || isNaN(total) || total <= 0) {
        showToast("Completa los campos requeridos correctamente.", "warning");
        return;
    }
    
    const cleanCat = cleanCategoryName(category);
    const payload = { name, category: cleanCat, total, codes, image, description };
    
    if (CONFIG.demoMode) {
        const newId = appState.inventory.length > 0 ? Math.max(...appState.inventory.map(i => i.id)) + 1 : 1;
        appState.inventory.push({ id: newId, category: cleanCat, name, total, available: total, codes, image, description });
        if (!appState.categories.some(c => cleanCategoryName(c) === cleanCat)) {
            appState.categories.push(cleanCat);
        }
        saveDemoState();
        showToast(`Equipo "${name}" guardado en categoría "${cleanCat}".`, "success");
        dom.formAddEquipment.reset();
        renderCategoryDropdown(cleanCat);
        renderAdminConfigLists();
        renderLoansModule();
        renderAdminLoanEquipmentFilters();
        updateAdminDashboard();
    } else if (CONFIG.backendMode === 'firebase' && firestoreDb) {
        showToast("Guardando equipo en Firebase...", "info");
        try {
            const docId = name.replace(/[\/\s]/g, '_');
            await firestoreDb.collection('inventory').doc(docId).set({
                id: docId,
                name: name,
                category: cleanCat,
                total: total,
                available: total,
                codes: codes,
                image: image || '',
                description: description || ''
            });
            showToast(`Equipo "${name}" guardado en tiempo real en Firebase.`, "success");
            dom.formAddEquipment.reset();
            if (!appState.categories.some(c => cleanCategoryName(c) === cleanCat)) {
                appState.categories.push(cleanCat);
            }
            renderCategoryDropdown(cleanCat);
        } catch (e) {
            console.error("Error guardando equipo en Firebase:", e);
            showToast(`Error al guardar en Firebase: ${e.message}`, "danger");
        }
    } else {
        showToast("Agregando equipo a Google Sheets...", "info");
        try {
            const response = await fetchWithRetry(`${CONFIG.scriptUrl}?action=addEquipment`, {
                method: 'POST',
                mode: 'cors',
                headers: { 'Content-Type': 'text/plain' },
                body: JSON.stringify(payload)
            }, 1, 1000, 15000);
            const data = await response.json();
            if (data.status === "success") {
                showToast(`Equipo "${name}" agregado con éxito.`, "success");
                dom.formAddEquipment.reset();
                if (!appState.categories.some(c => cleanCategoryName(c) === cleanCat)) {
                    appState.categories.push(cleanCat);
                }
                renderCategoryDropdown(cleanCat);
                loadData(true);
            } else {
                showToast(data.message || "Error al agregar equipo.", "danger");
            }
        } catch (e) {
            console.error(e);
            showToast("Error de red al registrar equipo.", "danger");
        }
    }
}

async function saveStudentConfig() {
    const rawRut = document.getElementById('st-rut').value.trim();
    const nameFull = document.getElementById('st-name').value.trim();
    const email = document.getElementById('st-email').value.trim();
    const fono = document.getElementById('st-fono').value.trim();
    const status = dom.stStatusSelect.value;
    const debt = status === 'Bloqueado' ? document.getElementById('st-debt').value.trim() : '';
    const blockDate = status === 'Bloqueado' 
        ? (dom.stBlockDate && dom.stBlockDate.value ? dom.stBlockDate.value : new Date().toISOString().split('T')[0]) 
        : '';
    
    if (!rawRut || !nameFull || !email) {
        showToast("Rellena los campos obligatorios.", "warning");
        return;
    }
    
    // Dividir nombre completo en Nombre y Apellido
    const nameParts = nameFull.split(' ');
    const name = nameParts[0];
    const lastname = nameParts.slice(1).join(' ') || '';
    
    const rut = formatRut(rawRut);
    const payload = { rut, name, lastname, fono, email, status, debt, blockDate };
    
    if (CONFIG.demoMode) {
        const exists = appState.students.some(s => cleanRut(s.rut) === cleanRut(rut));
        if (exists) {
            showToast("RUT ya registrado", "warning");
            return;
        }
        
        appState.students.push(payload);
        saveDemoState();
        showToast(`Estudiante "${nameFull}" registrado`, "success");
        dom.formAddStudent.reset();
        dom.stDebtGroup.classList.add('hidden');
        if (dom.stBlockDateGroup) dom.stBlockDateGroup.classList.add('hidden');
        renderAdminConfigLists();
        updateAdminDashboard();
    } else if (CONFIG.backendMode === 'firebase' && firestoreDb) {
        showToast("Registrando estudiante en Firebase...", "info");
        try {
            const studentId = cleanRut(rut).toLowerCase();
            await firestoreDb.collection('students').doc(studentId).set(payload);
            showToast(`Estudiante "${nameFull}" registrado en tiempo real en Firebase.`, "success");
            dom.formAddStudent.reset();
            dom.stDebtGroup.classList.add('hidden');
            if (dom.stBlockDateGroup) dom.stBlockDateGroup.classList.add('hidden');
        } catch (e) {
            console.error("Error guardando estudiante en Firebase:", e);
            showToast(`Error al guardar en Firebase: ${e.message}`, "danger");
        }
    } else {
        showToast("Registrando estudiante...", "info");
        try {
            const response = await fetchWithRetry(`${CONFIG.scriptUrl}?action=addStudent`, {
                method: 'POST',
                mode: 'cors',
                headers: { 'Content-Type': 'text/plain' },
                body: JSON.stringify(payload)
            }, 1, 1000, 15000);
            const data = await response.json();
            if (data.status === "success") {
                showToast(`Estudiante registrado correctamente`, "success");
                dom.formAddStudent.reset();
                dom.stDebtGroup.classList.add('hidden');
                if (dom.stBlockDateGroup) dom.stBlockDateGroup.classList.add('hidden');
                loadData(true);
            } else {
                showToast(data.message || "Error al registrar.", "danger");
            }
        } catch (e) {
            console.error(e);
            showToast("Error de red.", "danger");
        }
    }
}

async function deleteEquipmentConfig(id, name) {
    if (!confirm(`¿Eliminar equipo "${name}"?`)) return;
    if (CONFIG.demoMode) {
        appState.inventory = appState.inventory.filter(i => i.id !== id);
        saveDemoState();
        showToast(`Equipo "${name}" eliminado.`, "info");
        renderAdminConfigLists();
        renderLoansModule();
        renderAdminLoanEquipmentFilters();
        updateAdminDashboard();
    } else if (CONFIG.backendMode === 'firebase' && firestoreDb) {
        showToast("Eliminando equipo en Firebase...", "info");
        try {
            const snap = await firestoreDb.collection('inventory').get();
            const batch = firestoreDb.batch();
            let count = 0;
            snap.forEach(doc => {
                const d = doc.data();
                if ((d.name || '').trim().toLowerCase() === name.trim().toLowerCase() || doc.id === id.toString()) {
                    batch.delete(doc.ref);
                    count++;
                }
            });
            if (count > 0) {
                await batch.commit();
            }
            showToast(`Equipo "${name}" eliminado en tiempo real de Firebase.`, "info");
        } catch (e) {
            console.error("Error eliminando equipo en Firebase:", e);
            showToast(`Error al eliminar en Firebase: ${e.message}`, "danger");
        }
    } else {
        showToast("Eliminando equipo...", "info");
        try {
            const response = await fetchWithRetry(`${CONFIG.scriptUrl}?action=deleteEquipment`, {
                method: 'POST',
                mode: 'cors',
                headers: { 'Content-Type': 'text/plain' },
                body: JSON.stringify({ name })
            }, 1, 1000, 15000);
            const data = await response.json();
            if (data.status === "success") {
                showToast("Equipo eliminado con éxito.", "success");
                loadData(true);
            } else {
                showToast(data.message || "Error.", "danger");
            }
        } catch (e) {
            console.error(e);
            showToast("Error de red al eliminar equipo.", "danger");
        }
    }
}

async function deleteStudentConfig(rut, name) {
    if (!confirm(`¿Eliminar alumno "${name}"?`)) return;
    if (CONFIG.demoMode) {
        appState.students = appState.students.filter(s => s.rut !== rut);
        saveDemoState();
        showToast(`Estudiante "${name}" eliminado.`, "info");
        renderAdminConfigLists();
        updateAdminDashboard();
    } else if (CONFIG.backendMode === 'firebase' && firestoreDb) {
        showToast("Eliminando estudiante en Firebase...", "info");
        try {
            const snap = await firestoreDb.collection('students').get();
            const batch = firestoreDb.batch();
            let count = 0;
            snap.forEach(doc => {
                const d = doc.data();
                if (cleanRut(d.rut || '') === cleanRut(rut)) {
                    batch.delete(doc.ref);
                    count++;
                }
            });
            if (count > 0) {
                await batch.commit();
            }
            showToast(`Estudiante "${name}" eliminado en tiempo real de Firebase.`, "info");
        } catch (e) {
            console.error("Error eliminando estudiante en Firebase:", e);
            showToast(`Error al eliminar en Firebase: ${e.message}`, "danger");
        }
    } else {
        showToast("Eliminando estudiante...", "info");
        try {
            const response = await fetchWithRetry(`${CONFIG.scriptUrl}?action=deleteStudent`, {
                method: 'POST',
                mode: 'cors',
                headers: { 'Content-Type': 'text/plain' },
                body: JSON.stringify({ rut })
            }, 1, 1000, 15000);
            const data = await response.json();
            if (data.status === "success") {
                showToast("Estudiante eliminado con éxito.", "success");
                loadData(true);
            } else {
                showToast(data.message || "Error.", "danger");
            }
        } catch (e) {
            console.error(e);
            showToast("Error de red al eliminar estudiante.", "danger");
        }
    }
}

async function toggleStudentSanction(rut, name, blocked) {
    if (blocked) {
        if (!confirm(`¿Levantar sanción al estudiante "${name}" y reactivar su cuenta?`)) return;
        
        if (CONFIG.demoMode) {
            const student = appState.students.find(s => s.rut === rut);
            if (student) {
                student.status = 'Activo';
                student.debt = '';
                student.blockDate = '';
            }
            saveDemoState();
            showToast(`Sanción levantada para "${name}".`, "success");
            renderAdminConfigLists();
            updateAdminDashboard();
        } else if (CONFIG.backendMode === 'firebase' && firestoreDb) {
            showToast("Levantando sanción en Firebase...", "info");
            try {
                const snap = await firestoreDb.collection('students').get();
                const batch = firestoreDb.batch();
                snap.forEach(doc => {
                    const d = doc.data();
                    if (cleanRut(d.rut || '') === cleanRut(rut)) {
                        batch.update(doc.ref, { status: 'Activo', debt: '', blockDate: '' });
                    }
                });
                await batch.commit();
                showToast(`Sanción levantada para "${name}" en tiempo real.`, "success");
            } catch (e) {
                console.error("Error levantando sanción en Firebase:", e);
                showToast(`Error al levantar sanción: ${e.message}`, "danger");
            }
        } else {
            showToast("Procesando levantamiento de sanción...", "info");
            try {
                const response = await fetchWithRetry(`${CONFIG.scriptUrl}?action=removeSanction`, {
                    method: 'POST',
                    mode: 'cors',
                    headers: { 'Content-Type': 'text/plain' },
                    body: JSON.stringify({ rut })
                }, 1, 1000, 15000);
                const data = await response.json();
                if (data.status === "success") {
                    showToast(data.message || "Sanción levantada con éxito.", "success");
                    loadData(true);
                } else {
                    showToast(data.message || "Error al levantar sanción.", "danger");
                }
            } catch (e) {
                console.error(e);
                showToast("Error de conexión al levantar sanción.", "danger");
            }
        }
    } else {
        const reason = prompt(`Ingresa el motivo del bloqueo para "${name}" (Ej: Daño a equipo, Deuda, Retraso grave):`, "Sancionado por el administrador");
        if (reason === null) return; // cancelado
        
        const finalReason = reason.trim() || "Sancionado por el administrador";
        const dateNow = new Date().toISOString().split('T')[0];
        
        if (CONFIG.demoMode) {
            const student = appState.students.find(s => s.rut === rut);
            if (student) {
                student.status = 'Bloqueado';
                student.debt = finalReason;
                student.blockDate = dateNow;
            }
            saveDemoState();
            showToast(`Estudiante "${name}" bloqueado.`, "info");
            renderAdminConfigLists();
            updateAdminDashboard();
        } else if (CONFIG.backendMode === 'firebase' && firestoreDb) {
            showToast("Aplicando bloqueo en Firebase...", "info");
            try {
                const snap = await firestoreDb.collection('students').get();
                const batch = firestoreDb.batch();
                snap.forEach(doc => {
                    const d = doc.data();
                    if (cleanRut(d.rut || '') === cleanRut(rut)) {
                        batch.update(doc.ref, { status: 'Bloqueado', debt: finalReason, blockDate: dateNow });
                    }
                });
                await batch.commit();
                showToast(`Estudiante "${name}" bloqueado en tiempo real.`, "info");
            } catch (e) {
                console.error("Error bloqueando estudiante en Firebase:", e);
                showToast(`Error al bloquear estudiante: ${e.message}`, "danger");
            }
        } else {
            showToast("Procesando bloqueo...", "info");
            try {
                const response = await fetchWithRetry(`${CONFIG.scriptUrl}?action=applySanction`, {
                    method: 'POST',
                    mode: 'cors',
                    headers: { 'Content-Type': 'text/plain' },
                    body: JSON.stringify({ rut, reason: finalReason, date: dateNow })
                }, 1, 1000, 15000);
                const data = await response.json();
                if (data.status === "success") {
                    showToast(data.message || "Estudiante bloqueado con éxito.", "success");
                    loadData(true);
                } else {
                    showToast(data.message || "Error al bloquear estudiante.", "danger");
                }
            } catch (e) {
                console.error(e);
                showToast("Error de conexión al bloquear estudiante.", "danger");
            }
        }
    }
}

// ==========================================
// INTEGRACIÓN DE CÁMARA (WEBCAM SCANNER)
// ==========================================

function startScanner(targetInputId) {
    dom.scannerModal.classList.remove('hidden');
    html5QrReader = new Html5Qrcode("reader");
    
    const config = {
        fps: 10,
        qrbox: (width, height) => {
            const minSize = Math.min(width, height);
            const boxSize = Math.floor(minSize * 0.7);
            return { width: boxSize, height: boxSize / 2 };
        }
    };
    
    html5QrReader.start(
        { facingMode: "environment" },
        config,
        (decodedText) => {
            document.getElementById(targetInputId).value = decodedText;
            showToast(`Código escaneado: ${decodedText}`, "success");
            stopScanner();
        },
        (errorMessage) => {}
    ).catch(err => {
        console.error(err);
        showToast("Error: No se pudo acceder a la cámara.", "danger");
        stopScanner();
    });
}

function stopScanner() {
    dom.scannerModal.classList.add('hidden');
    if (html5QrReader) {
        html5QrReader.stop().then(() => {
            html5QrReader = null;
        }).catch(err => {
            console.error(err);
        });
    }
}

// ==========================================
// UTILIDADES Y FORMATOS (RUT, FECHA, TOAST)
// ==========================================

function formatRut(rut) {
    let clean = cleanRut(rut);
    if (clean.length < 2) return clean;
    
    let body = clean.slice(0, -1);
    let dv = clean.slice(-1).toUpperCase();
    
    let formatted = "";
    while (body.length > 3) {
        formatted = "." + body.slice(-3) + formatted;
        body = body.slice(0, -3);
    }
    formatted = body + formatted + "-" + dv;
    return formatted;
}

function cleanRut(rut) {
    return rut.replace(/[^0-9kK]/g, '');
}

function parseDateString(dateStr) {
    if (!dateStr) return null;
    if (dateStr instanceof Date) return dateStr;
    
    const cleanStr = dateStr.toString().trim().split(' ')[0];
    const parts = cleanStr.includes('-') ? cleanStr.split('-') : cleanStr.split('/');
    if (parts.length < 3) return null;
    
    let year, month, day;
    if (parts[0].length === 4) {
        year = parseInt(parts[0], 10);
        month = parseInt(parts[1], 10) - 1;
        day = parseInt(parts[2], 10);
    } else if (parts[2].length === 4) {
        year = parseInt(parts[2], 10);
        month = parseInt(parts[1], 10) - 1;
        day = parseInt(parts[0], 10);
    } else {
        return null;
    }
    
    if (isNaN(year) || isNaN(month) || isNaN(day)) return null;
    return new Date(year, month, day);
}

function formatDisplayDate(dateStr) {
    if (!dateStr || dateStr === '-') return '-';
    
    const parts = dateStr.toString().trim().split(' ');
    const datePart = parts[0];
    let timePart = parts[1] || '';
    
    // Si la hora es 00:00 o 00:00:00, no es necesario mostrarla
    if (timePart === '00:00' || timePart === '00:00:00') {
        timePart = '';
    }
    
    const dateObj = parseDateString(datePart);
    if (!dateObj) return dateStr;
    
    const pad = (n) => n.toString().padStart(2, '0');
    const formattedDate = `${pad(dateObj.getDate())}/${pad(dateObj.getMonth() + 1)}/${dateObj.getFullYear()}`;
    
    return timePart ? `${formattedDate} ${timePart}` : formattedDate;
}

function getNowFormatted() {
    const d = new Date();
    const pad = (n) => n.toString().padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function showToast(message, type = "info") {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    let iconName = 'info';
    if (type === 'success') iconName = 'check-circle';
    else if (type === 'danger') iconName = 'alert-octagon';
    else if (type === 'warning') iconName = 'alert-triangle';
    
    toast.innerHTML = `
        <i data-lucide="${iconName}"></i>
        <div class="toast-message">${message}</div>
    `;
    
    dom.toastContainer.appendChild(toast);
    lucide.createIcons();
    
    setTimeout(() => {
        toast.style.opacity = '0';
        setTimeout(() => {
            toast.remove();
        }, 300);
    }, 4000);
}

// ==========================================
// NUEVAS FUNCIONES DE ESTADÍSTICAS Y EXPORTACIÓN
// ==========================================

function isLoanReturnedLate(loan) {
    if (loan.status !== "Devuelto" || !loan.dateIn || !loan.progDevolucion) return false;
    
    const progDate = parseDateString(loan.progDevolucion);
    const realDate = parseDateString(loan.dateIn);
    
    if (!progDate || !realDate) return false;
    
    progDate.setHours(0, 0, 0, 0);
    realDate.setHours(0, 0, 0, 0);
    
    return realDate > progDate;
}

function renderDoughnutChart(canvasId, chartKey, labels, data, colors) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (charts[chartKey]) charts[chartKey].destroy();
    
    charts[chartKey] = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: labels,
            datasets: [{
                data: data,
                backgroundColor: colors,
                borderWidth: 2,
                borderColor: '#ffffff',
                hoverOffset: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: {
                        color: 'var(--text-secondary)',
                        font: { family: "'Plus Jakarta Sans', sans-serif", size: 10, weight: '600' }
                    }
                }
            }
        }
    });
}

function exportLoansToExcel() {
    if (appState.loans.length === 0) {
        showToast("No hay datos de préstamos para exportar.", "warning");
        return;
    }
    
    // Cabeceras en español
    const headers = [
        "ID Prestamo",
        "RUT Alumno",
        "Nombre Alumno",
        "Email Alumno",
        "Equipo",
        "Codigo Inventario",
        "Asignatura",
        "Fecha Registro/Solicitud",
        "Fecha Retiro Solicitada (Prog.)",
        "Fecha Retiro Real",
        "Fecha Devolucion Real",
        "Fecha Devolucion Programada",
        "Estado",
        "Observaciones",
        "Dias Atraso (Activo)",
        "Devuelto con Atraso"
    ];
    
    const rows = appState.loans.map(loan => {
        const daysOverdue = getDaysOverdue(loan);
        const wasReturnedLate = isLoanReturnedLate(loan);
        
        return [
            loan.id || "",
            loan.rut || "",
            loan.name || "",
            loan.email || "",
            loan.item || "",
            loan.code || "",
            loan.subject || "",
            formatDisplayDate(loan.dateOut),
            loan.progRetiro ? formatDisplayDate(loan.progRetiro) : "-",
            loan.status === 'Solicitado' ? "Pendiente" : formatDisplayDate(loan.dateDeliver || loan.dateOut),
            loan.status === 'Devuelto' ? formatDisplayDate(loan.dateIn) : (loan.status === 'Retirado' ? 'En Transito' : '-'),
            loan.progDevolucion ? formatDisplayDate(loan.progDevolucion) : "-",
            loan.status || "",
            loan.obs || "",
            daysOverdue > 0 ? `${daysOverdue}` : "0",
            wasReturnedLate ? "SI" : "NO"
        ];
    });
    
    // Generar formato CSV usando delimitador punto y coma (;) compatible con Excel en Español
    const csvContent = [headers, ...rows].map(e => e.map(val => `"${val.toString().replace(/"/g, '""')}"`).join(";")).join("\n");
    
    // Incorporar BOM UTF-8 para compatibilidad de acentos y caracteres latinos
    const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10);
    link.setAttribute("download", `AVP_UFRO_Prestamos_${dateStr}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast("Datos exportados exitosamente. Abre el archivo CSV con Excel.", "success");
}
