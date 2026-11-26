import path from 'path';
import yaml from 'js-yaml';
import type { CanonicalAgent, GeneratedPreview, SyncResult } from '@shared/types';
import { expandHome } from '../paths';
import { fileExists, linkOrCopyDir, writeFileLF } from '../fsUtils';
import type { PlatformAdapter, PlatformSyncContext } from './types';

function filterAgents(agents: CanonicalAgent[]): CanonicalAgent[] {
  return agents.filter((a) => !a.targets || a.targets.length === 0 || a.targets.includes('opencode'));
}

function buildAgentContent(agent: CanonicalAgent, model: string): string {
  const permission: Record<string, unknown> = {
    edit: agent.capabilities.includes('edit') || agent.capabilities.includes('write') ? 'allow' : 'ask',
  };

  if (agent.capabilities.includes('shell')) {
    if (agent.allowedCommands && agent.allowedCommands.length > 0) {
      const bashRules: Record<string, string> = { '*': 'ask' };
      for (const cmd of agent.allowedCommands) {
        bashRules[cmd] = 'allow';
      }
      permission.bash = bashRules;
    } else {
      permission.bash = 'allow';
    }
  } else {
    permission.bash = 'ask';
  }

  permission.websearch = agent.capabilities.includes('web') ? 'allow' : 'ask';
  permission.webfetch = agent.capabilities.includes('web') ? 'allow' : 'ask';

  if (agent.skills.length > 0) {
    const skillRules: Record<string, string> = { '*': 'deny' };
    for (const s of agent.skills) {
      skillRules[s] = 'allow';
    }
    permission.skill = skillRules;
  }

  const frontmatter: Record<string, unknown> = {
    description: agent.description,
    mode: 'subagent',
    model,
    permission,
  };

  const docsNote =
    agent.docs.length > 0
      ? `\n\n## Attached Documentation\n${agent.docs.map((d) => `- \`${d}\``).join('\n')}`
      : '';

  const yamlStr = yaml.dump(frontmatter, { lineWidth: 100, noRefs: true }).trim();
  return `---\n${yamlStr}\n---\n\n${agent.prompt.trim()}${docsNote}\n`;
}

export const openCodeAdapter: PlatformAdapter = {
  id: 'opencode',
  label: 'OpenCode',

  preview(ctx: PlatformSyncContext): GeneratedPreview {
    const selected = filterAgents(ctx.agents);
    return {
      platformId: 'opencode',
      label: 'OpenCode',
      files: selected.map((a) => ({
        relativePath: `agents/${a.id}.md`,
        content: buildAgentContent(a, ctx.target.models[a.tier]),
      })),
      notes: [
        `Target: ${ctx.target.targetPath}`,
        'Links <repo>/skills -> <target>/skills and <repo>/docs -> <target>/docs',
      ],
    };
  },

  async sync(ctx: PlatformSyncContext): Promise<SyncResult> {
    const targetRoot = expandHome(ctx.target.targetPath);
    const writtenFiles: string[] = [];
    const linkedDirs: string[] = [];
    const selected = filterAgents(ctx.agents);

    for (const agent of selected) {
      const outPath = path.join(targetRoot, 'agents', `${agent.id}.md`);
      await writeFileLF(outPath, buildAgentContent(agent, ctx.target.models[agent.tier]));
      writtenFiles.push(outPath);
    }

    const repoSkills = path.join(ctx.repoPath, 'skills');
    if (await fileExists(repoSkills)) {
      const targetSkills = path.join(targetRoot, 'skills');
      await linkOrCopyDir(repoSkills, targetSkills);
      linkedDirs.push(targetSkills);
    }

    const repoDocs = path.join(ctx.repoPath, 'docs');
    if (await fileExists(repoDocs)) {
      const targetDocs = path.join(targetRoot, 'docs');
      await linkOrCopyDir(repoDocs, targetDocs);
      linkedDirs.push(targetDocs);
    }

    return {
      platformId: 'opencode',
      success: true,
      writtenFiles,
      linkedDirs,
    };
  },
};
