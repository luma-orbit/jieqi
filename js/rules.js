/**
 * 中国象棋 · 揭棋 (Jieqi) 纯逻辑规则引擎
 * 零 DOM 依赖，同时兼容浏览器 ESM 与 Node.js 测试
 */

export const ROWS = 10;
export const COLS = 9;

export const SIDE = {
  RED: 'r',
  BLACK: 'b',
};

export const PIECE_LABELS = {
  r: { K: '帥', A: '仕', E: '相', H: '傌', R: '俥', C: '炮', P: '兵' },
  b: { K: '將', A: '士', E: '象', H: '馬', R: '車', C: '砲', P: '卒' },
};

export const PIECE_ORDER = ['R', 'H', 'C', 'A', 'E', 'P'];

export const DEFAULT_OPTIONS = {
  revealedAdvisorElephantCrossRiver: true,
};

// 标准开局 15 个非将帅位置（按红黑分别定义）
const NON_KING_SLOTS = {
  b: [
    [0, 0, 'R'], [0, 1, 'H'], [0, 2, 'E'], [0, 3, 'A'], [0, 5, 'A'], [0, 6, 'E'], [0, 7, 'H'], [0, 8, 'R'],
    [2, 1, 'C'], [2, 7, 'C'],
    [3, 0, 'P'], [3, 2, 'P'], [3, 4, 'P'], [3, 6, 'P'], [3, 8, 'P'],
  ],
  r: [
    [9, 0, 'R'], [9, 1, 'H'], [9, 2, 'E'], [9, 3, 'A'], [9, 5, 'A'], [9, 6, 'E'], [9, 7, 'H'], [9, 8, 'R'],
    [7, 1, 'C'], [7, 7, 'C'],
    [6, 0, 'P'], [6, 2, 'P'], [6, 4, 'P'], [6, 6, 'P'], [6, 8, 'P'],
  ],
};

const POOL_TEMPLATE = ['R', 'R', 'H', 'H', 'E', 'E', 'A', 'A', 'C', 'C', 'P', 'P', 'P', 'P', 'P'];

export function opponent(side) {
  return side === SIDE.RED ? SIDE.BLACK : SIDE.RED;
}

export function inBounds(r, c) {
  return r >= 0 && r < ROWS && c >= 0 && c < COLS;
}

export function inPalace(r, c, side) {
  if (c < 3 || c > 5) return false;
  return side === SIDE.RED ? r >= 7 && r <= 9 : r >= 0 && r <= 2;
}

export function hasCrossedRiver(r, side) {
  return side === SIDE.RED ? r <= 4 : r >= 5;
}

export function shuffle(arr, rng = Math.random) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function createEmptyBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
}

export function cloneBoard(board) {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

export function createInitialState(options = {}, rng = Math.random) {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const board = createEmptyBoard();
  let nextId = 1;

  // 帅、将固定明子
  board[0][4] = { id: nextId++, side: SIDE.BLACK, posType: 'K', realType: 'K', revealed: true };
  board[9][4] = { id: nextId++, side: SIDE.RED, posType: 'K', realType: 'K', revealed: true };

  // 其余 30 子随机盖放
  for (const side of [SIDE.BLACK, SIDE.RED]) {
    const realTypes = shuffle(POOL_TEMPLATE, rng);
    const slots = NON_KING_SLOTS[side];
    for (let i = 0; i < slots.length; i += 1) {
      const [r, c, posType] = slots[i];
      board[r][c] = {
        id: nextId++,
        side,
        posType,
        realType: realTypes[i],
        revealed: false,
      };
    }
  }

  return {
    board,
    turn: SIDE.RED,
    options: opts,
    history: [],
    captured: { r: [], b: [] }, // captured.r 表示红方吃掉的黑子
    status: 'playing', // 'playing' | 'red_win' | 'black_win'
    inCheck: false,
    lastMove: null,
    moveCount: 0,
  };
}

export function getEffectiveType(piece) {
  return piece.revealed ? piece.realType : piece.posType;
}

export function findKing(board, side) {
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const p = board[r][c];
      if (p && p.side === side && p.realType === 'K') {
        return { r, c };
      }
    }
  }
  return null;
}

