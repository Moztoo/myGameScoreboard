import json
from datetime import datetime
from fastapi import APIRouter, HTTPException
from typing import List, Dict, Any, Optional
from database import get_db_connection, get_match_race_count, get_match_turn_count
from rating_engine import (
    compute_leaderboard_ratings,
    compute_board_leaderboard,
    compute_rating_timeline,
    compute_player_h2h,
)
from achievements_engine import compute_players_achievements_and_titles

router = APIRouter(prefix="/api/stats", tags=["stats"])


def _fetch_matches_for_rating(
    cursor,
    game_id: Optional[str] = None,
    include_practice: bool = False,
    month: Optional[str] = None,
):
    """Fetch players_map and chronological matches with scores for rating calculations."""
    cursor.execute("SELECT id, name, nickname, avatar_url, color_hex FROM players")
    players_map = {row["id"]: dict(row) for row in cursor.fetchall()}

    query = """
    SELECT
        m.id AS match_id,
        m.session_id,
        m.match_number,
        m.match_type,
        m.rule_values_json,
        m.is_practice,
        m.played_at,
        s.title AS session_title,
        s.started_at AS session_date,
        s.game_id,
        g.name AS game_name,
        g.game_mode,
        (SELECT COUNT(*) FROM match_races mr WHERE mr.match_id = m.id) AS rec_races,
        (SELECT COUNT(*) FROM match_turns mt WHERE mt.match_id = m.id) AS rec_turns
    FROM matches m
    JOIN sessions s ON m.session_id = s.id
    JOIN games g ON s.game_id = g.id
    WHERE 1=1
    """
    params = []
    if not include_practice:
        query += " AND m.is_practice = 0"
    if game_id:
        query += " AND (s.game_id = ? OR s.game_id LIKE ?)"
        params.extend([game_id, f"%{game_id}%"])
    if month:
        query += " AND strftime('%Y-%m', m.played_at) = ?"
        params.append(month)

    query += " ORDER BY m.played_at ASC, m.id ASC"
    cursor.execute(query, params)
    match_rows = cursor.fetchall()

    matches_data = []
    for m in match_rows:
        m_id = m["match_id"]
        rules = json.loads(m["rule_values_json"] or "{}")
        race_count = get_match_race_count(rules, m["match_type"], m["rec_races"])
        turn_count = get_match_turn_count(rules, m["rec_turns"]) if (m["game_mode"] == "board_turn" or (m["rec_turns"] or 0) > 0) else 0

        cursor.execute("""
        SELECT ms.player_id, ms.score, ms.rank_position, ms.metrics_json
        FROM match_scores ms
        WHERE ms.match_id = ?
        ORDER BY ms.score DESC, ms.rank_position ASC
        """, (m_id,))
        score_rows = [dict(r) for r in cursor.fetchall()]

        matches_data.append({
            "match_id": m_id,
            "session_id": m["session_id"],
            "session_title": m["session_title"],
            "session_date": str(m["session_date"] or ""),
            "game_id": m["game_id"],
            "game_name": m["game_name"],
            "game_mode": m["game_mode"] or "standard",
            "match_number": m["match_number"],
            "match_type": m["match_type"],
            "rule_values": rules,
            "race_count": race_count,
            "turn_count": turn_count,
            "is_practice": bool(m["is_practice"]),
            "played_at": str(m["played_at"] or ""),
            "scores": score_rows,
        })

    return players_map, matches_data


@router.get("/overview")
def get_overview():
    conn = get_db_connection()
    cursor = conn.cursor()

    cursor.execute("SELECT COUNT(*) AS cnt FROM games WHERE is_active = 1")
    total_games = cursor.fetchone()["cnt"]

    cursor.execute("SELECT COUNT(*) AS cnt FROM players")
    total_players = cursor.fetchone()["cnt"]

    cursor.execute("SELECT COUNT(*) AS cnt FROM sessions WHERE status = 'active'")
    active_sessions = cursor.fetchone()["cnt"]

    cursor.execute("SELECT COUNT(*) AS cnt FROM matches")
    total_matches = cursor.fetchone()["cnt"]

    cursor.execute("SELECT COUNT(*) AS cnt FROM matches WHERE is_practice = 0")
    competitive_matches = cursor.fetchone()["cnt"]

    # Calculate total and monthly races
    cursor.execute("SELECT rule_values_json, match_type FROM matches WHERE is_practice = 0")
    all_comp_matches = cursor.fetchall()
    total_races = sum(get_match_race_count(r["rule_values_json"], r["match_type"]) for r in all_comp_matches)

    current_month_str = datetime.now().strftime("%Y-%m")
    cursor.execute("""
    SELECT rule_values_json, match_type 
    FROM matches 
    WHERE is_practice = 0 AND strftime('%Y-%m', played_at) = ?
    """, (current_month_str,))
    month_matches = cursor.fetchall()
    monthly_races = sum(get_match_race_count(r["rule_values_json"], r["match_type"]) for r in month_matches)

    # Most played game
    cursor.execute("""
    SELECT g.name, COUNT(m.id) AS match_count
    FROM matches m
    JOIN sessions s ON m.session_id = s.id
    JOIN games g ON s.game_id = g.id
    GROUP BY g.id
    ORDER BY match_count DESC
    LIMIT 1
    """)
    top_game_row = cursor.fetchone()
    top_game = top_game_row["name"] if top_game_row else "Ninguno"

    conn.close()
    return {
        "total_games": total_games,
        "total_players": total_players,
        "active_sessions": active_sessions,
        "total_matches": total_matches,
        "competitive_matches": competitive_matches,
        "practice_matches": total_matches - competitive_matches,
        "total_races": total_races,
        "monthly_races": monthly_races,
        "top_game": top_game
    }


@router.get("/leaderboard")
def get_leaderboard(game_id: Optional[str] = None, include_practice: bool = False, month: Optional[str] = None):
    conn = get_db_connection()
    cursor = conn.cursor()

    game_mode = None
    if game_id:
        cursor.execute("SELECT game_mode FROM games WHERE id = ?", (game_id,))
        grow = cursor.fetchone()
        if grow:
            game_mode = grow["game_mode"] or "standard"

    players_map, matches_data = _fetch_matches_for_rating(
        cursor, game_id=game_id, include_practice=include_practice, month=month
    )
    conn.close()

    current_month_str = datetime.now().strftime("%Y-%m")
    if game_mode == "board_turn":
        return compute_board_leaderboard(matches_data, players_map, current_month_str=current_month_str)
    return compute_leaderboard_ratings(matches_data, players_map, current_month_str=current_month_str)


