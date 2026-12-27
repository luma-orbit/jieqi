/**
 * 中国象棋 · 揭棋 前端渲染与交互控制器
 */

import {
  ROWS,
  COLS,
  SIDE,
  PIECE_LABELS,
  PIECE_ORDER,
  createInitialState,
  getLegalMoves,
  applyMove,
  getUnrevealedPool,
  getPosLabel,
  getPieceLabel,
} from './rules.js';
import { chooseBestMove } from './ai.js';
import { sound } from './sound.js';

const CELL = 56;
const PAD_X = 46;
const PAD_Y = 48;
const PIECE_R = 23.5;

const SVG_NS = 'http://www.w3.org/2000/svg';

function el(tag, attrs = {}, parent = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, String(v));
  }
  if (parent) parent.appendChild(node);
  return node;
}

function boardX(c) {
  return PAD_X + c * CELL;
}

function boardY(r) {
  return PAD_Y + r * CELL;
}

const ui = {
  svg: document.getElementById('board-svg'),
  turnDot: document.getElementById('turn-dot'),
  turnText: document.getElementById('turn-text'),
  moveCounter: document.getElementById('move-counter'),
  statusNote: document.getElementById('status-note'),
  checkToast: document.getElementById('check-toast'),
  poolSummary: document.getElementById('pool-summary'),
  poolBlack: document.getElementById('pool-black'),
  poolRed: document.getElementById('pool-red'),
  trayCountBlack: document.getElementById('tray-count-black'),
  trayCountRed: document.getElementById('tray-count-red'),
  capRed: document.getElementById('cap-red'),
  capBlack: document.getElementById('cap-black'),
  historyList: document.getElementById('history-list'),
  difficultyRow: document.getElementById('difficulty-row'),
  optCross: document.getElementById('opt-cross'),
  btnUndo: document.getElementById('btn-undo'),
  btnHint: document.getElementById('btn-hint'),
  btnRestart: document.getElementById('btn-restart'),
  btnSound: document.getElementById('btn-sound'),
  btnRules: document.getElementById('btn-rules'),
  btnCloseRules: document.getElementById('btn-close-rules'),
  rulesModal: document.getElementById('rules-modal'),
};

let mode = 'ai'; // 'ai' | 'pvp'
let difficulty = 'normal';
let state = createInitialState({ revealedAdvisorElephantCrossRiver: true });
let undoStack = [];
let selected = null; // { r, c }
let legalMoves = [];
let hintMove = null;
let flippedPieceId = null;
let peekTray = { r: false, b: false }; // 己方暗吃堆整体展开偷看开关
let aiThinking = false;
let toastTimer = null;

function showToast(text) {
  ui.checkToast.textContent = text;
  ui.checkToast.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    ui.checkToast.classList.remove('show');
  }, 1150);
}

function drawCornerTicks(parent, x, y, drawLeft, drawRight) {
  const gap = 4.5;
  const len = 9;
  const stroke = { stroke: '#543519', 'stroke-width': 1.4, fill: 'none' };
  if (drawLeft) {
    el('path', { d: `M ${x - gap - len} ${y - gap} H ${x - gap} V ${y - gap - len}`, ...stroke }, parent);
    el('path', { d: `M ${x - gap - len} ${y + gap} H ${x - gap} V ${y + gap + len}`, ...stroke }, parent);
  }
  if (drawRight) {
    el('path', { d: `M ${x + gap + len} ${y - gap} H ${x + gap} V ${y - gap - len}`, ...stroke }, parent);
    el('path', { d: `M ${x + gap + len} ${y + gap} H ${x + gap} V ${y + gap + len}`, ...stroke }, parent);
  }
}

