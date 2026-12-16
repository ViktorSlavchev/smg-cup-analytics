// ===================================
// TOURNAMENT SIMULATION SYSTEM
// League phase + playoffs + knockout (settings in config.js)
// ===================================

const fs = require('fs');
const CONFIG = require('./config');
const { TEAMS, FIXTURES } = require('./data');
const { Tournament } = require('./simulation');
const { generateHTMLReport } = require('./exportHTML');
const { generateCards } = require('./exportCards');
const { validateOrExit } = require('./validateData');
const { buildSnapshot, saveSnapshot, loadHistory } = require('./history');
const {
	displayCupOdds,
	displayPlayedMatches,
	displayCurrentStandings,
	displayScheduleDifficulty,
	displaySimulationResults,
	analyzeBestScenarios,
} = require('./exportText');

// =========================
// MAIN EXECUTION
// =========================
// What runs is controlled by the toggles at the top of config.js

async function main() {
	console.log('\n' + '█'.repeat(100));
	console.log('█' + ' '.repeat(98) + '█');
	console.log('█' + ' '.repeat(30) + 'TOURNAMENT SIMULATION SYSTEM' + ' '.repeat(40) + '█');
	console.log('█' + ' '.repeat(98) + '█');
	console.log('█'.repeat(100));

	// Stop early with a clear message if data.js has mistakes
	validateOrExit(TEAMS, FIXTURES);

	// Create tournament (replays played matches and updates ratings)
	const tournament = new Tournament(TEAMS, FIXTURES);

	if (CONFIG.SHOW_PLAYED_MATCHES) displayPlayedMatches(tournament);
	if (CONFIG.SHOW_STANDINGS) displayCurrentStandings(tournament);
	if (CONFIG.SHOW_SCHEDULE_DIFFICULTY) displayScheduleDifficulty(tournament);

	if (!CONFIG.RUN_SIMULATIONS) {
		if (CONFIG.GENERATE_HTML) console.log('\n⚠️  HTML report skipped: it needs RUN_SIMULATIONS = true.');
		console.log('\n✅ Done (simulations off).\n');
		return;
	}

	const results = tournament.runSimulations(CONFIG.NUM_SIMULATIONS);
	if (CONFIG.SHOW_SIMULATION_RESULTS) displaySimulationResults(tournament, results);
	if (CONFIG.SHOW_SIMULATION_RESULTS) displayCupOdds(tournament, results);

	// Odds history (one entry per number of matches played)
	const history = CONFIG.SAVE_HISTORY ? saveSnapshot(buildSnapshot(tournament, results)) : loadHistory();
	if (CONFIG.SAVE_HISTORY) console.log(`\n🗂️  Odds saved to history.json (${history.length} snapshot(s))`);

	// Best scenarios for all teams, computed once (shared by console output and HTML)
	const allTeamScenarios = CONFIG.RUN_SCENARIOS ? tournament.generateScenariosAllTeams() : {};

	if (CONFIG.RUN_SCENARIOS && CONFIG.FAVORITE_TEAM) {
		analyzeBestScenarios(tournament, CONFIG.FAVORITE_TEAM, CONFIG.NUM_SCENARIOS_TO_SHOW, results, allTeamScenarios);
	}

	if (CONFIG.GENERATE_HTML) {
		console.log('\n' + '='.repeat(100));
		console.log('📄 Generating HTML report...');
		const html = generateHTMLReport(tournament, results, allTeamScenarios, history);
		const outputPath = __dirname + '/tournament-results.html';
		fs.writeFileSync(outputPath, html);
		console.log(`✅ HTML report saved to: ${outputPath}`);
		console.log('='.repeat(100));
	}

	if (CONFIG.GENERATE_CARDS) await generateCards(tournament, results);

	console.log('\n✅ Simulation complete!\n');
}

// Run the simulation
main();
