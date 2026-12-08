/* StudyPath features: Insights (charts) and Grades (weighted calculator).
   Loaded before app.js. It reads app.js globals (D, U, esc, DAY, pct, fmt, mastery, weekDone, armed, render)
   only when called. Every name here starts with ins or calc so it cannot clash with app.js. */

let CALC=null;
const calcNum=v=>{const n=parseFloat(v);return isFinite(n)?n:null};
const calcId=()=>Math.random().toString(36).slice(2,9);
const calcRnd=x=>Math.round(x*10)/10;

function calcState(){
  const uid=typeof U!=='undefined'&&U?U.id:'anon';
  if(CALC&&CALC.uid===uid)return CALC;
  let c=null;try{c=JSON.parse(localStorage.getItem('sp-calc-'+uid)||'null')}catch(e){}
  CALC={uid,target:c&&c.target!==undefined?c.target:'90',rows:c&&Array.isArray(c.rows)?c.rows:[]};
  return CALC;
}
function calcSave(){try{localStorage.setItem('sp-calc-'+CALC.uid,JSON.stringify({target:CALC.target,rows:CALC.rows}))}catch(e){}}

function calcCompute(c){
  const rows=c.rows.map(r=>({w:calcNum(r.weight),s:calcNum(r.score),m:calcNum(r.max)}));
  const totalW=rows.reduce((a,r)=>a+(r.w>0?r.w:0),0);
  const done=rows.filter(r=>r.w>0&&r.s!==null&&r.m>0);
  const wDone=done.reduce((a,r)=>a+r.w,0);
  const sum=done.reduce((a,r)=>a+r.w*(r.s/r.m*100),0);
  const o={totalW,wDone,wLeft:totalW-wDone,sum,current:wDone>0?sum/wDone:null};
  if(totalW>0){o.worst=sum/totalW;o.best=(sum+100*(totalW-wDone))/totalW}
  const t=calcNum(c.target);
  if(t!==null&&totalW>0&&o.wLeft>0.01)o.need=(t*totalW-sum)/o.wLeft;
  return o;
}

function calcResults(){
  const c=calcState(),o=calcCompute(c),f=calcRnd;
  if(!c.rows.length)return'<p class="muted" style="margin:0">Add your first course part to see your grade.</p>';
  let h='';
  if(o.totalW>0&&Math.abs(o.totalW-100)>0.01)h+=`<p class="warn" style="margin:0 0 10px">Weights add up to ${f(o.totalW)}%, not 100%. Results are scaled to what you entered.</p>`;
  if(o.current===null)return h+'<p class="muted" style="margin:0">Enter a weight and a score on at least one row.</p>';
  h+=`<div class="row"><div class="big">${f(o.current)}%</div><div class="muted">grade so far, from ${f(o.wDone)}% of the total weight</div></div>`;
  if(o.wLeft>0.01)h+=`<p class="muted" style="margin:10px 0 0">Score 0 on everything left and you finish on ${f(o.worst)}%. Score 100% on everything left and you finish on ${f(o.best)}%.</p>`;
  else h+=`<p class="muted" style="margin:10px 0 0">Every part is marked, so ${f(o.current)}% is your final grade.</p>`;
  const t=calcNum(c.target);
  if(t!==null&&o.need!==undefined){
    h+=`<div class="banner" style="margin:12px 0 0">${o.need>100?`To finish on ${f(t)}% you would need ${f(o.need)}% on the remaining ${f(o.wLeft)}%. That is out of reach, so try a lower target.`:o.need<=0?`You have already secured ${f(t)}%. Any score on the rest keeps you there.`:`To finish on ${f(t)}%, average <strong>${f(o.need)}%</strong> on the remaining ${f(o.wLeft)}% of the grade.`}</div>`;
  }
  return h;
}

const calcRowHtml=r=>`<div class="card"><div class="row"><input data-calc="name" data-id="${r.id}" value="${esc(r.name)}" placeholder="e.g. Midterm exam" aria-label="Name of course part" style="flex:1;min-width:0"><button class="link danger" data-act="calcDel" data-id="${r.id}">Remove</button></div>
<div class="cg"><label class="muted">Weight %<input data-calc="weight" data-id="${r.id}" type="number" inputmode="decimal" min="0" value="${esc(r.weight)}"></label><label class="muted">Score<input data-calc="score" data-id="${r.id}" type="number" inputmode="decimal" min="0" value="${esc(r.score)}"></label><label class="muted">Out of<input data-calc="max" data-id="${r.id}" type="number" inputmode="decimal" min="1" value="${esc(r.max)}"></label></div></div>`;

