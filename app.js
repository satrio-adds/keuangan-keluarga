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
        
        // Mobile viewport mode setup
        this.initViewMode();
        const isLoginPage = window.location.pathname.endsWith('login.html');
        if (!isLoginPage) {
            this.injectMobileHeader();
            this.injectViewModeToggle();
            // Automatically pull latest data from Google Sheets in background when app opens
            this.autoPullOnLaunch();
        }
    },

    async autoPullOnLaunch() {
        if (this.state.sheetsConfig && this.state.sheetsConfig.webAppUrl) {
            await this.pullFromCloud(true);
        }
    },

    // Load data from localStorage or create sample data if empty
    loadData() {
        const localData = localStorage.getItem('finance_app_data');
        const standaloneUrl = localStorage.getItem('finance_app_sheets_url') || '';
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
                if (!this.state.sheetsConfig) this.state.sheetsConfig = { webAppUrl: standaloneUrl, lastSync: null };
                if (!this.state.sheetsConfig.webAppUrl && standaloneUrl) {
                    this.state.sheetsConfig.webAppUrl = standaloneUrl;
                }
                if (!this.state.theme) this.state.theme = 'theme-dark';
                if (this.state.viewMode === undefined) this.state.viewMode = 'auto';
                if (!this.state.users) {
                    this.state.users = [
                        { id: 'user_ajie', name: 'Ajie', role: 'admin', type: 'Suami', avatar: '👨' },
                        { id: 'user_tiwi', name: 'Tiwi', role: 'user', type: 'Istri', avatar: '👩' }
                    ];
                }
                if (this.state.currentUser === undefined) this.state.currentUser = null;
            } catch (e) {
                console.error("Error parsing local finance data, resetting...", e);
                this.loadCleanData();
            }
        } else {
            this.loadCleanData();
        }
    },

    // Save state to localStorage and trigger data update event
    saveData() {
        if (this.state.sheetsConfig && this.state.sheetsConfig.webAppUrl) {
            localStorage.setItem('finance_app_sheets_url', this.state.sheetsConfig.webAppUrl);
        }
        localStorage.setItem('finance_app_data', JSON.stringify(this.state));
        // Dispatch event for components to listen to
        window.dispatchEvent(new CustomEvent('financeDataChanged'));
    },

    // Clean zero state default
    loadCleanData() {
        const existingUrl = (this.state && this.state.sheetsConfig && this.state.sheetsConfig.webAppUrl) 
            || localStorage.getItem('finance_app_sheets_url') 
            || '';

        this.state = {
            income: [],
            pos: [],
            expenses: [],
            investments: [],
            savings: [],
            wishlist: [],
            debts: [],
            sheetsConfig: {
                webAppUrl: existingUrl,
                lastSync: null
            },
            theme: 'theme-dark',
            users: [
                { id: 'user_ajie', name: 'Ajie', role: 'admin', type: 'Suami', avatar: '👨' },
                { id: 'user_tiwi', name: 'Tiwi', role: 'user', type: 'Istri', avatar: '👩' }
            ],
            currentUser: null,
            viewMode: 'auto'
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

    async syncToCloud(silent = false) {
        const url = this.state.sheetsConfig.webAppUrl;
        if (!url) {
            if (!silent) {
                alert('Silakan hubungkan Google Sheets Anda terlebih dahulu di menu "Sync Sheets".');
                window.location.href = 'koneksi.html';
            }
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
                this.saveData(false); // don't trigger recursive auto-sync
                this.updateSyncStatusText();
                if (!silent) {
                    alert('Data berhasil disinkronisasikan ke Google Sheets!');
                }
            } else {
                throw new Error(result.message || 'Unknown error');
            }
        } catch (error) {
            console.error('Sync error:', error);
            if (!silent) {
                alert(`Sinkronisasi Gagal: ${error.message}. Pastikan URL Apps Script benar dan dideploy sebagai "Anyone".`);
            }
        } finally {
            if (syncBtn) syncBtn.classList.remove('spinning');
        }
    },

    async pullFromCloud(silent = false) {
        const url = this.state.sheetsConfig.webAppUrl;
        if (!url) {
            if (!silent) {
                alert('Silakan masukkan Web App URL Google Sheets terlebih dahulu di menu "Sync Sheets".');
                window.location.href = 'koneksi.html';
            }
            return;
        }

        try {
            const response = await fetch(url, {
                method: 'POST',
                mode: 'cors',
                headers: {
                    'Content-Type': 'text/plain;charset=utf-8'
                },
                body: JSON.stringify({ action: 'getData' })
            });

            const result = await response.json();
            if (result.status === 'success' && result.data) {
                this.state.income = result.data.income || [];
                this.state.pos = result.data.pos || [];
                this.state.expenses = result.data.expenses || [];
                this.state.investments = result.data.investments || [];
                this.state.savings = result.data.savings || [];
                this.state.wishlist = result.data.wishlist || [];
                this.state.debts = result.data.debts || [];
                this.state.sheetsConfig.lastSync = new Date().toISOString();
                this.saveData(false);
                this.updateSyncStatusText();
                if (!silent) {
                    alert('Berhasil menarik data dari Google Sheets!');
                    window.location.reload();
                } else {
                    window.dispatchEvent(new CustomEvent('financeDataChanged'));
                }
            } else {
                throw new Error(result.message || 'Gagal mengambil data dari Google Sheets');
            }
        } catch (error) {
            console.error('Pull error:', error);
            if (!silent) {
                alert(`Gagal menarik data dari Cloud: ${error.message}`);
            }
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
    },

    // ==========================================================================
    // VIEW MODE CONTROL (RESPONSIVE vs FORCED DESKTOP)
    // ==========================================================================
    initViewMode() {
        if (!this.state.viewMode) this.state.viewMode = 'auto';
        this.applyViewMode(this.state.viewMode);
    },

    applyViewMode(mode) {
        this.state.viewMode = mode;
        this.saveData();
        
        let viewport = document.getElementById('viewportMeta');
        if (!viewport) {
            viewport = document.querySelector('meta[name="viewport"]');
            if (viewport) {
                viewport.id = 'viewportMeta';
            } else {
                viewport = document.createElement('meta');
                viewport.id = 'viewportMeta';
                viewport.name = 'viewport';
                document.head.appendChild(viewport);
            }
        }
        
        if (mode === 'desktop') {
            viewport.content = 'width=1200, initial-scale=0.3, maximum-scale=5.0, user-scalable=yes';
            document.body.classList.add('mode-desktop-forced');
        } else {
            viewport.content = 'width=device-width, initial-scale=1.0';
            document.body.classList.remove('mode-desktop-forced');
        }
        
        const btn = document.getElementById('toggleViewModeBtn');
        if (btn) {
            btn.innerHTML = mode === 'desktop' ? '📱 Mode Mobile' : '🖥️ Mode Desktop';
        }
    },

    injectMobileHeader() {
        if (document.getElementById('mobileHeader')) return;
        
        const header = document.createElement('div');
        header.id = 'mobileHeader';
        header.className = 'mobile-header-bar';
        header.innerHTML = `
            <button id="mobileMenuToggle" class="btn-icon" style="color: var(--text-primary); display: flex; align-items: center; justify-content: center;">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" style="width: 24px; height: 24px;"><path stroke-linecap="round" stroke-linejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" /></svg>
            </button>
            <span class="mobile-logo-text" style="font-weight: 800; font-size: 20px; background: linear-gradient(135deg, var(--accent-color), var(--accent-saving)); -webkit-background-clip: text; -webkit-text-fill-color: transparent;">FinePlan</span>
            <div style="width: 24px;"></div>
        `;
        
        const overlay = document.createElement('div');
        overlay.id = 'sidebarOverlay';
        overlay.className = 'sidebar-overlay';
        
        document.body.appendChild(header);
        document.body.appendChild(overlay);
        
        const sidebar = document.querySelector('.sidebar');
        if (sidebar) {
            document.getElementById('mobileMenuToggle').addEventListener('click', () => {
                sidebar.classList.toggle('open');
                overlay.classList.toggle('active');
            });
            
            overlay.addEventListener('click', () => {
                sidebar.classList.remove('open');
                overlay.classList.remove('active');
            });
            
            // Close sidebar when a link is clicked
            sidebar.querySelectorAll('.sidebar-menu a').forEach(link => {
                link.addEventListener('click', () => {
                    sidebar.classList.remove('open');
                    overlay.classList.remove('active');
                });
            });
        }
    },

    injectViewModeToggle() {
        const sidebar = document.querySelector('.sidebar');
        if (!sidebar) return;
        
        if (document.getElementById('viewModeContainer')) return;
        
        const container = document.createElement('div');
        container.id = 'viewModeContainer';
        container.style.marginTop = '15px';
        container.style.borderTop = '1px solid var(--border-color)';
        container.style.paddingTop = '15px';
        
        const currentMode = this.state.viewMode || 'auto';
        const btnText = currentMode === 'desktop' ? '📱 Mode Mobile' : '🖥️ Mode Desktop';
        
        container.innerHTML = `
            <button class="btn-secondary w-full" id="toggleViewModeBtn" style="display: flex; align-items: center; justify-content: center; gap: 8px; padding: 10px; border-radius: var(--border-radius-md); font-weight: 600; font-size: 13px; cursor: pointer; transition: all var(--transition-fast);">
                ${btnText}
            </button>
        `;
        
        const logoutContainer = sidebar.querySelector('div[style*="margin-top: 15px"]');
        if (logoutContainer) {
            sidebar.insertBefore(container, logoutContainer);
        } else {
            sidebar.appendChild(container);
        }
        
        document.getElementById('toggleViewModeBtn').addEventListener('click', () => {
            const nextMode = this.state.viewMode === 'desktop' ? 'auto' : 'desktop';
            this.applyViewMode(nextMode);
        });
    }
};

// Auto initialize on DOM Load
document.addEventListener('DOMContentLoaded', () => {
    window.FinanceApp.init();
});
