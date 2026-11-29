"""Build the Yassine Inox reference-inspired catalogue inside Blender.

Run in background Blender with --python and two paths after -- (see README).
Geometry comes from the web configurator's canonical model.mjs, in millimetres.
These are visual prototypes, not approved cutting plans or rated guardrails.
"""
import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

geometry_path, output_path = sys.argv[sys.argv.index('--') + 1:]
records = json.loads(Path(geometry_path).read_text(encoding='utf-8'))
output = Path(output_path)
output.parent.mkdir(parents=True, exist_ok=True)

# Build in a new scene; never change a scene loaded from an existing file.
original_scene = bpy.context.scene
scene = bpy.data.scenes.new('Yassine Inox | Catalogue')
bpy.context.window.scene = scene
scene.unit_settings.system = 'METRIC'
scene.render.engine = 'CYCLES'
scene.cycles.samples = 48
scene.cycles.use_denoising = True
scene.render.resolution_x = 1600
scene.render.resolution_y = 1200
scene.render.resolution_percentage = 100
scene.world = bpy.data.worlds.new('Yassine Inox | Studio')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = (.17, .19, .22, 1)


def material(name, color, metallic, roughness, transmission=0, textured=False):
    mat = bpy.data.materials.new(name)
    mat.use_fake_user = True
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    shader = nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Metallic'].default_value = metallic
    shader.inputs['Roughness'].default_value = roughness
    if transmission:
        shader.inputs['Transmission Weight'].default_value = transmission
        shader.inputs['IOR'].default_value = 1.52
    if textured:
        links = mat.node_tree.links
        shader.inputs['Anisotropic'].default_value = 0.65
        coord = nodes.new('ShaderNodeTexCoord')
        grain = nodes.new('ShaderNodeVectorMath')
        grain.operation = 'MULTIPLY'
        grain.label = 'Stretch grain along profile axis'
        grain.inputs[1].default_value = (2600, 2600, 60)
        links.new(coord.outputs['Object'], grain.inputs[0])
        texture = nodes.new('ShaderNodeTexNoise')
        texture.inputs['Scale'].default_value = 1
        texture.inputs['Detail'].default_value = 1
        links.new(grain.outputs['Vector'], texture.inputs['Vector'])
        rough = nodes.new('ShaderNodeMapRange')
        rough.inputs['To Min'].default_value = roughness - .045
        rough.inputs['To Max'].default_value = roughness + .045
        links.new(texture.outputs['Fac'], rough.inputs['Value'])
        links.new(rough.outputs[0], shader.inputs['Roughness'])
        tangent = nodes.new('ShaderNodeVectorTransform')
        tangent.vector_type = 'VECTOR'
        tangent.convert_from = 'OBJECT'
        tangent.convert_to = 'WORLD'
        tangent.inputs['Vector'].default_value = (0, 0, 1)
        links.new(tangent.outputs['Vector'], shader.inputs['Tangent'])
        bump = nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = 0.12
        bump.inputs['Distance'].default_value = 0.000018
        links.new(texture.outputs['Fac'], bump.inputs['Height'])
        links.new(bump.outputs['Normal'], shader.inputs['Normal'])
    mat.diffuse_color = (*color, 1)
    return mat


steel = {
    'brushed': material('Inox | Brossé satin | grain fin', (0.63, 0.67, 0.70), 1, 0.27, textured=True),
    'polished': material('Inox | Poli miroir', (0.78, 0.81, 0.84), 1, 0.075),
    'graphite': material('Inox | Graphite', (0.19, 0.22, 0.25), 1, 0.33),
}
glasses = {
    'clear': material('Verre | Clair', (0.96, 0.99, 0.98), 0, 0.035, 1),
    'frosted': material('Verre | Dépoli', (0.91, 0.96, 0.96), 0, 0.4, 1),
}


def link(obj, group):
    group.objects.link(obj)
    return obj


def point(co, width, origin):
    return Vector((origin.x + (co[0] - width / 2) / 1000,
                   origin.y - co[2] / 1000,
                   origin.z + co[1] / 1000))


def align_profile_axis(obj, points):
    # Keep the world shape unchanged while aligning object-space grain to the profile.
    direction = points[-1] - points[0]
    if direction.length < 1e-8:
        direction = max((Vector(axis) for axis in ((1, 0, 0), (0, 0, 1))),
                        key=lambda axis: max(p.dot(axis) for p in points) - min(p.dot(axis) for p in points))
    frame = Matrix.Translation(points[0]) @ Vector((0, 0, 1)).rotation_difference(direction.normalized()).to_matrix().to_4x4()
    obj.data.transform(frame.inverted())
    obj.matrix_world = frame


