const OWNER="alhakamik@gmail.com",JOIN=new URL("../join/",location.href).href.split("?")[0];
firebase.initializeApp(firebaseConfig);
const fs=firebase.firestore(),DEL=firebase.firestore.FieldValue.delete(),NOW=()=>firebase.firestore.FieldValue.serverTimestamp();
try{fs.enablePersistence({synchronizeTabs:true}).catch(()=>{})}catch(e){}
const COL={items:"plan_items",people:"plan_people",money:"plan_money"};
let S={items:null,people:null,money:null},cfg=null,tab="home",hist=[],subs=[],live={},lastDay=today();
const ts=v=>v&&v.toMillis?v.toMillis():v?Date.now()+1e6:0;
const list=k=>Object.entries(S[k]||{}).map(([id,d])=>Object.assign({},d,{id}));
const paid=m=>(m.pays||[]).reduce((a,p)=>a+p.a,0);
const left=m=>Math.max(0,(m.t||0)-paid(m));
const money=()=>list("money").map(m=>Object.assign(m,{done:m.t>0&&left(m)===0})).sort(bySoon);
const items=k=>list("items").filter(x=>!k||x.k===k).sort(bySoon);
const who=x=>x.o?(S.people[x.o]?S.people[x.o].name:x.on||""):"";
const phone=x=>x.o&&S.people[x.o]?S.people[x.o].phone:"";
const cnt=(a,s)=>a.filter(x=>state(x)===s).length;

/* كل خطوة تُنفَّذ دفعة واحدة وتُحفظ عكسها للتراجع. op: {c,id,set|patch|del} */
function inverse(ops){return ops.map(o=>{const old=(S[o.c]||{})[o.id];
  if(o.patch){const p={};for(const k in o.patch)p[k]=old&&old[k]!==undefined?old[k]:DEL;return {c:o.c,id:o.id,patch:p}}
  return old?{c:o.c,id:o.id,set:old}:{c:o.c,id:o.id,del:true}}).reverse()}
function commit(ops){const b=fs.batch();for(const o of ops){const r=fs.collection(COL[o.c]).doc(o.id);o.set?b.set(r,o.set):o.patch?b.update(r,o.patch):b.delete(r)}return b.commit()}
function act(msg,ops){const inv=inverse(ops);const h={msg,inv};hist.push(h);undoBtn();
  commit(ops).catch(e=>{hist=hist.filter(x=>x!==h);undoBtn();toast(errTxt(e),true)});
  toast(msg+(navigator.onLine?"":"، وسيُحفظ عند عودة الإنترنت"),false,undo)}
function undo(){const h=hist.pop();undoBtn();if(!h)return;commit(h.inv).then(()=>{},e=>toast(errTxt(e),true));toast("أُعيد كما كان: "+h.msg)}
function undoBtn(){const b=$("undo");b.disabled=!hist.length;b.innerHTML=ic("undo")+" تراجع";b.title=hist.length?"يعيد آخر خطوة: "+hist[hist.length-1].msg:"لا خطوة للتراجع عنها"}
const newId=p=>p+Date.now().toString(36)+Math.random().toString(36).slice(2,6);

/* ---------- العرض ---------- */
const B=(cls,attr,icon,txt,tip)=>`<button class="btn ${cls}" ${attr} title="${tip}">${ic(icon)}<span>${txt}</span></button>`;
function row(x){const s=state(x),w=who(x),i=`data-id="${esc(x.id)}"`;
  const meta=[x.q||(x.k==="n"?"الكمية ناقصة":""),x.due?dtxt(x.due)+(x.sug?" (مقترح)":""):""].filter(Boolean).map(esc).join("، ");
  return `<div class="it ${s}"><div class="tx"><div class="nm">${esc(x.n)}${sideTag(x)}</div><div>${meta}</div><div>${w?ic("user")+" "+esc(w):"بلا مسؤول"}</div><div class="stt">${s==="late"?ic("warn")+" ":s==="done"?ic("done")+" ":""}${when(x)}</div></div>
  <div class="bt${x.done?" b2":""}">${x.done?B("b-und",`data-a="un" ${i}`,"undo","لم يتم","يعيد البند إلى غير المنجز"):
    B("",`data-a="ok" ${i}`,"check","تم","يسجّل البند منجزًا")+(w?B("b-wa",`data-a="wa" ${i}`,"wa","ذكّره","يفتح واتساب برسالة تذكير جاهزة"):B("b-nav",`data-a="as" ${i}`,"user","وكّل","يختار من يتولى البند"))+B("b-cal",`data-a="cal" ${i}`,"cal","تقويم","يضيف الموعد إلى تقويم جوالك فيرنّ")}${B("b-edit",`data-a="ed" ${i}`,"edit","تعديل","يغيّر الاسم والكمية والموعد والمسؤول")}</div></div>`}
