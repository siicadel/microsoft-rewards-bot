const express = require('express');
const path = require('path');
const fs = require('fs');
const { getStoredAccounts, saveStoredAccounts } = require('./database');
const { openProfileOnly, runQueue, runAutomationTask, getLatestLogs } = require('./bot');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Endpoint mendapatkan daftar akun (otomatis scan folder profiles/)
app.get('/api/accounts', (req, res) => {
    try {
        const accounts = getStoredAccounts();
        res.json(accounts);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Endpoint mengambil log aktivitas
app.get('/api/logs', (req, res) => {
    try {
        const logs = getLatestLogs();
        res.json({ logs });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Endpoint terpusat untuk semua aksi dari frontend
app.post('/api/action', async (req, res) => {
    try {
        const { action, emailFolder, customFolder } = req.body;
        let accounts = getStoredAccounts();

if (action === 'add') {
            if (!customFolder) {
                return res.json({ success: false, message: 'Nama folder/email tidak boleh kosong!' });
            }

            const folderName = customFolder.trim();
            const targetProfileDir = path.join(__dirname, 'profiles', folderName);

            if (!fs.existsSync(targetProfileDir)) {
                fs.mkdirSync(targetProfileDir, { recursive: true });
            }

            let existing = accounts.find(a => a.folderName === folderName);
            if (!existing) {
                const newAccount = {
                    id: Date.now().toString(),
                    email: folderName,
                    folderName: folderName,
                    points: '0',
                    streak: '0 d',
                    claim: '0 pts',
                    search: '0 / 60',
                    status: 'Baru Dibuat'
                };
                accounts.push(newAccount);
                saveStoredAccounts(accounts);
                existing = newAccount;
            }

            // Langsung buka browser untuk akun baru tersebut
            createAndOpenNewProfile(existing);

            return res.json({ success: true, message: `Profil ${folderName} ditambahkan dan browser langsung dibuka.` });
        }
        
        if (action === 'open') {
            const account = accounts.find(a => a.folderName === emailFolder);
            if (!account) {
                return res.json({ success: false, message: 'Akun tidak ditemukan!' });
            }

            openProfileOnly(account);
            return res.json({ success: true, message: `Membuka browser manual untuk ${account.email}` });
        }

        if (action === 'single') {
            const account = accounts.find(a => a.folderName === emailFolder);
            if (!account) {
                return res.json({ success: false, message: 'Akun tidak ditemukan!' });
            }

            runAutomationTask(account);
            return res.json({ success: true, message: `Memulai otomatisasi untuk ${account.email}` });
        }

        if (action === 'all') {
            if (!accounts || accounts.length === 0) {
                return res.json({ success: false, message: 'Tidak ada akun dalam antrean!' });
            }

            runQueue(accounts);
            return res.json({ success: true, message: 'Antrean otomatisasi untuk semua akun telah dimulai.' });
        }

        if (action === 'delete') {
            const index = accounts.findIndex(a => a.folderName === emailFolder);
            if (index === -1) {
                return res.json({ success: false, message: 'Akun tidak ditemukan!' });
            }

            const deletedAcc = accounts.splice(index, 1)[0];
            saveStoredAccounts(accounts);

            // Hapus folder fisik profilnya
            const targetDir = path.join(__dirname, 'profiles', deletedAcc.folderName);
            if (fs.existsSync(targetDir)) {
                try {
                    fs.rmSync(targetDir, { recursive: true, force: true });
                } catch (e) {}
            }

            return res.json({ success: true, message: `Akun ${deletedAcc.email} berhasil dihapus.` });
        }

        return res.status(400).json({ success: false, message: 'Aksi tidak dikenal.' });

    } catch (error) {
        res.status(500).json({ success: false, message: `Server Error: ${error.message}` });
    }
});

app.listen(PORT, () => {
    console.log(`Server berjalan di http://localhost:${PORT}`);
});