/* 登入閘：冇正確登入碼不能進入；登入後先接返學生紀錄（本機＋雲端），再開 app */
(function(){
  var KEY = "p5v3_session";
  var gate = document.createElement("div");
  gate.id = "loginGate";
  gate.style.cssText = "position:fixed;inset:0;z-index:99999;background:#fff;display:flex;align-items:center;justify-content:center;padding:20px;";
  gate.innerHTML =
    '<div style="max-width:380px;width:100%;text-align:center;font-family:inherit">' +
      '<div style="font-size:44px;line-height:1">📘</div>' +
      '<h1 style="font-size:24px;margin:10px 0 4px;color:#0e5f58">語文加油站 · P.5</h1>' +
      '<p style="margin:0 0 16px;color:#5c726c;font-size:15px">請輸入登入碼</p>' +
      '<input id="loginCode" inputmode="numeric" autocomplete="off" placeholder="登入碼" ' +
        'style="width:100%;padding:14px;font-size:20px;text-align:center;border:1px solid #cfded8;border-radius:12px;letter-spacing:2px">' +
      '<button id="loginBtn" style="width:100%;margin-top:12px;padding:14px;font-size:17px;font-weight:700;background:#0e5f58;color:#fff;border:0;border-radius:12px">進入</button>' +
      '<p id="loginErr" style="margin-top:10px;color:#c23b2e;font-size:14px;min-height:20px"></p>' +
    '</div>';

  function startApp(st){
    window.PET_KEY = petKeyFor(window.S.code);
    if (st) {
      stateStash(st);
    } else {
      /* 舊版（v2）紀錄遷移：以前 v2 只存星星／錯題，冇寵物 */
      try {
        var old = JSON.parse(localStorage.getItem("p5v2_" + window.S.code) || "null");
        if (old) {
          st = {stars: old.stars || 0, totalStars: old.stars || 0,
                starEarned: old.starEarned || {}, wrongBook: old.wrongBook || {}, pet: null};
          stateStash(st);
        }
      } catch (e) {}
    }
    window.__bootApp();
    wrongBook = (st && st.wrongBook) ? st.wrongBook : stateWrongLocal();
    updateWrongBadge();
    if (typeof renderBoard === "function") renderBoard();
    if (st) stateSave();
  }

  function loadAndStart(){
    var local = stateLoadLocal();
    var done = false;
    function go(remote){
      if (done) return;
      done = true;
      startApp(statePick(local, remote));
    }
    stateFetch().then(go).catch(function(){ go(null); });
    setTimeout(function(){ go(null); }, 4000);   /* 網絡太慢都要入到（用本機紀錄） */
  }

  function tryLogin(){
    var inp = document.getElementById("loginCode");
    var err = document.getElementById("loginErr");
    var v = (inp.value || "").trim();
    var st = STUDENTS.find(function(x){ return x.code === v; });
    if (!st) { err.textContent = "登入碼不正確，請再試一次。"; return; }
    window.S = {code: st.code, name: st.name};
    try { sessionStorage.setItem(KEY, st.code); } catch (e) {}
    gate.style.display = "none";
    loadAndStart();
  }

  document.addEventListener("DOMContentLoaded", function(){
    document.body.appendChild(gate);
    document.getElementById("loginBtn").addEventListener("click", tryLogin);
    document.getElementById("loginCode").addEventListener("keydown", function(e){
      if (e.key === "Enter") tryLogin();
    });
    var saved = null;
    try { saved = sessionStorage.getItem(KEY); } catch (e) {}
    if (saved) {
      var st0 = STUDENTS.find(function(x){ return x.code === saved; });
      if (st0) {
        window.S = {code: st0.code, name: st0.name};
        gate.style.display = "none";
        loadAndStart();
        return;
      }
    }
    document.getElementById("loginCode").focus();
  });
})();
