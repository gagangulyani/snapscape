// Snapscape: snap your fingers to change where you are. See README.md for how it works and credits.
import {FilesetResolver,HandLandmarker,ImageSegmenter} from './vendor/mediapipe/vision_bundle.mjs';
const $=id=>document.getElementById(id), v=$('v'), cv=$('c'), hyp=Math.hypot;
// ---- knobs: adjust these if real snaps are missed or false ones get through ----
const TOUCH=.34, APART=.42, READY_MS=400, CONFIRM_MS=260, LOUD=.02, SPIKE=6, DOUBLE_MS=450;
const SWIPE=.2, SWIPE_MS=320, SWIPE_REST=.35, BACKSTROKE_MS=1100;   // share of screen width, time allowed, speed that counts as stopped

// The pictures you step through. Replaced when someone picks or drops their own.
let worlds=['snow-camp','pink-peak','waterfall','canal'].map(n=>({url:`./samples/${n}.jpg`}));

// ---------- drawing ----------
const gl=cv.getContext('webgl2');
const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(o));return o};
const pr=gl.createProgram();
gl.attachShader(pr,sh(gl.VERTEX_SHADER,`#version 300 es
void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0,1);}`));
gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,`#version 300 es
precision highp float; out vec4 o;
uniform sampler2D cam,mask,pa,pb; uniform vec2 res,camS,paS,pbS,at; uniform float ra,rb,front,power,time,dir; uniform vec3 ta,tb;
vec2 cover(vec2 u,vec2 s){float a=res.x/res.y,b=s.x/s.y;return (u-.5)*(a>b?vec2(1.,b/a):vec2(a/b,1.))+.5;}
vec3 scene(sampler2D p,vec2 u,vec2 ps){
  vec2 c=cover(u,ps); if(ps.x>=ps.y) return texture(p,c).rgb;
  float a=(res.x/res.y)/(ps.x/ps.y); vec2 f=vec2((u.x-.5)*a+.5,u.y);              // tall picture: show all of it
  vec3 b=vec3(0.); for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++) b+=textureLod(p,c+vec2(i,j)*.018,5.).rgb; b*=.6/25.;
  vec3 s=texture(p,f).rgb; float e=.004*a; return mix(b,s,smoothstep(0.,e,f.x)*smoothstep(0.,e,1.-f.x));
}
vec3 world(vec2 u,sampler2D p,vec2 ps,vec3 tint,float room){
  vec2 c=cover(vec2(1.-u.x,u.y),camS); vec3 me=texture(cam,c).rgb; if(room>.5) return me;
  float m=smoothstep(.35,.8,texture(mask,c).r);
  vec3 bg=scene(p,u,ps), near=textureLod(p,cover(u,ps),5.).rgb;
  vec3 lit=me*mix(vec3(1.),tint,.45);                    // take on the light of the place
  lit=mix(lit,near,.35*(1.-smoothstep(.6,1.,m)));        // and let it wrap round the edges
  return mix(bg,lit,m);
}
void main(){
  vec2 u=gl_FragCoord.xy/res; u.y=1.-u.y; vec2 asp=vec2(res.x/res.y,1.), d=(u-at)*asp; float r=length(d), an=atan(d.y,d.x);
  if(dir!=0.){ r=(dir>0.?u.x:1.-u.x)*asp.x; an=u.y*3.; d=vec2(dir,0.); }   // swipe: the edge follows your hand
  float edge=front+.018*sin(an*7.+time*9.)+.01*sin(an*17.-time*13.);
  float w=exp(-pow((r-edge)/.07,2.))*power; vec2 push=-normalize(d+1e-5)/asp*w*.07;
  vec3 c; for(int i=0;i<3;i++){ vec2 q=u+push*(1.+float(i-1)*.25);
    c[i]=(r<edge?world(q,pb,pbS,tb,rb):world(q,pa,paS,ta,ra))[i]; }
  c+=vec3(.75,.88,1.)*(exp(-pow((r-edge)/.012,2.))*.8+w*.14)*power;
  o=vec4(c,1.);
}`));
gl.linkProgram(pr);if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pr));gl.useProgram(pr);gl.bindVertexArray(gl.createVertexArray());
const U=n=>gl.getUniformLocation(pr,n);
const tex=()=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);for(const[k,x]of[[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,k,x);return t};
const camT=tex(),maskT=tex(); ['cam','mask','pa','pb'].forEach((n,i)=>gl.uniform1i(U(n),i));
const BLANK={t:tex(),s:[1,1],tint:[1,1,1]}; gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
const MAX_SIDE=1920;
const load=w=>w.ready??=(async()=>{                         // decode, shrink and upload one picture, once
  let b=await createImageBitmap(w.file??await(await fetch(w.url)).blob());
  const k=MAX_SIDE/Math.max(b.width,b.height); if(k<1){const big=b;b=await createImageBitmap(big,{resizeWidth:Math.round(big.width*k),resizeHeight:Math.round(big.height*k),resizeQuality:'high'});big.close()}
  gl.activeTexture(gl.TEXTURE2);const t=tex();gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,b);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  const q=document.createElement('canvas').getContext('2d');q.drawImage(b,0,0,1,1);const c=[...q.getImageData(0,0,1,1).data].slice(0,3),m=Math.max(...c,1);
  w.s=[b.width,b.height];w.tint=c.map(x=>x/m);w.t=t;b.close();
})();
const unload=w=>{if(w.t){gl.deleteTexture(w.t);w.t=w.ready=null}};
const bind=(i,t)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t)};

