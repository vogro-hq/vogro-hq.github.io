// Self-contained worker. Positions in nm, time in ps, masses in Da, energies in kJ/mol.
export function dynamics(){
  self.onmessage=({data:{input,network,seed,kelvin}})=>{
    const n=input.length*3,dt=.004,RT=.008314462618*kelvin;
    const ref=Float64Array.from(input.flat(),a=>a*.1),x=ref.slice();
    const v=new Float64Array(n),force=new Float64Array(n),mass=new Float64Array(n);
    const drag=Math.exp(-5*dt),noise=new Float64Array(n);
    const pairs=Float64Array.from(network.flat());
    let rng=seed;
    function uniform(){
      rng^=rng<<13;rng^=rng>>>17;rng^=rng<<5;
      return ((rng>>>0)+.5)/4294967296;
    }
    let spare=null;
    function gaussian(){
      if(spare!==null){let t=spare;spare=null;return t}
      let a,b,s;
      do{a=uniform()*2-1;b=uniform()*2-1;s=a*a+b*b}while(s>=1||s===0);
      const scale=Math.sqrt(-2*Math.log(s)/s);spare=b*scale;return a*scale;
    }
    for(let i=0;i<n;i++){
      mass[i]=i<165*3?110:16;
      noise[i]=Math.sqrt(RT*(1-drag*drag)/mass[i]);
      v[i]=gaussian()*Math.sqrt(RT/mass[i]);
    }
    function removeDrift(){
      for(let d=0;d<3;d++){
        let sum=0,total=0;
        for(let i=d;i<n;i+=3){sum+=v[i]*mass[i];total+=mass[i]}
        for(let i=d;i<n;i+=3)v[i]-=sum/total;
      }
    }
    function forces(){
      force.fill(0);
      for(let b=0;b<pairs.length;b+=4){
        const i=3*pairs[b],j=3*pairs[b+1];
        const a=x[i]-x[j],c=x[i+1]-x[j+1],d=x[i+2]-x[j+2];
        const r=Math.sqrt(a*a+c*c+d*d),k=pairs[b+3]*(pairs[b+2]/r-1);
        force[i]+=k*a;force[j]-=k*a;
        force[i+1]+=k*c;force[j+1]-=k*c;
        force[i+2]+=k*d;force[j+2]-=k*d;
      }
    }
    // BAOAB Langevin splitting, with center-of-mass velocity removed each step.
    function step(){
      for(let i=0;i<n;i++){
        v[i]+=dt*.5*force[i]/mass[i];x[i]+=dt*.5*v[i];
        v[i]=drag*v[i]+noise[i]*gaussian();x[i]+=dt*.5*v[i];
      }
      forces();
      for(let i=0;i<n;i++)v[i]+=dt*.5*force[i]/mass[i];
      removeDrift();
    }
    function center(p){
      for(let d=0;d<3;d++){
        let sum=0;
        for(let i=d;i<495;i+=3)sum+=p[i];
        for(let i=d;i<n;i+=3)p[i]-=sum/165;
      }
    }
    // Polar factor of the 3x3 C-alpha cross-covariance via Newton iteration.
    function align(){
      const p=x.slice();center(p);
      let R=new Float64Array(9);
      for(let i=0;i<495;i+=3)for(let a=0;a<3;a++)for(let b=0;b<3;b++)R[3*a+b]+=p[i+a]*ref[i+b]/165;
      for(let iter=0;iter<12;iter++){
        const [a,b,c,d,e,f,g,h,i]=R;
        const co=[e*i-f*h,f*g-d*i,d*h-e*g,c*h-b*i,a*i-c*g,b*g-a*h,b*f-c*e,c*d-a*f,a*e-b*d];
        const det=a*co[0]+b*co[1]+c*co[2];
        if(!(det>0))throw Error('Failed fit');
        for(let j=0;j<9;j++)R[j]=.5*(R[j]+co[j]/det);
      }
      const coords=[];
      for(let i=0;i<n;i+=3)coords.push([0,1,2].map(j=>10*(p[i]*R[j]+p[i+1]*R[j+3]+p[i+2]*R[j+6])));
      return coords;
    }
    function rmsd(frame,start,end){
      let sum=0;
      for(let i=start;i<end;i++)for(let j=0;j<3;j++)sum+=(frame[i][j]-10*ref[i*3+j])**2;
      return Math.sqrt(sum/(end-start));
    }
    center(ref);removeDrift();forces();
    const result={frames:[],times:[],rmsd:[],seed,kelvin,live:true};
    let temperature=0;
    for(let sample=0;sample<=200;sample++){
      if(sample)for(let i=0;i<125;i++)step();
      const y=align();
      const values=[rmsd(y,0,165),rmsd(y,23,39),rmsd(y,56,71)];
      if(values.some(a=>!Number.isFinite(a)))throw Error('Invalid frame');
      result.frames.push(y);result.times.push(sample*.5);result.rmsd.push(values);
      if(sample>40)for(let i=0;i<n;i++)temperature+=mass[i]*v[i]**2/(160*(n-3)*.008314462618);
      if(sample%10===0)self.postMessage({progress:sample/2});
    }
    if(Math.abs(temperature-kelvin)>.08*kelvin)throw Error('Kinetic temperature check failed');
    result.temperature=temperature;
    self.postMessage({result});
  };
}
