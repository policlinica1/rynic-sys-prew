// RUNIC.SYS — AI Lab & Upgraded Binary Symbol Root Daemon GLITCH-7 (Containment Aura, Jaw Sync, Parallax & SAFE/OVERCLOCK Modes)
window.RunicAI = (() => {
  let ollamaUrl = 'http://localhost:11434';
  let activeModel = 'llama3';
  let isOnline = false;
  let decryptTimer = null;
  let activeAbortController = null;
  let daemonState = 'CONTAINED';
  let kernelMode = 'SAFE'; // 'SAFE' | 'OVERCLOCK'
  let glitchBurst = 0;
  let speechEnergy = 0;
  let eyeFlare = 0;

  const RUNE_CHARS = '01√∑∫ΔΩ≈≠∞∂∇⊕⊗░▒▓ᔑʖᓵ↸ᒷ⎓⊣';

  const KNOWN_POPULAR_MODS = [
    { id: 'sodium', name: 'Sodium' },
    { id: 'embeddium', name: 'Embeddium' },
    { id: 'lithium', name: 'Lithium' },
    { id: 'ferrite-core', name: 'FerriteCore' },
    { id: 'immediatelyfast', name: 'ImmediatelyFast' },
    { id: 'entityculling', name: 'Entity Culling' },
    { id: 'modernfix', name: 'ModernFix' },
    { id: 'iris', name: 'Iris Shaders' },
    { id: 'oculus', name: 'Oculus' },
    { id: 'create', name: 'Create' },
    { id: 'mekanism', name: 'Mekanism' },
    { id: 'applied-energistics-2', name: 'Applied Energistics 2' },
    { id: 'thermal-expansion', name: 'Thermal Expansion' },
    { id: 'ars-nouveau', name: 'Ars Nouveau' },
    { id: 'irons-spells-n-spellbooks', name: "Iron's Spells 'n Spellbooks" },
    { id: 'botania', name: 'Botania' },
    { id: 'occultism', name: 'Occultism' },
    { id: 'cataclysm', name: "L_Ender 's Cataclysm" },
    { id: 'twilightforest', name: 'The Twilight Forest' },
    { id: 'better-combat', name: 'Better Combat' },
    { id: 'apotheosis', name: 'Apotheosis' },
    { id: 'biomes-o-plenty', name: "Biomes O' Plenty" },
    { id: 'terralith', name: 'Terralith' },
    { id: 'yungs-better-dungeons', name: "YUNG's Better Dungeons" },
    { id: 'jei', name: 'Just Enough Items' },
    { id: 'roughly-enough-items', name: 'Roughly Enough Items' },
    { id: 'jade', name: 'Jade' },
    { id: 'xaeros-minimap', name: "Xaero's Minimap" },
    { id: 'xaeros-world-map', name: "Xaero's World Map" },
    { id: 'journeymap', name: 'JourneyMap' },
    { id: 'sophisticated-backpacks', name: 'Sophisticated Backpacks' },
    { id: 'farmers-delight', name: "Farmer's Delight" },
    { id: 'waystones', name: 'Waystones' },
    { id: 'mouse-tweaks', name: 'Mouse Tweaks' },
    { id: 'appleskin', name: 'AppleSkin' }
  ];

  function esc(str) {
    return String(str || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function getPackSnapshot() {
    const version = document.getElementById('versionSelect')?.value || '1.21.1';
    const loader = document.getElementById('loaderSelect')?.value || 'neoforge';
    const ram = document.getElementById('ramMetric')?.textContent || '~1.6 ГБ';
    const items = typeof window.RunicGetPackItems === 'function' ? window.RunicGetPackItems() : [];
    const profileName = document.getElementById('profileSelect')?.selectedOptions?.[0]?.textContent || 'Активный профиль';
    return { version, loader, ram, items, mods: items.map(i => i.title), profileName };
  }

  function updateContextBadge() {
    const pack = getPackSnapshot();
    const outBox = document.getElementById('aiLabOutput');
    if (!outBox) return;
    const header = outBox.parentElement?.querySelector('.telemetry-header span:last-child');
    if (header) {
      header.textContent = `CTX: ${pack.loader.toUpperCase()} ${pack.version} • ${pack.mods.length} МОД.`;
    }
  }

  function isAlreadyInstalled(modId, modName, pack) {
    const idLow = (modId || '').toLowerCase();
    const nameLow = (modName || '').toLowerCase();
    return pack.items.some(item => {
      const iId = (item.id || '').toLowerCase();
      const iTitle = (item.title || '').toLowerCase();
      return (idLow && iId === idLow) || iTitle === nameLow || iTitle.includes(nameLow) || nameLow.includes(iTitle);
    });
  }

  function extractModCandidatesFromText(text, pack) {
    const found = [];
    const seen = new Set();

    function pushCandidate(rawName, idHint = '') {
      const clean = String(rawName || '')
        .replace(/[*_`~[\]()]/g, '')
        .replace(/^(mod|мод)\s*:\s*/i, '')
        .trim();
      if (clean.length < 3 || clean.length > 44) return;
      if (!/[a-zA-Z]/.test(clean)) return;
      const key = clean.toLowerCase();
      if (seen.has(key)) return;
      if (isAlreadyInstalled(idHint, clean, pack)) return;
      seen.add(key);
      found.push({ id: idHint, name: clean });
    }

    const tagRegex = /\[MOD:\s*([^\]]+)\]/gi;
    let m;
    while ((m = tagRegex.exec(text)) !== null) {
      pushCandidate(m[1]);
    }

    const lowerText = text.toLowerCase();
    KNOWN_POPULAR_MODS.forEach((km) => {
      const escaped = km.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i');
      if (re.test(lowerText)) {
        pushCandidate(km.name, km.id);
      }
    });

    const highlightRegex = /(?:\*\*|`|«|")([A-Z][A-Za-z0-9' -]{2,34})(?:\*\*|`|»|")/g;
    while ((m = highlightRegex.exec(text)) !== null) {
      pushCandidate(m[1]);
    }

    return found.slice(0, 60);
  }

  function applyKernelModeUI() {
    const shell = document.getElementById('mascotShellBox');
    const safeBtn = document.getElementById('modeSafeBtn');
    const ocBtn = document.getElementById('modeOverclockBtn');
    const subLabel = document.getElementById('mascotSubLabel');

    const isOC = kernelMode === 'OVERCLOCK';
    if (shell) {
      shell.style.borderColor = isOC ? 'rgba(239, 68, 68, 0.45)' : 'rgba(56, 189, 248, 0.25)';
      shell.style.boxShadow = isOC
        ? 'inset 0 0 32px rgba(239, 68, 68, 0.16), 0 0 22px rgba(239, 68, 68, 0.18)'
        : 'inset 0 0 28px rgba(0, 0, 0, 0.85), 0 0 18px rgba(56, 189, 248, 0.1)';
    }

    if (safeBtn && ocBtn) {
      safeBtn.style.background = !isOC ? 'rgba(56, 189, 248, 0.22)' : 'transparent';
      safeBtn.style.color = !isOC ? '#7dd3fc' : '#64748b';
      safeBtn.style.borderColor = !isOC ? 'rgba(56, 189, 248, 0.45)' : 'transparent';

      ocBtn.style.background = isOC ? 'rgba(239, 68, 68, 0.25)' : 'transparent';
      ocBtn.style.color = isOC ? '#fca5a5' : '#64748b';
      ocBtn.style.borderColor = isOC ? 'rgba(239, 68, 68, 0.5)' : 'transparent';
    }

    if (subLabel) {
      subLabel.textContent = isOC
        ? 'OVERCLOCK // АГРЕССИВНЫЙ АНАЛИЗ'
        : 'SAFE_MODE // СТАБИЛЬНЫЙ КОНТУР';
      subLabel.style.color = isOC ? '#fca5a5' : '#94a3b8';
    }

    setDaemonState(daemonState);
  }

  function setKernelMode(mode) {
    kernelMode = mode === 'OVERCLOCK' ? 'OVERCLOCK' : 'SAFE';
    glitchBurst = kernelMode === 'OVERCLOCK' ? 18 : 8;
    eyeFlare = 1;
    applyKernelModeUI();
  }

  function initMascot() {
    const box = document.getElementById('glitchMascotBox');
    if (!box) return;

    box.innerHTML = `
      <div id="mascotShellBox" style="display:flex;flex-direction:column;align-items:center;justify-content:space-between;height:100%;padding:14px 12px;border-radius:18px;background:rgba(4,6,12,0.9);border:1px solid rgba(56,189,248,0.25);box-shadow:inset 0 0 28px rgba(0,0,0,0.85);transition:border-color 0.35s ease, box-shadow 0.35s ease;">
        <div style="width:100%;display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <span class="mono" style="font-size:11px;font-weight:700;color:#e2e8f0;letter-spacing:0.06em;">ROOT // GLITCH-7</span>
          <span id="daemonModeBadge" class="mono" style="font-size:9.5px;padding:2px 6px;border-radius:5px;background:rgba(255,255,255,0.06);color:#7dd3fc;border:1px solid rgba(56,189,248,0.3);">CONTAINED</span>
        </div>

        <div style="position:relative;display:grid;place-items:center;">
          <canvas id="daemonMatrixCanvas" width="214" height="236" style="border-radius:14px;background:#020307;border:1px solid rgba(255,255,255,0.12);cursor:pointer;" title="Кликни для вспышки ядра"></canvas>
        </div>

        <div style="width:100%;margin-top:9px;display:flex;flex-direction:column;gap:6px;">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:3px;border-radius:9px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.07);">
            <button id="modeSafeBtn" class="mono" style="padding:4px 6px;border-radius:6px;border:1px solid transparent;font-size:9.5px;font-weight:700;cursor:pointer;transition:all 0.25s ease;">SAFE_MODE</button>
            <button id="modeOverclockBtn" class="mono" style="padding:4px 6px;border-radius:6px;border:1px solid transparent;font-size:9.5px;font-weight:700;cursor:pointer;transition:all 0.25s ease;">OVERCLOCK</button>
          </div>
          <div id="mascotSubLabel" class="mono" style="font-size:9.5px;color:#94a3b8;text-align:center;letter-spacing:0.03em;">SAFE_MODE // СТАБИЛЬНЫЙ КОНТУР</div>
        </div>
      </div>
    `;

    document.getElementById('modeSafeBtn')?.addEventListener('click', () => setKernelMode('SAFE'));
    document.getElementById('modeOverclockBtn')?.addEventListener('click', () => setKernelMode('OVERCLOCK'));

    const canvas = document.getElementById('daemonMatrixCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    let lookX = 0, lookY = 0;
    let smoothLookX = 0, smoothLookY = 0;
    let blinkTimer = 0, isBlinking = false;
    const sparks = [];

    window.addEventListener('mousemove', (e) => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width) return;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      lookX = Math.max(-1, Math.min(1, (e.clientX - cx) / 240));
      lookY = Math.max(-1, Math.min(1, (e.clientY - cy) / 240));
    }, { passive: true });

    canvas.addEventListener('click', () => {
      glitchBurst = 18;
      eyeFlare = 1.2;
      speechEnergy = 1;
      for (let i = 0; i < 18; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 1.2 + Math.random() * 2.6;
        sparks.push({
          x: canvas.width / 2,
          y: canvas.height / 2,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          alpha: 1
        });
      }
      setDaemonState('OVERRIDE_PULSE');
      setTimeout(() => setDaemonState('CONTAINED'), 950);
    });

    const MASK = [
      '011000000000000000110',
      '011100000000000001110',
      '001110000000000011100',
      '000111001111100111000',
      '000011111111111110000',
      '000111111111111111000',
      '001111111111111111100',
      '011111111111111111110',
      '011122221111122221110',
      '011122221111122221110',
      '011112211111112211110',
      '001111111101111111100',
      '001111111000111111100',
      '000111111111111111000',
      '000113131313131311000',
      '000011333333333110000',
      '000011131313131110000',
      '000001111111111100000',
      '000000111111111000000',
      '000000011111110000000',
      '000000001111100000000',
      '000000000111000000000',
      '000000000010000000000'
    ];

    const COLS = 21, ROWS = 23;
    const cellW = canvas.width / COLS;
    const cellH = canvas.height / ROWS;
    const grid = Array.from({ length: ROWS }, () =>
      Array.from({ length: COLS }, () => RUNE_CHARS[Math.floor(Math.random() * RUNE_CHARS.length)])
    );

    const OUTER_RING = '01√∑∫ΔΩ≈≠∞∂∇⊕⊗ᔑʖᓵ↸';

    let frame = 0;
    function renderMatrix() {
      const tabActive = document.getElementById('tab-ailab')?.classList.contains('active');
      if (!tabActive || document.hidden) {
        requestAnimationFrame(renderMatrix);
        return;
      }

      frame++;
      smoothLookX += (lookX - smoothLookX) * 0.14;
      smoothLookY += (lookY - smoothLookY) * 0.14;

      if (speechEnergy > 0) speechEnergy = Math.max(0, speechEnergy - 0.04);
      if (eyeFlare > 0) eyeFlare = Math.max(0, eyeFlare - 0.03);
      if (glitchBurst > 0) glitchBurst--;

      const isOC = kernelMode === 'OVERCLOCK';
      const isBusy = daemonState !== 'CONTAINED' || glitchBurst > 0;
      const isCrimson = isOC || isBusy;

      if (frame % (isOC ? 3 : 4) === 0) {
        const mutCount = isOC ? 28 : 16;
        for (let i = 0; i < mutCount; i++) {
          const r = Math.floor(Math.random() * ROWS);
          const c = Math.floor(Math.random() * COLS);
          grid[r][c] = RUNE_CHARS[Math.floor(Math.random() * RUNE_CHARS.length)];
        }
      }

      if (isOC && frame % 32 === 0 && Math.random() > 0.55) {
        glitchBurst = 5;
      }

      blinkTimer++;
      if (!isBlinking && blinkTimer > (isOC ? 110 : 155)) {
        isBlinking = true;
        blinkTimer = 0;
      } else if (isBlinking && blinkTimer > 9) {
        isBlinking = false;
        blinkTimer = 0;
      }

      ctx.fillStyle = '#020307';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const cx = canvas.width / 2;
      const cy = canvas.height / 2;

      // 1) Энергетическое руническое кольцо сдерживания вокруг черепа
      const ringRadius = 96 + Math.sin(frame * 0.05) * 2.5 + speechEnergy * 4;
      const ringSpeed = (isOC ? 0.018 : 0.008) + (isBusy ? 0.015 : 0);
      const ringAngle = frame * ringSpeed;

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, ringRadius, 0, Math.PI * 2);
      ctx.strokeStyle = isCrimson
        ? 'rgba(239, 68, 68, 0.24)'
        : daemonState === 'STREAMING_LLM'
          ? 'rgba(168, 85, 247, 0.32)'
          : 'rgba(56, 189, 248, 0.22)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([6, 6]);
      ctx.lineDashOffset = -frame * 0.6;
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = '600 8.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let k = 0; k < OUTER_RING.length; k++) {
        const a = ringAngle + (k / OUTER_RING.length) * Math.PI * 2;
        const rx = cx + Math.cos(a) * (ringRadius + 5);
        const ry = cy + Math.sin(a) * (ringRadius + 5);
        ctx.fillStyle = isCrimson
          ? 'rgba(248, 113, 113, 0.45)'
          : 'rgba(125, 211, 252, 0.42)';
        ctx.fillText(OUTER_RING[k], rx, ry);
      }
      ctx.restore();

      // 2) Матрица черепа GLITCH-7 с 3D-параллаксом и анимацией челюсти
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const shiftX = glitchBurst > 0 ? Math.round((Math.random() - 0.5) * 9) : 0;
      const jawDrop = (speechEnergy > 0.05 || daemonState === 'STREAMING_LLM')
        ? (Math.abs(Math.sin(frame * 0.36)) * 3.8 * Math.max(speechEnergy, 0.65))
        : 0;

      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const type = MASK[r][c];
          const ch = grid[r][c];

          // Разная глубина параллакса для рогов/контура, глазниц и челюсти
          const depth = type === '0' ? 0.2 : type === '2' ? 1.45 : type === '3' ? 1.2 : 0.95;
          const paraX = smoothLookX * 4.5 * depth;
          const paraY = smoothLookY * 3.5 * depth;

          // Нижняя челюсть (строки >= 15) плавно ходит вниз при ответе ИИ
          const jawOffset = (type !== '0' && r >= 15) ? jawDrop * ((r - 14) / 8) : 0;

          const px = c * cellW + cellW / 2 + paraX + (type !== '0' ? shiftX : 0);
          const py = r * cellH + cellH / 2 + paraY + jawOffset;

          if (type === '0') {
            ctx.fillStyle = isCrimson ? 'rgba(248, 113, 113, 0.09)' : 'rgba(148, 163, 184, 0.10)';
            ctx.fillText(ch, px, py);
          } else if (type === '1') {
            const pulse = 0.72 + Math.sin(frame * 0.09 + r * 0.4 + c * 0.3) * 0.25;
            if (isCrimson) {
              ctx.fillStyle = `rgba(248, 113, 113, ${pulse})`;
            } else if (daemonState === 'STREAMING_LLM') {
              ctx.fillStyle = (r + c) % 2 === 0
                ? `rgba(192, 132, 252, ${pulse})`
                : `rgba(56, 189, 248, ${pulse})`;
            } else {
              ctx.fillStyle = `rgba(226, 232, 240, ${pulse})`;
            }
            ctx.fillText(ch, px, py);
          } else if (type === '2') {
            if (isBlinking) {
              ctx.fillStyle = 'rgba(100, 116, 139, 0.4)';
              ctx.fillText('-', px, py);
            } else {
              const eyeCenterC = c < 10 ? 5.5 + smoothLookX * 1.25 : 14.5 + smoothLookX * 1.25;
              const eyeCenterR = 8.6 + smoothLookY * 0.9;
              const dist = Math.hypot(c - eyeCenterC, r - eyeCenterR);
              const pupilRadius = 1.35 + eyeFlare * 0.35;
              if (dist < pupilRadius) {
                ctx.fillStyle = '#ffffff';
                ctx.shadowColor = isCrimson ? '#ef4444' : '#38bdf8';
                ctx.shadowBlur = 10 + eyeFlare * 6;
                ctx.fillText('█', px, py);
                ctx.shadowBlur = 0;
              } else {
                ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
                ctx.fillText('0', px, py);
              }
            }
          } else if (type === '3') {
            const mouthGlow = speechEnergy > 0.1 || daemonState === 'STREAMING_LLM';
            ctx.fillStyle = isCrimson || mouthGlow ? '#ef4444' : '#94a3b8';
            if (mouthGlow) {
              ctx.shadowColor = '#ef4444';
              ctx.shadowBlur = 6;
            }
            ctx.fillText(r === 15 ? '0' : '√', px, py);
            ctx.shadowBlur = 0;
          }
        }
      }

      // 3) Искры из глазниц в режиме OVERCLOCK или при клике
      if (isOC && frame % 9 === 0 && sparks.length < 30) {
        const isLeft = Math.random() > 0.5;
        sparks.push({
          x: (isLeft ? 5.5 : 14.5) * cellW + smoothLookX * 5,
          y: 8.8 * cellH + smoothLookY * 4,
          vx: (Math.random() - 0.5) * 1.4,
          vy: -(0.6 + Math.random() * 1.2),
          alpha: 0.95
        });
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.alpha -= 0.03;
        if (sp.alpha <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.fillStyle = `rgba(248, 113, 113, ${sp.alpha.toFixed(3)})`;
        ctx.fillRect(sp.x, sp.y, 2, 2);
      }

      requestAnimationFrame(renderMatrix);
    }

    applyKernelModeUI();
    renderMatrix();
    updateContextBadge();
  }

  function setDaemonState(state) {
    daemonState = state;
    const badge = document.getElementById('daemonModeBadge');
    if (!badge) return;
    badge.textContent = state;
    const isOC = kernelMode === 'OVERCLOCK';

    if (state === 'CONTAINED' && !isOC) {
      badge.style.color = '#7dd3fc';
      badge.style.borderColor = 'rgba(56, 189, 248, 0.35)';
    } else if (state === 'STREAMING_LLM' && !isOC) {
      badge.style.color = '#d8b4fe';
      badge.style.borderColor = 'rgba(168, 85, 247, 0.5)';
    } else {
      badge.style.color = '#fca5a5';
      badge.style.borderColor = '#ef4444';
    }
  }

  function decryptTextToElement(el, finalText) {
    if (!el) return;
    clearInterval(decryptTimer);
    const len = finalText.length;
    let progress = 0;
    const step = Math.max(1, Math.ceil(len / 34));

    decryptTimer = setInterval(() => {
      progress += step;
      speechEnergy = 0.85;
      let out = '';
      for (let i = 0; i < len; i++) {
        const ch = finalText[i];
        if (ch === '\n' || ch === ' ') {
          out += ch;
        } else if (i < progress) {
          out += ch;
        } else if (i < progress + 12) {
          out += RUNE_CHARS[Math.floor(Math.random() * RUNE_CHARS.length)];
        } else {
          out += Math.random() > 0.5 ? '1' : '0';
        }
      }
      el.textContent = out;
      if (progress >= len) {
        clearInterval(decryptTimer);
        el.textContent = finalText;
        speechEnergy = 0;
        setDaemonState('CONTAINED');
      }
    }, 22);
  }

  async function renderSmartInjections(candidates, pack) {
    const row = document.getElementById('aiInjectionsRow');
    if (!row) return;
    row.innerHTML = '';

    const missing = candidates.filter(m => !isAlreadyInstalled(m.id, m.name, pack)).slice(0, 60);
    if (!missing.length) {
      row.textContent = 'Все предложенные модули уже установлены или кандидатов не найдено.';
      return;
    }

    const status = document.createElement('div');
    status.className = 'mono';
    status.style.cssText = 'width:100%;font-size:11px;color:#94a3b8;padding:8px 0;';
    status.textContent = 'ПРОВЕРКА MODRINTH: 0/' + missing.length;
    row.appendChild(status);

    const validButtons = [];
    const seenIds = new Set();
    let checked = 0;
    // Small parallel batches avoid hammering the public Modrinth API.
    for (let offset = 0; offset < missing.length; offset += 4) {
      const batch = missing.slice(offset, offset + 4);
      const results = await Promise.all(batch.map(async item => {
        try {
          const facets = JSON.stringify([['project_type:mod'], [`versions:${pack.version}`], [`categories:${pack.loader}`]]);
          const res = await fetch(`https://api.modrinth.com/v2/search?query=${encodeURIComponent(item.name)}&limit=5&facets=${encodeURIComponent(facets)}`);
          if (!res.ok) return null;
          const data = await res.json();
          const hits = (data.hits || []).filter(h => !isAlreadyInstalled(h.project_id, h.title, pack));
          if (!hits.length) return null;
          const norm = value => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
          const wanted = norm(item.name);
          // Prefer an exact/near-exact title match; don't silently inject an unrelated first search hit.
          hits.sort((x, y) => {
            const score = h => {
              const title = norm(h.title);
              if (title === wanted) return 100;
              if (title.includes(wanted) || wanted.includes(title)) return 70;
              return 0;
            };
            return score(y) - score(x);
          });
          const hit = hits[0];
          if (!hit || seenIds.has(hit.project_id)) return null;
          if (!norm(hit.title).includes(wanted) && !wanted.includes(norm(hit.title))) return null;
          return { id: hit.project_id, title: hit.title, cat: (hit.categories && hit.categories[0]) || 'utility' };
        } catch { return null; }
      }));
      for (const result of results) {
        checked++;
        if (result && !seenIds.has(result.id)) {
          seenIds.add(result.id);
          validButtons.push(result);
        }
      }
      status.textContent = 'ПРОВЕРКА MODRINTH: ' + checked + '/' + missing.length + ' • подтверждено ' + validButtons.length;
    }

    if (!validButtons.length) {
      status.textContent = 'Не удалось подтвердить подходящие проекты Modrinth для этой версии и загрузчика. Ничего не добавлено.';
      return;
    }

    status.textContent = 'ПОДТВЕРЖДЕНО: ' + validButtons.length + ' из ' + missing.length + '. Автоматическое добавление...';
    let added = 0;
    let failed = 0;
    for (const mod of validButtons) {
      if (typeof window.RunicInjectMod !== 'function') {
        failed += validButtons.length - added - failed;
        break;
      }
      try {
        await window.RunicInjectMod(mod.id, mod.title, mod.cat);
        added++;
        status.textContent = 'АВТОСБОРКА: добавлено ' + added + '/' + validButtons.length;
      } catch {
        failed++;
      }
    }
    updateContextBadge();
    status.textContent = 'АВТОСБОРКА ЗАВЕРШЕНА: добавлено ' + added + ', ошибок ' + failed + ', не подтверждено ' + (missing.length - validButtons.length) + '. Проверь список зависимостей и конфликтов.';
  }

  const CLOUD_ENDPOINT_KEY = 'runicAiEndpoint';

  function getCloudEndpoint() {
    const input = document.getElementById('aiCloudUrlInput');
    let stored = '';
    try { stored = localStorage.getItem(CLOUD_ENDPOINT_KEY) || ''; } catch {}
    return (input?.value || stored).trim().replace(/\/+$/, '');
  }

  function saveCloudEndpoint() {
    const input = document.getElementById('aiCloudUrlInput');
    let stored = '';
    try { stored = localStorage.getItem(CLOUD_ENDPOINT_KEY) || ''; } catch {}
    const value = (input?.value || stored).trim().replace(/\/+$/, '');
    if (input && value) input.value = value;
    try {
      if (value) localStorage.setItem(CLOUD_ENDPOINT_KEY, value);
      else localStorage.removeItem(CLOUD_ENDPOINT_KEY);
    } catch {}
    return value;
  }

  async function checkCloudAI() {
    const endpoint = saveCloudEndpoint();
    const status = document.getElementById('aiConnStatus');
    if (!endpoint) {
      if (status) status.textContent = '● Введи URL Cloudflare Worker';
      return false;
    }
    try {
      const response = await fetch(endpoint + '/health');
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const data = await response.json();
      if (!data.ok) throw new Error('Worker не готов');
      if (status) {
        status.textContent = '● Cloud AI Online';
        status.style.color = '#34d399';
      }
      return true;
    } catch (error) {
      if (status) {
        status.textContent = '● Cloud AI Offline: ' + (error.message || 'ошибка');
        status.style.color = '#fbbf24';
      }
      return false;
    }
  }

  async function streamCloudResponse(prompt, pack, outBox, endpoint) {
    if (activeAbortController) activeAbortController.abort();
    activeAbortController = new AbortController();
    const status = document.getElementById('aiConnStatus');
    if (status) status.textContent = '● Cloud AI: генерация...';
    setDaemonState('STREAMING_LLM');
    const response = await fetch(endpoint + '/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: activeAbortController.signal,
      body: JSON.stringify({
        prompt,
        pack: {
          profileName: pack.profileName,
          version: pack.version,
          loader: pack.loader,
          ram: pack.ram,
          mods: pack.mods,
          incompatible: pack.items.filter(item => item.incompatible).map(item => item.title)
        }
      })
    });
    if (!response.ok) {
      const details = await response.json().catch(() => ({}));
      throw new Error(details.error || ('HTTP ' + response.status));
    }
    const data = await response.json();
    if (!data.response) throw new Error('Пустой ответ модели');
    if (outBox) outBox.textContent = data.response;
    if (status) {
      status.textContent = '● Cloud AI Online';
      status.style.color = '#34d399';
    }
    setDaemonState('CONTAINED');
    activeAbortController = null;
    return data.response;
  }

  async function checkOllama(customUrl) {
    const urlInput = document.getElementById('ollamaUrlInput');
    const configuredUrl = customUrl || urlInput?.value || ollamaUrl;
    if (configuredUrl) ollamaUrl = configuredUrl.trim().replace(/\/+$/, '');
    const statusBadge = document.getElementById('aiConnStatus');
    const modelSelect = document.getElementById('aiModelSelect');

    try {
      const res = await fetch(`${ollamaUrl}/api/tags`);
      if (!res.ok) throw new Error('Offline');
      const data = await res.json();
      const models = (data.models || []).map(m => m.name);

      isOnline = true;
      if (statusBadge) {
        statusBadge.textContent = '● Ollama Online (Stream)';
        statusBadge.style.color = '#34d399';
      }
      if (modelSelect && models.length) {
        const prev = modelSelect.value;
        modelSelect.innerHTML = models.map(m => `<option value="${esc(m)}">${esc(m)}</option>`).join('');
        activeModel = models.includes(prev) ? prev : models[0];
        modelSelect.value = activeModel;
      }
      return true;
    } catch {
      isOnline = false;
      if (statusBadge) {
        statusBadge.textContent = '● Ollama Offline';
        statusBadge.style.color = '#fbbf24';
      }
      return false;
    }
  }

  async function streamOllamaResponse(prompt, pack, outBox) {
    if (activeAbortController) {
      activeAbortController.abort();
    }
    activeAbortController = new AbortController();

    const incompatList = pack.items.filter(i => i.incompatible).map(i => i.title);
    const toneInstruction = kernelMode === 'OVERCLOCK'
      ? 'Ты в режиме OVERCLOCK: говори как дерзкий, но точный системный демон-архитектор с лёгким кибер-сленгом, предлагай смелые и мощные связки модов.'
      : 'Ты в режиме SAFE_MODE: говори спокойно, технически точно и делай упор на стабильность и высокий FPS без конфликтов.';

    const requestedCountMatch = prompt.match(/(\d{1,2})\s*[-–—]\s*(\d{1,2})\s*(?:разных\s*)?мод/i)
      || prompt.match(/(\d{1,2})\s*(?:разных\s*)?мод/i);
    const requestedCount = requestedCountMatch
      ? (requestedCountMatch[2]
        ? Math.round((Number(requestedCountMatch[1]) + Number(requestedCountMatch[2])) / 2)
        : Number(requestedCountMatch[1]))
      : 0;
    const systemContext = [
      `Ты технический архитектор модпаков Minecraft RUNIC.SYS. ${toneInstruction}`,
      `Профиль: ${pack.profileName}. Minecraft: ${pack.version}. Загрузчик: ${pack.loader.toUpperCase()}. ОЗУ: ${pack.ram}.`,
      `Установленные моды (${pack.mods.length}): ${pack.mods.join(', ') || 'пока нет'}.`,
      incompatList.length ? `Несовместимые моды: ${incompatList.join(', ')}.` : '',
      'Отвечай по-русски, названия проектов пиши на английском. Учитывай только указанную версию Minecraft и загрузчик; не смешивай Forge, NeoForge, Fabric и Quilt.',
      'СТРОГО ЗАПРЕЩЕНО выдумывать моды, аддоны, библиотеки, версии, зависимости, ссылки и совместимость. Не создавай искусственные названия вида Mod A: Mod B и не выдавай зависимость за отдельный тематический мод.',
      'Не предлагай установленные моды, дубликаты и проекты с неподходящим загрузчиком. Не называй мод совместимым или проверенным: каталог сайта должен подтвердить точный проект и доступную версию.',
      'Для списка кандидатов используй только точные официальные английские названия самостоятельных проектов Modrinth. Каждый проект — один раз, строго отдельной строкой [MOD: Exact Official Project Title]. Не повторяй теги в описании.',
      requestedCount ? `Пользователь запросил около ${requestedCount} модов. Стремись к этому числу, но никогда не выдумывай кандидатов ради количества; если реальных проектов меньше, честно сообщи об этом.` : '',
      'Библиотеки и API не включай в основные кандидаты, если пользователь отдельно не просит список всех файлов; сайт должен разрешать обязательные зависимости автоматически.',
      'В конце сообщи, что предложения являются кандидатами и требуют проверки каталога RUNIC.SYS по версии, загрузчику, файлам, сторонам установки и зависимостям.'
    ].filter(Boolean).join(' ');

    const res = await fetch(`${ollamaUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: activeAbortController.signal,
      body: JSON.stringify({
        model: activeModel,
        prompt: `${systemContext}\n\nЗапрос: ${prompt}`,
        stream: true
      })
    });

    if (!res.ok || !res.body) {
      throw new Error('Ollama stream error');
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let fullText = '';

    setDaemonState('STREAMING_LLM');

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const json = JSON.parse(trimmed);
          if (json.response) {
            fullText += json.response;
            speechEnergy = 0.9;
            if (outBox) {
              const cleanDisplay = fullText.replace(/\[MOD:\s*([^\]]+)\]/gi, '$1');
              const tailGlitch = json.done
                ? ''
                : ' ' + RUNE_CHARS[Math.floor(Math.random() * RUNE_CHARS.length)] + (Math.random() > 0.5 ? '1' : '0');
              outBox.textContent = cleanDisplay + tailGlitch;
              outBox.scrollTop = outBox.scrollHeight;
            }
          }
          if (json.done) {
            const rawFinal = fullText.trim();
            const cleanFinal = rawFinal.replace(/\[MOD:\s*([^\]]+)\]/gi, '$1');
            if (outBox) outBox.textContent = cleanFinal;
            speechEnergy = 0;
            setDaemonState('CONTAINED');
            activeAbortController = null;
            return rawFinal;
          }
        } catch {}
      }
    }

    const rawFinal = fullText.trim();
    const cleanFinal = rawFinal.replace(/\[MOD:\s*([^\]]+)\]/gi, '$1');
    if (outBox && cleanFinal) outBox.textContent = cleanFinal;
    speechEnergy = 0;
    setDaemonState('CONTAINED');
    activeAbortController = null;
    return rawFinal;
  }

  async function ask(userPrompt) {
    const prompt = String(userPrompt || '').trim();
    if (!prompt) return;

    const outBox = document.getElementById('aiLabOutput');
    const row = document.getElementById('aiInjectionsRow');
    const modelSelect = document.getElementById('aiModelSelect');
    if (modelSelect && modelSelect.value) activeModel = modelSelect.value;

    clearInterval(decryptTimer);
    updateContextBadge();
    const pack = getPackSnapshot();
    setDaemonState('OVERRIDING_KERNEL');
    glitchBurst = 14;
    eyeFlare = 1;
    if (row) row.innerHTML = '';
    if (outBox) outBox.textContent = '01001100 // DECRYPTING_CONTEXT...';

    let cloudError = '';
    const cloudEndpoint = getCloudEndpoint();
    if (cloudEndpoint) {
      try {
        const cloudReply = await streamCloudResponse(prompt, pack, outBox, cloudEndpoint);
        const cloudMods = extractModCandidatesFromText(cloudReply, pack);
        await renderSmartInjections(cloudMods, pack);
        return;
      } catch (error) {
        cloudError = error.message || 'ошибка соединения';
        activeAbortController = null;
        isOnline = false;
      }
    }

    const ollamaAvailable = await checkOllama();
    if (ollamaAvailable) {
      try {
        const rawOnlineReply = await streamOllamaResponse(prompt, pack, outBox);
        const extractedMods = extractModCandidatesFromText(rawOnlineReply, pack);
        await renderSmartInjections(extractedMods, pack);
        return;
      } catch (error) {
        isOnline = false;
        activeAbortController = null;
        if (outBox) outBox.textContent = 'ОШИБКА ИИ: Cloud AI и Ollama не смогли обработать запрос. ' + (error.message || 'ошибка локального Ollama');
      }
    } else if (outBox) {
      outBox.textContent = cloudEndpoint
        ? 'ИИ НЕДОСТУПЕН: Cloud AI не ответил (' + cloudError + '), а локальный Ollama не запущен или недоступен. Запрос не обработан. Проверь URL Worker или запусти Ollama на этом устройстве.'
        : 'ИИ НЕ ПОДКЛЮЧЁН: укажи URL Cloudflare Worker и нажми «Подключить ИИ», либо запусти локальный Ollama. Заготовленные ответы отключены; запрос не обработан.';
    }

    if (row) row.textContent = 'Автодобавление отменено: ответ настоящей модели не получен.';
    setDaemonState('CONTAINED');
  }

  document.addEventListener('click', (e) => {
    if (e.target.closest('.nav-link[data-tab="ailab"]')) {
      setTimeout(updateContextBadge, 50);
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initMascot);
  } else {
    initMascot();
  }

  return { checkOllama, checkCloudAI, saveCloudEndpoint, ask, updateContextBadge, setKernelMode };
})();
