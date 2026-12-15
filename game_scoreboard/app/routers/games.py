from fastapi import APIRouter, HTTPException, UploadFile, File
from typing import List, Dict, Any
import json
import re
from pathlib import Path
from database import get_db_connection, BOARD_MAPS_DIR
from models import GameBase, GameCreate, GameUpdate

router = APIRouter(prefix="/api/games", tags=["games"])


def row_to_game(row) -> Dict[str, Any]:
    game_mode = "standard"
    try:
        game_mode = row["game_mode"] or "standard"
    except Exception:
        game_mode = "standard"
    return {
        "id": row["id"],
        "name": row["name"],
        "icon": row["icon"],
        "description": row["description"],
        "game_mode": game_mode,
        "scoring_type": row["scoring_type"],
        "default_points_system": json.loads(row["default_points_system_json"] or "[]"),
        "match_types": json.loads(row["match_types_json"] or "[]"),
        "rule_settings": json.loads(row["rule_settings_json"] or "[]"),
        "player_metrics": json.loads(row["player_metrics_json"] or "[]"),
        "is_active": bool(row["is_active"]),
        "created_at": str(row["created_at"])
    }


@router.get("", response_model=List[Dict[str, Any]])
def list_games(active_only: bool = True):
    conn = get_db_connection()
    cursor = conn.cursor()
    if active_only:
        cursor.execute("SELECT * FROM games WHERE is_active = 1 ORDER BY name ASC")
    else:
        cursor.execute("SELECT * FROM games ORDER BY name ASC")
    rows = cursor.fetchall()
    conn.close()
    return [row_to_game(r) for r in rows]


@router.get("/{game_id}", response_model=Dict[str, Any])
def get_game(game_id: str):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM games WHERE id = ?", (game_id,))
    row = cursor.fetchone()
    conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="Juego no encontrado")
    return row_to_game(row)


