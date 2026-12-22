// Where the raw files are, and the skeleton that every 'universal' person shares.
import path from 'node:path'
import { readRig } from './rig.mjs'
export const ROOT = path.resolve(import.meta.dirname, '..', '..'), SRC = path.join(ROOT, '.cache', 'src'), WORK = path.join(ROOT, '.cache', 'work', 'characters'), OUT = path.join(ROOT, 'assets')
const Q = SRC + '/quaternius/'
export const UB = Q + 'universal-base-characters/Universal Base Characters[Standard]/', UO = Q + 'modular-character-outfits-fantasy/Modular Character Outfits - Fantasy[Standard]/'
export const F = {
  bodyM: UB + 'Base Characters/Godot - UE/Superhero_Male_FullBody.gltf', bodyF: UB + 'Base Characters/Godot - UE/Superhero_Female_FullBody.gltf',
  hair: (n) => `${UB}Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)/${n}.gltf`, outfit: (n) => `${UO}Legacy/Exports/glTF (Godot-Unreal)/Outfits/${n}.gltf`,
  ual1: Q + 'universal-animation-library/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb', ual1rm: Q + 'universal-animation-library/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard_RM.glb',
  ual2: Q + 'universal-animation-library-2/Universal Animation Library 2[Standard]/Unreal-Godot/UAL2_Standard.glb', ual2rm: Q + 'universal-animation-library-2/Universal Animation Library 2[Standard]/Unreal-Godot/UAL2_Standard_RM.glb',
  womanDummy: Q + 'universal-animation-library-2/Universal Animation Library 2[Standard]/Female Mannequin/Unreal-Godot/Mannequin_F.glb',
  m2m: SRC + '/misc/mesh2motion/', kaykit: SRC + '/kaykit/', kenney: SRC + '/kenney/', quaternius: Q,
}
export const low = (n) => n === 'Head' ? 'head' : n
export const UNI = await readRig(F.ual1, 'universal', { drop: /leaf/, rename: low })