function buildDefs(svg) {
  const defs = el('defs', {}, svg);

  const boardGrad = el('linearGradient', { id: 'woodBoardGrad', x1: '0%', y1: '0%', x2: '100%', y2: '100%' }, defs);
  el('stop', { offset: '0%', 'stop-color': '#ecd09b' }, boardGrad);
  el('stop', { offset: '52%', 'stop-color': '#dfba7c' }, boardGrad);
  el('stop', { offset: '100%', 'stop-color': '#d2a564' }, boardGrad);

  const ivoryGrad = el('radialGradient', { id: 'ivoryDiscGrad', cx: '35%', cy: '30%', r: '72%' }, defs);
  el('stop', { offset: '0%', 'stop-color': '#fffbf0' }, ivoryGrad);
  el('stop', { offset: '68%', 'stop-color': '#f3e1bd' }, ivoryGrad);
  el('stop', { offset: '100%', 'stop-color': '#d9bb87' }, ivoryGrad);

  const redBackGrad = el('radialGradient', { id: 'redBackGrad', cx: '34%', cy: '28%', r: '74%' }, defs);
  el('stop', { offset: '0%', 'stop-color': '#c94a38' }, redBackGrad);
  el('stop', { offset: '70%', 'stop-color': '#99281d' }, redBackGrad);
  el('stop', { offset: '100%', 'stop-color': '#6f1a12' }, redBackGrad);

  const blackBackGrad = el('radialGradient', { id: 'blackBackGrad', cx: '34%', cy: '28%', r: '74%' }, defs);
  el('stop', { offset: '0%', 'stop-color': '#4b5563' }, blackBackGrad);
  el('stop', { offset: '70%', 'stop-color': '#2b323d' }, blackBackGrad);
  el('stop', { offset: '100%', 'stop-color': '#181c23' }, blackBackGrad);

  const filter = el('filter', { id: 'pieceShadow', x: '-30%', y: '-30%', width: '160%', height: '160%' }, defs);
  el('feDropShadow', { dx: '0', dy: '2.5', stdDeviation: '2.2', 'flood-color': '#301c0b', 'flood-opacity': '0.38' }, filter);
}

function drawBoardBackground(svg) {
  const g = el('g', {}, svg);
  el('rect', { x: 0, y: 0, width: 540, height: 600, fill: 'url(#woodBoardGrad)' }, g);

  // 轻微横向木纹线条
  for (let i = 0; i < 24; i += 1) {
    const y = i * 26 + ((i % 3) * 3);
    el('path', {
      d: `M 0 ${y} Q 180 ${y + (i % 2 === 0 ? 5 : -4)} 360 ${y} T 540 ${y + 2}`,
      stroke: 'rgba(110, 68, 28, 0.065)',
      'stroke-width': 1.2,
      fill: 'none',
    }, g);
  }

  // 外边框双线
  el('rect', {
    x: boardX(0) - 9,
    y: boardY(0) - 9,
    width: (COLS - 1) * CELL + 18,
    height: (ROWS - 1) * CELL + 18,
    fill: 'none',
    stroke: '#4b2d13',
    'stroke-width': 3.2,
  }, g);

  el('rect', {
    x: boardX(0),
    y: boardY(0),
    width: (COLS - 1) * CELL,
    height: (ROWS - 1) * CELL,
    fill: 'none',
    stroke: '#543519',
    'stroke-width': 1.6,
  }, g);

  // 横线
  for (let r = 0; r < ROWS; r += 1) {
    el('line', {
      x1: boardX(0),
      y1: boardY(r),
      x2: boardX(COLS - 1),
      y2: boardY(r),
      stroke: '#543519',
      'stroke-width': 1.35,
    }, g);
  }

  // 竖线（河界断开，两侧贯通）
  for (let c = 0; c < COLS; c += 1) {
    if (c === 0 || c === COLS - 1) {
      el('line', {
        x1: boardX(c),
        y1: boardY(0),
        x2: boardX(c),
        y2: boardY(ROWS - 1),
        stroke: '#543519',
        'stroke-width': 1.45,
      }, g);
    } else {
      el('line', {
        x1: boardX(c),
        y1: boardY(0),
        x2: boardX(c),
        y2: boardY(4),
        stroke: '#543519',
        'stroke-width': 1.35,
      }, g);
      el('line', {
        x1: boardX(c),
        y1: boardY(5),
        x2: boardX(c),
        y2: boardY(9),
        stroke: '#543519',
        'stroke-width': 1.35,
      }, g);
    }
  }

  // 九宫斜线
  const palaces = [
    [0, 3, 2, 5], [0, 5, 2, 3],
    [7, 3, 9, 5], [7, 5, 9, 3],
  ];
  for (const [r1, c1, r2, c2] of palaces) {
    el('line', {
      x1: boardX(c1),
      y1: boardY(r1),
      x2: boardX(c2),
      y2: boardY(r2),
      stroke: '#543519',
      'stroke-width': 1.35,
    }, g);
  }

  // 炮位 / 兵位十字花标
  const stars = [
    [2, 1], [2, 7], [7, 1], [7, 7],
    [3, 0], [3, 2], [3, 4], [3, 6], [3, 8],
    [6, 0], [6, 2], [6, 4], [6, 6], [6, 8],
  ];
  for (const [r, c] of stars) {
    drawCornerTicks(g, boardX(c), boardY(r), c > 0, c < COLS - 1);
  }

  // 楚河汉界
  const riverY = (boardY(4) + boardY(5)) / 2 + 10;
  const riverAttrs = {
    fill: '#593618',
    'font-size': 28,
    'font-weight': 600,
    'text-anchor': 'middle',
    'letter-spacing': 8,
    opacity: 0.85,
  };
  el('text', { x: boardX(2), y: riverY, ...riverAttrs }, g).textContent = '楚河';
  el('text', { x: boardX(6), y: riverY, ...riverAttrs }, g).textContent = '漢界';

  // 底部坐标提示
  for (let c = 0; c < COLS; c += 1) {
    const label = el('text', {
      x: boardX(c),
      y: boardY(9) + 33,
      fill: 'rgba(84, 53, 25, 0.52)',
      'font-size': 11,
      'text-anchor': 'middle',
      'font-family': '-apple-system, sans-serif',
    }, g);
    label.textContent = String(9 - c);
  }
}

