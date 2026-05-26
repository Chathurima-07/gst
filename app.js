// ========== SUPABASE CLOUD DATABASE SETUP ==========
const SUPABASE_URL = "https://bgxpnlkuozizgqclzeqc.supabase.co";
const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJneHBubGt1b3ppemdxY2x6ZXFjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzk0MzA2NTUsImV4cCI6MjA5NTAwNjY1NX0.gfBLdmBzp9cfZ7vX2I5_y7svUE1r1IF5KqaV8NqQ0ic";
const ADMIN_EMAIL_DOMAIN = '@srkrishnatex.com';

const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const OWNER_MOBILE = "9100288963"; // Used for Sold Out Whatsapp Alerts

// ========== ADMIN AUTH (only admin can change data) ==========
let isAdmin = false;
let isViewerMode = false;
let adminAuthConfig = null;
let viewerAccounts = [];
const VIEWER_SESSION_KEY = 'gst_viewer_session';

const AUTH_SALT = 'srkrishna_tex_gst_2024';

async function hashPassword(password) {
    const data = new TextEncoder().encode(password + AUTH_SALT);
    const buf = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function getAdminEmail(adminId) {
    return adminId.toLowerCase().trim() + ADMIN_EMAIL_DOMAIN;
}

async function loadAdminAuth() {
    try {
        const { data, error } = await supabaseClient.from('app_data').select('data').eq('id', 'auth').maybeSingle();
        if (!error && data && data.data) {
            adminAuthConfig = data.data;
        } else {
            adminAuthConfig = null;
        }
    } catch (e) {
        adminAuthConfig = null;
    }
    updateLoginUI();
    return adminAuthConfig;
}

async function loadViewerAccounts() {
    try {
        const { data, error } = await supabaseClient.from('app_data').select('data').eq('id', 'viewers').maybeSingle();
        if (!error && data && Array.isArray(data.data)) {
            viewerAccounts = data.data;
        } else {
            viewerAccounts = [];
        }
    } catch (e) {
        viewerAccounts = [];
    }
    return viewerAccounts;
}

async function saveViewerAccounts() {
    const { error } = await supabaseClient.from('app_data').upsert({ id: 'viewers', data: viewerAccounts });
    if (error) throw error;
}

function updateLoginUI() {
    const setupPanel = document.getElementById('setup-admin-panel');
    const loginForm = document.getElementById('login-form');
    if (!setupPanel) return;

    const needsSetup = !adminAuthConfig || !adminAuthConfig.passwordHash;
    if (needsSetup) {
        setupPanel.style.display = 'block';
        if (loginForm) loginForm.style.display = 'none'; // hide regular login if setup needed
    } else {
        setupPanel.style.display = 'none';
        if (loginForm) loginForm.style.display = 'block';
    }
}

function showAuthSection(section) {
    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');
    const loginButton = document.getElementById('show-login-btn');
    const registerButton = document.getElementById('show-register-btn');

    if (loginForm) loginForm.style.display = section === 'login' ? 'block' : 'none';
    if (registerForm) registerForm.style.display = section === 'register' ? 'block' : 'none';
    if (loginButton) loginButton.classList.toggle('active', section === 'login');
    if (registerButton) registerButton.classList.toggle('active', section === 'register');
}

function getLoginId(identifier) {
    const value = identifier.toLowerCase().trim();
    return value.includes('@') ? value.split('@')[0] : value;
}

function getLoginEmail(identifier) {
    const value = identifier.toLowerCase().trim();
    return value.includes('@') ? value : getAdminEmail(value);
}

function requireAdmin(actionName) {
    if (isAdmin) return true;
    alert('Only admin can ' + (actionName || 'change data') + '. Please login with your Admin ID and password.');
    return false;
}

async function finishAdminLogin() {
    isAdmin = true;
    showMainApp('admin');
    await initialCloudSync();
    updateUI();
}

function updateAdminUI() {
    const adminElements = document.querySelectorAll('.admin-only');
    adminElements.forEach(el => {
        el.style.display = isAdmin ? '' : 'none';
    });
}

function showMainApp(mode) {
    document.getElementById('login-screen').classList.add('hidden');
    document.getElementById('main-app').style.display = 'flex';
    document.getElementById('sync-badge').style.display = 'flex';

    const badge = document.getElementById('user-role-badge');
    const logoutBtn = document.getElementById('logout-btn');
    const greeting = document.querySelector('.greeting h1');
    const greetingSub = document.querySelector('.greeting p');

    if (mode === 'admin') {
        isAdmin = true;
        isViewerMode = false;
        document.body.classList.remove('read-only-mode');
        badge.textContent = 'Admin';
        badge.className = 'role-badge admin';
        if (greeting) greeting.textContent = 'Welcome back, Admin';
        if (greetingSub) greetingSub.textContent = 'You can add & edit data. Changes sync to all devices instantly.';
        document.getElementById('change-pwd-btn').style.display = 'inline-flex';
    } else {
        isAdmin = false;
        isViewerMode = true;
        document.body.classList.add('read-only-mode');
        badge.textContent = 'View Only';
        badge.className = 'role-badge viewer';
        if (greeting) greeting.textContent = 'Sri Krishna Tex';
        if (greetingSub) greetingSub.textContent = 'View-only mode — data updates automatically from server.';
        document.getElementById('change-pwd-btn').style.display = 'none';
    }

    updateAdminUI();

    // Logout visible for both admin and view-only
    if (logoutBtn) logoutBtn.style.display = 'inline-flex';
    const sidebarLogout = document.getElementById('sidebar-logout-btn');
    if (sidebarLogout) sidebarLogout.style.display = 'flex';
}

async function adminLogin(loginIdentifier, password) {
    const loginValue = loginIdentifier.toLowerCase().trim();
    await loadAdminAuth();
    await loadViewerAccounts();

    const adminId = getLoginId(loginValue);

    // Primary: admin password saved in app_data
    if (adminAuthConfig && adminAuthConfig.passwordHash) {
        const hash = await hashPassword(password);
        if (adminId === (adminAuthConfig.adminId || 'admin').toLowerCase() && hash === adminAuthConfig.passwordHash) {
            await finishAdminLogin();
            return;
        }
    }

    // Viewer accounts stored in app_data
    const viewer = viewerAccounts.find(u => u.adminId.toLowerCase() === adminId);
    if (viewer) {
        const hash = await hashPassword(password);
        if (hash === viewer.passwordHash) {
            localStorage.setItem(VIEWER_SESSION_KEY, viewer.adminId);
            isAdmin = false;
            showMainApp('viewer');
            await initialCloudSync();
            updateUI();
            return;
        }
    }

    throw new Error('Invalid credentials. Please try again.');
}

async function setupAdminPassword(adminId, password, confirmPassword) {
    if (adminAuthConfig && adminAuthConfig.passwordHash && !isAdmin) {
        throw new Error('Admin password is already set. Only logged-in admin can change the password.');
    }
    if (password.length < 6) throw new Error('Password must be at least 6 characters.');
    if (password !== confirmPassword) throw new Error('Passwords do not match.');

    const hash = await hashPassword(password);
    const config = { adminId: adminId.toLowerCase().trim() || 'admin', passwordHash: hash };

    const { error } = await supabaseClient.from('app_data').upsert({ id: 'auth', data: config });
    if (error) throw new Error('Could not save password: ' + error.message);

    adminAuthConfig = config;
    await adminLogin(config.adminId, password);
}

window.logout = async function () {
    await supabaseClient.auth.signOut();
    localStorage.removeItem('gst_admin_session');
    localStorage.removeItem(VIEWER_SESSION_KEY);
    isAdmin = false;
    isViewerMode = false;
    document.getElementById('login-screen').classList.remove('hidden');
    document.getElementById('main-app').style.display = 'none';
    document.getElementById('sync-badge').style.display = 'none';
    document.body.classList.remove('read-only-mode');
    document.getElementById('logout-btn').style.display = 'none';
    const sidebarLogout = document.getElementById('sidebar-logout-btn');
    if (sidebarLogout) sidebarLogout.style.display = 'none';
    const loginForm = document.getElementById('login-form');
    if (loginForm) loginForm.reset();
    document.getElementById('login-error').style.display = 'none';
};

window.adminLogout = window.logout;

async function initAuth() {
    await loadAdminAuth();
    await loadViewerAccounts();

    const viewerSession = localStorage.getItem(VIEWER_SESSION_KEY);
    if (viewerSession) {
        const viewer = viewerAccounts.find(u => u.adminId.toLowerCase() === viewerSession.toLowerCase());
        if (viewer) {
            isAdmin = false;
            showMainApp('viewer');
            return true;
        }
    }

    const { data: { session } } = await supabaseClient.auth.getSession();
    if (session) {
        const userEmail = (session.user?.email || '').toLowerCase();
        const adminEmail = adminAuthConfig ? getAdminEmail(adminAuthConfig.adminId || 'admin') : null;
        if (adminEmail && userEmail === adminEmail) {
            showMainApp('admin');
            isAdmin = true;
        } else {
            showMainApp('viewer');
            isAdmin = false;
        }
        return true;
    }
    return false;
}

document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('login-error');
    const btn = document.getElementById('login-btn');
    errEl.style.display = 'none';
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Logging in...';
    try {
        await adminLogin(
            document.getElementById('login-identifier').value,
            document.getElementById('login-password').value
        );
    } catch (err) {
        errEl.textContent = err.message;
        errEl.style.display = 'block';
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-lock"></i> Login';
    }
});

