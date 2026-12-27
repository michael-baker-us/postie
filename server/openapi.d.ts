export function parseSpec(source: string): Record<string, any>
export function specInfo(
  file: string,
  doc: Record<string, any>,
  search?: boolean,
): { file: string; title: string; version: string; format: string }
