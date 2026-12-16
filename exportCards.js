// ===================================
// SOCIAL CARDS
// Instagram-sized (1080×1350) infographics from the simulation results:
//   • season projection table
//   • team card (final position + final points), one per team
//   • chance by final points (top 4 and top 12)
// Each card is written as HTML, then saved as PNG with headless Edge/Chrome.
//
//   node exportCards.js                 → runs its own simulations (CARD_SIMULATIONS) and makes all cards
//   node exportCards.js --sims 50000    → quicker preview
//   node exportCards.js --theme paper   → one theme only (night | paper | clean)
//   node exportCards.js --no-png        → HTML only
// tournament.js also calls generateCards() when GENERATE_CARDS is on.
// ===================================

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const CONFIG = require('./config');
const { goalProbs } = require('./simulation');
const { loadHistory } = require('./history');

const W = 1080;
const H = 1350;
const OUT_DIR = path.join(__dirname, 'cards');
const ROUND_SIZE = Math.floor(CONFIG.NUM_TEAMS / 2);
const DIRECT = CONFIG.DIRECT_QUALIFICATION_POSITIONS; // 4
const KNOCKOUT = CONFIG.DIRECT_QUALIFICATION_POSITIONS + CONFIG.PLAYOFF_POSITIONS; // 12

// =========================
// THEMES
// =========================
// heat: [low, high] colours for probability cells; zones: top 4 / play-offs / out

const THEMES = {
	// Dark navy + yellow, taken from smgcup.com but without the textures
	night: {
		bg: '#060c19',
		surface: '#0e1729',
		line: '#1f2c47',
		ink: '#f5f7ff',
		muted: '#8fa3c2',
		title: '#f5f7ff',
		accent: '#fcd34d',
		heat: {
			blue: ['#13213a', '#3b82f6'],
			red: ['#24141f', '#e5484d'],
			gold: ['#231f14', '#fcd34d'],
		},
		zones: ['#3b82f6', '#2a4a7f', '#5b2433'],
		good: '#34c77b',
		bad: '#ef5b5b',
		series: ['#3b82f6', '#fcd34d', '#ef5b5b', '#34c77b', '#b38cf5', '#f59e42'],
		deco: 'stripe',
	},
	// Warm paper, navy ink: the closest to the FMD look
	paper: {
		bg: '#f4f1e8',
		surface: '#fbf9f3',
		line: '#ddd6c4',
		ink: '#14213d',
		muted: '#7a7566',
		title: '#0f1b3d',
		accent: '#e0a100',
		heat: {
			blue: ['#e4ecf8', '#1f56c3'],
			red: ['#f8e3df', '#cf3b3b'],
			gold: ['#f7edd0', '#e0a100'],
		},
		zones: ['#1f56c3', '#8fb0e6', '#e3a39b'],
		good: '#1d8a4e',
		bad: '#c2362f',
		series: ['#1f56c3', '#e0a100', '#cf3b3b', '#1d8a4e', '#7b3fb8', '#e07a1f'],
		deco: 'pitch',
	},
	// White body under a navy header band, yellow details
	clean: {
		bg: '#ffffff',
		surface: '#f3f5f9',
		line: '#e2e6ee',
		ink: '#0b1220',
		muted: '#6b7689',
		title: '#0b1220',
		accent: '#f5b700',
		heat: {
			blue: ['#eef3ff', '#1d4ed8'],
			red: ['#fff0ef', '#dc2626'],
			gold: ['#fff6d6', '#f5b700'],
		},
		zones: ['#1d4ed8', '#93b4f5', '#f1a3a3'],
		good: '#16a34a',
		bad: '#dc2626',
		series: ['#1d4ed8', '#f5b700', '#dc2626', '#16a34a', '#7c3aed', '#ea7a12'],
		deco: 'band',
		band: '#0b1530',
	},
};

// =========================
// SMALL HELPERS
// =========================

