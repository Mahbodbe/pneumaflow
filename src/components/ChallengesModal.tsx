import React from 'react';
import { LAB_CHALLENGES, type LabChallenge } from '../engine/challenges';

interface ChallengesModalProps {
  completedIds: string[];
  activeChallengeId: string | null;
  onStartChallenge: (challenge: LabChallenge) => void;
  onClose: () => void;
}

export const ChallengesModal: React.FC<ChallengesModalProps> = ({
  completedIds,
  activeChallengeId,
  onStartChallenge,
  onClose,
}) => {
  const doneSet = new Set(completedIds);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card lab-modal-card"
        role="dialog"
        aria-modal="true"
        aria-label="Interactive Engineering Lab"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h3>Interactive Lab &amp; Challenges</h3>
            <p className="modal-sub">
              Solve real pneumatic, troubleshooting, and SIMATIC S7-1200 PLC exercises with automated Pass/Fail verification ({doneSet.size}/{LAB_CHALLENGES.length} completed).
            </p>
          </div>
          <button type="button" className="btn" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="modal-body lab-list">
          {LAB_CHALLENGES.map((ch) => {
            const done = doneSet.has(ch.id);
            const active = activeChallengeId === ch.id;
            return (
              <div
                key={ch.id}
                className={`lab-card ${done ? 'is-done' : ''} ${active ? 'is-active' : ''}`}
              >
                <div className="lab-card-head">
                  <strong>
                    {done ? '✓ ' : ''}
                    {ch.title}
                  </strong>
                  <div className="lab-badges">
                    <span className="lab-cat-badge">{ch.category}</span>
                    <span className={`lab-diff-badge is-${ch.difficulty.toLowerCase()}`}>
                      {ch.difficulty}
                    </span>
                  </div>
                </div>
                <p className="lab-brief">{ch.brief}</p>
                <div className="lab-card-foot">
                  <button
                    type="button"
                    className={`btn ${active ? '' : 'btn-active'}`}
                    onClick={() => {
                      onStartChallenge(ch);
                      onClose();
                    }}
                  >
                    {active ? 'Restart Challenge' : done ? 'Replay' : 'Start Challenge'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
