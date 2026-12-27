'use strict';
const $=s=>document.getElementById(s), fmt=n=>Math.round(n).toLocaleString('en-US'), c=$('marks'),ctx=c.getContext('2d');
// 'residents' uses plain language. 'health' shows formulas, methods and downloads.
let audience='residents';
const pro=()=>audience==='health';
const esc=s=>String(s).replace(/[&<>"']/g,m=>'&#'+m.charCodeAt(0)+';');
// Web Mercator coordinates keep the custom canvas synchronized with ArcGIS MapView.
const radius=6378137,half=Math.PI*radius,xy=(lon,lat)=>[radius*lon*Math.PI/180,radius*Math.log(Math.tan(Math.PI/4+lat*Math.PI/360))];
let view,Extent,rows,state,rail,rings,visible=[],mode=0,focus=-1,center=xy(-120.88,47.3),res=1000,selected,routes,sites,tests,byShare=false;
// area is null for the whole state, or {kind:'city'|'zip', id}. pin is a searched address.
let area=null,pin=null,zips=null,zipLoad=null,zipPath=null,base='light',safe=false;
const NONE='Outside Census places';
// Places with no populated block in the study: name -> [lon, lat, metres from the place edge to active rail].
let away={};
// Distance bands from farthest to nearest. The legend and the print map use the same colors.
const ringColors=['#e2e9ee','#c9d6df','#a9bcc9'];
const palettes=[['#f5cb5c','#f09c2e','#de6420','#b8202b','#5c0b48'],['#ecd95a','#b3a772','#7f7c75','#4a546c','#00204d']];
const cmpSets=[['#8fa0ab','#f09c2e','#1b6fb3','#5c0b48'],['#9aa3a8','#e69f00','#56b4e9','#00204d']];
const pmSets=[['#738d9b','#5c0b48'],['#9aa3a8','#00204d']];
const swatchSet=()=>[palettes,pmSets,cmpSets][mode][+safe];
const names=()=>'Very low|Low|Moderate|High|Very high'.split('|');
const screens=()=>['Both PM measures + respiratory rank ≥ 8','Annual PM2.5 ≥ 5.5 µg/m³','24-hour PM2.5 ≥ 21 µg/m³','Both PM measures'];
const bands=()=>['All bands · within 2 km','Over 1 km to 2 km','Over 500 m to 1 km','0 to 500 m'];
const cmp=()=>['Other blocks within 500 m','Main result only','New in this test','In both'];
const testName=t=>t.test,testChange=t=>t.change;
const roads=[['loaded','Gorge and I-5','#0b63ce','Gorge e I-5'],['ret','Stampede Pass','#00a3ad','Stampede Pass'],['stevens','Stevens Pass','#1d7d46','Stevens Pass']];
// Column 14 is a bit mask. Bit 0 is the main result, bits 1-8 the stress tests, bit 9 Layout 04.
const hit=(r,i)=>r[14]>>i&1,passed=r=>{let n=0;for(let i=1;i<9;i++)n+=hit(r,i);return n};
const places=[['Seattle',-122.33,47.61,12,-7],['Tacoma',-122.44,47.25,-64,4],['Auburn',-122.23,47.307,16,-9],['Spokane',-117.42,47.66,-74,-13],['Yakima',-120.51,46.6,-60,-9],['Vancouver',-122.67,45.64,8,-12],['Bellingham',-122.48,48.75,-74,4],['Tri-Cities',-119.2,46.23,10,18],['Wenatchee',-120.31,47.42,9,-8]];
const icon=color=>'<i style="background:'+color+'"></i>';
const short=n=>n===NONE?'Other unincorporated areas':n==='Clear Lake CDP'?'Clear Lake (Pierce County)':n.replace(/ (city|town|CDP)$/,'');
const label=a=>a.kind==='zip'?'ZIP '+a.id:short(a.id);
const inArea=(r,a=area)=>!a||r[a.kind==='zip'?17:2]===a.id;
const pct=(n,d)=>d?Math.round(100*n/d)+'%':'—';
function path(lines){const p=new Path2D();for(const line of lines){line.forEach((v,i)=>{let [x,y]=xy(...v);i?p.lineTo(x,-y):p.moveTo(x,-y)})}return p}

/* ---------- Basemap tiles, drawn under the data so they work with or without MapView ---------- */
const E='https://services.arcgisonline.com/arcgis/rest/services/';
const bases={light:['Canvas/World_Light_Gray_Base','Esri, HERE, Garmin, © OpenStreetMap contributors',16,'Canvas/World_Light_Gray_Reference'],
 streets:['World_Street_Map','Esri, HERE, Garmin, USGS, NGCC, © OpenStreetMap contributors',18],
 topo:['World_Topo_Map','Esri, HERE, Garmin, USGS, NPS, © OpenStreetMap contributors',18],
 imagery:['World_Imagery','Esri, Vantor, Earthstar Geographics',18,'Reference/World_Boundaries_and_Places'],plain:null};
const tiles=new Map();
function tile(service,z,x,y,load){
 const k=service+'/MapServer/tile/'+z+'/'+y+'/'+x;let t=tiles.get(k);
 if(t){tiles.delete(k);tiles.set(k,t);return t}
 if(!load)return;
 t=new Image();t.onload=()=>{t.ok=true;redraw()};t.onerror=()=>{t.bad=true};t.src=E+k;tiles.set(k,t);
 if(tiles.size>500)tiles.delete(tiles.keys().next().value);
 return t
}
function drawTiles(service,max,ox,oy,w,h,labels){
 const want=Math.max(4,Math.min(max,Math.round(Math.log2(2*half/256/res)+(devicePixelRatio>1.4?.6:.1))));
 for(const z of labels?[want]:[want-3,want-2,want-1,want]){
  if(z<3)continue;
  const span=2*half/2**z,size=span/res,left=ox-half/res,top=oy-half/res,n=2**z;
  for(let y=Math.max(0,Math.floor(-top/size));y<=Math.min(n-1,Math.floor((h-top)/size));y++)
   for(let x=Math.max(0,Math.floor(-left/size));x<=Math.min(n-1,Math.floor((w-left)/size));x++){
    const t=tile(service,z,x,y,z===want);if(!t||!t.ok)continue;
    const X=Math.round(left+x*size),Y=Math.round(top+y*size);
    ctx.drawImage(t,X,Y,Math.round(left+(x+1)*size)-X,Math.round(top+(y+1)*size)-Y)}
 }
}
function credit(){$('credit').textContent=(bases[base]?bases[base][1]+' · Powered by Esri · ':'')+'WSDOT · DOH · OFM · U.S. Census'}

function show(xs,ys,pad=1600){
 let x=Infinity,X=-Infinity,y=Infinity,Y=-Infinity;for(const v of xs){if(v<x)x=v;if(v>X)X=v}for(const v of ys){if(v<y)y=v;if(v>Y)Y=v}
 const sc=Math.max((X-x+2*pad)/Math.max(200,c.clientWidth-80),(Y-y+2*pad)/Math.max(150,c.clientHeight-(c.clientWidth<600?110:196)));
 if(view)view.goTo(new Extent({xmin:(x+X-sc*c.clientWidth)/2,xmax:(x+X+sc*c.clientWidth)/2,ymin:(y+Y-sc*c.clientHeight)/2,ymax:(y+Y+sc*c.clientHeight)/2,spatialReference:{wkid:3857}}),{animate:false}).catch(()=>{});
 else{center=[(x+X)/2,(y+Y)/2];res=sc;redraw()}
}
function fit(){
 if(!rows)return;
 if(pin)return show([pin.x],[pin.y],900);
 if(area&&area.kind==='zip'&&zips&&zips[area.id]){const p=zips[area.id].flat().map(v=>xy(...v));return show(p.map(v=>v[0]),p.map(v=>v[1]),500)}
 if(area&&area.kind==='city'&&away[area.id]){const [lon,lat,d]=away[area.id],p=xy(lon,lat);return show([p[0]],[p[1]],Math.max(9000,d*2.2))}
 const a=area?rows.filter(r=>inArea(r)):[];
 if(a.length)return show(a.map(r=>r.x),a.map(r=>r.y));
 show([xy(-124.92,46)[0],xy(-116.82,46)[0]],[xy(-120,45.49)[1],xy(-120,49.04)[1]])
}
let queued=false;
function redraw(){if(!queued)requestAnimationFrame(()=>{queued=false;draw()});queued=true}
// Ground distance at the map center, because Web Mercator stretches with latitude.
function scaleBar(){
 const lat=2*Math.atan(Math.exp(center[1]/radius))-Math.PI/2,m=res*Math.cos(lat),unit=pro()?1000:1609.344;
 const n=[.1,.25,.5,1,2,5,10,20,50,100,200].filter(v=>v*unit/m<=130).pop()||.1;
 $('scale').firstChild.textContent=n+(pro()?' km':n===1?' mile':' miles');$('scale').lastChild.style.width=n*unit/m+'px'
}
// The same three areas as maps B, C and D of the print map: west, south, east, north.
const spots=[[-122.62,47.1,-122.12,47.66],[-120.75,46.3,-120.2,46.65],[-117.56,47.58,-117.18,47.76]];
function spot(i){const [w,s,e,n]=spots[i],a=xy(w,s),b=xy(e,n);closeTip();show([a[0],b[0]],[a[1],b[1]],0);if(innerWidth<=800)$('map').scrollIntoView()}
function draw(){
 if(!state)return;
 if(view){center=[view.center.x,view.center.y];res=view.resolution}
 const d=Math.min(2,devicePixelRatio),w=c.clientWidth,h=c.clientHeight;
 if(!res||!w)return;
 if(c.width!==Math.round(w*d)||c.height!==Math.round(h*d)){c.width=Math.round(w*d);c.height=Math.round(h*d)}
 const ox=w/2-center[0]/res,oy=h/2+center[1]/res,B=bases[base],dark=base==='imagery';
 ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);
 if(B)drawTiles(B[0],B[2],ox,oy,w,h);
 ctx.save();ctx.translate(ox,oy);ctx.scale(1/res,1/res);
 if(!B){ctx.fillStyle='#f3f1ea';ctx.fill(state,'evenodd')}
 ctx.strokeStyle=dark?'#ffffffaa':B?'#7f979c':'#acbfbc';ctx.lineWidth=res;if(!B||res>150)ctx.stroke(state);
 if($('rings').checked)rings.forEach((p,i)=>{ctx.globalAlpha=dark?.5:B?.88:1;ctx.fillStyle=ringColors[i];ctx.fill(p,'evenodd');ctx.globalAlpha=1});
 if($('lines').checked){if(dark||(B&&res<100)){ctx.lineWidth=res*(res<100?4:2.4);ctx.strokeStyle='#ffffffcc';ctx.stroke(rail)}ctx.lineWidth=res*(res<100?1.6:.85);ctx.strokeStyle='#14283a';ctx.stroke(rail)}
 if($('routes').checked)routes.forEach((p,i)=>{ctx.lineWidth=res*(res<100?5:w<550?4:6);ctx.strokeStyle=roads[i][2];ctx.stroke(p)});
 if(zipPath){ctx.setLineDash([7*res,4*res]);ctx.lineWidth=res*4.5;ctx.strokeStyle='#ffffffd0';ctx.stroke(zipPath);ctx.lineWidth=res*2;ctx.strokeStyle='#102232';ctx.stroke(zipPath);ctx.setLineDash([])}
 ctx.restore();
 const rad=Math.min(6,Math.max(w<550?1:1.6,25/Math.sqrt(res))),colors=swatchSet();
 for(let group=0;group<visible.length;group++){
  let list=visible[group];ctx.fillStyle=colors[group];ctx.beginPath();
  let size=rad*(.78+.12*group+(mode&&group ? .4 : 0));
  for(let r of list){let x=ox+r.x/res,y=oy-r.y/res;if(x<0||y<0||x>w||y>h)continue;ctx.moveTo(x+size,y);ctx.arc(x,y,size,0,6.284)}
  if(dark&&group===visible.length-1){ctx.lineWidth=2;ctx.strokeStyle='#ffffffd0';ctx.stroke()}ctx.fill();if(B&&res<25){ctx.lineWidth=.8;ctx.strokeStyle='#ffffffcc';ctx.stroke()}
 }
 // Schools wait until the map is close enough to separate them. Hospitals stay small statewide.
 if($('sites').checked){ctx.strokeStyle='#fff';ctx.lineWidth=1;for(const s of sites){if(!s[2]&&res>SCHOOLS)continue;let x=ox+s.x/res,y=oy-s.y/res,k=res>SCHOOLS?(w<550?1.7:2.4):s[2]?Math.max(3.4,rad+1.2):Math.max(2,rad*.75);if(x<0||y<0||x>w||y>h)continue;ctx.fillStyle=s[2]?'#111827':'#1b4f9c';ctx.fillRect(x-k,y-k,2*k,2*k);if(res<SCHOOLS)ctx.strokeRect(x-k,y-k,2*k,2*k)}}
 if(B&&B[3]&&res<330)drawTiles(B[3],base==='light'?16:15,ox,oy,w,h,true);
 if(!B||res>=330){ctx.font='600 12px Segoe UI, sans-serif';ctx.lineWidth=3.7;ctx.strokeStyle='#fff';ctx.fillStyle='#163343';
 for(let [n,x,y,dx,dy] of places){if(w<600&&res>1000&&['Tacoma','Wenatchee','Tri-Cities'].includes(n))continue;
 let [a,b]=xy(x,y);x=ox+a/res+dx;y=oy-b/res+dy;ctx.strokeText(n,x,y);ctx.fillText(n,x,y)}}
 if(selected){ctx.beginPath();ctx.arc(ox+selected.x/res,oy-selected.y/res,10,0,6.284);ctx.strokeStyle='#fff';ctx.lineWidth=5;ctx.stroke();ctx.strokeStyle='#102232';ctx.lineWidth=2;ctx.stroke()}
 if(pin){const x=ox+pin.x/res,y=oy-pin.y/res;ctx.beginPath();ctx.moveTo(x,y);ctx.bezierCurveTo(x-4,y-9,x-10,y-13,x-10,y-20);ctx.arc(x,y-20,10,Math.PI,0);ctx.bezierCurveTo(x+10,y-13,x+4,y-9,x,y);ctx.fillStyle='#14283a';ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();ctx.beginPath();ctx.arc(x,y-20,3.6,0,6.284);ctx.fillStyle='#fff';ctx.fill()}
 scaleBar();const zoomed=res<=SCHOOLS;if(zoomed!==draw.zoomed){draw.zoomed=zoomed;legend()}
}
const SCHOOLS=150;

/* ---------- Totals for any city or ZIP code ---------- */
let table={};
function totals(kind){
 if(table[kind])return table[kind];
 const m=new Map(),col=kind==='zip'?17:2;
 for(const r of rows){
  if(!r[col])continue;
  let t=m.get(r[col]);if(!t)m.set(r[col],t={all:0,near:0,test:Array(10).fill(0),pm:0,resp:0,road:[0,0,0],county:r[3]});
  t.all+=r[4];if(r[6]===3){t.near+=r[4];t.pm+=r[4]*r[7];t.resp+=r[4]*r[8]}
  for(let i=0;i<10;i++)if(hit(r,i))t.test[i]+=r[4];
  if(r[6]===3)for(let i=0;i<3;i++)if(r[16]>>i&1)t.road[i]+=r[4]
 }
 return table[kind]=m
}
const kindOf=id=>/ CDP$/.test(id)?'Unincorporated community':'';
// Explains why a real place has no result, and how far it is from active rail.
function outside(){
 const v=area.kind==='city'&&away[area.id];if(!v)return'';
 const d=pro()?(v[2]/1000).toFixed(1)+' km':'about '+(v[2]/1609).toFixed(1)+' miles';
 return'<p>'+(v[2]>2000?'The nearest active railroad is <b>'+d+'</b> from the edge of '+esc(label(area))+'.':'An active railroad comes within <b>'+d+'</b> of the edge of '+esc(label(area))+', but no populated block point there is within 2 km of the tracks.')+'</p><p class="fine">No result does not mean the air is clean. It only means this map did not study this place.</p>'
}
const get=a=>totals(a.kind).get(a.id);
const survive=t=>t.test.slice(1,9).filter(v=>v>=.5).length;
const bar=(name,value,max,text)=>'<div class="bar"><span>'+name+'</span><div aria-hidden="true"><u style="width:'+Math.min(100,100*value/max)+'%"></u></div><b>'+text+'</b></div>';
function profile(){
 const box=$('profile');
 if(!pro())return plainProfile(box);
 if(!area){
  const m=[...totals('city')].filter(v=>v[0]!==NONE),top=m.sort((a,b)=>b[1].test[0]-a[1].test[0])[0],all=rows.reduce((n,r)=>n+(hit(r,0)?r[4]:0),0);
  const link=n=>'<button class="link" data-city="'+esc(n)+'">'+esc(short(n))+'</button>';
  const about=(Math.round(all/100)*100).toLocaleString('en-US');
  box.innerHTML='<h2>'+'Key finding'+'</h2><p>'+('About <b>'+about+' people</b> live in very high priority areas near active rail. '+link(top[0])+' has the most, with '+fmt(top[1].test[0])+'. In '+link('Yakima city')+', '+pct(get({kind:'city',id:'Yakima city'}).test[0],get({kind:'city',id:'Yakima city'}).near)+' of residents near rail are in these areas.')+'</p><p class="fine">'+'This shows where to look first. It does not measure coal dust or predict illness.'+'</p>';
  box.querySelectorAll('[data-city]').forEach(b=>b.onclick=()=>pick({kind:'city',id:b.dataset.city}));return
 }
 const t=get(area),title='<h2>'+esc(label(area))+'</h2>'+(area.kind==='city'&&kindOf(area.id)?'<p class="fine">'+kindOf(area.id)+'</p>':'');
 if(!t){box.innerHTML=title+'<p>'+'No populated census blocks here are within 2 km of an active railroad, so this area is outside the study.'+'</p>'+outside();return}
 const n=survive(t),near=t.near>=.5,list=[...totals(area.kind)].filter(v=>v[0]!==NONE&&v[1].test[0]>=.5).sort((a,b)=>b[1].test[0]-a[1].test[0]),rank=list.findIndex(v=>v[0]===area.id)+1;
 let h=title+'<p class="lead">'+(area.kind==='city'&&area.id!==NONE?esc(t.county)+' County'+' · ':'')+(rank?('No. '+rank+' of '+list.length+(area.kind==='zip'?' ZIP codes':' places')+' with very high residents'):t.test[0]>=.5?'Census blocks outside every city, town and named community':'No very high priority blocks')+'</p>';
 h+='<dl><div><dt>'+'Residents within 500 m of rail'+'</dt><dd>'+fmt(t.near)+'</dd></div><div><dt>'+'In very high priority blocks'+'</dt><dd>'+fmt(t.test[0])+(near?' · '+pct(t.test[0],t.near):'')+'</dd></div></dl>';
 if(near){
  h+='<h3>'+'Average ranks near rail'+'</h3>'+bar('PM2.5',t.pm/t.near,10,(t.pm/t.near).toFixed(1)+'/10')+bar('Respiratory',t.resp/t.near,10,(t.resp/t.near).toFixed(1)+'/10');
  h+='<h3>'+'Stress tests'+'</h3><p>'+(t.test[0]>=.5?('Still has very high residents in <b>'+n+' of 8</b> tests.'):n?('Has very high residents in <b>'+n+' of 8</b> tests, but not in the main result.'):'Has no very high residents in any of the 8 tests.')+'</p>';
  h+='<details><summary>'+'See each test'+'</summary><table>'+tests.map((v,i)=>'<tr><td>'+testName(v)+'</td><td>'+fmt(t.test[i])+'</td></tr>').join('')+'</table></details>';
  const on=roads.map((v,i)=>[v[1],t.road[i]]).filter(v=>v[1]>=.5);
  h+='<h3>'+'Proposed coal routes, on existing tracks'+'</h3><p>'+(on.length?on.map(v=>v[0]+': '+fmt(v[1])+' residents within 500 m').join('<br>'):'No residents within 500 m of the three routes.')+'</p>'
 }
 if(area.kind==='zip')h+='<p class="fine">'+'Uses 2020 Census ZIP areas, which can differ slightly from postal delivery routes.'+'</p>';
 h+='<div class="actions"><button id="toCompare">'+'Compare'+'</button><button id="toState">'+'Back to statewide'+'</button></div>';
 box.innerHTML=h;$('toCompare').onclick=openCompare;$('toState').onclick=()=>pick(null)
}

/* ---------- Residents view: the same results in plain words ---------- */
const people=n=>n<10?'fewer than 10':(n<1000?Math.round(n/10)*10:Math.round(n/100)*100).toLocaleString('en-US');
const far=m=>m<800?'about '+Math.max(50,Math.round(m*3.281/50)*50).toLocaleString('en-US')+' feet':'about '+(m/1609).toFixed(1)+' miles';
const word=v=>v<4?'Lower':v<7?'Middle':'Higher';
function plainProfile(box){
 let h;
 if(!area){
  const all=rows.reduce((n,r)=>n+(hit(r,0)?r[4]:0),0);
  h='<h2>What is this map for?</h2><p>It shows which places near railroads should be checked first if more uncovered coal trains ran through Washington.</p><p>About <b>'+people(all)+' people</b> live in the areas to check first, shown in dark purple.</p><p class="fine">It does not say that your air is unsafe today, or that trains made anyone sick.</p>'
 }else{
  const t=get(area);h='<h2>'+esc(label(area))+'</h2>'+(area.kind==='city'&&kindOf(area.id)?'<p class="fine">'+kindOf(area.id)+'</p>':'');
  if(!t)h+='<p>We found no homes here within 1.2 miles (2 km) of an active railroad, so this map has no result for this area.</p>'+outside();
  else if(t.near<.5)h+='<p>People here live more than 0.3 mile (500 m) from the tracks. None are in the group to check first.</p>';
  else{
   const v=t.test[0],pm=t.pm/t.near,re=t.resp/t.near,n=survive(t),road=roads.map((r,i)=>[r[1],t.road[i]]).filter(r=>r[1]>=.5);
   h+='<p class="lead">'+(v>=.5?'This area should be checked early.':'This area is not in the group to check first.')+'</p><p>About <b>'+people(t.near)+' people</b> live within 0.3 mile (500 m) of the tracks. '+(v>=.5?'<b>'+(v>=t.near-.5?'All of them':'About '+people(v))+'</b> are in blocks to check first.':'None of them are in blocks to check first.')+'</p>';
   h+='<h3>Why?</h3>'+bar('Air particles',pm,10,word(pm))+bar('Breathing',re,10,word(re))+'<p class="fine">Air particles: '+pm.toFixed(1)+' of 10. Emergency visits for breathing problems: '+re.toFixed(1)+' of 10. Higher means more concern.</p>';
   if(v>=.5)h+='<h3>How steady is this result?</h3><p>We repeated the calculation with 8 different rules. This area still had people in the top group <b>'+n+' of 8</b> times.</p>';
   else if(n)h+='<h3>How steady is this result?</h3><p>We repeated the calculation with 8 different rules. With other rules, some people here were in the top group <b>'+n+' of 8</b> times, so this area may still be worth a look.</p>';
   h+='<h3>Coal trains</h3><p>'+(road.length?'Some people here live near a proposed coal train route: '+road.map(r=>r[0]).join(', ')+'. The tracks are already there. The proposal is to run coal trains on them.':'No one here lives within 0.3 mile of the proposed coal train routes on this map.')+'</p>';
  }
  if(t)h+='<p class="fine">This does not say that your air is unsafe today, or that trains made anyone sick.</p>';
  h+='<div class="actions"><button id="toState">Back to all Washington</button></div>'
 }
 box.innerHTML=h;if($('toState'))$('toState').onclick=()=>pick(null);
}
function plainDetails(r){
 return '<h3>'+esc(short(r[2]))+'</h3><p>'+(r[4]<10?'Fewer than 10 people live':'About '+people(r[4])+' people live')+' in this block. The nearest tracks are '+far(r[5])+' away.</p><p class="big">'+icon(palettes[+safe][r.level])+names()[r.level]+' priority</p><h4>What makes up this result?</h4>'+bar('Near tracks',r[6],3,r[6]+' of 3')+bar('Air particles',r[7],10,r[7]+' of 10')+bar('Breathing',r[8],10,r[8]+' of 10')+'<p><small>Higher numbers mean more concern. Air and breathing numbers describe the whole census tract, not one home.</small></p>'+(hit(r,0)?'<p>It stayed in the top group in <b>'+passed(r)+' of 8</b> repeat checks.</p>':'')+(r[16]?'<p>It is near a proposed coal train route. Those tracks already exist.</p>':'')
}

/* ---------- Block details ---------- */
function details(r,lead=''){
 selected=r;redraw();$('tip').hidden=!r&&!lead;if($('tip').hidden)return;
 let h='<button aria-label="'+'Close details'+'">×</button>'+lead;
 if(r&&!pro())h+=plainDetails(r);
 else if(r){
  h+='<h3>'+esc(short(r[2]))+'</h3>'+esc(r[3])+' County'+(r[17]?' · ZIP '+r[17]:'')+'<br><small>'+'Block '+r[13]+'</small><p>'+fmt(r[4])+' residents · '+fmt(r[5])+' m to rail'+'</p><p class="big">'+icon(palettes[+safe][r.level])+names()[r.level]+' priority'+' · '+r[9]+'/30</p>';
  h+='<h4>'+'Why this score?'+'</h4>'+bar('Near rail',r[6],3,r[6]+'/3')+bar('PM2.5',r[7],10,r[7]+'/10')+bar('Respiratory',r[8],10,r[8]+'/10')+'<p><small>'+r[6]+' × ('+r[7]+' + '+r[8]+') ÷ 2 = '+r[9]+'</small></p>';
  h+=r[12]?'<p>PM2.5: '+'annual '+'<b>'+r[10]+'</b> · '+'24-hour '+'<b>'+r[11]+'</b> µg/m³</p>':'<p>'+'Outside PM2.5 grid coverage'+'</p>';
  if(r[6]===3&&r[12])h+='<p>'+(test(r,0)?'Meets the PM2.5 screen':'Does not meet the PM2.5 screen')+'</p>';
  if(passed(r))h+='<p>'+(hit(r,0)?'Stays very high in ':'Becomes very high in ')+'<b>'+passed(r)+' of 8'+'</b>'+' stress tests'+'</p>';
  if(r[16])h+='<p>'+'Within 500 m of a proposed coal route: '+roads.filter((_,i)=>r[16]>>i&1).map(v=>v[1]).join(', ')+'</p>'
 }
 $('tip').innerHTML=h;$('tip').querySelector('button').onclick=closeTip
}
function closeTip(){selected=null;$('tip').hidden=true;redraw()}
function inspect(x,y){
 let best=14,r;
 for(let list of visible)for(let row of list){let dist=Math.hypot((row.x-center[0])/res+c.clientWidth/2-x,(center[1]-row.y)/res+c.clientHeight/2-y);if(dist<best){best=dist;r=row}}
 details(r)
}
const test=(r,i)=>[r[10]>=5.5&&r[11]>=21&&r[8]>=8,r[10]>=5.5,r[11]>=21,r[10]>=5.5&&r[11]>=21][i];

function legend(){
 if(!rows)return;
 document.querySelectorAll('#read [data-level]').forEach(e=>e.style.background=palettes[+safe][e.dataset.level]);
 const labels=groupNames(),sw=swatchSet(),far=res>SCHOOLS;
 $('legend').innerHTML='<div>'+labels.map((n,i)=>focus<0||focus===i?'<span>'+icon(sw[i])+n+'</span>':'').join('')+'</div><small class="wide">'+($('lines').checked?'<b>━━</b> '+'Active rail'+'　':'')+'</small>'+($('rings').checked?'<small class="bands">'+(pro()?'Distance from tracks: '+['0–500 m','500–1,000 m','1,000–2,000 m'].map((n,i)=>'<span><i style="background:'+ringColors[2-i]+'"></i>'+n+'</span>').join(''):'Tracks: closer <span class="near">'+[2,1,0].map(i=>'<i style="background:'+ringColors[i]+'"></i>').join('')+'</span> farther')+'</small>':'')+($('routes').checked?'<small><b class="key">Proposed coal train routes, on existing tracks</b><br>'+roads.map(v=>'<b style="color:'+v[2]+'">━━</b> '+v[1]).join('　')+'</small>':'')+($('sites').checked?'<small><b style="color:#111827">■</b> '+'Hospital'+'　'+(far?'Zoom in to see schools':'<b style="color:#1b4f9c">■</b> '+'School')+'</small>':'')
}
const groupNames=()=>mode===2?cmp():mode?['Other valid blocks','Meets criteria']:names();
function update(){
 if(!rows)return;
 selected=null;$('tip').hidden=true;
 let filter=+$('filter').value,sums=Array([5,2,4][mode]).fill(0),near=totals('city'),ranking=new Map(),total=0,nearHere=0;
 visible=sums.map(()=>[]);
 const share=byShare&&(mode||!filter||filter===3);
 for(const r of rows){
 if(mode===2?(r[6]!==3&&!hit(r,filter)):mode?(r[6]!==3||!r[12]):(filter&&r[6]!==filter))continue;
 const group=mode===2?hit(r,0)+2*hit(r,filter):mode?+test(r,filter):r.level,flag=focus<0?(mode===2?group>1:group===sums.length-1):group===focus;
 if(flag&&r[2]!==NONE&&(!share||r[6]===3))ranking.set(r[2],(ranking.get(r[2])||0)+r[4]);
 if(!inArea(r))continue;
 total+=r[4];if(r[6]===3)nearHere+=r[4];sums[group]+=r[4];if(focus<0||flag)visible[group].push(r)
 }
 const labels=groupNames(),sw=swatchSet(),ix=focus<0?sums.length-1:focus;
 if(mode===2&&focus<0){$('number').textContent=fmt(sums[2]+sums[3]);$('caption').textContent='Estimated residents flagged in this test · '+(sums[1]+sums[3]?pct(sums[3],sums[1]+sums[3])+' of the main result stays flagged':'none in the main result')}
 else{
  // Very high blocks exist only within 500 m, so their share uses the same near-rail base as the Share list.
  const nearBase=mode===1||mode===2||ix===4&&nearHere>0||filter===3,den=nearBase&&mode===0?nearHere:total;
  $('number').textContent=fmt(sums[ix]);
  $('caption').textContent='Estimated residents · '+labels[ix].toLowerCase()+' · '+(den?pct(sums[ix],den)+(nearBase?' of residents within 500 m of rail':filter?' of residents in this distance band':' of residents within 2 km of rail'):'—')
 }
 $('summary').innerHTML=labels.map((n,i)=>'<button aria-pressed="'+(i===focus)+'">'+icon(sw[i])+n+'<em>'+fmt(sums[i])+'</em></button>').join('');
 Array.from($('summary').children).forEach((btn,i)=>btn.onclick=()=>{focus=focus===i?-1:i;update();$('summary').children[i].focus()});
 legend();
 const iso=' Select a row to isolate it.';
 $('note').textContent=mode===2?testChange(tests[filter])+'. Compare with the main result of 101,522 residents statewide.'+iso:(mode?'Within 500 m · valid grid only. ':'Within the selected distance band. ')+fmt(total)+' residents total.'+iso;
 $('ranking').textContent=!pro()?'Places with the most people to check first':(share?'Highest shares · ':'Top places · ')+(mode===2&&focus<0?'Flagged in this test':labels[ix]);
 $('sharenote').textContent=share?'Share of residents within 500 m of rail. Places with at least 1,000 near-rail residents.':byShare?'Shares apply within 500 m. Showing counts for this band.':'';
 $('rank').replaceChildren();
 const list=[...ranking].map(([k,n])=>[k,n,n/near.get(k).near]).filter(v=>!share||near.get(v[0]).near>=1000).sort((a,b)=>share?b[2]-a[2]||b[1]-a[1]:b[1]-a[1]);
 for(const [name,n,part] of list.slice(0,6)){let b=document.createElement('button');b.textContent=short(name);let t=document.createElement('em');t.textContent=share?Math.round(100*part)+'% · '+fmt(n):fmt(n);b.append(t);b.onclick=()=>pick({kind:'city',id:name});$('rank').append(b)}
 c.setAttribute('aria-label','Map. '+(area?label(area):'Washington')+'. '+$('number').textContent+' '+$('caption').textContent);
 profile();save();redraw()
}
function pick(a){
 area=a;pin=null;zipPath=a&&a.kind==='zip'&&zips&&zips[a.id]?path(zips[a.id]):null;
 $('place').value=a&&a.kind==='city'?a.id:'';$('search').value=a?label(a).replace(/^ZIP /,''):'';say('');
 document.querySelector('aside').scrollTop=0;update();fit()
}
function method(i,f=0){mode=i;focus=-1;['score','pm','stress'].forEach((id,n)=>$(id).setAttribute('aria-pressed',n===i));fill(f);update()}
function fill(f){$('filter').replaceChildren(...(mode===2?tests.map(testName):mode?screens():bands()).map((s,k)=>new Option(s,k)));$('filter').value=f}

/* ---------- Search by city, ZIP code or address ---------- */
const plain=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[.,]/g,' ').replace(/\s+/g,' ').trim();
const say=(t,bad)=>{$('found').textContent=t;$('found').className=bad?'bad':''};
const loadZips=()=>zipLoad||(zipLoad=fetch('zips.json').then(r=>{if(!r.ok)throw Error('zips');return r.json()}).then(z=>{zips=z}).catch(e=>{zipLoad=null;throw e}));
const cityList=()=>[...totals('city').keys()].filter(n=>n!==NONE).sort();
// Predictive search. Nothing opens on click; matches appear only after two typed characters.
function matches(text){
 const p=plain(text).replace(/^zip /,'');if(p.length<2)return[];
 if(/^\d+$/.test(p))return zips?Object.keys(zips).filter(z=>z.startsWith(p)).slice(0,6).map(z=>[z,'ZIP code']):[];
 const score=n=>{const v=plain(short(n));return v===p?0:v.startsWith(p)?1:v.includes(' '+p)||v.includes('-'+p)?2:9};
 return[...cityList(),...Object.keys(away)].map(n=>[n,score(n)]).filter(v=>v[1]<9).sort((a,b)=>a[1]-b[1]||short(a[0]).localeCompare(short(b[0]))).slice(0,6).map(([n])=>[short(n),away[n]?'Outside study area':/ CDP$/.test(n)?'Unincorporated':''])
}
function predict(input,choose){
 const ul=document.createElement('ul');let list=[],at=0,typed='';
 ul.className='suggest';ul.id=input.id+'List';ul.setAttribute('role','listbox');ul.setAttribute('aria-label','Suggestions');ul.hidden=true;input.parentElement.append(ul);
 for(const [k,v] of [['role','combobox'],['aria-autocomplete','list'],['aria-expanded','false'],['aria-controls',ul.id]])input.setAttribute(k,v);
 const close=()=>{ul.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant')};
 const mark=()=>{[...ul.children].forEach((li,i)=>li.setAttribute('aria-selected',i===at));input.setAttribute('aria-activedescendant',ul.id+at)};
 const take=i=>{const v=list[i][0];input.value=v;list=[];close();choose(v)};
 const open=()=>{
  typed=input.value;list=matches(typed);at=0;if(!list.length)return close();
  const p=plain(typed).replace(/^zip /,'');
  ul.replaceChildren(...list.map(([name,kind],i)=>{
   const li=document.createElement('li'),k=name.toLowerCase().indexOf(p);li.id=ul.id+i;li.setAttribute('role','option');
   li.innerHTML='<span>'+(k<0?esc(name):esc(name.slice(0,k))+'<b>'+esc(name.slice(k,k+p.length))+'</b>'+esc(name.slice(k+p.length)))+'</span>'+(kind?'<small>'+kind+'</small>':'');
   li.onpointerdown=e=>e.preventDefault();li.onclick=e=>{e.preventDefault();take(i)};return li}));
  ul.style.left=input.offsetLeft+'px';ul.style.top=input.offsetTop+input.offsetHeight+3+'px';ul.style.width=Math.max(input.offsetWidth,230)+'px';
  ul.hidden=false;input.setAttribute('aria-expanded','true');mark()
 };
 input.addEventListener('input',()=>{const t=input.value;open();if(/^\d{2,5}$/.test(t.trim())&&!zips)loadZips().then(()=>{if(input.value===t&&document.activeElement===input)open()}).catch(()=>{})});
 input.addEventListener('blur',close);
 input.addEventListener('keydown',e=>{
  if(ul.hidden)return;
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){at=(at+(e.key==='ArrowDown'?1:list.length-1))%list.length;mark();e.preventDefault()}
  else if(e.key==='Enter'){take(at);e.preventDefault()}
  else if(e.key==='Escape'){close();e.preventDefault();e.stopPropagation()}
 });
 // The Search button completes a partial name with the best match.
 return()=>{const v=list.length&&input.value===typed?list[at][0]:input.value;list=[];close();return v}
}
async function resolve(q){
 // Returns an area, or an object with a message when nothing matches.
 const zip=q.trim().match(/^(?:zip\s*)?(\d{5})(?:-\d{4})?$/i);
 if(zip){await loadZips();const z=zip[1];
  if(zips[z])return{kind:'zip',id:z};
  return{error:/^(98|99[0-4])/.test(z)?('No Census ZIP area for '+z+'. It may be only for PO boxes. Try a nearby ZIP code.'):(z+' is not a Washington ZIP code.')}}
 const p=plain(q).replace(/ (wa|washington)$/,''),all=[...cityList(),...Object.keys(away)],exact=all.find(n=>plain(short(n))===p||plain(n)===p);
 if(exact)return{kind:'city',id:exact};
 const some=all.filter(n=>plain(n).startsWith(p));
 if(some.length===1)return{kind:'city',id:some[0]};
 if(/\d/.test(p)&&/[a-z]/.test(p))return{address:q};
 return{error:some.length?'Several matches: '+some.slice(0,5).map(short).join(', '):'No match. Enter a Washington city or community, a 5-digit ZIP code or a full street address.'}
}
let calls=0;
function geocode(q){
 // The Census geocoder has no CORS headers, so its documented JSONP format is used.
 return new Promise((ok,no)=>{
  const name='geo'+(++calls),s=document.createElement('script'),done=f=>v=>{clearTimeout(timer);s.remove();window[name]=()=>{};f(v)};
  const timer=setTimeout(done(no),15000);window[name]=done(ok);s.onerror=done(no);
  s.src='https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?benchmark=Public_AR_Current&format=jsonp&callback='+name+'&address='+encodeURIComponent(q);document.head.append(s)})
}
let turn=0;
async function search(q){
 if(!rows)return;
 if(!q.trim())return pick(null);
 const my=++turn;say('Searching…');
 try{
  const a=await resolve(q);if(my!==turn)return;
  if(a.error)return say(a.error,1);
  if(!a.address)return pick(a);
  const text=/\b(wa|washington)\b/i.test(q)||/\b9[89]\d{3}\b/.test(q)?q:q+', WA',found=(await geocode(text)).result.addressMatches.filter(m=>m.addressComponents.state==='WA');
  if(my!==turn)return;
  if(!found.length)return say('Address not found in Washington. Include the street number, street and city.',1);
  const m=found[0],[x,y]=xy(m.coordinates.x,m.coordinates.y),k=Math.cos(m.coordinates.y*Math.PI/180);
  pick(null);pin={x,y};$('search').value=q;
  let best=Infinity,r;for(const row of rows){const d=Math.hypot(row.x-x,row.y-y)*k;if(d<best){best=d;r=row}}
  const near=best<=500;fit();say(m.matchedAddress);
  details(near?r:null,'<p><b>'+esc(m.matchedAddress)+'</b></p><p>'+(near?((pro()?'Nearest study block, about '+fmt(best)+' m from this address:':'Closest block on this map, '+far(best)+' from this address:')):'No study block within 500 m. This address is probably more than 2 km from active rail or in an unpopulated area.')+'</p>')
 }catch(e){if(my===turn)say('Search is unavailable right now. Try a city, or try again later.',1)}
}

