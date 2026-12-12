import {molecule} from './molecule.js';
import {dynamics} from './dynamics.js';
import network from './springs.json';
import data from './data.json';
import models from './models.json';

const $=id=>document.getElementById(id);
const render=molecule(data.bonds);
const colors=['#637995','#2548e2','#00857a'];
const names=['Whole protein','Switch I','Switch II'];
const ranges=['2–166','25–40','58–72'];
let published=false,run,number,index,timer,frames;
function unpack(r){
  if(r.frames)return r.frames;
  const bytes=Uint8Array.from(atob(r.packed),c=>c.charCodeAt(0));
  const values=new DataView(bytes.buffer);
  let pos=0;
  r.frames=r.times.map(()=>Array.from({length:208},()=>Array.from({length:3},()=>{
    const v=values.getInt16(pos,true);pos+=2;return v/1000;
  })));
  return r.frames;
}
function plot(){
  const max=Math.max(published?1:1.6, Math.ceil(Math.max(...run.rmsd.flat())*(published?1:5))/(published?1:5));
  const W=$('plot').clientWidth-33,x=i=>30+i*W/(frames.length-1),y=v=>92-v/max*81;
  const label=(x,y,s,anchor='start')=>'<text x="'+x+'" y="'+y+'" fill="#506079" font-size="11" text-anchor="'+anchor+'">'+s+'</text>';
  let html='';
  for(const v of [0,max/2,max]){
    html+='<path stroke="#d7dfe9" d="M30 '+y(v)+'h'+W+'"/>'+label(1,y(v)+3,v);
  }
  html+=label(30,109,published?'Snapshot 1':'0 ps')+label(W+30,109,published?'12':run.live?'100 ps':'1,000 ps','end');
  colors.forEach((color,j)=>{
    if(published){
      html+=run.rmsd.map((row,i)=>'<circle cx="'+x(i)+'" cy="'+y(row[j])+'" r="3.4" fill="'+color+'"/>').join('');
    }else{
      html+='<polyline fill="none" stroke="'+color+'" stroke-width="1.4" stroke-linejoin="round" points="'+run.rmsd.map((row,i)=>x(i)+','+y(row[j])).join(' ')+'"/>';
    }
  });
  $('plot').innerHTML=html+'<path id="cursor" stroke="#101d32" stroke-dasharray="3 2" d="M0 4V94"/>';
  $('plot').setAttribute('aria-label',published?'RMSD of the closest match per snapshot, in ångströms':'RMSD from the initial shape over model time, in ångströms');
  marker();
}
function marker(){
  $('cursor').setAttribute('transform','translate('+(30+index/ (frames.length-1)*($('plot').clientWidth-33))+',0)');
}
function show(i){
  index=i;
  $('slider').value=i;
  $('slider').style.setProperty('--t',100*i/(frames.length-1)+'%');
  $('time').textContent=published?run.times[i].toFixed(2)+' μs':run.times[i]+' ps';
  $('slider').setAttribute('aria-valuetext',$('time').textContent);
  $('meta').textContent=published?'Run '+(number+1)+' · Snapshot '+(i+1)+' of 12 · T. Pantsar, 2020':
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
  if(index===frames.length-1)show(0);
  $('play').classList.add('on');$('play').setAttribute('aria-label','Pause');
  function step(){
    timer=setTimeout(()=>{
      show(index+1);
      if(index===frames.length-1)stop();else step();
    },(published?1200:95)/Number($('speed').value));
  }
  step();
}
function select(isPublished,n=0,i=0){
  stop();closeSettings();published=isPublished;$('simulate').hidden=published;number=n;
  const runs=published?data.runs:models;
  run=runs[n];frames=unpack(run);
  $('model').setAttribute('aria-pressed',!published);
  $('archive').setAttribute('aria-pressed',published);
  $('heading').textContent=published?'Published run':run.live?'Your run':'Model run';
  $('runs').replaceChildren(...runs.map((r,k)=>{
    const b=document.createElement('button');b.textContent=r.live?'★':k+1;
    b.setAttribute('aria-label',r.live?'Your custom run':'Run '+(k+1));b.setAttribute('aria-pressed',n===k);
    b.onclick=()=>{select(published,k,index);$('runs').children[k].focus({preventScroll:true})};
    return b;
  }));
  $('desc').textContent=published?'Which other snapshot looks most like this one? Compare the closest matches for each region.':
    'Watch the two switches flex around sotorasib in a spring model of KRAS G12C.';
  $('measure').textContent=published?'Closest match by region':'RMSD from the starting shape';
  $('note').textContent=published?'Select a row to visit its match. Each step shows one sampled structure. Motion between samples is unknown.':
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
$('archive').onclick=()=>select(true,0,2);$('model').onclick=()=>select(false);
$('read').onclick=()=>{$('methods').open=true};
$('coords').onclick=()=>{
  const out={
    source:'Tatu Pantsar https://doi.org/10.5281/zenodo.3711537 CC BY 4.0 · selected and aligned by VoGro Labs',
    kind:published?'Published Full snapshots':run.live?'VoGro browser elastic network':'VoGro OpenMM elastic network',
    run:published?number+1:undefined,seed:run.seed,temperature_K:published?undefined:run.kelvin||300,
    time_unit:published?'microseconds':'model picoseconds',times:run.times,
    order:'Indices 0–164 are alpha carbons 2–166, 165–166 are Cys12 CB and SG, 167–207 are sotorasib heavy sites in CMS order.',
    residue_names:data.names,display_bonds:data.bonds,coords_A:frames
  };
  const a=document.createElement('a');
  a.download='KRAS-'+(published?'published-'+(number+1):(run.live?'browser-'+run.kelvin+'K-':'model-')+run.seed)+'.json';
  a.href=URL.createObjectURL(new Blob([JSON.stringify(out)],{type:'application/json'}));a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),5000);
};
$('download').onclick=()=>{
  const csv=[published?'snapshot,time_us,whole_min_rmsd_A,i_min_rmsd_A,ii_min_rmsd_A,whole_match,i_match,ii_match':'model_time_ps,whole_rmsd_A,i_rmsd_A,ii_rmsd_A'];
  run.times.forEach((t,i)=>csv.push([...(published?[i+1]:[]),t,...run.rmsd[i],...(published?run.matches[i].map(n=>n+1):[])].join(',')));
  const a=document.createElement('a');
  a.download='KRAS-'+(published?'published-run-'+(number+1):(run.live?'browser-'+run.kelvin+'K-':'model-')+'seed-'+run.seed)+'.csv';
  a.href=URL.createObjectURL(new Blob([csv.join('\n')+'\n'],{type:'text/csv'}));a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),5000);
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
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
const params=new URLSearchParams(location.search);
const r=Number(params.get('run')),f=Number(params.get('snapshot'));
if(Number.isInteger(r)&&r>=1&&r<=5&&Number.isInteger(f)&&f>=1&&f<=12)select(true,r-1,f-1);
else select(false);
new ResizeObserver(plot).observe($('plot'));
