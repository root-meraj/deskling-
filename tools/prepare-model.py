# Makes a downloaded CC0 character light enough for a desktop pet.
# blender --background --factory-startup --python tools/prepare-model.py -- in.glb out.glb 80000
import bpy, sys, time
src, dst, want = sys.argv[sys.argv.index('--') + 1:]; t = time.time()
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete()
bpy.ops.import_scene.gltf(filepath=src, merge_vertices=True)
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); body = max((o for o in bpy.data.objects if o.type == 'MESH'), key=lambda o: len(o.data.polygons))
for o in list(bpy.data.objects):
    if o.type == 'MESH' and o is not body: bpy.data.objects.remove(o)
print('imported', len(body.data.polygons), 'faces', [round(v, 2) for v in body.dimensions], 'rig scale', list(rig.scale), 'groups', len(body.vertex_groups), round(time.time() - t, 1), 's')
bpy.context.view_layer.objects.active = body
import bmesh
bm = bmesh.new(); bm.from_mesh(body.data); before = len(bm.verts); open_before = sum(e.is_boundary for e in bm.edges)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5 * max(v.co.length for v in bm.verts))
print('welded', before, '->', len(bm.verts), 'points, open edges', open_before, '->', sum(e.is_boundary for e in bm.edges)); bm.to_mesh(body.data); bm.free()
if body.data.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
bpy.ops.object.shade_smooth()
m = body.modifiers.new('light', 'DECIMATE'); m.ratio = min(1, int(want) / len(body.data.polygons)); m.use_collapse_triangulate = True
while body.modifiers[0] != m: bpy.ops.object.modifier_move_up(modifier=m.name)
bpy.ops.object.modifier_apply(modifier=m.name)
bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=4)
for i in bpy.data.images: print('image', i.name, list(i.size), i.colorspace_settings.name)
for mat in body.data.materials: print('material', mat.name, [(n.type, n.name) for n in mat.node_tree.nodes])
print('decimated', len(body.data.polygons), 'faces', round(time.time() - t, 1), 's')
rig.animation_data_clear()
for b in rig.pose.bones: b.matrix_basis.identity()
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_image_format='JPEG', export_image_quality=88, export_animations=False, export_yup=True)
print('exported', round(time.time() - t, 1), 's')
