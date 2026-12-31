/* تطبيق مستقل الهوية عن صفحة المتحكم حتى لا يختلط الدخولان في المتصفح نفسه */
const app=firebase.initializeApp(firebaseConfig,"join"),auth=app.auth(),fs=app.firestore(),NOW=()=>firebase.firestore.FieldValue.serverTimestamp();
let uid="",me,cfg,pub=null,mine=null,busy=false,picked=new Set();
const all=()=>{const m={};Object.assign(m,pub||{},mine||{});return Object.entries(m).map(([id,d])=>Object.assign({},d,{id})).sort(bySoon)};
const opt=(x,extra)=>{const tk=x.o&&x.o!==uid||x.done;return `<label class="ck ${tk?"tk":picked.has(x.id)?"on":""}"><input type="checkbox" value="${esc(x.id)}" ${tk||picked.has(x.id)?"checked":""} ${tk?"disabled":""}><span><b>${esc(x.n)}</b>${sideTag(x)}<br><span class="hint">${tk?(x.done?"تم توفيره":"تكفّل به "+esc(x.on)):esc([x.q,x.due&&"قبل "+dtxt(x.due)].filter(Boolean).join("، "))}</span></span></label>`};
function draw(){if(me===undefined||!cfg||!pub||!mine)return;
  $("load").classList.add("hidden");$("closed").classList.toggle("hidden",!!me||cfg.open);$("reg").classList.toggle("hidden",!!me||!cfg.open);$("me").classList.toggle("hidden",!me);
  const A=all();picked.forEach(id=>{const x=A.find(a=>a.id===id);if(!x||x.o||x.done)picked.delete(id)});
  if(!me){const L=A.filter(x=>x.pub);$("opts").innerHTML=L.length?L.map(x=>opt(x)).join(""):'<div class="card">لا توجد بنود للاختيار الآن، سجّل اسمك وسيُوكَل إليك ما يناسب</div>';return}
  const M=A.filter(x=>x.o===uid),d=M.filter(x=>x.done).length,l=M.filter(x=>state(x)==="late").length,F=A.filter(x=>x.pub&&!x.o&&!x.done);
  let h=`<h1>أهلًا ${esc(me.name)}</h1><div>${dtxt(cfg.wed)}، ${gap(cfg.wed)>0?"باقي "+days(gap(cfg.wed)):"يوم الزواج"}</div>
  <div class="card fx">${ring(pct(M),110,26)}<div style="flex:1 1 180px"><div class="big">${M.length?`أنجزت ${d} من ${M.length}`:"لم تختر شيئًا بعد"}</div><div class="stt" ${l?'style="color:#8E1B13"':""}>${l?ic("warn")+" متأخر: "+l:M.length&&d===M.length?ic("heart")+" أكملت كل ما عليك، شكرًا لك":M.length?"أشّر على كل ما تنتهي منه":"اختر من القائمة في الأسفل"}</div></div></div>`;
  for(const x of M.sort((a,b)=>(a.done?1:0)-(b.done?1:0)||bySoon(a,b))){const s=state(x),i=`data-id="${esc(x.id)}"`;
    h+=`<div class="it ${s}"><div class="tx"><div class="nm">${esc(x.n)}${sideTag(x)}</div><div>${esc([x.q,x.due&&dtxt(x.due)].filter(Boolean).join("، "))}</div><div class="stt">${s==="late"?ic("warn")+" ":s==="done"?ic("done")+" ":""}${when(x)}</div></div><div class="bt ${x.done?"b2":"b3"}">${x.done?`<button class="btn b-und" data-a="un" ${i}>${ic("undo")}<span>لم يتم</span></button>`:`<button class="btn" data-a="ok" ${i}>${ic("check")}<span>تم</span></button>${x.due?`<button class="btn b-cal" data-a="cal" ${i} title="يضيف الموعد إلى تقويم جوالك فيرنّ">${ic("cal")}<span>تقويم</span></button>`:""}<button class="btn b-del" data-a="no" ${i} title="يعود البند متاحًا لغيرك">${ic("hand")}<span>أعتذر عنه</span></button>`}</div></div>`}
  if(F.length)h+=`<h2 style="margin-top:26px">ما زال متاحًا</h2><div>أشّر على ما تستطيع أن تزيده</div><div id="more">${F.map(x=>opt(x)).join("")}</div><button class="btn" id="add" style="width:100%;margin-top:14px" ${picked.size?"":"disabled"}>${ic("plus")} أضف المؤشّر إلى مهامي</button>`;
  $("me").innerHTML=h;const b=$("add");if(b)b.onclick=()=>claim([...picked])}
