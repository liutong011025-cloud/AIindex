/* Local talent intake editor. The host provides the App persistence and modal API. */
(() => {
  'use strict';

  const sections = ['profile', 'cases', 'pains', 'consents'];
  const sectionNames = ['人才資料', '最佳實踐', '未解決痛點', '授權與提交'];
  const industries = ['教育', '金融', '零售', '醫療健康', '製造', '資訊科技', '專業服務', '媒體與創意', '物流與運輸', '餐飲與旅遊', '地產與建築', '公共服務'];
  const stages = ['研發與設計', '採購與供應', '生產與營運', '市場推廣', '銷售與商務', '客戶服務', '財務與行政', '人力資源', '教學與培訓', '數據分析'];
  const app = () => window.App;
  const uid = () => app().uid();
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  let session;

  function emptyCase() {
    return { id:uid(), title:'', stage:'', scene:'', pain:'', workflow:'', metric:'', before:'', after:'', unit:'', tools:[], effects:'', remaining:'', adaptation:'', product:'', next:'', role:'', materials:[] };
  }
  function blank() {
    const now = new Date().toISOString();
    return { id:uid(), status:'draft', name:'', company:'', job:'', contact:'', languages:[], industry:'', secondaryIndustry:'', specialty:'', years:'', aiYears:'', consents:{storage:false,seminar:false,public:false}, cases:[], pains:[], createdAt:now, updatedAt:now };
  }
  function style() {
    if (document.getElementById('intake-design')) return;
    const el = document.createElement('style');
    el.id = 'intake-design';
    el.textContent = `
    .it-editor{--it-ink:#202c3c;--it-muted:#627080;--it-line:#dfe4e7;--it-accent:#b74c36;color:var(--it-ink);font:14px/1.55 "Inter","Microsoft JhengHei",sans-serif;min-width:0}
    .it-editor *{box-sizing:border-box}.it-editor button,.it-editor input,.it-editor select,.it-editor textarea{font:inherit}
    .it-editor button{cursor:pointer;color:inherit}.it-tabs{display:flex;gap:3px;padding:4px;border:1px solid var(--it-line);border-radius:12px;background:#f4f5f5;overflow-x:auto}
    .it-tab{flex:1;white-space:nowrap;background:transparent;border:0;padding:9px 8px;color:var(--it-muted);border-radius:8px;font-weight:600!important}
    .it-tab[aria-current=step]{background:#fff;box-shadow:0 1px 4px #26344524;color:var(--it-ink)}.it-num{font:11px/1.25 "IBM Plex Mono",monospace;color:var(--it-muted);margin-right:5px}
    .it-tab[aria-current=step] .it-num{color:var(--it-accent)}.it-pane{padding:23px 1px 12px}.it-pane h3,.it-pane h4{color:var(--it-ink);margin:0}.it-pane h3{font-size:21px;font-weight:740;letter-spacing:-.04em}
    .it-desc,.it-hint{color:var(--it-muted);margin:4px 0 16px}.it-hint{font-size:12px;margin:4px 0}
    .it-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px 16px}.it-field{display:flex;flex-direction:column;align-items:stretch;gap:5px;color:var(--it-ink);font-size:13px;font-weight:600;min-width:0}
    .it-field input,.it-field textarea,.it-field select{width:100%;min-width:0;background:white;color:var(--it-ink);border:1px solid #cfd6dc;border-radius:7px;padding:9px 11px;min-height:40px;font-size:14px;line-height:1.55;font-weight:400}
    .it-field textarea{resize:vertical;min-height:76px}.it-field :is(input,textarea)::placeholder{color:#788492}.it-editor :focus-visible{outline:2px solid #b7533e;outline-offset:2px}
    .it-wide{grid-column:1/-1}.it-required{color:#a74432}.it-langs,.it-controls{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.it-langs label{display:flex;align-items:center;gap:5px;border:1px solid var(--it-line);padding:6px 10px;border-radius:6px;color:var(--it-ink);font-weight:500;cursor:pointer}
    .it-editor input[type=checkbox]{accent-color:var(--it-ink);min-height:auto;width:16px;height:16px;margin:0;flex:0 0 auto}
    .it-foot{border-top:1px solid var(--it-line);padding:14px 0 0;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
    .it-btn,.it-action,.it-icon{border:1px solid #d5dbe0;border-radius:7px;background:white;padding:8px 13px;font-weight:600!important;line-height:1.45!important}
    .it-btn:hover,.it-action:hover,.it-icon:hover{background:#f6f7f7}.it-primary{background:var(--it-ink);color:white!important;border-color:var(--it-ink)}.it-primary:hover{background:#364558}.it-action{font-size:12px!important;padding:6px 10px}
    .it-remove{font-size:12px!important;color:#8f4c42!important}.it-group{border:0;border-top:1px solid var(--it-line);padding:15px 0 0;margin:18px 0 0;min-width:0}
    .it-group>h4{font-size:15px;letter-spacing:-.02em;margin:0 0 10px}.it-strip{display:flex;align-items:stretch;overflow-x:auto;gap:8px;padding:3px 2px 9px;scrollbar-width:thin}
    .it-case-card{flex:0 0 167px;min-width:0;display:grid;gap:3px;text-align:left;border:1px solid var(--it-line);border-radius:9px;background:#fff;padding:10px 12px}
    .it-case-card[aria-pressed=true]{border-color:#b85d47;background:#fdf5f1;box-shadow:inset 3px 0 #c86a50}.it-case-card small{font:11px/1.5 "IBM Plex Mono","Microsoft JhengHei",sans-serif;color:var(--it-muted)}
    .it-case-card b{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:14px}.it-add-card{flex:0 0 105px;border:1px dashed #aeb8c1;background:#fafafa;border-radius:9px;padding:10px;min-height:52px}
    .it-tools{display:grid;gap:8px}.it-tool{display:grid;grid-template-columns:minmax(80px,1fr) minmax(76px,.5fr) auto;align-items:end;gap:8px}.it-metrics{display:grid;grid-template-columns:1.2fr 1fr 1fr .8fr;gap:8px}
    .it-line{display:flex;align-items:center;justify-content:space-between;gap:8px}.it-row-pain,.it-permit{border:1px solid var(--it-line);padding:14px;border-radius:9px;margin:0 0 10px;background:#fff}
    .it-row-pain>.it-line{margin-bottom:10px}.it-permit{display:flex;align-items:flex-start;gap:11px;cursor:pointer}.it-permit input{margin-top:3px!important}.it-permit span{display:block}.it-permit small{display:block;color:var(--it-muted);margin-top:3px}
    .it-no-items{border:1px dashed #cfd5da;background:#fafbfb;text-align:center;border-radius:9px;padding:24px 12px;margin:12px 0;color:var(--it-muted)}
    .it-files{display:grid;gap:6px}.it-file{min-width:0;display:flex;align-items:center;gap:9px}.it-file span{overflow-wrap:anywhere;flex:1}.it-file img{max-width:55px;max-height:40px;border-radius:4px;object-fit:contain}.it-file input{max-width:100%}
    .it-alert{margin:0 0 10px;padding:9px 11px;border-radius:7px;color:#8d3426;background:#fff1ec}.it-alert:empty{display:none}
    .it-review{display:flex;align-items:center;flex-wrap:wrap;gap:7px 13px;background:#f3f5f5;padding:12px 14px;border-radius:8px;margin:13px 0 15px}.it-review span{font-size:13px;color:var(--it-muted)}
    .it-upload input{width:1px;height:1px;opacity:0;position:absolute}.it-upload{position:relative;cursor:pointer}.it-upload:focus-within{outline:2px solid #b7533e}
    .it-shortcuts{font-size:11px;color:var(--it-muted);margin-top:10px}.it-editor kbd{font-family:inherit;background:#f4f5f5;border:1px solid #d9dfe2;border-radius:3px;padding:0 3px}
    @media(max-width:620px){.it-grid,.it-tool{grid-template-columns:1fr 1fr}.it-metrics{grid-template-columns:1fr 1fr}.it-num{display:none}.it-tab{padding:8px 6px;font-size:12px!important}.it-pane{padding-top:17px}.it-tab:first-child{margin-left:0}.it-foot{position:static}}
    @media(max-width:440px){.it-grid{grid-template-columns:minmax(0,1fr)}.it-btn{padding:8px 9px;font-size:13px!important}.it-foot{align-items:flex-start}.it-tab{font-size:11px!important;padding:8px 3px}}
    `;
    document.head.append(el);
  }

  function open(id, focusSection = 'profile') {
    const record = id && app().records().find(r => r.id === id);
    if (id && !record) return app().toast('找不到這份人才紀錄。');
    const data = record ? JSON.parse(JSON.stringify(record)) : blank();
    data.cases ||= []; data.pains ||= []; data.languages ||= [];
    data.consents = { storage:false, seminar:false, public:false, ...data.consents };
    data.cases.forEach(c => { c.tools ||= []; c.materials ||= []; });
    style();
    const container = app().openModal(record ? '編輯人才紀錄' : '新增人才紀錄', '<div class="it-editor"></div>');
    const root = container.querySelector('.it-editor') || container;
    session = { data, root, section:Math.max(0,sections.indexOf(focusSection)), active:0, dirty:false, loading:false, saving:false, error:'' };
    root.addEventListener('input', update);
    root.addEventListener('change', change);
    root.addEventListener('click', click);
    root.addEventListener('keydown', shortcuts);
    paint();
  }
  function options(items, current) {
    return items.map(([v,l]) => '<option value="'+escape(v)+'"'+(v === current?' selected':'')+'>'+escape(l)+'</option>').join('');
  }
  function field(label, key, obj, settings={}) {
    const { scope='record', wide=false, placeholder='', type='text', required=false, list='', ix=null, choices=null } = settings;
    const attrs = ' data-it-field="'+key+'" data-scope="'+scope+'"'+(ix===null?'':' data-ix="'+ix+'"')+' aria-label="'+escape(label)+'"'+(required?' aria-required="true"':'');
    const value = escape(obj[key]);
    const hint = placeholder ? ' placeholder="'+escape(placeholder)+'"' : '';
    let control;
    if (choices) control = '<select'+attrs+'>'+options(choices,obj[key])+'</select>';
    else if (type==='area') control='<textarea rows="2"'+attrs+hint+'>'+value+'</textarea>';
    else control = '<input type="'+type+'"'+attrs+hint+' value="'+value+'"'+(list?' list="'+list+'"':'')+(type==='number'?' min="0" step="0.1"':'')+'>';
    return '<label class="it-field'+(wide?' it-wide':'')+'"><span>'+label+(required?' <b class="it-required">*</b>':'')+'</span>'+control+'</label>';
  }
  function group(title, html) {return '<section class="it-group"><h4>'+title+'</h4>'+html+'</section>';}
  function action(cmd,txt,extra='',attrs='') {return '<button type="button" class="it-action '+extra+'" data-action="'+cmd+'" '+attrs+'>'+txt+'</button>';}
  function profile() {
    const r=session.data;
    const languages=['中文','英文','粵語',...r.languages.filter(l=>!['中文','英文','粵語'].includes(l))];
    const langs=languages.map(l=>'<label><input type="checkbox" data-language="'+escape(l)+'"'+(r.languages.includes(l)?' checked':'')+'>'+escape(l)+'</label>').join('');
    return '<h3>人才資料</h3><p class="it-desc">記錄專家的聯絡方式與行業背景。<span class="it-required">*</span> 為提交時必填。</p><div class="it-grid">'+
      field('姓名','name',r,{required:true,placeholder:'輸入姓名'})+field('聯繫方式','contact',r,{placeholder:'電郵、電話或其他聯絡方式'})+
      field('公司／機構','company',r,{placeholder:'公司或機構名稱'})+field('職位','job',r,{placeholder:'例如：營運經理'})+
      '<div class="it-field it-wide"><span>工作語言</span><div class="it-langs">'+langs+'</div></div></div>'+
      group('行業與年資','<div class="it-grid">'+field('主要行業','industry',r,{list:'it-industries',required:true,placeholder:'選擇或輸入行業'})+
      field('副行業','secondaryIndustry',r,{list:'it-industries',placeholder:'選擇或輸入行業'})+field('細分領域','specialty',r,{wide:true,placeholder:'例如：保險理賠、供應鏈管理'})+
      field('工作年資（年）','years',r,{type:'number',placeholder:'例如：8'})+field('AI 相關工作年資（年）','aiYears',r,{type:'number',placeholder:'例如：2.5'})+'</div>')+
      '<datalist id="it-industries">'+[...new Set([...app().records().flatMap(row=>[row.industry,row.secondaryIndustry]).filter(Boolean),...industries])].map(v=>'<option value="'+escape(v)+'"></option>').join('')+'</datalist>';
  }
  function caseBody(c) {
    const f=(label,key,settings={})=>field(label,key,c,{scope:'case',...settings});
    const toolRows=c.tools.map((t,i)=>'<div class="it-tool">'+
      field('工具名稱','name',t,{scope:'tool',ix:i,placeholder:'例如：Copilot'})+
      field('工具來源','source',t,{scope:'tool',ix:i,choices:[['','請選擇'],['官方','官方'],['第三方','第三方'],['自研','自研'],...(!t.source||['官方','第三方','自研'].includes(t.source)?[]:[[t.source,t.source]])]})+
      action('delete-tool','移除','it-remove','data-ix="'+i+'" aria-label="移除工具 '+(i+1)+'"')+'</div>').join('');
    const materials=c.materials.map((m,i)=>'<div class="it-file">'+(safeImage(m.url)?'<img src="'+escape(m.url)+'" alt="附件縮圖">':'')+
      '<span>'+escape(m.name || m.url || '材料連結')+'</span>'+action('delete-file','移除','it-remove','data-ix="'+i+'"')+'</div>').join('');
    return '<div class="it-grid">'+f('案例名稱','title',{wide:true,required:true,placeholder:'例如：用 AI 比對客戶來函與理賠條款'})+
      f('經營環節','stage',{list:'it-stages',placeholder:'選擇或輸入環節'})+f('操作場景','scene',{placeholder:'例如：客服回覆、理賠審核'})+
      f('原有痛點','pain',{type:'area',wide:true,placeholder:'原本的流程遇到什麼困難？'})+f('解決過程／工作流','workflow',{type:'area',wide:true,placeholder:'說明輸入資料、操作步驟及人工覆核環節'})+'</div>'+
      group('前後數據比較','<div class="it-metrics">'+f('指標','metric',{placeholder:'單宗處理時間'})+f('導入前','before',{placeholder:'45'})+f('導入後','after',{placeholder:'12'})+f('單位','unit',{placeholder:'分鐘'})+'</div>')+
      group('AI 工具及來源','<div class="it-tools">'+toolRows+'<div>'+action('add-tool','＋ 新增工具')+'</div></div>')+
      group('成效與延伸應用','<div class="it-grid">'+f('實際效果','effects',{type:'area'})+f('剩餘問題','remaining',{type:'area'})+
      f('改造與適配','adaptation',{type:'area',placeholder:'其他行業或企業如何採用？'})+f('自研產品化構想','product',{type:'area',placeholder:'如仍屬構思，可註明待驗證'})+
      f('下一步','next',{type:'area'})+f('本人角色及貢獻','role',{type:'area'})+'</div>')+
      group('補充材料／圖片','<div class="it-files">'+materials+'<div class="it-controls"><label class="it-action it-upload">＋ 加入圖片<input type="file" data-upload multiple accept="image/png,image/jpeg,image/webp,image/gif" aria-label="加入圖片"></label>'+
      action('add-url','＋ 材料連結')+'</div><small class="it-hint">圖片將隨紀錄提交，每張上限 600 KB，整份紀錄上限 3.5 MiB。較大的檔案可填寫連結。</small><div class="it-link-entry" hidden><label class="it-field">材料網址<input type="url" data-new-url placeholder="https://"></label>'+
      action('confirm-url','加入連結')+'</div></div>')+
      '<div class="it-group">'+action('delete-case','移除此案例','it-remove')+'</div><datalist id="it-stages">'+stages.map(v=>'<option value="'+v+'"></option>').join('')+'</datalist>';
  }
  function safeImage(url) {return /^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(url||'');}
  function cases() {
    const {data:r,active}=session;
    return '<h3>最佳實踐</h3><p class="it-desc">每項實踐獨立成卡，點選卡片即可切換編輯。</p><div class="it-strip" aria-label="實踐卡片">'+r.cases.map((c,i)=>'<button type="button" class="it-case-card" data-action="select-case" data-ix="'+i+'" aria-pressed="'+(i===active)+'"><small>案例 '+String(i+1).padStart(2,'0')+'</small><b>'+escape(c.title||'未命名案例')+'</b></button>').join('')+
      '<button type="button" class="it-add-card" data-action="add-case">＋ 新增案例</button></div>'+
      (r.cases.length?caseBody(r.cases[active]):'<div class="it-no-items">新增第一個案例，記錄 AI 如何應用於實際工作。</div>')+
      '<div class="it-shortcuts"><kbd>Alt</kbd> + <kbd>N</kbd> 新增案例　<kbd>Alt</kbd> + <kbd>←</kbd> / <kbd>→</kbd> 切換案例</div>';
  }
  function pains() {
    const r=session.data;
    return '<h3>未解決痛點</h3><p class="it-desc">每個痛點可獨立記錄，也可關聯一項最佳實踐。</p>'+
      r.pains.map((p,i)=>'<section class="it-row-pain"><div class="it-line"><strong>痛點 '+String(i+1).padStart(2,'0')+'</strong>'+action('delete-pain','移除','it-remove','data-ix="'+i+'"')+'</div><div class="it-grid">'+
        field('痛點名稱','title',p,{scope:'pain',ix:i,required:true,placeholder:'例如：非標準文件難以辨識'})+
        field('關聯案例','caseId',p,{scope:'pain',ix:i,choices:[['','獨立痛點'],...r.cases.map((c,j)=>[c.id,c.title||'未命名案例 '+(j+1)])]})+
        field('問題描述','description',p,{scope:'pain',ix:i,wide:true,type:'area',placeholder:'說明發生場景、受影響對象及目前的限制'})+'</div></section>').join('')+
      (!r.pains.length?'<div class="it-no-items">尚未記錄未解決痛點。</div>':'')+action('add-pain','＋ 新增痛點');
  }
  function consents() {
    const r=session.data;
    const permission=(key,label,info)=>'<label class="it-permit"><input type="checkbox" data-consent="'+key+'"'+(r.consents[key]?' checked':'')+'><span><strong>'+label+'</strong><small>'+info+'</small></span></label>';
    return '<h3>授權與提交</h3><p class="it-desc">請逐項確認資料用途。提交後，任何取得本站網址的人都可查閱及下載整份紀錄。</p>'+
      '<div class="it-review"><b>'+escape(r.name||'未填姓名')+'</b><span>'+escape(r.industry||'未填主要行業')+'</span><span>'+r.cases.length+' 個案例</span><span>'+r.pains.length+' 個痛點</span></div>'+
      permission('storage','同意入庫，並開放本站訪客查閱及匯出整份紀錄 <b class="it-required">*</b>','範圍包含姓名、公司與職位、聯繫方式、語言與年資、案例、未解決痛點、補充材料（圖片及連結）與授權選擇。任何開啟本站的人都可查閱及匯出。')+
      permission('seminar','願意接受研討會邀請','可透過所填聯繫方式聯絡我，討論研討會參與安排。')+
      permission('public','另行同意主辦方在本站以外發布案例摘要','授權主辦方將案例摘要用於站外報告或活動。這是獨立於本站查閱及匯出的選擇。')+
      '<p class="it-hint">草稿留在目前瀏覽器。取得收件編號即代表本次資料已提交入庫。</p>';
  }
  function paint(focusField, focusIx) {
    const s=session;
    const tabs=sections.map((key,i)=>'<button type="button" class="it-tab" data-action="tab" data-ix="'+i+'"'+(i===s.section?' aria-current="step"':'')+'><span class="it-num">0'+(i+1)+'</span>'+sectionNames[i]+'</button>').join('');
    const footer='<div class="it-foot"><button type="button" class="it-btn" data-action="save">儲存草稿</button><div class="it-controls">'+(s.section>0?'<button type="button" class="it-btn" data-action="back">上一步</button>':'')+
      '<button type="button" class="it-btn it-primary" data-action="'+(s.section===3?'submit':'next')+'">'+(s.section===3?'提交人才紀錄':'下一步 →')+'</button></div></div>'+
      '<div class="it-shortcuts"><kbd>Ctrl</kbd> / <kbd>⌘</kbd> + <kbd>S</kbd> 儲存草稿</div>';
    s.root.innerHTML='<nav class="it-tabs" aria-label="表單章節">'+tabs+'</nav><div class="it-pane">'+[profile,cases,pains,consents][s.section]()+'</div><div class="it-alert" role="alert">'+escape(s.error)+'</div>'+footer;
    if(s.section===1) s.root.querySelector('.it-case-card[aria-pressed="true"]')?.scrollIntoView({block:'nearest',inline:'nearest'});
    if(focusField) {
      const target=s.root.querySelector('[data-it-field="'+focusField+'"]'+(focusIx===undefined?'':'[data-ix="'+focusIx+'"]')) || s.root.querySelector('[data-consent="'+focusField+'"]');
      target?.focus();
    }
  }
  function setError(msg) {
    session.error=msg;
    const el=session.root.querySelector('.it-alert');
    if(el){el.textContent=msg;if(msg)el.scrollIntoView({block:'nearest'});}
  }
  function update(ev) {
    const t=ev.target,s=session;if(!s.root.contains(t))return;
    const c=s.data.cases[s.active];
    if(t.dataset.consent) s.data.consents[t.dataset.consent]=t.checked;
    else if(t.dataset.language) {
      const v=t.dataset.language;
      s.data.languages=s.data.languages.filter(l=>l!==v);
      if(t.checked)s.data.languages.push(v);
    } else if(t.dataset.itField) {
      const obj=({record:s.data,case:c,pain:s.data.pains[t.dataset.ix],tool:c?.tools[t.dataset.ix]})[t.dataset.scope];
      if(!obj)return;
      obj[t.dataset.itField]=t.value;
      if(t.dataset.scope==='case'&&t.dataset.itField==='title')s.root.querySelector('.it-case-card[aria-pressed="true"] b').textContent=t.value||'未命名案例';
    } else return;
    s.dirty=true;
    if(s.error)setError('');
  }
  async function change(ev) {
    if(!ev.target.matches('[data-upload]')){update(ev);return;}
    const input=ev.target,s=session,c=s.data.cases[s.active],files=Array.from(input.files);
    if(!files.length || !c)return;
    const tooBig=files.find(f=>f.size>600*1024||!/^image\/(jpeg|png|gif|webp)$/i.test(f.type));
    if(tooBig){setError('請使用 600 KB 以內的 PNG、JPEG、GIF 或 WebP 圖片。');input.value='';return;}
    s.loading=true;
    try {
      const materials=await Promise.all(files.map(f=>new Promise((res,rej)=>{
        const reader=new FileReader();reader.onload=()=>res({name:f.name,url:reader.result});reader.onerror=rej;reader.readAsDataURL(f);
      })));
      if(session!==s||!s.root.isConnected)return;
      c.materials.push(...materials);s.dirty=true;s.error='';paint();
    } catch {if(session===s)setError('無法讀取圖片，請重新選擇檔案。');}
    finally{s.loading=false;}
  }
  function addCase() {
    session.data.cases.push(emptyCase());session.active=session.data.cases.length-1;session.section=1;session.dirty=true;session.error='';paint('title');
  }
  function selectSection(ix) {
    session.section=Math.max(0,Math.min(3,ix));session.error='';paint();
    session.root.querySelector('.it-tab[aria-current="step"]').focus({preventScroll:true});
    session.root.scrollIntoView({block:'start'});
  }
  function click(ev) {
    const b=ev.target.closest('[data-action]');if(!b||!session.root.contains(b))return;
    const cmd=b.dataset.action,ix=Number(b.dataset.ix),s=session,r=s.data,c=r.cases[s.active];
    if(s.loading || s.saving)return;
    if(cmd==='tab')return selectSection(ix);
    if(cmd==='next'||cmd==='back')return selectSection(s.section+(cmd==='next'?1:-1));
    if(cmd==='save'||cmd==='submit')return persist(cmd==='submit');
    if(cmd==='add-case')return addCase();
    if(cmd==='select-case'){s.active=ix;s.error='';paint();s.root.querySelector('.it-case-card[aria-pressed="true"]').focus();return;}
    if(cmd==='add-url'){const entry=s.root.querySelector('.it-link-entry');entry.hidden=false;entry.querySelector('input').focus();return;}
    if(cmd==='confirm-url'){
      const input=s.root.querySelector('[data-new-url]');let url;
      try{url=new URL(input.value.trim());if(!['https:','http:'].includes(url.protocol))throw Error();}catch{setError('請輸入以 https:// 或 http:// 開頭的材料網址。');input.focus();return;}
      c.materials.push({name:url.href,url:url.href});
    }
    if(cmd==='delete-case') {
      if(!confirm('移除此案例？已關聯的痛點會保留為獨立痛點。'))return;
      r.pains.forEach(p=>{if(p.caseId===c.id)p.caseId='';});
      r.cases.splice(s.active,1);s.active=Math.max(0,Math.min(s.active,r.cases.length-1));
    }
    if(cmd==='add-pain'){r.pains.push({id:uid(),title:'',description:'',caseId:''});s.dirty=true;s.error='';paint('title',r.pains.length-1);return;}
    if(cmd==='delete-pain'){if(!confirm('移除此痛點？'))return;r.pains.splice(ix,1);}
    if(cmd==='add-tool'){c.tools.push({name:'',source:''});s.dirty=true;s.error='';paint('name',c.tools.length-1);return;}
    if(cmd==='delete-tool')c.tools.splice(ix,1);
    if(cmd==='delete-file')c.materials.splice(ix,1);
    s.dirty=true;s.error='';paint();
  }
  function shortcuts(ev) {
    if(ev.isComposing||session.loading||session.saving)return;
    const k=ev.key.toLowerCase(), s=session;
    if((ev.ctrlKey||ev.metaKey)&&k==='s'){ev.preventDefault();persist(false);return;}
    if(!ev.altKey||s.section!==1)return;
    if(k==='n'){ev.preventDefault();addCase();}
    if(['arrowleft','arrowright'].includes(k)&&s.data.cases.length) {
      ev.preventDefault();s.active=(s.active+(k==='arrowright'?1:-1)+s.data.cases.length)%s.data.cases.length;paint('title');
    }
  }
  function validation() {
    const r=session.data;
    if(!String(r.name??'').trim())return [0,'name','請填寫人才姓名。'];
    if(!String(r.industry??'').trim())return [0,'industry','請填寫主要行業。'];
    for(const key of ['years','aiYears'])if(r[key]!==''&&r[key]!=null&&(!Number.isFinite(Number(r[key]))||Number(r[key])<0))return [0,key,'年資必須為零或正數。'];
    for(const [i,c] of r.cases.entries()) {
      if(!String(c.title??'').trim()){session.active=i;return [1,'title','請填寫案例 '+(i+1)+' 的名稱，或移除空白案例。'];}
      const t=c.tools.findIndex(tool=>!String(tool.name??'').trim()||!tool.source);
      if(t>=0){session.active=i;return [1,c.tools[t].name?'source':'name','請補上工具名稱及來源，或移除空白工具。',t];}
    }
    const p=r.pains.findIndex(p=>!String(p.title??'').trim());
    if(p>=0)return [2,'title','請填寫痛點 '+(p+1)+' 的名稱，或移除空白痛點。',p];
    if(!r.consents.storage)return [3,'storage','提交前，請確認是否同意人才資料入庫。'];
    return null;
  }
  async function persist(submit) {
    const s=session;if(s.saving||s.loading)return;
    if(submit) {
      const issue=validation();if(issue){s.section=issue[0];s.error=issue[2];paint(issue[1],issue[3]);app().toast(issue[2]);return;}
    }
    s.saving=true;
    const controls=[...s.root.querySelectorAll('button,input,select,textarea')].filter(el=>!el.disabled);
    controls.forEach(el=>el.disabled=true);
    s.root.setAttribute('aria-busy','true');
    const primary=s.root.querySelector(submit?'[data-action=submit]':'[data-action=save]');
    const originalLabel=primary?.textContent;
    if(primary)primary.textContent=submit?'提交中…':'儲存中…';
    try{
      const snapshot=JSON.parse(JSON.stringify(s.data));
      snapshot.updatedAt=new Date().toISOString();snapshot.status=submit?'submitted':'draft';
      if(submit)snapshot.accessNoticeVersion='domain-open-v1';
      for(const key of ['years','aiYears'])if(snapshot[key]!==''&&snapshot[key]!=null&&Number.isFinite(Number(snapshot[key])))snapshot[key]=Number(snapshot[key]);
      const result=await app().save(snapshot);
      if(result===false)throw Error('save');
      s.dirty=false;s.saving=false;app().close();app().rerender();app().toast(submit?'已收到你提交的人才紀錄。':'草稿已儲存在這部裝置。');
    }catch(error){setError(error.message||'未能儲存，請稍後重試。');}
    finally{
      s.saving=false;s.root.removeAttribute('aria-busy');
      controls.forEach(el=>el.disabled=false);
      if(primary)primary.textContent=originalLabel;
    }
  }
  window.Intake={open,newRecord:()=>open(),isSaving:()=>Boolean(session?.root.isConnected&&session.saving),hasUnsavedChanges:()=>Boolean(session?.root.isConnected&&session.dirty)};
})();
