import os
import io
import json
import zipfile
import pytest
from pathlib import Path
from fastapi.testclient import TestClient

# Point DATA_DIR to a temporary directory for testing
TEST_DATA_DIR = Path(__file__).resolve().parent / "test_data"
os.environ["DATA_DIR"] = str(TEST_DATA_DIR)

import sys
APP_DIR = Path(__file__).resolve().parent.parent / "app"
sys.path.insert(0, str(APP_DIR))

from main import app
from database import init_db, get_db_connection, DB_PATH, AVATARS_DIR

client = TestClient(app)


@pytest.fixture(autouse=True)
def setup_test_db():
    """Ensure clean test database before each test run."""
    import shutil
    if TEST_DATA_DIR.exists():
        shutil.rmtree(TEST_DATA_DIR)
    TEST_DATA_DIR.mkdir(parents=True, exist_ok=True)
    AVATARS_DIR.mkdir(parents=True, exist_ok=True)
    init_db()
    yield
    # Cleanup after
    if TEST_DATA_DIR.exists():
        shutil.rmtree(TEST_DATA_DIR)


def test_games_seeded_with_mario_kart_8():
    """Verify default games are seeded and Mario Kart 8 has TV settings."""
    res = client.get("/api/games")
    assert res.status_code == 200
    games = res.json()
    assert len(games) >= 4

    mk8 = next((g for g in games if g["id"] == "mario_kart_8"), None)
    assert mk8 is not None
    assert mk8["name"] == "Mario Kart 8 Deluxe"

    # Verify rule settings from the TV screen
    rule_ids = [r["id"] for r in mk8["rule_settings"]]
    assert "clase" in rule_ids
    assert "equipos" in rule_ids
    assert "objetos" in rule_ids
    assert "nivel_cpu" in rule_ids
    assert "vehiculos_cpu" in rule_ids
    assert "pistas" in rule_ids
    assert "carreras" in rule_ids

    # Check that 'Carrera espejo' is an option in 'clase'
    clase_rule = next(r for r in mk8["rule_settings"] if r["id"] == "clase")
    assert "Carrera espejo" in clase_rule["options"]

    # Check 24 carreras and 96 carreras are in 'carreras'
    carreras_rule = next(r for r in mk8["rule_settings"] if r["id"] == "carreras")
    assert "24 carreras" in carreras_rule["options"]
    assert "96 carreras" in carreras_rule["options"]


def test_player_creation_and_avatar_upload():
    """Verify player creation and photo avatar upload."""
    # 1. Create player with email
    res = client.post("/api/players", json={
        "name": "Ricardo Mostalac",
        "nickname": "TARS",
        "email": "ricardo@test.com",
        "color_hex": "#6366f1"
    })
    assert res.status_code == 200
    player = res.json()
    player_id = player["id"]
    assert player["name"] == "Ricardo Mostalac"
    assert player["nickname"] == "TARS"
    assert player["email"] == "ricardo@test.com"

    # 2. Upload avatar
    fake_image_bytes = b"\xFF\xD8\xFF\xE0\x00\x10JFIF" + b"\x00" * 50
    files = {"file": ("avatar.jpg", fake_image_bytes, "image/jpeg")}
    avatar_res = client.post(f"/api/players/{player_id}/avatar", files=files)
    assert avatar_res.status_code == 200
    assert "avatars/player_" in avatar_res.json()["avatar_url"]

    # 3. Retrieve player and verify avatar URL and email
    get_res = client.get(f"/api/players/{player_id}")
    assert get_res.status_code == 200
    assert get_res.json()["avatar_url"] == avatar_res.json()["avatar_url"]
    assert get_res.json()["email"] == "ricardo@test.com"

    # 4. Edit player profile (PUT /api/players/{player_id})
    edit_res = client.put(f"/api/players/{player_id}", json={
        "name": "Ricardo M.",
        "nickname": "Mozto",
        "email": "mozto@test.com",
        "color_hex": "#ef4444"
    })
    assert edit_res.status_code == 200
    updated = edit_res.json()
    assert updated["name"] == "Ricardo M."
    assert updated["nickname"] == "Mozto"
    assert updated["email"] == "mozto@test.com"
    assert updated["color_hex"] == "#ef4444"


def test_session_and_practice_match_filter():
    """Verify session creation, competitive vs practice matches, and leaderboard exclusion."""
    # Create two players
    p1 = client.post("/api/players", json={"name": "Ricardo", "nickname": "TARS", "color_hex": "#6366f1"}).json()
    p2 = client.post("/api/players", json={"name": "Alex", "nickname": "YoshiFan", "color_hex": "#10b981"}).json()

    # Create session
    session = client.post("/api/sessions", json={
        "game_id": "mario_kart_8",
        "title": "Noche de Mario Kart 8",
        "player_ids": [p1["id"], p2["id"]]
    }).json()
    session_id = session["id"]

    # Record Match 1: Competitive Match (Ricardo 1st 140 pts, Alex 2nd 110 pts)
    match1_res = client.post(f"/api/sessions/{session_id}/matches", json={
        "match_type": "Torneo / Copa Completa",
        "rule_values": {
            "clase": "Carrera espejo",
            "equipos": "Sin equipos",
            "objetos": "Normales",
            "carreras": "24 carreras"
        },
        "is_practice": False,
        "scores": [
            {"player_id": p1["id"], "score": 140, "rank_position": 1, "metrics": {"character": "Mario"}},
            {"player_id": p2["id"], "score": 110, "rank_position": 2, "metrics": {"character": "Yoshi"}}
        ]
    })
    assert match1_res.status_code == 200

    # Record Match 2: PRACTICE MATCH (Alex 1st 150 pts, Ricardo 2nd 90 pts)
    match2_res = client.post(f"/api/sessions/{session_id}/matches", json={
        "match_type": "Carrera Individual",
        "rule_values": {"clase": "150cc", "objetos": "Sin objetos"},
        "is_practice": True,  # PRACTICE!
        "scores": [
            {"player_id": p2["id"], "score": 150, "rank_position": 1, "metrics": {"character": "Yoshi"}},
            {"player_id": p1["id"], "score": 90, "rank_position": 2, "metrics": {"character": "Luigi"}}
        ]
    })
    assert match2_res.status_code == 200

    # 1. Global Leaderboard WITHOUT practice (Competitive only)
    lb_comp = client.get("/api/stats/leaderboard?game_id=mario_kart_8&include_practice=false").json()
    assert len(lb_comp) == 2
    # In competitive, Ricardo has 1 win and Alex has 0 wins!
    ricardo_comp = next(p for p in lb_comp if p["player_id"] == p1["id"])
    alex_comp = next(p for p in lb_comp if p["player_id"] == p2["id"])

    assert ricardo_comp["matches_played"] == 1
    assert ricardo_comp["wins"] == 1
    assert ricardo_comp["total_score"] == 140

    assert alex_comp["matches_played"] == 1
    assert alex_comp["wins"] == 0
    assert alex_comp["total_score"] == 110

    # 2. Global Leaderboard WITH practice included
    lb_all = client.get("/api/stats/leaderboard?game_id=mario_kart_8&include_practice=true").json()
    ricardo_all = next(p for p in lb_all if p["player_id"] == p1["id"])
    alex_all = next(p for p in lb_all if p["player_id"] == p2["id"])

    assert ricardo_all["matches_played"] == 2
    assert ricardo_all["wins"] == 1
    assert ricardo_all["total_score"] == 230

    # 3. Test Editing a Match (PUT /api/sessions/matches/{match_id})
    # Change Match 1 score: Ricardo 1st with 160 pts (was 140)
    match1_id = match1_res.json()["matches"][0]["id"]
    edit_res = client.put(f"/api/sessions/matches/{match1_id}", json={
        "match_type": "Torneo / Copa Completa",
        "rule_values": {"clase": "200cc", "carreras": "24 carreras"},
        "is_practice": False,
        "notes": "Corregido puntaje",
        "scores": [
            {"player_id": p1["id"], "score": 160, "rank_position": 1, "metrics": {"character": "Mario"}},
            {"player_id": p2["id"], "score": 110, "rank_position": 2, "metrics": {"character": "Yoshi"}}
        ]
    })
    assert edit_res.status_code == 200
    updated_session = edit_res.json()
    p1_standing = next(st for st in updated_session["standings"] if st["player_id"] == p1["id"])
    assert p1_standing["total_score"] == 250  # 160 (match 1) + 90 (match 2)

    # 4. Test Resuming a Session
    # Finalize session
    res_close = client.put(f"/api/sessions/{session_id}", json={"status": "completed"})
    assert res_close.status_code == 200
    assert res_close.json()["status"] == "completed"
    assert res_close.json()["ended_at"] is not None

    # Resume session
    res_resume = client.put(f"/api/sessions/{session_id}", json={"status": "active"})
    assert res_resume.status_code == 200
    assert res_resume.json()["status"] == "active"
    assert res_resume.json()["ended_at"] is None


