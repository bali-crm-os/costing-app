const KEY='costing.records.v1', SCREEN='costing.screen.v1', LAST='costing.current.v1', DEF='costing.defaults.v1';
// Everything that stays on the screen for the next costing. Weight, Chhol charge, stone quantity and round off start empty.
const CARRY=['dno','crate','prate','fit','lat','rate','pack','mpct','margin'];
const $=id=>document.getElementById(id);
const items=[['cast','Casting charge'],['fit','Fitting charge'],['lat','Latkan charge'],['chol','Chhol charge'],['plate','Plating charge'],['stone','Stone charge'],['pack','Packing charge'],['margin','Margin']];
const fields=['wt','crate','prate','fit','lat','chol','count','rate','pack','mpct','margin','roundAdj'];
const read=(k,f)=>{try{return JSON.parse(localStorage.getItem(k))??f}catch(e){return f}};
// Older records stored margin differently; convert them.
function upgrade(r){
  if(r.mpct===undefined){
    const typed=r.margin!==undefined&&r.margin!=='';
    const value=typed?r.margin:(r.dm??''), isPct=typed?r.pct!==false:r.dpct!==false;
    r.mpct=isPct?value:'';r.margin=isPct?'':value;delete r.pct;delete r.dm;delete r.dpct;
  }
  if(r.crate===undefined){
    // Casting was per gram and plating a flat amount; convert to per-kg rates so totals stay the same.
    const g=parseFloat(r.wt)||0, per=parseFloat(r.grate), flat=parseFloat(r.plate);
    r.crate=isNaN(per)?'':String(per*1000);
    r.prate=g>0&&!isNaN(flat)?String(+(flat/g*1000).toFixed(4)):'';
    delete r.grate;delete r.plate;
  }
  return r;
}
let records=read(KEY,[]).map(upgrade);
const copy=o=>JSON.parse(JSON.stringify(o));
// A new costing starts with every item ticked, so nothing gets forgotten.
const blank=()=>{const d={id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),dno:'',name:'Bali',on:{}};items.forEach(([k])=>d.on[k]=true);fields.forEach(f=>d[f]='');const def=read(DEF,{});if(def.crate===undefined&&def.grate)def.crate=String(def.grate*1000);CARRY.forEach(f=>d[f]=def[f]??'');return d};
// The screen is kept separately from History. History changes only when Save is pressed.
let data=upgrade(copy(read(SCREEN,null)||records.find(r=>r.id===read(LAST,null))||blank()));
const money=v=>'₹ '+v.toFixed(2);
const signed=v=>(v<-0.001?'-':'+')+Math.abs(v).toFixed(2);
const num=(id,label)=>`<input type="number" min="0" step="any" inputmode="decimal" data-f="${id}" aria-label="${label}">`;

// One table: tick | item | rate | amount, the same columns on every line.
$('rows').innerHTML=items.map(([k,label],i)=>{
  const short={cast:'Casting /kg',plate:'Plating /kg',stone:'Stone',margin:'Margin %'}[k]||label.replace(' charge','');
  let val=num(k,label), amt=`<span id="${k}Total"></span>`;
  if(k==='cast')val=num('crate','Casting rate per kg');
  if(k==='plate')val=num('prate','Plating rate per kg');
  if(k==='stone')val=num('count','Stones per pair')+'<span>×</span>'+num('rate','Rate per stone');
  if(k==='margin'){val=num('mpct','Margin percent');amt=num('margin','Margin amount')}
  return `<div class="line" id="card_${k}"><input type="checkbox" data-on="${k}" aria-label="${label}"><span class="name">${i+1}. ${short}</span><span class="val">${val}</span><span class="amt">${amt}</span></div>`;
}).join('');

