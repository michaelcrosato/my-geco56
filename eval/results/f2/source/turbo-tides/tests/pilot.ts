import { Driver, type Game } from 'geco'
/** A good driver who has the same buttons as a person: what the kit's driver would do is pressed on the player's own controls. */
export function pilot(t: any, g: Game, o: { who?: number; skill?: number; always?: boolean } = {}) {
  const race = (g.state as any).race, me = race.racers.filter((r: any) => r.player)[o.who ?? 0], v = me.vehicle, d: any = new Driver(v, race.track, { skill: o.skill ?? 1, nerve: 0.4, lane: 0 }, 'pilot'), tide = (g.state as any).tide
  // it reads the lamps of the shortcut as everybody does
  const fake = { driver: d, vehicle: v, get lap() { return me.lap }, get done() { return me.done }, player: undefined }; d.always = o.always ?? true; tide.pilot(fake)
  const on = (n: string, x: boolean) => { if (x) t.hold(n); else t.release(n) }
  g.update((dt: number) => {
    const was = t.who; t.who = o.who ?? 0; if (me.done || race.state !== 'run') { on('gas', race.state === 'count' && race.time > -0.8); t.who = was; return }
    d.think(dt, { vehicles: race.racers.map((r: any) => r.vehicle), hazards: race.items.hazards, boxes: race.items.boxes, wants: !me.item }); const c = v.controls, s = c.steer
    on('gas', c.gas > 0.2); on('brake', c.brake > 0.4); on('drift', !!c.drift); t.move(Math.sign(s) * Math.abs(s) ** 0.8, 0); on('item', !!me.item && me.heldFor > 1.2 && Math.floor(g.time * 5) % 2 === 0); t.who = was
  })
  return me
}
