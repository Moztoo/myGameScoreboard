"""
Achievements & Exclusive Arrebatable Titles Engine for Game Scoreboard.

Computes dynamically from existing SQLite tables (no extra tables required):
  - 8 Exclusive Titles (King-of-the-Hill badges held by strictly ONE player at a time,
    with challenger #2 tracking so players can steal them from each other).
  - 19 Permanent Achievements across 5 categories with rarity tiers and progress bars.
"""

import json
from typing import Any, Dict, List, Optional, Tuple

from database import get_match_race_count
from rating_engine import compute_leaderboard_ratings, is_battle_match

RARITY_ORDER = {"legendario": 4, "epico": 3, "raro": 2, "comun": 1}

ACHIEVEMENT_DEFS = [
    # 1. Dominio y Copas
    {"id": "first_blood", "name": "Primera Sangre", "icon": "🥇", "category": "dominio", "rarity": "comun", "description": "Ganar tu primera carrera individual (1º lugar)."},
    {"id": "cup_champion", "name": "Campeón de Copa", "icon": "🏆", "category": "dominio", "rarity": "raro", "description": "Terminar 1º general en una copa competitiva."},
    {"id": "photo_finish", "name": "Final de Infarto", "icon": "⚡", "category": "dominio", "rarity": "epico", "description": "Ganar una copa por 3 puntos o menos de diferencia (o empatar 1º)."},
    {"id": "marathon_king", "name": "Rey del Maratón", "icon": "👑", "category": "dominio", "rarity": "legendario", "description": "Ganar una copa competitiva de 24 carreras o más."},
    {"id": "conqueror_48", "name": "Conquistador de las 48", "icon": "🌟", "category": "dominio", "rarity": "legendario", "description": "Ganar un maratón completo de 48 carreras."},
    # 2. Rachas y Velocidad
    {"id": "unstoppable", "name": "Imparable", "icon": "🔥", "category": "velocidad", "rarity": "raro", "description": "Ganar 3 carreras seguidas (1º lugar) dentro de una misma copa."},
    {"id": "god_mode", "name": "Modo Dios", "icon": "☄️", "category": "velocidad", "rarity": "epico", "description": "Ganar 5 o más carreras seguidas dentro de una misma copa."},
    {"id": "elite_racer", "name": "Velocista Élite", "icon": "🏎️", "category": "velocidad", "rarity": "epico", "description": "Alcanzar ≥ 12.0 Pts/Carrera (PPR) estando clasificado."},
    {"id": "master_rating", "name": "Rating Maestro", "icon": "💎", "category": "velocidad", "rarity": "legendario", "description": "Alcanzar un Leaderboard Rating ≥ 80.0 estando clasificado."},
    # 3. Rivales y Remontadas
    {"id": "phoenix", "name": "Fénix en Pista", "icon": "🦅", "category": "rivales", "rarity": "raro", "description": "Quedar 7º o peor y ganar 1º lugar en la siguiente carrera de la copa."},
    {"id": "giant_slayer", "name": "Matagigantes", "icon": "🗡️", "category": "rivales", "rarity": "epico", "description": "Superar en una copa a un piloto con Rating ≥ 75 (teniendo menor Rating)."},
    {"id": "podium_hunter", "name": "Cazador de Podios", "icon": "🎯", "category": "rivales", "rarity": "comun", "description": "Acumular 5 o más Top 3 en carreras individuales."},
    {"id": "iron_podium", "name": "Podio de Hierro", "icon": "🥉", "category": "rivales", "rarity": "raro", "description": "Acumular 25 o más Top 3 en carreras individuales."},
    # 4. Resistencia y Especialistas
    {"id": "centurion", "name": "Centurión", "icon": "💯", "category": "resistencia", "rarity": "raro", "description": "Superar las 100 carreras competitivas jugadas."},
    {"id": "globetrotter", "name": "Trotamundos", "icon": "🗺️", "category": "resistencia", "rarity": "epico", "description": "Correr en 50 o más pistas distintas."},
    {"id": "loyal_main", "name": "Fiel al Main", "icon": "🎭", "category": "resistencia", "rarity": "comun", "description": "Jugar 5 o más copas usando siempre el mismo personaje."},
    {"id": "track_king", "name": "Rey de la Pista", "icon": "🏰", "category": "resistencia", "rarity": "raro", "description": "Ser el #1 (Rey) en al menos 3 pistas distintas (con ≥ 2 pilotos)."},
    # 5. Momentos Memorables
    {"id": "almost_champ", "name": "Por un Pelito", "icon": "🥈", "category": "momentos", "rarity": "raro", "description": "Quedar 2º lugar en una copa a 5 puntos o menos del 1º."},
    {"id": "blue_shell", "name": "Víctima del Caparazón Azul", "icon": "🐢", "category": "momentos", "rarity": "comun", "description": "Quedar 12º lugar en una carrera y terminar la copa sin rendirse."},
]


