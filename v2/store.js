/* 星星與錯題存檔：每位學生一個 key；換內容不會影響 */
var STORE_PREFIX = "p5v2_";
function storeKey(){ return STORE_PREFIX + (window.S ? window.S.code : "guest"); }
function storeSave(){
  if(!window.S) return;
  try{
    localStorage.setItem(storeKey(), JSON.stringify({
      stars: stars, starEarned: starEarned, wrongBook: wrongBook, at: Date.now()
    }));
  }catch(e){}
}
function storeLoad(){
  if(!window.S) return;
  try{
    var d = JSON.parse(localStorage.getItem(storeKey()) || "null");
    if(d){
      stars = d.stars || 0;
      starEarned = d.starEarned || {};
      wrongBook = d.wrongBook || {};
    }
  }catch(e){}
}