function paint(){
  const r=calculate(data);
  items.forEach(([k])=>$('card_'+k).classList.toggle('off',!data.on[k]));
  const amount=document.querySelector('[data-f="margin"]'), auto=String(data.mpct).trim()!=='';
  if(auto){amount.value=r.margin.toFixed(2)}else if(amount.readOnly){amount.value=data.margin}
  amount.readOnly=auto;
  $('roundAdj').placeholder=signed(r.autoRound);
  $('save').textContent=data.saved?'Re-save':'Save';
  const todo=missing(data);
  items.forEach(([k])=>$('card_'+k).classList.toggle('need',todo.includes(k)||(k==='stone'&&lowStoneRate(data))));
  const amounts={cast:r.cast,plate:r.plating,stone:r.stone};
  ['cast','fit','lat','chol','plate','stone','pack'].forEach(k=>{
    const v=k in amounts?amounts[k]:parseFloat(data[k])||0;
    $(k+'Total').textContent=data.on[k]?v.toFixed(2):'—';
  });
  $('total').textContent=data.on.margin?money(r.total):'—';
  $('detail').textContent=!data.on.margin?'Tick Margin to see the price':todo.length?'Incomplete: fill or untick the marked items':`Cost ${money(r.base)} · Margin ${money(r.margin)}`;
}
function fill(){
  $('dno').value=data.dno||'';$('name').value=data.name;
  fields.forEach(f=>document.querySelector(`[data-f="${f}"]`).value=data[f]??'');
  items.forEach(([k])=>document.querySelector(`[data-on="${k}"]`).checked=data.on[k]);
  document.querySelector('[data-f="margin"]').readOnly=false;
  paint();paintPhoto();
}
function keepScreen(){
  try{localStorage.setItem(SCREEN,JSON.stringify(data));return true}
  catch(e){$('status').textContent='Not saved: check phone storage';return false}
}
function store(){
  try{localStorage.setItem(KEY,JSON.stringify(records))}
  catch(e){$('status').textContent='Not saved: check phone storage';return false}
  return keepScreen();
}
// Typing only updates the screen.
function save(){
  data.dirty=true;paint();
  if(keepScreen())$('status').textContent='Not saved yet';
}
// Save button: put the costing into History.
function commit(){
  const rec={...copy(data),updated:Date.now()};delete rec.dirty;
  records=[rec,...records.filter(r=>r.id!==data.id)];
  return store();
}
const unsavedOk=()=>!data.dirty||confirm('This costing is not saved. Discard it?');
$('calc').addEventListener('input',e=>{
  const t=e.target;
  if(t.dataset.f)data[t.dataset.f]=t.value;
  else if(t.dataset.on)data.on[t.dataset.on]=t.checked;
  else if(t.id==='name'||t.id==='dno')data[t.id]=t.value;
  else return;
  // Fill the stone rate from the quantity, unless a different rate was typed.
  if(t.dataset.f==='count'&&t.value!==''&&['','0.07','0.08'].includes(String(data.rate))){
    data.rate=stoneRate(t.value);document.querySelector('[data-f="rate"]').value=data.rate;
  }
  save();
  remember();
});
// The last new costing's values stay as the default. Editing an old entry does not change them.
function remember(){
  if(data.saved)return;
  const def={};CARRY.forEach(f=>def[f]=data[f]);
  try{localStorage.setItem(DEF,JSON.stringify(def))}catch(e){$('status').textContent='Not saved: check phone storage'}
}
function startNew(){
  data=blank();
  // Remember that the new screen is open, so reopening the app never reopens a saved entry.
  keepScreen();
  fill();$('status').textContent='New costing';
}
// WhatsApp opens directly with the costing written as a message; the user picks the chat.
function whatsapp(d){
  if(!ready(d))return;
  const r=calculate(d), out=[`*Design ${d.dno}*`+(d.name?' - '+d.name:'')];
  if(String(d.wt).trim()!=='')out.push(`Weight: ${d.wt} g`);
  items.forEach(([k,label])=>{
    if(!d.on[k]||k==='margin')return;
    const v=k==='cast'?r.cast:k==='plate'?r.plating:k==='stone'?r.stone:parseFloat(d[k])||0;
    out.push(`${label}: ${money(v)}`);
  });
  out.push(`Margin: ${money(r.margin)}`);
  if(Math.abs(r.round)>0.001)out.push(`Round off: ${signed(r.round)}`);
  out.push(`*Final Costing: ${money(r.total)}*`);
  window.open('https://wa.me/?text='+encodeURIComponent(out.join('\n')),'_blank');
}
// Complete means: design number, Margin ticked and every ticked item filled.
function ready(d){
  const todo=missing(d);
  let message='';
  if(!d.on.margin)message='Margin must be ticked';
  else if(todo.length)message='Fill or untick: '+items.filter(([k])=>todo.includes(k)).map(([,label])=>label).join(', ');
  else if(!(d.dno||'').trim())message='Enter the design number';
  else if(lowStoneRate(d))message=STONE_ALERT;
  if(message){$('status').textContent=message;alert(message)}
  return !message;
}
$('wa').onclick=()=>whatsapp(data);
const STONE_ALERT='More than 30 stones: the rate should be ₹0.08 (8 paise).';
$('calc').addEventListener('change',e=>{
  const f=e.target.dataset.f;
  if((f==='count'||f==='rate')&&lowStoneRate(data))alert(STONE_ALERT);
});
// Product photos are kept in IndexedDB (localStorage is too small); a costing holds only the photo id.
const photoDb=new Promise((ok,no)=>{const q=indexedDB.open('costing-photos',1);q.onupgradeneeded=()=>q.result.createObjectStore('p');q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});
const photoTx=(mode,run)=>photoDb.then(db=>new Promise((ok,no)=>{const t=db.transaction('p',mode),q=run(t.objectStore('p'));t.oncomplete=()=>ok(q.result);t.onerror=t.onabort=()=>no(t.error)}));
const photoGet=id=>photoTx('readonly',s=>s.get(id));
const photoPut=(id,value)=>photoTx('readwrite',s=>s.put(value,id));
// A photo saved on another device is downloaded from GitHub when first shown.
async function photoData(id){
  const have=await photoGet(id);if(have)return have.data;
  if(typeof downloadPhoto!=='function')return null;
  const data=await downloadPhoto(id);if(data)await photoPut(id,{data,uploaded:true});
  return data;
}
function shrink(file){
  return new Promise((ok,no)=>{
    const url=URL.createObjectURL(file),img=new Image();
    img.onload=()=>{
      const k=Math.min(1,1000/Math.max(img.width,img.height)),c=document.createElement('canvas');
      c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);
      c.getContext('2d').drawImage(img,0,0,c.width,c.height);
      URL.revokeObjectURL(url);ok(c.toDataURL('image/jpeg',0.72));
    };
    img.onerror=()=>{URL.revokeObjectURL(url);no(new Error('not an image'))};
    img.src=url;
  });
}
// Phone or tablet: the button opens the camera. Computer: it picks an image file.
const touch=matchMedia('(pointer:coarse)').matches;
if(!touch){
  $('cam').removeAttribute('capture');
  $('camBtn').setAttribute('aria-label','Upload product image');
  $('camBtn').innerHTML='Upload';
}
const camIcon=$('camBtn').innerHTML;
async function paintPhoto(){
  const id=data.photo, pic=id?await photoData(id).catch(()=>null):null;
  if(data.photo!==id)return;
  if(pic){const img=new Image();img.alt='';img.src=pic;$('camBtn').replaceChildren(img)}else $('camBtn').innerHTML=camIcon;
}
let shown=null;
async function view(record,editable){
  const pic=record.photo?await photoData(record.photo).catch(()=>null):null;
  if(!pic){alert(record.photo?'Photo is not on this device yet. Connect to the internet and try again.':'No photo for this costing');return}
  shown={pic,record};$('shotImg').src=pic;$('shotRetake').hidden=$('shotRemove').hidden=!editable;$('shot').hidden=false;
}
$('camBtn').onclick=()=>data.photo?view(data,true):$('cam').click();
$('cam').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  try{
    const id='p'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
    await photoPut(id,{data:await shrink(f),uploaded:false});
    data.photo=id;save();paintPhoto();
  }catch(err){alert('The photo could not be saved')}
};
$('shotClose').onclick=()=>$('shot').hidden=true;
$('shotRetake').onclick=()=>{$('shot').hidden=true;$('cam').click()};
$('shotRemove').onclick=()=>{if(!confirm('Remove this photo?'))return;delete data.photo;$('shot').hidden=true;save();paintPhoto()};
$('shotShare').onclick=async()=>{
  const {pic,record}=shown, name='design-'+((record.dno||'photo').trim().replace(/[^\p{L}\p{M}\p{N}-]+/gu,'-'))+'.jpg';
  const file=new File([Uint8Array.from(atob(pic.split(',')[1]),ch=>ch.charCodeAt(0))],name,{type:'image/jpeg'});
  if(navigator.canShare&&navigator.canShare({files:[file]})){
    try{await navigator.share({files:[file]});return}catch(e){if(e.name==='AbortError')return}
  }
  const a=document.createElement('a');a.href=pic;a.download=name;a.click();
};
$('new').onclick=()=>{if(!unsavedOk())return;startNew();$('name').focus()};
// Save: store in history, then open a new screen.
$('save').onclick=()=>{
  if(!data.dirty&&!data.saved){$('status').textContent='Enter the values first';window.scrollTo(0,0);return}
  if(!ready(data))return;
  const done=`Design ${data.dno} · ${money(calculate(data).total)}`;
  const edited=data.saved, number=data.dno.trim();
  if(!edited&&records.some(r=>r.id!==data.id&&r.saved&&(r.dno||'').trim()===number)&&!confirm('Design '+number+' is already in History. Save another entry?'))return;
  remember();
  data.saved=true;if(!commit())return;
  startNew();$('status').textContent=(edited?'✓ Updated: ':'✓ Saved: ')+done;
  if(typeof syncAfterSave==='function')syncAfterSave($('status').textContent);
  if(edited){$('search').value='';show(true)}
};

