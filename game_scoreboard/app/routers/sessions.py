from fastapi import APIRouter, HTTPException, BackgroundTasks
from typing import List, Dict, Any, Optional
import json
from database import get_db_connection, get_match_race_count, get_match_turn_count, assign_competition_ranks
from models import SessionCreate, SessionUpdate, MatchCreate, MatchScoreInput, ActiveMatchDraftInput
from email_service import trigger_session_finished_automations

router = APIRouter(prefix="/api/sessions", tags=["sessions"])


def _format_active_draft(row) -> Optional[Dict[str, Any]]:
    """Serialize an active_match_drafts row into a clean dictionary."""
    if not row:
        return None
    try:
        selected_ids = json.loads(row["selected_player_ids_json"] or "[]")
    except Exception:
        selected_ids = []
    try:
        draft_state = json.loads(row["draft_state_json"] or "{}")
    except Exception:
        draft_state = {}
    return {
        "id": row["id"],
        "session_id": row["session_id"],
        "editing_match_id": row["editing_match_id"],
        "game_mode": row["game_mode"],
        "match_type": row["match_type"],
        "selected_player_ids": selected_ids,
        "draft_state": draft_state,
        "updated_at": str(row["updated_at"]),
    }


def _sync_scores_from_races(match_data: MatchCreate):
    """If race-by-race data is provided, sum points per player and sync match_data.scores."""
    if not match_data.races:
        return

    race_totals: Dict[int, float] = {}
    for r in match_data.races:
        for rs in r.scores:
            race_totals[rs.player_id] = round(race_totals.get(rs.player_id, 0.0) + rs.points, 1)

    existing_by_pid = {sc.player_id: sc for sc in match_data.scores}
    synced_scores = []
    for pid, total_pts in race_totals.items():
        if pid in existing_by_pid:
            sc = existing_by_pid[pid]
            sc.score = total_pts
            synced_scores.append(sc)
        else:
            synced_scores.append(MatchScoreInput(player_id=pid, score=total_pts, rank_position=1, metrics={}))

    # Include any score entries not in race_totals
    for pid, sc in existing_by_pid.items():
        if pid not in race_totals:
            synced_scores.append(sc)

    match_data.scores = synced_scores
    if match_data.rule_values is None:
        match_data.rule_values = {}
    match_data.rule_values["carreras"] = f"{len(match_data.races)} carreras"


def _persist_match_races(cursor, match_id: int, match_data: MatchCreate):
    """Persist individual races and race scores for a match."""
    if not match_data.races:
        return

    cursor.execute("DELETE FROM match_races WHERE match_id = ?", (match_id,))
    default_class = (match_data.rule_values or {}).get("clase", "")

    for idx, r in enumerate(match_data.races, start=1):
        r_num = r.race_number or idx
        c_mode = r.class_mode or default_class
        cursor.execute("""
        INSERT INTO match_races (match_id, race_number, cup_name, track_name, class_mode)
        VALUES (?, ?, ?, ?, ?)
        """, (match_id, r_num, r.cup_name or "", r.track_name, c_mode))
        race_id = cursor.lastrowid

        for rs in r.scores:
            cursor.execute("""
            INSERT INTO match_race_scores (race_id, match_id, player_id, position, points)
            VALUES (?, ?, ?, ?, ?)
            """, (race_id, match_id, rs.player_id, rs.position, rs.points))