export function isKingsFacing(board) {
  const rk = findKing(board, SIDE.RED);
  const bk = findKing(board, SIDE.BLACK);
  if (!rk || !bk || rk.c !== bk.c) return false;
  const minR = Math.min(rk.r, bk.r);
  const maxR = Math.max(rk.r, bk.r);
  for (let r = minR + 1; r < maxR; r += 1) {
    if (board[r][rk.c]) return false;
  }
  return true;
}

/**
 * 计算单枚棋子的伪合法走法（暂不考虑自将与将帅照面）
 */
export function getPseudoMoves(board, r, c, options = DEFAULT_OPTIONS) {
  const piece = board[r][c];
  if (!piece) return [];

  const side = piece.side;
  const type = getEffectiveType(piece);
  const allowCross = Boolean(piece.revealed && options.revealedAdvisorElephantCrossRiver);
  const moves = [];

  const tryPush = (nr, nc) => {
    if (!inBounds(nr, nc)) return;
    const target = board[nr][nc];
    if (!target || target.side !== side) {
      moves.push({ from: { r, c }, to: { r: nr, c: nc } });
    }
  };

  switch (type) {
    case 'K': {
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nr = r + dr;
        const nc = c + dc;
        if (inPalace(nr, nc, side)) tryPush(nr, nc);
      }
      break;
    }

    case 'A': {
      for (const [dr, dc] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const nr = r + dr;
        const nc = c + dc;
        if (!inBounds(nr, nc)) continue;
        // 暗子仕/士或关闭过河时，限制在己方九宫；揭开后默认允许走遍全盘
        if (allowCross || inPalace(nr, nc, side)) {
          tryPush(nr, nc);
        }
      }
      break;
    }

    case 'E': {
      for (const [dr, dc] of [[2, 2], [2, -2], [-2, 2], [-2, -2]]) {
        const nr = r + dr;
        const nc = c + dc;
        const eyeR = r + dr / 2;
        const eyeC = c + dc / 2;
        if (!inBounds(nr, nc)) continue;
        if (board[eyeR][eyeC]) continue; // 塞象眼
        // 暗子相/象或关闭过河时，不能过河；揭开后默认允许过河
        if (!allowCross && hasCrossedRiver(nr, side)) continue;
        tryPush(nr, nc);
      }
      break;
    }

    case 'H': {
      const horseSteps = [
        [-2, -1, -1, 0], [-2, 1, -1, 0],
        [2, -1, 1, 0], [2, 1, 1, 0],
        [-1, -2, 0, -1], [1, -2, 0, -1],
        [-1, 2, 0, 1], [1, 2, 0, 1],
      ];
      for (const [dr, dc, lr, lc] of horseSteps) {
        const nr = r + dr;
        const nc = c + dc;
        if (!inBounds(nr, nc)) continue;
        if (board[r + lr][c + lc]) continue; // 蹩马腿
        tryPush(nr, nc);
      }
      break;
    }

    case 'R': {
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        let nr = r + dr;
        let nc = c + dc;
        while (inBounds(nr, nc)) {
          const target = board[nr][nc];
          if (!target) {
            moves.push({ from: { r, c }, to: { r: nr, c: nc } });
          } else {
            if (target.side !== side) {
              moves.push({ from: { r, c }, to: { r: nr, c: nc } });
            }
            break;
          }
          nr += dr;
          nc += dc;
        }
      }
      break;
    }

    case 'C': {
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        let nr = r + dr;
        let nc = c + dc;
        let jumped = false;
        while (inBounds(nr, nc)) {
          const target = board[nr][nc];
          if (!jumped) {
            if (!target) {
              moves.push({ from: { r, c }, to: { r: nr, c: nc } });
            } else {
              jumped = true;
            }
          } else if (target) {
            if (target.side !== side) {
              moves.push({ from: { r, c }, to: { r: nr, c: nc } });
            }
            break;
          }
          nr += dr;
          nc += dc;
        }
      }
      break;
    }

    case 'P': {
      const forward = side === SIDE.RED ? -1 : 1;
      tryPush(r + forward, c);
      if (hasCrossedRiver(r, side)) {
        tryPush(r, c - 1);
        tryPush(r, c + 1);
      }
      break;
    }

    default:
      break;
  }

  return moves;
}

export function isSquareAttacked(board, targetR, targetC, attackerSide, options = DEFAULT_OPTIONS) {
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const p = board[r][c];
      if (!p || p.side !== attackerSide) continue;
      const moves = getPseudoMoves(board, r, c, options);
      for (const m of moves) {
        if (m.to.r === targetR && m.to.c === targetC) return true;
      }
    }
  }
  return false;
}

