{
/* ---------- constantes ---------- */
const STATUS={nouveau:["Nouveau","#0a5cff"],en_cours:["Tenté, non joint","#ffb400"],contacte:["Joint","#6b5bd6"],rappel:["Rappel prévu","#ff7a00"],interesse:["Intéressé","#0aa3a3"],converti:["Converti","#00a05a"],pas_interesse:["Pas intéressé","#8a8f9c"],deja_client:["Déjà client","#4f7a5a"],injoignable:["Injoignable","#b34040"],invalide:["Invalide / faux","#e6261f"]};
const CLOSED=new Set(["converti","pas_interesse","deja_client","injoignable","invalide"]);
const OUT={
 converti:{l:"Vente / inscription conclue",c:"#00a05a",contact:1,st:"converti"},
 interesse:{l:"Intéressé, à relancer",c:"#0aa3a3",contact:1,st:"interesse"},
 rappel:{l:"Rappeler plus tard",c:"#ff7a00",contact:1,st:"rappel",cb:1},
 pas_interesse:{l:"Pas intéressé",c:"#8a8f9c",contact:1,st:"pas_interesse"},
 deja_client:{l:"Déjà client",c:"#4f7a5a",contact:1,st:"deja_client"},
 raccroche:{l:"A raccroché",c:"#6b5bd6",contact:1,st:"contacte"},
 pas_reponse:{l:"Pas de réponse",c:"#ffb400",contact:0,retry:1},
 occupe:{l:"Occupé",c:"#e0a000",contact:0,retry:1},
 messagerie:{l:"Messagerie / répondeur",c:"#c99400",contact:0,retry:1},
 eteint:{l:"Éteint / hors réseau",c:"#a07a00",contact:0,retry:1},
 faux_numero:{l:"Numéro erroné",c:"#e6261f",contact:0,st:"invalide"},
 faux_lead:{l:"Faux lead / n'a rien demandé",c:"#b81d18",contact:1,st:"invalide"}
};
const SRC={fb:"Facebook",ig:"Instagram",an:"Audience Network"};
const PHQ={ok:"Valide",etranger:"Étranger",invalide:"Mal formé"};
const DAYS=["Lun","Mar","Mer","Jeu","Ven","Sam","Dim"];
const $=s=>document.querySelector(s);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pct=(a,b)=>b?Math.round(a/b*1000)/10+" %":"—";
const fmtDur=s=>{s=Math.round(s||0);const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60;return h?`${h} h ${String(m).padStart(2,"0")}`:`${m}:${String(x).padStart(2,"0")}`};
const fmtDelay=ms=>{if(ms==null||isNaN(ms))return"—";const m=ms/60000;if(m<60)return Math.round(m)+" min";if(m<1440)return(Math.round(m/6)/10)+" h";return(Math.round(m/144)/10)+" j"};
const fD=d=>d?new Date(d).toLocaleString("fr-FR",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"}):"—";
const ago=d=>{if(!d)return"—";return fmtDelay(Date.now()-new Date(d))};
const wa=p=>{const d=String(p||"").replace(/\D/g,"");return d?"https://wa.me/"+d:""};

/* ---------- état ---------- */
let sb=null,SESSION=null,PUBKEY="";
let LEADS=[],CFG={agents:[],max:4,gap:2,goal:10,callsGoal:80};
let period="all",agentFilter="";
let ME="",MYMAIL="",ROLE="agent",TEAM=[];
const ROLES={admin:"Administrateur",manager:"Superviseur",agent:"Agent"};
const isMgr=()=>ROLE==="admin"||ROLE==="manager";
const agentNames=()=>TEAM.filter(t=>t.active).map(t=>t.name).filter(Boolean).sort((a,b)=>a.localeCompare(b,"fr"));
let page=0;const PS=50;const sel=new Set();
let qCur=null,qSkip=new Set(),timer=null,tStart=0,tDur=0,pickOut="";
const queues={};
/* ---------- Supabase : correspondance JS <-> colonnes ---------- */
const COLS={metaId:"meta_id",phoneQ:"phone_q",cityRaw:"city_raw",lastCall:"last_call",lastOut:"last_out"};
const toRow=o=>{const r={};for(const[k,v]of Object.entries(o)){if(["id","dup","priority","attempts"].includes(k)&&k!=="id")continue;const c=COLS[k]||k;r[c]=(c==="callback"||c==="last_call"||c==="created")&&v===""?null:v}return r};
const fromRow=r=>({id:r.id,metaId:r.meta_id||"",created:r.created,name:r.name||"",phone:r.phone||"",phoneQ:r.phone_q||"ok",city:r.city||"",cityRaw:r.city_raw||"",platform:r.platform||"fb",campaign:r.campaign||"",form:r.form||"",status:r.status||"nouveau",agent:r.agent||"",notes:r.notes||"",callback:r.callback||"",calls:Array.isArray(r.calls)?r.calls:[],lastCall:r.last_call||"",lastOut:r.last_out||""});
const sbErr=({error})=>{if(error)throw error};
const applyLocal=(id,data)=>{const l=LEADS.find(x=>x.id===id);if(l)Object.assign(l,data);scheduleRender()};
const write=(id,data)=>{const p=(queues[id]||Promise.resolve()).then(async()=>{sbErr(await sb.from("leads").update(toRow(data)).eq("id",id));applyLocal(id,data)});queues[id]=p.catch(()=>{});return p};
const toast=(m,ms=2600)=>{const t=$("#toast");t.textContent=m;t.style.display="block";clearTimeout(t._h);t._h=setTimeout(()=>t.style.display="none",ms)};
const sync=(s,txt)=>{$("#syncDot").className="dot "+s;$("#syncTxt").textContent=txt};

/* ---------- normalisation (import) ---------- */
const CITY={yaounde:"Yaoundé",bastos:"Yaoundé",douala:"Douala",doula:"Douala",garoua:"Garoua",garouao:"Garoua","garoua cameroun":"Garoua",ebolowa:"Ébolowa","a ebolowa":"Ébolowa",kribi:"Kribi",bertoua:"Bertoua",bafoussam:"Bafoussam",maroua:"Maroua",ngaoundere:"Ngaoundéré",buea:"Buea","buea cameroon":"Buea",limbe:"Limbé",bamenda:"Bamenda",bafang:"Bafang",edea:"Édéa",nkongsamba:"Nkongsamba",mbouda:"Mbouda",sangmelima:"Sangmélima",yokadouma:"Yokadouma",ntui:"Ntui",penja:"Penja",bandjoun:"Bandjoun",kumbo:"Kumbo",kumo:"Kumbo",melong:"Melong",batouri:"Batouri",mbanga:"Mbanga",mokolo:"Mokolo",bafia:"Bafia",guider:"Guider",banyo:"Banyo",kousseri:"Kousséri",tiko:"Tiko",bankim:"Bankim",lolodorf:"Lolodorf",yabassi:"Yabassi","abong mbang":"Abong-Mbang","beni douala":"Douala",littoral:"Douala",dschang:"Dschang",foumban:"Foumban",kumba:"Kumba",mbalmayo:"Mbalmayo",obala:"Obala",meiganga:"Meiganga",kaele:"Kaélé",ngaoundal:"Ngaoundal",mamfe:"Mamfé",wum:"Wum",soa:"Soa",mfou:"Mfou"};
Object.assign(CITY,(window.CRM_CONFIG||{}).CITIES||{});
const normCity=raw=>{const r=String(raw||"").trim();if(!r)return["",""];const k=r.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z ]/g,"").trim();if(CITY[k])return[CITY[k],""];if(["cameroun","cameron","cameroon"].includes(k))return["",r];return["Autre",r]};
const PH=Object.assign({countryCode:"237",localLength:9,localPrefixes:"62"},(window.CRM_CONFIG||{}).PHONE);const CC=String(PH.countryCode),LL=+PH.localLength,LP=String(PH.localPrefixes||"");
const normPhone=raw=>{const d=String(raw||"").replace("p:","").replace(/[^\d+]/g,"").replace(/^\+/,"");const okL=x=>x.length===LL&&(!LP||LP.includes(x[0]));if(d.startsWith(CC)&&okL(d.slice(CC.length)))return["+"+d,"ok"];if(okL(d))return["+"+CC+d,"ok"];if(d.startsWith(CC))return["+"+d,"invalide"];if(d.length>=10)return["+"+d,"etranger"];return[d?"+"+d:"","invalide"]};

/* ---------- marque blanche ---------- */
const BRAND_DEF=Object.assign({name:"CRM appels",company:"",color:"#e6261f",logo:""},(window.CRM_CONFIG||{}).BRAND);
const brand=()=>({...BRAND_DEF,...(CFG.brand||{})});
const initials=n=>String(n||"C").trim().split(/\s+/).slice(0,2).map(w=>w[0]||"").join("").toUpperCase()||"C";
const safeLogo=u=>/^(data:image\/(png|jpe?g|gif|webp|svg\+xml);base64,|https:\/\/)/.test(u||"")?u:"";
function paintBrand(b,scope=document){scope.querySelectorAll(".brandName").forEach(e=>e.textContent=b.name);
 scope.querySelectorAll(".brandMark").forEach(e=>{const u=safeLogo(b.logo);e.innerHTML="";if(u){const i=document.createElement("img");i.src=u;i.alt="";e.appendChild(i)}else{const s=document.createElement("span");s.className="bm";s.textContent=initials(b.name);e.appendChild(s)}})}
