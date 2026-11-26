(() => {
  'use strict';

  const app = () => window.App;
  const esc = value => app().escape(String(value ?? ''));
  const list = value => Array.isArray(value) ? value : [];
  const label = value => String(value ?? '').trim() || '未填寫';
  const icon = (name, size = 18) => app().icon?.(name, size) || '';
  const unique = values => [...new Set(values.map(value => String(value ?? '').trim()).filter(Boolean))].sort((a,b) => a.localeCompare(b, 'zh-Hant'));
  const submitted = record => record.status === 'submitted';
  const statusText = record => submitted(record) ? '已提交' : '草稿';
  const owners = records => unique(records.map(record => record.id)).length;
  const casesOf = records => records.flatMap(person => list(person.cases).map(item => ({person, item})));
  const painsOf = records => records.flatMap(person => list(person.pains).map(item => ({person, item})));
  const allRecords = () => list(app().records());
  const caseFor = (person, item) => item.caseId ? list(person.cases).find(c => c.id === item.caseId) : null;
  const toolNames = item => unique(list(item?.tools).map(tool => tool.name));
  const showTools = item => list(item?.tools).filter(tool => tool.name).map(tool => tool.name + (tool.source ? '（' + tool.source + '）' : '')).join('、');
  const grouped = {industry:'主行業', scene:'場景', tool:'工具', pain:'痛點'};
  const titles = {cases:'最佳實踐', pains:'未解決痛點', report:'行業報告', export:'匯出資料'};
  const intros = {cases:'按人才、行業、場景及工具查閱實踐紀錄。', pains:'查閱待解決的行業問題及其關聯案例。', report:'依已提交的人才及案例，即時整理樣本概況。', export:'選擇檔案格式，下載已提交的雲端紀錄。'};
  const blankQuery = () => ({q:'',industry:'',scene:'',tool:'',relation:''});
  let query = blankQuery(), reportIndustry = '', groupBy = 'industry';

  function styles() {
    if (document.getElementById('report-view-style')) return;
    const css = document.createElement('style');
    css.id = 'report-view-style';
    css.textContent = `
      .rv,.rv-modal {--ri:#182d34;--rm:#627276;--rb:#dce2df;--rw:#fff;--ra:#c8533b;--rp:#fcf0e9;--rf:#f6f8f5;color:var(--ri);font:inherit;line-height:1.55;min-width:0}
      .rv *,.rv-modal *{box-sizing:border-box}.rv h1,.rv h2,.rv h3,.rv p,.rv-modal h3,.rv-modal p{margin:0}
      .rv button,.rv input,.rv select,.rv-modal button,.rv-modal select{font:inherit}
      .rv button,.rv-modal button{cursor:pointer}
      .rv-head{display:flex;align-items:center;justify-content:space-between;gap:20px;margin-bottom:24px}.rv-head h1{font-size:clamp(27px,3.4vw,39px);line-height:1.28;letter-spacing:-.045em;font-weight:780}.rv-head p,.rv-sub{color:var(--rm);font-size:14px;margin-top:7px}
      .rv-action,.rv-main,.rv-link,.rv-group button,.rv-clear{border:0;text-align:center;display:inline-flex;align-items:center;justify-content:center;gap:7px;border-radius:8px;white-space:nowrap;line-height:1.4}
      .rv .rv-action,.rv-modal .rv-action{background:white;border:1px solid var(--rb);padding:9px 13px;color:var(--ri);font-size:13px;font-weight:650}
      .rv .rv-main,.rv-modal .rv-main{padding:10px 15px;background:var(--ri);color:white;font-size:14px;font-weight:650;border:0}.rv-action:hover,.rv-main:hover{filter:brightness(.95)}
      .rv .rv-main:disabled,.rv-modal .rv-main:disabled{opacity:.45;cursor:default}
      .rv .rv-link,.rv-modal .rv-link,.rv .rv-clear{background:transparent;color:var(--ra);font-size:13px;font-weight:680;padding:5px 0;text-decoration:none}.rv .rv-link:hover,.rv-modal .rv-link:hover{text-decoration:underline}
      .rv-grid-head{display:flex;gap:12px;align-items:center;justify-content:space-between;margin-bottom:17px}.rv-grid-head h2,.rv-box h2{font-size:18px;letter-spacing:-.025em;font-weight:720}.rv-grid-head h2 small{font-size:12px;color:var(--rm);font-weight:550;margin-left:8px;letter-spacing:0}
      .rv-box{border:1px solid var(--rb);background:var(--rw);border-radius:15px;padding:22px;min-width:0}.rv-box+.rv-box{margin-top:16px}
      .rv-control{display:flex;flex-wrap:wrap;gap:11px;align-items:end;margin-bottom:20px}
      .rv-control label,.rv-modal .rv-select,.rv .rv-select{display:flex;flex-direction:column;gap:5px;min-width:0;font-size:12px;color:var(--rm);font-weight:630}.rv-control .rv-search{flex:2 1 210px}.rv-control label:not(.rv-search){flex:1 1 90px}
      .rv input,.rv select,.rv-modal select{max-width:100%;min-width:0;border:1px solid var(--rb);background:#fff;border-radius:7px;height:39px;padding:0 10px;font-size:13px;color:var(--ri)}.rv input::placeholder{color:#778385}.rv :focus-visible,.rv-modal :focus-visible{outline:2px solid var(--ra);outline-offset:2px}
      .rv-list{display:grid;gap:0}.rv-row{display:grid;grid-template-columns:minmax(180px,1fr) minmax(110px,21%) 87px;gap:15px;align-items:center;padding:17px 0;border-top:1px solid var(--rb)}
      .rv-row h3{font-size:16px;font-weight:700;overflow-wrap:anywhere}.rv-row p{font-size:13px;color:var(--rm);margin-top:4px;overflow-wrap:anywhere}.rv-row .rv-crumb{font-size:12px;margin-top:6px}.rv-tags{display:flex;gap:5px;flex-wrap:wrap;margin-top:7px}.rv-tag{display:inline-flex;align-items:center;font-size:11px;font-weight:620;color:#4d625d;line-height:1.45;border-radius:4px;padding:3px 7px;background:#edf3ee;overflow-wrap:anywhere;max-width:100%}.rv-tag.warm{background:var(--rp);color:#9c4631}.rv .rv-person{text-align:left;color:var(--ri);padding:0;background:transparent;border:0;text-decoration:underline;text-underline-offset:3px;text-decoration-color:#bcc6c1;font-weight:600;font-size:13px;overflow-wrap:anywhere}
      .rv-empty{text-align:center;background:var(--rf);border:1px dashed var(--rb);padding:34px 12px;border-radius:10px;color:var(--rm);font-size:14px}
      .rv-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:18px 0}.rv-stat{border:1px solid var(--rb);background:var(--rw);border-radius:12px;padding:16px}.rv-stat span{font-size:13px;color:var(--rm)}.rv-stat strong{display:block;font:700 33px/1.35 'DM Sans',sans-serif;letter-spacing:-.06em;color:var(--ri)}
      .rv-group{display:flex;flex-wrap:wrap;gap:4px;margin:15px 0}.rv-group button{font-size:12px;padding:7px 12px;background:var(--rf);color:var(--rm);border:1px solid transparent}.rv-group button[aria-pressed=true]{background:var(--rp);color:#9d442f;border-color:#f1cbbf}.rv-tablewrap{overflow:auto}.rv-table{width:100%;border-collapse:collapse;font-size:13px}.rv-table th,.rv-table td{text-align:right;border-top:1px solid var(--rb);padding:10px 6px;white-space:nowrap}.rv-table th{font-size:12px;color:var(--rm);font-weight:600}.rv-table th:first-child,.rv-table td:first-child{text-align:left;max-width:320px;white-space:normal;overflow-wrap:anywhere}
      .rv-summary{background:var(--ri);border-radius:14px;color:white;padding:20px 24px}.rv-summary h2{font-size:18px;margin:0 0 6px;color:white}.rv-summary p{font-size:14px;color:#e5eeea}
      .rv-notes{margin:17px 0 0;font-size:12px;line-height:1.6;color:var(--rm)}.rv-mini{list-style:none;padding:0;margin:8px 0 0}.rv-mini li{padding:11px 0;border-top:1px solid var(--rb);font-size:14px}.rv-mini li small{display:block;color:var(--rm);font-size:12px}.rv-modal .rv-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:14px 0}.rv-fields div{border:1px solid var(--rb);border-radius:9px;padding:10px 12px;overflow-wrap:anywhere}.rv-fields dt{color:var(--rm);font-size:12px;margin-bottom:4px}.rv-fields dd{margin:0;font-size:14px;white-space:pre-wrap}.rv-full{grid-column:1/-1}.rv-footer{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;margin-top:16px}
      .rv-export{display:grid;gap:12px}.rv-export .rv-fmt{display:flex;align-items:flex-start;gap:11px;padding:13px 15px;border:1px solid var(--rb);border-radius:10px;cursor:pointer}.rv-fmt:has(input:checked){border-color:var(--ra);background:var(--rp)}.rv-export input[type=radio]{width:16px;height:16px;margin:4px 0;accent-color:var(--ra)}.rv-fmt strong{font-size:14px;display:block}.rv-fmt small{color:var(--rm);font-size:12px}.rv-export .rv-select{max-width:320px}.rv-download-note{font-size:12px;color:var(--rm);line-height:1.65}.rv-modal a{color:var(--ra)}
      @media(max-width:720px){.rv-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.rv-box{padding:15px}.rv-row{grid-template-columns:minmax(0,1fr) auto;gap:6px 12px}.rv-row>div:first-child{grid-column:1/-1}.rv-row .rv-action{justify-self:end}.rv-head{align-items:flex-start}.rv-head .rv-action{padding:8px}.rv-modal .rv-fields{grid-template-columns:minmax(0,1fr)}.rv .rv-search{flex-basis:100%}.rv-head p{font-size:13px}}
    `;
    document.head.appendChild(css);
  }

  const opts = (values, selected, all) => (all === undefined ? '' : '<option value="">' + esc(all) + '</option>') +
    values.map(entry => {
      const [value, text] = Array.isArray(entry) ? entry : [entry, entry];
      return '<option value="' + esc(value) + '"' + (value === selected ? ' selected' : '') + '>' + esc(text) + '</option>';
    }).join('');

  function head(mode) {
    return '<header class="rv-head"><div><h1>' + titles[mode] + '</h1><p>' + intros[mode] + '</p></div>' +
      (mode === 'export' ? '' : '<button type="button" class="rv-action" data-export>' + icon('download',16) + '匯出資料</button>') + '</header>';
  }

  function attachEntryButtons(container, entries, type) {
    container.querySelectorAll('[data-person]').forEach(el => el.onclick = () => app().openRecord(entries[Number(el.dataset.person)].person.id));
    container.querySelectorAll('[data-entry]').forEach(el => el.onclick = () => viewEntry(entries[Number(el.dataset.entry)], type));
  }

  function materialLink(material) {
    const name = esc(material.name || '查看材料'), raw = String(material.url || '').trim();
    if (/^https?:\/\//i.test(raw)) return '<a href="' + esc(raw) + '" rel="noopener noreferrer" target="_blank">' + name + '</a>';
    if (/^data:(?:image\/(?:png|jpe?g|gif|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/i.test(raw))
      return '<a download="' + name + '" href="' + esc(raw) + '">' + name + '</a>';
    return name;
  }

  function viewEntry({person, item}, type) {
    const related = caseFor(person,item);
    const keys = type === 'cases' ? [
      ['主行業',person.industry],['經營環節',item.stage],['操作場景',item.scene],['本人角色及貢獻',item.role],
      ['原有痛點',item.pain,true],['解決過程及工作流',item.workflow,true],['衡量指標',item.metric],['前後數據',comparison(item)],
      ['AI 工具及來源',showTools(item),true],['效果',item.effects],['剩餘問題',item.remaining],['改造適配',item.adaptation],
      ['自研產品化',item.product],['下一步',item.next,true],
      ['關聯的未解決痛點',list(person.pains).filter(p => p.caseId === item.id).map(p => p.title || '未命名痛點').join('、'),true]
    ] : [['主行業',person.industry],['資料狀態',statusText(person)],['問題描述',item.description,true],['關聯案例',related?.title || (item.caseId ? '案例已移除' : '獨立痛點'),true]];
    const materials = list(item.materials).map(materialLink).join('、');
    const wrap = app().openModal(titles[type] + '詳情', '<div class="rv-modal"><h3>' + esc(item.title || '未命名') + '</h3><p class="rv-sub">' + esc(person.name || '未命名人才') + ' · ' + esc(person.company || '公司未填寫') + '</p><dl class="rv-fields">' +
      keys.map(([key,val,full]) => '<div' + (full ? ' class="rv-full"' : '') + '><dt>' + key + '</dt><dd>' + esc(label(val)) + '</dd></div>').join('') +
      (type === 'cases' && materials ? '<div class="rv-full"><dt>補充材料</dt><dd>' + materials + '</dd></div>' : '') +
      '</dl><div class="rv-footer"><button class="rv-action" type="button" data-owner>查看人才</button>' +
      (related ? '<button type="button" class="rv-action" data-related>查看關聯案例</button>' : '') + '</div></div>');
    wrap.querySelector('[data-owner]').onclick = () => app().openRecord(person.id);
    if (related) wrap.querySelector('[data-related]').onclick = () => viewEntry({person,item:related},'cases');
  }

  function comparison(item) {
    const filled = v => v !== '' && v !== null && v !== undefined;
    if (!filled(item.before) && !filled(item.after)) return '';
    const format = value => filled(value) ? String(value) + (item.unit || '') : '待填寫';
    return format(item.before) + ' → ' + format(item.after);
  }

  function collection(view, mode) {
    const records = allRecords(), isCase = mode === 'cases';
    const entries = isCase ? casesOf(records) : painsOf(records);
    const field = (key,title,values,all) => '<label>' + title + '<select data-key="' + key + '">' + opts(values,query[key],all) + '</select></label>';
    view.innerHTML = '<div class="rv">' + head(mode) + '<section class="rv-box"><div class="rv-control"><label class="rv-search">關鍵字<input type="search" data-key="q" placeholder="搜尋人才、案例或痛點" value="' + esc(query.q) + '"></label>' +
      field('industry','行業',unique(records.map(p => p.industry)),'全部行業') +
      field('scene','場景',unique(casesOf(records).map(e => e.item.scene)),'全部場景') +
      field('tool','AI 工具',unique(casesOf(records).flatMap(e => toolNames(e.item))),'全部工具') +
      (isCase ? '' : field('relation','關聯方式',[['linked','關聯案例'],['solo','獨立痛點']],'全部方式')) +
      
      '</div><div class="rv-grid-head"><h2>' + (isCase ? '案例清單' : '痛點清單') + '<small data-total aria-live="polite"></small></h2><button type="button" class="rv-clear">重設篩選</button></div><div class="rv-list"></div></section></div>';
    const draw = () => {
      const matched = entries.filter(({person,item}) => {
        const related = isCase ? item : caseFor(person,item);
        const relatedPains = isCase ? list(person.pains).filter(p => p.caseId === item.id) : [];
        const haystack = [person.name,person.company,person.industry,item.title,item.description,related?.title,related?.stage,related?.scene,related?.pain,related?.remaining,related?.workflow,showTools(related),...relatedPains.map(p => p.title)].join(' ').toLocaleLowerCase();
        return (!query.industry || person.industry === query.industry) &&
          (!query.scene || related?.scene === query.scene) && (!query.tool || toolNames(related).includes(query.tool)) &&
          (!query.relation || (query.relation === 'linked' ? !!related : !related)) &&
          (!query.q.trim() || haystack.includes(query.q.trim().toLocaleLowerCase()));
      });
      view.querySelector('[data-total]').textContent = matched.length + ' 筆';
      const container = view.querySelector('.rv-list');
      container.innerHTML = matched.length ? matched.map(({person,item},i) => {
        const related = isCase ? item : caseFor(person,item);
        const tags = isCase ? toolNames(item) : [related ? '關聯案例' : '獨立痛點'];
        const subtitle = isCase ? [item.stage,item.scene].filter(Boolean).join(' ／ ') : item.description;
        return '<article class="rv-row"><div><h3>' + esc(item.title || (isCase ? '未命名案例' : '未命名痛點')) + '</h3>' +
          (subtitle ? '<p>' + esc(subtitle) + '</p>' : '') + (!isCase && related ? '<p class="rv-crumb">關聯案例 · ' + esc(related.title || '未命名案例') + '</p>' : '') +
          '<div class="rv-tags">' + tags.map(t => '<span class="rv-tag">' + esc(t) + '</span>').join('') + (!submitted(person) ? '<span class="rv-tag warm">草稿</span>' : '') +
          '</div></div><div><button type="button" class="rv-person" data-person="' + i + '">' + esc(person.name || '未命名人才') + '</button><p class="rv-crumb">' + esc(person.industry || '行業未填寫') +
          '</p></div><button type="button" class="rv-action" data-entry="' + i + '">查看' + (isCase ? '案例' : '痛點') + '</button></article>';
      }).join('') : '<div class="rv-empty">沒有符合條件的紀錄。你可以調整篩選條件。</div>';
      attachEntryButtons(container,matched,mode);
    };
    view.querySelectorAll('[data-key]').forEach(el => el.addEventListener(el.tagName === 'INPUT' ? 'input' : 'change', () => {query[el.dataset.key] = el.value; draw();}));
    view.querySelector('.rv-clear').onclick = () => {query = blankQuery(); collection(view,mode);};
    view.querySelector('[data-export]').onclick = exportData;
    draw();
  }

  function breakdown(records) {
    const groups = new Map();
    function bucket(key) {
      const name = label(key);
      if (!groups.has(name)) groups.set(name,{name,people:new Set(),cases:new Set(),pains:new Set()});
      return groups.get(name);
    }
    records.forEach(person => {
      const practices = list(person.cases), issues = list(person.pains);
      const groupNames = c => groupBy === 'industry' ? [label(person.industry)] : groupBy === 'scene' ? [label(c?.scene)] : toolNames(c);
      if (groupBy === 'industry') bucket(person.industry).people.add(person.id);
      practices.forEach(c => {
        if (groupBy === 'pain') return;
        groupNames(c).forEach(name => {const g = bucket(name); g.people.add(person.id); g.cases.add(c);});
      });
      issues.forEach(p => {
        const c = caseFor(person,p);
        const names = groupBy === 'pain' ? [label(p.title)] : (groupBy === 'industry' || c) ? groupNames(c) : [];
        names.forEach(name => {const g = bucket(name);g.people.add(person.id);g.pains.add(p);if (groupBy === 'pain' && c) g.cases.add(c);});
      });
    });
    return [...groups.values()].sort((a,b) => (groupBy === 'pain' ? b.pains.size - a.pains.size : b.cases.size - a.cases.size) || b.people.size-a.people.size || a.name.localeCompare(b.name,'zh-Hant'));
  }

  function report(view) {
    const available = allRecords().filter(submitted);
    const industries = unique(available.map(p => p.industry));
    if (reportIndustry && !industries.includes(reportIndustry)) reportIndustry = '';
    const records = available.filter(p => !reportIndustry || p.industry === reportIndustry);
    const cases = casesOf(records), pains = painsOf(records);
    const linked = pains.filter(({person,item}) => caseFor(person,item)).length;
    const paired = cases.filter(({item}) => [item.before,item.after].every(v => v != null && String(v).trim() !== ''));
    const stats = [[records.length,'已提交人才'],[cases.length,'最佳實踐'],[pains.length,'未解決痛點'],[unique(cases.flatMap(({item}) => toolNames(item))).length,'AI 工具']];
    const groups = breakdown(records);
    const method = {industry:'按人才的主行業歸類。',scene:'每個案例依操作場景歸類，已關聯的痛點計入所屬場景。',tool:'每項工具分別計算使用人數及案例數，多工具案例可出現在多組。',pain:'按已登記的未解決痛點標題歸類；案例數只計關聯案例。'}[groupBy];
    view.innerHTML = '<div class="rv">' + head('report') + '<div class="rv-grid-head"><label class="rv-select">報告範圍<select data-industry>' + opts(industries,reportIndustry,'跨行業總覽') + '</select></label><span class="rv-tag warm">報告雛形</span></div>' +
      '<section class="rv-summary"><h2>' + esc(reportIndustry || '跨行業') + '實踐觀察</h2><p>' + (records.length ? '共收錄 ' + owners(records) + ' 位人才的 ' + cases.length + ' 個實踐案例，當中 ' + paired.length + ' 個填有前後數據。已記錄的 ' + pains.length + ' 個未解決痛點中，' + linked + ' 個已關聯案例。' : '目前沒有已提交的人才紀錄。提交資料後即可檢視行業分布、工具應用及成效數據。') +
      '</p></section><div class="rv-kpis">' + stats.map(([n,t]) => '<div class="rv-stat"><span>' + t + '</span><strong>' + n + '</strong></div>').join('') + '</div>' +
      '<section class="rv-box"><h2>樣本分布</h2><div class="rv-group" aria-label="分組維度">' + Object.entries(grouped).map(([k,t]) => '<button type="button" data-group="' + k + '" aria-pressed="' + (k === groupBy) + '">' + t + '</button>').join('') +
      '</div>' + (groups.length ? '<div class="rv-tablewrap"><table class="rv-table"><thead><tr><th scope="col">' + grouped[groupBy] + '</th><th scope="col">人才數</th><th scope="col">案例數</th><th scope="col">痛點數</th></tr></thead><tbody>' +
        groups.map(g => '<tr><td>' + esc(g.name) + '</td><td>' + g.people.size + '</td><td>' + g.cases.size + '</td><td>' + g.pains.size + '</td></tr>').join('') + '</tbody></table></div>' : '<div class="rv-empty">此範圍暫無可分組的資料。</div>') + '<p class="rv-notes">' + method + '</p></section>' +
      '<section class="rv-box"><h2>成效數據摘錄</h2>' + (paired.length ? '<ul class="rv-mini">' + paired.map(({item,person},i) => '<li><button type="button" class="rv-link" data-entry="' + i + '">' + esc(item.title || '未命名案例') + '</button><small>' + esc([person.industry,item.metric,comparison(item)].filter(Boolean).join(' · ')) + '</small></li>').join('') + '</ul>' : '<p class="rv-sub">暫無同時填寫實施前、後數據的案例。</p>') +
      '<p class="rv-notes">統計涵蓋已入庫的紀錄。成效由填表人提供；跨指標及單位分開列示。樣本代表性與成效驗證待後續研究。</p></section></div>';
    view.querySelector('[data-export]').onclick = exportData;
    view.querySelector('[data-industry]').onchange = event => {reportIndustry=event.target.value;report(view);};
    view.querySelectorAll('[data-group]').forEach(btn => btn.onclick=()=>{groupBy=btn.dataset.group;report(view);});
    attachEntryButtons(view,paired,'cases');
  }

  const formats = [
    ['json','完整資料 · JSON','保留人才、案例、工具、痛點關係、授權及補充材料。'],
    ['people','人才清單 · CSV','每人一列，包含聯絡資料、授權狀態、案例及痛點數量。'],
    ['cases','實踐案例 · CSV','每案例一列，包含人才編號、工作流、衡量指標及工具來源。'],
    ['pains','未解決痛點 · CSV','每個痛點一列，包含人才編號、關聯案例編號及描述。']
  ];

  function exportForm() {
    return '<div class="rv-export"><p class="rv-download-note">匯出內容可包含個人聯絡資料及補充材料，請妥善保管下載的檔案。主辦方在本站以外發布案例摘要的授權另列。</p><p class="rv-sub">匯出範圍 · 所有已提交紀錄</p>' +
      
      formats.map(([key,name,desc],i) => '<label class="rv-fmt"><input type="radio" name="rv-format" value="' + key + '"' + (i===0 ? ' checked' : '') + '><span><strong>' + name + '</strong><small>' + desc + '</small></span></label>').join('') +
      '<div class="rv-footer"><span class="rv-download-note" data-size aria-live="polite"></span><button type="button" class="rv-main" data-download>' + icon('download',16) + '下載檔案</button></div></div>';
  }

  function csvCell(value) {
    let v = String(value ?? '');
    if (/^\s*[=+\-@]/.test(v) || /^[\t\r\n]/.test(v)) v = "'" + v;
    return '"' + v.replaceAll('"','""') + '"';
  }
  const permission = flag => flag ? '同意' : '未同意';
  function csv(records,format) {
    let headers, rows;
    if (format === 'people') {
      headers = ['人才編號','狀態','姓名','公司','職位','聯絡方式','語言','主行業','副行業','細分領域','工作年資','AI 工作年資','同意入庫','研討會意願','站外發布案例摘要授權','案例數','痛點數','建立時間','更新時間'];
      rows = records.map(p => [p.id,statusText(p),p.name,p.company,p.job,p.contact,list(p.languages).join('、'),p.industry,p.secondaryIndustry,p.specialty,p.years,p.aiYears,permission(p.consents?.storage),permission(p.consents?.seminar),permission(p.consents?.public),list(p.cases).length,list(p.pains).length,p.createdAt,p.updatedAt]);
    } else if (format === 'cases') {
      headers = ['案例編號','人才編號','狀態','姓名','主行業','案例名稱','經營環節','場景','痛點','工作流','指標','實施前','實施後','單位','工具及來源','效果','剩餘問題','改造適配','自研產品化','下一步','角色與貢獻','補充材料名稱'];
      rows = casesOf(records).map(({person:p,item:c}) => [c.id,p.id,statusText(p),p.name,p.industry,c.title,c.stage,c.scene,c.pain,c.workflow,c.metric,c.before,c.after,c.unit,showTools(c),c.effects,c.remaining,c.adaptation,c.product,c.next,c.role,list(c.materials).map(m => m.name).join('、')]);
    } else {
      headers = ['痛點編號','人才編號','狀態','姓名','主行業','痛點名稱','描述','關聯案例編號','關聯案例名稱'];
      rows = painsOf(records).map(({person:p,item:i}) => [i.id,p.id,statusText(p),p.name,p.industry,i.title,i.description,i.caseId,caseFor(p,i)?.title]);
    }
    return '\uFEFF' + [headers,...rows].map(row => row.map(csvCell).join(',')).join('\r\n');
  }

  function attachExport(container) {
    
    const selected = () => allRecords().filter(submitted);
    const format = () => container.querySelector('input[name="rv-format"]:checked').value;
    const download = container.querySelector('[data-download]');
    const size = () => {
      const records=selected(), cases=casesOf(records), pains=painsOf(records);
      container.querySelector('[data-size]').textContent = records.length + ' 位人才 · ' + cases.length + ' 個案例 · ' + pains.length + ' 個痛點';
      download.disabled = !(format() === 'cases' ? cases.length : format() === 'pains' ? pains.length : records.length);
    };
    container.querySelectorAll('input,select').forEach(el => el.onchange=size);
    download.onclick = async () => {
      download.disabled=true;
      if(!await app().checkAccess()||!download.isConnected)return;
      size();
      const records=selected(), type=format(), json=type==='json', now=new Date();
      const payload = json ? JSON.stringify({schemaVersion:1,exportedAt:now.toISOString(),scope:'submitted',usage:'持碼查閱及匯出',records},null,2) : csv(records,type);
      const objectURL=URL.createObjectURL(new Blob([payload],{type:json?'application/json;charset=utf-8':'text/csv;charset=utf-8'}));
      const anchor=document.createElement('a');
      anchor.download='AI人才庫-' + ({json:'完整資料',people:'人才清單',cases:'實踐案例',pains:'未解決痛點'}[type]) + '-' + now.toISOString().slice(0,10) + (json?'.json':'.csv');
      anchor.href=objectURL;document.body.appendChild(anchor);anchor.click();anchor.remove();
      setTimeout(()=>URL.revokeObjectURL(objectURL),30000); app().toast('已產生下載檔案');
    };
    size();
  }

  function exportData() {
    styles();
    const wrap=app().openModal('匯出結構化資料','<div class="rv-modal">' + exportForm() + '</div>');
    attachExport(wrap);
  }

  function render(mode) {
    styles();
    const view=document.querySelector('#view');
    if (!view) return;
    if (mode === 'report') return report(view);
    if (mode === 'export') {
      view.innerHTML='<div class="rv">' + head(mode) + '<section class="rv-box">' + exportForm() + '</section></div>';
      attachExport(view); return;
    }
    query=blankQuery(); collection(view,mode === 'pains' ? 'pains' : 'cases');
  }
  window.Reports={render,exportData};
})();
