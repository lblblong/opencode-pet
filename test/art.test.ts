import { describe, expect, test } from "bun:test"
import {
  ART_H,
  ART_W,
  FRAME_H,
  HAMSTERS,
  TICK_SECONDS,
  buildHamsterShapes,
  frameAt,
} from "../gui/art.ts"

describe("像素仓鼠素材", () => {
  test("三只仓鼠的网格尺寸一致", () => {
    expect(HAMSTERS).toHaveLength(3)
    for (const hamster of HAMSTERS) {
      expect(hamster.rows).toHaveLength(ART_H)
      for (const row of hamster.rows) expect(row).toHaveLength(ART_W)
    }
  })

  test("用到的每个像素字符都有对应配色", () => {
    for (const hamster of HAMSTERS) {
      for (const row of hamster.rows) {
        for (const token of row) {
          if (token === ".") continue
          expect(hamster.palette[token], `${hamster.id} 缺少字符 ${token} 的配色`).toBeString()
        }
      }
    }
  })

  test("配色都是合法的 #RRGGBB", () => {
    for (const hamster of HAMSTERS) {
      for (const color of Object.values(hamster.palette)) {
        expect(color).toMatch(/^#[0-9a-fA-F]{6}$/)
      }
    }
  })

  test("所有帧的形状都在画布内，且远低于 ui.canvas 的 2048 形状上限", () => {
    for (const tick of [0, 1, 4, 9, 17]) {
      let total = 0
      HAMSTERS.forEach((hamster, index) => {
        const shapes = buildHamsterShapes(hamster, frameAt(index, tick))
        total += shapes.length
        for (const shape of shapes) {
          const [x, y, w, h] = shape.rect
          expect(x).toBeGreaterThanOrEqual(0)
          expect(y).toBeGreaterThanOrEqual(0)
          expect(x! + w!).toBeLessThanOrEqual(ART_W)
          expect(y! + h!).toBeLessThanOrEqual(FRAME_H)
        }
      })
      expect(total).toBeLessThanOrEqual(2048)
    }
  })

  test("同一行里相邻且同色的像素会合并成矩形", () => {
    const shapes = buildHamsterShapes(HAMSTERS[0]!, { bob: 0 })
    for (let i = 0; i < shapes.length; i++) {
      const a = shapes[i]!
      for (let j = i + 1; j < shapes.length; j++) {
        const b = shapes[j]!
        if (a.rect[1] !== b.rect[1]) continue
        const aEnd = a.rect[0]! + a.rect[2]!
        expect(aEnd === b.rect[0] && a.fill === b.fill).toBe(false)
      }
    }
  })

  test("闭眼帧会比睁眼帧少形状（眼睛变成一条横线）", () => {
    for (const hamster of HAMSTERS) {
      const open = buildHamsterShapes(hamster, { blink: false })
      const closed = buildHamsterShapes(hamster, { blink: true })
      expect(closed.length).toBeLessThan(open.length)
    }
  })

  test("三只角色对应小灰灰标签页里的紫仓、银狐、雪球", () => {
    expect(HAMSTERS.map((h) => [h.id, h.name, h.breed])).toEqual([
      ["zicang", "灰灰", "紫仓"],
      ["yinhu", "白白", "银狐"],
      ["xueqiu", "小白白", "雪球"],
    ])
  })

  test("雪球是红宝石眼，银狐和紫仓是深色眼", () => {
    const byId = Object.fromEntries(HAMSTERS.map((h) => [h.id, h]))
    expect(byId.xueqiu!.palette.e).toBe("#e03957")
    expect(byId.yinhu!.palette.e).toBe("#2a2130")
    expect(byId.zicang!.palette.e).toBe("#1f1f23")
  })

  test("紫仓有深色背线，银狐和雪球没有背线", () => {
    const byId = Object.fromEntries(HAMSTERS.map((h) => [h.id, h]))
    const has = (id: string, token: string) => byId[id]!.rows.some((row) => row.includes(token))
    expect(has("zicang", "s")).toBe(true)
    expect(has("yinhu", "s")).toBe(false)
    expect(has("xueqiu", "s")).toBe(false)
  })

  test("紫仓是中灰色毛（低饱和度），银狐和雪球是白毛", () => {
    const byId = Object.fromEntries(HAMSTERS.map((h) => [h.id, h]))
    const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
    const [zr, zg, zb] = rgb(byId.zicang!.palette.b) as [number, number, number]
    const channels = [zr, zg, zb]
    // 三个通道接近 → 不是紫/蓝等明显带色相的毛色
    expect(Math.max(...channels) - Math.min(...channels)).toBeLessThanOrEqual(12)
    // 明度落在中等灰区间（既不是白毛也不是黑毛）
    const luminance = 0.2126 * zr + 0.7152 * zg + 0.0722 * zb
    expect(luminance).toBeGreaterThan(110)
    expect(luminance).toBeLessThan(180)
    // 背线比主毛色更深
    const stripe = rgb(byId.zicang!.palette.s!) as [number, number, number]
    expect(0.2126 * stripe[0] + 0.7152 * stripe[1] + 0.0722 * stripe[2]).toBeLessThan(luminance)
    for (const id of ["yinhu", "xueqiu"]) {
      const [r, g, b] = rgb(byId[id]!.palette.b) as [number, number, number]
      expect(Math.min(r, g, b)).toBeGreaterThanOrEqual(225)
    }
  })

  test("呼吸时整体只下沉一格", () => {
    for (const hamster of HAMSTERS) {
      const rest = buildHamsterShapes(hamster, { bob: 0 })
      const down = buildHamsterShapes(hamster, { bob: 1 })
      expect(down).toHaveLength(rest.length)
      down.forEach((shape, i) => {
        expect(shape.fill).toBe(rest[i]!.fill)
        expect(shape.rect[0]).toBe(rest[i]!.rect[0])
        expect(shape.rect[1]).toBe(rest[i]!.rect[1]! + 1)
      })
    }
  })
})

describe("帧动画节奏", () => {
  test("tick 周期是正向的秒数", () => {
    expect(TICK_SECONDS).toBeGreaterThan(0)
  })

  test("frameAt 稳定、可负 tick 取模，并且三只仓鼠不会永远同步", () => {
    expect(frameAt(0, 0)).toEqual(frameAt(0, 0))
    expect(frameAt(0, 5)).toEqual(frameAt(0, 5 + 4 * 13 * 17 * 11))
    expect(frameAt(0, -1)).toEqual(frameAt(0, 4 * 13 * 17 * 11 - 1))
    const states = [0, 1, 2].map((index) => JSON.stringify(frameAt(index, 0)))
    expect(new Set(states).size).toBeGreaterThan(1)
  })

  test("每只仓鼠在一个完整周期里都会眨眼", () => {
    for (let index = 0; index < 3; index++) {
      let blinks = 0
      for (let tick = 0; tick < 500; tick++) if (frameAt(index, tick).blink) blinks++
      expect(blinks).toBeGreaterThan(0)
    }
  })
})
