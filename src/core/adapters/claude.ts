import path from 'path';
import yaml from 'js-yaml';
import type { CanonicalAgent, Capability, GeneratedPreview, SyncResult } from '@shared/types';
import { expandHome } from '../paths';
import { fileExists, linkOrCopyDir, writeFileLF } from '../fsUtils';
import type { PlatformAdapter, PlatformSyncContext } from './types';

function filterAgents(agents: CanonicalAgent[]): CanonicalAgent[] {
  return agents.filter((a) => !a.targets || a.targets.length === 0 || a.targets.includes('claude'));
}

function mapClaudeTools(capabilities: Capability[]): string[] {
  const tools = new Set<string>(['Read', 'Glob', 'Grep']);
  if (capabilities.includes('edit')) tools.add('Edit');
  if (capabilities.includes('write')) tools.add('Write');
  if (capabilities.includes('shell')) tools.add('Bash');
  if (capabilities.includes('web')) {
    tools.add('WebSearch');
    tools.add('WebFetch');
  }
  return Array.from(tools);
}

function buildAgentContent(agent: CanonicalAgent, model: string): string {
  const frontmatter = {
    name: agent.id,
    description: agent.description || agent.name,
    tools: mapClaudeTools(agent.capabilities).join(', '),
    model,
  };
  const docsNote =
    agent.docs.length > 0
      ? `\n\n## Attached Documentation\n${agent.docs.map((d) => `- \`${d}\``).join('\n')}`
      : '';
  const yamlStr = yaml.dump(frontmatter, { lineWidth: 100, noRefs: true }).trim();
  return `---\n${yamlStr}\n---\n\n${agent.prompt.trim()}${docsNote}\n`;
}

export const claudeAdapter: PlatformAdapter = {
  id: 'claude',
  label: 'Claude Code',

  preview(ctx: PlatformSyncContext): GeneratedPreview {
    const selected = filterAgents(ctx.agents);
    return {
      platformId: 'claude',
      label: 'Claude Code',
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
      platformId: 'claude',
      success: true,
      writtenFiles,
      linkedDirs,
    };
  },
};