function applyBrand(){const b=brand();const col=/^#[0-9a-f]{6}$/i.test(b.color)?b.color:"#e6261f";
 document.documentElement.style.setProperty("--brand",col);document.title=b.name;paintBrand(b);
 const u=safeLogo(b.logo);$("#favicon").href=u||`data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="16" fill="${col}"/><text x="16" y="21" font-size="14" font-family="sans-serif" font-weight="700" text-anchor="middle" fill="#fff">${initials(b.name).replace(/[<&]/g,"")}</text></svg>`)}`}
const brandCol=()=>getComputedStyle(document.documentElement).getPropertyValue("--brand").trim()||"#e6261f";
const slug=()=>brand().name.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"crm";

/* ---------- périodes ---------- */
function range(p){const n=new Date(),s=new Date(n);s.setHours(0,0,0,0);
 if(p==="today")return[+s,Infinity];if(p==="yday")return[+s-864e5,+s];if(p==="all")return[-Infinity,Infinity];return[+s-(+p-1)*864e5,Infinity]}
const inR=(t,r)=>{const x=+new Date(t);return x>=r[0]&&x<r[1]};

/* ---------- calculs ---------- */
function allCalls(){const out=[];for(const l of LEADS)for(const c of(l.calls||[]))out.push({...c,lead:l});return out}
function stats(p,ag){
 const r=range(p);
 const leads=LEADS.filter(l=>inR(l.created,r)&&(!ag||l.agent===ag||(l.calls||[]).some(c=>c.a===ag)));
 const calls=allCalls().filter(c=>inR(c.t,r)&&(!ag||c.a===ag));
 const contacts=calls.filter(c=>OUT[c.o]?.contact);
 const touched=new Set(calls.map(c=>c.lead.id));
 const reached=new Set(contacts.map(c=>c.lead.id));
 const conv=new Set(calls.filter(c=>c.o==="converti").map(c=>c.lead.id));
 const talk=calls.reduce((s,c)=>s+(+c.d||0),0);
 const contactDur=contacts.filter(c=>c.d>0);
 const aht=contactDur.length?contactDur.reduce((s,c)=>s+ +c.d,0)/contactDur.length:0;
 const delays=[];for(const l of leads){const f=(l.calls||[]).filter(c=>!ag||c.a===ag).map(c=>+new Date(c.t)).sort((a,b)=>a-b)[0];if(f)delays.push(f-new Date(l.created))}
 delays.sort((a,b)=>a-b);const med=delays.length?delays[Math.floor(delays.length/2)]:null;
 const hours=new Set(calls.map(c=>{const d=new Date(c.t);return c.a+"|"+d.toDateString()+"|"+d.getHours()}));
 const treated=leads.filter(l=>(l.calls||[]).length).length;
 const now=Date.now();
 const late=LEADS.filter(l=>l.callback&&!CLOSED.has(l.status)&&+new Date(l.callback)<now&&(!ag||l.agent===ag)).length;
 return{r,leads,calls,contacts,touched,reached,conv,talk,aht,med,treated,late,prod:hours.size?calls.length/hours.size:0,
  newLeft:leads.filter(l=>l.status==="nouveau").length,bad:leads.filter(l=>l.phoneQ!=="ok").length}
}
function agentRows(p){const names=[...new Set([...agentNames(),...allCalls().map(c=>c.a).filter(Boolean)])];
 return names.map(a=>{const s=stats(p,a);const days=new Set(s.calls.map(c=>new Date(c.t).toDateString())).size||1;
  return{a,calls:s.calls.length,contacts:s.contacts.length,leads:s.touched.size,reached:s.reached.size,conv:s.conv.size,talk:s.talk,aht:s.aht,prod:s.prod,perDay:s.calls.length/days,
   assigned:LEADS.filter(l=>l.agent===a&&!CLOSED.has(l.status)).length,late:s.late,
   first:s.calls.length?Math.min(...s.calls.map(c=>+new Date(c.t))):null,last:s.calls.length?Math.max(...s.calls.map(c=>+new Date(c.t))):null}}).sort((x,y)=>y.conv-x.conv||y.calls-x.calls)}

/* ---------- graphiques ---------- */
function hbars(el,items,color){const max=Math.max(1,...items.map(i=>i.v));
 el.innerHTML=items.length?items.map(i=>`<span>${esc(i.l)}</span><div class="tr"><div style="width:${i.v/max*100}%;background:${i.c||color}"></div></div><span class="v">${esc(i.t??i.v)}</span>`).join(""):`<span class="mut">Aucune donnée sur la période</span>`}
const figs={};
function fig(id,drawFn){const box=$(id),s=box.querySelector("svg");figs[id]=()=>drawFn(s,s.clientWidth,s.clientHeight);if(!box._ro){box._ro=new ResizeObserver(()=>figs[id]());box._ro.observe(box)}figs[id]()}
function cols(s,W,H,labels,bars,line,dots,{barC="#0a5cff",lineC="#e6261f",dotC="#00a05a",lineMax=null}={}){
 if(!W||!H)return;const L=34,R=lineMax?34:10,T=14,B=24,w=W-L-R,h=H-T-B,n=labels.length,bw=w/n;
 const mx=Math.max(1,...bars,...(lineMax?[]:line||[]));const nice=Math.ceil(mx/4)*4||4;
 let o="";for(let i=0;i<=4;i++){const y=T+h-h*i/4;o+=`<line x1="${L}" x2="${W-R}" y1="${y}" y2="${y}" stroke="currentColor" opacity=".1"/><text x="${L-6}" y="${y+4}" text-anchor="end" font-size="11" fill="currentColor" opacity=".6">${nice*i/4}</text>`;
  if(lineMax)o+=`<text x="${W-R+6}" y="${y+4}" font-size="11" fill="${lineC}">${lineMax*i/4}%</text>`}
 const step=W<520?Math.ceil(n/8):Math.ceil(n/16);
 bars.forEach((v,i)=>{const bh=h*v/nice;o+=`<rect x="${L+i*bw+bw*.15}" y="${T+h-bh}" width="${bw*.7}" height="${bh}" rx="2" fill="${barC}"><title>${esc(labels[i])} : ${v}</title></rect>`;if(i%step===0)o+=`<text x="${L+i*bw+bw/2}" y="${H-6}" text-anchor="middle" font-size="11" fill="currentColor" opacity=".6">${esc(labels[i])}</text>`});
 if(line){const sc=lineMax||nice;const pts=line.map((v,i)=>v==null?null:[L+i*bw+bw/2,T+h-h*Math.min(v,sc)/sc]);
  if(lineMax)pts.forEach((p,i)=>{if(p)o+=`<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="${lineC}"><title>${esc(labels[i])} : ${line[i]} %</title></circle>`});
  else o+=`<polyline fill="none" stroke="${lineC}" stroke-width="2.5" points="${pts.filter(Boolean).map(p=>p.join(",")).join(" ")}"/>`}
 if(dots)dots.forEach((v,i)=>{if(v)o+=`<circle cx="${L+i*bw+bw/2}" cy="${T+h-h*Math.min(v,nice)/nice}" r="5" fill="${dotC}" stroke="#fff" stroke-width="1.5"><title>${esc(labels[i])} : ${v} conversion(s)</title></circle>`});
 s.innerHTML=o}

function metro(s,W,H,st){if(!W)return;
 const stations=[["Reçus",st.leads.length,"#111318"],["Appelés",st.leads.filter(l=>(l.calls||[]).length).length,"#0a5cff"],["Joints",st.leads.filter(l=>(l.calls||[]).some(c=>OUT[c.o]?.contact)).length,"#6b5bd6"],["Intéressés",st.leads.filter(l=>["interesse","rappel","converti"].includes(l.status)).length,"#ffb400"],["Convertis",st.leads.filter(l=>l.status==="converti").length,"#00a05a"]];
 const pad=W<520?28:60,y=H*.42,step=(W-pad*2)/(stations.length-1);const base=stations[0][1]||1;
 let o=`<path d="M${pad} ${y} H${W-pad}" stroke="${brandCol()}" stroke-width="${W<520?10:14}" stroke-linecap="round"/>`;
 stations.forEach(([l,v,c],i)=>{const x=pad+i*step;o+=`<circle cx="${x}" cy="${y}" r="${W<520?11:15}" fill="#fff" stroke="${c}" stroke-width="5"/>`+
  `<text x="${x}" y="${y-28}" text-anchor="middle" font-size="${W<520?18:26}" font-weight="800" fill="currentColor">${v}</text>`+
  `<text x="${x}" y="${y+38}" text-anchor="middle" font-size="${W<520?11:14}" font-weight="700" fill="currentColor">${l}</text>`+
  (i?`<text x="${x}" y="${y+56}" text-anchor="middle" font-size="12" fill="currentColor" opacity=".6">${pct(v,base)}</text>`:"")});
 s.innerHTML=o}

/* ---------- rendu : tableau de bord ---------- */
function renderDash(){
 const s=stats(period,agentFilter);
 fig("#metro",(sv,W,H)=>metro(sv,W,H,s));
 const goal=CFG.goal;const convRate=s.reached.size?s.conv.size/s.reached.size*100:0;
 const K=[
  ["Leads reçus",s.leads.length,`${s.newLeft} jamais appelés`,"#111318"],
  ["Taux de traitement",pct(s.treated,s.leads.length),`${s.treated} leads appelés au moins 1 fois`,"#0a5cff"],
  ["Appels passés",s.calls.length,`${(s.calls.length/(s.touched.size||1)).toFixed(1)} tentatives / lead`,"#0a5cff"],
  ["Taux de décroché",pct(s.contacts.length,s.calls.length),`${s.contacts.length} appels aboutis`,"#6b5bd6"],
  ["Leads joints",pct(s.reached.size,s.touched.size),`${s.reached.size} sur ${s.touched.size} appelés`,"#6b5bd6"],
  ["Conversions",s.conv.size,`${pct(s.conv.size,s.reached.size)} des joints · objectif ${goal} %`,convRate>=goal?"#00a05a":"#ffb400"],
  ["Conversion / leads reçus",pct(s.conv.size,s.leads.length),"rendement de la campagne","#00a05a"],
  ["Durée moy. d'appel (DMT)",fmtDur(s.aht),"sur les appels aboutis","#ffb400"],
  ["Temps de communication",fmtDur(s.talk),"cumul de tous les appels","#ffb400"],
  ["Délai du 1er appel",fmtDelay(s.med),"médiane, de la réception au 1er appel","#e6261f"],
  ["Productivité",s.prod?s.prod.toFixed(1)+" /h":"—","appels par heure active d'agent","#0a5cff"],
  ["Rappels en retard",s.late,"à traiter immédiatement",s.late?"#e6261f":"#00a05a"],
  ["Numéros à vérifier",s.bad,"étrangers ou mal formés","#e6261f"]];
 $("#kpis").innerHTML=K.map(k=>`<div class="kpi" style="--c:${k[3]}"><span>${k[0]}</span><b>${esc(k[1])}</b><i>${esc(k[2])}</i></div>`).join("");
 // heures
 const hc=Array(24).fill(0),hk=Array(24).fill(0);s.calls.forEach(c=>{const h=new Date(c.t).getHours();hc[h]++;if(OUT[c.o]?.contact)hk[h]++});
 fig("#figHour",(sv,W,H)=>cols(sv,W,H,hc.map((_,i)=>i+"h"),hc,hc.map((v,i)=>v?Math.round(hk[i]/v*100):null),null,{lineMax:100}));
 // jours
 let days=[];const allT=[...s.leads.map(l=>+new Date(l.created)),...s.calls.map(c=>+new Date(c.t))];
 if(allT.length){const a=new Date(Math.min(...allT));a.setHours(0,0,0,0);const b=new Date(Math.max(...allT));for(let d=new Date(a);d<=b&&days.length<62;d.setDate(d.getDate()+1))days.push(d.toDateString())}
 const dl=days.map(d=>s.leads.filter(l=>new Date(l.created).toDateString()===d).length),dc=days.map(d=>s.calls.filter(c=>new Date(c.t).toDateString()===d).length),dv=days.map(d=>s.calls.filter(c=>c.o==="converti"&&new Date(c.t).toDateString()===d).length);
 fig("#figDay",(sv,W,H)=>cols(sv,W,H,days.map(d=>new Date(d).toLocaleDateString("fr-FR",{day:"2-digit",month:"2-digit"})),dl,dc,dv,{barC:"#9db8ff"}));
 // issues
 const oc={};s.calls.forEach(c=>oc[c.o]=(oc[c.o]||0)+1);
 hbars($("#hbOut"),Object.entries(oc).sort((a,b)=>b[1]-a[1]).map(([k,v])=>({l:OUT[k]?.l||k,v,c:OUT[k]?.c,t:`${v} · ${pct(v,s.calls.length)}`})));
 const sc={};s.leads.forEach(l=>sc[l.status]=(sc[l.status]||0)+1);
 hbars($("#hbStat"),Object.keys(STATUS).filter(k=>sc[k]).map(k=>({l:STATUS[k][0],v:sc[k],c:STATUS[k][1],t:`${sc[k]} · ${pct(sc[k],s.leads.length)}`})));
 const cc={};s.leads.forEach(l=>{const c=l.city||"Non renseignée";(cc[c]=cc[c]||{n:0,v:0}).n++;if(l.status==="converti")cc[c].v++});
 hbars($("#hbCity"),Object.entries(cc).sort((a,b)=>b[1].n-a[1].n).slice(0,12).map(([k,o])=>({l:k,v:o.n,t:`${o.n} (${pct(o.v,o.n)})`})),"#0a5cff");
 const src=[];const pc={};s.leads.forEach(l=>pc[l.platform]=(pc[l.platform]||0)+1);Object.entries(pc).sort((a,b)=>b[1]-a[1]).forEach(([k,v])=>src.push({l:SRC[k]||k,v,c:"#0a5cff",t:`${v} · ${pct(v,s.leads.length)}`}));
 const qc={};s.leads.forEach(l=>qc[l.phoneQ]=(qc[l.phoneQ]||0)+1);["ok","etranger","invalide"].forEach(k=>qc[k]&&src.push({l:"Numéro "+PHQ[k].toLowerCase(),v:qc[k],c:k==="ok"?"#00a05a":"#e6261f",t:`${qc[k]} · ${pct(qc[k],s.leads.length)}`}));
 hbars($("#hbSrc"),src);
 // heatmap
 const hm=Array.from({length:7},()=>Array(24).fill(0));s.leads.forEach(l=>{const d=new Date(l.created);hm[(d.getDay()+6)%7][d.getHours()]++});const hmax=Math.max(1,...hm.flat());
 let ho=`<span class="l"></span>`+Array.from({length:24},(_,i)=>`<span class="l" style="text-align:center">${i%3?"":i}</span>`).join("");
 hm.forEach((r,i)=>{ho+=`<span class="l">${DAYS[i]}</span>`+r.map((v,h)=>`<div title="${DAYS[i]} ${h}h : ${v} lead(s)" style="background:${v?`rgba(230,38,31,${.12+.88*v/hmax})`:"var(--line)"}"></div>`).join("")});
 $("#heat").innerHTML=ho;
 $("#dashAgents").innerHTML=agentTable(agentRows(period),false);
}
function agentTable(rows,full){if(!rows.length)return`<p class="empty">Ajoutez vos agents dans Réglages, puis enregistrez des appels.</p>`;
 return`<table class="stack"><thead><tr><th>Agent</th><th class="num">Appels</th><th class="num">Appels / jour</th><th class="num">Décroché</th><th class="num">Leads joints</th><th class="num">Conversions</th><th class="num">Conv. / joints</th><th class="num">DMT</th><th class="num">Temps total</th>${full?`<th class="num">Productivité</th><th class="num">Portefeuille ouvert</th><th class="num">Rappels en retard</th><th>Premier / dernier appel</th>`:""}</tr></thead><tbody>`+
 rows.map(r=>`<tr><td><b>${esc(r.a)}</b></td><td class="num">${r.calls}</td><td class="num" style="color:${r.perDay>=CFG.callsGoal?"var(--green)":"inherit"}">${r.perDay.toFixed(0)}</td><td class="num">${pct(r.contacts,r.calls)}</td><td class="num">${r.reached}</td><td class="num"><b>${r.conv}</b></td><td class="num">${pct(r.conv,r.reached)}</td><td class="num">${fmtDur(r.aht)}</td><td class="num">${fmtDur(r.talk)}</td>${full?`<td class="num">${r.prod?r.prod.toFixed(1)+" /h":"—"}</td><td class="num">${r.assigned}</td><td class="num" style="color:${r.late?"var(--red)":"inherit"}">${r.late}</td><td class="small">${r.first?fD(r.first)+" → "+fD(r.last):"—"}</td>`:""}</tr>`).join("")+`</tbody></table>`}

/* ---------- agents ---------- */
let period2="all";
function renderAgents(){const rows=agentRows(period2);$("#agentsFull").innerHTML=agentTable(rows,true);
 const r=range(period2),calls=allCalls().filter(c=>inR(c.t,r));const names=rows.map(x=>x.a);const m={};calls.forEach(c=>{const k=c.a+"|"+new Date(c.t).getHours();m[k]=(m[k]||0)+1});const mx=Math.max(1,...Object.values(m));
 $("#agentHeat").innerHTML=names.length?`<div class="heat" style="grid-template-columns:110px repeat(24,minmax(0,1fr))"><span class="l"></span>${Array.from({length:24},(_,i)=>`<span class="l" style="text-align:center">${i%3?"":i}</span>`).join("")}${names.map(a=>`<span class="l">${esc(a)}</span>`+Array.from({length:24},(_,h)=>{const v=m[a+"|"+h]||0;return`<div title="${esc(a)} ${h}h : ${v} appel(s)" style="background:${v?`rgba(10,92,255,${.15+.85*v/mx})`:"var(--line)"}"></div>`}).join("")).join("")}</div>`:`<p class="empty">Aucun appel.</p>`}

/* ---------- file d'appels ---------- */
function queue(){const now=Date.now(),gap=CFG.gap*36e5,scope=$("#qScope").value;
 const ok=l=>l.phoneQ!=="invalide"&&!CLOSED.has(l.status)&&(scope==="all"||!l.agent||l.agent===ME);
 const last=l=>{const c=(l.calls||[]).at(-1);return c?+new Date(c.t):0};
 const a=[],b=[],c=[],d=[];
 for(const l of LEADS){if(!ok(l))continue;
  if(l.callback&&+new Date(l.callback)<=now)a.push(l);
  else if(l.callback)continue;
  else if(l.status==="nouveau")b.push(l);
  else if(l.status==="en_cours"&&now-last(l)>=gap)c.push(l);
  else if((l.status==="interesse"||l.status==="contacte")&&now-last(l)>=864e5)d.push(l)}
 a.sort((x,y)=>new Date(x.callback)-new Date(y.callback));
 b.sort((x,y)=>(x.phoneQ!=="ok")-(y.phoneQ!=="ok")||new Date(y.created)-new Date(x.created));
 c.sort((x,y)=>(x.calls||[]).length-(y.calls||[]).length||last(x)-last(y));d.sort((x,y)=>last(x)-last(y));
 return[...a.map(l=>[l,"Rappel échu"]),...b.map(l=>[l,"Nouveau lead"]),...c.map(l=>[l,"Relance"]),...d.map(l=>[l,"Suivi intéressé"])]}
async function nextLead(){const q=queue().filter(([l])=>!qSkip.has(l.id));
 for(const [l,why] of q.slice(0,6)){
  try{const{data,error}=await sb.rpc("claim_lead",{p_id:l.id,p_holder:ME||"agent",p_seconds:300});if(!error&&data===false){qSkip.add(l.id);continue}}catch(e){}
  qCur={id:l.id,why};resetCall();renderQueue();return}
 qCur=null;renderQueue()}
function renderQueue(){const q=queue();
 $("#qNext").innerHTML=q.filter(([l])=>!qCur||l.id!==qCur.id).slice(0,12).map(([l,w])=>`<li><b>${esc(l.name)}</b> <span class="tag">${esc(w)}</span><br><span class="small mut">${esc(l.phone)} · ${esc(l.city||"ville ?")} · reçu il y a ${ago(l.created)}</span></li>`).join("")||`<li class="mut">File vide.</li>`;
 const box=$("#qCard");
 if(!ME){box.innerHTML=`<div class="empty"><h3>Choisissez votre nom en haut à droite</h3><p>Chaque appel est attribué à l'agent connecté.</p></div>`;return}
 const l=qCur&&LEADS.find(x=>x.id===qCur.id);
 if(!l){box.innerHTML=`<div class="empty"><h3>${q.length?q.length+" leads en attente":"Aucun lead à appeler"}</h3><p>${q.length?"Lancez la session pour recevoir le prochain lead.":"Revenez plus tard ou importez de nouveaux leads."}</p>${q.length?`<button class="pri" id="qStart">Lancer la session d'appels</button>`:""}</div>`;
  $("#qStart")?.addEventListener("click",nextLead);return}
 box.innerHTML=callPanel(l,qCur.why,true);bindCallPanel(box,l,true)}

