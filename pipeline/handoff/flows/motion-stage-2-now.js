export const meta = {
  name: 'motion-stage-2',
  description: 'Flagship character, second half: home into the new engine, then air, walls, hands, a world that pushes back, habits, camera and controls side by side; joined, criticised and mended twice; then the whole yard with its lap, other bodies, sets to swap in, docs and tools',
  phases: [
    { title: 'Moves', detail: 'packages 5 to 10 of MOTION.md, each in its own worktree' },
    { title: 'Join', detail: 'merge, tests, second playable file' },
    { title: 'Feel', detail: 'a critic plays and looks, a builder mends, twice' },
    { title: 'Breadth', detail: 'packages 11 to 14: the lap, docs and tools, other bodies, sets' },
    { title: 'Whole', detail: 'joined, played through, polished, brought home' },
  ],
}
const M = '/tmp/claude-0/s/662653505295/scratchpad/motion', WT = '/home/user/wt'
const COMMON = `
You build the motion system of Geco, a 3D game engine whose users are AI agents (repository my-geco56, TypeScript, three.js, Rapier). The owner wants "The Playground: an engine environment showcasing our flagship human character's movement, animation, and functionality … Remember how fun it was in Mario 64 just running around without a goal: analog control, jumping, turning, diving, backflipping, wall jumping, triple jumping, crawling, ducking, tiptoeing, walking, sprinting, and gently putting a hand up to run along a nearby wall or object while sprinting? A player here should see how smooth, fluid, natural, and fun our flagship character is to control. Any agent can use this character and pick which animations to include or include ALL contextual animations, forming a foundational animation system and set that over time covers nearly everything you'd want." It is a long-term investment: be ambitious, and do it properly.

THE PLAN is ${M}/MOTION.md. It is approved: read all of it first and follow it. Beside it: ${M}/plan/move.ts, look.ts, moves.ts (interfaces and first moves that already type-check), ${M}/plan/yard.mjs, ${M}/ours.md (how today's code works, with file:line, section 7 lists who reaches into it, section 10 the known faults), ${M}/clips.md and clips.json (every clip measured), ${M}/design-pose.md, design-feel.md, design-use.md (the thinking behind it), ${M}/pose/*.mjs, ${M}/feel/*.mjs, ${M}/use/* (working experiments: reuse their code and numbers). Where the plan and reality disagree, reality wins: solve it in the spirit of the plan and say so in your report.
Read in the repository: CLAUDE.md, GUIDE.md, pipeline/notes/CONTRACT.md, then the code you touch.

WHAT THE BUILDERS OF THE FIRST STAGE LEARNED
- See a move in five seconds, without a browser: node tools/strip.mjs adventurer_f "run 0.5, jump 0.3, until land, stop 0.5" --hero "skills: true" --code "g.box(…)" --view side,front,top --out x.png draws the body with the ground cut through where he is, and measures it: how fast hands and feet go against the hips, how far a held foot slips, soles under the ground, knees. --every 3 thins it out, --gaits, --clip a,b and --stance show recordings and postures. tools/bare.mjs runs the engine in Node; /tmp/claude-0/s/662653505295/scratchpad/motion/rules/nodetest.sh <file> [pattern] plays most tests that way, and diff.mjs and fuzz.mjs beside it compare rules step by step.
- Good numbers so far, which nothing may make worse: a held foot slips 0 to 2 cm, joins of moves stay below 20 m/s in 95 of 100, a played hero costs about 30 millionths of a second a step for his rules and 15 a picture for his look.
- engine/char/motion/sets/go.ts holds the records of the first moves. A record that the crisp profile uses as well keeps today's version in CRISP there. b.found hands over from when to begin; b.target is what hero.do was given. Looks never ask body.around, which remembers: they make a new Senses(body).
- Postures know which way a palm faces (palmL, palmR); pose.gait says where feet will come down; moves with feet: 'free' lie along a slope. A press during a closed move waits 0.35 s.
- Open from there: long falls in a dive tip him head down, hands go too fast into a roll, pull_up holds his feet too high, after a wall slide his toes stand in the wall until he steps back. Whose package it is mends it.

RULES
- Work only in the worktree you are told. /home/user/my-geco56 is read-only for you (others run it). Never touch other worktrees. Never push, never open a pull request.
- To make a worktree: bash /tmp/claude-0/s/662653505295/scratchpad/wt.sh <name> <from-branch-or-commit> gives /home/user/wt/<name> on branch wt/<name>, with libraries linked.
- The renderer draws with WebGPU now (docs/shaders.md, engine/gpu); GLSL, ShaderMaterial and onBeforeCompile are gone. What you draw, you draw with the engine's public features (models, props, signs, sculpted shapes, decals). Other teams work on engine/render/* (camera.ts only if your package says so), engine/fx/*, engine/world/* and engine/kit/* at the same time: change there only what your package needs, in few lines, and say so.
- Rules run in fixed steps and are deterministic to the bit on every machine; looks run in frames and never change a rule. Allocate nothing in per-step or per-frame code of a character.
- Style of the repository: compact, readable TypeScript, 2 spaces, no semicolons, single quotes, short names, plain English comments that say why, no dead code, no TODOs. Public options get one-line JSDoc.
- Only 4 processor cores, shared with several other agents and browsers that draw in software: run single test files (node --test tests/x.test.mjs, or npm test -- <group>), prefix heavy commands with nice -n 5, never more than one browser at a time, no whole suite unless told. Type-check with npx tsc -p tsconfig.json --noEmit. Tests that do not look at pixels run without a graphics card in seconds (tools/blind.js); use those wherever you can.
- When you look at pictures, look like an animator: weight, balance, arcs, feet that stay put, no pops, no sliding, no stiff arms, nothing through the body.
- To see something on a real card (a Mac): append one line to /tmp/claude-0/s/662653505295/scratchpad/mac/ask.txt: example, parameters, seconds, what you want to know. The lead has it photographed when passing by, within an hour or so, into the folder beside it. Go on with your work meanwhile.
- Every text a player can read goes through t (docs words); new methods of g are entered in engine/needs/physics.json; rules may not look at cameras, picture quality or clocks (tools/rules.mjs); the pages models and ui plus those of one kind of game in GUIDE.md must fit one answer of ./geco docs (tests/docs-command.test.mjs).
- Commit your work on your branch in sensible steps with plain messages that end with these two lines:
Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01PGwmUH1SjbEzoGLDRAz3dr
- Tests and tools draw with the quickest driver this machine has (tools/soft.mjs) and wait for one of a few places (tools/room.mjs): leave that as it is, and never merge a tools/room.mjs that lets everybody through.
- News of the night of 26 December, all in wt/all: only what is seen is drawn (engine/gpu/copies.ts, thin.ts, eye.ts, world/far.ts: copies chosen per eye by the card, simpler shapes made during play; hints: hook(m, { alike: true, vertex }), mesh.userData.ground = true, geometry.userData.keep). Whoever is carried or sits in something is drawn at e.drawnAt, never at e._ob.position. Stages, over() effects and painted sheets end with their scene; one that stays says so: Object.assign(fn, { stays: true }). Loops of sound rest out of earshot and take at most half the voices; made sounds are orders (engine/audio/makers.ts) that a thread beside the game carries out.
- tests/strict.mjs runs the renderer alone in Node on the strict card, in milliseconds: const { mesh, draw, said, lose } = await strict(). play(code, { blind: true, live: true, tool: { lacks: ['float32-filterable'], slow: 40 } }) is a phone's card in a whole game. Prove what you draw there first, pictures come after.
- ./geco check stops after two seconds if types are wrong (--anyway goes on); play --auto lets the computer play whole matches unseen (--seeds 1-8). New examples: party (arenas and races in turn), piggy (a rule of one's own on a match, and everything that goes round a finished game: docs finish).
- Your final text is a report for the lead: what is done and proven (with the numbers you measured), what deviates from the plan and why, what is open, and what the next package must know. Under 450 words. State failures plainly.`