def round_tube(tube, group, origin, width, mat, index):
    positions = [point(p, width, origin) for p in tube['points']]
    if len(positions) < 2:
        return None
    data = bpy.data.curves.new(f"Tube {index:03d}", 'CURVE')
    data.dimensions = '3D'
    data.resolution_u = 24
    data.bevel_depth = tube['diameter'] / 2000
    data.bevel_resolution = 6
    data.use_fill_caps = True
    smooth = len(positions) >= 8 and tube['kind'] not in ('frame', 'tie', 'mount')
    spline = data.splines.new('BEZIER' if smooth else 'POLY')
    if smooth:
        spline.bezier_points.add(len(positions) - 1)
        spline.use_smooth = True
        for node, pos in zip(spline.bezier_points, positions):
            node.co = pos
            node.handle_left_type = 'AUTO'
            node.handle_right_type = 'AUTO'
    else:
        spline.points.add(len(positions) - 1)
        spline.use_smooth = True
        for node, pos in zip(spline.points, positions):
            node.co = (*pos, 1)
    obj = link(bpy.data.objects.new(f"{tube['kind'].title()} | {index:03d}", data), group)
    data.materials.append(mat)
    align_profile_axis(obj, positions)
    return obj


def square_tube(tube, group, origin, width, mat, index):
    pts = [point(p, width, origin) for p in tube['points']]
    if len(pts) < 2:
        return None
    closed = (pts[0] - pts[-1]).length < 1e-8
    if closed:
        pts.pop()
    radius = tube['diameter'] / 2000
    section = []
    # 16-sided rounded rectangle, with a small production-like eased edge.
    for cx, cy, angle in ((.8, .8, 0), (-.8, .8, 90), (-.8, -.8, 180), (.8, -.8, 270)):
        for step in range(4):
            theta = math.radians(angle + 90 * step / 3)
            section.append((cx + .2 * math.cos(theta), cy + .2 * math.sin(theta)))
    vertices = []
    faces = []
    n = len(pts)
    for i, pos in enumerate(pts):
        prev = pts[(i - 1) % n] if closed or i else pts[0]
        nxt = pts[(i + 1) % n] if closed or i < n - 1 else pts[-1]
        tangent = (nxt - prev).normalized()
        if tangent.length < 1e-8:
            tangent = Vector((1, 0, 0))
        u = tangent.cross(Vector((0, 1, 0)))
        if u.length < 1e-8:
            u = tangent.cross(Vector((0, 0, 1)))
        u.normalize()
        v = tangent.cross(u).normalized()
        for a, b in section:
            vertices.append(pos + radius * (u * a + v * b))
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        for k in range(len(section)):
            k2 = (k + 1) % len(section)
            faces.append((i * len(section) + k, i * len(section) + k2,
                          j * len(section) + k2, j * len(section) + k))
    if not closed:
        faces.extend((tuple(reversed(range(len(section)))),
                      tuple((n - 1) * len(section) + k for k in range(len(section)))))
    mesh = bpy.data.meshes.new(f"Rounded square {index:03d}")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = link(bpy.data.objects.new(f"Square frame | {index:03d}", mesh), group)
    mesh.materials.append(mat)
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    align_profile_axis(obj, pts + pts[:1] if closed else pts)
    return obj


def panel_mesh(panel, group, origin, width, mat, index):
    front = [point(p, width, origin) - Vector((0, 0.004, 0)) for p in panel]
    back = [p + Vector((0, 0.008, 0)) for p in front]
    mesh = bpy.data.meshes.new(f"Panel {index:02d}")
    mesh.from_pydata(front + back, [], [(3, 2, 1, 0), (4, 5, 6, 7),
                    (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])
    shell = bmesh.new()
    shell.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(shell, faces=list(shell.faces))
    shell.to_mesh(mesh)
    shell.free()
    mesh.update()
    obj = link(bpy.data.objects.new(f"Tempered glass | {index:02d}", mesh), group)
    mesh.materials.append(mat)
    bevel = obj.modifiers.new('Eased safety edges | 2 mm', 'BEVEL')
    bevel.width = 0.002
    bevel.segments = 3
    obj.modifiers.new('Weighted corner normals', 'WEIGHTED_NORMAL')
    return obj


def panel_clamp(corner, group, origin, width, mat, index):
    center = point(corner, width, origin)
    mesh = bpy.data.meshes.new(f'Glass clamp {index:02d}')
    x, y, z = center
    dx, dy, dz = .019, .014, .011
    mesh.from_pydata([(x+a*dx,y+b*dy,z+c*dz) for a,b,c in
                      ((-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),
                       (-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1))], [],
                     [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),
                      (2,3,7,6),(3,0,4,7)])
    mesh.update()
    obj = link(bpy.data.objects.new(f'Clamp | {index:02d}', mesh), group)
    mesh.materials.append(mat)
    bevel = obj.modifiers.new('Soft machined edges', 'BEVEL')
    bevel.width = .003
    bevel.segments = 3
    obj.modifiers.new('Weighted corners', 'WEIGHTED_NORMAL')