function mrow(m){const s=m.t>0?state(m):"next",i=`data-id="${esc(m.id)}"`;
  return `<div class="it ${s}"><div class="tx"><div class="nm">${esc(m.n)}</div><div>${m.t>0?`المتوقع ${num(m.t)}، المدفوع ${num(paid(m))} ريال`:"المبلغ غير مسجّل"+(paid(m)?`، المدفوع ${num(paid(m))} ريال`:"")}</div>${m.t>0&&!m.done?`<div style="font-weight:700">الباقي ${num(left(m))} ريال</div>`:""}<div class="stt">${m.done?ic("done")+" سُدّد كاملًا":m.due?(s==="late"?ic("warn")+" ":"")+when(m)+"، "+dtxt(m.due):"بلا موعد سداد"}</div></div>
  <div class="bt b2">${B("",`data-a="pay" ${i}`,"cash","سجّل دفعة","يضيف مبلغًا دفعته")}${B("b-edit",`data-a="med" ${i}`,"edit","تعديل","يغيّر المبلغ والموعد")}</div></div>`}
const GR=[["late","warn","متأخر، يحتاج تدخلك الآن"],["soon","clock","اليوم وغدًا"],["next","date","قادم"],["done","done","أُنجز"]];
function groups(a,only,fn){return GR.filter(g=>!only||only.includes(g[0])).map(g=>{const r=a.filter(x=>(x.t===0?"next":state(x))===g[0]);return r.length?`<div class="hd ${g[0]}">${ic(g[1])}<span>${g[2]} (${r.length})</span></div>`+r.map(fn||(x=>x.k?row(x):mrow(x))).join(""):""}).join("")}
const bar=(n,p,t)=>`<div style="margin-top:12px"><div class="sp"><b>${n}</b><span>${t}</span></div><div class="br"><div style="width:${p}%"></div></div></div>`;
const stats=(a,m)=>`<div class="sts">${[["late","متأخر"],["soon","اليوم وغدًا"],["next","قادم"],["done","أُنجز"]].map(([s,t])=>{const c=cnt(a,s)+(s==="late"||s==="soon"?cnt(m,s):0);return `<div class="${s}${s==="late"&&c?" has":""}"><b>${c}</b>${t}</div>`}).join("")}</div>`;
function home(){const a=items(),T=items("t"),N=items("n"),M=money().filter(m=>m.t>0),d=a.filter(x=>x.done).length,due=a.filter(x=>x.due&&gap(x.due)<=0).length,e=d-due,ML=M.filter(m=>!m.done),l=cnt(a,"late")+cnt(ML,"late");
  const mt=M.reduce((s,m)=>s+m.t,0),mp=M.reduce((s,m)=>s+Math.min(m.t,paid(m)),0),noO=a.filter(x=>!x.o&&!x.done).length,noQ=N.filter(x=>!x.q&&!x.done).length;
  const good=!a.length?"أضف أول مهمة لتبدأ":d===a.length?"اكتملت كل الترتيبات، ما شاء الله":e>0?`المنجز يسبق المطلوب حتى اليوم بـ ${e}`:e===0?(due?"أُنجز كل ما هو مطلوب حتى اليوم":"لا شيء مستحق حتى اليوم"):`يبقى ${-e} للحاق بالمطلوب حتى اليوم`;
  let h=`<div class="card fx">${ring(pct(a),innerWidth<640?126:160,innerWidth<640?30:37)}<div style="flex:1 1 150px"><div class="big">أُنجز ${d} من ${a.length}</div><div>${good}</div><div class="stt" ${l?'style="color:#8E1B13"':""}>${l?ic("warn")+" متأخر: "+l:ic("done")+" لا متأخرات"}</div></div></div>`+stats(a,ML);
  h+=groups(a.concat(M.filter(m=>!m.done)).sort(bySoon),["late","soon"]);
  h+=`<div class="two"><div class="card"><h2>${ic("star")} الإنجاز في كل قسم</h2>${bar("المهام",pct(T),T.filter(x=>x.done).length+" من "+T.length)}${bar("الاحتياجات",pct(N),N.filter(x=>x.done).length+" من "+N.length)}${mt?bar("السداد",Math.round(mp/mt*100),num(mp)+" من "+num(mt)+" ريال"):""}</div>`;
  const f=a.filter(x=>x.done).sort((p,q)=>ts(q.doneAt)-ts(p.doneAt)).slice(0,6);
  h+=`<div class="card"><h2>${ic("done")} أحدث ما أُنجز</h2>${f.length?f.map(x=>`<div style="margin-top:9px">${ic("check")} <b>${esc(x.n)}</b>${sideTag(x)}${who(x)?"، "+esc(who(x)):""}</div>`).join(""):'<div style="margin-top:8px">لم يُنجز شيء بعد، وأول «تم» سيظهر هنا</div>'}</div></div>`;
  if(noO||noQ)h+=`<div class="card sand"><h2>${ic("hand")} ينقصها إكمال</h2>${noO?`<div class="sp" style="margin-top:10px"><span>بنود بلا مسؤول: <b>${noO}</b></span><button class="btn b-nav" data-go="people">${ic("link")} أرسل رابط التسجيل</button></div>`:""}${noQ?`<div class="sp" style="margin-top:10px"><span>احتياجات بلا كمية: <b>${noQ}</b></span><button class="btn b-nav" data-go="n">${ic("cart")} أكمل الكميات</button></div>`:""}</div>`;
  return h}
