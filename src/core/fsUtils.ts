import fs from 'fs/promises';
import path from 'path';

/** Normalize line endings to LF so Git diffs stay clean across macOS, Linux, and Windows. */
export function toLF(content: string): string {
  return content.replace(/\r\n/g, '\n');
}

export async function ensureDir(dirPath: string): Promise<void> {
  await fs.mkdir(dirPath, { recursive: true });
}

export async function writeFileLF(filePath: string, content: string): Promise<void> {
  await ensureDir(path.dirname(filePath));
  await fs.writeFile(filePath, toLF(content), 'utf8');
}

export async function fileExists(targetPath: string): Promise<boolean> {
  try {
    await fs.lstat(targetPath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Links `sourceDir` into `linkPath` without duplicating Git-tracked files.
 * Uses directory `junction` on Windows (works without admin rights) and `dir` symlink on POSIX.
 * Falls back to recursive copy if symlink creation is disallowed by the OS.
 */
export async function linkOrCopyDir(sourceDir: string, linkPath: string): Promise<'linked' | 'copied'> {
  await ensureDir(path.dirname(linkPath));

  try {
    const stat = await fs.lstat(linkPath);
    if (stat.isSymbolicLink()) {
      const existing = await fs.readlink(linkPath);
      if (path.resolve(path.dirname(linkPath), existing) === path.resolve(sourceDir)) {
        return 'linked';
      }
      await fs.unlink(linkPath);
    } else {
      await fs.rm(linkPath, { recursive: true, force: true });
    }
  } catch {
    // linkPath does not exist yet
  }

  const symlinkType = process.platform === 'win32' ? 'junction' : 'dir';
  try {
    await fs.symlink(sourceDir, linkPath, symlinkType);
    return 'linked';
  } catch {
    await fs.cp(sourceDir, linkPath, { recursive: true });
    return 'copied';
  }
}