def _sync_scores_from_turns(match_data: MatchCreate):
    """If turn-by-turn data is provided, compute running stars/coins totals, per-player stats, and sync match_data.scores."""
    if not match_data.turns:
        return

    existing_by_pid = {sc.player_id: sc for sc in match_data.scores}
    # Gather all participating player IDs
    pids = set(existing_by_pid.keys())
    for t in match_data.turns:
        for ev in t.events:
            pids.add(ev.player_id)
        for wpid in (t.minigame_winners or []):
            pids.add(wpid)

    # Mario Party starts each player with 0 stars and 10 coins
    running_stars: Dict[int, int] = {pid: 0 for pid in pids}
    running_coins: Dict[int, int] = {pid: 10 for pid in pids}
    agg: Dict[int, Dict[str, Any]] = {
        pid: {
            "dice_sum": 0,
            "dice_count": 0,
            "minigames_won": 0,
            "items_used": 0,
            "items_gained": 0,
            "items_lost": 0,
            "stars_bought": 0,
            "stars_stolen": 0,
            "stars_lost": 0,
            "hidden_blocks": 0,
            "jamboree_buddies": 0,
            "bonus_stars": 0,
        }
        for pid in pids
    }

    sorted_turns = sorted(match_data.turns, key=lambda x: x.turn_number)
    for t in sorted_turns:
        winners_set = set(t.minigame_winners or [])
        mg_coins = int(t.minigame_coins or 0)
        seen_in_turn = set()

        for ev in t.events:
            pid = ev.player_id
            seen_in_turn.add(pid)

            running_stars[pid] = max(0, running_stars[pid] + int(ev.stars_delta or 0))
            running_coins[pid] = max(0, running_coins[pid] + int(ev.coins_delta or 0))

            # Apply cross-player target deltas (e.g., Boo / Boo Bell stealing coins or stars from another player)
            stages = ev.turn_stages or {}
            if isinstance(stages, dict):
                ie = stages.get("item_effect") or {}
                if isinstance(ie, dict) and ie.get("target_player_id"):
                    tpid = int(ie["target_player_id"])
                    if tpid in running_coins and tpid != pid:
                        running_coins[tpid] = max(0, running_coins[tpid] + int(ie.get("target_coins_delta") or 0))
                        running_stars[tpid] = max(0, running_stars[tpid] + int(ie.get("target_stars_delta") or 0))
                for me in (stages.get("mid_events") or []):
                    if isinstance(me, dict) and me.get("target_player_id"):
                        tpid = int(me["target_player_id"])
                        if tpid in running_coins and tpid != pid:
                            running_coins[tpid] = max(0, running_coins[tpid] + int(me.get("target_coins_delta") or 0))
                            running_stars[tpid] = max(0, running_stars[tpid] + int(me.get("target_stars_delta") or 0))
                for ex in (stages.get("extra_player_deltas") or []):
                    if isinstance(ex, dict) and ex.get("player_id"):
                        tpid = int(ex["player_id"])
                        if tpid in running_coins and tpid != pid:
                            running_coins[tpid] = max(0, running_coins[tpid] + int(ex.get("coins_delta") or 0))
                            running_stars[tpid] = max(0, running_stars[tpid] + int(ex.get("stars_delta") or 0))

            won_mg = bool(ev.minigame_won or (pid in winners_set))
            ev.minigame_won = won_mg
            if won_mg:
                if pid not in winners_set:
                    winners_set.add(pid)
                running_coins[pid] = max(0, running_coins[pid] + mg_coins)
                agg[pid]["minigames_won"] += 1

            ev.stars_total = running_stars[pid]
            ev.coins_total = running_coins[pid]

            if ev.dice_roll and ev.dice_roll > 0:
                agg[pid]["dice_sum"] += int(ev.dice_roll)
                agg[pid]["dice_count"] += 1
            if (ev.item_used or "").strip():
                agg[pid]["items_used"] += 1
            if (ev.item_gained or "").strip():
                agg[pid]["items_gained"] += 1
            if (ev.item_lost or "").strip():
                agg[pid]["items_lost"] += 1
            if ev.bought_star:
                agg[pid]["stars_bought"] += 1
            if ev.stole_star:
                agg[pid]["stars_stolen"] += 1
            if ev.lost_star:
                agg[pid]["stars_lost"] += 1
            if ev.hidden_block:
                agg[pid]["hidden_blocks"] += 1
            if ev.jamboree_buddy:
                agg[pid]["jamboree_buddies"] += 1

        # Also credit minigame winners if they didn't have an explicit event in this turn
        for wpid in winners_set:
            if wpid not in seen_in_turn and wpid in running_coins:
                running_coins[wpid] = max(0, running_coins[wpid] + mg_coins)
                agg[wpid]["minigames_won"] += 1

        t.minigame_winners = sorted(list(winners_set))

    # Apply bonus stars
    bonus_list = []
    for b in (match_data.bonus_stars or []):
        pid = b.player_id
        s_cnt = int(b.stars or 1)
        if pid in running_stars:
            running_stars[pid] = max(0, running_stars[pid] + s_cnt)
            agg[pid]["bonus_stars"] += s_cnt
        bonus_list.append({"type": b.type, "player_id": pid, "stars": s_cnt})

    if match_data.rule_values is None:
        match_data.rule_values = {}
    match_data.rule_values["turnos"] = f"{len(sorted_turns)} turnos"
    if bonus_list:
        match_data.rule_values["bonus_stars"] = bonus_list

    synced_scores = []
    for pid in pids:
        base_metrics = dict(existing_by_pid[pid].metrics) if pid in existing_by_pid and existing_by_pid[pid].metrics else {}
        st = agg[pid]
        avg_dice = round(st["dice_sum"] / st["dice_count"], 2) if st["dice_count"] > 0 else 0.0
        base_metrics.update({
            "stars": running_stars[pid],
            "coins": running_coins[pid],
            "bonus_stars": st["bonus_stars"],
            "avg_dice": avg_dice,
            "minigames_won": st["minigames_won"],
            "items_used": st["items_used"],
            "items_gained": st["items_gained"],
            "items_lost": st["items_lost"],
            "stars_bought": st["stars_bought"],
            "stars_stolen": st["stars_stolen"],
            "stars_lost": st["stars_lost"],
            "hidden_blocks": st["hidden_blocks"],
            "jamboree_buddies": st["jamboree_buddies"],
        })
        synced_scores.append(
            MatchScoreInput(
                player_id=pid,
                score=float(running_stars[pid]),
                rank_position=1,
                metrics=base_metrics,
            )
        )

    # Sort Mario Party scores by (stars DESC, coins DESC) with tie-aware ranks
    assign_competition_ranks(
        synced_scores,
        lambda sc: (
            float(sc.metrics.get("stars", sc.score)),
            float(sc.metrics.get("coins", 0)),
        ),
        lambda sc, r: setattr(sc, "rank_position", r),
        reverse=True,
    )

    match_data.scores = synced_scores


