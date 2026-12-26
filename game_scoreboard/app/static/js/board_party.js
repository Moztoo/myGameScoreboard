// =============================================================================
// BOARD TURN-BY-TURN ENGINE (MARIO PARTY SUPERSTARS / JAMBOREE / CUSTOM BOARDS)
// =============================================================================

const BOARD_SPACE_TYPES = [
  { id: 'blue', label: 'Azul', emoji: '🔵', defaultCoins: 3, doubleOnLast5: true, badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/40' },
  { id: 'red', label: 'Roja', emoji: '🔴', defaultCoins: -3, doubleOnLast5: true, badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40' },
  { id: 'lucky', label: 'Suerte', emoji: '🟢', defaultCoins: 7, doubleOnLast5: false, badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
  { id: 'unlucky', label: 'Mala Suerte', emoji: '🟣', defaultCoins: -5, doubleOnLast5: false, badgeClass: 'bg-purple-500/20 text-purple-300 border-purple-500/40' },
  { id: 'event', label: 'Evento ?', emoji: '❓', defaultCoins: 0, doubleOnLast5: false, badgeClass: 'bg-teal-500/20 text-teal-300 border-teal-500/40' },
  { id: 'item', label: 'Objeto', emoji: '🎒', defaultCoins: 0, doubleOnLast5: false, badgeClass: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40' },
  { id: 'vs', label: 'VS', emoji: '⚔️', defaultCoins: 0, doubleOnLast5: false, badgeClass: 'bg-orange-500/20 text-orange-300 border-orange-500/40' },
  { id: 'bowser', label: 'Bowser', emoji: '🐢', defaultCoins: -10, doubleOnLast5: false, badgeClass: 'bg-red-600/25 text-red-300 border-red-500/50' },
  { id: 'bank', label: 'Banco (Cobra)', emoji: '🏦', defaultCoins: 15, doubleOnLast5: false, badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40' },
  { id: 'chance_time', label: 'Chance Time', emoji: '🎰', defaultCoins: 0, doubleOnLast5: false, badgeClass: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40' },
];

// Legacy map entries kept for displaying older saved turns
const BOARD_SPACE_MAP = {
  ...Object.fromEntries(BOARD_SPACE_TYPES.map(s => [s.id, s])),
  boo: { id: 'boo', label: 'Boo', emoji: '👻', defaultCoins: 0, badgeClass: 'bg-slate-600/30 text-slate-200 border-slate-500/50' },
  shop: { id: 'shop', label: 'Tienda', emoji: '🛍️', defaultCoins: 0, badgeClass: 'bg-pink-500/20 text-pink-300 border-pink-500/40' },
  star_event: { id: 'star_event', label: 'Especial', emoji: '⭐', defaultCoins: 0, badgeClass: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40' },
};

const MARIO_PARTY_ITEMS_META = [
  // Dice modifiers
  { name: 'Champiñón', emoji: '🍄', cat: 'dice', diceMode: 'mushroom', hasPreEffect: false },
  { name: 'Doble Dado', emoji: '🎲🎲', cat: 'dice', diceMode: 'double', hasPreEffect: false },
  { name: 'Triple Dado', emoji: '🎲×3', cat: 'dice', diceMode: 'triple', hasPreEffect: false },
  { name: 'Dado Personalizado', emoji: '🎯', cat: 'dice', diceMode: 'custom', hasPreEffect: false },
  { name: 'Dado Maldito', emoji: '☠️', cat: 'dice', diceMode: 'normal', hasPreEffect: true, effectKind: 'curse_target' },
  { name: 'Bloque Turbodado', emoji: '⚡', cat: 'dice', diceMode: 'triple', hasPreEffect: false },
  // Board / Pre-roll effect items
  { name: 'Tubería Dorada', emoji: '🌟', cat: 'board', diceMode: 'normal', hasPreEffect: true, effectKind: 'golden_pipe' },
  { name: 'Campana de Boo', emoji: '🔔', cat: 'board', diceMode: 'normal', hasPreEffect: true, effectKind: 'boo_bell' },
  { name: 'Boleto de Tienda', emoji: '🛍️', cat: 'board', diceMode: 'normal', hasPreEffect: true, effectKind: 'shop_ticket' },
  { name: 'Cofre Saqueador', emoji: '🧰', cat: 'board', diceMode: 'normal', hasPreEffect: true, effectKind: 'plunder' },
  { name: 'Bloque de Teletransporte', emoji: '🌀', cat: 'board', diceMode: 'normal', hasPreEffect: true, effectKind: 'generic' },
  { name: 'Espejo de Intercambio', emoji: '🪞', cat: 'board', diceMode: 'normal', hasPreEffect: true, effectKind: 'generic' },
  { name: 'Guante de Duelo', emoji: '🥊', cat: 'board', diceMode: 'normal', hasPreEffect: true, effectKind: 'generic' },
  { name: 'Silbato Chomp', emoji: '📣', cat: 'board', diceMode: 'normal', hasPreEffect: true, effectKind: 'generic' },
  { name: 'Bolsa de Objetos', emoji: '🎒', cat: 'board', diceMode: 'normal', hasPreEffect: true, effectKind: 'shop_ticket' },
  { name: 'Bloque Oculto', emoji: '🧱', cat: 'board', diceMode: 'normal', hasPreEffect: true, effectKind: 'generic' },
  { name: 'Llave Esqueleto', emoji: '🔑', cat: 'board', diceMode: 'normal', hasPreEffect: false },
  { name: 'Trampa de Monedas', emoji: '🪙', cat: 'board', diceMode: 'normal', hasPreEffect: true, effectKind: 'generic' },
  { name: 'Trampa de Estrellas', emoji: '⭐', cat: 'board', diceMode: 'normal', hasPreEffect: true, effectKind: 'generic' },
  { name: 'Boleto de Estrella', emoji: '🎟️', cat: 'board', diceMode: 'normal', hasPreEffect: true, effectKind: 'golden_pipe' },
];

const MARIO_PARTY_ITEMS = MARIO_PARTY_ITEMS_META.map(i => i.name);
const MARIO_PARTY_ITEMS_MAP = Object.fromEntries(MARIO_PARTY_ITEMS_META.map(i => [i.name, i]));

const SUPERSTARS_SHOP_CATALOG = [
  { name: 'Dado Maldito', price: 3 },
  { name: 'Champiñón', price: 5 },
  { name: 'Llave Esqueleto', price: 5 },
  { name: 'Bloque de Teletransporte', price: 7 },
  { name: 'Silbato Chomp', price: 7 },
  { name: 'Doble Dado', price: 10 },
  { name: 'Cofre Saqueador', price: 10 },
  { name: 'Guante de Duelo', price: 10 },
  { name: 'Dado Personalizado', price: 12 },
  { name: 'Triple Dado', price: 15 },
  { name: 'Campana de Boo', price: 15 },
  { name: 'Tubería Dorada', price: 25 },
  { name: 'Bolsa de Objetos', price: 25 },
];

const JAMBOREE_SHOP_CATALOG = [
  { name: 'Dado Maldito', price: 3 },
  { name: 'Boleto de Tienda', price: 3 },
  { name: 'Champiñón', price: 5 },
  { name: 'Bloque de Teletransporte', price: 5 },
  { name: 'Trampa de Monedas', price: 5 },
  { name: 'Doble Dado', price: 7 },
  { name: 'Silbato Chomp', price: 7 },
  { name: 'Dado Personalizado', price: 10 },
  { name: 'Cofre Saqueador', price: 10 },
  { name: 'Guante de Duelo', price: 10 },
  { name: 'Triple Dado', price: 12 },
  { name: 'Campana de Boo', price: 15 },
  { name: 'Espejo de Intercambio', price: 15 },
  { name: 'Trampa de Estrellas', price: 15 },
  { name: 'Bloque Turbodado', price: 15 },
  { name: 'Boleto de Estrella', price: 20 },
  { name: 'Tubería Dorada', price: 25 },
];

function getShopCatalogForCurrentGame() {
  const gid = (boardCaptureState?.game?.id || '').toLowerCase();
  const base = gid.includes('jamboree') ? JAMBOREE_SHOP_CATALOG : SUPERSTARS_SHOP_CATALOG;
  return base.map(entry => ({
    ...entry,
    emoji: MARIO_PARTY_ITEMS_MAP[entry.name]?.emoji || '🎒',
  }));
}

let boardShowAllItemsFallback = false;
let boardShopDrawerOpen = false;
let boardMinigameSearchQuery = '';
let boardVsSearchQuery = '';
let boardMapVisible = true;
let boardMapMoveMode = null; // null | 'move_player' | 'move_star'

const BOWSER_MINIGAMES = {
  superstars: [
    'Bowser\'s Big Blast (Ruleta de Bowser)',
    'Dark \'n\' Crispy',
    'Face Lift (Bowser)',
    'Hot Rope Jump (Bowser)',
    'Bumper Balls (Bowser)',
    'Tug o\' War (Bowser)',
    'Piranha\'s Pursuit (Bowser)',
  ],
  jamboree: [
    'Bowser\'s Kaboom Squad',
    'Bowser\'s Claw',
    'Lava Leap (Bowser)',
    'Bowser\'s Crash Course',
    'Impostor Bowser\'s Gauntlet',
    'Thwomp Stomp (Bowser)',
    'Laser Dodge (Bowser)',
  ],
};

const SUPERSTARS_MINIGAMES = {
  FFA: [
    'Bumper Balls (Bolas Locas)', 'Mushroom Mix-Up (Seta-Lío)', 'Booksquirm (Aplastamiento de Libros)',
    'Hot Rope Jump (Salto a la Comba)', 'Pushy Penguins (Pingüinos Empujadores)', 'Shy Guy Says (Dice Shy Guy)',
    'Snowball Summit (Guerra de Bolas)', 'Crazy Cutters (Cortadores Locos)', 'Face Lift (Cambio de Cara)',
    'Cast Aways (Pescadores)', 'Hammer Drop (Lluvia de Martillos)', 'Tippy Traverse (Puente Inestable)',
    'Paths of Peril (Sendero Peligroso)', 'Sneak \'n\' Snore (Chomp Dormido)', 'Bumper Balloon Cars',
    'Catch You Letter (Cartas al Vuelo)', 'Coney Island (Helados Gigantes)', 'Dark \'n\' Crispy',
    'Dizzy Dancing (Baile Mareado)', 'Goomba Spotting (Cuenta Goombas)', 'Ice Rink Risk (Pista de Hielo)',
    'Leaf Leap (Salto de Hojas)', 'Messy Memory (Memoria Desordenada)', 'Monty\'s Revenge',
    'Night Light Fright (Luz de Linterna)', 'Paint Misbehavin\'', 'Parasol Plummet (Caída en Parasol)',
    'Peasant\'s Pantry', 'Piranha\'s Pursuit', 'Pokey Pummel (Golpea al Pokey)',
    'Rapid River Race', 'Rockin\' Raceway', 'Roll Call (Conteo Loco)', 'Shell Soccer',
    'Sky Pilots', 'Snow Whirled', 'Spin Doctor', 'Storm Chasers', 'Tackle Takedown',
    'Trace Race (Sigue la Línea)', 'Tread Carefully (Tanques)', 'Trap Ease Artist',
    'What Goes Up...', 'X-Ray Payday',
  ],
  '2v2': [
    'Dungeon Duos (Dúo en la Mazmorra)', 'Eatsa Pizza (Come-Pizza)', 'Bobsled Run (Carrera en Trineo)',
    'Balloon Burst (Explota Globos)', 'Bombs Away (Bombas Fuera)', 'Burnstile',
    'Cashapult (Catapulta de Monedas)', 'Etch \'n\' Catch', 'Handcar Havoc (Vagoneta Loca)',
    'Jump, Man', 'Later Skater', 'Paint Misbehavin\' (2v2)', 'Picking Panic',
    'Revers-a-Bomb', 'Rocky Road', 'Speed Hockey', 'Slot Trot', 'Toadstool Titan',
    'Vine With Me', 'Winner or Dinner',
  ],
  '1v3': [
    'Tug o\' War (Tira y Afloja)', 'Bowser\'s Big Blast (Ruleta de Bowser)', 'Archer-ival (Tiro al Blanco)',
    'Boulder Ball (Bola Rodante)', 'Cheep Cheep Chase', 'Coconut Conk (Cocos)',
    'Goomba Bowling', 'Hide and Sneak (Escondidas)', 'Look Away (Mira Hacia Otro Lado)',
    'Money Belts', 'Piranha\'s Pursuit (1v3)', 'Quicksand Cache', 'River Raiders',
    'Spotlight Swim', 'Tidal Toss', 'Tube It or Lose It',
  ],
  Duelo: [
    'Ticktock Hop (Salto del Reloj)', 'Spin Off', 'Quick Draw Corks', 'Mass Meteor',
    'Vine Country', 'Motor Rooter', 'Fowl Play', 'Crowd Cover',
  ],
  Batalla: [
    'Bowser\'s Big Blast (Batalla)', 'Bumper Balls (Batalla)', 'Mushroom Mix-Up (Batalla)',
    'Hot Rope Jump (Batalla)', 'Crazy Cutters (Batalla)', 'Face Lift (Batalla)',
  ],
  Jefe: [
    'Bowser\'s Big Blast', 'Chance Time / Evento Especial',
  ],
};

const JAMBOREE_MINIGAMES = {
  FFA: [
    'Sandwiched (Atrapado)', 'Gate Key-pers (Llave Maestra)', 'Hot Cross Blocks',
    'Cookie Cutters (Cortagalletas)', 'Granite Getaway', 'Sled to the Edge',
    'Domino Effect (Efecto Dominó)', 'Thwomp the Difference', 'Light-Wave Battle',
    'Snow Brawl', 'Bumper-to-Bumper', 'Big-Top Quiz (Quiz de Circo)',
    'Broozer Bash', 'Camera-Ready', 'Cold Front', 'Defuse or Lose',
    'Fast Food Frenzy', 'Fuzzy Heights', 'Goomba Lagoon Race', 'Gold Rush',
    'Hammer It Home', 'Jump the Gun', 'Lumber Tumble', 'Night Lights',
    'On-Again, Off-Again', 'Pickax Dash', 'Platform Peril', 'Piranha Plant Panic',
    'Rhythm Kitchen', 'Scare-ousel', 'Shadow Play', 'Slappy-Go-Round',
    'Squeeze Play', 'Stamp Out!', 'Sunset Standoff', 'Three Throw',
    'Tiny Triathlon', 'Trampleline', 'Unfriendly Skies', 'Wiggler\'s Race',
  ],
  '2v2': [
    'Two-on-Two Hoops', 'Pair-a-Sailing', 'Double-Team Dig', 'Snowball Slalom',
    'Coin Conveyor', 'Paddle Battle', 'Sync or Swim', 'Trolley Trouble',
    'Balloon Busters', 'Boxed In', 'Cart-astrophe', 'Claw Machine Duo',
    'Magma Raft', 'Pizza Partners', 'Rail Riders', 'Sky-High Seesaw',
  ],
  '1v3': [
    'Blame It on the Crane', 'Bowser\'s Claw', 'Cannonball Chaos', 'Chomp\'s Chomping Ground',
    'Laser Dodge', 'Lava Leap', 'Mega-Broom Sweep', 'Pinball Peril',
    'Roller Coaster Escape', 'Sandstorm Surge', 'Spike Ball Barrage', 'Spotlight Chase',
    'Thwomp Stomp', 'UFO Abduction',
  ],
  Duelo: [
    'Quick-Draw Showdown', 'Dice Duel', 'Hammer Duel', 'Bumper Duel',
    'Bridge Balance Duel', 'Coin Grab Duel', 'Target Shootout',
  ],
  Batalla: [
    'Bowser\'s Kaboom Squad', 'Light-Wave Battle', 'Granite Getaway (Batalla)',
    'Sandwiched (Batalla)', 'Cookie Cutters (Batalla)', 'Domino Effect (Batalla)',
  ],
  Jefe: [
    'Aliado: Mario (Showdown)', 'Aliado: Luigi (Showdown)', 'Aliado: Peach (Showdown)',
    'Aliado: Daisy (Showdown)', 'Aliado: Yoshi (Showdown)', 'Aliado: Wario (Showdown)',
    'Aliado: Waluigi (Showdown)', 'Aliado: Rosalina (Showdown)', 'Aliado: Donkey Kong (Showdown)',
    'Aliado: Bowser Jr. (Showdown)', 'Jefe: Impostor Bowser',
  ],
};

function _normalizeTextForSearch(str) {
  return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function getMinigamesForCurrentGame(mgType) {
  const gid = (boardCaptureState?.game?.id || '').toLowerCase();
  const catalog = gid.includes('jamboree') ? JAMBOREE_MINIGAMES : SUPERSTARS_MINIGAMES;
  return catalog[mgType] || catalog.FFA || [];
}

const BOARD_CHARACTER_FALLBACKS = {
  'Goomba': { emoji: '🍄', bg: 'from-amber-700 to-amber-900' },
  'Monty Mole': { emoji: '🐹', bg: 'from-yellow-700 to-stone-800' },
  'Spike': { emoji: '🦖', bg: 'from-emerald-600 to-teal-900' },
  'Ninji': { emoji: '🥷', bg: 'from-slate-700 to-indigo-950' },
};

let boardConfigPlayerOrder = [];
let boardDragSrcPid = null;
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

function getBoardCharacterIconUrl(charName) {
  if (!charName) return null;
  if (charName === 'Boo') return 'static/img/mk8/characters/king_boo.png';
  if (typeof getCharacterIconUrl === 'function') {
    const url = getCharacterIconUrl(charName);
    if (url) return url;
  }
  return null;
}

function getBoardCharacterPortraitHtml(charName, sizeClass = 'w-14 h-14', colorHex = '#6366f1') {
  const url = getBoardCharacterIconUrl(charName);
  if (url) {
    return `<div class="${sizeClass} rounded-2xl bg-slate-900/90 border-2 flex items-center justify-center overflow-hidden p-1 shadow-lg flex-shrink-0" style="border-color: ${colorHex}">
      <img src="${url}" alt="${charName || 'Personaje'}" class="w-full h-full object-contain drop-shadow">
    </div>`;
  }
  const fb = BOARD_CHARACTER_FALLBACKS[charName] || { emoji: '⭐', bg: 'from-indigo-700 to-slate-900' };
  const textSz = sizeClass.includes('w-16') || sizeClass.includes('w-14') ? 'text-2xl' : 'text-sm';
  return `<div class="${sizeClass} rounded-2xl bg-gradient-to-br ${fb.bg} border-2 flex items-center justify-center shadow-lg flex-shrink-0 ${textSz}" style="border-color: ${colorHex}">
    <span>${fb.emoji}</span>
  </div>`;
}

// -----------------------------------------------------------------------------
// DRAG & DROP TURN ORDER (STEP 1 CONFIG)
// -----------------------------------------------------------------------------
function renderBoardTurnOrderConfig() {
  const section = document.getElementById('match-board-order-section');
  const listEl = document.getElementById('match-board-order-list');
  if (!section || !listEl) return;

  const isBoard = isBoardTurnGame(currentMatchGame);
  if (!isBoard || !currentRecordingSession || currentSelectedPlayerIds.size === 0) {
    section.classList.add('hidden');
    return;
  }
  section.classList.remove('hidden');

  const selectedIds = Array.from(currentSelectedPlayerIds);
  // Keep existing order for still-selected players, append newly checked ones
  boardConfigPlayerOrder = boardConfigPlayerOrder.filter(pid => currentSelectedPlayerIds.has(pid));
  selectedIds.forEach(pid => {
    if (!boardConfigPlayerOrder.includes(pid)) boardConfigPlayerOrder.push(pid);
  });

  // If editing an existing match and rule_values.turn_order was saved, hydrate on first render
  if (currentEditingMatchId && boardConfigPlayerOrder.length === selectedIds.length) {
    const existingMatch = (currentRecordingSession.matches || []).find(m => m.id === currentEditingMatchId);
    const savedOrder = existingMatch?.rule_values?.turn_order;
    if (Array.isArray(savedOrder) && savedOrder.length > 0 && !section.dataset.hydratedForMatch) {
      const validSaved = savedOrder.map(Number).filter(pid => currentSelectedPlayerIds.has(pid));
      selectedIds.forEach(pid => { if (!validSaved.includes(pid)) validSaved.push(pid); });
      boardConfigPlayerOrder = validSaved;
      section.dataset.hydratedForMatch = String(currentEditingMatchId);
    }
  } else if (!currentEditingMatchId) {
    delete section.dataset.hydratedForMatch;
  }

  const playersById = Object.fromEntries(currentRecordingSession.players.map(p => [p.id, p]));

  listEl.innerHTML = boardConfigPlayerOrder.map((pid, idx) => {
    const p = playersById[pid];
    if (!p) return '';
    const metricEl = document.querySelector(`[name="metric_${pid}"]`);
    const charName = metricEl ? metricEl.value : '';
    const portrait = getBoardCharacterPortraitHtml(charName, 'w-9 h-9', p.color_hex || '#6366f1');

    return `
      <div draggable="true"
           data-order-pid="${pid}"
           ondragstart="onBoardOrderDragStart(event, ${pid})"
           ondragover="onBoardOrderDragOver(event)"
           ondragleave="onBoardOrderDragLeave(event)"
           ondrop="onBoardOrderDrop(event, ${pid})"
           ondragend="onBoardOrderDragEnd(event)"
           class="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-900/90 border border-slate-800 hover:border-amber-500/50 cursor-grab active:cursor-grabbing transition select-none">
        <div class="flex items-center gap-2.5 min-w-0">
          <span class="text-slate-500 text-sm px-1" title="Arrastra para reordenar">⠿</span>
          <span class="w-6 h-6 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/40 font-black text-xs flex items-center justify-center om-mono flex-shrink-0">${idx + 1}º</span>
          ${portrait}
          <div class="min-w-0">
            <div class="text-xs font-bold text-white truncate">${p.nickname || p.name}</div>
            <div class="text-[10px] text-indigo-300 truncate">${charName || 'Sin personaje'}</div>
          </div>
        </div>
        <div class="flex items-center gap-1 flex-shrink-0">
          <button type="button" onclick="moveBoardPlayerOrder(${idx}, -1)" ${idx === 0 ? 'disabled' : ''} class="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-200 text-xs font-bold transition" title="Subir">↑</button>
          <button type="button" onclick="moveBoardPlayerOrder(${idx}, 1)" ${idx === boardConfigPlayerOrder.length - 1 ? 'disabled' : ''} class="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-200 text-xs font-bold transition" title="Bajar">↓</button>
        </div>
      </div>
    `;
  }).join('');
}

function onBoardOrderDragStart(e, pid) {
  boardDragSrcPid = pid;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', String(pid));
  if (e.currentTarget) e.currentTarget.classList.add('opacity-50', 'border-amber-400');
}

function onBoardOrderDragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  if (e.currentTarget) e.currentTarget.classList.add('border-amber-400', 'bg-amber-500/10');
}

function onBoardOrderDragLeave(e) {
  if (e.currentTarget) e.currentTarget.classList.remove('border-amber-400', 'bg-amber-500/10');
}

function onBoardOrderDrop(e, targetPid) {
  e.preventDefault();
  if (e.currentTarget) e.currentTarget.classList.remove('border-amber-400', 'bg-amber-500/10');
  const srcPid = boardDragSrcPid || parseInt(e.dataTransfer.getData('text/plain'), 10);
  if (!srcPid || srcPid === targetPid) return;

  const fromIdx = boardConfigPlayerOrder.indexOf(srcPid);
  const toIdx = boardConfigPlayerOrder.indexOf(targetPid);
  if (fromIdx < 0 || toIdx < 0) return;

  boardConfigPlayerOrder.splice(fromIdx, 1);
  boardConfigPlayerOrder.splice(toIdx, 0, srcPid);
  renderBoardTurnOrderConfig();
}

function onBoardOrderDragEnd(e) {
  boardDragSrcPid = null;
  if (e.currentTarget) e.currentTarget.classList.remove('opacity-50', 'border-amber-400');
}

function moveBoardPlayerOrder(idx, delta) {
  const newIdx = idx + delta;
  if (newIdx < 0 || newIdx >= boardConfigPlayerOrder.length) return;
  const [moved] = boardConfigPlayerOrder.splice(idx, 1);
  boardConfigPlayerOrder.splice(newIdx, 0, moved);
  renderBoardTurnOrderConfig();
}

function shuffleBoardPlayerOrder() {
  for (let i = boardConfigPlayerOrder.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [boardConfigPlayerOrder[i], boardConfigPlayerOrder[j]] = [boardConfigPlayerOrder[j], boardConfigPlayerOrder[i]];
  }
  renderBoardTurnOrderConfig();
  showToast('🎲 Orden de turno sorteado', 'success');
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
  if (filter) filter.value = gameId;
  loadDashboard();
}

function startNewSessionForGame(gameId) {
  switchTab('sessions');
  const gameSel = document.getElementById('session-game-select');
  if (gameSel) gameSel.value = gameId;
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
  const topMinigames = (data && data.top_minigames) || [];
  const eventsSummary = (data && data.board_events_summary) || {};
  const stealPairs = eventsSummary.steal_pairs || [];
  const chaosStats = eventsSummary.player_chaos_stats || [];

  if (pStats.length === 0 && spaces.length === 0 && stealPairs.length === 0 && chaosStats.length === 0) {
    telemetryEl.innerHTML = `<div class="text-center py-6 text-slate-500 text-xs">Registra eventos destacados (robos, Bowser, Chance Time) o turnos para ver telemetría del tablero.</div>`;
    return;
  }

  const chaosHtml = (stealPairs.length > 0 || chaosStats.length > 0) ? `
    <div class="space-y-2.5">
      <div class="text-[10px] font-bold uppercase tracking-wider text-purple-300 om-mono">⚡ Robos, Bowser y Chance Time (${eventsSummary.total_events || 0} eventos)</div>
      ${stealPairs.length > 0 ? `
        <div class="flex flex-wrap gap-1.5">
          ${stealPairs.map(sp => `
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-purple-950/40 border border-purple-500/35 text-[11px] text-slate-200">
              <span>👻</span>
              <strong style="color: ${sp.thief_color}">${sp.thief_name}</strong>
              <span class="text-slate-400">→ robó a →</span>
              <strong style="color: ${sp.victim_color}">${sp.victim_name}</strong>
              ${sp.stars > 0 ? `<span class="font-mono font-bold text-yellow-300">${sp.stars}⭐</span>` : ''}
              ${sp.coins > 0 ? `<span class="font-mono font-bold text-amber-300">${sp.coins}🪙</span>` : ''}
            </span>
          `).join('')}
        </div>
      ` : ''}
      ${chaosStats.length > 0 ? `
        <div class="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/70">
          <table class="w-full text-left text-xs text-slate-300">
            <thead class="bg-slate-900/90 text-[10px] uppercase text-slate-400 border-b border-slate-800 om-mono">
              <tr>
                <th class="py-2 px-2.5">Jugador</th>
                <th class="py-2 px-2 text-center">👻 Robó ⭐</th>
                <th class="py-2 px-2 text-center">🎯 Le Robaron</th>
                <th class="py-2 px-2 text-center">🐢 Bowser</th>
                <th class="py-2 px-2 text-center">⏰ Chance</th>
                <th class="py-2 px-2 text-center">💀 Otras</th>
              </tr>
            </thead>
            <tbody>
              ${chaosStats.map(cs => `
                <tr class="border-b border-slate-800/60 last:border-0">
                  <td class="py-2 px-2.5 font-bold text-white flex items-center gap-1.5">
                    <span class="w-2 h-2 rounded-full" style="background-color: ${cs.color_hex}"></span>
                    <span>${cs.nickname}</span>
                  </td>
                  <td class="py-2 px-2 text-center font-mono text-purple-300 font-bold">${cs.stars_stolen}⭐${cs.coins_stolen ? ` <span class="text-[10px] text-amber-300">+${cs.coins_stolen}🪙</span>` : ''}</td>
                  <td class="py-2 px-2 text-center font-mono text-rose-300">${cs.stars_stolen_from}⭐</td>
                  <td class="py-2 px-2 text-center font-mono text-red-400">${cs.stars_lost_bowser}⭐</td>
                  <td class="py-2 px-2 text-center font-mono text-sky-300">${cs.stars_lost_chance}⭐</td>
                  <td class="py-2 px-2 text-center font-mono text-slate-400">${cs.stars_lost_other}⭐</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : ''}
    </div>
  ` : '';

  if (pStats.length === 0 && spaces.length === 0) {
    telemetryEl.innerHTML = chaosHtml;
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

  const minigamesHtml = topMinigames.length > 0
    ? topMinigames.map(mg => `<span class="px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-200 text-[11px] font-semibold">🕹️ ${mg.name} <strong class="text-amber-300">×${mg.count}</strong></span>`).join('')
    : '';

  telemetryEl.innerHTML = `
    ${chaosHtml}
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
    ${minigamesHtml ? `
      <div class="space-y-1.5">
        <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400 om-mono">🕹️ Minijuegos Más Jugados</div>
        <div class="flex flex-wrap gap-1.5">${minigamesHtml}</div>
      </div>
    ` : ''}
  `;
}

// -----------------------------------------------------------------------------
// TURN-BY-TURN 5-STAGE ENGINE (1 CHARACTER AT A TIME)
// -----------------------------------------------------------------------------
function _makeDefaultTurnStages() {
  return {
    item_effect: {
      type: '',
      label: '',
      target_player_id: null,
      coins_delta: 0,
      stars_delta: 0,
      target_coins_delta: 0,
      target_stars_delta: 0,
      item_gained: '',
      item_lost: '',
    },
    dice_mode: 'normal', // normal | cursed | mushroom | double | triple | custom
    dice_rolls: [0],
    dice_modifier: 0,
    dice_bonus_coins: 0,
    mid_events: [],
    space_coins_delta: 0,
    space_stars_delta: 0,
    space_item_gained: '',
    space_item_lost: '',
    last_five_turns: false,
    completed: false,
  };
}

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
    turn_stages: _makeDefaultTurnStages(),
  };
}

function _makeDefaultBoardTurn(turnNumber, orderedPlayers) {
  return {
    turn_number: turnNumber,
    minigame_type: 'FFA',
    minigame_name: '',
    minigame_winners: [],
    minigame_coins: 10,
    notes: '',
    events: orderedPlayers.map((p, idx) => _makeDefaultBoardEvent(p.id, idx + 1)),
  };
}

function syncBoardEventFromStages(ev) {
  if (!ev) return;
  if (!ev.turn_stages || typeof ev.turn_stages !== 'object') {
    ev.turn_stages = _makeDefaultTurnStages();
  }
  const st = ev.turn_stages;
  const ie = st.item_effect || {};
  const mids = Array.isArray(st.mid_events) ? st.mid_events : [];

  // Dice total
  const rolls = Array.isArray(st.dice_rolls) ? st.dice_rolls : [ev.dice_roll || 0];
  const rollSum = rolls.reduce((acc, v) => acc + (parseInt(v, 10) || 0), 0);
  const mod = parseInt(st.dice_modifier || 0, 10) || 0;
  ev.dice_roll = rollSum > 0 ? Math.max(0, rollSum + mod) : (parseInt(ev.dice_roll, 10) || 0);

  // Coins & Stars total delta across all stages
  let cDelta = (parseInt(ie.coins_delta || 0, 10) || 0)
    + (parseInt(st.dice_bonus_coins || 0, 10) || 0)
    + (parseInt(st.space_coins_delta || 0, 10) || 0);
  let sDelta = (parseInt(ie.stars_delta || 0, 10) || 0)
    + (parseInt(st.space_stars_delta || 0, 10) || 0);

  let boughtStar = ie.type === 'golden_pipe_star';
  let stoleStar = ie.type === 'boo_bell_star';
  let lostStar = (parseInt(st.space_stars_delta || 0, 10) || 0) < 0;
  let hiddenBlock = false;
  let jamboreeBuddy = false;

  const gainedItems = [];
  const lostItems = [];
  if (ie.item_gained) gainedItems.push(ie.item_gained);
  if (ie.item_lost) lostItems.push(ie.item_lost);
  if (st.space_item_gained) gainedItems.push(st.space_item_gained);
  if (st.space_item_lost) lostItems.push(st.space_item_lost);

  mids.forEach(me => {
    cDelta += parseInt(me.coins_delta || 0, 10) || 0;
    sDelta += parseInt(me.stars_delta || 0, 10) || 0;
    if (me.bought_star || me.type === 'bought_star') boughtStar = true;
    if (me.stole_star || me.type === 'boo_star') stoleStar = true;
    if (me.lost_star || (parseInt(me.stars_delta || 0, 10) || 0) < 0) lostStar = true;
    if (me.hidden_block || me.type === 'hidden_block') hiddenBlock = true;
    if (me.jamboree_buddy || me.type === 'jamboree_buddy') jamboreeBuddy = true;
    if (me.item_gained) gainedItems.push(me.item_gained);
    if (me.item_lost) lostItems.push(me.item_lost);
  });

  ev.coins_delta = cDelta;
  ev.stars_delta = sDelta;
  ev.bought_star = boughtStar;
  ev.stole_star = stoleStar;
  ev.lost_star = lostStar;
  ev.hidden_block = hiddenBlock;
  ev.jamboree_buddy = jamboreeBuddy;
  ev.item_gained = gainedItems[gainedItems.length - 1] || '';
  ev.item_lost = lostItems[lostItems.length - 1] || '';
}

function isPlayerCursedOnTurn(turnIdx, playerId) {
  if (!boardCaptureState) return false;
  // Check previous turn for any player cursing playerId
  if (turnIdx > 0) {
    const prevTurn = boardCaptureState.turns[turnIdx - 1];
    if (prevTurn) {
      for (const ev of (prevTurn.events || [])) {
        const ie = ev.turn_stages?.item_effect;
        if (ie && ie.type === 'curse_target' && Number(ie.target_player_id) === Number(playerId)) {
          return true;
        }
      }
    }
  }
  // Also check earlier players in the SAME turn who already went before playerId
  const curTurn = boardCaptureState.turns[turnIdx];
  if (curTurn) {
    for (const ev of (curTurn.events || [])) {
      if (ev.player_id === playerId) break;
      const ie = ev.turn_stages?.item_effect;
      if (ie && ie.type === 'curse_target' && Number(ie.target_player_id) === Number(playerId)) {
        return true;
      }
    }
  }
  return false;
}

async function startBoardCaptureMode() {
  if (!currentRecordingSession) return;
  if (typeof loadCustomBoardMapsMeta === 'function') {
    await loadCustomBoardMapsMeta();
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
  document.querySelectorAll('[name^="rule_"]').forEach(inp => {
    const key = inp.name.replace('rule_', '');
    ruleValues[key] = inp.value;
  });

  // Build players list respecting Drag & Drop turn order
  const playersById = Object.fromEntries(currentRecordingSession.players.map(p => [p.id, p]));
  const orderedIds = boardConfigPlayerOrder.filter(pid => currentSelectedPlayerIds.has(pid));
  Array.from(currentSelectedPlayerIds).forEach(pid => {
    if (!orderedIds.includes(pid)) orderedIds.push(pid);
  });
  const orderedPlayers = orderedIds.map(pid => playersById[pid]).filter(Boolean);
  ruleValues.turn_order = orderedIds;

  const playerMetrics = {};
  orderedPlayers.forEach(p => {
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
        events: orderedPlayers.map((p, idx) => {
          const found = (t.events || []).find(ev => ev.player_id === p.id);
          if (found) {
            const baseStages = _makeDefaultTurnStages();
            const mergedStages = (found.turn_stages && typeof found.turn_stages === 'object' && Object.keys(found.turn_stages).length > 0)
              ? {
                  ...baseStages,
                  ...found.turn_stages,
                  item_effect: { ...baseStages.item_effect, ...(found.turn_stages.item_effect || {}) },
                  mid_events: Array.isArray(found.turn_stages.mid_events) ? found.turn_stages.mid_events : [],
                }
              : {
                  ...baseStages,
                  dice_rolls: [found.dice_roll || 0],
                  space_coins_delta: found.coins_delta || 0,
                  space_stars_delta: found.stars_delta || 0,
                  space_item_gained: found.item_gained || '',
                  space_item_lost: found.item_lost || '',
                  completed: Boolean(found.dice_roll > 0),
                };
            return {
              player_id: p.id,
              turn_order: idx + 1,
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
              turn_stages: mergedStages,
            };
          }
          return _makeDefaultBoardEvent(p.id, idx + 1);
        }),
      }));
      bonusStars = Array.isArray(existingMatch.bonus_stars) ? existingMatch.bonus_stars.map(b => ({ ...b })) : [];
    }
  }

  while (turns.length < totalTurns) {
    turns.push(_makeDefaultBoardTurn(turns.length + 1, orderedPlayers));
  }

  const boardGraph = typeof getBoardGraph === 'function' ? getBoardGraph(ruleValues.tablero) : null;
  const starNodeId = ruleValues.star_node_id || (boardGraph ? boardGraph.defaultStarNodeId : 'n5');

  boardCaptureState = {
    sessionId: currentRecordingSession.id,
    editingMatchId: currentEditingMatchId,
    game: currentMatchGame,
    matchType,
    isPractice,
    notes,
    ruleValues,
    players: orderedPlayers,
    playerMetrics,
    totalTurns: turns.length,
    currentTurnIdx: 0,
    activeSlot: 0,      // 0..(players.length-1) or 'minigame'
    currentStage: 3,    // Turn 1 starts with empty backpack -> straight to Dice!
    turns,
    bonusStars,
    boardGraph,
    starNodeId,
  };
  boardShowAllItemsFallback = false;
  boardShopDrawerOpen = false;
  boardMapMoveMode = null;

  showMatchModalStep('board_capture');

  const boardName = ruleValues.tablero || matchType;
  document.getElementById('match-modal-title').innerHTML = `<span>🎲</span> Captura Turno a Turno · ${currentMatchGame?.name || 'Mario Party'}`;
  document.getElementById('match-modal-subtitle').textContent = `${boardName} · ${turns.length} turnos`;
  document.getElementById('board-rules-summary').textContent = `${boardName} · ${matchType}`;

  const bonusPlayerSel = document.getElementById('board-bonus-player');
  if (bonusPlayerSel) {
    bonusPlayerSel.innerHTML = orderedPlayers.map(p => `<option value="${p.id}">${p.nickname || p.name}</option>`).join('');
  }
  toggleBoardBonusStarsPanel(false);
  renderBoardBonusStarsList();
  renderBoardCaptureTurn();
  if (typeof scheduleActiveMatchDraftSave === 'function') {
    scheduleActiveMatchDraftSave(true);
  }
}

function resumeBoardCaptureFromDraft(ds) {
  if (!ds) return;
  boardCaptureState = {
    ...ds,
    boardGraph: ds.boardGraph || (typeof getBoardGraph === 'function' ? getBoardGraph(ds.ruleValues?.tablero) : null),
  };
  boardShowAllItemsFallback = false;
  boardShopDrawerOpen = false;
  boardMapMoveMode = null;

  showMatchModalStep('board_capture');

  const boardName = boardCaptureState.ruleValues?.tablero || boardCaptureState.matchType || 'Mario Party';
  document.getElementById('match-modal-title').innerHTML = `<span>🎲</span> Captura Turno a Turno · ${boardCaptureState.game?.name || 'Mario Party'} (En Curso)`;
  document.getElementById('match-modal-subtitle').textContent = `${boardName} · ${(boardCaptureState.turns || []).length} turnos`;
  document.getElementById('board-rules-summary').textContent = `${boardName} · ${boardCaptureState.matchType || ''}`;

  const bonusPlayerSel = document.getElementById('board-bonus-player');
  if (bonusPlayerSel && Array.isArray(boardCaptureState.players)) {
    bonusPlayerSel.innerHTML = boardCaptureState.players.map(p => `<option value="${p.id}">${p.nickname || p.name}</option>`).join('');
  }
  toggleBoardBonusStarsPanel(false);
  renderBoardBonusStarsList();
  renderBoardCaptureTurn();
  if (typeof setAutosaveStatus === 'function') {
    setAutosaveStatus('💾 Guardado', 'saved');
  }
}

function recomputeBoardInventories(upToTurnIdx = null, upToPlayerIdx = null) {
  if (!boardCaptureState) return {};
  const inv = {};
  boardCaptureState.players.forEach(p => { inv[p.id] = []; });

  const addItem = (pid, itemName) => {
    if (!itemName || !inv[pid]) return;
    if (inv[pid].length < 3) inv[pid].push(itemName);
    else inv[pid][2] = itemName; // Replace 3rd slot if full
  };
  const removeItem = (pid, itemName) => {
    if (!itemName || !inv[pid]) return;
    const i = inv[pid].indexOf(itemName);
    if (i >= 0) inv[pid].splice(i, 1);
  };

  const maxTurn = upToTurnIdx !== null ? upToTurnIdx : boardCaptureState.turns.length - 1;
  for (let tIdx = 0; tIdx <= maxTurn && tIdx < boardCaptureState.turns.length; tIdx++) {
    const t = boardCaptureState.turns[tIdx];
    for (let pIdx = 0; pIdx < boardCaptureState.players.length; pIdx++) {
      // Stop BEFORE the active player's current turn when computing pre-turn backpack
      if (tIdx === maxTurn && upToPlayerIdx !== null && pIdx >= upToPlayerIdx) break;
      const p = boardCaptureState.players[pIdx];
      const ev = (t.events || []).find(e => e.player_id === p.id);
      if (!ev) continue;

      if (ev.item_used) removeItem(p.id, ev.item_used);

      const st = ev.turn_stages || {};
      const ie = st.item_effect || {};
      if (ie.item_gained) addItem(p.id, ie.item_gained);
      if (ie.item_lost) removeItem(p.id, ie.item_lost);
      if (ie.target_player_id && ie.target_item_lost) {
        removeItem(ie.target_player_id, ie.target_item_lost);
      }

      (st.mid_events || []).forEach(me => {
        if (me.item_gained) addItem(p.id, me.item_gained);
        if (me.item_lost) removeItem(p.id, me.item_lost);
      });

      if (st.space_item_gained) addItem(p.id, st.space_item_gained);
      if (st.space_item_lost) removeItem(p.id, st.space_item_lost);

      // Legacy fallback if no turn_stages
      if (!st.item_effect && !(st.mid_events || []).length && !st.space_item_gained && ev.item_gained) {
        addItem(p.id, ev.item_gained);
      }
      if (!st.space_item_lost && ev.item_lost) {
        removeItem(p.id, ev.item_lost);
      }
    }
  }
  return inv;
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

      // Apply cross-player target deltas (e.g. Boo Bell / Boo stealing from rival)
      const stages = ev.turn_stages || {};
      const ie = stages.item_effect || {};
      if (ie.target_player_id && totals[ie.target_player_id] && ie.target_player_id !== ev.player_id) {
        totals[ie.target_player_id].coins = Math.max(0, totals[ie.target_player_id].coins + (parseInt(ie.target_coins_delta || 0, 10) || 0));
        totals[ie.target_player_id].stars = Math.max(0, totals[ie.target_player_id].stars + (parseInt(ie.target_stars_delta || 0, 10) || 0));
      }
      (stages.mid_events || []).forEach(me => {
        if (me.target_player_id && totals[me.target_player_id] && me.target_player_id !== ev.player_id) {
          totals[me.target_player_id].coins = Math.max(0, totals[me.target_player_id].coins + (parseInt(me.target_coins_delta || 0, 10) || 0));
          totals[me.target_player_id].stars = Math.max(0, totals[me.target_player_id].stars + (parseInt(me.target_stars_delta || 0, 10) || 0));
        }
      });
      (stages.extra_player_deltas || []).forEach(ex => {
        if (ex && ex.player_id && totals[ex.player_id] && ex.player_id !== ev.player_id) {
          totals[ex.player_id].coins = Math.max(0, totals[ex.player_id].coins + (parseInt(ex.coins_delta || 0, 10) || 0));
          totals[ex.player_id].stars = Math.max(0, totals[ex.player_id].stars + (parseInt(ex.stars_delta || 0, 10) || 0));
        }
      });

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
  if (grid) {
    grid.innerHTML = ranked.map((p, idx) => {
      const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}º`;
      return `
        <div class="p-1.5 rounded-xl bg-slate-900 border ${idx === 0 ? 'border-amber-500/50' : 'border-slate-800'} flex items-center justify-between gap-1.5">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="text-xs">${medal}</span>
            ${getBoardCharacterPortraitHtml(p.character, 'w-6 h-6', p.color_hex)}
            <span class="text-[11px] font-bold text-white truncate">${p.nickname || p.name}</span>
          </div>
          <div class="text-right font-mono flex-shrink-0 leading-tight">
            <div class="text-[11px] font-black text-yellow-300">⭐${p.stars}</div>
            <div class="text-[10px] font-bold text-amber-200">🪙${p.coins}</div>
          </div>
        </div>
      `;
    }).join('');
  }

  const completedTurns = boardCaptureState.turns.filter(t =>
    t.events.some(ev => ev.dice_roll > 0 || ev.coins_delta !== 0 || ev.stars_delta !== 0) || (t.minigame_winners || []).length > 0
  ).length;
  const summaryEl = document.getElementById('board-live-turns-summary');
  if (summaryEl) {
    const bonusCnt = (boardCaptureState.bonusStars || []).length;
    summaryEl.textContent = `${completedTurns}/${boardCaptureState.totalTurns} turnos${bonusCnt ? ` · +${bonusCnt}⭐ extra` : ''}`;
  }
}

function _getActiveBoardPlayerAndEvent() {
  if (!boardCaptureState || boardCaptureState.activeSlot === 'minigame') return { player: null, ev: null };
  const player = boardCaptureState.players[boardCaptureState.activeSlot];
  const turn = boardCaptureState.turns[boardCaptureState.currentTurnIdx];
  if (!player || !turn) return { player: null, ev: null };
  let ev = turn.events.find(e => e.player_id === player.id);
  if (!ev) {
    ev = _makeDefaultBoardEvent(player.id, boardCaptureState.activeSlot + 1);
    turn.events.push(ev);
  }
  if (!ev.turn_stages) ev.turn_stages = _makeDefaultTurnStages();
  return { player, ev, turn };
}

function renderBoardCaptureTurn() {
  if (!boardCaptureState) return;
  if (typeof scheduleActiveMatchDraftSave === 'function') {
    scheduleActiveMatchDraftSave(false);
  }
  const idx = boardCaptureState.currentTurnIdx;
  const turn = boardCaptureState.turns[idx];
  const total = boardCaptureState.totalTurns;

  document.getElementById('board-turn-counter').textContent = `Turno ${turn.turn_number} de ${total}`;

  // 1. Turn Pills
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
      return `<button type="button" onclick="boardJumpToTurn(${tIdx})" class="px-2 py-0.5 rounded-lg border text-[11px] om-mono flex-shrink-0 transition ${cls}">T${t.turn_number}</button>`;
    }).join('');
  }

  // 2. Turn Order Progress Strip (Player 1 -> Player 2 -> ... -> Minigame)
  const stripEl = document.getElementById('board-turn-order-strip');
  if (stripEl) {
    const playerPills = boardCaptureState.players.map((p, pIdx) => {
      const ev = turn.events.find(e => e.player_id === p.id);
      const done = Boolean(ev && (ev.turn_stages?.completed || ev.dice_roll > 0));
      const active = boardCaptureState.activeSlot === pIdx;
      const charName = boardCaptureState.playerMetrics[p.id]?.character || '';
      const cls = active
        ? 'bg-indigo-600/30 text-white border-indigo-400 ring-1 ring-indigo-400/50 font-black'
        : done
          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35 font-bold'
          : 'bg-slate-900 text-slate-400 border-slate-800 hover:border-slate-600';
      return `<button type="button" onclick="boardSelectPlayerSlot(${pIdx})" class="px-2.5 py-1 rounded-xl border text-[11px] flex items-center gap-1.5 flex-shrink-0 transition ${cls}">
        <span class="om-mono opacity-75">${pIdx + 1}º</span>
        ${getBoardCharacterPortraitHtml(charName, 'w-5 h-5', p.color_hex)}
        <span>${p.nickname || p.name}</span>
        ${done ? '<span class="text-emerald-400">✓</span>' : ''}
      </button>`;
    }).join('<span class="text-slate-600 text-xs flex-shrink-0">→</span>');

    const mgActive = boardCaptureState.activeSlot === 'minigame';
    const mgDone = (turn.minigame_winners || []).length > 0 || turn.minigame_type === 'Ninguno';
    const mgCls = mgActive
      ? 'bg-amber-500/25 text-amber-200 border-amber-400 ring-1 ring-amber-400/50 font-black'
      : mgDone
        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35 font-bold'
        : 'bg-slate-900 text-slate-400 border-slate-800 hover:border-slate-600';

    stripEl.innerHTML = `${playerPills}<span class="text-slate-600 text-xs flex-shrink-0">→</span>
      <button type="button" onclick="boardSelectPlayerSlot('minigame')" class="px-2.5 py-1 rounded-xl border text-[11px] flex items-center gap-1 flex-shrink-0 transition ${mgCls}">
        <span>🕹️</span><span>Minijuego</span>${mgDone ? '<span class="text-emerald-400">✓</span>' : ''}
      </button>`;
  }

  // 3. Live Standings
  renderBoardLiveStandings();

  // 3B. Interactive Smart Board Map (Level 3)
  renderBoardSmartMap();

  // 4. Focused Stage Area (Single Player 5-Stage OR End-of-Turn Minigame)
  const container = document.getElementById('board-focused-stage-container');
  if (!container) return;

  if (boardCaptureState.activeSlot === 'minigame') {
    container.innerHTML = _renderBoardMinigameStageHtml(turn);
  } else {
    container.innerHTML = _renderBoardSinglePlayerStageHtml();
  }

  // 5. Update Global Footer Buttons
  _updateBoardFooterButtons();
}

function _renderBoardSinglePlayerStageHtml() {
  const { player, ev, turn } = _getActiveBoardPlayerAndEvent();
  if (!player || !ev) return '';

  const st = ev.turn_stages;
  const charName = boardCaptureState.playerMetrics[player.id]?.character || '';
  const totals = recomputeBoardRunningTotals(null)[player.id] || { stars: 0, coins: 10 };
  const preTurnInventories = recomputeBoardInventories(boardCaptureState.currentTurnIdx, boardCaptureState.activeSlot);
  const myBackpack = preTurnInventories[player.id] || [];
  const cursed = isPlayerCursedOnTurn(boardCaptureState.currentTurnIdx, player.id);
  const stage = boardCaptureState.currentStage;
  const isLast5Default = (boardCaptureState.totalTurns - turn.turn_number) < 5;

  // Auto-apply cursed mode if player was cursed and hasn't chosen a dice item
  if (cursed && !ev.item_used && st.dice_mode === 'normal') {
    st.dice_mode = 'cursed';
  }

  const stageDefs = [
    { num: 1, icon: '🎒', label: `Objeto (${myBackpack.length})` },
    { num: 2, icon: '✨', label: 'Efecto' },
    { num: 3, icon: '🎲', label: 'Dado' },
    { num: 4, icon: '🛤️', label: `Eventos${(st.mid_events || []).length ? ` (${st.mid_events.length})` : ''}` },
    { num: 5, icon: '🗺️', label: 'Casilla' },
  ];

  const stepperHtml = stageDefs.map(sd => {
    const active = stage === sd.num;
    const passed = stage > sd.num;
    const cls = active
      ? 'bg-indigo-600 text-white border-indigo-400 shadow-lg font-black'
      : passed
        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35 font-bold'
        : 'bg-slate-900 text-slate-400 border-slate-800 hover:border-slate-600';
    return `<button type="button" onclick="boardSelectStage(${sd.num})" class="flex-1 min-w-[74px] px-2 py-1.5 rounded-xl border text-[11px] flex items-center justify-center gap-1 transition ${cls}">
      <span>${sd.icon}</span><span>${sd.num}. ${sd.label}</span>
    </button>`;
  }).join('');

  let stageBodyHtml = '';
  if (stage === 1) stageBodyHtml = _renderStage1ItemUsedHtml(ev, cursed, myBackpack);
  else if (stage === 2) stageBodyHtml = _renderStage2ItemEffectHtml(player, ev, preTurnInventories, totals.coins);
  else if (stage === 3) stageBodyHtml = _renderStage3DiceRollHtml(ev, cursed, isLast5Default);
  else if (stage === 4) stageBodyHtml = _renderStage4MidEventsHtml(player, ev, totals.coins);
  else stageBodyHtml = _renderStage5FinalSpaceHtml(ev, isLast5Default);

  const backpackBadges = myBackpack.length > 0
    ? myBackpack.map(it => `<span class="px-1.5 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-[10px] text-slate-200">${MARIO_PARTY_ITEMS_MAP[it]?.emoji || '🎒'} ${it}</span>`).join('')
    : `<span class="text-[10px] text-slate-500">Mochila vacía (0/3)</span>`;

  return `
    <!-- Hero Character Card -->
    <div class="p-3.5 rounded-2xl bg-gradient-to-br from-slate-900 via-slate-950 to-indigo-950/30 border border-slate-800 space-y-2.5 shadow-lg">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          ${getBoardCharacterPortraitHtml(charName, 'w-16 h-16', player.color_hex)}
          <div class="min-w-0">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-500/35 text-[10px] font-black om-mono">TURNO ${boardCaptureState.activeSlot + 1}º</span>
              <h4 class="text-base sm:text-lg font-black text-white truncate">${player.nickname || player.name}</h4>
            </div>
            <div class="text-xs text-indigo-300 font-bold">${charName || 'Sin personaje'}</div>
            <div class="flex flex-wrap items-center gap-1 mt-1">
              ${cursed ? `<span class="px-2 py-0.5 rounded-full bg-purple-600/25 text-purple-200 border border-purple-400/50 text-[10px] font-black">☠️ Dado Maldito (1–3)</span>` : ''}
              ${backpackBadges}
            </div>
          </div>
        </div>

        <div class="flex items-center gap-2.5 bg-slate-950/90 border border-slate-800 rounded-xl px-3 py-2 font-mono">
          <div class="text-center">
            <div class="text-[10px] text-slate-400 uppercase">Total</div>
            <div class="text-sm font-black text-yellow-300">⭐ ${totals.stars}</div>
            <div class="text-xs font-bold text-amber-200">🪙 ${totals.coins}</div>
          </div>
          <div class="h-8 w-px bg-slate-800"></div>
          <div class="text-center">
            <div class="text-[10px] text-slate-400 uppercase">Turno</div>
            <div class="text-xs font-black ${ev.stars_delta >= 0 ? 'text-emerald-400' : 'text-rose-400'}">Δ⭐ ${ev.stars_delta >= 0 ? '+' : ''}${ev.stars_delta}</div>
            <div class="text-xs font-bold ${ev.coins_delta >= 0 ? 'text-emerald-300' : 'text-rose-300'}">Δ🪙 ${ev.coins_delta >= 0 ? '+' : ''}${ev.coins_delta}</div>
          </div>
        </div>
      </div>

      <!-- 5-Stage Interactive Stepper -->
      <div class="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        ${stepperHtml}
      </div>
    </div>

    <!-- Active Stage Content -->
    <div class="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-3">
      ${stageBodyHtml}
    </div>
  `;
}

// --- STAGE 1: SMART BACKPACK ITEM SELECTOR ---
function _renderStage1ItemUsedHtml(ev, cursed, myBackpack) {
  const backpackCards = myBackpack.length > 0
    ? `<div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
        ${myBackpack.map(name => {
          const it = MARIO_PARTY_ITEMS_MAP[name] || { name, emoji: '🎒' };
          const active = ev.item_used === name;
          return `<button type="button" onclick="boardSelectItemUsed('${name.replace(/'/g, "\\'")}')" class="p-3 rounded-xl border text-left transition flex items-center gap-2.5 ${active ? 'bg-indigo-600 text-white border-indigo-400 shadow-lg' : 'bg-slate-900 text-white border-slate-700 hover:border-indigo-400'}">
            <span class="text-2xl">${it.emoji}</span>
            <div class="min-w-0">
              <div class="text-xs font-black truncate">${name}</div>
              <div class="text-[10px] text-indigo-200 opacity-80">Tocar para usar</div>
            </div>
          </button>`;
        }).join('')}
      </div>`
    : `<div class="p-3 rounded-xl bg-slate-900/60 border border-dashed border-slate-800 text-center text-xs text-slate-400">
        🎒 Este jugador no tiene objetos en su mochila aún. Toca <strong>Tirar sin objeto</strong> para pasar directo al dado.
      </div>`;

  const fallbackHtml = boardShowAllItemsFallback
    ? `<div class="pt-2 border-t border-slate-800 space-y-2">
        <div class="text-[10px] font-bold uppercase text-slate-400 om-mono">Catálogo completo (si obtuvo un objeto antes sin anotarlo)</div>
        <div class="flex flex-wrap gap-1.5">
          ${MARIO_PARTY_ITEMS_META.map(it => `<button type="button" onclick="boardSelectItemUsed('${it.name.replace(/'/g, "\\'")}')" class="px-2 py-1 rounded-lg border text-[11px] font-semibold ${ev.item_used === it.name ? 'bg-indigo-600 text-white border-indigo-400' : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-indigo-500/50'}">${it.emoji} ${it.name}</button>`).join('')}
        </div>
      </div>`
    : '';

  return `
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <div class="text-xs font-black text-white uppercase tracking-wider">Etapa 1 · Mochila del Jugador (${myBackpack.length}/3)</div>
        <div class="text-[11px] text-slate-400">Solo mostramos los objetos que tiene en su inventario.</div>
      </div>
      <button type="button" onclick="boardSelectItemUsed('')" class="px-4 py-2 rounded-xl bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/50 text-emerald-200 text-xs font-black shadow transition">
        🎲 Tirar sin objeto →
      </button>
    </div>

    ${cursed ? `<div class="p-2.5 rounded-xl bg-purple-950/40 border border-purple-500/40 text-xs text-purple-200">☠️ <strong>Dado Maldito activo</strong> de un turno anterior (1–3).</div>` : ''}

    ${backpackCards}

    <div class="flex justify-end">
      <button type="button" onclick="boardShowAllItemsFallback = !boardShowAllItemsFallback; renderBoardCaptureTurn();" class="text-[11px] text-slate-400 hover:text-indigo-300 underline">
        ${boardShowAllItemsFallback ? 'Ocultar catálogo completo' : '+ Usar otro objeto del catálogo'}
      </button>
    </div>
    ${fallbackHtml}
  `;
}

// --- STAGE 2: CONTEXTUAL ITEM EFFECT (BASED ON THE ITEM USED) ---
function _renderStage2ItemEffectHtml(player, ev, preTurnInventories, playerCoins) {
  const ie = ev.turn_stages.item_effect;
  const meta = MARIO_PARTY_ITEMS_MAP[ev.item_used] || {};
  const kind = meta.effectKind || 'generic';
  const rivals = boardCaptureState.players.filter(p => p.id !== player.id);
  const totals = recomputeBoardRunningTotals(null);

  let contextualBody = '';

  if (kind === 'golden_pipe') {
    contextualBody = `
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button type="button" onclick="applyBoardItemEffectPreset('golden_pipe_star', true)" class="p-3.5 rounded-xl border text-left transition ${ie.type === 'golden_pipe_star' ? 'bg-yellow-500/25 border-yellow-400 text-yellow-100' : 'bg-slate-900 border-yellow-500/40 hover:bg-yellow-500/15 text-white'}">
          <div class="text-sm font-black">⭐ Compró la Estrella (-20🪙, +1⭐)</div>
          <div class="text-[11px] text-slate-300">Descuenta 20🪙, suma 1⭐ y pasa al Dado</div>
        </button>
        <button type="button" onclick="applyBoardItemEffectPreset('clear', true)" class="p-3.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-left text-slate-200">
          <div class="text-sm font-bold">🌀 Solo teletransporte (no compró)</div>
          <div class="text-[11px] text-slate-400">Continuar directo al Dado →</div>
        </button>
      </div>
    `;
  } else if (kind === 'curse_target') {
    contextualBody = `
      <div class="space-y-2">
        <div class="text-xs font-bold text-purple-200">☠️ ¿A quién le lanzó el Dado Maldito? (Su próximo dado será 1–3)</div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
          ${boardCaptureState.players.map(target => {
            const selected = Number(ie.target_player_id) === target.id && ie.type === 'curse_target';
            const cName = boardCaptureState.playerMetrics[target.id]?.character || '';
            return `<button type="button" onclick="applyBoardCurseTarget(${target.id})" class="p-2.5 rounded-xl border flex flex-col items-center gap-1.5 transition ${selected ? 'bg-purple-600/30 border-purple-400 text-white' : 'bg-slate-900 border-slate-700 hover:border-purple-400 text-slate-200'}">
              ${getBoardCharacterPortraitHtml(cName, 'w-10 h-10', target.color_hex)}
              <span class="text-xs font-bold truncate">${target.nickname || target.name}${target.id === player.id ? ' (Sí mismo)' : ''}</span>
            </button>`;
          }).join('')}
        </div>
      </div>
    `;
  } else if (kind === 'boo_bell') {
    contextualBody = `
      <div class="space-y-2.5">
        <div class="text-xs font-bold text-purple-200">🔔 Paso 1: Elige a qué rival le robó Boo</div>
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
          ${rivals.map(r => {
            const sel = Number(ie.target_player_id) === r.id;
            const rt = totals[r.id] || { stars: 0, coins: 0 };
            const cName = boardCaptureState.playerMetrics[r.id]?.character || '';
            return `<button type="button" onclick="updateBoardItemEffectField('target_player_id', ${r.id}, true)" class="p-2 rounded-xl border flex items-center gap-2 transition ${sel ? 'bg-purple-600/30 border-purple-400 text-white' : 'bg-slate-900 border-slate-700 hover:border-purple-400 text-slate-200'}">
              ${getBoardCharacterPortraitHtml(cName, 'w-9 h-9', r.color_hex)}
              <div class="text-left min-w-0">
                <div class="text-xs font-bold truncate">${r.nickname || r.name}</div>
                <div class="text-[10px] font-mono text-amber-200">⭐${rt.stars} · 🪙${rt.coins}</div>
              </div>
            </button>`;
          }).join('')}
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button type="button" onclick="applyBoardItemEffectPreset('boo_bell_coins', true)" class="p-3 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-left">
            <div class="text-xs font-black text-amber-200">🪙 Robó Monedas (+15🪙 / Rival -15🪙)</div>
            <div class="text-[10px] text-slate-400">Gratis · Aplica al rival y pasa al Dado</div>
          </button>
          <button type="button" onclick="applyBoardItemEffectPreset('boo_bell_star', true)" class="p-3 rounded-xl border border-yellow-500/40 bg-yellow-500/10 hover:bg-yellow-500/20 text-left">
            <div class="text-xs font-black text-yellow-200">⭐ Robó Estrella (-50🪙, +1⭐ / Rival -1⭐)</div>
            <div class="text-[10px] text-slate-400">Descuenta al rival y pasa al Dado</div>
          </button>
        </div>
      </div>
    `;
  } else if (kind === 'plunder') {
    const stealOptions = [];
    rivals.forEach(r => {
      (preTurnInventories[r.id] || []).forEach(itName => {
        stealOptions.push({ rival: r, itemName: itName });
      });
    });
    contextualBody = stealOptions.length > 0
      ? `<div class="space-y-2">
          <div class="text-xs font-bold text-indigo-200">🧰 Toca el objeto que robó con el Cofre Saqueador (se mueve de mochila automáticamente):</div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            ${stealOptions.map(opt => `<button type="button" onclick="applyBoardPlunderSteal(${opt.rival.id}, '${opt.itemName.replace(/'/g, "\\'")}')" class="p-2.5 rounded-xl bg-slate-900 hover:bg-indigo-600/25 border border-slate-700 hover:border-indigo-400 flex items-center justify-between gap-2 text-xs text-white transition">
              <span>${MARIO_PARTY_ITEMS_MAP[opt.itemName]?.emoji || '🎒'} <strong>${opt.itemName}</strong></span>
              <span class="text-[10px] text-rose-300">de ${opt.rival.nickname || opt.rival.name}</span>
            </button>`).join('')}
          </div>
        </div>`
      : `<div class="p-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-400">Ningún rival tiene objetos registrados en su mochila. Puedes elegir uno manualmente abajo o continuar al Dado.</div>`;
  } else if (kind === 'shop_ticket') {
    const shop = getShopCatalogForCurrentGame();
    const isBag = ev.item_used === 'Bolsa de Objetos';
    contextualBody = `
      <div class="space-y-2">
        <div class="text-xs font-bold text-emerald-200">${isBag ? '🎒 Toca el objeto obtenido de la Bolsa (gratis):' : `🛍️ Tienda Remota · Tienes 🪙 ${playerCoins} monedas:`}</div>
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
          ${shop.map(it => {
            const cost = isBag ? 0 : it.price;
            const cantAfford = !isBag && playerCoins < cost;
            return `<button type="button" onclick="applyBoardPreRollShopBuy('${it.name.replace(/'/g, "\\'")}', ${cost})" class="p-2 rounded-xl border text-left flex items-center justify-between gap-1 text-xs transition ${cantAfford ? 'bg-slate-950 border-slate-800 text-slate-500' : 'bg-slate-900 hover:bg-emerald-500/15 border-slate-700 hover:border-emerald-400 text-white'}">
              <span class="truncate">${it.emoji} ${it.name}</span>
              <span class="font-mono font-bold text-amber-300 text-[11px] flex-shrink-0">${cost > 0 ? `-${cost}🪙` : 'Gratis'}</span>
            </button>`;
          }).join('')}
        </div>
      </div>
    `;
  } else {
    contextualBody = `
      <div class="grid grid-cols-2 gap-2">
        <div>
          <label class="block text-[10px] text-slate-400 mb-0.5">Δ Monedas 🪙</label>
          <input type="number" value="${ie.coins_delta || 0}" onchange="updateBoardItemEffectField('coins_delta', parseInt(this.value, 10) || 0)" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs font-mono text-amber-200 font-bold">
        </div>
        <div>
          <label class="block text-[10px] text-slate-400 mb-0.5">Δ Estrellas ⭐</label>
          <input type="number" value="${ie.stars_delta || 0}" onchange="updateBoardItemEffectField('stars_delta', parseInt(this.value, 10) || 0)" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs font-mono text-yellow-300 font-bold">
        </div>
      </div>
    `;
  }

  return `
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <div class="text-xs font-black text-white uppercase tracking-wider">Etapa 2 · Efecto de ${meta.emoji || '✨'} ${ev.item_used || 'Objeto'}</div>
        <div class="text-[11px] text-slate-400">Opciones automáticas según el objeto elegido.</div>
      </div>
      <button type="button" onclick="boardSelectStage(3)" class="px-3 py-1.5 rounded-xl bg-indigo-600/25 hover:bg-indigo-600/40 border border-indigo-500/40 text-indigo-200 text-xs font-bold transition">
        Saltar al Dado →
      </button>
    </div>
    ${contextualBody}
  `;
}

// --- STAGE 3: DYNAMIC DICE ROLL + 2-TAP QUICK FINISH ---
function _renderStage3DiceRollHtml(ev, cursed, isLast5Default) {
  const st = ev.turn_stages;
  const mode = st.dice_mode || (cursed ? 'cursed' : 'normal');
  const diceCount = mode === 'triple' ? 3 : mode === 'double' ? 2 : 1;
  const maxDie = mode === 'cursed' ? 3 : 10;

  while (st.dice_rolls.length < diceCount) st.dice_rolls.push(0);
  if (st.dice_rolls.length > diceCount) st.dice_rolls = st.dice_rolls.slice(0, diceCount);

  const modeButtons = [
    { id: 'normal', label: '🎲 1–10' },
    { id: 'cursed', label: '☠️ 1–3' },
    { id: 'mushroom', label: '🍄 +5' },
    { id: 'double', label: '🎲🎲 ×2' },
    { id: 'triple', label: '🎲×3' },
    { id: 'custom', label: '🎯 Pers.' },
  ].map(mb => `<button type="button" onclick="setBoardDiceMode('${mb.id}')" class="px-2 py-1 rounded-lg border text-[11px] font-bold transition ${mode === mb.id ? 'bg-sky-500/25 text-sky-200 border-sky-400' : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'}">${mb.label}</button>`).join('');

  const diceRowsHtml = Array.from({ length: diceCount }, (_, dIdx) => {
    const val = st.dice_rolls[dIdx] || 0;
    const nums = Array.from({ length: maxDie }, (__, n) => n + 1).map(n => {
      const active = val === n;
      return `<button type="button" onclick="setBoardIndividualDie(${dIdx}, ${n})" class="w-9 h-9 rounded-xl border text-sm font-black om-mono transition ${active ? (mode === 'cursed' ? 'bg-purple-600 text-white border-purple-400 shadow' : 'bg-indigo-600 text-white border-indigo-400 shadow') : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-indigo-500/60'}">${n}</button>`;
    }).join('');
    return `
      <div class="space-y-1">
        ${diceCount > 1 ? `<div class="text-[10px] font-bold uppercase text-slate-400 om-mono">Dado #${dIdx + 1}</div>` : ''}
        <div class="flex flex-wrap gap-1.5">${nums}</div>
      </div>
    `;
  }).join('');

  let pairBonusHtml = '';
  if (diceCount === 2 && st.dice_rolls[0] > 0 && st.dice_rolls[0] === st.dice_rolls[1]) {
    const active = (st.dice_bonus_coins || 0) >= 10;
    pairBonusHtml = `<button type="button" onclick="toggleBoardDiceBonusCoins(10)" class="px-3 py-1.5 rounded-xl border text-xs font-bold transition ${active ? 'bg-amber-500/25 text-amber-200 border-amber-400' : 'bg-slate-900 text-amber-300 border-amber-500/40'}">✨ ¡Pares (${st.dice_rolls[0]}-${st.dice_rolls[1]})! ${active ? '✓ +10🪙 aplicado' : 'Aplicar +10🪙'}</button>`;
  } else if (diceCount === 3 && st.dice_rolls[0] > 0 && st.dice_rolls[0] === st.dice_rolls[1] && st.dice_rolls[1] === st.dice_rolls[2]) {
    const bonusAmt = st.dice_rolls[0] === 7 ? 30 : 20;
    const active = (st.dice_bonus_coins || 0) >= bonusAmt;
    pairBonusHtml = `<button type="button" onclick="toggleBoardDiceBonusCoins(${bonusAmt})" class="px-3 py-1.5 rounded-xl border text-xs font-bold transition ${active ? 'bg-amber-500/25 text-amber-200 border-amber-400' : 'bg-slate-900 text-amber-300 border-amber-500/40'}">🌟 ¡Triples! ${active ? `✓ +${bonusAmt}🪙 aplicado` : `Aplicar +${bonusAmt}🪙`}</button>`;
  }

  const blueCoins = (st.last_five_turns || isLast5Default) ? 6 : 3;
  const quickFinishBar = ev.dice_roll > 0 ? `
    <div class="pt-2.5 border-t border-slate-800 space-y-1.5">
      <div class="text-[10px] font-bold uppercase tracking-wider text-emerald-400 om-mono">⚡ Cierre Rápido (si no tuvo eventos en el camino):</div>
      <div class="flex flex-wrap gap-1.5">
        <button type="button" onclick="boardQuickFinishSpace('blue')" class="px-3 py-1.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/50 text-sky-200 text-xs font-black transition">🔵 Azul (+${blueCoins}🪙) · Fin →</button>
        <button type="button" onclick="boardQuickFinishSpace('red')" class="px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/50 text-rose-200 text-xs font-black transition">🔴 Roja (-${blueCoins}🪙) · Fin →</button>
        <button type="button" onclick="boardQuickFinishSpace('lucky')" class="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-200 text-xs font-bold transition">🟢 Suerte (+7🪙) · Fin →</button>
        <button type="button" onclick="boardSelectStage(4)" class="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-200 text-xs font-bold transition">🛍️ Tuvo Tienda / Estrella / Eventos →</button>
        <button type="button" onclick="boardSelectStage(5)" class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold transition">🗺️ Otra Casilla →</button>
      </div>
    </div>
  ` : '';

  return `
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <div class="text-xs font-black text-white uppercase tracking-wider">Etapa 3 · Tirada de Dado</div>
        <div class="text-[11px] text-slate-400">Toca el número que salió; si fue turno normal puedes cerrar en 1 clic abajo.</div>
      </div>
      <div class="flex items-center gap-2 bg-slate-900 border border-slate-700 rounded-xl px-3 py-1">
        <span class="text-[10px] uppercase text-slate-400 font-bold">Total:</span>
        <input type="number" min="0" max="50" value="${ev.dice_roll}" onchange="setBoardManualDiceTotal(parseInt(this.value, 10) || 0)" class="w-11 bg-transparent text-center font-mono font-black text-sky-300 text-base focus:outline-none">
      </div>
    </div>

    <div class="flex flex-wrap gap-1">${modeButtons}</div>
    <div class="space-y-2 pt-0.5">${diceRowsHtml}</div>

    ${mode === 'mushroom' ? `
      <div class="flex items-center gap-2 text-xs text-emerald-300 bg-emerald-950/30 border border-emerald-500/30 rounded-xl px-3 py-1.5">
        <span>🍄 Bono Champiñón: +</span>
        <input type="number" value="${st.dice_modifier || 5}" onchange="setBoardDiceModifier(parseInt(this.value, 10) || 0)" class="w-12 bg-slate-950 border border-emerald-500/40 rounded-lg px-1 py-0.5 text-center font-mono font-bold text-white">
      </div>
    ` : ''}

    ${pairBonusHtml ? `<div>${pairBonusHtml}</div>` : ''}
    ${quickFinishBar}
  `;
}

// --- STAGE 4: MULTIPLE INTERMEDIATE EVENTS + AUTO SHOP WITH PRICES ---
function _renderStage4MidEventsHtml(player, ev, playerCoins) {
  const mids = ev.turn_stages.mid_events || [];
  const isJamboree = (boardCaptureState.game?.id || '').includes('jamboree');
  const rivals = boardCaptureState.players.filter(p => p.id !== player.id);
  const shopCatalog = getShopCatalogForCurrentGame();

  const quickButtons = [
    { type: 'bought_star', label: '⭐ Compró Estrella (-20🪙, +1⭐)', fn: `addBoardMidEvent('bought_star')` },
    { type: 'shop', label: `🛍️ Tienda (${boardShopDrawerOpen ? 'Ocultar' : 'Ver Precios'})`, fn: `boardShopDrawerOpen = !boardShopDrawerOpen; renderBoardCaptureTurn();` },
    { type: 'bank_pay', label: '🏦 Banco (-3🪙)', fn: `addBoardMidEvent('bank_pay')` },
    { type: 'bank_win', label: '🏦 Cobró Banco (+15🪙)', fn: `addBoardMidEvent('bank_win')` },
    { type: 'boo_coins', label: '👻 Boo Monedas', fn: `addBoardMidEvent('boo_coins')` },
    { type: 'boo_star', label: '👻 Boo Estrella (-50🪙)', fn: `addBoardMidEvent('boo_star')` },
    { type: 'hidden_block', label: '🧱 Bloque Oculto', fn: `addBoardMidEvent('hidden_block')` },
    ...(isJamboree ? [{ type: 'jamboree_buddy', label: '🤝 Aliado Jamboree', fn: `addBoardMidEvent('jamboree_buddy')` }] : []),
    { type: 'custom', label: '➕ Otro', fn: `addBoardMidEvent('custom')` },
  ].map(b => `<button type="button" onclick="${b.fn}" class="px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition ${b.type === 'shop' && boardShopDrawerOpen ? 'bg-pink-500/25 text-pink-200 border-pink-400' : 'bg-slate-900 hover:bg-indigo-600/20 border-slate-700 hover:border-indigo-500/50 text-slate-200'}">${b.label}</button>`).join('');

  const shopDrawerHtml = boardShopDrawerOpen ? `
    <div class="p-3 rounded-xl bg-pink-950/20 border border-pink-500/35 space-y-2">
      <div class="flex items-center justify-between">
        <span class="text-[11px] font-black text-pink-200 uppercase">🛍️ Tienda Automática (${isJamboree ? 'Jamboree' : 'Superstars'}) · Tienes 🪙 ${playerCoins}</span>
        <span class="text-[10px] text-slate-400">1 clic descuenta monedas y guarda en mochila</span>
      </div>
      <div class="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
        ${shopCatalog.map(it => {
          const low = playerCoins < it.price;
          return `<button type="button" onclick="buyItemFromBoardShop('${it.name.replace(/'/g, "\\'")}', ${it.price})" class="p-2 rounded-xl border text-left flex items-center justify-between gap-1 text-xs transition ${low ? 'bg-slate-950/80 border-slate-800 text-slate-500 hover:border-slate-600' : 'bg-slate-900 hover:bg-pink-500/15 border-slate-700 hover:border-pink-400 text-white'}">
            <span class="truncate">${it.emoji} ${it.name}</span>
            <span class="font-mono font-bold text-amber-300 text-[11px] flex-shrink-0">-${it.price}🪙</span>
          </button>`;
        }).join('')}
      </div>
    </div>
  ` : '';

  const rivalOpts = (selected) => `<option value="">— Rival —</option>` + rivals.map(r => `<option value="${r.id}" ${Number(selected) === r.id ? 'selected' : ''}>${r.nickname || r.name}</option>`).join('');

  const eventsListHtml = mids.length === 0
    ? `<div class="p-2.5 rounded-xl bg-slate-900/50 border border-dashed border-slate-800 text-center text-xs text-slate-500">Sin eventos en el camino. Toca un botón arriba o continúa a Casilla Final.</div>`
    : mids.map((me, mIdx) => `
      <div class="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div class="flex items-center gap-2 min-w-0 flex-1">
          <span class="font-bold text-white truncate">${me.label}</span>
          ${me.item_gained ? `<span class="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px]">🎒 +${me.item_gained}</span>` : ''}
        </div>
        <div class="flex items-center gap-1.5">
          ${(me.type === 'boo_coins' || me.type === 'boo_star') ? `<select onchange="updateBoardMidEvent(${mIdx}, 'target_player_id', this.value ? parseInt(this.value, 10) : null)" class="bg-slate-950 border border-slate-700 rounded-lg px-2 py-0.5 text-[11px] text-purple-200">${rivalOpts(me.target_player_id)}</select>` : ''}
          <input type="number" value="${me.coins_delta || 0}" onchange="updateBoardMidEvent(${mIdx}, 'coins_delta', parseInt(this.value, 10) || 0)" class="w-14 bg-slate-950 border border-slate-700 rounded-lg px-1.5 py-0.5 font-mono text-center text-amber-200 font-bold" title="Monedas">
          <span class="text-[10px] text-slate-400">🪙</span>
          <input type="number" value="${me.stars_delta || 0}" onchange="updateBoardMidEvent(${mIdx}, 'stars_delta', parseInt(this.value, 10) || 0)" class="w-10 bg-slate-950 border border-slate-700 rounded-lg px-1 py-0.5 font-mono text-center text-yellow-300 font-bold" title="Estrellas">
          <span class="text-[10px] text-slate-400">⭐</span>
          <button type="button" onclick="removeBoardMidEvent(${mIdx})" class="text-rose-400 hover:text-rose-300 px-1">✕</button>
        </div>
      </div>
    `).join('');

  return `
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <div class="text-xs font-black text-white uppercase tracking-wider">Etapa 4 · Eventos de Paso (${mids.length})</div>
        <div class="text-[11px] text-slate-400">Estrella, Tienda (precios automáticos), Boo y Banco de paso.</div>
      </div>
      <button type="button" onclick="boardSelectStage(5)" class="px-3 py-1.5 rounded-xl bg-indigo-600/25 hover:bg-indigo-600/40 border border-indigo-500/40 text-indigo-200 text-xs font-bold transition">
        Ir a Casilla Final →
      </button>
    </div>

    <div class="flex flex-wrap gap-1.5">${quickButtons}</div>
    ${shopDrawerHtml}
    <div class="space-y-1.5">${eventsListHtml}</div>
  `;
}

// --- STAGE 5: FINAL SPACE & END-OF-TURN EFFECTS ---
function _renderStage5FinalSpaceHtml(ev, isLast5Default) {
  const st = ev.turn_stages;
  const itemOpts = (selected) => `<option value="">— Ninguno —</option>` + MARIO_PARTY_ITEMS.map(it => `<option value="${it}" ${selected === it ? 'selected' : ''}>${it}</option>`).join('');

  const spaceBtns = BOARD_SPACE_TYPES.map(sp => {
    const active = ev.space_type === sp.id;
    return `<button type="button" onclick="setBoardFinalSpaceType('${sp.id}')" class="px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition flex items-center gap-1.5 ${active ? sp.badgeClass + ' ring-1 ring-white/50 shadow' : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'}">
      <span>${sp.emoji}</span><span>${sp.label}</span>
    </button>`;
  }).join('');

  return `
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <div class="text-xs font-black text-white uppercase tracking-wider">Etapa 5 · Casilla Final y Efectos de Fin de Turno</div>
        <div class="text-[11px] text-slate-400">Selecciona en qué casilla terminó su movimiento y ajusta las monedas/estrellas/objetos de esa casilla.</div>
      </div>
      <label class="inline-flex items-center gap-1.5 text-[11px] text-amber-300 cursor-pointer bg-amber-500/10 px-2.5 py-1 rounded-lg border border-amber-500/30">
        <input type="checkbox" ${st.last_five_turns || isLast5Default ? 'checked' : ''} onchange="toggleBoardLastFiveTurns(this.checked)" class="rounded bg-slate-900 border-slate-700 text-amber-500">
        <span>Últimos 5 turnos (±6🪙)</span>
      </label>
    </div>

    <div class="flex flex-wrap gap-1.5">${spaceBtns}</div>

    ${ev.space_type === 'vs' ? _renderVsSpacePanelHtml(ev) : ''}
    ${ev.space_type === 'bowser' ? _renderBowserSpacePanelHtml(ev) : ''}

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
      <div class="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 space-y-2">
        <div class="flex items-center justify-between">
          <span class="text-[10px] font-bold uppercase text-amber-300 om-mono">🪙 Monedas por Casilla</span>
          <input type="number" value="${st.space_coins_delta || 0}" onchange="setBoardSpaceCoins(parseInt(this.value, 10) || 0)" class="w-16 bg-slate-950 border border-slate-700 rounded-lg px-2 py-0.5 text-xs font-mono text-center text-amber-200 font-black">
        </div>
        <div class="flex flex-wrap gap-1">
          ${[-20, -10, -6, -3, 3, 6, 10, 20].map(d => `<button type="button" onclick="adjustBoardSpaceCoins(${d})" class="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border ${d < 0 ? 'bg-rose-500/10 text-rose-300 border-rose-500/30' : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'}">${d > 0 ? '+' : ''}${d}</button>`).join('')}
        </div>
      </div>

      <div class="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 space-y-2">
        <div class="flex items-center justify-between">
          <span class="text-[10px] font-bold uppercase text-yellow-300 om-mono">⭐ Estrellas por Casilla (Bowser / Suerte)</span>
          <div class="flex items-center gap-1">
            <button type="button" onclick="adjustBoardSpaceStars(-1)" class="w-6 h-6 rounded-md bg-rose-500/20 text-rose-300 font-black text-xs border border-rose-500/30">-1</button>
            <span class="w-8 text-center font-mono font-black text-yellow-300 text-sm">${(st.space_stars_delta || 0) >= 0 ? '+' : ''}${st.space_stars_delta || 0}</span>
            <button type="button" onclick="adjustBoardSpaceStars(1)" class="w-6 h-6 rounded-md bg-emerald-500/20 text-emerald-300 font-black text-xs border border-emerald-500/30">+1</button>
          </div>
        </div>
        <div class="grid grid-cols-2 gap-1.5">
          <select onchange="updateBoardSpaceItem('space_item_gained', this.value)" class="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-emerald-200" title="Objeto ganado en casilla">${itemOpts(st.space_item_gained)}</select>
          <select onchange="updateBoardSpaceItem('space_item_lost', this.value)" class="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-rose-200" title="Objeto perdido en casilla">${itemOpts(st.space_item_lost)}</select>
        </div>
      </div>
    </div>

    <input type="text" value="${(ev.notes || '').replace(/"/g, '&quot;')}" placeholder="Nota opcional del turno (ej. Chance Time, ruleta de Bowser)..." oninput="updateBoardActiveEventNote(this.value)" class="w-full bg-slate-900/80 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500">
  `;
}

// --- VS SPACE INTERACTIVE PANEL (EXTRA VS MINIGAME + PLACEMENTS + COINS) ---
function _ensureVsEvent(ev) {
  if (!ev.turn_stages.vs_event) {
    ev.turn_stages.vs_event = {
      minigame_name: '',
      stake: 10,
      placements: boardCaptureState.players.map((p, idx) => ({
        player_id: p.id,
        place: idx + 1,
        net_coins: 0,
      })),
    };
  }
  return ev.turn_stages.vs_event;
}

function _recalcVsPayouts(vsEv, activePlayerId) {
  const stake = parseInt(vsEv.stake || 0, 10) || 0;
  const n = vsEv.placements.length;
  const pot = stake * n;
  // Standard Mario Party VS pot split: 2P -> 100%/0%, 3P+ -> 70%/30%/0%
  vsEv.placements.forEach(pl => {
    let won = 0;
    if (n === 2) {
      won = pl.place === 1 ? pot : 0;
    } else if (n >= 3) {
      if (pl.place === 1) won = Math.round(pot * 0.7);
      else if (pl.place === 2) won = pot - Math.round(pot * 0.7);
      else won = 0;
    }
    pl.net_coins = won - stake;
  });
  _applyVsEventToStages(vsEv, activePlayerId);
}

function _applyVsEventToStages(vsEv, activePlayerId) {
  const { ev } = _getActiveBoardPlayerAndEvent();
  if (!ev) return;
  const extra = [];
  let myCoins = 0;
  vsEv.placements.forEach(pl => {
    const net = parseInt(pl.net_coins || 0, 10) || 0;
    if (pl.player_id === activePlayerId) myCoins = net;
    else extra.push({ player_id: pl.player_id, coins_delta: net, stars_delta: 0 });
  });
  ev.turn_stages.space_coins_delta = myCoins;
  ev.turn_stages.extra_player_deltas = extra;
  syncBoardEventFromStages(ev);
}

function _renderVsSpacePanelHtml(ev) {
  const vsEv = _ensureVsEvent(ev);
  const vsCatalog = [
    ...getMinigamesForCurrentGame('Batalla'),
    ...getMinigamesForCurrentGame('Duelo'),
    ...getMinigamesForCurrentGame('FFA'),
  ];
  const uniqueCatalog = Array.from(new Set(vsCatalog));
  const qNorm = _normalizeTextForSearch(boardVsSearchQuery);
  const filtered = qNorm ? uniqueCatalog.filter(n => _normalizeTextForSearch(n).includes(qNorm)) : uniqueCatalog.slice(0, 18);
  const pot = (vsEv.stake || 0) * vsEv.placements.length;

  const playersRows = vsEv.placements.map((pl, idx) => {
    const p = boardCaptureState.players.find(x => x.id === pl.player_id);
    if (!p) return '';
    const charName = boardCaptureState.playerMetrics[p.id]?.character || '';
    const placeBtns = Array.from({ length: vsEv.placements.length }, (_, i) => i + 1).map(pos => {
      const active = pl.place === pos;
      const medal = pos === 1 ? '1º' : pos === 2 ? '2º' : pos === 3 ? '3º' : `${pos}º`;
      return `<button type="button" onclick="setVsPlayerPlace(${p.id}, ${pos})" class="w-7 h-7 rounded-lg border text-[11px] font-black transition ${active ? (pos === 1 ? 'bg-amber-500 text-slate-950 border-amber-300' : 'bg-indigo-600 text-white border-indigo-400') : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'}">${medal}</button>`;
    }).join('');
    return `
      <div class="p-2 rounded-xl bg-slate-900/90 border border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0">
          ${getBoardCharacterPortraitHtml(charName, 'w-8 h-8', p.color_hex)}
          <span class="text-xs font-bold text-white truncate">${p.nickname || p.name}</span>
        </div>
        <div class="flex items-center gap-1.5">
          <div class="flex items-center gap-1">${placeBtns}</div>
          <div class="flex items-center gap-1 bg-slate-950 border border-slate-700 rounded-lg px-2 py-0.5">
            <input type="number" value="${pl.net_coins || 0}" onchange="setVsPlayerNetCoins(${p.id}, parseInt(this.value, 10) || 0)" class="w-12 bg-transparent text-xs font-mono text-center font-black ${(pl.net_coins || 0) >= 0 ? 'text-emerald-300' : 'text-rose-300'} focus:outline-none">
            <span class="text-[10px] text-amber-300">🪙</span>
          </div>
        </div>
      </div>
    `;
  }).join('');

  return `
    <div class="p-3.5 rounded-2xl bg-orange-950/25 border border-orange-500/40 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div class="text-xs font-black text-orange-200 uppercase">⚔️ Minijuego VS Adicional · Pozo Total: 🪙 ${pot}</div>
          <div class="text-[11px] text-slate-400">Elige el minijuego VS, la apuesta por jugador y el lugar en que quedó cada uno.</div>
        </div>
        <div class="flex items-center gap-1">
          ${[5, 10, 15, 20, 30].map(s => `<button type="button" onclick="setVsStake(${s})" class="px-2 py-1 rounded-lg border text-[10px] font-mono font-bold ${vsEv.stake === s ? 'bg-orange-500/30 text-orange-100 border-orange-400' : 'bg-slate-900 text-slate-400 border-slate-700'}">${s}🪙</button>`).join('')}
        </div>
      </div>

      <div class="space-y-1.5">
        <div class="flex items-center gap-1.5">
          <input type="text" value="${(boardVsSearchQuery || '').replace(/"/g, '&quot;')}" oninput="boardVsSearchQuery = this.value; renderBoardCaptureTurn();" placeholder="🔍 Buscar minijuego VS..." class="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-orange-400">
          <button type="button" onclick="pickRandomVsMinigame()" class="px-2.5 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-200 text-[11px] font-bold">🎲 Azar</button>
        </div>
        ${vsEv.minigame_name ? `<div class="px-2.5 py-1 rounded-lg bg-orange-500/20 border border-orange-400/40 text-xs font-black text-orange-100">⚔️ Minijuego VS: ${vsEv.minigame_name}</div>` : ''}
        <div class="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
          ${filtered.map(n => `<button type="button" onclick="selectVsMinigame('${n.replace(/'/g, "\\'")}')" class="px-2 py-0.5 rounded-lg border text-[11px] transition ${vsEv.minigame_name === n ? 'bg-orange-600 text-white border-orange-400 font-bold' : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-orange-400'}">${n}</button>`).join('')}
        </div>
      </div>

      <div class="space-y-1.5">
        <div class="text-[10px] font-bold uppercase text-orange-300 om-mono">🏆 Posiciones y Resultado Neto de Monedas</div>
        ${playersRows}
      </div>
    </div>
  `;
}

function setVsStake(stake) {
  const { ev, player } = _getActiveBoardPlayerAndEvent();
  if (!ev || !player) return;
  const vsEv = _ensureVsEvent(ev);
  vsEv.stake = stake;
  _recalcVsPayouts(vsEv, player.id);
  renderBoardCaptureTurn();
}

function selectVsMinigame(name) {
  const { ev } = _getActiveBoardPlayerAndEvent();
  if (!ev) return;
  const vsEv = _ensureVsEvent(ev);
  vsEv.minigame_name = name;
  boardVsSearchQuery = '';
  renderBoardCaptureTurn();
}

function pickRandomVsMinigame() {
  const catalog = [...getMinigamesForCurrentGame('Batalla'), ...getMinigamesForCurrentGame('Duelo')];
  if (catalog.length === 0) return;
  selectVsMinigame(catalog[Math.floor(Math.random() * catalog.length)]);
}

function setVsPlayerPlace(pid, place) {
  const { ev, player } = _getActiveBoardPlayerAndEvent();
  if (!ev || !player) return;
  const vsEv = _ensureVsEvent(ev);
  const row = vsEv.placements.find(p => p.player_id === pid);
  if (row) row.place = place;
  _recalcVsPayouts(vsEv, player.id);
  renderBoardCaptureTurn();
}

function setVsPlayerNetCoins(pid, netCoins) {
  const { ev, player } = _getActiveBoardPlayerAndEvent();
  if (!ev || !player) return;
  const vsEv = _ensureVsEvent(ev);
  const row = vsEv.placements.find(p => p.player_id === pid);
  if (row) row.net_coins = netCoins;
  _applyVsEventToStages(vsEv, player.id);
  renderBoardLiveStandings();
}

// --- BOWSER SPACE INTERACTIVE ROULETTE + AUTO STATE EVALUATION + BOWSER MINIGAME ---
function _ensureBowserEvent(ev) {
  if (!ev.turn_stages.bowser_event) {
    ev.turn_stages.bowser_event = {
      type: '',
      label: '',
      minigame_name: '',
      penalty_type: 'coins_15', // coins_10, coins_15, coins_20, half_coins, star_1
      losers: [],
      summary: '',
    };
  }
  return ev.turn_stages.bowser_event;
}

function _getPreBowserSnapshotTotals(activeEv) {
  // Compute current totals EXCLUDING the active event's space deltas/extra deltas so Bowser evaluates exact pre-event state!
  const savedCoins = activeEv.turn_stages.space_coins_delta;
  const savedStars = activeEv.turn_stages.space_stars_delta;
  const savedExtra = activeEv.turn_stages.extra_player_deltas;
  activeEv.turn_stages.space_coins_delta = 0;
  activeEv.turn_stages.space_stars_delta = 0;
  activeEv.turn_stages.extra_player_deltas = [];
  syncBoardEventFromStages(activeEv);
  const snap = recomputeBoardRunningTotals(null);
  activeEv.turn_stages.space_coins_delta = savedCoins;
  activeEv.turn_stages.space_stars_delta = savedStars;
  activeEv.turn_stages.extra_player_deltas = savedExtra;
  syncBoardEventFromStages(activeEv);
  return snap;
}

function _renderBowserSpacePanelHtml(ev) {
  const { player } = _getActiveBoardPlayerAndEvent();
  if (!player) return '';
  const bw = _ensureBowserEvent(ev);
  const snap = _getPreBowserSnapshotTotals(ev);
  const mySnap = snap[player.id] || { stars: 0, coins: 0 };
  const isJamboree = (boardCaptureState.game?.id || '').includes('jamboree');
  const bwGames = isJamboree ? BOWSER_MINIGAMES.jamboree : BOWSER_MINIGAMES.superstars;

  const events = [
    { id: 'lose_coins_10', label: '🪙 Pierde 10🪙' },
    { id: 'lose_coins_20', label: '🪙 Pierde 20🪙' },
    { id: 'half_coins', label: `✂️ Mitad Monedas (-${Math.floor(mySnap.coins / 2)}🪙)` },
    { id: 'lose_star', label: mySnap.stars > 0 ? '⭐ Pierde 1 Estrella' : '⭐ Quitar Estrella (Tiene 0⭐!)' },
    { id: 'revolution', label: '⚖️ Revolución de Bowser' },
    { id: 'everyone_loses', label: '💥 Todos pierden 10🪙' },
    { id: 'charity', label: '🎁 Caridad de Bowser (+10🪙)' },
    { id: 'bowser_minigame', label: '🔥 Minijuego de Bowser' },
  ];

  const eventBtns = events.map(e => `
    <button type="button" onclick="applyBowserEventType('${e.id}')" class="px-2.5 py-1.5 rounded-xl border text-xs font-bold transition ${bw.type === e.id ? 'bg-red-600/35 text-red-100 border-red-400 shadow' : 'bg-slate-900 text-slate-200 border-slate-700 hover:border-red-400'}">${e.label}</button>
  `).join('');

  let bwMinigameHtml = '';
  if (bw.type === 'bowser_minigame') {
    const losersSet = new Set(bw.losers || []);
    const penBtns = [
      { id: 'coins_10', label: '-10🪙' },
      { id: 'coins_15', label: '-15🪙' },
      { id: 'coins_20', label: '-20🪙' },
      { id: 'half_coins', label: 'Mitad 🪙' },
      { id: 'star_1', label: '-1⭐' },
    ].map(pb => `<button type="button" onclick="setBowserMinigamePenalty('${pb.id}')" class="px-2.5 py-1 rounded-lg border text-[11px] font-bold ${bw.penalty_type === pb.id ? 'bg-red-600 text-white border-red-400' : 'bg-slate-950 text-slate-300 border-slate-700'}">${pb.label}</button>`).join('');

    bwMinigameHtml = `
      <div class="p-3 rounded-xl bg-slate-950/80 border border-red-500/35 space-y-2.5">
        <div class="text-[11px] font-black text-red-300 uppercase">🔥 Elige el Minijuego de Bowser, la penalización y quién(es) perdieron:</div>
        <div class="flex flex-wrap gap-1.5">
          ${bwGames.map(n => `<button type="button" onclick="selectBowserMinigame('${n.replace(/'/g, "\\'")}')" class="px-2 py-1 rounded-lg border text-[11px] transition ${bw.minigame_name === n ? 'bg-red-600 text-white border-red-400 font-bold' : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-red-400'}">${n}</button>`).join('')}
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          <span class="text-[10px] uppercase font-bold text-slate-400">Castigo por perder:</span>
          ${penBtns}
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          ${boardCaptureState.players.map(p => {
            const lost = losersSet.has(p.id);
            const cName = boardCaptureState.playerMetrics[p.id]?.character || '';
            return `<button type="button" onclick="toggleBowserMinigameLoser(${p.id})" class="p-2 rounded-xl border flex items-center gap-2 transition ${lost ? 'bg-rose-600/30 border-rose-400 text-white' : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-rose-400'}">
              ${getBoardCharacterPortraitHtml(cName, 'w-8 h-8', p.color_hex)}
              <div class="text-left min-w-0">
                <div class="text-[11px] font-bold truncate">${p.nickname || p.name}</div>
                <div class="text-[10px] ${lost ? 'text-rose-300 font-bold' : 'text-emerald-400'}">${lost ? '💀 Perdió' : '✓ Salvado'}</div>
              </div>
            </button>`;
          }).join('')}
        </div>
      </div>
    `;
  }

  return `
    <div class="p-3.5 rounded-2xl bg-red-950/30 border border-red-500/45 space-y-2.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div class="text-xs font-black text-red-200 uppercase">🐢 Ruleta de Bowser · Evaluación Automática</div>
          <div class="text-[11px] text-slate-300">Estado actual de ${player.nickname || player.name}: <strong class="text-yellow-300">⭐${mySnap.stars}</strong> · <strong class="text-amber-200">🪙${mySnap.coins}</strong></div>
        </div>
      </div>
      <div class="flex flex-wrap gap-1.5">${eventBtns}</div>
      ${bw.summary ? `<div class="p-2 rounded-xl bg-slate-950/80 border border-red-500/30 text-xs text-red-100 font-semibold">⚡ ${bw.summary}</div>` : ''}
      ${bwMinigameHtml}
    </div>
  `;
}

function applyBowserEventType(typeId) {
  const { ev, player } = _getActiveBoardPlayerAndEvent();
  if (!ev || !player) return;
  const bw = _ensureBowserEvent(ev);
  const snap = _getPreBowserSnapshotTotals(ev);
  const mySnap = snap[player.id] || { stars: 0, coins: 0 };

  bw.type = typeId;
  ev.turn_stages.space_coins_delta = 0;
  ev.turn_stages.space_stars_delta = 0;
  ev.turn_stages.extra_player_deltas = [];

  if (typeId === 'lose_coins_10') {
    const loss = Math.min(mySnap.coins, 10);
    ev.turn_stages.space_coins_delta = -loss;
    bw.label = `Bowser: -${loss}🪙`;
    bw.summary = `Bowser quita ${loss} monedas a ${player.nickname || player.name}.`;
  } else if (typeId === 'lose_coins_20') {
    const loss = Math.min(mySnap.coins, 20);
    ev.turn_stages.space_coins_delta = -loss;
    bw.label = `Bowser: -${loss}🪙`;
    bw.summary = `Bowser quita ${loss} monedas a ${player.nickname || player.name}.`;
  } else if (typeId === 'half_coins') {
    const loss = Math.floor(mySnap.coins / 2);
    ev.turn_stages.space_coins_delta = -loss;
    bw.label = `Bowser: Mitad (-${loss}🪙)`;
    bw.summary = `Bowser quita la mitad de monedas (-${loss}🪙 de ${mySnap.coins}🪙).`;
  } else if (typeId === 'lose_star') {
    if (mySnap.stars > 0) {
      ev.turn_stages.space_stars_delta = -1;
      bw.label = 'Bowser: -1⭐';
      bw.summary = `${player.nickname || player.name} tenía ${mySnap.stars}⭐ → pierde 1 Estrella (-1⭐).`;
    } else {
      ev.turn_stages.space_coins_delta = 10;
      bw.label = 'Bowser: 0⭐ (Caridad +10🪙)';
      bw.summary = `${player.nickname || player.name} tiene 0⭐ → no pierde estrella y Bowser le da +10🪙 (ajustable abajo).`;
    }
  } else if (typeId === 'revolution') {
    const allCoins = boardCaptureState.players.reduce((acc, p) => acc + (snap[p.id]?.coins || 0), 0);
    const share = Math.floor(allCoins / Math.max(1, boardCaptureState.players.length));
    const extra = [];
    boardCaptureState.players.forEach(p => {
      const cur = snap[p.id]?.coins || 0;
      const diff = share - cur;
      if (p.id === player.id) ev.turn_stages.space_coins_delta = diff;
      else extra.push({ player_id: p.id, coins_delta: diff, stars_delta: 0 });
    });
    ev.turn_stages.extra_player_deltas = extra;
    bw.label = `Revolución de Bowser (${share}🪙 c/u)`;
    bw.summary = `Revolución de Bowser: Pozo total ${allCoins}🪙 dividido en partes iguales → todos quedan con ${share}🪙.`;
  } else if (typeId === 'everyone_loses') {
    const extra = [];
    boardCaptureState.players.forEach(p => {
      const loss = Math.min(snap[p.id]?.coins || 0, 10);
      if (p.id === player.id) ev.turn_stages.space_coins_delta = -loss;
      else extra.push({ player_id: p.id, coins_delta: -loss, stars_delta: 0 });
    });
    ev.turn_stages.extra_player_deltas = extra;
    bw.label = 'Bowser: Todos -10🪙';
    bw.summary = `Todos los jugadores pierden 10 monedas automáticamente.`;
  } else if (typeId === 'charity') {
    ev.turn_stages.space_coins_delta = 10;
    bw.label = 'Caridad de Bowser (+10🪙)';
    bw.summary = `Bowser regala +10🪙 a ${player.nickname || player.name}.`;
  } else if (typeId === 'bowser_minigame') {
    bw.label = bw.minigame_name ? `Bowser MG: ${bw.minigame_name}` : 'Minijuego de Bowser';
    _applyBowserMinigamePenalties(ev, player.id, bw, snap);
  }

  syncBoardEventFromStages(ev);
  renderBoardCaptureTurn();
}

function _applyBowserMinigamePenalties(ev, activePid, bw, snap) {
  const losers = new Set(bw.losers || []);
  const extra = [];
  let myCoins = 0;
  let myStars = 0;

  boardCaptureState.players.forEach(p => {
    if (!losers.has(p.id)) return;
    const pSnap = snap[p.id] || { coins: 0, stars: 0 };
    let cDelta = 0;
    let sDelta = 0;
    if (bw.penalty_type === 'coins_10') cDelta = -Math.min(pSnap.coins, 10);
    else if (bw.penalty_type === 'coins_15') cDelta = -Math.min(pSnap.coins, 15);
    else if (bw.penalty_type === 'coins_20') cDelta = -Math.min(pSnap.coins, 20);
    else if (bw.penalty_type === 'half_coins') cDelta = -Math.floor(pSnap.coins / 2);
    else if (bw.penalty_type === 'star_1') sDelta = pSnap.stars > 0 ? -1 : 0;

    if (p.id === activePid) {
      myCoins = cDelta;
      myStars = sDelta;
    } else {
      extra.push({ player_id: p.id, coins_delta: cDelta, stars_delta: sDelta });
    }
  });

  ev.turn_stages.space_coins_delta = myCoins;
  ev.turn_stages.space_stars_delta = myStars;
  ev.turn_stages.extra_player_deltas = extra;
  bw.label = bw.minigame_name ? `Bowser MG: ${bw.minigame_name}` : 'Minijuego de Bowser';
  bw.summary = losers.size > 0
    ? `Minijuego de Bowser${bw.minigame_name ? ` (${bw.minigame_name})` : ''}: ${losers.size} perdedor(es) penalizados automáticamente.`
    : `Selecciona quién(es) perdieron el Minijuego de Bowser para aplicar el castigo.`;
}

function selectBowserMinigame(name) {
  const { ev, player } = _getActiveBoardPlayerAndEvent();
  if (!ev || !player) return;
  const bw = _ensureBowserEvent(ev);
  bw.minigame_name = name;
  const snap = _getPreBowserSnapshotTotals(ev);
  _applyBowserMinigamePenalties(ev, player.id, bw, snap);
  syncBoardEventFromStages(ev);
  renderBoardCaptureTurn();
}

function setBowserMinigamePenalty(penType) {
  const { ev, player } = _getActiveBoardPlayerAndEvent();
  if (!ev || !player) return;
  const bw = _ensureBowserEvent(ev);
  bw.penalty_type = penType;
  const snap = _getPreBowserSnapshotTotals(ev);
  _applyBowserMinigamePenalties(ev, player.id, bw, snap);
  syncBoardEventFromStages(ev);
  renderBoardCaptureTurn();
}

function toggleBowserMinigameLoser(pid) {
  const { ev, player } = _getActiveBoardPlayerAndEvent();
  if (!ev || !player) return;
  const bw = _ensureBowserEvent(ev);
  const set = new Set(bw.losers || []);
  if (set.has(pid)) set.delete(pid);
  else set.add(pid);
  bw.losers = Array.from(set);
  const snap = _getPreBowserSnapshotTotals(ev);
  _applyBowserMinigamePenalties(ev, player.id, bw, snap);
  syncBoardEventFromStages(ev);
  renderBoardCaptureTurn();
}

// --- END-OF-TURN MINIGAME STAGE ---
function _renderBoardMinigameStageHtml(turn) {
  const winnersSet = new Set(turn.minigame_winners || []);
  const mgType = turn.minigame_type || 'FFA';
  const catalog = getMinigamesForCurrentGame(mgType);
  const playedInMatch = new Set(
    (boardCaptureState.turns || [])
      .filter(t => t.turn_number !== turn.turn_number && t.minigame_name)
      .map(t => t.minigame_name)
  );

  const qNorm = _normalizeTextForSearch(boardMinigameSearchQuery);
  const filteredGames = qNorm
    ? catalog.filter(name => _normalizeTextForSearch(name).includes(qNorm))
    : catalog;

  const typeTabs = [
    { id: 'FFA', label: '👥 FFA' },
    { id: '2v2', label: '🤝 2v2' },
    { id: '1v3', label: '⚔️ 1v3' },
    { id: 'Duelo', label: '🥊 Duelo' },
    { id: 'Batalla', label: '🔥 Batalla' },
    { id: 'Jefe', label: '👑 Jefe/Aliado' },
    { id: 'Ninguno', label: '🚫 Ninguno' },
  ].map(tb => `<button type="button" onclick="setBoardMinigameType('${tb.id}')" class="px-2.5 py-1 rounded-lg border text-[11px] font-bold transition ${mgType === tb.id ? 'bg-indigo-600 text-white border-indigo-400 shadow' : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'}">${tb.label}</button>`).join('');

  const mgChipsHtml = mgType === 'Ninguno'
    ? ''
    : `
      <div class="space-y-2 p-3 rounded-xl bg-slate-950/70 border border-slate-800">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2 flex-1 min-w-[200px]">
            <input type="text" id="board-mg-search-input" value="${(boardMinigameSearchQuery || '').replace(/"/g, '&quot;')}" oninput="onBoardMinigameSearchInput(this.value)" placeholder="🔍 Buscar minijuego ${mgType} o escribir uno..." class="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:ring-1 focus:ring-indigo-500 focus:outline-none">
          </div>
          <div class="flex items-center gap-1.5">
            <button type="button" onclick="pickRandomBoardMinigame()" class="px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-200 text-[11px] font-bold transition" title="Elegir minijuego al azar (evita repetidos)">🎲 Al Azar</button>
            ${turn.minigame_name ? `<button type="button" onclick="selectBoardMinigame('')" class="px-2 py-1.5 rounded-xl bg-slate-800 text-slate-400 hover:text-white text-[11px]">✕</button>` : ''}
          </div>
        </div>

        ${turn.minigame_name ? `
          <div class="flex items-center justify-between px-3 py-1.5 rounded-xl bg-indigo-500/20 border border-indigo-400/50 text-xs">
            <span class="text-indigo-100 font-black">🕹️ Elegido: ${turn.minigame_name}</span>
            <span class="text-[10px] text-indigo-300 om-mono">${mgType}</span>
          </div>
        ` : ''}

        <div id="board-mg-catalog-chips" class="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1">
          ${filteredGames.length > 0 ? filteredGames.map(name => {
            const selected = turn.minigame_name === name;
            const alreadyPlayed = playedInMatch.has(name);
            const cls = selected
              ? 'bg-indigo-600 text-white border-indigo-400 font-black shadow'
              : alreadyPlayed
                ? 'bg-slate-950 text-slate-500 border-slate-800 hover:text-slate-300'
                : 'bg-slate-900 text-slate-200 border-slate-700 hover:border-indigo-400';
            return `<button type="button" onclick="selectBoardMinigame('${name.replace(/'/g, "\\'")}')" class="px-2.5 py-1 rounded-lg border text-[11px] transition ${cls}">${name}${alreadyPlayed ? ' ✓' : ''}</button>`;
          }).join('') : `
            <div class="w-full flex items-center justify-between gap-2 text-xs text-slate-400 py-1">
              <span>No encontrado en catálogo.</span>
              ${boardMinigameSearchQuery.trim() ? `<button type="button" onclick="selectBoardMinigame('${boardMinigameSearchQuery.trim().replace(/'/g, "\\'")}')" class="px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-bold text-[11px]">Usar "${boardMinigameSearchQuery.trim()}"</button>` : ''}
            </div>
          `}
        </div>
      </div>
    `;

  const mgPlayersHtml = boardCaptureState.players.map(p => {
    const won = winnersSet.has(p.id);
    const charName = boardCaptureState.playerMetrics[p.id]?.character || '';
    return `
      <button type="button" onclick="toggleBoardMinigameWinner(${p.id})" class="p-3 rounded-2xl border text-left transition flex items-center gap-3 ${won ? 'bg-emerald-500/20 border-emerald-400 ring-1 ring-emerald-400/50 shadow-lg' : 'bg-slate-900/90 border-slate-800 hover:border-indigo-500/50'}">
        ${getBoardCharacterPortraitHtml(charName, 'w-11 h-11', p.color_hex)}
        <div class="min-w-0 flex-1">
          <div class="font-black text-white text-xs sm:text-sm truncate">${p.nickname || p.name}</div>
          <div class="text-[10px] text-indigo-300 truncate">${charName || 'Jugador'}</div>
          <div class="text-[11px] font-bold mt-0.5 ${won ? 'text-emerald-300' : 'text-slate-500'}">${won ? `🏆 Ganador (+${turn.minigame_coins || 0}🪙)` : 'Tocar si ganó'}</div>
        </div>
      </button>
    `;
  }).join('');

  return `
    <div class="p-4 rounded-2xl bg-indigo-950/30 border border-indigo-500/40 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div class="text-sm font-black text-indigo-200 flex items-center gap-2">
            <span>🕹️</span> Fin del Turno ${turn.turn_number} · Minijuego
          </div>
          <div class="text-xs text-slate-400">Elige tipo, selecciona el minijuego y toca al ganador o ganadores.</div>
        </div>
        <div class="flex items-center gap-1.5">
          ${[10, 20, 30].map(c => `<button type="button" onclick="updateCurrentTurnMinigameField('minigame_coins', ${c}); renderBoardCaptureTurn();" class="px-2 py-1 rounded-lg border text-[10px] font-mono font-bold ${(turn.minigame_coins ?? 10) === c ? 'bg-amber-500/25 text-amber-200 border-amber-400' : 'bg-slate-900 text-slate-400 border-slate-700'}">+${c}🪙</button>`).join('')}
          <div class="flex items-center gap-1 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1">
            <span class="text-[10px] text-amber-400 font-bold">🪙</span>
            <input type="number" value="${turn.minigame_coins ?? 10}" min="0" max="100" onchange="updateCurrentTurnMinigameField('minigame_coins', parseInt(this.value, 10) || 0); renderBoardCaptureTurn();" class="w-10 bg-transparent text-xs text-white font-mono text-center font-black focus:outline-none">
          </div>
        </div>
      </div>

      <!-- Minigame Type Tabs -->
      <div class="flex flex-wrap gap-1.5">${typeTabs}</div>

      <!-- Interactive Minigame Picker -->
      ${mgChipsHtml}

      <!-- Winner Selection -->
      ${mgType !== 'Ninguno' ? `
        <div class="space-y-1.5">
          <div class="text-[10px] font-bold uppercase tracking-wider text-emerald-300 om-mono">🏆 ¿Quién(es) ganó el minijuego?</div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">${mgPlayersHtml}</div>
        </div>
      ` : ''}

      <input type="text" value="${(turn.notes || '').replace(/"/g, '&quot;')}" placeholder="Nota general del turno (opcional)..." oninput="updateCurrentTurnMinigameField('notes', this.value)" class="w-full bg-slate-900/90 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:ring-1 focus:ring-indigo-500 focus:outline-none">
    </div>
  `;
}

function setBoardMinigameType(newType) {
  if (!boardCaptureState) return;
  const turn = boardCaptureState.turns[boardCaptureState.currentTurnIdx];
  turn.minigame_type = newType;
  boardMinigameSearchQuery = '';
  if (newType === 'Ninguno') {
    turn.minigame_coins = 0;
    turn.minigame_winners = [];
    turn.minigame_name = '';
  } else if ((turn.minigame_coins || 0) === 0) {
    turn.minigame_coins = 10;
  }
  renderBoardCaptureTurn();
}

function onBoardMinigameSearchInput(val) {
  boardMinigameSearchQuery = val;
  const turn = boardCaptureState?.turns[boardCaptureState.currentTurnIdx];
  const chipsEl = document.getElementById('board-mg-catalog-chips');
  if (!turn || !chipsEl) return;
  const mgType = turn.minigame_type || 'FFA';
  const catalog = getMinigamesForCurrentGame(mgType);
  const playedInMatch = new Set(
    (boardCaptureState.turns || [])
      .filter(t => t.turn_number !== turn.turn_number && t.minigame_name)
      .map(t => t.minigame_name)
  );
  const qNorm = _normalizeTextForSearch(val);
  const filteredGames = qNorm ? catalog.filter(n => _normalizeTextForSearch(n).includes(qNorm)) : catalog;

  chipsEl.innerHTML = filteredGames.length > 0
    ? filteredGames.map(name => {
        const selected = turn.minigame_name === name;
        const alreadyPlayed = playedInMatch.has(name);
        const cls = selected
          ? 'bg-indigo-600 text-white border-indigo-400 font-black shadow'
          : alreadyPlayed
            ? 'bg-slate-950 text-slate-500 border-slate-800 hover:text-slate-300'
            : 'bg-slate-900 text-slate-200 border-slate-700 hover:border-indigo-400';
        return `<button type="button" onclick="selectBoardMinigame('${name.replace(/'/g, "\\'")}')" class="px-2.5 py-1 rounded-lg border text-[11px] transition ${cls}">${name}${alreadyPlayed ? ' ✓' : ''}</button>`;
      }).join('')
    : `<div class="w-full flex items-center justify-between gap-2 text-xs text-slate-400 py-1">
        <span>No encontrado en catálogo.</span>
        ${val.trim() ? `<button type="button" onclick="selectBoardMinigame('${val.trim().replace(/'/g, "\\'")}')" class="px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-bold text-[11px]">Usar "${val.trim()}"</button>` : ''}
      </div>`;
}

function selectBoardMinigame(name) {
  if (!boardCaptureState) return;
  const turn = boardCaptureState.turns[boardCaptureState.currentTurnIdx];
  turn.minigame_name = name;
  boardMinigameSearchQuery = '';
  renderBoardCaptureTurn();
}

function pickRandomBoardMinigame() {
  if (!boardCaptureState) return;
  const turn = boardCaptureState.turns[boardCaptureState.currentTurnIdx];
  const catalog = getMinigamesForCurrentGame(turn.minigame_type || 'FFA');
  const played = new Set((boardCaptureState.turns || []).map(t => t.minigame_name).filter(Boolean));
  const pool = catalog.filter(n => !played.has(n));
  const effective = pool.length > 0 ? pool : catalog;
  if (effective.length === 0) return;
  const chosen = effective[Math.floor(Math.random() * effective.length)];
  turn.minigame_name = chosen;
  boardMinigameSearchQuery = '';
  renderBoardCaptureTurn();
}

function _updateBoardFooterButtons() {
  if (!boardCaptureState) return;
  const prevBtn = document.getElementById('btn-board-prev-slot');
  const nextBtn = document.getElementById('btn-board-next-slot');
  const isFirstEverything = boardCaptureState.currentTurnIdx === 0 && boardCaptureState.activeSlot === 0 && boardCaptureState.currentStage === 1;
  if (prevBtn) prevBtn.disabled = isFirstEverything;

  if (!nextBtn) return;
  if (boardCaptureState.activeSlot === 'minigame') {
    if (boardCaptureState.currentTurnIdx >= boardCaptureState.totalTurns - 1) {
      nextBtn.innerHTML = `<span>🏆 Finalizar y Guardar Partida</span>`;
    } else {
      nextBtn.innerHTML = `<span>Ir al Turno ${boardCaptureState.currentTurnIdx + 2}</span> <span>→</span>`;
    }
    return;
  }

  const stage = boardCaptureState.currentStage;
  if (stage < 5) {
    const nextNames = { 1: 'Efecto / Dado', 2: 'Dado', 3: 'Eventos Intermedios', 4: 'Casilla Final' };
    nextBtn.innerHTML = `<span>Siguiente: ${nextNames[stage]}</span> <span>→</span>`;
  } else {
    const nextPlayer = boardCaptureState.players[boardCaptureState.activeSlot + 1];
    if (nextPlayer) {
      nextBtn.innerHTML = `<span>Turno de ${nextPlayer.nickname || nextPlayer.name}</span> <span>→</span>`;
    } else {
      nextBtn.innerHTML = `<span>🕹️ Ir al Minijuego</span> <span>→</span>`;
    }
  }
}

// -----------------------------------------------------------------------------
// STAGE INTERACTION HANDLERS
// -----------------------------------------------------------------------------
function _getInitialStageForSlot(turnIdx, playerIdx) {
  if (!boardCaptureState || playerIdx === 'minigame') return 1;
  const p = boardCaptureState.players[playerIdx];
  if (!p) return 1;
  const inv = recomputeBoardInventories(turnIdx, playerIdx);
  const backpack = inv[p.id] || [];
  // If player has items in backpack, start at Stage 1 (Objeto); if empty, jump straight to Stage 3 (Dado)!
  return backpack.length > 0 ? 1 : 3;
}

function boardSelectPlayerSlot(slot) {
  if (!boardCaptureState) return;
  boardShowAllItemsFallback = false;
  boardShopDrawerOpen = false;
  boardCaptureState.activeSlot = slot;
  boardCaptureState.currentStage = _getInitialStageForSlot(boardCaptureState.currentTurnIdx, slot);
  renderBoardCaptureTurn();
}

function boardSelectStage(stageNum) {
  if (!boardCaptureState) return;
  boardCaptureState.currentStage = Math.max(1, Math.min(5, stageNum));
  renderBoardCaptureTurn();
}

function boardSelectItemUsed(itemName) {
  const { ev } = _getActiveBoardPlayerAndEvent();
  if (!ev) return;
  boardShowAllItemsFallback = false;
  ev.item_used = itemName;
  const meta = MARIO_PARTY_ITEMS_MAP[itemName];
  const cursed = isPlayerCursedOnTurn(boardCaptureState.currentTurnIdx, ev.player_id);

  if (!itemName) {
    ev.turn_stages.dice_mode = cursed ? 'cursed' : 'normal';
    ev.turn_stages.dice_modifier = 0;
    syncBoardEventFromStages(ev);
    boardCaptureState.currentStage = 3; // Jump straight to Dice!
  } else if (meta) {
    ev.turn_stages.dice_mode = meta.diceMode || (cursed ? 'cursed' : 'normal');
    ev.turn_stages.dice_modifier = meta.diceMode === 'mushroom' ? 5 : 0;
    if (meta.effectKind === 'curse_target') {
      ev.turn_stages.item_effect.type = 'curse_target';
      ev.turn_stages.item_effect.label = 'Lanzó Dado Maldito';
    }
    syncBoardEventFromStages(ev);
    boardCaptureState.currentStage = meta.hasPreEffect ? 2 : 3;
  } else {
    syncBoardEventFromStages(ev);
    boardCaptureState.currentStage = 2;
  }
  renderBoardCaptureTurn();
}

function applyBoardItemEffectPreset(preset, advanceToDice = false) {
  const { ev } = _getActiveBoardPlayerAndEvent();
  if (!ev) return;
  const ie = ev.turn_stages.item_effect;
  if (preset === 'clear') {
    ev.turn_stages.item_effect = _makeDefaultTurnStages().item_effect;
  } else if (preset === 'golden_pipe_star') {
    ie.type = 'golden_pipe_star';
    ie.label = 'Tubería Dorada → Estrella';
    ie.coins_delta = -20;
    ie.stars_delta = 1;
    ie.target_coins_delta = 0;
    ie.target_stars_delta = 0;
  } else if (preset === 'boo_bell_coins') {
    ie.type = 'boo_bell_coins';
    ie.label = 'Campana de Boo → Robó Monedas';
    ie.coins_delta = 15;
    ie.stars_delta = 0;
    ie.target_coins_delta = -15;
    ie.target_stars_delta = 0;
  } else if (preset === 'boo_bell_star') {
    ie.type = 'boo_bell_star';
    ie.label = 'Campana de Boo → Robó Estrella';
    ie.coins_delta = -50;
    ie.stars_delta = 1;
    ie.target_coins_delta = 0;
    ie.target_stars_delta = -1;
  } else if (preset === 'curse_target') {
    ie.type = 'curse_target';
    ie.label = 'Lanzó Dado Maldito';
    ie.coins_delta = 0;
    ie.stars_delta = 0;
    ie.target_coins_delta = 0;
    ie.target_stars_delta = 0;
  }
  syncBoardEventFromStages(ev);
  if (advanceToDice) boardCaptureState.currentStage = 3;
  renderBoardCaptureTurn();
}

function applyBoardCurseTarget(targetPid) {
  const { ev } = _getActiveBoardPlayerAndEvent();
  if (!ev) return;
  const ie = ev.turn_stages.item_effect;
  ie.type = 'curse_target';
  ie.label = 'Lanzó Dado Maldito';
  ie.target_player_id = targetPid;
  syncBoardEventFromStages(ev);
  boardCaptureState.currentStage = 3;
  renderBoardCaptureTurn();
}

function applyBoardPlunderSteal(rivalPid, itemName) {
  const { ev } = _getActiveBoardPlayerAndEvent();
  if (!ev) return;
  const ie = ev.turn_stages.item_effect;
  ie.type = 'plunder';
  ie.label = `Robó ${itemName}`;
  ie.target_player_id = rivalPid;
  ie.item_gained = itemName;
  ie.target_item_lost = itemName;
  syncBoardEventFromStages(ev);
  boardCaptureState.currentStage = 3;
  renderBoardCaptureTurn();
}

function applyBoardPreRollShopBuy(itemName, cost) {
  const { ev } = _getActiveBoardPlayerAndEvent();
  if (!ev) return;
  const ie = ev.turn_stages.item_effect;
  ie.type = 'shop_ticket';
  ie.label = cost > 0 ? `Compró ${itemName} (-${cost}🪙)` : `Obtuvo ${itemName}`;
  ie.coins_delta = -Math.abs(cost || 0);
  ie.item_gained = itemName;
  syncBoardEventFromStages(ev);
  boardCaptureState.currentStage = 3;
  renderBoardCaptureTurn();
}

function boardQuickFinishSpace(spaceId) {
  const { ev, turn } = _getActiveBoardPlayerAndEvent();
  if (!ev) return;
  ev.space_type = spaceId;
  const sp = BOARD_SPACE_MAP[spaceId];
  const isLast5 = ev.turn_stages.last_five_turns || ((boardCaptureState.totalTurns - turn.turn_number) < 5);
  if (sp) {
    let coins = sp.defaultCoins;
    if (isLast5 && sp.doubleOnLast5) coins *= 2;
    ev.turn_stages.space_coins_delta = coins;
  }
  ev.turn_stages.completed = true;
  syncBoardEventFromStages(ev);
  boardShowAllItemsFallback = false;
  boardShopDrawerOpen = false;

  // Advance directly to next player or Minigame!
  if (boardCaptureState.activeSlot < boardCaptureState.players.length - 1) {
    boardCaptureState.activeSlot += 1;
    boardCaptureState.currentStage = _getInitialStageForSlot(boardCaptureState.currentTurnIdx, boardCaptureState.activeSlot);
  } else {
    boardCaptureState.activeSlot = 'minigame';
    if (boardCaptureState.currentTurnIdx === boardCaptureState.totalTurns - 1) {
      toggleBoardBonusStarsPanel(true);
    }
  }
  renderBoardCaptureTurn();
}

function buyItemFromBoardShop(itemName, price) {
  const { ev } = _getActiveBoardPlayerAndEvent();
  if (!ev) return;
  const emoji = MARIO_PARTY_ITEMS_MAP[itemName]?.emoji || '🎒';
  ev.turn_stages.mid_events.push({
    type: 'shop_buy',
    label: `🛍️ Compró ${emoji} ${itemName}`,
    coins_delta: -Math.abs(price || 0),
    stars_delta: 0,
    item_gained: itemName,
  });
  boardShopDrawerOpen = false;
  syncBoardEventFromStages(ev);
  renderBoardCaptureTurn();
}

function updateBoardItemEffectField(field, val, shouldRerender = false) {
  const { ev } = _getActiveBoardPlayerAndEvent();
  if (!ev) return;
  ev.turn_stages.item_effect[field] = val;
  syncBoardEventFromStages(ev);
  if (shouldRerender) renderBoardCaptureTurn();
  else renderBoardLiveStandings();
}

function setBoardDiceMode(mode) {
  const { ev } = _getActiveBoardPlayerAndEvent();
  if (!ev) return;
  ev.turn_stages.dice_mode = mode;
  ev.turn_stages.dice_modifier = mode === 'mushroom' ? 5 : 0;
  ev.turn_stages.dice_bonus_coins = 0;
  const cnt = mode === 'triple' ? 3 : mode === 'double' ? 2 : 1;
  ev.turn_stages.dice_rolls = Array.from({ length: cnt }, (_, i) => ev.turn_stages.dice_rolls[i] || 0);
  syncBoardEventFromStages(ev);
  renderBoardCaptureTurn();
}

function setBoardIndividualDie(dieIdx, val) {
  const { ev } = _getActiveBoardPlayerAndEvent();
  if (!ev) return;
  ev.turn_stages.dice_rolls[dieIdx] = val;
  syncBoardEventFromStages(ev);
  _autoEvaluateBoardMapForActiveDice();
  renderBoardCaptureTurn();
}

function setBoardDiceModifier(val) {
  const { ev } = _getActiveBoardPlayerAndEvent();
  if (!ev) return;
  ev.turn_stages.dice_modifier = val;
  syncBoardEventFromStages(ev);
  _autoEvaluateBoardMapForActiveDice();
  renderBoardCaptureTurn();
}

function setBoardManualDiceTotal(val) {
  const { ev } = _getActiveBoardPlayerAndEvent();
  if (!ev) return;
  ev.turn_stages.dice_rolls = [Math.max(0, val)];
  ev.turn_stages.dice_modifier = 0;
  ev.dice_roll = Math.max(0, val);
  _autoEvaluateBoardMapForActiveDice();
  renderBoardCaptureTurn();
}

function toggleBoardDiceBonusCoins(amount) {
  const { ev } = _getActiveBoardPlayerAndEvent();
  if (!ev) return;
  ev.turn_stages.dice_bonus_coins = ev.turn_stages.dice_bonus_coins === amount ? 0 : amount;
  syncBoardEventFromStages(ev);
  renderBoardCaptureTurn();
}

function addBoardMidEvent(type) {
  const { ev } = _getActiveBoardPlayerAndEvent();
  if (!ev) return;
  const presets = {
    bought_star: { type, label: '⭐ Compró Estrella', coins_delta: -20, stars_delta: 1, bought_star: true },
    shop_buy: { type, label: '🛍️ Compró en Tienda', coins_delta: -5, stars_delta: 0, item_gained: '' },
    bank_pay: { type, label: '🏦 Pagó al Banco Koopa', coins_delta: -3, stars_delta: 0 },
    bank_win: { type, label: '🏦 Cobró el Banco Koopa', coins_delta: 15, stars_delta: 0 },
    boo_coins: { type, label: '👻 Boo: Robó Monedas', coins_delta: 15, stars_delta: 0, target_player_id: null, target_coins_delta: -15, target_stars_delta: 0 },
    boo_star: { type, label: '👻 Boo: Robó Estrella', coins_delta: -50, stars_delta: 1, stole_star: true, target_player_id: null, target_coins_delta: 0, target_stars_delta: -1 },
    hidden_block: { type, label: '🧱 Bloque Oculto', coins_delta: 10, stars_delta: 0, hidden_block: true },
    jamboree_buddy: { type, label: '🤝 Consiguió Aliado Jamboree', coins_delta: 0, stars_delta: 0, jamboree_buddy: true },
    lost_item: { type, label: '💨 Perdió Objeto', coins_delta: 0, stars_delta: 0, item_lost: '' },
    custom: { type, label: '✨ Evento de Tablero', coins_delta: 0, stars_delta: 0 },
  };
  ev.turn_stages.mid_events.push({ ...(presets[type] || presets.custom) });
  syncBoardEventFromStages(ev);
  renderBoardCaptureTurn();
}

function updateBoardMidEvent(mIdx, field, val, shouldRerender = true) {
  const { ev } = _getActiveBoardPlayerAndEvent();
  if (!ev || !ev.turn_stages.mid_events[mIdx]) return;
  const me = ev.turn_stages.mid_events[mIdx];
  me[field] = val;
  if (me.type === 'boo_coins' && field === 'coins_delta') {
    me.target_coins_delta = -Math.abs(val);
  }
  syncBoardEventFromStages(ev);
  if (shouldRerender) renderBoardCaptureTurn();
  else renderBoardLiveStandings();
}

function removeBoardMidEvent(mIdx) {
  const { ev } = _getActiveBoardPlayerAndEvent();
  if (!ev) return;
  ev.turn_stages.mid_events.splice(mIdx, 1);
  syncBoardEventFromStages(ev);
  renderBoardCaptureTurn();
}

function setBoardFinalSpaceType(spaceId) {
  const { ev, turn } = _getActiveBoardPlayerAndEvent();
  if (!ev) return;
  ev.space_type = spaceId;
  const sp = BOARD_SPACE_MAP[spaceId];
  const isLast5 = ev.turn_stages.last_five_turns || ((boardCaptureState.totalTurns - turn.turn_number) < 5);
  if (sp) {
    let coins = sp.defaultCoins;
    if (isLast5 && sp.doubleOnLast5) coins *= 2;
    ev.turn_stages.space_coins_delta = coins;
  }
  syncBoardEventFromStages(ev);
  renderBoardCaptureTurn();
}

function toggleBoardLastFiveTurns(checked) {
  const { ev } = _getActiveBoardPlayerAndEvent();
  if (!ev) return;
  ev.turn_stages.last_five_turns = checked;
  const sp = BOARD_SPACE_MAP[ev.space_type];
  if (sp && sp.doubleOnLast5) {
    ev.turn_stages.space_coins_delta = checked ? sp.defaultCoins * 2 : sp.defaultCoins;
  }
  syncBoardEventFromStages(ev);
  renderBoardCaptureTurn();
}

function setBoardSpaceCoins(val) {
  const { ev } = _getActiveBoardPlayerAndEvent();
  if (!ev) return;
  ev.turn_stages.space_coins_delta = val;
  syncBoardEventFromStages(ev);
  renderBoardLiveStandings();
}

function adjustBoardSpaceCoins(delta) {
  const { ev } = _getActiveBoardPlayerAndEvent();
  if (!ev) return;
  ev.turn_stages.space_coins_delta = (parseInt(ev.turn_stages.space_coins_delta || 0, 10) || 0) + delta;
  syncBoardEventFromStages(ev);
  renderBoardCaptureTurn();
}

function adjustBoardSpaceStars(delta) {
  const { ev } = _getActiveBoardPlayerAndEvent();
  if (!ev) return;
  ev.turn_stages.space_stars_delta = (parseInt(ev.turn_stages.space_stars_delta || 0, 10) || 0) + delta;
  syncBoardEventFromStages(ev);
  renderBoardCaptureTurn();
}

function updateBoardSpaceItem(field, val) {
  const { ev } = _getActiveBoardPlayerAndEvent();
  if (!ev) return;
  ev.turn_stages[field] = val;
  syncBoardEventFromStages(ev);
  renderBoardLiveStandings();
}

function updateBoardActiveEventNote(val) {
  const { ev } = _getActiveBoardPlayerAndEvent();
  if (!ev) return;
  ev.notes = val;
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
  turn.events.forEach(ev => { ev.minigame_won = winners.has(ev.player_id); });
  renderBoardCaptureTurn();
}

// -----------------------------------------------------------------------------
// STEPPER NAVIGATION (PREV / NEXT ACROSS STAGES, PLAYERS, MINIGAME & TURNS)
// -----------------------------------------------------------------------------
function boardPrevStep() {
  if (!boardCaptureState) return;
  if (boardCaptureState.activeSlot === 'minigame') {
    boardCaptureState.activeSlot = boardCaptureState.players.length - 1;
    boardCaptureState.currentStage = 5;
  } else if (boardCaptureState.currentStage > 1) {
    const { ev } = _getActiveBoardPlayerAndEvent();
    const skipStage2 = boardCaptureState.currentStage === 3 && (!ev || !ev.item_used);
    boardCaptureState.currentStage = skipStage2 ? 1 : boardCaptureState.currentStage - 1;
  } else if (boardCaptureState.activeSlot > 0) {
    boardCaptureState.activeSlot -= 1;
    boardCaptureState.currentStage = 5;
  } else if (boardCaptureState.currentTurnIdx > 0) {
    boardCaptureState.currentTurnIdx -= 1;
    boardCaptureState.activeSlot = 'minigame';
  }
  renderBoardCaptureTurn();
}

function boardNextStep() {
  if (!boardCaptureState) return;

  if (boardCaptureState.activeSlot === 'minigame') {
    if (boardCaptureState.currentTurnIdx < boardCaptureState.totalTurns - 1) {
      boardCaptureState.currentTurnIdx += 1;
      boardCaptureState.activeSlot = 0;
      boardCaptureState.currentStage = _getInitialStageForSlot(boardCaptureState.currentTurnIdx, 0);
      boardShowAllItemsFallback = false;
      boardShopDrawerOpen = false;
      if (boardCaptureState.currentTurnIdx === boardCaptureState.totalTurns - 1) {
        toggleBoardBonusStarsPanel(true);
      }
      renderBoardCaptureTurn();
    } else {
      finishBoardCaptureMatchNow();
    }
    return;
  }

  const { ev } = _getActiveBoardPlayerAndEvent();
  if (boardCaptureState.currentStage < 5) {
    if (boardCaptureState.currentStage === 1 && (!ev || !ev.item_used)) {
      boardCaptureState.currentStage = 3;
    } else {
      boardCaptureState.currentStage += 1;
    }
    renderBoardCaptureTurn();
    return;
  }

  // Completing Stage 5 for current player
  if (ev) {
    ev.turn_stages.completed = true;
    syncBoardEventFromStages(ev);
  }
  boardShowAllItemsFallback = false;
  boardShopDrawerOpen = false;

  if (boardCaptureState.activeSlot < boardCaptureState.players.length - 1) {
    boardCaptureState.activeSlot += 1;
    boardCaptureState.currentStage = _getInitialStageForSlot(boardCaptureState.currentTurnIdx, boardCaptureState.activeSlot);
  } else {
    boardCaptureState.activeSlot = 'minigame';
    if (boardCaptureState.currentTurnIdx === boardCaptureState.totalTurns - 1) {
      toggleBoardBonusStarsPanel(true);
    }
  }
  renderBoardCaptureTurn();
}

function boardJumpToTurn(turnIdx) {
  if (!boardCaptureState) return;
  if (turnIdx < 0 || turnIdx >= boardCaptureState.totalTurns) return;
  boardShowAllItemsFallback = false;
  boardShopDrawerOpen = false;
  boardCaptureState.currentTurnIdx = turnIdx;
  boardCaptureState.activeSlot = 0;
  boardCaptureState.currentStage = _getInitialStageForSlot(turnIdx, 0);
  renderBoardCaptureTurn();
}

// -----------------------------------------------------------------------------
// BONUS STARS & FINAL SAVE
// -----------------------------------------------------------------------------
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

async function finishBoardCaptureMatchNow() {
  if (!boardCaptureState) return;

  // Sync all events before saving
  boardCaptureState.turns.forEach(t => {
    (t.events || []).forEach(ev => syncBoardEventFromStages(ev));
  });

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

  // Save final board map positions & star node into rule_values
  if (boardCaptureState.boardGraph) {
    boardCaptureState.ruleValues.star_node_id = boardCaptureState.starNodeId;
    boardCaptureState.ruleValues.player_positions = recomputeBoardMapPositions(null, null);
  }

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
    if (typeof clearLocalActiveDraft === 'function') {
      clearLocalActiveDraft(boardCaptureState.sessionId);
    }
    const updatedSession = await res.json();
    currentRecordingSession = updatedSession;
    renderSessionDetail(updatedSession);
    showToast(`¡Partida de ${boardCaptureState.game?.name || 'Mario Party'} guardada (${turnsToSave.length} turnos)!`, 'success');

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
  showMatchModalStep('finished');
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
        <div class="p-3 rounded-xl bg-slate-900/90 border ${idx === 0 ? 'border-amber-500/50' : 'border-slate-800'} flex items-center gap-2.5">
          ${getBoardCharacterPortraitHtml(m.character, 'w-10 h-10', sc.color_hex)}
          <div class="min-w-0 flex-1 space-y-0.5">
            <div class="flex items-center justify-between gap-1">
              <span class="font-black text-white text-xs truncate">${medal} ${sc.player_nickname || sc.player_name}</span>
              <span class="text-xs font-mono font-black text-yellow-300">⭐ ${m.stars ?? sc.score}</span>
            </div>
            <div class="flex items-center justify-between text-[10px] text-slate-400 font-mono">
              <span class="truncate">${m.character || '—'}</span>
              <span class="text-amber-200">🪙 ${m.coins ?? 0}</span>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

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
      plugins: { legend: { labels: { color: '#cbd5e1', font: { size: 11 } } } },
      scales: {
        x: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(148,163,184,0.1)' } },
        y: { beginAtZero: true, ticks: { stepSize: 1, color: '#fbbf24' }, grid: { color: 'rgba(148,163,184,0.1)' } },
      },
    },
  });

  if (isPostMatch) postMatchBurndownChartInstance = chart;
  else boardDetailChartInstance = chart;
}

// -----------------------------------------------------------------------------
// TURN-BY-TURN MATCH DETAIL INSPECTOR MODAL (WITH 5-STAGE BREAKDOWN & PORTRAITS)
// -----------------------------------------------------------------------------
function openBoardMatchDetailModal(matchId) {
  if (!currentRecordingSession) return;
  const match = (currentRecordingSession.matches || []).find(m => m.id === matchId);
  if (!match) return;

  const boardName = match.rule_values?.tablero || match.match_type;
  document.getElementById('bmd-title').innerHTML = `<span>⭐</span> Partida #${match.match_number} · ${boardName}`;
  document.getElementById('bmd-subtitle').textContent = `${currentRecordingSession.game_name} · ${match.match_type} · ${(match.turns || []).length} turnos registrados`;

  const charsByPid = {};
  (match.scores || []).forEach(sc => { charsByPid[sc.player_id] = sc.metrics?.character || ''; });

  const summaryEl = document.getElementById('bmd-summary-cards');
  if (summaryEl) {
    summaryEl.innerHTML = (match.scores || []).map((sc, idx) => {
      const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}º`;
      const m = sc.metrics || {};
      return `
        <div class="p-3 rounded-xl bg-slate-950/80 border ${idx === 0 ? 'border-amber-500/50' : 'border-slate-800'} flex items-center gap-2.5">
          ${getBoardCharacterPortraitHtml(m.character, 'w-10 h-10', sc.color_hex)}
          <div class="min-w-0 flex-1 space-y-0.5">
            <div class="flex items-center justify-between gap-1">
              <span class="font-bold text-white text-xs truncate">${medal} ${sc.player_nickname || sc.player_name}</span>
              <span class="font-mono font-black text-yellow-300 text-sm">⭐ ${m.stars ?? sc.score}</span>
            </div>
            <div class="flex items-center justify-between text-[11px] font-mono">
              <span class="text-indigo-300 truncate">${m.character || '—'}</span>
              <span class="text-amber-200">🪙 ${m.coins ?? 0}</span>
            </div>
            <div class="text-[10px] text-slate-400">🎲 ${m.avg_dice || 0} · 🕹️ ${m.minigames_won || 0} · 🎒 ${m.items_used || 0}</div>
          </div>
        </div>
      `;
    }).join('');
  }

  const turnsEl = document.getElementById('bmd-turns-list');
  if (turnsEl) {
    if (!match.turns || match.turns.length === 0) {
      const bEvents = Array.isArray(match.board_events) ? match.board_events : (match.rule_values?.board_events || []);
      if (bEvents.length > 0) {
        const playersMap = {};
        (match.scores || []).forEach(sc => {
          playersMap[sc.player_id] = {
            id: sc.player_id,
            nickname: sc.player_nickname || sc.player_name,
            color_hex: sc.color_hex || '#6366f1',
          };
        });
        turnsEl.innerHTML = `
          <div class="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2.5">
            <div class="text-xs font-bold text-purple-300 flex items-center gap-1.5">
              <span>⚡</span> Eventos Destacados de la Partida (Marcador Final)
            </div>
            <div class="flex flex-wrap gap-2">
              ${bEvents.map(ev => formatBoardEventBadgeHtml(ev, playersMap)).join('')}
            </div>
          </div>
        `;
      } else {
        turnsEl.innerHTML = `<div class="text-center py-6 text-slate-500 text-xs">Esta partida se guardó con marcador final directo sin detalle turno a turno.</div>`;
      }
    } else {
      const playersById = {};
      (match.scores || []).forEach(sc => { playersById[sc.player_id] = sc.player_nickname || sc.player_name; });

      turnsEl.innerHTML = match.turns.map(t => {
        const winnersNames = (t.minigame_winners || []).map(pid => playersById[pid] || `P${pid}`).join(', ');
        const eventsHtml = (t.events || []).map(ev => {
          const sp = BOARD_SPACE_MAP[ev.space_type] || { emoji: '⬜', label: ev.space_type, badgeClass: 'bg-slate-800 text-slate-300 border-slate-700' };
          const st = ev.turn_stages || {};
          const rollsDetail = Array.isArray(st.dice_rolls) && st.dice_rolls.length > 1
            ? ` (${st.dice_rolls.join('+')})`
            : (st.dice_modifier ? ` (+${st.dice_modifier})` : '');
          const tags = [];
          if (ev.item_used) tags.push(`<span class="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 text-[10px]">⚡ ${ev.item_used}</span>`);
          if (st.item_effect && st.item_effect.label) tags.push(`<span class="px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-200 text-[10px]">✨ ${st.item_effect.label}</span>`);
          if (st.vs_event && st.vs_event.minigame_name) tags.push(`<span class="px-1.5 py-0.5 rounded bg-orange-500/20 text-orange-200 text-[10px] font-bold">⚔️ VS: ${st.vs_event.minigame_name}</span>`);
          if (st.bowser_event && st.bowser_event.label) tags.push(`<span class="px-1.5 py-0.5 rounded bg-red-600/25 text-red-200 text-[10px] font-bold">🐢 ${st.bowser_event.label}</span>`);
          (st.mid_events || []).forEach(me => {
            if (me.label) tags.push(`<span class="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-200 text-[10px]">${me.label}</span>`);
          });
          if (ev.bought_star && !(st.mid_events || []).length) tags.push(`<span class="px-1.5 py-0.5 rounded bg-yellow-500/20 text-yellow-300 text-[10px] font-bold">⭐ Compró Estrella</span>`);
          if (ev.stole_star && !(st.mid_events || []).length) tags.push(`<span class="px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 text-[10px] font-bold">👻 Robó Estrella</span>`);
          if (ev.item_gained) tags.push(`<span class="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px]">🎒 +${ev.item_gained}</span>`);
          if (ev.item_lost) tags.push(`<span class="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 text-[10px]">💨 -${ev.item_lost}</span>`);

          return `
            <div class="p-2 rounded-lg bg-slate-900/80 border border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs">
              <div class="flex flex-wrap items-center gap-1.5">
                ${getBoardCharacterPortraitHtml(charsByPid[ev.player_id], 'w-6 h-6', ev.color_hex)}
                <strong class="text-white">${ev.player_nickname || ev.player_name}</strong>
                <span class="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 font-mono font-bold text-[11px]">🎲 ${ev.dice_roll}${rollsDetail}</span>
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

// =============================================================================
// SMART BOARD MAP CONTROLLER (AUTO-MOVE, JUNCTIONS & PASSING EVENT DETECTION)
// =============================================================================
function recomputeBoardMapPositions(upToTurnIdx = null, upToPlayerIdx = null) {
  if (!boardCaptureState || !boardCaptureState.boardGraph) return {};
  const startId = boardCaptureState.boardGraph.startNodeId;
  const pos = {};
  boardCaptureState.players.forEach(p => { pos[p.id] = startId; });

  const maxTurn = upToTurnIdx !== null ? upToTurnIdx : boardCaptureState.turns.length - 1;
  for (let tIdx = 0; tIdx <= maxTurn && tIdx < boardCaptureState.turns.length; tIdx++) {
    const t = boardCaptureState.turns[tIdx];
    for (let pIdx = 0; pIdx < boardCaptureState.players.length; pIdx++) {
      if (tIdx === maxTurn && upToPlayerIdx !== null && pIdx >= upToPlayerIdx) break;
      const p = boardCaptureState.players[pIdx];
      const ev = (t.events || []).find(e => e.player_id === p.id);
      if (!ev || !ev.turn_stages) continue;
      if (ev.turn_stages.dest_node_id) {
        pos[p.id] = ev.turn_stages.dest_node_id;
      }
    }
  }
  return pos;
}

function toggleBoardSmartMap() {
  boardMapVisible = !boardMapVisible;
  renderBoardSmartMap();
}

function toggleBoardMapMoveMode(mode) {
  boardMapMoveMode = boardMapMoveMode === mode ? null : mode;
  renderBoardSmartMap();
}

function _playerHasSkeletonKey(turnIdx, playerIdx, playerId, ev = null) {
  const inv = recomputeBoardInventories(turnIdx, playerIdx);
  const backpack = inv[playerId] || [];
  if (backpack.includes('Llave Esqueleto')) return true;
  if (ev && ev.item_used === 'Llave Esqueleto') return true;
  return false;
}

function _applyPathToActiveEvent(pathObj) {
  const { ev, turn } = _getActiveBoardPlayerAndEvent();
  if (!ev || !pathObj) return;
  ev.turn_stages.dest_node_id = pathObj.destNodeId;
  ev.turn_stages.detected_pass_events = pathObj.passedEvents || [];
  ev.turn_stages.used_key = Boolean(pathObj.usedKey);
  if (pathObj.usedKey && !ev.item_used) {
    ev.item_used = 'Llave Esqueleto';
  }

  // Auto-set final space type & default coins based on the node landed on
  const destType = pathObj.destNode?.type;
  if (destType && destType !== 'start' && BOARD_SPACE_MAP[destType]) {
    ev.space_type = destType;
    const sp = BOARD_SPACE_MAP[destType];
    const isLast5 = ev.turn_stages.last_five_turns || ((boardCaptureState.totalTurns - turn.turn_number) < 5);
    let coins = sp.defaultCoins;
    if (isLast5 && sp.doubleOnLast5) coins *= 2;
    ev.turn_stages.space_coins_delta = coins;
  }
  syncBoardEventFromStages(ev);
}

function _autoEvaluateBoardMapForActiveDice() {
  if (!boardCaptureState || !boardCaptureState.boardGraph || boardCaptureState.activeSlot === 'minigame') return;
  const { player, ev } = _getActiveBoardPlayerAndEvent();
  if (!player || !ev || !ev.dice_roll || ev.dice_roll <= 0) return;

  const prePos = recomputeBoardMapPositions(boardCaptureState.currentTurnIdx, boardCaptureState.activeSlot);
  const startNodeId = prePos[player.id] || boardCaptureState.boardGraph.startNodeId;
  const hasKey = _playerHasSkeletonKey(boardCaptureState.currentTurnIdx, boardCaptureState.activeSlot, player.id, ev);
  const paths = computeReachablePaths(boardCaptureState.boardGraph, startNodeId, ev.dice_roll, boardCaptureState.starNodeId, hasKey);

  if (paths.length === 1) {
    _applyPathToActiveEvent(paths[0]);
  } else if (paths.length > 1) {
    // Clear previous dest if no longer valid for new dice roll
    if (!paths.some(p => p.destNodeId === ev.turn_stages.dest_node_id)) {
      ev.turn_stages.dest_node_id = null;
      ev.turn_stages.detected_pass_events = [];
    }
  }
}

function selectBoardReachablePath(destNodeId) {
  if (!boardCaptureState || !boardCaptureState.boardGraph) return;
  const { player, ev } = _getActiveBoardPlayerAndEvent();
  if (!player || !ev) return;

  const prePos = recomputeBoardMapPositions(boardCaptureState.currentTurnIdx, boardCaptureState.activeSlot);
  const startNodeId = prePos[player.id] || boardCaptureState.boardGraph.startNodeId;
  const hasKey = _playerHasSkeletonKey(boardCaptureState.currentTurnIdx, boardCaptureState.activeSlot, player.id, ev);
  const paths = computeReachablePaths(boardCaptureState.boardGraph, startNodeId, ev.dice_roll, boardCaptureState.starNodeId, hasKey);
  const chosen = paths.find(p => p.destNodeId === destNodeId);
  if (chosen) {
    _applyPathToActiveEvent(chosen);
    renderBoardCaptureTurn();
  }
}

function onBoardMapNodeClick(nodeId) {
  if (!boardCaptureState || !boardCaptureState.boardGraph) return;

  if (boardMapMoveMode === 'edit_nodes') {
    parts.push(`
      <div class="px-2.5 py-1.5 rounded-xl bg-pink-500/15 border border-pink-400/50 text-xs text-pink-100 flex flex-wrap items-center justify-between gap-2">
        <span>🛠️ <strong>Modo Ajustar Casillas:</strong> arrastra cualquier círculo para alinearlo con tu mapa real.</span>
        <div class="flex items-center gap-1.5">
          <button type="button" onclick="resetCalibratedBoardNodes()" class="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-bold text-slate-300">↺ Restablecer</button>
          <button type="button" onclick="saveCalibratedBoardNodes()" class="px-2.5 py-1 rounded-lg bg-pink-600 hover:bg-pink-500 text-white text-[11px] font-black shadow">💾 Guardar Posiciones</button>
        </div>
      </div>
    `);
  } else if (boardMapMoveMode === 'move_star') {
    boardCaptureState.starNodeId = nodeId;
    boardMapMoveMode = null;
    showToast('⭐ Posición de la Estrella actualizada en el mapa', 'success');
    renderBoardCaptureTurn();
    return;
  }

  if (boardMapMoveMode === 'move_player') {
    const { ev } = _getActiveBoardPlayerAndEvent();
    if (ev) {
      const node = boardCaptureState.boardGraph.nodes.find(n => n.id === nodeId);
      ev.turn_stages.dest_node_id = nodeId;
      if (node && node.type !== 'start' && BOARD_SPACE_MAP[node.type]) {
        ev.space_type = node.type;
      }
      syncBoardEventFromStages(ev);
    }
    boardMapMoveMode = null;
    showToast('📍 Ficha movida manualmente', 'success');
    renderBoardCaptureTurn();
    return;
  }

  // Normal mode: clicking a pulsing destination node selects that branch path
  selectBoardReachablePath(nodeId);
}

function applyDetectedPassingEvent(passType) {
  if (!boardCaptureState) return;
  if (passType === 'shop') {
    boardShopDrawerOpen = true;
    boardCaptureState.currentStage = 4;
    renderBoardCaptureTurn();
  } else if (passType === 'bank') {
    addBoardMidEvent('bank_pay');
    showToast('🏦 -3🪙 por pasar por el Banco', 'success');
  } else if (passType === 'boo') {
    addBoardMidEvent('boo_coins');
    boardCaptureState.currentStage = 4;
    renderBoardCaptureTurn();
  } else if (passType === 'star') {
    addBoardMidEvent('bought_star');
    boardMapMoveMode = 'move_star';
    showToast('⭐ ¡Estrella comprada! Toca en el mapa dónde apareció la nueva Estrella', 'success');
    renderBoardSmartMap();
  }
}

function renderBoardSmartMap() {
  const panel = document.getElementById('board-smart-map-panel');
  const svgWrap = document.getElementById('board-smart-map-svg-wrap');
  const pathsBar = document.getElementById('board-smart-map-paths-bar');
  const titleEl = document.getElementById('board-map-title-label');
  if (!panel || !svgWrap || !pathsBar) return;

  if (!boardCaptureState || !boardCaptureState.boardGraph || !boardMapVisible) {
    panel.classList.add('hidden');
    return;
  }
  panel.classList.remove('hidden');

  const graph = boardCaptureState.boardGraph;
  if (titleEl) titleEl.textContent = `${graph.name} · Mapa Inteligente`;

  const btnMoveP = document.getElementById('btn-map-move-player');
  const btnMoveS = document.getElementById('btn-map-move-star');
  const btnEditN = document.getElementById('btn-map-edit-nodes');
  const btnRemoveBg = document.getElementById('btn-map-remove-bg');
  if (btnMoveP) {
    btnMoveP.className = boardMapMoveMode === 'move_player'
      ? 'px-2 py-0.5 rounded-lg bg-indigo-600 border border-indigo-400 text-[10px] font-black text-white shadow'
      : 'px-2 py-0.5 rounded-lg bg-slate-900 hover:bg-indigo-600/25 border border-slate-700 text-[10px] font-bold text-slate-300 transition';
  }
  if (btnMoveS) {
    btnMoveS.className = boardMapMoveMode === 'move_star'
      ? 'px-2 py-0.5 rounded-lg bg-amber-500 border border-amber-300 text-[10px] font-black text-slate-950 shadow'
      : 'px-2 py-0.5 rounded-lg bg-slate-900 hover:bg-amber-500/25 border border-slate-700 text-[10px] font-bold text-amber-300 transition';
  }
  if (btnEditN) {
    btnEditN.className = boardMapMoveMode === 'edit_nodes'
      ? 'px-2 py-0.5 rounded-lg bg-pink-600 border border-pink-400 text-[10px] font-black text-white shadow'
      : 'px-2 py-0.5 rounded-lg bg-slate-900 hover:bg-pink-500/25 border border-slate-700 text-[10px] font-bold text-pink-300 transition';
  }
  if (btnRemoveBg) {
    btnRemoveBg.classList.toggle('hidden', !graph.customBgUrl);
  }

  const isMinigame = boardCaptureState.activeSlot === 'minigame';
  const { player, ev } = isMinigame ? { player: null, ev: null } : _getActiveBoardPlayerAndEvent();

  // Compute positions up to the active player (and show active player on dest_node_id if already chosen)
  const positions = recomputeBoardMapPositions(
    boardCaptureState.currentTurnIdx,
    isMinigame ? null : boardCaptureState.activeSlot
  );
  const preMoveStartId = player ? (positions[player.id] || graph.startNodeId) : null;
  if (player && ev && ev.turn_stages?.dest_node_id) {
    positions[player.id] = ev.turn_stages.dest_node_id;
  }

  const hasKey = (player && !isMinigame)
    ? _playerHasSkeletonKey(boardCaptureState.currentTurnIdx, boardCaptureState.activeSlot, player.id, ev)
    : false;

  const reachablePaths = (player && ev && ev.dice_roll > 0)
    ? computeReachablePaths(graph, preMoveStartId, ev.dice_roll, boardCaptureState.starNodeId, hasKey)
    : [];

  svgWrap.innerHTML = renderInteractiveBoardMapSvg(graph, {
    playerPositions: positions,
    players: boardCaptureState.players,
    playerMetrics: boardCaptureState.playerMetrics,
    activePlayerId: player ? player.id : null,
    starNodeId: boardCaptureState.starNodeId,
    reachablePaths,
    selectedPathDestId: ev?.turn_stages?.dest_node_id || null,
    moveMode: boardMapMoveMode,
    hasSkeletonKey: hasKey,
  });

  // Render contextual instructions / junction path selector / detected passing events bar
  const parts = [];
  if (boardMapMoveMode === 'edit_nodes') {
    parts.push(`
      <div class="px-2.5 py-1.5 rounded-xl bg-pink-500/15 border border-pink-400/50 text-xs text-pink-100 flex flex-wrap items-center justify-between gap-2">
        <span>🛠️ <strong>Modo Ajustar Casillas:</strong> arrastra cualquier círculo para alinearlo con tu mapa real.</span>
        <div class="flex items-center gap-1.5">
          <button type="button" onclick="resetCalibratedBoardNodes()" class="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-bold text-slate-300">↺ Restablecer</button>
          <button type="button" onclick="saveCalibratedBoardNodes()" class="px-2.5 py-1 rounded-lg bg-pink-600 hover:bg-pink-500 text-white text-[11px] font-black shadow">💾 Guardar Posiciones</button>
        </div>
      </div>
    `);
  } else if (boardMapMoveMode === 'move_star') {
    parts.push(`<div class="px-2.5 py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/50 text-xs text-amber-200 font-bold">⭐ Modo Mover Estrella: haz clic en cualquier casilla del mapa para ubicar la nueva Estrella.</div>`);
  } else if (boardMapMoveMode === 'move_player') {
    parts.push(`<div class="px-2.5 py-1.5 rounded-xl bg-indigo-500/20 border border-indigo-400/50 text-xs text-indigo-200 font-bold">📍 Modo Mover Ficha: haz clic en cualquier casilla del mapa para colocar a ${player ? (player.nickname || player.name) : 'el jugador'}.</div>`);
  } else if (reachablePaths.length > 1) {
    const passLabels = { shop: '🛍️ Tienda', bank: '🏦 Banco', boo: '👻 Boo', star: '⭐ Estrella' };
    const pathChips = reachablePaths.map((rp, idx) => {
      const sp = BOARD_SPACE_MAP[rp.destNode?.type] || BOARD_SPACE_TYPES[0];
      const sel = ev?.turn_stages?.dest_node_id === rp.destNodeId;
      const passStr = rp.passedEvents.length > 0 ? ` · pasa: ${rp.passedEvents.map(pe => passLabels[pe] || pe).join(', ')}` : '';
      const keyStr = rp.usedKey ? ' · 🔑 Puerta' : '';
      return `<button type="button" onclick="selectBoardReachablePath('${rp.destNodeId}')" class="px-2.5 py-1 rounded-xl border text-[11px] font-bold transition ${sel ? 'bg-amber-500/25 text-amber-100 border-amber-400 shadow' : 'bg-slate-900 text-slate-200 border-emerald-500/40 hover:border-amber-400'}">Ruta ${idx + 1}: ${sp.emoji} ${sp.label}${keyStr}${passStr}</button>`;
    }).join('');
    parts.push(`<div class="space-y-1"><div class="text-[10px] font-bold uppercase text-emerald-300 om-mono">🔀 Bifurcación detectada (elige qué camino tomó):</div><div class="flex flex-wrap gap-1.5">${pathChips}</div></div>`);
  }

  // Detected passing events on the chosen/unique path
  const detectedPass = ev?.turn_stages?.detected_pass_events || [];
  if (detectedPass.length > 0 && !isMinigame) {
    const passBtns = detectedPass.map(pe => {
      if (pe === 'star') return `<button type="button" onclick="applyDetectedPassingEvent('star')" class="px-2.5 py-1 rounded-xl bg-yellow-500/20 hover:bg-yellow-500/35 border border-yellow-400 text-yellow-200 text-[11px] font-black transition">⭐ Pasó por Estrella · Comprar (-20🪙, +1⭐)</button>`;
      if (pe === 'shop') return `<button type="button" onclick="applyDetectedPassingEvent('shop')" class="px-2.5 py-1 rounded-xl bg-pink-500/20 hover:bg-pink-500/35 border border-pink-400 text-pink-200 text-[11px] font-black transition">🛍️ Pasó por Tienda · Abrir Tienda</button>`;
      if (pe === 'bank') return `<button type="button" onclick="applyDetectedPassingEvent('bank')" class="px-2.5 py-1 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400 text-amber-200 text-[11px] font-black transition">🏦 Pasó por Banco · Pagar (-3🪙)</button>`;
      if (pe === 'boo') return `<button type="button" onclick="applyDetectedPassingEvent('boo')" class="px-2.5 py-1 rounded-xl bg-purple-500/20 hover:bg-purple-500/35 border border-purple-400 text-purple-200 text-[11px] font-black transition">👻 Pasó por Boo · Robar</button>`;
      return '';
    }).join('');
    parts.push(`<div class="flex flex-wrap items-center gap-1.5"><span class="text-[10px] font-bold uppercase text-sky-300 om-mono">✨ Detectado en su camino:</span>${passBtns}</div>`);
  }

  pathsBar.innerHTML = parts.join('');
}

// =============================================================================
// REAL BOARD BACKGROUND UPLOAD & NODE CALIBRATION DRAGGER
// =============================================================================
function triggerBoardMapBgUpload() {
  const inp = document.getElementById('board-map-bg-input');
  if (inp) {
    inp.value = '';
    inp.click();
  }
}

async function handleBoardMapBgFileChange(inputEl) {
  if (!boardCaptureState || !boardCaptureState.boardGraph) return;
  const file = inputEl?.files?.[0];
  if (!file) return;

  const boardId = boardCaptureState.boardGraph.id;
  const fd = new FormData();
  fd.append('file', file);

  try {
    const res = await fetch(getApiUrl(`/api/games/board-maps/${encodeURIComponent(boardId)}/background`), {
      method: 'POST',
      body: fd,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      showToast(err.detail || 'Error al subir imagen del mapa', 'error');
      return;
    }
    const data = await res.json();
    if (!CUSTOM_BOARD_MAPS_META[boardId]) CUSTOM_BOARD_MAPS_META[boardId] = {};
    CUSTOM_BOARD_MAPS_META[boardId].background_url = data.background_url;
    boardCaptureState.boardGraph.customBgUrl = data.background_url;
    showToast('🖼️ Fondo real del tablero guardado. Usa "🛠️ Ajustar Casillas" si deseas alinear nodos.', 'success');
    renderBoardSmartMap();
  } catch (err) {
    showToast('Error de conexión al subir imagen', 'error');
  }
}

async function removeBoardMapBg() {
  if (!boardCaptureState || !boardCaptureState.boardGraph) return;
  const boardId = boardCaptureState.boardGraph.id;
  try {
    const res = await fetch(getApiUrl(`/api/games/board-maps/${encodeURIComponent(boardId)}/background`), {
      method: 'DELETE',
    });
    if (res.ok) {
      if (CUSTOM_BOARD_MAPS_META[boardId]) delete CUSTOM_BOARD_MAPS_META[boardId].background_url;
      boardCaptureState.boardGraph.customBgUrl = null;
      showToast('Mapa restaurado a terreno SVG', 'success');
      renderBoardSmartMap();
    }
  } catch (err) {
    showToast('Error al quitar imagen de fondo', 'error');
  }
}

let _draggingBoardNodeId = null;

function _clientToSvgCoords(svgEl, clientX, clientY) {
  const rect = svgEl.getBoundingClientRect();
  const vb = svgEl.viewBox.baseVal;
  const x = ((clientX - rect.left) / rect.width) * vb.width;
  const y = ((clientY - rect.top) / rect.height) * vb.height;
  return {
    x: Math.round(Math.max(18, Math.min(vb.width - 18, x))),
    y: Math.round(Math.max(18, Math.min(vb.height - 18, y))),
  };
}

function onBoardNodeDragStart(evt, nodeId) {
  if (boardMapMoveMode !== 'edit_nodes' || !boardCaptureState?.boardGraph) return;
  evt.preventDefault();
  _draggingBoardNodeId = nodeId;

  const onMove = (e) => {
    if (!_draggingBoardNodeId) return;
    const svg = document.getElementById('board-interactive-svg');
    if (!svg) return;
    const pt = e.touches ? e.touches[0] : e;
    const coords = _clientToSvgCoords(svg, pt.clientX, pt.clientY);
    const node = boardCaptureState.boardGraph.nodes.find(n => n.id === _draggingBoardNodeId);
    if (node) {
      node.x = coords.x;
      node.y = coords.y;
      renderBoardSmartMap();
    }
  };

  const onUp = () => {
    _draggingBoardNodeId = null;
    window.removeEventListener('mousemove', onMove);
    window.removeEventListener('mouseup', onUp);
    window.removeEventListener('touchmove', onMove);
    window.removeEventListener('touchend', onUp);
  };

  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
  window.addEventListener('touchmove', onMove, { passive: false });
  window.addEventListener('touchend', onUp);
}

async function saveCalibratedBoardNodes() {
  if (!boardCaptureState?.boardGraph) return;
  const graph = boardCaptureState.boardGraph;
  const nodesMap = {};
  graph.nodes.forEach(n => { nodesMap[n.id] = { x: n.x, y: n.y }; });

  try {
    const res = await fetch(getApiUrl(`/api/games/board-maps/${encodeURIComponent(graph.id)}/nodes`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nodes: nodesMap }),
    });
    if (res.ok) {
      if (!CUSTOM_BOARD_MAPS_META[graph.id]) CUSTOM_BOARD_MAPS_META[graph.id] = {};
      CUSTOM_BOARD_MAPS_META[graph.id].nodes = nodesMap;
      boardMapMoveMode = null;
      showToast('💾 Posiciones de casillas guardadas', 'success');
      renderBoardSmartMap();
    } else {
      showToast('Error al guardar posiciones', 'error');
    }
  } catch (err) {
    showToast('Error de conexión al guardar posiciones', 'error');
  }
}

async function resetCalibratedBoardNodes() {
  if (!boardCaptureState?.boardGraph) return;
  const boardId = boardCaptureState.boardGraph.id;
  try {
    await fetch(getApiUrl(`/api/games/board-maps/${encodeURIComponent(boardId)}/nodes`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nodes: {} }),
    });
    if (CUSTOM_BOARD_MAPS_META[boardId]) delete CUSTOM_BOARD_MAPS_META[boardId].nodes;
    boardCaptureState.boardGraph = getBoardGraph(boardCaptureState.boardGraph.name);
    showToast('↺ Casillas restablecidas al diseño original', 'success');
    renderBoardSmartMap();
  } catch (err) {
    showToast('Error al restablecer casillas', 'error');
  }
}

// -----------------------------------------------------------------------------
// QUICK BOARD HIGHLIGHT EVENTS (STEALS, BOWSER, CHANCE TIME) FOR FINAL SCOREBOARD
// -----------------------------------------------------------------------------
let matchBoardEventsDraft = [];

const BOARD_HIGHLIGHT_EVENT_META = {
  steal_star: { emoji: '👻', label: 'Robo de Estrella', cls: 'bg-purple-500/15 border-purple-500/35 text-purple-200', hasTarget: true, unit: 'stars' },
  steal_coins: { emoji: '🪙', label: 'Robo de Monedas', cls: 'bg-amber-500/15 border-amber-500/35 text-amber-200', hasTarget: true, unit: 'coins' },
  bowser: { emoji: '🐢', label: 'Bowser', cls: 'bg-rose-500/15 border-rose-500/35 text-rose-200', hasTarget: false, unit: 'stars' },
  chance_time: { emoji: '⏰', label: 'Chance Time', cls: 'bg-sky-500/15 border-sky-500/35 text-sky-200', hasTarget: true, optionalTarget: true, unit: 'stars' },
  loss_star: { emoji: '💀', label: 'Otra Pérdida', cls: 'bg-slate-800 border-slate-600 text-slate-200', hasTarget: false, unit: 'stars' },
};

function initMatchBoardEventsDraft(events = []) {
  matchBoardEventsDraft = Array.isArray(events)
    ? events.map(ev => ({
        event_type: ev.event_type || 'steal_star',
        player_id: Number(ev.player_id) || 0,
        target_player_id: ev.target_player_id != null ? Number(ev.target_player_id) : null,
        stars: parseInt(ev.stars ?? 0, 10) || 0,
        coins: parseInt(ev.coins ?? 0, 10) || 0,
        notes: ev.notes || '',
      }))
    : [];
  renderMatchBoardEventsConfig();
}

function addMatchBoardEvent(eventType) {
  if (!currentRecordingSession) return;
  const selectedIds = Array.from(currentSelectedPlayerIds || []);
  const firstId = selectedIds[0] || (currentRecordingSession.players[0]?.id ?? 0);
  const secondId = selectedIds.length > 1 ? selectedIds[1] : (currentRecordingSession.players[1]?.id ?? null);
  const meta = BOARD_HIGHLIGHT_EVENT_META[eventType] || BOARD_HIGHLIGHT_EVENT_META.steal_star;

  matchBoardEventsDraft.push({
    event_type: eventType,
    player_id: firstId,
    target_player_id: meta.hasTarget && !meta.optionalTarget ? secondId : null,
    stars: meta.unit === 'stars' ? 1 : 0,
    coins: meta.unit === 'coins' ? 10 : 0,
    notes: '',
  });
  renderMatchBoardEventsConfig();
}

function removeMatchBoardEvent(idx) {
  matchBoardEventsDraft.splice(idx, 1);
  renderMatchBoardEventsConfig();
}

function updateMatchBoardEvent(idx, field, value) {
  const ev = matchBoardEventsDraft[idx];
  if (!ev) return;
  if (field === 'player_id') {
    ev.player_id = parseInt(value, 10) || 0;
  } else if (field === 'target_player_id') {
    ev.target_player_id = value === '' ? null : (parseInt(value, 10) || null);
  } else if (field === 'stars' || field === 'coins') {
    ev[field] = Math.max(0, parseInt(value, 10) || 0);
  } else {
    ev[field] = value;
  }
}

function collectMatchBoardEvents() {
  return matchBoardEventsDraft
    .filter(ev => ev.player_id > 0)
    .map(ev => ({
      event_type: ev.event_type,
      player_id: ev.player_id,
      target_player_id: ev.target_player_id || null,
      stars: ev.stars || 0,
      coins: ev.coins || 0,
      notes: (ev.notes || '').trim(),
    }));
}

function renderMatchBoardEventsConfig() {
  const section = document.getElementById('match-board-events-section');
  const listEl = document.getElementById('match-board-events-list');
  if (!section || !listEl) return;

  const isBoard = typeof isBoardTurnGame === 'function' && isBoardTurnGame(currentMatchGame);
  if (!isBoard || !currentRecordingSession) {
    section.classList.add('hidden');
    return;
  }
  section.classList.remove('hidden');

  if (matchBoardEventsDraft.length === 0) {
    listEl.innerHTML = `<div class="text-[11px] text-slate-500 italic py-1">Sin eventos agregados. Usa los botones de arriba si hubo robos, Bowser o Chance Time.</div>`;
    return;
  }

  const players = currentRecordingSession.players.filter(p => currentSelectedPlayerIds.has(p.id));
  const pool = players.length > 0 ? players : currentRecordingSession.players;
  const playerOpts = (selectedId, includeNone = false, noneLabel = '— Banco / Nadie —') => {
    const noneOpt = includeNone ? `<option value="" ${selectedId == null ? 'selected' : ''}>${noneLabel}</option>` : '';
    return noneOpt + pool.map(p => `<option value="${p.id}" ${Number(selectedId) === p.id ? 'selected' : ''}>${p.nickname || p.name}</option>`).join('');
  };

  listEl.innerHTML = matchBoardEventsDraft.map((ev, idx) => {
    const meta = BOARD_HIGHLIGHT_EVENT_META[ev.event_type] || BOARD_HIGHLIGHT_EVENT_META.steal_star;
    const isCoins = meta.unit === 'coins';
    const qtyField = isCoins ? 'coins' : 'stars';
    const qtyVal = isCoins ? ev.coins : ev.stars;
    const qtyLabel = isCoins ? '🪙' : '⭐';

    let relationHtml = '';
    if (ev.event_type === 'steal_star' || ev.event_type === 'steal_coins') {
      relationHtml = `
        <select onchange="updateMatchBoardEvent(${idx}, 'player_id', this.value)" class="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white font-semibold">
          ${playerOpts(ev.player_id)}
        </select>
        <span class="text-[11px] text-slate-400">robó a</span>
        <select onchange="updateMatchBoardEvent(${idx}, 'target_player_id', this.value)" class="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white font-semibold">
          ${playerOpts(ev.target_player_id, false)}
        </select>
      `;
    } else if (ev.event_type === 'chance_time') {
      relationHtml = `
        <select onchange="updateMatchBoardEvent(${idx}, 'player_id', this.value)" class="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white font-semibold">
          ${playerOpts(ev.player_id)}
        </select>
        <span class="text-[11px] text-slate-400">perdió / dio a</span>
        <select onchange="updateMatchBoardEvent(${idx}, 'target_player_id', this.value)" class="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white font-semibold">
          ${playerOpts(ev.target_player_id, true)}
        </select>
      `;
    } else {
      relationHtml = `
        <select onchange="updateMatchBoardEvent(${idx}, 'player_id', this.value)" class="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white font-semibold">
          ${playerOpts(ev.player_id)}
        </select>
        <span class="text-[11px] text-slate-400">perdió</span>
      `;
    }

    return `
      <div class="flex flex-wrap items-center gap-1.5 p-2 rounded-xl bg-slate-950/75 border border-slate-800">
        <span class="px-2 py-0.5 rounded-lg border text-[10px] font-bold ${meta.cls}">${meta.emoji} ${meta.label}</span>
        ${relationHtml}
        <div class="flex items-center gap-1">
          <input type="number" min="0" max="999" value="${qtyVal}" oninput="updateMatchBoardEvent(${idx}, '${qtyField}', this.value)" class="w-14 text-center bg-slate-900 border border-slate-700 rounded-lg px-1.5 py-1 text-xs text-amber-300 font-bold">
          <span class="text-xs">${qtyLabel}</span>
        </div>
        <input type="text" value="${(ev.notes || '').replace(/"/g, '&quot;')}" oninput="updateMatchBoardEvent(${idx}, 'notes', this.value)" placeholder="Nota (opcional)" class="flex-1 min-w-[110px] bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-slate-200">
        <button type="button" onclick="removeMatchBoardEvent(${idx})" class="p-1 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-950/40 text-xs transition" title="Quitar evento">✕</button>
      </div>
    `;
  }).join('');
}

function formatBoardEventBadgeHtml(ev, playersById = {}) {
  const meta = BOARD_HIGHLIGHT_EVENT_META[ev.event_type] || { emoji: '⚡', label: ev.event_type, cls: 'bg-slate-800 border-slate-700 text-slate-200', unit: 'stars' };
  const p = playersById[ev.player_id] || { nickname: `#${ev.player_id}`, color_hex: '#6366f1' };
  const t = ev.target_player_id ? (playersById[ev.target_player_id] || { nickname: `#${ev.target_player_id}`, color_hex: '#6366f1' }) : null;
  const qtyText = meta.unit === 'coins'
    ? (ev.coins ? `${ev.coins}🪙` : '')
    : (ev.stars ? `${ev.stars}⭐` : '');
  const noteText = ev.notes ? ` <span class="text-slate-400 italic">(${ev.notes})</span>` : '';

  let desc = '';
  if (ev.event_type === 'steal_star' || ev.event_type === 'steal_coins') {
    desc = `<strong style="color:${p.color_hex}">${p.nickname}</strong> robó ${qtyText} a <strong style="color:${t ? t.color_hex : '#cbd5e1'}">${t ? t.nickname : '—'}</strong>`;
  } else if (ev.event_type === 'chance_time' && t) {
    desc = `<strong style="color:${p.color_hex}">${p.nickname}</strong> → ${qtyText} a <strong style="color:${t.color_hex}">${t.nickname}</strong>`;
  } else {
    desc = `<strong style="color:${p.color_hex}">${p.nickname}</strong> perdió ${qtyText} (${meta.label})`;
  }

  return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10px] ${meta.cls}">${meta.emoji} ${desc}${noteText}</span>`;
}

