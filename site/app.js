(async()=>{
const J=u=>fetch(u).then(r=>r.json());
const [geo,anl,maal,rtal,plac,tekst,ver]=await Promise.all(['regioner.geojson','anlaeg.json','maalinger.json','regionstal.json','anlaegsplacering.json','tekster.json','version.json'].map(f=>J('data/'+f)));
const T=k=>(tekst.find(t=>t.noegle===k)||{}).tekst||'';
const FARVER=['#F4E9EA','#EDCFD4','#C73028','#A5000C','#5E0F13'], NUL='#E4E4E4';
const fmt=n=>n.toLocaleString('da-DK',{maximumFractionDigits:2});
const stoffer=[...new Set(maal.map(m=>m.stof))].sort((a,b)=>a.localeCompare(b,'da'));
const sel=document.getElementById('stof'); stoffer.forEach(s=>sel.add(new Option(s,s))); sel.value='Kokain';
document.getElementById('udkast').textContent=T('UDKAST');
document.getElementById('fortolkning').textContent=T('fortolkning');
document.getElementById('forklaring').textContent=T('spildevand_forklaring')+' '+T('grupperinger_forklaring');
const regNavn={};geo.features.forEach(f=>regNavn[f.properties.region_id]=f.properties.navn);
const anlById={};anl.forEach(a=>anlById[a.anlaeg_id]=a);
const val=(id,s)=>(maal.find(m=>m.anlaeg_id===id&&m.stof===s)||{}).vaerdi;
const map=L.map('map',{zoomControl:true,attributionControl:false}).setView([56,10.5],7);
map.createPane('hm').style.zIndex=350;map.createPane('sw').style.zIndex=450;
let hm=L.geoJSON(geo,{pane:'hm',style:f=>({fillColor:f.properties.trin?FARVER[f.properties.trin-1]:NUL,fillOpacity:.9,color:'#666',weight:1}),
 onEachFeature:(f,l)=>l.on('click',()=>regionInfo(f.properties.region_id))}).addTo(map);
map.fitBounds(hm.getBounds());
let sw=L.layerGroup().addTo(map);
function rad(v,max){return 4+10*Math.sqrt(v/max)}
function tegn(){sw.clearLayers();const s=sel.value;const vals=anl.map(a=>val(a.anlaeg_id,s));const max=Math.max(...vals);
 anl.forEach((a,i)=>{const c=L.circleMarker([a.visning_lat,a.visning_lon],{pane:'sw',radius:rad(vals[i],max),color:'#fff',weight:2,fillColor:'#1D1D1D',fillOpacity:.85});
  c.on('click',()=>anlaegInfo(a.anlaeg_id));c.bindTooltip(a.navn);sw.addLayer(c)});}
function anlaegInfo(id){const a=anlById[id],s=sel.value,p=plac.find(x=>x.anlaeg_id===id&&x.stof===s);
 info(`<h3>${a.navn}</h3><p>${a.by}, Region ${regNavn[a.region_id]}</p>
 <p>${s}: <strong>${fmt(val(id,s))}</strong> mg/1.000 pers./døgn</p>
 <p>Placering i regionen: nr. ${p.rang} af ${p.antal_i_region} anlæg (1 = højest)</p>
 <p>Tre stoffer, hvor anlægget ligger højest i forhold til regionens øvrige anlæg: ${p.top3_stoffer.join(', ')}</p>`)}
function regionInfo(rid){const s=sel.value,r=rtal.find(x=>x.region_id===rid&&x.stof===s),f=geo.features.find(x=>x.properties.region_id===rid).properties;
 const rows=anl.filter(a=>a.region_id===rid).sort((a,b)=>val(b.anlaeg_id,s)-val(a.anlaeg_id,s)).map(a=>`<tr><td>${a.navn}</td><td>${fmt(val(a.anlaeg_id,s))}</td></tr>`).join('');
 info(`<h3>Region ${f.navn}</h3><p>Antal grupperinger: <strong>${f.antal_grupperinger}</strong></p>
 <p>${s}, mg/1.000 pers./døgn: laveste ${fmt(r.min)} (${anlById[r.min_anlaeg_id].navn}), median ${fmt(r.median)}, højeste ${fmt(r.max)} (${anlById[r.max_anlaeg_id].navn})</p>
 <table><tr><th>Anlæg</th><th>${s}</th></tr>${rows}</table>`)}
function info(h){document.getElementById('info').innerHTML=h+`<p class="fast">${T('fortolkning')}</p>`}
const iv=geo.intervaller;document.getElementById('skala').innerHTML=`<li><i style="background:${NUL}"></i>0</li>`+iv.map((x,i)=>`<li><i style="background:${FARVER[i]}"></i>${x[0]}–${x[1]}</li>`).join('');
function tabel(){const s=sel.value;let h='<table><caption>Regioner</caption><tr><th>Region</th><th>Antal grupperinger</th></tr>'+geo.features.map(f=>`<tr><td>${f.properties.navn}</td><td>${f.properties.antal_grupperinger}</td></tr>`).join('')+'</table>';
 h+=`<table><caption>Renseanlæg: ${s}, mg/1.000 pers./døgn</caption><tr><th>Anlæg</th><th>By</th><th>Region</th><th>Værdi</th></tr>`+anl.map(a=>`<tr><td>${a.navn}</td><td>${a.by}</td><td>${regNavn[a.region_id]}</td><td>${fmt(val(a.anlaeg_id,s))}</td></tr>`).join('')+'</table>';
 document.getElementById('tab').innerHTML=h}
sel.onchange=()=>{tegn();tabel()};
const tog=(id,layer,on)=>{const b=document.getElementById(id);b.onclick=()=>{const v=b.getAttribute('aria-pressed')==='true';b.setAttribute('aria-pressed',!v);v?map.removeLayer(layer()):map.addLayer(layer());}};
tog('lag-sw',()=>sw);tog('lag-hm',()=>hm);
tegn();tabel();
document.getElementById('bund').innerHTML=`<p>Kilder: Christian Lindholst, Charlotte Uggerhøj Andersen og Lambert Kristiansen Sørensen, <em>National kortlægning af rusmidler i spildevand fra danske byer</em> (Institut for Retsmedicin, Aarhus Universitet, 2025); Christian Lindholst m.fl., samme titel (2026). Grupperinger: Kriminologisk Observatoriums kodning af nyhedsdækning.</p><p>Datadato: ${ver.datadato}. Version: ${ver.kodningsversion}.</p>`;
})();