/* ---------- panneau d'appel (file + fiche) ---------- */
/* appel en cours mémorisé : survit au passage dans l'appli Téléphone (et à un rechargement) */
const MOBILE=matchMedia("(pointer:coarse)").matches||/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
const CALLKEY="crm_call_en_cours";
const saveCallState=id=>{try{localStorage.setItem(CALLKEY,JSON.stringify({id,start:tStart}))}catch(e){}};
const readCallState=()=>{try{const s=JSON.parse(localStorage.getItem(CALLKEY)||"null");return s&&s.id&&s.start&&Date.now()-s.start<4*36e5?s:null}catch(e){return null}};
const clearCallState=()=>{try{localStorage.removeItem(CALLKEY)}catch(e){}};
function dial(phone){const a=document.createElement("a");a.href="tel:"+String(phone).replace(/[^\d+]/g,"");document.body.appendChild(a);a.click();a.remove()}
function resetCall(){clearInterval(timer);timer=null;tStart=0;tDur=0;pickOut="";clearCallState()}
function callPanel(l,why,inQueue){const calls=l.calls||[];
 return`<div class="lead-h"><div style="flex:1"><div class="row">${why?`<span class="tag warn">${esc(why)}</span>`:""}<span class="pill" style="--c:${STATUS[l.status]?.[1]}">${esc(STATUS[l.status]?.[0]||l.status)}</span>${l.phoneQ!=="ok"?`<span class="tag warn">Numéro ${esc(PHQ[l.phoneQ]?.toLowerCase())}</span>`:""}</div>
 <div class="big" style="margin-top:8px">${esc(l.name)}</div>
 <div class="phone" style="margin-top:4px">${esc(l.phone)}</div>
 <p class="small mut" style="margin:6px 0 0">${esc(l.city||"Ville non renseignée")}${l.cityRaw?` (saisi : « ${esc(l.cityRaw)} »)`:""} · ${esc(SRC[l.platform]||l.platform)} · reçu ${fD(l.created)} (il y a ${ago(l.created)}) · ${calls.length} tentative(s) · agent : ${esc(l.agent||"non assigné")}</p>
 ${l.campaign?`<p class="small mut" style="margin:2px 0 0">Campagne : ${esc(l.campaign)}${l.form?" · formulaire : "+esc(l.form):""}</p>`:""}</div></div>
 <div class="row" style="margin-top:14px">
  <button class="go" data-a="start">${MOBILE&&l.phone?"Appeler et démarrer":"Démarrer l'appel"}</button><button class="stop" data-a="end" disabled>Fin d'appel</button>
  <span class="timer" data-a="t">0:00</span>
  ${wa(l.phone)?`<a href="${esc(wa(l.phone))}" target="_blank" rel="noopener" class="small">Ouvrir WhatsApp</a>`:""}
  <button data-a="copy" class="small">Copier le numéro</button>
 </div>
 <h3 style="margin-top:16px">Résultat de l'appel</h3>
 <div class="outs">${Object.entries(OUT).map(([k,o])=>`<button data-o="${k}" style="--c:${o.c}">${esc(o.l)}</button>`).join("")}</div>
 <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr));gap:10px">
  <label class="fl">Durée (min:sec)<input data-a="dur" placeholder="0:00" inputmode="numeric"></label>
  <label class="fl">Rappel programmé<input type="datetime-local" data-a="cb"></label>
  <label class="fl">Assigner à<select data-a="ag"><option value="">Non assigné</option>${agentNames().map(a=>`<option ${a===l.agent?"selected":""}>${esc(a)}</option>`).join("")}</select></label>
 </div>
 <label class="fl" style="margin-top:10px">Note de l'appel<textarea data-a="note" placeholder="Ce que le prospect a dit, objections, besoin…"></textarea></label>
 <label class="fl" style="margin-top:10px">Notes permanentes du lead<textarea data-a="pnote">${esc(l.notes||"")}</textarea></label>
 <div class="row" style="margin-top:12px"><button class="pri" data-a="save">${inQueue?"Enregistrer et lead suivant":"Enregistrer l'appel"}</button>${inQueue?`<button data-a="skip">Passer</button>`:`<button data-a="savenotes">Enregistrer les notes seules</button>`}<span class="small mut" data-a="msg"></span></div>
 <h3 style="margin-top:20px">Historique (${calls.length})</h3>
 <ul class="hist">${calls.slice().reverse().map(c=>`<li><span class="pill" style="--c:${OUT[c.o]?.c||"#777"}">${esc(OUT[c.o]?.l||c.o)}</span> <b>${fD(c.t)}</b> · ${esc(c.a||"?")} · ${fmtDur(c.d)}${c.cb?` · rappel ${fD(c.cb)}`:""}${c.n?`<br><span class="mut">${esc(c.n)}</span>`:""}</li>`).join("")||`<li class="mut">Aucun appel pour l'instant.</li>`}</ul>`}
function bindCallPanel(box,l,inQueue){const g=a=>box.querySelector(`[data-a="${a}"]`);
 const tick=()=>{tDur=Math.round((Date.now()-tStart)/1000);g("t").textContent=fmtDur(tDur);g("dur").value=fmtDur(tDur)};
 if(timer){clearInterval(timer);timer=setInterval(tick,1000);g("start").disabled=true;g("end").disabled=false;g("t").classList.add("pulse");tick()}
 g("start").onclick=()=>{tStart=Date.now();saveCallState(l.id);clearInterval(timer);timer=setInterval(tick,1000);g("start").disabled=true;g("end").disabled=false;g("t").classList.add("pulse");if(MOBILE&&l.phone&&l.phoneQ!=="invalide")dial(l.phone)};
 g("end").onclick=()=>{tick();clearInterval(timer);timer=null;clearCallState();g("end").disabled=true;g("start").disabled=false;g("t").classList.remove("pulse");g("end").classList.remove("pulse");box.querySelector(".outs")?.scrollIntoView({behavior:"smooth",block:"center"})};
 g("copy").onclick=async()=>{try{await navigator.clipboard.writeText(l.phone);toast("Numéro copié")}catch(e){toast(l.phone)}};
 box.querySelectorAll("[data-o]").forEach(b=>{if(b.dataset.o===pickOut)b.classList.add("on");b.onclick=()=>{pickOut=b.dataset.o;box.querySelectorAll("[data-o]").forEach(x=>x.classList.toggle("on",x===b));if(OUT[pickOut].cb&&!g("cb").value){const d=new Date(Date.now()+864e5);d.setHours(10,0,0,0);g("cb").value=new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,16)}}});
 g("save").onclick=async()=>{
  if(!ME){toast("Choisissez votre nom en haut");return}
  if(!pickOut){g("msg").textContent="Choisissez le résultat de l'appel.";return}
  if(OUT[pickOut].cb&&!g("cb").value){g("msg").textContent="Indiquez la date du rappel.";return}
  if(timer)g("end").click();
  const dm=String(g("dur").value||"").split(":").map(Number);const d=dm.length>1?(dm[0]||0)*60+(dm[1]||0):(dm[0]||0)*60;
  const cb=g("cb").value?new Date(g("cb").value).toISOString():"";
  const rec={t:new Date(tStart||Date.now()).toISOString(),d,o:pickOut,a:ME,n:g("note").value.trim()};if(cb)rec.cb=cb;
  const calls=[...(l.calls||[]),rec];const o=OUT[pickOut];
  let st=o.st||(calls.length>=CFG.max?"injoignable":"en_cours");if(o.retry&&cb)st="rappel";
  const data={calls,attempts:calls.length,status:st,callback:cb,notes:g("pnote").value,agent:g("ag").value||l.agent||ME,lastCall:rec.t,lastOut:pickOut};
  g("save").disabled=true;g("msg").textContent="Enregistrement…";
  try{await write(l.id,data);toast("Appel enregistré : "+o.l);resetCall();
   if(inQueue){qSkip.add(l.id);setTimeout(()=>qSkip.delete(l.id),CFG.gap*36e5);nextLead()}else{closeDrawer()}}
  catch(e){g("save").disabled=false;g("msg").textContent=e?.code==="invalid_argument"?"Vous n'avez pas le droit d'écrire dans ce CRM.":"Échec, réessayez."}};
 g("skip")&&(g("skip").onclick=()=>{qSkip.add(l.id);resetCall();nextLead()});
 g("savenotes")&&(g("savenotes").onclick=async()=>{try{await write(l.id,{notes:g("pnote").value,agent:g("ag").value});toast("Notes enregistrées")}catch(e){toast("Échec de l'enregistrement")}});
}
function openLead(id,resume){const l=LEADS.find(x=>x.id===id);if(!l)return;resetCall();if(resume){tStart=resume;saveCallState(id);timer=setInterval(()=>{},1000)}
 const box=$("#drawerIn");box.innerHTML=`<div class="row"><span class="sp"></span><button id="dClose">Fermer</button></div>`+callPanel(l,"",false);
 bindCallPanel(box,l,false);$("#dClose").onclick=closeDrawer;$("#drawer").classList.add("on")}
