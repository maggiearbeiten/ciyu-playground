/* 龍虎榜：Cloudflare Worker + KV（累計星星排名，永久保存） */
var BOARD_API = "https://p5-board.maggiep5.workers.dev";

function boardCard(){
  var home = document.getElementById("view-home");
  if(!home || document.getElementById("boardCard")) return;
  var d = document.createElement("div");
  d.id = "boardCard";
  d.style.cssText = "margin:18px 16px 28px;padding:16px;border-radius:16px;background:#f4f8f6;border:1px solid #cfded8";
  d.innerHTML =
    '<h2 style="margin:0 0 6px;font-size:18px;color:#0e5f58">🏆 累積星星龍虎榜</h2>' +
    '<p style="margin:0 0 8px;font-size:13px;color:#5c726c">按累計星星排；買食物／飾物唔會影響排名。</p>' +
    '<div id="boardList" style="font-size:14px;color:#17332f">載入中……</div>' +
    '<button id="boardRefresh" style="margin-top:10px;padding:8px 14px;border:1px solid #cfded8;background:#fff;border-radius:10px;font-size:14px">更新排行榜</button>';
  home.appendChild(d);
  document.getElementById("boardRefresh").addEventListener("click", renderBoard);
  renderBoard();
}

function submitScore(label, right, total){
  if(!window.S) return;
  var body = {name: window.S.name, label: label, right: right, total: total,
              totalStars: (typeof totalStars === "number" ? totalStars : 0),
              stars: (typeof stars === "number" ? stars : 0)};
  fetch(BOARD_API + "/api/score", {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify(body)
  }).then(function(){ setTimeout(renderBoard, 600); }).catch(function(){});
}

function renderBoard(){
  var box = document.getElementById("boardList");
  if(!box) return;
  box.textContent = "載入中……";
  fetch(BOARD_API + "/api/board")
    .then(function(r){ return r.json(); })
    .then(function(d){
      if(!d || !d.ok){ box.textContent = "排行榜暫時未能載入。"; return; }
      var rows = d.rows || [];
      if(!rows.length){ box.textContent = "仍未有同學提交成績。"; return; }
      box.innerHTML = rows.slice(0, 20).map(function(x, i){
        var medal = ["🥇","🥈","🥉"][i] || (i + 1) + ".";
        var mine = (window.S && x.name === window.S.name) ? ' style="font-weight:700;color:#c2185b"' : "";
        var best = x.best ? "　最佳 " + x.best.pct + "%（" + x.best.label + "）" : "";
        return '<div' + mine + ' style="padding:4px 0">' + medal + " " + x.name +
               "　⭐ " + x.stars + "　" + x.plays + " 次" + best + "</div>";
      }).join("");
    })
    .catch(function(){ box.textContent = "暫時未能連線，請稍後再更新。"; });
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
