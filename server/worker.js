import { execute } from './run.js'

process.once('message', async (options) => {
  let final
  try {
    final = { done: await execute(options, (result) => process.send({ result })) }
  } catch (error) {
    final = { error: error.message }
  }
  process.send(final, () => process.disconnect())
})