def _make_ach(defn: Dict[str, Any], unlocked: bool, progress: float, target: float, count: int = 0, unit: str = "") -> Dict[str, Any]:
    pct = 100 if unlocked else (min(99, int(round((progress / target) * 100))) if target > 0 else 0)
    return {
        "id": defn["id"],
        "name": defn["name"],
        "icon": defn["icon"],
        "category": defn["category"],
        "rarity": defn["rarity"],
        "description": defn["description"],
        "unlocked": bool(unlocked),
        "count": int(count) if count else (1 if unlocked else 0),
        "progress": round(progress, 1) if isinstance(progress, float) and not progress.is_integer() else int(progress),
        "target": round(target, 1) if isinstance(target, float) and not target.is_integer() else int(target),
        "progress_pct": max(0, min(100, pct)),
        "unit": unit,
    }


def compute_players_achievements_and_titles(
    cursor,
    game_id: Optional[str] = None,
    include_practice: bool = False,
) -> Dict[str, Any]:
    """
    Compute all 8 exclusive stealable titles and all 19 achievements per player.

    Returns:
      {
        "exclusive_titles": [ ... global list of active exclusive titles ... ],
        "by_player": {
          player_id: {
            "exclusive_titles": [...],
            "achievements": [...],
            "achievements_summary": {"unlocked_count": int, "total_count": int, "top_badges": [...]}
          }
        }
      }
    """
    cursor.execute("SELECT id, name, nickname, avatar_url, color_hex FROM players")
    players_map = {row["id"]: dict(row) for row in cursor.fetchall()}

    # 1. Fetch matches
    m_query = """
    SELECT
        m.id AS match_id, m.match_type, m.rule_values_json, m.is_practice, m.played_at,
        s.game_id, s.title AS session_title,
        (SELECT COUNT(*) FROM match_races mr WHERE mr.match_id = m.id) AS rec_races
    FROM matches m
    JOIN sessions s ON m.session_id = s.id
    WHERE 1=1
    """
    params: List[Any] = []
    if not include_practice:
        m_query += " AND m.is_practice = 0"
    if game_id:
        m_query += " AND (s.game_id = ? OR s.game_id LIKE ?)"
        params.extend([game_id, f"%{game_id}%"])
    m_query += " ORDER BY m.played_at ASC, m.id ASC"
    cursor.execute(m_query, params)
    match_rows = cursor.fetchall()

    matches_data = []
    for m in match_rows:
        rules = json.loads(m["rule_values_json"] or "{}")
        rc = get_match_race_count(rules, m["match_type"], m["rec_races"])
        cursor.execute(
            "SELECT player_id, score, rank_position, metrics_json FROM match_scores WHERE match_id = ? ORDER BY score DESC, rank_position ASC",
            (m["match_id"],),
        )
        sc_rows = [dict(r) for r in cursor.fetchall()]
        matches_data.append({
            "match_id": m["match_id"],
            "match_type": m["match_type"],
            "race_count": rc,
            "played_at": str(m["played_at"] or ""),
            "session_title": m["session_title"],
            "scores": sc_rows,
        })

    # Compute Leaderboard Ratings (for rating/ppr/qualified & Giant Slayer)
    lb = compute_leaderboard_ratings(matches_data, players_map)
    lb_by_pid = {r["player_id"]: r for r in lb}

    # Per-player accumulators
    p_feats: Dict[int, Dict[str, Any]] = {}
    for pid in players_map:
        p_feats[pid] = {
            "cup_wins": 0,
            "photo_finish_wins": 0,
            "marathon_24_wins": 0,
            "marathon_48_wins": 0,
            "almost_champ_count": 0,
            "giant_slayer_count": 0,
            "characters_used": [],
            "total_races": lb_by_pid.get(pid, {}).get("races_played", 0),
            "matches_played": lb_by_pid.get(pid, {}).get("matches_played", 0),
            # Race-level feats
            "race_wins": 0,
            "race_top3": 0,
            "best_1st_streak": 0,
            "comebacks_7plus": 0,
            "blue_shell_12th": 0,
            "unique_tracks": set(),
            "track_king_count": 0,
        }

    # Evaluate cup-level feats + reigning champion (last competitive race match)
    reigning_champ_pid: Optional[int] = None
    reigning_champ_label = ""

    race_matches = [m for m in matches_data if not is_battle_match(m["match_type"])]
    for m in race_matches:
        sc = m["scores"]
        if not sc:
            continue
        rc = m["race_count"]
        ordered = sorted(sc, key=lambda x: float(x["score"]), reverse=True)
        top_score = float(ordered[0]["score"])
        winners = [int(r["player_id"]) for r in ordered if float(r["score"]) == top_score]

        # Reigning champion updates chronologically
        if winners:
            reigning_champ_pid = winners[0]
            reigning_champ_label = f"{m['session_title']} ({rc}c)"

        second_score = None
        for r in ordered:
            if float(r["score"]) < top_score:
                second_score = float(r["score"])
                break

        for r in ordered:
            pid = int(r["player_id"])
            if pid not in p_feats:
                continue
            sc_val = float(r["score"])
            metrics = json.loads(r.get("metrics_json") or "{}")
            char = (metrics.get("character") or "").strip()
            if char:
                p_feats[pid]["characters_used"].append(char)

            if pid in winners:
                p_feats[pid]["cup_wins"] += 1
                if rc >= 24:
                    p_feats[pid]["marathon_24_wins"] += 1
                if rc >= 48:
                    p_feats[pid]["marathon_48_wins"] += 1
                if len(ordered) >= 2 and (second_score is None or (top_score - second_score) <= 3.0):
                    p_feats[pid]["photo_finish_wins"] += 1
            elif second_score is not None and sc_val == second_score and (top_score - sc_val) <= 5.0:
                p_feats[pid]["almost_champ_count"] += 1

            # Giant Slayer: finished strictly above a player with Rating >= 75 while having lower Rating
            my_rating = lb_by_pid.get(pid, {}).get("rating", 0.0)
            beat_giant = any(
                sc_val > float(other["score"])
                and lb_by_pid.get(int(other["player_id"]), {}).get("rating", 0.0) >= 75.0
                and my_rating < lb_by_pid.get(int(other["player_id"]), {}).get("rating", 0.0)
                for other in ordered
                if int(other["player_id"]) != pid
            )
            if beat_giant:
                p_feats[pid]["giant_slayer_count"] += 1

    # 2. Fetch race-level data (streaks, comebacks, unique tracks, 12th place, track kings)
    r_query = """
    SELECT
        mr.match_id, mr.race_number, mr.track_name,
        mrs.player_id, mrs.position, mrs.points
    FROM match_race_scores mrs
    JOIN match_races mr ON mrs.race_id = mr.id
    JOIN matches m ON mr.match_id = m.id
    JOIN sessions s ON m.session_id = s.id
    WHERE 1=1
    """
    r_params: List[Any] = []
    if not include_practice:
        r_query += " AND m.is_practice = 0"
    if game_id:
        r_query += " AND (s.game_id = ? OR s.game_id LIKE ?)"
        r_params.extend([game_id, f"%{game_id}%"])
    r_query += " ORDER BY mrs.player_id ASC, m.played_at ASC, mr.match_id ASC, mr.race_number ASC"
    cursor.execute(r_query, r_params)
    race_rows = cursor.fetchall()

    # Track dominance map: track_name -> player_id -> {races, pts_sum, pos_sum, wins}
    track_perf: Dict[str, Dict[int, Dict[str, Any]]] = {}

    last_pid = None
    last_mid = None
    last_pos = None
    cur_streak = 0

    for rr in race_rows:
        pid = int(rr["player_id"])
        mid = int(rr["match_id"])
        pos = int(rr["position"])
        pts = float(rr["points"])
        tname = rr["track_name"] or ""

        if pid not in p_feats:
            continue

        pf = p_feats[pid]
        if tname:
            pf["unique_tracks"].add(tname)
            tp = track_perf.setdefault(tname, {}).setdefault(pid, {"races": 0, "pts": 0.0, "pos": 0, "wins": 0})
            tp["races"] += 1
            tp["pts"] += pts
            tp["pos"] += pos
            if pos == 1:
                tp["wins"] += 1

        if pid != last_pid or mid != last_mid:
            cur_streak = 0
            last_pos = None

        if pos == 1:
            pf["race_wins"] += 1
            cur_streak += 1
            if cur_streak > pf["best_1st_streak"]:
                pf["best_1st_streak"] = cur_streak
            if last_pos is not None and last_pos >= 7:
                pf["comebacks_7plus"] += 1
        else:
            cur_streak = 0

        if pos <= 3:
            pf["race_top3"] += 1
        if pos >= 12:
            pf["blue_shell_12th"] += 1

        last_pid = pid
        last_mid = mid
        last_pos = pos

    # Count Track Kings (tracks with >= 2 distinct players)
    for tname, pdict in track_perf.items():
        if len(pdict) < 2:
            continue
        ranked = sorted(
            pdict.items(),
            key=lambda kv: (-(kv[1]["pts"] / kv[1]["races"]), kv[1]["pos"] / kv[1]["races"], -kv[1]["wins"]),
        )
        king_pid = ranked[0][0]
        if king_pid in p_feats:
            p_feats[king_pid]["track_king_count"] += 1

    # Character loyalty calculation (max cups played with a single main, plus whether 100% loyal)
    def _loyalty_info(pid: int) -> Tuple[int, str, bool]:
        chars = p_feats[pid]["characters_used"]
        if not chars:
            return 0, "", False
        counts: Dict[str, int] = {}
        for c in chars:
            counts[c] = counts.get(c, 0) + 1
        top_char, top_cnt = max(counts.items(), key=lambda kv: kv[1])
        is_pure = len(counts) == 1
        return top_cnt, top_char, is_pure

    # 3. Compute the 8 Exclusive Stealable Titles (strictly 1 holder per title)
    def _build_title(
        tid: str,
        name: str,
        icon: str,
        description: str,
        candidates: List[Tuple[int, float, str]],
        min_value: float = 1.0,
    ) -> Optional[Dict[str, Any]]:
        valid = [c for c in candidates if c[1] >= min_value]
        if not valid:
            return None
        # Sort by metric DESC, tie-break by Rating DESC, then races DESC, then player_id ASC
        valid.sort(
            key=lambda c: (
                -c[1],
                -lb_by_pid.get(c[0], {}).get("rating", 0.0),
                -p_feats.get(c[0], {}).get("total_races", 0),
                c[0],
            )
        )
        holder_pid, holder_val, holder_label = valid[0]
        h_info = players_map.get(holder_pid, {})
        challenger = None
        if len(valid) >= 2:
            c_pid, _, c_label = valid[1]
            c_info = players_map.get(c_pid, {})
            challenger = {
                "player_id": c_pid,
                "name": c_info.get("name", ""),
                "nickname": c_info.get("nickname") or c_info.get("name", ""),
                "color_hex": c_info.get("color_hex") or "#3b82f6",
                "value_label": c_label,
            }
        return {
            "id": tid,
            "name": name,
            "icon": icon,
            "description": description,
            "holder_id": holder_pid,
            "holder_name": h_info.get("name", ""),
            "holder_nickname": h_info.get("nickname") or h_info.get("name", ""),
            "holder_avatar_url": h_info.get("avatar_url"),
            "holder_color_hex": h_info.get("color_hex") or "#3b82f6",
            "holder_value_label": holder_label,
            "challenger": challenger,
        }

    qualified_lb = [r for r in lb if r["qualified"]]
    pool_lb = qualified_lb if qualified_lb else lb

    exclusive_titles_raw = [
        _build_title(
            "rating_king",
            "Líder Supremo",
            "👑",
            "#1 del Leaderboard Rating actual",
            [(r["player_id"], r["rating"], f"{r['rating']:.1f} Rating") for r in pool_lb],
            min_value=0.1,
        ),
        _build_title(
            "ppr_king",
            "El Más Rápido",
            "⚡",
            "Mayor promedio de Puntos por Carrera (PPR)",
            [(r["player_id"], r["ppr"], f"{r['ppr']:.2f} PPR") for r in pool_lb],
            min_value=0.1,
        ),
        _build_title(
            "reigning_champ",
            "Campeón Vigente",
            "🥊",
            "Ganador de la última copa competitiva",
            [(reigning_champ_pid, 1.0, reigning_champ_label)] if reigning_champ_pid is not None else [],
            min_value=1.0,
        ),
        _build_title(
            "streak_holder",
            "Racha Legendaria",
            "🔥",
            "Racha más larga de 1º lugares seguidos",
            [(pid, float(pf["best_1st_streak"]), f"{pf['best_1st_streak']} seguidas") for pid, pf in p_feats.items()],
            min_value=2.0,
        ),
        _build_title(
            "comeback_king",
            "Rey de la Remontada",
            "🦅",
            "Más remontadas de 7º+ a 1º en la siguiente carrera",
            [(pid, float(pf["comebacks_7plus"]), f"{pf['comebacks_7plus']} remontadas") for pid, pf in p_feats.items()],
            min_value=1.0,
        ),
        _build_title(
            "track_emperor",
            "Conquistador de Pistas",
            "🏰",
            "Rey de la Pista en más pistas distintas",
            [(pid, float(pf["track_king_count"]), f"{pf['track_king_count']} pistas") for pid, pf in p_feats.items()],
            min_value=1.0,
        ),
        _build_title(
            "ironman",
            "Incombustible",
            "🛡️",
            "Más carreras competitivas acumuladas",
            [(pid, float(pf["total_races"]), f"{pf['total_races']} carreras") for pid, pf in p_feats.items()],
            min_value=1.0,
        ),
        _build_title(
            "loyal_main",
            "El Más Fiel",
            "🎭",
            "Más copas usando el mismo personaje",
            [
                (pid, float(_loyalty_info(pid)[0]), f"{_loyalty_info(pid)[0]} copas ({_loyalty_info(pid)[1]})")
                for pid in p_feats
                if _loyalty_info(pid)[0] >= 2
            ],
            min_value=2.0,
        ),
    ]
    exclusive_titles = [t for t in exclusive_titles_raw if t is not None]

    titles_by_pid: Dict[int, List[Dict[str, Any]]] = {pid: [] for pid in players_map}
    for t in exclusive_titles:
        titles_by_pid.setdefault(t["holder_id"], []).append(t)

    # 4. Evaluate the 19 Achievements for each player
    defs_by_id = {d["id"]: d for d in ACHIEVEMENT_DEFS}
    by_player: Dict[int, Dict[str, Any]] = {}

    for pid in players_map:
        pf = p_feats[pid]
        lb_row = lb_by_pid.get(pid, {})
        is_qual = bool(lb_row.get("qualified", False))
        ppr = float(lb_row.get("ppr", 0.0))
        rating = float(lb_row.get("rating", 0.0))
        loyal_cnt, _, loyal_pure = _loyalty_info(pid)
        uniq_tracks = len(pf["unique_tracks"])

        ach_list = [
            _make_ach(defs_by_id["first_blood"], pf["race_wins"] >= 1, pf["race_wins"], 1, pf["race_wins"], "1º"),
            _make_ach(defs_by_id["cup_champion"], pf["cup_wins"] >= 1, pf["cup_wins"], 1, pf["cup_wins"], "copas"),
            _make_ach(defs_by_id["photo_finish"], pf["photo_finish_wins"] >= 1, pf["photo_finish_wins"], 1, pf["photo_finish_wins"]),
            _make_ach(defs_by_id["marathon_king"], pf["marathon_24_wins"] >= 1, pf["marathon_24_wins"], 1, pf["marathon_24_wins"]),
            _make_ach(defs_by_id["conqueror_48"], pf["marathon_48_wins"] >= 1, pf["marathon_48_wins"], 1, pf["marathon_48_wins"]),
            _make_ach(defs_by_id["unstoppable"], pf["best_1st_streak"] >= 3, pf["best_1st_streak"], 3, pf["best_1st_streak"], "seg."),
            _make_ach(defs_by_id["god_mode"], pf["best_1st_streak"] >= 5, pf["best_1st_streak"], 5, pf["best_1st_streak"], "seg."),
            _make_ach(defs_by_id["elite_racer"], is_qual and ppr >= 12.0, ppr if is_qual else min(ppr, 11.9), 12.0, 1 if (is_qual and ppr >= 12.0) else 0, "PPR"),
            _make_ach(defs_by_id["master_rating"], is_qual and rating >= 80.0, rating if is_qual else min(rating, 79.9), 80.0, 1 if (is_qual and rating >= 80.0) else 0, "Rating"),
            _make_ach(defs_by_id["phoenix"], pf["comebacks_7plus"] >= 1, pf["comebacks_7plus"], 1, pf["comebacks_7plus"]),
            _make_ach(defs_by_id["giant_slayer"], pf["giant_slayer_count"] >= 1, pf["giant_slayer_count"], 1, pf["giant_slayer_count"]),
            _make_ach(defs_by_id["podium_hunter"], pf["race_top3"] >= 5, pf["race_top3"], 5, pf["race_top3"], "Top3"),
            _make_ach(defs_by_id["iron_podium"], pf["race_top3"] >= 25, pf["race_top3"], 25, pf["race_top3"], "Top3"),
            _make_ach(defs_by_id["centurion"], pf["total_races"] >= 100, pf["total_races"], 100, pf["total_races"], "carr."),
            _make_ach(defs_by_id["globetrotter"], uniq_tracks >= 50, uniq_tracks, 50, uniq_tracks, "pistas"),
            _make_ach(defs_by_id["loyal_main"], loyal_pure and loyal_cnt >= 5, loyal_cnt if loyal_pure else 0, 5, loyal_cnt if (loyal_pure and loyal_cnt >= 5) else 0, "copas"),
            _make_ach(defs_by_id["track_king"], pf["track_king_count"] >= 3, pf["track_king_count"], 3, pf["track_king_count"], "pistas"),
            _make_ach(defs_by_id["almost_champ"], pf["almost_champ_count"] >= 1, pf["almost_champ_count"], 1, pf["almost_champ_count"]),
            _make_ach(defs_by_id["blue_shell"], pf["blue_shell_12th"] >= 1, pf["blue_shell_12th"], 1, pf["blue_shell_12th"]),
        ]

        # Sort: unlocked first (legendario -> comun), then locked by progress_pct DESC
        ach_list.sort(
            key=lambda a: (
                not a["unlocked"],
                -RARITY_ORDER.get(a["rarity"], 0) if a["unlocked"] else -a["progress_pct"],
                a["name"],
            )
        )

        unlocked = [a for a in ach_list if a["unlocked"]]
        top_badges = [
            {"id": a["id"], "name": a["name"], "icon": a["icon"], "rarity": a["rarity"], "description": a["description"]}
            for a in unlocked[:4]
        ]

        by_player[pid] = {
            "exclusive_titles": titles_by_pid.get(pid, []),
            "achievements": ach_list,
            "achievements_summary": {
                "unlocked_count": len(unlocked),
                "total_count": len(ach_list),
                "top_badges": top_badges,
            },
        }

    return {
        "exclusive_titles": exclusive_titles,
        "by_player": by_player,
    }
