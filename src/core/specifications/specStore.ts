import fs from 'fs/promises';
import path from 'path';
import type { AgentSpecification } from '@shared/types';
import { slugify } from '../canonical';
import { ensureDir, fileExists, writeFileLF } from '../fsUtils';

const SPECS_DIR = 'specs';

export function getSpecFilePath(repoPath: string, agentId: string): string {
  return path.join(repoPath, SPECS_DIR, `${slugify(agentId)}.spec.json`);
}

export async function listAgentSpecs(repoPath: string): Promise<AgentSpecification[]> {
  const dir = path.join(repoPath, SPECS_DIR);
  if (!(await fileExists(dir))) return [];
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const specs: AgentSpecification[] = [];

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.spec.json')) continue;
    try {
      const raw = await fs.readFile(path.join(dir, entry.name), 'utf8');
      const parsed = JSON.parse(raw) as AgentSpecification;
      if (parsed.schemaVersion === 1 && parsed.identity?.id) {
        specs.push(parsed);
      }
    } catch {
      // Skip malformed spec file rather than crashing workspace load
    }
  }

  return specs.sort((a, b) => a.identity.id.localeCompare(b.identity.id));
}

export async function saveAgentSpec(
  repoPath: string,
  spec: AgentSpecification,
): Promise<AgentSpecification> {
  const id = slugify(spec.identity.id || spec.identity.name);
  const normalized: AgentSpecification = {
    ...spec,
    schemaVersion: 1,
    identity: {
      ...spec.identity,
      id,
      name: spec.identity.name.trim() || id,
    },
  };
  await ensureDir(path.join(repoPath, SPECS_DIR));
  await writeFileLF(getSpecFilePath(repoPath, id), `${JSON.stringify(normalized, null, 2)}\n`);
  return normalized;
}

export async function deleteAgentSpec(repoPath: string, agentId: string): Promise<void> {
  await fs.rm(getSpecFilePath(repoPath, agentId), { force: true });
}
