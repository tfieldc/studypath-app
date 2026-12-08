// Public client settings. The publishable key is safe in the browser; row-level security protects the data.
const SUPABASE_URL='https://apdpupngqtpngromicas.supabase.co';
const SUPABASE_KEY='sb_publishable_CMrf4gtYKzaHSEixwILfyQ_9-aC2xMc';
const sb=supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
const LBL=['Not started','Learning','Mastered'],DAY=864e5,INV_KEY='sp-invite';
const $=id=>document.getElementById(id),val=id=>($(id)||{value:''}).value.trim();
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let U=null,D={subs:[],act:[],goal:3,name:'',grants:[],shared:[]},tab='dash',sel=null,openT=null,armed=null,mode='in',msg='',busy=false,first=true;
let gRole='parent',gSubs=[],gWho='',lastCode='',copied='',joined=false;
const getPending=()=>{try{return localStorage.getItem(INV_KEY)}catch(e){return null}};
const setPending=c=>{try{c?localStorage.setItem(INV_KEY,c):localStorage.removeItem(INV_KEY)}catch(e){}};
(function(){const c=new URLSearchParams(location.search).get('invite');if(c&&/^[a-f0-9]{16,64}$/.test(c))setPending(c);if(c)history.replaceState(null,'',location.pathname)})();
const inviteUrl=c=>location.origin+location.pathname+'?invite='+c;
const fmt=t=>new Date(t).toLocaleDateString(undefined,{month:'short',day:'numeric'});
const pct=a=>Math.round(a.score/a.max_score*100);
const mastery=s=>s.topics.length?Math.round(s.topics.filter(t=>t.status==2).length/s.topics.length*100):0;
const overall=()=>{const t=D.subs.flatMap(s=>s.topics);return t.length?Math.round(t.reduce((a,x)=>a+x.status/2,0)/t.length*100):0};
const weekDone=()=>D.act.filter(a=>a.counts_as_progress&&Date.now()-new Date(a.created_at)<7*DAY).length;
const trail=s=>`<div class="trail">${s.topics.map(t=>`<span class="dot s${t.status}" title="${esc(t.name)}: ${LBL[t.status]}"></span>`).join('')}</div>`;

async function load(){
  if(!U){D={subs:[],act:[],goal:3,name:'',grants:[],shared:[]};return render()}
  const pend=getPending();
  if(pend){const r=await sb.rpc('accept_invite',{code:pend});setPending(null);msg=r.error?r.error.message:'';if(!r.error){joined=true;tab='shared'}}
  const [s,a,p,g,sh]=await Promise.all([
    sb.from('subjects').select('id,name,created_at,topics(id,name,status,note,note_private,updated_at),assessments(id,name,score,max_score,taken_at)').eq('owner_id',U.id).order('created_at'),
    sb.from('activity').select('text,counts_as_progress,created_at').eq('owner_id',U.id).order('created_at',{ascending:false}).limit(300),
    sb.from('profiles').select('weekly_goal,display_name').eq('id',U.id).maybeSingle(),
    sb.from('grants').select('id,invite_label,invite_code,role,status,created_at,grant_subjects(subject_id)').eq('owner_id',U.id).order('created_at',{ascending:false}),
    sb.rpc('get_shared_with_me')]);
  const err=s.error||a.error||p.error||g.error||sh.error;if(err&&!msg)msg=err.message;
  D.subs=(s.data||[]).map(x=>({...x,topics:[...x.topics].sort((m,n)=>m.name.localeCompare(n.name)),assessments:[...x.assessments].sort((m,n)=>new Date(n.taken_at)-new Date(m.taken_at))}));
  D.act=a.data||[];D.goal=p.data?p.data.weekly_goal:3;D.name=p.data?p.data.display_name:'';
  D.grants=g.data||[];D.shared=Array.isArray(sh.data)?sh.data:[];
  if(first){first=false;if(D.shared.length&&!D.subs.length)tab='shared'}
  render();
}
async function run(p){busy=true;const r=await p;busy=false;msg=r&&r.error?r.error.message:'';await load()}
const log=(text,up)=>sb.from('activity').insert({owner_id:U.id,text,counts_as_progress:!!up});

