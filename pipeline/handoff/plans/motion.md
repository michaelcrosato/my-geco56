# MOTION: the plan of the motion system and the Playground

Made from `design-pose.md`, `design-feel.md`, `design-use.md`. Builders need this file, `ours.md` §5 to §10 and their rows of `clips.md`. All interfaces, seven moves and two habits stand complete in `plan/move.ts look.ts moves.ts` and compile against our engine with `tsc --strict`: package 0 copies them. *Measured* = somebody ran it here; the rest is a decision, or a target a test must hold. Metres, seconds, radians. The body is `adventurer_f`, 1.78 m. Files without a path lie in `engine/char/motion/`.

## 1. Goal and measures
A player picks up any device and has fun on an empty lawn, with no goal. An agent gets that body by writing `control: true, skills: true`, takes any part of it by a word, and adds a move of its own as one record. By numbers (section 12): a press or stick change alters the rules on the next step and the picture on the next frame · speed has no steps from .44 to 8.25 m/s, no join loses speed undeclared · a foot that is down stays within 2 cm, a hand that holds within 1.5 cm, on moving things too · every row of section 9 works in the yard with keys, controller and touch; the lap runs in ≤ 30 s · the same presses give the same bits on every machine at any frame rate · forty people cost ≤ 3 ms a step and ≤ 3 a frame.

Numbers prove neither fun nor beauty: the owner plays a file after every stage, and a move counts as done when its strip of pictures has been looked at.

## 2. Decisions
All three agree: rules in steps, looks in frames, one flat record between them · no root motion, graphs, motion matching or pair tables · one ordered list says who starts, one eater for each press · beats are numbers in the move, clips are bent to them · joins carry motion on, no cross-fades · a grip is a point in the space of the thing, only the way there is eased, no hand moves the body · one jump for all bodies.

| They differ on | Decision | Why |
|---|---|---|
| Frame | feel's rules, law and lanes; pose's look half, the only one tried on our clips | the record between them: both are built side by side |
| Hand on the wall, beam, door | **habits**, in frames | they move nobody and cannot break online play |
| Doors | the rule is in `Door` (opens as fast as he comes), the hand a habit; a press only with `auto: false` | ours open by themselves |
| Ranks | three lanes and a count of free hands, not seven ranks | one number settles most conflicts |
| Refusals · holds | `when` returns the reason in words · `b.hold(…)` in `begin` and `step`, `b.grip` is handed on (use) | agents read, they do not feel · never look for a thing twice |
| Join length | .2 s for each metre the furthest joint of a part has to go, .08 to .20 s | measured, 720 joins, fastest hand or foot, worst 5 %: .08 s fixed 43 m/s, .12 s 30, this 20, today's fade 40 |
| Ground numbers | feel's set as a whole; curve through `walk` at half a push | run together; `walk` and `speed` keep their meaning |
| Gaits | pose's cadence and footfall marks; walk and jog never mix (feel, use) | 2.9 steps/s at a run is a person; a long mix floats |
| Belly slide | .12 s with the stick held, then rolls out by itself | worked out: the chain with one button keeps 8.49 m/s, a sprint is 8.25 |
| Dive from the ground | only above 1.1 × run, else the roll | the roll stays the dodge of fighting games |
| Sprint into a wall | palms go flat on it; only dive, long jump and wall run bonk | being thrown for a touch is theft of control |
| Clips in a build | one packed blob with every move of section 9 (use) | measured: 83 clips 203 KB, 16 cost 114 today; no rule hangs on what is packed |
| `part('hand')` in a rule | the plain pose, from the rules alone (use) | closes the one known way agents break online play |
| Climbing any wall | only what is marked `climb: true` | no invisible areas; elsewhere a press is a wall kick |

Left out: stamina on sprint by default (tiredness is shown) · charged jumps, higher jumps at speed (levels need one number) · ragdolls, toes, twist bones · chords, stick clicks, areas that switch moves.

## 3. Architecture
| File | Holds |
|---|---|
| `move.ts` `cue.ts` | types, `defineMove`, the register · the record, two copies (last step, this one) |
| `law.ts` | `LAW`, all names of this plan from the first day; `HELP`, every threshold in and out |
| `wishes.ts` `around.ts` | stick curve, buffers, whirl; brains enter here · probes, cast on the first question, kept for the step |
| `drive.ts` `runner.ts` | speed on the ground, in the air, in water · the only place that eats a press, starts, cuts and ends moves |
| `knobs.ts` | places for hands: latches, levers, seats, crates, `g.use` |
| `sets/*.ts` | `go tricks dive air wall ledge climb low falls water hands`, later blade, fists … |
| `clips.ts` `gaits.ts` `stances.ts` | unpacks, mirrors, names → clips (`opts.moves`, fallbacks) · section 6 · poses by hand, solved live for each body |
| `pose.ts` `join.ts` `poser.ts` | 22 bones on flat arrays · motion carried over a leap · order of a frame, classes of care |
| `limbs.ts` `springs.ts` `habits.ts` | four limbs that hold · lean, landing, flinch, breath, gaze, hair · the habits |

Down to `sets` these are rules and never import looks; `tools/rules.mjs` learns that border and walks `when begin step end`. `character.ts` stays the face with all public names, `skills.ts` that of `hero.skills`. `Animator` and `Rig` stay exported.

**Three lanes.** *Body*: exactly one move, owns speed and place. *Job*: at most one, for hands while the legs go on. *Habits*: any number, on limbs nobody else has. An arm goes to: grips of the body > grips of the job > `play()` over it > a carried thing > habit. Free hands = 2 minus what body and job need: ledge 2, vault and ladder 1, dive 0.

