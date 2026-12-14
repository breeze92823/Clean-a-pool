// Copies the economy rules and the data they read into the game server, which must run exactly
// the same code. Run after changing any of them: `npm run sync-rules` (the backend's tests fail
// while its copy is out of date).
import { copyFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const src = resolve(dirname(fileURLToPath(import.meta.url)), '../src')
const out = resolve(src, '../../Clean-a-pool-backend/src/shared')

for (const file of ['rules/rules.js', 'lobby/data.js', 'level/data.js']) {
  mkdirSync(dirname(resolve(out, file)), { recursive: true })
  copyFileSync(resolve(src, file), resolve(out, file))
  console.log('copied', file)
}
