/** Minimal, dependency-free reader for the Aseprite binary format (.ase / .aseprite).
 *  Supports 32bpp RGBA, 16bpp grayscale and 8bpp indexed sprites, compressed and raw cels,
 *  linked cels, layers/groups, tags, user data colors and modern/old palettes.
 */

export type Rgba = [number, number, number, number]

export interface AseLayer {
  index: number
  name: string
  flags: number
  visible: boolean
  /** 0 = image, 1 = group, 2 = tilemap */
  type: 0 | 1 | 2
  childLevel: number
  blendMode: number
  opacity: number
  tilesetIndex?: number
}

export interface AseTag {
  name: string
  /** Inclusive frame indices. */
  from: number
  to: number
  /** 0 = forward, 1 = reverse, 2 = ping-pong, 3 = ping-pong reverse. */
  direction: 0 | 1 | 2 | 3
  repeat: number
  color: [number, number, number]
}

export interface AseCel {
  layerIndex: number
  x: number
  y: number
  opacity: number
  zIndex: number
  width: number
  height: number
  /** Decoded RGBA pixels; null for tilemap cels or unsupported data. */
  rgba: Uint8ClampedArray | null
  /** Set when this is a linked cel pointing at another frame. */
  linkedFrame?: number
  tilemap?: boolean
}

export interface AseFrame {
  /** Duration in milliseconds as stored in the file (may be 0 for old files). */
  duration: number
  /** Cels keyed by layer index. */
  cels: Map<number, AseCel>
}

export interface AsepriteFile {
  width: number
  height: number
  colorDepth: number
  flags: number
  frameCount: number
  pixelWidth: number
  pixelHeight: number
  layers: AseLayer[]
  frames: AseFrame[]
  tags: AseTag[]
  palette: Rgba[]
  warnings: string[]
}

class Reader {
  readonly view: DataView
  pos: number
  readonly end: number

  constructor(private readonly bytes: Uint8Array, start = 0, end = bytes.length) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    this.pos = start
    this.end = end
  }

  private ensure(n: number) {
    if (this.pos + n > this.end) {
      throw new Error('Aseprite 文件意外结束（数据不完整）')
    }
  }

  u8(): number {
    this.ensure(1)
    const value = this.bytes[this.pos]
    this.pos += 1
    return value
  }

  u16(): number {
    this.ensure(2)
    const value = this.view.getUint16(this.pos, true)
    this.pos += 2
    return value
  }

  i16(): number {
    this.ensure(2)
    const value = this.view.getInt16(this.pos, true)
    this.pos += 2
    return value
  }

  u32(): number {
    this.ensure(4)
    const value = this.view.getUint32(this.pos, true)
    this.pos += 4
    return value
  }

  skip(n: number) {
    this.ensure(n)
    this.pos += n
  }

  bytesOf(n: number): Uint8Array {
    this.ensure(n)
    const value = this.bytes.subarray(this.pos, this.pos + n)
    this.pos += n
    return value
  }

  rest(): Uint8Array {
    const value = this.bytes.subarray(this.pos, this.end)
    this.pos = this.end
    return value
  }

  string(): string {
    const length = this.u16()
    const bytes = this.bytesOf(length)
    return new TextDecoder('utf-8').decode(bytes)
  }
}

interface RawCel {
  layerIndex: number
  x: number
  y: number
  opacity: number
  zIndex: number
  width: number
  height: number
  rawData?: Uint8Array
  linkedFrame?: number
  tilemap?: boolean
}

