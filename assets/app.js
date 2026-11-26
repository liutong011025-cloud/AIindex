(() => {
'use strict';
const $=id=>document.getElementById(id);
const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={
 home:'<rect x="3" y="3" width="7" height="7" rx="1.4"/><rect x="14" y="3" width="7" height="7" rx="1.4"/><rect x="3" y="14" width="7" height="7" rx="1.4"/><rect x="14" y="14" width="7" height="7" rx="1.4"/>',
 people:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m1-15a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5"/>',
 cases:'<path d="M3 8h18v11H3zm3 0V5h5l2 3"/><path d="M3 12h18"/>',
 pains:'<path d="M21 13.2a3 3 0 0 1-3 3H9L4 21v-4.8a2 2 0 0 1-2-2V6a3 3 0 0 1 3-3h13a3 3 0 0 1 3 3Z"/><path d="M7 8h9m-9 4h6"/>',
 report:'<path d="M5 3h9l5 5v13H5z"/><path d="M14 3v5h5M8 17v-3m4 3v-5m4 5v-7"/>',
 download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
 menu:'<path d="M3 6h18M3 12h18M3 18h18"/>',panel:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
 help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.6 2.6 0 0 1 5 .8c0 1.8-2.5 2.1-2.5 4M12 17h.01"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
 x:'<path d="m6 6 12 12M18 6 6 18"/>',plus:'<path d="M12 5v14M5 12h14"/>',
 arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>',chev:'<path d="m9 5 7 7-7 7"/>',
 layers:'<path d="m3 8 9-5 9 5-9 5zm0 5 9 5 9-5m-18 5 9 5 9-5"/>',
 factory:'<path d="M3 21V9l6 4V8l6 5V4h4l2 17zM7 17h1m4 0h1m4 0h1"/>',
 bars:'<path d="M4 4v16h17M8 15h10M8 11h7M8 7h11"/>',
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 5v2"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',edit:'<path d="m4 16 12-12 4 4L8 20l-5 1z"/>',
 book:'<path d="M3 4h6a4 4 0 0 1 3 2 4 4 0 0 1 3-2h6v15h-6a4 4 0 0 0-3 2 4 4 0 0 0-3-2H3zM12 6v15"/>',
 database:'<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0"/>'
};
const icon=(name,size=18)=>'<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(paths[name]||paths.book)+'</svg>';
const pages = {home:'人才資料採集', admin:'工作台總覽', people:'人才名錄',cases:'最佳實踐',pains:'未解決痛點',report:'行業報告',export:'資料匯出'};
const cloud=window.FieldnotesCloud;
let dataset=[], drafts=[], storageError='', view='home', search='', industry='';
let timer,restoreFocus,observer,adminState='unchecked',adminError='',sessionVersion=0,receipt=null,openNewForm=false;
function refreshDrafts(){
  try{drafts=cloud.readDrafts();storageError='';}
  catch{storageError='無法讀取本機草稿。你仍可填寫並提交，請在完成前保留此視窗。';}
}
function forgetAdmin(){
  sessionVersion++;
  dataset=[];adminState='unchecked';adminError='';search='';industry='';
  if($('modal').open && !$('modalBody').querySelector('.it-editor'))close();
}
async function loadAdmin(){
  const version=++sessionVersion;
  dataset=[];adminState='loading';adminError='';render();
  try{
    const session=await cloud.request('/api/session');
    if(version!==sessionVersion)return;
    if(!session.authenticated){adminState='signedout';render();return;}
    const records=await cloud.getSubmissions();
    if(version!==sessionVersion)return;
    dataset=records;adminState='ready';
  }catch(error){
    if(version!==sessionVersion)return;
    adminState=error.status===401?'signedout':'failed';
    adminError=error.message||'無法連接資料庫。';
  }
  render();
}
async function save(record){
  if(view!=='home')throw new Error('請在填表頁提交。');
  if(record.status==='submitted'){
    const acknowledgment=await cloud.submit(record);
    receipt={id:record.id,draftCleared:acknowledgment.draftCleared};
  }else cloud.changeDraft(record);
  refreshDrafts();return true;
}
function toast(t){const el=$('toast');el.textContent=t;el.dataset.visible=true;clearTimeout(timer);timer=setTimeout(()=>el.dataset.visible=false,3100);}
function openModal(title,html){const d=$('modal');if(!d.open)restoreFocus=document.activeElement;$('modalTitle').textContent=title;$('modalBody').innerHTML=html;if(!d.open)d.showModal();d.scrollTop=0;return $('modalBody');}
function close(){if(window.Intake?.isSaving()){toast('正在儲存，請稍候。');return false;}if(window.Intake?.hasUnsavedChanges()&&!confirm('捨棄尚未儲存的修改？'))return false;$('modal').close();$('modalBody').replaceChildren();if(restoreFocus?.isConnected)restoreFocus.focus();return true;}
function go(name){if(!Object.hasOwn(pages,name))return;if($('modal').open&&!close())return;
 if(location.hash!=='#'+name)location.hash=name;else route();}
function route(){
  const hash=location.hash.slice(1);
  view=Object.hasOwn(pages,hash)?hash:'home';
  document.querySelector('.layout').classList.remove('nav-open');
  $('menubtn').setAttribute('aria-expanded','false');
  if(view==='home'){forgetAdmin();refreshDrafts();}
  if(view!=='home' && adminState==='unchecked')loadAdmin();
  else render();
  window.scrollTo(0,0);
  if(view==='home'&&openNewForm){openNewForm=false;receipt=null;Intake.newRecord();}
}
function navigation(){
  const group=(label,items)=>'<div class="navgroup"><div class="navlabel">'+label+'</div>'+items.map(k=>'<a class="navlink '+(k===view?'active':'')+'" href="#'+k+'" '+(k===view?'aria-current="page"':'')+'>'+icon(k==='admin'?'lock':k==='export'?'download':k,18)+'<span>'+pages[k]+'</span>'+(k==='people'?'<small class="nav-count">'+dataset.length+'</small>':'')+'</a>').join('')+'</div>';
  const authenticated=adminState==='ready';
  $('nav').innerHTML=group('填寫者',['home'])+(authenticated?group('管理工作區',['admin','people','cases','pains'])+group('分析與輸出',['report','export'])+'<div class="navgroup"><button class="navlink" data-logout>'+icon('lock',16)+'鎖定工作台</button></div>':'<div class="navgroup"><div class="navlabel">管理工作區</div><a class="navlink '+(view!=='home'?'active':'')+'" href="#admin">'+icon('lock',18)+'查看與匯出</a></div>');
  $('env-label').textContent=authenticated?'工作台已解鎖':'公開填表';
  $('currentPage').textContent=view==='home'?pages.home:authenticated?pages[view]:'查看與匯出';
  document.title=$('currentPage').textContent+' · 實踐誌';
}
function visitor(){
  const rows=drafts.map(r=>'<div class="draft-row"><div><b>'+e(r.name||'未命名草稿')+'</b><small>'+e([r.industry,r.company].filter(Boolean).join(' · ')||'尚未填寫行業')+' · '+e((r.updatedAt||'').slice(0,10))+'</small></div><button class="btn" data-edit="'+e(r.id)+'">'+icon('edit',14)+'繼續填寫</button></div>').join('');
  const confirmation=receipt?'<section class="submit-receipt" role="status"><b>人才紀錄已成功入庫</b><p>收件編號 <code>'+e(receipt.id)+'</code></p><small>'+(receipt.draftCleared?'紀錄已存入雲端人才庫。':'雲端已收件，本機草稿未能清除。')+'</small></section>':'';
  $('view').innerHTML=confirmation+'<section class="hero"><div class="hero-copy"><div class="hero-label"><span class="rule"></span>AI TALENT ATLAS</div><h1>人才資料採集</h1><p>分享你在行業中應用 AI 的案例，以及仍待解決的問題。</p><div class="actions"><button class="btn btn-primary" data-new>'+icon('plus',16)+'新增人才紀錄</button><button class="btn btn-ghost" data-go="admin">'+icon('lock',15)+'查看與匯出</button></div></div><div class="terrain" aria-hidden="true"><canvas id="terrain"></canvas></div></section>'+
    '<section class="panel draft-panel"><div class="panel-head"><h2 class="heading">'+icon('edit',18)+'我的本機草稿</h2><span class="industry-tag">'+drafts.length+' 份</span></div>'+(rows||'<p class="empty">這個瀏覽器尚未儲存草稿。</p>')+'<div class="recent-footer">'+icon('lock',14)+'草稿保存在目前瀏覽器。已提交紀錄須以存取碼解鎖才可查閱。</div></section>';
  if(storageError){const p=document.createElement('p');p.className='it-alert';p.textContent=storageError;$('view').prepend(p);}
  drawTerrain();
}
function adminGate(){
  if(adminState==='loading'){$('view').innerHTML='<section class="panel gate" role="status">正在讀取管理工作區…</section>';return;}
  if(adminState==='failed'){
    $('view').innerHTML='<section class="panel gate" role="alert"><h1>未能載入後台</h1><p>'+e(adminError)+'</p><button class="btn" data-refresh>重新連接</button></section>';return;
  }
  $('view').innerHTML='<section class="panel gate"><div class="stat-ico tone0">'+icon('lock')+'</div><h1>查看與匯出</h1><p>輸入存取碼即可查閱人才與案例、閱讀行業報告及匯出紀錄。</p><form id="access-form"><label for="access-code">存取碼</label><input id="access-code" type="password" name="code" inputmode="numeric" autocomplete="off" autocapitalize="off" spellcheck="false" required><p class="login-error" role="alert"></p><button class="btn btn-primary" type="submit">解鎖 '+icon('arrow',15)+'</button></form></section>';
  $('access-form').onsubmit=async ev=>{
    ev.preventDefault();
    const form=ev.currentTarget,input=form.elements.code,button=form.querySelector('button');
    button.disabled=true;form.querySelector('.login-error').textContent='';
    try{
      const session=await cloud.request('/api/session','POST',{code:input.value});
      if(!session.authenticated)throw new Error('未能解鎖。');
      input.value='';
      if(form.isConnected)await loadAdmin();
    }catch(error){if(form.isConnected)form.querySelector('.login-error').textContent=error.message||'未能解鎖，請重試。';}
    finally{button.disabled=false;}
  };
}
async function logout(button){
  button.disabled=true;
  try{
    await cloud.request('/api/session','DELETE');
    forgetAdmin();sessionChannel?.postMessage('logout');go('home');toast('工作台已鎖定。');
  }catch{toast('未能鎖定工作台，請檢查連線後重試。');button.disabled=false;}
}
const sorted=()=>[...dataset].sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)));
const totals=(arr,field)=>arr.reduce((n,r)=>n+(r[field]||[]).length,0);
function industries(){
 const m=new Map();for(const r of dataset){if(r.industry?.trim()){const k=r.industry.trim();m.set(k,(m.get(k)||0)+1);}}
 return [...m].sort((a,b)=>b[1]-a[1]);
}
const hues=['tone0','tone1','tone3','tone2'];
const avatar=r=>'<span class="avatar '+hues[Math.max(0,dataset.indexOf(r))%4]+'">'+e(Array.from(r.name||'？')[0])+'</span>';
const badge=r=>'<span class="status '+(r.status==='submitted'?'submitted':'draft')+'">'+(r.status==='submitted'?'已提交':'草稿')+'</span>';
function table(records,compact=false){
 if(!records.length)return '<p class="empty">'+(dataset.length?'沒有符合條件的人才紀錄。':'尚未收到人才紀錄。第一筆資料提交後，即可在此查看。')+'</p>';
 return '<div class="table-wrap"><table class="people-table"><thead><tr><th>人才 / 職位</th><th>主行業</th><th '+(compact?'class="dash-count"':'')+'>案例數</th>'+(!compact?'<th>AI 年資</th><th>最近更新</th>':'')+'<th>狀態</th></tr></thead><tbody>'+
 records.map(r=>'<tr><td><button type="button" data-record="'+e(r.id)+'" class="person-link">'+avatar(r)+'<span><b>'+e(r.name||'未命名草稿')+'</b><small>'+e(r.job||r.company||'職位未填')+'</small></span></button></td><td><span class="industry-tag">'+e(r.industry||'未填寫')+'</span></td><td class="table-count '+(compact?'dash-count':'')+'">'+r.cases.length+'</td>'+(!compact?'<td>'+e(r.aiYears!==''&&r.aiYears!=null?r.aiYears+' 年':'—')+'</td><td class="mono">'+e((r.updatedAt||'').slice(0,10))+'</td>':'')+'<td>'+badge(r)+'</td></tr>').join('')+'</tbody></table></div>';
}
function dashboard(){
 const ind=industries(), c=totals(dataset,'cases'),p=totals(dataset,'pains');
 const stats=[['人才紀錄',dataset.length,'people','people','已提交入庫的專家'],['最佳實踐',c,'layers','cases','已連結人才的案例'],['未解決痛點',p,'pains','pains','獨立或關聯案例的問題'],['涵蓋主行業',ind.length,'factory','report','依人才主要行業統計']];
 const colors=['#db9072','#7d97a4','#88a697','#a19cb2','#c3b18b'];
 $('view').innerHTML='<section class="hero"><div class="hero-copy"><div class="hero-label"><span class="rule"></span>AI TALENT ATLAS</div><h1>人才採集工作台</h1><p>查看專家的 AI 實踐與待解痛點，或加入你的行業經驗。</p><div class="actions"><button class="btn btn-primary" data-new>'+icon('plus',16)+'新增人才紀錄</button><button class="btn btn-ghost" data-go="report">'+icon('report',15)+'查看行業報告</button></div></div><div class="terrain" aria-hidden="true"><canvas id="terrain"></canvas></div></section>'+
 '<section class="stats" aria-label="已入庫資料總數">'+stats.map(([label,n,ic,pg,note],i)=>'<button class="stat" data-stat="'+pg+'"><div><span class="stat-label">'+label+'</span><strong>'+n+'</strong></div><span class="stat-ico tone'+i+'">'+icon(ic,18)+'</span><small class="stat-note">'+e(note)+'</small></button>').join('')+'</section>'+
 '<div class="dashboard-grid"><section class="panel"><div class="panel-head"><h2 class="heading">'+icon('clock',18)+'近期人才紀錄</h2><button class="text-link" data-go="people">查看全部 '+icon('arrow',15)+'</button></div>'+table(sorted().slice(0,5),true)+'<div class="recent-footer">'+icon('clock',13)+'依最近更新排列 · 顯示 '+Math.min(5,dataset.length)+' 筆</div></section>'+
 '<section class="panel industry"><div class="panel-head"><h2 class="heading">'+icon('bars',18)+'行業分布</h2><span class="industry-tag">主行業</span></div><div class="chart-body"><div class="chart-sub"><span>行業</span><span>人才數</span></div>'+ind.slice(0,5).map(([k,n],i)=>'<button class="chart-row" data-industry="'+e(k)+'"><span class="chart-label">'+e(k)+'</span><span class="chart-count">'+n+' 位</span><span class="bar-track"><i style="width:'+Math.round(100*n/(ind[0]?.[1]||1))+'%;background:'+colors[i%5]+'"></i></span></button>').join('')+(!ind.length?'<p class="empty">尚無主行業資料</p>':'')+'</div><div class="chart-footer"><span>'+icon('people',14)+'已提交紀錄</span><button class="text-link" data-go="report">開啟報告 '+icon('arrow',14)+'</button></div></section></div>'+
 '<footer class="dash-foot"><span>'+icon('database',14)+'此區使用存取碼保護人才資料。</span><button data-action="about" class="text-link">資料使用說明 '+icon('chev',12)+'</button></footer>';
 drawTerrain();
}
function catalog(){
 const vals=industries().map(x=>x[0]);
 $('view').innerHTML='<div class="catalog-header"><div><h1>人才名錄</h1><p>查閱專家背景、實踐案例與入庫授權。</p></div><button class="btn" data-refresh>'+icon('database',16)+'重新載入</button></div>'+
 '<div class="filters"><label class="searchbox">'+icon('search',16)+'<input id="q" aria-label="搜尋人才" placeholder="搜尋姓名、公司、職位或細分領域" value="'+e(search)+'"></label><select id="ifilter" aria-label="主行業篩選"><option value="">全部主行業</option>'+vals.map(v=>'<option '+(industry===v?'selected':'')+'>'+e(v)+'</option>').join('')+'</select><span class="result-total" id="total"></span></div><section class="panel" id="list"></section>';
 function rows(){const q=search.trim().toLowerCase();const rows=sorted().filter(r=>(!industry||r.industry===industry)&&(!q||[r.name,r.company,r.job,r.specialty,r.industry,r.secondaryIndustry].join(' ').toLowerCase().includes(q)));$('list').innerHTML=table(rows);$('total').textContent=rows.length+' 筆人才紀錄';}
 $('q').oninput=ev=>{search=ev.target.value;rows();};$('ifilter').onchange=ev=>{industry=ev.target.value;rows();};rows();
}
function dl(fields){return '<dl>'+fields.map(([k,v])=>'<dt>'+e(k)+'</dt><dd>'+e(v!==''&&v!=null?v:'—')+'</dd>').join('')+'</dl>';}
function materials(files=[]){return files.map(m=>{if(/^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/=]+$/i.test(m.url))return '<img class="material-img" src="'+e(m.url)+'" alt="'+e(m.name)+'">';if(/^https?:\/\//i.test(m.url))return '<a class="material-link" href="'+e(m.url)+'" rel="noopener noreferrer" target="_blank">'+e(m.name||m.url)+'</a>';return '<span>'+e(m.name)+'</span>';}).join(' ');}
function openRecord(id){const r=dataset.find(v=>v.id===id);if(!r)return;
 openModal('人才詳情','<article class="detail"><div class="detail-identity">'+avatar(r)+'<div><h3>'+e(r.name||'未命名草稿')+'</h3><span class="detail-muted">'+e([r.company,r.job].filter(Boolean).join(' · '))+'</span></div><div class="actions">'+badge(r)+'</div></div>'+
 dl([['聯繫方式',r.contact],['語言',(r.languages||[]).join('、')],['主／副行業',[r.industry,r.secondaryIndustry].filter(Boolean).join(' ／ ')],['細分領域',r.specialty],['工作 / AI 年資',[r.years,r.aiYears].map(n=>n!==''&&n!=null?n+' 年':'—').join(' / ')],['授權選擇',['入庫','研討會聯絡','對外公開'].map((l,i)=>l+' '+(r.consents?.[['storage','seminar','public'][i]]?'同意':'未授權')).join(' · ')],['資料來源','已提交入庫']])+
 '<section><h3>最佳實踐 · '+r.cases.length+'</h3>'+r.cases.map(c=>'<details><summary>'+e(c.title||'未命名案例')+'</summary>'+dl([['經營環節',c.stage],['操作場景',c.scene],['原有痛點',c.pain],['解決工作流',c.workflow],['前後比較',[c.metric,[c.before,c.after].map(v=>v??'—').join(' → '),c.unit].filter(Boolean).join(' ')],['工具與來源',(c.tools||[]).map(t=>t.name+'（'+t.source+'）').join('、')],['效果',c.effects],['剩餘問題',c.remaining],['改造適配',c.adaptation],['自研產品化',c.product],['下一步',c.next],['本人貢獻',c.role]])+materials(c.materials)+'</details>').join('')+'</section>'+
 '<section><h3>未解決痛點 · '+r.pains.length+'</h3>'+r.pains.map(p=>'<details><summary>'+e(p.title||'未命名痛點')+'</summary>'+dl([['說明',p.description],['關聯案例',r.cases.find(c=>c.id===p.caseId)?.title||'獨立痛點']])+'</details>').join('')+'</section></article>');
}
function about(){openModal('資料使用說明','<article class="detail about"><h3>草稿與提交</h3><p>草稿保存在目前瀏覽器。提交時，人才資料、案例、痛點、授權選擇及補充材料會一併存入人才庫，並顯示收件編號。舊版在本機填寫的紀錄需重新確認授權後提交。</p><h3>誰能查看資料？</h3><p>訪客可直接填表。持有存取碼的人可以查閱及匯出已提交的紀錄，並查看行業報告。研討會邀請及站外發布案例摘要各有獨立授權。</p><h3>報告與評級</h3><p>報告依已提交紀錄彙總，成效數據由填表人提供。證書評級、真實性審核及商業化安排仍待確定。</p></article>');}
function render(){
  if(observer)observer.disconnect();
  navigation();
  if(view==='home')visitor();
  else if(adminState!=='ready')adminGate();
  else if(view==='admin')dashboard();
  else if(view==='people')catalog();
  else window.Reports.render(view);
}
function drawTerrain(){
 const canvas=$('terrain');if(!canvas)return;
 function draw(){const box=canvas.getBoundingClientRect(),w=box.width,h=box.height;if(!w||!h)return;const res=Math.min(devicePixelRatio||1,2);canvas.width=w*res;canvas.height=h*res;const ctx=canvas.getContext('2d');ctx.scale(res,res);
 ctx.fillStyle='#24354a';ctx.fillRect(0,0,w,h);ctx.strokeStyle='rgba(156,179,191,.105)';ctx.lineWidth=.65;for(let x=0;x<w;x+=24){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke();}for(let y=12;y<h;y+=24){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();}
 const height=(x,y)=>.88*Math.exp(-((x-.55)**2/.85+(y-.1)**2/.53))+.58*Math.exp(-((x+.85)**2/.5+(y+.17)**2/.38))+.31*Math.exp(-((x-1.32)**2/.45+(y+.85)**2/.52))+.12*Math.sin(2.8*x+1.7*y)*Math.exp(-(x*x+y*y)/3);
 const project=(x,y)=>[w*.54+(x*.8-y*.65)*w*.205,h*.76+(x*.30+y*.48)*h*.24-height(x,y)*h*.71];
 const mark=(x,y,c)=>{const [px,py]=project(x,y);ctx.strokeStyle=c;ctx.lineWidth=.9;ctx.beginPath();ctx.moveTo(px,py-2);ctx.lineTo(px,py-18);ctx.lineTo(px+7,py-23);ctx.lineTo(px+21,py-23);ctx.stroke();ctx.beginPath();ctx.arc(px,py,3,0,Math.PI*2);ctx.fillStyle='#f4b398';ctx.fill();ctx.beginPath();ctx.arc(px,py,5.8,0,Math.PI*2);ctx.stroke();};
 const n=36,span=4;for(let j=0;j<=n;j++){ctx.beginPath();for(let i=0;i<=n;i++){const [x,y]=project(-2+span*i/n,-2+span*j/n);if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);}ctx.strokeStyle=j%4===0?'rgba(166,190,203,.74)':'rgba(153,176,192,.50)';ctx.lineWidth=j%4===0?1:.77;ctx.stroke();}
 for(let i=0;i<=n;i++){ctx.beginPath();for(let j=0;j<=n;j++){const [x,y]=project(-2+span*i/n,-2+span*j/n);if(j)ctx.lineTo(x,y);else ctx.moveTo(x,y);}ctx.strokeStyle='rgba(144,168,187,.52)';ctx.lineWidth=.7;ctx.stroke();}
 mark(.58,.1,'#e7aa8d');mark(-1.0,-.15,'#d69f85');mark(1.2,.75,'#d6a489');
 }
 draw();observer=new ResizeObserver(draw);observer.observe(canvas.parentElement);
}
window.App={checkAccess,records:()=>view==='home'?drafts:dataset,save,uid:()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2),escape:e,close,toast,openModal,rerender:render,openRecord,go,icon};
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon,17));
document.addEventListener('click',ev=>{const el=ev.target.closest('button,a');if(!el)return;
 if(el.hasAttribute('data-new')){
   if(view==='home'){receipt=null;Intake.newRecord();}
   else{openNewForm=true;go('home');}
 }
 else if(el.hasAttribute('data-refresh') && view!=='home')loadAdmin();
 else if(el.hasAttribute('data-logout'))logout(el);
 else if(el.dataset.record)openRecord(el.dataset.record);
 else if(el.dataset.edit && view==='home')Intake.open(el.dataset.edit);
 else if(el.dataset.action==='about')about();
 else if(el.dataset.industry){industry=el.dataset.industry;search='';go('people');}
 else if(el.dataset.go||el.dataset.stat){if((el.dataset.go||el.dataset.stat)==='people'){industry='';search='';}go(el.dataset.go||el.dataset.stat);}
});
$('closeDialog').onclick=close;$('modal').addEventListener('cancel',ev=>{ev.preventDefault();close();});$('modal').addEventListener('click',ev=>{if(ev.target===$('modal')){const b=ev.target.getBoundingClientRect();if(ev.clientX<b.left||ev.clientX>b.right||ev.clientY<b.top||ev.clientY>b.bottom)close();}});
$('menubtn').onclick=()=>{const b=document.querySelector('.layout').classList.toggle('nav-open');$('menubtn').setAttribute('aria-expanded',String(b));};$('scrim').onclick=$('menubtn').onclick;
const sessionChannel=typeof BroadcastChannel==='function'?new BroadcastChannel('fieldnotes.admin.session'):null;
if(sessionChannel)sessionChannel.onmessage=ev=>{
  if(ev.data==='logout' && view!=='home'){forgetAdmin();adminState='signedout';render();}
};
// Recheck before exporting, and while a protected view is visible.
async function checkAccess(){
  if(view==='home'||adminState!=='ready')return false;
  const version=sessionVersion;
  try{
    const session=await cloud.request('/api/session');
    if(version!==sessionVersion)return false;
    if(session.authenticated)return true;
    forgetAdmin();adminState='signedout';
  }catch{
    if(version!==sessionVersion)return false;
    forgetAdmin();adminState='failed';adminError='無法確認存取權限。請重新連接後再查看紀錄。';
  }
  render();return false;
}
function checkVisibleSession(){if(!document.hidden)void checkAccess();}
document.addEventListener('visibilitychange',checkVisibleSession);
setInterval(checkVisibleSession,30000);
window.addEventListener('hashchange',route);
window.addEventListener('storage',ev=>{
  if(view==='home' && (!ev.key||ev.key===cloud.draftsKey)){refreshDrafts();render();}
});
window.addEventListener('pagehide',()=>{if(view!=='home'){forgetAdmin();$('view').replaceChildren();}});
window.addEventListener('pageshow',ev=>{if(ev.persisted)route();});
window.addEventListener('beforeunload',ev=>{if(window.Intake?.hasUnsavedChanges()){ev.preventDefault();ev.returnValue='';}});
route();
})();
