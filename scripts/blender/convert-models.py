"""
Conversion des modèles 3D des monstres (étape 6) pour le plateau 3D : un fichier .glb léger par unité.

À lancer avec Blender, sans interface. Blender 4.5 LTS est la dernière version qui lit le format Collada (.dae) ;
avec une version plus récente, seuls les modèles livrés en .fbx ou .obj sont convertis.

    blender -b -P scripts/blender/convert-models.py -- assets-src src/assets/models [identifiants…]

- `assets-src/<identifiant>/` : l'archive d'origine extraite (dossier ignoré par Git) ;
- `src/assets/models/<identifiant>.glb` : le modèle converti, que le jeu trouve tout seul ;
- sans identifiant, tous les dossiers de `assets-src/` sont convertis.

Pour chaque monstre : import du modèle (.dae, sinon .fbx ou .obj), squelette retiré (le modèle garde sa pose
de repos ; le jeu l'anime en entier), maillages réunis et allégés, seule la texture de couleur gardée et réduite,
puis export en .glb.

Exception : les monstres d'`ANIMATED` (modèles de Rise) gardent leur squelette et une vraie animation d'attente,
prise dans leur .fbx ou lue dans un fichier .smd (format texte des animations, lu par ce script).
"""

import os
import sys

import bpy
from mathutils import Euler, Matrix, Vector

# Nombre de triangles visé par modèle : une dizaine de monstres à l'écran restent fluides.
TARGET_TRIANGLES = 12000
# Taille maximale des textures (en pixels, côté le plus long).
MAX_TEXTURE_SIZE = 1024
# Mots qui désignent une texture de couleur dans les noms de fichiers de Monster Hunter.
COLOR_HINTS = ('_bml', '_bm', '_albd', '_alba', '_alb', '_bm_')
# Mots qui désignent une autre texture (relief, rugosité…), à ne jamais prendre pour la couleur.
OTHER_HINTS = ('_nm', '_nrm', '_rmt', '_em', '_mm', '_sm', '_am', 'damage', 'nrrt', 'nrmr')

# Monstres qui gardent leur squelette et une vraie animation d'attente : le .fbx à importer, et le morceau de nom
# du fichier .smd de l'attente (None : l'animation est déjà dans le .fbx).
ANIMATED = {
    'magnamalo': ('magnamalo idle.fbx', None),
    'khezu': ('khezu.fbx', '_00001_'),
    'lunagaron': ('lunagaron.fbx', '_00001_'),
    'mizutsune': ('mizutsune.fbx', '_00001_'),
}


def arguments():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    if len(args) < 2:
        sys.exit('Usage : blender -b -P convert-models.py -- <dossier des sources> <dossier de sortie> [identifiants…]')
    return os.path.abspath(args[0]), os.path.abspath(args[1]), args[2:]


def collada_supported():
    """Blender 5 a retiré l'import Collada (.dae)."""
    try:
        bpy.ops.wm.collada_import.get_rna_type()
        return True
    except (AttributeError, KeyError, RuntimeError):
        return False


def find_source(folder):
    """Fichier du modèle : le .dae principal (le plus gros du dossier le moins profond), sinon .fbx, sinon .obj."""
    formats = ('.dae', '.fbx', '.obj') if collada_supported() else ('.fbx', '.obj')
    candidates = []
    for root, _dirs, files in os.walk(folder):
        depth = os.path.relpath(root, folder).count(os.sep)
        for name in files:
            ext = os.path.splitext(name)[1].lower()
            if ext in formats:
                path = os.path.join(root, name)
                rank = formats.index(ext)
                candidates.append((rank, depth, -os.path.getsize(path), path))
    if not candidates:
        return None
    return sorted(candidates)[0][3]


def import_model(path):
    ext = os.path.splitext(path)[1].lower()
    if ext == '.dae':
        bpy.ops.wm.collada_import(filepath=path)
    elif ext == '.fbx':
        bpy.ops.import_scene.fbx(filepath=path)
    else:
        bpy.ops.wm.obj_import(filepath=path)


def strip_rig():
    """
    Fige la pose du squelette dans les maillages (le modèle garde exactement l'allure qu'il a dans Blender),
    puis retire squelettes et objets vides.
    """
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == 'MESH']
    for obj in meshes:
        bpy.context.view_layer.objects.active = obj
        if obj.data.shape_keys is not None:
            obj.shape_key_clear()
        for modifier in list(obj.modifiers):
            if modifier.type == 'ARMATURE':
                bpy.ops.object.modifier_apply(modifier=modifier.name)
        world = obj.matrix_world.copy()
        obj.parent = None
        obj.matrix_world = world
        obj.vertex_groups.clear()
    for obj in list(bpy.context.scene.objects):
        if obj.type != 'MESH':
            bpy.data.objects.remove(obj, do_unlink=True)
    return meshes


