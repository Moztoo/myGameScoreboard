/**
 * Game Scoreboard - Frontend Application
 * Home Assistant Add-on SPA
 */

// State
let currentTab = 'dashboard';
let cachedGames = [];
let cachedPlayers = [];
let activeSessionId = null;

// Helpers
function getApiUrl(path) {
  const cleanPath = path.startsWith('/') ? path.slice(1) : path;
  return cleanPath;
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const toast = document.createElement('div');
  const bg = type === 'success' ? 'bg-emerald-600' : type === 'error' ? 'bg-rose-600' : 'bg-indigo-600';
  toast.className = `toast px-4 py-3 rounded-xl text-white text-xs font-semibold shadow-xl flex items-center gap-2 pointer-events-auto ${bg}`;
  toast.innerHTML = `<span>${type === 'success' ? '✅' : type === 'error' ? '⚠️' : 'ℹ️'}</span> <span>${message}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

function openModal(id) {
  const el = document.getElementById(id);
  if (el) {
    el.classList.remove('hidden');
    el.style.display = 'flex';
  }
}

function closeModal(id) {
  if (id === 'modal-match' && typeof flushActiveMatchDraftNow === 'function') {
    flushActiveMatchDraftNow(false);
  }
  const el = document.getElementById(id);
  if (el) {
    el.classList.add('hidden');
    el.style.display = 'none';
  }
}

// =============================================================================
// OMARCHY UI — THEME ENGINE, QUICKSHELL TOPBAR, SPOTLIGHT & KEYBOARD NAVIGATION
// =============================================================================
const OMARCHY_THEMES = {
  "tokyo-night": {
    id: "tokyo-night",
    label: "Tokyo Night",
    dot: "#7aa2f7",
    bg: "#1a1b26",
    surface: "#16161e",
    elevated: "#24283b",
    border: "#292e42",
    focus: "#7aa2f7",
    text: "#c0caf5",
    muted: "#565f89",
    subtle: "#787c99",
    accent: "#7aa2f7",
    cyan: "#7dcfff",
    green: "#9ece6a",
    amber: "#e0af68",
    red: "#f7768e",
    purple: "#bb9af7",
  },
  "catppuccin": {
    id: "catppuccin",
    label: "Catppuccin Mocha",
    dot: "#cba6f7",
    bg: "#1e1e2e",
    surface: "#181825",
    elevated: "#313244",
    border: "#45475a",
    focus: "#cba6f7",
    text: "#cdd6f4",
    muted: "#6c7086",
    subtle: "#9399b2",
    accent: "#89b4fa",
    cyan: "#89dceb",
    green: "#a6e3a1",
    amber: "#f9e2af",
    red: "#f38ba8",
    purple: "#cba6f7",
  },
  "gruvbox": {
    id: "gruvbox",
    label: "Gruvbox Dark",
    dot: "#fabd2f",
    bg: "#1d2021",
    surface: "#282828",
    elevated: "#3c3836",
    border: "#504945",
    focus: "#fabd2f",
    text: "#ebdbb2",
    muted: "#928374",
    subtle: "#a89984",
    accent: "#83a598",
    cyan: "#8ec07c",
    green: "#b8bb26",
    amber: "#fabd2f",
    red: "#fb4934",
    purple: "#d3869b",
  },
  "sony-ps5": {
    id: "sony-ps5",
    label: "Obsidian Cyan",
    dot: "#00f0ff",
    bg: "#090d16",
    surface: "#0d1322",
    elevated: "#162038",
    border: "#1e2f52",
    focus: "#00b4d8",
    text: "#f1f5f9",
    muted: "#64748b",
    subtle: "#94a3b8",
    accent: "#0070d1",
    cyan: "#00f0ff",
    green: "#10b981",
    amber: "#f59e0b",
    red: "#f43f5e",
    purple: "#818cf8",
  }
};

let currentOmarchyTheme = localStorage.getItem('omarchy_theme') || 'tokyo-night';

function applyOmarchyTheme(themeId, notify = false) {
  const t = OMARCHY_THEMES[themeId] || OMARCHY_THEMES['tokyo-night'];
  currentOmarchyTheme = t.id;
  localStorage.setItem('omarchy_theme', t.id);

  const r = document.documentElement.style;
  r.setProperty('--om-bg', t.bg);
  r.setProperty('--om-surface', t.surface);
  r.setProperty('--om-elevated', t.elevated);
  r.setProperty('--om-border', t.border);
  r.setProperty('--om-focus', t.focus);
  r.setProperty('--om-text', t.text);
  r.setProperty('--om-muted', t.muted);
  r.setProperty('--om-subtle', t.subtle);
  r.setProperty('--om-accent', t.accent);
  r.setProperty('--om-cyan', t.cyan);
  r.setProperty('--om-green', t.green);
  r.setProperty('--om-amber', t.amber);
  r.setProperty('--om-red', t.red);
  r.setProperty('--om-purple', t.purple);

  const lbl = document.getElementById('om-active-theme-label');
  if (lbl) lbl.textContent = t.label;
  const footerLbl = document.getElementById('om-footer-theme-badge');
  if (footerLbl) footerLbl.textContent = `Theme: ${t.label}`;

  renderOmarchyThemeOptions();
  if (notify) {
    showToast(`Tema Omarchy aplicado: ${t.label}`, 'info');
  }
}

function cycleOmarchyTheme() {
  const keys = Object.keys(OMARCHY_THEMES);
  const idx = keys.indexOf(currentOmarchyTheme);
  const nextKey = keys[(idx + 1) % keys.length];
  applyOmarchyTheme(nextKey, true);
}

function toggleOmarchyThemeDropdown() {
  const dd = document.getElementById('om-theme-dropdown');
  if (!dd) return;
  const isHidden = dd.classList.contains('hidden');
  renderOmarchyThemeOptions();
  dd.classList.toggle('hidden', !isHidden);
}

function renderOmarchyThemeOptions() {
  const listEl = document.getElementById('om-theme-options-list');
  if (!listEl) return;
  listEl.innerHTML = Object.values(OMARCHY_THEMES).map(t => {
    const active = t.id === currentOmarchyTheme;
    return `
      <button type="button" onclick="applyOmarchyTheme('${t.id}', true); document.getElementById('om-theme-dropdown')?.classList.add('hidden');" class="w-full px-2.5 py-2 rounded-lg border text-left text-xs flex items-center justify-between transition ${active ? 'border-indigo-400 bg-slate-800 text-white font-bold' : 'border-slate-800 bg-slate-950 text-slate-300 hover:bg-slate-800'}">
        <div class="flex items-center gap-2">
          <span class="w-2.5 h-2.5 rounded-full" style="background-color: ${t.dot}"></span>
          <span>${t.label}</span>
        </div>
        <span class="text-[10px] ${active ? 'text-emerald-400' : 'text-slate-500'}">${active ? '● ACTIVO' : 'aplicar'}</span>
      </button>
    `;
  }).join('');
}

async function triggerQuickMatchFromTopbar() {
  try {
    // If we already have an active recording session loaded, open match modal directly
    if (currentRecordingSession && currentRecordingSession.status === 'active') {
      switchTab('sessions');
      viewSession(currentRecordingSession.id);
      await openRecordMatchModal(currentRecordingSession.id);
      return;
    }

    // Otherwise check active sessions from API
    const res = await fetch(getApiUrl('/api/sessions?status=active'));
    if (res.ok) {
      const activeSessions = await res.json();
      if (activeSessions && activeSessions.length > 0) {
        const latestActive = activeSessions[0];
        switchTab('sessions');
        await viewSession(latestActive.id);
        await openRecordMatchModal(latestActive.id);
        return;
      }
    }

    // No active session found -> open New Session modal
    switchTab('sessions');
    await openNewSessionModal();
    showToast('Inicia una nueva sesión para comenzar a capturar partidas', 'info');
  } catch (err) {
    console.error('Error in quick match trigger:', err);
  }
}

const OMARCHY_SPOTLIGHT_COMMANDS = [
  { id: 'quick_match', icon: '🏁', label: 'Registrar Partida / Iniciar Modo Captura (Sesión Activa)', tag: 'KEY: N', action: () => triggerQuickMatchFromTopbar() },
  { id: 'new_session', icon: '➕', label: 'Crear Nueva Sesión de Juego', tag: 'SESSION', action: () => { switchTab('sessions'); openNewSessionModal(); } },
  { id: 'tab_dash', icon: '📊', label: 'Ir a Workspace [1]: Dashboard General', tag: 'KEY: 1', action: () => switchTab('dashboard') },
  { id: 'tab_sessions', icon: '⚔️', label: 'Ir a Workspace [2]: Sesiones y Partidas', tag: 'KEY: 2', action: () => switchTab('sessions') },
  { id: 'tab_players', icon: '👥', label: 'Ir a Workspace [3]: Jugadores y Perfiles', tag: 'KEY: 3', action: () => switchTab('players') },
  { id: 'tab_games', icon: '⚙️', label: 'Ir a Workspace [4]: Catálogo de Juegos', tag: 'KEY: 4', action: () => switchTab('games') },
  { id: 'tab_email', icon: '✉️', label: 'Ir a Workspace [5]: Correo y Automatizaciones', tag: 'KEY: 5', action: () => switchTab('email') },
  { id: 'tab_backup', icon: '💾', label: 'Ir a Workspace [6]: Respaldo ZIP', tag: 'KEY: 6', action: () => switchTab('backup') },
  { id: 'theme_tokyo', icon: '🎨', label: 'Tema Omarchy: Tokyo Night', tag: 'THEME', action: () => applyOmarchyTheme('tokyo-night', true) },
  { id: 'theme_catppuccin', icon: '🎨', label: 'Tema Omarchy: Catppuccin Mocha', tag: 'THEME', action: () => applyOmarchyTheme('catppuccin', true) },
  { id: 'theme_gruvbox', icon: '🎨', label: 'Tema Omarchy: Gruvbox Dark', tag: 'THEME', action: () => applyOmarchyTheme('gruvbox', true) },
  { id: 'theme_ps5', icon: '🎨', label: 'Tema Omarchy: Obsidian Cyan', tag: 'THEME', action: () => applyOmarchyTheme('sony-ps5', true) },
  { id: 'changelog', icon: '📋', label: 'Ver Registro de Cambios (Changelog v1.8.2)', tag: 'DOCS', action: () => openChangelogModal() }
];

function toggleOmarchySpotlight() {
  const modal = document.getElementById('modal-omarchy-spotlight');
  if (!modal) return;
  const isOpen = modal.style.display === 'flex' && !modal.classList.contains('hidden');
  if (isOpen) {
    closeModal('modal-omarchy-spotlight');
  } else {
    openModal('modal-omarchy-spotlight');
    const inp = document.getElementById('om-spotlight-input');
    if (inp) {
      inp.value = '';
      renderOmarchySpotlightList('');
      setTimeout(() => inp.focus(), 30);
    }
  }
}

function normalizeSearchText(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function renderOmarchySpotlightList(query = '') {
  const listEl = document.getElementById('om-spotlight-list');
  if (!listEl) return;
  const q = normalizeSearchText(query);
  const filtered = OMARCHY_SPOTLIGHT_COMMANDS.filter(c => !q || normalizeSearchText(c.label).includes(q) || normalizeSearchText(c.tag).includes(q));
  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="text-center py-4 text-slate-500">Sin comandos para "${query}"</div>`;
    return;
  }
  listEl.innerHTML = filtered.map(c => `
    <button type="button" onclick="executeOmarchySpotlightCommand('${c.id}')" class="w-full px-3 py-2 rounded-lg bg-slate-950/90 hover:bg-indigo-600/25 border border-slate-800 hover:border-indigo-500/50 flex items-center justify-between gap-2 text-left transition cursor-pointer">
      <div class="flex items-center gap-2 min-w-0">
        <span>${c.icon}</span>
        <span class="text-slate-200 font-semibold truncate">${c.label}</span>
      </div>
      <span class="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-[10px] text-indigo-300 font-bold flex-shrink-0">${c.tag}</span>
    </button>
  `).join('');
}

function executeOmarchySpotlightCommand(cmdId) {
  closeModal('modal-omarchy-spotlight');
  const found = OMARCHY_SPOTLIGHT_COMMANDS.find(c => c.id === cmdId);
  if (found && found.action) found.action();
}

function isAnyModalOpen() {
  const modalIds = [
    'modal-track-selector',
    'modal-character-selector',
    'modal-omarchy-spotlight',
    'modal-track-detail',
    'modal-cup-detail',
    'modal-player-profile',
    'modal-changelog',
    'modal-match',
    'modal-session',
    'modal-edit-player',
    'modal-automation',
    'modal-template'
  ];
  return modalIds.some(id => {
    const el = document.getElementById(id);
    return el && el.style.display !== 'none' && !el.classList.contains('hidden');
  });
}

// Initialize Omarchy Theme, Clock & Keyboard Navigation
applyOmarchyTheme(currentOmarchyTheme, false);

setInterval(() => {
  const clockEl = document.getElementById('om-live-clock');
  if (clockEl) {
    clockEl.textContent = new Date().toLocaleTimeString('es-MX', { hour12: false });
  }
}, 1000);

window.addEventListener('keydown', (e) => {
  const activeEl = document.activeElement;
  const isTyping = activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'SELECT');

  if (e.key === 'Escape') {
    const dd = document.getElementById('om-theme-dropdown');
    if (dd && !dd.classList.contains('hidden')) {
      dd.classList.add('hidden');
      return;
    }
    const priorityModals = [
      'modal-track-selector',
      'modal-character-selector',
      'modal-omarchy-spotlight',
      'modal-player-profile',
      'modal-changelog',
      'modal-match',
      'modal-session',
      'modal-edit-player',
      'modal-automation',
      'modal-template'
    ];
    for (const mId of priorityModals) {
      const mEl = document.getElementById(mId);
      if (mEl && mEl.style.display !== 'none' && !mEl.classList.contains('hidden')) {
        closeModal(mId);
        return;
      }
    }
    if (isTyping) activeEl.blur();
    return;
  }

  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    toggleOmarchySpotlight();
    return;
  }

  if (isTyping) return;

  if (e.key === '/' || e.key === '?') {
    e.preventDefault();
    toggleOmarchySpotlight();
    return;
  }

  if (e.key.toLowerCase() === 't' && !isAnyModalOpen()) {
    e.preventDefault();
    cycleOmarchyTheme();
    return;
  }

  if (e.key.toLowerCase() === 'n' && !isAnyModalOpen()) {
    e.preventDefault();
    triggerQuickMatchFromTopbar();
    return;
  }

  const tabMap = { '1': 'dashboard', '2': 'sessions', '3': 'players', '4': 'games', '5': 'email', '6': 'backup', '7': 'rating-info' };
  if (tabMap[e.key] && !isAnyModalOpen()) {
    e.preventDefault();
    switchTab(tabMap[e.key]);
  }
});

// Tab Switching
function switchTab(tabId) {
  currentTab = tabId;
  const tabs = ['dashboard', 'sessions', 'players', 'games', 'email', 'backup', 'rating-info'];
  tabs.forEach(t => {
    const section = document.getElementById(`tab-${t}`);
    const navBtn = document.getElementById(`nav-${t}`);
    if (t === tabId) {
      if (section) {
        section.classList.remove('hidden');
        section.style.display = 'block';
      }
      if (navBtn) {
        navBtn.classList.add('om-pill-active');
      }
    } else {
      if (section) {
        section.classList.add('hidden');
        section.style.display = 'none';
      }
      if (navBtn) {
        navBtn.classList.remove('om-pill-active');
      }
    }
  });

  document.querySelectorAll('.mobile-nav-tab').forEach(btn => {
    const t = btn.getAttribute('data-mobile-tab');
    btn.classList.toggle('om-pill-active', t === tabId);
  });

  if (tabId === 'dashboard') loadDashboard();
  if (tabId === 'sessions') loadSessionsTab();
  if (tabId === 'players') loadPlayers();
  if (tabId === 'games') loadGames();
  if (tabId === 'email') loadEmailTab();
}

// -----------------------------------------------------------------------------
// DASHBOARD
// -----------------------------------------------------------------------------
let evolutionChartInstance = null;
let playerProfileChartInstance = null;
let cupDetailPosChartInstance = null;
let cupDetailCumChartInstance = null;
let trackDetailChartInstance = null;
let cachedPlayerAchievements = [];
let currentChartMode = 'rating';
let cachedTimelineData = null;

async function loadDashboard() {
  try {
    await ensureGamesLoaded();
    const gameSelect = document.getElementById('dash-game-filter');
    const selectedGame = gameSelect.value;
    const includePractice = document.getElementById('dash-practice-toggle').checked;

    document.getElementById('dash-practice-indicator').textContent = includePractice
      ? 'Modo Completo (Incluye Prácticas)'
      : 'Modo Competitivo (Excluye Prácticas)';

    // Load KPIs
    const overviewRes = await fetch(getApiUrl('/api/stats/overview'));
    if (overviewRes.ok) {
      const ov = await overviewRes.json();
      document.getElementById('kpi-matches').textContent = ov.total_matches;
      document.getElementById('kpi-practice-sub').textContent = `${ov.total_races || 0} carreras (${ov.monthly_races || 0} mes) · ${ov.competitive_matches} comp.`;
      document.getElementById('kpi-players').textContent = ov.total_players;
      document.getElementById('kpi-sessions').textContent = ov.active_sessions;
      document.getElementById('kpi-top-game').textContent = ov.top_game;
    }

    // Load Leaderboard
    let lbUrl = `/api/stats/leaderboard?include_practice=${includePractice}`;
    if (selectedGame) lbUrl += `&game_id=${encodeURIComponent(selectedGame)}`;
    const lbRes = await fetch(getApiUrl(lbUrl));
    if (lbRes.ok) {
      const leaderboard = await lbRes.json();
      renderLeaderboard(leaderboard);
      renderPodium(leaderboard);
    }

    // Load Timeline & Advanced Meta Stats
    let tlUrl = `/api/stats/timeline?include_practice=${includePractice}`;
    if (selectedGame) tlUrl += `&game_id=${encodeURIComponent(selectedGame)}`;
    const tlRes = await fetch(getApiUrl(tlUrl));
    if (tlRes.ok) {
      cachedTimelineData = await tlRes.json();
      renderEvolutionChart(cachedTimelineData);
      renderAdvancedStats(cachedTimelineData);
    }

    // Load Track & Class Performance Analytics vs Board Turn Analytics
    const selectedGameObj = (typeof getGameById === 'function' && selectedGame) ? getGameById(selectedGame) : null;
    const isBoardGame = typeof isBoardTurnGame === 'function' && isBoardTurnGame(selectedGameObj);

    const racingGrid = document.getElementById('dash-racing-analytics-grid');
    const boardGrid = document.getElementById('dash-board-analytics-grid');
    if (racingGrid) racingGrid.classList.toggle('hidden', isBoardGame);
    if (boardGrid) boardGrid.classList.toggle('hidden', !isBoardGame);

    if (isBoardGame) {
      let bUrl = `/api/stats/board-analytics?include_practice=${includePractice}`;
      if (selectedGame) bUrl += `&game_id=${encodeURIComponent(selectedGame)}`;
      const bRes = await fetch(getApiUrl(bUrl));
      if (bRes.ok && typeof renderBoardAnalytics === 'function') {
        const bData = await bRes.json();
        renderBoardAnalytics(bData);
      }
    } else {
      let trkUrl = `/api/stats/tracks?include_practice=${includePractice}`;
      if (selectedGame) trkUrl += `&game_id=${encodeURIComponent(selectedGame)}`;
      const trkRes = await fetch(getApiUrl(trkUrl));
      if (trkRes.ok) {
        const trkData = await trkRes.json();
        renderClassAndTrackAnalytics(trkData);
      }
    }

    // Load Exclusive Stealable Titles
    let titlesUrl = `/api/stats/titles?include_practice=${includePractice}`;
    if (selectedGame) titlesUrl += `&game_id=${encodeURIComponent(selectedGame)}`;
    const titlesRes = await fetch(getApiUrl(titlesUrl));
    if (titlesRes.ok) {
      const titlesData = await titlesRes.json();
      renderExclusiveTitles(titlesData.titles || []);
    }

    // Load Recent Matches
    let rmUrl = '/api/stats/recent_matches?limit=8';
    if (selectedGame) rmUrl += `&game_id=${encodeURIComponent(selectedGame)}`;
    const rmRes = await fetch(getApiUrl(rmUrl));
    if (rmRes.ok) {
      const recent = await rmRes.json();
      renderRecentMatches(recent);
    }
  } catch (err) {
    console.error('Error loading dashboard:', err);
  }
}

function switchChartMode(mode) {
  currentChartMode = mode;
  const modes = ['rating', 'cumulative', 'match'];
  modes.forEach(m => {
    const btn = document.getElementById(`chart-mode-${m}`);
    if (!btn) return;
    if (m === mode) {
      btn.className = 'px-2.5 py-1 rounded-md font-semibold text-indigo-400 bg-slate-800 transition';
    } else {
      btn.className = 'px-2.5 py-1 rounded-md font-medium text-slate-400 hover:text-white transition';
    }
  });
  const titleEl = document.getElementById('dash-chart-title');
  const subEl = document.getElementById('dash-chart-subtitle');
  if (titleEl && subEl) {
    if (mode === 'rating') {
      titleEl.textContent = 'EVOLUCIÓN DEL RATING A TRAVÉS DEL TIEMPO';
      subEl.textContent = 'Progresión del Leaderboard Rating (0–100) tras cada partida';
    } else if (mode === 'cumulative') {
      titleEl.textContent = 'EVOLUCIÓN DE PUNTOS ACUMULADOS VS TIEMPO';
      subEl.textContent = 'Suma acumulada de puntos a lo largo de las sesiones';
    } else {
      titleEl.textContent = 'PUNTOS POR PARTIDA VS TIEMPO';
      subEl.textContent = 'Puntaje individual obtenido en cada copa disputada';
    }
  }
  if (cachedTimelineData) {
    renderEvolutionChart(cachedTimelineData);
  }
}

function renderEvolutionChart(data) {
  const canvas = document.getElementById('dash-evolution-chart');
  const emptyEl = document.getElementById('dash-chart-empty');
  if (!canvas) return;

  const timeline = (data && data.timeline) || [];
  const players = (data && data.players) || {};

  if (!timeline || timeline.length === 0) {
    if (emptyEl) emptyEl.classList.remove('hidden');
    if (evolutionChartInstance) {
      evolutionChartInstance.destroy();
      evolutionChartInstance = null;
    }
    return;
  }
  if (emptyEl) emptyEl.classList.add('hidden');

  const participatingPlayerIds = new Set();
  timeline.forEach(t => {
    Object.keys(t.scores || {}).forEach(pid => participatingPlayerIds.add(Number(pid)));
    Object.keys(t.ratings || {}).forEach(pid => participatingPlayerIds.add(Number(pid)));
  });

  const palette = ['#ef4444', '#3b82f6', '#22c55e', '#f59e0b', '#a855f7', '#06b6d4', '#ec4899', '#14b8a6'];
  const labels = timeline.map(t => t.label || `#${t.match_number}`);
  const isRatingMode = currentChartMode === 'rating';

  const orderedPids = Array.from(participatingPlayerIds);
  const datasets = [];
  let colorIdx = 0;
  orderedPids.forEach(pId => {
    const pInfo = players[pId] || {};
    const pName = pInfo.nickname || pInfo.name || `P${pId}`;
    const pColor = pInfo.color_hex || palette[colorIdx % palette.length];
    colorIdx++;

    const seriesData = timeline.map(t => {
      if (isRatingMode) {
        const rt = (t.ratings && t.ratings[String(pId)]) || null;
        return rt ? rt.rating : null;
      }
      const sc = (t.scores && t.scores[String(pId)]) || null;
      if (!sc) return null;
      return currentChartMode === 'cumulative' ? sc.cumulative_score : sc.score;
    });

    const pointRadii = timeline.map(t => {
      if (isRatingMode) {
        const rt = (t.ratings && t.ratings[String(pId)]) || null;
        if (!rt) return 0;
        return rt.played_in_match ? (timeline.length > 25 ? 3 : 4.5) : 1.5;
      }
      return timeline.length > 20 ? 2 : 4;
    });

    datasets.push({
      label: pName,
      data: seriesData,
      borderColor: pColor,
      backgroundColor: pColor + '20',
      borderWidth: 2.5,
      tension: isRatingMode ? 0.22 : 0.35,
      fill: false,
      pointRadius: pointRadii,
      pointHoverRadius: 6,
      spanGaps: true
    });
  });

  if (typeof Chart === 'undefined') {
    console.warn('Chart.js not loaded');
    return;
  }

  if (evolutionChartInstance) {
    evolutionChartInstance.destroy();
  }

  const ctx = canvas.getContext('2d');
  evolutionChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: labels,
      datasets: datasets
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        mode: 'index',
        intersect: false
      },
      plugins: {
        legend: {
          position: 'top',
          labels: {
            color: '#cbd5e1',
            boxWidth: 12,
            font: { size: 11, weight: 'bold' }
          }
        },
        tooltip: {
          backgroundColor: '#0f172a',
          titleColor: '#ffffff',
          bodyColor: '#cbd5e1',
          borderColor: '#334155',
          borderWidth: 1,
          padding: 10,
          boxPadding: 4,
          usePointStyle: true,
          callbacks: {
            title: function(tooltipItems) {
              const item = tooltipItems[0];
              const matchObj = timeline[item.dataIndex];
              return matchObj ? `${matchObj.session_title} · ${matchObj.race_count || 1} carr. (${matchObj.date})` : item.label;
            },
            label: function(context) {
              const pId = orderedPids[context.datasetIndex];
              const matchObj = timeline[context.dataIndex];
              if (isRatingMode) {
                const rtObj = matchObj && matchObj.ratings && matchObj.ratings[String(pId)];
                if (!rtObj) return ` ${context.dataset.label}: ${context.parsed.y}`;
                const playedTag = rtObj.played_in_match ? '●' : '○';
                return ` ${playedTag} ${context.dataset.label}: ${rtObj.rating} (Elo ${rtObj.skill_elo} · ${rtObj.ppr} PPR)`;
              }
              const scObj = matchObj && matchObj.scores && matchObj.scores[String(pId)];
              const charStr = scObj && scObj.character ? ` (${scObj.character})` : '';
              return ` ${context.dataset.label}: ${context.parsed.y} pts${charStr}`;
            }
          }
        }
      },
      scales: {
        x: {
          grid: { color: '#1e293b' },
          ticks: { color: '#64748b', font: { size: 10 } }
        },
        y: {
          min: isRatingMode ? 0 : undefined,
          max: isRatingMode ? 100 : undefined,
          grid: { color: '#1e293b' },
          ticks: { color: '#64748b', font: { size: 10 } },
          title: {
            display: true,
            text: isRatingMode ? 'Leaderboard Rating (0–100)' : (currentChartMode === 'cumulative' ? 'Puntos Acumulados' : 'Puntos por Partida'),
            color: '#64748b',
            font: { size: 10 }
          }
        }
      }
    }
  });
}

function renderAdvancedStats(data) {
  if (!data) return;

  // Record Match
  const rec = data.record_score;
  const recPlayerEl = document.getElementById('stat-record-player');
  const recScoreEl = document.getElementById('stat-record-score');
  const recDetailEl = document.getElementById('stat-record-detail');
  if (recPlayerEl) {
    if (rec && rec.score > 0) {
      recPlayerEl.textContent = rec.player_name || rec.player_nickname;
      recScoreEl.textContent = `${rec.score} pts`;
      const charStr = rec.character ? ` con ${rec.character}` : '';
      recDetailEl.textContent = `${rec.match_title}${charStr} (${rec.date})`;
    } else {
      recPlayerEl.textContent = 'Sin récord aún';
      recScoreEl.textContent = '0 pts';
      recDetailEl.textContent = 'Registra partidas oficiales';
    }
  }

  // Top Character / Meta
  const charStats = data.character_stats || [];
  const topChar = charStats[0];
  const charPlayerEl = document.getElementById('stat-top-char');
  const charWinsEl = document.getElementById('stat-top-char-wins');
  const charWinrateEl = document.getElementById('stat-top-char-winrate');
  const charIconBox = document.getElementById('stat-top-char-icon-box');
  if (charPlayerEl) {
    if (topChar) {
      charPlayerEl.textContent = topChar.character;
      charWinsEl.textContent = `${topChar.wins} victorias (${topChar.picks} carreras)`;
      charWinrateEl.textContent = `Efectividad: ${topChar.win_rate}%`;
      if (charIconBox) {
        const iconUrl = getCharacterIconUrl(topChar.character);
        charIconBox.innerHTML = iconUrl
          ? `<img src="${iconUrl}" alt="${topChar.character}" class="w-8 h-8 object-contain">`
          : '🏎️';
      }
    } else {
      charPlayerEl.textContent = 'Sin personaje registrado';
      charWinsEl.textContent = '0 victorias';
      charWinrateEl.textContent = 'Efectividad: 0%';
      if (charIconBox) charIconBox.innerHTML = '🏎️';
    }
  }

  // Best Winrate Player
  const pWins = {};
  const pPicks = {};
  (data.timeline || []).forEach(t => {
    Object.entries(t.scores || {}).forEach(([pId, sc]) => {
      pPicks[pId] = (pPicks[pId] || 0) + 1;
      if (sc.rank === 1) pWins[pId] = (pWins[pId] || 0) + 1;
    });
  });

  let bestP = null;
  let bestRate = -1;
  Object.keys(pPicks).forEach(pId => {
    const played = pPicks[pId];
    if (played >= 2) {
      const wins = pWins[pId] || 0;
      const rate = (wins / played) * 100;
      if (rate > bestRate) {
        bestRate = rate;
        bestP = { id: pId, rate: Math.round(rate), wins, played };
      }
    }
  });

  const bestPlayerEl = document.getElementById('stat-best-winrate-player');
  const bestWinPctEl = document.getElementById('stat-best-winrate-pct');
  const bestDetailEl = document.getElementById('stat-best-winrate-detail');
  if (bestPlayerEl) {
    if (bestP && data.players && data.players[bestP.id]) {
      const p = data.players[bestP.id];
      bestPlayerEl.textContent = p.nickname || p.name;
      bestWinPctEl.textContent = `${bestP.rate}% win rate`;
      bestDetailEl.textContent = `${bestP.wins} victorias en ${bestP.played} partidas`;
    } else {
      bestPlayerEl.textContent = 'En competencia';
      bestWinPctEl.textContent = '-';
      bestDetailEl.textContent = 'Mínimo 2 partidas para calcular racha';
    }
  }
}

let cachedTrackAnalyticsData = null;

function renderClassAndTrackAnalytics(data) {
  cachedTrackAnalyticsData = data || { track_stats: [], class_stats: [] };

  // 1. Render Class Stats
  const classEl = document.getElementById('dash-class-stats-list');
  if (classEl) {
    const classStats = cachedTrackAnalyticsData.class_stats || [];
    if (classStats.length === 0) {
      classEl.innerHTML = `<div class="text-center py-6 text-slate-500 text-xs">Aún no hay partidas registradas por clase.</div>`;
    } else {
      classEl.innerHTML = classStats.map(c => {
        const leader = c.leader;
        const leaderHtml = leader
          ? `<span class="font-bold text-amber-400">👑 ${leader.nickname || leader.name}</span> <span class="text-slate-400">(${leader.wins} vic · ${leader.total_points} pts)</span>`
          : `<span class="text-slate-500">-</span>`;

        const pillsHtml = (c.standings || []).slice(0, 4).map((p, idx) => `
          <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-900 border border-slate-800 text-[11px]">
            <span class="w-1.5 h-1.5 rounded-full" style="background-color: ${p.color_hex}"></span>
            <span class="text-slate-200 font-semibold">${idx + 1}º ${p.nickname}</span>
            <span class="text-amber-400 font-bold">${p.total_points}p</span>
          </span>
        `).join('');

        return `
          <div class="p-3 rounded-xl bg-slate-950/70 border border-slate-800/80 space-y-2">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <span class="px-2.5 py-0.5 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 font-black text-xs">${c.class_mode}</span>
                <span class="text-[11px] text-slate-400">${c.matches_count} part. · 🏁 ${c.races_count} carr.</span>
              </div>
              <div class="text-xs">${leaderHtml}</div>
            </div>
            <div class="flex flex-wrap gap-1.5">${pillsHtml}</div>
          </div>
        `;
      }).join('');
    }
  }

  // 2. Populate player filter for Track Analytics
  const filterSelect = document.getElementById('dash-track-player-filter');
  if (filterSelect) {
    const currentVal = filterSelect.value;
    const playerMap = new Map();
    (cachedTrackAnalyticsData.track_stats || []).forEach(t => {
      (t.players || []).forEach(p => {
        if (!playerMap.has(p.player_id)) {
          playerMap.set(p.player_id, p.nickname || p.name);
        }
      });
    });
    let opts = `<option value="">Todos los Jugadores (Rey de la Pista)</option>`;
    playerMap.forEach((name, id) => {
      opts += `<option value="${id}" ${String(id) === String(currentVal) ? 'selected' : ''}>Desempeño de: ${name}</option>`;
    });
    filterSelect.innerHTML = opts;
  }

  renderTrackAnalyticsTable();
}

let currentTrackViewMode = 'cup';
const collapsedTrackCups = new Set();

function switchTrackViewMode(mode) {
  currentTrackViewMode = mode;
  ['cup', 'flat'].forEach(m => {
    const btn = document.getElementById(`track-view-${m}`);
    if (!btn) return;
    btn.className = m === mode
      ? 'px-2 py-0.5 rounded font-bold text-indigo-300 bg-slate-800 transition'
      : 'px-2 py-0.5 rounded font-medium text-slate-400 hover:text-white transition';
  });
  renderTrackAnalyticsTable();
}