document.getElementById('show-login-btn').addEventListener('click', () => showAuthSection('login'));
document.getElementById('show-register-btn').addEventListener('click', () => showAuthSection('register'));

document.getElementById('register-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('register-error');
    const successEl = document.getElementById('register-success');
    const btn = document.querySelector('#register-form button[type="submit"]');
    const adminId = document.getElementById('register-admin-id').value.trim();
    const password = document.getElementById('register-password').value;
    const confirmPassword = document.getElementById('register-password-confirm').value;

    errEl.style.display = 'none';
    successEl.style.display = 'none';

    if (password.length < 6) {
        errEl.textContent = 'Password must be at least 6 characters.';
        errEl.style.display = 'block';
        return;
    }
    if (password !== confirmPassword) {
        errEl.textContent = 'Passwords do not match.';
        errEl.style.display = 'block';
        return;
    }

    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Registering...';
    try {
        await loadViewerAccounts();
        const normalizedAdminId = adminId.toLowerCase();
        if (normalizedAdminId === (adminAuthConfig?.adminId || 'admin').toLowerCase()) {
            throw new Error('This admin ID is reserved. Choose a different one.');
        }
        if (viewerAccounts.some(u => u.adminId.toLowerCase() === normalizedAdminId)) {
            throw new Error('This Admin ID is already registered. Please choose a different one.');
        }

        const passwordHash = await hashPassword(password);
        viewerAccounts.push({ adminId: normalizedAdminId, passwordHash });
        await saveViewerAccounts();
        localStorage.setItem(VIEWER_SESSION_KEY, normalizedAdminId);

        isAdmin = false;
        showMainApp('viewer');
        await initialCloudSync();
        updateUI();
        successEl.textContent = 'Registration complete. You are signed in as view-only.';
        successEl.style.display = 'block';
        document.getElementById('register-form').reset();
    } catch (err) {
        errEl.textContent = err.message;
        errEl.style.display = 'block';
    } finally {
        btn.disabled = false;
        btn.innerHTML = 'Create Account';
    }
});

document.getElementById('setup-admin-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('setup-error');
    const btn = document.getElementById('setup-btn');
    errEl.style.display = 'none';
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving...';
    try {
        await setupAdminPassword(
            document.getElementById('setup-admin-id').value,
            document.getElementById('setup-password').value,
            document.getElementById('setup-password-confirm').value
        );
    } catch (err) {
        errEl.textContent = err.message;
        errEl.style.display = 'block';
    } finally {
        btn.disabled = false;
        btn.innerHTML = 'Create Password & Login';
    }
});

const changePwdForm = document.getElementById('change-pwd-form');
if (changePwdForm) {
    changePwdForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const errEl = document.getElementById('change-pwd-error');
        const successEl = document.getElementById('change-pwd-success');
        const btn = document.getElementById('change-pwd-submit-btn');

        errEl.style.display = 'none';
        successEl.style.display = 'none';

        const oldPwd = document.getElementById('change-pwd-old').value;
        const newPwd = document.getElementById('change-pwd-new').value;
        const confirmPwd = document.getElementById('change-pwd-confirm').value;

        if (newPwd.length < 6) {
            errEl.textContent = 'New password must be at least 6 characters.';
            errEl.style.display = 'block';
            return;
        }

        if (newPwd !== confirmPwd) {
            errEl.textContent = 'New passwords do not match.';
            errEl.style.display = 'block';
            return;
        }

        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Updating...';

        try {
            await loadAdminAuth();
            if (!adminAuthConfig || !adminAuthConfig.passwordHash) {
                throw new Error('Admin password is not set yet.');
            }

            const oldHash = await hashPassword(oldPwd);
            if (oldHash !== adminAuthConfig.passwordHash) {
                throw new Error('Current password is incorrect.');
            }

            const newHash = await hashPassword(newPwd);
            const config = { adminId: adminAuthConfig.adminId || 'admin', passwordHash: newHash };

            const { error } = await supabaseClient.from('app_data').upsert({ id: 'auth', data: config });
            if (error) throw new Error('Could not save new password: ' + error.message);

            adminAuthConfig = config;
            successEl.textContent = 'Password updated successfully!';
            successEl.style.display = 'block';
            changePwdForm.reset();

            // Auto-close after success
            setTimeout(() => {
                closeModal('change-pwd-modal');
                successEl.style.display = 'none';
            }, 2000);

        } catch (err) {
            errEl.textContent = err.message;
            errEl.style.display = 'block';
        } finally {
            btn.disabled = false;
            btn.innerHTML = 'Update Password';
        }
    });
}

// Removed show-setup-btn listener since button was removed in the UI update

document.getElementById('view-only-btn').addEventListener('click', async () => {
    showMainApp('viewer');
    await initialCloudSync();
    updateUI();
});

function updateSyncBadge(online) {
    const badge = document.getElementById('sync-badge');
    const text = document.getElementById('sync-badge-text');
    if (!badge) return;
    badge.classList.toggle('offline', !online);
    text.textContent = online ? 'Live sync — Server connected' : 'Offline — using cached data';
}

// Load from localStorage as initial cache (instant load while cloud syncs)
let inventory = JSON.parse(localStorage.getItem('gst_inventory')) || [];
let salesHistory = JSON.parse(localStorage.getItem('gst_sales')) || [];
let purchaseInvoices = JSON.parse(localStorage.getItem('gst_purchases')) || [];

let invoiceCounter = parseInt(localStorage.getItem('gst_inv_counter')) || 189;
let quotationCounter = parseInt(localStorage.getItem('gst_quot_counter')) || 1;
if (salesHistory.length > 0) {
    const maxInv = salesHistory.reduce((max, s) => Math.max(max, s.invoiceId || 0), 0);
    invoiceCounter = Math.max(invoiceCounter, maxInv + 1);
    const maxQuot = salesHistory
        .filter(s => s.billType === 'quotation')
        .reduce((max, s) => Math.max(max, s.invoiceId || 0), 0);
    quotationCounter = Math.max(quotationCounter, maxQuot + 1);
}
let currentCart = [];
let _isSyncingFromCloud = false; // Prevents infinite sync loops

// Save to BOTH localStorage (offline cache) AND Supabase (cloud sync)
async function saveState() {
    // 1. Save locally (instant, works offline)
    localStorage.setItem('gst_inventory', JSON.stringify(inventory));
    localStorage.setItem('gst_sales', JSON.stringify(salesHistory));
    localStorage.setItem('gst_purchases', JSON.stringify(purchaseInvoices));
    localStorage.setItem('gst_inv_counter', invoiceCounter);
    localStorage.setItem('gst_quot_counter', quotationCounter);

    // 2. Push to Supabase (admin only — viewers cannot change server data)
    if (!_isSyncingFromCloud && isAdmin) {
        try {
            const { error } = await supabaseClient.from('app_data').upsert([
                { id: 'inventory', data: inventory },
                { id: 'sales', data: salesHistory },
                { id: 'purchases', data: purchaseInvoices },
                { id: 'settings', data: { invoiceCounter, quotationCounter, updatedAt: Date.now() } }
            ]);
            if (error) throw error;
            updateSyncBadge(true);
        } catch (e) {
            console.warn('Cloud sync error:', e);
            updateSyncBadge(false);
        }
    }

    updateUI();
}

