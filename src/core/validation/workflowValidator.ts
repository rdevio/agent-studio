import type { AgentSpecification, AgentTeam, ValidationFinding } from '@shared/types';

export interface WorkflowValidationContext {
  existingAgentIds: string[];
  availableSkills: string[];
  availableDocs: string[];
  specsById?: Record<string, AgentSpecification>;
}

export function validateTeamAndWorkflow(
  team: AgentTeam,
  ctx: WorkflowValidationContext,
): ValidationFinding[] {
  const findings: ValidationFinding[] = [];

  if (!team.id.trim()) {
    findings.push({
      ruleId: 'TEAM_EMPTY_ID',
      severity: 'error',
      category: 'structural',
      field: 'team.id',
      message: 'Team ID is required.',
      suggestion: 'Provide a lowercase kebab-case team identifier.',
    });
  }

  if (team.schemaVersion !== 1) {
    findings.push({
      ruleId: 'TEAM_SCHEMA_VERSION',
      severity: 'error',
      category: 'structural',
      field: 'team.schemaVersion',
      message: `Unsupported team schemaVersion: ${String(team.schemaVersion)}.`,
      suggestion: 'Use schemaVersion 1.',
    });
  }

  if (team.agentIds.length === 0) {
    findings.push({
      ruleId: 'TEAM_NO_AGENTS',
      severity: 'warning',
      category: 'workflow',
      field: 'team.agentIds',
      message: 'Team currently has no agents assigned.',
      suggestion: 'Add at least one existing or template-based agent.',
    });
  }

  for (const agentId of team.agentIds) {
    if (!ctx.existingAgentIds.includes(agentId)) {
      findings.push({
        ruleId: 'WF_MISSING_AGENT_REF',
        severity: 'error',
        category: 'workflow',
        field: 'team.agentIds',
        message: `Team references missing agent "${agentId}".`,
        suggestion: 'Create or import the agent, or remove it from the team.',
      });
    }
  }

  for (const skill of team.sharedSkills) {
    if (!ctx.availableSkills.includes(skill)) {
      findings.push({
        ruleId: 'KNOW_TEAM_MISSING_SKILL',
        severity: 'error',
        category: 'knowledge',
        field: 'team.sharedSkills',
        message: `Shared skill "${skill}" does not exist in <repo>/skills/.`,
        suggestion: 'Attach the skill folder or remove it from sharedSkills.',
      });
    }
  }

  for (const doc of team.sharedDocs) {
    if (!ctx.availableDocs.includes(doc)) {
      findings.push({
        ruleId: 'KNOW_TEAM_MISSING_DOC',
        severity: 'error',
        category: 'knowledge',
        field: 'team.sharedDocs',
        message: `Shared doc "${doc}" does not exist in <repo>/docs/.`,
        suggestion: 'Attach the doc file or remove it from sharedDocs.',
      });
    }
  }

  // Detect duplicate roles with identical responsibilities if specs are available
  if (ctx.specsById && team.agentIds.length > 1) {
    const seenRoleResp = new Map<string, string>();
    for (const id of team.agentIds) {
      const spec = ctx.specsById[id];
      if (!spec) continue;
      const sig = `${spec.identity.role.toLowerCase()}::${spec.responsibilities.items.join('|').toLowerCase()}`;
      const prev = seenRoleResp.get(sig);
      if (prev) {
        findings.push({
          ruleId: 'WF_DUPLICATE_ROLE_RESPONSIBILITY',
          severity: 'warning',
          category: 'workflow',
          field: 'team.agentIds',
          message: `Agents "${prev}" and "${id}" have identical role and responsibilities.`,
          suggestion: 'Keep one agent or differentiate their responsibilities to avoid coordination overhead.',
          isHeuristic: true,
        });
      } else {
        seenRoleResp.set(sig, id);
      }
    }
  }

  const validTargets = new Set([...team.agentIds, 'human']);
  const connectedNodes = new Set<string>();
  let hasCompletion = team.completionCriteria.length > 0;

  for (const tr of team.transitions) {
    if (!validTargets.has(tr.sourceAgentId)) {
      findings.push({
        ruleId: 'WF_INVALID_SOURCE',
        severity: 'error',
        category: 'workflow',
        field: `transitions.${tr.id}.sourceAgentId`,
        message: `Transition "${tr.id}" source "${tr.sourceAgentId}" is not in this team.`,
        suggestion: 'Select an agent assigned to this team.',
      });
    }
    if (!validTargets.has(tr.destinationAgentId)) {
      findings.push({
        ruleId: 'WF_INVALID_DESTINATION',
        severity: 'error',
        category: 'workflow',
        field: `transitions.${tr.id}.destinationAgentId`,
        message: `Transition "${tr.id}" destination "${tr.destinationAgentId}" is not in this team.`,
        suggestion: 'Select a team agent or "human".',
      });
    }
    if (tr.sourceAgentId === tr.destinationAgentId) {
      findings.push({
        ruleId: 'WF_SELF_LOOP',
        severity: 'warning',
        category: 'workflow',
        field: `transitions.${tr.id}`,
        message: `Transition "${tr.id}" points "${tr.sourceAgentId}" to itself.`,
        suggestion: 'Ensure self-loops have explicit exit conditions or remove them.',
      });
    }
    if (tr.requiredOutputFromSource.length === 0 || tr.requiredInputForDestination.length === 0) {
      findings.push({
        ruleId: 'WF_MISSING_HANDOFF_CONTRACT',
        severity: 'warning',
        category: 'workflow',
        field: `transitions.${tr.id}`,
        message: `Transition "${tr.sourceAgentId} -> ${tr.destinationAgentId}" is missing required input/output handoff contracts.`,
        suggestion: 'Specify requiredOutputFromSource and requiredInputForDestination.',
      });
    }
    if (tr.isCompletionState || tr.destinationAgentId === 'human') {
      hasCompletion = true;
    }

    connectedNodes.add(tr.sourceAgentId);
    connectedNodes.add(tr.destinationAgentId);
  }

  // Check for feedback cycles (A -> B and B -> A) without maxIterations
  for (const tr of team.transitions) {
    const reverse = team.transitions.find(
      (other) =>
        other.id !== tr.id &&
        other.sourceAgentId === tr.destinationAgentId &&
        other.destinationAgentId === tr.sourceAgentId,
    );
    if (reverse) {
      const hasBound =
        (tr.maxIterations !== undefined && tr.maxIterations > 0) ||
        (reverse.maxIterations !== undefined && reverse.maxIterations > 0) ||
        (team.maxWorkflowIterations !== undefined && team.maxWorkflowIterations > 0);
      if (!hasBound) {
        findings.push({
          ruleId: 'WF_UNBOUNDED_LOOP',
          severity: 'error',
          category: 'workflow',
          field: `transitions.${tr.id}`,
          message: `Feedback loop between "${tr.sourceAgentId}" and "${tr.destinationAgentId}" has no iteration bound.`,
          suggestion: 'Set maxIterations on the feedback transition or maxWorkflowIterations on the team.',
        });
      }
    }
  }

  if (team.agentIds.length > 1 && team.transitions.length > 0) {
    for (const agentId of team.agentIds) {
      if (!connectedNodes.has(agentId)) {
        findings.push({
          ruleId: 'WF_UNREACHABLE_NODE',
          severity: 'warning',
          category: 'workflow',
          field: 'team.transitions',
          message: `Agent "${agentId}" is in the team but not connected to any workflow transition.`,
          suggestion: 'Add a transition involving this agent or remove it from the team.',
        });
      }
    }
  }

  if (team.agentIds.length > 0 && !hasCompletion) {
    findings.push({
      ruleId: 'WF_MISSING_COMPLETION',
      severity: 'warning',
      category: 'workflow',
      field: 'team.completionCriteria',
      message: 'Team workflow has no completion state or completion criteria.',
      suggestion: 'Mark a final transition as a completion state or add completionCriteria.',
    });
  }

  return findings;
}
