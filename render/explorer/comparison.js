import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {MarchingCubes} from 'three/addons/objects/MarchingCubes.js';
import {ribbon} from './molecule.js';
import {drugs,center,size} from './comparison.json';

const $=id=>document.getElementById(id);
const V=T.Vector3;
const decode=str=>new DataView(Uint8Array.from(atob(str),c=>c.charCodeAt(0)).buffer);

function trace(str){
  const bytes=decode(str),coord=i=>bytes.getInt16(i,true)/10;
  return Array.from({length:164},(_,i)=>new V(coord(i*6),coord(i*6+2),coord(i*6+4)));
}

// Reconstruct a smoothed rendering from runs of occupied voxels, independent of the distance calculation.
function surface(scene,color){
  const mat=new T.MeshPhongMaterial({color,shininess:36,specular:0x534e4c});
  const mesh=new MarchingCubes(size,mat,false,false,12000);
  mesh.scale.setScalar(size/2);
  mesh.position.set(...center);
  mesh.isolation=.45;
  mesh.frustumCulled=false;
  scene.add(mesh);
  return str=>{
    const spans=decode(str);
    mesh.reset();
    for(let i=0;i<spans.byteLength;i+=4)
      mesh.field.fill(1,spans.getUint16(i,true),spans.getUint16(i+2,true));
    mesh.blur(.72);
    mesh.update();
  };
}

function panel(drug,camera,draw){
  const el=document.createElement('article'),tab=document.createElement('button');
  el.className='cmp-pane';
  el.innerHTML='<div class="cmp-title"><h2>'+drug.name+'</h2><span></span></div>'+
    '<canvas tabindex="0" aria-label="'+drug.name+' bound to KRAS. Drag or use arrow keys to rotate all views."></canvas>'+
    '<div class="cmp-readout"><span>Distance to Lys16</span><b></b></div>';
  tab.innerHTML=drug.name+'<span></span>';
  $('cmp-panes').append(el);$('cmp-tabs').append(tab);
  const canvas=el.querySelector('canvas');
  let renderer,ligand,lys,backbone,points;
  const scene=new T.Scene();
  if(canvas.getContext('webgl2',{antialias:true,alpha:true})){
    renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
    renderer.setPixelRatio(Math.min(devicePixelRatio,2));
    scene.fog=new T.Fog(0x101b2b,93,127);
    scene.add(new T.HemisphereLight(0xfffaff,0xbccded,1.34));
    for(const [x,y,z,k] of [[-5,-5,6,2.2],[1,6,-1,1.6],[4,-2,-4,.85]]){
      const light=new T.DirectionalLight(0xffffff,k);light.position.set(x,y,z);scene.add(light);
    }
    const group=new T.Group();scene.add(group);
    backbone=ribbon(group,164);
    ligand=surface(scene,0xffce29);lys=surface(scene,0xff88bd);
  }else{
    $('cmp-error').hidden=false;
    canvas.hidden=true;
  }
  const orbit=new OrbitControls(camera,canvas);
  orbit.enablePan=false;orbit.minZoom=.65;orbit.maxZoom=4;orbit.rotateSpeed=.8;
  orbit.addEventListener('change',draw);
  canvas.onkeydown=e=>{
    if(!e.key.startsWith('Arrow'))return;
    e.preventDefault();
    const axis=new V(...(['ArrowLeft','ArrowRight'].includes(e.key)?[0,1,0]:[1,0,0])).applyQuaternion(camera.quaternion);
    camera.position.sub(orbit.target).applyAxisAngle(axis,['ArrowLeft','ArrowUp'].includes(e.key)?.12:-.12).add(orbit.target);
    orbit.update();
  };
  new ResizeObserver(draw).observe(canvas);
  return {
    tab,orbit,
    activate(active){
      el.classList.toggle('active',active);
      tab.setAttribute('aria-pressed',active);
    },
    load(run,index,focus){
      const {run:label,samples}=drug.runs[run],s=samples[index];
      el.querySelector('.cmp-title span').textContent='Run '+label+' · '+(s.ns/1000).toFixed(3)+' μs';
      el.querySelector('b').textContent=tab.querySelector('span').textContent=s.distance.toFixed(2)+' Å';
      points=trace(s.trace);
      if(renderer){ligand(s.ligand);lys(s.lys);backbone(points,focus-2)}
    },
    aim(focus){
      const region=focus===2?points.slice(23,39):points.slice(56,71);
      return region.reduce((v,p)=>v.add(p),new V()).divideScalar(region.length);
    },
    render(){
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(!renderer||!w||!h||!points)return;
      if(canvas.width!==Math.floor(w*renderer.getPixelRatio())||canvas.height!==Math.floor(h*renderer.getPixelRatio()))
        renderer.setSize(w,h,false);
      const half=Math.max(24.5,25*h/w);
      camera.left=-half*w/h;camera.right=-camera.left;camera.top=half;camera.bottom=-half;
      camera.updateProjectionMatrix();renderer.render(scene,camera);
    }
  };
}