def keep_one_uv_map(meshes):
    """
    Chaque morceau ne garde que son jeu de coordonnées de texture actif, sous un nom commun : sinon, en réunissant
    les morceaux, Blender garde autant de jeux que de noms différents (jusqu'à 75), et le fichier enfle.
    """
    for obj in meshes:
        layers = obj.data.uv_layers
        if len(layers) == 0:
            continue
        keep = layers.active_index if layers.active_index >= 0 else 0
        for index in reversed(range(len(layers))):
            if index != keep:
                layers.remove(layers[index])
        layers[0].name = 'UVMap'


def join_meshes(meshes):
    keep_one_uv_map(meshes)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    joined = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return joined


def triangle_count(obj):
    return sum(len(polygon.vertices) - 2 for polygon in obj.data.polygons)


def simplify(obj):
    count = triangle_count(obj)
    if count <= TARGET_TRIANGLES:
        return count
    modifier = obj.modifiers.new('Allègement', 'DECIMATE')
    modifier.ratio = TARGET_TRIANGLES / count
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    return triangle_count(obj)


def is_color_texture(image):
    name = os.path.basename(image.filepath or image.name).lower()
    return any(hint in name for hint in COLOR_HINTS) and not any(hint in name for hint in OTHER_HINTS)


def simplify_materials(obj):
    """Chaque matériau ne garde que sa texture de couleur, réduite, branchée sur un matériau simple et opaque."""
    for slot in obj.material_slots:
        material = slot.material
        if material is None or not material.use_nodes:
            continue
        nodes = material.node_tree.nodes
        images = [node.image for node in nodes if node.type == 'TEX_IMAGE' and node.image is not None]
        color = next((image for image in images if is_color_texture(image)), images[0] if images else None)
        nodes.clear()
        output = nodes.new('ShaderNodeOutputMaterial')
        shader = nodes.new('ShaderNodeBsdfPrincipled')
        shader.inputs['Roughness'].default_value = 0.8
        material.node_tree.links.new(shader.outputs['BSDF'], output.inputs['Surface'])
        material.blend_method = 'OPAQUE'
        if color is None:
            continue
        width, height = color.size
        longest = max(width, height)
        if longest > MAX_TEXTURE_SIZE:
            color.scale(max(1, round(width * MAX_TEXTURE_SIZE / longest)), max(1, round(height * MAX_TEXTURE_SIZE / longest)))
        texture = nodes.new('ShaderNodeTexImage')
        texture.image = color
        material.node_tree.links.new(texture.outputs['Color'], shader.inputs['Base Color'])


def find_file(folder, fragment, extension):
    """Premier fichier du dossier (sous-dossiers compris) dont le nom contient `fragment` et finit par `extension`."""
    for root, _dirs, files in os.walk(folder):
        for name in sorted(files):
            if fragment.lower() in name.lower() and name.lower().endswith(extension):
                return os.path.join(root, name)
    return None


def parse_smd(path):
    """Fichier .smd : les os (nom, parent) et, image par image, la position et la rotation locales de chaque os."""
    nodes, frames, section, current = {}, [], None, None
    with open(path, encoding='utf-8', errors='replace') as file:
        for raw in file:
            line = raw.strip()
            if line in ('nodes', 'skeleton', 'end'):
                section = None if line == 'end' else line
                continue
            if section == 'nodes':
                parts = line.split('"')
                nodes[int(parts[0])] = parts[1]
            elif section == 'skeleton':
                if line.startswith('time'):
                    current = dict(frames[-1]) if frames else {}
                    frames.append(current)
                elif current is not None and line:
                    values = line.split()
                    numbers = [float(value) for value in values[1:7]]
                    current[int(values[0])] = (numbers[:3], numbers[3:])
    return nodes, frames


def apply_smd(armature, path):
    """
    Crée l'action « idle » de l'armature d'après un .smd. Chaque os y est donné dans le repère de son parent :
    la pose de Blender (relative au repos de l'os) vaut repos_local⁻¹ × pose_locale. Un os sans parent dans Blender
    est relatif à l'armature (dans le .smd, son parent est la racine « Root », immobile).
    """
    nodes, frames = parse_smd(path)
    ids = {name: index for index, name in nodes.items()}
    rest = {}
    for bone in armature.data.bones:
        rest[bone.name] = (bone.parent.matrix_local.inverted() @ bone.matrix_local) if bone.parent else bone.matrix_local.copy()
    armature.animation_data_create()
    action = bpy.data.actions.new('idle')
    armature.animation_data.action = action
    previous = {}
    for pose_bone in armature.pose.bones:
        pose_bone.rotation_mode = 'QUATERNION'
    for frame_number, frame in enumerate(frames, start=1):
        for pose_bone in armature.pose.bones:
            index = ids.get(pose_bone.name)
            if index is None or index not in frame:
                continue
            position, rotation = frame[index]
            local = Matrix.Translation(Vector(position)) @ Euler(rotation, 'XYZ').to_matrix().to_4x4()
            pose_bone.matrix_basis = rest[pose_bone.name].inverted() @ local
            # Quaternions continus d'une image à l'autre (q et −q sont la même rotation, mais s'interpolent mal).
            last = previous.get(pose_bone.name)
            if last is not None and last.dot(pose_bone.rotation_quaternion) < 0:
                pose_bone.rotation_quaternion = -pose_bone.rotation_quaternion
            previous[pose_bone.name] = pose_bone.rotation_quaternion.copy()
            pose_bone.keyframe_insert('location', frame=frame_number)
            pose_bone.keyframe_insert('rotation_quaternion', frame=frame_number)
    return action


