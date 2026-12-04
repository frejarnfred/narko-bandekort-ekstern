(async()=>{
const $=id=>document.getElementById(id);
const VER=(document.querySelector('meta[name=version]')||{}).content||'';
const BASE=window.NB_DATA||'data/';
const J=u=>fetch(u+'?v='+VER).then(r=>r.json());
const [geo,anl,maal,rtal,plac,tekst,ver]=await Promise.all(['regioner.geojson','anlaeg.json','maalinger.json','regionstal.json','anlaegsplacering.json','tekster.json','version.json'].map(f=>J(BASE+f)));
const T=k=>(tekst.find(t=>t.noegle===k)||{}).tekst||'';

// Dæmpet, sekventiel skala i KU's røde tema (lys til mellem), så kortet ikke bliver for kontrastfyldt
const FARVER=['#F6EEEF','#EEDCDF','#E4C7CB','#D8AFB5','#C9959D'], NUL='#F1F1F1';
const fmt=n=>n==null?'–':n.toLocaleString('da-DK',{minimumFractionDigits:2,maximumFractionDigits:2});
const ENHED='mg pr. 1.000 personer pr. døgn';

const stoffer=[...new Set(maal.map(m=>m.stof))].sort((a,b)=>a.localeCompare(b,'da'));
const sel=$('stof'); stoffer.forEach(s=>sel.add(new Option(s,s)));
const q=new URLSearchParams(location.search);
sel.value=stoffer.includes(q.get('stof'))?q.get('stof'):(stoffer.includes('Kokain')?'Kokain':stoffer[0]);

const regNavn={};geo.features.forEach(f=>regNavn[f.properties.region_id]=f.properties.navn);
const anlById={};anl.forEach(a=>anlById[a.anlaeg_id]=a);
const V={};maal.forEach(m=>V[m.anlaeg_id+'|'+m.stof]=m.vaerdi);
const val=(id,s)=>V[id+'|'+s];
let valgt=null; // {type:'anlaeg'|'region', id}

// Kort. Scroll-zoom er slået fra, indtil man klikker i kortet, så siden kan rulles forbi i en iframe.
const map=L.map('map',{attributionControl:false,zoomControl:false,scrollWheelZoom:false,zoomSnap:.25});
L.control.zoom({position:'bottomright'}).addTo(map);
map.on('click',()=>map.scrollWheelZoom.enable());
map.getContainer().addEventListener('mouseleave',()=>map.scrollWheelZoom.disable());
map.createPane('hm').style.zIndex=350;map.createPane('sw').style.zIndex=450;

const hmStil=f=>{const v=valgt&&valgt.type==='region'&&valgt.id===f.properties.region_id;
 return{fillColor:f.properties.trin?FARVER[f.properties.trin-1]:NUL,fillOpacity:1,color:v?'#901A1E':'#fff',weight:v?2.5:1.5}};
const regLag={};
const hm=L.geoJSON(geo,{pane:'hm',style:hmStil,onEachFeature:(f,l)=>{regLag[f.properties.region_id]=l;
 l.bindTooltip(`Region ${f.properties.navn}: ${f.properties.antal_grupperinger} grupperinger`,{sticky:true});
 l.on('click',e=>{L.DomEvent.stopPropagation(e);vaelg('region',f.properties.region_id)});
 l.on('mouseover',()=>l.setStyle({weight:2.5,color:'#901A1E'}));
 l.on('mouseout',()=>hm.resetStyle(l));}}).addTo(map);
const mobil=()=>window.innerWidth<=760;
const aaben=()=>$('skuffe').classList.contains('aaben');
const pad=()=>{const vt=document.querySelector('.vaerktoej');const t=(vt?vt.offsetTop+vt.offsetHeight:60)+12;if(!aaben())return{paddingTopLeft:[16,t],paddingBottomRight:[16,16]};
 return mobil()?{paddingTopLeft:[16,t],paddingBottomRight:[16,$('skuffe').offsetHeight+16]}:{paddingTopLeft:[16,t],paddingBottomRight:[$('skuffe').offsetWidth+24,16]}};
const zoomTil=b=>map.flyToBounds(b,Object.assign({duration:.5,maxZoom:10},pad()));
// Zoomgrænse for en region uden fjerntliggende øer (Bornholm), så hovedområdet fylder skærmen
const regGraense=rid=>{const f=geo.features.find(x=>x.properties.region_id===rid);const g=f.geometry;
 const dele=g.type==='Polygon'?[g.coordinates]:g.coordinates;const b=L.latLngBounds([]);
 dele.forEach(d=>{const r=d[0];const cx=r.reduce((s,p)=>s+p[0],0)/r.length;if(cx<14.5)r.forEach(p=>b.extend([p[1],p[0]]))});
 return b.isValid()?b:regLag[rid].getBounds()};
const tilpas=(flyv)=>{const b=hm.getBounds();flyv?zoomTil(b):map.fitBounds(b,pad())};
tilpas(); let rt;new ResizeObserver(()=>{map.invalidateSize();clearTimeout(rt);rt=setTimeout(()=>{if(!valgt)tilpas();tegn()},150)}).observe($('map'));

const sw=L.layerGroup().addTo(map);
let skala={min:0,max:1};
const smal=()=>$('map').clientWidth<520;
// Radius følger værdien lineært fra laveste til højeste anlæg for det valgte stof, så forskellene træder tydeligt frem
const rad=v=>{const lo=smal()?3:4,hi=smal()?15:24,sp=skala.max-skala.min;return sp>0?lo+(hi-lo)*(v-skala.min)/sp:(lo+hi)/2};
function tegn(){
 sw.clearLayers();const s=sel.value;const vals=anl.map(a=>val(a.anlaeg_id,s)).filter(v=>v!=null);
 skala={min:Math.min(...vals),max:Math.max(...vals)};
 let top=null;
 anl.forEach(a=>{const v=val(a.anlaeg_id,s);if(v==null)return;
  const er=valgt&&valgt.type==='anlaeg'&&valgt.id===a.anlaeg_id;
  const c=L.circleMarker([a.visning_lat,a.visning_lon],{pane:'sw',radius:rad(v),color:'#fff',weight:er?3:1.5,fillColor:er?'#901A1E':'#1D1D1D',fillOpacity:er?1:.75});
  c.bindTooltip(`${a.navn}<br><b>${fmt(v)}</b> mg`,{direction:'top'});
  c.on('click',e=>{L.DomEvent.stopPropagation(e);vaelg('anlaeg',a.anlaeg_id)});sw.addLayer(c);if(er)top=c});
 if(top)top.bringToFront();
 legende();
}

function legende(){
 const iv=geo.intervaller;
 $('legende').innerHTML=
 `<div ${$('lag-hm').checked?'':'hidden'}><h4>Antal grupperinger pr. region</h4><div class="trin">
  <div><i style="background:${NUL};outline:1px solid #E3E3E3"></i><small>0</small></div>`+
  iv.map((x,i)=>`<div><i style="background:${FARVER[i]}"></i><small>${x[0]}–${x[1]}</small></div>`).join('')+`</div></div>
 <div ${$('lag-sw').checked?'':'hidden'}><h4 style="margin-top:10px">${sel.value} i spildevand</h4>
  <div class="sw">${[skala.min,(skala.min+skala.max)/2,skala.max].map((v,i)=>`<i style="width:${2*rad(v)}px;height:${2*rad(v)}px;${i?'margin-left:8px':''}"></i>${fmt(v)}`).join('')}</div>
  <small class="forkl" style="color:#666;display:block">Størrelsen går fra laveste til højeste anlæg</small>
  <small style="color:#666">${ENHED}</small></div>`;
}

function vaelg(type,id){
 valgt=id==null?null:{type,id};hm.setStyle(hmStil);tegn();visInfo();
 markerKnapper();const sk=$('skuffe');sk.classList.toggle('aaben',!!valgt);document.querySelector('.app').classList.toggle('valgt',!!valgt);sk.setAttribute('aria-hidden',!valgt);
 if(valgt)$('hint').classList.add('skjult');
 const rid=!valgt?null:valgt.type==='region'?valgt.id:anlById[valgt.id].region_id;
 requestAnimationFrame(()=>rid?zoomTil(regGraense(rid)):tilpas(true));
}
$('skuffe-luk').onclick=()=>vaelg(null,null);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&valgt)vaelg(null,null)});

