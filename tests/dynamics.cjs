const fs=require('fs'),THREE=require('../dist/client/three.js'),soft=process.argv[2],noop=()=>{},ctx=new Proxy({},{get:(_,p)=>p==='getImageData'?()=>({data:new Uint8Array(2400*2400*4)}):()=>({addColorStop:noop})}),els={},document={addEventListener:noop,body:{prepend:noop},createElement:()=>({getContext:k=>k==='webgl2'&&soft?null:ctx}),getElementById:k=>els[k]??={value:'',hidden:true,setAttribute:noop,style:{},getContext:()=>ctx,click(){this.onclick()}},querySelectorAll:()=>[]},matchMedia=()=>({}),innerWidth=1200,innerHeight=700,devicePixelRatio=1,requestAnimationFrame=noop,fetch=async n=>new Response(fs.readFileSync('dist/client/'+n));
THREE.WebGLRenderer=class{shadowMap={};setSize(){}setPixelRatio(){} capabilities={getMaxAnisotropy:()=>4};render(s,c){s.updateMatrixWorld();c.updateMatrixWorld()}};
THREE.TextureLoader.prototype.load=function(n,done){if(!n.startsWith('blob:'))fs.accessSync('dist/client/'+n);const t=new THREE.Texture();done?.(t);return t};
THREE.TextureLoader.prototype.loadAsync=async n=>{if(!n.startsWith('blob:'))fs.accessSync('dist/client/'+n);return new THREE.Texture()};
eval(fs.readFileSync('dist/client/game.js','utf8')+`
setTimeout(async()=>{
if(!loaded)throw Error('loading');
function check(ok,msg){if(!ok)throw Error(msg)}
function run(n){for(let i=0;i<n;i++){advance(.01);chase(.01);check(state==='fly'&&Number.isFinite(bank+pitch+heading+speed+cam.position.x),'invalid state')}}
function start(){reset();ui('fly');free=true;y=7000}
for(let id=0;id<3;id++){
 reset();ui('ready');await choose(id);
 check(selected===id,'selection');
 for(const dir of [-1,1]){
  start();keys=dir>0?{d:true}:{a:true};run(520);
  console.log(craft.id,'roll',Math.round(bank*180/pi),'heading change',heading);
  check(dir*bank>4*pi&&abs(heading)<.03,'axial');
  keys={};run(70);check(abs(rollRate)<.005,'stop');
  levelWings();run(240);check(abs(wrap(bank))<.01,'level')
 }
 start();pitch=pi;viewPitch=pi;const prev=gunRay().dir;levelWings();check(gunRay().dir.distanceTo(prev)<.0001,'pole recovery');run(250);check(abs(wrap(bank))<.01&&recoveryRoll===0,'inverted level');
 start();bank=pi/2;keys.arrowup=true;run(50);check(heading>.23&&abs(pitch)<.06,'local pitch');
 start();run(90);let straight=speed;
 start();keys.arrowup=true;run(90);let pull=speed;
 start();pitch=-.6;run(90);let dive=speed;
 start();bank=1.17;run(90);let turn=speed;
 console.log({straight,pull,dive,turn});
 check(pull<straight&&dive>straight&&turn<straight,'energy');
 start();const rho=density(y);check(resistance(440,rho,1,false)>resistance(250,rho,1,false),'speed drag');
 check(resistance(440,rho,1,false)>resistance(440,density(10500),1,false),'density');
 check(resistance(250,rho,5,false)>resistance(250,rho,1,false),'induced');
 start();keys.s=true;for(let j=0;j<3200&&stall<.1;j++)run(1);console.log('low speed',speed,pitch,stall);check(stall>0&&pitch<0,'low speed');keys={w:true};run(500);check(!stall,'recovered');
}
console.log('physics OK')
},1200)`)