function toggleTrackCupGroup(cupKey) {
  if (collapsedTrackCups.has(cupKey)) {
    collapsedTrackCups.delete(cupKey);
  } else {
    collapsedTrackCups.add(cupKey);
  }
  renderTrackAnalyticsTable();
}

function resolveCupForTrack(trackName, cupName) {
  if (cupName && cupName.trim()) return cupName.trim();
  if (typeof MK8_CUPS_CATALOG !== 'undefined') {
    const found = MK8_CUPS_CATALOG.find(c => (c.tracks || []).includes(trackName));
    if (found) return found.cup;
  }
  return 'Otras Pistas';
}

function renderTrackAnalyticsTable() {
  const tbody = document.getElementById('dash-track-stats-body');
  if (!tbody) return;
  const trackStats = (cachedTrackAnalyticsData && cachedTrackAnalyticsData.track_stats) || [];
  const filterSelect = document.getElementById('dash-track-player-filter');
  const searchInput = document.getElementById('dash-track-search');
  const colLeader = document.getElementById('dash-track-col-leader');
  const selectedPlayerId = filterSelect ? filterSelect.value : '';
  const searchTerm = normalizeSearchText(searchInput ? searchInput.value : '');

  if (colLeader) {
    colLeader.textContent = selectedPlayerId ? 'Jugador' : 'Rey / Sufre';
  }

  if (trackStats.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="text-center py-6 text-slate-500 text-xs">Registra carreras en Modo Captura para ver estadísticas por pista y copa.</td></tr>`;
    return;
  }

  let rowsData = [];
  if (selectedPlayerId) {
    const pid = Number(selectedPlayerId);
    trackStats.forEach(t => {
      const pEntry = (t.players || []).find(p => p.player_id === pid);
      if (pEntry) {
        rowsData.push({
          track_name: t.track_name,
          cup_name: resolveCupForTrack(t.track_name, t.cup_name),
          times_played: pEntry.races,
          player: pEntry,
          worst: null,
          all_players: t.players || []
        });
      }
    });
    rowsData.sort((a, b) => (b.player.avg_points - a.player.avg_points) || (a.player.avg_position - b.player.avg_position));
  } else {
    rowsData = trackStats.map(t => ({
      track_name: t.track_name,
      cup_name: resolveCupForTrack(t.track_name, t.cup_name),
      times_played: t.times_played,
      player: t.best_player,
      worst: t.worst_player || null,
      all_players: t.players || []
    }));
  }

  if (searchTerm) {
    rowsData = rowsData.filter(r =>
      normalizeSearchText(r.track_name).includes(searchTerm) ||
      normalizeSearchText(r.cup_name).includes(searchTerm)
    );
  }

  if (rowsData.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="text-center py-6 text-slate-500 text-xs">Sin pistas encontradas con los filtros seleccionados.</td></tr>`;
    return;
  }

  const renderTrackRow = (r, indented = false) => {
    const p = r.player;
    const w = r.worst;
    const playerBadge = p
      ? `<div>
          <span class="inline-flex items-center gap-1.5 font-bold text-white"><span class="w-2 h-2 rounded-full" style="background-color: ${p.color_hex}"></span>${p.nickname || p.name}</span>
          ${(!selectedPlayerId && w && w.player_id !== p.player_id) ? `<div class="text-[10px] text-rose-400/90 om-mono mt-0.5">💀 ${w.nickname || w.name} (${w.avg_points} pts)</div>` : ''}
        </div>`
      : '-';
    const tIcon = getTrackIconUrl(r.track_name);
    const cIcon = getCupIconUrl(r.cup_name);
    const safeTrackArg = encodeURIComponent(r.track_name);
    return `
      <tr onclick="openTrackDetail(decodeURIComponent('${safeTrackArg}'))" class="hover:bg-indigo-500/10 cursor-pointer transition group" title="Click para ver el desglose completo de ${r.track_name}">
        <td class="py-2 ${indented ? 'pl-6 pr-3' : 'px-3'}">
          <div class="flex items-center gap-2.5">
            ${tIcon ? `<img src="${tIcon}" alt="${r.track_name}" class="w-11 h-7 rounded-lg object-cover border border-slate-700 flex-shrink-0">` : ''}
            <div>
              <div class="font-bold text-white group-hover:text-indigo-300 text-xs transition">${r.track_name}</div>
              ${(!indented && r.cup_name) ? `<div class="text-[10px] text-slate-400 flex items-center gap-1">${cIcon ? `<img src="${cIcon}" class="w-3.5 h-3.5 object-contain">` : ''}${r.cup_name}</div>` : ''}
            </div>
          </div>
        </td>
        <td class="py-2 px-2 text-center font-semibold text-sky-400">${r.times_played}</td>
        <td class="py-2 px-3">${playerBadge}</td>
        <td class="py-2 px-2 text-center font-bold text-emerald-400">${p ? p.wins : 0} 🥇</td>
        <td class="py-2 px-2 text-center font-mono text-slate-300">${p ? p.avg_position + 'º' : '-'}</td>
        <td class="py-2 px-3 text-right font-black text-amber-400">${p ? p.avg_points + ' pts' : '-'}</td>
      </tr>
    `;
  };

  if (currentTrackViewMode === 'flat') {
    tbody.innerHTML = rowsData.map(r => renderTrackRow(r, false)).join('');
    return;
  }

  // Group by Cup in official MK8_CUPS_CATALOG order
  const cupOrderMap = new Map();
  if (typeof MK8_CUPS_CATALOG !== 'undefined') {
    MK8_CUPS_CATALOG.forEach((c, idx) => cupOrderMap.set(c.cup, idx));
  }

  const groupsMap = new Map();
  rowsData.forEach(r => {
    const cname = r.cup_name || 'Otras Pistas';
    if (!groupsMap.has(cname)) {
      groupsMap.set(cname, { cup_name: cname, tracks: [], total_races: 0, player_agg: {} });
    }
    const g = groupsMap.get(cname);
    g.tracks.push(r);
    g.total_races += r.times_played;
    (r.all_players || []).forEach(pl => {
      if (!g.player_agg[pl.player_id]) {
        g.player_agg[pl.player_id] = {
          player_id: pl.player_id,
          nickname: pl.nickname || pl.name,
          color_hex: pl.color_hex,
          races: 0,
          pts: 0
        };
      }
      g.player_agg[pl.player_id].races += pl.races;
      g.player_agg[pl.player_id].pts += pl.total_points;
    });
  });

  const groups = Array.from(groupsMap.values());
  groups.sort((a, b) => {
    const ia = cupOrderMap.has(a.cup_name) ? cupOrderMap.get(a.cup_name) : 999;
    const ib = cupOrderMap.has(b.cup_name) ? cupOrderMap.get(b.cup_name) : 999;
    if (ia !== ib) return ia - ib;
    return a.cup_name.localeCompare(b.cup_name);
  });

  const htmlParts = [];
  groups.forEach(g => {
    // Sort tracks inside cup by official catalog track order when available
    if (typeof MK8_CUPS_CATALOG !== 'undefined') {
      const cat = MK8_CUPS_CATALOG.find(c => c.cup === g.cup_name);
      if (cat && cat.tracks) {
        g.tracks.sort((a, b) => {
          const ia = cat.tracks.indexOf(a.track_name);
          const ib = cat.tracks.indexOf(b.track_name);
          return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
        });
      }
    }

    // Compute Cup King (best avg points across tracks in this cup)
    const aggList = Object.values(g.player_agg).map(pa => ({
      ...pa,
      avg_pts: pa.races > 0 ? +(pa.pts / pa.races).toFixed(1) : 0
    }));
    aggList.sort((a, b) => (b.avg_pts - a.avg_pts) || (b.races - a.races));
    const cupKing = aggList[0] || null;

    const cIcon = getCupIconUrl(g.cup_name);
    const isCollapsed = !searchTerm && collapsedTrackCups.has(g.cup_name);
    const safeCupKey = encodeURIComponent(g.cup_name);

    htmlParts.push(`
      <tr onclick="toggleTrackCupGroup(decodeURIComponent('${safeCupKey}'))" class="bg-slate-950/90 hover:bg-slate-900/90 cursor-pointer border-t border-slate-700/70 transition select-none">
        <td colspan="6" class="py-2 px-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <span class="text-[10px] text-slate-500 om-mono">${isCollapsed ? '▸' : '▾'}</span>
              ${cIcon ? `<img src="${cIcon}" alt="${g.cup_name}" class="w-5 h-5 object-contain flex-shrink-0">` : ''}
              <span class="font-black text-indigo-300 text-xs om-mono truncate">${g.cup_name}</span>
              <span class="px-1.5 py-0.5 rounded bg-slate-800/90 border border-slate-700/80 text-[10px] text-slate-400 om-mono">${g.tracks.length} ${g.tracks.length === 1 ? 'pista' : 'pistas'} · ${g.total_races} carr.</span>
            </div>
            ${(!selectedPlayerId && cupKing) ? `
              <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-[10px] om-mono">
                <span class="text-amber-300 font-bold">👑 ${cupKing.nickname}</span>
                <span class="text-amber-400/90">${cupKing.avg_pts} pts/c</span>
              </span>
            ` : ''}
          </div>
        </td>
      </tr>
    `);

    if (!isCollapsed) {
      g.tracks.forEach(r => htmlParts.push(renderTrackRow(r, true)));
    }
  });

  tbody.innerHTML = htmlParts.join('');
}

function openTrackDetail(trackName) {
  const modal = document.getElementById('modal-track-detail');
  if (!modal) return;
  const trackStats = (cachedTrackAnalyticsData && cachedTrackAnalyticsData.track_stats) || [];
  const t = trackStats.find(item => item.track_name === trackName);
  if (!t) return;

  modal.style.display = 'flex';
  modal.classList.remove('hidden');

  const tIcon = getTrackIconUrl(t.track_name);
  const cIcon = getCupIconUrl(t.cup_name);
  document.getElementById('td-track-img-wrap').innerHTML = tIcon
    ? `<img src="${tIcon}" alt="${t.track_name}" class="w-20 h-12 rounded-xl object-cover border border-slate-700 shadow-md">`
    : `<div class="w-12 h-12 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-2xl">🗺️</div>`;

  document.getElementById('td-track-name').textContent = t.track_name;
  document.getElementById('td-cup-subtitle').innerHTML = t.cup_name
    ? `${cIcon ? `<img src="${cIcon}" class="w-4 h-4 object-contain">` : ''}<span>${t.cup_name}</span>`
    : '<span>Pista registrada</span>';

  const players = t.players || [];
  const king = t.best_player || players[0] || null;
  const worst = t.worst_player || (players.length >= 2 ? players[players.length - 1] : null);

  document.getElementById('td-king-name').textContent = king ? (king.nickname || king.name) : '-';
  document.getElementById('td-king-detail').textContent = king
    ? `${king.avg_points} pts/c · ${king.avg_position}º prom · ${king.wins} vic (${king.win_rate ?? 0}%)`
    : '-';

  document.getElementById('td-worst-name').textContent = worst ? (worst.nickname || worst.name) : '—';
  document.getElementById('td-worst-detail').textContent = worst
    ? `${worst.avg_points} pts/c · ${worst.avg_position}º prom · ${worst.wins} vic`
    : 'Se requieren ≥2 pilotos';

  document.getElementById('td-times-played').textContent = `${t.times_played} ${t.times_played === 1 ? 'carrera' : 'carreras'}`;
  document.getElementById('td-players-count').textContent = `${players.length} pilotos con registro`;

  // Horizontal Bar Chart: Avg Points per Player
  if (trackDetailChartInstance) {
    trackDetailChartInstance.destroy();
    trackDetailChartInstance = null;
  }
  const canvas = document.getElementById('track-detail-chart');
  if (canvas && typeof Chart !== 'undefined' && players.length > 0) {
    trackDetailChartInstance = new Chart(canvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: players.map(p => p.nickname || p.name),
        datasets: [{
          label: 'Pts Promedio',
          data: players.map(p => p.avg_points),
          backgroundColor: players.map(p => (p.color_hex || '#6366f1') + 'cc'),
          borderColor: players.map(p => p.color_hex || '#6366f1'),
          borderWidth: 1.5,
          borderRadius: 6
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0f172a',
            borderColor: '#334155',
            borderWidth: 1,
            callbacks: {
              label: ctx => {
                const p = players[ctx.dataIndex];
                return ` ${p.avg_points} pts/c · Pos. prom: ${p.avg_position}º · ${p.wins}/${p.races} victorias`;
              }
            }
          }
        },
        scales: {
          x: {
            min: 0,
            max: 15,
            grid: { color: '#1e293b' },
            ticks: { color: '#94a3b8', font: { size: 10 } }
          },
          y: {
            grid: { display: false },
            ticks: { color: '#e2e8f0', font: { size: 11, weight: 'bold' } }
          }
        }
      }
    });
  }

  // Full Players Table
  document.getElementById('td-players-body').innerHTML = players.map((p, idx) => {
    const rankBadge = idx === 0 ? '👑' : (players.length >= 2 && idx === players.length - 1 ? '💀' : `#${idx + 1}`);
    const avatarHtml = p.avatar_url
      ? `<img src="${getApiUrl(p.avatar_url)}" class="w-6 h-6 rounded-full object-cover border" style="border-color: ${p.color_hex}">`
      : `<div class="w-6 h-6 rounded-full flex items-center justify-center font-bold text-white text-[10px]" style="background-color: ${p.color_hex}">${p.name.substring(0, 2).toUpperCase()}</div>`;
    const bestWorst = (p.best_position != null && p.worst_position != null)
      ? `<span class="text-emerald-400">${p.best_position}º</span> / <span class="text-rose-400">${p.worst_position}º</span>`
      : '—';
    return `
      <tr onclick="closeTrackDetailModal(); openPlayerProfile(${p.player_id});" class="hover:bg-indigo-500/10 cursor-pointer transition">
        <td class="py-2 px-3 text-center font-black text-slate-400">${rankBadge}</td>
        <td class="py-2 px-3">
          <div class="flex items-center gap-2">
            ${avatarHtml}
            <span class="font-bold text-white">${p.nickname || p.name}</span>
          </div>
        </td>
        <td class="py-2 px-2 text-center font-mono text-slate-300">${p.races}</td>
        <td class="py-2 px-2 text-center font-mono text-emerald-400 font-bold">${p.wins} <span class="text-[10px] text-slate-400 font-normal">(${p.win_rate ?? 0}%)</span></td>
        <td class="py-2 px-2 text-center font-mono text-slate-300">${p.podiums}</td>
        <td class="py-2 px-2 text-center font-mono text-sky-300 font-semibold">${p.avg_position}º</td>
        <td class="py-2 px-2 text-center font-mono text-[11px]">${bestWorst}</td>
        <td class="py-2 px-3 text-right font-black text-amber-400 om-mono">${p.avg_points}</td>
      </tr>
    `;
  }).join('');

  // Races History on this Track
  const histEl = document.getElementById('td-history-list');
  const hist = t.races_history || [];
  if (hist.length === 0) {
    histEl.innerHTML = '<div class="text-slate-500 text-xs text-center py-3">Sin historial detallado disponible.</div>';
  } else {
    histEl.innerHTML = hist.map(h => {
      const badges = (h.scores || []).map(sc => {
        const medal = sc.position === 1 ? '🥇' : sc.position === 2 ? '🥈' : sc.position === 3 ? '🥉' : `${sc.position}º`;
        return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900 border border-slate-800 text-[11px] om-mono">
          <span class="w-1.5 h-1.5 rounded-full" style="background-color: ${sc.color_hex}"></span>
          <strong class="text-slate-200">${sc.nickname}</strong>
          <span class="text-indigo-300 font-bold">${medal}</span>
        </span>`;
      }).join('');
      return `
        <div onclick="closeTrackDetailModal(); openCupDetail(${h.match_id});" class="p-2 rounded-lg bg-slate-900/70 hover:bg-indigo-500/15 border border-slate-800/80 hover:border-indigo-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer transition">
          <div class="min-w-0">
            <div class="text-xs font-semibold text-white truncate">${h.session_title} <span class="text-sky-400 om-mono text-[10px]">· C#${h.race_number}</span></div>
            <div class="text-[10px] text-slate-500 om-mono">${h.date}${h.class_mode ? ` · ${h.class_mode}` : ''}</div>
          </div>
          <div class="flex flex-wrap gap-1">${badges}</div>
        </div>
      `;
    }).join('');
  }
}

function closeTrackDetailModal() {
  const modal = document.getElementById('modal-track-detail');
  if (modal) {
    modal.style.display = 'none';
    modal.classList.add('hidden');
  }
  if (trackDetailChartInstance) {
    trackDetailChartInstance.destroy();
    trackDetailChartInstance = null;
  }
}

function renderExclusiveTitles(titles) {
  const container = document.getElementById('dash-titles-container');
  const grid = document.getElementById('dash-titles-grid');
  if (!container || !grid) return;

  if (!titles || titles.length === 0) {
    container.classList.add('hidden');
    return;
  }
  container.classList.remove('hidden');

  grid.innerHTML = titles.map(t => {
    const ch = t.challenger;
    return `
      <div onclick="openPlayerProfile(${t.holder_id})" class="p-2.5 rounded-xl bg-gradient-to-br from-amber-500/10 via-slate-950/80 to-slate-950/90 border border-amber-500/30 hover:border-amber-400/70 cursor-pointer transition group space-y-1" title="${t.description}${ch ? ' · Retador: ' + ch.nickname + ' (' + ch.value_label + ')' : ''}">
        <div class="flex items-center justify-between gap-1">
          <span class="text-[10px] font-black uppercase tracking-wider text-amber-300 om-mono truncate">${t.icon} ${t.name}</span>
        </div>
        <div class="flex items-center gap-1.5">
          <span class="w-2 h-2 rounded-full flex-shrink-0" style="background-color: ${t.holder_color_hex}"></span>
          <span class="text-xs font-black text-white group-hover:text-amber-200 truncate transition">${t.holder_nickname || t.holder_name}</span>
        </div>
        <div class="text-[10px] text-amber-400/90 font-semibold om-mono truncate">${t.holder_value_label}</div>
        ${ch ? `<div class="text-[9px] text-slate-500 om-mono truncate">Retador: ${ch.nickname} (${ch.value_label})</div>` : `<div class="text-[9px] text-slate-500 om-mono">Título en juego</div>`}
      </div>
    `;
  }).join('');
}

function renderPodium(leaderboard) {
  const container = document.getElementById('dash-podium-container');
  const podiumEl = document.getElementById('dash-podium');
  if (!leaderboard || leaderboard.length === 0) {
    container.classList.add('hidden');
    return;
  }
  container.classList.remove('hidden');

  const qualifiedList = leaderboard.filter(r => r.qualified);
  const top3 = (qualifiedList.length >= 3 ? qualifiedList : leaderboard).slice(0, 3);
  const order = [
    { pos: 2, item: top3[1], height: 'h-28', color: 'border-slate-400 bg-slate-800/80', badge: '🥈 2º' },
    { pos: 1, item: top3[0], height: 'h-36', color: 'border-amber-400 bg-amber-950/30', badge: '👑 1º' },
    { pos: 3, item: top3[2], height: 'h-24', color: 'border-amber-700 bg-slate-800/80', badge: '🥉 3º' }
  ];

  podiumEl.innerHTML = order.map(slot => {
    if (!slot.item) {
      return `<div class="flex flex-col items-center justify-end"><div class="w-full ${slot.height} rounded-xl bg-slate-900/40 border border-slate-800/40"></div></div>`;
    }
    const it = slot.item;
    const avatarHtml = it.avatar_url
      ? `<img src="${getApiUrl(it.avatar_url)}" class="w-12 h-12 rounded-full object-cover border-2 shadow-md" style="border-color: ${it.color_hex}">`
      : `<div class="w-12 h-12 rounded-full flex items-center justify-center font-bold text-white text-sm shadow-md" style="background-color: ${it.color_hex}">${it.name.substring(0, 2).toUpperCase()}</div>`;
    const ratingVal = typeof it.rating === 'number' ? it.rating.toFixed(1) : '0.0';
    const pprVal = typeof it.ppr === 'number' ? it.ppr.toFixed(2) : '0.00';

    return `
      <div onclick="openPlayerProfile(${it.player_id})" class="flex flex-col items-center justify-end cursor-pointer group" title="Ver perfil y desglose de ${it.nickname || it.name}">
        <div class="mb-2 flex flex-col items-center text-center group-hover:-translate-y-0.5 transition">
          ${avatarHtml}
          <div class="font-bold text-xs text-white mt-1 truncate max-w-[95px] group-hover:text-indigo-300 transition">${it.nickname || it.name}</div>
          <div class="text-[11px] font-semibold text-sky-400 om-mono">${pprVal} PPR</div>
        </div>
        <div class="w-full ${slot.height} rounded-2xl border ${slot.color} group-hover:border-indigo-400/80 flex flex-col items-center justify-center shadow-lg transition">
          <span class="text-sm font-black">${slot.badge}</span>
          <span class="text-lg font-black text-indigo-300 om-mono leading-tight">${ratingVal}</span>
          <span class="text-[10px] text-slate-400 om-mono">Elo ${it.skill_elo || 1500}</span>
        </div>
      </div>
    `;
  }).join('');
}

function renderLeaderboard(data) {
  const gameSelect = document.getElementById('dash-game-filter');
  const selectedGameObj = (typeof getGameById === 'function' && gameSelect && gameSelect.value) ? getGameById(gameSelect.value) : null;
  const isBoardMode = (data && data.length > 0 && data[0].leaderboard_mode === 'board_turn')
    || (typeof isBoardTurnGame === 'function' && isBoardTurnGame(selectedGameObj));

  if (isBoardMode && typeof renderBoardLeaderboard === 'function') {
    renderBoardLeaderboard(data);
    return;
  }
  if (typeof restoreStandardLeaderboardHeader === 'function') {
    restoreStandardLeaderboardHeader();
  }

  const tbody = document.getElementById('leaderboard-body');
  if (!data || data.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center py-8 text-slate-500">Aún no hay partidas registradas con los filtros seleccionados.</td></tr>`;
    return;
  }

  let hasRenderedUnrankedHeader = false;
  const rowsHtml = [];
  let officialRank = 0;

  data.forEach(r => {
    const isQual = r.qualified !== false;
    if (!isQual && !hasRenderedUnrankedHeader) {
      hasRenderedUnrankedHeader = true;
      rowsHtml.push(`
        <tr class="bg-slate-950/70">
          <td colspan="9" class="py-1.5 px-3 text-[10px] font-bold uppercase tracking-wider text-amber-400/90 om-mono">
            ⏳ En calificación (requiere ≥3 copas y ≥30 carreras para entrar al ranking oficial)
          </td>
        </tr>
      `);
    }

    if (isQual) officialRank++;
    const rankBadge = isQual
      ? (officialRank === 1 ? '🥇' : officialRank === 2 ? '🥈' : officialRank === 3 ? '🥉' : `#${officialRank}`)
      : '—';

    const prog = r.qualification_progress || { matches: r.matches_played, min_matches: 3, races: r.races_played, min_races: 30 };
    const statusBadge = isQual
      ? `<span class="inline-flex items-center justify-center w-5 h-5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[10px] font-bold" title="Clasificado">✓</span>`
      : `<span class="inline-flex items-center justify-center px-1.5 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/30 text-[10px] font-bold om-mono" title="En calificación: ${prog.matches}/${prog.min_matches} copas · ${prog.races}/${prog.min_races} carr.">⏳</span>`;

    const avatarHtml = r.avatar_url
      ? `<img src="${getApiUrl(r.avatar_url)}" class="w-8 h-8 rounded-full object-cover border" style="border-color: ${r.color_hex}">`
      : `<div class="w-8 h-8 rounded-full flex items-center justify-center font-bold text-white text-xs" style="background-color: ${r.color_hex}">${r.name.substring(0, 2).toUpperCase()}</div>`;

    const ratingVal = typeof r.rating === 'number' ? r.rating.toFixed(1) : '0.0';
    const pprVal = typeof r.ppr === 'number' ? r.ppr.toFixed(2) : '0.00';
    const h2hVal = typeof r.h2h_dominance === 'number' ? r.h2h_dominance.toFixed(1) : '0.0';
    const winPondVal = typeof r.weighted_win_rate === 'number' ? r.weighted_win_rate.toFixed(1) : '0.0';

    const ratingBadgeClass = r.rating >= 75
      ? 'bg-indigo-500/20 text-indigo-300 border-indigo-400/40'
      : r.rating >= 55
        ? 'bg-sky-500/15 text-sky-300 border-sky-400/30'
        : 'bg-slate-800 text-slate-300 border-slate-700';

    rowsHtml.push(`
      <tr onclick="openPlayerProfile(${r.player_id})" class="hover:bg-indigo-500/10 cursor-pointer transition group ${isQual ? '' : 'opacity-75'}">
        <td class="py-3 px-3 text-center font-black text-slate-400">${rankBadge}</td>
        <td class="py-3 px-2 text-center">${statusBadge}</td>
        <td class="py-3 px-3">
          <div class="flex items-center gap-2.5">
            ${avatarHtml}
            <div class="min-w-0">
              <div class="font-bold text-white text-sm group-hover:text-indigo-300 transition truncate">${r.nickname || r.name}</div>
              <div class="text-[11px] text-slate-400 truncate">${r.nickname ? r.name : ''}${!isQual ? ` · ${prog.matches}/${prog.min_matches} copas` : ''}</div>
            </div>
          </div>
        </td>
        <td class="py-3 px-3 text-right">
          <span class="inline-block px-2.5 py-0.5 rounded-lg border font-black text-sm om-mono ${ratingBadgeClass}">${ratingVal}</span>
        </td>
        <td class="py-3 px-3 text-right font-mono text-purple-300 font-semibold">${r.skill_elo || 1500}</td>
        <td class="py-3 px-3 text-right font-mono text-sky-300 font-bold">${pprVal}</td>
        <td class="py-3 px-3 text-right font-mono text-slate-200">${h2hVal}%</td>
        <td class="py-3 px-3 text-right">
          <span class="px-2 py-0.5 rounded-full text-xs font-semibold om-mono ${r.weighted_win_rate >= 40 ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30' : 'bg-slate-800/80 text-slate-400'}">${winPondVal}%</span>
        </td>
        <td class="py-3 px-3 text-right font-mono text-slate-400 text-xs">${r.races_played || 0} <span class="text-slate-500">(${r.matches_played}c)</span></td>
      </tr>
    `);
  });

  tbody.innerHTML = rowsHtml.join('');
}

async function openPlayerProfile(playerId) {
  const modal = document.getElementById('modal-player-profile');
  if (!modal) return;
  modal.style.display = 'flex';
  modal.classList.remove('hidden');

  const gameSelect = document.getElementById('dash-game-filter');
  const selectedGame = gameSelect ? gameSelect.value : '';
  const includePractice = document.getElementById('dash-practice-toggle')?.checked || false;

  let url = `/api/stats/player/${playerId}?include_practice=${includePractice}`;
  if (selectedGame) url += `&game_id=${encodeURIComponent(selectedGame)}`;

  document.getElementById('pp-name').textContent = 'Cargando...';
  document.getElementById('pp-h2h-list').innerHTML = '<div class="text-slate-500 py-3 text-center">Cargando...</div>';
  document.getElementById('pp-recent-list').innerHTML = '<div class="text-slate-500 py-3 text-center">Cargando...</div>';

  try {
    const res = await fetch(getApiUrl(url));
    if (!res.ok) throw new Error('Error al cargar el perfil del piloto');
    const data = await res.json();
    const p = data.player;
    const bd = data.rating_breakdown || {};

    // Header
    const avatarWrap = document.getElementById('pp-avatar-wrap');
    avatarWrap.innerHTML = p.avatar_url
      ? `<img src="${getApiUrl(p.avatar_url)}" class="w-14 h-14 rounded-full object-cover border-2 shadow-lg" style="border-color: ${p.color_hex}">`
      : `<div class="w-14 h-14 rounded-full flex items-center justify-center font-black text-white text-lg shadow-lg" style="background-color: ${p.color_hex}">${p.name.substring(0, 2).toUpperCase()}</div>`;

    document.getElementById('pp-name').textContent = p.name;
    document.getElementById('pp-nickname').textContent = p.nickname ? `@${p.nickname}` : '';
    document.getElementById('pp-fav-char').textContent = p.favorite_character ? `· 🏎️ ${p.favorite_character}` : '';
    document.getElementById('pp-rank-badge').textContent = p.qualified && p.rank ? `#${p.rank}` : 'Provisional';

    const qualBadge = document.getElementById('pp-qual-badge');
    const prog = p.qualification_progress || { matches: p.matches_played, min_matches: 3, races: p.races_played, min_races: 30 };
    if (p.qualified) {
      qualBadge.className = 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 om-mono';
      qualBadge.textContent = '✓ Clasificado';
    } else {
      qualBadge.className = 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30 om-mono';
      qualBadge.textContent = `⏳ En calificación (${prog.matches}/${prog.min_matches}c · ${prog.races}/${prog.min_races}r)`;
    }

    document.getElementById('pp-rating-big').textContent = (p.rating || 0).toFixed(1);

    // Exclusive Titles Held by this Player
    const titlesSec = document.getElementById('pp-titles-section');
    const titlesListEl = document.getElementById('pp-titles-list');
    const pTitles = data.exclusive_titles || [];
    if (titlesSec && titlesListEl) {
      if (pTitles.length === 0) {
        titlesSec.classList.add('hidden');
      } else {
        titlesSec.classList.remove('hidden');
        titlesListEl.innerHTML = pTitles.map(t => {
          const ch = t.challenger;
          return `
            <div class="p-2.5 rounded-lg bg-slate-950/80 border border-amber-500/35 flex items-center justify-between gap-2">
              <div class="min-w-0">
                <div class="font-black text-amber-300 text-xs truncate">${t.icon} ${t.name}</div>
                <div class="text-[10px] text-slate-400 truncate">${t.description}</div>
              </div>
              <div class="text-right om-mono flex-shrink-0">
                <div class="text-[11px] font-bold text-amber-400">${t.holder_value_label}</div>
                ${ch ? `<div class="text-[9px] text-slate-500">Retador: ${ch.nickname} (${ch.value_label})</div>` : ''}
              </div>
            </div>
          `;
        }).join('');
      }
    }

    // KPIs
    document.getElementById('pp-kpi-ppr').textContent = `${(p.ppr || 0).toFixed(2)} / 15`;
    document.getElementById('pp-kpi-best-ppr').textContent = `Mejor copa: ${(p.best_match_ppr || 0).toFixed(2)} PPR`;
    document.getElementById('pp-kpi-elo').textContent = p.skill_elo || 1500;
    document.getElementById('pp-kpi-h2h').textContent = `Dominio H2H: ${(p.h2h_dominance || 0).toFixed(1)}%`;
    document.getElementById('pp-kpi-winpond').textContent = `${(p.weighted_win_rate || 0).toFixed(1)}%`;
    document.getElementById('pp-kpi-wins').textContent = `${p.wins || 0} vic · ${p.podiums || 0} podios`;
    document.getElementById('pp-kpi-races').textContent = `${p.races_played || 0} carr.`;
    document.getElementById('pp-kpi-matches').textContent = `${p.matches_played || 0} copas · ${p.total_score || 0} pts`;

    // Breakdown bars
    document.getElementById('pp-bd-speed-pts').textContent = (bd.speed_pts || 0).toFixed(1);
    document.getElementById('pp-bd-speed-bar').style.width = `${Math.min(100, bd.speed_pct || 0)}%`;
    document.getElementById('pp-bd-skill-pts').textContent = (bd.skill_pts || 0).toFixed(1);
    document.getElementById('pp-bd-skill-bar').style.width = `${Math.min(100, bd.skill_pct || 0)}%`;
    document.getElementById('pp-bd-wins-pts').textContent = (bd.wins_pts || 0).toFixed(1);
    document.getElementById('pp-bd-wins-bar').style.width = `${Math.min(100, bd.wins_pct || 0)}%`;

    // Personal Rating History Chart
    const canvas = document.getElementById('player-profile-chart');
    if (playerProfileChartInstance) {
      playerProfileChartInstance.destroy();
      playerProfileChartInstance = null;
    }
    const hist = data.rating_history || [];
    if (canvas && typeof Chart !== 'undefined' && hist.length > 0) {
      playerProfileChartInstance = new Chart(canvas.getContext('2d'), {
        type: 'line',
        data: {
          labels: hist.map(h => h.label),
          datasets: [{
            label: p.nickname || p.name,
            data: hist.map(h => h.rating),
            borderColor: p.color_hex || '#6366f1',
            backgroundColor: (p.color_hex || '#6366f1') + '22',
            borderWidth: 2.5,
            tension: 0.25,
            fill: true,
            pointRadius: hist.map(h => h.played_in_match ? 4.5 : 1.5),
            pointHoverRadius: 6
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: '#0f172a',
              borderColor: '#334155',
              borderWidth: 1,
              callbacks: {
                title: items => {
                  const h = hist[items[0].dataIndex];
                  return h ? `${h.session_title} · ${h.race_count}c (${h.date})` : '';
                },
                label: ctx => {
                  const h = hist[ctx.dataIndex];
                  const tag = h.played_in_match ? '● Jugó' : '○ Vigente';
                  return ` ${tag} · Rating: ${h.rating} (Elo ${h.skill_elo} · ${h.ppr} PPR)`;
                }
              }
            }
          },
          scales: {
            x: { grid: { color: '#1e293b' }, ticks: { color: '#64748b', font: { size: 10 } } },
            y: { min: 0, max: 100, grid: { color: '#1e293b' }, ticks: { color: '#64748b', font: { size: 10 } } }
          }
        }
      });
    }

    // Best Tracks for this player
    const btEl = document.getElementById('pp-best-tracks-list');
    const btList = data.best_tracks || [];
    if (btEl) {
      if (btList.length === 0) {
        btEl.innerHTML = '<div class="col-span-full text-slate-500 py-2 text-center">Registra carreras en Modo Captura para ver las mejores pistas de este piloto.</div>';
      } else {
        btEl.innerHTML = btList.map((tr, idx) => {
          const tIcon = typeof getTrackIconUrl === 'function' ? getTrackIconUrl(tr.track_name) : null;
          const safeTrackArg = encodeURIComponent(tr.track_name);
          const rankIcon = idx === 0 ? '👑' : `#${idx + 1}`;
          return `
            <div onclick="if (cachedTrackAnalyticsData) { closePlayerProfileModal(); openTrackDetail(decodeURIComponent('${safeTrackArg}')); }" class="flex items-center justify-between bg-slate-900/70 hover:bg-indigo-500/15 border border-slate-800/80 hover:border-indigo-500/40 rounded-lg p-2 gap-2 cursor-pointer transition">
              <div class="flex items-center gap-2 min-w-0">
                ${tIcon ? `<img src="${tIcon}" alt="${tr.track_name}" class="w-10 h-6 rounded object-cover border border-slate-700 flex-shrink-0">` : `<span class="text-xs font-black text-amber-400">${rankIcon}</span>`}
                <div class="min-w-0">
                  <div class="font-bold text-slate-200 truncate text-[11px]">${rankIcon} ${tr.track_name}</div>
                  <div class="text-[10px] text-slate-500 om-mono">${tr.races} carr. · ${tr.wins} 🥇 · ${tr.avg_position}º prom</div>
                </div>
              </div>
              <div class="text-right om-mono flex-shrink-0">
                <div class="font-black text-amber-400 text-xs">${tr.avg_points}</div>
                <div class="text-[9px] text-slate-500">pts/c</div>
              </div>
            </div>
          `;
        }).join('');
      }
    }

    // Achievements Showcase
    cachedPlayerAchievements = data.achievements || [];
    const achSummary = data.achievements_summary || { unlocked_count: 0, total_count: cachedPlayerAchievements.length };
    const achCounter = document.getElementById('pp-ach-counter');
    if (achCounter) {
      achCounter.textContent = `${achSummary.unlocked_count}/${achSummary.total_count}`;
    }
    filterPlayerAchievements('all');

    // H2H List
    const h2hEl = document.getElementById('pp-h2h-list');
    const h2h = data.h2h_records || [];
    if (h2h.length === 0) {
      h2hEl.innerHTML = '<div class="text-slate-500 py-3 text-center">Sin duelos registrados aún.</div>';
    } else {
      h2hEl.innerHTML = h2h.map(opp => {
        const pctColor = opp.win_pct >= 60 ? 'text-emerald-400' : opp.win_pct <= 40 ? 'text-rose-400' : 'text-amber-400';
        return `
          <div class="flex items-center justify-between bg-slate-900/70 border border-slate-800/80 rounded-lg px-2.5 py-1.5">
            <div class="flex items-center gap-2 min-w-0">
              <span class="w-2.5 h-2.5 rounded-full flex-shrink-0" style="background-color: ${opp.color_hex}"></span>
              <span class="font-semibold text-slate-200 truncate">${opp.nickname || opp.name}</span>
            </div>
            <div class="flex items-center gap-2.5 om-mono flex-shrink-0">
              <span class="text-slate-400">${opp.wins}G - ${opp.losses}P${opp.ties ? ` - ${opp.ties}E` : ''}</span>
              <span class="font-bold ${pctColor} w-11 text-right">${opp.win_pct}%</span>
            </div>
          </div>
        `;
      }).join('');
    }

    // Recent Matches List
    const recEl = document.getElementById('pp-recent-list');
    const rec = data.recent_matches || [];
    if (rec.length === 0) {
      recEl.innerHTML = '<div class="text-slate-500 py-3 text-center">Sin copas registradas aún.</div>';
    } else {
      recEl.innerHTML = rec.map(m => {
        const posBadge = m.rank_position === 1 ? '🥇' : m.rank_position === 2 ? '🥈' : m.rank_position === 3 ? '🥉' : `${m.rank_position}º`;
        return `
          <div onclick="openCupDetail(${m.match_id})" class="flex items-center justify-between bg-slate-900/70 hover:bg-indigo-500/15 border border-slate-800/80 hover:border-indigo-500/40 rounded-lg px-2.5 py-1.5 gap-2 cursor-pointer transition group" title="Ver evolución carrera por carrera de esta copa">
            <div class="min-w-0">
              <div class="font-semibold text-slate-200 group-hover:text-indigo-300 truncate transition">${posBadge} <span class="text-slate-400 font-normal">de ${m.players_count}</span> · ${m.race_count} carr.</div>
              <div class="text-[10px] text-slate-500 truncate">${m.date}${m.character ? ` · ${m.character}` : ''}</div>
            </div>
            <div class="text-right om-mono flex-shrink-0">
              <div class="font-bold text-sky-400">${m.ppr} PPR</div>
              <div class="text-[10px] text-slate-400">${m.score} pts</div>
            </div>
          </div>
        `;
      }).join('');
    }
  } catch (err) {
    console.error('Error loading player profile:', err);
    document.getElementById('pp-name').textContent = 'Error al cargar perfil';
  }
}

function closePlayerProfileModal() {
  const modal = document.getElementById('modal-player-profile');
  if (modal) {
    modal.style.display = 'none';
    modal.classList.add('hidden');
  }
  if (playerProfileChartInstance) {
    playerProfileChartInstance.destroy();
    playerProfileChartInstance = null;
  }
}

function filterPlayerAchievements(mode) {
  ['all', 'unlocked', 'locked'].forEach(m => {
    const btn = document.getElementById(`pp-ach-filter-${m}`);
    if (!btn) return;
    btn.className = m === mode
      ? 'px-2 py-0.5 rounded font-bold text-indigo-300 bg-slate-800 transition'
      : 'px-2 py-0.5 rounded font-medium text-slate-400 hover:text-white transition';
  });

  const container = document.getElementById('pp-achievements-list');
  if (!container) return;

  let list = cachedPlayerAchievements || [];
  if (mode === 'unlocked') list = list.filter(a => a.unlocked);
  if (mode === 'locked') list = list.filter(a => !a.unlocked);

  if (list.length === 0) {
    container.innerHTML = `<div class="col-span-full text-center py-4 text-slate-500 text-xs">No hay logros en esta categoría.</div>`;
    return;
  }

  const rarityStyles = {
    legendario: { border: 'border-amber-400/60 bg-amber-500/10', badge: 'bg-amber-500/20 text-amber-300 border-amber-400/40', label: 'LEGENDARIO' },
    epico: { border: 'border-purple-400/50 bg-purple-500/10', badge: 'bg-purple-500/20 text-purple-300 border-purple-400/40', label: 'ÉPICO' },
    raro: { border: 'border-sky-400/40 bg-sky-500/10', badge: 'bg-sky-500/20 text-sky-300 border-sky-400/40', label: 'RARO' },
    comun: { border: 'border-slate-700 bg-slate-900/70', badge: 'bg-slate-800 text-slate-300 border-slate-700', label: 'COMÚN' },
  };

  container.innerHTML = list.map(a => {
    const st = rarityStyles[a.rarity] || rarityStyles.comun;
    const cardCls = a.unlocked
      ? `${st.border}`
      : 'border-slate-800/80 bg-slate-900/40 opacity-65';
    const countTag = a.unlocked && a.count > 1 ? `<span class="text-[10px] font-black text-amber-300 om-mono ml-1">×${a.count}</span>` : '';
    const progressHtml = a.unlocked
      ? `<span class="text-[10px] font-bold text-emerald-400 om-mono">✓ Desbloqueado</span>`
      : `
        <div class="mt-1.5 space-y-0.5">
          <div class="flex justify-between text-[9px] text-slate-400 om-mono">
            <span>Progreso</span>
            <span>${a.progress}/${a.target}${a.unit ? ' ' + a.unit : ''} (${a.progress_pct}%)</span>
          </div>
          <div class="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
            <div class="h-full bg-indigo-500/80 rounded-full" style="width: ${a.progress_pct}%"></div>
          </div>
        </div>
      `;

    return `
      <div class="p-2.5 rounded-xl border ${cardCls} flex items-start gap-2.5">
        <div class="text-xl flex-shrink-0 ${a.unlocked ? '' : 'grayscale opacity-70'}">${a.icon}</div>
        <div class="min-w-0 flex-1">
          <div class="flex items-center justify-between gap-1">
            <div class="font-bold text-white text-xs truncate">${a.name}${countTag}</div>
            <span class="px-1.5 py-0.5 rounded text-[8px] font-black border om-mono flex-shrink-0 ${st.badge}">${st.label}</span>
          </div>
          <p class="text-[10px] text-slate-400 mt-0.5 leading-snug">${a.description}</p>
          <div class="mt-1">${progressHtml}</div>
        </div>
      </div>
    `;
  }).join('');
}

async function openCupDetail(matchId) {
  const modal = document.getElementById('modal-cup-detail');
  if (!modal) return;
  modal.style.display = 'flex';
  modal.classList.remove('hidden');

  document.getElementById('cd-title').textContent = 'Cargando copa...';
  document.getElementById('cd-subtitle').textContent = '';
  document.getElementById('cd-standings-body').innerHTML = '<tr><td colspan="8" class="text-center py-6 text-slate-500">Cargando datos...</td></tr>';
  document.getElementById('cd-no-races').classList.add('hidden');
  document.getElementById('cd-charts-section').classList.add('hidden');

  try {
    const res = await fetch(getApiUrl(`/api/stats/match/${matchId}`));
    if (!res.ok) throw new Error('Error al cargar el detalle de la copa');
    const data = await res.json();
    const m = data.match;
    const standings = data.standings || [];
    const races = data.races || [];
    const leadChanges = data.lead_changes || [];

    // Header
    document.getElementById('cd-game-icon').textContent = m.game_icon || '🏎️';
    document.getElementById('cd-title').textContent = `${m.session_title} · Partida #${m.match_number}`;
    document.getElementById('cd-races-badge').textContent = `🏁 ${m.race_count} carreras`;
    const clsBadge = document.getElementById('cd-class-badge');
    if (m.class_mode) {
      clsBadge.textContent = m.class_mode;
      clsBadge.classList.remove('hidden');
    } else {
      clsBadge.classList.add('hidden');
    }
    const playedStr = m.played_at ? new Date(m.played_at).toLocaleString() : '';
    document.getElementById('cd-subtitle').textContent = `${m.match_type}${m.is_practice ? ' · Práctica' : ' · Competitiva'}${playedStr ? ' · ' + playedStr : ''}`;

    // Standings table
    document.getElementById('cd-standings-body').innerHTML = standings.map(s => {
      const medal = s.rank_position === 1 ? '🥇' : s.rank_position === 2 ? '🥈' : s.rank_position === 3 ? '🥉' : `#${s.rank_position}`;
      const avatarHtml = s.avatar_url
        ? `<img src="${getApiUrl(s.avatar_url)}" class="w-6 h-6 rounded-full object-cover border" style="border-color: ${s.color_hex}">`
        : `<div class="w-6 h-6 rounded-full flex items-center justify-center font-bold text-white text-[10px]" style="background-color: ${s.color_hex}">${s.name.substring(0, 2).toUpperCase()}</div>`;
      return `
        <tr onclick="closeCupDetailModal(); openPlayerProfile(${s.player_id});" class="hover:bg-indigo-500/10 cursor-pointer transition">
          <td class="py-2 px-3 text-center font-black text-slate-400">${medal}</td>
          <td class="py-2 px-3">
            <div class="flex items-center gap-2">
              ${avatarHtml}
              <span class="font-bold text-white">${s.nickname || s.name}</span>
              ${s.character ? `<span class="text-[10px] text-slate-400">(${s.character})</span>` : ''}
            </div>
          </td>
          <td class="py-2 px-3 text-right font-black text-amber-400 om-mono">${s.score}</td>
          <td class="py-2 px-3 text-right font-bold text-sky-400 om-mono">${s.ppr.toFixed(2)}</td>
          <td class="py-2 px-3 text-right text-slate-300 om-mono">${s.avg_position != null ? s.avg_position.toFixed(2) + 'º' : '—'}</td>
          <td class="py-2 px-2 text-center font-bold text-emerald-400 om-mono">${s.first_places != null ? s.first_places : '—'}</td>
          <td class="py-2 px-2 text-center text-slate-300 om-mono">${s.top3 != null ? s.top3 : '—'}</td>
          <td class="py-2 px-3 text-right text-indigo-300 om-mono">${s.best_streak_1st != null ? s.best_streak_1st : '—'}</td>
        </tr>
      `;
    }).join('');

    // Destroy any previous chart instances
    if (cupDetailPosChartInstance) { cupDetailPosChartInstance.destroy(); cupDetailPosChartInstance = null; }
    if (cupDetailCumChartInstance) { cupDetailCumChartInstance.destroy(); cupDetailCumChartInstance = null; }

    if (!races.length) {
      document.getElementById('cd-no-races').classList.remove('hidden');
      document.getElementById('cd-charts-section').classList.add('hidden');
      return;
    }

    document.getElementById('cd-no-races').classList.add('hidden');
    document.getElementById('cd-charts-section').classList.remove('hidden');

    // Lead changes summary badges
    const lcEl = document.getElementById('cd-lead-changes');
    if (leadChanges.length > 1) {
      lcEl.innerHTML = `<span class="text-slate-500">Cambios de líder (${leadChanges.length - 1}):</span>` +
        leadChanges.slice(1, 6).map(lc =>
          `<span class="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300">C#${lc.race_number}: <strong class="text-indigo-300">${lc.leaders.join('/')}</strong></span>`
        ).join('');
    } else {
      lcEl.innerHTML = `<span class="text-slate-500">Líder de punta a punta</span>`;
    }

    // Build Chart.js datasets
    const palette = ['#ef4444', '#3b82f6', '#22c55e', '#f59e0b', '#a855f7', '#06b6d4', '#ec4899'];
    const labels = races.map(r => `C${r.race_number}`);

    const posDatasets = [];
    const cumDatasets = [];

    standings.forEach((p, idx) => {
      const color = p.color_hex || palette[idx % palette.length];
      const label = p.nickname || p.name;

      const posSeries = races.map(r => {
        const sc = (r.scores || []).find(x => x.player_id === p.player_id);
        return sc ? sc.position : null;
      });
      const cumSeries = races.map(r => {
        const sc = (r.scores || []).find(x => x.player_id === p.player_id);
        return sc ? sc.cumulative_points : null;
      });

      posDatasets.push({
        label,
        data: posSeries,
        borderColor: color,
        backgroundColor: color + '22',
        borderWidth: 2.2,
        tension: 0.15,
        fill: false,
        pointRadius: races.length > 24 ? 2.5 : 4,
        pointHoverRadius: 6,
        spanGaps: true
      });

      cumDatasets.push({
        label,
        data: cumSeries,
        borderColor: color,
        backgroundColor: color + '18',
        borderWidth: 2.8,
        tension: 0.25,
        fill: true,
        pointRadius: races.length > 24 ? 1.5 : 3.5,
        pointHoverRadius: 6,
        spanGaps: true
      });
    });

    if (typeof Chart !== 'undefined') {
      // Chart 1: Position per Race (inverted Y: 1 at top, 12 at bottom)
      const posCanvas = document.getElementById('cup-detail-pos-chart');
      cupDetailPosChartInstance = new Chart(posCanvas.getContext('2d'), {
        type: 'line',
        data: { labels, datasets: posDatasets },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: { position: 'top', labels: { color: '#cbd5e1', boxWidth: 12, font: { size: 11, weight: 'bold' } } },
            tooltip: {
              backgroundColor: '#0f172a',
              borderColor: '#334155',
              borderWidth: 1,
              callbacks: {
                title: items => {
                  const r = races[items[0].dataIndex];
                  return r ? `Carrera #${r.race_number} · ${r.track_name}${r.cup_name ? ` (${r.cup_name})` : ''}` : '';
                },
                label: ctx => {
                  const r = races[ctx.dataIndex];
                  const p = standings[ctx.datasetIndex];
                  const sc = r && p ? (r.scores || []).find(x => x.player_id === p.player_id) : null;
                  const ptsStr = sc ? ` (+${sc.points} pts)` : '';
                  return ` ${ctx.dataset.label}: ${ctx.parsed.y}º lugar${ptsStr}`;
                }
              }
            }
          },
          scales: {
            x: { grid: { color: '#1e293b' }, ticks: { color: '#64748b', font: { size: 10 } } },
            y: {
              reverse: true,
              min: 1,
              max: 12,
              grid: { color: '#1e293b' },
              ticks: {
                stepSize: 1,
                color: '#94a3b8',
                font: { size: 10 },
                callback: v => `${v}º`
              },
              title: { display: true, text: 'Lugar en Carrera', color: '#64748b', font: { size: 10 } }
            }
          }
        }
      });

      // Chart 2: Cumulative Points per Race
      const cumCanvas = document.getElementById('cup-detail-cum-chart');
      cupDetailCumChartInstance = new Chart(cumCanvas.getContext('2d'), {
        type: 'line',
        data: { labels, datasets: cumDatasets },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: { position: 'top', labels: { color: '#cbd5e1', boxWidth: 12, font: { size: 11, weight: 'bold' } } },
            tooltip: {
              backgroundColor: '#0f172a',
              borderColor: '#334155',
              borderWidth: 1,
              callbacks: {
                title: items => {
                  const r = races[items[0].dataIndex];
                  return r ? `Carrera #${r.race_number} · ${r.track_name}` : '';
                },
                label: ctx => {
                  const r = races[ctx.dataIndex];
                  const p = standings[ctx.datasetIndex];
                  const sc = r && p ? (r.scores || []).find(x => x.player_id === p.player_id) : null;
                  const deltaStr = sc ? ` (${sc.position}º, +${sc.points})` : '';
                  return ` ${ctx.dataset.label}: ${ctx.parsed.y} pts${deltaStr}`;
                }
              }
            }
          },
          scales: {
            x: { grid: { color: '#1e293b' }, ticks: { color: '#64748b', font: { size: 10 } } },
            y: {
              beginAtZero: true,
              grid: { color: '#1e293b' },
              ticks: { color: '#94a3b8', font: { size: 10 } },
              title: { display: true, text: 'Puntaje Acumulado', color: '#64748b', font: { size: 10 } }
            }
          }
        }
      });
    }

    // Race-by-race list
    document.getElementById('cd-races-list').innerHTML = races.map(r => {
      const tIcon = typeof getTrackIconUrl === 'function' ? getTrackIconUrl(r.track_name) : null;
      const badges = (r.scores || []).map(rs => {
        const medal = rs.position === 1 ? '🥇' : rs.position === 2 ? '🥈' : rs.position === 3 ? '🥉' : `${rs.position}º`;
        return `
          <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900 border border-slate-800 text-[11px] om-mono">
            <span class="w-1.5 h-1.5 rounded-full" style="background-color: ${rs.color_hex}"></span>
            <strong class="text-slate-200">${rs.nickname || rs.name}</strong>
            <span class="text-indigo-300 font-bold">${medal}</span>
            <span class="text-amber-400">(+${rs.points})</span>
          </span>
        `;
      }).join('');
      return `
        <div class="p-2 rounded-lg bg-slate-900/70 border border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            ${tIcon ? `<img src="${tIcon}" alt="${r.track_name}" class="w-10 h-6 rounded object-cover border border-slate-700 flex-shrink-0">` : ''}
            <div class="min-w-0">
              <span class="text-[11px] font-black text-sky-400 om-mono">C#${r.race_number}</span>
              <span class="text-xs font-bold text-white ml-1 truncate">${r.track_name}</span>
              ${r.cup_name ? `<span class="text-[10px] text-slate-500 ml-1">(${r.cup_name})</span>` : ''}
            </div>
          </div>
          <div class="flex flex-wrap gap-1">${badges}</div>
        </div>
      `;
    }).join('');
  } catch (err) {
    console.error('Error loading cup detail:', err);
    document.getElementById('cd-title').textContent = 'Error al cargar la copa';
  }
}