function listTab(k){const a=items(k),sg=a.filter(x=>x.sug&&!x.done).length;
  return `<div class="card sp"><h2>${ic(k==="t"?"list":"cart")} ${k==="t"?"المهام":"الاحتياجات"}: أُنجز ${a.filter(x=>x.done).length} من ${a.length}</h2><button class="btn" data-a="new" data-k="${k}">${ic("plus")} ${k==="t"?"أضف مهمة":"أضف احتياجًا"}</button></div>`+
  (sg?`<div class="card sand sp"><span>${k==="t"?"المهام والمواعيد":"المواعيد"} التي بجانبها «مقترح» مبدئية، عدّلها أو اعتمدها كما هي</span><button class="btn" data-a="sug" data-k="${k}">${ic("check")} اعتمد المواعيد</button></div>`:"")+groups(a)}
function people(){const P=list("people").sort((a,b)=>ts(b.at)-ts(a.at)),a=items(),open=cfg&&cfg.open;const dup={};P.forEach(p=>{if(p.phone)(dup[p.phone]=dup[p.phone]||[]).push(p)});
  let h=`<div class="card"><h2>${ic("link")} رابط التسجيل</h2><div>${open?"أرسله في مجموعة العائلة، ومن يسجّل يظهر هنا في لحظتها":"التسجيل موقوف، ومن سجّل من قبل يتابع مهامه كالمعتاد"}</div><div class="url">${esc(JOIN)}</div><div class="bt"><button class="btn b-wa" data-a="share" title="يفتح واتساب لتختار المجموعة أو الشخص">${ic("wa")} أرسله بواتساب</button><button class="btn b-nav" data-a="copy" title="ينسخ الرابط">${ic("copy")} نسخ</button><button class="btn ${open?"b-del":""}" data-a="open" title="${open?"يمنع تسجيل أسماء جديدة":"يسمح بتسجيل أسماء جديدة"}">${ic(open?"stop":"play")} ${open?"أوقف التسجيل":"افتح التسجيل"}</button></div></div>`;
  h+=`<div class="card sp"><h2>${ic("users")} المشاركون: ${P.length}</h2><button class="btn" data-a="padd" title="لمن لا يستخدم الرابط">${ic("plus")} أضف مشاركًا بنفسك</button></div>`;
  for(const k in dup)if(dup[k].length>1)h+=`<div class="card sand sp"><span>${ic("warn")} «${esc(dup[k][0].name)}» مسجّل ${dup[k].length===2?"مرتين":dup[k].length+" مرات"} بالرقم نفسه</span><button class="btn" data-a="merge" data-id="${esc(k)}" title="يجمع مهامه في تسجيله الأحدث">${ic("merge")} ادمجهما</button></div>`;
  if(!P.length)h+=`<div class="card">لم يسجّل أحد بعد. أرسل الرابط، وسيظهر كل من يسجّل هنا مباشرة.</div>`;
  for(const p of P){const m=a.filter(x=>x.o===p.id),l=cnt(m,"late"),d=m.filter(x=>x.done).length,i=`data-id="${esc(p.id)}"`;
    h+=`<div class="it ${l?"late":m.length&&d===m.length?"done":"next"}" style="align-items:flex-start"><div class="tx"><div class="fx" style="flex-wrap:nowrap;gap:13px">${ring(pct(m),80,19)}<div><div class="nm">${esc(p.name)}</div><div><span dir="ltr">${esc(p.phone||"")}</span>${p.phone?"":"بلا جوال"}</div><div class="stt">${!m.length?"لم يُوكَل إليه شيء بعد":d===m.length?"أكمل كل ما عليه":`أُنجز ${d} من ${m.length}`}${l?"، متأخر "+l:""}</div></div></div>${m.length?`<div style="margin-top:8px">${m.map(x=>`<div>${ic(x.done?"done":state(x)==="late"?"warn":"clock")} ${esc(x.n)}${sideTag(x)}${x.done?"":x.due?"، "+when(x):""}</div>`).join("")}</div>`:""}</div>
    <div class="bt b3">${B("",`data-a="give" ${i}`,"plus","أوكل إليه","يختار بنودًا بلا مسؤول")}${p.phone?B("b-wa",`data-a="pwa" ${i}`,"wa","راسله","رسالة واتساب بما بقي عليه"):""}${B("b-del",`data-a="pdel" ${i}`,"trash","إزالة","يزيله وتعود بنوده بلا مسؤول")}</div></div>`}
  return h}
