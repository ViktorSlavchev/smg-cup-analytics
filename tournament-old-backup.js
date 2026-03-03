// ===================================
// TOURNAMENT SIMULATION SYSTEM
// 16 teams, 4 pots, group stage format
// ===================================

// =========================
// CONFIGURATION
// =========================

const CONFIG = {
	// ===== Match Simulation Parameters =====
	// Average total goals in a match (both teams combined)
	// For small field football, typical range: 6-10 goals
	// Change this to match your league's scoring rate
	AVERAGE_GOALS_PER_MATCH: 8.2,

	// Maximum goals to consider in probability distribution
	// Higher values are more accurate but slower to compute
	// Should be at least 2x the average to capture rare high-scoring games
	MAX_GOALS_FOR_SIMULATION: 25,

	// ===== Initial Ratings by Pot =====
	// These determine the starting strength of teams in each pot
	// Higher ratings = stronger team
	// The gap between pots affects win probability
	POT_1_RATING: 1600, // Strongest teams // 1500
	POT_2_RATING: 1500, // 1450
	POT_3_RATING: 1400, // 1400
	POT_4_RATING: 1300, // Weakest teams // 1350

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
	RATING_TO_GOALS_POWER: 1.5,

	// Scale for converting rating difference to goal expectancy
	// Larger values = rating differences have smaller impact
	RATING_TO_GOALS_SCALE: 200,

	// Minimum and maximum expected goals for any team
	// Prevents unrealistic score predictions
	MIN_EXPECTED_GOALS: 0.5,
	MAX_EXPECTED_GOALS: 10.0,

	// ===== Tournament Structure =====
	NUM_TEAMS: 16,
	NUM_POTS: 4,
	DIRECT_QUALIFICATION_POSITIONS: 4, // Top N teams qualify directly to next round
	PLAYOFF_POSITIONS: 8, // Next N teams go to playoffs (positions 5-12)
	// Remaining teams are eliminated

	// ===== Simulation Settings =====
	// Number of simulations to run
	// More simulations = more accurate probabilities but slower
	// 10,000 = fast preview, 50,000 = good accuracy, 100,000+ = high precision
	NUM_SIMULATIONS: 100000,

	// ===== Best Scenarios Analysis =====
	// Your favorite team - will analyze best case scenarios for remaining matches
	// Set to null or '' to disable scenario analysis
	FAVORITE_TEAM: '10B',

	// Number of scenarios to show (best, good, realistic)
	NUM_SCENARIOS_TO_SHOW: 5,

	// Number of simulations per scenario to calculate probabilities
	SCENARIO_SIMULATIONS: 5000,
};

// =========================
// UTILITY FUNCTIONS
// =========================

function clamp(x, lo, hi) {
	return Math.max(lo, Math.min(hi, x));
}

function poissonProbs(lambda, maxGoals = CONFIG.MAX_GOALS_FOR_SIMULATION) {
	const probs = new Array(maxGoals + 1).fill(0);
	probs[0] = Math.exp(-lambda);
	let sum = probs[0];
	for (let k = 1; k < maxGoals; k++) {
		probs[k] = probs[k - 1] * (lambda / k);
		sum += probs[k];
	}
	probs[maxGoals] = Math.max(0, 1 - sum);
	return probs;
}

function sampleFromProbs(probs, rng = Math.random) {
	const r = rng();
	let c = 0;
	for (let k = 0; k < probs.length; k++) {
		c += probs[k];
		if (r <= c) return k;
	}
	return probs.length - 1;
}

// =========================
// TEAMS CONFIGURATION
// =========================

// Define your 16 teams here with their pot assignments
const TEAMS = [
	// POT 1 (Strongest)
	{ name: '12B', pot: 1, initialRating: CONFIG.POT_1_RATING },
	{ name: '12V', pot: 1, initialRating: CONFIG.POT_1_RATING },
	{ name: '12A', pot: 1, initialRating: CONFIG.POT_1_RATING },
	{ name: '11A', pot: 1, initialRating: CONFIG.POT_1_RATING },

	// POT 2
	{ name: '12E', pot: 2, initialRating: CONFIG.POT_2_RATING },
	{ name: '11G', pot: 2, initialRating: CONFIG.POT_2_RATING },
	{ name: '12G', pot: 2, initialRating: CONFIG.POT_2_RATING },
	{ name: '12D', pot: 2, initialRating: CONFIG.POT_2_RATING },

	// POT 3
	{ name: '10D', pot: 3, initialRating: CONFIG.POT_3_RATING },
	{ name: '10A', pot: 3, initialRating: CONFIG.POT_3_RATING },
	{ name: '11B', pot: 3, initialRating: CONFIG.POT_3_RATING },
	{ name: '11V', pot: 3, initialRating: CONFIG.POT_3_RATING },

	// POT 4 (Weakest)
	{ name: '10B', pot: 4, initialRating: CONFIG.POT_4_RATING },
	{ name: '9AVD', pot: 4, initialRating: CONFIG.POT_4_RATING },
	{ name: '9BGE', pot: 4, initialRating: CONFIG.POT_4_RATING },
	{ name: '8ALL', pot: 4, initialRating: CONFIG.POT_4_RATING },
];

// =========================
// MATCH FIXTURES
// =========================

// Define all matches to be played
// Format: [homeTeam, awayTeam, homeGoals, awayGoals]
// Leave goals as null for matches not yet played
const FIXTURES = [
	// Example fixtures - replace with your actual draw
	// Each team plays 4 matches (one against each pot)

	// Week 1
	['12D', '10A', 10, 3],
	['12A', '10B', 2, 3],
	['11G', '10D', 3, 2],
	['12E', '11B', 5, 2],
	['11A', '9BGE', 6, 3],
	['12G', '11V', 7, 3],
	['12V', '8ALL', 1, 9],
	['12B', '9AVD', 7, 3],

	// Week 2
	['12B', '11B', 9, 6],
	['11A', '10A', 4, 2],
	['12V', '10D', 3, 9],
	['12G', '8ALL', 8, 3],
	['12A', '11V', 3, 1],
	['11G', '9BGE', 2, 1],
	['12E', '9AVD', 5, 0],
	['12D', '10B', 4, 3],

	// Week 3

	['12A', '11G', null, null],
	['12V', '12G', null, null],
	['11A', '12D', null, null],
	['12B', '12E', null, null],
	['11V', '8ALL', null, null],
	['11B', '10B', 1, 3],
	['10A', '9AVD', null, null],
	['10D', '9BGE', null, null],

	// Week 4

	['10B', '9BGE', null, null],
	['10D', '10A', null, null],
	['11V', '11B', null, null],
	['9AVD', '8ALL', null, null],
	['12G', '12D', null, null],
	['12B', '12V', null, null],
	['11G', '12E', null, null],
	['12A', '11A', null, null],
];

// =========================
// RATING SYSTEM
// =========================

class RatingSystem {
	constructor() {
		// K-factor for rating updates - higher = more volatile
		this.K_BASE = CONFIG.K_FACTOR_BASE;
		// Base expected goals per match (each team averages half the total)
		this.BASE_LAMBDA = CONFIG.AVERAGE_GOALS_PER_MATCH / 2;
		// Rating difference scale for win probability calculation
		this.RATING_SCALE = CONFIG.RATING_SCALE;
	}

	// Calculate expected score (probability of winning)
	expectedScore(ratingA, ratingB) {
		return 1 / (1 + Math.pow(10, (ratingB - ratingA) / this.RATING_SCALE));
	}

	// Calculate expected goals for each team
	expectedGoals(ratingA, ratingB) {
		const diff = ratingA - ratingB;
		// Convert rating difference to goal expectancy multiplier
		// Higher rated team scores more, concedes less
		const multiplierA = Math.pow(CONFIG.RATING_TO_GOALS_POWER, diff / CONFIG.RATING_TO_GOALS_SCALE);
		const multiplierB = Math.pow(CONFIG.RATING_TO_GOALS_POWER, -diff / CONFIG.RATING_TO_GOALS_SCALE);

		return {
			lambdaA: clamp(this.BASE_LAMBDA * multiplierA, CONFIG.MIN_EXPECTED_GOALS, CONFIG.MAX_EXPECTED_GOALS),
			lambdaB: clamp(this.BASE_LAMBDA * multiplierB, CONFIG.MIN_EXPECTED_GOALS, CONFIG.MAX_EXPECTED_GOALS),
		};
	}