// Spredningsakse med numre over prikkerne; tætte numre lægges i flere rækker, så de ikke overlapper
function spred(liste,r,s,valgtId){
 const span=(r.max-r.min)||1,pos=v=>(v-r.min)/span*100;
 const rk=[];const lab=liste.map((a,i)=>{const x=pos(val(a.anlaeg_id,s));let k=0;while(rk[k]!=null&&Math.abs(rk[k]-x)<7)k++;rk[k]=x;return{a,i,x,k}});
 const rows=Math.max(1,rk.length),v=o=>o.a.anlaeg_id===valgtId?' valgt':'';
 return `<div class="spred" aria-hidden="true" style="height:${30+rows*16}px"><div class="akse" style="top:${14+rows*16}px"></div>
 <div class="med" style="left:${pos(r.median)}%;top:${6+rows*16}px" title="Median ${fmt(r.median)}"></div>
 ${lab.map(o=>`<div class="nr${v(o)}" style="left:${o.x}%;top:${(rows-1-o.k)*16}px" data-anlaeg="${o.a.anlaeg_id}">${o.i+1}</div>`).join('')}
 ${lab.map(o=>`<div class="p${v(o)}" style="left:${o.x}%;top:${9+rows*16}px" title="${o.i+1}. ${o.a.navn}: ${fmt(val(o.a.anlaeg_id,s))}" data-anlaeg="${o.a.anlaeg_id}"></div>`).join('')}</div>`;
}
function visInfo(){
 const s=sel.value,box=$('info');
 if(!valgt){box.innerHTML='';return}
 if(valgt.type==='anlaeg'){
  const a=anlById[valgt.id],p=plac.find(x=>x.anlaeg_id===a.anlaeg_id&&x.stof===s)||{};
  box.innerHTML=`<h3>${a.navn}</h3><div class="under">${a.by} · Region ${regNavn[a.region_id]}</div>
  <div class="tal">${fmt(val(a.anlaeg_id,s))}</div><div class="enhed">${s}, ${ENHED} (median)</div>
  <dl><dt>Placering i regionen</dt><dd>nr. ${p.rang??'–'} af ${p.antal_i_region??'–'}</dd>
  ${(()=>{const v=val(a.anlaeg_id,s);const alle=anl.map(x=>val(x.anlaeg_id,s)).filter(x=>x!=null);return v==null?'':`<dt>Placering i landet</dt><dd>nr. ${alle.filter(x=>x>v).length+1} af ${alle.length}</dd>`})()}
  </dl>
  ${(()=>{const r=rtal.find(x=>x.region_id===a.region_id&&x.stof===s);if(!r)return'';const liste=anl.filter(x=>x.region_id===a.region_id&&val(x.anlaeg_id,s)!=null).sort((x,y)=>val(y.anlaeg_id,s)-val(x.anlaeg_id,s));
   return `<div class="felt-titel" style="margin-top:14px">Spredning i Region ${regNavn[a.region_id]}: ${s}</div>${spred(liste,r,s,a.anlaeg_id)}
   <div class="spred-akse"><span style="left:0">${fmt(r.min)}</span><span style="right:0">${fmt(r.max)}</span></div><div class="enhed">Lodret streg = median (${fmt(r.median)}). Rød = dette anlæg.</div>`})()}
  <div class="felt-titel" style="margin-top:14px">Top 3 stoffer målt i anlægget</div>
  <ul class="liste top3">${maal.filter(m=>m.anlaeg_id===a.anlaeg_id&&m.vaerdi!=null).sort((x,y)=>y.vaerdi-x.vaerdi).slice(0,3).map((m,i)=>`<li data-stof="${m.stof}"><span><b class="nrl">${i+1}</b>${m.stof}</span><strong>${fmt(m.vaerdi)}</strong></li>`).join('')}</ul>
  <div class="enhed">${ENHED}</div>
  <p class="fodnote">Placering 1 = højeste værdi i regionen eller landet for det valgte stof. Top 3 er de tre stoffer med den højeste målte mængde i netop dette anlæg. Klik på et stof for at vise det på kortet.</p>
  <button class="rydt" data-region="${a.region_id}">Se Region ${regNavn[a.region_id]}</button>`;
 } else {
  const rid=valgt.id,f=geo.features.find(x=>x.properties.region_id===rid).properties,r=rtal.find(x=>x.region_id===rid&&x.stof===s);
  const liste=anl.filter(a=>a.region_id===rid&&val(a.anlaeg_id,s)!=null).sort((a,b)=>val(b.anlaeg_id,s)-val(a.anlaeg_id,s));
  const span=r?(r.max-r.min)||1:1,pos=v=>r?((v-r.min)/span*100):50;
  box.innerHTML=`<h3>Region ${f.navn}</h3><div class="under">${liste.length} renseanlæg med målinger</div>
  <div class="noegletal"><div><b>${f.antal_grupperinger}</b><small>grupperinger omtalt i regionen</small></div>
  <div><b>${r?fmt(r.median):'–'}</b><small>${s}, median af anlæggene (mg)</small></div></div>
  ${r?`<div class="felt-titel" style="margin-top:6px">Spredning: ${s}</div>
  ${spred(liste,r,s,null)}
  <div class="spred-akse"><span style="left:0">${fmt(r.min)}</span><span style="right:0">${fmt(r.max)}</span></div>
  <div class="enhed" style="margin-top:2px">Lodret streg = median (${fmt(r.median)})</div>
  <div class="enhed">${ENHED}</div>`:''}
  <ul class="liste">${liste.map((a,i)=>`<li data-anlaeg="${a.anlaeg_id}"><span><b class="nrl">${i+1}</b>${a.navn}</span><strong>${fmt(val(a.anlaeg_id,s))}</strong></li>`).join('')}</ul>
  <p class="fodnote">Antallet af grupperinger og spildevandsmålingerne er indsamlet uafhængigt af hinanden og kan ikke sammenholdes.</p>
  `;
 }
 if(window.NB_udvid)window.NB_udvid(valgt.type,valgt.id,box,s);
}
$('info').addEventListener('click',e=>{const st=e.target.closest('[data-stof]');if(st){sel.value=st.dataset.stof;sel.onchange();return}const t=e.target.closest('[data-anlaeg],[data-region],[data-ryd]');if(!t)return;
 if(t.dataset.anlaeg)vaelg('anlaeg',t.dataset.anlaeg);else if(t.dataset.region)vaelg('region',+t.dataset.region);else vaelg(null,null);});
