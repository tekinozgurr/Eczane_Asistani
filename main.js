const { app, BrowserWindow, ipcMain } = require('electron');
const { autoUpdater } = require('electron-updater');
const path = require('path');
const fs = require('fs');

// --- DOSYA YOLLARI ---
// 1. Sistem Yolu (AppData - Programın beyni burası)
const systemPath = path.join(app.getPath('userData'), 'eczane_verileri.txt');

// 2. Kullanıcı Yolu (Belgelerim - İnsan okusun diye)
// Belgelerim/Eczane Asistani Verileri/eczane_kayitlari.txt
const userFolder = path.join(app.getPath('documents'), 'Eczane Asistani Verileri');
const userPath = path.join(userFolder, 'eczane_kayitlari.txt');

function createWindow() {
    const win = new BrowserWindow({
        width: 1200,
        height: 800,
        icon: path.join(__dirname, 'icon.png'),
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            nodeIntegration: false,
            contextIsolation: true
        }
    });

    win.loadFile('index.html');
    win.setMenuBarVisibility(false);
    autoUpdater.checkForUpdatesAndNotify();
}

app.whenReady().then(() => {
    createWindow();

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});

// --- VERİ İŞLEMLERİ ---

ipcMain.handle('get-data', async () => {
    try {
        // Önce AppData'daki .txt dosyasına bak
        if (fs.existsSync(systemPath)) {
            const data = fs.readFileSync(systemPath, 'utf8');
            return JSON.parse(data);
        }
        // Orada yoksa Belgelerim'dekine bak
        else if (fs.existsSync(userPath)) {
            const data = fs.readFileSync(userPath, 'utf8');
            return JSON.parse(data);
        }
        return [];
    } catch (error) {
        console.error("Veri okuma hatası:", error);
        return [];
    }
});

ipcMain.on('save-data', (event, data) => {
    // Veriyi güzel, okunabilir formatta metne çevir
    const txtData = JSON.stringify(data, null, 2);

    // A) Sisteme Kaydet
    try {
        fs.writeFileSync(systemPath, txtData);
    } catch (err) {
        console.error("Sisteme yazılamadı:", err);
    }

    // B) Belgelerim'e Kaydet (TXT Olarak)
    try {
        if (!fs.existsSync(userFolder)) {
            fs.mkdirSync(userFolder, { recursive: true });
        }
        fs.writeFileSync(userPath, txtData);
        console.log("TXT yedeği alındı:", userPath);
    } catch (err) {
        console.error("Belgelerim'e yazılamadı:", err);
    }
});

// --- OTO GÜNCELLEME OLAYLARI ---
autoUpdater.on('update-available', () => {
    console.log("Yeni güncelleme bulundu, indiriliyor...");
});

autoUpdater.on('update-downloaded', () => {
    console.log("Güncelleme indi. Program kapatılınca kurulacak.");
    // İstersen burada kullanıcıya "Yeniden başlat" butonu göstertebiliriz ama
    // şimdilik varsayılan davranış: Programı kapatıp açtığında yenisi kurulur.
});