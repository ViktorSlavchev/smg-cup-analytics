// ===================================
// CONFIGURATION
// ===================================

const CONFIG = {
	// ===== What to calculate and show (toggle on the go) =====
	SHOW_PLAYED_MATCHES: true, // Played results with Elo changes (console)
	SHOW_STANDINGS: true, // Current league table (console)
	SHOW_SCHEDULE_DIFFICULTY: true, // Sum of opponents' ratings per team (console + HTML)
	RUN_SIMULATIONS: true, // Monte Carlo probabilities (needed for the HTML report)
	SHOW_SIMULATION_RESULTS: true, // Probabilities, pots, position matrix (console)
	RUN_SCENARIOS: true, // Best-case scenarios for the current week (slow with many open matches)
	GENERATE_HTML: true, // Write tournament-results.html (requires RUN_SIMULATIONS)
	RUN_KNOCKOUT: true, // Also simulate playoffs + knockout → chances to reach each round and win the cup
	SAVE_HISTORY: true, // Save this run's odds to history.json (for the "odds over time" chart)
	GENERATE_CARDS: true, // Instagram cards (1080×1350) in cards/<theme>/, see exportCards.js

	// ===== Social cards =====
	CARD_THEMES: ['paper'], // Variants to make: paper (chosen) | night | clean
	CARD_RENDER_PNG: true, // Save PNGs with headless Edge/Chrome (false = HTML only)
	CARD_SIMULATIONS: 500000, // Used by `node exportCards.js` on its own
	CARD_BRAND: 'SMG Cup', // Top-right wordmark
	CARD_TAGLINE: 'Odds & projections', // Small line under the wordmark
	CARD_HANDLE: '@smgfootball.meets.data', // Footer: the Instagram handle

	// ===== Match Simulation Parameters =====
	// Average total goals in a match (both teams combined)
	// For small field football, typical range: 6-10 goals
	// Change this to match your league's scoring rate
	AVERAGE_GOALS_PER_MATCH: 8.52,
	// Maximum goals to consider in probability distribution
	// Higher values are more accurate but slower to compute
	// Should be at least 2x the average to capture rare high-scoring games
	MAX_GOALS_FOR_SIMULATION: 40,
	// Goal counts follow a negative binomial: same average as Poisson, but more spread
	// (variance = mean + mean²/GOAL_DISPERSION), so lopsided scores like 17–0 are plausible.
	// 6 fits the 40 real results of 2025/26 and 2026/27 best (Poisson fit them much worse).
	// Infinity = plain Poisson. Refit RATING_TO_GOALS_POWER if you change this.
	GOAL_DISPERSION: 6,
	// Share of simulated draws that stand; the rest become one-goal wins (the extra goal goes
	// to each side in proportion to its expected goals). Real draws are rare: 1 in 40 matches,
	// where the goal model alone expects about 3.7. 0.25 is the best fit to those 40 results
	// (about 2.8% draws between even teams). 1 = no adjustment.
	// Refit RATING_TO_GOALS_POWER if you change this.
	DRAW_FACTOR: 0.25,

	// ===== Initial Ratings =====
	// Each team's starting rating is set in data.js (carried over from last season).
	// Teams with no history start at this rating.
	NEW_TEAM_RATING: 1250,

	// ===== Rating Uncertainty =====
	// Each simulated run gives every team a random "true strength" around its rating,
	// so the probabilities reflect that ratings are estimates, not exact.
	// The spread shrinks as a team plays more real matches:
	//   spread = base / sqrt(1 + matchesPlayed / UNCERTAINTY_SHRINK_MATCHES)
	RATING_UNCERTAINTY: true,
	UNCERTAINTY_SD_KNOWN: 60, // Teams carried over from last season
	UNCERTAINTY_SD_GUESSED: 100, // Teams marked guessedRating: true in data.js
	UNCERTAINTY_SHRINK_MATCHES: 4,

	// ===== Rating Update Parameters =====
	// Base K-factor for rating updates (higher = ratings change more per match)
	// Typical values: 20-40 for established teams, 40-60 for volatile/new teams
	K_FACTOR_BASE: 60, // 50

	// Rating scale for win probability calculation
	// Standard Elo uses 400; don't change unless you know what you're doing
	RATING_SCALE: 400,

	// Weight for goal difference in rating updates (0.0 - 1.0)
	// Higher = bigger wins cause larger rating changes
	GOAL_DIFF_WEIGHT: 0.4, // 0.5

	// Weight for total goals in rating updates (0.0 - 1.0)
	// Higher = more goals scored means more confidence in the result
	TOTAL_GOALS_WEIGHT: 0.2, // 0.3

	// Power factor for converting rating difference to goal expectancy
	// Higher = rating differences have bigger impact on expected goals
	// 1.36 is fitted so the simulated win chances (counting a draw as half a win) match
	// the Elo formula used for rating updates, to within about 0.5% for any rating gap.
	// Refit it if you change AVERAGE_GOALS_PER_MATCH, RATING_TO_GOALS_SCALE, GOAL_DISPERSION
	// or DRAW_FACTOR.
	RATING_TO_GOALS_POWER: 1.36, // 1.275 under Poisson goals, 1.38 without DRAW_FACTOR

	// Scale for converting rating difference to goal expectancy
	// Larger values = rating differences have smaller impact
	RATING_TO_GOALS_SCALE: 200,

	// Minimum and maximum expected goals for any team
	// Prevents unrealistic score predictions
	MIN_EXPECTED_GOALS: 0.5,
	MAX_EXPECTED_GOALS: 10.0,

	// ===== Tournament Structure =====
	NUM_TEAMS: 18,
	NUM_POTS: 3,
	MATCHES_PER_TEAM: 4, // Group-stage matches per team
	DIRECT_QUALIFICATION_POSITIONS: 4, // Top N teams qualify directly to next round
	PLAYOFF_POSITIONS: 8, // Next N teams go to playoffs (positions 5-12)
	// Remaining teams are eliminated (positions 13-18)

	// ===== Simulation Settings =====
	// Number of simulations to run
	// More simulations = more accurate probabilities but slower
	// 10,000 = fast preview, 50,000 = good accuracy, 100,000+ = high precision
	NUM_SIMULATIONS: 500000, // 100 000

	// ===== Best Scenarios Analysis =====
	// Your favorite team - will analyze best case scenarios for remaining matches
	// Set to null or '' to disable scenario analysis
	FAVORITE_TEAM: '11B', // last year's 10B

	// Number of scenarios to show (best, good, realistic)
	NUM_SCENARIOS_TO_SHOW: 5,

	// Number of simulations per scenario to calculate probabilities
	// In exhaustive mode (3,125 combos × 1000 = 3.1M mini-sims total)
	// Scenario analysis tries every result combination (5^N) of the current week's open matches.
	// It is skipped when more than this many are still open (5 → 3,125 combos; 9 → ~2 million).
	SCENARIO_MAX_OPEN_MATCHES: 5,

	SCENARIO_SIMULATIONS: 50000, // 50 000

	// Approximate throughput for exhaustive scenario mini-sims (passes per second)
	// Used only for ETA display in console logs.
	// Adjust this after one full run to make ETA more accurate on your machine.
	EXHAUSTIVE_PASSES_PER_SECOND_ESTIMATE: 362852,
};

module.exports = CONFIG;
