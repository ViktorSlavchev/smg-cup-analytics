// ===================================
// SIMULATION MODULE
// Core logic for tournament simulation
// ===================================

const CONFIG = require('./config');
const { rankTeams } = require('./standings');

// =========================
// UTILITY FUNCTIONS
// =========================

function clamp(x, lo, hi) {
	return Math.max(lo, Math.min(hi, x));
}

// Probability of scoring 0..maxGoals goals when `lambda` are expected (the last entry
// holds the rest of the tail). Negative binomial with size r = CONFIG.GOAL_DISPERSION:
// mean lambda, variance lambda + lambda²/r, so scores spread more than Poisson.
// r = Infinity gives plain Poisson.
function goalProbs(lambda, maxGoals = CONFIG.MAX_GOALS_FOR_SIMULATION) {
	const r = CONFIG.GOAL_DISPERSION;
	const probs = new Array(maxGoals + 1).fill(0);
	const poisson = !Number.isFinite(r);
	const q = poisson ? 0 : lambda / (r + lambda);
	probs[0] = poisson ? Math.exp(-lambda) : Math.pow(r / (r + lambda), r);
	let sum = probs[0];
	for (let k = 1; k < maxGoals; k++) {
		probs[k] = poisson ? probs[k - 1] * (lambda / k) : probs[k - 1] * ((k - 1 + r) / k) * q;
		sum += probs[k];
	}
	probs[maxGoals] = Math.max(0, 1 - sum);
	return probs;
}

// Standard normal random number (Box-Muller)
function randomNormal() {
	let u = 0;
	while (u === 0) u = Math.random();
	return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random());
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

// Derived tournament structure (positions are 0-indexed cut-offs)
const DIRECT_CUTOFF = CONFIG.DIRECT_QUALIFICATION_POSITIONS; // positions < this qualify directly
const PLAYOFF_CUTOFF = CONFIG.DIRECT_QUALIFICATION_POSITIONS + CONFIG.PLAYOFF_POSITIONS; // positions < this reach playoffs
const MATCHES_PER_ROUND = Math.floor(CONFIG.NUM_TEAMS / 2);

function formatDuration(totalSeconds) {
	if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return 'unknown';

	const seconds = Math.round(totalSeconds);
	const h = Math.floor(seconds / 3600);
	const m = Math.floor((seconds % 3600) / 60);
	const s = seconds % 60;

	if (h > 0) return `${h}h ${m}m ${s}s`;
	if (m > 0) return `${m}m ${s}s`;
	return `${s}s`;
}

// =========================
// RATING SYSTEM
// =========================

class RatingSystem {
	constructor() {
		this.K_BASE = CONFIG.K_FACTOR_BASE;
		this.BASE_LAMBDA = CONFIG.AVERAGE_GOALS_PER_MATCH / 2;
		this.RATING_SCALE = CONFIG.RATING_SCALE;
	}

	expectedScore(ratingA, ratingB) {
		return 1 / (1 + Math.pow(10, (ratingB - ratingA) / this.RATING_SCALE));
	}

	expectedGoals(ratingA, ratingB) {
		const diff = ratingA - ratingB;
		const multiplierA = Math.pow(CONFIG.RATING_TO_GOALS_POWER, diff / CONFIG.RATING_TO_GOALS_SCALE);
		const multiplierB = Math.pow(CONFIG.RATING_TO_GOALS_POWER, -diff / CONFIG.RATING_TO_GOALS_SCALE);

		return {
			lambdaA: clamp(this.BASE_LAMBDA * multiplierA, CONFIG.MIN_EXPECTED_GOALS, CONFIG.MAX_EXPECTED_GOALS),
			lambdaB: clamp(this.BASE_LAMBDA * multiplierB, CONFIG.MIN_EXPECTED_GOALS, CONFIG.MAX_EXPECTED_GOALS),
		};
	}