function closeDrawer(){resetCall();$("#drawer").classList.remove("on")}
$("#drawer").addEventListener("click",e=>{if(e.target.id==="drawer")closeDrawer()});
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeDrawer()});

/* ---------- leads ---------- */
function filtered(){const q=$("#fQ").value.trim().toLowerCase(),fs=$("#fStatus").value,fc=$("#fCity").value,fa=$("#fAgent").value,fp=$("#fSrc").value,fq=$("#fPh").value;
 return LEADS.filter(l=>(!q||(l.name+" "+l.phone+" "+l.city+" "+l.cityRaw+" "+l.notes).toLowerCase().includes(q))&&(!fs||l.status===fs)&&(!fc||(fc==="_none"?!l.city:l.city===fc))&&(!fa||(fa==="_none"?!l.agent:l.agent===fa))&&(!fp||l.platform===fp)&&(!fq||l.phoneQ===fq))
  .sort((a,b)=>new Date(b.created)-new Date(a.created))}
function renderLeads(){const f=filtered();const pages=Math.max(1,Math.ceil(f.length/PS));page=Math.min(page,pages-1);const rows=f.slice(page*PS,page*PS+PS);
 $("#leadsTitle").textContent=`Leads (${f.length})`;
 $("#leadTable").innerHTML=`<thead><tr><th><input type="checkbox" id="selAll" aria-label="Tout sélectionner"></th><th>Nom</th><th>Téléphone</th><th>Ville</th><th>Source</th><th>Reçu</th><th>Statut</th><th class="num">Tent.</th><th>Dernier appel</th><th>Agent</th><th>Rappel</th></tr></thead><tbody>`+
 rows.map(l=>{const c=(l.calls||[]).at(-1);return`<tr class="click" data-id="${esc(l.id)}"><td><input type="checkbox" data-sel="${esc(l.id)}" ${sel.has(l.id)?"checked":""} aria-label="Sélectionner"></td><td><b>${esc(l.name)}</b></td><td style="white-space:nowrap">${esc(l.phone)} ${l.phoneQ!=="ok"?`<span class="tag warn">${esc(PHQ[l.phoneQ])}</span>`:""}</td><td>${esc(l.city||"—")}</td><td>${esc(SRC[l.platform]||l.platform)}</td><td class="small" style="white-space:nowrap">${fD(l.created)}</td><td><span class="pill" style="--c:${STATUS[l.status]?.[1]}">${esc(STATUS[l.status]?.[0]||l.status)}</span></td><td class="num">${(l.calls||[]).length}</td><td class="small">${c?esc(OUT[c.o]?.l||c.o)+" · "+fD(c.t):"—"}</td><td>${esc(l.agent||"—")}</td><td class="small">${l.callback?fD(l.callback):""}</td></tr>`}).join("")+`</tbody>`+(rows.length?"":`<tbody><tr><td colspan="11" class="empty">Aucun lead ne correspond.</td></tr></tbody>`);
 $("#pageInfo").textContent=`Page ${page+1} / ${pages}`;$("#pPrev").disabled=page===0;$("#pNext").disabled=page>=pages-1;
 $("#selInfo").textContent=sel.size?`${sel.size} sélectionné(s)`:"";
 $("#selAll").onchange=e=>{rows.forEach(l=>e.target.checked?sel.add(l.id):sel.delete(l.id));renderLeads()}}