@router.get("/board-analytics")
def get_board_analytics(game_id: Optional[str] = None, include_practice: bool = False):
    """Return Mario Party / board-turn analytics: per-board records, space distribution, dice luck, items & minigames."""
    conn = get_db_connection()
    cursor = conn.cursor()

    # 1. Per-board performance from matches + match_scores
    b_query = """
    SELECT
        m.id AS match_id,
        m.rule_values_json,
        m.played_at,
        ms.player_id,
        ms.score,
        ms.rank_position,
        ms.metrics_json,
        p.name AS player_name,
        p.nickname AS player_nickname,
        p.color_hex
    FROM match_scores ms
    JOIN matches m ON ms.match_id = m.id
    JOIN sessions s ON m.session_id = s.id
    JOIN games g ON s.game_id = g.id
    JOIN players p ON ms.player_id = p.id
    WHERE (g.game_mode = 'board_turn' OR s.game_id LIKE '%mario_party%')
    """
    b_params: List[Any] = []
    if not include_practice:
        b_query += " AND m.is_practice = 0"
    if game_id:
        b_query += " AND s.game_id = ?"
        b_params.append(game_id)

    cursor.execute(b_query, b_params)
    boards_map: Dict[str, Any] = {}
    seen_match_rules: Dict[int, Dict[str, Any]] = {}
    players_meta: Dict[int, Dict[str, Any]] = {}
    for row in cursor.fetchall():
        rules = json.loads(row["rule_values_json"] or "{}")
        if row["match_id"] not in seen_match_rules:
            seen_match_rules[row["match_id"]] = rules
        metrics = json.loads(row["metrics_json"] or "{}")
        board_name = rules.get("tablero") or "Tablero General"
        if board_name not in boards_map:
            boards_map[board_name] = {
                "board_name": board_name,
                "match_ids": set(),
                "players": {},
            }
        b_entry = boards_map[board_name]
        b_entry["match_ids"].add(row["match_id"])

        pid = row["player_id"]
        if pid not in players_meta:
            players_meta[pid] = {
                "player_id": pid,
                "nickname": row["player_nickname"] or row["player_name"],
                "color_hex": row["color_hex"] or "#6366f1",
            }
        if pid not in b_entry["players"]:
            b_entry["players"][pid] = {
                "player_id": pid,
                "name": row["player_name"],
                "nickname": row["player_nickname"] or row["player_name"],
                "color_hex": row["color_hex"] or "#6366f1",
                "matches": 0,
                "wins": 0,
                "stars": 0,
                "coins": 0,
            }
        ps = b_entry["players"][pid]
        ps["matches"] += 1
        ps["stars"] += int(metrics.get("stars", round(float(row["score"] or 0))) or 0)
        ps["coins"] += int(metrics.get("coins", 0) or 0)
        if int(row["rank_position"]) == 1:
            ps["wins"] += 1

    board_stats = []
    for b_name, b_data in boards_map.items():
        plist = []
        for ps in b_data["players"].values():
            mp = max(1, ps["matches"])
            plist.append({
                **ps,
                "win_rate": round(ps["wins"] / mp * 100.0, 1),
                "avg_stars": round(ps["stars"] / mp, 2),
                "avg_coins": round(ps["coins"] / mp, 1),
            })
        plist.sort(key=lambda x: (-x["wins"], -x["avg_stars"], -x["avg_coins"]))
        board_stats.append({
            "board_name": b_name,
            "times_played": len(b_data["match_ids"]),
            "leader": plist[0] if plist else None,
            "players": plist,
        })
    board_stats.sort(key=lambda x: (-x["times_played"], x["board_name"]))

    # 2. Turn-by-turn event analytics (spaces, dice rolls, items, stars, minigames)
    ev_query = """
    SELECT
        mte.*,
        p.name AS player_name,
        p.nickname AS player_nickname,
        p.color_hex
    FROM match_turn_events mte
    JOIN matches m ON mte.match_id = m.id
    JOIN sessions s ON m.session_id = s.id
    JOIN games g ON s.game_id = g.id
    JOIN players p ON mte.player_id = p.id
    WHERE (g.game_mode = 'board_turn' OR s.game_id LIKE '%mario_party%')
    """
    ev_params: List[Any] = []
    if not include_practice:
        ev_query += " AND m.is_practice = 0"
    if game_id:
        ev_query += " AND s.game_id = ?"
        ev_params.append(game_id)

    cursor.execute(ev_query, ev_params)
    space_counts: Dict[str, int] = {}
    items_used_counts: Dict[str, int] = {}
    player_turns: Dict[int, Dict[str, Any]] = {}
    total_events = 0

    for ev in cursor.fetchall():
        total_events += 1
        sp = ev["space_type"] or "blue"
        space_counts[sp] = space_counts.get(sp, 0) + 1

        i_used = (ev["item_used"] or "").strip()
        if i_used:
            items_used_counts[i_used] = items_used_counts.get(i_used, 0) + 1

        pid = ev["player_id"]
        if pid not in player_turns:
            player_turns[pid] = {
                "player_id": pid,
                "name": ev["player_name"],
                "nickname": ev["player_nickname"] or ev["player_name"],
                "color_hex": ev["color_hex"] or "#6366f1",
                "turns": 0,
                "dice_sum": 0,
                "dice_rolls": 0,
                "max_roll": 0,
                "blue_spaces": 0,
                "red_spaces": 0,
                "lucky_spaces": 0,
                "bowser_spaces": 0,
                "items_used": 0,
                "items_gained": 0,
                "items_lost": 0,
                "stars_bought": 0,
                "stars_stolen": 0,
                "stars_lost": 0,
                "minigames_won": 0,
                "hidden_blocks": 0,
                "jamboree_buddies": 0,
            }
        pt = player_turns[pid]
        pt["turns"] += 1
        roll = int(ev["dice_roll"] or 0)
        if roll > 0:
            pt["dice_sum"] += roll
            pt["dice_rolls"] += 1
            if roll > pt["max_roll"]:
                pt["max_roll"] = roll
        if sp == "blue":
            pt["blue_spaces"] += 1
        elif sp == "red":
            pt["red_spaces"] += 1
        elif sp == "lucky":
            pt["lucky_spaces"] += 1
        elif sp == "bowser":
            pt["bowser_spaces"] += 1
        if i_used:
            pt["items_used"] += 1
        if (ev["item_gained"] or "").strip():
            pt["items_gained"] += 1
        if (ev["item_lost"] or "").strip():
            pt["items_lost"] += 1
        if ev["bought_star"]:
            pt["stars_bought"] += 1
        if ev["stole_star"]:
            pt["stars_stolen"] += 1
        if ev["lost_star"]:
            pt["stars_lost"] += 1
        if ev["minigame_won"]:
            pt["minigames_won"] += 1
        if ev["hidden_block"]:
            pt["hidden_blocks"] += 1
        if ev["jamboree_buddy"]:
            pt["jamboree_buddies"] += 1

    player_turn_stats = []
    for pt in player_turns.values():
        avg_roll = round(pt["dice_sum"] / pt["dice_rolls"], 2) if pt["dice_rolls"] > 0 else 0.0
        player_turn_stats.append({**pt, "avg_dice": avg_roll})
    player_turn_stats.sort(key=lambda x: (-x["avg_dice"], -x["stars_bought"]))

    space_distribution = [
        {
            "space_type": sp,
            "count": cnt,
            "pct": round(cnt / total_events * 100.0, 1) if total_events > 0 else 0.0,
        }
        for sp, cnt in sorted(space_counts.items(), key=lambda x: -x[1])
    ]

    top_items_used = [
        {"item": item, "count": cnt}
        for item, cnt in sorted(items_used_counts.items(), key=lambda x: -x[1])[:10]
    ]

    # 3. Top minigames played
    mg_query = """
    SELECT mt.minigame_name, COUNT(*) AS cnt
    FROM match_turns mt
    JOIN matches m ON mt.match_id = m.id
    JOIN sessions s ON m.session_id = s.id
    JOIN games g ON s.game_id = g.id
    WHERE (g.game_mode = 'board_turn' OR s.game_id LIKE '%mario_party%')
      AND mt.minigame_name IS NOT NULL AND TRIM(mt.minigame_name) != ''
    """
    mg_params: List[Any] = []
    if not include_practice:
        mg_query += " AND m.is_practice = 0"
    if game_id:
        mg_query += " AND s.game_id = ?"
        mg_params.append(game_id)
    mg_query += " GROUP BY mt.minigame_name ORDER BY cnt DESC, mt.minigame_name ASC LIMIT 10"
    cursor.execute(mg_query, mg_params)
    top_minigames = [{"name": r["minigame_name"], "count": r["cnt"]} for r in cursor.fetchall()]

    # 4. Aggregate manual/highlight board events (steals, Bowser, Chance Time, losses)
    chaos_by_player: Dict[int, Dict[str, Any]] = {}
    steal_pairs_map: Dict[tuple, Dict[str, Any]] = {}
    total_board_events = 0

    def _ensure_chaos_player(pid_val: Optional[int]) -> Optional[Dict[str, Any]]:
        if pid_val is None:
            return None
        if pid_val not in chaos_by_player:
            pmeta = players_meta.get(pid_val, {})
            chaos_by_player[pid_val] = {
                "player_id": pid_val,
                "nickname": pmeta.get("nickname", f"Jugador #{pid_val}"),
                "color_hex": pmeta.get("color_hex", "#6366f1"),
                "stars_stolen": 0,
                "stars_stolen_from": 0,
                "coins_stolen": 0,
                "stars_lost_bowser": 0,
                "stars_lost_chance": 0,
                "stars_lost_other": 0,
                "total_stars_lost": 0,
            }
        return chaos_by_player[pid_val]

    for rules in seen_match_rules.values():
        for bev in (rules.get("board_events") or []):
            if not isinstance(bev, dict):
                continue
            etype = (bev.get("event_type") or "").strip()
            pid = bev.get("player_id")
            tid = bev.get("target_player_id")
            stars_cnt = max(0, int(bev.get("stars") or 0))
            coins_cnt = max(0, int(bev.get("coins") or 0))
            if not etype or pid is None:
                continue
            total_board_events += 1
            actor = _ensure_chaos_player(pid)
            target = _ensure_chaos_player(tid)

            if etype == "steal_star":
                amt = stars_cnt if stars_cnt > 0 else 1
                if actor:
                    actor["stars_stolen"] += amt
                if target:
                    target["stars_stolen_from"] += amt
                if tid is not None:
                    pair_key = (pid, tid)
                    if pair_key not in steal_pairs_map:
                        steal_pairs_map[pair_key] = {
                            "thief_id": pid,
                            "thief_name": actor["nickname"] if actor else f"#{pid}",
                            "thief_color": actor["color_hex"] if actor else "#6366f1",
                            "victim_id": tid,
                            "victim_name": target["nickname"] if target else f"#{tid}",
                            "victim_color": target["color_hex"] if target else "#6366f1",
                            "stars": 0,
                            "coins": 0,
                        }
                    steal_pairs_map[pair_key]["stars"] += amt
            elif etype == "steal_coins":
                amt_c = coins_cnt if coins_cnt > 0 else 10
                if actor:
                    actor["coins_stolen"] += amt_c
                if tid is not None:
                    pair_key = (pid, tid)
                    if pair_key not in steal_pairs_map:
                        steal_pairs_map[pair_key] = {
                            "thief_id": pid,
                            "thief_name": actor["nickname"] if actor else f"#{pid}",
                            "thief_color": actor["color_hex"] if actor else "#6366f1",
                            "victim_id": tid,
                            "victim_name": target["nickname"] if target else f"#{tid}",
                            "victim_color": target["color_hex"] if target else "#6366f1",
                            "stars": 0,
                            "coins": 0,
                        }
                    steal_pairs_map[pair_key]["coins"] += amt_c
            elif etype == "bowser":
                if actor:
                    actor["stars_lost_bowser"] += stars_cnt
                    actor["total_stars_lost"] += stars_cnt
            elif etype == "chance_time":
                if actor:
                    actor["stars_lost_chance"] += stars_cnt
                    actor["total_stars_lost"] += stars_cnt
            elif etype in ("loss_star", "other"):
                if actor:
                    actor["stars_lost_other"] += stars_cnt
                    actor["total_stars_lost"] += stars_cnt

    steal_pairs = sorted(steal_pairs_map.values(), key=lambda x: (-x["stars"], -x["coins"]))
    player_chaos_stats = sorted(
        chaos_by_player.values(),
        key=lambda x: (-x["stars_stolen"], -x["total_stars_lost"], -x["stars_stolen_from"]),
    )

    conn.close()
    return {
        "boards": board_stats,
        "space_distribution": space_distribution,
        "player_turn_stats": player_turn_stats,
        "top_items_used": top_items_used,
        "top_minigames": top_minigames,
        "total_turn_events": total_events,
        "board_events_summary": {
            "total_events": total_board_events,
            "steal_pairs": steal_pairs,
            "player_chaos_stats": player_chaos_stats,
        },
    }