@router.post("", response_model=Dict[str, Any])
def create_game(game: GameCreate):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id FROM games WHERE id = ?", (game.id,))
    if cursor.fetchone():
        conn.close()
        raise HTTPException(status_code=400, detail="El ID del juego ya existe")

    rule_settings = list(game.rule_settings or [])
    player_metrics = list(game.player_metrics or [])
    match_types = list(game.match_types or [])

    if game.game_mode == "board_turn":
        if not match_types:
            match_types = ["Tablero Estándar"]
        if not rule_settings:
            rule_settings = [
                {"id": "tablero", "name": "Tablero", "type": "string", "default": "Tablero Principal"},
                {"id": "turnos", "name": "Cantidad de Turnos", "type": "select", "default": "15 turnos",
                 "options": ["10 turnos", "15 turnos", "20 turnos", "25 turnos", "30 turnos"]},
                {"id": "estrellas_extra", "name": "Estrellas Extra", "type": "select", "default": "Activadas",
                 "options": ["Activadas", "Desactivadas"]},
            ]
        if not player_metrics:
            player_metrics = [
                {"id": "character", "name": "Personaje", "type": "string"},
                {"id": "stars", "name": "Estrellas ⭐", "type": "number"},
                {"id": "coins", "name": "Monedas 🪙", "type": "number"},
            ]

    cursor.execute("""
    INSERT INTO games (
        id, name, icon, description, game_mode, scoring_type,
        default_points_system_json, match_types_json,
        rule_settings_json, player_metrics_json, is_active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        game.id,
        game.name,
        game.icon,
        game.description or "",
        game.game_mode or "standard",
        game.scoring_type,
        json.dumps(game.default_points_system),
        json.dumps(match_types),
        json.dumps(rule_settings),
        json.dumps(player_metrics),
        1 if game.is_active else 0
    ))
    conn.commit()
    conn.close()
    return get_game(game.id)


@router.put("/{game_id}", response_model=Dict[str, Any])
def update_game(game_id: str, game: GameUpdate):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM games WHERE id = ?", (game_id,))
    existing = cursor.fetchone()
    if not existing:
        conn.close()
        raise HTTPException(status_code=404, detail="Juego no encontrado")

    name = game.name if game.name is not None else existing["name"]
    icon = game.icon if game.icon is not None else existing["icon"]
    description = game.description if game.description is not None else existing["description"]
    game_mode = game.game_mode if game.game_mode is not None else (existing["game_mode"] or "standard")
    scoring_type = game.scoring_type if game.scoring_type is not None else existing["scoring_type"]
    
    pts = json.dumps(game.default_points_system) if game.default_points_system is not None else existing["default_points_system_json"]
    m_types = json.dumps(game.match_types) if game.match_types is not None else existing["match_types_json"]
    r_settings = json.dumps(game.rule_settings) if game.rule_settings is not None else existing["rule_settings_json"]
    p_metrics = json.dumps(game.player_metrics) if game.player_metrics is not None else existing["player_metrics_json"]
    is_active = (1 if game.is_active else 0) if game.is_active is not None else existing["is_active"]

    cursor.execute("""
    UPDATE games SET
        name = ?, icon = ?, description = ?, game_mode = ?, scoring_type = ?,
        default_points_system_json = ?, match_types_json = ?,
        rule_settings_json = ?, player_metrics_json = ?, is_active = ?
    WHERE id = ?
    """, (name, icon, description, game_mode, scoring_type, pts, m_types, r_settings, p_metrics, is_active, game_id))
    conn.commit()
    conn.close()
    return get_game(game_id)


@router.delete("/{game_id}")
def delete_game(game_id: str):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM games WHERE id = ?", (game_id,))
    conn.commit()
    conn.close()
    return {"status": "ok", "message": f"Juego {game_id} eliminado"}


# -----------------------------------------------------------------------------
# Board Map Custom Backgrounds & Calibrated Node Positions
# -----------------------------------------------------------------------------
def _board_meta_path() -> Path:
    BOARD_MAPS_DIR.mkdir(parents=True, exist_ok=True)
    return BOARD_MAPS_DIR / "custom_boards.json"


def _load_board_meta() -> Dict[str, Any]:
    p = _board_meta_path()
    if p.exists():
        try:
            return json.loads(p.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}


def _save_board_meta(data: Dict[str, Any]):
    p = _board_meta_path()
    p.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")


def _safe_board_id(board_id: str) -> str:
    clean = re.sub(r"[^a-zA-Z0-9_-]", "", board_id or "")
    if not clean:
        raise HTTPException(status_code=400, detail="ID de tablero inválido")
    return clean


@router.get("/board-maps/custom")
def get_custom_board_maps():
    """Return custom background URLs and node coordinate overrides for Mario Party boards."""
    return _load_board_meta()


@router.post("/board-maps/{board_id}/background")
async def upload_board_map_background(board_id: str, file: UploadFile = File(...)):
    """Upload a real board map image to use as background behind the interactive graph."""
    safe_id = _safe_board_id(board_id)
    BOARD_MAPS_DIR.mkdir(parents=True, exist_ok=True)

    ext = Path(file.filename or "").suffix.lower()
    if ext not in {".png", ".jpg", ".jpeg", ".webp"}:
        ext = ".png"

    # Remove old background files for this board_id
    for old in BOARD_MAPS_DIR.glob(f"bg_{safe_id}.*"):
        try:
            old.unlink()
        except Exception:
            pass

    filename = f"bg_{safe_id}{ext}"
    dest = BOARD_MAPS_DIR / filename
    content = await file.read()
    if len(content) > 12 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="La imagen supera el límite de 12MB")
    dest.write_bytes(content)

    meta = _load_board_meta()
    entry = meta.get(safe_id, {})
    entry["background_url"] = f"board-maps/{filename}"
    meta[safe_id] = entry
    _save_board_meta(meta)
    return {"status": "ok", "board_id": safe_id, "background_url": entry["background_url"]}


@router.delete("/board-maps/{board_id}/background")
def delete_board_map_background(board_id: str):
    """Remove custom background image for a board and restore default SVG terrain."""
    safe_id = _safe_board_id(board_id)
    for old in BOARD_MAPS_DIR.glob(f"bg_{safe_id}.*"):
        try:
            old.unlink()
        except Exception:
            pass
    meta = _load_board_meta()
    if safe_id in meta:
        meta[safe_id].pop("background_url", None)
        _save_board_meta(meta)
    return {"status": "ok", "board_id": safe_id}


@router.put("/board-maps/{board_id}/nodes")
def save_board_map_nodes(board_id: str, payload: Dict[str, Any]):
    """Save calibrated node coordinates { node_id: {x, y} } for a board."""
    safe_id = _safe_board_id(board_id)
    nodes = payload.get("nodes") or {}
    if not isinstance(nodes, dict):
        raise HTTPException(status_code=400, detail="Formato de nodos inválido")

    meta = _load_board_meta()
    entry = meta.get(safe_id, {})
    if nodes:
        entry["nodes"] = nodes
    else:
        entry.pop("nodes", None)
    meta[safe_id] = entry
    _save_board_meta(meta)
    return {"status": "ok", "board_id": safe_id, "count": len(nodes)}
