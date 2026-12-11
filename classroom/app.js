// StudyPath Classroom (Canada). Talks ONLY to the studypath-classroom-ca Supabase project.
const SB_URL='https://cfmievuuhtrxuythtnzu.supabase.co';
const SB_KEY='sb_publishable_IU1P5mx6pGcEFAjJHfBKcA_6XINljeZ'; // public by design; row-level security protects the data
const sb=supabase.createClient(SB_URL,SB_KEY);
const $=id=>document.getElementById(id),val=id=>($(id)||{value:''}).value.trim();
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fmt=t=>new Date(t).toLocaleDateString(undefined,{month:'short',day:'numeric'});
const fmtD=d=>{const p=String(d||'').split('-');return p.length==3?new Date(+p[0],+p[1]-1,+p[2]).toLocaleDateString(undefined,{month:'short',day:'numeric'}):''};
const LBL=['Not started','Learning','Mastered'],DAY=864e5;
const pct=a=>Math.round(a.score/a.max_score*100);
let U=null,P=null,mode='in',signRole='parent',draft={n:'',e:''},msg='',info='',busy=false,armed=null,copied='';
let cls=null,ctab='students',stu=null,ptab='home',kidSel=null,noteVis='private',noteDraft='';
// Parent menu: deskOpen = labels showing on a computer (remembered), mobOpen = slide-in menu open on a phone
const phone=window.matchMedia('(max-width:760px)');
let homeKid=null,mobOpen=false,deskOpen=false,stuReport=false;const famOpen=new Set();try{deskOpen=localStorage.getItem('sp-side')=='1'}catch(e){}
let T={classes:[],students:[],reqs:[],posts:[],subjects:[],as:[],notes:[],prog:{},wk:{}};
let K={kids:[],ann:[],upd:[],reqs:[],subjects:[],prog:{},as:[],notes:[],wk:{}};
// Week starts Monday at midnight, local time
const weekStart=()=>{const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-((d.getDay()+6)%7));return d};
const countBy=(rows,k)=>{const m={};(rows||[]).forEach(r=>{m[r[k]]=(m[r[k]]||0)+1});return m};
// Languages parents can choose for announcements (must match worker/index.js)
const LANGS={fr:'Français (French)',es:'Español (Spanish)',ar:'العربية (Arabic)',ur:'اردو (Urdu)',ta:'தமிழ் (Tamil)',pa:'ਪੰਜਾਬੀ (Punjabi)',zh:'中文 (Chinese, simplified)',tl:'Tagalog (Filipino)',hi:'हिन्दी (Hindi)',fa:'فارسی (Persian)',pt:'Português (Portuguese)',gu:'ગુજરાતી (Gujarati)',bn:'বাংলা (Bengali)',so:'Soomaali (Somali)',ko:'한국어 (Korean)',vi:'Tiếng Việt (Vietnamese)',uk:'Українська (Ukrainian)',ru:'Русский (Russian)',pl:'Polski (Polish)',it:'Italiano (Italian)',tr:'Türkçe (Turkish)',ja:'日本語 (Japanese)',ps:'پښتو (Pashto)',am:'አማርኛ (Amharic)',ti:'ትግርኛ (Tigrinya)'};
let TR={},trLang='',trBusy=false,trErr='',showOrig=new Set();
const unread=x=>!!P&&new Date(x.created_at)>new Date(P.updates_seen_at);
const sname=s=>esc(s.first_name)+' '+esc(s.last_initial);
const joinUrl=()=>location.origin+location.pathname;

async function load(){
  if(!U){P=null;return render()}
  const p=await sb.from('profiles').select('display_name,role,updates_seen_at,language,email_alerts').eq('id',U.id).maybeSingle();
  if(p.error||!p.data){msg=p.error?p.error.message:'Your profile is still being set up. Refresh in a moment.';P=null;return render()}
  P=p.data;
  if(P.role=='teacher')await loadTeacher();else await loadParent();
  render();
}
async function loadTeacher(){
  const [c,ev]=await Promise.all([
    sb.from('classes').select('id,name,grade,class_code,created_at,students(id)').order('created_at',{ascending:false}),
    sb.from('class_events').select(EV_COLS).gte('starts_on',evSince()).order('starts_on').limit(500)]);
  if(c.error||ev.error)msg=(c.error||ev.error).message;
  T.classes=c.data||[];E=ev.data||[];
  if(cls&&!T.classes.find(x=>x.id==cls))cls=null;
  if(!cls){T.students=[];T.reqs=[];T.posts=[];T.subjects=[];stu=null;return}
  const [s,r,a,sj,wk]=await Promise.all([
    sb.from('students').select('id,first_name,last_initial,family_code,weekly_goal,goal_focus,guardian_links(id,parent_name)').eq('class_id',cls).order('first_name'),
    sb.from('join_requests').select('id,parent_name,child_first,child_initial,created_at').eq('class_id',cls).eq('status','pending').order('created_at'),
    sb.from('announcements').select('id,title,body,pinned,created_at').eq('class_id',cls).order('created_at',{ascending:false}),
    sb.from('class_subjects').select('id,name,created_at,class_topics(id,name,created_at),grade_categories(id,name,weight,created_at)').eq('class_id',cls).order('created_at'),
    sb.from('updates').select('student_id,created_at').eq('class_id',cls).eq('kind','progress').gte('created_at',weekStart().toISOString()).limit(1000)]);
  const e=s.error||r.error||a.error||sj.error||wk.error;if(e)msg=e.message;
  T.students=s.data||[];T.reqs=r.data||[];T.posts=a.data||[];T.wk=countBy(wk.data,'student_id');
  T.subjects=(sj.data||[]).map(tidySubject);
  if(stu&&!T.students.find(x=>x.id==stu))stu=null;
  if(!stu){T.as=[];T.notes=[];T.prog={};return}
  const [as,no,pr]=await Promise.all([
    sb.from('assessments').select('id,subject_id,category_id,title,score,max_score,taken_on,created_at').eq('student_id',stu).order('taken_on',{ascending:false}).order('created_at',{ascending:false}),
    sb.from('notes').select('id,body,visibility,created_at').eq('student_id',stu).order('created_at',{ascending:false}),
    sb.from('topic_progress').select('topic_id,status,updated_at').eq('student_id',stu)]);
  const e2=as.error||no.error||pr.error;if(e2)msg=e2.message;
  T.as=as.data||[];T.notes=no.data||[];T.prog={};(pr.data||[]).forEach(x=>{T.prog[x.topic_id]=x});
}
async function loadParent(){
  const [k,a,u,r,sj,pr,as,no,wk,ev]=await Promise.all([
    sb.from('students').select('id,first_name,last_initial,class_id,weekly_goal,goal_focus,classes(name,teacher_name)').order('first_name'),
    sb.from('announcements').select('id,class_id,title,body,pinned,created_at').order('created_at',{ascending:false}).limit(30),
    sb.from('updates').select('id,class_id,student_id,kind,text,created_at').order('created_at',{ascending:false}).limit(40),
    sb.from('join_requests').select('id,child_first,child_initial,status,created_at').order('created_at',{ascending:false}).limit(10),
    sb.from('class_subjects').select('id,class_id,name,created_at,class_topics(id,name,created_at),grade_categories(id,name,weight,created_at)').order('created_at'),
    sb.from('topic_progress').select('student_id,topic_id,status,updated_at'),
    sb.from('assessments').select('id,student_id,subject_id,category_id,title,score,max_score,taken_on,created_at').order('taken_on',{ascending:false}),
    sb.from('notes').select('id,student_id,body,created_at').order('created_at',{ascending:false}),
    sb.from('updates').select('student_id,created_at').eq('kind','progress').gte('created_at',weekStart().toISOString()).limit(1000),
    sb.from('class_events').select(EV_COLS).gte('starts_on',evSince()).order('starts_on').limit(500)]);
  const e=k.error||a.error||u.error||r.error||sj.error||pr.error||as.error||no.error||wk.error||ev.error;if(e)msg=e.message;
  E=ev.data||[];
  const prog={};(pr.data||[]).forEach(x=>{prog[x.student_id+'|'+x.topic_id]=x});
  K={kids:k.data||[],ann:a.data||[],upd:u.data||[],reqs:r.data||[],
     subjects:(sj.data||[]).map(tidySubject),
     prog,as:as.data||[],notes:no.data||[],wk:countBy(wk.data,'student_id')};
  if(kidSel&&!K.kids.find(x=>x.id==kidSel)){kidSel=null;ptab='home'}
  if(homeKid&&!K.kids.find(x=>x.id==homeKid))homeKid=null;
  translateAnns();
}

/* ---------- Translated announcements ---------- */
const trKey=l=>'sp-tr-'+l;
const annSrc=a=>a.title+'\n'+(a.body||'');
function trLoad(l){if(trLang==l)return;trLang=l;TR={};try{TR=JSON.parse(localStorage.getItem(trKey(l))||'{}')||{}}catch(e){TR={}}}
function trSave(){try{localStorage.setItem(trKey(trLang),JSON.stringify(TR))}catch(e){}}
const wantsTr=()=>!!P&&P.role=='parent'&&P.language&&P.language!='en'&&!!LANGS[P.language];
async function translateAnns(){
  if(!wantsTr()||trBusy)return;
  trLoad(P.language);
  const need=K.ann.filter(a=>!TR[a.id]||TR[a.id].src!==annSrc(a));
  if(!need.length)return;
  trBusy=true;trErr='';
  try{
    const{data:{session}}=await sb.auth.getSession();
    if(!session)throw new Error('signed out');
    for(let i=0;i<need.length;i+=10){
      const batch=need.slice(i,i+10);
      const res=await fetch('/api/translate',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},body:JSON.stringify({lang:trLang,items:batch.map(a=>({id:a.id,title:a.title,body:a.body||''}))})});
      if(!res.ok)throw new Error('translate '+res.status);
      const out=await res.json();
      (out.items||[]).forEach(t=>{const a=batch.find(x=>x.id==t.id);if(a)TR[a.id]={src:annSrc(a),t:t.title,b:t.body}});
      trSave();
    }
  }catch(err){trErr='Translation isn’t available right now, so announcements are shown in English.'}
  trBusy=false;
  render();
}
// One announcement for a parent, translated when they chose a language
function annView(a,c,forKid){
  const tr=wantsTr()&&TR[a.id]&&TR[a.id].src===annSrc(a)?TR[a.id]:null,orig=!tr||showOrig.has(a.id);
  const title=orig?a.title:tr.t,body=orig?a.body:tr.b;
  const trLine=wantsTr()?(tr?`<div class="muted trl">${orig?'Showing the original English. ':'Translated by computer, so it may have small mistakes. '}<button class="link" data-act="trToggle" data-id="${a.id}">${orig?'Show translation':'Show original'}</button></div>`:(trBusy?'<div class="muted trl">Translating…</div>':'')):'';
  const u=unread(a);
  return`<div class="card ${u?'unread':''}"><div class="row" style="flex-wrap:nowrap;align-items:baseline">${u?'<span class="udot" role="img" aria-label="New"></span>':''}<h3 dir="auto">${a.pinned?'📌 ':''}${esc(title)}</h3></div>${body?`<p dir="auto" style="margin:8px 0 0;white-space:pre-wrap">${esc(body)}</p>`:''}<div class="meta"><span>${esc(c.teacher_name)}${c.name?' · '+esc(c.name):''} · ${fmt(a.created_at)}</span>${forKid?`<span class="forkid" style="margin:0">For ${esc(forKid)}</span>`:''}</div>${trLine}</div>`;
}

