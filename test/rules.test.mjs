import assert from 'node:assert/strict';
import {
  SIDE,
  createEmptyBoard,
  createInitialState,
  getLegalMoves,
  getAllLegalMoves,
  applyMove,
  getUnrevealedPool,
  isKingsFacing,
} from '../js/rules.js';
import { chooseBestMove } from '../js/ai.js';

// 1. 初始布子校验：32 枚棋子，帅将明子，其余 30 枚暗子且配比严格正确
{
  const state = createInitialState();
  let total = 0;
  let revealed = 0;
  let hidden = 0;
  for (let r = 0; r < 10; r += 1) {
    for (let c = 0; c < 9; c += 1) {
      const p = state.board[r][c];
      if (!p) continue;
      total += 1;
      if (p.revealed) revealed += 1;
      else hidden += 1;
    }
  }
  assert.equal(total, 32, '应有 32 枚棋子');
  assert.equal(revealed, 2, '仅帅将应为明子');
  assert.equal(hidden, 30, '其余 30 枚应为暗子');
  assert.equal(state.board[9][4].realType, 'K');
  assert.equal(state.board[0][4].realType, 'K');

  const redPool = getUnrevealedPool(state.board, SIDE.RED);
  const blackPool = getUnrevealedPool(state.board, SIDE.BLACK);
  assert.equal(redPool.total, 15);
  assert.equal(blackPool.total, 15);
  assert.deepEqual(redPool.counts, { R: 2, H: 2, C: 2, A: 2, E: 2, P: 5 });
  assert.deepEqual(blackPool.counts, { R: 2, H: 2, C: 2, A: 2, E: 2, P: 5 });
}

// 2. 暗子按所在初始格 posType 行棋，移动后翻开
{
  const state = createInitialState();
  // 红方 (9,0) 车位暗子，前两格为空，应可向前走 (8,0) 和 (7,0)
  const rookMoves = getLegalMoves(state, 9, 0);
  const rookTargets = rookMoves.map((m) => `${m.to.r},${m.to.c}`);
  assert.ok(rookTargets.includes('8,0'), '车位暗子应可走 (8,0)');
  assert.ok(rookTargets.includes('7,0'), '车位暗子应可走 (7,0)');
  assert.equal(state.board[9][0].revealed, false);

  const afterMove = applyMove(state, { from: { r: 9, c: 0 }, to: { r: 8, c: 0 } });
  assert.equal(afterMove.board[8][0].revealed, true, '暗子落子后应揭开');
  assert.equal(afterMove.board[9][0], null);
  assert.equal(afterMove.turn, SIDE.BLACK);

  // 红方 (7,1) 炮位暗子，应可直接隔 (2,1) 炮架吃掉 (0,1) 暗子
  const cannonMoves = getLegalMoves(state, 7, 1);
  const cannonTargets = cannonMoves.map((m) => `${m.to.r},${m.to.c}`);
  assert.ok(cannonTargets.includes('0,1'), '炮位暗子应可隔子打 (0,1)');
}

// 3. 揭开的士 / 相过河规则（默认允许过河，关闭时受限）
{
  const board = createEmptyBoard();
  board[9][4] = { id: 1, side: SIDE.RED, posType: 'K', realType: 'K', revealed: true };
  board[0][3] = { id: 2, side: SIDE.BLACK, posType: 'K', realType: 'K', revealed: true };
  // 已揭开的红仕放在 (7,3)（九宫顶边），开启过河后可走到 (6,2) 与 (6,4)
  board[7][3] = { id: 3, side: SIDE.RED, posType: 'A', realType: 'A', revealed: true };
  // 已揭开的红相放在 (5,2)（河边），开启过河后可跨河走到 (3,0) 与 (3,4)
  board[5][2] = { id: 4, side: SIDE.RED, posType: 'E', realType: 'E', revealed: true };

  const crossOn = {
    board,
    turn: SIDE.RED,
    options: { revealedAdvisorElephantCrossRiver: true },
    history: [],
    captured: { r: [], b: [] },
    status: 'playing',
    inCheck: false,
    lastMove: null,
    moveCount: 0,
  };
  const aOn = getLegalMoves(crossOn, 7, 3).map((m) => `${m.to.r},${m.to.c}`);
  assert.ok(aOn.includes('6,2'), '开启过河后揭开仕可走出九宫');
  const eOn = getLegalMoves(crossOn, 5, 2).map((m) => `${m.to.r},${m.to.c}`);
  assert.ok(eOn.includes('3,4'), '开启过河后揭开相可过河');

  const crossOff = { ...crossOn, options: { revealedAdvisorElephantCrossRiver: false } };
  const aOff = getLegalMoves(crossOff, 7, 3).map((m) => `${m.to.r},${m.to.c}`);
  assert.ok(!aOff.includes('6,2'), '关闭过河后仕不可出九宫');
  const eOff = getLegalMoves(crossOff, 5, 2).map((m) => `${m.to.r},${m.to.c}`);
  assert.ok(!eOff.includes('3,4'), '关闭过河后相不可过河');
}

// 4. 将帅照面与送将必须被禁止
{
  const board = createEmptyBoard();
  board[9][4] = { id: 1, side: SIDE.RED, posType: 'K', realType: 'K', revealed: true };
  board[0][4] = { id: 2, side: SIDE.BLACK, posType: 'K', realType: 'K', revealed: true };
  // 红车挡在中间 (5,4)，不可横向离开导致将帅照面
  board[5][4] = { id: 3, side: SIDE.RED, posType: 'R', realType: 'R', revealed: true };

  const state = {
    board,
    turn: SIDE.RED,
    options: { revealedAdvisorElephantCrossRiver: true },
    history: [],
    captured: { r: [], b: [] },
    status: 'playing',
    inCheck: false,
    lastMove: null,
    moveCount: 0,
  };
  assert.equal(isKingsFacing(board), false);
  const rMoves = getLegalMoves(state, 5, 4).map((m) => `${m.to.r},${m.to.c}`);
  assert.ok(!rMoves.includes('5,3'), '挡路红车横向移开会导致将帅照面，应被禁止');
  assert.ok(rMoves.includes('4,4'), '沿中线纵向移动保持阻隔应合法');
}

// 5. AI 三种难度均能返回合法走法
{
  const state = createInitialState();
  const legalKeys = new Set(
    getAllLegalMoves(state, SIDE.RED).map((m) => `${m.from.r},${m.from.c}->${m.to.r},${m.to.c}`)
  );
  for (const diff of ['easy', 'normal', 'hard']) {
    const move = chooseBestMove(state, SIDE.RED, diff);
    assert.ok(move, `AI (${diff}) 必须返回一步走法`);
    const key = `${move.from.r},${move.from.c}->${move.to.r},${move.to.c}`;
    assert.ok(legalKeys.has(key), `AI (${diff}) 返回走法必须合法: ${key}`);
  }
}

console.log('OK: 揭棋规则与 AI 全部 5 组单元测试通过。');