function closeCupDetailModal() {
  const modal = document.getElementById('modal-cup-detail');
  if (modal) {
    modal.style.display = 'none';
    modal.classList.add('hidden');
  }
  if (cupDetailPosChartInstance) { cupDetailPosChartInstance.destroy(); cupDetailPosChartInstance = null; }
  if (cupDetailCumChartInstance) { cupDetailCumChartInstance.destroy(); cupDetailCumChartInstance = null; }
}

function renderRecentMatches(matches) {
  const container = document.getElementById('recent-matches-list');
  if (!matches || matches.length === 0) {
    container.innerHTML = `<div class="text-center py-6 text-slate-500 text-xs">No hay partidas recientes.</div>`;
    return;
  }

  container.innerHTML = matches.map(m => {
    const practiceBadge = m.is_practice
      ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/30">Práctica</span>`
      : `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/10 text-indigo-400 border border-indigo-500/30">Competitiva</span>`;

    const scoresList = m.scores.map(s => `
      <span class="inline-flex items-center gap-1.5 text-xs bg-slate-950/80 px-2 py-1 rounded-lg border border-slate-800">
        <span class="font-bold text-white">${s.rank_position}º</span>
        <span class="text-slate-300">${s.nickname || s.name}</span>
        <span class="text-amber-400 font-black">(${s.score} pts)</span>
      </span>
    `).join('');

    const raceBadge = m.race_count
      ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/10 text-sky-400 border border-sky-500/30 om-mono">🏁 ${m.race_count}c</span>`
      : '';
    const evoBadge = m.has_races
      ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 om-mono">📈 Evolución</span>`
      : '';

    return `
      <div onclick="openCupDetail(${m.id})" class="p-3.5 rounded-xl bg-slate-950/40 hover:bg-indigo-500/10 border border-slate-800/80 hover:border-indigo-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer transition group" title="Click para ver la evolución carrera por carrera">
        <div class="flex items-center gap-3">
          <span class="text-2xl">${m.game_icon || '🎮'}</span>
          <div>
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="font-bold text-white group-hover:text-indigo-300 text-sm transition">${m.game_name}</span>
              ${practiceBadge}
              ${raceBadge}
              ${evoBadge}
              <span class="text-xs text-slate-500 font-mono">${m.match_type}</span>
            </div>
            <div class="text-[11px] text-slate-400">Sesión: <span class="text-slate-300">${m.session_title}</span> · ${new Date(m.played_at).toLocaleString()}</div>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          ${scoresList}
        </div>
      </div>
    `;
  }).join('');
}

// -----------------------------------------------------------------------------
// SESSIONS (MATCH TRACKER)
// -----------------------------------------------------------------------------
async function setupInlineSessionForm() {
  await ensureGamesLoaded();
  await ensurePlayersLoaded();

  // Populate games
  const gameSelect = document.getElementById('session-game-select');
  if (gameSelect && cachedGames.length > 0) {
    gameSelect.innerHTML = cachedGames.map(g => `<option value="${g.id}">${g.icon} ${g.name}</option>`).join('');
  }

  // Populate players checkboxes
  const playersBox = document.getElementById('session-players-checkboxes');
  if (playersBox) {
    if (cachedPlayers.length === 0) {
      playersBox.innerHTML = `<div class="col-span-full text-xs text-amber-400 py-3 text-center">No hay jugadores registrados todavía. Ve a la pestaña "Jugadores" y da de alta al menos uno.</div>`;
    } else {
      playersBox.innerHTML = cachedPlayers.map(p => `
        <label class="flex items-center gap-2 p-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-indigo-500/50 cursor-pointer transition">
          <input type="checkbox" name="session-players" value="${p.id}" checked onchange="updateSessionPlayersCount('session-players', 'session-players-count')" class="rounded border-slate-700 bg-slate-800 text-indigo-600 focus:ring-0">
          <span class="w-2.5 h-2.5 rounded-full flex-shrink-0" style="background-color: ${p.color_hex}"></span>
          <span class="text-xs text-white font-medium truncate">${p.nickname || p.name}</span>
        </label>
      `).join('');
      updateSessionPlayersCount('session-players', 'session-players-count');
    }
  }

  // Pre-fill title if empty
  const titleInput = document.getElementById('session-title');
  if (titleInput && !titleInput.value) {
    const dateStr = new Date().toLocaleDateString('es-ES', { weekday: 'long', month: 'short', day: 'numeric' });
    titleInput.value = `Noche de juego - ${dateStr}`;
  }
}

async function loadSessionsTab() {
  await setupInlineSessionForm();
  if (activeSessionId) {
    await viewSession(activeSessionId);
  } else {
    const detailView = document.getElementById('session-detail-view');
    if (detailView) {
      detailView.classList.add('hidden');
      detailView.style.display = 'none';
    }
    const createCard = document.getElementById('session-create-card');
    if (createCard) {
      createCard.classList.remove('hidden');
      createCard.style.display = 'block';
    }
    const listContainer = document.getElementById('sessions-list-container');
    if (listContainer) {
      listContainer.classList.remove('hidden');
      listContainer.style.display = 'block';
    }
    await loadSessionsList();
  }
}

