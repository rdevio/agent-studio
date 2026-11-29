import type { AgentSpecification, CanonicalAgent, ValidationFinding } from '@shared/types';
import { slugify } from '../canonical';

export interface AgentValidationContext {
  existingAgentIds: string[];
  availableSkills: string[];
  availableDocs: string[];
  isNew?: boolean;
}

const PLACEHOLDER_RE = /\{\{[^}]+\}\}|<[A-Z_]{3,}>/;

export function validateAgentSpec(
  spec: AgentSpecification,
  ctx: AgentValidationContext,
): ValidationFinding[] {
  const findings: ValidationFinding[] = [];
  const id = spec.identity.id.trim();

  // 1. Structural Validation
  if (!id) {
    findings.push({
      ruleId: 'STRUCT_EMPTY_ID',
      severity: 'error',
      category: 'structural',
      field: 'identity.id',
      message: 'Agent ID is required.',
      suggestion: 'Provide a lowercase kebab-case identifier such as "code-reviewer".',
    });
  } else if (slugify(id) !== id) {
    findings.push({
      ruleId: 'STRUCT_INVALID_ID',
      severity: 'warning',
      category: 'structural',
      field: 'identity.id',
      message: `Agent ID "${id}" is not normalized kebab-case.`,
      suggestion: `Use "${slugify(id)}" for consistent cross-platform filenames.`,
    });
  }

  if (ctx.isNew && id && ctx.existingAgentIds.includes(id)) {
    findings.push({
      ruleId: 'STRUCT_DUPLICATE_ID',
      severity: 'error',
      category: 'structural',
      field: 'identity.id',
      message: `An agent with ID "${id}" already exists in this repository.`,
      suggestion: 'Choose a unique ID or edit the existing agent.',
    });
  }

  if (spec.schemaVersion !== 1) {
    findings.push({
      ruleId: 'STRUCT_SCHEMA_VERSION',
      severity: 'error',
      category: 'structural',
      field: 'schemaVersion',
      message: `Unsupported schemaVersion: ${String(spec.schemaVersion)}.`,
      suggestion: 'Set schemaVersion to 1.',
    });
  }

  if (!spec.identity.description.trim()) {
    findings.push({
      ruleId: 'STRUCT_MISSING_DESCRIPTION',
      severity: 'error',
      category: 'structural',
      field: 'identity.description',
      message: 'Agent description is required so target platforms know when to invoke it.',
      suggestion: 'Add a concise 1-2 sentence description.',
    });
  }

  if (!spec.identity.objective.trim()) {
    findings.push({
      ruleId: 'STRUCT_MISSING_OBJECTIVE',
      severity: 'warning',
      category: 'structural',
      field: 'identity.objective',
      message: 'Primary objective is empty.',
      suggestion: 'Define a clear primary objective for this role.',
    });
  }

  if (spec.responsibilities.items.filter((i) => i.trim()).length === 0) {
    findings.push({
      ruleId: 'STRUCT_EMPTY_RESPONSIBILITIES',
      severity: 'warning',
      category: 'structural',
      field: 'responsibilities.items',
      message: 'No explicit responsibilities defined.',
      suggestion: 'List at least one responsibility to clarify scope.',
    });
  }

  const textFieldsToCheck: Array<{ field: string; text: string }> = [
    { field: 'identity.objective', text: spec.identity.objective },
    { field: 'customInstructions', text: spec.customInstructions },
    ...spec.executionWorkflow.steps.map((s, i) => ({
      field: `executionWorkflow.steps[${i}].instruction`,
      text: s.instruction,
    })),
  ];
  for (const item of textFieldsToCheck) {
    if (PLACEHOLDER_RE.test(item.text)) {
      findings.push({
        ruleId: 'STRUCT_UNRESOLVED_PLACEHOLDER',
        severity: 'error',
        category: 'structural',
        field: item.field,
        message: 'Unresolved template placeholder detected (e.g., {{...}} or <PLACEHOLDER>).',
        suggestion: 'Replace placeholders with concrete instructions before publishing.',
      });
    }
  }

  // 2. Permission Validation
  const { permissions } = spec;
  if (permissions.readOnly) {
    if (
      permissions.fileEdit === 'allow' ||
      permissions.fileWrite === 'allow' ||
      permissions.capabilities.includes('edit') ||
      permissions.capabilities.includes('write')
    ) {
      findings.push({
        ruleId: 'PERM_READONLY_VIOLATION',
        severity: 'error',
        category: 'permission',
        field: 'permissions',
        message: 'Agent is marked read-only but has file edit or write permissions enabled.',
        suggestion: 'Set fileEdit/fileWrite to "deny" and remove "edit"/"write" capabilities, or disable readOnly.',
      });
    }

    if (permissions.shell === 'allow' && permissions.allowedCommands.length === 0) {
      findings.push({
        ruleId: 'PERM_READONLY_UNRESTRICTED_SHELL',
        severity: 'warning',
        category: 'permission',
        field: 'permissions.shell',
        message: 'Read-only agent has unrestricted shell access ("allow" with no command allowlist).',
        suggestion: 'Set shell to "ask" or "deny", or restrict allowedCommands to read-only commands like "git diff*".',
        isHeuristic: true,
      });
    }
  }

  if (
    permissions.shell === 'allow' &&
    permissions.allowedCommands.length === 0 &&
    !permissions.readOnly
  ) {
    findings.push({
      ruleId: 'PERM_UNRESTRICTED_SHELL',
      severity: 'info',
      category: 'permission',
      field: 'permissions.allowedCommands',
      message: 'Shell access is allowed without a command allowlist.',
      suggestion: 'Consider adding allowedCommands (e.g., "git status*", "bun test*") for least privilege.',
      isHeuristic: true,
    });
  }

  if (permissions.capabilities.includes('shell') && permissions.shell === 'deny') {
    findings.push({
      ruleId: 'PERM_CONFLICTING_SHELL',
      severity: 'error',
      category: 'permission',
      field: 'permissions.shell',
      message: 'Conflicting policy: "shell" capability is enabled while shell decision is "deny".',
      suggestion: 'Either remove "shell" capability or change shell decision to "ask"/"allow".',
    });
  }

  // 3. Knowledge Validation
  const seenSkills = new Set<string>();
  for (const skill of spec.context.skills) {
    if (seenSkills.has(skill)) {
      findings.push({
        ruleId: 'KNOW_DUPLICATE_SKILL',
        severity: 'warning',
        category: 'knowledge',
        field: 'context.skills',
        message: `Duplicate skill reference: "${skill}".`,
        suggestion: 'Remove duplicate skill entries.',
      });
    }
    seenSkills.add(skill);
    if (!ctx.availableSkills.includes(skill)) {
      findings.push({
        ruleId: 'KNOW_MISSING_SKILL',
        severity: 'error',
        category: 'knowledge',
        field: 'context.skills',
        message: `Referenced skill "${skill}" does not exist in <repo>/skills/.`,
        suggestion: 'Attach the skill folder first or remove the broken reference.',
      });
    }
  }

  const seenDocs = new Set<string>();
  for (const doc of spec.context.docs) {
    if (seenDocs.has(doc)) {
      findings.push({
        ruleId: 'KNOW_DUPLICATE_DOC',
        severity: 'warning',
        category: 'knowledge',
        field: 'context.docs',
        message: `Duplicate documentation reference: "${doc}".`,
        suggestion: 'Remove duplicate doc entries.',
      });
    }
    seenDocs.add(doc);
    if (!doc.startsWith('docs/') || doc.includes('..')) {
      findings.push({
        ruleId: 'KNOW_INVALID_DOC_PATH',
        severity: 'error',
        category: 'knowledge',
        field: 'context.docs',
        message: `Invalid relative doc path "${doc}".`,
        suggestion: 'Doc paths must be relative inside "docs/".',
      });
    } else if (!ctx.availableDocs.includes(doc)) {
      findings.push({
        ruleId: 'KNOW_MISSING_DOC',
        severity: 'error',
        category: 'knowledge',
        field: 'context.docs',
        message: `Referenced documentation "${doc}" does not exist in <repo>/docs/.`,
        suggestion: 'Attach the documentation file or remove the broken reference.',
      });
    }
  }

  return findings;
}

