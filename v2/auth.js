/* 登入閘：冇輸入正確登入碼不能進入練習 */
(function(){
  var KEY = "p5v2_session";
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
  document.addEventListener("DOMContentLoaded", function(){
    document.body.appendChild(gate);
    var code = document.getElementById("loginCode");
    var err = document.getElementById("loginErr");
    function tryLogin(){
      var v = (code.value || "").trim();
      var st = STUDENTS.find(function(x){ return x.code === v; });
      if(!st){ err.textContent = "登入碼不正確，請再試一次。"; return; }
      window.S = {code: st.code, name: st.name};
      try{ sessionStorage.setItem(KEY, st.code); }catch(e){}
      gate.style.display = "none";
      if(typeof storeLoad === "function") storeLoad();
      if(typeof updateStars === "function") updateStars(false);
      if(typeof updateWrongBadge === "function") updateWrongBadge();
      if(typeof renderBoard === "function") renderBoard();
    }
    document.getElementById("loginBtn").addEventListener("click", tryLogin);
    code.addEventListener("keydown", function(e){ if(e.key === "Enter") tryLogin(); });
    // 已登入過（同一分頁）就唔使再入碼
    var saved = null;
    try{ saved = sessionStorage.getItem(KEY); }catch(e){}
    if(saved){
      var st = STUDENTS.find(function(x){ return x.code === saved; });
      if(st){
        window.S = {code: st.code, name: st.name};
        gate.style.display = "none";
        if(typeof storeLoad === "function") storeLoad();
        if(typeof updateStars === "function") updateStars(false);
        if(typeof updateWrongBadge === "function") updateWrongBadge();
        if(typeof renderBoard === "function") renderBoard();
      }
    }
    code.focus();
  });
})();
