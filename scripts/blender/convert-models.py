"""
Conversion des modèles 3D des monstres (étape 6) pour le plateau 3D : un fichier .glb léger par unité.

À lancer avec Blender, sans interface. Blender 4.5 LTS est la dernière version qui lit le format Collada (.dae) ;
avec une version plus récente, seuls les modèles livrés en .fbx ou .obj sont convertis.

    blender -b -P scripts/blender/convert-models.py -- assets-src src/assets/models [identifiants…]

- `assets-src/<identifiant>/` : l'archive d'origine extraite (dossier ignoré par Git) ;
- `src/assets/models/<identifiant>.glb` : le modèle converti, que le jeu trouve tout seul ;
- sans identifiant, tous les dossiers de `assets-src/` sont convertis.

Pour chaque monstre : import du modèle (.dae, sinon .fbx ou .obj), squelette retiré (le modèle garde sa pose
de repos ; les animations sont faites par le code), maillages réunis et allégés, seule la texture de couleur
gardée et réduite, puis export en .glb.
"""

import os
import sys

import bpy

# Nombre de triangles visé par modèle : une dizaine de monstres à l'écran restent fluides.
TARGET_TRIANGLES = 12000
# Taille maximale des textures (en pixels, côté le plus long).
MAX_TEXTURE_SIZE = 1024
# Mots qui désignent une texture de couleur dans les noms de fichiers de Monster Hunter.
COLOR_HINTS = ('_bml', '_bm', '_albd', '_alba', '_alb', '_bm_')
# Mots qui désignent une autre texture (relief, rugosité…), à ne jamais prendre pour la couleur.
OTHER_HINTS = ('_nm', '_nrm', '_rmt', '_em', '_mm', '_sm', '_am', 'damage', 'nrrt', 'nrmr')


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


def convert(source_root, output_root, unit_id):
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
