import { useState } from 'react';
import { Plus, Save, ShieldAlert, Trash2, Users } from 'lucide-react';
import type {
  AgentTeam,
  CanonicalAgent,
  DocEntry,
  SkillEntry,
  TeamBlueprint,
  ValidationFinding,
  WorkflowTransition,
} from '@shared/types';
import { ValidationPanel } from './ValidationPanel';

interface Props {
  team: AgentTeam;
  isExisting: boolean;
  agents: CanonicalAgent[];
  skills: SkillEntry[];
  docs: DocEntry[];
  blueprints: TeamBlueprint[];
  findings: ValidationFinding[];
  busy: boolean;
  onChange: (next: AgentTeam) => void;
  onValidate: () => void;
  onSave: () => void;
  onDelete?: () => void;
  onCreateAgentFromTemplate: (templateId: string) => void;
}

export function TeamBuilder({
  team,
  isExisting,
  agents,
  skills,
  docs,
  blueprints,
  findings,
  busy,
  onChange,
  onValidate,
  onSave,
  onDelete,
  onCreateAgentFromTemplate,
}: Props) {
  const [selectedBlueprintId, setSelectedBlueprintId] = useState<string>(
    team.blueprintId || 'custom-team',
  );
  const activeBlueprint = blueprints.find((b) => b.id === selectedBlueprintId);
  const errorCount = findings.filter((f) => f.severity === 'error').length;

  const update = (mutator: (draft: AgentTeam) => void) => {
    const next = structuredClone(team);
    mutator(next);
    onChange(next);
  };

  function addTransition() {
    const src = team.agentIds[0] || '';
    const dst = team.agentIds[1] || 'human';
    const nextTr: WorkflowTransition = {
      id: `tr-${Date.now()}`,
      sourceAgentId: src,
      destinationAgentId: dst,
      condition: 'Stage complete',
      requiredOutputFromSource: ['Deliverable summary'],
      requiredInputForDestination: ['Deliverable summary'],
      handoffInstructions: '',
      isHumanCheckpoint: dst === 'human',
      isCompletionState: dst === 'human',
    };
    update((d) => {
      d.transitions.push(nextTr);
    });
  }

  return (
    <div>
      <div className="space-between" style={{ marginBottom: 14 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 18 }}>
            <Users size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            {isExisting ? `Team: ${team.name}` : 'New Agent Team'}
          </h2>
          <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
            Declarative collaboration & handoff design (no runtime execution engine)
          </div>
        </div>
        <div className="row">
          {isExisting && onDelete && (
            <button className="btn btn-danger" disabled={busy} onClick={onDelete}>
              <Trash2 size={14} /> Delete
            </button>
          )}
          <button className="btn" disabled={busy} onClick={onValidate}>
            <ShieldAlert size={14} /> Validate Team
          </button>
          <button
            className="btn btn-primary"
            disabled={busy || errorCount > 0}
            onClick={onSave}
          >
            <Save size={14} /> Save Team
          </button>
        </div>
      </div>

      {/* Blueprint reference */}
      <div className="platform-card" style={{ marginBottom: 14 }}>
        <div className="space-between" style={{ marginBottom: 8 }}>
          <label className="label" style={{ marginBottom: 0 }}>
            Optional Blueprint Starting Point
          </label>
          <select
            className="select"
            style={{ width: 240 }}
            value={selectedBlueprintId}
            onChange={(e) => setSelectedBlueprintId(e.target.value)}
          >
            {blueprints.map((bp) => (
              <option key={bp.id} value={bp.id}>
                {bp.name}
              </option>
            ))}
          </select>
        </div>
        {activeBlueprint && (
          <div style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.5 }}>
            <div>{activeBlueprint.description}</div>
            <div style={{ marginTop: 4 }}>
              <strong>Overhead:</strong> {activeBlueprint.contextTransferOverhead} •{' '}
              <strong>Complexity:</strong> {activeBlueprint.coordinationComplexity} •{' '}
              <strong>Oversight:</strong> {activeBlueprint.humanOversightRequirements}
            </div>
            {activeBlueprint.roles.length > 0 && (
              <div className="row" style={{ marginTop: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 11 }}>Missing a blueprint role?</span>
                {activeBlueprint.roles.map((r) => {
                  const exists = agents.some((a) => a.id === r.templateId);
                  if (exists) return null;
                  return (
                    <button
                      key={r.templateId}
                      className="btn"
                      onClick={() => onCreateAgentFromTemplate(r.templateId)}
                    >
                      <Plus size={12} /> Create {r.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="row" style={{ gap: 12 }}>
        <div className="field" style={{ flex: 1 }}>
          <label className="label">Team ID</label>
          <input
            className="input"
            value={team.id}
            onChange={(e) => update((d) => { d.id = e.target.value; })}
          />
        </div>
        <div className="field" style={{ flex: 1 }}>
          <label className="label">Team Name</label>
          <input
            className="input"
            value={team.name}
            onChange={(e) => update((d) => { d.name = e.target.value; })}
          />
        </div>
        <div className="field" style={{ width: 160 }}>
          <label className="label">Max Iterations</label>
          <input
            type="number"
            min={1}
            className="input"
            value={team.maxWorkflowIterations ?? ''}
            onChange={(e) =>
              update((d) => {
                d.maxWorkflowIterations = e.target.value ? Number(e.target.value) : undefined;
              })
            }
          />
        </div>
      </div>

      <div className="field">
        <label className="label">Team Objective</label>
        <input
          className="input"
          value={team.objective}
          onChange={(e) => update((d) => { d.objective = e.target.value; })}
          placeholder="What shared goal does this team accomplish?"
        />
      </div>

      <div className="field">
        <label className="label">Team Members (Existing Agents — Reusable Across Teams)</label>
        <div className="chip-grid">
          {agents.map((a) => {
            const selected = team.agentIds.includes(a.id);
            return (
              <button
                key={a.id}
                type="button"
                className={`chip ${selected ? 'selected' : ''}`}
                onClick={() =>
                  update((d) => {
                    d.agentIds = selected
                      ? d.agentIds.filter((id) => id !== a.id)
                      : [...d.agentIds, a.id];
                  })
                }
              >
                {a.name}
              </button>
            );
          })}
        </div>
      </div>

      <div className="row" style={{ gap: 12 }}>
        <div className="field" style={{ flex: 1 }}>
          <label className="label">Shared Skills</label>
          <div className="chip-grid">
            {skills.map((s) => (
              <button
                key={s.name}
                type="button"
                className={`chip ${team.sharedSkills.includes(s.name) ? 'selected' : ''}`}
                onClick={() =>
                  update((d) => {
                    d.sharedSkills = d.sharedSkills.includes(s.name)
                      ? d.sharedSkills.filter((x) => x !== s.name)
                      : [...d.sharedSkills, s.name];
                  })
                }
              >
                {s.name}
              </button>
            ))}
          </div>
        </div>

        <div className="field" style={{ flex: 1 }}>
          <label className="label">Shared Documentation</label>
          <div className="chip-grid">
            {docs.map((doc) => (
              <button
                key={doc.relativePath}
                type="button"
                className={`chip ${team.sharedDocs.includes(doc.relativePath) ? 'selected' : ''}`}
                onClick={() =>
                  update((d) => {
                    d.sharedDocs = d.sharedDocs.includes(doc.relativePath)
                      ? d.sharedDocs.filter((x) => x !== doc.relativePath)
                      : [...d.sharedDocs, doc.relativePath];
                  })
                }
              >
                {doc.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Declarative Workflow Designer */}
      <div className="field" style={{ marginTop: 8 }}>
        <div className="space-between" style={{ marginBottom: 8 }}>
          <label className="label" style={{ marginBottom: 0 }}>
            Declarative Workflow Transitions & Handoff Contracts ({team.transitions.length})
          </label>
          <button className="btn" onClick={addTransition}>
            <Plus size={12} /> Add Transition
          </button>
        </div>

        {team.transitions.map((tr, idx) => (
          <div key={tr.id} className="platform-card">
            <div className="space-between" style={{ marginBottom: 8 }}>
              <div className="row" style={{ flex: 1 }}>
                <select
                  className="select"
                  style={{ maxWidth: 180 }}
                  value={tr.sourceAgentId}
                  onChange={(e) =>
                    update((d) => { d.transitions[idx].sourceAgentId = e.target.value; })
                  }
                >
                  <option value="">-- Source --</option>
                  {team.agentIds.map((id) => (
                    <option key={id} value={id}>
                      {id}
                    </option>
                  ))}
                </select>
                <span>→</span>
                <select
                  className="select"
                  style={{ maxWidth: 180 }}
                  value={tr.destinationAgentId}
                  onChange={(e) =>
                    update((d) => { d.transitions[idx].destinationAgentId = e.target.value; })
                  }
                >
                  <option value="">-- Destination --</option>
                  {team.agentIds.map((id) => (
                    <option key={id} value={id}>
                      {id}
                    </option>
                  ))}
                  <option value="human">human</option>
                </select>
              </div>
              <button
                className="btn btn-danger"
                onClick={() => update((d) => { d.transitions.splice(idx, 1); })}
              >
                <Trash2 size={12} />
              </button>
            </div>

            <div className="row" style={{ gap: 10, marginBottom: 8 }}>
              <input
                className="input"
                value={tr.condition}
                onChange={(e) => update((d) => { d.transitions[idx].condition = e.target.value; })}
                placeholder="Transition condition (e.g. Verdict == APPROVED)"
              />
              <input
                type="number"
                min={1}
                className="input"
                style={{ width: 130 }}
                value={tr.maxIterations ?? ''}
                onChange={(e) =>
                  update((d) => {
                    d.transitions[idx].maxIterations = e.target.value
                      ? Number(e.target.value)
                      : undefined;
                  })
                }
                placeholder="Max loops"
              />
            </div>

            <div className="row" style={{ gap: 10, marginBottom: 8 }}>
              <input
                className="input"
                value={tr.requiredOutputFromSource.join(', ')}
                onChange={(e) =>
                  update((d) => {
                    d.transitions[idx].requiredOutputFromSource = e.target.value
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean);
                  })
                }
                placeholder="Required output from source (comma-separated)"
              />
              <input
                className="input"
                value={tr.requiredInputForDestination.join(', ')}
                onChange={(e) =>
                  update((d) => {
                    d.transitions[idx].requiredInputForDestination = e.target.value
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean);
                  })
                }
                placeholder="Required input for destination (comma-separated)"
              />
            </div>

            <div className="row" style={{ gap: 14, fontSize: 12 }}>
              <label className="row" style={{ cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={tr.isHumanCheckpoint}
                  onChange={(e) =>
                    update((d) => { d.transitions[idx].isHumanCheckpoint = e.target.checked; })
                  }
                />
                Human Approval Checkpoint
              </label>
              <label className="row" style={{ cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={tr.isCompletionState}
                  onChange={(e) =>
                    update((d) => { d.transitions[idx].isCompletionState = e.target.checked; })
                  }
                />
                Completion State
              </label>
            </div>
          </div>
        ))}
      </div>

      <ValidationPanel findings={findings} title="Team & Workflow Validation" />
    </div>
  );
}
