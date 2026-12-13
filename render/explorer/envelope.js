import * as T from 'three';
import {MarchingCubes} from 'three/addons/objects/MarchingCubes.js';

// A visual guide to the fold, shared by all three models. The only complete
// protein trace common to these trajectories is the 165 C-alpha positions.
// Rebuild the isosurface from that trace on each displayed frame.
export function envelope(group) {
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `
      varying vec3 n;
      void main(){
        n = normalMatrix * normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 n;
      void main(){
        vec3 N=normalize(n);
        float edge=pow(1.-abs(N.z),1.45);
        float light=clamp(dot(N,normalize(vec3(-.5,.8,.6))),0.,1.);
        vec3 tint=mix(vec3(.21,.32,.52),vec3(.72,.85,1.),light*.58+edge*.42);
        gl_FragColor=vec4(tint,.046+.118*light+.32*edge);
      }`
  });
  const size=62, side=68, inv=size/side;
  const mesh=new MarchingCubes(size,material,false,false,32000);
  mesh.scale.setScalar(side/2);
  mesh.frustumCulled=false;
  mesh.isolation=.45;
  group.add(mesh);
  const weights=[0,1,2].map(()=>new Float32Array(size));
  const lo=[],hi=[];
  function update(frame) {
    if(!mesh.visible)return;
    const field=mesh.field;
    field.fill(0);
    mesh.normal_cache.fill(0);
    // Separable Gaussian density, sigma 1.91 angstroms. Skip the tails beyond 7 A.
    for(let i=0;i<165;i++){
      for(let a=0;a<3;a++){
        const center=frame[i].getComponent(a)*inv+size/2;
        lo[a]=Math.max(1, Math.ceil(center-7*inv));
        hi[a]=Math.min(size-2, Math.floor(center+7*inv));
        for(let j=lo[a];j<=hi[a];j++){
          const d=(j-center)/(1.91*inv);
          weights[a][j]=Math.exp(-.5*d*d);
        }
      }
      for(let z=lo[2];z<=hi[2];z++){
        for(let y=lo[1];y<=hi[1];y++){
          const yz=weights[2][z]*weights[1][y], row=(z*size+y)*size;
          for(let x=lo[0];x<=hi[0];x++)field[row+x]+=yz*weights[0][x];
        }
      }
    }
    mesh.update();
    // Only upload the triangles used by this particular frame.
    for(const attr of [mesh.geometry.attributes.position,mesh.geometry.attributes.normal]){
      attr.clearUpdateRanges();
      attr.addUpdateRange(0,mesh.count*3);
    }
  }
  return {mesh,update};
}