	// Update ratings based on match result
	updateRatings(teamA, teamB, goalsA, goalsB) {
		const expectedA = this.expectedScore(teamA.rating, teamB.rating);
		const expectedB = 1 - expectedA;

		// Actual score (1 for win, 0.5 for draw, 0 for loss)
		let actualA, actualB;
		if (goalsA > goalsB) {
			actualA = 1;
			actualB = 0;
		} else if (goalsA < goalsB) {
			actualA = 0;
			actualB = 1;
		} else {
			actualA = 0.5;
			actualB = 0.5;
		}

		// Goal difference factor (magnifies rating change for big wins)
		const goalDiff = Math.abs(goalsA - goalsB);
		const goalDiffMultiplier = Math.log(goalDiff + 1) * CONFIG.GOAL_DIFF_WEIGHT + 1;

		// Total goals factor (more goals = more information, more confidence in result)
		const totalGoals = goalsA + goalsB;
		const goalsMultiplier = Math.log(totalGoals + 1) * CONFIG.TOTAL_GOALS_WEIGHT + 1;

		// Combined multiplier
		const multiplier = goalDiffMultiplier * goalsMultiplier;

		// Calculate K-factor (importance of this match)
		const K = this.K_BASE * multiplier;

		// Update ratings
		const changeA = K * (actualA - expectedA);
		const changeB = K * (actualB - expectedB);

		return {
			newRatingA: teamA.rating + changeA,
			newRatingB: teamB.rating + changeB,
			changeA: changeA,
			changeB: changeB,
			expectedA: expectedA,
		};
	}

	// Simulate a match based on ratings
	simulateMatch(teamA, teamB) {
		const { lambdaA, lambdaB } = this.expectedGoals(teamA.rating, teamB.rating);

		const probsA = poissonProbs(lambdaA, CONFIG.MAX_GOALS_FOR_SIMULATION);
		const probsB = poissonProbs(lambdaB, CONFIG.MAX_GOALS_FOR_SIMULATION);

		const goalsA = sampleFromProbs(probsA);
		const goalsB = sampleFromProbs(probsB);

		return { goalsA, goalsB };
	}
}

// =========================
// TOURNAMENT CLASS
// =========================

class Tournament {
	constructor(teams, fixtures) {
		this.originalTeams = teams;
		this.fixtures = fixtures;
		this.ratingSystem = new RatingSystem();
		this.initializeTeams();
		this.processPlayedMatches();
	}

	initializeTeams() {
		// Create working copy with current ratings
		this.teams = this.originalTeams.map((t) => ({
			...t,
			rating: t.initialRating,
			played: 0,
			wins: 0,
			draws: 0,
			losses: 0,
			goalsFor: 0,
			goalsAgainst: 0,
			points: 0,
		}));

		// Create lookup map
		this.teamMap = {};
		this.teams.forEach((team) => {
			this.teamMap[team.name] = team;
		});
	}

	processPlayedMatches() {
		// Process all matches that have been played (have scores)
		this.fixtures.forEach((fixture) => {
			const [homeTeamName, awayTeamName, homeGoals, awayGoals] = fixture;

			if (homeGoals !== null && awayGoals !== null) {
				const homeTeam = this.teamMap[homeTeamName];
				const awayTeam = this.teamMap[awayTeamName];

				// Update ratings
				const update = this.ratingSystem.updateRatings(homeTeam, awayTeam, homeGoals, awayGoals);

				homeTeam.rating = update.newRatingA;
				awayTeam.rating = update.newRatingB;

				// Update match statistics
				this.updateTeamStats(homeTeam, homeGoals, awayGoals);
				this.updateTeamStats(awayTeam, awayGoals, homeGoals);
			}
		});
	}

	updateTeamStats(team, goalsFor, goalsAgainst) {
		team.played++;
		team.goalsFor += goalsFor;
		team.goalsAgainst += goalsAgainst;

		if (goalsFor > goalsAgainst) {
			team.wins++;
			team.points += 3;
		} else if (goalsFor === goalsAgainst) {
			team.draws++;
			team.points += 1;
		} else {
			team.losses++;
		}
	}

	// Get remaining (unplayed) fixtures
	getRemainingFixtures() {
		return this.fixtures.filter((fixture) => fixture[2] === null || fixture[3] === null);
	}

	// Get current week's remaining fixtures (assuming 8 matches per week)
	getCurrentWeekFixtures() {
		const playedCount = this.fixtures.filter((f) => f[2] !== null && f[3] !== null).length;
		const currentWeekStart = Math.floor(playedCount / 8) * 8;
		const currentWeekEnd = currentWeekStart + 8;

		return this.fixtures.slice(currentWeekStart, currentWeekEnd).filter((fixture) => fixture[2] === null || fixture[3] === null);
	}

	// Simulate remaining matches
	simulateRemainingMatches() {
		// Create a simulation snapshot
		const simTeams = this.teams.map((t) => ({ ...t }));
		const simTeamMap = {};
		simTeams.forEach((t) => {
			simTeamMap[t.name] = t;
		});

		this.fixtures.forEach((fixture) => {
			const [homeTeamName, awayTeamName, homeGoals, awayGoals] = fixture;

			// Only simulate unplayed matches
			if (homeGoals === null || awayGoals === null) {
				const homeTeam = simTeamMap[homeTeamName];
				const awayTeam = simTeamMap[awayTeamName];

				const result = this.ratingSystem.simulateMatch(homeTeam, awayTeam);

				this.updateTeamStats(homeTeam, result.goalsA, result.goalsB);
				this.updateTeamStats(awayTeam, result.goalsB, result.goalsA);
			}
		});

		return simTeams;
	}

	// Run multiple simulations
	runSimulations(numSims = 10000) {
		const qualificationCounts = {};
		const playoffCounts = {};
		const eliminationCounts = {};
		const positionCounts = {};
		const pointsToOutcome = {}; // Track points -> outcome mapping
		const pointsCounts = {}; // Track points distribution per team

		// Initialize counters
		this.teams.forEach((team) => {
			qualificationCounts[team.name] = 0;
			playoffCounts[team.name] = 0;
			eliminationCounts[team.name] = 0;
			positionCounts[team.name] = Array(16).fill(0);
			pointsCounts[team.name] = Array(13).fill(0); // 0-12 possible points (4 matches)
		});

		// Initialize points tracking (0 to 12 possible points from 4 matches)
		for (let pts = 0; pts <= 12; pts++) {
			pointsToOutcome[pts] = { qualified: 0, playoff: 0, eliminated: 0, total: 0 };
		}

		console.log(`\n🔄 Running ${numSims} simulations...\n`);

		for (let i = 0; i < numSims; i++) {
			const finalStandings = this.simulateRemainingMatches();

			// Sort by points, then goal difference, then goals scored
			finalStandings.sort((a, b) => {
				if (b.points !== a.points) return b.points - a.points;
				const gdA = a.goalsFor - a.goalsAgainst;
				const gdB = b.goalsFor - b.goalsAgainst;
				if (gdB !== gdA) return gdB - gdA;
				if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
				return b.rating - a.rating; // Tiebreaker by rating
			});

			// Count outcomes
			finalStandings.forEach((team, position) => {
				positionCounts[team.name][position]++;
				pointsCounts[team.name][team.points]++; // Track points distribution

				// Track points to outcome
				const pts = team.points;
				pointsToOutcome[pts].total++;

				if (position < 4) {
					qualificationCounts[team.name]++;
					pointsToOutcome[pts].qualified++;
				} else if (position < 12) {
					playoffCounts[team.name]++;
					pointsToOutcome[pts].playoff++;
				} else {
					eliminationCounts[team.name]++;
					pointsToOutcome[pts].eliminated++;
				}
			});
		}

		return {
			qualificationCounts,
			playoffCounts,
			eliminationCounts,
			positionCounts,
			pointsToOutcome,
			pointsCounts,
			numSims,
		};
	}

	// Display current standings
	displayCurrentStandings() {
		const standings = [...this.teams].sort((a, b) => {
			if (b.points !== a.points) return b.points - a.points;
			const gdA = a.goalsFor - a.goalsAgainst;
			const gdB = b.goalsFor - b.goalsAgainst;
			if (gdB !== gdA) return gdB - gdA;
			if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
			return b.rating - a.rating;
		});

		console.log('\n' + '='.repeat(100));
		console.log('CURRENT STANDINGS (After Played Matches)');
		console.log('='.repeat(100));
		console.log('Pos | Team              | Pot | Rating | P  | W  | D  | L  | GF  | GA  | GD   | Pts | Rating Change');
		console.log('-'.repeat(100));

		standings.forEach((team, idx) => {
			const gd = team.goalsFor - team.goalsAgainst;
			const ratingChange = team.rating - team.initialRating;
			const changeStr = ratingChange >= 0 ? `+${ratingChange.toFixed(1)}` : ratingChange.toFixed(1);
			const gdStr = gd >= 0 ? '+' + gd : String(gd);

			console.log(
				`${String(idx + 1).padStart(3)} | ${team.name.padEnd(17)} | ${team.pot}   | ${team.rating.toFixed(0).padStart(4)} | ` +
					`${String(team.played).padStart(2)} | ${String(team.wins).padStart(2)} | ${String(team.draws).padStart(2)} | ` +
					`${String(team.losses).padStart(2)} | ${String(team.goalsFor).padStart(3)} | ${String(team.goalsAgainst).padStart(3)} | ` +
					`${gdStr.padStart(4)} | ${String(team.points).padStart(3)} | ${changeStr.padStart(6)}`,
			);
		});

		console.log('='.repeat(100));
	}