@router.get("/recent_matches")
def get_recent_matches(limit: int = 10, game_id: Optional[str] = None):
    conn = get_db_connection()
    cursor = conn.cursor()

    query = """
    SELECT 
        m.id, m.match_number, m.match_type, m.rule_values_json, m.is_practice, m.played_at,
        s.id AS session_id, s.title AS session_title, s.game_id,
        g.name AS game_name, g.icon AS game_icon, g.game_mode,
        (SELECT COUNT(*) FROM match_races mr WHERE mr.match_id = m.id) AS rec_races,
        (SELECT COUNT(*) FROM match_turns mt WHERE mt.match_id = m.id) AS rec_turns
    FROM matches m
    JOIN sessions s ON m.session_id = s.id
    JOIN games g ON s.game_id = g.id
    WHERE 1=1
    """
    params: List[Any] = []
    if game_id:
        query += " AND s.game_id = ?"
        params.append(game_id)
    query += " ORDER BY m.played_at DESC, m.id DESC LIMIT ?"
    params.append(limit)
    cursor.execute(query, params)
    matches = cursor.fetchall()

    result = []
    for m in matches:
        match_id = m["id"]
        race_count = get_match_race_count(m["rule_values_json"], m["match_type"], m["rec_races"])
        turn_count = get_match_turn_count(m["rule_values_json"], m["rec_turns"]) if (m["game_mode"] == "board_turn" or (m["rec_turns"] or 0) > 0) else 0
        cursor.execute("""
        SELECT ms.score, ms.rank_position, ms.metrics_json, p.name, p.nickname, p.avatar_url, p.color_hex
        FROM match_scores ms
        JOIN players p ON ms.player_id = p.id
        WHERE ms.match_id = ?
        ORDER BY ms.rank_position ASC, ms.score DESC
        """, (match_id,))
        scores = []
        for s in cursor.fetchall():
            sd = dict(s)
            sd["metrics"] = json.loads(sd.pop("metrics_json", None) or "{}")
            scores.append(sd)

        result.append({
            "id": m["id"],
            "session_id": m["session_id"],
            "session_title": m["session_title"],
            "game_id": m["game_id"],
            "game_name": m["game_name"],
            "game_icon": m["game_icon"],
            "game_mode": m["game_mode"] or "standard",
            "match_number": m["match_number"],
            "match_type": m["match_type"],
            "race_count": race_count,
            "turn_count": turn_count,
            "recorded_races_count": m["rec_races"] or 0,
            "recorded_turns_count": m["rec_turns"] or 0,
            "has_races": (m["rec_races"] or 0) > 0,
            "has_turns": (m["rec_turns"] or 0) > 0,
            "is_practice": bool(m["is_practice"]),
            "played_at": str(m["played_at"]),
            "scores": scores
        })

    conn.close()
    return result