$("#leadTable").addEventListener("click",e=>{const cb=e.target.closest("[data-sel]");if(cb){cb.checked?sel.add(cb.dataset.sel):sel.delete(cb.dataset.sel);$("#selInfo").textContent=sel.size?`${sel.size} sélectionné(s)`:"";return}if(e.target.id==="selAll")return;const tr=e.target.closest("tr[data-id]");if(tr)openLead(tr.dataset.id)});
["#fQ","#fStatus","#fCity","#fAgent","#fSrc","#fPh"].forEach(s=>$(s).addEventListener("input",()=>{page=0;renderLeads()}));
$("#pPrev").onclick=()=>{page--;renderLeads()};$("#pNext").onclick=()=>{page++;renderLeads()};
$("#bulkGo").onclick=async()=>{const ag=$("#bulkAgent").value,st=$("#bulkStatus").value;if(!sel.size||(!ag&&!st)){toast("Sélectionnez des leads et une action");return}
 const ids=[...sel];let i=0;$("#bulkGo").disabled=true;
 const data={};if(ag)data.agent=ag==="_none"?"":ag;if(st)data.status=st;
 for(let k=0;k<ids.length;k+=200){try{const part=ids.slice(k,k+200);sbErr(await sb.from("leads").update(toRow(data)).in("id",part));part.forEach(id=>applyLocal(id,data))}catch(e){toast("Échec de la mise à jour")}i=Math.min(ids.length,k+200);$("#selInfo").textContent=`Mise à jour ${i}/${ids.length}…`}
 sel.clear();$("#bulkGo").disabled=false;toast(`${ids.length} lead(s) mis à jour`);renderLeads()};

/* ---------- rappels ---------- */
function renderRap(){const now=Date.now();const r=LEADS.filter(l=>l.callback&&!CLOSED.has(l.status)).sort((a,b)=>new Date(a.callback)-new Date(b.callback));
 const late=r.filter(l=>+new Date(l.callback)<now).length;const n=$("#nRap");n.hidden=!late;n.textContent=late;
 $("#rapTable").innerHTML=`<thead><tr><th>Quand</th><th>Nom</th><th>Téléphone</th><th>Agent</th><th>Dernier résultat</th><th>Note</th></tr></thead><tbody>`+(r.map(l=>{const c=(l.calls||[]).at(-1);const lt=+new Date(l.callback)<now;return`<tr class="click" data-id="${esc(l.id)}"><td style="white-space:nowrap;color:${lt?"var(--red)":"inherit"};font-weight:700">${fD(l.callback)}${lt?" · en retard":""}</td><td><b>${esc(l.name)}</b></td><td style="white-space:nowrap">${esc(l.phone)}</td><td>${esc(l.agent||"—")}</td><td>${c?esc(OUT[c.o]?.l||""):""}</td><td class="small mut">${esc(c?.n||"")}</td></tr>`}).join("")||`<tr><td colspan="6" class="empty">Aucun rappel programmé.</td></tr>`)+`</tbody>`}
$("#rapTable").addEventListener("click",e=>{const tr=e.target.closest("tr[data-id]");if(tr)openLead(tr.dataset.id)});

