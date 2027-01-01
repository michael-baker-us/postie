import { readFileSync } from 'node:fs'

// CSS fonts and the simulator definition bypass Vite's JavaScript license collector.
export const browserLicenses = {
  'LICENSE.txt': 'LICENSE',
  'Swagger-Petstore-LICENSE.txt': 'docs/licenses/swagger-petstore.txt',
  'Inter-OFL.txt': 'node_modules/@fontsource-variable/inter/LICENSE',
  'JetBrains-Mono-OFL.txt': 'node_modules/@fontsource-variable/jetbrains-mono/LICENSE',
  'IBM-Plex-Sans-OFL.txt': 'node_modules/@fontsource-variable/ibm-plex-sans/LICENSE',
  'Source-Sans-3-OFL.txt': 'node_modules/@fontsource-variable/source-sans-3/LICENSE',
  'Fira-Code-OFL.txt': 'node_modules/@fontsource-variable/fira-code/LICENSE',
  'Source-Code-Pro-OFL.txt': 'node_modules/@fontsource-variable/source-code-pro/LICENSE',
  'Geist-OFL.txt': 'node_modules/@fontsource-variable/geist/LICENSE',
  'Roboto-OFL.txt': 'node_modules/@fontsource-variable/roboto/LICENSE',
  'Cascadia-Code-OFL.txt': 'node_modules/@fontsource-variable/cascadia-code/LICENSE',
  'Geist-Mono-OFL.txt': 'node_modules/@fontsource-variable/geist-mono/LICENSE',
  'IBM-Plex-Mono-OFL.txt': 'node_modules/@fontsource/ibm-plex-mono/LICENSE',
  'Roboto-Mono-OFL.txt': 'node_modules/@fontsource-variable/roboto-mono/LICENSE',
}

export function distributionNotice() {
  const read = (file: string) => readFileSync(file, 'utf8')
  return [
    read('THIRD_PARTY_NOTICES.md')
      .split('## Redistribution')[0]
      .trimEnd()
      .replace(/\[([^\]]+)\]\((?:docs\/|demo\/|LICENSE)[^)]*\)/g, '$1'),
    read('docs/licenses/swagger-petstore.txt'),
    read('docs/licenses/dependencies.txt'),
    read('docs/licenses/sandbox.txt'),
  ].join('\n\n')
}
