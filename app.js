// Abu Oday Absence Tracker - Core Logic

// -- Firebase Configuration (Auto-detect if on Hosting or Manual) --
const firebaseConfig = {
    projectId: "my-app-5a574", // Extracted from .firebaserc
    authDomain: "my-app-5a574.firebaseapp.com",
    storageBucket: "my-app-5a574.appspot.com",
};

// Initialize Firebase
if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}
const db = firebase.firestore();

// -- State Management --
let currentUser = null;
let editingUserId = null;
let users = [];
let attendance = [];
let appSettings = { start: '08:00', end: '16:00' };

// Ensure Dr. Sherif Ahmed exists for the user to manage
// (This will now be handled via Firestore Migration)

// -- Selectors --
const elements = {
    loginScreen: document.getElementById('login-screen'),
    dashboard: document.getElementById('dashboard'),
    attendanceSection: document.getElementById('attendance-section'),
    header: document.getElementById('main-header'),
    adminPanel: document.getElementById('admin-panel'),
    usernameSelect: document.getElementById('username-select'),
    passwordInput: document.getElementById('password'),
    loginBtn: document.getElementById('login-btn'),
    loginError: document.getElementById('login-error'),
    currentUsername: document.getElementById('current-username'),
    logoutBtn: document.getElementById('logout-btn'),
    dateDisplay: document.getElementById('date-display'),
    totalAbsences: document.getElementById('total-absences'),
    registerBtn: document.getElementById('register-absence-btn'),
    registeredMsg: document.getElementById('already-registered-msg'),
    usersTable: document.getElementById('users-table-body'),
    addUserBtn: document.getElementById('show-add-user-modal'),
    userModal: document.getElementById('user-modal'),
    saveUserBtn: document.getElementById('save-user-btn'),
    closeModalBtn: document.getElementById('close-modal-btn'),
    // New Password Selectors
    showChangePwBtn: document.getElementById('show-change-pw-btn'),
    changePwModal: document.getElementById('change-pw-modal'),
    savePwBtn: document.getElementById('save-pw-btn'),
    closePwModalBtn: document.getElementById('close-pw-modal-btn'),
    newPasswordInput: document.getElementById('new-password-input'),
    confirmPasswordInput: document.getElementById('confirm-password-input'),
    // Bulk Selectors
    showBulkBtn: document.getElementById('show-bulk-user-modal'),
    bulkModal: document.getElementById('bulk-user-modal'),
    saveBulkBtn: document.getElementById('save-bulk-users-btn'),
    closeBulkBtn: document.getElementById('close-bulk-modal-btn'),
    bulkInput: document.getElementById('bulk-users-input'),
    // Time View Selectors
    attendanceStatusBox: document.getElementById('attendance-status-box'),
    systemLockedMsg: document.getElementById('system-locked-msg'),
    lockTimer: document.getElementById('lock-timer'),
    // Settings Selectors
    showSettingsBtn: document.getElementById('show-settings-btn'),
    settingsModal: document.getElementById('settings-modal'),
    saveSettingsBtn: document.getElementById('save-settings-btn'),
    closeSettingsModalBtn: document.getElementById('close-settings-modal-btn'),
    startTimeInput: document.getElementById('start-time-input'),
    endTimeInput: document.getElementById('end-time-input'),
    exportExcelBtn: document.getElementById('export-excel-btn'),
    // Sync Selectors
    showSyncBtn: document.getElementById('show-sync-modal-btn'),
    syncModal: document.getElementById('sync-modal'),
    closeSyncModalBtn: document.getElementById('close-sync-modal-btn'),
    gsheetsUrlInput: document.getElementById('gsheets-url-input'),
    gsheetsSyncBtn: document.getElementById('gsheets-sync-btn'),
    excelFileInput: document.getElementById('excel-file-input'),
    // History Selectors
    historyModal: document.getElementById('history-modal'),
    historyList: document.getElementById('history-list-content'),
    closeHistoryBtn: document.getElementById('close-history-modal-btn'),
    viewMyHistoryBtn: document.getElementById('view-my-history-btn')
};

