// ===== CONFIGURACIÓN =====
const APP_VERSION='1.1.2'; // <-- cambia SOLO este número (formato 1.2.3) para publicar una versión nueva
const UPDATE_REPO='Gords22/goldnews'; // <-- tu usuario/repositorio de GitHub (público)
// =========================
const $=id=>document.getElementById(id),LS=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},SV=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
const KEYEV=/non-farm|cpi|fomc|federal funds|ppi|gdp|ism|pmi|retail sales|unemployment|jobless|pce|powell|fed chair|rate statement/i,INVERSE=/unemployment|jobless/i;
let events=[],price=null,evOk=true;
const httpRaw=async(url,opt={})=>{const C=window.Capacitor&&Capacitor.Plugins&&Capacitor.Plugins.CapacitorHttp;
 if(C&&Capacitor.isNativePlatform()){const r=await C.request({url,method:opt.method||'GET',headers:opt.headers||{},data:opt.body?JSON.parse(opt.body):undefined});return{status:r.status,data:r.data}}
 const r=await fetch(url,opt);let d=null;try{d=await r.json()}catch(e){}return{status:r.status,data:d}};
const http=async(url,opt)=>(await httpRaw(url,opt)).data;
const key=e=>e.title+e.date;
const num=s=>{if(s==null||s==='')return NaN;const m=String(s).replace(/,/g,'').match(/-?\d+(\.\d+)?/);if(!m)return NaN;let v=parseFloat(m[0]);if(/K/i.test(s))v*=1e3;if(/M/i.test(s))v*=1e6;if(/B/i.test(s))v*=1e9;return v};
const actOf=e=>LS('auto',{})[key(e)];
function ruleBias(e){const a=num(actOf(e)),f=num(e.forecast);if(isNaN(a)||isNaN(f))return null;const sur=(a-f)/(Math.abs(f)||1),dir=(INVERSE.test(e.title)?1:-1)*Math.sign(sur);return{dir,score:dir*Math.max(.5,Math.min(3,Math.round(Math.abs(sur)*20)/2))}}
const lbl=d=>d>0?'<span class="up">ALCISTA ▲</span>':d<0?'<span class="dn">BAJISTA ▼</span>':'NEUTRAL';
function agg(){const d=events.map(e=>({e,b:ruleBias(e)})).filter(x=>x.b&&x.e.t>Date.now()-864e5);const s=d.reduce((a,x)=>a+x.b.score,0);return{s,n:d.length,dir:Math.sign(s)}}

// ---- Noticias (calendario) ----
const FF=['https://nfs.faireconomy.media','https://cdn-nfs.faireconomy.media'];
async function loadEvents(){let all=[],ok=false;
 for(const w of['thisweek','nextweek'])for(const h of FF){try{const d=await http(`${h}/ff_calendar_${w}.json?t=${Math.floor(Date.now()/6e4)}`);if(Array.isArray(d)&&d.length){all=all.concat(d);ok=true;break}}catch(e){}}
 if(ok){SV('ev',all);SV('evT',Date.now())}else all=LS('ev',[]);evOk=ok;
 events=all.filter(e=>e.country==='USD'&&e.impact==='High'&&KEYEV.test(e.title)).map(e=>({...e,t:new Date(e.date).getTime()})).sort((a,b)=>a.t-b.t)}

