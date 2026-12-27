import { useEffect, useMemo, useState } from 'react'
import { api, isDemo } from '../api'
import type { Session } from '../app/session'
import type { AppSettings } from '../app/useSettings'
import { flatten, type Workspace } from '../model'
import { read } from '../preferences'
import { groupRequests, type TabState, type TabGrouping } from '../tabs/tabGroups'
import type { Document, Library } from './query'
import { runnerDocuments, workspaceDocuments, type LocalData } from './documents'

function browserData(ws: Workspace, session?: Session): LocalData {
  const key = ws.workspaceId === 'default' ? '' : 'workspace.' + ws.workspaceId + '.'
  const saved = session?.tabs ?? read<TabState | string[]>(key + 'tabs', [])
  const state = Array.isArray(saved) ? { pinned: [], tabs: saved } : saved
  const mode = read<TabGrouping>(key + 'tabGrouping', 'custom')
  return { ...session, tabs: groupRequests(state, flatten(ws.collections), mode, []) }
}

function settingsDocuments(settings: AppSettings): Document[] {
  const choices = [
    [
      'settings',
      'Request settings',
      'Timeout ' + settings.config.timeout + ' ms · Redirects · Clear cookies',
    ],
    [
      'settings',
      'Editor preferences',
      'Variable autocomplete · Two-pane split view · Keep tabs open · Share tabs across rail sections · Tree lines',
    ],
    ['themes', 'Color theme', settings.theme.current.name + ' · Light · Dark'],
    ['shortcuts', 'Keyboard shortcuts', 'Undo · Redo · Search · Footer controls'],
    ['workspace', 'Local workspaces', 'Switch workspace · Local files · Reload from disk'],
  ] as const
  return choices.map(([name, title, path]) => ({
    source: 'Settings',
    title,
    path,
    fields: [],
    destination: { kind: 'panel', name },
  }))
}

export function useLibraries(
  ws: Workspace,
  local: LocalData,
  sessions: ReadonlyMap<string, Session>,
  settings: AppSettings,
  all: boolean,
  open: boolean,
) {
  const current = useMemo(() => (open ? workspaceDocuments(ws, local) : null), [open, ws, local])
  const [extras, setExtras] = useState<Library[]>([])
  const [loading, setLoading] = useState(true)
  const [errors, setErrors] = useState<string[]>([])
  useEffect(() => {
    if (!open) {
      setExtras([])
      return
    }
    let active = true
    setLoading(true)
    setErrors([])
    setExtras([])
    const warn = (label: string) => {
      if (active) setErrors((old) => [...old, label])
    }
    const add = (library: Library) => {
      if (active) setExtras((old) => [...old, library])
    }
    async function specs(space: Workspace) {
      try {
        const files: {
          file: string
          title: string
          operations?: {
            title: string
            method: string
            id: string
            path: string
            operationId: string
            tags: string
          }[]
        }[] = await api('specs', { workspaceId: space.workspaceId, action: 'search' })
        const docs: Document[] = []
        for (const { file, title, operations } of files) {
          docs.push({
            source: 'Specs',
            title,
            path: 'specs/' + file,
            fields: [],
            destination: { kind: 'spec', file },
          })
          for (const op of operations ?? [])
            docs.push({
              source: 'Specs',
              method: op.method,
              title: op.title,
              path: title + ' / ' + op.path,
              fields: [
                { label: 'Operation ID', text: op.operationId },
                { label: 'Tags', text: op.tags },
              ],
              destination: { kind: 'spec', file, operation: op.id },
            })
        }
        if (docs.length) add({ ws: space, docs })
      } catch {
        warn(space.workspaceName + ' specs')
      }
    }
    async function profiles(space: Workspace) {
      try {
        const saved = await api('runner', { workspaceId: space.workspaceId, action: 'search' })
        add(runnerDocuments(space, saved))
      } catch {
        warn(space.workspaceName + ' runs')
      }
    }
    async function otherSpaces() {
      if (!all || isDemo) return
      try {
        const spaces: { id: string; name: string; error?: string }[] = await api('workspaces')
        for (const { id, name, error } of spaces) {
          if (!active) return
          if (error) {
            warn(name || 'Unavailable workspace')
            continue
          }
          if (id === ws.workspaceId) continue
          try {
            const saved: Workspace = await api('load', { workspaceId: id, search: true })
            const session = sessions.get(id)
            const same = session?.ws.revision === saved.revision
            const retained =
              session && (same || Object.keys(session.drafts).length) ? session : undefined
            const space = retained ? { ...retained.ws, workspaceName: name } : saved
            add(workspaceDocuments(space, browserData(space, retained)))
            if (active) await Promise.all([profiles(space), specs(space)])
          } catch {
            warn(name)
          }
        }
      } catch {
        warn('Other workspaces')
      }
    }
    Promise.all([specs(ws), profiles(ws), otherSpaces()]).then(() => {
      if (active) setLoading(false)
    })
    return () => {
      active = false
    }
  }, [open, ws.workspaceId, all, sessions])
  const libraries = useMemo(
    () =>
      current
        ? [
            current,
            ...extras.filter((l) => all || l.ws.workspaceId === ws.workspaceId),
            { ws, docs: settingsDocuments(settings) },
          ]
        : [],
    [current, extras, all, ws, settings],
  )
  return { libraries, loading, errors }
}
