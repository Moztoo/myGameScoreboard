// =============================================================================
// INTERACTIVE SMART BOARD MAPS (REAL BOARD TOPOLOGIES + SVG TERRAIN + CUSTOM BG)
// Mario Party Superstars (5 boards) & Super Mario Party Jamboree (7 boards)
// =============================================================================

const BOARD_NODE_COLORS = {
  start: { fill: '#f8fafc', stroke: '#94a3b8', text: '🏁', label: 'Inicio' },
  blue: { fill: '#0284c7', stroke: '#38bdf8', text: '', label: 'Azul (+3🪙)' },
  red: { fill: '#e11d48', stroke: '#fb7185', text: '', label: 'Roja (-3🪙)' },
  lucky: { fill: '#10b981', stroke: '#6ee7b7', text: '🍀', label: 'Suerte' },
  unlucky: { fill: '#7c3aed', stroke: '#c4b5fd', text: '!', label: 'Mala Suerte' },
  event: { fill: '#0d9488', stroke: '#5eead4', text: '?', label: 'Evento ?' },
  item: { fill: '#4f46e5', stroke: '#a5b4fc', text: '🎒', label: 'Objeto' },
  vs: { fill: '#ea580c', stroke: '#fdba74', text: '⚔', label: 'VS' },
  bowser: { fill: '#991b1b', stroke: '#f87171', text: '🐢', label: 'Bowser' },
  bank: { fill: '#d97706', stroke: '#fcd34d', text: '🏦', label: 'Banco' },
  chance_time: { fill: '#ca8a04', stroke: '#fde047', text: '🎰', label: 'Chance Time' },
};

const DEFAULT_SPACE_PATTERN = [
  'blue', 'blue', 'red', 'lucky', 'blue', 'event', 'item',
  'blue', 'unlucky', 'blue', 'vs', 'blue', 'red', 'bowser', 'lucky', 'blue',
];

// Cache of custom backgrounds & calibrated node positions fetched from /api/games/board-maps/custom
let CUSTOM_BOARD_MAPS_META = {};

async function loadCustomBoardMapsMeta() {
  try {
    const res = await fetch(getApiUrl('/api/games/board-maps/custom'));
    if (res.ok) {
      CUSTOM_BOARD_MAPS_META = await res.json();
    }
  } catch (e) {
    // Non-blocking
  }
}

// Helper: interpolate `count` evenly spaced points along a polyline of waypoints
function _samplePolyline(waypoints, count, closed = false) {
  const pts = closed ? [...waypoints, waypoints[0]] : [...waypoints];
  const segLens = [];
  let totalLen = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const dx = pts[i + 1][0] - pts[i][0];
    const dy = pts[i + 1][1] - pts[i][1];
    const len = Math.hypot(dx, dy);
    segLens.push(len);
    totalLen += len;
  }
  const out = [];
  const denom = closed ? count : Math.max(1, count - 1);
  for (let k = 0; k < count; k++) {
    const targetDist = (k / denom) * totalLen;
    let acc = 0;
    let placed = false;
    for (let i = 0; i < segLens.length; i++) {
      const sl = segLens[i];
      if (acc + sl >= targetDist || i === segLens.length - 1) {
        const t = sl > 0 ? Math.max(0, Math.min(1, (targetDist - acc) / sl)) : 0;
        const x = Math.round(pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t);
        const y = Math.round(pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t);
        out.push([x, y]);
        placed = true;
        break;
      }
      acc += sl;
    }
    if (!placed) out.push([pts[0][0], pts[0][1]]);
  }
  return out;
}

/**
 * Build a board graph from real board shape waypoints & branches.
 * - `mainWaypoints`: array of [x, y] defining the real outer/main loop shape
 * - `mainCount`: number of spaces along the main loop
 * - `branches`: [{ fromIdx, toIdx, waypoints: [[x,y], ...], count, overrides: { idx: {type, pass, isStarSpot} } }]
 */
function _buildShapedBoard(cfg) {
  const {
    id, name, themeBg, accent,
    decorSvg = '',
    mainWaypoints,
    mainCount = 32,
    pattern = DEFAULT_SPACE_PATTERN,
    starIndices = [6, 15, 24],
    shops = [],
    banks = [],
    boos = [],
    overrides = {},
    branches = [],
  } = cfg;

  const mainPts = _samplePolyline(mainWaypoints, mainCount, true);
  const nodes = mainPts.map(([x, y], i) => {
    const ov = overrides[i] || {};
    const type = ov.type || (i === 0 ? 'start' : pattern[i % pattern.length]);
    const pass = [...(ov.pass || [])];
    if (shops.includes(i) && !pass.includes('shop')) pass.push('shop');
    if (banks.includes(i) && !pass.includes('bank')) pass.push('bank');
    if (boos.includes(i) && !pass.includes('boo')) pass.push('boo');

    return {
      id: `n${i}`,
      x,
      y,
      type,
      next: [`n${(i + 1) % mainCount}`],
      pass,
      isStarSpot: Boolean(ov.isStarSpot || starIndices.includes(i)),
    };
  });

  branches.forEach((br, bIdx) => {
    const fromNode = nodes[br.fromIdx];
    const toNode = nodes[br.toIdx];
    if (!fromNode || !toNode || !br.waypoints || br.waypoints.length === 0) return;

    // Sample interior points between fromNode and toNode
    const fullPoly = [[fromNode.x, fromNode.y], ...br.waypoints, [toNode.x, toNode.y]];
    const totalPts = (br.count || br.waypoints.length) + 2;
    const sampled = _samplePolyline(fullPoly, totalPts, false).slice(1, -1);
    const prefix = `b${bIdx + 1}_`;

    sampled.forEach(([x, y], idx) => {
      const ov = (br.overrides && br.overrides[idx]) || {};
      const nid = `${prefix}${idx}`;
      const nextId = idx < sampled.length - 1 ? `${prefix}${idx + 1}` : toNode.id;
      nodes.push({
        id: nid,
        x,
        y,
        type: ov.type || pattern[(idx + bIdx * 3 + 2) % pattern.length],
        next: [nextId],
        pass: ov.pass || [],
        isStarSpot: Boolean(ov.isStarSpot),
        requiresKey: Boolean((idx === 0 && br.requiresKey) || ov.requiresKey),
        gateLabel: (idx === 0 && br.gateLabel) ? br.gateLabel : (ov.gateLabel || ''),
      });
    });

    if (sampled.length > 0) {
      fromNode.next.push(`${prefix}0`);
    } else {
      fromNode.next.push(toNode.id);
    }
  });

  return {
    id,
    name,
    themeBg,
    accent,
    decorSvg,
    width: 900,
    height: 500,
    startNodeId: 'n0',
    defaultStarNodeId: `n${starIndices[0] || 6}`,
    nodes,
  };
}

