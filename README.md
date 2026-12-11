# LTES · 认知涌现可视化（M0 纯前端原型）

用原生 HTML + CSS + JavaScript（ES2020+，无框架、无图形库）做的一个离线单页原型：把"输入痕迹 → 获得点 → 输出与支点"的结构如实呈现，支点由连接密度自动显形，隐性点弱化呈现，回看模式按时间轴并置。

这是一个**离线可运行、零外部依赖、数据只存在本机**的单页原型：双击 `index.html` 就能用，没有账号、没有后端、没有网络请求，也没有排行榜。

> 产品定位：向内呈现工具，面向用户自己。模型不声称拥有"正确权重"，所有参数都是你的**当前主观配置**；分数/占比用于自我觉察，不用于评价或比较，也不预测任何节点的未来。

---

## 快速开始

**方式一：直接打开（推荐验证离线能力）**

```bash
# Linux
xdg-open index.html
# macOS
open index.html
# Windows：双击 index.html
```

**方式二：起一个本地静态服务（使用 localStorage 实时保存时必须）**

```bash
cd ltes-prototype
python3 -m http.server 8000
# 浏览器访问 http://localhost:8000
```

> 本地目录实时保存基于 File System Access API（如需）；本原型数据仅用 localStorage。

首次打开建议点一次「新建记录」，创建源头 → 获得点（无上级时自动生成隐性点占位）→ 建立关联边，即可看到节点、边、隐性点与"未定 X%"标注。

推荐浏览器：Chrome / Edge / Firefox / Safari 近两年版本。不支持 IE。

---

## 目录结构

```
ltes-prototype/
├── index.html              # 单页骨架：主视图 / 记录 / 回看 / 设置 + 弹窗 / toast
├── css/
│   ├── base.css            # 设计 token、reset、排版、布局、响应式（对齐 LRAS）
│   └── components.css      # 卡片、表单、按钮、弹窗 / toast 及 LTES 专属样式
├── js/
│   ├── util.js             # id / 数值 / 时间 / HTML 转义等工具
│   ├── model.js            # NodeModel / EdgeModel：节点与边构造、校验
│   ├── calc.js             # 纯领域函数：SnapshotInheritor、DensityCalculator、
│   │                       #   DomainWeightCalculator、ImplicitResolver
│   ├── store.js            # defaults、StateStore（发布订阅）、localStorage（键前缀 ltes_）、导入/导出
│   ├── fs-sync.js          # File System Access API：目录授权、句柄持久化、实时写入 ltes-data.json
│   ├── commands.js         # createSource / createAcquisition / createOutput / createEdge / updateSettings / importState
│   ├── selectors.js        # getDensity / getPivotNodes / getDomainWeights / getFilteredTree / getNodeDetail / getReplayData
│   ├── layout.js           # LayoutEngine：无中心弱层级力导向布局 + 贝塞尔路径
│   ├── render.js           # SvgRenderer、领域占比 SVG 环形图、回看数据组装、TOKENS
│   ├── bindings.js         # 事件绑定、refresh 编排派生视图
│   ├── demoData.js         # 示例数据集（与 data/demo-data.json 同源）
│   └── app.js              # 组装：store + core + 启动
├── tests/
│   ├── model.test.js
│   ├── calc.test.js
│   └── store.test.js
├── data/
│   └── demo-data.json     # 示例数据集（与 js/demoData.js 同源）
├── date/
│   ├── demo-data.json     # 示例数据副本（便于绑定本地目录时对照）
│   └── ltes-data.json     # 实时同步写入的文件（绑定该目录后生成）
├── package.json            # 仅提供 npm test / npm run check，无依赖
└── docs/
    └── 原型说明.md
```

没有构建步骤，没有 `node_modules`，没有 CDN。所有脚本用传统 `<script>` 引入，保证 `file://` 双击可用（ES module 在 `file://` 下会被 CORS 拦截）。

### 开发与测试

```bash
# 语法检查
for f in js/*.js tests/*.js; do node --check "$f"; done

# 纯函数测试（零依赖）
npm test
# 或
node tests/model.test.js && node tests/calc.test.js && node tests/store.test.js
```

---

## 视图与功能（P0 F1–F9）