// -- Initialization --
function init() {
    elements.loginBtn.onclick = handleLogin;
    elements.logoutBtn.onclick = handleLogout;
    elements.registerBtn.onclick = handleRegisterAbsence;
    elements.addUserBtn.onclick = () => {
        editingUserId = null;
        document.getElementById('modal-title').textContent = 'إضافة مستخدم جديد';
        toggleModal(true);
    };
    elements.closeModalBtn.onclick = () => toggleModal(false);
    elements.saveUserBtn.onclick = handleAddUser;

    // Password Event Listeners
    elements.showChangePwBtn.onclick = () => toggleChangePwModal(true);
    elements.closePwModalBtn.onclick = () => toggleChangePwModal(false);
    elements.savePwBtn.onclick = handleSavePassword;

    // Bulk Event Listeners
    elements.showBulkBtn.onclick = () => toggleBulkModal(true);
    elements.closeBulkBtn.onclick = () => toggleBulkModal(false);
    elements.saveBulkBtn.onclick = handleBulkAdd;

    // Settings Event Listeners
    elements.showSettingsBtn.onclick = () => toggleSettingsModal(true);
    elements.closeSettingsModalBtn.onclick = () => toggleSettingsModal(false);
    elements.saveSettingsBtn.onclick = handleSaveSettings;
    elements.exportExcelBtn.onclick = handleExportExcel;

    // Sync Event Listeners
    elements.showSyncBtn.onclick = () => toggleSyncModal(true);
    elements.closeSyncModalBtn.onclick = () => toggleSyncModal(false);
    elements.gsheetsSyncBtn.onclick = syncWithGoogleSheets;
    elements.excelFileInput.onchange = handleExcelImport;
    elements.exportExcelBtn.onclick = handleExportExcel;

    // History Event Listeners
    elements.closeHistoryBtn.onclick = () => toggleHistoryModal(false);
    elements.viewMyHistoryBtn.onclick = () => showHistory(currentUser.id);

    // Check if already logged in (simple persist)
    const savedUser = sessionStorage.getItem('ao_current_user');
    if (savedUser) {
        currentUser = JSON.parse(savedUser);
        showDashboard();
    }

    // Start Real-time Firestore Sync
    startFirestoreSync();

    elements.dateDisplay.textContent = new Date().toLocaleDateString('ar-EG', {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
    });

    // Auto-Sync Google Sheets if URL exists
    const savedUrl = localStorage.getItem('ao_gsheets_url');
    if (savedUrl) {
        elements.gsheetsUrlInput.value = savedUrl;
        syncWithGoogleSheets(true); // Silent sync on start
    }

    // Start live time-window check
    setInterval(updateTimeDependentUI, 1000);
}

// -- Firestore Sync & Migration --
async function seedDefaultAdmin() {
    const defaultAdmin = {
        id: 1,
        fullname: 'Admin Abu Oday',
        username: 'admin',
        password: '123',
        role: 'admin'
    };
    try {
        await db.collection("users").doc("1").set(defaultAdmin);
        console.log("Default admin seeded successfully.");
    } catch (e) {
        console.error("Seeding error:", e);
    }
}

