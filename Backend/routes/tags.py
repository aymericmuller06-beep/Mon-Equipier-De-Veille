"""Tags (communs à toutes les veilles) : tags de base (fixes) et tags perso (couleur au choix)"""
import logging
import sqlite3

from flask import jsonify, request

from database import TAG_COLORS, get_db
from routes import api
from routes.common import tag_json, validate_length

logger = logging.getLogger(__name__)


@api.route("/tags", methods=["GET"])
def get_tags():
    """Liste des tags. Avec `?theme_id=`, ajoute leur utilisation : nombre d'articles par statut dans cette veille
    (`new`, `validated`, `trash`), nombre total d'articles toutes veilles confondues (`total`)
    et noms des autres veilles qui l'utilisent (`other_themes`)."""
    db = get_db()
    tags = [tag_json(row) for row in db.execute("SELECT * FROM tags ORDER BY is_base DESC, name")]
    theme_id = request.args.get("theme_id", type=int)
    if not theme_id:
        return jsonify(tags)

    usage = {tag["id"]: {"new": 0, "validated": 0, "trash": 0, "total": 0, "other_themes": []} for tag in tags}
    rows = db.execute("""
        SELECT article_tags.tag_id, sources.theme_id, themes.name AS theme_name, articles.status, COUNT(*) AS n
        FROM article_tags
        JOIN articles ON articles.id = article_tags.article_id
        JOIN sources ON sources.id = articles.source_id
        JOIN themes ON themes.id = sources.theme_id
        GROUP BY article_tags.tag_id, sources.theme_id, articles.status
    """)
    for row in rows:
        tag_usage = usage.get(row["tag_id"])
        if tag_usage is None:
            continue
        tag_usage["total"] += row["n"]
        if row["theme_id"] == theme_id:
            tag_usage[row["status"]] += row["n"]
        elif row["theme_name"] not in tag_usage["other_themes"]:
            tag_usage["other_themes"].append(row["theme_name"])
    return jsonify([{**tag, **usage[tag["id"]]} for tag in tags])

def color_error(color):
    if color is not None and color not in TAG_COLORS:
        return jsonify({"error": f"Couleur inconnue (couleurs possibles : {', '.join(TAG_COLORS)})"}), 400
    return None


def base_tag_error(db, tag_id, action):
    """404 si le tag n'existe pas, 403 si c'est un tag de base (fixe) ; None sinon"""
    tag = db.execute("SELECT is_base FROM tags WHERE id = ?", (tag_id,)).fetchone()
    if tag is None:
        return jsonify({"error": "Tag non trouvé"}), 404
    if tag["is_base"]:
        logger.warning(f"✗ Tentative de {action} le tag de base {tag_id}")
        return jsonify({"error": f"Les tags de base ne peuvent pas être {action}s"}), 403
    return None


@api.route("/tags", methods=["POST"])
def add_tag():
    """Crée un tag perso : `name`, `color` facultative (palette TAG_COLORS, sinon choisie automatiquement)"""
    data = request.get_json()
    if not data or "name" not in data:
        logger.warning("Tentative de créer un tag sans le champ 'name'")
        return jsonify({"error": "Le champ 'name' est requis"}), 400
    if not validate_length(data["name"], min_len=1, max_len=50):
        logger.warning(f"Nom de tag invalide (longueur): '{data['name']}'")
        return jsonify({"error": "Le nom doit avoir entre 1 et 50 caractères"}), 400
    error = color_error(data.get("color"))
    if error:
        return error
    db = get_db()
    # Sans couleur choisie : la suivante de la palette, pour que deux tags créés à la suite se distinguent
    color = data.get("color") or TAG_COLORS[db.execute("SELECT COUNT(*) FROM tags WHERE is_base = 0").fetchone()[0] % len(TAG_COLORS)]
    try:
        cursor = db.execute("INSERT INTO tags (name, color) VALUES (?, ?)", (data["name"], color))
        db.commit()
        logger.info(f"✓ Tag créé: '{data['name']}' (ID: {cursor.lastrowid})")
        return jsonify(tag_json(db.execute("SELECT * FROM tags WHERE id = ?", (cursor.lastrowid,)).fetchone())), 201
    except sqlite3.IntegrityError as e:
        logger.warning(f"✗ Tag dupliqué: '{data['name']}' - {str(e)}")
        return jsonify({"error": "Ce tag existe déjà"}), 409