// ---- Datos reales automáticos (BLS, fuente oficial gratuita) ----
const BLS=[[/^non-farm employment change/i,'CES0000000001','diffK'],[/^unemployment rate/i,'LNS14000000','lvl'],[/^cpi m\/m/i,'CUSR0000SA0','mom'],[/^core cpi m\/m/i,'CUSR0000SA0L1E','mom'],[/^cpi y\/y/i,'CUUR0000SA0','yoy'],[/^core cpi y\/y/i,'CUUR0000SA0L1E','yoy'],[/^ppi m\/m/i,'WPSFD4','mom'],[/^core ppi m\/m/i,'WPSFD4131','mom']];
const blsMap=e=>{const m=BLS.find(x=>x[0].test(e.title));return m?{id:m[1],k:m[2]}:null};
function blsVal(rows,k,ref){const by={};rows.forEach(r=>{if(/^M(0[1-9]|1[0-2])$/.test(r.period)&&!isNaN(parseFloat(r.value)))by[r.year+'-'+r.period.slice(1)]=parseFloat(r.value)});
 const K=(y,m)=>y+'-'+String(m).padStart(2,'0'),cur=by[K(ref.y,ref.m)];if(cur==null)return null;if(k==='lvl')return cur.toFixed(1)+'%';
 const pr=ref.m===1?by[K(ref.y-1,12)]:by[K(ref.y,ref.m-1)];
 if(k==='diffK')return pr==null?null:Math.round(cur-pr)+'K';
 if(k==='mom')return pr==null?null:((cur/pr-1)*100).toFixed(1)+'%';
 if(k==='yoy'){const y=by[K(ref.y-1,ref.m)];return y==null?null:((cur/y-1)*100).toFixed(1)+'%'}return null}
async function checkActuals(){const A=LS('auto',{}),now=Date.now();
 const due=events.filter(e=>e.t<=now&&e.t>now-48*36e5&&A[key(e)]==null).map(e=>({e,m:blsMap(e)})).filter(x=>x.m);if(!due.length)return;
 const age=now-Math.min(...due.map(x=>x.e.t));if(now-LS('blsT',0)<(age<12e5?12e4:18e5))return;SV('blsT',now);
 try{const yr=new Date().getFullYear(),d=await http('https://api.bls.gov/publicAPI/v1/timeseries/data/',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({seriesid:[...new Set(due.map(x=>x.m.id))],startyear:String(yr-1),endyear:String(yr)})});
  const S={};((d&&d.Results&&d.Results.series)||[]).forEach(s=>S[s.seriesID]=s.data);let ch=false;
  for(const{e,m}of due){const[Y,M]=e.date.slice(0,7).split('-').map(Number),ref=M===1?{y:Y-1,m:12}:{y:Y,m:M-1},v=S[m.id]&&blsVal(S[m.id],m.k,ref);if(v){A[key(e)]=v;ch=true}}
  if(ch){SV('auto',A);renderAll()}}catch(e){}}

// ---- Precio ----
async function loadPrice(){try{const d=await http('https://api.gold-api.com/price/XAU');if(d&&d.price){price=d.price;SV('lp',price)}else throw 0}catch(e){price=LS('lp',null)}
 if(price){$('px').textContent=price.toFixed(2);if(LS('openDay','')!==new Date().toDateString()){SV('open',price);SV('openDay',new Date().toDateString())}
 const dd=price-LS('open',price);$('chg').innerHTML=`<span class="${dd>=0?'up':'dn'}">${dd>=0?'▲':'▼'} ${Math.abs(dd).toFixed(2)} hoy</span>`}}

// ---- Tendencia (velas XAU/USD de Yahoo Finance; respaldo PAXG/USDT de Binance) ----
const TFS=['1m','5m','15m','1h'],MK={},MS={},YF={'1m':['1m','1d'],'5m':['5m','5d'],'15m':['15m','5d'],'1h':['60m','1mo']},BH=['https://data-api.binance.vision','https://api.binance.com'];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const ema=(a,p)=>{const k=2/(p+1);let e=a[0];const o=[e];for(let i=1;i<a.length;i++){e=a[i]*k+e*(1-k);o.push(e)}return o};
const rsi=(c,p=14)=>{let g=0,l=0;for(let i=1;i<=p;i++){const d=c[i]-c[i-1];d>0?g+=d:l-=d}g/=p;l/=p;for(let i=p+1;i<c.length;i++){const d=c[i]-c[i-1];g=(g*(p-1)+(d>0?d:0))/p;l=(l*(p-1)+(d<0?-d:0))/p}return l===0?100:100-100/(1+g/l)};
const atr=(C,p=14)=>{let s=0;for(let i=C.length-p;i<C.length;i++){const x=C[i],pc=C[i-1].c;s+=Math.max(x.h-x.l,Math.abs(x.h-pc),Math.abs(x.l-pc))}return s/p};
function analyze(C){if(!C||C.length<55)return null;const c=C.map(x=>x.c),e9=ema(c,9),e21=ema(c,21),e50=ema(c,50),l=c.length-1,p=c[l],a=atr(C)||1e-9,r=rsi(c);
 const slope=(e21[l]-e21[l-5])/a,mom=(c[l]-c[l-3])/a;
 let sc=(e9[l]>e21[l]?25:-25)+(p>e50[l]?20:-20)+(e21[l]>e50[l]?15:-15)+clamp(slope*30,-20,20)+clamp(mom*10,-10,10)+(r>55?10:r<45?-10:0);sc=Math.round(clamp(sc,-100,100));
 const flat=Math.abs(e9[l]-e21[l])<.2*a&&Math.abs(slope)<.3;return{st:flat?'lat':sc>=25?'up':sc<=-25?'dn':'lat',sc,rsi:r}}