function startFirestoreSync() {
    console.log("🔄 Starting Firestore sync...");

    // Listen for Users
    db.collection("users").onSnapshot((snapshot) => {
        console.log("👥 Users snapshot received. Count:", snapshot.size);
        if (snapshot.empty && (currentUser === null)) {
            console.log("Database is empty. Seeding default admin...");
            seedDefaultAdmin();
        }
        users = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        console.log("👥 Users loaded:", users.length);

        // Always update the dropdown (even if user is logged in)
        populateUserDropdown();

        // Update admin panel if admin is logged in
        if (currentUser && currentUser.role === 'admin') {
            renderUsersList();
        }
    }, (error) => {
        console.error("❌ Firestore Users Error:", error);
        console.error("Error code:", error.code);
        console.error("Error message:", error.message);
        if (error.code === 'permission-denied') {
            alert("خطأ في الصلاحيات: يرجى التأكد من تفعيل Firestore في وضع 'Test Mode' من لوحة تحكم Firebase.\n\nالرجاء الذهاب إلى:\nhttps://console.firebase.google.com/project/my-app-5a574/firestore/rules");
        }
    });

    // Listen for Attendance
    db.collection("attendance").onSnapshot((snapshot) => {
        console.log("📋 Attendance snapshot received. Count:", snapshot.size);
        attendance = snapshot.docs.map(doc => doc.data());
        if (currentUser) {
            updateAttendanceStats();
            if (currentUser.role === 'admin') renderUsersList();
            else checkTodayRegistration();
        }
    }, (error) => {
        console.error("❌ Firestore Attendance Error:", error);
    });

    // Listen for Settings
    db.collection("settings").doc("time_window").onSnapshot((doc) => {
        console.log("⚙️ Settings snapshot received. Exists:", doc.exists);
        if (doc.exists) {
            appSettings = doc.data();
            console.log("⚙️ Settings loaded:", appSettings);
            updateTimeDependentUI();
        }
    }, (error) => {
        console.error("❌ Firestore Settings Error:", error);
    });

    // One-time Migration check - Auto Trigger
    if (localStorage.getItem('ao_users') || localStorage.getItem('ao_attendance')) {
        console.log("Detected local data. Starting auto-migration...");
        window.migrateLocalToCloud();
    }
}

window.migrateLocalToCloud = async function () {
    const localUsers = JSON.parse(localStorage.getItem('ao_users')) || [];
    const localAttendance = JSON.parse(localStorage.getItem('ao_attendance')) || [];

    console.log("Migrating users...");
    for (const user of localUsers) {
        const id = user.id ? String(user.id) : db.collection("users").doc().id;
        await db.collection("users").doc(id).set(user, { merge: true });
    }

    console.log("Migrating attendance...");
    for (const att of localAttendance) {
        await db.collection("attendance").add(att);
    }

    const localSettings = JSON.parse(localStorage.getItem('ao_settings'));
    if (localSettings) {
        console.log("Migrating settings...");
        await db.collection("settings").doc("time_window").set(localSettings);
    }

    alert("تم ترحيل البيانات للسحابة بنجاح! سيتم حذف النسخة المحلية الآن.");
    localStorage.removeItem('ao_users');
    localStorage.removeItem('ao_attendance');
    localStorage.removeItem('ao_settings');
    location.reload();
}

function populateUserDropdown() {
    const defaultOption = '<option value="" disabled selected>-- اختر من القائمة --</option>';
    elements.usernameSelect.innerHTML = defaultOption + users.map(user => {
        const adminIcon = user.role === 'admin' ? '👑 ' : '';
        return `<option value="${user.username}">${adminIcon}${user.fullname}</option>`;
    }).join('');
}

// -- Auth Functions --
function handleLogin() {
    const selectedUsername = elements.usernameSelect.value;
    const password = elements.passwordInput.value;

    const user = users.find(u => u.username === selectedUsername && u.password === password);

    if (user) {
        currentUser = user;
        sessionStorage.setItem('ao_current_user', JSON.stringify(user));
        showDashboard();
        elements.loginError.classList.add('hidden');
    } else {
        elements.loginError.textContent = 'خطأ في اسم المستخدم أو كلمة المرور';
        elements.loginError.classList.remove('hidden');
    }
}

function handleLogout() {
    currentUser = null;
    sessionStorage.removeItem('ao_current_user');
    location.reload();
}

