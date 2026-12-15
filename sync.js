// GitHub backup: history.json in a PRIVATE repository. The token is typed on the phone and stays there;
// it is never part of the app's code.
const GH='costing.github.v1', GONE='costing.deleted.v1', FILE='history.json';
const config=()=>read(GH,null);
const note=m=>{const el=$('ghState');if(el)el.textContent=m};
// After Save, tell the user on the costing screen whether it reached GitHub.
let justSaved='';
const report=ok=>{if(!justSaved)return;if(!data.dirty)$('status').textContent=justSaved+(ok?' · Online ✓':' · Online pending');if(ok)justSaved=''};
const syncAfterSave=message=>{justSaved=config()?message:'';sync()};
const toBase64=s=>{const b=new TextEncoder().encode(s);let out='';for(let i=0;i<b.length;i+=0x8000)out+=String.fromCharCode(...b.subarray(i,i+0x8000));return btoa(out)};
const api=(c,path,options={},accept='application/vnd.github+json')=>fetch('https://api.github.com/repos/'+c.repo+path,
  {...options,cache:'no-store',headers:{Authorization:'Bearer '+c.token,Accept:accept}});
const fail=res=>{throw new Error(res.status===401?'Token is wrong or expired':res.status===403?'Token has no write permission':res.status===404?'Repository not found for this token':'GitHub error '+res.status)};

async function uploadPhotos(c){
  for(const r of records){
    if(!r.photo)continue;
    const p=await photoGet(r.photo);if(!p||p.uploaded)continue;
    const res=await api(c,'/contents/photos/'+r.photo+'.jpg',{method:'PUT',body:JSON.stringify({message:'Photo '+r.photo,content:p.data.split(',')[1]})});
    // 422: the file is already there.
    if(!res.ok&&res.status!==422)fail(res);
    await photoPut(r.photo,{data:p.data,uploaded:true});
  }
}
async function downloadPhoto(id){
  const c=config();if(!c||!navigator.onLine)return null;
  const res=await api(c,'/contents/photos/'+id+'.jpg',{},'application/vnd.github.raw+json');
  if(!res.ok)return null;
  const blob=new Blob([await res.arrayBuffer()],{type:'image/jpeg'});
  return new Promise(ok=>{const f=new FileReader();f.onload=()=>ok(f.result);f.readAsDataURL(blob)});
}
async function syncOnce(c){
  const info=await api(c,'');if(!info.ok)fail(info);
  if((await info.json()).private!==true)throw new Error('Repository is Public. Make it Private first');
  let remote={records:[],deleted:[]}, sha;
  const res=await api(c,'/contents/'+FILE);
  if(res.ok){
    const meta=await res.json();sha=meta.sha;
    const raw=await api(c,'/contents/'+FILE,{},'application/vnd.github.raw+json');if(!raw.ok)fail(raw);
    remote=await raw.json();
    remote.raw={records:remote.records,deleted:remote.deleted,pin:remote.pin};
    remote=JSON.parse(JSON.stringify(remote));
    if(!Array.isArray(remote.records))throw new Error('history.json on GitHub is not valid');
  }else if(res.status!==404)fail(res);
  // Merge: the newer copy of each entry wins; deleted entries stay deleted.
  const gone=new Set([...read(GONE,[]),...(remote.deleted||[])]);
  const byId=new Map();
  [...remote.records.map(upgrade),...records].forEach(r=>{const have=byId.get(r.id);if(!have||(have.updated||0)<=(r.updated||0))byId.set(r.id,r)});
  records=[...byId.values()].filter(r=>!gone.has(r.id)).sort((a,b)=>b.updated-a.updated);
  localStorage.setItem(KEY,JSON.stringify(records));
  localStorage.setItem(GONE,JSON.stringify([...gone]));
  // The owner PIN that was set first stays; every device uses it.
  const pin=remote.pin||localStorage.getItem(PIN)||undefined;
  if(pin&&localStorage.getItem(PIN)!==pin){localStorage.setItem(PIN,pin);if(typeof ownerView==='function')ownerView()}
  await uploadPhotos(c);
  const next=JSON.stringify({records,deleted:[...gone],pin});
  // Nothing new: don't write, so GitHub is not filled with identical commits.
  if(sha&&next===JSON.stringify({records:remote.raw.records,deleted:remote.raw.deleted,pin:remote.raw.pin}))return {ok:true};
  const body={message:'Costing backup '+new Date().toISOString(),content:toBase64(next)};
  if(sha)body.sha=sha;
  return api(c,'/contents/'+FILE,{method:'PUT',body:JSON.stringify(body)});
}
let queue=Promise.resolve();
function sync(){
  const c=config();if(!c)return queue;
  queue=queue.then(async()=>{
    if(!navigator.onLine){note('No internet. Will back up when online');report(false);return}
    note('Backing up…');
    try{
      let res=await syncOnce(c);
      if(res.status===409||res.status===422)res=await syncOnce(c);
      if(!res.ok)fail(res);
      note('✓ Backed up '+records.length+' entries · '+new Date().toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'}));
      if(!$('hist').hidden)history_();
      report(true);
    }catch(e){note('Backup failed: '+(e instanceof TypeError?'no connection to GitHub':e.message));report(false)}
  });
  return queue;
}
function forget(id){localStorage.setItem(GONE,JSON.stringify([...new Set([...read(GONE,[]),id])]));sync()}
function setupView(){
  const c=config();
  $('ghForm').hidden=!!c;$('ghSync').hidden=$('ghChange').hidden=!c;
  if(!c)note('GitHub backup is not set up');
}
$('ghSave').onclick=()=>{
  const repo=$('ghRepo').value.trim(), token=$('ghToken').value.trim();
  if(!/^[\w.-]+\/[\w.-]+$/.test(repo)||!token){note('Enter the repository as owner/name, and the token');return}
  localStorage.setItem(GH,JSON.stringify({repo,token}));$('ghToken').value='';setupView();sync();
};
$('ghSync').onclick=sync;
$('ghChange').onclick=()=>{if(confirm('Remove the GitHub token from this phone?')){localStorage.removeItem(GH);setupView()}};
window.addEventListener('online',sync);
// While the app is open, pick up what the other devices saved.
setInterval(()=>{if(!document.hidden&&$('shot').hidden)sync()},60000);
setupView();sync();
