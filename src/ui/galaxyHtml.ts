// Self-contained canvas viewer for the galaxy (adapted from aella-data-explorer's 3D scatter galaxy, MIT).
// Visual/interaction spec by Claude (design advice only); implemented here. One tilted 3D spiral galaxy per domain.
import type { GalaxyData } from "./galaxy.ts";
import { getLang } from "./lang.ts";

export interface GalaxyHtmlInput extends GalaxyData { labels: Record<string, string>; }

const SCRIPT = `var DATA = __DATA__;
(function(){
  var cv=document.getElementById('cv'), ctx=cv.getContext('2d');
  var tip=document.getElementById('tip'), tipTitle=document.getElementById('tipTitle'), tipMeta=document.getElementById('tipMeta'), tipBar=document.getElementById('tipBar');
  var crumb=document.getElementById('crumb'), crumbBack=document.getElementById('crumbBack'), crumbName=document.getElementById('crumbName');
  var hud=document.getElementById('hud'), hint=document.getElementById('hint');
  var W=0,H=0,dpr=1, baseScale=1, maxR=1, bg=null;
  var CAM=900;
  var zoomGoal=1, inertiaX=0, inertiaY=0, lastVX=0, lastVY=0, moveT=0, lastTick=0;
  var cam={rotX:-0.62, rotY:0.5, zoom:1, tx:0, ty:0, tz:0};
  var tween=null, focus=-1, selected=null, pulseT0=0;
  var tipOn=true, topInset=0, bottomInset=0, shownLabels={};
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var pts=DATA.points, cls=DATA.clusters, labels=DATA.labels||{}, total=DATA.total||pts.length;
  var projected=new Array(pts.length);
  var constellation=[];
  var dirty=true, lastDraw=0, lastInput=Date.now(), hintGone=false, dragging=false, paused=false, wasDragging=false;
  var spin=reduce?0:0.035, lastTs=0;
  var seed=1234567; function rnd(){ seed=(seed*1664525+1013904223)>>>0; return seed/4294967296; }
  function pad(n){ return String(Math.round(n)).replace(/\\B(?=(\\d{3})+(?!\\d))/g, ','); }
  function hyp(p){ return Math.sqrt(p.x*p.x+p.y*p.y+p.z*p.z); }
  function rgb(hex){ var m=/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex); if(!m) return [200,210,220]; return [parseInt(m[1],16),parseInt(m[2],16),parseInt(m[3],16)]; }
  function rgba(hex,a){ var c=rgb(hex); return 'rgba('+c[0]+','+c[1]+','+c[2]+','+a+')'; }
  function pickColor(col){ if(col.charAt(0)==='#') return col; var c=document.createElement('canvas'); c.width=c.height=1; var g=c.getContext('2d'); g.fillStyle=col; g.fillRect(0,0,1,1); var d=g.getImageData(0,0,1,1).data; return '#'+[d[0],d[1],d[2]].map(function(v){return ('0'+v.toString(16)).slice(-2);}).join(''); }
  var clRgb=[], clCore=[], coreCols=[];
  function rcol(ci,a){ var c=clRgb[ci]; return 'rgba('+c[0]+','+c[1]+','+c[2]+','+a+')'; }
  function rcore(ci,a){ var c=clCore[ci]; return 'rgba('+c[0]+','+c[1]+','+c[2]+','+a+')'; }
  for (var i=0;i<pts.length;i++){ var r=hyp(pts[i]); if(r>maxR) maxR=r; pts[i].ph=rnd()*6.283; pts[i].pd=2600+rnd()*2200; }
  for (var ci1=0; ci1<cls.length; ci1++){ var hx1=pickColor(cls[ci1].color); clRgb.push(rgb(hx1)); coreCols.push(pickColor(cls[ci1].core)); clCore.push(rgb(coreCols[ci1])); }
  for (var c0=0;c0<cls.length;c0++){ var r2=Math.sqrt(cls[c0].cx*cls[c0].cx+cls[c0].cy*cls[c0].cy+cls[c0].cz*cls[c0].cz)+cls[c0].radius; if(r2>maxR) maxR=r2; }

  // ---------- sprites (32px glow per galaxy × tier; additive blending, no per-frame sort) ----------
  var sprites={};
  function spriteFor(ci, tier){
    var key=ci+'|'+tier; if(sprites[key]) return sprites[key];
    var col = tier===2 ? cls[ci].core : cls[ci].color;
    var c=document.createElement('canvas'); c.width=c.height=64; var g=c.getContext('2d');
    var cc=rgb(pickColor(col));
    var gr=g.createRadialGradient(32,32,0,32,32,32);
    gr.addColorStop(0,'rgba('+cc[0]+','+cc[1]+','+cc[2]+',1)');
    gr.addColorStop(0.08,'rgba('+cc[0]+','+cc[1]+','+cc[2]+',1)');
    gr.addColorStop(0.16,'rgba('+cc[0]+','+cc[1]+','+cc[2]+',0.72)');
    gr.addColorStop(0.34,'rgba('+cc[0]+','+cc[1]+','+cc[2]+',0.22)');
    gr.addColorStop(0.60,'rgba('+cc[0]+','+cc[1]+','+cc[2]+',0.05)');
    gr.addColorStop(1,'rgba('+cc[0]+','+cc[1]+','+cc[2]+',0)');
    g.fillStyle=gr; g.fillRect(0,0,64,64);
    sprites[key]=c; return c;
  }
  // pre-rendered galaxy glow (halo + disk + bulge) — one drawImage per galaxy per frame instead of 3 radial gradients
  var glowSprites={};
  function glowFor(ci){
    if(glowSprites[ci]) return glowSprites[ci];
    var S=256, cx=S/2, cy=S/2, k=cx/1.4;
    var c=document.createElement('canvas'); c.width=c.height=S; var g=c.getContext('2d');
    g.globalCompositeOperation='lighter';
    var g1=g.createRadialGradient(cx,cy,0,cx,cy,1.35*k); g1.addColorStop(0,rcol(ci,0.07)); g1.addColorStop(1,rcol(ci,0)); g.fillStyle=g1; g.beginPath(); g.arc(cx,cy,1.35*k,0,6.2832); g.fill();
    var g2=g.createRadialGradient(cx,cy,0,cx,cy,0.85*k); g2.addColorStop(0,rcol(ci,0.16)); g2.addColorStop(0.5,rcol(ci,0.08)); g2.addColorStop(1,rcol(ci,0)); g.fillStyle=g2; g.beginPath(); g.arc(cx,cy,0.85*k,0,6.2832); g.fill();
    var rb=0.22*k;
    var g3=g.createRadialGradient(cx,cy,0,cx,cy,rb); g3.addColorStop(0,'rgba(255,244,220,0.7)'); g3.addColorStop(0.18, rcore(ci,0.6)); g3.addColorStop(0.55, rcol(ci,0.18)); g3.addColorStop(1, rcol(ci,0)); g.fillStyle=g3; g.beginPath(); g.arc(cx,cy,rb,0,6.2832); g.fill();
    glowSprites[ci]=c; return c;
  }

  // ---------- background (offscreen, cached until resize) ----------
  function buildBg(){
    bg=document.createElement('canvas'); bg.width=Math.max(1,Math.floor(W*dpr)); bg.height=Math.max(1,Math.floor(H*dpr));
    var g=bg.getContext('2d'); g.setTransform(dpr,0,0,dpr,0,0);
    var R=0.75*Math.max(W,H);
    var rg=g.createRadialGradient(W*0.5,H*0.45,0,W*0.5,H*0.45,R);
    rg.addColorStop(0,'#0B1D36'); rg.addColorStop(0.6,'#07121F'); rg.addColorStop(1,'#03080F');
    g.fillStyle=rg; g.fillRect(0,0,W,H);
    g.globalCompositeOperation='screen';
    var neb=[[0.22,0.28,0.55,'#1A4D80',0.10],[0.78,0.62,0.48,'#1A4D80',0.10],[0.55,0.85,0.38,'#B08D2F',0.035]];
    for (var k=0;k<neb.length;k++){ var n=neb[k], x=n[0]*W, y=n[1]*H, rr=n[2]*Math.max(W,H); var ng=g.createRadialGradient(x,y,0,x,y,rr); ng.addColorStop(0,rgba(n[3],n[4])); ng.addColorStop(1,'rgba(0,0,0,0)'); g.fillStyle=ng; g.fillRect(0,0,W,H); }
    g.globalCompositeOperation='source-over';
    var dn=Math.round(W*H/1000*0.9); var s2=98765; function r2(){ s2=(s2*1664525+1013904223)>>>0; return s2/4294967296; }
    for (var d=0;d<dn;d++){ var x2=r2()*W, y2=r2()*H, rad=0.3+r2()*0.5, a=0.15+r2()*0.4; g.fillStyle=r2()<0.05? rgba('#F3DC8C',a) : rgba('#C9D6E6',a); g.beginPath(); g.arc(x2,y2,rad,0,6.2832); g.fill(); }
    var vg=g.createRadialGradient(W*0.5,H*0.5,Math.min(W,H)*0.55,W*0.5,H*0.5,Math.max(W,H)*0.75);
    vg.addColorStop(0,'rgba(2,6,12,0)'); vg.addColorStop(1,'rgba(2,6,12,0.55)'); g.fillStyle=vg; g.fillRect(0,0,W,H);
  }

  // ---------- camera ----------
  function resize(){ var b=document.getElementById('wrap').getBoundingClientRect(); W=b.width; H=b.height; dpr=Math.min(2, window.devicePixelRatio||1); cv.width=Math.max(1,Math.floor(W*dpr)); cv.height=Math.max(1,Math.floor(H*dpr)); baseScale=Math.min(W,H)/(2.05*maxR); buildBg(); dirty=true; }
  function rotCam(x,y,z){ var cy=Math.cos(cam.rotY), sy=Math.sin(cam.rotY), cx=Math.cos(cam.rotX), sx=Math.sin(cam.rotX); var x1=x*cy+z*sy, z1=-x*sy+z*cy; var y1=y*cx-z1*sx, z2=y*sx+z1*cx; return {x:x1,y:y1,z:z2}; }
  function project(p){ var px=(p.x!==undefined?p.x:p.cx), py=(p.x!==undefined?p.y:p.cy), pz=(p.x!==undefined?p.z:p.cz); var v=rotCam(px-cam.tx,py-cam.ty,pz-cam.tz); var f=CAM/Math.max(160, CAM+v.z); var s=baseScale*cam.zoom; return {sx:W/2+v.x*s*f, sy:H/2+v.y*s*f, f:f, z:v.z}; }
  function basis(cl){
    var cz=Math.cos(cl.tiltZ), sz=Math.sin(cl.tiltZ), cx=Math.cos(cl.tiltX), sx=Math.sin(cl.tiltX);
    var u=rotCam(cz, sz*cx, sz*sx), v=rotCam(-sz, cz*cx, cz*sx);
    var C=project(cl); var s=baseScale*cam.zoom*C.f;
    return {a:u.x*s, b:u.y*s, c:v.x*s, d:v.y*s, e:C.sx, ff:C.sy, f:C.f, u:u, v:v};
  }
  function normalOf(cl){
    var cz=Math.cos(cl.tiltZ), sz=Math.sin(cl.tiltZ), cx=Math.cos(cl.tiltX), sx=Math.sin(cl.tiltX);
    var ux=cz, uy=sz*cx, uz=sz*sx, vx=-sz, vy=cz*cx, vz=cz*sx;
    return [uy*vz-uz*vy, uz*vx-ux*vz, ux*vy-uy*vx];
  }
  function easeInOutCubic(t){ return t<0.5 ? 4*t*t*t : 1-Math.pow(-2*t+2,3)/2; }
  function startTween(to, dur, dip, onDone){
    var from={rotX:cam.rotX, rotY:cam.rotY, zoom:cam.zoom, tx:cam.tx, ty:cam.ty, tz:cam.tz};
    tween={t0:performance.now(), dur:dur, from:from, to:to, dip:dip||0, onDone:onDone||null};
    dirty=true;
  }
  function applyTween(now){
    if(!tween) return;
    var t=Math.min(1, (now-tween.t0)/tween.dur), e=easeInOutCubic(t), f=tween.from, to=tween.to;
    cam.rotX=f.rotX+(to.rotX-f.rotX)*e; cam.rotY=f.rotY+(to.rotY-f.rotY)*e;
    cam.zoom=f.zoom+(to.zoom-f.zoom)*e + tween.dip*Math.sin(Math.PI*e);
    cam.tx=f.tx+(to.tx-f.tx)*e; cam.ty=f.ty+(to.ty-f.ty)*e; cam.tz=f.tz+(to.tz-f.tz)*e;
    dirty=true;
    if(t>=1){ var done=tween.onDone; tween=null; zoomGoal=cam.zoom; if(done) done(); }
  }
  function zoomFor(cl){ return Math.min(9, Math.max(1.2, 0.40*Math.min(W,H)/(cl.radius*baseScale))); }
  function faceOnTarget(cl, prevFocus){
    var n=normalOf(cl);
    var ry=Math.atan2(-n[0], n[2]);
    while(ry-cam.rotY>Math.PI) ry-=2*Math.PI; while(ry-cam.rotY<-Math.PI) ry+=2*Math.PI;
    var z1=-n[0]*Math.sin(ry)+n[2]*Math.cos(ry);
    var rx=Math.atan2(n[1], z1)-Math.PI/6;
    var zoom=zoomFor(cl); var z0=cam.zoom;
    var dip = prevFocus>=0 ? -Math.min(z0, zoom)*0.3 : 0;
    var dur=Math.round(Math.min(900, Math.max(600, 550+180*Math.log2(Math.max(1.01, zoom/Math.max(0.4,z0))))));
    if(reduce){ dur=160; }
    return {to:{rotX:rx, rotY:ry, zoom:zoom, tx:cl.cx, ty:cl.cy, tz:cl.cz}, dur:dur, dip:reduce?0:dip};
  }
  function focusGalaxy(c, thenFly){
    var prev=focus;
    if(prev===c && thenFly==null){ unfocus(); return; }
    if(selected!=null) emit({type:'select', id:null});
    focus=c; selected=null; pulseT0=0; hideTip(); inertiaX=0; inertiaY=0;
    if(prev!==c) emit({type:'focus', c:c});
    var cl=cls[c]; var tg=faceOnTarget(cl, prev);
    crumb.style.display='flex'; crumbName.textContent='· '+(labels[cl.domain]||cl.domain)+' '+pad(cl.count)+' 篇';
    hud.textContent=(labels[cl.domain]||cl.domain)+' · '+pad(cl.count)+' 篇';
    startTween(tg.to, tg.dur, tg.dip, thenFly!=null ? function(){ flyToStar(thenFly); } : null);
  }
  function flyToStar(idx){
    var p=pts[idx]; var cl=cls[p.c];
    var to={rotX:cam.rotX, rotY:cam.rotY, zoom:Math.min(12, zoomFor(cl)*1.25), tx:p.x, ty:p.y, tz:p.z};
    startTween(to, reduce?160:700, 0, function(){ select(idx); });
  }
  function unfocus(){ if(selected!=null) emit({type:'select', id:null}); if(focus>=0) emit({type:'focus', c:-1});
    focus=-1; selected=null; hideTip(); inertiaX=0; inertiaY=0; crumb.style.display='none'; hud.textContent=pad(total)+' 篇 · '+cls.length+' 个星系';
    startTween({rotX:-0.62, rotY:cam.rotY, zoom:1, tx:0, ty:0, tz:0}, reduce?160:700, 0, null); zoomGoal=1;
  }

  // ---------- drawing ----------
  var labelBoxes=[];
  function draw(ts){
    if(!bg) return;
    ctx.setTransform(1,0,0,1,0,0); ctx.globalCompositeOperation='source-over'; ctx.globalAlpha=1; ctx.drawImage(bg,0,0);
    ctx.setTransform(dpr,0,0,dpr,0,0); ctx.imageSmoothingEnabled=true; if('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality='high';
    ctx.globalCompositeOperation='lighter';
    for (var c=0;c<cls.length;c++){
      var cl=cls[c]; var b=basis(cl); var R=cl.radius; var dimg=(focus>=0 && focus!==c)?0.25:1;
      ctx.setTransform(dpr*b.a, dpr*b.b, dpr*b.c, dpr*b.d, dpr*b.e, dpr*b.ff);
      ctx.globalAlpha=dimg;
      ctx.drawImage(glowFor(c), -1.4*R, -1.4*R, 2.8*R, 2.8*R);
      if(focus===c){
        var kpx=Math.max(1e-6, baseScale*cam.zoom*b.f);
        ctx.strokeStyle='rgba(243,220,140,0.22)'; ctx.lineWidth=1.1/kpx;
        ctx.beginPath(); ctx.arc(0,0,1.15*R,0,6.2832); ctx.stroke();
      }
      ctx.setTransform(dpr,0,0,dpr,0,0); ctx.globalAlpha=1;
    }

    // stars (additive, unsorted)
    var s=baseScale*cam.zoom;
    var cy=Math.cos(cam.rotY), sy=Math.sin(cam.rotY), cx=Math.cos(cam.rotX), sx=Math.sin(cam.rotX);
    var tsec=(ts||0)/1000;
    var zc=Math.max(0.4, Math.min(12, cam.zoom));
    var zsc=Math.min(4.2, Math.pow(zc, 0.62));
    var zdec=Math.pow(zc, -0.16);
    var zcore=Math.pow(zc, 0.5);
    for (var i=0;i<pts.length;i++){
      var p=pts[i];
      if(p.d && (dragging || tween)) continue;
      var x=p.x-cam.tx, y=p.y-cam.ty, z=p.z-cam.tz;
      var x1=x*cy+z*sy, z1=-x*sy+z*cy; var y1=y*cx-z1*sx, z2=y*sx+z1*cx;
      var f=CAM/Math.max(160, CAM+z2); var sc=s*f;
      var X=W/2+x1*sc, Y=H/2+y1*sc;
      var pr=projected[i]; if(!pr){ pr={}; projected[i]=pr; } pr.sx=X; pr.sy=Y; pr.f=f; pr.z=z2;
      if(X<-20||X>W+20||Y<-20||Y>H+20) continue;
      var dim2=(focus>=0 && p.c!==focus)?0.15:1;
      var tier=p.d ? 0 : (p.m|0);
      if(p.rel && tier<1) tier=1;
      var base = tier===0? 5.5 : tier===1? 8.5 : 12.0;
      var fPow=Math.pow(Math.max(0.6,Math.min(1.6,f)),0.8);
      var sz=base*fPow*zsc;
      var alpha=(p.d?0.3:tier===0?0.4:tier===1?0.58:0.82) * Math.max(0.35, Math.min(1, 0.45+0.55*f)) * dim2 * zdec;
      if(p.rel){ alpha=Math.min(1, alpha*1.75+0.12); }
      if(!p.d && tier===2 && !reduce){ alpha *= 1-0.18*(0.5+0.5*Math.sin(tsec*6.283/p.pd*1000+p.ph)); }
      ctx.globalAlpha=Math.max(0,Math.min(1,alpha));
      ctx.drawImage(spriteFor(p.c, tier), X-sz/2, Y-sz/2, sz, sz);
    }
    ctx.globalCompositeOperation='source-over'; ctx.globalAlpha=1;
    drawConstellation();
    if(selected!=null && projected[selected]){
      var sp=projected[selected]; var tt=reduce?1:Math.min(1,(ts-pulseT0)/1200);
      var rad=tt<1? 14-8*(1-Math.pow(1-tt,3)) : 7; var aS=tt<1?0.9:0.75;
      ctx.strokeStyle='rgba(243,220,140,'+aS+')'; ctx.lineWidth=1.5; ctx.beginPath(); ctx.arc(sp.sx,sp.sy,rad,0,6.2832); ctx.stroke();
      if(tt>=0.99){ ctx.strokeStyle='rgba(243,220,140,0.55)'; ctx.lineWidth=1;
        ctx.beginPath(); ctx.moveTo(sp.sx-13,sp.sy); ctx.lineTo(sp.sx-10,sp.sy); ctx.moveTo(sp.sx+10,sp.sy); ctx.lineTo(sp.sx+13,sp.sy); ctx.moveTo(sp.sx,sp.sy-13); ctx.lineTo(sp.sx,sp.sy-10); ctx.moveTo(sp.sx,sp.sy+10); ctx.lineTo(sp.sx,sp.sy+13); ctx.stroke(); }
    }
    drawLabels();
  }
  function drawLabels(){
    if(dragging || tween) return;
    labelBoxes=[];
    // priority: nearer galaxies first, bigger domains break near-ties; labels shown last frame get a small bonus (no flicker while spinning)
    var maxC=1; for (var m0=0;m0<cls.length;m0++) if(cls[m0].count>maxC) maxC=cls[m0].count;
    var arr=cls.map(function(cl,i){ var C=project(cl); return {i:i, C:C, cl:cl, pr:C.f*(0.8+0.2*Math.sqrt(cl.count/maxC))+(shownLabels[i]?0.06:0)}; }).sort(function(a,b){ return (b.pr-a.pr) || (a.i-b.i); });
    var nowShown={};
    ctx.textAlign='center'; ctx.textBaseline='alphabetic'; ctx.globalCompositeOperation='source-over';
    for (var k=0;k<arr.length;k++){
      var it=arr[k], cl=it.cl, C=it.C, c=it.i;
      if(focus===c) continue;
      if(focus>=0 && it.C.z>0) continue;
      var b=basis(cl); var half=Math.sqrt(b.b*b.b+b.d*b.d)*1.35*cl.radius;
      var lx=C.sx, ly=C.sy+Math.min(half, 0.3*Math.min(W,H))+22;
      if(ly>H-18-bottomInset || ly-16<topInset || lx<40 || lx>W-40) continue;
      var dim=(focus>=0)?0.22:1;
      var fs=12*Math.max(0.9, Math.min(1.1, 0.85+0.15*C.f));
      var name=labels[cl.domain]||cl.domain;
      ctx.font='600 '+fs+'px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"PingFang SC","Noto Sans SC",sans-serif';
      var wName=ctx.measureText(name).width;
      var countTxt=pad(cl.count)+' 篇';
      ctx.font='500 12px Georgia,serif';
      var wCount=ctx.measureText(countTxt).width;
      var bw=(focus<0?Math.max(wName,wCount):wName)+10;
      var box={x:lx-bw/2, y:ly-fs-3, w:bw, h:(focus<0? fs+20 : fs+7)};
      var collide=false;
      for (var q=0;q<labelBoxes.length;q++){ var o=labelBoxes[q]; if(box.x<o.x+o.w+8 && o.x<box.x+box.w+8 && box.y<o.y+o.h+6 && o.y<box.y+box.h+6){ collide=true; break; } }
      if(collide) continue;
      labelBoxes.push(box); nowShown[c]=1;
      ctx.globalAlpha=dim; ctx.lineJoin='round'; ctx.lineWidth=2; ctx.strokeStyle='rgba(3,8,15,0.55)';
      ctx.font='600 '+fs+'px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"PingFang SC","Noto Sans SC",sans-serif';
      ctx.strokeText(name, lx, ly); ctx.fillStyle='#E6ECF4'; ctx.fillText(name, lx, ly);
      if(focus<0){ ctx.font='500 12px Georgia,serif'; ctx.strokeText(countTxt, lx, ly+13); ctx.fillStyle='rgba(217,190,106,0.85)'; ctx.fillText(countTxt, lx, ly+13); }
      ctx.globalAlpha=1;
    }
    shownLabels=nowShown;
  }

  // ---------- tick ----------
  function tick(ts){
    if(!document.hidden && !paused){
      var dt = lastTick ? Math.min(0.05, (ts-lastTick)/1000) : 0.016; lastTick=ts;
      if(tween){ applyTween(ts); zoomGoal=cam.zoom; }
      else {
        if(Math.abs(zoomGoal-cam.zoom)>0.0004){ cam.zoom += (zoomGoal-cam.zoom)*(1-Math.exp(-dt/0.085)); dirty=true; }
        if(inertiaX || inertiaY){ cam.rotY += inertiaY*dt; cam.rotX=Math.max(-1.45, Math.min(1.45, cam.rotX+inertiaX*dt)); var decay=Math.exp(-dt/0.28); inertiaX*=decay; inertiaY*=decay; if(Math.abs(inertiaX)+Math.abs(inertiaY)<0.03){ inertiaX=0; inertiaY=0; } dirty=true; }
      }
      if(wasDragging && !dragging){ dirty=true; } wasDragging=dragging;
      var idle=Date.now()-lastInput;
      var autoSpin = !reduce && !dragging && focus<0 && idle>300 && idle<5000 && !tween;
      var fast = !!tween || dragging || Math.abs(zoomGoal-cam.zoom)>0.0004 || inertiaX!==0 || inertiaY!==0;
      if(autoSpin && ts-lastDraw > (fast? 0 : 50)){ cam.rotY += spin*Math.min(0.1, (ts-lastDraw)/1000); dirty=true; }
      if(!hintGone && idle>5000 && focus<0 && selected==null){ hintGone=true; hint.style.opacity='0'; }
      if(dirty || tween || dragging || fast){ draw(ts); lastDraw=ts; dirty=false; }
    }
    requestAnimationFrame(tick);
  }

  // ---------- hit testing ----------
  function pickStar(mx,my){
    var best=-1, bd=focus>=0? 22 : 16, bz=1e9, bm=-1;
    for (var i=0;i<pts.length;i++){ if(pts[i].d) continue; var o=projected[i]; if(!o) continue; var d=Math.hypot(o.sx-mx,o.sy-my); if(d<bd){ if(d<bd-4 || pts[i].m>bm || o.z<bz){ bd=d; bz=o.z; bm=pts[i].m; best=i; } } }
    return best;
  }
  function pickGalaxy(mx,my){
    var best=-1, bd=1e9;
    for (var c=0;c<cls.length;c++){ var cl=cls[c]; var b=basis(cl); var det=b.a*b.d-b.b*b.c; if(Math.abs(det)<1e-9) continue;
      var dx=mx-b.e, dy=my-b.ff; var lx=(b.d*dx-b.b*dy)/det, ly=(-b.c*dx+b.a*dy)/det; var rr=Math.hypot(lx,ly);
      var hit=rr<=1.1*cl.radius; if(!hit && Math.hypot(dx,dy)<=28) hit=true;
      if(hit && rr<bd){ bd=rr; best=c; } }
    return best;
  }

  // ---------- tip / interactions ----------
  function esc(s){ return String(s).replace(/[&<>]/g, function(ch){ return ch==='&'?'&amp;':ch==='<'?'&lt;':'&gt;'; }); }
  function showTip(p){ if(!tipOn) return; tipBar.style.background=cls[p.c].color; tipTitle.textContent=p.t; tipMeta.textContent=(labels[cls[p.c].domain]||cls[p.c].domain)+(p.yr? ' · '+p.yr : ''); tip.style.display='block'; requestAnimationFrame(function(){ tip.style.opacity='1'; tip.style.transform='translateY(0)'; }); }
  function hideTip(){ tip.style.opacity='0'; tip.style.transform='translateY(8px)'; tip.style.display='none'; }
  function emit(o){ try{ if(window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(o)); else if(window.parent&&window.parent!==window) window.parent.postMessage(o,'*'); }catch(e){} }
  function setConstellation(links){
    for(var i0=0;i0<pts.length;i0++) if(pts[i0].rel) pts[i0].rel=0;
    constellation=[];
    for(var k0=0;k0<(links||[]).length;k0++){
      var l=links[k0]; if(!l || !l.id) continue;
      var idx=-1; for(var j0=0;j0<pts.length;j0++){ if(pts[j0].i===l.id){ idx=j0; break; } }
      if(idx<0 && pts.length<9000){ pts.push({x:l.x,y:l.y,z:l.z,c:l.c,i:l.id,t:l.t,yr:l.yr,m:1,k:0.5,ph:1.2,pd:3200,rel:1}); projected.length=pts.length; idx=pts.length-1; }
      if(idx>=0){ pts[idx].rel=1; constellation.push(idx); }
    }
    dirty=true;
  }
  // constellation lines + rings (drawn after stars, before the selected-star ring)
  function drawConstellation(){
    if(selected==null || !constellation.length) return;
    var sp0=projected[selected]; if(!sp0) return;
    ctx.globalCompositeOperation='lighter';
    for(var k=0;k<constellation.length;k++){ var q=projected[constellation[k]]; if(!q) continue;
      ctx.strokeStyle='rgba(243,220,140,0.10)'; ctx.lineWidth=3.5; ctx.beginPath(); ctx.moveTo(sp0.sx,sp0.sy); ctx.lineTo(q.sx,q.sy); ctx.stroke();
      ctx.strokeStyle='rgba(243,220,140,0.42)'; ctx.lineWidth=1; ctx.beginPath(); ctx.moveTo(sp0.sx,sp0.sy); ctx.lineTo(q.sx,q.sy); ctx.stroke();
      ctx.strokeStyle='rgba(243,220,140,0.8)'; ctx.lineWidth=1.2; ctx.beginPath(); ctx.arc(q.sx,q.sy,5.5,0,6.2832); ctx.stroke();
      ctx.fillStyle='rgba(243,220,140,0.9)'; ctx.beginPath(); ctx.arc(q.sx,q.sy,1.6,0,6.2832); ctx.fill();
    }
    ctx.globalCompositeOperation='source-over';
  }

  function select(idx){ if(idx==null){ selected=null; constellation=[]; hideTip(); dirty=true; emit({type:'select', id:null}); return; } for(var ri=0;ri<pts.length;ri++) if(pts[ri].rel) pts[ri].rel=0; constellation=[]; selected=idx; pulseT0=performance.now(); var p=pts[idx]; showTip(p); dirty=true; emit({type:'select', id:p.i, title:p.t, domain:cls[p.c].domain, year:p.yr||null}); }
  var pointers={}, drag=null, pinch=null, moved=0, down=false, lastTap=0;
  function firstPointer(){ var k=Object.keys(pointers); return k.length? pointers[k[0]] : null; }
  cv.addEventListener('pointerdown', function(e){ inertiaX=0; inertiaY=0; lastVX=0; lastVY=0; moveT=performance.now(); if(!tween) zoomGoal=cam.zoom; pointers[e.pointerId]={x:e.clientX,y:e.clientY}; try{cv.setPointerCapture(e.pointerId);}catch(_){ } lastInput=Date.now(); if(!down){ down=true; emit({type:'drag', on:true}); } moved=0; if(Object.keys(pointers).length===1){ drag={x:e.clientX,y:e.clientY}; } else { var a=pointers[Object.keys(pointers)[0]], b=pointers[Object.keys(pointers)[1]]; pinch={d:Math.hypot(a.x-b.x,a.y-b.y)}; drag=null; } });
  cv.addEventListener('pointermove', function(e){ if(!pointers[e.pointerId]) return; pointers[e.pointerId]={x:e.clientX,y:e.clientY}; lastInput=Date.now(); if(pinch){ var ids=Object.keys(pointers); if(ids.length<2) return; var a=pointers[ids[0]], b=pointers[ids[1]]; var d=Math.hypot(a.x-b.x,a.y-b.y); zoomGoal=Math.max(0.5, Math.min(12, zoomGoal*(d/Math.max(1,pinch.d)))); pinch.d=d; dirty=true; return; } if(drag){ var dx=e.clientX-drag.x, dy=e.clientY-drag.y; moved+=Math.abs(dx)+Math.abs(dy); var nowM=performance.now(); var dtm=Math.max(0.008, (nowM-moveT)/1000); moveT=nowM; lastVY=Math.max(-6,Math.min(6,(-dx*0.008)/dtm)); lastVX=Math.max(-4,Math.min(4,(dy*0.008)/dtm)); cam.rotY-=dx*0.008; cam.rotX=Math.max(-1.45, Math.min(1.45, cam.rotX+dy*0.008)); drag={x:e.clientX,y:e.clientY}; dirty=true; } });
  function up(e){ delete pointers[e.pointerId]; if(pinch && Object.keys(pointers).length<2){ pinch=null; inertiaX=0; inertiaY=0; var p=firstPointer(); drag=p? {x:p.x,y:p.y} : null; if(Object.keys(pointers).length===0){ down=false; emit({type:'drag', on:false}); } return; } if(Object.keys(pointers).length===0){ if(down){ down=false; emit({type:'drag', on:false}); } if(drag && moved<8){ var b=cv.getBoundingClientRect(); var mx=e.clientX-b.left, my=e.clientY-b.top; var st=pickStar(mx,my); if(st>=0){ select(st); drag=null; return; } var gc=pickGalaxy(mx,my); var now=Date.now(); var dbl=now-lastTap<300; lastTap=now; if(gc>=0){ focusGalaxy(gc); } else { if(dbl && focus>=0) unfocus(); else if(selected!=null) select(null); else if(focus>=0) unfocus(); } } if(drag && moved>=8){ inertiaX=lastVX; inertiaY=lastVY; } drag=null; } }
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('dblclick', function(){ if(focus>=0) unfocus(); });
  cv.addEventListener('wheel', function(e){ e.preventDefault(); lastInput=Date.now(); if(!tween) zoomGoal=Math.max(0.5, Math.min(12, zoomGoal*Math.exp(-e.deltaY*0.0012))); dirty=true; }, {passive:false});
  crumbBack.addEventListener('click', function(){ if(focus>=0) unfocus(); });
  window.addEventListener('resize', function(){ resize(); });
  window.__galaxy={
    fly: function(p){ if(!p || !cls[p.c]) return; var idx=-1; for (var i=0;i<pts.length;i++){ if(pts[i].i===p.id){ idx=i; break; } } if(idx<0){ pts.push({x:p.x,y:p.y,z:p.z,c:p.c,i:p.id,t:p.t,yr:p.yr,m:2,k:0.5,ph:0,pd:3200}); projected.length=pts.length; idx=pts.length-1; } lastInput=Date.now(); focusGalaxy(p.c, idx); },
    focus: function(c){ if(!cls[c]) return; lastInput=Date.now(); focusGalaxy(c); },
    reset: function(){ lastInput=Date.now(); unfocus(); }
  };
  // RN → page: native uses injectJavaScript → __galaxyMsg(m); web iframe uses postMessage (parent only).
  function handleMsg(m){
    if(!m || typeof m!=='object') return;
    if(m.type==='fly') window.__galaxy.fly(m);
    else if(m.type==='focus') window.__galaxy.focus(m.c|0);
    else if(m.type==='reset') window.__galaxy.reset();
    else if(m.type==='deselect'){ if(selected!=null){ selected=null; for(var ri2=0;ri2<pts.length;ri2++) if(pts[ri2].rel) pts[ri2].rel=0; constellation=[]; hideTip(); dirty=true; } }
    else if(m.type==='constellation'){ setConstellation(m.links||[]); }
    else if(m.type==='pause'){ paused=!!m.on; if(!paused){ lastInput=Date.now(); dirty=true; } }
    else if(m.type==='config'){
      if(typeof m.top==='number'){ topInset=Math.max(0,m.top); crumb.style.top=(topInset+6)+'px'; }
      if(typeof m.bottom==='number'){ bottomInset=Math.max(0,m.bottom); hud.style.bottom=(bottomInset+8)+'px'; hint.style.bottom=(bottomInset+8)+'px'; tip.style.bottom=(bottomInset+28)+'px'; }
      if(typeof m.tip==='boolean'){ tipOn=m.tip; if(!tipOn) hideTip(); }
      dirty=true;
    }
  }
  window.__galaxyMsg=handleMsg;
  window.addEventListener('message', function(e){ if(!e || (e.source && window.parent!==window && e.source!==window.parent)) return; handleMsg(e.data); });
  hud.textContent=pad(total)+' 篇 · '+cls.length+' 个星系';
  resize(); requestAnimationFrame(tick); emit({type:'ready', points:pts.length});
})();`;

