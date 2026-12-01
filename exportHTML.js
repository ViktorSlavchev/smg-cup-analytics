// ===================================
// HTML EXPORT MODULE
// Generates beautiful HTML reports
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

function generatePlayoffOpponentsHTML(probabilities, positionCounts, numSims) {
	// Playoff bracket positions and their opponents (0-indexed)
	const playoffMatchups = getPlayoffMatchups();

	// Calculate opponent probabilities for each team
	const teamsWithOpponents = [];

	probabilities.forEach((team) => {
		// Only show teams with meaningful playoff chances (>1%)
		if (team.playoffProb < 1.0) return;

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

		if (sortedOpponents.length > 0) {
			teamsWithOpponents.push({
				team: team.name,
				playoffProb: team.playoffProb,
				opponents: sortedOpponents.slice(0, 2), // Top 2 most likely opponents
			});
		}
	});

	if (teamsWithOpponents.length === 0) {
		return '';
	}

	let html = `
		<div class="section">
			<h2>🤝 Most Likely Playoff Opponents</h2>
			<p style="margin-bottom: 1rem; color: var(--gray-600);">Playoff matchups: <strong>5th vs 12th</strong>, <strong>6th vs 11th</strong>, <strong>7th vs 10th</strong>, <strong>8th vs 9th</strong></p>
			<div class="table-container">
				<table>
					<thead>
						<tr>
							<th>Team</th>
							<th class="text-center">Playoff %</th>
							<th class="text-center">Most Likely Opponent</th>
							<th class="text-center">Probability</th>
							<th class="text-center">Alt Opponent</th>
							<th class="text-center">Probability</th>
						</tr>
					</thead>
					<tbody>`;

	teamsWithOpponents.forEach((item) => {
		const opponent1 = item.opponents[0];
		const opponent2 = item.opponents[1];

		html += `
						<tr>
							<td><strong>${item.team}</strong></td>
							<td class="text-center" style="font-weight:600;color:var(--gray-700);">${item.playoffProb.toFixed(2)}%</td>
							<td class="text-center"><strong>${opponent1.name}</strong></td>
							<td class="text-center" style="color:var(--primary);font-weight:600;">${opponent1.prob.toFixed(2)}%</td>
							<td class="text-center">${opponent2 ? '<strong>' + opponent2.name + '</strong>' : '-'}</td>
							<td class="text-center" style="color:var(--gray-600);font-weight:600;">${opponent2 ? opponent2.prob.toFixed(2) + '%' : '-'}</td>
						</tr>`;
	});

	html += `
					</tbody>
				</table>
			</div>
		</div>`;

	return html;
}

function generateScheduleDifficultyHTML(tournament) {
	const rows = tournament.getScheduleDifficulty();
	const maxAbs = Math.max(...rows.map((r) => Math.abs(r.vsAvg)), 1);
	return `
		<div class="section">
			<h2>🧗 Schedule Difficulty</h2>
			<p style="margin-bottom: 1rem; color: var(--gray-600);">Sum of each team's group-stage opponents' current ratings, hardest first. Opponents already played are struck through.</p>
			<div class="table-container">
				<table>
					<thead>
						<tr>
							<th class="text-center">#</th>
							<th>Team</th>
							<th class="text-center">Pot</th>
							<th class="text-center">Rating</th>
							<th>Opponents</th>
							<th class="text-center">Sum</th>
							<th class="text-center">Avg</th>
							<th class="text-center">vs Avg</th>
							<th class="text-center">Remaining</th>
						</tr>
					</thead>
					<tbody>
						${rows
							.map((r) => {
								const alpha = (0.08 + 0.32 * (Math.abs(r.vsAvg) / maxAbs)).toFixed(2);
								const bg = r.vsAvg >= 0 ? `rgba(220,38,38,${alpha})` : `rgba(22,163,74,${alpha})`;
								const opps = r.opponents
									.map((o) => `<span style="white-space:nowrap;${o.played ? 'text-decoration:line-through;opacity:.6;' : ''}">${o.name} <small>${o.rating.toFixed(0)}</small></span>`)
									.join(', ');
								return `
						<tr>
							<td class="text-center">${r.rank}</td>
							<td><strong>${r.name}</strong></td>
							<td class="text-center">${r.pot}</td>
							<td class="text-center">${r.rating.toFixed(0)}</td>
							<td>${opps}</td>
							<td class="text-center"><strong>${r.sum.toFixed(0)}</strong></td>
							<td class="text-center">${r.avg.toFixed(0)}</td>
							<td class="text-center" style="background:${bg};font-weight:600;">${r.vsAvg >= 0 ? '+' : ''}${r.vsAvg.toFixed(0)}</td>
							<td class="text-center">${r.remainingCount ? `${r.remainingSum.toFixed(0)} (${r.remainingCount})` : '-'}</td>
						</tr>`;
							})
							.join('')}
					</tbody>
				</table>
			</div>
		</div>`;
}