def test_mario_kart_auto_ranking():
    """Verify that Mario Kart matches automatically rank players descending by score."""
    p_a = client.post("/api/players", json={"name": "Player Low", "nickname": "Low"}).json()
    p_b = client.post("/api/players", json={"name": "Player Mid", "nickname": "Mid"}).json()
    p_c = client.post("/api/players", json={"name": "Player High", "nickname": "High"}).json()

    session = client.post("/api/sessions", json={
        "game_id": "mario_kart_8",
        "title": "MK8 Auto Ranking Test",
        "player_ids": [p_a["id"], p_b["id"], p_c["id"]]
    }).json()

    # Submit with completely inverted/scrambled rank positions
    # High: 290 pts, Mid: 260 pts, Low: 210 pts
    match_res = client.post(f"/api/sessions/{session['id']}/matches", json={
        "match_type": "Torneo / Copa Completa",
        "rule_values": {"clase": "150cc"},
        "is_practice": False,
        "scores": [
            {"player_id": p_a["id"], "score": 210, "rank_position": 1},  # Intentionally wrong rank
            {"player_id": p_b["id"], "score": 260, "rank_position": 3},  # Intentionally wrong rank
            {"player_id": p_c["id"], "score": 290, "rank_position": 2}   # Intentionally wrong rank
        ]
    })
    assert match_res.status_code == 200
    match = match_res.json()["matches"][0]
    
    # Must be auto-ranked by score descending:
    # 1st place: p_c (290 pts)
    # 2nd place: p_b (260 pts)
    # 3rd place: p_a (210 pts)
    scores = {s["player_id"]: s["rank_position"] for s in match["scores"]}
    assert scores[p_c["id"]] == 1
    assert scores[p_b["id"]] == 2
    assert scores[p_a["id"]] == 3


def test_backup_export_and_import():
    """Verify that export creates a valid ZIP and import restores database and avatars."""
    # Create player and session
    p = client.post("/api/players", json={"name": "Player Export Test", "nickname": "BackupUser"}).json()
    s = client.post("/api/sessions", json={"game_id": "mario_kart_8", "title": "Session to Export", "player_ids": [p["id"]]}).json()

    # Upload avatar file
    files = {"file": ("test.png", b"\x89PNG\r\n\x1a\n" + b"\x00" * 30, "image/png")}
    client.post(f"/api/players/{p['id']}/avatar", files=files)

    # Export backup
    export_res = client.get("/api/backup/export")
    assert export_res.status_code == 200
    assert export_res.headers["content-type"] == "application/zip"

    zip_bytes = export_res.content
    with zipfile.ZipFile(io.BytesIO(zip_bytes), "r") as zf:
        names = zf.namelist()
        assert "scoreboard.db" in names
        assert "manifest.json" in names
        assert any(n.startswith("avatars/") for n in names)

    # Wipe database by reinitializing empty
    import shutil
    shutil.rmtree(TEST_DATA_DIR)
    TEST_DATA_DIR.mkdir(parents=True, exist_ok=True)
    init_db()

    # Verify database is now empty of that player
    players_before = client.get("/api/players").json()
    assert not any(x["name"] == "Player Export Test" for x in players_before)

    # Import backup
    import_files = {"file": ("restore.zip", zip_bytes, "application/zip")}
    import_res = client.post("/api/backup/import", files=import_files)
    assert import_res.status_code == 200
    assert import_res.json()["status"] == "ok"

    # Verify player and session were restored!
    players_after = client.get("/api/players").json()
    restored_player = next((x for x in players_after if x["name"] == "Player Export Test"), None)
    assert restored_player is not None
    assert restored_player["nickname"] == "BackupUser"


def test_email_settings_and_test_trigger():
    """Verify email configuration saving and mock SMTP test delivery."""
    from unittest.mock import MagicMock, patch

    # 1. Fetch initial settings
    get_res = client.get("/api/settings/email")
    assert get_res.status_code == 200
    assert "smtp_host" in get_res.json()

    # 2. Save settings
    save_res = client.post("/api/settings/email", json={
        "smtp_host": "smtp.gmail.com",
        "smtp_port": 587,
        "sender_email": "server@gmail.com",
        "sender_name": "Game Scoreboard Test",
        "smtp_password": "abcd efgh ijkl mnop",
        "use_tls": True
    })
    assert save_res.status_code == 200
    assert save_res.json()["sender_email"] == "server@gmail.com"
    assert save_res.json()["has_password"] is True

    # 3. Create a player with email
    client.post("/api/players", json={
        "name": "Target Player",
        "nickname": "PlayerEmail",
        "email": "friend@gmail.com"
    })

    # 4. Trigger test email with mocked smtplib.SMTP
    with patch("smtplib.SMTP") as mock_smtp_class:
        mock_instance = MagicMock()
        mock_smtp_class.return_value = mock_instance

        # Test sending debug email to a specific target email
        test_res = client.post("/api/settings/email/test", json={
            "target_email": "custom_debug@gmail.com"
        })
        assert test_res.status_code == 200
        data = test_res.json()
        assert data["status"] == "ok"
        assert data["recipient"] == "custom_debug@gmail.com"

        # Verify SMTP interactions
        mock_instance.starttls.assert_called_once()
        mock_instance.login.assert_called_once_with("server@gmail.com", "abcdefghijklmnop")
        mock_instance.sendmail.assert_called_once()

        # Check logs
        logs_res = client.get("/api/settings/email/logs")
        assert logs_res.status_code == 200
        logs = logs_res.json()
        assert any(l["recipient"] == "custom_debug@gmail.com" and l["status"] == "sent" for l in logs)

    # 5. Templates CRUD
    templates_res = client.get("/api/settings/templates")
    assert templates_res.status_code == 200
    assert len(templates_res.json()) >= 1
    
    # Verify Mario Kart banner template
    mk_template = next((t for t in templates_res.json() if t["id"] == "session_mario_kart"), None)
    assert mk_template is not None
    assert mk_template["banner_url"] == "static/img/banner_mario_kart.jpg"
    assert (APP_DIR / "static" / "img" / "banner_mario_kart.jpg").exists()

    t_id = templates_res.json()[0]["id"]

    edit_t = client.put(f"/api/settings/templates/{t_id}", json={
        "name": "Updated Template",
        "subject_template": "New Subject {{session_title}}",
        "banner_url": "static/img/email_banner.jpg",
        "intro_text": "Custom intro",
        "include_podium": True,
        "include_standings": True,
        "include_matches": True,
        "include_metrics": True,
        "footer_text": "Footer"
    })
    assert edit_t.status_code == 200
    assert edit_t.json()["name"] == "Updated Template"

    # 6. Automations CRUD (create, toggle, duplicate, delete)
    auto_create = client.post("/api/settings/automations", json={
        "name": "Auto Mensual",
        "trigger_type": "monthly",
        "content_type": "monthly_summary",
        "template_id": t_id,
        "target_recipients": "all_players",
        "is_active": True
    })
    assert auto_create.status_code == 200
    auto_id = auto_create.json()["id"]

    # Toggle
    toggled = client.post(f"/api/settings/automations/{auto_id}/toggle").json()
    assert toggled["is_active"] == 0

    # Duplicate
    dupe = client.post(f"/api/settings/automations/{auto_id}/duplicate").json()
    assert "Copia" in dupe["name"]

    # Delete
    del_res = client.delete(f"/api/settings/automations/{auto_id}")
    assert del_res.status_code == 200


def test_monthly_mario_kart_template_and_timeline_stats():
    """Verify monthly_mario_kart template existence, /api/stats/timeline, and monthly email render."""
    from email_service import get_email_template, render_monthly_mario_kart_email

    # 1. Template check
    mk_monthly = get_email_template("monthly_mario_kart")
    assert mk_monthly is not None
    assert "Mario Kart" in mk_monthly["name"]
    assert mk_monthly["banner_url"] == "static/img/banner_mario_kart.jpg"

    # 2. Timeline API & Overview & Leaderboard race stats check
    tl_res = client.get("/api/stats/timeline")
    assert tl_res.status_code == 200
    data = tl_res.json()
    assert "timeline" in data
    assert "character_stats" in data
    assert "players" in data
    assert "total_races" in data
    assert "player_races" in data

    ov_res = client.get("/api/stats/overview")
    assert ov_res.status_code == 200
    ov_data = ov_res.json()
    assert "total_races" in ov_data
    assert "monthly_races" in ov_data

    lb_res = client.get("/api/stats/leaderboard")
    assert lb_res.status_code == 200
    lb_data = lb_res.json()
    if lb_data:
        assert "races_played" in lb_data[0]
        assert "monthly_races" in lb_data[0]

    # 3. Monthly email render check
    html, plain, chart_file = render_monthly_mario_kart_email(mk_monthly)
    assert "Mario Kart 8 Deluxe" in html
    assert "cid:tournament_banner" in html
    assert "Resumen Mensual" in plain
    assert "carreras" in html.lower() or "carr." in html.lower()


