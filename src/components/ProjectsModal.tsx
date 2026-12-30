import React, { useState } from 'react';
import type { Circuit } from '../engine/types';

export interface SavedProject {
  id: string;
  name: string;
  savedAt: string;
  circuit: Circuit;
}

const PROJECTS_KEY = 'pneumaflow-projects-v1';

export function loadSavedProjects(): SavedProject[] {
  try {
    const raw = localStorage.getItem(PROJECTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function persistSavedProjects(list: SavedProject[]): void {
  try {
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(list));
  } catch {
    // ignore quota error
  }
}

interface ProjectsModalProps {
  currentCircuit: Circuit;
  onLoadProject: (circuit: Circuit) => void;
  onClose: () => void;
}

export const ProjectsModal: React.FC<ProjectsModalProps> = ({
  currentCircuit,
  onLoadProject,
  onClose,
}) => {
  const [projects, setProjects] = useState<SavedProject[]>(() =>
    loadSavedProjects()
  );
  const [saveName, setSaveName] = useState(
    currentCircuit.name || 'My Circuit'
  );

  const updateList = (next: SavedProject[]) => {
    setProjects(next);
    persistSavedProjects(next);
  };

  const handleSaveCurrent = () => {
    const trimmed = saveName.trim() || 'Untitled Circuit';
    const entry: SavedProject = {
      id: `proj-${Date.now().toString(36)}`,
      name: trimmed,
      savedAt: new Date().toISOString(),
      circuit: {
        ...structuredClone(currentCircuit),
        name: trimmed,
      },
    };
    updateList([entry, ...projects]);
  };

  const handleDelete = (id: string) => {
    updateList(projects.filter((p) => p.id !== id));
  };

  const handleDuplicate = (proj: SavedProject) => {
    const copy: SavedProject = {
      id: `proj-${Date.now().toString(36)}`,
      name: `${proj.name} (Copy)`,
      savedAt: new Date().toISOString(),
      circuit: {
        ...structuredClone(proj.circuit),
        id: `custom-${Date.now().toString(36)}`,
        name: `${proj.name} (Copy)`,
      },
    };
    updateList([copy, ...projects]);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card cascade-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h3>Local Projects Manager</h3>
            <p className="modal-subtitle">
              Save, organize, and switch between multiple circuits stored in your
              browser.
            </p>
          </div>
          <button type="button" className="btn" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="modal-body">
          <div className="project-save-row">
            <input
              type="text"
              value={saveName}
              onChange={(e) => setSaveName(e.target.value)}
              placeholder="Project name…"
            />
            <button
              type="button"
              className="btn btn-active"
              onClick={handleSaveCurrent}
            >
              Save Current
            </button>
          </div>

          {projects.length === 0 ? (
            <div className="telemetry-box" style={{ marginTop: 12 }}>
              No saved projects yet. Click <strong>Save Current</strong> above to
              bookmark this circuit.
            </div>
          ) : (
            <div className="projects-list">
              {projects.map((p) => (
                <div key={p.id} className="project-item">
                  <div className="project-meta">
                    <strong>{p.name}</strong>
                    <span>
                      {p.circuit.components.length} components •{' '}
                      {p.circuit.connections.length} links •{' '}
                      {new Date(p.savedAt).toLocaleString()}
                    </span>
                  </div>
                  <div className="project-actions">
                    <button
                      type="button"
                      className="btn btn-sm btn-active"
                      onClick={() => {
                        onLoadProject(structuredClone(p.circuit));
                        onClose();
                      }}
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => handleDuplicate(p)}
                    >
                      Copy
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      onClick={() => handleDelete(p.id)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