@api.route("/tags/<int:tag_id>", methods=["PUT"])
def update_tag(tag_id):
    """Renomme un tag perso et/ou change sa couleur (`name`, `color`)"""
    data = request.get_json()
    if not data or ("name" not in data and "color" not in data):
        logger.warning(f"Tentative de modifier le tag {tag_id} sans 'name' ni 'color'")
        return jsonify({"error": "Le champ 'name' ou 'color' est requis"}), 400
    if "name" in data and not validate_length(data["name"], min_len=1, max_len=50):
        logger.warning(f"Nom de tag invalide (longueur) lors de modification: '{data['name']}'")
        return jsonify({"error": "Le nom doit avoir entre 1 et 50 caractères"}), 400
    if "color" in data and data["color"] is None:
        return jsonify({"error": "La couleur ne peut pas être vide"}), 400
    error = color_error(data.get("color"))
    if error:
        return error
    db = get_db()
    error = base_tag_error(db, tag_id, "modifié")
    if error:
        return error
    try:
        if "name" in data:
            db.execute("UPDATE tags SET name = ? WHERE id = ?", (data["name"], tag_id))
        if "color" in data:
            db.execute("UPDATE tags SET color = ? WHERE id = ?", (data["color"], tag_id))
        db.commit()
    except sqlite3.IntegrityError as e:
        logger.warning(f"✗ Tag {tag_id} dupliqué lors de la modification - {str(e)}")
        return jsonify({"error": "Ce nom de tag existe déjà"}), 409
    tag = tag_json(db.execute("SELECT * FROM tags WHERE id = ?", (tag_id,)).fetchone())
    logger.info(f"✓ Tag {tag_id} modifié: '{tag['name']}' ({tag['color']})")
    return jsonify(tag), 200

@api.route("/tags/<int:tag_id>", methods=["DELETE"])
def delete_tag(tag_id):
    db = get_db()
    error = base_tag_error(db, tag_id, "supprimé")
    if error:
        return error
    db.execute("DELETE FROM tags WHERE id = ?", (tag_id,))
    db.commit()
    logger.info(f"✓ Tag {tag_id} supprimé")
    return jsonify({"message": f"Tag {tag_id} supprimé avec succès"}), 200

@api.route("/tags/<int:tag_id>/merge", methods=["POST"])
def merge_tag(tag_id):
    """Fusionne un tag dans un autre (`into`) : ses articles reçoivent l'autre tag, puis il est supprimé"""
    data = request.get_json()
    target_id = (data or {}).get("into")
    if not isinstance(target_id, int):
        return jsonify({"error": "Le champ 'into' (identifiant du tag cible) est requis"}), 400
    if target_id == tag_id:
        return jsonify({"error": "Un tag ne peut pas être fusionné avec lui-même"}), 400
    db = get_db()
    source = db.execute("SELECT * FROM tags WHERE id = ?", (tag_id,)).fetchone()
    target = db.execute("SELECT * FROM tags WHERE id = ?", (target_id,)).fetchone()
    if source is None or target is None:
        return jsonify({"error": "Tag non trouvé"}), 404
    if source["is_base"]:
        return jsonify({"error": "Un tag de base ne peut pas être fusionné dans un autre tag"}), 403

    # Un article qui avait déjà les deux tags ne garde qu'une fois le tag cible
    moved = db.execute(
        "INSERT OR IGNORE INTO article_tags (article_id, tag_id) SELECT article_id, ? FROM article_tags WHERE tag_id = ?",
        (target_id, tag_id),
    ).rowcount
    db.execute("DELETE FROM article_tags WHERE tag_id = ?", (tag_id,))
    db.execute("DELETE FROM tags WHERE id = ?", (tag_id,))
    db.commit()
    logger.info(f"✓ Tag '{source['name']}' fusionné dans '{target['name']}' ({moved} article(s) étiqueté(s))")
    return jsonify({"id": target_id, "name": target["name"], "moved": moved}), 200