def test_capture_mode_races_burndown_and_track_analytics():
    """Verify dynamic rule_settings per match_type, race-by-race Capture Mode storage, burndown, and /api/stats/tracks."""
    # 1. Check Mario Kart 8 dynamic rule_settings have match_types and 24 cups
    mk_res = client.get("/api/games/mario_kart_8")
    assert mk_res.status_code == 200
    mk_game = mk_res.json()
    assert "Copa Grand Prix (4 Carreras)" in mk_game["match_types"]
    copa_rule = next((r for r in mk_game["rule_settings"] if r["id"] == "copa"), None)
    assert copa_rule is not None
    assert len(copa_rule["options"]) >= 24

    # 2. Create two players and a session
    p1 = client.post("/api/players", json={"name": "Mozto", "nickname": "Mozto", "color_hex": "#6366f1"}).json()
    p2 = client.post("/api/players", json={"name": "Ray", "nickname": "Ray", "color_hex": "#10b981"}).json()

    sess = client.post("/api/sessions", json={
        "game_id": "mario_kart_8",
        "title": "Noche de Copa Champiñón",
        "player_ids": [p1["id"], p2["id"]]
    }).json()

    # 3. Record a 4-race Grand Prix match using Capture Mode races payload
    races_payload = [
        {
            "race_number": 1,
            "cup_name": "🍄 Copa Champiñón",
            "track_name": "Estadio Mario Kart",
            "class_mode": "150cc",
            "scores": [
                {"player_id": p1["id"], "position": 1, "points": 15},
                {"player_id": p2["id"], "position": 2, "points": 12}
            ]
        },
        {
            "race_number": 2,
            "cup_name": "🍄 Copa Champiñón",
            "track_name": "Parque Acuático",
            "class_mode": "150cc",
            "scores": [
                {"player_id": p1["id"], "position": 2, "points": 12},
                {"player_id": p2["id"], "position": 1, "points": 15}
            ]
        },
        {
            "race_number": 3,
            "cup_name": "🍄 Copa Champiñón",
            "track_name": "Barranco Goloso",
            "class_mode": "150cc",
            "scores": [
                {"player_id": p1["id"], "position": 1, "points": 15},
                {"player_id": p2["id"], "position": 3, "points": 10}
            ]
        },
        {
            "race_number": 4,
            "cup_name": "🍄 Copa Champiñón",
            "track_name": "Ruinas Roca Picuda",
            "class_mode": "150cc",
            "scores": [
                {"player_id": p1["id"], "position": 1, "points": 15},
                {"player_id": p2["id"], "position": 2, "points": 12}
            ]
        }
    ]

    match_res = client.post(f"/api/sessions/{sess['id']}/matches", json={
        "match_type": "Copa Grand Prix (4 Carreras)",
        "rule_values": {"clase": "150cc", "copa": "🍄 Copa Champiñón"},
        "is_practice": False,
        "scores": [
            {"player_id": p1["id"], "score": 0, "rank_position": 1, "metrics": {"character": "Shy Guy"}},
            {"player_id": p2["id"], "score": 0, "rank_position": 2, "metrics": {"character": "Peach"}}
        ],
        "races": races_payload
    })
    assert match_res.status_code == 200
    updated_sess = match_res.json()
    assert len(updated_sess["matches"]) == 1
    saved_match = updated_sess["matches"][0]
    assert saved_match["race_count"] == 4
    assert len(saved_match["races"]) == 4

    # Verify auto-summed scores (p1 = 15+12+15+15 = 57, p2 = 12+15+10+12 = 49)
    s1 = next(s for s in saved_match["scores"] if s["player_id"] == p1["id"])
    s2 = next(s for s in saved_match["scores"] if s["player_id"] == p2["id"])
    assert s1["score"] == 57.0
    assert s1["rank_position"] == 1
    assert s2["score"] == 49.0
    assert s2["rank_position"] == 2

    # Verify cumulative burndown points on race 4
    r4_p1 = next(rs for rs in saved_match["races"][3]["scores"] if rs["player_id"] == p1["id"])
    assert r4_p1["cumulative_points"] == 57.0

    # 4. Verify /api/stats/tracks analytics endpoint
    trk_res = client.get("/api/stats/tracks?game_id=mario_kart_8")
    assert trk_res.status_code == 200
    trk_data = trk_res.json()
    assert "track_stats" in trk_data
    assert "class_stats" in trk_data
    assert len(trk_data["track_stats"]) >= 4
    estadio = next(t for t in trk_data["track_stats"] if t["track_name"] == "Estadio Mario Kart")
    assert estadio["best_player"] is not None
    assert estadio["worst_player"] is not None
    assert estadio["best_player"]["best_position"] == 1
    assert estadio["worst_player"]["worst_position"] == 2
    assert len(estadio["races_history"]) >= 1
    assert any(c["class_mode"] == "150cc" for c in trk_data["class_stats"])

    # 5. Verify /api/changelog and Mario Kart 8 Deluxe local icons (characters, cups, tracks)
    cl_res = client.get("/api/changelog")
    assert cl_res.status_code == 200
    cl_data = cl_res.json()
    assert cl_data["version"] == app.version
    assert "1.8.2" in cl_data["changelog"]

    char_icon = client.get("/static/img/mk8/characters/mario.png")
    assert char_icon.status_code == 200
    cup_icon = client.get("/static/img/mk8/cups/cup_01.png")
    assert cup_icon.status_code == 200
    track_icon = client.get("/static/img/mk8/tracks/c01_t01_mario_kart_stadium.png")
    assert track_icon.status_code == 200


def test_leaderboard_rating_normalization_timeline_and_player_profile():
    """Verify normalized Leaderboard Rating, qualification threshold, rating timeline, and player profile endpoint."""
    p1 = client.post("/api/players", json={"name": "Mozto", "nickname": "Mozto", "color_hex": "#ef4444"}).json()
    p2 = client.post("/api/players", json={"name": "Ray", "nickname": "Ray", "color_hex": "#3b82f6"}).json()
    p3 = client.post("/api/players", json={"name": "Mike", "nickname": "Mike", "color_hex": "#06b6d4"}).json()

    sess = client.post("/api/sessions", json={
        "game_id": "mario_kart_8",
        "title": "Copa Rating Test",
        "player_ids": [p1["id"], p2["id"], p3["id"]]
    }).json()
    sid = sess["id"]

    # Match 1: Long 24-race cup won by Mozto (all 3 players)
    client.post(f"/api/sessions/{sid}/matches", json={
        "match_type": "Torneo / Copa Completa",
        "rule_values": {"clase": "Carrera espejo", "carreras": "24 carreras"},
        "is_practice": False,
        "scores": [
            {"player_id": p1["id"], "score": 300, "rank_position": 1, "metrics": {"character": "Shy Guy"}},
            {"player_id": p2["id"], "score": 260, "rank_position": 2, "metrics": {"character": "Peach"}},
            {"player_id": p3["id"], "score": 210, "rank_position": 3, "metrics": {"character": "Yoshi"}}
        ]
    })

    # Match 2 & 3: Two short 4-race cups won by Ray vs Mozto (Mike absent)
    for _ in range(2):
        client.post(f"/api/sessions/{sid}/matches", json={
            "match_type": "Torneo / Copa Completa",
            "rule_values": {"clase": "Carrera espejo", "carreras": "4 carreras"},
            "is_practice": False,
            "scores": [
                {"player_id": p2["id"], "score": 52, "rank_position": 1, "metrics": {"character": "Peach"}},
                {"player_id": p1["id"], "score": 48, "rank_position": 2, "metrics": {"character": "Shy Guy"}}
            ]
        })

    # 1. Leaderboard Rating checks
    lb = client.get("/api/stats/leaderboard?game_id=mario_kart_8").json()
    assert len(lb) == 3

    by_id = {r["player_id"]: r for r in lb}
    # Mozto & Ray have 3 matches and 32 races -> qualified; Mike has 1 match / 24 races -> unqualified
    assert by_id[p1["id"]]["qualified"] is True
    assert by_id[p2["id"]]["qualified"] is True
    assert by_id[p3["id"]]["qualified"] is False
    # Unqualified player must appear after qualified players
    assert lb[-1]["player_id"] == p3["id"]
    # Mozto's 24-race win + higher PPR (396/32=12.38 vs 364/32=11.38) keeps Mozto #1 over Ray's two 4-race wins
    assert lb[0]["player_id"] == p1["id"]
    assert by_id[p1["id"]]["rating"] > by_id[p2["id"]]["rating"]
    assert "rating_breakdown" in by_id[p1["id"]]

    # 2. Timeline includes per-match ratings
    tl = client.get("/api/stats/timeline?game_id=mario_kart_8").json()
    assert len(tl["timeline"]) == 3
    last_point = tl["timeline"][-1]
    assert "ratings" in last_point
    assert str(p1["id"]) in last_point["ratings"]
    assert last_point["ratings"][str(p3["id"])]["played_in_match"] is False

    # 3. Player profile endpoint
    prof = client.get(f"/api/stats/player/{p1['id']}?game_id=mario_kart_8").json()
    assert prof["player"]["player_id"] == p1["id"]
    assert prof["player"]["favorite_character"] == "Shy Guy"
    assert len(prof["rating_history"]) == 3
    assert len(prof["h2h_records"]) == 2
    assert len(prof["recent_matches"]) == 3
    bd = prof["rating_breakdown"]
    assert abs((bd["speed_pts"] + bd["skill_pts"] + bd["wins_pts"]) - prof["player"]["rating"]) <= 0.2