function startBoardFinalCapture() {
  if (!currentRecordingSession || !currentMatchGame) return;
  if (!currentSelectedPlayerIds || currentSelectedPlayerIds.size === 0) {
    showToast('Selecciona al menos un jugador participante antes de continuar', 'error');
    return;
  }

  const matchType = document.getElementById('match-type-select')?.value || 'Partida Regular';
  const boardRule = document.querySelector('[name="rule_tablero"]')?.value || '';
  const turnsRule = document.querySelector('[name="rule_turnos"]')?.value || '';
  const summaryParts = [boardRule, turnsRule ? `${turnsRule}` : '', matchType].filter(Boolean);
  const summaryEl = document.getElementById('board-final-rules-summary');
  if (summaryEl) summaryEl.textContent = summaryParts.join(' · ');

  const notesConfig = document.getElementById('match-notes')?.value || '';
  const notesFinalEl = document.getElementById('board-final-notes');
  if (notesFinalEl) notesFinalEl.value = notesConfig;

  const saveBtn = document.getElementById('btn-save-board-final');
  if (saveBtn) {
    saveBtn.innerHTML = currentEditingMatchId
      ? '<span>💾</span> Actualizar Marcador Final'
      : '<span>💾</span> Guardar Marcador Final';
  }

  const draft = window._boardFinalDraftScores || {};
  const selectedPlayers = currentRecordingSession.players.filter(p => currentSelectedPlayerIds.has(p.id));
  const tbody = document.getElementById('board-final-scores-body');
  if (tbody) {
    tbody.innerHTML = selectedPlayers.map((p, idx) => {
      const charName = document.querySelector(`[name="metric_${p.id}"]`)?.value || '';
      const starsVal = draft[p.id]?.stars ?? 0;
      const coinsVal = draft[p.id]?.coins ?? 0;
      const portrait = getBoardCharacterPortraitHtml(charName, 'w-8 h-8', p.color_hex);

      return `
        <tr class="hover:bg-slate-800/20">
          <td class="py-2.5 px-3">
            <div class="flex items-center gap-2">
              ${portrait}
              <div class="min-w-0">
                <div class="font-bold text-white text-xs sm:text-sm truncate">${p.nickname || p.name}</div>
                <div class="text-[10px] text-indigo-300 truncate">${charName || 'Sin personaje'}</div>
              </div>
            </div>
          </td>
          <td class="py-2.5 px-2">
            <input type="number" name="bf_rank_${p.id}" value="${idx + 1}" readonly class="w-full text-center bg-slate-900/90 border border-indigo-500/30 rounded-lg px-2 py-1 text-xs text-indigo-300 font-black cursor-default select-none focus:outline-none">
          </td>
          <td class="py-2.5 px-2">
            <input type="number" name="bf_stars_${p.id}" value="${starsVal}" min="0" step="1" oninput="autoRankBoardFinalStep()" class="w-full text-center bg-slate-900 border border-slate-700 focus:border-amber-500 rounded-lg px-2 py-1 text-xs text-yellow-300 font-black">
          </td>
          <td class="py-2.5 px-2">
            <input type="number" name="bf_coins_${p.id}" value="${coinsVal}" min="0" step="1" oninput="autoRankBoardFinalStep()" class="w-full text-center bg-slate-900 border border-slate-700 focus:border-amber-500 rounded-lg px-2 py-1 text-xs text-amber-200 font-bold">
          </td>
        </tr>
      `;
    }).join('');
  }

  autoRankBoardFinalStep();
  renderMatchBoardEventsConfig();
  showMatchModalStep('board_final');
}

