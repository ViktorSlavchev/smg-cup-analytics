// ===================================
// ODDS HISTORY
// Saves each run's probabilities to history.json, one entry per number of
// matches played, so the report can chart how the odds changed over the season.
// Re-running with the same results replaces that entry instead of adding one.
// ===================================

const fs = require('fs');
const path = require('path');
const CONFIG = require('./config');

const HISTORY_PATH = path.join(__dirname, 'history.json');

function snapshotLabel(matchesPlayed) {
	const perRound = Math.floor(CONFIG.NUM_TEAMS / 2);
	if (matchesPlayed === 0) return 'Pre-season';
	if (matchesPlayed % perRound === 0) return `After round ${matchesPlayed / perRound}`;
	return `Round ${Math.floor(matchesPlayed / perRound) + 1} (${matchesPlayed % perRound}/${perRound})`;
}

function buildSnapshot(tournament, results) {
	const { numSims, qualificationCounts, playoffCounts, knockoutCounts } = results;
	const pct = (c) => Math.round((c / numSims) * 1000) / 10; // one decimal
	const matchesPlayed = tournament.fixtures.filter((f) => f[2] !== null && f[3] !== null).length;
	const teams = {};
	tournament.teams.forEach((t) => {
		const ko = knockoutCounts ? knockoutCounts[t.name] : null;
		teams[t.name] = {
			rating: Math.round(t.rating * 10) / 10,
			points: t.points,
			direct: pct(qualificationCounts[t.name]),
			top12: pct(qualificationCounts[t.name] + playoffCounts[t.name]),
			qf: ko ? pct(ko.qf) : null,
			sf: ko ? pct(ko.sf) : null,
			final: ko ? pct(ko.final) : null,
			win: ko ? pct(ko.win) : null,
		};
	});
	return {
		matchesPlayed,
		label: snapshotLabel(matchesPlayed),
		savedAt: new Date().toISOString(),
		numSims,
		teams,
	};
}

function loadHistory() {
	try {
		const data = JSON.parse(fs.readFileSync(HISTORY_PATH, 'utf8'));
		return Array.isArray(data) ? data : [];
	} catch {
		return [];
	}
}

// Adds or replaces the snapshot for its matchesPlayed; returns the full history
function saveSnapshot(snapshot) {
	const history = loadHistory().filter((s) => s.matchesPlayed !== snapshot.matchesPlayed);
	history.push(snapshot);
	history.sort((a, b) => a.matchesPlayed - b.matchesPlayed);
	fs.writeFileSync(HISTORY_PATH, JSON.stringify(history, null, 2) + '\n');
	return history;
}

module.exports = { buildSnapshot, loadHistory, saveSnapshot, snapshotLabel, HISTORY_PATH };