function moneyTab(){const M=money(),t=M.reduce((s,m)=>s+(m.t||0),0),p=M.reduce((s,m)=>s+paid(m),0),l=M.reduce((s,m)=>s+left(m),0);
  return `<div class="card fx">${ring(t?Math.min(100,Math.round((t-l)/t*100)):0,130,30)}<div style="flex:1 1 230px"><div>المتوقع: <b>${num(t)}</b> ريال</div><div>المدفوع: <b>${num(p)}</b> ريال</div><div class="big">الباقي: ${num(l)} ريال</div><div class="hint">هذا القسم لا يراه أحد غيرك</div></div><button class="btn" data-a="mnew">${ic("plus")} أضف مصروفًا</button></div>`+groups(M,null,mrow)}
function draw(){if(!S.items||!S.people||!S.money||!cfg)return;
  $("load").classList.add("hidden");$("main").classList.remove("hidden");
  const g=gap(cfg.wed);$("sub").textContent=dtxt(cfg.wed)+" "+cfg.wed.slice(0,4)+"، "+(g>0?"باقي "+days(g):g===0?"اليوم يوم الزواج، مبارك":"تم الزواج، مبارك");
  const lt=cnt(items("t"),"late"),ln=cnt(items("n"),"late"),lm=money().filter(m=>m.t>0&&state(m)==="late").length;
  const y=scrollY;
  $("tabs").innerHTML=[["home","bell","الرئيسية",lt+ln+lm,"#B4561E"],["t","list","المهام",lt,"#2F6FA8"],["n","cart","الاحتياجات",ln,"#2E7D4F"],["people","users","المشاركون",0,"#6B3FA0"],["m","coins","المصروفات",lm,"#A87400"]].map(t=>`<button class="tab${tab===t[0]?" on":""}" data-go="${t[0]}" ${tab===t[0]?'aria-current="page"':""}><svg class="i" style="color:${t[4]}" aria-hidden="true"><use href="#i-${t[1]}"/></svg>${t[2]}${t[3]?`<span class="badge" role="img" aria-label="متأخر ${t[3]}">${t[3]}</span>`:""}</button>`).join("");
  $("view").innerHTML=tab==="home"?home():tab==="people"?people():tab==="m"?moneyTab():listTab(tab);scrollTo(0,y)}

