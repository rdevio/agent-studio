import { app, BrowserWindow, dialog, ipcMain, Menu } from 'electron';
import fs from 'fs/promises';
import path from 'path';
import type { CanonicalAgent, StudioConfig, WorkspaceState } from '@shared/types';
import {
  attachDocFile,
  attachSkillPath,
  createOrUpdateSkill,
  deleteCanonicalAgent,
  ensureRepoLayout,
  importOpenCodeAgents,
  listCanonicalAgents,
  listDocs,
  listSkills,
  loadStudioConfig,
  saveCanonicalAgent,
  saveStudioConfig,
} from '@core/canonical';
import { getGitStatus, gitCommitAndPush, gitPull, initOrCloneRepo } from '@core/git';
import { expandHome } from '@core/paths';
import { previewAllPlatforms, syncAllPlatforms } from '@core/adapters/registry';

function getSettingsPath(): string {
  return path.join(app.getPath('userData'), 'studio-app-state.json');
}

async function readLastRepoPath(): Promise<string | null> {
  try {
    const raw = await fs.readFile(getSettingsPath(), 'utf8');
    const parsed = JSON.parse(raw) as { lastRepoPath?: string };
    return parsed.lastRepoPath ?? null;
  } catch {
    return null;
  }
}

async function writeLastRepoPath(repoPath: string): Promise<void> {
  await fs.mkdir(app.getPath('userData'), { recursive: true });
  await fs.writeFile(getSettingsPath(), JSON.stringify({ lastRepoPath: repoPath }), 'utf8');
}

async function buildWorkspaceState(repoPath: string): Promise<WorkspaceState> {
  const [git, config, agents, skills, docs] = await Promise.all([
    getGitStatus(repoPath),
    loadStudioConfig(repoPath),
    listCanonicalAgents(repoPath),
    listSkills(repoPath),
    listDocs(repoPath),
  ]);
  return { repoPath, git, config, agents, skills, docs };
}

function registerIpcHandlers(): void {
  ipcMain.handle('studio:getLastRepoPath', () => readLastRepoPath());

  ipcMain.handle('studio:pickFolder', async () => {
    const res = await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'] });
    return res.canceled ? null : res.filePaths[0];
  });

  ipcMain.handle('studio:pickFile', async () => {
    const res = await dialog.showOpenDialog({ properties: ['openFile'] });
    return res.canceled ? null : res.filePaths[0];
  });

  ipcMain.handle('studio:openRepo', async (_e, rawPath: string, remoteUrl?: string) => {
    const repoPath = path.resolve(expandHome(rawPath));
    await initOrCloneRepo(repoPath, remoteUrl);
    await ensureRepoLayout(repoPath);
    const config = await loadStudioConfig(repoPath);
    if (remoteUrl && !config.repoUrl) {
      config.repoUrl = remoteUrl;
      await saveStudioConfig(repoPath, config);
    }
    await writeLastRepoPath(repoPath);
    return buildWorkspaceState(repoPath);
  });

  ipcMain.handle('studio:saveConfig', async (_e, repoPath: string, config: StudioConfig) => {
    await saveStudioConfig(repoPath, config);
    return buildWorkspaceState(repoPath);
  });

  ipcMain.handle('studio:saveAgent', async (_e, repoPath: string, agent: CanonicalAgent) => {
    await saveCanonicalAgent(repoPath, agent);
    return buildWorkspaceState(repoPath);
  });

  ipcMain.handle('studio:deleteAgent', async (_e, repoPath: string, agentId: string) => {
    await deleteCanonicalAgent(repoPath, agentId);
    return buildWorkspaceState(repoPath);
  });

  ipcMain.handle('studio:attachSkillFolder', (_e, repoPath: string, sourceDir: string) =>
    attachSkillPath(repoPath, sourceDir),
  );

  ipcMain.handle(
    'studio:createSkill',
    (_e, repoPath: string, name: string, description: string, body: string) =>
      createOrUpdateSkill(repoPath, name, description, body),
  );

  ipcMain.handle('studio:attachDocFile', (_e, repoPath: string, sourceFile: string) =>
    attachDocFile(repoPath, sourceFile),
  );

  ipcMain.handle('studio:importOpenCode', async (_e, repoPath: string, openCodeDir: string) => {
    await importOpenCodeAgents(repoPath, expandHome(openCodeDir));
    return buildWorkspaceState(repoPath);
  });

  ipcMain.handle('studio:previewSync', async (_e, repoPath: string) => {
    const [config, agents] = await Promise.all([
      loadStudioConfig(repoPath),
      listCanonicalAgents(repoPath),
    ]);
    return previewAllPlatforms(repoPath, config, agents);
  });

  ipcMain.handle('studio:syncNow', async (_e, repoPath: string, commitMessage?: string) => {
    const [config, agents] = await Promise.all([
      loadStudioConfig(repoPath),
      listCanonicalAgents(repoPath),
    ]);
    const results = await syncAllPlatforms(repoPath, config, agents);
    let gitOutput: string | undefined;
    if (config.autoCommit) {
      const gitRes = await gitCommitAndPush(
        repoPath,
        commitMessage || 'chore(agent-studio): sync agents, skills, and docs',
        config.autoPush,
      );
      gitOutput = gitRes.output;
    }
    const state = await buildWorkspaceState(repoPath);
    return { results, gitOutput, state };
  });

  ipcMain.handle('studio:gitPull', async (_e, repoPath: string) => {
    const output = await gitPull(repoPath);
    const [config, agents] = await Promise.all([
      loadStudioConfig(repoPath),
      listCanonicalAgents(repoPath),
    ]);
    await syncAllPlatforms(repoPath, config, agents);
    const state = await buildWorkspaceState(repoPath);
    return { output, state };
  });
}

function resolveIconPath(): string {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'icon.png')
    : path.resolve(__dirname, '../../resources/icon.png');
}

function createWindow(): void {
  const iconPath = resolveIconPath();
  const win = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    title: 'Agent Studio',
    icon: iconPath,
    backgroundColor: '#020617',
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (process.env.ELECTRON_RENDERER_URL) {
    win.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    win.loadFile(path.join(__dirname, '../renderer/index.html'));
  }
}

app.setName('Agent Studio');
app.setAboutPanelOptions({
  applicationName: 'Agent Studio',
  applicationVersion: app.getVersion(),
});

function setupApplicationMenu(): void {
  const isMac = process.platform === 'darwin';
  const template: Electron.MenuItemConstructorOptions[] = [
    ...(isMac
      ? [
          {
            label: 'Agent Studio',
            submenu: [
              { role: 'about' as const },
              { type: 'separator' as const },
              { role: 'services' as const },
              { type: 'separator' as const },
              { role: 'hide' as const },
              { role: 'hideOthers' as const },
              { role: 'unhide' as const },
              { type: 'separator' as const },
              { role: 'quit' as const },
            ],
          },
        ]
      : []),
    { role: 'fileMenu' },
    { role: 'editMenu' },
    { role: 'viewMenu' },
    { role: 'windowMenu' },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.whenReady().then(() => {
  setupApplicationMenu();
  if (process.platform === 'darwin') {
    app.dock?.setIcon(resolveIconPath());
  }
  registerIpcHandlers();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