/* ---------- Weekly goals ---------- */
function goalLine(s,done){
  if(!s.weekly_goal)return'';
  const d=Math.min(done||0,s.weekly_goal),met=(done||0)>=s.weekly_goal;
  return`<div class="goal"><div class="row"><strong>This week’s goal</strong><span class="muted sp">${met?'Goal met 🎉':`${done||0} of ${s.weekly_goal} topic${s.weekly_goal==1?'':'s'} mastered`}</span></div><div class="bar"><i style="width:${d/s.weekly_goal*100}%;background:${met?'var(--master)':'var(--accent)'}"></i></div>${s.goal_focus?`<div class="muted" style="margin-top:6px">Focus: ${esc(s.goal_focus)}</div>`:''}</div>`;
}
async function run(p,ok){busy=true;const r=await p;busy=false;msg=r&&r.error?r.error.message:'';info=r&&r.error?'':(ok||'');await load();return r}

/* ---------- Calendar ---------- */
const pad2=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad2(d.getMonth()+1)+'-'+pad2(d.getDate());
const pDate=s=>{const[y,m,d]=String(s).split('-').map(Number);return new Date(y,m-1,d)};
const todayYmd=()=>ymd(new Date());
const evEnd=e=>e.ends_on||e.starts_on;
const evOn=(e,day)=>e.starts_on<=day&&evEnd(e)>=day;
const evSince=()=>{const d=new Date();d.setDate(d.getDate()-120);return ymd(d)};
const EV_COLS='id,class_id,title,details,starts_on,ends_on,start_time,end_time';
const tFmt=t=>{if(!t)return'';const[h,m]=String(t).split(':').map(Number);return new Date(2000,0,1,h,m).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})};
const dShort=s=>pDate(s).toLocaleDateString(undefined,{month:'short',day:'numeric'});
function evWhen(e){
  const multi=e.ends_on&&e.ends_on!=e.starts_on;
  const dates=multi?dShort(e.starts_on)+' – '+dShort(e.ends_on):'';
  const times=e.start_time?tFmt(e.start_time)+(e.end_time?' – '+tFmt(e.end_time):''):(multi?'':'All day');
  return[dates,times].filter(Boolean).join(' · ');
}
const evSort=(a,b)=>a.starts_on<b.starts_on?-1:a.starts_on>b.starts_on?1:String(a.start_time||'').localeCompare(String(b.start_time||''));
let E=[],calM=null,calSel=null,calForm=false,tpage='classes';
function calView(events,canEdit,classNames){
  if(!calM){const n=new Date();calM=new Date(n.getFullYear(),n.getMonth(),1)}
  const y=calM.getFullYear(),m=calM.getMonth(),days=new Date(y,m+1,0).getDate(),lead=new Date(y,m,1).getDay(),today=todayYmd();
  const ev=[...events].sort(evSort),multiClass=Object.keys(classNames).length>1;
  let cells='';for(let i=0;i<lead;i++)cells+='<span></span>';
  for(let d=1;d<=days;d++){
    const dt=new Date(y,m,d),k=ymd(dt),on=ev.filter(e=>evOn(e,k)),has=on.length>0;
    // Dot for one-day events (and the first day of longer ones); soft band for days inside a longer event
    const dot=on.some(e=>e.starts_on==k),band=on.some(e=>e.ends_on&&e.ends_on!=e.starts_on);
    cells+=`<button class="day${k==today?' today':''}${k==calSel?' sel':''}${dot?' has':''}${band?' span':''}" data-act="calDay" data-id="${k}" aria-pressed="${k==calSel}" aria-label="${dt.toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'})}${has?', has events':''}">${d}</button>`;
  }
  const wd=[0,1,2,3,4,5,6].map(i=>new Date(2026,10,1+i).toLocaleDateString(undefined,{weekday:'narrow'}));
  const list=calSel?ev.filter(e=>evOn(e,calSel)):ev.filter(e=>evEnd(e)>=today).slice(0,8);
  const heading=calSel?pDate(calSel).toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'}):'Coming up';
  return`<div class="row"><h1>Calendar</h1>${canEdit&&!calForm?'<button class="pri sp" data-act="calNew">Add event</button>':''}</div>
  ${canEdit&&calForm?calFormView():''}
  <div class="cols"><div><div class="card cal"><div class="row calhead"><button class="ico" data-act="calPrev" aria-label="Previous month">‹</button><strong>${calM.toLocaleDateString(undefined,{month:'long',year:'numeric'})}</strong><button class="ico" data-act="calNext" aria-label="Next month">›</button><button class="link sp" data-act="calToday">Today</button></div>
  <div class="grid wd" aria-hidden="true">${wd.map(w=>`<span>${w}</span>`).join('')}</div><div class="grid">${cells}</div></div></div>
  <div class="sec side-col"><div class="row"><h2 style="margin:0">${esc(heading)}</h2>${calSel?'<button class="link sp" data-act="calAll">Show what’s coming up</button>':''}</div>
  <div style="margin-top:12px">${list.length?list.map(e=>evRow(e,canEdit,multiClass?classNames[e.class_id]:'',!calSel)).join(''):`<div class="card muted">${calSel?'Nothing on this day.':'Nothing coming up.'}</div>`}</div></div></div>`;
}
function evRow(e,canEdit,cname,showDate){
  const d=pDate(e.starts_on);
  return`<div class="card ev">${showDate?`<div class="evdate"><span>${d.toLocaleDateString(undefined,{month:'short'})}</span><b>${d.getDate()}</b></div>`:''}<div class="evbody"><h3>${esc(e.title)}</h3><div class="muted">${esc(evWhen(e))}${cname?' · '+esc(cname):''}</div>${e.details?`<p class="evdet">${esc(e.details)}</p>`:''}${canEdit?`<div class="row" style="margin-top:6px;gap:16px"><button class="link" data-act="calEdit" data-id="${e.id}">Edit</button><button class="link danger" data-act="delEv" data-id="${e.id}">${armed=='ev'+e.id?'Tap again to delete':'Delete'}</button></div>`:''}</div></div>`;
}
function calFormView(){
  // calForm is true for a new event, or the id of the event being edited
  const cl=T.classes,ed=typeof calForm=='string'?E.find(x=>x.id==calForm):null,v=k=>esc(ed&&ed[k]?String(ed[k]).slice(0,k.endsWith('_time')?5:undefined):'');
  // A new event starts as All day; an edited one is All day if it has no start time
  const allDay=ed?!ed.start_time:true;
  // Last day starts out the same as the date (a one-day event)
  const startD=ed?v('starts_on'):calSel||todayYmd();
  return`<div class="card" style="margin-top:14px"><h3>${ed?'Edit event':'New event'}</h3>
  ${ed?(cl.length>1?`<p class="muted" style="margin:4px 0 0">${esc((cl.find(c=>c.id==ed.class_id)||{}).name||'')}</p>`:''):cl.length>1?`<label class="muted" for="evClass" style="display:block;margin-top:8px">Class</label><select id="evClass">${cl.map(c=>`<option value="${c.id}" ${c.id==cls?'selected':''}>${esc(c.name)}</option>`).join('')}</select>`:''}
  <input id="evTitle" maxlength="100" placeholder="What’s happening? e.g. Picture day" aria-label="Event title" value="${v('title')}" style="margin-top:8px">
  <div class="evgrid"><label class="muted">Date<input id="evDate" type="date" value="${startD}" data-prev="${startD}"></label><label class="muted">Last day (if more than one)<input id="evEnd" type="date" value="${ed&&ed.ends_on?v('ends_on'):startD}" min="${startD}"></label></div>
  <label class="check"><input id="evAll" type="checkbox" ${allDay?'checked':''}> All day (no start or end time)</label>
  <div class="evgrid" id="evTimes" ${allDay?'hidden':''}><label class="muted">Starts at<input id="evStart" type="time" value="${v('start_time')}"></label><label class="muted">Ends at (optional)<input id="evStop" type="time" value="${v('end_time')}"></label></div>
  <textarea id="evDetails" maxlength="1000" placeholder="Details (optional)" aria-label="Details" style="margin-top:8px">${v('details')}</textarea>
  <div class="row" style="margin-top:10px"><button class="pri" data-act="calSave">${ed?'Save changes':'Post event'}</button><button class="link" data-act="calCancel">Cancel</button></div>
  <p class="muted" style="margin:8px 0 0">${ed?'Parents see the changes right away. If the date, time or title changes, they also get an update.':'Parents in the class see it right away. They can’t change it.'}</p></div>`;
}
function tCalendar(){
  if(!T.classes.length)return'<h1>Calendar</h1><div class="card muted" style="margin-top:14px">Create a class first, then you can add events here.</div>';
  const names={};T.classes.forEach(c=>{names[c.id]=c.name});
  return calView(E,true,names);
}
function pCalendar(){
  if(!K.kids.length)return'<h1>Calendar</h1><div class="card muted" style="margin-top:14px">Join your child’s class to see its calendar.</div>';
  const names={};K.kids.forEach(k=>{names[k.class_id]=k.classes?k.classes.name:''});
  return calView(E,false,names);
}