const TC={up:['ALCISTA','var(--up)'],dn:['BAJISTA','var(--dn)'],lat:['LATERAL','#fff']};
function trendSummary(){const o={};for(const tf of TFS){const a=analyze(MK[tf]);if(a)o[tf]={tendencia:a.st==='up'?'alcista':a.st==='dn'?'bajista':'lateral',puntaje:a.sc,rsi:Math.round(a.rsi)}}return o}
async function yahoo(tf){const[iv,rg]=YF[tf],d=await http(`https://query1.finance.yahoo.com/v8/finance/chart/XAUUSD=X?interval=${iv}&range=${rg}`,{headers:{'User-Agent':'Mozilla/5.0'}}),r=d.chart.result[0],q=r.indicators.quote[0],C=[];
 r.timestamp.forEach((t,i)=>{if(q.close[i]!=null&&q.open[i]!=null&&q.high[i]!=null&&q.low[i]!=null)C.push({t:t*1e3,o:q.open[i],h:q.high[i],l:q.low[i],c:q.close[i]})});return C.slice(-200)}
async function binance(tf){for(const h of BH){try{const d=await http(`${h}/api/v3/klines?symbol=PAXGUSDT&interval=${tf}&limit=200`);if(Array.isArray(d)&&d.length)return d.map(k=>({t:k[0],o:+k[1],h:+k[2],l:+k[3],c:+k[4]}))}catch(e){}}return[]}
async function loadTrends(){let ok=0;for(const tf of TFS){let C=[],src='Yahoo Finance XAU/USD';try{C=await yahoo(tf)}catch(e){C=[]}
  if(C.length<55){C=await binance(tf);src='Binance PAXG/USDT (respaldo)'}
  if(C.length>=55){MK[tf]=C;MS[tf]=src;ok++}}
 SV('trT',ok?Date.now():LS('trT',0));window.trFail=!ok;renderTrend();renderSig()}
function renderTrend(){const el=$('mkt');if(!el)return;
 if(window.trFail&&!MK['5m']){el.innerHTML='<div class="glass"><div class="err"><b>Sin datos de mercado</b>No se pudo cargar la tendencia. Revisa tu internet e inténtalo de nuevo.</div><button onclick="loadTrends()">Reintentar</button></div>';return}
 if(!MK['5m']){el.innerHTML='<div class="glass mu">Calculando tendencia...</div>';return}
 const last=MK['5m'][MK['5m'].length-1].t,closed=Date.now()-last>45*6e4;
 el.innerHTML=`<div class="glass"><b>Tendencia XAU/USD</b>${closed?'<div class="mu" style="margin-top:6px">Mercado cerrado o sin datos recientes: se muestra la última tendencia disponible.</div>':''}
 ${TFS.map(tf=>{const a=analyze(MK[tf]);if(!a)return`<div class="row" style="margin-top:14px"><span>${tf}</span><span class="mu">calculando...</span></div>`;const[t,c]=TC[a.st];return`<div class="row" style="margin-top:14px"><span style="font-weight:700;width:34px">${tf}</span><span class="mu">RSI ${Math.round(a.rsi)} · puntaje ${a.sc>0?'+':''}${a.sc}</span><b style="color:${c};font-size:17px">${t}</b></div>`}).join('')}</div>
 <div class="glass mu">Combina cruce de EMA 9/21/50, pendiente, momentum y RSI. Se actualiza cada minuto.<br>Fuente: ${MS['5m']||'-'} · actualizado ${new Date(LS('trT',Date.now())).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</div>`}
