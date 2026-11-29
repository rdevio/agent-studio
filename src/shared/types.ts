export type PlatformId = 'opencode' | 'antigravity' | 'codex' | 'claude';

export type Capability =
  | 'read'
  | 'edit'
  | 'write'
  | 'shell'
  | 'search'
  | 'web';

export type ModelTier = 'fast' | 'balanced' | 'deep';

export type PermissionDecision = 'allow' | 'ask' | 'deny';

export type AgentCreationMode = 'template' | 'custom' | 'raw';

export type CompatibilityLevel =
  | 'native'
  | 'partial'
  | 'instruction-only'
  | 'unsupported';

export type ValidationSeverity = 'error' | 'warning' | 'info';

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

export interface WorkflowStep {
  id: string;
  order: number;
  title: string;
  instruction: string;
  condition?: string;
  requiresApproval?: boolean;
  onFailure?: string;
}

export interface PermissionPolicy {
  capabilities: Capability[];
  readOnly: boolean;
  fileEdit: PermissionDecision;
  fileWrite: PermissionDecision;
  shell: PermissionDecision;
  web: PermissionDecision;
  allowedCommands: string[];
  deniedCommands: string[];
}

export interface AgentSpecification {
  schemaVersion: 1;
  mode: 'template' | 'custom';
  templateId?: string;
  templateVersion?: string;
  identity: {
    id: string;
    name: string;
    description: string;
    role: string;
    objective: string;
    tier: ModelTier;
    targets?: PlatformId[];
  };
  triggers: {
    whenToUse: string[];
    whenNotToUse: string[];
  };
  responsibilities: {
    items: string[];
    ownership: string;
    scope: string;
  };
  boundaries: {
    nonGoals: string[];
    forbiddenActions: string[];
    humanApprovalRequired: string[];
    outOfScope: string[];
  };
  context: {
    skills: string[];
    docs: string[];
    projectKnowledge: string[];
    requiredReferences: string[];
    loadingInstructions: string;
  };
  inputContract: {
    requiredInputs: string[];
    optionalInputs: string[];
    expectedFormat: string;
    missingInfoBehavior: string;
  };
  executionWorkflow: {
    steps: WorkflowStep[];
  };
  permissions: PermissionPolicy;
  outputContract: {
    deliverables: string[];
    format: string;
    requiredSections: string[];
    completionStatus: string;
  };
  verification: {
    acceptanceCriteria: string[];
    qualityChecks: string[];
    definitionOfDone: string[];
    requiredEvidence: string[];
  };
  escalation: {
    blockingConditions: string[];
    ambiguityHandling: string;
    conflictingRequirements: string;
    humanIntervention: string[];
    maxIterations?: number;
  };
  customInstructions: string;
}

export interface AgentTemplate {
  id: string;
  version: string;
  name: string;
  role: string;
  description: string;
  purpose: string;
  whenToUse: string[];
  whenNotToUse: string[];
  benefits: string[];
  tradeOffs: string[];
  references: Array<{ title: string; url: string }>;
  defaultSpec: Omit<AgentSpecification, 'schemaVersion' | 'mode' | 'templateId' | 'templateVersion'>;
}

export interface ValidationFinding {
  ruleId: string;
  severity: ValidationSeverity;
  category: 'structural' | 'permission' | 'knowledge' | 'workflow';
  field: string;
  message: string;
  suggestion: string;
  isHeuristic?: boolean;
}

export interface PlatformCompatibilityItem {
  feature: string;
  level: CompatibilityLevel;
  detail: string;
}

export interface PlatformCompatibilityReport {
  platformId: PlatformId;
  label: string;
  overall: CompatibilityLevel;
  items: PlatformCompatibilityItem[];
}

export interface WorkflowTransition {
  id: string;
  sourceAgentId: string;
  destinationAgentId: string;
  condition: string;
  requiredOutputFromSource: string[];
  requiredInputForDestination: string[];
  handoffInstructions: string;
  isHumanCheckpoint: boolean;
  isCompletionState: boolean;
  maxIterations?: number;
}

export interface AgentTeam {
  schemaVersion: 1;
  id: string;
  name: string;
  description: string;
  objective: string;
  blueprintId?: string;
  agentIds: string[];
  agentRolesInTeam: Record<string, string>;
  sharedSkills: string[];
  sharedDocs: string[];
  sharedInstructions: string;
  collaborationPattern: string;
  transitions: WorkflowTransition[];
  humanCheckpoints: string[];
  completionCriteria: string[];
  maxWorkflowIterations?: number;
}

export interface TeamBlueprint {
  id: string;
  name: string;
  description: string;
  roles: Array<{ templateId: string; label: string }>;
  collaborationPattern: string;
  typicalUseCases: string[];
  benefits: string[];
  limitations: string[];
  contextTransferOverhead: 'low' | 'medium' | 'high';
  coordinationComplexity: 'low' | 'medium' | 'high';
  humanOversightRequirements: string;
  defaultTransitions: Array<Omit<WorkflowTransition, 'id'>>;
  defaultCompletionCriteria: string[];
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
  specs: AgentSpecification[];
  teams: AgentTeam[];
  skills: SkillEntry[];
  docs: DocEntry[];
}