async function loadSessionsList() {
  const container = document.getElementById('sessions-grid');
  try {
    const res = await fetch(getApiUrl('/api/sessions'));
    if (!res.ok) return;
    const sessions = await res.json();

    if (!sessions || sessions.length === 0) {
      container.innerHTML = `<div class="col-span-full text-center py-8 text-slate-500 text-xs">Aún no hay sesiones creadas. Usa el formulario de arriba para iniciar tu primera sesión.</div>`;
      return;
    }

    container.innerHTML = sessions.map(s => {
      const statusBadge = s.status === 'active'
        ? `<div class="flex flex-col items-end gap-1">
            <span class="px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">● Activa</span>
            ${s.has_active_draft ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">💾 Partida en curso</span>` : ''}
          </div>`
        : `<span class="px-2 py-0.5 rounded-full text-xs font-bold bg-slate-800 text-slate-400 border border-slate-700">Finalizada</span>`;

      const playerAvatars = s.players.map(p => {
        return p.avatar_url
          ? `<img src="${getApiUrl(p.avatar_url)}" title="${p.name}" class="w-7 h-7 rounded-full object-cover border-2 border-slate-900 -ml-2 first:ml-0">`
          : `<div title="${p.name}" class="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-white border-2 border-slate-900 -ml-2 first:ml-0" style="background-color: ${p.color_hex}">${p.name.substring(0,2).toUpperCase()}</div>`;
      }).join('');

      return `
        <div onclick="viewSession(${s.id})" class="game-card-hover cursor-pointer p-4 sm:p-5 rounded-2xl bg-slate-900/80 border border-slate-800 flex flex-col justify-between space-y-3.5 shadow-md">
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-2.5">
              <span class="text-2xl sm:text-3xl">${s.game_icon || '🎮'}</span>
              <div>
                <h4 class="font-bold text-white text-sm sm:text-base leading-tight">${s.title}</h4>
                <div class="text-xs text-indigo-400 font-medium">${s.game_name}</div>
              </div>
            </div>
            ${statusBadge}
          </div>

          <div class="flex items-center justify-between text-xs text-slate-400 pt-2 border-t border-slate-800/80">
            <div class="flex items-center">
              ${playerAvatars}
            </div>
            <div class="flex items-center gap-2.5">
              <span class="font-semibold text-slate-300">
                ${s.total_matches} ${s.total_matches === 1 ? 'partida' : 'partidas'}
              </span>
              ${s.status !== 'active' ? `
                <button onclick="event.stopPropagation(); handleResendSessionEmail(${s.id}, this)" class="px-2.5 py-1 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-bold text-[11px] transition flex items-center gap-1" title="Reenviar correo de resumen a los jugadores">
                  <span>📧</span> Reenviar Mail
                </button>
                <button onclick="event.stopPropagation(); toggleSessionStatus(${s.id}, 'active')" class="px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-bold text-[11px] transition flex items-center gap-1">
                  <span>▶️</span> Reanudar
                </button>
              ` : ''}
            </div>
          </div>
        </div>
      `;
    }).join('');
  } catch (err) {
    console.error('Error fetching sessions:', err);
  }
}

async function viewSession(sessionId) {
  activeSessionId = sessionId;
  const createCard = document.getElementById('session-create-card');
  if (createCard) {
    createCard.classList.add('hidden');
    createCard.style.display = 'none';
  }
  const listContainer = document.getElementById('sessions-list-container');
  if (listContainer) {
    listContainer.classList.add('hidden');
    listContainer.style.display = 'none';
  }
  const detailView = document.getElementById('session-detail-view');
  if (detailView) {
    detailView.classList.remove('hidden');
    detailView.style.display = 'block';
  }

  try {
    const res = await fetch(getApiUrl(`/api/sessions/${sessionId}`));
    if (!res.ok) {
      showToast('Error al cargar la sesión', 'error');
      closeSessionDetail();
      return;
    }
    const session = await res.json();
    renderSessionDetail(session);
  } catch (err) {
    console.error('Error viewing session:', err);
  }
}

function closeSessionDetail() {
  activeSessionId = null;
  const detailView = document.getElementById('session-detail-view');
  if (detailView) {
    detailView.classList.add('hidden');
    detailView.style.display = 'none';
  }
  const createCard = document.getElementById('session-create-card');
  if (createCard) {
    createCard.classList.remove('hidden');
    createCard.style.display = 'block';
  }
  const listContainer = document.getElementById('sessions-list-container');
  if (listContainer) {
    listContainer.classList.remove('hidden');
    listContainer.style.display = 'block';
  }
  loadSessionsList();
}

function renderSessionDetail(s) {
  currentRecordingSession = s;
  const container = document.getElementById('session-detail-view');

  const statusBadge = s.status === 'active'
    ? `<span class="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">● En Curso</span>`
    : `<span class="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-500/10 text-amber-400 border border-amber-500/30">Finalizada</span>`;

  const isBoardSession = s.game_mode === 'board_turn' || s.scoring_type === 'stars_coins' || (s.game_id || '').includes('mario_party');
  const activeDraft = s.active_draft || (typeof getLocalActiveDraft === 'function' ? getLocalActiveDraft(s.id) : null);
  const activeDraftBannerHtml = (s.status === 'active' && activeDraft)
    ? (() => {
        const ds = activeDraft.draft_state || {};
        const isBoardDraft = activeDraft.game_mode === 'board_turn';
        const progressText = isBoardDraft
          ? `Turno ${(ds.currentTurnIdx || 0) + 1} de ${ds.totalTurns || (ds.turns ? ds.turns.length : '?')}`
          : `Carrera ${(ds.currentRaceIdx || 0) + 1} de ${ds.totalRaces || (ds.races ? ds.races.length : '?')}`;
        const pCount = (activeDraft.selected_player_ids || []).length;
        return `
          <div class="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
            <div class="flex items-center gap-2.5 text-xs text-amber-200">
              <span class="text-xl">💾</span>
              <div>
                <div class="font-bold text-amber-100">Partida en curso guardada (${activeDraft.match_type || 'Partida'})</div>
                <div class="text-amber-300/90">${progressText} · ${pCount} jugadores · Se guarda automáticamente</div>
              </div>
            </div>
            <div class="flex items-center gap-2 flex-shrink-0">
              <button onclick="resumeActiveMatchDraft(${s.id})" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-lg shadow-emerald-600/30 flex items-center gap-1.5 transition">
                <span>▶️</span> Continuar Partida
              </button>
              <button onclick="discardActiveMatchDraft(${s.id})" class="px-3 py-2 rounded-xl bg-slate-800 hover:bg-rose-900/50 text-slate-300 hover:text-rose-300 text-xs font-medium transition">
                🗑️ Descartar
              </button>
            </div>
          </div>
        `;
      })()
    : '';

  // Standings rows
  const standingsRows = s.standings.map((st, idx) => {
    const avatarHtml = st.avatar_url
      ? `<img src="${getApiUrl(st.avatar_url)}" class="w-8 h-8 rounded-full object-cover border" style="border-color: ${st.color_hex}">`
      : `<div class="w-8 h-8 rounded-full flex items-center justify-center font-bold text-white text-xs" style="background-color: ${st.color_hex}">${st.name.substring(0, 2).toUpperCase()}</div>`;

    const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}º`;

    return `
      <tr class="hover:bg-slate-800/40 transition">
        <td class="py-2.5 px-4 text-center font-black">${medal}</td>
        <td class="py-2.5 px-4 flex items-center gap-3">
          ${avatarHtml}
          <div>
            <div class="font-bold text-white text-sm">${st.name}</div>
            <div class="text-[11px] text-slate-400">${st.nickname ? '@' + st.nickname : ''}</div>
          </div>
        </td>
        <td class="py-2.5 px-4 text-center text-emerald-400 font-bold">${st.wins}</td>
        <td class="py-2.5 px-4 text-center text-slate-400">${st.matches_played}</td>
        <td class="py-2.5 px-4 text-center text-sky-400 font-semibold">${isBoardSession ? (st.turns_played || 0) : (st.races_played || st.matches_played)}</td>
        <td class="py-2.5 px-4 text-right font-black text-amber-400 text-base">${isBoardSession ? `⭐ ${st.total_stars ?? st.total_score} <span class="text-xs text-amber-200 font-semibold">· 🪙 ${st.total_coins ?? 0}</span>` : st.total_score}</td>
      </tr>
    `;
  }).join('');

  // Matches list with Edit button
  const matchesHtml = s.matches.length === 0
    ? `<div class="text-center py-8 text-slate-500 text-xs">Aún no has registrado ninguna partida en esta sesión. Haz clic en "Registrar Partida" para comenzar.</div>`
    : s.matches.map(m => {
        const practiceBadge = m.is_practice
          ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/30">Práctica</span>`
          : `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/10 text-indigo-400 border border-indigo-500/30">Oficial</span>`;

        // Format dynamic rules (skip internal objects/arrays from inline badges)
        const rulesBadges = Object.entries(m.rule_values || {})
          .filter(([k]) => !['bonus_stars', 'turn_order', 'star_node_id', 'player_positions'].includes(k))
          .map(([k, v]) => `
            <span class="px-2 py-0.5 rounded-md bg-slate-900 border border-slate-800 text-slate-300 text-[11px]">${k}: <strong class="text-indigo-300">${v}</strong></span>
          `).join('');

        const scoresTable = m.scores.map(sc => {
          const charOrKart = sc.metrics?.character || sc.metrics?.kart || '';
          const charHtml = charOrKart ? renderCharacterBadgeHtml(charOrKart) : '-';
          const scoreDisplay = isBoardSession
            ? `⭐ ${sc.metrics?.stars ?? sc.score} <span class="text-amber-200 font-semibold ml-1">🪙 ${sc.metrics?.coins ?? 0}</span>${sc.metrics?.avg_dice ? ` <span class="text-[10px] text-sky-300 ml-1">🎲${sc.metrics.avg_dice}</span>` : ''}`
            : `${sc.score} pts`;
          return `
            <tr class="border-b border-slate-800/60 last:border-0">
              <td class="py-2 px-3 font-bold text-slate-300 w-16">${sc.rank_position}º</td>
              <td class="py-2 px-3 font-semibold text-white">${sc.player_nickname || sc.player_name}</td>
              <td class="py-2 px-3 text-right font-black text-amber-400">${scoreDisplay}</td>
              <td class="py-2 px-3 text-right text-slate-300">${charHtml}</td>
            </tr>
          `;
        }).join('');

        let racesDetailHtml = '';
        if (m.races && m.races.length > 0) {
          const raceRowsHtml = m.races.map(r => {
            const pBadges = (r.scores || []).map(rs => {
              const medal = rs.position === 1 ? '🥇' : rs.position === 2 ? '🥈' : rs.position === 3 ? '🥉' : `${rs.position}º`;
              return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-900 border border-slate-800 text-[11px]">
                <span class="w-1.5 h-1.5 rounded-full" style="background-color: ${rs.color_hex || '#6366f1'}"></span>
                <strong class="text-white">${rs.player_nickname || rs.player_name}</strong>:
                <span class="text-indigo-300 font-bold">${medal}</span>
                <span class="text-amber-400 font-semibold">(+${rs.points})</span>
              </span>`;
            }).join('');

            const tIcon = getTrackIconUrl(r.track_name);
            const cIcon = getCupIconUrl(r.cup_name);

            return `
              <div class="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div class="flex items-center gap-2.5">
                  ${tIcon ? `<img src="${tIcon}" alt="${r.track_name}" class="w-11 h-7 rounded object-cover border border-slate-700 flex-shrink-0">` : ''}
                  <div>
                    <span class="text-[11px] font-black text-sky-400">Carrera #${r.race_number}</span>
                    <span class="text-xs font-bold text-white ml-1.5">${r.track_name}</span>
                    ${r.cup_name ? `<span class="text-[10px] text-slate-400 ml-1 inline-flex items-center gap-1">(${cIcon ? `<img src="${cIcon}" class="w-3.5 h-3.5 object-contain inline">` : ''}${r.cup_name})</span>` : ''}
                  </div>
                </div>
                <div class="flex flex-wrap gap-1.5">${pBadges}</div>
              </div>
            `;
          }).join('');

          racesDetailHtml = `
            <div class="pt-2 border-t border-slate-800/70">
              <button type="button" onclick="toggleMatchBurndownPanel(${m.id})" class="text-xs font-bold text-indigo-400 hover:text-indigo-300 flex items-center gap-1.5">
                <span>📈</span> Ver Burndown de la Copa y Desglose por Pista (${m.races.length} carreras)
              </button>
              <div id="match-burndown-panel-${m.id}" class="hidden mt-3 space-y-3">
                <div class="p-3 rounded-xl bg-slate-900/90 border border-slate-800">
                  <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">Evolución de Puntos Carrera a Carrera (Burndown)</div>
                  <div class="relative w-full h-48">
                    <canvas id="match-burndown-canvas-${m.id}"></canvas>
                  </div>
                </div>
                <div class="space-y-1.5">
                  ${raceRowsHtml}
                </div>
              </div>
            </div>
          `;
        }

        const hasTurns = (m.turns && m.turns.length > 0);
        const bEvents = Array.isArray(m.board_events) ? m.board_events : (m.rule_values?.board_events || []);
        const boardPlayersMap = {};
        (m.scores || []).forEach(sc => {
          boardPlayersMap[sc.player_id] = {
            id: sc.player_id,
            nickname: sc.player_nickname || sc.player_name,
            color_hex: sc.color_hex || '#6366f1',
          };
        });
        const boardEventsHtml = (isBoardSession && bEvents.length > 0 && typeof formatBoardEventBadgeHtml === 'function')
          ? `<div class="flex flex-wrap gap-1.5 pt-1 border-t border-slate-800/70">${bEvents.map(ev => formatBoardEventBadgeHtml(ev, boardPlayersMap)).join('')}</div>`
          : '';

        return `
          <div class="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-3">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
              <div onclick="${isBoardSession ? `openBoardMatchDetailModal(${m.id})` : `openCupDetail(${m.id})`}" class="flex flex-wrap items-center gap-2 cursor-pointer group" title="${isBoardSession ? (hasTurns ? 'Ver detalle turno a turno' : 'Ver detalle de la partida') : 'Ver evolución de la copa carrera a carrera'}">
                <span class="font-black text-indigo-400 group-hover:text-indigo-300 text-sm transition">Partida #${m.match_number}</span>
                <span class="text-xs text-slate-300 font-semibold">(${m.match_type})</span>
                ${isBoardSession
                  ? (hasTurns
                      ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">🎲 ${m.turns.length} turnos</span>`
                      : `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">🏁 Marcador Final</span>${bEvents.length > 0 ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/15 text-purple-300 border border-purple-500/30">⚡ ${bEvents.length} eventos</span>` : ''}`)
                  : (m.race_count ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/10 text-sky-400 border border-sky-500/30">🏁 ${m.race_count} carreras</span>` : '')
                }
                ${practiceBadge}
              </div>
              <div class="flex items-center gap-1.5">
                <span class="text-[11px] text-slate-500 mr-1">${new Date(m.played_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</span>
                ${isBoardSession ? `
                  <button onclick="openBoardMatchDetailModal(${m.id})" class="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/35 text-xs font-semibold transition flex items-center gap-1" title="${hasTurns ? 'Ver resolución turno a turno' : 'Ver resumen y eventos'}">
                    <span>${hasTurns ? '📜' : '⚡'}</span> ${hasTurns ? 'Turno a Turno' : 'Resumen'}
                  </button>
                ` : `
                  <button onclick="openCupDetail(${m.id})" class="px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs font-semibold transition flex items-center gap-1" title="Ver gráficas de evolución de esta copa">
                    <span>📊</span> Evolución
                  </button>
                `}
                <button onclick="openEditMatchModal(${m.id})" class="px-2.5 py-1 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 text-xs font-semibold transition flex items-center gap-1" title="Editar partida">
                  <span>✏️</span> Editar
                </button>
                <button onclick="handleDeleteMatch(${m.id})" class="p-1 rounded-lg bg-slate-900 hover:bg-rose-900/50 hover:text-rose-400 text-slate-500 text-xs transition" title="Eliminar partida">
                  🗑️
                </button>
              </div>
            </div>

            ${rulesBadges ? `<div class="flex flex-wrap gap-1.5">${rulesBadges}</div>` : ''}

            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs">
                <tbody>
                  ${scoresTable}
                </tbody>
              </table>
            </div>

            ${boardEventsHtml}

            ${racesDetailHtml}

            ${m.notes ? `<div class="text-[11px] text-slate-400 italic">Notas: ${m.notes}</div>` : ''}
          </div>
        `;
      }).join('');

  container.innerHTML = `
    ${activeDraftBannerHtml}
    <!-- Resumption Banner if completed -->
    ${s.status !== 'active' ? `
      <div class="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
        <div class="flex items-center gap-2.5 text-xs text-amber-300">
          <span class="text-xl">ℹ️</span>
          <div>
            <div class="font-bold text-amber-200">Esta sesión está marcada como Finalizada.</div>
            <div>Puedes reanudarla en cualquier momento para seguir registrando partidas o editarlas.</div>
          </div>
        </div>
        <button onclick="toggleSessionStatus(${s.id}, 'active')" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-lg shadow-emerald-600/30 flex items-center justify-center gap-1.5 transition flex-shrink-0">
          <span>▶️</span> Reanudar Sesión Ahora
        </button>
      </div>
    ` : ''}

    <!-- Header -->
    <div class="bg-slate-900/90 rounded-2xl border border-slate-800 p-5 space-y-4">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div class="flex items-center gap-4">
          <button onclick="closeSessionDetail()" class="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold">
            ← Volver
          </button>
          <div>
            <div class="flex items-center gap-2">
              <span class="text-2xl">${s.game_icon}</span>
              <h2 class="text-xl font-bold text-white">${s.title}</h2>
              ${statusBadge}
            </div>
            <div class="text-xs text-slate-400 mt-0.5">Juego: <span class="text-indigo-400 font-semibold">${s.game_name}</span> · Iniciada: ${new Date(s.started_at).toLocaleDateString()}</div>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          ${s.status === 'active' ? `
            <button onclick="openRecordMatchModal(${s.id})" class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs shadow-lg shadow-indigo-600/30 flex items-center gap-1.5 transition">
              <span>🏁</span> Registrar Partida
            </button>
            <button onclick="openEditSessionModal(${s.id})" class="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-indigo-300 border border-indigo-500/30 text-xs font-semibold transition flex items-center gap-1">
              <span>✏️</span> Editar Sesión
            </button>
            <button onclick="toggleSessionStatus(${s.id}, 'completed')" class="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition flex items-center gap-1">
              <span>🏁</span> Finalizar Sesión
            </button>
          ` : `
            <button onclick="toggleSessionStatus(${s.id}, 'active')" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-lg shadow-emerald-600/30 flex items-center gap-1.5 transition">
              <span>▶️</span> Reanudar Sesión
            </button>
          `}
          <button onclick="handleResendSessionEmail(${s.id}, this)" class="px-3 py-2 rounded-xl bg-sky-600/20 hover:bg-sky-600/35 text-sky-300 border border-sky-500/30 text-xs font-semibold transition flex items-center gap-1.5" title="Reenviar correo con Elo, gráficas y tarjeta de jugador">
            <span>📧</span> Reenviar Mail
          </button>
          <button onclick="handleDeleteSession(${s.id})" class="p-2 rounded-xl bg-slate-800 hover:bg-rose-900/50 hover:text-rose-400 text-slate-400 text-xs transition" title="Eliminar sesión">
            🗑️
          </button>
        </div>
      </div>
    </div>

    <!-- Live Standings Table -->
    <div class="bg-slate-900/80 rounded-2xl border border-slate-800 overflow-hidden shadow-lg">
      <div class="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
        <h3 class="text-sm font-bold text-white flex items-center gap-2">
          <span>📊</span> Tabla de Puntuación de la Sesión
        </h3>
        <span class="text-xs text-slate-400">${s.matches.length} partidas registradas${isBoardSession ? (s.total_turns ? ` · 🎲 ${s.total_turns} turnos` : '') : (s.total_races ? ` · 🏁 ${s.total_races} carreras` : '')}</span>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-left text-xs text-slate-300">
          <thead class="bg-slate-950/60 uppercase tracking-wider text-slate-400 border-b border-slate-800">
            <tr>
              <th class="py-2.5 px-4 w-12 text-center">Pos</th>
              <th class="py-2.5 px-4">Jugador</th>
              <th class="py-2.5 px-4 text-center">Victorias 🥇</th>
              <th class="py-2.5 px-4 text-center">Partidas</th>
              <th class="py-2.5 px-4 text-center">${isBoardSession ? 'Turnos 🎲' : 'Carreras 🏁'}</th>
              <th class="py-2.5 px-4 text-right">${isBoardSession ? 'Estrellas / Monedas' : 'Puntos Totales'}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/60">
            ${standingsRows}
          </tbody>
        </table>
      </div>
    </div>

    <!-- Matches History -->
    <div class="bg-slate-900/80 rounded-2xl border border-slate-800 p-5 space-y-4">
      <div class="flex items-center justify-between">
        <h3 class="text-sm font-bold text-white flex items-center gap-2">
          <span>📜</span> Historial de Partidas
        </h3>
      </div>
      <div class="space-y-3">
        ${matchesHtml}
      </div>
    </div>
  `;
}

async function toggleSessionStatus(sessionId, newStatus) {
  try {
    const res = await fetch(getApiUrl(`/api/sessions/${sessionId}`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: newStatus })
    });
    if (res.ok) {
      showToast(`Sesión marcada como ${newStatus === 'completed' ? 'finalizada' : 'activa'}`, 'success');
      viewSession(sessionId);
    }
  } catch (err) {
    showToast('Error al actualizar estado de la sesión', 'error');
  }
}

async function handleResendSessionEmail(sessionId, btnEl = null) {
  if (!confirm('¿Reenviar el correo de resumen de esta sesión (con Elo, gráficas y tarjeta de jugador) a los participantes?')) return;
  const origHtml = btnEl ? btnEl.innerHTML : '';
  if (btnEl) {
    btnEl.disabled = true;
    btnEl.innerHTML = '<span>⏳</span> Enviando...';
  }
  try {
    const res = await fetch(getApiUrl(`/api/sessions/${sessionId}/resend-email`), {
      method: 'POST'
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      showToast(data.message || 'Correo reenviado con éxito', 'success');
    } else {
      showToast(data.detail || 'Error al reenviar correo', 'error');
    }
  } catch (err) {
    showToast('Error de conexión al reenviar correo', 'error');
  } finally {
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.innerHTML = origHtml;
    }
  }
}

async function handleDeleteSession(sessionId) {
  if (!confirm('¿Seguro que deseas eliminar esta sesión y todas sus partidas?')) return;
  try {
    const res = await fetch(getApiUrl(`/api/sessions/${sessionId}`), { method: 'DELETE' });
    if (res.ok) {
      showToast('Sesión eliminada con éxito', 'success');
      closeSessionDetail();
    }
  } catch (err) {
    showToast('Error al eliminar sesión', 'error');
  }
}

async function handleDeleteMatch(matchId) {
  if (!confirm('¿Seguro que deseas eliminar esta partida?')) return;
  try {
    const res = await fetch(getApiUrl(`/api/sessions/matches/${matchId}`), { method: 'DELETE' });
    if (res.ok) {
      showToast('Partida eliminada', 'success');
      if (activeSessionId) viewSession(activeSessionId);
    }
  } catch (err) {
    showToast('Error al eliminar partida', 'error');
  }
}

// -----------------------------------------------------------------------------
// NEW SESSION MODAL
// -----------------------------------------------------------------------------
async function openNewSessionModal() {
  await ensureGamesLoaded();
  await ensurePlayersLoaded();

  // Populate games
  const gameSelect = document.getElementById('session-game-select');
  gameSelect.innerHTML = cachedGames.map(g => `<option value="${g.id}">${g.icon} ${g.name}</option>`).join('');

  // Populate players checkboxes
  const playersBox = document.getElementById('session-players-checkboxes');
  if (cachedPlayers.length === 0) {
    playersBox.innerHTML = `<div class="col-span-2 text-xs text-slate-500 py-2">No hay jugadores registrados. Da de alta jugadores primero en la pestaña Jugadores.</div>`;
  } else {
    playersBox.innerHTML = cachedPlayers.map(p => `
      <label class="flex items-center gap-2 p-1.5 rounded-lg hover:bg-slate-800/60 cursor-pointer">
        <input type="checkbox" name="session-players" value="${p.id}" checked onchange="updateSessionPlayersCount('session-players', 'session-players-count')" class="rounded border-slate-700 bg-slate-800 text-indigo-600 focus:ring-0">
        <span class="text-xs text-white font-medium">${p.nickname || p.name}</span>
      </label>
    `).join('');
    updateSessionPlayersCount('session-players', 'session-players-count');
  }

  // Pre-fill title
  const dateStr = new Date().toLocaleDateString('es-ES', { weekday: 'long', month: 'short', day: 'numeric' });
  document.getElementById('session-title').value = `Partida del ${dateStr}`;

  openModal('modal-session');
}

async function handleCreateSession(e) {
  e.preventDefault();
  const game_id = document.getElementById('session-game-select').value;
  const title = document.getElementById('session-title').value.trim();
  const notes = document.getElementById('session-notes').value.trim();

  const playerCheckboxes = document.querySelectorAll('input[name="session-players"]:checked');
  const player_ids = Array.from(playerCheckboxes).map(cb => parseInt(cb.value, 10));

  if (!title) {
    showToast('El título de la sesión es requerido', 'error');
    return;
  }

  if (player_ids.length === 0) {
    showToast('Selecciona al menos un jugador participante para la sesión', 'error');
    return;
  }

  const btn = document.getElementById('btn-create-session');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Iniciando sesión...';
  }

  try {
    const res = await fetch(getApiUrl('/api/sessions'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ game_id, title, notes, player_ids })
    });
    if (res.ok) {
      const newSession = await res.json();
      document.getElementById('session-title').value = '';
      document.getElementById('session-notes').value = '';
      showToast('¡Sesión iniciada con éxito!', 'success');
      viewSession(newSession.id);
    } else {
      showToast('Error al crear la sesión', 'error');
    }
  } catch (err) {
    showToast('Error al conectar con el servidor', 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<span>🚀</span> Comenzar Sesión';
    }
  }
}

function toggleAllSessionPlayers(checkboxName, selectAll) {
  const checkboxes = document.querySelectorAll(`input[name="${checkboxName}"]`);
  checkboxes.forEach(cb => { cb.checked = selectAll; });
  const countId = checkboxName === 'edit-session-players' ? 'edit-session-players-count' : 'session-players-count';
  updateSessionPlayersCount(checkboxName, countId);
}

function updateSessionPlayersCount(checkboxName, countElementId) {
  const countEl = document.getElementById(countElementId);
  if (!countEl) return;
  const total = document.querySelectorAll(`input[name="${checkboxName}"]`).length;
  const selected = document.querySelectorAll(`input[name="${checkboxName}"]:checked`).length;
  countEl.textContent = `${selected} de ${total} jugadores`;
}

async function openEditSessionModal(sessionId) {
  await ensurePlayersLoaded();
  let session = currentRecordingSession && currentRecordingSession.id === sessionId ? currentRecordingSession : null;
  if (!session) {
    try {
      const res = await fetch(getApiUrl(`/api/sessions/${sessionId}`));
      if (res.ok) session = await res.json();
    } catch (err) {
      console.error('Error fetching session for edit:', err);
    }
  }
  if (!session) {
    showToast('No se pudo cargar la sesión', 'error');
    return;
  }

  document.getElementById('edit-session-id').value = session.id;
  document.getElementById('edit-session-title').value = session.title || '';
  document.getElementById('edit-session-notes').value = session.notes || '';
  document.getElementById('edit-session-subtitle').textContent = `${session.game_icon || '🎮'} ${session.game_name} · ${session.matches.length} partidas`;

  const currentPlayerIds = new Set((session.players || []).map(p => p.id));
  const playersWithMatches = new Set();
  (session.matches || []).forEach(m => {
    (m.scores || []).forEach(sc => playersWithMatches.add(sc.player_id));
  });

  const box = document.getElementById('edit-session-players-checkboxes');
  if (box) {
    box.innerHTML = cachedPlayers.map(p => {
      const checked = currentPlayerIds.has(p.id) ? 'checked' : '';
      const hasMatches = playersWithMatches.has(p.id);
      return `
        <label class="flex items-center gap-2 p-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-indigo-500/50 cursor-pointer transition">
          <input type="checkbox" name="edit-session-players" value="${p.id}" ${checked} onchange="updateSessionPlayersCount('edit-session-players', 'edit-session-players-count')" class="rounded border-slate-700 bg-slate-800 text-indigo-600 focus:ring-0">
          <span class="w-2.5 h-2.5 rounded-full flex-shrink-0" style="background-color: ${p.color_hex}"></span>
          <div class="min-w-0 flex-1">
            <div class="text-xs text-white font-medium truncate">${p.nickname || p.name}</div>
            ${hasMatches ? `<div class="text-[9px] text-amber-400">Con partidas</div>` : ''}
          </div>
        </label>
      `;
    }).join('');
    updateSessionPlayersCount('edit-session-players', 'edit-session-players-count');
  }

  openModal('modal-edit-session');
}

async function handleUpdateSession(e) {
  e.preventDefault();
  const sessionId = parseInt(document.getElementById('edit-session-id').value, 10);
  const title = document.getElementById('edit-session-title').value.trim();
  const notes = document.getElementById('edit-session-notes').value.trim();
  const checkedBoxes = document.querySelectorAll('input[name="edit-session-players"]:checked');
  const player_ids = Array.from(checkedBoxes).map(cb => parseInt(cb.value, 10));

  if (!title) {
    showToast('El título de la sesión es requerido', 'error');
    return;
  }
  if (player_ids.length === 0) {
    showToast('Selecciona al menos un jugador participante', 'error');
    return;
  }

  const btn = document.getElementById('btn-save-edit-session');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Guardando...';
  }

  try {
    const res = await fetch(getApiUrl(`/api/sessions/${sessionId}`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, notes, player_ids })
    });
    if (res.ok) {
      const updatedSession = await res.json();
      closeModal('modal-edit-session');
      renderSessionDetail(updatedSession);
      showToast('¡Sesión actualizada con éxito!', 'success');
    } else {
      const err = await res.json().catch(() => ({}));
      showToast(err.detail || 'Error al actualizar la sesión', 'error');
    }
  } catch (err) {
    showToast('Error al conectar con el servidor', 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = '💾 Guardar Cambios';
    }
  }
}

// -----------------------------------------------------------------------------
// RECORD & EDIT MATCH MODAL + DYNAMIC RULES + MODO CAPTURA (CARRERA POR CARRERA)
// -----------------------------------------------------------------------------
let currentRecordingSession = null;
let currentEditingMatchId = null;
let currentSelectedPlayerIds = new Set();
let currentMatchGame = null;
let currentGameMetricsDef = null;
let currentGameDefaultPoints = [15, 12, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
let currentRuleDraftValues = {};
let showManualScoresInConfig = false;
let postMatchBurndownChartInstance = null;
const sessionMatchBurndownCharts = {};

// Official Mario Kart 8 Deluxe 48 Character Icons Map
const MK8_CHARACTER_ICONS = {
  "Mario": "static/img/mk8/characters/mario.png",
  "Luigi": "static/img/mk8/characters/luigi.png",
  "Peach": "static/img/mk8/characters/peach.png",
  "Daisy": "static/img/mk8/characters/daisy.png",
  "Rosalina": "static/img/mk8/characters/rosalina.png",
  "Tanooki Mario": "static/img/mk8/characters/tanooki_mario.png",
  "Cat Peach": "static/img/mk8/characters/cat_peach.png",
  "Birdo": "static/img/mk8/characters/birdo.png",
  "Yoshi": "static/img/mk8/characters/yoshi.png",
  "Toad": "static/img/mk8/characters/toad.png",
  "Koopa Troopa": "static/img/mk8/characters/koopa_troopa.png",
  "Shy Guy": "static/img/mk8/characters/shy_guy.png",
  "Lakitu": "static/img/mk8/characters/lakitu.png",
  "Toadette": "static/img/mk8/characters/toadette.png",
  "King Boo": "static/img/mk8/characters/king_boo.png",
  "Petey Piranha": "static/img/mk8/characters/petey_piranha.png",
  "Baby Mario": "static/img/mk8/characters/baby_mario.png",
  "Baby Luigi": "static/img/mk8/characters/baby_luigi.png",
  "Baby Peach": "static/img/mk8/characters/baby_peach.png",
  "Baby Daisy": "static/img/mk8/characters/baby_daisy.png",
  "Baby Rosalina": "static/img/mk8/characters/baby_rosalina.png",
  "Metal Mario": "static/img/mk8/characters/metal_mario.png",
  "Pink Gold Peach": "static/img/mk8/characters/pink_gold_peach.png",
  "Wiggler": "static/img/mk8/characters/wiggler.png",
  "Wario": "static/img/mk8/characters/wario.png",
  "Waluigi": "static/img/mk8/characters/waluigi.png",
  "Donkey Kong": "static/img/mk8/characters/donkey_kong.png",
  "Bowser": "static/img/mk8/characters/bowser.png",
  "Dry Bones": "static/img/mk8/characters/dry_bones.png",
  "Bowser Jr.": "static/img/mk8/characters/bowser_jr.png",
  "Dry Bowser": "static/img/mk8/characters/dry_bowser.png",
  "Kamek": "static/img/mk8/characters/kamek.png",
  "Lemmy": "static/img/mk8/characters/lemmy.png",
  "Larry": "static/img/mk8/characters/larry.png",
  "Wendy": "static/img/mk8/characters/wendy.png",
  "Ludwig": "static/img/mk8/characters/ludwig.png",
  "Iggy": "static/img/mk8/characters/iggy.png",
  "Roy": "static/img/mk8/characters/roy.png",
  "Morton": "static/img/mk8/characters/morton.png",
  "Peachette": "static/img/mk8/characters/peachette.png",
  "Inkling": "static/img/mk8/characters/inkling_girl.png",
  "Inkling Girl": "static/img/mk8/characters/inkling_girl.png",
  "Villager": "static/img/mk8/characters/villager.png",
  "Isabelle": "static/img/mk8/characters/isabelle.png",
  "Link": "static/img/mk8/characters/link_champion_s_tunic.png",
  "Diddy Kong": "static/img/mk8/characters/diddy_kong.png",
  "Funky Kong": "static/img/mk8/characters/funky_kong.png",
  "Pauline": "static/img/mk8/characters/pauline.png",
  "Mii": "static/img/mk8/characters/mii.png",
  "Otro / Mii": "static/img/mk8/characters/mii.png"
};

// Official Mario Kart 8 Deluxe 24 Cups (96 Tracks) + Battle Stages Catalog with Local Icons
const MK8_CUPS_CATALOG = [
  { cup: "🍄 Copa Champiñón", icon: "static/img/mk8/cups/cup_01.png", tracks: ["Estadio Mario Kart", "Parque Acuático", "Barranco Goloso", "Ruinas Roca Picuda"], trackIcons: ["static/img/mk8/tracks/c01_t01_mario_kart_stadium.png", "static/img/mk8/tracks/c01_t02_water_park.png", "static/img/mk8/tracks/c01_t03_sweet_sweet_canyon.png", "static/img/mk8/tracks/c01_t04_thwomp_ruins.png"] },
  { cup: "🌸 Copa Flor", icon: "static/img/mk8/cups/cup_02.png", tracks: ["Circuito Mario", "Puerto Toad", "Mansión Retorcida", "Cataratas Shy Guy"], trackIcons: ["static/img/mk8/tracks/c02_t01_mario_circuit.png", "static/img/mk8/tracks/c02_t02_toad_harbor.png", "static/img/mk8/tracks/c02_t03_twisted_mansion.png", "static/img/mk8/tracks/c02_t04_shy_guy_falls.png"] },
  { cup: "⭐ Copa Estrella", icon: "static/img/mk8/cups/cup_03.png", tracks: ["Aeropuerto Soleado", "Cala Delfín", "Electródromo", "Cumbre Wario"], trackIcons: ["static/img/mk8/tracks/c03_t01_sunshine_airport.png", "static/img/mk8/tracks/c03_t02_dolphin_shoals.png", "static/img/mk8/tracks/c03_t03_electrodrome.png", "static/img/mk8/tracks/c03_t04_mount_wario.png"] },
  { cup: "👑 Copa Especial", icon: "static/img/mk8/cups/cup_04.png", tracks: ["Ruta Celeste", "Desierto Seco-Seco", "Castillo de Bowser", "Senda Arco Iris"], trackIcons: ["static/img/mk8/tracks/c04_t01_cloudtop_cruise.png", "static/img/mk8/tracks/c04_t02_bone_dry_dunes.png", "static/img/mk8/tracks/c04_t03_bowser_s_castle.png", "static/img/mk8/tracks/c04_t04_rainbow_road.png"] },
  { cup: "🐢 Copa Caparazón", icon: "static/img/mk8/cups/cup_05.png", tracks: ["Wii Pradera Mu-Mu", "GBA Circuito Mario", "DS Playa Cheep Cheep", "N64 Autopista de Toad"], trackIcons: ["static/img/mk8/tracks/c05_t01_wii_moo_moo_meadows.png", "static/img/mk8/tracks/c05_t02_gba_mario_circuit.png", "static/img/mk8/tracks/c05_t03_ds_cheep_cheep_beach.png", "static/img/mk8/tracks/c05_t04_n64_toad_s_turnpike.png"] },
  { cup: "🍌 Copa Plátano", icon: "static/img/mk8/cups/cup_06.png", tracks: ["GCN Desierto Seco-Seco", "SNES Prado Rosquilla 3", "N64 Pista Real", "3DS Jungla DK"], trackIcons: ["static/img/mk8/tracks/c06_t01_gcn_dry_dry_desert.png", "static/img/mk8/tracks/c06_t02_snes_donut_plains_3.png", "static/img/mk8/tracks/c06_t03_n64_royal_raceway.png", "static/img/mk8/tracks/c06_t04_3ds_dk_jungle.png"] },
  { cup: "🍂 Copa Hoja", icon: "static/img/mk8/cups/cup_07.png", tracks: ["DS Estadio Wario", "GCN Tierra Sorbete", "3DS Autopista Musical", "N64 Valle de Yoshi"], trackIcons: ["static/img/mk8/tracks/c07_t01_ds_wario_stadium.png", "static/img/mk8/tracks/c07_t02_gcn_sherbet_land.png", "static/img/mk8/tracks/c07_t03_3ds_music_park.png", "static/img/mk8/tracks/c07_t04_n64_yoshi_valley.png"] },
  { cup: "⚡ Copa Centella", icon: "static/img/mk8/cups/cup_08.png", tracks: ["DS Reloj Tictac", "3DS Tuberías Planta Piraña", "Wii Volcán Gruñón", "N64 Senda Arco Iris"], trackIcons: ["static/img/mk8/tracks/c08_t01_ds_tick_tock_clock.png", "static/img/mk8/tracks/c08_t02_3ds_piranha_plant_slide.png", "static/img/mk8/tracks/c08_t03_wii_grumble_volcano.png", "static/img/mk8/tracks/c08_t04_n64_rainbow_road.png"] },
  { cup: "🥚 Copa Huevo", icon: "static/img/mk8/cups/cup_09.png", tracks: ["GCN Circuito Yoshi", "Estadio Excitebike", "Ruta Dragón", "Mute City"], trackIcons: ["static/img/mk8/tracks/c09_t01_gcn_yoshi_circuit.png", "static/img/mk8/tracks/c09_t02_excitebike_arena.png", "static/img/mk8/tracks/c09_t03_dragon_driftway.png", "static/img/mk8/tracks/c09_t04_mute_city.png"] },
  { cup: "🗡️ Copa Trifuerza", icon: "static/img/mk8/cups/cup_10.png", tracks: ["Wii Mina de Wario", "SNES Senda Arco Iris", "Estación Glaciar", "Circuito de Hyrule"], trackIcons: ["static/img/mk8/tracks/c10_t01_wii_wario_s_gold_mine.png", "static/img/mk8/tracks/c10_t02_snes_rainbow_road.png", "static/img/mk8/tracks/c10_t03_ice_ice_outpost.png", "static/img/mk8/tracks/c10_t04_hyrule_circuit.png"] },
  { cup: "🍃 Copa Crossing", icon: "static/img/mk8/cups/cup_11.png", tracks: ["GCN Parque Bebé", "GBA Tierra de Queso", "Bosque Mágico", "Animal Crossing"], trackIcons: ["static/img/mk8/tracks/c11_t01_gcn_baby_park.png", "static/img/mk8/tracks/c11_t02_gba_cheese_land.png", "static/img/mk8/tracks/c11_t03_wild_woods.png", "static/img/mk8/tracks/c11_t04_animal_crossing.png"] },
  { cup: "🔔 Copa Campana", icon: "static/img/mk8/cups/cup_12.png", tracks: ["3DS Ciudad Koopa", "GBA Ruta del Lazo", "Metro Campana", "Big Blue"], trackIcons: ["static/img/mk8/tracks/c12_t01_3ds_neo_bowser_city.png", "static/img/mk8/tracks/c12_t02_gba_ribbon_road.png", "static/img/mk8/tracks/c12_t03_super_bell_subway.png", "static/img/mk8/tracks/c12_t04_big_blue.png"] },
  { cup: "🪙 Copa Turbo Dorada", icon: "static/img/mk8/cups/cup_13.png", tracks: ["Tour Bulevares de París", "3DS Circuito Toad", "N64 Monte Chocolate", "Wii Centro Cocotero"], trackIcons: ["static/img/mk8/tracks/c13_t01_tour_paris_promenade.png", "static/img/mk8/tracks/c13_t02_3ds_toad_circuit.png", "static/img/mk8/tracks/c13_t03_n64_choco_mountain.png", "static/img/mk8/tracks/c13_t04_wii_coconut_mall.png"] },
  { cup: "🐱 Copa Felina Fortuna", icon: "static/img/mk8/cups/cup_14.png", tracks: ["Tour Circuito de Tokio", "DS Colinas Champiñón", "GBA Jardín Celeste", "Mansión Ninja"], trackIcons: ["static/img/mk8/tracks/c14_t01_tour_tokyo_blur.png", "static/img/mk8/tracks/c14_t02_ds_shroom_ridge.png", "static/img/mk8/tracks/c14_t03_gba_sky_garden.png", "static/img/mk8/tracks/c14_t04_ninja_hideaway.png"] },
  { cup: "🥕 Copa Nabo", icon: "static/img/mk8/cups/cup_15.png", tracks: ["Tour Visita a Nueva York", "SNES Circuito Mario 3", "N64 Desierto Kalimari", "DS Pinball Waluigi"], trackIcons: ["static/img/mk8/tracks/c15_t01_tour_new_york_minute.png", "static/img/mk8/tracks/c15_t02_snes_mario_circuit_3.png", "static/img/mk8/tracks/c15_t03_n64_kalimari_desert.png", "static/img/mk8/tracks/c15_t04_ds_waluigi_pinball.png"] },
  { cup: "🚁 Copa Hélice", icon: "static/img/mk8/cups/cup_16.png", tracks: ["Tour Sídney sin Pausa", "GBA Tierra Nevada", "Wii Barranco Champiñón", "Cielos Helados"], trackIcons: ["static/img/mk8/tracks/c16_t01_tour_sydney_sprint.png", "static/img/mk8/tracks/c16_t02_gba_snow_land.png", "static/img/mk8/tracks/c16_t03_wii_mushroom_gorge.png", "static/img/mk8/tracks/c16_t04_sky_high_sundae.png"] },
  { cup: "🪨 Copa Roca", icon: "static/img/mk8/cups/cup_17.png", tracks: ["Tour Ronda por Londres", "GBA Lago de Boo", "3DS Montaña Roqui-Roque", "Wii Camino Forestal"], trackIcons: ["static/img/mk8/tracks/c17_t01_tour_london_loop.png", "static/img/mk8/tracks/c17_t02_gba_boo_lake.png", "static/img/mk8/tracks/c17_t03_3ds_rock_rock_mountain.png", "static/img/mk8/tracks/c17_t04_wii_maple_treeway.png"] },
  { cup: "🌙 Copa Luna", icon: "static/img/mk8/cups/cup_18.png", tracks: ["Tour Berlín de Vértigo", "DS Jardín de Peach", "Aldea de los Regalos", "3DS Senda Arco Iris"], trackIcons: ["static/img/mk8/tracks/c18_t01_tour_berlin_byways.png", "static/img/mk8/tracks/c18_t02_ds_peach_gardens.png", "static/img/mk8/tracks/c18_t03_merry_mountain.png", "static/img/mk8/tracks/c18_t04_3ds_rainbow_road.png"] },
  { cup: "🍎 Copa Fruta", icon: "static/img/mk8/cups/cup_19.png", tracks: ["Tour Derrapes en Ámsterdam", "GBA Parque de la Ribera", "Wii Cumbre DK", "Isla de Yoshi"], trackIcons: ["static/img/mk8/tracks/c19_t01_tour_amsterdam_drift.png", "static/img/mk8/tracks/c19_t02_gba_riverside_park.png", "static/img/mk8/tracks/c19_t03_wii_dk_summit.png", "static/img/mk8/tracks/c19_t04_yoshi_s_island.png"] },
  { cup: "🪃 Copa Bumerán", icon: "static/img/mk8/cups/cup_20.png", tracks: ["Tour Atardecer en Bangkok", "DS Circuito Mario", "GCN Estadio Waluigi", "Tour Acelerón en Singapur"], trackIcons: ["static/img/mk8/tracks/c20_t01_tour_bangkok_rush.png", "static/img/mk8/tracks/c20_t02_ds_mario_circuit.png", "static/img/mk8/tracks/c20_t03_gcn_waluigi_stadium.png", "static/img/mk8/tracks/c20_t04_tour_singapore_speedway.png"] },
  { cup: "🪶 Copa Pluma", icon: "static/img/mk8/cups/cup_21.png", tracks: ["Tour Periplo Ateniense", "GCN Crucero Daisy", "Wii Circuito Luz de Luna", "Bañódromo"], trackIcons: ["static/img/mk8/tracks/c21_t01_tour_athens_dash.png", "static/img/mk8/tracks/c21_t02_gcn_daisy_cruiser.png", "static/img/mk8/tracks/c21_t03_wii_moonview_highway.png", "static/img/mk8/tracks/c21_t04_squeaky_clean_sprint.png"] },
  { cup: "🍒 Copa Cereza", icon: "static/img/mk8/cups/cup_22.png", tracks: ["Tour A Todo Gas en Los Ángeles", "GBA Reserva Natural del Poniente", "Wii Colina de Koopa", "Tour Vuelta por Vancouver"], trackIcons: ["static/img/mk8/tracks/c22_t01_tour_los_angeles_laps.png", "static/img/mk8/tracks/c22_t02_gba_sunset_wilds.png", "static/img/mk8/tracks/c22_t03_wii_koopa_cape.png", "static/img/mk8/tracks/c22_t04_tour_vancouver_velocity.png"] },
  { cup: "🌰 Copa Bellota", icon: "static/img/mk8/cups/cup_23.png", tracks: ["Tour Roma Bajo la Luna", "GCN Montaña DK", "Wii Circuito de Daisy", "Ruinas Planta Piraña"], trackIcons: ["static/img/mk8/tracks/c23_t01_tour_rome_avanti.png", "static/img/mk8/tracks/c23_t02_gcn_dk_mountain.png", "static/img/mk8/tracks/c23_t03_wii_daisy_circuit.png", "static/img/mk8/tracks/c23_t04_piranha_plant_cove.png"] },
  { cup: "💙 Copa Picos", icon: "static/img/mk8/cups/cup_24.png", tracks: ["Tour Paseo por Madrid", "3DS Glaciar de Rosalina", "SNES Castillo de Bowser 3", "Wii Senda Arco Iris"], trackIcons: ["static/img/mk8/tracks/c24_t01_tour_madrid_drive.png", "static/img/mk8/tracks/c24_t02_3ds_rosalina_s_ice_world.png", "static/img/mk8/tracks/c24_t03_snes_bowser_castle_3.png", "static/img/mk8/tracks/c24_t04_wii_rainbow_road.png"] },
  { cup: "🎈 Escenarios Batalla", icon: "static/img/mk8/cups/cup_01.png", tracks: ["Estadio de Batalla", "Cielo Azucarado", "Palacio Dragón", "Estación Lunar", "3DS Wuhu Pueblo", "GCN Mansión de Luigi", "SNES Circuito de Batalla 1", "Parque Viaducto"], trackIcons: ["static/img/mk8/tracks/c25_t01_battle_stadium.png", "static/img/mk8/tracks/c25_t02_sweet_sweet_kingdom.png", "static/img/mk8/tracks/c25_t03_dragon_palace.png", "static/img/mk8/tracks/c25_t04_lunar_colony.png", "static/img/mk8/tracks/c25_t05_3ds_wuhu_town.png", "static/img/mk8/tracks/c25_t06_gcn_luigi_s_mansion.png", "static/img/mk8/tracks/c25_t07_snes_battle_course_1.png", "static/img/mk8/tracks/c25_t08_urchin_underpass.png"] }
];

function getCharacterIconUrl(charName) {
  if (!charName) return '';
  if (MK8_CHARACTER_ICONS[charName]) return getApiUrl(MK8_CHARACTER_ICONS[charName]);
  const foundKey = Object.keys(MK8_CHARACTER_ICONS).find(k => k.toLowerCase() === String(charName).toLowerCase());
  return foundKey ? getApiUrl(MK8_CHARACTER_ICONS[foundKey]) : '';
}

function getCupIconUrl(cupName) {
  if (!cupName) return '';
  const found = MK8_CUPS_CATALOG.find(c => c.cup === cupName || c.cup.toLowerCase().includes(String(cupName).toLowerCase()));
  return (found && found.icon) ? getApiUrl(found.icon) : '';
}

function getTrackIconUrl(trackName) {
  if (!trackName) return '';
  for (const c of MK8_CUPS_CATALOG) {
    const idx = c.tracks.findIndex(t => t === trackName || t.toLowerCase() === String(trackName).toLowerCase());
    if (idx >= 0 && c.trackIcons && c.trackIcons[idx]) {
      return getApiUrl(c.trackIcons[idx]);
    }
  }
  return '';
}

function renderCharacterBadgeHtml(charName) {
  if (!charName) return '';
  const icon = getCharacterIconUrl(charName);
  if (icon) {
    return `<span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-200 text-xs font-semibold">
      <img src="${icon}" alt="${charName}" class="w-5 h-5 object-contain">
      <span>${charName}</span>
    </span>`;
  }
  return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-800 text-slate-300 text-xs">${charName}</span>`;
}

async function openChangelogModal() {
  openModal('modal-changelog');
  const bodyEl = document.getElementById('changelog-modal-body');
  if (!bodyEl) return;
  try {
    const res = await fetch(getApiUrl('/api/changelog'));
    if (!res.ok) throw new Error('Error loading changelog');
    const data = await res.json();
    const lines = (data.changelog || '').split('\n');
    const htmlLines = lines.map(line => {
      if (line.startsWith('## ')) {
        return `<h4 class="text-sm sm:text-base font-black text-indigo-400 pt-3 border-t border-slate-800 first:border-0 first:pt-0">${line.replace('## ', '🚀 ')}</h4>`;
      }
      if (line.startsWith('### ')) {
        return `<div class="text-xs font-bold uppercase tracking-wider text-amber-400 mt-2">${line.replace('### ', '')}</div>`;
      }
      if (line.startsWith('# ')) {
        return '';
      }
      if (line.trim() === '---') {
        return '';
      }
      if (line.trim().startsWith('- ')) {
        const clean = line.trim().substring(2).replace(/\*\*(.*?)\*\*/g, '<strong class="text-white">$1</strong>').replace(/`(.*?)`/g, '<code class="px-1 py-0.5 rounded bg-slate-800 text-indigo-300 text-[11px]">$1</code>');
        const indent = line.startsWith('  ') ? 'ml-4 text-slate-400' : 'text-slate-200';
        return `<div class="flex items-start gap-2 ${indent}"><span class="text-indigo-400">•</span><span>${clean}</span></div>`;
      }
      return line.trim() ? `<p class="text-slate-400 text-xs">${line}</p>` : '';
    }).join('');
    bodyEl.innerHTML = htmlLines;
  } catch (err) {
    bodyEl.innerHTML = `<div class="text-rose-400 text-xs">No se pudo cargar el registro de cambios.</div>`;
  }
}

let captureState = {
  totalRaces: 4,
  currentRaceIdx: 0,
  matchType: "",
  ruleValues: {},
  isPractice: false,
  notes: "",
  playerMetrics: {},
  isAutoCup: false,
  selectedCupTab: "🍄 Copa Champiñón",
  showTrackPicker: true,
  searchQuery: "",
  races: []
};

function isMarioKartGame(game) {
  if (!game) return false;
  const id = (game.id || '').toLowerCase();
  const name = (game.name || '').toLowerCase();
  return id.includes('mario_kart') || id.includes('mariokart') || name.includes('mario kart');
}

function getPointsForPosition(position) {
  const pos = parseInt(position, 10);
  if (!pos || pos < 1) return 0;
  if (currentGameDefaultPoints && currentGameDefaultPoints[pos - 1] !== undefined) {
    return Number(currentGameDefaultPoints[pos - 1]);
  }
  const mkFallback = [15, 12, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
  return mkFallback[pos - 1] !== undefined ? mkFallback[pos - 1] : 1;
}

function showMatchModalStep(stepName) {
  const sConfig = document.getElementById('match-step-config');
  const sCapture = document.getElementById('match-step-capture');
  const sBoardCapture = document.getElementById('match-step-board-capture');
  const sBoardFinal = document.getElementById('match-step-board-final');
  const sFinished = document.getElementById('match-step-finished');
  if (sConfig) sConfig.classList.toggle('hidden', stepName !== 'config');
  if (sCapture) sCapture.classList.toggle('hidden', stepName !== 'capture');
  if (sBoardCapture) sBoardCapture.classList.toggle('hidden', stepName !== 'board_capture');
  if (sBoardFinal) sBoardFinal.classList.toggle('hidden', stepName !== 'board_final');
  if (sFinished) sFinished.classList.toggle('hidden', stepName !== 'finished');
}

function toggleManualScoreTable(forceState = null) {
  if (forceState !== null) {
    showManualScoresInConfig = Boolean(forceState);
  } else {
    showManualScoresInConfig = !showManualScoresInConfig;
  }
  const cols = document.querySelectorAll('.manual-score-col');
  cols.forEach(c => c.classList.toggle('hidden', !showManualScoresInConfig));
  const isBoard = typeof isBoardTurnGame === 'function' && isBoardTurnGame(currentMatchGame);
  const coinsCols = document.querySelectorAll('.board-coins-col');
  coinsCols.forEach(c => c.classList.toggle('hidden', !(isBoard && showManualScoresInConfig)));
  const saveBtn = document.getElementById('btn-save-match');
  if (saveBtn && isBoard) {
    saveBtn.classList.toggle('hidden', !showManualScoresInConfig);
  }
  const btn = document.getElementById('btn-toggle-manual-scores');
  if (btn) {
    btn.textContent = showManualScoresInConfig
      ? 'Ocultar Puntaje Manual (Usar Modo Captura)'
      : 'Mostrar / Editar Puntaje Final Directo';
  }
}

function autoRankMarioKartScores() {
  if (!isMarioKartGame(currentMatchGame)) return;

  const playerScores = [];
  currentSelectedPlayerIds.forEach(playerId => {
    const scoreInp = document.querySelector(`[name="score_${playerId}"]`);
    const scoreVal = scoreInp ? parseFloat(scoreInp.value) : 0;
    playerScores.push({
      playerId,
      score: isNaN(scoreVal) ? 0 : scoreVal
    });
  });

  playerScores.sort((a, b) => b.score - a.score);

  playerScores.forEach((item, idx) => {
    const rankInp = document.querySelector(`[name="rank_${item.playerId}"]`);
    if (rankInp) {
      rankInp.value = idx + 1;
    }
  });
}

function autoRankBoardScores() {
  if (typeof isBoardTurnGame !== 'function' || !isBoardTurnGame(currentMatchGame)) return;

  const playerScores = [];
  currentSelectedPlayerIds.forEach(playerId => {
    const starsInp = document.querySelector(`[name="score_${playerId}"]`);
    const coinsInp = document.querySelector(`[name="coins_${playerId}"]`);
    const starsVal = starsInp ? (parseInt(starsInp.value, 10) || 0) : 0;
    const coinsVal = coinsInp ? (parseInt(coinsInp.value, 10) || 0) : 0;
    playerScores.push({ playerId, stars: starsVal, coins: coinsVal });
  });

  playerScores.sort((a, b) => (b.stars - a.stars) || (b.coins - a.coins));

  playerScores.forEach((item, idx) => {
    const rankInp = document.querySelector(`[name="rank_${item.playerId}"]`);
    if (rankInp) {
      rankInp.value = idx + 1;
    }
  });
}

function toggleMatchPlayer(playerId, isChecked) {
  if (isChecked) {
    currentSelectedPlayerIds.add(playerId);
  } else {
    currentSelectedPlayerIds.delete(playerId);
  }
  updateMatchParticipantsUI();
}

function toggleAllMatchParticipants(selectAll) {
  if (!currentRecordingSession) return;
  if (selectAll) {
    currentRecordingSession.players.forEach(p => currentSelectedPlayerIds.add(p.id));
  } else {
    currentSelectedPlayerIds.clear();
  }
  const checkboxes = document.querySelectorAll('input[name="match_participant_check"]');
  checkboxes.forEach(cb => { cb.checked = selectAll; });
  updateMatchParticipantsUI();
}

function updateMatchParticipantsUI(existingScoresMap = null) {
  if (!currentRecordingSession) return;

  // Preserve current character selection before re-rendering
  const preservedMetrics = {};
  currentRecordingSession.players.forEach(p => {
    const mEl = document.querySelector(`[name="metric_${p.id}"]`);
    if (mEl && mEl.value) preservedMetrics[p.id] = mEl.value;
  });

  const countBadge = document.getElementById('match-participants-count');
  if (countBadge) {
    const total = currentRecordingSession.players.length;
    const selected = currentSelectedPlayerIds.size;
    countBadge.textContent = `${selected} de ${total} jugadores`;
  }

  const scoresBody = document.getElementById('match-players-scores-body');
  if (!scoresBody) return;

  const isMK = isMarioKartGame(currentMatchGame);
  const isBoard = typeof isBoardTurnGame === 'function' && isBoardTurnGame(currentMatchGame);

  const scoreTh = document.getElementById('match-score-col-th');
  if (scoreTh) {
    scoreTh.textContent = isBoard ? '⭐ Estrellas' : 'Puntos';
  }
  document.querySelectorAll('.board-coins-col').forEach(c => {
    c.classList.toggle('hidden', !(isBoard && showManualScoresInConfig));
  });

  const autoRankBanner = document.getElementById('mk-auto-rank-banner');
  if (autoRankBanner) {
    autoRankBanner.classList.toggle('hidden', !(isMK || isBoard) || !showManualScoresInConfig);
    if (isBoard) {
      autoRankBanner.innerHTML = `<span>⭐</span> Auto-ranking (Estrellas · Monedas)`;
    } else if (isMK) {
      autoRankBanner.innerHTML = `<span>🏎️</span> Auto-ranking`;
    }
  }

  const selectedPlayers = currentRecordingSession.players.filter(p => currentSelectedPlayerIds.has(p.id));

  if (selectedPlayers.length === 0) {
    scoresBody.innerHTML = `<tr><td colspan="4" class="text-center py-6 text-amber-400 font-medium text-xs">⚠️ Selecciona arriba los jugadores que participan en esta partida.</td></tr>`;
    return;
  }

  const hiddenClass = showManualScoresInConfig ? '' : 'hidden';

  // Auto-detect last used character per player in this session for instant default selection
  const lastCharacterByPlayer = {};
  if (currentRecordingSession && Array.isArray(currentRecordingSession.matches)) {
    currentRecordingSession.matches.forEach(m => {
      (m.scores || []).forEach(sc => {
        if (sc.metrics && sc.metrics.character) {
          lastCharacterByPlayer[sc.player_id] = sc.metrics.character;
        }
      });
    });
  }

  scoresBody.innerHTML = selectedPlayers.map((p, idx) => {
    let rankVal = idx + 1;
    let scoreVal = isBoard ? 0 : (currentGameDefaultPoints[idx] !== undefined ? currentGameDefaultPoints[idx] : 0);
    let coinsVal = 0;
    let metricVal = preservedMetrics[p.id] || lastCharacterByPlayer[p.id] || '';

    if (existingScoresMap && existingScoresMap[p.id]) {
      rankVal = existingScoresMap[p.id].rank_position;
      scoreVal = isBoard
        ? (existingScoresMap[p.id].metrics?.stars ?? existingScoresMap[p.id].score ?? 0)
        : existingScoresMap[p.id].score;
      coinsVal = existingScoresMap[p.id].metrics?.coins ?? 0;
      metricVal = existingScoresMap[p.id].metrics?.character || existingScoresMap[p.id].metrics?.kart || metricVal;
    }

    let metricInput = `<input type="text" name="metric_${p.id}" value="${metricVal}" placeholder="ej. Mario / Yoshi" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white">`;

    if (currentGameMetricsDef && currentGameMetricsDef.type === 'select' && currentGameMetricsDef.options) {
      const defaultFallbackChar = currentGameMetricsDef.options[idx % currentGameMetricsDef.options.length] || currentGameMetricsDef.options[0];
      const activeCharVal = metricVal || defaultFallbackChar;
      const charIconUrl = getCharacterIconUrl(activeCharVal);

      metricInput = `
        <div>
          <input type="hidden" name="metric_${p.id}" value="${activeCharVal}">
          <button type="button" onclick="openCharacterSelectorModal(${p.id})" class="w-full sm:w-auto min-w-[180px] px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-indigo-600/20 border border-slate-700 hover:border-indigo-500/50 flex items-center justify-between gap-2.5 transition cursor-pointer group">
            <div class="flex items-center gap-2 min-w-0">
              <img id="char-preview-img-${p.id}" src="${charIconUrl || ''}" alt="${activeCharVal}" class="w-7 h-7 object-contain flex-shrink-0 ${charIconUrl ? '' : 'hidden'}">
              <span id="char-preview-label-${p.id}" class="text-xs font-black text-white group-hover:text-indigo-200 truncate">${activeCharVal}</span>
            </div>
            <span class="text-[10px] font-bold text-indigo-400 group-hover:text-indigo-300 bg-indigo-500/10 px-2 py-0.5 rounded-lg border border-indigo-500/20 whitespace-nowrap">🎭 Cambiar</span>
          </button>
        </div>
      `;
    }

    const rankInputHtml = (isMK || isBoard)
      ? `<input type="number" name="rank_${p.id}" value="${rankVal}" readonly class="w-full text-center bg-slate-900/90 border border-indigo-500/30 rounded-lg px-2 py-1 text-xs text-indigo-300 font-black cursor-default select-none focus:outline-none">`
      : `<input type="number" name="rank_${p.id}" value="${rankVal}" min="1" max="100" class="w-full text-center bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white font-bold">`;

    const scoreInputHtml = isMK
      ? `<input type="number" name="score_${p.id}" value="${scoreVal}" step="any" oninput="autoRankMarioKartScores()" class="w-full text-center bg-slate-900 border border-slate-700 focus:border-indigo-500 rounded-lg px-2 py-1 text-xs text-amber-400 font-black">`
      : (isBoard
        ? `<input type="number" name="score_${p.id}" value="${scoreVal}" min="0" step="1" oninput="autoRankBoardScores()" class="w-full text-center bg-slate-900 border border-slate-700 focus:border-amber-500 rounded-lg px-2 py-1 text-xs text-yellow-300 font-black">`
        : `<input type="number" name="score_${p.id}" value="${scoreVal}" step="any" class="w-full text-center bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-amber-400 font-black">`);

    const coinsInputHtml = `<input type="number" name="coins_${p.id}" value="${coinsVal}" min="0" step="1" oninput="autoRankBoardScores()" class="w-full text-center bg-slate-900 border border-slate-700 focus:border-amber-500 rounded-lg px-2 py-1 text-xs text-amber-200 font-bold">`;

    return `
      <tr class="hover:bg-slate-800/20">
        <td class="py-2.5 px-3">
          <div class="flex items-center gap-2">
            <span class="w-2.5 h-2.5 rounded-full flex-shrink-0" style="background-color: ${p.color_hex}"></span>
            <span class="font-bold text-white text-xs sm:text-sm">${p.nickname || p.name}</span>
          </div>
        </td>
        <td class="py-2.5 px-2 manual-score-col ${hiddenClass}">
          ${rankInputHtml}
        </td>
        <td class="py-2.5 px-2 manual-score-col ${hiddenClass}">
          ${scoreInputHtml}
        </td>
        <td class="py-2.5 px-2 board-coins-col ${(isBoard && showManualScoresInConfig) ? '' : 'hidden'}">
          ${coinsInputHtml}
        </td>
        <td class="py-2 px-2.5">
          ${metricInput}
        </td>
      </tr>
    `;
  }).join('');

  if (isMK && showManualScoresInConfig) {
    autoRankMarioKartScores();
  }
  if (isBoard && showManualScoresInConfig) {
    autoRankBoardScores();
  }
  if (typeof renderBoardTurnOrderConfig === 'function') {
    renderBoardTurnOrderConfig();
  }
  if (typeof renderMatchBoardEventsConfig === 'function') {
    renderMatchBoardEventsConfig();
  }
}

let activeCharModalPlayerId = null;

function openCharacterSelectorModal(playerId) {
  activeCharModalPlayerId = playerId;
  const player = (currentRecordingSession?.players || []).find(p => p.id === playerId);
  const hiddenInp = document.querySelector(`[name="metric_${playerId}"]`);
  const curChar = hiddenInp ? hiddenInp.value : '';

  const titleEl = document.getElementById('char-selector-modal-title');
  const subEl = document.getElementById('char-selector-modal-subtitle');
  if (titleEl && player) {
    titleEl.textContent = `Personaje de ${player.nickname || player.name}`;
  }
  if (subEl) {
    subEl.textContent = 'Toca cualquier icono para seleccionarlo al instante.';
  }

  const gridEl = document.getElementById('char-selector-modal-grid');
  if (gridEl && currentGameMetricsDef && currentGameMetricsDef.options) {
    gridEl.innerHTML = currentGameMetricsDef.options.map(o => {
      const ic = getCharacterIconUrl(o);
      const isSelected = o === curChar;
      const btnCls = isSelected
        ? 'bg-indigo-600/35 border-amber-400 ring-2 ring-amber-400/70 text-white font-black shadow-lg scale-105'
        : 'bg-slate-950/90 hover:bg-slate-800 border-slate-800 text-slate-200 hover:border-indigo-500/50';
      return `
        <button type="button" onclick="pickPlayerCharacterFromIcon(${playerId}, '${o.replace(/'/g, "\\'")}')" class="p-2 rounded-2xl border flex flex-col items-center justify-center gap-1 transition cursor-pointer ${btnCls}">
          ${ic ? `<img src="${ic}" alt="${o}" class="w-10 h-10 object-contain pointer-events-none">` : `<span class="text-xl">🏎️</span>`}
          <span class="text-[10px] leading-tight truncate w-full text-center pointer-events-none">${o}</span>
        </button>
      `;
    }).join('');
  }

  openModal('modal-character-selector');
}

function onPlayerCharacterSelectChange(playerId, newCharName) {
  const img = document.getElementById(`char-preview-img-${playerId}`);
  const lbl = document.getElementById(`char-preview-label-${playerId}`);
  const url = getCharacterIconUrl(newCharName);
  if (lbl) lbl.textContent = newCharName;
  if (img) {
    const resolvedUrl = url || (typeof getBoardCharacterIconUrl === 'function' ? getBoardCharacterIconUrl(newCharName) : null);
    if (resolvedUrl) {
      img.src = resolvedUrl;
      img.alt = newCharName;
      img.classList.remove('hidden');
    } else {
      img.classList.add('hidden');
    }
  }
  if (typeof renderBoardTurnOrderConfig === 'function') {
    renderBoardTurnOrderConfig();
  }
}

function pickPlayerCharacterFromIcon(playerId, charName) {
  const hiddenInp = document.querySelector(`[name="metric_${playerId}"]`);
  if (hiddenInp) {
    hiddenInp.value = charName;
  }
  onPlayerCharacterSelectChange(playerId, charName);
  closeModal('modal-character-selector');
}

function collectCurrentRuleValuesFromDOM() {
  const ruleInputs = document.querySelectorAll('[name^="rule_"]');
  ruleInputs.forEach(inp => {
    const key = inp.name.replace('rule_', '');
    currentRuleDraftValues[key] = inp.value;
  });
}

function onMatchTypeChange() {
  collectCurrentRuleValuesFromDOM();
  const matchTypeSelect = document.getElementById('match-type-select');
  const selectedMatchType = matchTypeSelect ? matchTypeSelect.value : '';

  // Smart defaults when switching match types in Mario Kart
  if (selectedMatchType.includes('Grand Prix')) {
    currentRuleDraftValues['pistas'] = 'Copa Definida';
    currentRuleDraftValues['carreras'] = '4 carreras';
  } else if (selectedMatchType.includes('Individual')) {
    currentRuleDraftValues['carreras'] = '1 carrera';
    if (currentRuleDraftValues['pistas'] === 'Copa Definida') {
      currentRuleDraftValues['pistas'] = 'Aleatorio';
    }
  } else if (selectedMatchType.includes('Patrulla Piraña')) {
    currentRuleDraftValues['equipos'] = 'Por equipos';
  }

  renderDynamicGameRules();
}

function onDynamicRuleChange(inputName, newValue) {
  const key = inputName.replace('rule_', '');
  currentRuleDraftValues[key] = newValue;

  if (key === 'pistas') {
    if (newValue === 'Copa Definida') {
      currentRuleDraftValues['carreras'] = '4 carreras';
    }
    renderDynamicGameRules();
  }
}

function renderDynamicGameRules(overrideValues = null) {
  if (overrideValues) {
    currentRuleDraftValues = { ...currentRuleDraftValues, ...overrideValues };
  } else {
    collectCurrentRuleValuesFromDOM();
  }

  const rulesGrid = document.getElementById('match-dynamic-rules-grid');
  const rulesSection = document.getElementById('match-game-rules-section');
  const badgeEl = document.getElementById('match-rules-mode-badge');
  const matchTypeSelect = document.getElementById('match-type-select');
  const selectedMatchType = matchTypeSelect ? matchTypeSelect.value : '';

  if (!currentMatchGame || !currentMatchGame.rule_settings || currentMatchGame.rule_settings.length === 0) {
    if (rulesSection) rulesSection.classList.add('hidden');
    if (rulesGrid) rulesGrid.innerHTML = '';
    return;
  }

  // Update informative mode badge
  if (badgeEl) {
    if (selectedMatchType.includes('Grand Prix')) {
      badgeEl.textContent = '🏆 Copa Definida (4 Carreras Automáticas)';
    } else if (selectedMatchType.includes('Individual')) {
      badgeEl.textContent = '🏎️ Carrera Única (1 Carrera)';
    } else if (selectedMatchType.includes('Batalla') || selectedMatchType.includes('Patrulla')) {
      badgeEl.textContent = '🎈 Modo Batalla por Rondas';
    } else {
      badgeEl.textContent = `🎛️ Parámetros: ${selectedMatchType}`;
    }
  }

  // Filter rules applicable to selectedMatchType and depends_on conditions
  const visibleRules = currentMatchGame.rule_settings.filter(r => {
    if (Array.isArray(r.match_types) && r.match_types.length > 0) {
      if (!r.match_types.includes(selectedMatchType)) {
        return false;
      }
    }
    if (r.depends_on) {
      const alwaysFor = r.depends_on.always_for_match_types || [];
      if (alwaysFor.includes(selectedMatchType)) {
        return true;
      }
      const depField = r.depends_on.field;
      const depRuleDef = currentMatchGame.rule_settings.find(x => x.id === depField);
      const currentDepVal = currentRuleDraftValues[depField] !== undefined
        ? currentRuleDraftValues[depField]
        : (depRuleDef ? depRuleDef.default : '');
      const allowedVals = r.depends_on.values || [];
      if (!allowedVals.includes(currentDepVal)) {
        return false;
      }
    }
    // Hide 'carreras' selector if 'pistas' is 'Copa Definida' (since a Cup is always 4 races)
    if (r.id === 'carreras' && currentRuleDraftValues['pistas'] === 'Copa Definida') {
      return false;
    }
    return true;
  });

  if (visibleRules.length === 0) {
    rulesSection.classList.add('hidden');
    rulesGrid.innerHTML = '';
    return;
  }

  rulesSection.classList.remove('hidden');
  rulesGrid.innerHTML = visibleRules.map(r => {
    const curVal = currentRuleDraftValues[r.id] !== undefined ? currentRuleDraftValues[r.id] : (r.default || '');
    currentRuleDraftValues[r.id] = curVal;

    if (r.type === 'string' || !Array.isArray(r.options)) {
      return `
        <div>
          <label class="block text-slate-400 font-semibold mb-1">${r.name}</label>
          <input type="text" name="rule_${r.id}" value="${curVal}" oninput="onDynamicRuleChange(this.name, this.value)" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:ring-1 focus:ring-indigo-500">
        </div>
      `;
    }

    if (r.id === 'copa') {
      const cIcon = getCupIconUrl(curVal);
      return `
        <div>
          <label class="block text-slate-400 font-semibold mb-1">${r.name}</label>
          <input type="hidden" name="rule_${r.id}" value="${curVal}">
          <button type="button" onclick="openTrackSelectorModal('config_cup')" class="w-full bg-slate-900 hover:bg-indigo-600/20 border border-slate-700 hover:border-indigo-500/50 rounded-lg px-2.5 py-1.5 text-xs text-white flex items-center justify-between gap-2 transition cursor-pointer">
            <div class="flex items-center gap-2 truncate">
              ${cIcon ? `<img src="${cIcon}" class="w-5 h-5 object-contain flex-shrink-0">` : ''}
              <span class="font-bold truncate">${curVal}</span>
            </div>
            <span class="text-[10px] font-bold text-indigo-400 bg-indigo-500/10 px-2 py-0.5 rounded border border-indigo-500/20 whitespace-nowrap">🗺️ Ver Copas</span>
          </button>
        </div>
      `;
    }

    const optionsHtml = (r.options || []).map(opt => `
      <option value="${opt}" ${opt === curVal ? 'selected' : ''}>${opt}</option>
    `).join('');

    return `
      <div>
        <label class="block text-slate-400 font-semibold mb-1">${r.name}</label>
        <select name="rule_${r.id}" onchange="onDynamicRuleChange(this.name, this.value)" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:ring-1 focus:ring-indigo-500">
          ${optionsHtml}
        </select>
      </div>
    `;
  }).join('');
}

async function prepareMatchModalBase(session, initialMatchType = null, initialRules = null) {
  currentRecordingSession = session;

  const gameRes = await fetch(getApiUrl(`/api/games/${session.game_id}`));
  const game = await gameRes.json();
  currentMatchGame = game;

  currentGameDefaultPoints = game.default_points_system || [15, 12, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
  currentGameMetricsDef = (game.player_metrics || []).find(m => m.id === 'character') || game.player_metrics?.[0];

  const extraTh = document.getElementById('match-extra-metric-th');
  if (extraTh) extraTh.textContent = currentGameMetricsDef ? currentGameMetricsDef.name : 'Detalle';

  // Reset rule drafts to game defaults
  currentRuleDraftValues = {};
  (game.rule_settings || []).forEach(r => {
    if (r.default !== undefined) currentRuleDraftValues[r.id] = r.default;
  });
  if (initialRules) {
    currentRuleDraftValues = { ...currentRuleDraftValues, ...initialRules };
  }

  // Match types dropdown
  const matchTypeSelect = document.getElementById('match-type-select');
  matchTypeSelect.innerHTML = (game.match_types || ['Partida Regular']).map(mt => `<option value="${mt}">${mt}</option>`).join('');
  if (initialMatchType && (game.match_types || []).includes(initialMatchType)) {
    matchTypeSelect.value = initialMatchType;
  }

  renderDynamicGameRules(initialRules);
  showMatchModalStep('config');

  const captureBtn = document.getElementById('btn-start-capture-mode');
  const boardTurnsBtn = document.getElementById('btn-start-board-turns');
  const saveBtn = document.getElementById('btn-save-match');
  const isBoard = typeof isBoardTurnGame === 'function' && isBoardTurnGame(game);
  if (boardTurnsBtn) {
    boardTurnsBtn.classList.toggle('hidden', !isBoard);
  }
  if (captureBtn) {
    captureBtn.className = 'px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-emerald-600 hover:from-indigo-500 hover:to-emerald-500 text-white text-xs sm:text-sm font-bold shadow-lg shadow-indigo-600/30 flex items-center justify-center gap-2 transition';
    captureBtn.classList.remove('hidden');
    if (isBoard) {
      captureBtn.innerHTML = `<span>🏁</span> Capturar Marcador Final →`;
    } else if (isMarioKartGame(game) || game.game_mode === 'racing') {
      captureBtn.innerHTML = `<span>🎮</span> Iniciar Modo Captura (Carrera por Carrera) →`;
    } else {
      captureBtn.innerHTML = `<span>🎮</span> Iniciar Modo Captura →`;
    }
  }
  if (saveBtn) {
    saveBtn.className = 'px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-xs font-semibold transition';
    saveBtn.classList.toggle('hidden', isBoard && !showManualScoresInConfig);
  }

  return game;
}

async function openRecordMatchModal(sessionId) {
  try {
    const res = await fetch(getApiUrl(`/api/sessions/${sessionId}`));
    if (!res.ok) return;
    const session = await res.json();

    currentEditingMatchId = null;
    const game = await prepareMatchModalBase(session);
    const isBoard = typeof isBoardTurnGame === 'function' && isBoardTurnGame(game);

    document.getElementById('match-modal-title').innerHTML = `<span>🏁</span> Registrar Partida #${session.matches.length + 1}`;
    document.getElementById('match-modal-subtitle').textContent = `Juego: ${game.name} · ${session.title}`;
    document.getElementById('btn-save-match').textContent = isBoard ? '💾 Guardar Marcador Final' : '💾 Guardar Puntaje Manual';

    // Step 1 is always configuration; hide manual score columns by default
    toggleManualScoreTable(false);
    window._boardFinalDraftScores = {};

    // Show/hide active draft banner in config step
    const draftBanner = document.getElementById('match-config-draft-banner');
    const draftSummary = document.getElementById('match-config-draft-summary');
    const activeDraft = session.active_draft || getLocalActiveDraft(session.id);
    if (draftBanner) {
      if (activeDraft) {
        const ds = activeDraft.draft_state || {};
        const isBoardDraft = activeDraft.game_mode === 'board_turn';
        const progressText = isBoardDraft
          ? `Turno ${(ds.currentTurnIdx || 0) + 1} de ${ds.totalTurns || (ds.turns ? ds.turns.length : '?')}`
          : `Carrera ${(ds.currentRaceIdx || 0) + 1} de ${ds.totalRaces || (ds.races ? ds.races.length : '?')}`;
        if (draftSummary) {
          draftSummary.textContent = `${activeDraft.match_type || 'Partida'} · ${progressText} · ${(activeDraft.selected_player_ids || []).length} jugadores`;
        }
        draftBanner.classList.remove('hidden');
      } else {
        draftBanner.classList.add('hidden');
      }
    }

    // Default participants: if >4 players in session and there is a previous match, default to last match's players
    const hasPrevMatches = Array.isArray(session.matches) && session.matches.length > 0;
    const lastMatchBtn = document.getElementById('btn-match-last-players');
    const lastMatchSep = document.getElementById('btn-match-last-players-sep');
    if (lastMatchBtn) lastMatchBtn.classList.toggle('hidden', !hasPrevMatches);
    if (lastMatchSep) lastMatchSep.classList.toggle('hidden', !hasPrevMatches);

    if (session.players.length > 4 && hasPrevMatches) {
      const lastMatch = session.matches[session.matches.length - 1];
      const lastIds = (lastMatch.scores || []).map(sc => sc.player_id).filter(id => session.players.some(p => p.id === id));
      currentSelectedPlayerIds = new Set(lastIds.length > 0 ? lastIds : session.players.map(p => p.id));
    } else {
      currentSelectedPlayerIds = new Set(session.players.map(p => p.id));
    }

    const selectorGrid = document.getElementById('match-participants-selector-grid');
    if (selectorGrid) {
      selectorGrid.innerHTML = session.players.map(p => {
        const isChecked = currentSelectedPlayerIds.has(p.id) ? 'checked' : '';
        return `
        <label class="flex items-center gap-1.5 p-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-indigo-500/50 cursor-pointer transition">
          <input type="checkbox" name="match_participant_check" value="${p.id}" ${isChecked} onchange="toggleMatchPlayer(${p.id}, this.checked)" class="rounded border-slate-700 bg-slate-800 text-indigo-600 focus:ring-0">
          <span class="w-2 h-2 rounded-full flex-shrink-0" style="background-color: ${p.color_hex}"></span>
          <span class="text-xs text-white font-medium truncate">${p.nickname || p.name}</span>
        </label>
      `;
      }).join('');
    }

    document.getElementById('match-is-practice').checked = false;
    document.getElementById('match-notes').value = '';

    if (typeof initMatchBoardEventsDraft === 'function') {
      initMatchBoardEventsDraft([]);
    }

    updateMatchParticipantsUI();
    openModal('modal-match');
  } catch (err) {
    console.error('Error opening match modal:', err);
  }
}

async function openEditMatchModal(matchId) {
  if (!currentRecordingSession) return;
  const match = currentRecordingSession.matches.find(m => m.id === matchId);
  if (!match) return;

  try {
    currentEditingMatchId = matchId;
    const game = await prepareMatchModalBase(currentRecordingSession, match.match_type, match.rule_values || {});
    const isBoard = typeof isBoardTurnGame === 'function' && isBoardTurnGame(game);

    document.getElementById('match-modal-title').innerHTML = `<span>✏️</span> Editar Partida #${match.match_number}`;
    document.getElementById('match-modal-subtitle').textContent = `Modificando resultados de Partida #${match.match_number} (${match.match_type})`;
    document.getElementById('btn-save-match').textContent = isBoard ? '💾 Actualizar Marcador Final' : '💾 Actualizar Puntaje Manual';

    // Show manual score columns when editing so they can edit either manually or via Capture Mode
    toggleManualScoreTable(true);

    document.getElementById('match-is-practice').checked = Boolean(match.is_practice);
    document.getElementById('match-notes').value = match.notes || '';

    const matchPlayerIds = new Set(match.scores.map(s => s.player_id));
    currentSelectedPlayerIds = matchPlayerIds;

    const selectorGrid = document.getElementById('match-participants-selector-grid');
    if (selectorGrid) {
      selectorGrid.innerHTML = currentRecordingSession.players.map(p => {
        const checked = matchPlayerIds.has(p.id) ? 'checked' : '';
        return `
          <label class="flex items-center gap-1.5 p-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-indigo-500/50 cursor-pointer transition">
            <input type="checkbox" name="match_participant_check" value="${p.id}" ${checked} onchange="toggleMatchPlayer(${p.id}, this.checked)" class="rounded border-slate-700 bg-slate-800 text-indigo-600 focus:ring-0">
            <span class="w-2 h-2 rounded-full flex-shrink-0" style="background-color: ${p.color_hex}"></span>
            <span class="text-xs text-white font-medium truncate">${p.nickname || p.name}</span>
          </label>
        `;
      }).join('');
    }

    const existingScoresMap = {};
    window._boardFinalDraftScores = {};
    match.scores.forEach(sc => {
      existingScoresMap[sc.player_id] = sc;
      window._boardFinalDraftScores[sc.player_id] = {
        stars: sc.metrics?.stars ?? sc.score ?? 0,
        coins: sc.metrics?.coins ?? 0,
      };
    });

    if (typeof initMatchBoardEventsDraft === 'function') {
      initMatchBoardEventsDraft(match.board_events || match.rule_values?.board_events || []);
    }

    updateMatchParticipantsUI(existingScoresMap);
    openModal('modal-match');
  } catch (err) {
    console.error('Error opening edit match modal:', err);
  }
}

// -----------------------------------------------------------------------------
// MODO CAPTURA RÁPIDA (CARRERA POR CARRERA)
// -----------------------------------------------------------------------------
function computeAutoTracksForConfig(matchType, ruleValues, totalRaces) {
  const mtLower = (matchType || '').toLowerCase();
  const isBattle = mtLower.includes('batalla') || mtLower.includes('patrulla');
  const pistasMode = ruleValues.pistas || (mtLower.includes('grand prix') ? 'Copa Definida' : 'Aleatorio');
  const chosenCupName = ruleValues.copa || '🍄 Copa Champiñón';

  if (isBattle) {
    if (ruleValues.escenarios === 'En orden') {
      const battleCup = MK8_CUPS_CATALOG.find(c => c.cup.includes('Batalla')) || MK8_CUPS_CATALOG[MK8_CUPS_CATALOG.length - 1];
      const tracks = [];
      for (let i = 0; i < totalRaces; i++) {
        tracks.push({
          cup_name: battleCup.cup,
          track_name: battleCup.tracks[i % battleCup.tracks.length],
          auto: true
        });
      }
      return tracks;
    }
    return [];
  }

  if (mtLower.includes('grand prix') || pistasMode === 'Copa Definida') {
    const cupObj = MK8_CUPS_CATALOG.find(c => c.cup === chosenCupName) || MK8_CUPS_CATALOG[0];
    return cupObj.tracks.slice(0, totalRaces).map(t => ({
      cup_name: cupObj.cup,
      track_name: t,
      auto: true
    }));
  }

  if (pistasMode === 'En orden') {
    const raceCups = MK8_CUPS_CATALOG.filter(c => !c.cup.includes('Batalla'));
    let startCupIdx = raceCups.findIndex(c => c.cup === chosenCupName);
    if (startCupIdx < 0) startCupIdx = 0;

    const orderedAll = [];
    for (let cOffset = 0; cOffset < raceCups.length; cOffset++) {
      const cupObj = raceCups[(startCupIdx + cOffset) % raceCups.length];
      cupObj.tracks.forEach(t => {
        orderedAll.push({ cup_name: cupObj.cup, track_name: t, auto: true });
      });
    }
    const result = [];
    for (let i = 0; i < totalRaces; i++) {
      result.push(orderedAll[i % orderedAll.length]);
    }
    return result;
  }

  return [];
}

function startCaptureMode() {
  if (!currentRecordingSession) return;
  if (typeof isBoardTurnGame === 'function' && isBoardTurnGame(currentMatchGame) && typeof startBoardFinalCapture === 'function') {
    startBoardFinalCapture();
    return;
  }
  if (currentSelectedPlayerIds.size === 0) {
    showToast('Selecciona al menos un jugador participante antes de iniciar la captura', 'error');
    return;
  }

  collectCurrentRuleValuesFromDOM();
  const matchType = document.getElementById('match-type-select').value;
  const isPractice = document.getElementById('match-is-practice').checked;
  const notes = document.getElementById('match-notes').value;

  const ruleValues = {};
  const ruleInputs = document.querySelectorAll('[name^="rule_"]');
  ruleInputs.forEach(inp => {
    const key = inp.name.replace('rule_', '');
    ruleValues[key] = inp.value;
  });

  // Collect selected player metrics (character / kart)
  const playerMetrics = {};
  currentSelectedPlayerIds.forEach(pid => {
    const metricInp = document.querySelector(`[name="metric_${pid}"]`);
    if (metricInp && metricInp.value) {
      playerMetrics[pid] = { character: metricInp.value };
    } else {
      playerMetrics[pid] = {};
    }
  });

  // Determine number of races
  let totalRaces = 4;
  const mtLower = matchType.toLowerCase();
  if (mtLower.includes('individual')) {
    totalRaces = 1;
  } else if (mtLower.includes('grand prix') || ruleValues.pistas === 'Copa Definida') {
    totalRaces = 4;
  } else {
    const rawCarreras = ruleValues.carreras || ruleValues.rondas_batalla || '4 carreras';
    const m = String(rawCarreras).match(/\d+/);
    totalRaces = m ? parseInt(m[0], 10) : 4;
  }

  const autoTracks = computeAutoTracksForConfig(matchType, ruleValues, totalRaces);
  const isAutoCup = autoTracks.length > 0;

  // Check if editing a match that already has recorded races
  let existingRaces = [];
  if (currentEditingMatchId && currentRecordingSession) {
    const existingMatch = currentRecordingSession.matches.find(m => m.id === currentEditingMatchId);
    if (existingMatch && Array.isArray(existingMatch.races) && existingMatch.races.length > 0) {
      existingRaces = existingMatch.races;
    }
  }

  const races = [];
  for (let i = 0; i < totalRaces; i++) {
    const ex = existingRaces[i];
    const autoT = autoTracks[i];
    const positions = {};
    if (ex && Array.isArray(ex.scores)) {
      ex.scores.forEach(rs => {
        positions[rs.player_id] = rs.position;
      });
    }
    races.push({
      race_number: i + 1,
      cup_name: ex ? (ex.cup_name || '') : (autoT ? autoT.cup_name : ''),
      track_name: ex ? (ex.track_name || '') : (autoT ? autoT.track_name : ''),
      class_mode: ruleValues.clase || '150cc',
      positions
    });
  }

  const initialCup = (autoTracks[0] && autoTracks[0].cup_name) || ruleValues.copa || MK8_CUPS_CATALOG[0].cup;

  captureState = {
    totalRaces,
    currentRaceIdx: 0,
    matchType,
    ruleValues,
    isPractice,
    notes,
    playerMetrics,
    isAutoCup,
    selectedCupTab: initialCup,
    showTrackPicker: !isAutoCup,
    searchQuery: '',
    races
  };

  showMatchModalStep('capture');
  renderCaptureRaceStep();
  scheduleActiveMatchDraftSave(true);
}

function selectLastMatchParticipants() {
  if (!currentRecordingSession || !Array.isArray(currentRecordingSession.matches) || currentRecordingSession.matches.length === 0) return;
  const lastMatch = currentRecordingSession.matches[currentRecordingSession.matches.length - 1];
  const validIds = new Set((lastMatch.scores || []).map(sc => sc.player_id));
  currentSelectedPlayerIds = new Set(
    currentRecordingSession.players.filter(p => validIds.has(p.id)).map(p => p.id)
  );
  if (currentSelectedPlayerIds.size === 0) {
    currentRecordingSession.players.forEach(p => currentSelectedPlayerIds.add(p.id));
  }
  const checkboxes = document.querySelectorAll('input[name="match_participant_check"]');
  checkboxes.forEach(cb => { cb.checked = currentSelectedPlayerIds.has(parseInt(cb.value, 10)); });
  updateMatchParticipantsUI();
}

function returnToMatchConfig() {
  showMatchModalStep('config');
}

function isRaceCompleted(raceObj) {
  if (!raceObj) return false;
  for (const pid of currentSelectedPlayerIds) {
    if (!raceObj.positions[pid]) return false;
  }
  return currentSelectedPlayerIds.size > 0;
}

function jumpToCaptureRace(idx) {
  if (idx < 0 || idx >= captureState.totalRaces) return;
  captureState.currentRaceIdx = idx;
  captureState.showTrackPicker = !captureState.isAutoCup && !captureState.races[idx].track_name;
  renderCaptureRaceStep();
  scheduleActiveMatchDraftSave(false);
}

let trackSelectorModalMode = 'race'; // 'race' | 'config_cup'

function openTrackSelectorModal(mode = 'race') {
  trackSelectorModalMode = mode;
  const searchInp = document.getElementById('track-selector-search-input');
  if (searchInp) searchInp.value = '';

  const titleEl = document.getElementById('track-selector-modal-title');
  const subEl = document.getElementById('track-selector-modal-subtitle');
  if (mode === 'config_cup') {
    if (titleEl) titleEl.textContent = 'Seleccionar Copa (Catálogo Visual de Copas y Pistas)';
    if (subEl) subEl.textContent = 'Toca cualquier copa o cualquiera de sus 4 pistas para seleccionar toda la copa.';
  } else {
    const rNum = (captureState.currentRaceIdx || 0) + 1;
    if (titleEl) titleEl.textContent = `Seleccionar Pista para la Carrera #${rNum}`;
    if (subEl) subEl.textContent = 'Todas las 96 pistas agrupadas por copa. Toca una pista para elegirla, o carga las 4 pistas de una copa.';
  }

  renderFullTrackSelectorBody('');
  openModal('modal-track-selector');
}

function scrollToCupInSelector(cupAnchorId) {
  const el = document.getElementById(cupAnchorId);
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function renderFullTrackSelectorBody(filterQuery = '') {
  const q = normalizeSearchText(filterQuery);
  const jumpStrip = document.getElementById('track-selector-cup-jump-strip');
  const bodyEl = document.getElementById('track-selector-all-cups-body');
  if (!bodyEl) return;

  const curRace = captureState.races[captureState.currentRaceIdx] || {};
  const activeCupInConfig = currentRuleDraftValues['copa'] || '';

  // In 'Aleatorio' track mode during race capture, exclude tracks already used in other races of this match
  const rawTrackMode = (captureState.ruleValues && captureState.ruleValues.pistas) || currentRuleDraftValues['pistas'] || '';
  const isRandomMode = trackSelectorModalMode === 'race' && normalizeSearchText(rawTrackMode) === 'aleatorio';
  const usedTracksInOtherRaces = new Set();
  if (isRandomMode) {
    (captureState.races || []).forEach((r, idx) => {
      if (idx !== captureState.currentRaceIdx && r && r.track_name) {
        usedTracksInOtherRaces.add(r.track_name);
      }
    });
  }

  // Render quick-jump cup emblems bar (skip cups with 0 remaining tracks in random mode)
  if (jumpStrip) {
    jumpStrip.innerHTML = MK8_CUPS_CATALOG.map((c, cIdx) => {
      if (isRandomMode) {
        const hasRemaining = c.tracks.some(tName => !usedTracksInOtherRaces.has(tName));
        if (!hasRemaining) return '';
      }
      const cIcon = c.icon ? getApiUrl(c.icon) : '';
      const shortName = c.cup.replace(/^[^\s]+\s+Copa\s+/i, '');
      return `
        <button type="button" onclick="scrollToCupInSelector('selector-cup-sec-${cIdx}')" title="Ir a ${c.cup}" class="px-2 py-1 rounded-xl bg-slate-950 hover:bg-indigo-600/25 border border-slate-800 hover:border-indigo-500/40 text-[10px] font-bold text-slate-300 whitespace-nowrap flex items-center gap-1 flex-shrink-0 transition cursor-pointer">
          ${cIcon ? `<img src="${cIcon}" class="w-4 h-4 object-contain">` : ''}
          <span>${shortName}</span>
        </button>
      `;
    }).join('');
  }

  let totalAvailableInRandom = 0;
  const sectionsHtml = MK8_CUPS_CATALOG.map((c, cIdx) => {
    // Filter tracks: exclude already played in Aleatorio mode, and apply accent-insensitive search
    const availableInCup = isRandomMode
      ? c.tracks.filter(tName => !usedTracksInOtherRaces.has(tName))
      : c.tracks;
    totalAvailableInRandom += availableInCup.length;

    const matchingTracks = [];
    c.tracks.forEach((tName, tIdx) => {
      if (isRandomMode && usedTracksInOtherRaces.has(tName)) return;
      const tIcon = c.trackIcons ? c.trackIcons[tIdx] : '';
      if (!q || normalizeSearchText(tName).includes(q) || normalizeSearchText(c.cup).includes(q)) {
        matchingTracks.push({ name: tName, icon: tIcon, num: tIdx + 1 });
      }
    });

    if (matchingTracks.length === 0) return '';

    const cIcon = c.icon ? getApiUrl(c.icon) : '';
    const isCupSelected = trackSelectorModalMode === 'config_cup'
      ? activeCupInConfig === c.cup
      : curRace.cup_name === c.cup;

    const cupHeaderBorder = isCupSelected
      ? 'border-indigo-500/60 bg-indigo-950/40'
      : 'border-slate-800 bg-slate-950/80';

    const tracksCardsHtml = matchingTracks.map(tr => {
      const isTrackSelected = trackSelectorModalMode === 'race' && curRace.track_name === tr.name && curRace.cup_name === c.cup;
      const cardCls = isTrackSelected
        ? 'bg-emerald-600/25 border-emerald-400 ring-2 ring-emerald-400/60 text-white font-black shadow-lg'
        : 'bg-slate-950/90 hover:bg-indigo-600/20 border-slate-800 hover:border-indigo-500/60 text-slate-200 font-semibold';
      const tIconUrl = tr.icon ? getApiUrl(tr.icon) : '';
      const clickAction = trackSelectorModalMode === 'config_cup'
        ? `selectEntireCupFromModal('${c.cup.replace(/'/g, "\\'")}')`
        : `selectSingleTrackFromModal('${c.cup.replace(/'/g, "\\'")}', '${tr.name.replace(/'/g, "\\'")}')`;

      return `
        <button type="button" onclick="${clickAction}" class="p-2 rounded-2xl border text-left transition flex flex-col gap-1.5 group cursor-pointer ${cardCls}">
          <div class="relative w-full h-16 sm:h-20 rounded-xl overflow-hidden bg-slate-900 border border-slate-800/80">
            ${tIconUrl ? `<img src="${tIconUrl}" alt="${tr.name}" class="w-full h-full object-cover group-hover:scale-105 transition duration-200">` : ''}
            <span class="absolute top-1 left-1 px-1.5 py-0.5 rounded-md bg-slate-950/85 text-[9px] font-black text-indigo-300 border border-slate-700/80">
              Pista ${tr.num}
            </span>
            ${isTrackSelected ? `<span class="absolute top-1 right-1 px-1.5 py-0.5 rounded-md bg-emerald-500 text-slate-950 text-[9px] font-black">✓ Activa</span>` : ''}
          </div>
          <div class="px-0.5">
            <div class="text-xs font-bold text-white group-hover:text-indigo-200 leading-tight line-clamp-1">${tr.name}</div>
            <div class="text-[10px] text-slate-400 truncate">${c.cup}</div>
          </div>
        </button>
      `;
    }).join('');

    return `
      <div id="selector-cup-sec-${cIdx}" class="rounded-2xl border ${cupHeaderBorder} p-3 space-y-2.5">
        <!-- Cup Separator Header -->
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
          <div class="flex items-center gap-2">
            ${cIcon ? `<img src="${cIcon}" alt="${c.cup}" class="w-6 h-6 object-contain">` : ''}
            <span class="text-xs sm:text-sm font-black text-white">${c.cup}</span>
            <span class="text-[10px] text-slate-400">(${c.tracks.length} pistas)</span>
          </div>
          <button type="button" onclick="selectEntireCupFromModal('${c.cup.replace(/'/g, "\\'")}')" class="px-2.5 py-1 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/40 text-indigo-200 border border-indigo-500/30 text-[11px] font-bold transition cursor-pointer flex items-center gap-1">
            <span>🏆</span> <span>${trackSelectorModalMode === 'config_cup' ? 'Elegir esta Copa' : 'Cargar las 4 pistas de esta Copa'}</span>
          </button>
        </div>
        <!-- 4 Tracks of this Cup -->
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          ${tracksCardsHtml}
        </div>
      </div>
    `;
  }).filter(Boolean).join('');

  const randomBannerHtml = (isRandomMode && usedTracksInOtherRaces.size > 0)
    ? `<div class="px-3 py-2 rounded-xl bg-indigo-500/10 border border-indigo-500/30 text-[11px] text-indigo-200 flex items-center justify-between gap-2 om-mono">
        <span>🎲 <strong>Modo Aleatorio:</strong> ${usedTracksInOtherRaces.size} ${usedTracksInOtherRaces.size === 1 ? 'pista ya corrida descartada' : 'pistas ya corridas descartadas'} en esta partida.</span>
        <span class="text-indigo-300 font-bold flex-shrink-0">${totalAvailableInRandom} disp.</span>
      </div>`
    : '';

  bodyEl.innerHTML = randomBannerHtml + (sectionsHtml || `<div class="text-center py-10 text-slate-500 text-xs">No se encontraron pistas ni copas con "${filterQuery}".</div>`);
}

function selectSingleTrackFromModal(cupName, trackName) {
  selectCaptureTrack(cupName, trackName);
  closeModal('modal-track-selector');
}

function selectEntireCupFromModal(cupName) {
  const cupObj = MK8_CUPS_CATALOG.find(c => c.cup === cupName);
  if (!cupObj) return;

  if (trackSelectorModalMode === 'config_cup') {
    currentRuleDraftValues['copa'] = cupName;
    renderDynamicGameRules();
    closeModal('modal-track-selector');
    return;
  }

  // In race Capture Mode: populate the 4 tracks of this Cup starting at currentRaceIdx
  const startIdx = captureState.currentRaceIdx || 0;
  for (let offset = 0; offset < cupObj.tracks.length; offset++) {
    const targetRace = captureState.races[startIdx + offset];
    if (targetRace) {
      targetRace.cup_name = cupObj.cup;
      targetRace.track_name = cupObj.tracks[offset];
    }
  }
  captureState.selectedCupTab = cupObj.cup;
  renderCaptureTrackSection();
  renderCapturePlayersAndStandings();
  closeModal('modal-track-selector');
  showToast(`Cargadas las ${cupObj.tracks.length} pistas de ${cupObj.cup}`, 'success');
}

function pickRandomFromTrackSelectorModal() {
  pickRandomMarioKartTrack();
  closeModal('modal-track-selector');
}

function selectCaptureTrack(cupName, trackName) {
  const curRace = captureState.races[captureState.currentRaceIdx];
  if (!curRace) return;
  curRace.cup_name = cupName;
  curRace.track_name = trackName;
  captureState.showTrackPicker = false;
  renderCaptureTrackSection();
  scheduleActiveMatchDraftSave(false);
}

function pickRandomMarioKartTrack() {
  const isBattle = captureState.matchType.toLowerCase().includes('batalla') || captureState.matchType.toLowerCase().includes('patrulla');
  const pool = isBattle
    ? MK8_CUPS_CATALOG.filter(c => c.cup.includes('Batalla'))
    : MK8_CUPS_CATALOG.filter(c => !c.cup.includes('Batalla'));
  const randCup = pool[Math.floor(Math.random() * pool.length)];
  const randTrack = randCup.tracks[Math.floor(Math.random() * randCup.tracks.length)];
  captureState.selectedCupTab = randCup.cup;
  selectCaptureTrack(randCup.cup, randTrack);
}

function renderCaptureTrackSection() {
  const curRace = captureState.races[captureState.currentRaceIdx];
  if (!curRace) return;

  const trackDisplay = document.getElementById('capture-current-track-display');
  const autoBadge = document.getElementById('capture-track-auto-badge');
  const toggleBtn = document.getElementById('btn-toggle-track-picker');

  if (trackDisplay) {
    if (curRace.track_name) {
      const tIcon = getTrackIconUrl(curRace.track_name);
      const cIcon = getCupIconUrl(curRace.cup_name);
      trackDisplay.innerHTML = `
        <div class="flex items-center gap-2.5 mt-1">
          ${tIcon ? `<img src="${tIcon}" alt="${curRace.track_name}" class="w-16 h-10 rounded-lg object-cover border border-indigo-500/40 shadow flex-shrink-0">` : ''}
          <div>
            <div class="text-sm sm:text-base font-black text-white">${curRace.track_name}</div>
            ${curRace.cup_name ? `<div class="text-xs text-indigo-400 font-bold flex items-center gap-1">${cIcon ? `<img src="${cIcon}" class="w-4 h-4 object-contain">` : ''}<span>${curRace.cup_name}</span></div>` : ''}
          </div>
        </div>
      `;
    } else {
      trackDisplay.innerHTML = `<span class="text-amber-400 underline">Haz clic aquí en "Elegir Pista" para seleccionar del catálogo →</span>`;
    }
  }

  if (autoBadge) {
    autoBadge.classList.toggle('hidden', !captureState.isAutoCup);
  }

  if (toggleBtn) {
    toggleBtn.innerHTML = `<span>🗺️</span> <span>${curRace.track_name ? 'Cambiar Pista' : 'Elegir Pista (Ver Todas)'}</span>`;
  }
}

function setPlayerRacePosition(playerId, position) {
  const curRace = captureState.races[captureState.currentRaceIdx];
  if (!curRace) return;

  // If another player already has this position in the current race (and not Por equipos), clear it to prevent accidental duplicates
  if (captureState.ruleValues.equipos !== 'Por equipos') {
    Object.keys(curRace.positions).forEach(otherPid => {
      if (Number(otherPid) !== Number(playerId) && curRace.positions[otherPid] === position) {
        delete curRace.positions[otherPid];
      }
    });
  }

  curRace.positions[playerId] = position;
  renderCapturePlayersAndStandings();
  scheduleActiveMatchDraftSave(false);
}

function renderCapturePlayersAndStandings() {
  const curRace = captureState.races[captureState.currentRaceIdx];
  if (!curRace || !currentRecordingSession) return;

  const selectedPlayers = currentRecordingSession.players.filter(p => currentSelectedPlayerIds.has(p.id));
  const listEl = document.getElementById('capture-players-positions-list');

  // Taken positions in this race
  const takenByPlayer = {};
  Object.entries(curRace.positions).forEach(([pid, pos]) => {
    takenByPlayer[pos] = Number(pid);
  });

  if (listEl) {
    listEl.innerHTML = selectedPlayers.map(p => {
      const curPos = curRace.positions[p.id] || null;
      const curPts = curPos ? getPointsForPosition(curPos) : 0;
      const charName = captureState.playerMetrics[p.id]?.character || '';

      const posButtonsHtml = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(pos => {
        const isSelected = curPos === pos;
        const isTakenByOther = takenByPlayer[pos] && takenByPlayer[pos] !== p.id;
        let btnStyle = 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800 hover:border-slate-700';

        if (isSelected) {
          if (pos === 1) btnStyle = 'bg-amber-500 border-amber-400 text-slate-950 font-black shadow-md shadow-amber-500/30 scale-105';
          else if (pos === 2) btnStyle = 'bg-slate-300 border-white text-slate-950 font-black shadow-md scale-105';
          else if (pos === 3) btnStyle = 'bg-amber-700 border-amber-500 text-white font-black shadow-md scale-105';
          else btnStyle = 'bg-indigo-600 border-indigo-400 text-white font-black shadow-md shadow-indigo-600/30 scale-105';
        } else if (isTakenByOther) {
          btnStyle = 'bg-slate-950/50 border-slate-900 text-slate-600 hover:bg-slate-800 hover:text-slate-300';
        }

        return `
          <button type="button" onclick="setPlayerRacePosition(${p.id}, ${pos})" class="h-9 rounded-xl border text-xs transition flex items-center justify-center ${btnStyle}">
            ${pos}º
          </button>
        `;
      }).join('');

      const statusBadge = curPos
        ? `<span class="px-2.5 py-0.5 rounded-full text-xs font-black bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">${curPos}º Lugar · +${curPts} pts</span>`
        : `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20">Selecciona lugar</span>`;

      return `
        <div class="p-3 rounded-xl bg-slate-900/90 border ${curPos ? 'border-slate-800' : 'border-amber-500/30'} space-y-2">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <span class="w-3 h-3 rounded-full flex-shrink-0" style="background-color: ${p.color_hex}"></span>
              <span class="font-bold text-white text-xs sm:text-sm">${p.nickname || p.name}</span>
              ${charName ? renderCharacterBadgeHtml(charName) : ''}
            </div>
            ${statusBadge}
          </div>
          <div class="grid grid-cols-6 sm:grid-cols-12 gap-1.5">
            ${posButtonsHtml}
          </div>
        </div>
      `;
    }).join('');
  }

  // Update race pills status
  const pillsEl = document.getElementById('capture-race-pills');
  if (pillsEl) {
    pillsEl.innerHTML = captureState.races.map((r, idx) => {
      const done = isRaceCompleted(r);
      const isCurrent = idx === captureState.currentRaceIdx;
      let cls = 'bg-slate-900 text-slate-400 border-slate-800';
      if (isCurrent) {
        cls = 'bg-indigo-600 text-white border-indigo-400 font-black shadow';
      } else if (done) {
        cls = 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30 font-bold';
      }
      return `
        <button type="button" onclick="jumpToCaptureRace(${idx})" class="px-2.5 py-1 rounded-lg border text-[11px] whitespace-nowrap transition flex-shrink-0 ${cls}">
          C${idx + 1} ${done ? '✓' : ''}
        </button>
      `;
    }).join('');
  }

  // Compute live cumulative standings up to current captured races
  const totals = {};
  const winsCount = {};
  selectedPlayers.forEach(p => {
    totals[p.id] = 0;
    winsCount[p.id] = 0;
  });

  let completedRacesCount = 0;
  captureState.races.forEach(r => {
    let anyInRace = false;
    Object.entries(r.positions).forEach(([pid, pos]) => {
      const numPid = Number(pid);
      if (totals[numPid] !== undefined && pos) {
        totals[numPid] += getPointsForPosition(pos);
        if (pos === 1) winsCount[numPid] += 1;
        anyInRace = true;
      }
    });
    if (anyInRace) completedRacesCount++;
  });

  const sortedLive = [...selectedPlayers].sort((a, b) => (totals[b.id] - totals[a.id]) || (winsCount[b.id] - winsCount[a.id]));
  const leaderScore = sortedLive.length > 0 ? totals[sortedLive[0].id] : 0;

  const liveCountEl = document.getElementById('capture-live-races-completed');
  if (liveCountEl) {
    liveCountEl.textContent = `${completedRacesCount} de ${captureState.totalRaces} carreras con puntaje`;
  }

  const liveGrid = document.getElementById('capture-live-standings-grid');
  if (liveGrid) {
    liveGrid.innerHTML = sortedLive.map((p, idx) => {
      const sc = totals[p.id];
      const diff = sc - leaderScore;
      const diffText = idx === 0 ? '👑 Líder' : `${diff} pts`;
      const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}º`;
      return `
        <div class="p-2.5 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between">
          <div class="min-w-0">
            <div class="text-[11px] font-bold text-white truncate">${medal} ${p.nickname || p.name}</div>
            <div class="text-[10px] ${idx === 0 ? 'text-amber-400 font-semibold' : 'text-slate-400'}">${diffText} · ${winsCount[p.id]} vic</div>
          </div>
          <div class="text-sm font-black text-amber-400 ml-2">${sc}p</div>
        </div>
      `;
    }).join('');
  }
}

function renderCaptureRaceStep() {
  const idx = captureState.currentRaceIdx;
  const total = captureState.totalRaces;
  const curRace = captureState.races[idx];

  const counterEl = document.getElementById('capture-race-counter');
  if (counterEl) counterEl.textContent = `🏁 Carrera ${idx + 1} de ${total}`;

  const summaryEl = document.getElementById('capture-rules-summary');
  if (summaryEl) {
    const clase = captureState.ruleValues.clase || '';
    const copa = captureState.ruleValues.copa || '';
    summaryEl.textContent = [captureState.matchType, clase, captureState.isAutoCup ? copa : ''].filter(Boolean).join(' · ');
  }

  // Navigation buttons
  const prevBtn = document.getElementById('btn-capture-prev-race');
  if (prevBtn) {
    prevBtn.disabled = idx === 0;
    prevBtn.classList.toggle('opacity-40', idx === 0);
  }

  const earlyBtn = document.getElementById('btn-capture-finish-early');
  if (earlyBtn) {
    earlyBtn.classList.toggle('hidden', idx === total - 1);
  }

  const nextBtn = document.getElementById('btn-capture-next-race');
  if (nextBtn) {
    if (idx < total - 1) {
      nextBtn.innerHTML = `<span>Continuar a Carrera ${idx + 2}</span> <span>→</span>`;
      nextBtn.className = 'px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-black shadow-lg shadow-indigo-600/30 flex items-center justify-center gap-2 transition';
    } else {
      nextBtn.innerHTML = `<span>🏁 Finalizar Partida y Guardar Resultados</span>`;
      nextBtn.className = 'px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-black shadow-lg shadow-emerald-600/30 flex items-center justify-center gap-2 transition';
    }
  }

  if (curRace && curRace.cup_name) {
    captureState.selectedCupTab = curRace.cup_name;
  }

  renderCaptureTrackSection();
  renderCapturePlayersAndStandings();
}

function capturePrevRace() {
  if (captureState.currentRaceIdx > 0) {
    captureState.currentRaceIdx--;
    captureState.showTrackPicker = !captureState.isAutoCup && !captureState.races[captureState.currentRaceIdx].track_name;
    renderCaptureRaceStep();
    scheduleActiveMatchDraftSave(false);
  }
}

function validateCurrentCaptureRace() {
  const curRace = captureState.races[captureState.currentRaceIdx];
  if (!curRace) return false;

  const missingPlayers = [];
  currentRecordingSession.players.forEach(p => {
    if (currentSelectedPlayerIds.has(p.id) && !curRace.positions[p.id]) {
      missingPlayers.push(p.nickname || p.name);
    }
  });

  if (missingPlayers.length > 0) {
    showToast(`Falta seleccionar el lugar de: ${missingPlayers.join(', ')}`, 'error');
    return false;
  }

  if (!curRace.track_name) {
    curRace.track_name = `Pista #${curRace.race_number}`;
  }
  return true;
}

async function captureNextOrFinishRace() {
  if (!validateCurrentCaptureRace()) return;

  if (captureState.currentRaceIdx < captureState.totalRaces - 1) {
    captureState.currentRaceIdx++;
    const nextRace = captureState.races[captureState.currentRaceIdx];
    captureState.showTrackPicker = !captureState.isAutoCup && !nextRace.track_name;
    renderCaptureRaceStep();
    scheduleActiveMatchDraftSave(true);
  } else {
    await saveCapturedMatch(false);
  }
}

async function finishCaptureMatchNow() {
  // Allow finishing early with all races that have at least one position recorded
  const curRace = captureState.races[captureState.currentRaceIdx];
  const anyPosInCurrent = curRace && Object.keys(curRace.positions).length > 0;
  if (anyPosInCurrent && !validateCurrentCaptureRace()) {
    return;
  }
  await saveCapturedMatch(true);
}

async function saveCapturedMatch(finishedEarly = false) {
  if (!currentRecordingSession) return;

  const validRaces = captureState.races.filter(r => Object.keys(r.positions).length > 0);
  if (validRaces.length === 0) {
    showToast('Captura al menos una carrera antes de guardar la partida', 'error');
    return;
  }

  const racesPayload = validRaces.map((r, idx) => ({
    race_number: idx + 1,
    cup_name: r.cup_name || '',
    track_name: r.track_name || `Pista #${idx + 1}`,
    class_mode: r.class_mode || captureState.ruleValues.clase || '150cc',
    scores: Array.from(currentSelectedPlayerIds).map(pid => {
      const pos = r.positions[pid] || 12;
      return {
        player_id: pid,
        position: pos,
        points: getPointsForPosition(pos)
      };
    })
  }));

  // Sum totals per player
  const totalsByPid = {};
  currentSelectedPlayerIds.forEach(pid => { totalsByPid[pid] = 0; });
  racesPayload.forEach(r => {
    r.scores.forEach(rs => {
      totalsByPid[rs.player_id] = (totalsByPid[rs.player_id] || 0) + rs.points;
    });
  });

  const scoresPayload = Array.from(currentSelectedPlayerIds).map(pid => ({
    player_id: pid,
    score: totalsByPid[pid] || 0,
    rank_position: 1,
    metrics: captureState.playerMetrics[pid] || {}
  }));

  scoresPayload.sort((a, b) => b.score - a.score);
  scoresPayload.forEach((sc, idx) => { sc.rank_position = idx + 1; });

  const ruleValuesToSave = {
    ...captureState.ruleValues,
    carreras: `${racesPayload.length} carreras`
  };

  const nextBtn = document.getElementById('btn-capture-next-race');
  if (nextBtn) {
    nextBtn.disabled = true;
    nextBtn.textContent = 'Guardando partida...';
  }

  try {
    let url = `/api/sessions/${currentRecordingSession.id}/matches`;
    let method = 'POST';
    if (currentEditingMatchId) {
      url = `/api/sessions/matches/${currentEditingMatchId}`;
      method = 'PUT';
    }

    const res = await fetch(getApiUrl(url), {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        match_type: captureState.matchType,
        rule_values: ruleValuesToSave,
        is_practice: captureState.isPractice,
        notes: captureState.notes,
        scores: scoresPayload,
        races: racesPayload
      })
    });

    if (res.ok) {
      clearLocalActiveDraft(currentRecordingSession.id);
      const updatedSession = await res.json();
      currentRecordingSession = updatedSession;
      renderSessionDetail(updatedSession);

      const savedMatch = currentEditingMatchId
        ? updatedSession.matches.find(m => m.id === currentEditingMatchId)
        : updatedSession.matches[updatedSession.matches.length - 1];

      currentEditingMatchId = null;
      showToast('¡Partida y carreras guardadas con éxito!', 'success');
      showFinishedMatchStep(savedMatch, updatedSession);
    } else {
      showToast('Error al guardar la partida', 'error');
    }
  } catch (err) {
    console.error('Error saving captured match:', err);
    showToast('Error de conexión al guardar la partida', 'error');
  } finally {
    if (nextBtn) {
      nextBtn.disabled = false;
    }
  }
}

function showFinishedMatchStep(match, session) {
  showMatchModalStep('finished');

  const headline = document.getElementById('finished-match-headline');
  const subheadline = document.getElementById('finished-match-subheadline');
  const podiumCards = document.getElementById('finished-match-podium-cards');

  if (match) {
    const winner = (match.scores || [])[0];
    if (headline) {
      headline.textContent = winner
        ? `🏆 ¡${winner.player_nickname || winner.player_name} gana la Partida #${match.match_number}!`
        : `¡Partida #${match.match_number} Finalizada!`;
    }
    if (subheadline) {
      subheadline.textContent = `${match.match_type} · ${match.race_count || (match.races || []).length} carreras disputadas · ${session.title}`;
    }
    if (podiumCards) {
      podiumCards.innerHTML = (match.scores || []).map((sc, idx) => {
        const medal = idx === 0 ? '🥇 1º' : idx === 1 ? '🥈 2º' : idx === 2 ? '🥉 3º' : `${idx + 1}º`;
        const borderCls = idx === 0 ? 'border-amber-400/50 bg-amber-500/10' : 'border-slate-800 bg-slate-900/80';
        const charName = sc.metrics?.character || '';
        const charIcon = getCharacterIconUrl(charName);
        return `
          <div class="p-3 rounded-xl border ${borderCls} flex items-center justify-between">
            <div class="flex items-center gap-2">
              ${charIcon ? `<img src="${charIcon}" alt="${charName}" class="w-7 h-7 object-contain flex-shrink-0">` : ''}
              <div>
                <div class="text-xs font-black text-white">${medal} ${sc.player_nickname || sc.player_name}</div>
                <div class="text-[10px] text-slate-400">${charName || 'Sin personaje'}</div>
              </div>
            </div>
            <div class="text-base font-black text-amber-400">${sc.score} pts</div>
          </div>
        `;
      }).join('');
    }

    const burndownContainer = document.getElementById('finished-match-burndown-container');
    if (match.races && match.races.length > 0) {
      if (burndownContainer) burndownContainer.classList.remove('hidden');
      setTimeout(() => {
        renderCupBurndownChart('post-match-burndown-chart', match.races, session.players, true);
      }, 50);
    } else if (burndownContainer) {
      burndownContainer.classList.add('hidden');
    }
  }
}

function renderCupBurndownChart(canvasId, races, sessionPlayers, isPostMatchModal = false) {
  const canvas = document.getElementById(canvasId);
  if (!canvas || !races || races.length === 0) return;

  if (isPostMatchModal && postMatchBurndownChartInstance) {
    postMatchBurndownChartInstance.destroy();
    postMatchBurndownChartInstance = null;
  } else if (sessionMatchBurndownCharts[canvasId]) {
    sessionMatchBurndownCharts[canvasId].destroy();
    delete sessionMatchBurndownCharts[canvasId];
  }

  const labels = races.map(r => `C${r.race_number}: ${(r.track_name || '').substring(0, 14)}`);
  const playerMap = {};
  (sessionPlayers || []).forEach(p => { playerMap[p.id] = p; });

  // Identify participating players in these races
  const pids = new Set();
  races.forEach(r => (r.scores || []).forEach(rs => pids.add(rs.player_id)));

  const datasets = Array.from(pids).map(pid => {
    const pInfo = playerMap[pid] || {};
    let running = 0;
    const dataPoints = races.map(r => {
      const found = (r.scores || []).find(rs => rs.player_id === pid);
      if (found) {
        running = found.cumulative_points !== undefined ? found.cumulative_points : (running + found.points);
      }
      return running;
    });
    const firstRaceScore = (races[0].scores || []).find(rs => rs.player_id === pid);
    const color = pInfo.color_hex || (firstRaceScore && firstRaceScore.color_hex) || '#6366f1';
    const label = pInfo.nickname || pInfo.name || (firstRaceScore && (firstRaceScore.player_nickname || firstRaceScore.player_name)) || `Jugador ${pid}`;

    return {
      label,
      data: dataPoints,
      borderColor: color,
      backgroundColor: color,
      borderWidth: 2.5,
      pointRadius: 3.5,
      tension: 0.25
    };
  });

  const chart = new Chart(canvas.getContext('2d'), {
    type: 'line',
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'top',
          labels: { color: '#cbd5e1', font: { size: 11, weight: 'bold' }, boxWidth: 12 }
        },
        tooltip: {
          callbacks: {
            title: (items) => {
              const rIdx = items[0].dataIndex;
              const r = races[rIdx];
              return r ? `Carrera #${r.race_number}: ${r.track_name} ${r.cup_name ? '(' + r.cup_name + ')' : ''}` : '';
            },
            label: (item) => {
              const r = races[item.dataIndex];
              const pId = Array.from(pids)[item.datasetIndex];
              const rs = r && (r.scores || []).find(s => s.player_id === pId);
              const posTxt = rs ? ` (${rs.position}º lugar: +${rs.points} pts)` : '';
              return `${item.dataset.label}: ${item.formattedValue} pts acumulados${posTxt}`;
            }
          }
        }
      },
      scales: {
        x: { ticks: { color: '#94a3b8', font: { size: 10 } }, grid: { color: '#1e293b' } },
        y: { beginAtZero: true, ticks: { color: '#94a3b8', font: { size: 10 } }, grid: { color: '#1e293b' } }
      }
    }
  });

  if (isPostMatchModal) {
    postMatchBurndownChartInstance = chart;
  } else {
    sessionMatchBurndownCharts[canvasId] = chart;
  }
}

function toggleMatchBurndownPanel(matchId) {
  const panel = document.getElementById(`match-burndown-panel-${matchId}`);
  if (!panel) return;
  const isHidden = panel.classList.contains('hidden');
  panel.classList.toggle('hidden', !isHidden);

  if (isHidden && currentRecordingSession) {
    const match = (currentRecordingSession.matches || []).find(m => m.id === matchId);
    if (match && match.races && match.races.length > 0) {
      setTimeout(() => {
        renderCupBurndownChart(`match-burndown-canvas-${matchId}`, match.races, currentRecordingSession.players, false);
      }, 40);
    }
  }
}

async function startAnotherMatchFromFinished() {
  if (!currentRecordingSession) return;
  await openRecordMatchModal(currentRecordingSession.id);
}

async function closeSessionFromFinished() {
  if (!currentRecordingSession) return;
  closeModal('modal-match');
  await toggleSessionStatus(currentRecordingSession.id, 'completed');
}

async function handleCreateOrUpdateMatch(e) {
  e.preventDefault();
  if (!currentRecordingSession) return;

  const match_type = document.getElementById('match-type-select').value;
  const is_practice = document.getElementById('match-is-practice').checked;
  const notes = document.getElementById('match-notes').value;

  if (currentSelectedPlayerIds.size === 0) {
    showToast('Selecciona al menos un jugador que haya participado en la partida', 'error');
    return;
  }

  // Collect dynamic rules
  const rule_values = {};
  const ruleInputs = document.querySelectorAll('[name^="rule_"]');
  ruleInputs.forEach(inp => {
    const key = inp.name.replace('rule_', '');
    rule_values[key] = inp.value;
  });

  // Collect scores only for participating players
  const isBoard = typeof isBoardTurnGame === 'function' && isBoardTurnGame(currentMatchGame);
  const scores = [];
  currentSelectedPlayerIds.forEach(playerId => {
    const rankInp = document.querySelector(`[name="rank_${playerId}"]`);
    const scoreInp = document.querySelector(`[name="score_${playerId}"]`);
    const coinsInp = document.querySelector(`[name="coins_${playerId}"]`);
    const metricInp = document.querySelector(`[name="metric_${playerId}"]`);

    const rank_position = rankInp ? parseInt(rankInp.value, 10) || 1 : 1;
    let score = scoreInp ? parseFloat(scoreInp.value) || 0 : 0;
    const metrics = {};
    if (metricInp && metricInp.value) {
      metrics['character'] = metricInp.value;
    }
    if (isBoard) {
      const starsInt = parseInt(score, 10) || 0;
      const coinsInt = coinsInp ? (parseInt(coinsInp.value, 10) || 0) : 0;
      metrics['stars'] = starsInt;
      metrics['coins'] = coinsInt;
      score = starsInt;
    }

    scores.push({
      player_id: playerId,
      score,
      rank_position,
      metrics
    });
  });

  if (isMarioKartGame(currentMatchGame)) {
    scores.sort((a, b) => b.score - a.score);
    scores.forEach((sc, idx) => {
      sc.rank_position = idx + 1;
    });
  } else if (isBoard) {
    scores.sort((a, b) => (b.metrics.stars - a.metrics.stars) || (b.metrics.coins - a.metrics.coins));
    scores.forEach((sc, idx) => {
      sc.rank_position = idx + 1;
    });
  }

  const submitBtn = document.getElementById('btn-save-match');
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Guardando...';
  }

  try {
    let url = `/api/sessions/${currentRecordingSession.id}/matches`;
    let method = 'POST';

    if (currentEditingMatchId) {
      url = `/api/sessions/matches/${currentEditingMatchId}`;
      method = 'PUT';
    }

    const res = await fetch(getApiUrl(url), {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        match_type,
        rule_values,
        is_practice,
        notes,
        scores,
        ...(isBoard && typeof collectMatchBoardEvents === 'function' ? { board_events: collectMatchBoardEvents() } : {})
      })
    });

    if (res.ok) {
      clearLocalActiveDraft(currentRecordingSession.id);
      const updatedSession = await res.json();
      currentRecordingSession = updatedSession;
      renderSessionDetail(updatedSession);
      const wasEditing = Boolean(currentEditingMatchId);
      const savedMatch = wasEditing
        ? updatedSession.matches.find(m => m.id === currentEditingMatchId)
        : updatedSession.matches[updatedSession.matches.length - 1];
      currentEditingMatchId = null;

      if (wasEditing) {
        closeModal('modal-match');
        showToast('¡Partida actualizada con éxito!', 'success');
      } else {
        showToast(is_practice ? 'Partida de práctica registrada' : '¡Partida oficial guardada!', 'success');
        showFinishedMatchStep(savedMatch, updatedSession);
      }
    } else {
      showToast('Error al guardar la partida', 'error');
    }
  } catch (err) {
    showToast('Error de conexión', 'error');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      const saveLabel = isBoard ? 'Marcador Final' : 'Puntaje Manual';
      submitBtn.textContent = currentEditingMatchId ? `💾 Actualizar ${saveLabel}` : `💾 Guardar ${saveLabel}`;
    }
  }
}

// -----------------------------------------------------------------------------
// PLAYERS TAB
// -----------------------------------------------------------------------------
async function loadPlayers() {
  const container = document.getElementById('players-grid');
  const countLabel = document.getElementById('players-count-label');
  try {
    const res = await fetch(getApiUrl('/api/players'));
    if (!res.ok) return;
    const players = await res.json();
    cachedPlayers = players;

    if (countLabel) {
      countLabel.textContent = `${players.length} ${players.length === 1 ? 'jugador' : 'jugadores'}`;
    }

    if (!players || players.length === 0) {
      container.innerHTML = `<div class="col-span-full text-center py-8 text-slate-500 text-xs">Aún no hay jugadores registrados. Usa el formulario de arriba para dar de alta al primer jugador.</div>`;
      return;
    }

    container.innerHTML = players.map(p => {
      const avatarHtml = p.avatar_url
        ? `<img src="${getApiUrl(p.avatar_url)}" class="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover border-2 shadow-md flex-shrink-0" style="border-color: ${p.color_hex}">`
        : `<div class="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center font-black text-lg sm:text-xl text-white shadow-md flex-shrink-0" style="background-color: ${p.color_hex}">${p.name.substring(0, 2).toUpperCase()}</div>`;

      const emailHtml = p.email
        ? `<div class="text-[11px] text-indigo-300 truncate flex items-center gap-1 mt-0.5" title="${p.email}"><span>✉️</span> <span class="truncate">${p.email}</span></div>`
        : `<div class="text-[11px] text-slate-500 italic mt-0.5">Sin correo</div>`;

      return `
        <div class="game-card-hover p-4 sm:p-5 rounded-2xl bg-slate-900/80 border border-slate-800 flex flex-col justify-between space-y-3 shadow-sm relative">
          <div class="absolute top-3 right-3 flex items-center gap-1">
            <button onclick="openEditPlayerModal(${p.id})" class="p-1.5 rounded-lg bg-slate-800 hover:bg-indigo-600/30 text-indigo-300 text-xs transition" title="Editar perfil">✏️</button>
            <button onclick="handleDeletePlayer(${p.id})" class="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/50 text-slate-500 hover:text-rose-400 text-xs transition" title="Eliminar jugador">✕</button>
          </div>

          <div class="flex items-center gap-3 pr-14">
            ${avatarHtml}
            <div class="min-w-0">
              <h4 class="font-bold text-white text-sm sm:text-base leading-tight truncate">${p.name}</h4>
              <div class="text-xs text-indigo-400 font-mono">${p.nickname ? '@' + p.nickname : 'Sin apodo'}</div>
              ${emailHtml}
            </div>
          </div>

          <div class="grid grid-cols-3 gap-1.5 pt-2.5 border-t border-slate-800/80 text-center">
            <div>
              <div class="text-[10px] text-slate-500 uppercase font-semibold">Partidas</div>
              <div class="font-bold text-slate-300 text-xs sm:text-sm">${p.total_matches}</div>
            </div>
            <div>
              <div class="text-[10px] text-slate-500 uppercase font-semibold">Victorias</div>
              <div class="font-bold text-emerald-400 text-xs sm:text-sm">${p.wins}</div>
            </div>
            <div>
              <div class="text-[10px] text-slate-500 uppercase font-semibold">Win Rate</div>
              <div class="font-bold text-amber-400 text-xs sm:text-sm">${p.win_rate}%</div>
            </div>
          </div>

          <div class="pt-2 border-t border-slate-800/80 space-y-1.5">
            ${(p.exclusive_titles && p.exclusive_titles.length > 0) ? `
              <div class="flex flex-wrap gap-1 pb-1">
                ${p.exclusive_titles.map(t => `
                  <span onclick="openPlayerProfile(${p.id})" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/50 text-amber-300 text-[10px] font-black om-mono cursor-pointer hover:bg-amber-500/25 transition" title="Título Exclusivo: ${t.name} (${t.holder_value_label})">
                    <span>${t.icon}</span><span>${t.name}</span>
                  </span>
                `).join('')}
              </div>
            ` : ''}

            <div onclick="openPlayerProfile(${p.id})" class="flex items-center justify-between bg-slate-950/60 hover:bg-indigo-500/15 border border-slate-800/70 hover:border-indigo-500/40 rounded-lg px-2 py-1.5 cursor-pointer transition" title="Ver vitrina completa de logros">
              <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400 om-mono">🏅 Logros <strong class="text-indigo-300">${(p.achievements_summary && p.achievements_summary.unlocked_count) || 0}/${(p.achievements_summary && p.achievements_summary.total_count) || 19}</strong></span>
              <span class="flex items-center gap-1 text-sm">
                ${((p.achievements_summary && p.achievements_summary.top_badges) || []).map(b => `<span title="${b.name}: ${b.description}">${b.icon}</span>`).join('') || '<span class="text-[10px] text-slate-500">—</span>'}
              </span>
            </div>
          </div>

          <div class="pt-2 border-t border-slate-800/80 space-y-1.5">
            <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400 om-mono">🗺️ Mejores Pistas</div>
            ${(p.best_tracks && p.best_tracks.length > 0) ? p.best_tracks.map((tr, idx) => {
              const tIcon = typeof getTrackIconUrl === 'function' ? getTrackIconUrl(tr.track_name) : null;
              const medal = idx === 0 ? '👑' : `${idx + 1}.`;
              return `
                <div class="flex items-center justify-between gap-2 bg-slate-950/60 border border-slate-800/70 rounded-lg px-2 py-1 text-[11px]">
                  <div class="flex items-center gap-1.5 min-w-0">
                    ${tIcon ? `<img src="${tIcon}" alt="${tr.track_name}" class="w-7 h-4 rounded object-cover border border-slate-700 flex-shrink-0">` : `<span class="text-[10px]">${medal}</span>`}
                    <span class="text-slate-200 font-semibold truncate" title="${tr.track_name}">${tr.track_name}</span>
                  </div>
                  <span class="om-mono text-[10px] text-amber-400 font-bold flex-shrink-0">${tr.avg_points} pts <span class="text-slate-500 font-normal">(${tr.avg_position}º)</span></span>
                </div>
              `;
            }).join('') : `<div class="text-[11px] text-slate-500 italic">Sin carreras por pista aún</div>`}
          </div>

          <div class="grid grid-cols-2 gap-1.5">
            <button onclick="openPlayerProfile(${p.id})" class="py-1.5 px-2.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/30 border border-indigo-500/30 text-indigo-300 hover:text-white text-xs font-semibold flex items-center justify-center gap-1 transition">
              <span>📊</span> Perfil
            </button>
            <button onclick="openEditPlayerModal(${p.id})" class="py-1.5 px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-semibold flex items-center justify-center gap-1 transition">
              <span>✏️</span> Editar
            </button>
          </div>
        </div>
      `;
    }).join('');
  } catch (err) {
    console.error('Error loading players:', err);
  }
}

async function handleCreatePlayer(e) {
  e.preventDefault();
  const nameInp = document.getElementById('player-name');
  const nickInp = document.getElementById('player-nickname');
  const emailInp = document.getElementById('player-email');
  const colorInp = document.getElementById('player-color');
  const fileInput = document.getElementById('player-avatar-file');
  const submitBtn = document.getElementById('btn-save-player');

  const name = nameInp ? nameInp.value.trim() : '';
  const nickname = nickInp ? nickInp.value.trim() : '';
  const email = emailInp ? emailInp.value.trim() : '';
  const color_hex = colorInp ? colorInp.value : '#6366f1';

  if (!name) {
    showToast('El nombre del jugador es requerido', 'error');
    return;
  }

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Guardando...';
  }

  try {
    const res = await fetch(getApiUrl('/api/players'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, nickname, email, color_hex })
    });

    if (!res.ok) {
      showToast('Error al registrar jugador', 'error');
      return;
    }

    const newPlayer = await res.json();

    // If avatar image selected, upload it
    if (fileInput && fileInput.files.length > 0) {
      const formData = new FormData();
      formData.append('file', fileInput.files[0]);
      await fetch(getApiUrl(`/api/players/${newPlayer.id}/avatar`), {
        method: 'POST',
        body: formData
      });
    }

    // Reset inputs
    if (nameInp) nameInp.value = '';
    if (nickInp) nickInp.value = '';
    if (emailInp) emailInp.value = '';
    if (fileInput) fileInput.value = '';

    showToast(`¡Jugador "${newPlayer.name}" registrado con éxito!`, 'success');
    cachedPlayers = []; // invalidate cache
    await loadPlayers();
  } catch (err) {
    showToast('Error de conexión al registrar jugador', 'error');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = '<span>+</span> Guardar Jugador';
    }
  }
}

