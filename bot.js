const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const { getStoredAccounts, saveStoredAccounts } = require('./database');

// Variabel penampung log sementara untuk dikirim ke frontend
let globalLogs = [];

function addLog(message) {
    const timestamp = new Date().toLocaleTimeString();
    const formatted = `[${timestamp}] ${message}`;
    console.log(`[LOG] ${message}`);
    globalLogs.push(formatted);
    if (globalLogs.length > 50) globalLogs.shift();
}

function getLatestLogs() {
    const logs = [...globalLogs];
    globalLogs = [];
    return logs;
}

// Fungsi untuk Mendapatkan Argumen Ekstensi yang Dioptimalkan untuk Chromium Playwright
function getExtensionArguments() {
    const extensionDir = path.join(__dirname, 'extensions'); 
    
    if (fs.existsSync(extensionDir)) {
        const extensionFolders = fs.readdirSync(extensionDir, { withFileTypes: true })
            .filter(dirent => dirent.isDirectory())
            .map(dirent => dirent.name);

        if (extensionFolders.length > 0) {
            const targetExtensionFolder = path.join(extensionDir, extensionFolders[0]);
            addLog(`Ekstensi lokal terdeteksi di: ${targetExtensionFolder}`);
            
            return [
                `--load-extension=${targetExtensionFolder}`,
                `--disable-extensions-except=${targetExtensionFolder}`
            ];
        }
    } else {
        addLog(`Peringatan: Folder 'extensions' tidak ditemukan! Pastikan foldernya bernama 'extensions'.`);
    }
    return [];
}

// 1. Fungsi Buka Akun (Manual dengan Ekstensi Lokal)
async function openProfileOnly(accountObj) {
    addLog(`Mempersiapkan direktori profil untuk ${accountObj.email}...`);
    const targetDir = path.join(__dirname, 'profiles', accountObj.folderName);
    if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });

    try {
        const extensionArgs = getExtensionArguments();

        addLog(`Meluncurkan browser untuk akun: ${accountObj.email}...`);
        const context = await chromium.launchPersistentContext(targetDir, {
            headless: false,
            // PENTING: Jangan gunakan ignoreDefaultArgs yang menghapus flag ekstensi penting
            ignoreDefaultArgs: ['--enable-automation'],
            args: [
                '--start-maximized',
                '--disable-blink-features=AutomationControlled',
                ...extensionArgs
            ]
        });

        // Jeda agar ekstensi sukses dimuat ke memori browser
        await new Promise(resolve => setTimeout(resolve, 4000));

        const rewardsPage = await context.newPage();
        await rewardsPage.goto('https://rewards.bing.com/', { waitUntil: 'domcontentloaded' });
        addLog(`Berhasil membuka halaman Rewards untuk ${accountObj.email}`);

        // Bersihkan tab ekstra / tab sambutan ekstensi
        await new Promise(resolve => setTimeout(resolve, 2000));
        const allPages = context.pages();
        for (const p of allPages) {
            if (p !== rewardsPage) {
                try { await p.close(); } catch (e) {}
            }
        }
        addLog(`Browser siap digunakan dengan ekstensi.`);

        context.on('close', () => {
            addLog(`>>> BROWSER DITUTUP: Sesi manual untuk akun ${accountObj.email} telah diakhiri. <<<`);
        });

    } catch (e) {
        addLog(`Gagal membuka profil ${accountObj.email}: ${e.message}`);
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
            addLog(`Gagal pada antrean akun ${acc.email}: ${e.message}`);
        }
        await new Promise(r => setTimeout(r, 5000));
    }
    addLog(`=== [ANTREAN SELESAI] Seluruh antrean akun telah selesai dijalankan! ===`);
}

// 2. Fungsi Otomatisasi Penuh
async function runAutomationTask(accountObj) {
    addLog(`Memulai tugas otomatisasi penuh untuk: ${accountObj.email}`);
    const targetDir = path.join(__dirname, 'profiles', accountObj.folderName);
    if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });

    try {
        const extensionArgs = getExtensionArguments();

        const context = await chromium.launchPersistentContext(targetDir, {
            headless: false,
            ignoreDefaultArgs: ['--enable-automation'],
            args: [
                '--start-maximized',
                '--disable-blink-features=AutomationControlled',
                ...extensionArgs
            ]
        });

        await new Promise(resolve => setTimeout(resolve, 4000));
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

        // Bersihkan tab sampah
        pages = context.pages();
        for (const p of pages) {
            if (p !== rewardsPage) {
                try { await p.close(); } catch (e) {}
            }
        }

        addLog(`Menunggu proses ekstensi berjalan...`);
        await new Promise(resolve => setTimeout(resolve, 10000));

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

            let search = '0 / 60';
            const matchSearch = bodyText.match(/(\d+)\s*\/\s*(\d+)/);
            if (matchSearch) search = `${matchSearch[1]} / ${matchSearch[2]}`;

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

        addLog(`Status akun ${accountObj.email} berhasil diperbarui.`);

        context.on('close', () => {
            addLog(`>>> BROWSER DITUTUP: Sesi untuk akun ${accountObj.email} telah diakhiri. <<<`);
        });

        await context.close();

    } catch (error) {
        addLog(`Kesalahan pada otomatisasi akun ${accountObj.email}: ${error.message}`);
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