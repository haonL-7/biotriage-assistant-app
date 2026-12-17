// Self-contained canvas viewer for the galaxy (adapted from aella-data-explorer's 3D scatter galaxy, MIT).
// Each domain is a separate tilted 3D galaxy on a ring; drag to orbit, wheel/pinch to zoom, tap a star or a galaxy.
import type { GalaxyData } from "./galaxy.ts";

export interface GalaxyHtmlInput extends GalaxyData {
  labels: Record<string, string>;
}

export function buildGalaxyHtml(input: GalaxyHtmlInput): string {
  const json = JSON.stringify(input).replace(/</g, "\\u003c");
  const script = [
    "var DATA = __DATA__;",
    "(function(){",
    "  var cv=document.getElementById('cv'), ctx=cv.getContext('2d'), tip=document.getElementById('tip');",
    "  var W=0,H=0,dpr=1, maxR=1, baseScale=1;",
    "  var rotX=-0.62, rotY=0.5, zoom=1, zoomT=1, selected=null, focus=-1, projected=[], dirty=true;",
    "  var tx=0, ty=0, tz=0, ttx=0, tty=0, ttz=0;",
    "  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;",
    "  var pts=DATA.points, cls=DATA.clusters, labels=DATA.labels||{};",
    "  function hyp(p){ return Math.sqrt(p.x*p.x+p.y*p.y+p.z*p.z); }",
    "  for (var i=0;i<pts.length;i++){ var r=hyp(pts[i]); if(r>maxR) maxR=r; }",
    "  for (var c0=0;c0<cls.length;c0++){ var r=Math.sqrt(cls[c0].cx*cls[c0].cx+cls[c0].cy*cls[c0].cy+cls[c0].cz*cls[c0].cz)+cls[c0].radius; if(r>maxR) maxR=r; }",
    "  function emit(o){ try{ if(window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(o)); else if(window.parent&&window.parent!==window) window.parent.postMessage(o,'*'); }catch(e){} }",
    "  function resize(){ var b=document.getElementById('wrap').getBoundingClientRect(); W=b.width; H=b.height; dpr=Math.min(2, window.devicePixelRatio||1); cv.width=Math.max(1,Math.floor(W*dpr)); cv.height=Math.max(1,Math.floor(H*dpr)); ctx.setTransform(dpr,0,0,dpr,0,0); baseScale=Math.min(W,H)/(2.5*maxR); dirty=true; }",
    "  function project(p){ var x=p.x-tx, y=p.y-ty, z=p.z-tz; var cy=Math.cos(rotY), sy=Math.sin(rotY), cx=Math.cos(rotX), sx=Math.sin(rotX); var x1=x*cy+z*sy, z1=-x*sy+z*cy; var y1=y*cx-z1*sx, z2=y*sx+z1*cx; var cam=520; var f=cam/Math.max(90, cam+z2); var s=baseScale*zoom; return { sx: W/2 + x1*s*f, sy: H/2 + y1*s*f, f: f, z: z2 }; }",
    "  function pickStar(mx,my){ var best=-1, bd=16, bz=1e9; for (var i=0;i<projected.length;i++){ var o=projected[i]; var d=Math.hypot(o.sx-mx,o.sy-my); if(d<bd && (d<bd-3 || o.z<bz)){ bd=d; bz=o.z; best=o.i; } } return best; }",
    "  function pickGalaxy(mx,my){ var best=-1, bd=34; for (var c=0;c<cls.length;c++){ var q=project({x:cls[c].cx,y:cls[c].cy,z:cls[c].cz}); var d=Math.hypot(q.sx-mx,q.sy-my); if(d<bd){ bd=d; best=c; } } return best; }",
    "  function esc(s){ return String(s).replace(/[&<>]/g, function(ch){ return ch==='&'?'&amp;':ch==='<'?'&lt;':'&gt;'; }); }",
    "  function select(idx){ selected=idx; dirty=true; if(idx==null){ tip.style.display='none'; emit({type:'select', id:null}); return; } var p=pts[idx]; var lab=labels[cls[p.c].domain]||cls[p.c].domain; tip.style.display='block'; tip.innerHTML='<b>'+esc(p.t)+'</b><br>'+esc(lab)+' · '+(p.yr||'—')+' 年'; emit({type:'select', id:p.i, title:p.t, domain:cls[p.c].domain, year:p.yr||null}); }",
    "  function setFocus(c){ focus=(focus===c)?-1:c; selected=null; tip.style.display='none'; if(focus>=0){ ttx=cls[focus].cx; tty=cls[focus].cy; ttz=cls[focus].cz; } else { ttx=0; tty=0; ttz=0; } zoomT = focus<0 ? 1 : Math.max(1.2, Math.min(9, 1.05*maxR/cls[focus].radius)); dirty=true; emit({type:'focus', cluster: focus>=0? cls[focus].domain : null}); }",
    "  function draw(){",
    "    var g=ctx.createLinearGradient(0,0,W,H); g.addColorStop(0,'#050e19'); g.addColorStop(0.55,'#0b2040'); g.addColorStop(1,'#1a4971'); ctx.fillStyle=g; ctx.fillRect(0,0,W,H);",
    "    for (var c=0;c<cls.length;c++){ var q=project({x:cls[c].cx,y:cls[c].cy,z:cls[c].cz}); var rad=Math.max(18, cls[c].radius*baseScale*zoom*q.f*0.55); var dim = focus>=0 && focus!==c; var gr=ctx.createRadialGradient(q.sx,q.sy,0,q.sx,q.sy,rad); gr.addColorStop(0, cls[c].color); gr.addColorStop(0.35, cls[c].color); gr.addColorStop(1, 'rgba(0,0,0,0)'); ctx.globalAlpha = (dim?0.06:(focus===c?0.30:0.16)); ctx.fillStyle=gr; ctx.beginPath(); ctx.arc(q.sx,q.sy,rad,0,6.2832); ctx.fill(); } ctx.globalAlpha=1;",
    "    var proj=[]; for (var i=0;i<pts.length;i++){ var p=pts[i]; var pr=project(p); proj.push({ i:i, sx:pr.sx, sy:pr.sy, f:pr.f, z:pr.z }); } proj.sort(function(a,b){ return b.z-a.z; }); projected=proj;",
    "    for (var k=0;k<proj.length;k++){ var o=proj[k], p=pts[o.i], col=cls[p.c]?cls[p.c].color:'#9FB4CC'; var dim2 = focus>=0 && pts[o.i].c!==focus; var rad2=Math.max(0.7, 1.45*o.f*(0.75+0.45*Math.min(1.8,zoom))); ctx.globalAlpha=(dim2?0.12:Math.max(0.25, Math.min(0.95, 0.45+0.5*o.f))); ctx.fillStyle=col; ctx.beginPath(); ctx.arc(o.sx,o.sy,rad2,0,6.2832); ctx.fill(); } ctx.globalAlpha=1;",
    "    if (selected!=null){ var sq=project(pts[selected]); ctx.strokeStyle='rgba(243,220,140,0.9)'; ctx.lineWidth=1.5; ctx.beginPath(); ctx.arc(sq.sx,sq.sy,7,0,6.2832); ctx.stroke(); }",
    "    ctx.font='600 11px -apple-system,PingFang SC,Noto Sans SC,sans-serif'; ctx.textAlign='center';",
    "    for (var c2=0;c2<cls.length;c2++){ var q2=project({x:cls[c2].cx,y:cls[c2].cy,z:cls[c2].cz}); var dim3 = focus>=0 && focus!==c2; ctx.fillStyle = dim3? 'rgba(201,214,230,0.28)' : 'rgba(201,214,230,0.9)'; ctx.fillText((labels[cls[c2].domain]||cls[c2].domain)+' '+cls[c2].count, q2.sx, q2.sy - 12); if(focus===c2){ ctx.strokeStyle='rgba(243,220,140,0.5)'; ctx.lineWidth=1; ctx.beginPath(); ctx.arc(q2.sx,q2.sy,20,0,6.2832); ctx.stroke(); } }",
    "  }",
    "  var lastDraw=0, spinning=!reduce;",
    "  function tick(ts){ if(!document.hidden){ var moved = Math.abs(zoomT-zoom)>0.001 || Math.abs(ttx-tx)>0.5 || Math.abs(tty-ty)>0.5 || Math.abs(ttz-tz)>0.5; if(moved){ zoom += (zoomT-zoom)*0.18; tx += (ttx-tx)*0.18; ty += (tty-ty)*0.18; tz += (ttz-tz)*0.18; dirty=true; } if(dirty || (spinning && ts-lastDraw>33)){ if(spinning && ts && lastDraw){ rotY += Math.min(100, ts-lastDraw)*0.00012; } draw(); dirty=false; lastDraw=ts||0; } } requestAnimationFrame(tick); }",
    "  var pointers={}, drag=null, pinch=null, moved=0, down=false;",
    "  function firstPointer(){ var k=Object.keys(pointers); return k.length? pointers[k[0]] : null; }",
    "  cv.addEventListener('pointerdown', function(e){ pointers[e.pointerId]={x:e.clientX,y:e.clientY}; try{cv.setPointerCapture(e.pointerId);}catch(_){ } if(!down){ down=true; emit({type:'drag', on:true}); } moved=0; if(Object.keys(pointers).length===1){ drag={x:e.clientX,y:e.clientY}; } else { var a=pointers[Object.keys(pointers)[0]], b=pointers[Object.keys(pointers)[1]]; pinch={ d:Math.hypot(a.x-b.x,a.y-b.y), z:zoomT }; drag=null; } });",
    "  cv.addEventListener('pointermove', function(e){ if(!pointers[e.pointerId]) return; pointers[e.pointerId]={x:e.clientX,y:e.clientY}; if(pinch){ var ids=Object.keys(pointers); if(ids.length<2) return; var a=pointers[ids[0]], b=pointers[ids[1]]; var d=Math.hypot(a.x-b.x,a.y-b.y); zoomT=Math.max(0.4, Math.min(9, pinch.z*d/Math.max(1,pinch.d))); zoom=zoomT; dirty=true; return; } if(drag){ var dx=e.clientX-drag.x, dy=e.clientY-drag.y; moved+=Math.abs(dx)+Math.abs(dy); rotY+=dx*0.008; rotX=Math.max(-1.45, Math.min(1.45, rotX+dy*0.008)); drag={x:e.clientX,y:e.clientY}; dirty=true; } });",
    "  function up(e){ delete pointers[e.pointerId]; if(pinch && Object.keys(pointers).length<2){ pinch=null; var p=firstPointer(); drag=p? {x:p.x,y:p.y} : null; if(Object.keys(pointers).length===0){ down=false; emit({type:'drag', on:false}); } return; } if(Object.keys(pointers).length===0){ if(down){ down=false; emit({type:'drag', on:false}); } if(drag && moved<8){ var b=cv.getBoundingClientRect(); var mx=e.clientX-b.left, my=e.clientY-b.top; var st=pickStar(mx,my); if(st>=0){ select(st); } else { var gc=pickGalaxy(mx,my); if(gc>=0) setFocus(gc); else { if(selected!=null) select(null); else if(focus>=0) setFocus(focus); } } } drag=null; } }",
    "  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);",
    "  cv.addEventListener('wheel', function(e){ e.preventDefault(); zoomT=Math.max(0.4, Math.min(9, zoomT*Math.exp(-e.deltaY*0.0012))); zoom=zoomT; dirty=true; }, {passive:false});",
    "  window.addEventListener('resize', function(){ resize(); }); resize(); requestAnimationFrame(tick); emit({type:'ready', points:pts.length, galaxies:cls.length});",
    "})();",
  ].join("\n");
  return [
    "<!doctype html><html><head><meta charset='utf-8'>",
    "<meta name='viewport' content='width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no'>",
    "<style>",
    "html,body{margin:0;height:100%;background:#050e19;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Noto Sans SC',sans-serif;}",
    "#wrap{position:relative;width:100%;height:100%;}",
    "canvas{display:block;width:100%;height:100%;touch-action:none;}",
    "#tip{position:absolute;left:10px;right:10px;bottom:10px;padding:10px 12px;border-radius:12px;background:rgba(8,18,33,.88);border:1px solid rgba(201,214,230,.18);color:#e8eef7;font-size:12.5px;line-height:18px;display:none;}",
    "#tip b{font-weight:600;color:#f3dc8c;}",
    "#hint{position:absolute;right:10px;top:8px;color:rgba(201,214,230,.55);font-size:10.5px;pointer-events:none;}",
    "</style></head><body><div id='wrap'><canvas id='cv'></canvas>",
    "<div id='hint'>拖动旋转 · 双指/滚轮缩放 · 点星星看论文 · 点星系聚焦</div><div id='tip'></div></div>",
    "<script>",
    script,
    "</script></body></html>",
  ].join("\n").split("__DATA__").join(json);
}