@router.get("/timeline")
def get_timeline(game_id: Optional[str] = None, include_practice: bool = False, month: Optional[str] = None):
    """
    Get chronological score evolution across matches & sessions, plus meta records and character stats.
    """
    conn = get_db_connection()
    cursor = conn.cursor()

    query = """
    SELECT 
        m.id AS match_id,
        m.session_id,
        m.match_number,
        m.match_type,
        m.rule_values_json,
        m.is_practice,
        m.played_at,
        s.title AS session_title,
        s.started_at AS session_date,
        s.game_id,
        g.name AS game_name,
        g.icon AS game_icon
    FROM matches m
    JOIN sessions s ON m.session_id = s.id
    JOIN games g ON s.game_id = g.id
    WHERE 1=1
    """
    params = []
    if not include_practice:
        query += " AND m.is_practice = 0"
    if game_id:
        query += " AND (s.game_id = ? OR s.game_id LIKE ?)"
        params.extend([game_id, f"%{game_id}%"])
    if month:
        query += " AND strftime('%Y-%m', m.played_at) = ?"
        params.append(month)

    query += " ORDER BY m.played_at ASC, m.id ASC"
    cursor.execute(query, params)
    matches_rows = cursor.fetchall()

    # Players map
    cursor.execute("SELECT id, name, nickname, avatar_url, color_hex FROM players")
    players_map = {row["id"]: dict(row) for row in cursor.fetchall()}

    timeline_points = []
    player_cum_scores = {p_id: 0.0 for p_id in players_map}
    player_cum_races = {p_id: 0 for p_id in players_map}
    character_counter = {}
    record_score = {"player_name": None, "player_nickname": None, "score": 0.0, "match_title": None, "date": None, "character": None}
    total_races_timeline = 0

    for idx, m in enumerate(matches_rows, start=1):
        m_id = m["match_id"]
        match_races = get_match_race_count(m["rule_values_json"], m["match_type"])
        total_races_timeline += match_races

        cursor.execute("""
        SELECT ms.*, p.name AS player_name, p.nickname AS player_nickname, p.color_hex
        FROM match_scores ms
        JOIN players p ON ms.player_id = p.id
        WHERE ms.match_id = ?
        ORDER BY ms.rank_position ASC, ms.score DESC
        """, (m_id,))
        scores_rows = cursor.fetchall()

        scores_by_player = {}
        for sc in scores_rows:
            p_id = sc["player_id"]
            sc_val = sc["score"]
            rank_val = sc["rank_position"]
            metrics = json.loads(sc["metrics_json"] or "{}")
            char_name = metrics.get("character")
            kart_name = metrics.get("kart")

            player_cum_scores[p_id] = round(player_cum_scores[p_id] + sc_val, 1)
            player_cum_races[p_id] = player_cum_races.get(p_id, 0) + match_races

            scores_by_player[str(p_id)] = {
                "score": sc_val,
                "cumulative_score": player_cum_scores[p_id],
                "races_played": player_cum_races[p_id],
                "rank": rank_val,
                "character": char_name,
                "kart": kart_name
            }

            # Track records
            if sc_val > record_score["score"]:
                record_score = {
                    "player_name": sc["player_name"],
                    "player_nickname": sc["player_nickname"],
                    "score": sc_val,
                    "match_title": f"{m['session_title']} - P#{m['match_number']}",
                    "date": str(m["played_at"])[:10] if m["played_at"] else "",
                    "character": char_name
                }

            # Track character meta
            if char_name:
                if char_name not in character_counter:
                    character_counter[char_name] = {"character": char_name, "picks": 0, "wins": 0, "total_score": 0.0}
                character_counter[char_name]["picks"] += 1
                character_counter[char_name]["total_score"] += sc_val
                if rank_val == 1:
                    character_counter[char_name]["wins"] += 1

        date_str = str(m["played_at"])[:10] if m["played_at"] else str(m["session_date"])[:10]
        timeline_points.append({
            "match_id": m_id,
            "match_number": m["match_number"],
            "match_type": m["match_type"],
            "session_id": m["session_id"],
            "session_title": m["session_title"],
            "game_id": m["game_id"],
            "game_name": m["game_name"],
            "date": date_str,
            "label": f"P{idx} ({match_races}c)",
            "race_count": match_races,
            "scores": scores_by_player,
            "_raw_scores": [
                {
                    "player_id": sc["player_id"],
                    "score": sc["score"],
                    "rank_position": sc["rank_position"],
                }
                for sc in scores_rows
            ],
        })

    # Compute chronological Leaderboard Rating trajectory across timeline matches
    rating_inputs = [
        {
            "match_id": tp["match_id"],
            "match_type": tp["match_type"],
            "race_count": tp["race_count"],
            "played_at": tp["date"],
            "scores": tp["_raw_scores"],
        }
        for tp in timeline_points
    ]
    rating_snapshots = compute_rating_timeline(rating_inputs, players_map)
    for tp, snap in zip(timeline_points, rating_snapshots):
        tp["ratings"] = {str(pid): info for pid, info in snap.items()}
        tp.pop("_raw_scores", None)

    # Character stats list
    char_stats = []
    for c_name, c_data in character_counter.items():
        win_rate = round(c_data["wins"] / c_data["picks"] * 100, 1) if c_data["picks"] > 0 else 0.0
        avg_score = round(c_data["total_score"] / c_data["picks"], 1) if c_data["picks"] > 0 else 0.0
        char_stats.append({
            "character": c_name,
            "picks": c_data["picks"],
            "wins": c_data["wins"],
            "win_rate": win_rate,
            "avg_score": avg_score
        })
    char_stats.sort(key=lambda x: (x["wins"], x["picks"], x["avg_score"]), reverse=True)

    conn.close()

    return {
        "timeline": timeline_points,
        "players": players_map,
        "record_score": record_score if record_score["score"] > 0 else None,
        "character_stats": char_stats,
        "total_matches": len(timeline_points),
        "total_races": total_races_timeline,
        "player_races": player_cum_races
    }


