/* Each row holds a single run. The reader can follow a snapshot to its
   nearest neighbour for the full protein and for each smaller region. */
(() => {
  const table = document.querySelector('#grid');
  const example = document.querySelector('#example');
  const summaries = document.querySelector('#controls-table');
  const buttons = [];
  const columns = runs[0].times.length;
  const format = (value) => value.toFixed(2) + ' μs';
  const changed = ([whole, first, second]) => whole !== first || whole !== second;
  const cell = (tag, content, className = '') => {
    const element = document.createElement(tag);
    element.textContent = content;
    element.className = className;
    return element;
  };

  let current = null;
  function select(index, focus) {
    const item = buttons[index];
    const row = Math.floor(index / columns);
    const column = index % columns;
    const {times, matches} = runs[row];
    const [all, first, second] = matches[column];
    if (current) {
      current.setAttribute('aria-pressed', 'false');
      current.tabIndex = -1;
    }
    current = item;
    item.setAttribute('aria-pressed', 'true');
    item.tabIndex = 0;
    if (focus) item.focus();
    example.querySelector('dt').textContent = 'Run ' + (row + 1) + ' · Snapshot ' + (column + 1);
    [column, all, first, second].forEach((ref, i) => {
      const label = example.querySelectorAll('dd')[i];
      label.textContent = format(times[ref]);
      label.classList.toggle('different', i > 1 && ref !== all);
    });
    const openFrame = document.querySelector('#open-frame');
    if (openFrame) openFrame.href =
      '/explore.html?run=' + (row+1) + '&snapshot=' + (column+1);
    const result = example.querySelector('p');
    if (all === first && all === second) {
      result.textContent = 'Both switches picked the same match as the whole protein.';
    } else if (first === second) {
      result.textContent = 'Both switches picked the same alternative to the whole-protein match.';
    } else if (all !== first && all !== second) {
      result.textContent = 'Each comparison picked a different snapshot. This counts as one change.';
    } else {
      result.textContent = (first !== all ? 'Only Switch I' : 'Only Switch II') +
        ' picked a different match from the whole protein.';
    }
  }

  const header = table.createTHead().insertRow();
  const body = table.createTBody();
  ['Run', ...Array.from({length:columns}, (_, i) => i+1)].forEach((label) => {
    const th = cell('th', label);
    th.scope = 'col';
    header.appendChild(th);
  });
  runs.forEach(({times, matches, control}, row) => {
    const tr = body.insertRow();
    const name = cell('th', String(row+1));
    name.scope = 'row';
    tr.appendChild(name);
    matches.forEach((set, col) => {
      const diff = changed(set);
      const button = cell('button', '', diff ? 'changed' : 'same');
      const index = buttons.length;
      button.type = 'button';
      button.tabIndex = -1;
      button.setAttribute('aria-label', 'Run ' + (row+1) + ', snapshot ' + (col+1) + ', ' +
        format(times[col]) + (diff ? ', different match' : ', same match'));
      button.setAttribute('aria-controls','example');
      button.setAttribute('aria-pressed','false');
      button.addEventListener('click', () => select(index, false));
      button.addEventListener('keydown', event => {
        const dest = { ArrowUp:index-columns, ArrowDown:index+columns, ArrowLeft:index-1,
          ArrowRight:index+1, Home:index-col, End:index-col+columns-1 }[event.key];
        if (dest === undefined) return;
        event.preventDefault();
        if (dest >= 0 && dest < buttons.length) select(dest, true);
      });
      buttons.push(button);
      tr.insertCell().appendChild(button);
    });
    const summary = summaries.tBodies[0].insertRow();
    summary.append(name.cloneNode(true), cell('td', matches.filter(changed).length), cell('td', control));
  });
  select(Math.min(2, columns-1), false);
  summaries.hidden = false;
  document.querySelector('#interactive').hidden = false;
})();