function generateHTMLReport(tournament, results, allTeamScenarios = null) {
	const { qualificationCounts, playoffCounts, eliminationCounts, positionCounts, pointsToOutcome, pointsCounts, numSims } = results;

	// Calculate probabilities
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
	const standings = [...tournament.teams].sort((a, b) => {
		if (b.points !== a.points) return b.points - a.points;
		const gdA = a.goalsFor - a.goalsAgainst;
		const gdB = b.goalsFor - b.goalsAgainst;
		if (gdB !== gdA) return gdB - gdA;
		if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
		return b.rating - a.rating;
	});

	// Get upcoming matches grouped by round
	// Round number comes from the fixture's position in data.js (NUM_TEAMS / 2 matches per round)
	const matchesPerRound = Math.floor(CONFIG.NUM_TEAMS / 2);
	const upcomingFixtures = tournament.fixtures
		.map((fixture, index) => ({ fixture, round: Math.floor(index / matchesPerRound) + 1 }))
		.filter(({ fixture }) => fixture[2] === null);
	const matchesByRound = {};

	upcomingFixtures.forEach(({ fixture, round: roundNum }) => {
		const round = `Week ${roundNum}`;

		if (!matchesByRound[round]) matchesByRound[round] = [];

		const homeTeam = tournament.teamMap[fixture[0]];
		const awayTeam = tournament.teamMap[fixture[1]];
		const homeWinProb = tournament.calculateMatchProbability(homeTeam, awayTeam, 'home') * 100;
		const homeBigWinProb = tournament.calculateMatchProbability(homeTeam, awayTeam, 'home_big') * 100;
		const drawProb = tournament.calculateMatchProbability(homeTeam, awayTeam, 'draw') * 100;
		const awayWinProb = tournament.calculateMatchProbability(homeTeam, awayTeam, 'away') * 100;
		const awayBigWinProb = tournament.calculateMatchProbability(homeTeam, awayTeam, 'away_big') * 100;

		matchesByRound[round].push({
			home: fixture[0],
			away: fixture[1],
			homeWin: homeWinProb + homeBigWinProb,
			draw: drawProb,
			awayWin: awayWinProb + awayBigWinProb,
		});
	});

	const enrichScenario = (scenario) => ({
		...scenario,
		results: scenario.results.map((result) => {
			let prob, outcomeText;
			if (result.isSelfWin) {
				prob = result.selfWinProb;
				const opponent = result.outcome === 'home' ? result.away : result.home;
				outcomeText = '⭐ <strong>' + result.selfWinner + '</strong> beats ' + opponent + ' (own match)';
			} else {
				const homeTeam = tournament.teamMap[result.home];
				const awayTeam = tournament.teamMap[result.away];
				prob = tournament.calculateMatchProbability(homeTeam, awayTeam, result.outcome);
				if (result.outcome === 'home_big') outcomeText = '<strong>' + result.home + '</strong> beats ' + result.away + ' by 3+ goals';
				else if (result.outcome === 'home') outcomeText = '<strong>' + result.home + '</strong> beats ' + result.away;
				else if (result.outcome === 'away_big') outcomeText = '<strong>' + result.away + '</strong> beats ' + result.home + ' by 3+ goals';
				else if (result.outcome === 'away') outcomeText = '<strong>' + result.away + '</strong> beats ' + result.home;
				else outcomeText = result.home + ' draws ' + result.away;
			}
			return { ...result, prob: parseFloat((prob * 100).toFixed(1)), outcomeText };
		}),
	});

	const rawAllTeamScenarios = allTeamScenarios || tournament.generateScenariosAllTeams();
	const enrichedAllTeamScenarios = {};

	Object.entries(rawAllTeamScenarios).forEach(([teamName, scenarios]) => {
		const sorted = [...scenarios].sort((a, b) => a.avgPosition - b.avgPosition);
		const topScenarios = sorted.slice(0, 4).map(enrichScenario);
		const mostRealistic = enrichScenario([...scenarios].sort((a, b) => b.probability - a.probability)[0]);
		const team = tournament.teamMap[teamName];

		enrichedAllTeamScenarios[teamName] = {
			currentPosition: tournament.getCurrentPosition(teamName),
			currentPoints: team.points,
			currentRating: team.rating.toFixed(0),
			topScenarios,
			mostRealistic,
		};
	});

	const defaultTeam =
		CONFIG.FAVORITE_TEAM && enrichedAllTeamScenarios[CONFIG.FAVORITE_TEAM] ? CONFIG.FAVORITE_TEAM : Object.keys(enrichedAllTeamScenarios)[0] || '';

	const teamOptionsList = Object.keys(enrichedAllTeamScenarios)
		.sort()
		.map((name) => `<option value="${name}"${name === defaultTeam ? ' selected' : ''}>${name}</option>`)
		.join('');

	let bestScenariosHTML = '';
	if (Object.keys(enrichedAllTeamScenarios).length > 0) {
		bestScenariosHTML = `
			<div class="section">
				<h2>🌟 Best Scenarios Analysis</h2>
				<p style="margin-bottom: 1.25rem; color: var(--gray-600);">Select a team to see the best possible outcomes for the current week's remaining matches.</p>
				<div style="margin-bottom: 1.5rem; display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap;">
					<label for="team-select" style="font-weight: 600; color: var(--gray-700);">Select Team:</label>
					<select id="team-select" onchange="renderTeamScenarios(this.value)" style="padding: 0.5rem 1.25rem; border-radius: 0.5rem; border: 2px solid var(--gray-300); font-size: 1rem; font-weight: 500; cursor: pointer; background: #111928; color: var(--gray-900); outline: none;">
						${teamOptionsList}
					</select>
				</div>
				<div id="team-scenarios-content"></div>
			</div>
			<script>
			var ALL_TEAM_SCENARIOS = ${JSON.stringify(enrichedAllTeamScenarios)};

			function buildScenarioCard(scenario, label, bgStyle, borderColor) {
				var h = '';
				h += '<div style="background: ' + bgStyle + '; padding: 1.25rem; border-radius: 0.75rem; border: 2px solid ' + borderColor + ';">';
				h += '<div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 1rem;">';
				h += '<h3 style="font-size: 1.1rem; font-weight: 700; color: var(--gray-900);">' + label + '</h3>';
				h += '<span style="background: #243040; color: var(--gray-900); padding: 0.25rem 0.75rem; border-radius: 9999px; font-size: 0.875rem; font-weight: 600;">' + scenario.probability.toFixed(3) + '%</span>';
				h += '</div>';
				h += '<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 1rem; margin-bottom: 1rem;">';
				h += '<div><div style="font-size: 0.75rem; color: var(--gray-600); text-transform: uppercase; font-weight: 600;">Avg Position</div>';
			h += '<div style="font-size: 1.5rem; font-weight: 700; color: var(--gray-900);">' + scenario.avgPosition.toFixed(1) + '</div></div>';
			h += '<div><div style="font-size: 0.75rem; color: var(--gray-600); text-transform: uppercase; font-weight: 600;">Avg Points</div>';
			h += '<div style="font-size: 1.5rem; font-weight: 700; color: var(--gray-900);">' + scenario.avgPoints.toFixed(1) + '</div></div>';
				h += '<div><div style="font-size: 0.75rem; color: var(--gray-600); text-transform: uppercase; font-weight: 600;">Top 4 Chance</div>';
				h += '<div style="font-size: 1.5rem; font-weight: 700; color: #22c55e;">' + scenario.top4Prob.toFixed(1) + '%</div></div>';
				h += '<div><div style="font-size: 0.75rem; color: var(--gray-600); text-transform: uppercase; font-weight: 600;">Top 12 Chance</div>';
				h += '<div style="font-size: 1.5rem; font-weight: 700; color: var(--gray-700);">' + scenario.top12Prob.toFixed(1) + '%</div></div>';
				h += '</div>';
				h += '<div style="background: #0d1420; padding: 1rem; border-radius: 0.5rem;">';
				h += '<div style="font-weight: 600; margin-bottom: 0.5rem; color: var(--gray-800);">Required Results:</div>';
				h += '<div style="display: grid; gap: 0.375rem; font-size: 0.875rem;">';
				scenario.results.forEach(function(r) {
					h += '<div style="display: flex; justify-content: space-between;"><span>• ' + r.outcomeText + '</span><span style="color: var(--gray-500);">' + r.prob + '%</span></div>';
				});
				h += '</div></div></div>';
				return h;
			}

			function renderTeamScenarios(teamName) {
				var data = ALL_TEAM_SCENARIOS[teamName];
				var container = document.getElementById('team-scenarios-content');
				if (!data) { container.innerHTML = '<p style="color: var(--gray-600);">No scenarios available for this team.</p>'; return; }

				var h = '';
				h += '<p style="margin-bottom: 1rem; color: var(--gray-600);">Current Position: <strong>' + data.currentPosition + '</strong> | Points: <strong>' + data.currentPoints + '</strong> | Rating: <strong>' + data.currentRating + '</strong></p>';
				h += '<div style="display: grid; gap: 1.5rem;">';

				data.topScenarios.forEach(function(scenario, idx) {
					var isBest = idx === 0;
					var label = isBest ? '🏆 Best Case' : ('✨ Scenario ' + (idx + 1));
				var bg = isBest ? 'var(--gray-50)' : 'var(--gray-50)';
				var border = isBest ? 'var(--primary)' : 'var(--gray-200)';
				h += buildScenarioCard(scenario, label, bg, border);
			});

				h += '</div>';
				container.innerHTML = h;
			}

			renderTeamScenarios('${defaultTeam}');
			</script>
		`;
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
			<h1>Tournament Simulation</h1>
			<p class="subtitle">Based on ${numSims.toLocaleString()} Monte Carlo simulations</p>
		</div>

		<div class="stats-grid">
			<div class="stat-card">
				<div class="stat-value">${tournament.fixtures.filter((f) => f[2] !== null).length}</div>
				<div class="stat-label">Matches Played</div>
			</div>
			<div class="stat-card">
				<div class="stat-value">${tournament.fixtures.filter((f) => f[2] === null).length}</div>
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

		<!-- Upcoming Matches -->
		<div class="section">
			<h2>🔮 Upcoming Match Predictions</h2>
			${Object.keys(matchesByRound)
				.map(
					(round) => `
				<h3 style="font-size: 1.25rem; font-weight: 700; margin: 1.5rem 0 1rem; color: var(--gray-900);">${round}</h3>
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
									<div class="label">1</div>
									<div class="value">${match.homeWin.toFixed(1)}%</div>
								</div>
								<div class="prob-box draw">
									<div class="label">X</div>
									<div class="value">${match.draw.toFixed(1)}%</div>
								</div>
								<div class="prob-box loss">
									<div class="label">2</div>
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

		${CONFIG.SHOW_SCHEDULE_DIFFICULTY ? generateScheduleDifficultyHTML(tournament) : ''}

		<!-- Current Standings -->
		<div class="section">
			<h2>📊 Current Standings</h2>
			<div class="table-container">
				<table>
					<thead>
						<tr>
							<th>Pos</th>
							<th>Team</th>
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
								let circleStyle = '';
								if (idx < DIRECT_CUTOFF) {
									posClass = idx < 3 ? `pos-${idx + 1}` : 'pos-4';
									circleStyle = 'background:#14532d;color:#4ade80;';
								} else if (idx < PLAYOFF_CUTOFF) {
									posClass = 'pos-5-12';
									circleStyle = 'background:#1e293b;color:#94a3b8;';
								} else {
									posClass = 'pos-eliminated';
									circleStyle = 'background:#7f1d1d;color:#fca5a5;';
								}
								const sepClass = idx === 3 ? ' row-sep-qual' : idx === 11 ? ' row-sep-elim' : '';
								return `
						<tr class="${posClass}${sepClass}">
							<td><span style="display:inline-flex;align-items:center;justify-content:center;width:1.75rem;height:1.75rem;border-radius:50%;font-weight:700;font-size:0.8rem;${circleStyle}">${idx + 1}</span></td>
								<td><strong>${team.name}</strong></td>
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
								const playoffColor = 'var(--gray-700)';
								const elimColor = team.elimProb === 0 ? '#22c55e' : team.elimProb >= 50 ? '#f87171' : '#fbbf24';
								return `
						<tr>
							<td><strong>${team.name}</strong></td>
							<td class="text-center">${team.rating.toFixed(0)}</td>
							<td class="text-center ${qualClass}">${team.qualProb.toFixed(1)}%</td>
							<td class="text-center" style="color:${playoffColor};font-weight:600;">${team.playoffProb.toFixed(1)}%</td>
							<td class="text-center" style="color:${elimColor};font-weight:600;">${team.elimProb.toFixed(1)}%</td>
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
		<p style="margin-top:1rem;color:var(--gray-600);font-size:0.875rem;"><strong style="color:var(--gray-700);">Avg Pts</strong> and <strong style="color:var(--gray-700);">Avg Pos</strong> are the mean points total and finishing position averaged across all simulations. <strong style="color:var(--gray-700);">Mode Pts</strong> and <strong style="color:var(--gray-700);">Mode Pos</strong> are the single most frequently occurring final points total and position observed across all simulations.</p>
		</div>

		<!-- Playoff Opponents -->
		${'' /* generatePlayoffOpponentsHTML(probabilities, positionCounts, numSims) */}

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
							${Array.from({ length: tournament.teams.length }, (_, i) => `<th class="text-center">${i + 1}</th>`).join('')}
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

		${bestScenariosHTML}

		<div class="footer">
			<p style="font-weight: 600;">Generated on ${new Date().toLocaleString()}</p>
		</div>
	</div>
</body>
</html>`;

	return html;
}

module.exports = { generateHTMLReport };