	// Display simulation results
	displaySimulationResults(results) {
		const { qualificationCounts, playoffCounts, eliminationCounts, positionCounts, pointsToOutcome, pointsCounts, numSims } = results;

		// Calculate probabilities and sort by direct qualification chance
		const probabilities = this.teams.map((team) => {
			// Calculate average points
			const avgPoints = pointsCounts[team.name].reduce((sum, count, pts) => sum + count * pts, 0) / numSims;

			// Calculate mode points (most frequent)
			let modePoints = 0;
			let maxPointsCount = 0;
			pointsCounts[team.name].forEach((count, pts) => {
				if (count > maxPointsCount) {
					maxPointsCount = count;
					modePoints = pts;
				}
			});

			// Calculate mode position (most frequent)
			let modePosition = 1;
			let maxPosCount = 0;
			positionCounts[team.name].forEach((count, pos) => {
				if (count > maxPosCount) {
					maxPosCount = count;
					modePosition = pos + 1;
				}
			});

			return {
				name: team.name,
				pot: team.pot,
				rating: team.rating,
				initialRating: team.initialRating,
				currentPoints: team.points,
				matchesRemaining: 4 - team.played, // Assuming 4 matches total per team
				qualProb: (qualificationCounts[team.name] / numSims) * 100,
				playoffProb: (playoffCounts[team.name] / numSims) * 100,
				elimProb: (eliminationCounts[team.name] / numSims) * 100,
				avgPosition: positionCounts[team.name].reduce((sum, count, pos) => sum + count * (pos + 1), 0) / numSims,
				avgPoints: avgPoints,
				modePoints: modePoints,
				modePosition: modePosition,
				positions: positionCounts[team.name],
			};
		});

		probabilities.sort((a, b) => b.qualProb - a.qualProb);

		// Display points analysis first
		this.displayPointsAnalysis(pointsToOutcome, numSims);

		console.log('\n' + '='.repeat(110));
		console.log('QUALIFICATION PROBABILITIES');
		console.log('='.repeat(110));
		console.log('Team              | Rating | Direct Qual | Playoffs  | Eliminated | Avg Pos | Avg Pts | Mode Pts | Mode Pos');
		console.log('-'.repeat(110));

		probabilities.forEach((team) => {
			console.log(
				`${team.name.padEnd(17)} | ${team.rating.toFixed(0).padStart(6)} | ` +
					`${team.qualProb.toFixed(2).padStart(10)}% | ${team.playoffProb.toFixed(2).padStart(8)}% | ` +
					`${team.elimProb.toFixed(2).padStart(9)}% | ${team.avgPosition.toFixed(2).padStart(7)} | ` +
					`${team.avgPoints.toFixed(2).padStart(7)} | ${String(team.modePoints).padStart(8)} | ${String(team.modePosition).padStart(8)}`,
			);
		});

		console.log('='.repeat(110));

		// Display pot performance
		console.log('\n' + '='.repeat(70));
		console.log('POT PERFORMANCE SUMMARY');
		console.log('='.repeat(70));

		for (let pot = 1; pot <= 4; pot++) {
			const potTeams = probabilities.filter((t) => t.pot === pot);
			const avgQual = potTeams.reduce((sum, t) => sum + t.qualProb, 0) / potTeams.length;
			const avgPlayoff = potTeams.reduce((sum, t) => sum + t.playoffProb, 0) / potTeams.length;
			const avgElim = potTeams.reduce((sum, t) => sum + t.elimProb, 0) / potTeams.length;
			const avgPos = potTeams.reduce((sum, t) => sum + t.avgPosition, 0) / potTeams.length;

			console.log(`\nPot ${pot}:`);
			console.log(`  Average Direct Qualification: ${avgQual.toFixed(2)}%`);
			console.log(`  Average Playoff Qualification: ${avgPlayoff.toFixed(2)}%`);
			console.log(`  Average Elimination: ${avgElim.toFixed(2)}%`);
			console.log(`  Average Position: ${avgPos.toFixed(2)}`);
		}

		console.log('\n' + '='.repeat(70));

		// Display position probability matrix
		this.displayPositionProbabilityMatrix(probabilities, positionCounts, numSims);
	}

	// Display position probability matrix
	displayPositionProbabilityMatrix(probabilities, positionCounts, numSims) {
		const width = 160;
		console.log('\n' + '='.repeat(width));
		console.log('POSITION PROBABILITY MATRIX (%)');
		console.log('='.repeat(width));

		// Header row
		let header = '#  | Team           | Avg Pts | Mode |';
		for (let pos = 1; pos <= 16; pos++) {
			header += ` ${String(pos).padStart(4)} |`;
		}
		console.log(header);
		console.log('-'.repeat(width));

		// Sort by average position (best teams first)
		const sortedTeams = [...probabilities].sort((a, b) => a.avgPosition - b.avgPosition);

		// Display each team's row
		sortedTeams.forEach((team, idx) => {
			let row = `${String(idx + 1).padStart(2)} | ${team.name.padEnd(14)} | ${team.avgPoints.toFixed(1).padStart(7)} | ${String(team.modePoints).padStart(4)} |`;

			// Add probability for each position
			for (let pos = 0; pos < 16; pos++) {
				const prob = (positionCounts[team.name][pos] / numSims) * 100;
				if (prob >= 0.05) {
					row += ` ${prob.toFixed(1).padStart(4)} |`;
				} else if (prob > 0) {
					row += '  <.1 |';
				} else {
					row += '      |';
				}
			}
			console.log(row);
		});

		console.log('='.repeat(width));
	}

	// Display points analysis
	displayPointsAnalysis(pointsToOutcome, numSims) {
		console.log('\n' + '='.repeat(90));
		console.log('POINTS REQUIRED FOR QUALIFICATION');
		console.log('='.repeat(90));

		console.log('\nPoints | Total  | Direct Qual | Playoffs  | Eliminated');
		console.log('-'.repeat(67));

		// Display points distribution
		for (let pts = 12; pts >= 0; pts--) {
			const data = pointsToOutcome[pts];
			if (data.total === 0) continue;

			const qualPct = (data.qualified / data.total) * 100;
			const playoffPct = (data.playoff / data.total) * 100;
			const elimPct = (data.eliminated / data.total) * 100;

			console.log(
				`${String(pts).padStart(6)} | ${String(data.total).padStart(6)} | ` +
					`${qualPct.toFixed(1).padStart(10)}% | ${playoffPct.toFixed(1).padStart(8)}% | ${elimPct.toFixed(1).padStart(9)}%`,
			);
		}

		console.log('\n' + '='.repeat(90));

		// Find key thresholds
		let minQualPoints = null;
		let maxElimPoints = null;
		let safeQualPoints = null;
		let safePlayoffPoints = null;

		for (let pts = 0; pts <= 12; pts++) {
			const data = pointsToOutcome[pts];
			if (data.total === 0) continue;

			const qualPct = (data.qualified / data.total) * 100;
			const playoffPct = (data.playoff / data.total) * 100;
			const elimPct = (data.eliminated / data.total) * 100;

			// Minimum points that ever qualified directly
			if (data.qualified > 0 && (minQualPoints === null || pts < minQualPoints)) {
				minQualPoints = pts;
			}

			// Maximum points that ever got eliminated
			if (data.eliminated > 0 && (maxElimPoints === null || pts > maxElimPoints)) {
				maxElimPoints = pts;
			}

			// Safe qualification (>95% chance)
			if (qualPct >= 95 && (safeQualPoints === null || pts < safeQualPoints)) {
				safeQualPoints = pts;
			}

			// Safe playoff spot (>95% chance of at least playoff)
			if (qualPct + playoffPct >= 95 && (safePlayoffPoints === null || pts < safePlayoffPoints)) {
				safePlayoffPoints = pts;
			}
		}

		console.log('KEY THRESHOLDS:');
		console.log(`  Safe Direct Qualification (≥95%): ${safeQualPoints !== null ? safeQualPoints + ' points' : 'N/A (need more data)'}`);
		console.log(`  Minimum Direct Qualification seen: ${minQualPoints !== null ? minQualPoints + ' points' : 'None'}`);
		console.log(`  Safe Playoff Spot (≥95%): ${safePlayoffPoints !== null ? safePlayoffPoints + ' points' : 'N/A (need more data)'}`);
		console.log(`  Maximum Elimination seen: ${maxElimPoints !== null ? maxElimPoints + ' points' : 'None'}`);
		console.log('='.repeat(90));
	}

