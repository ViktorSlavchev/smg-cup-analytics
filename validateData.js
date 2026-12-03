// ===================================
// DATA VALIDATION
// Checks data.js for typos and mistakes before anything runs.
// Errors stop the run; warnings are printed and the run continues.
// ===================================

const fs = require('fs');
const path = require('path');
const CONFIG = require('./config');

// Line number in data.js of each fixture, so messages can point to it
function fixtureLineNumbers(dataPath, count) {
	try {
		const lines = fs.readFileSync(dataPath, 'utf8').split(/\r?\n/);
		const start = lines.findIndex((l) => l.includes('const FIXTURES'));
		if (start < 0) return null;
		const nums = [];
		for (let i = start + 1; i < lines.length; i++) {
			if (/^\s*\[/.test(lines[i])) nums.push(i + 1);
			if (/^\s*\];/.test(lines[i])) break;
		}
		return nums.length === count ? nums : null;
	} catch {
		return null;
	}
}

const normalize = (name) => String(name).replace(/\s+/g, '').toLowerCase();

function validateData(teams, fixtures, dataPath = path.join(__dirname, 'data.js')) {
	const errors = [];
	const warnings = [];

	// ----- Teams -----
	const names = new Set();
	teams.forEach((t, i) => {
		const label = t && t.name ? `Team '${t.name}'` : `Team #${i + 1}`;
		if (!t || typeof t.name !== 'string' || !t.name.trim()) errors.push(`${label}: missing name`);
		else if (names.has(t.name)) errors.push(`${label}: listed twice`);
		else names.add(t.name);
		if (!Number.isInteger(t.pot) || t.pot < 1 || t.pot > CONFIG.NUM_POTS) errors.push(`${label}: pot must be 1-${CONFIG.NUM_POTS} (got ${t.pot})`);
		if (typeof t.initialRating !== 'number' || !Number.isFinite(t.initialRating)) errors.push(`${label}: initialRating is not a number`);
	});
	if (teams.length !== CONFIG.NUM_TEAMS) errors.push(`${teams.length} teams in data.js but NUM_TEAMS is ${CONFIG.NUM_TEAMS} in config.js`);
	for (let p = 1; p <= CONFIG.NUM_POTS; p++) {
		const n = teams.filter((t) => t.pot === p).length;
		const expected = CONFIG.NUM_TEAMS / CONFIG.NUM_POTS;
		if (Number.isInteger(expected) && n !== expected) warnings.push(`Pot ${p} has ${n} teams (expected ${expected})`);
	}

	// Suggest the intended name for a typo like '8 ALL' → '8ALL'
	const byNormalized = {};
	names.forEach((n) => (byNormalized[normalize(n)] = n));
	const unknown = (name) => {
		const guess = byNormalized[normalize(name)];
		return `unknown team '${name}'` + (guess ? ` (did you mean '${guess}'?)` : '');
	};

	// ----- Fixtures -----
	const lineNums = fixtureLineNumbers(dataPath, fixtures.length);
	const where = (i) => (lineNums ? `data.js:${lineNums[i]}` : `Fixture #${i + 1}`);
	const perRound = Math.floor(CONFIG.NUM_TEAMS / 2);
	const scheduled = (CONFIG.NUM_TEAMS * CONFIG.MATCHES_PER_TEAM) / 2;
	const isScore = (g) => Number.isInteger(g) && g >= 0;
	const pairsSeen = {};
	const roundTeams = {};
	const matchCount = {};

	fixtures.forEach((f, i) => {
		if (!Array.isArray(f) || f.length !== 4) {
			errors.push(`${where(i)}: should be ['Home', 'Away', homeGoals, awayGoals]`);
			return;
		}
		const [home, away, hg, ag] = f;
		const desc = `${where(i)} (${home} vs ${away})`;

		if (!names.has(home)) errors.push(`${desc}: ${unknown(home)}`);
		if (!names.has(away)) errors.push(`${desc}: ${unknown(away)}`);
		if (home === away) errors.push(`${desc}: a team cannot play itself`);

		if ((hg === null) !== (ag === null)) errors.push(`${desc}: only one score filled in (${hg}, ${ag})`);
		else if (hg !== null && (!isScore(hg) || !isScore(ag))) errors.push(`${desc}: scores must be whole numbers 0 or more (got ${hg}, ${ag})`);

		const pair = [home, away].sort().join(' vs ');
		if (pairsSeen[pair] !== undefined) warnings.push(`${desc}: these teams already meet at ${where(pairsSeen[pair])}`);
		else pairsSeen[pair] = i;

		matchCount[home] = (matchCount[home] || 0) + 1;
		matchCount[away] = (matchCount[away] || 0) + 1;

		if (i < scheduled) {
			const round = Math.floor(i / perRound) + 1;
			roundTeams[round] = roundTeams[round] || {};
			[...new Set([home, away])].forEach((t) => {
				if (roundTeams[round][t] !== undefined) errors.push(`${desc}: ${t} already plays in round ${round} at ${where(roundTeams[round][t])}`);
				else roundTeams[round][t] = i;
			});
		}
	});

	if (fixtures.length > scheduled) warnings.push(`${fixtures.length - scheduled} match(es) beyond the ${scheduled} scheduled group-stage matches`);
	if (fixtures.length > 0 && fixtures.length < scheduled) warnings.push(`Only ${fixtures.length} of ${scheduled} group-stage matches are listed`);
	if (fixtures.length >= scheduled) {
		names.forEach((n) => {
			if ((matchCount[n] || 0) !== CONFIG.MATCHES_PER_TEAM) warnings.push(`${n} plays ${matchCount[n] || 0} matches (expected ${CONFIG.MATCHES_PER_TEAM})`);
		});
	}

	return { errors, warnings };
}

// Print problems; stop the program if there are errors
function validateOrExit(teams, fixtures) {
	const { errors, warnings } = validateData(teams, fixtures);
	if (warnings.length) {
		console.log('\n⚠️  Data warnings:');
		warnings.forEach((w) => console.log('   - ' + w));
	}
	if (errors.length) {
		console.log(`\n❌ Found ${errors.length} problem(s) in data.js. Fix them and run again:`);
		errors.forEach((e) => console.log('   - ' + e));
		console.log('');
		process.exit(1);
	}
}

module.exports = { validateData, validateOrExit };
