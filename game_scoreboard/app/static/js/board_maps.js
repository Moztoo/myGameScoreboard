// =============================================================================
// INTERACTIVE SMART BOARD MAPS (GRAPH ENGINE + SVG RENDERER + 12 BOARDS)
// Mario Party Superstars (5 boards) & Super Mario Party Jamboree (7 boards)
// =============================================================================

const BOARD_NODE_COLORS = {
  start: { fill: '#f8fafc', stroke: '#94a3b8', text: '🏁' },
  blue: { fill: '#0284c7', stroke: '#38bdf8', text: '' },
  red: { fill: '#e11d48', stroke: '#fb7185', text: '' },
  lucky: { fill: '#10b981', stroke: '#6ee7b7', text: '🍀' },
  unlucky: { fill: '#7c3aed', stroke: '#c4b5fd', text: '!' },
  event: { fill: '#0d9488', stroke: '#5eead4', text: '?' },
  item: { fill: '#4f46e5', stroke: '#a5b4fc', text: '🎒' },
  vs: { fill: '#ea580c', stroke: '#fdba74', text: '⚔' },
  bowser: { fill: '#991b1b', stroke: '#f87171', text: '🐢' },
  bank: { fill: '#d97706', stroke: '#fcd34d', text: '🏦' },
  chance_time: { fill: '#ca8a04', stroke: '#fde047', text: '🎰' },
};

// Helper to build clean parametric board graphs with real junctions, shops, banks, Boos & star spots
function _buildLoopWithShortcuts(cfg) {
  const {
    id, name, themeBg, accent,
    outerCount = 28,
    innerBranch = null, // { fromIdx, toIdx, nodes: [{x,y,type,pass}] }
    secondBranch = null,
    starIndices = [5, 13, 21],
    shops = [3, 18],
    banks = [9],
    boos = [24],
    pattern = ['blue', 'blue', 'red', 'lucky', 'blue', 'event', 'item', 'blue', 'unlucky', 'blue', 'vs', 'blue', 'red', 'bowser'],
    rx = 340, ry = 170, cx = 420, cy = 230,
  } = cfg;

  const nodes = [];
  for (let i = 0; i < outerCount; i++) {
    const angle = (Math.PI * 0.65) + (i / outerCount) * Math.PI * 2;
    const x = Math.round(cx + rx * Math.cos(angle));
    const y = Math.round(cy + ry * Math.sin(angle));
    const nextIdx = (i + 1) % outerCount;
    const type = i === 0 ? 'start' : pattern[i % pattern.length];
    const pass = [];
    if (shops.includes(i)) pass.push('shop');
    if (banks.includes(i)) pass.push('bank');
    if (boos.includes(i)) pass.push('boo');
    nodes.push({
      id: `n${i}`,
      x,
      y,
      type,
      next: [`n${nextIdx}`],
      pass,
      isStarSpot: starIndices.includes(i),
    });
  }

  const addBranch = (branch, prefix) => {
    if (!branch || !branch.nodes || branch.nodes.length === 0) return;
    const fromNode = nodes[branch.fromIdx];
    const toNode = nodes[branch.toIdx];
    if (!fromNode || !toNode) return;

    branch.nodes.forEach((bn, idx) => {
      const nid = `${prefix}${idx}`;
      const nextId = idx < branch.nodes.length - 1 ? `${prefix}${idx + 1}` : toNode.id;
      nodes.push({
        id: nid,
        x: bn.x,
        y: bn.y,
        type: bn.type || 'blue',
        next: [nextId],
        pass: bn.pass || [],
        isStarSpot: Boolean(bn.isStarSpot),
      });
    });
    fromNode.next.push(`${prefix}0`);
  };

  addBranch(innerBranch, 'b1_');
  addBranch(secondBranch, 'b2_');

  return {
    id,
    name,
    themeBg,
    accent,
    width: 840,
    height: 460,
    startNodeId: 'n0',
    defaultStarNodeId: `n${starIndices[0] || 5}`,
    nodes,
  };
}