function show(hist){
  $('calc').hidden=hist;$('hist').hidden=!hist;$('bar').hidden=hist;
  $('tabHist').classList.toggle('on',hist);$('tabCalc').classList.toggle('on',!hist);
  if(hist)history_();
}
function history_(){
  const q=$('search').value.trim().toLowerCase();
  // Older versions saved while typing; hide those unfinished entries.
  const listed=records.filter(r=>r.saved||(r.dno&&!missing(r).length));
  const found=listed.filter(r=>`${r.dno||''} ${r.name||''}`.toLowerCase().includes(q));
  $('list').textContent='';
  if(!found.length)$('list').textContent=listed.length?'Nothing found':'No costing saved yet';
  found.forEach(r=>{
    const card=document.createElement('div');card.className='card';
    card.innerHTML='<div class="row"><div style="flex:1;min-width:0"><strong></strong><div class="muted"></div></div><strong></strong></div><div class="row" style="margin-top:8px"><button style="flex:1">Edit</button><button>Delete</button></div>';
    const [name,price]=card.querySelectorAll('strong'),[open,del]=card.querySelectorAll('button');
    name.textContent=r.dno?'Design '+r.dno:'No design number';
    card.querySelector('.muted').style.whiteSpace='pre-line';
    card.querySelector('.muted').textContent=[r.name,r.on.cast&&r.wt?'Weight '+r.wt+' g':''].filter(Boolean).join(' · ')+'\n'+new Date(r.updated).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'});
    price.textContent=missing(r).length?'Incomplete':money(calculate(r).total);
    open.onclick=()=>{if(data.id!==r.id&&!unsavedOk())return;data=upgrade(copy(r));delete data.updated;data.saved=true;delete data.dirty;fill();keepScreen();show(false);$('status').textContent='Editing design '+(data.dno||'')};
    const thumb=document.createElement('button');thumb.className='thumb';thumb.type='button';
    thumb.setAttribute('aria-label','Show photo');thumb.textContent=r.photo?'Photo':'No photo';thumb.disabled=!r.photo;
    thumb.onclick=()=>view(r,false);
    card.querySelector('.row').prepend(thumb);
    if(r.photo)photoData(r.photo).then(pic=>{if(!pic)return;const img=new Image();img.alt='';img.src=pic;thumb.replaceChildren(img)}).catch(()=>{});
    del.onclick=()=>{
      if(!confirm('Delete this costing?'))return;
      if(r.photo)photoTx('readwrite',s=>s.delete(r.photo)).catch(()=>{});
      records=records.filter(x=>x.id!==r.id);
      if(data.id===r.id){data=blank();fill()}
      store();forget(r.id);history_();
    };
    $('list').appendChild(card);
  });
}
$('tabCalc').onclick=()=>show(false);
$('tabHist').onclick=()=>{show(true);if(typeof sync==='function')sync()};
// Coming back to the app: fetch what the other devices saved.
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&typeof sync==='function')sync()});
$('search').oninput=history_;
$('export').onclick=async()=>{
  const photos={};
  for(const r of records)if(r.photo){const p=await photoData(r.photo).catch(()=>null);if(p)photos[r.photo]=p}
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify({records,photos})],{type:'application/json'}));
  a.download='costing-backup-'+new Date().toISOString().slice(0,10)+'.json';a.click();
};
$('import').onclick=()=>$('file').click();
$('file').onchange=async e=>{
  try{
    const file=JSON.parse(await e.target.files[0].text());
    const list=Array.isArray(file)?file:file.records;
    if(!Array.isArray(list)||!list.every(r=>r&&r.id&&r.on))throw 0;
    for(const [id,pic] of Object.entries(file.photos||{}))
      if(/^data:image\/jpeg;base64,/.test(pic)&&!await photoGet(id))await photoPut(id,{data:pic,uploaded:false});
    const byId=new Map(records.map(r=>[r.id,r]));
    list.map(upgrade).forEach(r=>{if(!byId.has(r.id)||byId.get(r.id).updated<r.updated)byId.set(r.id,r)});
    records=[...byId.values()].sort((a,b)=>b.updated-a.updated);
    const back=new Set(list.map(r=>r.id));
    localStorage.setItem(GONE,JSON.stringify(read(GONE,[]).filter(id=>!back.has(id))));
    store();history_();alert('Backup restored');sync();
  }catch(err){alert('This backup file is not valid')}
  e.target.value='';
};
fill();
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js');
if(navigator.storage&&navigator.storage.persist)navigator.storage.persist();