const LOCK = 'flock /tmp/claude-0/s/662653505295/scratchpad/all.lock'
const home = `Stage 1 is home: the lead has joined wt/motion (1aa4e3b) into wt/all without a conflict on 26 December, 08:55. On the joined state types, gen, rules (3), motion-seam (6), motion-rules (11), motion-body (15) and motion-limbs (12) pass; the whole suite runs on other machines, and what it finds there the lead mends. In wt/motion a critic and a mender of stage 1 go on working on standing, walking, running, starting and stopping, stairs and slopes for some hours: leave those moves to them, and do not wait for them; the integrator merges their work.
What moved in the engine since the plan was written, and concerns you:
- g.fx: small bits by the ten thousand are thrown and moved by the card (engine/fx/swarm.ts). For engine code: g.fx.system.toss(name, n, at, { dir, vel }); recipes: g.fx.define('grind', { layers: [{ swarm: 'spark', count: 400, go: 'dir', spread: 0.6 }] }). Whoever runs through leaves whirls them up by himself. Heroes stay visible behind every effect.
- Whoever is carried, rides or sits is drawn at e.drawnAt and stands in the world at e.place; e.pos counts from whoever carries him.
- ./geco check does everything at once and takes a third of the time; tests bundle the engine once until one of its files changes (tests/harness.mjs, tools/bare.mjs), so a test with a game of a few lines begins after a tenth of a second.
- g.prepare(() => …) takes no numbers from what comes later. What may show up in the middle of play belongs in it.
- The marks of attacks (g.telegraph) say where, when and how hard.`

