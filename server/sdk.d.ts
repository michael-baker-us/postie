// Public surface used by Postie for packages that ship without declarations.
declare module 'postman-collection/lib/superstring/dynamic-variables.js' {
  const generators: Record<string, { description: string }>
  export default generators
}

declare module '@postman/tough-cookie' {
  export class CookieJar {
    static deserializeSync(data: unknown): CookieJar
    serializeSync(): unknown
  }
}

declare module 'postman-runtime' {
  import type { Collection, VariableScope } from 'postman-collection'
  type Row = import('../src/model').Row
  type Cursor = { iteration: number }
  type RuntimeError = Error | string | null | undefined
  type Item = { id: string; name: string; request: { method: string } }
  type Headers = { toJSON(): Row[] }
  export type Body = {
    disabled?: boolean
    isEmpty(): boolean
    mode?: string
    graphql?: object
    formdata?: { all(): { disabled?: boolean; type?: string; key?: string; value?: unknown }[] }
  }
  export type Request = { method: string; url: { toString(): string }; headers: Headers; body?: Body }
  export type Response = {
    code: number
    status?: string
    responseTime?: number
    headers: Headers & { get(name: string): string | null | undefined }
    stream?: Buffer
    contentInfo(): { fileName?: string | null }
    text?(): string
  }
  type Script = (error: RuntimeError, cursor: Cursor, results?: { error?: Error }[]) => void
  export interface Events {
    beforeItem(error: RuntimeError, cursor: Cursor, item: Item): void
    assertion(
      cursor: Cursor,
      assertions: { name: string; passed?: boolean; skipped?: boolean; error?: Error }[],
    ): void
    console(cursor: Cursor, level: string, ...args: unknown[]): void
    exception(cursor: Cursor, error: RuntimeError): void
    prerequest: Script
    test: Script
    request(
      error: RuntimeError,
      cursor: Cursor,
      response: Response | null,
      request: Request | null,
      item?: { id: string },
    ): void
    item(
      error: RuntimeError,
      cursor: Cursor,
      item: Item,
      visualizer?: unknown,
      result?: { isSkipped: boolean },
    ): void
    done(error?: RuntimeError): void
  }
  interface Run {
    abort(): void
    start(events: Events): void
    state: { collectionVariables: { values: Headers } }
  }
  export class Runner {
    run(
      collection: Collection,
      options: { environment: VariableScope; globals: VariableScope; iterationCount: number },
      ready: (error: Error | null, run: Run) => void,
    ): void
  }
}