function drawPiece(parent, piece, r, c) {
  const cx = boardX(c);
  const cy = boardY(r);
  const isSelected = selected && selected.r === r && selected.c === c;
  const isFlipped = flippedPieceId === piece.id;

  const g = el('g', {
    class: `piece-group${isSelected ? ' selected' : ''}${isFlipped ? ' just-flipped' : ''}`,
    'data-r': r,
    'data-c': c,
    transform: isSelected ? `translate(0, -3)` : '',
  }, parent);

  // 选中光环
  if (isSelected) {
    el('circle', {
      cx,
      cy,
      r: PIECE_R + 4,
      fill: 'none',
      stroke: '#f59e0b',
      'stroke-width': 3,
      opacity: 0.92,
    }, g);
  }

  // 棋子本体
  const disc = el('circle', {
    cx,
    cy,
    r: PIECE_R,
    class: 'piece-disc',
    filter: 'url(#pieceShadow)',
  }, g);

  if (piece.revealed) {
    disc.setAttribute('fill', 'url(#ivoryDiscGrad)');
    disc.setAttribute('stroke', piece.side === SIDE.RED ? '#a82a1e' : '#2f3744');
    disc.setAttribute('stroke-width', '2.1');

    el('circle', {
      cx,
      cy,
      r: PIECE_R - 4.2,
      fill: 'none',
      stroke: piece.side === SIDE.RED ? 'rgba(180, 35, 24, 0.6)' : 'rgba(35, 39, 47, 0.55)',
      'stroke-width': 1.15,
    }, g);

    const text = el('text', {
      x: cx,
      y: cy + 8.5,
      'text-anchor': 'middle',
      'font-size': 24,
      'font-weight': 700,
      fill: piece.side === SIDE.RED ? '#b42318' : '#1f242c',
      'pointer-events': 'none',
    }, g);
    text.textContent = getPieceLabel(piece);
  } else {
    // 无字雕刻木质暗子背面（同心旋纹 + 简洁几何徽记，清晰区分红黑）
    disc.setAttribute('fill', piece.side === SIDE.RED ? 'url(#redBackGrad)' : 'url(#blackBackGrad)');
    disc.setAttribute('stroke', '#f2d399');
    disc.setAttribute('stroke-width', '1.8');

    el('circle', {
      cx,
      cy,
      r: PIECE_R - 4.4,
      fill: 'none',
      stroke: 'rgba(244, 214, 158, 0.72)',
      'stroke-width': 1.15,
    }, g);

    el('circle', {
      cx,
      cy,
      r: PIECE_R - 8.2,
      fill: 'none',
      stroke: 'rgba(244, 214, 158, 0.48)',
      'stroke-width': 1,
      'stroke-dasharray': '3 2.5',
    }, g);

    // 简洁几何轨道花纹（无文字）
    el('circle', {
      cx,
      cy,
      r: 7.2,
      fill: 'none',
      stroke: 'rgba(255, 236, 198, 0.78)',
      'stroke-width': 1.25,
    }, g);
    el('polygon', {
      points: `${cx},${cy - 5} ${cx + 5},${cy} ${cx},${cy + 5} ${cx - 5},${cy}`,
      fill: 'rgba(255, 236, 198, 0.25)',
      stroke: 'rgba(255, 236, 198, 0.85)',
      'stroke-width': 1.1,
    }, g);
    el('circle', {
      cx,
      cy,
      r: 1.8,
      fill: 'rgba(255, 236, 198, 0.92)',
    }, g);
  }

  g.addEventListener('click', () => onSquareClick(r, c));
}

