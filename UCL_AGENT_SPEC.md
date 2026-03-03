# UEFA Champions League 2025/26 — ELO Simulation System

## Comprehensive Specification for an AI Implementation Agent

**Written:** March 1, 2026  
**Based on:** the `smg-cup` school tournament simulation codebase in this workspace  
**Goal:** Extend the existing logic to simulate the 2025/26 UEFA Champions League using real clubs, squad-value-seeded ELO ratings, real match results from this season, and Monte Carlo outcome prediction.

---

## 0. CRITICAL CONTEXT: What the Base Code Already Does (Read This First)

This workspace contains a working tournament simulator for a 16-team school football cup. Before implementing anything new, the agent must deeply understand the existing code so nothing is reinvented unnecessarily. The new project is a **direct evolution** of this codebase — same language (Node.js), same file structure, same core algorithms, heavily adapted.

### File-by-File Breakdown

#### `config.js`

Single source of truth for all tuneable parameters. Exports a `CONFIG` object with:

- `AVERAGE_GOALS_PER_MATCH` (8.2) — **must be changed to ~2.7 for professional football**
- `MAX_GOALS_FOR_SIMULATION` (25) — fine to keep
- `POT_1/2/3/4_RATING` — **replaced by squad-value-to-ELO formula**
- `K_FACTOR_BASE` (60) — **must be lowered to ~30 for pro football**
- `RATING_SCALE` (400) — keep as-is (standard Elo)
- `GOAL_DIFF_WEIGHT` (0.4) — keep or slightly reduce
- `TOTAL_GOALS_WEIGHT` (0.2) — keep
- `RATING_TO_GOALS_POWER` (1.5) — **adjust for lower-scoring pro games**
- `RATING_TO_GOALS_SCALE` (200) — **may need tuning**
- `MIN/MAX_EXPECTED_GOALS` (0.5/10.0) — reduce max to ~5.0
- `NUM_TEAMS` (16) — **change to 36 for UCL league phase**
- `NUM_SIMULATIONS` (100000) — keep

#### `data.js`

Defines `TEAMS` array and `FIXTURES` array. For the new project this becomes the core data file — needs to hold all clubs across all phases (league phase + knockout rounds). The schema needs slight extension to support two-legged ties.

Current team schema:

```javascript
{ name: '12B', pot: 1, initialRating: CONFIG.POT_1_RATING }
```

New team schema needs:

```javascript
{
  name: 'Real Madrid',
  shortName: 'RMA',
  league: 'La Liga',
  country: 'Spain',
  squadValueM: 1050,       // squad value in millions EUR (from Transfermarkt, summer 2025)
  initialRating: 1850,     // computed by squadValueToElo() — see Section 3
  pot: 1,                  // UCL seeding pot 1-4
  uclParticipant: true,    // false for domestic-only tracking
}
```

Current fixture schema:

```javascript
['HomeTeam', 'AwayTeam', homeGoals, awayGoals];
```

New fixture schema needs to support phases and two-legged ties:

```javascript
{
  phase: 'LEAGUE',          // 'LEAGUE' | 'KO_PLAYOFF' | 'R16' | 'QF' | 'SF' | 'FINAL'
  leg: 1,                   // 1 or 2 (for knockout rounds)
  matchday: 1,              // for league phase: 1-8
  homeTeam: 'Real Madrid',
  awayTeam: 'Manchester City',
  homeGoals: 2,
  awayGoals: 1,
  date: '2025-09-17',       // ISO date string
}
```

For domestic fixtures (separate array), use the same schema with phase = 'PL_MD1', 'LALIGA_MD1', etc.

#### `simulation.js` — THE HEART OF THE SYSTEM

This file contains all the math. Read it extremely carefully. It exports two classes:

**`RatingSystem`**:

- `expectedScore(ratingA, ratingB)` — Standard Elo formula:
    ```
    E(A) = 1 / (1 + 10^((ratingB - ratingA) / RATING_SCALE))
    ```
- `expectedGoals(ratingA, ratingB)` — Converts Elo diff to Poisson lambdas:
    ```
    multiplierA = RATING_TO_GOALS_POWER ^ (diff / RATING_TO_GOALS_SCALE)
    lambdaA = clamp(BASE_LAMBDA * multiplierA, MIN_GOALS, MAX_GOALS)
    ```
    where `BASE_LAMBDA = AVERAGE_GOALS_PER_MATCH / 2`
- `updateRatings(teamA, teamB, goalsA, goalsB)` — Elo update with multipliers:
    ```
    goalDiffMultiplier = log(|goalDiff| + 1) * GOAL_DIFF_WEIGHT + 1
    goalsMultiplier    = log(totalGoals + 1) * TOTAL_GOALS_WEIGHT + 1
    K = K_BASE * goalDiffMultiplier * goalsMultiplier
    newRatingA = ratingA + K * (actualA - expectedA)
    ```
- `simulateMatch(teamA, teamB)` — samples goals from Poisson distributions

**`Tournament`**:

- Constructor calls `initializeTeams()` then `processPlayedMatches()` — this is how historical results feed into the ELO ratings automatically
- `processPlayedMatches()` — iterates fixtures, for each played one calls `updateRatings()` and updates W/D/L/GF/GA/Pts stats
- `simulateRemainingMatches()` — creates a deep copy of teams, simulates all null fixtures. **This is what Monte Carlo calls 100k times**
- `runSimulations(numSims)` — the Monte Carlo loop. Returns `qualificationCounts`, `playoffCounts`, `eliminationCounts`, `positionCounts`, `pointsCounts`
- `generateScenarios()` + `evaluateScenario()` — enumerate/sample all possible outcomes for a given set of fixtures, evaluate each scenario's effect on a favorite team

#### `tournament.js`

Entry point. Creates `Tournament`, calls display and simulation functions, writes HTML. Minimal logic — just orchestration.

#### `exportText.js` / `exportHTML.js`

Pure display/rendering. All logic is in `simulation.js`. These can be adapted or rewritten for the new project's needs.

---

## 1. PROJECT OVERVIEW

Build a Node.js simulation system that:

1. **Initialises ELO ratings** for all clubs from the top 5 European leagues (England, Spain, Germany, Italy, France) based on their Transfermarkt squad values at the start of the 2025/26 season (summer 2025).
2. **Processes all played domestic league matches** from the 2025/26 season (August 2025 → February 2026, ~26 matchweeks per league) to update ELO ratings — giving the system a real sense of current form.
3. **Processes all played UCL 2025/26 matches** (league phase + KO round playoff) on top of those ratings.
4. **Runs Monte Carlo simulations** to predict the outcomes of the remaining UCL fixtures (Round of 16 and beyond).
5. **Outputs** standings, match probabilities, qualification odds, and an HTML report.

---

## 2. PROJECT STRUCTURE

Create a new folder, e.g. `ucl-sim/`, sibling to `smg-cup/`, with this structure:

```
ucl-sim/
├── config.js                    # All tunable parameters
├── data/
│   ├── teams.js                 # All ~100+ clubs with squad values and initial ELO
│   ├── ucl-fixtures.js          # All UCL 2025/26 matches (played + future)
│   ├── pl-fixtures.js           # Premier League 2025/26 results (~26 MDs)
│   ├── laliga-fixtures.js       # La Liga 2025/26 results
│   ├── bundesliga-fixtures.js   # Bundesliga 2025/26 results
│   ├── seriea-fixtures.js       # Serie A 2025/26 results
│   └── ligue1-fixtures.js       # Ligue 1 2025/26 results
├── simulation.js                # Core ELO + Poisson engine (adapted from smg-cup)
├── ucl-tournament.js            # UCL-specific Tournament class
├── domestic-calibration.js      # Runs domestic fixtures to calibrate ELO
├── main.js                      # Entry point
├── exportHTML.js                # HTML report generator
├── exportText.js                # Console output
└── README.md
```

