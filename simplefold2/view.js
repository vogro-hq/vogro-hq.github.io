'use strict';
(() => {
  const get = id => document.getElementById(id);
  const data = JSON.parse(get('traces').textContent);
  const canvas = get('view'), ctx = canvas.getContext('2d');
  const which = n => n >= 25 && n <= 40 ? 1 : n >= 58 && n <= 72 ? 2 : 0;
  let xAngle = 0, yAngle = 0, drag = null, focus = false, entry;
  function draw() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const pixel = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = w * pixel;
    canvas.height = h * pixel;
    ctx.scale(pixel, pixel);
    const sx = Math.sin(xAngle), cx = Math.cos(xAngle);
    const sy = Math.sin(yAngle), cy = Math.cos(yAngle);
    const rotate = ([x, y, z]) => {
      const back = z * cx - x * sx;
      return [x * cx + z * sx, -y * cy + back * sy, y * sy + back * cy];
    };
    const layers = [entry.md.map(rotate), entry.model.map(rotate)];
    const all = layers.flatMap(layer => layer.filter((p,i) => !focus || which(data.residues[i])));
    const extent = axis => {
      const values = all.map(point => point[axis]);
      return [Math.min(...values), Math.max(...values)];
    };
    const [left,right] = extent(0), [top,bottom] = extent(1);
    const zoom = Math.min((w-42)/(right-left), (h-32)/(bottom-top));
    const X = a => w/2 + (a - (left+right)/2)*zoom;
    const Y = a => h/2 + (a - (top+bottom)/2)*zoom;
    const segments = [];
    layers.forEach((points, index) => {
      for (let j=1; j<points.length; j++) {
        const n = data.residues[j];
        if (n !== data.residues[j-1]+1) continue;
        const active = which(n) && which(n-1);
        if (focus && !active) continue;
        const a = points[j-1], b = points[j];
        segments.push({a,b,active,index,depth:(a[2]+b[2])/2});
      }
    });
    ctx.lineCap = 'round';
    for (const {a,b,active,index,depth} of segments.sort((u,v)=>u.depth-v.depth)) {
      ctx.beginPath();
      ctx.moveTo(X(a[0]),Y(a[1]));
      ctx.lineTo(X(b[0]),Y(b[1]));
      ctx.lineWidth = active ? (focus ? 5 : 4.1) : 2.1;
      ctx.strokeStyle = index ? '#92b1ff' : '#6ce4c7';
      ctx.globalAlpha = active ? 1 : Math.max(.22, .39+depth*.008);
      ctx.stroke();
    }
  }
  function choose() {
    entry = data.overlays[Number(get('query').value)];
    const crystal = entry.query === '6OIM';
    get('label').textContent = crystal ? 'Crystal 6OIM' : 'Prediction';
    const row = document.querySelector('tr[data-id="'+entry.query+'"]');
    for (const tr of document.querySelectorAll('[data-id]')) tr.toggleAttribute('data-active', tr === row);
    get('local').textContent = 'Switch I '+row.cells[3].textContent+' Å · Switch II '+row.cells[4].textContent+' Å';
    const [run, frame] = entry.match.substring(1).split('.');
    get('match').textContent = 'Run '+run+' · Snapshot '+Number(frame)+' · Both switches '+row.cells[5].textContent+' Å';
    draw();
  }
  function isolate(toggle) {
    focus = toggle;
    get('local').hidden = !focus;
    get('focus').setAttribute('aria-pressed',String(focus));
    get('focus').textContent = focus ? 'Full trace' : 'Switches';
    draw();
  }
  get('query').onchange = choose;
  get('focus').onclick = () => isolate(!focus);
  get('reset').onclick = () => { xAngle = yAngle = 0; isolate(false); };
  canvas.onpointerdown = e => {
    drag = [e.clientX,e.clientY];
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = e => {
    if (!drag) return;
    xAngle += (e.clientX-drag[0])*.012;
    yAngle += (e.clientY-drag[1])*.012;
    drag = [e.clientX,e.clientY];
    draw();
  };
  canvas.onlostpointercapture = () => { drag = null; };
  canvas.onkeydown = e => {
    if (!['ArrowRight','ArrowLeft','ArrowUp','ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    xAngle += (Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft'))*.13;
    yAngle += (Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp'))*.13;
    draw();
  };
  choose();
  new ResizeObserver(draw).observe(canvas);
})();