def test_match_cup_detail_evolution():
    """Verify /api/stats/match/{match_id} returns race-by-race positions, cumulative points, standings stats, and lead changes."""
    p1 = client.post("/api/players", json={"name": "Mozto", "nickname": "Mozto", "color_hex": "#ef4444"}).json()
    p2 = client.post("/api/players", json={"name": "Ray", "nickname": "Ray", "color_hex": "#3b82f6"}).json()

    sess = client.post("/api/sessions", json={
        "game_id": "mario_kart_8",
        "title": "Copa Evolución",
        "player_ids": [p1["id"], p2["id"]]
    }).json()
    sid = sess["id"]

    # 3 races where Ray leads R1, Mozto takes lead in R2 and holds R3
    races = [
        {"race_number": 1, "cup_name": "🍄 Copa Champiñón", "track_name": "Estadio Mario Kart", "class_mode": "Carrera espejo", "scores": [
            {"player_id": p2["id"], "position": 1, "points": 15},
            {"player_id": p1["id"], "position": 3, "points": 10},
        ]},
        {"race_number": 2, "cup_name": "🍄 Copa Champiñón", "track_name": "Parque Acuático", "class_mode": "Carrera espejo", "scores": [
            {"player_id": p1["id"], "position": 1, "points": 15},
            {"player_id": p2["id"], "position": 4, "points": 9},
        ]},
        {"race_number": 3, "cup_name": "🍄 Copa Champiñón", "track_name": "Barranco Goloso", "class_mode": "Carrera espejo", "scores": [
            {"player_id": p1["id"], "position": 1, "points": 15},
            {"player_id": p2["id"], "position": 2, "points": 12},
        ]},
    ]
    res = client.post(f"/api/sessions/{sid}/matches", json={
        "match_type": "Torneo / Copa Completa",
        "rule_values": {"clase": "Carrera espejo", "carreras": "3 carreras"},
        "is_practice": False,
        "scores": [
            {"player_id": p1["id"], "score": 0, "rank_position": 1, "metrics": {"character": "Shy Guy"}},
            {"player_id": p2["id"], "score": 0, "rank_position": 2, "metrics": {"character": "Peach"}},
        ],
        "races": races,
    })
    assert res.status_code == 200
    match_id = res.json()["matches"][0]["id"]

    detail_res = client.get(f"/api/stats/match/{match_id}")
    assert detail_res.status_code == 200
    d = detail_res.json()

    assert d["match"]["id"] == match_id
    assert d["match"]["has_races"] is True
    assert d["match"]["recorded_races_count"] == 3
    assert len(d["races"]) == 3
    assert len(d["standings"]) == 2

    # Mozto finished 1st with 40 pts (10+15+15), 2 first places, streak 2
    s_mozto = d["standings"][0]
    assert s_mozto["player_id"] == p1["id"]
    assert s_mozto["score"] == 40.0
    assert s_mozto["first_places"] == 2
    assert s_mozto["best_streak_1st"] == 2

    # Lead changed from Ray (R1: 15 vs 10) to Mozto (R2: 25 vs 24)
    assert len(d["lead_changes"]) == 2
    assert d["lead_changes"][0]["race_number"] == 1
    assert d["lead_changes"][1]["race_number"] == 2
    assert "Mozto" in d["lead_changes"][1]["leaders"]

    # Check recent_matches exposes has_races flag
    rm = client.get("/api/stats/recent_matches?limit=5").json()
    assert rm[0]["id"] == match_id
    assert rm[0]["has_races"] is True

    # Check player cards (/api/players) and player profile (/api/stats/player/{id}) include best_tracks
    players_list = client.get("/api/players").json()
    p1_card = next(x for x in players_list if x["id"] == p1["id"])
    assert len(p1_card["best_tracks"]) == 3
    assert p1_card["best_tracks"][0]["avg_points"] == 15.0

    p1_prof = client.get(f"/api/stats/player/{p1['id']}?game_id=mario_kart_8").json()
    assert len(p1_prof["best_tracks"]) == 3
    assert p1_prof["best_tracks"][0]["wins"] == 1


def test_achievements_and_exclusive_stealable_titles():
    """Verify permanent achievements, progress tracking, and stealable exclusive titles (1 holder each)."""
    p1 = client.post("/api/players", json={"name": "Mozto", "nickname": "Mozto", "color_hex": "#ef4444"}).json()
    p2 = client.post("/api/players", json={"name": "Gabo", "nickname": "Gabo", "color_hex": "#22c55e"}).json()

    sess = client.post("/api/sessions", json={
        "game_id": "mario_kart_8",
        "title": "Copa Logros",
        "player_ids": [p1["id"], p2["id"]]
    }).json()
    sid = sess["id"]

    # Cup 1 (4 races): Mozto wins 3 in a row (Imparable!), Gabo finishes 12th on R3 then 1st on R4 (Blue Shell + Phoenix!)
    # Scores: Mozto = 15+15+15+10 = 55, Gabo = 12+12+1+15 = 40 (wait: make it close by 3 pts -> Mozto 15+15+15+8=53, Gabo 12+12+1+15=40 -> diff 13)
    races_1 = [
        {"race_number": 1, "cup_name": "🍄 Copa Champiñón", "track_name": "Estadio Mario Kart", "class_mode": "150cc", "scores": [
            {"player_id": p1["id"], "position": 1, "points": 15},
            {"player_id": p2["id"], "position": 2, "points": 12},
        ]},
        {"race_number": 2, "cup_name": "🍄 Copa Champiñón", "track_name": "Parque Acuático", "class_mode": "150cc", "scores": [
            {"player_id": p1["id"], "position": 1, "points": 15},
            {"player_id": p2["id"], "position": 2, "points": 12},
        ]},
        {"race_number": 3, "cup_name": "🍄 Copa Champiñón", "track_name": "Barranco Goloso", "class_mode": "150cc", "scores": [
            {"player_id": p1["id"], "position": 1, "points": 15},
            {"player_id": p2["id"], "position": 12, "points": 1},
        ]},
        {"race_number": 4, "cup_name": "🍄 Copa Champiñón", "track_name": "Ruinas Roca Picuda", "class_mode": "150cc", "scores": [
            {"player_id": p2["id"], "position": 1, "points": 15},
            {"player_id": p1["id"], "position": 4, "points": 9},
        ]},
    ]
    client.post(f"/api/sessions/{sid}/matches", json={
        "match_type": "Torneo / Copa Completa",
        "rule_values": {"clase": "150cc", "carreras": "4 carreras"},
        "is_practice": False,
        "scores": [
            {"player_id": p1["id"], "score": 0, "rank_position": 1, "metrics": {"character": "Shy Guy"}},
            {"player_id": p2["id"], "score": 0, "rank_position": 2, "metrics": {"character": "Toad"}},
        ],
        "races": races_1,
    })

    # Verify titles after Cup 1
    titles_1 = client.get("/api/stats/titles?game_id=mario_kart_8").json()["titles"]
    t_map_1 = {t["id"]: t for t in titles_1}
    assert t_map_1["reigning_champ"]["holder_id"] == p1["id"]
    assert t_map_1["streak_holder"]["holder_id"] == p1["id"]
    assert t_map_1["comeback_king"]["holder_id"] == p2["id"]

    # Cup 2 (2 races): Gabo steals 'Campeón Vigente' by 2 points (Photo Finish + Almost Champ for Mozto!)
    client.post(f"/api/sessions/{sid}/matches", json={
        "match_type": "Torneo / Copa Completa",
        "rule_values": {"clase": "150cc", "carreras": "2 carreras"},
        "is_practice": False,
        "scores": [
            {"player_id": p2["id"], "score": 27, "rank_position": 1, "metrics": {"character": "Toad"}},
            {"player_id": p1["id"], "score": 25, "rank_position": 2, "metrics": {"character": "Shy Guy"}},
        ],
    })

    titles_2 = client.get("/api/stats/titles?game_id=mario_kart_8").json()["titles"]
    t_map_2 = {t["id"]: t for t in titles_2}
    # Gabo stole reigning_champ from Mozto!
    assert t_map_2["reigning_champ"]["holder_id"] == p2["id"]

    # Verify achievements in /api/stats/player/{id}
    p1_prof = client.get(f"/api/stats/player/{p1['id']}?game_id=mario_kart_8").json()
    p1_ach = {a["id"]: a for a in p1_prof["achievements"]}
    assert p1_ach["unstoppable"]["unlocked"] is True
    assert p1_ach["almost_champ"]["unlocked"] is True
    assert p1_ach["centurion"]["unlocked"] is False
    assert p1_ach["centurion"]["progress"] == 6

    p2_prof = client.get(f"/api/stats/player/{p2['id']}?game_id=mario_kart_8").json()
    p2_ach = {a["id"]: a for a in p2_prof["achievements"]}
    assert p2_ach["phoenix"]["unlocked"] is True
    assert p2_ach["blue_shell"]["unlocked"] is True
    assert p2_ach["photo_finish"]["unlocked"] is True

    # Verify /api/players exposes exclusive_titles and achievements_summary
    players_res = client.get("/api/players").json()
    gabo_card = next(x for x in players_res if x["id"] == p2["id"])
    assert gabo_card["achievements_summary"]["unlocked_count"] >= 4
    assert any(t["id"] == "reigning_champ" for t in gabo_card["exclusive_titles"])


