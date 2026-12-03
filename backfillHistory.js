// ===================================
// BACKFILL ODDS HISTORY
// Rebuilds history.json entries for earlier points in the season by re-running
// the simulation with later results hidden: pre-season and the end of each
// completed round. Uses today's starting ratings and settings.
//
// Usage: node backfillHistory.js            (only adds missing snapshots)
//        node backfillHistory.js --force    (recomputes them all)
// ===================================

const CONFIG = require('./config');
const { TEAMS, FIXTURES } = require('./data');
const { Tournament } = require('./simulation');
const { validateOrExit } = require('./validateData');
const { buildSnapshot, saveSnapshot, loadHistory, snapshotLabel } = require('./history');

const NUM_SIMS = 100000;
const force = process.argv.includes('--force');

validateOrExit(TEAMS, FIXTURES);

const perRound = Math.floor(CONFIG.NUM_TEAMS / 2);
const playedIdx = FIXTURES.map((f, i) => (f[2] !== null && f[3] !== null ? i : -1)).filter((i) => i >= 0);
const existing = new Set(loadHistory().map((s) => s.matchesPlayed));

// Pre-season, then after each completed round, up to (not including) the current state
const points = [0];
for (let k = perRound; k < playedIdx.length; k += perRound) points.push(k);

console.log(`\nBackfilling odds history (${NUM_SIMS.toLocaleString()} simulations each)...`);
for (const k of points) {
	if (k >= playedIdx.length && k !== 0) break;
	if (existing.has(k) && !force) {
		console.log(`  ${snapshotLabel(k)}: already saved, skipped`);
		continue;
	}
	// Keep only the first k played results (in fixture order)
	const keep = new Set(playedIdx.slice(0, k));
	const fixtures = FIXTURES.map((f, i) => (keep.has(i) ? f : [f[0], f[1], null, null]));
	const tournament = new Tournament(TEAMS, fixtures);
	const results = tournament.runSimulations(NUM_SIMS);
	saveSnapshot(buildSnapshot(tournament, results));
	console.log(`  ${snapshotLabel(k)}: saved`);
}
console.log('\nDone. Run node tournament.js to add the current state and rebuild the report.\n');
