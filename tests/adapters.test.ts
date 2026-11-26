import { describe, expect, test } from 'bun:test';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { createDefaultStudioConfig, getDefaultPlatformPath } from '../src/core/paths';
import {
  parseCanonicalAgent,
  saveCanonicalAgent,
  serializeCanonicalAgent,
} from '../src/core/canonical';
import { previewAllPlatforms, syncAllPlatforms } from '../src/core/adapters/registry';
import type { CanonicalAgent } from '../src/shared/types';

describe('Platform path resolution', () => {
  test('resolves macOS, Linux, and Windows paths properly', () => {
    expect(getDefaultPlatformPath('opencode', 'darwin', '/Users/test')).toBe(
      path.join('/Users/test', '.config', 'opencode'),
    );
    expect(getDefaultPlatformPath('antigravity', 'linux', '/home/test')).toBe(
      path.join('/home/test', '.gemini', 'config', 'plugins', 'agent-studio'),
    );
    expect(getDefaultPlatformPath('codex', 'win32', 'C:\\Users\\test')).toBe(
      path.join('C:\\Users\\test', '.codex'),
    );
  });
});

describe('Canonical agent serialization & adapters', () => {
  test('round-trips canonical agent and generates OpenCode, AntiGravity, Codex previews', () => {
    const sample: CanonicalAgent = {
      id: 'bug-fixer',
      name: 'bug-fixer',
      description: 'Diagnoses and fixes Talk SDK bugs',
      tier: 'balanced',
      capabilities: ['read', 'edit', 'shell', 'search'],
      allowedCommands: ['git status*', './gradlew *'],
      skills: ['bug-fix', 'token-saver'],
      docs: ['docs/TALK_KNOWLEDGE_BASE.md'],
      prompt: 'Load bug-fix and fix the root cause.',
    };

    const md = serializeCanonicalAgent(sample);
    const parsed = parseCanonicalAgent('bug-fixer', md);
    expect(parsed.id).toBe('bug-fixer');
    expect(parsed.skills).toEqual(['bug-fix', 'token-saver']);
    expect(parsed.docs).toEqual(['docs/TALK_KNOWLEDGE_BASE.md']);

    const config = createDefaultStudioConfig();
    const previews = previewAllPlatforms('/tmp/repo', config, [parsed]);
    const ids = previews.map((p) => p.platformId);
    expect(ids).toEqual(['opencode', 'antigravity', 'codex']);

    const agPreview = previews.find((p) => p.platformId === 'antigravity');
    expect(agPreview?.files.some((f) => f.relativePath === 'plugin.json')).toBe(true);
    expect(agPreview?.files.some((f) => f.relativePath === 'agents/bug-fixer.md')).toBe(true);
    expect(agPreview?.files.some((f) => f.relativePath === 'skills/agent-bug-fixer/SKILL.md')).toBe(
      true,
    );
  });

  test('syncAllPlatforms writes files and links skills/docs directories', async () => {
    const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'agent-studio-test-'));
    const repoPath = path.join(tmpRoot, 'repo');
    const opencodeTarget = path.join(tmpRoot, 'opencode-target');
    const agTarget = path.join(tmpRoot, 'ag-target');

    await fs.mkdir(path.join(repoPath, 'skills', 'bug-fix'), { recursive: true });
    await fs.writeFile(
      path.join(repoPath, 'skills', 'bug-fix', 'SKILL.md'),
      '---\nname: bug-fix\ndescription: Fix bugs\n---\nBody\n',
    );
    await fs.mkdir(path.join(repoPath, 'docs'), { recursive: true });
    await fs.writeFile(path.join(repoPath, 'docs', 'sdk.md'), '# SDK Docs\n');

    const agent = await saveCanonicalAgent(repoPath, {
      id: 'bug-fixer',
      name: 'bug-fixer',
      description: 'Fixes bugs',
      tier: 'fast',
      capabilities: ['read', 'edit', 'shell'],
      skills: ['bug-fix'],
      docs: ['docs/sdk.md'],
      prompt: 'Fix carefully.',
    });

    const config = createDefaultStudioConfig();
    config.platforms.opencode.targetPath = opencodeTarget;
    config.platforms.antigravity.targetPath = agTarget;
    config.platforms.codex.enabled = false;

    const results = await syncAllPlatforms(repoPath, config, [agent]);
    expect(results.every((r) => r.success)).toBe(true);

    const ocAgent = await fs.readFile(path.join(opencodeTarget, 'agents', 'bug-fixer.md'), 'utf8');
    expect(ocAgent).toContain('mode: subagent');
    expect(ocAgent).toContain('docs/sdk.md');

    const agManifest = await fs.readFile(path.join(agTarget, 'plugin.json'), 'utf8');
    expect(agManifest).toContain('"name": "agent-studio"');

    const linkedSkill = await fs.readFile(
      path.join(agTarget, 'skills', 'bug-fix', 'SKILL.md'),
      'utf8',
    );
    expect(linkedSkill).toContain('Fix bugs');

    const triggerSkill = await fs.readFile(
      path.join(agTarget, 'skills', 'agent-bug-fixer', 'SKILL.md'),
      'utf8',
    );
    expect(triggerSkill).toContain('name: agent-bug-fixer');
    expect(triggerSkill).toContain('invoke_subagent');

    await fs.rm(tmpRoot, { recursive: true, force: true });
  });
});
