import { describe, expect, test } from 'bun:test';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import {
  AGENT_TEMPLATES,
  createEmptyCustomSpec,
  createSpecFromTemplate,
} from '../src/core/templates/library';
import { compileAgentSpec } from '../src/core/compiler/agentCompiler';
import { validateAgentSpec } from '../src/core/validation/agentValidator';
import { validateTeamAndWorkflow } from '../src/core/validation/workflowValidator';
import { listAgentSpecs, saveAgentSpec } from '../src/core/specifications/specStore';
import { createTeamFromBlueprint, TEAM_BLUEPRINTS } from '../src/core/teams/blueprints';
import { listTeams, saveTeam } from '../src/core/teams/teamStore';
import { analyzePlatformCompatibility } from '../src/core/adapters/compatibility';
import { createDefaultStudioConfig } from '../src/core/paths';
import { importOpenCodeAgents, listCanonicalAgents } from '../src/core/canonical';
import { previewAllPlatforms } from '../src/core/adapters/registry';

describe('Template library & deterministic compiler', () => {
  test('provides all 8 technology-independent role templates', () => {
    const ids = AGENT_TEMPLATES.map((t) => t.id);
    expect(ids).toEqual([
      'developer',
      'reviewer',
      'planner',
      'explorer',
      'architect',
      'tester',
      'security-reviewer',
      'orchestrator',
    ]);
  });

  test('compiles structured spec deterministically and preserves custom instructions', () => {
    const spec = createSpecFromTemplate('developer');
    spec.identity.id = 'talk-dev';
    spec.customInstructions = 'Always run ./gradlew testDebugUnitTest.';

    const first = compileAgentSpec(spec);
    const second = compileAgentSpec(spec);
    expect(first).toEqual(second);
    expect(first.prompt).toContain('## Objective');
    expect(first.prompt).toContain('## Execution Workflow');
    expect(first.prompt).toContain('Always run ./gradlew testDebugUnitTest.');
  });

  test('omits empty optional sections for minimal custom spec', () => {
    const custom = createEmptyCustomSpec('minimal');
    custom.identity.description = 'Minimal agent';
    custom.identity.objective = 'Do one thing';
    const compiled = compileAgentSpec(custom);
    expect(compiled.prompt).toContain('## Objective');
    expect(compiled.prompt).not.toContain('## Triggers');
    expect(compiled.prompt).not.toContain('## Escalation');
  });
});

describe('Agent validation engine', () => {
  test('flags read-only violation, missing skills/docs, and unresolved placeholders', () => {
    const spec = createSpecFromTemplate('reviewer');
    spec.permissions.fileWrite = 'allow';
    spec.permissions.capabilities.push('write');
    spec.context.skills = ['missing-skill'];
    spec.context.docs = ['../outside.md'];
    spec.customInstructions = 'Use {{UNDEFINED_VAR}} here.';

    const findings = validateAgentSpec(spec, {
      existingAgentIds: [],
      availableSkills: ['bug-fix'],
      availableDocs: ['docs/sdk.md'],
      isNew: true,
    });

    const ruleIds = findings.map((f) => f.ruleId);
    expect(ruleIds).toContain('PERM_READONLY_VIOLATION');
    expect(ruleIds).toContain('KNOW_MISSING_SKILL');
    expect(ruleIds).toContain('KNOW_INVALID_DOC_PATH');
    expect(ruleIds).toContain('STRUCT_UNRESOLVED_PLACEHOLDER');
  });

  test('flags duplicate agent ID on creation', () => {
    const spec = createSpecFromTemplate('explorer');
    const findings = validateAgentSpec(spec, {
      existingAgentIds: ['explorer'],
      availableSkills: [],
      availableDocs: [],
      isNew: true,
    });
    expect(findings.some((f) => f.ruleId === 'STRUCT_DUPLICATE_ID')).toBe(true);
  });
});

