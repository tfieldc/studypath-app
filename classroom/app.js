// StudyPath Classroom (Canada). Talks ONLY to the studypath-classroom-ca Supabase project.
// This is a different database from the original student tracker in the folder above.
const SB_URL='https://cfmievuuhtrxuythtnzu.supabase.co';
const SB_KEY='sb_publishable_IU1P5mx6pGcEFAjJHfBKcA_6XINljeZ'; // public by design; row-level security protects the data
const sb=supabase.createClient(SB_URL,SB_KEY);
const $=id=>document.getElementById(id),val=id=>($(id)||{value:''}).value.trim();
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fmt=t=>new Date(t).toLocaleDateString(undefined,{month:'short',day:'numeric'});
let U=null,P=null,mode='in',signRole='parent',draft={n:'',e:''},msg='',info='',busy=false,armed=null,copied='';
let cls=null,ctab='students',ptab='home';
let T={classes:[],students:[],reqs:[],posts:[]},K={kids:[],ann:[],upd:[],reqs:[]};
const unread=x=>!!P&&new Date(x.created_at)>new Date(P.updates_seen_at);
const sname=s=>esc(s.first_name)+' '+esc(s.last_initial);
const joinUrl=()=>location.origin+location.pathname;

async function load(){
  if(!U){P=null;return render()}
  const p=await sb.from('profiles').select('display_name,role,updates_seen_at').eq('id',U.id).maybeSingle();
  if(p.error||!p.data){msg=p.error?p.error.message:'Your profile is still being set up. Refresh in a moment.';P=null;return render()}
  P=p.data;
  if(P.role=='teacher')await loadTeacher();else await loadParent();
  render();
}
async function loadTeacher(){
  const c=await sb.from('classes').select('id,name,grade,class_code,created_at,students(id)').order('created_at',{ascending:false});
  if(c.error)msg=c.error.message;
  T.classes=c.data||[];
  if(cls&&!T.classes.find(x=>x.id==cls))cls=null;
  if(!cls){T.students=[];T.reqs=[];T.posts=[];return}
  const [s,r,a]=await Promise.all([
    sb.from('students').select('id,first_name,last_initial,family_code,guardian_links(id,parent_name)').eq('class_id',cls).order('first_name'),
    sb.from('join_requests').select('id,parent_name,child_first,child_initial,created_at').eq('class_id',cls).eq('status','pending').order('created_at'),
    sb.from('announcements').select('id,title,body,pinned,created_at').eq('class_id',cls).order('created_at',{ascending:false})]);
  const e=s.error||r.error||a.error;if(e)msg=e.message;
  T.students=s.data||[];T.reqs=r.data||[];T.posts=a.data||[];
}
async function loadParent(){
  const [k,a,u,r]=await Promise.all([
    sb.from('students').select('id,first_name,last_initial,class_id,classes(name,teacher_name)').order('first_name'),
    sb.from('announcements').select('id,class_id,title,body,pinned,created_at').order('created_at',{ascending:false}).limit(30),
    sb.from('updates').select('id,student_id,kind,text,created_at').order('created_at',{ascending:false}).limit(40),
    sb.from('join_requests').select('id,child_first,child_initial,status,created_at').order('created_at',{ascending:false}).limit(10)]);
  const e=k.error||a.error||u.error||r.error;if(e)msg=e.message;
  K={kids:k.data||[],ann:a.data||[],upd:u.data||[],reqs:r.data||[]};
}
async function run(p,ok){busy=true;const r=await p;busy=false;msg=r&&r.error?r.error.message:'';info=r&&r.error?'':(ok||'');await load();return r}

/* ---------- Sign in ---------- */
function authView(){
  const up=mode=='up';
  return`<h1>${up?'Create your account':'Welcome back'}</h1><p class="muted" style="margin:6px 0 16px">Class announcements and progress, shared between teachers and families. One-way only: there is no messaging.</p>
  <div class="card">${up?`<p class="muted" style="margin:0 0 6px">I am a</p><div class="chips" style="margin-bottom:12px">${['parent','teacher'].map(r=>`<button class="chip ${signRole==r?'on':''}" aria-pressed="${signRole==r}" data-act="role" data-id="${r}">${r=='parent'?'Parent or guardian':'Teacher'}</button>`).join('')}</div><label class="muted" for="an">Your name (this is what the teacher or parents see)</label><input id="an" autocomplete="name" value="${esc(draft.n)}" style="margin-bottom:10px">`:''}
  <label class="muted" for="ae">Email</label><input id="ae" type="email" autocomplete="email" value="${esc(draft.e)}" style="margin-bottom:10px">
  <label class="muted" for="ap">Password</label><input id="ap" type="password" autocomplete="${up?'new-password':'current-password'}">
  <button class="pri" style="margin-top:12px" data-act="auth">${up?'Sign up':'Sign in'}</button>
  <p class="warn" style="margin:10px 0 0">${esc(msg)}</p>
  <button class="link" data-act="mode">${up?'I already have an account':'Create an account'}</button></div>`;
}

