// docs/engine.md makes promises to games that go their own way. Each is tried here.
import test from './part.mjs'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { play } from './harness.mjs'

const picture = await sharp({ create: { width: 64, height: 32, channels: 3, background: '#ff8800' } }).png().toBuffer()
const near = (a, b, by = 0.02) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`)

test('own camera, own files, own HTML', async () => {
  const s = await play(`
    g.sky({ haze: 0 }); g.camera.three.near = 1; g.camera.three.far = 14000
    const at = vec(0, 3, 0), out: any = (window as any).out = { look: 0, over: 0 }
    g.camera.follow(at, { mode: 'free', turn: true, pitchLimits: [-1.4, 1.4] })
    g.update((dt) => { at.addScaledVector(g.input.dir, 8 * dt); out.look += g.input.look.x; if (g.over) out.over++ })
    g.frame(() => { const { three, yaw, pitch } = g.camera; three.position.copy(at); three.rotation.set(-pitch, yaw + Math.PI, 0, 'YXZ') })
    const far = new THREE.Mesh(new THREE.SphereGeometry(600), new THREE.MeshBasicMaterial({ color: 'red' })); far.position.set(0, 0, 9000); g.scene.add(far)
    out.left = g.render.toScreen; out.tex = g.assets.texture('mine').image.width; void g.assets.json('data', 'table').then((j) => { out.json = j })
    void g.assets.bytes('texture', 'mine').then(async (b) => { const img = new Image(); img.src = URL.createObjectURL(new Blob([b as any])); await img.decode(); out.img = img.naturalWidth })
    g.hud.html('own', '<div class="own">Hello</div>', { at: 'top' }); g.on('mine', (n) => { out.event = n }); g.emit('mine', 4)`,
  { config: `controls: { look: true, fire: true }, theme: { css: '.own{font-size:40t;padding:10u;color:var(--g-accent)}' }`, files: { 'assets/mine.png': picture, 'assets/table.json': '{"a":3}' } })
  await s.run(1); await s.eval((g) => { g.inputs.devices.view.turn(g.player, 0.3, 0.2) }); await s.run(0.5)
  const r = await s.eval((g) => { const e = g.scene.position.clone(), at = (x, y, z) => g.render.toScreen(e.clone().set(x, y, z)), css = getComputedStyle(document.querySelector('.own')); return { ...window.out, yaw: g.camera.yaw, pitch: g.camera.pitch, m: g.camera.three.projectionMatrix.elements, x5: at(5, 3, 40).x, x_5: at(-5, 3, 40).x, size: css.fontSize, pad: css.padding, u: g.ui.u } })
  near(r.m[14] / (r.m[10] - 1), 1); near(r.m[14] / (r.m[10] + 1), 14000, 20)
  assert.ok(r.yaw < -0.1 && r.pitch > 0.05, `yaw ${r.yaw}, pitch ${r.pitch}`); near(r.look, -r.yaw); assert.ok(r.x5 < r.x_5, '+X is on the left when looking along +Z')
  assert.deepEqual([r.tex, r.json, r.img, r.event], [64, { a: 3 }, 64, 4]); near(parseFloat(r.pad), 10 * r.u, 0.1); near(parseFloat(r.size), Math.max(40 * r.u, 13), 0.5)
  await s.eval((g) => g.win()); await s.run(1); assert.ok(await s.eval((g) => g.over && g.won && !g.paused && window.out.over > 50)); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('own shaders, materials, surroundings, plugins and rounds', async () => {
  const s = await play(`import { game, THREE, Entity, globalUniforms, GLOBAL_PARS, type Plugin } from 'geco'