// ---------- moving between pictures ----------
let from=null,to=null,last=-1,t0=-1e9,dir=0,at=[.5,.5],lastSnap=-1e9,trip=0;   // null is your real room; last is the picture seen most recently
const wrap=i=>(i%worlds.length+worlds.length)%worlds.length;
function arrive(w,d,pos){from=to;to=w;t0=performance.now();dir=d;at=pos;whoosh();$('hint').style.opacity=0}
async function travel(step,d,pos){
  const mine=++trip; let i=wrap(to||step>0?last+step:Math.max(0,last));
  for(let n=0;n<worlds.length;n++,i=wrap(i+step)){           // skip pictures the browser can't open
    try{await load(worlds[i])}catch{continue}
    if(mine!==trip)return;
    last=i;arrive(worlds[i],d,pos);
    const near=[worlds[wrap(i+1)],worlds[wrap(i-1)]];near.forEach(w=>load(w).catch(()=>{}));
    for(const w of worlds)if(w!==from&&w!==to&&!near.includes(w))unload(w);   // keep memory flat however many pictures there are
    return;
  }
  $('hint').textContent="None of those pictures could be opened. Try JPG, PNG or WebP.";$('hint').style.opacity=1;
}
function snap(now,pos){
  const dbl=now-lastSnap<DOUBLE_MS; lastSnap=now;
  if(dbl){trip++;arrive(null,0,pos)}else travel(1,0,pos);
}

// ---------- spotting a swipe: an open hand crosses the screen quickly, then must slow down before the next one ----------
let trail=[],armed=true,swiped=-1e9,swipeDir=0;
function palm(now,h){
  if(!h){if(trail.length&&now-trail.at(-1).t>180){trail=[];armed=true}return}
  const l=trail.at(-1); if(l&&hyp(h.x-l.x,h.y-l.y)>.4)trail=[];            // a different hand, not a movement
  trail.push({t:now,...h}); trail=trail.filter(q=>now-q.t<SWIPE_MS);
  const a=trail[0],dx=h.x-a.x,dy=h.y-a.y,v=Math.abs(dx)/Math.max(.05,(now-a.t)/1000);
  if(!armed){if(v<SWIPE_REST&&now-swiped>400)armed=true;return}
  if(trail.length<3||Math.abs(dx)<SWIPE||Math.abs(dy)>Math.abs(dx)*.6||trail.filter(q=>q.open).length<trail.length/2)return;
  const s=Math.sign(dx); armed=false;
  if(s!==swipeDir&&now-swiped<BACKSTROKE_MS)return;                        // just bringing the hand back
  swiped=now;swipeDir=s;travel(-s,s,[.5,.5]);
}

