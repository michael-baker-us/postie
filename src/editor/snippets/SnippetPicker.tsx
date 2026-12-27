import { Plus, ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Popover, popoverTrigger } from '../../ui/Popover'
import { SearchList } from '../../ui/SearchList'
import type { RequestView } from '../editorTypes'
import { preRequest } from './preRequest'
import { postResponse } from './postResponse'

function list(groups: Record<string, Record<string, string>>) {
  return Object.entries(groups).flatMap(([group, entries]) =>
    Object.entries(entries).map(([name, code]) => ({ group, name, code })),
  )
}
const snippets = { prerequest: list(preRequest), test: list(postResponse) }

type Props = { kind: RequestView['script']; add: (script: string) => void }
export function SnippetPicker({ kind, add }: Props) {
  const [dialog, show] = useState('')
  const choices = snippets[kind]
  return (
    <>
      <button className="select" aria-label="Add snippet" {...popoverTrigger('snippets', dialog, show)}>
        <Plus size={15} /> Add snippet <ChevronDown size={14} />
      </button>
      {dialog &&
        createPortal(
          <Popover
            name="snippets"
            title={(kind === 'test' ? 'Post-response' : 'Pre-request') + ' snippets · ' + choices.length}
            close={() => show('')}
          >
            <SearchList
              items={choices}
              label="Search snippets"
              placeholder={
                kind === 'test'
                  ? 'Search retry, JSON, status, pm.test…'
                  : 'Search headers, UUID, CSV, variables…'
              }
              search={({ name, code }) => name + ' ' + code}
              group={({ group }) => group}
              render={({ name }) => <span>{name}</span>}
              select={({ code }) => {
                show('')
                add(code)
              }}
            />
          </Popover>,
          document.querySelector('.app')!,
        )}
    </>
  )
}
