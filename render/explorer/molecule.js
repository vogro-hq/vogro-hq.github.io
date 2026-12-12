import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';

const V=T.Vector3, sub=(a,b)=>a.clone().sub(b);
const helices=[[15,26],[65,74],[86,104],[126,138],[151,166]];
const sheets=[[2,9],[38,46],[49,57],[77,83],[111,116],[141,143]];
const inside=(list,r)=>list.find(([a,b])=>r>=a&&r<=b);
const $=id=>document.getElementById(id);

function ribbon(group,preview){
  const n=164*9, sides=14, geometry=new T.BufferGeometry();
  const vertices=new T.Float32BufferAttribute(new Float32Array(3*(n+1)*sides),3);
  const colors=[],indices=[];
  for(let i=0;i<=n;i++){
    const r=2+i/9, switchI=r>=24.5&&r<40.5;
    const c=new T.Color(preview
      ? (switchI?0x526ffa:inside(helices,r)||inside(sheets,r)?0x99aac3:0x63748e)
      : (switchI?0x2548f0:r>=57.5&&r<72.5?0x039989:0x99aec8));
    for(let j=0;j<sides;j++){
      colors.push(c.r,c.g,c.b);
      const a=i*sides+j,b=i*sides+(j+1)%sides;
      if(i<n)indices.push(a,b,b+sides,a,b+sides,a+sides);
    }
  }
  geometry.setIndex(indices);
  geometry.setAttribute('position',vertices);
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  let mesh=new T.Mesh(geometry,new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,shininess:25,specular:0x222732}));
  mesh.frustumCulled=false;
  group.add(mesh);
  return p=>{
    // Smooth the zigzag of beta strands. Fit the ribbon frame from local trace geometry.
    const ca=i=>p[Math.max(0,Math.min(164,i))];
    let centers=[],axes=[],widths=[],thickness=[];
    for(let i=0;i<165;i++){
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
      axes.push(axis);centers.push(center);widths.push(w);thickness.push(t);
    }
    const points=new T.CatmullRomCurve3(centers).getPoints(n);
    let prev;
    for(let i=0;i<=n;i++){
      const a=Math.min(163,Math.floor(i/9)),u=i/9-a,b=a+1;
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
        const point=points[i].clone().addScaledVector(wide,w*Math.cos(theta)).addScaledVector(flat,t*Math.sin(theta));
        vertices.setXYZ(i*sides+j,point.x,point.y,point.z);
      }
    }
    vertices.needsUpdate=true;
    geometry.computeVertexNormals();
  };
}

