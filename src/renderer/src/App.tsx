import { useEffect, useState } from 'react';
import {
  BookOpen,
  Bot,
  Eye,
  FileText,
  FolderGit2,
  FolderOpen,
  GitPullRequest,
  Plus,
  RefreshCw,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import type {
  AgentCreationMode,
  AgentSpecification,
  AgentTeam,
  AgentTemplate,
  CanonicalAgent,
  Capability,
  GeneratedPreview,
  ModelTier,
  PlatformCompatibilityReport,
  PlatformId,
  StudioConfig,
  TeamBlueprint,
  ValidationFinding,
  WorkspaceState,
} from '@shared/types';
import { createEmptyCustomSpec, createSpecFromTemplate } from '../../core/templates/library';
import { createTeamFromBlueprint } from '../../core/teams/blueprints';
import { StructuredAgentEditor } from './components/StructuredAgentEditor';
import { TeamBuilder } from './components/TeamBuilder';
import { PrinciplesModal } from './components/PrinciplesModal';
import { ValidationPanel } from './components/ValidationPanel';

const ALL_CAPABILITIES: Array<{ id: Capability; label: string }> = [
  { id: 'read', label: 'Read Files' },
  { id: 'edit', label: 'Edit Files' },
  { id: 'write', label: 'Create Files' },
  { id: 'shell', label: 'Shell / Terminal' },
  { id: 'search', label: 'Code Search' },
  { id: 'web', label: 'Web Search' },
];

const EMPTY_RAW_AGENT: CanonicalAgent = {
  id: 'new-agent',
  name: 'new-agent',
  description: '',
  tier: 'balanced',
  capabilities: ['read', 'edit', 'search'],
  skills: [],
  docs: [],
  prompt: '',
};

export default function App() {
  const [repoInput, setRepoInput] = useState('~/agent-studio-repo');
  const [remoteUrlInput, setRemoteUrlInput] = useState('');
  const [workspace, setWorkspace] = useState<WorkspaceState | null>(null);
  const [templates, setTemplates] = useState<AgentTemplate[]>([]);
  const [blueprints, setBlueprints] = useState<TeamBlueprint[]>([]);

  const [activeTab, setActiveTab] = useState<'agents' | 'teams'>('agents');
  const [editorMode, setEditorMode] = useState<AgentCreationMode>('raw');
  const [rawDraft, setRawDraft] = useState<CanonicalAgent>(EMPTY_RAW_AGENT);
  const [specDraft, setSpecDraft] = useState<AgentSpecification | null>(null);
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [agentFindings, setAgentFindings] = useState<ValidationFinding[]>([]);

  const [teamDraft, setTeamDraft] = useState<AgentTeam | null>(null);
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
  const [teamFindings, setTeamFindings] = useState<ValidationFinding[]>([]);

  const [showNewAgentModal, setShowNewAgentModal] = useState(false);
  const [showPrinciples, setShowPrinciples] = useState(false);
  const [previewData, setPreviewData] = useState<{
    compiled: CanonicalAgent;
    previews: GeneratedPreview[];
    compatibility: PlatformCompatibilityReport[];
  } | null>(null);

  const [statusMsg, setStatusMsg] = useState<string>('');
  const [statusError, setStatusError] = useState<boolean>(false);
  const [busy, setBusy] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);

  useEffect(() => {
    window.studio.getTemplates().then(setTemplates);
    window.studio.getBlueprints().then(setBlueprints);
    window.studio.getLastRepoPath().then((last) => {
      if (last) {
        setRepoInput(last);
        openRepository(last);
      }
    });
  }, []);

  async function openRepository(targetPath = repoInput, remote = remoteUrlInput) {
    setBusy(true);
    try {
      const state = await window.studio.openRepo(targetPath, remote || undefined);
      setWorkspace(state);
      setRepoInput(state.repoPath);
      setRemoteUrlInput(state.git.remoteUrl || state.config.repoUrl || '');
      if (state.agents.length > 0) {
        loadAgentIntoEditor(state.agents[0], state.specs);
      } else {
        setSelectedAgentId(null);
        setEditorMode('raw');
        setRawDraft(EMPTY_RAW_AGENT);
        setSpecDraft(null);
      }
      if (state.teams.length > 0) {
        setSelectedTeamId(state.teams[0].id);
        setTeamDraft(state.teams[0]);
      }
      setStatusError(false);
      setStatusMsg(`Opened repository: ${state.repoPath}`);
    } catch (err) {
      setStatusError(true);
      setStatusMsg(`Error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(false);
    }
  }

  function loadAgentIntoEditor(agent: CanonicalAgent, specs: AgentSpecification[]) {
    setSelectedAgentId(agent.id);
    setAgentFindings([]);
    const matchingSpec = specs.find((s) => s.identity.id === agent.id);
    if (matchingSpec) {
      setEditorMode(matchingSpec.mode);
      setSpecDraft(structuredClone(matchingSpec));
    } else {
      setEditorMode('raw');
      setSpecDraft(null);
      setRawDraft({ ...agent });
    }
  }

  function startFromTemplate(templateId: string) {
    const spec = createSpecFromTemplate(templateId);
    setSelectedAgentId(null);
    setEditorMode('template');
    setSpecDraft(spec);
    setAgentFindings([]);
    setShowNewAgentModal(false);
    setActiveTab('agents');
  }

  function startCustomStructured() {
    const spec = createEmptyCustomSpec('custom-agent');
    setSelectedAgentId(null);
    setEditorMode('custom');
    setSpecDraft(spec);
    setAgentFindings([]);
    setShowNewAgentModal(false);
    setActiveTab('agents');
  }

  function startRawMarkdown() {
    setSelectedAgentId(null);
    setEditorMode('raw');
    setSpecDraft(null);
    setRawDraft({ ...EMPTY_RAW_AGENT });
    setAgentFindings([]);
    setShowNewAgentModal(false);
    setActiveTab('agents');
  }

  async function runAgentValidation(): Promise<ValidationFinding[]> {
    if (!workspace) return [];
    const findings =
      specDraft && editorMode !== 'raw'
        ? await window.studio.validateAgentSpec(workspace.repoPath, specDraft, !selectedAgentId)
        : await window.studio.validateRawAgent(workspace.repoPath, rawDraft);
    setAgentFindings(findings);
    return findings;
  }

  async function handleSideEffectFreePreview() {
    if (!workspace) return;
    setBusy(true);
    try {
      await runAgentValidation();
      const payload =
        specDraft && editorMode !== 'raw' ? { spec: specDraft } : { rawAgent: rawDraft };
      const { compiled, previews } = await window.studio.previewAgentDraft(
        workspace.repoPath,
        payload,
      );
      const compatibility = await window.studio.analyzeCompatibility(
        workspace.repoPath,
        compiled,
        specDraft && editorMode !== 'raw' ? specDraft : undefined,
      );
      setPreviewData({ compiled, previews, compatibility });
    } finally {
      setBusy(false);
    }
  }

  async function handlePublishSpec() {
    if (!workspace || !specDraft) return;
    setBusy(true);
    try {
      const findings = await runAgentValidation();
      if (findings.some((f) => f.severity === 'error')) {
        setStatusError(true);
        setStatusMsg('Publication blocked: resolve validation errors first.');
        return;
      }
      await window.studio.saveAgentSpec(workspace.repoPath, specDraft);
      const syncRes = await window.studio.syncNow(
        workspace.repoPath,
        `chore(agent-studio): publish ${specDraft.identity.id}`,
      );
      setWorkspace(syncRes.state);
      const saved = syncRes.state.agents.find((a) => a.id === specDraft.identity.id);
      if (saved) loadAgentIntoEditor(saved, syncRes.state.specs);
      const failed = syncRes.results.filter((r) => !r.success);
      if (failed.length > 0) {
        setStatusError(true);
        setStatusMsg(`Published to Git, but sync errors: ${failed.map((f) => f.platformId).join(', ')}`);
      } else {
        setStatusError(false);
        setStatusMsg(`Published "${specDraft.identity.id}" & synced ${syncRes.results.length} platform(s).`);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handlePublishRaw() {
    if (!workspace) return;
    setBusy(true);
    try {
      const findings = await runAgentValidation();
      if (findings.some((f) => f.severity === 'error')) {
        setStatusError(true);
        setStatusMsg('Publication blocked: resolve validation errors first.');
        return;
      }
      const nextState = await window.studio.saveAgent(workspace.repoPath, rawDraft);
      const syncRes = await window.studio.syncNow(
        workspace.repoPath,
        `chore(agent-studio): update ${rawDraft.id || rawDraft.name}`,
      );
      setWorkspace(syncRes.state);
      const saved = nextState.agents.find((a) => a.id === rawDraft.id) ?? syncRes.state.agents[0];
      if (saved) loadAgentIntoEditor(saved, syncRes.state.specs);
      setStatusError(false);
      setStatusMsg(`Saved raw agent & synced ${syncRes.results.length} platform(s).`);
    } finally {
      setBusy(false);
    }
  }

  async function handleConvertToRaw() {
    if (!workspace || !selectedAgentId) return;
    const confirmed = window.confirm(
      'Convert to Raw Markdown? The structured .spec.json will be detached and future edits will be free-form Markdown.',
    );
    if (!confirmed) return;
    const state = await window.studio.convertSpecToRaw(workspace.repoPath, selectedAgentId);
    setWorkspace(state);
    const agent = state.agents.find((a) => a.id === selectedAgentId);
    if (agent) loadAgentIntoEditor(agent, state.specs);
    setStatusError(false);
    setStatusMsg(`Converted "${selectedAgentId}" to Raw Markdown mode.`);
  }

  async function handleDeleteAgent() {
    if (!workspace || !selectedAgentId) return;
    setBusy(true);
    try {
      const state = await window.studio.deleteAgent(workspace.repoPath, selectedAgentId);
      setWorkspace(state);
      if (state.agents.length > 0) {
        loadAgentIntoEditor(state.agents[0], state.specs);
      } else {
        startRawMarkdown();
      }
      setStatusError(false);
      setStatusMsg(`Deleted agent ${selectedAgentId}`);
    } finally {
      setBusy(false);
    }
  }

  async function handleAttachSkillFolder() {
    if (!workspace) return;
    const folder = await window.studio.pickFolder();
    if (!folder) return;
    const skill = await window.studio.attachSkillFolder(workspace.repoPath, folder);
    const refreshed = await window.studio.openRepo(workspace.repoPath);
    setWorkspace(refreshed);
    if (specDraft && editorMode !== 'raw') {
      setSpecDraft({
        ...specDraft,
        context: {
          ...specDraft.context,
          skills: specDraft.context.skills.includes(skill.name)
            ? specDraft.context.skills
            : [...specDraft.context.skills, skill.name],
        },
      });
    } else {
      setRawDraft((prev) => ({
        ...prev,
        skills: prev.skills.includes(skill.name) ? prev.skills : [...prev.skills, skill.name],
      }));
    }
    setStatusMsg(`Attached skill "${skill.name}" into ${workspace.repoPath}/skills/`);
  }

  async function handleAttachDocFile() {
    if (!workspace) return;
    const file = await window.studio.pickFile();
    if (!file) return;
    const doc = await window.studio.attachDocFile(workspace.repoPath, file);
    const refreshed = await window.studio.openRepo(workspace.repoPath);
    setWorkspace(refreshed);
    if (specDraft && editorMode !== 'raw') {
      setSpecDraft({
        ...specDraft,
        context: {
          ...specDraft.context,
          docs: specDraft.context.docs.includes(doc.relativePath)
            ? specDraft.context.docs
            : [...specDraft.context.docs, doc.relativePath],
        },
      });
    } else {
      setRawDraft((prev) => ({
        ...prev,
        docs: prev.docs.includes(doc.relativePath) ? prev.docs : [...prev.docs, doc.relativePath],
      }));
    }
    setStatusMsg(`Attached doc "${doc.name}" into ${workspace.repoPath}/docs/`);
  }

  async function handleImportOpenCode() {
    if (!workspace) return;
    const folder = await window.studio.pickFolder();
    if (!folder) return;
    const state = await window.studio.importOpenCode(workspace.repoPath, folder);
    setWorkspace(state);
    setStatusMsg(`Imported OpenCode agents from ${folder}`);
  }

  async function updateConfig(mutator: (cfg: StudioConfig) => StudioConfig) {
    if (!workspace) return;
    const nextConfig = mutator(structuredClone(workspace.config));
    const state = await window.studio.saveConfig(workspace.repoPath, nextConfig);
    setWorkspace(state);
  }

  async function handlePickPlatformPath(platformId: PlatformId) {
    const folder = await window.studio.pickFolder();
    if (!folder) return;
    await updateConfig((cfg) => {
      cfg.platforms[platformId].targetPath = folder;
      return cfg;
    });
  }

  async function handleGitPull() {
    if (!workspace) return;
    setBusy(true);
    try {
      const res = await window.studio.gitPull(workspace.repoPath);
      setWorkspace(res.state);
      setStatusError(false);
      setStatusMsg(`Git Pull & Local Sync complete: ${res.output || 'Up to date'}`);
    } catch (err) {
      setStatusError(true);
      setStatusMsg(`Git Pull error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(false);
    }
  }

  async function handleSyncAll() {
    if (!workspace || syncingAll) return;
    setSyncingAll(true);
    setBusy(true);
    setStatusError(false);
    setStatusMsg('Syncing all enabled platforms...');

    const SYNC_TIMEOUT_MS = 15_000;
    try {
      const res = await Promise.race([
        window.studio.syncNow(workspace.repoPath),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Sync All timed out after 15 seconds.')), SYNC_TIMEOUT_MS),
        ),
      ]);

      setWorkspace(res.state);
      const failed = res.results.filter((r) => !r.success);
      if (failed.length > 0) {
        setStatusError(true);
        setStatusMsg(
          `Sync errors: ${failed.map((f) => `${f.platformId}: ${f.error ?? 'Unknown error'}`).join(' | ')}`,
        );
      } else {
        setStatusError(false);
        setStatusMsg(
          `Synced ${res.results.length} platform(s) successfully. ${res.gitOutput ?? ''}`.trim(),
        );
      }
    } catch (err) {
      setStatusError(true);
      setStatusMsg(`Sync All failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSyncingAll(false);
      setBusy(false);
    }
  }

  function handleNewTeam(blueprintId = 'custom-team') {
    if (!workspace) return;
    const id = `team-${workspace.teams.length + 1}`;
    const next = createTeamFromBlueprint(
      blueprintId,
      id,
      blueprintId === 'custom-team' ? 'New Team' : blueprints.find((b) => b.id === blueprintId)?.name || 'New Team',
      workspace.agents.map((a) => a.id),
    );
    setSelectedTeamId(null);
    setTeamDraft(next);
    setTeamFindings([]);
    setActiveTab('teams');
  }

  async function handleValidateTeam(): Promise<ValidationFinding[]> {
    if (!workspace || !teamDraft) return [];
    const findings = await window.studio.validateTeam(workspace.repoPath, teamDraft);
    setTeamFindings(findings);
    return findings;
  }

  async function handleSaveTeam() {
    if (!workspace || !teamDraft) return;
    const findings = await handleValidateTeam();
    if (findings.some((f) => f.severity === 'error')) {
      setStatusError(true);
      setStatusMsg('Team validation failed: fix errors before saving.');
      return;
    }
    const state = await window.studio.saveTeam(workspace.repoPath, teamDraft);
    setWorkspace(state);
    setSelectedTeamId(teamDraft.id);
    setStatusError(false);
    setStatusMsg(`Saved team "${teamDraft.name}" in teams/${teamDraft.id}.team.json`);
  }

  async function handleDeleteTeam() {
    if (!workspace || !selectedTeamId) return;
    const state = await window.studio.deleteTeam(workspace.repoPath, selectedTeamId);
    setWorkspace(state);
    if (state.teams.length > 0) {
      setSelectedTeamId(state.teams[0].id);
      setTeamDraft(state.teams[0]);
    } else {
      setSelectedTeamId(null);
      setTeamDraft(null);
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <Bot size={18} color="#60a5fa" />
          Agent Studio
        </div>

        <input
          className="input"
          style={{ maxWidth: 230 }}
          value={repoInput}
          onChange={(e) => setRepoInput(e.target.value)}
          placeholder="Local Git Repo Path"
        />
        <button
          className="btn"
          onClick={async () => {
            const f = await window.studio.pickFolder();
            if (f) {
              setRepoInput(f);
              openRepository(f);
            }
          }}
        >
          <FolderOpen size={14} /> Browse
        </button>

        <input
          className="input"
          style={{ maxWidth: 220 }}
          value={remoteUrlInput}
          onChange={(e) => setRemoteUrlInput(e.target.value)}
          placeholder="Optional Git Remote URL"
        />

        <button className="btn btn-primary" disabled={busy} onClick={() => openRepository()}>
          <FolderGit2 size={14} /> Open / Init
        </button>

        {workspace && (
          <>
            <button className="btn" disabled={busy} onClick={handleGitPull}>
              <GitPullRequest size={14} /> Pull & Sync
            </button>
            <button className="btn" disabled={busy} onClick={handleImportOpenCode}>
              <Upload size={14} /> Import OpenCode
            </button>
            <button className="btn" onClick={() => setShowPrinciples(true)}>
              <BookOpen size={14} /> Principles
            </button>
          </>
        )}
      </header>

      {!workspace ? (
        <div style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>
          <h2>Connect a Git Repository to Start</h2>
          <p>
            Agent Studio stores canonical agents, structured specifications, teams, skills, and docs
            in Git and syncs them across your selected platforms.
          </p>
        </div>
      ) : (
        <div className="main-grid">
          <aside className="sidebar">
            <div className="row" style={{ marginBottom: 12 }}>
              <button
                className={`btn ${activeTab === 'agents' ? 'btn-primary' : ''}`}
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={() => setActiveTab('agents')}
              >
                <Bot size={13} /> Agents ({workspace.agents.length})
              </button>
              <button
                className={`btn ${activeTab === 'teams' ? 'btn-primary' : ''}`}
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={() => setActiveTab('teams')}
              >
                <Users size={13} /> Teams ({workspace.teams.length})
              </button>
            </div>

            {activeTab === 'agents' ? (
              <div>
                <div className="space-between" style={{ marginBottom: 10 }}>
                  <span className="label" style={{ marginBottom: 0 }}>
                    Agents
                  </span>
                  <button className="btn" onClick={() => setShowNewAgentModal(true)}>
                    <Plus size={13} /> New Agent
                  </button>
                </div>

                {workspace.agents.map((agent) => {
                  const isStructured = workspace.specs.some((s) => s.identity.id === agent.id);
                  return (
                    <button
                      key={agent.id}
                      className={`agent-item ${selectedAgentId === agent.id ? 'active' : ''}`}
                      onClick={() => loadAgentIntoEditor(agent, workspace.specs)}
                    >
                      <div className="space-between">
                        <span style={{ fontWeight: 600, fontSize: 13 }}>{agent.name}</span>
                        <span style={{ fontSize: 10, color: 'var(--muted)' }}>
                          {isStructured ? 'spec' : 'raw'}
                        </span>
                      </div>
                      <div
                        style={{
                          fontSize: 11,
                          color: 'var(--muted)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {agent.description || 'No description'}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div>
                <div className="space-between" style={{ marginBottom: 10 }}>
                  <span className="label" style={{ marginBottom: 0 }}>
                    Teams
                  </span>
                  <button className="btn" onClick={() => handleNewTeam('custom-team')}>
                    <Plus size={13} /> New Team
                  </button>
                </div>

                {workspace.teams.map((t) => (
                  <button
                    key={t.id}
                    className={`agent-item ${selectedTeamId === t.id ? 'active' : ''}`}
                    onClick={() => {
                      setSelectedTeamId(t.id);
                      setTeamDraft(structuredClone(t));
                      setTeamFindings([]);
                    }}
                  >
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{t.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                      {t.agentIds.length} agent(s) • {t.transitions.length} transition(s)
                    </div>
                  </button>
                ))}
              </div>
            )}
          </aside>

          <main className="editor-pane">
            {activeTab === 'teams' ? (
              teamDraft ? (
                <TeamBuilder
                  team={teamDraft}
                  isExisting={Boolean(selectedTeamId)}
                  agents={workspace.agents}
                  skills={workspace.skills}
                  docs={workspace.docs}
                  blueprints={blueprints}
                  findings={teamFindings}
                  busy={busy}
                  onChange={setTeamDraft}
                  onValidate={handleValidateTeam}
                  onSave={handleSaveTeam}
                  onDelete={selectedTeamId ? handleDeleteTeam : undefined}
                  onCreateAgentFromTemplate={startFromTemplate}
                />
              ) : (
                <div style={{ textAlign: 'center', padding: 36, color: 'var(--muted)' }}>
                  <h3>Create an Agent Team</h3>
                  <p>Start with an empty Custom Team or choose an optional blueprint.</p>
                  <div className="chip-grid" style={{ justifyContent: 'center' }}>
                    {blueprints.map((bp) => (
                      <button key={bp.id} className="btn" onClick={() => handleNewTeam(bp.id)}>
                        <Plus size={13} /> {bp.name}
                      </button>
                    ))}
                  </div>
                </div>
              )
            ) : specDraft && editorMode !== 'raw' ? (
              <StructuredAgentEditor
                spec={specDraft}
                isExisting={Boolean(selectedAgentId)}
                skills={workspace.skills}
                docs={workspace.docs}
                findings={agentFindings}
                busy={busy}
                onChange={setSpecDraft}
                onAttachSkill={handleAttachSkillFolder}
                onAttachDoc={handleAttachDocFile}
                onPreview={handleSideEffectFreePreview}
                onValidate={runAgentValidation}
                onPublish={handlePublishSpec}
                onConvertToRaw={handleConvertToRaw}
                onDelete={selectedAgentId ? handleDeleteAgent : undefined}
              />
            ) : (
              <div>
                <div className="space-between" style={{ marginBottom: 16 }}>
                  <div>
                    <h2 style={{ margin: 0, fontSize: 18 }}>
                      {selectedAgentId ? `Raw Markdown Agent: ${rawDraft.id}` : 'New Raw Markdown Agent'}
                    </h2>
                    <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                      Free-form Markdown mode (preserves existing & imported OpenCode agents)
                    </div>
                  </div>
                  <div className="row">
                    {selectedAgentId && (
                      <button className="btn btn-danger" disabled={busy} onClick={handleDeleteAgent}>
                        <Trash2 size={14} /> Delete
                      </button>
                    )}
                    <button className="btn" disabled={busy} onClick={runAgentValidation}>
                      <ShieldAlert size={14} /> Validate
                    </button>
                    <button className="btn" disabled={busy} onClick={handleSideEffectFreePreview}>
                      <Eye size={14} /> Preview (No Save)
                    </button>
                    <button className="btn btn-primary" disabled={busy} onClick={handlePublishRaw}>
                      <Save size={14} /> Publish & Sync
                    </button>
                  </div>
                </div>

                <div className="row" style={{ gap: 12 }}>
                  <div className="field" style={{ flex: 1 }}>
                    <label className="label">Agent ID / Name</label>
                    <input
                      className="input"
                      value={rawDraft.name}
                      onChange={(e) =>
                        setRawDraft({ ...rawDraft, id: e.target.value, name: e.target.value })
                      }
                    />
                  </div>
                  <div className="field" style={{ width: 180 }}>
                    <label className="label">Model Tier</label>
                    <select
                      className="select"
                      value={rawDraft.tier}
                      onChange={(e) =>
                        setRawDraft({ ...rawDraft, tier: e.target.value as ModelTier })
                      }
                    >
                      <option value="fast">Fast</option>
                      <option value="balanced">Balanced</option>
                      <option value="deep">Deep / Reasoning</option>
                    </select>
                  </div>
                </div>

                <div className="field">
                  <label className="label">Description</label>
                  <input
                    className="input"
                    value={rawDraft.description}
                    onChange={(e) => setRawDraft({ ...rawDraft, description: e.target.value })}
                  />
                </div>

                <div className="field">
                  <label className="label">Capabilities</label>
                  <div className="chip-grid">
                    {ALL_CAPABILITIES.map((cap) => {
                      const selected = rawDraft.capabilities.includes(cap.id);
                      return (
                        <button
                          key={cap.id}
                          type="button"
                          className={`chip ${selected ? 'selected' : ''}`}
                          onClick={() =>
                            setRawDraft((prev) => ({
                              ...prev,
                              capabilities: selected
                                ? prev.capabilities.filter((c) => c !== cap.id)
                                : [...prev.capabilities, cap.id],
                            }))
                          }
                        >
                          {cap.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="field">
                  <div className="space-between" style={{ marginBottom: 6 }}>
                    <label className="label" style={{ marginBottom: 0 }}>
                      <Sparkles size={12} style={{ verticalAlign: 'middle' }} /> Attached Skills (
                      {rawDraft.skills.length})
                    </label>
                    <button className="btn" onClick={handleAttachSkillFolder}>
                      <Plus size={12} /> Attach Skill Folder
                    </button>
                  </div>
                  <div className="chip-grid">
                    {workspace.skills.map((s) => (
                      <button
                        key={s.name}
                        type="button"
                        className={`chip ${rawDraft.skills.includes(s.name) ? 'selected' : ''}`}
                        onClick={() =>
                          setRawDraft((prev) => ({
                            ...prev,
                            skills: prev.skills.includes(s.name)
                              ? prev.skills.filter((x) => x !== s.name)
                              : [...prev.skills, s.name],
                          }))
                        }
                      >
                        {s.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="field">
                  <div className="space-between" style={{ marginBottom: 6 }}>
                    <label className="label" style={{ marginBottom: 0 }}>
                      <FileText size={12} style={{ verticalAlign: 'middle' }} /> Attached Docs (
                      {rawDraft.docs.length})
                    </label>
                    <button className="btn" onClick={handleAttachDocFile}>
                      <Plus size={12} /> Attach Doc File
                    </button>
                  </div>
                  <div className="chip-grid">
                    {workspace.docs.map((d) => (
                      <button
                        key={d.relativePath}
                        type="button"
                        className={`chip ${rawDraft.docs.includes(d.relativePath) ? 'selected' : ''}`}
                        onClick={() =>
                          setRawDraft((prev) => ({
                            ...prev,
                            docs: prev.docs.includes(d.relativePath)
                              ? prev.docs.filter((x) => x !== d.relativePath)
                              : [...prev.docs, d.relativePath],
                          }))
                        }
                      >
                        {d.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="field">
                  <label className="label">System Prompt (Markdown)</label>
                  <textarea
                    className="textarea"
                    rows={11}
                    value={rawDraft.prompt}
                    onChange={(e) => setRawDraft({ ...rawDraft, prompt: e.target.value })}
                  />
                </div>

                {agentFindings.length > 0 && (
                  <ValidationPanel findings={agentFindings} title="Raw Agent Validation" />
                )}
              </div>
            )}
          </main>

          <aside className="targets-pane">
            <div className="space-between" style={{ marginBottom: 12 }}>
              <span className="label" style={{ marginBottom: 0 }}>
                Target Platforms
              </span>
              <button className="btn" disabled={busy || syncingAll} onClick={handleSyncAll}>
                <RefreshCw size={12} className={syncingAll ? 'spin' : ''} />{' '}
                {syncingAll ? 'Syncing...' : 'Sync All'}
              </button>
            </div>

            {Object.values(workspace.config.platforms).map((platform) => (
              <div key={platform.id} className="platform-card">
                <label className="row" style={{ cursor: 'pointer', marginBottom: 8 }}>
                  <input
                    type="checkbox"
                    checked={platform.enabled}
                    onChange={(e) =>
                      updateConfig((cfg) => {
                        cfg.platforms[platform.id].enabled = e.target.checked;
                        return cfg;
                      })
                    }
                  />
                  <strong style={{ fontSize: 13 }}>{platform.label}</strong>
                </label>

                <label className="label" style={{ fontSize: 10 }}>
                  Target Path (Editable)
                </label>
                <div className="row">
                  <input
                    className="input"
                    value={platform.targetPath}
                    onChange={(e) => {
                      const val = e.target.value;
                      setWorkspace((prev) => {
                        if (!prev) return prev;
                        const next = structuredClone(prev);
                        next.config.platforms[platform.id].targetPath = val;
                        return next;
                      });
                    }}
                    onBlur={() => updateConfig((cfg) => cfg)}
                  />
                  <button
                    className="btn"
                    title="Browse folder"
                    onClick={() => handlePickPlatformPath(platform.id)}
                  >
                    <FolderOpen size={13} />
                  </button>
                </div>
              </div>
            ))}

            <div className="platform-card" style={{ marginTop: 16 }}>
              <div className="label">Git Sync Options</div>
              <label className="row" style={{ fontSize: 12, marginBottom: 6, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={workspace.config.autoCommit}
                  onChange={(e) =>
                    updateConfig((cfg) => {
                      cfg.autoCommit = e.target.checked;
                      return cfg;
                    })
                  }
                />
                Auto-commit on Publish & Sync
              </label>
              <label className="row" style={{ fontSize: 12, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={workspace.config.autoPush}
                  onChange={(e) =>
                    updateConfig((cfg) => {
                      cfg.autoPush = e.target.checked;
                      return cfg;
                    })
                  }
                />
                Auto-push to remote
              </label>
              <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 8, wordBreak: 'break-all' }}>
                <div>
                  Remote:{' '}
                  <code>
                    {workspace.git.remoteUrl || workspace.config.repoUrl || 'Local only (no remote)'}
                  </code>
                </div>
                <div style={{ marginTop: 4 }}>
                  Branch: <code>{workspace.git.branch || 'N/A'}</code> • Changed:{' '}
                  {workspace.git.changedFiles.length}
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}

      {statusMsg && (
        <div className={`status-banner ${statusError ? 'error' : ''}`}>{statusMsg}</div>
      )}

      {showNewAgentModal && (
        <div className="modal-backdrop" onClick={() => setShowNewAgentModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="topbar space-between">
              <strong>Choose Agent Creation Mode</strong>
              <button className="btn" onClick={() => setShowNewAgentModal(false)}>
                Close
              </button>
            </div>
            <div className="modal-body">
              <div className="row" style={{ gap: 10, marginBottom: 16 }}>
                <button className="btn btn-primary" onClick={startCustomStructured}>
                  Create Custom Structured Agent
                </button>
                <button className="btn" onClick={startRawMarkdown}>
                  Create Raw Markdown Agent
                </button>
              </div>
              <div className="label">Or Create from Role Template (Technology-Independent)</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                {templates.map((tpl) => (
                  <button
                    key={tpl.id}
                    className="platform-card"
                    style={{ textAlign: 'left', cursor: 'pointer' }}
                    onClick={() => startFromTemplate(tpl.id)}
                  >
                    <div className="space-between">
                      <strong>{tpl.name}</strong>
                      <span style={{ fontSize: 11, color: 'var(--muted)' }}>v{tpl.version}</span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                      {tpl.description}
                    </div>
                    <div style={{ fontSize: 11, color: '#93c5fd', marginTop: 6 }}>
                      Use: {tpl.whenToUse[0]}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {showPrinciples && <PrinciplesModal onClose={() => setShowPrinciples(false)} />}

      {previewData && (
        <div className="modal-backdrop" onClick={() => setPreviewData(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="topbar space-between">
              <strong>Side-Effect-Free Preview & Platform Compatibility</strong>
              <button className="btn" onClick={() => setPreviewData(null)}>
                Close
              </button>
            </div>
            <div className="modal-body">
              <div className="platform-card" style={{ marginBottom: 16 }}>
                <strong>Platform Compatibility Report</strong>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 8 }}>
                  {previewData.compatibility.map((rep) => (
                    <div key={rep.platformId} style={{ fontSize: 12, border: '1px solid var(--border)', padding: 8, borderRadius: 6 }}>
                      <div className="space-between">
                        <strong>{rep.label}</strong>
                        <code>{rep.overall}</code>
                      </div>
                      <ul style={{ margin: '6px 0 0', paddingLeft: 16, color: 'var(--muted)', fontSize: 11 }}>
                        {rep.items.map((item) => (
                          <li key={item.feature}>
                            <strong>{item.feature}</strong> [{item.level}]: {item.detail}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ marginBottom: 18 }}>
                <h3 style={{ margin: '0 0 6px' }}>Compiled Canonical Markdown (agents/{previewData.compiled.id}.md)</h3>
                <pre>{previewData.compiled.prompt}</pre>
              </div>

              {previewData.previews.map((p) => (
                <div key={p.platformId} style={{ marginBottom: 20 }}>
                  <h3 style={{ margin: '0 0 6px' }}>{p.label}</h3>
                  <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 8 }}>
                    {p.notes.join(' • ')}
                  </div>
                  {p.files.map((f) => (
                    <div key={f.relativePath} style={{ marginBottom: 10 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                        {f.relativePath}
                      </div>
                      <pre>{f.content}</pre>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
