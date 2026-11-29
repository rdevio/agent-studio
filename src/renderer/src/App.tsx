import { useEffect, useState } from 'react';
import {
  Bot,
  Eye,
  FileText,
  FolderGit2,
  FolderOpen,
  GitPullRequest,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  CanonicalAgent,
  Capability,
  GeneratedPreview,
  ModelTier,
  PlatformId,
  StudioConfig,
  WorkspaceState,
} from '@shared/types';

const ALL_CAPABILITIES: Array<{ id: Capability; label: string }> = [
  { id: 'read', label: 'Read Files' },
  { id: 'edit', label: 'Edit Files' },
  { id: 'write', label: 'Create Files' },
  { id: 'shell', label: 'Shell / Terminal' },
  { id: 'search', label: 'Code Search' },
  { id: 'web', label: 'Web Search' },
];

const EMPTY_AGENT: CanonicalAgent = {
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
  const [draft, setDraft] = useState<CanonicalAgent>(EMPTY_AGENT);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [previews, setPreviews] = useState<GeneratedPreview[] | null>(null);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [statusError, setStatusError] = useState<boolean>(false);
  const [busy, setBusy] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);

  useEffect(() => {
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
        setSelectedId(state.agents[0].id);
        setDraft(state.agents[0]);
      } else {
        setSelectedId(null);
        setDraft(EMPTY_AGENT);
      }
      setStatusMsg(`Opened repository: ${state.repoPath}`);
    } catch (err) {
      setStatusMsg(`Error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(false);
    }
  }

  function selectAgent(agent: CanonicalAgent) {
    setSelectedId(agent.id);
    setDraft({ ...agent });
  }

  function handleNewAgent() {
    setSelectedId(null);
    setDraft({ ...EMPTY_AGENT });
  }

  function toggleCapability(cap: Capability) {
    setDraft((prev) => {
      const exists = prev.capabilities.includes(cap);
      return {
        ...prev,
        capabilities: exists
          ? prev.capabilities.filter((c) => c !== cap)
          : [...prev.capabilities, cap],
      };
    });
  }

  function toggleSkill(skillName: string) {
    setDraft((prev) => {
      const exists = prev.skills.includes(skillName);
      return {
        ...prev,
        skills: exists ? prev.skills.filter((s) => s !== skillName) : [...prev.skills, skillName],
      };
    });
  }

  function toggleDoc(relPath: string) {
    setDraft((prev) => {
      const exists = prev.docs.includes(relPath);
      return {
        ...prev,
        docs: exists ? prev.docs.filter((d) => d !== relPath) : [...prev.docs, relPath],
      };
    });
  }

  async function handleSaveAgentAndSync() {
    if (!workspace) return;
    setBusy(true);
    try {
      const nextState = await window.studio.saveAgent(workspace.repoPath, draft);
      const syncRes = await window.studio.syncNow(
        workspace.repoPath,
        `chore(agent-studio): update ${draft.id || draft.name}`,
      );
      setWorkspace(syncRes.state);
      const saved = nextState.agents.find((a) => a.id === draft.id) ?? syncRes.state.agents[0];
      if (saved) {
        setSelectedId(saved.id);
        setDraft(saved);
      }
      const syncedCount = syncRes.results.filter((r) => r.success).length;
      setStatusMsg(
        `Saved in Git repo & synced to ${syncedCount} platform(s). ${syncRes.gitOutput ?? ''}`,
      );
    } catch (err) {
      setStatusMsg(`Sync failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteAgent() {
    if (!workspace || !selectedId) return;
    setBusy(true);
    try {
      const state = await window.studio.deleteAgent(workspace.repoPath, selectedId);
      setWorkspace(state);
      if (state.agents.length > 0) {
        setSelectedId(state.agents[0].id);
        setDraft(state.agents[0]);
      } else {
        handleNewAgent();
      }
      setStatusMsg(`Deleted agent ${selectedId}`);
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
    setDraft((prev) => ({
      ...prev,
      skills: prev.skills.includes(skill.name) ? prev.skills : [...prev.skills, skill.name],
    }));
    setStatusMsg(`Attached skill "${skill.name}" into ${workspace.repoPath}/skills/`);
  }

  async function handleAttachDocFile() {
    if (!workspace) return;
    const file = await window.studio.pickFile();
    if (!file) return;
    const doc = await window.studio.attachDocFile(workspace.repoPath, file);
    const refreshed = await window.studio.openRepo(workspace.repoPath);
    setWorkspace(refreshed);
    setDraft((prev) => ({
      ...prev,
      docs: prev.docs.includes(doc.relativePath) ? prev.docs : [...prev.docs, doc.relativePath],
    }));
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

  async function handlePreview() {
    if (!workspace) return;
    await window.studio.saveAgent(workspace.repoPath, draft);
    const data = await window.studio.previewSync(workspace.repoPath);
    setPreviews(data);
  }

  async function handleGitPull() {
    if (!workspace) return;
    setBusy(true);
    try {
      const res = await window.studio.gitPull(workspace.repoPath);
      setWorkspace(res.state);
      setStatusMsg(`Git Pull & Local Sync complete: ${res.output || 'Up to date'}`);
    } catch (err) {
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

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <Bot size={18} color="#60a5fa" />
          Agent Studio
        </div>

        <input
          className="input"
          style={{ maxWidth: 280 }}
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
          style={{ maxWidth: 260 }}
          value={remoteUrlInput}
          onChange={(e) => setRemoteUrlInput(e.target.value)}
          placeholder="Optional Git Remote URL (to clone)"
        />

        <button className="btn btn-primary" disabled={busy} onClick={() => openRepository()}>
          <FolderGit2 size={14} /> Open / Init Git
        </button>

        {workspace && (
          <>
            <button className="btn" disabled={busy} onClick={handleGitPull}>
              <GitPullRequest size={14} /> Pull & Sync
            </button>
            <button className="btn" disabled={busy} onClick={handleImportOpenCode}>
              <Upload size={14} /> Import OpenCode
            </button>
          </>
        )}
      </header>

      {!workspace ? (
        <div style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>
          <h2>Connect a Git Repository to Start</h2>
          <p>
            Choose a local Git folder or enter a remote Git URL above. Agent Studio stores canonical
            agents, skills, and docs in Git and syncs them to your selected platforms.
          </p>
        </div>
      ) : (
        <div className="main-grid">
          <aside className="sidebar">
            <div className="space-between" style={{ marginBottom: 12 }}>
              <span className="label" style={{ marginBottom: 0 }}>
                Agents ({workspace.agents.length})
              </span>
              <button className="btn" onClick={handleNewAgent}>
                <Plus size={13} /> New
              </button>
            </div>

            {workspace.agents.map((agent) => (
              <button
                key={agent.id}
                className={`agent-item ${selectedId === agent.id ? 'active' : ''}`}
                onClick={() => selectAgent(agent)}
              >
                <div style={{ fontWeight: 600, fontSize: 13 }}>{agent.name}</div>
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
            ))}
          </aside>

          <main className="editor-pane">
            <div className="space-between" style={{ marginBottom: 16 }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>
                {selectedId ? `Edit Agent: ${draft.id}` : 'Create New Agent'}
              </h2>
              <div className="row">
                {selectedId && (
                  <button className="btn btn-danger" disabled={busy} onClick={handleDeleteAgent}>
                    <Trash2 size={14} /> Delete
                  </button>
                )}
                <button className="btn" disabled={busy} onClick={handlePreview}>
                  <Eye size={14} /> Preview Output
                </button>
                <button
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={handleSaveAgentAndSync}
                >
                  <Save size={14} /> Save & Sync
                </button>
              </div>
            </div>

            <div className="row" style={{ gap: 12 }}>
              <div className="field" style={{ flex: 1 }}>
                <label className="label">Agent ID / Name</label>
                <input
                  className="input"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, id: e.target.value, name: e.target.value })}
                />
              </div>

              <div className="field" style={{ width: 180 }}>
                <label className="label">Model Tier</label>
                <select
                  className="select"
                  value={draft.tier}
                  onChange={(e) => setDraft({ ...draft, tier: e.target.value as ModelTier })}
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
                value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                placeholder="What does this agent specialize in?"
              />
            </div>

            <div className="field">
              <label className="label">Capabilities</label>
              <div className="chip-grid">
                {ALL_CAPABILITIES.map((cap) => {
                  const selected = draft.capabilities.includes(cap.id);
                  return (
                    <button
                      key={cap.id}
                      type="button"
                      className={`chip ${selected ? 'selected' : ''}`}
                      onClick={() => toggleCapability(cap.id)}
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
                  {draft.skills.length})
                </label>
                <button className="btn" onClick={handleAttachSkillFolder}>
                  <Plus size={12} /> Attach Skill Folder
                </button>
              </div>
              <div className="chip-grid">
                {workspace.skills.length === 0 ? (
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                    No skills in repo/skills yet.
                  </span>
                ) : (
                  workspace.skills.map((s) => (
                    <button
                      key={s.name}
                      type="button"
                      className={`chip ${draft.skills.includes(s.name) ? 'selected' : ''}`}
                      onClick={() => toggleSkill(s.name)}
                    >
                      {s.name}
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="field">
              <div className="space-between" style={{ marginBottom: 6 }}>
                <label className="label" style={{ marginBottom: 0 }}>
                  <FileText size={12} style={{ verticalAlign: 'middle' }} /> Attached Docs (
                  {draft.docs.length})
                </label>
                <button className="btn" onClick={handleAttachDocFile}>
                  <Plus size={12} /> Attach Doc File
                </button>
              </div>
              <div className="chip-grid">
                {workspace.docs.length === 0 ? (
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                    No docs in repo/docs yet.
                  </span>
                ) : (
                  workspace.docs.map((d) => (
                    <button
                      key={d.relativePath}
                      type="button"
                      className={`chip ${draft.docs.includes(d.relativePath) ? 'selected' : ''}`}
                      onClick={() => toggleDoc(d.relativePath)}
                    >
                      {d.name}
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="field">
              <label className="label">System Prompt (Markdown)</label>
              <textarea
                className="textarea"
                rows={12}
                value={draft.prompt}
                onChange={(e) => setDraft({ ...draft, prompt: e.target.value })}
                placeholder="Write the agent instructions..."
              />
            </div>
          </main>

          <aside className="targets-pane">
            <div className="space-between" style={{ marginBottom: 12 }}>
              <span className="label" style={{ marginBottom: 0 }}>
                Target Platforms
              </span>
              <button
                className="btn"
                disabled={busy || syncingAll}
                onClick={handleSyncAll}
              >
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
                Auto-commit on Save & Sync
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

      {previews && (
        <div className="modal-backdrop" onClick={() => setPreviews(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="topbar space-between">
              <strong>Generated Platform Output Preview</strong>
              <button className="btn" onClick={() => setPreviews(null)}>
                Close
              </button>
            </div>
            <div className="modal-body">
              {previews.map((p) => (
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