	// Analyze best scenarios for favorite team
	analyzeBestScenarios(favoriteTeam, numScenarios = 5, results) {
		// Validate favorite team exists
		if (!this.teamMap[favoriteTeam]) {
			console.log(`\n⚠️  Team "${favoriteTeam}" not found. Please check FAVORITE_TEAM setting.`);
			return;
		}

		const remainingFixtures = this.getCurrentWeekFixtures();

		if (remainingFixtures.length === 0) {
			console.log(`\n⚠️  No remaining matches in current week to analyze.`);
			return;
		}

		// Filter out fixtures involving the favorite team
		const otherFixtures = remainingFixtures.filter((f) => f[0] !== favoriteTeam && f[1] !== favoriteTeam);

		if (otherFixtures.length === 0) {
			console.log(`\n⚠️  No other matches in current week to analyze.`);
			return;
		}

		console.log(`\n${'='.repeat(100)}`);
		console.log(`🎯 BEST SCENARIOS ANALYSIS FOR ${favoriteTeam}`);
		console.log(`${'='.repeat(100)}`);
		console.log(`Current Position: ${this.getCurrentPosition(favoriteTeam)}`);
		console.log(`Current Points: ${this.teamMap[favoriteTeam].points}`);
		console.log(`Current Rating: ${this.teamMap[favoriteTeam].rating.toFixed(0)}`);
		console.log(`\nAnalyzing ${otherFixtures.length} other matches in current week...`);

		// Display team-specific scenarios for favorite team
		const favTeamData = {
			name: favoriteTeam,
			currentPoints: this.teamMap[favoriteTeam].points,
			matchesRemaining: 4 - this.teamMap[favoriteTeam].played,
		};
		this.displaySingleTeamScenarios(favTeamData);

		// Display favorite team's most likely positions
		this.displaySingleTeamPositions(favoriteTeam, results);

		// Display all match probabilities (including favorite team's matches)
		console.log(`\n${'='.repeat(100)}`);
		console.log(`MATCH PROBABILITIES (Current Week Remaining Matches)`);
		console.log(`${'='.repeat(100)}`);
		console.log(``);

		remainingFixtures.forEach((fixture) => {
			const homeTeam = this.teamMap[fixture[0]];
			const awayTeam = this.teamMap[fixture[1]];

			// Calculate all outcome probabilities
			const homeWinProb = this.calculateMatchProbability(homeTeam, awayTeam, 'home') * 100;
			const homeBigWinProb = this.calculateMatchProbability(homeTeam, awayTeam, 'home_big') * 100;
			const drawProb = this.calculateMatchProbability(homeTeam, awayTeam, 'draw') * 100;
			const awayWinProb = this.calculateMatchProbability(homeTeam, awayTeam, 'away') * 100;
			const awayBigWinProb = this.calculateMatchProbability(homeTeam, awayTeam, 'away_big') * 100;

			const totalHomeProb = homeWinProb + homeBigWinProb;
			const totalAwayProb = awayWinProb + awayBigWinProb;

			// Mark favorite team's match with an indicator
			const isFavMatch = fixture[0] === favoriteTeam || fixture[1] === favoriteTeam;
			const indicator = isFavMatch ? ' ⭐' : '';

			console.log(`${fixture[0]} vs ${fixture[1]}:  ${totalHomeProb.toFixed(1)}% - ${drawProb.toFixed(1)}% - ${totalAwayProb.toFixed(1)}%${indicator}`);
		});

		console.log(``);
		console.log(`${'='.repeat(100)}`);

		// Generate all possible outcomes for other matches
		const scenarios = this.generateScenarios(otherFixtures, favoriteTeam);

		// Sort scenarios by expected position (best first)
		scenarios.sort((a, b) => a.avgPosition - b.avgPosition);

		// Find a realistic scenario with at least 25% probability
		const scenariosByProbability = [...scenarios].sort((a, b) => b.probability - a.probability);
		const realisticScenario = scenariosByProbability.find((s) => s.probability >= 25) || scenariosByProbability[0];

		// Display top scenarios
		console.log(`\n${'='.repeat(100)}`);
		console.log(`TOP ${Math.min(numScenarios - 1, scenarios.length)} BEST SCENARIOS + MOST REALISTIC`);
		console.log(`${'='.repeat(100)}`);

		for (let i = 0; i < Math.min(numScenarios - 1, scenarios.length); i++) {
			const scenario = scenarios[i];
			let label = '';
			if (i === 0) label = '🏆 BEST CASE';
			else label = `✨ GOOD CASE #${i}`;

			console.log(`\n${'-'.repeat(100)}`);
			console.log(`${label}`);
			console.log(`${'-'.repeat(100)}`);
			console.log(`Scenario Probability: ${scenario.probability.toFixed(4)}%`);
			console.log(
				`Expected Position: ${scenario.avgPosition.toFixed(2)} (${scenario.top4Prob.toFixed(1)}% Top 4, ${scenario.top12Prob.toFixed(1)}% Top 12)`,
			);
			console.log(`Expected Points: ${scenario.avgPoints.toFixed(1)}`);
			console.log(`Expected Rating: ${scenario.avgRating.toFixed(0)}`);
			console.log(`\nRequired Results:`);

			scenario.results.forEach((result) => {
				const homeTeam = this.teamMap[result.home];
				const awayTeam = this.teamMap[result.away];
				const homeProbability = this.calculateMatchProbability(homeTeam, awayTeam, result.outcome);

				let outcomeDesc = '';
				if (result.outcome === 'home_big') {
					outcomeDesc = `${result.home} BEATS ${result.away} by 3+ goals`;
				} else if (result.outcome === 'home') {
					outcomeDesc = `${result.home} beats ${result.away}`;
				} else if (result.outcome === 'draw') {
					outcomeDesc = `${result.home} draws with ${result.away}`;
				} else if (result.outcome === 'away') {
					outcomeDesc = `${result.away} beats ${result.home}`;
				} else if (result.outcome === 'away_big') {
					outcomeDesc = `${result.away} BEATS ${result.home} by 3+ goals`;
				}

				console.log(`  • ${outcomeDesc.padEnd(50)} (${(homeProbability * 100).toFixed(1)}% chance)`);
			});
		}

		// Display the most realistic scenario
		console.log(`\n${'-'.repeat(100)}`);
		console.log(`📊 MOST REALISTIC SCENARIO (Highest Probability)`);
		console.log(`${'-'.repeat(100)}`);
		console.log(`Scenario Probability: ${realisticScenario.probability.toFixed(4)}%`);
		console.log(
			`Expected Position: ${realisticScenario.avgPosition.toFixed(2)} (${realisticScenario.top4Prob.toFixed(1)}% Top 4, ${realisticScenario.top12Prob.toFixed(1)}% Top 12)`,
		);
		console.log(`Expected Points: ${realisticScenario.avgPoints.toFixed(1)}`);
		console.log(`Expected Rating: ${realisticScenario.avgRating.toFixed(0)}`);
		console.log(`\nRequired Results:`);

		realisticScenario.results.forEach((result) => {
			const homeTeam = this.teamMap[result.home];
			const awayTeam = this.teamMap[result.away];
			const homeProbability = this.calculateMatchProbability(homeTeam, awayTeam, result.outcome);

			let outcomeDesc = '';
			if (result.outcome === 'home_big') {
				outcomeDesc = `${result.home} BEATS ${result.away} by 3+ goals`;
			} else if (result.outcome === 'home') {
				outcomeDesc = `${result.home} beats ${result.away}`;
			} else if (result.outcome === 'draw') {
				outcomeDesc = `${result.home} draws with ${result.away}`;
			} else if (result.outcome === 'away') {
				outcomeDesc = `${result.away} beats ${result.home}`;
			} else if (result.outcome === 'away_big') {
				outcomeDesc = `${result.away} BEATS ${result.home} by 3+ goals`;
			}

			console.log(`  • ${outcomeDesc.padEnd(50)} (${(homeProbability * 100).toFixed(1)}% chance)`);
		});

		console.log(`\n${'='.repeat(100)}`);
	}

	// Generate scenarios for other matches
	generateScenarios(fixtures, favoriteTeam) {
		// Exclude draws - very rare in high-scoring league
		const outcomes = ['home_big', 'home', 'away', 'away_big'];
		const scenarios = [];

		// Generate all possible combinations (limited to prevent explosion)
		const maxCombinations = 2000;
		const numFixtures = fixtures.length;

		if (Math.pow(outcomes.length, numFixtures) > maxCombinations) {
			// Sample random scenarios instead of exhaustive search
			for (let i = 0; i < maxCombinations; i++) {
				const results = fixtures.map((fixture) => {
					const outcome = outcomes[Math.floor(Math.random() * outcomes.length)];
					return { home: fixture[0], away: fixture[1], outcome };
				});

				const evaluation = this.evaluateScenario(results, favoriteTeam);
				scenarios.push({ results, ...evaluation });
			}
		} else {
			// Exhaustive search for small number of fixtures
			const generateCombinations = (index, currentResults) => {
				if (index === fixtures.length) {
					const evaluation = this.evaluateScenario(currentResults, favoriteTeam);
					scenarios.push({ results: [...currentResults], ...evaluation });
					return;
				}

				const fixture = fixtures[index];
				for (const outcome of outcomes) {
					currentResults.push({ home: fixture[0], away: fixture[1], outcome });
					generateCombinations(index + 1, currentResults);
					currentResults.pop();
				}
			};

			generateCombinations(0, []);
		}

		return scenarios;
	}

