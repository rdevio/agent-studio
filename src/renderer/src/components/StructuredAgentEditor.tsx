import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  FileText,
  Plus,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  AgentSpecification,
  Capability,
  DocEntry,
  ModelTier,
  PermissionDecision,
  SkillEntry,
  ValidationFinding,
} from '@shared/types';
import { ValidationPanel } from './ValidationPanel';

interface Props {
  spec: AgentSpecification;
  isExisting: boolean;
  skills: SkillEntry[];
  docs: DocEntry[];
  findings: ValidationFinding[];
  busy: boolean;
  onChange: (next: AgentSpecification) => void;
  onAttachSkill: () => void;
  onAttachDoc: () => void;
  onPreview: () => void;
  onValidate: () => void;
  onPublish: () => void;
  onConvertToRaw: () => void;
  onDelete?: () => void;
}

const CAPABILITIES: Array<{ id: Capability; label: string }> = [
  { id: 'read', label: 'Read Files' },
  { id: 'edit', label: 'Edit Files' },
  { id: 'write', label: 'Write Files' },
  { id: 'shell', label: 'Shell / Terminal' },
  { id: 'search', label: 'Code Search' },
  { id: 'web', label: 'Web Search' },
];

const SECTIONS = [
  { id: 'identity', label: '1. Identity & Role' },
  { id: 'responsibilities', label: '2. Responsibilities & Boundaries' },
  { id: 'context', label: '3. Context & Knowledge' },
  { id: 'permissions', label: '4. Tools & Permissions' },
  { id: 'workflow', label: '5. Execution Workflow' },
  { id: 'contracts', label: '6. Input & Output Contracts' },
  { id: 'verification', label: '7. Verification & Escalation' },
  { id: 'validation', label: '8. Preview & Validation' },
] as const;

type SectionId = (typeof SECTIONS)[number]['id'];

function linesToArray(text: string): string[] {
  return text.split('\n').map((l) => l.trim()).filter(Boolean);
}

function arrayToLines(items: string[]): string {
  return items.join('\n');
}

