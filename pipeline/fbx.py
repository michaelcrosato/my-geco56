# Turns FBX models into plain GLB files (no images) that pipeline/models.mjs can read.
#   blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python pipeline/fbx.py -- <out folder> <file.fbx>...
# Blender's glTF exporter needs numpy: uv pip install --python /usr/bin/python3 --target .cache/pylib numpy
import os
import sys

sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '.cache', 'pylib'))
import bpy

out, files = sys.argv[sys.argv.index('--') + 1], sys.argv[sys.argv.index('--') + 2:]
os.makedirs(out, exist_ok=True)
for f in files:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.wm.fbx_import(filepath=f, use_anim=False, import_colors='NONE', validate_meshes=True)
    for o in list(bpy.data.objects):
        if o.type in {'CAMERA', 'LIGHT'}:
            bpy.data.objects.remove(o)
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(out, os.path.splitext(os.path.basename(f))[0] + '.glb'), export_format='GLB',
        export_image_format='NONE', export_animations=False, export_skins=False, export_morph=False, export_yup=True,
        export_apply=True, export_vertex_color='NONE', export_cameras=False, export_lights=False)
print('FBX done', len(files))
