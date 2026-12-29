const T=THREE,$=id=>document.getElementById(id),pi=Math.PI,{sin,cos,abs}=Math;
let seed=167,r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const scene=new T.Scene,cam=new T.PerspectiveCamera(57,1,1,90000),ren=document.createElement('canvas').getContext('webgl2')?new T.WebGLRenderer({antialias:true}):software();
document.body.prepend(ren.domElement);scene.fog=new T.FogExp2(0xcad7df,.000061);
scene.add(new T.HemisphereLight(0xfff4ed,0xffb198,1.72));let sun=new T.DirectionalLight(0xffe1ad,2.16);sun.position.set(6,5,-4);scene.add(sun);
const sky=new T.Mesh(new T.SphereGeometry(72000,36,24),new T.ShaderMaterial({side:T.BackSide,vertexShader:'varying vec3 v; void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec3 v; void main(){ vec3 d=normalize(v);float h=max(0.,d.y);vec3 c=mix(vec3(.79,.84,.88),vec3(.65,.77,.86),smoothstep(0.,.13,h));c=mix(c,vec3(.12,.34,.58),smoothstep(.08,.44,h));float a=distance(d,normalize(vec3(-.64,.33,-1.)));c+=vec3(.33,.31,.13)*exp(-a*5.)+vec3(.4,.6,.5)*(1.-smoothstep(.042,.044,a));gl_FragColor=vec4(c,1.);}`}));
scene.add(sky);
const plane=new T.Group;
scene.add(plane);
let loaded=false,plume;
// Speed targets are nominal Mach limits. Handling and thrust are arcade tuning.
const planes=[
 {id:'jf17',label:'JF-17 Thunder',role:'Quick roll',mach:1.6,roll:4.6,turn:.385,pull:.91,boost:42,size:1,jet:[0,-.065,6.65],tip:[4.57,-.21,3.54],gun:[0,-.743,-7.76]},
 {id:'j10',label:'J-10C',role:'Tight turns',mach:1.8,roll:4.18,turn:.45,pull:1.04,boost:47,size:1.12,jet:[0,.05,7.28],tip:[4.79,-.49,4.38],gun:[0,-.298,-8.22]},
 {id:'su57',label:'Su-57 Felon',role:'Twin engines',mach:2,roll:3.6,turn:.404,pull:1.12,boost:54,size:1.46,jet:[1.31,-.02,8.1],tip:[6.99,-.1,5.08],gun:[0,-.67,-9.84]}
];
let selected=0,craft=planes[0],second,swapping=false;
const hangar=new Map();
async function loadPacked(spec,lite){
 const res=await fetch(spec.id+(lite?'-lite':'')+'.bin');
 if(!res.ok)throw Error('Model unavailable');
 const buf=await res.arrayBuffer(),group=new T.Group(),images=[];
 let offset=0;
 function take(type,n){const start=offset;offset+=n*type.BYTES_PER_ELEMENT;return new type(buf.slice(start,offset))}
 const parts=JSON.parse(new TextDecoder().decode(take(Uint8Array,take(Uint32Array,1)[0])));
 for(const [count,size,bytes,color,glass] of parts){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(Float32Array.from(take(Int16Array,count*3),v=>v/2500),3));
  if(!lite){
   g.setAttribute('uv',new T.BufferAttribute(Float32Array.from(take(Int16Array,count*2),v=>v/9000),2));
   g.setAttribute('normal',new T.BufferAttribute(take(Int8Array,count*3),3,true))
  }
  g.setIndex(new T.BufferAttribute(take(count<65536?Uint16Array:Uint32Array,size),1));
  if(lite)g.computeVertexNormals();
  const material=new T.MeshPhongMaterial({color:bytes?0xffffff:color,side:T.DoubleSide,transparent:glass,opacity:glass?.63:1,shininess:glass?90:23,specular:glass?0xc9e9ff:0x31363c});
  if(bytes){
   const url=URL.createObjectURL(new Blob([take(Uint8Array,bytes)],{type:'image/jpeg'}));
   images.push(new T.TextureLoader().loadAsync(url).then(map=>{
    map.colorSpace=T.SRGBColorSpace;map.flipY=false;map.wrapS=map.wrapT=T.RepeatWrapping;
    map.anisotropy=Math.min(4,ren.capabilities.getMaxAnisotropy());material.map=map
   }).finally(()=>URL.revokeObjectURL(url)))
  }
  group.add(new T.Mesh(g,material))
 }
 await Promise.all(images);return group
}
// A shallow fairing follows the underside of the radome. Origin is the bore.
function nosePort(group,spec,lite){
 const tint=[0x89979e,0x99a7ae,0x81939e][planes.indexOf(spec)];
 function shell(name,profile,color,flatten){
  const curve=profile.map(([r,z])=>new T.Vector2(r,z));
  const geometry=new T.LatheGeometry(curve,lite?10:24).rotateX(pi/2).scale(1,flatten,1);
  const pos=geometry.attributes.position;
  for(let i=0;i<pos.count;i++){
   const z=pos.getZ(i);
   pos.setY(i,pos.getY(i)+.19*z*z)
  }
  geometry.computeVertexNormals();
  const mesh=new T.Mesh(geometry,new T.MeshPhongMaterial({color,side:T.DoubleSide,shininess:32,specular:0x303a42}));
  mesh.name=name;mesh.position.set(...spec.gun);group.add(mesh)
 }
 shell('Nose fairing',[[.055,.015],[.084,.016],[.107,.067],[.139,.29],[.126,.54],[.064,.87],[0,1.1]],tint,.68);
 shell('Cannon rim',[[.038,.055],[.038,.006],[.045,0],[.071,.003],[.08,.026],[.074,.081]],0x414e59,.88);
 shell('Recessed bore',[[0,.037],[.043,.037],[.043,.087]],0x101923,.88);
 return group
}
function airframe(id,lite=!!ren.soft){
 const key=id+':'+lite;
 if(!hangar.has(key)){
  const g=new T.Group();
  const promise=id===0?loadJet(g,lite).then(()=>g):loadPacked(planes[id],lite);
  hangar.set(key,promise.then(group=>nosePort(group,planes[id],lite)).catch(e=>{hangar.delete(key);throw e}))
 }
 return hangar.get(key)
}
function fitAirframe(group){
 plane.clear();
 for(const part of group.children){
  const mesh=part.clone();mesh.castShadow=!mesh.material.transparent;mesh.receiveShadow=true;plane.add(mesh)
 }
 if(ren.soft)return;
 const span=10*craft.size;
 Object.assign(sun.shadow.camera,{left:-span,right:span,top:span,bottom:-span});
 sun.shadow.camera.updateProjectionMatrix();
 const [dx,dy,dz]=craft.jet;
 plume.position.set(dx,dy,dz);second.position.set(-dx,dy,dz);
 plane.add(plume);if(dx)plane.add(second)
}
function badge(){
 planes.forEach((p,i)=>$(p.id).setAttribute('aria-pressed',String(selected===i)));
 $('spec').textContent=craft.role+'   ·   Mach '+craft.mach.toFixed(1)
}
async function choose(id){
 if(swapping||!loaded||match||state==='fly'||state==='paused'||state==='wreck')return;
 swapping=true;$('go').disabled=$('online').disabled=$('mode').disabled=true;
 $('spec').textContent='Loading '+planes[id].label+'…';
 try{
  const group=await airframe(id);
  selected=id;craft=planes[id];fitAirframe(group);badge();reset();ui('ready');frame.cache=null
 }catch(e){console.error(e);$('spec').textContent='Load failed · Select again'}
 finally{swapping=false;$('go').disabled=$('online').disabled=$('mode').disabled=false}
}
planes.forEach((spec,i)=>$(spec.id).onclick=()=>choose(i));
async function opponent(m,id){
 if(m.aircraft===id)return;
 m.aircraft=id;
 try{
  const far=await airframe(id,true);
  if(match!==m)return;
  scene.remove(rival);
  rival=ren.soft?far.clone():new T.LOD();
  if(!ren.soft)rival.addLevel(far.clone(),0);
  rival.visible=false;scene.add(rival);
  if(!ren.soft){
   const near=await airframe(id,false);
   if(match!==m)return;
   const lod=new T.LOD();lod.addLevel(near.clone(),0);lod.addLevel(far.clone(),260,.12);
   lod.position.copy(rival.position);lod.quaternion.copy(rival.quaternion);lod.visible=rival.visible;
   scene.remove(rival);rival=lod;scene.add(rival)
  }
 }catch(e){console.warn('Rival detail unavailable',e);if(!rival.children.length)leave('Unable to load the rival jet · Please retry')}
}

async function loadJet(model=plane,lite=ren.soft){
 const names=["jf_17_c.jpg", "jf_17_interior_c.jpg", "jf_17_inside_c.jpg", null, null, null, null, "ch_lgb_ls_6_500_c.jpg", null, "jf_17_pylon2_c.jpg", "jf_17_pylon1_c.jpg", "jf_17_pylon3_c.jpg", null, "headlight_glass_c.jpg", "tr_aselpod_pod_c.jpg", null, null], loader=new T.TextureLoader();
 const [buf,maps]=await Promise.all([fetch(lite?'lite.bin':'thunder.bin').then(r=>{if(!r.ok)throw Error(r.status);return r.arrayBuffer()}),Promise.all(names.map(n=>!lite&&n?loader.loadAsync(n):null))]);
 let offset=0;
 function read(type,n){let start=offset;offset+=n*type.BYTES_PER_ELEMENT;return new type(buf.slice(start,offset))}
 names.forEach((name,i)=>{
 const [count,size]=read(Uint32Array,2),g=new T.BufferGeometry(),map=maps[i];
 g.setAttribute('position',new T.BufferAttribute(Float32Array.from(read(Int16Array,count*3),x=>x/3800),3));
 g.setAttribute('uv',new T.BufferAttribute(Float32Array.from(read(Int16Array,count*2),x=>x/30000),2));
 g.setIndex(new T.BufferAttribute(read(count<65536?Uint16Array:Uint32Array,size),1));g.computeVertexNormals();
 if(map){map.colorSpace=T.SRGBColorSpace;map.anisotropy=Math.min(4,ren.capabilities.getMaxAnisotropy())}
 const glass=i===3, color=map?0xffffff:glass?0x29516a:i===0?0x99a6ae:i===7?0x586154:0x343f48;
 const material=new T.MeshPhongMaterial({map,color,side:T.DoubleSide,specular:glass?0xffffff:0x333133,shininess:glass?75:25,transparent:glass,opacity:glass?.65:1});
 const mesh=new T.Mesh(g,material);mesh.castShadow=model===plane&&!glass;mesh.receiveShadow=model===plane;model.add(mesh)
 });
 
}
let power=0,accel=0,burst=0;
// Assisted point-mass flight. Rates are in rad/s, speed in m/s, heights in metres.
// Effective wing loading (kg/m²), profile drag, induced factor and maximum CL.
// These are game tunings, not measured aircraft performance tables.
const aero=[
 {loading:390,cd:.028,k:.082,maxCL:1.48},
 {loading:365,cd:.026,k:.074,maxCL:1.60},
 {loading:350,cd:.024,k:.071,maxCL:1.66}
];
const gravity=9.80665;
let rollRate=0,pitchRate=0,yawRate=0,loadG=1,dragAccel=0,stall=0,leveling=false;
function density(height){
 const h=clamp(height,0,11500);
 return 1.225*Math.pow(1-.0065*Math.min(h,11000)/288.15,4.256)*Math.exp(-Math.max(0,h-11000)/6342)
}
function waveDrag(m){
 return .012*Math.exp(-(((m-1.04)/.17)**2))+.006*clamp((m-.9)/.3,0,1)
}
function resistance(v,rho,load,brake){
 const {loading,cd,k,maxCL}=aero[selected];
 const q=.5*rho*v*v;
 const cl=clamp(load*loading*gravity/Math.max(q,1),-maxCL,maxCL);
 const m=v/soundSpeed();
 const wave=waveDrag(m);
 const extra=.004*abs(rollRate)+.025*abs(yawRate)+.015*damagePart(0)+.01*damagePart(1);
 return q*(cd+k*cl*cl+wave+extra+(brake?.22:0))/loading
}
function drive(dt){
 const pushing=keys.w&&!keys.s;
 power=clamp(power+dt*(pushing?.15:-1.45),0,1);
 const previous=speed,rho=density(y);
 dragAccel=resistance(speed,rho,loadG,keys.s);
 // Cruise trim holds 250 m/s in clean level flight. Maneuver drag stays uncompensated.
 const {loading,cd,k}=aero[selected],q0=.5*rho*250*250;
 const trim=q0*(cd+waveDrag(250/soundSpeed()))/loading+k*loading*gravity*gravity/q0;
 const trimControl=clamp((250-speed)*.065,-trim,12);
 const lapse=clamp((rho/.72)**.33,.74,1.1);
 const boost=pushing?(6+power*craft.boost)*lapse:0;
 const thrust=keys.s?0:(trim+trimControl+boost)*(1-.48*damagePart(2));
 speed=clamp(speed+(thrust-dragAccel-gravity*sin(pitch))*dt,55,craft.mach*soundSpeed());
 accel=(speed-previous)/dt;
 gun(dt)
}
function installFX(){
 if(ren.soft)return;
 plume=new T.Mesh(new T.CylinderGeometry(.055,.49,1,32,1,true).translate(0,.5,0).rotateX(pi/2),
 new T.ShaderMaterial({
 uniforms:{phase:{value:0},heat:{value:0}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
 vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`uniform float phase,heat;varying vec2 v;
 void main(){
 float t=v.y;
 float ripple=sin(6.283*(7.*v.x+3.*t)-phase*38.);
 float shock=pow(max(0.,cos(31.*t+.28*ripple)),4.);
 float glow=(1.-smoothstep(.32,1.,t))*(.82+.12*ripple);
 vec3 color=mix(vec3(.015,.21,1.),vec3(.25,.9,1.),shock*.72+(.4-.4*t));
 gl_FragColor=vec4(color,glow*(.6+.4*heat));}`
 }));
 plume.position.set(0,-.065,6.65);plane.add(plume);
 second=plume.clone();
}
function animateFX(){
 $('thrust').hidden=state!=='fly';
 $('fill').style.width=(power*100)+'%';
 $('power').textContent=leveling?'LEVELING':keys.s?'BRAKE':keys.w?(speed>=craft.mach*soundSpeed()-.1?'MAX SPEED':'THRUST '+Math.round(power*100)+'%'):speed>251?'COAST':'CRUISE';
 $('delta').textContent=(accel>0?'+':'')+accel.toFixed(1)+' m/s²';
 $('aero').textContent='BANK '+Math.round(wrap(bank+(cos(pitch)<0?pi:0))*180/pi)+'°';
 $('resist').textContent='DRAG '+dragAccel.toFixed(1)+' m/s²';
 if(ren.soft)return;
 second.visible=plume.visible=power>0;
 plume.scale.z=(.95+4.35*power)*(1+.04*sin(elapsed*81));
 second.scale.copy(plume.scale);plume.material.uniforms.phase.value=elapsed;plume.material.uniforms.heat.value=power;
}
const heights=new Uint16Array(2400*2400),clamp=(v,l,h)=>Math.max(l,Math.min(h,v)),tiles=new Map;
let ground,atlas,texels;
function at(i,j){return heights[clamp(j,0,2399)*2400+clamp(i,0,2399)]}
function floorAt(x,z){
 let u=x/75,v=z/92.5,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
 return a+b<1?at(i,j)*(1-a-b)+at(i+1,j)*a+at(i,j+1)*b:at(i+1,j+1)*(a+b-1)+at(i,j+1)*(1-a)+at(i+1,j)*(1-b)
}
async function loadRange(){
 const [r,map]=await Promise.all([fetch('range.dat'),new T.TextureLoader().loadAsync('ridges.jpg')]);
 atlas=map.image;let data=new Int16Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
 if(data.length!==heights.length)throw Error('Incomplete terrain');
 for(let i=0,h=0;i<data.length;i++){h=(i%2400?h:0)+2*data[i];heights[i]=h}
 if(ren.soft){
 let c=document.createElement('canvas');c.width=c.height=2400;let a=c.getContext('2d');a.drawImage(map.image,0,0);texels=a.getImageData(0,0,2400,2400).data;return
 }
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=Math.min(4,ren.capabilities.getMaxAnisotropy());
 const grain=new T.DataTexture(Uint8Array.from({length:256*256},()=>Math.random()*255),256,256,T.RedFormat);
 grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.magFilter=T.LinearFilter;grain.minFilter=T.LinearMipMapLinearFilter;grain.generateMipmaps=true;grain.needsUpdate=true;
 ground=new T.MeshBasicMaterial({map});
 ground.onBeforeCompile=s=>{
 s.uniforms.blurFlow=blurFlow;s.uniforms.grain={value:grain};
 s.vertexShader='varying vec4 screenClip;\n'+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n screenClip=gl_Position;');
 s.fragmentShader='varying vec4 screenClip; uniform vec3 blurFlow; uniform sampler2D grain;\n'+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
 vec2 uv=vMapUv;
 vec2 px=vec2(dFdx(uv.x),dFdx(uv.y)),py=dFdy(uv);
 vec2 motion=screenClip.xy/screenClip.w-blurFlow.xy;
 float strength=blurFlow.z*smoothstep(.15,.85,length(motion))*clamp(1700./max(1.,vFogDepth),.25,1.);
 if(strength>.01){
  vec2 stepUV=(px*motion.x+py*motion.y)*strength*4.;
  diffuseColor.rgb=(diffuseColor.rgb+texture2D(map,uv+stepUV).rgb+texture2D(map,uv-stepUV).rgb+texture2D(map,uv+stepUV*2.).rgb+texture2D(map,uv-stepUV*2.).rgb)*.2;
 }
 vec2 p=vMapUv*vec2(180000.,222000.);
 float m=texture2D(grain,p/1600.).r*.42+texture2D(grain,p/430.).r*.32+texture2D(grain,p/7800.).r*.26;
 diffuseColor.rgb*=.66+.68*m;`)
 };
}
function chunk(i,j,step){
 const p=[],uv=[],idx=[],n=60/step;
 function add(a,b,drop=0){
 let u=i*60+a*step,v=j*60+b*step;
 p.push(u*75,at(u,v)-drop,v*92.5);uv.push((u+.5)/2400,1-(v+.5)/2400)
 }
 for(let b=0;b<=n;b++)for(let a=0;a<=n;a++){
 add(a,b);let k=b*(n+1)+a;
 if(a<n&&b<n)idx.push(k,k+n+1,k+1,k+1,k+n+1,k+n+2)
 }
 for(let edge=0;edge<4;edge++){
 for(let q=0;q<=n;q++){
 let a=[q,n,n-q,0][edge],b=[0,q,n,n-q][edge],k=b*(n+1)+a,t=p.length/3;
 add(a,b,step*160+200);
 if(q){let prev=k-[1,n+1,-1,-n-1][edge];idx.push(prev,k,t,prev,t,t-1)}
 }}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);
 const mesh=new T.Mesh(g,ground);mesh.userData.step=step;scene.add(mesh);return mesh
}
let tileX=-1e6,tileZ=0;
function updateTiles(){
 if(ren.soft||Math.hypot(x-tileX,z-tileZ)<600)return;
 tileX=x;tileZ=z;
 for(let i=0;i<40;i++)for(let j=0;j<40;j++){
 const d=Math.hypot((i+.5)*4500-x,(j+.5)*5550-z),s=d<8600?1:d<16600?2:d<29500?5:d<45500?10:0;
 const key=i*40+j,old=tiles.get(key);if((old?.userData.step||0)===s)continue;
 if(old){scene.remove(old);old.geometry.dispose();tiles.delete(key)}
 if(s)tiles.set(key,chunk(i,j,s))
 }}
let ring=new T.Group;for(let [radius,color,opacity] of [[1.35,0xffaa11,1],[.51,0xfffee1,1],[2.9,0xffcc33,.24],[4.7,0xffdb55,.12]]){let m=new T.Mesh(new T.TorusGeometry(27,radius,8,72),new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,fog:false}));m.position.z=radius===.51?1.4:0;ring.add(m)}ring.scale.setScalar(275/27);scene.add(ring);
const path=[[1831,1509,5390],[1832,1485,5390],[1835,1464,5410],[1834,1443,5530],[1828,1424,5760],[1821,1408,6050],[1811,1394,6410],[1808,1380,6950],[1811,1366,7560],[1815,1353,8270],[1815,1343,8970],[1815,1324,9010]].map(([a,b,h],i)=>[75*a,92.5*b,h,['Valley entrance','Glacier run','Northern bend','Ice corridor','West turn','Upper glacier','Ridge approach','South face','High traverse','Final climb','K2 summit','Beyond K2'][i]]);
let x,y,z,heading,bank,pitch,speed,index,state='ready',free=false,elapsed,keys={},audio,engine,muted=false,flash=0;
const touch=matchMedia('(pointer:coarse)').matches;
const overlay=$('sight'),pen=overlay.getContext('2d');
const clips={},files={},soundNames=['sonic','single','burst','shot0','shot1','shot2','metal0','metal1','metal2','metal3','tag','blast','jet'];
let master,jetLevel,shotTime=0,hitCount=0;
for(const name of soundNames){
 files[name]=fetch('audio/'+name+'.wav').then(r=>r.arrayBuffer()).catch(()=>null)
}
function engineMix(){
 if(!engine)return;
 const t=audio.currentTime;
 engine.playbackRate.setTargetAtTime(.85+(speed-140)*.0013+power*.19,t,.12);
 jetLevel.gain.setTargetAtTime(state==='fly'?.084+.085*power:0,t,.09)
}
function unlockSound(){
 if(muted||typeof AudioContext==='undefined')return;
 if(!audio){
  audio=new AudioContext();
  master=audio.createGain();master.gain.value=.74;
  const limiter=audio.createDynamicsCompressor();
  limiter.threshold.value=-10;limiter.knee.value=5;limiter.ratio.value=8;limiter.attack.value=.003;limiter.release.value=.14;
  master.connect(limiter).connect(audio.destination);
  for(const name of soundNames)files[name].then(async raw=>{
   if(!raw)return;
   const clip=await audio.decodeAudioData(raw);clips[name]=clip;
   if(name==='jet'){
    jetLevel=audio.createGain();jetLevel.gain.value=0;
    engine=audio.createBufferSource();engine.loop=true;engine.buffer=clip;
    engine.connect(jetLevel).connect(master);engine.start();engineMix()
   }
  }).catch(()=>console.warn('Audio unavailable:',name))
 }
 if(audio.state==='suspended')audio.resume().catch(()=>{})
}
function effect(name,level,rate=1,pan=0,wait=0){
 if(!audio||muted||!clips[name]||document.hidden)return;
 const src=audio.createBufferSource(),levelNode=audio.createGain();
 src.buffer=clips[name];src.playbackRate.value=rate;levelNode.gain.value=level;
 src.connect(levelNode);
 if(pan&&audio.createStereoPanner){
  const stereo=audio.createStereoPanner();stereo.pan.value=clamp(pan,-1,1);levelNode.connect(stereo).connect(master)
 }else levelNode.connect(master);
 src.start(audio.currentTime+wait)
}
// Use a single report immediately. On round two fade its tail and play
// one transient from the Dragon Studio recording per actual round.
const burstStarts=[.022,.112,.202,.293,.387,.477,.565,.656,.747,.837,.927,1.024,1.111];
const ownGun={},remoteGun={};
function report(channel,multiple,volume,pan,wait=0){
 if(!audio||muted||document.hidden)return;
 const at=audio.currentTime+wait;
 if(channel.gain){
  channel.gain.cancelScheduledValues(at);
  channel.gain.setTargetAtTime(.0001,at,.012)
 }
 const multi=multiple&&clips.burst;
 const clip=multi?clips.burst:clips.single;
 if(!clip){effect('shot'+serial%3,volume,.76,pan,wait);return}
 const src=audio.createBufferSource(),bus=audio.createGain();
 channel.gain=bus.gain;
 src.buffer=clip;src.connect(bus);
 if(audio.createStereoPanner){
  const stereo=audio.createStereoPanner();stereo.pan.value=clamp(pan,-1,1);bus.connect(stereo).connect(master)
 }else bus.connect(master);
 bus.gain.value=volume;
 if(multi){
  const i=(channel.index||0)%burstStarts.length;
  channel.index=i+1;
  const start=burstStarts[i],duration=(burstStarts[i+1]??clip.duration)-start;
  if(i<burstStarts.length-1)bus.gain.setTargetAtTime(.0001,at+duration-.013,.003);
  src.start(at,start,duration)
 }else{channel.index=0;src.start(at)}
}
function cannon(){
 if(!audio||muted)return;
 const wait=clamp(shotTime-audio.currentTime,0,.085);
 report(ownGun,ownGun.held,.53,.12,wait);
 ownGun.held=true;shotTime=audio.currentTime+wait+.092
}
function strike(incoming,wait=0){
 const i=hitCount++%4;
 if(incoming){
  effect('metal'+i,.79,.74+Math.random()*.13,i%2?.44:-.44,wait);
  effect('blast',.21,1.45,0,wait)
 }else{
  effect('tag',.66,1.12);
  effect('metal'+i,.43,1.25+Math.random()*.16,0,.014)
 }
}
function toggleAudio(){
 muted=!muted;
 if(!muted)unlockSound();
 if(master)master.gain.setTargetAtTime(muted?0:.74,audio.currentTime,.01);
 $('sound').setAttribute('aria-label',muted?'Enable game audio':'Mute game audio');
 $('sound').title=(muted?'Enable sound':'Mute')+' (M)';
 $('wave').setAttribute('d',muted?'M14 8l5 5m0-5-5 5':'M14 7Q17 10 14 13M17 4Q22 10 17 16')
}
document.addEventListener('visibilitychange',()=>{
 if(master)master.gain.setTargetAtTime(document.hidden||muted?0:.74,audio.currentTime,.025)
});

let manualBank=false,lastMouse=null;
let aimYaw=0,aimPitch=0,mouseAim=false,orbit=0,elevation=0,viewYaw=0,viewPitch=0,zoom=1,zoomGoal=1;
let leftHeld=false,pending=false,delay=0,flare=0,serial=0,locked=false;
const rounds=[],sparks=[];
const wrap=v=>Math.atan2(sin(v),cos(v));
function centerView(){
 manualBank=false;lastMouse=null;
 aimYaw=viewYaw=heading;aimPitch=viewPitch=pitch;
 orbit=elevation=0;mouseAim=false;zoom=zoomGoal=1;
 rounds.length=sparks.length=0;delay=flare=0
}
function lockMouse(){
 if(touch||document.pointerLockElement||state!=='fly')return;
 try{ren.domElement.requestPointerLock?.()?.catch(()=>{})}catch{}
}
document.onpointerlockchange=()=>{
 lastMouse=null;
 const was=locked;locked=document.pointerLockElement===ren.domElement;
 if(was&&!locked&&state==='fly'){leftHeld=false;if(!match)ui('paused')}
 if(locked&&state!=='fly'&&state!=='wreck')document.exitPointerLock()
};
document.onmousedown=e=>{
 if(state!=='fly'||e.button!==0||e.target.closest?.('button,a,input'))return;
 e.preventDefault();unlockSound();leftHeld=pending=true;lockMouse()
};
document.onmouseup=e=>{if(e.button===0){leftHeld=false;ownGun.held=false}};
document.onmousemove=e=>{
 if(state!=='fly'||e.sourceCapabilities?.firesTouchEvents||(!locked&&e.target.closest?.('a,button'))){lastMouse=null;return}
 if(leftHeld&&typeof e.buttons==='number'&&!(e.buttons&1))leftHeld=false;
 // Some browsers report only absolute coordinates without pointer capture.
 const prev=lastMouse;
 lastMouse=!locked&&Number.isFinite(e.clientX+e.clientY)?[e.clientX,e.clientY]:null;
 const relative=locked||e.movementX||e.movementY||!prev||!lastMouse;
 const dx=clamp(relative?(e.movementX||0):e.clientX-prev[0],-150,150);
 const dy=clamp(relative?(e.movementY||0):e.clientY-prev[1],-150,150);
 if(!dx&&!dy)return;
 if(keys.c){
  orbit=wrap(orbit+dx*.0055);elevation=clamp(elevation-dy*.004,-1.25,1.25);
  return
 }
 manualBank=false;leveling=false;if(!mouseAim){aimYaw=heading;aimPitch=pitch;mouseAim=true}
 aimYaw=heading+clamp(wrap(aimYaw-heading)+dx*.0023/zoom,-1.18,1.18);
 aimPitch=pitch+clamp(aimPitch-pitch-dy*.0023/zoom,-1.18,1.18)
};
document.addEventListener('wheel',e=>{
 if(state!=='fly')return;
 e.preventDefault();zoomGoal=clamp(zoomGoal*Math.exp(-Math.sign(e.deltaY)*.14),1,1.85)
},{passive:false});
// Rotate in the jet's local axes, then recover the nearest continuous angles
// for the chase camera, sight, terrain renderer and multiplayer snapshots.
const attitude=new T.Quaternion(),stepRotation=new T.Quaternion(),axis=new T.Vector3();
const forward=new T.Vector3(),rightWing=new T.Vector3(),angles=new T.Euler(0,0,0,'YXZ');
function rotateBody(dt){
 attitude.setFromEuler(angles.set(pitch,-heading,-bank,'YXZ'));
 axis.set(pitchRate,-yawRate,-rollRate);
 const angle=axis.length()*dt;
 if(angle<1e-9)return;
 attitude.multiply(stepRotation.setFromAxisAngle(axis.normalize(),angle)).normalize();
 forward.set(0,0,-1).applyQuaternion(attitude);
 rightWing.set(1,0,0).applyQuaternion(attitude);
 const horizontal=Math.hypot(forward.x,forward.z);
 if(horizontal>1e-7){
  let delta=wrap(Math.atan2(forward.x,-forward.z)-heading);
  if(abs(delta)>pi/2)delta=wrap(delta+pi);
  heading+=delta
 }
 pitch+=wrap(Math.atan2(forward.y,forward.x*sin(heading)-forward.z*cos(heading))-pitch);
 const lateral=rightWing.x*cos(heading)+rightWing.z*sin(heading);
 const vertical=rightWing.y*cos(pitch)+sin(pitch)*(rightWing.z*cos(heading)-rightWing.x*sin(heading));
 bank+=wrap(Math.atan2(-vertical,lateral)-bank)
}
// When recovery begins on the far side of a vertical loop, re-express
// the same attitude in the upright reference frame without moving the jet.
let recoveryRoll=0;
function levelWings(){
 if(state!=='fly')return;
 if(cos(pitch)<0){
  heading+=pi;pitch=wrap(pi-pitch);bank+=pi;
  viewYaw+=pi;viewPitch=pitch+wrap(pi-viewPitch-pitch);
  recoveryRoll=pi;orbit=elevation=0
 }
 aimYaw=heading;aimPitch=pitch;leveling=true;mouseAim=false
}
function steer(dt){
 const roll=+!!(keys.d||keys.arrowright)-!!(keys.a||keys.arrowleft);
 const nose=+!!keys.arrowup-!!keys.arrowdown;
 const rudder=+!!keys.e-!!keys.q;
 const wing=1-.45*damagePart(0),tail=1-.42*damagePart(1);
 const q=.5*density(y)*speed*speed;
 const {loading,maxCL}=aero[selected];
 const available=q*maxCL*wing/(loading*gravity);
 stall=clamp((1.12-available)/.8,0,1);
 const flow=clamp(Math.sqrt(q/14500),.24,1)*clamp(1.23-speed/1400,.67,1);
 // Keys take over bank control only. Carry the sight along with the
 // manual rotation so mouse corrections survive even through a loop.
 if(roll||rudder||nose){manualBank=true;leveling=false}
 const err=wrap(aimYaw-heading),verticalErr=aimPitch-pitch;
 const desiredBank=mouseAim?clamp(err*4.1,-1.16,1.16):0;
 const rollCap=craft.roll*.82*flow*wing;
 const rollTarget=roll?roll*rollCap:(mouseAim&&!manualBank)||leveling?clamp(wrap(desiredBank-bank)*5,-rollCap,rollCap):0;
 // Control inertia and aerodynamic damping. Releasing A/D stops rotation
 // without unwinding the accumulated roll.
 rollRate+=(rollTarget-rollRate)*(1-Math.exp(-dt*(roll?7:12)));
 if(leveling&&abs(wrap(bank))<.004&&abs(rollRate)<.025){leveling=false;bank-=wrap(bank);rollRate=0}
 const authority=craft.pull*clamp(305/speed,.60,1.08)*tail*flow;
 pitchRate+=(nose*authority-pitchRate)*(1-Math.exp(-dt*(nose?9:18)));
 yawRate+=(rudder*.32*flow*tail-yawRate)*(1-Math.exp(-dt*9));
 rotateBody(dt);
 // A pure axial roll is unloaded by the assist. Once bank is held, tilted
 // lift turns the track and insufficient vertical lift lets the nose fall.
 const rolling=clamp(abs(rollRate)/.8,0,1);
 const upright=cos(bank)*(cos(pitch)<0?-1:1);
 const support=clamp(1/Math.max(.35,upright),1,Math.min(2.85,Math.max(1,available)));
 const assist=(1-rolling)*(1-Math.min(1,abs(pitchRate)/.3));
 const turn=gravity*support*sin(bank)/speed*assist*wing*(craft.turn/.385);
 let pitchAssist=0;
 if(mouseAim){
  const rate=clamp(err*2.8,-craft.turn*flow,craft.turn*flow)*wing;
  heading+=(rate+(manualBank?1:.2)*turn)*dt;
  if(manualBank)aimYaw=heading+err-rate*dt;
  pitchAssist=clamp(verticalErr*3.4,-authority,authority);
  pitch+=pitchAssist*dt
 }else heading+=turn*dt;
 const sink=gravity/speed*Math.max(0,1-support*upright)*assist;
 pitch-=(sink+stall*.36)*cos(pitch)*dt;
 // Compress high arcade pitch rates into a bounded effective lift demand.
 const pull=(pitchRate+pitchAssist)*speed/gravity;
 loadG=clamp(support*(1-rolling)*cos(pitch)+.35*pull,-Math.min(5,available),Math.min(9,available));
 if(!mouseAim){aimYaw=heading;aimPitch=pitch}
 else if(manualBank)aimPitch=pitch+verticalErr-pitchAssist*dt;
}
// Keep increasing camera lead across the full steering range.
function cameraLead(offset){return .78*offset/(1+.48*abs(offset))}
function chase(dt){
 const blend=1-Math.exp(-dt*(mouseAim||keys.c?16:10));
 if(!keys.c){orbit*=1-blend;elevation*=1-blend}
 const yaw=heading+orbit+(keys.c?0:cameraLead(wrap(aimYaw-heading)));
 const tilt=pitch+elevation+(keys.c?0:cameraLead(aimPitch-pitch));
 viewYaw+=wrap(yaw-viewYaw)*blend;viewPitch+=(tilt-viewPitch)*blend;
 zoom+=(zoomGoal-zoom)*blend;
 cam.zoom=zoom;cam.updateProjectionMatrix();
 const back=Math.max(24+power*2,14/cam.aspect)*zoom*craft.size;
 recoveryRoll=Math.max(0,recoveryRoll-dt*4.8);
 cam.position.set(-sin(recoveryRoll)*.315*back/zoom,cos(recoveryRoll)*.315*back/zoom,back).applyEuler(new T.Euler(viewPitch,-viewYaw,0,'YXZ')).add(plane.position);
 cam.position.y=Math.max(cam.position.y,floorAt(cam.position.x,cam.position.z)+2);
 cam.rotation.set(viewPitch,-viewYaw,0,'YXZ');
 cam.rotateZ(recoveryRoll-.12*sin(bank));cam.rotateX(-.165/zoom)
}
function gunRay(a=x,b=y,c=z,h=heading,t=pitch,k=bank,airspeed=speed,spec=craft){
 const rot=new T.Euler(t,-h,-k,'YXZ');
 const pos=new T.Vector3(...spec.gun).applyEuler(rot).add(new T.Vector3(a,b,c));
 const dir=new T.Vector3(0,0,-1).applyEuler(rot);
 return {pos,dir,velocity:airspeed+640}
}
function impactPoint(){
 const {pos,dir,velocity}=gunRay();
 const limit=velocity*2.25;
 let end=limit;
 if(match?.seen){
  const along=match.enemy.clone().sub(pos).dot(dir);
  if(along>10)end=Math.min(end,along)
 }
 const p=new T.Vector3();
 for(let d=0;d<end;d+=18){
  p.copy(pos).addScaledVector(dir,d);
  if(p.y<=floorAt(p.x,p.z)){
   let lo=Math.max(0,d-18),hi=d;
   for(let j=0;j<8;j++){
    const mid=(lo+hi)/2;p.copy(pos).addScaledVector(dir,mid);
    if(p.y>floorAt(p.x,p.z))lo=mid;else hi=mid
   }
   end=hi;break
  }
 }
 return pos.addScaledVector(dir,end)
}
function gun(dt){
 delay-=dt;flare=Math.max(0,flare-dt);
 if(match?.active){
  match.heat=Math.max(0,match.heat-dt*.24);match.jam=Math.max(0,match.jam-dt);
  if(match.jam)pending=false
 }
 const trigger=(leftHeld||keys[' ']||pending)&&!match?.jam;
 if(!trigger)ownGun.held=false;
 if(trigger&&delay<=0){
  pending=false;delay=.092;flare=.076;serial++;cannon();
  if(match?.active){match.heat=Math.min(1,match.heat+.074);if(match.heat>=1)match.jam=2.9}
  rounds.push({...gunRay(),age:0})
 }
 burst=trigger||flare>0?burst+dt:0;
 for(let i=rounds.length-1;i>=0;i--){
  const r=rounds[i];r.age+=dt;
  if(match?.seen&&!r.enemy&&performance.now()-match.time<1400){
   const v=match.enemy.clone().sub(r.pos);
   const closest=clamp(v.dot(r.dir),0,r.velocity*dt);
   if(v.addScaledVector(r.dir,-closest).lengthSq()<144){
    registerHit(match,v.negate());rounds.splice(i,1);continue
   }
  }
  r.pos.addScaledVector(r.dir,r.velocity*dt);
  if(r.pos.y<=floorAt(r.pos.x,r.pos.z)){
   sparks.push({pos:r.pos,age:0});rounds.splice(i,1)
  }else if(r.age>2.25)rounds.splice(i,1)
 }
 for(let i=sparks.length-1;i>=0;i--)if((sparks[i].age+=dt)>.35)sparks.splice(i,1)
}
function sight(){
 overlay.hidden=state!=='fly';if(overlay.hidden)return;
 cam.updateMatrixWorld();plane.updateMatrixWorld();
 const w=innerWidth,h=innerHeight;
 if(overlay.width!==w||overlay.height!==h){overlay.width=w;overlay.height=h}
 pen.clearRect(0,0,w,h);
 function screen(v){
  const q=v.clone().project(cam);if(q.z>1||q.z< -1)return null;
  return [(1+q.x)*w*.5,(1-q.y)*h*.5]
 }
 function line(a,b,color,size){
  pen.beginPath();pen.moveTo(...a);pen.lineTo(...b);pen.strokeStyle=color;pen.lineWidth=size;pen.stroke()
 }
 function circle(a,r,color,size){
  pen.beginPath();pen.arc(...a,r,0,pi*2);pen.strokeStyle=color;pen.lineWidth=size;pen.stroke()
 }
 function glow(p,r){
  const g=pen.createRadialGradient(...p,0,...p,r);
  g.addColorStop(0,'#fffde2');g.addColorStop(.16,'#ffe991');g.addColorStop(.43,'#ff891ca0');g.addColorStop(1,'#ff602000');
  pen.fillStyle=g;pen.fillRect(p[0]-r,p[1]-r,2*r,2*r)
 }
 pen.save();pen.lineCap='round';
 // Keep the HUD flash just beyond the nose in chase view.
 const ray=gunRay();
 const muzzle=screen(ray.pos.clone().addScaledVector(ray.dir,keys.c?.18:1.6));
 for(const r of rounds){
  const a=screen(r.pos),b=screen(r.pos.clone().addScaledVector(r.dir,-Math.min(46,r.age*r.velocity)));
  if(!a||!b)continue;
  const d=Math.hypot(b[0]-a[0],b[1]-a[1]),len=clamp(d,3,76);
  const tail=[a[0]+(b[0]-a[0])*len/(d||1),a[1]+(b[1]-a[1])*len/(d||1)];
  const size=1/(1+r.age*2.3);
  pen.globalAlpha=clamp((2.25-r.age)*2.5,0,1);
  line(tail,a,'#c74c1790',4+size*6);line(tail,a,r.enemy?'#ff4d46':'#ffac32',2+size*3);line(tail,a,'#ffffdf',1+size*1.4);
  glow(a,3+size*6)
 }
 pen.globalAlpha=1;
 for(const s of sparks){const a=screen(s.pos);if(a){pen.globalAlpha=1-s.age/.35;glow(a,12+s.age*35)}}
 pen.globalAlpha=1;

 if(muzzle&&flare>.015){
  const pulse=(flare-.015)/.061;
  pen.globalAlpha=pulse;
  glow(muzzle,5+10*pulse);
  const jet=screen(ray.pos.clone().addScaledVector(ray.dir,keys.c?1.05:2.6));
  if(jet)line(muzzle,jet,'#fff2c4',1.7*pulse);
  pen.globalAlpha=1
 }
 drawEnemy(screen,circle,line);
 if(keys.c||Math.abs(orbit)>.18||Math.abs(elevation)>.18){
  pen.fillStyle='white';pen.textAlign='center';pen.font='bold 12px Arial';pen.fillText('FREE LOOK',w/2,h*.28)
 }else{
  const target=screen(new T.Vector3(0,0,-5000).applyEuler(new T.Euler(aimPitch,-aimYaw,0,'YXZ')).add(plane.position));
  const bore=screen(impactPoint());
  if(target&&(!bore||Math.hypot(bore[0]-target[0],bore[1]-target[1])>24)){
   target[0]=clamp(target[0],22,w-22);target[1]=clamp(target[1],22,h-22);
   circle(target,18,'#071a30aa',3);circle(target,18,'#f8fdff',1.5)
  }
  if(bore){
   const [u,v]=bore;circle(bore,1.1,"white",1.8);
   for(const [color,width] of [['#102030cc',3.6],[flare?'#ffd672':'#99ffdf',1.65]]){
    circle(bore,6,color,width);
    for(let i=0;i<4;i++){let dx=cos(i*pi/2),dy=sin(i*pi/2);line([u+dx*9,v+dy*9],[u+dx*14,v+dy*14],color,width)}
   }
  }
 }
 pen.restore()
}

let match=null,rival=null,connecting=false,soloMode=false;
const MAX_DAMAGE=100;
function initNet(){
 return {clock:0,life:0,trail:[],queue:[],cursor:null,offset:null,jitter:0,lastStamp:-1,lastArrival:0,remoteLife:-1,
  damage:[0,0,0],systems:[0,0,0],heat:0,jam:0,velocity:new T.Vector3(),rtt:0,stale:false}
}
function record(m,force=false){
 const last=m.trail.at(-1);
 if(!force&&last&&m.clock-last[0]<48)return;
 const sample=[Math.round(m.clock),...([x,y,z].map(n=>Math.round(n*10)/10)),...([heading,pitch,bank].map(n=>Math.round(n*10000)/10000)),Math.round(speed),serial];
 if(last&&last[0]===sample[0])m.trail.pop();
 m.trail.push(sample);if(m.trail.length>12)m.trail.shift()
}
function pose(){
 const m=match;record(m,true);
 return [x,y,z,heading,pitch,bank,speed,serial,m.hits,selected,m.life,...m.damage,m.trail]
}
function ingest(m,p,now){
 const list=p[14];if(!list?.length)return;
 const stamp=list.at(-1)[0];
 if(stamp<=m.lastStamp)return;
 const changed=p[10]!==m.remoteLife;
 if(changed){
  if(m.remoteLife>=0){if(m.seen&&rival.visible)breakup(rival,-1,m.velocity,true);flash=1.3;$('msg').textContent='Rival respawning';m.hiddenUntil=now+1250}
  m.remoteLife=p[10];m.queue=[];m.cursor=null;m.seen=false;m.offset=null;m.shots=p[7];rival.visible=false
 }
 for(const s of list)if(s[0]>m.lastStamp)m.queue.push(s);
 if(m.queue.length>60)m.queue.splice(0,m.queue.length-60);
 const transit=now-stamp;
 if(m.offset===null)m.offset=transit;
 const variation=Math.abs((now-m.lastArrival)-(stamp-m.lastStamp));
 if(m.lastArrival&&!changed)m.jitter+=.14*(Math.min(variation,350)-m.jitter);
 m.offset=Math.min(transit,m.offset+Math.max(0,now-m.lastArrival)*.012);
 m.lastArrival=m.time=now;m.lastStamp=stamp;m.remote=p;
 m.systems=p.slice(11,14)
}
function playback(m,dt,now){
 const q=m.queue,latest=q.at(-1);if(!latest)return;
 const age=now-m.lastArrival;
 if(age>1100||now<m.hiddenUntil){
  rival.visible=false;m.seen=false;m.stale=age>1100;m.cursor=null;return
 }
 m.stale=false;
 const lag=clamp(115+m.jitter*1.8+m.rtt*.18,115,335);
 const target=Math.min(latest[0]+330,now-m.offset-lag);
 if(m.cursor===null)m.cursor=Math.max(q[0][0],target);
 else{
  const err=target-m.cursor-1000*dt;
  m.cursor=Math.min(latest[0]+330,m.cursor+dt*1000*clamp(1+err*.002,.78,1.18))
 }
 while(q.length>2&&q[1][0]<=m.cursor)q.shift();
 const a=q[0],b=q[1]||a;
 const f=clamp((m.cursor-a[0])/Math.max(1,b[0]-a[0]),0,1);
 const mix=i=>a[i]+(b[i]-a[i])*f;
 // Blend complete orientations so inverted recovery never unwinds a full turn.
 const orientation=s=>new T.Quaternion().setFromEuler(new T.Euler(s[5],-s[4],-s[6],'YXZ'));
 const targetQ=orientation(a).slerp(orientation(b),f);
 const pos=new T.Vector3(mix(1),mix(2),mix(3));
 m.velocity.set(0,0,-mix(7)).applyQuaternion(targetQ);
 const extra=clamp((m.cursor-b[0])/1000,0,.33);
 pos.addScaledVector(m.velocity,extra);
 const smooth=1-Math.exp(-dt*23);
 if(!m.seen){
  m.enemy.copy(pos);rival.quaternion.copy(targetQ)
 }else{
  // Advance continuously, then blend out packet errors at a bounded speed.
  const move=pos.sub(m.enemy);
  const bound=Math.min(880,mix(7)*1.26+18)*dt;
  move.multiplyScalar(smooth).clampLength(0,bound);
  m.enemy.add(move);
  const angle=rival.quaternion.angleTo(targetQ);
  const noseArc=new T.Vector3(0,0,-1).applyQuaternion(rival.quaternion).angleTo(m.velocity);
  rival.quaternion.slerp(targetQ,Math.min(smooth,7*dt/Math.max(angle,1e-8),1.65*dt/Math.max(noseArc,1e-8)))
 }
 const poseAngles=new T.Euler().setFromQuaternion(rival.quaternion,'YXZ');
 m.yaw=(m.yaw||0)+wrap(-poseAngles.y-(m.yaw||0));
 m.pitch=poseAngles.x;m.roll=-poseAngles.z;
 m.seen=true;rival.position.copy(m.enemy);rival.visible=true;
 const count=(f>=1?b:a)[8];
 if(count>m.shots){
  const ray=gunRay(...m.enemy.toArray(),m.yaw,m.pitch,m.roll,mix(7),planes[m.aircraft]||craft);
  const distance=Math.hypot(m.enemy.x-x,m.enemy.y-y,m.enemy.z-z);
  const side=((m.enemy.x-x)*cos(heading)+(m.enemy.z-z)*sin(heading))/Math.max(1,distance);
  if(distance<3500){
   const multiple=count-m.shots>1||now-(m.lastReport??-Infinity)<165;
   for(let j=0;j<Math.min(3,count-m.shots);j++)report(remoteGun,multiple,.32/(1+distance/550),side,j*.092);
   m.lastReport=now
  }
  rounds.push({...ray,age:0,enemy:true});m.shots=count
 }
}
function trackEnemy(dt){
 if(match?.active&&match.remote)playback(match,dt,performance.now())
}
function damagePart(part){
 return match?.active?clamp(match.systems[part]/50,0,1):0
}
function registerHit(m,offset){
 const local=offset.applyQuaternion(rival.quaternion.clone().invert());
 const part=abs(local.x)>2.4?0:local.z>2.5?1:2;
 const damage=Math.min(part===2?4:3,MAX_DAMAGE-m.hits);
 if(!damage)return;
 m.damage[part]+=damage;m.hits+=damage;
 breakup(rival,part,m.velocity||new T.Vector3(),false,Math.sign(local.x)||1);strike(false);sparks.push({pos:m.enemy.clone(),age:0});flash=.48;
 $('msg').textContent=['Wing','Tail','Engine'][part]+' hit  −'+damage
}
function leadCue(m,screen,circle,line){
 const ray=gunRay(),d=m.enemy.clone().sub(ray.pos);
 if(d.length()>1600||d.dot(ray.dir)<0)return;
 const v=m.velocity,s=speed+640;
 let time=d.length()/s;
 for(let j=0;j<4;j++)time=d.clone().addScaledVector(v,time).length()/s;
 if(time>2.25)return;
 const cue=screen(m.enemy.clone().addScaledVector(m.velocity,time)),center=screen(m.enemy);
 if(!cue||!center||Math.hypot(cue[0]-center[0],cue[1]-center[1])<16)return;
 pen.setLineDash([3,5]);line(center,cue,'#fff6cca6',1);pen.setLineDash([]);
 circle(cue,7,'#172132',3);circle(cue,7,'#ffdc77',1.7);circle(cue,1,'#ffdc77',2)
}
function spawn(){
 reset();y=6200;z=match.slot?137850:141050;heading=match.slot?pi:0;centerView();match.life++;match.trail=[];match.heat=match.jam=0
}
function leave(note=''){
 const old=match;match=null;
 if(old&&!old.finished)fetch('/duel',{method:'POST',headers:{'Content-Type':'application/json'},keepalive:true,body:JSON.stringify({...old.seat,op:'leave'})}).catch(()=>{});
 if(rival)rival.visible=false;
 if(old){free=soloMode;reset();ui('ready')}
 $('lobby').hidden=true;$('fleet').hidden=false;$('launch').hidden=false;$('pause').setAttribute('aria-label','Pause');
 $('controls').textContent=soloHint;
 if(note){$('summary').textContent=note;$('summary').hidden=false}
}
const soloHint=$('controls').textContent;
$('online').onclick=()=>{
 if(!loaded)return;
 $('summary').hidden=true;$('lobby').hidden=false;$('fleet').hidden=true;$('launch').hidden=true;
 $('choices').hidden=false;$('roomId').textContent='';$('info').textContent='Play the next available pilot or invite a friend. 100 integrity each. Aim at the gold lead circle and fire in short bursts.';
 $('back').textContent='Back'
};
$('back').onclick=()=>{if(!connecting)leave()};
$('quick').onclick=()=>connect('quick');
$('host').onclick=()=>connect('create');
$('join').onclick=()=>connect('join');
$('room').onkeydown=e=>{if(state==='wreck')return;if(e.key==='Enter')connect('join')};
async function rpc(payload){
 const res=await fetch('/duel',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,version:2}),signal:AbortSignal.timeout(5500)});
 const data=await res.json();if(!res.ok)throw Error(data.error||'Connection failed');return data
}
async function connect(op){
 if(connecting||match||!loaded)return;
 unlockSound();connecting=true;$('info').textContent='Connecting…';
 try{
 const seat=await rpc({op,code:$('room').value.trim()});
 soloMode=free;free=true;
 match={...initNet(),seat,slot:seat.slot,hits:0,scores:[0,0],active:false,remote:null,last:performance.now(),enemy:new T.Vector3(),seen:false,shots:0};
 if(rival)scene.remove(rival);rival=new T.Group();scene.add(rival)
 rival.visible=false;spawn();
 $('roomId').textContent=op==='quick'?'QUICK MATCH':seat.code;
 $('info').textContent=op==='quick'?'Searching for another pilot… Keep this tab open.':'Share this code with the other pilot.';
 $('choices').hidden=true;$('back').textContent='Leave room';sync(match)
 }catch(e){$('info').textContent=e.message}
 finally{connecting=false}
}
async function sync(m){
 if(m!==match)return;
 const sent=performance.now();
 try{
 const data=await rpc({...m.seat,op:'sync',p:pose()});
 if(m!==match)return;
 const now=performance.now();m.last=now;m.rtt=m.rtt ? .8*m.rtt+.2*(now-sent) : now-sent;
 const incoming=data.scores[1-m.slot]-m.scores[1-m.slot];
 for(let i=0;i<Math.min(5,Math.ceil(incoming/4));i++)strike(true,.075*i);
 if(incoming>0&&state==='fly'){
  const parts=data.peer?.slice(11,14)||m.systems;
  const part=parts.findIndex((v,i)=>v>m.systems[i]);
  breakup(plane,part<0?2:part,new T.Vector3(0,0,-speed).applyQuaternion(plane.quaternion),false,Math.random()<.5?1:-1);
  shake=.012
 }
 if(data.winner!==null){m.finished=true;const won=data.winner===m.slot;
 wreck(won?rival:plane,won?m.velocity:new T.Vector3(0,0,-speed).applyQuaternion(plane.quaternion),(data.winner===m.slot?'Victory':'Defeat')+'   ·   '+data.scores[m.slot]+' damage dealt');return}
 if(data.scores[1-m.slot]>m.scores[1-m.slot]){flash=.6;$('msg').textContent='Hit taken'}
 m.scores=data.scores;
 if(data.peer){opponent(m,data.peer[9]);ingest(m,data.peer,now)}
 if(!m.active&&data.wait!==null){
 $('info').textContent='100 integrity   ·   Launch in '+Math.max(0,Math.ceil(data.wait/1000));
 if(data.wait<=0&&m.remote&&rival.children.length){
 m.active=true;m.lastArrival=performance.now();m.offset=m.lastArrival-m.lastStamp;$('lobby').hidden=true;ui('fly');
 $('pause').setAttribute('aria-label','Leave duel');
 $('controls').textContent='Left-click to fire   ·   A/D roll   ·   F levels wings   ·   C to look   ·   M to mute   ·   P to leave';
 flash=1.3;$('msg').textContent='Duel live'
 }}
 }catch(e){
 if(m!==match)return;
 if(performance.now()-m.last>10500||/closed|disconnected/i.test(e.message)){leave('Connection lost');return}
 }
 if(m===match)setTimeout(()=>sync(m),m.active?Math.max(10,90-(performance.now()-sent)):320)
}
function drawEnemy(screen,circle,line){
 const m=match;if(!m?.active||!m.seen)return;
 const a=screen(m.enemy),w=innerWidth,h=innerHeight;
 const dist=m.enemy.distanceTo(plane.position);leadCue(m,screen,circle,line);
 if(a&&a[0]>25&&a[0]<w-25&&a[1]>25&&a[1]<h-25){
  const [u,v]=a;
  const r=clamp(7*h/dist,12,50);
  for(const sign of [-1,1]){
   line([u+r*sign,v-7],[u+r*sign,v+7],'#ff6a56',2);
   line([u+r*sign,v-7],[u+(r-5)*sign,v-7],'#ff6a56',2);
   line([u+r*sign,v+7],[u+(r-5)*sign,v+7],'#ff6a56',2)
  }
  pen.fillStyle='#5e191bde';pen.fillRect(u-40,v-r-25,80,18);
  pen.fillStyle='white';pen.font='bold 11px monospace';pen.textAlign='center';pen.fillText(Math.round(dist)+' M',u,v-r-12)
 }else{
  const d=cam.worldToLocal(m.enemy.clone());
  let ang=Math.atan2(-d.y,d.x);if(d.z>0)ang=d.x<0?pi:0;
  pen.save();pen.translate(w*(.5+.42*cos(ang)),h*(.5+.34*sin(ang)));pen.rotate(ang);
  pen.fillStyle='#ff6654';pen.beginPath();pen.moveTo(12,0);pen.lineTo(-7,-7);pen.lineTo(-7,7);pen.fill();pen.restore()
 }
}

let quality=1.35;
function resize(){cam.aspect=innerWidth/innerHeight;cam.fov=cam.aspect<1?68:57;cam.updateProjectionMatrix();ren.setPixelRatio(Math.min(devicePixelRatio,quality));ren.setSize(innerWidth,innerHeight)}
onresize=resize;resize();
// Three.js r160 DirectionalLightShadow, FogExp2 and Sprite share the existing renderer.
// Paired wingtip trails. Samples stay in world space as the aircraft banks away.
const trailLife=1.85,trailMax=168;
function makeTrail(side){
 const t={side,points:[]};
 if(ren.soft)return t;
 const g=new T.BufferGeometry(),idx=[];
 for(let i=0;i<trailMax-1;i++){const k=i*2;idx.push(k,k+1,k+2,k+1,k+3,k+2)}
 g.setIndex(idx);
 for(const [name,size] of [['position',3],['uv',2]])
  g.setAttribute(name,new T.BufferAttribute(new Float32Array(trailMax*2*size),size).setUsage(T.DynamicDrawUsage));
 const material=new T.ShaderMaterial({side:T.DoubleSide,transparent:true,depthWrite:false,
  vertexShader:`varying vec2 trailUV;void main(){trailUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 trailUV;void main(){
   float u=abs(trailUV.x),age=trailUV.y;
   float soft=exp(-5.*u*u)*.42+exp(-28.*u*u)*.44;
   gl_FragColor=vec4(.93,.97,1.,soft*(1.-smoothstep(.02,1.,age))*(1.-smoothstep(900.,3300.,gl_FragCoord.z/gl_FragCoord.w)));
  }`});
 material.forceSinglePass=true;
 t.mesh=new T.Mesh(g,material);t.mesh.frustumCulled=false;t.mesh.visible=false;scene.add(t.mesh);
 return t
}
const vapor=[makeTrail(-1),makeTrail(1),makeTrail(-1),makeTrail(1)];
function sampleVapor(){
 const rot=new T.Euler(pitch,-heading,-bank,'YXZ');
 for(let i=0;i<4;i++){
  const t=vapor[i],p=t.points;
  if(i>=2&&(!match?.seen||!rival?.visible)){p.length=0;continue}
  const tip=(i<2?craft:(planes[match.aircraft]||craft)).tip;
  const pos=new T.Vector3(tip[0]*t.side,tip[1],tip[2]);
  if(i<2)pos.applyEuler(rot).add(new T.Vector3(x,y+.065*sin(performance.now()*.002),z));
  else pos.applyQuaternion(rival.quaternion).add(rival.position);
  if(p.length&&p[0].pos.distanceToSquared(pos)>2500)p.length=0;
  if(p.length>1&&elapsed-p[1].time<.012)p.shift();
  p.unshift({pos,time:elapsed});
  while(p.length>trailMax||elapsed-p.at(-1).time>trailLife)p.pop()
 }
}
function updateVapor(){
 if(ren.soft)return;
 const view=new T.Vector3(),across=new T.Vector3(),v=new T.Vector3();
 for(const t of vapor){
  const p=t.points,mesh=t.mesh;
  mesh.visible=p.length>1;
  if(!mesh.visible)continue;
  const g=mesh.geometry,{position,uv}=g.attributes;
  for(let i=0;i<p.length;i++){
   const {pos,time}=p[i],age=(elapsed-time)/trailLife;
   view.subVectors(cam.position,pos);
   across.subVectors(p[Math.min(i+1,p.length-1)].pos,p[Math.max(0,i-1)].pos).cross(view).normalize();
   const width=(.19+1.9*age+.43*Math.sqrt(age))*(1+.13*sin(time*37)+.09*sin(time*91));
   for(let j=0;j<2;j++){
    v.copy(pos).addScaledVector(across,(j*2-1)*width);
    position.setXYZ(i*2+j,v.x,v.y+age*(.45*sin(time*24)+.28*sin(time*9)),v.z);
    uv.setXY(i*2+j,j*2-1,age)
   }
  }
  g.setDrawRange(0,(p.length-1)*6);position.needsUpdate=uv.needsUpdate=true
 }
}

const drift=18, blurFlow={value:new T.Vector3()},weather=[],bits=[];
let crashTime=0,endDuel='',shake=0,smokeMap,shard;
// Standard-atmosphere approximation up to the game's 11.5 km ceiling.
function machNumber(){return speed/soundSpeed()}
function soundSpeed(){
 const kelvin=288.15-.0065*clamp(y,0,11000);
 return Math.sqrt(1.4*287.05*kelvin)
}
let sonicReady=true,sonicStart=-Infinity;
const halo=[];
function checkMach(){
 const mach=machNumber();
 if(mach<.985)sonicReady=true;
 if(sonicReady&&mach>=1){
  sonicReady=false;
  sonicStart=elapsed;
  effect('sonic',1.05)
 }
}
function buildHalo(){
 for(let i=0;i<66;i++){
  const layer=i<28?0:i<50?1:2;
  const a=2*pi*i/[28,22,16][layer]+layer*.37;
  const puff={layer,a,pos:new T.Vector3(),size:0,alpha:0};
  if(!ren.soft){
   puff.mesh=new T.Sprite(new T.SpriteMaterial({map:smokeMap,transparent:true,depthWrite:false,fog:false,color:0xf2fbff,rotation:a}));
   puff.mesh.visible=false;scene.add(puff.mesh)
  }
  halo.push(puff)
 }
}
function updateHalo(){
 const age=elapsed-sonicStart;
 // The transient in the supplied two-second excerpt lands 494 ms in.
 const rise=clamp(age/.494,0,1),blast=clamp((age-.494)/.72,0,1);
 const active=plane.visible&&age>=0&&age<1.214&&(state==='fly'||state==='paused');
 for(const p of halo){
  if(p.mesh)p.mesh.visible=active;
  if(!active){p.alpha=0;continue}
  const {layer,a,pos}=p;
  const spread=1-layer*.31;
  const radius=craft.size*(.8+4.6*rise*rise+6.8*Math.sqrt(blast))*spread*(1+.035*sin(7*a+age*11));
  const depth=-3*craft.size+spread*craft.size*(3.1+3.2*rise+blast*9)+.32*cos(5*a);
  pos.set(cos(a)*radius,sin(a)*radius,depth).applyQuaternion(plane.quaternion).add(plane.position);
  p.size=craft.size*(1.2+2.55*rise+3*blast)*(.76+.24*spread)*(1+.15*sin(a*13));
  p.alpha=(.18+.49*rise)*rise*(1-blast)**2*(1-.24*layer);
  if(p.mesh){
   p.mesh.position.copy(pos);p.mesh.scale.setScalar(p.size);p.mesh.material.opacity=p.alpha
  }
 }
}

function installWeather(){
 if(!ren.soft){
 ren.shadowMap.enabled=true;ren.shadowMap.type=T.PCFSoftShadowMap;
 scene.add(sun.target);sun.castShadow=true;
 sun.shadow.mapSize.set(1024,1024);
 Object.assign(sun.shadow.camera,{left:-10,right:10,top:10,bottom:-10,near:1,far:60});
 sun.shadow.camera.updateProjectionMatrix();
 sun.shadow.normalBias=.018;sun.shadow.bias=-.00016;
 shard=new T.BoxGeometry();
 }
 // Bake one shared alpha texture for all cloud banks and smoke.
 let n=91,rand=()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296);
 const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
 const ctx=canvas.getContext('2d');
 for(let i=0;i<240;i++){
  const a=rand()*pi*2,d=rand()**.65*91,u=128+cos(a)*d,v=128+sin(a)*d,
   g=ctx.createRadialGradient(u,v,0,u,v,(14+rand()*44)*(1-d/220));
  g.addColorStop(0,'rgba(255,255,255,.38)');g.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=g;ctx.fillRect(0,0,256,256)
 }
 smokeMap=new T.CanvasTexture(canvas);buildHalo();
 for(let i=0;i<36;i++){
  const mist=i%3===0;
  let a=(i%6+rand())*5800,b=(Math.floor(i/6)+rand())*5800;
  if(i===1){a=134300;b=133100}
  if(i===2){a=142000;b=129000}
  if(i===3){a=139500;b=134100}
  const level=mist?3900+rand()*1050:5850+rand()*1600;
  for(let j=0;j<(mist?1:4);j++){
   const sprite=new T.Sprite(new T.SpriteMaterial({map:smokeMap,depthWrite:false,fog:false,color:mist?0xc3d6e2:j===0?0xbacbdc:0xfff9f0}));
   sprite.scale.set(mist?9100:4100+rand()*3000,mist?1050:j===0?1350:1500+rand()*1500,1);
   scene.add(sprite);weather.push({sprite,a:a+(rand()-.5)*3300,b:b+rand()*1750,h:level+(j?rand()*580:0),mist})
  }
 }
}
function air(dt){
 if(!ren.soft){
 sun.target.position.copy(plane.position);
 sun.position.copy(plane.position).add(new T.Vector3(-14,8,-21));
 }
 let haze=0;
 for(const {sprite,a,b,h,mist} of weather){
  const dx=a-x-34800*Math.round((a-x)/34800),dz=b-z-drift*elapsed-34800*Math.round((b-z-drift*elapsed)/34800);
  const dist=Math.hypot(dx,dz,h-y);
  sprite.position.set(x+dx,h,z+dz);sprite.visible=dist<16900;
  if(!sprite.visible)continue;
  sprite.material.opacity=(mist?.45:.65)*clamp((16900-dist)/6800,0,1)*clamp((dist-350)/1700,0,1);
  haze=Math.max(haze,clamp(1-Math.hypot(dx/2600,dz/1900,(y-h)/(mist?380:750)),0,1))
 }
 scene.fog.density=.000052+.00019*haze+.000022*clamp((5300-y)/1800,0,1);
 const amount=state==='fly'&&!match?.finished?clamp((speed-230)/165,0,1):0;
 blurFlow.value.set(-sin(viewYaw-heading)*.45,-.14+(pitch-viewPitch)*.8,amount);
 if(shake>0){cam.rotation.z+=shake*sin(performance.now()*.091);shake=Math.max(0,shake-dt*.085)}
}
function removeBit(i){
 const [b]=bits.splice(i,1);
 if(b.mesh){scene.remove(b.mesh);b.mesh.material.dispose()}
}
function clearDamage(){
 while(bits.length)removeBit(bits.length-1);
 plane.visible=true;crashTime=shake=0;endDuel=''
}
function breakup(model,part,velocity,explosion=false,side=1){
 const random=()=>Math.random()-.5;
 const spec=model===plane?craft:planes[match?.aircraft]||craft;
 const origin=new T.Vector3(part===0?side*spec.tip[0]*.88:0,0,part===1?spec.jet[2]*.8:part===2?spec.jet[2]*.45:0).applyQuaternion(model.quaternion).add(model.position);
 for(let i=0;i<(explosion?49:9);i++){
  if(bits.length>=96)removeBit(0);
  const smoke=i<(explosion?13:2),fire=i<(explosion?6:1),hot=!smoke&&i%3===0;
  const color=fire?0xffae42:smoke?0x41434a:hot?0xffd477:i%2?0x697980:0x303943;
  const p=origin.clone(),v=velocity.clone().multiplyScalar(smoke?.035:explosion?.18+Math.random()*.27:.68+Math.random()*.26);
  const spread=explosion?62:25;
  v.add(new T.Vector3(random(),random()+(explosion?.38:0),random()).multiplyScalar(smoke?12:spread));
  const size=smoke?(explosion?14:2):hot?.12:(explosion?2.4:.55)*(.25+Math.random());
  let mesh;
  if(!ren.soft){
   mesh=smoke?new T.Sprite(new T.SpriteMaterial({map:smokeMap,color,depthWrite:false,blending:fire?T.AdditiveBlending:T.NormalBlending})):
    new T.Mesh(shard,hot?new T.MeshBasicMaterial({color}):new T.MeshPhongMaterial({color}));
   mesh.scale.set(size,size*.13,size*.6);mesh.position.copy(p);scene.add(mesh)
  }
  bits.push({mesh,p,v,size,color,smoke,fire,age:0,spin:random()*20,life:fire?.52:hot?.62:explosion?3:1.65})
 }
}
function simulateBits(dt){
 for(let i=bits.length-1;i>=0;i--){
  const b=bits[i],{mesh,p,v,smoke,size}=b;
  b.age+=dt;if(b.age>b.life){removeBit(i);continue}
  for(let t=dt;t>0;t-=.016){
   const h=Math.min(t,.016);
   v.y+=(smoke?9:-9.81)*h;v.multiplyScalar(Math.exp(-h*(smoke?.65:.38)));
   p.addScaledVector(v,h);if(smoke)p.z-=drift*h;
   const ground=floorAt(p.x,p.z)+size*.08;
   if(!smoke&&p.y<ground){
    p.y=ground;
    const normal=new T.Vector3(floorAt(p.x-2,p.z)-floorAt(p.x+2,p.z),4,floorAt(p.x,p.z-2)-floorAt(p.x,p.z+2)).normalize();
    if(v.dot(normal)<0)v.reflect(normal).multiplyScalar(.41);
    b.spin*=.65
   }
  }
  if(!mesh)continue;
  mesh.position.copy(p);
  if(smoke){mesh.scale.setScalar(size*(.55+b.age*1.9));mesh.material.opacity=.97*(1-b.age/b.life)}
  else{mesh.rotation.x+=b.spin*dt;mesh.rotation.z+=(b.spin+3)*dt}
 }
}
function wreck(model,velocity,result=''){
 for(const t of vapor)t.points.length=0;
 model.visible=false;effect('blast',.74,.82);breakup(model,-1,velocity,true);
 state='wreck';crashTime=0;endDuel=result;shake=.038;engineMix();
 $('msg').textContent=result||'Terrain contact';$('pause').hidden=$('touch').hidden=true;
 if(document.pointerLockElement&&(!match||result))document.exitPointerLock()
}
function crashView(dt){
 crashTime+=dt;
 const focus=plane.visible?rival.position:plane.position;
 if(!plane.visible){
  const back=28+22*crashTime;
  cam.position.set(focus.x-sin(heading+.23*crashTime)*back,focus.y+11+crashTime*17,focus.z+cos(heading+.23*crashTime)*back);
  cam.position.y=Math.max(cam.position.y,floorAt(cam.position.x,cam.position.z)+9)
 }
 cam.lookAt(focus);
 if(ren.soft){viewYaw=-cam.rotation.y;viewPitch=cam.rotation.x}
 if(state==='wreck'&&crashTime>1.75){
  if(endDuel)leave(endDuel);
  else if(match){spawn();ui('fly');flash=1.4;$('msg').textContent='Respawned'}
  else ui('crash')
 }
}

function reset(){recoveryRoll=0;rollRate=pitchRate=yawRate=stall=dragAccel=0;loadG=1;leveling=false;sonicReady=true;sonicStart=-Infinity;for(const t of vapor)t.points.length=0;clearDamage();power=accel=burst=0;x=1831*75;z=1525*92.5;y=5390;speed=250;heading=bank=pitch=elapsed=index=flash=0;centerView();$('msg').textContent=''}
reset();
function ui(s){
 $('fleet').hidden=!['ready','crash','won'].includes(s);
 state=s;$('status').hidden=!(match?.active&&s==='fly');$('online').hidden=s==='paused';$('summary').hidden=true;
 $('pause').className=match?'exit':'';let fly=s==='fly';$('launch').hidden=fly;$('pause').hidden=!fly;$('touch').hidden=!touch||!fly;$('controls').hidden=touch||!fly;
 $('go').textContent=({ready:'Start flight',paused:'Resume',won:'Fly again',crash:'Retry flight'}[s])+'   →';
 $('mode').textContent=s==='paused'?'Restart flight':free?'⇄   K2 challenge':'⇄   Free flight';
 lastMouse=null;ownGun.held=false;keys={};burst=0;leftHeld=pending=false;flare=0;
 if(!fly&&document.pointerLockElement)document.exitPointerLock();
 engineMix()
}
$('mode').onclick=()=>{if(state!=='paused')free=!free;reset();ui('ready')};
$('go').onclick=()=>{unlockSound();if(state==='won'||state==='crash')reset();ui('fly');lockMouse()};
$('pause').onclick=()=>match?leave('Duel ended'):ui('paused');
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{$('full').hidden=true}};
$('sound').onclick=toggleAudio;
onkeydown=e=>{
 if(!$('lobby').hidden){if(e.key==='Escape'&&!connecting)leave();return}
 if(e.key.toLowerCase()==='m'){if(!e.repeat)toggleAudio();return}
 if(match&&['p','r','escape'].includes(e.key.toLowerCase())){if(e.key.toLowerCase()==='p'&&!e.repeat)leave('Duel ended');return}
 let k=e.key.toLowerCase();
 if(k==='f'&&state==='fly'){levelWings();return}
 if([' ','arrowleft','arrowright','arrowup','arrowdown','enter'].includes(k))e.preventDefault();if(!e.repeat){if(!loaded||swapping)return;if(k===' '&&state==='fly')pending=true;if(k==='p'||k==='escape'){if(state==='fly')ui('paused');else if(state==='paused'&&k==='p'){ui('fly');lockMouse()}}else if(state!=='fly'&&(k==='enter'||k===' ')){$('go').click();return}else if(k==='r'){reset();ui('ready')}}if(!e.repeat||k!==' '||keys[k])keys[k]=true}
onkeyup=e=>{keys[e.key.toLowerCase()]=false;if(e.key===' ')ownGun.held=false};onblur=()=>{lastMouse=null;keys={};pending=leftHeld=false;if(!match&&state==='fly')ui('paused')};
$('level').onclick=levelWings;
for(let b of document.querySelectorAll('[data-k]')){b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);keys[b.dataset.k]=true;if(b.dataset.k===' ')pending=true};b.onlostpointercapture=()=>keys[b.dataset.k]=false}
function radar(){
 const el=$('radar');el.hidden=state!=='fly';if(el.hidden)return;
 const c=el.getContext('2d'),k=110/7800;
 c.save();c.translate(110,110);c.fillStyle='#102b40';c.fillRect(-110,-110,220,220);
 const course=heading+(cos(pitch)<0?pi:0);c.rotate(-course);c.globalAlpha=.67;
 c.drawImage(atlas,-x*k,-z*k,180000*k,222000*k);c.globalAlpha=1;
 c.strokeStyle='#ffffff50';c.beginPath();c.arc(0,0,54,0,pi*2);c.stroke();
 c.fillStyle='#fff';c.font='bold 17px Arial';c.textAlign='center';c.fillText('N',0,-85);
 if(!free){
 c.strokeStyle='#ffd34d';c.lineWidth=3;c.beginPath();c.moveTo(0,0);for(let [a,b] of path.slice(index))c.lineTo((a-x)*k,(b-z)*k);c.stroke();
 let [a,b]=path[index];c.beginPath();c.arc((a-x)*k,(b-z)*k,7,0,2*pi);c.fillStyle='#ffcf39';c.fill()
 }
 if(match?.seen){
  let u=(match.enemy.x-x)*k,v=(match.enemy.z-z)*k,f=Math.max(1,Math.hypot(u,v)/99);
  c.fillStyle='#ff4f3a';c.beginPath();c.arc(u/f,v/f,8,0,pi*2);c.fill()
 }
 c.rotate(course);c.beginPath();c.moveTo(0,-15);c.lineTo(10,11);c.lineTo(0,6);c.lineTo(-10,11);c.closePath();c.strokeStyle='#14354b';c.lineWidth=2;c.stroke();c.fillStyle='#fff';c.fill();c.restore()
}
let last=0,slow=0;
function advance(dt){
 elapsed+=dt;flash-=dt;if(match?.active){match.clock+=1000*dt;record(match)}
 trackEnemy(dt);steer(dt);drive(dt);
 x+=speed*sin(heading)*cos(pitch)*dt;z-=speed*cos(heading)*cos(pitch)*dt;y=Math.min(11500,y+speed*sin(pitch)*dt);
 if(x<260||z<260||x>179650||z>221650){
 heading=Math.atan2(90000-x,z-111000)+(cos(pitch)<0?pi:0);aimYaw=viewYaw=heading;bank=rollRate=yawRate=0;x=clamp(x,280,179630);z=clamp(z,280,221630);flash=2;$('msg').textContent='Returning to the range'
 }
 sampleVapor();
 if(y<floorAt(x,z)+5){y=floorAt(x,z)+4;plane.position.set(x,y,z);wreck(plane,new T.Vector3(0,0,-speed).applyQuaternion(plane.quaternion));return}
 checkMach();
 if(!free){
 let [a,b,h,name]=path[index];
 if(Math.hypot(a-x,b-z,h-y)<275){
 flash=1.1;$('msg').textContent='✓  '+name;
 if(++index===path.length){ui('won');$('msg').textContent='Route complete  ·  '+elapsed.toFixed(1)+' s'}
 }}
}
function frame(now){
 requestAnimationFrame(frame);if(!loaded)return;
 const delta=(now-last)/1000;last=now;
 if(ren.soft&&state!=='wreck'&&state!=='fly'&&frame.cache===state+free+innerWidth+innerHeight)return;frame.cache=state+free+innerWidth+innerHeight;
 if(state==='fly'){

 if(!ren.soft&&delta>.044&&quality>.8){if(++slow>32){quality-=.2;slow=0;resize()}}else slow=Math.max(0,slow-1);
 for(let t=Math.min(.16,delta);t>0&&state==='fly';t-=.016)advance(Math.min(.016,t))
 }
 const agl=y-floorAt(x,z),crs=((Math.round((heading+(cos(pitch)<0?pi:0))*180/pi)%360)+360)%360;
 if(state==='fly'&&flash<=0){
 let danger=agl<130;
 for(let n=1;n<=6;n++)danger ||= y+sin(pitch)*speed*n*.5<floorAt(x+sin(heading)*cos(pitch)*speed*n*.5,z-cos(heading)*cos(pitch)*speed*n*.5)+55;
 $('msg').textContent=danger?'↑  PULL UP':stall>.08?'LOW SPEED · ADD THRUST':''
 }
 $('spd').textContent=Math.round(speed*3.6);$('alt').textContent=Math.round(y).toLocaleString('en-US');
 $('agl').textContent=Math.max(0,Math.round(agl))+' M AGL';
 $('bearing').textContent=String(crs).padStart(3,'0')+'°  HDG · M '+machNumber().toFixed(2);
 ring.visible=!free&&index<path.length&&state!=='ready';
 if(match?.active){
 const m=match;
 const left=Math.max(0,MAX_DAMAGE-m.scores[1-m.slot]),right=Math.max(0,MAX_DAMAGE-Math.max(m.hits,m.scores[m.slot]));
 $('tag').textContent='1V1   /   '+Math.round(m.rtt)+' MS';
 $('label').textContent='You  '+left+'%    ·    Rival  '+right+'%';
 const warnings=['WING','TAIL','ENGINE'].filter((n,i)=>m.systems[i]>=15);
 $('status').textContent=(m.jam?'OVERHEAT  '+m.jam.toFixed(1)+' s':'GUN HEAT  '+Math.round(m.heat*100)+'%')+(warnings.length?'   /   '+warnings.join(' + ')+' DAMAGED':'');
 $('status').style.color=m.jam||warnings.length?'#ffaf84':'#c4eeff';
 if(m.stale)$('msg').textContent='Signal lost · Reconnecting…'
 }else if(state==='ready'){
 $('tag').textContent=craft.label.toUpperCase()+'   /   '+(free?'FREE FLIGHT':'12 GATES');
 $('label').textContent=free?'Explore the Karakoram':'K2 ascent'
 }else if(index===path.length){$('label').textContent='K2 ascent';$('tag').textContent='12 / 12  ·  COMPLETE'}
 else if(free){
 $('tag').textContent='FREE FLIGHT   /   '+Math.floor(elapsed/60)+':'+String(Math.floor(elapsed%60)).padStart(2,'0');
 $('label').textContent=(37-z/111000).toFixed(3)+'° N    '+(75+x/90000).toFixed(3)+'° E'
 }else{
 let [a,b,h,name]=path[index],angle=Math.atan2(a-x,z-b)-heading-(cos(pitch)<0?pi:0),turn=Math.atan2(sin(angle),cos(angle));
 ring.position.set(a,h,b);ring.rotation.y=Math.atan2(x-a,z-b);
 $('tag').textContent=(index+1)+' / 12   ·   '+(Math.hypot(a-x,b-z,h-y)/1000).toFixed(2)+' KM';
 $('label').textContent=(turn<-.1?'◀  ':'')+name+(turn>.1?'  ▶':'')+(abs(h-y)>120?(h>y?'  ↑':'  ↓'):'')
 }
 engineMix();
 plane.position.set(x,y+.065*sin(now*.002),z);plane.rotation.set(pitch,-heading,-bank,'YXZ');
 animateFX();
 chase(Math.min(.16,delta));
 if(state==='ready'&&!ren.soft){
 const back=Math.max(22,13/cam.aspect)*craft.size,angle=.77+.18*sin(now*.0003);
 cam.position.set(x+back*.82*sin(angle),y+.27*back,z+back*.82*cos(angle));cam.lookAt(x,y+.05*back,z)
 }
 const fxDt=Math.min(.15,Math.max(0,delta));
 if(state==='wreck')crashView(fxDt);
 if(state==='crash')crashView(0)
 if(state!=='paused'&&state!=='crash')simulateBits(fxDt);
 updateHalo();updateVapor();air(fxDt);sky.position.copy(cam.position);updateTiles();radar();ren.render(scene,cam);sight()
}
$('go').disabled=$('mode').disabled=true;$('go').textContent='Loading terrain…';
Promise.all([airframe(0),loadRange()]).then(([group])=>{installFX();installWeather();fitAirframe(group);badge();loaded=true;ui('ready');$('online').disabled=$('go').disabled=$('mode').disabled=false;requestAnimationFrame(frame)}).catch(err=>{console.error(err);$('go').textContent='Retry loading';$('go').disabled=false;$('go').onclick=()=>location.reload()});
function software(){
const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d'),list=[];
let W,H,F,M,rot,cp,sp,ct,st,C,fade;
function project(x,y,z){
x-=C.x;y-=C.y;z-=C.z;
let v=x*st-z*ct,d=v*cp+y*sp;
return [F*(x*ct+z*st)/Math.max(1,d),-F*(y*cp-v*sp)/Math.max(1,d),d]}
function poly(v,c){ctx.fillStyle=c;ctx.beginPath();for(let a of v)ctx.lineTo(a[0],a[1]);ctx.closePath();ctx.fill()}
function oval(x,y,w,h,c){ctx.fillStyle=c;ctx.beginPath();ctx.ellipse(x,y,abs(w),abs(h),0,0,pi*2);ctx.fill()}
function tint(c,l,f=fade){let g=1-f;return 'rgb('+[Math.min(255,((c>>16)*l*g+255*f)|0),Math.min(255,((c>>8&255)*l*g+201*f)|0),Math.min(255,((c&255)*l*g+158*f)|0)]+')'}
function aircraft(model=plane){
model.updateMatrixWorld();let faces=[],v=new T.Vector3;
for(let o of model.children){let g=o.geometry,ps=g.attributes.position,ids=g.index.array,pts=[];
for(let i=0;i<ps.count;i++){v.fromBufferAttribute(ps,i).applyMatrix4(o.matrixWorld);pts.push(project(v.x,v.y,v.z))}
for(let i=0;i<ids.length;i+=3){let a=pts[ids[i]],b=pts[ids[i+1]],c=pts[ids[i+2]];
if((b[0]-a[0])*(c[1]-a[1])>(b[1]-a[1])*(c[0]-a[0]))continue;
v.fromBufferAttribute(g.attributes.normal,ids[i]).transformDirection(o.matrixWorld);
faces.push([a[2]+b[2]+c[2]-(0),[a,b,c],tint(o.material.color.getHex(),.74+.34*v.y+.16*v.x,0)])}}
ctx.lineWidth=1;for(let [,p,c] of faces.sort((a,b)=>b[0]-a[0])){poly(p,c);ctx.strokeStyle=c;ctx.stroke()}
}
return {soft:true,domElement:canvas,setPixelRatio(){},setSize(w,h){W=canvas.width=w;H=canvas.height=h},render(){
C=cam.position;F=.5*H*zoom/Math.tan(cam.fov*pi/360);ct=cos(-cam.rotation.y);st=sin(-cam.rotation.y);cp=cos(cam.rotation.x);sp=sin(cam.rotation.x);
ctx.save();ctx.translate(W/2,H/2);// Equivalent upright terrain basis with a half roll during inverted flight.
const inverted=cp<0;
if(inverted){ct=-ct;st=-st;cp=-cp}
cp=Math.max(.0001,cp);ctx.rotate(cam.rotation.z+(inverted?pi:0));
let L=W+H,horizon=clamp(F*sp/cp,-L,L);
let grad=ctx.createLinearGradient(0,horizon-H*.39,0,horizon);grad.addColorStop(0,'#305e89');grad.addColorStop(.55,'#92bad4');grad.addColorStop(1,'#cad7df');ctx.fillStyle=grad;ctx.fillRect(-L,-L,L*2,L*2);
let s=project(C.x+340,C.y+135,C.z-1000);if(s[2]>1){let glow=ctx.createRadialGradient(s[0],s[1],0,s[0],s[1],H*.3);glow.addColorStop(0,'#fff9bf');glow.addColorStop(1,'#ffc28500');oval(...s.slice(0,2),H*.3,H*.3,glow);oval(s[0],s[1],F*.042,F*.042,'#fffedc')}
grad=ctx.createLinearGradient(0,horizon,0,horizon+H*.46);grad.addColorStop(0,'#ffd4a3');grad.addColorStop(.7,'#b9c7cd');grad.addColorStop(1,'#889baf');ctx.fillStyle=grad;ctx.fillRect(-L,horizon,L*2,L);
let step=Math.max(3,Math.ceil(W/345));
for(let u=-L*.67;u<L*.67;u+=step){
 let top=L,rx=u/F,dx=st+rx*ct,dz=-ct+rx*st;
 for(let d=12;d<43000;d+=Math.max(48,d*.024)){
 let a=C.x+dx*d,b=C.z+dz*d;if(a<0||a>179920||b<0||b>221905)break;
 let i=Math.round(a/75),j=Math.round(b/92.5),h=floorAt(a,b)-C.y;
 let depth=d*cp+h*sp;if(depth<1)continue;
 let v=F*(d*sp-h*cp)/depth;
 if(v>=top)continue;
 let k=4*(i+j*2400),f=1-Math.exp(-d*d/260000000);
 ctx.fillStyle='rgb('+[0,1,2].map(n=>Math.round(texels[k+n]*(1-f)+[202,215,223][n]*f))+')';
 ctx.fillRect(u,v,step+1,top-v+1);top=v;if(top<-L)break
 }}
for(const {sprite} of weather){
 if(!sprite.visible)continue;
 const [u,v,d]=project(...sprite.position.toArray());
 if(d<800)continue;
 const w=F*sprite.scale.x/d,h=F*sprite.scale.y/d;
 ctx.globalAlpha=sprite.material.opacity*.61;
 ctx.drawImage(smokeMap.image,u-w/2,v-h/2,w,h);ctx.globalAlpha=1
}
if(ring.visible){let [u,v,d]=project(...ring.position.toArray());if(d>2){ctx.beginPath();ctx.arc(u,v,275*F/d,0,pi*2);ctx.strokeStyle='#ffbf38';ctx.lineWidth=Math.max(2,16*F/d);ctx.stroke()}}
ctx.save();ctx.lineCap='round';
for(const t of vapor){
 let prev=null;
 for(const pt of t.points){
  const [u,v,d]=project(...pt.pos.toArray()),age=(elapsed-pt.time)/trailLife;
  if(d<1||d>3000){prev=null;continue}
  if(prev){
   const w=(.12+1.4*age)*F/d;
   ctx.beginPath();ctx.moveTo(prev[0],prev[1]);ctx.lineTo(u,v);
   for(const [width,opacity] of [[3,.13],[1.6,.25],[.72,.64]]){
    ctx.lineWidth=Math.max(.5,w*width);ctx.globalAlpha=opacity*(1-age)**1.6*Math.min(1,850/d);
    ctx.strokeStyle='#f4faff';ctx.stroke()
   }
  }
  prev=[u,v]
 }
}
ctx.restore();
if(rival?.visible&&project(...rival.position.toArray())[2]>20)aircraft(rival);
if(plane.visible)aircraft();
ctx.save();
for(const p of halo){
 if(!p.alpha)continue;
 const [u,v,d]=project(p.pos.x,p.pos.y,p.pos.z);
 if(d<2)continue;
 const size=p.size*F/d;
 ctx.globalAlpha=p.alpha;
 ctx.drawImage(smokeMap.image,u-size/2,v-size/2,size,size)
}
ctx.restore();
for(const bit of bits){
 const [u,v,d]=project(...bit.p.toArray());
 if(d>1){const radius=F*bit.size/d*.5;ctx.globalAlpha=1-bit.age/bit.life;oval(u,v,radius,radius,'#'+bit.color.toString(16));ctx.globalAlpha=1}
}
function effects2D(){
 const point=(a,b,c)=>{let p=new T.Vector3(a,b,c).applyMatrix4(plane.matrixWorld);return project(p.x,p.y,p.z)};
 function line(a,b,color,width){ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()}
 ctx.save();ctx.lineCap='round';
 if(power>0){
 const [dx,dy,dz]=craft.jet;
 for(const side of dx?[-1,1]:[1]){
  let a=point(dx*side,dy,dz),b=point(dx*side,dy,dz+.95+4.35*power+.1*sin(elapsed*81));
  for(let [w,c] of [[1.45,'#207aff55'],[.89,'#1e72ff'],[.43,'#60dbff'],[.16,'#e1ffff']])line(a,b,c,w*F/a[2])
 }}
 ctx.restore()
}
if(plane.visible)effects2D();
ctx.restore()
}}}
