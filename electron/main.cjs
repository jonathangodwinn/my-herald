const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { pathToFileURL } = require('url');
const HTMLtoDOCXModule = require('html-to-docx');
const mammoth = require('mammoth');
const { createWritingActivity } = require('./discord-presence.cjs');

const HTMLtoDOCX = HTMLtoDOCXModule.default || HTMLtoDOCXModule;
const STORE_DIR = 'My Herald Data';
const META_DIR = 'meta';
const HISTORY_DIR = 'history';
const TRASH_DIR = 'trash';
const DEFAULT_PREFERENCES = {
  theme: 'hearth',
  defaultFont: 'Segoe Script',
  fontSize: 13,
  lineSpacing: 1.55,
  pageSize: 'A4',
  margins: 'standard',
  zoom: 100,
  sidebarWidth: 286,
  discordClientId: '',
  discordAssetKey: 'herald',
  apolloTracks: [],
  auditoriumSources: [],
  orientation: 'portrait',
  libraryRoot: ''
};

let mainWindow;
let allowWindowClose = false;
let closeFlushRequested = false;
let closeFlushTimeout = null;
const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });
}
let preferences = { ...DEFAULT_PREFERENCES };
let rpcClient;
let rpcReady = false;
let latestPresence = { active: false };
let discordStatus = { state: 'not-configured', message: 'Add your Discord Application ID in Settings.', configured: false };
let discordConnectGeneration = 0;
let discordReconnectTimer = null;
let discordSessionKey = null;
let discordSessionStartedAt = null;
let externalWatchers = new Map();
const approvedReaderPaths = new Set();

const configFile = () => path.join(app.getPath('userData'), 'my-herald-preferences.json');
const nowStamp = () => new Date().toISOString().replace(/[:.]/g, '-');
const safeName = (value, fallback = 'Untitled') => {
  let name = String(value || fallback).trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, ' ')
    .replace(/[. ]+$/g, '')
    .replace(/\s+/g, ' ')
    .slice(0, 100);
  if (!name || /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i.test(name)) name = fallback;
  return name;
};
const toPosix = value => String(value || '').split(path.sep).join('/').replace(/\\/g, '/');
const hashPath = relativePath => crypto.createHash('sha256').update(toPosix(relativePath).toLowerCase()).digest('hex');

async function readPreferences() {
  try {
    const saved = JSON.parse(await fs.promises.readFile(configFile(), 'utf8'));
    preferences = { ...DEFAULT_PREFERENCES, ...saved };
  } catch (_) {
    preferences = { ...DEFAULT_PREFERENCES };
  }
}
async function writePreferences() {
  await fs.promises.mkdir(path.dirname(configFile()), { recursive: true });
  const temp = `${configFile()}.tmp`;
  await fs.promises.writeFile(temp, JSON.stringify(preferences, null, 2), 'utf8');
  await fs.promises.rename(temp, configFile());
}

