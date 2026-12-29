// Sets of controls that are ready to use. They know neither a page nor a running game, so that the tools can read what a game gives to controls while it is built.
import { fail, pickNamed } from '../core/errors'
import type { VehicleKind } from '../kit/vehicle'
import { t } from '../ui/lines'

/** Which actions a game with this kind of vehicle needs: game({ controls: vehicleControls('kart') }). */
export function vehicleControls(kind: VehicleKind = 'kart', more: Record<string, any> = {}) {
  const drive = { gas: { touch: false }, brake: true, lookback: { touch: false } }, fly = { up: { key: 'Space', pad: 'a', label: t`Climb` /* a control of a helicopter or a ship: upwards, max 14 */, icon: 'up', touch: 'big' }, down: { key: 'KeyC', pad: 'b', label: t`Descend` /* a control of a helicopter or a ship: downwards, max 14 */, icon: 'down' }, boost: true }
  const table: Record<VehicleKind, any> = {
    kart: { ...drive, look: false, drift: true }, car: { ...drive, look: false, drift: true, boost: true }, racer: { ...drive, look: false, drift: true, boost: true }, truck: { ...drive, look: false, drift: true, boost: true }, buggy: { ...drive, look: false, drift: true }, bike: { ...drive, look: false, drift: true }, hover: { ...drive, look: false, drift: true }, boat: { ...drive, look: false, drift: true },
    board: { ...drive, look: false, drift: { key: 'Space', pad: 'a', label: t`Jump, drift` /* a control, max 14 */, icon: 'jump', touch: 'big' } },
    tank: { gas: { touch: false }, brake: { touch: false }, fire: true }, heli: { ...fly },
    plane: { look: false, gas: { key: 'ShiftLeft', pad: 'rt', label: t`Faster` /* a control of a plane, max 14 */ }, brake: { key: 'KeyX', pad: 'lt', label: t`Slower` /* a control of a plane, max 14 */ }, boost: { key: 'Space', pad: 'a' }, lookback: { touch: false } },
    ship: { gas: { key: 'KeyR', pad: 'rt', label: t`Thrust` /* a control of a spaceship: forwards, max 14 */, touch: false }, brake: { key: 'KeyX', pad: 'lt', label: t`Stop` /* a control of a spaceship: brakes, max 14 */ }, ...fly },
  }
  return { ...pickNamed(table, kind, 'kind of vehicle', 'vehicleControls'), ...more }
}

/** On foot and at the wheel, for games in a city: game({ controls: cityControls({ attack: true }) }). Look, jump, sprint, interact; gas, brake, handbrake, horn, a look back. */
export const cityControls = (more: Record<string, any> = {}): Record<string, any> => vehicleControls('car', { look: true, jump: { key: 'Space', pad: 'a' }, sprint: true, interact: true, boost: false, honk: true, gas: true, drift: { key: 'Space', pad: 'a', label: t`Handbrake` /* a control of a car, max 14 */ }, ...more })

/**
 * Everything a fight in the air needs: game({ controls: flightControls('ship') }). Mouse, right stick or thumb point the nose; fire, missile, next weapon, target, drift, roll, boost.
 * flightControls('ship', { order: true }) adds the button for wingmen.
 */
export function flightControls(kind: 'ship' | 'plane' = 'ship', more: Record<string, any> = {}): Record<string, any> {
  if (kind !== 'ship' && kind !== 'plane') fail(`flightControls('${kind}'): only 'ship' and 'plane' fight in the air.`, `For the rest: vehicleControls('${kind}', { fire: true }).`)
  const { order, ...rest } = more
  return {
    fire: true, boost: { key: 'ShiftLeft', pad: 'a' }, missile: { key: ['mouse2', 'KeyF'], pad: 'rb', label: t`Missile` /* a control: fires one, max 14 */, icon: 'missile', aim: false }, roll: { key: ['KeyQ', 'KeyR'], pad: 'b', label: t`Roll aside` /* a control, max 14 */ },
    drift: { key: 'Space', pad: 'lt', label: kind === 'plane' ? t`Hard turn` /* a control, max 14 */ : t`Drift` /* a control of a spaceship: slides on while it turns, max 14 */, icon: 'wind', touch: 'small' }, next: { key: ['KeyE', 'wheeldown'], pad: 'x', label: t`Next weapon` /* a control, max 14 */ }, target: { key: ['KeyT', 'Tab'], pad: 'y', label: t`Next target` /* a control, max 14 */, icon: 'scan', touch: false },
    lookback: { key: 'KeyC', pad: 'r3', touch: false }, ...(order === true ? { order: { key: 'KeyG', pad: 'up', label: t`Wingmen` /* a control: orders those who fly with you, max 14 */, icon: 'wings' } } : order ? { order } : {}), ...rest,
  }
}