function renderBoard() {
  ui.svg.innerHTML = '';
  buildDefs(ui.svg);
  drawBoardBackground(ui.svg);

  // 高亮上一步移动
  if (state.lastMove) {
    const lm = state.lastMove;
    for (const pt of [lm.from, lm.to]) {
      el('rect', {
        x: boardX(pt.c) - 25,
        y: boardY(pt.r) - 25,
        width: 50,
        height: 50,
        rx: 10,
        fill: 'rgba(245, 158, 11, 0.16)',
        stroke: 'rgba(217, 119, 6, 0.65)',
        'stroke-width': 1.6,
        'pointer-events': 'none',
      }, ui.svg);
    }
  }

  // 高亮提示走法
  if (hintMove) {
    el('line', {
      x1: boardX(hintMove.from.c),
      y1: boardY(hintMove.from.r),
      x2: boardX(hintMove.to.c),
      y2: boardY(hintMove.to.r),
      stroke: '#0ea5e9',
      'stroke-width': 4,
      'stroke-dasharray': '6 5',
      'stroke-linecap': 'round',
      opacity: 0.9,
      'pointer-events': 'none',
    }, ui.svg);
  }

  // 棋子层
  const piecesLayer = el('g', { id: 'pieces-layer' }, ui.svg);
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const p = state.board[r][c];
      if (p) drawPiece(piecesLayer, p, r, c);
    }
  }

  // 合法目标指示层
  const hintLayer = el('g', { id: 'moves-layer' }, ui.svg);
  for (const m of legalMoves) {
    const tx = boardX(m.to.c);
    const ty = boardY(m.to.r);
    const hasEnemy = Boolean(state.board[m.to.r][m.to.c]);
    if (hasEnemy) {
      const ring = el('circle', {
        cx: tx,
        cy: ty,
        r: PIECE_R + 2.5,
        fill: 'rgba(180, 35, 24, 0.1)',
        stroke: '#dc2626',
        'stroke-width': 3,
        cursor: 'pointer',
      }, hintLayer);
      ring.addEventListener('click', () => onSquareClick(m.to.r, m.to.c));
    } else {
      const hit = el('circle', {
        cx: tx,
        cy: ty,
        r: 20,
        fill: 'transparent',
        cursor: 'pointer',
      }, hintLayer);
      hit.addEventListener('click', () => onSquareClick(m.to.r, m.to.c));
      el('circle', {
        cx: tx,
        cy: ty,
        r: 6.8,
        fill: '#15803d',
        stroke: '#f0fdf4',
        'stroke-width': 1.8,
        'pointer-events': 'none',
        opacity: 0.92,
      }, hintLayer);
    }
  }
}

function renderPoolRow(container, side, pool) {
  container.innerHTML = '';
  for (const type of PIECE_ORDER) {
    const count = pool.counts[type] ?? 0;
    const chip = document.createElement('div');
    chip.className = `pool-chip ${side === SIDE.RED ? 'red' : 'black'}${count === 0 ? ' empty' : ''}`;
    chip.innerHTML = `<span class="glyph">${PIECE_LABELS[side][type]}</span><span class="count">×${count}</span>`;
    container.appendChild(chip);
  }
}