---

## 3. SQUAD VALUE → INITIAL ELO CONVERSION

### Why Squad Value?

Transfermarkt squad values are the best freely available proxy for club strength at the start of a season. They aggregate market valuations of every player and correlate strongly with performance.

### Formula

Use a **logarithmic mapping** because squad values span two orders of magnitude (€50M to €1.2B). A log scale prevents the top clubs from being impossibly far ahead in ELO.

```javascript
// In config.js:
SQUAD_VALUE_ELO_BASE: 1500,      // ELO for a "median top-5-league UCL club"
SQUAD_VALUE_ELO_SCALE: 300,      // ELO points per doubling of squad value
SQUAD_VALUE_REFERENCE_M: 400,    // reference squad value in €M (approx median of all UCL clubs)

// In teams.js (utility function):
function squadValueToElo(valueMillion) {
  const ref = CONFIG.SQUAD_VALUE_REFERENCE_M;
  const doublings = Math.log2(valueMillion / ref);
  const elo = CONFIG.SQUAD_VALUE_ELO_BASE + Math.round(doublings * CONFIG.SQUAD_VALUE_ELO_SCALE);
  return Math.max(1000, Math.min(2000, elo)); // clamp to [1000, 2000]
}
```

### Example Calibration (approximate summer 2025 values, verify on Transfermarkt)

| Club                | Squad Value (€M) | Calculated Initial ELO |
| ------------------- | ---------------- | ---------------------- |
| Manchester City     | ~1200            | ~1947                  |
| Arsenal             | ~1050            | ~1916                  |
| Real Madrid         | ~1000            | ~1906                  |
| Liverpool           | ~950             | ~1895                  |
| Chelsea             | ~900             | ~1883                  |
| Barcelona           | ~850             | ~1870                  |
| Bayern Munich       | ~800             | ~1856                  |
| Paris Saint-Germain | ~750             | ~1840                  |
| Man United          | ~700             | ~1823                  |
| Atletico Madrid     | ~650             | ~1804                  |
| Tottenham           | ~600             | ~1783                  |
| Bayer Leverkusen    | ~580             | ~1775                  |
| Inter Milan         | ~560             | ~1767                  |
| Dortmund            | ~520             | ~1749                  |
| Newcastle           | ~500             | ~1739                  |
| Juventus            | ~480             | ~1728                  |
| AC Milan            | ~460             | ~1717                  |
| Atalanta            | ~400             | ~1686 (= reference)    |
| ...                 | ...              | ...                    |
| Brest               | ~120             | ~1315                  |
| Sturm Graz          | ~80              | ~1190                  |

**Note:** These are illustrative. The agent MUST fetch real Transfermarkt values for summer 2025 (see Section 8).

---

## 4. KEY PARAMETER CHANGES FROM SMG-CUP

The school tournament uses indoor/small-field football with ~8.2 goals per game. Professional football is completely different. The following config values MUST be adjusted:

| Parameter                        | SMG-Cup Value | UCL Value             | Reason                                                       |
| -------------------------------- | ------------- | --------------------- | ------------------------------------------------------------ |
| `AVERAGE_GOALS_PER_MATCH`        | 8.2           | **2.7**               | UCL 2024/25 averaged ~2.6-2.8 goals/game                     |
| `K_FACTOR_BASE`                  | 60            | **30**                | Pro teams have many more matches; smaller update per game    |
| `GOAL_DIFF_WEIGHT`               | 0.4           | **0.5**               | A 3-0 win is proportionally very significant in pro football |
| `TOTAL_GOALS_WEIGHT`             | 0.2           | **0.15**              | Total goals matter less when average is low                  |
| `RATING_TO_GOALS_POWER`          | 1.5           | **1.4**               | Slightly lower impact of rating diff on goals                |
| `RATING_TO_GOALS_SCALE`          | 200           | **250**               | Larger scale = ELO diff has softer effect on expected goals  |
| `MIN_EXPECTED_GOALS`             | 0.5           | **0.3**               | Very defensive teams can score very little                   |
| `MAX_EXPECTED_GOALS`             | 10.0          | **5.0**               | Cap at 5 per team                                            |
| `NUM_TEAMS`                      | 16            | **36** (league phase) | UCL has 36 clubs in league phase                             |
| `DIRECT_QUALIFICATION_POSITIONS` | 4             | **8**                 | Top 8 advance directly to R16                                |
| `PLAYOFF_POSITIONS`              | 8             | **16**                | Teams 9-24 play knockout round playoff                       |

### Additional Config for Two-Legged Ties

```javascript
// In config.js, add:
HOME_ADVANTAGE_BONUS: 50,       // ELO points added for home team in simulation
TWO_LEG_AWAY_GOALS_RULE: false, // Away goals rule was abolished in 2021, do NOT use it
K_FACTOR_UCL: 35,               // Slightly higher than domestic (UCL is more important)
K_FACTOR_DOMESTIC: 25,          // Lower for league calibration
DOMESTIC_ELO_WEIGHT: 0.7,       // How much domestic results influence UCL ELO (0-1)
```

---

## 5. UCL 2025/26 COMPETITION FORMAT

### Overview

The 2024/25 season introduced a new Champions League format. The 2025/26 edition is the second year of this format.

- **36 teams** in the league phase (up from 32 in the old format)
- Each team plays **8 matches** against 8 different opponents (no two opponents from the same league)
- **Single-table standings** (all 36 teams in one table)
- 4 home games, 4 away games per team

### Qualification from League Phase

| Rank  | Outcome                           |
| ----- | --------------------------------- |
| 1-8   | Direct to Round of 16             |
| 9-24  | Knockout round playoff (two legs) |
| 25-36 | ELIMINATED                        |

### Knockout Round Schedule (2025/26)

| Round             | First Legs                               | Second Legs             |
| ----------------- | ---------------------------------------- | ----------------------- |
| KO Playoff (9-24) | Feb 11-12, 2026                          | Feb 18-19, 2026         |
| Round of 16       | Mar 4-5, 2026                            | Mar 11-12 & 18-19, 2026 |
| Quarter-finals    | Apr 8-9, 2026                            | Apr 15-16, 2026         |
| Semi-finals       | Apr 29-30, 2026                          | May 6-7, 2026           |
| **Final**         | **May 31, 2026** (Allianz Arena, Munich) | —                       |

### Status as of March 1, 2026

- **League phase (MD1-MD8)**: ✅ COMPLETE — all 144 matches played
- **KO Round Playoff**: ✅ COMPLETE — 16 teams determined
- **Round of 16**: ⏳ First legs March 4-5 — NOT YET PLAYED
- **Quarter-finals onward**: ⏳ NOT YET PLAYED

This means when the agent sets up the fixture file: **all league phase matches and all KO playoff matches should have real scores entered**. All R16, QF, SF, and Final fixtures should have `null` scores (to be simulated).

---

## 6. CLUBS TO INCLUDE

### UCL 2025/26 Participants (36 teams — verify this list)

