/**
 * 揭棋 (Jieqi) 期望值 Alpha-Beta AI
 * - 明子：采用揭棋修正分值（士相揭开后默认可过河，价值高于传统象棋）
 * - 暗子：按己方/敌方剩余未揭开暗子池的期望均值动态估值，绝不作弊偷看暗子真实身份
 */

import {
  ROWS,
  COLS,
  SIDE,
  opponent,
  hasCrossedRiver,
  getAllLegalMoves,
  getUnrevealedPool,
  isInCheck,
  cloneBoard,
} from './rules.js';

const BASE_VALUES = {
  K: 100000,
  R: 900,
  C: 480,
  H: 420,
  A: 240,
  E: 240,
  P: 110,
};

function getRevealedValue(type, r, c, side, options) {
  let val = BASE_VALUES[type] ?? 0;

  if (type === 'P') {
    const crossed = hasCrossedRiver(r, side);
    if (crossed) {
      val = 210;
      const advancement = side === SIDE.RED ? 4 - r : r - 5;
      val += advancement * 12;
      if (c >= 3 && c <= 5) val += 18;
    } else {
      val = 100;
      const step = side === SIDE.RED ? 6 - r : r - 3;
      val += Math.max(0, step) * 8;
    }
  } else if (type === 'A' || type === 'E') {
    if (!options.revealedAdvisorElephantCrossRiver) {
      val = type === 'A' ? 180 : 170;
    } else if (hasCrossedRiver(r, side)) {
      val += 28;
    }
  } else if (type === 'H') {
    // 靠中间的马更灵活
    const centerDist = Math.abs(c - 4);
    val += (4 - centerDist) * 7;
    if (hasCrossedRiver(r, side)) val += 22;
  } else if (type === 'C') {
    // 中路炮加成
    if (c === 4) val += 24;
    else if (c === 3 || c === 5) val += 10;
  } else if (type === 'R') {
    if (hasCrossedRiver(r, side)) val += 30;
    if (c >= 2 && c <= 6) val += 10;
  }

  return val;
}

function getExpectedHiddenValue(pool) {
  if (pool.total === 0) return 0;
  let sum = 0;
  for (const [type, count] of Object.entries(pool.counts)) {
    if (count === 0) continue;
    // 暗子平均期望按基础价值计算，兵稍微高估一点（有机会过河）
    const base = type === 'P' ? 140 : BASE_VALUES[type];
    sum += base * count;
  }
  return sum / pool.total;
}

function evaluateBoard(board, side, options) {
  const myPool = getUnrevealedPool(board, side);
  const oppPool = getUnrevealedPool(board, opponent(side));
  const myHiddenExp = getExpectedHiddenValue(myPool);
  const oppHiddenExp = getExpectedHiddenValue(oppPool);

  let score = 0;
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const p = board[r][c];
      if (!p) continue;
      let val;
      if (p.revealed) {
        val = getRevealedValue(p.realType, r, c, p.side, options);
      } else {
        const exp = p.side === side ? myHiddenExp : oppHiddenExp;
        // 未翻开的暗子给一个小折价（鼓励翻子获取确定行动力），但炮/车位暗子略微保值
        const slotBonus = p.posType === 'R' ? 22 : p.posType === 'C' ? 16 : p.posType === 'H' ? 10 : 0;
        val = exp * 0.92 + slotBonus;
      }
      score += p.side === side ? val : -val;
    }
  }
  return score;
}

function scoreMoveForOrdering(board, move, options, side) {
  const target = board[move.to.r][move.to.c];
  const moving = board[move.from.r][move.from.c];
  let order = 0;
  if (target) {
    const victimVal = target.revealed ? BASE_VALUES[target.realType] : 340;
    const attackerVal = moving.revealed ? BASE_VALUES[moving.realType] : 320;
    order += 10000 + victimVal * 10 - attackerVal;
  }
  if (!moving.revealed) {
    order += 60; // 适度鼓励翻开暗子
  }
  if (options.revealedAdvisorElephantCrossRiver && moving.revealed && (moving.realType === 'A' || moving.realType === 'E')) {
    order += 20;
  }
  if (move.to.c === 4 && moving.side === side) order += 10;
  return order;
}

function applyFast(board, move) {
  const moving = board[move.from.r][move.from.c];
  const captured = board[move.to.r][move.to.c];
  const wasRevealed = moving.revealed;

  board[move.from.r][move.from.c] = null;
  moving.revealed = true;
  board[move.to.r][move.to.c] = moving;

  return { moving, captured, wasRevealed };
}

function undoFast(board, move, record) {
  record.moving.revealed = record.wasRevealed;
  board[move.from.r][move.from.c] = record.moving;
  board[move.to.r][move.to.c] = record.captured;
}

function makeTempState(board, turn, options) {
  return { board, turn, options, status: 'playing' };
}

function negamax(board, depth, alpha, beta, turn, options, deadline) {
  if (depth === 0 || Date.now() > deadline) {
    return evaluateBoard(board, turn, options);
  }

  const moves = getAllLegalMoves(makeTempState(board, turn, options), turn);
  if (moves.length === 0) {
    return -90000 - depth * 100;
  }

  moves.sort(
    (a, b) =>
      scoreMoveForOrdering(board, b, options, turn) -
      scoreMoveForOrdering(board, a, options, turn)
  );

  let best = -Infinity;
  for (const move of moves) {
    const rec = applyFast(board, move);
    const val = -negamax(board, depth - 1, -beta, -alpha, opponent(turn), options, deadline);
    undoFast(board, move, rec);

    if (val > best) best = val;
    if (val > alpha) alpha = val;
    if (alpha >= beta) break;
  }

  return best;
}

/**
 * 为指定行棋方选择一步合法走法
 * @param {object} state 游戏状态
 * @param {'r'|'b'} aiSide AI 执子方
 * @param {'easy'|'normal'|'hard'} difficulty 难度
 */
export function chooseBestMove(state, aiSide = state.turn, difficulty = 'normal') {
  const moves = getAllLegalMoves({ ...state, turn: aiSide }, aiSide);
  if (moves.length === 0) return null;
  if (moves.length === 1) return moves[0];

  const cfg = {
    easy: { depth: 1, jitter: 160, timeMs: 300 },
    normal: { depth: 2, jitter: 28, timeMs: 900 },
    hard: { depth: 3, jitter: 6, timeMs: 1800 },
  }[difficulty] ?? { depth: 2, jitter: 28, timeMs: 900 };

  const board = cloneBoard(state.board);
  const deadline = Date.now() + cfg.timeMs;

  moves.sort(
    (a, b) =>
      scoreMoveForOrdering(board, b, state.options, aiSide) -
      scoreMoveForOrdering(board, a, state.options, aiSide)
  );

  let bestMove = moves[0];
  let bestScore = -Infinity;

  for (const move of moves) {
    const rec = applyFast(board, move);
    let score = -negamax(
      board,
      cfg.depth - 1,
      -Infinity,
      Infinity,
      opponent(aiSide),
      state.options,
      deadline
    );

    // 将军小加分
    if (isInCheck(board, opponent(aiSide), state.options)) {
      score += 35;
    }

    undoFast(board, move, rec);

    // 加入轻微扰动避免每局走法完全僵化
    if (cfg.jitter > 0) {
      score += (Math.random() - 0.5) * cfg.jitter;
    }

    if (score > bestScore) {
      bestScore = score;
      bestMove = move;
    }

    if (Date.now() > deadline && bestScore > -Infinity) break;
  }

  return bestMove;
}