- **主视图**：结构画布（无中心弱层级力导向布局 + 贝塞尔边）+ 节点详情侧栏 + 领域占比派生区；支持“离散程度”三档（紧凑/均衡/松散）与缩放；筛选（领域/类型）与操作按钮按 LRAS 的顶部操作条节奏布置。
- **记录**：创建源头（三要素必填）、获得点/输出（inputRefs 多选，无上级时自动生成隐性点占位，创建不被阻断）。
- **关联边**：任意两节点，关系注释 必填；跨领域自动标记；以隐性点为端点的显性边触发接通（虚线转实线，resolvedAt/resolvedByEdgeId 记录）。
- **回看**：选择显形支点，按时间轴并置创建时间、之前输入痕迹、之后连接上来的经历与著作；隐性点创建/接通时间并置。
- **设置**：默认权重（source 1 / output 2 / acquisition 3）、隐性点权重（0.1）、支点阈值（edgeCount 2 / crossDomainEdgeCount 1 / citedByCount 1）、继承策略（average 第一版固定）。
- **导入/导出**：JSON 导出/导入（schema `ltes-m0`）。

## 示例数据

主视图操作栏提供「载入示例数据」：用内置示例数据集替换当前数据（含一个已接通的隐性点与一个未接通的隐性点，可看到"未定 X%"标注）。`data/demo-data.json` 是同一数据集的静态文件版本，可用于导入体验或对照。

## 数据与隐私

- 全部数据存放在浏览器 **localStorage**，键名 `ltes_data`（键前缀 `ltes_`）。
- 持久化内容：`{ nodes, edges, settings, schemaVersion }`；`ui` 不持久化；密度、占比、支点为派生数据，不入持久化。
- 可选：在「04 设置 → 本地目录实时保存」中授权一个本地目录，每次保存都会自动把完整数据同步为 `ltes-data.json`（建议绑定项目内 `date/` 目录）。目录句柄存在 IndexedDB，刷新后可能需点击一次「重新授权写入」。该能力仅在 localhost / HTTPS 下可用（File System Access API）。
- 页面不发起任何网络请求；字体使用系统字体。
- 清理方式：删除 `ltes_data` 键，或浏览器开发者工具。

| 键 | 内容 |
|---|---|
| `ltes_data` | `{ nodes, edges, settings }`（含 schemaVersion） |

## 计算规则（可解释、可替换）

- 三要素默认值：单个上级复制其快照；多个上级取平均（`settings.snapshotInheritStrategy: 'average'` 第一版固定）。
- 隐性点：无上级可继承时自动生成（`nodeType: 'implicit'`、`domains: ['未定']`、无三要素快照、极低权重 `settings.implicitWeight`）；显性边引用后转为已接通（`isImplicit: false`、`resolvedAt`、`resolvedByEdgeId`、权重切换为 resolvedType 的显性权重）。
- 领域占比：显性节点按 `settings.domainWeightDefaults` / `domainWeightsByUser` 覆写；未选领域的隐性点仅进分母，显示"未定 X%"极小标注（无警示）。
- 支点：三项密度指标（edgeCount / crossDomainEdgeCount / citedByCount）同时达到阈值才加重。

## 无障碍与细节

- 语义化地标 + skip link；表单控件有可访问名称。
- 传统 `<script>` 引入，保证 `file://` 双击可用。
- `prefers-reduced-motion` 降级动画。

## 已知取舍

1. 仅实现 localStorage 适配器（IndexedDB 为 v1.1）。
2. 布局为弱层级力导向（无固定中心/环）；inputRefs 与边提供局部牵引，位置按节点 id 确定性生成（不持久化坐标）。离散程度提供三档（紧凑/均衡/松散），设置会保存到本机。
3. SVG 渲染器为第一版（节点 > 500 时降级 Canvas 为 v1.1）。
4. 回看模式展示时间并置列表，未做时间轴 SVG 坐标轴（v1.1 细化）。

## 验收对照

| 项 | 标准 | 结果 |
|---|---|---|
| 可离线运行 | 双击 `index.html` 可用，无网络请求 | ✅ 无外链、无 fetch/XHR，经典脚本 |
| 节点/边创建 | 源头三要素必填；获得点无上级自动生成隐性点 | ✅ 表单校验 + 隐性点占位 |
| 隐性点接通 | 显性边引用后转显性形态并记录 resolvedAt/resolvedByEdgeId | ✅ createEdge 触发 resolveImplicit |
| 隐性点计入占比 | 极低权重计入，未定仅进分母，"未定 X%"标注 | ✅ computeDomainWeights + renderDomainChart |
| 支点显形 | 三指标同时超阈值 | ✅ isPivot + pivotGlow |
| 导入导出 | JSON 完整还原 nodes/edges/settings | ✅ deserialize / exportState |
| 界面无判定语句 | 不得出现"你进化了""这个节点会很重要""请处理未完成项" | ✅ 已核查 |
