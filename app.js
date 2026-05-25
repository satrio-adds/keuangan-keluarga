/* app.js - Global State, localStorage, Google Sheets Sync & Utilities */

// 1. GLOBAL STATE DEFINITION
window.FinanceApp = {
    state: {
        income: [],
        pos: [],
        expenses: [],
        investments: [],
        savings: [],
        wishlist: [],
        debts: [],
        sheetsConfig: {
            webAppUrl: '',
            lastSync: null
        },
        theme: 'theme-dark', // default theme
        users: [
            { id: 'user_ajie', name: 'Ajie', role: 'admin', type: 'Suami', avatar: '👨' },
            { id: 'user_tiwi', name: 'Tiwi', role: 'user', type: 'Istri', avatar: '👩' }
        ],
        currentUser: null
    },

    // Initialize application
    init() {
        this.loadData();
        this.applyTheme(this.state.theme);
        this.checkLoginRedirect();
        this.setupThemeListeners();
        this.setupGlobalSyncButton();
        this.highlightActiveMenu();
        this.restrictAdminAccess();
        this.setupLogoutButton();
    },

    // Load data from localStorage or create sample data if empty
    loadData() {
        const localData = localStorage.getItem('finance_app_data');
        if (localData) {
            try {
                this.state = JSON.parse(localData);
                // Backward compatibility checks
                if (!this.state.income) this.state.income = [];
                if (!this.state.pos) this.state.pos = [];
                if (!this.state.expenses) this.state.expenses = [];
                if (!this.state.investments) this.state.investments = [];
                if (!this.state.savings) this.state.savings = [];
                if (!this.state.wishlist) this.state.wishlist = [];
                if (!this.state.debts) this.state.debts = [];
                if (!this.state.sheetsConfig) this.state.sheetsConfig = { webAppUrl: '', lastSync: null };
                if (!this.state.theme) this.state.theme = 'theme-dark';
                if (!this.state.users) {
                    this.state.users = [
                        { id: 'user_ajie', name: 'Ajie', role: 'admin', type: 'Suami', avatar: '👨' },
                        { id: 'user_tiwi', name: 'Tiwi', role: 'user', type: 'Istri', avatar: '👩' }
                    ];
                }
                if (this.state.currentUser === undefined) this.state.currentUser = null;
            } catch (e) {
                console.error("Error parsing local finance data, resetting...", e);
                this.loadDemoData();
            }
        } else {
            this.loadDemoData();
        }
    },

    // Save state to localStorage and trigger data update event
    saveData() {
        localStorage.setItem('finance_app_data', JSON.stringify(this.state));
        // Dispatch event for components to listen to
        window.dispatchEvent(new CustomEvent('financeDataChanged'));
    },

    // Load rich demo data to give a perfect wow first-time impression
    loadDemoData() {
        this.state = {
            income: [
                { id: 'inc_1', source: 'Gaji Bulanan Utama', amount: 8500000 },
                { id: 'inc_2', source: 'Side Hustle Desain', amount: 2500000 }
            ],
            pos: [
                { id: 'pos_1', name: 'Kebutuhan Makan & Dapur', limit: 3000000, color: '#10b981' },
                { id: 'pos_2', name: 'Kebutuhan Kos & Listrik', limit: 2500000, color: '#06b6d4' },
                { id: 'pos_3', name: 'Investasi & Saham', limit: 1500000, color: '#6366f1' },
                { id: 'pos_4', name: 'Saving Goal / Tabungan', limit: 2000000, color: '#a855f7' },
                { id: 'pos_5', name: 'Hiburan & Keinginan', limit: 1500000, color: '#f59e0b' }
            ],
            expenses: [
                { id: 'exp_1', date: this.getRelativeDateStr(0), amount: 75000, description: 'Makan Siang Nasi Padang', posId: 'pos_1', receipt: null },
                { id: 'exp_2', date: this.getRelativeDateStr(-1), amount: 150000, description: 'Belanja Bulanan Supermarket', posId: 'pos_1', receipt: null },
                { id: 'exp_3', date: this.getRelativeDateStr(-2), amount: 2500000, description: 'Bayar Kos Bulanan', posId: 'pos_2', receipt: null },
                { id: 'exp_4', date: this.getRelativeDateStr(-3), amount: 120000, description: 'Nonton Bioskop + Popcorn', posId: 'pos_5', receipt: null }
            ],
            investments: [
                { id: 'inv_1', type: 'Saham', name: 'BBCA (Bank Central Asia)', amount: 1500000, date: this.getRelativeDateStr(-10) },
                { id: 'inv_2', type: 'Reksa Dana', name: 'Sucoinvest Stable Fund', amount: 1000000, date: this.getRelativeDateStr(-20) }
            ],
            savings: [
                { id: 'sav_1', name: 'Tabungan Darurat', target: 10000000, current: 4500000, deadline: '2026-12-31' },
                { id: 'sav_2', name: 'Dana Liburan Bali', target: 5000000, current: 1500000, deadline: '2026-10-15' }
            ],
            wishlist: [
                { id: 'wish_1', name: 'iPad Air M2', price: 9500000, priority: 'High', link: 'https://ibox.co.id', purchased: false, savingId: 'sav_1' },
                { id: 'wish_2', name: 'Sepatu Running Nike', price: 1800000, priority: 'Medium', link: 'https://nike.com', purchased: false, savingId: 'sav_2' }
            ],
            debts: [
                { 
                    id: 'debt_1', 
                    creditor: 'Cicilan Laptop ASUS', 
                    amount: 6000000, 
                    interest: 0, 
                    tenor: 6, 
                    startDate: '2026-01-01', 
                    currentPaid: 3000000,
                    payments: [
                        { id: 'p_1', date: this.getRelativeDateStr(-60), amount: 1000000 },
                        { id: 'p_2', date: this.getRelativeDateStr(-30), amount: 1000000 },
                        { id: 'p_3', date: this.getRelativeDateStr(0), amount: 1000000 }
                    ]
                }
            ],
            sheetsConfig: {
                webAppUrl: '',
                lastSync: null
            },
            theme: 'theme-dark',
            users: [
                { id: 'user_ajie', name: 'Ajie', role: 'admin', type: 'Suami', avatar: '👨' },
                { id: 'user_tiwi', name: 'Tiwi', role: 'user', type: 'Istri', avatar: '👩' }
            ],
            currentUser: null
        };
        this.saveData();
    },

    // Helper to get relative date strings (YYYY-MM-DD)
    getRelativeDateStr(offsetDays) {
        const date = new Date();
        date.setDate(date.getDate() + offsetDays);
        return date.toISOString().split('T')[0];
    },

    // ==========================================================================
    // THEME MANAGEMENT
    // ==========================================================================
    applyTheme(themeName) {
        document.body.className = '';
        document.body.classList.add(themeName);
        this.state.theme = themeName;
        this.saveData();

        // Update theme switch buttons state
        document.querySelectorAll('.theme-btn').forEach(btn => {
            if (btn.dataset.theme === themeName) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
        });
    },

    setupThemeListeners() {
        document.querySelectorAll('.theme-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const selectedTheme = btn.dataset.theme;
                this.applyTheme(selectedTheme);
            });
        });
    },

    checkLoginRedirect() {
        const isLoginPage = window.location.pathname.endsWith('login.html');
        if (!this.state.currentUser && !isLoginPage) {
            window.location.href = 'login.html';
        }
    },

    restrictAdminAccess() {
        const syncSheetsMenuItem = document.querySelector('li.sidebar-item a[href="koneksi.html"]');
        if (syncSheetsMenuItem) {
            const parentLi = syncSheetsMenuItem.parentElement;
            if (this.state.currentUser && this.state.currentUser.role !== 'admin') {
                parentLi.style.display = 'none';
            } else {
                parentLi.style.display = 'block';
            }
        }
    },

    setupLogoutButton() {
        const logoutBtn = document.getElementById('logoutSidebarBtn');
        if (logoutBtn) {
            logoutBtn.addEventListener('click', (e) => {
                e.preventDefault();
                this.logout();
            });
        }
    },

    logout() {
        this.state.currentUser = null;
        this.saveData();
        window.location.href = 'login.html';
    },

    // ==========================================================================
    // SIDEBAR ACTIVE MENU HIGHLIGHT
    // ==========================================================================
    highlightActiveMenu() {
        const currentPath = window.location.pathname;
        const pageName = currentPath.substring(currentPath.lastIndexOf('/') + 1) || 'index.html';
        
        document.querySelectorAll('.sidebar-item').forEach(item => {
            const link = item.querySelector('a');
            if (link) {
                const href = link.getAttribute('href');
                if (href === pageName) {
                    item.classList.add('active');
                } else {
                    item.classList.remove('active');
                }
            }
        });
    },

    // ==========================================================================
    // GOOGLE SHEETS SYNC
    // ==========================================================================
    setupGlobalSyncButton() {
        const syncBtn = document.getElementById('globalSyncBtn');
        if (syncBtn) {
            syncBtn.addEventListener('click', async () => {
                await this.syncToCloud();
            });
        }
        this.updateSyncStatusText();
    },

    updateSyncStatusText() {
        const statusEl = document.getElementById('globalSyncStatus');
        if (statusEl) {
            if (this.state.sheetsConfig.lastSync) {
                const date = new Date(this.state.sheetsConfig.lastSync);
                statusEl.textContent = `Synced: ${date.toLocaleTimeString()}`;
                statusEl.classList.add('synced');
            } else {
                statusEl.textContent = 'Not Synced';
                statusEl.classList.remove('synced');
            }
        }
    },

    async syncToCloud() {
        const url = this.state.sheetsConfig.webAppUrl;
        if (!url) {
            alert('Silakan hubungkan Google Sheets Anda terlebih dahulu di menu "Sync Sheets".');
            window.location.href = 'koneksi.html';
            return;
        }

        const syncBtn = document.getElementById('globalSyncBtn');
        if (syncBtn) syncBtn.classList.add('spinning');

        try {
            // Send entire state as JSON payload
            const response = await fetch(url, {
                method: 'POST',
                mode: 'cors',
                headers: {
                    'Content-Type': 'text/plain;charset=utf-8' // bypass CORS Preflight on Apps Script
                },
                body: JSON.stringify({
                    action: 'syncData',
                    data: this.state
                })
            });

            const result = await response.json();
            if (result.status === 'success') {
                this.state.sheetsConfig.lastSync = new Date().toISOString();
                this.saveData();
                this.updateSyncStatusText();
                alert('Data berhasil disinkronisasikan ke Google Sheets!');
            } else {
                throw new Error(result.message || 'Unknown error');
            }
        } catch (error) {
            console.error('Sync error:', error);
            alert(`Sinkronisasi Gagal: ${error.message}. Pastikan URL Apps Script benar dan dideploy sebagai "Anyone".`);
        } finally {
            if (syncBtn) syncBtn.classList.remove('spinning');
        }
    },

    // ==========================================================================
    // GLOBAL FINANCIAL CALCULATIONS
    // ==========================================================================
    calculateTotals() {
        const totalIncome = this.state.income.reduce((sum, item) => sum + Number(item.amount), 0);
        const totalExpenses = this.state.expenses.reduce((sum, item) => sum + Number(item.amount), 0);
        const totalInvestments = this.state.investments.reduce((sum, item) => sum + Number(item.amount), 0);
        const totalSavings = this.state.savings.reduce((sum, item) => sum + Number(item.current), 0);
        
        // Sum outstanding debts (original amount minus what has been paid so far)
        const totalOutstandingDebt = this.state.debts.reduce((sum, item) => {
            const outstanding = Number(item.amount) - Number(item.currentPaid);
            return sum + (outstanding > 0 ? outstanding : 0);
        }, 0);

        // Net Wealth = (Total Savings + Total Investments) - Total Outstanding Debts
        // Plus remaining cash from income that hasn't been spent, saved, or invested.
        const remainingCash = totalIncome - totalExpenses;
        const netWorth = (totalSavings + totalInvestments + remainingCash) - totalOutstandingDebt;

        return {
            totalIncome,
            totalExpenses,
            totalInvestments,
            totalSavings,
            totalOutstandingDebt,
            netWorth,
            remainingCash
        };
    },

    // ==========================================================================
    // UTILITY FORMATTERS
    // ==========================================================================
    formatRupiah(amount) {
        return new Intl.NumberFormat('id-ID', {
            style: 'currency',
            currency: 'IDR',
            minimumFractionDigits: 0,
            maximumFractionDigits: 0
        }).format(amount);
    },

    generateId(prefix = 'id') {
        return `${prefix}_${Math.random().toString(36).substr(2, 9)}`;
    },

    // Helper: Compress and convert image file to base64
    async fileToBase64(file, maxWidth = 600, quality = 0.7) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.readAsDataURL(file);
            reader.onload = (event) => {
                const img = new Image();
                img.src = event.target.result;
                img.onload = () => {
                    const canvas = document.createElement('canvas');
                    let width = img.width;
                    let height = img.height;

                    if (width > maxWidth) {
                        height = Math.round((height * maxWidth) / width);
                        width = maxWidth;
                    }

                    canvas.width = width;
                    canvas.height = height;

                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, width, height);

                    const compressedBase64 = canvas.toDataURL('image/jpeg', quality);
                    resolve(compressedBase64);
                };
            };
            reader.onerror = (error) => reject(error);
        });
    }
};

// Auto initialize on DOM Load
document.addEventListener('DOMContentLoaded', () => {
    window.FinanceApp.init();
});