// -- Dashboard Functions --
function showDashboard() {
    elements.loginScreen.classList.add('hidden');
    elements.dashboard.classList.remove('hidden');
    elements.header.classList.remove('hidden');

    const isSpecialAdmin = currentUser.fullname.includes('شريف');
    const isSuperAdmin = currentUser.username === 'admin';

    let welcomeName = currentUser.fullname;
    if (isSuperAdmin || isSpecialAdmin) {
        welcomeName = `<span class="super-admin-name">👑 ${currentUser.fullname} 👑</span>`;
    }

    elements.currentUsername.innerHTML = welcomeName;

    if (currentUser.role === 'admin') {
        elements.adminPanel.classList.remove('hidden');
        elements.attendanceSection.classList.add('hidden');
        renderUsersList();
    } else {
        elements.adminPanel.classList.add('hidden');
        elements.attendanceSection.classList.remove('hidden');
        updateAttendanceStats();
        updateTimeDependentUI();
    }
}

function checkTodayRegistration() {
    if (currentUser.role === 'admin') return;

    const today = new Date().toISOString().split('T')[0];
    const isRegistered = attendance.some(a => a.userId === currentUser.id && a.date === today);

    if (isRegistered) {
        const record = attendance.find(a => a.userId === currentUser.id && a.date === today);
        elements.attendanceStatusBox.classList.remove('hidden');
        elements.registerBtn.classList.add('hidden');
        elements.registeredMsg.classList.remove('hidden');
        elements.registeredMsg.innerHTML = `تم تسجيل حضورك اليوم بنجاح<br><small style="opacity: 0.8; font-size: 0.9rem;">وقت التسجيل: ${record.time || '--:--'}</small>`;
        elements.systemLockedMsg.classList.add('hidden');
    } else {
        // If not registered, we further check the time window
        checkTimeWindow();
    }
}

// -- Time Window Functions --
function updateTimeDependentUI() {
    if (currentUser && currentUser.role !== 'admin') {
        checkTodayRegistration();
    }
}

async function checkTimeWindow() {
    const settings = appSettings || { start: '08:00', end: '16:00' };
    const now = new Date();
    const [startH, startM] = settings.start.split(':').map(Number);
    const [endH, endM] = settings.end.split(':').map(Number);

    const startTime = new Date(now);
    startTime.setHours(startH, startM, 0, 0);

    const endTime = new Date(now);
    endTime.setHours(endH, endM, 0, 0);

    const isInsideWindow = now >= startTime && now <= endTime;

    if (isInsideWindow) {
        elements.attendanceStatusBox.classList.remove('hidden');
        elements.registerBtn.classList.remove('hidden');
        elements.registeredMsg.classList.add('hidden');
        elements.systemLockedMsg.classList.add('hidden');
    } else {
        elements.attendanceStatusBox.classList.add('hidden');
        elements.systemLockedMsg.classList.remove('hidden');

        let msg = '';
        if (now < startTime) {
            msg = `يفتح التسجيل عند الساعة ${settings.start}`;
        } else {
            msg = `انتهى وقت التسجيل اليوم (كان متاحاً حتى ${settings.end})`;
        }
        elements.lockTimer.textContent = msg;
    }
}

function toggleSettingsModal(show) {
    elements.settingsModal.classList.toggle('hidden', !show);
    if (show) {
        // We will now rely on what's in Firestore, but for speed we can use state
        const settings = appSettings || { start: '08:00', end: '16:00' };
        elements.startTimeInput.value = settings.start;
        elements.endTimeInput.value = settings.end;
    }
}

async function handleSaveSettings() {
    const start = elements.startTimeInput.value;
    const end = elements.endTimeInput.value;

    if (!start || !end) return alert('يرجى تحديد الأوقات');

    try {
        await db.collection("settings").doc("time_window").set({ start, end });
        alert('تم حفظ الإعدادات بنجاح');
        toggleSettingsModal(false);
        updateTimeDependentUI();
    } catch (e) {
        alert("حدث خطأ: " + e.message);
    }
}

