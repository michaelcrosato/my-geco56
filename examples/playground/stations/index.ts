// All stations. Every file that is planned stands here from the first day, so that whoever builds one edits only the file it is in.
import type { Station } from '../yard'
import { lawn } from './lawn'
import { air } from './air'
import { walls } from './walls'
import { house } from './house'
import { world } from './world'
import { habits } from './habits'
import { sets } from './sets'
import { two } from './two'

export const STATIONS: Station[] = [...lawn, ...air, ...walls, ...house, ...world, ...habits, ...sets, ...two]
