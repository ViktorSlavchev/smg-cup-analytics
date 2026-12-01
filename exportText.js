// ===================================
// TEXT EXPORT MODULE
// Console output and text display functions
// ===================================

const CONFIG = require('./config');

// Playoff pairings (0-indexed positions): best playoff spot vs worst, and so on.
// With 4 direct + 8 playoff: 5th vs 12th, 6th vs 11th, 7th vs 10th, 8th vs 9th.
const DIRECT_CUTOFF = CONFIG.DIRECT_QUALIFICATION_POSITIONS;
const PLAYOFF_CUTOFF = CONFIG.DIRECT_QUALIFICATION_POSITIONS + CONFIG.PLAYOFF_POSITIONS;
function getPlayoffMatchups() {
	const m = {};
	for (let p = DIRECT_CUTOFF; p < PLAYOFF_CUTOFF; p++) m[p] = DIRECT_CUTOFF + PLAYOFF_CUTOFF - 1 - p;
	return m;
}

function displayPlayedMatches(tournament) {
	console.log('\n' + '='.repeat(90));
	console.log('PLAYED MATCHES & RATING CHANGES');
	console.log('='.repeat(90));

	tournament.matchHistory.forEach((match, idx) => {
		const {
			homeTeamName,
			awayTeamName,
			homeGoals,
			awayGoals,
			homeRatingBefore,
			awayRatingBefore,
			homeRatingAfter,
			awayRatingAfter,
			changeA,
			changeB,
			expectedA,
		} = match;

		console.log(`\nMatch ${idx + 1}: ${homeTeamName} ${homeGoals} - ${awayGoals} ${awayTeamName}`);

		let result;
		if (homeGoals > awayGoals) result = `${homeTeamName} WIN`;
		else if (homeGoals < awayGoals) result = `${awayTeamName} WIN`;
		else result = 'DRAW';

		console.log(`  Result: ${result}`);
		console.log(`  Expected win probability for ${homeTeamName}: ${(expectedA * 100).toFixed(1)}%`);
		console.log(`  ${homeTeamName}: ${homeRatingBefore.toFixed(0)} → ${homeRatingAfter.toFixed(0)} (${changeA >= 0 ? '+' : ''}${changeA.toFixed(1)})`);
		console.log(`  ${awayTeamName}: ${awayRatingBefore.toFixed(0)} → ${awayRatingAfter.toFixed(0)} (${changeB >= 0 ? '+' : ''}${changeB.toFixed(1)})`);
	});

	console.log('\n' + '='.repeat(90));
}

