import * as T from 'three';
import {envelope} from './envelope.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';

const V=T.Vector3, sub=(a,b)=>a.clone().sub(b);
const helices=[[15,26],[65,74],[86,104],[126,138],[151,166]];
const sheets=[[2,9],[38,46],[49,57],[77,83],[111,116],[141,143]];
const inside=(list,r)=>list.find(([a,b])=>r>=a&&r<=b);
const $=id=>document.getElementById(id);

export function ribbon(group,count=165){
  const n=(count-1)*9, sides=14, geometry=new T.BufferGeometry();
  const vertices=new T.Float32BufferAttribute(new Float32Array(3*(n+1)*sides),3);
  const normals=vertices.clone();
  const colors=[],indices=[];
  for(let i=0;i<=n;i++){
    const c=new T.Color(0xadbcd2);
    for(let j=0;j<sides;j++){
      colors.push(c.r,c.g,c.b);
      const a=i*sides+j,b=i*sides+(j+1)%sides;
      if(i<n)indices.push(a,b,b+sides,a,b+sides,a+sides);
    }
  }
  geometry.setIndex(indices);
  geometry.setAttribute('position',vertices);
  geometry.setAttribute('normal',normals);
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  let mesh=new T.Mesh(geometry,new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,shininess:30,specular:0x636b7d}));
  mesh.frustumCulled=false;
  group.add(mesh);
  const palette=[0xb8c6d9,0x8397b4,0x4771ff,0x5beada,0x385ede,0x3ec4bb].map(hex=>new T.Color(hex));
  let last=-1;
  return (p,focus)=>{
    if(focus!==last){
      const attr=geometry.attributes.color;
      for(let i=0;i<=n;i++){
        const r=2+i/9, sw1=r>=24.5&&r<40.5,sw2=r>=57.5&&r<72.5;
        const c=palette[sw1?(focus===0?2:4):sw2?(focus===1?3:5):inside(helices,r)||inside(sheets,r)?0:1];
        for(let j=0;j<sides;j++)attr.setXYZ(i*sides+j,c.r,c.g,c.b);
      }
      attr.needsUpdate=true;
      last=focus;
    }
    // Smooth the zigzag of beta strands. Fit the ribbon frame from local trace geometry.
    const ca=i=>p[Math.max(0,Math.min(count-1,i))];
    let centers=[],axes=[],widths=[],thickness=[];
    for(let i=0;i<count;i++){
      const r=i+2,h=inside(helices,r),s=inside(sheets,r);
      let center=p[i].clone(),w=.365,t=.365,axis;
      if(h){
        const a=Math.max(i-2,h[0]-2), b=Math.min(i+2,h[1]-2);
        const first=Math.max(h[0]-2,Math.min(i-2,h[1]-6));
        axis=sub(ca(first+4),ca(first)).addScaledVector(sub(ca(first+3),ca(first)) ,.5);
        w=Math.min(1.38,.63+Math.min(i-a,b-i)*.65); t=.255;
        center.multiplyScalar(.84).addScaledVector(ca(i-1),.08).addScaledVector(ca(i+1),.08);
      }else if(s){
        const j=Math.max(1,Math.min(i,163));
        axis=sub(ca(j),ca(j-1)).cross(sub(ca(j+1),ca(j)));
        w=r===s[1]?.32:r===s[1]-1?1.85:1.13;t=.24;
        center.multiplyScalar(.5).addScaledVector(ca(i-1),.25).addScaledVector(ca(i+1),.25);
      }else{
        axis=axes[i-1]?.clone()||new V(0,1,0);
      }
      axis.normalize();
      if(i&&axis.dot(axes[i-1])<0)axis.negate();
      const selected=(focus===0&&r>=25&&r<=40)||(focus===1&&r>=58&&r<=72);
      axes.push(axis);centers.push(center);widths.push(selected?w*1.12:w);thickness.push(selected?t*1.15:t);
    }
    const points=new T.CatmullRomCurve3(centers).getPoints(n);
    let prev;
    for(let i=0;i<=n;i++){
      const a=Math.min(count-2,Math.floor(i/9)),u=i/9-a,b=a+1;
      const tangent=sub(points[Math.min(i+1,n)],points[Math.max(i-1,0)]).normalize();
      const wide=axes[a].clone().lerp(axes[b],u).projectOnPlane(tangent);
      if(wide.length()<.05)wide.copy(prev||new V(1,0,0)).projectOnPlane(tangent);
      wide.normalize();
      if(prev&&prev.dot(wide)<0)wide.negate();
      prev=wide;
      const flat=tangent.clone().cross(wide).normalize();
      const w=T.MathUtils.lerp(widths[a],widths[b],u),t=T.MathUtils.lerp(thickness[a],thickness[b],u);
      for(let j=0;j<sides;j++){
        const theta=j*Math.PI*2/sides;
        const cs=Math.cos(theta),sn=Math.sin(theta);
        const point=points[i].clone().addScaledVector(wide,w*cs).addScaledVector(flat,t*sn);
        const normal=wide.clone().multiplyScalar(cs/w).addScaledVector(flat,sn/t).normalize();
        normals.setXYZ(i*sides+j,normal.x,normal.y,normal.z);
        vertices.setXYZ(i*sides+j,point.x,point.y,point.z);
      }
    }
    vertices.needsUpdate=true;
    normals.needsUpdate=true;
  };
}