def test_mario_kart_96_races_support_and_db_upgrade():
    """Verify 96 carreras is parsed accurately and init_db upgrades older DBs missing the option."""
    import json
    from database import get_db_connection, get_match_race_count, init_db

    assert get_match_race_count({"carreras": "96 carreras"}, "Torneo / Copa Completa") == 96

    # Simulate an existing DB where mario_kart_8 rule_settings only goes up to 48 carreras
    conn = get_db_connection()
    row = conn.execute("SELECT rule_settings_json FROM games WHERE id = 'mario_kart_8'").fetchone()
    rules = json.loads(row["rule_settings_json"])
    for r in rules:
        if r.get("id") == "carreras":
            r["options"] = [o for o in r["options"] if o != "96 carreras"]
    conn.execute("UPDATE games SET rule_settings_json = ? WHERE id = 'mario_kart_8'", (json.dumps(rules),))
    conn.commit()
    conn.close()

    # Running init_db should automatically restore "96 carreras"
    init_db()

    res = client.get("/api/games")
    assert res.status_code == 200
    mk8 = next(g for g in res.json() if g["id"] == "mario_kart_8")
    carreras_rule = next(r for r in mk8["rule_settings"] if r["id"] == "carreras")
    assert "96 carreras" in carreras_rule["options"]


def test_session_email_elo_charts_player_card_and_resend_mocked():
    """Verify new session email template (Elo, Lugares vs Carreras chart, Player Card) and resend endpoint without sending any real email."""
    from unittest.mock import patch
    import email_service

    # 1. Create two players with emails
    p1 = client.post("/api/players", json={
        "name": "Piloto Uno",
        "nickname": "P1",
        "email": "p1@example.test",
        "color_hex": "#6366f1",
    }).json()
    p2 = client.post("/api/players", json={
        "name": "Piloto Dos",
        "nickname": "P2",
        "email": "p2@example.test",
        "color_hex": "#10b981",
    }).json()

    # 2. Create a Mario Kart session with race-by-race capture data
    sess = client.post("/api/sessions", json={
        "game_id": "mario_kart_8",
        "title": "Torneo Elo & Gráficas",
        "player_ids": [p1["id"], p2["id"]],
    }).json()

    races_payload = [
        {"race_number": 1, "cup_name": "🍄 Copa Champiñón", "track_name": "Estadio Mario Kart", "class_mode": "150cc", "scores": [
            {"player_id": p1["id"], "position": 1, "points": 15},
            {"player_id": p2["id"], "position": 4, "points": 9},
        ]},
        {"race_number": 2, "cup_name": "🍄 Copa Champiñón", "track_name": "Parque Acuático", "class_mode": "150cc", "scores": [
            {"player_id": p1["id"], "position": 3, "points": 10},
            {"player_id": p2["id"], "position": 1, "points": 15},
        ]},
        {"race_number": 3, "cup_name": "🍄 Copa Champiñón", "track_name": "Barranco Goloso", "class_mode": "150cc", "scores": [
            {"player_id": p1["id"], "position": 2, "points": 12},
            {"player_id": p2["id"], "position": 6, "points": 7},
        ]},
    ]
    m_res = client.post(f"/api/sessions/{sess['id']}/matches", json={
        "match_type": "Torneo / Copa Completa",
        "rule_values": {"clase": "150cc", "carreras": "3 carreras"},
        "is_practice": False,
        "scores": [
            {"player_id": p1["id"], "score": 37, "rank_position": 1, "metrics": {"character": "Yoshi"}},
            {"player_id": p2["id"], "score": 31, "rank_position": 2, "metrics": {"character": "Toad"}},
        ],
        "races": races_payload,
    })
    assert m_res.status_code == 200

    # 3. Call POST /api/sessions/{id}/resend-email with send_mime_message mocked (NO real SMTP sent)
    captured_calls = []

    def _fake_send_mime_message(**kwargs):
        captured_calls.append(kwargs)
        return {"status": "ok", "recipients": kwargs.get("recipients", [])}

    with patch.object(email_service, "send_mime_message", side_effect=_fake_send_mime_message):
        r_res = client.post(f"/api/sessions/{sess['id']}/resend-email")
        assert r_res.status_code == 200
        payload = r_res.json()
        assert payload["status"] == "ok"
        assert payload["sent_count"] == 2
        assert payload["personalized_count"] == 2

    assert len(captured_calls) == 2

    # Verify each recipient got personalized Player Card, Elo data, and inline chart images
    by_email = {c["recipients"][0]: c for c in captured_calls}
    assert "p1@example.test" in by_email
    assert "p2@example.test" in by_email

    match_id = m_res.json()["id"]
    match_chart_cid = f"match_{match_id}_positions_chart"

    for em, expected_name in [("p1@example.test", "Piloto Uno"), ("p2@example.test", "Piloto Dos")]:
        call = by_email[em]
        html = call["html_body"]
        imgs = call["extra_inline_images"]

        assert "Tu Tarjeta de Jugador" in html
        assert expected_name in html
        assert "Skill Elo" in html
        assert "Rating" in html
        assert f"cid:{match_chart_cid}" in html
        assert "C1:</strong>" not in html  # Race chips replaced by per-match plot
        assert "cid:session_points_chart" in html
        assert match_chart_cid in imgs and imgs[match_chart_cid].exists()
        assert "session_points_chart" in imgs and imgs["session_points_chart"].exists()
        assert call["trigger_type"] == "manual_resend"


def test_mario_party_games_seeded_and_custom_board_game():
    """Verify Mario Party Superstars & Jamboree are seeded with board_turn mode and custom games work."""
    res = client.get("/api/games")
    assert res.status_code == 200
    games = {g["id"]: g for g in res.json()}

    assert "mario_party_superstars" in games
    assert "mario_party_jamboree" in games
    assert "ea_fc" not in games
    assert "halo_infinite" not in games
    assert games["mario_party_superstars"]["game_mode"] == "board_turn"
    assert games["mario_party_jamboree"]["game_mode"] == "board_turn"
    assert games["mario_kart_8"]["game_mode"] == "racing"

    # Check boards and characters
    ss_rules = {r["id"]: r for r in games["mario_party_superstars"]["rule_settings"]}
    assert "tablero" in ss_rules and len(ss_rules["tablero"]["options"]) == 5
    jb_rules = {r["id"]: r for r in games["mario_party_jamboree"]["rule_settings"]}
    assert "tablero" in jb_rules and len(jb_rules["tablero"]["options"]) == 7

    jb_chars = games["mario_party_jamboree"]["player_metrics"][0]["options"]
    assert "Pauline" in jb_chars and "Ninji" in jb_chars and len(jb_chars) == 22

    # Create a custom board_turn game
    create_res = client.post("/api/games", json={
        "id": "mario_party_custom_test",
        "name": "Mario Party Custom",
        "icon": "🎲",
        "description": "Custom board test",
        "game_mode": "board_turn",
        "scoring_type": "stars_coins",
        "match_types": ["Tablero Especial"],
    })
    assert create_res.status_code == 200
    custom = create_res.json()
    assert custom["game_mode"] == "board_turn"
    assert any(r["id"] == "turnos" for r in custom["rule_settings"])