	// Evaluate a scenario by simulating with those results
	evaluateScenario(results, favoriteTeam) {
		const numSims = CONFIG.SCENARIO_SIMULATIONS;
		let totalPosition = 0;
		let totalPoints = 0;
		let totalRating = 0;
		let top4Count = 0;
		let top12Count = 0;
		let scenarioProbability = 1.0;

		// Calculate scenario probability
		results.forEach((result) => {
			const homeTeam = this.teamMap[result.home];
			const awayTeam = this.teamMap[result.away];
			const prob = this.calculateMatchProbability(homeTeam, awayTeam, result.outcome);
			scenarioProbability *= prob; // prob is already a fraction (0-1)
		});

		// Run simulations with these fixed results
		for (let i = 0; i < numSims; i++) {
			const simTeams = this.teams.map((t) => ({ ...t }));
			const simTeamMap = {};
			simTeams.forEach((t) => {
				simTeamMap[t.name] = t;
			});

			// Apply the scenario results
			results.forEach((result) => {
				const homeTeam = simTeamMap[result.home];
				const awayTeam = simTeamMap[result.away];
				const scores = this.outcomeToScore(homeTeam, awayTeam, result.outcome);

				const update = this.ratingSystem.updateRatings(homeTeam, awayTeam, scores.home, scores.away);
				homeTeam.rating = update.newRatingA;
				awayTeam.rating = update.newRatingB;

				this.updateTeamStats(homeTeam, scores.home, scores.away);
				this.updateTeamStats(awayTeam, scores.away, scores.home);
			});

			// Simulate remaining matches normally
			const remainingFixtures = this.getRemainingFixtures();
			const currentWeekFixtures = this.getCurrentWeekFixtures();
			const resultsSet = new Set(results.map((r) => `${r.home}-${r.away}`));

			remainingFixtures.forEach((fixture) => {
				const fixtureKey = `${fixture[0]}-${fixture[1]}`;
				// Skip fixtures we've already set in this scenario and current week fixtures
				const isCurrentWeek = currentWeekFixtures.some((f) => f[0] === fixture[0] && f[1] === fixture[1]);

				if (!resultsSet.has(fixtureKey) && !isCurrentWeek) {
					const homeTeam = simTeamMap[fixture[0]];
					const awayTeam = simTeamMap[fixture[1]];

					const result = this.ratingSystem.simulateMatch(homeTeam, awayTeam);

					const update = this.ratingSystem.updateRatings(homeTeam, awayTeam, result.goalsA, result.goalsB);
					homeTeam.rating = update.newRatingA;
					awayTeam.rating = update.newRatingB;

					this.updateTeamStats(homeTeam, result.goalsA, result.goalsB);
					this.updateTeamStats(awayTeam, result.goalsB, result.goalsA);
				}
			});

			// Sort standings
			simTeams.sort((a, b) => {
				if (b.points !== a.points) return b.points - a.points;
				const gdA = a.goalsFor - a.goalsAgainst;
				const gdB = b.goalsFor - b.goalsAgainst;
				if (gdB !== gdA) return gdB - gdA;
				if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
				return b.rating - a.rating;
			});

			// Find favorite team position
			const position = simTeams.findIndex((t) => t.name === favoriteTeam) + 1;
			const favTeam = simTeams.find((t) => t.name === favoriteTeam);

			totalPosition += position;
			totalPoints += favTeam.points;
			totalRating += favTeam.rating;
			if (position <= 4) top4Count++;
			if (position <= 12) top12Count++;
		}

		return {
			avgPosition: totalPosition / numSims,
			avgPoints: totalPoints / numSims,
			avgRating: totalRating / numSims,
			top4Prob: (top4Count / numSims) * 100,
			top12Prob: (top12Count / numSims) * 100,
			probability: scenarioProbability * 100,
		};
	}

	// Convert outcome to score
	outcomeToScore(homeTeam, awayTeam, outcome) {
		const { lambdaA, lambdaB } = this.ratingSystem.expectedGoals(homeTeam.rating, awayTeam.rating);

		if (outcome === 'home_big') {
			// Home wins by 3+ goals
			const homeGoals = Math.max(4, Math.round(lambdaA * 1.3));
			const awayGoals = Math.max(0, Math.round(lambdaB * 0.7));
			return { home: homeGoals, away: Math.min(awayGoals, homeGoals - 3) };
		} else if (outcome === 'home') {
			// Home wins by 1-2 goals
			const homeGoals = Math.max(2, Math.round(lambdaA));
			const awayGoals = Math.round(lambdaB * 0.9);
			return { home: homeGoals, away: Math.min(awayGoals, homeGoals - 1) };
		} else if (outcome === 'draw') {
			const goals = Math.round((lambdaA + lambdaB) / 2);
			return { home: goals, away: goals };
		} else if (outcome === 'away') {
			// Away wins by 1-2 goals
			const awayGoals = Math.max(2, Math.round(lambdaB));
			const homeGoals = Math.round(lambdaA * 0.9);
			return { home: Math.min(homeGoals, awayGoals - 1), away: awayGoals };
		} else if (outcome === 'away_big') {
			// Away wins by 3+ goals
			const awayGoals = Math.max(4, Math.round(lambdaB * 1.3));
			const homeGoals = Math.max(0, Math.round(lambdaA * 0.7));
			return { home: Math.min(homeGoals, awayGoals - 3), away: awayGoals };
		}
	}

	// Calculate probability of a match outcome
	calculateMatchProbability(homeTeam, awayTeam, outcome) {
		const expectedHome = this.ratingSystem.expectedScore(homeTeam.rating, awayTeam.rating);
		const expectedAway = 1 - expectedHome;

		// Approximate probabilities based on expected scores
		// Low draw probability due to high-scoring small field football
		const drawProb = 0.03; // Base draw probability (3% - very rare)
		const homeWinProb = expectedHome * (1 - drawProb);
		const awayWinProb = expectedAway * (1 - drawProb);

		if (outcome === 'home_big') {
			// Assume big win is 30% of wins
			return homeWinProb * 0.3;
		} else if (outcome === 'home') {
			// Normal win is 70% of wins
			return homeWinProb * 0.7;
		} else if (outcome === 'draw') {
			return drawProb;
		} else if (outcome === 'away') {
			return awayWinProb * 0.7;
		} else if (outcome === 'away_big') {
			return awayWinProb * 0.3;
		}
		return 0;
	}

	// Get current position of a team
	getCurrentPosition(teamName) {
		const standings = [...this.teams].sort((a, b) => {
			if (b.points !== a.points) return b.points - a.points;
			const gdA = a.goalsFor - a.goalsAgainst;
			const gdB = b.goalsFor - b.goalsAgainst;
			if (gdB !== gdA) return gdB - gdA;
			if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
			return b.rating - a.rating;
		});

		return standings.findIndex((t) => t.name === teamName) + 1;
	}

	// Display team-specific points scenarios
	// Display single team points scenarios
	displaySingleTeamScenarios(team) {
		if (team.matchesRemaining === 0) return; // Skip teams with no matches left

		console.log(`\n${'='.repeat(100)}`);
		console.log(`${team.name} - POINTS SCENARIOS`);
		console.log(`${'='.repeat(100)}`);
		console.log(`Current: ${team.currentPoints} pts, ${team.matchesRemaining} matches remaining`);

		// Calculate possible outcomes
		const maxPoints = team.currentPoints + team.matchesRemaining * 3;
		const minPoints = team.currentPoints;

		console.log('\nPossible point totals:');
		console.log(`  Best case (${team.matchesRemaining}W-0D-0L):  ${maxPoints} pts`);
		console.log(`  Worst case (0W-0D-${team.matchesRemaining}L): ${minPoints} pts`);

		// Show key point targets
		const targets = [
			{ label: 'Safe Direct Qual', points: 12 },
			{ label: 'Likely Direct Qual', points: 10 },
			{ label: 'Safe Playoff', points: 9 },
			{ label: 'Risky Playoff', points: 6 },
		];

		console.log('\nPoints needed for targets:');
		targets.forEach((target) => {
			if (target.points <= team.currentPoints) {
				console.log(`  ${target.label.padEnd(20)}: ✓ Already secured (${team.currentPoints} pts)`);
			} else if (target.points > maxPoints) {
				console.log(`  ${target.label.padEnd(20)}: ✗ Impossible (need ${target.points}, max ${maxPoints})`);
			} else {
				const needed = target.points - team.currentPoints;
				const winsNeeded = Math.ceil(needed / 3);
				console.log(`  ${target.label.padEnd(20)}: Need ${needed} more pts (≥${winsNeeded}W)`);
			}
		});

		// Show some common scenarios
		if (team.matchesRemaining >= 2) {
			const scenarios = [
				{ w: team.matchesRemaining, d: 0, l: 0 },
				{ w: team.matchesRemaining - 1, d: 1, l: 0 },
				{ w: team.matchesRemaining - 1, d: 0, l: 1 },
				{ w: Math.floor(team.matchesRemaining / 2), d: 0, l: Math.ceil(team.matchesRemaining / 2) },
				{ w: 0, d: team.matchesRemaining, l: 0 },
				{ w: 0, d: 0, l: team.matchesRemaining },
			];

			console.log('\nCommon scenarios:');
			const shown = new Set();
			scenarios.forEach((sc) => {
				if (sc.w + sc.d + sc.l !== team.matchesRemaining) return;
				const pts = team.currentPoints + sc.w * 3 + sc.d * 1;
				const key = `${pts}`;
				if (shown.has(key)) return;
				shown.add(key);
				console.log(`  ${sc.w}W-${sc.d}D-${sc.l}L → ${pts} pts`);
			});
		}

		console.log(`${'='.repeat(100)}`);
	}

