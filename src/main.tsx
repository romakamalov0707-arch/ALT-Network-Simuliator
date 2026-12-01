import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import './styles-v12.css';
import { buildPreset, STORAGE_KEY } from './model/scenarios';
import { parseImport } from './model/validation';
import type { Scenario } from './model/types';

function loadInitial(): { scenario: Scenario; restored: boolean } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const res = parseImport(raw);
      if (res.ok && res.scenario) return { scenario: res.scenario, restored: true };
    }
  } catch { /* жад қолжетімсіз — әдепкі сценарий */ }
  // Жаңа пайдаланушыға демонстрациялық сценарий: оңтайландыру кандидаты (расталған шешім емес)
  return { scenario: buildPreset('optimizedCandidate'), restored: false };
}

const { scenario, restored } = loadInitial();
createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App initial={scenario} restored={restored} />
  </React.StrictMode>,
);
