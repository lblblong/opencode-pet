import plugin from "@opencode/plugin"
import ui from "@opencode/ui"
import {
  ART_W,
  FRAME_H,
  HAMSTERS,
  TICK_SECONDS,
  buildHamsterShapes,
  frameAt,
} from "./art.ts"

interface PetOptions {
  /** 三只仓鼠相对输入框的对齐方式：`"start"` | `"center"` | `"end"`，默认 `"end"`（右上方）。 */
  align?: "start" | "center" | "end"
  /** 每个像素格占多少点，1–6，支持 0.5 步进，默认 1.5（比初版小一半）。 */
  scale?: number
  /** 下半身藏进输入框后面多少像素格，默认 2（露出头和脸颊，像从输入框里探出半个身子）。 */
  peek?: number
}

/** composer.before 插槽底边到输入框上沿之间的空隙：会话页 8pt，新会话草稿页 12pt。 */
const COMPOSER_GAP = 8
const COMPOSER_GAP_DRAFT = 12

function readOptions(raw: Readonly<PetOptions> | undefined) {
  const wantedScale = Number(raw?.scale)
  const scale = Number.isFinite(wantedScale)
    ? Math.min(6, Math.max(1, Math.round(wantedScale * 2) / 2))
    : 1.5
  const align: "start" | "center" | "end" =
    raw?.align === "start" || raw?.align === "center" ? raw.align : "end"
  const wantedPeek = Number(raw?.peek)
  const peek = Number.isFinite(wantedPeek)
    ? Math.min(8, Math.max(0, Math.round(wantedPeek)))
    : 2
  return { scale, align, peek }
}

export default plugin.defineWindow((ctx) => {
  const App = ctx.GetService("App")
  const options = readOptions(ctx.options as Readonly<PetOptions> | undefined)

  // tick 是帧计数器：由帧时钟推进，render 里把它写进 view.Memo 的版本号触发重绘。
  const changed = ctx.CreateSignal()
  let tick = 0
  let stopped = false

  ctx.Disposing.Connect(() => {
    stopped = true
  })

  // 系统或设置里打开“减少动态效果”时，重置为静止帧；关闭后恢复动画。
  App.ReducedMotionChanged.Connect(() => {
    tick = 0
    changed.Fire()
  })

  // 帧时钟：约每 0.45 秒走一格，只做呼吸和眨眼，等待期间不占 CPU。
  task.spawn(async () => {
    while (!stopped) {
      await task.wait(TICK_SECONDS)
      if (stopped) break
      if (App.ReducedMotion()) continue
      tick += 1
      changed.Fire()
    }
  })

  const gap = Math.max(1, Math.round(options.scale * 1.5))

  // 画布比精灵多一行（呼吸下沉用）；让“屏息静止状态”下精灵底部刚好沉进输入框 peek 格，
  // 于是下半身被输入框上沿遮住，视觉上像从输入框里探出半个身子趴在顶边上。
  const hiddenBelowTop = (options.peek + 1) * options.scale

  ctx.AddSlot({
    id: "hamsters",
    at: "composer.before",
    order: 10,
    render: (view, props) =>
      view.Memo("opencode-pet:hamsters", `${changed.Version()}:${props.draft ? "draft" : "session"}`, () => {
        const frameIndex = view.reducedMotion ? 0 : tick
        const composerGap = props.draft ? COMPOSER_GAP_DRAFT : COMPOSER_GAP
        // 外层是高度为 0 的占位盒；仓鼠那一行用 pin 脱离文档流，
        // 贴着占位盒底边向下叠进输入框顶边（输入框画在插槽之后，会盖住下半身），完全不占布局高度。
        return ui.box({ w: "full", h: 0 }, [
          ui.row(
            {
              pin: {
                left: 0,
                right: 0,
                bottom: -(composerGap + hiddenBelowTop),
              },
              px: 16,
              gap,
              justify: options.align,
              align: "end",
            },
            HAMSTERS.map((hamster, index) =>
              ui.canvas({
                key: hamster.id,
                w: ART_W * options.scale,
                h: FRAME_H * options.scale,
                viewBox: [ART_W, FRAME_H],
                crisp: true,
                shapes: buildHamsterShapes(hamster, frameAt(index, frameIndex)),
                role: "img",
                label: `${hamster.name}（${hamster.breed}）小仓鼠`,
              }),
            ),
          ),
        ])
      }),
  })
})
