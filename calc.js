// Price moves in 50 paise steps; up to 10 paise extra rounds down.
const blankValue=v=>v===undefined||String(v).trim()==='';
// Every ticked item must have its values filled, and Margin must be ticked.
const REQUIRED={cast:['wt','crate'],fit:['fit'],lat:['lat'],chol:['chol'],plate:['wt','prate'],stone:['count','rate'],pack:['pack']};
function missing(d){
  const list=Object.keys(REQUIRED).filter(k=>d.on[k]&&REQUIRED[k].some(f=>blankValue(d[f])));
  if(!d.on.margin||(blankValue(d.mpct)&&blankValue(d.margin)))list.push('margin');
  return list;
}
// Stone rate rule: up to 30 stones 7 paise, above 30 stones at least 8 paise.
const stoneRate=count=>parseFloat(count)>30?'0.08':'0.07';
const lowStoneRate=d=>!!d.on.stone&&parseFloat(d.count)>30&&!blankValue(d.rate)&&parseFloat(d.rate)<0.08;
function calculate(d){
  const n=v=>Math.max(0,parseFloat(v)||0), on=k=>d.on[k]?1:0;
  // Casting and plating: weight in grams, rate per KG.
  const kg=n(d.wt)/1000;
  const cast=on('cast')*kg*n(d.crate);
  const plating=on('plate')*kg*n(d.prate);
  const stone=on('stone')*n(d.count)*n(d.rate);
  const base=cast+plating+stone+['fit','lat','chol','pack'].reduce((t,k)=>t+on(k)*n(d[k]),0);
  // Margin % filled: amount comes from it. % blank: the typed rupee amount is used.
  const usePct=!blankValue(d.mpct);
  const margin=on('margin')*(usePct?base*n(d.mpct)/100:n(d.margin));
  const paise=Math.round((base+margin)*100+1e-6);
  const auto=Math.max(0,Math.ceil((paise-10)/50))/2;
  // Round off box empty: automatic. Typed value: added to (or taken from) the price instead.
  const manual=!blankValue(d.roundAdj)&&!isNaN(parseFloat(d.roundAdj));
  const total=manual?Math.max(0,paise+Math.round(parseFloat(d.roundAdj)*100))/100:auto;
  return {cast,plating,stone,base,margin,round:total-paise/100,autoRound:auto-paise/100,total};
}
if(typeof module!=='undefined')module.exports={calculate,missing,stoneRate,lowStoneRate};
