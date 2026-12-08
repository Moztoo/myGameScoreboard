"""
Leaderboard Rating Engine for Game Scoreboard (Mario Kart & multi-player cups).

Computes a normalized 0-100 Leaderboard Rating composed of:
  - 55% Track Speed Efficiency (Points Per Race / 15.0)
  - 35% Skill vs Opponents (Order-independent Bradley-Terry Elo converted to 0-100%)
  - 10% Weighted Win Rate (Cup wins weighted by sqrt(races))

Also provides qualification status, per-pillar breakdown, chronological rating
timeline across matches, and head-to-head (H2H) opponent records.
"""

import math
from typing import Any, Dict, List, Optional, Tuple

WEIGHT_SPEED = 0.55
WEIGHT_SKILL = 0.35
WEIGHT_WINS = 0.10

MIN_MATCHES_QUALIFIED = 3
MIN_RACES_QUALIFIED = 30

MAX_POINTS_PER_RACE = 15.0
ELO_BASE = 1500.0
ELO_ANCHOR = 1.5
BT_ITERATIONS = 150

BATTLE_MATCH_KEYWORDS = (
    "batalla de globos",
    "patrulla piraña",
    "batalla de monedas",
)


def is_battle_match(match_type: str) -> bool:
    mt = (match_type or "").strip().lower()
    return any(k in mt for k in BATTLE_MATCH_KEYWORDS)


def _solve_bradley_terry(
    active_pids: List[int],
    h2h_w: Dict[int, Dict[int, float]],
    h2h_tot: Dict[int, Dict[int, float]],
) -> Dict[int, float]:
    """Solve order-independent Bradley-Terry ratings centered at ELO_BASE."""
    if not active_pids:
        return {}
    if len(active_pids) == 1:
        return {active_pids[0]: ELO_BASE}

    bt = {p: ELO_BASE for p in active_pids}
    ln10_400 = math.log(10.0) / 400.0

    for _ in range(BT_ITERATIONS):
        new_bt = {}
        for pi in active_pids:
            e0 = 1.0 / (1.0 + 10.0 ** ((ELO_BASE - bt[pi]) / 400.0))
            grad = ELO_ANCHOR * (0.5 - e0)
            hess = ELO_ANCHOR * e0 * (1.0 - e0) * ln10_400

            row_tot = h2h_tot.get(pi, {})
            row_w = h2h_w.get(pi, {})
            for pj in active_pids:
                if pi == pj:
                    continue
                tot_ij = row_tot.get(pj, 0.0)
                if tot_ij <= 0.0:
                    continue
                e_ij = 1.0 / (1.0 + 10.0 ** ((bt[pj] - bt[pi]) / 400.0))
                grad += row_w.get(pj, 0.0) - tot_ij * e_ij
                hess += tot_ij * e_ij * (1.0 - e_ij) * ln10_400

            new_bt[pi] = bt[pi] + grad / (hess + 1e-9)

        mean_bt = sum(new_bt.values()) / len(new_bt)
        bt = {p: v - mean_bt + ELO_BASE for p, v in new_bt.items()}

    return bt


def _compute_tie_ranks(scores_list: List[Tuple[int, float]]) -> Dict[int, float]:
    """Return 1-indexed average rank per player_id handling exact score ties."""
    ordered = sorted(scores_list, key=lambda x: x[1], reverse=True)
    n = len(ordered)
    tie_ranks: Dict[int, float] = {}
    i = 0
    while i < n:
        j = i
        while j + 1 < n and ordered[j + 1][1] == ordered[i][1]:
            j += 1
        avg_rank = (i + 1 + j + 1) / 2.0
        for k in range(i, j + 1):
            tie_ranks[ordered[k][0]] = avg_rank
        i = j + 1
    return tie_ranks


