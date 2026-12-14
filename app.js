const KEY='costing.records.v1', LAST='costing.current.v1', DEF='costing.defaults.v1';
// Rates and charges that carry over to the next costing.
const CARRY=['grate','rate','fit','lat','chol','plate','pack','mpct','margin'];
const $=id=>document.getElementById(id);
const items=[['cast','Casting charge',['wt','Weight (grams)','grate','Rate per gram ₹']],['fit','Fitting charge'],['lat','Latkan charge'],['chol','Chhol charge'],['plate','Plating charge'],['stone','Stone charge',['count','Stones (per pair)','rate','Rate per stone ₹']],['pack','Packing charge'],['margin','Margin']];
const fields=['wt','grate','fit','lat','chol','plate','count','rate','pack','mpct','margin'];
const read=(k,f)=>{try{return JSON.parse(localStorage.getItem(k))??f}catch(e){return f}};
// Older records stored margin differently; convert them.
function upgrade(r){
  if(r.mpct===undefined){
    const typed=r.margin!==undefined&&r.margin!=='';
    const value=typed?r.margin:(r.dm??''), isPct=typed?r.pct!==false:r.dpct!==false;
    r.mpct=isPct?value:'';r.margin=isPct?'':value;delete r.pct;delete r.dm;delete r.dpct;
  }
  return r;
}
let records=read(KEY,[]).map(upgrade);
const copy=o=>JSON.parse(JSON.stringify(o));
// A new costing starts with every item ticked, so nothing gets forgotten.
const blank=()=>{const d={id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),dno:'',name:'',on:{}};items.forEach(([k])=>d.on[k]=true);fields.forEach(f=>d[f]='');const def=read(DEF,{});CARRY.forEach(f=>d[f]=def[f]??'');return d};
let data=copy(records.find(r=>r.id===read(LAST,null))||blank());
const money=v=>'₹ '+v.toFixed(2);
const num=(id,label)=>`<input type="number" min="0" step="any" inputmode="decimal" data-f="${id}" aria-label="${label}">`;

$('rows').innerHTML=items.map(([k,label,pair],i)=>{
  const tick=`<label class="tick"><input type="checkbox" data-on="${k}">${i+1}. ${label}</label>`;
  let right=pair?`<strong id="${k}Total"></strong>`:num(k,label);
  if(k==='margin')right=`<span class="small">${num('mpct','Margin percent')}</span><span>%</span><span>₹</span><span class="small">${num(k,'Margin amount')}</span>`;
  const below=pair?`<div class="pair"><label>${pair[1]}${num(pair[0],pair[1])}</label><span>×</span><label>${pair[3]}${num(pair[2],pair[3])}</label></div>`:'';
  return `<div class="card" id="card_${k}"><div class="row">${tick}${right}</div>${below}</div>`;
}).join('');