/* ---------- options des listes ---------- */
function fillSelects(){const keep=(s,html)=>{const v=$(s).value;$(s).innerHTML=html;$(s).value=v};
 const ag=agentNames().map(a=>`<option>${esc(a)}</option>`).join("");
 $("#meName").textContent=ME;$("#meRole").textContent=ROLES[ROLE]||ROLE;$("#navReg").hidden=!isMgr();
 keep("#dashAgent",`<option value="">Toute l'équipe</option>${ag}`);
 keep("#fAgent",`<option value="">Tous agents</option><option value="_none">Non assignés</option>${ag}`);
 keep("#bulkAgent",`<option value="">Assigner à…</option><option value="_none">Retirer l'agent</option>${ag}`);
 const st=Object.entries(STATUS).map(([k,v])=>`<option value="${k}">${esc(v[0])}</option>`).join("");
 keep("#fStatus",`<option value="">Tous statuts</option>${st}`);keep("#bulkStatus",`<option value="">Statut…</option>${st}`);
 const cities=[...new Set(LEADS.map(l=>l.city).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"fr"));
 keep("#fCity",`<option value="">Toutes villes</option><option value="_none">Non renseignée</option>${cities.map(c=>`<option>${esc(c)}</option>`).join("")}`);
 renderTeam();
 applyBrand();if(!brDirty){const b=brand();$("#brName").value=b.name;$("#brCompany").value=b.company||"";$("#brColor").value=/^#[0-9a-f]{6}$/i.test(b.color)?b.color:"#e6261f";brLogo=b.logo||"";paintBrand({...b,logo:brLogo},$("#brPreview"))}
 $("#cfMax").value=CFG.max;$("#cfGap").value=CFG.gap;$("#cfGoal").value=CFG.goal;$("#cfCalls").value=CFG.callsGoal}
$("#dashAgent").onchange=e=>{agentFilter=e.target.value;renderDash()};
$("#qScope").onchange=()=>{qCur=null;renderQueue()};
const segs=(id,set)=>$(id).addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;$(id).querySelectorAll("button").forEach(x=>x.classList.toggle("on",x===b));set(b.dataset.p)});
segs("#perSeg",p=>{period=p;renderDash()});segs("#perSeg2",p=>{period2=p;renderAgents()});

/* ---------- réglages ---------- */
const saveCfg=async()=>{try{sbErr(await sb.from("config").upsert({id:"main",data:{...CFG,brand:undefined}}));toast("Réglages enregistrés");renderAll()}catch(e){toast("Échec de l'enregistrement des réglages")}};
/* ---------- comptes de l'équipe (via /api/users, côté serveur) ---------- */
async function api(action,payload={}){let{data}=await sb.auth.getSession();
 if(!data.session||(data.session.expires_at||0)*1000<Date.now()+120000){const r=await sb.auth.refreshSession();if(r.data?.session)data=r.data}
 const tok=data.session?.access_token;if(!tok)throw new Error("Session expirée : déconnectez-vous puis reconnectez-vous");
 const r=await fetch("/api/users",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+tok,"X-Client-Key":PUBKEY},body:JSON.stringify({action,...payload})});
 let j={};try{j=await r.json()}catch(e){}if(!r.ok)throw new Error(j.error||("Erreur serveur ("+r.status+")"));return j}
async function loadTeam(){const{data,error}=await sb.from("team").select("email,name,role,active,user_id").order("name");if(!error&&data)TEAM=data;
 const me=TEAM.find(t=>t.email.toLowerCase()===MYMAIL.toLowerCase());if(me){ME=me.name||me.email;ROLE=me.role||"agent"}}
const canAct=t=>t.email.toLowerCase()!==MYMAIL.toLowerCase()&&(ROLE==="admin"||(ROLE==="manager"&&t.role==="agent"));
let pwOpen="";
function renderTeam(){const tb=$("#teamTable");if(!tb)return;{const op=$("#tRole").querySelector('[value=manager]');op.hidden=op.disabled=ROLE!=="admin"}if(ROLE!=="admin")$("#tRole").value="agent";
 tb.innerHTML=`<thead><tr><th>Nom</th><th>E-mail</th><th>Rôle</th><th>État</th><th class="num">Appels</th><th>Actions</th></tr></thead><tbody>`+TEAM.map(t=>{const n=allCalls().filter(c=>c.a===t.name).length,act=canAct(t);
  return`<tr><td><b>${esc(t.name||"—")}</b>${t.email.toLowerCase()===MYMAIL.toLowerCase()?' <span class="tag">vous</span>':""}</td><td>${esc(t.email)}</td>
  <td>${ROLE==="admin"&&act?`<select data-role="${esc(t.email)}">${Object.entries(ROLES).map(([k,v])=>`<option value="${k}" ${k===t.role?"selected":""}>${v}</option>`).join("")}</select>`:esc(ROLES[t.role]||t.role)}</td>
  <td><span class="pill" style="--c:${t.active?"#00a05a":"#8a8f9c"}">${t.active?"Actif":"Désactivé"}</span></td><td class="num">${n}</td>
  <td>${act?`<div class="row" style="gap:6px">${pwOpen===t.email?`<input data-pwv="${esc(t.email)}" placeholder="Nouveau mot de passe" minlength="8" style="width:170px"><button class="small pri" data-pwok="${esc(t.email)}">Valider</button><button class="small" data-pwx>Annuler</button>`:`<button class="small" data-pw="${esc(t.email)}">Mot de passe</button><button class="small" data-tog="${esc(t.email)}">${t.active?"Désactiver":"Réactiver"}</button>`}</div>`:'<span class="small mut">—</span>'}</td></tr>`}).join("")+`</tbody>`}
const genPw=()=>{const a="ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";const v=new Uint32Array(10);crypto.getRandomValues(v);return[...v].map(x=>a[x%a.length]).join("")};
$("#tGen").onclick=()=>{$("#tPass").value=genPw()};
$("#tForm").addEventListener("submit",async e=>{e.preventDefault();const b=$("#tGo"),m=$("#tMsg");const name=$("#tName").value.trim(),email=$("#tEmail").value.trim().toLowerCase(),password=$("#tPass").value,role=$("#tRole").value;
 if(password.length<8){m.textContent="Le mot de passe doit faire au moins 8 caractères.";return}
 if(TEAM.some(t=>t.name.toLowerCase()===name.toLowerCase())){m.textContent="Ce nom est déjà utilisé par un autre agent : choisissez un nom unique.";return}
 b.disabled=true;m.textContent="Création…";
 try{await api("create",{name,email,password,role});await loadTeam();renderAll();
  m.innerHTML=`Compte créé. Identifiants à transmettre à <b>${esc(name)}</b> : <b>${esc(email)}</b> / <b>${esc(password)}</b> <button type="button" class="small" id="tCopy">Copier</button>`;
  $("#tCopy").onclick=async()=>{try{await navigator.clipboard.writeText(`Connexion au CRM : ${location.origin}\nE-mail : ${email}\nMot de passe : ${password}`);toast("Identifiants copiés")}catch(_){}};
  $("#tForm").reset()}catch(err){m.textContent="Échec : "+err.message}finally{b.disabled=false}});
$("#teamTable").addEventListener("click",async e=>{const t=e.target;
 if(t.dataset.pw){pwOpen=t.dataset.pw;renderTeam();return}if(t.hasAttribute("data-pwx")){pwOpen="";renderTeam();return}
 try{if(t.dataset.pwok){const email=t.dataset.pwok,v=$(`[data-pwv="${CSS.escape(email)}"]`).value;if(v.length<8){toast("8 caractères minimum");return}t.disabled=true;await api("password",{email,password:v});pwOpen="";toast("Mot de passe changé");renderTeam()}
  if(t.dataset.tog){const m=TEAM.find(x=>x.email===t.dataset.tog);t.disabled=true;await api(m.active?"disable":"enable",{email:m.email});await loadTeam();renderAll();toast(m.active?"Compte désactivé":"Compte réactivé")}}
 catch(err){toast("Échec : "+err.message,4000);renderTeam()}});
$("#teamTable").addEventListener("change",async e=>{const s=e.target.closest("[data-role]");if(!s)return;try{await api("role",{email:s.dataset.role,role:s.value});await loadTeam();renderAll();toast("Rôle modifié")}catch(err){toast("Échec : "+err.message,4000);renderTeam()}});
$("#cfSave").onclick=()=>{CFG={...CFG,max:Math.max(1,+$("#cfMax").value||4),gap:Math.max(0,+$("#cfGap").value||0),goal:Math.max(1,+$("#cfGoal").value||10),callsGoal:Math.max(1,+$("#cfCalls").value||80)};saveCfg()};

let brDirty=false,brLogo="";
const brPrev=()=>{brDirty=true;paintBrand({name:$("#brName").value||"CRM",logo:brLogo},$("#brPreview"))};
["#brName","#brCompany","#brColor"].forEach(s=>$(s).addEventListener("input",brPrev));
$("#brLogo").onchange=e=>{const f=e.target.files[0];if(!f)return;const img=new Image(),url=URL.createObjectURL(f);
 img.onload=()=>{const S=256,c=document.createElement("canvas"),r=Math.min(S/img.width,S/img.height,1);c.width=Math.round(img.width*r)||S;c.height=Math.round(img.height*r)||S;c.getContext("2d").drawImage(img,0,0,c.width,c.height);brLogo=c.toDataURL("image/png");URL.revokeObjectURL(url);brPrev()};
 img.onerror=()=>toast("Image illisible");img.src=url};