async function handleRegisterAbsence() {
    const now = new Date();
    const today = now.toISOString().split('T')[0];
    const time = now.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', hour12: true });

    elements.registerBtn.disabled = true;
    elements.registerBtn.textContent = 'جاري التسجيل...';

    try {
        await db.collection("attendance").add({
            userId: currentUser.id,
            date: today,
            time: time,
            timestamp: now.getTime()
        });
        updateAttendanceStats();
        checkTodayRegistration();
    } catch (e) {
        alert("حدث خطأ أثناء التسجيل: " + e.message);
    } finally {
        elements.registerBtn.disabled = false;
        elements.registerBtn.textContent = 'تسجيل حضور اليوم';
    }
}

function updateAttendanceStats() {
    const userAbsences = attendance.filter(a => a.userId === currentUser.id).length;
    elements.totalAbsences.textContent = userAbsences;
}

// -- Admin Functions --
function renderUsersList() {
    // Update Admin Stats - Filter out administrators from counts
    const regularUsers = users.filter(u => u.role === 'user');
    const regularUserIds = new Set(regularUsers.map(u => u.id));

    // Filter attendance to ONLY include regular users for the dashboard total
    const filteredAttendance = attendance.filter(a => regularUserIds.has(a.userId));

    const totalSystemAbsences = filteredAttendance.length;
    document.getElementById('admin-total-system-absences').textContent = totalSystemAbsences;
    document.getElementById('admin-total-users').textContent = regularUsers.length;

    elements.usersTable.innerHTML = users.map(user => {
        const userAbsences = attendance.filter(a => a.userId === user.id).length;
        const today = new Date().toISOString().split('T')[0];
        const todayRecord = attendance.find(a => a.userId === user.id && a.date === today);

        return `
            <div class="user-item">
                <div style="flex: 1; display: flex; align-items: center; gap: 0.8rem;">
                    ${user.username === 'admin' ? '<span class="super-admin-icon">⚡</span>' : (user.fullname.includes('شريف') ? '<span class="special-badge">👑</span>' : '')}
                    <div>
                        <strong class="${(user.username === 'admin' || user.fullname.includes('شريف')) ? 'super-admin-name' : ''}">${user.fullname}</strong>
                        <div style="font-size: 0.8rem; color: var(--text-muted)">@${user.username}</div>
                    </div>
                </div>
                <div style="display: flex; align-items: center; gap: 1.5rem;">
                    ${user.role === 'admin' ? `
                        <div style="text-align: center; color: var(--text-muted); font-size: 0.8rem; font-weight: 600; padding: 0 1rem;">الإدارة فقط</div>
                    ` : `
                        <div style="text-align: center;">
                            <span style="display: block; font-size: 0.7rem; color: var(--text-muted);">وقت الحضور اليوم</span>
                            <span style="font-weight: 700; color: ${todayRecord ? 'var(--success)' : 'var(--accent)'};">
                                ${todayRecord ? todayRecord.time : 'لم يحضر'}
                            </span>
                        </div>
                        <div style="text-align: center;">
                            <span style="display: block; font-size: 0.7rem; color: var(--text-muted);">إجمالي الحضور</span>
                            <span style="font-weight: 700; color: var(--primary);">${userAbsences}</span>
                        </div>
                    `}
                    <span class="badge ${user.role === 'admin' ? 'badge-admin' : 'badge-user'}">${user.role === 'admin' ? 'مدير' : 'مستخدم'}</span>
                    <div style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
                        ${user.role === 'user' ? `
                            <button onclick="showHistory(${user.id})" style="background: rgba(192, 160, 96, 0.1); color: var(--primary); padding: 0.4rem 0.8rem; font-size: 0.85rem; width: auto; border-radius: 8px; border: 1px solid var(--primary); cursor:pointer; display: flex; align-items: center; gap: 0.3rem;" title="عرض سجل الحضور">
                                <span style="font-size: 1rem;">🕒</span> عرض السجل
                            </button>
                        ` : ''}
                        ${user.username !== 'admin' && user.id !== currentUser.id ? `
                            <button onclick="editUser(${user.id})" style="background: var(--primary); color: var(--secondary); padding: 0.4rem 0.8rem; font-size: 0.85rem; width: auto; border-radius: 8px; border: none; cursor:pointer; display: flex; align-items: center; gap: 0.3rem;" title="تعديل">
                                <span style="font-size: 1rem;">✎</span> تعديل
                            </button>
                            <button onclick="deleteUser(${user.id})" style="background: var(--accent); color: white; padding: 0.4rem 0.8rem; font-size: 0.85rem; width: auto; border-radius: 8px; display: flex; align-items: center; gap: 0.3rem;">
                                <span style="font-size: 0.9rem;">🗑️</span> حذف
                            </button>
                        ` : ''}
                        ${user.id === currentUser.id ? `
                            <button onclick="editUser(${user.id})" style="background: var(--primary); color: var(--secondary); padding: 0.4rem 0.8rem; font-size: 0.85rem; width: auto; border-radius: 8px; border: none; cursor:pointer; display: flex; align-items: center; gap: 0.3rem;" title="تعديل ملفي">
                                <span style="font-size: 1rem;">✎</span> تعديل ملفي
                            </button>
                        ` : ''}
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

function toggleModal(show) {
    elements.userModal.classList.toggle('hidden', !show);
}

async function handleAddUser() {
    const fullname = document.getElementById('new-user-fullname').value;
    const username = document.getElementById('new-user-username').value;
    const password = document.getElementById('new-user-password').value;
    const role = document.getElementById('new-user-role').value;

    if (!fullname || !username) return alert('يرجى ملء جميع الخانات');

    try {
        if (editingUserId) {
            await db.collection("users").doc(String(editingUserId)).update({
                fullname, username, role,
                ...(password && { password })
            });
            alert('تم تحديث بيانات المستخدم بنجاح');
        } else {
            const newId = Date.now();
            await db.collection("users").doc(String(newId)).set({
                id: newId,
                fullname,
                username,
                password: password || '123',
                role
            });
            alert(`تم إضافة ${role === 'admin' ? 'المدير' : 'المستخدم'} بنجاح`);
        }
        toggleModal(false);
    } catch (e) {
        alert("حدث خطأ: " + e.message);
    }
}

window.editUser = function (id) {
    const user = users.find(u => u.id === id);
    if (!user) return;

    // Permission check: Only Super Admin can edit Super Admin
    if (user.username === 'admin' && currentUser.username !== 'admin') {
        return alert('ليس لديك صلاحية لتعديل بيانات المالك الأساسي للنظام');
    }

    editingUserId = id;
    document.getElementById('modal-title').textContent = user.id === currentUser.id ? 'تعديل ملفي الشخصي' : `تعديل بيانات ${user.role === 'admin' ? 'المدير' : 'المستخدم'}`;
    document.getElementById('new-user-fullname').value = user.fullname;
    document.getElementById('new-user-username').value = user.username;
    document.getElementById('new-user-password').value = '';
    document.getElementById('new-user-password').placeholder = "أدخل كلمة مرور جديدة للتعيين";
    document.getElementById('new-user-role').value = user.role;

    // Disable role change if not Super Admin OR if editing the primary 'admin' account
    document.getElementById('new-user-role').disabled = (currentUser.username !== 'admin' || user.username === 'admin');

    toggleModal(true);
};

// Global delete function for simplicity in inline onclick
window.deleteUser = async function (id) {
    const userToDelete = users.find(u => u.id === id);
    if (!userToDelete) return;

    if (userToDelete.username === 'admin') return alert('لا يمكن حذف المالك الأساسي للنظام');
    if (userToDelete.id === currentUser.id) return alert('لا يمكنك حذف حسابك الخاص');

    if (confirm(`هل أنت متأكد من حذف المستخدم "${userToDelete.fullname}"؟`)) {
        try {
            await db.collection("users").doc(String(id)).delete();
            alert("تم حذف المستخدم بنجاح");
        } catch (e) {
            alert("حدث خطأ أثناء الحذف: " + e.message);
        }
    }
};

// -- New Password Functions --
function toggleChangePwModal(show) {
    elements.changePwModal.classList.toggle('hidden', !show);
    if (!show) {
        elements.newPasswordInput.value = '';
        elements.confirmPasswordInput.value = '';
    }
}

async function handleSavePassword() {
    const newPw = elements.newPasswordInput.value;
    const confirmPw = elements.confirmPasswordInput.value;

    if (!newPw) return alert('يرجى إدخال كلمة المرور الجديدة');
    if (newPw !== confirmPw) return alert('كلمتا المرور غير متطابقتين');

    try {
        await db.collection("users").doc(String(currentUser.id)).update({
            password: newPw
        });

        // Update session storage too
        currentUser.password = newPw;
        sessionStorage.setItem('ao_current_user', JSON.stringify(currentUser));

        alert('تم تغيير كلمة المرور بنجاح');
        toggleChangePwModal(false);
    } catch (e) {
        alert("حدث خطأ: " + e.message);
    }
}

// -- Bulk Add Functions --
function toggleBulkModal(show) {
    elements.bulkModal.classList.toggle('hidden', !show);
    if (!show) elements.bulkInput.value = '';
}

async function handleBulkAdd() {
    const rawInput = elements.bulkInput.value;
    if (!rawInput.trim()) return alert('يرجى إدخال أسماء المستخدمين');

    const names = rawInput.split('\n').map(n => n.trim()).filter(n => n !== '');
    let addedCount = 0;
    const batch = db.batch();

    names.forEach(fullname => {
        const baseUsername = fullname.toLowerCase().replace(/\s+/g, '_');
        const username = baseUsername + Math.floor(Math.random() * 100);
        const newId = Date.now() + addedCount;

        const userRef = db.collection("users").doc(String(newId));
        batch.set(userRef, {
            id: newId,
            fullname,
            username,
            password: '123',
            role: 'user'
        });
        addedCount++;
    });

    try {
        await batch.commit();
        toggleBulkModal(false);
        alert(`تم إضافة ${addedCount} مستخدم بنجاح!`);
    } catch (e) {
        alert("حدث خطأ أثناء الإضافة الجماعية: " + e.message);
    }
}

function toggleSyncModal(show) {
    elements.syncModal.classList.toggle('hidden', !show);
}

async function syncWithGoogleSheets(silent = false) {
    const url = elements.gsheetsUrlInput.value.trim();
    if (!url) {
        if (!silent) alert('يرجى إدخال رابط CSV من جوجل شيت');
        return;
    }

    if (!silent) elements.gsheetsSyncBtn.textContent = 'جاري المزامنة...';

    try {
        const response = await fetch(url);
        if (!response.ok) throw new Error('فشل الوصول للرابط');

        const data = await response.text();
        const rows = data.split('\n').map(row => row.split(','));

        // Skip header (Assume: Name, Username, Password, Role)
        const newUsersCount = processImportedData(rows.slice(1));

        localStorage.setItem('ao_gsheets_url', url);
        if (!silent) alert(`تمت المزامنة بنجاح! تم تحديث/إضافة ${newUsersCount} مستخدم.`);
    } catch (error) {
        console.error('Sync Error:', error);
        if (!silent) alert('حدث خطأ أثناء المزامنة. تأكد من أن الرابط "منشور للويب" كملف CSV.');
    } finally {
        if (!silent) elements.gsheetsSyncBtn.textContent = 'بدء المزامنة اللحظية';
    }
}

function handleExcelImport(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function (e) {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];

        // Convert to array of arrays
        const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
        const newUsersCount = processImportedData(rows.slice(1));

        alert(`تم الاستيراد بنجاح! تم إضافة/تحديث ${newUsersCount} مستخدم من الملف.`);
        elements.excelFileInput.value = ''; // Reset input
    };
    reader.readAsArrayBuffer(file);
}

function processImportedData(rows) {
    let count = 0;
    rows.forEach(row => {
        if (row.length < 2) return; // Skip empty rows
        const [fullname, username, password, role] = row.map(s => String(s || '').trim());
        if (!fullname || !username) return;

        const userIndex = users.findIndex(u => u.username === username);
        if (userIndex !== -1) {
            // Update existing
            users[userIndex].fullname = fullname;
            if (password) users[userIndex].password = password;
            if (role) users[userIndex].role = role;
        } else {
            // Add new
            users.push({
                id: Date.now() + Math.random(),
                fullname,
                username,
                password: password || '123',
                role: role || 'user'
            });
        }
        count++;
    });

    localStorage.setItem('ao_users', JSON.stringify(users));
    renderUsersList();
    populateUserDropdown();
    return count;
}

function handleExportExcel() {
    // Filter attendance to ONLY include regular users (exclude admins)
    const regularUserIds = new Set(users.filter(u => u.role === 'user').map(u => u.id));
    const filteredAttendance = attendance.filter(a => regularUserIds.has(a.userId));

    if (filteredAttendance.length === 0) return alert('لا توجد بيانات حضور للطلاب لتصديرها');

    // Header for Excel
    let excelContent = 'الاسم\tالتاريخ\tالوقت\n';

    // Body
    filteredAttendance.forEach(record => {
        const user = users.find(u => u.id === record.userId);
        const name = user ? user.fullname : 'مستخدم محذوف';
        excelContent += `${name}\t${record.date}\t${record.time}\n`;
    });

    navigator.clipboard.writeText(excelContent).then(() => {
        alert('تم نسخ بيانات حضور الطلاب بنجاح! يمكنك الآن لصقها في ملف الأكسل.');
    }).catch(err => {
        console.error('Failure to copy: ', err);
        alert('حدث خطأ أثناء نسخ البيانات');
    });
}

// -- History Functions --
function toggleHistoryModal(show) {
    elements.historyModal.classList.toggle('hidden', !show);
}

window.showHistory = function (userId) {
    const user = users.find(u => u.id === userId);
    if (!user) return;

    document.getElementById('history-modal-title').textContent = `سجل حضور: ${user.fullname}`;

    // Sort attendance for this user (newest first)
    const userAttendance = attendance
        .filter(a => a.userId === userId)
        .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

    if (userAttendance.length === 0) {
        elements.historyList.innerHTML = '<p style="text-align: center; color: var(--text-muted); padding: 2rem;">لا يوجد سجل حضور مسجل لهذا المستخدم.</p>';
    } else {
        elements.historyList.innerHTML = userAttendance.map(record => {
            // If date is stored as "YYYY-MM-DD", let's try to get a nice Arabic day name
            const dateObj = new Date(record.date);
            const dayName = dateObj.toLocaleDateString('ar-EG', { weekday: 'long' });
            const formattedDate = dateObj.toLocaleDateString('ar-EG', { year: 'numeric', month: '2-digit', day: '2-digit' });

            return `
                <div style="background: rgba(255,255,255,0.05); padding: 1rem; border-radius: 12px; border: 1px solid rgba(255,255,255,0.1); display: flex; justify-content: space-between; align-items: center;">
                    <div>
                        <div style="font-weight: 700; color: var(--primary);">${dayName}</div>
                        <div style="font-size: 0.8rem; color: var(--text-muted);">${formattedDate}</div>
                    </div>
                    <div style="text-align: left;">
                        <span style="background: rgba(74, 222, 128, 0.1); color: #4ade80; padding: 0.3rem 0.8rem; border-radius: 20px; font-size: 0.9rem; font-weight: 700; border: 1px solid rgba(74, 222, 128, 0.2);">
                            ${record.time}
                        </span>
                    </div>
                </div>
            `;
        }).join('');
    }

    toggleHistoryModal(true);
};

// Register Service Worker for PWA
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js')
            .then(reg => console.log('Service Worker Registered'))
            .catch(err => console.log('Service Worker Failed', err));
    });
}

// Start the app
init();