def test_mario_party_turn_by_turn_match_and_leaderboard():
    """Test creating a Mario Party Jamboree session, recording turn-by-turn events, bonus stars, leaderboard & board analytics."""
    p1 = client.post("/api/players", json={"name": "Mario Player", "nickname": "MP1", "color_hex": "#ef4444"}).json()
    p2 = client.post("/api/players", json={"name": "Luigi Player", "nickname": "MP2", "color_hex": "#22c55e"}).json()

    sess_res = client.post("/api/sessions", json={
        "game_id": "mario_party_jamboree",
        "title": "Noche de Jamboree",
        "player_ids": [p1["id"], p2["id"]],
    })
    assert sess_res.status_code == 200
    sess = sess_res.json()
    assert sess["game_mode"] == "board_turn"

    # Record a 3-turn match with dice, spaces, items, stars, coins, minigames & bonus stars
    turns_payload = [
        {
            "turn_number": 1,
            "minigame_type": "FFA",
            "minigame_name": "Domination",
            "minigame_winners": [p1["id"]],
            "minigame_coins": 10,
            "events": [
                {
                    "player_id": p1["id"],
                    "turn_order": 1,
                    "dice_roll": 8,
                    "space_type": "blue",
                    "coins_delta": 3,
                    "stars_delta": 0,
                    "item_gained": "Doble Dado",
                },
                {
                    "player_id": p2["id"],
                    "turn_order": 2,
                    "dice_roll": 4,
                    "space_type": "red",
                    "coins_delta": -3,
                    "stars_delta": 0,
                },
            ],
        },
        {
            "turn_number": 2,
            "minigame_type": "FFA",
            "minigame_name": "Hot Rope Jump",
            "minigame_winners": [p2["id"]],
            "minigame_coins": 10,
            "events": [
                {
                    "player_id": p1["id"],
                    "turn_order": 1,
                    "dice_roll": 14,
                    "space_type": "lucky",
                    "coins_delta": -13,  # -20 for star + 7 lucky
                    "stars_delta": 1,
                    "item_used": "Doble Dado",
                    "bought_star": True,
                },
                {
                    "player_id": p2["id"],
                    "turn_order": 2,
                    "dice_roll": 9,
                    "space_type": "item",
                    "coins_delta": 5,
                    "stars_delta": 0,
                    "item_gained": "Tubería Dorada",
                    "jamboree_buddy": True,
                },
            ],
        },
        {
            "turn_number": 3,
            "minigame_type": "Duelo",
            "minigame_name": "Duelo Final",
            "minigame_winners": [p2["id"]],
            "minigame_coins": 10,
            "events": [
                {
                    "player_id": p1["id"],
                    "turn_order": 1,
                    "dice_roll": 5,
                    "space_type": "bowser",
                    "coins_delta": -5,
                    "stars_delta": 0,
                    "item_lost": "Champiñón",
                },
                {
                    "player_id": p2["id"],
                    "turn_order": 2,
                    "dice_roll": 7,
                    "space_type": "blue",
                    "coins_delta": -17,  # -20 star + 3 blue
                    "stars_delta": 1,
                    "item_used": "Tubería Dorada",
                    "bought_star": True,
                },
            ],
        },
    ]

    match_res = client.post(f"/api/sessions/{sess['id']}/matches", json={
        "match_type": "Tablero Mario Party (Reglas Party)",
        "rule_values": {"tablero": "🏝️ Laguna Goomba", "turnos": "15 turnos"},
        "is_practice": False,
        "notes": "Partida de prueba turno a turno",
        "scores": [
            {"player_id": p1["id"], "score": 0, "rank_position": 1, "metrics": {"character": "Mario"}},
            {"player_id": p2["id"], "score": 0, "rank_position": 2, "metrics": {"character": "Pauline"}},
        ],
        "turns": turns_payload,
        "bonus_stars": [
            {"type": "Estrella de Minijuegos", "player_id": p2["id"], "stars": 1},
        ],
    })
    assert match_res.status_code == 200
    updated = match_res.json()
    assert len(updated["matches"]) == 1
    m = updated["matches"][0]
    assert len(m["turns"]) == 3
    assert m["turn_count"] == 3

    # p2 should win: 1 bought star + 1 bonus star = 2 stars; p1 has 1 star
    scores_by_pid = {sc["player_id"]: sc for sc in m["scores"]}
    assert scores_by_pid[p2["id"]]["rank_position"] == 1
    assert scores_by_pid[p2["id"]]["metrics"]["stars"] == 2
    assert scores_by_pid[p2["id"]]["metrics"]["bonus_stars"] == 1
    assert scores_by_pid[p2["id"]]["metrics"]["character"] == "Pauline"
    assert scores_by_pid[p2["id"]]["metrics"]["minigames_won"] == 2

    assert scores_by_pid[p1["id"]]["rank_position"] == 2
    assert scores_by_pid[p1["id"]]["metrics"]["stars"] == 1
    assert scores_by_pid[p1["id"]]["metrics"]["items_used"] == 1
    assert scores_by_pid[p1["id"]]["metrics"]["items_lost"] == 1
    assert scores_by_pid[p1["id"]]["metrics"]["avg_dice"] == 9.0  # (8 + 14 + 5) / 3

    # Verify Mario Party dedicated Leaderboard
    lb_res = client.get("/api/stats/leaderboard?game_id=mario_party_jamboree")
    assert lb_res.status_code == 200
    lb = lb_res.json()
    assert len(lb) == 2
    assert lb[0]["leaderboard_mode"] == "board_turn"
    assert lb[0]["player_id"] == p2["id"]
    assert lb[0]["total_stars"] == 2
    assert lb[0]["wins"] == 1

    # Verify Board Analytics endpoint
    ba_res = client.get("/api/stats/board-analytics?game_id=mario_party_jamboree")
    assert ba_res.status_code == 200
    ba = ba_res.json()
    assert ba["total_turn_events"] == 6
    assert len(ba["boards"]) == 1
    assert ba["boards"][0]["board_name"] == "🏝️ Laguna Goomba"
    assert ba["boards"][0]["leader"]["player_id"] == p2["id"]
    assert len(ba["space_distribution"]) >= 4
    assert any(it["item"] == "Doble Dado" for it in ba["top_items_used"])


def test_mario_party_turn_stages_and_cross_player_steal():
    """Verify 5-stage turn_stages_json persistence, custom turn_order, double dice, mid_events, and Boo Bell cross-player star steal."""
    p1 = client.post("/api/players", json={"name": "Peach Fan", "nickname": "PF1", "color_hex": "#ec4899"}).json()
    p2 = client.post("/api/players", json={"name": "Bowser Fan", "nickname": "BF2", "color_hex": "#f59e0b"}).json()

    sess = client.post("/api/sessions", json={
        "game_id": "mario_party_superstars",
        "title": "Superstars Etapas Test",
        "player_ids": [p1["id"], p2["id"]],
    }).json()

    # Custom turn order: p2 goes 1st, p1 goes 2nd
    turns_payload = [
        {
            "turn_number": 1,
            "minigame_type": "FFA",
            "minigame_winners": [p1["id"]],
            "minigame_coins": 10,
            "events": [
                {
                    "player_id": p2["id"],
                    "turn_order": 1,
                    "dice_roll": 12,
                    "space_type": "blue",
                    "coins_delta": -10,  # +10 doubles - 3 bank - 20 star + 3 blue
                    "stars_delta": 1,
                    "item_used": "Doble Dado",
                    "bought_star": True,
                    "turn_stages": {
                        "dice_mode": "double",
                        "dice_rolls": [6, 6],
                        "dice_bonus_coins": 10,
                        "mid_events": [
                            {"type": "bank_pay", "label": "Pagó al Banco", "coins_delta": -3, "stars_delta": 0},
                            {"type": "bought_star", "label": "Compró Estrella", "coins_delta": -20, "stars_delta": 1},
                        ],
                        "space_coins_delta": 3,
                    },
                },
                {
                    "player_id": p1["id"],
                    "turn_order": 2,
                    "dice_roll": 5,
                    "space_type": "blue",
                    "coins_delta": 3,
                    "stars_delta": 0,
                    "turn_stages": {"dice_mode": "normal", "dice_rolls": [5], "space_coins_delta": 3},
                },
            ],
        },
        {
            "turn_number": 2,
            "minigame_type": "FFA",
            "minigame_winners": [],
            "minigame_coins": 10,
            "events": [
                {
                    "player_id": p2["id"],
                    "turn_order": 1,
                    "dice_roll": 4,
                    "space_type": "red",
                    "coins_delta": -3,
                    "stars_delta": 0,
                    "turn_stages": {"dice_mode": "normal", "dice_rolls": [4], "space_coins_delta": -3},
                },
                {
                    "player_id": p1["id"],
                    "turn_order": 2,
                    "dice_roll": 7,
                    "space_type": "blue",
                    "coins_delta": -47,  # -50 Boo Bell star steal + 3 blue
                    "stars_delta": 1,
                    "item_used": "Campana de Boo",
                    "stole_star": True,
                    "turn_stages": {
                        "item_effect": {
                            "type": "boo_bell_star",
                            "label": "Campana de Boo → Robó Estrella",
                            "target_player_id": p2["id"],
                            "coins_delta": -50,
                            "stars_delta": 1,
                            "target_coins_delta": 0,
                            "target_stars_delta": -1,
                        },
                        "dice_mode": "normal",
                        "dice_rolls": [7],
                        "space_coins_delta": 3,
                    },
                },
            ],
        },
    ]

    res = client.post(f"/api/sessions/{sess['id']}/matches", json={
        "match_type": "Tablero Mario Party",
        "rule_values": {"tablero": "👻 Tierra del Terror", "turnos": "15 turnos", "turn_order": [p2["id"], p1["id"]]},
        "is_practice": False,
        "scores": [
            {"player_id": p2["id"], "score": 0, "rank_position": 1, "metrics": {"character": "Wario"}},
            {"player_id": p1["id"], "score": 0, "rank_position": 2, "metrics": {"character": "Peach"}},
        ],
        "turns": turns_payload,
    })
    assert res.status_code == 200
    m = res.json()["matches"][0]
    scores_by_pid = {sc["player_id"]: sc for sc in m["scores"]}

    # p1 stole p2's only star on turn 2 -> p1 should have 1 star (rank 1), p2 should have 0 stars (rank 2)!
    assert scores_by_pid[p1["id"]]["metrics"]["stars"] == 1
    assert scores_by_pid[p1["id"]]["rank_position"] == 1
    assert scores_by_pid[p2["id"]]["metrics"]["stars"] == 0
    assert scores_by_pid[p2["id"]]["rank_position"] == 2

    # Verify turn_stages round-tripped intact
    t1_ev_p2 = m["turns"][0]["events"][0]
    assert t1_ev_p2["player_id"] == p2["id"]
    assert t1_ev_p2["turn_order"] == 1
    assert t1_ev_p2["turn_stages"]["dice_rolls"] == [6, 6]
    assert len(t1_ev_p2["turn_stages"]["mid_events"]) == 2