export function comparison(){
  const camera=new T.OrthographicCamera(-25,25,25,-25,.1,300);
  const front=new V(38,-91,18);
  camera.position.copy(front);camera.up.set(.65,-.32,-.76).normalize();
  camera.lookAt(0,0,0);camera.up.set(0,1,0).applyQuaternion(camera.quaternion);
  let focus=0,run=0,index=0,timer;
  const draw=()=>views.forEach(view=>view.render());
  const views=drugs.map(d=>panel(d,camera,draw));
  const focusButtons=document.querySelectorAll('.cmp-focus button');
  function selectTab(i){
    views.forEach((view,j)=>view.activate(i===j));draw();
  }
  views.forEach((view,i)=>view.tab.onclick=()=>selectTab(i));
  selectTab(0);
  function show(){
    views.forEach(view=>view.load(run,index,focus));
    $('cmp-index').textContent='Snapshot '+(index+1)+' / 12';
    $('cmp-slider').value=index+1;
    draw();
  }
  // All panels share a single camera and rotation center, including after switching mobile tabs.
  function frame(id){
    focus=id;
    focusButtons.forEach((b,i)=>b.setAttribute('aria-pressed',i===id));
    const target=id===0?new V():id===1?new V(-2,-8,6):
      views.reduce((v,view)=>v.add(view.aim(id)),new V()).divideScalar(views.length);
    camera.position.copy(front).add(target);
    camera.zoom=[1,1.85,1.55,1.65][id];
    views.forEach(view=>view.orbit.target.copy(target));
    camera.lookAt(target);
    show();
  }
  focusButtons.forEach((b,i)=>b.onclick=()=>frame(i));
  $('cmp-reset').onclick=()=>frame(0);
  function zoom(factor){
    camera.zoom=T.MathUtils.clamp(camera.zoom*factor,.65,4);draw();
  }
  $('cmp-minus').onclick=()=>zoom(.8);$('cmp-plus').onclick=()=>zoom(1.25);
  function stop(){
    clearInterval(timer);timer=null;
    $('cmp-play').setAttribute('aria-pressed','false');
    $('cmp-play').setAttribute('aria-label','Play snapshots');
  }
  $('cmp-play').onclick=()=>{
    if(timer)return stop();
    if(index===11){index=0;show()}
    $('cmp-play').setAttribute('aria-pressed','true');
    $('cmp-play').setAttribute('aria-label','Pause snapshots');
    timer=setInterval(()=>{index++;show();if(index===11)stop()},1200);
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  $('cmp-slider').oninput=e=>{stop();index=Number(e.target.value)-1;show()};
  drugs[0].runs.forEach((_,i)=>{
    const opt=document.createElement('option');
    opt.value=i;opt.textContent=drugs.map(d=>d.runs[i].run).join(' / ');
    $('cmp-run').append(opt);
  });
  $('cmp-run').onchange=e=>{stop();run=Number(e.target.value);show()};
  function counts(){
    const limit=Number($('cmp-cutoff').value);
    $('cmp-counts').innerHTML=drugs.map(d=>{
      const samples=d.runs.flatMap(r=>r.samples);
      const n=samples.filter(s=>s.distance<=limit).length;
      return '<tr><td>'+d.name+'</td><td>'+n+' / '+samples.length+'</td></tr>';
    }).join('');
  }
  $('cmp-cutoff').onchange=counts;counts();
  $('cmp-read').onclick=()=>{$('methods').open=true};
  $('cmp-download').onclick=()=>{
    const rows=['drug,run,anchor,time_ns,min_distance_A'];
    for(const d of drugs)for(const r of d.runs)
      r.samples.forEach((s,i)=>rows.push([d.name.toLowerCase(),r.run,i+1,s.ns,s.distance].join(',')));
    const a=document.createElement('a');
    a.download='lys16-distances.csv';
    a.href=URL.createObjectURL(new Blob([rows.join('\n')+'\n'],{type:'text/csv'}));
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
  };
  if(!$('cmp-error').hidden){
    document.querySelectorAll('.cmp-focus button,.cmp-camera button').forEach(button=>button.disabled=true);
  }
  show();
  return {stop,draw};
}
