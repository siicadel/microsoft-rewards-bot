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

// 1. Fungsi Membuka Profil Bersih (Manual / Pengecekan)
async function openProfileOnly(accountObj) {
    addLog(`Membuka profil untuk: ${accountObj.email}...`);
    const targetDir = path.join(__dirname, 'profiles', accountObj.folderName);

    if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
    }

    // Path menuju folder ekstensi lokal di dalam proyek
    const pathToExtension = path.join(__dirname, 'extensions', '3.1.0_0');

    try {
const context = await chromium.launchPersistentContext(targetDir, {
            headless: false,
            executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
            // PENTING: Abaikan argumen bawaan automation yang memblokir ekstensi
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
        addLog(`Browser untuk ${accountObj.email} berhasil dibuka. Silakan lakukan login manual jika diperlukan.`);

        context.on('close', () => {
            addLog(`>>> BROWSER DITUTUP: Sesi untuk ${accountObj.email} telah diakhiri. <<<`);
        });

    } catch (e) {
        addLog(`Gagal membuka profil ${accountObj.email}: ${e.message}`);
    }
}

// 2. Fungsi Tambah Akun & Langsung Membuka Browser Bersih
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
            // PENTING: Abaikan argumen bawaan automation yang memblokir ekstensi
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
        addLog(`Browser siap. Silakan login akun Microsoft Rewards Anda. Sesi akan tersimpan otomatis.`);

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
            // PENTING: Abaikan argumen bawaan automation yang memblokir ekstensi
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

        addLog(`Menunggu ekstensi berjalan...`);
        await new Promise(r => setTimeout(r, 10000));
        await page.reload({ waitUntil: 'domcontentloaded' });

        const status = await page.evaluate(() => {
            const body = document.body.innerText;
            const pts = document.querySelector('p.c-subheading, .points-counter')?.innerText.replace(/[^\d]/g, '') || '0';
            return { points: Number(pts).toLocaleString('en-US'), status: 'Selesai Sempurna' };
        });

        let accounts = getStoredAccounts();
        const idx = accounts.findIndex(a => a.folderName === accountObj.folderName);
        if (idx !== -1) {
            accounts[idx].points = status.points;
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