for idx, record in enumerate(records):
    group = bpy.data.collections.new(f"{record['family'].title()} | {record['label']} | {record['glass']}")
    scene.collection.children.link(group)
    width, height = record['dimensions']
    origin = Vector(((idx % 5) * 2.5, 0, -(idx // 5) * 3.3))
    for i, tube in enumerate(record['geometry']['tubes']):
        if tube.get('profile') == 'square':
            square_tube(tube, group, origin, width, steel[record['finish']], i)
        else:
            round_tube(tube, group, origin, width, steel[record['finish']], i)
    if record['glass'] != 'none':
        for i, panel in enumerate(record['geometry']['panels']):
            panel_mesh(panel, group, origin, width, glasses[record['glass']], i)
            for corner_index, corner in enumerate(panel):
                panel_clamp(corner, group, origin, width, steel[record['finish']], 4*i+corner_index)
    if record['geometry'].get('sheet'):
        # The laser sheet is already an exact cutout mesh in the application's AR geometry.
        sheet = record['geometry']['sheet']
        vertices, faces = [], []
        for cell in sheet['cells']:
            o, h = cell['outer'], cell['hole']
            start = len(vertices)
            for z in (0, sheet['thickness']):
                vertices.extend(point((x, y, z), width, origin) for x, y in o + h)
            count = len(o)
            for k in range(count):
                next_k = (k + 1) % count
                faces.extend(((start + count + k, start + count + next_k, start + 3*count + next_k, start + 3*count + k),
                              (start + 2*count + k, start + 2*count + next_k, start + next_k, start + k),
                              (start + k, start + next_k, start + 2*count + next_k, start + 2*count + k)))
        mesh = bpy.data.meshes.new('Laser-cut perforated steel')
        mesh.from_pydata(vertices, [], faces)
        mesh.update()
        obj = link(bpy.data.objects.new('Laser cut | open through-holes', mesh), group)
        mesh.materials.append(steel[record['finish']])
    marker = link(bpy.data.objects.new(f"MODEL | {record['key']} | {record['glass']}", None), group)
    marker.location = origin
    marker['Reference'] = record['reference'] or 'Reference photo in project root'
    marker['Dimensions mm'] = f'{width} x {height}'
    marker['Finish'] = record['finish']
    marker['Glass'] = record['glass']
    marker['Status'] = 'Visual prototype only. Verify dimensions and materials before fabrication.'
    print(f"{record['key']}:{record['glass']} | {len(record['geometry']['tubes'])} tubes | "
          f"{len(record['geometry']['panels']) if record['glass'] != 'none' else 0} panels")

# A neutral gallery camera and broad softboxes make the saved scene renderable.
camera_data = bpy.data.cameras.new('Catalogue | Camera')
camera = bpy.data.objects.new('Catalogue | Camera', camera_data)
scene.collection.objects.link(camera)
camera.location = (5, -26, -5)
camera.rotation_euler = (Vector((5, 0, -5)) - camera.location).to_track_quat('-Z', 'Y').to_euler()
camera_data.type = 'ORTHO'
camera_data.ortho_scale = 18
scene.camera = camera
for name, location, energy in [('Key', (2, -7, 6), 7500), ('Fill', (12, 2, 4), 6000)]:
    light = bpy.data.lights.new(f'Catalogue | {name}', 'AREA')
    light.energy = energy
    light.shape = 'DISK'
    light.size = 9
    lamp = bpy.data.objects.new(f'Catalogue | {name}', light)
    scene.collection.objects.link(lamp)
    lamp.location = location
    lamp.rotation_euler = (Vector((5, 0, -5)) - lamp.location).to_track_quat('-Z', 'Y').to_euler()

# Open the catalogue in a front three-quarter view; the scene remains editable.
for area in bpy.context.screen.areas if bpy.context.screen else []:
    if area.type == 'VIEW_3D':
        region = area.spaces.active.region_3d
        region.view_location = Vector((5, 0, -4))
        region.view_distance = 20
        region.view_rotation = Vector((0, -1, 0.18)).to_track_quat('-Z', 'Y')

if bpy.app.background and not bpy.data.filepath and original_scene.name == 'Scene':
    bpy.data.scenes.remove(original_scene)
bpy.ops.wm.save_as_mainfile(filepath=str(output), check_existing=False)
print(f"SAVED {output} | {len(records)} models | {len(scene.objects)} objects | "
      f"steel={list(steel)} glass={list(glasses)}")
