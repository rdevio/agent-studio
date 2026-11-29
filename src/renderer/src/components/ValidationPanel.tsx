import { AlertCircle, AlertTriangle, Info } from 'lucide-react';
import type { ValidationFinding } from '@shared/types';

interface Props {
  findings: ValidationFinding[];
  title?: string;
}

export function ValidationPanel({ findings, title = 'Validation Results' }: Props) {
  const errors = findings.filter((f) => f.severity === 'error');
  const warnings = findings.filter((f) => f.severity === 'warning');
  const infos = findings.filter((f) => f.severity === 'info');

  return (
    <div className="platform-card" style={{ marginTop: 12 }}>
      <div className="space-between" style={{ marginBottom: 8 }}>
        <strong style={{ fontSize: 13 }}>{title}</strong>
        <div className="row" style={{ fontSize: 11 }}>
          <span style={{ color: '#fca5a5' }}>{errors.length} error(s)</span>
          <span style={{ color: '#fcd34d' }}>{warnings.length} warning(s)</span>
          <span style={{ color: '#93c5fd' }}>{infos.length} info</span>
        </div>
      </div>

      {findings.length === 0 ? (
        <div style={{ fontSize: 12, color: '#6ee7b7' }}>
          All deterministic structural, permission, and knowledge checks passed.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {findings.map((f, idx) => {
            const color =
              f.severity === 'error'
                ? '#fca5a5'
                : f.severity === 'warning'
                  ? '#fcd34d'
                  : '#93c5fd';
            const Icon =
              f.severity === 'error'
                ? AlertCircle
                : f.severity === 'warning'
                  ? AlertTriangle
                  : Info;

            return (
              <div
                key={`${f.ruleId}-${f.field}-${idx}`}
                style={{
                  border: `1px solid ${f.severity === 'error' ? 'rgba(239,68,68,0.4)' : 'var(--border)'}`,
                  borderRadius: 6,
                  padding: '8px 10px',
                  background: '#0b1120',
                  fontSize: 12,
                }}
              >
                <div className="row" style={{ color, fontWeight: 600 }}>
                  <Icon size={13} />
                  <span>{f.ruleId}</span>
                  <span style={{ color: 'var(--muted)', fontWeight: 400 }}>({f.field})</span>
                  {f.isHeuristic && (
                    <span
                      style={{
                        fontSize: 10,
                        padding: '1px 6px',
                        borderRadius: 999,
                        border: '1px solid var(--border)',
                        color: 'var(--muted)',
                      }}
                    >
                      heuristic
                    </span>
                  )}
                </div>
                <div style={{ marginTop: 4 }}>{f.message}</div>
                <div style={{ marginTop: 3, color: 'var(--muted)', fontSize: 11 }}>
                  Suggestion: {f.suggestion}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
