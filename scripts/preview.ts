// 离线预览：用与插件完全相同的 art.ts 数据渲染 preview.png。
// 画的是插件现在的默认样子：三只小仓鼠在输入框右上方，下半身藏进输入框顶边后面（peek: 2）。
// 运行：bun scripts/preview.ts

import { deflateSync } from "node:zlib"
import { writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import {
  ART_H,
  ART_W,
  HAMSTERS,
  buildHamsterShapes,
  frameAt,
} from "../gui/art.ts"

const SCALE = 7 // 预览里每个像素格 7x7 屏幕像素（插件里默认是 1.5pt）
const GAP = 14
const RIGHT_INSET = 28
const PEEK = 2 // 与 init.ts 的默认 peek 一致
const TICK = 9 // 用这一帧展示：一只在呼吸，两只在眨眼

const cardW = 1200
const cardH = 300
const width = cardW
const height = cardH * 2

const pixels = Buffer.alloc(width * height * 4)

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(buf: Buffer): number {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length, 0)
  const typeBuf = Buffer.from(type, "ascii")
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0)
  return Buffer.concat([length, typeBuf, data, crc])
}

function encodePng(w: number, h: number, rgba: Buffer): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  const stride = w * 4
  const raw = Buffer.alloc((stride + 1) * h)
  for (let y = 0; y < h; y++) {
    raw[y * (stride + 1)] = 0
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride)
  }
  return Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ])
}

function mix(hex: string, alpha: number, background: string): string {
  const a = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  const b = [1, 3, 5].map((i) => parseInt(background.slice(i, i + 2), 16))
  const out = a.map((v, i) => Math.round(v * alpha + b[i]! * (1 - alpha)))
  return "#" + out.map((v) => v.toString(16).padStart(2, "0")).join("")
}

function put(x: number, y: number, w: number, h: number, rgb: number[], alpha: number) {
  for (let yy = Math.max(0, Math.floor(y)); yy < Math.min(height, Math.ceil(y + h)); yy++) {
    for (let xx = Math.max(0, Math.floor(x)); xx < Math.min(width, Math.ceil(x + w)); xx++) {
      const i = (yy * width + xx) * 4
      pixels[i] = Math.round(pixels[i]! * (1 - alpha) + rgb[0]! * alpha)
      pixels[i + 1] = Math.round(pixels[i + 1]! * (1 - alpha) + rgb[1]! * alpha)
      pixels[i + 2] = Math.round(pixels[i + 2]! * (1 - alpha) + rgb[2]! * alpha)
      pixels[i + 3] = 255
    }
  }
}

function rgbOf(hex: string): number[] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
}

function fill(x: number, y: number, w: number, h: number, hex: string, alpha = 1) {
  put(x, y, w, h, rgbOf(hex), alpha)
}

/** 圆角矩形（只在角上用 1px 的水平内缩做近似）。 */
function fillRoundRect(x: number, y: number, w: number, h: number, radius: number, hex: string, alpha = 1) {
  const rgb = rgbOf(hex)
  for (let yy = 0; yy < h; yy++) {
    let inset = 0
    const dy = Math.min(yy, h - 1 - yy)
    if (dy < radius) {
      const dx = radius - dy
      inset = radius - Math.sqrt(Math.max(0, radius * radius - dx * dx))
    }
    put(x + inset, y + yy, w - inset * 2, 1, rgb, alpha)
  }
}

interface CardTheme {
  background: string
  box: string
  border: string
  pill: string
}

const themes: CardTheme[] = [
  { background: "#141414", box: "#242424", border: "#3a3a3a", pill: "#3d3d3d" },
  { background: "#f6f6f7", box: "#ffffff", border: "#e2e2e6", pill: "#e6e6ea" },
]

themes.forEach((theme, row) => {
  const top = row * cardH
  fill(0, top, cardW, cardH, theme.background)

  const boxX = 40
  const boxW = cardW - 80
  const boxH = 180
  const boxTop = top + cardH - 36 - boxH
  const boxBottom = boxTop + boxH

  // 1) 先画仓鼠（下半身越过输入框顶边的部分会被下一步的输入框盖住）
  const cellW = ART_W * SCALE
  const gapPx = GAP
  const right = boxX + boxW - RIGHT_INSET
  const spriteBottom = boxTop + PEEK * SCALE
  HAMSTERS.forEach((hamster, index) => {
    const ox = right - (3 - index) * cellW - (2 - index) * gapPx
    const oy = spriteBottom - ART_H * SCALE
    for (const shape of buildHamsterShapes(hamster, frameAt(index, TICK))) {
      const [x, y, w, h] = shape.rect
      const py = oy + y! * SCALE
      const clipBottom = Math.min(py + h! * SCALE, boxTop)
      if (clipBottom > py) fill(ox + x! * SCALE, py, w! * SCALE, clipBottom - py, shape.fill)
    }
  })

  // 2) 再画输入框（带圆角和顶边，盖住仓鼠下半身）
  fillRoundRect(boxX, boxTop, boxW, boxH, 22, theme.box)
  fill(boxX + 22, boxTop, boxW - 44, 2, theme.border)
  fill(boxX + 22, boxBottom - 2, boxW - 44, 2, mix(theme.border, 0.6, theme.box))

  // 3) 输入框里的占位元素：一行提示文字条、左下角工具条、右下角发送按钮
  const lineY = boxTop + 42
  const barColor = mix(theme.pill, 0.9, theme.box)
  fillRoundRect(boxX + 34, lineY, 190, 11, 5, barColor)
  fillRoundRect(boxX + 34, boxBottom - 52, 26, 26, 13, barColor)
  fillRoundRect(boxX + 72, boxBottom - 48, 70, 18, 9, barColor)
  fillRoundRect(boxX + boxW - 72, boxBottom - 56, 40, 40, 12, theme.pill)
})

const out = join(dirname(fileURLToPath(import.meta.url)), "..", "preview.png")
writeFileSync(out, encodePng(width, height, pixels))
console.log(`wrote ${out} (${width}x${height})`)

HAMSTERS.forEach((hamster, index) => {
  const count = buildHamsterShapes(hamster, frameAt(index, 0)).length
  console.log(`  ${hamster.id.padEnd(7)} ${hamster.name}  ${count} shapes`)
})