/* ---------- Compare two areas ---------- */
let compareTurn=0;
function openCompare(){
 const id=area?label(area).replace(/^ZIP /,''):'Tacoma';$('a1').value=id;$('a2').value=id==='Yakima'?'Tacoma':'Yakima';
 $('compare').showModal();compare()
}
async function compare(){
 const my=++compareTurn,out=$('compared');let a,b;
 try{[a,b]=await Promise.all([resolve($('a1').value||' '),resolve($('a2').value||' ')])}catch(e){out.textContent='ZIP code data could not load.';return}
 if(my!==compareTurn)return;
 const wrong=[a,b].find(v=>!v.kind);
 if(wrong){out.innerHTML='<p class="bad">'+esc(wrong.error||'Use a city or ZIP code here, not an address.')+'</p>';return}
 const s=[a,b].map(get),miss=[a,b].filter((_,i)=>!s[i]||s[i].near<.5);
 if(miss.length){out.innerHTML='<p class="bad">'+esc(miss.map(label).join(', '))+': no residents within 500 m of active rail.'+'</p>';return}
 const line=(n,f,show,max)=>{const v=s.map(f),m=max||Math.max(...v)||1;return'<tr><th scope="row">'+n+'</th>'+v.map(x=>'<td>'+show(x)+'<div class="mini" aria-hidden="true"><u style="width:'+100*x/m+'%"></u></div></td>').join('')+'</tr>'};
 const p=x=>Math.round(x)+'%',one=x=>x.toFixed(1)+'/10';
 out.innerHTML='<table><tr><td></td><th scope="col">'+esc(label(a))+'</th><th scope="col">'+esc(label(b))+'</th></tr>'+line('Residents within 500 m',t=>t.near,fmt)+line('Very high residents',t=>t.test[0],fmt)+line('Share very high',t=>100*t.test[0]/t.near,p,100)+line('Share if PM2.5 uses deciles',t=>100*t.test[8]/t.near,p,100)+line('Average PM2.5 rank',t=>t.pm/t.near,one,10)+line('Average respiratory rank',t=>t.resp/t.near,one,10)+line('Stress tests with very high residents',survive,x=>x+' of 8',8)+line('Near the Gorge and I-5 route',t=>t.road[0],fmt)+line('Near the Stampede Pass route',t=>t.road[1],fmt)+'</table>';
 const [q,r]=s,x=100*q.test[0]/q.near,y=100*r.test[0]/r.near,A=esc(label(a)),B=esc(label(b)),same=a.kind===b.kind&&a.id===b.id;
 if(!same&&fmt(q.test[0])!==fmt(r.test[0])&&Math.round(x)!==Math.round(y)){const m=q.test[0]>r.test[0]?A:B,h=x>y?A:B;out.innerHTML+='<p class="lead">'+(m===h?(m+' has both more very high residents and a higher share.'):(m+' has more very high residents, but '+h+' has a higher share.'))+'</p>'}
}