	updateRatings(teamA, teamB, goalsA, goalsB) {
		const expectedA = this.expectedScore(teamA.rating, teamB.rating);
		const expectedB = 1 - expectedA;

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

		const goalDiff = Math.abs(goalsA - goalsB);
		const goalDiffMultiplier = Math.log(goalDiff + 1) * CONFIG.GOAL_DIFF_WEIGHT + 1;

		const totalGoals = goalsA + goalsB;
		const goalsMultiplier = Math.log(totalGoals + 1) * CONFIG.TOTAL_GOALS_WEIGHT + 1;

		const multiplier = goalDiffMultiplier * goalsMultiplier;
		const K = this.K_BASE * multiplier;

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

	// Exact result probabilities from the same goal model the simulation uses.
	// "Big" wins are wins by 3 or more goals.
	outcomeProbabilities(ratingA, ratingB) {
		const { lambdaA, lambdaB } = this.expectedGoals(ratingA, ratingB);
		const probsA = goalProbs(lambdaA);
		const probsB = goalProbs(lambdaB);
		const out = { home_big: 0, home: 0, draw: 0, away: 0, away_big: 0 };
		for (let i = 0; i < probsA.length; i++) {
			for (let j = 0; j < probsB.length; j++) {
				const p = probsA[i] * probsB[j];
				const margin = i - j;
				if (margin >= 3) out.home_big += p;
				else if (margin > 0) out.home += p;
				else if (margin === 0) out.draw += p;
				else if (margin > -3) out.away += p;
				else out.away_big += p;
			}
		}
		// Draws that DRAW_FACTOR removes become one-goal wins (see simulateMatch)
		const broken = out.draw * (1 - CONFIG.DRAW_FACTOR);
		const shareA = lambdaA / (lambdaA + lambdaB);
		out.draw -= broken;
		out.home += broken * shareA;
		out.away += broken * (1 - shareA);
		return out;
	}

	simulateMatch(teamA, teamB) {
		const { lambdaA, lambdaB } = this.expectedGoals(teamA.rating, teamB.rating);

		const probsA = goalProbs(lambdaA);
		const probsB = goalProbs(lambdaB);

		let goalsA = sampleFromProbs(probsA);
		let goalsB = sampleFromProbs(probsB);

		// Real draws are rare, so only DRAW_FACTOR of simulated draws stand. The rest get one
		// more goal, like a golden goal: each side's chance of scoring it is its share of the
		// expected goals.
		if (goalsA === goalsB && Math.random() >= CONFIG.DRAW_FACTOR) {
			if (Math.random() < lambdaA / (lambdaA + lambdaB)) goalsA++;
			else goalsB++;
		}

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

		// Highest points total any team can reach (sizes the points histograms)
		const matchesPerTeam = {};
		this.fixtures.forEach(([h, a]) => {
			matchesPerTeam[h] = (matchesPerTeam[h] || 0) + 1;
			matchesPerTeam[a] = (matchesPerTeam[a] || 0) + 1;
		});
		this.maxPoints = 3 * Math.max(CONFIG.MATCHES_PER_TEAM, ...Object.values(matchesPerTeam));
	}

	initializeTeams() {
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

		this.teamMap = {};
		this.teams.forEach((team) => {
			this.teamMap[team.name] = team;
		});
	}

	processPlayedMatches() {
		this.matchHistory = [];
		// Played fixtures only, [home, away, hg, ag]: the head-to-head record for tiebreaks
		this.playedFixtures = this.fixtures.filter((f) => f[2] !== null && f[3] !== null);
		this.fixtures.forEach((fixture) => {
			const [homeTeamName, awayTeamName, homeGoals, awayGoals] = fixture;

			if (homeGoals !== null && awayGoals !== null) {
				const homeTeam = this.teamMap[homeTeamName];
				const awayTeam = this.teamMap[awayTeamName];

				const homeRatingBefore = homeTeam.rating;
				const awayRatingBefore = awayTeam.rating;

				const update = this.ratingSystem.updateRatings(homeTeam, awayTeam, homeGoals, awayGoals);

				homeTeam.rating = update.newRatingA;
				awayTeam.rating = update.newRatingB;

				this.matchHistory.push({
					homeTeamName,
					awayTeamName,
					homeGoals,
					awayGoals,
					homeRatingBefore,
					awayRatingBefore,
					homeRatingAfter: update.newRatingA,
					awayRatingAfter: update.newRatingB,
					changeA: update.changeA,
					changeB: update.changeB,
					expectedA: update.expectedA,
				});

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

	// Copy of the teams for one simulated run. With RATING_UNCERTAINTY on, each team gets
	// a random "true strength" around its current rating (wider for guessed ratings,
	// narrower the more real matches it has played).
	makeSimTeams() {
		return this.teams.map((t) => {
			const copy = { ...t };
			if (CONFIG.RATING_UNCERTAINTY) {
				const base = t.guessedRating ? CONFIG.UNCERTAINTY_SD_GUESSED : CONFIG.UNCERTAINTY_SD_KNOWN;
				const sd = base / Math.sqrt(1 + t.played / CONFIG.UNCERTAINTY_SHRINK_MATCHES);
				copy.rating = t.rating + sd * randomNormal();
			}
			return copy;
		});
	}

	// Strength of schedule: each team's opponents and the sum of their current ratings
	getScheduleDifficulty() {
		const rows = this.teams.map((team) => {
			const opponents = this.fixtures
				.filter(([h, a]) => h === team.name || a === team.name)
				.map(([h, a, hg, ag]) => {
					const opp = this.teamMap[h === team.name ? a : h];
					return { name: opp.name, rating: opp.rating, played: hg !== null && ag !== null };
				});
			const sum = opponents.reduce((s, o) => s + o.rating, 0);
			const remaining = opponents.filter((o) => !o.played);
			return {
				name: team.name,
				pot: team.pot,
				rating: team.rating,
				opponents,
				sum,
				avg: opponents.length ? sum / opponents.length : 0,
				remainingCount: remaining.length,
				remainingSum: remaining.reduce((s, o) => s + o.rating, 0),
			};
		});
		const meanSum = rows.reduce((s, r) => s + r.sum, 0) / rows.length;
		rows.forEach((r) => (r.vsAvg = r.sum - meanSum));
		return rows.sort((a, b) => b.sum - a.sum).map((r, i) => ({ ...r, rank: i + 1 }));
	}

	getRemainingFixtures() {
		return this.fixtures.filter((fixture) => fixture[2] === null || fixture[3] === null);
	}

	getCurrentWeekFixtures() {
		const playedCount = this.fixtures.filter((f) => f[2] !== null && f[3] !== null).length;
		const currentWeekStart = Math.floor(playedCount / MATCHES_PER_ROUND) * MATCHES_PER_ROUND;
		const currentWeekEnd = currentWeekStart + MATCHES_PER_ROUND;

		return this.fixtures.slice(currentWeekStart, currentWeekEnd).filter((fixture) => fixture[2] === null || fixture[3] === null);
	}

	// Current league table
	getStandings() {
		return rankTeams(this.teams, this.playedFixtures);
	}

	// Plays out the open fixtures once and returns the final table (sorted)
	simulateRemainingMatches() {
		const simTeams = this.makeSimTeams();
		const simTeamMap = {};
		simTeams.forEach((t) => {
			simTeamMap[t.name] = t;
		});
		const matches = [...this.playedFixtures];
		// Goal difference of each open fixture in this run, in fixture order (read by runSimulations)
		this.lastOpenMargins = [];

		this.fixtures.forEach((fixture) => {
			const [homeTeamName, awayTeamName, homeGoals, awayGoals] = fixture;

			if (homeGoals === null || awayGoals === null) {
				const homeTeam = simTeamMap[homeTeamName];
				const awayTeam = simTeamMap[awayTeamName];

				const result = this.ratingSystem.simulateMatch(homeTeam, awayTeam);

				this.updateTeamStats(homeTeam, result.goalsA, result.goalsB);
				this.updateTeamStats(awayTeam, result.goalsB, result.goalsA);
				matches.push([homeTeamName, awayTeamName, result.goalsA, result.goalsB]);
				this.lastOpenMargins.push(result.goalsA - result.goalsB);
			}
		});

		return rankTeams(simTeams, matches);
	}

	// ----- Knockout phase -----
	// Playoff: 5v12, 6v11, 7v10, 8v9 (one match).
	// Quarter-finals (two legs): 1 v winner(8v9), 2 v winner(7v10), 3 v winner(6v11), 4 v winner(5v12).
	// Semi-finals (two legs): QF1 winner v QF4 winner, QF2 winner v QF3 winner.
	// Final and third-place match: one match each.
	// A draw (or level aggregate) is settled by penalties, treated as a coin flip.
	playKnockoutTie(teamA, teamB, legs) {
		let goalsA = 0;
		let goalsB = 0;
		for (let leg = 0; leg < legs; leg++) {
			const r = this.ratingSystem.simulateMatch(teamA, teamB);
			goalsA += r.goalsA;
			goalsB += r.goalsB;
		}
		if (goalsA !== goalsB) return goalsA > goalsB ? [teamA, teamB] : [teamB, teamA];
		return Math.random() < 0.5 ? [teamA, teamB] : [teamB, teamA];
	}

	// standings: final league table of one simulated run (sorted). Returns who reached what.
	simulateKnockout(standings) {
		const seeds = standings.slice(0, PLAYOFF_CUTOFF);
		const direct = seeds.slice(0, DIRECT_CUTOFF);
		const playoffPairs = [];
		for (let p = DIRECT_CUTOFF; p < DIRECT_CUTOFF + CONFIG.PLAYOFF_POSITIONS / 2; p++) {
			playoffPairs.push([seeds[p], seeds[DIRECT_CUTOFF + PLAYOFF_CUTOFF - 1 - p]]);
		}
		// playoffWinners[0] = winner of 5v12, ..., [3] = winner of 8v9
		const playoffWinners = playoffPairs.map(([a, b]) => this.playKnockoutTie(a, b, 1)[0]);

		const quarterFinals = direct.map((team, i) => [team, playoffWinners[playoffWinners.length - 1 - i]]);
		const qfWinners = quarterFinals.map(([a, b]) => this.playKnockoutTie(a, b, 2)[0]);

		const n = qfWinners.length;
		const semiFinals = [];
		for (let i = 0; i < n / 2; i++) semiFinals.push([qfWinners[i], qfWinners[n - 1 - i]]);
		const sfResults = semiFinals.map(([a, b]) => this.playKnockoutTie(a, b, 2));

		const [champion, runnerUp] = this.playKnockoutTie(sfResults[0][0], sfResults[1][0], 1);
		const [third] = this.playKnockoutTie(sfResults[0][1], sfResults[1][1], 1);

		return {
			playoffPairs,
			quarterFinals,
			quarterFinalists: quarterFinals.flat(),
			semiFinalists: semiFinals.flat(),
			finalists: [champion, runnerUp],
			champion,
			third,
		};
	}

	runSimulations(numSims = 10000) {
		const runKnockout = CONFIG.RUN_KNOCKOUT;
		const knockoutCounts = {}; // team → { qf, sf, final, third, win }
		const playoffOpponentCounts = {}; // team → { opponent → runs where they meet in the playoff }
		const qualificationCounts = {};
		const playoffCounts = {};
		const eliminationCounts = {};
		const positionCounts = {};
		const pointsToOutcome = {};
		const pointsCounts = {};
		// team → points → { direct, playoff, total }: outcome by the team's own final points
		const teamPointsOutcome = {};

		this.teams.forEach((team) => {
			qualificationCounts[team.name] = 0;
			playoffCounts[team.name] = 0;
			eliminationCounts[team.name] = 0;
			positionCounts[team.name] = Array(this.teams.length).fill(0);
			pointsCounts[team.name] = Array(this.maxPoints + 1).fill(0);
			teamPointsOutcome[team.name] = Array.from({ length: this.maxPoints + 1 }, () => ({ direct: 0, playoff: 0, total: 0 }));
			knockoutCounts[team.name] = { qf: 0, sf: 0, final: 0, third: 0, win: 0 };
			playoffOpponentCounts[team.name] = {};
		});

		for (let pts = 0; pts <= this.maxPoints; pts++) {
			pointsToOutcome[pts] = { qualified: 0, playoff: 0, eliminated: 0, total: 0 };
		}

		// Odds given a result: for each open match of the current round and each result
		// (0 home win, 1 draw, 2 away win), how often every team ended top 4 / top 12.
		const teamNames = this.teams.map((t) => t.name);
		const teamIndex = {};
		teamNames.forEach((name, i) => (teamIndex[name] = i));
		const T = teamNames.length;
		const openKeys = this.getRemainingFixtures().map(([h, a]) => `${h}|${a}`);
		const roundFixtures = this.getCurrentWeekFixtures().map(([h, a]) => [h, a]);
		const roundOpenIdx = roundFixtures.map(([h, a]) => openKeys.indexOf(`${h}|${a}`));
		const F = roundFixtures.length;
		const condRuns = new Int32Array(F * 3);
		const condDirect = new Int32Array(F * 3 * T);
		const condTop12 = new Int32Array(F * 3 * T);
		const outcomes = new Int8Array(F);
		const qfOpponentCounts = {}; // team → { opponent → runs where they meet in the quarter-final }
		teamNames.forEach((name) => (qfOpponentCounts[name] = {}));

		console.log(`\n🔄 Running ${numSims} simulations...\n`);

		for (let i = 0; i < numSims; i++) {
			const finalStandings = this.simulateRemainingMatches();

			for (let f = 0; f < F; f++) {
				const m = this.lastOpenMargins[roundOpenIdx[f]];
				outcomes[f] = m > 0 ? 0 : m === 0 ? 1 : 2;
				condRuns[f * 3 + outcomes[f]]++;
			}
			for (let position = 0; position < PLAYOFF_CUTOFF; position++) {
				const ti = teamIndex[finalStandings[position].name];
				for (let f = 0; f < F; f++) {
					const idx = (f * 3 + outcomes[f]) * T + ti;
					condTop12[idx]++;
					if (position < DIRECT_CUTOFF) condDirect[idx]++;
				}
			}

			finalStandings.forEach((team, position) => {
				positionCounts[team.name][position]++;
				pointsCounts[team.name][team.points]++;

				const pts = team.points;
				pointsToOutcome[pts].total++;
				const own = teamPointsOutcome[team.name][pts];
				own.total++;

				if (position < DIRECT_CUTOFF) {
					qualificationCounts[team.name]++;
					pointsToOutcome[pts].qualified++;
					own.direct++;
				} else if (position < PLAYOFF_CUTOFF) {
					playoffCounts[team.name]++;
					pointsToOutcome[pts].playoff++;
					own.playoff++;
				} else {
					eliminationCounts[team.name]++;
					pointsToOutcome[pts].eliminated++;
				}
			});

			// Exact playoff pairings in this run (always counted; cheap)
			for (let p = DIRECT_CUTOFF; p < DIRECT_CUTOFF + CONFIG.PLAYOFF_POSITIONS / 2; p++) {
				const a = finalStandings[p].name;
				const b = finalStandings[DIRECT_CUTOFF + PLAYOFF_CUTOFF - 1 - p].name;
				playoffOpponentCounts[a][b] = (playoffOpponentCounts[a][b] || 0) + 1;
				playoffOpponentCounts[b][a] = (playoffOpponentCounts[b][a] || 0) + 1;
			}

			if (runKnockout) {
				const ko = this.simulateKnockout(finalStandings);
				ko.quarterFinalists.forEach((t) => knockoutCounts[t.name].qf++);
				ko.quarterFinals.forEach(([a, b]) => {
					qfOpponentCounts[a.name][b.name] = (qfOpponentCounts[a.name][b.name] || 0) + 1;
					qfOpponentCounts[b.name][a.name] = (qfOpponentCounts[b.name][a.name] || 0) + 1;
				});
				ko.semiFinalists.forEach((t) => knockoutCounts[t.name].sf++);
				ko.finalists.forEach((t) => knockoutCounts[t.name].final++);
				knockoutCounts[ko.third.name].third++;
				knockoutCounts[ko.champion.name].win++;
			}
		}

		return {
			qualificationCounts,
			playoffCounts,
			eliminationCounts,
			positionCounts,
			pointsToOutcome,
			pointsCounts,
			teamPointsOutcome,
			numSims,
			maxPoints: this.maxPoints,
			knockoutCounts: runKnockout ? knockoutCounts : null,
			playoffOpponentCounts,
			qfOpponentCounts: runKnockout ? qfOpponentCounts : null,
			// Read with roundConditional.get(fixtureIndex, result, team) → { runs, direct, top12 }
			roundConditional: {
				fixtures: roundFixtures,
				get(f, o, teamName) {
					const ti = teamIndex[teamName];
					const idx = (f * 3 + o) * T + ti;
					return { runs: condRuns[f * 3 + o], direct: condDirect[idx], top12: condTop12[idx] };
				},
			},
		};
	}

	getCurrentPosition(teamName) {
		return this.getStandings().findIndex((t) => t.name === teamName) + 1;
	}

	calculateMatchProbability(homeTeam, awayTeam, outcome) {
		// Same goal model as the simulation, so match odds and season odds agree
		const probs = this.ratingSystem.outcomeProbabilities(homeTeam.rating, awayTeam.rating);
		return probs[outcome] || 0;
	}

	outcomeToScore(homeTeam, awayTeam, outcome) {
		const { lambdaA, lambdaB } = this.ratingSystem.expectedGoals(homeTeam.rating, awayTeam.rating);

		if (outcome === 'home_big') {
			const homeGoals = Math.max(4, Math.round(lambdaA * 1.3));
			const awayGoals = Math.max(0, Math.round(lambdaB * 0.7));
			return { home: homeGoals, away: Math.min(awayGoals, homeGoals - 3) };
		} else if (outcome === 'home') {
			const homeGoals = Math.max(2, Math.round(lambdaA));
			const awayGoals = Math.round(lambdaB * 0.9);
			return { home: homeGoals, away: Math.min(awayGoals, homeGoals - 1) };
		} else if (outcome === 'draw') {
			const goals = Math.round((lambdaA + lambdaB) / 2);
			return { home: goals, away: goals };
		} else if (outcome === 'away') {
			const awayGoals = Math.max(2, Math.round(lambdaB));
			const homeGoals = Math.round(lambdaA * 0.9);
			return { home: Math.min(homeGoals, awayGoals - 1), away: awayGoals };
		} else if (outcome === 'away_big') {
			const awayGoals = Math.max(4, Math.round(lambdaB * 1.3));
			const homeGoals = Math.max(0, Math.round(lambdaA * 0.7));
			return { home: Math.min(homeGoals, awayGoals - 3), away: awayGoals };
		}
	}

	generateScenarios(fixtures, favoriteTeam) {
		const outcomes = ['home_big', 'home', 'away', 'away_big'];
		const scenarios = [];

		const maxCombinations = 2000;
		const numFixtures = fixtures.length;

		if (Math.pow(outcomes.length, numFixtures) > maxCombinations) {
			for (let i = 0; i < maxCombinations; i++) {
				const results = fixtures.map((fixture) => {
					const outcome = outcomes[Math.floor(Math.random() * outcomes.length)];
					return { home: fixture[0], away: fixture[1], outcome };
				});

				const evaluation = this.evaluateScenario(results, favoriteTeam);
				scenarios.push({ results, ...evaluation });
			}
		} else {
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

	// Exhaustively enumerates ALL combinations of current-week fixture outcomes,
	// runs mini-sims once per combination collecting stats for ALL teams simultaneously.
	generateScenariosAllTeams() {
		const allWeekFixtures = this.getCurrentWeekFixtures();
		if (allWeekFixtures.length === 0) return {};

		// 5^N combinations: skip when too many matches in the current week are still open
		const maxOpen = CONFIG.SCENARIO_MAX_OPEN_MATCHES;
		if (maxOpen && allWeekFixtures.length > maxOpen) {
			console.log(
				`\n⏭️  Skipping scenario analysis: ${allWeekFixtures.length} open matches this week ` +
					`(limit SCENARIO_MAX_OPEN_MATCHES = ${maxOpen}). It runs once more results are in.`,
			);
			return {};
		}

		const outcomes = ['home_big', 'home', 'draw', 'away', 'away_big'];
		const numSims = CONFIG.SCENARIO_SIMULATIONS;
		const teamNames = this.teams.map((t) => t.name);
		const numFixtures = allWeekFixtures.length;
		const totalCombinations = Math.pow(outcomes.length, numFixtures);
		const totalPasses = totalCombinations * numSims;
		const etaPassRate = Math.max(1, CONFIG.EXHAUSTIVE_PASSES_PER_SECOND_ESTIMATE || 1);
		const initialEtaSeconds = totalPasses / etaPassRate;
		const exhaustiveStart = Date.now();
		const progressEvery = Math.max(1, Math.floor(totalCombinations / 20)); // 5%

		console.log(
			`\n🔢 Exhaustive scenario analysis: ${totalCombinations.toLocaleString()} combinations × ${numSims} mini-sims = ${totalPasses.toLocaleString()} total passes`,
		);
		console.log(`⏱️ Initial ETA: ~${formatDuration(initialEtaSeconds)} (at ${etaPassRate.toLocaleString()} passes/sec estimate)`);

		// Pre-compute which fixture indices don't involve each team
		const teamOtherIndices = {};
		teamNames.forEach((name) => {
			teamOtherIndices[name] = allWeekFixtures.map((f, i) => (f[0] !== name && f[1] !== name ? i : null)).filter((i) => i !== null);
		});

		// Pre-compute own-fixture info for each team (if they have a match this week)
		const teamOwnFixtureInfo = {};
		teamNames.forEach((name) => {
			const idx = allWeekFixtures.findIndex((f) => f[0] === name || f[1] === name);
			if (idx !== -1) {
				const isHome = allWeekFixtures[idx][0] === name;
				const ht = this.teamMap[allWeekFixtures[idx][0]];
				const at = this.teamMap[allWeekFixtures[idx][1]];
				const winProb =
					this.calculateMatchProbability(ht, at, isHome ? 'home' : 'away') + this.calculateMatchProbability(ht, at, isHome ? 'home_big' : 'away_big');
				teamOwnFixtureInfo[name] = {
					idx,
					isHome,
					home: allWeekFixtures[idx][0],
					away: allWeekFixtures[idx][1],
					winnerName: name,
					winProb,
					winOutcomes: isHome ? ['home', 'home_big'] : ['away', 'away_big'],
				};
			} else {
				teamOwnFixtureInfo[name] = null;
			}
		});

		// teamScenarioMaps[teamName][scenarioKey] -> accumulated stats
		const teamScenarioMaps = {};
		teamNames.forEach((name) => {
			teamScenarioMaps[name] = {};
		});

		// Pre-compute beyond-current-week fixtures (simulated randomly in mini-sims)
		const currentWeekSet = new Set(allWeekFixtures.map((f) => `${f[0]}-${f[1]}`));
		const beyondWeekFixtures = this.getRemainingFixtures().filter((f) => !currentWeekSet.has(`${f[0]}-${f[1]}`));

		for (let i = 0; i < totalCombinations; i++) {
			// Decode integer index into outcome array
			let n = i;
			const combo = allWeekFixtures.map(() => {
				const outcome = outcomes[n % outcomes.length];
				n = Math.floor(n / outcomes.length);
				return outcome;
			});

			// Build result objects and compute full-combination probability
			let comboProbability = 1;
			const comboResults = combo.map((outcome, idx) => {
				const homeTeam = this.teamMap[allWeekFixtures[idx][0]];
				const awayTeam = this.teamMap[allWeekFixtures[idx][1]];
				comboProbability *= this.calculateMatchProbability(homeTeam, awayTeam, outcome);
				return { home: allWeekFixtures[idx][0], away: allWeekFixtures[idx][1], outcome };
			});

			// Pre-compute "other scenario" key for each team, and check if this combo
			// is valid for each team (team must win their own match if they have one)
			const teamKeys = {};
			const teamValidForCombo = {};
			teamNames.forEach((name) => {
				teamKeys[name] = teamOtherIndices[name].map((idx) => combo[idx]).join('|');
				const ownInfo = teamOwnFixtureInfo[name];
				teamValidForCombo[name] = !ownInfo || ownInfo.winOutcomes.includes(combo[ownInfo.idx]);
			});

			// Initialise stat buckets and accumulate probability (only for valid combos)
			teamNames.forEach((name) => {
				if (!teamValidForCombo[name]) return;
				const key = teamKeys[name];
				if (!teamScenarioMaps[name][key]) {
					const ownInfo = teamOwnFixtureInfo[name];
					const otherResults = comboResults.filter((r) => r.home !== name && r.away !== name);
					// Prepend the team's own win as the first required result
					const ownResult = ownInfo
						? [
								{
									home: ownInfo.home,
									away: ownInfo.away,
									outcome: ownInfo.isHome ? 'home' : 'away',
									isSelfWin: true,
									selfWinner: name,
									selfWinProb: ownInfo.winProb,
								},
							]
						: [];
					teamScenarioMaps[name][key] = {
						results: [...ownResult, ...otherResults],
						probability: 0,
						totalPos: 0,
						totalPts: 0,
						totalRating: 0,
						top4: 0,
						top12: 0,
						count: 0,
					};
				}
				teamScenarioMaps[name][key].probability += comboProbability * 100;
			});

			// Run mini-sims once for this combination, recording ALL teams' stats
			for (let s = 0; s < numSims; s++) {
				const simTeams = this.makeSimTeams();
				const simTeamMap = {};
				simTeams.forEach((t) => {
					simTeamMap[t.name] = t;
				});
				const matches = [...this.playedFixtures];

				// Apply all scenario outcomes
				comboResults.forEach((result) => {
					const homeTeam = simTeamMap[result.home];
					const awayTeam = simTeamMap[result.away];
					const scores = this.outcomeToScore(homeTeam, awayTeam, result.outcome);
					const update = this.ratingSystem.updateRatings(homeTeam, awayTeam, scores.home, scores.away);
					homeTeam.rating = update.newRatingA;
					awayTeam.rating = update.newRatingB;
					this.updateTeamStats(homeTeam, scores.home, scores.away);
					this.updateTeamStats(awayTeam, scores.away, scores.home);
					matches.push([result.home, result.away, scores.home, scores.away]);
				});

				// Randomly simulate remaining beyond-current-week fixtures
				beyondWeekFixtures.forEach((fixture) => {
					const homeTeam = simTeamMap[fixture[0]];
					const awayTeam = simTeamMap[fixture[1]];
					const simResult = this.ratingSystem.simulateMatch(homeTeam, awayTeam);
					const update = this.ratingSystem.updateRatings(homeTeam, awayTeam, simResult.goalsA, simResult.goalsB);
					homeTeam.rating = update.newRatingA;
					awayTeam.rating = update.newRatingB;
					this.updateTeamStats(homeTeam, simResult.goalsA, simResult.goalsB);
					this.updateTeamStats(awayTeam, simResult.goalsB, simResult.goalsA);
					matches.push([fixture[0], fixture[1], simResult.goalsA, simResult.goalsB]);
				});

				// Final standings; record stats only for teams where this combo is valid
				rankTeams(simTeams, matches).forEach((team, pos) => {
					if (!teamValidForCombo[team.name]) return;
					const stats = teamScenarioMaps[team.name][teamKeys[team.name]];
					stats.totalPos += pos + 1;
					stats.totalPts += team.points;
					stats.totalRating += team.rating;
					if (pos < DIRECT_CUTOFF) stats.top4++;
					if (pos < PLAYOFF_CUTOFF) stats.top12++;
					stats.count++;
				});
			}

			if ((i + 1) % progressEvery === 0 || i === totalCombinations - 1) {
				const elapsedSeconds = Math.max(1, (Date.now() - exhaustiveStart) / 1000);
				const completedPasses = (i + 1) * numSims;
				const remainingPasses = Math.max(0, totalPasses - completedPasses);
				const liveRate = completedPasses / elapsedSeconds;
				const liveEtaSeconds = remainingPasses / Math.max(1, liveRate);
				const progressPct = ((i + 1) / totalCombinations) * 100;

				console.log(
					`⏳ Exhaustive progress: ${progressPct.toFixed(1)}% | ETA ~${formatDuration(liveEtaSeconds)} | speed ${Math.round(liveRate).toLocaleString()} passes/sec`,
				);
			}
		}

		// Build final per-team scenario arrays
		const result = {};
		teamNames.forEach((name) => {
			const scenarios = Object.values(teamScenarioMaps[name])
				.filter((s) => s.count > 0)
				.map((s) => ({
					results: s.results,
					probability: s.probability,
					avgPosition: s.totalPos / s.count,
					avgPoints: s.totalPts / s.count,
					avgRating: s.totalRating / s.count,
					top4Prob: (s.top4 / s.count) * 100,
					top12Prob: (s.top12 / s.count) * 100,
				}));
			if (scenarios.length > 0) {
				result[name] = scenarios;
			}
		});

		return result;
	}

	evaluateScenario(results, favoriteTeam) {
		const numSims = CONFIG.SCENARIO_SIMULATIONS;
		let totalPosition = 0;
		let totalPoints = 0;
		let totalRating = 0;
		let top4Count = 0;
		let top12Count = 0;
		let scenarioProbability = 1.0;

		results.forEach((result) => {
			const homeTeam = this.teamMap[result.home];
			const awayTeam = this.teamMap[result.away];
			const prob = this.calculateMatchProbability(homeTeam, awayTeam, result.outcome);
			scenarioProbability *= prob;
		});

		for (let i = 0; i < numSims; i++) {
			const simTeams = this.makeSimTeams();
			const simTeamMap = {};
			simTeams.forEach((t) => {
				simTeamMap[t.name] = t;
			});
			const matches = [...this.playedFixtures];

			results.forEach((result) => {
				const homeTeam = simTeamMap[result.home];
				const awayTeam = simTeamMap[result.away];
				const scores = this.outcomeToScore(homeTeam, awayTeam, result.outcome);

				const update = this.ratingSystem.updateRatings(homeTeam, awayTeam, scores.home, scores.away);
				homeTeam.rating = update.newRatingA;
				awayTeam.rating = update.newRatingB;

				this.updateTeamStats(homeTeam, scores.home, scores.away);
				this.updateTeamStats(awayTeam, scores.away, scores.home);
				matches.push([result.home, result.away, scores.home, scores.away]);
			});

			const remainingFixtures = this.getRemainingFixtures();
			const currentWeekFixtures = this.getCurrentWeekFixtures();
			const resultsSet = new Set(results.map((r) => `${r.home}-${r.away}`));

			remainingFixtures.forEach((fixture) => {
				const fixtureKey = `${fixture[0]}-${fixture[1]}`;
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
					matches.push([fixture[0], fixture[1], result.goalsA, result.goalsB]);
				}
			});

			const position = rankTeams(simTeams, matches).findIndex((t) => t.name === favoriteTeam) + 1;
			const favTeam = simTeams.find((t) => t.name === favoriteTeam);

			totalPosition += position;
			totalPoints += favTeam.points;
			totalRating += favTeam.rating;
			if (position <= DIRECT_CUTOFF) top4Count++;
			if (position <= PLAYOFF_CUTOFF) top12Count++;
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
}

module.exports = { Tournament, RatingSystem, goalProbs };
