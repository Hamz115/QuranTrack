import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { TourStepDef } from '../lib/tour'
import { positionGuide, positionOverview } from '../lib/tourLayout'
import './TourGuide.css'

const find = (selector: string) => document.querySelector<HTMLElement>(selector)
const anchor = (name: string) => `[data-tour="${name}"]`
const popup = '[data-tour="word-popup"][open]'
const confirm = '.app-confirm-dialog[role="alertdialog"]'

function locate(step: TourStepDef) {
  if (step.overview === 'mistakes') return find(popup)
  if (step.overview) {
    const page = find(step.overview === 'reader' ? anchor('reader-page') : '.approved-classroom-page')
    // Wait for the current sheet and its font, including on a slow first load.
    return page?.querySelector('.mushaf-page [aria-hidden="false"]') ? page : null
  }
  if (step.wordIndex != null) {
    // Exclude verse endings, adjacent sheets and words without a selectable Harakah.
    const words = [...document.querySelectorAll<HTMLElement>('[data-tour="quran-page"] [aria-hidden="false"] [data-word-key].cursor-pointer')]
      .filter(word => /[\u064b-\u065e\u0670]/.test(word.title))
    return words[step.wordIndex % words.length]
  }
  switch (step.target) {
    // Sessions also offers New Session while Back is returning to Home.
    case 'start-class-btn': return find('.jr-primary[data-tour="start-class-btn"]')
    case 'quran-page': return find('[data-tour="quran-page"] [aria-hidden="false"] [data-word-key].cursor-pointer')?.parentElement
    case 'ayah-range': {
      const fields = find(anchor(step.target))
      // Side-by-side fields share the picker grid on wide screens.
      return fields?.getClientRects().length ? fields : fields?.parentElement
    }
    case 'hifz-section': return find('[data-tour="hifz-section"] .new-session-include-toggle')
    case 'reader-page': return find('[data-tour="reader-page"] .surah-switch')
    case 'settings-section': return find('.approved-settings-page > .card:nth-last-child(2)')
    default: return step.target ? find(anchor(step.target)) : null
  }
}

interface Props {
  steps: TourStepDef[]
  index: number
  session?: string
  move: (index: number, session?: string) => void
}

