import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const [app, editor, apollo, auditorium, preload, main] = await Promise.all([
  read('src/App.jsx'),
  read('src/components/ManuscriptEditor.jsx'),
  read('src/components/ApolloStand.jsx'),
  read('src/components/Auditorium.jsx'),
  read('electron/preload.cjs'),
  read('electron/main.cjs')
]);

test('the six manuscript command menus are rendered', () => {
  for (const label of ['File', 'Edit', 'View', 'Insert', 'Format', 'Tools']) {
    assert.ok(editor.includes("label: '" + label + "'"), 'Missing ' + label + ' command menu');
  }
  assert.ok(editor.includes('className="editor-menubar"'), 'The command menu strip must be present');
});

test('shutdown flushes the latest payload and serializes recovery and Word writes', () => {
  assert.ok(app.includes("import { createSerialTaskQueue } from './utils/serialTaskQueue.js'"));
  assert.ok(app.includes('const persistenceQueue = useMemo(() => createSerialTaskQueue(), [])'));
  assert.ok(app.includes('savePayloadRef.current = savePayload'));
  assert.ok(app.includes('persistenceQueue.enqueue(async () =>'));
  assert.ok(app.includes('persistenceQueue.enqueue(() => window.herald.autosaveDraft(payload))'));
  assert.ok(app.includes('await persistenceQueue.whenIdle()'));
  assert.ok(app.includes('while (latestPayload.current && attempts < 4)'));
  assert.ok(main.includes('crypto.randomUUID()'), 'metadata writes need unique temporary files');
  assert.ok(main.includes('await fs.promises.rm(temp, { force: true })'), 'failed metadata writes must clean up their own temporary file');
});

test('the manuscript editor is protected by a visible error boundary', () => {
  const boundary = app.indexOf('<EditorErrorBoundary');
  const editorNode = app.indexOf('<ManuscriptEditor', boundary);
  const close = app.indexOf('</EditorErrorBoundary>', editorNode);
  assert.ok(boundary >= 0 && editorNode > boundary && close > editorNode, 'The editor route must be wrapped in EditorErrorBoundary');
});

test('all renderer bridge calls are exposed and have matching IPC handlers', () => {
  const renderer = [app, editor, apollo, auditorium].join('\n');
  const used = new Set([...renderer.matchAll(/window\.herald\.([A-Za-z_$][\w$]*)/g)].map(match => match[1]));
  const exposed = new Set([...preload.matchAll(/^\s{2}([A-Za-z_$][\w$]*):/gm)].map(match => match[1]));
  const missingBridge = [...used].filter(name => !exposed.has(name));
  assert.deepEqual(missingBridge, [], 'Missing preload methods: ' + missingBridge.join(', '));

  const invoked = new Set([...preload.matchAll(/ipcRenderer\.invoke\('herald:([^']+)'/g)].map(match => match[1]));
  const handled = new Set([...main.matchAll(/ipcMain\.handle\('herald:([^']+)'/g)].map(match => match[1]));
  const missingHandlers = [...invoked].filter(channel => !handled.has(channel));
  assert.deepEqual(missingHandlers, [], 'Missing Electron handlers: ' + missingHandlers.join(', '));
});

test('Discord status and reconnect APIs are exposed and handled end-to-end', () => {
  for (const name of ['getDiscordStatus', 'onDiscordStatusChanged', 'reconnectDiscord']) {
    assert.ok(preload.includes(name), 'Missing Discord preload method: ' + name);
    assert.ok(app.includes('window.herald.' + name), 'Renderer does not use Discord API: ' + name);
  }
  for (const channel of ['get-discord-status', 'reconnect-discord']) {
    assert.ok(main.includes("ipcMain.handle('herald:" + channel + "'"), 'Missing Discord IPC handler: ' + channel);
  }
  assert.ok(main.includes('createWritingActivity('), 'Main process must build a live writing activity.');
});

test('Discord uses the stable CJS client API and handles ready/disconnect lifecycle', () => {
  assert.ok(main.includes("require('@xhayper/discord-rpc')"));
  assert.ok(main.includes('discordUser.setActivity(activity)'));
  assert.ok(main.includes('discordUser.clearActivity()'));
  assert.ok(main.includes("client.once('ready'"));
  assert.ok(main.includes("client.on('disconnected'"));
  assert.ok(!main.includes("import('@discordjs/rpc')"));
});