/* ---------- Weighted grades ---------- */
const byCreated=(m,n)=>new Date(m.created_at)-new Date(n.created_at);
const tidySubject=x=>({...x,class_topics:[...(x.class_topics||[])].sort(byCreated),grade_categories:[...(x.grade_categories||[])].sort(byCreated)});
const r1=x=>Math.round(x*10)/10;
const avgPct=l=>l.reduce((a,x)=>a+x.score/x.max_score*100,0)/l.length;
// One subject's grade. With types of work set, each type's average counts by its weight.
// Types with no scores yet are left out, and the rest are scaled to fill 100%.
function subjectGrade(subj,scores){
  const list=scores.filter(x=>x.subject_id==subj.id);
  const cats=subj.grade_categories||[];
  if(!list.length)return null;
  if(!cats.length)return{weighted:false,grade:Math.round(avgPct(list)),count:list.length};
  let tw=0,sum=0;
  const parts=cats.map(c=>{const l=list.filter(x=>x.category_id==c.id),w=+c.weight;if(!l.length)return{name:c.name,weight:w,avg:null};const a=avgPct(l);tw+=w;sum+=a*w;return{name:c.name,weight:w,avg:a,count:l.length}});
  const uncounted=list.filter(x=>!x.category_id||!cats.find(c=>c.id==x.category_id)).length;
  const totalW=cats.reduce((a,c)=>a+ +c.weight,0);
  return{weighted:true,grade:tw?Math.round(sum/tw):null,parts,uncounted,partial:tw<totalW,totalW};
}
function gradeCard(subj,scores,label){
  const g=subjectGrade(subj,scores);if(!g)return'';
  let h=`<div class="card grade"><div class="row"><div><div class="muted">${esc(label||subj.name)} grade so far</div><div class="big">${g.grade===null?'–':g.grade+'%'+` <span class="lg-letter" style="font-size:20px">${letter(g.grade)}</span>`}</div></div></div>`;
  if(!g.weighted)h+=`<p class="muted" style="margin:8px 0 0">Average of ${g.count} score${g.count==1?'':'s'}. Every score counts the same.</p>`;
  else{
    h+=`<ul class="parts">${g.parts.map(p=>`<li class="row"><span>${esc(p.name)}</span><span class="muted">counts ${r1(p.weight)}%</span><strong class="sp">${p.avg===null?'<span class="muted">no scores yet</span>':Math.round(p.avg)+'%'}</strong></li>`).join('')}</ul>`;
    if(g.grade===null)h+=`<p class="muted" style="margin:8px 0 0">No scores have a type yet, so there’s no grade to show.</p>`;
    else if(g.partial)h+=`<p class="muted" style="margin:8px 0 0">Based only on the types of work marked so far.</p>`;
    if(g.uncounted)h+=`<p class="muted" style="margin:6px 0 0">${g.uncounted} score${g.uncounted==1?' has':'s have'} no type, so ${g.uncounted==1?'it isn’t':'they aren’t'} counted in this grade.</p>`;
  }
  return h+'</div>';
}
// Ontario elementary letter grades (Growing Success, since 2010). R means below the provincial standard.
const LETTERS=[[95,'A+'],[87,'A'],[80,'A-'],[77,'B+'],[73,'B'],[70,'B-'],[67,'C+'],[63,'C'],[60,'C-'],[57,'D+'],[53,'D'],[50,'D-'],[0,'R']];
const letter=p=>p===null||p===undefined?'':(LETTERS.find(([m])=>Math.round(p)>=m)||[0,'R'])[1];
const scaleRows=()=>LETTERS.map(([m,l],i)=>{const hi=i?LETTERS[i-1][0]-1:100;return`<li class="row"><strong style="min-width:34px">${l}</strong><span class="muted">${m===0?'Below 50%':m+'–'+hi+'%'}</span></li>`}).join('');
function reportCard(who,subjects,scores,statusOf,back){
  const rows=subjects.map(s=>{const g=subjectGrade(s,scores),t=s.class_topics||[],m=t.filter(x=>statusOf(x.id)==2).length;return{s,g:g&&g.grade!==null?g.grade:null,m,t:t.length}});
  const graded=rows.filter(r=>r.g!==null),avg=graded.length?Math.round(graded.reduce((a,r)=>a+r.g,0)/graded.length):null;
  const today=new Date().toLocaleDateString(undefined,{month:'long',day:'numeric',year:'numeric'});
  return`<div class="narrow"><button class="link noprint" ${back}>← Back</button>
  <div class="row" style="margin-top:6px"><h1>Report card</h1><button class="sp noprint" data-act="print">Print or save as PDF</button></div>
  <p class="muted" style="margin:6px 0 16px">${who} · As of ${today}</p>
  <div class="card rc">${rows.length?`<table><thead><tr><th>Subject</th><th>Mark</th><th>Letter</th><th class="hide-sm">Topics mastered</th></tr></thead><tbody>
  ${rows.map(r=>`<tr><td>${esc(r.s.name)}</td><td>${r.g===null?'<span class="muted">No marks yet</span>':r.g+'%'}</td><td><strong class="lg-letter">${letter(r.g)||'–'}</strong></td><td class="hide-sm">${r.t?r.m+' of '+r.t:'–'}</td></tr>`).join('')}
  </tbody>${avg!==null?`<tfoot><tr><td>Overall average</td><td>${avg}%</td><td><strong class="lg-letter">${letter(avg)}</strong></td><td class="hide-sm"></td></tr></tfoot>`:''}</table>`:'<p class="muted" style="margin:0">No subjects yet.</p>'}</div>
  <p class="muted" style="margin:0 0 6px">Marks are each subject’s grade so far, from the scores the teacher has posted. Letters follow the Ontario elementary scale. This isn’t the official provincial report card.</p>
  <details class="scale"><summary>How letter grades are worked out</summary><ul>${scaleRows()}</ul></details></div>`;
}
const catName=(subjects,id)=>{for(const s of subjects){const c=(s.grade_categories||[]).find(x=>x.id==id);if(c)return c.name}return''};

/* ---------- Shared progress pieces ---------- */
function subjectBar(topics,statusOf){
  const tot=topics.length;if(!tot)return'<div class="muted">No topics yet.</div>';
  const n=[0,1,2].map(i=>topics.filter(t=>statusOf(t.id)==i).length);
  return`<div class="stack" role="img" aria-label="${n[2]} mastered, ${n[1]} learning, ${n[0]} not started"><i style="width:${n[2]/tot*100}%;background:var(--master)"></i><i style="width:${n[1]/tot*100}%;background:var(--learn)"></i></div><div class="muted" style="margin-top:4px">${n[2]} mastered · ${n[1]} learning · ${n[0]} not started</div>`;
}
const legend='<div class="lg"><span>Not started</span><span class="l1">Learning</span><span class="l2">Mastered</span></div>';
function scoreChart(list,label,extra){
  const a=[...list].sort((x,y)=>(x.taken_on<y.taken_on?-1:x.taken_on>y.taken_on?1:new Date(x.created_at)-new Date(y.created_at)));
  const ps=a.map(pct),last=ps[ps.length-1],prev=ps.length>1?ps[ps.length-2]:null;
  const trend=prev===null?'':last>prev?` · up ${last-prev} points`:last<prev?` · down ${prev-last} points`:' · same as last time';
  const X=i=>a.length==1?160:26+i/(a.length-1)*268,Y=p=>106-Math.max(0,Math.min(100,p))*0.82;
  let g=`<svg viewBox="0 0 320 128" width="100%" role="img" aria-label="${esc(label)} score history">`;
  g+=`<line x1="0" x2="320" y1="${Y(65)}" y2="${Y(65)}" stroke="var(--muted)" stroke-dasharray="4 4" opacity=".6"/>`;
  if(a.length>1)g+=`<polyline fill="none" stroke="var(--accent)" stroke-width="2" points="${ps.map((p,i)=>X(i).toFixed(1)+','+Y(p).toFixed(1)).join(' ')}"/>`;
  ps.forEach((p,i)=>{g+=`<circle cx="${X(i).toFixed(1)}" cy="${Y(p).toFixed(1)}" r="4" fill="${p<65?'var(--warn)':'var(--accent)'}"/>`;if(ps.length<=8)g+=`<text x="${X(i).toFixed(1)}" y="${(Y(p)-8).toFixed(1)}" text-anchor="middle">${p}%</text>`});
  g+=`<text x="${X(0).toFixed(1)}" y="124" text-anchor="${a.length==1?'middle':'start'}">${esc(fmtD(a[0].taken_on))}</text>`;
  if(a.length>1)g+=`<text x="${X(a.length-1).toFixed(1)}" y="124" text-anchor="end">${esc(fmtD(a[a.length-1].taken_on))}</text>`;
  return`<div class="card"><div class="row"><h3>${esc(label)}</h3><span class="muted sp">Latest ${last}%${trend}</span></div>${g}<p class="muted" style="margin:4px 0 0;font-size:13px">The dashed line marks 65%. Scores below it show in red.</p>${extra||''}</div>`;
}
function attention(subjects,scores,progOf){
  const out=[],now=Date.now();
  subjects.forEach(s=>{
    const a=scores.filter(x=>x.subject_id==s.id).sort((x,y)=>(x.taken_on<y.taken_on?1:x.taken_on>y.taken_on?-1:new Date(y.created_at)-new Date(x.created_at)))[0];
    if(a&&pct(a)<65)out.push(`${s.name}: latest score was ${pct(a)}% (${a.title})`);
    s.class_topics.forEach(t=>{const p=progOf(t.id);if(p&&p.status==1){const d=Math.floor((now-new Date(p.updated_at))/DAY);if(d>14)out.push(`${t.name} (${s.name}): still learning after ${d} days`)}});
  });
  return out;
}
function scoreGroups(subjects,scores){
  const g=subjects.map(s=>({label:s.name,subj:s,list:scores.filter(x=>x.subject_id==s.id)})).filter(x=>x.list.length);
  const other=scores.filter(x=>!x.subject_id||!subjects.find(s=>s.id==x.subject_id));
  if(other.length)g.push({label:'Other scores',list:other});
  return g;
}

/* ---------- Sign in ---------- */
function authView(){
  const up=mode=='up';
  return`<h1>${up?'Create your account':'Welcome back'}</h1><p class="muted" style="margin:6px 0 16px">Class announcements and progress, shared between teachers and families. One-way only: there is no messaging.</p>
  <div class="card">${up?`<p class="muted" style="margin:0 0 6px">I am a</p><div class="chips" style="margin-bottom:12px">${['parent','teacher'].map(r=>`<button class="chip ${signRole==r?'on':''}" aria-pressed="${signRole==r}" data-act="role" data-id="${r}">${r=='parent'?'Parent or guardian':'Teacher'}</button>`).join('')}</div><label class="muted" for="an">Your name (this is what the teacher or parents see)</label><input id="an" autocomplete="name" value="${esc(draft.n)}" style="margin-bottom:10px">`:''}
  <label class="muted" for="ae">Email</label><input id="ae" type="email" autocomplete="email" value="${esc(draft.e)}" style="margin-bottom:10px">
  <label class="muted" for="ap">Password</label><div class="pw"><input id="ap" type="password" autocomplete="${up?'new-password':'current-password'}"><button type="button" class="eye" data-act="pwEye" aria-label="Show password" aria-pressed="false" title="Show password">${svg(ICO.eye)}</button></div>
  <button class="pri" style="margin-top:12px" data-act="auth">${up?'Sign up':'Sign in'}</button>
  <p class="warn" style="margin:10px 0 0">${esc(msg)}</p>
  <button class="link" data-act="mode">${up?'I already have an account':'Create an account'}</button></div>`;
}

