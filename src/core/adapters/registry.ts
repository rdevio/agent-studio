import type {
  CanonicalAgent,
  GeneratedPreview,
  PlatformId,
  StudioConfig,
  SyncResult,
} from '@shared/types';
import type { PlatformAdapter } from './types';
import { openCodeAdapter } from './opencode';
import { antiGravityAdapter } from './antigravity';
import { codexAdapter } from './codex';
import { claudeAdapter } from './claude';

const ADAPTERS: Record<PlatformId, PlatformAdapter> = {
  opencode: openCodeAdapter,
  antigravity: antiGravityAdapter,
  codex: codexAdapter,
  claude: claudeAdapter,
};

export function getAdapter(id: PlatformId): PlatformAdapter {
  return ADAPTERS[id];
}

export function listAdapters(): PlatformAdapter[] {
  return Object.values(ADAPTERS);
}

export function previewAllPlatforms(
  repoPath: string,
  config: StudioConfig,
  agents: CanonicalAgent[],
): GeneratedPreview[] {
  return listAdapters()
    .filter((adapter) => config.platforms[adapter.id]?.enabled)
    .map((adapter) =>
      adapter.preview({
        repoPath,
        target: config.platforms[adapter.id],
        agents,
      }),
    );
}

export async function syncAllPlatforms(
  repoPath: string,
  config: StudioConfig,
  agents: CanonicalAgent[],
): Promise<SyncResult[]> {
  const results: SyncResult[] = [];
  for (const adapter of listAdapters()) {
    const target = config.platforms[adapter.id];
    if (!target?.enabled) continue;
    try {
      results.push(await adapter.sync({ repoPath, target, agents }));
    } catch (err) {
      results.push({
        platformId: adapter.id,
        success: false,
        writtenFiles: [],
        linkedDirs: [],
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
  return results;
}
