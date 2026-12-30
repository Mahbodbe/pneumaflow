import React, { useMemo, useState } from 'react';
import {
  analyzeCascadeSequence,
  generateCascadeCircuit,
} from '../engine/cascadeGenerator';
import type { Circuit } from '../engine/types';

interface CascadeGeneratorModalProps {
  onGenerate: (circuit: Circuit) => void;
  onClose: () => void;
}

const EXAMPLES = [
  'A+ B+ B- A-',
  'A+ B+ A- B-',
  'A+ B+ B- C+ C- A-',
  'A+ B+ C+ C- B- A-',
  'A+ A- B+ B-',
];

export const CascadeGeneratorModal: React.FC<CascadeGeneratorModalProps> = ({
  onGenerate,
  onClose,
}) => {
  const [sequence, setSequence] = useState('A+ B+ B- C+ C- A-');
  const analysis = useMemo(() => analyzeCascadeSequence(sequence), [sequence]);

  const handleBuild = () => {
    const { circuit } = generateCascadeCircuit(sequence);
    if (circuit) {
      onGenerate(circuit);
      onClose();
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card cascade-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h3>Automatic Cascade Circuit Generator</h3>
            <p className="modal-subtitle">
              Enter any cyclic pneumatic sequence — auto-partitions conflict-free
              groups &amp; builds the complete ISO 1219-1 schematic.
            </p>
          </div>
          <button type="button" className="btn" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="modal-body">
          <label className="field">
            <span>Cycle Sequence (e.g. A+ B+ B- A-)</span>
            <input
              type="text"
              value={sequence}
              onChange={(e) => setSequence(e.target.value)}
              placeholder="A+ B+ B- C+ C- A-"
              autoFocus
            />
          </label>

          <div className="cascade-examples">
            {EXAMPLES.map((ex) => (
              <button
                key={ex}
                type="button"
                className="btn btn-sm"
                onClick={() => setSequence(ex)}
              >
                {ex}
              </button>
            ))}
          </div>

          {!analysis.valid ? (
            <div className="conflict-box">{analysis.error}</div>
          ) : (
            <div className="cascade-preview">
              <div className="cascade-summary">
                <strong>Cylinders:</strong> {analysis.cylinders.join(', ')} •{' '}
                <strong>Groups:</strong> {analysis.groups.length} •{' '}
                <strong>Reversing 5/2 Valves:</strong>{' '}
                {analysis.groups.length - 1}
              </div>

              <div className="cascade-groups">
                {analysis.groups.map((g) => (
                  <div key={g.index} className="cascade-group-card">
                    <div className="cascade-group-title">
                      Group {g.index}:{' '}
                      <code>{g.steps.map((s) => s.raw).join('  ')}</code>
                    </div>
                    <div className="cascade-eq">
                      <strong>Switch:</strong> {g.entryEquation}
                    </div>
                    {g.stepEquations.map((eq, idx) => (
                      <div key={idx} className="cascade-eq">
                        {eq}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-active"
            disabled={!analysis.valid}
            onClick={handleBuild}
          >
            Generate Cascade Circuit
          </button>
        </div>
      </div>
    </div>
  );
};
