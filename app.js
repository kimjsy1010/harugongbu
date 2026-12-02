(() => {
'use strict';
const firebaseConfig = window.haruFirebaseConfig || {};
const VERSION='13.4.0';
const app=document.querySelector('#app'),nav=document.querySelector('#nav'),dialog=document.querySelector('#dialog');
const miniroomWindow = document.querySelector('#miniroom-window');
const miniroomContent = miniroomWindow.querySelector('#miniroom-content');
const KEY='harugongbu-demo-v1';
const DAYS=['월','화','수','목','금','토','일'];
const PHOTO_MAX=200000;
const STARS_PER_TASK=1;
const DAILY_BONUS_STARS=5;
const WEEKLY_BONUS_STARS=20;
const pendingChecks=new Set();
const pendingPurchases=new Set();
const state={mode:null,view:'login',children:[],tasks:[],checks:{},childId:null,date:dateKey(new Date()),month:dateKey(new Date()).slice(0,7),game:null};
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
function notify(message) {
  const toast = document.querySelector(miniroomWindow.open ? '#miniroom-toast' : '#toast');
  document.querySelectorAll('.toast.show').forEach(element => element.classList.remove('show'));
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 3000);
}
function sortTasks(a,b){return (a.order||0)-(b.order||0)||a.title.localeCompare(b.title,'ko');}
function tasksFor(childId,date){return state.tasks.filter(t=>t.childId===childId&&applies(t,date)).sort(sortTasks);}
function applies(t,date){return t.type==='once'?t.date===date:date>=t.start&&(!t.end||date<=t.end)&&t.days.includes(dayIndex(date));}
function keyFor(taskId,date){return `${date}_${taskId}`;}
function isComplete(record){return !!record&&record.completed!==false;}
function done(taskId,date){return isComplete(state.checks[keyFor(taskId,date)]);}
function starTotal(child){return Number.isSafeInteger(child?.stars)?child.stars:0;}
function starBalance(child){return Math.max(0,starTotal(child));}
function count(childId,dates){let total=0,complete=0;for(const date of dates){for(const t of tasksFor(childId,date)){total++;if(done(t.id,date))complete++;}}return {total,complete,pct:total?Math.round(complete/total*100):0};}
function bar(pct){return `<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="학습 달성률"><span style="width:${pct}%"></span></div>`;}
function selectedChild(){return state.children.find(c=>c.id===state.childId);}
function resetDate(){state.date=today();state.month=state.date.slice(0,7);}
function setView(view,childId=null){closeMiniroom();state.view=view;state.childId=childId;if(view==='child')resetDate();render();window.scrollTo(0,0);}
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
function clearData(){state.children=[];state.tasks=[];state.checks={};state.childId=null;state.game=null;}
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
  if (collection === 'tasks') {
    const batch = fb.writeBatch(fb.db);
    batch.set(cloudPath('tasks', item.id), item);
    // Changes to the plan must invalidate concurrent reward transactions for this child.
    batch.update(cloudPath('children', item.childId), { planVersion: fb.increment(1) });
    return batch.commit();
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

function wasStarAwarded(check) {
  // Older rewarded checks used a boolean completed flag and kept the star on undo.
  return check?.starAwarded ?? (typeof check?.completed === 'boolean');
}

function weeklyBonusAmount(child, weekStart) {
  const award = child.weeklyBonuses?.[weekStart];
  // Boolean entries were awarded before the weekly bonus increased.
  if (award === true) return 10;
  return Number.isSafeInteger(award) ? award : 0;
}

function otherPlanChecks(tasks, task, date, includeWeek) {
  const dates = includeWeek ? week(date) : [date];
  const plan = tasks.filter(item => item.childId === task.childId);
  return dates.flatMap(day => plan
    .filter(item => (day !== date || item.id !== task.id) && applies(item, day))
    .map(item => ({ date: day, key: keyFor(item.id, day) })));
}

function earnedBonuses(checks, date, includeWeek) {
  const incomplete = checks.filter(check => !isComplete(check.record));
  return {
    daily: !incomplete.some(check => check.date === date),
    weekly: includeWeek && incomplete.length === 0
  };
}

function checkChange(child, task, date, previous, completed, earns = {}) {
  if (isComplete(previous) === completed) return null;
  const weekStart = monday(date);
  const paidDaily = child.dailyBonuses?.[date] ?? 0;
  const paidWeekly = weeklyBonusAmount(child, weekStart);
  const dailyAward = completed ? paidDaily || (earns.daily ? DAILY_BONUS_STARS : 0) : 0;
  const weeklyAward = completed ? paidWeekly || (earns.weekly ? WEEKLY_BONUS_STARS : 0) : 0;
  const dailyBonusDelta = dailyAward - paidDaily;
  const weeklyBonusDelta = weeklyAward - paidWeekly;
  const taskDelta = (Number(completed) - Number(wasStarAwarded(previous))) * STARS_PER_TASK;
  const delta = taskDelta + dailyBonusDelta + weeklyBonusDelta;
  const stars = starTotal(child) + delta;
  const fields = delta ? { stars } : {};
  for (const [field, period, award, difference] of [
    ['dailyBonuses', date, dailyAward, dailyBonusDelta],
    ['weeklyBonuses', weekStart, weeklyAward, weeklyBonusDelta]
  ]) {
    if (!difference) continue;
    fields[field] = { ...child[field] };
    if (award) fields[field][period] = award;
    else delete fields[field][period];
  }
  return {
    record: { taskId: task.id, childId: task.childId, date, completed, starAwarded: completed },
    fields, delta, taskDelta, dailyBonusDelta, weeklyBonusDelta, stars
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
      const previous = data.checks[key];
      const includeWeek = !weeklyBonusAmount(child, monday(date));
      let earns;
      if (completed && (includeWeek || !child.dailyBonuses?.[date])) {
        const checks = otherPlanChecks(data.tasks, currentTask, date, includeWeek)
          .map(check => ({ ...check, record: data.checks[check.key] }));
        earns = earnedBonuses(checks, date, includeWeek);
      }
      const change = checkChange(child, task, date, previous, completed, earns);
      if (!change) return null;
      data.checks[key] = change.record;
      Object.assign(child, change.fields);
      return change;
    });
  }
  const checksRef = fb.collection(fb.db, 'users', user.uid, 'checks');
  const tasksRef = fb.collection(fb.db, 'users', user.uid, 'tasks');
  const checkRef = fb.doc(checksRef, key);
  const childRef = cloudPath('children', task.childId);
  const taskRef = cloudPath('tasks', task.id);
  return fb.runTransaction(fb.db, async transaction => {
    const [checkDoc, childDoc, taskDoc] = await Promise.all([
      transaction.get(checkRef), transaction.get(childRef), transaction.get(taskRef)
    ]);
    const currentTask = taskDoc.data();
    if (!childDoc.exists() || currentTask?.childId !== task.childId || !applies(currentTask, date))
      throw new Error('학습 과제를 찾을 수 없습니다.');
    const child = childDoc.data();
    const previous = checkDoc.data();
    if (isComplete(previous) === completed) return null;
    const includeWeek = !weeklyBonusAmount(child, monday(date));
    let earns;
    if (completed && (includeWeek || !child.dailyBonuses?.[date])) {
      const plans = await fb.getDocsFromServer(fb.query(tasksRef, fb.where('childId', '==', task.childId)));
      const tasks = plans.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      const checks = await Promise.all(otherPlanChecks(tasks, currentTask, date, includeWeek).map(async check => {
        const doc = await transaction.get(fb.doc(checksRef, check.key));
        return { ...check, record: doc.data() };
      }));
      earns = earnedBonuses(checks, date, includeWeek);
    }
    const change = checkChange(child, task, date, previous, completed, earns);
    transaction.set(checkRef, change.record);
    if (change.delta) transaction.update(childRef, change.fields);
    return change;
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
  let change;
  try {
    change = await saveTaskCheck(task, date, completed);
  } catch (err) {
    notify('저장하지 못했어요. 다시 눌러 주세요.');
    console.error(err);
  } finally {
    pendingChecks.delete(key);
    render();
  }
  if (change?.delta && state.view === 'child' && state.childId === task.childId)
    showStarChange(taskId, date, change);
}

function taskStarBadge(delta) {
  return `<span class="task-star${delta < 0 ? ' task-star-deduction' : ''}" aria-hidden="true">${delta > 0 ? '+' : '−'}${Math.abs(delta)} ★</span>`;
}

function showStarChange(taskId, date, { delta, taskDelta, dailyBonusDelta, weeklyBonusDelta, stars }) {
  const row = Array.from(app.querySelectorAll('.daily-task[data-action="toggle"]'))
    .find(button => button.dataset.id === taskId && button.dataset.date === date);
  if (row && taskDelta) {
    if (taskDelta < 0) row.querySelector('.task-star')?.remove();
    if (!row.querySelector('.task-star')) row.insertAdjacentHTML('beforeend', taskStarBadge(taskDelta));
    const badge = row.querySelector('.task-star');
    badge.classList.add('star-change-pop');
    if (taskDelta < 0) setTimeout(() => badge.remove(), 2200);
  }
  app.querySelector('.room-actions .star-balance')?.classList.add('star-change-pop');
  const bonuses = [
    dailyBonusDelta && `하루 보너스 별 ${Math.abs(dailyBonusDelta)}개`,
    weeklyBonusDelta && `주간 보너스 별 ${Math.abs(weeklyBonusDelta)}개`
  ].filter(Boolean).join(' · ');
  if (bonuses) {
    notify(delta > 0 ? `계획 달성! ${bonuses}를 받았어요. ★` : `완료를 취소해 ${bonuses}가 줄었어요.`);
    return;
  }
  if (delta > 0) notify(stars <= 0 ? '받은 별로 먼저 사용한 별을 채웠어요.' : `별 ${delta}개를 받았어요! ★`);
  else notify(stars < 0 ? '사용한 별은 다음에 모을 때 차감돼요.' : `완료를 취소해 별 ${Math.abs(delta)}개가 줄었어요.`);
}
function render() {
  nav.innerHTML = state.mode ? `<span class="mode">${state.mode === 'demo' ? '데모 모드' : 'Google 연결'}</span>
    <button data-action="home">홈</button><button data-action="admin">부모 관리</button><button data-action="logout">로그아웃</button>` : '';
  const child = selectedChild();
  if (state.view !== 'child' || !child) closeMiniroom();
  if (state.view === 'login') return renderLogin();
  if (state.view === 'loading') {
    app.innerHTML = '<div class="loading">학습 정보를 불러오는 중...</div>';
    return;
  }
  if (state.view === 'home') return renderHome();
  if (state.view === 'admin') return renderAdmin();
  if (!child) {
    state.view = 'home';
    return renderHome();
  }
  if (state.view === 'plans') return renderPlans();
  if (state.view === 'child') {
    renderChild();
    if (miniroomWindow.open) renderGameView();
  }
}
function renderLogin(){app.innerHTML=`<div class="login"><section class="login-card"><span class="brand-mark">✓</span><h1>하루공부</h1><p>오늘 할 공부를 한눈에 보고<br>하나씩 체크하며 성장해요.</p><button class="btn" data-action="google" ${!configured||!authReady||!fb?'disabled':''}><span class="google">G</span>Google로 시작하기</button><button class="btn primary" data-action="demo">데모로 체험하기</button><p class="fine">${configured?'데모 데이터는 이 브라우저에만 저장됩니다.':'Firebase 설정 전에는 데모로 체험할 수 있어요.<br>데모 데이터는 이 브라우저에만 저장됩니다.'}</p></section></div>`;}
function renderHome(){const date=today();app.innerHTML=`<div class="wrap"><div class="intro"><small>${parse(date).getFullYear()}년 ${dateLabel(date)}</small><h1>누구의 공부를 시작할까요?</h1><p>나의 공부방을 선택하고 오늘 할 일을 확인해요.</p></div><div class="children">${state.children.map(c=>{let n=count(c.id,[date]);return `<button class="child-card" data-action="child" data-id="${e(c.id)}">${profileImage(c, 'portrait')}<div class="card-profile"><h2>${e(c.name)}</h2>${starBadge(c)}</div><p class="muted">${e(c.grade||'나의 공부방')}</p><div class="row"><strong>오늘의 공부</strong><strong>${n.complete}/${n.total}</strong></div>${bar(n.pct)}<div class="card-bottom"><span>${n.total?n.pct+'% 달성':'오늘 계획 없음'}</span><span>공부방 열기 →</span></div></button>`;}).join('')||'<div class="empty">아직 등록된 아동이 없어요.<br><button class="btn primary" data-action="admin">아동 등록하기</button></div>'}</div></div>`;}
function renderCalendar(c){const [y,m]=state.month.split('-').map(Number),first=`${state.month}-01`,start=monday(first),last=new Date(y,m,0,12).getDate(),end=shift(first,last-1);const days=[];let cursor=start;while(cursor<=end||dayIndex(cursor)!==0){days.push(cursor);cursor=shift(cursor,1);}return `<section class="panel"><div class="panel-head"><h2>월간 달력</h2><div class="month-nav"><button class="arrow" data-action="month" data-n="-1" aria-label="이전 달">‹</button><strong>${y}년 ${m}월</strong><button class="arrow" data-action="month" data-n="1" aria-label="다음 달">›</button></div></div><div class="calendar">${DAYS.map(d=>`<div class="weekday">${d}</div>`).join('')}${days.map(d=>{let n=count(c.id,[d]);const cls=[d.slice(0,7)!==state.month?'other':'',d===state.date?'selected':'',d===today()?'today':'',n.total? n.complete===n.total?'complete':n.complete?'partial':d<=today()?'pending':'':''].join(' ');return `<button class="day ${cls}" data-action="date" data-date="${d}" aria-pressed="${d===state.date}" aria-label="${dateLabel(d)}, ${n.complete}/${n.total} 완료"><span class="day-number">${parse(d).getDate()}</span><span class="day-status">${n.total?`${n.complete}/${n.total}`:'&nbsp;'}</span></button>`;}).join('')}</div><div class="legend"><span><i class="dot green"></i>모두 완료</span><span><i class="dot amber"></i>일부 완료</span><span><i class="dot gray"></i>미완료</span><button class="btn tiny ghost" data-action="today" style="margin-left:auto">오늘</button></div></section>`;}
function renderDaily(child) {
  const date = state.date;
  const isToday = date === today();
  const future = date > today();
  const daily = count(child.id, [date]);
  const dailyBonus = child.dailyBonuses?.[date];
  const bonusNote = dailyBonus ? `하루 보너스 별 <strong>${dailyBonus}개</strong>를 받았어요! ★` :
    `하루 계획을 모두 달성하면 <strong>보너스 별 ${DAILY_BONUS_STARS}개</strong>를 더 받을 수 있어요.`;
  const heading = isToday ? '오늘의 공부' : future ? '학습 계획' : '학습 기록';
  const description = isToday ? '공부를 마친 뒤 하나씩 눌러 체크해요.' :
    future ? '아직 공부할 날짜가 아니에요. 계획만 볼 수 있어요.' : '지난 날짜의 기록이에요. 오늘의 공부만 체크할 수 있어요.';
  const rows = tasksFor(child.id, date).map(task => {
    const key = keyFor(task.id, date);
    const check = state.checks[key];
    const checked = isComplete(check);
    const status = checked ? '완료' : future ? '예정' : '미완료';
    const css = `daily-task${checked ? ' complete' : ''}`;
    const content = `
      <span class="check${checked ? ' done' : ''}" aria-hidden="true">${isToday || checked ? '✓' : status}</span>
      <span class="daily-task-copy"><span class="subject">${e(task.subject)}</span>
        <span class="daily-title">${e(task.title)}</span>
        ${isToday ? '' : `<span class="subject">${status}</span>`}
      </span>`;
    if (!isToday) return `<div class="${css}">${content}</div>`;
    const reward = checked && wasStarAwarded(check) ? taskStarBadge(STARS_PER_TASK) : '';
    return `<button type="button" class="${css}" data-action="toggle" data-id="${e(task.id)}"
      data-date="${date}" aria-pressed="${checked}" ${pendingChecks.has(key) ? 'disabled' : ''}>${content}${reward}</button>`;
  }).join('');
  return `<section class="panel daily-panel${isToday ? '' : ' daily-history'}">
    <div class="panel-head">
      <div><small>${dateLabel(date)}</small><h2>${heading}</h2><p>${description}</p></div>
      <div class="actions"><span class="badge-count">${daily.complete}/${daily.total} 완료</span>
        ${isToday ? '' : '<button class="btn tiny ghost" data-action="today">오늘로 돌아가기</button>'}
      </div>
    </div>
    ${rows ? `<div class="daily-list">${rows}</div>${bar(daily.pct)}` : '<div class="empty">이날은 계획된 공부가 없어요.</div>'}
    ${dailyBonus || (isToday && daily.total > 0) ? `<p class="summary-note">${bonusNote}</p>` : ''}
  </section>`;
}
function weekStatus(t,d){
 if(!applies(t,d))return '<span class="no-plan" aria-label="계획 없음">–</span>';
 if(done(t.id,d))return '<span class="week-status complete" aria-label="완료" title="완료">✓</span>';
 return d>today()?'<span class="week-status planned" aria-label="예정">예정</span>':'<span class="week-status pending" aria-label="미완료">미완료</span>';
}
function renderChild(){
 const c=selectedChild(),dates=week(state.date),n=count(c.id,dates),rows=state.tasks.filter(t=>t.childId===c.id&&dates.some(d=>applies(t,d))).sort(sortTasks);
 const weeklyBonus = weeklyBonusAmount(c, dates[0]);
 const weeklyBonusNote = weeklyBonus
   ? `주간 보너스 별 <strong>${weeklyBonus}개</strong>를 받았어요! ★`
   : `주간 계획을 모두 달성하면 <strong>보너스 별 ${WEEKLY_BONUS_STARS}개</strong>를 더 받을 수 있어요.`;
 app.innerHTML=`<div class="wrap"><button class="back" data-action="home">← 홈으로</button><div class="child-heading room-heading">${profileImage(c, 'avatar')}<div class="room-title"><h1 tabindex="-1">${e(c.name)}의 공부방</h1><p>${e(c.grade||'나의 학습 계획')} · 오늘 할 공부를 하나씩 체크해요.</p></div><div class="room-actions">${starBadge(c)}</div></div><div class="study-room-top">${renderDaily(c)}${renderRoomPanel(c)}</div><div class="top-grid">${renderCalendar(c)}<section class="panel week-metrics"><div><div class="panel-head"><h2>주간 학습 현황</h2></div><small>${shortDate(dates[0])} ~ ${shortDate(dates[6])} · 월~일</small><div class="big-stat">${n.total?n.pct+'%':'–'}</div><strong>주간 계획 달성률</strong>${bar(n.pct)}<p class="summary-note">${n.total?(n.complete===n.total?'모든 공부를 완료했어요!':`선택한 주의 전체 계획 ${n.total}개 중 ${n.complete}개 완료했어요.`):'선택한 주에는 등록된 공부가 없어요.'}</p><p class="summary-note">${weeklyBonusNote}</p></div><div class="stats"><div class="stat"><strong>${n.complete}</strong><small>완료</small></div><div class="stat"><strong>${n.total}</strong><small>전체 계획</small></div><div class="stat"><strong>${n.total-n.complete}</strong><small>남은 계획</small></div></div></section></div><section class="panel week-panel"><div class="panel-head"><div><h2>주간 학습 대시보드</h2><p>한 주의 공부 기록을 확인해요. 완료 체크는 오늘의 공부에서만 할 수 있어요.</p></div><div class="week-nav"><button class="arrow" data-action="week" data-n="-7" aria-label="이전 주">‹</button><strong>${shortDate(dates[0])} ~ ${shortDate(dates[6])}</strong><button class="arrow" data-action="week" data-n="7" aria-label="다음 주">›</button></div></div>${rows.length?`<div class="table-scroll"><table class="week-table"><thead><tr><th>학습 과제</th>${dates.map((d,i)=>`<th class="${d===state.date?'selected-col':''}"><button class="day-header" data-action="date" data-date="${d}">${DAYS[i]}<small>${shortDate(d)}</small></button></th>`).join('')}</tr></thead><tbody>${rows.map(t=>`<tr><td><span class="subject">${e(t.subject)}</span><span class="task-name">${e(t.title)}</span></td>${dates.map(d=>`<td class="${d===state.date?'selected-col':''}">${weekStatus(t,d)}</td>`).join('')}</tr>`).join('')}<tr class="foot-row"><td>일일 달성 현황</td>${dates.map(d=>{let x=count(c.id,[d]);return `<td class="${d===state.date?'selected-col':''}">${x.total?`${x.complete}/${x.total}`:'–'}</td>`;}).join('')}</tr></tbody></table></div><div class="legend"><span>✓ 완료</span><span>미완료: 공부하지 않은 계획</span><span>예정: 미래 계획</span><span>– 계획 없음</span></div>`:'<div class="empty">이 주의 학습 계획이 없어요.</div>'}</section></div>`;
}
function renderAdmin(){app.innerHTML=`<div class="wrap"><button class="back" data-action="home">← 홈으로</button><div class="intro"><h1>부모 관리자</h1><p>아이를 등록하고, 반복하거나 특정 날짜에 할 공부를 설정해요.</p></div><section class="panel"><div class="panel-head"><h2>등록된 아동</h2><button class="btn primary" data-action="add-child">+ 아동 추가</button></div>${state.children.map(c=>`<div class="admin-card"><div class="admin-child">${profileImage(c, 'avatar')}<div><h3>${e(c.name)}</h3><small>${e(c.grade||'학년 미설정')}</small></div></div><div class="actions"><button class="btn tiny ghost" data-action="plans" data-id="${e(c.id)}">학습 계획 관리</button><button class="btn tiny" data-action="edit-child" data-id="${e(c.id)}">정보 수정</button><button class="btn tiny danger" data-action="delete-child" data-id="${e(c.id)}">삭제</button></div></div>`).join('')||'<div class="empty">등록된 아동이 없습니다.</div>'}</section></div>`;}
function renderPlans(){let c=selectedChild(),repeat=state.tasks.filter(t=>t.childId===c.id&&t.type==='repeat').sort(sortTasks),once=state.tasks.filter(t=>t.childId===c.id&&t.type==='once').sort((a,b)=>a.date.localeCompare(b.date));app.innerHTML=`<div class="wrap"><button class="back" data-action="admin">← 부모 관리자</button><div class="child-heading">${profileImage(c, 'avatar')}<div><h1>${e(c.name)}의 학습 계획</h1><p>반복 과제와 일회성 과제를 관리해요.</p></div></div><div class="notice">과제를 수정하면 과거 달력에도 변경된 계획이 반영될 수 있습니다. 완료 기록은 과제 ID에 연결되어 저장됩니다.</div><section class="panel"><div class="panel-head"><h2>요일별 반복 과제</h2><button class="btn primary" data-action="add-task" data-type="repeat">+ 과제 추가</button></div>${repeat.length?`<div class="table-scroll"><table class="plan-table"><thead><tr><th>학습 과제</th>${DAYS.map(d=>`<th>${d}</th>`).join('')}<th>관리</th></tr></thead><tbody>${repeat.map(t=>`<tr><td><span class="subject">${e(t.subject)}</span><strong>${e(t.title)}</strong><div><small>${e(t.start)} ~ ${e(t.end||'계속')}</small></div></td>${DAYS.map((_,i)=>`<td>${t.days.includes(i)?'<span class="plan-mark">●</span>':'–'}</td>`).join('')}<td><div class="actions"><button class="btn tiny" data-action="edit-task" data-id="${e(t.id)}">수정</button><button class="btn tiny danger" data-action="delete-task" data-id="${e(t.id)}">삭제</button></div></td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">반복 과제가 없습니다.</div>'}</section><section class="panel"><div class="panel-head"><h2>특정 날짜 과제</h2><button class="btn primary" data-action="add-task" data-type="once">+ 과제 추가</button></div>${once.map(t=>`<div class="one-time"><div><small>${e(t.date)} · ${e(t.subject)}</small><h3>${e(t.title)}</h3></div><div class="actions"><button class="btn tiny" data-action="edit-task" data-id="${e(t.id)}">수정</button><button class="btn tiny danger" data-action="delete-task" data-id="${e(t.id)}">삭제</button></div></div>`).join('')||'<div class="empty">특정 날짜에 등록한 과제가 없습니다.</div>'}</section></div>`;}
function validPhoto(value){return typeof value==='string'&&value.length<=PHOTO_MAX&&/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(value);}
const avatarRoot = 'assets/avatar/';
const avatarParts = {
  hair: {
    label: '머리', field: 'avatarHair', items: [
      { id: 'brown-bob', label: '갈색 단발', image: 'hair/머리_갈색단발_앞.png', backImage: 'hair/머리_갈색단발_뒤.png', group: 'girl', price: 0 },
      { id: 'pigtails', label: '양갈래', image: 'hair/머리_양갈래.png', group: 'girl', price: 30 },
      { id: 'bun', label: '올림머리', image: 'hair/머리_올림머리.png', group: 'girl', price: 30 },
      { id: 'long-straight', label: '긴 생머리', image: 'hair/머리_긴생머리_앞.png', backImage: 'hair/머리_긴생머리_뒤.png', group: 'girl', price: 35 },
      { id: 'side-ponytail', label: '옆 포니테일', image: 'hair/머리_옆포니테일_앞.png', backImage: 'hair/머리_옆포니테일_뒤.png', group: 'girl', price: 35 },
      { id: 'braided-pigtails', label: '땋은 양갈래', image: 'hair/머리_땋은양갈래_앞.png', backImage: 'hair/머리_땋은양갈래_뒤.png', group: 'girl', price: 35 },
      { id: 'brown-short', label: '갈색 짧은 머리', image: 'hair/머리_갈색짧은머리.png', group: 'boy', price: 0 },
      { id: 'sport', label: '스포츠 머리', image: 'hair/머리_스포츠.png?v=6', group: 'boy', price: 30 },
      { id: 'curly', label: '갈색 곱슬머리', image: 'hair/머리_갈색곱슬머리.png', group: 'boy', price: 30 },
      { id: 'black-middle-part', label: '검은 가르마', image: 'hair/머리_검은가르마.png', group: 'boy', price: 35 },
      { id: 'chestnut-quiff', label: '밤색 올린 머리', image: 'hair/머리_밤색올린머리.png?v=6', group: 'boy', price: 35 },
      { id: 'light-brown-fringe', label: '연갈색 내린 머리', image: 'hair/머리_연갈색내린머리.png', group: 'boy', price: 35 }
    ]
  },
  face: {
    label: '얼굴', field: 'avatarFace', items: [
      { id: 'smile', label: '기본 미소', image: 'face/얼굴_기본미소.png' },
      { id: 'wink', label: '윙크', image: 'face/얼굴_윙크.png' },
      { id: 'big-laugh', label: '활짝 웃음', image: 'face/얼굴_활짝웃음.png', price: 35 },
      { id: 'surprised', label: '깜짝 놀람', image: 'face/얼굴_깜짝놀람.png', price: 35 },
      { id: 'pout', label: '뾰로통', image: 'face/얼굴_뾰로통.png', price: 35 },
      { id: 'sleepy', label: '졸린 표정', image: 'face/얼굴_졸린표정.png', price: 35 },
      { id: 'round-button-smile', label: '부드럽고 밝은 인상', image: 'face/얼굴_동그란눈미소.png?v=2', price: 35 },
      { id: 'calm-almond', label: '또렷하고 단정한 인상', image: 'face/얼굴_차분한아몬드눈.png?v=2', price: 35 },
      { id: 'shy-downturned', label: '수줍은 미소', image: 'face/얼굴_수줍은처진눈.png?v=2', price: 35 },
      { id: 'mischievous-upturned', label: '장난기 있는 미소', image: 'face/얼굴_장난기올라간눈.png?v=2', price: 35 },
      { id: 'curious-folded-lids', label: '호기심 어린 눈매', image: 'face/얼굴_쌍꺼풀호기심.png?v=2', price: 35 },
      { id: 'freckled-grin', label: '반달 눈웃음', image: 'face/얼굴_주근깨활짝웃음.png?v=2', price: 35 }
    ]
  },
  top: {
    label: '상의', field: 'avatarTop', items: [
      { id: 'pink', label: '분홍 반팔', image: 'tops/상의_분홍반팔티셔츠.png', group: 'girl' },
      { id: 'blue', label: '하늘색 반팔', image: 'tops/상의_하늘색반팔티셔츠.png', group: 'boy' },
      { id: 'ribbon-blouse', label: '리본 블라우스', image: 'tops/상의_리본블라우스.png', group: 'girl', price: 35 },
      { id: 'coral-cardigan', label: '코랄 반팔 가디건', image: 'tops/상의_코랄반팔가디건.png', group: 'girl', price: 35 },
      { id: 'teal-polo', label: '청록 폴로 셔츠', image: 'tops/상의_청록폴로셔츠.png', group: 'boy', price: 35 },
      { id: 'mustard-varsity', label: '머스터드 야구 재킷', image: 'tops/상의_머스터드야구재킷.png', group: 'boy', price: 35 },
      { id: 'mint', label: '민트색 반팔', image: 'tops/상의_하늘색반팔티셔츠.png', group: 'shared', price: 30 },
      { id: 'lavender', label: '연보라색 반팔', image: 'tops/상의_하늘색반팔티셔츠.png', group: 'shared', price: 35 },
      { id: 'olive-safari-shirt', label: '올리브 사파리 셔츠', image: 'tops/상의_올리브사파리셔츠.png', group: 'boy', price: 30 },
      { id: 'navy-zip-hoodie', label: '남색 후드 집업', image: 'tops/상의_남색후드집업.png', group: 'boy', price: 40 },
      { id: 'burgundy-rugby-shirt', label: '버건디 럭비 셔츠', image: 'tops/상의_버건디럭비셔츠.png', group: 'boy', price: 35 },
      { id: 'denim-layered-vest', label: '데님 레이어드 조끼', image: 'tops/상의_데님레이어드조끼.png', group: 'boy', price: 35 },
      { id: 'lilac-ruffle-blouse', label: '라일락 프릴 블라우스', image: 'tops/상의_라일락프릴블라우스.png', group: 'girl', price: 35 },
      { id: 'berry-knit-vest', label: '베리색 니트 조끼', image: 'tops/상의_베리색니트조끼.png', group: 'girl', price: 35 },
      { id: 'cream-daisy-sweatshirt', label: '데이지 맨투맨', image: 'tops/상의_데이지맨투맨.png', group: 'girl', price: 30 },
      { id: 'peach-sailor-blouse', label: '살구색 세일러 블라우스', image: 'tops/상의_살구색세일러블라우스.png', group: 'girl', price: 40 },
      { id: 'ocean-striped-tee', label: '바다 줄무늬 반팔', image: 'tops/상의_바다줄무늬반팔.png', group: 'shared', price: 30 },
      { id: 'forest-pullover', label: '숲빛 후드티', image: 'tops/상의_숲빛후드티.png', group: 'shared', price: 35 },
      { id: 'periwinkle-windbreaker', label: '보랏빛 바람막이', image: 'tops/상의_보랏빛바람막이.png', group: 'shared', price: 40 },
      { id: 'honey-plaid-shirt', label: '꿀빛 체크 셔츠', image: 'tops/상의_꿀빛체크셔츠.png', group: 'shared', price: 35 }
    ]
  },
  bottom: {
    label: '하의', field: 'avatarBottom', items: [
      { id: 'cream-shorts', label: '크림색 반바지', image: 'bottoms/하의_크림색반바지.png', group: 'shared' },
      { id: 'navy-pleated-skirt', label: '남색 주름치마', image: 'bottoms/하의_남색주름치마.png', group: 'girl', price: 35 },
      { id: 'lavender-denim-shorts', label: '연보라 데님 반바지', image: 'bottoms/하의_연보라데님반바지.png', group: 'girl', price: 35 },
      { id: 'khaki-cargo-shorts', label: '카키 카고 반바지', image: 'bottoms/하의_카키카고반바지.png', group: 'boy', price: 35 },
      { id: 'navy-joggers', label: '남색 조거 팬츠', image: 'bottoms/하의_남색조거팬츠.png', group: 'boy', price: 35 },
      { id: 'rose-button-skirt', label: '말린장미 단추 치마', image: 'bottoms/하의_말린장미단추치마.png', group: 'girl', price: 35 },
      { id: 'sage-wrap-skort', label: '세이지 랩 치마바지', image: 'bottoms/하의_세이지랩치마바지.png', group: 'girl', price: 40 },
      { id: 'butter-embroidered-shorts', label: '버터색 꽃자수 반바지', image: 'bottoms/하의_버터색꽃자수반바지.png', group: 'girl', price: 30 },
      { id: 'sky-bow-culottes', label: '하늘색 리본 큐롯', image: 'bottoms/하의_하늘색리본큐롯.png', group: 'girl', price: 35 },
      { id: 'indigo-rollup-shorts', label: '진청 롤업 반바지', image: 'bottoms/하의_진청롤업반바지.png', group: 'boy', price: 30 },
      { id: 'forest-check-crops', label: '숲빛 체크 7부 바지', image: 'bottoms/하의_숲빛체크7부바지.png', group: 'boy', price: 35 },
      { id: 'charcoal-pleated-slacks', label: '먹색 핀턱 슬랙스', image: 'bottoms/하의_먹색핀턱슬랙스.png', group: 'boy', price: 40 },
      { id: 'brick-track-pants', label: '벽돌색 트랙 팬츠', image: 'bottoms/하의_벽돌색트랙팬츠.png', group: 'boy', price: 35 }
    ]
  },
  shoes: {
    label: '신발', field: 'avatarShoes', items: [
      { id: 'pink-sneakers', label: '흰 양말과 분홍 운동화', image: 'shoes/신발_흰양말_분홍운동화.png', group: 'girl' },
      { id: 'blue-sneakers', label: '흰 양말과 파란 운동화', image: 'shoes/신발_흰양말_파란운동화.png', group: 'boy', price: 0 },
      { id: 'cherry-mary-janes', label: '체리색 메리제인', image: 'shoes/신발_흰양말_체리메리제인.png', group: 'girl', price: 35 },
      { id: 'lilac-velcro', label: '라일락 벨크로 운동화', image: 'shoes/신발_흰양말_라일락벨크로운동화.png', group: 'girl', price: 35 },
      { id: 'green-high-tops', label: '초록 하이탑', image: 'shoes/신발_흰양말_초록하이탑.png', group: 'boy', price: 35 },
      { id: 'brown-boots', label: '갈색 워커', image: 'shoes/신발_흰양말_갈색워커.png', group: 'boy', price: 35 },
      { id: 'cream-bow-flats', label: '크림 리본 플랫', image: 'shoes/신발_크림리본플랫.png', group: 'girl', price: 30 },
      { id: 'cloud-rain-boots', label: '하늘색 구름 장화', image: 'shoes/신발_하늘색구름장화.png', group: 'girl', price: 40 },
      { id: 'apricot-check-slip-ons', label: '살구색 체크 슬립온', image: 'shoes/신발_살구색체크슬립온.png', group: 'girl', price: 35 },
      { id: 'plum-winter-boots', label: '자두색 겨울 부츠', image: 'shoes/신발_자두색겨울부츠.png', group: 'girl', price: 35 },
      { id: 'navy-indoor-shoes', label: '남색 스트랩 실내화', image: 'shoes/신발_남색스트랩실내화.png', group: 'boy', price: 30 },
      { id: 'camel-moccasins', label: '카멜 모카신', image: 'shoes/신발_카멜모카신.png', group: 'boy', price: 35 },
      { id: 'silver-retro-runners', label: '은회색 러닝화', image: 'shoes/신발_은회색러닝화.png', group: 'boy', price: 35 },
      { id: 'burgundy-hiking-shoes', label: '버건디 트레킹화', image: 'shoes/신발_버건디트레킹화.png', group: 'boy', price: 40 }
    ]
  }
};
const layeredProfileTypes = ['girl', 'boy'];
const boyAvatarDefaults = {
  hair: 'brown-short', face: 'smile', top: 'blue', bottom: 'cream-shorts', shoes: 'blue-sneakers'
};
const shopItems = Object.entries(avatarParts).flatMap(([part, { items }]) =>
  items.filter(item => item.price > 0).map(item => ({ ...item, part })));
const roomRoot = 'assets/miniroom/';
const MINIROOM_ITEM_PRICE = 100;
const shopCatalog = {
  avatar: { label: '아바타', items: shopItems },
  background: {
    label: '배경', field: 'roomBackground', items: [
      { id: 'sunny-mint-room', label: '햇살 드는 민트방', image: '배경_햇살드는민트방.webp', price: MINIROOM_ITEM_PRICE },
      { id: 'peach-morning-room', label: '복숭아빛 아침방', image: '배경_복숭아빛아침방.webp', price: MINIROOM_ITEM_PRICE },
      { id: 'starlit-attic', label: '별밤 다락방', image: '배경_별밤다락방.webp', price: MINIROOM_ITEM_PRICE },
      { id: 'rainy-window-room', label: '빗소리 창가방', image: '배경_빗소리창가방.webp', price: MINIROOM_ITEM_PRICE },
      { id: 'snowy-winter-room', label: '눈 내리는 겨울방', image: '배경_눈내리는겨울방.webp', price: MINIROOM_ITEM_PRICE },
      { id: 'ocean-view-room', label: '바다 전망방', image: '배경_바다전망방.webp', price: MINIROOM_ITEM_PRICE },
      { id: 'cherry-blossom-room', label: '벚꽃 마루방', image: '배경_벚꽃마루방.webp', price: MINIROOM_ITEM_PRICE },
      { id: 'autumn-forest-room', label: '단풍 드는 숲방', image: '배경_단풍드는숲방.webp', price: MINIROOM_ITEM_PRICE },
      { id: 'lemon-check-room', label: '레몬 체크방', image: '배경_레몬체크방.webp', price: MINIROOM_ITEM_PRICE },
      { id: 'greenhouse-room', label: '초록 온실방', image: '배경_초록온실방.webp', price: MINIROOM_ITEM_PRICE }
    ]
  },
  pet: {
    label: '펫', field: 'roomPet', items: [
      { id: 'ginger-kitten', label: '치즈 고양이', image: '펫_치즈고양이.png', price: MINIROOM_ITEM_PRICE },
      { id: 'calico-kitten', label: '삼색 고양이', image: '펫_삼색고양이.png', price: MINIROOM_ITEM_PRICE },
      { id: 'tuxedo-kitten', label: '턱시도 고양이', image: '펫_턱시도고양이.png', price: MINIROOM_ITEM_PRICE }
    ]
  }
};
const roomCategories = { background: shopCatalog.background, pet: shopCatalog.pet };

function inventoryField(category) {
  return category === 'avatar' ? 'avatarItems' : 'roomItems';
}

function inventoryKey(category, id) {
  return category === 'avatar' ? id : `${category}/${id}`;
}

function ownsItem(child, item, category = 'avatar') {
  return !item.price || child?.[inventoryField(category)]?.[inventoryKey(category, item.id)] === true;
}

function avatarItem(child, part, type = profileType(child)) {
  const { field, items } = avatarParts[part];
  const equipped = items.find(item => item.id === child?.[field] && ownsItem(child, item));
  const defaultId = type === 'boy' ? boyAvatarDefaults[part] : undefined;
  return equipped ?? items.find(item => item.id === defaultId) ?? items[0];
}

function layeredAvatar(child, type) {
  const hair = avatarItem(child, 'hair', type);
  const face = avatarItem(child, 'face', type);
  const top = avatarItem(child, 'top', type);
  const bottom = avatarItem(child, 'bottom', type);
  const shoes = avatarItem(child, 'shoes', type);
  const layers = [
    ['hair-back', hair.backImage, hair.id],
    ['body', 'base/아바타기본_공용.png'],
    ['bottom', bottom.image, bottom.id],
    ['top', top.image, top.id],
    ['face', face.image, face.id],
    ['hair-front', hair.image, hair.id],
    ['shoes', shoes.image, shoes.id]
  ];
  return `<span class="avatar-layers">${layers.filter(([, image]) => image).map(([part, image, item]) =>
    `<img src="${e(avatarRoot + image)}" data-avatar-layer="${part}"${item ? ` data-avatar-item="${e(item)}"` : ''} alt="" draggable="false">`).join('')}</span>`;
}

function profileType(child) {
  if (['girl', 'boy', 'none'].includes(child?.avatarType)) return child.avatarType;
  if (validPhoto(child?.photo)) return 'photo';
  if (state.mode === 'demo' && child?.id === 'demo-first') return 'girl';
  if (state.mode === 'demo' && child?.id === 'demo-second') return 'boy';
  return 'none';
}

function profileContent(child, type) {
  if (layeredProfileTypes.includes(type)) return layeredAvatar(child, type);
  if (type === 'photo') return `<img src="${e(child.photo)}" alt="" draggable="false">`;
  return '';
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
  const pet = roomItem(child, 'pet', draft?.roomPet);
  return { roomBackground: background?.id ?? 'default', roomPet: pet?.id ?? null };
}

function roomLayoutChanges(child, draft) {
  const current = roomLayout(child);
  const next = roomLayout(child, { ...current, ...draft });
  return Object.fromEntries(Object.entries(next).filter(([field, id]) => id !== current[field]));
}

function roomScene(child, type = profileType(child), draft = child) {
  const layout = roomLayout(child, draft);
  const background = roomItem(child, 'background', layout.roomBackground);
  const pet = roomItem(child, 'pet', layout.roomPet);
  return `<span class="portrait miniroom" data-room-background="${e(layout.roomBackground)}" aria-hidden="true">
    ${background ? `<img class="room-backdrop" src="${e(roomRoot + 'background/' + background.image)}" alt="" draggable="false">` : ''}
    ${pet ? `<span class="room-pet" data-room-pet="${e(pet.id)}">
      <img src="${e(roomRoot + 'pet/' + pet.image)}" alt="" draggable="false">
    </span>` : ''}
    <span class="room-character${type === 'photo' ? ' room-photo' : ''}">${profileContent(child, type)}</span>
  </span>`;
}

function renderRoomPanel(child) {
  return `<section class="panel study-miniroom">
    <div class="panel-head">
      <h2>미니룸</h2>
      <button type="button" class="miniroom-enter" data-action="enter-miniroom" aria-haspopup="dialog">
        <span aria-hidden="true">↗</span> 들어가기
      </button>
    </div>
    ${roomScene(child)}
  </section>`;
}

const gamePages = {
  wardrobe: { title: '아바타 꾸미기', icon: '👕', categories: avatarParts, initialCategory: 'hair', render: renderWardrobe },
  'room-edit': { title: '미니룸 꾸미기', icon: '⌂', categories: roomCategories, initialCategory: 'background', render: renderRoomEditor },
  'avatar-shop': { title: '별빛 아바타 상점', icon: '✦', categories: avatarParts, initialCategory: 'hair', render: renderShop, shop: true },
  'room-shop': { title: '별빛 미니룸 상점', icon: '✦', categories: roomCategories, initialCategory: 'background', render: renderShop, shop: true }
};

const defaultBackground = { id: 'default', label: '기본 방' };

function starBadge(child) {
  const balance = starBalance(child);
  return `<span class="star-balance" data-stars="${balance}">
    <span class="star-balance-icon" aria-hidden="true">★</span>
    <span>별 <strong>${balance.toLocaleString('ko-KR')}</strong>개</span>
  </span>`;
}

function renderMiniroom(child) {
  const menu = (label, pageIds) => `<section class="miniroom-menu-row">
    <h2>${label}</h2>
    ${pageIds.map(view => {
      const { title, icon } = gamePages[view];
      return `<button type="button" class="miniroom-menu-button" data-action="open-game" data-type="${view}">
        <span aria-hidden="true">${icon}</span>${title}</button>`;
    }).join('')}
  </section>`;
  return `<div class="miniroom-feature">
    <div class="miniroom-scene" role="img" aria-label="${e(child.name)}의 아바타와 미니룸">${roomScene(child)}</div>
    <div class="miniroom-menu">
      ${menu('꾸미기', ['wardrobe', 'room-edit'])}
      ${menu('상점', ['avatar-shop', 'room-shop'])}
    </div>
  </div>`;
}

function openMiniroom() {
  if (state.view !== 'child' || !selectedChild() || miniroomWindow.open) return;
  returnToMiniroom();
}

function closeMiniroom() {
  state.game = null;
  if (miniroomWindow.open) miniroomWindow.close();
}

function returnToMiniroom() {
  state.game = { view: 'miniroom' };
  showGameWindowPage();
}

function openGame(view) {
  if (!miniroomWindow.open || !Object.hasOwn(gamePages, view)) return;
  state.game = {
    view,
    category: gamePages[view].initialCategory,
    itemId: null,
    outfit: {},
    layout: null,
    saving: false
  };
  showGameWindowPage();
}

function showGameWindowPage() {
  renderGameView();
  if (!miniroomWindow.open) miniroomWindow.showModal();
  miniroomWindow.scrollTop = 0;
  miniroomContent.querySelector('#miniroom-title').focus({ preventScroll: true });
}

function renderGameView() {
  const child = selectedChild();
  const game = state.game;
  if (!child || !game) return;
  const page = gamePages[game.view];
  const itemList = miniroomContent.querySelector('.game-item-list');
  const listScroll = itemList && itemList.dataset.category === game.category ? itemList.scrollTop : 0;
  const focused = miniroomContent.contains(document.activeElement) ? document.activeElement.dataset.gameFocus : null;
  const roomTitle = `${e(child.name)}의 미니룸`;
  const title = page?.title || roomTitle;
  miniroomWindow.classList.toggle('item-list-window', Boolean(page));
  miniroomContent.innerHTML = `
    <header class="miniroom-window-header">
      <div class="miniroom-window-heading">
        ${page ? '<button type="button" class="miniroom-back" data-action="return-miniroom" data-game-focus="miniroom-back">← 미니룸</button>' : ''}
        <h1 id="miniroom-title" tabindex="-1" data-game-focus="miniroom-title">${title}</h1>
      </div>
      <div class="miniroom-window-actions">
        ${starBadge(child)}
        <button type="button" class="miniroom-close" data-action="close-miniroom" data-game-focus="miniroom-close"
          aria-label="미니룸 닫기">×</button>
      </div>
    </header>
    <div class="miniroom-window-body${page?.shop ? ' game-shop' : ''}">
      ${page ? page.render(child) : renderMiniroom(child)}
    </div>`;
  if (page) miniroomContent.querySelector('.game-item-list').scrollTop = listScroll;
  if (focused) Array.from(miniroomContent.querySelectorAll('[data-game-focus]'))
    .find(element => element.dataset.gameFocus === focused)?.focus({ preventScroll: true });
}

function gameCategories(categories, selected, type) {
  const parts = type === 'avatar-part';
  return `<div class="game-filters${parts ? ' avatar-filters' : ''}" role="group" aria-label="${parts ? '아바타 부위' : '아이템 분류'}">
    ${Object.entries(categories).map(([id, { label }]) => `
      <button type="button" class="game-filter" data-action="game-category" data-id="${id}"
        data-game-focus="category/${id}" aria-pressed="${id === selected}">${label}</button>`).join('')}
  </div>`;
}

function itemArt(category, item, child) {
  const part = item.part || category;
  if (Object.hasOwn(avatarParts, part)) {
    return `<span class="game-item-art avatar-item-art sprite-${part}" aria-hidden="true">
      ${[item.backImage, item.image].filter(Boolean).map(image =>
        `<img src="${e(avatarRoot + image)}" data-avatar-item="${e(item.id)}" alt="" draggable="false">`).join('')}
    </span>`;
  }
  return `<span class="game-item-art room-item-art" aria-hidden="true">
    ${item === defaultBackground ? roomScene(child, 'none', { roomBackground: item.id }) :
      `<img src="${e(`${roomRoot}${category}/${item.image}`)}" alt="" loading="lazy" draggable="false">`}
  </span>`;
}

function itemTile(child, category, item, { selected, label = '', disabled = false }) {
  return `<button type="button" class="game-item" data-action="game-item" data-id="${e(item.id)}"
    data-game-focus="item/${e(item.id)}" aria-pressed="${selected}" ${disabled ? 'disabled' : ''}>
    ${itemArt(category, item, child)}
    <span class="game-item-label"><strong>${e(item.label)}</strong>${label ? `<small>${e(label)}</small>` : ''}</span>
  </button>`;
}

function gameItemGrid(part, items, renderTile) {
  const grid = entries => `<div class="game-items">${entries.map(renderTile).join('')}</div>`;
  if (!['hair', 'top', 'bottom', 'shoes'].includes(part)) return grid(items);
  return [['girl', '여아 스타일'], ['boy', '남아 스타일'], ['shared', '공용 스타일']].map(([group, title]) => {
    const styles = items.filter(item => item.group === group);
    if (!styles.length) return '';
    return `<section class="avatar-style-group"><h3>${title}</h3>${grid(styles)}</section>`;
  }).join('');
}

function gameItemList(category, label, items) {
  return `<div class="game-item-list" data-category="${e(category)}" data-game-focus="item-list"
    role="region" aria-label="${e(label)}" tabindex="0">${items}</div>`;
}

function outfitChanges(child) {
  const changes = {};
  for (const [part, { field, items }] of Object.entries(avatarParts)) {
    const item = items.find(entry => entry.id === state.game.outfit[field]);
    if (item && ownsItem(child, item) && avatarItem(child, part).id !== item.id) changes[field] = item.id;
  }
  return changes;
}

function renderWardrobe(child) {
  const { category, saving } = state.game;
  const { items } = avatarParts[category];
  const type = profileType(child);
  const active = layeredProfileTypes.includes(type);
  const changes = outfitChanges(child);
  const preview = { ...child, ...changes };
  const selected = avatarItem(preview, category);
  const equipped = avatarItem(child, category);
  const canApply = !active || Object.keys(changes).length > 0;
  const listing = gameItemGrid(category, items.filter(item => ownsItem(child, item)), item =>
    itemTile(child, category, item, {
      selected: selected.id === item.id,
      label: active && equipped.id === item.id ? '착용 중' : '',
      disabled: saving
    }));
  return `<div class="game-workbench item-list-workbench wardrobe-workbench">
    <section class="game-stage wardrobe-stage" aria-label="아바타 미리보기">
      <div class="game-stage-caption"><h2>미리보기</h2></div>
      ${profileImage(preview, 'wardrobe-figure', active ? type : 'girl')}
    </section>
    <section class="game-panel">
      <h2>내 옷장</h2>
      ${gameCategories(avatarParts, category, 'avatar-part')}
      ${gameItemList(category, '옷장 목록', listing)}
      <div class="game-footer">
        ${active ? '' : '<p class="game-hint">착용하기를 누르면 미리보기의 아바타가 공부방에 표시돼요.</p>'}
        <button type="button" class="btn primary" data-action="apply-game"
          ${saving || !canApply ? 'disabled' : ''}>${saving ? '저장 중…' : '착용하기'}</button>
      </div>
    </section>
  </div>`;
}

function renderRoomEditor(child) {
  const { category, saving } = state.game;
  const applied = roomLayout(child);
  const changes = roomLayoutChanges(child, state.game.layout);
  const layout = { ...applied, ...changes };
  const { field, items } = roomCategories[category];
  const owned = items.filter(item => ownsItem(child, item, category));
  const background = category === 'background';
  if (background) owned.unshift(defaultBackground);
  const listing = owned.length ? gameItemGrid(category, owned, item => itemTile(child, category, item, {
    selected: item.id === layout[field],
    label: item.id === applied[field] ? (background ? '사용 중' : '함께 지내는 중') : '',
    disabled: saving
  })) : '<p class="game-empty">별빛 미니룸 상점에서 펫을 데려올 수 있어요.</p>';
  return `<div class="game-workbench item-list-workbench room-editor-workbench">
    <section class="game-stage room-stage" aria-label="미니룸 미리보기">
      <div class="game-stage-caption"><h2>미리보기</h2></div>
      <div class="room-stage-preview">
        ${roomScene(child, profileType(child), layout)}
      </div>
    </section>
    <section class="game-panel">
      <h2>미니룸 보유함</h2>
      ${gameCategories(roomCategories, category)}
      ${gameItemList(category, '미니룸 보유 목록', listing)}
      <div class="game-footer">
        ${!background && layout.roomPet ? `<button type="button" class="btn" data-action="game-item" data-id="no-pet"
          ${saving ? 'disabled' : ''}>펫 쉬게 하기</button>` : ''}
        <button type="button" class="btn primary" data-action="apply-game"
          ${saving || Object.keys(changes).length === 0 ? 'disabled' : ''}>${saving ? '저장 중…' : background ? '배치 저장' : '펫 선택 저장'}</button>
      </div>
    </section>
  </div>`;
}

function currentShopItems(child) {
  const { view, category } = state.game;
  if (view === 'avatar-shop') {
    return shopCatalog.avatar.items.filter(item => item.part === category && !ownsItem(child, item));
  }
  return roomCategories[category].items.filter(item => !ownsItem(child, item, category));
}

function renderShop(child) {
  const { view, category, itemId } = state.game;
  const avatar = view === 'avatar-shop';
  const catalogCategory = avatar ? 'avatar' : category;
  const previewType = profileType(child) === 'boy' ? 'boy' : 'girl';
  const items = currentShopItems(child);
  const categories = gamePages[view].categories;
  const label = categories[category].label;
  const petShop = category === 'pet';
  const selected = items.find(item => item.id === itemId);
  const missing = selected ? Math.max(0, selected.price - starBalance(child)) : 0;
  const busy = pendingPurchases.has(child.id);
  let figure = '';
  if (avatar) {
    const preview = selected ? {
      ...child,
      [avatarParts[selected.part].field]: selected.id,
      avatarItems: { ...child.avatarItems, [selected.id]: true }
    } : child;
    figure = profileImage(preview, 'wardrobe-figure', previewType);
  } else {
    const preview = selected ? {
      ...child,
      [categories[category].field]: selected.id,
      roomItems: { ...child.roomItems, [inventoryKey(category, selected.id)]: true }
    } : child;
    figure = `<div class="room-stage-preview">${roomScene(preview)}</div>`;
  }
  const listing = items.length ? gameItemGrid(category, items, item => itemTile(child, catalogCategory, item, {
    selected: item.id === itemId,
    label: `★ ${item.price}`
  })) : `<p class="game-empty">${petShop ? '데려올 수 있는 펫이 없어요.' : `구매할 수 있는 ${label} 아이템이 없어요.`}</p>`;
  return `<div class="game-workbench shop-workbench item-list-workbench ${avatar ? 'avatar-shop-workbench' : 'room-shop-workbench'}">
    <section class="game-panel">
      <h2>판매 아이템</h2>
      ${gameCategories(categories, category, avatar ? 'avatar-part' : undefined)}
      ${gameItemList(category, '판매 목록', listing)}
    </section>
    ${figure || items.length ? `<section class="game-stage shop-stage" aria-label="상품 미리보기">
      ${figure}
      ${selected ? `<div class="shop-detail">
        <h2>${e(selected.label)}</h2>
        <button type="button" class="btn primary" data-action="buy-item"
          ${missing || busy ? 'disabled' : ''}>${busy ? (petShop ? '입양 중…' : '구매 중…') :
            `별 ${selected.price}개로 ${petShop ? '입양' : '구매'}`}</button>
        ${missing ? `<p class="game-hint">별 ${missing}개가 더 필요해요.</p>` : ''}
      </div>` : items.length ? '<p class="game-empty">상품을 선택해 미리 보세요.</p>' : ''}
    </section>` : ''}
  </div>`;
}

function chooseGameCategory(category) {
  const game = state.game;
  const page = gamePages[game?.view];
  if (!page || !Object.hasOwn(page.categories, category)) return;
  game.category = category;
  game.itemId = null;
  renderGameView();
}

function chooseGameItem(id) {
  const child = selectedChild();
  const game = state.game;
  if (!child || !game || game.saving) return;
  const { view, category } = game;
  const shop = gamePages[view]?.shop;
  if (view === 'wardrobe') {
    const { field, items } = avatarParts[category];
    const item = items.find(entry => entry.id === id);
    if (!item || !ownsItem(child, item)) return;
    game.outfit[field] = id;
  } else if (view === 'room-edit') {
    const defaultId = category === 'background' ? defaultBackground.id : 'no-pet';
    if (id !== defaultId && !roomItem(child, category, id)) return;
    game.layout = { ...game.layout, [roomCategories[category].field]: id === 'no-pet' ? null : id };
  } else if (shop) {
    if (!currentShopItems(child).some(item => item.id === id)) return;
    game.itemId = id;
  }
  renderGameView();
}

async function applyGameChanges() {
  const child = selectedChild();
  const game = state.game;
  if (!child || !game || game.saving) return;
  const wardrobe = game.view === 'wardrobe';
  if (!wardrobe && game.view !== 'room-edit') return;
  const fields = wardrobe ? outfitChanges(child) : roomLayoutChanges(child, game.layout);
  if (wardrobe && !layeredProfileTypes.includes(profileType(child))) fields.avatarType = 'girl';
  if (Object.keys(fields).length === 0) return;
  game.saving = true;
  renderGameView();
  try {
    await updateChild(child.id, fields);
    game.outfit = {};
    game.layout = null;
    notify(wardrobe ? '아바타에 입혔어요.' : '미니룸을 저장했어요.');
  } catch (err) {
    console.error(err);
    notify('저장하지 못했어요. 다시 눌러 주세요.');
  } finally {
    game.saving = false;
    if (state.game === game) renderGameView();
  }
}

function shopChange(child, item, category) {
  if (ownsItem(child, item, category)) return { purchased: false };
  const balance = starBalance(child);
  if (balance < item.price) return null;
  const inventory = inventoryField(category);
  return {
    purchased: true,
    fields: {
      stars: balance - item.price,
      [inventory]: { ...child[inventory], [inventoryKey(category, item.id)]: true }
    }
  };
}

async function saveShopItem(id, item, category) {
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

async function buyGameItem() {
  const child = selectedChild();
  const game = state.game;
  if (!gamePages[game?.view]?.shop || !child || pendingPurchases.has(child.id)) return;
  const category = game.view === 'avatar-shop' ? 'avatar' : game.category;
  const { itemId } = game;
  const item = currentShopItems(child).find(entry => entry.id === itemId);
  if (!item) return;
  pendingPurchases.add(child.id);
  renderGameView();
  try {
    const result = await saveShopItem(child.id, item, category);
    if (!result) {
      notify('별이 부족해요.');
    } else {
      if (game.itemId === itemId) game.itemId = null;
      if (!result.purchased) notify('이미 보유한 아이템이에요.');
      else if (category === 'pet') notify('펫을 데려왔어요. 미니룸 꾸미기에서 함께 지낼 수 있어요.');
      else notify(category === 'avatar' ? '내 옷장에 담았어요.' : '미니룸 보유함에 담았어요.');
    }
  } catch (err) {
    console.error(err);
    notify('구매하지 못했어요. 다시 눌러 주세요.');
  } finally {
    pendingPurchases.delete(child.id);
    render();
  }
}

function childDialog(id) {
  const child = state.children.find(item => item.id === id);
  const initialType = child ? profileType(child) : 'girl';
  let type = initialType;
  let saving = false;
  const choices = [
    ['girl', '여아 기본형'], ['boy', '남아 기본형']
  ];
  if (validPhoto(child?.photo)) choices.push(['photo', '등록된 사진']);
  const options = choices.map(([value, label]) => `
    <label class="profile-option">
      <input type="radio" name="profile" value="${value}" ${value === type ? 'checked' : ''}>
      <span>${profileImage(child, 'profile-thumb', value)}${label}</span>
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
  const task = state.tasks.find(item => item.id === id);
  if (!task) return;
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
      const planBatch = fb.writeBatch(fb.db);
      planBatch.delete(cloudPath('tasks', id));
      planBatch.update(cloudPath('children', task.childId), { planVersion: fb.increment(1) });
      await planBatch.commit();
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
document.addEventListener('click',async ev=>{const b=ev.target.closest('[data-action]');if(!b||b.disabled)return;const {action,id,date,n,type}=b.dataset;switch(action){case'home':if(state.mode)setView('home');break;case'admin':if(state.mode)setView('admin');break;case'child':setView('child',id);break;case'plans':setView('plans',id);break;case'demo':startDemo();break;case'google':await googleLogin();break;case'logout':await logout();break;case'date':selectDate(date);break;case'month':monthShift(Number(n));break;case'week':selectDate(shift(state.date,Number(n)));break;case'today':selectDate(today());break;case'toggle':await toggle(id,date);break;case'add-child':childDialog();break;case'edit-child':childDialog(id);break;case'enter-miniroom':openMiniroom();break;case'close-miniroom':closeMiniroom();break;case'open-game':openGame(type);break;case'game-category':chooseGameCategory(id);break;case'game-item':chooseGameItem(id);break;case'apply-game':await applyGameChanges();break;case'buy-item':await buyGameItem();break;case'return-miniroom':returnToMiniroom();break;case'delete-child':await deleteChild(id);break;case'add-task':taskDialog(null,type);break;case'edit-task':taskDialog(id);break;case'delete-task':await deleteTask(id);break;case'close':dialog.close();break;}});
miniroomWindow.addEventListener('close', () => {
  if (miniroomWindow.open) return;
  state.game = null;
  miniroomWindow.querySelector('#miniroom-toast').classList.remove('show');
  if (state.view === 'child') app.querySelector('[data-action="enter-miniroom"]')?.focus({ preventScroll: true });
});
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