// =============================================================================
// ALL 12 MARIO PARTY BOARDS WITH REAL SHAPES & THEMATIC TERRAIN
// =============================================================================
const MARIO_PARTY_BOARD_GRAPHS = {
  // 1. ISLA TROPICAL DE YOSHI (2 islas separadas por mar + 2 puentes + atajo central)
  '🏝️ Isla Tropical de Yoshi': _buildShapedBoard({
    id: 'yoshi_island',
    name: '🏝️ Isla Tropical de Yoshi',
    themeBg: 'linear-gradient(135deg, #0369a1 0%, #0e7490 50%, #0f172a 100%)',
    accent: '#22d3ee',
    decorSvg: `
      <!-- Ocean waves -->
      <rect x="0" y="0" width="900" height="500" fill="#075985" opacity="0.55"/>
      <!-- Left Yoshi Island -->
      <path d="M 70,250 C 60,110 150,55 275,75 C 375,90 405,175 390,260 C 380,365 320,435 215,435 C 110,435 75,355 70,250 Z" fill="#15803d" stroke="#fde047" stroke-width="10" stroke-opacity="0.45"/>
      <ellipse cx="225" cy="250" rx="90" ry="70" fill="#166534" opacity="0.65"/>
      <!-- Right Melon/Toadette Island -->
      <path d="M 505,235 C 510,105 595,60 705,75 C 815,90 845,175 835,275 C 825,385 755,440 650,435 C 545,430 500,340 505,235 Z" fill="#15803d" stroke="#fde047" stroke-width="10" stroke-opacity="0.45"/>
      <ellipse cx="675" cy="250" rx="85" ry="70" fill="#166534" opacity="0.65"/>
      <!-- North & South Wooden Bridges -->
      <rect x="355" y="102" width="185" height="30" rx="6" fill="#92400e" stroke="#f59e0b" stroke-width="2"/>
      <rect x="355" y="365" width="185" height="30" rx="6" fill="#92400e" stroke="#f59e0b" stroke-width="2"/>
      <!-- Labels -->
      <text x="225" y="252" text-anchor="middle" font-size="14" font-weight="800" fill="#bbf7d0" opacity="0.75">ISLA YOSHI</text>
      <text x="675" y="252" text-anchor="middle" font-size="14" font-weight="800" fill="#bbf7d0" opacity="0.75">ISLA MELÓN</text>
      <text x="448" y="95" text-anchor="middle" font-size="11" font-weight="700" fill="#fde68a">Puente Norte</text>
      <text x="448" y="413" text-anchor="middle" font-size="11" font-weight="700" fill="#fde68a">Puente Sur</text>
    `,
    mainWaypoints: [
      [150, 395], [105, 320], [105, 180], [160, 100], [290, 95],
      [448, 117], [600, 95], [745, 110], [800, 195], [795, 330],
      [735, 405], [600, 400], [448, 380], [300, 405],
    ],
    mainCount: 30,
    starIndices: [6, 12, 20, 26],
    shops: [3, 18],
    banks: [9],
    boos: [24],
    branches: [
      {
        fromIdx: 5,
        toIdx: 24,
        waypoints: [[340, 185], [340, 290]],
        count: 3,
        overrides: { 1: { type: 'lucky', pass: ['bank'], isStarSpot: true } },
      },
      {
        fromIdx: 19,
        toIdx: 11,
        waypoints: [[560, 305], [560, 195]],
        count: 3,
        overrides: { 1: { type: 'item', pass: ['shop'] } },
      },
      {
        fromIdx: 2,
        toIdx: 10,
        requiresKey: true,
        gateLabel: 'Puerta Secreta',
        waypoints: [[210, 240], [275, 295]],
        count: 3,
        overrides: { 1: { type: 'event', pass: ['boo'] }, 2: { type: 'lucky' } },
      },
      {
        fromIdx: 14,
        toIdx: 22,
        waypoints: [[670, 240], [725, 295]],
        count: 3,
        overrides: { 1: { type: 'vs' } },
      },
    ],
  }),

  // 2. ESTACIÓN ESPACIAL (Octágono espacial + corredor central de rayos de Bowser)
  '🚀 Estación Espacial': _buildShapedBoard({
    id: 'space_land',
    name: '🚀 Estación Espacial',
    themeBg: 'radial-gradient(circle at 50% 50%, #1e1b4b 0%, #020617 85%)',
    accent: '#818cf8',
    decorSvg: `
      <!-- Outer Space Station Deck -->
      <polygon points="210,65 690,65 815,175 815,340 690,445 210,445 85,340 85,175" fill="#1e293b" fill-opacity="0.7" stroke="#6366f1" stroke-width="3"/>
      <!-- Central Bowser Beam Plaza -->
      <circle cx="450" cy="255" r="78" fill="#312e81" fill-opacity="0.85" stroke="#f87171" stroke-width="3" stroke-dasharray="6 4"/>
      <line x1="120" y1="255" x2="780" y2="255" stroke="#ef4444" stroke-width="14" opacity="0.18"/>
      <line x1="450" y1="75" x2="450" y2="435" stroke="#ef4444" stroke-width="14" opacity="0.18"/>
      <text x="450" y="252" text-anchor="middle" font-size="13" font-weight="900" fill="#fca5a5">RAYO BOWSER</text>
      <text x="450" y="268" text-anchor="middle" font-size="10" fill="#cbd5e1">Cruce Central</text>
    `,
    mainWaypoints: [
      [215, 430], [105, 345], [105, 165], [215, 80],
      [450, 75], [685, 80], [795, 165], [795, 345],
      [685, 430], [450, 435],
    ],
    mainCount: 32,
    starIndices: [5, 13, 21, 28],
    shops: [3, 20],
    banks: [11],
    boos: [26],
    branches: [
      {
        fromIdx: 6,
        toIdx: 22,
        waypoints: [[280, 200], [450, 255], [620, 310]],
        count: 4,
        overrides: { 1: { type: 'bowser', pass: ['bank'] }, 2: { type: 'lucky', isStarSpot: true } },
      },
      {
        fromIdx: 15,
        toIdx: 30,
        waypoints: [[620, 195], [450, 255], [280, 310]],
        count: 4,
        overrides: { 2: { type: 'item', pass: ['boo'] } },
      },
      {
        fromIdx: 3,
        toIdx: 12,
        requiresKey: true,
        gateLabel: 'Compuerta Espacial',
        waypoints: [[245, 145], [450, 145]],
        count: 3,
        overrides: { 1: { type: 'lucky', pass: ['shop'] } },
      },
      {
        fromIdx: 19,
        toIdx: 27,
        requiresKey: true,
        gateLabel: 'Compuerta Sur',
        waypoints: [[645, 365], [450, 365]],
        count: 3,
        overrides: { 1: { type: 'vs' } },
      },
    ],
  }),

  // 3. PASTELERÍA DE PEACH (Pastel redondo con puente de fresa arriba y bucle interior de crema)
  '🎂 Pastelería de Peach': _buildShapedBoard({
    id: 'peach_cake',
    name: '🎂 Pastelería de Peach',
    themeBg: 'radial-gradient(circle at 50% 50%, #831843 0%, #1e1b4b 85%)',
    accent: '#f472b6',
    decorSvg: `
      <!-- Giant Cake Base -->
      <circle cx="450" cy="265" r="185" fill="#9d174d" fill-opacity="0.55" stroke="#fbcfe8" stroke-width="8" stroke-opacity="0.5"/>
      <circle cx="450" cy="265" r="115" fill="#be185d" fill-opacity="0.45" stroke="#f9a8d4" stroke-width="3" stroke-dasharray="6 4"/>
      <!-- Top Strawberry / Bowser Bridge -->
      <path d="M 330,105 Q 450,28 570,105" fill="none" stroke="#f43f5e" stroke-width="26" stroke-linecap="round" opacity="0.35"/>
      <text x="450" y="55" text-anchor="middle" font-size="11" font-weight="800" fill="#fecdd3">🍓 Puente de Bowser</text>
      <text x="450" y="268" text-anchor="middle" font-size="14" font-weight="900" fill="#fbcfe8" opacity="0.75">🎂 PASTEL REAL</text>
    `,
    mainWaypoints: [
      [330, 425], [230, 360], [220, 235], [275, 130],
      [450, 75], [625, 130], [680, 235], [670, 360], [570, 425], [450, 445],
    ],
    mainCount: 28,
    starIndices: [7, 14, 21],
    shops: [4, 17],
    banks: [10],
    boos: [23],
    branches: [
      {
        fromIdx: 11,
        toIdx: 21,
        waypoints: [[560, 195], [450, 240], [340, 290]],
        count: 4,
        overrides: { 0: { type: 'bowser' }, 1: { type: 'event', pass: ['boo'] }, 2: { type: 'lucky', isStarSpot: true } },
      },
      {
        fromIdx: 4,
        toIdx: 15,
        requiresKey: true,
        gateLabel: 'Puerta de Glaseado',
        waypoints: [[335, 220], [450, 175], [565, 220]],
        count: 3,
        overrides: { 1: { type: 'item', pass: ['shop'] } },
      },
      {
        fromIdx: 18,
        toIdx: 2,
        waypoints: [[545, 340], [450, 355], [355, 340]],
        count: 3,
        overrides: { 1: { type: 'vs' } },
      },
    ],
  }),

  // 4. BOSQUE BOSCOSO (Senderos del bosque con bifurcaciones de Monty Mole arriba/abajo)
  '🌲 Bosque Boscoso': _buildShapedBoard({
    id: 'woody_woods',
    name: '🌲 Bosque Boscoso',
    themeBg: 'radial-gradient(circle at 50% 50%, #14532d 0%, #052e16 85%)',
    accent: '#4ade80',
    decorSvg: `
      <!-- Forest Clearing & Trails -->
      <rect x="80" y="60" width="740" height="380" rx="45" fill="#14532d" fill-opacity="0.55" stroke="#22c55e" stroke-width="3" stroke-opacity="0.4"/>
      <circle cx="450" cy="250" r="85" fill="#166534" stroke="#86efac" stroke-width="2" opacity="0.65"/>
      <text x="450" y="246" text-anchor="middle" font-size="13" font-weight="900" fill="#bbf7d0">🌳 ÁRBOL CENTRAL</text>
      <text x="450" y="263" text-anchor="middle" font-size="10" fill="#86efac">Bifurcación Monty</text>
    `,
    mainWaypoints: [
      [140, 400], [115, 250], [140, 95], [320, 80], [450, 115],
      [580, 80], [760, 95], [785, 250], [760, 400], [570, 415], [330, 415],
    ],
    mainCount: 30,
    starIndices: [5, 14, 23],
    shops: [3, 18],
    banks: [9],
    boos: [26],
    branches: [
      {
        fromIdx: 5,
        toIdx: 17,
        waypoints: [[285, 200], [450, 190], [615, 200]],
        count: 4,
        overrides: { 1: { type: 'lucky', pass: ['shop'], isStarSpot: true } },
      },
      {
        fromIdx: 19,
        toIdx: 28,
        waypoints: [[600, 315], [450, 325], [300, 315]],
        count: 3,
        overrides: { 1: { type: 'vs' }, 2: { type: 'bowser' } },
      },
      {
        fromIdx: 2,
        toIdx: 11,
        requiresKey: true,
        gateLabel: 'Puerta del Bosque',
        waypoints: [[245, 145], [360, 145]],
        count: 2,
        overrides: { 0: { type: 'event', pass: ['boo'] } },
      },
    ],
  }),

  // 5. TIERRA DEL TERROR (Mansión central, cementerio izq, torre Boo der)
  '👻 Tierra del Terror': _buildShapedBoard({
    id: 'horror_land',
    name: '👻 Tierra del Terror',
    themeBg: 'radial-gradient(circle at 50% 40%, #3b0764 0%, #020617 85%)',
    accent: '#c084fc',
    decorSvg: `
      <!-- Mansion & Graveyard Zones -->
      <rect x="345" y="42" width="210" height="72" rx="14" fill="#581c87" fill-opacity="0.65" stroke="#c084fc" stroke-width="2"/>
      <text x="450" y="83" text-anchor="middle" font-size="12" font-weight="900" fill="#e9d5ff">🏰 MANSIÓN EMBRUJADA</text>
      <rect x="85" y="160" width="160" height="190" rx="20" fill="#1e1b4b" fill-opacity="0.55" stroke="#818cf8" stroke-width="1.5" stroke-dasharray="5 3"/>
      <text x="165" y="258" text-anchor="middle" font-size="11" font-weight="700" fill="#c7d2fe" opacity="0.8">🪦 Cementerio</text>
      <rect x="655" y="160" width="160" height="190" rx="20" fill="#312e81" fill-opacity="0.55" stroke="#a855f7" stroke-width="1.5" stroke-dasharray="5 3"/>
      <text x="735" y="258" text-anchor="middle" font-size="11" font-weight="700" fill="#e9d5ff" opacity="0.8">👻 Gran Boo</text>
    `,
    mainWaypoints: [
      [255, 430], [115, 390], [105, 250], [125, 115],
      [310, 125], [450, 130], [590, 125], [775, 115],
      [795, 250], [785, 390], [645, 430], [450, 435],
    ],
    mainCount: 32,
    starIndices: [6, 15, 24, 29],
    shops: [4, 20],
    banks: [11],
    boos: [8, 26],
    branches: [
      {
        fromIdx: 8,
        toIdx: 24,
        waypoints: [[315, 225], [450, 255], [585, 285]],
        count: 4,
        overrides: { 0: { type: 'event', pass: ['boo'] }, 2: { type: 'chance_time', isStarSpot: true }, 3: { type: 'bowser' } },
      },
      {
        fromIdx: 3,
        toIdx: 13,
        requiresKey: true,
        gateLabel: 'Reja del Cementerio',
        waypoints: [[210, 210], [210, 310]],
        count: 3,
        overrides: { 1: { type: 'lucky', pass: ['boo'] } },
      },
      {
        fromIdx: 19,
        toIdx: 28,
        requiresKey: true,
        gateLabel: 'Puerta de la Mansión',
        waypoints: [[680, 210], [680, 315]],
        count: 3,
        overrides: { 1: { type: 'item', pass: ['shop'] } },
      },
    ],
  }),

  // 6. FIESTA EN EL ÁRBOL DE MEGA FLORUGA (Tronco central gigante + copa derecha e izquierda)
  '🌳 Fiesta en el Árbol de Mega Floruga': _buildShapedBoard({
    id: 'mega_wiggler',
    name: '🌳 Fiesta en el Árbol de Mega Floruga',
    themeBg: 'radial-gradient(circle at 50% 50%, #166534 0%, #052e16 85%)',
    accent: '#86efac',
    decorSvg: `
      <!-- Mega Wiggler Body in Center -->
      <ellipse cx="450" cy="250" rx="145" ry="62" fill="#ca8a04" fill-opacity="0.35" stroke="#facc15" stroke-width="3"/>
      <text x="450" y="246" text-anchor="middle" font-size="13" font-weight="900" fill="#fef08a">🐛 MEGA FLORUGA</text>
      <text x="450" y="262" text-anchor="middle" font-size="10" fill="#fde047">Atajo por el lomo</text>
      <circle cx="190" cy="250" r="105" fill="#15803d" opacity="0.3"/>
      <circle cx="710" cy="250" r="105" fill="#15803d" opacity="0.3"/>
    `,
    mainWaypoints: [
      [250, 420], [115, 360], [95, 240], [135, 115],
      [305, 85], [450, 120], [595, 85], [765, 115],
      [805, 240], [785, 360], [650, 420], [450, 395],
    ],
    mainCount: 30,
    starIndices: [5, 13, 21, 27],
    shops: [3, 17],
    banks: [9],
    boos: [24],
    branches: [
      {
        fromIdx: 6,
        toIdx: 20,
        waypoints: [[310, 245], [450, 245], [590, 245]],
        count: 4,
        overrides: { 1: { type: 'lucky', isStarSpot: true } },
      },
      {
        fromIdx: 3,
        toIdx: 11,
        requiresKey: true,
        gateLabel: 'Puerta del Tronco',
        waypoints: [[225, 195], [225, 295]],
        count: 3,
        overrides: { 1: { type: 'item', pass: ['shop'] } },
      },
      {
        fromIdx: 15,
        toIdx: 25,
        waypoints: [[670, 195], [670, 295]],
        count: 3,
        overrides: { 1: { type: 'event', pass: ['boo'] } },
      },
    ],
  }),

  // 7. LAGUNA GOOMBA (2 islas + puente de marea central)
  '🏝️ Laguna Goomba': _buildShapedBoard({
    id: 'goomba_lagoon',
    name: '🏝️ Laguna Goomba',
    themeBg: 'linear-gradient(135deg, #0284c7 0%, #0369a1 55%, #0f172a 100%)',
    accent: '#38bdf8',
    decorSvg: `
      <rect x="0" y="0" width="900" height="500" fill="#0369a1" opacity="0.45"/>
      <!-- Volcano Island Left -->
      <path d="M 85,255 C 85,115 190,65 315,90 C 395,110 410,195 395,295 C 385,390 295,435 195,425 C 110,415 85,345 85,255 Z" fill="#a16207" fill-opacity="0.45" stroke="#fde047" stroke-width="6" stroke-opacity="0.4"/>
      <!-- Lagoon Beach Island Right -->
      <path d="M 505,245 C 505,110 595,70 715,85 C 815,100 835,195 825,290 C 815,390 735,435 630,425 C 535,415 505,340 505,245 Z" fill="#15803d" fill-opacity="0.45" stroke="#fde047" stroke-width="6" stroke-opacity="0.4"/>
      <!-- Tide Bridge -->
      <rect x="370" y="232" width="160" height="34" rx="8" fill="#0ea5e9" fill-opacity="0.35" stroke="#7dd3fc" stroke-width="2" stroke-dasharray="5 3"/>
      <text x="450" y="253" text-anchor="middle" font-size="10" font-weight="800" fill="#e0f2fe">🌊 PUENTE DE MAREA</text>
    `,
    mainWaypoints: [
      [175, 405], [105, 325], [105, 175], [195, 95], [345, 105],
      [450, 90], [600, 95], [765, 120], [805, 240], [785, 365],
      [665, 415], [450, 405], [305, 415],
    ],
    mainCount: 32,
    starIndices: [6, 16, 25],
    shops: [4, 19],
    banks: [11],
    boos: [27],
    branches: [
      {
        fromIdx: 7,
        toIdx: 22,
        waypoints: [[350, 215], [450, 250], [555, 280]],
        count: 4,
        overrides: { 1: { type: 'vs', isStarSpot: true }, 2: { type: 'lucky', pass: ['shop'] } },
      },
      {
        fromIdx: 3,
        toIdx: 12,
        requiresKey: true,
        gateLabel: 'Cueva Secreta',
        waypoints: [[210, 235], [275, 175]],
        count: 3,
        overrides: { 1: { type: 'lucky', pass: ['boo'] } },
      },
      {
        fromIdx: 17,
        toIdx: 27,
        waypoints: [[685, 200], [685, 310]],
        count: 3,
        overrides: { 1: { type: 'item' } },
      },
    ],
  }),

  // 8. GALERÍAS ARCOÍRIS (Centro comercial de 3 plantas con escaleras eléctricas)
  '🛍️ Galerías Arcoíris': _buildShapedBoard({
    id: 'rainbow_galleria',
    name: '🛍️ Galerías Arcoíris',
    themeBg: 'linear-gradient(135deg, #4a044e 0%, #312e81 55%, #0f172a 100%)',
    accent: '#f0abfc',
    decorSvg: `
      <!-- 3 Shopping Mall Floors -->
      <rect x="95" y="65" width="710" height="105" rx="18" fill="#701a75" fill-opacity="0.45" stroke="#f0abfc" stroke-width="2"/>
      <rect x="95" y="195" width="710" height="105" rx="18" fill="#4c1d95" fill-opacity="0.45" stroke="#c084fc" stroke-width="2"/>
      <rect x="95" y="325" width="710" height="110" rx="18" fill="#1e3a8a" fill-opacity="0.45" stroke="#60a5fa" stroke-width="2"/>
      <text x="450" y="122" text-anchor="middle" font-size="11" font-weight="800" fill="#fae8ff" opacity="0.65">PLANTA 3 · BOUTIQUES</text>
      <text x="450" y="252" text-anchor="middle" font-size="11" font-weight="800" fill="#e9d5ff" opacity="0.65">PLANTA 2 · PLAZA CENTRAL</text>
      <text x="450" y="384" text-anchor="middle" font-size="11" font-weight="800" fill="#dbeafe" opacity="0.65">PLANTA 1 · ENTRADA</text>
    `,
    mainWaypoints: [
      [140, 415], [120, 250], [140, 90], [450, 85],
      [760, 90], [780, 250], [760, 415], [450, 415],
    ],
    mainCount: 32,
    starIndices: [5, 13, 21, 29],
    shops: [2, 10, 18, 26],
    banks: [14],
    boos: [23],
    branches: [
      {
        fromIdx: 8,
        toIdx: 24,
        waypoints: [[280, 245], [450, 245], [620, 245]],
        count: 4,
        overrides: { 0: { type: 'blue', pass: ['shop'] }, 1: { type: 'lucky', isStarSpot: true }, 3: { type: 'item', pass: ['shop'] } },
      },
      {
        fromIdx: 4,
        toIdx: 13,
        requiresKey: true,
        gateLabel: 'Acceso VIP',
        waypoints: [[250, 155], [450, 155]],
        count: 3,
        overrides: { 1: { type: 'lucky', pass: ['shop'] } },
      },
      {
        fromIdx: 19,
        toIdx: 29,
        waypoints: [[650, 340], [450, 340]],
        count: 3,
        overrides: { 1: { type: 'event', pass: ['boo'] } },
      },
    ],
  }),

  // 9. CIRCUITO DE DADOS (Autódromo real en forma de pista de F1 con recta y chicane)
  '🏎️ Circuito de Dados': _buildShapedBoard({
    id: 'roll_em_raceway',
    name: '🏎️ Circuito de Dados',
    themeBg: 'radial-gradient(circle at 50% 50%, #7c2d12 0%, #0f172a 85%)',
    accent: '#fb923c',
    decorSvg: `
      <!-- F1 Race Track Asphalt Silhouette -->
      <path d="M 180,400 L 720,400 Q 815,400 815,310 Q 815,245 735,235 L 630,225 Q 575,215 585,155 Q 600,90 500,85 L 220,85 Q 95,85 95,215 L 95,315 Q 95,400 180,400 Z" fill="none" stroke="#334155" stroke-width="46" stroke-linejoin="round" opacity="0.75"/>
      <path d="M 180,400 L 720,400 Q 815,400 815,310 Q 815,245 735,235 L 630,225 Q 575,215 585,155 Q 600,90 500,85 L 220,85 Q 95,85 95,215 L 95,315 Q 95,400 180,400 Z" fill="none" stroke="#fb923c" stroke-width="2" stroke-dasharray="10 8" opacity="0.6"/>
      <text x="450" y="438" text-anchor="middle" font-size="11" font-weight="900" fill="#fed7aa">🏁 RECTA DE META TURBO</text>
    `,
    mainWaypoints: [
      [210, 400], [115, 375], [95, 250], [110, 120],
      [250, 85], [480, 85], [585, 130], [595, 215],
      [745, 240], [810, 315], [745, 398], [460, 400],
    ],
    mainCount: 34,
    starIndices: [8, 17, 26],
    shops: [4, 21],
    banks: [12],
    boos: [29],
    branches: [
      {
        fromIdx: 12,
        toIdx: 25,
        waypoints: [[470, 215], [420, 275], [350, 325]],
        count: 4,
        overrides: { 0: { type: 'item', pass: ['shop'] }, 1: { type: 'vs', isStarSpot: true } },
      },
      {
        fromIdx: 5,
        toIdx: 18,
        requiresKey: true,
        gateLabel: 'Atajo Pits',
        waypoints: [[275, 185], [320, 285]],
        count: 3,
        overrides: { 1: { type: 'lucky' } },
      },
    ],
  }),

  // 10. TIERRAS DEL OESTE (Herradura del Oeste con vía del tren y calle central)
  '🤠 Tierras del Oeste': _buildShapedBoard({
    id: 'western_land',
    name: '🤠 Tierras del Oeste',
    themeBg: 'radial-gradient(circle at 50% 50%, #78350f 0%, #1c1917 85%)',
    accent: '#fbbf24',
    decorSvg: `
      <!-- Desert Canyon & Train Loop -->
      <rect x="75" y="65" width="750" height="370" rx="110" fill="none" stroke="#a16207" stroke-width="6" stroke-dasharray="12 6" opacity="0.45"/>
      <rect x="260" y="185" width="380" height="125" rx="22" fill="#451a03" fill-opacity="0.6" stroke="#f59e0b" stroke-width="2"/>
      <text x="450" y="242" text-anchor="middle" font-size="13" font-weight="900" fill="#fde68a">🤠 PUEBLO DEL OESTE</text>
      <text x="450" y="260" text-anchor="middle" font-size="10" fill="#fcd34d">🚂 Vía del Tren Steamer</text>
    `,
    mainWaypoints: [
      [240, 415], [105, 355], [95, 225], [140, 100],
      [330, 80], [570, 80], [760, 100], [805, 225],
      [795, 355], [660, 415], [450, 420],
    ],
    mainCount: 32,
    starIndices: [6, 15, 24],
    shops: [4, 19],
    banks: [10],
    boos: [27],
    branches: [
      {
        fromIdx: 5,
        toIdx: 20,
        waypoints: [[305, 210], [450, 210], [595, 210]],
        count: 4,
        overrides: { 1: { type: 'bank', isStarSpot: true } },
      },
      {
        fromIdx: 10,
        toIdx: 26,
        requiresKey: true,
        gateLabel: 'Puerta del Saloon',
        waypoints: [[305, 305], [450, 305], [595, 305]],
        count: 4,
        overrides: { 1: { type: 'event', pass: ['boo'] }, 2: { type: 'item', pass: ['shop'] } },
      },
    ],
  }),

  // 11. CASTILLO ARCOÍRIS DE MARIO (Ascenso hacia la torre superior del castillo)
  '🏰 Castillo Arcoíris de Mario': _buildShapedBoard({
    id: 'mario_rainbow_castle',
    name: '🏰 Castillo Arcoíris de Mario',
    themeBg: 'linear-gradient(180deg, #1d4ed8 0%, #312e81 55%, #0f172a 100%)',
    accent: '#60a5fa',
    decorSvg: `
      <!-- Castle Tower at Top -->
      <path d="M 330,135 L 330,65 L 375,65 L 375,40 L 525,40 L 525,65 L 570,65 L 570,135 Z" fill="#1e3a8a" stroke="#93c5fd" stroke-width="2.5" opacity="0.75"/>
      <text x="450" y="92" text-anchor="middle" font-size="12" font-weight="900" fill="#fef08a">🏰 TORRE DE LA ESTRELLA</text>
      <!-- Rainbow Clouds -->
      <ellipse cx="215" cy="285" rx="95" ry="45" fill="#e0f2fe" opacity="0.1"/>
      <ellipse cx="685" cy="285" rx="95" ry="45" fill="#e0f2fe" opacity="0.1"/>
    `,
    mainWaypoints: [
      [450, 435], [225, 405], [130, 300], [185, 175],
      [355, 125], [450, 115], [545, 125], [715, 175],
      [770, 300], [675, 405],
    ],
    mainCount: 28,
    starIndices: [14],
    shops: [4, 18],
    banks: [9],
    boos: [23],
    branches: [
      {
        fromIdx: 9,
        toIdx: 19,
        waypoints: [[355, 225], [450, 240], [545, 225]],
        count: 3,
        overrides: { 0: { type: 'bowser' }, 1: { type: 'lucky', isStarSpot: true } },
      },
      {
        fromIdx: 4,
        toIdx: 14,
        requiresKey: true,
        gateLabel: 'Puerta del Castillo',
        waypoints: [[260, 260], [345, 175]],
        count: 3,
        overrides: { 1: { type: 'item', pass: ['shop'] } },
      },
    ],
  }),

  // 12. FORTALEZA DEL REY BOWSER (Fortaleza volcánica simétrica con foso de lava y bóveda central)
  '🌋 Fortaleza del Rey Bowser': _buildShapedBoard({
    id: 'king_bowser_keep',
    name: '🌋 Fortaleza del Rey Bowser',
    themeBg: 'radial-gradient(circle at 50% 50%, #7f1d1d 0%, #090d16 85%)',
    accent: '#f87171',
    decorSvg: `
      <!-- Lava Moat & Fortress Walls -->
      <polygon points="150,75 750,75 820,250 750,425 150,425 80,250" fill="#450a0a" fill-opacity="0.5" stroke="#ef4444" stroke-width="4" stroke-opacity="0.6"/>
      <polygon points="340,175 560,175 595,250 560,325 340,325 305,250" fill="#991b1b" fill-opacity="0.45" stroke="#fca5a5" stroke-width="2"/>
      <text x="450" y="246" text-anchor="middle" font-size="13" font-weight="900" fill="#fecaca">🌋 BÓVEDA BOWSER</text>
      <text x="450" y="264" text-anchor="middle" font-size="10" fill="#fca5a5">Zona de Riesgo</text>
    `,
    mainWaypoints: [
      [180, 415], [95, 250], [180, 85], [450, 80],
      [720, 85], [805, 250], [720, 415], [450, 420],
    ],
    mainCount: 32,
    starIndices: [6, 15, 24],
    shops: [4, 20],
    banks: [11],
    boos: [27],
    pattern: ['blue', 'red', 'bowser', 'lucky', 'blue', 'event', 'item', 'unlucky', 'vs', 'bowser', 'blue', 'red'],
    branches: [
      {
        fromIdx: 8,
        toIdx: 24,
        waypoints: [[330, 250], [450, 250], [570, 250]],
        count: 4,
        overrides: { 0: { type: 'bowser' }, 1: { type: 'chance_time', isStarSpot: true }, 3: { type: 'bowser' } },
      },
      {
        fromIdx: 4,
        toIdx: 14,
        requiresKey: true,
        gateLabel: 'Puerta de Lava',
        waypoints: [[265, 155], [450, 155]],
        count: 3,
        overrides: { 1: { type: 'item', pass: ['shop'] } },
      },
      {
        fromIdx: 20,
        toIdx: 29,
        waypoints: [[635, 345], [450, 345]],
        count: 3,
        overrides: { 1: { type: 'vs', pass: ['boo'] } },
      },
    ],
  }),
};