function gradesView(){
  const c=calcState();
  const withScores=D.subs.filter(s=>s.assessments.length);
  return`<h1>Grade calculator</h1><p class="muted" style="margin:6px 0 16px">Enter each part of your course with its weight and your score. Leave the score empty for parts you haven’t done yet.</p>
  <div class="card"><h3>Results</h3><div id="calcOut" style="margin-top:8px">${calcResults()}</div>
  <label class="muted" for="calcTarget" style="display:block;margin-top:14px">Target final grade (%)</label><input id="calcTarget" data-calc="target" type="number" inputmode="decimal" min="0" max="100" value="${esc(c.target)}"></div>
  <div class="sec"><h2>Course parts</h2>${c.rows.map(calcRowHtml).join('')||'<div class="card muted">No parts yet. Add one below.</div>'}<button class="pri" data-act="calcAdd">Add a course part</button></div>
  ${withScores.length?`<div class="sec"><h2>Import scores</h2><p class="muted">Copies a subject’s recorded scores into the calculator. You then add the weights.</p><div class="chips">${withScores.map(s=>`<button class="chip" data-act="calcImport" data-id="${s.id}">${esc(s.name)}</button>`).join('')}</div></div>`:''}
  ${c.rows.length?`<p style="margin-top:20px"><button class="link danger" data-act="calcClear">${armed=='calcClear'?'Tap again to clear everything':'Clear calculator'}</button></p>`:''}
  <p class="muted" style="margin-top:16px">Saved on this device only.</p>`;
}

/* Called from app.js for every click. Returns true when it handled the click. */
function featureClick(a,b){
  if(typeof a!=='string'||a.indexOf('calc')!==0)return false;
  const c=calcState(),id=b.dataset.id;
  if(a=='calcClear'){
    if(armed!='calcClear'){armed='calcClear';render();return true}
    armed=null;c.rows=[];
  }else{
    armed=null;
    if(a=='calcAdd')c.rows.push({id:calcId(),name:'',weight:'',score:'',max:'100'});
    else if(a=='calcDel')c.rows=c.rows.filter(r=>r.id!=id);
    else if(a=='calcImport'){const s=D.subs.find(x=>x.id==id);if(s)s.assessments.slice().reverse().forEach(x=>c.rows.push({id:calcId(),name:x.name,weight:'',score:String(x.score),max:String(x.max_score)}))}
  }
  calcSave();render();return true;
}
/* Called from app.js for every change event. Updates numbers without re-drawing the page so typing keeps its place. */
function featureChange(e){
  const k=e.target&&e.target.dataset&&e.target.dataset.calc;if(!k)return false;
  const c=calcState();
  if(k=='target')c.target=e.target.value;
  else{const r=c.rows.find(x=>x.id==e.target.dataset.id);if(!r)return true;r[k]=e.target.value}
  calcSave();
  const out=document.getElementById('calcOut');if(out)out.innerHTML=calcResults();
  return true;
}

