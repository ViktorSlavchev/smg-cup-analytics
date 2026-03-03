# Tournament Simulation System

A Monte Carlo simulation system for tournament predictions using Elo ratings and Poisson distribution.

## 📁 File Structure

The codebase has been split into modular files for better organization:

### Core Files

- **`tournament.js`** - Main entry point that orchestrates the simulation
- **`config.js`** - All configuration parameters (ratings, K-factors, simulation settings)
- **`data.js`** - Teams and fixtures data
- **`simulation.js`** - Core simulation logic (RatingSystem, Tournament class)
- **`exportHTML.js`** - HTML report generation
- **`exportText.js`** - Console output and text display functions

### Generated Files

- **`tournament-results.html`** - Generated HTML report with all statistics
- **`styles.css`** - Stylesheet for the HTML report

## 🚀 Usage

Run the simulation:

```bash
node tournament.js
```

This will:

1. Process all played matches and update ratings
2. Display current standings
3. Run 100,000 Monte Carlo simulations
4. Display qualification probabilities and position matrices
5. Analyze best scenarios for your favorite team
6. Generate an HTML report (`tournament-results.html`)

## ⚙️ Configuration

Edit **`config.js`** to customize:

- **Match simulation**: Average goals, Poisson parameters
- **Initial ratings**: Ratings for each pot (1-4)
- **K-factor**: How much ratings change per match
- **Goal weights**: Impact of goal difference and total goals
- **Simulation count**: Number of Monte Carlo iterations
- **Favorite team**: Team to analyze scenarios for

## 📊 Data Files

### teams (in `data.js`)

Define your 16 teams with pot assignments:

```javascript
{ name: '12B', pot: 1, initialRating: CONFIG.POT_1_RATING }
```

### fixtures (in `data.js`)

Define all matches:

```javascript
['HomeTeam', 'AwayTeam', homeGoals, awayGoals];
```

Use `null` for unplayed matches.

## 🧩 Module Structure

### simulation.js

Contains the core simulation engine:

- **Utility functions**: `clamp()`, `poissonProbs()`, `sampleFromProbs()`
- **RatingSystem class**: Elo calculations and match simulation
- **Tournament class**:
    - Team initialization and standings
    - Match processing (played and simulated)
    - Monte Carlo simulation runner
    - Scenario generation and evaluation
    - Helper methods for probability calculations

### exportText.js

Console display functions:

- `displayPlayedMatches()` - Match results with rating changes
- `displayCurrentStandings()` - Current league table
- `displaySimulationResults()` - Qualification probabilities
- `displayPointsAnalysis()` - Points thresholds
- `displayPositionProbabilityMatrix()` - 16x16 position probabilities
- `analyzeBestScenarios()` - Best outcomes for favorite team

### exportHTML.js

- `generateHTMLReport()` - Complete HTML page with:
    - Statistics overview
    - Best scenarios for favorite team
    - Upcoming match predictions (grouped by week)
    - Current standings table
    - Qualification probability table
    - Position probability heatmap
    - Points required analysis

## 🎯 Features

- **Elo Rating System**: Dynamic team strength calculation
- **Poisson Distribution**: Realistic goal prediction
- **Monte Carlo Simulation**: 100,000+ iterations for accuracy
- **Scenario Analysis**: Best case, worst case, and realistic outcomes
- **Match Predictions**: Win/draw/loss probabilities for upcoming matches
- **Position Matrix**: Probability of finishing in each position
- **Points Analysis**: How many points needed for qualification
- **HTML Reports**: Beautiful, responsive web interface
- **Pot Performance**: Average statistics by strength tier

## 📈 Output

### Console Output

- Played matches with rating changes
- Current standings with full statistics
- Qualification probabilities for each team
- Points required for different outcomes
- 16x16 position probability matrix
- Pot performance summary
- Best scenarios for favorite team

### HTML Report (`tournament-results.html`)

- Modern, responsive design
- Color-coded standings and probabilities
- Heatmap visualization for position matrix
- Match prediction cards grouped by week
- Best scenarios section with probability badges
- Mobile-friendly tables

## 🔧 Customization

The modular structure makes it easy to:

- Modify simulation parameters in `config.js`
- Update teams/fixtures in `data.js`
- Adjust display formatting in `exportText.js`
- Customize HTML styling in `exportHTML.js` or `styles.css`
- Extend simulation logic in `simulation.js`

## 📝 Notes

- The system uses Node.js built-in modules (fs)
- No external dependencies required
- Backup file: `tournament-old-backup.js` (1813 lines, original monolithic version)

## 🎨 Design

- Modern, clean interface with Inter font
- Gradient backgrounds and hover effects
- Color-coded pot badges and position indicators
- Responsive grid layout
- Heatmap visualization for probability matrices

## 💾 File Sizes

- `tournament.js`: ~60 lines (main entry point)
- `config.js`: ~95 lines
- `data.js`: ~75 lines
- `simulation.js`: ~480 lines
- `exportText.js`: ~560 lines
- `exportHTML.js`: ~580 lines

**Total**: ~1850 lines (split across 6 organized modules)
**Original**: 1813 lines (single monolithic file)
