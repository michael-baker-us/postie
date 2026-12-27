import { useLayoutEffect, useRef, useState } from 'react'
import { useSpecs } from '../specs/useSpecs'
import { useRunner } from '../runner/useRunner'
import { api, isDemo } from '../api'
import { flatten, newRequest, type Action, type Entry, type Info, type Workspace } from '../model'
import { sameEntry } from './drafts'
import { moveTreeItem, type TreeDrop } from './treeDrag'
import { pick, without, type WorkspaceState } from './useWorkspace'

const clone = (node: Entry): Entry => ({
  ...node,
  id: crypto.randomUUID(),
  ...(node.item && { item: node.item.map(clone) }),
})

function siblings(ws: Workspace, { node, parents }: Info) {
  return parents.at(-1)?.item || (node.values ? ws.environments : ws.collections)
}
export function useWorkspaceActions(
  workspace: WorkspaceState,
  dialog: string,
  dialogSet: (name: string) => void,
  close: () => void,
) {
  const {
    ws,
    currentWs,
    env,
    setEnv,
    setHistory,
    variables,
    parents,
    folders,
    info,
    entry,
    drafts,
    setDrafts,
    saving,
    changes,
    persist,
    updateDraft,
    removeTabs,
    newTab,
    message,
  } = workspace
  const { filteringCollections, collectionView, reveal } = workspace.navigation
  const { ids, keepOpen, open } = workspace.tabs
  const specs = useSpecs(workspace)
  const runner = useRunner(workspace)
  const [target, setTarget] = useState<Entry>()
  const [initialParent, setInitialParent] = useState('')
  function closeTab(node: Entry) {
    if (!runner.guard([node.id])) return
    if (drafts[node.id] || runner.views[node.id]?.dirty) action('close', node)
    else removeTabs([node.id])
  }
  const action: Action = (kind, node) => {
    if (kind === 'import' && isDemo && workspace.navigation.section === 'Specs') kind = 'specImport'
    if (kind === 'run') return runner.open(node ? { group: node } : undefined)
    if (kind === 'history' && node) {
      workspace.tabs.openHistory(node)
      if (window.innerWidth < 700) workspace.navigation.setSidebarMode('hidden')
      return
    }
    if (kind === 'clear') {
      setHistory([])
      return
    }
    if (kind === 'activate') {
      setEnv(node?.id || '')
      close()
      return
    }
    if (kind === 'scratch') return newTab(undefined, node)
    if (kind === 'duplicate' || kind === 'up' || kind === 'down') {
      void organize(kind, node!)
      return
    }
    const group =
      kind === 'move'
        ? pick(ws, node!.id)?.parents.at(-1)
        : node?.item
          ? node
          : parents.at(-1) || (info?.node.item ? info.node : folders[0]?.node)
    setInitialParent(group?.id || '')
    setTarget(node)
    dialogSet(kind)
  }

  const moved = useRef<string | undefined>(undefined)
  useLayoutEffect(() => {
    if (!moved.current) return
    const selector = '.tree[data-tree-id="' + CSS.escape(moved.current) + '"]'
    document.querySelector(selector)?.scrollIntoView({ block: 'nearest' })
    moved.current = undefined
  }, [ws])
  async function moveInTree(drop: TreeDrop) {
    try {
      const next = structuredClone(currentWs.current)
      const path = moveTreeItem(next.collections, drop)
      if (!path) return
      await persist(next, { label: 'move ' + pick(ws, drop.source)!.node.name })
      moved.current = drop.source
      if (path.length && !filteringCollections && collectionView !== 'folders') reveal(path)
    } catch (error) {
      message(String(error))
    }
  }
  async function organize(kind: string, node: Entry) {
    try {
      const next = structuredClone(ws)
      const found = pick(next, node.id)!

      const list = siblings(next, found)
      const idx = list.indexOf(found.node)
      if (kind === 'duplicate') {
        const copy = clone(node)
        copy.name += ' Copy'
        list.splice(idx + 1, 0, copy)
      } else {
        const dest = idx + (kind === 'up' ? -1 : 1)
        if (dest < 0 || dest >= list.length) return
        list.splice(idx, 1)
        list.splice(dest, 0, found.node)
      }
      await persist(next, { label: (kind === 'duplicate' ? 'duplicate ' : 'move ') + node.name })
    } catch (e) {
      message(String(e))
    }
  }
  async function save(as = false) {
    if (!entry) return
    if (as || !info) {
      action('request', entry)
      return
    }
    if (saving.current) return
    saving.current = entry.id
    keepOpen(entry.id)
    try {
      const next = structuredClone(ws)
      const saved = pick(next, entry.id)!.node
      Object.assign(saved, { ...entry, item: saved.item })
      await persist(next, { label: 'save ' + entry.name, save: entry.id, scope: entry.id })
      variables.current.delete(entry.id)
      message(isDemo ? 'Saved until you reload the demo' : 'Saved to local files')
    } catch (e) {
      message(String(e))
    } finally {
      saving.current = null
      // Edits made during the write must be compared to the version that actually landed.
      const saved = pick(currentWs.current, entry.id)?.node
      setDrafts((old) =>
        saved && old[entry.id] && sameEntry(old[entry.id], saved) ? without(old, [entry.id]) : old,
      )
    }
  }
  async function submit(title: string, parent: string) {
    try {
      if (dialog === 'close') {
        removeTabs([target!.id])
        close()
        return
      }
      const next = structuredClone(ws)
      const dest = pick(next, parent)?.node
      if (dialog === 'move') {
        const source = target!.id
        if (pick(next, source)!.parents.at(-1) !== dest) {
          const path = moveTreeItem(
            next.collections,
            parent ? { source, target: parent, position: 'inside' } : { source, position: 'root' },
          )
          if (!path) throw Error('Choose a different destination')
          await persist(next, { label: 'move ' + target!.name })
          moved.current = source
          reveal(path)
        }
      } else if (dialog === 'delete') {
        const found = pick(next, target!.id)!

        const list = siblings(next, found)
        list.splice(list.indexOf(found.node), 1)
        await persist(next, { label: 'delete ' + target!.name })
        removeTabs(
          flatten([target!]).map((i) => i.node.id),
          true,
        )
        if (target!.id === env) setEnv('')
      } else if (dialog === 'rename') {
        keepOpen(target!.id)
        const renamed = pick(next, target!.id)!.node
        renamed.name = title
        await persist(next, { label: 'rename ' + target!.name })
        const draft = drafts[renamed.id]
        if (draft) updateDraft({ ...draft, name: title }, renamed)
      } else {
        let n: Entry = { name: title, id: crypto.randomUUID() }
        if (dialog === 'environment') {
          n.values = []
          next.environments.push(n)
        } else if (dialog === 'collection') {
          n = target?.item ? { ...target, name: title } : { ...n, item: [] }
          next.collections.push(n)
        } else {
          if (!dest?.item) throw Error('Create a collection first.')
          if (dialog === 'folder') n.item = []
          else if (target?.request)
            n = {
              ...target,
              name: title,
              id: ids.includes(target.id) || workspace.tabs.historyEntries[target.id] ? n.id : target.id,
            }
          else n = newRequest(title)
          dest.item.push(n)
        }
        await persist(next, { label: 'create ' + n.name })
        if (n.values) setEnv(n.id)
        setDrafts((old) => without(old, [n.id]))
        const path = pick(next, n.id)!.parents
        open(n.id, {
          rail: n.values ? 'Environments' : 'Collections',
          path: n.item ? [...path, n] : path,
        })
      }
      close()
    } catch (e) {
      message(String(e))
    }
  }
  async function importFiles(files: unknown[]) {
    const nodes: Entry[] = await api('import', { files, ids })
    const next = structuredClone(ws)
    for (const n of nodes) (n.values ? next.environments : next.collections).push(n)

    const names = nodes.map((n) => n.name).join(', ')
    await persist(next, { label: 'import ' + names })
    const environment = nodes.find((n) => n.values)
    if (environment) setEnv(environment.id)
    const first = nodes.find((n) => n.item) || nodes[0]
    const firstRequest = flatten([first]).find((i) => i.node.request)
    open(firstRequest?.node.id || first.id, {
      rail: first.values ? 'Environments' : 'Collections',
      path: firstRequest?.parents,
    })

    message('Imported ' + names)
  }
  return {
    specs,
    runner,
    target,
    initialParent,
    action,
    submit,
    importFiles,
    closeTab,
    moveInTree,
    save,
    close,
    dialog,
    dialogSet,
  }
}
export type WorkspaceActions = ReturnType<typeof useWorkspaceActions>
