import { useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Compass,
  House,
  Menu,
  Search,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { Home } from './Home'
import { Article } from './Article'
import { sections, topics, topicById, searchTopics } from './topics'
import './help.css'

type Destination = { id: string; query: string }
type Picture = { src: string; alt: string }
const initial: Destination = { id: '', query: '' }
export default function HelpCenter({
  close,
  startTour,
  touring,
}: {
  close: () => void
  startTour: () => void
  touring: boolean
}) {
  const [where, set] = useState(initial)
  const past = useRef<Destination[]>([])
  const [section, expand] = useState<string>(sections[0].label)
  const [menu, showMenu] = useState(false)
  const [picture, zoom] = useState<Picture>()
  const [large, resize] = useState(false)
  const trigger = useRef<HTMLElement | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const { id, query } = where
  const current = topicById.get(id)
  const results = query.trim() ? searchTopics(query) : undefined
  const index = current ? topics.indexOf(current) : -1
  useLayoutEffect(() => {
    const panel = dialog.current!
    const previous = document.activeElement
    panel.showModal()
    search.current?.focus()
    return () => {
      panel.close()
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true })
    }
  }, [])
  useLayoutEffect(() => {
    content.current?.scrollTo(0, 0)
    if (current && !results) {
      expand(current.label)
      if (document.activeElement !== search.current) content.current?.focus({ preventScroll: true })
    }
  }, [id, query])
  useLayoutEffect(() => {
    dialog.current
      ?.querySelector('.helpIndex [aria-current="page"]')
      ?.scrollIntoView({ block: 'nearest' })
  }, [section, id, menu])
  function open(next: string) {
    if (next === id && !query) {
      showMenu(false)
      return
    }
    if (next && document.activeElement === search.current) content.current?.focus()
    if (next) past.current.push(where)
    else past.current = []
    set({ id: next, query: '' })
    showMenu(false)
  }
  function back() {
    const dest = past.current.pop() ?? initial
    set(dest)
    if (!dest.id || dest.query) search.current?.focus()
  }
  function escape() {
    if (picture) {
      zoom(undefined)
      resize(false)
      requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }))
    } else if (menu) showMenu(false)
    else if (query) set({ ...where, query: '' })
    else close()
  }
  return (
    <dialog
      className="helpCenter"
      aria-label="Help & documentation"
      ref={dialog}
      onCancel={(event) => {
        event.preventDefault()
        escape()
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          escape()
        }
        if (!picture && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
          event.preventDefault()
          search.current?.focus()
          search.current?.select()
        }
      }}
      onClick={(event) => {
        if (event.target === dialog.current) escape()
      }}
    >
      {picture && (
        <div className="helpViewer">
          <div className="helpBar">
            <span>{picture.alt}</span>
            <button aria-label={large ? 'Fit image' : 'Zoom in'} onClick={() => resize(!large)}>
              {large ? <ZoomOut /> : <ZoomIn />}
            </button>
            <button autoFocus aria-label="Close image" onClick={escape}>
              <X />
            </button>
          </div>
          <div className="helpZoom" data-large={large}>
            <img src={picture.src} alt={picture.alt} onClick={() => resize(!large)} />
          </div>
        </div>
      )}
      <div className="helpFrame" inert={!!picture} data-menu={menu}>
        <div className="helpBar">
          <button
            className="helpMenu"
            aria-label="Browse topics"
            aria-expanded={menu}
            onClick={() => showMenu(!menu)}
          >
            <Menu size={18} />
          </button>
          <button className="helpBrand" onClick={() => open('')}>
            <BookOpen size={19} /> Postie Help
          </button>
          <div className="helpSearch">
            <Search size={16} />
            <input
              ref={search}
              aria-label="Search documentation"
              placeholder="Search guides, commands and flags…"
              value={query}
              onChange={(e) => {
                set({ ...where, query: e.target.value })
                showMenu(false)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && results?.length) open(results[0].topic.id)
                else if (e.key === 'ArrowDown' && results?.length) {
                  e.preventDefault()
                  content.current?.querySelector('button')?.focus()
                }
              }}
            />
            {query && (
              <button
                aria-label="Clear help search"
                onClick={() => {
                  set({ ...where, query: '' })
                  search.current?.focus()
                }}
              >
                <X size={15} />
              </button>
            )}
          </div>
          <button
            className="helpTour"
            aria-label={touring ? 'Resume tour' : 'Start guided tour'}
            onClick={startTour}
          >
            <Compass size={16} />
            <span>{touring ? 'Resume tour' : 'Guided tour'}</span>
          </button>
          <button aria-label="Close help" onClick={close}>
            <X size={18} />
          </button>
        </div>
        <div className="helpBody">
          <div className="helpIndex" role="navigation" aria-label="Documentation topics">
            <button className={!current && !results ? 'chosen' : ''} onClick={() => open('')}>
              <House size={16} />
              Overview
            </button>
            {sections.map(({ label, Icon, items }) => (
              <div key={label}>
                <button
                  aria-expanded={section === label}
                  onClick={() => expand(label === section ? '' : label)}
                >
                  <Icon size={16} />
                  {label}
                  {section === label ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                </button>
                {section === label && (
                  <div className="helpChildren">
                    {items.map((t) => (
                      <button
                        key={t.id}
                        aria-current={t === current && !results ? 'page' : undefined}
                        onClick={() => open(t.id)}
                      >
                        {t.title}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="helpContent" ref={content} tabIndex={-1}>
            <div className="helpPage">
              {results ? (
                <>
                  <h1 aria-live="polite">
                    {results.length
                      ? results.length + ' matching ' + (results.length === 1 ? 'guide' : 'guides')
                      : 'No matching guides'}
                  </h1>
                  {!results.length && (
                    <p>
                      Try a control name like “Split”, a command like “send” or a flag like “--data”.
                    </p>
                  )}
                  {results.map(({ topic, snippet }) => (
                    <button className="helpHit" key={topic.id} onClick={() => open(topic.id)}>
                      <span className="helpLabel">{topic.label}</span>
                      <strong>{topic.title}</strong>
                      <span>{snippet}</span>
                    </button>
                  ))}
                </>
              ) : current ? (
                <>
                  <div className="helpCrumbs">
                    <button onClick={back}>
                      <ArrowLeft size={15} />
                      Back
                    </button>
                    <ChevronRight size={13} />
                    {current.label}
                  </div>
                  <h1>{current.title}</h1>
                  <Article
                    key={id}
                    topic={current}
                    open={open}
                    zoom={(image) => {
                      trigger.current = document.activeElement as HTMLElement
                      zoom(image)
                    }}
                  />
                  <div className="helpPager">
                    {[-1, 1].map((step) => {
                      const next = topics[index + step]
                      return next ? (
                        <button key={step} onClick={() => open(next.id)}>
                          {step < 0 && <ArrowLeft size={15} />}
                          {next.title}
                          {step > 0 && <ArrowRight size={15} />}
                        </button>
                      ) : (
                        <span key={step} />
                      )
                    })}
                  </div>
                </>
              ) : (
                <Home open={open} />
              )}
            </div>
          </div>
        </div>
      </div>
    </dialog>
  )
}