	// Display single team most likely positions
	displaySingleTeamPositions(teamName, results) {
		const { positionCounts, numSims } = results;

		console.log(`\n${'='.repeat(100)}`);
		console.log(`${teamName} - MOST LIKELY FINISHING POSITIONS`);
		console.log(`${'='.repeat(100)}`);

		const posProbs = positionCounts[teamName]
			.map((count, pos) => ({
				position: pos + 1,
				probability: (count / numSims) * 100,
			}))
			.sort((a, b) => b.probability - a.probability)
			.slice(0, 8);

		posProbs.forEach((p) => {
			const bar = '█'.repeat(Math.floor(p.probability / 2));
			console.log(`  Position ${String(p.position).padStart(2)}: ${p.probability.toFixed(2).padStart(6)}% ${bar}`);
		});

		console.log(`${'='.repeat(100)}`);
	}

	// Display team-specific points scenarios (legacy - no longer used for all teams)
	displayTeamPointsScenarios(probabilities) {
		console.log('\n' + '='.repeat(90));
		console.log('TEAM POINTS SCENARIOS (Based on Remaining Matches)');
		console.log('='.repeat(90));

		probabilities.forEach((team) => {
			if (team.matchesRemaining === 0) return; // Skip teams with no matches left

			console.log(`\n${team.name} - Current: ${team.currentPoints} pts, ${team.matchesRemaining} matches remaining`);

			// Calculate possible outcomes
			const maxPoints = team.currentPoints + team.matchesRemaining * 3;
			const minPoints = team.currentPoints;

			console.log('  Possible point totals:');
			console.log(`    Best case (${team.matchesRemaining}W-0D-0L):  ${maxPoints} pts`);
			console.log(`    Worst case (0W-0D-${team.matchesRemaining}L): ${minPoints} pts`);

			// Show key point targets
			const targets = [
				{ label: 'Safe Direct Qual', points: 12 },
				{ label: 'Likely Direct Qual', points: 10 },
				{ label: 'Safe Playoff', points: 9 },
				{ label: 'Risky Playoff', points: 6 },
			];

			console.log('  Points needed for targets:');
			targets.forEach((target) => {
				if (target.points <= team.currentPoints) {
					console.log(`    ${target.label.padEnd(20)}: ✓ Already secured (${team.currentPoints} pts)`);
				} else if (target.points > maxPoints) {
					console.log(`    ${target.label.padEnd(20)}: ✗ Impossible (need ${target.points}, max ${maxPoints})`);
				} else {
					const needed = target.points - team.currentPoints;
					const winsNeeded = Math.ceil(needed / 3);
					console.log(`    ${target.label.padEnd(20)}: Need ${needed} more pts (≥${winsNeeded}W)`);
				}
			});

			// Show some common scenarios
			if (team.matchesRemaining >= 2) {
				const scenarios = [
					{ w: team.matchesRemaining, d: 0, l: 0 },
					{ w: team.matchesRemaining - 1, d: 1, l: 0 },
					{ w: team.matchesRemaining - 1, d: 0, l: 1 },
					{ w: Math.floor(team.matchesRemaining / 2), d: 0, l: Math.ceil(team.matchesRemaining / 2) },
					{ w: 0, d: team.matchesRemaining, l: 0 },
					{ w: 0, d: 0, l: team.matchesRemaining },
				];

				console.log('  Common scenarios:');
				const shown = new Set();
				scenarios.forEach((sc) => {
					if (sc.w + sc.d + sc.l !== team.matchesRemaining) return;
					const pts = team.currentPoints + sc.w * 3 + sc.d * 1;
					const key = `${pts}`;
					if (shown.has(key)) return;
					shown.add(key);
					console.log(`    ${sc.w}W-${sc.d}D-${sc.l}L → ${pts} pts`);
				});
			}
		});

		console.log('\n' + '='.repeat(90));
	}

	// Display played matches with rating impacts
	displayPlayedMatches() {
		console.log('\n' + '='.repeat(90));
		console.log('PLAYED MATCHES & RATING CHANGES');
		console.log('='.repeat(90));

		let matchNum = 0;
		this.fixtures.forEach((fixture) => {
			const [homeTeamName, awayTeamName, homeGoals, awayGoals] = fixture;

			if (homeGoals !== null && awayGoals !== null) {
				matchNum++;
				const homeTeam = this.teamMap[homeTeamName];
				const awayTeam = this.teamMap[awayTeamName];

				// Recalculate what the rating change was
				const homeRatingBefore = homeTeam.initialRating;
				const awayRatingBefore = awayTeam.initialRating;

				console.log(`\nMatch ${matchNum}: ${homeTeamName} ${homeGoals} - ${awayGoals} ${awayTeamName}`);

				const expectedHome = this.ratingSystem.expectedScore(homeRatingBefore, awayRatingBefore);

				let result;
				if (homeGoals > awayGoals) {
					result = `${homeTeamName} WIN`;
				} else if (homeGoals < awayGoals) {
					result = `${awayTeamName} WIN`;
				} else {
					result = 'DRAW';
				}

				console.log(`  Result: ${result}`);
				console.log(`  Expected win probability for ${homeTeamName}: ${(expectedHome * 100).toFixed(1)}%`);
				console.log(
					`  ${homeTeamName}: ${homeRatingBefore.toFixed(0)} → ${homeTeam.rating.toFixed(0)} (${
						homeTeam.rating - homeRatingBefore >= 0 ? '+' : ''
					}${(homeTeam.rating - homeRatingBefore).toFixed(1)})`,
				);
				console.log(
					`  ${awayTeamName}: ${awayRatingBefore.toFixed(0)} → ${awayTeam.rating.toFixed(0)} (${
						awayTeam.rating - awayRatingBefore >= 0 ? '+' : ''
					}${(awayTeam.rating - awayRatingBefore).toFixed(1)})`,
				);
			}
		});

		console.log('\n' + '='.repeat(90));
	}

