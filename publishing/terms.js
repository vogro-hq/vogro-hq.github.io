// Only enhance selected prose. The text remains readable without JavaScript.
(() => {
  const terms = {
    kras: [/\bKRAS G12C\b/i, 'KRAS G12C',
      'KRAS is a protein that helps pass signals inside a cell. G12C describes a change in one of its building blocks.',
      'At position 12, cysteine (C) replaces glycine (G). The three inhibitors in our comparison attach to that cysteine.'],
    drug: [/\bsotorasib\b/i, 'Sotorasib',
      'A drug that binds to KRAS G12C. We follow how the protein moves while the drug is attached.',
      'Sotorasib forms a covalent bond with Cys12 and occupies a pocket beside Switch II. The simulations start with the drug bound.'],
    divarasib: [/\bdivarasib\b/i, 'Divarasib',
      'One of the drugs we compared. Like sotorasib, it usually came close to Lys16 in the simulations.',
      'The source study calls it GDC-6036. In runs A–E, 59 of 60 snapshots had a minimum Lys16–drug distance of 4 Å or less.'],
    olomorasib: [/\bolomorasib\b/i, 'Olomorasib',
      'In the simulations, this drug usually sat farther from Lys16 than the other two drugs did.',
      'The source study calls it LY3537982. In runs A–E, 1 of 60 snapshots met the 4 Å cutoff. The distance alone cannot establish potency.'],
    snapshot: [/\b(?:snapshots?|frames?)\b/i, 'Snapshot',
      'One saved shape of the protein at a particular moment in a simulation.',
      'Each frame records atomic positions. Frames from the same run can be correlated, and the path between saved frames is unknown.'],
    run: [/\b(?:replicas?|runs?)\b/i, 'Simulation run',
      'One simulation produces a sequence of snapshots. Repeating it lets us check whether a pattern shows up again.',
      'We rank matches within each run. The three-drug comparison uses five runs per drug, with 12 snapshots from each.'],
    inhibitor: [/\binhibitors?\b/i, 'Inhibitor',
      'A molecule designed to slow or block a protein’s activity.',
      'We compare the geometry of three bound inhibitors. These distances cannot establish which drug works best.'],
    lys: [/\b(?:Lys16|lysine 16)\b/i, 'Lys16',
      'Lysine is one of the building blocks of KRAS. This one sits at position 16, near the drug.',
      'For each snapshot we take the shortest distance between any non-hydrogen atom of Lys16 and any non-hydrogen atom of the drug.'],
    heavy: [/\bheavy atoms?\b/i, 'Heavy atom',
      'Any atom other than hydrogen. Carbon, nitrogen and oxygen are common examples.',
      'We use the original atom positions for distance measurements. The smooth colored surfaces in the comparison are approximate.'],
    cutoff: [/\b4 Å(?!\w)/, '4 ångströms',
      'Four ångströms is 0.4 nanometers. We use it as a cutoff for counting close approaches.',
      'A snapshot counts once if its minimum heavy-atom distance is at most 4 Å. We also checked 4.5 and 5 Å to see how the counts change.'],
    first: [/\bswitch I\b/i, 'Switch I',
      'A flexible stretch of KRAS that can move even when the overall protein shape looks similar.',
      'We compare positions 25–40 using 16 alpha carbons. We keep the alignment from the whole-protein comparison.'],
    second: [/\bswitch II\b/i, 'Switch II',
      'The flexible stretch of KRAS beside the pocket where these drugs bind.',
      'We use positions 58–72, a 15-residue segment. We score it separately after aligning the protein pair.'],
    match: [/\bclosest match\b/i, 'Closest match',
      'The other snapshot whose shape is most similar to the one we selected.',
      'We rank the other 11 snapshots by root-mean-square deviation (RMSD). The lowest score wins. A tiny difference can change the ranking.'],
    control: [/\bcontrol median\b/i, 'Control median',
      'A typical count for other parts of KRAS. It helps us ask whether the two switches stand out.',
      'We count changed matches for each pair of length-matched segments outside the switches, then take the median across those pairs within each run.'],
    alpha: [/\b(?:alpha carbons?|Cα)(?!\w)/i, 'Alpha carbon (Cα)',
      'One atom in each amino acid that we use as a landmark to trace the protein’s shape.',
      'The five-run sotorasib comparison uses 165 landmarks at residues 2–166. The three-drug comparison uses the 164 shared positions at residues 2–165.'],
    rmsd: [/\b(?:RMSD|root[- ]mean[- ]square deviation)\b/i, 'Root-mean-square deviation',
      'A measure of how far corresponding atoms sit from each other after two structures are lined up. Smaller values mean a closer fit.',
      'We square the distance for each corresponding Cα pair, take the mean, then take its square root. The result is in ångströms (Å).'],
    alignment: [/\b(?:rigid alignment|aligned|alignment)\b/i, 'Structural alignment',
      'We rotate and shift one structure to line it up with another without bending either one.',
      'A least-squares fit minimizes the sum of squared distances between corresponding landmarks. Both switch scores use the same fit.'],
    prediction: [/\bSimpleFold2\b/, 'SimpleFold2',
      'A model that predicts a three-dimensional structure from molecular inputs.',
      'We compare the spread of five predictions with the spread of simulated shapes. Predictions have no time order.']
  };

  let active, pinned = false, delay;
  const hide = () => {
    clearTimeout(delay);
    if (!active) return;
    active.note.hidden = true;
    active.button.setAttribute('aria-expanded', 'false');
    active = null;
    pinned = false;
  };
  const scheduleHide = () => {
    if (!pinned) delay = setTimeout(hide, 180);
  };
  function place() {
    if (!active) return;
    const {button, note} = active;
    const box = button.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    const height = window.innerHeight;
    if (!box.width || box.bottom < 0 || box.top > height) return hide();
    const left = (box.left + box.right - note.offsetWidth) / 2;
    const below = height - box.bottom, above = box.top;
    const preferAbove = button.closest('.intro') && above >= note.offsetHeight + 18;
    const down = !preferAbove && (below >= note.offsetHeight + 18 || below >= above);
    const top = down ? box.bottom + 8 : box.top - note.offsetHeight - 8;
    note.style.left = Math.max(10, Math.min(left, width - note.offsetWidth - 10)) + 'px';
    note.style.top = Math.max(8, Math.min(top, height - note.offsetHeight - 8)) + 'px';
  }
  function show(button, note) {
    clearTimeout(delay);
    if (active?.button === button) return;
    hide();
    active = {button, note};
    note.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    place();
  }

  function mark(word, key) {
    const [, heading, plain, technical] = terms[key];
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'study-term';
    button.textContent = word;
    const note = document.createElement('div');
    note.id = 'definition-' + key;
    note.className = 'term-note';
    note.setAttribute('role', 'tooltip');
    note.hidden = true;
    for (const [tag, text] of [['strong', heading], ['p', plain], ['p', technical]]) {
      const el = document.createElement(tag);
      el.textContent = text;
      note.append(el);
    }
    document.body.append(note);
    button.setAttribute('aria-describedby', note.id);
    button.setAttribute('aria-expanded', 'false');
    button.addEventListener('pointerenter', e => {
      if (e.pointerType !== 'touch' && !pinned) show(button, note);
    });
    button.addEventListener('pointerleave', () => {
      if (active?.button === button && !button.matches(':focus-visible')) scheduleHide();
    });
    button.addEventListener('focus', () => show(button, note));
    button.addEventListener('blur', () => {
      if (active?.button === button) hide();
    });
    button.addEventListener('click', () => {
      if (active?.button === button && pinned) return hide();
      show(button, note);
      pinned = true;
    });
    note.addEventListener('pointerenter', () => clearTimeout(delay));
    note.addEventListener('pointerleave', () => {
      if (!button.matches(':focus-visible')) scheduleHide();
    });
    return button;
  }

  // Match once per page, in direct text nodes only. Leave links, figures,
  // citations, tables, headings and interactive controls intact.
  const used = new Set();
  for (const block of document.querySelectorAll('[data-explain]')) {
    const report = block.dataset.explain === 'report';
    const paragraphs = report ? block.querySelectorAll('p:not([class])') : [block];
    const keys = report ? Object.keys(terms) : block.dataset.explain.split(' ');
    for (const p of paragraphs) {
      let count = 0;
      for (const key of keys) {
        if (used.has(key) || (report && count >= 4)) continue;
        for (const node of p.childNodes) {
          if (node.nodeType !== Node.TEXT_NODE) continue;
          const match = terms[key][0].exec(node.data);
          if (!match) continue;
          const word = node.splitText(match.index);
          word.splitText(match[0].length);
          word.replaceWith(mark(match[0], key));
          used.add(key);
          count++;
          break;
        }
      }
    }
  }
  if (!used.size) return;
  document.querySelectorAll('.term-hint').forEach(el => el.hidden = false);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
  document.addEventListener('pointerdown', e => {
    if (active && !active.button.contains(e.target) && !active.note.contains(e.target)) hide();
  });
  window.addEventListener('blur', hide);
  window.addEventListener('resize', place);
  window.addEventListener('scroll', place, {passive:true});
})();
