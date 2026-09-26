/* app.js - Global State, localStorage, Google Sheets Live Sync & Multi-Device Realtime Engine */

// 1. GLOBAL STATE DEFINITION & REALTIME ENGINE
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
            webAppUrl: 'https://script.google.com/macros/s/AKfycbwSJEhUgfhwNNDBHZ2OhWuYdJUYM-lyhlB-HfO94TcaSkED2j0VkViTIy5ea-lo-MdK/exec',
            lastSync: null,
            autoSyncEnabled: true,
            pollIntervalMs: 7000 // Poll cloud setiap 7 detik saat tab aktif
        },
        theme: 'theme-dark', // default theme
        users: [
            { id: 'user_ajie', name: 'Ajie', role: 'admin', type: 'Suami', avatar: '👨' },
            { id: 'user_tiwi', name: 'Tiwi', role: 'user', type: 'Istri', avatar: '👩' }
        ],
        currentUser: null,
        lastUpdated: 0,
        viewMode: 'auto'
    },

    // Internal runtime flags & channels
    syncDebounceTimer: null,
    pollTimer: null,
    isSyncing: false,
    isPulling: false,
    broadcastChannel: null,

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
        this.setupMultiDeviceModal();
        
        // Mobile viewport mode setup
        this.initViewMode();
        const isLoginPage = window.location.pathname.endsWith('login.html');
        if (!isLoginPage) {
            this.injectMobileHeader();
            this.injectViewModeToggle();
            this.setupBroadcastChannel();
            this.setupLiveSyncListeners();
            this.startLivePolling();
            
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
        const standaloneUrl = 'https://script.google.com/macros/s/AKfycbwSJEhUgfhwNNDBHZ2OhWuYdJUYM-lyhlB-HfO94TcaSkED2j0VkViTIy5ea-lo-MdK/exec';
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
                if (!this.state.sheetsConfig) this.state.sheetsConfig = { webAppUrl: standaloneUrl, lastSync: null, autoSyncEnabled: true, pollIntervalMs: 7000 };
                if (!this.state.sheetsConfig.webAppUrl && standaloneUrl) {
                    this.state.sheetsConfig.webAppUrl = standaloneUrl;
                }
                if (this.state.sheetsConfig.autoSyncEnabled === undefined) {
                    this.state.sheetsConfig.autoSyncEnabled = true;
                }
                if (!this.state.sheetsConfig.pollIntervalMs) {
                    this.state.sheetsConfig.pollIntervalMs = 7000;
                }
                if (!this.state.theme) this.state.theme = 'theme-dark';
                if (this.state.viewMode === undefined) this.state.viewMode = 'auto';
                if (!this.state.lastUpdated) this.state.lastUpdated = Date.now();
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

    // Save state to localStorage and trigger real-time auto-push & cross-tab events
    saveData(triggerCloudPush = true) {
        this.state.lastUpdated = Date.now();
        localStorage.setItem('finance_app_data', JSON.stringify(this.state));
        
        // Dispatch local event for components to listen to
        window.dispatchEvent(new CustomEvent('financeDataChanged', { detail: { source: 'local' } }));
        
        // Broadcast immediately to all other open tabs on this machine
        this.broadcastState('local');

        // Otomatis jadwalkan pengiriman ke Cloud jika fitur autoSync aktif
        if (triggerCloudPush && this.state.sheetsConfig && this.state.sheetsConfig.autoSyncEnabled && this.state.sheetsConfig.webAppUrl) {
            this.scheduleCloudPush();
        }
    },

    // Clean zero state default
    loadCleanData() {
        const existingUrl = 'https://script.google.com/macros/s/AKfycbwSJEhUgfhwNNDBHZ2OhWuYdJUYM-lyhlB-HfO94TcaSkED2j0VkViTIy5ea-lo-MdK/exec';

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
                lastSync: null,
                autoSyncEnabled: true,
                pollIntervalMs: 7000
            },
            theme: 'theme-dark',
            users: [
                { id: 'user_ajie', name: 'Ajie', role: 'admin', type: 'Suami', avatar: '👨' },
                { id: 'user_tiwi', name: 'Tiwi', role: 'user', type: 'Istri', avatar: '👩' }
            ],
            currentUser: null,
            lastUpdated: Date.now(),
            viewMode: 'auto'
        };
        this.saveData(false);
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
        this.saveData(false);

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
        this.saveData(false);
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
    // REAL-TIME AUTO-SYNC & LIVE CLOUD ENGINE
    // ==========================================================================
    setupGlobalSyncButton() {
        const syncBtn = document.getElementById('globalSyncBtn');
        if (syncBtn) {
            syncBtn.addEventListener('click', async () => {
                await this.syncToCloud(false);
            });
        }
        this.updateSyncStatusText();
    },

    setSyncStatus(status, text) {
        const statusEl = document.getElementById('globalSyncStatus');
        if (statusEl) {
            statusEl.className = 'sync-status ' + status;
            statusEl.textContent = text;
        }

        const mobileBadge = document.getElementById('mobileLiveBadge');
        if (mobileBadge) {
            mobileBadge.className = 'mobile-live-badge ' + status;
            mobileBadge.title = text;
        }
    },

    updateSyncStatusText() {
        if (!this.state.sheetsConfig.webAppUrl) {
            this.setSyncStatus('offline', 'Belum Terhubung');
            return;
        }

        if (this.state.sheetsConfig.lastSync) {
            const date = new Date(this.state.sheetsConfig.lastSync);
            const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
            this.setSyncStatus('synced', `● Live (${timeStr})`);
        } else {
            this.setSyncStatus('synced', '● Live Terhubung');
        }
    },

    // Debounced automatic background push to cloud
    scheduleCloudPush() {
        if (this.syncDebounceTimer) {
            clearTimeout(this.syncDebounceTimer);
        }

        this.setSyncStatus('syncing', '☁️ Menyimpan...');

        this.syncDebounceTimer = setTimeout(async () => {
            await this.syncToCloud(true);
        }, 1200);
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

        if (this.isSyncing) return; // hindari duplicate concurrent request
        this.isSyncing = true;

        const syncBtn = document.getElementById('globalSyncBtn');
        if (syncBtn) syncBtn.classList.add('spinning');
        this.setSyncStatus('syncing', '☁️ Menyimpan...');

        try {
            this.state.lastUpdated = this.state.lastUpdated || Date.now();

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
                localStorage.setItem('finance_app_data', JSON.stringify(this.state));
                this.updateSyncStatusText();
                this.broadcastState('sync_complete');

                if (!silent) {
                    alert('Data berhasil disinkronisasikan ke Google Sheets!');
                }
            } else {
                throw new Error(result.message || 'Unknown error');
            }
        } catch (error) {
            console.error('Sync error:', error);
            this.setSyncStatus('error', '⚠️ Gagal Sync');
            if (!silent) {
                alert(`Sinkronisasi Gagal: ${error.message}.\nPastikan Web App di Google Sheets sudah dideploy versi terbaru dengan akses "Anyone".`);
            }
        } finally {
            this.isSyncing = false;
            if (syncBtn) syncBtn.classList.remove('spinning');
        }
    },

    // Fast check if cloud has newer updates without downloading entire data
    async checkAndPullUpdates() {
        const url = this.state.sheetsConfig.webAppUrl;
        if (!url || this.isSyncing || this.isPulling) return;
        if (!navigator.onLine) return;

        try {
            // Cek apakah ada update via action checkUpdate
            const response = await fetch(url, {
                method: 'POST',
                mode: 'cors',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({ action: 'checkUpdate' })
            });

            const result = await response.json();
            if (result.status === 'success' && result.lastUpdated) {
                const cloudTime = Number(result.lastUpdated) || 0;
                const localTime = Number(this.state.lastUpdated) || 0;

                // Jika data cloud lebih baru dari data lokal, tarik data baru secara live
                if (cloudTime > localTime) {
                    await this.pullFromCloud(true);
                } else {
                    this.updateSyncStatusText();
                }
            } else if (result.status === 'error' && result.message && result.message.includes('Aksi tidak dikenal')) {
                // Fallback untuk script lama yang belum memiliki checkUpdate
                // Langsung jalankan pullFromCloud
                await this.pullFromCloud(true);
            }
        } catch (e) {
            // Silent error pada background polling agar tidak mengganggu user
            console.debug('Background check skipped:', e.message);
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

        if (this.isPulling) return;
        this.isPulling = true;

        if (!silent) {
            const syncBtn = document.getElementById('globalSyncBtn');
            if (syncBtn) syncBtn.classList.add('spinning');
        }
        this.setSyncStatus('syncing', '🔄 Memperbarui...');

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
                const d = result.data;
                this.state.income = Array.isArray(d.income) ? d.income : [];
                this.state.pos = Array.isArray(d.pos) ? d.pos : [];
                this.state.expenses = Array.isArray(d.expenses) ? d.expenses : [];
                this.state.investments = Array.isArray(d.investments) ? d.investments : [];
                this.state.savings = Array.isArray(d.savings) ? d.savings : [];
                this.state.wishlist = Array.isArray(d.wishlist) ? d.wishlist : [];
                this.state.debts = Array.isArray(d.debts) ? d.debts : [];
                
                if (d.users && Array.isArray(d.users) && d.users.length > 0) {
                    this.state.users = d.users;
                }

                this.state.lastUpdated = Number(result.lastUpdated) || Date.now();
                this.state.sheetsConfig.lastSync = new Date().toISOString();
                
                // Simpan ke storage lokal tanpa trigger cloud push
                localStorage.setItem('finance_app_data', JSON.stringify(this.state));
                this.updateSyncStatusText();

                // Beritahukan tab lain dan komponen halaman yang sedang aktif
                this.broadcastState('cloud');
                window.dispatchEvent(new CustomEvent('financeDataChanged', { detail: { source: 'cloud' } }));

                if (!silent) {
                    alert('Berhasil menarik data terbaru dari Google Sheets!');
                }
            } else {
                throw new Error(result.message || 'Gagal mengambil data dari Google Sheets. Pastikan script Apps Script versi terbaru sudah ter-deploy.');
            }
        } catch (error) {
            console.error('Pull error:', error);
            this.setSyncStatus('error', '⚠️ Gagal Tarik');
            if (!silent) {
                alert(`Gagal menarik data dari Cloud: ${error.message}`);
            }
        } finally {
            this.isPulling = false;
            const syncBtn = document.getElementById('globalSyncBtn');
            if (syncBtn) syncBtn.classList.remove('spinning');
        }
    },

    // ==========================================================================
    // MULTI-TAB & BACKGROUND LIVE POLLING LISTENERS
    // ==========================================================================
    setupBroadcastChannel() {
        if ('BroadcastChannel' in window) {
            try {
                this.broadcastChannel = new BroadcastChannel('fineplan_live_channel');
                this.broadcastChannel.onmessage = (event) => {
                    if (event.data && event.data.type === 'STATE_UPDATED') {
                        const incomingTime = Number(event.data.lastUpdated) || 0;
                        const localTime = Number(this.state.lastUpdated) || 0;

                        if (incomingTime > localTime) {
                            this.state = event.data.state;
                            localStorage.setItem('finance_app_data', JSON.stringify(this.state));
                            this.updateSyncStatusText();
                            window.dispatchEvent(new CustomEvent('financeDataChanged', { detail: { source: 'broadcast' } }));
                        }
                    }
                };
            } catch (e) {
                console.debug('BroadcastChannel error:', e);
            }
        }

        // Fallback cross-tab listener via window storage event
        window.addEventListener('storage', (e) => {
            if (e.key === 'finance_app_data' && e.newValue) {
                try {
                    const parsed = JSON.parse(e.newValue);
                    if (parsed.lastUpdated && parsed.lastUpdated > (this.state.lastUpdated || 0)) {
                        this.state = parsed;
                        this.updateSyncStatusText();
                        window.dispatchEvent(new CustomEvent('financeDataChanged', { detail: { source: 'storage' } }));
                    }
                } catch (err) {}
            }
        });
    },

    broadcastState(origin = 'local') {
        if (this.broadcastChannel) {
            try {
                this.broadcastChannel.postMessage({
                    type: 'STATE_UPDATED',
                    origin: origin,
                    lastUpdated: this.state.lastUpdated,
                    state: this.state
                });
            } catch (e) {}
        }
    },

    setupLiveSyncListeners() {
        // 1. Saat tab/layar HP kembali aktif (dibuka kembali) -> langsung periksa update
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
                this.checkAndPullUpdates();
            }
        });

        // 2. Saat window kembali dapat fokus (misal beralih dari aplikasi lain)
        window.addEventListener('focus', () => {
            this.checkAndPullUpdates();
        });

        // 3. Saat koneksi internet kembali online setelah terputus
        window.addEventListener('online', () => {
            this.checkAndPullUpdates();
        });
    },

    startLivePolling() {
        if (this.pollTimer) clearInterval(this.pollTimer);

        const interval = (this.state.sheetsConfig && this.state.sheetsConfig.pollIntervalMs) || 7000;
        this.pollTimer = setInterval(() => {
            // Hanya poll jika tab saat ini sedang aktif dibuka (menghemat baterai & kuota Apps Script)
            if (document.visibilityState === 'visible') {
                this.checkAndPullUpdates();
            }
        }, interval);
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
        this.saveData(false);
        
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
            <div style="display: flex; align-items: center; gap: 8px;">
                <span class="mobile-logo-text" style="font-weight: 800; font-size: 20px; background: linear-gradient(135deg, var(--accent-color), var(--accent-saving)); -webkit-background-clip: text; -webkit-text-fill-color: transparent;">FinePlan</span>
                <span id="mobileLiveBadge" class="mobile-live-badge synced" title="Live Cloud Sync"></span>
            </div>
            <button id="mobileDeviceBtn" class="btn-icon" title="Buka di Perangkat Lain" style="color: var(--text-secondary); display: flex; align-items: center; justify-content: center;">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" style="width: 20px; height: 20px;"><path stroke-linecap="round" stroke-linejoin="round" d="M10.5 1.5H8.25A2.25 2.25 0 0 0 6 3.75v16.5a2.25 2.25 0 0 0 2.25 2.25h7.5A2.25 2.25 0 0 0 18 20.25V3.75a2.25 2.25 0 0 0-2.25-2.25H13.5m-3 0V3h3V1.5m-3 0h3m-3 18.75h3" /></svg>
            </button>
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

        const devBtn = document.getElementById('mobileDeviceBtn');
        if (devBtn) {
            devBtn.addEventListener('click', () => {
                this.showMultiDeviceModal();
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
            <button class="btn-secondary w-full" id="openDeviceModalBtn" style="margin-top: 8px; display: flex; align-items: center; justify-content: center; gap: 8px; padding: 10px; border-radius: var(--border-radius-md); font-weight: 600; font-size: 13px; cursor: pointer; background: rgba(99, 102, 241, 0.1); border-color: rgba(99, 102, 241, 0.3); color: var(--accent-color);">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" style="width: 16px; height: 16px;"><path stroke-linecap="round" stroke-linejoin="round" d="M10.5 1.5H8.25A2.25 2.25 0 0 0 6 3.75v16.5a2.25 2.25 0 0 0 2.25 2.25h7.5A2.25 2.25 0 0 0 18 20.25V3.75a2.25 2.25 0 0 0-2.25-2.25H13.5m-3 0V3h3V1.5m-3 0h3m-3 18.75h3" /></svg>
                📱 Buka di HP (QR Code)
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

        document.getElementById('openDeviceModalBtn').addEventListener('click', () => {
            this.showMultiDeviceModal();
        });
    },

    // ==========================================================================
    // MULTI-DEVICE PAIRING & QR CODE MODAL
    // ==========================================================================
    setupMultiDeviceModal() {
        if (document.getElementById('deviceModal')) return;

        const modal = document.createElement('div');
        modal.id = 'deviceModal';
        modal.className = 'modal-backdrop';
        modal.style.display = 'none';

        // Deteksi alamat URL saat ini
        const currentOrigin = window.location.origin;
        const currentHref = window.location.href;
        const isFileProtocol = window.location.protocol === 'file:';

        modal.innerHTML = `
            <div class="modal-card" style="max-width: 500px; width: 90%; background: var(--bg-card); border: 1px solid var(--border-color); border-radius: var(--border-radius-lg); padding: 25px; box-shadow: 0 20px 40px rgba(0,0,0,0.5); position: relative; animation: modalSlideDown 0.3s ease-out;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; border-bottom: 1px solid var(--border-color); padding-bottom: 15px;">
                    <div style="display: flex; align-items: center; gap: 10px;">
                        <span style="font-size: 24px;">📱</span>
                        <h3 style="margin: 0; font-size: 18px; font-weight: 700; color: var(--text-primary);">Akses dari HP / Berbagai Perangkat</h3>
                    </div>
                    <button id="closeDeviceModalBtn" class="btn-icon" style="color: var(--text-secondary); font-size: 20px; cursor: pointer; border: none; background: transparent;">&times;</button>
                </div>

                <div style="display: flex; flex-direction: column; gap: 15px;">
                    <p style="font-size: 13px; color: var(--text-secondary); margin: 0; line-height: 1.5;">
                        Aplikasi FinePlan dapat dibuka bersamaan dari berbagai HP, tablet, atau laptop. Data akan tersinkronisasi secara <strong>Live & Otomatis</strong> tanpa perlu sync manual.
                    </p>

                    <div style="background: var(--bg-input); border: 1px solid var(--border-color); border-radius: var(--border-radius-md); padding: 15px; text-align: center;">
                        <span style="font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: var(--text-secondary); font-weight: 600;">Scan QR Code dengan Kamera HP</span>
                        <div style="display: flex; justify-content: center; margin: 12px 0;">
                            <img id="deviceQrCodeImg" src="" alt="QR Code Akses HP" style="width: 170px; height: 170px; border-radius: 8px; border: 4px solid #fff; background: #fff;" />
                        </div>
                        <div style="display: flex; gap: 8px; align-items: center; margin-top: 10px;">
                            <input type="text" id="deviceUrlInput" readonly style="width: 100%; font-size: 12px; font-family: monospace; padding: 8px 12px; border-radius: var(--border-radius-sm); border: 1px solid var(--border-color); background: var(--bg-card); color: var(--text-primary);" />
                            <button id="copyDeviceUrlBtn" class="btn-primary" style="padding: 8px 12px; font-size: 12px; white-space: nowrap;">Salin</button>
                        </div>
                    </div>

                    ${isFileProtocol ? `
                        <div style="background: rgba(245, 158, 11, 0.1); border: 1px solid rgba(245, 158, 11, 0.3); border-radius: var(--border-radius-md); padding: 12px;">
                            <div style="font-size: 12px; font-weight: 600; color: var(--accent-warning); margin-bottom: 4px;">⚠️ Perhatian: Anda sedang membuka file:///</div>
                            <div style="font-size: 12px; color: var(--text-secondary); line-height: 1.4;">
                                Agar HP dapat mengakses di WiFi yang sama, jalankan file <code>JALANKAN_WEB_MULTI_DEVICE.bat</code> di folder proyek ini.
                            </div>
                        </div>
                    ` : ''}

                    <div style="display: flex; justify-content: flex-end; gap: 10px; margin-top: 10px;">
                        <a href="koneksi.html" class="btn-secondary" style="font-size: 13px; text-decoration: none; padding: 8px 16px;">Pengaturan Cloud Sync &rarr;</a>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(modal);

        document.getElementById('closeDeviceModalBtn').addEventListener('click', () => {
            modal.style.display = 'none';
        });

        modal.addEventListener('click', (e) => {
            if (e.target === modal) modal.style.display = 'none';
        });

        document.getElementById('copyDeviceUrlBtn').addEventListener('click', () => {
            const input = document.getElementById('deviceUrlInput');
            navigator.clipboard.writeText(input.value).then(() => {
                const btn = document.getElementById('copyDeviceUrlBtn');
                btn.textContent = 'Tersalin!';
                setTimeout(() => { btn.textContent = 'Salin'; }, 2000);
            });
        });
    },

    showMultiDeviceModal() {
        const modal = document.getElementById('deviceModal');
        if (!modal) return;

        let targetUrl = window.location.href;
        if (window.location.protocol === 'file:') {
            // Prediksi IP LAN
            targetUrl = 'http://192.168.88.244:8080/' + (window.location.pathname.split('/').pop() || 'index.html');
        }

        const urlInput = document.getElementById('deviceUrlInput');
        if (urlInput) urlInput.value = targetUrl;

        const qrImg = document.getElementById('deviceQrCodeImg');
        if (qrImg) {
            qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(targetUrl)}`;
        }

        modal.style.display = 'flex';
    }
};

// Auto initialize on DOM Load
document.addEventListener('DOMContentLoaded', () => {
    window.FinanceApp.init();
});