## 4. Interfaces
Shortened (`x;` is a number); full text in `plan/`. None of the names is taken in the engine.
```ts
type Act = 'dash' | 'jump' | 'roll' | 'crouch' | 'use' | 'attack' | 'world'   // world: nobody pressed anything
type Stance = 'ground' | 'air' | 'hold' | 'water' | 'down'; type LimbName = 'handL' | 'handR' | 'footL' | 'footR'
interface Knob { e: Entity; matrix(drawn: boolean): ArrayLike<number> }   // a latch, a lever
interface Grip { host?: Entity | Knob; kind: 'point' | 'line' | 'plane' /* slides along */; at: V3; out: V3; along?: V3; palm: 'loose' | 'flat' | 'hook' | 'bar' | 'fist' | 'clip' }  // in the host's space
interface Wishes {   // read on every step
  push; way: V3; turn /* course to stick */; sprint; fresh: boolean; whirl
  waits(a: Act): boolean; eat(a); down(a): boolean; since(a): number; press(a) }
interface Around {   // looks ahead by time, never by metres
  ahead(s?): Wall | null; side(which: 0 | 1): Wall | null; lip(s?): Lip | null; roof(): number; drop(): { y; far } | null; width(): number
  landing(): { t; at; out; speed; host? } | null; water(): { depth; top } | null; thing(kind: string): Knob | null }
interface Moving {   // all a rule may see and do: no camera, bones, quality, clock
  e: Nimble; pad: Wishes; around: Around; pos: V3; vel: V3; yaw; h; r; on: Stance; walk; run; sprint; speed
  t; beat: string; u /* 0..1 of the beat */; n: Record<string, number> /* its numbers */; grip?: Grip /* handed on */; free /* hands */
  at(beat): boolean; since(move): number; once(): boolean /* per flight */
  leap(rise, speed?, yaw?); go(share?); glide(grip, steer?); fly(steer); stay(to, u?)   // the ways to go on
  tall(share); safe(s); hold(limb | 'hands' | 'near', grip, s); drop(limb?); jolt(kind, power, from?); tell(event, x?) }
interface HeroMove {
  of: string /* word that switches it on */; say: string /* how: docs, sign, How to play */; like: Doing /* for old code and other bodies */
  on?: Stance /* while it lasts; else ground, a flight: air */; starts?: Partial<Record<Act, Stance | Stance[]>>; after?: Record<string, [inIts: number, afterIt: number]>
  when?(b: Moving): string | void         // nothing: go. A few words: why not
  keep?; gain?; least?                    // speed: max(own × keep + gain, least), in shares of his run, end 1.2 sprint
  rise?; tap?: boolean; air?              // jump heights · let go early: lower · share of steering, makes it a flight
  tall?; hands?: 0 | 1 | 2; safe?: [number, number]; nums?: Record<string, number>
  beats?: Record<string, number>          // moments in order, seconds; the last may be Infinity
  open?: string                           // from here he is as free as on the ground; stick held: he runs
  cut?: Partial<Record<Act | 'stick' | 'hit', string | number | false>>   // exceptions
  then?: Partial<Record<'time' | 'land' | 'left' | 'wall' | 'hit' | 'gone' | 'water', string>>
  begin?(b); step?(b, dt): string | void /* what follows */; end?(b); look: MoveLook }
interface HeroJob extends HeroMove { legs }   // share of his speed they keep
interface MoveLook {   // read in frames only
  clip?: string | ((c: Cue) => string); cut?: [number, number] | Record<string, [number, number]>   // its seconds for each beat
  by?: 'time' | 'way' | 'rise' | ((c: Cue) => number); stance?: string; part?: 'all' | 'arms' | 'arm' | 'legs' | 'head'
  side?: 'foot' | 'hand' | 'wall' | 'turn'; hips?: 'clip' | 'level'; turn?: { axis; rounds; by? }
  tilt?(c, out: V3); feet?: 'hold' | 'free'; palm?; face?: string; join? }
interface Cue {   // written at the end of a step; read by frames, ghosts, creatures
  tick; still: boolean /* put there by hand */; on: Stance; pos; yaw; vel; push /* its acceleration */; turn; asked; tall
  going: boolean; phase /* 0 left foot down, .5 right */; steps; floor: { host?; out; push; grade }
  body: Showing /* move, name, t, seconds, beat, u, side */; job?: Showing; plays: Action[] /* play(), as today */; holds: Record<LimbName, { grip; from; way } | null>
  jolts: { n; kind; power; from }[] /* ring of 4 */; landing: { t; y; speed } | null; look?: V3 }
interface HeroHabit { say: string; limb: 'arm' | 'arms' | 'head' | 'trunk'; after?; out; back; patience?
  want(f: Feels, s: 0 | 1, on: boolean): unknown; at?(f, s, found, out: Grip); lay?(f, share, add: Six) }
```
Look half (`plan/look.ts`): `Tables.get(clip, mirrored)`, `Join.cut(parts, seconds?)`, `Limb.hold(grip, seconds)`, `Springs.push(kind, power, from)`, `Poser.frame(before, now, alpha, dt, care)`, `snap()`, `plain(cue, bone, out)`, `seen` for tests, `matrices` for the renderer.

`defineMove` refuses unknown fields, unknown beats and names, a missing `say`, each with the right ones. A move is ≤ 25 lines and names others only in `after`, `then` and what `step` returns; one that needs more is designed wrong.

## 5. Examples
A **skill** changes place, speed, height or an event: a rule. A **habit** changes only the picture. (In `plan/moves.ts` also: long, belly, roll, hang, pull_up, door.)
```ts
dive: { of: 'dive', like: 'fall', say: '[roll] in the air, or at a sprint.', starts: { roll: ['air', 'ground'] },
  when: (b) => b.on === 'air' ? b.once() ? undefined : 'once in a flight' : b.speed > 1.1 * b.run ? undefined : 'slower: a roll',
  gain: 0.22, least: 1.44, air: 0.15, tall: 0.55, then: { land: 'belly', wall: 'bonk' }, cut: { world: 0.1 },
  begin: (b) => { b.vel.y = b.on === 'air' ? 0.35 * Math.max(b.vel.y, 0) + 3.4 : 4.6 },
  look: { clip: 'roll', cut: [0.16, 0.33], by: 'rise', hips: 'level', tilt: (c, o) => { o.x = -0.09 * c.vel.y }, palm: 'flat', feet: 'free' } }
trail: habit({ say: 'Run close along a wall, a fence or a crate.', limb: 'arm', after: 0.1, out: 0.16, back: 0.12, patience: 0.2,
  want: (f, s, on) => { if (f.cue.on !== 'ground' || f.cue.tall < 0.9 || !f.free(s) || f.speed < (on ? 1 : 1.2)) return
    const w = f.side(s, 0.66, 0.1, 0.75)   // a ray from beside the shoulder, .1 s ahead of him; one side a frame
    return w && w.gap > 0.34 && w.gap < (on ? 0.68 : 0.62) && w.top > 0.8 && alongIt(f, w) ? w : undefined },
  at: (f, s, w, g) => { g.kind = 'plane'; g.host = w.host; g.palm = 'flat'; copy(g.out, w.out); g.at.y = clamp(w.top - 0.02, 0.8, 0.66 * f.h)
    g.at.z = lerp(0.2, -0.1, clamp(f.since() / 0.3)) },   // out ahead, touches, falls back: that makes it gentle
  lay: (f, k, add) => { add.aside += 0.05 * k; add.twist += 0.16 * k } })
```
The hand lies on a plane through the last six rays (normal eased 12/s), placed from the **drawn** shoulder, so it glides at 144 Hz. Measured: the arm alone reaches .45 m from his middle, chest 16° and collarbone 20° bring it to .62. Gaps under .2 s are passed over; at a corner it trails off behind; on a fence it lies on top.

