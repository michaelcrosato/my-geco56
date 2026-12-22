// Every effect on its own labelled pad. ./geco shot fx-gallery --at 1,3
// One effect at several moments: node examples/fx-gallery/sheet.mjs out.png explosion,fire 0.05,0.15,0.3,0.6,1.2 look=toon time=21 how=hold
import { game, THREE, type Game } from 'geco'

/** A name painted on the ground. */
function label(text: string) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 48; const x = c.getContext('2d')!; x.font = '600 30px system-ui, sans-serif'; x.textAlign = 'center'; x.fillStyle = '#fff'; x.fillText(text, 128, 34)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t
}
/** What an effect needs to look right: someone to happen to, or something that moves. */
const HOLD = /^(hit|heal|levelup|buff|debuff|aura|shield|freeze|burn|holy|charge|sleep|dizzy|alert|question|glitch|swing|block|parry|hearts|notes|dash)/, MOVE = /^(fireball|boost|jet|exhaust|skid|wake)$/
const dummy = (g: Game, x: number, z: number) => { const e = g.capsule({ pos: [x, 0.9, z], h: 1.8, r: 0.35, mat: '#cfc9bf', body: 'none' }); e.yaw = Math.PI; return e }

game({
  title: 'Effects',
  play(g, p: { time?: number; look?: any }) {
    if (p.look) g.look(p.look); g.sky({ time: p.time ?? 17 })
    g.plane({ size: [160, 0, 160], mat: '#6f7f5a', pos: [0, -0.01, 0] })
    const names = g.fx.names(), wide = 12, gap = 6
    names.forEach((n, i) => {
      const x = (wide / 2 - 0.5 - i % wide) * gap, z = Math.floor(i / wide) * gap
      g.box({ pos: [x, -0.04, z], size: [5.6, 0.1, 5.6], mat: '#8d8880' }); g.decal(label(n), [x, 0, z - 2.35], { size: [4.6, 0.86], rot: 0, seconds: 0 })
      const who = HOLD.test(n) ? dummy(g, x, z) : MOVE.test(n) ? g.box({ pos: [x, 0.5, z], size: [0.4, 0.4, 0.8], mat: '#59636f', body: 'none' }) : undefined
      if (MOVE.test(n)) { who!.update = () => { const a = g.time * 2.4; who!.pos.set(x + Math.cos(a) * 1.7, 0.5, z + Math.sin(a) * 1.7); who!.yaw = -a } }
      const go = () => g.fx(n, who ?? [x, 0.02, z], { scale: /explosion_huge/.test(n) ? 0.5 : /leaves|petals|snow|motes|fireflies|mist|wind|embers/.test(n) ? 0.35 : 0.75, shake: false, sfx: false, on: MOVE.test(n) ? who : undefined })
      if (g.fx.recipe(n).loop) go(); else g.after((i * 0.37) % 2.4, () => { go(); g.every(2.4, go) })
    })
    g.camera.follow([0, 0, 20], { mode: 'orbit', distance: 47, pitch: 0.82, yaw: 0, spin: 0.04, fov: 50 })
  },
  scenes: {
    // One effect at a time, for a close look.
    studio(g, p: { time?: number; look?: any; near?: number }) {
      const t = p.time ?? 15, k = p.near ?? 1; if (p.look) g.look(p.look); g.sky({ time: t })
      if (t > 19 || t < 5) g.light({ pos: [-4, 3, 2], color: '#ffb46a', power: 1, range: 10 })
      g.plane({ size: [80, 0, 80], mat: '#7f9a5c', tag: 'ground' }); g.plane({ size: [9, 0, 9], pos: [0, 0.01, 0], mat: '#a39a8a', body: 'none' })
      g.box({ pos: [3.4, 0.6, 2.6], size: 1.2, mat: '#b5653f' }); g.box({ pos: [-3.6, 1.1, 2.4], size: [1, 2.2, 1], mat: '#7c8ba0' })
      const hero = dummy(g, 0, 0); hero.visible = false; hero.addTag('hero'); g.camera.look([0, 2.6 * k, -7.6 * k], [0, 1.25, 0], 45)
      /** Shows an effect on the ground, on someone ('hold') or on something that moves ('move'). */
      g.state.show = (name: string, o: any = {}, how = '') => {
        g.state.cart?.remove(); g.state.cart = null; hero.visible = how === 'hold'
        if (how !== 'move') return g.fx(name, how === 'hold' ? hero : o.at ?? [0, 0.02, 0], { ...o, at: undefined })
        const cart = g.state.cart = g.box({ pos: [-4.5, 0.55, 0], size: [0.5, 0.5, 1.1], rot: Math.PI / 2, mat: '#5a6470', body: 'none' }); return g.fx(name, o.at ?? [0, 0, -0.55], { ...o, at: undefined, on: cart })
      }
      g.update((dt) => { const c = g.state.cart; if (c) c.pos.x = Math.min(5, c.pos.x + 7 * dt) })
    },
  },
})