function paint(){
  const r=calculate(data);
  items.forEach(([k])=>$('card_'+k).classList.toggle('off',!data.on[k]));
  const amount=document.querySelector('[data-f="margin"]'), auto=String(data.mpct).trim()!=='';
  if(auto){amount.value=r.margin.toFixed(2)}else if(amount.readOnly){amount.value=data.margin}
  amount.readOnly=auto;
  const todo=missing(data);
  items.forEach(([k])=>$('card_'+k).classList.toggle('need',todo.includes(k)));
  $('castTotal').textContent=money(r.cast);
  $('stoneTotal').textContent=money(r.stone);
  $('total').textContent=data.on.margin?money(r.total):'—';
  $('detail').textContent=!data.on.margin?'Tick Margin to see the price':todo.length?'Incomplete: fill or untick the marked items':`Cost ${money(r.base)} · Margin ${money(r.margin)}`;
}
function fill(){
  $('dno').value=data.dno||'';$('name').value=data.name;
  fields.forEach(f=>document.querySelector(`[data-f="${f}"]`).value=data[f]);
  items.forEach(([k])=>document.querySelector(`[data-on="${k}"]`).checked=data.on[k]);
  document.querySelector('[data-f="margin"]').readOnly=false;
  paint();
}
function store(){
  try{localStorage.setItem(KEY,JSON.stringify(records));localStorage.setItem(LAST,JSON.stringify(data.id));return true}
  catch(e){$('status').textContent='Not saved: check phone storage';return false}
}
function save(){
  paint();
  const i=records.findIndex(r=>r.id===data.id);
  const rec={...copy(data),updated:Date.now()};
  if(i>=0)records.splice(i,1);
  records.unshift(rec);
  if(store())$('status').textContent='✓ Saved';
}
$('calc').addEventListener('input',e=>{
  const t=e.target;
  if(t.dataset.f)data[t.dataset.f]=t.value;
  else if(t.dataset.on)data.on[t.dataset.on]=t.checked;
  else if(t.id==='name'||t.id==='dno')data[t.id]=t.value;
  else return;
  save();
  if(CARRY.includes(t.dataset.f))remember(t.dataset.f);
});
// Rates and charges: the value typed last stays as the default for every new costing.
function remember(f){
  const def=read(DEF,{});def[f]=data[f];
  try{localStorage.setItem(DEF,JSON.stringify(def))}catch(e){$('status').textContent='Not saved: check phone storage'}
}
function startNew(){
  data=blank();
  fill();$('status').textContent='New costing';
}
// Share: draw the costing as a picture and hand it to the phone's share sheet.
function picture(d){
  const r=calculate(d), lines=[];
  items.forEach(([k,label])=>{
    if(!d.on[k]||k==='margin')return;
    let note='',value=parseFloat(d[k])||0;
    if(k==='cast'){note=`${d.wt} g × ₹${d.grate}`;value=r.cast}
    if(k==='stone'){note=`${d.count} × ₹${d.rate}`;value=r.stone}
    lines.push([label,note,money(value)]);
  });
  lines.push(['Cost','',money(r.base)]);
  lines.push(['Margin',String(d.mpct).trim()!==''?d.mpct+'%':'',money(r.margin)]);
  if(Math.abs(r.round)>0.001)lines.push(['Round off','',(r.round<0?'- ':'+ ')+money(Math.abs(r.round))]);
  const W=720,head=170,row=64,H=head+lines.length*row+170;
  const c=document.createElement('canvas');c.width=W;c.height=H;
  const x=c.getContext('2d');
  const text=(t,px,py,size,color,align='left',weight=400,max)=>{x.font=`${weight} ${size}px system-ui,sans-serif`;x.fillStyle=color;x.textAlign=align;x.fillText(t,px,py,max)};
  x.fillStyle='#fff';x.fillRect(0,0,W,H);
  text('Design '+d.dno,40,70,44,'#14181f','left',700,640);
  if(d.name)text(d.name,40,115,28,'#14181f','left',400,640);
  text(new Date().toLocaleDateString('en-IN',{dateStyle:'medium'}),40,152,22,'#4a5463');
  lines.forEach(([label,note,value],i)=>{
    const y=head+i*row;
    x.fillStyle='#d9dee5';x.fillRect(40,y,W-80,2);
    text(label,40,y+42,28,'#14181f');
    text(note,330,y+42,23,'#4a5463','left',400,200);
    text(value,W-40,y+42,28,'#14181f','right',600);
  });
  const y=head+lines.length*row+30;
  x.fillStyle='#14284f';x.fillRect(0,y,W,H-y);
  text('Final Costing',40,y+85,32,'#fff','left',600);
  text(money(r.total),W-40,y+92,60,'#fff','right',700);
  return c.toDataURL('image/png');
}
async function share(d){
  if(!ready(d))return;
  const url=picture(d), fileName='design-'+(d.dno.trim().replace(/[^\p{L}\p{M}\p{N}-]+/gu,'-'))+'.png';
  const file=new File([Uint8Array.from(atob(url.split(',')[1]),ch=>ch.charCodeAt(0))],fileName,{type:'image/png'});
  if(navigator.canShare&&navigator.canShare({files:[file]})){
    try{await navigator.share({files:[file]});return}catch(e){if(e.name==='AbortError')return}
  }
  const a=document.createElement('a');a.href=url;a.download=fileName;a.click();
}
// Complete means: design number, Margin ticked and every ticked item filled.
function ready(d){
  const todo=missing(d);
  let message='';
  if(!d.on.margin)message='Margin must be ticked';
  else if(todo.length)message='Fill or untick: '+items.filter(([k])=>todo.includes(k)).map(([,label])=>label).join(', ');
  else if(!(d.dno||'').trim())message='Enter the design number';
  if(message){$('status').textContent=message;alert(message)}
  return !message;
}
$('share').onclick=()=>share(data);
$('new').onclick=()=>{startNew();$('name').focus()};
// Save: store in history, then open a new screen.
$('save').onclick=()=>{
  if(!records.some(r=>r.id===data.id)){$('status').textContent='Enter the values first';window.scrollTo(0,0);return}
  if(!ready(data))return;
  const done=`Design ${data.dno} · ${money(calculate(data).total)}`;
  save();if(!store())return;
  startNew();$('status').textContent='✓ Saved: '+done;
  window.scrollTo(0,0);
};