export default function TourGuide({ steps, index, session, move }: Props) {
  const step = steps[index]
  const previous = steps[index - 1]
  const panel = useRef<HTMLElement>(null)
  const ring = useRef<HTMLDivElement>(null)
  const advance = useRef(move)
  const [retry, setRetry] = useState(0)
  const [missing, setMissing] = useState(false)
  const [included, setIncluded] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const last = index === steps.length - 1
  const back = previous && previous.action !== 'create' && !last
  const interactive = step.action && !included

  useLayoutEffect(() => { advance.current = move })

  useLayoutEffect(() => {
    const card = panel.current!
    const highlight = ring.current!
    const { action, target, overview } = step
    let focus: HTMLElement | null = null
    let frame = 0
    let timeout = 0
    let waiting = false
    let finished = false
    const abort = new AbortController()
    const { signal } = abort
    const go = (to: number, id?: string) => {
      if (finished) return
      finished = true
      advance.current(to, id)
    }
    const layout = () => {
      if (overview && focus) positionOverview(card, focus)
      else positionGuide(card, highlight, focus)
    }
    const resize = new ResizeObserver(layout)
    resize.observe(card)
    window.addEventListener('scroll', layout, { signal, capture: true })
    window.addEventListener('resize', layout, { signal })
    window.visualViewport?.addEventListener('resize', layout, { signal })
    window.visualViewport?.addEventListener('scroll', layout, { signal })

    // Back restores only presentation state. Never repeat a save, creation or deletion.
    if (target === 'add-student-btn') find(anchor('close-add-contact-dialog'))?.click()
    if (target === 'close-add-contact-dialog' && !find(anchor(target))) find(anchor('add-student-btn'))?.click()
    if (target === 'next-portions-btn' && find(anchor('create-class-btn'))) {
      find('.new-session-dialog-footer button:first-child')?.click()
    }
    if (action === 'word') find(popup + ' .classroom-word-cancel')?.click()
    if ((action === 'mark' || overview === 'mistakes') && !find(popup)) {
      const word = previous.overview === 'mistakes' ? steps[index - 2] : previous
      locate(word)?.click()
    }
    if (target === 'notes-btn') find('[aria-label="Close notes"]')?.click()
    if (action === 'save' && !find(anchor(target!))) find(anchor('notes-btn'))?.click()

    // Back, rotation and a cancelled delete can leave the right control in
    // a closed sheet. Restore only the sheet, never the action it contains.
    const restoreSheet = () => {
      const sheet = document.querySelector<HTMLDialogElement>('#classroom-details')
      if (!sheet || !focus || find(confirm)) return
      if (sheet.contains(focus)) {
        if (!sheet.open) sheet.show()
      } else if (sheet.open) sheet.close()
    }
    const seek = () => {
      if (finished) return
      focus = locate(step) ?? null
      const inSession = step.screen !== 'classroom' || location.pathname === '/sessions/' + session
      if (step.screen === 'classroom' && inSession) restoreSheet()
      if (!inSession || ((target || action || overview) && !focus?.getClientRects().length)) {
        focus = null
        frame = requestAnimationFrame(seek)
        return
      }
      clearTimeout(timeout)
      if (focus) {
        if (target === 'hifz-section') setIncluded(focus.getAttribute('aria-pressed') === 'true')
        focus.dataset.guideFocus = ''
        if (overview) {
          if (overview !== 'mistakes') focus.scrollIntoView({ behavior: 'instant', block: 'start' })
          focus.dataset.guideOverview = overview
        } else focus.scrollIntoView({ behavior: 'instant', block: 'center', inline: 'nearest' })
        resize.observe(focus)
      }
      layout()
      card.dataset.ready = ''
      card.focus({ preventScroll: true })
    }
    timeout = window.setTimeout(() => {
      cancelAnimationFrame(frame)
      setMissing(true)
      card.dataset.ready = ''
    }, 6000)
    frame = requestAnimationFrame(seek)

    // Some controls open on a long press. Others reject the release click or
    // stay open on failure. Use the actual result for these transitions.
    const check = () => {
      if (finished || !focus) return
      if (action === 'word' && find(popup)) go(index + 1)
      if (action === 'delete') {
        const dialog = find(confirm)
        setConfirming(!!dialog)
        if (!dialog && focus.isConnected && !focus.getClientRects().length) {
          restoreSheet()
          focus.scrollIntoView({ behavior: 'instant', block: 'center' })
        }
      }
      if (!waiting) return
      if (action === 'create') {
        const match = location.pathname.match(/^\/sessions\/([^/]+)$/)
        if (match) return go(index + 1, match[1])
      }
      if (action === 'delete' && location.pathname === '/sessions') return go(index + 1)
      if (action === 'save' && !find(anchor('notes-textarea'))) return go(index + 1)
      if (action === 'mark' && !find(popup)) return go(index + 1)
      if (focus.isConnected && !focus.matches(':disabled') && !find(confirm + ' :disabled')) {
        waiting = false
        setBusy(false)
      }
    }
    const changes = new MutationObserver(check)
    changes.observe(document.getElementById('root')!, { subtree: true, childList: true, attributes: true,
      attributeFilter: ['open', 'disabled'] })

    const allowed = (node: Element) =>
      card.contains(node) || (action === 'delete' && !!node.closest(confirm)) ||
      (!!focus?.contains(node) && (action || target === 'notes-textarea') &&
        !(target === 'hifz-section' && focus.getAttribute('aria-pressed') === 'true'))
    const guard = (event: Event) => {
      if (!(event.target instanceof Element) || allowed(event.target)) return
      event.stopPropagation()
      event.preventDefault()
    }
    for (const type of ['pointerdown', 'mousedown', 'click', 'contextmenu']) {
      document.addEventListener(type, guard, { capture: true, signal })
    }
    document.addEventListener('keydown', event => {
      if (action === 'delete' && find(confirm)) return
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        if (!waiting) go(-1)
      } else if (event.key === 'Tab') {
        const buttons = 'button:enabled, select:enabled, textarea:enabled'
        const items = [...card.querySelectorAll<HTMLElement>(buttons)]
        if (focus && allowed(focus)) {
          if (focus.matches(buttons)) items.push(focus)
          else items.push(...focus.querySelectorAll<HTMLElement>(buttons))
        }
        event.preventDefault()
        const current = items.indexOf(document.activeElement as HTMLElement)
        items[(current + (event.shiftKey ? -1 : 1) + items.length) % items.length]?.focus()
      } else if ((event.key === 'Enter' || event.key === ' ') && action === 'word') {
        if (document.activeElement === card) focus?.click()
      }
    }, { capture: true, signal })

    const act = (event: Event) => {
      const node = event.target
      if (!(node instanceof Element) || !action || finished || event.defaultPrevented) return
      if (action === 'delete' && node.closest(confirm + ' .app-danger-button')) {
        waiting = true
        setBusy(true)
        return
      }
      if (!focus?.contains(node) || waiting) return
      if (action === 'change' || (action === 'click' && node.closest('button'))) go(index + 1)
      if (action === 'mark' && !node.closest('button')) return
      if (action === 'create' || action === 'save' || action === 'mark') {
        waiting = true
        setBusy(true)
        frame = requestAnimationFrame(check)
      }
    }
    document.addEventListener(action === 'change' ? 'change' : 'click', act, { signal })
    return () => {
      abort.abort()
      clearTimeout(timeout)
      cancelAnimationFrame(frame)
      changes.disconnect()
      resize.disconnect()
      if (focus) delete focus.dataset.guideFocus
      if (overview && focus) {
        delete focus.dataset.guideOverview
        focus.style.removeProperty('--guide-scale')
        focus.style.removeProperty('--guide-left')
        focus.style.removeProperty('--guide-top')
      }
      delete card.dataset.ready
    }
  }, [index, steps, step, previous, session, retry])

  return createPortal(<>
    <div className="qt-guide-ring" ref={ring} hidden={confirming || !!step.overview} aria-hidden="true" />
    <aside ref={panel} className="qt-guide" data-step={index + 1} data-overview={step.overview} tabIndex={-1}
      hidden={confirming} role="dialog" aria-labelledby="guide-title" aria-describedby="guide-instruction">
      <header><span>QuranTrack guide</span><span>{index + 1} / {steps.length}</span>
        <progress value={index + 1} max={steps.length} /></header>
      <h2 id="guide-title">{step.title}</h2>
      <p id="guide-instruction">{missing ? 'This control hasn’t loaded. Try again or exit the guide.' :
        included ? 'Hifz is already included. Choose Next to review the range.' : step.description}</p>
      <footer>
        {!last && <button disabled={busy} onClick={() => move(-1)}>Skip tour</button>}
        {back && <button disabled={busy} onClick={() => move(index - 1)}>Back</button>}
        {missing ? <button className="qt-guide-next" onClick={() => {
          setMissing(false)
          setRetry(retry + 1)
        }}>Retry</button> : !interactive && <button className="qt-guide-next" onClick={() => move(index + 1)}>
          {last ? 'Finish' : index === 0 ? 'Start tour' : 'Next'}</button>}
      </footer>
    </aside>
  </>, document.body)
}
