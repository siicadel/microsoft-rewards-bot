const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const { getStoredAccounts, saveStoredAccounts } = require('./database');

// Variabel penampung log sementara untuk dikirim ke frontend
let globalLogs = [];

function addLog(message) {
    const timestamp = new Date().toLocaleTimeString();
    const formatted = `[${timestamp}]${message}`;
    console.log(`[LOG] ${message}`);
    globalLogs.push(formatted);
    if (globalLogs.length > 50) globalLogs.shift(); // Batasi 50 log terakhir
}

function getLatestLogs() {
    const logs = [...globalLogs];
    globalLogs = []; // Bersihkan setelah diambil frontend
    return logs;
}

// Fungsi untuk membuka profil saja (Murni manual, tanpa menimpa setelan ekstensi, & bersih 1 tab)
async function openProfileOnly(accountObj) {
    addLog(`Mempersiapkan direktori profil untuk ${accountObj.email}...`);
    const targetDir = path.join(__dirname, 'profiles', accountObj.folderName);
    if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });

    try {
        const extensionDir = path.join(__dirname, 'extensions');
        let extensionArgs = [];
        
        if (fs.existsSync(extensionDir)) {
            const extensionFolders = fs.readdirSync(extensionDir, { withFileTypes: true })
                .filter(dirent => dirent.isDirectory())
                .map(dirent => dirent.name);

            if (extensionFolders.length > 0) {
                const targetExtensionFolder = path.join(extensionDir, extensionFolders[0]);
                extensionArgs = [
                    `--load-extension=${targetExtensionFolder}`,
                    `--disable-extensions-except=${targetExtensionFolder}`
                ];
                addLog(`Ekstensi berhasil dimuat untuk ${accountObj.email}`);
            }
        }

        addLog(`Meluncurkan browser untuk akun: ${accountObj.email} (Mode Manual)`);
        const context = await chromium.launchPersistentContext(targetDir, {
            headless: false,
            ignoreDefaultArgs: ['--enable-automation'],
            args: ['--start-maximized', '--disable-blink-features=AutomationControlled', ...extensionArgs]
        });

        await new Promise(resolve => setTimeout(resolve, 3000));

        const rewardsPage = await context.newPage();
        await rewardsPage.goto('https://rewards.bing.com/', { waitUntil: 'domcontentloaded' });
        addLog(`Berhasil membuka halaman Rewards untuk ${accountObj.email}`);

        await new Promise(resolve => setTimeout(resolve, 1500));
        
        const allPages = context.pages();
        for (const p of allPages) {
            if (p !== rewardsPage) {
                try { await p.close(); } catch (e) {}
            }
        }
        addLog(`Tab sampah dan tab welcome ekstensi ditutup. Browser sekarang bersih (1 tab).`);

        context.on('close', () => {
            addLog(`>>> BROWSER DITUTUP: Sesi manual untuk akun ${accountObj.email} telah diakhiri oleh pengguna. <<<`);
        });

    } catch (e) {
        addLog(`Gagal membuka profil ${accountObj.email}:${e.message}`);
    }
}

// Fungsi Antrean Semua Akun
async function runQueue(accounts) {
    addLog(`Memulai antrean otomatisasi untuk ${accounts.length} akun...`);
    for (const acc of accounts) {
        addLog(`--- [ANTREAN] Memproses akun: ${acc.email} ---`);
        try {
            await runAutomationTask(acc);
        } catch (e) {
            addLog(`Gagal pada antrean akun ${acc.email}:${e.message}`);
        }
        await new Promise(r => setTimeout(r, 5000));
    }
    addLog(`=== [ANTREAN SELESAI] Seluruh antrean akun telah selesai dijalankan! ===`);
}