export function molecule(bonds,pilot){
  const container=$('viewport'),canvas=container.querySelector('canvas');
  if(!canvas.getContext('webgl2',{antialias:true,alpha:true})){
    $('error').hidden=false;
    return ()=>{};
  }
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-25,25,25,-25,.1,300);
  const group=new T.Group();
  scene.add(group,new T.HemisphereLight(0xffffff,0xc4d1f4,1.47));
  for(const [x,y,z,k] of [[6,8,7,2.25],[-6,-2,5,.85],[1,5,-8,1.25]]){
    const lamp=new T.DirectionalLight(0xffffff,k);lamp.position.set(x,y,z);scene.add(lamp);
  }
  camera.position.set(10,-68,78);
  const preview=document.documentElement.classList.contains('preview');
  if(preview){
    // Align this view with the 6OIM-based orientation in render/prepare.py and render.py.
    camera.up.set(.881288,.014498,-.472357).normalize();
    camera.position.set(40.5864,48.8806,77.2233);
    group.position.set(.242086,-.872272,.424895).multiplyScalar(1.95).addScaledVector(camera.up,.6);
  }
  camera.lookAt(0,0,0);
  const orbit=new OrbitControls(camera,canvas);
  if(preview){
    orbit.enableZoom=false;
    canvas.style.touchAction='pan-y';
  }
  orbit.enablePan=false;orbit.minZoom=.65;orbit.maxZoom=3.8;orbit.rotateSpeed=.72;
  orbit.saveState();
  const updateRibbon=ribbon(group,preview);
  const sphere=new T.SphereGeometry(1,20,14),stick=new T.CylinderGeometry(.18,.18,1,12);
  const metal=color=>new T.MeshPhongMaterial({color,shininess:35,specular:0x4f381a});
  const orange=metal(0xff8811),sulfur=metal(0xffc128),carbon=metal(0x607899);
  const add=(geo,mat)=>{const m=new T.Mesh(geo,mat);group.add(m);return m};
  const balls=Array.from({length:43},(_,i)=>add(sphere,i===0?carbon:i===1?sulfur:orange));
  const sticks=bonds.map(([a,b])=>add(stick,b<=166?carbon:orange));
  if(preview)for(const m of [...balls,...sticks])m.visible=false;
  // Only the all-atom trajectory has nucleotide, ion, water and side-chain coordinates.
  const extra=new T.Group();extra.visible=false;group.add(extra);
  const violet=metal(0x924dd4),green=metal(0x46b641),red=metal(0xe64b57);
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
  let frame=null,W,H;
  function draw(){
    if(!frame||!W)return;
    renderer.render(scene,camera);
    if(preview)return;
    const pin=(name,c,index,left,y)=>{
      const point=frame[index].clone().project(camera);
      const px=(point.x+1)*W/2,py=(1-point.y)*H/2;
      let x=left?8:W-8,mid=x+(left?1:-1)*Math.min(96,W*.21);
      return '<g fill="'+c+'"><path d="M'+x+' '+y+'H'+mid+'L'+px+' '+py+'" stroke="'+c+'" fill="none" stroke-width="1.2"/><circle cx="'+px+'" cy="'+py+'" r="3.5" stroke="white"/><text x="'+x+'" y="'+(y-7)+'" text-anchor="'+(left?'start':'end')+'">'+name+'</text></g>';
    };
    $('pins').innerHTML=camera.zoom>1.1||camera.position.clone().normalize().dot(orbit.position0.clone().normalize())<.94?'':
      pin('Switch II','#007d76',63,true,H*.21)+pin('Switch I','#2548e2',31,false,H*.32)+pin('Sotorasib','#af4b00',178,true,H*.83)+
      (extra.visible?pin('GDP','#7540b7',222,false,H*.77):'');
  }
  function resize(){
    W=container.clientWidth;H=container.clientHeight;
    const v=preview?Math.max(22.6,22.5*H/W):Math.max(23.5,24*H/W);
    camera.left=-v*W/H;camera.right=-camera.left;camera.top=v;camera.bottom=-v;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
    renderer.setSize(W,H,false);draw();
  }
  orbit.addEventListener('change',draw);
  const zoom=factor=>{camera.zoom=T.MathUtils.clamp(camera.zoom*factor,.65,3.8);camera.updateProjectionMatrix();draw()};
  let rotation;
  function stopRotation(){
    cancelAnimationFrame(rotation);
    orbit.autoRotate=false;
    $('rotate').setAttribute('aria-pressed','false');
  }
  if(preview){
    $('rotate').onclick=()=>{
      if(orbit.autoRotate)return stopRotation();
      orbit.autoRotate=true;
      orbit.autoRotateSpeed=1.4;
      $('rotate').setAttribute('aria-pressed','true');
      let last=performance.now();
      function tick(t){
        orbit.update(Math.min(.05,(t-last)/1000));
        last=t;
        rotation=requestAnimationFrame(tick);
      }
      rotation=requestAnimationFrame(tick);
    };
    orbit.addEventListener('start',stopRotation);
    new IntersectionObserver(([entry])=>{if(!entry.isIntersecting)stopRotation()}).observe(container);
    $('zoom').onclick=()=>zoom(camera.zoom>=1.85?1/camera.zoom:1.25);
  }
  $('reset').onclick=()=>{stopRotation();orbit.reset();draw()};
  $('plus').onclick=()=>zoom(1.25);$('minus').onclick=()=>zoom(.8);
  canvas.onkeydown=e=>{
    if(['+','=','-'].includes(e.key))zoom(e.key==='-'?.8:1.25);
    else if(e.key.startsWith('Arrow')){
      const axis=new V(...(['ArrowLeft','ArrowRight'].includes(e.key)?[0,1,0]:[1,0,0])).applyQuaternion(camera.quaternion);
      camera.position.applyAxisAngle(axis,['ArrowLeft','ArrowUp'].includes(e.key)?.12:-.12);orbit.update();
    }else return;
    e.preventDefault();
  };
  new ResizeObserver(resize).observe(container);resize();
  return coords=>{
    frame=coords.map(v=>new V(...v));updateRibbon(frame);
    if(preview){draw();return}
    extra.visible=frame.length===pilot.count;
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
    balls.forEach((m,i)=>{m.position.copy(frame[i+165]);m.scale.setScalar(i===1?.62:.415)});
    bonds.forEach(([a,b],i)=>{
      const m=sticks[i],v=sub(frame[b],frame[a]);
      m.position.copy(frame[a]).lerp(frame[b],.5);m.scale.y=v.length();
      m.quaternion.setFromUnitVectors(new V(0,1,0),v.normalize());
    });
    draw();
  };
}
