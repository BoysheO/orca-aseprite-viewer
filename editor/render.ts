import type { AseCel, AsepriteFile, AseLayer } from './parser'
import { resolveCel } from './parser'

export interface LayerNode {
  layer: AseLayer
  children: LayerNode[]
}

const treeCache = new WeakMap<AsepriteFile, LayerNode[]>()

/** Builds the layer hierarchy. File order is bottom-to-top, depth-first. */
export function layerTree(file: AsepriteFile): LayerNode[] {
  const cached = treeCache.get(file)
  if (cached) {
    return cached
  }
  const roots: LayerNode[] = []
  const stack: { level: number; children: LayerNode[] }[] = [{ level: -1, children: roots }]
  for (const layer of file.layers) {
    while (stack.length > 1 && layer.childLevel <= stack[stack.length - 1].level) {
      stack.pop()
    }
    const node: LayerNode = { layer, children: [] }
    stack[stack.length - 1].children.push(node)
    if (layer.type === 1) {
      stack.push({ level: layer.childLevel, children: node.children })
    }
  }
  treeCache.set(file, roots)
  return roots
}

const BLEND_MODES: GlobalCompositeOperation[] = [
  'source-over', // 0 normal
  'multiply', // 1
  'screen', // 2
  'overlay', // 3
  'darken', // 4
  'lighten', // 5
  'color-dodge', // 6
  'color-burn', // 7
  'hard-light', // 8
  'soft-light', // 9
  'difference', // 10
  'exclusion', // 11
  'hue', // 12
  'saturation', // 13
  'color', // 14
  'luminosity', // 15
  'lighter', // 16 addition
  'source-over', // 17 subtract (not available in canvas)
  'source-over' // 18 divide (not available in canvas)
]

export function blendModeFor(mode: number): GlobalCompositeOperation {
  return BLEND_MODES[mode] ?? 'source-over'
}

const celCanvasCache = new WeakMap<AseCel, HTMLCanvasElement>()

function celCanvas(cel: AseCel): HTMLCanvasElement {
  const cached = celCanvasCache.get(cel)
  if (cached) {
    return cached
  }
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, cel.width)
  canvas.height = Math.max(1, cel.height)
  const ctx = canvas.getContext('2d')
  if (ctx && cel.rgba && cel.width > 0 && cel.height > 0) {
    const pixels = new Uint8ClampedArray(cel.width * cel.height * 4)
    pixels.set(cel.rgba.subarray(0, pixels.length))
    ctx.putImageData(new ImageData(pixels, cel.width, cel.height), 0, 0)
  }
  celCanvasCache.set(cel, canvas)
  return canvas
}

function drawNodes(
  ctx: CanvasRenderingContext2D,
  nodes: LayerNode[],
  file: AsepriteFile,
  frameIndex: number,
  hidden: ReadonlySet<number>
): void {
  for (const node of nodes) {
    const layer = node.layer
    if (hidden.has(layer.index)) {
      continue
    }

    if (layer.type === 1) {
      if (node.children.length === 0) {
        continue
      }
      // Composite the group in isolation so its opacity/blend apply as a unit.
      const temp = document.createElement('canvas')
      temp.width = file.width
      temp.height = file.height
      const tctx = temp.getContext('2d')
      if (!tctx) {
        continue
      }
      drawNodes(tctx, node.children, file, frameIndex, hidden)
      const groupInfoValid = (file.flags & 2) !== 0
      ctx.save()
      ctx.globalAlpha = groupInfoValid ? layer.opacity / 255 : 1
      ctx.globalCompositeOperation = groupInfoValid ? blendModeFor(layer.blendMode) : 'source-over'
      ctx.drawImage(temp, 0, 0)
      ctx.restore()
      continue
    }

    if (layer.type === 0) {
      const cel = resolveCel(file, frameIndex, layer.index)
      if (!cel || !cel.rgba) {
        continue
      }
      const alpha = (layer.opacity / 255) * (cel.opacity / 255)
      const canvas = celCanvas(cel)
      ctx.save()
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha))
      ctx.globalCompositeOperation = blendModeFor(layer.blendMode)
      ctx.drawImage(canvas, cel.x, cel.y)
      ctx.restore()
    }
    // Tilemap layers (type 2) are not rendered yet.
  }
}

/** Renders a frame into `ctx`, scaling the sprite by `scale` (nearest neighbour). */
export function renderFrame(
  file: AsepriteFile,
  frameIndex: number,
  hidden: ReadonlySet<number>,
  ctx: CanvasRenderingContext2D,
  scale = 1
): void {
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  ctx.imageSmoothingEnabled = false
  ctx.scale(scale, scale)
  drawNodes(ctx, layerTree(file), file, frameIndex, hidden)
  ctx.restore()
}

/** Renders a frame onto a fresh canvas (used for timeline thumbnails). */
export function renderThumbnail(
  file: AsepriteFile,
  frameIndex: number,
  hidden: ReadonlySet<number>,
  maxWidth: number,
  maxHeight: number
): HTMLCanvasElement {
  const requested = Math.min(maxWidth / file.width, maxHeight / file.height)
  // Upscale small sprites a little so thumbnails stay legible, but keep integer scale.
  const scale = requested >= 1 ? Math.max(1, Math.floor(requested)) : requested
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(file.width * scale))
  canvas.height = Math.max(1, Math.round(file.height * scale))
  const ctx = canvas.getContext('2d')
  if (ctx) {
    renderFrame(file, frameIndex, hidden, ctx, scale)
  }
  return canvas
}