const PAGE = [
  "<!doctype html><html><head><meta charset='utf-8'>",
  "<meta name='viewport' content='width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no'>",
  "<style>",
  "html,body{margin:0;height:100%;background:#050E19;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Noto Sans SC',sans-serif;}",
  "#wrap{position:relative;width:100%;height:100%;box-shadow:inset 0 0 0 1px rgba(201,214,230,.08);}",
  "canvas{display:block;width:100%;height:100%;touch-action:none;}",
  "#hint{position:absolute;right:12px;bottom:8px;color:rgba(201,214,230,.6);font-size:12px;pointer-events:none;transition:opacity .4s;}",
  "#hud{position:absolute;left:12px;bottom:8px;font:500 12px Georgia,serif;color:rgba(217,190,106,.75);pointer-events:none;}",
  "#crumb{position:absolute;left:10px;top:10px;display:none;align-items:center;height:30px;padding:0 12px;border-radius:15px;background:rgba(8,18,33,.72);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);border:1px solid rgba(201,214,230,.16);font-size:12px;color:#C9D6E6;cursor:pointer;gap:4px;}",
  "#crumbBack{color:#F3DC8C;font-weight:600;}",
  "#crumbName{opacity:.85;}",
  "#tip{position:absolute;left:10px;right:10px;bottom:28px;display:none;opacity:0;transform:translateY(8px);transition:opacity .22s, transform .22s;padding:10px 12px 10px 14px;border-radius:12px;background:rgba(8,18,33,.88);border:1px solid rgba(201,214,230,.18);overflow:hidden;}",
  "#tipBar{position:absolute;left:0;top:0;bottom:0;width:3px;background:#8FB8E8;}",
  "#tipTitle{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;font-family:Georgia,serif;font-size:14px;line-height:19px;color:#F3DC8C;}",
  "#tipMeta{display:block;margin-top:3px;font-size:12px;color:#9FB0C6;}",
  "</style></head><body><div id='wrap'><canvas id='cv'></canvas>",
  "<div id='crumb'><span id='crumbBack'>‹ 全景</span><span id='crumbName'></span></div>",
  "<div id='hint'>拖动 · 缩放 · 点星系</div><div id='hud'></div>",
  "<div id='tip'><i id='tipBar'></i><b id='tipTitle'></b><span id='tipMeta'></span></div></div>",
  "<script>",
  SCRIPT,
  "</script></body></html>",
].join("\n");

export function buildGalaxyHtml(input: GalaxyHtmlInput): string {
  const json = JSON.stringify(input).replace(/</g, "\\u003c");
  let html = PAGE.split("__DATA__").join(json);
  if (getLang() === "en") {
    html = html
      .split("' 篇 · '").join("' papers · '")
      .split("' 篇'").join("' papers'")
      .split("' 个星系'").join("' galaxies'")
      .split("‹ 全景").join("‹ Overview")
      .split("拖动 · 缩放 · 点星系").join("Drag · zoom · tap a galaxy");
  }
  return html;
}
