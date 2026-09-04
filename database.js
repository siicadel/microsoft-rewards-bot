const fs = require('fs');
const path = require('path');

const dbPath = path.join(__dirname, 'accounts.json');
const profilesDir = path.join(__dirname, 'profiles');

function getStoredAccounts() {
    let accounts = [];
    
    // 1. Baca data database yang ada
    if (fs.existsSync(dbPath)) {
        try {
            const data = fs.readFileSync(dbPath, 'utf8');
            accounts = JSON.parse(data);
        } catch (e) {
            accounts = [];
        }
    }

    // Pastikan folder profiles ada
    if (!fs.existsSync(profilesDir)) {
        fs.mkdirSync(profilesDir, { recursive: true });
    }

    // Ambil daftar nama folder fisik yang benar-benar ada saat ini di direktori profiles/
    const physicalFolders = fs.readdirSync(profilesDir, { withFileTypes: true })
        .filter(dirent => dirent.isDirectory())
        .map(dirent => dirent.name);

    // 2. Sinkronisasi: Hapus dari database jika foldernya sudah tidak ada secara fisik
    let accountsToKeep = accounts.filter(acc => physicalFolders.includes(acc.folderName));

    // 3. Sinkronisasi: Tambahkan ke database jika ada folder fisik baru yang belum terdaftar
    physicalFolders.forEach(folderName => {
        const exists = accountsToKeep.find(acc => acc.folderName === folderName);
        if (!exists) {
            const newAcc = {
                id: Date.now().toString() + Math.random().toString(36).substring(2, 5),
                email: folderName,
                folderName: folderName,
                points: '0',
                streak: '0 d',
                claim: '0 pts',
                search: '0 / 60',
                status: 'Profil Manual Terdeteksi'
            };
            accountsToKeep.push(newAcc);
        }
    });

    // Simpan hasil sinkronisasi terbaru ke accounts.json
    saveStoredAccounts(accountsToKeep);

    return accountsToKeep;
}

function saveStoredAccounts(accounts) {
    try {
        fs.writeFileSync(dbPath, JSON.stringify(accounts, null, 2), 'utf8');
    } catch (e) {
        console.error('Gagal menyimpan database:', e);
    }
}

module.exports = {
    getStoredAccounts,
    saveStoredAccounts
};