def simplify_rigged(obj):
    """Allège un maillage animé : l'allègement passe avant la déformation par le squelette, puis il est appliqué."""
    count = triangle_count(obj)
    if count <= TARGET_TRIANGLES:
        return count
    bpy.context.view_layer.objects.active = obj
    modifier = obj.modifiers.new('Allègement', 'DECIMATE')
    modifier.ratio = TARGET_TRIANGLES / count
    bpy.ops.object.modifier_move_to_index(modifier=modifier.name, index=0)
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    return triangle_count(obj)


def convert_animated(source_root, output_root, unit_id):
    """Monstre de Rise : squelette gardé, animation d'attente exportée sous le nom « idle »."""
    folder = os.path.join(source_root, unit_id)
    fbx_name, smd_fragment = ANIMATED[unit_id]
    source = find_file(folder, fbx_name, '.fbx')
    if source is None:
        print(f'[{unit_id}] {fbx_name} introuvable')
        return
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=source)
    scene = bpy.context.scene
    armature = next((obj for obj in scene.objects if obj.type == 'ARMATURE'), None)
    if armature is None:
        print(f'[{unit_id}] pas de squelette dans {fbx_name}')
        return
    if smd_fragment is None:
        action = bpy.data.actions[0]
        action.name = 'idle'
        armature.animation_data.action = action
        animation = os.path.basename(source)
    else:
        smd = find_file(folder, smd_fragment, '.smd')
        if smd is None:
            print(f'[{unit_id}] animation {smd_fragment} introuvable')
            return
        action = apply_smd(armature, smd)
        animation = os.path.basename(smd)
    for other in list(bpy.data.actions):
        if other != action:
            bpy.data.actions.remove(other)
    start, end = action.frame_range
    scene.frame_start, scene.frame_end = int(start), int(end)

    meshes = [obj for obj in scene.objects if obj.type == 'MESH']
    keep_one_uv_map(meshes)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    before = triangle_count(obj)
    after = simplify_rigged(obj)
    simplify_materials(obj)
    for extra in [o for o in scene.objects if o.type not in ('MESH', 'ARMATURE')]:
        bpy.data.objects.remove(extra, do_unlink=True)

    os.makedirs(output_root, exist_ok=True)
    target = os.path.join(output_root, f'{unit_id}.glb')
    bpy.ops.export_scene.gltf(
        filepath=target,
        export_format='GLB',
        export_image_format='JPEG',
        export_jpeg_quality=85,
        export_apply=True,
        export_animations=True,
        export_animation_mode='ACTIONS',
        export_skins=True,
        export_morph=False,
        export_force_sampling=True,
        export_optimize_animation_size=True,
        export_yup=True,
    )
    size = os.path.getsize(target) / 1e6
    print(f'[{unit_id}] {os.path.basename(source)} + {animation} : {before} → {after} triangles, '
          f'{int(end - start + 1)} images d’animation, {size:.1f} Mo')


def convert(source_root, output_root, unit_id):
    if unit_id in ANIMATED:
        return convert_animated(source_root, output_root, unit_id)
    folder = os.path.join(source_root, unit_id)
    source = find_source(folder)
    if source is None:
        reason = '' if collada_supported() else ' (seulement .dae : il faut Blender 4.5 LTS)'
        print(f'[{unit_id}] aucun modèle lisible{reason}')
        return
    bpy.ops.wm.read_factory_settings(use_empty=True)
    import_model(source)
    meshes = strip_rig()
    if not meshes:
        print(f'[{unit_id}] aucun maillage importé depuis {source}')
        return
    obj = join_meshes(meshes)
    before = triangle_count(obj)
    after = simplify(obj)
    simplify_materials(obj)
    os.makedirs(output_root, exist_ok=True)
    target = os.path.join(output_root, f'{unit_id}.glb')
    bpy.ops.export_scene.gltf(
        filepath=target,
        export_format='GLB',
        export_image_format='JPEG',
        export_jpeg_quality=85,
        export_apply=True,
        export_animations=False,
        export_skins=False,
        export_morph=False,
        export_yup=True,
    )
    size = os.path.getsize(target) / 1e6
    print(f'[{unit_id}] {os.path.basename(source)} : {before} → {after} triangles, {size:.1f} Mo')


def main():
    source_root, output_root, ids = arguments()
    ids = ids or sorted(name for name in os.listdir(source_root) if os.path.isdir(os.path.join(source_root, name)))
    for unit_id in ids:
        try:
            convert(source_root, output_root, unit_id)
        except Exception as error:  # un modèle qui échoue ne bloque pas les autres
            print(f'[{unit_id}] échec : {error}')


main()
