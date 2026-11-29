import { contextBridge, ipcRenderer } from 'electron';
import type {
  AgentSpecification,
  AgentTeam,
  AgentTemplate,
  CanonicalAgent,
  DocEntry,
  GeneratedPreview,
  PlatformCompatibilityReport,
  SkillEntry,
  StudioConfig,
  SyncResult,
  TeamBlueprint,
  ValidationFinding,
  WorkspaceState,
} from '@shared/types';

export interface StudioAPI {
  getLastRepoPath: () => Promise<string | null>;
  pickFolder: () => Promise<string | null>;
  pickFile: () => Promise<string | null>;
  openRepo: (repoPath: string, remoteUrl?: string) => Promise<WorkspaceState>;
  saveConfig: (repoPath: string, config: StudioConfig) => Promise<WorkspaceState>;
  getTemplates: () => Promise<AgentTemplate[]>;
  getBlueprints: () => Promise<TeamBlueprint[]>;
  validateAgentSpec: (
    repoPath: string,
    spec: AgentSpecification,
    isNew?: boolean,
  ) => Promise<ValidationFinding[]>;
  validateRawAgent: (repoPath: string, agent: CanonicalAgent) => Promise<ValidationFinding[]>;
  compileAgentSpec: (spec: AgentSpecification) => Promise<CanonicalAgent>;
  previewAgentDraft: (
    repoPath: string,
    payload: { spec?: AgentSpecification; rawAgent?: CanonicalAgent },
  ) => Promise<{ compiled: CanonicalAgent; previews: GeneratedPreview[] }>;
  analyzeCompatibility: (
    repoPath: string,
    agent: CanonicalAgent,
    spec?: AgentSpecification,
  ) => Promise<PlatformCompatibilityReport[]>;
  saveAgent: (repoPath: string, agent: CanonicalAgent) => Promise<WorkspaceState>;
  saveAgentSpec: (repoPath: string, spec: AgentSpecification) => Promise<WorkspaceState>;
  convertSpecToRaw: (repoPath: string, agentId: string) => Promise<WorkspaceState>;
  deleteAgent: (repoPath: string, agentId: string) => Promise<WorkspaceState>;
  saveTeam: (repoPath: string, team: AgentTeam) => Promise<WorkspaceState>;
  deleteTeam: (repoPath: string, teamId: string) => Promise<WorkspaceState>;
  validateTeam: (repoPath: string, team: AgentTeam) => Promise<ValidationFinding[]>;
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
  getTemplates: () => ipcRenderer.invoke('studio:getTemplates'),
  getBlueprints: () => ipcRenderer.invoke('studio:getBlueprints'),
  validateAgentSpec: (repoPath, spec, isNew) =>
    ipcRenderer.invoke('studio:validateAgentSpec', repoPath, spec, isNew),
  validateRawAgent: (repoPath, agent) =>
    ipcRenderer.invoke('studio:validateRawAgent', repoPath, agent),
  compileAgentSpec: (spec) => ipcRenderer.invoke('studio:compileAgentSpec', spec),
  previewAgentDraft: (repoPath, payload) =>
    ipcRenderer.invoke('studio:previewAgentDraft', repoPath, payload),
  analyzeCompatibility: (repoPath, agent, spec) =>
    ipcRenderer.invoke('studio:analyzeCompatibility', repoPath, agent, spec),
  saveAgent: (repoPath, agent) => ipcRenderer.invoke('studio:saveAgent', repoPath, agent),
  saveAgentSpec: (repoPath, spec) => ipcRenderer.invoke('studio:saveAgentSpec', repoPath, spec),
  convertSpecToRaw: (repoPath, agentId) =>
    ipcRenderer.invoke('studio:convertSpecToRaw', repoPath, agentId),
  deleteAgent: (repoPath, agentId) => ipcRenderer.invoke('studio:deleteAgent', repoPath, agentId),
  saveTeam: (repoPath, team) => ipcRenderer.invoke('studio:saveTeam', repoPath, team),
  deleteTeam: (repoPath, teamId) => ipcRenderer.invoke('studio:deleteTeam', repoPath, teamId),
  validateTeam: (repoPath, team) => ipcRenderer.invoke('studio:validateTeam', repoPath, team),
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
