// ===================================
// TEAMS & FIXTURES DATA — 2026/27 SEASON
// ===================================
//
// Starting ratings are carried over from the 2025/26 season
// (see archive/2025-26/). Every class moved up one grade.
//
//   Returning class   → last year's final rating, pulled 25% back toward 1450
//                       (rating - 0.25 * (rating - 1450))
//   Second team (II)  → halfway between the parent team's new rating and NEW_TEAM_RATING
//   Split from 8ALL   → halfway between 8ALL's pulled-back rating and NEW_TEAM_RATING
//   New team          → NEW_TEAM_RATING (1250)
//
// guessedRating: true → no direct history (new, second or split team), so the
// simulation allows more uncertainty around its rating (see config.js).
//
// Pot nudge: teams whose official pot differs from where their rating would put them
// are moved 25% of the way toward that pot's average rating
// (pot averages by rating: 1492.6 / 1340.3 / 1245.8).
//
// Pots are derived from the draw structure (the only assignment that fits):
//   Round 1: pot 1 vs pot 3, pot 2 vs pot 2
//   Round 2: pot 1 vs pot 2, pot 3 vs pot 3
//   Round 3: pot 1 vs pot 1, pot 2 vs pot 3
//   Round 4: mixed

const CONFIG = require("./config");

const TEAMS = [
	// POT 1
	{ name: "12G", pot: 1, initialRating: 1595.1 }, // was 11G (1643.5)
	{ name: "12A", pot: 1, initialRating: 1583.2 }, // was 11A (1627.6)
	{ name: "11B", pot: 1, initialRating: 1456.1 }, // was 10B (1458.1)
	{ name: "11A", pot: 1, initialRating: 1451.5 }, // was 10A (1452.0)
	{ name: "9AGD", pot: 1, initialRating: 1391.0, guessedRating: true }, // split from 8ALL (1469.2); nudged from 1357.2 toward pot 1
	{ name: "12V", pot: 1, initialRating: 1378.7 }, // was 11V (1304.2); nudged from 1340.7 toward pot 1

	// POT 2
	{ name: "11D", pot: 2, initialRating: 1420.3 }, // was 10D (1446.0); nudged from 1447.0 toward pot 2
	{ name: "12G II", pot: 2, initialRating: 1402.0, guessedRating: true }, // 2nd team of 12G; nudged from 1422.6 toward pot 2
	{ name: "12B", pot: 2, initialRating: 1280.7 }, // was 11B (1224.2)
	{ name: "12DE", pot: 2, initialRating: 1272.6, guessedRating: true }, // new; nudged from 1250 toward pot 2
	{ name: "11V", pot: 2, initialRating: 1400, guessedRating: true }, // new; raised from 1272.6 after watching them play (was 1250, nudged toward pot 2)
	{ name: "8ALL", pot: 2, initialRating: 1272.6, guessedRating: true }, // new (this year's 8th grade); nudged from 1250 toward pot 2

	// POT 3
	{ name: "9V", pot: 3, initialRating: 1329.3, guessedRating: true }, // split from 8ALL (1469.2); nudged from 1357.2 toward pot 3
	{ name: "9D", pot: 3, initialRating: 1329.3, guessedRating: true }, // split from 8ALL (1469.2); nudged from 1357.2 toward pot 3
	{ name: "11D II", pot: 3, initialRating: 1322.8, guessedRating: true }, // 2nd team of 11D; nudged from 1348.5 toward pot 3
	{ name: "10B", pot: 3, initialRating: 1251.1, guessedRating: true }, // split from 9BGE (1184.8)
	{ name: "10GE", pot: 3, initialRating: 1251.1, guessedRating: true }, // split from 9BGE (1184.8)
	{ name: "10AV", pot: 3, initialRating: 1222.5 }, // was 9AVD (1146.6)
];

// All group-stage matches, in round order (9 matches per round, 4 rounds).
// Format: [homeTeam, awayTeam, homeGoals, awayGoals]
// Leave goals as null for matches not yet played.
const FIXTURES = [
	// Round 1
	["11D", "12B", 7, 4],
	["12V", "10GE", null, null],
	["12DE", "12G II", null, null],
	["9AGD", "10B", null, null],
	["11V", "8ALL", 14, 7],
	["12A", "11D II", 6, 2],
	["11B", "9V", 8, 3],
	["11A", "10AV", 3, 6],
	["12G", "9D", 11, 5],

	// Round 2
	["12A", "12G II", null, null],
	["11B", "8ALL", null, null],
	["12G", "12B", null, null],
	["11A", "12DE", null, null],
	["10AV", "9D", null, null],
	["9V", "10B", null, null],
	["12V", "11V", null, null],
	["10GE", "11D II", null, null],
	["9AGD", "11D", null, null],

	// Round 3
	["12DE", "10AV", null, null],
	["11B", "11A", null, null],
	["12B", "10B", null, null],
	["11D", "11D II", null, null],
	["12G II", "10GE", null, null],
	["9AGD", "12V", null, null],
	["12G", "12A", null, null],
	["11V", "9D", null, null],
	["8ALL", "9V", null, null],

	// Round 4
	["9V", "9D", null, null],
	["12B", "10AV", null, null],
	["8ALL", "12A", null, null],
	["9AGD", "11A", null, null],
	["11B", "10B", null, null],
	["11D II", "12G II", null, null],
	["12DE", "12V", null, null],
	["12G", "11V", null, null],
	["10GE", "11D", null, null],
];

module.exports = { TEAMS, FIXTURES };