/* ---------- النوافذ ---------- */
function dialog(html,submit){const d=$("dlg");d.innerHTML=`<form novalidate>${html}</form>`;d.querySelectorAll("[data-x]").forEach(b=>b.onclick=()=>d.close());
  d.querySelector("form").onsubmit=e=>{e.preventDefault();if(submit&&submit()!==false)d.close()};d.showModal();return d}
const foot=(t,extra)=>`<div class="er" id="de" aria-live="polite"></div><div class="bt"><button class="btn" type="submit">${ic("check")} ${t}</button><button class="btn b-nav" type="button" data-x>${ic("x")} إغلاق</button>${extra||""}</div>`;
const val=i=>$(i).value.trim();
function editItem(k,id){const x=id?S.items[id]:{k,n:"",q:"",side:"",due:"",o:"",pub:k==="n"};
  const ops=list("people").sort((a,b)=>a.name.localeCompare(b.name,"ar")).map(p=>`<option value="${esc(p.id)}" ${x.o===p.id?"selected":""}>${esc(p.name)}</option>`).join("");
  const d=dialog(`<h2>${id?"تعديل":k==="t"?"مهمة جديدة":"احتياج جديد"}</h2><label class="l" for="xn">الاسم</label><input type="text" id="xn" maxlength="80" value="${esc(x.n)}"><label class="l" for="xq">${k==="t"?"ملاحظة (اختياري)":"الكمية"}</label><input type="text" id="xq" maxlength="60" value="${esc(x.q)}" placeholder="${k==="t"?"":"مثال: 10 كراتين"}"><label class="l" for="xs">القسم</label><select id="xs">${["","رجال","حريم"].map(s=>`<option value="${s}" ${x.side===s?"selected":""}>${s||"مشترك"}</option>`).join("")}</select><label class="l" for="xd">آخر موعد</label><input type="date" id="xd" value="${esc(x.due)}"><label class="l" for="xo">المسؤول</label><select id="xo"><option value="">بلا مسؤول</option>${ops}</select><label class="ck ${x.pub?"on":""}"><input type="checkbox" id="xp" ${x.pub?"checked":""}><span>يظهر في رابط التسجيل<br><span class="hint">ليختاره المشاركون بأنفسهم</span></span></label>`+
    foot("حفظ",id?`<button class="btn b-del" type="button" id="xdel">${ic("trash")} حذف</button>`:""),()=>{
      const n=val("xn");if(!n){$("de").textContent="اكتب الاسم أولًا";return false}
      const o=$("xo").value,due=$("xd").value,p={n,q:val("xq"),side:$("xs").value,due,o,on:o?S.people[o].name:"",pub:$("xp").checked};
      if(id)act("عُدّل «"+n+"»",[{c:"items",id,patch:Object.assign(p,{sug:false})}]);
      else act("أُضيف «"+n+"»",[{c:"items",id:newId("i"),set:Object.assign(p,{k,done:false,doneAt:null,ord:Date.now()})}])});
  if(id)$("xdel").onclick=()=>{d.close();act("حُذف «"+x.n+"»",[{c:"items",id,del:true}])}}
function assign(id){const x=S.items[id],P=list("people").sort((a,b)=>a.name.localeCompare(b.name,"ar"));
  const d=dialog(`<h2>من يتولى «${esc(x.n)}»؟</h2>${P.length?P.map(p=>`<button type="button" class="btn b-nav pick" data-p="${esc(p.id)}"><span>${esc(p.name)}</span><span class="hint">لديه ${items().filter(i=>i.o===p.id).length}</span></button>`).join(""):'<p>لم يسجّل أحد بعد. أرسل رابط التسجيل من تبويب «المشاركون»، أو أضف مشاركًا بنفسك.</p>'}<div class="bt" style="margin-top:16px"><button class="btn b-edit" type="button" id="ap">${ic("plus")} أضف مشاركًا</button><button class="btn b-nav" type="button" data-x>${ic("x")} إغلاق</button></div>`);
  $("ap").onclick=()=>{d.close();addPerson(id)};
  d.querySelectorAll("[data-p]").forEach(b=>b.onclick=()=>{d.close();const p=S.people[b.dataset.p];act("أُوكل «"+x.n+"» إلى "+p.name,[{c:"items",id,patch:{o:b.dataset.p,on:p.name}}])})}