async function inflateZlib(data: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('当前环境不支持 DecompressionStream，无法解压 Aseprite 图像数据')
  }
  const buffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer
  const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream('deflate'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

function decodePixels(
  raw: Uint8Array,
  width: number,
  height: number,
  colorDepth: number,
  palette: Rgba[],
  transparentIndex: number
): Uint8ClampedArray {
  const count = width * height
  const out = new Uint8ClampedArray(count * 4)

  if (colorDepth === 32) {
    const available = Math.min(count * 4, raw.length)
    out.set(raw.subarray(0, available))
    return out
  }

  if (colorDepth === 16) {
    for (let i = 0; i < count; i++) {
      const source = i * 2
      if (source + 1 >= raw.length) break
      const value = raw[source]
      out[i * 4] = value
      out[i * 4 + 1] = value
      out[i * 4 + 2] = value
      out[i * 4 + 3] = raw[source + 1]
    }
    return out
  }

  if (colorDepth === 8) {
    for (let i = 0; i < count; i++) {
      if (i >= raw.length) break
      const index = raw[i]
      const color = palette[index] ?? [index, index, index, 255]
      const transparent = index === transparentIndex
      out[i * 4] = color[0]
      out[i * 4 + 1] = color[1]
      out[i * 4 + 2] = color[2]
      out[i * 4 + 3] = transparent ? 0 : color[3]
    }
    return out
  }

  throw new Error(`不支持的色深：${colorDepth}bpp（仅支持 8/16/32bpp）`)
}

function readUserData(r: Reader): { color?: [number, number, number] } {
  const flags = r.u32()
  if (flags & 1) {
    r.string()
  }
  if (flags & 2) {
    const red = r.u8()
    const green = r.u8()
    const blue = r.u8()
    r.u8() // alpha
    return { color: [red, green, blue] }
  }
  return {}
}

export async function parseAseprite(input: Uint8Array): Promise<AsepriteFile> {
  if (input.byteLength < 128) {
    throw new Error('文件太小，不是有效的 Aseprite 文件')
  }
  const view = new DataView(input.buffer, input.byteOffset, input.byteLength)
  const magic = view.getUint16(4, true)
  if (magic !== 0xa5e0) {
    throw new Error('不是有效的 Aseprite 文件（文件头魔数应为 0xA5E0）')
  }

  const frameCount = view.getUint16(6, true)
  const width = view.getUint16(8, true)
  const height = view.getUint16(10, true)
  const colorDepth = view.getUint16(12, true)
  const flags = view.getUint32(14, true)
  const transparentIndex = input[28]
  const numColors = view.getUint16(32, true)
  const pixelWidth = input[34] || 1
  const pixelHeight = input[35] || 1

  if (width <= 0 || height <= 0) {
    throw new Error('Aseprite 文件画布尺寸无效')
  }
  if (frameCount <= 0) {
    throw new Error('Aseprite 文件没有帧')
  }
  if (colorDepth !== 8 && colorDepth !== 16 && colorDepth !== 32) {
    throw new Error(`不支持的色深：${colorDepth}bpp`)
  }

  const bytesPerPixel = colorDepth / 8
  const layers: AseLayer[] = []
  const frames: AseFrame[] = []
  const tags: AseTag[] = []
  const warnings: string[] = []
  const palette: Rgba[] = Array.from(
    { length: Math.max(256, numColors) },
    () => [0, 0, 0, 0] as Rgba
  )
  let hasNewPalette = false
  let oldPaletteCount = 0
  let skippedTilemapCels = 0
  let pendingTagUserData: number | null = null

  let cursor = 128
  for (let frameIndex = 0; frameIndex < frameCount; frameIndex++) {
    if (cursor + 16 > input.byteLength) {
      throw new Error(`第 ${frameIndex + 1} 帧超出文件末尾`)
    }
    const frameStart = cursor
    const frameBytes = view.getUint32(frameStart, true)
    const frameMagic = view.getUint16(frameStart + 4, true)
    if (frameMagic !== 0xf1fa) {
      throw new Error(`第 ${frameIndex + 1} 帧的文件头魔数无效`)
    }
    const oldChunks = view.getUint16(frameStart + 6, true)
    const duration = view.getUint16(frameStart + 8, true)
    const newChunks = view.getUint32(frameStart + 12, true)
    const chunkCount = newChunks !== 0 ? newChunks : oldChunks
    if (frameBytes < 16 || frameStart + frameBytes > input.byteLength) {
      throw new Error(`第 ${frameIndex + 1} 帧的长度字段无效`)
    }
    const frameEnd = frameStart + frameBytes

    const rawCels: RawCel[] = []
    cursor = frameStart + 16

    for (let chunkIndex = 0; chunkIndex < chunkCount && cursor + 6 <= frameEnd; chunkIndex++) {
      const chunkStart = cursor
      const chunkSize = view.getUint32(chunkStart, true)
      const chunkType = view.getUint16(chunkStart + 4, true)
      if (chunkSize < 6) {
        throw new Error('Aseprite 块长度无效')
      }
      const chunkEnd = Math.min(chunkStart + chunkSize, frameEnd)
      const r = new Reader(input, chunkStart + 6, chunkEnd)

      if (chunkType === 0x2020) {
        // User data: after a tags chunk, one per tag in order.
        if (pendingTagUserData !== null && pendingTagUserData < tags.length) {
          const data = readUserData(r)
          if (data.color) {
            tags[pendingTagUserData].color = data.color
          }
          pendingTagUserData += 1
        }
        cursor = chunkEnd
        continue
      }
      pendingTagUserData = null

      switch (chunkType) {
        case 0x2004: {
          // Layer
          const layerFlags = r.u16()
          const typeValue = r.u16()
          const type: 0 | 1 | 2 = typeValue === 0 ? 0 : typeValue === 1 ? 1 : 2
          const childLevel = r.u16()
          r.u16() // default width (ignored)
          r.u16() // default height (ignored)
          const blendMode = r.u16()
          const rawOpacity = r.u8()
          r.skip(3)
          const name = r.string()
          const layer: AseLayer = {
            index: layers.length,
            name,
            flags: layerFlags,
            visible: (layerFlags & 1) !== 0,
            type,
            childLevel,
            blendMode,
            opacity: rawOpacity
          }
          if (typeValue === 2) {
            layer.tilesetIndex = r.u32()
          }
          // Normalise fields whose validity depends on header flags.
          if (layerFlags & 8) {
            // Background layer: always opaque and normal.
            layer.opacity = 255
            layer.blendMode = 0
          } else if (type === 1) {
            if ((flags & 2) === 0) {
              layer.opacity = 255
              layer.blendMode = 0
            }
          } else if ((flags & 1) === 0) {
            layer.opacity = 255
          }
          layers.push(layer)
          break
        }

        case 0x2005: {
          // Cel
          const layerIndex = r.u16()
          const x = r.i16()
          const y = r.i16()
          const opacity = r.u8()
          const celType = r.u16()
          const zIndex = r.i16()
          r.skip(5)
          if (celType === 0 || celType === 2) {
            const celWidth = r.u16()
            const celHeight = r.u16()
            let rawData: Uint8Array
            if (celType === 0) {
              rawData = r.bytesOf(celWidth * celHeight * bytesPerPixel)
            } else {
              rawData = await inflateZlib(r.rest())
            }
            rawCels.push({
              layerIndex,
              x,
              y,
              opacity,
              zIndex,
              width: celWidth,
              height: celHeight,
              rawData
            })
          } else if (celType === 1) {
            const linkedFrame = r.u16()
            rawCels.push({
              layerIndex,
              x,
              y,
              opacity,
              zIndex,
              width: 0,
              height: 0,
              linkedFrame
            })
          } else if (celType === 3) {
            skippedTilemapCels += 1
            rawCels.push({
              layerIndex,
              x,
              y,
              opacity,
              zIndex,
              width: 0,
              height: 0,
              tilemap: true
            })
          }
          break
        }

        case 0x2018: {
          // Tags
          const count = r.u16()
          r.skip(8)
          for (let i = 0; i < count; i++) {
            const from = r.u16()
            const to = r.u16()
            const directionValue = r.u8()
            const direction = (
              directionValue >= 0 && directionValue <= 3 ? directionValue : 0
            ) as 0 | 1 | 2 | 3
            const repeat = r.u16()
            r.skip(6)
            const red = r.u8()
            const green = r.u8()
            const blue = r.u8()
            r.u8()
            const name = r.string()
            tags.push({
              name,
              from,
              to,
              direction,
              repeat,
              color: [red, green, blue]
            })
          }
          pendingTagUserData = 0
          break
        }

        case 0x2019: {
          // Palette
          const entries = r.u32()
          const first = r.u32()
          r.u32() // last index + 1
          r.skip(8)
          for (let i = 0; i < entries; i++) {
            const entryFlags = r.u16()
            const red = r.u8()
            const green = r.u8()
            const blue = r.u8()
            const alpha = r.u8()
            if (entryFlags & 1) {
              r.string()
            } else {
              // no name
            }
            const index = first + i
            if (index >= palette.length) {
              palette.length = index + 1
            }
            palette[index] = [red, green, blue, alpha]
          }
          hasNewPalette = true
          break
        }

        case 0x0004: {
          // Old palette (only used when no 0x2019 palette chunk exists)
          if (!hasNewPalette) {
            const count = r.u16()
            oldPaletteCount = Math.max(oldPaletteCount, count)
            for (let i = 0; i < count; i++) {
              const red = r.u8()
              const green = r.u8()
              const blue = r.u8()
              if (i < palette.length) {
                palette[i] = [red, green, blue, 255]
              }
            }
          }
          break
        }

        default:
          break
      }

      cursor = chunkEnd
    }

    const cels = new Map<number, AseCel>()
    for (const raw of rawCels) {
      const widthPx = raw.width
      const heightPx = raw.height
      const cel: AseCel = {
        layerIndex: raw.layerIndex,
        x: raw.x,
        y: raw.y,
        opacity: raw.opacity,
        zIndex: raw.zIndex,
        width: widthPx,
        height: heightPx,
        rgba: null
      }
      if (raw.linkedFrame !== undefined) {
        cel.linkedFrame = raw.linkedFrame
      }
      if (raw.tilemap) {
        cel.tilemap = true
      }
      if (raw.rawData) {
        cel.rgba = decodePixels(
          raw.rawData,
          widthPx,
          heightPx,
          colorDepth,
          palette,
          transparentIndex
        )
      }
      cels.set(raw.layerIndex, cel)
    }
    frames.push({ duration, cels })
    cursor = frameEnd
  }

  if (skippedTilemapCels > 0) {
    warnings.push(`已跳过 ${skippedTilemapCels} 个瓦片地图（tilemap）cel，暂不支持 tilemap 图层渲染`)
  }
  if (colorDepth === 8 && !hasNewPalette && oldPaletteCount === 0) {
    warnings.push('索引色文件缺少调色板，颜色可能不准确')
  }
  if (layers.length === 0) {
    warnings.push('文件中没有图层信息')
  }

  return {
    width,
    height,
    colorDepth,
    flags,
    frameCount,
    pixelWidth,
    pixelHeight,
    layers,
    frames,
    tags,
    palette,
    warnings
  }
}

/** Follows linked cels to the cel that owns the pixel data. */
export function resolveCel(
  file: AsepriteFile,
  frameIndex: number,
  layerIndex: number
): AseCel | null {
  let frame = frameIndex
  const seen = new Set<number>()
  for (let hop = 0; hop < 64; hop++) {
    if (seen.has(frame)) {
      return null
    }
    seen.add(frame)
    const cel = file.frames[frame]?.cels.get(layerIndex)
    if (!cel) {
      return null
    }
    if (cel.linkedFrame === undefined) {
      return cel
    }
    frame = cel.linkedFrame
  }
  return null
}

export function frameDuration(frame: AseFrame): number {
  return frame.duration > 0 ? frame.duration : 100
}

export function formatDuration(ms: number): string {
  if (ms >= 1000) {
    return `${(ms / 1000).toFixed(2)}s`
  }
  return `${Math.round(ms)}ms`
}