## 6. Numbers
In `drive.ts` (`DRIVE`) and `law.ts` (`HELP`). Shares of `speed` 5.5 (run), `walk` 2, `sprint` 8.25, `jump` 1.5. Simulated in `feel/sim.mjs`.

| Ground, `flow` | value | gives |
|---|---|---|
| stick | `run · push^log2(run / walk)`, never below .08 run | .15 → .44 · .35 → 1.2 · .5 → 2 · .65 → 2.9 · .8 → 4 · 1 → 5.5 |
| sprint | by travel of the trigger, blends in from .4 to .8 of a push | |
| first step · gathering | at once min(asked, .3 run) · 22 × (1.15 - .75 · v / asked) m/s² | run in .25 s, sprint .42 |
| let go · lower stick | 24 · 16 m/s² | run stops in .23 s, .59 m; sprint .35 s, 1.35 m |
| turning | 22 rad/s standing, 8 at a run, 5.5 at a sprint | radius .11 / .69 / 1.5 m |
| tight turn | asks less speed, 30 % less from 1.2 rad left | quarter turn at a run .18 s |
| skid | stick > 120° off the course above .55 run: 26 m/s², then the first step the new way | about in .47 s, sprint .75 |
| over his top · cap | bleeds 6 m/s² · 1.2 sprint, hills 1.7 | |
| grade 1 | up -35 %, down +10 % | |

| Air | × jump | top | s | m at run / sprint | `air` |
|---|---|---|---|---|---|
| tap · full | - · 1 | .91 · 1.46 | .53 · .78 | 2.9 · 4.3 / 6.5 | 1 |
| double, ≤ .2 s after landing | 1.35 | 1.98 | .90 | 5.0 / 7.4 | 1 |
| triple, again, > .5 run | 1.9 | 2.79 | 1.03 | 5.7 / 8.5 | .6 |
| long, max(own × 1.12, 1.64 run) | .85 | 1.25 | .73 | 6.8 | .3 |
| backflip, crouched and still, back .5 run | 1.75 | 2.56 | 1.0 | 1 to 2.7 back | .5 |
| sideflip, in a skid or ≤ .2 s after, .8 run | 1.65 | 2.42 | .98 | 5.4 | .6 |
| wall kick, out 1.12 run + half the speed along | 1.05, same wall again .5 | 1.54 | .80 | 5.0 | .5 |
| pound jump · spin jump | 1.4 · 1.25 | 2.05 · 1.84 | .9 | - | .6 · 1 |
| ground dive · roll-out | - · .4 | .46 · .59 | .47 · .53 | 4.6 · 4.3 | .15 · .6 |

Gravity stays 23 up, 29 down, 14 at a held top. Speed is kept in the air: the stick adds 16 m/s² × `air`, never past max(own, asked); back brakes; let go costs 3.6. He comes round at 6 rad/s, chest first. A tap cuts the rise to 62 %.
**Landing** is one scale, `L = (h - .17) / 3.4`, h the drop that gives the speed met: jump .37, triple .73, 1 at 3.6 m. Under 1 knees only. From 1: stick held, a roll at the speed he lands with; else a hand down, up in .3 s (a jump cuts it); from 1.7 .45 s.

| `HELP` | in → out |
|---|---|
| jump early · coyote · chain · roll · use | .13 · .10 · .20 · .15 · .30 s |
| wall kick before · after the wall | .12 · .13 s |
| ahead: roof, side · door, use · lip | .10 · .16 · .24 s |
| head corner · toes find an edge | ≤ .15 m aside · ≤ .24 + .11 h |
| a jump that would miss a top by ≤ .35 m | ≤ 12 % more speed, never another way |
| reach of use | 2.2 m + .16 s of speed; 1.25 × for the one he has |