/* ---------- Teacher ---------- */
function tClasses(){
  return`<h1>My classes</h1><p class="muted" style="margin:6px 0 16px">Create a class, add your students, then give parents the class code.</p>
  <div class="cards"><div class="card"><h3>New class</h3><div class="add"><input id="cName" placeholder="Class name" aria-label="Class name"><input id="cGrade" placeholder="Grade" aria-label="Grade" style="max-width:72px"><button class="pri" data-act="addClass">Create</button></div></div>
  ${T.classes.map(c=>`<div class="card"><div class="row"><h3>${esc(c.name)}</h3><span class="muted">${c.grade?'Grade '+esc(c.grade)+' · ':''}${c.students.length} student${c.students.length==1?'':'s'}</span><button class="link sp" data-act="open" data-id="${c.id}">Open</button></div><div class="muted" style="margin-top:6px">Class code <strong>${esc(c.class_code)}</strong></div></div>`).join('')||'<div class="card muted">No classes yet. Create your first one.</div>'}</div>`;
}
function tClass(){
  const c=T.classes.find(x=>x.id==cls);
  const tabs=[['students','Students'],['subjects','Subjects'],['requests','Requests'+(T.reqs.length?` (${T.reqs.length})`:'')],['posts','Announcements']];
  return`<button class="link" data-act="back">← All classes</button><h1 style="margin-top:6px">${esc(c.name)}</h1>
  <div class="card" style="margin-top:14px"><div class="codebox"><span class="muted">Class code</span><span class="code">${esc(c.class_code)}</span><button class="sp" data-act="copy" data-id="${esc(c.class_code)}">${copied==c.class_code?'Copied!':'Copy'}</button></div>
  <div class="meta"><button class="link" data-act="copyLetter">${copied=='letter'?'Copied!':'Copy letter for parents'}</button><button class="link danger" data-act="newCode">${armed=='code'?'Tap again. The old code will stop working':'Get a new code'}</button></div></div>
  <div class="tabs" role="tablist">${tabs.map(([k,l])=>`<button class="${ctab==k?'on':''}" role="tab" aria-selected="${ctab==k}" data-act="ctab" data-id="${k}">${l}</button>`).join('')}</div>`+(ctab=='students'?tStudents():ctab=='subjects'?tSubjects():ctab=='requests'?tRequests():tPosts());
}
function tStudents(){
  return`<div class="cards"><div class="card"><h3>Add a student</h3><p class="muted" style="margin:4px 0 0">First name and last initial only.</p><div class="add"><input id="sFirst" placeholder="First name" aria-label="First name"><input id="sInit" placeholder="Initial" maxlength="2" aria-label="Last initial" style="max-width:90px"><button class="pri" data-act="addStu">Add</button></div></div>
  ${T.students.map(s=>{const open=famOpen.has(s.id),n=s.guardian_links.length;return`<div class="card"><div class="row"><h3>${sname(s)}</h3><button class="sp" data-act="stu" data-id="${s.id}" aria-label="Open progress, scores and notes for ${sname(s)}">Open</button></div>
  ${goalLine(s,T.wk[s.id])}
  <div class="meta"><span>${n?n+' parent'+(n==1?'':'s')+' linked':'No parents linked yet'}</span><button class="link" data-act="fam" data-id="${s.id}" aria-expanded="${open}">${open?'Hide family details':'Family code and parents'}</button></div>
  ${open?`<div class="fam"><div class="row"><span class="muted">Family code</span><strong>${esc(s.family_code)}</strong><button class="link" data-act="copy" data-id="${esc(s.family_code)}">${copied==s.family_code?'Copied!':'Copy'}</button><button class="link" data-act="newFam" data-id="${s.id}">New code</button></div>
  ${s.guardian_links.map(g=>`<div class="row" style="margin-top:8px"><span>${esc(g.parent_name)}</span><button class="link danger sp" data-act="unlink" data-id="${g.id}">${armed=='l'+g.id?'Tap again to remove':'Remove'}</button></div>`).join('')}
  <div style="margin-top:12px"><button class="link danger" data-act="delStu" data-id="${s.id}">${armed=='s'+s.id?'Tap again to delete this student and all their records':'Delete student'}</button></div></div>`:''}</div>`}).join('')||'<div class="card muted">No students yet.</div>'}</div>`;
}
function tSubjects(){
  return`<div class="cards"><div class="card"><h3>Add a subject</h3><p class="muted" style="margin:4px 0 0">Subjects and topics are shared by the whole class. You then mark each student’s progress on their own page.</p><div class="add"><input id="subjNew" placeholder="Subject name" aria-label="Subject name"><button class="pri" data-act="addSubj">Add</button></div></div>
  ${T.subjects.map(s=>`<div class="card"><div class="row"><h3>${esc(s.name)}</h3><span class="muted">${s.class_topics.length} topic${s.class_topics.length==1?'':'s'}</span><button class="link danger sp" data-act="delSubj" data-id="${s.id}">${armed=='sj'+s.id?'Tap again. Removes its topics and progress':'Delete subject'}</button></div>
  <ul style="margin-top:8px">${s.class_topics.map(t=>`<li class="row">${esc(t.name)}<button class="link danger sp" data-act="delTopic" data-id="${t.id}">${armed=='tp'+t.id?'Tap again to delete':'Delete'}</button></li>`).join('')}</ul>
  <div class="add"><input id="tn-${s.id}" placeholder="New topic" aria-label="New topic for ${esc(s.name)}"><button data-act="addTopic" data-id="${s.id}">Add topic</button></div>
  ${weightsBox(s)}</div>`).join('')||'<div class="card muted">No subjects yet. Add one, like Math or Reading.</div>'}</div>`;
}
function weightsBox(s){
  const cats=s.grade_categories,tot=cats.reduce((a,c)=>a+ +c.weight,0);
  return`<div class="weights"><h3>How grades are counted</h3><p class="muted" style="margin:4px 0 8px">${cats.length?'Each score gets one of these types. The grade uses each type’s average, weighted by these amounts.':'Optional. Without types, the grade is a simple average of all scores. Add types like Tests 50%, Quizzes 30%, Homework 20%.'}</p>
  ${cats.length?`<ul>${cats.map(c=>`<li class="row">${esc(c.name)}<span class="muted">${r1(+c.weight)}%</span><button class="link danger sp" data-act="delCat" data-id="${c.id}">${armed=='gc'+c.id?'Tap again. Its scores lose their type':'Delete'}</button></li>`).join('')}</ul>
  <p class="${Math.abs(tot-100)<0.01?'muted':'warn'}" style="margin:6px 0 0;font-size:14px">${Math.abs(tot-100)<0.01?'Adds up to 100%.':`Adds up to ${r1(tot)}%. Grades are scaled to fit, but most teachers make it add up to 100%.`}</p>`:''}
  <div class="add"><input id="gn-${s.id}" placeholder="Type of work" aria-label="Type of work for ${esc(s.name)}"><input id="gw-${s.id}" type="number" min="1" max="100" inputmode="decimal" placeholder="%" aria-label="Weight in percent" style="max-width:80px"><button data-act="addCat" data-id="${s.id}">Add</button></div></div>`;
}
function tStudent(){
  const s=T.students.find(x=>x.id==stu),statusOf=id=>T.prog[id]?T.prog[id].status:0;
  const subjName=id=>{const x=T.subjects.find(y=>y.id==id);return x?x.name:''};
  if(stuReport)return reportCard(sname(s)+' · '+esc((T.classes.find(c=>c.id==cls)||{}).name||''),T.subjects,T.as,statusOf,'data-act="report"');
  return`<button class="link" data-act="backStu">← Back to students</button><div class="row" style="margin-top:6px"><h1>${sname(s)}</h1><button class="pri sp" data-act="report">Report card</button></div>
  <div class="cols" style="margin-top:14px"><div><div class="card"><h3>Weekly goal</h3>${goalLine(s,T.wk[s.id])||'<p class="muted" style="margin:4px 0 0">No goal set. A goal counts topics you mark as Mastered from Monday to Sunday.</p>'}
  <div class="add"><input id="gGoal" type="number" min="1" max="20" inputmode="numeric" placeholder="Topics" value="${s.weekly_goal||''}" aria-label="Topics to master this week" style="max-width:100px"><input id="gFocus" maxlength="140" placeholder="Focus (optional)" value="${esc(s.goal_focus||'')}" aria-label="Focus for the week"></div>
  <div class="row" style="margin-top:8px"><button class="pri" data-act="saveGoal">Save goal</button>${s.weekly_goal?'<button class="link danger" data-act="clearGoal">Remove goal</button>':''}</div><p class="muted" style="margin:8px 0 0">Parents see the goal and progress on their child’s page.</p></div>
  <div class="sec"><h2>Progress</h2>${T.subjects.length?T.subjects.map(sj=>`<div class="card"><div class="row"><h3>${esc(sj.name)}</h3></div>${subjectBar(sj.class_topics,statusOf)}
  ${sj.class_topics.map(t=>`<div class="tp"><strong>${esc(t.name)}</strong><div class="seg" role="group" aria-label="${esc(t.name)} status">${LBL.map((l,i)=>`<button class="${statusOf(t.id)==i?'on':''}" data-act="tst" data-id="${t.id}" data-v="${i}">${l}</button>`).join('')}</div></div>`).join('')}</div>`).join('')+legend:`<div class="card muted">Add subjects and topics in the Subjects tab first.</div>`}</div></div>
  <div class="side-col"><div class="sec"><h2>Scores</h2><div class="card"><h3>Add a score</h3>
  <div class="scores"><input id="aT" placeholder="Test name" aria-label="Test name"><input id="aS" type="number" min="0" step="any" inputmode="decimal" placeholder="Score" aria-label="Score"><input id="aM" type="number" min="1" max="1000" step="any" inputmode="decimal" placeholder="Out of" aria-label="Out of"></div>
  <label class="muted" for="aSub" style="display:block;margin-top:8px">Subject and type of work</label>
  <select id="aSub"><option value="">No subject</option>${T.subjects.map(x=>x.grade_categories.length?x.grade_categories.map(c=>`<option value="${x.id}|${c.id}">${esc(x.name)} · ${esc(c.name)}</option>`).join('')+`<option value="${x.id}|">${esc(x.name)} · no type</option>`:`<option value="${x.id}|">${esc(x.name)}</option>`).join('')}</select>
  <button class="pri" style="margin-top:8px" data-act="addScore">Save score</button><p class="muted" style="margin:8px 0 0">Parents see scores right away.</p></div>
  ${T.subjects.map(sj=>gradeCard(sj,T.as)).join('')}
  ${T.as.length?`<div class="card">${T.as.map(x=>{const cn=catName(T.subjects,x.category_id);return`<div class="sc2"><div><div class="n">${esc(x.title)}</div><div class="meta" style="margin-top:2px"><span>${esc(subjName(x.subject_id)||'No subject')}${cn?' · '+esc(cn):''} · ${fmtD(x.taken_on)}</span><button class="link danger" data-act="delScore" data-id="${x.id}">${armed=='as'+x.id?'Tap again to delete':'Delete'}</button></div></div><span class="muted">${x.score}/${x.max_score}</span><span class="pct">${pct(x)}%</span></div>`}).join('')}</div>`:''}</div>
  <div class="sec"><h2>Notes</h2><div class="card"><textarea id="nBody" placeholder="Write a note about ${esc(s.first_name)}" aria-label="Note">${esc(noteDraft)}</textarea>
  <div class="chips" style="margin-top:8px">${[['private','Only me'],['shared','Share with parents']].map(([k,l])=>`<button class="chip ${noteVis==k?'on':''}" aria-pressed="${noteVis==k}" data-act="nvis" data-id="${k}">${l}</button>`).join('')}</div>
  <button class="pri" style="margin-top:10px" data-act="addNote">Save note</button></div>
  ${T.notes.map(n=>`<div class="card"><div class="row"><span class="tag ${n.visibility=='shared'?'on':''}">${n.visibility=='shared'?'Shared with parents':'Only you'}</span><span class="muted sp">${fmt(n.created_at)}</span></div><p style="margin:8px 0 0;white-space:pre-wrap">${esc(n.body)}</p><div class="meta"><button class="link danger" data-act="delNote" data-id="${n.id}">${armed=='nt'+n.id?'Tap again to delete':'Delete'}</button></div></div>`).join('')}</div></div></div>`;
}
function tRequests(){
  if(!T.reqs.length)return'<div class="card muted">No parents are waiting. When a parent enters your class code, their request shows up here.</div>';
  return'<div class="cards">'+T.reqs.map(r=>{
    const m=T.students.find(s=>s.first_name.toLowerCase()==r.child_first.toLowerCase()&&s.last_initial.toLowerCase()==r.child_initial.toLowerCase());
    return`<div class="card"><h3>${esc(r.parent_name)}</h3><p class="muted" style="margin:4px 0 8px">says their child is <strong>${esc(r.child_first)} ${esc(r.child_initial)}</strong> · ${fmt(r.created_at)}</p>
    <label class="muted" for="sel-${r.id}">Match to a student in your class</label>
    <select id="sel-${r.id}"><option value="">Pick a student</option>${T.students.map(s=>`<option value="${s.id}" ${m&&m.id==s.id?'selected':''}>${sname(s)}</option>`).join('')}</select>
    <div class="row" style="margin-top:10px"><button class="pri" data-act="approve" data-id="${r.id}">Approve</button><button class="link danger" data-act="reject" data-id="${r.id}">Decline</button></div></div>`}).join('')+'</div>';
}
function tPosts(){
  return`<div class="cols"><div><div class="card"><h3>New announcement</h3><p class="muted" style="margin:4px 0 8px">Every parent in this class sees it on their main screen. They cannot reply.</p>
  <input id="pTitle" placeholder="Title" aria-label="Title"><textarea id="pBody" placeholder="Details" aria-label="Details" style="margin-top:8px"></textarea>
  <label class="check"><input id="pPin" type="checkbox"> Pin to the top</label><button class="pri" data-act="post">Send announcement</button></div></div>
  <div class="side-col">${T.posts.map(a=>`<div class="card"><h3>${a.pinned?'📌 ':''}${esc(a.title)}</h3>${a.body?`<p style="margin:8px 0 0;white-space:pre-wrap">${esc(a.body)}</p>`:''}<div class="meta"><span>${fmt(a.created_at)}</span><button class="link danger" data-act="delPost" data-id="${a.id}">${armed=='p'+a.id?'Tap again to delete':'Delete'}</button></div></div>`).join('')||'<div class="card muted">No announcements yet.</div>'}</div></div>`;
}

