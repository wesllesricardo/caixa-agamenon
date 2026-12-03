// App de computador (Windows) do Caixa Pizzaria Agamenon.
// Abre a mesma página do app, guardando os dados no próprio computador.
const { app, BrowserWindow, shell } = require('electron');
const path = require('path');

if (!app.requestSingleInstanceLock()) app.quit();

let win;
function criarJanela() {
  win = new BrowserWindow({
    width: 1280, height: 820, minWidth: 380, minHeight: 500,
    title: 'Caixa Pizzaria Agamenon',
    icon: path.join(__dirname, 'icon.png'),
    backgroundColor: '#F6F2EC',
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true },
  });
  win.loadFile(path.join(__dirname, 'web', 'index.html'));
  // Links externos abrem no navegador; a janela da comanda abre dentro do app
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) { shell.openExternal(url); return { action: 'deny' }; }
    return { action: 'allow', overrideBrowserWindowOptions: { width: 420, height: 720, autoHideMenuBar: true, title: 'Comanda' } };
  });
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(criarJanela);
app.on('window-all-closed', () => app.quit());
