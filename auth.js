/* 登入閘：冇正確登入碼不能進入；登入後先接返學生紀錄（本機＋雲端），再開 app */
(function(){
  var KEY = "p5v3_session";
  var gate = document.createElement("div");
  gate.id = "loginGate";
  gate.innerHTML = [
    '<style>',
    '#loginGate{position:fixed;inset:0;z-index:99999;overflow:auto;display:flex;flex-direction:column;',
    '  font-family:"Noto Sans TC","PingFang HK","Microsoft JhengHei",sans-serif;color:#1B2A4A;background:#fff}',
    '#loginGate .lg-hero{background:#1B2A4A;color:#fff;text-align:center;padding:26px 20px 30px;position:relative;flex:0 0 auto}',
    '#loginGate .lg-hero>*:not(.lg-dots){max-width:480px;margin-left:auto;margin-right:auto}',
    '#loginGate .lg-dots{position:absolute;top:14px;left:0;right:0;display:flex;justify-content:space-between;padding:0 18px;pointer-events:none}',
    '#loginGate .lg-dots span{display:flex;gap:10px}',
    '#loginGate .lg-dots i{width:9px;height:9px;border-radius:50%;background:#fff;display:block;opacity:.95}',
    '#loginGate .lg-dots i.red{background:#C8102E}',
    '#loginGate .lg-school{font-size:15px;letter-spacing:.16em;color:#D8DEE9;margin:14px 0 0}',
    '#loginGate .lg-line{width:86px;height:3px;background:#C8102E;border-radius:2px;margin:14px auto 16px}',
    '#loginGate h1{font-family:"Noto Serif TC","Songti TC",serif;font-weight:900;font-size:34px;letter-spacing:.1em;margin:0;color:#fff}',
    '#loginGate .lg-p5{font-size:17px;letter-spacing:.42em;color:#fff;margin:8px 0 0;padding-left:.42em}',
    '#loginGate .lg-card{width:calc(100% - 40px);max-width:430px;box-sizing:border-box;margin:26px auto 0;background:#fff;border:1px solid #E6E0D6;border-radius:22px;padding:28px 22px 24px;text-align:center}',
    '#loginGate .lg-card h2{font-family:"Noto Serif TC","Songti TC",serif;font-weight:700;font-size:23px;margin:0 0 6px;color:#1B2A4A;letter-spacing:.06em}',
    '#loginGate .lg-sub{margin:0 0 20px;color:#7C879B;font-size:14px;letter-spacing:.04em}',
    '#loginGate input{width:100%;box-sizing:border-box;padding:15px 10px;font-size:22px;text-align:center;letter-spacing:.3em;border:1.5px solid #D5DBE4;border-radius:12px;',
    '  background:#fff;color:#1B2A4A;outline:none;font-family:inherit;transition:border-color .2s,box-shadow .2s}',
    '#loginGate input::placeholder{letter-spacing:.24em;color:#A9B2C1;font-size:20px}',
    '#loginGate input:focus{border-color:#1B2A4A;box-shadow:0 0 0 3px rgba(27,42,74,.08)}',
    '#loginGate .lg-btn{width:100%;margin-top:16px;padding:13px;font-size:17px;font-weight:700;letter-spacing:.14em;color:#fff;border:0;border-radius:999px;cursor:pointer;',
    '  background:#1B2A4A;box-shadow:0 8px 18px rgba(27,42,74,.22);font-family:inherit;transition:transform .12s,box-shadow .2s}',
    '#loginGate .lg-btn:hover{box-shadow:0 12px 22px rgba(27,42,74,.28)}',
    '#loginGate .lg-btn:active{transform:translateY(1px) scale(.99)}',
    '#loginGate .lg-err{min-height:20px;margin:10px 0 0;color:#C8102E;font-size:13px}',
    '#loginGate .lg-foot{margin:auto auto 0;padding:28px 20px 26px;text-align:center;flex:0 0 auto;width:100%;max-width:480px}',
    '#loginGate .lg-foot .lg-line{margin:0 auto 16px}',
    '#loginGate .lg-teacher{font-family:"Noto Serif TC","Songti TC",serif;font-weight:700;font-size:22px;letter-spacing:.3em;color:#1B2A4A;padding-left:.3em}',
    '#loginGate .lg-tag{margin:8px 0 0;font-size:13px;color:#8A93A3;letter-spacing:.12em}',
    '@media (max-width:400px){#loginGate h1{font-size:30px}#loginGate .lg-card{width:calc(100% - 32px);padding:24px 18px 20px}}',
    '</style>',
    '<div class="lg-hero">',
      '<div class="lg-dots"><span><i></i><i></i></span><span><i class="red"></i><i></i></span></div>',
      '<div class="lg-school">拔萃男書院附屬小學</div>',
      '<div class="lg-line"></div>',
      '<h1>語文加油站</h1>',
      '<div class="lg-p5">P.5</div>',
    '</div>',
    '<div class="lg-card">',
      '<h2>學生登入</h2>',
      '<p class="lg-sub">請輸入你的登入碼</p>',
      '<input id="loginCode" inputmode="numeric" autocomplete="off" maxlength="8" placeholder="· · · ·" aria-label="登入碼">',
      '<button id="loginBtn" class="lg-btn" type="button">開始練習</button>',
      '<p id="loginErr" class="lg-err" role="alert"></p>',
    '</div>',
    '<div class="lg-foot">',
      '<div class="lg-line"></div>',
      '<div class="lg-teacher">秋老師</div>',
      '<div class="lg-tag">中文專科・寫作</div>',
    '</div>'
  ].join("");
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
    document.body.style.overflow = "";
    loadAndStart();
  }

  document.addEventListener("DOMContentLoaded", function(){
    document.body.appendChild(gate);
    document.body.style.overflow = "hidden";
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
        document.body.style.overflow = "";
        loadAndStart();
        return;
      }
    }
    document.getElementById("loginCode").focus();
  });
})();
