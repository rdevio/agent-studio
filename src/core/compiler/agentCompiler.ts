import type { AgentSpecification, CanonicalAgent, Capability } from '@shared/types';
import { toLF } from '../fsUtils';

function renderBulletSection(title: string, items: string[]): string | null {
  const clean = items.map((s) => s.trim()).filter(Boolean);
  if (clean.length === 0) return null;
  return `## ${title}\n${clean.map((item) => `- ${item}`).join('\n')}`;
}

function renderKeyValueSection(
  title: string,
  entries: Array<{ label: string; value?: string | string[] }>,
): string | null {
  const lines: string[] = [];
  for (const entry of entries) {
    if (Array.isArray(entry.value)) {
      const clean = entry.value.map((s) => s.trim()).filter(Boolean);
      if (clean.length > 0) {
        lines.push(`**${entry.label}:**`);
        for (const item of clean) lines.push(`- ${item}`);
      }
    } else if (entry.value && entry.value.trim()) {
      lines.push(`**${entry.label}:** ${entry.value.trim()}`);
    }
  }
  if (lines.length === 0) return null;
  return `## ${title}\n${lines.join('\n')}`;
}

function deriveCapabilities(spec: AgentSpecification): Capability[] {
  const caps = new Set<Capability>(spec.permissions.capabilities);
  if (spec.permissions.readOnly) {
    caps.delete('edit');
    caps.delete('write');
  } else {
    if (spec.permissions.fileEdit === 'allow') caps.add('edit');
    if (spec.permissions.fileEdit === 'deny') caps.delete('edit');
    if (spec.permissions.fileWrite === 'allow') caps.add('write');
    if (spec.permissions.fileWrite === 'deny') caps.delete('write');
  }
  if (spec.permissions.shell === 'allow') caps.add('shell');
  if (spec.permissions.shell === 'deny') caps.delete('shell');
  if (spec.permissions.web === 'allow') caps.add('web');
  if (spec.permissions.web === 'deny') caps.delete('web');
  return Array.from(caps);
}

/**
 * Deterministically compiles a structured AgentSpecification into a CanonicalAgent.
 * Pure function: no LLM, no network, stable section ordering, omits empty optional sections.
 */
export function compileAgentSpec(spec: AgentSpecification): CanonicalAgent {
  const sections: string[] = [];

  if (spec.identity.objective.trim()) {
    sections.push(`## Objective\n${spec.identity.objective.trim()}`);
  }

  const triggersSec = renderKeyValueSection('Triggers', [
    { label: 'When to use', value: spec.triggers.whenToUse },
    { label: 'When not to use', value: spec.triggers.whenNotToUse },
  ]);
  if (triggersSec) sections.push(triggersSec);

  const respSec = renderKeyValueSection('Responsibilities', [
    { label: 'Role', value: spec.identity.role },
    { label: 'Ownership', value: spec.responsibilities.ownership },
    { label: 'Scope', value: spec.responsibilities.scope },
    { label: 'Core responsibilities', value: spec.responsibilities.items },
  ]);
  if (respSec) sections.push(respSec);

  const boundSec = renderKeyValueSection('Boundaries', [
    { label: 'Non-goals', value: spec.boundaries.nonGoals },
    { label: 'Forbidden actions', value: spec.boundaries.forbiddenActions },
    { label: 'Requires human approval', value: spec.boundaries.humanApprovalRequired },
    { label: 'Out of scope', value: spec.boundaries.outOfScope },
  ]);
  if (boundSec) sections.push(boundSec);

  const contextSec = renderKeyValueSection('Context & Knowledge', [
    { label: 'Project knowledge', value: spec.context.projectKnowledge },
    { label: 'Required references', value: spec.context.requiredReferences },
    { label: 'Loading instructions', value: spec.context.loadingInstructions },
  ]);
  if (contextSec) sections.push(contextSec);

  const inputSec = renderKeyValueSection('Input Contract', [
    { label: 'Required inputs', value: spec.inputContract.requiredInputs },
    { label: 'Optional inputs', value: spec.inputContract.optionalInputs },
    { label: 'Expected format', value: spec.inputContract.expectedFormat },
    { label: 'If required info is missing', value: spec.inputContract.missingInfoBehavior },
  ]);
  if (inputSec) sections.push(inputSec);

  const sortedSteps = [...spec.executionWorkflow.steps].sort((a, b) => a.order - b.order);
  if (sortedSteps.length > 0) {
    const stepLines = sortedSteps.map((s, idx) => {
      const parts = [`${idx + 1}. **${s.title.trim() || `Step ${idx + 1}`}**: ${s.instruction.trim()}`];
      if (s.condition?.trim()) parts.push(`   - Condition: ${s.condition.trim()}`);
      if (s.requiresApproval) parts.push(`   - Checkpoint: Requires human approval`);
      if (s.onFailure?.trim()) parts.push(`   - On failure: ${s.onFailure.trim()}`);
      return parts.join('\n');
    });
    sections.push(`## Execution Workflow\n${stepLines.join('\n')}`);
  }

  const outputSec = renderKeyValueSection('Output Contract', [
    { label: 'Deliverables', value: spec.outputContract.deliverables },
    { label: 'Output format', value: spec.outputContract.format },
    { label: 'Required sections', value: spec.outputContract.requiredSections },
    { label: 'Completion status', value: spec.outputContract.completionStatus },
  ]);
  if (outputSec) sections.push(outputSec);

  const verifySec = renderKeyValueSection('Verification', [
    { label: 'Acceptance criteria', value: spec.verification.acceptanceCriteria },
    { label: 'Quality checks', value: spec.verification.qualityChecks },
    { label: 'Definition of done', value: spec.verification.definitionOfDone },
    { label: 'Required evidence', value: spec.verification.requiredEvidence },
  ]);
  if (verifySec) sections.push(verifySec);

  const escSec = renderKeyValueSection('Escalation', [
    { label: 'Blocking conditions', value: spec.escalation.blockingConditions },
    { label: 'Ambiguity handling', value: spec.escalation.ambiguityHandling },
    { label: 'Conflicting requirements', value: spec.escalation.conflictingRequirements },
    { label: 'Human intervention', value: spec.escalation.humanIntervention },
    {
      label: 'Max iterations',
      value: spec.escalation.maxIterations !== undefined ? String(spec.escalation.maxIterations) : undefined,
    },
  ]);
  if (escSec) sections.push(escSec);

  if (spec.permissions.deniedCommands.length > 0) {
    const denied = renderBulletSection('Denied Commands', spec.permissions.deniedCommands);
    if (denied) sections.push(denied);
  }

  if (spec.customInstructions.trim()) {
    sections.push(`## Custom Instructions\n${toLF(spec.customInstructions).trim()}`);
  }

  const capabilities = deriveCapabilities(spec);
  const allowedCommands = spec.permissions.allowedCommands.map((c) => c.trim()).filter(Boolean);

  return {
    id: spec.identity.id.trim(),
    name: spec.identity.name.trim() || spec.identity.id.trim(),
    description: spec.identity.description.trim(),
    tier: spec.identity.tier,
    capabilities,
    allowedCommands: allowedCommands.length > 0 ? allowedCommands : undefined,
    skills: [...new Set(spec.context.skills.map((s) => s.trim()).filter(Boolean))],
    docs: [...new Set(spec.context.docs.map((d) => d.trim()).filter(Boolean))],
    targets: spec.identity.targets,
    prompt: sections.join('\n\n'),
  };
}
