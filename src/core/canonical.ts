import fs from 'fs/promises';
import path from 'path';
import yaml from 'js-yaml';
import type {
  CanonicalAgent,
  Capability,
  DocEntry,
  ModelTier,
  PlatformId,
  SkillEntry,
  StudioConfig,
} from '@shared/types';
import { createDefaultStudioConfig } from './paths';
import { ensureDir, fileExists, toLF, writeFileLF } from './fsUtils';

const CONFIG_FILE = 'studio.json';

export function slugify(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'untitled-agent';
}

export function splitFrontmatter(raw: string): { data: Record<string, unknown>; body: string } {
  const normalized = toLF(raw);
  if (!normalized.startsWith('---\n')) {
    return { data: {}, body: normalized.trim() };
  }
  const endIdx = normalized.indexOf('\n---\n', 4);
  if (endIdx === -1) {
    return { data: {}, body: normalized.trim() };
  }
  const yamlText = normalized.slice(4, endIdx);
  const body = normalized.slice(endIdx + 5).trim();
  const parsed = (yaml.load(yamlText) as Record<string, unknown> | undefined) ?? {};
  return { data: parsed, body };
}

export function serializeCanonicalAgent(agent: CanonicalAgent): string {
  const frontmatter: Record<string, unknown> = {
    name: agent.name,
    description: agent.description,
    tier: agent.tier,
    capabilities: agent.capabilities,
  };
  if (agent.allowedCommands && agent.allowedCommands.length > 0) {
    frontmatter.allowedCommands = agent.allowedCommands;
  }
  if (agent.skills.length > 0) {
    frontmatter.skills = agent.skills;
  }
  if (agent.docs.length > 0) {
    frontmatter.docs = agent.docs;
  }
  if (agent.targets && agent.targets.length > 0) {
    frontmatter.targets = agent.targets;
  }

  const yamlStr = yaml.dump(frontmatter, { lineWidth: 100, noRefs: true }).trim();
  return `---\n${yamlStr}\n---\n\n${toLF(agent.prompt).trim()}\n`;
}

export function parseCanonicalAgent(id: string, raw: string): CanonicalAgent {
  const { data, body } = splitFrontmatter(raw);
  const capabilities = Array.isArray(data.capabilities)
    ? (data.capabilities as Capability[])
    : (['read', 'search'] as Capability[]);

  return {
    id,
    name: typeof data.name === 'string' && data.name ? data.name : id,
    description: typeof data.description === 'string' ? data.description : '',
    tier: (data.tier as ModelTier) || 'balanced',
    capabilities,
    allowedCommands: Array.isArray(data.allowedCommands)
      ? data.allowedCommands.map(String)
      : undefined,
    skills: Array.isArray(data.skills) ? data.skills.map(String) : [],
    docs: Array.isArray(data.docs) ? data.docs.map(String) : [],
    targets: Array.isArray(data.targets) ? (data.targets as PlatformId[]) : undefined,
    prompt: body,
  };
}

export async function ensureRepoLayout(repoPath: string): Promise<void> {
  await ensureDir(path.join(repoPath, 'agents'));
  await ensureDir(path.join(repoPath, 'skills'));
  await ensureDir(path.join(repoPath, 'docs'));
}

export async function loadStudioConfig(repoPath: string): Promise<StudioConfig> {
  const configPath = path.join(repoPath, CONFIG_FILE);
  const defaults = createDefaultStudioConfig();
  if (!(await fileExists(configPath))) {
    return defaults;
  }
  try {
    const raw = await fs.readFile(configPath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StudioConfig>;
    return {
      ...defaults,
      ...parsed,
      platforms: {
        ...defaults.platforms,
        ...(parsed.platforms ?? {}),
      },
    };
  } catch {
    return defaults;
  }
}

export async function saveStudioConfig(repoPath: string, config: StudioConfig): Promise<void> {
  await writeFileLF(path.join(repoPath, CONFIG_FILE), `${JSON.stringify(config, null, 2)}\n`);
}

export async function listCanonicalAgents(repoPath: string): Promise<CanonicalAgent[]> {
  const agentsDir = path.join(repoPath, 'agents');
  if (!(await fileExists(agentsDir))) return [];
  const entries = await fs.readdir(agentsDir, { withFileTypes: true });
  const agents: CanonicalAgent[] = [];

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.md')) continue;
    const id = entry.name.replace(/\.md$/, '');
    const raw = await fs.readFile(path.join(agentsDir, entry.name), 'utf8');
    agents.push(parseCanonicalAgent(id, raw));
  }

  return agents.sort((a, b) => a.id.localeCompare(b.id));
}

export async function saveCanonicalAgent(repoPath: string, agent: CanonicalAgent): Promise<CanonicalAgent> {
  const id = slugify(agent.id || agent.name);
  const normalized: CanonicalAgent = { ...agent, id };
  await ensureRepoLayout(repoPath);
  await writeFileLF(path.join(repoPath, 'agents', `${id}.md`), serializeCanonicalAgent(normalized));
  return normalized;
}

export async function deleteCanonicalAgent(repoPath: string, agentId: string): Promise<void> {
  const filePath = path.join(repoPath, 'agents', `${slugify(agentId)}.md`);
  await fs.rm(filePath, { force: true });
}

