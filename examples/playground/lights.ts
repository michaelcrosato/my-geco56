// Light for the evening: windows and lanterns. By day there is nothing of it to be drawn or reckoned with; when dusk falls, one goes on after
// the other.
import { clamp, hook, Rng, smooth, THREE, type Game } from 'geco'

export interface LampOptions { /** 1 is a room lamp. Default 1.2. */ power?: number; /** Metres it reaches. Default 9. */ range?: number; /** How much it flickers, 0 to 1. Default 0.12. */ flicker?: number; color?: string }
/** How dark it is, 0 to 1, when the first goes on, and how much darker for the last; and seconds at least from the one to the other. */
const FIRST = 0.1, MORE = 0.3, ALL = 6

export class Lights {
  /** 0 by day, a little over 1 when all of them are on. */ private readonly dusk = { value: 0 }; private readonly glass: THREE.Object3D[] = []; private readonly lamps: { of: ReturnType<Game['light']>; power: number; from: number }[] = []; private readonly dice = new Rng('lamps')
  constructor(private readonly g: Game) {
    let was = -1; g.frame((dt) => {
      // However fast the hour turns: they take their time.
      const { dusk } = this, want = 1.12 * smooth(FIRST, FIRST + MORE, g.sky.now.dark), now = was < 0 ? want : dusk.value + clamp(want - dusk.value, -dt / ALL, dt / ALL); if (now === was) return; dusk.value = was = now; for (const x of this.glass) x.visible = now > 0
      for (const { of, power, from } of this.lamps) { const on = smooth(from, from + 0.12, now); of.enabled = on > 0; of.power = power * on }
    })
  }
  lamp(at: [number, number, number], { power = 1.2, range = 9, flicker = 0.12, color = '#ffbd70' }: LampOptions = {}) { const of = this.g.light({ pos: at, power: 0, range, flicker, color }); of.enabled = false; this.lamps.push({ of, power, from: this.dice.next() }) }
  /** What the colour of a window says: when it goes on, and how bright it is then. */
  tint(n: number) { const own = [this.dice.next(), this.dice.next(), 0]; return Float32Array.from({ length: n * 3 }, (_, i) => own[i % 3]) }
  /** Glass that shines, and what is made of it. */
  shines(make: (mat: THREE.Material) => THREE.Object3D) {
    const mat = hook(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }), { name: 'lit windows', uniforms: { dusk: this.dusk }, surface: 'let on = smoothstep(s.albedo.r, s.albedo.r + 0.12, m.dusk); s.glow = vec3f(1.0, 0.6, 0.23) * (1.3 + 1.3 * s.albedo.g) * on; s.albedo = vec3f(0.03, 0.035, 0.045);' })
    this.glass.push(Object.assign(make(mat), { visible: false, rests: true /* its shader is there by day already */ }))
  }
}
