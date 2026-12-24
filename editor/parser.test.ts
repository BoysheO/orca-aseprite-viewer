import { assert, test } from 'orca/testing'
import { frameDuration, parseAseprite, resolveCel } from './parser'

function u16(value: number): number[] {
  return [value & 0xff, (value >> 8) & 0xff]
}

function i16(value: number): number[] {
  const encoded = value < 0 ? value + 0x10000 : value
  return u16(encoded)
}

function u32(value: number): number[] {
  return [value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff]
}

function str(value: string): number[] {
  const bytes = Array.from(new TextEncoder().encode(value))
  return [...u16(bytes.length), ...bytes]
}

function chunk(type: number, data: number[]): number[] {
  return [...u32(6 + data.length), ...u16(type), ...data]
}

async function deflate(data: number[]): Promise<number[]> {
  const stream = new Blob([Uint8Array.from(data)]).stream().pipeThrough(new CompressionStream('deflate'))
  const compressed = new Uint8Array(await new Response(stream).arrayBuffer())
  return Array.from(compressed)
}

interface LayerSpec {
  name: string
  flags?: number
  type?: 0 | 1 | 2
  childLevel?: number
  blendMode?: number
  opacity?: number
}

function layerChunk(layer: LayerSpec): number[] {
  const data = [
    ...u16(layer.flags ?? 1),
    ...u16(layer.type ?? 0),
    ...u16(layer.childLevel ?? 0),
    ...u16(0),
    ...u16(0),
    ...u16(layer.blendMode ?? 0),
    layer.opacity ?? 255,
    0,
    0,
    0,
    ...str(layer.name)
  ]
  if (layer.type === 2) {
    data.push(...u32(0))
  }
  return chunk(0x2004, data)
}

async function compressedCel(
  layerIndex: number,
  x: number,
  y: number,
  width: number,
  height: number,
  rgba: number[],
  opacity = 255
): Promise<number[]> {
  const compressed = await deflate(rgba)
  return chunk(0x2005, [
    ...u16(layerIndex),
    ...i16(x),
    ...i16(y),
    opacity,
    ...u16(2),
    ...i16(0),
    0,
    0,
    0,
    0,
    0,
    ...u16(width),
    ...u16(height),
    ...compressed
  ])
}

function linkedCel(layerIndex: number, framePosition: number): number[] {
  return chunk(0x2005, [
    ...u16(layerIndex),
    ...i16(0),
    ...i16(0),
    255,
    ...u16(1),
    ...i16(0),
    0,
    0,
    0,
    0,
    0,
    ...u16(framePosition)
  ])
}

interface TagSpec {
  name: string
  from: number
  to: number
  direction?: 0 | 1 | 2 | 3
  repeat?: number
  color?: [number, number, number]
}

function tagsChunk(tags: TagSpec[]): number[] {
  const data = [...u16(tags.length), 0, 0, 0, 0, 0, 0, 0, 0]
  for (const tag of tags) {
    const color = tag.color ?? [0, 0, 0]
    data.push(
      ...u16(tag.from),
      ...u16(tag.to),
      tag.direction ?? 0,
      ...u16(tag.repeat ?? 0),
      0,
      0,
      0,
      0,
      0,
      0,
      color[0],
      color[1],
      color[2],
      0,
      ...str(tag.name)
    )
  }
  return chunk(0x2018, data)
}

function userDataColor(red: number, green: number, blue: number, alpha = 255): number[] {
  return chunk(0x2020, [...u32(2), red, green, blue, alpha])
}

function paletteChunk(colors: [number, number, number, number][]): number[] {
  const data = [...u32(colors.length), ...u32(0), ...u32(colors.length), 0, 0, 0, 0, 0, 0, 0, 0]
  for (const [red, green, blue, alpha] of colors) {
    data.push(0, 0, red, green, blue, alpha)
  }
  return chunk(0x2019, data)
}

interface FrameSpec {
  duration: number
  chunks: number[][]
}

interface FileSpec {
  width: number
  height: number
  depth?: number
  transparentIndex?: number
  frames: FrameSpec[]
}