function displayCurrentStandings(tournament) {
	const standings = [...tournament.teams].sort((a, b) => {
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

function displayPointsAnalysis(pointsToOutcome, numSims) {
	console.log('\n' + '='.repeat(90));
	console.log('POINTS REQUIRED FOR QUALIFICATION');
	console.log('='.repeat(90));

	console.log('\nPoints | Total  | Direct Qual | Playoffs  | Eliminated');
	console.log('-'.repeat(67));

	const maxPts = Math.max(...Object.keys(pointsToOutcome).map(Number));
	for (let pts = maxPts; pts >= 0; pts--) {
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

	let minQualPoints = null;
	let maxElimPoints = null;
	let safeQualPoints = null;
	let safePlayoffPoints = null;

	for (let pts = 0; pts <= maxPts; pts++) {
		const data = pointsToOutcome[pts];
		if (data.total === 0) continue;

		const qualPct = (data.qualified / data.total) * 100;
		const playoffPct = (data.playoff / data.total) * 100;

		if (data.qualified > 0 && (minQualPoints === null || pts < minQualPoints)) minQualPoints = pts;
		if (data.eliminated > 0 && (maxElimPoints === null || pts > maxElimPoints)) maxElimPoints = pts;
		if (qualPct >= 95 && (safeQualPoints === null || pts < safeQualPoints)) safeQualPoints = pts;
		if (qualPct + playoffPct >= 95 && (safePlayoffPoints === null || pts < safePlayoffPoints)) safePlayoffPoints = pts;
	}

	console.log('KEY THRESHOLDS:');
	console.log(`  Safe Direct Qualification (≥95%): ${safeQualPoints !== null ? safeQualPoints + ' points' : 'N/A (need more data)'}`);
	console.log(`  Minimum Direct Qualification seen: ${minQualPoints !== null ? minQualPoints + ' points' : 'None'}`);
	console.log(`  Safe Playoff Spot (≥95%): ${safePlayoffPoints !== null ? safePlayoffPoints + ' points' : 'N/A (need more data)'}`);
	console.log(`  Maximum Elimination seen: ${maxElimPoints !== null ? maxElimPoints + ' points' : 'None'}`);
	console.log('='.repeat(90));
}

function displaySimulationResults(tournament, results) {
	const { qualificationCounts, playoffCounts, eliminationCounts, positionCounts, pointsToOutcome, pointsCounts, numSims } = results;

	const probabilities = tournament.teams.map((team) => {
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
			matchesRemaining: 4 - team.played,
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

	// Calculate most likely playoff opponents
	displayPlayoffOpponents(probabilities, positionCounts, numSims);

	console.log('\n' + '='.repeat(70));
	console.log('POT PERFORMANCE SUMMARY');
	console.log('='.repeat(70));

	for (let pot = 1; pot <= CONFIG.NUM_POTS; pot++) {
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

	displayPositionProbabilityMatrix(probabilities, positionCounts, numSims);
}

function displayPlayoffOpponents(probabilities, positionCounts, numSims) {
	console.log('\n' + '='.repeat(110));
	console.log('MOST LIKELY PLAYOFF OPPONENTS');
	console.log('='.repeat(110));
	console.log('Playoff matchups: ' + Object.entries(getPlayoffMatchups()).filter(([a, b]) => +a < b).map(([a, b]) => `${+a + 1} vs ${b + 1}`).join(', '));
	console.log('='.repeat(110));
	console.log('Team              | Playoff % | Most Likely Opponent      | Probability | Alt Opponent           | Probability');
	console.log('-'.repeat(110));

	// Playoff bracket positions and their opponents
	const playoffMatchups = getPlayoffMatchups();

	probabilities.forEach((team) => {
		// Only show teams with meaningful playoff chances (>1%)
		if (team.playoffProb < 1.0) return;

		// Calculate conditional probabilities: for each playoff position (5-12),
		// what's the probability of each opponent?
		const opponentProbs = {};

		for (let myPos = DIRECT_CUTOFF; myPos < PLAYOFF_CUTOFF; myPos++) {
			// positions 5-12 (0-indexed: 4-11)
			const myPosProb = positionCounts[team.name][myPos];
			if (myPosProb === 0) continue;

			const opponentPos = playoffMatchups[myPos];

			// For this team finishing in myPos, calculate probability of each opponent finishing in opponentPos
			probabilities.forEach((opponent) => {
				if (opponent.name === team.name) return;

				const opponentPosProb = positionCounts[opponent.name][opponentPos];
				if (opponentPosProb === 0) return;

				// Joint probability (simplified - assumes independence)
				const jointProb = myPosProb * opponentPosProb;

				if (!opponentProbs[opponent.name]) {
					opponentProbs[opponent.name] = 0;
				}
				opponentProbs[opponent.name] += jointProb;
			});
		}

		// Sort opponents by probability
		const sortedOpponents = Object.entries(opponentProbs)
			.map(([name, count]) => ({ name, prob: (count / numSims / numSims) * 100 }))
			.sort((a, b) => b.prob - a.prob);

		if (sortedOpponents.length === 0) {
			console.log(
				`${team.name.padEnd(17)} | ${team.playoffProb.toFixed(2).padStart(8)}% | ${'N/A'.padEnd(25)} | ${''.padStart(11)} | ${''.padEnd(22)} | `,
			);
		} else if (sortedOpponents.length === 1) {
			console.log(
				`${team.name.padEnd(17)} | ${team.playoffProb.toFixed(2).padStart(8)}% | ${sortedOpponents[0].name.padEnd(25)} | ${sortedOpponents[0].prob.toFixed(2).padStart(10)}% | ${''.padEnd(22)} | `,
			);
		} else {
			console.log(
				`${team.name.padEnd(17)} | ${team.playoffProb.toFixed(2).padStart(8)}% | ${sortedOpponents[0].name.padEnd(25)} | ${sortedOpponents[0].prob.toFixed(2).padStart(10)}% | ${sortedOpponents[1].name.padEnd(22)} | ${sortedOpponents[1].prob.toFixed(2).padStart(10)}%`,
			);
		}
	});

	console.log('='.repeat(110));
}

function displayPositionProbabilityMatrix(probabilities, positionCounts, numSims) {
	const width = 38 + 7 * positionCounts[probabilities[0].name].length;
	console.log('\n' + '='.repeat(width));
	console.log('POSITION PROBABILITY MATRIX (%)');
	console.log('='.repeat(width));

	let header = '#  | Team           | Avg Pts | Mode |';
	for (let pos = 1; pos <= positionCounts[probabilities[0].name].length; pos++) {
		header += ` ${String(pos).padStart(4)} |`;
	}
	console.log(header);
	console.log('-'.repeat(width));

	const sortedTeams = [...probabilities].sort((a, b) => a.avgPosition - b.avgPosition);

	sortedTeams.forEach((team, idx) => {
		let row = `${String(idx + 1).padStart(2)} | ${team.name.padEnd(14)} | ${team.avgPoints.toFixed(1).padStart(7)} | ${String(team.modePoints).padStart(4)} |`;

		for (let pos = 0; pos < positionCounts[team.name].length; pos++) {
			const prob = (positionCounts[team.name][pos] / numSims) * 100;
			if (prob >= 0.05) row += ` ${prob.toFixed(1).padStart(4)} |`;
			else if (prob > 0) row += '  <.1 |';
			else row += '      |';
		}
		console.log(row);
	});

	console.log('='.repeat(width));
}

function displaySingleTeamScenarios(team) {
	if (team.matchesRemaining === 0) return;

	console.log(`\n${'='.repeat(100)}`);
	console.log(`${team.name} - POINTS SCENARIOS`);
	console.log(`${'='.repeat(100)}`);
	console.log(`Current: ${team.currentPoints} pts, ${team.matchesRemaining} matches remaining`);

	const maxPoints = team.currentPoints + team.matchesRemaining * 3;
	const minPoints = team.currentPoints;

	console.log('\nPossible point totals:');
	console.log(`  Best case (${team.matchesRemaining}W-0D-0L):  ${maxPoints} pts`);
	console.log(`  Worst case (0W-0D-${team.matchesRemaining}L): ${minPoints} pts`);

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

function displaySingleTeamPositions(teamName, results) {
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

function displayFavoriteTeamPlayoffOpponents(favoriteTeam, results) {
	const { positionCounts, numSims } = results;
	const myCounts = positionCounts[favoriteTeam];

	if (!myCounts) {
		console.log(`\n⚠️  No position data found for ${favoriteTeam}.`);
		return;
	}

	// Playoff bracket positions and their paired opponent positions (0-indexed)
	const playoffMatchups = getPlayoffMatchups();

	const playoffCount = myCounts.slice(DIRECT_CUTOFF, PLAYOFF_CUTOFF).reduce((sum, c) => sum + c, 0);
	const playoffProbPct = (playoffCount / numSims) * 100;

	console.log(`\n${'='.repeat(100)}`);
	console.log(`🎯 POSSIBLE PLAYOFF OPPONENTS FOR ${favoriteTeam}`);
	console.log(`${'='.repeat(100)}`);
	console.log(`Playoff chance for ${favoriteTeam}: ${playoffProbPct.toFixed(2)}%`);

	if (playoffCount === 0) {
		console.log(`No playoff path in simulations.`);
		console.log(`${'='.repeat(100)}`);
		return;
	}

	const opponentRows = [];
	Object.keys(positionCounts).forEach((opponentName) => {
		if (opponentName === favoriteTeam) return;

		let overallPct = 0;
		for (let myPos = DIRECT_CUTOFF; myPos < PLAYOFF_CUTOFF; myPos++) {
			const myPosProb = myCounts[myPos] / numSims;
			if (myPosProb === 0) continue;

			const oppPos = playoffMatchups[myPos];
			const oppPosProb = (positionCounts[opponentName][oppPos] || 0) / numSims;
			if (oppPosProb === 0) continue;

			overallPct += myPosProb * oppPosProb * 100;
		}

		if (overallPct > 0) {
			const conditionalPct = Math.min(100, (overallPct / playoffProbPct) * 100);
			opponentRows.push({ opponentName, overallPct, conditionalPct });
		}
	});

	opponentRows.sort((a, b) => b.overallPct - a.overallPct);

	if (opponentRows.length === 0) {
		console.log(`No opponent combinations found.`);
		console.log(`${'='.repeat(100)}`);
		return;
	}

	console.log('Opponent          | Face Chance | Given Playoff');
	console.log('-'.repeat(100));
	opponentRows.forEach((row) => {
		console.log(`${row.opponentName.padEnd(17)} | ${row.overallPct.toFixed(2).padStart(10)}% | ${row.conditionalPct.toFixed(2).padStart(12)}%`);
	});

	console.log(`${'='.repeat(100)}`);
}

function analyzeBestScenarios(tournament, favoriteTeam, numScenarios, results, allTeamScenarios) {
	if (!tournament.teamMap[favoriteTeam]) {
		console.log(`\n⚠️  Team "${favoriteTeam}" not found. Please check FAVORITE_TEAM setting.`);
		return;
	}

	const remainingFixtures = tournament.getCurrentWeekFixtures();
	if (remainingFixtures.length === 0) {
		console.log(`\n⚠️  No remaining matches in current week to analyze.`);
		return;
	}

	const otherFixtures = remainingFixtures.filter((f) => f[0] !== favoriteTeam && f[1] !== favoriteTeam);
	if (otherFixtures.length === 0) {
		console.log(`\n⚠️  No other matches in current week to analyze.`);
		return;
	}

	if (!allTeamScenarios || !allTeamScenarios[favoriteTeam]) {
		console.log(`\n⚠️  No pre-computed scenarios found for "${favoriteTeam}".`);
		return;
	}

	console.log(`\n${'='.repeat(100)}`);
	console.log(`🎯 BEST SCENARIOS ANALYSIS FOR ${favoriteTeam}`);
	console.log(`${'='.repeat(100)}`);
	console.log(`Current Position: ${tournament.getCurrentPosition(favoriteTeam)}`);
	console.log(`Current Points: ${tournament.teamMap[favoriteTeam].points}`);
	console.log(`Current Rating: ${tournament.teamMap[favoriteTeam].rating.toFixed(0)}`);
	console.log(`\nAnalyzing ${otherFixtures.length} other matches in current week...`);

	const favTeamData = {
		name: favoriteTeam,
		currentPoints: tournament.teamMap[favoriteTeam].points,
		matchesRemaining: 4 - tournament.teamMap[favoriteTeam].played,
	};
	displaySingleTeamScenarios(favTeamData);
	displaySingleTeamPositions(favoriteTeam, results);
	displayFavoriteTeamPlayoffOpponents(favoriteTeam, results);

	console.log(`\n${'='.repeat(100)}`);
	console.log(`MATCH PROBABILITIES (Current Week Remaining Matches)`);
	console.log(`${'='.repeat(100)}`);
	console.log(``);

	remainingFixtures.forEach((fixture) => {
		const homeTeam = tournament.teamMap[fixture[0]];
		const awayTeam = tournament.teamMap[fixture[1]];

		const homeWinProb = tournament.calculateMatchProbability(homeTeam, awayTeam, 'home') * 100;
		const homeBigWinProb = tournament.calculateMatchProbability(homeTeam, awayTeam, 'home_big') * 100;
		const drawProb = tournament.calculateMatchProbability(homeTeam, awayTeam, 'draw') * 100;
		const awayWinProb = tournament.calculateMatchProbability(homeTeam, awayTeam, 'away') * 100;
		const awayBigWinProb = tournament.calculateMatchProbability(homeTeam, awayTeam, 'away_big') * 100;

		const totalHomeProb = homeWinProb + homeBigWinProb;
		const totalAwayProb = awayWinProb + awayBigWinProb;
		const isFavMatch = fixture[0] === favoriteTeam || fixture[1] === favoriteTeam;
		const indicator = isFavMatch ? ' ⭐' : '';

		console.log(`${fixture[0]} vs ${fixture[1]}:  ${totalHomeProb.toFixed(1)}% - ${drawProb.toFixed(1)}% - ${totalAwayProb.toFixed(1)}%${indicator}`);
	});

	console.log(``);
	console.log(`${'='.repeat(100)}`);

	const scenarios = [...allTeamScenarios[favoriteTeam]].sort((a, b) => a.avgPosition - b.avgPosition);

	const scenariosByProbability = [...scenarios].sort((a, b) => b.probability - a.probability);
	const realisticScenario = scenariosByProbability.find((s) => s.probability >= 25) || scenariosByProbability[0];

	console.log(`\n${'='.repeat(100)}`);
	console.log(`TOP ${Math.min(numScenarios - 1, scenarios.length)} BEST SCENARIOS + MOST REALISTIC`);
	console.log(`${'='.repeat(100)}`);

	for (let i = 0; i < Math.min(numScenarios - 1, scenarios.length); i++) {
		const scenario = scenarios[i];
		const label = i === 0 ? '🏆 BEST CASE' : `✨ GOOD CASE #${i}`;

		console.log(`\n${'-'.repeat(100)}`);
		console.log(`${label}`);
		console.log(`${'-'.repeat(100)}`);
		console.log(`Scenario Probability: ${scenario.probability.toFixed(4)}%`);
		console.log(`Expected Position: ${scenario.avgPosition.toFixed(2)} (${scenario.top4Prob.toFixed(1)}% Top 4, ${scenario.top12Prob.toFixed(1)}% Top 12)`);
		console.log(`Expected Points: ${scenario.avgPoints.toFixed(1)}`);
		console.log(`Expected Rating: ${scenario.avgRating.toFixed(0)}`);
		console.log(`\nRequired Results:`);

		scenario.results.forEach((result) => {
			let probability, outcomeDesc, extraDetails = '';
			if (result.isSelfWin) {
				const homeTeam = tournament.teamMap[result.home];
				const awayTeam = tournament.teamMap[result.away];
				const isHome = result.selfWinner === result.home;
				const regularWinProb = tournament.calculateMatchProbability(homeTeam, awayTeam, isHome ? 'home' : 'away');
				const bigWinProb = tournament.calculateMatchProbability(homeTeam, awayTeam, isHome ? 'home_big' : 'away_big');
				probability = regularWinProb + bigWinProb;
				const opponent = isHome ? result.away : result.home;
				outcomeDesc = `⭐ ${result.selfWinner} beats ${opponent} (own match, incl. 3+ goal win)`;
				extraDetails = ` [regular ${(regularWinProb * 100).toFixed(1)}%, 3+ ${(bigWinProb * 100).toFixed(1)}%]`;
			} else {
				const homeTeam = tournament.teamMap[result.home];
				const awayTeam = tournament.teamMap[result.away];
				probability = tournament.calculateMatchProbability(homeTeam, awayTeam, result.outcome);
				if (result.outcome === 'home_big') outcomeDesc = `${result.home} BEATS ${result.away} by 3+ goals`;
				else if (result.outcome === 'home') outcomeDesc = `${result.home} beats ${result.away}`;
				else if (result.outcome === 'draw') outcomeDesc = `${result.home} draws with ${result.away}`;
				else if (result.outcome === 'away') outcomeDesc = `${result.away} beats ${result.home}`;
				else if (result.outcome === 'away_big') outcomeDesc = `${result.away} BEATS ${result.home} by 3+ goals`;
			}
			console.log(`  • ${outcomeDesc.padEnd(52)} (${(probability * 100).toFixed(1)}% chance)${extraDetails}`);
		});
	}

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
		let probability, outcomeDesc, extraDetails = '';
		if (result.isSelfWin) {
			const homeTeam = tournament.teamMap[result.home];
			const awayTeam = tournament.teamMap[result.away];
			const isHome = result.selfWinner === result.home;
			const regularWinProb = tournament.calculateMatchProbability(homeTeam, awayTeam, isHome ? 'home' : 'away');
			const bigWinProb = tournament.calculateMatchProbability(homeTeam, awayTeam, isHome ? 'home_big' : 'away_big');
			probability = regularWinProb + bigWinProb;
			const opponent = isHome ? result.away : result.home;
			outcomeDesc = `⭐ ${result.selfWinner} beats ${opponent} (own match, incl. 3+ goal win)`;
			extraDetails = ` [regular ${(regularWinProb * 100).toFixed(1)}%, 3+ ${(bigWinProb * 100).toFixed(1)}%]`;
		} else {
			const homeTeam = tournament.teamMap[result.home];
			const awayTeam = tournament.teamMap[result.away];
			probability = tournament.calculateMatchProbability(homeTeam, awayTeam, result.outcome);
			if (result.outcome === 'home_big') outcomeDesc = `${result.home} BEATS ${result.away} by 3+ goals`;
			else if (result.outcome === 'home') outcomeDesc = `${result.home} beats ${result.away}`;
			else if (result.outcome === 'draw') outcomeDesc = `${result.home} draws with ${result.away}`;
			else if (result.outcome === 'away') outcomeDesc = `${result.away} beats ${result.home}`;
			else if (result.outcome === 'away_big') outcomeDesc = `${result.away} BEATS ${result.home} by 3+ goals`;
		}
		console.log(`  • ${outcomeDesc.padEnd(52)} (${(probability * 100).toFixed(1)}% chance)${extraDetails}`);
	});

	console.log(`\n${'='.repeat(100)}`);
}

function displayScheduleDifficulty(tournament) {
	const rows = tournament.getScheduleDifficulty();
	const width = 118;
	console.log('\n' + '='.repeat(width));
	console.log("SCHEDULE DIFFICULTY (sum of opponents' current ratings, hardest first)");
	console.log('='.repeat(width));
	console.log('#  | Team    | Pot | Rating | Opponents (rating, * = played)                      |    Sum |    Avg | vs Avg | Left');
	console.log('-'.repeat(width));
	rows.forEach((r) => {
		const opps = r.opponents.map((o) => `${o.name}${o.played ? '*' : ''} ${o.rating.toFixed(0)}`).join(', ');
		const vs = (r.vsAvg >= 0 ? '+' : '') + r.vsAvg.toFixed(0);
		const left = r.remainingCount ? `${r.remainingSum.toFixed(0)} (${r.remainingCount})` : '-';
		console.log(
			`${String(r.rank).padStart(2)} | ${r.name.padEnd(7)} | ${String(r.pot).padStart(3)} | ${r.rating.toFixed(0).padStart(6)} | ${opps.padEnd(51)} | ` +
				`${r.sum.toFixed(0).padStart(6)} | ${r.avg.toFixed(0).padStart(6)} | ${vs.padStart(6)} | ${left}`,
		);
	});
	console.log('='.repeat(width));
}

module.exports = {
	displayScheduleDifficulty,
	displayPlayedMatches,
	displayCurrentStandings,
	displaySimulationResults,
	displayPointsAnalysis,
	displayPositionProbabilityMatrix,
	displaySingleTeamScenarios,
	displaySingleTeamPositions,
	displayFavoriteTeamPlayoffOpponents,
	analyzeBestScenarios,
	displayPlayoffOpponents,
};