function getPublicHiddenPool(stateObj, side) {
  const pool = getUnrevealedPool(stateObj.board, side);
  // 对局进行中，已被对方暗吃但尚未公开揭示的棋子仍计入公开未知暗子池（防记牌器泄密）
  if (stateObj.status === 'playing') {
    const captor = side === SIDE.RED ? SIDE.BLACK : SIDE.RED;
    for (const item of stateObj.captured[captor]) {
      if (item.wasHidden) {
        pool.counts[item.realType] += 1;
        pool.total += 1;
      }
    }
  }
  return pool;
}

function groupByRealType(items, isPeeked) {
  const counts = new Map();
  for (const item of items) {
    counts.set(item.realType, (counts.get(item.realType) ?? 0) + 1);
  }
  const order = [...PIECE_ORDER, 'K'];
  const result = [];
  for (const type of order) {
    const count = counts.get(type) ?? 0;
    if (count > 0) {
      result.push({
        kind: 'face-up',
        side: items[0].side,
        realType: type,
        count,
        isPeeked,
      });
    }
  }
  return result;
}

function groupCaptured(list, peekHidden, gameOver) {
  if (list.length === 0) return [];
  if (gameOver) {
    return groupByRealType(list, false);
  }

  const revealed = list.filter((i) => !i.wasHidden);
  const hidden = list.filter((i) => i.wasHidden);
  const groups = [];

  if (revealed.length > 0) {
    groups.push(...groupByRealType(revealed, false));
  }
  if (hidden.length > 0) {
    if (peekHidden) {
      groups.push(...groupByRealType(hidden, true));
    } else {
      groups.push({
        kind: 'face-down',
        side: hidden[0].side,
        count: hidden.length,
        isPeeked: false,
      });
    }
  }
  return groups;
}

function renderCaptured(container, countEl, captorSide, list) {
  container.innerHTML = '';
  countEl.textContent = `${list.length} 子`;

  if (list.length === 0) {
    const empty = document.createElement('span');
    empty.className = 'tray-empty';
    empty.textContent = '暂无吃子';
    container.appendChild(empty);
    return;
  }

  const gameOver = state.status !== 'playing';
  const canPeek = captorSide === SIDE.RED || mode === 'pvp';
  const isPeeking = Boolean(peekTray[captorSide]) && canPeek && !gameOver;
  const groups = groupCaptured(list, isPeeking, gameOver);

  for (const g of groups) {
    const interactive = !gameOver && canPeek && (g.kind === 'face-down' || g.isPeeked);
    const node = document.createElement(interactive ? 'button' : 'div');
    if (interactive) node.type = 'button';

    node.className = [
      'tray-piece',
      g.side,
      g.kind,
      interactive ? 'peekable' : '',
      g.isPeeked ? 'peeked' : '',
    ].filter(Boolean).join(' ');

    if (g.kind === 'face-up') {
      const label = document.createElement('span');
      label.className = 'tray-glyph';
      label.textContent = PIECE_LABELS[g.side][g.realType];
      node.appendChild(label);
      node.title = g.isPeeked
        ? '已偷看的暗吃棋子（点击合回背面）'
        : (gameOver ? '对局已结束公开' : `明吃 ×${g.count}`);
    } else {
      node.setAttribute('aria-label', `${g.side === SIDE.RED ? '红方' : '黑方'}暗吃棋子 ${g.count} 个`);
      node.title = canPeek ? `暗吃棋子 ×${g.count}（点击偷看）` : `对方暗吃棋子 ×${g.count}`;
    }

    if (g.count > 1) {
      const badge = document.createElement('span');
      badge.className = 'tray-badge';
      badge.textContent = String(g.count);
      node.appendChild(badge);
    }

    if (interactive) {
      node.addEventListener('click', () => {
        peekTray[captorSide] = !peekTray[captorSide];
        renderSidebar();
      });
    }

    container.appendChild(node);
  }
}

