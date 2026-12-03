// ===================================
// EXPORT CURRENT RATINGS
// Replays every played fixture in data.js and writes each team's
// current Elo rating (no Monte Carlo simulation is run).
//
// Usage: node exportRatings.js
// Output: current-ratings.csv and current-ratings.json
// ===================================

const fs = require('fs');
const path = require('path');
const { TEAMS, FIXTURES } = require('./data');
const { Tournament } = require('./simulation');
const { validateOrExit } = require('./validateData');

validateOrExit(TEAMS, FIXTURES);

// Building the Tournament replays all played matches and updates ratings
const tournament = new Tournament(TEAMS, FIXTURES);

const rows = [...tournament.teams]
	.sort((a, b) => b.rating - a.rating)
	.map((t, i) => ({
		rank: i + 1,
		team: t.name,
		pot: t.pot,
		initialRating: t.initialRating,
		rating: Math.round(t.rating * 10) / 10,
		change: Math.round((t.rating - t.initialRating) * 10) / 10,
		played: t.played,
		wins: t.wins,
		draws: t.draws,
		losses: t.losses,
		goalsFor: t.goalsFor,
		goalsAgainst: t.goalsAgainst,
		points: t.points,
	}));

// CSV
const headers = Object.keys(rows[0]);
const csv = [headers.join(','), ...rows.map((r) => headers.map((h) => r[h]).join(','))].join('\n') + '\n';
fs.writeFileSync(path.join(__dirname, 'current-ratings.csv'), csv);

// JSON
const json = {
	generatedAt: new Date().toISOString(),
	matchesProcessed: tournament.matchHistory.length,
	ratings: rows,
};
fs.writeFileSync(path.join(__dirname, 'current-ratings.json'), JSON.stringify(json, null, 2) + '\n');

// Console summary
console.log(`\nCurrent Elo ratings after ${tournament.matchHistory.length} played matches:\n`);
console.log('Rank  Team   Pot  Start   Rating   Change   P  W  D  L  Pts');
console.log('-'.repeat(62));
for (const r of rows) {
	const change = (r.change >= 0 ? '+' : '') + r.change.toFixed(1);
	console.log(
		String(r.rank).padStart(4) +
			'  ' +
			r.team.padEnd(6) +
			String(r.pot).padStart(3) +
			String(r.initialRating).padStart(7) +
			r.rating.toFixed(1).padStart(9) +
			change.padStart(9) +
			String(r.played).padStart(4) +
			String(r.wins).padStart(3) +
			String(r.draws).padStart(3) +
			String(r.losses).padStart(3) +
			String(r.points).padStart(5),
	);
}
console.log('\nSaved current-ratings.csv and current-ratings.json\n');