map.on('click',()=>{if(valgt)vaelg(null,null)});

function tabel(){const s=sel.value;
 $('tabel-vis').innerHTML='<table><caption>Regioner</caption><thead><tr><th>Region</th><th>Antal grupperinger</th></tr></thead><tbody>'+
 geo.features.map(f=>`<tr><td>${f.properties.navn}</td><td class="n">${f.properties.antal_grupperinger}</td></tr>`).join('')+'</tbody></table>'+
 `<table><caption>Renseanlæg: ${s} (${ENHED})</caption><thead><tr><th>Anlæg</th><th>By</th><th>Region</th><th>Værdi</th></tr></thead><tbody>`+
 anl.filter(a=>val(a.anlaeg_id,s)!=null).sort((a,b)=>val(b.anlaeg_id,s)-val(a.anlaeg_id,s)).map(a=>`<tr><td>${a.navn}</td><td>${a.by}</td><td>${regNavn[a.region_id]}</td><td class="n">${fmt(val(a.anlaeg_id,s))}</td></tr>`).join('')+'</tbody></table>';}

const rk=$('regioner');
[...geo.features].sort((a,b)=>a.properties.navn.localeCompare(b.properties.navn,'da')).forEach(f=>{const b=document.createElement('button');b.type='button';b.textContent=f.properties.navn;b.dataset.rid=f.properties.region_id;b.onclick=()=>vaelg('region',f.properties.region_id);rk.appendChild(b)});
const markerKnapper=()=>rk.querySelectorAll('button').forEach(b=>{const rid=valgt?(valgt.type==='region'?valgt.id:anlById[valgt.id].region_id):null;b.setAttribute('aria-pressed',+b.dataset.rid===rid)});
sel.onchange=()=>{q.set('stof',sel.value);history.replaceState(null,'','?'+q);tegn();tabel();visInfo();};
$('lag-sw').onchange=e=>{e.target.checked?map.addLayer(sw):map.removeLayer(sw);legende()};
$('lag-hm').onchange=e=>{e.target.checked?map.addLayer(hm):map.removeLayer(hm);legende()};

