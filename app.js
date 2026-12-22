"use strict";
/* ================= 資料 =================
   每個詞語／成語共六句填充句子：fill、pick、write 加 more 三句，
   填充／選字／寫字每次隨機抽一句（不與上一次相同），重做不會次次一樣。 */
/* ================= 狀態 ================= */
var stars = 0;        /* 可用星星：換食物時扣減 */
var totalStars = 0;   /* 累計星星：答對累積，永不減少，龍虎榜排名用 */
var starEarned = {};
var wrongBook = {};   /* id -> {id,type,lesson,word} */
var currentLesson = "l7";
var currentIdiomUnit = "u5";
var currentSection = "words";  /* 練習來自哪一部分，返回時用 */
var LETTERS = ["A","B","C","D"];

function shuffle(arr){
  var a = arr.slice();
  for(var i=a.length-1;i>0;i--){ var j=Math.floor(Math.random()*(i+1)); var t=a[i];a[i]=a[j];a[j]=t; }
  return a;
}

/* 輪換抽題：記住前四次抽過的題目並避開，題庫足夠時連續做五次不會重複；
   第六次起才會輪回較早的題目，但仍避開前四次。 */
var rotationHistory = {};
function drawRotating(pool, count, key, idFn){
  var hist = rotationHistory[key] || [];
  var fresh = pool.filter(function(item){ return hist.indexOf(idFn(item)) < 0; });
  if(fresh.length < count){
    var last = hist.slice(-count);
    fresh = pool.filter(function(item){ return last.indexOf(idFn(item)) < 0; });
    if(fresh.length < count) fresh = pool.slice();
    hist = last;
  }
  var picked = shuffle(fresh).slice(0, count);
  rotationHistory[key] = hist.concat(picked.map(idFn)).slice(-count * 4);
  return picked;
}
function esc(s){ return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/"/g,"&quot;"); }
function blankHTML(sentence){
  return esc(sentence).replace("＿＿", '<span class="blank">＿＿＿＿</span>');
}
function filledHTML(sentence, word){
  return esc(sentence).replace("＿＿", "<b>" + esc(word) + "</b>");
}

/* 干擾選項：優先同課、長度相若，避免正確答案永遠最長或最短 */
function distractors(item, section, collection, key, count){
  var banned = CONFUSE[item.w] || [];
  var pool = ALL_BY_SECTION[section].filter(function(x){
    return x.w !== item.w && banned.indexOf(x.w) < 0;
  });
  pool.sort(function(a,b){
    var da = Math.abs(a[key].length - item[key].length);
    var db = Math.abs(b[key].length - item[key].length);
    if(da !== db) return da - db;
    var sa = a.collection === collection ? 0 : 1, sb = b.collection === collection ? 0 : 1;
    if(sa !== sb) return sa - sb;
    return Math.random() - 0.5;
  });
  return pool.slice(0, count);
}

/* ================= 星星與錯題簿 ================= */
function updateStars(pop){
  if(typeof stateSave === "function") stateSave();
  document.getElementById("starCount").textContent = totalStars;
  var availEl = document.getElementById("availStarCount");
  if(availEl) availEl.textContent = stars;
  var petStarEl = document.getElementById("petStarCount");
  if(petStarEl) petStarEl.textContent = stars;
  var petTotalEl = document.getElementById("petTotalStarCount");
  if(petTotalEl) petTotalEl.textContent = totalStars;
  document.querySelectorAll(".starNum").forEach(function(el){ el.textContent = totalStars; });
  if(pop){
    var icon = document.getElementById("starIcon");
    icon.classList.remove("pop"); void icon.offsetWidth; icon.classList.add("pop");
  }
}
function updateWrongBadge(){
  if(typeof stateSave === "function") stateSave();
  var n = Object.keys(wrongBook).length;
  var badge = document.getElementById("wrongCountHome");
  badge.textContent = n;
  badge.hidden = n === 0;
}

/* ================= 畫面切換 ================= */
function showView(name){
  document.querySelectorAll("section.view").forEach(function(s){
    s.classList.toggle("active", s.id === "view-" + name);
  });
  window.scrollTo({top:0, behavior:"smooth"});
  if(name === "home") refreshPetOnHome();
}
document.querySelectorAll("[data-go]").forEach(function(btn){
  btn.addEventListener("click", function(){
    var target = btn.getAttribute("data-go");
    if(target === "wrong") startWrong();
    if(target === "renwu") startRenwu();
    if(typeof TOPICS !== "undefined" && TOPICS[target]){ openTopic(target); return; }
    showView(target);
  });
});

/* ================= 課文詞語頁 ================= */
function renderWordsPage(){
  document.querySelectorAll(".lesson-btn[data-lesson]").forEach(function(b){
    b.setAttribute("aria-pressed", b.getAttribute("data-lesson") === currentLesson ? "true" : "false");
  });
  var words = LESSONS[currentLesson].words;
  document.getElementById("wordTable").innerHTML = words.map(function(item){
    return '<div class="row"><span class="w">' + esc(item.w) + '</span><span class="d">' + esc(item.d) +
      '<span class="eg">例：' + filledHTML(item.fill, item.w) + '</span></span></div>';
  }).join("");
  document.querySelectorAll('[data-count="words"]').forEach(function(el){
    el.textContent = "共 " + words.length + " 題";
  });
}
document.querySelectorAll(".lesson-btn[data-lesson]").forEach(function(btn){
  btn.addEventListener("click", function(){
    currentLesson = btn.getAttribute("data-lesson");
    renderWordsPage();
  });
});
document.getElementById("toggleTable").addEventListener("click", function(){
  var table = document.getElementById("wordTable");
  var open = table.hidden;
  table.hidden = !open;
  this.setAttribute("aria-expanded", open ? "true" : "false");
  this.textContent = open ? "收起詞語表" : "查看詞語表";
});
function renderIdiomPage(){
  document.querySelectorAll(".lesson-btn[data-unit]").forEach(function(b){
    b.setAttribute("aria-pressed", b.getAttribute("data-unit") === currentIdiomUnit ? "true" : "false");
  });
  var words = IDIOM_UNITS[currentIdiomUnit].words;
  document.getElementById("idiomTable").innerHTML = words.map(function(item){
    return '<div class="row"><span class="w">' + esc(item.w) + '</span><span class="d">' + esc(item.d) +
      '<span class="eg">例：' + filledHTML(item.fill, item.w) + '</span></span></div>';
  }).join("");
  document.querySelectorAll('[data-count="idiom"]').forEach(function(el){
    el.textContent = "共 " + words.length + " 題";
  });
}
document.querySelectorAll(".lesson-btn[data-unit]").forEach(function(btn){
  btn.addEventListener("click", function(){
    currentIdiomUnit = btn.getAttribute("data-unit");
    renderIdiomPage();
  });
});
document.getElementById("toggleIdiomTable").addEventListener("click", function(){
  var table = document.getElementById("idiomTable");
  var open = table.hidden;
  table.hidden = !open;
  this.setAttribute("aria-expanded", open ? "true" : "false");
  this.textContent = open ? "收起成語表" : "查看成語表";
});
function renderLiangciPage(){
  document.getElementById("liangciTable").innerHTML = LIANGCI.map(function(item){
    return '<div class="row"><span class="w">' + esc(item.w) + '</span><span class="d">' + esc(item.d) + '</span></div>';
  }).join("");
  document.querySelectorAll('[data-count="usage"]').forEach(function(el){
    el.textContent = "共 " + LIANGCI.length + " 題";
  });
}
document.getElementById("toggleLiangciTable").addEventListener("click", function(){
  var table = document.getElementById("liangciTable");
  var open = table.hidden;
  table.hidden = !open;
  this.setAttribute("aria-expanded", open ? "true" : "false");
  this.textContent = open ? "收起量詞表" : "查看量詞表";
});
document.querySelectorAll(".part").forEach(function(btn){
  btn.addEventListener("click", function(){
    var section = btn.getAttribute("data-section");
    startExercise(btn.getAttribute("data-part"), section,
                  section === "idiom" ? currentIdiomUnit :
                  section === "usage" ? "liangci" : currentLesson);
  });
});
document.getElementById("exerciseBack").addEventListener("click", function(){ showView(currentSection); });

/* ================= 練習引擎 ================= */
/* 每個詞語／成語／量詞六句；填充／選字／寫字／選填每次隨機抽一句，
   並避開同一題型前四次抽到的句子，連續做五次句子不會重複。 */
function sentencesOf(item, section){
  var base = section === "usage" ? [item.fill, item.write, item.once]
                                 : [item.fill, item.pick, item.write];
  return base.concat(item.more || []);
}
function drawSentence(item, type, section, collection){
  var pool = sentencesOf(item, section);
  var key = type + "-" + section + "-" + collection + "-" + item.w;
  return drawRotating(pool, 1, key, function(s){ return s; })[0];
}
function makeQuestions(type, section, collection){
  return shuffle(getCollection(section, collection).words.map(function(item){
    return {id:type + "-" + section + "-" + collection + "-" + item.w,
            type:type, section:section, collection:collection, word:item.w,
            sentence:drawSentence(item, type, section, collection)};
  }));
}
function startExercise(type, section, collection){
  currentSection = section === "usage" ? "liangci" : section;
  document.getElementById("exerciseTitle").textContent =
    partInfo(section, type).title + " · " + getCollection(section, collection).title;
  document.getElementById("exerciseLead").textContent = partInfo(section, type).lead;
  showView("exercise");
  runQuiz(document.getElementById("quizMount"), makeQuestions(type, section, collection), {
    again:function(){ startExercise(type, section, collection); },
    backLabel: section === "idiom" ? "返回成語" : section === "usage" ? "返回量詞" : "返回課文詞語",
    back:function(){ showView(section === "usage" ? "liangci" : section); }
  });
}
function startWrong(){
  var questions = shuffle(Object.keys(wrongBook).map(function(k){ return wrongBook[k]; }));
  var mount = document.getElementById("wrongMount");
  if(questions.length === 0){
    mount.innerHTML = '<div class="empty"><p class="big">錯題簿是空的，做得好！</p>' +
      '<p>到「課文詞語」「成語」或「語文運用」做練習，答錯的題目會自動收進來重練。</p></div>';
    return;
  }
  runQuiz(mount, questions, {
    again:startWrong,
    backLabel:"返回首頁",
    back:function(){ showView("home"); },
    isWrong:true
  });
}

function runQuiz(mount, questions, opts){
  var idx = 0, score = 0, newStars = 0;
  var oncePool = shuffle(questions.filter(function(q){ return q.type === "once" || q.kind === "onceWord"; })
                          .map(function(q){ return q.word; }));

  function shell(q, inner){
    mount.innerHTML =
      '<div class="quizbox">' +
        '<div class="qmeta"><span>' + (q.meta || partInfo(q.section, q.type).title) + ' · 第 ' + (idx+1) + ' / ' + questions.length + ' 題</span>' +
        '<span>已答對 ' + score + ' 題</span></div>' +
        '<div class="bar"><i style="width:' + Math.round(idx/questions.length*100) + '%"></i></div>' +
        inner +
        '<div class="feedback" role="status"></div>' +
        '<div class="quizfoot"></div>' +
      '</div>';
  }

  function finish(q, correct, explainHTML, allowStar){
    var fb = mount.querySelector(".feedback");
    if(correct){
      score++;
      var gotStar = false;
      if(allowStar !== false && !starEarned[q.id]){
        starEarned[q.id] = true; addStars(1); newStars++; gotStar = true;
      }
      if(wrongBook[q.id]){ delete wrongBook[q.id]; updateWrongBadge(); }
      fb.className = "feedback show good";
      fb.innerHTML = '<p class="verdict">答對了！' + (gotStar ? " ★ +1" : "") + '</p><p>' + explainHTML + '</p>' +
        petSayHTML("correct");
    } else {
      wrongBook[q.id] = q; updateWrongBadge();
      fb.className = "feedback show bad";
      fb.innerHTML = '<p class="verdict">未答對，正確答案是「' + esc(q.word) + '」。</p><p>' + explainHTML +
                     '這題已收進錯題簿，稍後可以重練。</p>' + petSayHTML("wrong");
    }
    var foot = mount.querySelector(".quizfoot");
    foot.innerHTML = "";
    var next = document.createElement("button");
    next.type = "button"; next.className = "btn primary";
    next.textContent = idx + 1 < questions.length ? "下一題" : "看成績";
    next.addEventListener("click", function(){
      idx++;
      if(idx < questions.length) renderQuestion(); else renderResult();
    });
    foot.appendChild(next);
    next.focus();
  }

  function explainFor(q, item){
    if(q.custom) return q.explainHTML;
    var sentence = q.type === "match" ? null : (q.sentence || item.fill);
    var s = q.section === "usage"
      ? "「" + esc(item.w) + "」是" + esc(item.d)
      : "「" + esc(item.w) + "」的意思是：" + esc(item.d);
    if(sentence) s += "<br>" + filledHTML(sentence, item.w);
    return s;
  }

  /* ---- 1 配對解釋 / 2 詞語填充：選擇題 ---- */
  function renderChoice(q, item){
    var prompt, options, answerText, single = false;
    if(q.section === "usage"){
      if(q.type === "match" && item.pair && Math.random() < 0.5){
        prompt = '<p class="qtext">「<span class="target">' + esc(item.w) + '</span>」可以和哪個詞搭配？</p>' +
                 '<p class="qhint">選出可以和這個量詞組成正確短語的詞。</p>';
        options = shuffle([{text:item.pair, word:item.w}].concat(
          item.matchBad.map(function(n){ return {text:n, word:"-" + n}; })));
      } else if(q.type === "match"){
        prompt = '<p class="qtext">短語「' + esc(item.phrase.replace(item.w, "＿＿")) + '」的空格應填哪個量詞？</p>';
        options = shuffle([item.w].concat(item.bad)).map(function(x){ return {text:x, word:x}; });
      } else {
        var sentence = q.sentence || item.fill;
        prompt = '<p class="qtext">' + blankHTML(sentence) + '</p>' +
                 '<p class="qhint">選出最適合填入空格的量詞。</p>';
        options = shuffle([item.w].concat(item.bad)).map(function(x){ return {text:x, word:x}; });
      }
      shell(q, prompt + '<div class="opts">' +
        options.map(function(opt, i){
          return '<button type="button" class="opt" data-word="' + esc(opt.word) + '">' +
                 '<span class="letter">' + LETTERS[i] + '</span>' + esc(opt.text) + '</button>';
        }).join("") + '</div>');
      mount.querySelectorAll(".opt").forEach(function(btn){
        btn.addEventListener("click", function(){
          var correct = btn.getAttribute("data-word") === q.word;
          mount.querySelectorAll(".opt").forEach(function(b){
            b.disabled = true;
            if(b.getAttribute("data-word") === q.word) b.classList.add("right");
            else if(b === btn) b.classList.add("wrong");
          });
          finish(q, correct, explainFor(q, item));
        });
      });
      return;
    }
    if(q.type === "match"){
      if(Math.random() < 0.5){
        prompt = '<p class="qtext">「<span class="target">' + esc(item.w) + '</span>」的意思是甚麼？</p>';
        options = shuffle([item].concat(distractors(item, q.section, q.collection, "d", 3)))
          .map(function(x){ return {text:x.d, word:x.w}; });
        answerText = item.d; single = true;
      } else {
        prompt = '<p class="qtext">哪個詞語的意思是「' + esc(item.d) + '」？</p>';
        options = shuffle([item].concat(distractors(item, q.section, q.collection, "w", 3)))
          .map(function(x){ return {text:x.w, word:x.w}; });
        answerText = item.w;
      }
    } else {
      prompt = '<p class="qtext">' + blankHTML(q.sentence || item.fill) + '</p>' +
               '<p class="qhint">選出最適合填入空格的詞語。</p>';
      options = shuffle([item].concat(distractors(item, q.section, q.collection, "w", 3)))
        .map(function(x){ return {text:x.w, word:x.w}; });
      answerText = item.w;
    }
    shell(q, prompt + '<div class="opts' + (single ? " single" : "") + '">' +
      options.map(function(opt, i){
        return '<button type="button" class="opt" data-word="' + esc(opt.word) + '">' +
               '<span class="letter">' + LETTERS[i] + '</span>' + esc(opt.text) + '</button>';
      }).join("") + '</div>');
    mount.querySelectorAll(".opt").forEach(function(btn){
      btn.addEventListener("click", function(){
        var correct = btn.getAttribute("data-word") === q.word;
        mount.querySelectorAll(".opt").forEach(function(b){
          b.disabled = true;
          if(b.getAttribute("data-word") === q.word) b.classList.add("right");
          else if(b === btn) b.classList.add("wrong");
        });
        finish(q, correct, explainFor(q, item));
      });
    });
  }

  /* ---- 3 選字 ---- */
  function charPool(item, section){
    var answerChars = item.w.split("");
    var total = answerChars.length >= 4 ? 12 : answerChars.length === 1 ? 8 : 10;
    var need = total - answerChars.length;
    var candidates = [];
    ALL_BY_SECTION[section].forEach(function(x){
      if(x.w === item.w) return;
      x.w.split("").forEach(function(c){
        if(answerChars.indexOf(c) < 0 && candidates.indexOf(c) < 0) candidates.push(c);
      });
    });
    for(var attempt = 0; attempt < 60; attempt++){
      var pool = answerChars.concat(shuffle(candidates).slice(0, need));
      /* 確保選字堆裏拼不出同部的另一個詞語或成語，避免出現第二個答案 */
      var ok = true;
      for(var i = 0; i < ALL_BY_SECTION[section].length && ok; i++){
        var other = ALL_BY_SECTION[section][i].w;
        if(other === item.w) continue;
        var copy = pool.slice(), formable = true;
        for(var j = 0; j < other.length; j++){
          var pos = copy.indexOf(other[j]);
          if(pos < 0){ formable = false; break; }
          copy.splice(pos, 1);
        }
        if(formable) ok = false;
      }
      if(ok) return shuffle(pool);
    }
    return shuffle(answerChars.concat(shuffle(candidates).slice(0, need)));
  }

  function renderPick(q, item){
    var n = item.w.length;
    var pool = charPool(item, q.section);
    var chosen = [];   /* pool index，null 表示空格 */
    for(var i = 0; i < n; i++) chosen.push(null);
    var done = false;

    shell(q,
      '<p class="qtext">' + blankHTML(q.sentence || item.pick) + '</p>' +
      '<p class="qhint">按次序選出句子需要的' + (n === 1 ? "一個字" : n + "個字") + '。點按已選的字可以取消。</p>' +
      '<div class="slots" aria-label="已選的字">' +
        chosen.map(function(_, i){ return '<button type="button" class="slot" data-slot="' + i + '" aria-label="第' + (i+1) + '個字">＿</button>'; }).join("") +
      '</div>' +
      '<div class="charpool">' +
        pool.map(function(c, i){ return '<button type="button" class="charbtn" data-pool="' + i + '">' + esc(c) + '</button>'; }).join("") +
      '</div>' +
      '<div class="quizfoot" style="margin-top:18px">' +
        '<button type="button" class="btn" data-act="clear">清除</button>' +
        '<button type="button" class="btn primary" data-act="check" disabled>檢查答案</button>' +
      '</div>');

    var slotEls = mount.querySelectorAll(".slot");
    var poolEls = mount.querySelectorAll(".charbtn");
    var checkBtn = mount.querySelector('[data-act="check"]');
    var clearBtn = mount.querySelector('[data-act="clear"]');

    function refresh(){
      slotEls.forEach(function(el, i){
        var p = chosen[i];
        el.textContent = p === null ? "＿" : pool[p];
        el.classList.toggle("filled", p !== null);
      });
      poolEls.forEach(function(el, i){
        var used = chosen.indexOf(i) >= 0;
        el.classList.toggle("used", used);
        el.disabled = done || used;
      });
      checkBtn.disabled = done || chosen.indexOf(null) >= 0;
      clearBtn.disabled = done;
    }
    poolEls.forEach(function(el){
      el.addEventListener("click", function(){
        if(done) return;
        var empty = chosen.indexOf(null);
        if(empty < 0) return;
        chosen[empty] = Number(el.getAttribute("data-pool"));
        refresh();
      });
    });
    slotEls.forEach(function(el){
      el.addEventListener("click", function(){
        if(done) return;
        chosen[Number(el.getAttribute("data-slot"))] = null;
        refresh();
      });
    });
    clearBtn.addEventListener("click", function(){
      if(done) return;
      chosen = chosen.map(function(){ return null; });
      refresh();
    });
    checkBtn.addEventListener("click", function(){
      if(done) return;
      done = true;
      var answer = chosen.map(function(p){ return pool[p]; }).join("");
      var correct = answer === item.w;
      slotEls.forEach(function(el, i){
        el.disabled = true;
        el.classList.add(pool[chosen[i]] === item.w[i] ? "right" : "wrong");
      });
      refresh();
      finish(q, correct, explainFor(q, item));
    });
    refresh();
  }

  /* ---- 語文運用：選填挑戰（每個量詞只可用一次） ---- */
  function renderOnce(q, item){
    var done = false;
    shell(q,
      '<p class="qtext">' + blankHTML(q.sentence || item.once) + '</p>' +
      '<p class="qhint">從詞庫選一個量詞填入空格。每個量詞只可用一次，用過的會離開詞庫。詞庫尚餘 ' + oncePool.length + ' 個。</p>' +
      '<div class="charpool">' +
        oncePool.map(function(c){
          return '<button type="button" class="charbtn" data-word="' + esc(c) + '">' + esc(c) + '</button>';
        }).join("") +
      '</div>');
    mount.querySelectorAll(".charbtn").forEach(function(btn){
      btn.addEventListener("click", function(){
        if(done) return;
        done = true;
        var chosenWord = btn.getAttribute("data-word");
        var correct = chosenWord === q.word;
        mount.querySelectorAll(".charbtn").forEach(function(b){
          b.disabled = true;
          if(b.getAttribute("data-word") === q.word){
            b.style.borderColor = "var(--good)"; b.style.background = "var(--good-soft)";
          } else if(b === btn){
            b.style.borderColor = "var(--bad)"; b.style.background = "var(--bad-soft)";
          } else {
            b.classList.add("used");
          }
        });
        /* 正確答案已用過（或已顯示），離開詞庫；選錯的量詞留待之後使用 */
        oncePool = oncePool.filter(function(c){ return c !== q.word; });
        finish(q, correct, explainFor(q, item));
      });
    });
  }

  /* ---- 4 寫字填充 ---- */
  function renderWrite(q, item){
    var hintUsed = false, done = false;
    var isUsage = q.section === "usage";
    shell(q,
      '<p class="qtext">' + blankHTML(q.sentence || item.write) + '</p>' +
      '<p class="defhint">' + (isUsage
        ? '搭配提示：' + esc(item.use) + '（1 個字）'
        : '意思提示：' + esc(item.d) + '（' + item.w.length + ' 個字）') + '</p>' +
      '<div class="write-row">' +
        '<input class="write-input" type="text" autocomplete="off" autocapitalize="off" ' +
          'placeholder="' + (isUsage ? '在這裏寫出量詞' : '在這裏寫出詞語') + '" aria-label="' + (isUsage ? '寫出量詞' : '寫出詞語') + '">' +
        '<button type="button" class="btn primary" data-act="check">檢查答案</button>' +
        '<button type="button" class="btn" data-act="hint">提示</button>' +
      '</div>' +
      '<p class="qhint" data-role="msg" style="margin-top:10px"></p>');

    var input = mount.querySelector(".write-input");
    var checkBtn = mount.querySelector('[data-act="check"]');
    var hintBtn = mount.querySelector('[data-act="hint"]');
    var msg = mount.querySelector('[data-role="msg"]');

    hintBtn.addEventListener("click", function(){
      if(done) return;
      hintUsed = true;
      msg.textContent = isUsage
        ? "提示：想想「" + item.phrase.replace(item.w, "＿＿") + "」這個搭配。用了提示，答對不會得到星星。"
        : "提示：第一個字是「" + item.w[0] + "」。用了提示，答對不會得到星星。";
      input.focus();
    });
    function check(){
      if(done) return;
      var value = input.value.replace(/[\s　，。、「」『』]/g, "");
      if(!value){ msg.textContent = isUsage ? "請先寫出量詞，再按「檢查答案」。" : "請先寫出詞語，再按「檢查答案」。"; input.focus(); return; }
      done = true;
      var accepted = ACCEPT[item.w] || [item.w];
      var correct = accepted.indexOf(value) >= 0;
      input.disabled = true; checkBtn.disabled = true; hintBtn.disabled = true;
      input.classList.add(correct ? "right" : "wrong");
      finish(q, correct, explainFor(q, item), !hintUsed);
    }
    checkBtn.addEventListener("click", check);
    input.addEventListener("keydown", function(e){ if(e.key === "Enter") check(); });
    input.focus();
  }


  /* ---- 專題題目：選填（每詞只可用一次）／單選／多選 ---- */
  function renderCustom(q){
    var prompt = q.promptHTML ||
      ('<p class="qtext">' + blankHTML(q.sentence) + '</p>' +
       (q.hint ? '<p class="qhint">' + esc(q.hint) + '</p>' : ''));
    if(q.kind === "onceWord" && !opts.isWrong){
      var doneOnce = false;
      shell(q, prompt +
        '<p class="qhint">詞庫尚餘 ' + oncePool.length + ' 個。</p>' +
        '<div class="wordpool">' +
          oncePool.map(function(c){
            return '<button type="button" class="wordbtn" data-word="' + esc(c) + '">' + esc(c) + '</button>';
          }).join("") +
        '</div>');
      mount.querySelectorAll(".wordbtn").forEach(function(btn){
        btn.addEventListener("click", function(){
          if(doneOnce) return;
          doneOnce = true;
          var chosenWord = btn.getAttribute("data-word");
          var correct = chosenWord === q.word;
          mount.querySelectorAll(".wordbtn").forEach(function(b){
            b.disabled = true;
            if(b.getAttribute("data-word") === q.word) b.classList.add("right");
            else if(b === btn) b.classList.add("wrong");
            else b.classList.add("used");
          });
          /* 正確答案已用過（或已顯示），離開詞庫；選錯的詞留待之後使用 */
          oncePool = oncePool.filter(function(c){ return c !== q.word; });
          finish(q, correct, explainFor(q, null));
        });
      });
      return;
    }
    if(q.kind === "multi"){
      var chosen = {}, doneMulti = false;
      shell(q, prompt +
        '<div class="methodgrid">' +
          shuffle(q.options).map(function(opt){
            return '<button type="button" class="method-btn" data-opt="' + esc(opt) +
                   '" aria-pressed="false">' + esc(opt) + '</button>';
          }).join("") +
        '</div>' +
        '<div class="quizfoot" style="margin-top:18px">' +
          '<button type="button" class="btn primary" data-act="check-multi" disabled>檢查答案</button>' +
        '</div>');
      var checkBtn = mount.querySelector('[data-act="check-multi"]');
      mount.querySelectorAll(".method-btn").forEach(function(btn){
        btn.addEventListener("click", function(){
          if(doneMulti) return;
          var opt = btn.getAttribute("data-opt");
          if(chosen[opt]) delete chosen[opt]; else chosen[opt] = true;
          btn.setAttribute("aria-pressed", chosen[opt] ? "true" : "false");
          checkBtn.disabled = Object.keys(chosen).length === 0;
        });
      });
      checkBtn.addEventListener("click", function(){
        if(doneMulti) return;
        doneMulti = true;
        var picked = Object.keys(chosen);
        var correct = picked.length === q.answers.length &&
          q.answers.every(function(a){ return chosen[a]; });
        mount.querySelectorAll(".method-btn").forEach(function(btn){
          var opt = btn.getAttribute("data-opt");
          btn.disabled = true;
          if(q.answers.indexOf(opt) >= 0) btn.classList.add("right");
          else if(chosen[opt]) btn.classList.add("wrong");
        });
        checkBtn.disabled = true;
        finish(q, correct, explainFor(q, null));
      });
      return;
    }
    /* 單選（字辨、標點符號、論點；選填題在錯題重練時亦用單選） */
    var answerValue = q.answerValue || q.word;
    shell(q, prompt + '<div class="opts' + (q.single ? " single" : "") + '">' +
      shuffle(q.options).map(function(opt, i){
        return '<button type="button" class="opt" data-word="' + esc(opt) + '">' +
               '<span class="letter">' + LETTERS[i] + '</span>' + esc(opt) + '</button>';
      }).join("") + '</div>');
    mount.querySelectorAll(".opt").forEach(function(btn){
      btn.addEventListener("click", function(){
        var correct = btn.getAttribute("data-word") === answerValue;
        mount.querySelectorAll(".opt").forEach(function(b){
          b.disabled = true;
          if(b.getAttribute("data-word") === answerValue) b.classList.add("right");
          else if(b === btn) b.classList.add("wrong");
        });
        finish(q, correct, explainFor(q, null));
      });
    });
  }

  function renderQuestion(){
    var q = questions[idx];
    if(q.custom){ renderCustom(q); return; }
    var item = findWord(q.section, q.collection, q.word);
    if(q.type === "once" && !opts.isWrong) renderOnce(q, item);
    else if(q.type === "pick") renderPick(q, item);
    else if(q.type === "write") renderWrite(q, item);
    else renderChoice(q, item);
  }

  var bonusGiven = false;
  function renderResult(){
    var total = questions.length;
    var bonus = 0;
    if(score === total && total > 1 && !opts.isWrong && !bonusGiven){
      bonusGiven = true; bonus = 5; addStars(5); newStars += 5;
    }
    var starRow = "";
    for(var i = 0; i < total; i++) starRow += i < score ? "★" : "☆";
    var msg = score === total ? "全部答對，太厲害了！"
            : score >= total * 0.7 ? "做得很好，繼續努力！"
            : questions[0] && questions[0].custom
              ? "不要緊，看看講解再試一次吧！"
            : questions[0] && questions[0].section === "usage"
              ? "不要緊，看看量詞表再試一次吧！"
              : "不要緊，看看詞語表再試一次吧！";
    var wrongN = Object.keys(wrongBook).length;
    mount.innerHTML =
      '<div class="quizbox"><div class="result">' +
        '<p class="big">答對 ' + score + ' / ' + total + ' 題</p>' +
        '<p class="stars" aria-hidden="true">' + starRow + '</p>' +
        '<p>' + msg + (newStars > 0 ? "今次新增 " + newStars + " 顆星星，累計星星共有 " + totalStars + " 顆。" : "") +
          (bonus > 0 ? "（全部答對，額外獎勵 ★ +5）" : "") + '</p>' +
        petSayHTML(score === total ? "full" : score >= total * 0.7 ? "correct" : "wrong") +
        '<div class="quizfoot" style="justify-content:center">' +
          '<button type="button" class="btn primary" data-act="again">再做一次</button>' +
          '<button type="button" class="btn" data-act="back">' + esc(opts.backLabel) + '</button>' +
          (wrongN > 0 && !opts.isWrong
            ? '<button type="button" class="btn coral" data-act="wrong">錯題重練（' + wrongN + ' 題）</button>' : "") +
        '</div>' +
      '</div></div>';
    mount.querySelector('[data-act="again"]').addEventListener("click", opts.again);
    mount.querySelector('[data-act="back"]').addEventListener("click", opts.back);
    var wrongBtn = mount.querySelector('[data-act="wrong"]');
    if(wrongBtn) wrongBtn.addEventListener("click", function(){ startWrong(); showView("wrong"); });
  }

  renderQuestion();
}



/* ================= 語文運用：近義詞、字辨、説明手法、疊詞、標點符號、論證手法、修辭 =================
   工作紙／補工原題照用，再加新題擴大題庫。近義詞、字辨按補充練習紙標籤「補工5／6／7／8」分組，
   組名寫明考哪幾組詞／字；其餘專題標明工作紙編號。
   近義詞與疊詞用選填形式：每詞只可用一次，用過的離開詞庫，情境盡量明顯不混淆。
   説明手法、修辭用多選；論證手法先選論點，再選表達論據的方法。
   排比要有三個或以上結構相同或相似的句子；疊字不是反復。 */
function srcTag(src){ return '<span class="src-tag">' + esc(src) + '</span>'; }
function explainTable(rows){
  return '<div class="wordtable">' + rows.map(function(r){
    return '<div class="row"><span class="w">' + esc(r[0]) + '</span><span class="d">' + esc(r[1]) +
      (r[2] ? '<span class="eg">' + esc(r[2]) + '</span>' : '') + '</span></div>';
  }).join("") + '</div>';
}
function methodCards(rows){
  return '<div class="catgrid">' + rows.map(function(r){
    return '<div class="catcard"><h3>' + esc(r[0]) + '</h3><p>' + esc(r[1]) + '</p>' +
      (r[2] ? '<p class="eg">' + esc(r[2]) + '</p>' : '') + '</div>';
  }).join("") + '</div>';
}
function pickSentence(sentences, key){
  return drawRotating(sentences, 1, key, function(s){ return s; })[0];
}

/* ---------- 近義詞（補工5、補工8） ---------- */
var JINYI_GROUPS = [
  {src:"補工5", title:"「保」字組", words:[
    ["保障","保護使不受侵犯或損害，多指權利、安全和生活。","例：保障權利、保障生活",
     ["政府推出新措施，＿＿弱勢社羣的基本生活，令他們老有所依。","這份保險可以＿＿家人的生活，遇到意外時也有依靠。"]],
    ["保存","使事物繼續存在，不受損壞。","例：保存文物、保存照片",
     ["媽媽把煮好的湯放進雪櫃＿＿，明天加熱再喝。","舊照片的＿＿方法要正確，媽媽把它們放進相簿，留待日後回味。"]],
    ["保護","盡力照顧，使人或事物不受損害。","例：保護眼睛、保護動物",
     ["我們要＿＿眼睛，不要在太暗的地方看書。","郊野公園的職員努力＿＿野生動物，不讓牠們受到傷害。"]],
    ["保持","維持原有的狀態，不改變。","例：保持安靜、保持健康",
     ["在圖書館裏要＿＿安靜，不可以大聲説話。","運動後要多喝水，＿＿身體健康。"]],
    ["保衞","防衞保護，使不受侵犯，多指國家、領土和家園。","例：保衞祖國、保衞邊疆",
     ["士兵誓死＿＿祖國，決不讓敵人踏進領土半步。","古代將軍帶兵守在邊疆，＿＿家園，抵禦外敵入侵。"]]
  ]},
  {src:"補工5", title:"「消」字組", words:[
    ["消暑","消除暑氣，使身體涼快。","例：消暑飲品、吃西瓜消暑",
     ["夏天吃一碗冰涼的綠豆湯，十分＿＿。","媽媽煮了冬瓜湯給我們＿＿，喝完涼快多了。"]],
    ["消滅","使完全不存在。","例：消滅蚊蟲、消滅敵軍",
     ["衞生署派人噴灑藥水，＿＿蚊蟲，防止疾病傳播。","軍隊包圍敵人，決心＿＿入侵的敵軍。"]],
    ["消費","花錢購買東西或使用服務。","例：理性消費、消費券",
     ["我們要理性＿＿，不要因為減價便亂買東西。","這張＿＿券可以在指定商店使用，買日常用品。"]],
    ["消耗","用掉體力、能量或時間。","例：消耗體力、消耗電力",
     ["跑完長跑，他＿＿了大量體力，要好好休息。","這台機器運作時會＿＿大量熱能，要放在通風的地方。"]]
  ]},
  {src:"補工5", title:"「抵」字組", words:[
    ["抵達","到達目的地。","例：抵達車站、抵達目的地",
     ["火車準時＿＿車站，乘客紛紛下車。","我們乘飛機＿＿目的地時，天已經黑了。"]],
    ["抵受","承受得住痛苦或壓力。","例：抵受痛楚、抵受不住誘惑",
     ["面對美味的蛋糕，他＿＿不住誘惑，吃了一大塊。","他咬緊牙關，＿＿着傷口傳來的痛楚。"]],
    ["抵禦","抵擋、防衞外來的侵襲。","例：抵禦入侵、抵禦寒流侵襲",
     ["防風林能＿＿風沙的侵襲，保護農田。","厚厚的玻璃窗能＿＿寒流的侵襲，屋裏仍然温暖。"]],
    ["抵抗","抗拒，不順從；抵擋外來的力量。","例：抵抗誘惑、抵抗病菌",
     ["他認為這個命令不合理，決定＿＿，不肯照做。","身體強壯的人，較能＿＿病菌的侵襲。"]]
  ]},
  {src:"補工8", title:"「調」字組", words:[
    ["協調","使各方面配合得當。","例：協調工作、協調合作",
     ["班長負責＿＿各組之間的合作，讓大家合力完成壁報。","客廳家具的顏色搭配十分＿＿，看起來很舒服。"]],
    ["調解","勸解雙方，解決糾紛。","例：調解糾紛",
     ["老師出面＿＿兩位同學的糾紛，讓他們握手言和。","鄰居因噪音爭吵，管理員前來＿＿，雙方終於達成共識。"]],
    ["調整","改變原有的安排，使更合適。","例：調整時間表、調整高度",
     ["學校＿＿了上課時間表，午休比以前長了十分鐘。","他＿＿了椅子的高度，坐得舒服多了。"]]
  ]},
  {src:"補工8", title:"「擬」字組", words:[
    ["虛擬","不是真實的，假設出來的。","例：虛擬世界、虛擬人物",
     ["這款遊戲裏有一個＿＿世界，玩家可以在裏面建造房屋。","故事中的主角是＿＿人物，並不存在於現實中。"]],
    ["模擬","模仿真實的情況。","例：模擬考試、飛行模擬器",
     ["老師安排了一次＿＿考試，讓我們熟習試卷形式。","飛行員使用飛行＿＿器練習，學習應付突發情況。"]],
    ["草擬","初步寫出文稿。","例：草擬通告、草擬計劃",
     ["秘書先＿＿了一份通告，再交給校長修改。","小組＿＿了活動計劃的初稿，明天再討論細節。"]]
  ]},
  {src:"補工8", title:"「勞」字組", words:[
    ["功勞","對事情作出的貢獻。","例：立下功勞、全隊都有功勞",
     ["這次比賽獲勝，全隊都有＿＿，不是一個人的努力。","他為社區服務多年，立下不少＿＿，深受街坊敬重。"]],
    ["勞損","因過度勞動，身體某部分受損。","例：手腕勞損、腰部勞損",
     ["他長時間打字，手腕出現＿＿，要多做伸展運動。","搬運工人經常彎腰搬重物，容易造成腰部＿＿。"]],
    ["疲勞","身體或精神感到累。","例：感到疲勞、疲勞駕駛",
     ["工作了一整天，爸爸感到十分＿＿，想早點休息。","司機＿＿駕駛十分危險，應該先休息再開車。"]],
    ["不勞而獲","不勞動就得到成果。","例：想不勞而獲",
     ["他想＿＿，天天買彩票，希望不用工作便發達。","世上沒有＿＿的事，成功要靠自己努力。"]]
  ]}
];
function jinyiQuestions(group){
  var words = group.words.map(function(r){ return r[0]; });
  return shuffle(group.words.map(function(r){
    var sentence = pickSentence(r[3], "jinyi-" + r[0]);
    return {id:"jinyi-" + group.src + "-" + r[0], custom:true, kind:"onceWord",
      meta:"近義詞 · " + group.src + " · " + group.title, word:r[0],
      sentence:sentence, options:words,
      hint:"從詞庫選一個詞語填入空格。每個詞語只可用一次，用過的會離開詞庫。",
      explainHTML:"「" + esc(r[0]) + "」：" + esc(r[1]) + "<br>" + filledHTML(sentence, r[0])};
  }));
}

/* ---------- 字辨（補工6、補工7） ---------- */
var ZIBIAN_GROUPS = [
  {src:"補工6", title:"透／誘／秀", chars:[
    ["透","穿過；完全。","常見詞：透過、透明、透氣",
     ["陽光＿＿過窗簾，照進安靜的課室。","這件運動衣＿＿氣又輕便，跑步時穿最舒服。"]],
    ["誘","引導別人做某事，多指不好的事。","常見詞：誘惑、誘使、引誘",
     ["陌生人用糖果＿＿惑小孩，小孩要提高警覺。","廣告常常＿＿使人買下不需要的東西，我們要理性消費。"]],
    ["秀","優秀；美麗。","常見詞：優秀、秀麗、秀氣",
     ["她品學兼優，是班裏最優＿＿的學生。","這裏山清水＿＿，風景如畫，吸引許多遊客。"]]
  ]},
  {src:"補工6", title:"卷／倦／捲／券", chars:[
    ["卷","書本或試卷（名詞）。","常見詞：試卷、書卷",
     ["考試時要先看清楚試＿＿上的題目，才開始作答。","圖書館收藏了許多珍貴的書＿＿，要小心翻閲。"]],
    ["倦","疲累；厭煩。","常見詞：疲倦、厭倦",
     ["他工作了一整天，感到十分疲＿＿，想早點休息。","這本小説情節精彩，我看得一點也不厭＿＿。"]],
    ["捲","把東西彎起來、卷起來（動作）。","常見詞：捲起、捲袖子",
     ["媽媽把海報＿＿起來，放進紙筒裏保存。","他把袖子＿＿起來，準備洗碗。"]],
    ["券","票據、憑證。","常見詞：入場券、獎券",
     ["我們憑入場＿＿進入劇場，觀看話劇表演。","他買了一張獎＿＿，希望能中獎。"]]
  ]},
  {src:"補工6", title:"待／侍／持／恃", chars:[
    ["待","等待；對待別人。","常見詞：等待、待人、期待",
     ["放學後，他在校門口等＿＿媽媽來接他。","她＿＿人有禮，同學都喜歡和她相處。"]],
    ["侍","服侍、照顧別人。","常見詞：侍從、侍候、侍奉",
     ["古代的＿＿從跟隨在皇帝身邊，照顧他的起居。","護士細心＿＿候病人，定時為他們量體温。"]],
    ["持","拿着；保持。","常見詞：堅持、主持、保持",
     ["只要堅＿＿練習，書法一定會進步。","這次活動由班長主＿＿，帶領大家完成任務。"]],
    ["恃","依靠；仗着。","常見詞：仗恃、有恃無恐",
     ["他仗＿＿自己力氣大，常常欺負弱小的同學。","他有＿＿無恐，以為老師不會發現他作弊。"]]
  ]},
  {src:"補工7", title:"忱／枕／沉／冗", chars:[
    ["忱","真誠的心意。","常見詞：熱忱、赤忱",
     ["義工們滿懷熱＿＿，到老人院探望長者。","他以赤＿＿之心服務社會，深受大家敬重。"]],
    ["枕","枕頭；用頭靠着。","常見詞：枕頭、枕着",
     ["睡覺前，媽媽替妹妹放好＿＿頭。","他＿＿着手臂，在書桌上小睡了一會兒。"]],
    ["沉","向下墜；深、重。","常見詞：沉到水底、沉重、沉思",
     ["石頭掉進水裏，慢慢＿＿到水底。","聽到壞消息，他的心情十分＿＿重，一句話也不説。"]],
    ["冗","多餘、繁雜。","常見詞：冗長、冗員",
     ["這篇文章太＿＿長了，刪去多餘的句子會更清楚。","公司精簡人手，裁減＿＿員，節省開支。"]]
  ]},
  {src:"補工7", title:"遼／療／瞭／僚", chars:[
    ["遼","遠。","常見詞：遼闊、遼遠",
     ["草原＿＿闊無邊，一眼望不到盡頭。","他站在山頂，望向＿＿遠的海平線。"]],
    ["療","治療疾病。","常見詞：治療、醫療、療養",
     ["醫生為病人治＿＿，幫助他早日康復。","這間醫院的醫＿＿設備先進，能醫治許多病人。"]],
    ["瞭","明白；遠望。","常見詞：瞭解、瞭望",
     ["看完這本書，我對海洋生物有了更深的＿＿解。","站在＿＿望台上，可以看見整個海港。"]],
    ["僚","一起做事的人；官員。","常見詞：同僚、幕僚",
     ["他和同＿＿合作無間，一起完成工作。","將軍身邊的幕＿＿為他出謀獻策。"]]
  ]},
  {src:"補工7", title:"費／沸／彿／佛", chars:[
    ["費","花費；費用。","常見詞：費用、浪費、學費",
     ["這次旅行的＿＿用不高，我們負擔得起。","我們要節約用水，不可以浪＿＿食水。"]],
    ["沸","水燒開時翻滾。","常見詞：沸騰、沸水",
     ["水燒開了，＿＿騰着冒出大量蒸氣。","媽媽把＿＿水倒進茶壺，沖了一壺香茶。"]],
    ["彿","用在「彷彿」，表示好像。","常見詞：彷彿",
     ["天上的雲朵彷＿＿一隻綿羊，十分可愛。","他的歌聲彷＿＿天籟，令人陶醉。"]],
    ["佛","佛教；佛像。","常見詞：佛像、佛寺、佛教",
     ["寺廟裏供奉着一尊＿＿像，莊嚴肅穆。","這間＿＿寺歷史悠久，每年都有許多人來參觀。"]]
  ]}
];
function zibianQuestions(group){
  var chars = group.chars.map(function(r){ return r[0]; });
  return shuffle(group.chars.map(function(r){
    var sentence = pickSentence(r[3], "zibian-" + r[0]);
    return {id:"zibian-" + group.src + "-" + r[0], custom:true, kind:"choice",
      meta:"字辨 · " + group.src + " · " + group.title, word:r[0],
      sentence:sentence, options:shuffle(chars),
      hint:"選出正確的字，填入空格組成詞語。",
      explainHTML:"「" + esc(r[0]) + "」：" + esc(r[1]) + esc(r[2]) + "。<br>" + filledHTML(sentence, r[0])};
  }));
}

/* ---------- 説明手法（工作紙6） ---------- */
var SHUOMING_METHODS = [
  ["引用説明","引用名言、專家的説話或資料來源，令説明更有説服力。","例：正如俗語所説：「早睡早起身體好。」"],
  ["數字説明","列出具體數字，準確地説明事物的大小、數量或程度。","例：這座橋全長一千二百米，寬三十米。"],
  ["比喻説明","用熟悉的事物作比喻，幫助讀者明白抽象或陌生的事物。","例：心臟就像一個水泵，把血液送到全身。"],
  ["比較説明","把兩種事物放在一起對比，突出各自的特點。","例：夏天的日照較長，冬天的日照較短。"],
  ["舉例説明","舉出實際例子，令説明更具體、容易明白。","例：例如刺蝟、烏龜和變色龍，都有保護自己的方法。"],
  ["分類説明","按特點把事物分成幾類，逐類説明，條理分明。","例：水果可按味道分為甜、酸、酸甜三類。"]
];
var SHUOMING = [
  ["這座橋全長一千二百米，寬三十米，橋面距離水面四十五米。建成之後，每天約有五萬輛車經過這座橋。",
   ["數字説明"],"段落列出橋的長度、闊度、高度和車流量等具體數字，是數字説明。"],
  ["許多動物會用不同方法保護自己。例如，刺蝟遇到危險會蜷成一團，露出尖刺；烏龜會把頭和腳縮進殼裏；變色龍會改變身體顏色，躲避敵人。",
   ["舉例説明"],"段落用「例如」舉出刺蝟、烏龜、變色龍保護自己的方法，是舉例説明。"],
  ["圖書館的書可以分為幾類：故事書放在靠窗的書架，知識類書籍放在中間，漫畫和圖畫書則放在入口附近，方便讀者尋找。",
   ["分類説明"],"段落把圖書館的書分成故事書、知識類書籍、漫畫和圖畫書幾類，是分類説明。"],
  ["談到讀書的好處，古人説：「書中自有黃金屋。」這句話提醒我們，書本裏藏着寶貴的知識，值得我們用心閲讀。",
   ["引用説明"],"段落引用古人的説話「書中自有黃金屋」，是引用説明。"],
  ["我們的心臟就像一個水泵，不停地把血液送到身體各處；血管則像一條條管道，讓血液流遍全身。",
   ["比喻説明"],"段落把心臟比作水泵、血管比作管道，是比喻説明。"],
  ["夏天和冬天很不同：夏天的日照時間較長，天氣炎熱；冬天的日照時間較短，天氣寒冷。人們在夏天穿短袖，冬天卻要穿厚外套。",
   ["比較説明"],"段落把夏天和冬天在日照、天氣和衣着方面對比，是比較説明。"],
  ["這棵樹高約二十米，比旁邊三層樓的房子還要高；它的樹幹直徑約一米，要三個小朋友手牽手才抱得住。",
   ["數字説明","比較説明"],"段落列出樹高和樹幹直徑等數字，是數字説明；又把樹和三層樓的房子對比，是比較説明。"],
  ["水果可以按味道分為三類：甜的水果，例如香蕉和芒果；酸的水果，例如檸檬和青蘋果；酸甜的水果，例如橙子和菠蘿。",
   ["分類説明","舉例説明"],"段落把水果按味道分為三類，是分類説明；每一類又舉出例子，是舉例説明。"],
  ["專家指出，兒童每天應睡九至十一小時。正如俗語所説：「早睡早起身體好。」充足睡眠有助學習和成長。",
   ["數字説明","引用説明"],"段落列出「九至十一小時」的具體數字，是數字説明；又引用俗語，是引用説明。"],
  ["互聯網像一張巨大的蜘蛛網，把世界各地的人連接起來。例如，我們可以即時和外國朋友通話，也可以上網查閲資料。",
   ["比喻説明","舉例説明"],"段落把互聯網比作蜘蛛網，是比喻説明；又用「例如」舉出上網通話和查資料的例子，是舉例説明。"]
];
function shuomingQuestions(){
  var picked = drawRotating(SHUOMING, 6, "shuoming", function(r){ return r[0]; });
  return shuffle(picked.map(function(r){ var i = SHUOMING.indexOf(r);
    return {id:"shuoming-" + i, custom:true, kind:"multi",
      meta:"説明手法 · 工作紙6", word:r[1].join("、"),
      promptHTML:'<div class="passage">' + esc(r[0]) + '</div>' +
        '<p class="qtext">這段文字用了哪種説明手法？（可以多選）</p>',
      options:SHUOMING_METHODS.map(function(m){ return m[0]; }), answers:r[1],
      explainHTML:esc(r[2])};
  }));
}

/* ---------- 疊詞（工作紙7） ---------- */
var DIECI_SETS = [
  {src:"工作紙7", title:"AA 疊詞", intro:"AA 疊詞由兩個相同的字組成，例如「涼涼」「徐徐」。",
   words:[
    ["涼涼","有點涼快。","例：涼涼的風",
     ["清風吹過臉頰，＿＿的，十分舒服。","秋天的晚上有點＿＿，出門要多穿一件外套。"]],
    ["楚楚","柔弱可憐的樣子。","例：楚楚可憐",
     ["小狗淋濕了全身，＿＿可憐地望着主人。","她眼泛淚光，＿＿可憐的樣子令人心軟。"]],
    ["徐徐","慢慢地。","例：徐徐升起",
     ["太陽＿＿升起，天空漸漸亮起來。","微風＿＿吹來，樹葉輕輕搖動。"]],
    ["重重","一層又一層；深深地。","例：重重困難",
     ["他克服＿＿困難，終於完成了夢想。","山路被＿＿雲霧包圍，看不清前方。"]],
    ["綿綿","連續不斷。","例：細雨綿綿、情意綿綿",
     ["春天細雨＿＿，下個不停。","她對家人的情意＿＿，常常寫信回家。"]]
   ]},
  {src:"工作紙7", title:"ABB 疊詞（一）", intro:"ABB 疊詞由一個字加兩個相同的字組成，例如「熱騰騰」「急匆匆」。",
   words:[
    ["氣昂昂","精神振奮，神氣十足。","例：雄赳赳，氣昂昂",
     ["運動員＿＿地走進運動場，準備比賽。","他穿上新制服，＿＿地站在隊伍前面。"]],
    ["黑漆漆","非常黑。","例：黑漆漆的山洞",
     ["山洞裏＿＿的，甚麼也看不見。","停電之後，整條街道＿＿，伸手不見五指。"]],
    ["眼巴巴","急切盼望的樣子。","例：眼巴巴地等",
     ["弟弟＿＿地望着蛋糕，等媽媽切給他吃。","她＿＿地等着朋友回來，望了又望。"]],
    ["熱騰騰","熱氣上升，形容食物很熱。","例：熱騰騰的湯",
     ["媽媽端來一碗＿＿的湯，香氣四溢。","剛出爐的麵包＿＿的，令人垂涎。"]],
    ["雄赳赳","威武雄壯。","例：雄赳赳的士兵",
     ["士兵們＿＿地列隊，步伐整齊。","公雞＿＿地站在籬笆上，高聲啼叫。"]],
    ["急匆匆","十分匆忙。","例：急匆匆地趕路",
     ["他＿＿地跑出家門，怕趕不上校車。","護士＿＿地推着病牀，送病人到手術室。"]],
    ["甜絲絲","味道甜；心裏感到甜美。","例：甜絲絲的糖水",
     ["這碗糖水＿＿的，很好喝。","聽到老師的稱讚，她心裏＿＿的。"]],
    ["光禿禿","沒有毛髮、樹葉或裝飾。","例：光禿禿的山頭",
     ["山上的樹被砍光了，只剩下＿＿的山頭。","冬天來了，樹枝＿＿的，一片葉子也沒有。"]]
   ]},
  {src:"工作紙7", title:"ABB 疊詞（二）", intro:"ABB 疊詞由一個字加兩個相同的字組成，例如「毛茸茸」「金燦燦」。",
   words:[
    ["毛茸茸","毛多而柔軟。","例：毛茸茸的小狗",
     ["小狗＿＿的，抱起來十分温暖。","這隻＿＿的小貓最喜歡曬太陽。"]],
    ["圓滾滾","圓而胖。","例：圓滾滾的肚子",
     ["熊貓＿＿的，走起路來搖搖擺擺。","嬰兒的臉＿＿的，十分可愛。"]],
    ["酸溜溜","味道酸。","例：酸溜溜的檸檬",
     ["這杯檸檬水＿＿的，喝一口便皺起眉頭。","青蘋果＿＿的，還未成熟。"]],
    ["慢吞吞","動作緩慢。","例：慢吞吞地走",
     ["烏龜＿＿地爬着，半天才走了一小段路。","他做事＿＿的，常常要別人催促。"]],
    ["白皚皚","一片潔白。","例：白皚皚的雪",
     ["山頂鋪滿＿＿的雪，像戴了一頂白帽子。","下雪之後，田野一片＿＿，十分美麗。"]],
    ["紅艷艷","紅得鮮艷。","例：紅艷艷的花",
     ["花園裏開滿＿＿的玫瑰，十分奪目。","她穿了一條＿＿的裙子，在人羣中很顯眼。"]],
    ["黃澄澄","黃得發亮。","例：黃澄澄的稻穗",
     ["秋天到了，田裏的稻穗＿＿的，一片豐收景象。","樹上掛滿＿＿的橙子，令人垂涎。"]],
    ["金燦燦","金光閃閃。","例：金燦燦的獎杯",
     ["他捧着＿＿的獎杯，笑得合不攏嘴。","夕陽照在海面上，海水＿＿的，像鋪滿了金子。"]]
   ]}
];
function dieciQuestions(set){
  var words = set.words.map(function(r){ return r[0]; });
  return shuffle(set.words.map(function(r){
    var sentence = pickSentence(r[3], "dieci-" + r[0]);
    return {id:"dieci-" + r[0], custom:true, kind:"onceWord",
      meta:"疊詞 · 工作紙7 · " + set.title, word:r[0],
      sentence:sentence, options:words,
      hint:"從詞庫選一個疊詞填入空格。每個疊詞只可用一次，用過的會離開詞庫。",
      explainHTML:"「" + esc(r[0]) + "」：" + esc(r[1]) + "<br>" + filledHTML(sentence, r[0])};
  }));
}

/* ---------- 標點符號（工作紙7） ---------- */
var BIAODIAN_METHODS = [
  ["破折號 ——","表示解釋説明或聲音延長，也可用於歇後語停頓。","例：他是我們的新班長——一個樂於助人的同學。"],
  ["省略號 ……","表示話未説完、列舉的省略，或説話停頓斷續。","例：水果攤上有蘋果、香蕉、橙子……種類十分豐富。"],
  ["分號 ；","用在並列的分句之間，停頓比逗號長、比句號短。","例：春天百花盛開；夏天綠樹成蔭；秋天果實纍纍。"]
];
var BIAODIAN = [
  ["他是我們的新班長＿＿一個做事認真、樂於助人的同學。","破折號","破折號用來解釋説明「新班長」是怎樣的人。"],
  ["「嗚＿＿」火車鳴着笛，慢慢駛進車站。","破折號","破折號表示火車鳴笛的聲音延長。"],
  ["這就是我最喜歡的運動＿＿游泳。","破折號","破折號用來解釋説明最喜歡的運動是游泳。"],
  ["這就是我最喜歡的地方＿＿圖書館。","破折號","破折號引出解釋，説明最喜歡的地方是圖書館。"],
  ["水果攤上有蘋果、香蕉、橙子、葡萄＿＿種類十分豐富。","省略號","列舉的水果還有很多，用省略號表示列舉的省略。"],
  ["他低聲説：「對不起，我不是故意的，我＿＿」話未説完便哭了起來。","省略號","話未説完就停下來，用省略號。"],
  ["媽媽買了文具、書本、玩具＿＿裝滿了一大袋。","省略號","列舉的東西還未説完，用省略號表示省略。"],
  ["她結結巴巴地説：「你＿＿你真的要走嗎？」","省略號","説話停頓斷續，用省略號。"],
  ["春天百花盛開，鳥語花香；夏天綠樹成蔭，蟬聲陣陣＿＿秋天果實纍纍，稻穀金黃；冬天白雪紛飛，銀裝素裹。","分號","幾個並列的分句之間，用分號分隔。"],
  ["哥哥喜歡在清晨跑步，鍛煉身體；姐姐喜歡在黃昏游泳，放鬆心情＿＿弟弟喜歡在週末踢足球，結交朋友。","分號","三個並列的分句之間，用分號分隔。"],
  ["讀書使人明智，增長知識；運動使人健康，強健體魄＿＿音樂使人快樂，陶冶性情。","分號","三個並列的分句之間，用分號分隔。"],
  ["這本書內容豐富，故事吸引；插圖精美，色彩鮮艷＿＿文字生動有趣，值得一讀。","分號","並列的分句之間，用分號分隔。"]
];
function biaodianQuestions(){
  var options = ["破折號 ——","省略號 ……","分號 ；"];
  var picked = [];
  ["破折號","省略號","分號"].forEach(function(kind){
    var pool = BIAODIAN.filter(function(r){ return r[1] === kind; });
    picked = picked.concat(drawRotating(pool, 3, "biaodian-" + kind, function(r){ return r[0]; }));
  });
  return shuffle(picked.map(function(r){ var i = BIAODIAN.indexOf(r);
    var answer = options.filter(function(o){ return o.indexOf(r[1]) === 0; })[0];
    return {id:"biaodian-" + i, custom:true, kind:"choice",
      meta:"標點符號 · 工作紙7", word:r[1],
      sentence:r[0], options:shuffle(options), answerValue:answer,
      hint:"選出最適合填入空格的標點符號。",
      explainHTML:esc(r[2])};
  }));
}

/* ---------- 論證手法（工作紙8） ---------- */
var LUNZHENG_METHODS = [
  ["論點","作者要證明或主張的看法，通常在段落開頭或結尾出現。","例：「我們應該養成閲讀習慣」就是論點。"],
  ["論據","用來支持論點的理由、事例或資料。","例：舉出事例、引用名言，都是論據。"],
  ["正反論證","從正面和反面兩方面講道理，令論證更全面。","例：用得好有好處，用得不好有壞處。"],
  ["舉例論證","舉出實際事例來證明論點。","例：舉出小明堅持練習後進步的事例。"],
  ["引用論證","引用名言、俗語或權威的説法來支持論點。","例：古人説：「讀萬卷書，行萬里路。」"],
  ["比喻論證","用比喻來講道理，令抽象的道理容易明白。","例：學習就像登山，要一步一步走。"]
];
var LUNZHENG = [
  {text:"只要堅持練習，任何技能都可以進步。小明起初連一個音階也彈不好，每天練習半小時，半年後已能在台上表演。姐姐學游泳時怕水，堅持每星期練習，現在已游得很快。",
   point:"堅持練習，技能可以進步",
   pointOptions:["堅持練習，技能可以進步","小明彈琴彈得很好","游泳很難學","每天練習半小時最合適"],
   methods:["舉例論證"],
   explain:"論點是「堅持練習，技能可以進步」；段落舉出小明學琴和姐姐學游泳的事例來證明，是舉例論證。"},
  {text:"讀書能增長知識。正如古人所説：「讀萬卷書，行萬里路。」書本讓我們認識世界，開闊眼界，所以我們應該養成閲讀習慣。",
   point:"我們應該養成閲讀習慣，增長知識",
   pointOptions:["我們應該養成閲讀習慣，增長知識","古人喜歡讀書，也喜歡到處旅行","書本的價錢越來越貴","旅行比讀書更能增長知識"],
   methods:["引用論證"],
   explain:"論點是「我們應該養成閲讀習慣，增長知識」；段落引用古人的説話來支持，是引用論證。"},
  {text:"使用手機學習有利也有弊。用得好，可以查資料、學新知識；用得不好，會沉迷遊戲，影響學習。因此我們要自律，控制使用時間。",
   point:"使用手機學習要自律，控制時間",
   pointOptions:["使用手機學習要自律，控制時間","手機遊戲十分好玩，令人沉迷","查資料一定要用手機才方便","學生完全不應該使用手機學習"],
   methods:["正反論證"],
   explain:"論點是「使用手機學習要自律，控制時間」；段落從用得好和用得不好兩方面講，是正反論證。"},
  {text:"學習就像登山，不能一步登天。起步時山路平坦，越往上越陡峭；只要一步一步走，不半途放棄，終能到達山頂，看見美麗風景。學習也是這樣，要循序漸進，堅持到底。",
   point:"學習要循序漸進，堅持到底",
   pointOptions:["學習要循序漸進，堅持到底","登山是一項危險的運動","山頂的風景最美麗","學習比登山容易"],
   methods:["比喻論證"],
   explain:"論點是「學習要循序漸進，堅持到底」；段落把學習比作登山來講道理，是比喻論證。"},
  {text:"誠實是做人的基本品格。古人説：「人而無信，不知其可也。」小華拾到錢包後交給老師，得到大家信任，朋友都願意和他合作。由此可見，誠實能贏得信任。",
   point:"誠實是基本品格，能贏得信任",
   pointOptions:["誠實是基本品格，能贏得信任","拾到錢包要立刻交給老師處理","古人説話很有道理，值得學習","與朋友合作比誠實更重要"],
   methods:["舉例論證","引用論證"],
   explain:"論點是「誠實是基本品格，能贏得信任」；段落引用古人的説話，是引用論證，又舉出小華拾到錢包的事例，是舉例論證。"},
  {text:"參加課外活動對學生有好處，但也要適可而止。適當參加能學新技能，例如小美學畫畫後觀察力進步；但參加太多，功課和休息時間不足，反而影響成績。所以要按自己的時間選擇活動。",
   point:"要按自己的時間，適當選擇課外活動",
   pointOptions:["要按自己的時間，適當選擇課外活動","學畫畫能令觀察力明顯進步","課外活動參加得越多，成績便越好","學生不應該參加任何課外活動"],
   methods:["正反論證","舉例論證"],
   explain:"論點是「要按自己的時間，適當選擇課外活動」；段落從適當參加和參加太多兩方面講，是正反論證，又舉出小美學畫畫的事例，是舉例論證。"},
  {text:"時間十分寶貴，要好好珍惜。俗語説：「一寸光陰一寸金。」時間像流水一樣，一去不回，我們不應把時間浪費在無意義的事情上。",
   point:"時間寶貴，要好好珍惜",
   pointOptions:["時間寶貴，要好好珍惜","金子十分貴重","流水一去不回","俗語説話很有道理"],
   methods:["引用論證","比喻論證"],
   explain:"論點是「時間寶貴，要好好珍惜」；段落引用俗語，是引用論證，又把時間比作流水，是比喻論證。"}
];
function lunzhengQuestions(){
  var qs = [];
  var picked = drawRotating(LUNZHENG, 4, "lunzheng", function(r){ return r.text; });
  picked.forEach(function(r){ var i = LUNZHENG.indexOf(r);
    qs.push({id:"lunzheng-point-" + i, custom:true, kind:"choice", single:true,
      meta:"論證手法 · 工作紙8", word:r.point,
      promptHTML:'<div class="passage">' + esc(r.text) + '</div>' +
        '<p class="qtext">第一步：這段文字的論點是甚麼？</p>',
      options:shuffle(r.pointOptions), answerValue:r.point,
      explainHTML:esc(r.explain)});
    qs.push({id:"lunzheng-method-" + i, custom:true, kind:"multi",
      meta:"論證手法 · 工作紙8",
      word:r.methods.join("、"),
      promptHTML:'<div class="passage">' + esc(r.text) + '</div>' +
        '<p class="qtext">第二步：這段文字用了哪種方法表達論據？（可以多選）</p>',
      options:["正反論證","舉例論證","引用論證","比喻論證"], answers:r.methods,
      explainHTML:esc(r.explain)});
  });
  return qs;
}

/* ---------- 修辭（工作紙9） ---------- */
var XIUCI_METHODS = [
  ["明喻","本體、喻詞、喻體都出現，常用「像、如、彷彿」等喻詞。","例：她的笑容像春天的陽光一樣温暖。"],
  ["暗喻","本體和喻體都出現，但不用「像」等喻詞，常用「是、成為」連接。","例：書本是開啟知識寶庫的鑰匙。"],
  ["借喻","只出現喻體，本體和喻詞都不出現，直接用喻體代替本體。","例：天上的銀盤升起來了。（銀盤指月亮）"],
  ["設問","自己提出問題，自己回答，引起讀者注意。","例：甚麼是勇敢？勇敢就是明知害怕，仍然做正確的事。"],
  ["反問","只問不答，答案就在問句之中，語氣比直説更強烈。","例：我們怎能因為一次失敗就放棄夢想呢？"],
  ["疑問","真的提出問題，自己不知道答案，等待別人回答。","例：你明天會不會參加學校的旅行？"],
  ["排比","三個或以上結構相同或相似的句子或詞組，排列在一起。","例：他愛讀書，愛畫畫，愛唱歌。"],
  ["擬人","把事物當作人來寫，賦予人的動作、感情或説話。","例：小河唱着歌兒向前走去。"],
  ["連續反復","相同的詞語或句子連續重複出現，中間不隔其他內容。","例：快跑，快跑，火車就要開出了！"],
  ["間隔反復","相同的詞語或句子重複出現，中間隔着其他詞語或句子。","例：春天來了，花兒開了，春天來了，鳥兒唱了。"]
];
var XIUCI = [
  ["她的笑容像春天的陽光一樣温暖。",["明喻"],
   "句中有本體「笑容」、喻詞「像」、喻體「陽光」，是明喻。"],
  ["書本是開啟知識寶庫的鑰匙。",["暗喻"],
   "句中有本體「書本」和喻體「鑰匙」，用「是」連接，不用喻詞，是暗喻。"],
  ["夜幕低垂，天上的銀盤慢慢升起來，照亮了大地。",["借喻"],
   "句中只出現喻體「銀盤」指月亮，本體和喻詞都不出現，是借喻。"],
  ["甚麼是勇敢？勇敢就是明知害怕，仍然去做正確的事。",["設問"],
   "作者自己提出問題，又自己回答，是設問。"],
  ["我們怎能因為一次失敗，就放棄自己的夢想呢？",["反問"],
   "句中只問不答，答案是「不能放棄」，語氣強烈，是反問。"],
  ["你明天會不會參加學校的旅行？",["疑問"],
   "説話的人真的不知道答案，提出問題等待回答，是疑問。"],
  ["他愛讀書，愛畫畫，愛唱歌，課餘生活十分豐富。",["排比"],
   "「愛讀書、愛畫畫、愛唱歌」是三個結構相同的詞組排列在一起，是排比。"],
  ["小河彎彎地流着，唱着歌兒向前走去。",["擬人"],
   "小河會「唱歌、走路」，是擬人。「彎彎」是疊字，不是反復。"],
  ["快跑，快跑，火車就要開出了！",["連續反復"],
   "「快跑」連續重複出現，中間不隔其他內容，是連續反復。"],
  ["春天來了，花兒開了，春天來了，鳥兒唱了。",["間隔反復"],
   "「春天來了」重複出現，中間隔着其他句子，是間隔反復。"],
  ["她的歌聲像清泉，像微風，像晨光，令人心曠神怡。",["明喻","排比"],
   "歌聲「像清泉、像微風、像晨光」，有喻詞「像」，是明喻；三個「像……」結構相同，是排比。"],
  ["月亮是夜空的眼睛，靜靜地看着大地。",["暗喻","擬人"],
   "月亮「是」眼睛，本體和喻體都出現，不用喻詞，是暗喻；月亮會「看」，是擬人。"],
  ["誰給我們食物？是農夫。誰給我們知識？是老師。誰給我們温暖？是家人。",["設問","排比"],
   "每組都是自問自答，是設問；三組結構相同排列在一起，是排比。"],
  ["難道我們不應該珍惜時間嗎？難道我們不應該努力學習嗎？",["反問"],
   "兩句都是只問不答，答案在問句之中，語氣強烈，是反問。"]
];
function xiuciQuestions(){
  var picked = drawRotating(XIUCI, 10, "xiuci", function(r){ return r[0]; });
  return shuffle(picked.map(function(r){ var i = XIUCI.indexOf(r);
    return {id:"xiuci-" + i, custom:true, kind:"multi",
      meta:"修辭 · 工作紙9", word:r[1].join("、"),
      promptHTML:'<div class="passage">' + esc(r[0]) + '</div>' +
        '<p class="qtext">這句用了哪種修辭手法？（可以多選）</p>' +
        '<p class="qhint">留意：排比要有三個或以上；疊字不是反復。</p>',
      options:XIUCI_METHODS.map(function(m){ return m[0]; }), answers:r[1],
      explainHTML:esc(r[2])};
  }));
}


/* ---------- 題庫擴充：工作紙／補工原題照用，再加新題，數量足夠輪住做五次 ----------
   近義詞、字辨、疊詞每詞／字由兩句增至五句；量詞每詞由四句增至六句；
   説明手法題庫三十段、標點符號四十五題、論證手法二十段、修辭五十句。
   每次只抽一部分，輪換邏輯避開前四次抽過的題目，連續做五次不會重複。 */
var JINYI_EXTRA = {"保障": ["公司為職員提供醫療＿＿，令他們看病時有依靠。", "政府推行社會＿＿計劃，令市民退休後生活有依靠。", "這項制度為勞工提供基本＿＿，僱主不可以無故欠薪。"], "保存": ["這批古籍的＿＿方法要正確，要放在恒温室裏，防止受潮。", "相片的＿＿方法要正確，不可以放在潮濕的地方。", "這罐食物的＿＿期限只有一個月，過期便不可以吃。"], "保護": ["我們要參與環境＿＿活動，不亂拋垃圾。", "游泳時戴泳鏡，可以＿＿眼睛，免受池水刺激。", "村民合力＿＿這棵百年大樹，不讓人砍伐。"], "保持": ["我們看平板電腦時，要＿＿最少五十厘米的距離。", "比賽落後時，隊長提醒大家＿＿冷靜，不要自亂陣腳。", "他多年來＿＿早睡早起的習慣，身體十分健康。"], "保衞": ["將軍帶領士兵勇往直前，奮不顧身地＿＿國土。", "邊防戰士打了一場邊疆＿＿戰，擊退入侵的敵軍。", "古代士兵駐守城牆，＿＿城池，抵禦敵軍進攻。"], "消暑": ["炎炎夏日，要是能吃上一根冰冰的冰棒，就可以＿＿解渴。", "夏天喝一杯冰涼的檸檬茶，最能＿＿。", "在海灘游泳既可＿＿，又可鍛煉身體。"], "消滅": ["媽媽忽然如臨大敵般拿着殺蟲劑，原來她正要去＿＿躲在牆角的蟑螂。", "消防員及時撲滅火種，＿＿了火災的源頭。", "醫生用藥物＿＿體內的病菌，病人漸漸康復。"], "消費": ["節日氣氛能帶動市民＿＿的意欲，商店紛紛減價吸引顧客。", "網上購物方便，但＿＿前要先想想是否真的需要。", "這間商店的＿＿額逐年上升，生意越來越好。"], "消耗": ["媽媽説做家務也能＿＿不少熱量。", "搬運重物會＿＿大量體力，工人要適時休息。", "跑步會＿＿體內的脂肪，有助保持健康。"], "抵達": ["飛機中途遇上氣流，乘客都膽戰心驚，然而最終能安全＿＿目的地。", "列車準時＿＿車站，乘客有秩序地下車。", "我們步行兩小時，終於＿＿山頂。"], "抵受": ["這種藥能幫助病人＿＿痛楚，安心休息。", "運動員＿＿着傷痛，堅持完成比賽。", "他意志堅強，＿＿得住考試的壓力。"], "抵禦": ["北極熊靠豐厚的絨毛和不停地運動來＿＿北極嚴寒的天氣。", "這件外套能＿＿寒流的侵襲，穿上後十分温暖。", "這道堤壩能＿＿洪水的侵襲，保護農田。"], "抵抗": ["我們要注意飲食，有均衡的營養，才可增強身體的＿＿力。", "他意志堅強，＿＿了金錢的誘惑，沒有出賣朋友。", "軍隊奮力＿＿敵軍的入侵，守護國土。"], "協調": ["彈鋼琴時，左右手需＿＿配合，才能彈出悦耳的樂曲。", "部門之間要＿＿合作，計劃才能順利推行。", "舞者的動作與音樂十分＿＿，看起來賞心悦目。"], "調解": ["班主任善於＿＿同學間的糾紛，我們對他佩服得五體投地。", "法官＿＿雙方，促成他們和解。", "雙方爭執不下，請老師出面＿＿，化解誤會。"], "調整": ["由於通脹持續，政府決定＿＿最低工資，改善基層市民的生活。", "老師＿＿了座位表，讓同學輪流坐前排。", "出發前，他＿＿了背包的肩帶，背起來舒服多了。"], "虛擬": ["這所博物館首創「＿＿古埃及文明」導賞團，讓大家可於線上暢遊金字塔，認識古埃及文明。", "他用＿＿貨幣在網上買東西，要小心保管密碼。", "學生可以在＿＿課室裏上課，不用親身到學校。"], "模擬": ["考試前，老師給我們操練＿＿試題，讓我們更瞭解考試模式。", "學校舉行火警演習，＿＿真實火警的情況，練習疏散。", "這套遊戲＿＿真實的駕駛情況，訓練學員應付突發事件。"], "草擬": ["她先＿＿了演講稿的大綱，再慢慢補充內容。", "她＿＿了一封感謝信的初稿，再慢慢修改。", "委員會＿＿了新章程，交給會員討論。"], "功勞": ["這座冠軍獎杯不只是隊長一個人的＿＿，而是全隊球員合作的成果。", "這本書能順利出版，編輯的＿＿最大。", "他把＿＿歸於隊友，自己十分謙虛。"], "勞損": ["這位廚師長時間拿着鑊子做飯，以致手腕關節嚴重＿＿，需要休息一段時間。", "她長期使用電腦，肩頸出現＿＿，要定時休息。", "運動員訓練過度，膝蓋＿＿，要接受治療。"], "疲勞": ["在使用一小時電子產品後，我們應該放鬆一下，避免雙眼過度＿＿。", "長途飛行後，他感到＿＿，只想好好睡一覺。", "連續温習多小時，他精神＿＿，效率下降。"], "不勞而獲": ["你要腳踏實地做事，別只想着＿＿，否則只是浪費時間。", "他想靠賭博＿＿，結果欠下巨債。", "想＿＿的人，往往容易受騙。"]};
var ZIBIAN_EXTRA = {"透": ["我們要＿＿過大量閲讀不同書籍，才可以學習更多詞彙。", "從這份報告中可見他對這個議題有很＿＿徹的理解。", "這塊玻璃十分＿＿明，可以清楚看見外面的景物。"], "誘": ["他受不住遊戲的＿＿惑，偷偷拿了媽媽的手機來玩。", "他受朋友＿＿惑，偷偷拿了別人的東西。", "陌生人以禮物＿＿騙小孩跟他走，十分危險。"], "秀": ["桂林是個山明水＿＿、風景宜人的地方，素有「桂林山水甲天下」的美譽。", "她字跡＿＿氣，功課整齊美觀。", "他才華出眾，是學校的後起之＿＿。"], "卷": ["冒失的弟弟竟然把測驗＿＿丟失了，氣得媽媽七竅生煙。", "老師派回試＿＿，同學們急着查看分數。", "圖書館把舊書＿＿修復後，重新上架。"], "倦": ["他孜孜不＿＿的學習態度，令我敬佩不已。", "連日工作後，她疲＿＿不堪，早早睡覺休息。", "他對重複的練習感到厭＿＿，提不起精神。"], "捲": ["哥哥＿＿起褲管，走到河邊去捕魚。", "她把長髮＿＿起來，方便做運動。", "工人＿＿起地氈，清潔地板。"], "券": ["學校推出半價入場＿＿，吸引同學參加嘉年華。", "他憑優惠＿＿買書，節省了不少金錢。", "媽媽買了兩張禮＿＿，送給爺爺奶奶看戲。"], "待": ["同學們迫不及＿＿地排隊，希望買到心愛的圖書。", "老師期＿＿我們在比賽中有好表現。", "餐廳職員熱情招＿＿客人，服務周到。"], "侍": ["小明每天＿＿候年邁的爺爺，陪他散步。", "古代宮女＿＿奉皇后，照顧她的起居。", "他細心＿＿候生病的母親，餵她吃藥。"], "持": ["由於豪雨＿＿續了整個星期，農田被水淹沒，農民蒙受嚴重的損失。", "他保＿＿冷靜，成功處理突發事件。", "主＿＿人宣佈活動正式開始。"], "恃": ["他雖然力氣大，卻從不＿＿強凌弱，反而常常幫助弱小的同學。", "他仗＿＿家境富裕，常常看不起同學。", "他有＿＿無恐，以為沒人敢揭發他的過錯。"], "忱": ["我的班主任對教育充滿熱＿＿，對學生總是有教無類，深得同學的景仰。", "義工以赤＿＿服務社區，令人敬佩。", "他滿懷熱＿＿，主動幫助新同學適應校園生活。"], "枕": ["自從更換了新＿＿頭，我每晚都能睡得很香甜。", "妹妹抱着＿＿頭，很快便睡着了。", "他＿＿着書本，在圖書館小睡。"], "沉": ["弟弟終日＿＿迷電玩，沒有認真學習，成績一落千丈。", "他＿＿思良久，終於想出辦法。", "船隻慢慢＿＿入海底，消失在波浪中。"], "冗": ["他的文章用詞精煉，字句不會＿＿長累贅，值得大家學習。", "會議刪去＿＿長的報告，節省了不少時間。", "這篇文章刪去＿＿長的段落後，變得簡潔清楚。"], "遼": ["我國土地＿＿闊，資源豐富，身為中國人的我真感到驕傲。", "草原＿＿闊，牛羊成羣。", "他望向＿＿遠的山巒，心裏充滿嚮往。"], "療": ["經過醫生安排合適的治＿＿，他的病情已經逐漸好轉了。", "她在醫院接受治＿＿，傷勢慢慢康復。", "這間診所提供物理治＿＿，幫助病人恢復活動能力。"], "瞭": ["哥哥是個「巴士迷」，他對各條巴士路線都＿＿如指掌。", "看完説明書，我對這部機器的用法有了＿＿解。", "站在＿＿望台上，守衞可以看清遠處的情況。"], "僚": ["張叔叔是爸爸的同＿＿，他們在同一家公司工作。", "他與同＿＿相處融洽，工作愉快。", "將軍聽取幕＿＿的建議，作出決定。"], "費": ["哥哥為了這次的畫展，花＿＿了不少心血，如今畫展落幕，他終於鬆了一口氣。", "這次活動的經＿＿由學校承擔。", "我們要節省水電，避免浪＿＿資源。"], "沸": ["足球比賽時，每當球員一進球，全場立刻＿＿騰起來，觀眾們的掌聲、歡呼聲、尖叫聲此起彼伏。", "下課鈴聲響起，安靜的課室裏馬上人聲鼎＿＿，同學們彷彿從睡夢中甦醒過來。", "水＿＿騰了，媽媽把麵條放進鍋裏。"], "彿": ["同學們彷＿＿一羣小鳥，吱吱喳喳説個不停。", "他的笑容彷＿＿陽光，令人感到温暖。", "遠處的山巒彷＿＿披上薄紗，若隱若現。"], "佛": ["這座位於大嶼山的青銅＿＿像高約26公尺，重250噸，是香港著名的旅遊景點。", "寺廟裏的＿＿像莊嚴肅穆，遊客都輕聲細語。", "他對＿＿教文化很有興趣，常常閲讀相關書籍。"]};
var DIECI_EXTRA = {"涼涼": ["晚風吹過，＿＿的，令人心曠神怡。", "游泳後身上＿＿的，十分舒服。", "秋風＿＿的，吹在臉上十分舒服。"], "楚楚": ["看到妹妹那＿＿可憐的樣子，誰會忍心責怪她呢？", "小貓受傷後＿＿可憐地望着主人。", "她＿＿可憐地請求老師再給她一次機會。"], "徐徐": ["國旗＿＿升起，全校師生肅立敬禮。", "列車＿＿駛進車站，乘客準備下車。", "他＿＿道出事情的經過，大家才明白真相。"], "重重": ["爸爸整天心事＿＿，不知他是否工作壓力太大呢？", "他們突破＿＿阻礙，終於到達目的地。", "霧氣＿＿，山路變得模糊不清。"], "綿綿": ["春雨＿＿，滋潤了大地。", "她與家人情意＿＿，常常通電話問候。", "餘音＿＿，令人回味無窮。"], "氣昂昂": ["隊員個個精神抖擻，＿＿地走過操場。", "他昂首挺胸，＿＿地走上台領獎。", "士兵＿＿，守衞着邊疆。"], "黑漆漆": ["夜裏山路＿＿的，要小心行走。", "他鑽進＿＿的隧道，甚麼也看不見。", "停電後課室＿＿，老師叫大家安靜等待。"], "眼巴巴": ["當兔子＿＿看着烏龜奪去了本來屬於自己的獎牌時，心裏頓時感到酸溜溜。", "她＿＿地望着櫥窗裏的玩具，希望媽媽買給她。", "同學們＿＿等着老師公佈成績。"], "熱騰騰": ["媽媽煮了＿＿的餃子，香氣撲鼻。", "剛蒸好的包子＿＿，小心燙口。", "他端來＿＿的茶，招待客人。"], "雄赳赳": ["儀仗隊員個個威武雄壯，＿＿地站在廣場上。", "公雞＿＿地站在牆頭上啼叫。", "小獅子＿＿地站在岩石上，威風凜凜。"], "急匆匆": ["他＿＿趕往車站，怕錯過尾班車。", "媽媽＿＿走進醫院，探望生病的婆婆。", "郵差＿＿地派信，趕在下班前完成工作。"], "甜絲絲": ["這杯蜂蜜水＿＿的，很好喝。", "聽到讚美，她心裏＿＿，笑得合不攏嘴。", "熟透的芒果＿＿，十分美味。"], "光禿禿": ["一到冬天，花園裏的大樹變得＿＿的，呈現一片凋零衰敗的景象。", "被砍伐後，山坡變得＿＿，十分荒涼。", "老人的頭＿＿，只剩幾根白髮。"], "毛茸茸": ["＿＿的大熊貓真逗人喜愛。", "小兔子＿＿的，摸起來很柔軟。", "她抱着＿＿的玩偶睡覺。"], "圓滾滾": ["大熊貓身型＿＿的，真逗人喜愛。", "雪人＿＿的，戴着紅帽子十分可愛。", "他吃得肚子＿＿，坐在椅子上休息。"], "酸溜溜": ["青梅＿＿的，咬一口便皺眉。", "這碗酸梅湯＿＿，很開胃。", "未熟的葡萄＿＿，不能吃。"], "慢吞吞": ["蝸牛＿＿地爬行，半天才走一小段。", "他＿＿地收拾書包，急得媽媽催促他。", "老爺爺＿＿地走着，欣賞路邊風景。"], "白皚皚": ["那年冬天，我們一家人到北海道旅遊，我在一片＿＿的雪地上跟家人玩雪球大戰。", "雪山＿＿，在陽光下閃閃發亮。", "大地披上＿＿的雪衣，十分壯觀。"], "紅艷艷": ["鳳凰木又稱為「火燄樹」，每年夏天都會綻開＿＿的花朵，鮮艷奪目。", "她的臉＿＿，像熟透的蘋果。", "花園裏的玫瑰＿＿，吸引蜜蜂採蜜。"], "黃澄澄": ["＿＿的芒果熟透了，散發出陣陣香氣，讓我迫不及待大快朵頤。", "秋天的稻田＿＿，農民忙着收割。", "樹上的橙子＿＿，看起來十分誘人。"], "金燦燦": ["傍晚，我們大夥兒一起到西九龍的海濱長廊漫步，在斜陽的映照下，海面一片＿＿的，景色醉人極了！", "夕陽照在湖面上，湖水＿＿，像鋪滿了金子。", "他戴着＿＿的獎牌，笑容滿面。"]};
var LIANGCI_EXTRA = {"把": ["課室裏有一＿＿椅子壞了，工友把它搬走。", "爺爺搖着一＿＿扇子乘涼。"], "串": ["門口掛着一＿＿風鈴，風吹時叮噹作響。", "媽媽戴着一＿＿珍珠出席晚會，十分優雅。"], "幢": ["學校對面那＿＿樓房正在維修外牆。", "圖書館旁邊那＿＿建築物是社區中心。"], "口": ["他咬了一＿＿麵包，覺得味道不錯。", "妹妹喝了一＿＿牛奶，便跑去玩耍。"], "番": ["老師的一＿＿話，令我明白努力的重要。", "媽媽的一＿＿心意，我十分感激。"], "頓": ["他吃了一＿＿飽飯，便到公園散步。", "弟弟不聽話，被爸爸罵了一＿＿。"], "冊": ["書架上放了幾＿＿雜誌。", "這套百科全書共有十＿＿。"], "條": ["他繫上一＿＿領帶出席典禮。", "媽媽遞給我一＿＿毛巾，叫我抹乾頭髮。"], "門": ["天文是一＿＿學問，研究星體的運行。", "他選修了一＿＿外語課程。"], "片": ["他把一＿＿麵包塗上牛油作早餐。", "公園裏有一＿＿綠油油的草地，小朋友在上面玩耍。"], "趟": ["圖書館今天休息，我白走一＿＿了。", "我明天要到郵局走一＿＿，寄包裹給表姐。"], "副": ["他拿出一＿＿撲克牌，和同學玩遊戲。", "爸爸把一＿＿眼鏡掛在胸前，方便閲讀文件。"], "股": ["麵包店傳來一＿＿香甜的氣味。", "一＿＿暖流湧上心頭，她感動得説不出話來。"], "場": ["一＿＿大雨過後，街道變得乾淨了。", "學校舉行了一＿＿運動會。"], "道": ["一＿＿陽光照進房間，十分温暖。", "雨後，天邊出現一＿＿彩虹，十分美麗。"], "家": ["我們到那＿＿書店買書。", "那＿＿麵包店的麵包很香。"]};
var SHUOMING_EXTRA = [["成年長頸鹿高約五米，比一層樓還要高；牠的脖子長約兩米，佔身高近一半。", ["數字説明", "比較説明"], "段落列出長頸鹿的身高和脖子長度數字，是數字説明；又把長頸鹿和一層樓對比，是比較説明。"], ["常見的雲主要有三種：卷雲像羽毛，輕輕地飄在高空；積雲像一座座小山，堆在天上；層雲像一張薄被，鋪滿天空。", ["分類説明", "比喻説明"], "段落把常見的雲分為卷雲、積雲、層雲三類，是分類説明；又把雲比作羽毛、小山和薄被，是比喻説明。"], ["運動精神就是公平、友誼和誠實的表現。運動員不應只看眼前的成功，還要體會運動帶來的樂趣；「勝不驕，敗不餒」，更是運動員應有的態度。", ["引用説明"], "段落引用「勝不驕，敗不餒」一句，説明運動員應有的態度，是引用説明。"], ["貓和狗都是常見的寵物，但性格很不同：貓喜歡安靜，常常獨自休息；狗喜歡熱鬧，愛跟主人一起玩耍。", ["比較説明"], "段落把貓和狗的性格對比，突出兩者不同之處，是比較説明。"], ["學校圖書館有許多種類的書，例如故事書、科學書和漫畫書，全館藏書約三萬冊，每天吸引許多同學來閲讀。", ["舉例説明", "數字説明"], "段落用「例如」舉出圖書館書籍的種類，是舉例説明；又列出藏書數量，是數字説明。"], ["我們可以把廢物分類後放進回收箱，讓環保生產商回收廢物，循環再造成有用的物品。第一類是廢紙，如舊報紙、宣傳單張、物件包裝紙盒等，回收後經過科學處理，便可製成再造紙。第二類是塑料，把清潔的塑料瓶器皿、購物塑料袋等物品回收、清洗及加工，可製成有用的塑料原料。第三類是金屬，已清洗的汽水罐、罐頭罐等同樣可回收及再造。我們只要花少許時間進行垃圾分類，協助推動循環再造，減廢便在望了。", ["分類説明", "舉例説明"], "段落把可回收的廢物分為廢紙、塑料、金屬三類，是分類説明；每一類又列出例子，是舉例説明。"], ["這座圖書館樓高五層，藏書約三十萬冊，每天開放十小時，平均每天接待二千名讀者。", ["數字説明"], "段落列出樓層、藏書量、開放時間和讀者人數等具體數字，是數字説明。"], ["一隻成年大象體重約五噸，每天要吃約一百五十公斤食物，喝約二百公升水。", ["數字説明"], "段落列出大象的體重和每天吃喝的分量等具體數字，是數字説明。"], ["談到學習，孔子説：「學而時習之，不亦説乎？」意思是學習之後常常温習，不是很愉快嗎？這句話提醒我們要勤於温習。", ["引用説明"], "段落引用孔子的説話來説明温習的重要，是引用説明。"], ["俗語説：「三人行，必有我師焉。」這句話提醒我們，身邊的人都有值得學習的地方。", ["引用説明"], "段落引用俗語來説明道理，是引用説明。"], ["地球的大氣層就像一件外套，包圍着地球，保護生物免受強烈陽光的傷害。", ["比喻説明"], "段落把大氣層比作外套，幫助讀者明白它的作用，是比喻説明。"], ["人的大腦就像一台電腦，能接收資訊，儲存記憶，並指揮身體各部分工作。", ["比喻説明"], "段落把大腦比作電腦，幫助讀者明白大腦的功能，是比喻説明。"], ["單車和電單車很不同：單車靠人力踩踏，速度較慢，不排出廢氣；電單車靠引擎推動，速度較快，會排出廢氣。", ["比較説明"], "段落把單車和電單車在動力、速度和廢氣方面對比，是比較説明。"], ["紙本書和電子書各有特點：紙本書不用充電，翻閲方便；電子書輕便，一部機可以儲存許多書。", ["比較説明"], "段落把紙本書和電子書的特點對比，是比較説明。"], ["許多節日都有特別的食物。例如，中秋節吃月餅，端午節吃糉子，農曆新年吃年糕。", ["舉例説明"], "段落用「例如」舉出不同節日的食物作例子，是舉例説明。"], ["學校舉辦了許多課外活動，例如合唱團、足球隊、繪畫班和科學學會，同學可以按興趣參加。", ["舉例説明"], "段落用「例如」舉出課外活動的例子，是舉例説明。"], ["交通工具按行駛的地方，可以分為陸上、水上和空中三類，每一類的設計都配合其行駛環境。", ["分類説明"], "段落把交通工具按行駛地方分為三類，是分類説明。"], ["垃圾可以分為可回收、廚餘和其他垃圾三類，市民應按類別放進不同顏色的回收箱。", ["分類説明"], "段落把垃圾分為三類，逐類説明，是分類説明。"], ["香港有許多郊野公園，例如西貢、船灣和大欖。這些公園總面積約四萬四千公頃，佔香港土地面積約四成。", ["舉例説明", "數字説明"], "段落舉出郊野公園的例子，是舉例説明；又列出面積等數字，是數字説明。"], ["夏天像一個大火爐，熱得令人汗流浹背；冬天像一個大雪櫃，冷得令人瑟瑟發抖。兩季的氣温相差很大。", ["比喻説明", "比較説明"], "段落把夏天比作火爐、冬天比作雪櫃，是比喻説明；又把兩季對比，是比較説明。"]];
var BIAODIAN_EXTRA = [["下面就給你們介紹一棵在香港能見到的植物＿＿豬籠草，看看它們是怎樣捕食的。", "破折號", "破折號用來解釋説明要介紹的植物是豬籠草。"], ["他終於等到了這一天＿＿畢業典禮的日子。", "破折號", "破折號用來解釋説明「這一天」是畢業典禮的日子。"], ["「鳴＿＿」火車開動了，發出響亮的氣笛聲。", "破折號", "破折號表示火車鳴笛的聲音延長。"], ["你沒有聽過「姜太公釣魚＿＿願者上鈎」這句歇後語嗎？", "破折號", "歇後語前後兩部分之間用破折號，表示語氣停頓。"], ["他終於實現了夢想＿＿成為一名醫生。", "破折號", "破折號引出解釋，説明他的夢想是成為醫生。"], ["「救命＿＿」她大聲呼喊，聲音在山谷中迴盪。", "破折號", "破折號表示呼喊的聲音延長。"], ["牆上掛着一幅字＿＿『努力學習』，提醒我們用功。", "破折號", "破折號用來解釋説明牆上的字是「努力學習」。"], ["牆上掛着一幅畫＿＿一幅山水畫，畫中山巒起伏。", "破折號", "破折號用來解釋説明牆上的畫是山水畫。"], ["我最喜歡的季節是秋天＿＿一個涼爽舒適的季節。", "破折號", "破折號用來解釋説明秋天是涼爽舒適的季節。"], ["「咚＿＿」鼓聲響起，比賽正式開始。", "破折號", "破折號表示鼓聲延長。"], ["這裏是我的家鄉＿＿一個美麗的小村莊。", "破折號", "破折號用來解釋説明家鄉是美麗的小村莊。"], ["「床前明月光，疑是地上霜＿＿」弟弟搖頭晃腦地背誦着。", "省略號", "詩句未背完，用省略號表示話未説完。"], ["「對＿＿對不起，我忘了帶錢包。」志華戰戰兢兢地對售貨員説。", "省略號", "説話停頓斷續，用省略號。"], ["全世界有十多億人用筷子，除了我國以外，還有日本、韓國、越南＿＿。", "省略號", "列舉的國家還未説完，用省略號表示省略。"], ["書架上放着故事書、漫畫、字典＿＿種類很多。", "省略號", "列舉的書還有很多，用省略號表示列舉的省略。"], ["他支支吾吾地説：「我＿＿我不是故意的。」", "省略號", "説話停頓斷續，用省略號。"], ["動物園裏有獅子、老虎、長頸鹿＿＿小朋友看得目不轉睛。", "省略號", "列舉的動物還未説完，用省略號表示省略。"], ["「我好想去旅行，可是＿＿」她話未説完便嘆了口氣。", "省略號", "話未説完就停下來，用省略號。"], ["他數着：「一、二、三＿＿」數到一半便停下來。", "省略號", "話未説完，用省略號。"], ["花園裏種了玫瑰、百合、向日葵＿＿花香撲鼻。", "省略號", "列舉的花還有很多，用省略號表示列舉的省略。"], ["她低聲説：「對不起，我遲到了，因為＿＿」話未説完，老師便叫她坐下。", "省略號", "話未説完就停下來，用省略號。"], ["他喜歡的運動有很多：跑步、游泳、打籃球＿＿。", "省略號", "列舉的運動還未説完，用省略號表示省略。"], ["先觀茶姿，水清葉綠；再聞茶香，清香飄逸；最後賞味＿＿回味甘甜。", "分號", "三個並列的分句之間，用分號分隔。"], ["他有兩個缺點：第一，自私；第二＿＿懶惰。", "分號", "分項列舉時，項目之間用分號分隔，表示層次。"], ["讀書令人明智，開闊眼界；寫作令人細心，培養耐性＿＿思考令人深刻，學會分析問題。", "分號", "三個並列的分句之間，用分號分隔。"], ["春天去郊遊，欣賞百花；夏天去游泳，消暑解熱；秋天去登高，眺望遠景＿＿冬天去滑雪，體驗冰雪樂趣。", "分號", "幾個並列的分句之間，用分號分隔。"], ["小明負責掃地，把地面掃得乾乾淨淨；小華負責抹枱，把枱面抹得亮晶晶＿＿小強負責倒垃圾，把垃圾分類放好。", "分號", "三個並列的分句之間，用分號分隔。"], ["他做事認真負責，從不馬虎；待人有禮貌，經常幫助同學＿＿學習勤奮努力，成績名列前茅，是大家的榜樣。", "分號", "並列的分句之間，用分號分隔。"], ["第一組負責佈置場地，掛上彩帶和氣球；第二組負責接待嘉賓，安排座位＿＿第三組負責表演節目，為大家帶來歡樂。", "分號", "三個並列的分句之間，用分號分隔。"], ["山上的空氣清新涼爽，令人精神一振；山下的小溪清澈見底，魚兒自由自在＿＿山腰的樹木茂盛，鳥兒在枝頭歌唱。", "分號", "三個並列的分句之間，用分號分隔。"], ["小華喜歡閲讀故事書，沉醉在故事情節中；小明喜歡做科學實驗，探索自然奧秘＿＿小麗喜歡畫畫，用色彩表達心中的世界。", "分號", "三個並列的分句之間，用分號分隔。"], ["早上跑步，鍛煉身體，精神飽滿；下午看書，增長知識，開闊眼界＿＿晚上練琴，陶冶性情，放鬆心情。", "分號", "三個並列的分句之間，用分號分隔。"], ["這間餐廳的食物美味可口，令人回味；服務員態度親切，笑容滿面＿＿價錢又十分合理，深受街坊歡迎。", "分號", "並列的分句之間，用分號分隔。"]];
var LUNZHENG_EXTRA = [{"text": "我們作為社會的一份子，有責任遵守各種規則。例如行人要遵守交通燈號橫過馬路，司機也要遵照交通燈號駕駛，這樣才能維持秩序，防止混亂或發生危險。", "point": "我們作為社會的一份子，有責任遵守各種規則", "pointOptions": ["我們作為社會的一份子，有責任遵守各種規則", "行人橫過馬路時，必須看清楚交通燈號", "司機駕駛時要小心，遵照燈號行駛", "交通燈號十分重要，不可以隨便更改"], "methods": ["舉例論證"], "explain": "論點是「我們作為社會的一份子，有責任遵守各種規則」；段落舉出行人和司機遵守交通燈號的事例來證明，是舉例論證。"}, {"text": "靈感是從閲讀而來的。正如杜甫曾説：「讀書破萬卷，下筆如有神。」只要你多讀書，就會擁有源源不絕的寫作靈感。你可以從中獲取他人的生活經驗，擴闊眼光，為寫作累積各種珍貴的素材，成為你寫作的靈感。", "point": "靈感是從閲讀而來的", "pointOptions": ["靈感是從閲讀而來的", "杜甫寫詩寫得很好", "寫作需要素材", "讀書可以擴闊眼光"], "methods": ["引用論證"], "explain": "論點是「靈感是從閲讀而來的」；段落引用杜甫的説話來支持，是引用論證。"}, {"text": "人若欠缺了理想，生活不可能快樂。只要有理想，活着才有意義。我們有了理想，工作時就不會覺得辛勞，吃虧也不會計較，遇上甚麼困難都能解決。相反，沒有理想、沒有希望的人，工作時一定感到乏力，吃虧也總是怨天尤人，遇上甚麼困難都沒有決心去克服。", "point": "只要有理想，活着才有意義", "pointOptions": ["只要有理想，活着才有意義", "工作時不要計較吃虧與否", "沒有理想的人工作時很懶惰", "所有困難都是可以解決的"], "methods": ["正反論證"], "explain": "論點是「只要有理想，活着才有意義」；段落從有理想和沒有理想兩方面講，是正反論證。"}, {"text": "要成功必先要立志。人生就像在茫茫的大海上航行，志向就是船上的舵，它決定了航行的方向。立定志向後，我們就有了奮鬥的目標，做事就有了方向，不會白費時間和氣力了。孫中山先生立志要推翻腐敗的滿清政府，即使他失敗了十多次，卻依然屢敗屢戰，朝着目標奮鬥，最終達成心願。", "point": "要成功必先要立志", "pointOptions": ["要成功必先要立志", "航行需要船舵", "孫中山先生很偉大", "失敗了不要放棄"], "methods": ["比喻論證", "舉例論證"], "explain": "論點是「要成功必先要立志」；段落把人生比作航行、志向比作船舵，是比喻論證，又舉出孫中山先生的事例，是舉例論證。"}, {"text": "子女的品德培育，除了學校要負上責任外，家庭教育也十分重要。記得有一次乘搭港鐵時，我看見一個七、八歲的女孩搶佔了一個座位，卻沒有理會站在旁邊的老婆婆。女孩的媽媽卻稱讚她説：「做得好！」母親沒有以身作則，女孩就會以為不讓座是理所當然的事。由此可見，我們不可輕視家庭教育對子女帶來的影響力。", "point": "家庭教育十分重要", "pointOptions": ["家庭教育十分重要", "乘搭港鐵要讓座", "學校要負責品德培育", "女孩不應該搶座位"], "methods": ["舉例論證"], "explain": "論點是「家庭教育十分重要」；段落舉出女孩搶座位、母親沒有以身作則的事例來證明，是舉例論證。"}, {"text": "愛護環境要從日常小事做起。小明每天自備水樽，不買瓶裝水；學校推行回收計劃，同學把廢紙和膠樽分類回收。只要人人做一點，環境便會變得更美好。", "point": "愛護環境要從日常小事做起", "pointOptions": ["愛護環境要從日常小事做起", "自備水樽很方便", "學校應該推行回收計劃", "膠樽可以回收"], "methods": ["舉例論證"], "explain": "論點是「愛護環境要從日常小事做起」；段落舉出自備水樽和回收廢物的事例，是舉例論證。"}, {"text": "運動有益健康，我們應該恆常運動。俗語説：「生命在於運動。」多運動能強健體魄，減少生病的機會，令我們精神飽滿。", "point": "運動有益健康，要恆常運動", "pointOptions": ["運動有益健康，要恆常運動", "生命在於運動這句話很有名", "生病了要看醫生", "精神飽滿很重要"], "methods": ["引用論證"], "explain": "論點是「運動有益健康，要恆常運動」；段落引用俗語「生命在於運動」來支持，是引用論證。"}, {"text": "玩電子遊戲要適可而止。適當地玩，可以放鬆心情，訓練反應；但沉迷其中，會影響學習和視力，甚至忘記休息。所以我們要控制玩遊戲的時間。", "point": "玩電子遊戲要適可而止", "pointOptions": ["玩電子遊戲要適可而止", "電子遊戲可以訓練反應", "沉迷遊戲會影響視力", "學生不應該玩電子遊戲"], "methods": ["正反論證"], "explain": "論點是「玩電子遊戲要適可而止」；段落從適當玩和沉迷兩方面講，是正反論證。"}, {"text": "團隊合作需要齊心協力。團隊就像一艘龍舟，每位隊員都要朝着同一方向划槳，步伐一致，龍舟才能快速前進；只要一人亂了節奏，整艘龍舟都會受影響。", "point": "團隊合作需要齊心協力", "pointOptions": ["團隊合作需要齊心協力", "划龍舟需要節奏", "龍舟比賽十分刺激", "隊員要坐同一艘船"], "methods": ["比喻論證"], "explain": "論點是「團隊合作需要齊心協力」；段落把團隊比作龍舟來講道理，是比喻論證。"}, {"text": "守信用能贏得別人的信任。古人説：「言必信，行必果。」小華答應了同學會準時交回借來的書，果然説到做到，同學都願意再借書給他。", "point": "守信用能贏得信任", "pointOptions": ["守信用能贏得信任", "借書要準時歸還", "古人説話很有道理", "同學之間要互相借書"], "methods": ["引用論證", "舉例論證"], "explain": "論點是「守信用能贏得信任」；段落引用古人的説話，是引用論證，又舉出小華準時還書的事例，是舉例論證。"}, {"text": "成長需要耐心和努力。成長就像種樹，樹苗不會一夜長大，要每天澆水、曬太陽，慢慢長高。我們學習也一樣，要一步一步累積，不能急於求成。", "point": "成長需要耐心和努力", "pointOptions": ["成長需要耐心和努力", "種樹要每天澆水", "樹苗長得很慢", "學習比種樹容易"], "methods": ["比喻論證"], "explain": "論點是「成長需要耐心和努力」；段落把成長比作種樹來講道理，是比喻論證。"}, {"text": "幫助別人能令社會更温暖。義工到老人院探望長者，陪他們聊天；同學主動幫助新同學適應校園，令新同學不再孤單。一點小小的幫助，可以帶來大大的温暖。", "point": "幫助別人能令社會更温暖", "pointOptions": ["幫助別人能令社會更温暖", "義工要到老人院服務", "新同學需要朋友", "聊天可以令人開心"], "methods": ["舉例論證"], "explain": "論點是「幫助別人能令社會更温暖」；段落舉出義工探望長者和同學幫助新同學的事例，是舉例論證。"}, {"text": "我們要善用時間，不要拖延。善用時間的人會安排好温習和休息，成績自然進步；拖延的人把事情推到最後一刻，匆匆忙忙，容易出錯，也倍感壓力。", "point": "要善用時間，不要拖延", "pointOptions": ["要善用時間，不要拖延", "温習和休息都要安排", "匆忙做事容易出錯", "成績進步最重要"], "methods": ["正反論證"], "explain": "論點是「要善用時間，不要拖延」；段落從善用時間和拖延兩方面講，是正反論證。"}];
var XIUCI_EXTRA = [["微風輕輕地吹過我的耳邊，向我訴説着大自然的祕密。", ["擬人"], "微風會「訴説」祕密，是擬人。"], ["鋼琴家演奏完畢，全場響起雷鳴般的掌聲。", ["明喻"], "句中把掌聲比作雷鳴，有喻詞「般」，是明喻。"], ["難道你不認為自己犯了錯嗎？你令我多失望呢。", ["反問"], "句中只問不答，答案是「你應該認為自己犯了錯」，語氣強烈，是反問。"], ["童年的夢是一條五彩的河，多麼令人回味。", ["暗喻"], "句中有本體「夢」和喻體「河」，用「是」連接，不用喻詞，是暗喻。"], ["比賽還沒完結，你們為何在這個時候自亂陣腳呢？", ["疑問"], "説話的人提出問題，等待對方回答，是疑問。"], ["這幾年，我發現爸爸的額頭上多了幾條火車軌。", ["借喻"], "句中只出現喻體「火車軌」指皺紋，本體和喻詞都不出現，是借喻。"], ["哥哥已放下失敗的包袱，決心再次參加校際演講比賽。", ["借喻"], "句中只出現喻體「包袱」指失敗帶來的壓力，本體和喻詞都不出現，是借喻。"], ["姑母專程從加拿大回港參加姐姐的大學畢業典禮，姐姐豈會不感動呢？", ["反問"], "句中只問不答，答案是「姐姐一定很感動」，是反問。"], ["甚麼是環保？環保就是保護環境，減少浪費，珍惜資源。", ["設問"], "作者自己提出問題，又自己回答，是設問。"], ["別吵！別吵！你聽到樓下爭吵的聲音嗎？", ["連續反復", "疑問"], "「別吵」連續重複出現，是連續反復；最後提出問題等待回答，是疑問。"], ["月亮靜靜地掛在夜空，温柔地看着大地。", ["擬人"], "月亮會「温柔地看着」大地，是擬人。"], ["再見了，我親愛的同學們；再見了，我敬愛的校長和老師；再見了，陪伴我成長的校園！", ["排比", "間隔反復"], "三個「再見了，……」結構相同排列在一起，是排比；「再見了」重複出現，中間隔着其他內容，是間隔反復。"], ["子曰：「智者不惑，仁者不憂，勇者不懼。」", ["排比"], "「智者不惑、仁者不憂、勇者不懼」是三個結構相同的句子排列在一起，是排比。"], ["媽媽是我的「守護天使」。在我無助的時候，她會陪伴、鼓勵及提醒我。", ["暗喻"], "句中有本體「媽媽」和喻體「守護天使」，用「是」連接，是暗喻。後面只有三個動詞，不是三個結構相同的句子，所以不是排比。"], ["寫作，可以抒發情感；種花，可以陶冶性情；彈琴，可以尋找靈感。", ["排比"], "三個分句結構相同排列在一起，是排比。"], ["雨還在不停地下，不停地下，街道已經變成了水巷。", ["連續反復"], "「不停地下」連續重複出現，中間不隔其他內容，是連續反復。"], ["亂拋垃圾是缺德的行為，我們怎能這樣自私？怎能這樣自私？", ["連續反復", "反問"], "「怎能這樣自私」連續重複出現，是連續反復；只問不答，答案在問句之中，是反問。"], ["太精彩了！這果然是享譽全球的佳作，太精彩了！", ["間隔反復"], "「太精彩了」重複出現，中間隔着其他句子，是間隔反復。"], ["冬日裏的陽光毫不吝嗇，它照暖了草原上的牛羊，照暖了海洋裏的魚兒，照暖了天空中的飛鳥。", ["排比", "擬人"], "三個「照暖了……」結構相同，是排比；陽光「毫不吝嗇」，是擬人。"], ["有人説，人需要活到老，問到老，學到老。", ["排比"], "「活到老、問到老、學到老」是三個結構相同的詞組排列在一起，是排比。"], ["這裏的樹，高大挺拔；這裏的花，嬌艷欲滴；這裏的人，親切開朗。", ["排比"], "三個分句結構相同排列在一起，是排比。"], ["快點！快點！再不出門便趕不上校車了。", ["連續反復"], "「快點」連續重複出現，中間不隔其他內容，是連續反復。"], ["我真的很高興！你們都長大了，大家都學有所成，我真的很高興！", ["間隔反復"], "「我真的很高興」重複出現，中間隔着其他句子，是間隔反復。"], ["她的眼睛像星星一樣明亮。", ["明喻"], "句中有本體「眼睛」、喻詞「像」、喻體「星星」，是明喻。"], ["友誼是冬日裏的陽光，温暖人心。", ["暗喻"], "句中有本體「友誼」和喻體「陽光」，用「是」連接，不用喻詞，是暗喻。"], ["他放下心頭的大石，終於鬆了一口氣。", ["借喻"], "句中只出現喻體「大石」指心裏的憂慮，本體和喻詞都不出現，是借喻。"], ["為甚麼要多讀書？因為讀書能增長知識，開闊眼界。", ["設問"], "作者自己提出問題，又自己回答，是設問。"], ["我們怎能眼看別人有難而不伸出援手呢？", ["反問"], "句中只問不答，答案是「不能袖手旁觀」，語氣強烈，是反問。"], ["請問圖書館甚麼時候關門？", ["疑問"], "説話的人真的不知道答案，提出問題等待回答，是疑問。"], ["他喜歡清晨的陽光，喜歡午後的微風，喜歡夜晚的星空。", ["排比"], "「喜歡清晨的陽光、喜歡午後的微風、喜歡夜晚的星空」是三個結構相同的詞組，是排比。"], ["花兒在風中跳舞，草兒在雨中歌唱。", ["擬人"], "花兒會「跳舞」、草兒會「歌唱」，是擬人。只有兩個分句，不是排比。"], ["加油，加油，我們一定能成功！", ["連續反復"], "「加油」連續重複出現，中間不隔其他內容，是連續反復。"], ["我愛我的學校，校園裏有敬愛的老師；我愛我的學校，校園裏有親切的同學。", ["間隔反復"], "「我愛我的學校」重複出現，中間隔着其他句子，是間隔反復。"], ["雲朵像棉花，像羊羣，像雪山，變化多端。", ["明喻", "排比"], "雲朵「像棉花、像羊羣、像雪山」，有喻詞「像」，是明喻；三個「像……」結構相同，是排比。"], ["太陽是天空的笑臉，每天向我們微笑。", ["暗喻", "擬人"], "太陽「是」笑臉，本體和喻體都出現，不用喻詞，是暗喻；太陽會「微笑」，是擬人。"], ["甚麼是快樂？快樂是與朋友分享。甚麼是幸福？幸福是與家人相聚。甚麼是成功？成功是努力的成果。", ["設問", "排比"], "每組都是自問自答，是設問；三組結構相同排列在一起，是排比。"]];

JINYI_GROUPS.forEach(function(g){ g.words.forEach(function(r){ r[3] = r[3].concat(JINYI_EXTRA[r[0]] || []); }); });
ZIBIAN_GROUPS.forEach(function(g){ g.chars.forEach(function(r){ r[3] = r[3].concat(ZIBIAN_EXTRA[r[0]] || []); }); });
DIECI_SETS.forEach(function(g){ g.words.forEach(function(r){ r[3] = r[3].concat(DIECI_EXTRA[r[0]] || []); }); });
LIANGCI.forEach(function(item){ item.more = (item.more || []).concat(LIANGCI_EXTRA[item.w] || []); });
SHUOMING = SHUOMING.concat(SHUOMING_EXTRA);
BIAODIAN = BIAODIAN.concat(BIAODIAN_EXTRA);
LUNZHENG = LUNZHENG.concat(LUNZHENG_EXTRA);
XIUCI = XIUCI.concat(XIUCI_EXTRA);

/* ---------- 專題頁面 ---------- */
var TOPICS = {
  jinyi:{title:"近義詞", lead:"意思相近的詞語，用法往往不同。按補充練習紙分組：補工5 三組、補工8 三組。每個詞語有五句句子，連續做五次句子不會重複。先看講解分清分別，再做選填練習——詞庫裏每個詞語只可用一次。",
    groups:JINYI_GROUPS, groupWords:function(g){ return g.words.map(function(r){ return r[0]; }).join("／"); },
    groupIntro:function(g){ return explainTable(g.words.map(function(r){ return [r[0], r[1], r[2]]; })); },
    makeQuestions:jinyiQuestions},
  zibian:{title:"字辨", lead:"形近字容易混淆，要分清每字的意思和常見詞。按補充練習紙分組：補工6 三組、補工7 三組。每個字有五句句子，連續做五次句子不會重複。先看講解，再做辨字填充。",
    groups:ZIBIAN_GROUPS, groupWords:function(g){ return g.title; },
    groupIntro:function(g){ return explainTable(g.chars.map(function(r){ return [r[0], r[1], r[2]]; })); },
    makeQuestions:zibianQuestions},
  dieci:{title:"疊詞", lead:"工作紙7 共 21 個疊詞，分 AA 疊詞和 ABB 疊詞兩類。每個疊詞有五句句子，連續做五次句子不會重複。先看講解，再做選填練習——詞庫裏每個疊詞只可用一次。",
    groups:DIECI_SETS, groupWords:function(g){ return g.words.map(function(r){ return r[0]; }).join("、"); },
    groupIntro:function(g){ return '<p class="lead">' + esc(g.intro) + '</p>' +
      explainTable(g.words.map(function(r){ return [r[0], r[1], r[2]]; })); },
    makeQuestions:dieciQuestions},
  shuoming:{title:"説明手法", lead:"工作紙6 六種説明手法：引用、數字、比喻、比較、舉例、分類。題庫共 30 段，每次抽 6 段，連續做五次不會重複。先看講解，再讀段落，選出用到的説明手法（可以多選）。",
    intro:function(){ return methodCards(SHUOMING_METHODS); }, makeQuestions:shuomingQuestions},
  biaodian:{title:"標點符號", lead:"工作紙7 三種標點符號：破折號、省略號、分號。題庫共 45 題，每次抽 9 題（每種 3 題），連續做五次不會重複。先看講解分清作用，再選填標點。",
    intro:function(){ return methodCards(BIAODIAN_METHODS); }, makeQuestions:biaodianQuestions},
  lunzheng:{title:"論證手法", lead:"工作紙8 論證手法：先分清論點和論據，再認識正反、舉例、引用、比喻四種表達論據的方法。題庫共 20 段，每次抽 4 段，連續做五次不會重複。練習時先選論點，再選方法（可以多選）。",
    intro:function(){ return methodCards(LUNZHENG_METHODS); }, makeQuestions:lunzhengQuestions},
  xiuci:{title:"修辭", lead:"工作紙9 十種修辭：明喻、暗喻、借喻、設問、反問、疑問、排比、擬人、連續反復、間隔反復。題庫共 50 句，每次抽 10 句，連續做五次不會重複。先看講解，再分辨句子（可以多選）。留意：排比要有三個或以上，疊字不是反復。",
    intro:function(){ return explainTable(XIUCI_METHODS); }, makeQuestions:xiuciQuestions}
};
function openTopic(key){
  showView("topic");
  renderTopic(key);
}
function renderTopic(key){
  var cfg = TOPICS[key];
  document.getElementById("topicTitle").textContent = cfg.title;
  document.getElementById("topicLead").textContent = cfg.lead;
  var mount = document.getElementById("topicMount");
  if(cfg.groups){
    mount.innerHTML = '<div class="lessons">' + cfg.groups.map(function(g, i){
      return '<button type="button" class="lesson-btn" data-group="' + i + '">' +
        '<span class="t">' + esc(g.title) + srcTag(g.src) + '</span>' +
        '<span class="s">' + esc(cfg.groupWords(g)) + '</span></button>';
    }).join("") + '</div>';
    mount.querySelectorAll("[data-group]").forEach(function(btn){
      btn.addEventListener("click", function(){
        renderTopicGroup(key, Number(btn.getAttribute("data-group")));
      });
    });
  } else {
    mount.innerHTML = cfg.intro() +
      '<div class="quizfoot" style="margin-top:18px">' +
      '<button type="button" class="btn primary" data-act="start">開始練習</button></div>';
    mount.querySelector('[data-act="start"]').addEventListener("click", function(){
      startTopicQuiz(key, null);
    });
  }
}
function renderTopicGroup(key, gi){
  var cfg = TOPICS[key], group = cfg.groups[gi];
  document.getElementById("topicTitle").textContent = cfg.title + " · " + group.title;
  document.getElementById("topicLead").textContent =
    group.src + "「" + group.title + "」：先看講解分清分別，再開始練習。";
  var mount = document.getElementById("topicMount");
  mount.innerHTML =
    '<div style="margin-bottom:14px"><button type="button" class="btn" data-act="groups">← 返回' +
      esc(cfg.title) + '分組</button></div>' +
    cfg.groupIntro(group) +
    '<div class="quizfoot"><button type="button" class="btn primary" data-act="start">開始練習</button></div>';
  mount.querySelector('[data-act="groups"]').addEventListener("click", function(){ renderTopic(key); });
  mount.querySelector('[data-act="start"]').addEventListener("click", function(){
    startTopicQuiz(key, gi);
  });
  window.scrollTo({top:0, behavior:"smooth"});
}
function startTopicQuiz(key, gi){
  var cfg = TOPICS[key];
  var mount = document.getElementById("topicMount");
  showView("topic");
  runQuiz(mount, cfg.makeQuestions(gi === null ? null : cfg.groups[gi]), {
    again:function(){ startTopicQuiz(key, gi); },
    backLabel: gi === null ? "返回" + cfg.title + "講解" : "返回" + cfg.title + "分組",
    back:function(){ if(gi === null) renderTopic(key); else renderTopicGroup(key, gi); }
  });
}


/* ================= 語文運用：人物描寫 =================
   每段只突出一種或兩種方法，避免模稜兩可；先多選方法，再選性格特點。 */
var RENWU_METHODS = ["外貌","語言","動作","心理"];
var RENWU = [{"text": "陳婆婆頭髮花白，梳得整整齊齊；臉上佈滿皺紋，眼睛卻很有神。她穿着一件深藍色的布衫，袖口補了又補，腳上的布鞋擦得乾乾淨淨。", "methods": ["外貌"], "trait": "樸素整潔", "options": ["樸素整潔", "脾氣暴躁", "能言善辯", "學識淵博"], "explain": "段落只寫陳婆婆的頭髮、臉容和衣着，是外貌描寫；衣着樸素又整潔，反映她樸素整潔。"}, {"text": "「不要緊，我們再試一次。」「你剛才那一步做得很好，慢慢來，我在旁邊陪你。」「失敗了也沒關係，重要的是肯再嘗試。」", "methods": ["語言"], "trait": "善於鼓勵別人", "options": ["善於鼓勵別人", "性格孤僻沉默", "做事粗心大意", "待人冷漠無情"], "explain": "段落只寫人物説的話，是語言描寫；説話內容句句鼓勵別人，反映他善於鼓勵別人。"}, {"text": "放學時，一位低年級同學在樓梯口跌倒，書本散了一地。小明立刻跑過去，扶起同學，蹲下來拾起書本，拍去封面上的灰塵，再一本一本地遞回給他。", "methods": ["動作"], "trait": "熱心助人", "options": ["熱心助人", "膽小怕事", "驕傲自大", "懶惰散漫"], "explain": "段落寫小明跑過去、扶起同學、拾起書本等一連串動作，是動作描寫，反映他熱心助人。"}, {"text": "明天就要上台演講了，她心裏七上八下：萬一忘記台詞怎麼辦？同學會不會笑我？她又想起自己練習了整整一個月，心裏默默告訴自己：只要盡力，就不會後悔。", "methods": ["心理"], "trait": "認真又緊張", "options": ["認真又緊張", "滿不在乎", "驕傲自滿", "漠不關心"], "explain": "段落寫她內心的擔心和想法，是心理描寫，反映她認真又緊張。"}, {"text": "圖書館的管理員戴着圓框眼鏡，頭髮斑白，穿着整齊的襯衫。她温和地説：「慢慢找，不用急。找不到的書，告訴我，我幫你找。」", "methods": ["外貌", "語言"], "trait": "和藹親切", "options": ["和藹親切", "嚴厲苛刻", "沉默寡言", "粗心大意"], "explain": "段落寫管理員的眼鏡、頭髮和衣着，是外貌描寫；又寫她説的話，是語言描寫。説話温和，反映她和藹親切。"}, {"text": "這位消防員身材高大，肩膀寬闊，穿着橙色的制服。火警發生時，他迅速衝進濃煙之中，抱起受困的小孩，沿着樓梯一步一步走下來。", "methods": ["外貌", "動作"], "trait": "勇敢敏捷", "options": ["勇敢敏捷", "膽小退縮", "行動遲緩", "漫不經心"], "explain": "段落寫消防員的身材和制服，是外貌描寫；又寫他衝進火場救人，是動作描寫，反映他勇敢敏捷。"}, {"text": "運動會當天，志豪走到跑道旁，把一瓶水遞給剛跑完的同學，笑着説：「跑得真好！先喝口水，休息一下。」接着，他又扶着同學慢慢走回看台。", "methods": ["語言", "動作"], "trait": "熱心友善", "options": ["熱心友善", "冷漠無情", "驕傲自大", "沉默寡言"], "explain": "段落寫志豪説的話，是語言描寫；又寫他遞水、扶同學的舉動，是動作描寫，反映他熱心友善。"}, {"text": "考試開始了，他緊緊握着筆，手心冒汗，心裏想：這次一定要細心，不可以再犯上次的錯誤。他深深吸了一口氣，一題一題慢慢寫下去。", "methods": ["動作", "心理"], "trait": "緊張但堅持", "options": ["緊張但堅持", "輕鬆自在", "漫不經心", "驕傲自滿"], "explain": "段落寫他握筆、深呼吸、慢慢寫的舉動，是動作描寫；又寫他內心的想法，是心理描寫，反映他緊張但堅持。"}, {"text": "老畫家鬍子花白，臉上的皺紋像一幅地圖，眼睛深邃而明亮。他心裏想着年輕時在海邊寫生的日子，又想起已經離世的老朋友，心裏不禁泛起一陣思念。", "methods": ["外貌", "心理"], "trait": "懷念往事", "options": ["懷念往事", "活潑好動", "能言善辯", "粗枝大葉"], "explain": "段落寫老畫家的鬍子、皺紋和眼睛，是外貌描寫；又寫他內心的回憶和思念，是心理描寫，反映他懷念往事。"}, {"text": "她心裏十分後悔，想：是我弄壞了姐姐的獎杯，一定要親口向她道歉。於是她説：「姐姐，對不起，我不小心弄壞了你的獎杯，我會用零用錢買一個新的賠給你。」", "methods": ["語言", "心理"], "trait": "勇於認錯", "options": ["勇於認錯", "推卸責任", "驕傲自大", "沉默寡言"], "explain": "段落寫她內心的後悔和想法，是心理描寫；又寫她道歉的話，是語言描寫，反映她勇於認錯。"}];

/* 人物描寫題庫擴充：工作紙四段照用，再加新段落，共三十段，每次抽六段。 */
var RENWU_EXTRA = [{"text": "這位老漁夫皮膚黝黑，臉上佈滿皺紋，雙手粗糙有力，穿着一件褪色的外套。", "methods": ["外貌"], "trait": "樸素勤勞", "options": ["樸素勤勞", "衣着華麗", "活潑開朗", "愁眉苦臉"], "explain": "段落只寫老漁夫的皮膚、臉容、雙手和衣着，是外貌描寫；皮膚黝黑、雙手粗糙、衣着褪色，反映他樸素勤勞。"}, {"text": "當晶晶得知姐姐忘記替她買漫畫書後，心裏十分生氣，想：姐姐答應過我的，怎麼可以忘記！她把課本扔到地上，頭也不回地衝回房間。", "methods": ["動作", "心理"], "trait": "脾氣暴躁", "options": ["脾氣暴躁", "温柔體貼", "膽小怕事", "沉着冷靜"], "explain": "段落寫晶晶心裏生氣和內心的想法，是心理描寫；又寫她扔課本、衝回房間的舉動，是動作描寫，反映她脾氣暴躁。"}, {"text": "小息時，班長嘉卓看到轉校生低下頭，默不作聲，坐在課室一旁。他馬上走到新同學的跟前，禮貌地説：「你好。我的名字是王嘉卓。你以後有甚麼問題也可以告訴我。」接着，他更帶新同學到電腦室去。他倆一起上網，一起玩電腦遊戲。", "methods": ["語言", "動作"], "trait": "友善熱心", "options": ["友善熱心", "冷漠無情", "驕傲自大", "沉默寡言"], "explain": "段落寫嘉卓説的話，是語言描寫；又寫他帶新同學到電腦室的舉動，是動作描寫，反映他待人友善、熱心助人。"}, {"text": "一個金燦燦的「最佳足球員」獎杯終於在我手中了。全場觀眾為我歡呼、喝采。我心想：我今天能奪得這個榮譽，不只是自己付出的汗水，也是教練、隊友幫助的成果。我迫不及待跑去跟他們相擁，跟他們分享這份喜悦，淚水在我的眼眶不停打轉。此刻的感覺既真實又虛幻，真不知該怎樣形容了！", "methods": ["動作", "心理"], "trait": "不忘功勞", "options": ["不忘功勞", "驕傲自大", "膽小退縮", "漫不經心"], "explain": "段落寫「我」跑去與教練、隊友相擁的舉動，是動作描寫；又寫內心的想法，是心理描寫。「我」記得榮譽是教練及隊友幫助的成果，反映「我」不忘功勞。"}, {"text": "守衞員身材魁梧，肩膀寬厚，穿着筆挺的制服，皮鞋擦得發亮。", "methods": ["外貌"], "trait": "威武整潔", "options": ["威武整潔", "膽小怕事", "能言善辯", "多愁善感"], "explain": "段落只寫守衞員的身材和衣着，是外貌描寫，反映他威武整潔。"}, {"text": "「這道題我懂，我教你。」「先看清楚題目，再一步一步算。」「你做對了，繼續努力！」", "methods": ["語言"], "trait": "樂於教人", "options": ["樂於教人", "沉默寡言", "粗心大意", "驕傲自大"], "explain": "段落只寫人物説的話，是語言描寫；説話內容是教導和鼓勵別人，反映他樂於教人。"}, {"text": "小女孩蹲下來，輕輕抱起受傷的小鳥，放進紙盒裏，再把紙盒捧到老師面前。", "methods": ["動作"], "trait": "愛護動物", "options": ["愛護動物", "膽小退縮", "脾氣暴躁", "懶惰散漫"], "explain": "段落寫小女孩抱起小鳥、放進紙盒等一連串動作，是動作描寫，反映她愛護動物。"}, {"text": "他心裏暗暗下定決心：無論多困難，也要把這件事做完。他又想起父母的期望，更覺得自己不能半途放棄。", "methods": ["心理"], "trait": "意志堅定", "options": ["意志堅定", "輕言放棄", "滿不在乎", "驕傲自滿"], "explain": "段落寫他內心的決心和想法，是心理描寫，反映他意志堅定。"}, {"text": "老婆婆頭髮銀白，臉上滿是笑紋，穿着花布衫。她慈祥地説：「孩子，慢慢吃，婆婆再給你添飯。」", "methods": ["外貌", "語言"], "trait": "慈祥親切", "options": ["慈祥親切", "嚴厲苛刻", "沉默寡言", "粗心大意"], "explain": "段落寫老婆婆的頭髮、臉容和衣着，是外貌描寫；又寫她説的話，是語言描寫，反映她慈祥親切。"}, {"text": "運動員身材高大，手臂結實。他助跑幾步，高高躍起，把籃球投進籃框。", "methods": ["外貌", "動作"], "trait": "身手敏捷", "options": ["身手敏捷", "行動遲緩", "膽小退縮", "漫不經心"], "explain": "段落寫運動員的身材，是外貌描寫；又寫他助跑、躍起、投籃的舉動，是動作描寫，反映他身手敏捷。"}, {"text": "班長站起來，拍拍手説：「大家安靜，我們一起把課室收拾好。」説完便拿起掃帚，帶頭打掃。", "methods": ["語言", "動作"], "trait": "有領導才能", "options": ["有領導才能", "膽小怕事", "自私自利", "沉默寡言"], "explain": "段落寫班長説的話，是語言描寫；又寫他拍手、拿掃帚帶頭打掃的舉動，是動作描寫，反映他有領導才能。"}, {"text": "她緊緊握着扶手，一步一步走上高台，心裏既害怕又興奮，想着：我一定要完成這次表演。", "methods": ["動作", "心理"], "trait": "勇敢堅持", "options": ["勇敢堅持", "膽小放棄", "滿不在乎", "驕傲自滿"], "explain": "段落寫她握着扶手、走上高台的舉動，是動作描寫；又寫她內心的害怕和決心，是心理描寫，反映她勇敢堅持。"}, {"text": "小男孩身形瘦小，穿着寬大的外套。他心裏想：雖然我個子小，但只要努力練習，一樣可以踢好足球。", "methods": ["外貌", "心理"], "trait": "積極上進", "options": ["積極上進", "自暴自棄", "驕傲自大", "懶惰散漫"], "explain": "段落寫小男孩的身形和衣着，是外貌描寫；又寫他內心的想法，是心理描寫，反映他積極上進。"}, {"text": "她心裏十分感激，想着要好好報答老師。她説：「老師，謝謝您一直耐心教導我，我會更加努力。」", "methods": ["語言", "心理"], "trait": "懂得感恩", "options": ["懂得感恩", "忘恩負義", "沉默寡言", "驕傲自大"], "explain": "段落寫她內心的感激，是心理描寫；又寫她道謝的話，是語言描寫，反映她懂得感恩。"}, {"text": "廚師切菜、炒菜、調味，動作俐落，不一會兒便把三道菜端上桌。", "methods": ["動作"], "trait": "手藝熟練", "options": ["手藝熟練", "粗心大意", "行動遲緩", "漫不經心"], "explain": "段落寫廚師切菜、炒菜、調味等一連串動作，是動作描寫，反映他手藝熟練。"}, {"text": "明天是好友的生日，她心裏盤算着送甚麼禮物：書本太普通，手工卡片更有心意。她越想越期待，希望好友收到禮物時會開心。", "methods": ["心理"], "trait": "細心體貼", "options": ["細心體貼", "粗心大意", "漠不關心", "驕傲自大"], "explain": "段落寫她內心的盤算和期待，是心理描寫，反映她細心體貼。"},{"text": "護士扶着婆婆慢慢走，輕聲説：「小心台階，我扶着您。」", "methods": ["語言", "動作"], "trait": "體貼入微", "options": ["體貼入微", "粗心大意", "冷漠無情", "沉默寡言"], "explain": "段落寫護士説的話，是語言描寫；又寫她扶着婆婆走的舉動，是動作描寫，反映她體貼入微。"},{"text": "小妹妹扎着兩條辮子，眼睛圓圓的，穿着粉紅色的裙子。", "methods": ["外貌"], "trait": "天真可愛", "options": ["天真可愛", "愁眉苦臉", "衣着邋遢", "身材魁梧"], "explain": "段落只寫小妹妹的髮型、眼睛和衣着，是外貌描寫，反映她天真可愛。"},{"text": "他心裏既緊張又期待，想着一定要好好表現。他説：「我準備好了，可以開始。」", "methods": ["語言", "心理"], "trait": "認真自信", "options": ["認真自信", "滿不在乎", "膽小退縮", "驕傲自大"], "explain": "段落寫他內心的緊張和期待，是心理描寫；又寫他説的話，是語言描寫，反映他認真自信。"},{"text": "園丁澆水、施肥、修剪枝葉，把花園打理得井井有條。", "methods": ["動作"], "trait": "勤勞細心", "options": ["勤勞細心", "懶惰散漫", "粗心大意", "脾氣暴躁"], "explain": "段落寫園丁澆水、施肥、修剪枝葉等一連串動作，是動作描寫，反映他勤勞細心。"}];
RENWU = RENWU.concat(RENWU_EXTRA);
RENWU.forEach(function(q, i){ q._id = "renwu-" + i; });
function startRenwu(){
  var mount = document.getElementById("renwuMount");
  var questions = drawRotating(RENWU, 6, "renwu", function(q){ return q.text; });
  var idx = 0, score = 0, newStars = 0;
  function render(){
    var q = questions[idx];
    var chosen = {}, methodDone = false, methodRight = false;
    mount.innerHTML =
      '<div class="quizbox">' +
        '<div class="qmeta"><span>人物描寫 · 第 ' + (idx+1) + ' / ' + questions.length + ' 段</span>' +
        '<span>已答對 ' + score + ' 段</span></div>' +
        '<div class="bar"><i style="width:' + Math.round(idx/questions.length*100) + '%"></i></div>' +
        '<div class="passage">' + esc(q.text) + '</div>' +
        '<p class="qtext">第一步：這段文字用了哪種人物描寫方法？（可以多選）</p>' +
        '<div class="methodgrid">' +
          shuffle(RENWU_METHODS).map(function(mm){
            return '<button type="button" class="method-btn" data-method="' + mm + '" aria-pressed="false">' + mm + '描寫</button>';
          }).join("") +
        '</div>' +
        '<div class="feedback" role="status" data-role="fb1"></div>' +
        '<div class="quizfoot"><button type="button" class="btn primary" data-act="check-method" disabled>檢查答案</button></div>' +
        '<div data-role="step2"></div>' +
      '</div>';
    var checkBtn = mount.querySelector('[data-act="check-method"]');
    mount.querySelectorAll(".method-btn").forEach(function(btn){
      btn.addEventListener("click", function(){
        if(methodDone) return;
        var mm = btn.getAttribute("data-method");
        if(chosen[mm]) delete chosen[mm]; else chosen[mm] = true;
        btn.setAttribute("aria-pressed", chosen[mm] ? "true" : "false");
        checkBtn.disabled = Object.keys(chosen).length === 0;
      });
    });
    checkBtn.addEventListener("click", function(){
      if(methodDone) return;
      methodDone = true;
      var picked = Object.keys(chosen);
      methodRight = picked.length === q.methods.length &&
        q.methods.every(function(mm){ return chosen[mm]; });
      mount.querySelectorAll(".method-btn").forEach(function(btn){
        var mm = btn.getAttribute("data-method");
        btn.disabled = true;
        if(q.methods.indexOf(mm) >= 0) btn.classList.add("right");
        else if(chosen[mm]) btn.classList.add("wrong");
      });
      checkBtn.disabled = true;
      var fb = mount.querySelector('[data-role="fb1"]');
      fb.className = "feedback show " + (methodRight ? "good" : "bad");
      fb.innerHTML = '<p class="verdict">' + (methodRight ? "答對了！" :
        "未答對，正確答案是「" + q.methods.join("描寫、") + "描寫」。") + '</p>' +
        petSayHTML(methodRight ? "correct" : "wrong");
      renderStep2(q, methodRight);
    });
  }
  function renderStep2(q, methodRight){
    var box = mount.querySelector('[data-role="step2"]');
    var options = shuffle(q.options);
    box.innerHTML =
      '<p class="qtext" style="margin-top:22px">第二步：這段文字反映人物甚麼性格或特點？</p>' +
      '<div class="opts">' +
        options.map(function(opt, i){
          return '<button type="button" class="opt" data-trait="' + esc(opt) + '">' +
                 '<span class="letter">' + LETTERS[i] + '</span>' + esc(opt) + '</button>';
        }).join("") +
      '</div>' +
      '<div class="feedback" role="status" data-role="fb2"></div>' +
      '<div class="quizfoot" data-role="foot"></div>';
    box.querySelectorAll(".opt").forEach(function(btn){
      btn.addEventListener("click", function(){
        var traitRight = btn.getAttribute("data-trait") === q.trait;
        box.querySelectorAll(".opt").forEach(function(b){
          b.disabled = true;
          if(b.getAttribute("data-trait") === q.trait) b.classList.add("right");
          else if(b === btn) b.classList.add("wrong");
        });
        var both = methodRight && traitRight;
        var gotStar = false;
        if(both){
          score++;
          var id = q._id;
          if(!starEarned[id]){ starEarned[id] = true; addStars(1); newStars++; gotStar = true; }
        }
        var fb = box.querySelector('[data-role="fb2"]');
        fb.className = "feedback show " + (both ? "good" : "bad");
        fb.innerHTML = '<p class="verdict">' + (both ? "兩步都答對了！" + (gotStar ? " ★ +1" : "") :
          traitRight ? "性格選對了，但描寫方法未選對。" :
          "未答對，正確答案是「" + esc(q.trait) + "」。") + '</p><p>' + esc(q.explain) + '</p>' +
          petSayHTML(both ? "correct" : "wrong");
        var foot = box.querySelector('[data-role="foot"]');
        var next = document.createElement("button");
        next.type = "button"; next.className = "btn primary";
        next.textContent = idx + 1 < questions.length ? "下一段" : "看成績";
        next.addEventListener("click", function(){
          idx++;
          if(idx < questions.length) render(); else renderResult();
        });
        foot.appendChild(next);
        next.focus();
      });
    });
  }
  var bonusGiven = false;
  function renderResult(){
    var total = questions.length, starRow = "", bonus = 0;
    if(score === total && total > 1 && !bonusGiven){
      bonusGiven = true; bonus = 5; addStars(5); newStars += 5;
    }
    for(var i = 0; i < total; i++) starRow += i < score ? "★" : "☆";
    var msg = score === total ? "全部答對，太厲害了！"
            : score >= total * 0.7 ? "做得很好，繼續努力！"
            : "不要緊，看看上面四種方法的講解再試一次吧！";
    mount.innerHTML =
      '<div class="quizbox"><div class="result">' +
        '<p class="big">答對 ' + score + ' / ' + total + ' 段</p>' +
        '<p class="stars" aria-hidden="true">' + starRow + '</p>' +
        '<p>' + msg + (newStars > 0 ? "今次新增 " + newStars + " 顆星星，累計星星共有 " + totalStars + " 顆。" : "") +
          (bonus > 0 ? "（全部答對，額外獎勵 ★ +5）" : "") + '</p>' +
        petSayHTML(score === total ? "full" : score >= total * 0.7 ? "correct" : "wrong") +
        '<div class="quizfoot" style="justify-content:center">' +
          '<button type="button" class="btn primary" data-act="again">再做一次</button>' +
          '<button type="button" class="btn" data-act="back">返回語文運用</button>' +
        '</div>' +
      '</div></div>';
    mount.querySelector('[data-act="again"]').addEventListener("click", startRenwu);
    mount.querySelector('[data-act="back"]').addEventListener("click", function(){ showView("usage"); });
  }
  render();
}


/* ================= 寵物系統（原型） =================
   狀態讀寫集中在 loadPet / savePet：原型用 localStorage 保存，
   之後 Hermes 接駁帳戶時，只需改這兩個函數（改為跟學生帳戶讀寫），
   其餘寵物邏輯不用改。星星分兩本帳：pet.stars = 可用星星（換食物／買飾物扣減），
   pet.totalStars = 累計星星（永不減少，龍虎榜排名）；Hermes 跟帳戶儲存兩者，
   連同 pet.accessories（已買飾物 owned + 戴緊邊件 wearing）一併 per-account 保存。 */
var PET_KEY = "yu-wen-jia-you-zhan-p5-pet-v1";
var pet = null;
var petSpeech = "";
var lastLine = {};
var PET_LINES = {
  greet: ["你好！今天也一起温習吧。", "你回來了！我等你很久了。", "見到你真開心，我們開始吧！", "今天想先做哪一部分呢？"],
  correct: ["答對了，繼續加油！", "太好了，你真棒！", "答對了，下一題也難不倒你！", "好厲害，繼續保持！"],
  wrong: ["不要緊，再試一次，你可以的！", "沒關係，看看解釋，下次一定答對。", "不要灰心，我們一起慢慢學。", "錯了也不要緊，記住答案就好。"],
  full: ["全部答對，太厲害了！", "滿分！你今天狀態真好！", "全部答對，我為你驕傲！"],
  feed: ["謝謝你，這個真好吃！", "吃飽了，我又有力氣陪你温習了！", "好香呀，謝謝你！",
         "真好吃，謝謝你！", "吃得真滿足，渾身是勁！", "謝謝你餵我，我會陪你繼續温習。"],
  grow: ["我長大了！謝謝你一直餵我。", "你看，我變大了！", "我長得又大又圓了！"],
  baby: ["我生了寶寶！你看，牠多可愛！", "寶寶出生了！以後我們一起温習。"],
  tap: ["嘻嘻，好癢呀！", "你來找我玩嗎？真開心！", "陪我玩一會兒，再一起温習吧！", "摸摸頭，我最喜歡你了！", "今天也要一起努力呀！"],
  unlockAdult: ["我長大了，現在是成年了！謝謝你一直餵我。"],
  unlockChubby: ["我變得肥嘟嘟了！你看，我圓了好多！"],
  unlockBaby: ["我生了寶寶！你看，牠坐在我旁邊，多可愛！"],
  unlockBaby2: ["我又生了寶寶！你看，大寶寶變得肥嘟嘟，旁邊還有小寶寶！"],
  unlockBaby6: ["我生了六個寶寶！屋裏熱鬧極了！"],
  unlockBaby12: ["十二個寶寶！成間屋都是寶寶，陪你一起温習！"]
};
/* 成長門檻（成長點數，餵食即加，好快餵得肥、BB 遞增）：
   幼年 0、成年 20、肥嘟嘟 50、生 BB 90、生第二個 BB 140（第一個 BB 變肥嘟嘟）、
   六個 BB 220、十二個 BB 320（最終階段，成屋 BB）。
   img = PET_IMAGES 的圖鍵；zoom = 場景放大倍數；pos = object-position；
   face/bowl = 面部／空碟在場景的百分比位置（未放大時）。 */
var PET_STAGES = [
  {key:"young",  label:"幼年",               at:0,   img:"normal", zoom:1.0,  pos:"11% 50%", face:[32,42], bowl:[77,76], line:null},
  {key:"adult",  label:"成年",               at:20,  img:"normal", zoom:1.20, pos:"11% 50%", face:[32,42], bowl:[77,76], line:"unlockAdult"},
  {key:"chubby", label:"肥嘟嘟",             at:50,  img:"chubby", zoom:1.12, pos:"11% 50%", face:[32,42], bowl:[77,76], line:"unlockChubby"},
  {key:"baby",   label:"肥嘟嘟 · 已有 BB",   at:90,  img:"baby",   zoom:1.32, pos:"11% 50%", face:[37,43], bowl:[77,76], line:"unlockBaby"},
  {key:"baby2",  label:"肥嘟嘟 · 已有兩個 BB", at:140, img:"baby2", zoom:1.18, pos:"11% 50%", face:[38,44], bowl:[77,76], line:"unlockBaby2"},
  {key:"baby6",  label:"肥嘟嘟 · 已有六個 BB", at:220, img:"baby6", zoom:1.0,  pos:"18% 50%", face:[37,50], bowl:[63,76], line:"unlockBaby6"},
  {key:"baby12", label:"肥嘟嘟 · 已有十二個 BB", at:320, img:"baby12", zoom:1.0, pos:"35% 50%", face:[25,50], bowl:[53,76], line:"unlockBaby12"}
];
var PET_BABY_AT = 90;
var PET_FOODS = {
  cat: [
    {id:"fish", name:"小魚乾", price:5, feed:5, desc:"小食 · 成長點數 +5"},
    {id:"can", name:"罐頭", price:15, feed:15, desc:"正餐 · 成長點數 +15"},
    {id:"feast", name:"大餐", price:40, feed:40, desc:"豐富大餐 · 成長點數 +40"}
  ],
  dog: [
    {id:"bone", name:"骨頭", price:5, feed:5, desc:"小食 · 成長點數 +5"},
    {id:"drumstick", name:"雞腿", price:15, feed:15, desc:"正餐 · 成長點數 +15"},
    {id:"feast", name:"大餐", price:40, feed:40, desc:"豐富大餐 · 成長點數 +40"}
  ]
};
/* 飾物店：價格用可用星星計，買咗永久擁有，可隨時換戴／除下；
   累計星星永不扣減。圖檔 assets/accessory-{id}.webp（暖房風裁切圖） */
var PET_ACCESSORIES = [
  {id:"bow", name:"蝴蝶結", price:20, desc:"紅色蝴蝶結，精神又醒目",
   thanks:"謝謝你！這個蝴蝶結真漂亮，我很喜歡！"},
  {id:"beanie", name:"冷帽", price:30, desc:"天空藍冷帽，暖笠笠",
   thanks:"謝謝你！這頂冷帽很暖，我很喜歡！"},
  {id:"scarf", name:"圍巾", price:30, desc:"暖黃圍巾，冬天必備",
   thanks:"謝謝你！圍上圍巾，整個人都暖了！"},
  {id:"glasses", name:"眼鏡", price:40, desc:"圓框眼鏡，斯文有學問",
   thanks:"謝謝你！戴上眼鏡，我是不是很有學問？"},
  {id:"plush-hood", name:"毛公仔頭套", price:50, desc:"毛茸茸熊仔頭套，軟綿綿",
   thanks:"謝謝你！這個頭套軟綿綿的，太舒服了！"},
  {id:"necklace", name:"星星頸鏈", price:60, desc:"珍珠星星頸鏈，閃閃發亮",
   thanks:"謝謝你！星星頸鏈閃閃發亮，我很喜歡！"},
  {id:"crown", name:"皇冠", price:80, desc:"金色皇冠，威風凜凜",
   thanks:"謝謝你！戴上皇冠，我是不是很威風？"}
];
function accessoryById(id){
  var found = null;
  PET_ACCESSORIES.forEach(function(a){ if(a.id === id) found = a; });
  return found;
}
function defaultPet(){
  return {type:null, name:"", stars:0, totalStars:0, totalFeed:0,
          baby:false, babyFeed:0, lastSeen:Date.now(), starEarned:{},
          accessories:{owned:[], wearing:null}};
}
function loadPet(){
  var data = null;
  try{ data = JSON.parse(window.localStorage.getItem(PET_KEY) || "null"); }catch(e){ data = null; }
  var p = defaultPet();
  if(data && typeof data === "object"){
    ["type","name","stars","totalStars","totalFeed","baby","babyFeed","lastSeen","starEarned","accessories"] /* 舊存檔的飽食度／考試模式欄位直接忽略，不影響其他資料 */
      .forEach(function(k){ if(data[k] !== undefined) p[k] = data[k]; });
    /* 舊存檔遷移：未有累計星星時，現有星星同時作累計同可用起始值 */
    if(data.totalStars === undefined) p.totalStars = p.stars;
  }
  /* 飾物存檔整理：舊存檔未有 accessories 時由空開始；
     只保留真實存在的飾物 id，戴緊嗰件必須係已買嘅 */
  var acc = (p.accessories && typeof p.accessories === "object") ? p.accessories : {};
  var owned = [];
  (Array.isArray(acc.owned) ? acc.owned : []).forEach(function(id){
    if(accessoryById(id) && owned.indexOf(id) < 0) owned.push(id);
  });
  p.accessories = {owned:owned,
    wearing:(acc.wearing && owned.indexOf(acc.wearing) >= 0) ? acc.wearing : null};
  if(p.totalStars < p.stars) p.totalStars = p.stars;
  /* 舊存檔遷移：成長點數按新門檻對圖，入頁即顯示正確階段
     （例如舊存檔 100 點即顯示連 BB 圖、150 點即顯示兩個 BB 圖），
     不依賴舊存檔有沒有 baby 標記 */
  p.totalFeed = Math.max(0, Number(p.totalFeed) || 0);
  if(p.totalFeed >= PET_BABY_AT) p.baby = true;
  p.lastSeen = Date.now();
  return p;
}
function savePet(){
  if(!pet) return;
  pet.lastSeen = Date.now();
  try{ window.localStorage.setItem(PET_KEY, JSON.stringify(pet)); }catch(e){}
  if(typeof stateSave === "function") stateSave();
}
function addStars(n){
  /* 答對／全對／試玩加星：累計同可用同時增加 */
  stars += n;
  totalStars += n;
  if(pet){ pet.stars = stars; pet.totalStars = totalStars; savePet(); }
  updateStars(true);
  renderShop();
  renderAccessoryShop();
}
function petStage(){
  var stage = PET_STAGES[0];
  PET_STAGES.forEach(function(st){ if(pet && pet.totalFeed >= st.at) stage = st; });
  /* 舊存檔已有 baby 標記但點數未到新門檻時，至少顯示連 BB 階段，不倒退 */
  if(pet && pet.baby && PET_STAGES.indexOf(stage) < 3) stage = PET_STAGES[3];
  return stage;
}
function petNextStage(){
  var i = PET_STAGES.indexOf(petStage());
  return i < PET_STAGES.length - 1 ? PET_STAGES[i + 1] : null;
}
function petLine(kind){
  var lines = PET_LINES[kind] || PET_LINES.greet;
  var line = lines[Math.floor(Math.random() * lines.length)];
  if(lines.length > 1 && line === lastLine[kind]){
    line = lines[(lines.indexOf(line) + 1) % lines.length];
  }
  lastLine[kind] = line;
  return line;
}
function petSay(kind){
  petSpeech = petLine(kind);
  var bubble = document.getElementById("petBubble");
  if(bubble) bubble.textContent = petSpeech;
}
/* 講嘢直接彈在寵物圖上面（㩒寵物／餵食共用）：手機不用捲去看側邊對話框。
   feed=true 時用更大、最高層的餵食泡泡；停留毫秒數由呼叫者決定，
   連續觸發會即刻換新句並重新計時。 */
var petSceneSayTimer = null;
function showPetSceneSay(feed, holdMs, grow){
  var scene = document.getElementById("petScene");
  if(!scene) return;
  var say = scene.querySelector(".tap-say");
  if(!say){
    say = document.createElement("span");
    say.className = "tap-say";
    say.setAttribute("role", "status");
    scene.appendChild(say);
  }
  say.classList.toggle("feed-say", !!feed);
  say.classList.toggle("grow-say", !!grow);
  say.textContent = ((pet && pet.name) || "寵物") + "：" + petSpeech;
  say.classList.remove("show"); void say.offsetWidth; say.classList.add("show");
  if(petSceneSayTimer) window.clearTimeout(petSceneSayTimer);
  petSceneSayTimer = window.setTimeout(function(){
    say.classList.remove("show");
    petSceneSayTimer = null;
  }, holdMs || 2600);
}
function petGreetKind(){
  return "greet";
}

/* ---- 寵物日式暖房圖（虎斑貓／柴犬，Maggie 批准版畫風） ----
   每階段一張專屬圖，都是動畫 WebP（48 幀、4 秒循環：眨眼、身體呼吸感、
   窗外落雪、茶杯蒸氣）；*-still.webp 是靜態版，裝置設定「減少動態」時改用靜態圖。
   階段對圖（門檻見 PET_STAGES）：幼年／成年用正常圖（成年放大 1.20 倍）、
   肥嘟嘟用肥嘟嘟專屬圖、生 BB 用連 BB 圖、第二個 BB 用兩個 BB 圖
   （第一個 BB 已變肥嘟嘟）、六個 BB／十二個 BB 用成屋 BB 圖兼加闊畫面。
   圖左下角有階段徽章（顏色逐階段唔同），成長嗰刻徽章彈跳 + 慶祝泡泡；
   餵食達門檻即時換圖，唔使重新整理；舊存檔入頁即按點數顯示正確圖。 */
var PET_IMAGES = {
  cat: {normal:"assets/pet-cat-normal.webp", chubby:"assets/pet-cat-chubby.webp",
        baby:"assets/pet-cat-baby.webp", baby2:"assets/pet-cat-baby2.webp",
        baby6:"assets/pet-cat-baby6.webp", baby12:"assets/pet-cat-baby12.webp",
        normalStill:"assets/pet-cat-normal-still.webp", chubbyStill:"assets/pet-cat-chubby-still.webp",
        babyStill:"assets/pet-cat-baby-still.webp", baby2Still:"assets/pet-cat-baby2-still.webp",
        baby6Still:"assets/pet-cat-baby6-still.webp", baby12Still:"assets/pet-cat-baby12-still.webp"},
  dog: {normal:"assets/pet-dog-normal.webp", chubby:"assets/pet-dog-chubby.webp",
        baby:"assets/pet-dog-baby.webp", baby2:"assets/pet-dog-baby2.webp",
        baby6:"assets/pet-dog-baby6.webp", baby12:"assets/pet-dog-baby12.webp",
        normalStill:"assets/pet-dog-normal-still.webp", chubbyStill:"assets/pet-dog-chubby-still.webp",
        babyStill:"assets/pet-dog-baby-still.webp", baby2Still:"assets/pet-dog-baby2-still.webp",
        baby6Still:"assets/pet-dog-baby6-still.webp", baby12Still:"assets/pet-dog-baby12-still.webp"}
};
var petReducedMotion = !!(window.matchMedia &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches);
/* 有沒有 BB 以成長點數為準，唔單靠存檔標記，舊存檔都即刻對圖 */
function hasBaby(){
  return !!(pet && (pet.baby || pet.totalFeed >= PET_BABY_AT));
}
function petStageKey(){
  return petStage().key;
}
function petStageImageSrc(stage){
  var type = (pet && pet.type) || "cat";
  return PET_IMAGES[type][stage.img + (petReducedMotion ? "Still" : "")];
}
/* 戴緊飾物時場景圖換成真戴圖（貓狗各七款，飾物真係戴上身，唔用貼圖疊加；
   減少動態時用靜態版 *-still.webp）；除下即刻返去階段圖。
   已生 BB 時改用「戴飾物連 BB」真戴圖，BB 數量跟階段對應，唔會戴住飾物就唔見 BB：
   assets/pet-{cat|dog}-worn-{飾物}-{baby|baby2|baby6|baby12}.webp
   （以各 BB 階段圖為底逐款畫：主寵戴飾物、BB 全部保留；動畫版窗外落雪，
   另加 CSS 輕微呼吸放大）。未生 BB 用原本真戴圖 pet-{type}-worn-{飾物}.webp。 */
function wearingAccessory(){
  return (pet && pet.type && pet.accessories)
    ? accessoryById(pet.accessories.wearing) : null;
}
function petWornImageSrc(accId, stage){
  var babySuffix = (stage && stage.key.indexOf("baby") === 0)
    ? "-" + stage.key : "";
  return "assets/pet-" + pet.type + "-worn-" + accId + babySuffix +
    (petReducedMotion ? "-still" : "") + ".webp";
}
function petImageSrcForStage(stage){
  var acc = wearingAccessory();
  if(acc) return petWornImageSrc(acc.id, stage);
  return petStageImageSrc(stage);
}
function petImageSrc(){
  return petImageSrcForStage(petStage());
}
function petPickSrc(type){
  /* 揀寵物用靜態圖（輕；唔使一開頁就載入兩隻郁動大圖） */
  return PET_IMAGES[type]["normalStill"];
}
function petZoom(){
  if(!pet || !pet.type) return 1;
  /* 真戴圖同正常圖同一構圖：跟階段放大保持連貫，
     但生 BB 階段嘅大放大（1.32）封頂 1.20，唔好裁走頭套／皇冠 */
  if(wearingAccessory()) return Math.min(petStage().zoom, 1.20);
  return petStage().zoom;
}
/* 預載下一階段圖（戴緊飾物就預載下一階段嘅連 BB 真戴圖），
   餵食達門檻換圖嗰刻即刻顯示，唔會閃空白 */
var petPreloadedSrc = "";
function preloadPetNext(){
  if(!pet || !pet.type) return;
  var next = petNextStage();
  if(!next) return;
  var src = petImageSrcForStage(next);
  if(src === petPreloadedSrc) return;
  petPreloadedSrc = src;
  var im = new Image();
  im.src = src;
}
/* 放大中心（同 CSS transform-origin 一致），用來換算碟同面部位置 */
var PET_ZOOM_ORIGIN = {x:48, y:66};
function petZoomedPos(x, y){
  var z = petZoom();
  return {x: PET_ZOOM_ORIGIN.x + (x - PET_ZOOM_ORIGIN.x) * z,
          y: PET_ZOOM_ORIGIN.y + (y - PET_ZOOM_ORIGIN.y) * z};
}
/* 檯面只有一隻空碟（無麵包）：餵食動畫飛向低桌空碟位置（每階段場景百分比
   見 PET_STAGES.bowl，已按裁切／闊畫面換算；放大後按 zoom 換算跟住碟走） */
function petBowlPos(){
  var b = petStage().bowl;
  var p = petZoomedPos(b[0], b[1]);
  return {left: Math.min(93, p.x) + "%", top: Math.min(88, p.y) + "%"};
}
/* 圖中寵物面部位置（每階段場景百分比見 PET_STAGES.face，放大後換算），
   心心由此升起；有 BB 時取成人與 BB 之間 */
function petFacePos(){
  var f = petStage().face;
  return petZoomedPos(f[0], f[1]);
}
function petSceneAlt(){
  var acc = wearingAccessory();
  return esc((pet && pet.name) || "寵物") + "的小房間（" + petStage().label +
    (acc ? "，戴著" + acc.name : "") + "）";
}
function petSceneHTML(){
  return '<img class="pet-photo" src="' + petImageSrc() + '" alt="' + petSceneAlt() + '"' +
    ' style="--pet-zoom:' + petZoom() + ';object-position:' + petStage().pos + '" draggable="false">';
}
/* 食物圖：暖房寫實風（同寵物圖同一畫風），貓狗各三款，檔案在 assets/food-{cat|dog}-{id}.webp */
function foodPhoto(food, decorative){
  return '<img class="food-photo" src="assets/food-' + pet.type + '-' + food.id + '.webp" alt="' +
    (decorative ? "" : esc(food.name)) + '" loading="lazy" draggable="false">';
}

/* 開心彈跳（㩒寵物／餵食共用）：移除 class 強制 reflow 再加返，連續㩒即刻重播 */
var petPlayTimer = null;
function playPetBounce(){
  var scene = document.getElementById("petScene");
  if(!scene) return;
  if(petPlayTimer) window.clearTimeout(petPlayTimer);
  scene.classList.remove("playing");
  void scene.offsetWidth;
  scene.classList.add("playing");
  petPlayTimer = window.setTimeout(function(){
    scene.classList.remove("playing");
    petPlayTimer = null;
  }, 950);
}
/* ---- 首頁寵物區渲染 ---- */
function nextMilestone(){
  /* 只顯示還差多少點，不預先透露成長後的樣子 */
  var next = petNextStage();
  if(!next)
    return {at:null, text:"已經完成成長，十二個 BB 會陪你一起温習。"};
  return {at:next.at, text:"還差 " + (next.at - pet.totalFeed) + " 點便會成長。"};
}
function renderPet(){
  if(!pet) return;
  if(hasBaby() && !pet.baby){ pet.baby = true; savePet(); }
  var stage = petStage();
  /* 原地更新場景圖（唔重建 DOM）：成長時 zoom 用 CSS transition 平滑放大，
     換 BB 圖只換 src，動畫唔會重播、對話泡泡唔會被抹走，即時睇到變化 */
  var sceneEl = document.getElementById("petScene");
  var img = sceneEl.querySelector("img.pet-photo");
  if(!img){
    sceneEl.innerHTML = petSceneHTML();
  } else {
    var src = petImageSrc();
    if(img.getAttribute("src") !== src) img.setAttribute("src", src);
    img.style.setProperty("--pet-zoom", petZoom());
    img.style.objectPosition = stage.pos;
    img.alt = petSceneAlt();
  }
  sceneEl.setAttribute("data-stage", petStageKey());
  var wearing = wearingAccessory();
  if(wearing) sceneEl.setAttribute("data-wearing", wearing.id);
  else sceneEl.removeAttribute("data-wearing");
  document.getElementById("petName").textContent = pet.name || "我的寵物";
  document.getElementById("petStage").textContent = stage.label;
  preloadPetNext();
  document.getElementById("petStarCount").textContent = stars;
  document.getElementById("petTotalStarCount").textContent = totalStars;
  var next = nextMilestone();
  var prevAt = stage.at;
  var pct = next.at === null ? 100
    : Math.round((pet.totalFeed - prevAt) / (next.at - prevAt) * 100);
  document.getElementById("growthBar").style.width = Math.max(0, Math.min(100, pct)) + "%";
  document.getElementById("growthVal").textContent = pet.totalFeed;
  document.getElementById("petNext").textContent = next.text;
  if(petSpeech) document.getElementById("petBubble").textContent = petSpeech;
  renderShop();
  renderAccessoryShop();
}
function renderShop(){
  var grid = document.getElementById("foodGrid");
  if(!grid || !pet || !pet.type) return;
  /* 預載餵食飛圖，㩒買嗰刻即刻飛得，唔閃空白 */
  PET_FOODS[pet.type].forEach(function(food){
    var im = new Image();
    im.src = "assets/food-" + pet.type + "-" + food.id + "-fly.webp";
  });
  document.getElementById("shopLead").textContent =
    "你有 " + stars + " 顆可用星星。用可用星星換食物餵" + (pet.name || "寵物") +
    "，成長點數即時增加，牠會慢慢長大；累計星星 " + totalStars + " 顆不會減少。";
  grid.innerHTML = PET_FOODS[pet.type].map(function(food){
    var afford = stars >= food.price;
    return '<div class="food">' + foodPhoto(food) + '<div class="food-body">' +
      '<span class="fname">' + food.name + '</span>' +
      '<span class="fdesc">' + food.desc + '</span>' +
      '<button type="button" class="btn ' + (afford ? "coral" : "") + '" data-food="' + food.id + '"' +
        (afford ? "" : " disabled") + '>' +
        (afford ? "★ " + food.price + " · 買來餵牠" : "★ " + food.price + " · 可用星星不足") +
      '</button></div></div>';
  }).join("");
  grid.querySelectorAll("[data-food]").forEach(function(btn){
    btn.addEventListener("click", function(){ feedPet(btn.getAttribute("data-food")); });
  });
}
/* ---- 飾物店 ---- */
function accessoryPhoto(acc){
  return '<img class="accessory-photo" src="assets/accessory-' + acc.id + '.webp" alt="' +
    esc(acc.name) + '" loading="lazy" draggable="false">';
}
/* 預載已擁有飾物嘅真戴圖，㩒「戴上」嗰刻即刻換圖，唔閃空白 */
var petWornPreloaded = {};
function preloadWornImages(){
  if(!pet || !pet.type || !pet.accessories) return;
  pet.accessories.owned.forEach(function(id){
    var src = petWornImageSrc(id);
    if(petWornPreloaded[src]) return;
    petWornPreloaded[src] = true;
    var im = new Image();
    im.src = src;
  });
}
function renderAccessoryShop(){
  var grid = document.getElementById("accessoryGrid");
  if(!grid || !pet || !pet.type) return;
  preloadWornImages();
  var owned = pet.accessories.owned, wearing = pet.accessories.wearing;
  document.getElementById("accessoryLead").textContent =
    "你有 " + stars + " 顆可用星星。買下後永久擁有，可以隨時換戴或除下；" +
    "累計星星 " + totalStars + " 顆不會減少。";
  grid.innerHTML = PET_ACCESSORIES.map(function(acc){
    var isOwned = owned.indexOf(acc.id) >= 0;
    var isWearing = wearing === acc.id;
    var afford = stars >= acc.price;
    var btn;
    if(isWearing)
      btn = '<button type="button" class="btn primary" data-accessory="' + acc.id + '">戴緊 · 除下</button>';
    else if(isOwned)
      btn = '<button type="button" class="btn coral" data-accessory="' + acc.id + '">已擁有 · 戴上</button>';
    else if(afford)
      btn = '<button type="button" class="btn coral" data-accessory="' + acc.id + '">★ ' + acc.price + ' · 買下</button>';
    else
      btn = '<button type="button" class="btn" data-accessory="' + acc.id + '" disabled>★ ' + acc.price + ' · 可用星星不足</button>';
    return '<div class="accessory' + (isOwned ? " owned" : "") + (isWearing ? " wearing" : "") + '">' +
      (isWearing ? '<span class="wear-tag">戴緊</span>' : "") +
      accessoryPhoto(acc) +
      '<span class="aname">' + acc.name + '</span>' +
      '<span class="adesc">' + acc.desc + '</span>' + btn + '</div>';
  }).join("");
  grid.querySelectorAll("[data-accessory]").forEach(function(btn){
    btn.addEventListener("click", function(){
      toggleAccessory(btn.getAttribute("data-accessory"));
    });
  });
}
/* 買／戴／除下共用：未買就扣可用星星買下並即刻戴上；已買就換戴；
   戴緊嗰件再㩒就除下。累計星星永不扣減，狀態即刻存檔 */
function toggleAccessory(id){
  var acc = accessoryById(id);
  if(!acc || !pet || !pet.type) return;
  var owned = pet.accessories.owned;
  var bought = false;
  if(pet.accessories.wearing === id){
    pet.accessories.wearing = null;
    petSpeech = "先除下" + acc.name + "，我會好好保管。";
  } else {
    if(owned.indexOf(id) < 0){
      if(stars < acc.price) return;
      stars -= acc.price;   /* 只扣可用星星，累計星星永不減少 */
      pet.stars = stars;
      pet.totalStars = totalStars;
      owned.push(id);
      bought = true;
    }
    pet.accessories.wearing = id;
    petSpeech = bought ? acc.thanks
      : "換上" + acc.name + "了，好看嗎？謝謝你！";
  }
  savePet();
  updateStars(false);
  renderPet();
  /* 寵物即刻喺圖上講多謝／回應，兼開心彈跳；捲返去寵物圖睇到真戴效果 */
  document.getElementById("petPanel").scrollIntoView({behavior:"smooth", block:"start"});
  playPetBounce();
  showPetSceneSay(true, 2800);
}
var feedSeq = 0;
function feedPet(foodId){
  var seq = ++feedSeq;
  var food = null;
  PET_FOODS[pet.type].forEach(function(f){ if(f.id === foodId) food = f; });
  if(!food || stars < food.price) return;
  var prevStage = petStage().key;
  stars -= food.price;   /* 只扣可用星星，累計星星永不減少 */
  pet.stars = stars;
  pet.totalStars = totalStars;
  pet.totalFeed += food.feed;
  if(pet.totalFeed >= PET_BABY_AT) pet.baby = true;
  if(pet.baby) pet.babyFeed += food.feed;
  savePet();
  updateStars(false);
  /* 今次餵食有沒有跨過成長門檻（20 成年／50 肥嘟嘟／90 生 BB／140 第二個 BB／
     220 六個 BB／320 十二個 BB）；一次跨多級就講最高嗰級 */
  var grewTo = null;
  if(petStage().key !== prevStage){
    petSay(petStage().line);
    grewTo = petStage().key;
  }
  else petSay("feed");
  /* 即時更新階段圖／放大（唔使重新整理），成長嗰刻名字旁階段徽章彈跳 */
  renderPet();
  if(grewTo){
    [document.getElementById("petStage")].forEach(function(el){
      if(!el) return;
      el.classList.remove("pop"); void el.offsetWidth; el.classList.add("pop");
    });
  }
  /* 餵食動畫：食物飛向寵物 + 心心 + 跳動 */
  var scene = document.getElementById("petScene");
  document.getElementById("petPanel").scrollIntoView({behavior:"smooth", block:"start"});
  var fly = document.createElement("div");
  fly.className = "food-fly";
  fly.innerHTML = '<img src="assets/food-' + pet.type + '-' + food.id +
    '-fly.webp" alt="" draggable="false">';
  var bowl = petBowlPos();
  fly.style.left = bowl.left;
  fly.style.top = bowl.top;
  scene.appendChild(fly);
  /* 食物飛到空碟嗰陣（約 0.62 秒）先彈跳兼喺圖上面講嘢，泡泡停留約 2.5 秒；
     連續餵食時舊計時作廢，只顯示最新一句 */
  window.setTimeout(function(){
    if(seq !== feedSeq) return;
    playPetBounce();
    if(grewTo){
      /* 成長慶祝：大泡泡講新階段（停留約 4.2 秒）+ 星星心心爆發 */
      showPetSceneSay(true, 4200, true);
      var face = petFacePos();
      for(var j = 0; j < 14; j++){
        var s = document.createElement("span");
        var isStar = j % 2 === 0;
        s.className = "tap-heart" + (isStar ? " star" : "");
        s.textContent = isStar ? "★" : "♥";
        s.style.left = Math.max(5, Math.min(95, face.x + (Math.random() * 44 - 22))) + "%";
        s.style.top = Math.max(10, Math.min(92, face.y + (Math.random() * 30 - 15))) + "%";
        s.style.setProperty("--drift", Math.round(Math.random() * 60 - 30) + "px");
        s.style.animationDelay = (j * 0.06) + "s";
        scene.appendChild(s);
        (function(el){ window.setTimeout(function(){
          if(el.parentNode) el.parentNode.removeChild(el);
        }, 1900); })(s);
      }
    } else {
      showPetSceneSay(true, 2500);
    }
  }, petReducedMotion ? 0 : 620);
  var hearts = document.createElement("div");
  hearts.className = "hearts";
  for(var i = 0; i < 6; i++){
    var h = document.createElement("span");
    h.className = "heart"; h.textContent = "♥";
    var face = petFacePos();
    h.style.left = (face.x - 14 + Math.random() * 28) + "%";
    h.style.top = (face.y - 6 + Math.random() * 20) + "%";
    h.style.animationDelay = (i * 0.14) + "s";
    hearts.appendChild(h);
  }
  scene.appendChild(hearts);
  window.setTimeout(function(){
    if(fly.parentNode) fly.parentNode.removeChild(fly);
    if(hearts.parentNode) hearts.parentNode.removeChild(hearts);
    scene.classList.remove("bouncing");
    scene.classList.remove("eating");
    /* 不再 renderPet()：餵食前已渲染好階段圖，呢度重渲染會抹走
       仲顯示緊嘅餵食對話泡泡（要停留到約 3.1 秒） */
  }, 2300);
}
/* 練習頁／結果頁的寵物說話（小頭像 + 對話泡泡） */
function petSayHTML(kind){
  if(!pet || !pet.type) return "";
  var face = petFacePos();
  return '<div class="pet-say"><span class="avatar"><img src="' + petImageSrc() + '" alt=""' +
    ' style="transform-origin:' + face.x + '% ' + face.y + '%"></span>' +
    '<span class="bubble">' + esc(pet.name) + "：" + esc(petLine(kind)) + '</span></div>';
}
function refreshPetOnHome(){
  if(!pet || !pet.type) return;
  pet.lastSeen = Date.now();
  petSay(petGreetKind());
  renderPet();
}

/* ---- 揀寵物／改名字彈窗 ---- */
var petModalMode = "choose", pickedType = null;
function openPetModal(mode){
  petModalMode = mode;
  var modal = document.getElementById("petModal");
  var pickGrid = document.getElementById("pickGrid");
  var input = document.getElementById("petNameInput");
  document.getElementById("petModalTitle").textContent =
    mode === "choose" ? "選擇你的寵物" : "改名字";
  document.getElementById("petModalLead").textContent = mode === "choose"
    ? "揀一隻寵物陪你温習。答對題目賺星星，換食物餵牠，牠會慢慢長大。"
    : "為你的寵物改一個新名字。";
  pickGrid.hidden = mode !== "choose";
  document.getElementById("petModalCancel").hidden = mode === "choose";
  document.getElementById("petModalConfirm").textContent =
    mode === "choose" ? "就是牠了" : "儲存名字";
  if(mode === "choose"){
    pickedType = null;
    pickGrid.querySelectorAll(".pickpet").forEach(function(btn){
      var type = btn.getAttribute("data-pet-type");
      btn.setAttribute("aria-pressed", "false");
      btn.innerHTML = '<img src="' + petPickSrc(type) + '" alt="' +
        (type === "cat" ? "虎斑貓的小房間" : "柴犬的小房間") + '">' +
        '<span class="t">' + (type === "cat" ? "虎斑貓" : "柴犬") + '</span>';
    });
    input.value = "";
  } else {
    input.value = pet.name || "";
  }
  modal.hidden = false;
  refreshPetModalConfirm();
  input.focus();
}
function refreshPetModalConfirm(){
  var name = document.getElementById("petNameInput").value.trim();
  document.getElementById("petModalConfirm").disabled =
    !name || (petModalMode === "choose" && !pickedType);
}
function initPet(){
  pet = loadPet();
  preloadPetNext();
  stars = pet.stars || 0;
  totalStars = pet.totalStars || 0;
  starEarned = pet.starEarned || {};
  pet.starEarned = starEarned;
  savePet();
  document.querySelectorAll(".pickpet").forEach(function(btn){
    btn.addEventListener("click", function(){
      pickedType = btn.getAttribute("data-pet-type");
      document.querySelectorAll(".pickpet").forEach(function(b){
        b.setAttribute("aria-pressed", b === btn ? "true" : "false");
      });
      refreshPetModalConfirm();
    });
  });
  document.getElementById("petNameInput").addEventListener("input", refreshPetModalConfirm);
  document.getElementById("petModalCancel").addEventListener("click", function(){
    document.getElementById("petModal").hidden = true;
  });
  document.getElementById("petModalConfirm").addEventListener("click", function(){
    var name = document.getElementById("petNameInput").value.trim();
    if(!name) return;
    if(petModalMode === "choose"){
      if(!pickedType) return;
      pet.type = pickedType;
      pet.name = name;
      savePet();
      preloadPetNext();
      petSay("greet");
    } else {
      pet.name = name;
      savePet();
      petSpeech = "我叫" + name + "，請多多指教！";
    }
    document.getElementById("petModal").hidden = true;
    renderPet();
  });
  function tapPet(xPct, yPct){
    if(!pet.type){ openPetModal("choose"); return; }
    petSay("tap");
    var scene = document.getElementById("petScene");
    /* 說話直接彈在圖上，手機不用捲下去看對話泡泡（照舊停留約 2.6 秒） */
    showPetSceneSay(false, 2600);
    /* 明顯彈跳：成個房間跳起搖擺 */
    playPetBounce();
    /* 心心由㩒的位置升起；鍵盤觸發時由寵物面部升起 */
    var face = petFacePos();
    var cx = (typeof xPct === "number") ? xPct : face.x;
    var cy = (typeof yPct === "number") ? yPct : face.y;
    for(var i = 0; i < 7; i++){
      var h = document.createElement("span");
      var isStar = i % 3 === 2;
      h.className = "tap-heart" + (isStar ? " star" : "");
      h.textContent = isStar ? "★" : "♥";
      h.style.left = Math.max(4, Math.min(96, cx + (Math.random() * 22 - 11))) + "%";
      h.style.top = Math.max(8, Math.min(94, cy + (Math.random() * 12 - 6))) + "%";
      h.style.setProperty("--drift", Math.round(Math.random() * 44 - 22) + "px");
      h.style.animationDelay = (i * 0.07) + "s";
      scene.appendChild(h);
      (function(el){ window.setTimeout(function(){
        if(el.parentNode) el.parentNode.removeChild(el);
      }, 1700); })(h);
    }
  }
  var petSceneEl = document.getElementById("petScene");
  /* 用 pointerdown 即時反應（手機觸控／滑鼠都得），圖和覆蓋層已設 pointer-events:none，
     成張圖任何位置都㩒到；不用等 click，避免觸控延遲或被捲動取消 */
  petSceneEl.addEventListener("pointerdown", function(e){
    var rect = petSceneEl.getBoundingClientRect();
    var xPct = rect.width ? (e.clientX - rect.left) / rect.width * 100 : undefined;
    var yPct = rect.height ? (e.clientY - rect.top) / rect.height * 100 : undefined;
    tapPet(xPct, yPct);
  });
  petSceneEl.addEventListener("keydown", function(e){
    if(e.key === "Enter" || e.key === " "){ e.preventDefault(); tapPet(); }
  });
  document.getElementById("renameBtn").addEventListener("click", function(){
    if(pet.type) openPetModal("rename");
  });
  /* 食物店／飾物店同時只開一間，手機唔使捲太長 */
  function toggleShop(which){
    var foodShop = document.getElementById("petShop");
    var accShop = document.getElementById("accessoryShop");
    var foodBtn = document.getElementById("shopToggle");
    var accBtn = document.getElementById("accessoryToggle");
    var openFood = which === "food" && foodShop.hidden;
    var openAcc = which === "accessory" && accShop.hidden;
    foodShop.hidden = !openFood;
    accShop.hidden = !openAcc;
    foodBtn.setAttribute("aria-expanded", openFood ? "true" : "false");
    foodBtn.textContent = openFood ? "收起食物店" : "食物店";
    accBtn.setAttribute("aria-expanded", openAcc ? "true" : "false");
    accBtn.textContent = openAcc ? "收起飾物店" : "飾物店";
    if(openFood) renderShop();
    if(openAcc) renderAccessoryShop();
  }
  document.getElementById("shopToggle").addEventListener("click", function(){
    toggleShop("food");
  });
  document.getElementById("accessoryToggle").addEventListener("click", function(){
    toggleShop("accessory");
  });
  /* 試玩加星掣預設隱藏，兩條路顯示：
     1) 暗門（Space 入面加唔到 ?trial=1 都得）：3 秒內連㩒標題
        「語文加油站」（連下面大標題一齊計，㩒邊個都得）5 下；
     2) 網址帶 ?trial=1，或檔名／路徑／# 含 trial
        （例如 yu-wen-jia-you-zhan-p-5-trial.html）。
     平時隱藏，學生唔知；正式版連同試玩按鈕與監聽一齊刪除
     （「重新揀寵物」係常駐掣，唔刪） */
  /* 清除寵物存檔（種類、名字、星星、成長點數一併歸零）即刻返去
     揀貓／狗畫面，方便試另一隻（例如柴犬版） */
  function resetPetToChoose(){
    try{ window.localStorage.removeItem(PET_KEY); }catch(e){}
    pet = defaultPet();
    stars = 0;
    totalStars = 0;
    starEarned = pet.starEarned;
    petSpeech = "先揀一隻寵物陪你温習吧！";
    petPreloadedSrc = "";
    feedSeq++;   /* 作廢未播完的餵食對話計時，避免舊寵物的泡泡彈返出嚟 */
    if(petSceneSayTimer){ window.clearTimeout(petSceneSayTimer); petSceneSayTimer = null; }
    var shop = document.getElementById("petShop");
    shop.hidden = true;
    var toggle = document.getElementById("shopToggle");
    toggle.setAttribute("aria-expanded", "false");
    toggle.textContent = "食物店";
    document.getElementById("foodGrid").innerHTML = "";
    document.getElementById("accessoryShop").hidden = true;
    var accToggle = document.getElementById("accessoryToggle");
    accToggle.setAttribute("aria-expanded", "false");
    accToggle.textContent = "飾物店";
    document.getElementById("accessoryGrid").innerHTML = "";
    /* 清走場景上舊寵物的對話／心心／食物覆蓋層，圖換返幼年預設 */
    var scene = document.getElementById("petScene");
    scene.classList.remove("playing", "bouncing", "eating");
    scene.innerHTML = petSceneHTML();
    updateStars(false);
    renderPet();
    openPetModal("choose");
  }
  /* 常駐「重新揀寵物」掣（唔使 trial 參數都見到）：㩒咗先彈確認，
     確定先清除存檔返揀貓／狗畫面；取消／㩒彈窗外／Esc 乜都唔郁 */
  var resetModal = document.getElementById("petResetModal");
  var resetBtn = document.getElementById("resetPetBtn");
  function closeResetModal(){
    resetModal.hidden = true;
    if(resetBtn) resetBtn.focus();
  }
  if(resetBtn) resetBtn.addEventListener("click", function(){
    resetModal.hidden = false;
    document.getElementById("petResetCancel").focus();
  });
  document.getElementById("petResetCancel").addEventListener("click", closeResetModal);
  document.getElementById("petResetConfirm").addEventListener("click", function(){
    resetModal.hidden = true;
    resetPetToChoose();
  });
  resetModal.addEventListener("click", function(e){
    if(e.target === resetModal) closeResetModal();
  });
  resetModal.addEventListener("keydown", function(e){
    if(e.key === "Escape") closeResetModal();
  });
  if(!pet.type){
    petSpeech = "先揀一隻寵物陪你温習吧！";
    renderPet();
    openPetModal("choose");
  } else {
    petSay(petGreetKind());
    renderPet();
  }
}


/* ================= 首次載入（由 auth.js 登入後呼叫） ================= */
function bootApp(){
  initPet();
  renderWordsPage();
  renderIdiomPage();
  renderLiangciPage();
  updateStars(false);
  updateWrongBadge();
}
window.__bootApp = bootApp;