async function openEditPlayerModal(playerId) {
  try {
    const res = await fetch(getApiUrl(`/api/players/${playerId}`));
    if (!res.ok) return;
    const player = await res.json();

    document.getElementById('edit-player-id').value = player.id;
    document.getElementById('edit-player-name').value = player.name;
    document.getElementById('edit-player-nickname').value = player.nickname || '';
    document.getElementById('edit-player-email').value = player.email || '';
    document.getElementById('edit-player-color').value = player.color_hex || '#6366f1';

    const avatarPreview = document.getElementById('edit-player-avatar-preview');
    if (player.avatar_url) {
      avatarPreview.innerHTML = `<img src="${getApiUrl(player.avatar_url)}" class="w-full h-full rounded-2xl object-cover">`;
      avatarPreview.style.backgroundColor = 'transparent';
    } else {
      avatarPreview.innerHTML = player.name.substring(0, 2).toUpperCase();
      avatarPreview.style.backgroundColor = player.color_hex || '#6366f1';
    }

    const fileInp = document.getElementById('edit-player-avatar-file');
    if (fileInp) fileInp.value = '';

    openModal('modal-edit-player');
  } catch (err) {
    showToast('Error al cargar datos del jugador', 'error');
  }
}

async function handleUpdatePlayer(e) {
  e.preventDefault();
  const playerId = document.getElementById('edit-player-id').value;
  const name = document.getElementById('edit-player-name').value.trim();
  const nickname = document.getElementById('edit-player-nickname').value.trim();
  const email = document.getElementById('edit-player-email').value.trim();
  const color_hex = document.getElementById('edit-player-color').value;
  const fileInput = document.getElementById('edit-player-avatar-file');
  const submitBtn = document.getElementById('btn-update-player');

  if (!name) {
    showToast('El nombre del jugador es requerido', 'error');
    return;
  }

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Guardando cambios...';
  }

  try {
    const res = await fetch(getApiUrl(`/api/players/${playerId}`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, nickname, email, color_hex })
    });

    if (!res.ok) {
      showToast('Error al actualizar jugador', 'error');
      return;
    }

    // If new avatar file uploaded
    if (fileInput && fileInput.files.length > 0) {
      const formData = new FormData();
      formData.append('file', fileInput.files[0]);
      await fetch(getApiUrl(`/api/players/${playerId}/avatar`), {
        method: 'POST',
        body: formData
      });
    }

    closeModal('modal-edit-player');
    showToast('Perfil de jugador actualizado con éxito', 'success');
    cachedPlayers = [];
    await loadPlayers();
  } catch (err) {
    showToast('Error de conexión al actualizar jugador', 'error');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Guardar Cambios';
    }
  }
}

