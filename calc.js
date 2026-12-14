// Price moves in 50 paise steps; up to 10 paise extra rounds down.
const blankValue=v=>v===undefined||String(v).trim()==='';
// Every ticked item must have its values filled, and Margin must be ticked.
const REQUIRED={cast:['wt','grate'],fit:['fit'],lat:['lat'],chol:['chol'],plate:['plate'],stone:['count','rate'],pack:['pack']};
function missing(d){
  const list=Object.keys(REQUIRED).filter(k=>d.on[k]&&REQUIRED[k].some(f=>blankValue(d[f])));
  if(!d.on.margin||(blankValue(d.mpct)&&blankValue(d.margin)))list.push('margin');
  return list;
}
function calculate(d){
  const n=v=>Math.max(0,parseFloat(v)||0), on=k=>d.on[k]?1:0;
  const cast=on('cast')*n(d.wt)*n(d.grate);
  const stone=on('stone')*n(d.count)*n(d.rate);
  const base=cast+stone+['fit','lat','chol','plate','pack'].reduce((t,k)=>t+on(k)*n(d[k]),0);
  // Margin % filled: amount comes from it. % blank: the typed rupee amount is used.
  const usePct=!blankValue(d.mpct);
  const margin=on('margin')*(usePct?base*n(d.mpct)/100:n(d.margin));
  const paise=Math.round((base+margin)*100+1e-6);
  const total=Math.max(0,Math.ceil((paise-10)/50))/2;
  return {cast,stone,base,margin,round:total-paise/100,total};
}
if(typeof module!=='undefined')module.exports={calculate,missing};
