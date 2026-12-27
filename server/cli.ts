import { home } from './config.ts'
import { workspaceCommand } from './newman.ts'

try {
  process.exitCode = await workspaceCommand(home, ...process.argv.slice(2))
} catch (error) {
  console.error('Postie:', (error as Error).message)
  process.exitCode = 1
}
