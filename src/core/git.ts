import { execFile } from 'child_process';
import { promisify } from 'util';
import path from 'path';
import type { GitStatusSummary } from '@shared/types';
import { ensureDir, fileExists } from './fsUtils';

const execFileAsync = promisify(execFile);

async function runGit(cwd: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync('git', args, { cwd });
  return stdout.trim();
}

export async function isGitRepo(repoPath: string): Promise<boolean> {
  return fileExists(path.join(repoPath, '.git'));
}

export async function initOrCloneRepo(localPath: string, remoteUrl?: string): Promise<void> {
  if (await isGitRepo(localPath)) return;

  if (remoteUrl && remoteUrl.trim()) {
    const parent = path.dirname(localPath);
    await ensureDir(parent);
    await execFileAsync('git', ['clone', remoteUrl.trim(), localPath], { cwd: parent });
    return;
  }

  await ensureDir(localPath);
  await runGit(localPath, ['init']);
}

export async function getGitStatus(repoPath: string): Promise<GitStatusSummary> {
  if (!(await isGitRepo(repoPath))) {
    return {
      isRepo: false,
      branch: '',
      remoteUrl: '',
      changedFiles: [],
      ahead: 0,
      behind: 0,
    };
  }

  let branch = 'main';
  try {
    branch = (await runGit(repoPath, ['rev-parse', '--abbrev-ref', 'HEAD'])) || 'main';
  } catch {
    branch = 'main';
  }

  let remoteUrl = '';
  try {
    remoteUrl = await runGit(repoPath, ['remote', 'get-url', 'origin']);
  } catch {
    remoteUrl = '';
  }

  const porcelain = await runGit(repoPath, ['status', '--porcelain']);
  const changedFiles = porcelain
    ? porcelain.split('\n').map((line) => line.slice(3).trim()).filter(Boolean)
    : [];

  let ahead = 0;
  let behind = 0;
  try {
    const counts = await runGit(repoPath, ['rev-list', '--left-right', '--count', `HEAD...@{u}`]);
    const [a, b] = counts.split(/\s+/).map(Number);
    ahead = a || 0;
    behind = b || 0;
  } catch {
    // No upstream branch configured yet
  }

  return { isRepo: true, branch, remoteUrl, changedFiles, ahead, behind };
}

export async function gitPull(repoPath: string): Promise<string> {
  return runGit(repoPath, ['pull', '--rebase']);
}

export async function gitCommitAndPush(
  repoPath: string,
  message: string,
  push: boolean,
): Promise<{ committed: boolean; pushed: boolean; output: string }> {
  await runGit(repoPath, ['add', '-A']);
  const status = await runGit(repoPath, ['status', '--porcelain']);
  if (!status) {
    return { committed: false, pushed: false, output: 'Nothing to commit' };
  }

  const commitOut = await runGit(repoPath, ['commit', '-m', message]);
  let pushed = false;
  let pushOut = '';
  if (push) {
    try {
      pushOut = await runGit(repoPath, ['push']);
      pushed = true;
    } catch (err) {
      pushOut = err instanceof Error ? err.message : String(err);
    }
  }

  return {
    committed: true,
    pushed,
    output: [commitOut, pushOut].filter(Boolean).join('\n'),
  };
}
