export const styles = `
:root {
  color-scheme: light dark;
}

html, body {
  margin: 0;
  height: 100%;
  overflow: hidden;
  background: var(--orca-background);
  color: var(--orca-foreground);
  font-family: var(--orca-font-sans);
  font-size: 13px;
}

*, *::before, *::after {
  box-sizing: border-box;
}

button, select, input {
  font-family: inherit;
}

.ase-app {
  display: flex;
  flex-direction: column;
  height: 100vh;
  min-height: 0;
  background: var(--orca-background);
  color: var(--orca-foreground);
}

.toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 8px;
  min-height: 46px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--orca-border);
  background: var(--orca-card);
  color: var(--orca-card-foreground);
  flex: none;
}

.toolbar-group {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.separator {
  width: 1px;
  height: 20px;
  background: var(--orca-border);
  margin: 0 2px;
  flex: none;
}

.file-summary {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  margin-right: 4px;
}

.file-badge {
  width: 22px;
  height: 22px;
  border-radius: 6px;
  flex: none;
  background:
    linear-gradient(135deg, transparent 0 38%, rgba(255,255,255,.75) 38% 50%, transparent 50% 62%, rgba(255,255,255,.45) 62% 74%, transparent 74%),
    linear-gradient(135deg, #ff6b6b, #f7b731 48%, #20bf6b 100%);
  box-shadow: inset 0 0 0 1px rgba(0,0,0,.15);
}

.file-title {
  font-weight: 600;
  font-size: 13px;
  white-space: nowrap;
}

.file-meta {
  color: var(--orca-muted-foreground);
  font-size: 11.5px;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.spacer {
  flex: 1 1 auto;
}

.btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 28px;
  padding: 0 9px;
  border-radius: 6px;
  border: 1px solid transparent;
  background: transparent;
  color: inherit;
  font-size: 12.5px;
  line-height: 1;
  cursor: pointer;
  white-space: nowrap;
  user-select: none;
  transition: background 120ms ease, border-color 120ms ease, color 120ms ease;
}

.btn:hover {
  background: var(--orca-accent);
  color: var(--orca-accent-foreground);
}

.btn:active {
  transform: translateY(0.5px);
}

.btn:disabled {
  opacity: 0.4;
  cursor: default;
  pointer-events: none;
}

.btn:focus-visible,
.tag-item:focus-visible,
.frame-cell:focus-visible,
.select:focus-visible {
  outline: 2px solid var(--orca-ring);
  outline-offset: 1px;
}

.btn.icon {
  width: 30px;
  padding: 0;
  font-size: 12px;
}

.btn.bordered {
  border-color: var(--orca-border);
}

.btn.primary {
  background: var(--orca-primary);
  color: var(--orca-primary-foreground);
  border-color: transparent;
  min-width: 64px;
}

.btn.primary:hover {
  background: color-mix(in srgb, var(--orca-primary) 88%, white);
  color: var(--orca-primary-foreground);
}

.btn.active,
.btn[aria-pressed="true"] {
  background: var(--orca-accent);
  color: var(--orca-accent-foreground);
  border-color: var(--orca-border);
}

.segmented {
  display: inline-flex;
  align-items: center;
  height: 28px;
  border: 1px solid var(--orca-border);
  border-radius: 7px;
  padding: 2px;
  gap: 1px;
  background: transparent;
}

.segmented .btn {
  height: 22px;
  padding: 0 8px;
  border-radius: 5px;
  font-size: 11.5px;
}

.segmented .btn.active {
  background: var(--orca-accent);
  color: var(--orca-accent-foreground);
  border-color: transparent;
}

.select {
  height: 28px;
  padding: 0 22px 0 8px;
  border-radius: 6px;
  border: 1px solid var(--orca-border);
  background-color: var(--orca-background);
  color: var(--orca-foreground);
  font-size: 12px;
  cursor: pointer;
}

.warning-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 999px;
  background: #f7b73133;
  color: #d98e04;
  font-size: 11px;
  font-weight: 700;
  cursor: help;
}

.main {
  display: flex;
  flex: 1 1 auto;
  min-height: 0;
  min-width: 0;
}

.viewport {
  position: relative;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  overflow: auto;
  display: flex;
  background:
    radial-gradient(circle at 1px 1px, color-mix(in srgb, var(--orca-foreground) 7%, transparent) 1px, transparent 0) 0 0 / 18px 18px,
    var(--orca-background);
}

.stage {
  margin: auto;
  padding: 28px;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
}

.canvas-shell {
  position: relative;
  line-height: 0;
  border-radius: 4px;
  box-shadow:
    0 0 0 1px color-mix(in srgb, var(--orca-foreground) 22%, transparent),
    0 10px 32px rgba(0, 0, 0, 0.22);
  overflow: hidden;
}

.canvas-shell.bg-checker {
  background: repeating-conic-gradient(#d2d2d6 0% 25%, #f4f4f6 0% 50%) 50% / 16px 16px;
}

.canvas-shell.bg-dark {
  background: #17171b;
}

.canvas-shell.bg-light {
  background: #ffffff;
}

.canvas-shell canvas {
  display: block;
  image-rendering: pixelated;
  image-rendering: crisp-edges;
}

.sidebar {
  flex: none;
  width: 232px;
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-left: 1px solid var(--orca-border);
  background: var(--orca-card);
  color: var(--orca-card-foreground);
}

.sidebar-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
}

.sidebar-section {
  padding: 10px 10px 12px;
  border-bottom: 1px solid var(--orca-border);
}

.sidebar-section:last-child {
  border-bottom: 0;
}

.section-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 0 2px 7px;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  color: var(--orca-muted-foreground);
}

.section-count {
  font-weight: 500;
  letter-spacing: 0;
  font-variant-numeric: tabular-nums;
}

.tag-list,
.layer-list {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.tag-item {
  appearance: none;
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 28px;
  padding: 4px 7px;
  border-radius: 6px;
  border: 1px solid transparent;
  background: transparent;
  color: inherit;
  font-size: 12.5px;
  text-align: left;
  cursor: pointer;
}

.tag-item:hover {
  background: var(--orca-accent);
  color: var(--orca-accent-foreground);
}

.tag-item.active {
  background: var(--orca-accent);
  color: var(--orca-accent-foreground);
  border-color: var(--orca-border);
}

.tag-dot {
  width: 9px;
  height: 9px;
  border-radius: 2px;
  flex: none;
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.18);
}

.tag-name {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tag-range {
  flex: none;
  font-size: 10.5px;
  color: var(--orca-muted-foreground);
  font-variant-numeric: tabular-nums;
}

.tag-item.active .tag-range,
.tag-item:hover .tag-range {
  color: inherit;
  opacity: 0.72;
}

.tag-empty,
.layer-empty {
  padding: 4px 6px;
  color: var(--orca-muted-foreground);
  font-size: 11.5px;
  line-height: 1.5;
}

.layer-row {
  display: flex;
  align-items: center;
  gap: 7px;
  min-height: 25px;
  padding: 2px 6px;
  border-radius: 5px;
  font-size: 12px;
  cursor: pointer;
  user-select: none;
}

.layer-row:hover {
  background: var(--orca-accent);
  color: var(--orca-accent-foreground);
}

.layer-row.group {
  font-weight: 600;
}

.layer-row input[type="checkbox"] {
  margin: 0;
  width: 13px;
  height: 13px;
  flex: none;
  accent-color: var(--orca-primary);
  cursor: pointer;
}

.layer-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
}

.layer-kind {
  flex: none;
  font-size: 9.5px;
  padding: 1px 4px;
  border-radius: 4px;
  border: 1px solid var(--orca-border);
  color: var(--orca-muted-foreground);
  line-height: 1.2;
}

.layer-row.is-hidden .layer-name {
  opacity: 0.45;
  text-decoration: line-through;
}

.timeline {
  flex: none;
  height: 140px;
  display: flex;
  flex-direction: column;
  border-top: 1px solid var(--orca-border);
  background: var(--orca-card);
  color: var(--orca-card-foreground);
  min-width: 0;
}

.timeline-head {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 29px;
  padding: 0 12px;
  flex: none;
  border-bottom: 1px solid var(--orca-border);
  font-size: 11.5px;
  color: var(--orca-muted-foreground);
}

.timeline-title {
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.07em;
  text-transform: uppercase;
}

.timeline-status {
  color: var(--orca-foreground);
  font-variant-numeric: tabular-nums;
}

.timeline-hint {
  margin-left: auto;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.timeline-strip {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  align-items: flex-start;
  gap: 6px;
  padding: 8px 12px 10px;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: thin;
}

.frame-cell {
  appearance: none;
  position: relative;
  flex: none;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  min-width: 50px;
  padding: 4px 5px 6px;
  border-radius: 7px;
  border: 1px solid transparent;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font: inherit;
  line-height: 1;
}

.frame-cell:hover {
  background: var(--orca-accent);
  color: var(--orca-accent-foreground);
}

.frame-cell.current {
  background: var(--orca-accent);
  color: var(--orca-accent-foreground);
  border-color: var(--orca-primary);
}

.frame-cell.in-tag::after {
  content: "";
  position: absolute;
  left: 6px;
  right: 6px;
  bottom: 2px;
  height: 2px;
  border-radius: 1px;
  background: var(--tag-color, var(--orca-primary));
}

.frame-thumb {
  width: 58px;
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border-radius: 4px;
  border: 1px solid var(--orca-border);
  background: repeating-conic-gradient(color-mix(in srgb, var(--orca-foreground) 18%, transparent) 0% 25%, transparent 0% 50%) 50% / 12px 12px;
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--orca-background) 35%, transparent);
}

.frame-thumb canvas {
  display: block;
  max-width: 100%;
  max-height: 100%;
  image-rendering: pixelated;
  image-rendering: crisp-edges;
}

.frame-thumb.placeholder::before {
  content: "";
  width: 10px;
  height: 10px;
  border-radius: 50%;
  border: 1.5px solid var(--orca-muted-foreground);
  opacity: 0.35;
}

.frame-index {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.frame-cell.current .frame-index {
  font-weight: 700;
}

.frame-ms {
  font-size: 9.5px;
  color: var(--orca-muted-foreground);
  font-variant-numeric: tabular-nums;
}

.frame-cell.current .frame-ms,
.frame-cell:hover .frame-ms {
  color: inherit;
  opacity: 0.72;
}

.empty-state,
.error-state {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 32px;
  text-align: center;
  color: var(--orca-muted-foreground);
}

.empty-state h2,
.error-state h2 {
  margin: 0;
  font-size: 15px;
  color: var(--orca-foreground);
}

.error-state p {
  margin: 0;
  max-width: 520px;
  line-height: 1.6;
  user-select: text;
}

.error-code {
  font-family: var(--orca-font-mono);
  font-size: 11.5px;
  padding: 4px 8px;
  border-radius: 6px;
  background: var(--orca-muted);
  color: var(--orca-foreground);
  max-width: 90%;
  overflow-wrap: anywhere;
}

.loading-state {
  flex: 1 1 auto;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--orca-muted-foreground);
  gap: 10px;
}

.spinner {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 2px solid var(--orca-border);
  border-top-color: var(--orca-primary);
  animation: ase-spin 700ms linear infinite;
}

@keyframes ase-spin {
  to { transform: rotate(360deg); }
}

@media (max-width: 720px) {
  .sidebar {
    width: 186px;
  }

  .timeline-hint {
    display: none;
  }
}
`
