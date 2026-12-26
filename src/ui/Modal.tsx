import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { isPopover, Popover } from './Popover'

export function Modal({
  name,
  title,
  close,
  children,
  wide = false,
}: {
  name: string
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  if (isPopover(name))
    return (
      <Popover key={name} name={name} title={title} close={close}>
        {children}
      </Popover>
    )
  return (
    <div
      className="backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <section role="dialog" aria-label={title} className={'modal ' + (wide ? 'wide' : '')}>
        <div className="modalTitle">
          <strong>{title}</strong>
          <div className="spacer" />
          <button data-tip="" aria-label="Close" onClick={close}>
            <X size={18} />
          </button>
        </div>
        {children}
      </section>
    </div>
  )
}