export function isInCheck(board, side, options = DEFAULT_OPTIONS) {
  const king = findKing(board, side);
  if (!king) return true;
  if (isKingsFacing(board)) return true;
  return isSquareAttacked(board, king.r, king.c, opponent(side), options);
}

/**
 * 判断某步移动执行后的棋盘是否对行棋方安全（不被将军且不触发将帅照面）
 */
function simulateMoveBoard(board, move) {
  const next = cloneBoard(board);
  const piece = next[move.from.r][move.from.c];
  next[move.from.r][move.from.c] = null;
  piece.revealed = true;
  next[move.to.r][move.to.c] = piece;
  return next;
}

export function getLegalMoves(state, r, c) {
  const piece = state.board[r][c];
  if (!piece || piece.side !== state.turn || state.status !== 'playing') return [];
  const pseudo = getPseudoMoves(state.board, r, c, state.options);
  return pseudo.filter((move) => {
    const after = simulateMoveBoard(state.board, move);
    return !isInCheck(after, piece.side, state.options);
  });
}

export function getAllLegalMoves(state, side = state.turn) {
  if (state.status !== 'playing') return [];
  const all = [];
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const p = state.board[r][c];
      if (!p || p.side !== side) continue;
      const pseudo = getPseudoMoves(state.board, r, c, state.options);
      for (const move of pseudo) {
        const after = simulateMoveBoard(state.board, move);
        if (!isInCheck(after, side, state.options)) {
          all.push(move);
        }
      }
    }
  }
  return all;
}

export function applyMove(state, move) {
  const board = cloneBoard(state.board);
  const moving = board[move.from.r][move.from.c];
  if (!moving) throw new Error(`Invalid move: empty source (${move.from.r},${move.from.c})`);

  const target = board[move.to.r][move.to.c];
  const wasHidden = !moving.revealed;
  const capturedRecord = target
    ? {
        id: target.id,
        side: target.side,
        posType: target.posType,
        realType: target.realType,
        wasHidden: !target.revealed,
      }
    : null;

  board[move.from.r][move.from.c] = null;
  moving.revealed = true;
  board[move.to.r][move.to.c] = moving;

  const captured = {
    r: [...state.captured.r],
    b: [...state.captured.b],
  };
  if (capturedRecord) {
    captured[moving.side].push(capturedRecord);
  }

  const nextTurn = opponent(state.turn);
  const moveEntry = {
    from: { ...move.from },
    to: { ...move.to },
    side: moving.side,
    pieceId: moving.id,
    posType: moving.posType,
    realType: moving.realType,
    wasHidden,
    captured: capturedRecord,
  };

  const nextState = {
    board,
    turn: nextTurn,
    options: state.options,
    history: [...state.history, moveEntry],
    captured,
    status: 'playing',
    inCheck: false,
    lastMove: moveEntry,
    moveCount: state.moveCount + 1,
  };

  // 判断对方是否被将死/困毙
  const opponentKing = findKing(board, nextTurn);
  if (!opponentKing) {
    nextState.status = moving.side === SIDE.RED ? 'red_win' : 'black_win';
    nextState.inCheck = false;
    return nextState;
  }

  nextState.inCheck = isInCheck(board, nextTurn, state.options);
  const nextMoves = getAllLegalMoves(nextState, nextTurn);
  if (nextMoves.length === 0) {
    // 象棋/揭棋规则：无子可走（困毙或将死）均判负
    nextState.status = moving.side === SIDE.RED ? 'red_win' : 'black_win';
  }

  return nextState;
}

/**
 * 撤销 n 步棋（纯函数：从初始快照或历史重放；为简化保存 snapshot 栈亦可，这里由 app 维护 undoStack）
 */
export function getUnrevealedPool(board, side) {
  const counts = { R: 0, H: 0, C: 0, A: 0, E: 0, P: 0 };
  let total = 0;
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const p = board[r][c];
      if (p && p.side === side && !p.revealed) {
        counts[p.realType] += 1;
        total += 1;
      }
    }
  }
  return { counts, total };
}

export function getPieceLabel(piece) {
  return PIECE_LABELS[piece.side][piece.realType];
}

export function getPosLabel(side, posType) {
  return PIECE_LABELS[side][posType];
}
