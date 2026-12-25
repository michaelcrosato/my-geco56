// Sets of controls that are ready to use. They know neither a page nor a running game, so that the tools can read what a game gives to controls while it is built.
import { fail, pickNamed } from '../core/errors'
import type { VehicleKind } from '../kit/vehicle'

/** Which actions a game with this kind of vehicle needs: game({ controls: vehicleControls('kart') }). */
export function vehicleControls(kind: VehicleKind = 'kart', more: Record<string, any> = {}) {
  const drive = { gas: { touch: false }, brake: true, lookback: { touch: false } }, fly = { up: { key: 'Space', pad: 'a', label: 'Climb', icon: 'up', touch: 'big' }, down: { key: 'KeyC', pad: 'b', label: 'Descend', icon: 'down' }, boost: true }
  const table: Record<VehicleKind, any> = {
    kart: { ...drive, look: false, drift: true }, car: { ...drive, look: false, drift: true, boost: true }, racer: { ...drive, look: false, drift: true, boost: true }, truck: { ...drive, look: false, drift: true, boost: true }, buggy: { ...drive, look: false, drift: true }, bike: { ...drive, look: false, drift: true }, hover: { ...drive, look: false, drift: true }, boat: { ...drive, look: false, drift: true },
    board: { ...drive, look: false, drift: { key: 'Space', pad: 'a', label: 'Jump, drift', icon: 'jump', touch: 'big' } },
    tank: { gas: { touch: false }, brake: { touch: false }, fire: true }, heli: { ...fly },
    plane: { look: false, gas: { key: 'ShiftLeft', pad: 'rt', label: 'Faster' }, brake: { key: 'KeyX', pad: 'lt', label: 'Slower' }, boost: { key: 'Space', pad: 'a' }, lookback: { touch: false } },
    ship: { gas: { key: 'KeyR', pad: 'rt', label: 'Thrust', touch: false }, brake: { key: 'KeyX', pad: 'lt', label: 'Stop' }, ...fly },
  }
  return { ...pickNamed(table, kind, 'kind of vehicle', 'vehicleControls'), ...more }
}

/**
 * Everything a fight in the air needs: game({ controls: flightControls('ship') }). Mouse, right stick or thumb point the nose; fire, missile, next weapon, target, drift, roll, boost.
 * flightControls('ship', { order: true }) adds the button for wingmen.
 */
export function flightControls(kind: 'ship' | 'plane' = 'ship', more: Record<string, any> = {}): Record<string, any> {
  if (kind !== 'ship' && kind !== 'plane') fail(`flightControls('${kind}'): only 'ship' and 'plane' fight in the air.`, `For the rest: vehicleControls('${kind}', { fire: true }).`)
  const { order, ...rest } = more
  return {
    fire: true, boost: { key: 'ShiftLeft', pad: 'a' }, missile: { key: ['mouse2', 'KeyF'], pad: 'rb', label: 'Missile', icon: 'missile', aim: false }, roll: { key: ['KeyQ', 'KeyR'], pad: 'b', label: 'Roll aside' },
    drift: { key: 'Space', pad: 'lt', label: kind === 'plane' ? 'Hard turn' : 'Drift', icon: 'wind', touch: 'small' }, next: { key: ['KeyE', 'wheeldown'], pad: 'x', label: 'Next weapon' }, target: { key: ['KeyT', 'Tab'], pad: 'y', label: 'Next target', icon: 'scan', touch: false },
    lookback: { key: 'KeyC', pad: 'r3', touch: false }, ...(order === true ? { order: { key: 'KeyG', pad: 'up', label: 'Wingmen', icon: 'wings' } } : order ? { order } : {}), ...rest,
  }
}