/* ---------- Teacher ---------- */
function tClasses(){
  return`<h1>My classes</h1><p class="muted" style="margin:6px 0 16px">Create a class, add your students, then give parents the class code.</p>
  <div class="card"><h3>New class</h3><div class="add"><input id="cName" placeholder="Class name, e.g. Room 12" aria-label="Class name"><input id="cGrade" placeholder="Grade" aria-label="Grade" style="max-width:90px"><button class="pri" data-act="addClass">Create</button></div></div>
  ${T.classes.map(c=>`<div class="card"><div class="row"><h3>${esc(c.name)}</h3><span class="muted">${c.grade?'Grade '+esc(c.grade)+' · ':''}${c.students.length} student${c.students.length==1?'':'s'}</span><button class="link sp" data-act="open" data-id="${c.id}">Open</button></div><div class="muted" style="margin-top:6px">Class code <strong>${esc(c.class_code)}</strong></div></div>`).join('')||'<div class="card muted">No classes yet. Create your first one above.</div>'}`;
}
function tClass(){
  const c=T.classes.find(x=>x.id==cls);
  const tabs=[['students','Students'],['requests','Requests'+(T.reqs.length?` (${T.reqs.length})`:'')],['posts','Announcements']];
  return`<button class="link" data-act="back">← All classes</button><h1 style="margin-top:6px">${esc(c.name)}</h1>
  <div class="card" style="margin-top:12px"><div class="muted">Class code for parents</div><div class="row" style="margin-top:6px"><span class="code">${esc(c.class_code)}</span><button data-act="copy" data-id="${esc(c.class_code)}">${copied==c.class_code?'Copied!':'Copy code'}</button><button data-act="copyLetter">${copied=='letter'?'Copied!':'Copy letter for parents'}</button></div>
  <div style="margin-top:8px"><button class="link danger" data-act="newCode">${armed=='code'?'Tap again. The old code will stop working':'Get a new class code'}</button></div></div>
  <div class="chips" style="margin:14px 0">${tabs.map(([k,l])=>`<button class="chip ${ctab==k?'on':''}" data-act="ctab" data-id="${k}">${l}</button>`).join('')}</div>`+(ctab=='students'?tStudents():ctab=='requests'?tRequests():tPosts());
}
function tStudents(){
  return`<div class="card"><h3>Add a student</h3><p class="muted" style="margin:4px 0 0">First name and last initial only.</p><div class="add"><input id="sFirst" placeholder="First name" aria-label="First name"><input id="sInit" placeholder="Initial" maxlength="2" aria-label="Last initial" style="max-width:90px"><button class="pri" data-act="addStu">Add</button></div></div>
  ${T.students.map(s=>`<div class="card"><div class="row"><h3>${sname(s)}</h3><button class="link danger sp" data-act="delStu" data-id="${s.id}">${armed=='s'+s.id?'Tap again to delete':'Delete student'}</button></div>
  <div class="muted" style="margin-top:6px">Family code <strong>${esc(s.family_code)}</strong> <button class="link" data-act="copy" data-id="${esc(s.family_code)}">${copied==s.family_code?'Copied!':'Copy'}</button> <button class="link" data-act="newFam" data-id="${s.id}">New code</button></div>
  <div style="margin-top:8px">${s.guardian_links.length?s.guardian_links.map(g=>`<div class="row"><span>${esc(g.parent_name)}</span><button class="link danger sp" data-act="unlink" data-id="${g.id}">${armed=='l'+g.id?'Tap again to remove':'Remove'}</button></div>`).join(''):'<span class="muted">No parents linked yet.</span>'}</div></div>`).join('')||'<div class="card muted">No students yet.</div>'}`;
}
function tRequests(){
  if(!T.reqs.length)return'<div class="card muted">No parents are waiting. When a parent enters your class code, their request shows up here.</div>';
  return T.reqs.map(r=>{
    const m=T.students.find(s=>s.first_name.toLowerCase()==r.child_first.toLowerCase()&&s.last_initial.toLowerCase()==r.child_initial.toLowerCase());
    return`<div class="card"><h3>${esc(r.parent_name)}</h3><p class="muted" style="margin:4px 0 8px">says their child is <strong>${esc(r.child_first)} ${esc(r.child_initial)}</strong> · ${fmt(r.created_at)}</p>
    <label class="muted" for="sel-${r.id}">Match to a student in your class</label>
    <select id="sel-${r.id}"><option value="">Pick a student</option>${T.students.map(s=>`<option value="${s.id}" ${m&&m.id==s.id?'selected':''}>${sname(s)}</option>`).join('')}</select>
    <div class="row" style="margin-top:10px"><button class="pri" data-act="approve" data-id="${r.id}">Approve</button><button class="link danger" data-act="reject" data-id="${r.id}">Decline</button></div></div>`}).join('');
}
function tPosts(){
  return`<div class="card"><h3>New announcement</h3><p class="muted" style="margin:4px 0 8px">Every parent in this class sees it on their main screen. They cannot reply.</p>
  <input id="pTitle" placeholder="Title, e.g. Field trip Friday" aria-label="Title"><textarea id="pBody" placeholder="Details" aria-label="Details" style="margin-top:8px"></textarea>
  <label class="check"><input id="pPin" type="checkbox"> Pin to the top</label><button class="pri" data-act="post">Send announcement</button></div>
  ${T.posts.map(a=>`<div class="card"><div class="row"><h3>${a.pinned?'📌 ':''}${esc(a.title)}</h3><span class="muted sp">${fmt(a.created_at)}</span></div>${a.body?`<p style="margin:8px 0;white-space:pre-wrap">${esc(a.body)}</p>`:''}<button class="link danger" data-act="delPost" data-id="${a.id}">${armed=='p'+a.id?'Tap again to delete':'Delete'}</button></div>`).join('')||'<div class="card muted">No announcements yet.</div>'}`;
}