const trendTag=tf=>{const a=analyze(MK[tf]);if(!a)return'<span class="mu">calculando...</span>';const[t,c]=TC[a.st];return`<b style="color:${c}">${t}</b>`};
function trendCard(g){const a=analyze(MK['15m']);let al='';if(a&&g.n&&g.dir){const same=(g.dir>0&&a.st==='up')||(g.dir<0&&a.st==='dn');al=same?'Noticias y tendencia de 15m coinciden: señal más fuerte.':a.st==='lat'?'Tendencia de 15m lateral: espera confirmación.':'Noticias y tendencia de 15m se contradicen: precaución.'}
 return`<div class="glass"><b>Tendencia en vivo</b>${['5m','15m','1h'].map(t=>`<div class="row" style="margin-top:10px"><span style="font-weight:700">${t}</span>${trendTag(t)}</div>`).join('')}${al?`<div class="mu" style="margin-top:12px">${al}</div>`:''}</div>`}

// ---- Pantallas ----
function renderCal(){const sod=new Date();sod.setHours(0,0,0,0);const list=events.filter(e=>e.t>=sod.getTime()).slice(0,25),nx=events.find(e=>e.t>Date.now()),now=Date.now();
 $('cal').innerHTML=(evOk?'':'<div class="glass"><div class="err"><b>Noticias sin actualizar</b>No se pudo conectar con el calendario. Se muestran los últimos datos guardados; revisa tu internet.</div></div>')+
 (nx?`<div class="glass"><div class="row"><span class="mu">PRÓXIMA NOTICIA</span><span class="chip">HIGH</span></div><b style="font-size:19px">${nx.title}</b><div class="cd" id="cd">--</div></div>`:'')+
 list.map(e=>{const b=ruleBias(e),a=actOf(e),past=e.t<=now,m=blsMap(e);
 const real=a?`<b>${a}</b>`:past?`<span class="mu">${m?'esperando publicación...':'sin dato automático'}</span>`:'<span class="mu">pendiente</span>';
 return`<div class="glass${past?' past':''}"><div class="row"><b>${e.title}</b><span class="chip">HIGH</span></div>
 <div class="mu">${new Date(e.t).toLocaleString([],{weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</div>
 <div class="row" style="margin-top:10px"><div><div class="mu">Previo</div><b>${e.previous||'-'}</b></div><div><div class="mu">Consenso</div><b>${e.forecast||'-'}</b></div><div><div class="mu">Real</div>${real}</div></div>
 ${b?`<div style="margin-top:10px;font-weight:800">${lbl(b.dir)}</div>`:''}</div>`}).join('')||'<div class="glass mu">No hay más noticias de alto impacto USD esta semana. El calendario de la semana siguiente se publica hacia el fin de semana y aparecerá aquí solo.</div>'}