/* ---------- Download, links and views ---------- */
function csv(kind){
 const head=[kind==='zip'?'ZIP':'Place','ResidentsWithin2km','ResidentsWithin500m','VeryHighResidents','VeryHighSharePct','AvgPM25RankNearRail','AvgRespiratoryRankNearRail',...tests.slice(1).map(t=>t.test),'Within500m_GorgeI5','Within500m_StampedePass','Within500m_StevensPass'];
 const q=v=>/[",\n]/.test(v)?'"'+String(v).replace(/"/g,'""')+'"':v,f=v=>Math.round(v*10)/10;
 const body=[...totals(kind)].sort((a,b)=>b[1].test[0]-a[1].test[0]||b[1].near-a[1].near).map(([k,t])=>[k,f(t.all),f(t.near),f(t.test[0]),t.near?f(100*t.test[0]/t.near):'',t.near?f(t.pm/t.near):'',t.near?f(t.resp/t.near):'',...t.test.slice(1).map(f),...t.road.map(f)]);
 return'\ufeff'+[head,...body].map(r=>r.map(q).join(',')).join('\r\n')
}
function download(kind){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv(kind)],{type:'text/csv;charset=utf-8'}));a.download='rail-air-'+(kind==='zip'?'zip-codes':'cities')+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
// Addresses are never written to the link.
function save(){
 const p=new URLSearchParams();if(area)p.set(area.kind,area.kind==='zip'?area.id:short(area.id));if(area&&area.id===NONE)p.delete('city');
 if(mode)p.set('view',['','pm','stress'][mode]);if(+$('filter').value)p.set('option',$('filter').value);if($('routes').checked)p.set('routes','1');p.set('for',audience);if(base!=='light')p.set('map',base);
 history.replaceState(null,'',p.size?'#'+p:location.pathname+location.search)
}
async function restore(){
 const p=new URLSearchParams(location.hash.slice(1)),fresh=!location.hash;
 const who=p.get('for')==='health'||(!p.has('for')&&p.has('view'))?'health':'residents';
 const m=who==='health'?Math.max(0,['','pm','stress'].indexOf(p.get('view')||'')):0,n=[4,4,tests.length][m],f=who==='health'?+p.get('option'):0;
 if(p.get('map') in bases){base=p.get('map');$('base').value=base}credit();
 $('routes').checked=p.get('routes')==='1';
 const a=p.get('zip')||p.get('city');
 setAudience(who);method(m,Number.isInteger(f)&&f>=0&&f<n?f:0);
 if(a)await search(a);else pick(null);
 if(fresh&&!$('who').open)$('who').showModal()
}
function setAudience(v){
 audience=v;document.documentElement.dataset.view=v;
 for(const k of ['residents','health'])$('for-'+k).setAttribute('aria-pressed',k===v);
 $('place').options[0].textContent='All Washington'
}
function switchTo(v){
 if($('who').open)$('who').close();
 const keep=pin,q=$('search').value,block=selected;setAudience(v);
 if(!pro()){byShare=false;$('bycount').setAttribute('aria-pressed',true);$('byshare').setAttribute('aria-pressed',false)}
 method(pro()?mode:0);if(keep){pin=keep;$('search').value=q}if(block)details(block);
 document.querySelector('aside').scrollTop=0
}
for(const k of ['residents','health']){$('for-'+k).onclick=()=>switchTo(k);$('pick-'+k).onclick=()=>switchTo(k)}
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(location.href);$('copied').textContent=pin?'Link copied. It opens the statewide view, because addresses are not saved.':'Link copied.'}catch(e){$('copied').textContent='Copy the address from your browser bar.'}};
$('csvCity').onclick=()=>download('city');$('csvZip').onclick=()=>download('zip');
$('technical').onclick=()=>$('info').showModal();$('close').onclick=()=>$('info').close();
$('helpOpen').onclick=()=>$('help').showModal();$('closeHelp').onclick=()=>$('help').close();$('changeView').onclick=()=>{$('help').close();$('who').showModal()};
$('openCompare').onclick=openCompare;$('closeCompare').onclick=()=>$('compare').close();$('a1').onchange=$('a2').onchange=compare;$('compareForm').onsubmit=e=>{e.preventDefault();compare()};
const typedPlace=predict($('search'),v=>search(v));for(const k of ['a1','a2'])predict($(k),()=>compare());
$('searchForm').onsubmit=e=>{e.preventDefault();search(typedPlace())};$('search').onfocus=()=>loadZips().catch(()=>{});
$('score').onclick=()=>method(0);$('pm').onclick=()=>method(1);$('stress').onclick=()=>method(2);
for(const [id,v] of [['bycount',false],['byshare',true]])$(id).onclick=()=>{byShare=v;$('bycount').setAttribute('aria-pressed',!v);$('byshare').setAttribute('aria-pressed',v);update()};
$('place').onchange=e=>pick(e.target.value?{kind:'city',id:e.target.value}:null);$('filter').onchange=()=>{focus=-1;update()};$('home').onclick=()=>pick(null);
$('lines').onchange=$('rings').onchange=$('sites').onchange=()=>{legend();redraw()};
$('seeRoutes').onclick=()=>{$('routes').checked=true;legend();pick(null);if(innerWidth<=800)$('map').scrollIntoView()};
$('routes').onchange=()=>{legend();save();redraw();if(!pro())profile()};
$('safe').onchange=()=>{safe=$('safe').checked;update()};
$('base').onchange=()=>{base=$('base').value;credit();save();redraw()};
function zoom(f){if(view)view.scale*=f;else{res=Math.max(1,Math.min(10000,res*f));redraw()}}
document.querySelectorAll('[data-spot]').forEach(b=>b.onclick=()=>spot(+b.dataset.spot));
$('plus').onclick=()=>zoom(.5);$('minus').onclick=()=>zoom(2);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('tip').hidden&&!document.querySelector('dialog[open]'))closeTip()});
$('map').addEventListener('keydown',e=>{
 if(view||e.target!==$('map'))return;const d=80*res,k={ArrowLeft:[-d,0],ArrowRight:[d,0],ArrowUp:[0,d],ArrowDown:[0,-d]}[e.key];
 if(k){center=[center[0]+k[0],center[1]+k[1]];redraw()}else if(e.key==='+'||e.key==='=')zoom(.5);else if(e.key==='-')zoom(2);else return;e.preventDefault()});