function show(hist){
  $('calc').hidden=hist;$('hist').hidden=!hist;$('bar').hidden=hist;
  $('tabHist').classList.toggle('on',hist);$('tabCalc').classList.toggle('on',!hist);
  if(hist)history_();
}
function history_(){
  const q=$('search').value.trim().toLowerCase();
  const found=records.filter(r=>`${r.dno||''} ${r.name||''}`.toLowerCase().includes(q));
  $('list').textContent='';
  if(!found.length)$('list').textContent=records.length?'Nothing found':'No costing saved yet';
  found.forEach(r=>{
    const card=document.createElement('div');card.className='card';
    card.innerHTML='<div class="row"><div style="flex:1;min-width:0"><strong></strong><div class="muted"></div></div><strong></strong></div><div class="row" style="margin-top:8px"><button style="flex:1">Open</button><button>Share</button><button>Delete</button></div>';
    const [name,price]=card.querySelectorAll('strong'),[open,send,del]=card.querySelectorAll('button');
    name.textContent=r.dno?'Design '+r.dno:'No design number';
    card.querySelector('.muted').style.whiteSpace='pre-line';
    card.querySelector('.muted').textContent=[r.name,r.on.cast&&r.wt?'Weight '+r.wt+' g':''].filter(Boolean).join(' · ')+'\n'+new Date(r.updated).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'});
    price.textContent=missing(r).length?'Incomplete':money(calculate(r).total);
    open.onclick=()=>{data=upgrade(copy(r));delete data.updated;fill();store();show(false)};
    send.onclick=()=>share(upgrade(copy(r)));
    del.onclick=()=>{
      if(!confirm('Delete this costing?'))return;
      records=records.filter(x=>x.id!==r.id);
      if(data.id===r.id){data=blank();fill()}
      store();history_();
    };
    $('list').appendChild(card);
  });
}
$('tabCalc').onclick=()=>show(false);
$('tabHist').onclick=()=>show(true);
$('search').oninput=history_;
$('export').onclick=()=>{
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(records)],{type:'application/json'}));
  a.download='costing-backup-'+new Date().toISOString().slice(0,10)+'.json';a.click();
};
$('import').onclick=()=>$('file').click();
$('file').onchange=async e=>{
  try{
    const list=JSON.parse(await e.target.files[0].text());
    if(!Array.isArray(list)||!list.every(r=>r&&r.id&&r.on))throw 0;
    const byId=new Map(records.map(r=>[r.id,r]));
    list.map(upgrade).forEach(r=>{if(!byId.has(r.id)||byId.get(r.id).updated<r.updated)byId.set(r.id,r)});
    records=[...byId.values()].sort((a,b)=>b.updated-a.updated);
    store();history_();alert('Backup restored');
  }catch(err){alert('This backup file is not valid')}
  e.target.value='';
};
fill();
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js');
if(navigator.storage&&navigator.storage.persist)navigator.storage.persist();
