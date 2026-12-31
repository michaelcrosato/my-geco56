// The words of prints, and the room their list has.
/** What has left a print. 'belt' is a tank's, 'runner' a sledge's, 'trail' that of whoever has no feet. */
export type PrintKind = 'foot' | 'paw' | 'claw' | 'hoof' | 'horseshoe' | 'web' | 'bird' | 'round' | 'wheel' | 'runner' | 'belt' | 'trail'
export const PRINT_KINDS: PrintKind[] = ['foot', 'paw', 'claw', 'hoof', 'horseshoe', 'web', 'bird', 'round', 'wheel', 'runner', 'belt', 'trail']
/** Ground that keeps prints, and 'wet' for water on a hard floor. */
export type Soil = 'snow' | 'ash' | 'sand' | 'mud' | 'dust' | 'rot' | 'wet'
export const SOILS: Soil[] = ['snow', 'ash', 'sand', 'mud', 'dust', 'rot', 'wet'], WET = 6
/** Where the slots begin, and how many there are, for those who are played, for all others on foot, and for what rolls: nobody's trail is lost because a crowd walks by. */ export const RINGS = [[0, 400], [400, 400], [800, 300]] as const, ALL = 1100
/** Seconds until a wet sole has dried off a floor. */ export const DRIES = 20
