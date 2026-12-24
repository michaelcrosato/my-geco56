// What kind of machine this is, found out once, before anything is unpacked.
import { card } from '../gpu/card'
/** The picture quality this machine can keep up, 'low', 'medium' or 'high', and whether it draws without a graphics card. */
export const machine = (): { name: string; software: boolean } => card()
