// What earlier rounds left on the graphics card and the new one does not show is given back. That happens only when somebody says so, piece by piece,
// and nobody who makes a box, a character or a sign thinks of it: without this every restart would cost memory until a phone closes the page.
import { BufferGeometry, InstancedMesh, Texture, type Material, type Object3D } from 'three'

type Sent = BufferGeometry | InstancedMesh | Texture
/** What lies on the card now. Whoever sends something there wants to hear of its end: that is how one knows. */
const sent = new Set<Sent>()
/** Pictures that can be sent again at any time. Those from files are kept by the library, and drawn ones belong to whoever draws them. */
const again = (t: Texture) => { const d = t.source.data as any; return !!d && !(t as any).isRenderTargetTexture && (d instanceof HTMLCanvasElement || ArrayBuffer.isView(d.data)) }
for (const P of [BufferGeometry.prototype, InstancedMesh.prototype, Texture.prototype] as any[]) {
  const on = P.addEventListener, off = P.removeEventListener
  P.addEventListener = function (this: Sent, type: string, fn: unknown) {
    // This is the moment before a picture is sent, for the first time or once more: all of it goes, whichever parts were written since.
    if (type === 'dispose' && (this as Texture).isTexture) (this as any).clearUpdateRanges?.()
    if (type === 'dispose' && (!(this as Texture).isTexture || again(this as Texture))) sent.add(this); on.call(this, type, fn)
  }
  P.removeEventListener = function (this: Sent, type: string, fn: unknown) { if (type === 'dispose') sent.delete(this); off.call(this, type, fn) }
}
/** Pictures that the card has painted for the scene that goes on or is being built. */
const painted = new Set<Texture>()
/** Notes such a picture. It is given back like all others, once the next scene does not show it. */
export const lent = (t: Texture) => { painted.add(t) }
/** A new scene begins: whatever is painted from here on is its own. */
export const turned = () => { for (const t of painted) sent.add(t); painted.clear() }
/** Called when a new scene is built, before it is drawn. What is needed later after all is simply sent once more. */
export function giveBack(scene: Object3D) {
  const shown = new Set<unknown>(), look = (m?: Material) => { if (!m || shown.has(m)) return; shown.add(m); for (const v of Object.values(m)) if (v?.isTexture) shown.add(v); for (const from of [(m as any).uniforms, ...((m as any).hooks ?? []).map((h: any) => h.uniforms)]) for (const u of Object.values(from ?? {}) as any[]) if (u?.value?.isTexture) shown.add(u.value) }
  scene.traverse((o: any) => { shown.add(o); if (o.geometry) shown.add(o.geometry); if (Array.isArray(o.material)) o.material.forEach(look); else if (o.material) look(o.material) })
  // Struck from the list as well, whether or not whoever heard of it takes the ear away: a mesh that stays on it holds its whole old scene.
  for (const x of [...sent]) if (!shown.has(x)) { x.dispose(); sent.delete(x) }
}
