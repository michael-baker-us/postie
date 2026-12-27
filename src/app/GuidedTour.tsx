import { ArrowLeft, ArrowRight, Check, Compass, List, X } from 'lucide-react'
import { Fragment, useLayoutEffect, useRef, useState } from 'react'
import type { Entry } from '../model'
import type { WorkspaceState } from '../workspace/useWorkspace'
import { ShortcutKey } from './footerShortcuts'
import { tourSteps } from './tourSteps'
import { position, targetFor, visible } from './tourPosition'

export function GuidedTour({
  workspace,
  openEnvironment,
  edit,
  paused,
  close,
}: {
  workspace: WorkspaceState
  openEnvironment: () => void
  edit: (entry: Entry) => void
  paused: boolean
  close: () => void
}) {
  const lastRequest = useRef<string | undefined>(undefined)
  const current = workspace.entry
  useLayoutEffect(() => {
    if (current?.request) lastRequest.current = current.id
  }, [current])
  const steps = tourSteps(workspace, openEnvironment, edit, lastRequest.current)
  const [index, setIndex] = useState(0)
  const [menu, setMenu] = useState(false)
  const card = useRef<HTMLDivElement>(null)
  const ring = useRef<HTMLDivElement>(null)
  const peer = useRef<HTMLDivElement>(null)
  const shade = useRef<HTMLDivElement>(null)
  const step = steps[index]
  const action = step.action
  function finish() {
    close()
    document.querySelector<HTMLButtonElement>('.tourTrigger')?.focus()
  }
  function move(delta: number) {
    let next = index + delta
    while (steps[next] && !targetFor(steps[next])) next += delta
    if (steps[next]) setIndex(next)
    else if (delta > 0) finish()
  }
  useLayoutEffect(() => {
    if (paused) return
    const panel = card.current!
    const highlight = ring.current!
    const update = () =>
      position(panel, highlight, peer.current!, shade.current!, menu ? undefined : step)
    update()
    const observer = new ResizeObserver(update)
    observer.observe(panel)
    const target = targetFor(step)
    if (target) observer.observe(target)
    const related = visible(step.related)
    if (related) observer.observe(related)
    const tree = document.querySelector('.treeview')
    if (tree && step.related) observer.observe(tree)
    window.addEventListener('resize', update)
    document.addEventListener('scroll', update, true)
    function keydown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
      if (event.key === 'Escape') {
        event.preventDefault()
        if (menu) setMenu(false)
        else finish()
      } else if (!menu && panel.contains(event.target as Node)) {
        if (event.key === 'ArrowRight') move(1)
        if (event.key === 'ArrowLeft') move(-1)
      }
    }
    document.addEventListener('keydown', keydown)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', update)
      document.removeEventListener('scroll', update, true)
      document.removeEventListener('keydown', keydown)
    }
  })
  useLayoutEffect(() => {
    if (paused) return
    card.current?.focus({ preventScroll: true })
    if (menu) card.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [paused, menu, index])
  if (paused) return null
  const last = index === steps.length - 1
  return (
    <>
      <div className="tourShade" ref={shade} aria-hidden="true" />
      <div className="tourPeer" ref={peer} aria-hidden="true" />
      <div className="tourRing" ref={ring} aria-hidden="true" />
      <div
        className="tourCard"
        data-section={step.section}
        data-history={(step.history && !menu) || undefined}
        role="dialog"
        aria-label="Postie tour"
        ref={card}
        tabIndex={-1}
      >
        <div className="tourRow">
          <Compass size={16} />
          <strong>Postie tour</strong>
          <span>
            {index + 1} / {steps.length}
          </span>
          <div className="spacer" />
          <button onClick={finish} aria-label="Close tour">
            <X size={16} />
          </button>
        </div>
        {menu ? (
          <div className="tourList">
            {steps.map((item, i) => (
              <Fragment key={item.title}>
                {item.section !== steps[i - 1]?.section && <strong>{item.section}</strong>}
                <button
                  aria-current={i === index}
                  onClick={() => {
                    setIndex(i)
                    setMenu(false)
                  }}
                >
                  <span>{i + 1}</span>
                  {item.title}
                </button>
              </Fragment>
            ))}
          </div>
        ) : (
          <div aria-live="polite" aria-atomic="true">
            <h2>
              {step.title}
              {step.shortcut && <ShortcutKey action={step.shortcut} />}
            </h2>
            <p>{step.text}</p>
            {step.detail}
            {step.example && <code>{step.example}</code>}
            {action && (
              <button
                className="tourAction"
                onClick={() => {
                  action.run()
                  if (action.advance) setIndex(index + 1)
                }}
              >
                {action.label}
              </button>
            )}
            <small>{step.unavailable ?? 'Open a request to see this control.'}</small>
          </div>
        )}
        <div className="tourRow">
          <button aria-expanded={menu} onClick={() => setMenu(!menu)}>
            <List size={15} />
            {menu ? 'Resume' : 'All steps'}
          </button>
          <div className="spacer" />
          {!menu && (
            <>
              <button aria-label="Previous step" disabled={index === 0} onClick={() => move(-1)}>
                <ArrowLeft size={15} />
              </button>
              <button className="solid" onClick={() => move(1)}>
                {last ? 'Finish' : 'Next'}
                {last ? <Check size={15} /> : <ArrowRight size={15} />}
              </button>
            </>
          )}
        </div>
      </div>
    </>
  )
}