	// Generate HTML report
	generateHTMLReport(results) {
		const { qualificationCounts, playoffCounts, eliminationCounts, positionCounts, pointsToOutcome, pointsCounts, numSims } = results;

		// Calculate probabilities
		const probabilities = this.teams.map((team) => {
			const avgPoints = pointsCounts[team.name].reduce((sum, count, pts) => sum + count * pts, 0) / numSims;
			let modePoints = 0;
			let maxPointsCount = 0;
			pointsCounts[team.name].forEach((count, pts) => {
				if (count > maxPointsCount) {
					maxPointsCount = count;
					modePoints = pts;
				}
			});
			let modePosition = 1;
			let maxPosCount = 0;
			positionCounts[team.name].forEach((count, pos) => {
				if (count > maxPosCount) {
					maxPosCount = count;
					modePosition = pos + 1;
				}
			});
			return {
				name: team.name,
				pot: team.pot,
				rating: team.rating,
				currentPoints: team.points,
				qualProb: (qualificationCounts[team.name] / numSims) * 100,
				playoffProb: (playoffCounts[team.name] / numSims) * 100,
				elimProb: (eliminationCounts[team.name] / numSims) * 100,
				avgPosition: positionCounts[team.name].reduce((sum, count, pos) => sum + count * (pos + 1), 0) / numSims,
				avgPoints: avgPoints,
				modePoints: modePoints,
				modePosition: modePosition,
				positions: positionCounts[team.name],
			};
		});

		const sortedByAvgPts = [...probabilities].sort((a, b) => b.avgPoints - a.avgPoints);
		const sortedByAvgPos = [...probabilities].sort((a, b) => a.avgPosition - b.avgPosition);

		// Current standings
		const standings = [...this.teams].sort((a, b) => {
			if (b.points !== a.points) return b.points - a.points;
			const gdA = a.goalsFor - a.goalsAgainst;
			const gdB = b.goalsFor - b.goalsAgainst;
			if (gdB !== gdA) return gdB - gdA;
			if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
			return b.rating - a.rating;
		});

		// Get upcoming matches grouped by round
		const upcomingFixtures = this.fixtures.filter((fixture) => fixture[2] === null);
		const matchesByRound = {};
		let currentRound = 'Week 3';
		let week3Count = 0;

		upcomingFixtures.forEach((fixture) => {
			// First 8 matches are week 3, rest are week 4
			const round = week3Count < 8 ? 'Week 3' : 'Week 4';
			week3Count++;

			if (!matchesByRound[round]) matchesByRound[round] = [];

			const homeTeam = this.teamMap[fixture[0]];
			const awayTeam = this.teamMap[fixture[1]];
			const homeWinProb = this.calculateMatchProbability(homeTeam, awayTeam, 'home') * 100;
			const homeBigWinProb = this.calculateMatchProbability(homeTeam, awayTeam, 'home_big') * 100;
			const drawProb = this.calculateMatchProbability(homeTeam, awayTeam, 'draw') * 100;
			const awayWinProb = this.calculateMatchProbability(homeTeam, awayTeam, 'away') * 100;
			const awayBigWinProb = this.calculateMatchProbability(homeTeam, awayTeam, 'away_big') * 100;

			matchesByRound[round].push({
				home: fixture[0],
				away: fixture[1],
				homeWin: homeWinProb + homeBigWinProb,
				draw: drawProb,
				awayWin: awayWinProb + awayBigWinProb,
			});
		});

		// Generate best scenarios for favorite team
		let bestScenariosHTML = '';
		if (CONFIG.FAVORITE_TEAM && this.teamMap[CONFIG.FAVORITE_TEAM]) {
			const favoriteTeam = CONFIG.FAVORITE_TEAM;
			const remainingFixtures = this.getCurrentWeekFixtures();
			const otherFixtures = remainingFixtures.filter((f) => f[0] !== favoriteTeam && f[1] !== favoriteTeam);

			if (otherFixtures.length > 0) {
				const scenarios = this.generateScenarios(otherFixtures, favoriteTeam);
				scenarios.sort((a, b) => a.avgPosition - b.avgPosition);

				const topScenarios = scenarios.slice(0, Math.min(4, scenarios.length));
				const scenariosByProb = [...scenarios].sort((a, b) => b.probability - a.probability);
				const mostRealistic = scenariosByProb[0];

				bestScenariosHTML = `
					<div class="section">
						<h2>🌟 Best Scenarios for ${favoriteTeam}</h2>
						<p style="margin-bottom: 1rem; color: var(--gray-600);">Current Position: ${this.getCurrentPosition(favoriteTeam)} | Points: ${this.teamMap[favoriteTeam].points}</p>
						<div style="display: grid; gap: 1.5rem;">
							${topScenarios
								.map(
									(scenario, idx) => `
								<div style="background: ${idx === 0 ? 'linear-gradient(135deg, #fef3c7, #fde68a)' : 'var(--gray-50)'}; padding: 1.25rem; border-radius: 0.75rem; border: 2px solid ${idx === 0 ? '#fbbf24' : 'var(--gray-200)'};">
									<div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 1rem;">
										<h3 style="font-size: 1.1rem; font-weight: 700; color: var(--gray-900);">${idx === 0 ? '🏆 Best Case' : `✨ Scenario ${idx + 1}`}</h3>
										<span style="background: white; padding: 0.25rem 0.75rem; border-radius: 9999px; font-size: 0.875rem; font-weight: 600;">${scenario.probability.toFixed(3)}%</span>
									</div>
									<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 1rem; margin-bottom: 1rem;">
										<div>
											<div style="font-size: 0.75rem; color: var(--gray-600); text-transform: uppercase; font-weight: 600;">Avg Position</div>
											<div style="font-size: 1.5rem; font-weight: 700; color: var(--primary);">${scenario.avgPosition.toFixed(1)}</div>
										</div>
										<div>
											<div style="font-size: 0.75rem; color: var(--gray-600); text-transform: uppercase; font-weight: 600;">Avg Points</div>
											<div style="font-size: 1.5rem; font-weight: 700; color: var(--primary);">${scenario.avgPoints.toFixed(1)}</div>
										</div>
										<div>
											<div style="font-size: 0.75rem; color: var(--gray-600); text-transform: uppercase; font-weight: 600;">Top 4 Chance</div>
											<div style="font-size: 1.5rem; font-weight: 700; color: var(--success);">${scenario.top4Prob.toFixed(1)}%</div>
										</div>
									</div>
									<div style="background: white; padding: 1rem; border-radius: 0.5rem;">
										<div style="font-weight: 600; margin-bottom: 0.5rem; color: var(--gray-800);">Required Results:</div>
										<div style="display: grid; gap: 0.375rem; font-size: 0.875rem;">
											${scenario.results
												.map((result) => {
													const homeTeam = this.teamMap[result.home];
													const awayTeam = this.teamMap[result.away];
													const prob = this.calculateMatchProbability(homeTeam, awayTeam, result.outcome);
													let outcomeText = '';
													if (result.outcome.includes('home')) outcomeText = `<strong>${result.home}</strong> beats ${result.away}`;
													else if (result.outcome.includes('away'))
														outcomeText = `<strong>${result.away}</strong> beats ${result.home}`;
													else outcomeText = `${result.home} draws ${result.away}`;
													return `<div style="display: flex; justify-content: space-between;"><span>• ${outcomeText}</span><span style="color: var(--gray-500);">${(prob * 100).toFixed(1)}%</span></div>`;
												})
												.join('')}
										</div>
									</div>
								</div>
							`,
								)
								.join('')}
							
							<div style="background: linear-gradient(135deg, #dbeafe, #bfdbfe); padding: 1.25rem; border-radius: 0.75rem; border: 2px solid #3b82f6;">
								<div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 1rem;">
									<h3 style="font-size: 1.1rem; font-weight: 700; color: var(--gray-900);">📊 Most Realistic Scenario</h3>
									<span style="background: white; padding: 0.25rem 0.75rem; border-radius: 9999px; font-size: 0.875rem; font-weight: 600;">${mostRealistic.probability.toFixed(3)}%</span>
								</div>
								<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 1rem; margin-bottom: 1rem;">
									<div>
										<div style="font-size: 0.75rem; color: var(--gray-600); text-transform: uppercase; font-weight: 600;">Avg Position</div>
										<div style="font-size: 1.5rem; font-weight: 700; color: var(--primary);">${mostRealistic.avgPosition.toFixed(1)}</div>
									</div>
									<div>
										<div style="font-size: 0.75rem; color: var(--gray-600); text-transform: uppercase; font-weight: 600;">Avg Points</div>
										<div style="font-size: 1.5rem; font-weight: 700; color: var(--primary);">${mostRealistic.avgPoints.toFixed(1)}</div>
									</div>
									<div>
										<div style="font-size: 0.75rem; color: var(--gray-600); text-transform: uppercase; font-weight: 600;">Top 4 Chance</div>
										<div style="font-size: 1.5rem; font-weight: 700; color: var(--success);">${mostRealistic.top4Prob.toFixed(1)}%</div>
									</div>
								</div>
								<div style="background: white; padding: 1rem; border-radius: 0.5rem;">
									<div style="font-weight: 600; margin-bottom: 0.5rem; color: var(--gray-800);">Required Results:</div>
									<div style="display: grid; gap: 0.375rem; font-size: 0.875rem;">
										${mostRealistic.results
											.map((result) => {
												const homeTeam = this.teamMap[result.home];
												const awayTeam = this.teamMap[result.away];
												const prob = this.calculateMatchProbability(homeTeam, awayTeam, result.outcome);
												let outcomeText = '';
												if (result.outcome.includes('home')) outcomeText = `<strong>${result.home}</strong> beats ${result.away}`;
												else if (result.outcome.includes('away')) outcomeText = `<strong>${result.away}</strong> beats ${result.home}`;
												else outcomeText = `${result.home} draws ${result.away}`;
												return `<div style="display: flex; justify-content: space-between;"><span>• ${outcomeText}</span><span style="color: var(--gray-500);">${(prob * 100).toFixed(1)}%</span></div>`;
											})
											.join('')}
									</div>
								</div>
							</div>
						</div>
					</div>
				`;
			}
		}

		const html = `<!DOCTYPE html>
<html lang="en">
<head>
	<meta charset="UTF-8">
	<meta name="viewport" content="width=device-width, initial-scale=1.0">
	<title>Tournament Simulation Results</title>
	<link rel="stylesheet" href="styles.css">
	<link rel="preconnect" href="https://fonts.googleapis.com">
	<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
	<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
</head>
<body>
	<div class="container">
		<div class="header">
			<h1>⚽ Tournament Simulation</h1>
			<p class="subtitle">Based on ${numSims.toLocaleString()} Monte Carlo simulations</p>
		</div>

		<div class="stats-grid">
			<div class="stat-card">
				<div class="stat-value">${this.fixtures.filter((f) => f[2] !== null).length}</div>
				<div class="stat-label">Matches Played</div>
			</div>
			<div class="stat-card">
				<div class="stat-value">${this.fixtures.filter((f) => f[2] === null).length}</div>
				<div class="stat-label">Matches Remaining</div>
			</div>
			<div class="stat-card">
				<div class="stat-value">${CONFIG.AVERAGE_GOALS_PER_MATCH}</div>
				<div class="stat-label">Avg Goals/Match</div>
			</div>
			<div class="stat-card">
				<div class="stat-value">${numSims.toLocaleString()}</div>
				<div class="stat-label">Simulations Run</div>
			</div>
		</div>

		${bestScenariosHTML}

		<!-- Upcoming Matches -->
		<div class="section">
			<h2>🔮 Upcoming Match Predictions</h2>
			${Object.keys(matchesByRound)
				.map(
					(round) => `
				<h3 style="font-size: 1.25rem; font-weight: 700; margin: 1.5rem 0 1rem; color: var(--primary);">${round}</h3>
				<div class="matches-grid">
					${matchesByRound[round]
						.map(
							(match) => `
						<div class="match-card">
							<div class="match-teams">
								<span class="team">${match.home}</span>
								<span class="vs">VS</span>
								<span class="team">${match.away}</span>
							</div>
							<div class="match-probs">
								<div class="prob-box win">
									<div class="label">Win</div>
									<div class="value">${match.homeWin.toFixed(1)}%</div>
								</div>
								<div class="prob-box draw">
									<div class="label">Draw</div>
									<div class="value">${match.draw.toFixed(1)}%</div>
								</div>
								<div class="prob-box loss">
									<div class="label">Loss</div>
									<div class="value">${match.awayWin.toFixed(1)}%</div>
								</div>
							</div>
						</div>
					`,
						)
						.join('')}
				</div>
			`,
				)
				.join('')}
		</div>

		<!-- Current Standings -->
		<div class="section">
			<h2>📊 Current Standings</h2>
			<div class="table-container">
				<table>
					<thead>
						<tr>
							<th>Pos</th>
							<th>Team</th>
							<th>Pot</th>
							<th class="text-center">P</th>
							<th class="text-center">W</th>
							<th class="text-center">D</th>
							<th class="text-center">L</th>
							<th class="text-center">GF</th>
							<th class="text-center">GA</th>
							<th class="text-center">GD</th>
							<th class="text-center">Pts</th>
							<th class="text-center">Rating</th>
							<th class="text-center">Δ Rating</th>
						</tr>
					</thead>
					<tbody>
						${standings
							.map((team, idx) => {
								const gd = team.goalsFor - team.goalsAgainst;
								const ratingChange = team.rating - team.initialRating;
								let posClass = '';
								if (idx < 3) posClass = `pos-${idx + 1}`;
								else if (idx === 3) posClass = 'pos-4';
								else if (idx < 12) posClass = 'pos-5-12';
								else posClass = 'pos-eliminated';
								return `
							<tr class="${posClass}">
								<td><strong>${idx + 1}</strong></td>
								<td><strong>${team.name}</strong></td>
								<td><span class="badge pot-${team.pot}">Pot ${team.pot}</span></td>
								<td class="text-center">${team.played}</td>
								<td class="text-center">${team.wins}</td>
								<td class="text-center">${team.draws}</td>
								<td class="text-center">${team.losses}</td>
								<td class="text-center">${team.goalsFor}</td>
								<td class="text-center">${team.goalsAgainst}</td>
								<td class="text-center">${gd >= 0 ? '+' : ''}${gd}</td>
								<td class="text-center"><strong>${team.points}</strong></td>
								<td class="text-center">${team.rating.toFixed(0)}</td>
								<td class="text-center ${ratingChange >= 0 ? 'rating-up' : 'rating-down'}">
									${ratingChange >= 0 ? '+' : ''}${ratingChange.toFixed(0)}
								</td>
							</tr>
							`;
							})
							.join('')}
					</tbody>
				</table>
			</div>
		</div>

		<!-- Qualification Probabilities -->
		<div class="section">
			<h2>🎯 Qualification Probabilities</h2>
			<div class="table-container">
				<table>
					<thead>
						<tr>
							<th>Team</th>
							<th>Pot</th>
							<th class="text-center">Rating</th>
							<th class="text-center">Direct Qual</th>
							<th class="text-center">Playoffs</th>
							<th class="text-center">Eliminated</th>
							<th class="text-center">Avg Pos</th>
							<th class="text-center">Avg Pts</th>
							<th class="text-center">Mode Pts</th>
							<th class="text-center">Mode Pos</th>
						</tr>
					</thead>
					<tbody>
						${sortedByAvgPts
							.map((team) => {
								const qualClass = team.qualProb >= 50 ? 'prob-high' : team.qualProb >= 10 ? 'prob-medium' : 'prob-low';
								return `
							<tr>
								<td><strong>${team.name}</strong></td>
								<td><span class="badge pot-${team.pot}">Pot ${team.pot}</span></td>
								<td class="text-center">${team.rating.toFixed(0)}</td>
								<td class="text-center ${qualClass}">${team.qualProb.toFixed(1)}%</td>
								<td class="text-center">${team.playoffProb.toFixed(1)}%</td>
								<td class="text-center">${team.elimProb.toFixed(1)}%</td>
								<td class="text-center">${team.avgPosition.toFixed(1)}</td>
								<td class="text-center">${team.avgPoints.toFixed(1)}</td>
								<td class="text-center">${team.modePoints}</td>
								<td class="text-center">${team.modePosition}</td>
							</tr>
							`;
							})
							.join('')}
					</tbody>
				</table>
			</div>
		</div>

		<!-- Position Probability Matrix -->
		<div class="section">
			<h2>📈 Position Probability Matrix</h2>
			<p style="margin-bottom: 1rem; color: var(--gray-600);">Probability (%) of each team finishing in each position</p>
			<div class="table-container">
				<table class="matrix-table">
					<thead>
						<tr>
							<th>Team</th>
							<th>Avg Pts</th>
							${Array.from({ length: 16 }, (_, i) => `<th class="text-center">${i + 1}</th>`).join('')}
						</tr>
					</thead>
					<tbody>
						${sortedByAvgPos
							.map(
								(team) => `
						<tr>
							<td><strong>${team.name}</strong></td>
							<td class="text-center">${team.avgPoints.toFixed(1)}</td>
							${positionCounts[team.name]
								.map((count, pos) => {
									const prob = (count / numSims) * 100;
									let heatClass = 'heat-0';
									if (prob >= 40) heatClass = 'heat-10';
									else if (prob >= 30) heatClass = 'heat-9';
									else if (prob >= 25) heatClass = 'heat-8';
									else if (prob >= 20) heatClass = 'heat-7';
									else if (prob >= 15) heatClass = 'heat-6';
									else if (prob >= 10) heatClass = 'heat-5';
									else if (prob >= 7) heatClass = 'heat-4';
									else if (prob >= 5) heatClass = 'heat-3';
									else if (prob >= 2) heatClass = 'heat-2';
									else if (prob >= 0.5) heatClass = 'heat-1';

									const display = prob >= 0.05 ? prob.toFixed(1) : prob > 0 ? '<0.1' : '';
									return `<td><span class="heatmap ${heatClass}">${display}</span></td>`;
								})
								.join('')}
						</tr>
						`,
							)
							.join('')}
					</tbody>
				</table>
			</div>
		</div>

		<!-- Points Required -->
		<div class="section">
			<h2>📌 Points Required for Qualification</h2>
			<div class="table-container">
				<table>
					<thead>
						<tr>
							<th class="text-center">Points</th>
							<th class="text-center">Total Occurrences</th>
							<th class="text-center">Direct Qual %</th>
							<th class="text-center">Playoffs %</th>
							<th class="text-center">Eliminated %</th>
						</tr>
					</thead>
					<tbody>
						${Array.from({ length: 13 }, (_, pts) => 12 - pts)
							.filter((pts) => {
								const data = pointsToOutcome[pts];
								return data && data.total > 0;
							})
							.map((pts) => {
								const data = pointsToOutcome[pts];
								const qualPct = (data.qualified / data.total) * 100;
								const playoffPct = (data.playoff / data.total) * 100;
								const elimPct = (data.eliminated / data.total) * 100;
								return `
							<tr>
								<td class="text-center"><strong>${pts}</strong></td>
								<td class="text-center">${data.total.toLocaleString()}</td>
								<td class="text-center ${qualPct >= 95 ? 'prob-high' : qualPct >= 50 ? 'prob-medium' : 'prob-low'}">
									${qualPct.toFixed(1)}%
								</td>
								<td class="text-center">${playoffPct.toFixed(1)}%</td>
								<td class="text-center">${elimPct.toFixed(1)}%</td>
							</tr>
							`;
							})
							.join('')}
					</tbody>
				</table>
			</div>
		</div>

		<div class="footer">
			<p style="font-weight: 600;">Generated on ${new Date().toLocaleString()}</p>
			<p style="margin-top: 0.5rem; opacity: 0.7;">Tournament Simulation System v2.0</p>
		</div>
	</div>
</body>
</html>`;

		return html;
	}
}

