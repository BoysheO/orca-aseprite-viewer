import {
  formatDuration,
  frameDuration,
  parseAseprite,
  type AseTag,
  type AsepriteFile
} from './parser'
import { layerTree, renderFrame, renderThumbnail, type LayerNode } from './render'
import { styles } from './styles'

type BackgroundMode = 'checker' | 'dark' | 'light'

const BG_STORAGE_KEY = 'orca-aseprite-viewer:background'
const SPEED_STORAGE_KEY = 'orca-aseprite-viewer:speed'
const ZOOM_STEPS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 8, 12, 16, 24, 32]
const DIRECTION_LABELS = ['正向循环', '反向循环', '乒乓循环', '反向乒乓循环']

function make<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  options: { className?: string; text?: string; title?: string; type?: string } = {},
  children: (Node | string)[] = []
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  if (options.className) {
    node.className = options.className
  }
  if (options.text !== undefined) {
    node.textContent = options.text
  }
  if (options.title) {
    node.title = options.title
  }
  if (options.type && 'type' in node) {
    ;(node as unknown as { type: string }).type = options.type
  }
  for (const child of children) {
    node.append(typeof child === 'string' ? document.createTextNode(child) : child)
  }
  return node
}

function button(
  label: string,
  className: string,
  onClick: () => void,
  title?: string
): HTMLButtonElement {
  const node = make('button', { className, text: label, title, type: 'button' })
  node.addEventListener('click', onClick)
  return node
}

function readStored(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeStored(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // storage can be unavailable in a sandboxed frame; preference is non-critical
  }
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message
  }
  return String(error)
}

function injectStyles(): void {
  const style = document.createElement('style')
  style.textContent = styles
  document.head.append(style)
  document.body.style.margin = '0'
}

function showLoading(root: HTMLElement): void {
  const spinner = make('div', { className: 'spinner' })
  root.replaceChildren(
    make('div', { className: 'loading-state' }, [spinner, make('span', { text: '正在解析 Aseprite 文件…' })])
  )
}

function showError(root: HTMLElement, error: unknown): void {
  const message = errorMessage(error)
  const card = make('div', { className: 'error-state' }, [
    make('h2', { text: '无法预览这个 Aseprite 文件' }),
    make('p', { text: '请确认文件是有效的 .aseprite / .ase 文件。部分新特性（如 tilemap 图层）暂不支持渲染。' }),
    make('div', { className: 'error-code', text: message })
  ])
  root.replaceChildren(card)
}

function getBackground(): BackgroundMode {
  const stored = readStored(BG_STORAGE_KEY)
  return stored === 'dark' || stored === 'light' || stored === 'checker' ? stored : 'checker'
}

function getSpeed(): number {
  const parsed = Number(readStored(SPEED_STORAGE_KEY))
  if (Number.isFinite(parsed) && parsed > 0 && parsed <= 16) {
    return parsed
  }
  return 1
}

function buildTagSequence(tag: AseTag | null, frameCount: number): number[] {
  if (frameCount <= 0) {
    return []
  }
  if (!tag) {
    return Array.from({ length: frameCount }, (_, index) => index)
  }
  const clamp = (value: number) => Math.max(0, Math.min(frameCount - 1, Math.floor(value)))
  const from = clamp(Math.min(tag.from, tag.to))
  const to = clamp(Math.max(tag.from, tag.to))
  const forward: number[] = []
  for (let i = from; i <= to; i++) {
    forward.push(i)
  }
  if (forward.length <= 1) {
    return forward
  }
  const reverse = [...forward].reverse()
  switch (tag.direction) {
    case 1:
      return reverse
    case 2:
      // forward, then back without repeating the first/last frame twice per cycle
      return forward.concat(reverse.slice(1, -1))
    case 3:
      return reverse.concat(forward.slice(1, -1))
    default:
      return forward
  }
}

interface UiLayer {
  node: LayerNode
  depth: number
}

/** Flattens the tree in the order Aseprite shows it: topmost first, children indented. */
function uiLayers(nodes: LayerNode[], depth = 0): UiLayer[] {
  const out: UiLayer[] = []
  for (let i = nodes.length - 1; i >= 0; i--) {
    const node = nodes[i]
    out.push({ node, depth })
    if (node.children.length > 0) {
      out.push(...uiLayers(node.children, depth + 1))
    }
  }
  return out
}

