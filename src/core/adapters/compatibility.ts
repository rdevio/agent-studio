import type {
  AgentSpecification,
  CanonicalAgent,
  CompatibilityLevel,
  PlatformCompatibilityItem,
  PlatformCompatibilityReport,
  PlatformId,
  StudioConfig,
} from '@shared/types';

function computeOverall(items: PlatformCompatibilityItem[]): CompatibilityLevel {
  if (items.some((i) => i.level === 'unsupported')) return 'partial';
  if (items.some((i) => i.level === 'instruction-only' || i.level === 'partial')) return 'partial';
  return 'native';
}

export function analyzePlatformCompatibility(
  config: StudioConfig,
  agent: CanonicalAgent,
  spec?: AgentSpecification,
): PlatformCompatibilityReport[] {
  const hasCommandAllowlist =
    (agent.allowedCommands && agent.allowedCommands.length > 0) ||
    (spec?.permissions.allowedCommands.length ?? 0) > 0;
  const hasDeniedCommands = (spec?.permissions.deniedCommands.length ?? 0) > 0;
  const isReadOnly = spec?.permissions.readOnly ?? (!agent.capabilities.includes('edit') && !agent.capabilities.includes('write'));
  const hasExplicitAsk =
    spec?.permissions.shell === 'ask' ||
    spec?.permissions.fileEdit === 'ask' ||
    spec?.permissions.web === 'ask';

  const buildReport = (platformId: PlatformId, label: string): PlatformCompatibilityReport => {
    const items: PlatformCompatibilityItem[] = [];

    if (platformId === 'opencode') {
      items.push({
        feature: 'Subagent Definitions',
        level: 'native',
        detail: 'Emits native agents/<id>.md with mode: subagent and model mapping.',
      });
      items.push({
        feature: 'Permission Policies (allow / ask / deny)',
        level: hasDeniedCommands ? 'partial' : 'native',
        detail: hasDeniedCommands
          ? 'Supports allow/ask/deny for bash patterns; deniedCommands can be mapped or enforced.'
          : 'Supports native allow/ask/deny permission rules.',
      });
      items.push({
        feature: 'Command Allowlist',
        level: hasCommandAllowlist ? 'native' : 'native',
        detail: 'Mapped directly to permission.bash pattern rules.',
      });
      items.push({
        feature: 'Skills & Documentation',
        level: 'native',
        detail: 'Linked via symlinks/junctions and permission.skill allowlist.',
      });
    } else if (platformId === 'antigravity') {
      items.push({
        feature: 'Subagent Definitions',
        level: 'native',
        detail: 'Emits plugin.json + agents/<id>.md + /agent-<id> trigger skills.',
      });
      items.push({
        feature: 'Read-Only & Tool Restrictions',
        level: isReadOnly ? 'native' : 'native',
        detail: isReadOnly
          ? 'Omits edit_file/write_file from native tools list.'
          : 'Maps capabilities to native tools (read_file, edit_file, write_file, run_command, search_web).',
      });
      items.push({
        feature: 'Command Allowlist / Ask Semantics',
        level: hasCommandAllowlist || hasExplicitAsk ? 'instruction-only' : 'native',
        detail: 'Command allowlists and ask/deny nuances are expressed in prompt instructions; platform relies on sandbox & tool approval.',
      });
      items.push({
        feature: 'Skills & Documentation',
        level: 'native',
        detail: 'Repo skills linked per folder; docs linked into plugin root.',
      });
    } else if (platformId === 'claude') {
      items.push({
        feature: 'Subagent Definitions',
        level: 'native',
        detail: 'Emits agents/<id>.md with name, description, tools, and model.',
      });
      items.push({
        feature: 'Command Allowlist',
        level: hasCommandAllowlist ? 'unsupported' : 'native',
        detail: hasCommandAllowlist
          ? 'Claude Code adapter grants Bash at tool level; fine-grained command allowlists are not enforced by the adapter.'
          : 'Tool-level grants (Read, Edit, Write, Bash, WebSearch) supported natively.',
      });
      items.push({
        feature: 'Ask vs Deny Granularity',
        level: hasExplicitAsk ? 'partial' : 'native',
        detail: 'Uses tool presence/absence rather than per-capability ask/deny.',
      });
    } else if (platformId === 'codex') {
      items.push({
        feature: 'Subagent Definitions',
        level: 'instruction-only',
        detail: 'Combined into AGENTS.studio.md rather than separate native subagent files.',
      });
      items.push({
        feature: 'Per-Agent Tool / Command Restrictions',
        level: 'instruction-only',
        detail: 'Codex adapter outputs shared Markdown instructions; runtime enforcement is workspace-level.',
      });
      items.push({
        feature: 'Skills & Documentation',
        level: 'native',
        detail: 'Linked via skills/ and docs/ symlinks/junctions.',
      });
    }

    return {
      platformId,
      label,
      overall: computeOverall(items),
      items,
    };
  };

  return (Object.keys(config.platforms) as PlatformId[]).map((pid) =>
    buildReport(pid, config.platforms[pid].label),
  );
}
