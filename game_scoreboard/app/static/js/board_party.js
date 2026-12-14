// =============================================================================
// BOARD TURN-BY-TURN ENGINE (MARIO PARTY SUPERSTARS / JAMBOREE / CUSTOM BOARDS)
// =============================================================================

const BOARD_SPACE_TYPES = [
  { id: 'blue', label: 'Azul', emoji: '🔵', defaultCoins: 3, badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/40' },
  { id: 'red', label: 'Roja', emoji: '🔴', defaultCoins: -3, badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40' },
  { id: 'lucky', label: 'Suerte', emoji: '🟢', defaultCoins: 7, badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
  { id: 'unlucky', label: 'Mala Suerte', emoji: '🟣', defaultCoins: -5, badgeClass: 'bg-purple-500/20 text-purple-300 border-purple-500/40' },
  { id: 'event', label: 'Evento ?', emoji: '❓', defaultCoins: 0, badgeClass: 'bg-teal-500/20 text-teal-300 border-teal-500/40' },
  { id: 'item', label: 'Objeto', emoji: '🎒', defaultCoins: 0, badgeClass: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40' },
  { id: 'vs', label: 'VS / Duelo', emoji: '⚔️', defaultCoins: 0, badgeClass: 'bg-orange-500/20 text-orange-300 border-orange-500/40' },
  { id: 'bowser', label: 'Bowser', emoji: '🐢', defaultCoins: -10, badgeClass: 'bg-red-600/25 text-red-300 border-red-500/50' },
  { id: 'bank', label: 'Banco', emoji: '🏦', defaultCoins: -3, badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40' },
  { id: 'boo', label: 'Boo', emoji: '👻', defaultCoins: 0, badgeClass: 'bg-slate-600/30 text-slate-200 border-slate-500/50' },
  { id: 'shop', label: 'Tienda', emoji: '🛍️', defaultCoins: 0, badgeClass: 'bg-pink-500/20 text-pink-300 border-pink-500/40' },
  { id: 'star_event', label: 'Estrella / Especial', emoji: '⭐', defaultCoins: 0, badgeClass: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40' },
];

const BOARD_SPACE_MAP = Object.fromEntries(BOARD_SPACE_TYPES.map(s => [s.id, s]));

const MARIO_PARTY_ITEMS = [
  'Champiñón',
  'Doble Dado',
  'Triple Dado',
  'Dado Personalizado',
  'Dado Maldito',
  'Tubería Dorada',
  'Bloque de Teletransporte',
  'Campana de Boo',
  'Guante de Duelo',
  'Cofre Saqueador',
  'Espejo de Intercambio',
  'Silbato Chomp',
  'Llave Esqueleto',
  'Bolsa de Objetos',
  'Bloque Oculto',
  'Bloque Turbodado',
  'Boleto de Tienda',
  'Trampa de Monedas',
  'Trampa de Estrellas',
  'Boleto de Estrella',
];

let boardCaptureState = null;
let boardDetailChartInstance = null;

function isBoardTurnGame(game) {
  if (!game) return false;
  if (game.game_mode === 'board_turn') return true;
  if (game.scoring_type === 'stars_coins') return true;
  const id = (game.id || '').toLowerCase();
  const name = (game.name || '').toLowerCase();
  return id.includes('mario_party') || name.includes('mario party');
}

function getGameById(gameId) {
  if (!gameId || !Array.isArray(cachedGames)) return null;
  return cachedGames.find(g => g.id === gameId) || null;
}

// -----------------------------------------------------------------------------
// GAMES CATALOG NAVIGATION HELPERS
// -----------------------------------------------------------------------------
function onNewGameModeChange() {
  const mode = document.getElementById('game-mode-select')?.value;
  const scoringSel = document.getElementById('game-scoring-type');
  const matchTypesInp = document.getElementById('game-match-types');
  if (!scoringSel || !matchTypesInp) return;

  if (mode === 'board_turn') {
    scoringSel.value = 'stars_coins';
    if (matchTypesInp.value === 'Partida Normal, Torneo') {
      matchTypesInp.value = 'Tablero Mario Party, Tablero Equipos';
    }
  } else if (mode === 'racing') {
    scoringSel.value = 'points_high';
    if (matchTypesInp.value === 'Partida Normal, Torneo') {
      matchTypesInp.value = 'Torneo / Copa Completa, Carrera Individual';
    }
  }
}

function openGameLeaderboard(gameId) {
  switchTab('dashboard');
  const filter = document.getElementById('dash-game-filter');
  if (filter) {
    filter.value = gameId;
  }
  loadDashboard();
}

function startNewSessionForGame(gameId) {
  switchTab('sessions');
  const gameSel = document.getElementById('session-game-select');
  if (gameSel) {
    gameSel.value = gameId;
  }
  const game = getGameById(gameId);
  const titleInp = document.getElementById('session-title');
  if (titleInp && game) {
    const dateStr = new Date().toLocaleDateString('es-ES', { weekday: 'short', month: 'short', day: 'numeric' });
    titleInp.value = `${game.name} · ${dateStr}`;
  }
  const card = document.getElementById('session-create-card');
  if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// -----------------------------------------------------------------------------
// DEDICATED MARIO PARTY / BOARD LEADERBOARD & ANALYTICS
// -----------------------------------------------------------------------------
function restoreStandardLeaderboardHeader() {
  const headRow = document.getElementById('leaderboard-head-row');
  const subHint = document.getElementById('leaderboard-sub-hint');
  const qualHint = document.getElementById('leaderboard-qual-hint');
  if (headRow) {
    headRow.innerHTML = `
      <th class="py-2.5 px-3 w-10 text-center">#</th>
      <th class="py-2.5 px-2 w-12 text-center" title="Estado de calificación">Est.</th>
      <th class="py-2.5 px-3">Piloto</th>
      <th class="py-2.5 px-3 text-right text-indigo-300">Rating</th>
      <th class="py-2.5 px-3 text-right">Skill Elo</th>
      <th class="py-2.5 px-3 text-right">Pts/Carrera</th>
      <th class="py-2.5 px-3 text-right">Dominio H2H</th>
      <th class="py-2.5 px-3 text-right">Win % (Pond.)</th>
      <th class="py-2.5 px-3 text-right">Carreras</th>
    `;
  }
  if (subHint) {
    subHint.innerHTML = `<strong class="text-slate-200">Estado Actual</strong> · Haz click en cualquier piloto para ver sus estadísticas y desglose del Rating.`;
  }
  if (qualHint) {
    qualHint.textContent = '✓ Clasificado (≥3 copas y ≥30 carr.) · ⏳ En calificación';
  }
}

function renderBoardLeaderboard(data) {
  const headRow = document.getElementById('leaderboard-head-row');
  const subHint = document.getElementById('leaderboard-sub-hint');
  const qualHint = document.getElementById('leaderboard-qual-hint');
  const tbody = document.getElementById('leaderboard-body');

  if (headRow) {
    headRow.innerHTML = `
      <th class="py-2.5 px-3 w-10 text-center">#</th>
      <th class="py-2.5 px-3">Jugador</th>
      <th class="py-2.5 px-3 text-right text-amber-300">Rating MP</th>
      <th class="py-2.5 px-3 text-right">Skill Elo</th>
      <th class="py-2.5 px-3 text-right text-yellow-300">⭐ Estrellas</th>
      <th class="py-2.5 px-3 text-right text-amber-200">🪙 Monedas</th>
      <th class="py-2.5 px-3 text-right text-sky-300">🎲 Dado Prom</th>
      <th class="py-2.5 px-3 text-right text-indigo-300">🕹️ Minijuegos</th>
      <th class="py-2.5 px-3 text-right">Win %</th>
      <th class="py-2.5 px-3 text-right">Partidas</th>
    `;
  }
  if (subHint) {
    subHint.innerHTML = `<strong class="text-amber-300">⭐ Leaderboard Mario Party</strong> · Ranking basado en Elo (Estrellas→Monedas), Eficiencia de Estrellas y Victorias.`;
  }
  if (qualHint) {
    qualHint.textContent = '45% Elo · 35% Estrellas/15t · 20% Victorias';
  }

  if (!tbody) return;
  if (!data || data.length === 0) {
    tbody.innerHTML = `<tr><td colspan="10" class="text-center py-8 text-slate-500">Aún no hay partidas de tablero registradas para este juego. ¡Inicia una sesión y registra turno a turno!</td></tr>`;
    return;
  }

  tbody.innerHTML = data.map((r, idx) => {
    const rank = idx + 1;
    const rankBadge = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `#${rank}`;
    const avatarHtml = r.avatar_url
      ? `<img src="${getApiUrl(r.avatar_url)}" class="w-8 h-8 rounded-full object-cover border" style="border-color: ${r.color_hex}">`
      : `<div class="w-8 h-8 rounded-full flex items-center justify-center font-bold text-white text-xs" style="background-color: ${r.color_hex}">${(r.name || '?').substring(0, 2).toUpperCase()}</div>`;

    const ratingVal = typeof r.rating === 'number' ? r.rating.toFixed(1) : '0.0';
    const ratingBadgeClass = r.rating >= 70
      ? 'bg-amber-500/20 text-amber-300 border-amber-400/40'
      : r.rating >= 50
        ? 'bg-indigo-500/15 text-indigo-300 border-indigo-400/30'
        : 'bg-slate-800 text-slate-300 border-slate-700';

    return `
      <tr onclick="openPlayerProfile(${r.player_id})" class="hover:bg-amber-500/10 cursor-pointer transition group">
        <td class="py-3 px-3 text-center font-black text-slate-300">${rankBadge}</td>
        <td class="py-3 px-3">
          <div class="flex items-center gap-2.5">
            ${avatarHtml}
            <div class="min-w-0">
              <div class="font-bold text-white text-sm group-hover:text-amber-300 transition truncate">${r.nickname || r.name}</div>
              <div class="text-[11px] text-slate-400 truncate">${r.wins || 0} 🥇 · ${r.items_used || 0} 🎒 usados</div>
            </div>
          </div>
        </td>
        <td class="py-3 px-3 text-right">
          <span class="inline-block px-2.5 py-0.5 rounded-lg border font-black text-sm om-mono ${ratingBadgeClass}">${ratingVal}</span>
        </td>
        <td class="py-3 px-3 text-right font-mono text-purple-300 font-semibold">${r.skill_elo || 1500}</td>
        <td class="py-3 px-3 text-right font-mono">
          <span class="font-black text-yellow-300">${r.total_stars || 0}</span>
          <span class="text-[10px] text-slate-400 block">${(r.avg_stars || 0).toFixed(1)}/part.</span>
        </td>
        <td class="py-3 px-3 text-right font-mono">
          <span class="font-bold text-amber-200">${r.total_coins || 0}</span>
          <span class="text-[10px] text-slate-400 block">${(r.avg_coins || 0).toFixed(0)}/part.</span>
        </td>
        <td class="py-3 px-3 text-right font-mono text-sky-300 font-bold">${r.avg_dice ? r.avg_dice.toFixed(1) : '—'}</td>
        <td class="py-3 px-3 text-right font-mono text-indigo-300 font-semibold">${r.minigames_won || 0}</td>
        <td class="py-3 px-3 text-right">
          <span class="px-2 py-0.5 rounded-full text-xs font-semibold om-mono ${(r.win_rate || 0) >= 40 ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30' : 'bg-slate-800/80 text-slate-400'}">${(r.win_rate || 0).toFixed(1)}%</span>
        </td>
        <td class="py-3 px-3 text-right font-mono text-slate-400 text-xs">${r.matches_played || 0} <span class="text-slate-500">(${r.turns_played || 0}t)</span></td>
      </tr>
    `;
  }).join('');
}

function renderBoardAnalytics(data) {
  const boardsEl = document.getElementById('dash-board-stats-list');
  const telemetryEl = document.getElementById('dash-board-turn-telemetry');
  if (!boardsEl || !telemetryEl) return;

  const boards = (data && data.boards) || [];
  if (boards.length === 0) {
    boardsEl.innerHTML = `<div class="text-center py-6 text-slate-500 text-xs">Aún no hay partidas registradas en tableros para este juego.</div>`;
  } else {
    boardsEl.innerHTML = boards.map(b => {
      const leader = b.leader;
      const playersChips = (b.players || []).slice(0, 4).map(p => `
        <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-900 border border-slate-800 text-[10px]">
          <span class="w-1.5 h-1.5 rounded-full" style="background-color: ${p.color_hex}"></span>
          <strong class="text-slate-200">${p.nickname}</strong>
          <span class="text-yellow-300 font-mono">${p.avg_stars}⭐</span>
          <span class="text-emerald-400 font-mono">${p.wins}🥇</span>
        </span>
      `).join('');
      return `
        <div class="p-3 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <div class="font-bold text-white text-xs sm:text-sm truncate">${b.board_name}</div>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 om-mono">${b.times_played} part.</span>
          </div>
          ${leader ? `<div class="text-[11px] text-amber-300">👑 Rey del Tablero: <strong>${leader.nickname}</strong> (${leader.wins} vic. · ${leader.avg_stars}⭐ prom.)</div>` : ''}
          <div class="flex flex-wrap gap-1.5">${playersChips}</div>
        </div>
      `;
    }).join('');
  }

  const pStats = (data && data.player_turn_stats) || [];
  const spaces = (data && data.space_distribution) || [];
  const topItems = (data && data.top_items_used) || [];

  if (pStats.length === 0 && spaces.length === 0) {
    telemetryEl.innerHTML = `<div class="text-center py-6 text-slate-500 text-xs">Registra turnos en Modo Captura Turno a Turno para ver telemetría de dados, casillas y objetos.</div>`;
    return;
  }

  const playerRowsHtml = pStats.map(pt => `
    <tr class="border-b border-slate-800/60 last:border-0">
      <td class="py-2 px-2.5 font-bold text-white flex items-center gap-1.5">
        <span class="w-2 h-2 rounded-full" style="background-color: ${pt.color_hex}"></span>
        <span>${pt.nickname}</span>
      </td>
      <td class="py-2 px-2 text-center font-mono text-sky-300 font-bold">${pt.avg_dice.toFixed(1)} <span class="text-[10px] text-slate-500">(máx ${pt.max_roll})</span></td>
      <td class="py-2 px-2 text-center font-mono text-yellow-300">${pt.stars_bought}${pt.stars_stolen ? ` <span class="text-purple-300">+${pt.stars_stolen}👻</span>` : ''}${pt.stars_lost ? ` <span class="text-rose-400">-${pt.stars_lost}</span>` : ''}</td>
      <td class="py-2 px-2 text-center font-mono text-indigo-300">${pt.items_used}/${pt.items_gained}</td>
      <td class="py-2 px-2 text-center font-mono text-emerald-300">${pt.lucky_spaces}🟢</td>
      <td class="py-2 px-2 text-center font-mono text-rose-400">${pt.red_spaces + pt.bowser_spaces}🔴</td>
      <td class="py-2 px-2 text-center font-mono text-amber-300">${pt.minigames_won}🕹️</td>
    </tr>
  `).join('');

  const spacesHtml = spaces.slice(0, 8).map(sp => {
    const meta = BOARD_SPACE_MAP[sp.space_type] || { emoji: '⬜', label: sp.space_type, badgeClass: 'bg-slate-800 text-slate-300 border-slate-700' };
    return `
      <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${meta.badgeClass}">
        <span>${meta.emoji}</span>
        <span>${meta.label}</span>
        <span class="font-mono font-black">${sp.count}</span>
        <span class="text-[10px] opacity-75">(${sp.pct}%)</span>
      </span>
    `;
  }).join('');

  const itemsHtml = topItems.length > 0
    ? topItems.map(it => `<span class="px-2 py-0.5 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-200 text-[11px] font-semibold">🎒 ${it.item} <strong class="text-amber-300">×${it.count}</strong></span>`).join('')
    : `<span class="text-[11px] text-slate-500">Sin objetos registrados aún.</span>`;

  telemetryEl.innerHTML = `
    <div class="space-y-1.5">
      <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400 om-mono">🎲 Telemetría por Jugador (Turno a Turno)</div>
      <div class="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/70">
        <table class="w-full text-left text-xs text-slate-300">
          <thead class="bg-slate-900/90 text-[10px] uppercase text-slate-400 border-b border-slate-800 om-mono">
            <tr>
              <th class="py-2 px-2.5">Jugador</th>
              <th class="py-2 px-2 text-center">🎲 Dado</th>
              <th class="py-2 px-2 text-center">⭐ Comp/Rob</th>
              <th class="py-2 px-2 text-center">🎒 Uso/Obt</th>
              <th class="py-2 px-2 text-center">Suerte</th>
              <th class="py-2 px-2 text-center">Roja/Bws</th>
              <th class="py-2 px-2 text-center">Minij.</th>
            </tr>
          </thead>
          <tbody>${playerRowsHtml}</tbody>
        </table>
      </div>
    </div>

    <div class="space-y-1.5">
      <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400 om-mono">🗺️ Distribución de Casillas (${data.total_turn_events || 0} turnos)</div>
      <div class="flex flex-wrap gap-1.5">${spacesHtml}</div>
    </div>

    <div class="space-y-1.5">
      <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400 om-mono">🎒 Objetos Más Usados</div>
      <div class="flex flex-wrap gap-1.5">${itemsHtml}</div>
    </div>
  `;
}

// -----------------------------------------------------------------------------
// TURN-BY-TURN CAPTURE WIZARD (MARIO PARTY)
// -----------------------------------------------------------------------------
function _makeDefaultBoardEvent(playerId, turnOrder) {
  return {
    player_id: playerId,
    turn_order: turnOrder,
    dice_roll: 0,
    space_type: 'blue',
    coins_delta: 0,
    stars_delta: 0,
    item_used: '',
    item_gained: '',
    item_lost: '',
    bought_star: false,
    stole_star: false,
    lost_star: false,
    hidden_block: false,
    jamboree_buddy: false,
    minigame_won: false,
    notes: '',
  };
}

function _makeDefaultBoardTurn(turnNumber, players) {
  return {
    turn_number: turnNumber,
    minigame_type: 'FFA',
    minigame_name: '',
    minigame_winners: [],
    minigame_coins: 10,
    notes: '',
    events: players.map((p, idx) => _makeDefaultBoardEvent(p.id, idx + 1)),
  };
}

function startBoardCaptureMode() {
  if (!currentRecordingSession) return;
  if (currentSelectedPlayerIds.size === 0) {
    showToast('Selecciona al menos un jugador participante antes de iniciar la captura', 'error');
    return;
  }

  collectCurrentRuleValuesFromDOM();
  const matchType = document.getElementById('match-type-select').value;
  const isPractice = document.getElementById('match-is-practice').checked;
  const notes = document.getElementById('match-notes').value;

  const ruleValues = {};
  document.querySelectorAll('[name^="rule_"]').forEach(inp => {
    const key = inp.name.replace('rule_', '');
    ruleValues[key] = inp.value;
  });

  const selectedPlayers = currentRecordingSession.players.filter(p => currentSelectedPlayerIds.has(p.id));
  const playerMetrics = {};
  selectedPlayers.forEach(p => {
    const metricInp = document.querySelector(`[name="metric_${p.id}"]`);
    playerMetrics[p.id] = {
      character: metricInp && metricInp.value ? metricInp.value : '',
    };
  });

  const rawTurnos = ruleValues.turnos || '15 turnos';
  const m = String(rawTurnos).match(/\d+/);
  const totalTurns = m ? Math.max(1, parseInt(m[0], 10)) : 15;

  let turns = [];
  let bonusStars = [];

  // If editing an existing match that already has recorded turns, hydrate them!
  if (currentEditingMatchId) {
    const existingMatch = (currentRecordingSession.matches || []).find(mt => mt.id === currentEditingMatchId);
    if (existingMatch && Array.isArray(existingMatch.turns) && existingMatch.turns.length > 0) {
      turns = existingMatch.turns.map(t => ({
        turn_number: t.turn_number,
        minigame_type: t.minigame_type || 'FFA',
        minigame_name: t.minigame_name || '',
        minigame_winners: Array.isArray(t.minigame_winners) ? [...t.minigame_winners] : [],
        minigame_coins: typeof t.minigame_coins === 'number' ? t.minigame_coins : 10,
        notes: t.notes || '',
        events: selectedPlayers.map((p, idx) => {
          const found = (t.events || []).find(ev => ev.player_id === p.id);
          if (found) {
            return {
              player_id: p.id,
              turn_order: found.turn_order || (idx + 1),
              dice_roll: found.dice_roll || 0,
              space_type: found.space_type || 'blue',
              coins_delta: found.coins_delta || 0,
              stars_delta: found.stars_delta || 0,
              item_used: found.item_used || '',
              item_gained: found.item_gained || '',
              item_lost: found.item_lost || '',
              bought_star: Boolean(found.bought_star),
              stole_star: Boolean(found.stole_star),
              lost_star: Boolean(found.lost_star),
              hidden_block: Boolean(found.hidden_block),
              jamboree_buddy: Boolean(found.jamboree_buddy),
              minigame_won: Boolean(found.minigame_won),
              notes: found.notes || '',
            };
          }
          return _makeDefaultBoardEvent(p.id, idx + 1);
        }),
      }));
      bonusStars = Array.isArray(existingMatch.bonus_stars) ? existingMatch.bonus_stars.map(b => ({ ...b })) : [];
    }
  }

  // Ensure turns array has length >= totalTurns
  while (turns.length < totalTurns) {
    turns.push(_makeDefaultBoardTurn(turns.length + 1, selectedPlayers));
  }

  boardCaptureState = {
    sessionId: currentRecordingSession.id,
    editingMatchId: currentEditingMatchId,
    game: currentMatchGame,
    matchType,
    isPractice,
    notes,
    ruleValues,
    players: selectedPlayers,
    playerMetrics,
    totalTurns: turns.length,
    currentTurnIdx: 0,
    turns,
    bonusStars,
  };

  // Switch modal steps
  document.getElementById('match-step-config').classList.add('hidden');
  document.getElementById('match-step-capture').classList.add('hidden');
  document.getElementById('match-step-finished').classList.add('hidden');
  document.getElementById('match-step-board-capture').classList.remove('hidden');

  const boardName = ruleValues.tablero || matchType;
  document.getElementById('match-modal-title').innerHTML = `<span>🎲</span> Captura Turno a Turno · ${currentMatchGame?.name || 'Mario Party'}`;
  document.getElementById('match-modal-subtitle').textContent = `${boardName} · ${turns.length} turnos`;
  document.getElementById('board-rules-summary').textContent = `${boardName} · ${matchType}`;

  // Populate bonus star player select
  const bonusPlayerSel = document.getElementById('board-bonus-player');
  if (bonusPlayerSel) {
    bonusPlayerSel.innerHTML = selectedPlayers.map(p => `<option value="${p.id}">${p.nickname || p.name}</option>`).join('');
  }
  toggleBoardBonusStarsPanel(false);
  renderBoardBonusStarsList();
  renderBoardCaptureTurn();
}

function recomputeBoardRunningTotals(upToTurnIdx = null) {
  if (!boardCaptureState) return {};
  const totals = {};
  boardCaptureState.players.forEach(p => {
    totals[p.id] = { stars: 0, coins: 10, diceSum: 0, diceCount: 0, minigames: 0 };
  });

  const maxIdx = upToTurnIdx !== null ? upToTurnIdx : boardCaptureState.turns.length - 1;
  for (let i = 0; i <= maxIdx && i < boardCaptureState.turns.length; i++) {
    const t = boardCaptureState.turns[i];
    const winners = new Set(t.minigame_winners || []);
    const mgCoins = parseInt(t.minigame_coins || 0, 10) || 0;

    (t.events || []).forEach(ev => {
      const st = totals[ev.player_id];
      if (!st) return;
      st.stars = Math.max(0, st.stars + (parseInt(ev.stars_delta || 0, 10) || 0));
      st.coins = Math.max(0, st.coins + (parseInt(ev.coins_delta || 0, 10) || 0));
      if (winners.has(ev.player_id)) {
        st.coins = Math.max(0, st.coins + mgCoins);
        st.minigames += 1;
      }
      if (ev.dice_roll > 0) {
        st.diceSum += ev.dice_roll;
        st.diceCount += 1;
      }
    });
  }

  // Include bonus stars only when computing full totals (upToTurnIdx === null)
  if (upToTurnIdx === null) {
    (boardCaptureState.bonusStars || []).forEach(b => {
      if (totals[b.player_id]) {
        totals[b.player_id].stars = Math.max(0, totals[b.player_id].stars + (parseInt(b.stars || 1, 10) || 1));
      }
    });
  }
  return totals;
}

function renderBoardLiveStandings() {
  if (!boardCaptureState) return;
  const totals = recomputeBoardRunningTotals(null);
  const ranked = boardCaptureState.players.map(p => ({
    ...p,
    character: boardCaptureState.playerMetrics[p.id]?.character || '',
    ...totals[p.id],
  })).sort((a, b) => (b.stars - a.stars) || (b.coins - a.coins));

  const grid = document.getElementById('board-live-standings-grid');
  if (!grid) return;

  grid.innerHTML = ranked.map((p, idx) => {
    const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}º`;
    return `
      <div class="p-2 rounded-xl bg-slate-900 border ${idx === 0 ? 'border-amber-500/50' : 'border-slate-800'} flex items-center justify-between gap-2">
        <div class="min-w-0">
          <div class="flex items-center gap-1.5">
            <span class="text-xs">${medal}</span>
            <span class="w-2 h-2 rounded-full flex-shrink-0" style="background-color: ${p.color_hex}"></span>
            <span class="text-xs font-bold text-white truncate">${p.nickname || p.name}</span>
          </div>
          ${p.character ? `<div class="text-[10px] text-slate-400 truncate pl-4">${p.character}</div>` : ''}
        </div>
        <div class="text-right font-mono flex-shrink-0">
          <div class="text-xs font-black text-yellow-300">⭐ ${p.stars}</div>
          <div class="text-[10px] font-bold text-amber-200">🪙 ${p.coins}</div>
        </div>
      </div>
    `;
  }).join('');

  const completedTurns = boardCaptureState.turns.filter(t =>
    t.events.some(ev => ev.dice_roll > 0 || ev.coins_delta !== 0 || ev.stars_delta !== 0) || (t.minigame_winners || []).length > 0
  ).length;
  const summaryEl = document.getElementById('board-live-turns-summary');
  if (summaryEl) {
    const bonusCnt = (boardCaptureState.bonusStars || []).length;
    summaryEl.textContent = `${completedTurns}/${boardCaptureState.totalTurns} turnos con datos${bonusCnt ? ` · +${bonusCnt}⭐ extra` : ''}`;
  }
}

function renderBoardCaptureTurn() {
  if (!boardCaptureState) return;
  const idx = boardCaptureState.currentTurnIdx;
  const turn = boardCaptureState.turns[idx];
  const total = boardCaptureState.totalTurns;
  const isJamboree = (boardCaptureState.game?.id || '').includes('jamboree');

  document.getElementById('board-turn-counter').textContent = `Turno ${turn.turn_number} de ${total}`;

  // Turn pills
  const pillsEl = document.getElementById('board-turn-pills');
  if (pillsEl) {
    pillsEl.innerHTML = boardCaptureState.turns.map((t, tIdx) => {
      const hasData = t.events.some(ev => ev.dice_roll > 0 || ev.stars_delta !== 0 || ev.coins_delta !== 0) || (t.minigame_winners || []).length > 0;
      const isCurrent = tIdx === idx;
      const cls = isCurrent
        ? 'bg-amber-500 text-slate-950 font-black border-amber-400 shadow'
        : hasData
          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 font-bold'
          : 'bg-slate-900 text-slate-400 border-slate-800 hover:border-slate-600';
      return `<button type="button" onclick="boardJumpToTurn(${tIdx})" class="px-2.5 py-1 rounded-lg border text-[11px] om-mono flex-shrink-0 transition ${cls}">T${t.turn_number}</button>`;
    }).join('');
  }

  // Live standings
  renderBoardLiveStandings();

  // Item datalist HTML
  const itemOptionsHtml = `<option value="">— Ninguno —</option>` + MARIO_PARTY_ITEMS.map(it => `<option value="${it}">${it}</option>`).join('');

  // Render per-player turn cards
  const container = document.getElementById('board-turn-players-container');
  if (container) {
    container.innerHTML = boardCaptureState.players.map(p => {
      const ev = turn.events.find(e => e.player_id === p.id) || _makeDefaultBoardEvent(p.id, 1);
      const charName = boardCaptureState.playerMetrics[p.id]?.character || '';
      const spaceMeta = BOARD_SPACE_MAP[ev.space_type] || BOARD_SPACE_TYPES[0];

      const diceBtns = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => {
        const active = ev.dice_roll === n;
        return `<button type="button" onclick="setBoardDiceRoll(${p.id}, ${n})" class="w-7 h-7 rounded-lg text-xs font-black om-mono border transition ${active ? 'bg-indigo-600 text-white border-indigo-400 shadow' : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-indigo-500/60'}">${n}</button>`;
      }).join('');

      const spaceBtns = BOARD_SPACE_TYPES.map(sp => {
        const active = ev.space_type === sp.id;
        return `<button type="button" onclick="setBoardSpaceType(${p.id}, '${sp.id}')" class="px-2 py-1 rounded-lg border text-[11px] font-semibold transition flex items-center gap-1 ${active ? sp.badgeClass + ' ring-1 ring-white/40' : 'bg-slate-900/80 text-slate-400 border-slate-800 hover:text-white'}"><span>${sp.emoji}</span><span>${sp.label}</span></button>`;
      }).join('');

      return `
        <div class="p-3.5 rounded-2xl bg-slate-950/75 border border-slate-800 space-y-3">
          <!-- Player Card Header -->
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
            <div class="flex items-center gap-2">
              <span class="w-3 h-3 rounded-full" style="background-color: ${p.color_hex}"></span>
              <span class="font-black text-white text-sm">${p.nickname || p.name}</span>
              ${charName ? `<span class="px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 text-[10px] font-bold">${charName}</span>` : ''}
            </div>
            <div class="flex items-center gap-2 text-xs font-mono">
              <span class="px-2 py-0.5 rounded-lg border ${spaceMeta.badgeClass}">${spaceMeta.emoji} ${spaceMeta.label}</span>
              <span class="text-yellow-300 font-bold">Δ⭐ ${ev.stars_delta >= 0 ? '+' : ''}${ev.stars_delta}</span>
              <span class="text-amber-200 font-bold">Δ🪙 ${ev.coins_delta >= 0 ? '+' : ''}${ev.coins_delta}</span>
            </div>
          </div>

          <!-- Row 1: Dice Roll -->
          <div class="space-y-1.5">
            <div class="flex items-center justify-between">
              <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400 om-mono">🎲 Dado que sacó (1–10 o doble/triple dado)</span>
              <div class="flex items-center gap-1.5">
                <span class="text-[10px] text-slate-400">Total:</span>
                <input type="number" min="0" max="40" value="${ev.dice_roll}" onchange="setBoardDiceRoll(${p.id}, parseInt(this.value, 10) || 0)" class="w-14 bg-slate-900 border border-slate-700 rounded-lg px-2 py-0.5 text-xs font-mono text-center text-sky-300 font-black focus:outline-none focus:border-indigo-500">
              </div>
            </div>
            <div class="flex flex-wrap gap-1">${diceBtns}</div>
          </div>

          <!-- Row 2: Space Landed On -->
          <div class="space-y-1.5">
            <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400 om-mono">🗺️ Tipo de Casilla donde cayó</div>
            <div class="flex flex-wrap gap-1">${spaceBtns}</div>
          </div>

          <!-- Row 3: Stars & Coins Delta + Event Toggles -->
          <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
            <!-- Stars & Quick Star Events -->
            <div class="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2">
              <div class="flex items-center justify-between">
                <span class="text-[10px] font-bold uppercase text-yellow-300 om-mono">⭐ Estrellas en este turno</span>
                <div class="flex items-center gap-1">
                  <button type="button" onclick="adjustBoardStars(${p.id}, -1)" class="w-6 h-6 rounded-md bg-rose-500/20 hover:bg-rose-500/35 text-rose-300 font-black text-xs border border-rose-500/30">-1</button>
                  <span class="w-8 text-center font-mono font-black text-yellow-300 text-sm">${ev.stars_delta >= 0 ? '+' : ''}${ev.stars_delta}</span>
                  <button type="button" onclick="adjustBoardStars(${p.id}, 1)" class="w-6 h-6 rounded-md bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-300 font-black text-xs border border-emerald-500/30">+1</button>
                </div>
              </div>
              <div class="flex flex-wrap gap-1">
                <button type="button" onclick="toggleBoardEventFlag(${p.id}, 'bought_star')" class="px-2 py-1 rounded-lg border text-[10px] font-bold transition ${ev.bought_star ? 'bg-yellow-500/25 text-yellow-200 border-yellow-400' : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'}">⭐ Compró Estrella (-20🪙)</button>
                <button type="button" onclick="toggleBoardEventFlag(${p.id}, 'stole_star')" class="px-2 py-1 rounded-lg border text-[10px] font-bold transition ${ev.stole_star ? 'bg-purple-500/25 text-purple-200 border-purple-400' : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'}">👻 Robó Estrella</button>
                <button type="button" onclick="toggleBoardEventFlag(${p.id}, 'lost_star')" class="px-2 py-1 rounded-lg border text-[10px] font-bold transition ${ev.lost_star ? 'bg-rose-500/25 text-rose-200 border-rose-400' : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'}">💔 Perdió Estrella</button>
                <button type="button" onclick="toggleBoardEventFlag(${p.id}, 'hidden_block')" class="px-2 py-1 rounded-lg border text-[10px] font-bold transition ${ev.hidden_block ? 'bg-teal-500/25 text-teal-200 border-teal-400' : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'}">🧱 Bloque Oculto</button>
                ${isJamboree ? `<button type="button" onclick="toggleBoardEventFlag(${p.id}, 'jamboree_buddy')" class="px-2 py-1 rounded-lg border text-[10px] font-bold transition ${ev.jamboree_buddy ? 'bg-pink-500/25 text-pink-200 border-pink-400' : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'}">🤝 Aliado Jamboree</button>` : ''}
              </div>
            </div>

            <!-- Coins Delta -->
            <div class="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2">
              <div class="flex items-center justify-between">
                <span class="text-[10px] font-bold uppercase text-amber-300 om-mono">🪙 Monedas ganadas / perdidas (tablero)</span>
                <input type="number" value="${ev.coins_delta}" onchange="setBoardCoinsDelta(${p.id}, parseInt(this.value, 10) || 0)" class="w-16 bg-slate-950 border border-slate-700 rounded-lg px-2 py-0.5 text-xs font-mono text-center text-amber-200 font-black focus:outline-none">
              </div>
              <div class="flex flex-wrap gap-1">
                ${[-20, -10, -5, -3, 3, 5, 10, 20].map(d => `
                  <button type="button" onclick="adjustBoardCoins(${p.id}, ${d})" class="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border ${d < 0 ? 'bg-rose-500/10 text-rose-300 border-rose-500/30 hover:bg-rose-500/25' : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25'}">${d > 0 ? '+' : ''}${d}</button>
                `).join('')}
              </div>
            </div>
          </div>

          <!-- Row 4: Items (Used / Gained / Lost) + Optional Note -->
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label class="block text-[10px] font-bold uppercase text-indigo-300 mb-0.5">⚡ Objeto Usado</label>
              <select onchange="updateBoardEventField(${p.id}, 'item_used', this.value)" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-white">
                ${itemOptionsHtml.replace(`value="${ev.item_used}"`, `value="${ev.item_used}" selected`)}
              </select>
            </div>
            <div>
              <label class="block text-[10px] font-bold uppercase text-emerald-300 mb-0.5">🎒 Objeto Obtenido</label>
              <select onchange="updateBoardEventField(${p.id}, 'item_gained', this.value)" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-white">
                ${itemOptionsHtml.replace(`value="${ev.item_gained}"`, `value="${ev.item_gained}" selected`)}
              </select>
            </div>
            <div>
              <label class="block text-[10px] font-bold uppercase text-rose-300 mb-0.5">💨 Objeto Perdido</label>
              <select onchange="updateBoardEventField(${p.id}, 'item_lost', this.value)" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-white">
                ${itemOptionsHtml.replace(`value="${ev.item_lost}"`, `value="${ev.item_lost}" selected`)}
              </select>
            </div>
          </div>

          <input type="text" value="${(ev.notes || '').replace(/"/g, '&quot;')}" placeholder="Nota opcional del turno de ${p.nickname || p.name} (ej. pagó al banco, usó tubería dorada)..." oninput="updateBoardEventField(${p.id}, 'notes', this.value, false)" class="w-full bg-slate-900/70 border border-slate-800 rounded-lg px-2.5 py-1 text-[11px] text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500">
        </div>
      `;
    }).join('');
  }

  // Minigame section sync
  const mgTypeEl = document.getElementById('board-mg-type');
  const mgCoinsEl = document.getElementById('board-mg-coins');
  const mgNameEl = document.getElementById('board-mg-name');
  const turnNotesEl = document.getElementById('board-turn-notes');
  if (mgTypeEl) mgTypeEl.value = turn.minigame_type || 'FFA';
  if (mgCoinsEl) mgCoinsEl.value = turn.minigame_coins ?? 10;
  if (mgNameEl) mgNameEl.value = turn.minigame_name || '';
  if (turnNotesEl) turnNotesEl.value = turn.notes || '';

  const mgWinnersEl = document.getElementById('board-mg-winners-buttons');
  if (mgWinnersEl) {
    const winnersSet = new Set(turn.minigame_winners || []);
    mgWinnersEl.innerHTML = boardCaptureState.players.map(p => {
      const won = winnersSet.has(p.id);
      return `
        <button type="button" onclick="toggleBoardMinigameWinner(${p.id})" class="px-3 py-1.5 rounded-xl border text-xs font-bold transition flex items-center gap-1.5 ${won ? 'bg-emerald-500/25 text-emerald-200 border-emerald-400 shadow' : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-indigo-500/60'}">
          <span>${won ? '🏆' : '○'}</span>
          <span>${p.nickname || p.name}</span>
        </button>
      `;
    }).join('');
  }

  // Navigation buttons
  const prevBtn = document.getElementById('btn-board-prev-turn');
  const nextBtn = document.getElementById('btn-board-next-turn');
  if (prevBtn) prevBtn.disabled = idx === 0;
  if (nextBtn) {
    if (idx >= total - 1) {
      nextBtn.innerHTML = `<span>🏆 Finalizar y Guardar Partida</span>`;
    } else {
      nextBtn.innerHTML = `<span>Continuar a Turno ${turn.turn_number + 1}</span> <span>→</span>`;
    }
  }
}

function _getCurrentBoardEvent(playerId) {
  if (!boardCaptureState) return null;
  const turn = boardCaptureState.turns[boardCaptureState.currentTurnIdx];
  let ev = turn.events.find(e => e.player_id === playerId);
  if (!ev) {
    ev = _makeDefaultBoardEvent(playerId, turn.events.length + 1);
    turn.events.push(ev);
  }
  return ev;
}

function setBoardDiceRoll(playerId, val) {
  const ev = _getCurrentBoardEvent(playerId);
  if (!ev) return;
  ev.dice_roll = Math.max(0, parseInt(val, 10) || 0);
  renderBoardCaptureTurn();
}

function setBoardSpaceType(playerId, spaceId) {
  const ev = _getCurrentBoardEvent(playerId);
  if (!ev) return;
  const prevMeta = BOARD_SPACE_MAP[ev.space_type];
  const nextMeta = BOARD_SPACE_MAP[spaceId];
  ev.space_type = spaceId;
  // Auto-suggest default coin delta if coins_delta was 0 or equal to previous space's default
  if (nextMeta && (ev.coins_delta === 0 || (prevMeta && ev.coins_delta === prevMeta.defaultCoins))) {
    ev.coins_delta = nextMeta.defaultCoins;
  }
  renderBoardCaptureTurn();
}

function adjustBoardStars(playerId, delta) {
  const ev = _getCurrentBoardEvent(playerId);
  if (!ev) return;
  ev.stars_delta = (parseInt(ev.stars_delta || 0, 10) || 0) + delta;
  renderBoardCaptureTurn();
}

function setBoardCoinsDelta(playerId, val) {
  const ev = _getCurrentBoardEvent(playerId);
  if (!ev) return;
  ev.coins_delta = parseInt(val, 10) || 0;
  renderBoardLiveStandings();
}

function adjustBoardCoins(playerId, delta) {
  const ev = _getCurrentBoardEvent(playerId);
  if (!ev) return;
  ev.coins_delta = (parseInt(ev.coins_delta || 0, 10) || 0) + delta;
  renderBoardCaptureTurn();
}

function toggleBoardEventFlag(playerId, flagKey) {
  const ev = _getCurrentBoardEvent(playerId);
  if (!ev) return;
  ev[flagKey] = !ev[flagKey];
  // Smart defaults when toggling star events
  if (flagKey === 'bought_star') {
    if (ev.bought_star) {
      ev.stars_delta += 1;
      ev.coins_delta -= 20;
    } else {
      ev.stars_delta -= 1;
      ev.coins_delta += 20;
    }
  } else if (flagKey === 'stole_star') {
    ev.stars_delta += ev.stole_star ? 1 : -1;
  } else if (flagKey === 'lost_star') {
    ev.stars_delta += ev.lost_star ? -1 : 1;
  }
  renderBoardCaptureTurn();
}

function updateBoardEventField(playerId, field, value, shouldRerender = true) {
  const ev = _getCurrentBoardEvent(playerId);
  if (!ev) return;
  ev[field] = value;
  if (shouldRerender) renderBoardCaptureTurn();
}

function updateCurrentTurnMinigameField(field, value) {
  if (!boardCaptureState) return;
  const turn = boardCaptureState.turns[boardCaptureState.currentTurnIdx];
  turn[field] = value;
  if (field === 'minigame_coins') renderBoardLiveStandings();
}

function toggleBoardMinigameWinner(playerId) {
  if (!boardCaptureState) return;
  const turn = boardCaptureState.turns[boardCaptureState.currentTurnIdx];
  const winners = new Set(turn.minigame_winners || []);
  if (winners.has(playerId)) winners.delete(playerId);
  else winners.add(playerId);
  turn.minigame_winners = Array.from(winners);
  turn.events.forEach(ev => {
    ev.minigame_won = winners.has(ev.player_id);
  });
  renderBoardCaptureTurn();
}

function toggleBoardBonusStarsPanel(forceState = null) {
  const panel = document.getElementById('board-bonus-stars-panel');
  if (!panel) return;
  if (forceState === true) panel.classList.remove('hidden');
  else if (forceState === false) panel.classList.add('hidden');
  else panel.classList.toggle('hidden');
}

function addBoardBonusStar() {
  if (!boardCaptureState) return;
  const type = document.getElementById('board-bonus-type')?.value || 'Estrella Extra';
  const playerId = parseInt(document.getElementById('board-bonus-player')?.value, 10);
  if (!playerId) return;
  boardCaptureState.bonusStars.push({ type, player_id: playerId, stars: 1 });
  renderBoardBonusStarsList();
  renderBoardLiveStandings();
}

function removeBoardBonusStar(idx) {
  if (!boardCaptureState) return;
  boardCaptureState.bonusStars.splice(idx, 1);
  renderBoardBonusStarsList();
  renderBoardLiveStandings();
}

function renderBoardBonusStarsList() {
  const listEl = document.getElementById('board-bonus-stars-list');
  if (!listEl || !boardCaptureState) return;
  if (boardCaptureState.bonusStars.length === 0) {
    listEl.innerHTML = `<span class="text-[11px] text-slate-400">Sin estrellas extra asignadas todavía.</span>`;
    return;
  }
  listEl.innerHTML = boardCaptureState.bonusStars.map((b, idx) => {
    const p = boardCaptureState.players.find(pl => pl.id === b.player_id);
    const pName = p ? (p.nickname || p.name) : `P${b.player_id}`;
    return `
      <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-200 text-[11px] font-bold">
        <span>⭐ ${b.type}: <strong>${pName}</strong> (+${b.stars})</span>
        <button type="button" onclick="removeBoardBonusStar(${idx})" class="text-rose-300 hover:text-white ml-1">&times;</button>
      </span>
    `;
  }).join('');
}

function boardJumpToTurn(turnIdx) {
  if (!boardCaptureState) return;
  if (turnIdx < 0 || turnIdx >= boardCaptureState.totalTurns) return;
  boardCaptureState.currentTurnIdx = turnIdx;
  renderBoardCaptureTurn();
}

function boardPrevTurn() {
  if (!boardCaptureState || boardCaptureState.currentTurnIdx <= 0) return;
  boardCaptureState.currentTurnIdx -= 1;
  renderBoardCaptureTurn();
}

function boardNextOrFinishTurn() {
  if (!boardCaptureState) return;
  if (boardCaptureState.currentTurnIdx < boardCaptureState.totalTurns - 1) {
    boardCaptureState.currentTurnIdx += 1;
    // Automatically reveal Bonus Stars panel on the final turn
    if (boardCaptureState.currentTurnIdx === boardCaptureState.totalTurns - 1) {
      toggleBoardBonusStarsPanel(true);
    }
    renderBoardCaptureTurn();
  } else {
    finishBoardCaptureMatchNow();
  }
}

async function finishBoardCaptureMatchNow() {
  if (!boardCaptureState) return;

  // Keep turns up to the last turn with data (or at least up to currentTurnIdx + 1)
  let lastActiveIdx = boardCaptureState.currentTurnIdx;
  boardCaptureState.turns.forEach((t, i) => {
    const hasData = t.events.some(ev => ev.dice_roll > 0 || ev.stars_delta !== 0 || ev.coins_delta !== 0 || ev.item_used || ev.item_gained || ev.item_lost) || (t.minigame_winners || []).length > 0;
    if (hasData && i > lastActiveIdx) lastActiveIdx = i;
  });
  const turnsToSave = boardCaptureState.turns.slice(0, lastActiveIdx + 1);

  const totals = recomputeBoardRunningTotals(null);
  const scoresPayload = boardCaptureState.players.map(p => ({
    player_id: p.id,
    score: totals[p.id]?.stars || 0,
    rank_position: 1,
    metrics: {
      character: boardCaptureState.playerMetrics[p.id]?.character || '',
      stars: totals[p.id]?.stars || 0,
      coins: totals[p.id]?.coins || 0,
    },
  }));

  const payload = {
    match_type: boardCaptureState.matchType,
    rule_values: boardCaptureState.ruleValues,
    is_practice: boardCaptureState.isPractice,
    notes: boardCaptureState.notes,
    scores: scoresPayload,
    turns: turnsToSave,
    bonus_stars: boardCaptureState.bonusStars,
  };

  const isEdit = Boolean(boardCaptureState.editingMatchId);
  const url = isEdit
    ? `/api/sessions/matches/${boardCaptureState.editingMatchId}`
    : `/api/sessions/${boardCaptureState.sessionId}/matches`;
  const method = isEdit ? 'PUT' : 'POST';

  try {
    const res = await fetch(getApiUrl(url), {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      showToast(err.detail || 'Error al guardar partida turno a turno', 'error');
      return;
    }
    const updatedSession = await res.json();
    currentRecordingSession = updatedSession;
    renderSessionDetail(updatedSession);
    showToast(`¡Partida de ${boardCaptureState.game?.name || 'Mario Party'} guardada (${turnsToSave.length} turnos)!`, 'success');

    // Show Step 3 Finished with Turn-by-Turn Stars Chart
    const savedMatch = isEdit
      ? updatedSession.matches.find(m => m.id === boardCaptureState.editingMatchId)
      : updatedSession.matches[updatedSession.matches.length - 1];

    showBoardMatchFinishedStep(savedMatch);
  } catch (err) {
    console.error('Error saving board match:', err);
    showToast('Error de conexión al guardar partida', 'error');
  }
}

function showBoardMatchFinishedStep(match) {
  document.getElementById('match-step-config').classList.add('hidden');
  document.getElementById('match-step-capture').classList.add('hidden');
  document.getElementById('match-step-board-capture').classList.add('hidden');
  document.getElementById('match-step-finished').classList.remove('hidden');

  if (!match) return;
  const boardName = match.rule_values?.tablero || match.match_type;
  document.getElementById('finished-match-headline').textContent = `¡Partida #${match.match_number} Finalizada!`;
  document.getElementById('finished-match-subheadline').textContent = `${boardName} · ${(match.turns || []).length} turnos registrados`;

  const podiumEl = document.getElementById('finished-match-podium-cards');
  if (podiumEl) {
    podiumEl.innerHTML = (match.scores || []).slice(0, 4).map((sc, idx) => {
      const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}º`;
      const m = sc.metrics || {};
      return `
        <div class="p-3 rounded-xl bg-slate-900/90 border ${idx === 0 ? 'border-amber-500/50' : 'border-slate-800'} space-y-1">
          <div class="flex items-center justify-between">
            <span class="font-black text-white text-sm">${medal} ${sc.player_nickname || sc.player_name}</span>
            <span class="text-xs font-mono font-black text-yellow-300">⭐ ${m.stars ?? sc.score}</span>
          </div>
          <div class="flex items-center justify-between text-[11px] text-slate-400 font-mono">
            <span>${m.character || 'Sin personaje'}</span>
            <span class="text-amber-200">🪙 ${m.coins ?? 0}</span>
          </div>
          <div class="text-[10px] text-slate-400">🎲 ${m.avg_dice || 0} prom · 🕹️ ${m.minigames_won || 0} minij. · 🎒 ${m.items_used || 0} obj.</div>
        </div>
      `;
    }).join('');
  }

  // Render Turn-by-Turn Stars chart inside post-match-burndown-chart
  const chartContainer = document.getElementById('finished-match-burndown-container');
  if (chartContainer && match.turns && match.turns.length > 0) {
    chartContainer.classList.remove('hidden');
    const titleDiv = chartContainer.querySelector('div');
    if (titleDiv) titleDiv.innerHTML = `<span>⭐</span> Evolución de Estrellas Turno a Turno`;
    renderBoardStarsChart('post-match-burndown-chart', match, true);
  }
}

function renderBoardStarsChart(canvasId, match, isPostMatch = false) {
  const canvas = document.getElementById(canvasId);
  if (!canvas || typeof Chart === 'undefined' || !match || !match.turns || match.turns.length === 0) return;

  if (isPostMatch && typeof postMatchBurndownChartInstance !== 'undefined' && postMatchBurndownChartInstance) {
    postMatchBurndownChartInstance.destroy();
    postMatchBurndownChartInstance = null;
  } else if (!isPostMatch && boardDetailChartInstance) {
    boardDetailChartInstance.destroy();
    boardDetailChartInstance = null;
  }

  const labels = match.turns.map(t => `T${t.turn_number}`);
  const playersMap = {};
  (match.scores || []).forEach(sc => {
    playersMap[sc.player_id] = {
      name: sc.player_nickname || sc.player_name,
      color: sc.color_hex || '#6366f1',
    };
  });

  const datasets = Object.entries(playersMap).map(([pidStr, info]) => {
    const pid = Number(pidStr);
    const data = match.turns.map(t => {
      const ev = (t.events || []).find(e => e.player_id === pid);
      return ev ? ev.stars_total : null;
    });
    return {
      label: info.name,
      data,
      borderColor: info.color,
      backgroundColor: info.color + '25',
      borderWidth: 2.5,
      tension: 0.2,
      pointRadius: 3.5,
      spanGaps: true,
    };
  });

  const chart = new Chart(canvas.getContext('2d'), {
    type: 'line',
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: '#cbd5e1', font: { size: 11 } } },
      },
      scales: {
        x: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(148,163,184,0.1)' } },
        y: { beginAtZero: true, ticks: { stepSize: 1, color: '#fbbf24' }, grid: { color: 'rgba(148,163,184,0.1)' } },
      },
    },
  });

  if (isPostMatch) {
    postMatchBurndownChartInstance = chart;
  } else {
    boardDetailChartInstance = chart;
  }
}

// -----------------------------------------------------------------------------
// TURN-BY-TURN MATCH DETAIL INSPECTOR MODAL
// -----------------------------------------------------------------------------
function openBoardMatchDetailModal(matchId) {
  if (!currentRecordingSession) return;
  const match = (currentRecordingSession.matches || []).find(m => m.id === matchId);
  if (!match) return;

  const boardName = match.rule_values?.tablero || match.match_type;
  document.getElementById('bmd-title').innerHTML = `<span>⭐</span> Partida #${match.match_number} · ${boardName}`;
  document.getElementById('bmd-subtitle').textContent = `${currentRecordingSession.game_name} · ${match.match_type} · ${(match.turns || []).length} turnos registrados`;

  // Summary cards
  const summaryEl = document.getElementById('bmd-summary-cards');
  if (summaryEl) {
    summaryEl.innerHTML = (match.scores || []).map((sc, idx) => {
      const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}º`;
      const m = sc.metrics || {};
      return `
        <div class="p-3 rounded-xl bg-slate-950/80 border ${idx === 0 ? 'border-amber-500/50' : 'border-slate-800'} space-y-1">
          <div class="flex items-center justify-between">
            <span class="font-bold text-white text-xs truncate">${medal} ${sc.player_nickname || sc.player_name}</span>
            <span class="font-mono font-black text-yellow-300 text-sm">⭐ ${m.stars ?? sc.score}</span>
          </div>
          <div class="flex items-center justify-between text-[11px] font-mono">
            <span class="text-indigo-300 truncate">${m.character || '—'}</span>
            <span class="text-amber-200">🪙 ${m.coins ?? 0}</span>
          </div>
          <div class="text-[10px] text-slate-400">🎲 ${m.avg_dice || 0} · 🕹️ ${m.minigames_won || 0} · 🎒 ${m.items_used || 0} usados</div>
        </div>
      `;
    }).join('');
  }

  // Turns list
  const turnsEl = document.getElementById('bmd-turns-list');
  if (turnsEl) {
    if (!match.turns || match.turns.length === 0) {
      turnsEl.innerHTML = `<div class="text-center py-6 text-slate-500 text-xs">Esta partida se guardó en modo manual sin detalle turno a turno.</div>`;
    } else {
      const playersById = {};
      (match.scores || []).forEach(sc => { playersById[sc.player_id] = sc.player_nickname || sc.player_name; });

      turnsEl.innerHTML = match.turns.map(t => {
        const winnersNames = (t.minigame_winners || []).map(pid => playersById[pid] || `P${pid}`).join(', ');
        const eventsHtml = (t.events || []).map(ev => {
          const sp = BOARD_SPACE_MAP[ev.space_type] || { emoji: '⬜', label: ev.space_type, badgeClass: 'bg-slate-800 text-slate-300 border-slate-700' };
          const tags = [];
          if (ev.bought_star) tags.push(`<span class="px-1.5 py-0.5 rounded bg-yellow-500/20 text-yellow-300 text-[10px] font-bold">⭐ Compró Estrella</span>`);
          if (ev.stole_star) tags.push(`<span class="px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 text-[10px] font-bold">👻 Robó Estrella</span>`);
          if (ev.lost_star) tags.push(`<span class="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px] font-bold">💔 Perdió Estrella</span>`);
          if (ev.hidden_block) tags.push(`<span class="px-1.5 py-0.5 rounded bg-teal-500/20 text-teal-300 text-[10px] font-bold">🧱 Bloque Oculto</span>`);
          if (ev.jamboree_buddy) tags.push(`<span class="px-1.5 py-0.5 rounded bg-pink-500/20 text-pink-300 text-[10px] font-bold">🤝 Aliado</span>`);
          if (ev.item_used) tags.push(`<span class="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 text-[10px]">⚡ Usó: ${ev.item_used}</span>`);
          if (ev.item_gained) tags.push(`<span class="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px]">🎒 Obtuvo: ${ev.item_gained}</span>`);
          if (ev.item_lost) tags.push(`<span class="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 text-[10px]">💨 Perdió: ${ev.item_lost}</span>`);

          return `
            <div class="p-2 rounded-lg bg-slate-900/80 border border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="w-2 h-2 rounded-full" style="background-color: ${ev.color_hex || '#6366f1'}"></span>
                <strong class="text-white">${ev.player_nickname || ev.player_name}</strong>
                <span class="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 font-mono font-bold text-[11px]">🎲 ${ev.dice_roll}</span>
                <span class="px-1.5 py-0.5 rounded border text-[10px] font-semibold ${sp.badgeClass}">${sp.emoji} ${sp.label}</span>
                ${tags.join('')}
                ${ev.notes ? `<span class="text-[10px] text-slate-400 italic">"${ev.notes}"</span>` : ''}
              </div>
              <div class="font-mono text-[11px] flex items-center gap-2 flex-shrink-0">
                <span class="text-yellow-300 font-bold">⭐ ${ev.stars_total}</span>
                <span class="text-amber-200">🪙 ${ev.coins_total}</span>
              </div>
            </div>
          `;
        }).join('');

        return `
          <div class="p-3 rounded-xl bg-slate-950/75 border border-slate-800 space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="px-2.5 py-0.5 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-500/30 font-black text-xs om-mono">Turno ${t.turn_number}</span>
              <div class="text-[11px] text-indigo-300">
                🕹️ ${t.minigame_type}${t.minigame_name ? `: ${t.minigame_name}` : ''}
                ${winnersNames ? ` · 🏆 <strong>${winnersNames}</strong> (+${t.minigame_coins}🪙)` : ''}
              </div>
            </div>
            <div class="space-y-1.5">${eventsHtml}</div>
            ${t.notes ? `<div class="text-[10px] text-slate-400 italic">📝 ${t.notes}</div>` : ''}
          </div>
        `;
      }).join('');
    }
  }

  openModal('modal-board-match-detail');
  setTimeout(() => renderBoardStarsChart('bmd-stars-chart', match, false), 50);
}