async function handleDeletePlayer(playerId) {
  if (!confirm('¿Seguro que deseas eliminar a este jugador?')) return;
  try {
    const res = await fetch(getApiUrl(`/api/players/${playerId}`), { method: 'DELETE' });
    if (res.ok) {
      showToast('Jugador eliminado', 'success');
      loadPlayers();
    }
  } catch (err) {
    showToast('Error al eliminar jugador', 'error');
  }
}

// -----------------------------------------------------------------------------
// GAMES TAB
// -----------------------------------------------------------------------------
async function loadGames() {
  const container = document.getElementById('games-grid');
  try {
    await ensureGamesLoaded(true);

    if (cachedGames.length === 0) {
      container.innerHTML = `<div class="col-span-full text-center py-12 text-slate-500">No hay videojuegos registrados.</div>`;
      return;
    }

    container.innerHTML = cachedGames.map(g => {
      const matchTypes = (g.match_types || []).map(mt => `
        <span class="px-2 py-0.5 rounded-md bg-slate-800 text-[11px] text-slate-300">${mt}</span>
      `).join('');

      const rulesCount = (g.rule_settings || []).length;

      const modeLabels = {
        board_turn: { label: '🎲 Turno a Turno', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
        racing: { label: '🏎️ Carrera x Carrera', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
        standard: { label: '🎮 Estándar', cls: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20' },
      };
      const modeBadge = modeLabels[g.game_mode] || modeLabels.standard;

      return `
        <div class="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-4 shadow-sm flex flex-col justify-between">
          <div class="space-y-4">
            <div class="flex items-start justify-between gap-3">
              <div class="flex items-center gap-3">
                <span class="text-3xl">${g.icon}</span>
                <div>
                  <h4 class="font-bold text-white text-base">${g.name}</h4>
                  <div class="text-xs text-indigo-400 font-mono">${g.id}</div>
                </div>
              </div>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold border ${modeBadge.cls}">
                ${modeBadge.label}
              </span>
            </div>

            <p class="text-xs text-slate-400 leading-relaxed">${g.description || 'Sin descripción'}</p>

            <div class="space-y-1.5 pt-2 border-t border-slate-800">
              <div class="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Modos de Partida</div>
              <div class="flex flex-wrap gap-1.5">${matchTypes || '<span class="text-xs text-slate-500">Normal</span>'}</div>
            </div>

            ${rulesCount > 0 ? `
              <div class="text-[11px] text-amber-400 font-medium">
                ⚙️ ${rulesCount} parámetros de configuración (ej. ${g.rule_settings.map(r => r.name).slice(0, 3).join(', ')}...)
              </div>
            ` : ''}
          </div>

          <div class="flex items-center gap-2 pt-3 border-t border-slate-800/80">
            <button type="button" onclick="openGameLeaderboard('${g.id}')" class="flex-1 px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-300 text-xs font-bold transition flex items-center justify-center gap-1.5">
              <span>🏆</span> Leaderboard
            </button>
            <button type="button" onclick="startNewSessionForGame('${g.id}')" class="flex-1 px-3 py-2 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/35 border border-indigo-500/40 text-indigo-200 text-xs font-bold transition flex items-center justify-center gap-1.5">
              <span>🚀</span> Nueva Sesión
            </button>
          </div>
        </div>
      `;
    }).join('');
  } catch (err) {
    console.error('Error loading games:', err);
  }
}

function openNewGameModal() {
  document.getElementById('form-new-game').reset();
  openModal('modal-game');
}

async function handleCreateGame(e) {
  e.preventDefault();
  const icon = document.getElementById('game-icon').value;
  const id = document.getElementById('game-id').value.trim().toLowerCase().replace(/\s+/g, '_');
  const name = document.getElementById('game-name').value;
  const game_mode = document.getElementById('game-mode-select')?.value || 'standard';
  const scoring_type = document.getElementById('game-scoring-type').value;
  const match_types_str = document.getElementById('game-match-types').value;
  const match_types = match_types_str.split(',').map(s => s.trim()).filter(Boolean);
  const description = document.getElementById('game-description')?.value.trim() || '';
  const charsStr = document.getElementById('game-characters')?.value.trim() || '';
  const charOptions = charsStr ? charsStr.split(',').map(s => s.trim()).filter(Boolean) : [];

  const player_metrics = [];
  if (charOptions.length > 0) {
    player_metrics.push({ id: 'character', name: 'Personaje', type: 'select', options: charOptions });
  }
  if (game_mode === 'board_turn') {
    if (charOptions.length === 0) {
      player_metrics.push({ id: 'character', name: 'Personaje', type: 'string' });
    }
    player_metrics.push({ id: 'stars', name: 'Estrellas ⭐', type: 'number' });
    player_metrics.push({ id: 'coins', name: 'Monedas 🪙', type: 'number' });
  }

  try {
    const res = await fetch(getApiUrl('/api/games'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id,
        name,
        icon,
        description,
        game_mode,
        scoring_type,
        match_types,
        player_metrics,
        default_points_system: [10, 6, 4, 2, 1]
      })
    });

    if (res.ok) {
      document.getElementById('game-id').value = '';
      document.getElementById('game-name').value = '';
      if (document.getElementById('game-description')) document.getElementById('game-description').value = '';
      if (document.getElementById('game-characters')) document.getElementById('game-characters').value = '';
      showToast('¡Videojuego agregado al catálogo!', 'success');
      cachedGames = [];
      loadGames();
    } else {
      const err = await res.json();
      showToast(err.detail || 'Error al crear juego', 'error');
    }
  } catch (err) {
    showToast('Error de conexión', 'error');
  }
}

// -----------------------------------------------------------------------------
// BACKUP & RESTORE
// -----------------------------------------------------------------------------
function downloadBackup() {
  window.location.href = getApiUrl('/api/backup/export');
}

function updateImportFileName(input) {
  const label = document.getElementById('import-file-name');
  if (input.files.length > 0) {
    label.textContent = `Archivo seleccionado: ${input.files[0].name}`;
    label.classList.add('text-indigo-400');
  }
}

async function handleImportBackup(e) {
  e.preventDefault();
  const fileInput = document.getElementById('import-file');
  if (fileInput.files.length === 0) {
    showToast('Selecciona un archivo .zip primero', 'error');
    return;
  }

  if (!confirm('Esta acción reemplazará la base de datos actual con la del respaldo. ¿Deseas continuar?')) {
    return;
  }

  const btn = document.getElementById('btn-import-submit');
  btn.disabled = true;
  btn.textContent = 'Restaurando respaldo...';

  const formData = new FormData();
  formData.append('file', fileInput.files[0]);

  try {
    const res = await fetch(getApiUrl('/api/backup/import'), {
      method: 'POST',
      body: formData
    });

    if (res.ok) {
      showToast('¡Respaldo restaurado con éxito!', 'success');
      cachedGames = [];
      cachedPlayers = [];
      setTimeout(() => {
        switchTab('dashboard');
      }, 1500);
    } else {
      const err = await res.json();
      showToast(err.detail || 'Error al restaurar respaldo', 'error');
    }
  } catch (err) {
    showToast('Error al conectar con el servidor', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Restaurar Respaldo Ahora';
  }
}

// -----------------------------------------------------------------------------
// CACHING HELPERS
// -----------------------------------------------------------------------------
async function ensureGamesLoaded(force = false) {
  if (cachedGames.length > 0 && !force) return;
  try {
    const res = await fetch(getApiUrl('/api/games'));
    if (res.ok) {
      cachedGames = await res.json();
      const select = document.getElementById('dash-game-filter');
      select.innerHTML = '<option value="">Todos los Videojuegos</option>' +
        cachedGames.map(g => `<option value="${g.id}">${g.icon} ${g.name}</option>`).join('');
    }
  } catch (err) {
    console.error('Error fetching games:', err);
  }
}

async function ensurePlayersLoaded(force = false) {
  if (cachedPlayers.length > 0 && !force) return;
  try {
    const res = await fetch(getApiUrl('/api/players'));
    if (res.ok) {
      cachedPlayers = await res.json();
    }
  } catch (err) {
    console.error('Error fetching players:', err);
  }
}

// Init on DOM ready
document.addEventListener('DOMContentLoaded', () => {
  loadDashboard();
});

// -----------------------------------------------------------------------------
// EMAIL & AUTOMATIONS SUBSYSTEM
// -----------------------------------------------------------------------------
let cachedTemplates = [];
let cachedAutomations = [];

async function loadEmailTab() {
  await loadEmailSettings();
  await loadAutomations();
  await loadTemplates();
  await loadEmailLogs();
}

async function loadEmailSettings() {
  try {
    const res = await fetch(getApiUrl('/api/settings/email'));
    if (!res.ok) return;
    const cfg = await res.json();

    const senderInp = document.getElementById('smtp-sender-email');
    const nameInp = document.getElementById('smtp-sender-name');
    const hostInp = document.getElementById('smtp-host');
    const portInp = document.getElementById('smtp-port');
    const passInp = document.getElementById('smtp-password');
    const passHint = document.getElementById('smtp-password-hint');
    const badge = document.getElementById('email-configured-badge');

    if (senderInp) senderInp.value = cfg.sender_email || '';
    if (nameInp) nameInp.value = cfg.sender_name || 'Game Scoreboard 🎮';
    if (hostInp) hostInp.value = cfg.smtp_host || 'smtp.gmail.com';
    if (portInp) portInp.value = cfg.smtp_port || 587;

    if (cfg.has_password) {
      if (passInp) passInp.placeholder = '•••••••• (Contraseña guardada)';
      if (passHint) passHint.textContent = 'Contraseña de aplicación guardada. Déjalo en blanco para no cambiarla.';
      if (badge) badge.classList.remove('hidden');
    } else {
      if (badge) badge.classList.add('hidden');
    }
  } catch (err) {
    console.error('Error loading email settings:', err);
  }
}

async function handleSaveEmailSettings(e) {
  e.preventDefault();
  const sender_email = document.getElementById('smtp-sender-email').value.trim();
  const smtp_password = document.getElementById('smtp-password').value.trim();
  const sender_name = document.getElementById('smtp-sender-name').value.trim();
  const smtp_host = document.getElementById('smtp-host').value.trim();
  const smtp_port = parseInt(document.getElementById('smtp-port').value, 10) || 587;
  const submitBtn = document.getElementById('btn-save-email-settings');

  if (!sender_email) {
    showToast('Ingresa tu correo remitente', 'error');
    return;
  }

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Guardando...';
  }

  try {
    const res = await fetch(getApiUrl('/api/settings/email'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sender_email,
        smtp_password: smtp_password || undefined,
        sender_name,
        smtp_host,
        smtp_port,
        is_enabled: true,
        use_tls: true
      })
    });

    if (res.ok) {
      showToast('Configuración SMTP guardada', 'success');
      document.getElementById('smtp-password').value = '';
      loadEmailSettings();
    } else {
      showToast('Error al guardar configuración', 'error');
    }
  } catch (err) {
    showToast('Error de conexión', 'error');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = '<span>💾</span> Guardar Configuración SMTP';
    }
  }
}