`handling: 'flow'` for whoever a player steers in third person; `'crisp'` (today's numbers, to the bit for keys and bots) for strafing, first person, `plane`, views from above and the unplayed. `{ gather: 30, turn: 10 }` tunes it. The stick curve is new in both.

**Gaits.** Phase 0 is the left foot coming down in every row; warping the legs along the way he goes fits the length, the hold takes the rest.
| m/s | legs | arms | steps/s | stands | |
|---|---|---|---|---|---|
| .45 | walk_cautious, heels up 5 cm | a little out | 1.3 | .58 | tiptoe |
| .95 | walk_relaxed | own | 1.65 | .54 | |
| 1.4 | walk_happy | walk_relaxed | 2.0 | .51 | |
| 3.0 | rifle_run | run_woman | 2.6 | .38 | changes at 2.05, back at 1.85, by a join on the same foot |
| 5.5 | run + run_woman, half each | run | 2.9 | .20 | bob ≤ 14 cm, not 25 |
| 8.25 | sprint, marks by hand (.115, .615) | sprint | 3.3 | .13 | |

Tried: 20 of 21 footfalls stood to the millimetre through start, sprint, creep and stops. Sideways and back: hips turn ≤ 50° under the chest, the warp does the rest, the rear half plays backwards. Toys bring their own rows.

## 7. Order of work
**A step**, in `_move` of characters, own models and creatures; nothing is allocated:
1. `wishes` read the bytes, or `move(dir, run)`, whose meaning stays to the letter. 2. `around` forgets. 3. He goes with what he holds or stands on.
4. Hits: a light one is a jolt and cuts nothing, a stagger cuts, a knockdown cuts all but a `safe` window.
5. **The law**: for each waiting press, in the order of `LAW`: if the present move's window is open, the first in the list that is switched on, has its hands and gives no reason against it starts and *eats the press*. None: the press waits out its buffer. Then `world`.
6. The body's move, then the job. 7. `Mover.move`, once, unless `stay` placed him. 8. Facts (landed, left, wall, water, gone) → `then`. 9. Beats passed → events, sounds, `play({ at })`; phase → `step` with the surface. 10. The cue.

Who stands on something still and wishes nothing sleeps: one compare.
**A frame**, after every entity is placed: 1. class of care · 2. sources of legs, trunk, arms, head at `t + (alpha - 1) / 60` · 3. `join` where a source leapt · 4. `springs`; flips · 5. hips, asked once by all four limbs · 6. legs: hold, heel, reach · 7. arms: chest, collarbone, reach, wrist, palm · 8. in dives, rolls, slides nothing under the floor · 9. bones and their matrices written once; hair, held things, face. Then the camera.

What may change `pos`, a thing or an event a game hears is rule. Frames call no `play`, `emit`, `hurt`.

## 8. How the body is made
**Joins.** Legs with hips, trunk, each arm and head show one source each. When it leaps, the difference of place and speed of every joint to what was shown is kept and dies by a critically damped spring; `look.join` or `play({ fade })` sets its length. Only neighbouring gaits mix.
**Feet.** Halfway through the swing the next footfall is foretold; one ray gives height, slope and host. At the crossing the **ball** is held where it is *drawn*, in the host's space, the ankle turns about it. When the leg runs out (98.5 %) the heel rises to 60°, then the hips sink ≤ 11 cm (24 on steps), then it lets go and the error is paid in the air. Standing: no rays; a foot 9 cm or 35° off steps after in .2 s. The rule picks the first foot of a start: beyond 30° the one on the side he turns to, else the hind one.
**Hands.** The rule names the place once. The hand sets out .15 s before (lip .24) on an arc 20 cm clear of the chest; once there the error is zero. Missing way is shared: chest 20°, collarbone 20°, hips, knees; still short, the arm points at it and lets go after .2 s. The palm turns to the surface, half the wrist's twist goes to the forearm. **Hand over hand** is one function with a table of spacings: the limb furthest behind moves, hand and opposite foot together. Without a named place it is the nearest point at hand height: every `g.use` of every game shows a hand on the thing.
**Springs.** Six numbers (bend, aside, twist, down, tuck, arms), 3.2/s, damping .55, shared by all jolts, capped, halved while a hand holds. He leans until gravity plus his own push runs through his feet (≤ 17° ahead, 12° back, 20° aside, eased 10/s). A stop carries the chest on, from the last two fifths of the braking.
**On the spot** the rule turns at once, the pelvis follows by a spring (.06 s, ≤ 60° behind), the head takes .7 of the turn to come, the chest .35, the feet step after. **Flips**: angle = 2π · rounds · smooth(share of the flight) from `around.landing()`; upright at the ground, for every body. **Palms** lie over the clips, which have fists.

## 9. The law and the moves
```ts
export const LAW = {
  dash:   { ground: ['dash'], air: ['dash'], hold: ['dash'] },
  jump:   { ground: ['sideflip', 'backflip', 'long', 'pound_jump', 'triple', 'double', 'spin_jump', 'vault', 'hop_down', 'jump'],
            air: ['jump' /* coyote */, 'spin_jump', 'wall_kick', 'air_jump', 'glide'], hold: ['kick_off', 'pull_up', 'leap_off'],
            water: ['climb_out', 'leap_out', 'kick_up'], down: ['roll_out', 'spring_up'] },
  roll:   { ground: ['dive', 'roll'], air: ['breakfall', 'dive'], down: ['roll_aside', 'roll'] },
  crouch: { ground: ['slide', 'lower', 'crouch'], air: ['pound'], hold: ['let_go'], water: ['sink'] },
  use:    { ground: ['set_down', 'use'], hold: ['use'], water: ['use'] },
  attack: { ground: ['finish', 'charge', 'dash_cut', 'rising_cut', 'cut'], air: ['plunge', 'air_cut'] },   // package 14
  world:  { ground: ['land_roll', 'land_hard', 'stumble', 'slip', 'hot_foot', 'hill_slide', 'vault' /* sprinting at it */, 'ladder', 'squeeze', 'sidle', 'whirl', 'skid', 'go'],
            air: ['stomp', 'pull_up' /* low lip */, 'hang', 'toes', 'ladder', 'rope', 'pole', 'bars', 'high_bar', 'rail', 'zip', 'climb', 'wall_run', 'two_steps', 'bonk', 'wall_slide', 'whirl', 'fall'],
            hold: ['grip_slip'], water: ['dive_in', 'swim'] } }
```
A name not written or not switched on is skipped. A game's own move is asked first. A press that lets go starts nothing else. **The world may start a move only if that is quicker than not doing it, or the stick asks for it**; all else it wants is a habit. In `go`, height follows `around.roof()`: ducks at full pace to .62 h, hands and knees to .45 h at 1.1 m/s, belly to .25 h at .9.

| Word in `skills` | Brings |
|---|---|
| (always) | rows 1 to 8, ladders, ropes, rails, swimming on the surface, all habits |
| `wall ledge glide pound slide stomp` | as today, with today's numbers |
| `tricks` · `dive` · `vault` | double, triple, long, flips, whirl · dive, belly, roll out · vault, hop down |
| `wallrun` · `climb` · `swing` | wall run, two steps up · marked surfaces, poles · monkey bars, high bar |
| `low` · `falls` · `swim` · `hands` | crawl, squeeze, sidle · stumble, bonk, slip, hill slide, knockdown · diving in, under water · `how` of `g.use`, crates, seats, carrying |

In the order to build. S stance by hand, C contacts, J springs, M mirrored; a-b seconds of the clip.
| # | Move | Starts, needs | Picture | Station |
|---|---|---|---|---|
| 1 | go; start, stop, bank | stick | gaits, J, held feet | ring |
| 2 | skid, turn on the spot | section 6 | S skid, in by `slide` 0-.2 | ring |
| 3 | aside, back, eyes on a target | `strafe`, lock | gaits turned under the chest | target |
| 4 | jump, fall, off an edge | [jump]; edge | `jump` M by rise, S legs ready; S, `fall`, after .5 s `freefall` | ring, drops |
| 5 | landings | L | J; `land_hero` 0-.25; `roll` .4-1; `land` | drops |
| 6 | roll, dash, air jump | [roll], [dash], `jumps: 2` | `roll` .4-1; `dodge*`; `jump_ninja` | ring |
| 7 | crouch, sneak | [crouch] | `crouch`; legs of `stalk` | beams |
| 8 | limp; out of breath | hp; effort of 12 s | `walk_hurt` by share; S hands on knees | ring |
| 9 | double, triple | section 6 | `jump_ninja` arms up; limbs of `tumble`, 1 turn | three |
| 10 | long | [crouch] ≤ .3 s before [jump], > .7 run | `jump_run`, arms back to ahead | long |
| 11 | backflip, sideflip | section 6 | `backflip` .15-1.32 level; turned 90°, M | flips |
| 12 | whirl, spin jump | a full turn of the stick in .55 s | arms of `walk_balance`, 2 turns in .45 s | spin |
| 13 | dive, belly, roll out | [roll] in the air; [jump] on the belly | section 5; 1 turn | hoop |
| 14 | pound, pound jump; stomp | [crouch] in the air; falls on a head | today's; S knees | pound, heads |
| 15 | wall slide, wall kick | falling, stick into it; [jump] | `wall_slide`; `jump` turned about, M | shaft |
| 16 | hang, along, round corners | lip .55 to 1.12 h over his feet | `ledge_hang`, C, J legs | ledges |
| 17 | pull up, scramble, kick off, let go | stick .2 s or [jump]; lip < .55 h; away + [jump]; [crouch] | `ledge_up` .5-1.75, C; `climb_up` .1-.67 | ledges |
| 18 | lower himself, climb down | [crouch] at an edge | `ledge_up` backwards | lower |
| 19 | vault; hop down | .5 to 1.0 m: [jump], or at a sprint within 30°; [jump] over 2 to 2.7 m | `climb_up`, C near hand .25-.4; `jump_ninja` | vault, terrace |
| 20 | wall run, two steps up | jumps beside (55°) or at a wall ≥ 2.2 m, ≥ run; .9 s, each face once | `wall_run` M, C; `run` pitched 70° | wallrun, twosteps |
| 21 | ladder: on, off, slide, leap | stick into it > .5, or in the air; sprint slides | `climb`, C rungs .3 m; `ledge_up` 1-1.7 | ladders |
| 22 | pole: up, round, down, top | jump at it | `climb_pipe`, C; S perch | pole |
| 23 | climb, leap up, aside; grip slips | `climb: true`; hit or out of breath | `climb_wall`, C; one arm off, J | cliff |
| 24 | rope; monkey bars; high bar | hands meet it | `rope_swing` by angle; `rope_hang` M in turns; body round the hands; C | rope, bars, highbar |
| 25 | zip line, rail, glide | as today | `glide`, C, J legs; `rail_stand` | zip, rail, glide |
| 26 | slide; duck, hands and knees, belly | [crouch] > .7 run; `roof()` | `slide`; `crouch` chest; `fours_walk` lowered; `crawl` | beams |
| 27 | squeeze; sidle | gap ≥ .33 m; shelf ≤ .65 m with a drop | `strafe_left_walk`, S back flat, C | squeeze, shelf |
| 28 | a hand on every use | `g.use` | arm of `interact` M, C; legs go on | handwork |
| 29 | door: by itself, by button, pulled, slid, locked, knocked; burst | habit; `auto: false`; > 7 m/s at a shut leaf that opens away | C latch, S push, pull; `shield_dash` 0-.3 | door, pull, slider, locked, burst |
| 30 | button, lever, valve, crank, pump, key, plate | `how` | C, J trunk; `push_button` .45-1.1 | handwork |
| 31 | chest, drawer, shelf | `how` | `open_chest`, `pickup_table`, S high | chest, drawers |
| 32 | take, carry (one hand, both, overhead), throw, set down | [use]; [use] throws; [crouch] sets down | `pickup`, `carry` arms, `throw`, C | carry |
| 33 | crate pushed, pulled; sack dragged | run into it .25 s; hold [use] | `push` hips lowered; `pull` arms, C | crates |
| 34 | hands full: free hand, shoulder; gate, hatch | count of hands | C; S lift | hands, gate |
| 35 | sit, table, bench, bed; kneel, counter, lean | `how: 'sit'`, `do` | `sit*` `stand_up`; `sleep` `get_up`; as named | chair, bed, counter |
| 36 | eat, read, chop, dig, fish, herb, sweep, window, candle …; talk, give, gestures | `do`, `play` | as named, C | work, talk |
| 37 | flinch, stagger, knockdown, up, roll aside | weight ≤ .45, ≤ .85, above; [jump], [roll] | J, `hit*`; `hit_big` turned; `knockdown` `fall_*`, `get_up` × 1.3 | drill |
| 38 | breakfall | [roll] or [jump] ≤ .2 s before the ground, first press | `roll` .4-1 | thrower |
| 39 | stumble; bonk, head bump | kerb at a sprint; L .7-1; section 2 | `land` 0-.2 over the run, S; `hit_big` 0-.2, `fall_sit` 0-.7 | kerb, bonk |
| 40 | slip on ice, mud, oil; hill slide, lip | grip .15, .6, .05; grade > .8 for .2 s | `walk_cautious`, S; `slide_loop`, J | ice, hill, lip |
| 41 | raft, lift, belt, wind | floor's push > 1.5 m/s²; wind > 3.3 m/s | J, C feet; forearm of `block` | raft, lift, belt, wind |
| 42 | hot ground, on fire; startle, look back | tags; `do` | `walk_happy` × 2; arms of `freefall`; `hit` + head | coals, startle |
| 43 | wade, swim, tread, current | depth | thighs by depth; `swim`, above 1.6 m/s `swim_crawl` lowered .93 m | shallows, deep |
| 44 | in: feet first, dive, flat; under, kick up; out | fall; angle; [crouch] sinks; [jump] | `jump`; `roll` 0-.3; S; `swim` pitched; `climb_up`, C | bank, deep |
| 45 | drives, rides, rows | today's seats | C on wheel, reins, oars | cart, boat |

**Habits** (on for all people near the camera; `habits: false` or a list): `trail` · `palms` on a wall that blocks him > .12 s · `door` · `use` · `reach` for a lip .24 s before (the catch's own test, run ahead) · `beam` arms out: footing < .55 m wide, drops on both sides, until .7 · `teeter` a drop > .45 m within .15 m · `ready` legs for the ground · `flail` · `look` at turns, things, people (±72°, 2 s) · `nod` · `breath` · `shoulder` past people · `hill` · `idle` glance, stretch, tap, sit, doze after 4, 9, 15, 30 s.

**Sets to swap in** (package 14, the same records; what he holds brings its set): `blade` draw, chain of three, thrust, rising cut, plunge, charge, spin, dash cut, finisher · `fists` chain of four, boot, sweep, flying kick · `guard` quick step, sway, parry, broken guard · `aim` bow, gun, staff, ball; `cover` by name only: it takes walls · `stealth` takedowns, hide, listen · `two` hand up, carried, led, leg up, hug · `feelings` dances, instruments, joy, anger · `ails` dizzy, frozen, asleep, afraid … · `toys` board, sledge, skates, hook. From racks at stations; a wheel is for things and gestures only.

## 10. The Playground
`examples/playground/`: `main.ts` (≤ 40 lines: what a game needs), `yard.ts`, `sizes.ts`, `stations/*.ts` (one file a package), `lap.ts`, `tools.ts`. No move lives there; `./geco new my-game --from playground` hands it over. Yellow takes hands, blue is run on, red pushes back.

88 × 76 m, walled, as he sees it from [0, -9] looking along +Z: up is +Z, **left is +X** (first letter x = 43, 2 m each). Middle [x, z] and size; `plan/yard.mjs` checks that nothing overlaps.
```
  36       RRRRRRRRRRRRRRRRRRRRRR                 R roof [10,32.5] 42×7, top 5: beam, gap, kerb, zip to M
  32    kkkRRRRRRRRRRRRRRRRRRRRRR  MMMMMMMMMMMMM  k shaft [35,29] 7×12 · M hill [-29,23] 24×22, top 4, slide
  28    kkkeeeeeeeeLLLLLLLccccccc  MMMMMMMMMMMMM  e ledges, lower, terrace, twosteps [24,26] 14×5
  24    kkkeeeeeeeeLLLLLLLccccccc  MMMMMMMMMMMMM  L ladders, pole [9.5,26] 14×5 · c cliff [-5,26] 14×5, 5.6
  20    ooo         rrrrrrrrrrrrr  MMMMMMMMMMMMM  o hoop [35,15] 7×13 · r rope, bars, highbar, rail [1,18.5] 24×9
  16    ooo 33333333rrrrrrrrrrrrr  MMMMMMMMMMMMM  3 three, long, flips, spin, pound [22,12.5] 16×13
  12    ooo 33333333 ............  MMMMMMMMMMMMM  . THE GREEN [0,0] 24×24, stays empty, ring painted on it
   8    lll 33333333 ............xxxxxxiiiii      l ditch [35,4] 7×9 · i lip [-29,8.5] 10×7
   4    lll  uuuuqqqq............xxxxxxjjjjj      x ice, mud, oil, coals [-18,7] 10×9
   0    lll  uuuuqqqq............ dddd jjjjj      u wallrun, bonk, heads [24,-4] 7×16
  -4    vvv  uuuuqqqq............ dddd jjjjj      q beam, squeeze, shelf [16.5,0] 7×8 · v vault [35,-3] 7×5
  -8    bbb  uuuugggg............      jjjjj      d drops, glide [-18,-3] 9×9 · j hedges [-29,-5] 8×20
 -12    bbb  uuuugggg............      jjjjj      b beams [35,-9] 7×7 · g gap, stairs, slopes [16.5,-9] 7×8
 -16 HHHHHHHHwwwwwwwww                            w long wall, trail [19,-17] 16×4
 -20 HHHHHHHHH             mmmmmm ~~~~~~~~~~~~~~~ H house: every door, chair, bed, drawers, counter, talk [35.5,-25] 17×20
 -24 HHHHHHHHHhhhhhhhffffffmmmmmm ~~~~~~~~~~~~~~~ h handwork, chest, carry, crates, hands, gate, work [20,-28] 14×12
 -28 HHHHHHHHHhhhhhhhffffffmmmmmm ~~~~~~~~~~~~~~~ f racks, target, drill, thrower, startle [6.5,-28] 11×14
 -32 HHHHHHHHHhhhhhhhffffffmmmmmm ~~~~~~~~~~~~~~~ m raft, lift, belt, wind, cart, proof [-6,-26.5] 13×19
 -36                       mmmmmm ~~~~~~~~~~~~~~~ ~ shallows, bank, deep, current, boat [-28.5,-26.5] 30×19
```
**Heights** (`sizes.ts`, from h, `jump`, `_reach`; proved in place): stairs .17, walked up ≤ .42 · vaulted .5 to 1.0 · jumped onto ≤ 1.4 · scrambled ≤ 1.9 · jump and hang ≤ 3.4 · triple and hang ≤ 4.7 · nothing at 5.3 · ditch 5 m (a run-jump makes 4.3) · wall run 6 m · duck 1.44, slide and hands and knees .89, belly .45 · drops .7, 1.4, 2.7, 3.8, 5 · shaft 3 m wide · beam .3 · bonk wall ≥ 4.

**A station** is one record: `station({ id: 'flips' /* also the address #flips */, at, face, sign, moves, bell /* only the right jump reaches it */, build(y), show: 'crouch, jump' })`. `show` is the test, the film, and the ghost that does the move when the player presses use at the sign. Signs within 6 m only, their lines are the moves' `say` with the keys in use; the move's name appears when it happens. `proof`: sprint, jump, land on the raft, run on, handle, door, run on.
**The lap**, arrows on the ground, no clock, 212 m; seconds worked out from way and speed. Test: ≤ 30 s, never still > .25 s.
| By | | s |
|---|---|---|
| [11, -15] [28, -15] | long wall, left hand on it | 4.0 |
| [35, -13] | through the door without a lost step | 5.0 |
| [35, -6] [35, -1] [35, 9] | slide under the beam, vault the fence, long jump the ditch | 7.6 |
| [35, 21] | dive through the hoop, belly, roll | 9.1 |
| [35, 31] | up the shaft by wall kicks, ledge, pull up | 12.5 |
| [30, 32] [-9, 32] | roof: beam with arms out, wall run over the gap, kerb | 18.2 |
| [-26, 25] | zip line, let go, roll | 20.4 |
| [-29, 13] [-29, 5] | down the hill sitting, off its lip | 22.5 |
| [-29, -12] | three hedges: jump, double, triple | 24.6 |
| [-9, -13] [0, -9] | round, right hand on the low fence, home | 28.5 |

`lap.ts` lists presses by *place*, not time, so any body can drive it, forward and back. Raft and water stand beside the line: waiting is a stop.

**Tools** (key, pad, touch, pause menu): slow motion · one step, counting since the press · skeleton with holds, phase, beat, and `why` of refused moves · start again here · next body (man, toy, fox, own model) · sets on and off · **sliders of `DRIVE` and `HELP` that print as code**: the owner sends the feel back as text.

## 11. Public API
```ts
game({ controls: ['hero'], … })     // jump, crouch, roll, sprint, interact on every device
g.character('adventurer_f', { control: true, skills: true })    // everything
g.character('adventurer_f', { control: true })                  // tiptoe to sprint and all habits, no new reach
g.character(m, { control: true, skills: ['tricks', 'dive'] })   // just those
g.character(m, { control: true, skills: { all: true, glide: false, slide: { grip: 4 }, cartwheel } })   // all but, tuned, own move
await hero.do('backflip'); await guard.do('sit', bench)   // true if it ran to its end. play('wave') stays: picture only
hero.why('vault')                   // 'the wall is 1.6 m, at most 1.0'
hero.motion                         // { name: 'triple', beat, t }; hero.doing keeps its 19 words
hero.did('triple', 0.5); hero.holds('left'); hero.on('move', (now, before) => …); hero.on('dive', …)
g.use(lever, { label: 'Pull', how: 'lever', grip: [0, 1.1, 0.2] })   // button lever valve crank drawer chest door take sit push; else from the label
g.pole({ at, h }); g.bars(from, to); g.bar({ at, w })   // m.mark('grip', at) in g.model; climb: true, grip: 0.15 on boxes, props, models
```
- `hero`: jump A, Space · roll and dive B, right mouse, Q · crouch LT, C (held; on touch a toggle) · use X, E · sprint RT by travel, Shift, on touch the rim past .9. `aim` and `fire`, if listed, keep the triggers; crouch and sprint then go to today's places.
- With `plane` (side view) `skills: true` leaves out `tricks dive wallrun swing`: side-scrollers keep their heights.
- `run` of `g.use` fires at once as today; with `how` when the hand is there (.16 s). `opts.moves` renames once; a renamed `walk` or `run` replaces its gait row.
- `./geco docs moves`: the page `docs/moves.md` and under it the register: name, word, `say`, height, length, seconds *as the test measured them*. GUIDE gets one line and `controls: ['hero']`.
- `./geco look adventurer_f --do "sprint .5, long, dive"`: a strip, side and front, with bars where feet and hands hold. In scripts `await t.do('vault')`, `await t.keys('sprint 1, jump, dive')`, `t.why('vault')`.

## 12. Tests
`tests/motion-*.test.mjs`, without pixels or a graphics card.
| Test | Holds |
|---|---|
| answer | press to rule and to leaving the ground: next step; to ≥ 1 cm of a joint: next frame |
| stick | 100 pushes: speed rises, no step > .12 m/s; tiptoe .44, half `walk` |
| bank | every allowed pair: speed after = `keep gain least` to 2 %; the chain × 3 with the stick only: mean ≥ 8.25; none > 1.15 sprint. Flips land within 15° of upright |
| presses | ten seeds, 5 minutes: ≥ 99 % of jump presses give a move in .35 s, the rest a `why` |
| ways out | ≥ 2 from every move besides time; stick held on free ground never < 1 m/s for > .25 s (exceptions listed) |
| feet | held: ≤ .5 cm a frame, ≤ 2 cm in all (95 %), 4 worst; ≤ 1.5 cm under the floor; .3 to 8.25 m/s, starts, stops, circles, slopes, stairs, raft, turning platform, belt |
| gaits | drift before the hold ≤ 10 cm, bob ≤ 14, knees ≤ 178°, one `step` a footfall within a frame |
| hands | ≤ 1.5 cm from the grip from its beat on: wall, ledge, ladder, bars, swinging door, crate, moving host; six people from goblin to knight, one toy; wrist ≤ 80°. `trail`, 30 m at 3 to 8.25: on the wall ≥ 95 % of frames |
| joins | every move into every other at four phases: hand or foot ≤ 20 m/s beyond the new pose (95 %), ≤ 2,500 m/s² |
| false starts | 10 minutes among houses and crates: no world move the stick did not ask for; a limb's habit changes < 6 times a minute |
| same bits | a minute at 0, 30, 60, 144 frames, low and high, habits on and off: equal on every step; `./geco net playground` |
| face | the 20 ways games reach in (`ours.md` §7); `crisp` against recorded runs, to the bit |
| whole | every move has `say`, station, look; every station a move; every name in `LAW` is written or marked later |
| bodies · monkey | every move on woman, man, toy, mascot, fox, `g.model` · ten seeds: no NaN, never in a wall |
| camera · cost | three jumps at a run: the aim rises < .6 m · section 13 as a ratio to a fixed sum of work |
| lap | and every station: by script, the lap also by touch and pad |

## 13. Budget
| One person | today, measured | must hold |
|---|---|---|
| step: unplayed · played with everything | 63 µs | 45 · 100 (probes 30) |
| frame, full: the played and ≤ 6 others < 9 body heights: fingers, face, hair, habits | 128 to 245 µs | 120 |
| near, ≤ 12 more < 20: 22 bones, joins, springs, feet, rule holds | same | 60 |
| middle < 35: source and join, feet flat · far: every 2nd to 4th frame | same | 30 · 15 |
| clips in the HTML · in memory | 114 KB for 16 · 50 KB each | ≈ 205 KB for 83 · 12 KB each, unpacked while loading |

Unseen: nothing. Weak devices: all but the hero one class lower. A ray costs 1.2 to 5 µs: `when` asks cheap things first.

## 14. Camera
`render/camera.ts`, third person: never turns by itself in the air, on a hold, in a skid, nor .5 s after (a held stick keeps its meaning) · **quiet hops**: while the foretold landing is within ± .6 m the aim takes .35 of the rise, else it sets out .25 s before touch-down · aim height follows `tall` (5/s) · sprint: 5° wider, 8 % further, lead .55 → .9 m · down hills it pitches with half the grade. It never reads the pose.

## 15. Migration
**The seam first.** Package 0 moves today's code out of `character.ts` word for word, rules into `walk-today.ts`, picture into `show-today.ts`, and writes a `Cue` from it. Then old look runs on new rules and new look on old rules; one line in the constructor switches each half. Package 13 deletes the `today` files.
**Must not break**: `ours.md` §7, above all `anim.actions` with writable `clip t speed ending w loop upper` · `opts.moves` with `clipOf.clear()` · `burst _route parent rooted steers frozen` · passengers whose `_move` is replaced · bones, `part()`, `levels` as others read them (≤ 110 nodes) · jump height, gravity, `mover.heavy` and 1.26 (brains compute arcs) · `Doing` grows only at its end · `model.visible` gets no new writer · events in the order of `hero.test`.
**Mended on the way**: traps 1 to 6, 8, 10, 14, 18 and 23 of `ours.md` §10 and six wrong speeds. `nerves.clung` moves into the step, `_reach` and `_strap` come from the skeleton, `npm run gen` freezes `timing()`, three colliders follow `tall`; below .4 h the mover's radius goes to .11 h, or nobody fits under .7 m.
**Old code will feel**: played third-person heroes run after .25 s, not .12, and stop in .59 m, not .28. `handling: 'crisp'` is the way back.

## 16. Work packages
A package edits only its files, and brings `tests/motion-<name>.test.mjs`, strips and `say` lines. `LAW`, `sets/index.ts`, `stations/index.ts` list every name and file from package 0 on, as stubs: nobody edits them later. After package 0 `character.ts` and `npm run gen` are the integrator's.

| # | Package | Files | Promises | Proof |
|---|---|---|---|---|
| 0 | **Seam** (alone, first) | `move.ts cue.ts law.ts`, stubs, `walk-today.ts show-today.ts`, `character.ts`, `tools/rules.mjs`, `tests/motion-kit.mjs` | section 4; a `Cue` from today's rules; helpers `keys()`, `seen` | *face* written first; old tests green, no number changed, recorded runs equal to the bit |
| 1 | **Clips** | `clips.ts`, `pipeline/characters/marks.mjs pack.mjs`, `assets/clips` packs, catalogue, clip part of `tools/build.mjs` | `Tables`; footfalls, true speeds, `hit` | 298 clips within .1° of today's; 83 in ≤ 210 KB; marks checked on one sheet |
| 2 | **Body** | `pose.ts join.ts gaits.ts stances.ts poser.ts`, `tools/strip.mjs` | `BodyPose`, `Poser`, the `anim` face for `play()` | *gaits, joins, cost*; strips of nine speeds. `pose/core.mjs body.mjs` are a working start |
| 3 | **Limbs, springs** | `limbs.ts springs.ts` | `Limbs`, `Springs` | *feet*; *hands* on a moving test grip; strips of start, stop, landing |
| 4 | **Rules** | `wishes.ts around.ts drive.ts runner.ts sets/go.ts`; today's states into the set files (pound, stomp: `air`; ladder, rope, rail, glide: `climb`; slide: `low`); `skills.ts hero.ts creature-walk.ts`, calls in `creature.ts`, `drive` in `ai/legs.ts` | `Runner`, `Moving`, `Around`, `do why did motion` | `hero.test` unchanged; *answer, stick, presses, ways out, same bits* |
| 5 | **Air** | `sets/tricks.ts dive.ts air.ts`, `stations/air.ts` | rows 9 to 14 | *bank*, the chain ≥ 8.25 |
| 6 | **Walls** | `sets/wall.ts ledge.ts climb.ts`, `char/gear.ts`, `stations/walls.ts` | rows 15 to 25; `g.pole g.bars g.bar` | *hands* on ledge, ladder, bars; shaft and roof of the lap |
| 7 | **Hands** | `knobs.ts sets/hands.ts`, `world/level/doors.ts`, `use` in `kit/combat.ts`, `stations/house.ts` | rows 28 to 36; `Door` opens in min(its seconds, time until he is there) and offers its latch | doors at 2 to 8.25 m/s without a lost step; `proof` |
| 8 | **World pushes back** | `sets/low.ts falls.ts water.ts`, `stations/world.ts` | rows 26, 27, 37 to 44 | *false starts, ways out, monkey* |
| 9 | **Habits and life** | `habits.ts`, `stations/habits.ts`, two bones in each ponytail (`pipeline/characters`) | the habits, hair, palms, idle | `trail`, *same bits* on and off |
| 10 | **Camera, controls** | `render/camera.ts`, `input/actions.ts touch.ts` | section 14; `controls: ['hero']` | *camera*; stations by pad and touch |
| 11 | **Yard** | `examples/playground/*`, of `stations/` only `lawn.ts` (rows 1 to 8) | `station()`, sizes, signs, tools, lap | *lap, whole*; every address opens |
| 12 | **Docs, tools** | `docs/*.md`, `tools/docs.mjs gen-schemas.mjs pilot.js cli.mjs`, GUIDE | `docs moves`, `t.do t.keys t.why` | docs tests; an agent with only the guide makes a cartwheel |
| 13 | **Other bodies** | `nerves perch creature lively run face merge` in `char/`, `kit/vehicle.ts` (row 45), toy gaits; deletes `*-today.ts` | all of them on the new system | *bodies*, `flesh.test`, `creature.test`, *cost* of 40 |
| 14 | **Sets to swap in** | `sets/<set>.ts`, `stations/sets.ts` | one set at a time | station and strip each |

**Order.** Stage 1: 0; then 1, 2, 3, 4 side by side (2 starts on the tables of `pose/core.mjs`); 11 begins with green, wall, stairs, hill, raft. *File 1: the lawn.* Stage 2: 5, 7, 10 and 9 (`trail door beam` first). *File 2: the chain, the wall hand, the door, `proof`.* Stage 3: 6, 8, rest of 9 and 11. *File 3: the lap.* Stage 4: 12, 13, then 14 set by set. If time runs out, stop after stage 2.

## 17. Risks
1. **The world grabs the player.** The law's rule and *false starts*; a move that fails gets a button.
2. **The body becomes a puppet of its limbs**, knees popping, hips sawing. The limb yields, always and in order.
3. **It measures well and feels dead.** Nobody here holds a stick: a file for the owner after each stage, and the sliders. If the mixed run fails by eye: legs of `rush`, then a new clip.
4. **Old games, and ninety moves.** *Face* first; a package proves *equal* or makes *better*, never both; no pair is ever written; random play from stage 1.

## 18. From the lead, 24 December, late: faults that twenty finished games found in people and creatures
Each belongs to the package that owns the file; whoever joins the packages checks that none was forgotten. Evidence with places: `../build/asks/people.md`.
1. **Somebody revived and killed again is taken away by the old timer**, which can crash the physics (character.ts, creature.ts, hero.ts). The timer must know which death it belongs to.
2. **Level of detail of people is measured from player 1's camera only** (`e._animate(dt, cams[0].p, …)`): in split screen the hero of player 2 moves in steps. Take the nearest camera.
3. **Black discs under everyone who swims** (char/drop.ts): creatures that swim or hover over water count as in the air. Creatures report `doing` as people do.
4. **`hover` cannot lift a creature off the ground**, and there is no public way to change it while it plays.
5. **Creatures refuse the documented option `lasts`.**
6. **Pound pressed right after the jump is swallowed**; holding jump from the take-off should open the glider in a long fall.
7. **A person placed inside furniture falls out of the world**: `free`/`nearest` before the first step.
8. **"Is this move playing?"** cannot be asked: `hero.playing('wave')`, `hero.playing()` gives its name, and a promise or event when it ends.
9. **`push`, `launch` and every speed** take `[x, y, z]` or a vector and refuse the rest: `toSpeed(v, where)` in core/math.ts (it is there now).
10. **The flash of a hit flattens shapes** to one colour: it must keep light and shade.
11. Fixes of errors in g.creature point to the wrong word (`tall`, `size` in the recipe).
12. What agents wrote by hand again and again, so make it easy: carrying and handing over, two people doing one move together with contact (throw, hug, tackle, pull up), hanging on ropes and hooks, riding what is not a vehicle, reactions of a body to pushes from a side, looking and pointing at things, idle life that differs by mood.
13. **Footprints and trails**: the best code of one game was a list of prints (where, which foot, how old, who) that guards can follow, and their picture in snow, sand, mud and wet on floors. The seam's footfall marks are what is needed: emit `step` with foot, place, yaw and surface. The picture is made by the world package later.
