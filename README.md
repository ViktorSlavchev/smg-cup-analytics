# ⚽ SMG Cup Simulation System

A Monte Carlo simulation system for tournament predictions using Elo ratings and Poisson goal distribution. Runs 100,000+ simulations to produce qualification probabilities, position matrices, and best-case scenario analysis for every team.

[RESULTS HERE](/tournament-results.html)

## 🚀 Usage

```bash
node tournament.js
```

## 📁 File Structure

```
tournament.js            # Main entry point
config.js                # All configuration parameters
data.js                  # Teams and fixtures data
simulation.js            # Core simulation engine
exportText.js            # Console output functions
exportHTML.js            # HTML report generation
styles.css               # Stylesheet for the HTML report
tournament-results.html  # Generated output (after running)
```

## ⚙️ Configuration

Edit `config.js` to customize:

| Setting                         | Description                                         |
| ------------------------------- | --------------------------------------------------- |
| `NUM_SIMULATIONS`               | Number of Monte Carlo iterations (default: 100,000) |
| `SCENARIO_SIMULATIONS`          | Simulations per scenario combo (default: 1,000)     |
| `AVERAGE_GOALS_PER_MATCH`       | Poisson lambda baseline                             |
| `POT_1_RATING` … `POT_4_RATING` | Initial Elo ratings per pot                         |
| `K_FACTOR_BASE`                 | How much ratings change per match                   |
| `FAVORITE_TEAM`                 | Team to highlight in console scenario analysis      |
| `NUM_SCENARIOS_TO_SHOW`         | Number of best scenarios shown in console           |

## 📊 Data Format

### Teams (`data.js`)

```javascript
{ name: '12B', pot: 1, initialRating: CONFIG.POT_1_RATING }
```

### Fixtures (`data.js`)

```javascript
['HomeTeam', 'AwayTeam', homeGoals, awayGoals][('HomeTeam', 'AwayTeam', null, null)]; // played // unplayed
```

## 🧩 Module Overview

### `simulation.js` (~680 lines)

Core engine:

- **`RatingSystem`** — Elo calculations, match outcome probabilities, rating updates
- **`Tournament`** — standings, match processing, Monte Carlo runner, scenario generation
- **`generateScenariosAllTeams()`** — exhaustively enumerates all outcome combinations (5^N: home big win, home win, draw, away win, away big win) for the current week's remaining fixtures, filters to win-only scenarios per team, and scores each combo with mini-simulations

### `exportText.js` (~470 lines)

Console display functions:

- `displayPlayedMatches()` — match results with Elo changes
- `displayCurrentStandings()` — current league table
- `displaySimulationResults()` — qualification probabilities + pot performance summary
- `displayPositionProbabilityMatrix()` — 16×16 position probability grid
- `analyzeBestScenarios()` — best/realistic scenarios for the configured favorite team

### `exportHTML.js` (~450 lines)

Generates `tournament-results.html` with:

- Stats overview cards
- 🔮 Upcoming match predictions (1 / X / 2 odds per fixture, grouped by week)
- 📊 Current standings with rank circles and qualification zone separator lines
- 🎯 Qualification probabilities (color-coded Direct Qual / Playoffs / Eliminated)
- 📈 Position probability heatmap matrix
- 🌟 Best Scenarios — interactive dropdown to browse best/realistic scenarios for **every team** (client-side, no extra simulations)

## 🎯 How It Works

1. **Played matches** are processed first, updating Elo ratings
2. **Monte Carlo simulation** runs N iterations, each simulating all remaining fixtures with Poisson-distributed goals
3. **Qualification thresholds**: top 4 → direct qualification, 5–12 → playoffs, 13–16 → eliminated
4. **Scenario analysis** exhaustively enumerates all outcome combos for the current week, filters to combos where each team wins their own match, then runs 1,000 mini-simulations per combo to score average position, top-4 chance, and probability — computed once and shared by both console and HTML output

## 📈 Output

### Console

- Played matches with Elo changes
- Current standings
- Qualification probabilities for all 16 teams
- Pot performance averages
- 16×16 position probability matrix
- Best-case / most-realistic scenarios for the configured favorite team

### HTML Report (`tournament-results.html`)

- Dark-themed, responsive design (no external dependencies at runtime)
- Rank circles with color-coded qualification zones (green = direct, gray = playoffs, red = eliminated)
- Separator lines in standings between zone boundaries
- Heatmap for position probability matrix
- Interactive team selector for scenario browsing

## 📝 Notes

- No external dependencies — uses only Node.js built-ins (`fs`)
- Scenarios are computed once and shared between console and HTML to guarantee consistency
- `tournament-old-backup.js` is the original monolithic version (~1,812 lines), kept for reference