// ========== REAL-TIME CLOUD LISTENERS ==========
// These automatically update this device when data changes in PostgreSQL

supabaseClient
    .channel('custom-all-channel')
    .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'app_data' },
        (payload) => {
            const row = payload.new;
            if (!row || !row.id) return;

            _isSyncingFromCloud = true;

            try {
                if (row.id === 'inventory') {
                    inventory = Array.isArray(row.data) ? row.data : [];
                    localStorage.setItem('gst_inventory', JSON.stringify(inventory));
                } else if (row.id === 'sales') {
                    salesHistory = Array.isArray(row.data) ? row.data : [];
                    localStorage.setItem('gst_sales', JSON.stringify(salesHistory));

                    if (salesHistory.length > 0) {
                        const maxInv = salesHistory
                            .filter(s => (s.billType || 'invoice') === 'invoice')
                            .reduce((max, s) => Math.max(max, parseInt(s.invoiceId) || 0), 0);
                        invoiceCounter = Math.max(invoiceCounter, maxInv + 1);
                        localStorage.setItem('gst_inv_counter', invoiceCounter);

                        const maxQuot = salesHistory
                            .filter(s => s.billType === 'quotation')
                            .reduce((max, s) => Math.max(max, parseInt(s.invoiceId) || 0), 0);
                        quotationCounter = Math.max(quotationCounter, maxQuot + 1);
                        localStorage.setItem('gst_quot_counter', quotationCounter);
                    }
                } else if (row.id === 'purchases') {
                    purchaseInvoices = Array.isArray(row.data) ? row.data : [];
                    localStorage.setItem('gst_purchases', JSON.stringify(purchaseInvoices));
                } else if (row.id === 'settings') {
                    if (row.data) {
                        if (row.data.invoiceCounter) {
                            invoiceCounter = Math.max(invoiceCounter, parseInt(row.data.invoiceCounter) || invoiceCounter);
                            localStorage.setItem('gst_inv_counter', invoiceCounter);
                        }
                        if (row.data.quotationCounter) {
                            quotationCounter = Math.max(quotationCounter, parseInt(row.data.quotationCounter) || quotationCounter);
                            localStorage.setItem('gst_quot_counter', quotationCounter);
                        }
                    }
                }

                updateSyncBadge(true);
                updateUI();
                populateSalesSelect();
            } catch (e) {
                console.warn('Realtime sync error:', e);
            } finally {
                _isSyncingFromCloud = false;
            }
        }
    )
    .subscribe((status) => {
        console.log('Realtime Status:', status);
        if (status === 'SUBSCRIBED') {
            updateSyncBadge(true);
        }
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            updateSyncBadge(false);
        }
    });

window.addEventListener('online', async () => {
    await initialCloudSync();
    updateUI();
    populateSalesSelect();
});

window.addEventListener('offline', () => {
    updateSyncBadge(false);
});

// ========== INITIAL CLOUD SYNC (First time migration) ==========
async function initialCloudSync() {
    try {
        const { data, error } = await supabaseClient.from('app_data').select('*');
        if (error) throw error;

        let hasCloudData = false;
        if (data && data.length > 0) {
            for (const row of data) {
                if (row.id === 'inventory' && Array.isArray(row.data) && row.data.length > 0) {
                    hasCloudData = true;
                    break;
                }
            }
        }

        if (!hasCloudData && inventory.length > 0 && isAdmin) {
            // First time: push existing local data to cloud. Only admin can migrate local data.
            console.log('First sync: uploading local data to cloud...');
            await saveState();
        } else if (hasCloudData) {
            // Cloud has data: load it
            for (const row of data) {
                if (row.id === 'inventory') inventory = Array.isArray(row.data) ? row.data : [];
                if (row.id === 'sales') salesHistory = Array.isArray(row.data) ? row.data : [];
                if (row.id === 'purchases') purchaseInvoices = Array.isArray(row.data) ? row.data : [];
                if (row.id === 'settings' && row.data) {
                    if (row.data.invoiceCounter) invoiceCounter = parseInt(row.data.invoiceCounter) || invoiceCounter;
                    if (row.data.quotationCounter) quotationCounter = parseInt(row.data.quotationCounter) || quotationCounter;
                }
            }

            if (salesHistory.length > 0) {
                const maxInv = salesHistory
                    .filter(s => (s.billType || 'invoice') === 'invoice')
                    .reduce((max, s) => Math.max(max, parseInt(s.invoiceId) || 0), 0);
                invoiceCounter = Math.max(invoiceCounter, maxInv + 1);

                const maxQuot = salesHistory
                    .filter(s => s.billType === 'quotation')
                    .reduce((max, s) => Math.max(max, parseInt(s.invoiceId) || 0), 0);
                quotationCounter = Math.max(quotationCounter, maxQuot + 1);
            }

            localStorage.setItem('gst_inventory', JSON.stringify(inventory));
            localStorage.setItem('gst_sales', JSON.stringify(salesHistory));
            localStorage.setItem('gst_purchases', JSON.stringify(purchaseInvoices));
            localStorage.setItem('gst_inv_counter', invoiceCounter);
            localStorage.setItem('gst_quot_counter', quotationCounter);

            updateSyncBadge(true);
            updateUI();
            populateSalesSelect();
        } else {
            updateSyncBadge(true);
        }
    } catch (e) {
        console.warn('Cloud sync failed, working offline:', e);
        updateSyncBadge(false);
    }
}

// Bill type UI
function getSelectedBillType() {
    const q = document.getElementById('bill-type-quotation');
    return q && q.checked ? 'quotation' : 'invoice';
}

function updateBillTypeUI() {
    const isQuotation = getSelectedBillType() === 'quotation';
    document.getElementById('sale-number-label').innerText = isQuotation ? 'Quotation Number' : 'Invoice Number';
    document.getElementById('sales-page-title').innerText = isQuotation
        ? 'New Quotation (Estimate Bill)'
        : 'New Sale (Tax Invoice)';
    document.getElementById('complete-sale-btn').innerHTML = isQuotation
        ? '<i class="fa-solid fa-print"></i> Save Quotation & Print'
        : '<i class="fa-solid fa-print"></i> Complete Sale & Print Tax Invoice';
    document.getElementById('bill-type-invoice-label').classList.toggle('active', !isQuotation);
    document.getElementById('bill-type-quotation-label').classList.toggle('active', isQuotation);
    initSalesForm();
}

document.getElementById('bill-type-invoice').addEventListener('change', updateBillTypeUI);
document.getElementById('bill-type-quotation').addEventListener('change', updateBillTypeUI);

// App bootstrap
(async function bootstrap() {
    await loadAdminAuth();
    const hadSession = await initAuth();
    if (!hadSession) {
        document.getElementById('login-screen').classList.remove('hidden');
    }
    await initialCloudSync();
    updateUI();
    populateSalesSelect();
})();

// Navigation Logic
const navLinks = document.querySelectorAll('.nav-links li');
const views = document.querySelectorAll('.view-section');

navLinks.forEach(link => {
    link.addEventListener('click', () => {
        navLinks.forEach(l => l.classList.remove('active'));
        views.forEach(v => v.classList.remove('active'));

        link.classList.add('active');
        const target = link.getAttribute('data-target');
        document.getElementById(target).classList.add('active');

        if (target === 'sales') {
            populateSalesSelect();
            initSalesForm();
        }
    });
});

// Modal Logic
function openModal(id) {
    document.getElementById(id).classList.add('active');
}

function closeModal(id) {
    document.getElementById(id).classList.remove('active');
}

// Format Currency
const formatCurrency = (amount) => amount.toFixed(2);
const formatCurrencySymbol = (amount) => '₹' + amount.toFixed(2);

