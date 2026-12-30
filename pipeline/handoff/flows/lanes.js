export const meta = {
  name: 'lanes',
  description: 'Builds lanes of the engine: each is built, then used by somebody who knows only its docs, then mended',
  phases: [
    { title: 'Build', detail: 'one builder for each lane, in a worktree of its own' },
    { title: 'Fresh eyes', detail: 'somebody who knows only the guide and the docs uses it and judges it' },
    { title: 'Mend', detail: 'what they found' },
  ],
}
// args: { repo: '…/my-geco56', scratch: '…', notes: '…', lanes: ['w-camera', 'w-rooms'], from: 'build' | 'use' }. scratch: a folder outside the repository.
// notes: the owner's private notes, unpacked, if there are any. A name is a page of next/ or lanes/. from: 'use' for lanes that are built already (w-regions, y-yard).
const { repo: R, scratch: S, notes: P, lanes = [], from = 'build' } = args ?? {}, H = `${R}/pipeline/handoff`, WT = R?.replace(/\/[^/]+\/?$/, '/wt')
if (!R || !S || !lanes.length) throw new Error("Say where things are and what to build: args: { repo: '…/my-geco56', scratch: '…', lanes: ['w-camera'] }")
const BRIEF = `Read ${H}/brief.md first, all of it: it holds for everything you do. The repository is ${R}.${P ? ` The owner's private notes are ${P}.` : ' You have no private notes of the owner: leave out what points to them.'}`
const page = (n) => `${H}/${['b-flesh', 'k-garden', 'm-sets-a', 'm-sets-b', 'w-far', 'w-regions', 'w-views', 'y-yard'].includes(n) ? 'lanes' : 'next'}/${n}.md`
const SEEN = { type: 'object', additionalProperties: false, properties: {
  good: { type: 'array', items: { type: 'string' } },
  faults: { type: 'array', items: { type: 'object', additionalProperties: false, properties: { what: { type: 'string' }, where: { type: 'string' }, weight: { type: 'string', enum: ['spoils it', 'notable', 'small'] }, again: { type: 'string', description: 'how to see it again, and the full path of the picture' }, idea: { type: 'string' } }, required: ['what', 'where', 'weight', 'again', 'idea'] } },
  guessed: { type: 'array', items: { type: 'string' }, description: 'every moment at which you had to guess, read twice, or got an answer that did not lead on' },
  files: { type: 'array', items: { type: 'string' }, description: 'full paths of what you made, for the one who mends' },
  verdict: { type: 'string', description: 'would you ship a game with it today? what holds it back most?' } }, required: ['good', 'faults', 'guessed', 'files', 'verdict'] }
return await pipeline(lanes,
  (n) => from === 'use' ? 'It was built in an earlier session: its page says what is there.' : agent(`${BRIEF}\n\nYOUR LANE is ${n}: ${page(n)} says what is asked for and, if it has begun, how far it is. Make or take up its worktree: bash ${H}/flows/wt.sh ${n} gives ${WT}/${n}.`, { label: `build ${n}`, phase: 'Build' }),
  (built, n) => built && agent(`${BRIEF}\n\nYou are the first who uses something new in the engine, and its critic: the lane ${n}, in the worktree ${WT}/${n}. You did not build it. Of its page ${page(n)} read only the part "Use it, knowing only the docs". You know GUIDE.md and ./geco docs, nothing else: do not open the engine's code, tests or examples, for the agents who will use it do not either. Change nothing in the repository; your own small game goes into ${WT}/${n}/.cache/try/${n}/main.ts (git does not see it), pictures and scripts into ${S}/use-${n}/.\n\nWork as such an agent does: read the pages you would read, write, ./geco check, look, go on. Then judge it twice: as the art director of a studio whose games stand beside the best, and as a player who has paid for it. Look at it by day and at night, near and far, in motion, on a computer, on a phone both ways, in split screen, at low quality. Prove every fault with a picture, a film or a number; at most fifteen, the worst first. Say what is good too.\n\nWhat its builder says of it:\n${built}`, { label: `use ${n}`, phase: 'Fresh eyes', schema: SEEN }).then((seen) => { if (seen) log(`${n}: ${seen.faults.length} faults, ${seen.faults.filter((f) => f.weight === 'spoils it').length} serious`); return { built, seen } }),
  (x, n) => x && (x.seen ? agent(`${BRIEF}\n\nWorktree ${WT}/${n}, branch wt/${n}; its page is ${page(n)}. Somebody who knew only the docs has used it and judged it. Mend what they found, the most important first: in the thing itself, its defaults, its calls, its messages, its page. After every change look again at what showed the fault (their files are still there), beside the picture from before. If a point is wrong or a matter of taste, say why you leave it. What the builder left open and is worth doing is yours as well. When you would sign it, finish as the brief says under "When you are done". Your report is the last word on this lane: what it can do, how it was proven, what stays open.\n\nThe builder's report:\n${x.built}\n\nWhat was found:\n${JSON.stringify(x.seen, null, 1)}`, { label: `mend ${n}`, phase: 'Mend' }).then((mended) => ({ ...x, mended })) : { ...x, mended: null }))
