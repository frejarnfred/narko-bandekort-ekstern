// Intern udgave: tilføjer grupperinger, narkorelevans, profiler og kildeliste oven på den fælles app (../app.js)
(()=>{
const VER=(document.querySelector('meta[name=version]')||{}).content||'';
const D=fetch('data/intern.json?v='+VER).then(r=>r.json());
const esc=t=>String(t??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const pct=n=>n.toLocaleString('da-DK',{maximumFractionDigits:1})+' %';
const FORT='Kildeomtaler og spildevandsmålinger er indsamlet uafhængigt af hinanden og kan ikke sammenholdes. Omtale afhænger af politiets efterforskning, retssager, visitationszoner og lokale mediers prioriteringer.';
let d=null,G={};
const $=id=>document.getElementById(id);

// --- Region- og anlægspanel (F2.2, F2.3)
window.NB_udvid=async(type,id,box,stof)=>{
 d=d||await D;
 const reg=type==='region'?NB.regNavn[id]:NB.regNavn[NB.anl.find(a=>a.anlaeg_id===id).region_id];
 const navne=d.region_grupper[reg]||[];
 const omt=n=>d.kilder.filter(k=>k.grupper.includes(n)&&k.regioner.includes(reg)).length;
 const liste=navne.map(n=>({n,o:omt(n),g:G[n]})).sort((a,b)=>b.o-a.o);
 const html=`<div class="intern-blok"><div class="felt-titel">Grupperinger omtalt i Region ${esc(reg)} (${liste.length})</div>
  <ul class="liste grp">${liste.map(x=>`<li data-grp="${esc(x.n)}" class="${x.g&&x.g.datastyrke==='Lav'?'lav':''}"><span>${esc(x.n)}</span><span class="tal-s">${x.o} omtaler her · <b class="nr-pct">${x.g?pct(x.g.narkorelevans):'–'}</b> narkorel.</span></li>`).join('')}</ul>
  <div id="grp-boks"></div>
  <p class="fodnote">Narkorel. = narkorelevans nationalt (narkorelaterede kilder ÷ alle kilder for grupperingen). Lav datastyrke (under 5 kilder nationalt) er nedtonet. ${FORT}</p></div>`;
 box.insertAdjacentHTML('beforeend',html);
 box.querySelectorAll('[data-grp]').forEach(li=>li.onclick=e=>{e.stopPropagation();boks(li.dataset.grp,reg,box)});
};
function boks(n,reg,box){
 const g=G[n];if(!g)return;
 box.querySelectorAll('[data-grp]').forEach(li=>li.classList.toggle('valgt',li.dataset.grp===n));
 box.querySelector('#grp-boks').innerHTML=`<div class="grp-boks"><h4>${esc(n)}</h4>
  <dl><dt>Omtaler (nationalt)</dt><dd>${g.omtaler}</dd><dt>Narkorelaterede</dt><dd>${g.narko}</dd>
  <dt>Narkorelevans (nationalt)</dt><dd>${pct(g.narkorelevans)}</dd><dt>Datastyrke</dt><dd>${g.datastyrke}</dd>
  <dt>Top 3 stoffer i regionen</dt><dd>${(d.region_top3[reg]||[]).join(', ')}</dd></dl>
  ${(()=>{const l=d.relationer.filter(r=>r.a===n||r.b===n);const k=l.filter(r=>r.type==='konflikt').map(r=>r.a===n?r.b:r.a),a=l.filter(r=>r.type!=='konflikt').map(r=>r.a===n?r.b:r.a);
   return l.length?`<dl>${k.length?`<dt>I konflikt med</dt><dd>${k.map(esc).join(', ')}</dd>`:''}${a.length?`<dt>Allierede/støtte</dt><dd>${a.map(esc).join(', ')}</dd>`:''}</dl>`:''})()}
  <button class="rydt" data-profil="${esc(n)}">Åbn profil</button> · <button class="rydt" data-kilder="${esc(n)}" data-reg="${esc(reg)}">Kilder i regionen</button></div>`;
 box.querySelector('[data-profil]').onclick=e=>{e.stopPropagation();profil(n)};
 box.querySelector('[data-kilder]').onclick=e=>{e.stopPropagation();visKilder({grp:n,reg})};
}

// --- Faneskift
function fane(id){document.getElementById(id).click()}

// --- Lag 3: hierarki (F3.1–F3.3) og lag 4: profil (F4)
function hierarki(){
 const hoej=d.grupper.filter(g=>g.datastyrke!=='Lav'),lav=d.grupper.filter(g=>g.datastyrke==='Lav');
 const rk=g=>`<tr data-profil="${esc(g.navn)}" class="${g.datastyrke==='Lav'?'lav':''}"><td>${esc(g.navn)}</td><td class="n">${g.omtaler}</td><td class="n">${g.narko}</td><td class="n">${pct(g.narkorelevans)}</td><td>${g.datastyrke}</td><td>${Object.keys(g.regioner).join(', ')}</td></tr>`;
 $('grp-vis').innerHTML=`<div class="side-indhold"><div id="profil"></div><h2>Grupperinger</h2>
 <p class="fodnote">Sorteret efter antal omtaler. Narkorelevans = narkorelaterede kilder ÷ alle kilder for grupperingen, nationalt. Klik på en gruppering for at åbne profilen.</p>
 <table class="tbl"><thead><tr><th>Gruppering</th><th>Omtaler</th><th>Narkorel.</th><th>Narkorelevans</th><th>Datastyrke</th><th>Regioner</th></tr></thead>
 <tbody>${hoej.map(rk).join('')}</tbody>
 <tbody class="oevrige"><tr><th colspan="6">Øvrige med lav datastyrke (under 5 kilder) – sammenlign ikke uden forbehold</th></tr>${lav.map(rk).join('')}</tbody></table>
 <h2 style="margin-top:24px">Alliancer og konflikter</h2>
 <p class="fodnote">Kodet ud fra citaterne i kilderne: en relation er kun med, når en kilde selv beskriver den, og kun kilder kodet med begge grupperinger tæller. Klik på antallet for at se kilderne.</p>
 ${relTabel(d.relationer,null)}
 <p><button class="knap" id="csv-rel">Eksportér relationer (CSV)</button></p>
 <div class="faldgruber"><h3>Faldgruber</h3><p>${FORT}</p>${d.metode.map(m=>`<p><b>${esc(m.emne)}.</b> ${esc(m.tekst)}</p>`).join('')}</div>
 <p><button class="knap" id="csv-grp">Eksportér grupperinger (CSV)</button> <button class="knap" id="csv-reg">Eksportér antal pr. region (CSV)</button></p></div>`;
 $('grp-vis').querySelectorAll('tr[data-profil]').forEach(tr=>tr.onclick=()=>profil(tr.dataset.profil));
 bindRel($('grp-vis'));
 $('csv-rel').onclick=()=>csv('relationer.csv',['gruppe_a','gruppe_b','type','antal_kilder','kilderaekker','note'],d.relationer.map(r=>[r.a,r.b,r.type,r.kilder.length,r.kilder.join(','),r.note]));
 $('csv-grp').onclick=()=>csv('grupperinger.csv',['gruppering','omtaler','narkorelaterede','narkorelevans_pct','datastyrke','regioner'],d.grupper.map(g=>[g.navn,g.omtaler,g.narko,g.narkorelevans,g.datastyrke,Object.entries(g.regioner).map(([r,n])=>r+':'+n).join('; ')]));
 $('csv-reg').onclick=()=>csv('grupperinger_pr_region.csv',['region','antal_grupperinger','grupperinger'],Object.entries(d.region_grupper).map(([r,l])=>[r,l.length,l.join('; ')]));
}
const TYPER={konflikt:'Konflikt',alliance:'Alliance','støtte':'Støtteklub',overlap:'Fælles medlemmer'};
function relTabel(l,n){
 if(!l.length)return '<p class="mangler">Ingen relationer beskrevet i kilderne.</p>';
 const ord=['konflikt','alliance','støtte','overlap'];l=[...l].sort((x,y)=>ord.indexOf(x.type)-ord.indexOf(y.type)||y.kilder.length-x.kilder.length);
 return `<table class="tbl rel"><thead><tr><th>Type</th><th>${n?'Gruppering':'Grupperinger'}</th><th>Kilder</th><th>Note</th></tr></thead><tbody>${l.map(r=>{const m=n?(r.a===n?r.b:r.a):null;
  return `<tr><td><span class="rtype ${r.type==='støtte'?'stoette':r.type}">${TYPER[r.type]||r.type}</span></td><td>${n?`<button class="rydt" data-profil-rel="${esc(m)}">${esc(m)}</button>`:`<button class="rydt" data-profil-rel="${esc(r.a)}">${esc(r.a)}</button> – <button class="rydt" data-profil-rel="${esc(r.b)}">${esc(r.b)}</button>`}</td>
  <td class="n"><button class="rydt" data-ids="${r.kilder.join(',')}">${r.kilder.length}</button></td><td class="note">${esc(r.note)}</td></tr>`}).join('')}</tbody></table>`;
}
function bindRel(el){
 el.querySelectorAll('[data-profil-rel]').forEach(b=>b.onclick=e=>{e.stopPropagation();profil(b.dataset.profilRel)});
 el.querySelectorAll('[data-ids]').forEach(b=>b.onclick=e=>{e.stopPropagation();visKilder({ids:b.dataset.ids.split(',').map(Number)})});
}
function profil(n){
 const g=G[n];if(!g)return;fane('fane-grp');
 const ks=d.kilder.filter(k=>k.grupper.includes(n));
 $('profil').innerHTML=`<div class="profil"><button class="luk" onclick="this.parentNode.remove()" aria-label="Luk profil">×</button>
 <h2>${esc(n)}</h2><div class="noegletal">
  <div><b>${g.omtaler}</b><small>omtaler nationalt</small></div><div><b>${pct(g.narkorelevans)}</b><small>narkorelevans (${g.narko} narkorelaterede)</small></div><div><b>${g.datastyrke}</b><small>datastyrke</small></div></div>
 <dl><dt>Omtaler pr. region</dt><dd>${Object.entries(g.regioner).map(([r,c])=>`${esc(r)} (${c})`).join(', ')||'–'}</dd>
 <dt>Hyppigste måleområder</dt><dd>${esc(g.hyppigste_omraader)||'–'}</dd>
 ${g.bemaerkning?`<dt>Bemærkning</dt><dd>${esc(g.bemaerkning)}</dd>`:''}
 <dt>Sammenfattende tekst</dt><dd class="mangler">Skrives og godkendes af forskerne</dd></dl>
 <button class="knap" id="pk">Vis de ${ks.length} kilder</button>
 <h3 class="rel-h">Relationer til andre grupperinger</h3>${relTabel(d.relationer.filter(r=>r.a===n||r.b===n),n)}</div>`;
 bindRel($('profil'));
 $('pk').onclick=()=>visKilder({grp:n});
 $('grp-vis').scrollTop=0;
}

// --- Kildeliste med filtre (F5.1–F5.3) og CSV (F5.4)
let F={grp:'',reg:'',fra:'',til:'',narko:'',flag:false,q:'',ids:null};
function visKilder(f){F=Object.assign({grp:'',reg:'',fra:'',til:'',narko:'',flag:false,q:'',ids:null},f||{});kilderSide();fane('fane-kilder')}
function kilderSide(){
 const aar=[...new Set(d.kilder.map(k=>(k.publiceret||'').slice(0,4)).filter(Boolean))].sort();
 const opt=(l,v)=>l.map(x=>`<option${x===v?' selected':''}>${esc(x)}</option>`).join('');
 $('kilder-vis').innerHTML=`<div class="side-indhold"><h2>Kilder</h2>
 <div class="filtre">
  <label>Gruppering<select id="f-grp"><option value="">Alle</option>${opt(d.grupper.map(g=>g.navn).sort((a,b)=>a.localeCompare(b,'da')),F.grp)}</select></label>
  <label>Region<select id="f-reg"><option value="">Alle</option>${opt(Object.keys(d.region_grupper).sort(),F.reg)}</select></label>
  <label>Fra år<select id="f-fra"><option value="">–</option>${opt(aar,F.fra)}</select></label>
  <label>Til år<select id="f-til"><option value="">–</option>${opt(aar,F.til)}</select></label>
  <label>Narkorelateret<select id="f-narko"><option value="">Alle</option><option value="ja"${F.narko==='ja'?' selected':''}>Ja</option><option value="nej"${F.narko==='nej'?' selected':''}>Nej</option></select></label>
  <label>Søg<input id="f-q" type="search" value="${esc(F.q)}" placeholder="titel, sted, citat"></label>
  <label class="chk"><input type="checkbox" id="f-flag"${F.flag?' checked':''}> Kun med datakvalitetsflag</label>
 </div><div id="k-res"></div></div>`;
 ['grp','reg','fra','til','narko','q'].forEach(k=>$('f-'+k).oninput=e=>{F[k]=e.target.value;res()});
 $('f-flag').onchange=e=>{F.flag=e.target.checked;res()};
 res();
}
function filtrer(){const q=F.q.toLowerCase();return d.kilder.filter(k=>(!F.ids||F.ids.includes(k.id))&&(!F.grp||k.grupper.includes(F.grp))&&(!F.reg||k.regioner.includes(F.reg))
 &&(!F.fra||(k.publiceret||'')>=F.fra)&&(!F.til||(k.publiceret||'').slice(0,4)<=F.til)&&(!F.narko||(F.narko==='ja')===k.narko)&&(!F.flag||k.flag.length)
 &&(!q||(k.titel+' '+k.sted+' '+k.citat+' '+k.medie).toLowerCase().includes(q))).sort((a,b)=>(b.publiceret||'').localeCompare(a.publiceret||''))}
function res(){
 const l=filtrer();
 $('k-res').innerHTML=`<p class="fodnote">${F.ids?`Viser kilderne bag én relation · <button class="rydt" id="ryd-ids">Vis alle</button> · `:''}${l.length} af ${d.kilder.length} kilder · <button class="rydt" id="csv-k">Eksportér udvalget (CSV)</button></p>
 <div class="kort-liste">${l.map(k=>`<article class="kilde">
  <div class="k-top"><span class="k-dato">${k.publiceret||'uden dato'}</span>${k.narko?'<span class="tag narko">Narkorelateret</span>':''}${k.flag.map(f=>`<span class="tag flag">${esc(f)}</span>`).join('')}</div>
  <h4>${k.url?`<a href="${esc(k.url)}" target="_blank" rel="noopener noreferrer">${esc(k.titel||'(uden titel)')}</a>`:esc(k.titel||'(uden titel)')}</h4>
  <div class="k-meta">${esc(k.medie||'')} · ${esc(k.sted||'ukendt sted')}${k.regioner.length?' ('+k.regioner.join(', ')+')':''} · ${k.grupper.map(esc).join(', ')||'ingen kodet gruppering'}</div>
  ${k.citat?`<details><summary>Citat</summary><blockquote>${esc(k.citat)}</blockquote></details>`:''}
 </article>`).join('')}</div>`;
 if($('ryd-ids'))$('ryd-ids').onclick=()=>{F.ids=null;res()};
 $('csv-k').onclick=()=>csv('kilder_udvalg.csv',['raekke','publiceret','set','titel','medie','url','sted','regioner','grupperinger','narkorelateret','flag'],
  l.map(k=>[k.id,k.publiceret,k.set,k.titel,k.medie,k.url,k.sted,k.regioner.join('; '),k.grupper.join('; '),k.narko?'Ja':'Nej',k.flag.join('; ')]));
}
function csv(navn,hoved,rows){
 const c=v=>{v=v==null?'':String(v);return /[";\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
 const t='﻿'+[hoved,...rows].map(r=>r.map(c).join(';')).join('\r\n');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([t],{type:'text/csv;charset=utf-8'}));a.download=navn;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}

window.NB_klar=async()=>{
 d=await D;d.grupper.forEach(g=>G[g.navn]=g);
 hierarki();kilderSide();
 const om=$('om-tekst');om.insertAdjacentHTML('beforeend',`<h3 style="font-size:18px;margin-top:14px">Intern udgave</h3>
  <p>Denne udgave viser grupperingernes navne, narkorelevans (nationalt), datastyrke og kildelisten fra kodningen. Alle oplysninger stammer fra offentligt tilgængelige nyhedskilder.</p>`);
};
})();
