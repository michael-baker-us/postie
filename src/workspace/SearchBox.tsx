import type { Info } from '../model'
import { Method } from '../ui/Method'
import { SearchList } from '../ui/SearchList'

export function SearchBox({ items, open }: { items: Info[]; open: (id: string) => void }) {
  return (
    <SearchList
      items={items}
      label="Search Postie"
      placeholder="Search requests, folders and environments"
      search={({ node }) => node.name + ' ' + (node.request?.url || '')}
      select={({ node }) => open(node.id)}
      render={({ node, parents }) => (
        <>
          <Method entry={node} collection={!parents.length} />
          <span>{node.name}</span>
          <small>{parents.map((p) => p.name).join(' / ')}</small>
        </>
      )}
    />
  )
}