new ResizeObserver(redraw).observe(c);
async function start(){
 if(innerWidth<=800)$('layers').open=false;
 const data=await Promise.all(['blocks','state','rail','2000','1000','500','routes','sites','tests','away'].map(async n=>{let r=await fetch(n+'.json');if(!r.ok)throw Error(n);return r.json()}));
 rows=data[0];for(let r of rows){[r.x,r.y]=xy(r[0],r[1]);r.level=Math.ceil(r[9]/6)-1}
 state=path(data[1].flat());rail=path(data[2]);rings=data.slice(3,6).map(v=>path(v.flat()));
 routes=roads.map(v=>path(data[6][v[0]]));sites=data[7];for(const s of sites)[s.x,s.y]=xy(s[0],s[1]);tests=data[8];away=data[9];
 const cdp=n=>/ CDP$/.test(n),far=Object.keys(away);
 for(const [title,list] of [['Cities and towns',cityList().filter(n=>!cdp(n))],['Unincorporated communities',[...cityList().filter(cdp),NONE]],['Cities outside the study area',far.filter(n=>!cdp(n))],['Unincorporated, outside the study area',far.filter(cdp)]]){
  const g=document.createElement('optgroup');g.label=title;g.append(...list.map(n=>new Option(short(n),n)));$('place').append(g)}
 $('testRules').innerHTML=tests.map(t=>'<tr><td>'+t.test+'</td><td>'+t.change+'</td><td>'+fmt(t.residents)+'</td></tr>').join('');
 await restore();$('status').hidden=true;loadZips().catch(()=>{});
 window.addEventListener('hashchange',restore);
 try{
 if(!window.$arcgis)await new Promise((ok,no)=>{let i=setInterval(()=>{if(window.$arcgis){clearInterval(i);ok()}},100);setTimeout(()=>{clearInterval(i);no()},16000)});
 const [ArcMap,MapView,Ext,reactive]=await $arcgis.import(['@arcgis/core/Map.js','@arcgis/core/views/MapView.js','@arcgis/core/geometry/Extent.js','@arcgis/core/core/reactiveUtils.js']);
 Extent=Ext;
 const v=new MapView({container:'view',map:new ArcMap(),center:[-120.9,47.3],scale:4600000,spatialReference:{wkid:3857},constraints:{rotationEnabled:false,snapToZoom:false,minScale:18000000,maxScale:3500},ui:{components:[]},background:{color:'#e1ecef'}});
 await v.when();const at=[...center],r0=res;view=v;$('map').removeAttribute('tabindex');reactive.watch(()=>[v.center.x,v.center.y,v.resolution,v.width,v.height],redraw);v.on('click',e=>inspect(e.x,e.y));
 const w=c.clientWidth*r0/2,h=c.clientHeight*r0/2;v.goTo(new Ext({xmin:at[0]-w,xmax:at[0]+w,ymin:at[1]-h,ymax:at[1]+h,spatialReference:{wkid:3857}}),{animate:false}).catch(()=>{})
 }catch(err){console.warn('ArcGIS MapView unavailable. Using the built-in map controls.',err)}
}
let drag;
$('map').addEventListener('pointerdown',e=>{if(view||e.target.closest('button,label,select,summary,#tip,#layers'))return;drag=[e.clientX,e.clientY,...center]});
$('map').addEventListener('pointermove',e=>{if(!drag||view)return;center=[drag[2]+(drag[0]-e.clientX)*res,drag[3]+(e.clientY-drag[1])*res];redraw()});
$('map').addEventListener('wheel',e=>{if(view||e.target.closest('#layers,#tip'))return;e.preventDefault();zoom(e.deltaY>0?1.25:.8)},{passive:false});
window.addEventListener('pointerup',e=>{if(drag&&!view&&Math.hypot(e.clientX-drag[0],e.clientY-drag[1])<5){let a=c.getBoundingClientRect();inspect(e.clientX-a.left,e.clientY-a.top)}drag=null});
start().catch(e=>{$('status').hidden=false;$('status').textContent='Data unavailable. Open the hosted site or reload.';console.error(e)});