declare module 'geco' { interface Game { gust(n: number): number } }
declare module 'geco/core/entity' { interface Entity { panic: number } }
const wind: Plugin = { name: 'my-wind', install(g) { g.gust = (n) => n * 2 } }, mute: Plugin = { name: 'match', install(g) { (g as any).match = () => 'mine' } }
Entity.prototype.panic = 7
game({ title: 'Own', plugins: [wind, mute], scenes: { shop(g) { g.camera.look([0, 2, -5], [0, 0, 0]); g.box({ pos: [0, 1], size: 1 }) } }, play(g) {
  g.sky({ time: 'noon' }); g.camera.look([0, 4, -12], [0, 2, 0], 50)
  const air = new THREE.ShaderMaterial({ uniforms: { ...globalUniforms(), uK: { value: 1 } }, vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: GLOBAL_PARS + 'varying vec3 vW; uniform float uK; void main() { vec4 a = gecoAir(vW, cameraPosition); gl_FragColor = vec4(mix(gSunColor * uK * (0.6 + 0.4 * sin(gTime)), a.rgb, a.a) + gSunDir * 0.1, 1.0); }' })
  const beam = new THREE.Mesh(new THREE.SphereGeometry(1), air); beam.position.set(3, 3, 0); g.scene.add(beam)
  const ship = g.model((m) => { m.paint('iron'); m.box(2, 1, 4); m.part('fin', [0, 1, 0], () => m.box(0.2, 1, 1).at(0, 1)) }), o = ship.copy(), heat = { value: 1 }, names: string[] = []
  o.traverse((x) => { if (!(x instanceof THREE.Mesh)) return; names.push(...Object.keys(x.geometry.attributes)); const old = x.material.onBeforeCompile, mine = x.material.clone()
    mine.onBeforeCompile = function (sh: any, gl: any) { old.call(this, sh, gl); sh.uniforms.gHeat = heat; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\\nuniform float gHeat;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\\ntotalEmissiveRadiance += vec3(1.0, 0.3, 0.1) * gHeat;') }; mine.customProgramCacheKey = () => 'hot'; x.material = mine })
  g.add(o, { pos: [-4, 3, 0] })
  const late = new THREE.Mesh(new THREE.SphereGeometry(0.5), new THREE.MeshBasicMaterial({ color: 'lime' })); late.position.set(0, 3, 0); g.render.pipeline.late.add(late)
  const red = new THREE.Scene(); red.background = new THREE.Color('red')
  Object.assign(window, { out: { names, meshes: names.length / 4, gust: g.gust(3), panic: g.box({ pos: [0, 5, 3], size: 0.5 }).panic, match: (g as any).match() }, red: () => { g.render.setEnvironment(red, 1); return g.scene.environment },
    ask() { const p = g.ui.panel('<button class="ui-btn main" data-f>Left</button>', { title: 'Choose' }); p.el.querySelector('[data-f]')!.addEventListener('pick', () => { p.close(); g.go('shop') }) } })
} })`)
  await s.run(1); assert.deepEqual(await s.errors(true), [])
  const r = await s.eval(() => window.out); assert.deepEqual([r.gust, r.panic, r.match, r.meshes], [6, 7, 'mine', 2]); assert.deepEqual([...new Set(r.names)].sort(), ['color', 'gMat', 'normal', 'position'])
  assert.ok(await s.eval(async (g) => { const e = window.red(); await window.__geco.run(1); return g.scene.environment === e }), 'the own surroundings stay')
  await s.eval(() => window.ask()); await s.run(0.2); assert.ok(await s.eval((g) => g.paused && g.ui.busy)); await s.page.evaluate(() => document.querySelector('.ui [data-f].main').click()); await s.run(1.5)
  assert.deepEqual(await s.eval((g) => [g.sceneName, g.over]), ['shop', false]); assert.deepEqual(await s.errors(true), []); await s.close()
})
test('a button in the HUD answers a finger and a mouse, and the game does not hear it', async () => {
  for (const device of ['phone', 'desktop']) {
    const s = await play(`let n = 0, fired = 0; g.hud.html('own', '<button data-f>Drink</button>', { at: 'top' }).querySelector('[data-f]')!.addEventListener('pick', () => { n++ }); g.update(() => { if (g.input.pressed('fire')) fired++ }); (window as any).out = () => [n, fired]`, { config: 'controls: { look: true, fire: true }', device })
    await s.run(0.5); const at = await s.page.evaluate(() => { const r = document.querySelector('.h-html button').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] }); if (device === 'phone') await s.page.touchscreen.tap(...at); else await s.page.mouse.click(...at)
    await s.run(0.2); assert.deepEqual(await s.eval(() => window.out()), [1, 0], device); assert.deepEqual(await s.errors(true), []); await s.close()
  }
})