function renderBias(){const g=agg(),ang=Math.max(-3,Math.min(3,g.s))/3*80;
 $('bias').innerHTML=`<div class="glass"><b>Sesgo del oro</b>
 <svg class="gauge" viewBox="0 0 300 170"><defs><linearGradient id="gg" x1="0" x2="1"><stop offset="0" stop-color="#ff5d73"/><stop offset=".5" stop-color="#f5c451"/><stop offset="1" stop-color="#2ee59d"/></linearGradient></defs>
 <path d="M30 150A120 120 0 0 1 270 150" fill="none" stroke="url(#gg)" stroke-width="22" stroke-linecap="round"/>
 <g id="needle" style="transform:rotate(${ang}deg)"><line x1="150" y1="150" x2="150" y2="52" stroke="#fff" stroke-width="5" stroke-linecap="round"/><circle cx="150" cy="150" r="10" fill="#fff"/></g>
 <text x="30" y="168" fill="#8da2b8" font-size="12">BAJISTA</text><text x="222" y="168" fill="#8da2b8" font-size="12">ALCISTA</text></svg>
 <div class="big">${g.n?lbl(g.dir):'<span class="mu">Esperando datos</span>'}</div>
 <div class="mu" style="text-align:center">${g.n?`Basado en ${g.n} noticia(s) con dato real`:'Se calcula solo cuando se publican los datos de las noticias.'}</div></div>
 <div class="glass"><b>Análisis IA</b>${LS('ck','')?`<button onclick="runAI()">Analizar con IA</button><div id="aiout" class="mu" style="white-space:pre-wrap;margin-top:10px">${LS('aiout','')}</div>`:'<div class="mu" style="margin-top:8px">Añade tu clave en la pestaña API para activar el análisis.</div>'}</div>`}

// ---- IA y errores (en plural) ----
const GEMINI_MODELS=['gemini-3.8-flash','gemini-2.5-flash'];
function aiErr(prov,status,data,thrown){const n=prov==='gemini'?'Gemini':'Claude',raw=JSON.stringify(data||'').toLowerCase();let t,m;
 if(thrown){t='Sin conexión';m='No se pudo contactar con '+n+'. Revisa tu internet e inténtalo de nuevo.'}
 else if(status===401||/api key not valid|api_key_invalid|invalid x-api-key|authentication_error|invalid api key/.test(raw)){t='Clave API no válida';m='La clave de '+n+' es incorrecta o fue revocada. Revísala en la pestaña API.'}
 else if(status===403||/permission/.test(raw)){t='Acceso denegado';m='Tu clave no tiene permiso para usar este servicio. Verifica que esté activa y habilitada.'}
 else if(/credit balance|billing/.test(raw)){t='Sin saldo';m='Tu cuenta de '+n+' no tiene crédito disponible. Recarga saldo o usa otra clave.'}
 else if(status===429||/quota|rate.?limit|resource_exhausted/.test(raw)){t='Límite de uso alcanzado';m='Superaste el límite de consultas de tu clave. Espera unos minutos e inténtalo otra vez.'}
 else if(status===404||/not.?found|no longer available/.test(raw)){t='Modelo no disponible';m='El modelo de IA fue retirado o cambió de nombre. Actualiza la app para continuar.'}
 else if(status>=500||/overloaded/.test(raw)){t='Servicio saturado';m=n+' tiene alta demanda en este momento. Inténtalo en unos minutos.'}
 else if(status===400){t='Solicitud rechazada';m='El servicio no aceptó la consulta. Verifica tu clave e inténtalo de nuevo.'}
 else{t='Error inesperado';m='No se pudo completar el análisis. Inténtalo de nuevo.'}
 return{t,m}}
async function callAI(sys,usr,max,allowEmpty){const prov=LS('pv','claude'),k=LS('ck','');if(!k)throw{t:'Falta la clave',m:'Añade tu clave API en la pestaña API.'};let res;
 try{if(prov==='gemini'){for(const mod of GEMINI_MODELS){res=await httpRaw(`https://generativelanguage.googleapis.com/v1beta/models/${mod}:generateContent`,{method:'POST',headers:{'content-type':'application/json','x-goog-api-key':k},body:JSON.stringify({systemInstruction:{parts:[{text:sys}]},contents:[{role:'user',parts:[{text:usr}]}],generationConfig:{maxOutputTokens:max}})});if(res.status!==404)break}}
 else res=await httpRaw('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'content-type':'application/json','x-api-key':k,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'},body:JSON.stringify({model:'claude-sonnet-4-6',max_tokens:max,system:sys,messages:[{role:'user',content:usr}]})})}
 catch(e){throw aiErr(prov,0,null,true)}
 if(res.status<200||res.status>=300)throw aiErr(prov,res.status,res.data);
 const d=res.data||{},text=prov==='gemini'?(d.candidates?.[0]?.content?.parts||[]).map(p=>p.text||'').join(''):(d.content||[]).map(c=>c.text||'').join('');
 if(!text.trim()&&!allowEmpty)throw{t:'Sin respuesta',m:'La IA no devolvió contenido. Inténtalo de nuevo en unos segundos.'};return text}
