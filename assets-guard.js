/* 圖片保險：萬一有圖檔未齊（例如飾物真戴圖），唔好俾破圖出現 */
document.addEventListener("error", function(ev){
  var el = ev.target;
  if (!el || el.tagName !== "IMG" || el.dataset.fallback === "1") return;
  el.dataset.fallback = "1";
  if (el.classList.contains("pet-photo")) {
    try {
      var st = (typeof petStage === "function") ? petStage() : null;
      var t = (window.pet && pet.type) ? pet.type : "cat";
      if (st && typeof PET_IMAGES !== "undefined" && PET_IMAGES[t]) {
        el.src = PET_IMAGES[t][st.img + ((typeof petReducedMotion !== "undefined" && petReducedMotion) ? "Still" : "")];
      }
    } catch (e) {}
    return;
  }
  var map = {
    "accessory-bow": "🎀", "accessory-beanie": "🧢", "accessory-scarf": "🧣",
    "accessory-glasses": "👓", "accessory-plush-hood": "🧸",
    "accessory-necklace": "📿", "accessory-crown": "👑",
    "food-cat-fish": "🐟", "food-cat-can": "🥫", "food-cat-feast": "🍱",
    "food-dog-bone": "🦴", "food-dog-drumstick": "🍗", "food-dog-feast": "🍱"
  };
  var src = el.getAttribute("src") || "";
  var base = src.split("/").pop().replace(".webp", "").replace("-fly", "");
  var emoji = map[base];
  if (emoji) {
    var span = document.createElement("span");
    span.textContent = emoji;
    span.style.cssText = "font-size:44px;line-height:1;display:flex;align-items:center;justify-content:center;width:100%;height:100%";
    el.parentNode.replaceChild(span, el);
  } else {
    el.style.visibility = "hidden";
  }
}, true);