// Build all 12 Mario Party boards (5 Superstars + 7 Jamboree) with distinct layouts & junctions
const MARIO_PARTY_BOARD_GRAPHS = {
  // ---------------- SUPERSTARS (5 BOARDS) ----------------
  '🏝️ Isla Tropical de Yoshi': _buildLoopWithShortcuts({
    id: 'yoshi_island',
    name: '🏝️ Isla Tropical de Yoshi',
    themeBg: 'radial-gradient(circle at 30% 50%, #0e7490 0%, #0f172a 75%)',
    accent: '#22d3ee',
    outerCount: 30,
    starIndices: [6, 15, 22, 27],
    shops: [4, 19],
    banks: [11],
    boos: [25],
    innerBranch: {
      fromIdx: 7,
      toIdx: 22,
      nodes: [
        { x: 350, y: 170, type: 'event', pass: ['bank'] },
        { x: 420, y: 230, type: 'lucky', isStarSpot: true },
        { x: 490, y: 285, type: 'item' },
      ],
    },
    secondBranch: {
      fromIdx: 21,
      toIdx: 8,
      nodes: [
        { x: 490, y: 170, type: 'blue', pass: ['shop'] },
        { x: 420, y: 130, type: 'vs' },
      ],
    },
  }),

  '🚀 Estación Espacial': _buildLoopWithShortcuts({
    id: 'space_land',
    name: '🚀 Estación Espacial',
    themeBg: 'radial-gradient(circle at 50% 50%, #312e81 0%, #020617 80%)',
    accent: '#818cf8',
    outerCount: 32,
    starIndices: [5, 13, 21, 28],
    shops: [3, 20],
    banks: [10],
    boos: [26],
    innerBranch: {
      fromIdx: 6,
      toIdx: 22,
      nodes: [
        { x: 310, y: 185, type: 'blue' },
        { x: 420, y: 230, type: 'bowser', pass: ['bank'] },
        { x: 530, y: 270, type: 'lucky', isStarSpot: true },
      ],
    },
    secondBranch: {
      fromIdx: 14,
      toIdx: 30,
      nodes: [
        { x: 530, y: 185, type: 'event' },
        { x: 420, y: 230, type: 'vs' },
        { x: 310, y: 275, type: 'item', pass: ['boo'] },
      ],
    },
  }),

  '🎂 Pastelería de Peach': _buildLoopWithShortcuts({
    id: 'peach_cake',
    name: '🎂 Pastelería de Peach',
    themeBg: 'radial-gradient(circle at 50% 45%, #831843 0%, #0f172a 78%)',
    accent: '#f472b6',
    outerCount: 28,
    starIndices: [7, 14, 21],
    shops: [4, 17],
    banks: [10],
    boos: [23],
    innerBranch: {
      fromIdx: 12,
      toIdx: 20,
      nodes: [
        { x: 495, y: 180, type: 'bowser' },
        { x: 420, y: 220, type: 'event', pass: ['boo'] },
        { x: 345, y: 260, type: 'lucky', isStarSpot: true },
      ],
    },
  }),

  '🌲 Bosque Boscoso': _buildLoopWithShortcuts({
    id: 'woody_woods',
    name: '🌲 Bosque Boscoso',
    themeBg: 'radial-gradient(circle at 50% 50%, #14532d 0%, #0f172a 80%)',
    accent: '#4ade80',
    outerCount: 30,
    starIndices: [5, 14, 23],
    shops: [3, 18],
    banks: [9],
    boos: [26],
    innerBranch: {
      fromIdx: 4,
      toIdx: 16,
      nodes: [
        { x: 290, y: 210, type: 'event' },
        { x: 420, y: 215, type: 'lucky', pass: ['shop'], isStarSpot: true },
        { x: 550, y: 210, type: 'item' },
      ],
    },
    secondBranch: {
      fromIdx: 19,
      toIdx: 28,
      nodes: [
        { x: 510, y: 290, type: 'vs' },
        { x: 350, y: 295, type: 'bowser' },
      ],
    },
  }),

  '👻 Tierra del Terror': _buildLoopWithShortcuts({
    id: 'horror_land',
    name: '👻 Tierra del Terror',
    themeBg: 'radial-gradient(circle at 50% 40%, #4c1d95 0%, #020617 80%)',
    accent: '#c084fc',
    outerCount: 32,
    starIndices: [6, 15, 24, 29],
    shops: [4, 20],
    banks: [11],
    boos: [8, 26],
    innerBranch: {
      fromIdx: 8,
      toIdx: 24,
      nodes: [
        { x: 330, y: 175, type: 'event', pass: ['boo'] },
        { x: 420, y: 230, type: 'chance_time', isStarSpot: true },
        { x: 510, y: 280, type: 'bowser' },
      ],
    },
  }),

  // ---------------- JAMBOREE (7 BOARDS) ----------------
  '🌳 Fiesta en el Árbol de Mega Floruga': _buildLoopWithShortcuts({
    id: 'mega_wiggler',
    name: '🌳 Fiesta en el Árbol de Mega Floruga',
    themeBg: 'radial-gradient(circle at 50% 50%, #166534 0%, #0f172a 80%)',
    accent: '#86efac',
    outerCount: 30,
    starIndices: [5, 13, 21, 27],
    shops: [3, 17],
    banks: [9],
    boos: [24],
    innerBranch: {
      fromIdx: 6,
      toIdx: 20,
      nodes: [
        { x: 320, y: 225, type: 'event' },
        { x: 420, y: 230, type: 'lucky', isStarSpot: true },
        { x: 520, y: 225, type: 'item' },
      ],
    },
  }),

  '🏝️ Laguna Goomba': _buildLoopWithShortcuts({
    id: 'goomba_lagoon',
    name: '🏝️ Laguna Goomba',
    themeBg: 'radial-gradient(circle at 50% 50%, #0369a1 0%, #0f172a 80%)',
    accent: '#38bdf8',
    outerCount: 32,
    starIndices: [6, 16, 25],
    shops: [4, 19],
    banks: [11],
    boos: [27],
    innerBranch: {
      fromIdx: 7,
      toIdx: 22,
      nodes: [
        { x: 340, y: 190, type: 'event' },
        { x: 420, y: 230, type: 'vs', isStarSpot: true },
        { x: 500, y: 270, type: 'lucky', pass: ['shop'] },
      ],
    },
  }),

  '🛍️ Galerías Arcoíris': _buildLoopWithShortcuts({
    id: 'rainbow_galleria',
    name: '🛍️ Galerías Arcoíris',
    themeBg: 'radial-gradient(circle at 50% 50%, #701a75 0%, #0f172a 80%)',
    accent: '#f0abfc',
    outerCount: 32,
    starIndices: [5, 13, 21, 29],
    shops: [2, 10, 18, 26],
    banks: [14],
    boos: [23],
    innerBranch: {
      fromIdx: 8,
      toIdx: 24,
      nodes: [
        { x: 350, y: 185, type: 'blue', pass: ['shop'] },
        { x: 420, y: 230, type: 'lucky', isStarSpot: true },
        { x: 490, y: 275, type: 'item', pass: ['shop'] },
      ],
    },
  }),

  '🏎️ Circuito de Dados': _buildLoopWithShortcuts({
    id: 'roll_em_raceway',
    name: '🏎️ Circuito de Dados',
    themeBg: 'radial-gradient(circle at 50% 50%, #9a3412 0%, #0f172a 80%)',
    accent: '#fb923c',
    outerCount: 34,
    starIndices: [8, 17, 26],
    shops: [4, 21],
    banks: [12],
    boos: [29],
    innerBranch: {
      fromIdx: 11,
      toIdx: 23,
      nodes: [
        { x: 490, y: 210, type: 'item', pass: ['shop'] },
        { x: 420, y: 240, type: 'vs', isStarSpot: true },
        { x: 350, y: 270, type: 'lucky' },
      ],
    },
  }),

  '🤠 Tierras del Oeste': _buildLoopWithShortcuts({
    id: 'western_land',
    name: '🤠 Tierras del Oeste',
    themeBg: 'radial-gradient(circle at 50% 50%, #78350f 0%, #0f172a 80%)',
    accent: '#fbbf24',
    outerCount: 32,
    starIndices: [6, 15, 24],
    shops: [4, 19],
    banks: [10],
    boos: [27],
    innerBranch: {
      fromIdx: 5,
      toIdx: 20,
      nodes: [
        { x: 320, y: 225, type: 'event' },
        { x: 420, y: 225, type: 'bank', isStarSpot: true },
        { x: 520, y: 225, type: 'event' },
      ],
    },
  }),

  '🏰 Castillo Arcoíris de Mario': _buildLoopWithShortcuts({
    id: 'mario_rainbow_castle',
    name: '🏰 Castillo Arcoíris de Mario',
    themeBg: 'radial-gradient(circle at 50% 40%, #1d4ed8 0%, #0f172a 80%)',
    accent: '#60a5fa',
    outerCount: 28,
    starIndices: [14],
    shops: [4, 18],
    banks: [9],
    boos: [23],
    innerBranch: {
      fromIdx: 10,
      toIdx: 18,
      nodes: [
        { x: 420, y: 155, type: 'bowser' },
        { x: 420, y: 230, type: 'lucky', isStarSpot: true },
      ],
    },
  }),

  '🌋 Fortaleza del Rey Bowser': _buildLoopWithShortcuts({
    id: 'king_bowser_keep',
    name: '🌋 Fortaleza del Rey Bowser',
    themeBg: 'radial-gradient(circle at 50% 50%, #7f1d1d 0%, #020617 82%)',
    accent: '#f87171',
    outerCount: 32,
    starIndices: [6, 15, 24],
    shops: [4, 20],
    banks: [11],
    boos: [27],
    pattern: ['blue', 'red', 'bowser', 'lucky', 'blue', 'event', 'item', 'unlucky', 'vs', 'bowser', 'blue', 'red'],
    innerBranch: {
      fromIdx: 8,
      toIdx: 24,
      nodes: [
        { x: 335, y: 225, type: 'bowser' },
        { x: 420, y: 225, type: 'chance_time', isStarSpot: true },
        { x: 505, y: 225, type: 'bowser' },
      ],
    },
  }),
};

