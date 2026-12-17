/* 龍虎榜：成績經 ntfy.sh 公開頻道互相廣播，免後台 */
function boardCard(){
  var home = document.getElementById("view-home");
  if(!home || document.getElementById("boardCard")) return;
  var d = document.createElement("div");
  d.id = "boardCard";
  d.style.cssText = "margin:18px 16px 28px;padding:16px;border-radius:16px;background:#f4f8f6;border:1px solid #cfded8";
  d.innerHTML =
    '<h2 style="margin:0 0 6px;font-size:18px;color:#0e5f58">今日龍虎榜</h2>' +
    '<p style="margin:0 0 8px;font-size:13px;color:#5c726c">按正確率排；錯題重練不列入榜。</p>' +
    '<div id="boardList" style="font-size:14px;color:#17332f">載入中……</div>' +
    '<button id="boardRefresh" style="margin-top:10px;padding:8px 14px;border:1px solid #cfded8;background:#fff;border-radius:10px;font-size:14px">更新排行榜</button>';
  home.appendChild(d);
  document.getElementById("boardRefresh").addEventListener("click", renderBoard);
  renderBoard();
}
function submitScore(label, right, total){
  if(!window.S) return;
  var k = "p5v2_submitted_" + window.S.code + "_" + label;
  try{ if(localStorage.getItem(k)) return; localStorage.setItem(k, "1"); }catch(e){}
  var body = [window.S.name, label, right + "/" + total].join("|");
  fetch("https://ntfy.sh/" + BOARD_TOPIC, {method: "POST", body: body}).catch(function(){});
  setTimeout(renderBoard, 800);
}
async function renderBoard(){
  var box = document.getElementById("boardList");
  if(!box) return;
  box.textContent = "載入中……";
  var rows = [];
  try{
    var r = await fetch("https://ntfy.sh/" + BOARD_TOPIC + "/json?poll=1");
    var txt = await r.text();
    txt.split(String.fromCharCode(10)).filter(Boolean).forEach(function(line){
      try{
        var m = JSON.parse(line);
        if(m.event !== "message" || !m.message) return;
        var p = m.message.split("|");
        if(p.length < 3) return;
        var name = p[0], label = p[1], score = p[2];
        if(label === "錯題重練") return;
        var sp = score.split("/").map(Number);
        if(!name || name === "秋老師" || !sp[1]) return;
        rows.push({name: name, label: label, right: sp[0], total: sp[1],
                   pct: Math.round(sp[0] / sp[1] * 100), time: m.time});
      }catch(e){}
    });
  }catch(e){
    box.textContent = "暫時未能連線，請稍後再更新。";
    return;
  }
  if(!rows.length){ box.textContent = "今日仍未有同學提交成績。"; return; }
  var best = {};
  rows.forEach(function(x){
    var key = x.name + "|" + x.label;
    if(!best[key] || x.pct > best[key].pct) best[key] = x;
  });
  var list = Object.values(best).sort(function(a,b){ return b.pct - a.pct || b.time - a.time; }).slice(0, 10);
  box.innerHTML = list.map(function(x, i){
    var medal = ["🥇","🥈","🥉"][i] || (i + 1) + ".";
    var mine = (window.S && x.name === window.S.name) ? ' style="font-weight:700;color:#c2185b"' : "";
    return '<div' + mine + ' style="padding:4px 0">' + medal + " " + x.name + "　" + x.label +
           "　" + x.right + "/" + x.total + "（" + x.pct + "%）</div>";
  }).join("");
}
document.addEventListener("DOMContentLoaded", function(){
  boardCard();
  new MutationObserver(function(){
    var rs = document.querySelectorAll(".result");
    rs.forEach(function(r){
      if(r.dataset.hooked) return;
      r.dataset.hooked = "1";
      var m = (r.textContent || "").match(/答對\s*(\d+)\s*\/\s*(\d+)\s*題/);
      if(m){
        var t = document.getElementById("exerciseTitle");
        var label = (t && t.textContent ? t.textContent : "練習").trim().slice(0, 20);
        submitScore(label, +m[1], +m[2]);
      }
    });
  }).observe(document.body, {childList: true, subtree: true});
});