export function validateRawAgent(
  agent: CanonicalAgent,
  ctx: AgentValidationContext,
): ValidationFinding[] {
  const findings: ValidationFinding[] = [];
  if (!agent.id.trim()) {
    findings.push({
      ruleId: 'STRUCT_EMPTY_ID',
      severity: 'error',
      category: 'structural',
      field: 'id',
      message: 'Agent ID is required.',
      suggestion: 'Provide a valid agent ID.',
    });
  }
  if (!agent.description.trim()) {
    findings.push({
      ruleId: 'STRUCT_MISSING_DESCRIPTION',
      severity: 'warning',
      category: 'structural',
      field: 'description',
      message: 'Description is empty.',
      suggestion: 'Add a short description so platforms can route tasks accurately.',
    });
  }
  for (const skill of agent.skills) {
    if (!ctx.availableSkills.includes(skill)) {
      findings.push({
        ruleId: 'KNOW_MISSING_SKILL',
        severity: 'error',
        category: 'knowledge',
        field: 'skills',
        message: `Referenced skill "${skill}" not found in <repo>/skills/.`,
        suggestion: 'Attach the skill or remove the reference.',
      });
    }
  }
  for (const doc of agent.docs) {
    if (!ctx.availableDocs.includes(doc)) {
      findings.push({
        ruleId: 'KNOW_MISSING_DOC',
        severity: 'error',
        category: 'knowledge',
        field: 'docs',
        message: `Referenced doc "${doc}" not found in <repo>/docs/.`,
        suggestion: 'Attach the doc or remove the reference.',
      });
    }
  }
  return findings;
}
