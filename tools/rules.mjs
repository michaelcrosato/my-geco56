// What the rules of the engine may not look at: the camera, the picture quality, the screen, clocks, the page, and things as they are
// drawn. Every machine has its own of these, so a rule that reads one makes online games drift apart. This walks from everything that
// runs in steps (tick, update, timers, events, what a player uses) through all that it calls and lists where it comes to such a name.
// Inside the motion system (engine/char/motion) it also guards the border between rules and looks: rules import and call no look, and a
// look changes nothing that a rule could read and tells nobody anything. Only the cue lies between them.
//   node tools/rules.mjs         every place that is not known to be harmless
//   node tools/rules.mjs --all   those as well, with the way there
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from './build.mjs'

/** Parts that only draw, sound, or read devices: what they find out does not come back to the rules. */
const LOOKS = new RegExp(`^engine/(${[
  'gpu/', 'render/', 'audio/', 'ui/', 'input/', 'net/', 'generated/', 'fx/', 'core/(loading|device|save|assets|time)[.]ts',
  'kit/(cues|dread|view|arms|sheet|plan|inside)[.]ts', // marks and sounds of danger, dizziness, the hands before the eyes, paper, the inside of a hiding place
  'kit/garage/', 'kit/hook/(show|line)[.]ts', 'kit/(ward/shell|flask/bottle|rest/dusk)[.]ts', 'kit/(rhythm|race|battle)/hud[.]ts', 'kit/town/display[.]ts', 'char/(veil|perch)[.]ts', 'char/motion/(show-today|aloft|blow|hangs|clips|gaits|stances|pose|join|poser|limbs|grips|springs|habits|bearing|trail|eyes|idle|traces|hair|together|ailing|astride|tool)[.]ts', 'world/sky/(weather|heavens)[.]ts', 'world/level/(fit|mesh|doors)[.]ts',
  'world/(chart|above)[.]ts', 'world/wide/sheets[.]ts', // maps, and what the card keeps of a large land
  'world/veil/(above|front|shown)[.]ts', 'world/prints/stamp[.]ts', // regions on maps, what flies at their edge, what the card knows of them and of prints
].join('|')})`)
/** In the motion system a file is either a look or a rule: whatever LOOKS does not name there is one, with every function in it. */
const MOTION = /^engine\/char\/motion\//, isLook = (file) => MOTION.test(file) && LOOKS.test(file), isRule = (file) => MOTION.test(file) && !LOOKS.test(file)
/** What only rules do: calls by name (the dice of the game among them), and values of bodies and games that a look may read and never write. */
const DOES = /^(emit|hurt|heal|die|push|play|stop|strike|stun|jumpUp|dash|move|jump|leap|jolt|step|tell|remove|revive|attach|addTag|removeTag|possess|after|every|tween|wait|setRot|face|range|int|chance|pick|shuffle)$/
const BODIES = /^engine\/(game|core\/(entity|time)|physics\/physics|char\/(character|creature|creature-walk|hero|skills|controller|nerves|anim|motion\/(cue|halves)))[.]ts$/, OWNED = /^(pos|vel|quat|scale|wish|wallNormal|normal|carry)$/
const CHANGES = /^(set|setX|setY|setZ|setScalar|copy|add|addScalar|addVectors|addScaledVector|sub|subVectors|multiply|multiplyScalar|divide|divideScalar|lerp|lerpVectors|normalize|negate|applyQuaternion|applyMatrix4|clampLength|fromArray|premultiply|slerp|slerpQuaternions|setFromAxisAngle|identity|invert|push|splice|pop|shift)$/
/** Places that rules come to and that may look all the same, and why: a file with a function in it (and what it reads, if only that is harmless), or with * for all of it. */
export const MAY = {
  'core/kept.ts found': 'how long something took only decides whether the browser keeps it for the next visit, where it is the same to the last bit',
  'game.ts _calm': 'draws the first pictures behind the curtain; no step runs meanwhile', 'game.ts early': 'moves the menu before the first picture; no step runs meanwhile', 'game.ts shut': 'how long the curtain needs until it is closed; no step runs meanwhile', 'game.ts prepare': 'makes shaders ready ahead; nothing in the world changes', 'game.ts go': 'fades by the clock on the wall when the game stands still; online the steps decide', 'game.ts run': 'only tools call it', 'game.ts settle': 'only for tools: waits for files',
  // people
  'char/motion/poser.ts moment': 'a record of its own, of the moment between two steps that it draws', 'char/motion/poser.ts earlier': 'the same', 'char/motion/poser.ts draw': 'it writes into that record as well: how steep the ground looks to him who slides, how he leans into a bend, where his feet are in their round',
  'char/character.ts _move look:count': 'today\'s mix of loops counts in steps; nothing comes back',
  'char/character.ts new': 'measures the model before anything moves', 'char/character.ts hands': 'measures a pose of its own', 'char/character.ts legLength': 'measures the model before anything moves', 'char/character.ts girth': 'the same', 'char/character.ts seen': 'the same', 'char/character.ts part': 'the place of a hand, for effects', 'char/character.ts spot': 'measures the model as it stands at rest', 'char/character.ts steered': 'the view it has just been given, alike everywhere',
  'char/motion/knobs.ts shaped': 'measures a thing as it was made', 'char/motion/knobs.ts tipOf': 'the same', 'char/motion/knobs.ts adds': 'the same', 'char/motion/knobs.ts at': 'the same',
  'char/anim.ts new': 'measures the skeleton at rest', 'char/creature-draw.ts ahead': 'makes shaders ready ahead', 'char/hero.ts *': 'measures the model before anything moves', 'char/lively.ts new': 'measures the model before anything moves', 'char/skills.ts new': 'an option of the game, no camera', 'physics/physics.ts shapesOf': 'the shape of a model, measured from its own middle',
  // fights and fear
  'kit/combat.ts sceneStart': 'how red the picture gets', 'kit/combat.ts respawn': 'turns the own camera', 'kit/deeds.ts deedsStart': 'a count and a cross on the display, and a shake', 'kit/deeds.ts wounded': 'where a wound is painted', 'kit/falls.ts tick': 'whose camera cuts', 'kit/point.ts restore': 'turns the own camera',
  'kit/views.ts pieces': 'measures a thing as it was made', 'kit/views.ts cut': 'the same', 'kit/views.ts flatFront': 'the same', 'kit/portal.ts postTick': 'takes the own camera through with whom it follows', 'kit/portal.ts passed': 'the same: what a camera remembers of openings, which no rule asks for', 'kit/portal.ts looker': 'the same',
  'kit/hide.ts run': 'turns the own camera, and remembers where it was for the picture', 'kit/hide.ts hide': 'holds the own camera to the slats', 'kit/hide.ts boxOf': 'measured from its own middle', 'kit/hook/aim.ts boxOf': 'one like it, as it was made', 'kit/code.ts judge': 'starts an animation of the page again', 'kit/papers.ts *': 'the sheet on the screen',
  // games
  'kit/challenge/screen.ts *': 'how long somebody has been reading, for whoever plays alone; in a session steps are counted', 'kit/challenge.ts pass': 'lets the page draw a breath; never in a session', 'kit/challenge.ts put': 'turns the own camera',
  'world/level/hatch.ts go': 'takes the own camera through with whom it follows', 'world/board.ts land': 'how fine the ground is drawn; its height comes from a formula', 'world/ripples.ts new': 'which shaders are asked for ahead; the waves that carry are worked out in waves.ts', 'world/board.ts site': 'how fine a plot is drawn; it is not solid', 'kit/siege/stands.ts keep': 'how fine it is drawn; it is not solid', 'kit/siege/stands.ts gate': 'how fine it is drawn; it is not solid', 'char/creature.ts bodyOf': 'how fine a body is grown; what others bump into has its own measures',
  'kit/placing.ts read': 'measures a thing as it was made', 'kit/placing.ts feetOf': 'the same', 'kit/bag.ts fit': 'how large a thing is in a hand, which is only seen', 'kit/bag/eyes.ts topOf': 'the same', 'kit/bag/screen.ts fit': 'how large the slots are on the display', 'kit/bag/screen.ts over': 'the same', 'kit/bag/screen.ts more': 'whether its list goes on', 'kit/field/earth.ts new': 'how fine the earth is drawn', 'kit/frame.ts ahead': 'makes shaders ready ahead',
  'kit/floor/look.ts fell': 'the picture of a piece that the rules have let go already',
  'world/level/town.ts lots': 'how fine a house is drawn, and which shape throws its shadow; where it stands is decided before', 'kit/traffic/crowd.ts new': 'how many different figures are drawn; who walks where knows nothing of it', 'kit/traffic/fleet.ts standFor': 'from where on a car is drawn more simply', 'char/extras.ts new': 'from where on one of many is drawn more simply',
  'play/shots.ts *': 'a camera that films; nothing in the world asks it', 'kit/shade.ts new': 'where the view stands, to make shaders ready ahead', 'kit/shade.ts crewed': 'copies what is drawn, for a ghost', 'kit/actor.ts new': 'measures the model before anything moves; the mode is what its maker asked for', 'kit/actor.ts join': 'puts the rider onto the seat', 'char/creature.ts still': 'a copy for a ghost',
  'kit/match.ts news': 'the size of letters', 'kit/match.ts settle': 'where a line about the fight stands', 'kit/match.ts size': 'the size of letters', 'kit/match.ts k': 'the size of letters', 'kit/match.ts card': 'the size of letters', 'kit/match.ts seat': 'where the large words stand', 'kit/match.ts sweep': 'where the camera flies', 'kit/replay.ts stage': 'where the camera stands; how long it takes is counted in steps', 'kit/choose.ts *': 'where the choices stand on the screen; the answer goes through g.net.choose', 'kit/rhythm/hands.ts when': 'the moment of a press, which travels with the input',
  'kit/battle/fight.ts tick': 'the hand of the player at this screen; what it orders is sent to all', 'kit/battle/fight.ts under': 'the same', 'kit/battle/stage.ts build': 'how fine the ground is drawn', 'kit/battle/stage.ts around': 'what stands beyond the field',
  'kit/town/hands.ts tick': 'the hand of the player at this screen; what it orders is sent to all', 'kit/town/hands.ts under': 'the same', 'kit/town.ts first': 'how near the camera begins', 'kit/town/view.ts new': 'how fine the town is drawn', 'kit/town/land.ts new': 'how fine the land is drawn', 'kit/builder.ts low': 'how fine a tower is drawn',
  'kit/vehicle.ts turnView': 'the own camera, for scripts that steer; the way it looks travels with the input', 'kit/vehicle.ts rigOf': 'measures the model before anything moves', 'kit/vehicle.ts enter': 'how a rider fits under the roof', 'kit/flight/rocks.ts asteroids': 'how fine rocks are drawn; what is solid are balls', 'kit/flight/mounts.ts shape': 'how fine it is drawn',
  // land and places: how fine it is drawn and how much of what nobody can touch
  'world/level/level.ts tick': 'the roof opens for a view from above; online the view that travels decides', 'world/level/level.ts lightUp': 'light', 'world/level/level.ts T': 'measures how long building takes', 'world/level/level.ts new performance.now': 'the same', 'world/level/level.ts furniture': 'measures a model of its own that stands nowhere', 'world/level/glow.ts *': 'light in the air', 'world/level/pool.ts *': 'draws what the rules have', 'world/level/pieces.ts *': 'measures models of the library',
  'world/world.ts new quality': 'light and grass', 'world/wide/woods.ts fit': 'how far trees are drawn, and from where on they are only a colour', 'world/world.ts wooded': 'the same', 'world/water.ts suit': 'how finely it is drawn', 'world/world.ts clock': 'measures how long the land takes', 'world/plants.ts shape': 'leaves', 'world/plants.ts kind': 'from where on a tree is drawn as a photograph', 'world/crowd.ts new': 'how fine plants are drawn, and which of them throw shadows', 'world/props.ts _batch': 'where its picture stands', 'world/flora.ts *': 'pictures of leaves', 'world/grass.ts *': 'blades', 'world/ground.ts *': 'paint', 'world/horizon.ts *': 'what lies beyond the land', 'world/water.ts new quality': 'how fine it is drawn',
  'world/sky.ts extras': 'stars and dust', 'world/sky.ts ready': 'light', 'world/puppets.ts *': 'small folk that only live in the picture', 'world/showpiece.ts *': 'the table round a board', 'world/life.ts *': 'smoke, and how fine its folk is drawn',
  'world/board.ts new': 'the table round it', 'world/board.ts posts': 'light', 'world/board.ts rim': 'stones on the edge; as many dice on every device', 'world/board.ts strew': 'small things, after everything that rules know', 'world/board.ts bloom': 'flowers, after everything that rules know', 'world/board.ts fuse': 'how fine it is drawn',
  'kit/runner/strip.ts landStrip': 'how fine the ground of a run is drawn; how high it is comes from formulas', 'kit/runner/beside.ts all': 'which shapes of plants are drawn ahead', 'kit/runner/show.ts foresees': 'makes the shaders of gifts ready ahead; nothing in the world changes', 'kit/runner/fit.ts boxOf': 'measures a model as it was made, before it stands anywhere', 'kit/runner/strip.ts new': 'the same, of the model that a way is laid out of',
  'world/track.ts decorate': 'people at the road, with dice of their own', 'world/track/furniture.ts *': 'how fine it is drawn', 'world/track/life.ts *': 'a splash that only the near hear',
}
/** Names of functions that begin a step, or belong to one. */
const BEGIN = /^(tick|postTick|sceneStart|sceneReady|update|_move|_step|think|run|when)$/
/** Names of functions for the picture, whoever holds them. */
const DRAWS = /^(frame|draw|_frame|_place|sceneEnd|undo)$/
/** Whoever takes a function and runs it while drawing, or when the page has something to say. */
const LATER = /^(frame|requestAnimationFrame|addEventListener|setTimeout|setInterval|later|onBeforeRender|ResizeObserver|onEnd)$/
const PICTURE_EVENTS = /^(view|device|controls|controller|resize|quality|pause|resume|join|leave)$/
/** Does this stand in what e._true() runs? There a thing is as the rules have it. */
const asMade = (ts, n) => { for (let p = n.parent; p; n = p, p = p.parent) if (ts.isCallExpression(p) && p.expression !== n && /\._true$/.test(p.expression.getText())) return true; return false }
/** Looks at something that every machine has for itself? Gives its name. */
function own(ts, n, file) {
  if (ts.isPropertyAccessExpression(n)) {
    const k = n.name.text, of = n.expression.getText(), up = n.parent
    if (isRule(file) && /^(bones|pivot|matrices|seen|levels|extra|far|perch|alpha|_look)$/.test(k)) return 'drawn:' + k
    if (/^(yaw|pitch|mode|forward|three|pos|target|right)$/.test(k) && /(\bcamera|\brig|\bcam|rigs\[[^\]]*\])\??$/.test(of) && !(ts.isBinaryExpression(up) && up.left === n && up.operatorToken.kind === ts.SyntaxKind.EqualsToken)) return 'camera.' + k
    if (k === 'quality' && /render$/.test(of)) return /^\.name === 'low' && !g\.net\?\.enabled/.test(n.getSourceFile().text.slice(n.getEnd(), n.getEnd() + 50)) ? undefined /* online all are alike */ : 'quality'
    if (/^(width|height)$/.test(k) && /render$/.test(of)) return 'render.' + k
    if (/^(free|busy)$/.test(k) && /\bhud$/.test(of) && !(ts.isBinaryExpression(up) && up.left === n)) return 'hud.' + k
    if (k === 'now' && /^(performance|Date)$/.test(of)) return of + '.now'
    if (/^(innerWidth|innerHeight|devicePixelRatio)$/.test(k)) return k
    if (of === 'GLOBALS') { // numbers for the shaders, as the last picture left them. Whoever writes one may
      let q = n; while (ts.isPropertyAccessExpression(q.parent) && q.parent.expression === q || ts.isElementAccessExpression(q.parent) && q.parent.expression === q) q = q.parent
      if (!(ts.isBinaryExpression(q.parent) && q.parent.left === q || ts.isCallExpression(q.parent) && (q.parent.expression === q ? /^(set|copy|fromArray)/.test(q.name.text) : q.parent.arguments[0] === q && /^set/.test(q.parent.expression.getText())))) return 'GLOBALS.' + k
    }
    if (/^(getBoundingClientRect|offsetWidth|offsetHeight|clientWidth|clientHeight)$/.test(k)) return k
    if (/^(setFromObject|expandByObject|getWorldPosition|getWorldQuaternion|matrixWorld|localToWorld)$/.test(k)) return asMade(ts, n) ? undefined : 'drawn:' + k
    if (/^(position|quaternion)$/.test(k) && /(\b_ob|\bobject)$/.test(of)) return 'drawn:' + k
  }
  if (ts.isIdentifier(n) && /^(innerWidth|innerHeight|devicePixelRatio)$/.test(n.text) && !ts.isPropertyAccessExpression(n.parent)) return n.text
  if (isRule(file) && ts.isIdentifier(n) && n.text === 'fxRng') return 'fxRng'
}

