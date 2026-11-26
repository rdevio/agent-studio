import type {
  CanonicalAgent,
  GeneratedPreview,
  PlatformId,
  PlatformTargetConfig,
  SyncResult,
} from '@shared/types';

export interface PlatformSyncContext {
  repoPath: string;
  target: PlatformTargetConfig;
  agents: CanonicalAgent[];
}

export interface PlatformAdapter {
  readonly id: PlatformId;
  readonly label: string;
  preview(ctx: PlatformSyncContext): GeneratedPreview;
  sync(ctx: PlatformSyncContext): Promise<SyncResult>;
}