@router.get("/tracks")
def get_tracks_and_classes_stats(game_id: Optional[str] = None, include_practice: bool = False):
    """Return performance analytics per track/cup and per class (150cc, 200cc, Espejo, etc.)."""
    conn = get_db_connection()
    cursor = conn.cursor()

    # 1. Track-level stats from match_races + match_race_scores
    track_query = """
    SELECT
        mr.id AS race_id,
        mr.match_id,
        mr.race_number,
        mr.cup_name,
        mr.track_name,
        mr.class_mode,
        m.rule_values_json,
        m.played_at,
        s.title AS session_title,
        mrs.player_id,
        mrs.position,
        mrs.points,
        p.name AS player_name,
        p.nickname AS player_nickname,
        p.avatar_url,
        p.color_hex
    FROM match_race_scores mrs
    JOIN match_races mr ON mrs.race_id = mr.id
    JOIN matches m ON mr.match_id = m.id
    JOIN sessions s ON m.session_id = s.id
    JOIN players p ON mrs.player_id = p.id
    WHERE 1=1
    """
    t_params = []
    if not include_practice:
        track_query += " AND m.is_practice = 0"
    if game_id:
        track_query += " AND s.game_id = ?"
        t_params.append(game_id)
    track_query += " ORDER BY m.played_at DESC, mr.id DESC, mrs.position ASC"

    cursor.execute(track_query, t_params)
    race_score_rows = cursor.fetchall()

    tracks_map: Dict[str, Any] = {}
    for row in race_score_rows:
        t_name = row["track_name"] or "Pista Desconocida"
        if t_name not in tracks_map:
            tracks_map[t_name] = {
                "track_name": t_name,
                "cup_name": row["cup_name"] or "",
                "race_ids": set(),
                "races_by_id": {},
                "players": {}
            }
        t_entry = tracks_map[t_name]
        if row["cup_name"] and not t_entry["cup_name"]:
            t_entry["cup_name"] = row["cup_name"]
        rid = row["race_id"]
        t_entry["race_ids"].add(rid)

        if rid not in t_entry["races_by_id"]:
            rules = json.loads(row["rule_values_json"] or "{}")
            t_entry["races_by_id"][rid] = {
                "race_id": rid,
                "match_id": row["match_id"],
                "race_number": row["race_number"],
                "session_title": row["session_title"],
                "date": str(row["played_at"] or "")[:10],
                "class_mode": row["class_mode"] or rules.get("clase", ""),
                "scores": []
            }
        t_entry["races_by_id"][rid]["scores"].append({
            "player_id": row["player_id"],
            "nickname": row["player_nickname"] or row["player_name"],
            "color_hex": row["color_hex"] or "#6366f1",
            "position": int(row["position"]),
            "points": float(row["points"]),
        })

        pid = row["player_id"]
        if pid not in t_entry["players"]:
            t_entry["players"][pid] = {
                "player_id": pid,
                "name": row["player_name"],
                "nickname": row["player_nickname"] or row["player_name"],
                "avatar_url": row["avatar_url"],
                "color_hex": row["color_hex"] or "#6366f1",
                "races": 0,
                "wins": 0,
                "podiums": 0,
                "pos_sum": 0,
                "best_position": 99,
                "worst_position": 0,
                "points_sum": 0.0
            }
        p_stat = t_entry["players"][pid]
        pos_int = int(row["position"])
        p_stat["races"] += 1
        p_stat["pos_sum"] += pos_int
        p_stat["points_sum"] = round(p_stat["points_sum"] + row["points"], 1)
        if pos_int < p_stat["best_position"]:
            p_stat["best_position"] = pos_int
        if pos_int > p_stat["worst_position"]:
            p_stat["worst_position"] = pos_int
        if pos_int == 1:
            p_stat["wins"] += 1
        if pos_int <= 3:
            p_stat["podiums"] += 1

    track_stats = []
    for t_name, t_data in tracks_map.items():
        players_list = []
        for pid, ps in t_data["players"].items():
            races_cnt = ps["races"]
            avg_pos = round(ps["pos_sum"] / races_cnt, 2) if races_cnt > 0 else 0
            avg_pts = round(ps["points_sum"] / races_cnt, 1) if races_cnt > 0 else 0
            win_rate = round(ps["wins"] / races_cnt * 100.0, 1) if races_cnt > 0 else 0.0
            podium_rate = round(ps["podiums"] / races_cnt * 100.0, 1) if races_cnt > 0 else 0.0
            players_list.append({
                "player_id": pid,
                "name": ps["name"],
                "nickname": ps["nickname"],
                "avatar_url": ps["avatar_url"],
                "color_hex": ps["color_hex"],
                "races": races_cnt,
                "wins": ps["wins"],
                "win_rate": win_rate,
                "podiums": ps["podiums"],
                "podium_rate": podium_rate,
                "avg_position": avg_pos,
                "best_position": ps["best_position"] if ps["best_position"] < 99 else None,
                "worst_position": ps["worst_position"] if ps["worst_position"] > 0 else None,
                "avg_points": avg_pts,
                "total_points": ps["points_sum"]
            })
        players_list.sort(key=lambda x: (-x["avg_points"], x["avg_position"], -x["wins"]))
        worst_player = players_list[-1] if len(players_list) >= 2 else None
        races_history = list(t_data["races_by_id"].values())[:15]
        track_stats.append({
            "track_name": t_name,
            "cup_name": t_data["cup_name"],
            "times_played": len(t_data["race_ids"]),
            "best_player": players_list[0] if players_list else None,
            "worst_player": worst_player,
            "players": players_list,
            "races_history": races_history,
        })
    track_stats.sort(key=lambda x: (-x["times_played"], x["track_name"]))

    # 2. Class-level stats (150cc, 200cc, Carrera espejo, etc.) from matches + match_scores
    class_query = """
    SELECT
        m.id AS match_id,
        m.match_type,
        m.rule_values_json,
        ms.player_id,
        ms.score,
        ms.rank_position,
        p.name AS player_name,
        p.nickname AS player_nickname,
        p.color_hex,
        (SELECT COUNT(*) FROM match_races mr WHERE mr.match_id = m.id) AS rec_races
    FROM match_scores ms
    JOIN matches m ON ms.match_id = m.id
    JOIN sessions s ON m.session_id = s.id
    JOIN players p ON ms.player_id = p.id
    WHERE 1=1
    """
    c_params = []
    if not include_practice:
        class_query += " AND m.is_practice = 0"
    if game_id:
        class_query += " AND s.game_id = ?"
        c_params.append(game_id)

    cursor.execute(class_query, c_params)
    classes_map: Dict[str, Any] = {}
    for row in cursor.fetchall():
        rules = json.loads(row["rule_values_json"] or "{}")
        clase = rules.get("clase") or rules.get("formato") or rules.get("duracion_tiempo") or "Estándar"
        m_races = get_match_race_count(rules, row["match_type"], row["rec_races"])

        if clase not in classes_map:
            classes_map[clase] = {
                "class_mode": clase,
                "match_ids": set(),
                "match_races_by_id": {},
                "players": {}
            }
        c_entry = classes_map[clase]
        c_entry["match_ids"].add(row["match_id"])
        c_entry["match_races_by_id"][row["match_id"]] = m_races

        pid = row["player_id"]
        if pid not in c_entry["players"]:
            c_entry["players"][pid] = {
                "player_id": pid,
                "name": row["player_name"],
                "nickname": row["player_nickname"] or row["player_name"],
                "color_hex": row["color_hex"] or "#6366f1",
                "matches": 0,
                "races": 0,
                "wins": 0,
                "rank_sum": 0,
                "total_points": 0.0
            }
        ps = c_entry["players"][pid]
        ps["matches"] += 1
        ps["races"] += m_races
        ps["rank_sum"] += row["rank_position"]
        ps["total_points"] = round(ps["total_points"] + row["score"], 1)
        if row["rank_position"] == 1:
            ps["wins"] += 1

    class_stats = []
    for c_mode, c_data in classes_map.items():
        standings = []
        for pid, ps in c_data["players"].items():
            avg_rank = round(ps["rank_sum"] / ps["matches"], 2) if ps["matches"] > 0 else 0
            win_rate = round(ps["wins"] / ps["matches"] * 100, 1) if ps["matches"] > 0 else 0
            standings.append({
                "player_id": pid,
                "name": ps["name"],
                "nickname": ps["nickname"],
                "color_hex": ps["color_hex"],
                "matches": ps["matches"],
                "races": ps["races"],
                "wins": ps["wins"],
                "win_rate": win_rate,
                "avg_rank": avg_rank,
                "total_points": ps["total_points"]
            })
        standings.sort(key=lambda x: (-x["wins"], -x["total_points"], x["avg_rank"]))
        class_stats.append({
            "class_mode": c_mode,
            "matches_count": len(c_data["match_ids"]),
            "races_count": sum(c_data["match_races_by_id"].values()),
            "leader": standings[0] if standings else None,
            "standings": standings
        })
    class_stats.sort(key=lambda x: (-x["races_count"], -x["matches_count"]))

    conn.close()
    return {
        "track_stats": track_stats,
        "class_stats": class_stats
    }


