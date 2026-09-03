const express = require('express');
const path = require('path');
const fs = require('fs');
const { getStoredAccounts, saveStoredAccounts } = require('./database');
const { openProfileOnly, runQueue, runAutomationTask, getLatestLogs } = require('./bot');

const app = express();
const PORT = 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// 1. Endpoint untuk membaca daftar akun
app.get('/api/accounts', (req, res) => {
    const accounts = getStoredAccounts();
    const formattedAccounts = accounts.map(acc => ({
        folderName: acc.folderName || acc.email,
        email: acc.email,
        points: acc.points || '0',
        streak: acc.streak || '0 d',
        claim: acc.claim || '0 pts',
        search: acc.search || '0 / 60',
        status: acc.status || 'Belum dijalankan'
    }));
    res.json(formattedAccounts);
});

// Endpoint untuk menarik log aktivitas baru ke frontend
app.get('/api/logs', (req, res) => {
    const logs = getLatestLogs();
    res.json({ logs });
});

// 2. Endpoint Pemicu Aksi Berdasarkan Tombol
app.post('/api/action', async (req, res) => {
    try {
        const { action, emailFolder, customFolder } = req.body;
        let accounts = getStoredAccounts();

        // A. Tambah Akun Baru
        if (action === 'add' && customFolder) {
            const targetEmail = customFolder.trim();
            const targetFolder = targetEmail.toLowerCase().replace(/[^a-z0-9]/g, '_');

            const existing = accounts.find(acc => acc.folderName === targetFolder);
            if (!existing) {
                accounts.push({ 
                    folderName: targetFolder, 
                    email: targetEmail, 
                    status: 'Belum dijalankan',
                    points: '0',
                    streak: '0 d',
                    claim: '0 pts',
                    search: '0 / 60'
                });
                saveStoredAccounts(accounts);

                const targetDir = path.join(__dirname, 'profiles', targetFolder);
                if (!fs.existsSync(targetDir)) {
                    fs.mkdirSync(targetDir, { recursive: true });
                }
            }
            return res.json({ status: 'success', message: `Akun ${targetEmail} berhasil ditambahkan!` });
        }

        // B. Hapus Akun
        if (action === 'delete' && emailFolder) {
            const targetIndex = accounts.findIndex(acc => acc.folderName === emailFolder);
            if (targetIndex === -1) {
                return res.json({ status: 'error', message: 'Akun tidak ditemukan!' });
            }

            const removedAcc = accounts.splice(targetIndex, 1)[0];
            saveStoredAccounts(accounts);

            const targetDir = path.join(__dirname, 'profiles', emailFolder);
            if (fs.existsSync(targetDir)) {
                try {
                    fs.rmSync(targetDir, { recursive: true, force: true });
                } catch (e) {}
            }

            return res.json({ status: 'success', message: `Akun ${removedAcc.email} berhasil dihapus dari sistem.` });
        }

        // C. Buka Akun (Manual via Ikon Play)
        if (action === 'open') {
            const targetAcc = accounts.find(acc => acc.folderName === emailFolder);
            if (!targetAcc) {
                return res.json({ status: 'error', message: 'Akun tidak valid!' });
            }

            res.json({ status: 'success', message: `Membuka profil untuk ${targetAcc.email} (Silakan login manual)...` });
            openProfileOnly(targetAcc).catch(err => console.error("Error buka profil:", err));
            return;
        }

        // D. Jalankan Akun Dipilih
        if (action === 'single') {
            const targetAcc = accounts.find(acc => acc.folderName === emailFolder);
            if (!targetAcc) {
                return res.json({ status: 'error', message: 'Akun tidak valid!' });
            }

            res.json({ status: 'success', message: `Menjalankan otomatisasi untuk ${targetAcc.email}...` });
            runAutomationTask(targetAcc).catch(err => console.error("Error:", err));
            return;
        }

        // E. Jalankan Semua Akun (Antrean)
        if (action === 'all') {
            res.json({ status: 'success', message: 'Antrean semua akun sedang diproses secara bergantian...' });
            runQueue(accounts).catch(err => console.error("Error antrean:", err));
            return;
        }

        return res.status(400).json({ status: 'error', message: 'Aksi tidak dikenal.' });
    } catch (err) {
        console.error('Server Error pada /api/action:', err);
        return res.status(500).json({ status: 'error', message: 'Terjadi kesalahan internal pada server.' });
    }
});

app.listen(PORT, () => {
    console.log(`Server bot berjalan di: http://localhost:${PORT}`);
});