export async function listSkills(repoPath: string): Promise<SkillEntry[]> {
  const skillsDir = path.join(repoPath, 'skills');
  if (!(await fileExists(skillsDir))) return [];
  const entries = await fs.readdir(skillsDir, { withFileTypes: true });
  const skills: SkillEntry[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory() && !entry.isSymbolicLink()) continue;
    const skillDir = path.join(skillsDir, entry.name);
    const skillMdPath = path.join(skillDir, 'SKILL.md');
    let description = '';
    if (await fileExists(skillMdPath)) {
      const raw = await fs.readFile(skillMdPath, 'utf8');
      const { data } = splitFrontmatter(raw);
      description = typeof data.description === 'string' ? data.description : '';
    }
    skills.push({
      name: entry.name,
      description,
      path: skillDir,
    });
  }

  return skills.sort((a, b) => a.name.localeCompare(b.name));
}

export async function attachSkillPath(repoPath: string, sourceSkillDir: string): Promise<SkillEntry> {
  const skillName = slugify(path.basename(sourceSkillDir));
  const destDir = path.join(repoPath, 'skills', skillName);
  await ensureRepoLayout(repoPath);
  await fs.cp(sourceSkillDir, destDir, { recursive: true });
  const list = await listSkills(repoPath);
  return (
    list.find((s) => s.name === skillName) ?? {
      name: skillName,
      description: '',
      path: destDir,
    }
  );
}

export async function createOrUpdateSkill(
  repoPath: string,
  name: string,
  description: string,
  body: string,
): Promise<SkillEntry> {
  const skillName = slugify(name);
  const skillDir = path.join(repoPath, 'skills', skillName);
  const fm = yaml.dump({ name: skillName, description }, { lineWidth: 100 }).trim();
  await writeFileLF(path.join(skillDir, 'SKILL.md'), `---\n${fm}\n---\n\n${toLF(body).trim()}\n`);
  return { name: skillName, description, path: skillDir };
}

export async function listDocs(repoPath: string): Promise<DocEntry[]> {
  const docsDir = path.join(repoPath, 'docs');
  if (!(await fileExists(docsDir))) return [];
  const entries = await fs.readdir(docsDir, { withFileTypes: true });
  return entries
    .filter((e) => e.isFile())
    .map((e) => ({
      name: e.name,
      relativePath: `docs/${e.name}`,
      path: path.join(docsDir, e.name),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function attachDocFile(repoPath: string, sourceFilePath: string): Promise<DocEntry> {
  const fileName = path.basename(sourceFilePath);
  const destPath = path.join(repoPath, 'docs', fileName);
  await ensureRepoLayout(repoPath);
  await fs.copyFile(sourceFilePath, destPath);
  return {
    name: fileName,
    relativePath: `docs/${fileName}`,
    path: destPath,
  };
}

/**
 * Imports existing OpenCode `.md` agent files into canonical format.
 */
export async function importOpenCodeAgents(
  repoPath: string,
  openCodeAgentsDir: string,
): Promise<CanonicalAgent[]> {
  if (!(await fileExists(openCodeAgentsDir))) return [];
  const entries = await fs.readdir(openCodeAgentsDir, { withFileTypes: true });
  const imported: CanonicalAgent[] = [];

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.md')) continue;
    const id = slugify(entry.name.replace(/\.md$/, ''));
    const raw = await fs.readFile(path.join(openCodeAgentsDir, entry.name), 'utf8');
    const { data, body } = splitFrontmatter(raw);

    const perm = (data.permission ?? {}) as Record<string, unknown>;
    const caps = new Set<Capability>(['read', 'search']);
    if (perm.edit === 'allow') caps.add('edit');
    if (perm.write === 'allow') caps.add('write');

    const allowedCommands: string[] = [];
    if (perm.bash && typeof perm.bash === 'object') {
      caps.add('shell');
      for (const [cmd, rule] of Object.entries(perm.bash as Record<string, unknown>)) {
        if (cmd !== '*' && rule === 'allow') allowedCommands.push(cmd);
      }
    } else if (perm.bash === 'allow') {
      caps.add('shell');
    }
    if (perm.websearch === 'allow' || perm.webfetch === 'allow') {
      caps.add('web');
    }

    const skills: string[] = [];
    if (perm.skill && typeof perm.skill === 'object') {
      for (const [skillName, rule] of Object.entries(perm.skill as Record<string, unknown>)) {
        if (skillName !== '*' && rule === 'allow') skills.push(skillName);
      }
    }

    const model = typeof data.model === 'string' ? data.model : '';
    const tier: ModelTier = model.includes('luna') || model.includes('mini') || model.includes('flash')
      ? 'fast'
      : 'balanced';

    const agent = await saveCanonicalAgent(repoPath, {
      id,
      name: id,
      description: typeof data.description === 'string' ? data.description : '',
      tier,
      capabilities: Array.from(caps),
      allowedCommands: allowedCommands.length > 0 ? allowedCommands : undefined,
      skills,
      docs: [],
      prompt: body,
    });
    imported.push(agent);
  }

  return imported;
}