export function molecule(bonds,pilot){
  const container=$('viewport'),canvas=container.querySelector('canvas');
  if(!canvas.getContext('webgl2',{antialias:true,alpha:true})){
    $('error').hidden=false;
    document.querySelectorAll('.stage button, #detail').forEach(el=>el.disabled=true);
    canvas.tabIndex=-1;
    return ()=>{};
  }
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-25,25,25,-25,.1,300);
  scene.fog=new T.Fog(0x111e33,89,127);
  const group=new T.Group();
  scene.add(group,new T.HemisphereLight(0xffffff,0xc4d1f4,.96));
  for(const [x,y,z,k] of [[6,8,7,2.25],[-6,-2,5,.85],[1,5,-8,1.25]]){
    const lamp=new T.DirectionalLight(0xffffff,k);lamp.position.set(x,y,z);scene.add(lamp);
  }
  const keyLight=new T.DirectionalLight(0xfffaff,1.45);
  keyLight.position.set(-4,6,8);
  camera.add(keyLight);scene.add(camera);
  const preview=document.documentElement.classList.contains('preview');
  // Look into the inhibitor pocket, with Switch I at left and Switch II at right.
  camera.position.set(-24,-92,27);
  camera.up.set(.65,-.32,-.76).normalize();
  camera.lookAt(0,0,0);
  camera.up.set(0,1,0).applyQuaternion(camera.quaternion);
  const front=camera.position.clone();
  const orbit=new OrbitControls(camera,canvas);
  orbit.enablePan=false;orbit.minZoom=.65;orbit.maxZoom=3.8;orbit.rotateSpeed=.72;
  if(preview){orbit.enableZoom=false;canvas.style.touchAction='pan-y'}
  function centerView(){
    // Center the initial trace once so playback never moves the camera.
    const center=new V();
    for(const axis of [new V(1,0,0),new V(0,1,0)]){
      axis.applyQuaternion(camera.quaternion);
      const positions=frame.slice(0,165).map(p=>p.dot(axis));
      center.addScaledVector(axis,(Math.min(...positions)+Math.max(...positions))/2);
    }
    camera.position.add(center);orbit.target.copy(center);orbit.update();orbit.saveState();
  }
  const updateRibbon=ribbon(group);
  const shell=envelope(group);
  const sphere=new T.SphereGeometry(1,20,14),stick=new T.CylinderGeometry(.205,.205,1,12);
  const metal=color=>new T.MeshPhongMaterial({color,shininess:36,specular:0x41404a});
  const elements={C:metal(0xffdf39),N:metal(0x4154ed),S:metal(0xff9f20),O:metal(0xff4338),F:metal(0x88e7b1)};
  const anchor=metal(0x8ea2bc);
  const atomMaterial=i=>i<166?anchor:elements[pilot.sites[i][4]];
  const add=(geo,mat)=>{const m=new T.Mesh(geo,mat);group.add(m);return m};
  const balls=Array.from({length:43},(_,i)=>add(sphere,atomMaterial(i+165)));
  const sticks=bonds.map(([a,b])=>[add(stick,atomMaterial(a)),add(stick,atomMaterial(b))]);
  // Only the all-atom trajectory has nucleotide, ion, water and side-chain coordinates.
  const extra=new T.Group();extra.visible=false;group.add(extra);
  const violet=metal(0xb782ef),green=metal(0x73c859),red=metal(0xfb6463);
  const extraMesh=(geo,mat)=>{const m=new T.Mesh(geo,mat);extra.add(m);return m};
  const sites=Array.from({length:33},(_,i)=>extraMesh(sphere,i<28?violet:i===28?green:red));
  const nucleotide=pilot.bonds.filter(([a,b])=>a>=208&&b<236);
  const rods=nucleotide.map(()=>extraMesh(stick,violet));
  const protein=pilot.bonds.filter(([a,b])=>b>=241);
  const lines=new T.InstancedMesh(new T.CylinderGeometry(.075,.075,1,6),new T.MeshPhongMaterial({color:0x8799ae}),protein.length);
  lines.frustumCulled=false;extra.add(lines);
  function rod(m,a,b){
    const v=sub(b,a);
    m.position.copy(a).lerp(b,.5);m.scale.y=v.length();
    m.quaternion.setFromUnitVectors(new V(0,1,0),v.normalize());
  }
  let frame=null,W,H,focus=0,rotation,transition;
  function draw(){
    if(frame&&W&&H)renderer.render(scene,camera);
  }
  function resize(){
    W=container.clientWidth;H=container.clientHeight;
    if(!W||!H)return;
    const v=Math.max(24.9,25.8*H/W);
    camera.left=-v*W/H;camera.right=-camera.left;camera.top=v;camera.bottom=-v;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
    renderer.setSize(W,H,false);draw();
  }
  orbit.addEventListener('change',draw);
  const zoom=factor=>{
    cancelAnimationFrame(transition);
    camera.zoom=T.MathUtils.clamp(camera.zoom*factor,.65,3.8);
    camera.updateProjectionMatrix();draw();
  };
  function stopRotation(){
    cancelAnimationFrame(rotation);
    orbit.autoRotate=false;
    $('rotate').setAttribute('aria-pressed','false');
  }
  $('rotate').onclick=()=>{
    if(orbit.autoRotate)return stopRotation();
    cancelAnimationFrame(transition);
    orbit.autoRotate=true;
    orbit.autoRotateSpeed=1.4;
    $('rotate').setAttribute('aria-pressed','true');
    let last=performance.now();
    function tick(t){
      orbit.update(Math.min(.05,(t-last)/1000));
      last=t;rotation=requestAnimationFrame(tick);
    }
    rotation=requestAnimationFrame(tick);
  };
  $('shell').onclick=()=>{
    shell.mesh.visible=!shell.mesh.visible;
    $('shell').setAttribute('aria-pressed',shell.mesh.visible);
    shell.update(frame);draw();
  };
  orbit.addEventListener('start',()=>{stopRotation();cancelAnimationFrame(transition)});
  new IntersectionObserver(([entry])=>{if(!entry.isIntersecting)stopRotation()}).observe(container);
  const regions=[
    {label:'Switch I (25–40)',start:23,end:39,zoom:1.55},
    {label:'Switch II (58–72)',start:56,end:71,zoom:1.65},
    {label:'Sotorasib · Cys12',start:167,end:208,zoom:2.15}
  ];
  const buttons=document.querySelectorAll('[data-region]');
  function choose(id){
    focus=id;
    $('selection').textContent=regions[id].label;
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',i===id));
    if(preview)window.frameElement?.dispatchEvent(new CustomEvent('regionchange',{detail:id}));
    updateRibbon(frame,focus);
  }
  function moveTo(id){
    stopRotation();cancelAnimationFrame(transition);
    choose(id);
    const region=regions[id];
    const aim=new V();
    for(let i=region.start;i<region.end;i++)aim.add(frame[i]);
    aim.divideScalar(region.end-region.start);
    // Bring the pocket back into view after a drag has turned it away.
    const initial=orbit.target.clone(),z=camera.zoom;
    const offset=sub(camera.position,initial);
    const toFront=new T.Quaternion().setFromUnitVectors(offset.clone().normalize(),front.clone().normalize());
    const duration=matchMedia('(prefers-reduced-motion: reduce)').matches?0:430;
    const start=performance.now();
    function move(t){
      const u=duration?Math.min(1,Math.max(0,(t-start)/duration)):1;
      const ease=u*u*(3-2*u);
      const next=initial.clone().lerp(aim,ease);
      camera.position.copy(offset).applyQuaternion(new T.Quaternion().slerp(toFront,ease)).add(next);
      orbit.target.copy(next);
      camera.zoom=T.MathUtils.lerp(z,region.zoom,ease);
      camera.updateProjectionMatrix();orbit.update();
      if(u<1)transition=requestAnimationFrame(move);
    }
    move(start);
  }
  buttons.forEach((b,i)=>b.onclick=()=>moveTo(i));
  $('reset').onclick=()=>{
    stopRotation();cancelAnimationFrame(transition);choose(0);orbit.reset();draw();
  };
  $('plus').onclick=()=>zoom(1.25);$('minus').onclick=()=>zoom(.8);
  canvas.onkeydown=e=>{
    cancelAnimationFrame(transition);
    if(['+','=','-'].includes(e.key))zoom(e.key==='-'?.8:1.25);
    else if(e.key.startsWith('Arrow')){
      const axis=new V(...(['ArrowLeft','ArrowRight'].includes(e.key)?[0,1,0]:[1,0,0])).applyQuaternion(camera.quaternion);
      camera.position.sub(orbit.target).applyAxisAngle(axis,['ArrowLeft','ArrowUp'].includes(e.key)?.12:-.12).add(orbit.target);orbit.update();
    }else return;
    e.preventDefault();
  };
  new ResizeObserver(resize).observe(container);resize();
  return coords=>{
    const first=!frame;
    frame=coords.map(v=>new V(...v));
    if(first)centerView();
    updateRibbon(frame,focus);
    shell.update(frame);
    extra.visible=!preview&&frame.length===pilot.count;
    if(extra.visible){
      sites.forEach((m,i)=>{m.position.copy(frame[208+i]);m.scale.setScalar(i<28?.38:i===28?.82:.4)});
      nucleotide.forEach(([a,b],i)=>rod(rods[i],frame[a],frame[b]));
      lines.visible=$('detail').checked;
      if(lines.visible){
        const obj=new T.Object3D();
        protein.forEach(([a,b],i)=>{rod(obj,frame[a],frame[b]);obj.updateMatrix();lines.setMatrixAt(i,obj.matrix)});
        lines.instanceMatrix.needsUpdate=true;
      }
    }
    balls.forEach((m,i)=>{m.position.copy(frame[i+165]);m.scale.setScalar(i===1?.59:.39)});
    bonds.forEach(([a,b],i)=>{
      const mid=frame[a].clone().lerp(frame[b],.5);
      rod(sticks[i][0],frame[a],mid);
      rod(sticks[i][1],mid,frame[b]);
    });
    draw();
  };
}
