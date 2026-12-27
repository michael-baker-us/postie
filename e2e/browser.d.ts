// Browser hooks installed by the test harness.
interface Window {
  releaseFile: (contents: string) => void
  forwardedKeys: string[]
  copied: string
  copiedSnippet: string
}
declare var __coverage__: import('istanbul-lib-coverage').CoverageMapData | undefined