function hexToRgb(hex) {
	const n = parseInt(hex.slice(1), 16);
	return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mix(a, b, t) {
	const ca = hexToRgb(a);
	const cb = hexToRgb(b);
	const c = ca.map((v, i) => Math.round(v + (cb[i] - v) * t));
	return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
}

function luminance(hex) {
	const [r, g, b] = hexToRgb(hex).map((v) => {
		v /= 255;
		return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// Text colour that reads on a given cell colour
function textOn(bg) {
	return luminance(bg) > 0.33 ? '#0b1220' : '#ffffff';
}

// Percentages the way FMD prints them: blank for 0, "<0.1", ">99.9", one decimal otherwise
function fmtPct(p) {
	if (p <= 0) return '';
	if (p < 0.1) return '<0.1';
	if (p >= 100) return '100';
	if (p > 99.9) return '>99.9';
	return p.toFixed(1);
}

function ordinal(n) {
	const s = ['th', 'st', 'nd', 'rd'];
	const v = n % 100;
	return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

function esc(s) {
	return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}

function heatCell(theme, ramp, p) {
	if (p <= 0) return '<td class="heat"></td>';
	const [lo, hi] = theme.heat[ramp];
	const bg = mix(lo, hi, Math.min(1, p / 100));
	return `<td class="heat"><div style="background:${bg};color:${textOn(bg)}">${fmtPct(p)}</div></td>`;
}

function zoneIndex(pos) {
	// pos is 1-based
	if (pos <= DIRECT) return 0;
	if (pos <= KNOCKOUT) return 1;
	return 2;
}

// "After round 2" / "Round 3 · 4 of 9 played"
function stageLabel(tournament) {
	const played = tournament.fixtures.filter((f) => f[2] !== null && f[3] !== null).length;
	const total = tournament.fixtures.length;
	if (played === 0) return 'Before the season';
	if (played === total) return 'Final table';
	if (played % ROUND_SIZE === 0) return `After round ${played / ROUND_SIZE}`;
	return `Round ${Math.floor(played / ROUND_SIZE) + 1} · ${played % ROUND_SIZE} of ${ROUND_SIZE} played`;
}

function dateLabel(d = new Date()) {
	return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

// =========================
// PAGE TEMPLATE
// =========================

const FONT_LINK =
	'<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>' +
	'<link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:ital,wght@1,700;1,800&family=DM+Sans:opsz,wght@9..40,400;9..40,600;9..40,700&display=block" rel="stylesheet">';

function baseCSS(t) {
	return `
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:${W}px;height:${H}px;overflow:hidden}
body{background:${t.bg};color:${t.ink};font-family:'DM Sans',Arial,sans-serif;font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased}
.card{position:relative;width:${W}px;height:${H}px;padding:54px 60px 40px;display:flex;flex-direction:column;overflow:hidden}
.disp{font-family:'Barlow Condensed','Arial Narrow',sans-serif;font-weight:800;font-style:italic;text-transform:uppercase}
.head{position:relative;z-index:1;display:flex;justify-content:space-between;align-items:flex-start;gap:24px}
.kicker{font-size:19px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:${t.muted}}
.title{font-size:96px;line-height:.9;color:${t.title};margin-top:10px}
.title .hl{color:${t.accent}}
.brand{text-align:right;line-height:1;white-space:nowrap}
.brand .disp{font-size:38px;color:${t.title}}
.brand small{display:block;margin-top:6px;font-size:13px;font-weight:700;letter-spacing:.18em;color:${t.accent}}
.sub{position:relative;z-index:1;margin-top:14px;font-size:24px;color:${t.muted}}
.sub b{color:${t.ink};font-weight:700}
.body{position:relative;z-index:1;flex:1;margin-top:26px;display:flex;flex-direction:column;min-height:0}
.foot{position:relative;z-index:1;display:flex;justify-content:space-between;align-items:flex-end;padding-top:14px;border-top:1px solid ${t.line};font-size:17px;color:${t.muted}}
.foot .handle{font-size:30px;color:${t.title}}
.note{font-size:15px;line-height:1.4;color:${t.muted};margin-top:auto;padding:12px 0 14px}
/* tables */
table{width:100%;border-collapse:collapse}
th{font-size:15px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:${t.muted};text-align:center;padding:0 3px 10px;white-space:nowrap}
th.l{text-align:left}
td{height:54px;padding:0 3px;text-align:center;font-size:22px}
tr.cut td{border-top:2px dashed ${t.line}}
td.rank{width:46px}
.dot{display:inline-flex;width:32px;height:32px;border-radius:50%;align-items:center;justify-content:center;font-size:16px;font-weight:700}
td.team{text-align:left;font-size:25px;font-weight:700;padding-left:10px;white-space:nowrap}
td.num{color:${t.ink};font-weight:600}
td.dim{color:${t.muted}}
td.heat div{height:40px;border-radius:8px;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:21px}
/* bar charts */
.section{display:flex;justify-content:space-between;align-items:baseline;margin:6px 0 10px}
.section h3{font-size:20px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:${t.muted}}
.legend{display:flex;gap:18px;font-size:16px;color:${t.muted}}
.legend i{display:inline-block;width:14px;height:14px;border-radius:4px;margin-right:6px;vertical-align:-2px}
.bars{display:flex;align-items:flex-end;gap:7px;border-bottom:2px solid ${t.line}}
.bar{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%}
.bar span{font-size:17px;font-weight:700;margin-bottom:6px;white-space:nowrap}
.bar div{width:100%;border-radius:7px 7px 0 0}
.ticks{display:flex;gap:7px;margin-top:8px}
.ticks div{flex:1;text-align:center;font-size:19px;font-weight:700;color:${t.ink}}
.ticks small{display:block;font-size:13px;font-weight:600;color:${t.muted}}
/* stat tiles */
.tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-bottom:30px}
.tile{background:${t.surface};border:1px solid ${t.line};border-radius:16px;padding:18px 22px}
.tile label{display:block;font-size:15px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:${t.muted}}
.tile .disp{font-size:76px;line-height:1;margin-top:6px;color:${t.title}}
.tile .disp small{font-size:40px}
.tile.hl .disp{color:${t.accent}}
/* compact: two-line title + 18 rows */
.compact .title{font-size:80px}
.compact td{height:44px}
.compact td.heat div{height:36px;font-size:20px}
.compact td.team{font-size:23px}
/* shared bits for the newer cards */
.pill{display:inline-block;padding:3px 12px;border-radius:8px;background:${t.surface};border:1px solid ${t.line};font-weight:700}
.pos{color:${t.good}}.neg{color:${t.bad}}
.box{background:${t.surface};border:1px solid ${t.line};border-radius:16px}
td.best div{outline:3px solid ${t.good};outline-offset:-3px;border-radius:8px}
td.delta div{height:42px;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:22px}
.mhead td{height:30px;font-size:15px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:${t.muted};text-align:left;padding-top:10px}
.track{position:relative;height:8px;border-radius:4px;background:${t.line};margin:0 10px}
.track .seg{position:absolute;top:0;height:8px;border-radius:4px}
.track .dot2{position:absolute;top:-7px;width:22px;height:22px;margin-left:-11px;border-radius:50%;border:3px solid ${t.bg}}
.grid-cell{width:100%;height:34px;border-radius:5px}
.tilegrid{display:grid;gap:16px}
.tile2{background:${t.surface};border:1px solid ${t.line};border-radius:16px;padding:20px 22px;display:flex;flex-direction:column;gap:10px}
.tile2 .vs{font-size:34px;line-height:1.05;color:${t.title}}
.tile2 .vs small{font-size:22px;color:${t.muted};margin:0 6px}
.tile2 .big{font-size:56px;line-height:1;color:${t.title}}
.meter{height:8px;border-radius:4px;background:${t.line};overflow:hidden}
.meter div{height:100%;background:${t.zones[0]}}
.wol td{height:37px}
.wol .mhead td{height:26px;padding-top:6px;font-size:14px}
${decoCSS(t)}
`;
}

// One decoration per theme, kept faint so the numbers stay the focus
function decoCSS(t) {
	if (t.deco === 'stripe') {
		return `.deco{position:absolute;top:-120px;right:-160px;width:620px;height:300px;transform:rotate(-14deg);z-index:0;
background:linear-gradient(90deg,transparent 0,rgba(59,130,246,.22) 35%,rgba(59,130,246,.05) 100%)}`;
	}
	if (t.deco === 'band') {
		return `.top{background:${t.band};margin:-54px -60px 0;padding:54px 60px 30px;border-bottom:8px solid ${t.accent}}
.top .kicker{color:#9fb0cc}.top .title,.top .brand .disp{color:#fff}.top .title .hl{color:${t.accent}}
.top .sub{color:#c9d3e4}.top .sub b{color:#fff}`;
	}
	// pitch: faint centre circle and halfway line
	return `.deco{position:absolute;inset:26px;border:2px solid ${t.line};border-radius:4px;z-index:0;opacity:.6}
.deco:before{content:'';position:absolute;left:0;right:0;top:50%;border-top:2px solid ${t.line}}
.deco:after{content:'';position:absolute;left:50%;top:50%;width:240px;height:240px;margin:-120px 0 0 -120px;border:2px solid ${t.line};border-radius:50%}`;
}

function page(theme, { kicker, title, sub, body, note, numSims, cardClass = '', footRight }) {
	const brand = CONFIG.CARD_BRAND || 'SMG Cup';
	const tagline = CONFIG.CARD_TAGLINE || 'Odds & projections';
	const handle = CONFIG.CARD_HANDLE || '@smgcup.odds';
	return `<!DOCTYPE html><html><head><meta charset="utf-8">${FONT_LINK}<style>${baseCSS(theme)}</style></head>
<body><div class="card ${cardClass}"><div class="deco"></div>
<div class="top"><div class="head"><div><div class="kicker">${kicker}</div><div class="title disp">${title}</div></div>
<div class="brand"><div class="disp">${esc(brand)}</div><small>${esc(tagline.toUpperCase())}</small></div></div>
${sub ? `<div class="sub">${sub}</div>` : ''}</div>
<div class="body">${body}${note ? `<div class="note">${note}</div>` : ''}</div>
<div class="foot"><div class="handle disp">${esc(handle)}</div><div>${footRight || `${numSims.toLocaleString('en-GB')} simulated seasons`} · ${dateLabel()}</div></div>
</div></body></html>`;
}

// =========================
// CARD 1: SEASON PROJECTION TABLE
// =========================

function projectionTableCard(theme, tournament, results) {
	const n = results.numSims;
	const standings = tournament.getStandings();
	const ko = results.knockoutCounts;

	const rows = standings
		.map((team, i) => {
			const pos = i + 1;
			const direct = (results.qualificationCounts[team.name] / n) * 100;
			const top12 = ((results.qualificationCounts[team.name] + results.playoffCounts[team.name]) / n) * 100;
			const out = (results.eliminationCounts[team.name] / n) * 100;
			const cup = ko ? (ko[team.name].win / n) * 100 : 0;
			const z = theme.zones[zoneIndex(pos)];
			const gd = team.goalsFor - team.goalsAgainst;
			const cut = pos === DIRECT + 1 || pos === KNOCKOUT + 1 ? ' class="cut"' : '';
			return `<tr${cut}><td class="rank"><span class="dot" style="background:${z};color:${textOn(z)}">${pos}</span></td>
<td class="team">${esc(team.name)}</td><td class="dim">${team.played}</td><td class="dim">${gd > 0 ? '+' : ''}${gd}</td><td class="num"><b>${team.points}</b></td>
${heatCell(theme, 'blue', direct)}${heatCell(theme, 'blue', top12)}${heatCell(theme, 'red', out)}${ko ? heatCell(theme, 'gold', cup) : ''}</tr>`;
		})
		.join('');

	const body = `<table>
<colgroup><col style="width:52px"><col><col style="width:48px"><col style="width:62px"><col style="width:62px"><col style="width:128px"><col style="width:128px"><col style="width:128px">${ko ? '<col style="width:128px">' : ''}</colgroup>
<thead><tr><th>#</th><th class="l" style="padding-left:10px">Team</th><th>P</th><th>GD</th><th>Pts</th><th>Top ${DIRECT}</th><th>Top ${KNOCKOUT}</th><th>Out</th>${ko ? '<th>Win cup</th>' : ''}</tr></thead>
<tbody>${rows}</tbody></table>`;

	return page(theme, {
		kicker: `SMG Cup 2026/27 · ${stageLabel(tournament)}`,
		title: 'Season <span class="hl">projection</span>',
		body,
		note: `Chance in % · Top ${DIRECT}: straight to the quarter-finals · Top ${KNOCKOUT}: into the knockout (incl. play-offs) · Out: ${KNOCKOUT + 1}th–${CONFIG.NUM_TEAMS}th`,
		numSims: results.numSims,
	});
}

// =========================
// CARD 2: TEAM CARD (FINAL POSITION + FINAL POINTS)
// =========================

function barsHTML(items, height, maxP) {
	// items: { p, color, label, tick, small }
	const bars = items
		.map((it) => {
			const h = maxP > 0 ? Math.max(it.p > 0 ? 3 : 0, Math.round((it.p / maxP) * (height - 34))) : 0;
			return `<div class="bar"><span>${it.label}</span><div style="height:${h}px;background:${it.color};${it.style || ''}"></div></div>`;
		})
		.join('');
	const ticks = items.map((it) => `<div>${it.tick}${it.small ? `<small>${it.small}</small>` : ''}</div>`).join('');
	return `<div class="bars" style="height:${height}px">${bars}</div><div class="ticks">${ticks}</div>`;
}

function teamCard(theme, tournament, results, teamName) {
	const n = results.numSims;
	const standings = tournament.getStandings();
	const pos = standings.findIndex((t) => t.name === teamName) + 1;
	const team = standings[pos - 1];
	const gd = team.goalsFor - team.goalsAgainst;

	const direct = (results.qualificationCounts[teamName] / n) * 100;
	const top12 = ((results.qualificationCounts[teamName] + results.playoffCounts[teamName]) / n) * 100;
	const ko = results.knockoutCounts;
	const cup = ko ? (ko[teamName].win / n) * 100 : null;

	// Final position
	const posP = results.positionCounts[teamName].map((c) => (c / n) * 100);
	const posMax = Math.max(...posP);
	const posItems = posP.map((p, i) => ({
		p,
		color: theme.zones[zoneIndex(i + 1)],
		label: p >= 0.05 ? fmtPct(p) : '',
		tick: i + 1,
	}));

	// Final points (only totals that happened in at least 0.05% of runs)
	const ptsP = results.pointsCounts[teamName].map((c) => (c / n) * 100);
	const shown = [];
	ptsP.forEach((p, pts) => {
		if (p >= 0.05) shown.push(pts);
	});
	const ptsMax = Math.max(...shown.map((pts) => ptsP[pts]));
	const ptsItems = shown.map((pts) => ({
		p: ptsP[pts],
		color: theme.accent,
		style: ptsP[pts] === ptsMax ? '' : 'opacity:.55',
		label: fmtPct(ptsP[pts]),
		tick: pts,
		small: 'pts',
	}));

	const pct = (p) => {
		const s = fmtPct(p) || '0';
		return `${s}<small>%</small>`;
	};

	const body = `<div class="tiles">
<div class="tile"><label>Top ${DIRECT}</label><div class="disp">${pct(direct)}</div></div>
<div class="tile"><label>Into knockout</label><div class="disp">${pct(top12)}</div></div>
<div class="tile hl"><label>Win the cup</label><div class="disp">${cup === null ? '–' : pct(cup)}</div></div>
</div>
<div class="section"><h3>Final position</h3><div class="legend"><span><i style="background:${theme.zones[0]}"></i>Top ${DIRECT}</span><span><i style="background:${theme.zones[1]}"></i>Play-offs</span><span><i style="background:${theme.zones[2]}"></i>Out</span></div></div>
${barsHTML(posItems, 300, posMax)}
<div class="section" style="margin-top:34px"><h3>Final points</h3></div>
${barsHTML(ptsItems, 270, ptsMax)}`;

	return page(theme, {
		kicker: `SMG Cup 2026/27 · ${stageLabel(tournament)}`,
		title: `<span class="hl">${esc(teamName)}</span>`,
		sub: `Now <b>${ordinal(pos)}</b> · <b>${team.points} pts</b> from ${team.played} ${team.played === 1 ? 'match' : 'matches'} · GD <b>${gd > 0 ? '+' : ''}${gd}</b>`,
		body,
		numSims: results.numSims,
	});
}

// =========================
// CARD 3: CHANCE BY FINAL POINTS
// =========================
// Each cell: of the simulated seasons in which the team finished on that many points,
// the share that ended in the target zone (top 4, or top 12).

function pointsChanceCard(theme, tournament, results, target) {
	const n = results.numSims;
	const standings = tournament.getStandings();
	const tpo = results.teamPointsOutcome;
	const minRuns = Math.max(20, Math.round(n * 0.0002)); // fewer runs than this → "–"

	const share = (cell) => {
		const hit = target === 'direct' ? cell.direct : cell.direct + cell.playoff;
		return (hit / cell.total) * 100;
	};

	// Keep the point totals where the answer is still in doubt for at least one team
	let cols = [];
	for (let pts = 0; pts <= results.maxPoints; pts++) {
		const open = standings.some((t) => {
			const c = tpo[t.name][pts];
			if (c.total < minRuns) return false;
			const p = share(c);
			return p >= 0.5 && p <= 99.5;
		});
		if (open) cols.push(pts);
	}
	if (cols.length === 0) {
		for (let pts = 0; pts <= results.maxPoints; pts++) if (standings.some((t) => tpo[t.name][pts].total >= minRuns)) cols.push(pts);
	}
	cols = cols.slice(0, 9); // room for 9 columns at most

	const rows = standings
		.map((team, i) => {
			const pos = i + 1;
			const z = theme.zones[zoneIndex(pos)];
			const cut = pos === DIRECT + 1 || pos === KNOCKOUT + 1 ? ' class="cut"' : '';
			const cells = cols
				.map((pts) => {
					const c = tpo[team.name][pts];
					if (c.total === 0) return '<td class="heat"></td>';
					if (c.total < minRuns) return '<td class="dim">–</td>';
					const p = share(c);
					if (p === 0) return `<td class="dim" style="font-size:18px">0</td>`;
					return heatCell(theme, 'blue', p);
				})
				.join('');
			return `<tr${cut}><td class="rank"><span class="dot" style="background:${z};color:${textOn(z)}">${pos}</span></td><td class="team">${esc(team.name)}</td><td class="dim">${team.points}</td>${cells}</tr>`;
		})
		.join('');

	const colW = Math.min(112, Math.floor(640 / Math.max(cols.length, 1)));
	const body = `<table>
<colgroup><col style="width:52px"><col><col style="width:64px">${cols.map(() => `<col style="width:${colW}px">`).join('')}</colgroup>
<thead><tr><th>#</th><th class="l" style="padding-left:10px">Team</th><th>Now</th>${cols.map((p) => `<th>${p} pts</th>`).join('')}</tr></thead>
<tbody>${rows}</tbody></table>`;

	const what = target === 'direct' ? `the top ${DIRECT}` : `the top ${KNOCKOUT}`;
	return page(theme, {
		kicker: `SMG Cup 2026/27 · ${stageLabel(tournament)}`,
		title: `Top ${target === 'direct' ? DIRECT : KNOCKOUT} chance<br><span class="hl">by final points</span>`,
		body,
		note: `Each cell: of the simulated seasons in which the team finished on that many points, the share that ended in ${what} · blank = can't finish on that total · – = too rare to say · 0 = never enough. Only totals where some team is still in doubt are shown.`,
		numSims: results.numSims,
		cardClass: 'compact',
	});
}

// =========================
// SHARED HELPERS FOR THE MATCH-BASED CARDS
// =========================

const pctOf = (count, total) => (total > 0 ? (count / total) * 100 : 0);

function teamPct(results, name, target) {
	const n = results.numSims;
	if (target === 'direct') return pctOf(results.qualificationCounts[name], n);
	if (target === 'win') return results.knockoutCounts ? pctOf(results.knockoutCounts[name].win, n) : 0;
	return pctOf(results.qualificationCounts[name] + results.playoffCounts[name], n);
}

const TARGET_LABEL = { direct: `Top ${DIRECT}`, top12: `Top ${KNOCKOUT}`, win: 'Cup win' };

// Signed change in percentage points, e.g. "+5.4", "−2.9", "0.0"
function fmtDelta(d) {
	if (d === null || d === undefined) return '–';
	if (Math.abs(d) < 0.05) return '0.0';
	return (d > 0 ? '+' : '−') + Math.abs(d).toFixed(1);
}

// Exact score probabilities for one match, with the same draw rule as the simulation:
// only DRAW_FACTOR of draws stand, the rest become one-goal wins.
function scoreMatrix(tournament, ratingA, ratingB) {
	const { lambdaA, lambdaB } = tournament.ratingSystem.expectedGoals(ratingA, ratingB);
	const pa = goalProbs(lambdaA);
	const pb = goalProbs(lambdaB);
	const size = pa.length + 1;
	const M = Array.from({ length: size }, () => new Float64Array(size));
	for (let i = 0; i < pa.length; i++) for (let j = 0; j < pb.length; j++) M[i][j] = pa[i] * pb[j];
	const share = lambdaA / (lambdaA + lambdaB);
	for (let i = 0; i < pa.length; i++) {
		const moved = M[i][i] * (1 - CONFIG.DRAW_FACTOR);
		M[i][i] -= moved;
		M[i + 1][i] += moved * share;
		M[i][i + 1] += moved * (1 - share);
	}
	return { M, lambdaA, lambdaB };
}

function matchOdds(tournament, ratingA, ratingB) {
	const o = tournament.ratingSystem.outcomeProbabilities(ratingA, ratingB);
	return { home: (o.home + o.home_big) * 100, draw: o.draw * 100, away: (o.away + o.away_big) * 100, homeBig: o.home_big * 100, awayBig: o.away_big * 100 };
}

function wdlBar(theme, odds, homeName, awayName) {
	const seg = (p, bg, label) =>
		p >= 0.5 ? `<div style="flex:${p};background:${bg};color:${textOn(bg)};display:flex;align-items:center;justify-content:center;font-weight:700;font-size:24px;min-width:${p > 6 ? 0 : 60}px">${p >= 4 ? Math.round(p) + '%' : ''}</div>` : '';
	return `<div style="display:flex;height:58px;border-radius:12px;overflow:hidden;gap:3px">${seg(odds.home, theme.zones[0], homeName)}${seg(odds.draw, theme.muted, 'Draw')}${seg(odds.away, theme.heat.red[1], awayName)}</div>
<div style="display:flex;justify-content:space-between;margin-top:8px;font-size:18px;color:${theme.muted}"><span>${esc(homeName)} win ${odds.home.toFixed(1)}%</span><span>Draw ${odds.draw.toFixed(1)}%</span><span>${esc(awayName)} win ${odds.away.toFixed(1)}%</span></div>`;
}

function playedCount(tournament) {
	return tournament.fixtures.filter((f) => f[2] !== null && f[3] !== null).length;
}

function roundOfFixture(tournament, home, away) {
	const i = tournament.fixtures.findIndex((f) => f[0] === home && f[1] === away);
	return Math.floor(i / ROUND_SIZE) + 1;
}

// =========================
// CARD: WHO SHOULD <TEAM> ROOT FOR?
// =========================

function rootForCard(theme, tournament, results, teamName) {
	const rc = results.roundConditional;
	if (!rc || rc.fixtures.length === 0) return null;
	const directNow = teamPct(results, teamName, 'direct');
	const top12Now = teamPct(results, teamName, 'top12');
	// The race that is still open for this team
	let target = directNow >= 1 && directNow <= 99 ? 'direct' : 'top12';
	if (target === 'top12' && (top12Now < 1 || top12Now > 99)) target = 'direct';
	const base = target === 'direct' ? directNow : top12Now;
	const minRuns = Math.max(200, results.numSims * 0.001);

	const rows = rc.fixtures.map(([h, a], f) => {
		const deltas = [0, 1, 2].map((o) => {
			const c = rc.get(f, o, teamName);
			if (c.runs < minRuns) return null;
			return pctOf(target === 'direct' ? c.direct : c.top12, c.runs) - base;
		});
		const valid = deltas.filter((d) => d !== null);
		const best = deltas.indexOf(Math.max(...valid));
		const spread = Math.max(...valid) - Math.min(...valid);
		const own = h === teamName || a === teamName;
		const label = spread < 0.1 ? 'Doesn’t matter' : best === 0 ? `${h} win` : best === 1 ? 'Draw' : `${a} win`;
		return { h, a, deltas, best: spread < 0.1 ? -1 : best, spread, own, label };
	});
	rows.sort((x, y) => (y.own ? 1 : 0) - (x.own ? 1 : 0) || y.spread - x.spread);

	const cell = (d, isBest) => {
		const cls = d === null || Math.abs(d) < 0.05 ? '' : d > 0 ? 'pos' : 'neg';
		return `<td class="delta${isBest ? ' best' : ''}"><div class="${cls}">${fmtDelta(d)}</div></td>`;
	};
	const trs = rows
		.map(
			(r) => `<tr style="${r.own ? `background:${theme.surface}` : ''}"><td class="team" style="font-size:24px;height:${Math.max(60, Math.min(96, Math.floor(700 / rows.length)))}px">${esc(r.h)} <span style="color:${theme.muted};font-weight:400">v</span> ${esc(r.a)}</td>
<td style="text-align:left;font-size:21px;font-weight:700">${esc(r.label)}</td>${r.deltas.map((d, o) => cell(d, o === r.best)).join('')}</tr>`,
		)
		.join('');

	const body = `<div style="display:flex;align-items:center;gap:22px;margin-bottom:24px">
<div class="box" style="padding:14px 24px"><div style="font-size:15px;font-weight:700;letter-spacing:.14em;color:${theme.muted}">${TARGET_LABEL[target].toUpperCase()} NOW</div><div class="disp" style="font-size:64px;line-height:1;color:${theme.title}">${fmtPct(base) || '0'}<small style="font-size:34px">%</small></div></div>
<div style="font-size:20px;color:${theme.muted};line-height:1.4">How each result this round changes<br>${esc(teamName)}’s ${TARGET_LABEL[target].toLowerCase()} chance (in % points)</div></div>
<table style="table-layout:fixed"><colgroup><col style="width:300px"><col><col style="width:120px"><col style="width:120px"><col style="width:120px"></colgroup>
<thead><tr><th class="l" style="padding-left:10px">Game</th><th class="l">Root for</th><th>Home win</th><th>Draw</th><th>Away win</th></tr></thead>
<tbody>${trs}</tbody></table>`;

	return page(theme, {
		kicker: `SMG Cup 2026/27 · Round ${roundOfFixture(tournament, rc.fixtures[0][0], rc.fixtures[0][1])}`,
		title: `Who should <span class="hl">${esc(teamName)}</span><br>root for?`,
		body,
		note: `Change in ${esc(teamName)}’s ${TARGET_LABEL[target].toLowerCase()} chance under each result, against today’s ${fmtPct(base) || '0'}% · each game on its own · draws are rare, so their numbers are less certain`,
		numSims: results.numSims,
		cardClass: 'compact',
	});
}

// =========================
// CARD: WIN OR LOSE?
// =========================

function winOrLoseCard(theme, tournament, results, target) {
	const rc = results.roundConditional;
	if (!rc || rc.fixtures.length === 0) return null;
	const minRuns = Math.max(200, results.numSims * 0.001);
	const share = (c) => pctOf(target === 'direct' ? c.direct : c.top12, c.runs);

	const matches = rc.fixtures.map(([h, a], f) => {
		const side = (name, winO, loseO) => {
			const w = rc.get(f, winO, name);
			const l = rc.get(f, loseO, name);
			return {
				name,
				now: teamPct(results, name, target),
				win: w.runs >= minRuns ? share(w) : null,
				lose: l.runs >= minRuns ? share(l) : null,
			};
		};
		const rows = [side(h, 0, 2), side(a, 2, 0)];
		const swing = Math.max(...rows.map((r) => (r.win !== null && r.lose !== null ? r.win - r.lose : 0)));
		return { h, a, rows, swing };
	});
	matches.sort((x, y) => y.swing - x.swing);

	const dumbbell = (r) => {
		if (r.win === null || r.lose === null) return '<div class="track"></div>';
		const lo = Math.min(r.win, r.lose);
		const hi = Math.max(r.win, r.lose);
		return `<div class="track"><div class="seg" style="left:${lo}%;width:${hi - lo}%;background:${theme.muted};opacity:.5"></div>
<div class="dot2" style="left:${r.lose}%;background:${theme.bad}"></div><div class="dot2" style="left:${r.win}%;background:${theme.good}"></div></div>`;
	};
	const pctCell = (p, cls) => `<td class="${cls}" style="font-weight:700">${p === null ? '–' : (fmtPct(p) || '0') + '%'}</td>`;

	const trs = matches
		.map((m) => {
			const head = `<tr class="mhead"><td colspan="6">${esc(m.h)} v ${esc(m.a)}</td></tr>`;
			const rows = m.rows
				.map(
					(r) =>
						`<tr><td class="team">${esc(r.name)}</td><td class="dim">${fmtPct(r.now) || '0'}%</td>${pctCell(r.win, 'pos')}${pctCell(r.lose, 'neg')}<td>${dumbbell(r)}</td><td class="dim" style="font-size:19px">${r.win !== null && r.lose !== null ? fmtDelta(r.win - r.lose).replace('+', '') : '–'}</td></tr>`,
				)
				.join('');
			return head + rows;
		})
		.join('');

	const rowH = Math.max(34, Math.min(52, Math.floor((880 - matches.length * 32) / (2 * matches.length))));
	const body = `<style>.wol td{height:${rowH}px}</style><table style="table-layout:fixed"><colgroup><col style="width:180px"><col style="width:110px"><col style="width:120px"><col style="width:120px"><col><col style="width:80px"></colgroup>
<thead><tr><th class="l" style="padding-left:10px">Team</th><th>Now</th><th>If win</th><th>If lose</th><th>0% ——— 100%</th><th>Gap</th></tr></thead>
<tbody>${trs}</tbody></table>`;

	return page(theme, {
		kicker: `SMG Cup 2026/27 · Round ${roundOfFixture(tournament, rc.fixtures[0][0], rc.fixtures[0][1])} · ${TARGET_LABEL[target]} chance`,
		title: `Win or <span class="hl">lose?</span>`,
		body,
		note: `${TARGET_LABEL[target]} chance now, after a win and after a defeat this round · green dot = after a win, red = after a defeat · biggest swings first`,
		numSims: results.numSims,
		cardClass: 'compact wol',
	});
}

// =========================
// CARD: MATCH FORECAST
// =========================

function matchForecastCard(theme, tournament, fixture) {
	const [h, a] = fixture;
	const th = tournament.teamMap[h];
	const ta = tournament.teamMap[a];
	const odds = matchOdds(tournament, th.rating, ta.rating);
	const { M, lambdaA, lambdaB } = scoreMatrix(tournament, th.rating, ta.rating);

	// Winning margin, capped at ±7
	const CAP = 7;
	const margin = new Array(2 * CAP + 1).fill(0);
	const scores = [];
	for (let i = 0; i < M.length; i++)
		for (let j = 0; j < M.length; j++) {
			const p = M[i][j];
			if (!p) continue;
			margin[Math.max(-CAP, Math.min(CAP, i - j)) + CAP] += p * 100;
			scores.push({ i, j, p: p * 100 });
		}
	scores.sort((x, y) => y.p - x.p);
	const top = scores.slice(0, 6);

	const items = margin.map((p, k) => {
		const m = k - CAP;
		const color = m > 0 ? theme.zones[0] : m < 0 ? theme.heat.red[1] : theme.muted;
		const tick = m === 0 ? '0' : (Math.abs(m) === CAP ? Math.abs(m) + '+' : Math.abs(m));
		return { p, color, label: p >= 0.5 ? Math.round(p) + '' : '', tick };
	});
	const maxM = Math.max(...margin);

	const standings = tournament.getStandings();
	const posOf = (name) => standings.findIndex((t) => t.name === name) + 1;
	const teamBlock = (name, align) =>
		`<div style="text-align:${align}"><div class="disp" style="font-size:110px;line-height:.9;color:${theme.title}">${esc(name)}</div><div style="font-size:20px;color:${theme.muted};margin-top:8px">${ordinal(posOf(name))} · ${tournament.teamMap[name].points} pts · rating ${Math.round(tournament.teamMap[name].rating)}</div></div>`;

	const body = `<div style="display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:26px">${teamBlock(h, 'left')}<div class="disp" style="font-size:44px;color:${theme.muted};padding-bottom:40px">v</div>${teamBlock(a, 'right')}</div>
${wdlBar(theme, odds, h, a)}
<div class="tiles" style="margin-top:26px;margin-bottom:22px">
<div class="tile"><label>Expected goals</label><div class="disp" style="font-size:60px">${lambdaA.toFixed(1)}–${lambdaB.toFixed(1)}</div></div>
<div class="tile"><label>Most likely score</label><div class="disp" style="font-size:60px">${top[0].i}–${top[0].j}</div></div>
<div class="tile"><label>Win by 3+</label><div class="disp" style="font-size:60px">${Math.round(odds.homeBig)}<small>%</small> · ${Math.round(odds.awayBig)}<small>%</small></div></div>
</div>
<div class="section"><h3>Winning margin</h3><div class="legend"><span><i style="background:${theme.zones[0]}"></i>${esc(h)} wins</span><span><i style="background:${theme.heat.red[1]}"></i>${esc(a)} wins</span></div></div>
${barsHTML(items, 330, maxM)}
<div class="section" style="margin-top:30px"><h3>Most likely scores</h3></div>
<div style="display:grid;grid-template-columns:repeat(6,1fr);gap:10px">${top.map((s) => `<div class="box" style="padding:14px 10px;text-align:center"><div class="disp" style="font-size:46px;color:${theme.title}">${s.i}–${s.j}</div><div style="font-size:17px;color:${theme.muted}">${s.p.toFixed(1)}%</div></div>`).join('')}</div>`;

	return page(theme, {
		kicker: `SMG Cup 2026/27 · Round ${roundOfFixture(tournament, h, a)} · Match forecast`,
		title: '',
		body,
		footRight: 'Elo ratings + goal model, before kickoff',
		numSims: 0,
	});
}

// =========================
// CARD: RISERS AND FALLERS
// =========================

function risersCard(theme, tournament, results, target) {
	const history = loadHistory();
	const played = playedCount(tournament);
	if (played === 0) return null;
	const boundary = Math.floor((played - 1) / ROUND_SIZE) * ROUND_SIZE;
	const base = history.filter((s) => s.matchesPlayed <= boundary).pop();
	if (!base) return null;
	const since = base.matchesPlayed === 0 ? 'pre-season' : base.label.replace('After', 'after');

	const rows = tournament.teams
		.map((t) => {
			const now = teamPct(results, t.name, target);
			const was = base.teams[t.name] ? base.teams[t.name][target] : null;
			return { name: t.name, now, was, d: was === null || was === undefined ? 0 : now - was };
		})
		.sort((x, y) => y.d - x.d);
	const maxAbs = Math.max(1, ...rows.map((r) => Math.abs(r.d)));
	const HALF = 210;

	const trs = rows
		.map((r) => {
			const w = Math.round((Math.abs(r.d) / maxAbs) * HALF);
			const color = Math.abs(r.d) < 0.05 ? theme.muted : r.d > 0 ? theme.good : theme.bad;
			const bar =
				r.d >= 0
					? `<div style="position:absolute;left:50%;width:${w}px;height:26px;top:9px;border-radius:0 6px 6px 0;background:${color}"></div><span style="position:absolute;left:calc(50% + ${w + 8}px);top:8px;font-weight:700;color:${color}">${fmtDelta(r.d)}</span>`
					: `<div style="position:absolute;right:50%;width:${w}px;height:26px;top:9px;border-radius:6px 0 0 6px;background:${color}"></div><span style="position:absolute;right:calc(50% + ${w + 8}px);top:8px;font-weight:700;color:${color}">${fmtDelta(r.d)}</span>`;
			return `<tr><td class="team">${esc(r.name)}</td><td class="dim" style="font-size:19px">${r.was === null ? '–' : (fmtPct(r.was) || '0')} → <b style="color:${theme.ink}">${fmtPct(r.now) || '0'}</b></td><td style="position:relative;font-size:19px">${bar}</td></tr>`;
		})
		.join('');

	const body = `<table style="table-layout:fixed"><colgroup><col style="width:170px"><col style="width:210px"><col></colgroup>
<thead><tr><th class="l" style="padding-left:10px">Team</th><th>Was → now %</th><th><span style="float:left">Fell</span>Change in % points<span style="float:right">Rose</span></th></tr></thead>
<tbody>${trs}</tbody></table>
<div style="position:absolute;left:${380 + (W - 120 - 380) / 2}px;top:34px;bottom:70px;border-left:2px solid ${theme.line}"></div>`;

	return page(theme, {
		kicker: `SMG Cup 2026/27 · ${stageLabel(tournament)}`,
		title: `${TARGET_LABEL[target]} chance:<br><span class="hl">risers & fallers</span>`,
		body,
		note: `Change since ${since} (${base.numSims.toLocaleString('en-GB')} simulated seasons then)`,
		numSims: results.numSims,
		cardClass: 'compact',
	});
}

// =========================
// CARD: ODDS OVER THE SEASON (line chart)
// =========================

function oddsOverSeasonCard(theme, tournament, results, target) {
	const played = playedCount(tournament);
	const snaps = loadHistory().filter((s) => s.matchesPlayed !== played);
	const series = {};
	tournament.teams.forEach((t) => (series[t.name] = []));
	snaps.forEach((s) =>
		Object.entries(s.teams).forEach(([name, v]) => {
			if (series[name] && v[target] !== null && v[target] !== undefined) series[name].push([s.matchesPlayed, v[target]]);
		}),
	);
	tournament.teams.forEach((t) => series[t.name].push([played, teamPct(results, t.name, target)]));
	Object.values(series).forEach((pts) => pts.sort((x, y) => x[0] - y[0]));
	if (Object.values(series).every((pts) => pts.length < 2)) return null;

	const total = tournament.fixtures.length;
	const PW = 960;
	const PH = 820;
	const L = 50;
	const R = 120;
	const T = 20;
	const B = 50;
	const yMax = target === 'win' ? Math.min(100, Math.ceil(Math.max(...tournament.teams.map((t) => Math.max(...series[t.name].map((p) => p[1])))) / 10) * 10 + 10) : 100;
	const x = (m) => L + (m / total) * (PW - L - R);
	const y = (v) => T + (1 - v / yMax) * (PH - T - B);

	const ranked = tournament.teams.map((t) => t.name).sort((p, q) => teamPct(results, q, target) - teamPct(results, p, target));
	const top = ranked.slice(0, 6);

	let svg = '';
	for (let v = 0; v <= yMax; v += yMax <= 50 ? 10 : 25) {
		svg += `<line x1="${L}" x2="${PW - R}" y1="${y(v)}" y2="${y(v)}" stroke="${theme.line}" stroke-width="2"/><text x="${L - 12}" y="${y(v) + 6}" text-anchor="end" font-size="18" fill="${theme.muted}">${v}</text>`;
	}
	for (let r = 0; r <= total / ROUND_SIZE; r++) {
		const m = r * ROUND_SIZE;
		svg += `<text x="${x(m)}" y="${PH - 14}" text-anchor="middle" font-size="18" fill="${theme.muted}">${r === 0 ? 'Start' : 'R' + r}</text>`;
	}
	svg += `<line x1="${x(played)}" x2="${x(played)}" y1="${T}" y2="${PH - B}" stroke="${theme.muted}" stroke-dasharray="6 6" stroke-width="2"/>`;
	const line = (pts, color, w, op) =>
		`<polyline fill="none" stroke="${color}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round" opacity="${op}" points="${pts.map(([m, v]) => `${x(m).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}"/>`;
	ranked
		.slice()
		.reverse()
		.forEach((name) => {
			if (!top.includes(name)) svg += line(series[name], theme.muted, 3, 0.35);
		});
	// Labels at the line ends, pushed apart so they don't overlap
	const labels = top.map((name, i) => {
		const last = series[name][series[name].length - 1];
		return { name, color: theme.series[i], yy: y(last[1]), xx: x(last[0]), v: last[1] };
	});
	labels.sort((p, q) => p.yy - q.yy);
	for (let i = 1; i < labels.length; i++) if (labels[i].yy - labels[i - 1].yy < 30) labels[i].yy = labels[i - 1].yy + 30;
	top
		.slice()
		.reverse()
		.forEach((name, k) => {
			const i = top.length - 1 - k;
			svg += line(series[name], theme.series[i], 6, 1);
			const last = series[name][series[name].length - 1];
			svg += `<circle cx="${x(last[0])}" cy="${y(last[1])}" r="8" fill="${theme.series[i]}"/>`;
		});
	labels.forEach((l) => {
		svg += `<text x="${l.xx + 16}" y="${l.yy + 8}" font-size="23" font-weight="700" fill="${l.color}">${esc(l.name)} ${Math.round(l.v)}%</text>`;
	});

	return page(theme, {
		kicker: `SMG Cup 2026/27 · ${stageLabel(tournament)} · Probability over the season`,
		title: `${target === 'win' ? 'Cup win' : TARGET_LABEL[target]} <span class="hl">chances</span>`,
		body: `<svg width="${PW}" height="${PH}" viewBox="0 0 ${PW} ${PH}" font-family="DM Sans, Arial, sans-serif">${svg}</svg>`,
		note: `Chance in % after each update · coloured: the six highest today · dashed line: now`,
		numSims: results.numSims,
	});
}

// =========================
// CARD: MOST LIKELY PLAY-OFF TIES
// =========================

function playoffMatchupsCard(theme, tournament, results) {
	const n = results.numSims;
	const pairs = [];
	Object.entries(results.playoffOpponentCounts).forEach(([a, opps]) =>
		Object.entries(opps).forEach(([b, c]) => {
			if (a < b) pairs.push({ a, b, p: pctOf(c, n) });
		}),
	);
	pairs.sort((x, y) => y.p - x.p);
	const top = pairs.slice(0, 12);
	if (top.length === 0) return null;
	const maxP = top[0].p;
	const tiles = top
		.map(
			(t, i) => `<div class="tile2"><div style="font-size:16px;font-weight:700;color:${theme.muted}">#${i + 1}</div>
<div class="vs disp">${esc(t.a)}<small>v</small>${esc(t.b)}</div><div class="big disp">${t.p.toFixed(1)}<small style="font-size:30px">%</small></div>
<div class="meter"><div style="width:${(t.p / maxP) * 100}%"></div></div></div>`,
		)
		.join('');
	return page(theme, {
		kicker: `SMG Cup 2026/27 · ${stageLabel(tournament)} · Play-offs (5v12, 6v11, 7v10, 8v9)`,
		title: `Most likely<br><span class="hl">play-off ties</span>`,
		body: `<div class="tilegrid" style="grid-template-columns:repeat(3,1fr)">${tiles}</div>`,
		note: 'Share of all simulated seasons in which the two teams meet in the one-match play-off',
		numSims: n,
	});
}

// =========================
// CARD: <TEAM>: LIKELY KNOCKOUT OPPONENTS
// =========================

function knockoutOpponentsCard(theme, tournament, results, teamName) {
	const n = results.numSims;
	const minRuns = Math.max(200, n * 0.001);
	const section = (title, counts, runs) => {
		const reach = pctOf(runs, n);
		const head = `<div class="section" style="margin-top:8px"><h3>${title}</h3><div style="font-size:20px;color:${theme.muted}"><b style="color:${theme.ink}">${fmtPct(reach) || '0'}%</b> of seasons</div></div>`;
		if (!counts || runs < minRuns) return head + `<div class="box" style="padding:28px;font-size:22px;color:${theme.muted}">Too unlikely to say who they would face.</div>`;
		const opps = Object.entries(counts)
			.map(([name, c]) => ({ name, p: pctOf(c, runs) }))
			.sort((x, y) => y.p - x.p)
			.slice(0, 5);
		return (
			head +
			`<div class="tilegrid" style="grid-template-columns:repeat(5,1fr)">${opps
				.map(
					(o, i) => `<div class="tile2" style="align-items:center;text-align:center;${i === 0 ? `border:3px solid ${theme.good}` : ''}"><div class="disp" style="font-size:40px;color:${theme.title}">${esc(o.name)}</div><div style="font-size:26px;font-weight:700">${o.p.toFixed(0)}%</div><div class="meter" style="width:100%"><div style="width:${o.p}%"></div></div></div>`,
				)
				.join('')}</div>`
		);
	};
	const ko = results.knockoutCounts;
	const body = `${section('In the play-offs', results.playoffOpponentCounts[teamName], results.playoffCounts[teamName])}
<div style="height:40px"></div>
${section('In the quarter-finals', results.qfOpponentCounts ? results.qfOpponentCounts[teamName] : null, ko ? ko[teamName].qf : 0)}
<div style="height:40px"></div>
<div class="tiles"><div class="tile"><label>Top ${DIRECT}</label><div class="disp">${fmtPct(teamPct(results, teamName, 'direct')) || '0'}<small>%</small></div></div>
<div class="tile"><label>Semi-final</label><div class="disp">${ko ? fmtPct(pctOf(ko[teamName].sf, n)) || '0' : '–'}<small>%</small></div></div>
<div class="tile hl"><label>Final</label><div class="disp">${ko ? fmtPct(pctOf(ko[teamName].final, n)) || '0' : '–'}<small>%</small></div></div></div>`;
	return page(theme, {
		kicker: `SMG Cup 2026/27 · ${stageLabel(tournament)} · Knockout`,
		title: `<span class="hl">${esc(teamName)}</span>: likely<br>opponents`,
		body,
		note: 'Percentages under each opponent: share of the seasons in which they reach that round · top ' + DIRECT + ' teams skip the play-offs',
		numSims: n,
	});
}

// =========================
// CARD: PROJECTED BRACKET
// =========================
// Seeds = teams in order of average simulated finish; each tie goes to the favourite.

function projectedBracketCard(theme, tournament, results) {
	const n = results.numSims;
	const avgPos = {};
	tournament.teams.forEach((t) => {
		avgPos[t.name] = results.positionCounts[t.name].reduce((s, c, i) => s + c * (i + 1), 0) / n;
	});
	const seeds = tournament.teams.map((t) => t.name).sort((a, b) => avgPos[a] - avgPos[b]);
	const REPS = 6000;
	const tie = (a, b, legs) => {
		const A = { ...tournament.teamMap[a] };
		const B = { ...tournament.teamMap[b] };
		let winsA = 0;
		for (let i = 0; i < REPS; i++) if (tournament.playKnockoutTie(A, B, legs)[0] === A) winsA++;
		const pA = (winsA / REPS) * 100;
		return { a, b, pA, pB: 100 - pA, winner: pA >= 50 ? a : b };
	};
	const seedOf = (name) => seeds.indexOf(name) + 1;
	// Order chosen so neighbouring boxes feed the next round
	// po: 8v9, 5v12, 7v10, 6v11 → qf: 1st v (8v9), 4th v (5v12), 2nd v (7v10), 3rd v (6v11)
	const po = [tie(seeds[7], seeds[8], 1), tie(seeds[4], seeds[11], 1), tie(seeds[6], seeds[9], 1), tie(seeds[5], seeds[10], 1)];
	const qf = [tie(seeds[0], po[0].winner, 2), tie(seeds[3], po[1].winner, 2), tie(seeds[1], po[2].winner, 2), tie(seeds[2], po[3].winner, 2)];
	const sf = [tie(qf[0].winner, qf[1].winner, 2), tie(qf[2].winner, qf[3].winner, 2)];
	const fin = tie(sf[0].winner, sf[1].winner, 1);

	const box = (t) => {
		const line = (name, p) => {
			const win = t.winner === name;
			return `<div style="display:flex;align-items:center;gap:10px;padding:8px 14px;${win ? '' : `color:${theme.muted}`}"><span style="font-size:15px;width:22px;color:${theme.muted}">${seedOf(name)}</span><span class="disp" style="font-size:32px;flex:1;${win ? `color:${theme.title}` : ''}">${esc(name)}</span><span style="font-size:19px;font-weight:700">${Math.round(p)}%</span></div>`;
		};
		return `<div class="box" style="overflow:hidden">${line(t.a, t.pA)}<div style="border-top:1px solid ${theme.line}"></div>${line(t.b, t.pB)}</div>`;
	};
	const col = (title, ties, extra = '') =>
		`<div style="display:flex;flex-direction:column"><div style="font-size:16px;font-weight:700;letter-spacing:.14em;color:${theme.muted};text-align:center;margin-bottom:14px">${title}</div><div style="flex:1;display:flex;flex-direction:column;justify-content:space-around;gap:14px">${ties.map(box).join('')}${extra}</div></div>`;
	const champ = `<div class="box" style="padding:18px;text-align:center;border:3px solid ${theme.accent}"><div style="font-size:15px;font-weight:700;letter-spacing:.14em;color:${theme.muted}">CHAMPION</div><div class="disp" style="font-size:58px;color:${theme.accent}">${esc(fin.winner)}</div></div>`;

	const body = `<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:16px;height:860px">
${col('PLAY-OFFS', po)}${col('QUARTER-FINALS', qf)}${col('SEMI-FINALS', sf)}${col('FINAL', [fin], champ)}</div>`;
	return page(theme, {
		kicker: `SMG Cup 2026/27 · ${stageLabel(tournament)}`,
		title: `Projected <span class="hl">bracket</span>`,
		sub: 'If every favourite comes through',
		body,
		note: 'Seeds: teams in order of average simulated finish · % = chance to win that tie with today’s ratings (quarter- and semi-finals over two legs, level ties decided by penalties)',
		numSims: n,
	});
}

// =========================
// CARD: WHERE EACH TEAM CAN STILL FINISH
// =========================
// Exact (points only, every tie could go either way) when few matches are left;
// before that, every position reached in at least one simulated season.

function possibleFinishes(tournament, results) {
	const names = tournament.teams.map((t) => t.name);
	const N = names.length;
	const idx = {};
	names.forEach((nm, i) => (idx[nm] = i));
	const open = tournament.getRemainingFixtures().map(([h, a]) => [idx[h], idx[a]]);
	const possible = names.map(() => new Array(N).fill(false));
	if (open.length > 11) {
		names.forEach((nm, i) => results.positionCounts[nm].forEach((c, p) => (possible[i][p] = c > 0)));
		return { possible, exact: false };
	}
	const basePts = tournament.teams.map((t) => t.points);
	const combos = Math.pow(3, open.length);
	const pts = new Array(N);
	for (let c = 0; c < combos; c++) {
		for (let i = 0; i < N; i++) pts[i] = basePts[i];
		let x = c;
		for (let k = 0; k < open.length; k++) {
			const r = x % 3;
			x = (x - r) / 3;
			if (r === 0) pts[open[k][0]] += 3;
			else if (r === 2) pts[open[k][1]] += 3;
			else {
				pts[open[k][0]]++;
				pts[open[k][1]]++;
			}
		}
		for (let i = 0; i < N; i++) {
			let above = 0;
			let level = 0;
			for (let j = 0; j < N; j++) {
				if (j === i) continue;
				if (pts[j] > pts[i]) above++;
				else if (pts[j] === pts[i]) level++;
			}
			for (let p = above; p <= above + level; p++) possible[i][p] = true;
		}
	}
	return { possible, exact: true };
}

function stillFinishCard(theme, tournament, results) {
	const { possible, exact } = possibleFinishes(tournament, results);
	const names = tournament.teams.map((t) => t.name);
	const standings = tournament.getStandings();
	const N = names.length;
	const rows = standings
		.map((team, r) => {
			const i = names.indexOf(team.name);
			const cells = possible[i]
				.map((ok, p) => {
					const z = theme.zones[zoneIndex(p + 1)];
					return `<td style="padding:0 2px"><div class="grid-cell" style="background:${ok ? z : theme.line};opacity:${ok ? 1 : 0.45}"></div></td>`;
				})
				.join('');
			return `<tr><td class="rank"><span class="dot" style="background:${theme.zones[zoneIndex(r + 1)]};color:${textOn(theme.zones[zoneIndex(r + 1)])}">${r + 1}</span></td><td class="team" style="font-size:22px">${esc(team.name)}</td><td class="dim" style="font-size:19px">${team.points}</td>${cells}</tr>`;
		})
		.join('');
	const heads = Array.from({ length: N }, (_, p) => `<th style="padding:0 0 8px;font-size:14px">${p + 1}</th>`).join('');
	const body = `<table style="table-layout:fixed"><colgroup><col style="width:46px"><col style="width:120px"><col style="width:46px">${Array.from({ length: N }, () => '<col>').join('')}</colgroup>
<thead><tr><th>#</th><th class="l" style="padding-left:10px">Team</th><th>Pts</th>${heads}</tr></thead><tbody>${rows}</tbody></table>`;
	return page(theme, {
		kicker: `SMG Cup 2026/27 · ${stageLabel(tournament)}`,
		title: `Where each team<br><span class="hl">can still finish</span>`,
		body,
		note: exact
			? 'Coloured: still possible on points (every tie could go either way) · grey: ruled out'
			: `Coloured: reached in at least one of ${results.numSims.toLocaleString('en-GB')} simulated seasons · grey: never · switches to exact maths once 11 or fewer matches are left`,
		numSims: results.numSims,
		cardClass: 'compact',
	});
}

// =========================
// CARD: CAN CLINCH THIS ROUND
// =========================
// Safe check: a team is through when fewer than N rivals can still reach its points,
// even if it loses every remaining game (ties count against it).

function clinchCard(theme, tournament, results) {
	const round = tournament.getCurrentWeekFixtures();
	if (round.length === 0) return null;
	const names = tournament.teams.map((t) => t.name);
	const idx = {};
	names.forEach((nm, i) => (idx[nm] = i));
	const roundKeys = new Set(round.map(([h, a]) => `${h}|${a}`));
	const later = names.map(() => 0);
	tournament.getRemainingFixtures().forEach(([h, a]) => {
		if (roundKeys.has(`${h}|${a}`)) return;
		later[idx[h]]++;
		later[idx[a]]++;
	});
	const roundOpen = names.map(() => 0);
	round.forEach(([h, a]) => {
		roundOpen[idx[h]]++;
		roundOpen[idx[a]]++;
	});
	const basePts = tournament.teams.map((t) => t.points);
	const secured = (pts, i, N, remaining) => names.filter((_, j) => j !== i && pts[j] + 3 * remaining[j] >= pts[i]).length < N;

	const already = { 4: [], 12: [] };
	const remainingNow = names.map((_, j) => later[j] + roundOpen[j]);
	[DIRECT, KNOCKOUT].forEach((N) => names.forEach((nm, i) => secured(basePts, i, N, remainingNow) && already[N].push(nm)));

	const odds = round.map(([h, a]) => matchOdds(tournament, tournament.teamMap[h].rating, tournament.teamMap[a].rating));
	const chance = { [DIRECT]: names.map(() => 0), [KNOCKOUT]: names.map(() => 0) };
	const combos = Math.pow(3, round.length);
	const pts = new Array(names.length);
	for (let c = 0; c < combos; c++) {
		for (let i = 0; i < names.length; i++) pts[i] = basePts[i];
		let x = c;
		let p = 1;
		for (let k = 0; k < round.length; k++) {
			const r = x % 3;
			x = (x - r) / 3;
			const [h, a] = round[k];
			if (r === 0) {
				pts[idx[h]] += 3;
				p *= odds[k].home / 100;
			} else if (r === 2) {
				pts[idx[a]] += 3;
				p *= odds[k].away / 100;
			} else {
				pts[idx[h]]++;
				pts[idx[a]]++;
				p *= odds[k].draw / 100;
			}
		}
		[DIRECT, KNOCKOUT].forEach((N) => names.forEach((nm, i) => secured(pts, i, N, later) && (chance[N][i] += p)));
	}

	let anything = false;
	const section = (N) => {
		const list = names
			.map((nm, i) => ({ nm, p: chance[N][i] * 100 }))
			.filter((t) => t.p > 0.005 && !already[N].includes(t.nm))
			.sort((a, b) => b.p - a.p);
		const head = `<div class="section"><h3>Can secure top ${N} in round ${roundOfFixture(tournament, round[0][0], round[0][1])}</h3></div>`;
		anything = anything || list.length > 0 || already[N].length > 0;
		const done = already[N].length ? `<div style="font-size:19px;color:${theme.muted};margin:-4px 0 12px">Already through: <b style="color:${theme.ink}">${already[N].map(esc).join(', ')}</b></div>` : '';
		if (list.length === 0) return head + done + `<div class="box" style="padding:26px;font-size:22px;color:${theme.muted}">No team can make sure of it this round.</div>`;
		return (
			head +
			done +
			`<div class="tilegrid" style="grid-template-columns:repeat(3,1fr)">${list
				.slice(0, 6)
				.map((t) => `<div class="tile2" style="align-items:center"><div class="disp" style="font-size:52px;color:${theme.title}">${esc(t.nm)}</div><div style="font-size:30px;font-weight:700;color:${theme.good}">${t.p < 0.1 ? '<0.1' : t.p.toFixed(1)}%</div><div style="font-size:15px;color:${theme.muted}">chance it happens</div></div>`)
				.join('')}</div>`
		);
	};
	const body = `${section(DIRECT)}<div style="height:36px"></div>${section(KNOCKOUT)}`;
	if (!anything) return null; // nothing to post yet
	return page(theme, {
		kicker: `SMG Cup 2026/27 · ${stageLabel(tournament)}`,
		title: `Who can <span class="hl">clinch</span><br>this round?`,
		body,
		note: 'Through = even losing every game after this round, too few rivals can catch them on points (level on points counts as caught) · % = chance the needed results all happen this round',
		footRight: 'Results odds from the goal model',
		numSims: results.numSims,
	});
}

// =========================
// CARD: TOUGH OPPONENTS, FEWER POINTS?
// =========================

function toughOpponentsCard(theme, tournament, results) {
	const startRating = {};
	tournament.originalTeams.forEach((t) => (startRating[t.name] = t.initialRating));
	const fieldAvg = Object.values(startRating).reduce((s, r) => s + r, 0) / tournament.teams.length;
	const pts = tournament.teams
		.filter((t) => t.played > 0)
		.map((t) => {
			const opps = tournament.playedFixtures.filter(([h, a]) => h === t.name || a === t.name).map(([h, a]) => (h === t.name ? a : h));
			const avg = opps.reduce((s, o) => s + startRating[o], 0) / opps.length;
			const gd = t.goalsFor - t.goalsAgainst;
			return { name: t.name, x: avg - fieldAvg, y: gd / t.played };
		});
	if (pts.length < 3) return null;
	const PW = 960;
	const PH = 880;
	const L = 60; // left margin (y labels)
	const R = 20;
	const TOP = 60; // room for the top corner tags
	const BOT = 110; // room for the bottom corner tags and the x axis
	const xMax = Math.max(50, ...pts.map((p) => Math.abs(p.x))) * 1.18;
	const yMax = Math.max(3, ...pts.map((p) => Math.abs(p.y))) * 1.12;
	const sx = (v) => L + ((v + xMax) / (2 * xMax)) * (PW - L - R);
	const sy = (v) => TOP + (1 - (v + yMax) / (2 * yMax)) * (PH - TOP - BOT);

	let svg = `<line x1="${sx(0)}" x2="${sx(0)}" y1="${TOP}" y2="${PH - BOT}" stroke="${theme.ink}" stroke-width="3"/>
<line x1="${L}" x2="${PW - R}" y1="${sy(0)}" y2="${sy(0)}" stroke="${theme.ink}" stroke-width="3"/>`;
	const yStep = yMax > 8 ? 4 : 2;
	for (let v = -Math.floor(yMax / yStep) * yStep; v <= yMax; v += yStep) svg += `<text x="${L - 12}" y="${sy(v) + 6}" text-anchor="end" font-size="18" fill="${theme.muted}">${v > 0 ? '+' : ''}${v}</text>`;
	const step = xMax > 150 ? 100 : 50;
	for (let v = -Math.floor(xMax / step) * step; v <= xMax; v += step) svg += `<text x="${sx(v)}" y="${PH - BOT + 28}" text-anchor="middle" font-size="18" fill="${theme.muted}">${v > 0 ? '+' : ''}${v}</text>`;

	const placed = [];
	const corner = (text, x, y, anchor, color) => {
		const w = 370;
		const rx = anchor === 'end' ? x - w : x;
		placed.push({ x: rx, y, w, h: 36 });
		return `<g><rect x="${rx}" y="${y}" width="${w}" height="36" rx="8" fill="${color}"/><text x="${rx + w / 2}" y="${y + 25}" text-anchor="middle" font-size="16" font-weight="700" letter-spacing=".5" fill="${textOn(color)}">${text}</text></g>`;
	};
	svg += corner('EASIER OPPONENTS, BETTER RESULTS', L, 8, 'start', theme.zones[0]);
	svg += corner('HARDER OPPONENTS, BETTER RESULTS', PW - R, 8, 'end', theme.good);
	svg += corner('EASIER OPPONENTS, WORSE RESULTS', L, PH - BOT + 42, 'start', theme.bad);
	svg += corner('HARDER OPPONENTS, WORSE RESULTS', PW - R, PH - BOT + 42, 'end', theme.accent);

	// Dots first, then labels placed to avoid dots, tags and each other
	const overlaps = (r) => placed.some((q) => r.x < q.x + q.w && r.x + r.w > q.x && r.y < q.y + q.h && r.y + r.h > q.y);
	pts.forEach((p) => {
		svg += `<circle cx="${sx(p.x)}" cy="${sy(p.y)}" r="9" fill="${theme.title}"/>`;
		placed.push({ x: sx(p.x) - 10, y: sy(p.y) - 10, w: 20, h: 20 });
	});
	pts.sort((a, b) => a.x - b.x).forEach((p) => {
		const cx = sx(p.x);
		const cy = sy(p.y);
		const w = 14 * p.name.length + 20;
		const h = 32;
		const tries = [];
		for (const dy of [-16, -52, 20, -88, 56, -124, 92]) tries.push([14, dy], [-14 - w, dy], [-w / 2, dy < 0 ? dy - 20 : dy + 4]);
		let r = null;
		for (const [dx, dy] of tries) {
			const cand = { x: cx + dx, y: cy + dy, w, h };
			const inside = cand.x >= L && cand.x + w <= PW && cand.y >= 0 && cand.y + h <= PH - 40;
			if (inside && !overlaps(cand)) {
				r = cand;
				break;
			}
		}
		if (!r) r = { x: cx + 14, y: cy - 16, w, h };
		placed.push(r);
		svg += `<rect x="${r.x}" y="${r.y}" width="${w}" height="${h}" rx="7" fill="${theme.surface}" stroke="${theme.line}"/><text x="${r.x + w / 2}" y="${r.y + 23}" text-anchor="middle" font-size="20" font-weight="700" fill="${theme.ink}">${esc(p.name)}</text>`;
	});
	svg += `<text x="${PW / 2}" y="${PH - 6}" text-anchor="middle" font-size="19" fill="${theme.muted}">Average starting rating of opponents played, against the field average</text>`;
	svg += `<text x="16" y="${(TOP + PH - BOT) / 2}" font-size="19" fill="${theme.muted}" transform="rotate(-90 16 ${(TOP + PH - BOT) / 2})" text-anchor="middle">Goal difference per match</text>`;

	return page(theme, {
		kicker: `SMG Cup 2026/27 · ${stageLabel(tournament)}`,
		title: `Tough opponents,<br><span class="hl">worse results?</span>`,
		body: `<svg width="${PW}" height="${PH}" viewBox="0 0 ${PW} ${PH}" font-family="DM Sans, Arial, sans-serif">${svg}</svg>`,
		footRight: 'Ratings: our Elo model at the start of the season',
		numSims: 0,
		cardClass: 'compact',
	});
}

// =========================
// CARD: FULL TIME
// =========================

function fullTimeCard(theme, tournament, match) {
	const { homeTeamName: h, awayTeamName: a, homeGoals: hg, awayGoals: ag } = match;
	const odds = matchOdds(tournament, match.homeRatingBefore, match.awayRatingBefore);
	const { M, lambdaA, lambdaB } = scoreMatrix(tournament, match.homeRatingBefore, match.awayRatingBefore);
	const standings = tournament.getStandings();
	const posOf = (name) => standings.findIndex((t) => t.name === name) + 1;

	// Calls the model made before kickoff
	const favHome = odds.home >= odds.away;
	const fav = favHome ? h : a;
	const favP = favHome ? odds.home : odds.away;
	const favWon = favHome ? hg > ag : ag > hg;
	const expTotal = lambdaA + lambdaB;
	const line = Math.floor(expTotal) + 0.5;
	let over = 0;
	for (let i = 0; i < M.length; i++) for (let j = 0; j < M.length; j++) if (i + j > line) over += M[i][j];
	const exact = M[hg] && M[hg][ag] ? M[hg][ag] : 0;
	let marginOrMore = 0;
	for (let i = 0; i < M.length; i++)
		for (let j = 0; j < M.length; j++) {
			const d = i - j;
			const actual = hg - ag;
			if (actual === 0 ? d === 0 : Math.sign(d) === Math.sign(actual) && Math.abs(d) >= Math.abs(actual)) marginOrMore += M[i][j];
		}
	const sayOver = over >= 0.5;
	const overRight = sayOver === hg + ag > line;
	const calls = [
		{ ok: favWon, text: `${esc(fav)} to win <span style="color:${theme.muted}">${favP.toFixed(0)}%</span>` },
		{ ok: overRight, text: `${sayOver ? 'Over' : 'Under'} ${line} goals <span style="color:${theme.muted}">${((sayOver ? over : 1 - over) * 100).toFixed(0)}%</span>` },
	];
	const chip = (c) =>
		`<div class="box" style="padding:12px 20px;font-size:23px;font-weight:700;display:flex;gap:12px;align-items:center"><span style="color:${c.ok ? theme.good : theme.bad};font-size:28px">${c.ok ? '✓' : '✗'}</span>${c.text}</div>`;

	const side = (name, rBefore, change) =>
		`<div style="flex:1;text-align:center"><div class="disp" style="font-size:92px;line-height:.9;color:${theme.title}">${esc(name)}</div>
<div style="font-size:21px;color:${theme.muted};margin-top:10px">Now ${ordinal(posOf(name))} · ${tournament.teamMap[name].points} pts</div>
<div style="font-size:19px;margin-top:6px;color:${change >= 0 ? theme.good : theme.bad};font-weight:700">Rating ${change >= 0 ? '+' : '−'}${Math.abs(change).toFixed(0)} → ${Math.round(rBefore + change)}</div></div>`;

	const body = `<div style="text-align:center;font-size:18px;font-weight:700;letter-spacing:.2em;color:${theme.muted};margin:40px 0 24px">FULL TIME</div>
<div style="display:flex;align-items:center;gap:10px">${side(h, match.homeRatingBefore, match.changeA)}
<div class="disp" style="font-size:150px;line-height:1;color:${theme.accent};white-space:nowrap">${hg}–${ag}</div>${side(a, match.awayRatingBefore, match.changeB)}</div>
<div class="section" style="margin-top:70px"><h3>Before kickoff</h3><div style="font-size:19px;color:${theme.muted}">Expected goals ${lambdaA.toFixed(1)}–${lambdaB.toFixed(1)}</div></div>
${wdlBar(theme, odds, h, a)}
<div class="section" style="margin-top:36px"><h3>Our calls</h3></div>
<div style="display:flex;flex-direction:column;gap:12px">${calls.map(chip).join('')}</div>
<div class="section" style="margin-top:36px"><h3>How likely was it?</h3></div>
<div class="tiles">
<div class="tile"><label>This exact score</label><div class="disp" style="font-size:60px">${(exact * 100).toFixed(1)}<small>%</small></div></div>
<div class="tile"><label>${hg === ag ? 'A draw' : `${esc(hg > ag ? h : a)} by ${Math.abs(hg - ag)}+`}</label><div class="disp" style="font-size:60px">${(marginOrMore * 100).toFixed(0)}<small>%</small></div></div>
<div class="tile"><label>Goals v expected</label><div class="disp" style="font-size:60px">${hg + ag}<small> v ${expTotal.toFixed(1)}</small></div></div>
</div>`;

	return page(theme, {
		kicker: `SMG Cup 2026/27 · Round ${roundOfFixture(tournament, h, a)} · Result`,
		title: '',
		body,
		footRight: 'Pre-match odds from our Elo ratings + goal model',
		numSims: 0,
	});
}

// =========================
// PNG RENDERING (headless Edge / Chrome)
// =========================

function findBrowser() {
	const candidates = [
		process.env.CARD_BROWSER,
		'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
		'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
		'C:/Program Files/Google/Chrome/Application/chrome.exe',
		'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
		'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
		'/usr/bin/google-chrome',
		'/usr/bin/chromium',
	].filter(Boolean);
	return candidates.find((p) => fs.existsSync(p)) || null;
}

function renderPng(browser, htmlPath, pngPath, profileDir) {
	const url = 'file:///' + htmlPath.replace(/\\/g, '/');
	const args = [
		'--headless=new',
		'--disable-gpu',
		'--hide-scrollbars',
		'--no-first-run',
		'--force-device-scale-factor=1',
		`--window-size=${W},${H}`,
		'--virtual-time-budget=8000',
		`--user-data-dir=${profileDir}`,
		`--screenshot=${pngPath}`,
		url,
	];
	if (fs.existsSync(pngPath)) fs.unlinkSync(pngPath);
	// On Windows msedge.exe can return before the screenshot is written: wait for the file
	// to appear and stop growing.
	return new Promise((resolve) => {
		execFile(browser, args, { timeout: 60000 }, () => {
			const deadline = Date.now() + 30000;
			let lastSize = -1;
			const poll = () => {
				const size = fs.existsSync(pngPath) ? fs.statSync(pngPath).size : -1;
				if (size > 0 && size === lastSize) return resolve(true);
				if (Date.now() > deadline) return resolve(size > 0);
				lastSize = size;
				setTimeout(poll, 300);
			};
			poll();
		});
	});
}

async function renderAll(jobs) {
	const browser = findBrowser();
	if (!browser) {
		console.log('⚠️  No Edge/Chrome found: cards saved as HTML only (set CARD_BROWSER to a browser path).');
		return 0;
	}
	const CONCURRENCY = 4;
	let next = 0;
	let ok = 0;
	const worker = async (w) => {
		const profileDir = path.join(os.tmpdir(), `smg-cards-profile-${w}`);
		while (next < jobs.length) {
			const job = jobs[next++];
			if (await renderPng(browser, job.html, job.png, profileDir)) ok++;
			else console.log(`⚠️  Could not render ${path.relative(__dirname, job.png)}`);
		}
	};
	await Promise.all(Array.from({ length: CONCURRENCY }, (_, w) => worker(w)));
	return ok;
}

// =========================
// GALLERY (cards/index.html) to compare the variants side by side
// =========================

function galleryHTML(themes, names) {
	const sections = themes
		.map(
			(t) => `<h2>${t}</h2><div class="g">${names
				.map((name) => `<figure><a href="${t}/${name}.html"><img src="${t}/${name}.png" alt="${t} ${name}" loading="lazy"></a><figcaption>${name}</figcaption></figure>`)
				.join('')}</div>`,
		)
		.join('');
	return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>SMG Cup cards</title><style>
body{background:#1b1f27;color:#e8ecf3;font-family:system-ui,sans-serif;margin:24px}
h2{text-transform:capitalize}.g{display:flex;flex-wrap:wrap;gap:18px}figure{margin:0;width:300px}
img{width:300px;border-radius:8px;display:block;box-shadow:0 2px 12px #0008}figcaption{font-size:13px;margin-top:6px;color:#aab4c4}
</style></head><body><h1>SMG Cup cards</h1><p>Click a card to open its HTML version.</p>${sections}</body></html>`;
}

// =========================
// ENTRY POINT
// =========================

// Played matches of the most recent round that has any result
function latestPlayedRound(tournament) {
	let last = -1;
	tournament.fixtures.forEach((f, i) => {
		if (f[2] !== null && f[3] !== null) last = i;
	});
	if (last < 0) return [];
	const r = Math.floor(last / ROUND_SIZE);
	const keys = new Set(tournament.fixtures.slice(r * ROUND_SIZE, (r + 1) * ROUND_SIZE).map(([h, a]) => `${h}|${a}`));
	return tournament.matchHistory.filter((m) => keys.has(`${m.homeTeamName}|${m.awayTeamName}`));
}

async function generateCards(tournament, results, options = {}) {
	const themes = options.themes || CONFIG.CARD_THEMES || Object.keys(THEMES);
	const png = options.png !== undefined ? options.png : CONFIG.CARD_RENDER_PNG !== false;
	const teamNames = tournament.getStandings().map((t) => t.name);

	const jobs = [];
	const names = [];
	const addName = (name) => {
		if (!names.includes(name)) names.push(name);
	};

	themes.forEach((themeName) => {
		const theme = THEMES[themeName];
		if (!theme) {
			console.log(`⚠️  Unknown card theme "${themeName}" (use ${Object.keys(THEMES).join(', ')})`);
			return;
		}
		const dir = path.join(OUT_DIR, themeName);
		fs.mkdirSync(dir, { recursive: true });

		const slug = (name) => name.replace(/\s+/g, '_');
		const lastRound = latestPlayedRound(tournament);
		const cards = [
			['projection-table', projectionTableCard(theme, tournament, results)],
			['points-top4', pointsChanceCard(theme, tournament, results, 'direct')],
			['points-top12', pointsChanceCard(theme, tournament, results, 'knockout')],
			['win-or-lose-top4', winOrLoseCard(theme, tournament, results, 'direct')],
			['win-or-lose-top12', winOrLoseCard(theme, tournament, results, 'top12')],
			['risers-top4', risersCard(theme, tournament, results, 'direct')],
			['risers-top12', risersCard(theme, tournament, results, 'top12')],
			['season-top4', oddsOverSeasonCard(theme, tournament, results, 'direct')],
			['season-cup', oddsOverSeasonCard(theme, tournament, results, 'win')],
			['playoff-ties', playoffMatchupsCard(theme, tournament, results)],
			['bracket', results.knockoutCounts ? projectedBracketCard(theme, tournament, results) : null],
			['still-finish', stillFinishCard(theme, tournament, results)],
			['clinch', clinchCard(theme, tournament, results)],
			['tough-opponents', toughOpponentsCard(theme, tournament, results)],
			...tournament.getCurrentWeekFixtures().map(([h, a]) => [`forecast-${slug(h)}-v-${slug(a)}`, matchForecastCard(theme, tournament, [h, a])]),
			...lastRound.map((m) => [`fulltime-${slug(m.homeTeamName)}-v-${slug(m.awayTeamName)}`, fullTimeCard(theme, tournament, m)]),
			...teamNames.map((name) => [`team-${slug(name)}`, teamCard(theme, tournament, results, name)]),
			...teamNames.map((name) => [`root-${slug(name)}`, rootForCard(theme, tournament, results, name)]),
			...teamNames.map((name) => [`opponents-${slug(name)}`, knockoutOpponentsCard(theme, tournament, results, name)]),
		].filter(([, html]) => html);

		cards.forEach(([name, html]) => {
			const htmlPath = path.join(dir, `${name}.html`);
			fs.writeFileSync(htmlPath, html);
			jobs.push({ html: htmlPath, png: path.join(dir, `${name}.png`) });
			addName(name);
		});
	});

	fs.writeFileSync(path.join(OUT_DIR, 'index.html'), galleryHTML(themes, names));
	console.log(`\n🖼️  ${jobs.length} cards written to ${OUT_DIR} (${themes.join(', ')})`);

	if (png) {
		const start = Date.now();
		const ok = await renderAll(jobs);
		console.log(`🖼️  ${ok}/${jobs.length} PNGs rendered in ${((Date.now() - start) / 1000).toFixed(0)}s · open cards/index.html to compare`);
	}
}

module.exports = { generateCards, THEMES };

// No simulation: refresh the handle / wordmark in the cards already in cards/ from
// config.js, then render their PNGs again. For branding changes only (numbers stay as they were).
async function rerenderExisting(themes) {
	const brand = esc(CONFIG.CARD_BRAND || 'SMG Cup');
	const tagline = esc((CONFIG.CARD_TAGLINE || 'Odds & projections').toUpperCase());
	const handle = esc(CONFIG.CARD_HANDLE || '');
	const dirs = (themes || fs.readdirSync(OUT_DIR).filter((d) => fs.statSync(path.join(OUT_DIR, d)).isDirectory())).map((t) => path.join(OUT_DIR, t));
	const jobs = [];
	dirs.forEach((dir) => {
		if (!fs.existsSync(dir)) return;
		fs.readdirSync(dir)
			.filter((f) => f.endsWith('.html'))
			.forEach((f) => {
				const htmlPath = path.join(dir, f);
				const html = fs
					.readFileSync(htmlPath, 'utf8')
					.replace(/<div class="handle disp">[^<]*<\/div>/, `<div class="handle disp">${handle}</div>`)
					.replace(/<div class="brand"><div class="disp">[^<]*<\/div><small>[^<]*<\/small><\/div>/, `<div class="brand"><div class="disp">${brand}</div><small>${tagline}</small></div>`);
				fs.writeFileSync(htmlPath, html);
				jobs.push({ html: htmlPath, png: htmlPath.replace(/\.html$/, '.png') });
			});
	});
	console.log(`🖼️  Updated ${jobs.length} card(s) to ${CONFIG.CARD_HANDLE}; rendering…`);
	const ok = await renderAll(jobs);
	console.log(`🖼️  ${ok}/${jobs.length} PNGs rendered`);
}

// Run on its own: simulate, then make the cards (or --rerender: no simulation)
if (require.main === module && process.argv.includes('--rerender')) {
	const i = process.argv.indexOf('--theme');
	rerenderExisting(i >= 0 ? process.argv[i + 1].split(',') : undefined).then(() => console.log('✅ Cards done.\n'));
} else if (require.main === module) {
	const { TEAMS, FIXTURES } = require('./data');
	const { Tournament } = require('./simulation');
	const { validateOrExit } = require('./validateData');

	const argv = process.argv.slice(2);
	const argVal = (flag) => {
		const i = argv.indexOf(flag);
		return i >= 0 ? argv[i + 1] : undefined;
	};
	const sims = Number(argVal('--sims')) || CONFIG.CARD_SIMULATIONS || CONFIG.NUM_SIMULATIONS;
	const theme = argVal('--theme');

	validateOrExit(TEAMS, FIXTURES);
	const tournament = new Tournament(TEAMS, FIXTURES);
	const results = tournament.runSimulations(sims);
	generateCards(tournament, results, {
		themes: theme ? theme.split(',') : undefined,
		png: argv.includes('--no-png') ? false : undefined,
	}).then(() => console.log('✅ Cards done.\n'));
}