def compute_leaderboard_ratings(
    matches_data: List[Dict[str, Any]],
    players_map: Dict[int, Dict[str, Any]],
    current_month_str: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """
    Compute full normalized Leaderboard Rating stats for all players appearing
    in `matches_data`.

    Each item in `matches_data` must contain:
      - `match_id`: int
      - `match_type`: str
      - `race_count`: int
      - `played_at`: str
      - `scores`: List[Dict] with `player_id`, `score`, `rank_position`
    """
    # Filter out battle modes from race-based rating if any race matches exist
    race_matches = [m for m in matches_data if not is_battle_match(m.get("match_type", ""))]
    effective_matches = race_matches if race_matches else matches_data

    stats: Dict[int, Dict[str, Any]] = {}

    def _ensure_player(pid: int) -> Dict[str, Any]:
        if pid not in stats:
            pinfo = players_map.get(pid, {})
            stats[pid] = {
                "player_id": pid,
                "name": pinfo.get("name", f"Player {pid}"),
                "nickname": pinfo.get("nickname") or "",
                "avatar_url": pinfo.get("avatar_url"),
                "color_hex": pinfo.get("color_hex") or "#3b82f6",
                "matches_played": 0,
                "races_played": 0,
                "monthly_races": 0,
                "wins": 0,
                "podiums": 0,
                "total_score": 0.0,
                "w_sum": 0.0,
                "w_wins": 0.0,
                "w_beat": 0.0,
                "w_beat_denom": 0.0,
            }
        return stats[pid]

    h2h_w: Dict[int, Dict[int, float]] = {}
    h2h_tot: Dict[int, Dict[int, float]] = {}

    for m in effective_matches:
        sc_rows = m.get("scores") or []
        if not sc_rows:
            continue
        rc = max(1, int(m.get("race_count") or 1))
        w = math.sqrt(rc)
        played_at = str(m.get("played_at") or "")
        is_current_month = bool(current_month_str and played_at[:7] == current_month_str)

        scores_list = [(int(r["player_id"]), float(r["score"])) for r in sc_rows]
        n = len(scores_list)
        tie_ranks = _compute_tie_ranks(scores_list)

        top_score = max(sc for _, sc in scores_list)
        winners = [pid for pid, sc in scores_list if sc == top_score]
        win_share = 1.0 / len(winners) if winners else 0.0

        for r in sc_rows:
            pid = int(r["player_id"])
            sc = float(r["score"])
            st = _ensure_player(pid)
            st["matches_played"] += 1
            st["races_played"] += rc
            if is_current_month:
                st["monthly_races"] += rc
            st["total_score"] += sc

            # Count exact tie-aware 1st place & podiums
            if pid in winners:
                # Keep integer wins for backward compatibility (exact 1st place)
                if len(winners) == 1 or int(r.get("rank_position", 99)) == 1:
                    st["wins"] += 1
                st["w_wins"] += w * win_share
            if tie_ranks[pid] <= 3.0:
                st["podiums"] += 1

            st["w_sum"] += w

            if n > 1:
                wins_vs = sum(
                    1.0 if sc > sj else (0.5 if sc == sj else 0.0)
                    for pj, sj in scores_list
                    if pj != pid
                )
                st["w_beat"] += w * (wins_vs / (n - 1))
                st["w_beat_denom"] += w

                if pid not in h2h_w:
                    h2h_w[pid] = {}
                    h2h_tot[pid] = {}
                for pj, sj in scores_list:
                    if pj == pid:
                        continue
                    h2h_tot[pid][pj] = h2h_tot[pid].get(pj, 0.0) + w
                    if sc > sj:
                        h2h_w[pid][pj] = h2h_w[pid].get(pj, 0.0) + w
                    elif sc == sj:
                        h2h_w[pid][pj] = h2h_w[pid].get(pj, 0.0) + 0.5 * w

    active_pids = sorted(stats.keys())
    bt_elo = _solve_bradley_terry(active_pids, h2h_w, h2h_tot)

    entries: List[Dict[str, Any]] = []
    for pid in active_pids:
        st = stats[pid]
        played = st["matches_played"]
        races = st["races_played"]
        total_score = st["total_score"]

        ppr = (total_score / races) if races > 0 else 0.0
        # Clamp speed ratio to [0, 1] in case of non-MK8 custom scoring
        speed_ratio = max(0.0, min(1.0, ppr / MAX_POINTS_PER_RACE))

        elo_val = bt_elo.get(pid, ELO_BASE)
        skill_ratio = 1.0 / (1.0 + 10.0 ** ((ELO_BASE - elo_val) / 400.0))

        win_w_ratio = (st["w_wins"] / st["w_sum"]) if st["w_sum"] > 0 else 0.0
        beat_ratio = (st["w_beat"] / st["w_beat_denom"]) if st["w_beat_denom"] > 0 else 0.5

        speed_pts = round(100.0 * WEIGHT_SPEED * speed_ratio, 1)
        skill_pts = round(100.0 * WEIGHT_SKILL * skill_ratio, 1)
        wins_pts = round(100.0 * WEIGHT_WINS * win_w_ratio, 1)
        rating = round(100.0 * (WEIGHT_SPEED * speed_ratio + WEIGHT_SKILL * skill_ratio + WEIGHT_WINS * win_w_ratio), 1)

        qualified = (played >= MIN_MATCHES_QUALIFIED) and (races >= MIN_RACES_QUALIFIED)
        win_rate = round((st["wins"] / played * 100.0), 1) if played > 0 else 0.0

        entries.append({
            "player_id": pid,
            "name": st["name"],
            "nickname": st["nickname"],
            "avatar_url": st["avatar_url"],
            "color_hex": st["color_hex"],
            # Core Leaderboard Rating fields
            "rating": rating,
            "skill_elo": int(round(elo_val)),
            "ppr": round(ppr, 2),
            "h2h_dominance": round(beat_ratio * 100.0, 1),
            "weighted_win_rate": round(win_w_ratio * 100.0, 1),
            "qualified": qualified,
            "qualification_progress": {
                "matches": played,
                "min_matches": MIN_MATCHES_QUALIFIED,
                "races": races,
                "min_races": MIN_RACES_QUALIFIED,
            },
            "rating_breakdown": {
                "speed_pts": speed_pts,
                "speed_max": int(round(WEIGHT_SPEED * 100)),
                "speed_pct": round(speed_ratio * 100.0, 1),
                "skill_pts": skill_pts,
                "skill_max": int(round(WEIGHT_SKILL * 100)),
                "skill_pct": round(skill_ratio * 100.0, 1),
                "wins_pts": wins_pts,
                "wins_max": int(round(WEIGHT_WINS * 100)),
                "wins_pct": round(win_w_ratio * 100.0, 1),
            },
            # Legacy / compatibility fields
            "matches_played": played,
            "races_played": races,
            "monthly_races": st["monthly_races"],
            "wins": st["wins"],
            "podiums": st["podiums"],
            "win_rate": win_rate,
            "total_score": round(total_score, 1),
            "avg_score": round(total_score / played, 1) if played > 0 else 0.0,
        })

    # Qualified players first sorted by rating DESC, then unranked by rating DESC
    entries.sort(
        key=lambda x: (
            not x["qualified"],
            -x["rating"],
            -x["ppr"],
            -x["races_played"],
        )
    )

    for idx, entry in enumerate(entries, start=1):
        entry["rank"] = idx

    return entries


def compute_rating_timeline(
    matches_data: List[Dict[str, Any]],
    players_map: Dict[int, Dict[str, Any]],
) -> List[Dict[int, Dict[str, Any]]]:
    """
    Compute cumulative Leaderboard Rating snapshot after each match in chronological order.

    Returns a list aligned 1-to-1 with `matches_data`. Each element maps
    `player_id -> {"rating": float, "skill_elo": int, "ppr": float, "played_in_match": bool}`
    for every player who has debuted on or before that match.
    """
    snapshots: List[Dict[int, Dict[str, Any]]] = []
    race_subset: List[Dict[str, Any]] = []
    seen_pids = set()

    for m in matches_data:
        played_here = {int(r["player_id"]) for r in (m.get("scores") or [])}
        if not is_battle_match(m.get("match_type", "")):
            race_subset.append(m)
            seen_pids.update(played_here)

        if not race_subset:
            snapshots.append({})
            continue

        lb_t = compute_leaderboard_ratings(race_subset, players_map)
        snap: Dict[int, Dict[str, Any]] = {}
        for row in lb_t:
            pid = row["player_id"]
            snap[pid] = {
                "rating": row["rating"],
                "skill_elo": row["skill_elo"],
                "ppr": row["ppr"],
                "qualified": row["qualified"],
                "played_in_match": pid in played_here,
            }
        snapshots.append(snap)

    return snapshots


def compute_player_h2h(
    matches_data: List[Dict[str, Any]],
    player_id: int,
    players_map: Dict[int, Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """Compute direct head-to-head record of `player_id` against every opponent faced."""
    race_matches = [m for m in matches_data if not is_battle_match(m.get("match_type", ""))]
    effective_matches = race_matches if race_matches else matches_data

    records: Dict[int, Dict[str, Any]] = {}

    for m in effective_matches:
        sc_rows = m.get("scores") or []
        by_pid = {int(r["player_id"]): float(r["score"]) for r in sc_rows}
        if player_id not in by_pid:
            continue
        my_score = by_pid[player_id]
        rc = max(1, int(m.get("race_count") or 1))

        for opp_id, opp_score in by_pid.items():
            if opp_id == player_id:
                continue
            if opp_id not in records:
                pinfo = players_map.get(opp_id, {})
                records[opp_id] = {
                    "opponent_id": opp_id,
                    "name": pinfo.get("name", f"Player {opp_id}"),
                    "nickname": pinfo.get("nickname") or "",
                    "avatar_url": pinfo.get("avatar_url"),
                    "color_hex": pinfo.get("color_hex") or "#3b82f6",
                    "matches": 0,
                    "races": 0,
                    "wins": 0,
                    "losses": 0,
                    "ties": 0,
                }
            rec = records[opp_id]
            rec["matches"] += 1
            rec["races"] += rc
            if my_score > opp_score:
                rec["wins"] += 1
            elif my_score < opp_score:
                rec["losses"] += 1
            else:
                rec["ties"] += 1

    result = []
    for rec in records.values():
        total = rec["matches"]
        win_pct = round(((rec["wins"] + 0.5 * rec["ties"]) / total) * 100.0, 1) if total > 0 else 0.0
        rec["win_pct"] = win_pct
        result.append(rec)

    result.sort(key=lambda x: (-x["matches"], -x["win_pct"], x["name"]))
    return result