const showErr=(el,e)=>{const x=e&&e.t?e:{t:'Error inesperado',m:'No se pudo completar la operación. Inténtalo de nuevo.'};el.innerHTML=`<div class="err"><b>${x.t}</b>${x.m}</div>`};
async function runAI(){const out=$('aiout');out.className='mu';out.textContent='Analizando...';
 const ev=events.filter(e=>Math.abs(e.t-Date.now())<864e5*2).map(e=>({t:e.title,fecha:e.date,previo:e.previous,consenso:e.forecast,real:actOf(e)||null}));
 const sys='Eres analista macro de oro (XAUUSD). Responde en español, máximo 120 palabras: sesgo (ALCISTA/BAJISTA/NEUTRAL), confianza (baja/media/alta), razón breve y riesgo clave. Sin asegurar resultados.',usr=`Precio XAUUSD: ${price}. Eventos USD: ${JSON.stringify(ev)}. Tendencia técnica en vivo: ${JSON.stringify(trendSummary())}`;
 try{const t=await callAI(sys,usr,600);SV('aiout',t);out.className='mu';out.style.whiteSpace='pre-wrap';out.textContent=t}catch(e){showErr(out,e)}}

function renderSig(){const g=agg(),sw=Math.abs(g.s)>=2&&price;
 $('sig').innerHTML=trendCard(g)+`<div class="glass"><b>Dirección XAUUSD hoy</b><div class="big" style="margin-top:10px">${g.n?lbl(g.dir):'<span class="mu">Esperando datos</span>'}</div><div class="mu" style="text-align:center">Se calcula con las noticias que ya tienen dato real.</div></div>
 <div class="glass"><b>Signal Swing</b><div class="mu">No es diaria: solo con sesgo fuerte. 1 pip = 0.10 USD.</div>
 ${sw?(()=>{const d=g.dir;return`<div style="margin-top:12px;font-size:17px;line-height:1.7"><b class="${d>0?'up':'dn'}" style="font-size:24px">${d>0?'BUY':'SELL'}</b> @ ${price.toFixed(2)}<br>SL ${(price-d*20).toFixed(2)} (200 pips)<br>TP ${(price+d*40).toFixed(2)} (400 pips) · R:R 1:2</div>`})():'<div style="margin-top:12px">Sin señal por ahora.</div>'}</div>`}
async function saveKey(){const v=$('key').value.trim(),o=$('ks');if(!v){showErr(o,{t:'Campo vacío',m:'Pega tu clave API antes de guardar.'});return}
 SV('ck',v);SV('pv',$('prov').value);$('key').value='';o.innerHTML='<div class="mu">Verificando clave...</div>';
 try{await callAI('Responde solo: OK','ping',50,true);o.innerHTML='<div class="okm">Clave verificada correctamente</div>'}catch(e){showErr(o,e)}renderAll()}

// ---- Alertas ----
const LN=()=>window.Capacitor&&Capacitor.Plugins&&Capacitor.Plugins.LocalNotifications;
const CH={id:'noticias',name:'Alertas de noticias',description:'Aviso antes de cada noticia de alto impacto',importance:5,visibility:1,vibration:true};
async function enableAlerts(){const L=LN();if(!L){$('am').textContent='Las alertas solo funcionan en la app Android.';return}
 const r=await L.requestPermissions();if(r.display!=='granted'){$('am').textContent='Permiso denegado. Actívalo en los ajustes del teléfono.';return}
 try{const s=await L.checkExactNotificationSetting();if(s&&s.exact_alarm==='denied'){$('am').textContent='Permite las alarmas exactas para que los avisos lleguen a tiempo.';await L.changeExactNotificationSetting();return}}catch(e){}
 $('am').textContent='Alertas activadas';scheduleAlerts()}
