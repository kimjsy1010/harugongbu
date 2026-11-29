(() => {
'use strict';
const firebaseConfig = window.haruFirebaseConfig || {};
const VERSION='13.4.0';
const app=document.querySelector('#app'),nav=document.querySelector('#nav'),dialog=document.querySelector('#dialog');
const KEY='harugongbu-demo-v1';
const DAYS=['월','화','수','목','금','토','일'];
const PHOTO_MAX=200000;
const STARS_PER_TASK=1;
const pendingChecks=new Set();
const pendingPurchases=new Set();
const state={mode:null,view:'login',children:[],tasks:[],checks:{},childId:null,date:dateKey(new Date()),month:dateKey(new Date()).slice(0,7),shopCategory:'avatar',busy:false};
let fb=null,user=null,unsubs=[],toastTimer,authReady=false;
const configured=Boolean(firebaseConfig.apiKey&&firebaseConfig.projectId&&firebaseConfig.appId&&firebaseConfig.authDomain);
function dateKey(d){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
function parse(s){const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d,12);}
function shift(s,n){const d=parse(s);d.setDate(d.getDate()+n);return dateKey(d);}
function today(){return dateKey(new Date());}
function monday(s){return shift(s,-((parse(s).getDay()+6)%7));}
function dayIndex(s){return (parse(s).getDay()+6)%7;}
function week(s){let m=monday(s);return Array.from({length:7},(_,i)=>shift(m,i));}
function dateLabel(s){let d=parse(s);return `${d.getMonth()+1}월 ${d.getDate()}일 ${DAYS[dayIndex(s)]}요일`;}
function shortDate(s){return `${parse(s).getMonth()+1}.${parse(s).getDate()}`;}
function e(s){return String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));}
function uid(){return globalThis.crypto?.randomUUID?.()||`${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;}
function notify(s){let t=document.querySelector('#toast');t.textContent=s;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),3000);}
function sortTasks(a,b){return (a.order||0)-(b.order||0)||a.title.localeCompare(b.title,'ko');}
function tasksFor(childId,date){return state.tasks.filter(t=>t.childId===childId&&applies(t,date)).sort(sortTasks);}
function applies(t,date){return t.type==='once'?t.date===date:date>=t.start&&(!t.end||date<=t.end)&&t.days.includes(dayIndex(date));}
function keyFor(taskId,date){return `${date}_${taskId}`;}
function isComplete(record){return !!record&&record.completed!==false;}
function done(taskId,date){return isComplete(state.checks[keyFor(taskId,date)]);}
function starBalance(child){return Number.isSafeInteger(child?.stars)&&child.stars>=0?child.stars:0;}
function count(childId,dates){let total=0,complete=0;for(const date of dates){for(const t of tasksFor(childId,date)){total++;if(done(t.id,date))complete++;}}return {total,complete,pct:total?Math.round(complete/total*100):0};}
function bar(pct){return `<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="학습 달성률"><span style="width:${pct}%"></span></div>`;}
function selectedChild(){return state.children.find(c=>c.id===state.childId);}
function resetDate(){state.date=today();state.month=state.date.slice(0,7);}
function setView(view,childId=null){state.view=view;state.childId=childId;if(view==='child')resetDate();render();window.scrollTo(0,0);}
function selectDate(s){state.date=s;state.month=s.slice(0,7);render();}
function monthShift(n){const [y,m]=state.month.split('-').map(Number);let d=new Date(y,m-1+n,1,12);const targetMonth=dateKey(d).slice(0,7);const max=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();d.setDate(Math.min(parse(state.date).getDate(),max));state.month=targetMonth;state.date=dateKey(d);render();}
function demoSeed(){const w=monday(today()),start=shift(w,-21);const children=[{id:'demo-first',name:'첫째',grade:'초등학교 3학년',photo:'',avatarType:'girl'},{id:'demo-second',name:'둘째',grade:'초등학교 1학년',photo:'',avatarType:'boy'}];const tasks=[{id:'d1',childId:children[0].id,subject:'수학',title:'연산 문제집 2쪽',days:[0,1,2,3,4],order:1},{id:'d2',childId:children[0].id,subject:'영어',title:'영어 단어 10개',days:[0,1,2,3,4,5,6],order:2},{id:'d3',childId:children[0].id,subject:'독서',title:'책 20쪽 읽기',days:[0,1,2,3,4,5,6],order:3},{id:'d4',childId:children[0].id,subject:'한자',title:'한자 5개 복습',days:[1,3,5],order:4},{id:'d5',childId:children[1].id,subject:'수학',title:'덧셈 문제 10개',days:[0,1,2,3,4],order:1},{id:'d6',childId:children[1].id,subject:'국어',title:'책 소리 내어 읽기',days:[0,1,2,3,4,5,6],order:2}].map(t=>({...t,type:'repeat',start,end:''}));tasks.push({id:'d7',childId:children[0].id,subject:'학교',title:'수학 단원평가 준비',type:'once',date:shift(w,3),order:5});const checks={};for(let i=-7;i<7;i++){let date=shift(w,i);if(date>today())continue;for(let j=0;j<tasks.length;j++){const t=tasks[j];if(applies(t,date)&&((i+j+20)%5!==0)&&!(date===today()&&j%2===0))checks[keyFor(t.id,date)]={taskId:t.id,childId:t.childId,date};}}return{children,tasks,checks};}
function loadDemo(){try{const data=JSON.parse(localStorage.getItem(KEY)||'null');if(data&&Array.isArray(data.children)&&Array.isArray(data.tasks)&&data.checks){data.children=data.children.map(({emoji,...c})=>({...c,photo:validPhoto(c.photo)?c.photo:''}));return data;}}catch{}return demoSeed();}
function mutateDemo(change) {
  const commit = () => {
    const data = loadDemo();
    const result = change(data);
    localStorage.setItem(KEY, JSON.stringify(data));
    if (state.mode === 'demo') {
      Object.assign(state, data);
      render();
    }
    return result;
  };
  return navigator.locks ? navigator.locks.request(KEY, commit) : commit();
}
function startDemo(){if(state.mode==='cloud')return;unsubscribe();Object.assign(state,loadDemo(),{mode:'demo',view:'home',childId:null});render();}
function unsubscribe(){unsubs.forEach(fn=>fn());unsubs=[];}
function clearData(){state.children=[];state.tasks=[];state.checks={};state.childId=null;}
function cloudPath(collection,id){return fb.doc(fb.db,'users',user.uid,collection,id);}
async function initFirebase(){if(!configured){authReady=true;render();return;}try{const [a,b,c]=await Promise.all(['app','auth','firestore'].map(s=>import(`https://www.gstatic.com/firebasejs/${VERSION}/firebase-${s}.js`)));const fapp=a.initializeApp(firebaseConfig);fb={...b,...c,auth:b.getAuth(fapp),db:c.getFirestore(fapp)};b.onAuthStateChanged(fb.auth,async u=>{authReady=true;if(!u){if(state.mode==='cloud'){unsubscribe();clearData();state.mode=null;state.view='login';}user=null;render();return;}unsubscribe();user=u;clearData();state.mode='cloud';state.view='loading';render();const seen=new Set();const ready=col=>{seen.add(col);if(seen.size===3&&state.view==='loading'){state.view='home';}render();};const onError=err=>{console.error(err);notify('데이터를 불러오지 못했어요. Firestore 설정을 확인하세요.');if(state.view==='loading'){state.view='home';render();}};for(const col of ['children','tasks','checks']){const ref=c.collection(fb.db,'users',u.uid,col);unsubs.push(c.onSnapshot(ref,snap=>{if(user?.uid!==u.uid)return;const data=snap.docs.map(d=>({...d.data(),id:d.id}));state[col]=col==='checks'?Object.fromEntries(data.map(x=>[x.id,x])):data;ready(col);},onError));}});}catch(err){console.error(err);authReady=true;notify('Firebase 연결에 실패했습니다. 설정을 확인하세요.');render();}}
async function googleLogin(){if(!fb){notify('Firebase 웹 앱 설정이 필요합니다.');return;}try{await fb.signInWithPopup(fb.auth,new fb.GoogleAuthProvider());}catch(err){console.error(err);notify('Google 로그인 실패: '+(err.code||'설정을 확인하세요.'));}}
async function logout(){unsubscribe();if(state.mode==='cloud'&&fb){try{await fb.signOut(fb.auth);}catch(err){notify('로그아웃 실패');return;}}clearData();state.mode=null;state.view='login';render();}
async function put(collection, item) {
  if (state.mode === 'demo') {
    return mutateDemo(data => {
      const index = data[collection].findIndex(existing => existing.id === item.id);
      if (index < 0) data[collection].push(item);
      else data[collection][index] = item;
    });
  }
  await fb.setDoc(cloudPath(collection, item.id), item);
}
async function updateChild(id, fields) {
  if (state.mode === 'demo') {
    return mutateDemo(data => {
      const child = data.children.find(item => item.id === id);
      if (!child) throw new Error('아동 정보를 찾을 수 없습니다.');
      Object.assign(child, fields);
    });
  }
  return fb.updateDoc(cloudPath('children', id), fields);
}

function checkChange(task, date, previous, completed) {
  if (isComplete(previous) === completed) return null;
  // A check record is retained after undo. Legacy records have already been completed.
  return {
    record: { taskId: task.id, childId: task.childId, date, completed },
    earned: previous ? 0 : STARS_PER_TASK
  };
}

async function saveTaskCheck(task, date, completed) {
  const key = keyFor(task.id, date);
  if (state.mode === 'demo') {
    return mutateDemo(data => {
      const child = data.children.find(item => item.id === task.childId);
      const currentTask = data.tasks.find(item => item.id === task.id);
      if (!child || currentTask?.childId !== child.id || !applies(currentTask, date))
        throw new Error('학습 과제를 찾을 수 없습니다.');
      const change = checkChange(task, date, data.checks[key], completed);
      if (!change) return 0;
      data.checks[key] = change.record;
      if (change.earned) child.stars = starBalance(child) + change.earned;
      return change.earned;
    });
  }
  const checkRef = cloudPath('checks', key);
  const childRef = cloudPath('children', task.childId);
  const taskRef = cloudPath('tasks', task.id);
  return fb.runTransaction(fb.db, async transaction => {
    const [checkDoc, childDoc, taskDoc] = await Promise.all([
      transaction.get(checkRef), transaction.get(childRef), transaction.get(taskRef)
    ]);
    const currentTask = taskDoc.data();
    if (!childDoc.exists() || currentTask?.childId !== task.childId || !applies(currentTask, date))
      throw new Error('학습 과제를 찾을 수 없습니다.');
    const change = checkChange(task, date, checkDoc.data(), completed);
    if (!change) return 0;
    transaction.set(checkRef, change.record);
    if (change.earned)
      transaction.update(childRef, { stars: starBalance(childDoc.data()) + change.earned });
    return change.earned;
  });
}

async function toggle(taskId, date) {
  if (state.view !== 'child' || date !== state.date || date !== today()) {
    notify('오늘 날짜의 공부만 체크할 수 있어요.');
    return;
  }
  const task = state.tasks.find(item => item.id === taskId);
  if (!task || task.childId !== state.childId || !applies(task, date)) return;
  const key = keyFor(taskId, date);
  if (pendingChecks.has(key)) return;
  const completed = !done(taskId, date);
  pendingChecks.add(key);
  render();
  try {
    const earned = await saveTaskCheck(task, date, completed);
    if (earned) notify(`별 ${earned}개를 받았어요!`);
  } catch (err) {
    notify('저장하지 못했어요. 다시 눌러 주세요.');
    console.error(err);
  } finally {
    pendingChecks.delete(key);
    render();
  }
}
function render(){nav.innerHTML=state.mode?`<span class="mode">${state.mode==='demo'?'데모 모드':'Google 연결'}</span><button data-action="home">홈</button><button data-action="admin">부모 관리</button><button data-action="logout">로그아웃</button>`:'';if(state.view==='login')return renderLogin();if(state.view==='loading'){app.innerHTML='<div class="loading">학습 정보를 불러오는 중...</div>';return;}if(state.view==='home')return renderHome();if(state.view==='admin')return renderAdmin();if(!selectedChild()){state.view='home';return renderHome();}if(state.view==='child')return renderChild();if(state.view==='plans')return renderPlans();if(state.view==='shop')return renderShop();}
function renderLogin(){app.innerHTML=`<div class="login"><section class="login-card"><span class="brand-mark">✓</span><h1>하루공부</h1><p>오늘 할 공부를 한눈에 보고<br>하나씩 체크하며 성장해요.</p><button class="btn" data-action="google" ${!configured||!authReady||!fb?'disabled':''}><span class="google">G</span>Google로 시작하기</button><button class="btn primary" data-action="demo">데모로 체험하기</button><p class="fine">${configured?'데모 데이터는 이 브라우저에만 저장됩니다.':'Firebase 설정 전에는 데모로 체험할 수 있어요.<br>데모 데이터는 이 브라우저에만 저장됩니다.'}</p></section></div>`;}
function renderHome(){const date=today();app.innerHTML=`<div class="wrap"><div class="intro"><small>${parse(date).getFullYear()}년 ${dateLabel(date)}</small><h1>누구의 공부를 시작할까요?</h1><p>나의 공부방을 선택하고 오늘 할 일을 확인해요.</p></div><div class="children">${state.children.map(c=>{let n=count(c.id,[date]);return `<button class="child-card" data-action="child" data-id="${e(c.id)}">${profileImage(c, 'portrait')}<div class="card-profile"><h2>${e(c.name)}</h2>${starBadge(c)}</div><p class="muted">${e(c.grade||'나의 공부방')}</p><div class="row"><strong>오늘의 공부</strong><strong>${n.complete}/${n.total}</strong></div>${bar(n.pct)}<div class="card-bottom"><span>${n.total?n.pct+'% 달성':'오늘 계획 없음'}</span><span>공부방 열기 →</span></div></button>`;}).join('')||'<div class="empty">아직 등록된 아동이 없어요.<br><button class="btn primary" data-action="admin">아동 등록하기</button></div>'}</div></div>`;}
function renderCalendar(c){const [y,m]=state.month.split('-').map(Number),first=`${state.month}-01`,start=monday(first),last=new Date(y,m,0,12).getDate(),end=shift(first,last-1);const days=[];let cursor=start;while(cursor<=end||dayIndex(cursor)!==0){days.push(cursor);cursor=shift(cursor,1);}return `<section class="panel"><div class="panel-head"><h2>월간 달력</h2><div class="month-nav"><button class="arrow" data-action="month" data-n="-1" aria-label="이전 달">‹</button><strong>${y}년 ${m}월</strong><button class="arrow" data-action="month" data-n="1" aria-label="다음 달">›</button></div></div><div class="calendar">${DAYS.map(d=>`<div class="weekday">${d}</div>`).join('')}${days.map(d=>{let n=count(c.id,[d]);const cls=[d.slice(0,7)!==state.month?'other':'',d===state.date?'selected':'',d===today()?'today':'',n.total? n.complete===n.total?'complete':n.complete?'partial':d<=today()?'pending':'':''].join(' ');return `<button class="day ${cls}" data-action="date" data-date="${d}" aria-pressed="${d===state.date}" aria-label="${dateLabel(d)}, ${n.complete}/${n.total} 완료"><span class="day-number">${parse(d).getDate()}</span><span class="day-status">${n.total?`${n.complete}/${n.total}`:'&nbsp;'}</span></button>`;}).join('')}</div><div class="legend"><span><i class="dot green"></i>모두 완료</span><span><i class="dot amber"></i>일부 완료</span><span><i class="dot gray"></i>미완료</span><button class="btn tiny ghost" data-action="today" style="margin-left:auto">오늘</button></div></section>`;}
function renderDaily(c){
 const d=state.date,isToday=d===today(),future=d>today(),daily=count(c.id,[d]),tasks=tasksFor(c.id,d);
 const heading=isToday?'오늘의 공부':future?'학습 계획':'학습 기록';
 const description=isToday?'공부를 마친 뒤 하나씩 눌러 체크해요.':future?'아직 공부할 날짜가 아니에요. 계획만 볼 수 있어요.':'지난 날짜의 기록이에요. 오늘의 공부만 체크할 수 있어요.';
 return `<section class="panel daily-panel ${isToday?'':'daily-history'}"><div class="panel-head"><div><small>${dateLabel(d)}</small><h2>${heading}</h2><p>${description}</p></div><div class="actions"><span class="badge-count">${daily.complete}/${daily.total} 완료</span>${isToday?'':'<button class="btn tiny ghost" data-action="today">오늘로 돌아가기</button>'}</div></div>${tasks.length?`<div class="daily-list">${tasks.map(t=>{const checked=done(t.id,d),content=`<span class="check ${checked?'done':''}" aria-hidden="true">${isToday||checked?'✓':future?'예정':'미완료'}</span><span><span class="subject">${e(t.subject)}</span><span class="daily-title">${e(t.title)}</span>${isToday?'':`<span class="subject">${checked?'완료':future?'예정':'미완료'}</span>`}</span>`;return isToday?`<button class="daily-task ${checked?'complete':''}" data-action="toggle" data-id="${e(t.id)}" data-date="${d}" aria-pressed="${checked}" ${pendingChecks.has(keyFor(t.id,d))?'disabled':''}>${content}</button>`:`<div class="daily-task ${checked?'complete':''}">${content}</div>`;}).join('')}</div>${bar(daily.pct)}`:'<div class="empty">이날은 계획된 공부가 없어요.</div>'}</section>`;
}
function weekStatus(t,d){
 if(!applies(t,d))return '<span class="no-plan" aria-label="계획 없음">–</span>';
 if(done(t.id,d))return '<span class="week-status complete" aria-label="완료" title="완료">✓</span>';
 return d>today()?'<span class="week-status planned" aria-label="예정">예정</span>':'<span class="week-status pending" aria-label="미완료">미완료</span>';
}
function renderChild(){
 const c=selectedChild(),dates=week(state.date),n=count(c.id,dates),rows=state.tasks.filter(t=>t.childId===c.id&&dates.some(d=>applies(t,d))).sort(sortTasks);
 app.innerHTML=`<div class="wrap"><button class="back" data-action="home">← 홈으로</button><div class="child-heading room-heading">${profileImage(c, 'avatar')}<div class="room-title"><h1>${e(c.name)}의 공부방</h1><p>${e(c.grade||'나의 학습 계획')} · 오늘 할 공부를 하나씩 체크해요.</p></div><div class="room-actions">${starBadge(c)}<button type="button" class="btn ghost dress-action" data-action="dress-avatar" data-id="${e(c.id)}">아바타 꾸미기</button><button type="button" class="btn shop-action" data-action="shop" data-id="${e(c.id)}">별빛 상점</button></div></div><div class="study-room-top">${renderDaily(c)}${renderRoomPanel(c)}</div><div class="top-grid">${renderCalendar(c)}<section class="panel week-metrics"><div><div class="panel-head"><h2>주간 학습 현황</h2></div><small>${shortDate(dates[0])} ~ ${shortDate(dates[6])} · 월~일</small><div class="big-stat">${n.total?n.pct+'%':'–'}</div><strong>주간 계획 달성률</strong>${bar(n.pct)}<p class="summary-note">${n.total?(n.complete===n.total?'모든 공부를 완료했어요!':`선택한 주의 전체 계획 ${n.total}개 중 ${n.complete}개 완료했어요.`):'선택한 주에는 등록된 공부가 없어요.'}</p></div><div class="stats"><div class="stat"><strong>${n.complete}</strong><small>완료</small></div><div class="stat"><strong>${n.total}</strong><small>전체 계획</small></div><div class="stat"><strong>${n.total-n.complete}</strong><small>남은 계획</small></div></div></section></div><section class="panel week-panel"><div class="panel-head"><div><h2>주간 학습 대시보드</h2><p>한 주의 공부 기록을 확인해요. 완료 체크는 오늘의 공부에서만 할 수 있어요.</p></div><div class="week-nav"><button class="arrow" data-action="week" data-n="-7" aria-label="이전 주">‹</button><strong>${shortDate(dates[0])} ~ ${shortDate(dates[6])}</strong><button class="arrow" data-action="week" data-n="7" aria-label="다음 주">›</button></div></div>${rows.length?`<div class="table-scroll"><table class="week-table"><thead><tr><th>학습 과제</th>${dates.map((d,i)=>`<th class="${d===state.date?'selected-col':''}"><button class="day-header" data-action="date" data-date="${d}">${DAYS[i]}<small>${shortDate(d)}</small></button></th>`).join('')}</tr></thead><tbody>${rows.map(t=>`<tr><td><span class="subject">${e(t.subject)}</span><span class="task-name">${e(t.title)}</span></td>${dates.map(d=>`<td class="${d===state.date?'selected-col':''}">${weekStatus(t,d)}</td>`).join('')}</tr>`).join('')}<tr class="foot-row"><td>일일 달성 현황</td>${dates.map(d=>{let x=count(c.id,[d]);return `<td class="${d===state.date?'selected-col':''}">${x.total?`${x.complete}/${x.total}`:'–'}</td>`;}).join('')}</tr></tbody></table></div><div class="legend"><span>✓ 완료</span><span>미완료: 공부하지 않은 계획</span><span>예정: 미래 계획</span><span>– 계획 없음</span></div>`:'<div class="empty">이 주의 학습 계획이 없어요.</div>'}</section></div>`;
}
function renderAdmin(){app.innerHTML=`<div class="wrap"><button class="back" data-action="home">← 홈으로</button><div class="intro"><h1>부모 관리자</h1><p>아이를 등록하고, 반복하거나 특정 날짜에 할 공부를 설정해요.</p></div><section class="panel"><div class="panel-head"><h2>등록된 아동</h2><button class="btn primary" data-action="add-child">+ 아동 추가</button></div>${state.children.map(c=>`<div class="admin-card"><div class="admin-child">${profileImage(c, 'avatar')}<div><h3>${e(c.name)}</h3><small>${e(c.grade||'학년 미설정')}</small></div></div><div class="actions"><button class="btn tiny ghost" data-action="plans" data-id="${e(c.id)}">학습 계획 관리</button><button class="btn tiny" data-action="edit-child" data-id="${e(c.id)}">정보 수정</button><button class="btn tiny danger" data-action="delete-child" data-id="${e(c.id)}">삭제</button></div></div>`).join('')||'<div class="empty">등록된 아동이 없습니다.</div>'}</section></div>`;}
function renderPlans(){let c=selectedChild(),repeat=state.tasks.filter(t=>t.childId===c.id&&t.type==='repeat').sort(sortTasks),once=state.tasks.filter(t=>t.childId===c.id&&t.type==='once').sort((a,b)=>a.date.localeCompare(b.date));app.innerHTML=`<div class="wrap"><button class="back" data-action="admin">← 부모 관리자</button><div class="child-heading">${profileImage(c, 'avatar')}<div><h1>${e(c.name)}의 학습 계획</h1><p>반복 과제와 일회성 과제를 관리해요.</p></div></div><div class="notice">과제를 수정하면 과거 달력에도 변경된 계획이 반영될 수 있습니다. 완료 기록은 과제 ID에 연결되어 저장됩니다.</div><section class="panel"><div class="panel-head"><h2>요일별 반복 과제</h2><button class="btn primary" data-action="add-task" data-type="repeat">+ 과제 추가</button></div>${repeat.length?`<div class="table-scroll"><table class="plan-table"><thead><tr><th>학습 과제</th>${DAYS.map(d=>`<th>${d}</th>`).join('')}<th>관리</th></tr></thead><tbody>${repeat.map(t=>`<tr><td><span class="subject">${e(t.subject)}</span><strong>${e(t.title)}</strong><div><small>${e(t.start)} ~ ${e(t.end||'계속')}</small></div></td>${DAYS.map((_,i)=>`<td>${t.days.includes(i)?'<span class="plan-mark">●</span>':'–'}</td>`).join('')}<td><div class="actions"><button class="btn tiny" data-action="edit-task" data-id="${e(t.id)}">수정</button><button class="btn tiny danger" data-action="delete-task" data-id="${e(t.id)}">삭제</button></div></td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">반복 과제가 없습니다.</div>'}</section><section class="panel"><div class="panel-head"><h2>특정 날짜 과제</h2><button class="btn primary" data-action="add-task" data-type="once">+ 과제 추가</button></div>${once.map(t=>`<div class="one-time"><div><small>${e(t.date)} · ${e(t.subject)}</small><h3>${e(t.title)}</h3></div><div class="actions"><button class="btn tiny" data-action="edit-task" data-id="${e(t.id)}">수정</button><button class="btn tiny danger" data-action="delete-task" data-id="${e(t.id)}">삭제</button></div></div>`).join('')||'<div class="empty">특정 날짜에 등록한 과제가 없습니다.</div>'}</section></div>`;}
function validPhoto(value){return typeof value==='string'&&value.length<=PHOTO_MAX&&/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(value);}
const avatarRoot = 'assets/avatar/';
const avatarParts = {
  face: {
    label: '표정', field: 'avatarFace', items: [
      { id: 'smile', label: '기본 미소', image: 'face/얼굴_기본미소.png' },
      { id: 'wink', label: '윙크', image: 'face/얼굴_윙크.png' }
    ]
  },
  top: {
    label: '상의', field: 'avatarTop', items: [
      { id: 'pink', label: '분홍 반팔', image: 'tops/상의_분홍반팔티셔츠.png' },
      { id: 'blue', label: '하늘색 반팔', image: 'tops/상의_하늘색반팔티셔츠.png' },
      { id: 'mint', label: '민트색 반팔', image: 'tops/상의_하늘색반팔티셔츠.png', price: 3 },
      { id: 'lavender', label: '연보라색 반팔', image: 'tops/상의_하늘색반팔티셔츠.png', price: 5 }
    ]
  }
};
const shopItems = Object.entries(avatarParts).flatMap(([part, { items, field }]) =>
  items.filter(item => item.price).map(item => ({ ...item, part, field })));
const roomRoot = 'assets/miniroom/';
const shopCatalog = {
  avatar: { label: '아바타', items: shopItems },
  // Room items use { id, label, image, price }, with image relative to its category folder.
  background: { label: '배경', items: [] },
  furniture: { label: '가구', items: [] }
};
const roomSlots = [
  { id: 'left', label: '왼쪽 자리' },
  { id: 'right', label: '오른쪽 자리' }
];

function inventoryField(category) {
  return category === 'avatar' ? 'avatarItems' : 'roomItems';
}

function inventoryKey(category, id) {
  return category === 'avatar' ? id : `${category}/${id}`;
}

function ownsItem(child, item, category = 'avatar') {
  return !item.price || child?.[inventoryField(category)]?.[inventoryKey(category, item.id)] === true;
}

function avatarItem(child, part) {
  const { field, items } = avatarParts[part];
  return items.find(item => item.id === child?.[field] && ownsItem(child, item)) || items[0];
}

function layeredAvatar(child) {
  const top = avatarItem(child, 'top'), face = avatarItem(child, 'face');
  const layers = [
    ['hair-back', 'hair/머리_갈색단발_뒤.png'],
    ['body', 'base/아바타기본_공용.png'],
    ['bottom', 'bottoms/하의_크림색반바지.png'],
    ['top', top.image, top.id],
    ['face', face.image, face.id],
    ['hair-front', 'hair/머리_갈색단발_앞.png'],
    ['shoes', 'shoes/신발_흰양말_분홍운동화.png']
  ];
  return `<span class="avatar-layers">${layers.map(([part, image, item]) =>
    `<img src="${avatarRoot}${image}" data-avatar-layer="${part}"${item ? ` data-avatar-item="${item}"` : ''} alt="" draggable="false">`).join('')}</span>`;
}

function profileType(child) {
  if (['girl', 'boy', 'none'].includes(child?.avatarType)) return child.avatarType;
  if (validPhoto(child?.photo)) return 'photo';
  if (state.mode === 'demo' && child?.id === 'demo-first') return 'girl';
  if (state.mode === 'demo' && child?.id === 'demo-second') return 'boy';
  return 'none';
}

function profileContent(child, type) {
  const src = type === 'boy' ? avatarRoot + 'base/아바타기본(남아).png'
    : type === 'photo' ? child.photo : '';
  return type === 'girl' ? layeredAvatar(child)
    : src ? `<img src="${e(src)}" alt="" draggable="false">` : '';
}

function profileImage(child, container, type = profileType(child)) {
  if (container === 'portrait') return roomScene(child, type);
  return `<span class="${container}${type === 'none' ? ' is-empty' : ''}" aria-hidden="true">${profileContent(child, type)}</span>`;
}

function roomItem(child, category, id) {
  return shopCatalog[category].items.find(item => item.id === id && ownsItem(child, item, category));
}

function roomLayout(child, draft = child) {
  const background = roomItem(child, 'background', draft?.roomBackground);
  const furniture = {};
  const placed = new Set();
  for (const { id } of roomSlots) {
    const item = roomItem(child, 'furniture', draft?.roomFurniture?.[id]);
    if (item && !placed.has(item.id)) {
      furniture[id] = item.id;
      placed.add(item.id);
    }
  }
  return { roomBackground: background?.id || 'default', roomFurniture: furniture };
}

function roomScene(child, type = profileType(child), draft = child) {
  const layout = roomLayout(child, draft);
  const background = roomItem(child, 'background', layout.roomBackground);
  const furniture = roomSlots.map(({ id }) => {
    const item = roomItem(child, 'furniture', layout.roomFurniture[id]);
    return item ? `<img class="room-furniture" data-room-slot="${id}" data-room-item="${e(item.id)}"
      src="${e(roomRoot + 'furniture/' + item.image)}" alt="" draggable="false">` : '';
  }).join('');
  return `<span class="portrait miniroom" data-room-background="${e(layout.roomBackground)}" aria-hidden="true">
    ${background ? `<img class="room-backdrop" src="${e(roomRoot + 'background/' + background.image)}" alt="" draggable="false">` : ''}
    ${furniture}
    <span class="room-character${type === 'photo' ? ' room-photo' : ''}">${profileContent(child, type)}</span>
  </span>`;
}

function renderRoomPanel(child) {
  return `<section class="panel study-miniroom">
    <div class="panel-head">
      <h2>미니룸</h2>
      <button type="button" class="btn tiny ghost" data-action="decorate-room" data-id="${e(child.id)}">미니룸 꾸미기</button>
    </div>
    ${roomScene(child)}
  </section>`;
}

function roomDialog(id, preferredBackground) {
  const child = state.children.find(entry => entry.id === id);
  if (!child) return;
  const layout = roomLayout(child);
  const backgrounds = shopCatalog.background.items.filter(item => ownsItem(child, item, 'background'));
  const furniture = shopCatalog.furniture.items.filter(item => ownsItem(child, item, 'furniture'));
  const option = (item, selected) => `<option value="${e(item.id)}"${item.id === selected ? ' selected' : ''}>${e(item.label)}</option>`;
  const selectedBackground = roomItem(child, 'background', preferredBackground)?.id || layout.roomBackground;
  dialog.innerHTML = `
    <form id="room-form" aria-labelledby="room-editor-title">
      <h2 id="room-editor-title">미니룸 꾸미기</h2>
      <div class="room-editor-body">
        <div class="room-preview"></div>
        <div>
          <label class="field"><span>배경</span>
            <select name="background">${[{ id: 'default', label: '기본 방' }, ...backgrounds]
              .map(item => option(item, selectedBackground)).join('')}</select>
          </label>
          <fieldset class="room-placements">
            <legend>가구 배치</legend>
            ${roomSlots.map(({ id: slot, label }) => `<label class="field"><span>${label}</span>
              <select name="${slot}">
                ${[{ id: '', label: '비워 두기' }, ...furniture]
                  .map(item => option(item, layout.roomFurniture[slot] || '')).join('')}
              </select></label>`).join('')}
          </fieldset>
          ${furniture.length ? '' : '<p class="avatar-editor-hint">가구를 구매하면 이 자리에 둘 수 있어요.</p>'}
        </div>
      </div>
      <p class="profile-status" role="status"></p>
      <div class="form-actions room-editor-footer">
        <button type="button" class="btn shop-action" data-action="shop" data-type="background" data-id="${e(id)}">별빛 상점</button>
        <button type="button" class="btn" data-action="close">취소</button>
        <button type="submit" class="btn primary">저장</button>
      </div>
    </form>`;
  const form = dialog.querySelector('#room-form');
  const preview = form.querySelector('.room-preview');
  const status = form.querySelector('.profile-status');
  const save = form.querySelector('[type=submit]');
  const selections = () => ({
    roomBackground: form.elements.background.value,
    roomFurniture: Object.fromEntries(roomSlots.map(({ id: slot }) => [slot, form.elements[slot].value]))
  });
  const showPreview = () => { preview.innerHTML = roomScene(child, profileType(child), selections()); };

  form.addEventListener('change', event => {
    const { name, value } = event.target;
    if (name !== 'background' && value)
      for (const { id: slot } of roomSlots)
        if (slot !== name && form.elements[slot].value === value) form.elements[slot].value = '';
    showPreview();
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (save.disabled) return;
    const current = state.children.find(entry => entry.id === id);
    if (!current) {
      status.textContent = '아동 정보를 찾을 수 없어요.';
      status.classList.add('error');
      return;
    }
    save.disabled = true;
    status.textContent = '저장 중…';
    status.classList.remove('error');
    try {
      await updateChild(id, roomLayout(current, selections()));
      if (dialog.contains(form)) dialog.close();
      notify('미니룸을 저장했어요.');
    } catch (err) {
      console.error(err);
      status.textContent = '저장하지 못했어요. 다시 눌러 주세요.';
      status.classList.add('error');
    } finally {
      save.disabled = false;
    }
  });
  showPreview();
  dialog.showModal();
}

function starBadge(child) {
  const balance = starBalance(child);
  return `<span class="star-balance" data-stars="${balance}"><span aria-hidden="true">★</span> 별 ${balance}개</span>`;
}

function renderShop() {
  const child = selectedChild();
  const category = state.shopCategory;
  const isAvatar = category === 'avatar';
  const { items, label: categoryLabel } = shopCatalog[category];
  const busy = pendingPurchases.has(child.id);
  const cards = items.map(item => {
    const owned = ownsItem(child, item, category);
    const equipped = isAvatar && owned && profileType(child) === 'girl' && avatarItem(child, item.part).id === item.id;
    const missing = Math.max(0, item.price - starBalance(child));
    const availableLabel = isAvatar ? '구매하고 입기' : '구매하기';
    const ownedLabel = isAvatar ? '착용하기' : '방에 배치하기';
    const label = equipped ? '착용 중' : owned ? ownedLabel : missing ? `별 ${missing}개 더 필요` : availableLabel;
    const image = (isAvatar ? avatarRoot : `${roomRoot}${category}/`) + item.image;
    return `<article class="shop-item">
      <div class="shop-item-art${isAvatar ? '' : ' room-shop-art'}" aria-hidden="true">
        <img src="${e(image)}"${isAvatar ? ` data-avatar-item="${e(item.id)}"` : ''} alt="">
      </div>
      <div class="shop-item-heading"><h3>${e(item.label)}</h3>
        <span class="shop-price">${owned ? '보유 중' : `<span aria-hidden="true">★</span> 별 ${item.price}개`}</span>
      </div>
      <button type="button" class="btn ${equipped || (!owned && missing) ? '' : 'primary'}"
        data-action="shop-item" data-id="${e(item.id)}" ${busy || equipped || (!owned && missing) ? 'disabled' : ''}>${label}</button>
    </article>`;
  }).join('');
  app.innerHTML = `<div class="wrap shop">
    <button class="back" data-action="return-room">← 공부방으로</button>
    <section class="panel shop-hero">
      <div class="shop-identity">
        ${profileImage(child, 'avatar')}
        <div><h1>별빛 상점</h1><p>${e(child.name)}의 별로 아바타와 미니룸을 꾸며요.</p></div>
      </div>
      ${starBadge(child)}
    </section>
    <p class="shop-rule">오늘 처음 완료한 과제마다 별 ${STARS_PER_TASK}개를 받아요.</p>
    <div class="shop-categories" role="group" aria-label="상품 분류">
      ${Object.entries(shopCatalog).map(([id, { label }]) =>
        `<button type="button" class="btn shop-category" data-action="shop-category"
          data-id="${id}" aria-pressed="${id === category}">${label}</button>`).join('')}
    </div>
    ${cards ? `<div class="shop-items">${cards}</div>`
      : `<p class="empty shop-empty">아직 등록된 ${categoryLabel} 상품이 없어요.</p>`}
  </div>`;
}

function openShop(id, category = 'avatar') {
  if (dialog.open) dialog.close();
  state.shopCategory = Object.hasOwn(shopCatalog, category) ? category : 'avatar';
  setView('shop', id);
}

function selectShopCategory(category) {
  if (state.view !== 'shop' || !Object.hasOwn(shopCatalog, category)) return;
  state.shopCategory = category;
  renderShop();
  app.querySelector('.shop-category[aria-pressed="true"]')?.focus();
}

function shopChange(child, item, category) {
  const owned = ownsItem(child, item, category);
  if (owned && category !== 'avatar') return { purchased: false };
  const balance = starBalance(child);
  if (!owned && balance < item.price) return null;
  const fields = category === 'avatar' ? { [item.field]: item.id, avatarType: 'girl' } : {};
  if (!owned) {
    const inventory = inventoryField(category);
    fields.stars = balance - item.price;
    fields[inventory] = { ...child[inventory], [inventoryKey(category, item.id)]: true };
  }
  return { fields, purchased: !owned };
}

async function saveShopItem(id, item, category = 'avatar') {
  if (state.mode === 'demo') {
    return mutateDemo(data => {
      const child = data.children.find(entry => entry.id === id);
      if (!child) throw new Error('아동 정보를 찾을 수 없습니다.');
      const change = shopChange(child, item, category);
      if (change?.fields) Object.assign(child, change.fields);
      return change;
    });
  }
  const childRef = cloudPath('children', id);
  return fb.runTransaction(fb.db, async transaction => {
    const childDoc = await transaction.get(childRef);
    if (!childDoc.exists()) throw new Error('아동 정보를 찾을 수 없습니다.');
    const change = shopChange(childDoc.data(), item, category);
    if (change?.fields) transaction.update(childRef, change.fields);
    return change;
  });
}

async function chooseShopItem(itemId) {
  const child = selectedChild();
  const category = state.shopCategory;
  const item = shopCatalog[category].items.find(entry => entry.id === itemId);
  if (state.view !== 'shop' || !child || !item || pendingPurchases.has(child.id)) return;
  if (category !== 'avatar' && ownsItem(child, item, category)) {
    roomDialog(child.id, category === 'background' ? item.id : undefined);
    return;
  }
  pendingPurchases.add(child.id);
  render();
  try {
    const result = await saveShopItem(child.id, item, category);
    if (!result) notify('별이 부족해요.');
    else if (category === 'avatar') notify(result.purchased ? '구매하고 바로 입었어요!' : '아바타에 입혔어요.');
    else notify(result.purchased ? '구매했어요. 미니룸에 배치할 수 있어요.' : '이미 보유한 아이템이에요.');
  } catch (err) {
    console.error(err);
    notify('저장하지 못했어요. 다시 눌러 주세요.');
  } finally {
    pendingPurchases.delete(child.id);
    render();
  }
}

function avatarDialog(id) {
  const child = state.children.find(item => item.id === id);
  if (!child) return;
  const parts = Object.entries(avatarParts);
  const selections = Object.fromEntries(parts.map(([part]) => {
    const item = avatarItem(child, part);
    return [part, { selected: item, saved: item, latest: 0, confirmed: 0 }];
  }));
  dialog.innerHTML = `
    <section class="avatar-editor" aria-labelledby="avatar-editor-title">
      <h2 id="avatar-editor-title">아바타 꾸미기</h2>
      <div class="avatar-editor-body">
        ${profileImage(child, 'portrait', 'girl')}
        <div class="avatar-editor-options">
          ${parts.map(([part, { label, items }]) => `
            <fieldset class="avatar-options">
              <legend>${label}</legend>
              <div>${items.filter(item => ownsItem(child, item)).map(item => `<button type="button" class="btn avatar-option"
                data-part="${part}" data-item="${item.id}"
                aria-pressed="${item.id === selections[part].selected.id}">
                ${part === 'top' ? '<span class="avatar-swatch" aria-hidden="true"></span>' : ''}
                ${item.label}</button>`).join('')}</div>
            </fieldset>`).join('')}
          ${profileType(child) !== 'girl' ? '<p class="avatar-editor-hint">아이템을 고르면 이 아바타가 공부방에 표시돼요.</p>' : ''}
        </div>
      </div>
      <div class="form-actions avatar-editor-footer">
        <p class="profile-status" role="status"></p>
        <button type="button" class="btn primary" data-action="close">완료</button>
      </div>
    </section>`;
  const editor = dialog.querySelector('.avatar-editor');
  const status = editor.querySelector('.profile-status');
  const hint = editor.querySelector('.avatar-editor-hint');
  let pending = 0;
  let failed = false;

  function select(part, item) {
    selections[part].selected = item;
    const layer = editor.querySelector(`[data-avatar-layer="${part}"]`);
    if (layer.getAttribute('src') !== avatarRoot + item.image) layer.src = avatarRoot + item.image;
    layer.dataset.avatarItem = item.id;
    editor.querySelectorAll(`[data-part="${part}"]`).forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.item === item.id));
    });
  }

  editor.addEventListener('click', async event => {
    const button = event.target.closest('.avatar-option');
    if (!button) return;
    const { part, item: itemId } = button.dataset;
    const choice = selections[part];
    const item = avatarParts[part].items.find(option => option.id === itemId);
    const current = state.children.find(entry => entry.id === id);
    if (!current || !item || !ownsItem(current, item)) return;
    const activate = profileType(current) !== 'girl';
    if (choice.selected.id === item.id && !activate) return;

    const revision = ++choice.latest;
    select(part, item);
    if (pending === 0) failed = false;
    pending++;
    status.textContent = '저장 중…';
    status.classList.remove('error');
    try {
      const fields = { [avatarParts[part].field]: item.id };
      if (activate) fields.avatarType = 'girl';
      await updateChild(id, fields);
      if (revision > choice.confirmed) {
        choice.saved = item;
        choice.confirmed = revision;
      }
      if (hint) hint.hidden = true;
    } catch (err) {
      console.error(err);
      if (revision === choice.latest) {
        select(part, choice.saved);
        failed = true;
      }
    } finally {
      pending--;
      if (pending === 0) {
        status.textContent = failed ? '저장하지 못한 선택이 있어요. 다시 눌러 주세요.' : '저장했어요.';
        status.classList.toggle('error', failed);
        if (failed && (!dialog.open || !dialog.contains(editor))) notify(status.textContent);
      }
    }
  });
  dialog.setAttribute('aria-labelledby', 'avatar-editor-title');
  dialog.addEventListener('close', () => {
    dialog.removeAttribute('aria-labelledby');
    if (state.view === 'child' && state.childId === id) app.querySelector('[data-action="dress-avatar"]')?.focus();
  }, { once: true });
  dialog.showModal();
}

