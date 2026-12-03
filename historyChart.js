// ===================================
// ODDS HISTORY CHART (runs in the browser)
// Inlined into tournament-results.html by exportHTML.js.
// Reads the JSON in #hist-data and draws a line chart of one metric over time:
// up to 3 highlighted teams in colour, every other team as a thin grey line.
// ===================================
(function () {
	const dataEl = document.getElementById('hist-data');
	if (!dataEl) return;
	const { history, defaults } = JSON.parse(dataEl.textContent);
	if (!history.length) return;

	const SLOT_COLORS = ['#338ced', '#e76624', '#00a888']; // validated for the dark surface
	const MAX_HIGHLIGHT = SLOT_COLORS.length;
	const METRICS = {
		win: { label: 'Win the cup', pct: true },
		final: { label: 'Reach the final', pct: true },
		qf: { label: 'Reach the quarter-finals', pct: true },
		direct: { label: 'Direct qualification (top 4)', pct: true },
		top12: { label: 'Top 12 (not eliminated)', pct: true },
		rating: { label: 'Elo rating', pct: false },
	};

	const svg = document.getElementById('hist-svg');
	const wrap = document.getElementById('hist-chart');
	const tip = document.getElementById('hist-tip');
	const metricSel = document.getElementById('hist-metric');
	const chipsEl = document.getElementById('hist-teams');
	const legendEl = document.getElementById('hist-legend');
	const tableEl = document.getElementById('hist-table');
	const NS = 'http://www.w3.org/2000/svg';

	const teamNames = Object.keys(history[history.length - 1].teams);
	const hasKnockout = history.some((s) => Object.values(s.teams).some((t) => t.win !== null));
	Object.keys(METRICS).forEach((key) => {
		if (!hasKnockout && ['win', 'final', 'qf'].includes(key)) return;
		const opt = document.createElement('option');
		opt.value = key;
		opt.textContent = METRICS[key].label;
		metricSel.appendChild(opt);
	});
	metricSel.value = hasKnockout ? 'win' : 'direct';

	// Highlighted teams keep their colour slot until removed (colour follows the team)
	const slotOf = {};
	(defaults || []).slice(0, MAX_HIGHLIGHT).forEach((name, i) => {
		if (teamNames.includes(name)) slotOf[name] = i;
	});
	const order = Object.keys(slotOf); // oldest first, for replacement when full

	function toggleTeam(name) {
		if (name in slotOf) {
			delete slotOf[name];
			order.splice(order.indexOf(name), 1);
		} else {
			if (order.length >= MAX_HIGHLIGHT) {
				const oldest = order.shift();
				delete slotOf[oldest];
			}
			const used = new Set(Object.values(slotOf));
			slotOf[name] = [0, 1, 2].find((s) => !used.has(s));
			order.push(name);
		}
		render();
	}

	teamNames
		.slice()
		.sort()
		.forEach((name) => {
			const b = document.createElement('button');
			b.type = 'button';
			b.className = 'hist-chip';
			b.dataset.team = name;
			b.textContent = name;
			b.addEventListener('click', () => toggleTeam(name));
			chipsEl.appendChild(b);
		});
	metricSel.addEventListener('change', render);
	window.addEventListener('resize', render);

	function el(tag, attrs, parent) {
		const e = document.createElementNS(NS, tag);
		Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v));
		if (parent) parent.appendChild(e);
		return e;
	}

	const fmt = (metric, v) => (v === null || v === undefined ? '–' : METRICS[metric].pct ? v.toFixed(1) + '%' : Math.round(v).toString());

	function render() {
		const metric = metricSel.value;
		const values = (name) => history.map((s) => (s.teams[name] ? s.teams[name][metric] : null));

		// Chips and legend
		chipsEl.querySelectorAll('.hist-chip').forEach((b) => {
			const on = b.dataset.team in slotOf;
			b.setAttribute('aria-pressed', on ? 'true' : 'false');
			b.style.borderColor = on ? SLOT_COLORS[slotOf[b.dataset.team]] : '';
		});
		legendEl.textContent = '';
		order.forEach((name) => {
			const item = document.createElement('span');
			item.className = 'hist-legend-item';
			const sw = document.createElement('span');
			sw.className = 'hist-swatch';
			sw.style.background = SLOT_COLORS[slotOf[name]];
			item.appendChild(sw);
			item.appendChild(document.createTextNode(name));
			legendEl.appendChild(item);
		});
		const other = document.createElement('span');
		other.className = 'hist-legend-item';
		const osw = document.createElement('span');
		osw.className = 'hist-swatch';
		osw.style.background = 'var(--hist-context)';
		other.appendChild(osw);
		other.appendChild(document.createTextNode('Other teams'));
		legendEl.appendChild(other);

		// Scales
		const W = Math.max(320, wrap.clientWidth);
		const H = 340;
		const m = { top: 16, right: 110, bottom: 40, left: 52 };
		const iw = W - m.left - m.right;
		const ih = H - m.top - m.bottom;
		svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
		svg.setAttribute('width', W);
		svg.setAttribute('height', H);
		svg.textContent = '';

		let yMin = 0;
		let yMax = 100;
		if (!METRICS[metric].pct) {
			const all = teamNames.flatMap(values).filter((v) => v !== null);
			yMin = Math.floor(Math.min(...all) / 50) * 50;
			yMax = Math.ceil(Math.max(...all) / 50) * 50;
			if (yMax === yMin) yMax = yMin + 50;
		}
		const n = history.length;
		const x = (i) => m.left + (n === 1 ? iw / 2 : (i / (n - 1)) * iw);
		const y = (v) => m.top + ih - ((v - yMin) / (yMax - yMin)) * ih;

		// Grid + y labels
		const ticks = 4;
		for (let k = 0; k <= ticks; k++) {
			const v = yMin + ((yMax - yMin) * k) / ticks;
			el('line', { x1: m.left, x2: m.left + iw, y1: y(v), y2: y(v), class: 'hist-grid' }, svg);
			const t = el('text', { x: m.left - 8, y: y(v) + 4, 'text-anchor': 'end', class: 'hist-axis' }, svg);
			t.textContent = METRICS[metric].pct ? v + '%' : String(v);
		}
		// X labels
		history.forEach((s, i) => {
			const t = el('text', { x: x(i), y: H - 14, 'text-anchor': n === 1 ? 'middle' : i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle', class: 'hist-axis' }, svg);
			t.textContent = s.label;
		});

		const linePath = (vals) =>
			vals
				.map((v, i) => (v === null ? null : `${x(i)},${y(v)}`))
				.filter(Boolean)
				.map((p, i) => (i === 0 ? 'M' : 'L') + p)
				.join(' ');

		// Context lines first, highlighted on top
		teamNames.forEach((name) => {
			if (name in slotOf) return;
			const vals = values(name);
			if (n > 1) el('path', { d: linePath(vals), class: 'hist-context-line' }, svg);
			else el('circle', { cx: x(0), cy: y(vals[0]), r: 3, class: 'hist-context-dot' }, svg);
		});
		const labels = [];
		order.forEach((name) => {
			const color = SLOT_COLORS[slotOf[name]];
			const vals = values(name);
			if (n > 1) el('path', { d: linePath(vals), fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg);
			vals.forEach((v, i) => {
				if (v !== null) el('circle', { cx: x(i), cy: y(v), r: 4, fill: color, class: 'hist-marker' }, svg);
			});
			const last = vals[vals.length - 1];
			if (last !== null) labels.push({ name, y: y(last), text: `${name} ${fmt(metric, last)}` });
		});
		// Direct labels at the right end, nudged apart so they don't overlap
		labels.sort((a, b) => a.y - b.y);
		for (let i = 1; i < labels.length; i++) labels[i].y = Math.max(labels[i].y, labels[i - 1].y + 15);
		labels.forEach((l) => {
			const t = el('text', { x: x(n - 1) + 10, y: l.y + 4, class: 'hist-end-label' }, svg);
			t.textContent = l.text;
		});

		// Crosshair + tooltip
		const cross = el('line', { y1: m.top, y2: m.top + ih, class: 'hist-cross', visibility: 'hidden' }, svg);
		const hit = el('rect', { x: m.left - 10, y: m.top, width: iw + 20, height: ih, fill: 'transparent' }, svg);
		const showAt = (clientX) => {
			const r = svg.getBoundingClientRect();
			const px = clientX - r.left;
			const i = n === 1 ? 0 : Math.max(0, Math.min(n - 1, Math.round(((px - m.left) / iw) * (n - 1))));
			cross.setAttribute('x1', x(i));
			cross.setAttribute('x2', x(i));
			cross.setAttribute('visibility', 'visible');
			tip.textContent = '';
			const head = document.createElement('div');
			head.className = 'hist-tip-head';
			head.textContent = history[i].label;
			tip.appendChild(head);
			const rows = (order.length ? order : teamNames.slice(0, 3)).map((name) => ({ name, v: values(name)[i] })).sort((a, b) => (b.v ?? -1) - (a.v ?? -1));
			rows.forEach((row) => {
				const line = document.createElement('div');
				line.className = 'hist-tip-row';
				const sw = document.createElement('span');
				sw.className = 'hist-swatch';
				sw.style.background = row.name in slotOf ? SLOT_COLORS[slotOf[row.name]] : 'var(--hist-context)';
				const val = document.createElement('strong');
				val.textContent = fmt(metric, row.v);
				line.appendChild(sw);
				line.appendChild(val);
				line.appendChild(document.createTextNode(' ' + row.name));
				tip.appendChild(line);
			});
			const note = document.createElement('div');
			note.className = 'hist-tip-note';
			note.textContent = `${history[i].matchesPlayed} matches played`;
			tip.appendChild(note);
			tip.style.display = 'block';
			const left = Math.min(x(i) + 12, W - tip.offsetWidth - 4);
			tip.style.left = Math.max(4, left) + 'px';
			tip.style.top = m.top + 'px';
		};
		hit.addEventListener('pointermove', (e) => showAt(e.clientX));
		hit.addEventListener('pointerleave', () => {
			cross.setAttribute('visibility', 'hidden');
			tip.style.display = 'none';
		});

		// Table view: every team, every snapshot
		tableEl.textContent = '';
		const table = document.createElement('table');
		const thead = document.createElement('thead');
		const hr = document.createElement('tr');
		['Team', ...history.map((s) => s.label)].forEach((h, i) => {
			const th = document.createElement('th');
			th.textContent = h;
			if (i > 0) th.className = 'text-center';
			hr.appendChild(th);
		});
		thead.appendChild(hr);
		table.appendChild(thead);
		const tbody = document.createElement('tbody');
		teamNames
			.slice()
			.sort((a, b) => (values(b)[n - 1] ?? -1) - (values(a)[n - 1] ?? -1))
			.forEach((team) => {
				const tr = document.createElement('tr');
				const td = document.createElement('td');
				const strong = document.createElement('strong');
				strong.textContent = team;
				td.appendChild(strong);
				tr.appendChild(td);
				values(team).forEach((v) => {
					const c = document.createElement('td');
					c.className = 'text-center';
					c.textContent = fmt(metric, v);
					tr.appendChild(c);
				});
				tbody.appendChild(tr);
			});
		table.appendChild(tbody);
		tableEl.appendChild(table);
	}

	render();
})();