async function handleSendDebugEmail() {
  const target_email = document.getElementById('debug-target-email').value.trim();
  const sender_email = document.getElementById('smtp-sender-email').value.trim();
  const smtp_password = document.getElementById('smtp-password').value.trim();
  const sender_name = document.getElementById('smtp-sender-name').value.trim();
  const smtp_host = document.getElementById('smtp-host').value.trim();
  const smtp_port = parseInt(document.getElementById('smtp-port').value, 10) || 587;

  const btn = document.getElementById('btn-debug-email');
  const resultBox = document.getElementById('email-debug-result-box');

  if (!target_email || !target_email.includes('@')) {
    showToast('Ingresa un correo destinatario válido en el campo de depuración', 'error');
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<span>⏳</span> Enviando a ' + target_email + '...';
  }

  if (resultBox) {
    resultBox.className = 'p-3 rounded-xl text-xs bg-slate-800 text-slate-300 border border-slate-700 block';
    resultBox.innerHTML = `Conectando con el servidor SMTP y enviando a <strong>${target_email}</strong>...`;
  }

  try {
    const res = await fetch(getApiUrl('/api/settings/email/test'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        target_email,
        sender_email: sender_email || undefined,
        smtp_password: smtp_password || undefined,
        sender_name: sender_name || undefined,
        smtp_host: smtp_host || undefined,
        smtp_port: smtp_port || undefined,
        use_tls: true
      })
    });

    const data = await res.json();

    if (res.ok) {
      resultBox.className = 'p-3 rounded-xl text-xs bg-emerald-500/10 text-emerald-300 border border-emerald-500/30 block space-y-1';
      resultBox.innerHTML = `
        <div class="font-bold flex items-center gap-1.5"><span>✅</span> ¡Correo de prueba enviado con éxito!</div>
        <div class="text-[11px] text-slate-300">Entregado a: <strong>${data.recipient}</strong>. Revisa tu bandeja de entrada o spam.</div>
      `;
      showToast('¡Correo de prueba enviado con éxito!', 'success');
      loadEmailLogs();
    } else {
      resultBox.className = 'p-3 rounded-xl text-xs bg-rose-500/10 text-rose-300 border border-rose-500/30 block';
      resultBox.innerHTML = `<strong>⚠️ Error:</strong> ${data.detail || 'No se pudo enviar el correo.'}`;
      showToast(data.detail || 'Error al enviar correo', 'error');
      loadEmailLogs();
    }
  } catch (err) {
    if (resultBox) {
      resultBox.className = 'p-3 rounded-xl text-xs bg-rose-500/10 text-rose-300 border border-rose-500/30 block';
      resultBox.innerHTML = `<strong>⚠️ Error de conexión:</strong> ${err.message || 'No se pudo contactar con el backend.'}`;
    }
    showToast('Error de conexión', 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<span>🚀</span> Enviar Correo de Prueba (Depuración)';
    }
  }
}