describe('Teams, blueprints, and workflow validation', () => {
  test('supports all 6 blueprints and allows bounded review feedback loops', () => {
    expect(TEAM_BLUEPRINTS.length).toBe(6);
    const team = createTeamFromBlueprint('developer-reviewer', 'core-team', 'Core Team', [
      'developer',
      'reviewer',
    ]);
    expect(team.agentIds).toEqual(['developer', 'reviewer']);

    const findings = validateTeamAndWorkflow(team, {
      existingAgentIds: ['developer', 'reviewer'],
      availableSkills: [],
      availableDocs: [],
    });
    expect(findings.some((f) => f.severity === 'error')).toBe(false);
  });

  test('flags unbounded feedback loops and missing agent references', () => {
    const team = createTeamFromBlueprint('developer-reviewer', 'bad-team', 'Bad Team', [
      'developer',
      'reviewer',
    ]);
    team.maxWorkflowIterations = undefined;
    team.transitions[1].maxIterations = undefined;
    team.agentIds.push('ghost-agent');

    const findings = validateTeamAndWorkflow(team, {
      existingAgentIds: ['developer', 'reviewer'],
      availableSkills: [],
      availableDocs: [],
    });
    const ruleIds = findings.map((f) => f.ruleId);
    expect(ruleIds).toContain('WF_UNBOUNDED_LOOP');
    expect(ruleIds).toContain('WF_MISSING_AGENT_REF');
  });
});

describe('Persistence, backward compatibility, compatibility report, and side-effect-free preview', () => {
  test('persists specs and teams while keeping raw markdown & OpenCode imports intact', async () => {
    const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'agent-studio-ds-'));
    const repoPath = path.join(tmpRoot, 'repo');
    const ocDir = path.join(tmpRoot, 'oc-agents');
    await fs.mkdir(ocDir, { recursive: true });
    await fs.writeFile(
      path.join(ocDir, 'legacy.md'),
      '---\ndescription: Legacy OpenCode agent\nmode: subagent\n---\nLegacy instructions.\n',
    );

    await importOpenCodeAgents(repoPath, ocDir);
    const spec = createSpecFromTemplate('planner');
    await saveAgentSpec(repoPath, spec);

    const team = createTeamFromBlueprint('single-agent', 'solo', 'Solo', ['legacy']);
    await saveTeam(repoPath, team);

    const specs = await listAgentSpecs(repoPath);
    const teams = await listTeams(repoPath);
    const rawAgents = await listCanonicalAgents(repoPath);

    expect(specs.map((s) => s.identity.id)).toEqual(['planner']);
    expect(teams.map((t) => t.id)).toEqual(['solo']);
    expect(rawAgents.map((a) => a.id)).toEqual(['legacy']);

    // Side-effect-free preview does not write planner.md to agents/
    const config = createDefaultStudioConfig();
    const compiledPlanner = compileAgentSpec(spec);
    const previews = previewAllPlatforms(repoPath, config, [...rawAgents, compiledPlanner]);
    expect(previews.length).toBeGreaterThan(0);
    const afterPreviewAgents = await listCanonicalAgents(repoPath);
    expect(afterPreviewAgents.map((a) => a.id)).toEqual(['legacy']);

    // Platform compatibility report explicitly flags unsupported command allowlist on Claude & instruction-only on Codex
    const devSpec = createSpecFromTemplate('developer');
    const devCompiled = compileAgentSpec(devSpec);
    const compat = analyzePlatformCompatibility(config, devCompiled, devSpec);
    const claudeCompat = compat.find((c) => c.platformId === 'claude');
    const codexCompat = compat.find((c) => c.platformId === 'codex');
    expect(claudeCompat?.items.some((i) => i.level === 'unsupported')).toBe(true);
    expect(codexCompat?.overall).toBe('partial');

    await fs.rm(tmpRoot, { recursive: true, force: true });
  });
});
