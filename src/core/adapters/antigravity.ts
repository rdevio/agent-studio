import fs from 'fs/promises';
import path from 'path';
import yaml from 'js-yaml';
import type { CanonicalAgent, Capability, GeneratedPreview, SyncResult } from '@shared/types';
import { expandHome } from '../paths';
import { ensureDir, fileExists, linkOrCopyDir, writeFileLF } from '../fsUtils';
import type { PlatformAdapter, PlatformSyncContext } from './types';

function filterAgents(agents: CanonicalAgent[]): CanonicalAgent[] {
  return agents.filter((a) => !a.targets || a.targets.length === 0 || a.targets.includes('antigravity'));
}

function mapTools(capabilities: Capability[]): string[] {
  const tools = new Set<string>(['read_file']);
  if (capabilities.includes('edit')) tools.add('edit_file');
  if (capabilities.includes('write')) tools.add('write_file');
  if (capabilities.includes('shell')) {
    tools.add('run_command');
    tools.add('manage_task');
  }
  if (capabilities.includes('web')) tools.add('search_web');
  return Array.from(tools);
}

function buildAgentContent(agent: CanonicalAgent): string {
  const frontmatter = {
    name: agent.id,
    description: agent.description || agent.name,
    subagent: true,
    mainAgent: false,
    tools: mapTools(agent.capabilities),
  };

  const extraSections: string[] = [];
  if (agent.skills.length > 0) {
    extraSections.push(
      `## Attached Skills\nUse these skills when relevant: ${agent.skills.map((s) => `\`${s}\``).join(', ')}`,
    );
  }
  if (agent.docs.length > 0) {
    extraSections.push(`## Attached Documentation\n${agent.docs.map((d) => `- \`${d}\``).join('\n')}`);
  }
  if (agent.allowedCommands && agent.allowedCommands.length > 0) {
    extraSections.push(`## Preferred Commands\n${agent.allowedCommands.map((c) => `- \`${c}\``).join('\n')}`);
  }

  const suffix = extraSections.length > 0 ? `\n\n${extraSections.join('\n\n')}` : '';
  const yamlStr = yaml.dump(frontmatter, { lineWidth: 100, noRefs: true }).trim();
  return `---\n${yamlStr}\n---\n\n${agent.prompt.trim()}${suffix}\n`;
}

function buildTriggerSkillContent(agent: CanonicalAgent): string {
  const skillName = `agent-${agent.id}`;
  const fm = yaml
    .dump(
      {
        name: skillName,
        description: `Run the ${agent.id} subagent: ${agent.description || agent.name}`,
      },
      { lineWidth: 100, noRefs: true },
    )
    .trim();

  return `---\n${fm}\n---\n\n# ${agent.name}\n\nInvoke the \`${agent.id}\` subagent using \`invoke_subagent\` (TypeName: \`${agent.id}\`) to handle the user's request.\nPass the user's task and relevant workspace context directly in the subagent prompt.\n`;
}

function buildManifest(): string {
  return `${JSON.stringify(
    {
      name: 'agent-studio',
      displayName: 'Agent Studio',
      version: '1.0.0',
      description: 'Synced agents, skills, and docs from Agent Studio Git repository.',
    },
    null,
    2,
  )}\n`;
}

export const antiGravityAdapter: PlatformAdapter = {
  id: 'antigravity',
  label: 'AntiGravity',

  preview(ctx: PlatformSyncContext): GeneratedPreview {
    const selected = filterAgents(ctx.agents);
    const files = [
      { relativePath: 'plugin.json', content: buildManifest() },
      ...selected.map((a) => ({
        relativePath: `agents/${a.id}.md`,
        content: buildAgentContent(a),
      })),
      ...selected.map((a) => ({
        relativePath: `skills/agent-${a.id}/SKILL.md`,
        content: buildTriggerSkillContent(a),
      })),
    ];

    return {
      platformId: 'antigravity',
      label: 'AntiGravity',
      files,
      notes: [
        `Plugin root: ${ctx.target.targetPath}`,
        'Generates /agent-<name> trigger skills for the / menu & links repo skills + docs',
      ],
    };
  },

  async sync(ctx: PlatformSyncContext): Promise<SyncResult> {
    const targetRoot = expandHome(ctx.target.targetPath);
    const writtenFiles: string[] = [];
    const linkedDirs: string[] = [];
    const selected = filterAgents(ctx.agents);

    const manifestPath = path.join(targetRoot, 'plugin.json');
    await writeFileLF(manifestPath, buildManifest());
    writtenFiles.push(manifestPath);

    for (const agent of selected) {
      const outPath = path.join(targetRoot, 'agents', `${agent.id}.md`);
      await writeFileLF(outPath, buildAgentContent(agent));
      writtenFiles.push(outPath);
    }

    // Keep <plugin>/skills as a real directory so we can link repo skills individually
    // and also generate /agent-<id> trigger skills without modifying the Git repo.
    const targetSkillsDir = path.join(targetRoot, 'skills');
    try {
      const stat = await fs.lstat(targetSkillsDir);
      if (stat.isSymbolicLink()) {
        await fs.unlink(targetSkillsDir);
      }
    } catch {
      // Directory does not exist yet
    }
    await ensureDir(targetSkillsDir);

    const repoSkills = path.join(ctx.repoPath, 'skills');
    if (await fileExists(repoSkills)) {
      const entries = await fs.readdir(repoSkills, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isDirectory() && !entry.isSymbolicLink()) continue;
        const srcSkill = path.join(repoSkills, entry.name);
        const destSkill = path.join(targetSkillsDir, entry.name);
        await linkOrCopyDir(srcSkill, destSkill);
        linkedDirs.push(destSkill);
      }
    }

    for (const agent of selected) {
      const triggerSkillPath = path.join(targetSkillsDir, `agent-${agent.id}`, 'SKILL.md');
      await writeFileLF(triggerSkillPath, buildTriggerSkillContent(agent));
      writtenFiles.push(triggerSkillPath);
    }

    const repoDocs = path.join(ctx.repoPath, 'docs');
    if (await fileExists(repoDocs)) {
      const targetDocs = path.join(targetRoot, 'docs');
      await linkOrCopyDir(repoDocs, targetDocs);
      linkedDirs.push(targetDocs);
    }

    return {
      platformId: 'antigravity',
      success: true,
      writtenFiles,
      linkedDirs,
    };
  },
};
