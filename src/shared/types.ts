export type PlatformId = 'opencode' | 'antigravity' | 'codex' | 'claude';

export type Capability =
  | 'read'
  | 'edit'
  | 'write'
  | 'shell'
  | 'search'
  | 'web';

export type ModelTier = 'fast' | 'balanced' | 'deep';

export interface CanonicalAgent {
  /** Kebab-case identifier, matches filename `<id>.md` */
  id: string;
  name: string;
  description: string;
  tier: ModelTier;
  capabilities: Capability[];
  /** Optional bash/command allow-list patterns (e.g. ["git status*", "rg *"]) */
  allowedCommands?: string[];
  /** Skill names attached from `<repo>/skills/<name>` */
  skills: string[];
  /** Doc relative paths attached from `<repo>/docs/<file>` */
  docs: string[];
  /** System prompt body (Markdown) */
  prompt: string;
  /** Which platforms this agent should sync to (empty = all enabled platforms) */
  targets?: PlatformId[];
}

export interface PlatformTargetConfig {
  id: PlatformId;
  label: string;
  enabled: boolean;
  /** Editable local path where platform files are deployed */
  targetPath: string;
  /** Detected OS default path */
  defaultPath: string;
  /** Optional model name mapping for this platform */
  models: Record<ModelTier, string>;
}

export interface StudioConfig {
  version: number;
  repoUrl?: string;
  autoCommit: boolean;
  autoPush: boolean;
  platforms: Record<PlatformId, PlatformTargetConfig>;
}

export interface SkillEntry {
  name: string;
  description: string;
  path: string;
}

export interface DocEntry {
  name: string;
  relativePath: string;
  path: string;
}

export interface GitStatusSummary {
  isRepo: boolean;
  branch: string;
  remoteUrl: string;
  changedFiles: string[];
  ahead: number;
  behind: number;
}

export interface SyncResult {
  platformId: PlatformId;
  success: boolean;
  writtenFiles: string[];
  linkedDirs: string[];
  error?: string;
}

export interface GeneratedPreview {
  platformId: PlatformId;
  label: string;
  files: Array<{ relativePath: string; content: string }>;
  notes: string[];
}

export interface WorkspaceState {
  repoPath: string;
  git: GitStatusSummary;
  config: StudioConfig;
  agents: CanonicalAgent[];
  skills: SkillEntry[];
  docs: DocEntry[];
}