phase('Moves')
const from = 'wt/all', part = (n, title, wt, text) => () => agent(`${COMMON}

YOUR PACKAGE: ${n}, "${title}". Worktree: wt.sh ${wt} ${from}; work in ${WT}/${wt}. Files, promises and proof stand in section 16 row ${n}; sections 6, 7, 9 and 10 give moves, numbers and stations. ${text}
The interfaces, the runner, the body, the limbs and tools/strip.mjs are there and run: read how sets/go.ts and stations/lawn.ts do it and keep to that. A move is finished when its strip looks alive from the side and from the front, on the flagship and on two others (a knight, a toy), when it can be reached and left by thumb, by finger and by pad, when it never starts unasked, and when its station makes one want to do it again. Try each move in the yard by script, at three speeds, badly timed, against a corner, on a slope, on the raft.

What the stage before you says:
${home}`, { label: `${n} ${title.toLowerCase()}`, phase: 'Moves' })
const moves = await parallel([
  part(5, 'Air', 'motion-air', 'This is the joy of the whole thing: jump, double, triple, long, backflip, sideflip, whirl, dive, belly, roll out, pound and pound jump, stomp. Speed is a bank that a good chain fills and nothing takes away undeclared; the chain has to be learned in a minute and mastered in an hour. The sound and the little burst of air, dust or cloth of each belong to it.'),
  part(6, 'Walls', 'motion-walls', 'Wall slide and kick, hang, shimmy, round corners, pull up, scramble, let himself down, vault, hop down, wall run, two steps up, ladders, poles, cliffs, ropes, monkey bars, high bar, zip line, rail, glide. Hands and feet are on what they hold, to the centimetre, also when it moves; nothing is ever grabbed that the stick did not ask for.'),
  part(7, 'Hands', 'motion-hands', 'A hand on every use: doors opened in passing at any speed without a lost step, levers, valves, cranks, buttons, chests, drawers, shelves; taking, carrying with one hand, both or overhead, throwing, setting down; crates pushed and pulled, sacks dragged; sitting, leaning, kneeling, eating, reading, chopping, digging, sweeping, talking with the hands. Thirteen of twenty finished games had one move for ten jobs and hands that touched nothing: this is what players see most. how: is guessed from the thing and its label, so that games get it without a word.'),
  part(8, 'World pushes back', 'motion-world', 'Slide, duck, hands and knees, belly, squeeze, sidle; flinch, stagger, knockdown, getting up, breakfall; stumble, bonk, slip on ice, mud and oil, hill slide; raft, lift, belt, wind; hot ground, fire, startle; wading, swimming, treading, diving, under water. It is comedy and danger: he answers to the world at once, and the player keeps the say.'),
  part(9, 'Habits and life', 'motion-habits', 'What he does by himself and nobody asked for: the hand that comes up and runs along a wall or fence while he sprints past (the owner named it: it has to be gentle, exact and beautiful, with a sound of its own on each material), palms on a wall that blocks him, reaching for a lip, arms out on a beam, teetering, legs ready for the ground, looks at turns, things and people, breath, a shoulder past people, leaning on a hill, idle life by mood; hair that swings. Never in the way of a move, never twice the same, off with one word.'),
  part(10, 'Camera, controls', 'motion-camera', "Section 14 and the row of controls in section 11: controls: ['hero'] gives a whole pad, mouse and keys, and two thumbs that do everything without a wall of buttons. The camera never turns by itself in the air or on a hold, lets quiet hops pass, widens for speed, looks down a slope, finds its way out of corners and small rooms, and shows every station of the yard well. Measure how far and how fast it moves and keep it within what a careful operator would do."),
])
log(`Moves built: ${moves.filter(Boolean).length} of 6`)

