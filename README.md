# 中国象棋 · 揭棋 (Jieqi)

一个零外部依赖、开箱即玩的 **中国象棋 · 揭棋** Web App，属于 [Luma Orbit](https://github.com/luma-orbit) 独立小应用集合。

**在线试玩：https://orbit.limingyue.cloud/jieqi/**

## 运行效果

<table>
  <tr>
    <th align="center">桌面端（横屏）</th>
    <th align="center">移动端（竖屏）</th>
  </tr>
  <tr>
    <td align="center" width="72%">
      <img src="./docs/screenshot-desktop.png" alt="中国象棋 · 揭棋桌面端运行效果" width="100%" />
    </td>
    <td align="center" width="28%">
      <img src="./docs/screenshot-mobile.png" alt="中国象棋 · 揭棋移动端运行效果" width="240" />
    </td>
  </tr>
</table>

## 核心特性

- **标准揭棋规则**：红「帥」与黑「將」固定明子，其余 30 枚棋子打乱背面朝上放置；暗子第一步按所在初始格原棋子走法移动并自动翻开。默认开启主流规则（**揭开的士/仕与相/象允许过河走遍全盘**），可在界面随时切换；禁止送将与将帅照面，将死或困毙判负。
- **无字雕刻木质背面**：采用红木 / 乌木双色同心旋纹 + 简洁几何徽记 SVG 背面，无文字但红黑辨识度高；翻子原地居中翻转。
- **桌面明暗吃子盘（自动分组角标）**：黑方/红方吃子盘分别位于棋盘上下两侧，保留**明吃正面、暗吃背面**，并自动按棋子类型 / 暗子堆分组在**右上角标出个数**（如 2 枚暗子显示角标 `2`）；点击自己吃掉的暗子堆可随时展开偷看（带金色虚线环标记），再次点击合回背面，对局结束后全部自动公开。
- **公平期望值 AI**：内置入门 / 标准 / 大师 3 档 Alpha-Beta AI，仅根据公开剩余暗子池的概率期望估值，**不偷看暗子真实身份**。
- **记牌器与防泄密日志**：实时统计未揭开暗子池（对手已暗吃但未公开的棋子继续计入未知池），走法记录对局中仅显示「吃暗子」。
- **双人同屏 & 辅助功能**：支持 `人机对战` / `双人同屏`、悔棋、AI 提示、规则说明弹窗，以及 **Web Audio API 合成**的木棋落盘 / 翻子 / 吃子 / 将军 / 胜负音效。
- **零依赖**：纯原生 HTML / CSS / ES Modules + SVG，无任何 npm 或 CDN 运行时依赖，适配手机与桌面端。

## 目录结构

```text
jieqi/
├── index.html          # 页面结构（棋盘、桌面上下吃子盘、侧栏与规则弹窗）
├── styles.css          # 新中式温润木纹样式与响应式布局
├── js/
│   ├── rules.js        # 纯逻辑揭棋规则引擎（零 DOM 依赖，兼容 Node 与浏览器）
│   ├── ai.js           # 期望值 Alpha-Beta AI
│   ├── sound.js        # Web Audio API 木质音效合成
│   └── app.js          # SVG 棋盘渲染、交互与状态控制
├── docs/
│   ├── screenshot-desktop.png  # 桌面端（横屏）运行效果
│   └── screenshot-mobile.png   # 移动端（竖屏）运行效果
├── test/
│   └── rules.test.mjs  # 5 组规则与 AI 单元测试
├── .nojekyll
└── README.md
```

## 本地运行与测试

由于使用了原生 ES Modules，本地预览请通过静态 HTTP 服务打开：

```bash
# 本地启动预览
python3 -m http.server 8000
# 浏览器访问 http://localhost:8000/

# 运行规则与 AI 单元测试（需 Node.js 18+）
node test/rules.test.mjs
```