function autoRankBoardFinalStep() {
  if (!currentSelectedPlayerIds) return;
  if (!window._boardFinalDraftScores) window._boardFinalDraftScores = {};

  const list = [];
  currentSelectedPlayerIds.forEach(pid => {
    const starsInp = document.querySelector(`[name="bf_stars_${pid}"]`);
    const coinsInp = document.querySelector(`[name="bf_coins_${pid}"]`);
    const stars = starsInp ? (parseInt(starsInp.value, 10) || 0) : 0;
    const coins = coinsInp ? (parseInt(coinsInp.value, 10) || 0) : 0;
    window._boardFinalDraftScores[pid] = { stars, coins };
    list.push({ pid, stars, coins });
  });

  list.sort((a, b) => (b.stars - a.stars) || (b.coins - a.coins));
  list.forEach((item, idx) => {
    const rankInp = document.querySelector(`[name="bf_rank_${item.pid}"]`);
    if (rankInp) rankInp.value = idx + 1;
  });
}

async function saveBoardFinalMatch() {
  if (!currentRecordingSession) return;
  const match_type = document.getElementById('match-type-select')?.value || 'Partida Regular';
  const is_practice = document.getElementById('match-is-practice')?.checked || false;
  const notes = document.getElementById('board-final-notes')?.value ?? (document.getElementById('match-notes')?.value || '');

  const rule_values = {};
  document.querySelectorAll('[name^="rule_"]').forEach(inp => {
    rule_values[inp.name.replace('rule_', '')] = inp.value;
  });

  const scores = [];
  currentSelectedPlayerIds.forEach(pid => {
    const starsInp = document.querySelector(`[name="bf_stars_${pid}"]`);
    const coinsInp = document.querySelector(`[name="bf_coins_${pid}"]`);
    const metricInp = document.querySelector(`[name="metric_${pid}"]`);
    const stars = starsInp ? (parseInt(starsInp.value, 10) || 0) : 0;
    const coins = coinsInp ? (parseInt(coinsInp.value, 10) || 0) : 0;
    const metrics = { stars, coins };
    if (metricInp && metricInp.value) metrics.character = metricInp.value;
    scores.push({ player_id: pid, score: stars, rank_position: 1, metrics });
  });

  scores.sort((a, b) => (b.metrics.stars - a.metrics.stars) || (b.metrics.coins - a.metrics.coins));
  scores.forEach((sc, idx) => { sc.rank_position = idx + 1; });

  const saveBtn = document.getElementById('btn-save-board-final');
  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.textContent = 'Guardando...';
  }

  try {
    const wasEditing = Boolean(currentEditingMatchId);
    const url = wasEditing
      ? `/api/sessions/matches/${currentEditingMatchId}`
      : `/api/sessions/${currentRecordingSession.id}/matches`;
    const method = wasEditing ? 'PUT' : 'POST';

    const res = await fetch(getApiUrl(url), {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        match_type,
        rule_values,
        is_practice,
        notes,
        scores,
        board_events: collectMatchBoardEvents(),
      }),
    });

    if (res.ok) {
      const updatedSession = await res.json();
      currentRecordingSession = updatedSession;
      renderSessionDetail(updatedSession);
      const savedMatch = wasEditing
        ? updatedSession.matches.find(m => m.id === currentEditingMatchId)
        : updatedSession.matches[updatedSession.matches.length - 1];
      currentEditingMatchId = null;

      if (wasEditing) {
        closeModal('modal-match');
        showToast('¡Marcador final actualizado!', 'success');
      } else {
        showToast(is_practice ? 'Partida de práctica registrada' : '¡Marcador final guardado!', 'success');
        showFinishedMatchStep(savedMatch, updatedSession);
      }
    } else {
      const err = await res.json().catch(() => ({}));
      showToast(err.detail || 'Error al guardar el marcador final', 'error');
    }
  } catch (err) {
    showToast('Error de conexión', 'error');
  } finally {
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.innerHTML = currentEditingMatchId
        ? '<span>💾</span> Actualizar Marcador Final'
        : '<span>💾</span> Guardar Marcador Final';
    }
  }
}