/* ---------- Insights ---------- */
function insAttention(){
  const out=[],now=Date.now();
  D.subs.forEach(s=>{
    const a=[...s.assessments].sort((x,y)=>new Date(y.taken_at)-new Date(x.taken_at))[0];
    if(a&&pct(a)<65)out.push(`${s.name}: latest score is ${pct(a)}% (${a.name})`);
    s.topics.forEach(t=>{if(t.status==1){const d=Math.floor((now-new Date(t.updated_at))/DAY);if(d>10)out.push(`${t.name} (${s.name}): still learning after ${d} days`)}});
  });
  return out;
}
function insWeekly(){
  const n=Date.now(),W=8,b=new Array(W).fill(0);
  D.act.forEach(l=>{if(!l.counts_as_progress)return;const w=Math.floor((n-new Date(l.created_at))/(7*DAY));if(w>=0&&w<W)b[W-1-w]++});
  const mx=Math.max(D.goal,...b,1),H=90,gy=100-D.goal/mx*H;
  let g=`<svg viewBox="0 0 320 128" width="100%" role="img" aria-label="Topics moved forward per week, last eight weeks">`;
  g+=`<line x1="0" x2="320" y1="${gy}" y2="${gy}" stroke="var(--muted)" stroke-dasharray="4 4" opacity=".6"/><text x="318" y="${gy-4}" text-anchor="end">goal ${D.goal}</text>`;
  b.forEach((v,i)=>{const h=v/mx*H,x=10+i*38;g+=`<rect x="${x}" y="${100-h}" width="28" height="${h}" rx="4" fill="${v>=D.goal?'var(--master)':'var(--accent)'}"/><text x="${x+14}" y="118" text-anchor="middle">${i==W-1?'Now':(W-1-i)+'w'}</text>`;if(v)g+=`<text x="${x+14}" y="${96-h}" text-anchor="middle">${v}</text>`});
  return g+'</svg>';
}
function insScoreCard(s){
  const a=[...s.assessments].sort((x,y)=>new Date(x.taken_at)-new Date(y.taken_at));
  const ps=a.map(pct),last=ps[ps.length-1],prev=ps.length>1?ps[ps.length-2]:null;
  const trend=prev===null?'':last>prev?` · up ${last-prev} points`:last<prev?` · down ${prev-last} points`:' · same as last time';
  const t=a.map(x=>new Date(x.taken_at).getTime()),t0=t[0],t1=t[t.length-1];
  const X=i=>(a.length==1||t1==t0)?160:20+(t[i]-t0)/(t1-t0)*280;
  const Y=p=>105-Math.max(0,Math.min(100,p))*0.9;
  let g=`<svg viewBox="0 0 320 128" width="100%" role="img" aria-label="${esc(s.name)} score history">`;
  g+=`<line x1="0" x2="320" y1="${Y(65)}" y2="${Y(65)}" stroke="var(--muted)" stroke-dasharray="4 4" opacity=".6"/><text x="318" y="${Y(65)-4}" text-anchor="end">65%</text>`;
  if(a.length>1)g+=`<polyline fill="none" stroke="var(--accent)" stroke-width="2" points="${ps.map((p,i)=>X(i).toFixed(1)+','+Y(p).toFixed(1)).join(' ')}"/>`;
  ps.forEach((p,i)=>{g+=`<circle cx="${X(i).toFixed(1)}" cy="${Y(p).toFixed(1)}" r="4" fill="${p<65?'var(--warn)':'var(--accent)'}"/>`;if(ps.length<=8)g+=`<text x="${X(i).toFixed(1)}" y="${(Y(p)-8).toFixed(1)}" text-anchor="middle">${p}%</text>`});
  g+=`<text x="${X(0).toFixed(1)}" y="124" text-anchor="${a.length==1?'middle':'start'}">${esc(fmt(a[0].taken_at))}</text>`;
  if(a.length>1)g+=`<text x="${X(a.length-1).toFixed(1)}" y="124" text-anchor="end">${esc(fmt(a[a.length-1].taken_at))}</text>`;
  g+='</svg>';
  return`<div class="card"><div class="row"><h3>${esc(s.name)}</h3><span class="muted sp">Latest ${last}%${trend}</span></div>${g}</div>`;
}
function insightsView(){
  if(!D.subs.length)return`<h1>Insights</h1><div class="card muted" style="margin-top:14px">Add subjects, topics and scores and your charts show up here.</div>`;
  const topics=D.subs.flatMap(s=>s.topics),all=D.subs.flatMap(s=>s.assessments);
  const mastered=topics.filter(t=>t.status==2).length;
  const avg=all.length?Math.round(all.reduce((a,x)=>a+pct(x),0)/all.length):null;
  const att=insAttention(),withScores=D.subs.filter(s=>s.assessments.length);
  return`<h1>Insights</h1>
  <div class="tiles" style="margin-top:14px"><div class="tile"><div class="big">${mastered}</div><div class="muted">topics mastered</div></div><div class="tile"><div class="big">${avg===null?'–':avg+'%'}</div><div class="muted">average score</div></div><div class="tile"><div class="big">${weekDone()}</div><div class="muted">moved forward this week</div></div></div>
  <div class="sec"><h2>Topic mastery</h2><div class="card">${D.subs.map(s=>{
    const n=[0,1,2].map(i=>s.topics.filter(t=>t.status==i).length),tot=s.topics.length;
    return`<div style="margin-bottom:14px"><div class="row"><strong>${esc(s.name)}</strong><span class="muted sp">${mastery(s)}% mastered</span></div>${tot?`<div class="stack" role="img" aria-label="${n[2]} mastered, ${n[1]} learning, ${n[0]} not started"><i style="width:${n[2]/tot*100}%;background:var(--master)"></i><i style="width:${n[1]/tot*100}%;background:var(--learn)"></i></div><div class="muted" style="margin-top:4px">${n[2]} mastered · ${n[1]} learning · ${n[0]} not started</div>`:'<div class="muted">No topics yet.</div>'}</div>`}).join('')}
  <div class="lg"><span>Not started</span><span class="l1">Learning</span><span class="l2">Mastered</span></div></div></div>
  <div class="sec"><h2>Weekly progress</h2><div class="card">${insWeekly()}<p class="muted" style="margin:6px 0 0">Topics moved to a higher status each week. Green bars met your goal.</p></div></div>
  <div class="sec"><h2>Score history</h2>${withScores.length?withScores.map(insScoreCard).join(''):'<div class="card muted">Record a score in a subject to see its history.</div>'}</div>
  <div class="sec"><h2>Needs attention</h2><div class="card">${att.length?`<ul>${att.map(x=>`<li class="warn">${esc(x)}</li>`).join('')}</ul>`:'<span class="muted">Nothing flagged. Latest scores are above 65% and no topic has stalled.</span>'}</div></div>`;
}