// -----------------------------------------------------------------------------
// AUTOMATIONS
// -----------------------------------------------------------------------------
async function loadAutomations() {
  const container = document.getElementById('automations-list');
  if (!container) return;
  try {
    const res = await fetch(getApiUrl('/api/settings/automations'));
    if (!res.ok) return;
    const list = await res.json();
    cachedAutomations = list;

    if (list.length === 0) {
      container.innerHTML = `<div class="text-center py-6 text-slate-500 text-xs">No hay automatizaciones creadas. Haz clic en "+ Nueva Automatización" para crear una.</div>`;
      return;
    }

    container.innerHTML = list.map(a => {
      const triggerBadge = a.trigger_type === 'session_finished'
        ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/10 text-indigo-300 border border-indigo-500/30">🏁 Al Finalizar Sesión</span>`
        : (a.trigger_type === 'monthly'
          ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-300 border border-amber-500/30">📅 Mensual (1º de mes)</span>`
          : `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/10 text-blue-300 border border-blue-500/30">📆 Semanal</span>`);

      const contentLabel = a.content_type === 'session_summary' ? 'Resumen de Sesión' : (a.content_type === 'global_leaderboard' ? 'Leaderboard Global' : 'Resumen Mensual');
      const recipientsLabel = a.target_recipients === 'session_participants' ? '👥 Participantes de la sesión' : (a.target_recipients === 'all_players' ? '🌐 Todos los jugadores con correo' : `✉️ ${a.custom_emails || 'Personalizado'}`);

      const activeBadge = a.is_active
        ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">Activa</span>`
        : `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-slate-500 border border-slate-700">Inactiva</span>`;

      return `
        <div class="p-4 rounded-xl bg-slate-950/60 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div class="space-y-1.5 min-w-0">
            <div class="flex items-center gap-2 flex-wrap">
              <strong class="text-white text-sm font-bold">${a.name}</strong>
              ${triggerBadge}
              ${activeBadge}
            </div>
            <div class="text-xs text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>📄 Contenido: <strong class="text-slate-300">${contentLabel}</strong></span>
              <span>🎨 Plantilla: <strong class="text-indigo-300">${a.template_name || a.template_id}</strong></span>
              <span>📫 Destinatarios: <strong class="text-slate-300">${recipientsLabel}</strong></span>
            </div>
            ${a.last_triggered_at ? `<div class="text-[10px] text-slate-500">Último disparo: ${new Date(a.last_triggered_at).toLocaleString()}</div>` : ''}
          </div>

          <div class="flex items-center gap-1.5 flex-wrap flex-shrink-0">
            <button onclick="toggleAutomation(${a.id})" class="px-2.5 py-1 rounded-lg ${a.is_active ? 'bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'} text-xs font-semibold transition" title="Activar/Desactivar">
              ${a.is_active ? '🟢 Activa' : '⚪ Inactiva'}
            </button>
            <button onclick="executeAutomationNow(${a.id})" class="p-1.5 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 text-xs font-semibold transition" title="Ejecutar prueba ahora">
              ▶️ Probar
            </button>
            <button onclick="openEditAutomationModal(${a.id})" class="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition" title="Editar automatización">
              ✏️
            </button>
            <button onclick="duplicateAutomation(${a.id})" class="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition" title="Duplicar/Copiar">
              📋
            </button>
            <button onclick="deleteAutomation(${a.id})" class="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/50 hover:text-rose-400 text-slate-500 text-xs transition" title="Eliminar automatización">
              🗑️
            </button>
          </div>
        </div>
      `;
    }).join('');
  } catch (err) {
    console.error('Error loading automations:', err);
  }
}

async function populateTemplatesDropdown(selectedId = '') {
  const select = document.getElementById('automation-template');
  if (!select) return;
  await loadTemplates();
  select.innerHTML = cachedTemplates.map(t => `<option value="${t.id}" ${t.id === selectedId ? 'selected' : ''}>${t.name}</option>`).join('');
}

function toggleCustomEmailsField() {
  const select = document.getElementById('automation-recipients');
  const container = document.getElementById('automation-custom-emails-container');
  if (select && container) {
    container.className = select.value === 'custom' ? 'block' : 'hidden';
  }
}

async function openCreateAutomationModal() {
  document.getElementById('automation-id').value = '';
  document.getElementById('modal-automation-title').textContent = 'Nueva Automatización';
  document.getElementById('automation-name').value = '';
  document.getElementById('automation-trigger').value = 'session_finished';
  document.getElementById('automation-content').value = 'session_summary';
  document.getElementById('automation-recipients').value = 'session_participants';
  document.getElementById('automation-custom-emails').value = '';
  document.getElementById('automation-is-active').checked = true;
  await populateTemplatesDropdown();
  toggleCustomEmailsField();
  openModal('modal-automation');
}

async function openEditAutomationModal(id) {
  const auto = cachedAutomations.find(a => a.id === id);
  if (!auto) return;
  document.getElementById('automation-id').value = auto.id;
  document.getElementById('modal-automation-title').textContent = 'Editar Automatización';
  document.getElementById('automation-name').value = auto.name;
  document.getElementById('automation-trigger').value = auto.trigger_type;
  document.getElementById('automation-content').value = auto.content_type;
  document.getElementById('automation-recipients').value = auto.target_recipients;
  document.getElementById('automation-custom-emails').value = auto.custom_emails || '';
  document.getElementById('automation-is-active').checked = Boolean(auto.is_active);
  await populateTemplatesDropdown(auto.template_id);
  toggleCustomEmailsField();
  openModal('modal-automation');
}

async function handleSaveAutomation(e) {
  e.preventDefault();
  const id = document.getElementById('automation-id').value;
  const name = document.getElementById('automation-name').value.trim();
  const trigger_type = document.getElementById('automation-trigger').value;
  const content_type = document.getElementById('automation-content').value;
  const template_id = document.getElementById('automation-template').value;
  const target_recipients = document.getElementById('automation-recipients').value;
  const custom_emails = document.getElementById('automation-custom-emails').value.trim();
  const is_active = document.getElementById('automation-is-active').checked;

  if (!name) {
    showToast('El nombre de la automatización es requerido', 'error');
    return;
  }

  const payload = {
    name,
    trigger_type,
    content_type,
    template_id,
    target_recipients,
    custom_emails,
    is_active
  };

  try {
    const url = id ? `/api/settings/automations/${id}` : '/api/settings/automations';
    const method = id ? 'PUT' : 'POST';
    const res = await fetch(getApiUrl(url), {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (res.ok) {
      closeModal('modal-automation');
      showToast(id ? 'Automatización actualizada' : 'Automatización creada', 'success');
      loadAutomations();
    } else {
      showToast('Error al guardar automatización', 'error');
    }
  } catch (err) {
    showToast('Error de conexión', 'error');
  }
}

async function toggleAutomation(id) {
  try {
    const res = await fetch(getApiUrl(`/api/settings/automations/${id}/toggle`), { method: 'POST' });
    if (res.ok) {
      loadAutomations();
      showToast('Estado de automatización actualizado', 'success');
    }
  } catch (err) {
    showToast('Error al cambiar estado', 'error');
  }
}

async function duplicateAutomation(id) {
  try {
    const res = await fetch(getApiUrl(`/api/settings/automations/${id}/duplicate`), { method: 'POST' });
    if (res.ok) {
      loadAutomations();
      showToast('Automatización copiada con éxito', 'success');
    }
  } catch (err) {
    showToast('Error al duplicar automatización', 'error');
  }
}

async function deleteAutomation(id) {
  if (!confirm('¿Seguro que deseas eliminar esta automatización?')) return;
  try {
    const res = await fetch(getApiUrl(`/api/settings/automations/${id}`), { method: 'DELETE' });
    if (res.ok) {
      loadAutomations();
      showToast('Automatización eliminada', 'success');
    }
  } catch (err) {
    showToast('Error al eliminar automatización', 'error');
  }
}

async function executeAutomationNow(id) {
  showToast('Ejecutando automatización...', 'info');
  try {
    const res = await fetch(getApiUrl(`/api/settings/automations/${id}/execute`), { method: 'POST' });
    const data = await res.json();
    if (res.ok) {
      showToast('¡Automatización ejecutada con éxito!', 'success');
      loadAutomations();
      loadEmailLogs();
    } else {
      showToast(data.detail || 'Error al ejecutar', 'error');
    }
  } catch (err) {
    showToast('Error de conexión al ejecutar automatización', 'error');
  }
}

// -----------------------------------------------------------------------------
// TEMPLATES
// -----------------------------------------------------------------------------
async function loadTemplates() {
  const container = document.getElementById('templates-grid');
  try {
    const res = await fetch(getApiUrl('/api/settings/templates'));
    if (!res.ok) return;
    const list = await res.json();
    cachedTemplates = list;

    if (!container) return;

    if (list.length === 0) {
      container.innerHTML = `<div class="col-span-2 text-center py-6 text-slate-500 text-xs">No hay plantillas registradas.</div>`;
      return;
    }

    container.innerHTML = list.map(t => {
      const badges = [];
      if (t.include_podium) badges.push('<span class="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-300 text-[10px] font-semibold">👑 Podio</span>');
      if (t.include_standings) badges.push('<span class="px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-300 text-[10px] font-semibold">📊 Puntos</span>');
      if (t.include_matches) badges.push('<span class="px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-300 text-[10px] font-semibold">📜 Partidas</span>');
      if (t.include_metrics) badges.push('<span class="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-300 text-[10px] font-semibold">🏎️ Karts</span>');

      return `
        <div class="p-4 sm:p-5 rounded-2xl bg-slate-950/60 border border-slate-800 flex flex-col justify-between space-y-3 shadow-sm">
          <div class="space-y-2">
            ${t.banner_url ? `<div class="w-full h-24 rounded-xl overflow-hidden bg-slate-900 border border-slate-800/80 mb-2"><img src="${t.banner_url}" class="w-full h-full object-cover" alt="Banner" onerror="this.parentElement.style.display='none'"></div>` : ''}
            <div class="flex items-center justify-between gap-2">
              <h3 class="font-bold text-white text-sm sm:text-base">${t.name}</h3>
              <span class="text-[10px] text-slate-500 font-mono">${t.id}</span>
            </div>
            <div class="text-xs text-slate-400 font-medium">Asunto: <span class="text-indigo-300">${t.subject_template}</span></div>
            ${t.intro_text ? `<div class="text-[11px] text-slate-500 italic truncate">${t.intro_text}</div>` : ''}
            <div class="flex flex-wrap gap-1.5 pt-1">${badges.join(' ')}</div>
          </div>

          <div class="pt-2 border-t border-slate-800/80 flex items-center justify-between">
            <span class="text-[10px] text-slate-500 truncate max-w-[170px]" title="${t.banner_url || 'Estándar'}">Banner: ${t.banner_url || 'Estándar'}</span>
            <button onclick="openEditTemplateModal('${t.id}')" class="px-3 py-1.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 text-xs font-semibold transition flex items-center gap-1">
              <span>✏️</span> Editar Plantilla
            </button>
          </div>
        </div>
      `;
    }).join('');
  } catch (err) {
    console.error('Error loading templates:', err);
  }
}

function insertVariableToSubject(varName) {
  const inp = document.getElementById('template-subject');
  if (inp) {
    inp.value += ' ' + varName;
    inp.focus();
  }
}

function updateTemplateBannerPreview(url) {
  const box = document.getElementById('template-banner-preview-box');
  const img = document.getElementById('template-banner-preview-img');
  if (!box || !img) return;
  const cleanUrl = (url || '').trim();
  if (cleanUrl) {
    img.src = cleanUrl;
    box.classList.remove('hidden');
  } else {
    box.classList.add('hidden');
  }
}

async function openEditTemplateModal(templateId) {
  const t = cachedTemplates.find(x => x.id === templateId);
  if (!t) return;
  document.getElementById('edit-template-id').value = t.id;
  document.getElementById('template-name').value = t.name;
  document.getElementById('template-subject').value = t.subject_template;
  const bannerUrl = t.banner_url || 'static/img/banner_mario_kart.jpg';
  document.getElementById('template-banner-url').value = bannerUrl;
  updateTemplateBannerPreview(bannerUrl);
  document.getElementById('template-intro').value = t.intro_text || '';
  document.getElementById('template-include-podium').checked = Boolean(t.include_podium);
  document.getElementById('template-include-standings').checked = Boolean(t.include_standings);
  document.getElementById('template-include-matches').checked = Boolean(t.include_matches);
  document.getElementById('template-include-metrics').checked = Boolean(t.include_metrics);
  document.getElementById('template-footer').value = t.footer_text || '';
  openModal('modal-template');
}

async function handleSaveTemplate(e) {
  e.preventDefault();
  const templateId = document.getElementById('edit-template-id').value;
  const name = document.getElementById('template-name').value.trim();
  const subject_template = document.getElementById('template-subject').value.trim();
  const banner_url = document.getElementById('template-banner-url').value.trim() || 'static/img/email_banner.jpg';
  const intro_text = document.getElementById('template-intro').value.trim();
  const include_podium = document.getElementById('template-include-podium').checked;
  const include_standings = document.getElementById('template-include-standings').checked;
  const include_matches = document.getElementById('template-include-matches').checked;
  const include_metrics = document.getElementById('template-include-metrics').checked;
  const footer_text = document.getElementById('template-footer').value.trim();

  try {
    const res = await fetch(getApiUrl(`/api/settings/templates/${templateId}`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        subject_template,
        banner_url,
        intro_text,
        include_podium,
        include_standings,
        include_matches,
        include_metrics,
        footer_text
      })
    });

    if (res.ok) {
      closeModal('modal-template');
      showToast('Plantilla guardada con éxito', 'success');
      loadTemplates();
    } else {
      showToast('Error al guardar plantilla', 'error');
    }
  } catch (err) {
    showToast('Error de conexión', 'error');
  }
}

// -----------------------------------------------------------------------------
// LOGS
// -----------------------------------------------------------------------------
async function loadEmailLogs() {
  const tbody = document.getElementById('email-logs-table-body');
  if (!tbody) return;
  try {
    const res = await fetch(getApiUrl('/api/settings/email/logs?limit=40'));
    if (!res.ok) return;
    const logs = await res.json();

    if (logs.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" class="text-center py-6 text-slate-500 font-sans">No hay registros de envío recientes.</td></tr>`;
      return;
    }

    tbody.innerHTML = logs.map(l => {
      const isOk = l.status === 'sent';
      const statusBadge = isOk
        ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">✔ Enviado</span>`
        : `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-400 border border-rose-500/30" title="${l.error_message || ''}">✖ Falló</span>`;

      return `
        <tr class="hover:bg-slate-900/60">
          <td class="py-2 px-3 text-slate-400 text-[10px]">${new Date(l.created_at).toLocaleString([], {month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit'})}</td>
          <td class="py-2 px-3 text-white font-medium truncate max-w-[140px]" title="${l.recipient}">${l.recipient}</td>
          <td class="py-2 px-3 text-slate-300 truncate max-w-[160px]" title="${l.subject}">${l.subject}</td>
          <td class="py-2 px-3 text-indigo-400 text-[10px] font-sans">${l.trigger_type}</td>
          <td class="py-2 px-3 text-right">${statusBadge}</td>
        </tr>
      `;
    }).join('');
  } catch (err) {
    console.error('Error loading email logs:', err);
  }
}

async function handleClearEmailLogs() {
  if (!confirm('¿Deseas limpiar todos los registros del historial de envíos?')) return;
  try {
    const res = await fetch(getApiUrl('/api/settings/email/logs'), { method: 'DELETE' });
    if (res.ok) {
      loadEmailLogs();
      showToast('Historial de logs limpiado', 'success');
    }
  } catch (err) {
    showToast('Error al limpiar logs', 'error');
  }
}

// =============================================================================
// ACTIVE MATCH / RACE / TURN AUTO-SAVE & RESUME
// =============================================================================
const LOCAL_ACTIVE_DRAFT_PREFIX = 'scoreboard_active_draft_v1_';
let activeDraftSaveTimer = null;

function getLocalActiveDraft(sessionId) {
  if (!sessionId) return null;
  try {
    const raw = localStorage.getItem(`${LOCAL_ACTIVE_DRAFT_PREFIX}${sessionId}`);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (err) {
    return null;
  }
}

function setLocalActiveDraft(sessionId, payload) {
  if (!sessionId || !payload) return;
  try {
    localStorage.setItem(`${LOCAL_ACTIVE_DRAFT_PREFIX}${sessionId}`, JSON.stringify(payload));
  } catch (err) {
    // Ignore storage quota errors
  }
}

function clearLocalActiveDraft(sessionId) {
  if (!sessionId) return;
  try {
    localStorage.removeItem(`${LOCAL_ACTIVE_DRAFT_PREFIX}${sessionId}`);
  } catch (err) {
    // Ignore
  }
}

function setAutosaveStatus(text, state = 'saved') {
  const clsMap = {
    saved: 'text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/25',
    saving: 'text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/25',
    error: 'text-[10px] font-semibold px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/25',
  };
  ['capture-autosave-status', 'board-autosave-status'].forEach(elId => {
    const el = document.getElementById(elId);
    if (el) {
      el.textContent = text;
      el.className = clsMap[state] || clsMap.saved;
    }
  });
}

function buildCurrentActiveDraftPayload() {
  if (!currentRecordingSession) return null;
  const modalEl = document.getElementById('modal-match');
  if (!modalEl || modalEl.classList.contains('hidden')) return null;

  const captureEl = document.getElementById('match-step-capture');
  if (captureEl && !captureEl.classList.contains('hidden') && captureState && Array.isArray(captureState.races)) {
    return {
      session_id: currentRecordingSession.id,
      editing_match_id: currentEditingMatchId || null,
      game_mode: currentMatchGame?.game_mode || 'racing',
      match_type: captureState.matchType || '',
      selected_player_ids: Array.from(currentSelectedPlayerIds || []),
      draft_state: captureState,
    };
  }

  const boardEl = document.getElementById('match-step-board-capture');
  if (boardEl && !boardEl.classList.contains('hidden') && typeof boardCaptureState !== 'undefined' && boardCaptureState) {
    return {
      session_id: currentRecordingSession.id,
      editing_match_id: boardCaptureState.editingMatchId || null,
      game_mode: 'board_turn',
      match_type: boardCaptureState.matchType || '',
      selected_player_ids: Array.from(currentSelectedPlayerIds || []),
      draft_state: boardCaptureState,
    };
  }

  return null;
}

function scheduleActiveMatchDraftSave(immediate = false) {
  const payload = buildCurrentActiveDraftPayload();
  if (!payload || !payload.session_id) return;

  setLocalActiveDraft(payload.session_id, payload);
  setAutosaveStatus('⏳ Guardando...', 'saving');

  if (activeDraftSaveTimer) {
    clearTimeout(activeDraftSaveTimer);
    activeDraftSaveTimer = null;
  }

  if (immediate) {
    flushActiveMatchDraftNow(false);
    return;
  }

  activeDraftSaveTimer = setTimeout(() => {
    activeDraftSaveTimer = null;
    flushActiveMatchDraftNow(false);
  }, 300);
}

async function flushActiveMatchDraftNow(keepalive = false) {
  const payload = buildCurrentActiveDraftPayload();
  if (!payload || !payload.session_id) return;

  setLocalActiveDraft(payload.session_id, payload);
  const bodyStr = JSON.stringify({
    editing_match_id: payload.editing_match_id,
    game_mode: payload.game_mode,
    match_type: payload.match_type,
    selected_player_ids: payload.selected_player_ids,
    draft_state: payload.draft_state,
  });

  try {
    const res = await fetch(getApiUrl(`/api/sessions/${payload.session_id}/active-match`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: bodyStr,
      keepalive: Boolean(keepalive),
    });
    if (res.ok) {
      const data = await res.json();
      if (currentRecordingSession && currentRecordingSession.id === payload.session_id) {
        currentRecordingSession.active_draft = data.active_draft || payload;
      }
      setAutosaveStatus('💾 Guardado', 'saved');
    } else {
      setAutosaveStatus('💾 Guardado local', 'saving');
    }
  } catch (err) {
    setAutosaveStatus('💾 Guardado local', 'saving');
  }
}

async function discardActiveMatchDraft(sessionId, refreshModal = false) {
  if (!sessionId) return;
  if (!confirm('¿Descartar la partida en curso guardada? Se perderán las carreras/turnos no finalizados.')) return;

  clearLocalActiveDraft(sessionId);
  try {
    await fetch(getApiUrl(`/api/sessions/${sessionId}/active-match`), { method: 'DELETE' });
  } catch (err) {
    console.error('Error discarding draft:', err);
  }

  if (currentRecordingSession && currentRecordingSession.id === sessionId) {
    currentRecordingSession.active_draft = null;
    if (!refreshModal) {
      renderSessionDetail(currentRecordingSession);
    }
  }
  if (refreshModal) {
    const banner = document.getElementById('match-config-draft-banner');
    if (banner) banner.classList.add('hidden');
  }
  showToast('Partida en curso descartada', 'info');
}

async function resumeActiveMatchDraft(sessionId) {
  if (!sessionId) return;
  let session = currentRecordingSession && currentRecordingSession.id === sessionId ? currentRecordingSession : null;
  if (!session) {
    try {
      const res = await fetch(getApiUrl(`/api/sessions/${sessionId}`));
      if (res.ok) session = await res.json();
    } catch (err) {
      console.error('Error fetching session for resume:', err);
    }
  }
  if (!session) return;

  const draft = session.active_draft || getLocalActiveDraft(sessionId);
  if (!draft || !draft.draft_state) {
    showToast('No se encontró ninguna partida en curso para reanudar', 'error');
    return;
  }

  currentEditingMatchId = draft.editing_match_id || null;
  const ds = draft.draft_state;
  const game = await prepareMatchModalBase(session, draft.match_type || ds.matchType, ds.ruleValues || {});

  currentSelectedPlayerIds = new Set(
    (draft.selected_player_ids || []).filter(pid => session.players.some(p => p.id === pid))
  );
  if (currentSelectedPlayerIds.size === 0) {
    session.players.forEach(p => currentSelectedPlayerIds.add(p.id));
  }

  const isBoardDraft = draft.game_mode === 'board_turn' || (typeof isBoardTurnGame === 'function' && isBoardTurnGame(game));
  if (isBoardDraft && typeof resumeBoardCaptureFromDraft === 'function') {
    openModal('modal-match');
    resumeBoardCaptureFromDraft(ds);
    showToast('Partida de tablero reanudada', 'success');
    return;
  }

  captureState = {
    ...ds,
    races: Array.isArray(ds.races) ? ds.races : [],
  };

  document.getElementById('match-modal-title').innerHTML = currentEditingMatchId
    ? `<span>✏️</span> Editando Partida en Curso`
    : `<span>🏁</span> Partida #${session.matches.length + 1} (En Curso)`;
  document.getElementById('match-modal-subtitle').textContent = `Juego: ${game.name} · ${session.title}`;

  openModal('modal-match');
  showMatchModalStep('capture');
  renderCaptureRaceStep();
  setAutosaveStatus('💾 Guardado', 'saved');
  showToast('Partida reanudada exactamente donde la dejaste', 'success');
}

window.addEventListener('beforeunload', () => {
  flushActiveMatchDraftNow(true);
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    flushActiveMatchDraftNow(true);
  }
});