function renderSidebar() {
  const redTurn = state.turn === SIDE.RED;
  ui.turnDot.className = `turn-dot${redTurn ? '' : ' black'}`;

  if (state.status === 'red_win') {
    ui.turnText.textContent = '红方胜！';
    ui.statusNote.textContent = '点击「新开一局」再来一盘。';
    ui.statusNote.className = 'status-note alert';
  } else if (state.status === 'black_win') {
    ui.turnText.textContent = '黑方胜！';
    ui.statusNote.textContent = '点击「新开一局」再来一盘。';
    ui.statusNote.className = 'status-note alert';
  } else if (aiThinking) {
    ui.turnText.textContent = 'AI 思考中…';
    ui.statusNote.textContent = 'AI 按剩余暗子期望值计算，不偷看暗子。';
    ui.statusNote.className = 'status-note';
  } else {
    ui.turnText.textContent = redTurn ? '红方行棋' : '黑方行棋';
    if (state.inCheck) {
      ui.statusNote.textContent = '将军！请立即应将。';
      ui.statusNote.className = 'status-note alert';
    } else if (selected) {
      const p = state.board[selected.r][selected.c];
      if (p && !p.revealed) {
        ui.statusNote.textContent = `暗子（按「${getPosLabel(p.side, p.posType)}」走第一步，落子后揭开）。`;
      } else if (p) {
        ui.statusNote.textContent = `已选「${getPieceLabel(p)}」，可走 ${legalMoves.length} 步。`;
      }
      ui.statusNote.className = 'status-note';
    } else {
      ui.statusNote.textContent = '点击己方棋子查看走法；暗子首次移动后自动翻开。';
      ui.statusNote.className = 'status-note';
    }
  }

  ui.moveCounter.textContent = `第 ${state.moveCount} 手`;
  ui.btnUndo.disabled = undoStack.length === 0 || aiThinking;
  ui.btnHint.disabled = state.status !== 'playing' || aiThinking;
  ui.difficultyRow.style.display = mode === 'ai' ? 'flex' : 'none';

  const blackPool = getPublicHiddenPool(state, SIDE.BLACK);
  const redPool = getPublicHiddenPool(state, SIDE.RED);
  ui.poolSummary.textContent = `黑${blackPool.total} · 红${redPool.total}`;
  renderPoolRow(ui.poolBlack, SIDE.BLACK, blackPool);
  renderPoolRow(ui.poolRed, SIDE.RED, redPool);

  renderCaptured(ui.capRed, ui.trayCountRed, SIDE.RED, state.captured.r);
  renderCaptured(ui.capBlack, ui.trayCountBlack, SIDE.BLACK, state.captured.b);

  if (state.history.length === 0) {
    ui.historyList.textContent = '尚未落子。';
  } else {
    const gameOver = state.status !== 'playing';
    const recent = state.history.slice(-10).reverse();
    ui.historyList.innerHTML = recent
      .map((m, idx) => {
        const no = state.history.length - idx;
        const sideLabel = m.side === SIDE.RED ? '红' : '黑';
        const name = PIECE_LABELS[m.side][m.realType];
        const flipText = m.wasHidden ? `揭开${name}` : name;
        const capText = m.captured
          ? (m.captured.wasHidden && !gameOver
              ? ' 吃暗子'
              : ` 吃${PIECE_LABELS[m.captured.side][m.captured.realType]}`)
          : '';
        return `<div>#${no} ${sideLabel}：${flipText} (${m.from.r},${m.from.c})→(${m.to.r},${m.to.c})${capText}</div>`;
      })
      .join('');
  }
}

function renderAll() {
  renderBoard();
  renderSidebar();
}

function commitMove(move) {
  undoStack.push(state);
  const prevState = state;
  state = applyMove(state, move);
  const lm = state.lastMove;

  selected = null;
  legalMoves = [];
  hintMove = null;
  flippedPieceId = lm.wasHidden ? lm.pieceId : null;

  if (state.status !== 'playing') {
    sound.playWin();
    showToast(state.status === 'red_win' ? '红方胜！' : '黑方胜！');
  } else if (state.inCheck) {
    sound.playCheck();
    showToast('将军！');
  } else if (lm.captured) {
    sound.playCapture();
  } else if (lm.wasHidden) {
    sound.playFlip();
  } else {
    sound.playMove();
  }

  renderAll();

  // 清除一次性的翻子动画标记
  if (prevState !== state && flippedPieceId !== null) {
    setTimeout(() => {
      flippedPieceId = null;
    }, 380);
  }

  if (mode === 'ai' && state.status === 'playing' && state.turn === SIDE.BLACK) {
    scheduleAiMove();
  }
}

