// All stations. Take a file out here, or a station out of its file, and what it built is gone, with its sign and its address.
import type { Station } from '../yard'
import { lawn } from './lawn'
import { air } from './air'
import { walls } from './walls'
import { house } from './house'
import { world } from './world'
import { habits } from './habits'
import { two } from './two'

export const STATIONS: Station[] = [...lawn, ...air, ...walls, ...house, ...world, ...habits, ...two]