/* حجز البند بمعاملة: إن سبق إليه غيره لا يُؤخذ منه */
async function claim(ids){if(busy)return;busy=true;const lost=[];let fail=null;
  for(const id of ids){const r=fs.doc("plan_items/"+id);try{const ok=await fs.runTransaction(async t=>{const s=await t.get(r);if(!s.exists||s.data().o||s.data().done)return false;t.update(r,{o:uid,on:me.name});return true});if(!ok)lost.push(id)}catch(e){if(/permission/.test(e.code||""))lost.push(id);else{fail=e;break}}finally{if(!fail)picked.delete(id)}}
  busy=false;draw();
  if(fail)toast(errTxt(fail),true);else if(lost.length)toast(lost.length===1?"بند واحد سبقك إليه غيرك، والباقي سُجّل لك":lost.length+" بنود سبقك إليها غيرك، والباقي سُجّل لك",true);else toast(ids.length?"سُجّل لك ما اخترته، شكرًا لك":"تم تسجيلك، شكرًا لك")}
$("reg").onsubmit=async e=>{e.preventDefault();if(busy)return;const name=$("nm").value.trim().replace(/\s+/g," "),phone=normPhone($("mb").value);$("e1").textContent=$("e2").textContent=$("e3").textContent="";
  if(name.length<2){$("e1").textContent="اكتب اسمك أولًا";$("nm").focus();return}if(!phone){$("e2").textContent="اكتب الجوال من 10 أرقام يبدأ بـ 05";$("mb").focus();return}
  const ids=[...picked];$("go").disabled=true;$("go").textContent="جارٍ التسجيل…";
  try{if(!navigator.onLine)throw {code:"unavailable"};await fs.doc("plan_people/"+uid).set({name,phone,self:true,at:NOW()});me={name,phone};await claim(ids);scrollTo(0,0)}
  catch(err){$("e3").textContent=/permission/.test(err.code||"")?"التسجيل موقوف الآن":errTxt(err)}
  $("go").disabled=false;$("go").textContent="سجّلني"};
document.addEventListener("change",e=>{const c=e.target;if(c.type!=="checkbox")return;c.checked?picked.add(c.value):picked.delete(c.value);c.closest(".ck").classList.toggle("on",c.checked);if($("add"))$("add").disabled=!picked.size});
document.addEventListener("click",e=>{const b=e.target.closest("[data-a]");if(!b)return;const id=b.dataset.id,x=all().find(i=>i.id===id),r=fs.doc("plan_items/"+id);if(!x)return;
  const run=(p,m)=>r.update(p).then(()=>{},er=>toast(errTxt(er),true))&&toast(m);
  if(b.dataset.a==="ok")run({done:true,doneAt:NOW()},"أُنجز «"+x.n+"»، أحسنت");
  if(b.dataset.a==="un")run({done:false,doneAt:null},"أُعيد «"+x.n+"» إلى غير المنجز");
  if(b.dataset.a==="no")r.update({o:"",on:""}).then(()=>toast("عاد «"+x.n+"» متاحًا لغيرك",false,x.pub?()=>claim([id]):null),er=>toast(errTxt(er),true));
  if(b.dataset.a==="cal")calendar(x)});
function fail(e){$("load").classList.remove("hidden");$("load").innerHTML=`<div class="er">${esc(errTxt(e))}</div><button class="btn" onclick="location.reload()">أعد المحاولة</button>`}
const snap=(q,f)=>q.onSnapshot(s=>{const o={};s.docs.forEach(d=>o[d.id]=d.data({serverTimestamps:"estimate"}));f(o);draw()},fail);
let started=false;
auth.onAuthStateChanged(u=>{if(!u){auth.signInAnonymously().catch(fail);return}if(started)return;started=true;uid=u.uid;
  fs.doc("plan_people/"+uid).onSnapshot(s=>{if(s.metadata.fromCache&&!s.exists)return;if(!s.exists&&busy)return;me=s.exists?s.data():null;draw()},fail);
  fs.doc("plan_config/main").onSnapshot(s=>{if(s.exists){cfg=s.data();draw()}else if(!s.metadata.fromCache){$("load").textContent="لم تُفتح الترتيبات بعد، عد إليها لاحقًا"}},fail);
  const C=fs.collection("plan_items");snap(C.where("pub","==",true),o=>pub=o);snap(C.where("o","==",uid),o=>mine=o)});
setInterval(draw,3600000);