function getBoardGraph(boardName) {
  if (boardName && MARIO_PARTY_BOARD_GRAPHS[boardName]) {
    return MARIO_PARTY_BOARD_GRAPHS[boardName];
  }
  // Fuzzy match by substring
  const norm = String(boardName || '').toLowerCase();
  for (const [key, graph] of Object.entries(MARIO_PARTY_BOARD_GRAPHS)) {
    if (key.toLowerCase().includes(norm) || norm.includes(graph.id.replace(/_/g, ' '))) {
      return graph;
    }
  }
  return MARIO_PARTY_BOARD_GRAPHS['🏝️ Isla Tropical de Yoshi'];
}

// =============================================================================
// GRAPH PATHFINDING ENGINE (EXACT K-STEP REACHABLE LANDINGS + PASSING EVENTS)
// =============================================================================
function computeReachablePaths(graph, startNodeId, steps, starNodeId = null) {
  if (!graph || !steps || steps <= 0) return [];
  const nodeMap = Object.fromEntries(graph.nodes.map(n => [n.id, n]));
  const startNode = nodeMap[startNodeId] || nodeMap[graph.startNodeId];
  if (!startNode) return [];

  const resultsByDest = {};

  function dfs(currId, remaining, pathNodes, passedEvents) {
    if (remaining === 0) {
      const destNode = nodeMap[currId];
      if (!resultsByDest[currId]) {
        resultsByDest[currId] = {
          destNodeId: currId,
          destNode,
          pathNodes: [...pathNodes],
          passedEvents: Array.from(passedEvents),
        };
      }
      return;
    }

    const curr = nodeMap[currId];
    if (!curr || !curr.next || curr.next.length === 0) return;

    for (const nextId of curr.next) {
      const nextNode = nodeMap[nextId];
      if (!nextNode) continue;
      const nextPassed = new Set(passedEvents);
      // Passing events occur as you pass through or land on a node with a landmark
      (nextNode.pass || []).forEach(ev => nextPassed.add(ev));
      if (starNodeId && nextId === starNodeId) {
        nextPassed.add('star');
      }
      dfs(nextId, remaining - 1, [...pathNodes, nextId], nextPassed);
    }
  }

  dfs(startNode.id, Math.min(steps, 35), [startNode.id], new Set());
  return Object.values(resultsByDest);
}