function formatDate(dateStr) {
    if (!dateStr) return '-';
    const date = new Date(dateStr);
    if (isNaN(date)) return '-';
    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    const d = String(date.getDate()).padStart(2, '0');
    const m = months[date.getMonth()];
    const y = date.getFullYear();
    return `${d}-${m}-${y}`;
}

// Number to Words for Invoice
function numberToWords(num) {
    const a = ['', 'One ', 'Two ', 'Three ', 'Four ', 'Five ', 'Six ', 'Seven ', 'Eight ', 'Nine ', 'Ten ', 'Eleven ', 'Twelve ', 'Thirteen ', 'Fourteen ', 'Fifteen ', 'Sixteen ', 'Seventeen ', 'Eighteen ', 'Nineteen '];
    const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    if ((num = num.toString()).length > 9) return 'overflow';
    n = ('000000000' + num).substr(-9).match(/^(\d{2})(\d{2})(\d{2})(\d{1})(\d{2})$/);
    if (!n) return; var str = '';
    str += (n[1] != 0) ? (a[Number(n[1])] || b[n[1][0]] + ' ' + a[n[1][1]]) + 'Crore ' : '';
    str += (n[2] != 0) ? (a[Number(n[2])] || b[n[2][0]] + ' ' + a[n[2][1]]) + 'Lakh ' : '';
    str += (n[3] != 0) ? (a[Number(n[3])] || b[n[3][0]] + ' ' + a[n[3][1]]) + 'Thousand ' : '';
    str += (n[4] != 0) ? (a[Number(n[4])] || b[n[4][0]] + ' ' + a[n[4][1]]) + 'Hundred ' : '';
    str += (n[5] != 0) ? ((str != '') ? 'and ' : '') + (a[Number(n[5])] || b[n[5][0]] + ' ' + a[n[5][1]]) + 'Only' : 'Only';
    return str;
}

// Check for duplicate Purchase Invoice
function isDuplicateInvoice(invNo) {
    return purchaseInvoices.includes(invNo.toUpperCase().trim());
}

// Add or Edit Item
document.getElementById('add-item-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!requireAdmin('add or edit inventory')) return;
    const editId = document.getElementById('edit-item-id').value;
    const name = document.getElementById('add-name').value;
    const hsn = document.getElementById('add-hsn').value;
    const price = parseFloat(document.getElementById('add-price').value);
    const qty = parseFloat(document.getElementById('add-qty').value);
    let unit = document.getElementById('add-unit').value;
    if (unit === 'Other') {
        unit = document.getElementById('add-unit-other').value.trim() || 'Nos';
    }
    const purDate = document.getElementById('add-pur-date').value;
    const purInv = document.getElementById('add-pur-inv').value.trim();
    const purShop = document.getElementById('add-pur-shop').value.trim();
    const purAddress = document.getElementById('add-pur-address').value.trim();

    if (editId) {
        // Edit existing item
        const item = inventory.find(i => i.id === editId);
        if (item) {
            item.name = name;
            item.hsn = hsn || '-';
            item.price = price;
            // Only update stock if they explicitly changed it in the form
            item.stock = qty;
            item.unit = unit;
            item.lastPurDate = purDate;
            item.lastPurInv = purInv.toUpperCase();
            item.lastSupplier = purShop;
            item.lastSupplierAddress = purAddress;
        }
    } else {
        // Add new item
        if (isDuplicateInvoice(purInv)) {
            if (!confirm(`Warning: The Purchase Invoice No "${purInv}" has already been used before. Do you still want to proceed?`)) {
                return; // Cancel
            }
        }
        inventory.push({
            id: 'ITM' + Date.now(),
            name,
            hsn: hsn || '-',
            price,
            stock: qty,
            unit: unit,
            sold: 0,
            lastPurDate: purDate,
            lastPurInv: purInv.toUpperCase(),
            lastSupplier: purShop,
            lastSupplierAddress: purAddress
        });
    }

    if (purInv && !purchaseInvoices.includes(purInv.toUpperCase())) {
        purchaseInvoices.push(purInv.toUpperCase());
    }

    await saveState();
    closeModal('add-item-modal');
    e.target.reset();
    document.getElementById('edit-item-id').value = '';
    document.getElementById('item-modal-title').innerText = 'Add New Item';
    document.getElementById('add-unit-other-container').style.display = 'none';
});

// Unit Toggle Logic
document.getElementById('add-unit').addEventListener('change', (e) => {
    const otherContainer = document.getElementById('add-unit-other-container');
    otherContainer.style.display = e.target.value === 'Other' ? 'block' : 'none';
    if (e.target.value === 'Other') {
        document.getElementById('add-unit-other').required = true;
    } else {
        document.getElementById('add-unit-other').required = false;
    }
});

// Open Add Stock Modal
window.openAddStock = function (id) {
    if (!requireAdmin('update stock')) return;
    document.getElementById('stock-item-id').value = id;
    openModal('add-stock-modal');
}

window.editInventoryItem = function (id) {
    if (!requireAdmin('add or edit inventory')) return;
    const item = inventory.find(i => i.id === id);
    if (!item) return;

    document.getElementById('edit-item-id').value = item.id;
    document.getElementById('item-modal-title').innerText = 'Edit Item';
    document.getElementById('add-name').value = item.name;
    document.getElementById('add-hsn').value = item.hsn !== '-' ? item.hsn : '';
    document.getElementById('add-price').value = item.price;
    document.getElementById('add-qty').value = item.stock;

    const unitSelect = document.getElementById('add-unit');
    const options = Array.from(unitSelect.options).map(o => o.value);
    if (options.includes(item.unit)) {
        unitSelect.value = item.unit;
        document.getElementById('add-unit-other-container').style.display = 'none';
    } else {
        unitSelect.value = 'Other';
        document.getElementById('add-unit-other-container').style.display = 'block';
        document.getElementById('add-unit-other').value = item.unit;
    }

    document.getElementById('add-pur-date').value = item.lastPurDate || '';
    document.getElementById('add-pur-inv').value = item.lastPurInv !== 'N/A' ? (item.lastPurInv || '') : '';
    document.getElementById('add-pur-shop').value = item.lastSupplier || '';
    document.getElementById('add-pur-address').value = item.lastSupplierAddress || '';

    openModal('add-item-modal');
}

window.deleteInventoryItem = async function (id) {
    if (!requireAdmin('delete items')) return;
    if (confirm("Are you sure you want to permanently delete this item? This action cannot be undone.")) {
        inventory = inventory.filter(i => i.id !== id);
        await saveState();
    }
}

// Add Stock Form
document.getElementById('add-stock-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!requireAdmin('update stock')) return;
    const id = document.getElementById('stock-item-id').value;
    const qty = parseFloat(document.getElementById('add-stock-qty').value);

    const item = inventory.find(i => i.id === id);
    if (item) {
        item.stock += qty;

        await saveState();
        closeModal('add-stock-modal');
        e.target.reset();
    }
});

// Open Edit Price Modal
window.openEditPrice = function (id) {
    if (!requireAdmin('edit prices')) return;
    const item = inventory.find(i => i.id === id);
    if (item) {
        document.getElementById('edit-price-item-id').value = id;
        document.getElementById('new-price').value = item.price;
        openModal('edit-price-modal');
    }
}

// Edit Price Form
document.getElementById('edit-price-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!requireAdmin('edit prices')) return;
    const id = document.getElementById('edit-price-item-id').value;
    const newPrice = parseFloat(document.getElementById('new-price').value);

    const item = inventory.find(i => i.id === id);
    if (item) {
        item.price = newPrice;
        await saveState();
        closeModal('edit-price-modal');
    }
});

// Search functionality
document.getElementById('inventory-search').addEventListener('input', (e) => {
    const term = e.target.value.toLowerCase();
    updateInventoryTable(term);
});

// Sales Logic
const saleSelect = document.getElementById('sale-item-select');
const saleQty = document.getElementById('sale-qty');

function populateSalesSelect() {
    saleSelect.innerHTML = '<option value="">-- Select an item --</option><option value="custom">Others (Add manual item)</option>';
    inventory.forEach(item => {
        if (item.stock > 0) {
            saleSelect.innerHTML += `<option value="${item.id}">${item.name} - ${formatCurrencySymbol(item.price)}</option>`;
        }
    });
}

