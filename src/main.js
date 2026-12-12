/**
 * Entry point for PROJECT APOCALYPSE: LAST HUMAN.
 * Imports modular stylesheets and boots GameEngine.
 */

import './styles/tokens.css';
import './styles/base.css';
import './styles/menu.css';
import './styles/hud.css';
import './styles/mobile.css';

import { GameEngine } from './engine/GameEngine.js';

const engine = new GameEngine();
engine.init().catch((err) => {
  console.error('Failed to boot PROJECT APOCALYPSE:', err);
  const root = document.getElementById('menu-root');
  if (root) {
    root.innerHTML = `
      <div style="padding:2rem;color:#f8fafc;font-family:sans-serif;max-width:560px;margin:4rem auto;background:#0f172a;border:1px solid #ff5a36;">
        <h2>Không thể khởi tạo WebGL2 3D Engine</h2>
        <p>${String(err?.message || err)}</p>
      </div>
    `;
  }
});