// =========================
// MAIN EXECUTION
// =========================

function main() {
	console.log('\n' + '█'.repeat(100));
	console.log('█' + ' '.repeat(98) + '█');
	console.log('█' + ' '.repeat(30) + 'TOURNAMENT SIMULATION SYSTEM' + ' '.repeat(40) + '█');
	console.log('█' + ' '.repeat(98) + '█');
	console.log('█'.repeat(100));

	// Create tournament
	const tournament = new Tournament(TEAMS, FIXTURES);

	// Display played matches
	tournament.displayPlayedMatches();

	// Display current standings
	tournament.displayCurrentStandings();

	// Run simulations
	const results = tournament.runSimulations(CONFIG.NUM_SIMULATIONS);

	// Display results
	tournament.displaySimulationResults(results);

	// Analyze best scenarios for favorite team
	if (CONFIG.FAVORITE_TEAM && CONFIG.FAVORITE_TEAM !== '') {
		tournament.analyzeBestScenarios(CONFIG.FAVORITE_TEAM, CONFIG.NUM_SCENARIOS_TO_SHOW, results);
	}

	// Generate HTML report
	console.log('\n' + '='.repeat(100));
	console.log('📄 Generating HTML report...');
	const fs = require('fs');
	const html = tournament.generateHTMLReport(results);
	const outputPath = __dirname + '/tournament-results.html';
	fs.writeFileSync(outputPath, html);
	console.log(`✅ HTML report saved to: ${outputPath}`);
	console.log('='.repeat(100));

	console.log('\n✅ Simulation complete!\n');
}

// Run the simulation
main();
