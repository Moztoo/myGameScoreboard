from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field


# -----------------------------------------------------------------------------
# Game Models
# -----------------------------------------------------------------------------
class RuleSettingOption(BaseModel):
    id: str
    name: str
    type: str = "select"  # select, text, number
    default: Optional[Any] = None
    options: Optional[List[str]] = None


class PlayerMetricOption(BaseModel):
    id: str
    name: str
    type: str = "number"  # number, string, select
    options: Optional[List[str]] = None


class GameBase(BaseModel):
    id: str
    name: str
    icon: str = "🎮"
    description: Optional[str] = ""
    game_mode: str = "standard"  # standard, racing, board_turn
    scoring_type: str = "points_high"  # points_high, points_low, placement, stars_coins
    default_points_system: List[int] = Field(default_factory=list)
    match_types: List[str] = Field(default_factory=list)
    rule_settings: List[Dict[str, Any]] = Field(default_factory=list)
    player_metrics: List[Dict[str, Any]] = Field(default_factory=list)
    is_active: bool = True


class GameCreate(GameBase):
    pass


class GameUpdate(BaseModel):
    name: Optional[str] = None
    icon: Optional[str] = None
    description: Optional[str] = None
    game_mode: Optional[str] = None
    scoring_type: Optional[str] = None
    default_points_system: Optional[List[int]] = None
    match_types: Optional[List[str]] = None
    rule_settings: Optional[List[Dict[str, Any]]] = None
    player_metrics: Optional[List[Dict[str, Any]]] = None
    is_active: Optional[bool] = None


# -----------------------------------------------------------------------------
# Player Models
# -----------------------------------------------------------------------------
class PlayerBase(BaseModel):
    name: str
    nickname: Optional[str] = None
    email: Optional[str] = None
    color_hex: Optional[str] = "#3b82f6"


class PlayerCreate(PlayerBase):
    pass


class PlayerUpdate(BaseModel):
    name: Optional[str] = None
    nickname: Optional[str] = None
    email: Optional[str] = None
    color_hex: Optional[str] = None


class PlayerResponse(PlayerBase):
    id: int
    avatar_url: Optional[str] = None
    created_at: str
    total_matches: int = 0
    wins: int = 0
    win_rate: float = 0.0


# -----------------------------------------------------------------------------
# Session & Match Models
# -----------------------------------------------------------------------------
class SessionCreate(BaseModel):
    game_id: str
    title: str
    notes: Optional[str] = None
    player_ids: List[int] = Field(default_factory=list)


class SessionUpdate(BaseModel):
    title: Optional[str] = None
    notes: Optional[str] = None
    status: Optional[str] = None  # active, completed
    ended_at: Optional[str] = None
    player_ids: Optional[List[int]] = None


class ActiveMatchDraftInput(BaseModel):
    editing_match_id: Optional[int] = None
    game_mode: str = "standard"
    match_type: str = ""
    selected_player_ids: List[int] = Field(default_factory=list)
    draft_state: Dict[str, Any] = Field(default_factory=dict)


class MatchScoreInput(BaseModel):
    player_id: int
    score: float = 0.0
    rank_position: int = 1
    metrics: Dict[str, Any] = Field(default_factory=dict)


class RaceScoreInput(BaseModel):
    player_id: int
    position: int = 1
    points: float = 0.0


class MatchRaceInput(BaseModel):
    race_number: int
    cup_name: Optional[str] = None
    track_name: str
    class_mode: Optional[str] = None
    scores: List[RaceScoreInput] = Field(default_factory=list)


class TurnPlayerEventInput(BaseModel):
    player_id: int
    turn_order: int = 1
    dice_roll: int = 0
    space_type: str = "blue"  # blue, red, lucky, unlucky, event, item, vs, bowser, bank, star_event, boo, shop
    coins_delta: int = 0
    stars_delta: int = 0
    coins_total: Optional[int] = None
    stars_total: Optional[int] = None
    item_used: Optional[str] = ""
    item_gained: Optional[str] = ""
    item_lost: Optional[str] = ""
    bought_star: bool = False
    stole_star: bool = False
    lost_star: bool = False
    hidden_block: bool = False
    jamboree_buddy: bool = False
    minigame_won: bool = False
    notes: Optional[str] = ""
    turn_stages: Dict[str, Any] = Field(default_factory=dict)


class MatchTurnInput(BaseModel):
    turn_number: int
    minigame_type: Optional[str] = "FFA"
    minigame_name: Optional[str] = ""
    minigame_winners: List[int] = Field(default_factory=list)
    minigame_coins: int = 10
    notes: Optional[str] = ""
    events: List[TurnPlayerEventInput] = Field(default_factory=list)


class BonusStarInput(BaseModel):
    type: str
    player_id: int
    stars: int = 1


class BoardHighlightEventInput(BaseModel):
    event_type: str  # steal_star, steal_coins, bowser, chance_time, loss_star, other
    player_id: int
    target_player_id: Optional[int] = None
    stars: int = 0
    coins: int = 0
    notes: Optional[str] = ""


class MatchCreate(BaseModel):
    match_type: str
    rule_values: Dict[str, Any] = Field(default_factory=dict)
    is_practice: bool = False
    notes: Optional[str] = None
    scores: List[MatchScoreInput] = Field(default_factory=list)
    races: List[MatchRaceInput] = Field(default_factory=list)
    turns: List[MatchTurnInput] = Field(default_factory=list)
    bonus_stars: List[BonusStarInput] = Field(default_factory=list)
    board_events: Optional[List[BoardHighlightEventInput]] = None


class MatchResponse(BaseModel):
    id: int
    session_id: int
    match_number: int
    match_type: str
    rule_values: Dict[str, Any]
    is_practice: bool
    notes: Optional[str]
    played_at: str
    scores: List[Dict[str, Any]] = Field(default_factory=list)


class SessionDetailResponse(BaseModel):
    id: int
    game_id: str
    game_name: str
    game_icon: str
    title: str
    status: str
    started_at: str
    ended_at: Optional[str]
    notes: Optional[str]
    players: List[Dict[str, Any]]
    matches: List[MatchResponse]
    standings: List[Dict[str, Any]]
