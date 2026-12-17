// Self-contained canvas viewer for the galaxy (adapted from aella-data-explorer's 3D scatter galaxy, MIT).
import type { GalaxyData } from "./galaxy.ts";

export interface GalaxyHtmlInput extends GalaxyData {
  labels: Record<string, string>;
}

export function buildGalaxyHtml(input: GalaxyHtmlInput): string {
  const json = JSON.stringify(input).replace(/</g, "\\u003c");
  const page = [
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
    "<div id='hint'>拖动旋转 · 双指/滚轮缩放 · 点星星看论文</div><div id='tip'></div></div>",
    "<script>",
    "var DATA = __DATA__;",
    "(function(){",
    "  var cv=document.getElementById('cv'), ctx=cv.getContext('2d'), tip=document.getElementById('tip');",
    "  var W=0,H=0,dpr=1;",
    "  var rotX=-0.55, rotY=0.6, zoom=1, maxR=1, selected=null, projected=[], dirty=true;",
    "  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;",
    "  var pts=DATA.points, cls=DATA.clusters, labels=DATA.labels||{};",
    "  var far=[]; for (var c0=0;c0<cls.length;c0++){ var bi=-1, br=-1; for (var j0=0;j0<pts.length;j0++){ if(pts[j0].c!==c0) continue; var r0=Math.hypot(pts[j0].x,pts[j0].y); if(r0>br){ br=r0; bi=j0; } } far.push(bi); }",
    "  for (var i=0;i<pts.length;i++){ var p=pts[i]; var r=Math.hypot(p.x,p.y); if(r>maxR) maxR=r; }",
    "  function emit(o){ try{ if(window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(o)); else if(window.parent&&window.parent!==window) window.parent.postMessage(o,'*'); }catch(e){} }",
    "  function resize(){ var b=document.getElementById('wrap').getBoundingClientRect(); W=b.width; H=b.height; dpr=Math.min(2, window.devicePixelRatio||1); cv.width=Math.max(1,Math.floor(W*dpr)); cv.height=Math.max(1,Math.floor(H*dpr)); ctx.setTransform(dpr,0,0,dpr,0,0); dirty=true; }",
    "  function project(p){ var cy=Math.cos(rotY), sy=Math.sin(rotY), cx=Math.cos(rotX), sx=Math.sin(rotX); var x1=p.x*cy+p.z*sy, z1=-p.x*sy+p.z*cy; var y1=p.y*cx-z1*sx, z2=p.y*sx+z1*cx; var cam=260; var f=cam/Math.max(40, cam+z2); var s=Math.min(W,H)/(2.5*maxR)*zoom; return { sx: W/2 + x1*s*f, sy: H/2 + y1*s*f, f: f, z: z2 }; }",
    "  function draw(){",
    "    var g=ctx.createLinearGradient(0,0,W,H); g.addColorStop(0,'#050e19'); g.addColorStop(0.55,'#0b2040'); g.addColorStop(1,'#1a4971'); ctx.fillStyle=g; ctx.fillRect(0,0,W,H);",
    "    var proj=[]; var s=Math.min(W,H)/(2.5*maxR)*zoom; var cy=Math.cos(rotY), sy=Math.sin(rotY), cx=Math.cos(rotX), sx=Math.sin(rotX);",
    "    for (var i=0;i<pts.length;i++){ var p=pts[i]; var x1=p.x*cy+p.z*sy, z1=-p.x*sy+p.z*cy; var y1=p.y*cx-z1*sx, z2=p.y*sx+z1*cx; var f=260/Math.max(40, 260+z2); proj.push({ i:i, sx:W/2+x1*s*f, sy:H/2+y1*s*f, f:f, z:z2 }); }",
    "    proj.sort(function(a,b){ return b.z-a.z; }); projected=proj;",
    "    for (var k=0;k<proj.length;k++){ var o=proj[k], p=pts[o.i], col=cls[p.c]?cls[p.c].color:'#9FB4CC'; var rad=Math.max(0.8, 1.5*o.f*(0.8+0.4*Math.min(1.6,zoom))); ctx.globalAlpha=Math.max(0.25, Math.min(0.95, 0.45+0.5*o.f)); ctx.fillStyle=col; ctx.beginPath(); ctx.arc(o.sx,o.sy,rad,0,6.2832); ctx.fill(); } ctx.globalAlpha=1;",
    "    ctx.font='600 11px -apple-system,PingFang SC,Noto Sans SC,sans-serif';",
    "    for (var c=0;c<cls.length;c++){ var idx=far[c]; if(idx<0) continue; var qa=project(pts[idx]); var ddx=qa.sx-W/2, ddy=qa.sy-H/2, dl=Math.hypot(ddx,ddy)||1; var lx=qa.sx+ddx/dl*20, ly=qa.sy+ddy/dl*16; ctx.fillStyle='rgba(201,214,230,0.85)'; ctx.textAlign = ddx>=0 ? 'left' : 'right'; ctx.fillText((labels[cls[c].domain]||cls[c].domain)+' '+cls[c].count, lx, ly+4); }",
    "    if (selected!=null){ var sq=project(pts[selected]); ctx.strokeStyle='rgba(243,220,140,0.9)'; ctx.lineWidth=1.5; ctx.beginPath(); ctx.arc(sq.sx,sq.sy,7,0,6.2832); ctx.stroke(); }",
    "  }",
    "  var lastDraw=0, spinning=!reduce;",
    "  function tick(ts){ if(!document.hidden){ if(dirty || (spinning && ts-lastDraw>33)){ if(ts && lastDraw){ var dt=Math.min(100, ts-lastDraw); rotY+=dt*0.00012; } draw(); dirty=false; lastDraw=ts||0; } } requestAnimationFrame(tick); }",
    "  function pick(mx,my){ var best=-1, bd=18; for (var i=0;i<projected.length;i++){ var o=projected[i]; var d=Math.hypot(o.sx-mx,o.sy-my); if(d<bd){ bd=d; best=o.i; } } return best; }",
    "  function esc(s){ return String(s).replace(/[&<>]/g, function(ch){ return ch==='&'?'&amp;':ch==='<'?'&lt;':'&gt;'; }); }",
    "  function select(idx){ selected=idx; dirty=true; if(idx==null){ tip.style.display='none'; emit({type:'select', id:null}); return; } var p=pts[idx]; var lab=labels[cls[p.c].domain]||cls[p.c].domain; tip.style.display='block'; tip.innerHTML='<b>'+esc(p.t)+'</b><br>'+esc(lab)+' · '+(p.yr||'—')+' 年'; emit({type:'select', id:p.i, title:p.t, domain:cls[p.c].domain, year:p.yr||null}); }",
    "  var pointers={}, drag=null, pinch=null, moved=0, down=false;",
    "  function firstPointer(){ var k=Object.keys(pointers); return k.length? pointers[k[0]] : null; }",
    "  cv.addEventListener('pointerdown', function(e){ pointers[e.pointerId]={x:e.clientX,y:e.clientY}; try{cv.setPointerCapture(e.pointerId);}catch(_){ } if(!down){ down=true; emit({type:'drag', on:true}); } moved=0; if(Object.keys(pointers).length===1){ drag={x:e.clientX,y:e.clientY}; } else { var a=pointers[Object.keys(pointers)[0]], b=pointers[Object.keys(pointers)[1]]; pinch={ d:Math.hypot(a.x-b.x,a.y-b.y), z:zoom }; drag=null; } });",
    "  cv.addEventListener('pointermove', function(e){ if(!pointers[e.pointerId]) return; pointers[e.pointerId]={x:e.clientX,y:e.clientY}; if(pinch){ var ids=Object.keys(pointers); if(ids.length<2) return; var a=pointers[ids[0]], b=pointers[ids[1]]; var d=Math.hypot(a.x-b.x,a.y-b.y); zoom=Math.max(0.4, Math.min(3.2, pinch.z*d/Math.max(1,pinch.d))); dirty=true; return; } if(drag){ var dx=e.clientX-drag.x, dy=e.clientY-drag.y; moved+=Math.abs(dx)+Math.abs(dy); rotY+=dx*0.008; rotX=Math.max(-1.4, Math.min(1.4, rotX+dy*0.008)); drag={x:e.clientX,y:e.clientY}; dirty=true; } });",
    "  function up(e){ delete pointers[e.pointerId]; if(pinch && Object.keys(pointers).length<2){ pinch=null; var p=firstPointer(); drag=p? {x:p.x,y:p.y} : null; if(Object.keys(pointers).length===0){ down=false; emit({type:'drag', on:false}); } return; } if(Object.keys(pointers).length===0){ if(down){ down=false; emit({type:'drag', on:false}); } if(drag && moved<8){ var b=cv.getBoundingClientRect(); var idx=pick(e.clientX-b.left, e.clientY-b.top); if(idx>=0) select(idx); else if(selected!=null) select(null); } drag=null; } }",
    "  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);",
    "  cv.addEventListener('wheel', function(e){ e.preventDefault(); zoom=Math.max(0.4, Math.min(3.2, zoom*Math.exp(-e.deltaY*0.0012))); dirty=true; }, {passive:false});",
    "  window.addEventListener('resize', function(){ resize(); }); resize(); requestAnimationFrame(tick); emit({type:'ready', points:pts.length});",
    "})();",
    "</script></body></html>",
  ].join("\n");
  return page.split("__DATA__").join(json);
}