const DEFECTS = { type: 'object', properties: { good: { type: 'array', items: { type: 'string' } }, defects: { type: 'array', items: { type: 'object', properties: { what: { type: 'string' }, where: { type: 'string', description: 'move, speed, moment, picture file' }, weight: { type: 'string', enum: ['spoils it', 'notable', 'small'] }, idea: { type: 'string' } }, required: ['what', 'where', 'weight', 'idea'] } } }, required: ['good', 'defects'] }
const join = (what, names, reports, file, title) => agent(`${COMMON}

You are the integrator of ${what}. In ${WT}/motion (branch wt/motion) first merge wt/all, then ${names} (their files do not overlap by plan; where they do, understand both sides). Order of law, handing over of hands and feet between moves, sounds, signs, stations: make every joint fit, in the spirit of section 9: no pair is ever written by hand. Run types, gen, rules, all motion tests (false starts, joins, ways out, same bits above all), and every group of tests that touches people, kits and examples. Mend what fails; a number of an old test may change only if the plan says so, with the reason in the commit.
Then play the whole yard by script, forward and back, with keys, pad and touch, and look at it from the player's camera and in strips. Build the playable file: ./geco build playground --out ${M}/${file}.html. When all is green bring wt/motion home into wt/all (worktree ${WT}/all, under ${LOCK}, then regen.sh as before; never push). Reports of the builders:
${reports.map((p) => `--- ${p}`).join('\n')}`, { label: title, phase: title === 'integrate moves' ? 'Join' : 'Whole' })
const polish = async (last, rounds, file, look, where) => {
  for (const round of rounds) {
    const seen = await agent(`${COMMON}

You are the critic of the moving character, round ${round}. You have not built it. In ${WT}/motion, play examples/playground by script (sticks at many strengths, keys, pad, touch). ${look} Make strips and pictures from the side, from the front and from the player's camera, at normal speed and slowed down, on the flagship and on three others (a knight, a goblin, a toy). Compare with how a person moves, and with how the best games of running and jumping feel under the thumb. Change nothing in the repository.
Name what is good, and every defect with its place, how much it matters, and an idea how to mend it. Be concrete and honest: what would a player notice in the first minute, what in the tenth? The lead's summary: ${last}`, { label: `critic ${round}`, phase: where, schema: DEFECTS })
    if (!seen?.defects?.length) { log(`Critic ${round} found nothing`); break }
    log(`Critic ${round}: ${seen.defects.length} defects, ${seen.defects.filter((d) => d.weight === 'spoils it').length} of them serious`)
    last = await agent(`${COMMON}

Mend what the critic found, in ${WT}/motion (branch wt/motion), the most important first; you may edit all files of the motion system and the playground. After each change look at the strip or picture that showed the fault, and keep the tests green. If a point is wrong or a matter of taste, say why you leave it. At the end run the motion tests, types, gen and rules, rebuild ${M}/${file}.html, commit, bring it home into wt/all (under ${LOCK}, then regen.sh ${WT}/all; never push), and report. Round ${round}, the findings:
${JSON.stringify(seen, null, 1)}`, { label: `mend ${round}`, phase: where })
  }
  return last
}