function give(pid){const p=S.people[pid],F=items().filter(x=>!x.o&&!x.done);
  dialog(`<h2>أوكل إلى ${esc(p.name)}</h2>${F.length?F.map(x=>`<label class="ck"><input type="checkbox" value="${esc(x.id)}"><span><b>${esc(x.n)}</b>${sideTag(x)}<br>${esc([x.q,x.due&&dtxt(x.due)].filter(Boolean).join("، "))}</span></label>`).join(""):"<p>كل البنود لها مسؤول.</p>"}`+foot("أوكل المؤشّر"),()=>{
    const c=[...document.querySelectorAll("#dlg input:checked")].map(i=>i.value);if(!c.length){$("de").textContent="أشّر على بند واحد على الأقل";return false}
    act((c.length===1?"أُوكل بند واحد":"أُوكل "+c.length+" بنود")+" إلى "+p.name,c.map(id=>({c:"items",id,patch:{o:pid,on:p.name}})))})}
function addPerson(itemId){dialog(`<h2>مشارك جديد</h2><label class="l" for="pn">الاسم</label><input type="text" id="pn" maxlength="40"><label class="l" for="pp">الجوال (اختياري، للتذكير بواتساب)</label><input type="tel" id="pp" inputmode="tel" placeholder="05xxxxxxxx">`+foot("إضافة"),()=>{
    const name=val("pn"),ph=val("pp"),np=normPhone(ph);if(name.length<2){$("de").textContent="اكتب الاسم أولًا";return false}if(ph&&!np){$("de").textContent="الجوال 10 أرقام يبدأ بـ 05";return false}
    const id=newId("m"),ops=[{c:"people",id,set:{name,phone:np,self:false,at:NOW()}}];if(itemId)ops.push({c:"items",id:itemId,patch:{o:id,on:name}});act("أُضيف "+name,ops)})}
function editMoney(id){const m=id?S.money[id]:{n:"",t:0,due:"",pays:[]};
  const d=dialog(`<h2>${id?"تعديل مصروف":"مصروف جديد"}</h2><label class="l" for="mn">البند</label><input type="text" id="mn" maxlength="60" value="${esc(m.n)}"><label class="l" for="mt">المبلغ المتوقع بالريال</label><input type="text" inputmode="decimal" id="mt" value="${m.t||""}"><label class="l" for="md">آخر موعد للسداد</label><input type="date" id="md" value="${esc(m.due)}">${(m.pays||[]).length?`<p><b>الدفعات:</b><br>${m.pays.map(p=>num(p.a)+" ريال، "+dtxt(p.d)).join("<br>")}</p>`:""}`+foot("حفظ",id?`<button class="btn b-del" type="button" id="xdel">${ic("trash")} حذف</button>`:""),()=>{
    const n=val("mn"),t=amount(val("mt"));if(!n){$("de").textContent="اكتب اسم البند أولًا";return false}if(t===null){$("de").textContent="اكتب المبلغ بالأرقام";return false}
    const p={n,t,due:$("md").value};act("حُفظ «"+n+"»",[id?{c:"money",id,patch:p}:{c:"money",id:newId("e"),set:Object.assign(p,{pays:[],ord:Date.now()})}])});
  if(id)$("xdel").onclick=()=>{d.close();act("حُذف «"+m.n+"»",[{c:"money",id,del:true}])}}
function amount(s){s=digits(s).replace(/[,٬\s]/g,"").replace("٫",".");if(!s)return 0;return /^\d+(\.\d{1,2})?$/.test(s)&&+s<1e8?+s:null}
function pay(id){const m=S.money[id];dialog(`<h2>دفعة لـ«${esc(m.n)}»</h2>${m.t?`<div>الباقي ${num(left(m))} ريال</div>`:""}<label class="l" for="pa">المبلغ المدفوع بالريال</label><input type="text" inputmode="decimal" id="pa">`+foot("تسجيل"),()=>{
    const a=amount(val("pa"));if(!a){$("de").textContent="اكتب المبلغ بالأرقام";return false}act("سُجّلت دفعة "+num(a)+" ريال لـ«"+m.n+"»",[{c:"money",id,patch:{pays:(m.pays||[]).concat({a,d:today()})}}])})}