function initSalesForm() {
    const isQuotation = getSelectedBillType() === 'quotation';
    document.getElementById('sale-invoice-no').value = isQuotation ? quotationCounter : invoiceCounter;
    document.getElementById('sale-date').value = new Date().toISOString().split('T')[0];
    checkInvoiceDuplicate();
}

const invoiceInput = document.getElementById('sale-invoice-no');
const invoiceStatus = document.getElementById('invoice-status');

invoiceInput.addEventListener('input', checkInvoiceDuplicate);

function checkInvoiceDuplicate() {
    const invNo = parseInt(invoiceInput.value);
    const billType = getSelectedBillType();
    const exists = salesHistory.some(sale =>
        sale.invoiceId == invNo && (sale.billType || 'invoice') === billType
    );
    if (exists) {
        invoiceStatus.innerText = "⚠️ This Bill Number is already completed!";
        invoiceStatus.style.display = 'block';
        invoiceInput.style.borderColor = '#FF7675';
    } else {
        invoiceStatus.style.display = 'none';
        invoiceInput.style.borderColor = 'var(--glass-border)';
    }
    return exists;
}

saleSelect.addEventListener('change', (e) => {
    const id = e.target.value;
    const customContainer = document.getElementById('custom-item-container');
    const availableStockRow = document.getElementById('available-stock-row');

    if (id === 'custom') {
        customContainer.style.display = 'block';
        availableStockRow.style.display = 'none';
        document.getElementById('sale-unit').value = '';
        saleQty.value = 1;
        saleQty.removeAttribute('max');

        // Make custom fields required
        document.getElementById('sale-custom-name').required = true;
        document.getElementById('sale-custom-hsn').required = true;
        document.getElementById('sale-custom-price').required = true;

        updateInvoicePreview();
    } else {
        customContainer.style.display = 'none';
        availableStockRow.style.display = 'flex';

        document.getElementById('sale-custom-name').required = false;
        document.getElementById('sale-custom-hsn').required = false;
        document.getElementById('sale-custom-price').required = false;

        const item = inventory.find(i => i.id === id);
        if (item) {
            document.getElementById('sale-available-stock').value = item.stock;
            document.getElementById('sale-unit').value = item.unit || '';
            saleQty.value = 1;
            updateInvoicePreview();
        } else {
            document.getElementById('sale-available-stock').value = '';
            document.getElementById('sale-unit').value = '';
            saleQty.value = '';
            resetInvoicePreview();
        }
    }
});

// Update preview on custom field changes
document.getElementById('sale-custom-price').addEventListener('input', updateInvoicePreview);
document.getElementById('sale-custom-name').addEventListener('input', updateInvoicePreview);

saleQty.addEventListener('input', updateInvoicePreview);

function updateInvoicePreview() {
    const tbody = document.getElementById('cart-table-body');
    const section = document.getElementById('cart-section');

    if (currentCart.length > 0) section.style.display = 'block';
    else section.style.display = 'none';

    let totalBase = 0;
    let totalCgst = 0;
    let totalSgst = 0;
    let totalGrand = 0;

    currentCart.forEach(item => {
        totalBase += item.baseAmount;
        totalCgst += item.gstAmount / 2;
        totalSgst += item.gstAmount / 2;
        totalGrand += item.totalAmount;
    });

    // Update Labels
    const gstInput = document.getElementById('sale-gst-rate').value;
    const currentGst = (gstInput === "" || isNaN(parseFloat(gstInput))) ? 18 : parseFloat(gstInput);
    const displayRate = (currentCart.length > 0) ? currentCart[0].gstRate : currentGst;

    document.getElementById('label-cgst').innerText = `CGST (${displayRate / 2}%):`;
    document.getElementById('label-sgst').innerText = `SGST (${displayRate / 2}%):`;

    document.getElementById('summary-base-price').innerText = '-';
    document.getElementById('summary-total-base').innerText = formatCurrencySymbol(totalBase);
    document.getElementById('summary-cgst').innerText = formatCurrencySymbol(totalCgst);
    document.getElementById('summary-sgst').innerText = formatCurrencySymbol(totalSgst);
    document.getElementById('summary-grand-total').innerText = formatCurrencySymbol(totalGrand);
}

// Add to Cart Logic
document.getElementById('add-to-cart-btn').addEventListener('click', () => {
    const id = saleSelect.value;
    const qty = parseFloat(saleQty.value);
    const gstInput = document.getElementById('sale-gst-rate').value;
    const totalGstRate = (gstInput === "" || isNaN(parseFloat(gstInput))) ? 18 : parseFloat(gstInput);
    const gstDecimal = totalGstRate / 100;
    const unit = document.getElementById('sale-unit').value || 'Nos';

    if (!id || isNaN(qty) || qty <= 0) {
        alert("Please select an item and enter quantity.");
        return;
    }

    let item;
    if (id === 'custom') {
        const name = document.getElementById('sale-custom-name').value;
        const hsn = document.getElementById('sale-custom-hsn').value;
        const price = parseFloat(document.getElementById('sale-custom-price').value);
        if (!name || !hsn || isNaN(price)) {
            alert("Please fill all manual item details.");
            return;
        }
        item = { id: 'MANUAL', name, hsn, price, unit };
    } else {
        const invItem = inventory.find(i => i.id === id);
        item = { ...invItem, unit };
    }

    const baseAmount = item.price * qty;
    const gstAmount = baseAmount * gstDecimal;
    const totalAmount = baseAmount + gstAmount;

    currentCart.push({
        itemId: item.id,
        name: item.name,
        hsn: item.hsn,
        price: item.price,
        unit: item.unit,
        qty,
        gstRate: totalGstRate,
        baseAmount,
        gstAmount,
        totalAmount
    });

    updateCartTable();
    resetItemFields();
});

function updateCartTable() {
    const tbody = document.getElementById('cart-table-body');
    tbody.innerHTML = currentCart.map((item, index) => `
        <tr style="border-bottom: 1px solid rgba(255,255,255,0.05);">
            <td style="padding: 8px;"><strong>${item.name}</strong><br><small style="color:var(--text-muted)">HSN: ${item.hsn}</small></td>
            <td style="padding: 8px; text-align: center;">${item.qty} ${item.unit}</td>
            <td style="padding: 8px; text-align: right;">${formatCurrencySymbol(item.totalAmount)}</td>
            <td style="padding: 8px; text-align: right;">
                <button class="btn btn-small" style="color:#FF7675; background:transparent; border:none;" onclick="removeFromCart(${index})"><i class="fa-solid fa-xmark"></i></button>
            </td>
        </tr>
    `).join('');
    updateInvoicePreview();
}

window.removeFromCart = function (index) {
    currentCart.splice(index, 1);
    updateCartTable();
}

function resetItemFields() {
    saleSelect.value = '';
    saleQty.value = '';
    document.getElementById('sale-unit').value = '';
    document.getElementById('sale-custom-name').value = '';
    document.getElementById('sale-custom-hsn').value = '';
    document.getElementById('sale-custom-price').value = '';
    document.getElementById('custom-item-container').style.display = 'none';
    document.getElementById('available-stock-row').style.display = 'flex';
    document.getElementById('sale-available-stock').value = '';
}

document.getElementById('sale-gst-rate').addEventListener('input', updateInvoicePreview);

function resetInvoicePreview() {
    document.getElementById('summary-base-price').innerText = '₹0.00';
    document.getElementById('summary-total-base').innerText = '₹0.00';
    document.getElementById('summary-cgst').innerText = '₹0.00';
    document.getElementById('summary-sgst').innerText = '₹0.00';
    document.getElementById('summary-grand-total').innerText = '₹0.00';
}

