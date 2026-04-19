const { app, BrowserWindow, ipcMain } = require('electron');
const { Client } = require('minecraft-launcher-core');
const { autoUpdater } = require('electron-updater');
const path = require('path');
const msmc = require('msmc');
const log = require('electron-log');
const fs = require('fs');

autoUpdater.logger = log;
autoUpdater.logger.transports.file.level = 'info';

const launcher = new Client();
app.setName('VivaRP');

let win;
let userToken = null;

function createWindow() {
    win = new BrowserWindow({
        width: 1100, height: 700,
        title: "VivaRP",
        icon: path.join(__dirname, 'logo.png'),
        fullscreen: true, frame: false,
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false
        }
    });
    win.loadFile('index.html');

    win.once('ready-to-show', () => {
        autoUpdater.checkForUpdatesAndNotify();
    });
}

// Gestion des MAJ Automatiques
autoUpdater.on('update-available', () => { log.info('MAJ disponible'); });
autoUpdater.on('update-downloaded', () => { autoUpdater.quitAndInstall(); });

ipcMain.on('login-microsoft', async (event) => {
    try {
        const authManager = new msmc.Auth("select_account");
        const xbox = await authManager.launch("electron");
        if (xbox === "error.gui.closed") return event.reply('launch-error');
        userToken = await xbox.getMinecraft();
        event.reply('login-success', userToken.profile.name);
    } catch (error) {
        event.reply('launch-error');
    }
});

ipcMain.on('start-game', async (event, ram) => {
    if (!userToken) return;

    const gameRoot = path.join(app.getPath('userData'), '.vivalauncher');
    const localModsDir = path.join(__dirname, 'mods');
    
    // Détection des Mods
    let useForge = false;
    if (fs.existsSync(localModsDir)) {
        const files = fs.readdirSync(localModsDir);
        if (files.some(f => f.endsWith('.jar'))) {
            useForge = true;
            const targetModsDir = path.join(gameRoot, 'mods');
            if (!fs.existsSync(targetModsDir)) fs.mkdirSync(targetModsDir, { recursive: true });
            files.forEach(file => {
                if (file.endsWith('.jar')) {
                    fs.copyFileSync(path.join(localModsDir, file), path.join(targetModsDir, file));
                }
            });
        }
    }

    let opts = {
        authorization: userToken.mclc(),
        root: gameRoot,
        version: {
            number: "1.20.1",
            type: "release"
        },
        forge: useForge ? "47.2.0" : null, // MCLC installe Forge automatiquement si défini
        memory: { max: ram || "4G", min: "2G" },
        quickPlay: { type: "multiplayer", identifier: "VivaRP-Build.aternos.me" }
    };

    launcher.launch(opts);
    launcher.on('debug', (e) => console.log(`[DEBUG] ${e}`));
    launcher.on('progress', (e) => event.reply('launch-progress', e));
    launcher.on('data', () => {
        if (win) {
            win.hide();
            setTimeout(() => { app.quit(); }, 15000);
        }
    });
});

ipcMain.on('exit-app', () => { app.quit(); });
app.whenReady().then(createWindow);
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });