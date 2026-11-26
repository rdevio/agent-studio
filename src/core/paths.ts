import os from 'os';
import path from 'path';
import type { PlatformId, PlatformTargetConfig, StudioConfig } from '@shared/types';

export function expandHome(inputPath: string): string {
  if (!inputPath) return inputPath;
  if (inputPath === '~') return os.homedir();
  if (inputPath.startsWith('~/') || inputPath.startsWith('~\\')) {
    return path.join(os.homedir(), inputPath.slice(2));
  }
  return inputPath;
}

export function getDefaultPlatformPath(
  platformId: PlatformId,
  platform: NodeJS.Platform = process.platform,
  homeDir: string = os.homedir(),
): string {
  const isWin = platform === 'win32';
  const appData = process.env.APPDATA || path.join(homeDir, 'AppData', 'Roaming');

  switch (platformId) {
    case 'opencode':
      return isWin
        ? path.join(appData, 'opencode')
        : path.join(homeDir, '.config', 'opencode');
    case 'antigravity':
      return path.join(homeDir, '.gemini', 'config', 'plugins', 'agent-studio');
    case 'codex':
      return path.join(homeDir, '.codex');
    case 'claude':
      return path.join(homeDir, '.claude');
  }
}

export function createDefaultStudioConfig(
  platform: NodeJS.Platform = process.platform,
  homeDir: string = os.homedir(),
): StudioConfig {
  const makeTarget = (
    id: PlatformId,
    label: string,
    enabled: boolean,
    models: PlatformTargetConfig['models'],
  ): PlatformTargetConfig => {
    const defaultPath = getDefaultPlatformPath(id, platform, homeDir);
    return {
      id,
      label,
      enabled,
      targetPath: defaultPath,
      defaultPath,
      models,
    };
  };

  return {
    version: 1,
    autoCommit: false,
    autoPush: false,
    platforms: {
      opencode: makeTarget('opencode', 'OpenCode', true, {
        fast: 'openai/gpt-5.6-luna',
        balanced: 'openai/gpt-5.6-terra',
        deep: 'openai/gpt-5.6-terra',
      }),
      antigravity: makeTarget('antigravity', 'AntiGravity', true, {
        fast: 'flash',
        balanced: 'inherit',
        deep: 'pro',
      }),
      codex: makeTarget('codex', 'Codex', true, {
        fast: 'gpt-5-codex-mini',
        balanced: 'gpt-5-codex',
        deep: 'gpt-5-codex',
      }),
      claude: makeTarget('claude', 'Claude Code', false, {
        fast: 'haiku',
        balanced: 'sonnet',
        deep: 'opus',
      }),
    },
  };
}