phase('Join')
const second = await join('the moves of stage 2', 'wt/motion-air, wt/motion-walls, wt/motion-hands, wt/motion-world, wt/motion-habits and wt/motion-camera', moves.map((p, i) => `${['5 air', '6 walls', '7 hands', '8 world', '9 habits', '10 camera'][i]}\n${p}`), 'playground-moves', 'integrate moves')
log('Moves joined')

phase('Feel')
let last = await polish(second, [3, 4], 'playground-moves', 'Do every move and every station, chain moves that nobody planned together, run at things badly, stand still, run along the walls and fences with the hand up, go through the doors at a sprint, fall from everything, swim, slide, get knocked over.', 'Feel')

phase('Breadth')
const wide = (n, title, wt, text) => () => agent(`${COMMON}

YOUR PACKAGE: ${n}, "${title}". Worktree: wt.sh ${wt} ${from}; work in ${WT}/${wt}. Files, promises and proof stand in section 16. ${text}

What the stage before you says:
${last}`, { label: `${n} ${title.toLowerCase()}`, phase: 'Breadth' })
const breadth = await parallel([
  wide(11, 'Yard and lap', 'motion-lap', 'The second half of the yard: everything of section 10 that is not there yet, the ghost at each sign, the tools with sliders that print as code, and the lap: 212 metres, no clock, never still for more than a quarter of a second, 30 seconds for who can, by script with keys, pad and touch, forward and back, for four bodies. Then the art: one place that is a pleasure to look at from every station, on a phone too, at 60 pictures a second.'),
  wide(12, 'Docs and tools', 'motion-docs', "docs/moves.md under 900 words with a register below it that is generated and measured; ./geco look <who> --do \"sprint .5, long, dive\"; t.do, t.keys, t.why; the row in GUIDE.md (its limit is 11,000 characters: find the room). Then sit down as an agent that knows only the guide and the docs: give a new game this character with three of its words, a move of your own (a cartwheel), a door, a lever, a pole and a set; write down every moment at which you had to guess, and mend it."),
  wide(13, 'Other bodies', 'motion-bodies', 'Every one of the 370 characters, creatures, toys and own models (g.model with named parts) walks, runs, jumps, climbs and uses things by the new system; the today files are deleted. Forty of them in a crowd cost what section 13 allows. Faults of section 18 that are still open are yours.'),
  wide(14, 'Sets one', 'motion-sets-a', 'Of the sets to swap in: blade, fists, guard, aim, cover, stealth. What he holds brings its set; the combat kit (engine/kit/combat.ts, brawl, guns) uses them, so that existing games get them without a word where that makes them better, and keeps its numbers.'),
  wide(14, 'Sets two', 'motion-sets-b', 'Of the sets to swap in: two (a hand up, carried, led, leg up, hug, throw, tackle: two bodies in one move with contact on both, also with creatures), feelings (dances, instruments, joy, anger, grief), ails (dizzy, frozen, asleep, afraid, burning, poisoned), toys (board, sledge, skates, hook), work at a target (hammer, axe, saw, broom, rod: steps to the right distance, hits at the contact, keeps a rhythm), and gestures seen from the first person.'),
])
log(`Breadth built: ${breadth.filter(Boolean).length} of 5`)

phase('Whole')
const whole = await join('the whole motion system', 'wt/motion-lap, wt/motion-docs, wt/motion-bodies, wt/motion-sets-a and wt/motion-sets-b', breadth.map((p, i) => `${['11 lap', '12 docs', '13 bodies', '14 sets one', '14 sets two'][i]}\n${p}`), 'playground', 'integrate whole')
last = await polish(whole, [5, 6], 'playground', 'Run the lap, visit every station, take every set from its rack, change bodies, try two players in split screen, a phone, and three games of the repository that use people. Then do nothing in particular for ten minutes of game time and see whether it stays fun.', 'Whole')
return { home, moves, second, breadth, whole, last }
