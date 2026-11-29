import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

import { START_PAD, nextPad, planJump } from './course.mjs';

import { unlockSound, toggleSound, sound, soundState } from './sound.mjs';

const $ = id => document.getElementById(id);
const canvas = $('scene'), view = $('view'), button = $('charge'), forward = $('forward');
const orbitAnchor=new T.Vector2();
const stage = new T.Scene();
const bgcolor = 0xdcebe5;
let renderer, cam, controls, model, free = false;
let active = null, began = 0, jumpStart = -1, launchPower = 0, count = 0, charge = 0, pose = 'loading', failure = '', frames = 0;
let chargedCue=false;
let pending = null, pendingTimer = false;
function drawSoon(){
  if(failure || pending!==null || !model) return;
  pendingTimer=document.hidden;
  const draw=now=>{pending=null;animate(now);};
  pending=pendingTimer?setTimeout(()=>draw(performance.now()),32):requestAnimationFrame(draw);
}
function refreshClock(){
  if(pending!==null){pendingTimer?clearTimeout(pending):cancelAnimationFrame(pending);pending=null;}
  drawSoon();
}
const HOLD = 1050, LAND = 380, MIN_HEIGHT = .31, MAX_HEIGHT = 1.22;
// Start at full extension on contact, then squash and overshoot twice.
const jellyKeys = [[0,1],[.20,-.46],[.45,.39],[.67,-.15],[.84,.075],[1,0]];
function landingJelly(t){
  for(let i=1;i<jellyKeys.length;i++){
    const [b,y]=jellyKeys[i], [a,x]=jellyKeys[i-1];
    if(t<=b)return mix(x,y,easing(clamp((t-a)/(b-a))));
  }
  return 0;
}
const START = START_PAD.h, DROP = 460;
let current=START_PAD, next=nextPad(current), flight=null, inputClassic=false, score=0, dead=false;
const pads=new Map(), follow=new T.Vector3(), followGoal=new T.Vector3();
let lastFrame=0;
const padColors=[[0x4c886f,0x85ba94],[0x565a63,0x777d87],[0x547896,0x8bacca],[0xa56f55,0xe2ac88]];
const root = new T.Group(), body = new T.Group();
let head, neckY;
const headScale = new T.Vector3(1,1,1);
// The body caves in immediately; the head doesn't get the memo for ~300 ms.
const squashBody = power => 1-.69*(1-Math.pow(1-power,3.6));
const squashHead = power => 1-.39*easing(clamp((power-.28)/.72));
function headRebound(ms, power){
  const phase=clamp((ms-42)/189), strength=1-squashHead(power);
  return 1-strength*(1-easing(phase))-.44*strength*Math.sin(2*Math.PI*phase)*Math.sin(Math.PI*phase)**2;
}
const heightFor = power => MIN_HEIGHT + (MAX_HEIGHT-MIN_HEIGHT)*power;
const airFor = height => 665*Math.sqrt(height/MAX_HEIGHT);
root.position.set(0, START, 0); root.add(body); stage.add(root);
const fixedLook = new T.Vector3(0, 1.30, 0), orbitLook = new T.Vector3(.36, 1.36, -.23);
const fixedOffset = new T.Vector3(-5.6, 7.9, 7.3);
const clock = () => performance.now();
const mix = (a,b,t) => a + (b-a)*t;
const clamp = t => Math.min(1, Math.max(0,t));
const easing = t => t*t*(3-2*t);
const text = s => {if ($('status').textContent !== s) $('status').textContent = s;};

