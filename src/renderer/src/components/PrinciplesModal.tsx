interface Props {
  onClose: () => void;
}

const CONCEPTS = [
  {
    concept: 'Agent',
    purpose: 'Independent responsibility or execution role',
    example: 'Independent code review or codebase exploration may justify a separate agent.',
  },
  {
    concept: 'Skill',
    purpose: 'Reusable specialized knowledge or procedure',
    example: 'Kotlin expertise or Android Navigation conventions should generally be a Skill.',
  },
  {
    concept: 'Documentation',
    purpose: 'Project-specific knowledge',
    example: 'API discovery notes, SDK architecture specs, or domain rules.',
  },
  {
    concept: 'Rule',
    purpose: 'Engineering constraint',
    example: 'Always preserve existing public contracts; never commit secrets.',
  },
  {
    concept: 'Tool',
    purpose: 'Executable capability',
    example: 'Gradle build execution, file reading, or search commands.',
  },
  {
    concept: 'Quality Gate',
    purpose: 'Deterministic verification',
    example: 'Unit tests, typechecks, and schema validation before publishing.',
  },
  {
    concept: 'Workflow',
    purpose: 'Coordination of responsibilities',
    example: 'Declarative handoff from Developer -> Reviewer -> Human approval.',
  },
];

export function PrinciplesModal({ onClose }: Props) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="topbar space-between">
          <strong>Agent Design Principles & Concept Guide</strong>
          <button className="btn" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="modal-body" style={{ fontSize: 13, lineHeight: 1.6 }}>
          <p style={{ color: 'var(--muted)', marginTop: 0 }}>
            Agent Studio provides a Guided Agent Design System: you remain in control of choosing
            roles, agent count, and team composition. More agents do not automatically improve
            quality—use the minimum sufficient complexity.
          </p>

          <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 16 }}>
            <thead>
              <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border)' }}>
                <th style={{ padding: '8px 6px' }}>Concept</th>
                <th style={{ padding: '8px 6px' }}>Purpose</th>
                <th style={{ padding: '8px 6px' }}>Example</th>
              </tr>
            </thead>
            <tbody>
              {CONCEPTS.map((row) => (
                <tr key={row.concept} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '8px 6px', fontWeight: 600 }}>{row.concept}</td>
                  <td style={{ padding: '8px 6px' }}>{row.purpose}</td>
                  <td style={{ padding: '8px 6px', color: 'var(--muted)' }}>{row.example}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="platform-card">
            <strong style={{ fontSize: 12 }}>Core Engineering Principles</strong>
            <ul style={{ margin: '6px 0 0', paddingLeft: 18, color: 'var(--muted)', fontSize: 12 }}>
              <li>Separation of concerns & explicit non-goal boundaries</li>
              <li>Progressive disclosure: reference skills & docs instead of duplicating them</li>
              <li>Least privilege: keep Reviewer/Explorer/Security Reviewer read-only by default</li>
              <li>Independent verification & bounded review feedback loops</li>
              <li>Human-in-the-loop checkpoints for risky or ambiguous decisions</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
