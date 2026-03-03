const FIXTURES = [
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
	['11A', '12D', 1, 4],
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

// ── Goals per team stat ──────────────────────────────────────────────────────

const stats = {};
for (const [home, away, hg, ag] of FIXTURES) {
	if (hg === null) continue;
	const total = hg + ag;
	for (const team of [home, away]) {
		if (!stats[team]) stats[team] = { matches: 0, totalGoals: 0 };
		stats[team].matches++;
		stats[team].totalGoals += total;
	}
}

const sorted = Object.entries(stats)
	.map(([team, s]) => ({ team, matches: s.matches, total: s.totalGoals, avg: s.totalGoals / s.matches }))
	.sort((a, b) => a.avg - b.avg);

console.log('\nGoals per match (combined scored + conceded), sorted lowest → highest:\n');
console.log('Team  | Matches | Total Goals | Avg Goals/Match');
console.log('-'.repeat(50));
for (const r of sorted) {
	console.log(r.team.padEnd(6) + '| ' + String(r.matches).padStart(7) + ' | ' + String(r.total).padStart(11) + ' | ' + r.avg.toFixed(2).padStart(15));
}