// Faner
const faner=[...document.querySelectorAll('[role=tab]')].map(b=>[b.id,b.getAttribute('aria-controls')]);
faner.forEach(([b,p])=>$(b).onclick=()=>{faner.forEach(([b2,p2])=>{$(b2).setAttribute('aria-selected',b2===b);$(p2).hidden=b2!==b});if(b==='fane-kort')map.invalidateSize();});

// Om data
$('om-tekst').innerHTML=`<section class="om-lag"><h3>Spildevandsdata</h3>
 <p>${T('spildevand_forklaring')}</p>
 <p class="note"><b>Note:</b> Figuren viser medianværdierne for stofmængder målt på hhv. hverdage (n = 5), weekender (n = 2) og hele ugen (n = 7). Værdierne i tabellen er angivet som mg stof pr. 1.000 personer pr. døgn. For nogle stoffer er målingen foretaget på en metabolit og ikke på selve stoffet.</p>
 <p class="kilde"><b>Kilde:</b> Institut for Retsmedicin – Retskemisk, Aarhus Universitet.</p>
 <p class="kilde"><b>Kilde:</b> Lindholst, C., Andersen, C.U., Pedersen, A.R. og Sørensen, L.K. 2026. <em>National kortlægning af rusmidler i spildevand fra danske byer.</em> Aarhus Universitet, Institut for Retsmedicin.</p>
 <p class="kilde"><b>Kilde:</b> Lindholst, C., Andersen, C.U. og Sørensen, L.K. 2025. <em>National kortlægning af rusmidler i spildevand fra danske byer.</em> Aarhus Universitet, Institut for Retsmedicin.</p></section>
 <section class="om-lag"><h3>Kortlægning af rocker- og bandegrupperinger</h3>
 <p>${T('grupperinger_forklaring')}</p>
 <p class="note"><b>Note:</b> Kortlægningen bygger på en kvalitativ gennemgang af danske nyhedsartikler fundet i Retriever via Københavns Universitet. Søgningen omfatter artikler fra 1. januar 2024 til 15. september 2026, hvor ordet “bande” indgår, i danske medier under kategorien “kriminalitet og retfærdighed”. Perioden følger Aarhus Universitets spildevandsmålinger, som begynder i 2024. Af 3.590 artikler beskriver 307 banderelaterede hændelser i Danmark. Udvælgelsen bygger på den beskrevne hændelse, så flere mediers dækning af samme hændelse kun indgår én gang.</p>
 <p class="note">Kun anerkendte danske rocker- og bandegrupperinger samt personer med formodet tilhørsforhold er medtaget. Kriminelle familier, uorganiserede kriminelle grupper og udenlandske grupperinger er udeladt med én undtagelse. Grupperinger, der har skiftet navn, er registreret under deres nuværende navn. For hver hændelse er sted, gruppering og publiceringsdato registreret. Hændelserne omfatter bl.a. tilstedeværelse, konflikter, sammenstød, retsforfølgelse og drab.</p>
 <p class="note">En grupperings tilstedeværelse er ikke det samme som stofbrug eller distribution, og kortet kan ikke vise, at bandeaktivitet forårsager et højere stofbrug, eller at stofferne distribueres af grupperingerne.</p>
 <p class="kilde"><b>Kilde:</b> Det Kriminologiske Observatorium, Københavns Universitet. Kodning af nyhedsdækning i Retriever 2024–2026.</p></section>
 <section class="om-lag"><h3>Læsning af kortet</h3>
 <p>${T('fortolkning')}</p>
 <p>Bornholm er ikke vist på kortet, da der hverken er spildevandsmålinger eller omtalte grupperinger derfra. Øen indgår fortsat i Region Hovedstaden.</p></section>
 <p class="fodnote">Datadato: ${ver.datadato}. Version: ${ver.kodningsversion}.</p>`;
$('om-knap').onclick=()=>$('om').showModal();

tegn();tabel();visInfo();
window.NB={vaelg,sel,geo,anl,maal,rtal,regNavn,fmt,ENHED,val,T,ver,map};
if(window.NB_klar)window.NB_klar();
})();