// Process Sale & Print (Globally Accessible)
window.processSaleAndPrint = async function () {
    if (!requireAdmin('create bills')) return;

    const procMsg = document.getElementById('processing-msg');
    if (procMsg) procMsg.style.display = 'block';

    const billType = getSelectedBillType();
    const isQuotation = billType === 'quotation';

    if (currentCart.length === 0) {
        alert("Please add at least one item to the bill first.");
        return;
    }

    // Manual Validation & Auto-Fill
    let invNoField = document.getElementById('sale-invoice-no');
    let dateField = document.getElementById('sale-date');
    const custName = document.getElementById('cust-name').value;
    const custAddress = document.getElementById('cust-address').value;
    const custState = document.getElementById('cust-state').value;

    // Auto-fill if empty
    if (!invNoField.value) invNoField.value = invoiceCounter;
    if (!dateField.value) dateField.value = new Date().toISOString().split('T')[0];

    const saleDate = dateField.value;
    const currentInvNo = parseInt(invNoField.value);

    if (!currentInvNo) { alert("Please enter a valid Invoice Number."); return; }
    if (!custName) { alert("Please enter Customer Name."); return; }
    if (!custAddress) { alert("Please enter Customer Address."); return; }
    if (!custState) { alert("Please enter Customer State."); return; }

    const custGst = document.getElementById('cust-gstin').value || '';

    if (checkInvoiceDuplicate()) {
        alert("⚠️ This Bill Number (#" + currentInvNo + ") is already used. Please use a different number.");
        return;
    }

    try {
        let totalBase = 0;
        let totalGst = 0;
        let totalAmt = 0;

        // Update Inventory (tax invoice only — quotation does not reduce stock)
        currentCart.forEach(cartItem => {
            const invItem = inventory.find(i => i.id === cartItem.itemId);
            if (!isQuotation && invItem && invItem.id !== 'MANUAL') {
                invItem.stock -= cartItem.qty;
                invItem.sold += cartItem.qty;
            }
            totalBase += cartItem.baseAmount;
            totalGst += cartItem.gstAmount;
            totalAmt += cartItem.totalAmount;
        });

        if (isQuotation) {
            quotationCounter = Math.max(quotationCounter, currentInvNo + 1);
            localStorage.setItem('gst_quot_counter', quotationCounter);
        } else {
            const maxInv = salesHistory.reduce((max, s) => Math.max(max, s.invoiceId || 0), 0);
            invoiceCounter = maxInv + 1;
        }

        const saleRecord = {
            invoiceId: currentInvNo,
            billType: billType,
            status: 'pending',
            date: new Date(saleDate).toISOString(),
            customer: custName,
            custAddress,
            custGst,
            custState,
            enableShipTo: document.getElementById('enable-ship-to').checked,
            shipName: document.getElementById('ship-name').value,
            shipAddress: document.getElementById('ship-address').value,
            shipGst: document.getElementById('ship-gstin').value,
            shipState: document.getElementById('ship-state').value,
            items: [...currentCart],
            baseAmount: totalBase,
            gstAmount: totalGst,
            totalAmount: totalAmt
        };

        salesHistory.unshift(saleRecord);
        await saveState();

        // PREPARE PRINTABLE INVOICE / QUOTATION
        document.getElementById('print-bill-type-title').innerText =
            isQuotation ? 'QUOTATION / ESTIMATE' : 'TAX INVOICE';
        document.getElementById('print-inv-no').innerText =
            isQuotation ? 'Q-' + currentInvNo : currentInvNo;
        document.getElementById('print-inv-date').innerText = formatDate(saleDate);

        document.getElementById('print-cust-name').innerText = custName;
        document.getElementById('print-cust-address').innerText = custAddress;
        document.getElementById('print-cust-gst').innerText = custGst;
        document.getElementById('print-cust-state').innerText = custState;

        const enableShipTo = document.getElementById('enable-ship-to').checked;
        const printShipBox = document.querySelector('.party-box:last-child');
        const printBillBox = document.querySelector('.party-box:first-child');
        if (enableShipTo) {
            printShipBox.style.display = 'block';
            printBillBox.style.borderRight = '2px solid #000080';
            document.getElementById('print-ship-name').innerText = document.getElementById('ship-name').value;
            document.getElementById('print-ship-address').innerText = document.getElementById('ship-address').value;
            document.getElementById('print-ship-gst').innerText = document.getElementById('ship-gstin').value;
            document.getElementById('print-ship-state').innerText = document.getElementById('ship-state').value;
        } else {
            printShipBox.style.display = 'none';
            printBillBox.style.borderRight = 'none';
        }

        // Populate Print Table Rows
        const printTbody = document.querySelector('.print-table tbody');
        printTbody.innerHTML = '';
        currentCart.forEach((item, index) => {
            printTbody.insertAdjacentHTML('beforeend', `
            <tr>
                <td>${index + 1}</td>
                <td class="text-left">${item.name}</td>
                <td>${item.hsn}</td>
                <td>${item.gstRate}%</td>
                <td>${item.qty}</td>
                <td>${formatCurrency(item.price)}</td>
                <td>${item.unit}</td>
                <td>${formatCurrency(item.baseAmount)}</td>
            </tr>
        `);
        });

        for (let i = currentCart.length; i < 15; i++) {
            printTbody.insertAdjacentHTML('beforeend', '<tr><td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>');
        }

        document.getElementById('print-total-qty').innerText = currentCart.reduce((s, i) => s + i.qty, 0);
        document.getElementById('print-total-base').innerText = formatCurrency(totalBase);

        document.getElementById('print-amt-words').innerText = numberToWords(Math.round(totalAmt));
        document.getElementById('print-total-base2').innerText = formatCurrency(totalBase);
        document.getElementById('print-cgst').innerText = formatCurrency(totalGst / 2);
        document.getElementById('print-sgst').innerText = formatCurrency(totalGst / 2);
        document.getElementById('print-grand-total').innerText = formatCurrency(totalAmt);

        // Tax Table
        const firstItem = currentCart[0];
        document.getElementById('print-tax-hsn').innerText = firstItem.hsn;
        document.getElementById('print-tax-value').innerText = formatCurrency(totalBase);
        document.getElementById('print-tax-cgst-rate').innerText = `${firstItem.gstRate / 2}%`;
        document.getElementById('print-tax-cgst').innerText = formatCurrency(totalGst / 2);
        document.getElementById('print-tax-sgst-rate').innerText = `${firstItem.gstRate / 2}%`;
        document.getElementById('print-tax-sgst').innerText = formatCurrency(totalGst / 2);
        document.getElementById('print-tax-total').innerText = formatCurrency(totalGst);

        document.getElementById('print-tax-value-total').innerText = formatCurrency(totalBase);
        document.getElementById('print-tax-cgst-total').innerText = formatCurrency(totalGst / 2);
        document.getElementById('print-tax-sgst-total').innerText = formatCurrency(totalGst / 2);
        document.getElementById('print-tax-total-all').innerText = formatCurrency(totalGst);

        document.getElementById('print-tax-words').innerText = numberToWords(Math.round(totalAmt));

        generateInvoiceQR(currentInvNo);

        // Set document title for PDF filename
        const originalTitle = document.title;
        document.title = "Invoice_" + currentInvNo;

        // Allow browser 500ms to fetch background image and render QR code before freezing for print
        setTimeout(() => {
            window.print();

            // Restore title
            document.title = originalTitle;

            document.getElementById('sale-form').reset();
            if (procMsg) procMsg.style.display = 'none';
            currentCart = [];
            updateCartTable();
            initSalesForm();
        }, 500);
    } catch (err) {
        console.error(err);
        if (procMsg) procMsg.style.display = 'none';
        alert("❌ Error generating bill: " + err.message + "\n\nPlease check if all details are correct.");
    }
};

// Sale processing logic updated to multi-item cart system.


window.deleteItem = async function (id) {
    if (!requireAdmin('delete items')) return;
    if (confirm('Are you sure you want to delete this item? This action cannot be undone.')) {
        const index = inventory.findIndex(i => i.id === id);
        if (index > -1) {
            inventory.splice(index, 1);
            await saveState();
            updateUI();
            populateSalesSelect();
        }
    }
}

