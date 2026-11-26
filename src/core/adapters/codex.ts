import path from 'path';
import type { CanonicalAgent, GeneratedPreview, SyncResult } from '@shared/types';
import { expandHome } from '../paths';
import { fileExists, linkOrCopyDir, writeFileLF } from '../fsUtils';
import type { PlatformAdapter, PlatformSyncContext } from './types';

function filterAgents(agents: CanonicalAgent[]): CanonicalAgent[] {
  return agents.filter((a) => !a.targets || a.targets.length === 0 || a.targets.includes('codex'));
}

function buildCodexAgentsMd(agents: CanonicalAgent[]): string {
  const sections = agents.map((a) => {
    const skills = a.skills.length ? `\n- Skills: ${a.skills.join(', ')}` : '';
    const docs = a.docs.length ? `\n- Docs: ${a.docs.join(', ')}` : '';
    return `## ${a.name} (\`${a.id}\`)\n${a.description}${skills}${docs}\n\n${a.prompt.trim()}`;
  });
  return `# Synced Agents (Agent Studio)\n\n${sections.join('\n\n---\n\n')}\n`;
}

export const codexAdapter: PlatformAdapter = {
  id: 'codex',
  label: 'Codex',

  preview(ctx: PlatformSyncContext): GeneratedPreview {
    const selected = filterAgents(ctx.agents);
    return {
      platformId: 'codex',
      label: 'Codex',
      files: [
        {
          relativePath: 'AGENTS.studio.md',
          content: buildCodexAgentsMd(selected),
        },
      ],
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

    const agentsMdPath = path.join(targetRoot, 'AGENTS.studio.md');
    await writeFileLF(agentsMdPath, buildCodexAgentsMd(selected));
    writtenFiles.push(agentsMdPath);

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
      platformId: 'codex',
      success: true,
      writtenFiles,
      linkedDirs,
    };
  },
};