def _persist_match_turns(cursor, match_id: int, match_data: MatchCreate):
    """Persist individual board turns and player turn events for a match."""
    if not match_data.turns:
        return

    cursor.execute("DELETE FROM match_turns WHERE match_id = ?", (match_id,))

    for idx, t in enumerate(sorted(match_data.turns, key=lambda x: x.turn_number), start=1):
        t_num = t.turn_number or idx
        cursor.execute("""
        INSERT INTO match_turns (
            match_id, turn_number, minigame_type, minigame_name,
            minigame_winners_json, minigame_coins, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
        """, (
            match_id,
            t_num,
            t.minigame_type or "FFA",
            t.minigame_name or "",
            json.dumps(t.minigame_winners or []),
            int(t.minigame_coins or 0),
            t.notes or "",
        ))
        turn_id = cursor.lastrowid

        for ev_idx, ev in enumerate(t.events, start=1):
            cursor.execute("""
            INSERT INTO match_turn_events (
                turn_id, match_id, player_id, turn_order,
                dice_roll, space_type, coins_delta, stars_delta,
                coins_total, stars_total,
                item_used, item_gained, item_lost,
                bought_star, stole_star, lost_star,
                hidden_block, jamboree_buddy, minigame_won, notes,
                turn_stages_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                turn_id,
                match_id,
                ev.player_id,
                ev.turn_order or ev_idx,
                int(ev.dice_roll or 0),
                ev.space_type or "blue",
                int(ev.coins_delta or 0),
                int(ev.stars_delta or 0),
                int(ev.coins_total or 0),
                int(ev.stars_total or 0),
                (ev.item_used or "").strip(),
                (ev.item_gained or "").strip(),
                (ev.item_lost or "").strip(),
                1 if ev.bought_star else 0,
                1 if ev.stole_star else 0,
                1 if ev.lost_star else 0,
                1 if ev.hidden_block else 0,
                1 if ev.jamboree_buddy else 0,
                1 if ev.minigame_won else 0,
                (ev.notes or "").strip(),
                json.dumps(ev.turn_stages or {}),
            ))


def _sync_board_events_to_rules(match_data: MatchCreate):
    """Persist board highlight events (steals, Bowser, Chance Time, etc.) into rule_values."""
    if match_data.board_events is not None:
        if match_data.rule_values is None:
            match_data.rule_values = {}
        match_data.rule_values["board_events"] = [
            ev.model_dump() for ev in match_data.board_events
        ]


def _rank_board_scores_if_needed(is_board_turn: bool, match_data: MatchCreate):
    """Auto-rank board_turn manual matches by (stars DESC, coins DESC)."""
    if not is_board_turn or not match_data.scores or match_data.turns:
        return
    for sc in match_data.scores:
        if sc.metrics is None:
            sc.metrics = {}
        if "stars" not in sc.metrics:
            sc.metrics["stars"] = int(sc.score or 0)
        else:
            sc.score = float(sc.metrics["stars"])
        if "coins" not in sc.metrics:
            sc.metrics["coins"] = 0
    assign_competition_ranks(
        match_data.scores,
        lambda sc: (
            float(sc.metrics.get("stars", sc.score)),
            float(sc.metrics.get("coins", 0)),
        ),
        lambda sc, r: setattr(sc, "rank_position", r),
        reverse=True,
    )


@router.get("", response_model=List[Dict[str, Any]])
def list_sessions(game_id: Optional[str] = None, status: Optional[str] = None):
    conn = get_db_connection()
    cursor = conn.cursor()

    query = """
    SELECT 
        s.id, s.game_id, s.title, s.started_at, s.ended_at, s.status, s.notes,
        g.name AS game_name, g.icon AS game_icon,
        COUNT(DISTINCT m.id) AS total_matches,
        CASE WHEN amd.id IS NOT NULL THEN 1 ELSE 0 END AS has_active_draft
    FROM sessions s
    JOIN games g ON s.game_id = g.id
    LEFT JOIN matches m ON s.id = m.session_id
    LEFT JOIN active_match_drafts amd ON s.id = amd.session_id
    WHERE 1=1
    """
    params = []
    if game_id:
        query += " AND s.game_id = ?"
        params.append(game_id)
    if status:
        query += " AND s.status = ?"
        params.append(status)

    query += " GROUP BY s.id ORDER BY s.started_at DESC"
    cursor.execute(query, params)
    rows = cursor.fetchall()

    result = []
    for r in rows:
        session_id = r["id"]
        # Fetch participating players
        cursor.execute("""
        SELECT p.id, p.name, p.nickname, p.email, p.avatar_url, p.color_hex
        FROM players p
        JOIN session_players sp ON p.id = sp.player_id
        WHERE sp.session_id = ?
        ORDER BY p.name ASC
        """, (session_id,))
        players = [dict(p) for p in cursor.fetchall()]

        result.append({
            "id": r["id"],
            "game_id": r["game_id"],
            "game_name": r["game_name"],
            "game_icon": r["game_icon"],
            "title": r["title"],
            "started_at": str(r["started_at"]),
            "ended_at": str(r["ended_at"]) if r["ended_at"] else None,
            "status": r["status"],
            "notes": r["notes"] or "",
            "total_matches": r["total_matches"] or 0,
            "has_active_draft": bool(r["has_active_draft"]),
            "players": players
        })

    conn.close()
    return result


@router.get("/{session_id}", response_model=Dict[str, Any])
def get_session(session_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()

    cursor.execute("""
    SELECT s.*, g.name AS game_name, g.icon AS game_icon, g.scoring_type, g.game_mode
    FROM sessions s
    JOIN games g ON s.game_id = g.id
    WHERE s.id = ?
    """, (session_id,))
    session = cursor.fetchone()
    if not session:
        conn.close()
        raise HTTPException(status_code=404, detail="Sesión no encontrada")

    # Fetch participating players
    cursor.execute("""
    SELECT p.id, p.name, p.nickname, p.email, p.avatar_url, p.color_hex
    FROM players p
    JOIN session_players sp ON p.id = sp.player_id
    WHERE sp.session_id = ?
    ORDER BY p.name ASC
    """, (session_id,))
    players = [dict(p) for p in cursor.fetchall()]

    # Fetch matches
    cursor.execute("""
    SELECT * FROM matches WHERE session_id = ? ORDER BY match_number ASC, id ASC
    """, (session_id,))
    matches_rows = cursor.fetchall()

    matches = []
    game_mode = session["game_mode"] or "standard"
    # Player score aggregations for session standings
    player_points = {
        p["id"]: {
            "total_score": 0.0,
            "total_stars": 0,
            "total_coins": 0,
            "wins": 0,
            "podiums": 0,
            "matches_played": 0,
            "races_played": 0,
            "turns_played": 0,
        }
        for p in players
    }

    for m in matches_rows:
        match_id = m["id"]
        rule_values = json.loads(m["rule_values_json"] or "{}")

        # Fetch recorded races for this match
        cursor.execute("""
        SELECT * FROM match_races WHERE match_id = ? ORDER BY race_number ASC, id ASC
        """, (match_id,))
        race_rows = cursor.fetchall()
        races_list = []
        running_totals = {}
        for r_row in race_rows:
            r_id = r_row["id"]
            cursor.execute("""
            SELECT mrs.*, p.name AS player_name, p.nickname AS player_nickname, p.color_hex
            FROM match_race_scores mrs
            JOIN players p ON mrs.player_id = p.id
            WHERE mrs.race_id = ?
            ORDER BY mrs.position ASC
            """, (r_id,))
            r_scores = []
            for rs in cursor.fetchall():
                pid = rs["player_id"]
                pts = rs["points"]
                running_totals[pid] = round(running_totals.get(pid, 0.0) + pts, 1)
                r_scores.append({
                    "player_id": pid,
                    "player_name": rs["player_name"],
                    "player_nickname": rs["player_nickname"] or "",
                    "color_hex": rs["color_hex"],
                    "position": rs["position"],
                    "points": pts,
                    "cumulative_points": running_totals[pid]
                })
            races_list.append({
                "id": r_id,
                "race_number": r_row["race_number"],
                "cup_name": r_row["cup_name"] or "",
                "track_name": r_row["track_name"],
                "class_mode": r_row["class_mode"] or rule_values.get("clase", ""),
                "scores": r_scores
            })

        match_races = get_match_race_count(rule_values, m["match_type"], len(races_list))

        # Fetch recorded board turns for this match
        cursor.execute("""
        SELECT * FROM match_turns WHERE match_id = ? ORDER BY turn_number ASC, id ASC
        """, (match_id,))
        turn_rows = cursor.fetchall()
        turns_list = []
        for t_row in turn_rows:
            t_id = t_row["id"]
            cursor.execute("""
            SELECT mte.*, p.name AS player_name, p.nickname AS player_nickname, p.color_hex
            FROM match_turn_events mte
            JOIN players p ON mte.player_id = p.id
            WHERE mte.turn_id = ?
            ORDER BY mte.turn_order ASC, mte.id ASC
            """, (t_id,))
            ev_list = []
            for ev in cursor.fetchall():
                ev_list.append({
                    "id": ev["id"],
                    "player_id": ev["player_id"],
                    "player_name": ev["player_name"],
                    "player_nickname": ev["player_nickname"] or "",
                    "color_hex": ev["color_hex"],
                    "turn_order": ev["turn_order"],
                    "dice_roll": ev["dice_roll"],
                    "space_type": ev["space_type"],
                    "coins_delta": ev["coins_delta"],
                    "stars_delta": ev["stars_delta"],
                    "coins_total": ev["coins_total"],
                    "stars_total": ev["stars_total"],
                    "item_used": ev["item_used"] or "",
                    "item_gained": ev["item_gained"] or "",
                    "item_lost": ev["item_lost"] or "",
                    "bought_star": bool(ev["bought_star"]),
                    "stole_star": bool(ev["stole_star"]),
                    "lost_star": bool(ev["lost_star"]),
                    "hidden_block": bool(ev["hidden_block"]),
                    "jamboree_buddy": bool(ev["jamboree_buddy"]),
                    "minigame_won": bool(ev["minigame_won"]),
                    "notes": ev["notes"] or "",
                    "turn_stages": json.loads(ev["turn_stages_json"] or "{}") if "turn_stages_json" in ev.keys() else {},
                })
            turns_list.append({
                "id": t_id,
                "turn_number": t_row["turn_number"],
                "minigame_type": t_row["minigame_type"] or "FFA",
                "minigame_name": t_row["minigame_name"] or "",
                "minigame_winners": json.loads(t_row["minigame_winners_json"] or "[]"),
                "minigame_coins": t_row["minigame_coins"] or 0,
                "notes": t_row["notes"] or "",
                "events": ev_list,
            })

        match_turns_count = get_match_turn_count(rule_values, len(turns_list)) if (game_mode == "board_turn" or len(turns_list) > 0) else 0

        cursor.execute("""
        SELECT ms.*, p.name AS player_name, p.nickname AS player_nickname, p.avatar_url, p.color_hex
        FROM match_scores ms
        JOIN players p ON ms.player_id = p.id
        WHERE ms.match_id = ?
        ORDER BY ms.rank_position ASC, ms.score DESC
        """, (match_id,))
        scores_rows = cursor.fetchall()
        
        scores = []
        for sc in scores_rows:
            p_id = sc["player_id"]
            score_val = sc["score"]
            rank_val = sc["rank_position"]
            metrics = json.loads(sc["metrics_json"] or "{}")

            scores.append({
                "id": sc["id"],
                "player_id": p_id,
                "player_name": sc["player_name"],
                "player_nickname": sc["player_nickname"] or "",
                "avatar_url": sc["avatar_url"],
                "color_hex": sc["color_hex"],
                "score": score_val,
                "rank_position": rank_val,
                "metrics": metrics
            })

            # Accumulate session standings
            if p_id in player_points:
                player_points[p_id]["total_score"] += score_val
                player_points[p_id]["total_stars"] += int(metrics.get("stars", score_val) or 0)
                player_points[p_id]["total_coins"] += int(metrics.get("coins", 0) or 0)
                player_points[p_id]["matches_played"] += 1
                player_points[p_id]["races_played"] += match_races
                player_points[p_id]["turns_played"] += match_turns_count
                if rank_val == 1:
                    player_points[p_id]["wins"] += 1
                if rank_val <= 3:
                    player_points[p_id]["podiums"] += 1

        matches.append({
            "id": m["id"],
            "session_id": m["session_id"],
            "match_number": m["match_number"],
            "match_type": m["match_type"],
            "rule_values": rule_values,
            "race_count": match_races,
            "turn_count": match_turns_count,
            "is_practice": bool(m["is_practice"]),
            "notes": m["notes"] or "",
            "played_at": str(m["played_at"]),
            "scores": scores,
            "races": races_list,
            "turns": turns_list,
            "bonus_stars": rule_values.get("bonus_stars", []),
            "board_events": rule_values.get("board_events", []),
        })

    # Build standings list
    standings = []
    for p in players:
        p_id = p["id"]
        stats = player_points.get(p_id, {"total_score": 0.0, "total_stars": 0, "total_coins": 0, "wins": 0, "podiums": 0, "matches_played": 0, "races_played": 0, "turns_played": 0})
        standings.append({
            "player_id": p_id,
            "name": p["name"],
            "nickname": p["nickname"],
            "avatar_url": p["avatar_url"],
            "color_hex": p["color_hex"],
            "total_score": stats["total_score"],
            "total_stars": stats["total_stars"],
            "total_coins": stats["total_coins"],
            "wins": stats["wins"],
            "podiums": stats["podiums"],
            "matches_played": stats["matches_played"],
            "races_played": stats["races_played"],
            "turns_played": stats["turns_played"],
        })

    # Sort standings depending on scoring_type / game_mode with tie-aware rank
    scoring_type = session["scoring_type"]
    if game_mode == "board_turn" or scoring_type == "stars_coins":
        assign_competition_ranks(
            standings,
            lambda x: (x["wins"], x["total_stars"], x["total_coins"]),
            lambda x, r: x.__setitem__("rank", r),
            reverse=True,
        )
    elif scoring_type == "points_low":
        assign_competition_ranks(
            standings,
            lambda x: (round(float(x["total_score"]), 4), -x["wins"]),
            lambda x, r: x.__setitem__("rank", r),
            reverse=False,
        )
    else:
        assign_competition_ranks(
            standings,
            lambda x: (round(float(x["total_score"]), 4), x["wins"]),
            lambda x, r: x.__setitem__("rank", r),
            reverse=True,
        )

    cursor.execute("SELECT * FROM active_match_drafts WHERE session_id = ?", (session_id,))
    active_draft_row = cursor.fetchone()

    conn.close()

    return {
        "id": session["id"],
        "game_id": session["game_id"],
        "game_name": session["game_name"],
        "game_icon": session["game_icon"],
        "game_mode": game_mode,
        "scoring_type": scoring_type,
        "title": session["title"],
        "status": session["status"],
        "started_at": str(session["started_at"]),
        "ended_at": str(session["ended_at"]) if session["ended_at"] else None,
        "notes": session["notes"] or "",
        "players": players,
        "matches": matches,
        "standings": standings,
        "total_races": sum(m.get("race_count", 1) for m in matches),
        "total_turns": sum(m.get("turn_count", 0) for m in matches),
        "active_draft": _format_active_draft(active_draft_row),
    }


@router.post("", response_model=Dict[str, Any])
def create_session(data: SessionCreate):
    conn = get_db_connection()
    cursor = conn.cursor()

    cursor.execute("SELECT id FROM games WHERE id = ?", (data.game_id,))
    if not cursor.fetchone():
        conn.close()
        raise HTTPException(status_code=400, detail="Juego inválido")

    cursor.execute("""
    INSERT INTO sessions (game_id, title, notes, status)
    VALUES (?, ?, ?, 'active')
    """, (data.game_id, data.title, data.notes or ""))
    session_id = cursor.lastrowid

    # Add participating players
    for p_id in data.player_ids:
        cursor.execute("""
        INSERT OR IGNORE INTO session_players (session_id, player_id)
        VALUES (?, ?)
        """, (session_id, p_id))

    conn.commit()
    conn.close()
    return get_session(session_id)


@router.put("/{session_id}", response_model=Dict[str, Any])
def update_session(session_id: int, data: SessionUpdate, background_tasks: BackgroundTasks):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM sessions WHERE id = ?", (session_id,))
    existing = cursor.fetchone()
    if not existing:
        conn.close()
        raise HTTPException(status_code=404, detail="Sesión no encontrada")

    title = data.title if data.title is not None else existing["title"]
    notes = data.notes if data.notes is not None else existing["notes"]
    status = data.status if data.status is not None else existing["status"]
    ended_at = data.ended_at if data.ended_at is not None else existing["ended_at"]

    if status == "completed" and not ended_at:
        cursor.execute("""
        UPDATE sessions SET title = ?, notes = ?, status = ?, ended_at = CURRENT_TIMESTAMP
        WHERE id = ?
        """, (title, notes, status, session_id))
        if existing["status"] != "completed":
            background_tasks.add_task(trigger_session_finished_automations, session_id)
    elif status == "active":
        cursor.execute("""
        UPDATE sessions SET title = ?, notes = ?, status = 'active', ended_at = NULL
        WHERE id = ?
        """, (title, notes, session_id))
    else:
        cursor.execute("""
        UPDATE sessions SET title = ?, notes = ?, status = ?, ended_at = ?
        WHERE id = ?
        """, (title, notes, status, ended_at, session_id))

    if data.player_ids is not None:
        if len(data.player_ids) == 0:
            conn.close()
            raise HTTPException(status_code=400, detail="Selecciona al menos un jugador participante")
        cursor.execute("DELETE FROM session_players WHERE session_id = ?", (session_id,))
        for p_id in data.player_ids:
            cursor.execute("""
            INSERT OR IGNORE INTO session_players (session_id, player_id)
            VALUES (?, ?)
            """, (session_id, p_id))

    conn.commit()
    conn.close()
    return get_session(session_id)


@router.get("/{session_id}/active-match", response_model=Dict[str, Any])
def get_active_match_draft(session_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id FROM sessions WHERE id = ?", (session_id,))
    if not cursor.fetchone():
        conn.close()
        raise HTTPException(status_code=404, detail="Sesión no encontrada")
    cursor.execute("SELECT * FROM active_match_drafts WHERE session_id = ?", (session_id,))
    row = cursor.fetchone()
    conn.close()
    return {"active_draft": _format_active_draft(row)}


@router.put("/{session_id}/active-match", response_model=Dict[str, Any])
def save_active_match_draft(session_id: int, draft: ActiveMatchDraftInput):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id FROM sessions WHERE id = ?", (session_id,))
    if not cursor.fetchone():
        conn.close()
        raise HTTPException(status_code=404, detail="Sesión no encontrada")

    cursor.execute("""
    INSERT INTO active_match_drafts (
        session_id, editing_match_id, game_mode, match_type,
        selected_player_ids_json, draft_state_json, updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(session_id) DO UPDATE SET
        editing_match_id = excluded.editing_match_id,
        game_mode = excluded.game_mode,
        match_type = excluded.match_type,
        selected_player_ids_json = excluded.selected_player_ids_json,
        draft_state_json = excluded.draft_state_json,
        updated_at = CURRENT_TIMESTAMP
    """, (
        session_id,
        draft.editing_match_id,
        draft.game_mode,
        draft.match_type,
        json.dumps(draft.selected_player_ids),
        json.dumps(draft.draft_state),
    ))
    conn.commit()
    cursor.execute("SELECT * FROM active_match_drafts WHERE session_id = ?", (session_id,))
    row = cursor.fetchone()
    conn.close()
    return {"active_draft": _format_active_draft(row)}


@router.delete("/{session_id}/active-match")
def delete_active_match_draft(session_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM active_match_drafts WHERE session_id = ?", (session_id,))
    conn.commit()
    conn.close()
    return {"status": "deleted"}


@router.put("/matches/{match_id}", response_model=Dict[str, Any])
def update_match(match_id: int, match_data: MatchCreate):
    conn = get_db_connection()
    cursor = conn.cursor()

    cursor.execute("""
    SELECT m.session_id, m.match_number, s.game_id, g.name AS game_name, g.game_mode
    FROM matches m
    JOIN sessions s ON m.session_id = s.id
    JOIN games g ON s.game_id = g.id
    WHERE m.id = ?
    """, (match_id,))
    existing = cursor.fetchone()
    if not existing:
        conn.close()
        raise HTTPException(status_code=404, detail="Partida no encontrada")
    session_id = existing["session_id"]
    game_id = (existing["game_id"] or "").lower()
    game_name = (existing["game_name"] or "").lower()
    game_mode = (existing["game_mode"] or "standard").lower()
    is_mario_kart = game_mode == "racing" or "mario_kart" in game_id or "mario kart" in game_name or "mariokart" in game_id
    is_board_turn = game_mode == "board_turn" or "mario_party" in game_id or "mario party" in game_name

    _sync_scores_from_races(match_data)
    _sync_scores_from_turns(match_data)
    _rank_board_scores_if_needed(is_board_turn, match_data)
    _sync_board_events_to_rules(match_data)

    # Auto-rank Mario Kart matches by score descending (tie-aware)
    if (is_mario_kart or match_data.races) and not match_data.turns and match_data.scores:
        assign_competition_ranks(
            match_data.scores,
            lambda s: round(float(s.score), 4),
            lambda s, r: setattr(s, "rank_position", r),
            reverse=True,
        )

    cursor.execute("""
    UPDATE matches SET
        match_type = ?,
        rule_values_json = ?,
        is_practice = ?,
        notes = ?
    WHERE id = ?
    """, (
        match_data.match_type,
        json.dumps(match_data.rule_values),
        1 if match_data.is_practice else 0,
        match_data.notes or "",
        match_id
    ))

    # Replace scores for this match
    cursor.execute("DELETE FROM match_scores WHERE match_id = ?", (match_id,))

    for sc in match_data.scores:
        cursor.execute("""
        INSERT INTO match_scores (match_id, player_id, score, rank_position, metrics_json)
        VALUES (?, ?, ?, ?, ?)
        """, (
            match_id,
            sc.player_id,
            sc.score,
            sc.rank_position,
            json.dumps(sc.metrics)
        ))

        cursor.execute("""
        INSERT OR IGNORE INTO session_players (session_id, player_id)
        VALUES (?, ?)
        """, (session_id, sc.player_id))

    _persist_match_races(cursor, match_id, match_data)
    _persist_match_turns(cursor, match_id, match_data)
    cursor.execute("DELETE FROM active_match_drafts WHERE session_id = ?", (session_id,))

    conn.commit()
    conn.close()
    return get_session(session_id)


@router.post("/{session_id}/matches", response_model=Dict[str, Any])
def add_match(session_id: int, match_data: MatchCreate):
    conn = get_db_connection()
    cursor = conn.cursor()

    cursor.execute("""
    SELECT s.id, s.game_id, g.name AS game_name, g.game_mode
    FROM sessions s
    JOIN games g ON s.game_id = g.id
    WHERE s.id = ?
    """, (session_id,))
    session_row = cursor.fetchone()
    if not session_row:
        conn.close()
        raise HTTPException(status_code=404, detail="Sesión no encontrada")

    game_id = (session_row["game_id"] or "").lower()
    game_name = (session_row["game_name"] or "").lower()
    game_mode = (session_row["game_mode"] or "standard").lower()
    is_mario_kart = game_mode == "racing" or "mario_kart" in game_id or "mario kart" in game_name or "mariokart" in game_id
    is_board_turn = game_mode == "board_turn" or "mario_party" in game_id or "mario party" in game_name

    _sync_scores_from_races(match_data)
    _sync_scores_from_turns(match_data)
    _rank_board_scores_if_needed(is_board_turn, match_data)
    _sync_board_events_to_rules(match_data)

    # Auto-rank Mario Kart matches by score descending (tie-aware)
    if (is_mario_kart or match_data.races) and not match_data.turns and match_data.scores:
        assign_competition_ranks(
            match_data.scores,
            lambda s: round(float(s.score), 4),
            lambda s, r: setattr(s, "rank_position", r),
            reverse=True,
        )

    # Determine match number
    cursor.execute("SELECT COALESCE(MAX(match_number), 0) + 1 AS next_num FROM matches WHERE session_id = ?", (session_id,))
    next_num = cursor.fetchone()["next_num"]

    cursor.execute("""
    INSERT INTO matches (session_id, match_number, match_type, rule_values_json, is_practice, notes)
    VALUES (?, ?, ?, ?, ?, ?)
    """, (
        session_id,
        next_num,
        match_data.match_type,
        json.dumps(match_data.rule_values),
        1 if match_data.is_practice else 0,
        match_data.notes or ""
    ))
    match_id = cursor.lastrowid

    # Insert individual scores
    for sc in match_data.scores:
        cursor.execute("""
        INSERT INTO match_scores (match_id, player_id, score, rank_position, metrics_json)
        VALUES (?, ?, ?, ?, ?)
        """, (
            match_id,
            sc.player_id,
            sc.score,
            sc.rank_position,
            json.dumps(sc.metrics)
        ))

        # Ensure player is linked to session_players
        cursor.execute("""
        INSERT OR IGNORE INTO session_players (session_id, player_id)
        VALUES (?, ?)
        """, (session_id, sc.player_id))

    _persist_match_races(cursor, match_id, match_data)
    _persist_match_turns(cursor, match_id, match_data)
    cursor.execute("DELETE FROM active_match_drafts WHERE session_id = ?", (session_id,))

    conn.commit()
    conn.close()
    return get_session(session_id)


@router.delete("/matches/{match_id}")
def delete_match(match_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT session_id FROM matches WHERE id = ?", (match_id,))
    row = cursor.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Partida no encontrada")
    session_id = row["session_id"]

    cursor.execute("DELETE FROM matches WHERE id = ?", (match_id,))
    conn.commit()
    conn.close()
    return {"status": "ok", "session_id": session_id}


@router.post("/{session_id}/resend-email")
def resend_email_for_session(session_id: int):
    """Manually resend the personalized session summary email (with Elo, charts, and Player Cards)."""
    from email_service import resend_session_email
    try:
        return resend_session_email(session_id)
    except HTTPException:
        raise
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error al reenviar correo: {str(e)}")


@router.delete("/{session_id}")
def delete_session(session_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM sessions WHERE id = ?", (session_id,))
    conn.commit()
    conn.close()
    return {"status": "ok", "message": f"Sesión {session_id} eliminada"}
