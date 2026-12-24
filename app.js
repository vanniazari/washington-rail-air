'use strict';
const $=s=>document.getElementById(s), fmt=n=>Math.round(n).toLocaleString('en-US'), c=$('marks'),ctx=c.getContext('2d');
// Web Mercator coordinates keep the custom canvas synchronized with ArcGIS MapView.
const radius=6378137,xy=(lon,lat)=>[radius*lon*Math.PI/180,radius*Math.log(Math.tan(Math.PI/4+lat*Math.PI/360))];
let view,Extent,rows,state,rail,rings,visible=[],mode=0,focus=-1,city='',center=xy(-120.88,47.3),res=1000,selected;
const colors=['#78bdb5','#207989','#e6a326','#d95821','#941338'],names=['Very low','Low','Moderate','High','Very high'];
const screens=['Both PM measures + respiratory rank ≥ 8','Annual PM2.5 ≥ 5.5 µg/m³','24-hour PM2.5 ≥ 21 µg/m³','Both PM measures'];
const places=[['Seattle',-122.33,47.61,12,-7],['Tacoma',-122.44,47.25,-67,9],['Spokane',-117.42,47.66,-74,-13],['Yakima',-120.51,46.6,-60,-9],['Vancouver',-122.67,45.64,8,-12],['Bellingham',-122.48,48.75,11,5],['Tri-Cities',-119.2,46.23,10,18],['Wenatchee',-120.31,47.42,9,-8]];
const icon=color=>'<i style="background:'+color+'"></i>';
function path(lines){const p=new Path2D();for(const line of lines){line.forEach((v,i)=>{let [x,y]=xy(...v);i?p.lineTo(x,-y):p.moveTo(x,-y)})}return p}
function fit(){
 if(!rows)return;
 const a=city?rows.filter(r=>r[2]===city):null;
 const xs=a?a.map(r=>r.x):[xy(-124.92,46)[0],xy(-116.82,46)[0]],ys=a?a.map(r=>r.y):[xy(-120,45.49)[1],xy(-120,49.04)[1]];
 let x=Math.min(...xs),X=Math.max(...xs),y=Math.min(...ys),Y=Math.max(...ys);
 let sc=Math.max((X-x+3200)/Math.max(200,c.clientWidth-80),(Y-y+3200)/Math.max(150,c.clientHeight-196));
 if(view)view.goTo(new Extent({xmin:(x+X-sc*c.clientWidth)/2,xmax:(x+X+sc*c.clientWidth)/2,ymin:(y+Y-sc*c.clientHeight)/2,ymax:(y+Y+sc*c.clientHeight)/2,spatialReference:{wkid:3857}}),{animate:false}).catch(()=>{});
 else{center=[(x+X)/2,(y+Y)/2];res=sc;draw()}
}
let queued=false;
function redraw(){if(!queued)requestAnimationFrame(()=>{queued=false;draw()});queued=true}
function draw(){
 if(!state)return;
 if(view){center=[view.center.x,view.center.y];res=view.resolution}
 const d=Math.min(2,devicePixelRatio),w=c.clientWidth,h=c.clientHeight;
 if(!res||!w)return;
 if(c.width!==Math.round(w*d)||c.height!==Math.round(h*d)){c.width=Math.round(w*d);c.height=Math.round(h*d)}
 const ox=w/2-center[0]/res,oy=h/2+center[1]/res;
 ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);
 ctx.save();ctx.translate(ox,oy);ctx.scale(1/res,1/res);
 ctx.fillStyle='#f7f6ee';ctx.fill(state,'evenodd');ctx.strokeStyle='#acbfbc';ctx.lineWidth=res;ctx.stroke(state);
 if($('rings').checked)rings.forEach((p,i)=>{ctx.fillStyle=['#cce3e9','#97cbd9','#5ca3bf'][i];ctx.fill(p,'evenodd')});
 if($('lines').checked){ctx.lineWidth=res*(res<100?1.6:.85);ctx.strokeStyle='#253c50';ctx.stroke(rail)}
 ctx.restore();
 const rad=Math.min(6,Math.max(w<550?1:1.6,25/Math.sqrt(res)));
 for(let group=0;group<visible.length;group++){
  let list=visible[group];ctx.fillStyle=mode?['#738d9b','#a41954'][group]:colors[group];ctx.beginPath();
  let size=rad*(.78+.12*group+(mode&&group ? .4 : 0));
  for(let r of list){let x=ox+r.x/res,y=oy-r.y/res;if(x<0||y<0||x>w||y>h)continue;ctx.moveTo(x+size,y);ctx.arc(x,y,size,0,6.284)}
  ctx.fill()
 }
 ctx.font='600 12px Segoe UI, sans-serif';ctx.lineWidth=3.7;ctx.strokeStyle='#fff';ctx.fillStyle='#163343';
 for(let [n,x,y,dx,dy] of places){if(w<600&&res>1000&&['Tacoma','Wenatchee','Tri-Cities'].includes(n))continue;
 let [a,b]=xy(x,y);x=ox+a/res+dx;y=oy-b/res+dy;ctx.strokeText(n,x,y);ctx.fillText(n,x,y)}
 if(selected){ctx.beginPath();ctx.arc(ox+selected.x/res,oy-selected.y/res,10,0,6.284);ctx.strokeStyle='#102232';ctx.lineWidth=2;ctx.stroke()}
}
function inspect(x,y){
 let best=14,r;
 for(let row of visible.flat()){let dist=Math.hypot((row.x-center[0])/res+c.clientWidth/2-x,(center[1]-row.y)/res+c.clientHeight/2-y);if(dist<best){best=dist;r=row}}
 selected=r;redraw();$('tip').hidden=!r;if(!r)return;
 $('tip').innerHTML='<button aria-label="Close details">×</button><h3>'+r[2]+'</h3>'+r[3]+' County · Block '+r[13]+'<p>'+fmt(r[4])+' residents · '+fmt(r[5])+' m to rail</p><b>'+names[r.level]+' priority · '+r[9]+'/30</b><p>'+r[6]+' × ('+r[7]+' PM rank + '+r[8]+' respiratory rank) ÷ 2</p>'+(r[12]?'<p>Annual <b>'+r[10]+'</b> · 24-hour <b>'+r[11]+'</b> µg/m³</p>':'PM grid outside coverage')+(r[6]===3&&r[12]?(test(r,0)?'Meets':'Does not meet')+' combined screen':'Outside combined screen');
 $('tip').querySelector('button').onclick=()=>{selected=null;$('tip').hidden=true;redraw()}
}
const test=(r,i)=>[r[10]>=5.5&&r[11]>=21&&r[8]>=8,r[10]>=5.5,r[11]>=21,r[10]>=5.5&&r[11]>=21][i];
function update(){
 if(!rows)return;
 selected=null;$('tip').hidden=true;
 let filter=+$('filter').value,totals=Array(mode?2:5).fill(0),ranking=new Map(),total=0;
 visible=totals.map(()=>[]);
 for(const r of rows){
 if(mode?(r[6]!==3||!r[12]):(filter&&r[6]!==filter))continue;
 const group=mode?+test(r,filter):r.level,flag=group===(focus<0?totals.length-1:focus);
 if(flag&&r[2]!=='Outside Census places')ranking.set(r[2],(ranking.get(r[2])||0)+r[4]);
 if(city&&r[2]!==city)continue;
 total+=r[4];totals[group]+=r[4];if(focus<0||flag)visible[group].push(r)
 }
 const labels=mode?['Other valid blocks','Meets criteria']:names,swatches=mode?['#738d9b','#a41954']:colors;
 let ix=focus<0?totals.length-1:focus;
 $('number').textContent=fmt(totals[ix]);$('caption').textContent='Estimated residents · '+labels[ix].toLowerCase()+' · '+(total?(100*totals[ix]/total).toFixed(1)+'%':'—');
 $('summary').innerHTML=labels.map((n,i)=>'<button aria-pressed="'+(i===focus)+'">'+icon(swatches[i])+n+'<em>'+fmt(totals[i])+'</em></button>').join('');
 Array.from($('summary').children).forEach((btn,i)=>btn.onclick=()=>{focus=focus===i?-1:i;update()});
 $('legend').innerHTML=labels.map((n,i)=>focus<0||focus===i?'<span>'+icon(swatches[i])+n+'</span>':'').join('')+'<small>'+($('lines').checked?'━━ Active rail　':'')+($('rings').checked?'Buffers · dark to light　0–500 / 500–1,000 / 1,000–2,000 m':'')+'</small>';
 $('note').textContent=(mode?'Within 500 m · valid grid only. ':'Within the selected distance band. ')+fmt(total)+' residents total. Select a row to isolate it.';
 $('ranking').textContent='Top places · '+labels[ix];
 $('rank').replaceChildren();
 for(const [name,n] of [...ranking].sort((a,b)=>b[1]-a[1]).slice(0,5)){let b=document.createElement('button');b.textContent=name;let t=document.createElement('em');t.textContent=fmt(n);b.append(t);b.onclick=()=>pick(name);$('rank').append(b)}
 redraw()
}
function pick(n){document.querySelector("aside").scrollTop=0;$('place').value=n;city=n;update();fit()}
function method(i){mode=i;focus=-1;['score','pm'].forEach((id,n)=>$(id).setAttribute('aria-pressed',n===i));
 $('filter').replaceChildren(...(i?screens:['All bands · within 2 km','Over 1 km to 2 km','Over 500 m to 1 km','0 to 500 m']).map((s,k)=>new Option(s,k)));update()}
