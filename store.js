/* ============================================================
   學生紀錄（星星／錯題／寵物）—— 跟登入帳戶，存本機 + Cloudflare 同步
   - 本機：localStorage，key 用登入碼（p5v3_…）
   - 雲端：Worker KV，換機、清瀏覽器都見返
   ============================================================ */
var SYNC_API = "https://p5-board.maggiep5.workers.dev";
var STATE_PREFIX = "p5v3_";

function acct(){ return window.S ? window.S.code : null; }
function petKeyFor(code){ return STATE_PREFIX + "pet_" + code; }
function stateKeyFor(code){ return STATE_PREFIX + "state_" + code; }

function stateCollect(){
  return {
    stars: (typeof stars === "number" ? stars : 0),
    totalStars: (typeof totalStars === "number" ? totalStars : 0),
    starEarned: starEarned || {},
    wrongBook: wrongBook || {},
    pet: pet || null,
    updatedAt: Date.now()
  };
}

var __stateTimer = null;
function stateSave(){
  if (!acct()) return;
  var st = stateCollect();
  try {
    localStorage.setItem(stateKeyFor(acct()), JSON.stringify(st));
    if (st.pet && typeof PET_KEY !== "undefined") {
      localStorage.setItem(PET_KEY, JSON.stringify(st.pet));
    }
  } catch (e) {}
  if (__stateTimer) clearTimeout(__stateTimer);
  __stateTimer = setTimeout(statePush, 1200);
}

function statePush(){
  if (!acct()) return;
  var st = stateCollect();
  fetch(SYNC_API + "/api/state", {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify({code: acct(), name: window.S.name, state: st})
  }).catch(function(){});
}

/* 登入時：先讀本機，再向雲端攞最新；揀累計星星較高嗰份（平手就揀較新） */
function stateFetch(){
  return fetch(SYNC_API + "/api/state?code=" + encodeURIComponent(acct()))
    .then(function(r){ return r.json(); })
    .then(function(d){ return d && d.state ? d.state : null; })
    .catch(function(){ return null; });
}

function stateLoadLocal(){
  try { return JSON.parse(localStorage.getItem(stateKeyFor(acct())) || "null"); }
  catch (e) { return null; }
}

function statePick(a, b){
  var al = a || null, bl = b || null;
  if (!al) return bl;
  if (!bl) return al;
  var at = al.totalStars || 0, bt = bl.totalStars || 0;
  if (bt > at) return bl;
  if (at > bt) return al;
  return ((bl.updatedAt || 0) > (al.updatedAt || 0)) ? bl : al;
}

/* 把 state 寫入本機，等 app 的 initPet() 讀 */
function stateStash(st){
  if (!st) return;
  if (st.pet) {
    try { localStorage.setItem(PET_KEY, JSON.stringify(st.pet)); } catch (e) {}
  }
  if (st.wrongBook) {
    try { localStorage.setItem(STATE_PREFIX + "wrong_" + acct(), JSON.stringify(st.wrongBook)); } catch (e) {}
  }
}
function stateWrongLocal(){
  try { return JSON.parse(localStorage.getItem(STATE_PREFIX + "wrong_" + acct()) || "{}") || {}; }
  catch (e) { return {}; }
}
