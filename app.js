(() => {
'use strict';
const firebaseConfig = window.haruFirebaseConfig || {};
const VERSION='13.4.0';
const app=document.querySelector('#app'),nav=document.querySelector('#nav'),dialog=document.querySelector('#dialog');
const parentPinDialog = document.querySelector('#parent-pin-dialog');
const miniroomWindow = document.querySelector('#miniroom-window');
const miniroomTitle = miniroomWindow.querySelector('#miniroom-title');
const miniroomStars = miniroomWindow.querySelector('#miniroom-stars');
const miniroomStudio = miniroomWindow.querySelector('#miniroom-studio');
const bank = window.haruBank;
const bankDialog = document.querySelector('#bank-dialog');
const bankBody = bankDialog.querySelector('.bank-body');
const bankWallet = bankDialog.querySelector('.bank-wallet');
const roomThumbnails = new Map();
let activeRoom = null;
let activeBank = null;
const pendingBankSettlements = new Set();
const KEY='harugongbu-demo-v1';
const INITIAL_PARENT_PIN = '1234';
// Reserve a document outside the date-prefixed completion keys under the existing account rules.
const PARENT_PIN_DOC_ID = '_parent-access';
const PARENT_VIEWS = new Set(['admin', 'plans']);
const PARENT_ACTIONS = new Set(['plans', 'add-child', 'edit-child', 'delete-child', 'add-task', 'edit-task', 'delete-task', 'change-parent-pin']);
let parentUnlocked = false;
const DAYS=['월','화','수','목','금','토','일'];
const PHOTO_MAX=200000;
const STARS_PER_TASK=1;
const DAILY_BONUS_STARS=5;
const WEEKLY_BONUS_STARS=20;
const pendingChecks=new Set();
const celebratedStreaks = new Map();
let streakCelebration = null;
let streakCelebrationTimer;
const state={mode:null,view:'login',children:[],tasks:[],checks:{},childId:null,date:dateKey(new Date()),month:dateKey(new Date()).slice(0,7)};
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
function dailyPlanStreak(child, todayKey = today(), includeToday = true) {
  const plan = state.tasks.filter(task => task.childId === child.id);
  const through = includeToday ? todayKey : shift(todayKey, -1);
  const knownDate = day => /^\d{4}-\d{2}-\d{2}$/.test(day) && day <= through;
  const recordedDays = new Set(Object.values(state.checks)
    .filter(check => check.childId === child.id && knownDate(check.date))
    .map(check => check.date));
  // A reward already recorded for a past day can outlive an edited or deleted task.
  const awardedDays = new Set(Object.entries(child.dailyBonuses ?? {})
    .filter(([day, award]) => award && day < todayKey && knownDate(day))
    .map(([day]) => day));
  const first = [...recordedDays, ...awardedDays].sort()[0];
  let current = 0;
  let best = 0;
  if (!first) return { current, best };

  for (let day = first; day <= through; day = shift(day, 1)) {
    const tasks = plan.filter(task => applies(task, day));
    if (awardedDays.has(day) || (tasks.length && tasks.every(task => done(task.id, day)))) {
      current++;
      best = Math.max(best, current);
    } else if (day < todayKey && (tasks.length || recordedDays.has(day))) {
      current = 0;
    }
  }
  return { current, best };
}
function bar(pct){return `<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="학습 달성률"><span style="width:${pct}%"></span></div>`;}
function selectedChild(){return state.children.find(c=>c.id===state.childId);}
function resetDate(){state.date=today();state.month=state.date.slice(0,7);}
function setView(view, childId = null) {
  if (PARENT_VIEWS.has(view)) {
    if (!parentUnlocked) return;
  } else lockParentAccess();
  if (view !== 'child' || state.childId !== childId) clearStreakCelebration();
  closeMiniroom();
  closeBank();
  state.view = view;
  state.childId = childId;
  if (view === 'child') resetDate();
  render();
  window.scrollTo(0, 0);
}
function selectDate(s, showTasks = false) {
  state.date = s;
  state.month = s.slice(0, 7);
  render();
  if (showTasks) {
    app.querySelector('.daily-panel h2')?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}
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
function startDemo(){if(state.mode==='cloud')return;unsubscribe();lockParentAccess();Object.assign(state,loadDemo(),{mode:'demo',view:'home',childId:null});render();}
function unsubscribe(){unsubs.forEach(fn=>fn());unsubs=[];}
function clearData(){lockParentAccess();closeBank();clearStreakCelebration();celebratedStreaks.clear();state.children=[];state.tasks=[];state.checks={};state.childId=null;roomThumbnails.clear();}
function cloudPath(collection,id){return fb.doc(fb.db,'users',user.uid,collection,id);}
function lockParentAccess() {
  parentUnlocked = false;
  if (parentPinDialog.open) parentPinDialog.close();
}

function hex(bytes) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

async function parentPinDigest(pin, salt) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({
    name: 'PBKDF2', salt: encoder.encode(salt), iterations: 150000, hash: 'SHA-256'
  }, key, 256);
  return hex(new Uint8Array(bits));
}

async function matchesParentPin(pin, stored) {
  if (stored === undefined) return pin === INITIAL_PARENT_PIN;
  if (!/^[a-f0-9]{32}$/.test(stored?.salt) || !/^[a-f0-9]{64}$/.test(stored?.digest)) {
    throw new Error('Invalid parent PIN verifier');
  }
  return await parentPinDigest(pin, stored.salt) === stored.digest;
}

async function readParentPin(ref) {
  if (!ref) return loadDemo().parentPin;
  return (await fb.getDocFromServer(ref)).data();
}

function sameParentPin(current, previous) {
  return current?.salt === previous?.salt && current?.digest === previous?.digest;
}

function replaceParentPin(ref, previous, next) {
  if (!ref) {
    return mutateDemo(data => {
      if (!sameParentPin(data.parentPin, previous)) return false;
      data.parentPin = next;
      return true;
    });
  }
  return fb.runTransaction(fb.db, async transaction => {
    if (!sameParentPin((await transaction.get(ref)).data(), previous)) return false;
    transaction.set(ref, next);
    return true;
  });
}

function requestParentAccess() {
  if (!state.mode || state.view === 'loading') return;
  if (parentUnlocked) setView('admin');
  else showParentPinDialog();
}

function showParentPinDialog({ changing = false, pastCheck = null } = {}) {
  if (parentPinDialog.open || dialog.open || (changing && !parentUnlocked)) return;
  const mode = state.mode;
  const account = user?.uid;
  const ref = mode === 'cloud' ? cloudPath('checks', PARENT_PIN_DOC_ID) : null;
  const actionText = pastCheck ? (pastCheck.completed ? '완료로 표시' : '완료 취소') : changing ? '저장' : '들어가기';
  const pinField = (name, label) => `<label class="field"><span>${label}</span>
    <input name="${name}" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4"
      required autocomplete="off" aria-describedby="parent-pin-status"></label>`;
  parentPinDialog.innerHTML = `<form novalidate>
    <h2 id="parent-pin-title">${changing ? '부모 관리 PIN 변경' : '부모 관리 PIN 입력'}</h2>
    ${pastCheck ? `<div class="past-check-summary">
      <span>${e(selectedChild().name)} · ${parse(pastCheck.date).getFullYear()}년 ${dateLabel(pastCheck.date)}</span>
      <strong>${e(pastCheck.task.subject)} · ${e(pastCheck.task.title)}</strong>
      ${pastCheck.completed ? '이 과제를 완료로 표시할까요?' : '이 과제의 완료 표시를 취소할까요?'}
    </div>` : ''}
    ${pinField('current', changing ? '현재 PIN' : 'PIN 4자리')}
    ${changing ? pinField('next', '새 PIN 4자리') + pinField('repeat', '새 PIN 다시 입력') : ''}
    <p id="parent-pin-status" class="profile-status" role="status"></p>
    <div class="form-actions">
      <button type="button" class="btn" data-action="close-parent-pin">${pastCheck ? '닫기' : '취소'}</button>
      <button type="submit" class="btn primary">${actionText}</button>
    </div>
  </form>`;
  const form = parentPinDialog.querySelector('form');
  const status = form.querySelector('[role="status"]');
  const submit = form.querySelector('[type="submit"]');
  const current = form.elements.current;
  const isCurrent = () => parentPinDialog.open && parentPinDialog.contains(form) && state.mode === mode && user?.uid === account;
  function message(text, error = false) {
    status.textContent = text;
    status.classList.toggle('error', error);
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled || !isCurrent() || (changing && !parentUnlocked)) return;
    const pin = current.value;
    const next = form.elements.next?.value;
    if (!/^[0-9]{4}$/.test(pin) || (changing && !/^[0-9]{4}$/.test(next))) {
      return message('PIN은 숫자 4자리로 입력해 주세요.', true);
    }
    if (changing && next !== form.elements.repeat.value) return message('새 PIN을 똑같이 한 번 더 입력해 주세요.', true);
    submit.disabled = true;
    message(changing ? 'PIN을 저장하는 중…' : 'PIN을 확인하는 중…');
    try {
      const stored = await readParentPin(ref);
      const matches = await matchesParentPin(pin, stored);
      if (!isCurrent()) return;
      if (!matches) {
        current.select();
        return message('PIN이 맞지 않아요. 다시 입력해 주세요.', true);
      }
      if (pastCheck) {
        // This approval is only for the change displayed here. Never unlock the admin page.
        parentPinDialog.close();
        await applyTaskCheck(pastCheck, { stored });
        return;
      }
      if (changing) {
        const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
        const digest = await parentPinDigest(next, salt);
        if (!isCurrent()) return;
        const saved = await replaceParentPin(ref, stored, { salt, digest });
        if (!isCurrent()) return;
        if (!saved) return message('다른 기기에서 PIN이 바뀌었어요. 새로 확인해 주세요.', true);
        parentPinDialog.close();
        notify('부모 관리 PIN을 바꿨어요.');
        return;
      }
      parentUnlocked = true;
      parentPinDialog.close();
      setView('admin');
    } catch (error) {
      console.error(error);
      if (isCurrent()) message('PIN을 확인하거나 저장할 수 없어요. 잠시 후 다시 시도해 주세요.', true);
    } finally {
      if (isCurrent()) submit.disabled = false;
    }
  });
  parentPinDialog.showModal();
  current.focus();
}
async function initFirebase(){if(!configured){authReady=true;render();return;}try{const [a,b,c]=await Promise.all(['app','auth','firestore'].map(s=>import(`https://www.gstatic.com/firebasejs/${VERSION}/firebase-${s}.js`)));const fapp=a.initializeApp(firebaseConfig);fb={...b,...c,auth:b.getAuth(fapp),db:c.getFirestore(fapp)};b.onAuthStateChanged(fb.auth,async u=>{authReady=true;if(!u){if(state.mode==='cloud'){unsubscribe();clearData();state.mode=null;state.view='login';}user=null;render();return;}unsubscribe();user=u;clearData();state.mode='cloud';state.view='loading';render();const seen=new Set();const ready=col=>{seen.add(col);if(seen.size===3&&state.view==='loading'){state.view='home';}render();};const onError=err=>{console.error(err);notify('데이터를 불러오지 못했어요. Firestore 설정을 확인하세요.');if(state.view==='loading'){state.view='home';render();}};for(const col of ['children','tasks','checks']){const ref=c.collection(fb.db,'users',u.uid,col);unsubs.push(c.onSnapshot(ref,snap=>{if(user?.uid!==u.uid)return;const data=snap.docs.filter(d=>col!=='checks'||d.id!==PARENT_PIN_DOC_ID).map(d=>({...d.data(),id:d.id}));state[col]=col==='checks'?Object.fromEntries(data.map(x=>[x.id,x])):data;ready(col);},onError));}});}catch(err){console.error(err);authReady=true;notify('Firebase 연결에 실패했습니다. 설정을 확인하세요.');render();}}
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