/** Everything found. edit may change the text of a file before it is read: a test shows with it that a fault would be seen. */
export async function scan(edit) {
  const ts = (await import('typescript5')).default, walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? (e.name === 'generated' ? [] : walk(path.join(d, e.name))) : e.name.endsWith('.ts') ? [path.join(d, e.name)] : [])
  const how = { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, allowImportingTsExtensions: true, noEmit: true, skipLibCheck: true, strict: true }, host = ts.createCompilerHost(how, true), read = host.readFile
  if (edit) { host.readFile = (f) => { const t = read(f); return t === undefined ? t : edit(path.relative(ROOT, f).replaceAll('\\', '/'), t) }; const source = host.getSourceFile; host.getSourceFile = (f, v, e) => /\/engine\/(?!generated)/.test(f.replaceAll('\\', '/')) ? ts.createSourceFile(f, host.readFile(f), v, true) : source.call(host, f, v, e) }
  const program = ts.createProgram(walk(path.join(ROOT, 'engine')), how, host), ck = program.getTypeChecker()
  const nodes = new Map(), begin = [], out = [], at = (d) => path.relative(ROOT, d.getSourceFile().fileName).replaceAll('\\', '/')
  const note = (n, what, name, way) => { const s = n.getSourceFile(), p = s.getLineAndCharacterOfPosition(n.getStart()); out.push({ file: at(n), line: p.line + 1, col: p.character + 1, in: name, what, way, text: s.text.slice(Math.max(0, n.getStart() - 60), n.getEnd() + 50).replace(/\s+/g, ' ') }) }
  /** The border of the motion system, file by file: what a rule imports, what a look does. */
  const border = (s, file) => {
    if (isRule(file)) for (const n of s.statements) if (ts.isImportDeclaration(n) && !n.importClause?.isTypeOnly && !(n.importClause?.namedBindings?.elements?.length && !n.importClause.name && n.importClause.namedBindings.elements.every((x) => x.isTypeOnly))) { const to = ck.getSymbolAtLocation(n.moduleSpecifier)?.declarations?.[0]; if (to && isLook(at(to))) note(n, 'look:' + path.basename(at(to), '.ts'), 'import', file) }
    if (!isLook(file)) return; const theirs = (n) => ck.getSymbolAtLocation(n.name)?.declarations?.some((d) => BODIES.test(at(d))), where = (n) => { while (n && !ts.isFunctionLike(n)) n = n.parent; return n ? nameOf(n) || where(n.parent) : '' }
    const see = (n) => {
      if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression)) { const f = n.expression, of = f.expression; if (DOES.test(f.name.text) && theirs(f)) note(n, 'does:' + f.name.text, where(n), file); else if (CHANGES.test(f.name.text) && ts.isPropertyAccessExpression(of) && (OWNED.test(of.name.text) || of.name.text === 'actions') && theirs(of)) note(n, `writes:${of.name.text}`, where(n), file) }
      if (ts.isPropertyAccessExpression(n) && n.name.text === 'rng' && theirs(n)) note(n, 'does:rng', where(n), file)
      let to = ts.isBinaryExpression(n) && n.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && n.operatorToken.kind <= ts.SyntaxKind.LastAssignment ? n.left : (ts.isPrefixUnaryExpression(n) || ts.isPostfixUnaryExpression(n)) && /^(\+\+|--)$/.test(ts.tokenToString(n.operator)) ? n.operand : undefined
      if (to && ts.isPropertyAccessExpression(to)) { if (/\bmodel[.]visible$/.test(to.getText())) note(n, 'writes:model.visible', where(n), file); if (ts.isPropertyAccessExpression(to.expression) && OWNED.test(to.expression.name.text)) to = to.expression; if (theirs(to) && !/^engine\/char\/anim[.]ts$/.test(at(ck.getSymbolAtLocation(to.name).declarations[0]))) note(n, 'writes:' + to.name.text, where(n), file) }
      ts.forEachChild(n, see)
    }; ts.forEachChild(s, see)
  }
  const nameOf = (f) => { const p = f.parent; return ts.isConstructorDeclaration(f) ? 'new' : f.name?.getText() ?? (p && (ts.isPropertyAssignment(p) || ts.isVariableDeclaration(p) || ts.isPropertyDeclaration(p)) ? p.name.getText() : p && ts.isBinaryExpression(p) && ts.isPropertyAccessExpression(p.left) ? p.left.name.text : '') }
  /** Is the function handed to somebody who runs it while drawing? 'step' if a step runs it, '' if whoever holds it does. */
  const handed = (f) => {
    const p = f.parent; if (!p || !ts.isCallExpression(p) && !ts.isNewExpression(p) || p.expression === f) return ''
    const to = ts.isPropertyAccessExpression(p.expression) ? p.expression.name.text : p.expression.getText(); if (LATER.test(to)) return 'draw'
    if (/^(on|once)$/.test(to) && ts.isStringLiteralLike(p.arguments[0])) return PICTURE_EVENTS.test(p.arguments[0].text) ? 'draw' : 'step'; return 'here'
  }
  /** The calls of g, which rules of a game make: g.shatter = (e, o) => …, g.level = make, g.menu = Object.assign(…) */
  const calls = new Set(), offer = (n) => {
    if (!ts.isBinaryExpression(n) || n.operatorToken.kind !== ts.SyntaxKind.EqualsToken || !/^\(?(g|this\.g)( as any\))?\.\w+$/.test(n.left.getText())) return; let r = n.right; while (ts.isParenthesizedExpression(r) || ts.isAsExpression(r)) r = r.expression
    if (ts.isCallExpression(r) && r.expression.getText() === 'Object.assign') r = r.arguments[0]; if (ts.isIdentifier(r)) { const d = ck.getSymbolAtLocation(r)?.declarations?.[0]; r = d?.initializer ?? d } if (r) calls.add(r)
  }
  const visit = (f, file) => {
    const me = { f, file, name: nameOf(f), calls: new Set(), reads: [], first: false }; nodes.set(f, me)
    const look = (n) => {
      if (n !== f && ts.isFunctionLike(n)) {
        const x = visit(n, file), h = handed(n), named = nameOf(n); if (h === 'draw' || DRAWS.test(named)) return
        x.inner = true; x.up = me; if (h || !named || BEGIN.test(named)) me.calls.add(n); return
      }
      offer(n); const w = own(ts, n, file); if (w) me.reads.push({ what: w, n })
      if (ts.isCallExpression(n) || ts.isNewExpression(n)) {
        const d = ck.getResolvedSignature(n)?.declaration; if (d) me.calls.add(d); if (d && !isLook(file) && (isLook(at(d)) || d.parent?.name?.text === 'Look' && /halves[.]ts$/.test(at(d)))) me.reads.push({ what: 'look:' + (ts.isConstructorDeclaration(d) ? 'new' : d.name?.getText() ?? 'call'), n })
        let s = ck.getSymbolAtLocation(ts.isPropertyAccessExpression(n.expression) ? n.expression.name : n.expression); if (s?.flags & ts.SymbolFlags.Alias) s = ck.getAliasedSymbol(s); for (const d of s?.declarations ?? []) { me.calls.add(d); if (d.initializer) me.calls.add(d.initializer) }
      } else if (ts.isPropertyAccessExpression(n)) { const s = ck.getSymbolAtLocation(n.name); for (const d of s?.declarations ?? []) if (ts.isGetAccessor(d)) me.calls.add(d) }
      ts.forEachChild(n, look)
    }
    ts.forEachChild(f, look); return me
  }
  for (const s of program.getSourceFiles()) {
    const file = path.relative(ROOT, s.fileName).replaceAll('\\', '/'); if (!file.startsWith('engine/') || s.isDeclarationFile || /^engine\/generated/.test(file)) continue
    border(s, file); const top = (n) => { if (ts.isFunctionLike(n)) visit(n, file); else ts.forEachChild(n, top) }; ts.forEachChild(s, top)
  }
  for (const x of nodes.values()) if (!LOOKS.test(x.file) && (BEGIN.test(x.name) || handed(x.f) === 'step' || calls.has(x.f) || isRule(x.file))) begin.push(x)
  const from = new Map(begin.map((x) => [x, undefined])), todo = [...begin]
  for (let x; (x = todo.pop());) for (const d of x.calls) { const y = nodes.get(d); if (y && !from.has(y) && !LOOKS.test(y.file) && !DRAWS.test(y.name)) { from.set(y, x); todo.push(y) } }
  for (const [x] of from) for (const r of x.reads) { let k = x, name = x.name; while (!name && k.up) { k = k.up; name = k.name } const way = []; for (let q = x; q && way.length < 6; q = from.get(q)) way.push(`${path.basename(q.file, '.ts')}.${q.name || '()'}`); note(r.n, r.what, name, way.join(' < ')) }
  return out
}
/** What is wrong with a place, and what to do about it. */
export const said = ({ what }) => /^does:(rng|range|int|chance|pick|shuffle)$/.test(what) ? `a look throws the dice of the game (${what.slice(5)}), and then they fall differently for the rules on every machine. A look has fxRng`
  : /^(does|writes):/.test(what) ? `a look ${what.replace(/^does:(.*)/, 'calls $1()').replace(':', ' ')}. Looks run in frames, on every machine at other moments: what moves somebody, or what a game can hear, belongs into a rule, and comes to the look by the cue`
  : /^look:/.test(what) ? `a rule goes to the look (${what.slice(5)}). Rules know nothing of the picture: write into the cue what it needs, and keep what both need in a file of the rules` : `a rule reads ${what}. A rule has p.input.yaw, pitch and view, g.time and e.pos, and measures a thing inside e._true((ob) => …)`
/** Those that nobody has looked at, and entries of the list that lead nowhere any more. */
export function strange(found) {
  const keys = (r) => [`${r.file.slice(7)} ${r.in}`, `${r.file.slice(7)} *`, `${r.file.slice(7)} ${r.in} ${r.what}`], seen = new Set(found.flatMap(keys))
  return { places: found.filter((r) => !keys(r).some((k) => k in MAY)), stale: Object.keys(MAY).filter((k) => !seen.has(k)) }
}
if (import.meta.filename === process.argv[1]) {
  const all = process.argv.includes('--all'), found = await scan(), { places, stale } = strange(found)
  for (const r of all ? found : places) console.log(`${r.file}:${r.line}:${r.col} in ${r.in}(): ${said(r)}.\n    ${r.text}\n    ${r.way}`)
  for (const k of stale) console.log(`Not there any more, take it out of MAY: ${k}`); if (!all && !places.length) console.log('No rule looks at what differs between machines.'); process.exitCode = places.length || stale.length ? 1 : 0
}