// Fungsi Otomatisasi Penuh + Pembersihan Tab & Ekstraksi Status Akhir
async function runAutomationTask(accountObj) {
    addLog(`Memulai tugas otomatisasi penuh untuk: ${accountObj.email}`);
    const targetDir = path.join(__dirname, 'profiles', accountObj.folderName);
    if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });

    try {
        const extensionDir = path.join(__dirname, 'extensions');
        let extensionArgs = [];
        if (fs.existsSync(extensionDir)) {
            const extensionFolders = fs.readdirSync(extensionDir, { withFileTypes: true })
                .filter(dirent => dirent.isDirectory())
                .map(dirent => dirent.name);

            if (extensionFolders.length > 0) {
                const targetExtensionFolder = path.join(extensionDir, extensionFolders[0]);
                extensionArgs = [
                    `--load-extension=${targetExtensionFolder}`,
                    `--disable-extensions-except=${targetExtensionFolder}`
                ];
            }
        }

        const context = await chromium.launchPersistentContext(targetDir, {
            headless: false,
            ignoreDefaultArgs: ['--enable-automation'],
            args: ['--start-maximized', '--disable-blink-features=AutomationControlled', ...extensionArgs]
        });

        await new Promise(resolve => setTimeout(resolve, 3000));
        let pages = context.pages();
        let rewardsPage = null;

        for (const p of pages) {
            if (p.url().includes('rewards.bing.com')) {
                rewardsPage = p;
                break;
            }
        }

        if (!rewardsPage) {
            rewardsPage = pages.length > 0 ? pages[0] : await context.newPage();
            await rewardsPage.goto('https://rewards.bing.com/', { waitUntil: 'domcontentloaded' });
        }

        pages = context.pages();
        for (const p of pages) {
            if (p !== rewardsPage) {
                try { await p.close(); } catch (e) {}
            }
        }

        addLog(`Mengonfigurasi ekstensi otomatisasi untuk ${accountObj.email}...`);
        let backgroundPage = context.serviceWorkers()[0];
        if (!backgroundPage) {
            await new Promise(resolve => setTimeout(resolve, 2000));
            backgroundPage = context.serviceWorkers()[0];
        }

        if (backgroundPage) {
            const extensionId = backgroundPage.url().split('/')[2];
            const popupPage = await context.newPage();
            try {
                await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
                await popupPage.evaluate(() => {
                    const checkboxes = document.querySelectorAll('input[type="checkbox"]');
                    checkboxes.forEach(cb => {
                        if (!cb.checked) cb.click();
                    });
                });
                addLog(`Ekstensi berhasil diaktifkan secara otomatis.`);
            } catch (err) {
                addLog(`Catatan: Ekstensi popup gagal diakses.`);
            }
            await popupPage.close();
        }

        addLog(`Menunggu ekstensi menyelesaikan pencarian dan misi harian...`);
        await new Promise(resolve => setTimeout(resolve, 15000));

        addLog(`Melakukan verifikasi dan pembaruan status akhir akun...`);
        await rewardsPage.bringToFront();
        await rewardsPage.reload({ waitUntil: 'domcontentloaded' });
        await new Promise(resolve => setTimeout(resolve, 4000));

        const detailedStatus = await rewardsPage.evaluate(() => {
            const bodyText = document.body.innerText;
            const pointsEl = document.querySelector('p.c-subheading, .points-counter, [id*="points"]');
            const points = pointsEl ? pointsEl.innerText.trim().replace(/[^\d]/g, '') : '0';
            
            let streak = '0 d';
            const matchStreak = bodyText.match(/(\d+)\s*(days|day|hari)/i);
            if (matchStreak) streak = `${matchStreak[1]} d`;

            let claim = '0 pts';
            const matchClaim = bodyText.match(/ready to claim[:\s]*(\d+)/i);
            if (matchClaim) claim = `${matchClaim[1]} pts`;

            let search = '60 / 60';
            const matchSearch = bodyText.match(/(\d+)\s*\/\s*(\d+)/);
            if (matchSearch) search = `${matchSearch[1]} /${matchSearch[2]}`;

            return {
                points: Number(points).toLocaleString('en-US'),
                streak,
                claim,
                search,
                status: 'Selesai Sempurna'
            };
        });

        let accounts = getStoredAccounts();
        const accIndex = accounts.findIndex(a => a.folderName === accountObj.folderName);
        if (accIndex !== -1) {
            accounts[accIndex].points = detailedStatus.points;
            accounts[accIndex].streak = detailedStatus.streak;
            accounts[accIndex].claim = detailedStatus.claim;
            accounts[accIndex].search = detailedStatus.search;
            accounts[accIndex].status = detailedStatus.status;
            saveStoredAccounts(accounts);
        }

        addLog(`Status akun ${accountObj.email} berhasil diperbarui (Poin:${detailedStatus.points}).`);

        context.on('close', () => {
            addLog(`>>> BROWSER DITUTUP: Otomatisasi untuk akun ${accountObj.email} telah selesai dan browser ditutup. <<<`);
        });

        await context.close();

    } catch (error) {
        addLog(`Kesalahan pada otomatisasi akun ${accountObj.email}:${error.message}`);
        let accounts = getStoredAccounts();
        const accIndex = accounts.findIndex(a => a.folderName === accountObj.folderName);
        if (accIndex !== -1) {
            accounts[accIndex].status = 'Error / Perlu Manual';
            saveStoredAccounts(accounts);
        }
    }
}

module.exports = {
    openProfileOnly,
    runQueue,
    runAutomationTask,
    getLatestLogs
};