window.reprintInvoice = function (invId, billType) {
    const sale = billType
        ? salesHistory.find(s => s.invoiceId == invId && (s.billType || 'invoice') === billType)
        : salesHistory.find(s => s.invoiceId == invId);
    if (!sale) return;

    const isQuotation = sale.billType === 'quotation';
    document.getElementById('print-bill-type-title').innerText =
        isQuotation ? 'QUOTATION / ESTIMATE' : 'TAX INVOICE';
    document.getElementById('print-inv-no').innerText =
        isQuotation ? 'Q-' + sale.invoiceId : sale.invoiceId;
    document.getElementById('print-inv-date').innerText = formatDate(sale.date);

    // Dynamic GST Labels
    const rate = (sale.items && sale.items[0]) ? (sale.items[0].gstRate || 18) : 18;
    document.getElementById('print-cgst-label').innerText = `Add: CGST (${rate / 2}%)`;
    document.getElementById('print-sgst-label').innerText = `Add: SGST (${rate / 2}%)`;

    // Billed To
    document.getElementById('print-cust-name').innerText = sale.customer;
    document.getElementById('print-cust-address').innerText = sale.custAddress || '';
    document.getElementById('print-cust-gst').innerText = sale.custGst || '';
    document.getElementById('print-cust-state').innerText = sale.custState || '';

    // Shipped To
    const printShipBox = document.querySelector('.party-box:last-child');
    const printBillBox = document.querySelector('.party-box:first-child');
    if (sale.enableShipTo && sale.shipName) {
        printShipBox.style.display = 'block';
        printBillBox.style.borderRight = '2px solid #000080';
        document.getElementById('print-ship-name').innerText = sale.shipName;
        document.getElementById('print-ship-address').innerText = sale.shipAddress;
        document.getElementById('print-ship-gst').innerText = sale.shipGst;
        document.getElementById('print-ship-state').innerText = sale.shipState;
    } else {
        printShipBox.style.display = 'none';
        printBillBox.style.borderRight = 'none';
    }

    // Populate Items
    const printTbody = document.querySelector('.print-table tbody');
    printTbody.innerHTML = '';
    const items = sale.items || [{ name: sale.itemName, hsn: sale.hsn, qty: sale.qty, unit: sale.unit, price: sale.price, baseAmount: sale.baseAmount }];

    items.forEach((item, index) => {
        printTbody.insertAdjacentHTML('beforeend', `
            <tr>
                <td>${index + 1}</td>
                <td class="text-left">${item.name}</td>
                <td>${item.hsn}</td>
                <td>${item.gstRate || 18}%</td>
                <td>${item.qty}</td>
                <td>${formatCurrency(item.price)}</td>
                <td>${item.unit}</td>
                <td>${formatCurrency(item.baseAmount)}</td>
            </tr>
        `);
    });

    for (let i = items.length; i < 15; i++) {
        printTbody.insertAdjacentHTML('beforeend', '<tr><td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>');
    }

    document.getElementById('print-total-qty').innerText = items.reduce((s, i) => s + i.qty, 0);
    document.getElementById('print-total-base').innerText = formatCurrency(sale.baseAmount);

    document.getElementById('print-amt-words').innerText = numberToWords(Math.round(sale.totalAmount));
    document.getElementById('print-total-base2').innerText = formatCurrency(sale.baseAmount);
    document.getElementById('print-cgst').innerText = formatCurrency(sale.gstAmount / 2);
    document.getElementById('print-sgst').innerText = formatCurrency(sale.gstAmount / 2);
    document.getElementById('print-grand-total').innerText = formatCurrency(sale.totalAmount);

    document.getElementById('print-tax-hsn').innerText = items[0].hsn;
    document.getElementById('print-tax-value').innerText = formatCurrency(sale.baseAmount);
    document.getElementById('print-tax-cgst-rate').innerText = `${rate / 2}%`;
    document.getElementById('print-tax-cgst').innerText = formatCurrency(sale.gstAmount / 2);
    document.getElementById('print-tax-sgst-rate').innerText = `${rate / 2}%`;
    document.getElementById('print-tax-sgst').innerText = formatCurrency(sale.gstAmount / 2);
    document.getElementById('print-tax-total').innerText = formatCurrency(sale.gstAmount);

    document.getElementById('print-tax-value-total').innerText = formatCurrency(sale.baseAmount);
    document.getElementById('print-tax-cgst-total').innerText = formatCurrency(sale.gstAmount / 2);
    document.getElementById('print-tax-sgst-total').innerText = formatCurrency(sale.gstAmount / 2);
    document.getElementById('print-tax-total-all').innerText = formatCurrency(sale.gstAmount);

    document.getElementById('print-tax-words').innerText = numberToWords(Math.round(sale.totalAmount));

    // Generate QR Code
    generateInvoiceQR(sale.invoiceId);

    // Set document title for PDF filename
    const originalTitle = document.title;
    document.title = "Invoice_" + sale.invoiceId;

    // Allow browser 500ms to fetch background image and render QR code before freezing for print
    setTimeout(() => {
        window.print();

        // Restore title
        document.title = originalTitle;
    }, 500);
}

window.deleteSale = async function (invId) {
    if (!requireAdmin('delete bills')) return;
    if (confirm(`Are you sure you want to delete Invoice #${invId}? This will restore the stock for all items in this bill.`)) {
        const saleIndex = salesHistory.findIndex(s => s.invoiceId == invId);
        if (saleIndex > -1) {
            const sale = salesHistory[saleIndex];

            // Determine items to restore (handle both multi-item and legacy single-item)
            const itemsToRestore = sale.items || [
                { itemId: sale.itemId, name: sale.itemName, qty: sale.qty }
            ];

            // Restore stock (only for tax invoices, not quotations)
            itemsToRestore.forEach(saleItem => {
                const inventoryItem = inventory.find(i => i.id === saleItem.itemId || i.name === saleItem.name);
                if (sale.billType !== 'quotation' && inventoryItem && inventoryItem.id !== 'MANUAL') {
                    inventoryItem.stock += saleItem.qty;
                    inventoryItem.sold = Math.max(0, (inventoryItem.sold || 0) - saleItem.qty);
                }
            });

            // Remove sale from history
            salesHistory.splice(saleIndex, 1);
            await saveState();

            // Refresh tables
            if (typeof renderHistoryTable === 'function') renderHistoryTable();
            alert(`Invoice #${invId} deleted successfully and stock restored.`);
        }
    }
}

// Open Edit Sale Modal
window.openEditSale = function (invId) {
    const sale = salesHistory.find(s => s.invoiceId == invId);
    if (sale) {
        document.getElementById('edit-sale-id').value = invId;
        document.getElementById('edit-sale-name').value = sale.itemName;
        document.getElementById('edit-sale-qty').value = sale.qty;
        openModal('edit-sale-modal');
    }
}

// Edit Sale Form
document.getElementById('status-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!requireAdmin('update status')) return;
    const invId = parseInt(document.getElementById('status-sale-id').value);
    const newStatus = document.getElementById('status-select').value;
    const sale = salesHistory.find(s => s.invoiceId == invId);
    if (sale) {
        sale.status = newStatus;
        await saveState();
        closeModal('status-modal');
    }
});

window.openStatusModal = function (invId) {
    if (!requireAdmin('update status')) return;
    const sale = salesHistory.find(s => s.invoiceId == invId);
    if (!sale) return;
    document.getElementById('status-sale-id').value = invId;
    document.getElementById('status-bill-no').innerText = (sale.billType === 'quotation' ? 'Q-' : '#') + invId;
    document.getElementById('status-select').value = sale.status || 'pending';
    openModal('status-modal');
};

document.getElementById('edit-sale-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!requireAdmin('edit sales')) return;
    const invId = document.getElementById('edit-sale-id').value;
    const newQty = parseFloat(document.getElementById('edit-sale-qty').value);

    const sale = salesHistory.find(s => s.invoiceId == invId);
    if (sale) {
        const oldQty = sale.qty;
        const item = inventory.find(i => i.id === sale.itemId || i.name === sale.itemName);

        // Update stock
        if (item) {
            item.stock += oldQty; // return old
            item.stock -= newQty; // take new
            item.sold -= oldQty;
            item.sold += newQty;
        }

        // Update sale record
        sale.qty = newQty;
        sale.baseAmount = sale.price * newQty;
        const gstDecimal = (sale.gstRate || 18) / 100;
        sale.gstAmount = sale.baseAmount * gstDecimal;
        sale.totalAmount = sale.baseAmount + sale.gstAmount;

        await saveState();
        closeModal('edit-sale-modal');
    }
});

