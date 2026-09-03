const path = require('path');
const fs = require('fs');

const dbPath = path.join(__dirname, 'accounts.json');

function getStoredAccounts() {
    if (!fs.existsSync(dbPath)) {
        fs.writeFileSync(dbPath, JSON.stringify([]));
    }
    try {
        const data = fs.readFileSync(dbPath, 'utf8');
        return JSON.parse(data);
    } catch (e) {
        return [];
    }
}

function saveStoredAccounts(accounts) {
    fs.writeFileSync(dbPath, JSON.stringify(accounts, null, 2));
}

module.exports = {
    getStoredAccounts,
    saveStoredAccounts
};