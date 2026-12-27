import { AppWindow, Pin } from 'lucide-react'

export function tabStatus(pinned: boolean, preview: boolean, changes?: string) {
  const label = pinned ? 'Pinned tab' : preview ? 'Preview tab' : 'Open tab'
  return changes ? label + ' · ' + changes : label
}

export function TabIndicator({
  name,
  pinned,
  preview = false,
  changes,
  open,
  inTree,
}: {
  name: string
  pinned: boolean
  preview?: boolean
  changes?: string
  open?: () => void
  inTree?: boolean
}) {
  const marker = changes && (
    <i
      className={changes === 'Unsaved changes' ? 'treeUnsaved' : 'treeUnsaved inside'}
      data-tip={changes}
      aria-hidden="true"
    />
  )
  if (!open) return marker
  const status = tabStatus(pinned, preview, changes)
  return (
    <button
      className="treeTab"
      aria-label={'Show tab for ' + name}
      aria-description={inTree ? changes : status}
      data-tip={status + ' · Show ' + name}
      onClick={(event) => {
        event.stopPropagation()
        open()
      }}
    >
      {pinned ? <Pin size={14} /> : <AppWindow size={14} />}
      {marker}
    </button>
  )
}