function getBoardGraph(boardName) {
  let base = MARIO_PARTY_BOARD_GRAPHS['🏝️ Isla Tropical de Yoshi'];
  if (boardName && MARIO_PARTY_BOARD_GRAPHS[boardName]) {
    base = MARIO_PARTY_BOARD_GRAPHS[boardName];
  } else {
    const norm = String(boardName || '').toLowerCase();
    for (const [key, graph] of Object.entries(MARIO_PARTY_BOARD_GRAPHS)) {
      if (key.toLowerCase().includes(norm) || norm.includes(graph.id.replace(/_/g, ' '))) {
        base = graph;
        break;
      }
    }
  }

  // Merge custom background & calibrated node positions if saved
  const custom = CUSTOM_BOARD_MAPS_META[base.id] || {};
  const customNodes = custom.nodes || {};
  return {
    ...base,
    customBgUrl: custom.background_url || null,
    nodes: base.nodes.map(n => (
      customNodes[n.id]
        ? { ...n, x: Math.round(customNodes[n.id].x), y: Math.round(customNodes[n.id].y) }
        : { ...n }
    )),
  };
}

// =============================================================================
// GRAPH PATHFINDING ENGINE (EXACT K-STEP REACHABLE LANDINGS + PASSING EVENTS)
// =============================================================================
function computeReachablePaths(graph, startNodeId, steps, starNodeId = null, hasSkeletonKey = false) {
  if (!graph || !steps || steps <= 0) return [];
  const nodeMap = Object.fromEntries(graph.nodes.map(n => [n.id, n]));
  const startNode = nodeMap[startNodeId] || nodeMap[graph.startNodeId];
  if (!startNode) return [];

  const resultsByDest = {};

  function dfs(currId, remaining, pathNodes, passedEvents, usedKey) {
    if (remaining === 0) {
      const destNode = nodeMap[currId];
      if (!resultsByDest[currId]) {
        resultsByDest[currId] = {
          destNodeId: currId,
          destNode,
          pathNodes: [...pathNodes],
          passedEvents: Array.from(passedEvents),
          usedKey,
        };
      }
      return;
    }

    const curr = nodeMap[currId];
    if (!curr || !curr.next || curr.next.length === 0) return;

    for (const nextId of curr.next) {
      const nextNode = nodeMap[nextId];
      if (!nextNode) continue;
      if (nextNode.requiresKey && !hasSkeletonKey) {
        continue; // Door is locked without Skeleton Key
      }
      const nextPassed = new Set(passedEvents);
      (nextNode.pass || []).forEach(ev => nextPassed.add(ev));
      if (starNodeId && nextId === starNodeId) {
        nextPassed.add('star');
      }
      dfs(nextId, remaining - 1, [...pathNodes, nextId], nextPassed, usedKey || Boolean(nextNode.requiresKey));
    }
  }

  dfs(startNode.id, Math.min(steps, 35), [startNode.id], new Set(), false);
  return Object.values(resultsByDest);
}