/* ---------- Parent ---------- */
function pHome(){
  const n=K.upd.filter(unread).length,kid=id=>K.kids.find(k=>k.id==id);
  const ann=[...K.ann].sort((a,b)=>(b.pinned-a.pinned)||(new Date(b.created_at)-new Date(a.created_at)));
  const cl=id=>{const k=K.kids.find(x=>x.class_id==id);return k&&k.classes?k.classes:{name:'',teacher_name:''}};
  const per=K.upd.filter(u=>u.student_id);
  return`<h1>Hello, ${esc(P.display_name)}</h1>
  ${n?`<div class="banner" style="margin-top:12px"><div class="row"><strong>${n} new update${n==1?'':'s'}</strong><button class="sp" data-act="seen">Mark all as seen</button></div></div>`:''}
  ${!K.kids.length?`<div class="card" style="margin-top:14px"><h3>Join your child’s class</h3><p class="muted" style="margin:4px 0 0">Use the class code from your teacher. Go to the Join tab to enter it.</p><button class="pri" style="margin-top:10px" data-act="ptab" data-id="join">Join a class</button></div>`:''}
  <div class="sec"><h2>Announcements</h2>${ann.length?ann.map(a=>{const c=cl(a.class_id);return`<div class="card ${unread(a)?'unread':''}"><div class="row"><h3>${a.pinned?'📌 ':''}${esc(a.title)}</h3><span class="muted sp">${fmt(a.created_at)}</span></div>${a.body?`<p style="margin:8px 0;white-space:pre-wrap">${esc(a.body)}</p>`:''}<div class="muted">${esc(c.teacher_name)}${c.name?' · '+esc(c.name):''}</div></div>`}).join(''):'<div class="card muted">No announcements yet.</div>'}</div>
  <div class="sec"><h2>Updates about your child</h2>${per.length?`<div class="card"><ul>${per.map(u=>{const k=kid(u.student_id);return`<li class="${unread(u)?'unread':''}">${k?`<strong>${esc(k.first_name)}</strong>: `:''}${esc(u.text)} <span class="muted">· ${fmt(u.created_at)}</span></li>`}).join('')}</ul></div>`:'<div class="card muted">Nothing new yet. Scores and shared notes show up here.</div>'}</div>
  ${K.kids.length?`<div class="sec"><h2>My children</h2>${K.kids.map(k=>`<div class="card"><h3>${sname(k)}</h3><div class="muted">${esc(k.classes?k.classes.name:'')}${k.classes&&k.classes.teacher_name?' · '+esc(k.classes.teacher_name):''}</div></div>`).join('')}</div>`:''}`;
}
function pJoin(){
  const st={pending:'Waiting for your teacher',approved:'Approved',rejected:'Declined'};
  return`<h1>Join a class</h1><p class="muted" style="margin:6px 0 16px">Your teacher approves every request before you can see anything.</p>
  <div class="card"><h3>Enter the class code</h3><label class="muted" for="jCode" style="display:block;margin-top:8px">Class code from your teacher</label><input id="jCode" placeholder="e.g. K7M2QX" autocapitalize="characters" autocomplete="off">
  <div class="add"><input id="jFirst" placeholder="Child’s first name" aria-label="Child first name"><input id="jInit" placeholder="Initial" maxlength="2" aria-label="Child last initial" style="max-width:90px"></div>
  <button class="pri" style="margin-top:10px" data-act="join">Send request</button></div>
  <div class="card"><h3>Have a family code?</h3><p class="muted" style="margin:4px 0 0">If your teacher gave you a personal code for your child, you’re linked right away.</p><div class="add"><input id="fCode" placeholder="Family code" aria-label="Family code" autocapitalize="characters" autocomplete="off"><button class="pri" data-act="claim">Use code</button></div></div>
  ${K.reqs.length?`<div class="sec"><h2>My requests</h2><div class="card"><ul>${K.reqs.map(r=>`<li>${esc(r.child_first)} ${esc(r.child_initial)} <span class="tag ${r.status=='approved'?'on':''}">${st[r.status]||r.status}</span></li>`).join('')}</ul></div></div>`:''}`;
}