function mount(root: HTMLElement, file: AsepriteFile): () => void {
  root.replaceChildren()

  const totalFrames = file.frames.length
  const hidden = new Set<number>()
  for (const layer of file.layers) {
    if (!layer.visible) {
      hidden.add(layer.index)
    }
  }

  let background = getBackground()
  let speed = getSpeed()
  let zoomMode: 'fit' | number = 'fit'
  let fitScale = 1
  let activeTagIndex = -1
  let sequence = buildTagSequence(null, totalFrames)
  let seqPos = 0
  let currentFrame = sequence[0] ?? 0
  let playing = false
  let frameElapsed = 0
  let lastTimestamp: number | null = null
  let rafId = 0
  let thumbToken = 0

  // ---------- Toolbar ----------
  const totalDuration = file.frames.reduce((sum, frame) => sum + frameDuration(frame), 0)
  const summary = make('div', { className: 'file-summary' }, [
    make('div', { className: 'file-badge' }),
    make('span', { className: 'file-title', text: 'Aseprite' }),
    make('span', {
      className: 'file-meta',
      text: `${file.width}×${file.height} · ${totalFrames} 帧 · ${formatDuration(totalDuration)} · ${file.colorDepth}bpp`
    })
  ])

  const prevButton = button('⏮', 'btn icon', () => stepFrame(-1), '上一帧 (←)')
  const playButton = button('▶ 播放', 'btn primary', () => togglePlay(), '播放 / 暂停 (空格)')
  const nextButton = button('⏭', 'btn icon', () => stepFrame(1), '下一帧 (→)')

  const speedSelect = make('select', { className: 'select', title: '播放速度' }) as HTMLSelectElement
  for (const value of [0.25, 0.5, 1, 2, 4]) {
    const option = make('option', { text: `${value}×` }) as HTMLOptionElement
    option.value = String(value)
    option.selected = value === speed
    speedSelect.append(option)
  }
  speedSelect.addEventListener('change', () => {
    const value = Number(speedSelect.value)
    if (Number.isFinite(value) && value > 0) {
      speed = value
      writeStored(SPEED_STORAGE_KEY, String(value))
      frameElapsed = 0
    }
  })

  const bgButtons = new Map<BackgroundMode, HTMLButtonElement>()
  const bgGroup = make('div', { className: 'segmented', title: '画布背景' })
  const bgOptions: [BackgroundMode, string][] = [
    ['checker', '棋盘格'],
    ['dark', '深色'],
    ['light', '浅色']
  ]
  for (const [mode, label] of bgOptions) {
    const btn = button(label, 'btn', () => setBackground(mode), `画布背景：${label}`)
    bgButtons.set(mode, btn)
    bgGroup.append(btn)
  }

  const zoomLabel = make('span', { className: 'file-meta', text: '100%' })
  const zoomButtons = [
    button('−', 'btn icon', () => zoomOut(), '缩小 (Ctrl/⌘ + 滚轮)'),
    zoomLabel,
    button('+', 'btn icon', () => zoomIn(), '放大 (Ctrl/⌘ + 滚轮)'),
    button('适应', 'btn', () => zoomFit(), '适应窗口')
  ]
  const zoomGroup = make('div', { className: 'toolbar-group' }, zoomButtons)

  const toolbar = make('div', { className: 'toolbar' }, [
    summary,
    make('div', { className: 'separator' }),
    make('div', { className: 'toolbar-group' }, [prevButton, playButton, nextButton, speedSelect]),
    make('div', { className: 'separator' }),
    bgGroup,
    make('div', { className: 'separator' }),
    zoomGroup
  ])

  const spacer = make('div', { className: 'spacer' })
  toolbar.append(spacer)
  if (file.warnings.length > 0) {
    toolbar.append(make('span', { className: 'warning-pill', text: '!', title: file.warnings.join('\n') }))
  }
  toolbar.append(make('span', { className: 'file-meta', text: '只读预览' }))

  // ---------- Canvas area ----------
  const canvas = document.createElement('canvas')
  canvas.width = file.width
  canvas.height = file.height
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('无法创建 2D 画布')
  }
  const context: CanvasRenderingContext2D = ctx
  const canvasShell = make('div', { className: `canvas-shell bg-${background}` }, [canvas])
  const stage = make('div', { className: 'stage' }, [canvasShell])
  const viewport = make('div', { className: 'viewport' }, [stage])

  // ---------- Sidebar: tags + layers ----------
  const tagList = make('div', { className: 'tag-list' })
  const tagButtons: HTMLButtonElement[] = []

  const allFramesButton = make('button', {
    className: 'tag-item',
    type: 'button',
    title: `全部帧 · 帧 1–${totalFrames} · 正向循环`
  })
  const allFramesDot = make('span', { className: 'tag-dot' })
  allFramesDot.style.background = 'linear-gradient(135deg, #ff6b6b, #f7b731 50%, #20bf6b)'
  allFramesButton.append(
    allFramesDot,
    make('span', { className: 'tag-name', text: '全部帧' }),
    make('span', { className: 'tag-range', text: `1–${totalFrames}` })
  )
  allFramesButton.addEventListener('click', () => selectTag(-1))
  tagList.append(allFramesButton)
  tagButtons.push(allFramesButton)

  file.tags.forEach((tag, index) => {
    const dot = make('span', { className: 'tag-dot' })
    dot.style.background = `rgb(${tag.color[0]}, ${tag.color[1]}, ${tag.color[2]})`
    const from = Math.min(tag.from, tag.to) + 1
    const to = Math.max(tag.from, tag.to) + 1
    const item = make('button', {
      className: 'tag-item',
      type: 'button',
      title: `${tag.name || `Tag ${index + 1}`} · 帧 ${from}–${to} · ${
        DIRECTION_LABELS[tag.direction] ?? DIRECTION_LABELS[0]
      } · 重复 ${tag.repeat === 0 ? '∞（导出时一次）' : tag.repeat}`
    })
    item.append(
      dot,
      make('span', { className: 'tag-name', text: tag.name || `Tag ${index + 1}` }),
      make('span', { className: 'tag-range', text: `${from}–${to}` })
    )
    item.addEventListener('click', () => selectTag(index))
    tagList.append(item)
    tagButtons.push(item)
  })

  if (file.tags.length === 0) {
    tagList.append(make('div', { className: 'tag-empty', text: '此文件没有定义 Tag，播放时将循环全部帧。' }))
  }

  const tagSection = make('div', { className: 'sidebar-section' }, [
    make('div', { className: 'section-title' }, [
      make('span', { text: 'Tags' }),
      make('span', { className: 'section-count', text: String(file.tags.length) })
    ]),
    tagList
  ])

  const layerList = make('div', { className: 'layer-list' })
  const layerRows = new Map<number, { row: HTMLElement; input: HTMLInputElement }>()
  const roots = layerTree(file)
  const flatLayers = uiLayers(roots)
  for (const { node, depth } of flatLayers) {
    const layer = node.layer
    const row = make('label', {
      className: `layer-row${layer.type === 1 ? ' group' : ''}`,
      title: `${layer.name || '(未命名图层)'} · 不透明度 ${Math.round((layer.opacity / 255) * 100)}%`
    })
    row.style.paddingLeft = `${6 + depth * 14}px`
    const input = document.createElement('input')
    input.type = 'checkbox'
    input.checked = !hidden.has(layer.index)
    input.addEventListener('change', () => {
      if (input.checked) {
        hidden.delete(layer.index)
      } else {
        hidden.add(layer.index)
      }
      refreshLayerRows()
      showFrame(currentFrame)
      resetThumbs()
      renderThumbs()
    })
    row.append(input, make('span', { className: 'layer-name', text: layer.name || '(未命名图层)' }))
    if (layer.type === 1) {
      row.append(make('span', { className: 'layer-kind', text: '组' }))
    } else if (layer.type === 2) {
      row.append(make('span', { className: 'layer-kind', text: 'tilemap' }))
    }
    layerRows.set(layer.index, { row, input })
    layerList.append(row)
  }
  if (flatLayers.length === 0) {
    layerList.append(make('div', { className: 'layer-empty', text: '没有图层信息' }))
  }

  const layerSection = make('div', { className: 'sidebar-section' }, [
    make('div', { className: 'section-title' }, [
      make('span', { text: '图层' }),
      make('span', { className: 'section-count', text: String(file.layers.length) })
    ]),
    layerList
  ])

  const sidebar = make('div', { className: 'sidebar' }, [
    make('div', { className: 'sidebar-scroll' }, [tagSection, layerSection])
  ])
  const main = make('div', { className: 'main' }, [viewport, sidebar])

  // ---------- Timeline ----------
  const timelineStatus = make('span', { className: 'timeline-status' })
  const timelineHead = make('div', { className: 'timeline-head' }, [
    make('span', { className: 'timeline-title', text: '时间轴' }),
    timelineStatus,
    make('span', { className: 'timeline-hint', text: '点击帧跳转 · 空格 播放/暂停 · ←/→ 逐帧 · Ctrl/⌘+滚轮 缩放' })
  ])
  const strip = make('div', { className: 'timeline-strip' })
  const frameCells: HTMLButtonElement[] = []
  const thumbWrappers: HTMLElement[] = []

  file.frames.forEach((frame, index) => {
    const duration = frameDuration(frame)
    const cell = make('button', {
      className: 'frame-cell',
      type: 'button',
      title: `第 ${index + 1} 帧 · ${formatDuration(duration)}`
    })
    cell.addEventListener('click', () => selectFrame(index))
    const thumb = make('div', { className: 'frame-thumb placeholder' })
    const indexLabel = make('span', { className: 'frame-index', text: String(index + 1) })
    const msLabel = make('span', {
      className: 'frame-ms',
      text: duration >= 1000 ? `${(duration / 1000).toFixed(2)}s` : `${Math.round(duration)}ms`
    })
    cell.append(thumb, indexLabel, msLabel)
    strip.append(cell)
    frameCells.push(cell)
    thumbWrappers.push(thumb)
  })
  const timeline = make('div', { className: 'timeline' }, [timelineHead, strip])

  root.append(toolbar, main, timeline)

  // ---------- Zoom ----------
  function computeFitScale(): void {
    const availableWidth = Math.max(1, viewport.clientWidth - 56)
    const availableHeight = Math.max(1, viewport.clientHeight - 56)
    const raw = Math.min(availableWidth / file.width, availableHeight / file.height)
    fitScale = raw >= 1 ? Math.max(1, Math.floor(raw)) : Math.max(0.02, raw)
  }

  function currentScale(): number {
    return zoomMode === 'fit' ? fitScale : zoomMode
  }

  function applyZoom(): void {
    const scale = currentScale()
    canvas.style.width = `${file.width * scale}px`
    canvas.style.height = `${file.height * scale}px`
    zoomLabel.textContent = `${Math.round(scale * 100)}%`
  }

  function zoomIn(): void {
    const current = currentScale()
    zoomMode = ZOOM_STEPS.find((step) => step > current + 0.001) ?? Math.min(64, current * 2)
    applyZoom()
  }

  function zoomOut(): void {
    const current = currentScale()
    zoomMode =
      [...ZOOM_STEPS].reverse().find((step) => step < current - 0.001) ?? Math.max(0.05, current / 2)
    applyZoom()
  }

  function zoomFit(): void {
    zoomMode = 'fit'
    computeFitScale()
    applyZoom()
  }

  const resizeObserver = new ResizeObserver(() => {
    computeFitScale()
    if (zoomMode === 'fit') {
      applyZoom()
    }
  })
  resizeObserver.observe(viewport)

  viewport.addEventListener(
    'wheel',
    (event) => {
      if (!event.ctrlKey && !event.metaKey) {
        return
      }
      event.preventDefault()
      if (event.deltaY < 0) {
        zoomIn()
      } else if (event.deltaY > 0) {
        zoomOut()
      }
    },
    { passive: false }
  )

  // ---------- Background ----------
  function setBackground(mode: BackgroundMode): void {
    background = mode
    canvasShell.className = `canvas-shell bg-${mode}`
    for (const [key, btn] of bgButtons) {
      btn.classList.toggle('active', key === mode)
      btn.setAttribute('aria-pressed', String(key === mode))
    }
    writeStored(BG_STORAGE_KEY, mode)
  }

  // ---------- Frame display & timeline ----------
  function showFrame(index: number): void {
    const safeIndex = Math.max(0, Math.min(totalFrames - 1, index))
    currentFrame = safeIndex
    renderFrame(file, safeIndex, hidden, context)
    updateTimelineSelection()
  }

  function updateTimelineSelection(): void {
    for (let i = 0; i < frameCells.length; i++) {
      frameCells[i].classList.toggle('current', i === currentFrame)
    }
    const frame = file.frames[currentFrame]
    const tag = activeTagIndex >= 0 ? file.tags[activeTagIndex] : null
    const tagText = tag ? ` · Tag: ${tag.name || `Tag ${activeTagIndex + 1}`}` : ''
    timelineStatus.textContent = `第 ${currentFrame + 1} / ${totalFrames} 帧 · ${formatDuration(
      frameDuration(frame)
    )}${tagText}`
    const cell = frameCells[currentFrame]
    if (cell) {
      const cellRect = cell.getBoundingClientRect()
      const stripRect = strip.getBoundingClientRect()
      if (cellRect.left < stripRect.left) {
        strip.scrollLeft -= stripRect.left - cellRect.left + 12
      } else if (cellRect.right > stripRect.right) {
        strip.scrollLeft += cellRect.right - stripRect.right + 12
      }
    }
  }

  function updateTimelineTagMarkers(): void {
    const tag = activeTagIndex >= 0 ? file.tags[activeTagIndex] : null
    if (!tag) {
      for (const cell of frameCells) {
        cell.classList.remove('in-tag')
        cell.style.removeProperty('--tag-color')
      }
      return
    }
    const from = Math.min(tag.from, tag.to)
    const to = Math.max(tag.from, tag.to)
    const color = `rgb(${tag.color[0]}, ${tag.color[1]}, ${tag.color[2]})`
    frameCells.forEach((cell, index) => {
      const inTag = index >= from && index <= to
      cell.classList.toggle('in-tag', inTag)
      if (inTag) {
        cell.style.setProperty('--tag-color', color)
      } else {
        cell.style.removeProperty('--tag-color')
      }
    })
  }

  function updateTagButtons(): void {
    tagButtons.forEach((btn, index) => {
      // tagButtons[0] is "all frames", file tag i is at index i + 1
      const selected = index === 0 ? activeTagIndex === -1 : activeTagIndex === index - 1
      btn.classList.toggle('active', selected)
      btn.setAttribute('aria-pressed', String(selected))
    })
  }

  function selectTag(tagIndex: number): void {
    activeTagIndex = tagIndex
    const tag = tagIndex >= 0 ? file.tags[tagIndex] : null
    sequence = buildTagSequence(tag, totalFrames)
    if (sequence.length === 0) {
      sequence = [0]
    }
    seqPos = 0
    frameElapsed = 0
    updateTagButtons()
    updateTimelineTagMarkers()
    showFrame(sequence[0])
    if (playing && sequence.length <= 1) {
      setPlaying(false)
    } else {
      updatePlayButton()
    }
  }

  function selectFrame(frameIndex: number): void {
    const safeIndex = Math.max(0, Math.min(totalFrames - 1, frameIndex))
    const position = sequence.indexOf(safeIndex)
    if (position >= 0) {
      seqPos = position
    } else if (activeTagIndex !== -1) {
      // Clicking a frame outside the selected tag returns to the full timeline.
      activeTagIndex = -1
      sequence = buildTagSequence(null, totalFrames)
      seqPos = safeIndex
      updateTagButtons()
      updateTimelineTagMarkers()
    } else {
      seqPos = safeIndex
    }
    frameElapsed = 0
    showFrame(safeIndex)
  }

  function stepFrame(delta: number): void {
    if (sequence.length === 0) {
      return
    }
    if (sequence.length === 1) {
      showFrame(sequence[0])
      return
    }
    seqPos = (seqPos + delta + sequence.length) % sequence.length
    frameElapsed = 0
    showFrame(sequence[seqPos])
  }

  // ---------- Playback ----------
  function updatePlayButton(): void {
    const canPlay = sequence.length > 1
    playButton.disabled = !canPlay
    playButton.textContent = playing ? '⏸ 暂停' : '▶ 播放'
  }

  function playbackTick(timestamp: number): void {
    if (!playing) {
      return
    }
    if (lastTimestamp === null) {
      lastTimestamp = timestamp
    }
    let delta = timestamp - lastTimestamp
    lastTimestamp = timestamp
    if (delta > 250) {
      // Avoid catching up in a burst after the window was hidden.
      delta = 250
    }
    frameElapsed += delta * speed
    let guard = 0
    while (playing && guard++ < 10000) {
      const duration = frameDuration(file.frames[sequence[seqPos]])
      if (frameElapsed < duration) {
        break
      }
      frameElapsed -= duration
      seqPos = (seqPos + 1) % sequence.length
      showFrame(sequence[seqPos])
    }
    if (playing) {
      rafId = requestAnimationFrame(playbackTick)
    }
  }

  function setPlaying(next: boolean): void {
    if (next && sequence.length <= 1) {
      next = false
    }
    if (playing === next) {
      updatePlayButton()
      return
    }
    playing = next
    if (playing) {
      frameElapsed = 0
      lastTimestamp = null
      rafId = requestAnimationFrame(playbackTick)
    } else {
      cancelAnimationFrame(rafId)
    }
    updatePlayButton()
  }

  function togglePlay(): void {
    setPlaying(!playing)
  }

  // ---------- Thumbnails ----------
  function resetThumbs(): void {
    thumbToken += 1
    for (const wrapper of thumbWrappers) {
      wrapper.classList.add('placeholder')
      wrapper.replaceChildren()
    }
  }

  function renderThumbs(): void {
    const token = ++thumbToken
    let index = 0
    const step = () => {
      if (token !== thumbToken) {
        return
      }
      const start = performance.now()
      while (index < totalFrames && performance.now() - start < 8) {
        const wrapper = thumbWrappers[index]
        const thumb = renderThumbnail(file, index, hidden, 58, 44)
        wrapper.classList.remove('placeholder')
        wrapper.replaceChildren(thumb)
        index += 1
      }
      if (index < totalFrames) {
        requestAnimationFrame(step)
      }
    }
    requestAnimationFrame(step)
  }

  // ---------- Layers ----------
  function refreshLayerRows(): void {
    const visit = (nodes: LayerNode[], ancestorHidden: boolean) => {
      for (const node of nodes) {
        const ownHidden = hidden.has(node.layer.index)
        const effectivelyHidden = ancestorHidden || ownHidden
        const rowInfo = layerRows.get(node.layer.index)
        if (rowInfo) {
          rowInfo.row.classList.toggle('is-hidden', effectivelyHidden)
          rowInfo.input.checked = !ownHidden
          rowInfo.input.indeterminate = false
        }
        if (node.children.length > 0) {
          visit(node.children, effectivelyHidden)
        }
      }
    }
    visit(roots, false)
  }

  // ---------- Keyboard ----------
  function onKeyDown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null
    const isControl =
      target !== null &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'SELECT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'BUTTON' ||
        target.isContentEditable)
    const inputType = target instanceof HTMLInputElement ? target.type : ''
    const blocksArrows =
      target !== null &&
      (target.tagName === 'SELECT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable ||
        (target.tagName === 'INPUT' && inputType !== 'checkbox' && inputType !== 'radio'))

    if (event.key === ' ' || event.code === 'Space') {
      if (isControl) {
        return
      }
      event.preventDefault()
      togglePlay()
      return
    }
    if (blocksArrows) {
      return
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      stepFrame(-1)
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      stepFrame(1)
    } else if (event.key === 'Home') {
      event.preventDefault()
      if (sequence.length > 0) {
        seqPos = 0
        frameElapsed = 0
        showFrame(sequence[0])
      }
    } else if (event.key === 'End') {
      event.preventDefault()
      if (sequence.length > 0) {
        seqPos = sequence.length - 1
        frameElapsed = 0
        showFrame(sequence[seqPos])
      }
    }
  }
  window.addEventListener('keydown', onKeyDown)

  // ---------- Initial paint ----------
  setBackground(background)
  computeFitScale()
  applyZoom()
  refreshLayerRows()
  updateTagButtons()
  updateTimelineTagMarkers()
  updatePlayButton()
  showFrame(sequence[0] ?? 0)
  renderThumbs()

  return () => {
    cancelAnimationFrame(rafId)
    thumbToken += 1
    resizeObserver.disconnect()
    window.removeEventListener('keydown', onKeyDown)
  }
}

async function main(): Promise<void> {
  injectStyles()
  const root = make('div', { className: 'ase-app' })
  document.body.append(root)
  showLoading(root)

  let doc
  try {
    if (!window.orca || !orca.document) {
      throw new Error('这个文件需要在 Orca 的插件编辑器中打开')
    }
    doc = await orca.document.session<Uint8Array>({
      decode: (content) => {
        if (content.kind !== 'bytes') {
          throw new Error('Aseprite Viewer 需要以二进制方式打开文件')
        }
        return new Uint8Array(content.bytes.slice(0))
      }
    })
  } catch (error) {
    showError(root, error)
    return
  }

  let generation = 0
  let cleanup: () => void = () => {}

  const load = async (bytes: Uint8Array) => {
    const currentGeneration = ++generation
    cleanup()
    cleanup = () => {}
    showLoading(root)
    try {
      const file = await parseAseprite(bytes)
      if (currentGeneration !== generation) {
        return
      }
      cleanup = mount(root, file)
    } catch (error) {
      if (currentGeneration !== generation) {
        return
      }
      showError(root, error)
    }
  }

  await load(doc.value)
  doc.onReplace((bytes) => {
    void load(bytes)
  })
}

void main()