function updateInventoryTable(filterTerm = '') {
    const tbody = document.getElementById('inventory-table-body');
    const filtered = inventory.filter(item => item.name.toLowerCase().includes(filterTerm));

    // Sort: items with stock > 0 first, stock === 0 last
    const sorted = [...filtered].sort((a, b) => {
        if (a.stock === 0 && b.stock > 0) return 1;
        if (a.stock > 0 && b.stock === 0) return -1;
        return 0;
    });

    tbody.innerHTML = sorted.map(item => {
        let stockStatus = '';
        if (item.stock === 0) stockStatus = '<span class="badge sold-out">Sold Out</span>';
        else if (item.stock <= 5) stockStatus = '<span class="badge low-stock">Low Stock</span>';
        else stockStatus = '<span class="badge in-stock">In Stock</span>';

        return `
        <tr>
            <td><strong>${item.name}</strong></td>
            <td>${item.hsn}</td>
            <td>
                ${formatCurrencySymbol(item.price)}
                <button class="btn btn-small" style="padding: 2px 5px; background: transparent; color: var(--primary); border: none;" onclick="openEditPrice('${item.id}')" title="Edit Price"><i class="fa-solid fa-pen-to-square"></i></button>
            </td>
            <td>${item.stock} ${stockStatus}</td>
            <td>
                <div>${item.lastSupplier || '-'}</div>
                <small class="text-muted" style="display:block; font-size: 10px;">${item.lastSupplierAddress || ''}</small>
            </td>
            <td><small class="text-muted">${formatDate(item.lastPurDate)}</small></td>
            <td><small class="text-muted">${item.lastPurInv || 'N/A'}</small></td>
            <td style="white-space: nowrap;">
                <button class="btn btn-primary btn-small admin-only" onclick="openAddStock('${item.id}')" title="Adjust Stock" style="margin-right: 5px;"><i class="fa-solid fa-plus-minus"></i> Stock</button>
                <button class="btn btn-secondary btn-small admin-only" onclick="editInventoryItem('${item.id}')" title="Edit Details" style="margin-right: 5px; padding: 5px 8px;"><i class="fa-solid fa-pen"></i></button>
                <button class="btn btn-danger btn-small admin-only" onclick="deleteInventoryItem('${item.id}')" title="Delete Item" style="padding: 5px 8px;"><i class="fa-solid fa-trash"></i></button>
            </td>
        </tr>
        `;
    }).join('') || `<tr><td colspan="8" style="text-align:center;color:var(--text-muted)">No items found</td></tr>`;
}

// Update UI
function updateUI() {
    const totalStock = inventory.reduce((sum, item) => sum + item.stock, 0);
    const totalSold = inventory.reduce((sum, item) => sum + item.sold, 0);
    const totalRevenue = salesHistory.reduce((sum, sale) => sum + sale.totalAmount, 0);
    const totalGst = salesHistory.reduce((sum, sale) => sum + sale.gstAmount, 0);

    document.getElementById('dash-total-stock').innerText = totalStock;
    document.getElementById('dash-total-sold').innerText = totalSold;
    document.getElementById('dash-total-revenue').innerText = formatCurrencySymbol(totalRevenue);
    document.getElementById('dash-total-gst').innerText = formatCurrencySymbol(totalGst);

    const recentSales = salesHistory.slice(0, 5);
    document.getElementById('dash-recent-sales').innerHTML = recentSales.map(sale => {
        const displayItem = (sale.items && sale.items.length)
            ? `${sale.items[0].name}${sale.items.length > 1 ? ` (+${sale.items.length - 1} more)` : ''}`
            : (sale.itemName || '-');

        const displayQty = (sale.items)
            ? sale.items.reduce((sum, item) => sum + (parseFloat(item.qty) || 0), 0)
            : (parseFloat(sale.qty) || 0);

        return `
        <tr>
            <td>${formatDate(sale.date)}</td>
            <td>${displayItem}</td>
            <td>${displayQty.toFixed(1)}</td>
            <td>${formatCurrencySymbol(sale.totalAmount || 0)}</td>
        </tr>
        `;
    }).join('') || `<tr><td colspan="4" style="text-align:center;color:var(--text-muted)">No recent sales</td></tr>`;

    updateInventoryTable();

    const statusBtn = isAdmin
        ? (invId) => `<button class="btn btn-small btn-secondary admin-only" onclick="openStatusModal('${invId}')" title="Update status"><i class="fa-solid fa-pen"></i></button>`
        : () => '';

    document.getElementById('history-table-body').innerHTML = salesHistory.map(sale => {
        const billType = sale.billType || 'invoice';
        const billNo = billType === 'quotation' ? 'Q-' + sale.invoiceId : '#' + sale.invoiceId;
        const status = sale.status || 'pending';
        const deleteBtn = isAdmin
            ? `<button class="btn btn-small admin-only" style="background:#FF7675; color:white; border:none;" onclick="deleteSale('${sale.invoiceId}')"><i class="fa-solid fa-trash"></i></button>`
            : '';
        return `
        <tr>
            <td>${billNo}</td>
            <td><span class="bill-type-tag ${billType}">${billType === 'quotation' ? 'Quotation' : 'Tax Invoice'}</span></td>
            <td>${formatDate(sale.date)}</td>
            <td>${sale.customer || '-'}</td>
            <td><span class="status-badge ${status}">${status}</span></td>
            <td>${(sale.items && sale.items.length) ? `${sale.items[0].name} ${sale.items.length > 1 ? `(+${sale.items.length - 1} more)` : ''}` : (sale.itemName || '-')}</td>
            <td><strong>${formatCurrencySymbol(sale.totalAmount)}</strong></td>
            <td style="white-space:nowrap;">
                <button class="btn btn-primary btn-small" onclick="reprintInvoice('${sale.invoiceId}', '${billType}')"><i class="fa-solid fa-print"></i></button>
                ${statusBtn(sale.invoiceId)}
                ${deleteBtn}
            </td>
        </tr>`;
    }).join('') || `<tr><td colspan="8" style="text-align:center;color:var(--text-muted)">No sales history</td></tr>`;
}

// QR Code Generation
function generateInvoiceQR(invId) {
    const qrContainer = document.getElementById('print-qrcode');
    qrContainer.innerHTML = '';

    // Create the URL that the QR code will open
    const currentUrl = window.location.origin + window.location.pathname;
    const viewUrl = `${currentUrl}?view=${invId}`;

    new QRCode(qrContainer, {
        text: viewUrl,
        width: 60,
        height: 60,
        colorDark: "#000000",
        colorLight: "#ffffff",
        correctLevel: QRCode.CorrectLevel.H
    });
}

// On Page Load check for URL params
window.addEventListener('load', () => {
    const urlParams = new URLSearchParams(window.location.search);
    const viewInv = urlParams.get('view');
    if (viewInv) {
        // Wait for sales history to load from localStorage
        setTimeout(() => {
            reprintInvoice(viewInv);
        }, 1000);
    }
});

// Ship-To Toggle Logic
window.toggleShipTo = function () {
    const container = document.getElementById('ship-to-container');
    const sameLabel = document.getElementById('same-as-buyer-label');
    const isEnabled = document.getElementById('enable-ship-to').checked;

    container.style.display = isEnabled ? 'block' : 'none';
    sameLabel.style.display = isEnabled ? 'flex' : 'none';

    // Toggle required status
    const inputs = container.querySelectorAll('input');
    inputs.forEach(input => {
        if (input.id !== 'ship-gstin' && input.id !== 'ship-mobile') {
            input.required = isEnabled;
        }
    });
}

// Checkbox Logic for Same as Buyer
window.copyBuyerDetails = function () {
    const isChecked = document.getElementById('same-as-buyer').checked;
    if (isChecked) {
        document.getElementById('ship-name').value = document.getElementById('cust-name').value;
        document.getElementById('ship-mobile').value = document.getElementById('cust-mobile').value;
        document.getElementById('ship-address').value = document.getElementById('cust-address').value;
        document.getElementById('ship-gstin').value = document.getElementById('cust-gstin').value;
        document.getElementById('ship-state').value = document.getElementById('cust-state').value;
    }
}

// Initial bill type UI
updateBillTypeUI();
