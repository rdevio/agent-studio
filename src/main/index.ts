import { app, BrowserWindow, dialog, ipcMain, Menu } from 'electron';
import fs from 'fs/promises';
import path from 'path';
import type {
  AgentSpecification,
  AgentTeam,
  CanonicalAgent,
  StudioConfig,
  WorkspaceState,
} from '@shared/types';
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
import { analyzePlatformCompatibility } from '@core/adapters/compatibility';
import { AGENT_TEMPLATES } from '@core/templates/library';
import { TEAM_BLUEPRINTS } from '@core/teams/blueprints';
import { compileAgentSpec } from '@core/compiler/agentCompiler';
import { validateAgentSpec, validateRawAgent } from '@core/validation/agentValidator';
import { validateTeamAndWorkflow } from '@core/validation/workflowValidator';
import { deleteAgentSpec, listAgentSpecs, saveAgentSpec } from '@core/specifications/specStore';
import { deleteTeam, listTeams, saveTeam } from '@core/teams/teamStore';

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
  const [git, config, agents, specs, teams, skills, docs] = await Promise.all([
    getGitStatus(repoPath),
    loadStudioConfig(repoPath),
    listCanonicalAgents(repoPath),
    listAgentSpecs(repoPath),
    listTeams(repoPath),
    listSkills(repoPath),
    listDocs(repoPath),
  ]);
  return { repoPath, git, config, agents, specs, teams, skills, docs };
}

async function buildValidationCtx(repoPath: string, isNew?: boolean) {
  const [agents, skills, docs] = await Promise.all([
    listCanonicalAgents(repoPath),
    listSkills(repoPath),
    listDocs(repoPath),
  ]);
  return {
    existingAgentIds: agents.map((a) => a.id),
    availableSkills: skills.map((s) => s.name),
    availableDocs: docs.map((d) => d.relativePath),
    isNew,
  };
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

  ipcMain.handle('studio:getTemplates', () => AGENT_TEMPLATES);
  ipcMain.handle('studio:getBlueprints', () => TEAM_BLUEPRINTS);

  ipcMain.handle(
    'studio:validateAgentSpec',
    async (_e, repoPath: string, spec: AgentSpecification, isNew?: boolean) => {
      const ctx = await buildValidationCtx(repoPath, isNew);
      return validateAgentSpec(spec, ctx);
    },
  );

  ipcMain.handle('studio:validateRawAgent', async (_e, repoPath: string, agent: CanonicalAgent) => {
    const ctx = await buildValidationCtx(repoPath, false);
    return validateRawAgent(agent, ctx);
  });

  ipcMain.handle('studio:compileAgentSpec', (_e, spec: AgentSpecification) =>
    compileAgentSpec(spec),
  );

  /**
   * Side-effect-free preview: compiles draft in memory and runs platform adapters' preview()
   * without writing any files to disk.
   */
  ipcMain.handle(
    'studio:previewAgentDraft',
    async (
      _e,
      repoPath: string,
      payload: { spec?: AgentSpecification; rawAgent?: CanonicalAgent },
    ) => {
      const [config, existingAgents] = await Promise.all([
        loadStudioConfig(repoPath),
        listCanonicalAgents(repoPath),
      ]);
      const compiled = payload.spec
        ? compileAgentSpec(payload.spec)
        : (payload.rawAgent as CanonicalAgent);
      const merged = [
        ...existingAgents.filter((a) => a.id !== compiled.id),
        compiled,
      ].sort((a, b) => a.id.localeCompare(b.id));
      const previews = previewAllPlatforms(repoPath, config, merged);
      return { compiled, previews };
    },
  );

  ipcMain.handle(
    'studio:analyzeCompatibility',
    async (_e, repoPath: string, agent: CanonicalAgent, spec?: AgentSpecification) => {
      const config = await loadStudioConfig(repoPath);
      return analyzePlatformCompatibility(config, agent, spec);
    },
  );

  ipcMain.handle('studio:saveAgent', async (_e, repoPath: string, agent: CanonicalAgent) => {
    await saveCanonicalAgent(repoPath, agent);
    return buildWorkspaceState(repoPath);
  });

  ipcMain.handle('studio:saveAgentSpec', async (_e, repoPath: string, spec: AgentSpecification) => {
    const savedSpec = await saveAgentSpec(repoPath, spec);
    const compiled = compileAgentSpec(savedSpec);
    await saveCanonicalAgent(repoPath, compiled);
    return buildWorkspaceState(repoPath);
  });

  ipcMain.handle('studio:convertSpecToRaw', async (_e, repoPath: string, agentId: string) => {
    await deleteAgentSpec(repoPath, agentId);
    return buildWorkspaceState(repoPath);
  });

  ipcMain.handle('studio:deleteAgent', async (_e, repoPath: string, agentId: string) => {
    await Promise.all([deleteCanonicalAgent(repoPath, agentId), deleteAgentSpec(repoPath, agentId)]);
    return buildWorkspaceState(repoPath);
  });

  ipcMain.handle('studio:saveTeam', async (_e, repoPath: string, team: AgentTeam) => {
    await saveTeam(repoPath, team);
    return buildWorkspaceState(repoPath);
  });

  ipcMain.handle('studio:deleteTeam', async (_e, repoPath: string, teamId: string) => {
    await deleteTeam(repoPath, teamId);
    return buildWorkspaceState(repoPath);
  });

  ipcMain.handle('studio:validateTeam', async (_e, repoPath: string, team: AgentTeam) => {
    const [ctx, specs] = await Promise.all([
      buildValidationCtx(repoPath, false),
      listAgentSpecs(repoPath),
    ]);
    const specsById = Object.fromEntries(specs.map((s) => [s.identity.id, s]));
    return validateTeamAndWorkflow(team, { ...ctx, specsById });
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
    width: 1380,
    height: 900,
    minWidth: 1080,
    minHeight: 700,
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
