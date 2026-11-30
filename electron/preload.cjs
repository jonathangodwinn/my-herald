const { contextBridge, ipcRenderer } = require('electron');

// Narrow, explicit API surface. The renderer never receives Node or filesystem access.
contextBridge.exposeInMainWorld('herald', {
  getStartup: () => ipcRenderer.invoke('herald:get-startup'),
  getAppVersion: () => ipcRenderer.invoke('herald:get-app-version'),
  chooseLibrary: () => ipcRenderer.invoke('herald:choose-library'),
  openLibrary: () => ipcRenderer.invoke('herald:open-library'),
  revealItem: (relativePath) => ipcRenderer.invoke('herald:reveal-item', relativePath),
  createFolder: (payload) => ipcRenderer.invoke('herald:create-folder', payload),
  createDocument: (payload) => ipcRenderer.invoke('herald:create-document', payload),
  readDocument: (relativePath) => ipcRenderer.invoke('herald:read-document', relativePath),
  saveDocument: (payload) => ipcRenderer.invoke('herald:save-document', payload),
  autosaveDraft: (payload) => ipcRenderer.invoke('herald:autosave-draft', payload),
  renameItem: (payload) => ipcRenderer.invoke('herald:rename-item', payload),
  moveItem: (payload) => ipcRenderer.invoke('herald:move-item', payload),
  trashItem: (relativePath) => ipcRenderer.invoke('herald:trash-item', relativePath),
  listTrash: () => ipcRenderer.invoke('herald:list-trash'),
  restoreTrash: (payload) => ipcRenderer.invoke('herald:restore-trash', payload),
  purgeTrash: (payload) => ipcRenderer.invoke('herald:purge-trash', payload),
  getFullscreen: () => ipcRenderer.invoke('herald:get-fullscreen'),
  toggleFullscreen: () => ipcRenderer.invoke('herald:toggle-fullscreen'),
  onFullscreenChanged: (callback) => {
    const listener = (_event, value) => callback(Boolean(value));
    ipcRenderer.on('herald:fullscreen-changed', listener);
    return () => ipcRenderer.removeListener('herald:fullscreen-changed', listener);
  },
  importDocx: (parentRelative) => ipcRenderer.invoke('herald:import-docx', parentRelative),
  exportCopy: (payload) => ipcRenderer.invoke('herald:export-copy', payload),
  listSnapshots: (relativePath) => ipcRenderer.invoke('herald:list-snapshots', relativePath),
  restoreSnapshot: (payload) => ipcRenderer.invoke('herald:restore-snapshot', payload),
  savePreferences: (payload) => ipcRenderer.invoke('herald:save-preferences', payload),
  getPreferences: () => ipcRenderer.invoke('herald:get-preferences'),
  discordUpdate: (payload) => ipcRenderer.invoke('herald:discord-update', payload),
  getDiscordStatus: () => ipcRenderer.invoke('herald:get-discord-status'),
  reconnectDiscord: () => ipcRenderer.invoke('herald:reconnect-discord'),
  onDiscordStatusChanged: (callback) => {
    const listener = (_event, status) => callback(status);
    ipcRenderer.on('herald:discord-status-changed', listener);
    return () => ipcRenderer.removeListener('herald:discord-status-changed', listener);
  },
  chooseImage: () => ipcRenderer.invoke('herald:choose-image'),
  chooseAudioFiles: () => ipcRenderer.invoke('herald:choose-audio-files'),
  chooseReaderFile: () => ipcRenderer.invoke('herald:choose-reader-file'),
  readSourceText: (filePath) => ipcRenderer.invoke('herald:read-source-text', filePath),
  readSourceBytes: (filePath) => ipcRenderer.invoke('herald:read-source-bytes', filePath),
  authorizeReaderFile: (filePath) => ipcRenderer.invoke('herald:authorize-reader-file', filePath),
  confirmClose: () => ipcRenderer.invoke('herald:close-confirmed'),
  onCloseRequested: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('herald:flush-before-close', listener);
    return () => ipcRenderer.removeListener('herald:flush-before-close', listener);
  },
  onExternalChange: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('herald:external-change', listener);
    return () => ipcRenderer.removeListener('herald:external-change', listener);
  }
});
