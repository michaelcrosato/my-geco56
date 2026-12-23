// Long groups of tests run in several parts side by side: PART=2/3 leaves out every test that belongs to the others.
import run from 'node:test'
export { after, afterEach, before, beforeEach, describe } from 'node:test'
const [part, parts] = (process.env.PART ?? '1/1').split('/').map(Number); let n = 0
const share = Object.assign((name, ...rest) => n++ % parts === part - 1 ? run(name, ...rest) : undefined, run)
export { share as default, share as test }
