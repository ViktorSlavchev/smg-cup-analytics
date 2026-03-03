// ===================================
// TEAMS & FIXTURES DATA
// ===================================

const CONFIG = require('./config');

// Define your 16 teams here with their pot assignments
const TEAMS = [
	// POT 1 (Strongest)
	{ name: '12B', pot: 1, initialRating: CONFIG.POT_1_RATING },
	{ name: '12A', pot: 1, initialRating: CONFIG.POT_1_RATING },
	{ name: '11A', pot: 1, initialRating: CONFIG.POT_1_RATING },
	{ name: '12D', pot: 1, initialRating: CONFIG.POT_1_RATING },

	// POT 2
	{ name: '12E', pot: 2, initialRating: CONFIG.POT_2_RATING },
	{ name: '11G', pot: 2, initialRating: CONFIG.POT_2_RATING },
	{ name: '12G', pot: 2, initialRating: CONFIG.POT_2_RATING },
	{ name: '12V', pot: 2, initialRating: CONFIG.POT_2_RATING },

	// POT 3
	{ name: '10D', pot: 3, initialRating: CONFIG.POT_3_RATING },
	{ name: '10A', pot: 3, initialRating: CONFIG.POT_3_RATING },
	{ name: '11B', pot: 3, initialRating: CONFIG.POT_3_RATING },
	{ name: '11V', pot: 3, initialRating: CONFIG.POT_3_RATING },

	// POT 4 (Weakest)
	{ name: '10B', pot: 4, initialRating: CONFIG.POT_4_RATING },
	{ name: '9AVD', pot: 4, initialRating: CONFIG.POT_4_RATING },
	{ name: '9BGE', pot: 4, initialRating: CONFIG.POT_4_RATING },
	{ name: '8ALL', pot: 4, initialRating: CONFIG.POT_4_RATING },
];

// Define all matches to be played
// Format: [homeTeam, awayTeam, homeGoals, awayGoals]
// Leave goals as null for matches not yet played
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
	['10A', '9AVD', 17, 0],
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

module.exports = { TEAMS, FIXTURES };