function buildFile(spec: FileSpec): Uint8Array {
  const frameBlocks: number[] = []
  for (const frame of spec.frames) {
    const body = frame.chunks.flat()
    const header = [
      ...u32(16 + body.length),
      ...u16(0xf1fa),
      ...u16(frame.chunks.length),
      ...u16(frame.duration),
      0,
      0,
      ...u32(frame.chunks.length)
    ]
    frameBlocks.push(...header, ...body)
  }
  const totalSize = 128 + frameBlocks.length
  const header = new Array<number>(128).fill(0)
  const put = (offset: number, bytes: number[]) => {
    bytes.forEach((value, index) => {
      header[offset + index] = value
    })
  }
  put(0, u32(totalSize))
  put(4, u16(0xa5e0))
  put(6, u16(spec.frames.length))
  put(8, u16(spec.width))
  put(10, u16(spec.height))
  put(12, u16(spec.depth ?? 32))
  put(14, u32(3)) // layer opacity + group blend/opacity valid
  put(18, u16(100))
  header[28] = spec.transparentIndex ?? 0
  put(32, u16(256))
  header[34] = 1
  header[35] = 1
  return Uint8Array.from([...header, ...frameBlocks])
}

test('parses header, layers, frames, compressed cels, linked cels and tags', async () => {
  const red = [255, 0, 0, 255]
  const blue = [0, 0, 255, 255]
  const bytes = buildFile({
    width: 2,
    height: 2,
    frames: [
      {
        duration: 100,
        chunks: [
          layerChunk({ name: 'BG', flags: 9, opacity: 255 }),
          layerChunk({ name: 'FG', opacity: 128, blendMode: 1 }),
          tagsChunk([{ name: 'walk', from: 0, to: 2, direction: 2, color: [10, 20, 30] }]),
          userDataColor(1, 2, 3),
          await compressedCel(0, 0, 0, 2, 2, [...red, ...red, ...red, ...red]),
          await compressedCel(1, 1, 1, 1, 1, blue)
        ]
      },
      {
        duration: 150,
        chunks: [await compressedCel(0, 0, 0, 1, 1, blue)]
      },
      {
        duration: 0,
        chunks: [linkedCel(0, 0)]
      }
    ]
  })

  const file = await parseAseprite(bytes)
  assert.equal(file.width, 2)
  assert.equal(file.height, 2)
  assert.equal(file.colorDepth, 32)
  assert.equal(file.frames.length, 3)
  assert.equal(file.layers.length, 2)
  assert.equal(file.layers[0].name, 'BG')
  assert.equal(file.layers[0].opacity, 255)
  assert.equal(file.layers[1].name, 'FG')
  assert.equal(file.layers[1].opacity, 128)
  assert.equal(file.layers[1].blendMode, 1)
  assert.equal(file.tags.length, 1)
  assert.equal(file.tags[0].name, 'walk')
  assert.equal(file.tags[0].from, 0)
  assert.equal(file.tags[0].to, 2)
  assert.equal(file.tags[0].direction, 2)
  assert.deepEqual(file.tags[0].color, [1, 2, 3])
  assert.equal(frameDuration(file.frames[0]), 100)
  assert.equal(frameDuration(file.frames[1]), 150)
  assert.equal(frameDuration(file.frames[2]), 100)

  const cel0 = file.frames[0].cels.get(0)
  assert.ok(cel0)
  assert.deepEqual(Array.from(cel0!.rgba!), [...red, ...red, ...red, ...red])
  const cel1 = file.frames[0].cels.get(1)
  assert.ok(cel1)
  assert.equal(cel1!.x, 1)
  assert.equal(cel1!.y, 1)
  assert.equal(cel1!.width, 1)
  assert.equal(cel1!.opacity, 255)
  assert.deepEqual(Array.from(cel1!.rgba!), blue)

  const linked = resolveCel(file, 2, 0)
  assert.ok(linked)
  assert.equal(linked!.x, 0)
  assert.deepEqual(Array.from(linked!.rgba!), [...red, ...red, ...red, ...red])
})

test('decodes indexed sprites with palette transparency', async () => {
  const bytes = buildFile({
    width: 2,
    height: 1,
    depth: 8,
    transparentIndex: 0,
    frames: [
      {
        duration: 80,
        chunks: [
          paletteChunk([
            [255, 0, 0, 255],
            [0, 255, 0, 255]
          ]),
          layerChunk({ name: 'Indexed' }),
          await compressedCel(0, 0, 0, 2, 1, [0, 1])
        ]
      }
    ]
  })
  const file = await parseAseprite(bytes)
  const cel = file.frames[0].cels.get(0)
  assert.ok(cel)
  assert.deepEqual(Array.from(cel!.rgba!), [255, 0, 0, 0, 0, 255, 0, 255])
})

test('rejects files that are not Aseprite files', async () => {
  let message = ''
  try {
    await parseAseprite(new Uint8Array(128))
  } catch (error) {
    message = error instanceof Error ? error.message : String(error)
  }
  assert.ok(/Aseprite/.test(message))
})