/* ---------- Page ---------- */
function render(){
  const out='<button class="link" data-act="out">Sign out</button>';
  if(!U){$('nav').innerHTML='<span class="brand">StudyPath <b>Classroom</b></span><span class="beta">beta</span>';$('app').innerHTML=authView();return}
  if(!P){$('nav').innerHTML='<span class="brand">StudyPath <b>Classroom</b></span>'+out;$('app').innerHTML=(msg?`<p class="warn">${esc(msg)}</p>`:'')+'<div class="card muted">Loading your account…</div>';return}
  let nav='<span class="brand">StudyPath <b>Classroom</b></span><span class="beta">'+(P.role=='teacher'?'teacher':'parent')+'</span>',body;
  if(P.role=='teacher'){
    nav+=`<button class="${cls?'':'on'}" data-act="back">My classes</button>`;
    body=cls&&T.classes.find(x=>x.id==cls)?tClass():tClasses();
  }else{
    const n=K.upd.filter(unread).length;
    nav+=`<button class="${ptab=='home'?'on':''}" data-act="ptab" data-id="home">Home${n?` <span class="dotn">${n}</span>`:''}</button><button class="${ptab=='join'?'on':''}" data-act="ptab" data-id="join">Join</button>`;
    body=ptab=='join'?pJoin():pHome();
  }
  $('nav').innerHTML=nav+out;
  $('app').innerHTML=(info?`<div class="banner">${esc(info)}</div>`:'')+(msg?`<p class="warn">${esc(msg)}</p>`:'')+body;
}

document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-act]');if(!b||busy)return;
  const a=b.dataset.act,id=b.dataset.id;
  if(!['delStu','unlink','delPost','newCode'].includes(a))armed=null;
  if(a!='copy'&&a!='copyLetter')copied='';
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
  if(a=='out'){await sb.auth.signOut();U=null;P=null;cls=null;msg='';info='';return load()}
  msg='';info='';
  if(a=='copy'||a=='copyLetter'){
    const c=T.classes.find(x=>x.id==cls);
    const text=a=='copy'?id:`Hello! Our class is on StudyPath Classroom. Open ${joinUrl()} and create a parent account. Then choose Join, enter the class code ${c?c.class_code:''} and your child’s first name and last initial. I will approve your request. Announcements and updates appear on your main screen. There is no messaging in the app.`;
    try{await navigator.clipboard.writeText(text);copied=a=='copy'?id:'letter'}catch(err){msg='Copy was blocked. Select the text and copy it by hand.'}
    return render();
  }
  /* teacher */
  if(a=='back'){cls=null;return load()}
  if(a=='open'){cls=id;ctab='students';return load()}
  if(a=='ctab'){ctab=id;return render()}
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
  /* parent */
  if(a=='ptab'){ptab=id;return render()}
  if(a=='seen'){P.updates_seen_at=new Date().toISOString();return run(sb.from('profiles').update({updates_seen_at:P.updates_seen_at}).eq('id',U.id))}
  if(a=='join'){const c=val('jCode'),f=val('jFirst'),i=val('jInit');if(!c||!f||!i){msg='Enter the class code, your child’s first name and last initial.';return render()}return run(sb.rpc('request_join',{p_code:c,p_first:f,p_initial:i}),'Request sent. Your teacher will approve it.')}
  if(a=='claim'){const c=val('fCode');if(!c){msg='Enter the family code.';return render()}const r=await run(sb.rpc('claim_family_code',{p_code:c}),'Linked! Your child now appears on your Home screen.');if(!r.error){ptab='home';render()}return}
});
document.addEventListener('keydown',e=>{if(e.key!='Enter')return;const m={ap:'auth',cName:'addClass',sInit:'addStu',jInit:'join',fCode:'claim'}[e.target.id];if(m){const b=document.querySelector(`[data-act="${m}"]`);if(b)b.click()}});
(async()=>{
  const{data:{session}}=await sb.auth.getSession();U=session?session.user:null;
  sb.auth.onAuthStateChange((_e,s)=>{const n=s?s.user:null;if((n&&n.id)!==(U&&U.id)){U=n;load()}});
  load();
})();
