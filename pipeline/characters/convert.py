# Turns old FBX and .blend files into plain GLB files with every move as its own clip.
# blender -b --factory-startup -Y -P convert.py -- jobs.json      jobs: [{ "in": path, "out": path }]
import bpy, json, sys, os
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '.cache', 'pylib'))  # numpy: uv pip install --target .cache/pylib numpy scipy pillow
jobs = json.load(open(sys.argv[sys.argv.index('--') + 1]))
for j in jobs:
    try:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        if j['in'].endswith('.blend'):
            bpy.ops.wm.open_mainfile(filepath=j['in'], load_ui=False, use_scripts=False)
        else:
            bpy.ops.wm.fbx_import(filepath=j['in'])
        if bpy.context.object and bpy.context.object.mode != 'OBJECT': bpy.ops.object.mode_set(mode='OBJECT')
        for o in list(bpy.data.objects):
            if o.type in ('CAMERA', 'LIGHT', 'EMPTY') and not o.children: bpy.data.objects.remove(o)
        for m in bpy.data.materials:
            m.use_nodes = True
        os.makedirs(os.path.dirname(j['out']), exist_ok=True)
        bpy.ops.export_scene.gltf(filepath=j['out'], export_format='GLB', export_yup=True, export_apply=False, export_animations=True, export_animation_mode='ACTIONS', export_anim_slide_to_zero=True, export_force_sampling=True, export_optimize_animation_size=False, export_def_bones=False, export_skins=True, export_morph=False, export_materials='EXPORT', export_image_format='AUTO')
        print('OK', os.path.basename(j['in']), [a.name for a in bpy.data.actions], [(m.name, [round(x, 3) for x in (m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value if m.node_tree and 'Principled BSDF' in m.node_tree.nodes else m.diffuse_color)]) for m in bpy.data.materials])
    except Exception as e:
        print('FAIL', j['in'], e)
