/* 登入閘：冇正確登入碼不能進入；登入後先接返學生紀錄（本機＋雲端），再開 app */
(function(){
  var KEY = "p5v3_session";
  var gate = document.createElement("div");
  gate.id = "loginGate";
  gate.innerHTML = [
    '<style>',
    '#loginGate{position:fixed;inset:0;z-index:99999;overflow:auto;padding:24px;display:flex;align-items:flex-start;justify-content:center;',
    '  font-family:"Noto Sans TC","PingFang HK","Microsoft JhengHei",sans-serif;color:#16324f;',
    '  background-color:#fffaf2;',
    '  background-image:radial-gradient(circle,rgba(93,182,221,.20) 2.2px,transparent 2.6px),radial-gradient(circle,rgba(255,201,94,.28) 2px,transparent 2.4px),radial-gradient(circle,rgba(76,185,138,.16) 1.8px,transparent 2.2px);',
    '  background-size:150px 150px,210px 210px,260px 260px;background-position:0 0,70px 90px,130px 40px}',
    '#loginGate .lg-card{margin:auto;position:relative;width:100%;max-width:400px;background:#fff;border:1px solid #c9ddef;border-radius:30px;padding:34px 28px 26px;',
    '  box-shadow:0 16px 40px rgba(10,42,94,.13);text-align:center;animation:lgIn .5s cubic-bezier(.22,.9,.3,1.1)}',
    '@keyframes lgIn{from{opacity:0;transform:translateY(18px) scale(.97)}to{opacity:1;transform:none}}',
    '#loginGate .lg-school{display:inline-block;margin:0 0 14px;padding:5px 14px;border-radius:999px;background:#dceffb;color:#0a2a5e;font-size:13px;font-weight:700;letter-spacing:.06em}',
    '#loginGate .lg-badge{width:88px;height:88px;margin:0 auto 14px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:42px;',
    '  background:linear-gradient(160deg,#14509e 0%,#0a2a5e 55%,#071a3a 100%);box-shadow:0 12px 26px rgba(10,42,94,.26);position:relative}',
    '#loginGate .lg-badge::after{content:"★";position:absolute;right:-2px;top:-2px;font-size:18px;color:#ffc95e;text-shadow:0 1px 2px rgba(0,0,0,.2)}',
    '#loginGate h1{font-family:"Noto Serif TC","Songti TC",serif;font-weight:900;font-size:27px;margin:0 0 6px;letter-spacing:.08em;color:#0a2a5e}',
    '#loginGate .lg-sub{margin:0 0 22px;color:#5f7285;font-size:15px;line-height:1.7}',
    '#loginGate .lg-field{position:relative}',
    '#loginGate input{width:100%;box-sizing:border-box;padding:16px 14px;font-size:22px;text-align:center;letter-spacing:.32em;border:2px solid #c9ddef;border-radius:16px;',
    '  background:#fbfdff;color:#16324f;outline:none;transition:border-color .2s,box-shadow .2s;font-family:inherit}',
    '#loginGate input::placeholder{letter-spacing:.1em;color:#93a8bd;font-size:16px}',
    '#loginGate input:focus{border-color:#0a2a5e;box-shadow:0 0 0 4px rgba(93,182,221,.22);background:#fff}',
    '#loginGate .lg-btn{width:100%;margin-top:14px;padding:15px;font-size:18px;font-weight:700;letter-spacing:.14em;color:#fff;border:0;border-radius:999px;cursor:pointer;',
    '  background:linear-gradient(160deg,#14509e,#0a2a5e 62%,#071a3a);box-shadow:0 10px 22px rgba(10,42,94,.24);transition:transform .12s,box-shadow .2s;font-family:inherit}',
    '#loginGate .lg-btn:hover{box-shadow:0 14px 26px rgba(10,42,94,.32)}',
    '#loginGate .lg-btn:active{transform:translateY(1px) scale(.99)}',
    '#loginGate .lg-err{min-height:22px;margin:12px 0 0;color:#c23b2e;font-size:14px}',
    '#loginGate .lg-hint{margin:18px 0 0;font-size:13px;color:#7b8ea3;line-height:1.6}',
    '#loginGate .lg-foot{margin:22px 0 0;padding-top:14px;border-top:1px dashed #c9ddef;font-size:13px;color:#7b8ea3;letter-spacing:.08em}',
    '#loginGate .lg-deco{position:absolute;top:-14px;right:-10px;font-size:22px;opacity:.95;transform:rotate(8deg)}',
    '#loginGate .lg-deco2{position:absolute;bottom:-12px;left:-8px;font-size:20px;opacity:.9;transform:rotate(-8deg)}',
    '@media (max-width:420px){#loginGate .lg-card{padding:28px 20px 22px;border-radius:26px}#loginGate h1{font-size:24px}}',
    '</style>',
    '<div class="lg-card">',
      '<span class="lg-deco">✨</span><span class="lg-deco2">★</span>',
      '<div class="lg-school">拔萃男書院附屬小學</div>',
      '<div class="lg-badge">📖</div>',
      '<h1>語文加油站</h1>',
      '<p class="lg-sub">小五中文温習站<br>輸入登入碼，開始今天的小練習</p>',
      '<div class="lg-field"><input id="loginCode" inputmode="numeric" autocomplete="off" maxlength="8" placeholder="輸入登入碼" aria-label="登入碼"></div>',
      '<button id="loginBtn" class="lg-btn" type="button">進 入</button>',
      '<p id="loginErr" class="lg-err" role="alert"></p>',
      '<p class="lg-hint">忘記登入碼？請向秋老師查詢。</p>',
      '<div class="lg-foot">秋老師製作</div>',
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