// =============================================================================
// INTERACTIVE SVG RENDERER (WITH DIRECTIONAL ARROWS, REAL BG & NODE DRAGGING)
// =============================================================================
function renderInteractiveBoardMapSvg(graph, options = {}) {
  const {
    playerPositions = {},
    players = [],
    playerMetrics = {},
    activePlayerId = null,
    starNodeId = null,
    reachablePaths = [],
    selectedPathDestId = null,
    moveMode = null, // null | 'move_player' | 'move_star' | 'edit_nodes'
    hasSkeletonKey = false,
  } = options;

  const nodeMap = Object.fromEntries(graph.nodes.map(n => [n.id, n]));
  const reachableDestMap = Object.fromEntries(reachablePaths.map(p => [p.destNodeId, p]));
  const highlightedPathNodes = new Set();
  if (selectedPathDestId && reachableDestMap[selectedPathDestId]) {
    reachableDestMap[selectedPathDestId].pathNodes.forEach(nid => highlightedPathNodes.add(nid));
  } else if (reachablePaths.length === 1) {
    reachablePaths[0].pathNodes.forEach(nid => highlightedPathNodes.add(nid));
  }

  // 1. Directional edges shortened slightly so arrowhead sits cleanly before target circle
  const edgesSvg = [];
  const gatesSvg = [];
  graph.nodes.forEach(n => {
    (n.next || []).forEach(tid => {
      const target = nodeMap[tid];
      if (!target) return;
      const isHighlighted = highlightedPathNodes.has(n.id) && highlightedPathNodes.has(tid);
      const isLockedEdge = Boolean(target.requiresKey);
      const dx = target.x - n.x;
      const dy = target.y - n.y;
      const dist = Math.hypot(dx, dy) || 1;
      const shrink = Math.min(14, dist * 0.35);
      const x2 = target.x - (dx / dist) * shrink;
      const y2 = target.y - (dy / dist) * shrink;
      const strokeColor = isHighlighted
        ? '#fbbf24'
        : isLockedEdge
          ? (hasSkeletonKey ? 'rgba(52,211,153,0.75)' : 'rgba(248,113,113,0.55)')
          : 'rgba(226,232,240,0.45)';
      const dashAttr = isLockedEdge && !isHighlighted ? 'stroke-dasharray="5 4"' : '';

      edgesSvg.push(
        `<line x1="${n.x}" y1="${n.y}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${strokeColor}" stroke-width="${isHighlighted ? 5 : 2.5}" stroke-linecap="round" ${dashAttr} marker-end="${isHighlighted ? 'url(#board-arrow-gold)' : 'url(#board-arrow)'}" />`
      );

      if (isLockedEdge) {
        const mx = (n.x + target.x) / 2;
        const my = (n.y + target.y) / 2;
        gatesSvg.push(`
          <g pointer-events="none">
            <title>${target.gateLabel || 'Puerta Cerrada'} (${hasSkeletonKey ? 'Puedes abrir con tu Llave Esqueleto 🔑' : 'Requiere Llave Esqueleto 🔑'})</title>
            <rect x="${mx - 12}" y="${my - 10}" width="24" height="18" rx="5" fill="#0f172a" stroke="${hasSkeletonKey ? '#34d399' : '#f87171'}" stroke-width="1.5"/>
            <text x="${mx}" y="${my + 3}" text-anchor="middle" font-size="11">${hasSkeletonKey ? '🔓' : '🔒'}</text>
          </g>
        `);
      }
    });
  });

  // 2. Nodes
  const isEditingNodes = moveMode === 'edit_nodes';
  const nodesSvg = graph.nodes.map(n => {
    const style = BOARD_NODE_COLORS[n.type] || BOARD_NODE_COLORS.blue;
    const isReachable = Boolean(reachableDestMap[n.id]);
    const isSelectedDest = selectedPathDestId === n.id;
    const isStarHere = starNodeId === n.id;
    const isClickable = isReachable || moveMode === 'move_player' || moveMode === 'move_star';

    const r = isReachable ? 16 : (n.type === 'start' ? 15 : 12);
    const clickAttr = (!isEditingNodes && isClickable) ? `onclick="onBoardMapNodeClick('${n.id}')"` : '';
    const dragAttr = isEditingNodes ? `onmousedown="onBoardNodeDragStart(event, '${n.id}')" ontouchstart="onBoardNodeDragStart(event, '${n.id}')"` : '';
    const cursorCls = isEditingNodes ? 'cursor-grab' : (isClickable ? 'cursor-pointer' : '');

    const landmarkIcons = [];
    if ((n.pass || []).includes('shop')) landmarkIcons.push('🛍️');
    if ((n.pass || []).includes('bank')) landmarkIcons.push('🏦');
    if ((n.pass || []).includes('boo')) landmarkIcons.push('👻');

    return `
      <g ${clickAttr} ${dragAttr} class="${cursorCls}" data-map-node="${n.id}">
        <title>${style.label || n.type}${landmarkIcons.length ? ' · Paso: ' + landmarkIcons.join(' ') : ''}${isStarHere ? ' · ⭐ Estrella aquí' : ''}</title>
        ${isReachable ? `<circle cx="${n.x}" cy="${n.y}" r="${r + 6}" fill="none" stroke="${isSelectedDest ? '#fbbf24' : '#34d399'}" stroke-width="2.5" stroke-dasharray="4 3" opacity="0.95"><animate attributeName="r" values="${r + 4};${r + 8};${r + 4}" dur="1.4s" repeatCount="indefinite"/></circle>` : ''}
        ${moveMode === 'move_star' && n.isStarSpot ? `<circle cx="${n.x}" cy="${n.y}" r="${r + 5}" fill="none" stroke="#fde047" stroke-width="2" stroke-dasharray="3 2" />` : ''}
        <circle cx="${n.x}" cy="${n.y}" r="${r}" fill="${style.fill}" stroke="${isEditingNodes ? '#f472b6' : (isSelectedDest ? '#fde047' : style.stroke)}" stroke-width="${isReachable || isEditingNodes ? 3 : 2}" />
        ${style.text ? `<text x="${n.x}" y="${n.y + 4}" text-anchor="middle" font-size="10" fill="#fff" font-weight="bold" pointer-events="none">${style.text}</text>` : ''}
        ${landmarkIcons.length > 0 ? `<text x="${n.x}" y="${n.y - r - 5}" text-anchor="middle" font-size="13" pointer-events="none">${landmarkIcons.join('')}</text>` : ''}
        ${n.type === 'start' ? `<text x="${n.x}" y="${n.y + r + 13}" text-anchor="middle" font-size="10" font-weight="900" fill="#f8fafc" pointer-events="none">INICIO</text>` : ''}
        ${isStarHere ? `<text x="${n.x + r + 6}" y="${n.y - 4}" text-anchor="middle" font-size="17" pointer-events="none">⭐</text>` : ''}
      </g>
    `;
  }).join('');

  // 3. Player Tokens
  const playersAtNode = {};
  players.forEach(p => {
    const nid = playerPositions[p.id] || graph.startNodeId;
    if (!playersAtNode[nid]) playersAtNode[nid] = [];
    playersAtNode[nid].push(p);
  });

  const tokensSvg = isEditingNodes ? '' : Object.entries(playersAtNode).map(([nid, plist]) => {
    const node = nodeMap[nid];
    if (!node) return '';
    return plist.map((p, idx) => {
      const offsetX = plist.length > 1 ? (idx - (plist.length - 1) / 2) * 20 : 0;
      const offsetY = plist.length > 1 ? (idx % 2 === 0 ? -16 : 16) : -18;
      const cx = node.x + offsetX;
      const cy = node.y + offsetY;
      const isActive = p.id === activePlayerId;
      const charName = playerMetrics[p.id]?.character || '';
      const imgUrl = typeof getBoardCharacterIconUrl === 'function' ? getBoardCharacterIconUrl(charName) : null;
      const rad = isActive ? 16 : 13;
      const clipId = `clip-p-${p.id}-${nid}`;

      return `
        <g pointer-events="none">
          ${isActive ? `<circle cx="${cx}" cy="${cy}" r="${rad + 4}" fill="none" stroke="#fde047" stroke-width="2.5" opacity="0.95"/>` : ''}
          <circle cx="${cx}" cy="${cy}" r="${rad}" fill="#0f172a" stroke="${p.color_hex || '#6366f1'}" stroke-width="${isActive ? 3.5 : 2}" />
          ${imgUrl ? `
            <defs><clipPath id="${clipId}"><circle cx="${cx}" cy="${cy}" r="${rad - 1.5}" /></clipPath></defs>
            <image href="${imgUrl}" x="${cx - rad + 1.5}" y="${cy - rad + 1.5}" width="${(rad - 1.5) * 2}" height="${(rad - 1.5) * 2}" clip-path="url(#${clipId})" preserveAspectRatio="xMidYMid slice" />
          ` : `
            <text x="${cx}" y="${cy + 4}" text-anchor="middle" font-size="10" fill="#fff" font-weight="bold">${(p.nickname || p.name || '?').substring(0, 2).toUpperCase()}</text>
          `}
        </g>
      `;
    }).join('');
  }).join('');

  const bgLayer = graph.customBgUrl
    ? `<image href="${getApiUrl(graph.customBgUrl)}?t=${Date.now()}" x="0" y="0" width="${graph.width}" height="${graph.height}" preserveAspectRatio="xMidYMid slice" />
       <rect x="0" y="0" width="${graph.width}" height="${graph.height}" fill="#020617" opacity="0.28" pointer-events="none"/>`
    : `${graph.decorSvg || ''}`;

  return `
    <div class="relative rounded-2xl overflow-hidden border border-slate-700/80 shadow-inner" style="background: ${graph.themeBg}">
      <svg id="board-interactive-svg" viewBox="0 0 ${graph.width} ${graph.height}" class="w-full h-auto max-h-[340px] sm:max-h-[410px] block select-none">
        <defs>
          <marker id="board-arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="rgba(226,232,240,0.65)" />
          </marker>
          <marker id="board-arrow-gold" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#fbbf24" />
          </marker>
        </defs>
        ${bgLayer}
        ${edgesSvg.join('')}
        ${gatesSvg.join('')}
        ${nodesSvg}
        ${tokensSvg}
      </svg>
    </div>
    <div class="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[10px] text-slate-400 pt-1">
      <span>🔵 Azul</span>
      <span>🔴 Roja</span>
      <span>🟢 Suerte</span>
      <span>🟣 Mala Suerte</span>
      <span>❓ Evento</span>
      <span>🎒 Objeto</span>
      <span>⚔️ VS</span>
      <span>🐢 Bowser</span>
      <span>🛍️ Tienda</span>
      <span>🏦 Banco</span>
      <span>👻 Boo</span>
      <span>🔒 Puerta (🔑)</span>
      <span>⭐ Estrella</span>
    </div>
  `;
}