function fallback(error){
  failure = error?.message || String(error); pose = 'error';
  button.disabled = forward.disabled = true; $('free').disabled = true; $('reset').disabled = true;
  canvas.hidden = true; $('fallback').src = 'data:image/jpeg;base64,'+$('still').textContent.trim(); $('fallback').hidden = false;
  const gl2 = (() => {try {return !!document.createElement('canvas').getContext('webgl2');} catch {return false;}})();
  const inApp = /QQ\/|MicroMessenger|Weibo|AlipayClient|DingTalk|BytedanceWebview/i.test(navigator.userAgent);
  $('mode').textContent = '静态三视图';
  if (!gl2) {
    text('这个浏览器不支持 3D');
    $('hint').textContent = inApp
      ? '在 QQ / 微信里点右上角「···」→ 在浏览器打开，就能玩了。'
      : '换用 Chrome、Edge、Safari 等支持 WebGL 2 的浏览器打开。';
  } else {
    text('场景没能加载完');
    $('hint').textContent = '网络可能没传完整，下拉刷新一次；还是不行就多等几秒再试。';
  }
  console.error(error);
}
function labelTexture(num, color){
  const el = document.createElement('canvas'); el.width=256; el.height=128;
  const ctx = el.getContext('2d'); ctx.fillStyle='#ffffff24'; ctx.beginPath(); if(ctx.roundRect)ctx.roundRect(12,16,232,96,22);else ctx.rect(12,16,232,96);ctx.fill();
  ctx.fillStyle=color; ctx.font='bold 61px monospace'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(num,128,67);
  const tex=new T.CanvasTexture(el); tex.colorSpace=T.SRGBColorSpace; return tex;
}
const mat = color => new T.MeshStandardMaterial({color,roughness:.87});
function block(p){
  const {x,z,w,h,i}=p, group=new T.Group(); group.position.set(x,0,z); stage.add(group);
  const [side,top]=padColors[i%padColors.length];
  const slab=(y,a,color)=>{const piece=new T.Mesh(new RoundedBoxGeometry(w,a,w,2,.022),mat(color));piece.position.y=y;group.add(piece);};
  slab(h*.106,h*.213,side);slab(h*.45,h*.49,i%4===1?0xa0a3a7:0xe2eae1);slab(h*.85,h*.30,top);
  const label = new T.Mesh(new T.PlaneGeometry(.65,.33),new T.MeshBasicMaterial({map:labelTexture(String(i+1).padStart(2,'0'),'#163844'),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));
  label.rotation.x=-Math.PI/2; label.position.set(0,h+.004,w*.32); group.add(label);
  const shade=blurDisk('#163e395b');shade.position.set(-.30,-.025,.2);shade.scale.set(w*1.55,w*1.45,1);group.add(shade);
  pads.set(i,group);
}
function discardPad(i){
  const group=pads.get(i); if(!group)return;
  group.removeFromParent();group.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose();});pads.delete(i);
}
function showPads(){
  if(!pads.has(current.i))block(current);
  if(!pads.has(next.i))block(next);
  for(const i of pads.keys())if(i<current.i-1)discardPad(i);
  $('padNumber').textContent=String(next.i+1).padStart(2,'0')+' / 下一台';
}
function blurDisk(color){
  const el=document.createElement('canvas'); el.width=el.height=128;
  const g=el.getContext('2d'), grad=g.createRadialGradient(64,64,5,64,64,63);
  grad.addColorStop(0,color);grad.addColorStop(.55,color);grad.addColorStop(1,'#0000');g.fillStyle=grad;g.fillRect(0,0,128,128);
  const map=new T.CanvasTexture(el); map.colorSpace=T.SRGBColorSpace;
  const mesh=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false})); mesh.rotation.x=-Math.PI/2; stage.add(mesh); return mesh;
}
let shadow;
function world(){
  stage.background=new T.Color(bgcolor);stage.fog=new T.Fog(bgcolor,12,25);
  stage.add(new T.HemisphereLight(0xfff8ed,0xbdccd5,2.0));
  const sun=new T.DirectionalLight(0xfff0df,1.75);sun.position.set(-3,6,5);stage.add(sun);
  const fill=new T.DirectionalLight(0xcbe7ff,.65);fill.position.set(3,2,-3);stage.add(fill);
  const floor=new T.Mesh(new T.PlaneGeometry(100,100),new T.MeshBasicMaterial({color:bgcolor}));floor.rotation.x=-Math.PI/2;floor.position.y=-.035;stage.add(floor);
  const grid=new T.GridHelper(28,28,0x739c93,0x739c93);grid.material.transparent=true;grid.material.opacity=.16;grid.position.y=-.028;stage.add(grid);
  showPads(); updateFollowGoal();follow.copy(followGoal);resetCamera();
  shadow=blurDisk('#23424477');shadow.position.set(0,START+.007,0);shadow.scale.set(1.48,.95,1);
}
function setCameraState(){
  view.classList.toggle('orbit',free);
  $('free').setAttribute('aria-pressed',String(free));
  forward.hidden=!free;
  $('mode').textContent=free?'自由镜头':'固定镜头';
  $('hint').textContent=free?'拖动画面转镜头，双指缩放；按蓝色按钮跳向下一台。':'按住画面，松手跳向下一台。绿色按钮只往上跳。';
}
function updateFollowGoal(){
  followGoal.set(mix(current.x,next.x,.45),0,mix(current.z,next.z,.45));
}
function resetRun(){
  for(const i of pads.keys())discardPad(i);
  current=START_PAD;next=nextPad(current);flight=null;active=null;dead=false;jumpStart=-1;pose='idle';score=count=0;
  $('score').textContent=$('count').textContent='0';$('retry').hidden=true;button.disabled=forward.disabled=false;setPower(0);
  root.visible=true;root.rotation.y=0;root.position.set(0,START,0);showPads();updateFollowGoal();follow.copy(followGoal);resetCamera();text(free?'按住蓝色按钮，松手跳台。':'按住画面，松手跳台。');drawSoon();
}
function resetCamera(){
  controls.enabled=false;
  controls.target.copy(free?orbitLook:fixedLook);
  if(free){orbitAnchor.set(root.position.x,root.position.z);controls.target.x+=orbitAnchor.x;controls.target.z+=orbitAnchor.y;}
  else controls.target.add(follow);
  cam.position.copy(controls.target).add(fixedOffset);cam.zoom=1;cam.updateProjectionMatrix();
  controls.update(); controls.enabled=free;
}
function resize(){
  const vh=window.visualViewport?.height || innerHeight || 640;
  const wanted=Math.round(Math.min(590, Math.max(215,vh-(free?326:268))));
  if(canvas.style.height!==wanted+'px') canvas.style.height=wanted+'px';
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h) return;
  if(w===canvas._w&&h===canvas._h) return;
  canvas._w=w;canvas._h=h;renderer.setSize(w,h,false);
  const a=w/h, hh=Math.max(2.49,2.77/a);cam.left=-hh*a;cam.right=hh*a;cam.top=hh;cam.bottom=-hh;cam.updateProjectionMatrix();
}
function setPower(p){
  charge=p;const s=Math.round(100*p)+'%';
  if($('powerText').textContent!==s) $('powerText').textContent=s;
  $('power').style.transform=`scaleX(${p})`;
}
function press(id,classic){
  const now=clock();
  if(!model||failure||dead||active!==null||jumpStart>=0)return false;
  unlockSound();sound(classic?'tap':'poke');chargedCue=false;active=id;inputClassic=classic;began=now;pose='charging';button.dataset.down=String(!classic);forward.dataset.down=String(classic);text(classic?'蓄力跳台…':'正在蓄力…');drawSoon();return true;
}
function stop(id,launch){
  if(active!==id || id===null) return;
  const now=clock(), p=clamp((now-began)/HOLD);
  active=null;button.dataset.down=forward.dataset.down='false';setPower(0);
  if(launch){
    unlockSound();sound(inputClassic?'jump':'vertical',p,count);launchPower=p;flight=planJump(current,next,root.position.x,root.position.z,p,inputClassic);
    if(inputClassic)root.rotation.y=Math.atan2(next.x-root.position.x,next.z-root.position.z);
    jumpStart=now;count++;$('count').textContent=String(count);pose='air';text(inputClassic?'跳！':p>=.85?'发射！方向：正上方。':'起跳！');
  }
  else {pose='idle';text('蓄力取消');}
  drawSoon();
}
function initInput(){
  for(const [el,classic] of [[button,false],[forward,true],[canvas,true]]){
    el.addEventListener('pointerdown',e=>{
      if(e.button!==0||(el===canvas&&free))return;
      e.preventDefault();if(press(e.pointerId,classic)){try{el.setPointerCapture(e.pointerId)}catch{}}
    });
    el.addEventListener('lostpointercapture',e=>stop(e.pointerId,false));
    el.addEventListener('contextmenu',e=>e.preventDefault());
  }
  window.addEventListener('pointerup',e=>stop(e.pointerId,true));
  window.addEventListener('pointercancel',e=>stop(e.pointerId,false));
  document.addEventListener('keydown',e=>{
    if(!['Space','KeyJ'].includes(e.code)||e.altKey||e.ctrlKey||e.metaKey||e.target.closest?.('input,textarea,select,[contenteditable],.cam,#retry'))return;
    e.preventDefault();if(!e.repeat)press(e.code,e.code==='Space');
  });
  document.addEventListener('keyup',e=>{if(active===e.code){e.preventDefault();stop(e.code,true);}});
  $('retry').onclick=()=>{unlockSound();sound('tap');resetRun();};
  $('sound').onclick=()=>{const off=toggleSound();$('sound').textContent=off?'音效关':'音效开';$('sound').setAttribute('aria-pressed',String(!off));};
  window.addEventListener('blur',()=>stop(active,false));
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop(active,false);refreshClock();});
  $('free').onclick=()=>{stop(active,false);free=!free;setCameraState();resetCamera();resize();};
  $('reset').onclick=resetCamera;
}
function animate(now){
  if(failure)return;
  let sy=1, hy=1, lift=0, neckStretch=0;
  const dt=lastFrame?Math.min(64,Math.max(0,now-lastFrame)):16;lastFrame=now;
  if(active!==null){
    const p=clamp((now-began)/HOLD);setPower(p);sy=squashBody(p);hy=squashHead(p);
    if(p>=1){if(!chargedCue){chargedCue=true;sound('ready');}text('压缩完成，可发射。');}
    else if(p>=.54) text('脑袋也开始配合了。');
    else if(p>=.16) text('身体已下蹲，脑袋尚未收到通知。');
  }else if(jumpStart>=0){
    const ms=Math.max(0,now-jumpStart), height=heightFor(launchPower), air=airFor(height);
    const impact=mix(.68,1,launchPower), progress=clamp(ms/air);
    root.position.x=mix(flight.x,flight.toX,progress);root.position.z=mix(flight.z,flight.toZ,progress);
    if(ms<air){
      const t=progress, stretch=Math.sin(Math.PI*t);
      const fall=easing(clamp((t-.50)/.42))*impact;
      lift=height*4*t*(1-t);
      sy=mix(squashBody(launchPower),1,easing(clamp(ms/104)))+.070*stretch;
      hy=headRebound(ms,launchPower)+.015*stretch+.54*fall;
      neckStretch=.29*fall;
      if(t>.68)text('身体落下来了，脑袋还在路上。');
    }else if(flight.hit==='miss'){
      const t=clamp((ms-air)/DROP);lift=-2.3*t*t;hy=1+.54*impact*(1-t);neckStretch=.29*impact*(1-t);
      if(!flight.missCue){flight.missCue=true;sound('miss');}pose='fall';text('头够长，腿还是差一点。');
      if(t>=1){dead=true;jumpStart=-1;pose='over';root.visible=false;button.disabled=forward.disabled=true;$('retry').hidden=false;text('没踩到台。');}
    }else if(ms<air+LAND){
      pose='land';const t=(ms-air)/LAND, shake=landingJelly(t)*impact;
      sy=1-.19*impact*Math.sin(Math.PI*clamp(t/.55));
      hy=1+.54*shake;
      neckStretch=(shake<0?.12:.29)*shake;
      if(t>=.20&&!flight.jellyCue){flight.jellyCue=true;sound('jelly',launchPower);}
      text('啵哟哟——');
    }else{
      pose='idle';jumpStart=-1;
    }
    if(ms>=air&&pose!=='fall'&&pose!=='over'&&!flight.settled){
      flight.settled=true;sound('land',launchPower,flight.hit==='next'?next.i:current.i);
      if(flight.hit==='next'){
        sound('score',launchPower,score+1);current=next;next=nextPad(current);score++;$('score').textContent=String(score);showPads();updateFollowGoal();
      }
    }
    if(pose==='idle'){
      text(flight.hit==='next'?'踩稳了！下一台。':flight.classic?'还在原台，再用点劲。':launchPower>=.85?'飞得很高。走了零步。':'原地落地。');
      flight=null;
    }
  }
  const spread=1+(1-sy)*.36, headSpread=1+(1-hy)*.25;
  body.scale.set(spread,sy,spread);root.position.y=START+lift;
  // Compensate for inherited body scaling about the neck, without disconnecting the head.
  head.scale.set(headSpread/spread,hy/sy,headSpread/spread);
  head.position.y=neckY*(1-head.scale.y);
  head.morphTargetInfluences[0]=neckStretch/hy;
  headScale.set(headSpread,hy,headSpread);
  shadow.position.set(root.position.x,(flight?.hit==='miss'&&pose==='fall'?0:START)+.007,root.position.z);
  shadow.visible=!dead;shadow.material.opacity=mix(.9,.36,clamp(lift/MAX_HEIGHT));shadow.scale.set(1.48+Math.max(0,lift)*.34,.95+Math.max(0,lift)*.25,1);
  if(free){
    const dx=root.position.x-orbitAnchor.x,dz=root.position.z-orbitAnchor.y;
    cam.position.x+=dx;cam.position.z+=dz;controls.target.x+=dx;controls.target.z+=dz;
    orbitAnchor.set(root.position.x,root.position.z);
  }
  const tracking=!free&&follow.distanceToSquared(followGoal)>.00001;
  if(tracking){
    follow.lerp(followGoal,1-Math.exp(-dt/98));
    controls.target.copy(fixedLook).add(follow);cam.position.copy(controls.target).add(fixedOffset);cam.lookAt(controls.target);
  }
  renderer.render(stage,cam);frames++;
  if(active!==null||jumpStart>=0||tracking)drawSoon();
}
window.jump0593={state:()=>({ready:!!model&&!failure,frames,pose,count,charge,xyz:root.position.toArray(),scale:body.scale.toArray(),headScale:headScale.toArray(),neckStretch:(head?.morphTargetInfluences?.[0]||0)*headScale.y,free,score,dead,current,next,hit:flight?.hit,visible:root.visible,padCount:pads.size,camera:cam?.position.toArray(),zoom:cam?.zoom,audio:soundState(),error:failure})};
async function main(){
  renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false});
  renderer.outputColorSpace=T.SRGBColorSpace;renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.8));
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fallback(new Error('WebGL context lost'));});
  cam=new T.OrthographicCamera(-2,2,2,-2,.05,75);
  controls=new OrbitControls(cam,canvas);controls.enablePan=false;controls.enableDamping=false;controls.minPolarAngle=.14;controls.maxPolarAngle=Math.PI/2-.04;controls.minZoom=.65;controls.maxZoom=2.4;
  // OrbitControls installs touch-action:none on connect; leave fixed mode scrollable.
  canvas.style.removeProperty('touch-action');
  controls.addEventListener('change',drawSoon);
  const onResize=()=>{resize();drawSoon();};
  setCameraState();resetCamera();resize();window.addEventListener('resize',onResize);window.visualViewport?.addEventListener('resize',onResize);new ResizeObserver(onResize).observe(view);
  world();initInput();renderer.render(stage,cam);
  const bytes=Uint8Array.from(atob($('asset').textContent.trim()),c=>c.charCodeAt(0));
  const gl=await new GLTFLoader().parseAsync(bytes.buffer,'');
  if(failure)return;
  const candidate=gl.scene, box=new T.Box3().setFromObject(candidate,true), mid=box.getCenter(new T.Vector3());
  if(box.isEmpty())throw new Error('Empty player bounds');
  head=candidate.getObjectByName('Head_v3');
  if(!head?.isMesh)throw new Error('Missing Head_v3 mesh');
  neckY=new T.Box3().setFromObject(head,true).min.y;
  // The bottom ring stays at the collar. The head above the neck moves as one piece.
  const positions=head.geometry.getAttribute('position'), neckDelta=new Float32Array(positions.count*3);
  for(let i=0;i<positions.count;i++)neckDelta[3*i+1]=easing(clamp((positions.getY(i)-neckY)/.18));
  head.geometry.morphTargetsRelative=true;
  head.geometry.morphAttributes.position=[new T.BufferAttribute(neckDelta,3)];
  head.updateMorphTargets();
  head.frustumCulled=false; // Dynamic neck extension is larger than the rest-pose bound.
  candidate.position.set(-mid.x,-box.min.y,-mid.z);body.add(candidate);model=candidate;
  pose='idle';button.disabled=forward.disabled=$('free').disabled=$('reset').disabled=false;text('准备就绪');drawSoon();
}
main().catch(fallback);