$('about').onclick=()=>$('info').showModal();$('close').onclick=()=>$('info').close();
$('score').onclick=()=>method(0);$('pm').onclick=()=>method(1);$('place').onchange=e=>pick(e.target.value);$('filter').onchange=()=>{focus=-1;update()};$('home').onclick=()=>pick('');
$('lines').onchange=$('rings').onchange=update;
function zoom(f){if(view)view.scale*=f;else{res=Math.max(1,Math.min(10000,res*f));redraw()}}
$('plus').onclick=()=>zoom(.5);$('minus').onclick=()=>zoom(2);
new ResizeObserver(redraw).observe(c);
async function start(){
 const data=await Promise.all(['blocks','state','rail','2000','1000','500'].map(async n=>{let r=await fetch(n+'.json');if(!r.ok)throw Error(n);return r.json()}));
 rows=data[0];for(let r of rows){[r.x,r.y]=xy(r[0],r[1]);r.level=Math.ceil(r[9]/6)-1}
 state=path(data[1].flat());rail=path(data[2]);rings=data.slice(3).map(v=>path(v.flat()));
 for(const n of [...new Set(rows.map(r=>r[2]))].sort())$('place').add(new Option(n,n));
 method(0);fit();$('status').hidden=true;
 try{
 if(!window.$arcgis)await new Promise((ok,no)=>{let i=setInterval(()=>{if(window.$arcgis){clearInterval(i);ok()}},100);setTimeout(()=>{clearInterval(i);no()},16000)});
 const [ArcMap,MapView,Ext,reactive]=await $arcgis.import(['@arcgis/core/Map.js','@arcgis/core/views/MapView.js','@arcgis/core/geometry/Extent.js','@arcgis/core/core/reactiveUtils.js']);
 Extent=Ext;
 const v=new MapView({container:'view',map:new ArcMap(),center:[-120.9,47.3],zoom:7,spatialReference:{wkid:3857},constraints:{rotationEnabled:false,snapToZoom:false,minScale:18000000,maxScale:3500},ui:{components:[]},background:{color:'#e1ecef'}});
 await v.when();view=v;document.getElementById("credit").textContent='ArcGIS · WSDOT · DOH · OFM · U.S. Census';reactive.watch(()=>[v.center.x,v.center.y,v.resolution,v.width,v.height],redraw);v.on('click',e=>inspect(e.x,e.y));fit()
 }catch(err){console.warn(err);$('credit').textContent='Basic map · ArcGIS unavailable · WSDOT / DOH / OFM / Census'}
}
let drag;
$('map').addEventListener('pointerdown',e=>{if(view||e.target.closest('button,label,#tip'))return;drag=[e.clientX,e.clientY,...center]});
$('map').addEventListener('pointermove',e=>{if(!drag||view)return;center=[drag[2]+(drag[0]-e.clientX)*res,drag[3]+(e.clientY-drag[1])*res];redraw()});
window.addEventListener('pointerup',e=>{if(drag&&!view&&Math.hypot(e.clientX-drag[0],e.clientY-drag[1])<5){let a=c.getBoundingClientRect();inspect(e.clientX-a.left,e.clientY-a.top)}drag=null});
start().catch(e=>{$('status').textContent='Data unavailable. Open the hosted site or reload.';console.error(e)});