function merge(ph){const P=list("people").filter(p=>p.phone===ph).sort((a,b)=>(b.self?1:0)-(a.self?1:0)||ts(b.at)-ts(a.at)),k=P[0],ops=[];
  for(const p of P.slice(1)){for(const x of items().filter(x=>x.o===p.id))ops.push({c:"items",id:x.id,patch:{o:k.id,on:k.name}});ops.push({c:"people",id:p.id,del:true})}act("دُمج تسجيل "+k.name,ops)}
const open=u=>window.open(u,"_blank","noopener");
const line=x=>"• "+x.n+(x.side?" ("+x.side+")":"")+(x.q?"، "+x.q:"")+(x.due?" — "+when(x):"");

document.addEventListener("click",e=>{const g=e.target.closest("[data-go]");if(g){tab=g.dataset.go;draw();scrollTo(0,0);return}
  const b=e.target.closest("[data-a]");if(!b)return;const a=b.dataset.a,id=b.dataset.id,x=S.items&&S.items[id];
  if(a==="ok")act("أُنجز «"+x.n+"»، أحسنتم",[{c:"items",id,patch:{done:true,doneAt:NOW()}}]);
  else if(a==="un")act("أُعيد «"+x.n+"» إلى غير المنجز",[{c:"items",id,patch:{done:false,doneAt:null}}]);
  else if(a==="ed")editItem(x.k,id);else if(a==="new")editItem(b.dataset.k);else if(a==="as")assign(id);else if(a==="give")give(id);else if(a==="padd")addPerson();
  else if(a==="cal"){if(!x.due)return toast("حدّد الموعد أولًا من «تعديل»",true);calendar(Object.assign({id},x))}
  else if(a==="wa")open(waLink(phone(x),"السلام عليكم "+who(x)+"\nتذكير بترتيبات الزواج:\n"+line(x)+(S.people[x.o]&&S.people[x.o].self?"\n\nأشّر عليه بعد إنجازه من الرابط:\n"+JOIN:"")));
  else if(a==="pwa"){const p=S.people[id],r=items().filter(i=>i.o===id&&!i.done);open(waLink(p.phone,"السلام عليكم "+p.name+"\n"+(r.length?"هذا ما بقي عليك من ترتيبات الزواج:\n"+r.map(line).join("\n")+(p.self?"\n\nأشّر على ما أنجزته من الرابط:\n"+JOIN:""):"شكرًا لك، أنجزت كل ما عليك في ترتيبات الزواج. بارك الله فيك")))}
  else if(a==="share")open(waLink("","السلام عليكم ورحمة الله\nشاركونا ترتيبات الزواج: سجّل اسمك وأشّر على ما تتكفّل به من الرابط:\n"+JOIN));
  else if(a==="copy")navigator.clipboard.writeText(JOIN).then(()=>toast("نُسخ الرابط"),()=>toast("تعذّر النسخ، انسخه من المربع يدويًا",true));
  else if(a==="open"){const o=!cfg.open;fs.doc("plan_config/main").update({open:o}).then(()=>toast(o?"التسجيل مفتوح":"أُوقف التسجيل"),e=>toast(errTxt(e),true))}
  else if(a==="pdel"){const p=S.people[id];act("أُزيل "+p.name,items().filter(i=>i.o===id).map(i=>({c:"items",id:i.id,patch:{o:"",on:""}})).concat({c:"people",id,del:true}))}
  else if(a==="merge")merge(id);
  else if(a==="sug"){const s=items(b.dataset.k).filter(i=>i.sug);act("اعتُمدت المواعيد",s.map(i=>({c:"items",id:i.id,patch:{sug:false}})))}
  else if(a==="mnew")editMoney();else if(a==="med")editMoney(id);else if(a==="pay")pay(id)});
$("dlg").addEventListener("change",e=>{const l=e.target.closest(".ck");if(l)l.classList.toggle("on",e.target.checked)});
$("undo").onclick=undo;$("out").innerHTML=ic("out")+" خروج";undoBtn();