def test_mario_party_vs_and_bowser_multi_player_deltas():
    """Verify VS minigame and Bowser space events apply extra_player_deltas across all players."""
    p1 = client.post("/api/players", json={"name": "VS Uno", "nickname": "V1", "color_hex": "#ef4444"}).json()
    p2 = client.post("/api/players", json={"name": "VS Dos", "nickname": "V2", "color_hex": "#3b82f6"}).json()

    sess = client.post("/api/sessions", json={
        "game_id": "mario_party_jamboree",
        "title": "VS & Bowser Test",
        "player_ids": [p1["id"], p2["id"]],
    }).json()

    # Turn 1: p1 lands on VS space (10 coin stake, 20 pot -> p2 wins +10 net, p1 loses -10 net)
    # Then p2 lands on Bowser space -> Bowser Revolution / Everyone loses -5 coins
    res = client.post(f"/api/sessions/{sess['id']}/matches", json={
        "match_type": "Tablero Mario Party (Reglas Party)",
        "rule_values": {"tablero": "🌋 Fortaleza del Rey Bowser", "turnos": "10 turnos"},
        "scores": [
            {"player_id": p1["id"], "score": 0, "rank_position": 1, "metrics": {"character": "Mario"}},
            {"player_id": p2["id"], "score": 0, "rank_position": 2, "metrics": {"character": "Bowser"}},
        ],
        "turns": [
            {
                "turn_number": 1,
                "minigame_type": "FFA",
                "minigame_name": "Sandwiched (Atrapado)",
                "minigame_winners": [p1["id"]],
                "minigame_coins": 10,
                "events": [
                    {
                        "player_id": p1["id"],
                        "turn_order": 1,
                        "dice_roll": 6,
                        "space_type": "vs",
                        "coins_delta": -10,
                        "stars_delta": 0,
                        "turn_stages": {
                            "vs_event": {"minigame_name": "Dice Duel", "stake": 10},
                            "extra_player_deltas": [{"player_id": p2["id"], "coins_delta": 10, "stars_delta": 0}],
                        },
                    },
                    {
                        "player_id": p2["id"],
                        "turn_order": 2,
                        "dice_roll": 3,
                        "space_type": "bowser",
                        "coins_delta": -5,
                        "stars_delta": 0,
                        "turn_stages": {
                            "bowser_event": {"type": "bowser_minigame", "label": "Bowser MG: Bowser's Claw"},
                            "extra_player_deltas": [{"player_id": p1["id"], "coins_delta": -5, "stars_delta": 0}],
                        },
                    },
                ],
            }
        ],
    })
    assert res.status_code == 200
    m = res.json()["matches"][0]
    by_pid = {sc["player_id"]: sc for sc in m["scores"]}
    # p1: 10 start - 10 VS + 10 minigame - 5 Bowser = 5 coins
    # p2: 10 start + 10 VS - 5 Bowser = 15 coins
    assert by_pid[p1["id"]]["metrics"]["coins"] == 5
    assert by_pid[p2["id"]]["metrics"]["coins"] == 15
    assert by_pid[p2["id"]]["rank_position"] == 1


def test_board_map_custom_background_and_node_calibration():
    """Verify uploading a real board background image, saving calibrated node coords, serving, and deleting."""
    fake_png = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x02\x00\x00\x00\x90wS\xde"
    up_res = client.post(
        "/api/games/board-maps/yoshi_island/background",
        files={"file": ("yoshi.png", io.BytesIO(fake_png), "image/png")},
    )
    assert up_res.status_code == 200
    bg_url = up_res.json()["background_url"]
    assert bg_url == "board-maps/bg_yoshi_island.png"

    # Serve the uploaded image
    img_res = client.get(f"/{bg_url}")
    assert img_res.status_code == 200
    assert img_res.content == fake_png

    # Save calibrated node coordinates
    nodes_res = client.put(
        "/api/games/board-maps/yoshi_island/nodes",
        json={"nodes": {"n0": {"x": 180, "y": 410}, "n1": {"x": 120, "y": 330}}},
    )
    assert nodes_res.status_code == 200
    assert nodes_res.json()["count"] == 2

    # Fetch combined custom board metadata
    meta_res = client.get("/api/games/board-maps/custom")
    assert meta_res.status_code == 200
    meta = meta_res.json()
    assert meta["yoshi_island"]["background_url"] == bg_url
    assert meta["yoshi_island"]["nodes"]["n0"] == {"x": 180, "y": 410}

    # Delete background image
    del_res = client.delete("/api/games/board-maps/yoshi_island/background")
    assert del_res.status_code == 200
    assert client.get(f"/{bg_url}").status_code == 404
    meta_after = client.get("/api/games/board-maps/custom").json()
    assert "background_url" not in meta_after.get("yoshi_island", {})


def test_mario_kart_tie_ranking_metrics_email_and_db_repair():
    """Verify 2-way tie for 1st place sets rank 1, 1, 3 across DB, stats, leaderboard, email, and init_db repair."""
    from database import get_db_connection, init_db
    from email_service import render_session_email, get_email_template

    p1 = client.post("/api/players", json={"name": "TiePlayerA", "nickname": "tie_a"}).json()
    p2 = client.post("/api/players", json={"name": "TiePlayerB", "nickname": "tie_b"}).json()
    p3 = client.post("/api/players", json={"name": "ThirdPlayerC", "nickname": "third_c"}).json()

    sess = client.post("/api/sessions", json={
        "game_id": "mario_kart_8",
        "title": "Copa Empate 1ro",
        "player_ids": [p1["id"], p2["id"], p3["id"]],
    }).json()

    res = client.post(f"/api/sessions/{sess['id']}/matches", json={
        "match_type": "Grand Prix",
        "rule_values": {"clase": "150cc", "carreras": "4 carreras"},
        "scores": [
            {"player_id": p1["id"], "score": 50, "rank_position": 1},
            {"player_id": p2["id"], "score": 50, "rank_position": 2},
            {"player_id": p3["id"], "score": 30, "rank_position": 3},
        ],
    })
    assert res.status_code == 200
    sess_detail = res.json()

    # 1. Match scores have competition ranks (1, 1, 3)
    m = sess_detail["matches"][0]
    ranks_by_pid = {s["player_id"]: s["rank_position"] for s in m["scores"]}
    assert ranks_by_pid[p1["id"]] == 1
    assert ranks_by_pid[p2["id"]] == 1
    assert ranks_by_pid[p3["id"]] == 3

    # 2. Session standings have tie-aware rank & wins
    standings_by_pid = {s["player_id"]: s for s in sess_detail["standings"]}
    assert standings_by_pid[p1["id"]]["rank"] == 1
    assert standings_by_pid[p2["id"]]["rank"] == 1
    assert standings_by_pid[p3["id"]]["rank"] == 3
    assert standings_by_pid[p1["id"]]["wins"] == 1
    assert standings_by_pid[p2["id"]]["wins"] == 1
    assert standings_by_pid[p3["id"]]["wins"] == 0

    # 3. Leaderboard & player endpoints credit both tied winners
    lb = client.get("/api/stats/leaderboard?game_id=mario_kart_8").json()
    lb_by_pid = {e["player_id"]: e for e in lb}
    assert lb_by_pid[p1["id"]]["wins"] == 1
    assert lb_by_pid[p2["id"]]["wins"] == 1
    assert lb_by_pid[p1["id"]]["rating"] == lb_by_pid[p2["id"]]["rating"]
    assert lb_by_pid[p1["id"]]["skill_elo"] == lb_by_pid[p2["id"]]["skill_elo"]

    players = {p["id"]: p for p in client.get("/api/players").json()}
    assert players[p1["id"]]["wins"] == 1
    assert players[p2["id"]]["wins"] == 1

    # 4. Email rendering gives gold medal to both tied 1st-place players and bronze to 3rd
    tpl = get_email_template("session_mario_kart") or {"include_podium": 1, "include_standings": 1, "include_matches": 1, "include_metrics": 1}
    html, _ = render_session_email(sess_detail, tpl)
    assert html.count("🥇") >= 4  # 2 in podium + 2 in standings + 2 in match card
    assert "🥈" not in html
    assert "🥉" in html

    # 5. Simulate legacy corrupted rank_position=2 in DB and verify init_db() repairs it to 1
    conn = get_db_connection()
    conn.execute("UPDATE match_scores SET rank_position = 2 WHERE match_id = ? AND player_id = ?", (m["id"], p2["id"]))
    conn.commit()
    conn.close()

    init_db()
    repaired = client.get(f"/api/sessions/{sess['id']}").json()["matches"][0]
    repaired_ranks = {s["player_id"]: s["rank_position"] for s in repaired["scores"]}
    assert repaired_ranks[p1["id"]] == 1
    assert repaired_ranks[p2["id"]] == 1
    assert repaired_ranks[p3["id"]] == 3


