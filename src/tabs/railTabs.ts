import { filterTabs, retainPreviews, tabIds, type TabState } from './tabGroups'

export const editorRails = ['Collections', 'Environments', 'Runner', 'Specs', 'History'] as const
export type EditorRail = (typeof editorRails)[number]
export const openIds = (state: TabState) => tabIds([...state.pinned, ...state.tabs])

// History and search need the complete workspace. Only hand a tab strip the
// groups it owns, including when upgrading an old group with mixed entry types.
export function railTabs(state: TabState, owner: (id: string) => EditorRail) {
  function select(rail: EditorRail) {
    const matches = (id: string) => owner(id) === rail
    return retainPreviews(
      {
        pinned: filterTabs(state.pinned, matches),
        tabs: filterTabs(state.tabs, matches),
      },
      state.previewIds,
    )
  }
  return {
    Collections: select('Collections'),
    Environments: select('Environments'),
    History: select('History'),
    Runner: select('Runner'),
    Specs: select('Specs'),
  }
}

export function combineTabs(rails: Record<EditorRail, TabState>) {
  // Editing a mixed group in separate mode creates independent groups.
  // Give each its own identity before returning to a shared tab bar.
  const seen = new Set<string>()
  function combine(row: 'pinned' | 'tabs') {
    return editorRails.flatMap((rail) =>
      rails[rail][row].map((item) => {
        if (typeof item === 'string') return item
        if (seen.has(item.id)) return { ...item, id: rail + ':' + item.id }
        seen.add(item.id)
        return item
      }),
    )
  }
  return retainPreviews(
    { pinned: combine('pinned'), tabs: combine('tabs') },
    editorRails.flatMap((rail) => rails[rail].previewIds ?? []),
  )
}
