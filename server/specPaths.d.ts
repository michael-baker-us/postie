type Node = Record<string, any>
export function pointer(doc: Node, ref: string): unknown
export function resolve(doc: Node, value: unknown): Node
export function paths(
  doc: Node,
  events?: Node,
): Generator<{ path: string; id: string; method: string; op: Node; group: Node }>
