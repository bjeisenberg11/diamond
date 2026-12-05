// One-page PDF of the current view, drawn on a canvas and shared via the share sheet.
// Adapted from Diamond's renderer. spec = {title, subtitle, meta, columns, rows, pinned, footer, players}
/* eslint-disable */
export const imgCache = new Map();
export function grabImage(id, src) {
  const c = imgCache.get(String(id)); if (!src || (c && c.__src === src)) return;
  const im = new Image(); im.crossOrigin = 'anonymous';
  im.onload = () => { try { const cv = document.createElement('canvas'); cv.width = cv.height = 2; cv.getContext('2d').drawImage(im, 0, 0, 2, 2); cv.toDataURL(); im.__src = src; imgCache.set(String(id), im); } catch (e) { /* no CORS: initials */ } };
  im.src = src;
}
let BUILD = '';
export const setBuild = (b) => { BUILD = b; };
const pdfLib = (function(){
  var K={field:"#0B1710",dugout:"#132318",line:"#22392A",loss:"#3E5849",muted:"#7E9587",chalk:"#EFF3ED",bulb:"#F2B441",cyan:"#57C4D8"};
  var W=1080,PAD=64;
  var F={
    head:function(px){return "600 "+px+"px Oswald, 'Arial Narrow', 'Helvetica Neue', sans-serif";},
    body:function(px,w){return (w||400)+" "+px+"px Inter, -apple-system, 'Helvetica Neue', Arial, sans-serif";},
    mono:function(px,w){return (w||400)+" "+px+"px 'Roboto Mono', ui-monospace, Menlo, monospace";}
  };
  function S(v){return String(v==null?"":v);}
  function spaced(ctx,text,x,y,sp,align){
    text=S(text);
    if(!sp){ctx.textAlign=align||"left";ctx.fillText(text,x,y);return;}
    var w=0,i;for(i=0;i<text.length;i++)w+=ctx.measureText(text[i]).width+sp;w-=sp;
    var cx=align==="right"?x-w:align==="center"?x-w/2:x;ctx.textAlign="left";
    for(i=0;i<text.length;i++){ctx.fillText(text[i],cx,y);cx+=ctx.measureText(text[i]).width+sp;}
  }
  function fit(ctx,text,max){
    text=S(text);if(ctx.measureText(text).width<=max)return text;
    while(text.length>1&&ctx.measureText(text+"…").width>max)text=text.slice(0,-1);
    return text+"…";
  }
  function wrap(ctx,text,max){
    var words=S(text).split(/\s+/),lines=[],cur="";
    words.forEach(function(w){var t=cur?cur+" "+w:w;if(ctx.measureText(t).width>max&&cur){lines.push(cur);cur=w;}else cur=t;});
    if(cur)lines.push(cur);return lines;
  }
  function draw(spec,measureOnly,ctx,H){
    var cols=spec.columns||[],rows=spec.rows||[],pin=spec.pinned||[];
    var compare=cols.length===3&&cols[1].num&&cols[2].num&&!(rows[0]&&rows[0].rank);
    var colColor=function(i){return compare?(i===1?K.bulb:i===2?K.cyan:K.chalk):K.chalk;};
    var y=0,iw=W-PAD*2;
    if(!measureOnly){ctx.fillStyle=K.field;ctx.fillRect(0,0,W,H);
      ctx.fillStyle=K.bulb;ctx.fillRect(0,0,W,10);}
    y=78;
    if(!measureOnly){ctx.fillStyle=K.muted;ctx.font=F.mono(20,500);ctx.textBaseline="alphabetic";spaced(ctx,"DIAMOND FOOTBALL",PAD,y,7);}
    y+=26;
    // title
    var title=S(spec.title),parts=title.split(/\s+vs\s+/);
    var tsize=compare&&parts.length===2?60:68;
    var titleLines=[];
    if(compare&&parts.length===2){titleLines=[[parts[0].toUpperCase(),K.bulb]],titleLines.push(["VS",K.muted,true]);titleLines.push([parts[1].toUpperCase(),K.cyan]);}
    else{if(ctx){ctx.font=F.head(tsize);}titleLines=(ctx?wrap(ctx,title.toUpperCase(),iw):[title.toUpperCase()]).map(function(l){return[l,K.bulb];});}
    var pl=spec.players||[];
    if(pl.length&&!(rows[0]&&rows[0].rank)){
      titleLines=[];var T=150;
      pl.forEach(function(p,i){
        if(i>0){y+=46;if(!measureOnly){ctx.fillStyle=K.muted;ctx.font=F.mono(20,500);spaced(ctx,"VS",PAD+T/2,y,6,"center");}y+=4;}
        var top=y+18;
        if(!measureOnly){
          ctx.fillStyle=K.dugout;ctx.fillRect(PAD,top,T,T);
          if(p.img){var iw0=p.img.naturalWidth,ih0=p.img.naturalHeight,s=Math.max(T/iw0,T/ih0),dw=iw0*s,dh=ih0*s;
            ctx.save();ctx.beginPath();ctx.rect(PAD,top,T,T);ctx.clip();ctx.drawImage(p.img,PAD+(T-dw)/2,top+(T-dh)*0.22,dw,dh);ctx.restore();}
          else{ctx.fillStyle=p.color;ctx.font=F.head(58);ctx.textAlign="center";ctx.fillText(S(p.name).split(/\s+/).map(function(w){return w[0]||"";}).slice(0,2).join(""),PAD+T/2,top+T/2+21);}
          ctx.strokeStyle=p.color;ctx.lineWidth=3;ctx.strokeRect(PAD+1.5,top+1.5,T-3,T-3);
          var nx=PAD+T+34,nw=iw-T-34,sz=60;ctx.font=F.head(sz);var nm=S(p.name).toUpperCase();
          while(sz>38&&ctx.measureText(nm).width>nw){sz-=2;ctx.font=F.head(sz);}
          ctx.fillStyle=p.color;ctx.textAlign="left";
          if(ctx.measureText(nm).width>nw&&nm.indexOf(" ")>0){var sp=nm.indexOf(" ");ctx.fillText(nm.slice(0,sp),nx,top+T/2-6);ctx.fillText(fit(ctx,nm.slice(sp+1),nw),nx,top+T/2+sz-6);}
          else ctx.fillText(fit(ctx,nm,nw),nx,top+T/2+sz*0.36);
          if(p.line){ctx.fillStyle=K.muted;ctx.font=F.mono(20);ctx.fillText(fit(ctx,p.line,nw),nx,top+T-16);}
        }
        y=top+T;
      });
      if(pl.length===1)spec={title:spec.title,subtitle:null,meta:spec.meta,footer:spec.footer};
      y+=10;
    }
    titleLines.forEach(function(l){
      if(l[2]){y+=40;if(!measureOnly){ctx.fillStyle=l[1];ctx.font=F.mono(20,500);spaced(ctx,l[0],PAD,y,6);}y+=10;return;}
      y+=tsize+4;
      if(!measureOnly){ctx.fillStyle=l[1];ctx.font=F.head(tsize);ctx.textAlign="left";ctx.fillText(fit(ctx,l[0],iw),PAD,y);}
    });
    if(spec.subtitle){y+=50;if(!measureOnly){ctx.fillStyle=K.chalk;ctx.font=F.body(30,500);ctx.textAlign="left";ctx.fillText(fit(ctx,spec.subtitle,iw),PAD,y);}}
    if(spec.meta){
      if(ctx)ctx.font=F.mono(20);
      var ml=ctx?wrap(ctx,S(spec.meta).replace(/\s+·\s+/g," · "),iw):[spec.meta];
      y+=14;ml.forEach(function(l){y+=32;if(!measureOnly){ctx.fillStyle=K.muted;ctx.font=F.mono(20);ctx.textAlign="left";ctx.fillText(l,PAD,y);}});
    }
    y+=34;
    if(!measureOnly){ctx.fillStyle=K.line;ctx.fillRect(PAD,y,iw,2);}
    y+=30;
    // pinned comparison
    if(pin.length){
      var ph=34+pin.length*86+(pin.length===2&&pin[0].num!=null&&pin[1].num!=null?62:0)+22;
      if(!measureOnly){ctx.fillStyle=K.dugout;ctx.fillRect(PAD,y,iw,ph);ctx.strokeStyle=K.bulb;ctx.lineWidth=2;ctx.strokeRect(PAD+1,y+1,iw-2,ph-2);
        ctx.fillStyle=K.muted;ctx.font=F.mono(18,500);spaced(ctx,"COMPARISON",PAD+28,y+44,6);}
      var py=y+50;
      pin.forEach(function(p){py+=44;
        if(!measureOnly){ctx.font=F.mono(40,500);var vw=ctx.measureText(S(p.value)).width;ctx.fillStyle=K.bulb;ctx.textAlign="right";ctx.fillText(S(p.value),PAD+iw-28,py+6);
          ctx.fillStyle=K.chalk;ctx.font=F.body(28,500);ctx.textAlign="left";ctx.fillText(fit(ctx,p.label,iw-80-vw),PAD+28,py);
          if(p.sub){ctx.fillStyle=K.muted;ctx.font=F.mono(19);ctx.fillText(fit(ctx,p.sub,iw-80-vw),PAD+28,py+30);}}
        py+=42;});
      if(pin.length===2&&pin[0].num!=null&&pin[1].num!=null&&!measureOnly){
        ctx.fillStyle=K.line;ctx.fillRect(PAD+28,py+10,iw-56,1);ctx.fillStyle=K.bulb;ctx.font=F.mono(19,500);
        spaced(ctx,"DIFFERENCE OF "+Math.abs(pin[0].num-pin[1].num).toFixed(2),PAD+28,py+46,3);}
      y+=ph+36;
    }
    // table
    var n=cols.length,widths;
    if(n===3&&rows[0]&&rows[0].rank)widths=[70,iw-70-260,260];
    else if(n===3)widths=[iw-2*250,250,250];
    else if(n===2)widths=[iw-300,300];
    else widths=cols.map(function(){return iw/Math.max(n,1);});
    var xs=[],acc=PAD;widths.forEach(function(w){xs.push(acc);acc+=w;});
    var cellX=function(i){return cols[i]&&cols[i].num?xs[i]+widths[i]-16:xs[i]+(i===0?0:16);};
    y+=20;
    if(!measureOnly){ctx.font=F.mono(18,500);cols.forEach(function(c,i){ctx.fillStyle=compare&&i>0?colColor(i):K.muted;
      spaced(ctx,S(c.label).toUpperCase(),cellX(i),y,4,c.num?"right":"left");});
      if(compare){ctx.fillStyle=K.bulb;ctx.fillRect(xs[1]+16,y+16,widths[1]-32,4);ctx.fillStyle=K.cyan;ctx.fillRect(xs[2]+16,y+16,widths[2]-32,4);}
      else{ctx.fillStyle=K.chalk;ctx.fillRect(PAD,y+18,iw,2);}}
    y+=20;
    rows.forEach(function(r){
      var hasSub=r.cells.some(function(c){return c.sub;});
      var rh=hasSub?92:72;
      if(!measureOnly){
        if(r.hi){ctx.fillStyle=K.dugout;ctx.fillRect(PAD,y,iw,rh);ctx.fillStyle=K.bulb;ctx.fillRect(PAD,y,5,rh);}
        r.cells.forEach(function(c,i){
          var num=cols[i]&&cols[i].num,rank=i===0&&r.rank,base=y+(hasSub?46:47);
          if(rank){ctx.fillStyle=K.loss;ctx.font=F.mono(22,500);ctx.textAlign="left";ctx.fillText(S(c.v),cellX(i)+(r.hi?18:0),base);return;}
          if(num){ctx.fillStyle=r.hi?K.bulb:colColor(i);ctx.font=F.mono(32,r.hi?700:500);ctx.textAlign="right";ctx.fillText(S(c.v),cellX(i),base);}
          else{ctx.fillStyle=r.hi?K.bulb:K.chalk;ctx.font=F.body(28,r.hi?600:400);ctx.textAlign="left";ctx.fillText(fit(ctx,c.v,widths[i]-28),cellX(i)+(i===0&&r.hi?18:0),base);}
          if(c.sub){ctx.fillStyle=K.muted;ctx.font=F.mono(18);ctx.textAlign=num?"right":"left";ctx.fillText(fit(ctx,c.sub,widths[i]-28),cellX(i)+(i===0&&r.hi?18:0),base+30);}
        });
        ctx.fillStyle=K.line;ctx.fillRect(PAD,y+rh-1,iw,1);
      }
      y+=rh;
    });
    // footer
    y+=40;
    if(spec.footer){if(ctx)ctx.font=F.body(20);var fl=ctx?wrap(ctx,spec.footer,iw):[spec.footer];
      fl.forEach(function(l){y+=30;if(!measureOnly){ctx.fillStyle=K.muted;ctx.font=F.body(20);ctx.textAlign="left";ctx.fillText(l,PAD,y);}});}
    y+=50;
    if(!measureOnly){ctx.fillStyle=K.line;ctx.fillRect(PAD,y-26,iw,1);ctx.fillStyle=K.loss;ctx.font=F.mono(17);
      var d=new Date(),ds=d.toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"});
      spaced(ctx,"DIAMOND FOOTBALL · "+ds.toUpperCase(),PAD,y+6,3);
      spaced(ctx,"BUILD "+BUILD,PAD+iw,y+6,3,"right");}
    y+=44;
    return Math.ceil(y);
  }
  function render(spec){
    var c=document.createElement("canvas"),ctx=c.getContext("2d");
    var H=draw(spec,true,ctx,0);
    var scale=Math.min(1.5,Math.sqrt(15e6/(W*H)));
    c.width=Math.round(W*scale);c.height=Math.round(H*scale);
    ctx=c.getContext("2d");ctx.scale(scale,scale);ctx.textBaseline="alphabetic";
    draw(spec,false,ctx,H);
    return {canvas:c,w:W,h:H};
  }
  function b64bytes(d){var s=atob(d.slice(d.indexOf(",")+1)),a=new Uint8Array(s.length);for(var i=0;i<s.length;i++)a[i]=s.charCodeAt(i);return a;}
  function pdf(jpg,pw,ph,iw,ih,title){
    var enc=function(s){var a=new Uint8Array(s.length);for(var i=0;i<s.length;i++)a[i]=s.charCodeAt(i)&255;return a;};
    var esc=function(s){return S(s).replace(/[^\x20-\x7e]/g,"").replace(/[\\()]/g,"\\$&");};
    var parts=[],off=[],len=0;
    var push=function(x){var b=typeof x==="string"?enc(x):x;parts.push(b);len+=b.length;};
    var obj=function(n,body){off[n]=len;push(n+" 0 obj\n");body();push("\nendobj\n");};
    push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
    obj(1,function(){push("<< /Type /Catalog /Pages 2 0 R >>");});
    obj(2,function(){push("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");});
    obj(3,function(){push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+pw+" "+ph+"] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>");});
    obj(4,function(){push("<< /Type /XObject /Subtype /Image /Width "+iw+" /Height "+ih+" /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length "+jpg.length+" >>\nstream\n");push(jpg);push("\nendstream");});
    var cs="q "+pw+" 0 0 "+ph+" 0 0 cm /Im0 Do Q";
    obj(5,function(){push("<< /Length "+cs.length+" >>\nstream\n"+cs+"\nendstream");});
    obj(6,function(){push("<< /Title ("+esc(title)+") /Producer (Diamond) >>");});
    var xref=len,x="xref\n0 7\n0000000000 65535 f \n";
    for(var i=1;i<=6;i++)x+=("000000000"+off[i]).slice(-10)+" 00000 n \n";
    push(x+"trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n"+xref+"\n%%EOF");
    return new Blob(parts,{type:"application/pdf"});
  }
  function build(spec){
    var r=render(spec),jpg=b64bytes(r.canvas.toDataURL("image/jpeg",0.92));
    var pw=(r.w*0.5).toFixed(2),ph=(r.h*0.5).toFixed(2);
    var name=("Diamond Football - "+S(spec.title).replace(/\s+vs\s+/," vs ")).replace(/[^A-Za-z0-9 .\-]/g,"").replace(/\s+/g," ").trim().slice(0,80)+".pdf";
    return new File([pdf(jpg,pw,ph,r.canvas.width,r.canvas.height,spec.title)],name,{type:"application/pdf"});
  }
  function save(file){var u=URL.createObjectURL(file),a=document.createElement("a");a.href=u;a.download=file.name;document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(u);},6e4);}
  return {build:build,save:save};
})();
let pending = null;
export async function sharePdf(spec, note) {
  const players = (spec.players || []).map((p, i) => ({ name: p.name, line: p.line, color: i === 1 ? '#57C4D8' : '#F2B441', img: imgCache.get(String(p.id)) || null }));
  spec = { ...spec, players };
  const key = JSON.stringify(spec, (k, v) => (k === 'img' ? (v ? v.__src : null) : v));
  let file;
  try { file = pending && pending.key === key ? pending.file : pdfLib.build(spec); } catch (e) { note && note('Couldn\u2019t build the PDF'); return; }
  pending = { key, file };
  if (navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: spec.title }); pending = null; note && note(null); }
    catch (e) { note && note(e && e.name === 'AbortError' ? null : 'Tap PDF again to share'); }
  } else { pdfLib.save(file); note && note('PDF saved'); }
}
export async function shareText(text, title, note) {
  if (navigator.share) { try { await navigator.share({ text, title }); note && note(null); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(text); note && note('Copied'); } catch (e) { note && note('Couldn\u2019t share'); }
}