$("#brLogoDel").onclick=()=>{brLogo="";$("#brLogo").value="";brPrev()};
$("#brSave").onclick=async()=>{const b={name:$("#brName").value.trim()||BRAND_DEF.name,company:$("#brCompany").value.trim(),color:$("#brColor").value,logo:brLogo};
 try{sbErr(await sb.from("config").upsert({id:"brand",data:b}));CFG={...CFG,brand:b};brDirty=false;applyBrand();toast("Marque enregistrée")}catch(e){toast("Échec de l'enregistrement de la marque")}};

/* ---------- rapport texte ---------- */
$("#copyRep").onclick=async()=>{const s=stats(period,agentFilter);const lab=$("#perSeg .on").textContent;
 const t=`${(brand().company||brand().name).toUpperCase()} — RAPPORT CENTRE D'APPELS — ${lab}${agentFilter?" — "+agentFilter:""}\nLeads reçus : ${s.leads.length} (jamais appelés : ${s.newLeft})\nAppels passés : ${s.calls.length} · décroché ${pct(s.contacts.length,s.calls.length)}\nLeads joints : ${s.reached.size} / ${s.touched.size} appelés (${pct(s.reached.size,s.touched.size)})\nConversions : ${s.conv.size} (${pct(s.conv.size,s.reached.size)} des joints, ${pct(s.conv.size,s.leads.length)} des reçus)\nDMT : ${fmtDur(s.aht)} · temps total : ${fmtDur(s.talk)}\nDélai médian du 1er appel : ${fmtDelay(s.med)}\nRappels en retard : ${s.late}\n\nPAR AGENT\n`+agentRows(period).map(r=>`${r.a} : ${r.calls} appels, ${r.reached} joints, ${r.conv} conversions, DMT ${fmtDur(r.aht)}`).join("\n");
 try{await navigator.clipboard.writeText(t);toast("Rapport copié : collez-le dans WhatsApp ou un e-mail")}catch(e){toast("Copie refusée par le navigateur")}};