export function StructuredAgentEditor({
  spec,
  isExisting,
  skills,
  docs,
  findings,
  busy,
  onChange,
  onAttachSkill,
  onAttachDoc,
  onPreview,
  onValidate,
  onPublish,
  onConvertToRaw,
  onDelete,
}: Props) {
  const [section, setSection] = useState<SectionId>('identity');
  const errorCount = findings.filter((f) => f.severity === 'error').length;

  const update = (mutator: (draft: AgentSpecification) => void) => {
    const next = structuredClone(spec);
    mutator(next);
    onChange(next);
  };

  return (
    <div>
      <div className="space-between" style={{ marginBottom: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 18 }}>
            {isExisting ? `Structured Agent: ${spec.identity.id}` : 'New Structured Agent'}
          </h2>
          <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
            Mode: <code>{spec.mode}</code>
            {spec.templateId ? ` • Template: ${spec.templateId} v${spec.templateVersion}` : ''}
            {' • '}Schema v{spec.schemaVersion}
          </div>
        </div>

        <div className="row">
          {isExisting && onDelete && (
            <button className="btn btn-danger" disabled={busy} onClick={onDelete}>
              <Trash2 size={14} /> Delete
            </button>
          )}
          {isExisting && (
            <button
              className="btn"
              disabled={busy}
              title="Detach structured spec and edit compiled Markdown directly"
              onClick={onConvertToRaw}
            >
              Convert to Raw
            </button>
          )}
          <button className="btn" disabled={busy} onClick={onValidate}>
            <ShieldAlert size={14} /> Validate
          </button>
          <button className="btn" disabled={busy} onClick={onPreview}>
            <Eye size={14} /> Preview (No Save)
          </button>
          <button
            className="btn btn-primary"
            disabled={busy || errorCount > 0}
            title={errorCount > 0 ? 'Resolve validation errors before publishing' : 'Compile, save, and sync'}
            onClick={onPublish}
          >
            <Save size={14} /> Publish & Sync
          </button>
        </div>
      </div>

      <div className="chip-grid" style={{ marginBottom: 16 }}>
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            type="button"
            className={`chip ${section === s.id ? 'selected' : ''}`}
            onClick={() => setSection(s.id)}
          >
            {s.label}
          </button>
        ))}
      </div>

      {section === 'identity' && (
        <div>
          <div className="row" style={{ gap: 12 }}>
            <div className="field" style={{ flex: 1 }}>
              <label className="label">Agent ID (Required)</label>
              <input
                className="input"
                value={spec.identity.id}
                onChange={(e) => update((d) => { d.identity.id = e.target.value; })}
              />
            </div>
            <div className="field" style={{ flex: 1 }}>
              <label className="label">Display Name</label>
              <input
                className="input"
                value={spec.identity.name}
                onChange={(e) => update((d) => { d.identity.name = e.target.value; })}
              />
            </div>
            <div className="field" style={{ width: 160 }}>
              <label className="label">Role</label>
              <input
                className="input"
                value={spec.identity.role}
                onChange={(e) => update((d) => { d.identity.role = e.target.value; })}
              />
            </div>
            <div className="field" style={{ width: 160 }}>
              <label className="label">Model Tier</label>
              <select
                className="select"
                value={spec.identity.tier}
                onChange={(e) => update((d) => { d.identity.tier = e.target.value as ModelTier; })}
              >
                <option value="fast">Fast</option>
                <option value="balanced">Balanced</option>
                <option value="deep">Deep</option>
              </select>
            </div>
          </div>

          <div className="field">
            <label className="label">Description (Required)</label>
            <input
              className="input"
              value={spec.identity.description}
              onChange={(e) => update((d) => { d.identity.description = e.target.value; })}
              placeholder="Concise summary used by platforms to route tasks"
            />
          </div>

          <div className="field">
            <label className="label">Primary Objective</label>
            <textarea
              className="textarea"
              rows={3}
              value={spec.identity.objective}
              onChange={(e) => update((d) => { d.identity.objective = e.target.value; })}
            />
          </div>

          <div className="row" style={{ gap: 12 }}>
            <div className="field" style={{ flex: 1 }}>
              <label className="label">When to Use (one per line)</label>
              <textarea
                className="textarea"
                rows={4}
                value={arrayToLines(spec.triggers.whenToUse)}
                onChange={(e) => update((d) => { d.triggers.whenToUse = linesToArray(e.target.value); })}
              />
            </div>
            <div className="field" style={{ flex: 1 }}>
              <label className="label">When NOT to Use (one per line)</label>
              <textarea
                className="textarea"
                rows={4}
                value={arrayToLines(spec.triggers.whenNotToUse)}
                onChange={(e) => update((d) => { d.triggers.whenNotToUse = linesToArray(e.target.value); })}
              />
            </div>
          </div>
        </div>
      )}

      {section === 'responsibilities' && (
        <div>
          <div className="field">
            <label className="label">Responsibilities (one per line)</label>
            <textarea
              className="textarea"
              rows={6}
              value={arrayToLines(spec.responsibilities.items)}
              onChange={(e) => update((d) => { d.responsibilities.items = linesToArray(e.target.value); })}
            />
          </div>
          <div className="row" style={{ gap: 12 }}>
            <div className="field" style={{ flex: 1 }}>
              <label className="label">Expected Ownership</label>
              <input
                className="input"
                value={spec.responsibilities.ownership}
                onChange={(e) => update((d) => { d.responsibilities.ownership = e.target.value; })}
              />
            </div>
            <div className="field" style={{ flex: 1 }}>
              <label className="label">Scope of Work</label>
              <input
                className="input"
                value={spec.responsibilities.scope}
                onChange={(e) => update((d) => { d.responsibilities.scope = e.target.value; })}
              />
            </div>
          </div>
          <div className="row" style={{ gap: 12 }}>
            <div className="field" style={{ flex: 1 }}>
              <label className="label">Non-Goals (one per line)</label>
              <textarea
                className="textarea"
                rows={4}
                value={arrayToLines(spec.boundaries.nonGoals)}
                onChange={(e) => update((d) => { d.boundaries.nonGoals = linesToArray(e.target.value); })}
              />
            </div>
            <div className="field" style={{ flex: 1 }}>
              <label className="label">Forbidden Actions (one per line)</label>
              <textarea
                className="textarea"
                rows={4}
                value={arrayToLines(spec.boundaries.forbiddenActions)}
                onChange={(e) => update((d) => { d.boundaries.forbiddenActions = linesToArray(e.target.value); })}
              />
            </div>
          </div>
          <div className="field">
            <label className="label">Decisions Requiring Human Approval (one per line)</label>
            <textarea
              className="textarea"
              rows={3}
              value={arrayToLines(spec.boundaries.humanApprovalRequired)}
              onChange={(e) => update((d) => { d.boundaries.humanApprovalRequired = linesToArray(e.target.value); })}
            />
          </div>
        </div>
      )}

      {section === 'context' && (
        <div>
          <div className="field">
            <div className="space-between" style={{ marginBottom: 6 }}>
              <label className="label" style={{ marginBottom: 0 }}>
                <Sparkles size={12} style={{ verticalAlign: 'middle' }} /> Attached Skills ({spec.context.skills.length})
              </label>
              <button className="btn" onClick={onAttachSkill}>
                <Plus size={12} /> Attach Skill Folder
              </button>
            </div>
            <div className="chip-grid">
              {skills.map((s) => (
                <button
                  key={s.name}
                  type="button"
                  className={`chip ${spec.context.skills.includes(s.name) ? 'selected' : ''}`}
                  onClick={() =>
                    update((d) => {
                      d.context.skills = d.context.skills.includes(s.name)
                        ? d.context.skills.filter((x) => x !== s.name)
                        : [...d.context.skills, s.name];
                    })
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
                <FileText size={12} style={{ verticalAlign: 'middle' }} /> Attached Docs ({spec.context.docs.length})
              </label>
              <button className="btn" onClick={onAttachDoc}>
                <Plus size={12} /> Attach Doc File
              </button>
            </div>
            <div className="chip-grid">
              {docs.map((doc) => (
                <button
                  key={doc.relativePath}
                  type="button"
                  className={`chip ${spec.context.docs.includes(doc.relativePath) ? 'selected' : ''}`}
                  onClick={() =>
                    update((d) => {
                      d.context.docs = d.context.docs.includes(doc.relativePath)
                        ? d.context.docs.filter((x) => x !== doc.relativePath)
                        : [...d.context.docs, doc.relativePath];
                    })
                  }
                >
                  {doc.name}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <label className="label">Context Loading Instructions</label>
            <textarea
              className="textarea"
              rows={3}
              value={spec.context.loadingInstructions}
              onChange={(e) => update((d) => { d.context.loadingInstructions = e.target.value; })}
            />
          </div>

          <div className="field">
            <label className="label">Custom Instructions (Preserved in Compiled Output)</label>
            <textarea
              className="textarea"
              rows={5}
              value={spec.customInstructions}
              onChange={(e) => update((d) => { d.customInstructions = e.target.value; })}
              placeholder="Any additional project-specific instructions..."
            />
          </div>
        </div>
      )}

      {section === 'permissions' && (
        <div>
          <label className="row" style={{ marginBottom: 14, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={spec.permissions.readOnly}
              onChange={(e) =>
                update((d) => {
                  d.permissions.readOnly = e.target.checked;
                  if (e.target.checked) {
                    d.permissions.fileEdit = 'deny';
                    d.permissions.fileWrite = 'deny';
                    d.permissions.capabilities = d.permissions.capabilities.filter(
                      (c) => c !== 'edit' && c !== 'write',
                    );
                  }
                })
              }
            />
            <strong style={{ fontSize: 13 }}>Read-Only Role (Enforces no file edit/write)</strong>
          </label>

          <div className="field">
            <label className="label">Capabilities</label>
            <div className="chip-grid">
              {CAPABILITIES.map((cap) => {
                const selected = spec.permissions.capabilities.includes(cap.id);
                return (
                  <button
                    key={cap.id}
                    type="button"
                    className={`chip ${selected ? 'selected' : ''}`}
                    onClick={() =>
                      update((d) => {
                        d.permissions.capabilities = selected
                          ? d.permissions.capabilities.filter((c) => c !== cap.id)
                          : [...d.permissions.capabilities, cap.id];
                      })
                    }
                  >
                    {cap.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="row" style={{ gap: 12 }}>
            {(
              [
                ['fileEdit', 'File Edit'],
                ['fileWrite', 'File Write'],
                ['shell', 'Shell'],
                ['web', 'Web Access'],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="field" style={{ flex: 1 }}>
                <label className="label">{label}</label>
                <select
                  className="select"
                  value={spec.permissions[key]}
                  onChange={(e) =>
                    update((d) => {
                      d.permissions[key] = e.target.value as PermissionDecision;
                    })
                  }
                >
                  <option value="allow">allow</option>
                  <option value="ask">ask</option>
                  <option value="deny">deny</option>
                </select>
              </div>
            ))}
          </div>

          <div className="row" style={{ gap: 12 }}>
            <div className="field" style={{ flex: 1 }}>
              <label className="label">Allowed Command Patterns (one per line)</label>
              <textarea
                className="textarea"
                rows={4}
                value={arrayToLines(spec.permissions.allowedCommands)}
                onChange={(e) =>
                  update((d) => {
                    d.permissions.allowedCommands = linesToArray(e.target.value);
                  })
                }
                placeholder="git status*&#10;bun test*"
              />
            </div>
            <div className="field" style={{ flex: 1 }}>
              <label className="label">Denied Command Patterns (one per line)</label>
              <textarea
                className="textarea"
                rows={4}
                value={arrayToLines(spec.permissions.deniedCommands)}
                onChange={(e) =>
                  update((d) => {
                    d.permissions.deniedCommands = linesToArray(e.target.value);
                  })
                }
              />
            </div>
          </div>
        </div>
      )}

      {section === 'workflow' && (
        <div>
          <div className="space-between" style={{ marginBottom: 10 }}>
            <span className="label" style={{ marginBottom: 0 }}>
              Ordered Execution Steps ({spec.executionWorkflow.steps.length})
            </span>
            <button
              className="btn"
              onClick={() =>
                update((d) => {
                  const order = d.executionWorkflow.steps.length + 1;
                  d.executionWorkflow.steps.push({
                    id: `step-${Date.now()}`,
                    order,
                    title: `Step ${order}`,
                    instruction: '',
                  });
                })
              }
            >
              <Plus size={13} /> Add Step
            </button>
          </div>

          {spec.executionWorkflow.steps.map((step, idx) => (
            <div key={step.id} className="platform-card">
              <div className="space-between" style={{ marginBottom: 8 }}>
                <strong>
                  #{idx + 1} {step.title}
                </strong>
                <div className="row">
                  <button
                    className="btn"
                    disabled={idx === 0}
                    onClick={() =>
                      update((d) => {
                        const arr = d.executionWorkflow.steps;
                        [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
                        arr.forEach((s, i) => { s.order = i + 1; });
                      })
                    }
                  >
                    <ArrowUp size={12} />
                  </button>
                  <button
                    className="btn"
                    disabled={idx === spec.executionWorkflow.steps.length - 1}
                    onClick={() =>
                      update((d) => {
                        const arr = d.executionWorkflow.steps;
                        [arr[idx], arr[idx + 1]] = [arr[idx + 1], arr[idx]];
                        arr.forEach((s, i) => { s.order = i + 1; });
                      })
                    }
                  >
                    <ArrowDown size={12} />
                  </button>
                  <button
                    className="btn btn-danger"
                    onClick={() =>
                      update((d) => {
                        d.executionWorkflow.steps.splice(idx, 1);
                        d.executionWorkflow.steps.forEach((s, i) => { s.order = i + 1; });
                      })
                    }
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
              <div className="field">
                <input
                  className="input"
                  value={step.title}
                  onChange={(e) =>
                    update((d) => { d.executionWorkflow.steps[idx].title = e.target.value; })
                  }
                  placeholder="Step title"
                />
              </div>
              <div className="field" style={{ marginBottom: 6 }}>
                <textarea
                  className="textarea"
                  rows={2}
                  value={step.instruction}
                  onChange={(e) =>
                    update((d) => { d.executionWorkflow.steps[idx].instruction = e.target.value; })
                  }
                  placeholder="Step instruction"
                />
              </div>
              <label className="row" style={{ fontSize: 12, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={Boolean(step.requiresApproval)}
                  onChange={(e) =>
                    update((d) => {
                      d.executionWorkflow.steps[idx].requiresApproval = e.target.checked;
                    })
                  }
                />
                Human approval checkpoint
              </label>
            </div>
          ))}
        </div>
      )}

      {section === 'contracts' && (
        <div>
          <div className="row" style={{ gap: 12 }}>
            <div className="field" style={{ flex: 1 }}>
              <label className="label">Required Inputs (one per line)</label>
              <textarea
                className="textarea"
                rows={4}
                value={arrayToLines(spec.inputContract.requiredInputs)}
                onChange={(e) =>
                  update((d) => { d.inputContract.requiredInputs = linesToArray(e.target.value); })
                }
              />
            </div>
            <div className="field" style={{ flex: 1 }}>
              <label className="label">Optional Inputs (one per line)</label>
              <textarea
                className="textarea"
                rows={4}
                value={arrayToLines(spec.inputContract.optionalInputs)}
                onChange={(e) =>
                  update((d) => { d.inputContract.optionalInputs = linesToArray(e.target.value); })
                }
              />
            </div>
          </div>

          <div className="field">
            <label className="label">Behavior When Required Info Is Missing</label>
            <input
              className="input"
              value={spec.inputContract.missingInfoBehavior}
              onChange={(e) =>
                update((d) => { d.inputContract.missingInfoBehavior = e.target.value; })
              }
            />
          </div>

          <div className="row" style={{ gap: 12 }}>
            <div className="field" style={{ flex: 1 }}>
              <label className="label">Expected Deliverables (one per line)</label>
              <textarea
                className="textarea"
                rows={4}
                value={arrayToLines(spec.outputContract.deliverables)}
                onChange={(e) =>
                  update((d) => { d.outputContract.deliverables = linesToArray(e.target.value); })
                }
              />
            </div>
            <div className="field" style={{ flex: 1 }}>
              <label className="label">Required Report Sections (one per line)</label>
              <textarea
                className="textarea"
                rows={4}
                value={arrayToLines(spec.outputContract.requiredSections)}
                onChange={(e) =>
                  update((d) => { d.outputContract.requiredSections = linesToArray(e.target.value); })
                }
              />
            </div>
          </div>
        </div>
      )}

      {section === 'verification' && (
        <div>
          <div className="row" style={{ gap: 12 }}>
            <div className="field" style={{ flex: 1 }}>
              <label className="label">Acceptance Criteria (one per line)</label>
              <textarea
                className="textarea"
                rows={4}
                value={arrayToLines(spec.verification.acceptanceCriteria)}
                onChange={(e) =>
                  update((d) => { d.verification.acceptanceCriteria = linesToArray(e.target.value); })
                }
              />
            </div>
            <div className="field" style={{ flex: 1 }}>
              <label className="label">Required Quality Checks (one per line)</label>
              <textarea
                className="textarea"
                rows={4}
                value={arrayToLines(spec.verification.qualityChecks)}
                onChange={(e) =>
                  update((d) => { d.verification.qualityChecks = linesToArray(e.target.value); })
                }
              />
            </div>
          </div>

          <div className="field">
            <label className="label">Required Evidence Before Claiming Success</label>
            <textarea
              className="textarea"
              rows={3}
              value={arrayToLines(spec.verification.requiredEvidence)}
              onChange={(e) =>
                update((d) => { d.verification.requiredEvidence = linesToArray(e.target.value); })
              }
            />
          </div>

          <div className="row" style={{ gap: 12 }}>
            <div className="field" style={{ flex: 1 }}>
              <label className="label">Blocking / Escalation Conditions</label>
              <textarea
                className="textarea"
                rows={3}
                value={arrayToLines(spec.escalation.blockingConditions)}
                onChange={(e) =>
                  update((d) => { d.escalation.blockingConditions = linesToArray(e.target.value); })
                }
              />
            </div>
            <div className="field" style={{ width: 180 }}>
              <label className="label">Max Iterations</label>
              <input
                type="number"
                min={1}
                className="input"
                value={spec.escalation.maxIterations ?? ''}
                onChange={(e) =>
                  update((d) => {
                    d.escalation.maxIterations = e.target.value ? Number(e.target.value) : undefined;
                  })
                }
              />
            </div>
          </div>
        </div>
      )}

      {section === 'validation' && (
        <div>
          <p style={{ fontSize: 12, color: 'var(--muted)', marginTop: 0 }}>
            Validation runs deterministically without any AI model. Errors block publication;
            warnings remain visible for your review.
          </p>
          <ValidationPanel findings={findings} title="Agent Validation" />
        </div>
      )}
    </div>
  );
}