/* ---------- البيانات ---------- */
const y="2027-01-";
const SEED={t:[["تأكيد القاعة ووقت الدخول","02"],["اعتماد العشاء والعدد النهائي","04"],["تأكيد المصور","04"],["استلام بشت العريس وملابسه","07"],["فحص الصوت والإضاءة في القاعة","10"]],
 n:[["صحون بلاستيك للتمر","","","05"],["صحون بلاستيك للإيدام","","","05"],["مناديل فاين","75 حبة","رجال","05"],["مناديل فاين","45 حبة","حريم","05"],["صابون","","","05"],["هيل مطحون","ربع","رجال","06"],["هيل مطحون","ربع","حريم","06"],["فحم","","","07"],["عودة","","","07"],["مياه أبو ربع","40 كرتونًا","","08"],["سفن + بيبسي","17 كرتونًا","","08"],["تمر","5 كراتين","رجال","08"],["تمر","4 كراتين","حريم","08"],["دبات مياه بيضاء","12 دبة","","09"],["حبق","5 حبات","","10"],["نعناع","5 حبات","","10"]],m:["القاعة","العشاء","التصوير","شراء الاحتياجات"]};
async function seed(){const b=fs.batch(),base={o:"",on:"",done:false,doneAt:null,sug:true};
  SEED.t.forEach((x,i)=>b.set(fs.doc("plan_items/t"+i),Object.assign({k:"t",n:x[0],q:"",side:"",due:y+x[1],pub:false,ord:i},base)));
  SEED.n.forEach((x,i)=>b.set(fs.doc("plan_items/n"+i),Object.assign({k:"n",n:x[0],q:x[1],side:x[2],due:y+x[3],pub:true,ord:i},base)));
  SEED.m.forEach((n,i)=>b.set(fs.doc("plan_money/e"+i),{n,t:0,due:"",pays:[],ord:i}));
  b.set(fs.doc("plan_config/main"),{open:true,wed:"2027-01-11"});await b.commit()}
function net(){const ok=navigator.onLine&&Object.keys(COL).every(k=>live[k]);$("net").className="net"+(ok?"":" bad");$("net").textContent=ok?"✓ متصل، وكل تعديل يُحفظ فورًا":navigator.onLine?"جارٍ الاتصال بقاعدة البيانات…":"لا يوجد إنترنت، وتعديلاتك تُحفظ عند عودته"}
addEventListener("online",net);addEventListener("offline",net);
async function start(){try{
    const c=await fs.doc("plan_config/main").get({source:"server"}).catch(e=>{if(/permission/.test(e.code||""))throw e;return null});
    if(c&&!c.exists)await seed();
    subs.push(fs.doc("plan_config/main").onSnapshot(s=>{if(s.exists){cfg=s.data();draw()}},fail));
    for(const k in COL)subs.push(fs.collection(COL[k]).onSnapshot({includeMetadataChanges:true},s=>{const o={};s.docs.forEach(d=>o[d.id]=d.data());live[k]=!s.metadata.fromCache;S[k]=o;net();draw()},fail));
  }catch(e){fail(e)}}
function fail(e){$("load").classList.remove("hidden");$("load").innerHTML=`<div class="er">${esc(errTxt(e))}</div><button class="btn" onclick="location.reload()">أعد المحاولة</button>`}
$("gin").onclick=()=>{$("lerr").textContent="";firebase.auth().signInWithPopup(new firebase.auth.GoogleAuthProvider()).catch(e=>$("lerr").textContent="لم يكتمل الدخول ("+(e.code||"")+")")};
$("out").onclick=()=>firebase.auth().signOut().then(()=>location.reload());
let started=false;
firebase.auth().onAuthStateChanged(u=>{
  if(!u||u.isAnonymous){$("load").classList.add("hidden");$("login").classList.remove("hidden");return}
  if(u.email!==OWNER){$("lerr").textContent="هذا الحساب غير مصرّح له: "+u.email;firebase.auth().signOut();return}
  $("login").classList.add("hidden");if(!started){started=true;$("load").classList.remove("hidden");start()}});
setInterval(()=>{if(today()!==lastDay){lastDay=today();draw()}},60000);
