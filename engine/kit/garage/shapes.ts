// Which designs each kind of vehicle comes in.
import type { VehicleKind } from '../vehicle'
import { karts } from './karts'
import { road } from './road'
import { ride } from './ride'
import { craft } from './craft'
import type { Maker } from './parts'
export const SHAPES: Record<VehicleKind, Record<string, Maker>> = { kart: karts, ...road, ...ride, ...craft }