@router.get("/player/{player_id}")
def get_player_profile_stats(
    player_id: int,
    game_id: Optional[str] = None,
    include_practice: bool = False,
    month: Optional[str] = None,
):
    """Return detailed personal statistics, Leaderboard Rating breakdown, rating history, H2H, and recent cups."""
    conn = get_db_connection()
    cursor = conn.cursor()

    players_map, matches_data = _fetch_matches_for_rating(
        cursor, game_id=game_id, include_practice=include_practice, month=month
    )

    # Fetch player's best & worst tracks from match_race_scores under the same filters
    bt_query = """
    SELECT
        mr.track_name,
        MAX(mr.cup_name) AS cup_name,
        COUNT(*) AS races,
        SUM(CASE WHEN mrs.position = 1 THEN 1 ELSE 0 END) AS wins,
        SUM(CASE WHEN mrs.position <= 3 THEN 1 ELSE 0 END) AS podiums,
        AVG(mrs.position) AS avg_position,
        AVG(mrs.points) AS avg_points,
        MIN(mrs.position) AS best_position,
        MAX(mrs.position) AS worst_position
    FROM match_race_scores mrs
    JOIN match_races mr ON mrs.race_id = mr.id
    JOIN matches m ON mr.match_id = m.id
    JOIN sessions s ON m.session_id = s.id
    WHERE mrs.player_id = ?
    """
    bt_params: List[Any] = [player_id]
    if not include_practice:
        bt_query += " AND m.is_practice = 0"
    if game_id:
        bt_query += " AND (s.game_id = ? OR s.game_id LIKE ?)"
        bt_params.extend([game_id, f"%{game_id}%"])
    if month:
        bt_query += " AND strftime('%Y-%m', m.played_at) = ?"
        bt_params.append(month)
    bt_query += " GROUP BY mr.track_name ORDER BY avg_points DESC, avg_position ASC, races DESC"
    cursor.execute(bt_query, bt_params)
    player_track_rows = [
        {
            "track_name": tr["track_name"],
            "cup_name": tr["cup_name"] or "",
            "races": tr["races"],
            "wins": tr["wins"] or 0,
            "podiums": tr["podiums"] or 0,
            "avg_position": round(tr["avg_position"] or 0.0, 2),
            "avg_points": round(tr["avg_points"] or 0.0, 1),
            "best_position": tr["best_position"],
            "worst_position": tr["worst_position"],
        }
        for tr in cursor.fetchall()
    ]
    best_tracks = player_track_rows[:5]
    worst_tracks = list(reversed(player_track_rows[-3:])) if len(player_track_rows) >= 6 else []

    ach_all = compute_players_achievements_and_titles(cursor, game_id=game_id, include_practice=include_practice)
    p_ach = ach_all["by_player"].get(player_id, {})

    conn.close()

    if player_id not in players_map:
        raise HTTPException(status_code=404, detail="Jugador no encontrado")

    current_month_str = datetime.now().strftime("%Y-%m")
    leaderboard = compute_leaderboard_ratings(matches_data, players_map, current_month_str=current_month_str)
    player_entry = next((r for r in leaderboard if r["player_id"] == player_id), None)

    if player_entry is None:
        pinfo = players_map[player_id]
        return {
            "player": {
                "player_id": player_id,
                "name": pinfo["name"],
                "nickname": pinfo.get("nickname") or "",
                "avatar_url": pinfo.get("avatar_url"),
                "color_hex": pinfo.get("color_hex") or "#3b82f6",
                "rank": None,
                "rating": 0.0,
                "skill_elo": 1500,
                "ppr": 0.0,
                "h2h_dominance": 0.0,
                "weighted_win_rate": 0.0,
                "qualified": False,
                "qualification_progress": {"matches": 0, "min_matches": 3, "races": 0, "min_races": 30},
                "matches_played": 0,
                "races_played": 0,
                "wins": 0,
                "podiums": 0,
                "total_score": 0.0,
                "favorite_character": None,
                "best_match_ppr": 0.0,
            },
            "rating_breakdown": {
                "speed_pts": 0.0, "speed_max": 55, "speed_pct": 0.0,
                "skill_pts": 0.0, "skill_max": 35, "skill_pct": 0.0,
                "wins_pts": 0.0, "wins_max": 10, "wins_pct": 0.0,
            },
            "rating_history": [],
            "h2h_records": [],
            "recent_matches": [],
            "best_tracks": [],
            "worst_tracks": [],
            "exclusive_titles": p_ach.get("exclusive_titles", []),
            "achievements": p_ach.get("achievements", []),
            "achievements_summary": p_ach.get("achievements_summary", {"unlocked_count": 0, "total_count": 19, "top_badges": []}),
        }

    # Chronological rating history for this player
    snapshots = compute_rating_timeline(matches_data, players_map)
    rating_history = []
    for idx, (m, snap) in enumerate(zip(matches_data, snapshots), start=1):
        if player_id in snap:
            info = snap[player_id]
            date_str = str(m["played_at"])[:10] if m["played_at"] else str(m["session_date"])[:10]
            rating_history.append({
                "match_id": m["match_id"],
                "label": f"P{idx} ({m['race_count']}c)",
                "date": date_str,
                "session_title": m["session_title"],
                "race_count": m["race_count"],
                "rating": info["rating"],
                "skill_elo": info["skill_elo"],
                "ppr": info["ppr"],
                "played_in_match": info["played_in_match"],
            })

    # Character usage, best match PPR, and recent matches for this player
    char_counts: Dict[str, int] = {}
    best_match_ppr = 0.0
    player_matches = []

    for m in matches_data:
        sc_rows = m["scores"]
        n_players = len(sc_rows)
        my_row = next((r for r in sc_rows if int(r["player_id"]) == player_id), None)
        if not my_row:
            continue
        metrics = json.loads(my_row.get("metrics_json") or "{}")
        char_name = metrics.get("character")
        if char_name:
            char_counts[char_name] = char_counts.get(char_name, 0) + 1
        rc = max(1, int(m["race_count"] or 1))
        m_ppr = round(float(my_row["score"]) / rc, 2)
        if m_ppr > best_match_ppr:
            best_match_ppr = m_ppr
        date_str = str(m["played_at"])[:10] if m["played_at"] else str(m["session_date"])[:10]
        player_matches.append({
            "match_id": m["match_id"],
            "session_title": m["session_title"],
            "match_number": m["match_number"],
            "date": date_str,
            "race_count": rc,
            "rank_position": int(my_row["rank_position"]),
            "players_count": n_players,
            "score": round(float(my_row["score"]), 1),
            "ppr": m_ppr,
            "character": char_name or "",
            "class_mode": (m.get("rule_values") or {}).get("clase", ""),
        })

    favorite_character = max(char_counts.items(), key=lambda x: x[1])[0] if char_counts else None
    h2h_records = compute_player_h2h(matches_data, player_id, players_map)

    player_summary = dict(player_entry)
    player_summary["favorite_character"] = favorite_character
    player_summary["best_match_ppr"] = best_match_ppr

    return {
        "player": player_summary,
        "rating_breakdown": player_entry["rating_breakdown"],
        "rating_history": rating_history,
        "h2h_records": h2h_records,
        "recent_matches": list(reversed(player_matches[-12:])),
        "best_tracks": best_tracks,
        "worst_tracks": worst_tracks,
        "exclusive_titles": p_ach.get("exclusive_titles", []),
        "achievements": p_ach.get("achievements", []),
        "achievements_summary": p_ach.get("achievements_summary", {"unlocked_count": 0, "total_count": 19, "top_badges": []}),
    }


