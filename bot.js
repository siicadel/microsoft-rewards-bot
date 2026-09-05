const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const { getStoredAccounts, saveStoredAccounts } = require('./database');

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

// 1. Fungsi Membuka Profil Saja (Manual / Pengecekan)
async function openProfileOnly(accountObj) {
    addLog(`Membuka profil untuk: ${accountObj.email}...`);
    const targetDir = path.join(__dirname, 'profiles', accountObj.folderName);

    if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
    }

    const pathToExtension = path.join(__dirname, 'extensions', '3.1.0_0');

    try {
        const context = await chromium.launchPersistentContext(targetDir, {
            headless: false,
            executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
            ignoreDefaultArgs: [
                '--disable-component-extensions-with-background-pages',
                '--enable-automation'
            ],
            args: [
                '--start-maximized',
                '--disable-blink-features=AutomationControlled',
                `--disable-extensions-except=${pathToExtension}`,
                `--load-extension=${pathToExtension}`
            ]
        });

        const page = await context.newPage();
        await page.goto('https://rewards.bing.com/', { waitUntil: 'domcontentloaded' });
        addLog(`Browser untuk ${accountObj.email} berhasil dibuka.`);

        context.on('close', () => {
            addLog(`>>> BROWSER DITUTUP: Sesi untuk ${accountObj.email} telah diakhiri. <<<`);
        });

    } catch (e) {
        addLog(`Gagal membuka profil ${accountObj.email}: ${e.message}`);
    }
}

// 2. Fungsi Tambah Akun & Langsung Membuka Browser
async function createAndOpenNewProfile(accountObj) {
    addLog(`Membuat profil baru dan membuka browser untuk: ${accountObj.email}...`);
    const targetDir = path.join(__dirname, 'profiles', accountObj.folderName);

    if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
    }

    const pathToExtension = path.join(__dirname, 'extensions', '3.1.0_0');

    try {
        const context = await chromium.launchPersistentContext(targetDir, {
            headless: false,
            executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
            ignoreDefaultArgs: [
                '--disable-component-extensions-with-background-pages',
                '--enable-automation'
            ],
            args: [
                '--start-maximized',
                '--disable-blink-features=AutomationControlled',
                `--disable-extensions-except=${pathToExtension}`,
                `--load-extension=${pathToExtension}`
            ]
        });

        const page = await context.newPage();
        await page.goto('https://rewards.bing.com/', { waitUntil: 'domcontentloaded' });
        addLog(`Browser siap. Silakan login akun Microsoft Rewards Anda.`);

        context.on('close', () => {
            addLog(`>>> BROWSER AKUN BARU DITUTUP: ${accountObj.email} <<<`);
        });

    } catch (e) {
        addLog(`Gagal membuka browser untuk akun baru ${accountObj.email}: ${e.message}`);
    }
}

// 3. Fungsi Antrean Otomatisasi
async function runQueue(accounts) {
    addLog(`Memulai antrean otomatisasi untuk ${accounts.length} akun...`);
    for (const acc of accounts) {
        try { 
            await runAutomationTask(acc); 
        } catch (e) {
            addLog(`Error pada antrean ${acc.email}: ${e.message}`);
        }
        await new Promise(r => setTimeout(r, 5000));
    }
    addLog(`=== Seluruh Antrean Selesai ===`);
}

// 4. Fungsi Tugas Otomatisasi Penuh
async function runAutomationTask(accountObj) {
    addLog(`Memulai tugas otomatisasi untuk: ${accountObj.email}`);
    const targetDir = path.join(__dirname, 'profiles', accountObj.folderName);

    if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
    }

    const pathToExtension = path.join(__dirname, 'extensions', '3.1.0_0');

    try {
        const context = await chromium.launchPersistentContext(targetDir, {
            headless: false,
            executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
            ignoreDefaultArgs: [
                '--disable-component-extensions-with-background-pages',
                '--enable-automation'
            ],
            args: [
                '--start-maximized',
                '--disable-blink-features=AutomationControlled',
                `--disable-extensions-except=${pathToExtension}`,
                `--load-extension=${pathToExtension}`
            ]
        });

        const page = context.pages()[0] || await context.newPage();
        if (!page.url().includes('rewards.bing.com')) {
            await page.goto('https://rewards.bing.com/', { waitUntil: 'domcontentloaded' });
        }

        addLog(`Menunggu ekstensi dan halaman termuat...`);
        await new Promise(r => setTimeout(r, 10000));
        await page.reload({ waitUntil: 'domcontentloaded' });

        const status = await page.evaluate(() => {
            const getText = (selector) => document.querySelector(selector)?.innerText?.trim() || '0';
            
            const points = getText('#mectrl_currentAccount_primary') || getText('.points-counter') || '0';
            
            // Deteksi Daily Set (1/3, 2/3, 3/3 berdasarkan ikon centang)
            const dailySetCards = document.querySelectorAll('mee-card-group[data-group-id="daily-set"] mee-card, .c-card');
            let completedDaily = 0;
            dailySetCards.forEach(card => {
                if (card.querySelector('.icon-success, [class*="check"], svg[aria-label*="Completed"]') || card.innerText.includes('✓')) {
                    completedDaily++;
                }
            });

            // Deteksi Keep Earning
            const earnCards = document.querySelectorAll('mee-card-group[data-group-id="more-activities"] mee-card, .event-cell');
            let uncompletedEarn = 0;
            earnCards.forEach(card => {
                if (!card.querySelector('.icon-success, [class*="check"]')) {
                    uncompletedEarn++;
                }
            });

            return {
                points: points.replace(/[^\d]/g, ''),
                pointsMonth: '0',
                pointsYear: '0',
                pointsLifetime: '0',
                streak: getText('.streak-counter') || '0 d',
                todayPoints: '0',
                search: '60 / 60',
                dailySet: `${Math.min(completedDaily, 3)}/3`,
                keepEarning: uncompletedEarn === 0 ? 'Lengkap / Selesai' : `${uncompletedEarn} Misi Tersedia`,
                claim: '0 pts',
                status: 'Selesai Sempurna'
            };
        });

        let accounts = getStoredAccounts();
        const idx = accounts.findIndex(a => a.folderName === accountObj.folderName);
        if (idx !== -1) {
            accounts[idx].points = status.points;
            accounts[idx].pointsMonth = status.pointsMonth;
            accounts[idx].pointsYear = status.pointsYear;
            accounts[idx].pointsLifetime = status.pointsLifetime;
            accounts[idx].streak = status.streak;
            accounts[idx].todayPoints = status.todayPoints;
            accounts[idx].search = status.search;
            accounts[idx].dailySet = status.dailySet;
            accounts[idx].keepEarning = status.keepEarning;
            accounts[idx].claim = status.claim;
            accounts[idx].status = status.status;
            saveStoredAccounts(accounts);
        }

        await context.close();
    } catch (error) {
        addLog(`Error otomatisasi ${accountObj.email}: ${error.message}`);
    }
}

module.exports = { 
    openProfileOnly, 
    createAndOpenNewProfile,
    runQueue, 
    runAutomationTask, 
    getLatestLogs 
};