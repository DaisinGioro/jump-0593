// Short procedural toy sounds: no downloads, samples or background loop.
let ctx, bus, muted=false, unsupported=false, plays=0, last='';
export function unlockSound(){
  if(muted||unsupported)return;
  try{
    if(!ctx){
      const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
      if(!Audio){unsupported=true;return;}
      ctx=new Audio();bus=ctx.createGain();bus.gain.value=.52;bus.connect(ctx.destination);
    }
    if(ctx.state!=='running')ctx.resume().catch(()=>{});
  }catch{unsupported=true;}
}
export function toggleSound(){
  muted=!muted;
  if(bus){const t=ctx.currentTime;bus.gain.cancelScheduledValues(t);bus.gain.setTargetAtTime(muted?0:.52,t,.012);}
  if(!muted){unlockSound();sound('tap');}
  return muted;
}
export const soundState=()=>({muted,unsupported,context:ctx?.state||'idle',plays,last});
function tone(t, length, start, end, volume, type='sine', attack=.008){
  const o=ctx.createOscillator(), g=ctx.createGain(), stop=t+length;
  o.type=type;o.frequency.setValueAtTime(start,t);o.frequency.exponentialRampToValueAtTime(end,stop);
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(volume,t+attack);g.gain.exponentialRampToValueAtTime(.0001,stop);
  o.connect(g);g.connect(bus);o.start(t);o.stop(stop+.012);o.onended=()=>{o.disconnect();g.disconnect();};
}
const scales=[[523,659,784],[587,698,880],[659,784,988],[523,698,784],[659,784,1047,1319]];
const pads=[[173,67,310],[238,96,675],[203,82,479],[152,61,238]];
export function sound(kind,p=.5,index=0){
  if(muted||!ctx||ctx.state!=='running')return;
  const t=ctx.currentTime+.012;
  switch(kind){
    case 'tap':tone(t,.078,410,515,.052);break;
    case 'poke':tone(t,.096,276,151,.076,'triangle');break;
    case 'ready':tone(t,.13,659,690,.061);tone(t+.064,.15,988,1047,.048);break;
    case 'jump':{
      const base=[156,182,169][index%3];
      tone(t,.145+p*.063,base,390+p*308,.152,'triangle',.011);
      tone(t+.012,.104,base*1.6,600+p*210,.040);break;
    }
    case 'vertical':
      tone(t,.095,220,164,.12,'sine',.005);
      tone(t+.039,.13+p*.074,180,510+p*288,.138,'triangle');
      tone(t+.12,.092,570+p*175,394+p*68,.04);break;
    case 'land':{
      const [start,end,tick]=pads[index%pads.length];
      tone(t,.098+p*.035,start,end,.137+p*.046,'sine',.005);
      tone(t,.046,tick,tick*.65,.054,'triangle',.004);
      if(index%4===1)tone(t+.014,.073,tick*1.6,tick*1.24,.023);break;
    }
    case 'score':{
      const notes=scales[index%5===0?4:(index-1+4)%4];
      notes.forEach((n,i)=>tone(t+.027+i*.061,.17+i*.015,n,n,.072-i*.011,i===0?'triangle':'sine'));
      break;
    }
    case 'jelly':
      tone(t,.083,265+p*104,128,.103,'sine',.006);
      tone(t+.072,.103,328+p*155,202,.066);
      if(p>.64)tone(t+.159,.088,248+p*73,162,.032);break;
    case 'miss':tone(t,.235,424,105,.117,'triangle',.013);tone(t+.129,.174,208,81,.08);tone(t+.237,.079,110,56,.065);break;
    default:return;
  }
  plays++;last=kind;
}