function scheduleAiMove() {
  aiThinking = true;
  renderSidebar();
  setTimeout(() => {
    const move = chooseBestMove(state, SIDE.BLACK, difficulty);
    aiThinking = false;
    if (move && state.status === 'playing' && state.turn === SIDE.BLACK) {
      commitMove(move);
    } else {
      renderAll();
    }
  }, 240);
}

function onSquareClick(r, c) {
  if (state.status !== 'playing' || aiThinking) return;
  if (mode === 'ai' && state.turn !== SIDE.RED) return;

  // 若点击的是当前已选棋子的合法目标格，直接落子
  if (selected) {
    const targetMove = legalMoves.find((m) => m.to.r === r && m.to.c === c);
    if (targetMove) {
      commitMove(targetMove);
      return;
    }
  }

  const piece = state.board[r][c];
  if (piece && piece.side === state.turn) {
    if (selected && selected.r === r && selected.c === c) {
      selected = null;
      legalMoves = [];
    } else {
      selected = { r, c };
      legalMoves = getLegalMoves(state, r, c);
    }
    hintMove = null;
    renderAll();
  } else {
    selected = null;
    legalMoves = [];
    renderAll();
  }
}

function restartGame() {
  aiThinking = false;
  undoStack = [];
  selected = null;
  legalMoves = [];
  hintMove = null;
  flippedPieceId = null;
  peekTray = { r: false, b: false };
  state = createInitialState({
    revealedAdvisorElephantCrossRiver: ui.optCross.checked,
  });
  renderAll();
}

function handleUndo() {
  if (undoStack.length === 0 || aiThinking) return;
  if (mode === 'ai') {
    // 人机模式下一次回退到红方回合
    if (state.turn === SIDE.RED && undoStack.length >= 2) {
      undoStack.pop();
      state = undoStack.pop();
    } else {
      state = undoStack.pop();
    }
  } else {
    state = undoStack.pop();
  }
  selected = null;
  legalMoves = [];
  hintMove = null;
  flippedPieceId = null;
  if (!state.captured.r.some((i) => i.wasHidden)) peekTray.r = false;
  if (!state.captured.b.some((i) => i.wasHidden)) peekTray.b = false;
  renderAll();
}

function handleHint() {
  if (state.status !== 'playing' || aiThinking) return;
  const move = chooseBestMove(state, state.turn, 'normal');
  if (!move) return;
  selected = { ...move.from };
  legalMoves = getLegalMoves(state, move.from.r, move.from.c);
  hintMove = move;
  renderAll();
}

// 绑定事件
document.querySelectorAll('[data-mode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    mode = btn.dataset.mode;
    document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('active', b === btn));
    restartGame();
  });
});

document.querySelectorAll('[data-diff]').forEach((btn) => {
  btn.addEventListener('click', () => {
    difficulty = btn.dataset.diff;
    document.querySelectorAll('[data-diff]').forEach((b) => b.classList.toggle('active', b === btn));
  });
});

ui.optCross.addEventListener('change', () => {
  state = {
    ...state,
    options: {
      ...state.options,
      revealedAdvisorElephantCrossRiver: ui.optCross.checked,
    },
  };
  if (selected) {
    legalMoves = getLegalMoves(state, selected.r, selected.c);
  }
  renderAll();
});

ui.btnUndo.addEventListener('click', handleUndo);
ui.btnHint.addEventListener('click', handleHint);
ui.btnRestart.addEventListener('click', restartGame);

ui.btnSound.addEventListener('click', () => {
  sound.enabled = !sound.enabled;
  ui.btnSound.textContent = sound.enabled ? '音效：开' : '音效：关';
});

ui.btnRules.addEventListener('click', () => {
  ui.rulesModal.hidden = false;
});

ui.btnCloseRules.addEventListener('click', () => {
  ui.rulesModal.hidden = true;
});

ui.rulesModal.addEventListener('click', (e) => {
  if (e.target === ui.rulesModal) ui.rulesModal.hidden = true;
});

renderAll();
