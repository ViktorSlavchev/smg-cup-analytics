// ===================================
// TOURNAMENT SIMULATION SYSTEM
// 16 teams, 4 pots, group stage format
// ===================================

const fs = require('fs');
const CONFIG = require('./config');
const { TEAMS, FIXTURES } = require('./data');
const { Tournament } = require('./simulation');
const { generateHTMLReport } = require('./exportHTML');
const { displayPlayedMatches, displayCurrentStandings, displaySimulationResults, analyzeBestScenarios } = require('./exportText');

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
	displayPlayedMatches(tournament);

	// Display current standings
	displayCurrentStandings(tournament);

	// Run simulations
	const results = tournament.runSimulations(CONFIG.NUM_SIMULATIONS);

	// Display results
	displaySimulationResults(tournament, results);

	// Compute best scenarios for all teams once (shared by console output and HTML)
	const allTeamScenarios = tournament.generateScenariosAllTeams();

	// Analyze best scenarios for favorite team
	if (CONFIG.FAVORITE_TEAM && CONFIG.FAVORITE_TEAM !== '') {
		analyzeBestScenarios(tournament, CONFIG.FAVORITE_TEAM, CONFIG.NUM_SCENARIOS_TO_SHOW, results, allTeamScenarios);
	}

	// Generate HTML report
	console.log('\n' + '='.repeat(100));
	console.log('📄 Generating HTML report...');
	const html = generateHTMLReport(tournament, results, allTeamScenarios);
	const outputPath = __dirname + '/tournament-results.html';
	fs.writeFileSync(outputPath, html);
	console.log(`✅ HTML report saved to: ${outputPath}`);
	console.log('='.repeat(100));

	console.log('\n✅ Simulation complete!\n');
}

// Run the simulation
main();
