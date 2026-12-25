// 像素小仓鼠：纯数据 + 纯函数，不依赖 OpenCode 宿主 API。
// 造型是插件自己的 16 x 14 像素小仓鼠；三套配色取自小灰灰标签页里的三只：
//   - 灰灰（紫仓）：灰色毛、深灰背线、白色脸颊肚皮、粉耳、黑亮眼
//   - 白白（银狐）：奶白毛、白色脸颊肚皮、黑亮眼、粉耳
//   - 小白白（雪球）：雪白毛、白色脸颊肚皮、红宝石眼、粉耳、没有背线
// - gui/init.ts 用 buildHamsterShapes() 生成 ui.canvas 的矩形；
// - scripts/preview.ts 用同一份数据渲染 PNG 预览；
// - test/art.test.ts 用它做校验。

export type Hex = `#${string}`

export const ART_W = 16
export const ART_H = 14

/** 画布多留一行：仓鼠呼吸时可以向下沉一格。 */
export const FRAME_H = ART_H + 1

export interface HamsterDef {
  id: string
  name: string
  breed: string
  palette: Record<string, Hex>
  /** ART_H 行 x ART_W 列，每个字符是 palette 的一个键，'.' 表示透明。 */
  rows: string[]
}

export interface HamsterFrame {
  /** 闭眼一帧。 */
  blink?: boolean
  /** 整体下移的像素格数（0 或 1）。 */
  bob?: number
}

export interface CanvasRect {
  kind: "rect"
  rect: number[]
  fill: Hex
}

// 16 x 14 的正面坐姿小仓鼠。字符含义见下方三套配色。
// . 透明 / o 描边 / b 主毛色 / l 浅毛色（肚皮、嘴边） / p 粉色（耳内、鼻子、爪子）
// r 腮红 / e 眼睛 / g 眼睛高光 / s 头顶条纹
const BASE_ROWS = [
  "..ooo......ooo..",
  ".opppo....opppo.",
  ".obpbboooobbpbo.",
  "obbbbbbbbbbbbbbo",
  "obbbbbbbbbbbbbbo",
  "obbbgebbbbgebbbo",
  "obbbeebbbbeebbbo",
  "obbbeebppbeebbbo",
  "orrbllllllllbrro",
  "obblllloollllbbo",
  "orrbbllllllbbrro",
  ".obbllllllllbbo.",
  ".obllppllppllbo.",
  "..ooppooooppoo..",
]

/** 把头顶正中两列换成条纹色，做出紫仓的深色背线。 */
function withStripe(rows: string[], rowIndexes: number[]): string[] {
  return rows.map((row, y) => {
    if (!rowIndexes.includes(y)) return row
    const chars = [...row]
    chars[7] = "s"
    chars[8] = "s"
    return chars.join("")
  })
}

export const HAMSTERS: HamsterDef[] = [
  {
    id: "zicang",
    name: "灰灰",
    breed: "紫仓",
    palette: {
      o: "#3a3a40", // 描边（深灰）
      b: "#8f9094", // 灰色毛（低饱和度的中性灰，参考紫仓实物照片）
      l: "#f4f2ee", // 白色脸颊、肚皮
      p: "#e6a4ac", // 耳内、鼻子、爪子（柔和粉）
      r: "#e8a8b0", // 腮红
      e: "#1f1f23", // 黑亮的眼睛
      g: "#ffffff", // 眼睛高光
      s: "#6e6f75", // 深灰色背线
    },
    rows: withStripe(BASE_ROWS, [3, 4, 5, 6]),
  },
  {
    id: "yinhu",
    name: "白白",
    breed: "银狐",
    palette: {
      o: "#584957",
      b: "#f5eee6", // 奶白毛
      l: "#ffffff", // 白色脸颊、肚皮
      p: "#f8b3c3",
      r: "#f9b3c4",
      e: "#2a2130", // 黑亮眼
      g: "#ffffff",
    },
    rows: BASE_ROWS,
  },
  {
    id: "xueqiu",
    name: "小白白",
    breed: "雪球",
    palette: {
      o: "#6c4b57",
      b: "#fff8f4", // 雪白毛
      l: "#ffffff",
      p: "#f699ae",
      r: "#ffafc1",
      e: "#e03957", // 红宝石眼
      g: "#fff0f3", // 眼睛高光带一点粉
    },
    rows: BASE_ROWS,
  },
]

const EYE_TOKENS = new Set(["e", "g"])

function isEye(row: string | undefined, x: number): boolean {
  return row !== undefined && EYE_TOKENS.has(row[x] ?? ".")
}

/**
 * 把一只仓鼠转成 ui.canvas 的矩形形状。
 * 同一行里颜色相同的连续像素会合并成一个矩形，三只加起来约 270 个形状，远低于 2048 的上限。
 */
export function buildHamsterShapes(def: HamsterDef, frame: HamsterFrame = {}): CanvasRect[] {
  const shapes: CanvasRect[] = []
  const dy = frame.bob ?? 0

  for (let y = 0; y < def.rows.length; y++) {
    const row = def.rows[y]!
    const below = def.rows[y + 1]
    let x = 0
    while (x < row.length) {
      const token = row[x]!
      const color = resolveColor(def, token, frame.blink === true, below, x)
      if (color === null) {
        x += 1
        continue
      }
      let run = 1
      while (x + run < row.length) {
        const next = row[x + run]!
        if (resolveColor(def, next, frame.blink === true, below, x + run) !== color) break
        run += 1
      }
      shapes.push({ kind: "rect", rect: [x, y + dy, run, 1], fill: color })
      x += run
    }
  }
  return shapes
}

function resolveColor(
  def: HamsterDef,
  token: string,
  blink: boolean,
  below: string | undefined,
  x: number,
): Hex | null {
  if (token === ".") return null
  if (EYE_TOKENS.has(token)) {
    if (!blink) return def.palette[token] ?? def.palette.e ?? "#000000"
    // 闭眼：只保留眼睛最下面一行（变成一条 2 像素的横线）。
    if (isEye(below, x)) return null
    return def.palette.e ?? "#000000"
  }
  return def.palette[token] ?? def.palette.b ?? "#000000"
}

// ---------------------------------------------------------------------------
// 帧动画：由 init.ts 的帧时钟驱动，tick 每 TICK_SECONDS 秒加一。
// ---------------------------------------------------------------------------

export const TICK_SECONDS = 0.45

/** 呼吸节奏：吸气 0,0，呼气时整体下沉一格 1,1。 */
const BOB_PATTERN = [0, 0, 1, 1]
const BOB_OFFSETS = [0, 1, 3]

/** 每只仓鼠的眨眼周期（单位：tick）和相位，错开避免同时眨眼。 */
const BLINK_PERIODS = [13, 17, 11]
const BLINK_OFFSETS = [4, 9, 2]

function mod(n: number, m: number): number {
  return ((n % m) + m) % m
}

export function frameAt(index: number, tick: number): Required<HamsterFrame> {
  const slot = mod(index, 3)
  return {
    bob: BOB_PATTERN[mod(tick + BOB_OFFSETS[slot]!, BOB_PATTERN.length)]!,
    blink: mod(tick + BLINK_OFFSETS[slot]!, BLINK_PERIODS[slot]!) === 0,
  }
}
