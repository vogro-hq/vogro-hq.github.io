import {comparison} from './comparison.js';
import {molecule} from './molecule.js';
import {dynamics} from './dynamics.js';
import network from './springs.json';
import data from './data.json';
import pilot from './pilot.json';
import models from './models.json';

const $=id=>document.getElementById(id);
const preview=document.documentElement.classList.contains('preview');
if(preview){
  document.querySelector('.player').append($('time'));
  $('time').setAttribute('aria-live','off');
}
const render=molecule(pilot.bonds.filter(([a,b])=>b<208),pilot);
const colors=['#637995','#2548e2','#00857a'];
const names=['Whole protein','Switch I','Switch II'];
const ranges=['2–166','25–40','58–72'];
let atomic=false,published=false,run,number,index,timer,frames;
function unpack(r){
  if(r.frames)return r.frames;
  const bytes=Uint8Array.from(atob(r.packed),c=>c.charCodeAt(0));
  const values=new DataView(bytes.buffer);
  let pos=0;
  r.frames=r.times.map(()=>Array.from({length:r.count||208},()=>Array.from({length:3},()=>{
    const v=values.getInt16(pos,true);pos+=2;return v/1000;
  })));
  return r.frames;
}
function plot(){
  if(preview||!run||!$('comparison').hidden)return;
  const max=Math.max(published||atomic?1:1.6, Math.ceil(Math.max(...run.rmsd.flat())*(published?1:5))/(published?1:5));
  const W=$('plot').clientWidth-33,x=i=>30+i*W/(frames.length-1),y=v=>92-v/max*81;
  const label=(x,y,s,anchor='start')=>'<text x="'+x+'" y="'+y+'" fill="#506079" font-size="11" text-anchor="'+anchor+'">'+s+'</text>';
  let html='';
  for(const v of [0,max/2,max]){
    html+='<path stroke="#d7dfe9" d="M30 '+y(v)+'h'+W+'"/>'+label(1,y(v)+3,v);
  }
  html+=label(30,109,published?'Snapshot 1':'0 ps')+label(W+30,109,published?'12':atomic?'10 ps':run.live?'100 ps':'1,000 ps','end');
  colors.forEach((color,j)=>{
    if(published){
      html+=run.rmsd.map((row,i)=>'<circle cx="'+x(i)+'" cy="'+y(row[j])+'" r="3.4" fill="'+color+'"/>').join('');
    }else{
      html+='<polyline fill="none" stroke="'+color+'" stroke-width="1.4" stroke-linejoin="round" points="'+run.rmsd.map((row,i)=>x(i)+','+y(row[j])).join(' ')+'"/>';
    }
  });
  $('plot').innerHTML=html+'<path id="cursor" stroke="#101d32" stroke-dasharray="3 2" d="M0 4V94"/>';
  $('plot').setAttribute('aria-label',atomic?'RMSD over 10 picoseconds of all-atom dynamics, in ångströms':published?'RMSD of the closest match per snapshot, in ångströms':'RMSD from the initial shape over model time, in ångströms');
  marker();
}
function marker(){
  if(preview)return;
  $('cursor').setAttribute('transform','translate('+(30+index/ (frames.length-1)*($('plot').clientWidth-33))+',0)');
}
function show(i){
  index=i;
  $('slider').value=i;
  $('slider').style.setProperty('--t',100*i/(frames.length-1)+'%');
  $('time').textContent=published?run.times[i].toFixed(2)+' μs':(atomic?run.times[i].toFixed(1):run.times[i])+' ps';
  $('slider').setAttribute('aria-valuetext',$('time').textContent);
  $('meta').textContent=atomic?'OpenMM · 300 K target · Frame '+(i+1)+' of 101 · 0.1 ps between views':published?'Run '+(number+1)+' · Snapshot '+(i+1)+' of 12 · T. Pantsar, 2020':
    run.live?'Browser · '+run.kelvin+' K · Seed '+run.seed+' · 0.5 ps between views':
    'OpenMM · 300 K · Seed '+run.seed+' · 5 ps between views';
  for(let j=0;j<3;j++){
    $('r'+j).textContent=run.rmsd[i][j].toFixed(2)+' Å';
    if(published)$('m'+j).textContent='No. '+(run.matches[i][j]+1)+' →';
  }
  marker();render(frames[i]);
}
function stop(){
  clearTimeout(timer);timer=null;
  $('play').classList.remove('on');$('play').setAttribute('aria-label','Play');
}
function start(){
  stop();if(index===frames.length-1)show(0);
  $('play').classList.add('on');$('play').setAttribute('aria-label','Pause');
  function step(){
    timer=setTimeout(()=>{
      show(index+1);
      if(index===frames.length-1){if(atomic)timer=setTimeout(()=>{show(0);step()},700);else stop()}else step();
    },(published?1200:95)/Number($('speed').value));
  }
  step();
}
let linked;
function mode(compare){
  document.querySelector('.experiment').hidden=compare;
  document.querySelector('footer').hidden=compare;
  $('comparison').hidden=!compare;
  $('compare').setAttribute('aria-pressed',compare);
}
$('compare').onclick=()=>{
  stop();closeSettings();resume=false;
  if($('rotate').getAttribute('aria-pressed')==='true')$('rotate').click();
  mode(true);
  for(const id of ['atom','model','archive'])$(id).setAttribute('aria-pressed',false);
  linked??=comparison();
  linked.draw();
};
function select(isPublished,n=0,i=0,atom=false){
  linked?.stop();mode(false);
  atomic=atom;
  stop();closeSettings();published=isPublished;$('simulate').hidden=published||atomic;
  $('atom').setAttribute('aria-pressed',atomic);
  $('key').hidden=$('replay').hidden=!atomic;number=n;
  const runs=atomic?[]:published?data.runs:models;
  run=atomic?pilot:runs[n];frames=unpack(run);
  $('model').setAttribute('aria-pressed',!published&&!atomic);
  $('archive').setAttribute('aria-pressed',published);
  $('heading').textContent=atomic?'All-atom pilot':published?'Published run':run.live?'Your run':'Model run';
  $('viewer-title').textContent=atomic?'Viewer · All-atom pilot':published?'Published run '+(n+1):run.live?'Your spring model':'Spring model '+(n+1);
  $('runs').replaceChildren(...runs.map((r,k)=>{
    const b=document.createElement('button');b.textContent=r.live?'★':k+1;
    b.setAttribute('aria-label',r.live?'Your custom run':'Run '+(k+1));b.setAttribute('aria-pressed',n===k);
    b.onclick=()=>{select(published,k,index);$('runs').children[k].focus({preventScroll:true})};
    return b;
  }));
  $('desc').textContent=atomic?'Follow 10 picoseconds of KRAS G12C motion with sotorasib, GDP, magnesium and explicit water.':published?'Which other snapshot looks most like this one? Compare the closest matches for each region.':
    'Watch the two switches flex around sotorasib in a spring model of KRAS G12C.';
  $('measure').textContent=published?'Closest match by region':'RMSD from the first frame';
  $('note').textContent=atomic?'Precomputed playback · 33,573 atoms in the simulation. This short run shows initial relaxation. Use Spring model to generate new motion in your browser.':published?'Select a row to visit its match. Each step shows one sampled structure. Motion between samples is unknown.':
    'Model time only. The springs keep sotorasib attached. These runs explore small fluctuations around one structure.';
  $('legend').replaceChildren(...names.map((name,j)=>{
    const row=document.createElement(published?'button':'div');
    row.className='legend';row.style.setProperty('--c',colors[j]);
    row.innerHTML='<b>'+name+'</b><span>'+ranges[j]+'</span><strong id="r'+j+'"></strong>'+(published?'<em id="m'+j+'"></em>':'');
    if(published)row.onclick=()=>{stop();show(run.matches[index][j])};
    return row;
  }));
  $('slider').max=frames.length-1;
  index=i;plot();show(i);
}
$('plot').onclick=e=>{
  stop();const x=(e.clientX-$('plot').getBoundingClientRect().left-30)/($('plot').clientWidth-33);
  show(Math.round(Math.max(0,Math.min(1,x))*(frames.length-1)));
};
$('play').onclick=()=>timer?stop():start();
$('slider').oninput=e=>{stop();show(Number(e.target.value))};
$('detail').onchange=()=>render(frames[index]);
$('replay').onclick=()=>{show(0);start()};
$('atom').onclick=()=>{select(false,0,0,true);if(!reduced())start()};
$('archive').onclick=()=>select(true,0,2);$('model').onclick=()=>select(false);
$('read').onclick=()=>{$('methods').open=true};
$('coords').onclick=()=>{
  const out={
    source:atomic?'VoGro Labs OpenMM pilot. Initial coordinates adapted from Tatu Pantsar https://doi.org/10.5281/zenodo.3711537 CC BY 4.0':'Tatu Pantsar https://doi.org/10.5281/zenodo.3711537 CC BY 4.0 · selected and aligned by VoGro Labs',
    kind:atomic?'VoGro all-atom pilot · display subset':published?'Published Full snapshots':run.live?'VoGro browser elastic network':'VoGro OpenMM elastic network',
    run:published?number+1:undefined,seed:run.seed,temperature_K:published?undefined:run.kelvin||300,
    time_unit:atomic?'elapsed picoseconds after setup':published?'microseconds':'model picoseconds',times:run.times,
    sites:atomic?run.sites:undefined,
    order:atomic?'Sites are indexed as [zero-based source atom index, residue name, one-based topology residue, atom name, element]. Coordinates in angstroms.':'Indices 0–164 are alpha carbons 2–166, 165–166 are Cys12 CB and SG, 167–207 are sotorasib heavy sites in CMS order.',
    residue_names:data.names,display_bonds:atomic?pilot.bonds:pilot.bonds.filter(([a,b])=>b<208),coords_A:frames
  };
  const a=document.createElement('a');
  a.download=atomic?'KRAS-pilot-sites.json':'KRAS-'+(published?'published-'+(number+1):(run.live?'browser-'+run.kelvin+'K-':'model-')+run.seed)+'.json';
  a.href=URL.createObjectURL(new Blob([JSON.stringify(out)],{type:'application/json'}));a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),5000);
};
$('download').onclick=()=>{
  const csv=[atomic?'elapsed_ps,whole_rmsd_A,i_rmsd_A,ii_rmsd_A,Cys12_SC_A,Mg_oxygen_count_within_2.6_A':published?'snapshot,time_us,whole_min_rmsd_A,i_min_rmsd_A,ii_min_rmsd_A,whole_match,i_match,ii_match':'model_time_ps,whole_rmsd_A,i_rmsd_A,ii_rmsd_A'];
  run.times.forEach((t,i)=>csv.push([...(published?[i+1]:[]),t,...run.rmsd[i],...(atomic?[run.link[i],run.coord[i]]:[]),...(published?run.matches[i].map(n=>n+1):[])].join(',')));
  const a=document.createElement('a');
  a.download=atomic?'KRAS-pilot.csv':'KRAS-'+(published?'published-run-'+(number+1):(run.live?'browser-'+run.kelvin+'K-':'model-')+'seed-'+run.seed)+'.csv';
  a.href=URL.createObjectURL(new Blob([csv.join('\n')+'\n'],{type:'text/csv'}));a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),5000);
};
let resume=false;
function visibility(hidden){
  if(hidden && timer){resume=true;stop()}
  else if(!hidden && resume){resume=false;if(!reduced())start()}
}
document.addEventListener('visibilitychange',()=>visibility(document.hidden));
if(preview)new IntersectionObserver(([entry])=>visibility(!entry.isIntersecting||document.hidden)).observe($('viewport'));
let worker;
function closeSettings(){
  worker?.terminate();worker=null;
  $('settings').hidden=true;$('simulate').setAttribute('aria-expanded',false);
  $('generate').disabled=false;$('seed').disabled=false;$('temp').disabled=false;
  $('progress').textContent='';
}
$('simulate').onclick=()=>{
  if(!$('settings').hidden)return closeSettings();
  stop();$('settings').hidden=false;$('simulate').setAttribute('aria-expanded',true);
  $('seed').value=crypto.getRandomValues(new Uint32Array(1))[0]%99999999+1;
};
$('cancel').onclick=closeSettings;
$('settings').onsubmit=e=>{
  e.preventDefault();stop();
  const seed=Number($('seed').value),kelvin=Number($('temp').value);
  $('generate').disabled=$('seed').disabled=$('temp').disabled=true;
  $('progress').textContent='Starting…';
  function failed(){
    closeSettings();$('settings').hidden=false;$('simulate').setAttribute('aria-expanded',true);
    $('progress').textContent='Run failed. Try another seed or open in Chrome.';
  }
  const url=URL.createObjectURL(new Blob(['('+dynamics.toString()+')()'],{type:'text/javascript'}));
  try{
    worker=new Worker(url);
    worker.onerror=failed;
    worker.onmessage=({data:{progress,result}})=>{
      if(!result){$('progress').textContent=progress+'%';return}
      models[3]=result;select(false,3);start();
    };
    worker.postMessage({seed,kelvin,network,input:data.runs[0].frames[0]});
  }catch{failed()}finally{URL.revokeObjectURL(url)}
};
const preference=matchMedia('(prefers-reduced-motion: reduce)');
const reduced=()=>preference.matches;
preference.addEventListener('change',()=>{if(reduced())stop()});
const params=new URLSearchParams(location.search);
const r=Number(params.get('run')),f=Number(params.get('snapshot'));
if(Number.isInteger(r)&&r>=1&&r<=5&&Number.isInteger(f)&&f>=1&&f<=12)select(true,r-1,f-1);
else if(!preview&&params.has('compare'))$('compare').click();
else if(params.has('simulate')){select(false);$('simulate').click()}
else {
  if(location.hash==='#methods')$('methods').open=true;
  select(false,0,0,true);
  if(!reduced()){
    if(document.hidden)document.addEventListener('visibilitychange',()=>{if(atomic&&!document.hidden)start()},{once:true});
    else start();
  }
}
new ResizeObserver(plot).observe($('plot'));
