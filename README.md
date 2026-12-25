# opencode-pet 🐹

我的专属 OpenCode V2 宠物插件：三只 16 × 14 像素小仓鼠——**灰灰（紫仓）、白白（银狐）、小白白（雪球）**——趴在输入框右上角，只探出半个身子，不占任何布局空间，会轻轻呼吸、错开眨眼。配色取自 `xiaohuihui-tab`（小灰灰的标签页）里的三只仓鼠。

![preview](preview.png)

## 已实现

- 挂在 GUI 插件的 `composer.before` slot 上，新会话页和会话页都会出现；默认靠 **右上方**（`align: "end"`）。
- **不占空间**：slot 里只放一个高度为 `0` 的占位盒，仓鼠那一行用 `pin` 脱离文档流、向下叠在输入框顶边上。实测插槽高度 `0pt`，时间线/输入框都不会被顶开。
- **半身探出**：输入框绘制在插槽之后，会盖住仓鼠沉下去的部分；默认 `peek: 2`，藏起最后 2 行像素（小脚和下半身），看起来像从输入框里探出半个身子趴在顶边上。
- **三只角色**（造型是插件自己的 16 × 14 像素小仓鼠，颜色对应小灰灰标签页里的三只）：
  - **灰灰 · 紫仓**：中灰色毛（`#8f9094`，贴近实物照片里的灰）、深灰背线（`#6e6f75`）、白色脸颊肚皮、粉耳、黑亮眼。
  - **白白 · 银狐**：奶白毛、白色脸颊肚皮、黑亮眼、粉耳。
  - **小白白 · 雪球**：雪白毛、红宝石眼（`#e03957`）、粉耳、没有背线。
- **小一半**：每个像素格默认 `1.5pt`（初版是 `3pt`），每只画布 24 × 22.5pt（可见约 24 × 18pt），三只并排约 76pt 宽。
- 三只小仓鼠用 `ui.canvas` 的矢量矩形画出来（`crisp: true`）。三只合计约 270 个矩形，远低于 `ui.canvas` 2048 个形状的上限。
- 轻量动画：约 0.45 秒一格的帧时钟，只做呼吸（整体下沉一格）和错开眨眼（闭眼时眼睛变成一条 2 像素横线），等待期间不占 CPU。
- 开启“减少动态效果”时自动静止；系统偏好变化后自动恢复。
- 没有声明任何特权能力（`capabilities = []`）。

## 在 OpenCode Desktop 里加载

### 开发模式（免确认、热重载）

```sh
/Applications/OpenCode.app/Contents/MacOS/OpenCode \
  --plugin-dir /Users/lbl/i/opencode-pet \
  --plugin-hot
```

`--plugin-hot` 让保存文件时原地重载插件；`--plugin-index` 可以打印插件索引，确认 `opencode-pet.hamsters composer.before` 有没有注册上。

### 正式加载（已经帮你配好）

全局配置 `~/.config/opencode/opencode.jsonc` 的 `plugins` 里已经加入：

```jsonc
{
  "plugins": [
    "/Users/lbl/i/opencode-pet"
  ]
}
```

修改前的配置备份在 `~/.config/opencode/opencode.jsonc.bak-20261225-pet`。

在应用里：弹出 “Enable plugin OpenCode Pet?” 时点 **Enable**；或者到 **Settings → Extensions → Plugins** 找到 **OpenCode Pet** 打开开关。插件首次运行需要确认，审批绑定文件哈希，改了插件文件后会再问一次。

### 自定义选项

插件支持通过 `opencode.jsonc` 的 `options` 调整（把上面的字符串换成对象形式）：

```jsonc
{
  "plugins": [
    {
      "package": "/Users/lbl/i/opencode-pet",
      "options": {
        "scale": 2,
        "peek": 1
      }
    }
  ]
}
```

| 选项 | 取值 | 默认 | 说明 |
| --- | --- | --- | --- |
| `scale` | 1–6（0.5 步进） | `1.5` | 每个像素格占多少点。每只仓鼠画布宽 `16 × scale` 点、高 `15 × scale` 点 |
| `align` | `"start"` / `"center"` / `"end"` | `"end"` | 三只仓鼠贴着输入框的哪一边（默认右上角） |
| `peek` | 0–8 的整数 | `2` | 下半身藏进输入框后面多少像素格。`0` 是完整站在顶边上，数字越大露出的身子越少 |

## 项目结构

```text
opencode-pet/
├── gui/
│   ├── plugin.toml      # GUI 插件清单：id = opencode-pet，contract = 1.22
│   ├── init.ts          # 入口：export default defineWindow，注册 composer.before slot + 帧时钟
│   ├── art.ts           # 16 × 14 像素网格、三套配色（紫仓/银狐/雪球）、矩形合并、呼吸/眨眼节奏
│   └── tsconfig.json    # 继承 @opencode/plugin/gui-experimental/tsconfig.json
├── scripts/
│   └── preview.ts       # 离线渲染 preview.png，不依赖宿主
├── test/
│   └── art.test.ts      # bun test：尺寸、配色、角色身份、形状上限、合并、闭眼、呼吸
├── preview.png          # 深/浅主题下的效果预览（当前默认样式）
├── opencode.jsonc       # 项目级开发配置
└── package.json         # exports["./gui-experimental"] -> ./gui/plugin.toml
```

## 开发命令

```sh
bun install
bun run preview     # 重新生成 preview.png
bun run typecheck   # tsc 按 @opencode/plugin 的 GUI 类型检查 gui/
bun test            # 跑素材与动画逻辑的测试
```

装依赖后也可以直接看 `node_modules/@opencode/plugin/gui-experimental/` 里的类型声明。

## 后续可以加的东西

- 点击 / 拖动互动：摸一摸、喂瓜子、拖到输入框边上。
- 与会话联动：思考时发呆、回复完成时庆祝、出错时缩成一团。
- 气泡台词、好感度/饥饿度持久化（`Store.Value` 或插件数据文件）。
- 更多皮肤 / 换装，或者用 `AddWindow` 做真正独立的桌面小窗。

> 注意：GUI 插件 API 目前仍是 experimental（目标契约 `1.22`），后续 OpenCode 版本可能调整字段。