@router.get("/titles")
def get_exclusive_titles(game_id: Optional[str] = None, include_practice: bool = False):
    """Return the active stealable exclusive titles (1 holder each + challenger #2)."""
    conn = get_db_connection()
    cursor = conn.cursor()
    res = compute_players_achievements_and_titles(cursor, game_id=game_id, include_practice=include_practice)
    conn.close()
    return {"titles": res["exclusive_titles"]}


@router.get("/match/{match_id}")
def get_match_cup_detail(match_id: int):
    """Return full cup evolution analytics for a match: standings, per-race positions, cumulative points, and lead changes."""
    conn = get_db_connection()
    cursor = conn.cursor()

    cursor.execute("""
    SELECT
        m.id, m.session_id, m.match_number, m.match_type, m.rule_values_json,
        m.is_practice, m.notes, m.played_at,
        s.title AS session_title, s.game_id,
        g.name AS game_name, g.icon AS game_icon
    FROM matches m
    JOIN sessions s ON m.session_id = s.id
    JOIN games g ON s.game_id = g.id
    WHERE m.id = ?
    """, (match_id,))
    m = cursor.fetchone()
    if not m:
        conn.close()
        raise HTTPException(status_code=404, detail="Copa / partida no encontrada")

    rules = json.loads(m["rule_values_json"] or "{}")

    cursor.execute("""
    SELECT ms.player_id, ms.score, ms.rank_position, ms.metrics_json,
           p.name, p.nickname, p.avatar_url, p.color_hex
    FROM match_scores ms
    JOIN players p ON ms.player_id = p.id
    WHERE ms.match_id = ?
    ORDER BY ms.score DESC, ms.rank_position ASC
    """, (match_id,))
    score_rows = cursor.fetchall()

    cursor.execute("""
    SELECT id, race_number, cup_name, track_name, class_mode
    FROM match_races
    WHERE match_id = ?
    ORDER BY race_number ASC, id ASC
    """, (match_id,))
    race_rows = cursor.fetchall()

    race_count = get_match_race_count(rules, m["match_type"], len(race_rows))

    # Build per-race evolution & per-player race aggregates
    running_totals: Dict[int, float] = {}
    player_race_stats: Dict[int, Dict[str, Any]] = {}
    races_list = []
    lead_changes = []
    prev_leader_key = None

    player_names = {r["player_id"]: (r["nickname"] or r["name"]) for r in score_rows}

    for r_row in race_rows:
        r_id = r_row["id"]
        cursor.execute("""
        SELECT mrs.player_id, mrs.position, mrs.points,
               p.name, p.nickname, p.color_hex
        FROM match_race_scores mrs
        JOIN players p ON mrs.player_id = p.id
        WHERE mrs.race_id = ?
        ORDER BY mrs.position ASC
        """, (r_id,))
        rs_rows = cursor.fetchall()

        r_scores = []
        for rs in rs_rows:
            pid = rs["player_id"]
            pos = int(rs["position"])
            pts = float(rs["points"])
            running_totals[pid] = round(running_totals.get(pid, 0.0) + pts, 1)

            if pid not in player_race_stats:
                player_race_stats[pid] = {
                    "races": 0, "pos_sum": 0, "first_places": 0, "top3": 0,
                    "cur_streak": 0, "best_streak": 0,
                }
            prs = player_race_stats[pid]
            prs["races"] += 1
            prs["pos_sum"] += pos
            if pos == 1:
                prs["first_places"] += 1
                prs["cur_streak"] += 1
                if prs["cur_streak"] > prs["best_streak"]:
                    prs["best_streak"] = prs["cur_streak"]
            else:
                prs["cur_streak"] = 0
            if pos <= 3:
                prs["top3"] += 1

            r_scores.append({
                "player_id": pid,
                "name": rs["name"],
                "nickname": rs["nickname"] or rs["name"],
                "color_hex": rs["color_hex"] or "#6366f1",
                "position": pos,
                "points": pts,
                "cumulative_points": running_totals[pid],
            })

        if running_totals:
            max_pts = max(running_totals.values())
            leaders = sorted(pid for pid, val in running_totals.items() if val == max_pts)
            leader_key = tuple(leaders)
            if leader_key != prev_leader_key:
                lead_changes.append({
                    "race_number": r_row["race_number"],
                    "track_name": r_row["track_name"],
                    "leaders": [player_names.get(pid, f"P{pid}") for pid in leaders],
                    "points": max_pts,
                })
                prev_leader_key = leader_key

        races_list.append({
            "id": r_id,
            "race_number": r_row["race_number"],
            "cup_name": r_row["cup_name"] or "",
            "track_name": r_row["track_name"],
            "class_mode": r_row["class_mode"] or rules.get("clase", ""),
            "scores": r_scores,
        })

    standings = []
    for idx, sc in enumerate(score_rows, start=1):
        pid = sc["player_id"]
        metrics = json.loads(sc["metrics_json"] or "{}")
        prs = player_race_stats.get(pid)
        avg_pos = round(prs["pos_sum"] / prs["races"], 2) if (prs and prs["races"] > 0) else None
        standings.append({
            "player_id": pid,
            "name": sc["name"],
            "nickname": sc["nickname"] or "",
            "avatar_url": sc["avatar_url"],
            "color_hex": sc["color_hex"] or "#3b82f6",
            "rank_position": idx,
            "score": round(float(sc["score"]), 1),
            "ppr": round(float(sc["score"]) / max(1, race_count), 2),
            "character": metrics.get("character") or "",
            "first_places": prs["first_places"] if prs else None,
            "top3": prs["top3"] if prs else None,
            "avg_position": avg_pos,
            "best_streak_1st": prs["best_streak"] if prs else None,
        })

    conn.close()
    return {
        "match": {
            "id": m["id"],
            "session_id": m["session_id"],
            "session_title": m["session_title"],
            "game_id": m["game_id"],
            "game_name": m["game_name"],
            "game_icon": m["game_icon"],
            "match_number": m["match_number"],
            "match_type": m["match_type"],
            "rule_values": rules,
            "class_mode": rules.get("clase", ""),
            "race_count": race_count,
            "recorded_races_count": len(races_list),
            "has_races": len(races_list) > 0,
            "is_practice": bool(m["is_practice"]),
            "notes": m["notes"] or "",
            "played_at": str(m["played_at"] or ""),
        },
        "standings": standings,
        "races": races_list,
        "lead_changes": lead_changes,
    }