async function changeChildRecord(childId, change) {
  if (state.mode === 'demo') {
    return mutateDemo(data => {
      const child = data.children.find(entry => entry.id === childId);
      if (!child) throw new Error('아동 정보를 찾을 수 없습니다.');
      const result = change(child);
      Object.assign(child, result.fields);
      return result;
    });
  }
  const childRef = cloudPath('children', childId);
  return fb.runTransaction(fb.db, async transaction => {
    const snapshot = await transaction.get(childRef);
    if (!snapshot.exists()) throw new Error('아동 정보를 찾을 수 없습니다.');
    const result = change(snapshot.data());
    if (Object.keys(result.fields ?? {}).length) transaction.update(childRef, result.fields);
    return result;
  });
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

function weeklyBonusRate(child, weekStart) {
  return child.weeklyBonusRates?.[weekStart] ?? WEEKLY_BONUS_STARS;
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
  const bankDay = bank.date();
  const fields = bank.settle(child, bankDay);
  const settled = { ...child, ...fields };
  const weekStart = monday(date);
  const paidDaily = child.dailyBonuses?.[date] ?? 0;
  const paidWeekly = weeklyBonusAmount(child, weekStart);
  const dailyAward = completed ? paidDaily || (earns.daily ? DAILY_BONUS_STARS : 0) : 0;
  const weeklyAward = completed ? paidWeekly || (earns.weekly ? weeklyBonusRate(child, weekStart) : 0) : 0;
  // Restoring an older week must not upgrade its original bonus to today's rate.
  if (!completed && paidWeekly && paidWeekly !== WEEKLY_BONUS_STARS) {
    fields.weeklyBonusRates = { ...child.weeklyBonusRates, [weekStart]: paidWeekly };
  }
  const dailyBonusDelta = dailyAward - paidDaily;
  const weeklyBonusDelta = weeklyAward - paidWeekly;
  const taskDelta = (Number(completed) - Number(wasStarAwarded(previous))) * STARS_PER_TASK;
  const delta = taskDelta + dailyBonusDelta + weeklyBonusDelta;
  const stars = starTotal(settled) + delta;
  if (delta) fields.stars = stars;
  for (const [field, period, award, difference] of [
    ['dailyBonuses', date, dailyAward, dailyBonusDelta],
    ['weeklyBonuses', weekStart, weeklyAward, weeklyBonusDelta]
  ]) {
    if (!difference) continue;
    fields[field] = { ...child[field] };
    if (award) fields[field][period] = award;
    else delete fields[field][period];
  }
  if (delta > 0) Object.assign(fields, bank.settle({ ...child, ...fields }, bankDay));
  return {
    record: { taskId: task.id, childId: task.childId, date, completed, starAwarded: completed },
    fields, delta, taskDelta, dailyBonusDelta, weeklyBonusDelta, stars,
    completedPlan: completed && earns.daily === true
  };
}

class CheckConflict extends Error {}

async function saveTaskCheck({ task, date, completed }, approval) {
  const key = keyFor(task.id, date);
  function validate(child, currentTask, currentPin) {
    // Check the approved task and PIN again inside the write in case another device changed them.
    if (approval && !sameParentPin(currentPin, approval.stored))
      throw new CheckConflict('부모 관리 PIN이 바뀌었어요. 새 PIN으로 다시 확인해 주세요.');
    if (approval ? date >= today() : date !== today())
      throw new CheckConflict('날짜가 바뀌었어요. 다시 확인해 주세요.');
    if (!child || currentTask?.childId !== task.childId || !applies(currentTask, date) ||
        currentTask.title !== task.title || currentTask.subject !== task.subject)
      throw new CheckConflict('학습 계획이 바뀌었어요. 과제를 다시 확인해 주세요.');
  }
  if (state.mode === 'demo') {
    return mutateDemo(data => {
      const child = data.children.find(item => item.id === task.childId);
      const currentTask = data.tasks.find(item => item.id === task.id);
      validate(child, currentTask, data.parentPin);
      const previous = data.checks[key];
      const includeWeek = !weeklyBonusAmount(child, monday(date));
      let earns;
      if (completed) {
        const checks = otherPlanChecks(data.tasks, task, date, includeWeek)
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
  const pinRef = approval && fb.doc(checksRef, PARENT_PIN_DOC_ID);
  return fb.runTransaction(fb.db, async transaction => {
    const [checkDoc, childDoc, taskDoc, pinDoc] = await Promise.all([
      transaction.get(checkRef), transaction.get(childRef), transaction.get(taskRef),
      pinRef && transaction.get(pinRef)
    ]);
    const currentTask = taskDoc.data();
    const child = childDoc.data();
    validate(child, currentTask, pinDoc?.data());
    const previous = checkDoc.data();
    if (isComplete(previous) === completed) return null;
    const includeWeek = !weeklyBonusAmount(child, monday(date));
    let earns;
    if (completed) {
      const plans = await fb.getDocsFromServer(fb.query(tasksRef, fb.where('childId', '==', task.childId)));
      const tasks = plans.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      const checks = await Promise.all(otherPlanChecks(tasks, task, date, includeWeek).map(async check => {
        const doc = await transaction.get(fb.doc(checksRef, check.key));
        return { ...check, record: doc.data() };
      }));
      earns = earnedBonuses(checks, date, includeWeek);
    }
    const change = checkChange(child, task, date, previous, completed, earns);
    transaction.set(checkRef, change.record);
    if (Object.keys(change.fields).length) transaction.update(childRef, change.fields);
    return change;
  });
}

function toggle(taskId, date) {
  const now = today();
  if (state.view !== 'child' || date !== state.date || date > now) return;
  const task = state.tasks.find(item => item.id === taskId);
  if (!task || task.childId !== state.childId || !applies(task, date)) return;
  if (pendingChecks.has(keyFor(taskId, date))) return;
  const request = { task, date, completed: !done(taskId, date) };
  if (date < now) return showParentPinDialog({ pastCheck: request });
  return applyTaskCheck(request);
}

async function applyTaskCheck(request, approval) {
  const { task, date } = request;
  const taskId = task.id;
  if (state.view !== 'child' || state.childId !== task.childId || state.date !== date) return;
  const key = keyFor(taskId, date);
  if (pendingChecks.has(key)) return;
  pendingChecks.add(key);
  render();
  let change;
  try {
    change = await saveTaskCheck(request, approval);
    if (!change && approval) notify('이미 반영된 기록이에요.');
    const child = selectedChild();
    if (change && state.view === 'child' && child?.id === task.childId && date === today()) {
      if (change.completedPlan) celebrateNewStreak(child, date);
      else if (!change.record.completed) clearStreakCelebration();
    }
  } catch (err) {
    if (err instanceof CheckConflict) notify(err.message);
    else {
      notify('저장하지 못했어요. 다시 눌러 주세요.');
      console.error(err);
    }
  } finally {
    pendingChecks.delete(key);
    render();
  }
  if (change?.delta && state.view === 'child' && state.childId === task.childId)
    showStarChange(taskId, date, change);
}

function clearStreakCelebration() {
  if (!streakCelebration) return;
  clearTimeout(streakCelebrationTimer);
  streakCelebration = null;
  const card = app.querySelector('.daily-streak.is-new-record');
  card?.classList.remove('is-new-record');
  card?.querySelector('.daily-streak-celebration')?.remove();
}

function celebrateNewStreak(child, date) {
  const { current, best } = dailyPlanStreak(child, date, false);
  const days = current + 1;
  const celebrated = celebratedStreaks.get(child.id);
  if (days <= best || (celebrated?.date === date && celebrated.days >= days)) return;
  clearStreakCelebration();
  celebratedStreaks.set(child.id, { date, days });
  streakCelebration = { childId: child.id, date, days };
  streakCelebrationTimer = setTimeout(clearStreakCelebration, 3200);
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
  renderPage();
  renderRoomThumbnails();
  refreshMiniroom();
  refreshBank();
  syncBanks();
}

function renderPage() {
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
  if (state.view === 'child') renderChild();
}
function renderLogin(){app.innerHTML=`<div class="login"><section class="login-card"><span class="brand-mark">✓</span><h1>하루공부</h1><p>오늘 할 공부를 한눈에 보고<br>하나씩 체크하며 성장해요.</p><button class="btn" data-action="google" ${!configured||!authReady||!fb?'disabled':''}><span class="google">G</span>Google로 시작하기</button><button class="btn primary" data-action="demo">데모로 체험하기</button><p class="fine">${configured?'데모 데이터는 이 브라우저에만 저장됩니다.':'Firebase 설정 전에는 데모로 체험할 수 있어요.<br>데모 데이터는 이 브라우저에만 저장됩니다.'}</p></section></div>`;}
function renderHome(){const date=today();app.innerHTML=`<div class="wrap"><div class="intro"><small>${parse(date).getFullYear()}년 ${dateLabel(date)}</small><h1>누구의 공부를 시작할까요?</h1><p>나의 공부방을 선택하고 오늘 할 일을 확인해요.</p></div><div class="children">${state.children.map(c=>{let n=count(c.id,[date]);return `<button class="child-card" data-action="child" data-id="${e(c.id)}">${profileImage(c, 'portrait')}<div class="card-profile"><h2>${e(c.name)}</h2>${starBadge(c)}</div><p class="muted">${e(c.grade||'나의 공부방')}</p><div class="row"><strong>오늘의 공부</strong><strong>${n.complete}/${n.total}</strong></div>${bar(n.pct)}<div class="card-bottom"><span>${n.total?n.pct+'% 달성':'오늘 계획 없음'}</span><span>공부방 열기 →</span></div></button>`;}).join('')||'<div class="empty">아직 등록된 아동이 없어요.<br><button class="btn primary" data-action="admin">아동 등록하기</button></div>'}</div></div>`;}
function renderCalendar(c){const [y,m]=state.month.split('-').map(Number),first=`${state.month}-01`,start=monday(first),last=new Date(y,m,0,12).getDate(),end=shift(first,last-1);const days=[];let cursor=start;while(cursor<=end||dayIndex(cursor)!==0){days.push(cursor);cursor=shift(cursor,1);}return `<section class="panel"><div class="panel-head"><h2>월간 달력</h2><div class="month-nav"><button class="arrow" data-action="month" data-n="-1" aria-label="이전 달">‹</button><strong>${y}년 ${m}월</strong><button class="arrow" data-action="month" data-n="1" aria-label="다음 달">›</button></div></div><div class="calendar">${DAYS.map(d=>`<div class="weekday">${d}</div>`).join('')}${days.map(d=>{let n=count(c.id,[d]);const cls=[d.slice(0,7)!==state.month?'other':'',d===state.date?'selected':'',d===today()?'today':'',n.total? n.complete===n.total?'complete':n.complete?'partial':d<=today()?'pending':'':''].join(' ');return `<button class="day ${cls}" data-action="date" data-date="${d}" aria-pressed="${d===state.date}" aria-label="${dateLabel(d)}, ${n.complete}/${n.total} 완료"><span class="day-number">${parse(d).getDate()}</span><span class="day-status">${n.total?`${n.complete}/${n.total}`:'&nbsp;'}</span></button>`;}).join('')}</div><div class="legend"><span><i class="dot green"></i>모두 완료</span><span><i class="dot amber"></i>일부 완료</span><span><i class="dot gray"></i>미완료</span><button class="btn tiny ghost" data-action="today" style="margin-left:auto">오늘</button></div></section>`;}
function renderDaily(child) {
  const date = state.date;
  const now = today();
  const isToday = date === now;
  const future = date > now;
  const daily = count(child.id, [date]);
  const dailyBonus = child.dailyBonuses?.[date];
  const bonusNote = dailyBonus ? `하루 보너스 별 <strong>${dailyBonus}개</strong>를 받았어요! ★` :
    `하루 계획을 모두 달성하면 <strong>보너스 별 ${DAILY_BONUS_STARS}개</strong>를 더 받을 수 있어요.`;
  const heading = isToday ? '오늘의 공부' : future ? '학습 계획' : '학습 기록';
  const description = isToday ? '공부를 마친 뒤 하나씩 눌러 체크해요.' :
    future ? '아직 공부할 날짜가 아니에요. 계획만 볼 수 있어요.' : '부모 관리 PIN으로 체크하거나 취소할 수 있어요.';
  const rows = tasksFor(child.id, date).map(task => {
    const key = keyFor(task.id, date);
    const check = state.checks[key];
    const checked = isComplete(check);
    const css = `daily-task${checked ? ' complete' : ''}`;
    const content = `
      <span class="check${checked ? ' done' : ''}" aria-hidden="true">${future ? '예정' : '✓'}</span>
      <span class="daily-task-copy"><span class="subject">${e(task.subject)}</span>
        <span class="daily-title">${e(task.title)}</span>
      </span>`;
    if (future) return `<div class="${css}">${content}</div>`;
    const reward = checked && wasStarAwarded(check) ? taskStarBadge(STARS_PER_TASK) : '';
    return `<button type="button" class="${css}" data-action="toggle" data-id="${e(task.id)}"
      data-date="${date}" aria-pressed="${checked}" ${isToday ? '' : 'aria-haspopup="dialog"'}
      ${pendingChecks.has(key) ? 'disabled' : ''}>${content}${reward}</button>`;
  }).join('');
  return `<section class="panel daily-panel${future ? ' daily-future' : ''}">
    <div class="panel-head">
      <div><small>${dateLabel(date)}</small><h2 tabindex="-1">${heading}</h2>${isToday ? `<p>${description}</p>` : ''}</div>
      <div class="actions"><span class="badge-count">${daily.complete}/${daily.total} 완료</span>
        ${isToday ? '' : '<button class="btn tiny ghost" data-action="today">오늘로 돌아가기</button>'}
      </div>
      ${!isToday && rows ? `<p class="daily-hint">${description}</p>` : ''}
    </div>
    ${rows ? `<div class="daily-list">${rows}</div>${bar(daily.pct)}` : '<div class="empty">이날은 계획된 공부가 없어요.</div>'}
    ${dailyBonus || (!future && daily.total > 0) ? `<p class="summary-note">${bonusNote}</p>` : ''}
  </section>`;
}
function weekStatus(t,d){
 if(!applies(t,d))return '<span class="no-plan" aria-label="계획 없음">–</span>';
 if(done(t.id,d))return '<span class="week-status complete" aria-label="완료" title="완료">✓</span>';
 return d>today()?'<span class="week-status planned" aria-label="예정">예정</span>':'<span class="week-status pending" aria-label="미완료">미완료</span>';
}
function dailyStreakCard(child) {
  const date = today();
  const { current, best } = dailyPlanStreak(child, date);
  const celebrating = streakCelebration?.childId === child.id && streakCelebration.date === date &&
    streakCelebration.days === current && current === best;
  return `<section class="daily-streak${celebrating ? ' is-new-record' : ''}" aria-labelledby="daily-streak-title">
    <div class="daily-streak-heading">
      <h2 id="daily-streak-title">하루 계획 연속 달성</h2>
      ${celebrating ? '<span class="daily-streak-celebration" role="status"><span aria-hidden="true">✦</span> 새 최고 기록!</span>' : ''}
    </div>
    <dl><div><dt>현재 기록</dt><dd>${current}일</dd></div>
      <div><dt>최고 기록</dt><dd>${best}일</dd></div></dl>
  </section>`;
}
function renderChild(){
 const c=selectedChild(),dates=week(state.date),n=count(c.id,dates),rows=state.tasks.filter(t=>t.childId===c.id&&dates.some(d=>applies(t,d))).sort(sortTasks);
 const weeklyBonus = weeklyBonusAmount(c, dates[0]);
 const weeklyBonusNote = weeklyBonus
   ? `주간 보너스 별 <strong>${weeklyBonus}개</strong>를 받았어요! ★`
   : `주간 계획을 모두 달성하면 <strong>보너스 별 ${weeklyBonusRate(c, dates[0])}개</strong>를 더 받을 수 있어요.`;
 app.innerHTML=`<div class="wrap"><button class="back" data-action="home">← 홈으로</button><div class="child-heading room-heading">${profileImage(c, 'avatar')}<div class="room-title"><h1 tabindex="-1">${e(c.name)}의 공부방</h1><p>${e(c.grade||'나의 학습 계획')} · ${state.date === today() ? '오늘 할 공부를 하나씩 체크해요.' : '달력에서 확인할 날짜를 골라요.'}</p></div><div class="room-actions">${dailyStreakCard(c)}<button type="button" class="bank-entry" data-action="open-bank" aria-haspopup="dialog" aria-labelledby="study-bank-title" aria-describedby="study-bank-caption">
   <span class="bank-entry-icon" aria-hidden="true">🏦</span>
   <span class="bank-entry-copy"><strong id="study-bank-title">별빛 은행</strong><small id="study-bank-caption">저금하고 <span>이자 받기</span></small></span>
 </button>${starBadge(c)}</div></div><div class="study-room-top">${renderDaily(c)}${renderRoomPanel(c)}</div><div class="top-grid">${renderCalendar(c)}<section class="panel week-metrics"><div><div class="panel-head"><h2>주간 학습 현황</h2></div><small>${shortDate(dates[0])} ~ ${shortDate(dates[6])} · 월~일</small><div class="big-stat">${n.total?n.pct+'%':'–'}</div><strong>주간 계획 달성률</strong>${bar(n.pct)}<p class="summary-note">${n.total?(n.complete===n.total?'모든 공부를 완료했어요!':`선택한 주의 전체 계획 ${n.total}개 중 ${n.complete}개 완료했어요.`):'선택한 주에는 등록된 공부가 없어요.'}</p><p class="summary-note">${weeklyBonusNote}</p></div><div class="stats"><div class="stat"><strong>${n.complete}</strong><small>완료</small></div><div class="stat"><strong>${n.total}</strong><small>전체 계획</small></div><div class="stat"><strong>${n.total-n.complete}</strong><small>남은 계획</small></div></div></section></div><section class="panel week-panel"><div class="panel-head"><div><h2>주간 학습 대시보드</h2><p>날짜를 누르면 그날의 공부가 열려요. 지난 기록을 바꾸려면 부모 관리 PIN이 필요해요.</p></div><div class="week-nav"><button class="arrow" data-action="week" data-n="-7" aria-label="이전 주">‹</button><strong>${shortDate(dates[0])} ~ ${shortDate(dates[6])}</strong><button class="arrow" data-action="week" data-n="7" aria-label="다음 주">›</button></div></div>${rows.length?`<div class="table-scroll"><table class="week-table"><thead><tr><th>학습 과제</th>${dates.map((d,i)=>`<th class="${d===state.date?'selected-col':''}"><button class="day-header" data-action="date" data-date="${d}">${DAYS[i]}<small>${shortDate(d)}</small></button></th>`).join('')}</tr></thead><tbody>${rows.map(t=>`<tr><td><span class="subject">${e(t.subject)}</span><span class="task-name">${e(t.title)}</span></td>${dates.map(d=>`<td class="${d===state.date?'selected-col':''}">${weekStatus(t,d)}</td>`).join('')}</tr>`).join('')}<tr class="foot-row"><td>일일 달성 현황</td>${dates.map(d=>{let x=count(c.id,[d]);return `<td class="${d===state.date?'selected-col':''}">${x.total?`${x.complete}/${x.total}`:'–'}</td>`;}).join('')}</tr></tbody></table></div><div class="legend"><span>✓ 완료</span><span>미완료: 공부하지 않은 계획</span><span>예정: 미래 계획</span><span>– 계획 없음</span></div>`:'<div class="empty">이 주의 학습 계획이 없어요.</div>'}</section></div>`;
}
function renderAdmin(){app.innerHTML=`<div class="wrap"><button class="back" data-action="home">← 홈으로</button><div class="intro"><h1>부모 관리자</h1><p>아이를 등록하고, 반복하거나 특정 날짜에 할 공부를 설정해요.</p></div><section class="panel"><div class="panel-head"><h2>등록된 아동</h2><div class="actions"><button class="btn" data-action="change-parent-pin">PIN 변경</button><button class="btn primary" data-action="add-child">+ 아동 추가</button></div></div>${state.children.map(c=>`<div class="admin-card"><div class="admin-child">${profileImage(c, 'avatar')}<div><h3>${e(c.name)}</h3><small>${e(c.grade||'학년 미설정')}</small></div></div><div class="actions"><button class="btn tiny ghost" data-action="plans" data-id="${e(c.id)}">학습 계획 관리</button><button class="btn tiny" data-action="edit-child" data-id="${e(c.id)}">정보 수정</button><button class="btn tiny danger" data-action="delete-child" data-id="${e(c.id)}">삭제</button></div></div>`).join('')||'<div class="empty">등록된 아동이 없습니다.</div>'}</section></div>`;}
function renderPlans(){let c=selectedChild(),repeat=state.tasks.filter(t=>t.childId===c.id&&t.type==='repeat').sort(sortTasks),once=state.tasks.filter(t=>t.childId===c.id&&t.type==='once').sort((a,b)=>a.date.localeCompare(b.date));app.innerHTML=`<div class="wrap"><button class="back" data-action="admin">← 부모 관리자</button><div class="child-heading">${profileImage(c, 'avatar')}<div><h1>${e(c.name)}의 학습 계획</h1><p>반복 과제와 일회성 과제를 관리해요.</p></div></div><div class="notice">과제를 수정하면 과거 달력에도 변경된 계획이 반영될 수 있습니다. 완료 기록은 과제 ID에 연결되어 저장됩니다.</div><section class="panel"><div class="panel-head"><h2>요일별 반복 과제</h2><button class="btn primary" data-action="add-task" data-type="repeat">+ 과제 추가</button></div>${repeat.length?`<div class="table-scroll"><table class="plan-table"><thead><tr><th>학습 과제</th>${DAYS.map(d=>`<th>${d}</th>`).join('')}<th>관리</th></tr></thead><tbody>${repeat.map(t=>`<tr><td><span class="subject">${e(t.subject)}</span><strong>${e(t.title)}</strong><div><small>${e(t.start)} ~ ${e(t.end||'계속')}</small></div></td>${DAYS.map((_,i)=>`<td>${t.days.includes(i)?'<span class="plan-mark">●</span>':'–'}</td>`).join('')}<td><div class="actions"><button class="btn tiny" data-action="edit-task" data-id="${e(t.id)}">수정</button><button class="btn tiny danger" data-action="delete-task" data-id="${e(t.id)}">삭제</button></div></td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">반복 과제가 없습니다.</div>'}</section><section class="panel"><div class="panel-head"><h2>특정 날짜 과제</h2><button class="btn primary" data-action="add-task" data-type="once">+ 과제 추가</button></div>${once.map(t=>`<div class="one-time"><div><small>${e(t.date)} · ${e(t.subject)}</small><h3>${e(t.title)}</h3></div><div class="actions"><button class="btn tiny" data-action="edit-task" data-id="${e(t.id)}">수정</button><button class="btn tiny danger" data-action="delete-task" data-id="${e(t.id)}">삭제</button></div></div>`).join('')||'<div class="empty">특정 날짜에 등록한 과제가 없습니다.</div>'}</section></div>`;}
function validPhoto(value){return typeof value==='string'&&value.length<=PHOTO_MAX&&/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(value);}
const layeredProfileTypes = ['girl', 'boy'];

function profileType(child) {
  if (['girl', 'boy', 'none'].includes(child?.avatarType)) return child.avatarType;
  if (validPhoto(child?.photo)) return 'photo';
  if (state.mode === 'demo' && child?.id === 'demo-first') return 'girl';
  if (state.mode === 'demo' && child?.id === 'demo-second') return 'boy';
  return 'none';
}

function profileContent(child, type) {
  if (layeredProfileTypes.includes(type)) {
    return `<span class="studio-avatar-art">${roomView.avatarMarkup(roomData.lookFor(child, type))}</span>`;
  }
  if (type === 'photo') return `<img src="${e(child.photo)}" alt="" draggable="false">`;
  return '';
}

function profileImage(child, container, type = profileType(child)) {
  if (container === 'portrait') return roomScene(child, type);
  return `<span class="${container}${type === 'none' ? ' is-empty' : ''}" aria-hidden="true">${profileContent(child, type)}</span>`;
}

function roomScene(child) {
  return `<span class="portrait room-summary" data-room-summary="${e(child.id)}" aria-hidden="true"></span>`;
}

function renderRoomThumbnails() {
  const ids = new Set(state.children.map(child => child.id));
  for (const id of roomThumbnails.keys()) {
    if (!ids.has(id)) roomThumbnails.delete(id);
  }
  for (const preview of app.querySelectorAll('[data-room-summary]')) {
    const child = state.children.find(entry => entry.id === preview.dataset.roomSummary);
    if (!child) continue;
    const look = roomData.lookFor(child, profileType(child));
    preview.setAttribute('aria-hidden', String(!look.speechOn));
    const key = JSON.stringify(look);
    let cached = roomThumbnails.get(child.id);
    if (cached?.key !== key) {
      cached = { key, art: roomView.summary(look) };
      roomThumbnails.set(child.id, cached);
    }
    preview.append(cached.art);
  }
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

function starBadge(child, label = '별 ') {
  const balance = starBalance(child);
  const amount = balance.toLocaleString('ko-KR');
  return `<span class="star-balance" data-stars="${balance}" role="img" aria-label="${label}${amount}개">
    <span class="star-balance-icon" aria-hidden="true">★</span>
    <span><strong>${amount}</strong>개</span>
  </span>`;
}

function syncBanks() {
  if (!state.mode) return;
  const day = bank.date();
  for (const child of state.children) {
    const key = `${user?.uid ?? 'demo'}/${child.id}`;
    if (pendingBankSettlements.has(key) || !Object.keys(bank.settle(child, day)).length) continue;
    pendingBankSettlements.add(key);
    changeChildRecord(child.id, current => ({ fields: bank.settle(current, day) }))
      .catch(error => console.error(error))
      .finally(() => pendingBankSettlements.delete(key));
  }
}

const bankNumber = number => number.toLocaleString('ko-KR');
const bankDateLabel = day => day.replaceAll('-', '.');

function openBank() {
  const child = selectedChild();
  if (state.view !== 'child' || !child || bankDialog.open) return;
  activeBank = { childId: child.id, mode: state.mode, uid: user?.uid, amount: '', message: '' };
  refreshBank();
  bankDialog.showModal();
  bankDialog.querySelector('#bank-title').focus();
  syncBanks();
}

function closeBank() {
  activeBank = null;
  if (bankDialog.open) bankDialog.close();
}

function refreshBank(force = false) {
  const session = activeBank;
  if (!session) return;
  const child = selectedChild();
  if (state.view !== 'child' || child?.id !== session.childId || state.mode !== session.mode || user?.uid !== session.uid) {
    closeBank();
    return;
  }
  const signature = JSON.stringify([child.name, child.stars, child.starBank, bank.date()]);
  if (!force && session.signature === signature) return;
  session.signature = signature;
  bankWallet.innerHTML = `<span>${e(child.name)} · 쓸 수 있는 별</span> ${starBadge(child, '')}`;
  bankDialog.querySelector('.bank-close').disabled = Boolean(session.busy);
  bankDialog.querySelector('.bank-message').textContent = session.message;

  const saved = bank.ledger(child);
  const product = bank.findProduct(session.productId);
  const closing = saved.accounts.find(account => account.id === session.cancelId);
  bankDialog.querySelector('.bank-intro').hidden = Boolean(product || closing);
  if (product) {
    bankBody.innerHTML = renderBankForm(product, session, child);
    updateBankQuote();
  } else if (closing) {
    bankBody.innerHTML = `
      <section class="bank-confirm" aria-labelledby="bank-screen-title">
        <h3 id="bank-screen-title" tabindex="-1">중도 해지할까요?</h3>
        <p>${bank.findProduct(closing.productId).name}에 넣은 별 <strong>${bankNumber(closing.principal)}개</strong>가 돌아와요. 이자는 0개예요.</p>
        <div class="form-actions">
          <button type="button" class="btn" data-bank-action="back" ${session.busy ? 'disabled' : ''}>계속 저금하기</button>
          <button type="button" class="btn danger" data-bank-action="confirm-cancel" ${session.busy ? 'disabled' : ''}>${session.busy ? '처리 중…' : '해지하기'}</button>
        </div>
      </section>`;
  } else {
    bankBody.innerHTML = renderBankOverview(saved);
  }
}

function renderBankOverview({ accounts, history }) {
  const day = bank.date();
  const scheduledSavings = accounts.filter(account => account.nextDue && account.maturesOn > day);
  const dailyInstallments = scheduledSavings.reduce((total, account) => total + account.installment, 0);
  const productCard = product => `
    <button type="button" class="bank-product" data-bank-action="choose" data-id="${product.id}">
      <span><strong>${product.name}</strong><small>${product.installment ? `매일 별 ${product.installment}개 자동 납입` : '별을 한 번에 맡겨요'}</small></span>
      <span class="bank-rate"><small>월이율</small><strong>${product.rate}%</strong></span>
    </button>`;
  return `
    <section class="bank-section" aria-labelledby="bank-screen-title">
      <h3 id="bank-screen-title" tabindex="-1">내 통장</h3>
      ${scheduledSavings.length ? `<div class="bank-payment-summary">
        <div><strong>하루 자동 납입</strong><small>적금 ${scheduledSavings.length}개 합계</small></div>
        <strong class="bank-payment-amount">별 ${bankNumber(dailyInstallments)}개</strong>
      </div>` : ''}
      ${accounts.length ? `<div class="bank-accounts">${accounts.map(account => {
        const product = bank.findProduct(account.productId);
        const receives = account.principal + (account.missed ? 0 : account.interest);
        return `<article class="bank-account">
          <div><strong>${product.name}</strong><small>만기일 ${bankDateLabel(account.maturesOn)}</small></div>
          ${account.installment
            ? `<p>모은 별 ${bankNumber(account.principal)}개 · ${account.paid}/${account.days}회 납입${account.missed ? ` · <strong>미납 ${account.missed}회</strong>` : ''}</p><progress class="bank-progress" value="${account.paid}" max="${account.days}" aria-label="적금 납입률"></progress>${account.missed ? '<small>만기에 납입한 별을 돌려받아요.</small>' : ''}`
            : `<p>맡긴 별 ${bankNumber(account.principal)}개 · 만기 수령 ${bankNumber(receives)}개</p>`}
          <button type="button" class="btn tiny" data-bank-action="cancel" data-id="${e(account.id)}">중도 해지</button>
        </article>`;
      }).join('')}</div>` : '<p class="bank-empty">아직 가입한 상품이 없어요.</p>'}
    </section>
    <section class="bank-section" aria-labelledby="bank-products-title">
      <h3 id="bank-products-title">은행 상품</h3>
      <div class="bank-products">
        <section class="bank-product-group" aria-labelledby="bank-deposit-title">
          <h4 id="bank-deposit-title">예금</h4>
          <div class="bank-product-list">${bank.products.filter(product => !product.installment).map(productCard).join('')}</div>
        </section>
        <section class="bank-product-group" aria-labelledby="bank-savings-title">
          <h4 id="bank-savings-title">적금</h4>
          <div class="bank-product-list">
            ${bank.products.filter(product => product.installment).map(productCard).join('')}
            <p class="bank-product-placeholder">추가 상품 준비 중</p>
            <p class="bank-product-placeholder">추가 상품 준비 중</p>
          </div>
        </section>
      </div>
    </section>
    ${history.length ? `<section class="bank-section" aria-labelledby="bank-history-title">
      <h3 id="bank-history-title">최근 내역</h3>
      <ul class="bank-history">${history.map(item => `<li><span><strong>${bank.findProduct(item.productId).name} ${item.status === 'matured' ? '만기' : '중도 해지'}</strong>
        <small>${item.status === 'matured' ? '만기일' : '해지일'} ${bankDateLabel(item.day)} · 이자 ${bankNumber(item.interest)}개</small></span>
        <strong>+별 ${bankNumber(item.principal + item.interest)}개</strong></li>`).join('')}</ul>
    </section>` : ''}`;
}

function renderBankForm(product, session, child) {
  const { days, rate, installment } = product;
  const maturity = bankDateLabel(bank.shift(bank.date(), days));
  const disabled = session.busy ? 'disabled' : '';
  const description = installment ? '적금은 별을 매일 조금씩 넣어 모으는 저금이에요.'
    : '예금은 별을 한 번에 맡겼다가, 기간이 끝나면 이자와 함께 돌려받는 저금이에요.';
  return `<form id="bank-open-form" class="bank-confirm" data-id="${product.id}">
    <h3 id="bank-screen-title" tabindex="-1">${product.name} 가입</h3>
    <p>${description}</p>
    <p>월이율 ${rate}% · 단리 · ${maturity} 만기</p>
    ${installment ? `<p>가입하는 날 첫 별 ${installment}개가 빠져나가고, 이후 매일 자동 납입돼요. 하루가 끝날 때까지 별이 부족하면 미납으로 기록돼요. ${days}회를 모두 납입하면 이자를 받아요.</p>`
      : `<label class="field"><span>맡길 별</span><input name="amount" type="number" min="1" max="${starBalance(child)}" step="1" inputmode="numeric" required value="${e(session.amount)}" ${disabled}></label>`}
    <p class="bank-quote" aria-live="polite"></p>
    <p>만기 전에 해지하면 넣은 별만 돌려받아요.</p>
    <div class="form-actions">
      <button type="button" class="btn" data-bank-action="back" ${disabled}>뒤로</button>
      <button type="submit" class="btn primary" ${disabled}>${session.busy ? '가입 중…' : '가입하기'}</button>
    </div>
  </form>`;
}

function updateBankQuote() {
  const form = bankBody.querySelector('#bank-open-form');
  if (!form || !activeBank) return;
  const product = bank.findProduct(form.dataset.id);
  const input = form.elements.amount;
  if (input) activeBank.amount = input.value;
  const terms = bank.quote(product, input?.valueAsNumber);
  const required = product.installment || terms?.principal || 1;
  form.querySelector('[type="submit"]').disabled = activeBank.busy || !terms || starBalance(selectedChild()) < required;
  form.querySelector('.bank-quote').textContent = terms
    ? `만기 예상 별 ${bankNumber(terms.total)}개 · 이자 ${bankNumber(terms.interest)}개`
    : '맡길 별을 입력하면 만기 수령액이 보여요.';
}

async function applyBankAction(action) {
  const session = activeBank;
  if (!session || session.busy) return;
  session.busy = true;
  session.message = '';
  refreshBank(true);
  try {
    const result = await changeChildRecord(session.childId, child => {
      const day = bank.date();
      const settled = bank.settle(child, day);
      const current = { ...child, ...settled };
      const next = action(current, day);
      const fields = { ...settled, ...next.fields };
      if (next.status === 'cancelled') Object.assign(fields, bank.settle({ ...current, ...fields }, day));
      return { ...next, fields };
    });
    if (activeBank !== session) return;
    if (result.status === 'insufficient') {
      session.message = '쓸 수 있는 별이 부족해요.';
    } else if (result.status === 'invalid') {
      session.message = '맡길 별을 다시 확인해 주세요.';
    } else {
      session.productId = session.cancelId = null;
      session.amount = '';
      session.message = {
        opened: '가입했어요. 내 통장에서 확인해 보세요.',
        cancelled: `해지했어요. 넣은 별 ${bankNumber(result.principal ?? 0)}개가 돌아왔어요.`,
        closed: '이미 정산된 상품이에요. 최근 내역을 확인해 주세요.'
      }[result.status];
    }
  } catch (error) {
    console.error(error);
    session.message = '저장하지 못했어요. 연결을 확인한 뒤 다시 시도해 주세요.';
  } finally {
    session.busy = false;
    if (activeBank === session) {
      refreshBank(true);
      bankBody.querySelector('h3')?.focus();
    }
  }
}

bankDialog.addEventListener('click', event => {
  const button = event.target.closest('[data-bank-action]');
  const session = activeBank;
  if (!button || !session || session.busy) return;
  const { bankAction, id } = button.dataset;
  if (bankAction === 'close') return closeBank();
  if (bankAction === 'confirm-cancel') {
    const accountId = session.cancelId;
    return void applyBankAction((child, day) => bank.cancel(child, accountId, day));
  }
  session.productId = bankAction === 'choose' ? id : null;
  session.cancelId = bankAction === 'cancel' ? id : null;
  session.amount = '';
  session.message = '';
  refreshBank(true);
  bankBody.querySelector('h3')?.focus();
});

bankDialog.addEventListener('input', updateBankQuote);
bankDialog.addEventListener('submit', event => {
  event.preventDefault();
  const form = event.target;
  const productId = form.dataset.id;
  const amount = form.elements.amount?.valueAsNumber;
  const id = uid();
  void applyBankAction((child, day) => bank.open(child, { productId, amount, id }, day));
});

bankDialog.addEventListener('cancel', event => {
  event.preventDefault();
  if (!activeBank?.busy) closeBank();
});

bankDialog.addEventListener('close', () => {
  if (!bankDialog.open && state.view === 'child') app.querySelector('[data-action="open-bank"]')?.focus({ preventScroll: true });
});

function openMiniroom() {
  const child = selectedChild();
  if (state.view !== 'child' || !child || miniroomWindow.open) return;
  const frame = document.createElement('iframe');
  frame.title = '아바타와 미니룸 꾸미기';
  frame.allow = 'web-share';
  activeRoom = { childId: child.id, frame, mode: state.mode, uid: user?.uid, editor: null, closing: false };
  miniroomStudio.replaceChildren(frame);
  refreshMiniroom();
  miniroomWindow.showModal();
  miniroomTitle.focus({ preventScroll: true });
  frame.src = 'avatar-lab/index.html?v=26';
}

function closeMiniroom() {
  activeRoom = null;
  miniroomStudio.replaceChildren();
  if (miniroomWindow.open) miniroomWindow.close();
}

async function requestRoomClose() {
  const session = activeRoom;
  if (!session || session.closing) return;
  session.closing = true;
  try {
    if (!session.editor || await session.editor.close()) {
      if (activeRoom === session) closeMiniroom();
    } else notify('저장이 끝난 뒤 미니룸을 닫을 수 있어요.');
  } finally {
    session.closing = false;
  }
}

function roomChild(session) {
  const child = selectedChild();
  if (activeRoom === session && state.view === 'child' && child?.id === session.childId &&
      state.mode === session.mode && user?.uid === session.uid) return child;
}

function refreshMiniroom() {
  const session = activeRoom;
  if (!session) return;
  const child = roomChild(session);
  if (!child) {
    closeMiniroom();
    return;
  }
  miniroomTitle.textContent = `${child.name}의 미니룸`;
  miniroomStars.innerHTML = starBadge(child);
  session.editor?.update(roomData.stateFor(child, profileType(child)));
}

async function changeRoomChild(session, change) {
  if (!roomChild(session)) throw new Error('열린 미니룸을 찾을 수 없습니다.');
  return changeChildRecord(session.childId, child => {
    const bankFields = bank.settle(child, bank.date());
    const current = { ...child, ...bankFields, id: session.childId };
    const result = change(current);
    const fields = { ...bankFields, ...result.fields };
    return {
      status: result.status,
      data: roomData.stateFor({ ...current, ...fields }, profileType(current)),
      fields
    };
  });
}

window.haruStudyRoom = {
  connect(frameWindow) {
    const session = activeRoom;
    if (!session || session.frame.contentWindow !== frameWindow) return null;
    const child = roomChild(session);
    if (!child) return null;
    return {
      initial: roomData.stateFor(child, profileType(child)),
      albumKey: `${session.uid ?? 'demo'}/${child.id}`,
      listen(editor) { if (roomChild(session)) session.editor = editor; },
      close: requestRoomClose,
      async save(patch) {
        const result = await changeRoomChild(session, current => {
          const type = profileType({ ...current, id: session.childId });
          const look = roomData.lookFor(current, type);
          const next = roomData.normalize(roomData.applyPatch(look, patch), current, roomData.defaults(type));
          return { fields: { studioLook: next } };
        });
        return result.data;
      },
      purchase(category, id) {
        return changeRoomChild(session, current => roomData.buy(current, category, id));
      }
    };
  }
};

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
parentPinDialog.addEventListener('close', () => {
  if (!parentPinDialog.open) parentPinDialog.replaceChildren();
});

document.addEventListener('click', async event => {
  const button = event.target.closest('[data-action]');
  if (!button || button.disabled) return;
  const { action, id, date, n, type } = button.dataset;
  if (PARENT_ACTIONS.has(action) && !parentUnlocked) return;
  switch (action) {
    case 'home': if (state.mode) setView('home'); break;
    case 'admin': requestParentAccess(); break;
    case 'change-parent-pin': showParentPinDialog({ changing: true }); break;
    case 'close-parent-pin': parentPinDialog.close(); break;
    case 'child': setView('child', id); break;
    case 'plans': setView('plans', id); break;
    case 'demo': startDemo(); break;
    case 'google': await googleLogin(); break;
    case 'logout': await logout(); break;
    case 'date': selectDate(date, true); break;
    case 'month': monthShift(Number(n)); break;
    case 'week': selectDate(shift(state.date, Number(n))); break;
    case 'today': selectDate(today(), true); break;
    case 'toggle': await toggle(id, date); break;
    case 'add-child': childDialog(); break;
    case 'edit-child': childDialog(id); break;
    case 'open-bank': openBank(); break;
    case 'enter-miniroom': openMiniroom(); break;
    case 'close-miniroom': await requestRoomClose(); break;
    case 'delete-child': await deleteChild(id); break;
    case 'add-task': taskDialog(null, type); break;
    case 'edit-task': taskDialog(id); break;
    case 'delete-task': await deleteTask(id); break;
    case 'close': dialog.close(); break;
  }
});
miniroomWindow.addEventListener('cancel', event => {
  event.preventDefault();
  void requestRoomClose();
});
miniroomWindow.addEventListener('close', () => {
  if (miniroomWindow.open) return;
  activeRoom = null;
  miniroomStudio.replaceChildren();
  miniroomWindow.querySelector('#miniroom-toast').classList.remove('show');
  if (state.view === 'child') app.querySelector('[data-action="enter-miniroom"]')?.focus({ preventScroll: true });
});
let lastToday=today();
function refreshDateBoundary(){const current=today();if(current===lastToday){syncBanks();refreshBank();return;}const wasToday=state.date===lastToday;lastToday=current;if(state.view==='child'&&wasToday)resetDate();if(state.view==='home'||state.view==='child')render();}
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
