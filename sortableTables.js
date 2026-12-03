// ===================================
// SORTABLE TABLES (runs in the browser)
// Inlined into tournament-results.html by exportHTML.js.
// Click any column header to sort: first click = best/largest first for numbers
// (A→Z for text), second click reverses, third click restores the original order.
// Works for tables created later too (e.g. the odds-history table view).
// ===================================
(function () {
	// Turn a cell into a sortable value: numbers when the text is numeric
	// ("33.3%", "+58", "1,402", "<0.1"), otherwise the text itself.
	function cellValue(cell) {
		if (!cell) return { num: null, text: '' };
		const raw = (cell.dataset.sort !== undefined ? cell.dataset.sort : cell.textContent).trim();
		if (raw === '' || raw === '-' || raw === '–') return { num: null, text: '' };
		const cleaned = raw.replace(/[%,\s]/g, '').replace(/^<0\.1$/, '0.05').replace('−', '-');
		const num = /^[+-]?\d+(\.\d+)?$/.test(cleaned) ? parseFloat(cleaned) : null;
		return { num, text: raw };
	}

	const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

	function columnIsNumeric(rows, col) {
		let numbers = 0;
		let texts = 0;
		rows.forEach((r) => {
			const v = cellValue(r.cells[col]);
			if (v.num !== null) numbers++;
			else if (v.text !== '') texts++;
		});
		return numbers > 0 && numbers >= texts;
	}

	function sortTable(table, th) {
		const tbody = table.tBodies[0];
		if (!tbody) return;
		const col = Array.prototype.indexOf.call(th.parentNode.children, th);
		const rows = Array.from(tbody.rows);

		// Remember the original order once
		rows.forEach((r, i) => {
			if (r.dataset.origIndex === undefined) r.dataset.origIndex = i;
		});

		const numeric = columnIsNumeric(rows, col);
		const current = th.getAttribute('aria-sort');
		// Cycle: numbers start descending, text ascending; then reverse; then original
		const first = numeric ? 'descending' : 'ascending';
		const second = first === 'descending' ? 'ascending' : 'descending';
		const next = current === first ? second : current === second ? 'none' : first;

		table.querySelectorAll('thead th').forEach((h) => h.setAttribute('aria-sort', 'none'));

		let sorted;
		if (next === 'none') {
			sorted = rows.slice().sort((a, b) => a.dataset.origIndex - b.dataset.origIndex);
			table.classList.remove('is-sorted');
		} else {
			const dir = next === 'ascending' ? 1 : -1;
			sorted = rows.slice().sort((a, b) => {
				const va = cellValue(a.cells[col]);
				const vb = cellValue(b.cells[col]);
				// Empty cells always go last
				const ea = numeric ? va.num === null : va.text === '';
				const eb = numeric ? vb.num === null : vb.text === '';
				if (ea !== eb) return ea ? 1 : -1;
				const cmp = numeric ? va.num - vb.num : collator.compare(va.text, vb.text);
				return cmp !== 0 ? cmp * dir : a.dataset.origIndex - b.dataset.origIndex;
			});
			th.setAttribute('aria-sort', next);
			table.classList.add('is-sorted');
		}
		sorted.forEach((r) => tbody.appendChild(r));
	}

	function prepare(root) {
		root.querySelectorAll('table thead th').forEach((th) => {
			if (th.dataset.sortable) return;
			th.dataset.sortable = 'true';
			th.tabIndex = 0;
			th.setAttribute('role', 'columnheader');
			if (!th.hasAttribute('aria-sort')) th.setAttribute('aria-sort', 'none');
			th.title = 'Click to sort';
		});
	}

	document.addEventListener('click', (e) => {
		const th = e.target.closest('table thead th');
		if (!th) return;
		prepare(th.closest('table'));
		sortTable(th.closest('table'), th);
	});
	document.addEventListener('keydown', (e) => {
		if (e.key !== 'Enter' && e.key !== ' ') return;
		const th = e.target.closest && e.target.closest('table thead th');
		if (!th) return;
		e.preventDefault();
		sortTable(th.closest('table'), th);
	});

	// Mark headers as sortable now and whenever new tables appear
	prepare(document);
	new MutationObserver(() => prepare(document)).observe(document.body, { childList: true, subtree: true });
})();