/* ---------- export ---------- */
const csv=rows=>"\uFEFF"+rows.map(r=>r.map(v=>{v=String(v??"");return/[";\n,]/.test(v)?`"${v.replace(/"/g,'""')}"`:v}).join(";")).join("\r\n");
function dl(name,rows){const url=URL.createObjectURL(new Blob([csv(rows)],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)}
const stamp=()=>new Date().toISOString().slice(0,10);
$("#exLeads").onclick=()=>dl(`${slug()}_leads_${stamp()}.csv`,[["ID Meta","Reçu le","Nom","Téléphone","Qualité numéro","Ville","Ville saisie","Source","Campagne","Statut","Agent","Tentatives","Dernier résultat","Dernier appel","Rappel","Notes"],...LEADS.map(l=>{const c=(l.calls||[]).at(-1);return[l.metaId,l.created,l.name,l.phone,PHQ[l.phoneQ],l.city,l.cityRaw,SRC[l.platform]||l.platform,l.campaign,STATUS[l.status]?.[0],l.agent,(l.calls||[]).length,c?OUT[c.o]?.l:"",c?.t||"",l.callback,l.notes]})]);
$("#exCalls").onclick=()=>dl(`${slug()}_journal_appels_${stamp()}.csv`,[["Date","Agent","Lead","Téléphone","Ville","Résultat","Abouti","Durée (s)","Rappel","Note"],...allCalls().sort((a,b)=>new Date(a.t)-new Date(b.t)).map(c=>[c.t,c.a,c.lead.name,c.lead.phone,c.lead.city,OUT[c.o]?.l||c.o,OUT[c.o]?.contact?"oui":"non",c.d,c.cb||"",c.n||""])]);
$("#exAgents").onclick=()=>dl(`${slug()}_rapport_agents_${stamp()}.csv`,[["Agent","Appels","Appels/jour","Taux décroché","Leads joints","Conversions","Conv./joints","DMT (s)","Temps total (s)","Appels/heure active","Portefeuille ouvert","Rappels en retard"],...agentRows(period).map(r=>[r.a,r.calls,r.perDay.toFixed(1),pct(r.contacts,r.calls),r.reached,r.conv,pct(r.conv,r.reached),Math.round(r.aht),r.talk,r.prod.toFixed(1),r.assigned,r.late])]);

/* ---------- import ---------- */
let pending=[];
function parseCSV(txt){const d=txt.split("\n")[0].includes("\t")?"\t":(txt.split("\n")[0].split(";").length>txt.split("\n")[0].split(",").length?";":",");
 const rows=[];let row=[],f="",q=false;for(let i=0;i<txt.length;i++){const ch=txt[i];
  if(q){if(ch==='"'){if(txt[i+1]==='"'){f+='"';i++}else q=false}else f+=ch}
  else if(ch==='"'&&f==="")q=true;else if(ch===d){row.push(f);f=""}else if(ch==="\n"){row.push(f.replace(/\r$/,""));rows.push(row);row=[];f=""}else f+=ch}
 if(f||row.length){row.push(f);rows.push(row)}return rows.filter(r=>r.some(x=>x.trim()))}
$("#impFile").onchange=async e=>{const file=e.target.files[0];if(!file)return;const buf=new Uint8Array(await file.arrayBuffer());
 const enc=buf[0]===0xFF&&buf[1]===0xFE?"utf-16le":buf[0]===0xFE&&buf[1]===0xFF?"utf-16be":"utf-8";
 const txt=new TextDecoder(enc).decode(buf).replace(/^\uFEFF/,"");const rows=parseCSV(txt);const h=rows[0].map(x=>x.trim().toLowerCase());
 const col=(...n)=>h.findIndex(x=>n.includes(x));
 const ix={id:col("id"),t:col("created_time","date"),n:col("full_name","nom","name"),p:col("phone_number","téléphone","telephone","phone"),c:col("city","ville"),pl:col("platform"),ca:col("campaign_name"),as:col("adset_name"),ad:col("ad_name"),fo:col("form_name"),org:col("is_organic")};
 if(ix.p<0){$("#impPrev").textContent="Colonne téléphone introuvable dans ce fichier.";return}
 const byId=new Map(LEADS.map(l=>[l.metaId,l])),byPh=new Map(LEADS.filter(l=>l.phone).map(l=>[l.phone,l]));const fileId=new Map(),filePh=new Map();const dups=[];pending=[];
 const batch=file.name.replace(/\.[^.]+$/,"");
 for(const r of rows.slice(1)){const g=i=>i>=0?(r[i]||"").trim():"";const [ph,pq]=normPhone(g(ix.p));const mid=g(ix.id).replace(/^l:/,"")||("m"+Date.now()+Math.random().toString(36).slice(2,7));
  const ex=byId.get(mid)||(ph&&byPh.get(ph)),fx=fileId.get(mid)||(ph&&filePh.get(ph));
  if(ex||fx){dups.push({name:g(ix.n)||"Sans nom",phone:ph,t:g(ix.t),ex,fx,why:ex?(byId.get(mid)?"Même formulaire déjà importé":"Numéro déjà dans le CRM"):"En double dans ce fichier"});continue}
  fileId.set(mid,{name:g(ix.n)});if(ph)filePh.set(ph,{name:g(ix.n)});const [c,craw]=normCity(g(ix.c));
  const t=g(ix.t);pending.push({id:"l"+mid.replace(/[^\w-]/g,""),metaId:mid,created:t&&!isNaN(new Date(t))?new Date(t).toISOString():new Date().toISOString(),name:g(ix.n)||"Sans nom",phone:ph,phoneQ:pq,dup:false,city:c,cityRaw:craw,platform:g(ix.pl)||"fb",campaign:g(ix.ca),adset:g(ix.as),ad:g(ix.ad),form:g(ix.fo),organic:g(ix.org)==="true",batch,status:pq==="invalide"?"invalide":"nouveau",agent:"",attempts:0,calls:[],notes:"",callback:"",priority:"normale"})}
 $("#impPrev").innerHTML=`<b>${pending.length}</b> nouveaux leads prêts · ${dups.length} doublon(s) ignoré(s) · ${pending.filter(p=>p.phoneQ!=="ok").length} numéro(s) à vérifier`;$("#impGo").disabled=!pending.length;renderDups(dups)};
function renderDups(d){const box=$("#impDup");box.hidden=!d.length;if(!d.length){box.innerHTML="";return}
 box.innerHTML=`<h3 style="margin:0 0 6px">Doublons trouvés (${d.length})</h3><p class="small mut" style="margin:0 0 6px">Ces lignes ne seront pas importées. Cliquez sur un lead existant pour ouvrir sa fiche.</p><div class="scroll"><table class="stack"><thead><tr><th>Nom dans le fichier</th><th>Téléphone</th><th>Reçu le</th><th>Raison</th><th>Lead existant</th></tr></thead><tbody>`+
 d.map(x=>`<tr${x.ex?` class="click" data-id="${esc(x.ex.id)}"`:""}><td><b>${esc(x.name)}</b></td><td style="white-space:nowrap">${esc(x.phone||"—")}</td><td class="small">${x.t&&!isNaN(new Date(x.t))?fD(x.t):"—"}</td><td><span class="tag${x.ex?" warn":""}">${esc(x.why)}</span></td><td>${x.ex?`${esc(x.ex.name)} <span class="pill" style="--c:${STATUS[x.ex.status]?.[1]}">${esc(STATUS[x.ex.status]?.[0]||x.ex.status)}</span>${x.ex.agent?` <span class="small mut">· ${esc(x.ex.agent)}</span>`:""}`:`<span class="small mut">1re ligne : ${esc(x.fx?.name||"")}</span>`}</td></tr>`).join("")+`</tbody></table></div>`}
$("#impDup").addEventListener("click",e=>{const tr=e.target.closest("tr[data-id]");if(tr)openLead(tr.dataset.id)});
$("#impGo").onclick=async()=>{const b=$("#impGo");b.disabled=true;let i=0,fail=0;
 for(let k=0;k<pending.length;k+=200){const chunk=pending.slice(k,k+200).map(p=>({...toRow(p),id:p.id}));
  try{sbErr(await sb.from("leads").upsert(chunk,{onConflict:"id",ignoreDuplicates:true}));chunk.forEach(r=>{if(!LEADS.some(l=>l.id===r.id))LEADS.push(fromRow(r))});scheduleRender()}catch(e){fail+=chunk.length}
  i=Math.min(pending.length,k+200);$("#impPrev").textContent=`Import ${i}/${pending.length}…`}
 $("#impPrev").textContent=`Import terminé : ${i-fail} lead(s) ajoutés${fail?`, ${fail} échec(s)`:""}.`;pending=[];$("#impFile").value=""};

/* ---------- navigation ---------- */
const VIEWS=["tableau","file","leads","rappels","agents","donnees","reglages"];
function route(){let v=location.hash.slice(1);if(!VIEWS.includes(v)||(v==="reglages"&&ME&&!isMgr()))v="tableau";
 VIEWS.forEach(x=>$("#v-"+x).classList.toggle("on",x===v));document.querySelectorAll("#nav a").forEach(a=>a.classList.toggle("on",a.dataset.v===v));cur=v;renderView()}
let cur="tableau";
function renderView(){if(cur==="tableau")renderDash();else if(cur==="file")renderQueue();else if(cur==="leads")renderLeads();else if(cur==="agents")renderAgents()}
function renderAll(){fillSelects();renderRap();renderView()}
window.addEventListener("hashchange",route);

/* ---------- démarrage : connexion + temps réel ---------- */
applyBrand();route();
let raf=0,first=true;
function scheduleRender(){cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>{
 if($("#drawer").classList.contains("on")){fillSelects();renderRap();if(cur!=="file")renderView()}
 else if(cur==="file"&&qCur&&!first){fillSelects();renderRap();renderQueueList()}
 else renderAll();first=false})}
async function loadAll(){sync("","Chargement…");const all=[];
 for(let from=0;;from+=1000){const{data,error}=await sb.from("leads").select("*").range(from,from+999);if(error){sync("ko","Erreur : "+error.message);return}all.push(...data);if(data.length<1000)break}
 LEADS=all.map(fromRow);
 const c=await sb.from("config").select("data").eq("id","main").maybeSingle();if(c.data?.data)CFG={...CFG,...c.data.data,brand:CFG.brand};await loadBrand();
 sync("ok",`${LEADS.length} leads · synchronisé`);scheduleRender()}
function live(){sb.channel("crm").on("postgres_changes",{event:"*",schema:"public",table:"leads"},p=>{
  if(p.eventType==="DELETE"){LEADS=LEADS.filter(l=>l.id!==p.old.id)}else{const n=fromRow(p.new),i=LEADS.findIndex(l=>l.id===n.id);if(i<0)LEADS.push(n);else LEADS[i]=n}
  sync("ok",`${LEADS.length} leads · synchronisé`);scheduleRender()})
 .on("postgres_changes",{event:"*",schema:"public",table:"team"},async()=>{await loadTeam();const me=TEAM.find(t=>t.email.toLowerCase()===MYMAIL.toLowerCase());if(!me||!me.active){sb.auth.signOut();return}scheduleRender()})
 .on("postgres_changes",{event:"*",schema:"public",table:"config"},p=>{if(!p.new?.data)return;if(p.new.id==="brand")CFG={...CFG,brand:p.new.data};else CFG={...CFG,...p.new.data,brand:CFG.brand};scheduleRender()})
 .subscribe(s=>{if(s==="CHANNEL_ERROR"||s==="TIMED_OUT")sync("ko","Temps réel coupé, rechargez la page")})}
async function loadBrand(){try{const{data}=await sb.from("config").select("data").eq("id","brand").maybeSingle();if(data?.data){CFG={...CFG,brand:data.data};applyBrand()}}catch(e){}}
function restoreCall(){const s=readCallState();if(!s)return;if(!LEADS.some(l=>l.id===s.id)){clearCallState();return}
 openLead(s.id,s.start);toast("Appel en cours retrouvé : cliquez sur « Fin d'appel » quand vous raccrochez",4000)}
document.addEventListener("visibilitychange",()=>{if(document.visibilityState!=="visible"||!timer)return;
 const b=document.querySelector('#drawer.on [data-a="end"]')||document.querySelector('#qCard [data-a="end"]');
 if(b&&!b.disabled){b.classList.add("pulse");b.scrollIntoView({behavior:"smooth",block:"center"});toast("De retour ? Cliquez sur « Fin d'appel » quand vous avez raccroché",3500)}});
function showLogin(on){$("#login").hidden=!on;$("#app").hidden=on}
$("#loginForm").addEventListener("submit",async e=>{e.preventDefault();$("#loginMsg").textContent="Connexion…";
 const{error}=await sb.auth.signInWithPassword({email:$("#lEmail").value.trim(),password:$("#lPass").value});
 $("#loginMsg").textContent=error?"E-mail ou mot de passe incorrect.":""});
$("#logout").onclick=()=>sb.auth.signOut();
(async()=>{
 const C={...(window.CRM_CONFIG||{})};
 if(C.SUPABASE_URL)C.SUPABASE_URL=String(C.SUPABASE_URL).trim().replace(/\/(rest|auth)\/v1.*$/,"").replace(/\/+$/,"");
 if(C.SUPABASE_ANON_KEY)C.SUPABASE_ANON_KEY=String(C.SUPABASE_ANON_KEY).replace(/\s+/g,"");
 const cfgErr=!window.CRM_CONFIG?"Le fichier config.js est introuvable ou contient une erreur de syntaxe (guillemet ou virgule manquant). Ouvrez /config.js dans le navigateur pour vérifier."
 :(!C.SUPABASE_URL||/VOTRE/.test(C.SUPABASE_URL+C.SUPABASE_ANON_KEY))?"config.js contient encore les valeurs d'exemple : collez votre Project URL et votre clé anon Supabase, puis redéployez."
 :!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(C.SUPABASE_URL)?"SUPABASE_URL ne ressemble pas à une adresse Supabase (attendu : https://xxxx.supabase.co)."
 :!window.supabase?"La bibliothèque Supabase n'a pas pu se charger (réseau ou bloqueur de publicité). Rechargez la page ou essayez en navigation privée.":"";
 if(cfgErr){showLogin(true);$("#loginMsg").textContent=cfgErr;return}
 PUBKEY=C.SUPABASE_ANON_KEY;sb=window.supabase.createClient(C.SUPABASE_URL,C.SUPABASE_ANON_KEY);
 loadBrand();
 let started=false;
 const deny=msg=>{showLogin(true);$("#loginMsg").textContent=msg;if(!$("#lo2")){$("#loginForm").insertAdjacentHTML("beforeend",'<button type="button" id="lo2" style="margin-top:8px;width:100%">Changer de compte</button>');$("#lo2").onclick=()=>sb.auth.signOut()}};
 const go=async s=>{SESSION=s;if(!s){showLogin(true);return}if(started)return;started=true;MYMAIL=s.user.email||"";
  await loadTeam();const me=TEAM.find(t=>t.email.toLowerCase()===MYMAIL.toLowerCase());
  if(!me||!me.active){started=false;deny(me?"Ce compte a été désactivé. Contactez votre administrateur.":`Le compte ${MYMAIL} n'est pas autorisé. Demandez à l'administrateur de vous créer un compte.`);return}
  showLogin(false);route();loadAll().then(()=>{live();restoreCall()})};
 const{data}=await sb.auth.getSession();go(data.session);
 sb.auth.onAuthStateChange((_e,s)=>{if(!s&&started){location.reload()}else go(s)});
})();
function renderQueueList(){const q=queue();$("#qNext").innerHTML=q.filter(([l])=>!qCur||l.id!==qCur.id).slice(0,12).map(([l,w])=>`<li><b>${esc(l.name)}</b> <span class="tag">${esc(w)}</span><br><span class="small mut">${esc(l.phone)} · ${esc(l.city||"ville ?")} · reçu il y a ${ago(l.created)}</span></li>`).join("")||`<li class="mut">File vide.</li>`}
}