// =============================================================================
// INTERACTIVE SVG RENDERER FOR THE BOARD MAP
// =============================================================================
function renderInteractiveBoardMapSvg(graph, options = {}) {
  const {
    playerPositions = {}, // { playerId: nodeId }
    players = [],
    playerMetrics = {},
    activePlayerId = null,
    starNodeId = null,
    reachablePaths = [], // from computeReachablePaths
    selectedPathDestId = null,
    moveMode = null, // null | 'move_player' | 'move_star'
  } = options;

  const nodeMap = Object.fromEntries(graph.nodes.map(n => [n.id, n]));
  const reachableDestMap = Object.fromEntries(reachablePaths.map(p => [p.destNodeId, p]));
  const highlightedPathNodes = new Set();
  if (selectedPathDestId && reachableDestMap[selectedPathDestId]) {
    reachableDestMap[selectedPathDestId].pathNodes.forEach(nid => highlightedPathNodes.add(nid));
  } else if (reachablePaths.length === 1) {
    reachablePaths[0].pathNodes.forEach(nid => highlightedPathNodes.add(nid));
  }

  // 1. Edges (with subtle directional look)
  const edgesSvg = [];
  graph.nodes.forEach(n => {
    (n.next || []).forEach(tid => {
      const target = nodeMap[tid];
      if (!target) return;
      const isHighlighted = highlightedPathNodes.has(n.id) && highlightedPathNodes.has(tid);
      edgesSvg.push(
        `<line x1="${n.x}" y1="${n.y}" x2="${target.x}" y2="${target.y}" stroke="${isHighlighted ? '#fbbf24' : 'rgba(148,163,184,0.35)'}" stroke-width="${isHighlighted ? 5 : 2.5}" stroke-linecap="round" />`
      );
    });
  });

  // 2. Nodes
  const nodesSvg = graph.nodes.map(n => {
    const style = BOARD_NODE_COLORS[n.type] || BOARD_NODE_COLORS.blue;
    const isReachable = Boolean(reachableDestMap[n.id]);
    const isSelectedDest = selectedPathDestId === n.id;
    const isStarHere = starNodeId === n.id;
    const isClickable = isReachable || moveMode === 'move_player' || moveMode === 'move_star';

    const r = isReachable ? 15 : (n.type === 'start' ? 14 : 11);
    const clickAttr = isClickable ? `onclick="onBoardMapNodeClick('${n.id}')"` : '';
    const cursorCls = isClickable ? 'cursor-pointer' : '';

    // Passing landmark mini badges above node
    const landmarkIcons = [];
    if ((n.pass || []).includes('shop')) landmarkIcons.push('🛍️');
    if ((n.pass || []).includes('bank')) landmarkIcons.push('🏦');
    if ((n.pass || []).includes('boo')) landmarkIcons.push('👻');

    return `
      <g ${clickAttr} class="${cursorCls}">
        ${isReachable ? `<circle cx="${n.x}" cy="${n.y}" r="${r + 6}" fill="none" stroke="${isSelectedDest ? '#fbbf24' : '#34d399'}" stroke-width="2.5" stroke-dasharray="4 3" opacity="0.95"><animate attributeName="r" values="${r + 4};${r + 8};${r + 4}" dur="1.4s" repeatCount="indefinite"/></circle>` : ''}
        ${moveMode === 'move_star' && n.isStarSpot ? `<circle cx="${n.x}" cy="${n.y}" r="${r + 5}" fill="none" stroke="#fde047" stroke-width="2" stroke-dasharray="3 2" />` : ''}
        <circle cx="${n.x}" cy="${n.y}" r="${r}" fill="${style.fill}" stroke="${isSelectedDest ? '#fde047' : style.stroke}" stroke-width="${isReachable ? 3 : 2}" />
        ${style.text ? `<text x="${n.x}" y="${n.y + 4}" text-anchor="middle" font-size="10" fill="#fff" font-weight="bold" pointer-events="none">${style.text}</text>` : ''}
        ${landmarkIcons.length > 0 ? `<text x="${n.x}" y="${n.y - r - 4}" text-anchor="middle" font-size="12" pointer-events="none">${landmarkIcons.join('')}</text>` : ''}
        ${isStarHere ? `<text x="${n.x + r + 4}" y="${n.y - 4}" text-anchor="middle" font-size="16" pointer-events="none">⭐</text>` : ''}
      </g>
    `;
  }).join('');

  // 3. Player Tokens grouped by node (offset slightly when multiple players share a space)
  const playersAtNode = {};
  players.forEach(p => {
    const nid = playerPositions[p.id] || graph.startNodeId;
    if (!playersAtNode[nid]) playersAtNode[nid] = [];
    playersAtNode[nid].push(p);
  });

  const tokensSvg = Object.entries(playersAtNode).map(([nid, plist]) => {
    const node = nodeMap[nid];
    if (!node) return '';
    return plist.map((p, idx) => {
      const offsetX = plist.length > 1 ? (idx - (plist.length - 1) / 2) * 18 : 0;
      const offsetY = plist.length > 1 ? (idx % 2 === 0 ? -14 : 14) : -16;
      const cx = node.x + offsetX;
      const cy = node.y + offsetY;
      const isActive = p.id === activePlayerId;
      const charName = playerMetrics[p.id]?.character || '';
      const imgUrl = typeof getBoardCharacterIconUrl === 'function' ? getBoardCharacterIconUrl(charName) : null;
      const rad = isActive ? 15 : 12;
      const clipId = `clip-p-${p.id}-${nid}`;

      return `
        <g pointer-events="none">
          ${isActive ? `<circle cx="${cx}" cy="${cy}" r="${rad + 4}" fill="none" stroke="#fde047" stroke-width="2.5" opacity="0.9"/>` : ''}
          <circle cx="${cx}" cy="${cy}" r="${rad}" fill="#0f172a" stroke="${p.color_hex || '#6366f1'}" stroke-width="${isActive ? 3 : 2}" />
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

  return `
    <div class="relative rounded-2xl overflow-hidden border border-slate-700/80 shadow-inner" style="background: ${graph.themeBg}">
      <svg viewBox="0 0 ${graph.width} ${graph.height}" class="w-full h-auto max-h-[290px] sm:max-h-[340px] block select-none">
        <!-- Decorative center board title watermark -->
        <text x="${graph.width / 2}" y="${graph.height / 2 + 4}" text-anchor="middle" font-size="18" font-weight="900" fill="${graph.accent}" opacity="0.16" pointer-events="none">${graph.name}</text>
        ${edgesSvg.join('')}
        ${nodesSvg}
        ${tokensSvg}
      </svg>
    </div>
  `;
}