function getLibraryRoot() {
  if (preferences.libraryRoot) return path.resolve(preferences.libraryRoot);
  return path.join(app.getPath('documents'), 'My Herald');
}
async function ensureLibrary() {
  const root = getLibraryRoot();
  await fs.promises.mkdir(root, { recursive: true });
  for (const folder of [
    'Projects',
    'Independent Writing/Poetry',
    'Independent Writing/Short Stories',
    'Independent Writing/Fragments',
    'Independent Writing/Journal',
    'Research & Notes'
  ]) await fs.promises.mkdir(path.join(root, folder), { recursive: true });
  const internal = path.join(root, STORE_DIR);
  for (const folder of [META_DIR, HISTORY_DIR, TRASH_DIR]) {
    await fs.promises.mkdir(path.join(internal, folder), { recursive: true });
  }
  const dataReadme = path.join(internal, 'README.txt');
  if (!fs.existsSync(dataReadme)) {
    await fs.promises.writeFile(dataReadme, 'My Herald Data\r\n===============\r\nThis folder is managed by My Herald. It contains editor metadata, autosave recovery drafts, version snapshots, and Trash records. Do not rename or delete it while using My Herald. The actual manuscripts remain normal .docx files in the visible project folders. Keeping this folder alongside the manuscripts lets a mirrored Google Drive library synchronize the recovery and history data too.\r\n', 'utf8');
  }
  return root;
}
function resolveInLibrary(relativePath = '') {
  const root = getLibraryRoot();
  const clean = toPosix(relativePath).replace(/^\/+/, '');
  const absolute = path.resolve(root, clean);
  if (absolute !== root && !absolute.startsWith(root + path.sep)) {
    throw new Error('That path is outside your My Herald library.');
  }
  return absolute;
}
function relativeMetaPath(relativePath) {
  const key = hashPath(relativePath);
  return path.join(getLibraryRoot(), STORE_DIR, META_DIR, `${key}.json`);
}
async function readMeta(relativePath) {
  try { return JSON.parse(await fs.promises.readFile(relativeMetaPath(relativePath), 'utf8')); }
  catch (_) { return null; }
}
async function writeMeta(relativePath, payload) {
  const target = relativeMetaPath(relativePath);
  await fs.promises.mkdir(path.dirname(target), { recursive: true });
  const temp = `${target}.${process.pid}.${crypto.randomUUID()}.tmp`;
  try {
    await fs.promises.writeFile(temp, JSON.stringify(payload, null, 2), 'utf8');
    await fs.promises.rename(temp, target);
  } catch (error) {
    await fs.promises.rm(temp, { force: true }).catch(() => {});
    throw error;
  }
}
async function removeMeta(relativePath) {
  await fs.promises.rm(relativeMetaPath(relativePath), { force: true });
}
function pageOptions(title, font) {
  const pageSizes = {
    A4: { width: 11906, height: 16838 },
    Letter: { width: 12240, height: 15840 },
    A5: { width: 8391, height: 11906 }
  };
  const selectedSize = pageSizes[preferences.pageSize] || pageSizes.A4;
  const pageSize = preferences.orientation === 'landscape'
    ? { width: selectedSize.height, height: selectedSize.width }
    : selectedSize;
  return {
    pageSize,
    margins: preferences.margins === 'wide'
      ? { top: 1700, right: 1500, bottom: 1700, left: 1500, header: 720, footer: 720 }
      : { top: 1417, right: 1134, bottom: 1417, left: 1134, header: 720, footer: 720 },
    title: title || 'Untitled writing',
    creator: 'My Herald',
    lastModifiedBy: 'My Herald',
    font: font || preferences.defaultFont || 'Segoe Script',
    fontSize: Math.round((preferences.fontSize || 12) * 2),
    footer: true,
    pageNumber: true,
    footerHTMLString: '<p style="font-family: Georgia, serif; font-size: 8pt; color: #806c52;">My Herald</p>',
    decodeUnicode: true,
    lang: 'en-US'
  };
}
function htmlDocumentFragment(html, font, lineSpacing) {
  const safeFont = String(font || preferences.defaultFont || 'Segoe Script').replace(/[<>"']/g, '');
  const spacing = Number(lineSpacing || preferences.lineSpacing || 1.55);
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    body{font-family:'${safeFont}','Segoe Script','Monotype Corsiva',Georgia,cursive;font-size:${preferences.fontSize || 12}pt;line-height:${spacing};color:#33261d}
    p{margin:0 0 8pt}h1,h2,h3{font-family:'Cormorant Garamond',Georgia,serif;line-height:1.15;color:#4b3422}
    h1{font-size:26pt}h2{font-size:20pt}h3{font-size:16pt}
    blockquote{margin:10pt 24pt;border-left:2px solid #a7834f;padding-left:12pt;color:#745c43}
    table{border-collapse:collapse;width:100%}td,th{border:1px solid #b9aa8d;padding:5pt}
    img{max-width:100%;height:auto}.page-break{page-break-after:always;break-after:page}
  </style></head><body>${html || '<p></p>'}</body></html>`;
}
async function makeDocx(html, title, font, lineSpacing) {
  const wrapped = htmlDocumentFragment(html, font, lineSpacing);
  const result = await HTMLtoDOCX(wrapped, null, pageOptions(title, font), '<p style="font-family: Georgia, serif; font-size: 8pt; color: #806c52;">My Herald</p>');
  return Buffer.isBuffer(result) ? result : Buffer.from(await result.arrayBuffer());
}
async function writeAtomic(filePath, bytes) {
  await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
  const temp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await fs.promises.writeFile(temp, bytes);
  await fs.promises.rename(temp, filePath);
}
async function snapshotExisting(relativePath, meta, force = false) {
  const absolute = resolveInLibrary(relativePath);
  try {
    const stat = await fs.promises.stat(absolute);
    const recentSnapshot = meta?.lastSnapshotAt && Date.now() - new Date(meta.lastSnapshotAt).getTime() < 5 * 60 * 1000;
    if (recentSnapshot && !force) return meta.lastSnapshotAt;
    const id = hashPath(relativePath);
    const historyFolder = path.join(getLibraryRoot(), STORE_DIR, HISTORY_DIR, id);
    await fs.promises.mkdir(historyFolder, { recursive: true });
    const snapshotName = `${nowStamp()}-${path.basename(relativePath)}`;
    await fs.promises.copyFile(absolute, path.join(historyFolder, snapshotName));
    const snapshotMeta = meta ? {
      ...meta,
      tiptapJson: meta.savedTiptapJson || meta.tiptapJson || null,
      html: meta.savedHtml || meta.html || '<p></p>',
      savedTiptapJson: meta.savedTiptapJson || meta.tiptapJson || null,
      savedHtml: meta.savedHtml || meta.html || '<p></p>'
    } : null;
    if (snapshotMeta) await fs.promises.writeFile(path.join(historyFolder, `${snapshotName}.json`), JSON.stringify(snapshotMeta, null, 2), 'utf8');
    const entries = (await fs.promises.readdir(historyFolder)).filter(n => n.endsWith('.docx')).sort().reverse();
    for (const stale of entries.slice(25)) {
      await fs.promises.rm(path.join(historyFolder, stale), { force: true });
      await fs.promises.rm(path.join(historyFolder, `${stale}.json`), { force: true });
    }
    return new Date().toISOString();
  } catch (_) { return meta?.lastSnapshotAt || null; }
}
async function listSnapshots(relativePath) {
  const folder = path.join(getLibraryRoot(), STORE_DIR, HISTORY_DIR, hashPath(relativePath));
  try {
    return (await fs.promises.readdir(folder)).filter(n => n.endsWith('.docx')).sort().reverse().map(name => ({
      name,
      label: name.replace(/^[0-9TZ-]+-/, '').replace(/\.docx$/, '').replace(/[-T]/g, ' '),
      created: name.split('-').slice(0, 3).join('-')
    }));
  } catch (_) { return []; }
}
async function scanDirectory(relativePath = '') {
  const directory = resolveInLibrary(relativePath);
  let items = [];
  try { items = await fs.promises.readdir(directory, { withFileTypes: true }); }
  catch (_) { return []; }
  const output = [];
  for (const item of items) {
    if (item.name.startsWith('.') || item.name === STORE_DIR || item.name.endsWith('.myherald.json') || item.name === 'Thumbs.db') continue;
    const childRel = [relativePath, item.name].filter(Boolean).join('/');
    const absolute = path.join(directory, item.name);
    if (item.isDirectory()) {
      const children = await scanDirectory(childRel);
      const folderMeta = await readMeta(`folder:${childRel}`);
      output.push({
        name: item.name,
        relativePath: childRel,
        kind: 'folder',
        folderType: folderMeta?.folderType || 'folder',
        description: folderMeta?.description || '',
        children,
        itemCount: countTree(children)
      });
    } else if (item.isFile() && item.name.toLowerCase().endsWith('.docx')) {
      const meta = await readMeta(childRel);
      const stat = await fs.promises.stat(absolute).catch(() => null);
      output.push({
        name: meta?.title || item.name.replace(/\.docx$/i, ''),
        fileName: item.name,
        relativePath: childRel,
        kind: 'document',
        docType: meta?.docType || 'Manuscript',
        updatedAt: meta?.updatedAt || stat?.mtime.toISOString() || null,
        wordCount: meta?.wordCount || 0,
        starred: Boolean(meta?.starred)
      });
    }
  }
  output.sort((a, b) => a.kind === b.kind ? a.name.localeCompare(b.name) : (a.kind === 'folder' ? -1 : 1));
  return output;
}
function countTree(nodes) { return (nodes || []).reduce((sum, item) => sum + (item.kind === 'document' ? 1 : countTree(item.children || [])), 0); }
async function remapMetadata(oldRelative, newRelative) {
  // The filesystem item has already been moved to newRelative. Read the new
  // physical tree, but move its sidecar keys from the old logical paths.
  if (oldRelative === newRelative) return;
  const newAbs = resolveInLibrary(newRelative);
  const stat = await fs.promises.stat(newAbs);
  if (stat.isDirectory()) {
    const children = await fs.promises.readdir(newAbs, { withFileTypes: true });
    const oldFolderMeta = await readMeta(`folder:${oldRelative}`);
    if (oldFolderMeta) {
      await writeMeta(`folder:${newRelative}`, oldFolderMeta);
      await removeMeta(`folder:${oldRelative}`);
    }
    for (const child of children) {
      if (child.name.startsWith('.')) continue;
      await remapMetadata(`${oldRelative}/${child.name}`, `${newRelative}/${child.name}`);
    }
  } else if (oldRelative.toLowerCase().endsWith('.docx')) {
    const meta = await readMeta(oldRelative);
    if (meta) {
      await writeMeta(newRelative, meta);
      await removeMeta(oldRelative);
    }
    const oldHistory = path.join(getLibraryRoot(), STORE_DIR, HISTORY_DIR, hashPath(oldRelative));
    const newHistory = path.join(getLibraryRoot(), STORE_DIR, HISTORY_DIR, hashPath(newRelative));
    if (fs.existsSync(oldHistory) && !fs.existsSync(newHistory)) {
      await fs.promises.mkdir(path.dirname(newHistory), { recursive: true });
      await fs.promises.rename(oldHistory, newHistory);
    }
  }
}
async function getDiscordClient() {
  return Boolean(rpcReady && rpcClient && rpcClient.user);
}
function getDiscordStatusSnapshot() {
  return { ...discordStatus, configured: Boolean(preferences.discordClientId) };
}
function publishDiscordStatus(state, message) {
  discordStatus = { state, message, configured: Boolean(preferences.discordClientId) };
  try {
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
      mainWindow.webContents.send('herald:discord-status-changed', getDiscordStatusSnapshot());
    }
  } catch (_) {}
}
function scheduleDiscordReconnect(generation) {
  if (discordReconnectTimer) clearTimeout(discordReconnectTimer);
  if (!preferences.discordClientId) return;
  discordReconnectTimer = setTimeout(() => {
    if (generation === discordConnectGeneration && preferences.discordClientId) void connectDiscord();
  }, 15000);
}
async function connectDiscord() {
  const generation = ++discordConnectGeneration;
  if (discordReconnectTimer) {
    clearTimeout(discordReconnectTimer);
    discordReconnectTimer = null;
  }

  const previousClient = rpcClient;
  rpcClient = null;
  rpcReady = false;
  if (previousClient && typeof previousClient.destroy === 'function') {
    try { await previousClient.destroy(); } catch (_) {}
  }

  if (!preferences.discordClientId) {
    publishDiscordStatus('not-configured', 'Add your Discord Application ID in Settings.');
    return;
  }

  publishDiscordStatus('connecting', 'Connecting to the Discord desktop app…');
  let client = null;
  const isCurrent = () => generation === discordConnectGeneration;
  const handleDisconnect = error => {
    if (!isCurrent()) return;
    if (rpcClient === client) rpcClient = null;
    rpcReady = false;
    const reason = error && error.message ? 'Discord connection lost: ' + error.message : 'Discord desktop disconnected.';
    publishDiscordStatus('offline', reason);
    scheduleDiscordReconnect(generation);
  };

  try {
    const { Client } = require('@xhayper/discord-rpc');
    if (typeof Client !== 'function') throw new TypeError('The Discord Rich Presence Client export is missing.');
    client = new Client({ clientId: String(preferences.discordClientId).trim() });

    client.once('ready', async () => {
      if (!isCurrent()) {
        try { await client.destroy(); } catch (_) {}
        return;
      }
      rpcClient = client;
      rpcReady = true;
      publishDiscordStatus('connected', 'Connected to Discord. Your current writing will appear as your activity.');
      await applyPresence(latestPresence);
    });

    client.on('disconnected', () => handleDisconnect(new Error('Discord desktop closed the Rich Presence connection.')));
    client.on('error', handleDisconnect);
    client.on('debug', message => console.debug('[My Herald · Discord]', message));
    Promise.resolve(client.login()).catch(handleDisconnect);
  } catch (error) {
    handleDisconnect(error);
  }
}
async function applyPresence(payload = {}) {
  latestPresence = payload;
  if (!(await getDiscordClient())) return false;

  try {
    const discordUser = rpcClient.user;
    if (!payload.active) {
      await discordUser.clearActivity();
      discordSessionKey = null;
      discordSessionStartedAt = null;
      publishDiscordStatus('connected', 'Connected to Discord. Open a manuscript to share your writing activity.');
      return true;
    }

    const sessionKey = String(payload.relativePath || String(payload.project || '') + '/' + String(payload.title || ''));
    if (sessionKey !== discordSessionKey) {
      discordSessionKey = sessionKey;
      discordSessionStartedAt = Date.now();
    }

    const activity = createWritingActivity(payload, discordSessionStartedAt || Date.now(), preferences.discordAssetKey ?? 'herald');
    try {
      await discordUser.setActivity(activity);
      publishDiscordStatus('connected', 'Sharing "' + String(payload.title || 'Untitled writing').slice(0, 60) + '" with Discord.');
    } catch (assetError) {
      if (!activity.largeImageKey) throw assetError;
      const textOnlyActivity = { ...activity };
      delete textOnlyActivity.largeImageKey;
      delete textOnlyActivity.largeImageText;
      await discordUser.setActivity(textOnlyActivity);
      publishDiscordStatus('connected-warning', 'Writing details are shared, but Discord did not accept the "' + activity.largeImageKey + '" art key. Check it in Settings.');
    }
    return true;
  } catch (error) {
    console.warn('Discord activity update failed:', error.message);
    publishDiscordStatus('offline', 'Discord could not update the activity: ' + error.message);
    return false;
  }
}
function createWindow() {
  mainWindow = new BrowserWindow({
    show: false,
    autoHideMenuBar: true,
    width: 1560,
    height: 1000,
    minWidth: 720,
    minHeight: 480,
    backgroundColor: '#191d1a',
    title: 'My Herald',
    icon: app.isPackaged ? path.join(app.getAppPath(), 'dist', 'my-herald.ico') : path.join(__dirname, '..', 'assets', 'my-herald.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  // Open as a full working window, but retain the normal Windows title bar and controls.
  // Waiting for ready-to-show prevents a white flash before the Scriptorium appears.
  mainWindow.setMenuBarVisibility(false);
  mainWindow.once('ready-to-show', () => {
    if (!mainWindow) return;
    mainWindow.maximize();
    mainWindow.show();
  });
  const loadPromise = app.isPackaged
    ? mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
    : mainWindow.loadURL('http://127.0.0.1:5173');
  loadPromise.catch(error => {
    console.error('My Herald could not load its writing room:', error);
    if (mainWindow) mainWindow.show();
  });
  mainWindow.on('enter-full-screen', () => mainWindow?.webContents.send('herald:fullscreen-changed', true));
  mainWindow.on('leave-full-screen', () => mainWindow?.webContents.send('herald:fullscreen-changed', false));
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') {
      event.preventDefault();
      mainWindow?.setFullScreen(!mainWindow.isFullScreen());
    } else if (input.key === 'Escape' && mainWindow?.isFullScreen()) {
      event.preventDefault();
      mainWindow.setFullScreen(false);
    }
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.on('close', event => {
    if (allowWindowClose) return;
    event.preventDefault();
    if (closeFlushRequested) return;
    closeFlushRequested = true;
    try {
      if (mainWindow && !mainWindow.webContents.isDestroyed()) {
        mainWindow.webContents.send('herald:flush-before-close');
      } else {
        allowWindowClose = true;
        mainWindow?.destroy();
        return;
      }
    } catch (error) {
      console.error('Could not request the final manuscript save:', error);
    }
    // Autosave drafts are written while typing. This is only a last-resort
    // release in case the renderer has stopped responding during shutdown.
    closeFlushTimeout = setTimeout(() => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      console.error('The writing room did not acknowledge shutdown; closing after the recovery window.');
      allowWindowClose = true;
      mainWindow.destroy();
    }, 9000);
    closeFlushTimeout.unref();
  });
  mainWindow.on('closed', () => {
    if (closeFlushTimeout) clearTimeout(closeFlushTimeout);
    closeFlushTimeout = null;
    mainWindow = null;
    allowWindowClose = false;
    closeFlushRequested = false;
  });
  mainWindow.on('unresponsive', () => console.warn('My Herald renderer is temporarily unresponsive.'));
}

ipcMain.handle('herald:close-confirmed', async () => {
  if (closeFlushTimeout) clearTimeout(closeFlushTimeout);
  closeFlushTimeout = null;
  allowWindowClose = true;
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.close();
  return true;
});
ipcMain.handle('herald:get-fullscreen', async () => Boolean(mainWindow?.isFullScreen()));
ipcMain.handle('herald:toggle-fullscreen', async () => {
  if (!mainWindow) return false;
  const next = !mainWindow.isFullScreen();
  mainWindow.setFullScreen(next);
  return next;
});
ipcMain.handle('herald:get-app-version', async () => app.getVersion());
ipcMain.handle('herald:get-startup', async () => {
  const root = await ensureLibrary();
  const tree = await scanDirectory('');
  return { libraryRoot: root, tree, preferences };
});
ipcMain.handle('herald:choose-library', async () => {
  const result = await dialog.showOpenDialog(mainWindow, { title: 'Choose your My Herald library folder', properties: ['openDirectory', 'createDirectory'] });
  if (result.canceled || !result.filePaths[0]) return null;
  preferences.libraryRoot = result.filePaths[0];
  await writePreferences();
  const root = await ensureLibrary();
  return { libraryRoot: root, tree: await scanDirectory('') };
});
ipcMain.handle('herald:open-library', async () => shell.openPath(getLibraryRoot()));
ipcMain.handle('herald:reveal-item', async (_event, relativePath) => {
  const target = resolveInLibrary(relativePath);
  shell.showItemInFolder(target);
  return true;
});
ipcMain.handle('herald:create-folder', async (_event, payload = {}) => {
  const parent = String(payload.parentRelative || '');
  const name = safeName(payload.name, payload.folderType === 'project' ? 'New Project' : 'New Folder');
  const relativePath = [parent, name].filter(Boolean).join('/');
  const absolute = resolveInLibrary(relativePath);
  await fs.promises.mkdir(absolute, { recursive: false });
  await writeMeta(`folder:${relativePath}`, { folderType: payload.folderType || 'folder', description: payload.description || '', createdAt: new Date().toISOString() });
  return { relativePath, tree: await scanDirectory('') };
});
ipcMain.handle('herald:create-document', async (_event, payload = {}) => {
  const parent = String(payload.parentRelative || '');
  const title = safeName(payload.title, 'New Chapter').replace(/\.docx$/i, '');
  let filename = `${title}.docx`;
  let counter = 2;
  while (fs.existsSync(resolveInLibrary([parent, filename].filter(Boolean).join('/')))) filename = `${title} (${counter++}).docx`;
  const relativePath = [parent, filename].filter(Boolean).join('/');
  const html = '<p></p>';
  const buffer = await makeDocx(html, title, payload.font || preferences.defaultFont, preferences.lineSpacing);
  await writeAtomic(resolveInLibrary(relativePath), buffer);
  const meta = {
    title,
    docType: payload.docType || 'Manuscript',
    tiptapJson: null,
    html,
    savedTiptapJson: null,
    savedHtml: html,
    starred: false,
    wordCount: 0,
    pageCount: 1,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    savedFileMtimeMs: (await fs.promises.stat(resolveInLibrary(relativePath))).mtimeMs,
    revision: 1,
    lastSnapshotAt: null
  };
  await writeMeta(relativePath, meta);
  return { relativePath, document: meta, tree: await scanDirectory('') };
});
ipcMain.handle('herald:read-document', async (_event, relativePath) => {
  const absolute = resolveInLibrary(relativePath);
  if (!relativePath.toLowerCase().endsWith('.docx')) throw new Error('Only DOCX documents can be opened in the manuscript editor.');
  const [meta, stat, buffer] = await Promise.all([
    readMeta(relativePath), fs.promises.stat(absolute), fs.promises.readFile(absolute)
  ]);
  const externallyChanged = Boolean(meta?.savedFileMtimeMs && stat.mtimeMs > meta.savedFileMtimeMs + 1500);
  if (externallyChanged || !meta?.tiptapJson) {
    const result = await mammoth.convertToHtml({ buffer });
    return {
      relativePath,
      externalChange: externallyChanged,
      title: meta?.title || path.basename(relativePath, '.docx'),
      docType: meta?.docType || 'Manuscript',
      html: result.value || '<p></p>',
      tiptapJson: null,
      meta: meta || {}
    };
  }
  return { relativePath, title: meta.title, docType: meta.docType, html: meta.html, tiptapJson: meta.tiptapJson, meta, externalChange: false };
});
ipcMain.handle('herald:autosave-draft', async (_event, payload = {}) => {
  const relativePath = String(payload.relativePath || '');
  resolveInLibrary(relativePath);
  if (!relativePath.toLowerCase().endsWith('.docx')) throw new Error('The manuscript must be a DOCX file.');
  const previous = await readMeta(relativePath);
  const meta = {
    ...(previous || {}),
    title: safeName(payload.title, path.basename(relativePath, '.docx')),
    docType: payload.docType || previous?.docType || 'Manuscript',
    tiptapJson: payload.tiptapJson || null,
    html: String(payload.html || '<p></p>'),
    font: String(payload.font || preferences.defaultFont || 'Segoe Script'),
    lineSpacing: Number(payload.lineSpacing || preferences.lineSpacing || 1.55),
    starred: Boolean(payload.starred ?? previous?.starred),
    wordCount: Math.max(0, Number(payload.wordCount || 0)),
    pageCount: Math.max(1, Number(payload.pageCount || previous?.pageCount || 1)),
    draftSavedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    revision: previous?.revision || 1
  };
  await writeMeta(relativePath, meta);
  return { ok: true, draftSavedAt: meta.draftSavedAt };
});
ipcMain.handle('herald:save-document', async (_event, payload = {}) => {
  const relativePath = String(payload.relativePath || '');
  const absolute = resolveInLibrary(relativePath);
  if (!relativePath.toLowerCase().endsWith('.docx')) throw new Error('The manuscript must be a DOCX file.');
  const previous = await readMeta(relativePath);
  const snapshotAt = await snapshotExisting(relativePath, previous);
  const title = safeName(payload.title, path.basename(relativePath, '.docx'));
  const html = String(payload.html || '<p></p>');
  const font = String(payload.font || preferences.defaultFont || 'Segoe Script');
  const lineSpacing = Number(payload.lineSpacing || preferences.lineSpacing || 1.55);
  const buffer = await makeDocx(html, title, font, lineSpacing);
  await writeAtomic(absolute, buffer);
  const stat = await fs.promises.stat(absolute);
  const meta = {
    ...(previous || {}),
    title,
    docType: payload.docType || previous?.docType || 'Manuscript',
    tiptapJson: payload.tiptapJson || null,
    html,
    savedTiptapJson: payload.tiptapJson || null,
    savedHtml: html,
    draftSavedAt: new Date().toISOString(),
    font,
    lineSpacing,
    starred: Boolean(payload.starred ?? previous?.starred),
    wordCount: Math.max(0, Number(payload.wordCount || 0)),
    pageCount: Math.max(1, Number(payload.pageCount || previous?.pageCount || 1)),
    updatedAt: new Date().toISOString(),
    savedFileMtimeMs: stat.mtimeMs,
    revision: (previous?.revision || 0) + 1,
    lastSnapshotAt: snapshotAt
  };
  await writeMeta(relativePath, meta);
  return { ok: true, updatedAt: meta.updatedAt, revision: meta.revision, tree: await scanDirectory('') };
});
ipcMain.handle('herald:rename-item', async (_event, payload = {}) => {
  const oldRel = String(payload.relativePath || '');
  const oldAbs = resolveInLibrary(oldRel);
  const newName = safeName(payload.newName, path.basename(oldRel)).replace(oldRel.toLowerCase().endsWith('.docx') ? /\.docx$/i : /$^/, '');
  const isDoc = oldRel.toLowerCase().endsWith('.docx');
  const newFilename = isDoc ? `${newName}.docx` : newName;
  const parent = path.posix.dirname(toPosix(oldRel));
  const newRel = parent === '.' ? newFilename : `${parent}/${newFilename}`;
  const newAbs = resolveInLibrary(newRel);
  if (fs.existsSync(newAbs)) throw new Error('An item with that name already exists.');
  await fs.promises.rename(oldAbs, newAbs);
  await remapMetadata(oldRel, newRel);
  if (isDoc) {
    const meta = await readMeta(newRel);
    if (meta) { meta.title = newName; await writeMeta(newRel, meta); }
  }
  return { relativePath: newRel, tree: await scanDirectory('') };
});
ipcMain.handle('herald:move-item', async (_event, payload = {}) => {
  const oldRel = String(payload.relativePath || '');
  const destRel = String(payload.destinationRelative || '');
  const oldAbs = resolveInLibrary(oldRel);
  const destinationAbs = resolveInLibrary(destRel);
  const sourceStat = await fs.promises.stat(oldAbs);
  const destinationStat = await fs.promises.stat(destinationAbs).catch(() => null);
  if (!destinationStat?.isDirectory()) throw new Error('Choose an existing folder in your My Herald library.');
  const resolvedSource = path.resolve(oldAbs);
  const resolvedDestination = path.resolve(destinationAbs);
  if (sourceStat.isDirectory() && (resolvedDestination === resolvedSource || resolvedDestination.startsWith(resolvedSource + path.sep))) {
    throw new Error('A shelf cannot be moved into itself or one of its own descendants.');
  }
  const newRel = [destRel, path.posix.basename(toPosix(oldRel))].filter(Boolean).join('/');
  const newAbs = resolveInLibrary(newRel);
  if (path.resolve(newAbs) === resolvedSource) throw new Error('This item already rests on that shelf.');
  if (fs.existsSync(newAbs)) throw new Error('An item with that name already exists in the destination.');
  await fs.promises.mkdir(path.dirname(newAbs), { recursive: true });
  await fs.promises.rename(oldAbs, newAbs);
  await remapMetadata(oldRel, newRel);
  return { relativePath: newRel, tree: await scanDirectory('') };
});
ipcMain.handle('herald:trash-item', async (_event, relativePath) => {
  const absolute = resolveInLibrary(relativePath);
  const id = `${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const trashRoot = path.join(getLibraryRoot(), STORE_DIR, TRASH_DIR);
  const trashTarget = path.join(trashRoot, id);
  const dataFolder = path.join(trashRoot, `${id}.data`);
  const records = [];
  const documentPaths = [];

  async function collectSidecars(relative) {
    const physical = resolveInLibrary(relative);
    const stat = await fs.promises.stat(physical);
    if (stat.isDirectory()) {
      const key = `folder:${relative}`;
      const folderMeta = await readMeta(key);
      if (folderMeta) records.push({ key, meta: folderMeta });
      const children = await fs.promises.readdir(physical, { withFileTypes: true });
      for (const child of children) {
        if (child.name.startsWith('.')) continue;
        await collectSidecars(`${relative}/${child.name}`);
      }
    } else if (relative.toLowerCase().endsWith('.docx')) {
      const meta = await readMeta(relative);
      if (meta) records.push({ key: relative, meta });
      documentPaths.push(relative);
    }
  }

  await collectSidecars(relativePath);
  await fs.promises.rename(absolute, trashTarget);
  await fs.promises.mkdir(path.join(dataFolder, 'history'), { recursive: true });
  await fs.promises.writeFile(path.join(dataFolder, 'sidecars.json'), JSON.stringify(records, null, 2), 'utf8');
  for (const record of records) await removeMeta(record.key);
  for (const docPath of documentPaths) {
    const historySource = path.join(getLibraryRoot(), STORE_DIR, HISTORY_DIR, hashPath(docPath));
    const historyTarget = path.join(dataFolder, 'history', hashPath(docPath));
    if (fs.existsSync(historySource)) await fs.promises.rename(historySource, historyTarget);
  }

  const indexPath = path.join(trashRoot, 'index.json');
  let index = [];
  try { index = JSON.parse(await fs.promises.readFile(indexPath, 'utf8')); } catch (_) {}
  index.push({ id, originalRelative: relativePath, name: path.basename(relativePath), deletedAt: new Date().toISOString() });
  await fs.promises.writeFile(indexPath, JSON.stringify(index, null, 2));
  return { tree: await scanDirectory('') };
});
ipcMain.handle('herald:list-trash', async () => {
  const indexPath = path.join(getLibraryRoot(), STORE_DIR, TRASH_DIR, 'index.json');
  try { return JSON.parse(await fs.promises.readFile(indexPath, 'utf8')); } catch (_) { return []; }
});
ipcMain.handle('herald:restore-trash', async (_event, payload = {}) => {
  const indexPath = path.join(getLibraryRoot(), STORE_DIR, TRASH_DIR, 'index.json');
  let index = [];
  try { index = JSON.parse(await fs.promises.readFile(indexPath, 'utf8')); } catch (_) {}
  const item = index.find(entry => entry.id === payload.id);
  if (!item) throw new Error('That deleted item could not be found.');
  const targetRel = item.originalRelative;
  if (fs.existsSync(resolveInLibrary(targetRel))) {
    throw new Error('The original location is occupied. Rename or move the existing item before restoring this one.');
  }
  const trashRoot = path.join(getLibraryRoot(), STORE_DIR, TRASH_DIR);
  const trashTarget = path.join(trashRoot, item.id);
  const dataFolder = path.join(trashRoot, `${item.id}.data`);
  await fs.promises.mkdir(path.dirname(resolveInLibrary(targetRel)), { recursive: true });
  await fs.promises.rename(trashTarget, resolveInLibrary(targetRel));

  // Restore the exact app metadata and version history that travelled with
  // the trashed item. This prevents a later file reusing the same name from
  // inheriting the wrong manuscript state.
  try {
    const records = JSON.parse(await fs.promises.readFile(path.join(dataFolder, 'sidecars.json'), 'utf8'));
    for (const record of records) await writeMeta(record.key, record.meta);
  } catch (error) {
    console.warn('Some My Herald metadata could not be restored:', error.message);
  }
  const historyFolder = path.join(dataFolder, 'history');
  try {
    for (const child of await fs.promises.readdir(historyFolder, { withFileTypes: true })) {
      if (!child.isDirectory()) continue;
      const target = path.join(getLibraryRoot(), STORE_DIR, HISTORY_DIR, child.name);
      if (!fs.existsSync(target)) {
        await fs.promises.mkdir(path.dirname(target), { recursive: true });
        await fs.promises.rename(path.join(historyFolder, child.name), target);
      }
    }
  } catch (_) {}
  await fs.promises.rm(dataFolder, { recursive: true, force: true });
  index = index.filter(entry => entry.id !== item.id);
  await fs.promises.writeFile(indexPath, JSON.stringify(index, null, 2));
  return { relativePath: targetRel, tree: await scanDirectory('') };
});
ipcMain.handle('herald:purge-trash', async (_event, payload = {}) => {
  const id = String(payload.id || '');
  if (!/^\d+-[a-f0-9]+$/i.test(id)) throw new Error('That Lost & Found entry is not valid.');
  const trashRoot = path.join(getLibraryRoot(), STORE_DIR, TRASH_DIR);
  const indexPath = path.join(trashRoot, 'index.json');
  let index = [];
  try { index = JSON.parse(await fs.promises.readFile(indexPath, 'utf8')); } catch (_) {}
  const item = index.find(entry => entry.id === id);
  if (!item) throw new Error('That Lost & Found entry could not be found.');
  await fs.promises.rm(path.join(trashRoot, id), { recursive: true, force: true });
  await fs.promises.rm(path.join(trashRoot, `${id}.data`), { recursive: true, force: true });
  index = index.filter(entry => entry.id !== id);
  await fs.promises.writeFile(indexPath, JSON.stringify(index, null, 2), 'utf8');
  return { ok: true, items: index };
});
ipcMain.handle('herald:import-docx', async (_event, parentRelative = '') => {
  const result = await dialog.showOpenDialog(mainWindow, { title: 'Import a Word document', properties: ['openFile'], filters: [{ name: 'Word documents', extensions: ['docx'] }] });
  if (result.canceled || !result.filePaths[0]) return null;
  const source = result.filePaths[0];
  const base = safeName(path.basename(source, path.extname(source)), 'Imported writing');
  let filename = `${base}.docx`, i = 2;
  while (fs.existsSync(resolveInLibrary([parentRelative, filename].filter(Boolean).join('/')))) filename = `${base} (${i++}).docx`;
  const relativePath = [parentRelative, filename].filter(Boolean).join('/');
  await fs.promises.copyFile(source, resolveInLibrary(relativePath));
  const imported = await mammoth.convertToHtml({ path: source });
  const meta = {
    title: path.basename(filename, '.docx'), docType: 'Manuscript', tiptapJson: null,
    html: imported.value || '<p></p>', starred: false, wordCount: 0,
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    savedFileMtimeMs: (await fs.promises.stat(resolveInLibrary(relativePath))).mtimeMs,
    revision: 1, lastSnapshotAt: null
  };
  await writeMeta(relativePath, meta);
  return { relativePath, tree: await scanDirectory('') };
});
ipcMain.handle('herald:export-copy', async (_event, payload = {}) => {
  const source = resolveInLibrary(payload.relativePath);
  const name = path.basename(source);
  const result = await dialog.showSaveDialog(mainWindow, { title: 'Export a copy', defaultPath: name, filters: [{ name: 'Word document', extensions: ['docx'] }] });
  if (result.canceled || !result.filePath) return null;
  await fs.promises.copyFile(source, result.filePath);
  return result.filePath;
});
ipcMain.handle('herald:list-snapshots', async (_event, relativePath) => listSnapshots(relativePath));
ipcMain.handle('herald:restore-snapshot', async (_event, payload = {}) => {
  const folder = path.join(getLibraryRoot(), STORE_DIR, HISTORY_DIR, hashPath(payload.relativePath));
  const snapshot = path.join(folder, path.basename(String(payload.snapshotName || '')));
  if (!snapshot.startsWith(folder + path.sep) || !fs.existsSync(snapshot)) throw new Error('Snapshot not found.');
  const target = resolveInLibrary(payload.relativePath);
  if (fs.existsSync(target)) await snapshotExisting(payload.relativePath, await readMeta(payload.relativePath), true);
  await fs.promises.copyFile(snapshot, target);
  const sidecar = `${snapshot}.json`;
  if (fs.existsSync(sidecar)) {
    const meta = JSON.parse(await fs.promises.readFile(sidecar, 'utf8'));
    meta.savedFileMtimeMs = (await fs.promises.stat(target)).mtimeMs;
    meta.updatedAt = new Date().toISOString();
    await writeMeta(payload.relativePath, meta);
  }
  return { ok: true };
});
ipcMain.handle('herald:save-preferences', async (_event, updates = {}) => {
  preferences = { ...preferences, ...updates };
  await writePreferences();
  if (updates.discordClientId !== undefined) await connectDiscord();
  else if (updates.discordAssetKey !== undefined && latestPresence.active) await applyPresence(latestPresence);
  return preferences;
});
ipcMain.handle('herald:get-preferences', async () => preferences);
ipcMain.handle('herald:get-discord-status', async () => getDiscordStatusSnapshot());
ipcMain.handle('herald:reconnect-discord', async () => {
  await connectDiscord();
  return getDiscordStatusSnapshot();
});
ipcMain.handle('herald:discord-update', async (_event, payload) => applyPresence(payload));
ipcMain.handle('herald:choose-audio-files', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: "Bring music to Apollo's Stand",
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Audio', extensions: ['mp3', 'wav', 'm4a', 'aac', 'flac', 'ogg', 'opus'] }]
  });
  if (result.canceled) return [];
  return result.filePaths.map(file => ({ id: crypto.randomUUID(), name: path.basename(file), path: file, url: pathToFileURL(file).href }));
});
ipcMain.handle('herald:choose-reader-file', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Open a book or source in the Auditorium',
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Books and sources', extensions: ['pdf', 'epub', 'txt', 'md'] }]
  });
  if (result.canceled || !result.filePaths.length) return [];
  return result.filePaths.map(file => {
    approvedReaderPaths.add(path.resolve(file));
    return { path: file, url: pathToFileURL(file).href, name: path.basename(file), extension: path.extname(file).toLowerCase() };
  });
});
ipcMain.handle('herald:authorize-reader-file', async (_event, filePath) => {
  const resolved = path.resolve(String(filePath || ''));
  const saved = (preferences.auditoriumSources || []).some(item => path.resolve(String(item.path || '')) === resolved);
  if (!saved || !fs.existsSync(resolved)) throw new Error('This source is no longer available on this device. Please add it again.');
  approvedReaderPaths.add(resolved);
  return true;
});
ipcMain.handle('herald:read-source-bytes', async (_event, filePath) => {
  const resolved = path.resolve(String(filePath || ''));
  if (!approvedReaderPaths.has(resolved)) throw new Error('Choose a book from the Auditorium first.');
  const ext = path.extname(resolved).toLowerCase();
  if (!['.pdf', '.epub'].includes(ext)) throw new Error('Binary reading is only available for PDF and EPUB.');
  const stat = await fs.promises.stat(resolved);
  if (stat.size > 120 * 1024 * 1024) throw new Error('This book is larger than the 120 MB reading limit.');
  const bytes = await fs.promises.readFile(resolved);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
});
ipcMain.handle('herald:read-source-text', async (_event, filePath) => {
  const resolved = path.resolve(String(filePath || ''));
  if (!approvedReaderPaths.has(resolved)) throw new Error('Choose a source from the Auditorium first.');
  const ext = path.extname(resolved).toLowerCase();
  if (!['.txt', '.md'].includes(ext)) throw new Error('Only plain text and Markdown can be read as text.');
  const stat = await fs.promises.stat(resolved);
  if (stat.size > 8 * 1024 * 1024) throw new Error('This text source is larger than 8 MB.');
  return fs.promises.readFile(resolved, 'utf8');
});
ipcMain.handle('herald:choose-image', async () => {
  const result = await dialog.showOpenDialog(mainWindow, { title: 'Insert an image', properties: ['openFile'], filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp'] }] });
  if (result.canceled || !result.filePaths[0]) return null;
  const file = result.filePaths[0];
  const ext = path.extname(file).toLowerCase();
  const mime = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : ext === '.gif' ? 'image/gif' : ext === '.webp' ? 'image/webp' : 'image/png';
  const bytes = await fs.promises.readFile(file);
  return `data:${mime};base64,${bytes.toString('base64')}`;
});

app.whenReady().then(async () => {
  if (!hasSingleInstanceLock) return;
  await readPreferences();
  await ensureLibrary();
  await connectDiscord();
  createWindow();
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('before-quit', () => {
  if (closeFlushTimeout) clearTimeout(closeFlushTimeout);
  if (discordReconnectTimer) clearTimeout(discordReconnectTimer);
  for (const watcher of externalWatchers.values()) watcher.close();
  try { if (rpcClient?.destroy) rpcClient.destroy(); } catch (_) {}
});
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