function authView(){
  const up=mode=='up';
  return`${getPending()?'<div class="banner"><strong>You have been invited to view a student\u2019s progress.</strong><br><span class="muted">Sign in or create an account to accept.</span></div>':''}
  <h1>${up?'Create your account':'Welcome back'}</h1><p class="muted" style="margin:6px 0 16px">StudyPath tracks every topic, score and goal in one place.</p>
  <div class="card">${up?'<label class="muted" for="an">Your name</label><input id="an" autocomplete="given-name" style="margin-bottom:10px">':''}
  <label class="muted" for="ae">Email</label><input id="ae" type="email" autocomplete="email" style="margin-bottom:10px">
  <label class="muted" for="ap">Password</label><input id="ap" type="password" autocomplete="${up?'new-password':'current-password'}">
  <button class="pri" style="margin-top:12px" data-act="auth">${up?'Sign up':'Sign in'}</button>
  <p class="warn" style="margin:10px 0 0">${esc(msg)}</p>
  <button class="link" data-act="mode">${up?'I already have an account':'Create an account'}</button></div>`;
}
function dash(){
  const wd=weekDone();
  return`<h1>Your path</h1><p class="muted" style="margin:6px 0 16px">${esc(D.name||'Student')}\u2019s progress</p>
  <div class="card"><div class="row"><div class="big">${overall()}%</div><div class="muted">overall learning progress<br>Mastered counts fully, learning counts half.</div></div><div class="bar" style="margin-top:12px"><i style="width:${overall()}%;background:var(--accent)"></i></div></div>
  <div class="card"><div class="row"><div><h3>Weekly goal</h3><div class="muted">${wd} of ${D.goal} topics moved forward in the last 7 days</div></div><div class="row sp"><button data-act="goal" data-v="-1" aria-label="Lower goal">\u2212</button><button data-act="goal" data-v="1" aria-label="Raise goal">+</button></div></div><div class="bar" style="margin-top:12px"><i style="width:${Math.min(100,wd/D.goal*100)}%;background:var(--master)"></i></div></div>
  <div class="sec"><h2>Subjects</h2>${D.subs.length?D.subs.map(s=>`<div class="card"><div class="row"><h3>${esc(s.name)}</h3><span class="muted">${mastery(s)}% mastered</span><button class="link sp" data-act="open" data-id="${s.id}">Open</button></div>${trail(s)}</div>`).join(''):'<div class="card muted">No subjects yet. Add your first one in Subjects.</div>'}</div>
  <div class="sec"><h2>Recent activity</h2><div class="card">${D.act.length?`<ul>${D.act.slice(0,6).map(l=>`<li>${esc(l.text)} <span class="muted">\u00b7 ${fmt(l.created_at)}</span></li>`).join('')}</ul>`:'<span class="muted">Activity shows up here as you update topics.</span>'}</div></div>`;
}
function subjects(){
  const s=D.subs.find(x=>x.id==sel);
  let h=`<h1>Subjects</h1><div class="chips" style="margin:14px 0">${D.subs.map(x=>`<button class="chip ${x.id==sel?'on':''}" data-act="open" data-id="${x.id}">${esc(x.name)}</button>`).join('')}</div>
  <div class="add" style="margin:0 0 16px"><input id="newSub" placeholder="New subject, e.g. Chemistry" aria-label="New subject name"><button class="pri" data-act="addSub">Add subject</button></div>`;
  if(!s)return h+'<div class="card muted">Pick a subject to manage its topics and scores.</div>';
  return h+`<div class="card"><div class="row"><h2 style="margin:0">${esc(s.name)}</h2><span class="muted">${mastery(s)}% mastered</span><button class="link danger sp" data-act="delSub">${armed=='s'?'Tap again to delete':'Delete subject'}</button></div>${trail(s)}</div>
  <div class="card"><h3>Topics</h3>${s.topics.length?s.topics.map(t=>`<div class="tp"><div class="row"><strong>${esc(t.name)}</strong><button class="link sp" data-act="note" data-id="${t.id}">${openT==t.id?'Hide notes':(t.note?'Notes \u25cf':'Add notes')}</button></div>
  <div class="seg" role="group" aria-label="Status of ${esc(t.name)}">${LBL.map((l,i)=>`<button class="${t.status==i?'on':''}" data-act="st" data-id="${t.id}" data-v="${i}">${l}</button>`).join('')}</div>
  ${openT==t.id?`<textarea data-note="${t.id}" aria-label="Notes for ${esc(t.name)}" placeholder="What tripped you up? What to review? Only you can see this." style="margin-top:8px">${esc(t.note)}</textarea><button class="link danger" data-act="delTopic" data-id="${t.id}">${armed=='t'+t.id?'Tap again to delete':'Delete topic'}</button>`:''}</div>`).join(''):'<p class="muted">No topics yet.</p>'}
  <div class="add"><input id="newTopic" placeholder="New topic" aria-label="New topic name"><button class="pri" data-act="addTopic">Add topic</button></div></div>
  <div class="card"><h3>Assessments</h3>${s.assessments.length?s.assessments.map(x=>`<div class="sc"><span>${esc(x.name)} <span class="muted">\u00b7 ${fmt(x.taken_at)}</span></span><span>${x.score}/${x.max_score}</span><strong>${pct(x)}%</strong></div>`).join(''):'<p class="muted">No scores yet.</p>'}
  <div class="scores"><input id="aName" placeholder="Test name" aria-label="Assessment name"><input id="aScore" type="number" min="0" inputmode="decimal" placeholder="Score" aria-label="Score"><input id="aMax" type="number" min="1" inputmode="decimal" placeholder="Out of" aria-label="Out of"></div><button class="pri" style="margin-top:8px" data-act="addAssess">Save score</button></div>`;
}
function share(){
  const names=g=>g.grant_subjects.map(x=>{const s=D.subs.find(y=>y.id==x.subject_id);return s?esc(s.name):''}).filter(Boolean).join(', ')||'Shared subjects were removed';
  return`<h1>Share your progress</h1><p class="muted" style="margin:6px 0 16px">Invite a parent or tutor with a link. They see your topics, status and scores for the subjects you pick. <strong>They never see your notes.</strong></p>
  ${lastCode?`<div class="banner"><h3>Invite ready</h3><p class="muted" style="margin:4px 0 10px">Send this link to them. It works once and expires after 14 days.</p><input readonly id="lnk" value="${esc(inviteUrl(lastCode))}" aria-label="Invite link"><button class="pri" style="margin-top:8px" data-act="copy" data-id="${lastCode}">${copied==lastCode?'Copied!':'Copy link'}</button></div>`:''}
  <div class="card"><h3>New invite</h3>
  <input id="gWho" value="${esc(gWho)}" placeholder="Their name or email (so you remember who it is)" aria-label="Their name or email" style="margin-top:8px">
  <p class="muted" style="margin:12px 0 6px">They are a</p>
  <div class="chips">${['parent','tutor'].map(r=>`<button class="chip ${gRole==r?'on':''}" aria-pressed="${gRole==r}" data-act="role" data-id="${r}">${r[0].toUpperCase()+r.slice(1)}</button>`).join('')}</div>
  <p class="muted" style="margin:12px 0 6px">Subjects they can see</p>
  <div class="chips">${D.subs.map(s=>`<button class="chip ${gSubs.includes(s.id)?'on':''}" aria-pressed="${gSubs.includes(s.id)}" data-act="gsub" data-id="${s.id}">${esc(s.name)}</button>`).join('')||'<span class="muted">Add a subject first.</span>'}</div>
  <button class="pri" style="margin-top:12px" data-act="invite">Create invite link</button></div>
  <div class="sec"><h2>People with access</h2>${D.grants.length?D.grants.map(g=>`<div class="card"><div class="row"><h3>${esc(g.invite_label)}</h3><span class="muted">${g.role}</span><span class="tag ${g.status=='active'?'on':''} sp">${g.status=='pending'?'Waiting to accept':g.status=='active'?'Has access':'Access removed'}</span></div>
  <div class="muted" style="margin:4px 0 8px">${names(g)}</div>
  <div class="row">${g.status=='pending'?`<button data-act="copy" data-id="${g.invite_code}">${copied==g.invite_code?'Copied!':'Copy link'}</button>`:''}${g.status!='revoked'?`<button class="link danger sp" data-act="revoke" data-id="${g.id}">${armed=='g'+g.id?'Tap again to remove access':'Remove access'}</button>`:`<button class="link danger sp" data-act="rmGrant" data-id="${g.id}">Delete from list</button>`}</div></div>`).join(''):'<div class="card muted">No one has access yet.</div>'}</div>`;
}
function shared(){
  if(!D.shared.length)return`<h1>Shared with me</h1><div class="card muted" style="margin-top:14px">Nothing is shared with you yet. When a student invites you, their progress shows up here.</div>`;
  return`<h1>Shared with me</h1><p class="muted" style="margin:6px 0 4px">Read-only. A student\u2019s personal notes are never shown.</p>`+D.shared.map(g=>`<div class="sec"><h2>${esc(g.owner_name||'Student')} <span class="muted">\u00b7 ${g.role} view</span></h2>${g.subjects.length?g.subjects.map(s=>`<div class="card"><div class="row"><h3>${esc(s.name)}</h3><span class="muted sp">${mastery(s)}% mastered</span></div>${trail(s)}
  <ul style="margin-top:8px">${s.topics.map(t=>`<li>${esc(t.name)} <span class="muted">\u00b7 ${LBL[t.status]}</span></li>`).join('')||'<li class="muted">No topics yet.</li>'}</ul>
  ${s.assessments.length?`<h3 style="margin-top:12px">Scores</h3>${s.assessments.map(x=>`<div class="sc"><span>${esc(x.name)} <span class="muted">\u00b7 ${fmt(x.taken_at)}</span></span><span>${x.score}/${x.max_score}</span><strong>${pct(x)}%</strong></div>`).join('')}`:''}</div>`).join(''):'<div class="card muted">No subjects are shared in this invite.</div>'}</div>`).join('');
}
function render(){
  if(!U){$('nav').innerHTML='<span class="brand">StudyPath</span>';$('app').innerHTML=authView();return}
  const tabs=[['dash','Home'],['subs','Subjects'],['insights','Insights'],['grades','Grades'],['share','Share']];if(D.shared.length||tab=='shared')tabs.push(['shared','Shared']);
  $('nav').innerHTML='<span class="brand">StudyPath</span>'+tabs.map(([k,l])=>`<button class="${tab==k?'on':''}" data-act="tab" data-id="${k}">${l}</button>`).join('')+'<button class="link" data-act="out">Sign out</button>';
  const body=tab=='dash'?dash():tab=='subs'?subjects():tab=='insights'?(typeof insightsView=='function'?insightsView():''):tab=='grades'?(typeof gradesView=='function'?gradesView():''):tab=='share'?share():shared();
  $('app').innerHTML=(joined&&tab=='shared'?'<div class="banner"><strong>Invite accepted.</strong> You can now see the progress shared with you.</div>':'')+(msg?`<p class="warn">${esc(msg)}</p>`:'')+body;
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-act]');if(!b||busy)return;
  const a=b.dataset.act,id=b.dataset.id,s=D.subs.find(x=>x.id==sel);
  if(typeof featureClick==='function'&&featureClick(a,b))return;
  if(!['delSub','delTopic','revoke'].includes(a))armed=null;
  if(a=='mode'){mode=mode=='in'?'up':'in';msg='';return render()}
  if(a=='auth'){
    const email=val('ae'),password=val('ap');
    if(!email||!password){msg='Enter your email and password.';return render()}
    busy=true;
    const r=mode=='up'?await sb.auth.signUp({email,password,options:{data:{name:val('an')||'Student'}}}):await sb.auth.signInWithPassword({email,password});
    busy=false;msg=r.error?r.error.message:(mode=='up'&&!r.data.session?'Check your email to confirm your account, then sign in.':'');
    if(!r.error&&r.data.session){U=r.data.user;return load()}
    return render();
  }
  if(a=='out'){await sb.auth.signOut();U=null;sel=null;first=true;tab='dash';joined=false;return load()}
  if(a=='tab'){tab=id;msg='';joined=false;return render()}
  if(a=='open'){sel=id;openT=null;tab='subs';msg='';return render()}
  if(a=='note'){openT=openT==id?null:id;return render()}
  if(a=='goal')return run(sb.from('profiles').update({weekly_goal:Math.max(1,Math.min(20,D.goal+ +b.dataset.v))}).eq('id',U.id));
  if(a=='role'){gWho=val('gWho');gRole=id;return render()}
  if(a=='gsub'){gWho=val('gWho');gSubs=gSubs.includes(id)?gSubs.filter(x=>x!=id):[...gSubs,id];return render()}
  if(a=='copy'){const u=inviteUrl(id);try{await navigator.clipboard.writeText(u);copied=id;msg=''}catch(err){copied='';msg='Copy was blocked. Select the link and copy it by hand.'}return render()}
  if(a=='invite'){
    const w=val('gWho');gWho=w;
    if(!w){msg='Add a name or email so you can recognise this invite.';return render()}
    if(!gSubs.length){msg='Pick at least one subject to share.';return render()}
    busy=true;
    const g=await sb.from('grants').insert({owner_id:U.id,invite_label:w,role:gRole}).select('id,invite_code').single();
    if(g.error){busy=false;msg=g.error.message;return render()}
    const r=await sb.from('grant_subjects').insert(gSubs.map(sid=>({grant_id:g.data.id,subject_id:sid})));
    busy=false;
    if(r.error){await sb.from('grants').delete().eq('id',g.data.id);msg=r.error.message;return render()}
    lastCode=g.data.invite_code;copied='';gWho='';gSubs=[];msg='';await log(`Invited ${w} as ${gRole}`);return load();
  }
  if(a=='revoke'){if(armed!='g'+id){armed='g'+id;return render()}armed=null;if(lastCode&&D.grants.find(x=>x.id==id&&x.invite_code==lastCode))lastCode='';return run(sb.from('grants').update({status:'revoked'}).eq('id',id))}
  if(a=='rmGrant')return run(sb.from('grants').delete().eq('id',id));
  if(a=='addSub'){const n=val('newSub');if(n)await run(sb.from('subjects').insert({owner_id:U.id,name:n}));return}
  if(a=='delSub'){if(!s)return;if(armed!='s'){armed='s';return render()}armed=null;sel=null;return run(sb.from('subjects').delete().eq('id',s.id))}
  if(!s)return;
  if(a=='addTopic'){const n=val('newTopic');if(n){await run(sb.from('topics').insert({subject_id:s.id,name:n}));await log(`Added ${n} to ${s.name}`)}return}
  const t=s.topics.find(x=>x.id==id);
  if(a=='st'&&t){const v=+b.dataset.v;if(t.status!=v){await run(sb.from('topics').update({status:v,updated_at:new Date().toISOString()}).eq('id',t.id));await log(`Moved ${t.name} to ${LBL[v]}`,v>t.status);await load()}return}
  if(a=='delTopic'&&t){if(armed!='t'+id){armed='t'+id;return render()}armed=null;openT=null;return run(sb.from('topics').delete().eq('id',t.id))}
  if(a=='addAssess'){const sc=parseFloat(val('aScore')),mx=parseFloat(val('aMax')),n=val('aName')||'Assessment';if(isFinite(sc)&&isFinite(mx)&&mx>0){await run(sb.from('assessments').insert({subject_id:s.id,name:n,score:sc,max_score:mx}));await log(`Recorded ${n}: ${Math.round(sc/mx*100)}%`);await load()}}
});
document.addEventListener('change',async e=>{
  if(typeof featureChange==='function'&&featureChange(e))return;
  const id=e.target.dataset.note;if(!id)return;
  const r=await sb.from('topics').update({note:e.target.value}).eq('id',id);
  if(r.error){msg=r.error.message;render()}else{const t=D.subs.flatMap(s=>s.topics).find(x=>x.id==id);if(t)t.note=e.target.value}
});
document.addEventListener('keydown',e=>{if(e.key!='Enter')return;const m={newSub:'addSub',newTopic:'addTopic',ap:'auth',gWho:'invite'}[e.target.id];if(m){const b=document.querySelector(`[data-act="${m}"]`);if(b)b.click()}});
(async()=>{
  const{data:{session}}=await sb.auth.getSession();U=session?session.user:null;
  sb.auth.onAuthStateChange((_e,s)=>{const n=s?s.user:null;if((n&&n.id)!==(U&&U.id)){U=n;load()}});
  load();
})();
