// League table order (official SMG Cup rules):
//   1. points  2. goal difference  3. head-to-head  4. goals scored  5. yellow cards
// We have no card data, so rating stands in for step 5.
//
// Head-to-head: among the teams still level on points and goal difference, a mini-table
// of only the matches between them (points, then goal difference). With two teams this
// is just the result of their match; if they didn't meet, it doesn't separate them.
//
// teams:   objects with name, points, goalsFor, goalsAgainst, rating
// matches: [home, away, homeGoals, awayGoals] for every match played (real or simulated)
// Returns a new sorted array; the input is left alone.

function rankTeams(teams, matches) {
	const sorted = [...teams].sort((a, b) => {
		if (b.points !== a.points) return b.points - a.points;
		return b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst);
	});

	let start = 0;
	while (start < sorted.length) {
		const first = sorted[start];
		const gd = first.goalsFor - first.goalsAgainst;
		let end = start + 1;
		while (end < sorted.length && sorted[end].points === first.points && sorted[end].goalsFor - sorted[end].goalsAgainst === gd) end++;

		if (end - start > 1) {
			const group = sorted.slice(start, end);
			const h2h = headToHead(group, matches);
			group.sort((a, b) => {
				const ha = h2h[a.name];
				const hb = h2h[b.name];
				if (hb.points !== ha.points) return hb.points - ha.points;
				if (hb.gd !== ha.gd) return hb.gd - ha.gd;
				if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
				return b.rating - a.rating;
			});
			for (let i = 0; i < group.length; i++) sorted[start + i] = group[i];
		}
		start = end;
	}
	return sorted;
}

// Mini-table of the matches played between the teams in `group`
function headToHead(group, matches) {
	const table = {};
	group.forEach((t) => (table[t.name] = { points: 0, gd: 0 }));
	for (const [home, away, hg, ag] of matches) {
		if (hg === null || ag === null) continue;
		const h = table[home];
		const a = table[away];
		if (!h || !a) continue;
		h.gd += hg - ag;
		a.gd += ag - hg;
		if (hg > ag) h.points += 3;
		else if (hg < ag) a.points += 3;
		else {
			h.points += 1;
			a.points += 1;
		}
	}
	return table;
}

module.exports = { rankTeams, headToHead };