The 2025/26 Champions League participants from the top 5 leagues. Verify these on [UEFA's official website](https://www.uefa.com/uefachampionsleague/) or Wikipedia. The approximate composition:

**Premier League (England) — 5 spots:**

1. Liverpool _(1st PL 2024/25)_
2. Arsenal _(2nd)_
3. Manchester City _(3rd)_
4. Chelsea _(4th)_
5. Aston Villa _(5th)_

**La Liga (Spain) — 5 spots:**

1. Real Madrid _(champions)_
2. Barcelona _(2nd)_
3. Atletico Madrid _(3rd)_
4. Athletic Club _(4th)_
5. Villarreal or Real Betis _(5th)_

**Bundesliga (Germany) — 4 spots:**

1. Bayern Munich _(champions)_
2. Bayer Leverkusen _(2nd)_
3. RB Leipzig _(3rd)_
4. Borussia Dortmund _(4th)_

**Serie A (Italy) — 4 spots:**

1. Inter Milan _(champions)_
2. Atalanta _(2nd)_
3. Napoli _(3rd)_
4. Juventus _(4th)_

**Ligue 1 (France) — 3 spots:**

1. PSG _(champions)_
2. Monaco _(2nd)_
3. Nice or Rennes _(3rd)_

**Other leagues — 15 spots** (from Austria, Belgium, Czech Republic, Netherlands, Portugal, Scotland, Serbia, Slovakia, Switzerland, Turkey, Ukraine, etc.) — these clubs should be included in the ELO system even though they are not from the top 5 leagues, since they affect UCL outcomes.

### Domestic ELO Tracking (top 5 leagues only)

To properly calibrate ELO through the season, include ALL clubs from the top 5 leagues that played in the 2025/26 season, even if not in the UCL:

- **Premier League**: 20 clubs
- **La Liga**: 20 clubs
- **Bundesliga**: 18 clubs
- **Serie A**: 20 clubs
- **Ligue 1**: 18 clubs

**Total: ~96 clubs** for domestic tracking + 36 UCL participants = some clubs appear in both datasets.

Set `uclParticipant: false` for domestic-only clubs but still maintain their ELO for context.

---

## 7. DATA GATHERING GUIDE

### 7.1 Squad Values

**Source**: [Transfermarkt.com](https://www.transfermarkt.com)

For each club, find their squad value as of **summer 2025** (use the "Market value" in the team overview). Navigate to:

- `https://www.transfermarkt.com/premier-league/startseite/wettbewerb/GB1` for PL
- Replace competition code for other leagues

You need one number per club: total squad market value in EUR millions.

**Alternative approach**: Use the start-of-season values (before transfers close, roughly September 1, 2025) for accuracy.

### 7.2 UCL 2025/26 Match Results

**Source**: Multiple options:

- [UEFA official site](https://www.uefa.com/uefachampionsleague/matches/)
- [Flashscore](https://www.flashscore.com/football/europe/champions-league/)
- [FBRef](https://fbref.com/en/comps/8/Champions-League-Stats) ← best for structured data
- [API-Football](https://www.api-football.com/) ← programmatic access (free tier available)
- [football-data.org](https://www.football-data.org/) ← free API, UCL included

**Format needed for each match:**

```javascript
{
  phase: 'LEAGUE',
  leg: 1,
  matchday: 1,
  homeTeam: 'Real Madrid',    // must match team name in teams.js EXACTLY
  awayTeam: 'Stuttgart',
  homeGoals: 3,
  awayGoals: 1,
  date: '2025-09-17',
}
```

**Total UCL matches to enter:**

- League phase: 36 teams × 8 matches / 2 = **144 matches** (MD1-MD8)
- KO Playoff: 8 ties × 2 legs = **16 matches**
- R16: 8 ties × 2 legs = **16 matches** (mostly future as of March 1)
- QF: 4 ties × 2 legs = **8 matches** (future)
- SF: 2 ties × 2 legs = **4 matches** (future)
- Final: **1 match** (future)
- **Total: 189 matches** (144 + 16 + 16 + 8 + 4 + 1)

### 7.3 Domestic League Results

**Source**: FBRef is the gold standard for structured historical data. Go to:

- `https://fbref.com/en/comps/9/Premier-League-Stats` → Scores & Fixtures tab

Export or scrape all matches up to February 28, 2026.

**Per league, approximate matches played as of March 1, 2026:**

- Premier League: ~26 matchweeks × 10 matches = **~260 matches**
- La Liga: ~26 matchweeks × 10 matches = **~260 matches**
- Bundesliga: ~22 matchweeks × 9 matches = **~198 matches** (winter break reduces count)
- Serie A: ~26 matchweeks × 10 matches = **~260 matches**
- Ligue 1: ~24 matchweeks × 9 matches = **~216 matches**
- **Total: ~1,194 domestic matches to enter**

> ⚠️ **IMPORTANT:** This is a lot of data. The agent should strongly consider using a script to fetch from `football-data.org` API (free, returns JSON) rather than manual entry. See Section 9 for the API approach.

### 7.4 Data Quality Notes

- Team names MUST be consistent across all files. Create a canonical name list in `data/teams.js` and use short codes as keys.
- Some clubs have multiple common names (e.g. "Atlético de Madrid" vs "Atletico Madrid"). Pick one and stick to it.
- Neutral venue matches (like the UCL final) should be simulated without home advantage.

---

## 8. IMPLEMENTATION DETAILS

### 8.1 `config.js` — Full New Version

```javascript
const CONFIG = {
	// === Match Simulation ===
	AVERAGE_GOALS_PER_MATCH: 2.7, // UCL historical average
	MAX_GOALS_FOR_SIMULATION: 15,

	// === Initial Ratings ===
	SQUAD_VALUE_ELO_BASE: 1500,
	SQUAD_VALUE_ELO_SCALE: 300, // ELO pts per doubling of squad value
	SQUAD_VALUE_REFERENCE_M: 400, // Reference squad value in €M

	// === Rating Update Parameters ===
	K_FACTOR_UCL: 35, // K for UCL matches
	K_FACTOR_DOMESTIC: 22, // K for domestic matches (lower weight)
	RATING_SCALE: 400, // Standard Elo — do not change
	GOAL_DIFF_WEIGHT: 0.5,
	TOTAL_GOALS_WEIGHT: 0.15,
	RATING_TO_GOALS_POWER: 1.4,
	RATING_TO_GOALS_SCALE: 250,
	MIN_EXPECTED_GOALS: 0.3,
	MAX_EXPECTED_GOALS: 5.0,

	// === Home Advantage ===
	HOME_ADVANTAGE_ELO_BONUS: 65, // Home team gets +65 ELO for simulation purposes

	// === UCL Format ===
	NUM_UCL_TEAMS: 36,
	LEAGUE_PHASE_MATCHES_PER_TEAM: 8,
	DIRECT_QUAL_SPOTS: 8, // Top 8 → R16 directly
	PLAYOFF_SPOTS: 16, // 9-24 → KO playoff
	// Positions 25-36 are eliminated

	// === Simulation ===
	NUM_SIMULATIONS: 100000,
	SCENARIO_SIMULATIONS: 5000,

	// === Data Weighting ===
	// How much domestic results affect UCL ELO before the competition started
	// 1.0 = full effect, 0.5 = half effect
	DOMESTIC_RESULTS_WEIGHT: 0.8,

	// === Favorite Team ===
	FAVORITE_TEAM: 'Arsenal', // Change to your club of choice
	NUM_SCENARIOS_TO_SHOW: 5,
};

module.exports = CONFIG;
```

### 8.2 `data/teams.js` — Team Schema

```javascript
const CONFIG = require('../config');

// Squad value → ELO conversion
function squadValueToElo(valueMillion) {
	const ref = CONFIG.SQUAD_VALUE_REFERENCE_M;
	const doublings = Math.log2(valueMillion / ref);
	const elo = CONFIG.SQUAD_VALUE_ELO_BASE + Math.round(doublings * CONFIG.SQUAD_VALUE_ELO_SCALE);
	return Math.max(900, Math.min(2100, elo));
}

// All clubs tracked in the system
// IMPORTANT: Verify squad values from Transfermarkt for summer 2025
// Fill in actual values — these are placeholders for structure
const CLUBS = [
	// ==================== PREMIER LEAGUE ====================
	{
		name: 'Manchester City',
		shortName: 'MCI',
		league: 'Premier League',
		country: 'England',
		squadValueM: 1150, // <<< FILL IN FROM TRANSFERMARKT
		pot: 1, // UCL pot (1-4); 0 if not in UCL
		uclParticipant: true,
		get initialRating() {
			return squadValueToElo(this.squadValueM);
		},
	},
	{
		name: 'Arsenal',
		shortName: 'ARS',
		league: 'Premier League',
		country: 'England',
		squadValueM: 1050, // <<< FILL IN FROM TRANSFERMARKT
		pot: 1,
		uclParticipant: true,
		get initialRating() {
			return squadValueToElo(this.squadValueM);
		},
	},
	{
		name: 'Liverpool',
		shortName: 'LIV',
		league: 'Premier League',
		country: 'England',
		squadValueM: 1000,
		pot: 1,
		uclParticipant: true,
		get initialRating() {
			return squadValueToElo(this.squadValueM);
		},
	},
	{
		name: 'Chelsea',
		shortName: 'CHE',
		league: 'Premier League',
		country: 'England',
		squadValueM: 880,
		pot: 1,
		uclParticipant: true,
		get initialRating() {
			return squadValueToElo(this.squadValueM);
		},
	},
	{
		name: 'Aston Villa',
		shortName: 'AVL',
		league: 'Premier League',
		country: 'England',
		squadValueM: 540,
		pot: 2,
		uclParticipant: true,
		get initialRating() {
			return squadValueToElo(this.squadValueM);
		},
	},
	{
		name: 'Tottenham',
		shortName: 'TOT',
		league: 'Premier League',
		country: 'England',
		squadValueM: 610,
		pot: 0,
		uclParticipant: false, // Domestic tracking only
		get initialRating() {
			return squadValueToElo(this.squadValueM);
		},
	},
	// ... ALL 20 PL CLUBS ...

	// ==================== LA LIGA ====================
	{
		name: 'Real Madrid',
		shortName: 'RMA',
		league: 'La Liga',
		country: 'Spain',
		squadValueM: 1080,
		pot: 1,
		uclParticipant: true,
		get initialRating() {
			return squadValueToElo(this.squadValueM);
		},
	},
	{
		name: 'Barcelona',
		shortName: 'BAR',
		league: 'La Liga',
		country: 'Spain',
		squadValueM: 870,
		pot: 1,
		uclParticipant: true,
		get initialRating() {
			return squadValueToElo(this.squadValueM);
		},
	},
	{
		name: 'Atletico Madrid',
		shortName: 'ATM',
		league: 'La Liga',
		country: 'Spain',
		squadValueM: 680,
		pot: 1,
		uclParticipant: true,
		get initialRating() {
			return squadValueToElo(this.squadValueM);
		},
	},
	// ... ALL 20 LA LIGA CLUBS ...

	// ==================== BUNDESLIGA ====================
	{
		name: 'Bayern Munich',
		shortName: 'BAY',
		league: 'Bundesliga',
		country: 'Germany',
		squadValueM: 840,
		pot: 1,
		uclParticipant: true,
		get initialRating() {
			return squadValueToElo(this.squadValueM);
		},
	},
	{
		name: 'Bayer Leverkusen',
		shortName: 'LEV',
		league: 'Bundesliga',
		country: 'Germany',
		squadValueM: 590,
		pot: 2,
		uclParticipant: true,
		get initialRating() {
			return squadValueToElo(this.squadValueM);
		},
	},
	// ... ALL 18 BUNDESLIGA CLUBS ...

	// ==================== SERIE A ====================
	{
		name: 'Inter Milan',
		shortName: 'INT',
		league: 'Serie A',
		country: 'Italy',
		squadValueM: 600,
		pot: 1,
		uclParticipant: true,
		get initialRating() {
			return squadValueToElo(this.squadValueM);
		},
	},
	{
		name: 'AC Milan',
		shortName: 'MIL',
		league: 'Serie A',
		country: 'Italy',
		squadValueM: 500,
		pot: 2,
		uclParticipant: true,
		get initialRating() {
			return squadValueToElo(this.squadValueM);
		},
	},
	{
		name: 'Juventus',
		shortName: 'JUV',
		league: 'Serie A',
		country: 'Italy',
		squadValueM: 490,
		pot: 2,
		uclParticipant: true,
		get initialRating() {
			return squadValueToElo(this.squadValueM);
		},
	},
	{
		name: 'Atalanta',
		shortName: 'ATA',
		league: 'Serie A',
		country: 'Italy',
		squadValueM: 430,
		pot: 2,
		uclParticipant: true,
		get initialRating() {
			return squadValueToElo(this.squadValueM);
		},
	},
	// ... ALL 20 SERIE A CLUBS ...

	// ==================== LIGUE 1 ====================
	{
		name: 'PSG',
		shortName: 'PSG',
		league: 'Ligue 1',
		country: 'France',
		squadValueM: 760,
		pot: 1,
		uclParticipant: true,
		get initialRating() {
			return squadValueToElo(this.squadValueM);
		},
	},
	{
		name: 'Monaco',
		shortName: 'MON',
		league: 'Ligue 1',
		country: 'France',
		squadValueM: 310,
		pot: 3,
		uclParticipant: true,
		get initialRating() {
			return squadValueToElo(this.squadValueM);
		},
	},
	// ... ALL 18 LIGUE 1 CLUBS ...

	// ==================== OTHER UCL CLUBS (non-top-5-league) ====================
	// These clubs only need to be tracked in UCL matches, not domestic
	// Their ELO is initialised from squad value but NOT updated by domestic matches
	{
		name: 'Benfica',
		shortName: 'BEN',
		league: 'Primeira Liga',
		country: 'Portugal',
		squadValueM: 330,
		pot: 2,
		uclParticipant: true,
		get initialRating() {
			return squadValueToElo(this.squadValueM);
		},
	},
	{
		name: 'Porto',
		shortName: 'POR',
		league: 'Primeira Liga',
		country: 'Portugal',
		squadValueM: 260,
		pot: 3,
		uclParticipant: true,
		get initialRating() {
			return squadValueToElo(this.squadValueM);
		},
	},
	{
		name: 'Sporting CP',
		shortName: 'SPO',
		league: 'Primeira Liga',
		country: 'Portugal',
		squadValueM: 250,
		pot: 3,
		uclParticipant: true,
		get initialRating() {
			return squadValueToElo(this.squadValueM);
		},
	},
	{
		name: 'Ajax',
		shortName: 'AJX',
		league: 'Eredivisie',
		country: 'Netherlands',
		squadValueM: 260,
		pot: 3,
		uclParticipant: true,
		get initialRating() {
			return squadValueToElo(this.squadValueM);
		},
	},
	{
		name: 'Celtic',
		shortName: 'CEL',
		league: 'Scottish Premiership',
		country: 'Scotland',
		squadValueM: 200,
		pot: 4,
		uclParticipant: true,
		get initialRating() {
			return squadValueToElo(this.squadValueM);
		},
	},
	// ... all other non-top-5 UCL participants ...
];

module.exports = { CLUBS, squadValueToElo };
```

### 8.3 `data/ucl-fixtures.js` — UCL Fixtures Schema

```javascript
// UCL 2025/26 All Fixtures
// Phase values: 'LEAGUE' | 'KO_PLAYOFF' | 'R16' | 'QF' | 'SF' | 'FINAL'
// Set homeGoals/awayGoals to null for unplayed matches
// For two-legged ties, leg=1 and leg=2 are separate entries

const UCL_FIXTURES = [
	// ==================== LEAGUE PHASE ====================
	// Matchday 1 — September 17-18, 2025
	{ phase: 'LEAGUE', matchday: 1, leg: null, homeTeam: 'Real Madrid', awayTeam: 'Stuttgart', homeGoals: null, awayGoals: null, date: '2025-09-17' },
	{ phase: 'LEAGUE', matchday: 1, leg: null, homeTeam: 'Bayern Munich', awayTeam: 'Dinamo Zagreb', homeGoals: null, awayGoals: null, date: '2025-09-17' },
	// ... ALL 144 LEAGUE PHASE MATCHES ...

	// ==================== KO ROUND PLAYOFF ====================
	// First legs — February 11-12, 2026
	{ phase: 'KO_PLAYOFF', matchday: null, leg: 1, homeTeam: 'Club A', awayTeam: 'Club B', homeGoals: null, awayGoals: null, date: '2026-02-11' },
	// Second legs — February 18-19, 2026
	{ phase: 'KO_PLAYOFF', matchday: null, leg: 2, homeTeam: 'Club B', awayTeam: 'Club A', homeGoals: null, awayGoals: null, date: '2026-02-18' },

	// ==================== ROUND OF 16 ====================
	// First legs — March 4-5, 2026 (all null — to be simulated)
	{ phase: 'R16', matchday: null, leg: 1, homeTeam: 'Club X', awayTeam: 'Club Y', homeGoals: null, awayGoals: null, date: '2026-03-04' },
	// Second legs — March 11/18-12/19, 2026 (all null)
	{ phase: 'R16', matchday: null, leg: 2, homeTeam: 'Club Y', awayTeam: 'Club X', homeGoals: null, awayGoals: null, date: '2026-03-11' },

	// ==================== QUARTER-FINALS ====================
	{ phase: 'QF', matchday: null, leg: 1, homeTeam: null, awayTeam: null, homeGoals: null, awayGoals: null, date: '2026-04-08' },
	{ phase: 'QF', matchday: null, leg: 2, homeTeam: null, awayTeam: null, homeGoals: null, awayGoals: null, date: '2026-04-15' },

	// ==================== SEMI-FINALS ====================
	{ phase: 'SF', matchday: null, leg: 1, homeTeam: null, awayTeam: null, homeGoals: null, awayGoals: null, date: '2026-04-29' },
	{ phase: 'SF', matchday: null, leg: 2, homeTeam: null, awayTeam: null, homeGoals: null, awayGoals: null, date: '2026-05-06' },

	// ==================== FINAL ====================
	// Allianz Arena, Munich — May 31, 2026
	{ phase: 'FINAL', matchday: null, leg: null, homeTeam: null, awayTeam: null, homeGoals: null, awayGoals: null, date: '2026-05-31' },
];

module.exports = { UCL_FIXTURES };
```

### 8.4 `simulation.js` Adaptations

The `RatingSystem` class from `smg-cup/simulation.js` can be reused almost entirely. Key changes:

1. **Home advantage**: Add a home ELO bonus parameter:

```javascript
expectedGoals(ratingA, ratingB, isHome = false) {
  const homeBonus = isHome ? CONFIG.HOME_ADVANTAGE_ELO_BONUS : 0;
  const effectiveRatingA = ratingA + homeBonus;
  const diff = effectiveRatingA - ratingB;
  // ... rest same as before
}
```

2. **Two-legged tie resolution**: New method:

```javascript
simulateTwoLeggedTie(teamA, teamB) {
  // Leg 1: teamA at home
  const leg1 = this.simulateMatch(teamA, teamB, true);
  // Leg 2: teamB at home
  const leg2 = this.simulateMatch(teamB, teamA, true);

  const teamAGoals = leg1.goalsA + leg2.goalsB; // team A scores in both legs
  const teamBGoals = leg1.goalsB + leg2.goalsA;

  if (teamAGoals > teamBGoals) return { winner: teamA, loser: teamB };
  if (teamBGoals > teamAGoals) return { winner: teamB, loser: teamA };

  // Tie: away goals rule abolished — go to extra time / pens (50/50)
  return Math.random() < 0.5
    ? { winner: teamA, loser: teamB }
    : { winner: teamB, loser: teamA };
}
```

3. **K-factor by match type**: Pass match phase to `updateRatings`:

```javascript
updateRatings(teamA, teamB, goalsA, goalsB, phase = 'DOMESTIC') {
  const K_BASE = phase === 'DOMESTIC' ? CONFIG.K_FACTOR_DOMESTIC : CONFIG.K_FACTOR_UCL;
  // ... rest same
}
```

### 8.5 `ucl-tournament.js` — New Class Structure

The `Tournament` class from `smg-cup` handles a simple single-phase league. For UCL, you need a more complex class that handles multiple phases. Here's the architecture:

```javascript
class UCLTournament {
	constructor(clubs, domesticFixtures, uclFixtures) {
		this.clubs = clubs;
		this.domesticFixtures = domesticFixtures;
		this.uclFixtures = uclFixtures;
		this.ratingSystem = new RatingSystem();

		this.initializeClubs();
		this.processDomesticMatches(); // Step 1: calibrate via league games
		this.processUCLLeaguePhase(); // Step 2: update via UCL league matches
		this.processKOPlayoff(); // Step 3: update via KO playoff
		// R16 onwards: not yet played — only simulated
	}

	initializeClubs() {
		this.clubMap = {};
		this.clubs.forEach((club) => {
			this.clubMap[club.name] = {
				...club,
				rating: club.initialRating,
				uclStats: { played: 0, wins: 0, draws: 0, losses: 0, gf: 0, ga: 0, pts: 0 },
				domesticStats: { played: 0, wins: 0, draws: 0, losses: 0, gf: 0, ga: 0, pts: 0 },
				ratingHistory: [{ event: 'initial', rating: club.initialRating }],
			};
		});
	}

	processDomesticMatches() {
		// For domestic-only calibration
		// Use lower K factor, update ELO but not UCL stats
		this.domesticFixtures.forEach((fixture) => {
			if (fixture.homeGoals !== null) {
				const home = this.clubMap[fixture.homeTeam];
				const away = this.clubMap[fixture.awayTeam];
				if (!home || !away) return; // skip if club not in system

				// Apply domestic weight to K factor
				const update = this.ratingSystem.updateRatings(home, away, fixture.homeGoals, fixture.awayGoals, 'DOMESTIC');
				home.rating = update.newRatingA;
				away.rating = update.newRatingB;

				this.updateDomesticStats(home, fixture.homeGoals, fixture.awayGoals);
				this.updateDomesticStats(away, fixture.awayGoals, fixture.homeGoals);
			}
		});
	}

	processUCLLeaguePhase() {
		// Only league phase fixtures (phase === 'LEAGUE')
		const leagueFixtures = this.uclFixtures.filter((f) => f.phase === 'LEAGUE' && f.homeGoals !== null);
		leagueFixtures.forEach((fixture) => {
			const home = this.clubMap[fixture.homeTeam];
			const away = this.clubMap[fixture.awayTeam];

			const update = this.ratingSystem.updateRatings(home, away, fixture.homeGoals, fixture.awayGoals, 'UCL');
			home.rating = update.newRatingA;
			away.rating = update.newRatingB;

			this.updateUCLStats(home, fixture.homeGoals, fixture.awayGoals);
			this.updateUCLStats(away, fixture.awayGoals, fixture.homeGoals);
		});
	}

	processKOPlayoff() {
		// Process completed KO playoff ties (two-legged)
		const playoffFixtures = this.uclFixtures.filter((f) => f.phase === 'KO_PLAYOFF' && f.homeGoals !== null);
		// ... similar to processUCLLeaguePhase
	}

	getLeaguePhaseStandings() {
		// Return sorted array of UCL participants by UCL stats
		return Object.values(this.clubMap)
			.filter((c) => c.uclParticipant)
			.sort((a, b) => {
				if (b.uclStats.pts !== a.uclStats.pts) return b.uclStats.pts - a.uclStats.pts;
				const gdA = a.uclStats.gf - a.uclStats.ga;
				const gdB = b.uclStats.gf - b.uclStats.ga;
				if (gdB !== gdA) return gdB - gdA;
				if (b.uclStats.gf !== a.uclStats.gf) return b.uclStats.gf - a.uclStats.gf;
				return b.rating - a.rating;
			});
	}

	determineKnockoutBracket() {
		// From the KO playoff results + top 8 direct qualifiers,
		// determine the actual R16 bracket
		// This depends on real draw results — enter manually or simulate the draw
		const standings = this.getLeaguePhaseStandings();
		const directQualifiers = standings.slice(0, 8); // positions 1-8
		const playoffTeams = standings.slice(8, 24); // positions 9-24
		const eliminated = standings.slice(24); // positions 25-36

		return { directQualifiers, playoffTeams, eliminated };
	}

	simulateRemainingUCL() {
		// Deep copy all clubs
		const simClubs = JSON.parse(JSON.stringify(this.clubMap));

		// Simulate any remaining matches phase by phase
		// R16, QF, SF, Final
		// Returns: the UCL winner

		const remainingFixtures = this.uclFixtures.filter((f) => f.homeGoals === null);
		// ... simulate each fixture using ratingSystem.simulateMatch
		// For two-legged ties, use simulateTwoLeggedTie

		return simClubs;
	}

	runMonteCarlo(numSims) {
		const winCounts = {};
		const finalCounts = {};
		const sfCounts = {};
		const qfCounts = {};
		const r16Counts = {};

		Object.keys(this.clubMap).forEach((name) => {
			winCounts[name] = 0;
			finalCounts[name] = 0;
			sfCounts[name] = 0;
			qfCounts[name] = 0;
			r16Counts[name] = 0;
		});

		for (let i = 0; i < numSims; i++) {
			const { winner, finalists, sfists, qfists } = this.simulateRemainingUCL();
			winCounts[winner]++;
			finalCounts[finalists[0]]++;
			finalCounts[finalists[1]]++;
			// etc.
		}

		return { winCounts, finalCounts, sfCounts, qfCounts, r16Counts, numSims };
	}
}
```

### 8.6 `domestic-calibration.js`

This module handles the pre-processing of domestic league results before UCL processing begins. It serves as a calibration step — ELO ratings will be much more meaningful after absorbing ~1200 real matches from the 2025/26 season.

```javascript
const { CLUBS } = require('./data/teams');
const { PL_FIXTURES } = require('./data/pl-fixtures');
const { LALIGA_FIXTURES } = require('./data/laliga-fixtures');
const { BUNDESLIGA_FIXTURES } = require('./data/bundesliga-fixtures');
const { SERIEA_FIXTURES } = require('./data/seriea-fixtures');
const { LIGUE1_FIXTURES } = require('./data/ligue1-fixtures');
const { RatingSystem } = require('./simulation');

function runDomesticCalibration(clubMap, ratingSystem) {
	const allDomesticFixtures = [...PL_FIXTURES, ...LALIGA_FIXTURES, ...BUNDESLIGA_FIXTURES, ...SERIEA_FIXTURES, ...LIGUE1_FIXTURES].sort(
		(a, b) => new Date(a.date) - new Date(b.date),
	); // chronological order

	let processed = 0;
	let skipped = 0;

	allDomesticFixtures.forEach((fixture) => {
		if (fixture.homeGoals === null || fixture.awayGoals === null) return;

		const home = clubMap[fixture.homeTeam];
		const away = clubMap[fixture.awayTeam];

		if (!home) {
			skipped++;
			console.warn(`Unknown team: ${fixture.homeTeam}`);
			return;
		}
		if (!away) {
			skipped++;
			console.warn(`Unknown team: ${fixture.awayTeam}`);
			return;
		}

		const update = ratingSystem.updateRatings(home, away, fixture.homeGoals, fixture.awayGoals, 'DOMESTIC');
		home.rating = update.newRatingA;
		away.rating = update.newRatingB;

		home.ratingHistory.push({ event: `${fixture.homeTeam} vs ${fixture.awayTeam} (D)`, rating: home.rating, date: fixture.date });
		processed++;
	});

	console.log(`Domestic calibration: ${processed} matches processed, ${skipped} skipped`);
	return clubMap;
}

module.exports = { runDomesticCalibration };
```

### 8.7 Domestic Fixture File Format

Each domestic fixture file (`pl-fixtures.js`, etc.) follows this schema:

```javascript
// data/pl-fixtures.js
// Premier League 2025/26 — ALL matches up to Feb 28, 2026
// Team names MUST match exactly with teams.js
const PL_FIXTURES = [
	// Matchweek 1 — August 16-17, 2025
	{ homeTeam: 'Arsenal', awayTeam: 'Wolves', homeGoals: null, awayGoals: null, date: '2025-08-16' },
	{ homeTeam: 'Chelsea', awayTeam: 'Man City', homeGoals: null, awayGoals: null, date: '2025-08-16' },
	// ... all matches ...
];

module.exports = { PL_FIXTURES };
```

---

## 9. DATA COLLECTION: PROGRAMMATIC APPROACH (Recommended)

### Option A: football-data.org API (Free, easy)

Register at [football-data.org](https://www.football-data.org/) for a free API key. The free tier allows:

- Access to Champions League, top 5 leagues
- Match results (all past and future)
- Team data

```javascript
// fetch-data.js — run this once to generate fixture files
const API_KEY = 'your-key-here';
const BASE_URL = 'https://api.football-data.org/v4';

const headers = { 'X-Auth-Token': API_KEY };

// Competition IDs on football-data.org:
// CL = Champions League
// PL = Premier League (England)
// PD = La Liga (Spain)
// BL1 = Bundesliga (Germany)
// SA = Serie A (Italy)
// FL1 = Ligue 1 (France)

async function fetchCompetitionMatches(competitionCode, season = '2025') {
	const response = await fetch(`${BASE_URL}/competitions/${competitionCode}/matches?season=${season}`, { headers });
	const data = await response.json();
	return data.matches;
}

// Map football-data.org team names to your canonical names
const TEAM_NAME_MAP = {
	'Manchester City FC': 'Manchester City',
	'Arsenal FC': 'Arsenal',
	'Real Madrid CF': 'Real Madrid',
	// ... add all mappings
};

async function main() {
	const plMatches = await fetchCompetitionMatches('PL');
	const fixtures = plMatches
		.filter((m) => m.status === 'FINISHED')
		.map((m) => ({
			homeTeam: TEAM_NAME_MAP[m.homeTeam.name] || m.homeTeam.name,
			awayTeam: TEAM_NAME_MAP[m.awayTeam.name] || m.awayTeam.name,
			homeGoals: m.score.fullTime.home,
			awayGoals: m.score.fullTime.away,
			date: m.utcDate.split('T')[0],
		}));

	const output = `const PL_FIXTURES = ${JSON.stringify(fixtures, null, 2)};\nmodule.exports = { PL_FIXTURES };`;
	require('fs').writeFileSync('./data/pl-fixtures.js', output);
	console.log(`Written ${fixtures.length} PL fixtures`);
}

main();
```

### Option B: FBRef Data (More detailed, manual export)

Go to `https://fbref.com/en/comps/8/schedule/Champions-League-Scores-and-Fixtures`

- Click "Share & Export" → "Get table as CSV"
- Convert CSV to JS array format

### Option C: API-Football (More data, ~limited free tier)

`https://www.api-football.com/` — has fixture endpoints, very detailed but 100 calls/day on free tier. Enough for historical data in one session.

### Option D: OpenLigaDB (Bundesliga only — completely free, no key needed)

`https://api.openligadb.de/getmatchdata/bl1/2025` — returns JSON directly.

---

## 10. SIMULATION FLOW (Step by Step)

When `main.js` runs, the following sequence should happen:

```
1. Load all clubs from data/teams.js
   → Calculate initialRating from squadValueToElo() for each club
   → Create clubMap (name → club object)

2. Load all domestic fixtures (5 leagues)
   → Sort all by date (chronological)
   → Process each played match through RatingSystem.updateRatings() with K=DOMESTIC
   → After this step, clubMap has real current ELO ratings for all top-5-league clubs

3. Load UCL fixtures
   → Process all played LEAGUE phase matches through RatingSystem with K=UCL
   → Process all played KO_PLAYOFF matches
   → After this step, UCL participants have updated ELO reflecting both domestic & UCL performance

4. Determine current UCL standings
   → Sort 36 UCL teams by UCL points/GD/GF
   → Show actual current ranking
   → Show which 8 teams qualified directly, which 16 went to playoff, which 12 eliminated

5. Determine KO bracket
   → From actual KO playoff results, determine the R16 matchups
   → Enter the draw results manually (or simulate a random draw if not yet done)

6. Run Monte Carlo simulation (100,000 iterations)
   → Each iteration: simulate R16, QF, SF, Final using current ELO ratings
   → Track: P(win UCL), P(reach final), P(reach SF), P(reach QF), P(win R16) per team
   → For two-legged ties: simulate both legs, decide on aggregate + penalties if needed

7. Output results
   → Console: current standings, ELO rankings, qualification probabilities
   → HTML: rich report with all statistics
```

---

## 11. KNOCKOUT ROUND SIMULATION LOGIC

Two-legged ties are more complex than single matches. The simulation must handle:

1. **Aggregate score**: Goals from both legs are summed
2. **Away goals rule**: NOT used (abolished by UEFA in 2021). Aggregate decides; if tied, extra time + penalties
3. **Penalty shootout**: Model as 50/50 (or use slight home-advantage tilt for the team playing second leg at home — they choose penalties at their home ground)
4. **ELO update after knockout tie**: Update ratings based on both legs combined

```javascript
simulateKnockoutTie(teamA, teamB, leg1HomeGoals = null, leg1AwayGoals = null) {
  // If leg 1 is already played, pass in those goals
  let l1HomeGoals, l1AwayGoals, l2HomeGoals, l2AwayGoals;

  if (leg1HomeGoals !== null) {
    // Leg 1 already played — only simulate leg 2
    l1HomeGoals = leg1HomeGoals;
    l1AwayGoals = leg1AwayGoals;
    const leg2 = this.simulateMatch(teamB, teamA, true); // teamB hosts leg 2
    l2HomeGoals = leg2.goalsA;
    l2AwayGoals = leg2.goalsB;
  } else {
    // Simulate both legs
    const leg1 = this.simulateMatch(teamA, teamB, true);
    l1HomeGoals = leg1.goalsA;
    l1AwayGoals = leg1.goalsB;
    const leg2 = this.simulateMatch(teamB, teamA, true);
    l2HomeGoals = leg2.goalsA;
    l2AwayGoals = leg2.goalsB;
  }

  // teamA scored: l1HomeGoals (leg 1, home) + l2AwayGoals (leg 2, away)
  // teamB scored: l1AwayGoals (leg 1, away) + l2HomeGoals (leg 2, home)
  const teamAAggregate = l1HomeGoals + l2AwayGoals;
  const teamBAggregate = l1AwayGoals + l2HomeGoals;

  let winner;
  if (teamAAggregate > teamBAggregate) {
    winner = teamA;
  } else if (teamBAggregate > teamAAggregate) {
    winner = teamB;
  } else {
    // Dead tie on aggregate — penalties (50/50)
    winner = Math.random() < 0.5 ? teamA : teamB;
  }

  return {
    winner,
    loser: winner === teamA ? teamB : teamA,
    l1HomeGoals, l1AwayGoals,
    l2HomeGoals, l2AwayGoals,
    teamAAggregate, teamBAggregate,
  };
}
```

---

## 12. OUTPUT FORMAT

### Console Output (adapt from `smg-cup/exportText.js`)

```
════════════════════════════════════════════════════════════
UCL 2025/26 SIMULATION
════════════════════════════════════════════════════════════

CURRENT ELO RANKINGS (After domestic + UCL league phase)
═══════════════════════════════════════════════════════════
Rank | Club                | League         | Init ELO | Curr ELO | Δ ELO | UCL Pts | UCL Pos
──────────────────────────────────────────────────────────
  1  | Arsenal             | Premier League |   1916   |   1972   | +56   |   18    |   3
  2  | Real Madrid         | La Liga        |   1906   |   1961   | +55   |   21    |   1
  3  | Liverpool           | Premier League |   1895   |   1943   | +48   |   16    |   7
  ...

UCL LEAGUE PHASE FINAL STANDINGS
═══════════════════════════════════════════════════════════
Pos | Club              | W  | D  | L  | GF | GA | GD | Pts | Status
──────────────────────────────────────────────────────────
 1  | Liverpool         | 7  | 0  | 1  | 22 | 9  |+13 | 21  | ✅ Direct R16
...
 9  | Real Madrid       | 5  | 1  | 2  | 17 | 11 | +6 | 16  | ⚽ KO Playoff
...
25  | Sturm Graz        | 1  | 1  | 6  |  7 | 19 |-12 |  4  | ❌ ELIMINATED

MONTE CARLO RESULTS (100,000 simulations)
═══════════════════════════════════════════════════════════
Club               | Win UCL | Reach Final | Reach SF | Reach QF
──────────────────────────────────────────────────────────
Arsenal            |  14.2%  |    26.8%    |  48.3%   |  72.1%
Real Madrid        |  13.8%  |    25.4%    |  47.1%   |  69.8%
...
```

### HTML Report

Reuse the structure from `smg-cup/exportHTML.js` but add:

- UCL bracket visualisation (round of 16 through to final)
- ELO rating chart over the season (rating history per club)
- Head-to-head match probability calculator for next UCL matches
- Domestic vs UCL ELO comparison table

---

## 13. IMPORTANT CONSIDERATIONS & EDGE CASES

### 13.1 Clubs Relegated/Promoted

Some clubs present at the start of 2025/26 may not be in the system at all (e.g. newly promoted clubs from Championship, 2. Bundesliga, etc.). Include them with a squad value reflecting their actual Transfermarkt value. Their ELO will just be lower.

### 13.2 Clubs in Multiple Competitions

Clubs playing both domestic and UCL have their ELO updated by both. This is by design — it's the most realistic approach. A team that crashes in UCL but wins their domestic league will show through ELO.

### 13.3 Non-Top-5-League UCL Clubs

Clubs like Benfica, Porto, Celtic, Slavia Prague, etc. are in the UCL but NOT in the top 5 leagues. Their ELO starts from squad value and is only updated by UCL matches (no domestic data). This means their ELO is less calibrated — they may be over or under-valued by the start of the league phase. This is a known limitation.

**Mitigation**: You could gather their domestic league results from the same APIs (football-data.org covers many leagues), but this is optional and adds complexity.

### 13.4 Draw Results for Knockout Bracket

The UCL draw for the Round of 16 and later rounds uses specific seeding rules (group winners vs runners-up, same-country restrictions, etc.). As of March 1, 2026, the R16 draw has already happened. **Enter the real R16 bracket** instead of simulating a draw. QF and SF brackets are determined by results (no draw — it's a straight bracket), so the simulation handles them automatically.

### 13.5 ELO Inflation/Deflation

Across ~1200 domestic matches, ELO points are largely conserved (for every winner gaining points, a loser loses points). However, because non-top-5-league UCL clubs start at squad-value ELO and only interact with top-5-league clubs in UCL, there may be some inflation/deflation effects. Monitor the average ELO of all clubs — it should stay close to 1500.

### 13.6 Chronological Order Is Critical

Domestic fixtures MUST be processed in chronological order. The `processPlayedMatches()` call in `smg-cup/simulation.js` uses `forEach` which respects array order — make sure your fixture arrays are sorted by date before processing.

### 13.7 Home Advantage

In the existing `smg-cup` code there is no home advantage (school tournament is on a neutral pitch). For professional football, home advantage is real and significant. The +65 ELO bonus for the home team in `expectedGoals()` corresponds roughly to a 9% win probability boost — consistent with published research on top European leagues. This only applies to single-leg matches and **leg 2** (where the second team hosts). The **final** (played at a neutral venue in Munich) should use `homeAdvantage = false`.

### 13.8 Squad Values: Summer 2025 vs January 2026

Ideally use the pre-season (summer 2025) squad values as the starting point, then let ELO do the work through the season. Do NOT update squad values mid-season — that would double-count player quality (already reflected in ELO via match results). The initial ELO from squad values is just the prior; it gets overwritten by actual results.

### 13.9 Expected Goals vs Actual Goals

The Poisson distribution used in `simulateMatch()` models goals independently for each team. This ignores correlations (e.g. if a team is 3-0 up they park the bus, suppressing further scoring). This is a simplification the existing code already accepts. For professional football, this is standard practice in basic models.

### 13.10 The Final Is One Leg

The UCL final is a single match at a neutral venue. The simulation should treat it as a one-leg game with no home advantage. The loser is eliminated; the winner is the champion.

---

## 14. DATA VERIFICATION CHECKLIST

Before running the simulation, verify:

- [ ] All 36 UCL 2025/26 teams are present in `teams.js`
- [ ] Squad values are filled in for all 36 UCL clubs (from Transfermarkt, summer 2025)
- [ ] Squad values are filled in for all domestic-only clubs (optional but improves calibration)
- [ ] All 144 UCL league phase matches have real scores
- [ ] All 16 KO playoff matches (8 ties × 2 legs) have real scores
- [ ] The 16 R16 teams are known and the R16 bracket (draw) is entered
- [ ] Domestic fixtures are sorted by date
- [ ] Team names are consistent across ALL files (use a canonical list)
- [ ] At least one domestic league has all its matches entered (start with PL as a test)
- [ ] Config parameters are set to professional football values (NOT the school values)
- [ ] `HOME_ADVANTAGE_ELO_BONUS` is enabled for all non-neutral matches
- [ ] The Final fixture uses neutral venue (no home advantage)

---

## 15. QUICK START: MINIMUM VIABLE PRODUCT

If the full dataset is too large to gather at once, here is the MVP approach:

**MVP (Phase 1 — UCL only):**

1. Enter all 36 UCL clubs with squad values
2. Enter all 144 league phase results
3. Enter all 16 KO playoff results
4. Enter the R16 bracket
5. Run simulation with NO domestic calibration (just squad-value ELO)
6. This gives a working system in ~2-3 hours of data entry

**Full version (Phase 2 — add domestic):** 7. Use football-data.org API to auto-generate all 5 domestic fixture files 8. Re-run with domestic calibration 9. Compare results to MVP — ELO should shift noticeably for clubs whose form differs from their squad value (e.g. a big club underperforming, or an overachiever)

---

## 16. EXAMPLE UNIT TEST (Verify the ELO System Works)

Before filling in real data, test the core math with a known case:

```javascript
// test.js
const { RatingSystem } = require('./simulation');
const CONFIG = require('./config');

const rs = new RatingSystem();

// Real Madrid (1900) vs Brest (1300)
const rmBrest = rs.expectedScore(1900, 1300);
console.assert(rmBrest > 0.97, `Expected ~0.97 but got ${rmBrest}`);

// Arsenal (1900) vs Man City (1947) — close match, slight away underdog
const arsCity = rs.expectedScore(1900, 1947);
console.assert(arsCity > 0.42 && arsCity < 0.48, `Expected ~0.44 but got ${arsCity}`);

// After a 3-0 win for Arsenal over Brest:
const update = rs.updateRatings({ rating: 1900 }, { rating: 1300 }, 3, 0, 'UCL');
console.assert(update.changeA > 0 && update.changeA < 5, `Expected small gain but got ${update.changeA}`);
// (Small gain because Arsenal was already heavily favoured)

// After a 1-0 win for Brest over Arsenal (upset!):
const upset = rs.updateRatings({ rating: 1300 }, { rating: 1900 }, 1, 0, 'UCL');
console.assert(upset.changeA > 50, `Expected large gain for upset but got ${upset.changeA}`);

console.log('All ELO tests passed!');
```

---

## 17. SUMMARY: KEY DIFFERENCES FROM SMG-CUP

| Aspect                | SMG-Cup                      | UCL Sim                                           |
| --------------------- | ---------------------------- | ------------------------------------------------- |
| Teams                 | 16, assigned to pots         | 36 UCL + ~60 domestic-only                        |
| Initial ELO           | Fixed per pot                | Calculated from squad value                       |
| Goals/match           | ~8.2                         | ~2.7                                              |
| K-factor              | 60                           | 30 (UCL), 22 (domestic)                           |
| Home advantage        | None (neutral pitch)         | +65 ELO equivalent                                |
| Competition structure | Single group stage           | League phase → KO playoff → R16 → QF → SF → Final |
| Match format          | Single leg                   | Single (league phase) + two-legged (knockout)     |
| Tie-breaking          | Aggregate goals              | Aggregate + penalties (no away goals)             |
| Data                  | Manually entered ~32 matches | ~1,400 matches (auto-generated via API)           |
| Calibration           | None (pot-based)             | ~1,200 domestic matches as prior                  |
| Output                | Qualification %              | Win UCL %, reach final %, reach SF %, reach QF %  |

---

## 18. USEFUL LINKS

| Resource                   | URL                                                                        | Purpose                   |
| -------------------------- | -------------------------------------------------------------------------- | ------------------------- |
| Transfermarkt (PL squads)  | `https://www.transfermarkt.com/premier-league/startseite/wettbewerb/GB1`   | Squad values              |
| Transfermarkt (La Liga)    | `https://www.transfermarkt.com/primera-division/startseite/wettbewerb/ES1` | Squad values              |
| Transfermarkt (Bundesliga) | `https://www.transfermarkt.com/1-bundesliga/startseite/wettbewerb/L1`      | Squad values              |
| Transfermarkt (Serie A)    | `https://www.transfermarkt.com/serie-a/startseite/wettbewerb/IT1`          | Squad values              |
| Transfermarkt (Ligue 1)    | `https://www.transfermarkt.com/ligue-1/startseite/wettbewerb/FR1`          | Squad values              |
| football-data.org          | `https://www.football-data.org/`                                           | Match results API (free)  |
| FBRef UCL                  | `https://fbref.com/en/comps/8/Champions-League-Stats`                      | Detailed stats            |
| UEFA Official              | `https://www.uefa.com/uefachampionsleague/`                                | Official bracket, results |
| Wikipedia UCL 2025/26      | `https://en.wikipedia.org/wiki/2025%E2%80%9326_UEFA_Champions_League`      | Full fixture list         |
| API-Football               | `https://www.api-football.com/`                                            | Comprehensive match API   |
| OpenLigaDB                 | `https://api.openligadb.de/`                                               | Free Bundesliga API       |

---

_This document contains everything a skilled AI agent needs to implement the UCL 2025/26 ELO simulation system. Start with the MVP (Section 15), validate with the unit tests (Section 16), then expand with domestic calibration for maximum accuracy. The core simulation engine in `smg-cup/simulation.js` is production-quality and should be reused with minimal changes._
