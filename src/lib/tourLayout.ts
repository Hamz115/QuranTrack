// Reserve a separate strip for the instructions. Fit the live view uniformly
// so line breaks, page-specific fonts and the entire footer stay together.
export function positionOverview(panel: HTMLElement, view: HTMLElement) {
  const viewport = window.visualViewport
  const x = viewport?.offsetLeft ?? 0
  const y = viewport?.offsetTop ?? 0
  const w = viewport?.width ?? document.documentElement.clientWidth
  const h = viewport?.height ?? window.innerHeight
  const margin = 8
  const choices = view.dataset.guideOverview === 'mistakes'
  const tabs = document.querySelector('.qt-tabs')?.getBoundingClientRect()
  const bottom = tabs?.height ? Math.min(tabs.top, y + h) : y + h
  panel.style.width = Math.min(choices ? view.offsetWidth : 490, w - margin * 2) + 'px'
  panel.style.maxHeight = Math.floor(h * 0.48) + 'px'
  const top = bottom - panel.offsetHeight - margin
  panel.style.top = top + 'px'

  view.style.removeProperty('--guide-scale')
  const rect = view.getBoundingClientRect()
  const start = choices ? y + margin : rect.top
  const scale = Math.min(1, Math.max(0, top - margin - start) / rect.height)
  let center = rect.left + rect.width / 2
  if (choices) {
    // Keep the two panels together, beside the paper when there is room.
    const paper = document.querySelector('[data-tour="quran-page"]')?.getBoundingClientRect()
    center = paper && w - paper.right >= rect.width + margin * 2
      ? (w + paper.right) / 2 : x + w / 2
    view.style.setProperty('--guide-left', center - rect.width / 2 + 'px')
    view.style.setProperty('--guide-top', top - margin - scale * rect.height + 'px')
  }
  panel.style.left = center - panel.offsetWidth / 2 + 'px'
  view.style.setProperty('--guide-scale', String(scale))
}

// Both the modal body and the reading panel can scroll independently of the page.
export function positionGuide(panel: HTMLElement, ring: HTMLElement, target: HTMLElement | null) {
  const viewport = window.visualViewport
  const x = viewport?.offsetLeft ?? 0
  const y = viewport?.offsetTop ?? 0
  const w = viewport?.width ?? document.documentElement.clientWidth
  const h = viewport?.height ?? window.innerHeight
  const margin = 10
  const gap = 16
  const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(n, high))
  panel.style.width = Math.min(346, w - margin * 2) + 'px'
  panel.style.maxHeight = h - margin * 2 + 'px'
  const width = panel.offsetWidth
  const height = panel.offsetHeight
  let left = (w - width) / 2
  let top = (h - height) / 2
  const rect = target?.getBoundingClientRect()
  if (rect) {
    let l = Math.max(4, rect.left - x - 5)
    let r = Math.min(w - 4, rect.right - x + 5)
    let t = Math.max(4, rect.top - y - 5)
    let b = Math.min(h - 4, rect.bottom - y + 5)
    for (let parent = target?.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
      const style = getComputedStyle(parent)
      if (style.display === 'contents') continue
      const bounds = parent.getBoundingClientRect()
      if (style.overflowY !== 'visible') {
        t = Math.max(t, bounds.top - y)
        b = Math.min(b, bounds.bottom - y)
      }
      if (style.overflowX !== 'visible') {
        l = Math.max(l, bounds.left - x)
        r = Math.min(r, bounds.right - x)
      }
    }
    if (l < r && t < b) {
      const side = Math.max(l, w - r) >= width + gap + margin
      if (side) {
        left = w - r > l ? r + gap : l - gap - width
        top = (t + b - height) / 2
      } else {
        left = (l + r - width) / 2
        const above = t > h - b
        const available = Math.max(t, h - b) - gap - margin
        // For large overview panels frame just the visible portion. On a
        // short visual viewport (keyboard open), keep the guide scrollable.
        if (height > available) {
          const limit = Math.max(96, (h - (gap + margin) * 2) / 2)
          const size = Math.min(height, Math.max(available, limit))
          panel.style.maxHeight = size + 'px'
          if (above) t = size + gap + margin
          else b = h - size - gap - margin
        }
        // Keep the top of the Mushaf visible while pointing out the Details button.
        if (target?.dataset.tour === 'open-details' && !above) {
          top = h - panel.offsetHeight - margin
        } else {
          top = above ? t - gap - panel.offsetHeight : b + gap
        }
      }
      Object.assign(ring.style, { left: x + l + 'px', top: y + t + 'px',
        width: Math.max(0, r - l) + 'px', height: Math.max(0, b - t) + 'px' })
    } else ring.style.width = ring.style.height = '0px'
  } else ring.style.width = ring.style.height = '0px'
  panel.style.left = x + clamp(left, margin, w - width - margin) + 'px'
  panel.style.top = y + clamp(top, margin, h - panel.offsetHeight - margin) + 'px'
}
