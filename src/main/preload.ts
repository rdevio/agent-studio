import { contextBridge, ipcRenderer } from 'electron';
import type {
  CanonicalAgent,
  DocEntry,
  GeneratedPreview,
  SkillEntry,
  StudioConfig,
  SyncResult,
  WorkspaceState,
} from '@shared/types';

export interface StudioAPI {
  getLastRepoPath: () => Promise<string | null>;
  pickFolder: () => Promise<string | null>;
  pickFile: () => Promise<string | null>;
  openRepo: (repoPath: string, remoteUrl?: string) => Promise<WorkspaceState>;
  saveConfig: (repoPath: string, config: StudioConfig) => Promise<WorkspaceState>;
  saveAgent: (repoPath: string, agent: CanonicalAgent) => Promise<WorkspaceState>;
  deleteAgent: (repoPath: string, agentId: string) => Promise<WorkspaceState>;
  attachSkillFolder: (repoPath: string, sourceDir: string) => Promise<SkillEntry>;
  createSkill: (
    repoPath: string,
    name: string,
    description: string,
    body: string,
  ) => Promise<SkillEntry>;
  attachDocFile: (repoPath: string, sourceFile: string) => Promise<DocEntry>;
  importOpenCode: (repoPath: string, openCodeAgentsDir: string) => Promise<WorkspaceState>;
  previewSync: (repoPath: string) => Promise<GeneratedPreview[]>;
  syncNow: (repoPath: string, commitMessage?: string) => Promise<{
    results: SyncResult[];
    gitOutput?: string;
    state: WorkspaceState;
  }>;
  gitPull: (repoPath: string) => Promise<{ output: string; state: WorkspaceState }>;
}

const api: StudioAPI = {
  getLastRepoPath: () => ipcRenderer.invoke('studio:getLastRepoPath'),
  pickFolder: () => ipcRenderer.invoke('studio:pickFolder'),
  pickFile: () => ipcRenderer.invoke('studio:pickFile'),
  openRepo: (repoPath, remoteUrl) => ipcRenderer.invoke('studio:openRepo', repoPath, remoteUrl),
  saveConfig: (repoPath, config) => ipcRenderer.invoke('studio:saveConfig', repoPath, config),
  saveAgent: (repoPath, agent) => ipcRenderer.invoke('studio:saveAgent', repoPath, agent),
  deleteAgent: (repoPath, agentId) => ipcRenderer.invoke('studio:deleteAgent', repoPath, agentId),
  attachSkillFolder: (repoPath, sourceDir) =>
    ipcRenderer.invoke('studio:attachSkillFolder', repoPath, sourceDir),
  createSkill: (repoPath, name, description, body) =>
    ipcRenderer.invoke('studio:createSkill', repoPath, name, description, body),
  attachDocFile: (repoPath, sourceFile) =>
    ipcRenderer.invoke('studio:attachDocFile', repoPath, sourceFile),
  importOpenCode: (repoPath, openCodeAgentsDir) =>
    ipcRenderer.invoke('studio:importOpenCode', repoPath, openCodeAgentsDir),
  previewSync: (repoPath) => ipcRenderer.invoke('studio:previewSync', repoPath),
  syncNow: (repoPath, commitMessage) =>
    ipcRenderer.invoke('studio:syncNow', repoPath, commitMessage),
  gitPull: (repoPath) => ipcRenderer.invoke('studio:gitPull', repoPath),
};

contextBridge.exposeInMainWorld('studio', api);