// ---------- spotting a snap: thumb and middle finger touch, a click is heard, they come apart ----------
let shown=[],hands,seg,lastT=-1,finger=null,ready=-1e9,readyRatio=0,readyPos=[.5,.5],pending=-1e9,maskBuf;
function look(now){
  if(v.currentTime===lastT)return; lastT=v.currentTime;
  bind(0,camT);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,v);
  seg.segmentForVideo(v,now,r=>{const m=r.confidenceMasks[0],f=m.getAsFloat32Array();
    if(maskBuf?.length!==f.length)maskBuf=new Uint8Array(f.length);
    for(let i=0;i<f.length;i++)maskBuf[i]+=(f[i]*255-maskBuf[i])*.7;
    bind(1,maskT);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,m.width,m.height,0,gl.RED,gl.UNSIGNED_BYTE,maskBuf)});
  let seen;
  {const W=v.videoWidth,Hh=v.videoHeight,a=innerWidth/innerHeight,b=W/Hh,k=a>b?[1,a/b]:[b/a,1];
    seen=hands.detectForVideo(v,now).landmarks.map(p=>{const d=(i,j)=>hyp((p[i].x-p[j].x)*W,(p[i].y-p[j].y)*Hh);
      return{pts:p.map(q=>[(.5-q.x)*k[0]+.5,(q.y-.5)*k[1]+.5]),open:[8,12,16,20].every(t=>d(0,t)>d(0,t-2)*1.1),px:(.5-p[9].x)*k[0]+.5,py:(p[9].y-.5)*k[1]+.5,ratio:d(4,12)/d(0,9),x:(.5-p[4].x)*k[0]+.5,y:(p[4].y-.5)*k[1]+.5}})}
  shown=seen;
  const tail=trail.at(-1),moving=seen.filter(h=>h.px!=null).sort((a,b)=>tail?hyp(a.px-tail.x,a.py-tail.y)-hyp(b.px-tail.x,b.py-tail.y):b.open-a.open)[0];
  palm(now,moving&&{x:moving.px,y:moving.py,open:moving.open});
  finger=seen.sort((a,b)=>a.ratio-b.ratio)[0]||null;
  if(finger&&finger.ratio<TOUCH){ready=now;readyRatio=finger.ratio;readyPos=[finger.x,finger.y]}
}
let ac,an,buf,floor=.004,heard=-1e9,peak=0;
function listen(now){
  if(!an)return; an.getFloatTimeDomainData(buf);
  let p=0,sum=0;const B=128;for(let i=0;i<buf.length;i+=B){let e=0;for(let j=i;j<i+B;j++)e+=buf[j]*buf[j];e=Math.sqrt(e/B);sum+=e;if(e>p)p=e}
  const mean=sum/(buf.length/B); peak=p;
  if(p>LOUD&&p>floor*SPIKE&&p>mean*2&&now-heard>120){heard=now;if(now-ready<READY_MS&&ready>lastSnap)pending=now}
  floor+=(Math.min(mean,.05)-floor)*.04;
}
function decide(now){
  if(now-pending>CONFIRM_MS)return;
  if(!finger||finger.ratio>APART||finger.ratio>readyRatio+.12){pending=-1e9;snap(now,readyPos)}
}
function whoosh(){
  if(!ac)return;const t=ac.currentTime,n=ac.createBufferSource(),b=ac.createBuffer(1,ac.sampleRate,ac.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  const f=ac.createBiquadFilter(),a=ac.createGain();n.buffer=b;f.type='bandpass';f.Q.value=.8;f.frequency.setValueAtTime(250,t);f.frequency.exponentialRampToValueAtTime(1400,t+.3);f.frequency.exponentialRampToValueAtTime(180,t+.9);
  a.gain.setValueAtTime(.001,t);a.gain.linearRampToValueAtTime(.22,t+.12);a.gain.exponentialRampToValueAtTime(.001,t+.9);n.connect(f).connect(a).connect(ac.destination);n.start();
  const o=ac.createOscillator(),g=ac.createGain();o.frequency.setValueAtTime(110,t);o.frequency.exponentialRampToValueAtTime(38,t+.4);g.gain.setValueAtTime(.5,t);g.gain.exponentialRampToValueAtTime(.001,t+.45);o.connect(g).connect(ac.destination);o.start();o.stop(t+.5);
}

function draw(now){
  const D=Math.min(devicePixelRatio,1.5),w=Math.round(innerWidth*D),h=Math.round(innerHeight*D);if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}gl.viewport(0,0,w,h);
  const k=Math.min(1,(now-t0)/750),A=from??BLANK,B=to??BLANK;
  bind(0,camT);bind(1,maskT);bind(2,A.t);bind(3,B.t);
  gl.uniform2f(U('res'),w,h);gl.uniform2f(U('camS'),v.videoWidth,v.videoHeight);gl.uniform2fv(U('paS'),A.s);gl.uniform2fv(U('pbS'),B.s);gl.uniform2fv(U('at'),at);
  gl.uniform1f(U('ra'),from?0:1);gl.uniform1f(U('rb'),to?0:1);gl.uniform3fv(U('ta'),A.tint);gl.uniform3fv(U('tb'),B.tint);
  gl.uniform1f(U('front'),(1-(1-k)**2)*(w/h+1.2));gl.uniform1f(U('power'),k<1?1-k*k:0);gl.uniform1f(U('time'),now/1000);gl.uniform1f(U('dir'),dir);
  gl.drawArrays(gl.TRIANGLES,0,3);
  $('d1').className=now-ready<READY_MS?'on':'';$('d2').className=now-heard<300?'on':'';
  $('d3').className=now-swiped<300?'on':'';
  $('n1').textContent=finger?finger.ratio.toFixed(2):'no hand';$('n2').textContent=an?peak.toFixed(3):'no microphone';
}
// ---------- glowing hands, labelled with what the app thinks you're doing ----------
const glow=$('glow'),q2=glow.getContext('2d'),BONES=[[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[0,17]];
function highlight(now){
  const D=Math.min(devicePixelRatio,2),W=innerWidth,Hh=innerHeight;if(glow.width!==Math.round(W*D)||glow.height!==Math.round(Hh*D)){glow.width=Math.round(W*D);glow.height=Math.round(Hh*D)}
  q2.setTransform(D,0,0,D,0,0);q2.clearRect(0,0,W,Hh);q2.lineCap=q2.lineJoin='round';
  if(now-swiped<450&&trail.length>1){q2.strokeStyle='#ffd27a';q2.globalAlpha=1-(now-swiped)/450;q2.lineWidth=10;q2.beginPath();for(const t of trail)q2.lineTo(t.x*W,t.y*Hh);q2.stroke();q2.globalAlpha=1}
  for(const h of shown){ if(!h.pts)continue;
    const P=h.pts.map(([x,y])=>[x*W,y*Hh]),size=hyp(P[0][0]-P[9][0],P[0][1]-P[9][1]),mine=h===finger;
    const[label,col]=mine&&now-lastSnap<500?['Snap!','#ffffff']:now-swiped<600&&h.px!=null&&(shown.length===1||hyp(h.px-trail.at(-1)?.x,h.py-trail.at(-1)?.y)<.02)?[swipeDir<0?'Next':'Previous','#ffd27a']:h.ratio<TOUCH?['Ready to snap','#7dff9a']:h.open?['Open hand','#7cc8ff']:['Hand','#b9b4ff'];
    q2.strokeStyle=q2.shadowColor=col;q2.shadowBlur=size*.25;
    for(const[a,w]of[[.28,.2],[.95,.035]]){q2.globalAlpha=a;q2.lineWidth=Math.max(2,size*w);q2.beginPath();for(const b of BONES)b.forEach((i,n)=>n?q2.lineTo(...P[i]):q2.moveTo(...P[i]));q2.stroke()}
    q2.globalAlpha=1;q2.fillStyle='#fff';for(const i of[4,8,12,16,20]){q2.beginPath();q2.arc(...P[i],Math.max(3,size*.05),0,7);q2.fill()}
    const tx=P.reduce((s,p)=>s+p[0],0)/21,ty=Math.max(30,Math.min(...P.map(p=>p[1]))-size*.3);
    q2.shadowColor='#000';q2.shadowBlur=8;q2.font='600 20px ui-serif,Georgia,serif';q2.textAlign='center';q2.fillStyle=col;q2.fillText(label,tx,ty);q2.shadowBlur=0;
  }
}
function frame(now){look(now);listen(now);decide(now);draw(now);highlight(now);requestAnimationFrame(frame)}
addEventListener('keydown',e=>{if(e.repeat||$('start'))return; if(e.key==='d')$('readout').hidden=!$('readout').hidden;
  if(e.code==='Space'){e.preventDefault();snap(performance.now(),finger?[finger.x,finger.y]:[.5,.5])}});
// ---------- your own pictures: they are read inside this page and never uploaded ----------
function usePictures(files){
  const f=[...files].filter(x=>x.type.startsWith('image/')), say=$('start')?$('msg'):$('hint'); say.style.opacity=1;
  if(!f.length){say.textContent='No pictures found in that. Choose or drop image files.';return}
  trip++;for(const w of worlds)unload(w); worlds=f.map(file=>({file}));from=to=null;last=-1;load(worlds[0]).catch(()=>{});
  say.textContent=f.length===1?'1 picture ready.':`${f.length} pictures ready.`;
}
$('pick').onclick=()=>$('files').click();
$('files').onchange=e=>usePictures(e.target.files);
addEventListener('dragover',e=>e.preventDefault());
addEventListener('drop',e=>{e.preventDefault();usePictures(e.dataTransfer.files)});
load(worlds[0]).catch(()=>{});

$('go').onclick=async()=>{
  $('go').disabled=true;$('msg').textContent='Starting…';
  try{
    ac=new AudioContext;
    const video={width:{ideal:1280},height:{ideal:720},facingMode:'user'},audio={echoCancellation:false,noiseSuppression:false,autoGainControl:false};
    const s=await navigator.mediaDevices.getUserMedia({video,audio}).catch(()=>navigator.mediaDevices.getUserMedia({video}));   // no microphone: swiping still works
    v.srcObject=new MediaStream(s.getVideoTracks());await v.play();
    if(s.getAudioTracks().length){const hp=ac.createBiquadFilter();hp.type='highpass';hp.frequency.value=1500;an=ac.createAnalyser();an.fftSize=2048;buf=new Float32Array(2048);
    ac.createMediaStreamSource(new MediaStream(s.getAudioTracks())).connect(hp).connect(an)}else $('hint').textContent='No microphone, so snapping is off. Swipe an open hand across instead.';
    const f=await FilesetResolver.forVisionTasks('./vendor/mediapipe/wasm');
    hands=await HandLandmarker.createFromOptions(f,{baseOptions:{modelAssetPath:'./vendor/models/hand_landmarker.task',delegate:'GPU'},runningMode:'VIDEO',numHands:2});
    seg=await ImageSegmenter.createFromOptions(f,{baseOptions:{modelAssetPath:'./vendor/models/selfie_segmenter_landscape.tflite',delegate:'GPU'},runningMode:'VIDEO',outputConfidenceMasks:true,outputCategoryMask:false});
    $('start').remove();requestAnimationFrame(frame);
  }catch(e){console.error(e);$('go').disabled=false;$('msg').textContent=e.name==='NotAllowedError'?'The browser blocked the camera. Allow it for this page, then try again.':'Could not start: '+e.message}
};
