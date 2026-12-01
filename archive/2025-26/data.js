// ===================================
// TEAMS & FIXTURES DATA — 2025/26 SEASON (archived)
// ===================================


// Define your 16 teams here with their pot assignments
const TEAMS = [
	// POT 1 (Strongest)
	{ name: '12B', pot: 1, initialRating: 1600 },
	{ name: '12A', pot: 1, initialRating: 1600 },
	{ name: '11A', pot: 1, initialRating: 1600 },
	{ name: '12D', pot: 1, initialRating: 1600 },

	// POT 2
	{ name: '12E', pot: 2, initialRating: 1500 },
	{ name: '11G', pot: 2, initialRating: 1500 },
	{ name: '12G', pot: 2, initialRating: 1500 },
	{ name: '12V', pot: 2, initialRating: 1500 },

	// POT 3
	{ name: '10D', pot: 3, initialRating: 1400 },
	{ name: '10A', pot: 3, initialRating: 1400 },
	{ name: '11B', pot: 3, initialRating: 1400 },
	{ name: '11V', pot: 3, initialRating: 1400 },

	// POT 4 (Weakest)
	{ name: '10B', pot: 4, initialRating: 1300 },
	{ name: '9AVD', pot: 4, initialRating: 1300 },
	{ name: '9BGE', pot: 4, initialRating: 1300 },
	{ name: '8ALL', pot: 4, initialRating: 1300 },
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
	['12A', '11G', 0, 1],
	['12V', '12G', 2, 7],
	['11A', '12D', 1, 4],
	['12B', '12E', 6, 2],
	['11V', '8ALL', 3, 8],
	['11B', '10B', 1, 3],
	['10A', '9AVD', 17, 0],
	['10D', '9BGE', 8, 5],

	// Week 4
	['10B', '9BGE', 9, 3],
	['10D', '10A', 5, 4],
	['11V', '11B', 2, 1],
	['9AVD', '8ALL', 0, 8],
	['12G', '12D', 6, 9],
	['12B', '12V', 12, 3],
	['11G', '12E', 3, 0],
	['12A', '11A', 4, 4],

	// Later matches (outside the original schedule)
	['12E', '11A', 3, 8],
	['10A', '10D', 6, 5],
];

module.exports = { TEAMS, FIXTURES };
