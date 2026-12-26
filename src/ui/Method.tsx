import { Box, Folder, Layers } from 'lucide-react'
import type { Entry } from '../model'

export function Method({ entry, collection }: { entry: Entry; collection?: boolean }) {
  if (collection && entry.item) return <Box />
  const method = entry.request?.method
  return method ? (
    <b className={'method ' + method}>{method === 'DELETE' ? 'DEL' : method}</b>
  ) : entry.values ? (
    <Layers />
  ) : (
    <Folder />
  )
}