/* ---------- Parent ---------- */
// Everything shown on the parent home screen (announcements first, then updates), for one child or all
function homeItems(){
  const fk=homeKid?K.kids.find(k=>k.id==homeKid):null;
  const ann=[...K.ann].filter(a=>!fk||a.class_id==fk.class_id).sort((a,b)=>(b.pinned-a.pinned)||(new Date(b.created_at)-new Date(a.created_at)));
  const per=K.upd.filter(u=>u.student_id||u.kind=='event').filter(u=>!fk||(u.student_id?u.student_id==fk.id:u.class_id==fk.class_id));
  return{fk,ann,per};
}
const newCount=()=>K.ann.filter(unread).length+K.upd.filter(u=>(u.student_id||u.kind=='event')&&unread(u)).length;
function pHome(){
  const{fk,ann,per}=homeItems(),n=ann.filter(unread).length+per.filter(unread).length,kid=id=>K.kids.find(k=>k.id==id);
  const cl=id=>{const k=K.kids.find(x=>x.class_id==id);return k&&k.classes?k.classes:{name:'',teacher_name:''}};
  const many=K.kids.length>1;
  // Which of the parent's children an announcement is for (only worth showing with more than one child)
  const forKid=a=>many?K.kids.filter(k=>k.class_id==a.class_id).map(k=>k.first_name+' '+k.last_initial).join(' and '):'';
  return`<p class="muted" style="margin:0 0 4px">Hello, ${esc(P.display_name)}</p>
  <div class="row"><h1>Announcements</h1>${n?`<span class="newpill">${n} new</span><button class="sp" data-act="seen">Mark all as seen</button>`:''}</div>
  ${many?`<div class="chips" role="group" aria-label="Show announcements for" style="margin-top:14px;align-items:center"><span class="muted">Show:</span>${[{id:'all',l:'All'}].concat(K.kids.map(k=>({id:k.id,l:k.first_name+' '+k.last_initial}))).map(c=>{const on=c.id=='all'?!fk:fk&&fk.id==c.id;return`<button class="chip ${on?'on':''}" aria-pressed="${!!on}" data-act="hkid" data-id="${c.id}">${esc(c.l)}</button>`}).join('')}</div>`:''}
  ${!K.kids.length?`<div class="card" style="margin-top:14px"><h3>Join your child’s class</h3><p class="muted" style="margin:4px 0 0">Use the class code from your teacher.</p><button class="pri" style="margin-top:10px" data-act="ptab" data-id="join">Join a class</button></div>`:''}
  <div class="cols" style="margin-top:16px"><div>${trErr&&wantsTr()?`<p class="muted">${esc(trErr)}</p>`:''}${ann.length?ann.map(a=>annView(a,cl(a.class_id),forKid(a))).join(''):`<div class="card muted">${fk?'No announcements for '+esc(fk.first_name)+'’s class yet.':'No announcements yet.'}</div>`}</div>
  <div class="sec side-col"><h2>Latest updates</h2>${per.length?`<div class="card"><ul>${per.map(u=>{const k=kid(u.student_id);return`<li class="${unread(u)?'unread':''}">${k?`<strong>${esc(k.first_name)}</strong>: `:''}${esc(u.text)} <span class="muted">· ${fmt(u.created_at)}</span>${u.kind=='event'?' <button class="link" data-act="ptab" data-id="calendar">See calendar</button>':''}</li>`}).join('')}</ul></div>`:'<div class="card muted">Nothing new yet. Scores, shared notes, mastered topics and calendar events show up here.</div>'}</div></div>`;
}
function pKids(){
  return`<h1>My children</h1><p class="muted" style="margin:6px 0 16px">Pick a child to see their progress, grades and notes from the teacher. View only.</p>
  ${K.kids.length?'<div class="cards">'+K.kids.map(k=>`<div class="card"><div class="row"><div><h3>${sname(k)}</h3><div class="muted">${esc(k.classes?k.classes.name:'')}${k.classes&&k.classes.teacher_name?' · '+esc(k.classes.teacher_name):''}</div></div><button class="pri sp" data-act="kid" data-id="${k.id}">See progress</button></div>${goalLine(k,K.wk[k.id])}</div>`).join('')+'</div>':'<div class="card muted">No children linked yet. Join your child’s class first.</div>'}
  <button style="margin-top:14px" data-act="ptab" data-id="join">Join another class</button>`;
}
function pChild(){
  const k=K.kids.find(x=>x.id==kidSel);
  const subjects=K.subjects.filter(s=>s.class_id==k.class_id);
  const progOf=id=>K.prog[k.id+'|'+id],statusOf=id=>{const p=progOf(id);return p?p.status:0};
  const scores=K.as.filter(a=>a.student_id==k.id),notes=K.notes.filter(n=>n.student_id==k.id);
  const topics=subjects.flatMap(s=>s.class_topics),mastered=topics.filter(t=>statusOf(t.id)==2).length;
  const avg=scores.length?Math.round(scores.reduce((a,x)=>a+pct(x),0)/scores.length):null;
  const att=attention(subjects,scores,progOf),groups=scoreGroups(subjects,scores);
  const notesHtml=`${notes.length?notes.map(n=>`<div class="card"><div class="muted">${fmt(n.created_at)}</div><p style="margin:6px 0 0;white-space:pre-wrap">${esc(n.body)}</p></div>`).join(''):'<div class="card muted">No shared notes yet.</div>'}`;
  if(ptab=='report')return reportCard(sname(k)+(k.classes?' · '+esc(k.classes.name)+(k.classes.teacher_name?' · '+esc(k.classes.teacher_name):''):''),subjects,scores,statusOf,'data-act="kid" data-id="'+k.id+'"');
  return`<button class="link" data-act="ptab" data-id="kids">← My children</button><div class="row" style="margin-top:6px"><h1>${sname(k)}</h1><button class="pri sp" data-act="report">Report card</button></div><p class="muted" style="margin:6px 0 0">${esc(k.classes?k.classes.name:'')}${k.classes&&k.classes.teacher_name?' · '+esc(k.classes.teacher_name):''} · View only</p>
  ${k.weekly_goal?`<div class="card" style="margin-top:14px">${goalLine(k,K.wk[k.id])}</div>`:''}
  <div class="tiles" style="margin-top:14px"><div class="tile"><div class="big">${mastered}<span class="muted" style="font-size:16px">/${topics.length}</span></div><div class="muted">topics mastered</div></div><div class="tile"><div class="big">${avg===null?'–':avg+'%'}</div><div class="muted">average score</div></div><div class="tile"><div class="big">${scores.length}</div><div class="muted">scores posted</div></div></div>
  <div class="cols"><div>${att.length?`<div class="sec"><h2>Worth a look</h2><div class="card"><ul class="att">${att.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div></div>`:''}
  <div class="sec"><h2>Progress by subject</h2>${subjects.length?subjects.map(s=>`<div class="card"><h3>${esc(s.name)}</h3>${subjectBar(s.class_topics,statusOf)}${s.class_topics.length?`<ul style="margin-top:8px">${s.class_topics.map(t=>`<li class="row"><span class="dot s${statusOf(t.id)}"></span>${esc(t.name)}<span class="muted sp">${LBL[statusOf(t.id)]}</span></li>`).join('')}</ul>`:''}</div>`).join('')+legend:'<div class="card muted">The teacher hasn’t added subjects yet.</div>'}</div>
  <div class="sec"><h2>Notes from the teacher</h2>${notesHtml}</div></div>
  <div class="sec side-col"><h2>Grades and scores</h2>${groups.length?groups.map(g=>(g.subj?gradeCard(g.subj,scores):'')+scoreChart(g.list,g.label,`<div style="margin-top:14px">${[...g.list].sort((x,y)=>x.taken_on<y.taken_on?1:-1).map(x=>{const cn=catName(subjects,x.category_id);return`<div class="sc2"><div><div class="n">${esc(x.title)}</div><div class="meta" style="margin-top:2px">${cn?esc(cn)+' · ':''}${fmtD(x.taken_on)}</div></div><span class="muted">${x.score}/${x.max_score}</span><span class="pct">${pct(x)}%</span></div>`}).join('')}</div>`)).join(''):'<div class="card muted">No scores posted yet.</div>'}</div></div>`;
}
function pJoin(){
  const st={pending:'Waiting for your teacher',approved:'Approved',rejected:'Declined'};
  return`<h1>Join a class</h1><p class="muted" style="margin:6px 0 16px">Your teacher approves every request before you can see anything.</p>
  <div class="cards"><div class="card"><h3>Enter the class code</h3><label class="muted" for="jCode" style="display:block;margin-top:8px">Class code from your teacher</label><input id="jCode" placeholder="e.g. K7M2QX" autocapitalize="characters" autocomplete="off">
  <div class="add"><input id="jFirst" placeholder="Child’s first name" aria-label="Child first name"><input id="jInit" placeholder="Initial" maxlength="2" aria-label="Child last initial" style="max-width:90px"></div>
  <button class="pri" style="margin-top:10px" data-act="join">Send request</button></div>
  <div class="card"><h3>Have a family code?</h3><p class="muted" style="margin:4px 0 0">If your teacher gave you a personal code for your child, you’re linked right away.</p><div class="add"><input id="fCode" placeholder="Family code" aria-label="Family code" autocapitalize="characters" autocomplete="off"><button class="pri" data-act="claim">Use code</button></div></div></div>
  ${K.reqs.length?`<div class="sec"><h2>My requests</h2><div class="card"><ul>${K.reqs.map(r=>`<li>${esc(r.child_first)} ${esc(r.child_initial)} <span class="tag ${r.status=='approved'?'on':''}">${st[r.status]||r.status}</span></li>`).join('')}</ul></div></div>`:''}`;
}

function pSettings(){
  return`<h1>Settings</h1>
  <div class="cards" style="margin-top:14px"><div class="card"><h3>Language for announcements</h3><p class="muted" style="margin:4px 0 8px">Teacher announcements are translated into this language for you automatically.</p>
  <select id="setLang" aria-label="Language for announcements"><option value="en">English (no translation)</option>${Object.entries(LANGS).map(([k,v])=>`<option value="${k}" ${P.language==k?'selected':''}>${esc(v)}</option>`).join('')}</select>
  <button class="pri" style="margin-top:10px" data-act="saveLang">Save language</button></div>
  <div class="card"><h3>Email alerts</h3>
  <label class="check"><input id="setEmail" type="checkbox" ${P.email_alerts?'checked':''}> Email me when the teacher posts an announcement or something new about my child</label>
  <p class="muted" style="margin:0 0 10px">You get a short summary, up to every 15 minutes. Emails say what’s new, not the scores or notes themselves. Turn this off any time.</p>
  <button class="pri" data-act="saveEmail">Save</button></div></div>`;
}

/* ---------- Support ---------- */
// Teachers open support tickets for the StudyPath team (saved in support_requests).
// Later they can be sent on to an email inbox or a help desk without changing this page.
// Parents get quick answers and are pointed to the school or their child's teacher.
let SUP={reqs:[],loaded:false};
const PRI={normal:'Normal',low:'Low: whenever you can',urgent:'Urgent: I can’t use StudyPath'};
const tno=id=>'SP-'+String(id).padStart(4,'0');
const TOPICS={help:'Help using StudyPath',problem:'Something isn’t working',idea:'Suggest an idea',account:'My account',other:'Something else'};
const SUPST={open:'Open',in_progress:'In progress',closed:'Closed'};
async function loadSupport(){
  if(P.role!='teacher'){SUP={reqs:[],loaded:true};return}
  const r=await sb.from('support_requests').select('id,subject,topic,priority,message,status,created_at').order('created_at',{ascending:false}).limit(20);
  SUP={reqs:r.data||[],loaded:true};
}
const FAQ={
  parent:[
    ['How do I join my child’s class?','Go to <strong>Join a class</strong> and enter the class code from the teacher, with your child’s first name and last initial. The teacher approves your request, then you’ll see everything. If the teacher gave you a family code, use that instead and you’re linked right away.'],
    ['Can I message the teacher here?','No. StudyPath is one-way on purpose, so teachers can share news without a pile of messages. To reach the teacher, use the school’s usual way, like email, the school office, or a note.'],
    ['Where are my child’s grades?','Go to <strong>My children</strong>, pick your child, then tap <strong>Report card</strong> for every subject with a mark and letter grade. Scores and notes are on your child’s page too.'],
    ['Can I read announcements in another language?','Yes. Go to <strong>Settings</strong> and pick a language. Announcements are translated for you automatically.'],
    ['How do I put StudyPath on my phone’s home screen?','iPhone: open it in Safari, tap Share (or ⋯ then Share), then Add to Home Screen. Android: open it in Chrome, tap ⋮, then Add to Home screen.'],
    ['Something in the app isn’t working. Who do I tell?','Let your child’s teacher know what happened. Teachers can contact the StudyPath team directly, and we’ll sort it out.']],
  teacher:[
    ['How do parents join my class?','Share your class code, or tap <strong>Copy letter for parents</strong> on your class page and send that. Parents ask to join, and you approve them in the <strong>Requests</strong> tab.'],
    ['What’s the difference between a class code and a family code?','The class code is for the whole class, and you approve each parent. A family code belongs to one student. A parent who uses it is linked to that child right away, without a request.'],
    ['How are grades worked out?','In <strong>Subjects</strong>, add types of work (like Tests 60% and Homework 40%). Each score counts toward its type, and the subject grade is the weighted average. Letter grades follow the Ontario scale.'],
    ['Can parents reply to me?','No. Everything is one-way. Parents can see announcements, events and anything you share, but they can’t message you here.'],
    ['How do I remove a parent?','Open the <strong>Students</strong> tab, tap <strong>Family code and parents</strong> under the student, then <strong>Remove</strong> next to the parent.'],
    ['A parent says something isn’t working. What do I do?','Open a ticket here and describe what the parent saw. Parents can’t open tickets themselves, so you’re their link to us.']]};
function supportView(){
  const faq=FAQ[P.role]||FAQ.parent,quick=`<div class="card faq">${faq.map(([q,a])=>`<details><summary>${q}</summary><p>${a}</p></details>`).join('')}</div>`;
  if(P.role!='teacher')return`<h1>Support</h1><p class="muted" style="margin:6px 0 16px">Quick answers to common questions.</p>
  <div class="cols"><div class="sec" style="margin-top:0"><h2>Quick answers</h2>${quick}</div>
  <div class="side-col"><div class="card"><h3>Need more help?</h3>
  <p style="margin:8px 0 0"><strong>Questions about your child</strong>, like grades, behaviour or homework: contact the school or your child’s teacher the usual way.</p>
  <p style="margin:10px 0 0"><strong>Something in the app isn’t working:</strong> tell your child’s teacher what happened. Teachers can contact the StudyPath team directly.</p></div></div></div>`;
  return`<h1>Support</h1><p class="muted" style="margin:6px 0 16px">Find a quick answer, or open a ticket with the StudyPath team. We’ll reply by email.</p>
  <div class="cols"><div>
  <div class="card"><h3>Contact StudyPath support</h3>
  <label class="muted" for="supSubj" style="display:block;margin-top:10px">Subject</label>
  <input id="supSubj" maxlength="120" placeholder="A short summary">
  <div class="evgrid"><label class="muted">What’s it about?<select id="supTopic">${Object.entries(TOPICS).map(([k,v])=>`<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
  <label class="muted">How urgent?<select id="supPri">${Object.entries(PRI).map(([k,v])=>`<option value="${k}">${esc(v)}</option>`).join('')}</select></label></div>
  <label class="muted" for="supMsg" style="display:block;margin-top:10px">Details</label>
  <textarea id="supMsg" maxlength="4000" placeholder="What happened, what you expected, and the steps to see it again"></textarea>
  <p class="muted" style="margin:6px 0 10px;font-size:13px">Please don’t include grades or private details about a student. We’ll reply to <strong>${esc(U.email||'your account email')}</strong>.</p>
  <button class="pri" data-act="supSend">Open ticket</button></div>
  <div class="sec"><h2>My tickets</h2>${!SUP.loaded?'<div class="card muted">Loading…</div>':SUP.reqs.length?SUP.reqs.map(r=>`<div class="card"><div class="row"><h3><span class="muted" style="font-weight:600">${tno(r.id)}</span> ${esc(r.subject)}</h3><span class="tag sp ${r.status=='closed'?'':'on'}">${SUPST[r.status]||esc(r.status)}</span></div><p class="muted" style="margin:6px 0 0;white-space:pre-wrap;overflow-wrap:anywhere">${esc(r.message.length>220?r.message.slice(0,220)+'…':r.message)}</p><div class="meta"><span>${esc(TOPICS[r.topic]||r.topic)}</span>${r.priority=='urgent'?'<span class="warn" style="font-weight:600">Urgent</span>':''}<span>Opened ${fmt(r.created_at)}</span></div></div>`).join(''):'<div class="card muted">You haven’t opened any tickets yet.</div>'}</div>
  </div>
  <div class="sec side-col"><h2>Quick answers</h2>${quick}</div></div>`;
}

/* ---------- Parent menu ---------- */
const ICO={
  home:'M3 11l18-5v12L3 14v-3zM11.6 16.8a3 3 0 1 1-5.8-1.6',
  kids:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  cal:'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
  join:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM19 8v6M22 11h-6',
  set:'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1',
  out:'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  help:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01',
  menu:'M4 6h16M4 12h16M4 18h16',x:'M6 6l12 12M18 6L6 18',
  eye:'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  eyeOff:'M17.9 17.9A10 10 0 0 1 12 19c-6.4 0-10-7-10-7a18 18 0 0 1 4.1-5.1M9.9 5.2A9 9 0 0 1 12 5c6.4 0 10 7 10 7a18 18 0 0 1-2.2 3.2M14.1 14.1a3 3 0 1 1-4.2-4.2M2 2l20 20'};
const svg=d=>`<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
// Menu items: [key, label, icon, badge count, data-act, data-id]
function menuItems(n){
  if(P.role=='teacher')return{cur:tpage=='calendar'?'tcal':tpage=='support'?'support':'classes',items:[
    ['classes','My classes',ICO.kids,0,'back',''],['tcal','Calendar',ICO.cal,0,'tcal',''],['support','Support',ICO.help,0,'support','']]};
  return{cur:ptab=='child'||ptab=='report'?'kids':ptab,items:[
    ['home','Announcements',ICO.home,n,'ptab','home'],['kids','My children',ICO.kids,0,'ptab','kids'],['calendar','Calendar',ICO.cal,0,'ptab','calendar'],['join','Join a class',ICO.join,0,'ptab','join'],['settings','Settings',ICO.set,0,'ptab','settings'],['support','Support',ICO.help,0,'support','']]};
}
function sideView(n){
  const{cur,items}=menuItems(n),mob=phone.matches,open=mob?mobOpen:deskOpen;
  return`<button class="it" data-act="side" aria-label="${open?'Close menu':'Open menu'}" aria-expanded="${open}" title="${open?'Close menu':'Open menu'}"><span class="ic">${svg(mob?ICO.x:ICO.menu)}</span></button>
  <div class="sbrand"><span class="logo" aria-hidden="true">S</span><span class="lbl">StudyPath <b>Classroom</b></span></div>
  ${items.map(([k,l,ic,b,act,id])=>`<button class="it${cur==k?' on':''}" data-act="${act}" data-id="${id}"${cur==k?' aria-current="page"':''} title="${l}"><span class="ic">${svg(ic)}${b?`<span class="dotn badge" aria-label="${b} new">${b}</span>`:''}</span><span class="lbl">${l}</span></button>`).join('')}
  <span class="gap"></span><button class="it" data-act="out" title="Sign out"><span class="ic">${svg(ICO.out)}</span><span class="lbl">Sign out</span></button>`;
}

/* ---------- Page ---------- */
function render(){
  const out='<button class="link" data-act="out">Sign out</button>';
  const signed=!!(U&&P);
  document.body.classList.toggle('menu',signed);
  $('side').hidden=!signed;
  if(!signed){mobOpen=false;$('scrim').className='scrim';document.title='StudyPath Classroom'}
  if(!U){$('nav').innerHTML='<span class="brand">StudyPath <b>Classroom</b></span><span class="beta">beta</span>';$('app').innerHTML=authView();return}
  if(!P){$('nav').innerHTML='<span class="brand">StudyPath <b>Classroom</b></span>'+out;$('app').innerHTML=(msg?`<p class="warn">${esc(msg)}</p>`:'')+'<div class="card muted">Loading your account…</div>';return}
  let body;
  if(P.role=='teacher')body=tpage=='support'?supportView():tpage=='calendar'?tCalendar():cls&&T.classes.find(x=>x.id==cls)?(stu&&T.students.find(x=>x.id==stu)?tStudent():tClass()):tClasses();
  else body=ptab=='support'?supportView():ptab=='join'?pJoin():ptab=='settings'?pSettings():ptab=='calendar'?pCalendar():ptab=='kids'?pKids():(ptab=='child'||ptab=='report')&&kidSel&&K.kids.find(x=>x.id==kidSel)?pChild():pHome();
  // Left menu (computer) or slide-in menu (phone), the same for teachers and parents
  const n=P.role=='parent'?newCount():0,side=$('side');
  side.className='side'+(deskOpen?' open':'')+(mobOpen?' mob':'');
  side.innerHTML=sideView(n);
  $('scrim').className=mobOpen?'scrim show':'scrim';
  document.title=(n?`(${n}) `:'')+'StudyPath Classroom';
  // On a phone the top bar holds the ☰ button; on a computer it's hidden and the left menu takes over
  $('nav').innerHTML=`<button class="ham" data-act="side" aria-label="Open menu" aria-expanded="${mobOpen}">${svg(ICO.menu)}</button><span class="brand">StudyPath <b>Classroom</b></span>${n?`<span class="dotn sp" style="background:var(--gold);color:#2B1A1F;font-weight:700" aria-label="${n} new">${n}</span>`:''}`;
  $('app').innerHTML=(info?`<div class="banner">${esc(info)}</div>`:'')+(msg?`<p class="warn">${esc(msg)}</p>`:'')+body;
  document.querySelectorAll('#app .danger').forEach(b=>{if(/^Tap again/.test(b.textContent))b.classList.add('armed')});
}

document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-act]');if(!b||busy)return;
  const a=b.dataset.act,id=b.dataset.id;
  if(!['delStu','unlink','delPost','newCode','delSubj','delTopic','delScore','delNote','delCat','delEv'].includes(a))armed=null;
  if(a!='copy'&&a!='copyLetter')copied='';
  if(a=='pwEye'){const i=$('ap');if(!i)return;const show=i.type=='password';i.type=show?'text':'password';const l=show?'Hide password':'Show password';
    b.setAttribute('aria-pressed',show);b.setAttribute('aria-label',l);b.title=l;b.innerHTML=svg(show?ICO.eyeOff:ICO.eye);i.focus();return}
  if(a=='mode'){mode=mode=='in'?'up':'in';msg='';return render()}
  if(a=='role'){draft={n:val('an'),e:val('ae')};signRole=id;return render()}
  if(a=='auth'){
    const email=val('ae'),password=val('ap');draft={n:val('an'),e:email};
    if(!email||!password){msg='Enter your email and password.';return render()}
    if(mode=='up'&&!val('an')){msg='Enter your name.';return render()}
    busy=true;
    const r=mode=='up'?await sb.auth.signUp({email,password,options:{data:{name:val('an'),role:signRole}}}):await sb.auth.signInWithPassword({email,password});
    busy=false;msg=r.error?r.error.message:(mode=='up'&&!r.data.session?'Check your email to confirm your account, then sign in.':'');
    if(!r.error&&r.data.session){U=r.data.user;draft={n:'',e:''};return load()}
    return render();
  }
  if(a=='out'){await sb.auth.signOut();U=null;P=null;cls=null;stu=null;kidSel=null;ptab='home';homeKid=null;mobOpen=false;msg='';info='';TR={};trLang='';trErr='';showOrig=new Set();tpage='classes';calSel=null;calForm=false;calM=null;E=[];return load()}
  /* parent menu */
  if(a=='side'){if(phone.matches)mobOpen=!mobOpen;else{deskOpen=!deskOpen;try{localStorage.setItem('sp-side',deskOpen?'1':'0')}catch(err){}}return render()}
  if(a=='hkid'){homeKid=id=='all'?null:id;return render()}
  if(a=='report'){if(P.role=='teacher')stuReport=!stuReport;else ptab='report';window.scrollTo&&window.scrollTo(0,0);return render()}
  if(a=='print'){window.print();return}
  if(a=='support'){if(P.role=='teacher'){tpage='support';cls=null;stu=null}else{ptab='support';kidSel=null}mobOpen=false;msg='';window.scrollTo&&window.scrollTo(0,0);render();await loadSupport();return render()}
  if(a=='supSend'){
    if(P.role!='teacher')return;
    const subject=val('supSubj'),topic=val('supTopic'),priority=val('supPri'),message=val('supMsg');
    if(!subject||!message){msg='Add a subject and some details first.';return render()}
    busy=true;const r=await sb.from('support_requests').insert({role:'teacher',name:P.display_name,email:U.email||null,subject,topic,priority,message}).select('id').single();busy=false;
    if(r.error){msg=/try again tomorrow/.test(r.error.message)?r.error.message:'Your ticket didn’t send. Please try again.';return render()}
    info=`Thanks! Ticket ${tno(r.data.id)} is open. We’ll reply to ${U.email||'your email'}.`;msg='';await loadSupport();window.scrollTo&&window.scrollTo(0,0);return render()}
  if(a=='fam'){famOpen.has(id)?famOpen.delete(id):famOpen.add(id);return render()}
  if(a=='trToggle'){showOrig.has(id)?showOrig.delete(id):showOrig.add(id);return render()}
  /* calendar (teacher and parent) */
  if(a=='calDay'){calSel=calSel==id?null:id;return render()}
  if(a=='calPrev'||a=='calNext'){calM=new Date(calM.getFullYear(),calM.getMonth()+(a=='calPrev'?-1:1),1);return render()}
  if(a=='calToday'){const n=new Date();calM=new Date(n.getFullYear(),n.getMonth(),1);calSel=todayYmd();return render()}
  if(a=='calAll'){calSel=null;return render()}
  msg='';info='';
  if(a=='copy'||a=='copyLetter'){
    const c=T.classes.find(x=>x.id==cls);
    const text=a=='copy'?id:`Hello! Our class is on StudyPath Classroom. Open ${joinUrl()} and create a parent account. Then choose Join, enter the class code ${c?c.class_code:''} and your child’s first name and last initial. I will approve your request. Announcements and updates appear on your main screen. There is no messaging in the app.`;
    try{await navigator.clipboard.writeText(text);copied=a=='copy'?id:'letter'}catch(err){msg='Copy was blocked. Select the text and copy it by hand.'}
    return render();
  }
  /* teacher */
  if(a=='back'){cls=null;stu=null;tpage='classes';mobOpen=false;return load()}
  if(a=='tcal'){tpage='calendar';mobOpen=false;calSel=null;calForm=false;window.scrollTo&&window.scrollTo(0,0);return render()}
  if(a=='calNew'){calForm=true;return render()}
  if(a=='calCancel'){calForm=false;return render()}
  if(a=='calEdit'){if(!E.find(x=>x.id==id))return render();calForm=id;window.scrollTo&&window.scrollTo(0,0);return render()}
  if(a=='calSave'){
    const all=!!($('evAll')&&$('evAll').checked),title=val('evTitle'),d=val('evDate'),end=val('evEnd'),st=all?'':val('evStart'),et=all?'':val('evStop'),det=($('evDetails')||{value:''}).value.trim();
    const clsId=val('evClass')||cls||(T.classes[0]&&T.classes[0].id);
    if(!title||!/^\d{4}-\d{2}-\d{2}$/.test(d)){msg='Add a title and a date.';return render()}
    if(end&&end<d){msg='The last day can’t be before the first day.';return render()}
    if(end&&(pDate(end)-pDate(d))/DAY>60){msg='Events can last up to 60 days.';return render()}
    if(!all&&!st){msg='Add a start time, or tick All day.';return render()}
    if(et&&!st){msg='Add a start time, or leave both times empty.';return render()}
    if(st&&et&&(!end||end==d)&&et<=st){msg='The end time must be after the start time.';return render()}
    const row={title:title.slice(0,100),details:det.slice(0,1000),starts_on:d,ends_on:end&&end!=d?end:null,start_time:st||null,end_time:et||null};
    const editId=typeof calForm=='string'?calForm:null;
    if(editId&&!E.find(x=>x.id==editId)){calForm=false;msg='That event was deleted, so it can’t be changed.';return render()}
    busy=true;
    const r=editId?await sb.from('class_events').update(row).eq('id',editId):await sb.from('class_events').insert({class_id:clsId,...row});
    busy=false;
    if(r.error){msg=r.error.message;return render()}
    calForm=false;calSel=d;calM=new Date(pDate(d).getFullYear(),pDate(d).getMonth(),1);info=editId?'Changes saved. Parents see the new details now.':'Event posted. Parents in the class can see it now.';return load();
  }
  if(a=='delEv'){if(armed!='ev'+id){armed='ev'+id;return render()}armed=null;return run(sb.from('class_events').delete().eq('id',id),'Event deleted.')}
  if(a=='open'){cls=id;stu=null;ctab='students';tpage='classes';return load()}
  if(a=='ctab'){ctab=id;return render()}
  if(a=='stu'){stu=id;stuReport=false;noteDraft='';noteVis='private';window.scrollTo&&window.scrollTo(0,0);return load()}
  if(a=='backStu'){stu=null;stuReport=false;ctab='students';return load()}
  if(a=='addClass'){
    const name=val('cName');if(!name){msg='Give the class a name.';return render()}
    busy=true;const r=await sb.from('classes').insert({name,grade:val('cGrade')}).select('id').single();busy=false;
    if(r.error){msg=r.error.message;return render()}
    cls=r.data.id;ctab='students';info='Class created. Add your students next.';return load();
  }
  if(a=='addStu'){const f=val('sFirst'),i=val('sInit');if(!f||!i){msg='Enter a first name and last initial.';return render()}return run(sb.from('students').insert({class_id:cls,first_name:f,last_initial:i}))}
  if(a=='delStu'){if(armed!='s'+id){armed='s'+id;return render()}armed=null;return run(sb.from('students').delete().eq('id',id))}
  if(a=='newFam')return run(sb.rpc('new_family_code',{p_student:id}),'New family code created. The old one no longer works.');
  if(a=='unlink'){if(armed!='l'+id){armed='l'+id;return render()}armed=null;return run(sb.from('guardian_links').delete().eq('id',id),'Parent removed. If you shared the family code, get a new one.')}
  if(a=='approve'){const sid=($('sel-'+id)||{}).value;if(!sid){msg='Pick the matching student first.';return render()}return run(sb.rpc('approve_join',{p_request:id,p_student:sid}),'Parent approved.')}
  if(a=='reject')return run(sb.rpc('reject_join',{p_request:id}),'Request declined.');
  if(a=='post'){const t=val('pTitle');if(!t){msg='Add a title.';return render()}return run(sb.from('announcements').insert({class_id:cls,title:t,body:val('pBody'),pinned:!!($('pPin')||{}).checked}),'Announcement sent to all parents in this class.')}
  if(a=='delPost'){if(armed!='p'+id){armed='p'+id;return render()}armed=null;return run(sb.from('announcements').delete().eq('id',id))}
  if(a=='newCode'){if(armed!='code'){armed='code';return render()}armed=null;return run(sb.rpc('new_class_code',{p_class:cls}),'New class code created. The old code no longer works.')}
  if(a=='addSubj'){const n=val('subjNew');if(!n){msg='Enter a subject name.';return render()}return run(sb.from('class_subjects').insert({class_id:cls,name:n}))}
  if(a=='delSubj'){if(armed!='sj'+id){armed='sj'+id;return render()}armed=null;return run(sb.from('class_subjects').delete().eq('id',id))}
  if(a=='addTopic'){const n=val('tn-'+id);if(!n){msg='Enter a topic name.';return render()}return run(sb.from('class_topics').insert({subject_id:id,name:n}))}
  if(a=='delTopic'){if(armed!='tp'+id){armed='tp'+id;return render()}armed=null;return run(sb.from('class_topics').delete().eq('id',id))}
  if(a=='tst'){const v=+b.dataset.v;if(T.prog[id]&&T.prog[id].status==v)return render();return run(sb.rpc('set_topic_status',{p_student:stu,p_topic:id,p_status:v}),v==2?'Marked as mastered. Parents get an update.':'')}
  if(a=='addScore'){
    const t=val('aT'),sc=parseFloat(val('aS')),mx=parseFloat(val('aM')),[sj,cat]=val('aSub').split('|');
    if(!t||!isFinite(sc)||!isFinite(mx)){msg='Enter a test name, a score and what it is out of.';return render()}
    if(sc<0){msg='A score can’t be a negative number.';return render()}
    if(mx<=0||mx>1000){msg='“Out of” must be between 1 and 1000.';return render()}
    if(sc>mx){msg=`The score can’t be more than it’s out of (${mx}). That would be over 100%.`;return render()}
    return run(sb.from('assessments').insert({student_id:stu,subject_id:sj||null,category_id:(sj&&cat)||null,title:t,score:sc,max_score:mx}),'Score saved. Parents can see it now.');
  }
  if(a=='addCat'){
    const n=val('gn-'+id),w=parseFloat(val('gw-'+id));
    if(!n||!isFinite(w)||w<=0||w>100){msg='Enter a type of work and how much it counts, from 1 to 100%.';return render()}
    return run(sb.from('grade_categories').insert({subject_id:id,name:n,weight:w}));
  }
  if(a=='delCat'){if(armed!='gc'+id){armed='gc'+id;return render()}armed=null;return run(sb.from('grade_categories').delete().eq('id',id))}
  if(a=='delScore'){if(armed!='as'+id){armed='as'+id;return render()}armed=null;return run(sb.from('assessments').delete().eq('id',id))}
  if(a=='nvis'){noteDraft=($('nBody')||{value:''}).value;noteVis=id;return render()}
  if(a=='addNote'){
    const body=($('nBody')||{value:''}).value.trim();if(!body){msg='Write the note first.';return render()}
    const vis=noteVis;noteDraft='';
    return run(sb.from('notes').insert({student_id:stu,body,visibility:vis}),vis=='shared'?'Note saved and shared with parents.':'Private note saved. Only you can see it.');
  }
  if(a=='delNote'){if(armed!='nt'+id){armed='nt'+id;return render()}armed=null;return run(sb.from('notes').delete().eq('id',id))}
  if(a=='saveGoal'){
    const g=Number(val('gGoal')),f=val('gFocus');
    if(!Number.isInteger(g)||g<1||g>20){msg='Enter a goal from 1 to 20 topics.';return render()}
    return run(sb.from('students').update({weekly_goal:g,goal_focus:f.slice(0,140)}).eq('id',stu),'Goal saved. Parents can see it now.');
  }
  if(a=='clearGoal')return run(sb.from('students').update({weekly_goal:null,goal_focus:''}).eq('id',stu),'Goal removed.');
  if(a=='saveLang'){
    const l=val('setLang');if(l!='en'&&!LANGS[l]){msg='Pick a language from the list.';return render()}
    showOrig=new Set();trErr='';
    return run(sb.from('profiles').update({language:l}).eq('id',U.id),l=='en'?'Announcements will show in English.':'Saved. Announcements will be translated for you.');
  }
  if(a=='saveEmail'){
    const on=!!($('setEmail')||{}).checked;
    return run(sb.from('profiles').update({email_alerts:on}).eq('id',U.id),on?'Email alerts are on.':'Email alerts are off.');
  }
  /* parent */
  if(a=='ptab'){ptab=id;kidSel=null;mobOpen=false;window.scrollTo&&window.scrollTo(0,0);return render()}
  if(a=='kid'){kidSel=id;ptab='child';mobOpen=false;window.scrollTo&&window.scrollTo(0,0);return render()}
  if(a=='seen'){P.updates_seen_at=new Date().toISOString();return run(sb.from('profiles').update({updates_seen_at:P.updates_seen_at}).eq('id',U.id))}
  if(a=='join'){const c=val('jCode'),f=val('jFirst'),i=val('jInit');if(!c||!f||!i){msg='Enter the class code, your child’s first name and last initial.';return render()}return run(sb.rpc('request_join',{p_code:c,p_first:f,p_initial:i}),'Request sent. Your teacher will approve it.')}
  if(a=='claim'){const c=val('fCode');if(!c){msg='Enter the family code.';return render()}const r=await run(sb.rpc('claim_family_code',{p_code:c}),'Linked! Your child now appears on your Home screen.');if(!r.error){ptab='home';render()}return}
});
// Switching between phone and computer width redraws the menu; Escape closes the phone menu
phone.addEventListener('change',()=>{mobOpen=false;render()});
// Ticking All day hides the time boxes without redrawing the form (so typed text stays)
document.addEventListener('change',e=>{
  if(e.target&&e.target.id=='evAll'){const t=$('evTimes');if(t)t.hidden=e.target.checked}
  // When the date changes, move Last day with it if it was the same day, empty or now before the date
  if(e.target&&e.target.id=='evDate'){const d=e.target.value,end=$('evEnd'),prev=e.target.dataset.prev;
    if(end&&d){if(!end.value||end.value==prev||end.value<d)end.value=d;end.min=d}e.target.dataset.prev=d}
});
document.addEventListener('keydown',e=>{
  if(e.key=='Escape'&&mobOpen){mobOpen=false;render();const h=document.querySelector('nav .ham');if(h)h.focus();return}
  if(e.key!='Enter')return;const id=e.target.id||'';
  if(id.indexOf('tn-')==0){const b=document.querySelector(`[data-act="addTopic"][data-id="${id.slice(3)}"]`);if(b)b.click();return}
  if(id.indexOf('gw-')==0){const b=document.querySelector(`[data-act="addCat"][data-id="${id.slice(3)}"]`);if(b)b.click();return}
  const m={ap:'auth',cName:'addClass',sInit:'addStu',jInit:'join',fCode:'claim',subjNew:'addSubj',aM:'addScore'}[id];if(m){const b=document.querySelector(`[data-act="${m}"]`);if(b)b.click()}
});
(async()=>{
  const{data:{session}}=await sb.auth.getSession();U=session?session.user:null;
  sb.auth.onAuthStateChange((_e,s)=>{const n=s?s.user:null;if((n&&n.id)!==(U&&U.id)){U=n;load()}});
  load();
})();