async function scheduleAlerts(){const L=LN();if(!L)return;try{const p=await L.checkPermissions();if(p.display!=='granted')return;
 try{await L.createChannel(CH)}catch(e){}
 const pend=await L.getPending();if(pend.notifications.length)await L.cancel({notifications:pend.notifications});
 const ns=events.filter(e=>e.t-9e5>Date.now()).slice(0,60).map((e,i)=>({id:i+1,title:e.title+' en 15 min',body:'Alto impacto USD · volatilidad en XAUUSD',channelId:CH.id,schedule:{at:new Date(e.t-9e5),allowWhileIdle:true}}));if(ns.length)await L.schedule({notifications:ns})}catch(e){}}

// ---- Actualizaciones: la versión la define APP_VERSION (arriba) ----
const verCode=v=>{const p=String(v).replace(/^v/,'').split('.').map(Number);return(p[0]||0)*10000+(p[1]||0)*100+(p[2]||0)};
let curBuild=verCode(APP_VERSION);
function initVersion(){$('ver').textContent='Versión instalada: '+APP_VERSION;checkUpdate()}
async function checkUpdate(manual){const o=$('um');if(manual)o.innerHTML='<div class="mu">Buscando...</div>';
 try{if(!(window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform())){if(manual)o.innerHTML='<div class="mu">Las actualizaciones solo aplican en la app Android.</div>';return}
  const r=await http('https://api.github.com/repos/'+UPDATE_REPO+'/releases/latest');
  if(!r||!r.tag_name){if(manual)showErr(o,{t:'Sin información',m:'No se encontró ninguna versión publicada. Revisa la configuración del repositorio.'});return}
  const a=(r.assets||[]).find(x=>/\.apk$/i.test(x.name));
  if(verCode(r.tag_name)>curBuild&&a){$('upd').innerHTML=`<div class="upd"><div><b>Nueva versión ${r.tag_name.replace(/^v/,'')}</b><span>Descarga e instala para actualizar</span></div><a href="${a.browser_download_url}" target="_blank" rel="noopener">Actualizar</a></div>`;if(manual)o.innerHTML='<div class="okm">Hay una versión nueva disponible</div>'}
  else{$('upd').innerHTML='';if(manual)o.innerHTML='<div class="okm">Ya tienes la última versión</div>'}}
 catch(e){if(manual)showErr(o,{t:'Sin conexión',m:'No se pudo consultar las actualizaciones. Revisa tu internet.'})}}

function renderAll(){renderCal();renderBias();renderSig();renderTrend()}
setInterval(()=>{const nx=events.find(e=>e.t>Date.now()),c=$('cd');if(!nx||!c)return;const s=Math.floor((nx.t-Date.now())/1e3),d=Math.floor(s/86400);c.textContent=(d?d+'d ':'')+String(Math.floor(s%86400/3600)).padStart(2,'0')+':'+String(Math.floor(s%3600/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')},1000);
document.querySelectorAll('nav a').forEach(a=>a.onclick=()=>{document.querySelectorAll('nav a,.tab').forEach(x=>x.classList.remove('on'));a.classList.add('on');$('t-'+a.dataset.t).classList.add('on')});
$('prov').value=LS('pv','claude');
// ---- Ciclo: todo se refresca cada minuto ----
let tk=0;
async function cycle(){tk++;await Promise.allSettled([loadPrice(),loadTrends()]);if(tk%5===1){await loadEvents();scheduleAlerts()}await checkActuals();renderAll()}
events=LS('ev',[]).filter(e=>e.country==='USD'&&e.impact==='High'&&KEYEV.test(e.title)).map(e=>({...e,t:new Date(e.date).getTime()})).sort((a,b)=>a.t-b.t);
renderAll();initVersion();cycle();setInterval(cycle,6e4);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){tk=0;cycle()}});