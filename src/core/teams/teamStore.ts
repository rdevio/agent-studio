import fs from 'fs/promises';
import path from 'path';
import type { AgentTeam } from '@shared/types';
import { slugify } from '../canonical';
import { ensureDir, fileExists, writeFileLF } from '../fsUtils';

const TEAMS_DIR = 'teams';

export function getTeamFilePath(repoPath: string, teamId: string): string {
  return path.join(repoPath, TEAMS_DIR, `${slugify(teamId)}.team.json`);
}

export async function listTeams(repoPath: string): Promise<AgentTeam[]> {
  const dir = path.join(repoPath, TEAMS_DIR);
  if (!(await fileExists(dir))) return [];
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const teams: AgentTeam[] = [];

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.team.json')) continue;
    try {
      const raw = await fs.readFile(path.join(dir, entry.name), 'utf8');
      const parsed = JSON.parse(raw) as AgentTeam;
      if (parsed.schemaVersion === 1 && parsed.id) {
        teams.push(parsed);
      }
    } catch {
      // Skip malformed team file
    }
  }

  return teams.sort((a, b) => a.id.localeCompare(b.id));
}

export async function saveTeam(repoPath: string, team: AgentTeam): Promise<AgentTeam> {
  const id = slugify(team.id || team.name);
  const normalized: AgentTeam = {
    ...team,
    schemaVersion: 1,
    id,
    name: team.name.trim() || id,
  };
  await ensureDir(path.join(repoPath, TEAMS_DIR));
  await writeFileLF(getTeamFilePath(repoPath, id), `${JSON.stringify(normalized, null, 2)}\n`);
  return normalized;
}

export async function deleteTeam(repoPath: string, teamId: string): Promise<void> {
  await fs.rm(getTeamFilePath(repoPath, teamId), { force: true });
}