function childDialog(id) {
  const child = state.children.find(item => item.id === id);
  const initialType = child ? profileType(child) : 'girl';
  let type = initialType;
  let saving = false;
  const choices = [
    ['girl', '꾸미기 아바타'], ['boy', '남아 기본형'], ['none', '사용 안 함']
  ];
  if (validPhoto(child?.photo)) choices.push(['photo', '등록된 사진']);
  const options = choices.map(([value, label]) => `
    <label class="profile-option">
      <input type="radio" name="profile" value="${value}" ${value === type ? 'checked' : ''}>
      <span>${value === 'none' ? '' : profileImage(child, 'profile-thumb', value)}${label}</span>
    </label>`).join('');
  dialog.innerHTML = `
    <form id="child-form">
      <h2>${child ? '아동 정보 수정' : '아동 등록'}</h2>
      <label class="field"><span>이름 또는 별명</span>
        <input name="name" maxlength="30" required value="${e(child?.name)}" placeholder="예: 첫째"></label>
      <label class="field"><span>학년 (선택)</span>
        <input name="grade" maxlength="30" value="${e(child?.grade)}" placeholder="예: 초등학교 3학년"></label>
      <fieldset class="profile-choices">
        <legend>공부방 프로필</legend><div>${options}</div>
      </fieldset>
      <div id="profile-preview"></div>
      <p class="profile-status" role="status"></p>
      <div class="form-actions">
        <button type="button" class="btn" data-action="close">취소</button>
        <button class="btn primary" type="submit">${child ? '저장' : '등록하기'}</button>
      </div>
    </form>`;
  const form = dialog.querySelector('form');
  const preview = form.querySelector('#profile-preview');
  const status = form.querySelector('.profile-status');
  const submit = form.querySelector('[type=submit]');
  const choicesField = form.querySelector('fieldset');
  function refresh() {
    preview.hidden = type === 'none';
    preview.innerHTML = type === 'none' ? '' : profileImage(child, 'profile-preview', type);
    choicesField.disabled = submit.disabled = saving;
  }
  function message(text, error = false) {
    status.textContent = text;
    status.classList.toggle('error', error);
  }
  choicesField.addEventListener('change', event => {
    type = event.target.value;
    message('');
    refresh();
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const name = form.elements.name.value.trim();
    if (!name) {
      message('이름을 입력하세요.', true);
      form.elements.name.focus();
      return;
    }
    saving = true;
    refresh();
    message('저장 중…');
    try {
      const fields = { name, grade: form.elements.grade.value.trim() };
      if (child) {
        if (type !== initialType) fields.avatarType = type;
        await updateChild(id, fields);
      } else {
        await put('children', { id: uid(), ...fields, avatarType: type });
      }
      if (dialog.contains(form)) dialog.close();
      notify('저장했어요.');
    } catch (err) {
      console.error(err);
      message(state.mode === 'demo'
        ? '저장하지 못했어요. 브라우저 저장 공간이나 설정을 확인해 주세요.'
        : '저장하지 못했어요. Firestore 연결 상태와 설정을 확인해 주세요.', true);
    } finally {
      saving = false;
      refresh();
    }
  });
  refresh();
  dialog.showModal();
}
function taskDialog(id,type='repeat'){const t=state.tasks.find(x=>x.id===id),kind=t?.type||type;dialog.innerHTML=`<form id="task-form"><h2>${t?'학습 과제 수정':'학습 과제 추가'}</h2><label class="field"><span>과목 / 영역</span><input name="subject" maxlength="25" required value="${e(t?.subject||'')}" placeholder="예: 수학, 영어, 독서"></label><label class="field"><span>학습 내용</span><input name="title" maxlength="100" required value="${e(t?.title||'')}" placeholder="예: 연산 문제집 2쪽"></label><label class="field"><span>반복 유형</span><select name="type"><option value="repeat" ${kind==='repeat'?'selected':''}>요일별 반복</option><option value="once" ${kind==='once'?'selected':''}>특정 날짜</option></select></label><div id="repeat-fields" class="${kind==='repeat'?'':'hidden'}"><div class="field"><span>반복 요일</span><div class="choices">${DAYS.map((d,i)=>`<label class="choice"><input type="checkbox" name="days" value="${i}" ${(t?.days||[0,1,2,3,4]).includes(i)?'checked':''}><span>${d}</span></label>`).join('')}</div></div><div class="form-row"><label class="field"><span>시작일</span><input type="date" name="start" value="${e(t?.start||today())}"></label><label class="field"><span>종료일 (선택)</span><input type="date" name="end" value="${e(t?.end||'')}"></label></div></div><div id="once-fields" class="${kind==='once'?'':'hidden'}"><label class="field"><span>학습 날짜</span><input type="date" name="date" value="${e(t?.date||today())}"></label></div><div class="form-actions"><button type="button" class="btn" data-action="close">취소</button><button class="btn primary" type="submit">저장</button></div></form>`;dialog.showModal();const form=dialog.querySelector('form');form.elements.type.addEventListener('change',()=>{const r=form.elements.type.value==='repeat';dialog.querySelector('#repeat-fields').classList.toggle('hidden',!r);dialog.querySelector('#once-fields').classList.toggle('hidden',r);});form.addEventListener('submit',async ev=>{ev.preventDefault();const f=new FormData(form),type=f.get('type'),subject=String(f.get('subject')).trim(),title=String(f.get('title')).trim();if(!subject||!title){notify('과목과 학습 내용을 입력하세요.');return;}let item={id:t?.id||uid(),childId:state.childId,subject,title,type,order:t?.order||Date.now()};if(type==='repeat'){item.days=f.getAll('days').map(Number);item.start=f.get('start');item.end=f.get('end')||'';if(!item.days.length||!item.start){notify('반복 요일과 시작일을 지정하세요.');return;}if(item.end&&item.end<item.start){notify('종료일은 시작일 이후여야 합니다.');return;}}else{item.date=f.get('date');if(!item.date){notify('날짜를 지정하세요.');return;}}const b=form.querySelector('[type=submit]');b.disabled=true;try{await put('tasks',item);dialog.close();notify('학습 계획을 저장했어요.');}catch(err){console.error(err);notify('저장하지 못했어요.');}finally{b.disabled=false;}});}
async function deleteTask(id) {
  if (!confirm('이 과제를 삭제할까요? 연결된 완료 기록도 함께 삭제됩니다.')) return;
  try {
    if (state.mode === 'demo') {
      await mutateDemo(data => {
        data.tasks = data.tasks.filter(task => task.id !== id);
        for (const [key, check] of Object.entries(data.checks))
          if (check.taskId === id) delete data.checks[key];
      });
    } else {
      const records = Object.entries(state.checks).filter(([, check]) => check.taskId === id).map(([key]) => key);
      await fb.deleteDoc(cloudPath('tasks', id));
      for (let i = 0; i < records.length; i += 450) {
        const batch = fb.writeBatch(fb.db);
        records.slice(i, i + 450).forEach(key => batch.delete(cloudPath('checks', key)));
        await batch.commit();
      }
    }
    notify('과제를 삭제했어요.');
  } catch (err) {
    console.error(err);
    notify('삭제 중 오류가 발생했습니다.');
  }
}
async function deleteChild(id) {
  if (!confirm('아동을 삭제하면 학습 계획, 완료 기록, 별과 구매 내역도 함께 삭제됩니다. 계속할까요?')) return;
  try {
    if (state.mode === 'demo') {
      await mutateDemo(data => {
        data.children = data.children.filter(child => child.id !== id);
        data.tasks = data.tasks.filter(task => task.childId !== id);
        for (const [key, check] of Object.entries(data.checks))
          if (check.childId === id) delete data.checks[key];
      });
    } else {
      const tasks = state.tasks.filter(task => task.childId === id).map(task => cloudPath('tasks', task.id));
      const checks = Object.entries(state.checks).filter(([, check]) => check.childId === id)
        .map(([key]) => cloudPath('checks', key));
      const refs = [cloudPath('children', id), ...tasks, ...checks];
      for (let i = 0; i < refs.length; i += 450) {
        const batch = fb.writeBatch(fb.db);
        refs.slice(i, i + 450).forEach(ref => batch.delete(ref));
        await batch.commit();
      }
    }
    notify('아동을 삭제했어요.');
  } catch (err) {
    console.error(err);
    notify('삭제 중 오류가 발생했습니다.');
  }
}
document.addEventListener('click',async ev=>{const b=ev.target.closest('[data-action]');if(!b||b.disabled)return;const {action,id,date,n,type}=b.dataset;switch(action){case'home':if(state.mode)setView('home');break;case'admin':if(state.mode)setView('admin');break;case'child':setView('child',id);break;case'plans':setView('plans',id);break;case'demo':startDemo();break;case'google':await googleLogin();break;case'logout':await logout();break;case'date':selectDate(date);break;case'month':monthShift(Number(n));break;case'week':selectDate(shift(state.date,Number(n)));break;case'today':selectDate(today());break;case'toggle':await toggle(id,date);break;case'add-child':childDialog();break;case'edit-child':childDialog(id);break;case'dress-avatar':avatarDialog(id);break;case'decorate-room':roomDialog(id);break;case'shop':openShop(id,type);break;case'shop-category':selectShopCategory(id);break;case'return-room':state.view='child';render();window.scrollTo(0,0);break;case'shop-item':await chooseShopItem(id);break;case'delete-child':await deleteChild(id);break;case'add-task':taskDialog(null,type);break;case'edit-task':taskDialog(id);break;case'delete-task':await deleteTask(id);break;case'close':dialog.close();break;}});
let lastToday=today();
function refreshDateBoundary(){const current=today();if(current===lastToday)return;const wasToday=state.date===lastToday;lastToday=current;if(state.view==='child'&&wasToday)resetDate();if(state.view==='home'||state.view==='child')render();}
window.addEventListener('focus',refreshDateBoundary);
window.addEventListener('storage', event => {
  if (state.mode !== 'demo' || event.key !== KEY) return;
  Object.assign(state, loadDemo());
  render();
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshDateBoundary();});
setInterval(refreshDateBoundary,15000);
render();initFirebase();
})();
