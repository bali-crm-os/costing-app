const KEY='costing.records.v1', SCREEN='costing.screen.v1', LAST='costing.current.v1', DEF='costing.defaults.v1';
// Stays on the screen for the next costing. Blank again: design number, weight, casting rate, latkan, Chhol charge, stone quantity and round off.
const CARRY=['prate','fit','rate','pack','mpct','margin'];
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
  // The rupee box is always editable: typing there switches to a fixed amount (the % box is cleared).
  if(document.activeElement!==amount)amount.value=auto?r.margin.toFixed(2):data.margin;
  amount.readOnly=false;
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
  const rec={...copy(data),updated:Date.now()};delete rec.dirty;delete rec.appr;
  records=[rec,...records.filter(r=>r.id!==data.id)];
  return store();
}
const unsavedOk=()=>!data.dirty||confirm('This costing is not saved. Discard it?');
$('calc').addEventListener('input',e=>{
  const t=e.target;
  if(t.dataset.f){
    data[t.dataset.f]=t.value;
    const mp=document.querySelector('[data-f="mpct"]'), ma=document.querySelector('[data-f="margin"]');
    if(t.dataset.f==='margin'&&t.value!==''){data.mpct='';mp.value=''}
    if(t.dataset.f==='mpct'){data.margin=t.value!==''?'':(ma.value||'')}
  }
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
// Approval: only the owner's device (unlocked with the owner PIN) can approve. Saving an entry again removes its approval.
const OWNER='costing.owner.v1', PIN='costing.pin.v1';
const isOwner=()=>localStorage.getItem(OWNER)==='1';
const hash=async p=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('bali-costing:'+p)))].map(b=>b.toString(16).padStart(2,'0')).join('');
// Review sheet: every detail of one entry on one screen, with the Approve button at the bottom.
let revId=null;
function review(r){
  revId=r.id;const c=calculate(r), rows=[];
  const add=(k,label,detail,v)=>rows.push(`<tr class="${r.on[k]?'':'off'}"><td>${label}<br><small>${r.on[k]?detail:'Not included'}</small></td><td>${r.on[k]?money(v):'—'}</td></tr>`);
  add('cast','Casting',`${r.wt||0} g × ₹ ${r.crate||0}/kg`,c.cast);
  add('fit','Fitting','',parseFloat(r.fit)||0);
  add('lat','Latkan','',parseFloat(r.lat)||0);
  add('chol','Chhol','',parseFloat(r.chol)||0);
  add('plate','Plating',`${r.wt||0} g × ₹ ${r.prate||0}/kg`,c.plating);
  add('stone','Stone',`${r.count||0} × ₹ ${r.rate||0}`,c.stone);
  add('pack','Packing','',parseFloat(r.pack)||0);
  add('margin','Margin',String(r.mpct).trim()!==''?r.mpct+' %':'Fixed amount',c.margin);
  if(Math.abs(c.round)>0.001)rows.push(`<tr><td>Round off</td><td>${signed(c.round)}</td></tr>`);
  rows.push(`<tr class="tot"><td>Final Costing</td><td>${money(c.total)}</td></tr>`);
  const esc=s=>String(s??'').replace(/[&<>]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[m]));
  $('revBody').innerHTML=`<div class="pic"><div style="font-size:20px;font-weight:800">Design ${esc(r.dno)} <span class="tag ${r.appr?'yes':'no'}">${r.appr?'✓ Approved':'✗ Not approved'}</span></div><div class="muted">${esc(r.name)} · Weight ${esc(r.wt)} g</div><div id="revPic"></div></div><div class="tbl"><table>${rows.join('')}</table></div>`;
  if(r.photo)photoData(r.photo).then(p=>{if(p&&revId===r.id){const i=new Image();i.src=p;i.alt='';$('revPic').append(i)}}).catch(()=>{});
  $('revOk').hidden=!isOwner();$('revOk').textContent=r.appr?'Remove approval':'✓ Approve';$('revOk').classList.toggle('done',!!r.appr);
  $('rev').hidden=false;
}
const closeReview=()=>{$('rev').hidden=true;revId=null};
$('revClose').onclick=closeReview;
$('revEdit').onclick=()=>{const r=records.find(x=>x.id===revId);if(r&&r.appr&&!isOwner()){alert('This design is approved. Only the owner can edit it.');return}closeReview();if(!r)return;if(data.id!==r.id&&!unsavedOk())return;data=upgrade(copy(r));delete data.updated;data.saved=true;delete data.dirty;fill();keepScreen();show(false);$('status').textContent='Editing design '+(data.dno||'')};
$('revOk').onclick=()=>{
  const r=records.find(x=>x.id===revId);if(!r)return;
  const next=r.appr?null:records.filter(x=>x.id!==r.id&&!x.appr&&(x.saved||x.dno)).map(x=>x.id)[0];
  approve(r,true);
  const n=next&&records.find(x=>x.id===next);
  if(n&&confirm('Approved. Check the next pending entry (Design '+n.dno+')?'))review(n);else closeReview();
};
function approve(r,quiet){
  if(!isOwner())return;
  if(r.appr){if(!confirm('Remove the approval of design '+(r.dno||'')+'?'))return;delete r.appr}
  else{
    r.appr=Date.now();
  }
  r.updated=Date.now();
  if(!store())return;
  history_();
  if(typeof syncAfterSave==='function')syncAfterSave((r.appr?'✓ Approved: Design ':'Approval removed: Design ')+r.dno);
}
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
  const stored=records.find(x=>x.id===data.id);
  if(edited&&stored&&stored.appr&&!isOwner()){alert('This design was approved. Only the owner can change it.');return}
  if(edited&&data.appr&&!confirm('This entry is approved. Saving changes will remove the approval. Continue?'))return;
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
  const pend=$('pending').classList.contains('on');
  const rank=r=>{const n=String(r.dno||'').trim().toLowerCase();return n===q?0:n.startsWith(q)?1:n.includes(q)?2:3};
  const found=listed.filter(r=>`${r.dno||''} ${r.name||''}`.toLowerCase().includes(q)&&(!pend||!r.appr)).sort((x,y)=>q?rank(x)-rank(y)||y.updated-x.updated:0);
  $('list').textContent='';
  if(!found.length)$('list').textContent=listed.length?'Nothing found':'No costing saved yet';
  found.forEach(r=>{
    const card=document.createElement('div');card.className='card';
    card.innerHTML='<div class="row"><div style="flex:1;min-width:0"><strong></strong><div class="muted"></div></div><strong></strong></div><div class="row" style="margin-top:8px"><button style="flex:1">Edit</button><button>Delete</button></div>';
    const [name,price]=card.querySelectorAll('strong'),[open,del]=card.querySelectorAll('button');
    if(isOwner()){const ok=document.createElement('button');ok.className='okb'+(r.appr?' done':'');ok.textContent=r.appr?'✓ View':'Check';ok.onclick=()=>review(r);del.before(ok)}
    name.textContent=(r.dno?'Design '+r.dno:'No design number');
    const tag=document.createElement('span');tag.className='tag '+(r.appr?'yes':'no');tag.textContent=r.appr?'✓ Approved':'✗ Not approved';name.after(tag);
    card.querySelector('.muted').style.whiteSpace='pre-line';
    card.querySelector('.muted').textContent=[r.name,r.on.cast&&r.wt?'Weight '+r.wt+' g':''].filter(Boolean).join(' · ')+'\n'+new Date(r.updated).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'});
    price.textContent=missing(r).length?'Incomplete':money(calculate(r).total);
    open.onclick=()=>{if(r.appr&&!isOwner()){alert('This design is approved. Only the owner can edit it.');return}if(data.id!==r.id&&!unsavedOk())return;data=upgrade(copy(r));delete data.updated;data.saved=true;delete data.dirty;fill();keepScreen();show(false);$('status').textContent='Editing design '+(data.dno||'')};
    const thumb=document.createElement('button');thumb.className='thumb';thumb.type='button';
    thumb.setAttribute('aria-label','Show photo');thumb.textContent=r.photo?'Photo':'No photo';thumb.disabled=!r.photo;
    thumb.onclick=()=>view(r,false);
    card.querySelector('.row').prepend(thumb);
    if(r.photo)photoData(r.photo).then(pic=>{if(!pic)return;const img=new Image();img.alt='';img.src=pic;thumb.replaceChildren(img)}).catch(()=>{});
    del.onclick=()=>{
      if(r.appr&&!isOwner()){alert('This entry is approved. Only the owner can delete it.');return}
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
$('pending').onclick=()=>{$('pending').classList.toggle('on');history_()};
// Owner mode: the PIN hash is shared through the backup so every device asks for the same PIN.
function ownerView(){
  const on=isOwner(), has=!!localStorage.getItem(PIN);
  $('ownForm').hidden=on;$('ownOff').hidden=!on;
  $('ownState').textContent=on?'Owner mode is ON on this device':has?'Enter the owner PIN to approve costings':'Set an owner PIN (4 to 8 digits)';
  $('ownGo').textContent=has?'Unlock':'Set PIN';
  if(!$('hist').hidden)history_();
}
$('ownGo').onclick=async()=>{
  const p=$('ownPin').value.trim();
  if(!/^\d{4,8}$/.test(p)){$('ownState').textContent='PIN must be 4 to 8 digits';return}
  const h=await hash(p), have=localStorage.getItem(PIN);
  if(have&&have!==h){$('ownState').textContent='Wrong PIN';return}
  if(!have){localStorage.setItem(PIN,h);if(typeof sync==='function')sync()}
  localStorage.setItem(OWNER,'1');$('ownPin').value='';ownerView();
};
$('ownOff').onclick=()=>{localStorage.removeItem(OWNER);ownerView()};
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
// Close button: computer only (a phone closes apps by swiping). A browser tab may refuse to close itself.
if(matchMedia('(pointer:fine)').matches){
  $('quit').hidden=false;
  $('quit').onclick=()=>{
    if(!unsavedOk())return;
    window.close();
    setTimeout(()=>{$('status').textContent='Browser did not allow closing. Press Ctrl + W to close this tab';alert('Your browser did not allow closing from here.\nPress Ctrl + W to close this tab.')},400);
  };
}
fill();ownerView();
// Updates: a new version installs by itself; the page reloads once it takes over. The Update button forces it.
if('serviceWorker' in navigator){
  const had=!!navigator.serviceWorker.controller;let reloading=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!had||reloading||data.dirty)return;reloading=true;location.reload()});
  navigator.serviceWorker.register('sw.js').then(reg=>{
    reg.update().catch(()=>{});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)reg.update().catch(()=>{})});
  }).catch(()=>{});
}
$('refresh').onclick=async()=>{
  if(data.dirty&&!confirm('Your unsaved entry stays on the screen. Update the app now?'))return;
  $('refresh').textContent='…';
  try{
    if(typeof sync==='function')await Promise.race([sync(),new Promise(r=>setTimeout(r,4000))]);
    const regs=await navigator.serviceWorker.getRegistrations();await Promise.all(regs.map(r=>r.unregister()));
    for(const k of await caches.keys())if(k.startsWith('costing-'))await caches.delete(k);
  }catch(e){}
  location.reload();
};
if(navigator.storage&&navigator.storage.persist)navigator.storage.persist();
