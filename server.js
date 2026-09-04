const express = require('express');
const path = require('path');
const { getStoredAccounts, saveStoredAccounts } = require('./database');
const { openProfileOnly, runQueue, runAutomationTask, getLatestLogs } = require('./bot');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Endpoint mendapatkan daftar akun
app.get('/api/accounts', (req, res) => {
    try {
        const accounts = getStoredAccounts();
        res.json(accounts);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Endpoint menambah akun baru
app.post('/api/accounts', (req, res) => {
    try {
        const { email } = req.body;
        if (!email) {
            return res.status(400).json({ error: 'Email wajib diisi!' });
        }

        let accounts = getStoredAccounts();
        const folderName = `acc_${Date.now()}`;
        
        const newAccount = {
            id: Date.now().toString(),
            email,
            folderName,
            points: '0',
            streak: '0 d',
            claim: '0 pts',
            search: '0 / 60',
            status: 'Belum Dimulai'
        };

        accounts.push(newAccount);
        saveStoredAccounts(accounts);
        res.json({ success: true, account: newAccount });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Endpoint membuka profil akun secara manual
app.post('/api/accounts/open', async (req, res) => {
    try {
        const { folderName } = req.body;
        const accounts = getStoredAccounts();
        const account = accounts.find(a => a.folderName === folderName);

        if (!account) {
            return res.status(404).json({ error: 'Akun tidak ditemukan!' });
        }

        // Jalankan secara asynchronous tanpa memblokir respons HTTP
        openProfileOnly(account);
        res.json({ success: true, message: `Membuka browser untuk akun ${account.email}` });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Endpoint menjalankan otomatisasi antrean semua akun
app.post('/api/automation/start-queue', async (req, res) => {
    try {
        const accounts = getStoredAccounts();
        if (accounts.length === 0) {
            return.status(400).json({ error: 'Tidak ada akun dalam antrean!' });
        }

        runQueue(accounts);
        res.json({ success: true, message: 'Antrean otomatisasi telah dimulai di latar belakang.' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Endpoint mengambil log aktivitas terbaru untuk dashboard
app.get('/api/logs', (req, res) => {
    try {
        const logs = getLatestLogs();
        res.json({ logs });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.listen(PORT, () => {
    console.log(`Server berjalan di http://localhost:${PORT}`);
});