def test_edit_active_session_players_and_subset_per_match():
    """Verify editing an active session (title, notes, players) and selecting a subset of players per match."""
    players = []
    for i in range(1, 7):
        res = client.post("/api/players", json={"name": f"Player {i}", "nickname": f"P{i}"})
        assert res.status_code == 200
        players.append(res.json())

    # Create session with first 4 players
    sess_res = client.post("/api/sessions", json={
        "game_id": "mario_kart_8",
        "title": "Noche Inicial",
        "notes": "Solo 4 al inicio",
        "player_ids": [p["id"] for p in players[:4]],
    })
    assert sess_res.status_code == 200
    sess = sess_res.json()
    assert len(sess["players"]) == 4

    # Edit active session: rename, update notes, add P5 & P6, remove P1
    edit_res = client.put(f"/api/sessions/{sess['id']}", json={
        "title": "Noche Editada",
        "notes": "Llegaron más amigos",
        "player_ids": [p["id"] for p in players[1:6]],  # P2..P6 (5 players)
    })
    assert edit_res.status_code == 200
    updated = edit_res.json()
    assert updated["title"] == "Noche Editada"
    assert updated["notes"] == "Llegaron más amigos"
    updated_pids = {p["id"] for p in updated["players"]}
    assert updated_pids == {p["id"] for p in players[1:6]}

    # Empty player_ids should be rejected
    bad_edit = client.put(f"/api/sessions/{sess['id']}", json={"player_ids": []})
    assert bad_edit.status_code == 400

    # Record a match with only 4 of the 5 session players (P2..P5)
    match_res = client.post(f"/api/sessions/{sess['id']}/matches", json={
        "match_type": "Grand Prix",
        "rule_values": {"clase": "150cc", "carreras": "1 carrera"},
        "scores": [
            {"player_id": players[1]["id"], "score": 15, "rank_position": 1},
            {"player_id": players[2]["id"], "score": 12, "rank_position": 2},
            {"player_id": players[3]["id"], "score": 10, "rank_position": 3},
            {"player_id": players[4]["id"], "score": 9, "rank_position": 4},
        ],
    })
    assert match_res.status_code == 200
    after_match = match_res.json()
    assert len(after_match["matches"]) == 1
    assert len(after_match["matches"][0]["scores"]) == 4
    standings_by_pid = {s["player_id"]: s for s in after_match["standings"]}
    assert standings_by_pid[players[5]["id"]]["matches_played"] == 0
    assert standings_by_pid[players[1]["id"]]["matches_played"] == 1


def test_active_match_draft_persistence_and_cleanup():
    """Verify active match/race drafts persist across requests and are cleared when finalized or discarded."""
    p1 = client.post("/api/players", json={"name": "Draft A", "nickname": "DA"}).json()
    p2 = client.post("/api/players", json={"name": "Draft B", "nickname": "DB"}).json()

    sess = client.post("/api/sessions", json={
        "game_id": "mario_kart_8",
        "title": "Sesión con Draft",
        "player_ids": [p1["id"], p2["id"]],
    }).json()
    sid = sess["id"]

    # Initially no active draft
    assert sess["active_draft"] is None
    list_before = client.get("/api/sessions").json()
    assert next(s for s in list_before if s["id"] == sid)["has_active_draft"] is False

    # Save mid-race draft (Race 2 of 4, partial positions)
    draft_payload = {
        "editing_match_id": None,
        "game_mode": "racing",
        "match_type": "Grand Prix",
        "selected_player_ids": [p1["id"], p2["id"]],
        "draft_state": {
            "totalRaces": 4,
            "currentRaceIdx": 1,
            "matchType": "Grand Prix",
            "ruleValues": {"clase": "150cc", "carreras": "4 carreras"},
            "races": [
                {"race_number": 1, "track_name": "Estadio Mario Kart", "positions": {str(p1["id"]): 1, str(p2["id"]): 2}},
                {"race_number": 2, "track_name": "Parque Acuático", "positions": {str(p1["id"]): 3}},
            ],
        },
    }
    put_res = client.put(f"/api/sessions/{sid}/active-match", json=draft_payload)
    assert put_res.status_code == 200
    saved_draft = put_res.json()["active_draft"]
    assert saved_draft["match_type"] == "Grand Prix"
    assert saved_draft["draft_state"]["currentRaceIdx"] == 1
    assert saved_draft["draft_state"]["races"][1]["positions"][str(p1["id"])] == 3

    # Session detail & list reflect active draft
    sess_with_draft = client.get(f"/api/sessions/{sid}").json()
    assert sess_with_draft["active_draft"] is not None
    assert sess_with_draft["active_draft"]["selected_player_ids"] == [p1["id"], p2["id"]]
    list_during = client.get("/api/sessions").json()
    assert next(s for s in list_during if s["id"] == sid)["has_active_draft"] is True

    # Finalizing the match automatically clears the active draft
    fin_res = client.post(f"/api/sessions/{sid}/matches", json={
        "match_type": "Grand Prix",
        "rule_values": {"clase": "150cc", "carreras": "2 carreras"},
        "races": [
            {
                "race_number": 1,
                "track_name": "Estadio Mario Kart",
                "scores": [
                    {"player_id": p1["id"], "position": 1, "points": 15},
                    {"player_id": p2["id"], "position": 2, "points": 12},
                ],
            },
            {
                "race_number": 2,
                "track_name": "Parque Acuático",
                "scores": [
                    {"player_id": p1["id"], "position": 3, "points": 10},
                    {"player_id": p2["id"], "position": 1, "points": 15},
                ],
            },
        ],
    })
    assert fin_res.status_code == 200
    assert fin_res.json()["active_draft"] is None

    # Also test explicit DELETE /active-match
    client.put(f"/api/sessions/{sid}/active-match", json=draft_payload)
    del_res = client.delete(f"/api/sessions/{sid}/active-match")
    assert del_res.status_code == 200
    assert client.get(f"/api/sessions/{sid}/active-match").json()["active_draft"] is None


def test_send_custom_email_with_mp4_attachment(monkeypatch):
    """Verify POST /api/settings/email/send-custom sends MIME mixed message with binary attachment and logs it."""
    import email_service

    # Configure SMTP in test DATA_DIR
    client.post("/api/settings/email", json={
        "is_enabled": True,
        "smtp_host": "smtp.gmail.com",
        "smtp_port": 587,
        "sender_email": "sender@example.com",
        "sender_name": "Tsentr Scoreboard",
        "smtp_password": "abcd efgh ijkl mnop",
        "use_tls": True,
    })

    sent_calls = []

    class DummySMTP:
        def __init__(self, host, port, timeout=12):
            self.host = host
            self.port = port
            self.timeout = timeout
        def starttls(self):
            pass
        def login(self, user, pw):
            self.user = user
            self.pw = pw
        def sendmail(self, sender, recipients, raw_msg):
            sent_calls.append((sender, recipients, raw_msg, self.timeout))
        def quit(self):
            pass

    monkeypatch.setattr(email_service.smtplib, "SMTP", DummySMTP)

    fake_mp4 = b"\x00\x00\x00\x18ftypmp42" + b"\x01\x02\x03\x04" * 64
    res = client.post(
        "/api/settings/email/send-custom",
        data={
            "recipients": "player@example.com",
            "subject": "Tu Mario Kart Wrapped 2026-27",
            "html_body": "<h1>Hola Piloto</h1><p>Adjunto tu video.</p>",
            "trigger_type": "wrapped_2026",
        },
        files={"attachment": ("wrapped_ray.mp4", fake_mp4, "video/mp4")},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["recipients"] == ["player@example.com"]
    assert body["attachment_count"] == 1

    assert len(sent_calls) == 1
    sender, recipients, raw_msg, timeout = sent_calls[0]
    assert sender == "sender@example.com"
    assert recipients == ["player@example.com"]
    assert timeout == 90
    assert 'filename="wrapped_ray.mp4"' in raw_msg
    assert "Content-Type: video/mp4" in raw_msg

    # Verify it was recorded in email_logs
    logs = client.get("/api/settings/email/logs").json()
    assert any(l["recipient"] == "player@example.com" and l["trigger_type"] == "wrapped_2026" and l["status"] == "sent" for l in logs)
