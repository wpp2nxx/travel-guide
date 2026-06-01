const API_CONFIG = {
   baseURL: `https://api.deepseek.com/v1/chat/completions`,
   apiKey: ``,
   model: `deepseek-chat`,
   temperature: 1.0,
   max_tokens: 4096,
   systemPrompt: `你是一个专业的旅行规划师。根据用户提供的出发城市、目的地、天数、预算和偏好，生成一份详细的中文每日行程计划。

请直接返回 JSON（不要包裹在 \`\`\`json 代码块中）：
{
 "city": "目的地",
 "days": 天数,
 "daysData": [{
   "day": 1,
   "theme": "当日主题（如：城市经典、皇城气韵、文艺漫步）",
   "slots": {
     "morning": [{"icon": "🏛", "name": "景点名"}],
     "afternoon": [{"icon": "🎯", "name": "景点名"}],
     "evening": [{"icon": "🌆", "name": "景点名"}]
   },
   "food": "推荐当地美食及具体餐厅名称",
   "hotel": "推荐住宿区域及价格区间"
 }],
 "tips": ["实用旅行贴士1", "贴士2", "贴士3", "贴士4"]
}`}

function buildTravelPrompt() {
   const fields = {
       from:   document.getElementById(`aiFrom`)?.value.trim() || ``,
       city:   document.getElementById(`aiCity`)?.value || ``,
       days:   parseInt(document.getElementById(`aiDays`)?.value) || 0,
       budget: document.getElementById(`aiBudget`)?.value || ``,
       prefs:  Array.from(document.querySelectorAll(`#aiPrefs input:checked`)).map(cb => cb.value),
       travelers: document.getElementById(`aiTravelers`)?.value || ``,
       modes: Array.from(document.querySelectorAll(`#aiModes input:checked`)).map(cb => cb.value),
   };
   const prefMap = { culture:`文化历史`, nature:`自然风光`, food:`美食探索`, photo:`网红打卡`, relax:`休闲度假`, family:`亲子出游` };
   const prefsCN = fields.prefs.length > 0 ? fields.prefs.map(p => prefMap[p]||p).join(`、`) : `综合体验`;
   const budgetMap = { '1000-3000':`经济型（¥1,000–3,000/人）`, '3000-5000':`经济型（¥3,000–5,000/人）`, '5000-10000':`舒适型（¥5,000–10,000/人）`, '10000-20000':`品质型（¥10,000–20,000/人）`, '20000+':`豪华型（¥20,000+/人）` };
   const budgetCN = budgetMap[fields.budget] || `不限预算`;
   const travelersMap = { '1':`1人独行`, '2':`2人结伴`, '3-5':`3-5人小团`, '6+':`6人以上` };
   const travelersCN = travelersMap[fields.travelers] || `未指定人数`;
   const modeMap = { free:`自由行`, selfdrive:`自驾游`, public:`公共交通`, group:`跟团游`, bike:`骑行` };
   const modesCN = fields.modes.length > 0 ? fields.modes.map(m => modeMap[m]||m).join(`、`) : `自由行`;
   const prompt = [
       `请为我规划一份详细的旅行攻略：`,`【基本信息】`,
       fields.from ? `- 出发城市：${fields.from}` : `- 出发城市：待定`,
       `- 目的地城市：${fields.city}`,`- 旅行天数：${fields.days}天`,
       `- 出行人数：${travelersCN}`,`- 出行方式：${modesCN}`,
       `【出行偏好】`,`- 预算范围：${budgetCN}`,`- 旅行风格：${prefsCN}`,
       `【行程要求】`,`- 每天分为上午、下午、晚上三个时段，每个时段安排 1-2 个景点`,
       `- 每天推荐 1 款当地特色美食（含具体餐厅名称）`,`- 每天推荐 1 家住宿（含价格区间和位置优势）`,
       `- 最后附上 4 条实用旅行贴士`,`请严格按照系统提示词中的 JSON 格式返回结果。`
   ].join(`\n`);
   return { prompt, fields };
}

async function fetchAIItinerary(city, days, fromCity, budget, prefs, travelers, modes) {
   if (!API_CONFIG.apiKey) { console.warn(`[AI] API密钥未配置`); return null; }
   const { prompt: userMessage } = buildTravelPrompt();
   const controller = new AbortController();
   const timeoutId = setTimeout(() => controller.abort(), 60000);
   try {
       const response = await fetch(API_CONFIG.baseURL, {
           method: `POST`,
           headers: { 'Content-Type': `application/json`, 'Authorization': `Bearer ${API_CONFIG.apiKey}` },
           body: JSON.stringify({
               model: API_CONFIG.model,
               messages: [{role:`system`,content:API_CONFIG.systemPrompt},{role:`user`,content:userMessage}],
               temperature: API_CONFIG.temperature,
               max_tokens: API_CONFIG.max_tokens
           }),
           signal: controller.signal
       });
       clearTimeout(timeoutId);
       if (!response.ok) {
           const s = response.status;
           let m = s===401||s===403 ? `🔑 API密钥无效，请检查 API Key` : s===429 ? `⏳ 请求过于频繁，请稍后重试` : s>=500 ? `🔧 DeepSeek 服务暂时不可用` : `❌ 接口错误(${s})`;
           showToast(m,`error`); return null;
       }
       const data = await response.json();
       let content = data.choices?.[0]?.message?.content || ``;
       if (!content || !content.trim()) { showToast(`📭 AI返回空内容` ,`error`); return null; }

       let jsonStr = null;

       let m = content.match(/\{[\s\S]*\}/);
       if (m) {

           const blockMatch = m[0].match(/```(?:json)?\s*([\s\S]*?)```/);
           jsonStr = blockMatch ? `{${blockMatch[1]}}` : m[0];
       }
       if (jsonStr) {
           try { const parsed = JSON.parse(jsonStr); return parsed; }
           catch(e) { console.warn(`[AI] JSON解析失败`, e.message); }
       }

       const rc = data.choices?.[0]?.message?.reasoning_content;
       if (rc){ const rm = rc.match(/\{[\s\S]*\}/); if (rm){ try{return JSON.parse(rm[0])}catch(e){}}}
       showToast(`⚠️ 返回格式异常，使用本地数据`, `info`); return null;
   } catch (err) {
       clearTimeout(timeoutId);
       if (err.name===`AbortError`) showToast(`⏰ 请求超时，请检查网络后重试`, `error`);
       else if (err.name===`TypeError` && err.message.includes(`fetch`)) showToast(`🌐 网络连接失败，请检查网络`, `error`);
       else showToast(`❌ 请求出错：${err.message.slice(0,40)}`, `error`);
       console.error(`[AI]`, err.message);
       return null;
   }
}

(function() {
   const hero = document.querySelector(`.hero`);
   if (!hero) return;
   const sky = hero.querySelector(`.hero-sky`);
   const m3 = hero.querySelector(`.mountain-3`);
   const m2 = hero.querySelector(`.mountain-2`);
   const m1 = hero.querySelector(`.mountain-1`);
   const mist = hero.querySelector(`.hero-mist`);
   const layers = [
       { el: sky, speed: 0.12 }, { el: m3, speed: 0.20 }, { el: m2, speed: 0.30 },
       { el: m1, speed: 0.40 }, { el: mist, speed: 0.50 }
   ];
   let ticking = false;
   function update() {
       const sy = window.scrollY;
       if (sy <= hero.offsetHeight) layers.forEach(l => { if(l.el) l.el.style.transform = `translate3d(0,${sy*l.speed}px,0)`; });
       ticking = false;
   }
   window.addEventListener(`scroll`, () => { if(!ticking){ requestAnimationFrame(update); ticking=true; } }, {passive:true});
   update();
})();

const rankingData = [
   { rank:1, name:`北京`, emoji:`🏯`, heat:`12.8w`, season:`🌸秋季`, seasonIcon:`🍂`, tagline:`皇城根下，六百年风华`, color:`#C41E3A` },
   { rank:2, name:`上海`, emoji:`🌃`, heat:`11.5w`, season:`🌸春秋`, seasonIcon:`🌿`, tagline:`梧桐深处，摩登旧梦`, color:`#D4213D` },
   { rank:3, name:`成都`, emoji:`🐼`, heat:`10.2w`, season:`🌸春秋`, seasonIcon:`🌿`, tagline:`一壶茶，泡软整个下午`, color:`#E8612A` },
   { rank:4, name:`西安`, emoji:`🏛️`, heat:`9.6w`, season:`🌸春秋`, seasonIcon:`🌿`, tagline:`十三朝的风，吹了两千年`, color:`#B8860B` },
   { rank:5, name:`杭州`, emoji:`🍃`, heat:`8.9w`, season:`🌸春季`, seasonIcon:`🌸`, tagline:`西湖水波里，藏着江南的诗`, color:`#2E8B57` },
   { rank:6, name:`三亚`, emoji:`🌊`, heat:`8.3w`, season:`☀️冬季`, seasonIcon:`🌴`, tagline:`把冬天丢进北纬18°的海里`, color:`#0088CC` },
   { rank:7, name:`重庆`, emoji:`🚠`, heat:`7.7w`, season:`🌸春秋`, seasonIcon:`🌿`, tagline:`轻轨穿楼，火锅滚烫`, color:`#F57C00` },
   { rank:8, name:`广州`, emoji:`🥟`, heat:`7.2w`, season:`❄️冬季`, seasonIcon:`🍲`, tagline:`一盅两件，淡定人生`, color:`#C2185B` }
];

function renderRanking(){
   const s=document.getElementById(`rankingStrip`);if(!s)return;
   s.innerHTML=rankingData.map(c=>{
       const rc=c.rank===1?`top1`:c.rank===2?`top2`:c.rank===3?`top3`:`normal`;
       return `<div class="ranking-card" onclick="event.stopPropagation();document.getElementById('cities').scrollIntoView({behavior:'smooth'})">
           <div class="ranking-rank ${rc}">${c.rank}</div>
           <div class="ranking-card-emoji">${c.emoji}</div>
           <div class="ranking-card-name">${c.name}</div>
           <div class="ranking-card-season"><span class="ranking-season-icon">${c.seasonIcon}</span>${c.season}</div>
           <div class="ranking-card-heat"><span class="ranking-heat-icon">🔥</span>${c.heat} 热度</div>
           <div class="ranking-card-actions">
               <button class="rank-action-btn rank-fav-btn" onclick="event.stopPropagation();toggleRankFav(this,'${c.name}')" aria-label="收藏">
                   <span class="rank-action-icon">🤍</span><span class="rank-action-count">0</span>
               </button>
               <button class="rank-action-btn rank-like-btn" onclick="event.stopPropagation();toggleRankLike(this,'${c.name}')" aria-label="点赞">
                   <span class="rank-action-icon">👍</span><span class="rank-action-count">0</span>
               </button>
           </div>
           <div class="ranking-card-tagline">${c.tagline}</div>
       </div>`;
   }).join(``);
}

const countries = [
   { id:'japan', name:'日本', flag:'🇯🇵', region:'asia', description:'从北海道的雪原到冲绳的热带岛屿——日本将极致现代与古老传统无缝融合。', image:'https://images.unsplash.com/photo-1490806843957-31f4c9a91c65?w=400&q=60&auto=format&fit=crop', cities:4, season:'3-5月樱花季 / 10-11月红叶季', link:'countries/japan.html' },
   { id:'thailand', name:'泰国', flag:'🇹🇭', region:'asia', description:'微笑之国泰国，金色的寺庙、碧蓝的海岛、热闹的夜市和酸辣鲜香的街头美食。', image:'https://images.unsplash.com/photo-1508009603885-50cf7c579365?w=400&q=60&auto=format&fit=crop', cities:4, season:'11月-2月（凉季最佳）', link:'countries/thailand.html' },
   { id:'france', name:'法国', flag:'🇫🇷', region:'europe', description:'法兰西——浪漫与艺术永恒流动的国度。巴黎的优雅、普罗旺斯的薰衣草、尼斯的蔚蓝海岸…', image:'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?w=400&q=60&auto=format&fit=crop', cities:4, season:'4-6月 / 9-10月', link:'countries/france.html' },
   { id:'italy', name:'意大利', flag:'🇮🇹', region:'europe', description:'从古罗马的辉煌遗迹到文艺复兴的艺术瑰宝——意大利是一本翻不完的历史画册。', image:'https://images.unsplash.com/photo-1552832230-c0197dd311b5?w=400&q=60&auto=format&fit=crop', cities:4, season:'4-6月 / 9-10月', link:'countries/italy.html' },
   { id:'uk', name:'英国', flag:'🇬🇧', region:'europe', description:'伦敦的皇家气派、爱丁堡的中世纪风貌、曼彻斯特的工业遗产——英国将历史与现代融合。', image:'https://images.unsplash.com/photo-1513635269975-59663e0ac1ad?w=400&q=60&auto=format&fit=crop', cities:4, season:'5-9月', link:'countries/uk.html' },
   { id:'china', name:'中国', flag:'🇨🇳', region:'asia', description:'五千年的文明古国，从万里长城到外滩霓虹——这片土地上的每一个角落都散发着无尽魅力。', image:'https://images.unsplash.com/photo-1547981609-4b6bfe67ca0b?w=400&q=60&auto=format&fit=crop', cities:8, season:'3-5月 / 9-11月', link:'countries/china.html' }
];

function renderDestinations(filter){
   const grid=document.getElementById(`destGrid`);if(!grid)return;
   const items=filter===`all`?countries:countries.filter(c=>c.region===filter);
   grid.innerHTML=items.map(c=>`<div class="dest-card">
           <div class="dest-card-image">
               <img class="card-img" src="${c.image}" alt="${c.name}" loading="lazy" onerror="this.style.display='none'">
               <div class="dest-card-overlay">
                   <a href="${c.link}" class="btn" style="background:#fff;color:var(--clr-dark);padding:'8px 24px';border-radius:'50px';font-weight:600;">探索 ${c.name}</a>
               </div>
           </div>
           <div class="dest-card-body">
               <div class="dest-card-header">
                   <span class="dest-card-flag">${c.flag}</span>
                   <h3 class="dest-card-title">${c.name}</h3>
               </div>
               <p class="dest-card-desc">${c.description}</p>
               <div class="dest-card-meta">
                   <span>🏙 ${c.cities}个城市</span>
                   <span>📅 ${c.season}</span>
               </div>
           </div>
       </div>
   `).join(``);
}

document.addEventListener(`DOMContentLoaded`, () => {
   document.querySelectorAll(`.filter-btn`).forEach(btn => {
       btn.addEventListener(`click`, function() {
           document.querySelectorAll(`.filter-btn`).forEach(b => b.classList.remove(`active`));
           this.classList.add(`active`);
           renderDestinations(this.dataset.filter);
       });
   });
});

const regionData = [
   { id:`huabei`, name:`华北地区`, icon:`🏔️`, color:`#165DFF`, colorBg:`rgba(22,93,255,0.06)`, tagline:`皇城根下听故事，草原天路追风云`, desc:`京师重地 · 草原辽阔 · 历史深厚`,
     provinces:[
       {name:`北京`,cities:[`故宫博物院`,`八达岭长城`,`颐和园`,`天坛公园`,`天安门广场`,`798艺术区`,`南锣鼓巷`,`三里屯太古里`]},
       {name:`天津`,cities:[`五大道`,`天津之眼`,`古文化街`,`意式风情区`,`盘山风景区`,`瓷房子`,`海河夜游`]},
       {name:`河北`,cities:[`秦皇岛·北戴河`,`承德·避暑山庄`,`山海关`,`白洋淀`,`野三坡`,`石家庄·西柏坡`,`坝上草原`]},
       {name:`山西`,cities:[`大同·云冈石窟`,`平遥古城`,`五台山`,`太原·晋祠`,`壶口瀑布`,`悬空寺`,`乔家大院`]},
       {name:`内蒙古`,cities:[`呼伦贝尔大草原`,`鄂尔多斯·响沙湾`,`呼和浩特·大召寺`,`额济纳胡杨林`,`阿尔山国家森林公园`,`锡林郭勒草原`,`满洲里`]}
   ]},
   { id:`huadong`, name:`华东地区`, icon:`🌊`, color:`#22C55E`, colorBg:`rgba(34,197,94,0.06)`, tagline:`小桥流水人家，霓虹灯下繁华`, desc:`江南水乡 · 繁华都市 · 人文荟萃`,
     provinces:[
       {name:`上海`,cities:[`外滩·陆家嘴`,`上海迪士尼乐园`,`豫园·城隍庙`,`南京路步行街`,`田子坊`,`上海博物馆`,`朱家角古镇`]},
       {name:`江苏`,cities:[`南京·中山陵`,`苏州·拙政园`,`无锡·鼋头渚`,`扬州·瘦西湖`,`周庄古镇`,`同里古镇`,`连云港·花果山`]},
       {name:`浙江`,cities:[`杭州·西湖`,`乌镇`,`宁波·天一阁`,`温州·雁荡山`,`千岛湖`,`普陀山`,`横店影视城`]},
       {name:`安徽`,cities:[`黄山风景区`,`宏村·西递`,`合肥·包公园`,`九华山`,`天柱山`,`徽州古城`,`芜湖方特`]},
       {name:`福建`,cities:[`厦门·鼓浪屿`,`武夷山`,`福州·三坊七巷`,`泉州·开元寺`,`永定土楼`,`霞浦滩涂`,`东山岛`]},
       {name:`江西`,cities:[`南昌·滕王阁`,`景德镇古窑`,`庐山`,`婺源篁岭`,`三清山`,`龙虎山`,`井冈山`]},
       {name:`山东`,cities:[`泰安·泰山`,`青岛·崂山`,`济南·趵突泉`,`曲阜·三孔`,`威海·刘公岛`,`蓬莱阁`,`烟台·养马岛`]}
   ]},
   { id:`dongbei`, name:`东北地区`, icon:`❄️`, color:`#6366F1`, colorBg:`rgba(99,102,241,0.06)`, tagline:`冰雪童话世界，豪爽黑土人情`, desc:`林海雪原 · 工业重镇 · 物产丰饶`,
       provinces: [
           { name: `辽宁`, cities: [`大连·星海广场`, `沈阳·故宫`, `丹东·鸭绿江断桥`] },
           { name: `吉林`, cities: [`长春·伪满皇宫`, `吉林·雾凇岛`, `长白山天池`] },
           { name: `黑龙江`, cities: [`哈尔滨·冰雪大世界`, `漠河·北极村`, `牡丹江·雪乡`] }
       ] },
   { id:`huazhong`, name:`华中地区`, icon:`🏯`, color:`#F59E0B`, colorBg:`rgba(245,158,11,0.06)`, tagline:`九省通衢之地，江湖山水之间`, desc:`天下之中 · 荆楚文化 · 名山大川`,
       provinces: [
           { name: `河南`, cities: [`洛阳·龙门石窟`, `登封·少林寺`, `郑州·黄河风景区`, `开封·清明上河园`, `焦作·云台山`, `安阳·殷墟`, `洛阳·白马寺`] },
           { name: `湖北`, cities: [`武汉·黄鹤楼`, `宜昌·三峡大坝`, `十堰·武当山`, `恩施大峡谷`, `武汉·东湖`, `神农架`, `荆州古城`] },
           { name: `湖南`, cities: [`张家界国家森林公园`, `长沙·橘子洲头`, `凤凰古城`, `衡阳·衡山`, `岳阳·岳阳楼`, `郴州·东江湖`, `湘西·芙蓉镇`] }
       ] },
   { id:`huanan`, name:`华南地区`, icon:`🌴`, color:`#EC4899`, colorBg:`rgba(236,72,153,0.06)`, tagline:`椰风海浪终年暖，一盅两件慢时光`, desc:`岭南风情 · 四季如夏 · 南国明珠`,
       provinces: [
           { name: `广东`, cities: [`广州·珠江夜游`, `深圳·世界之窗`, `珠海·长隆海洋王国`] },
           { name: `广西`, cities: [`桂林·漓江`, `阳朔·西街`, `北海·涠洲岛`] },
           { name: `海南`, cities: [`三亚·亚龙湾`, `海口·骑楼老街`, `万宁·日月湾`] }
       ] },
   { id:`xinan`, name:`西南地区`, icon:`⛰️`, color:`#8B5CF6`, colorBg:`rgba(139,92,246,0.06)`, tagline:`雪山峡谷藏秘境，火锅沸腾烫人间`, desc:`巴蜀天府 · 云贵高原 · 雪域圣地`,
       provinces: [
           { name: `重庆`, cities: [`洪崖洞`, `磁器口古镇`, `武隆天生三桥`] },
           { name: `四川`, cities: [`成都·大熊猫基地`, `九寨沟`, `峨眉山`] },
           { name: `贵州`, cities: [`黄果树瀑布`, `西江千户苗寨`, `荔波小七孔`] },
           { name: `云南`, cities: [`丽江古城`, `大理·洱海`, `香格里拉`] },
           { name: `西藏`, cities: [`拉萨·布达拉宫`, `纳木错`, `林芝·桃花沟`] }
       ] },
   { id:`xibei`, name:`西北地区`, icon:`🏜️`, color:`#EF4444`, colorBg:`rgba(239,68,68,0.06)`, tagline:`大漠孤烟直，丝路驼铃远`, desc:`丝绸之路 · 戈壁绿洲 · 大美边疆`,
       provinces: [
           { name: `陕西`, cities: [`西安·兵马俑`, `华山`, `延安·壶口瀑布`] },
           { name: `甘肃`, cities: [`敦煌·莫高窟`, `张掖·七彩丹霞`, `兰州·黄河铁桥`] },
           { name: `青海`, cities: [`青海湖`, `茶卡盐湖`, `塔尔寺`] },
           { name: `宁夏`, cities: [`银川·西夏王陵`, `中卫·沙坡头`, `镇北堡影视城`] },
           { name: `新疆`, cities: [`喀纳斯湖`, `吐鲁番·火焰山`, `乌鲁木齐·天山天池`] }
       ] }
];

const regionColors = { huabei:{bg:`linear-gradient(135deg,#165DFF,#4080FF)`,text:`#fff`}, huadong:{bg:`linear-gradient(135deg,#22C55E,#4ADE80)`,text:`#fff`}, dongbei:{bg:`linear-gradient(135deg,#6366F1,#818CF8)`,text:`#fff`}, huazhong:{bg:`linear-gradient(135deg,#F59E0B,#FBBF24)`,text:`#fff`}, huanan:{bg:`linear-gradient(135deg,#EC4899,#F472B6)`,text:`#fff`}, xinan:{bg:`linear-gradient(135deg,#8B5CF6,#A78BFA)`,text:`#fff`}, xibei:{bg:`linear-gradient(135deg,#EF4444,#F87171)`,text:`#fff`} };

function renderRegions() {
   const c = document.getElementById(`regionsAccordion`); if(!c) return;
   c.innerHTML = regionData.map(r => {
       const cl = regionColors[r.id];
       return `<div class="region-panel" data-region="${r.id}">
           <div class="region-header" onclick="toggleRegion('${r.id}')">
               <div class="region-icon" style="background:${cl.bg};color:${cl.text}">${r.icon}</div>
               <div class="region-info"><div class="region-name">${r.name}</div><div class="region-tagline">${r.tagline||``}</div><div class="region-meta">${r.desc} · ${r.provinces.length}个省/直辖市</div></div>
               <div class="region-arrow">▾</div>
           </div>
           <div class="region-body"><div class="region-body-inner">
               ${r.provinces.map(p=>`<div class="province-card" onclick="event.stopPropagation();toggleProvince(this)"><div class="province-card-header"><span class="province-name">${p.name}</span><span class="province-badge">${p.cities.length}城</span></div><div class="province-cities"><div class="province-cities-inner">${p.cities.map(c=>`<span class="city-tag"><span class="city-tag-icon">📍</span>${c}</span>`).join(``)}</div></div></div>`).join(``)}
           </div></div>
       </div>`;
   }).join(``);
}

function toggleRegion(id) {
   const p = document.querySelector(`.region-panel[data-region="${id}"]`); if(!p) return;
   const was = p.classList.contains(`open`);
   document.querySelectorAll(`.region-panel.open`).forEach(x=>{x.classList.remove(`open`);x.querySelectorAll(`.province-card.expanded`).forEach(c=>c.classList.remove(`expanded`))});
   if(!was) p.classList.add(`open`);
}
function toggleProvince(card) {
   const was = card.classList.contains(`expanded`);
   card.closest(`.region-panel`).querySelectorAll(`.province-card.expanded`).forEach(c=>c.classList.remove(`expanded`));
   if(!was) card.classList.add(`expanded`);
}

const featuredCities = [
   {
       id: `beijing`, name: `北京`, subtitle: `红墙下，听见历史的心跳`, region: `华北`,
       intro: `故宫的琉璃瓦上流转着六百年光阴，胡同口大爷的鸟笼里装着一整个清晨。在这儿，涮一筷子羊肉就是过冬，咬一口冰糖葫芦就回到了童年。`,
       attractions: [
           { name: `故宫博物院`, tag: `世界遗产`, tagColor: `#B8860B`, desc: `推开朱红大门，走进明清两代的皇家日常。9000间殿宇在阳光下闪着金灿灿的光，随便一扇窗都是一张大片。` },
           { name: `八达岭长城`, tag: `此生必去`, tagColor: `#EF4444`, desc: `站在千年城墙上吹风，脚下是蜿蜒到天际的石阶。好汉坡爬完腿会抖。` },
           { name: `颐和园`, tag: `皇家园林`, tagColor: `#22C55E`, desc: `昆明湖上划一叶小船，万寿山的风吹过十七孔桥。慈禧太后的后花园，如今是你散步发呆的绝佳去处。` }
       ],
       foods: [
           { name: `北京烤鸭`, tag: `必吃招牌`, tagColor: `#EF4444`, desc: `枣木烤出来的鸭子皮脆到咔嚓响，师傅片鸭的刀工像一场表演。裹上甜面酱和葱丝，一口下去——嗯，这就是北京味儿。` },
           { name: `炸酱面`, tag: `地道老味`, tagColor: `#B8860B`, desc: `手擀面的筋道配上六必居黄酱的咸香，八样菜码花花绿绿码在碗边。拌匀的那一刻，酱香能飘过三条胡同。` },
           { name: `涮羊肉`, tag: `冬日暖胃`, tagColor: `#F59E0B`, desc: `铜锅里清汤翻滚，筷子夹起薄如蝉翼的羊肉片，"七上八下"三秒即熟。蘸上芝麻酱送进嘴里——冬天瞬间不冷了。` }
       ],
       bestTime: `4-5月和9-11月是最好的时节。春天有漫天柳絮像下雪，秋天银杏叶铺满钓鱼台。`,
       reminder: `👟 故宫和长城都需要暴走，穿最舒服的那双鞋。📸 景山万春亭是拍故宫全景的绝佳机位，日落前半小时去占位。`,
       season: `🍂 秋季最佳`, seasonLabel: `9-11月秋高气爽`,
       color: `#C41E3A`
   },
   {
       id: `shanghai`, name: `上海`, subtitle: `梧桐深处，藏着旧时光`, region: `华东`,
       intro: `法租界的梧桐把阳光剪成碎金洒在人行道上，弄堂口阿姨煎的生煎包嗞嗞作响。早上还在小笼包的热气里穿越回民国，下午就在摩天大楼顶层俯瞰整座城。`,
       attractions: [
           { name: `外滩·陆家嘴`, tag: `城市名片`, tagColor: `#165DFF`, desc: `傍晚的外滩是魔都最美的滤镜——浦西老建筑亮起暖黄灯光，对岸东方明珠和三件套把天空剪成科幻片。` },
           { name: `上海迪士尼乐园`, tag: `快乐星球`, tagColor: `#EC4899`, desc: `不管几岁，踏进城堡的那一刻都会变成小朋友。创极速光轮的尖叫和烟花秀的感动，是成年人最合法的快乐。` },
           { name: `豫园·城隍庙`, tag: `百年园林`, tagColor: `#22C55E`, desc: `明代园林里藏着江南的精致，逛完去隔壁南翔馒头店排队——那一口汤汁，排多久都值。` }
       ],
       foods: [
           { name: `小笼包`, tag: `爆汁警告`, tagColor: `#EF4444`, desc: `皮薄到透光，轻轻一戳汤汁就涌出来。记住口诀：轻轻提、慢慢移、先开窗、后喝汤。烫嘴是必须的仪式感。` },
           { name: `生煎包`, tag: `街头经典`, tagColor: `#F59E0B`, desc: `底部煎得金黄酥脆，咬开满口肉汁。清晨六点的弄堂口，排队买生煎是上海人最朴素的幸福日常。` },
           { name: `本帮红烧肉`, tag: `本帮头牌`, tagColor: `#B8860B`, desc: `五花肉在砂锅里咕嘟了两个小时，冰糖融化出漂亮的琥珀色。肥而不腻，一块肉能下三碗米饭。` }
       ],
       bestTime: `3-5月和9-11月——春天梧桐抽新芽，秋天满街桂花香。`,
       reminder: `☔ 上海天气变得比翻书还快，包里永远塞一把折叠伞。📸 外滩亮灯建议日落前20分钟到，蓝调时刻最出片。`,
       season: `🌿 春秋皆宜`, seasonLabel: `3-5月 / 9-11月`,
       color: `#D4213D`
   },
   {
       id: `chengdu`, name: `成都`, subtitle: `一壶茶，泡软了整个下午`, region: `西南`,
       intro: `人民公园的竹椅一坐就是三小时，盖碗茶续了一杯又一杯。火锅店凌晨两点还在排队，嬢嬢们笑着说"莫慌嘛"。在别的地方叫浪费时间，在成都——这叫"巴适"。`,
       attractions: [
           { name: `大熊猫繁育研究基地`, tag: `萌物出没`, tagColor: `#22C55E`, desc: `早上八点冲进去看熊猫吃早饭——毛茸茸的黑白团子抱着竹子啃得一脸满足，幼年熊猫在草地上滚来滚去，萌到腿软。` },
           { name: `都江堰`, tag: `千年奇迹`, tagColor: `#165DFF`, desc: `两千多年前李冰父子修的水利工程，至今还在灌溉成都平原。站在宝瓶口听着岷江水轰隆隆流过。` },
           { name: `宽窄巷子`, tag: `慢生活`, tagColor: `#8B5CF6`, desc: `三条清代老街串起了成都的慢生活。宽巷子喝茶掏耳朵，窄巷子逛文创小店，井巷子吃蛋烘糕——一个下午就这么悠闲地溜走了。` }
       ],
       foods: [
           { name: `红油火锅`, tag: `无辣不欢`, tagColor: `#EF4444`, desc: `牛油锅底翻滚着花椒和干辣椒，毛肚涮七秒刚好脆嫩弹牙。辣到冒汗喝一口唯怡豆奶——这是成都人最爱的冰火两重天。` },
           { name: `担担面`, tag: `一碗入魂`, tagColor: `#F59E0B`, desc: `小小一碗面，肉末花生碎芽菜红油聚齐了。筷子一拌香气四溢，咸鲜微辣，三五口就见了碗底——然后你会叫第二碗。` },
           { name: `龙抄手`, tag: `市井美味`, tagColor: `#B8860B`, desc: `皮薄得能看到里面的肉馅，红汤麻辣鲜香、清汤鲜美清爽。一口一个的大小，连汤带抄手呼噜呼噜吃完，暖心暖胃。` }
       ],
       bestTime: `3-6月和9-11月是黄金时段。春天满城花开，秋天银杏把街道染成金色。`,
       reminder: `🌶️ 火锅"微辣"是成都人的微辣，外地人建议从微微辣起步。📸 熊猫基地早上8点开门就去，9点半之后团子们吃饱就睡不理人了。`,
       season: `🌸 春秋最宜`, seasonLabel: `3-6月 / 9-11月`,
       color: `#E8612A`
   }
];

function renderCities() {
   const grid = document.getElementById(`citiesGrid`); if(!grid) return;
   grid.innerHTML = featuredCities.map(city => `
       <div class="city-card" data-city="${city.id}" onclick="toggleCityCard(this)">
           <div class="city-card-img">
               <div class="city-img-bg" style="background:linear-gradient(135deg,${city.color},${city.color}CC,#1A1A2E)"></div>
               <div class="city-img-overlay"><div class="city-card-name">${city.name}</div><div class="city-card-subtitle">${city.subtitle}</div><div class="city-card-season-badge"><span>${city.season||''}</span><span class="city-season-label">${city.seasonLabel||''}</span></div></div>
           </div>
           <div class="city-card-body">
               <p class="city-card-intro">${city.intro}</p>
               <div class="city-quick-info"><span class="quick-pill">📍 ${city.region}</span><span class="quick-pill">🏛 ${city.attractions.length}个必去景点</span><span class="quick-pill">🍜 ${city.foods.length}个必吃美食</span></div>
               <div class="city-card-footer"><span class="city-expand-hint">查看详细攻略 <span style="font-size:16px">→</span></span><div class="city-share-row"><button class="city-share-btn city-share-wechat" onclick="event.stopPropagation();shareCityCard('${city.id}','${city.name}')" title="微信分享"><span>💬</span> 微信</button><button class="city-share-btn city-share-weibo" onclick="event.stopPropagation();shareToWeibo('${city.id}','${city.name}')" title="分享到微博"><span>📢</span> 微博</button></div></div>
           </div>
           <div class="city-detail"><div class="city-detail-inner">
               <div class="detail-section"><h4><span class="detail-icon">🏛️</span>必去景点</h4><div class="detail-list">${city.attractions.map((a,i)=>`<div class="detail-item"><div class="detail-item-num">${i+1}</div><div class="detail-item-content"><h5>${a.name} <span class="detail-tag" style="background:${a.tagColor}15;color:${a.tagColor}">${a.tag}</span></h5><p>${a.desc}</p></div></div>`).join(``)}</div></div>
               <div class="detail-section"><h4><span class="detail-icon">🍜</span>必吃美食</h4><div class="detail-list">${city.foods.map((f,i)=>`<div class="detail-item"><div class="detail-item-num">${i+1}</div><div class="detail-item-content"><h5>${f.name} <span class="detail-tag" style="background:${f.tagColor}15;color:${f.tagColor}">${f.tag}</span></h5><p>${f.desc}</p></div></div>`).join(``)}</div></div>
               <div class="detail-time-card"><div class="detail-time-icon">📅</div><div class="detail-time-text"><h5>最佳旅行时间</h5><p>${city.bestTime}</p></div></div>
               <div class="detail-reminder-card"><div class="detail-reminder-icon">💡</div><div class="detail-reminder-text"><p>${city.reminder}</p></div></div>
           </div></div>
       </div>`).join(``);
}

function toggleCityCard(card){const was=card.classList.contains(`expanded`);document.querySelectorAll(`.city-card.expanded`).forEach(c=>{if(c!==card)c.classList.remove(`expanded`)});if(was)card.classList.remove(`expanded`);else{card.classList.add(`expanded`);setTimeout(()=>card.scrollIntoView({behavior:`smooth`,block:`start`}),100)}}
function shareCityCard(cityId,cityName){
    const url=`${window.location.origin}${window.location.pathname}#cities`;
    const text=`🏙️ 推荐你去「${cityName}」旅行！查看详细攻略→`;
    const shareData={title:`${cityName}旅行攻略`,text:text,url:url};
    if(navigator.share){navigator.share(shareData).catch(()=>{});return;}
    const dialog=document.createElement(`div`);
    dialog.className=`share-dialog-overlay`;
    dialog.innerHTML=`<div class="share-dialog"><h4>💬 分享「${cityName}」攻略</h4><div class="share-dialog-options"><button class="share-dialog-btn" id="shareCopyLink"><span>🔗</span> 复制链接</button><button class="share-dialog-btn" id="shareWechatBtn"><span>💬</span> 微信</button><button class="share-dialog-btn" id="shareWeiboDialogBtn"><span>📢</span> 微博</button></div><div class="share-dialog-url"><input type="text" value="${url}" readonly id="shareUrlInput"><button id="shareCopyUrlBtn">📋 复制</button></div><p style="font-size:11px;color:var(--clr-text-lighter);text-align:center;margin-top:8px">微信分享：复制链接后粘贴到微信对话框即可</p><button class="share-dialog-close" id="shareDialogClose">✕</button></div>`;
    document.body.appendChild(dialog);
    dialog.querySelector(`#shareDialogClose`).onclick=()=>dialog.remove();
    dialog.addEventListener(`click`,(e)=>{if(e.target===dialog)dialog.remove()});
    dialog.querySelector(`#shareCopyLink`).onclick=()=>{
        navigator.clipboard.writeText(`${text} ${url}`).then(()=>showToast(`✅ 已复制分享文案！粘贴到微信即可` ,`success`)).catch(()=>showToast(`❌ 复制失败`,`error`));
        setTimeout(()=>dialog.remove(),1500);
    };
    dialog.querySelector(`#shareWechatBtn`).onclick=()=>{
        navigator.clipboard.writeText(url).then(()=>showToast(`✅ 链接已复制！打开微信粘贴给朋友` ,`success`)).catch(()=>showToast(`❌ 复制失败`,`error`));
        setTimeout(()=>dialog.remove(),1500);
    };
    dialog.querySelector(`#shareWeiboDialogBtn`).onclick=()=>{
        const wurl=`https://service.weibo.com/share/share.php?title=${encodeURIComponent(`🏙️ 推荐「${cityName}」旅行攻略`)}&url=${encodeURIComponent(url)}`;
        window.open(wurl,`_blank`,`width=650,height=500`);
        setTimeout(()=>dialog.remove(),500);
    };
    dialog.querySelector(`#shareCopyUrlBtn`).onclick=()=>{
        const inp=dialog.querySelector(`#shareUrlInput`);
        inp.select();navigator.clipboard.writeText(url).then(()=>showToast(`✅ 链接已复制` ,`success`)).catch(()=>showToast(`❌ 复制失败`,`error`));
    };
}

function shareToWeibo(cityId,cityName){
    const url=`${window.location.origin}${window.location.pathname}#cities`;
    const text=`🏙️ 推荐「${cityName}」旅行攻略，超详细！`;
    const pic=``;
    const weiboUrl=`https://service.weibo.com/share/share.php?title=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}&pic=${encodeURIComponent(pic)}`;
    window.open(weiboUrl,`_blank`,`width=650,height=500`);
}

function handleSubscribe(e){
    e.preventDefault();
    const email=document.getElementById(`subEmail`).value.trim();
    if(!email){showToast(`请输入邮箱地址`,`error`);return;}
    const emailRe=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if(!emailRe.test(email)){showToast(`请输入有效的邮箱地址`,`error`);return;}
    try{const subs=JSON.parse(localStorage.getItem(`travel_subscribers`)||`[]`);if(!subs.includes(email)){subs.push(email);localStorage.setItem(`travel_subscribers`,JSON.stringify(subs))}}
    catch(e){}
    showToast(`✅ 订阅成功！旅行灵感将定期发送到 ${email}`,`success`);
    document.getElementById(`subEmail`).value=``;
}

const hotDestinations = [
   { id:`beijing`,name:`北京`,region:`华北`,desc:`六百年皇城根下，卤煮火烧配二锅头，长城的风把烦恼吹得老远`,color:`#C41E3A`,gradient:`linear-gradient(135deg,#C41E3A,#E85D75,#2C1810)` },
   { id:`shanghai`,name:`上海`,region:`华东`,desc:`弄堂飘出生煎香，外滩钟声敲响百年回音，梧桐树下喝咖啡才是正经事`,color:`#D4213D`,gradient:`linear-gradient(135deg,#D4213D,#F06078,#1A1A2E)` },
   { id:`chengdu`,name:`成都`,region:`西南`,desc:`火锅配盖碗茶，熊猫配银杏叶。连堵车都是为了让你多看两眼风景`,color:`#E8612A`,gradient:`linear-gradient(135deg,#E8612A,#F5905C,#2C1810)` },
   { id:`xian`,name:`西安`,region:`西北`,desc:`掰一碗羊肉泡馍，骑一圈古城墙等日落。十三朝的风吹了两千年还没停`,color:`#B8860B`,gradient:`linear-gradient(135deg,#B8860B,#DAA520,#2C1810)` },
   { id:`hangzhou`,name:`杭州`,region:`华东`,desc:`西湖边骑一圈单车，龙井村品一盏新茶。江南的温柔全化在这一汪碧水里`,color:`#2E8B57`,gradient:`linear-gradient(135deg,#2E8B57,#5CB882,#1A2E1A)` },
   { id:`sanya`,name:`三亚`,region:`华南`,desc:`光脚踩白沙滩，椰子水当下午茶。冬天是什么？三亚人表示没听说过`,color:`#0088CC`,gradient:`linear-gradient(135deg,#0088CC,#40B8E8,#0A2A3A)` },
   { id:`guangzhou`,name:`广州`,region:`华南`,desc:`从早茶喝到深夜大排档，一盅两件里藏着广州人骨子里的淡定与讲究`,color:`#C2185B`,gradient:`linear-gradient(135deg,#C2185B,#E91E63,#2C1810)` },
   { id:`chongqing`,name:`重庆`,region:`西南`,desc:`轻轨穿楼而过的魔幻之城，洪崖洞的灯火和九宫格火锅一样滚烫`,color:`#F57C00`,gradient:`linear-gradient(135deg,#F57C00,#FF9800,#2C1810)` },
   { id:`kunming`,name:`昆明`,region:`西南`,desc:`四季如春的花都，滇池的海鸥和斗南的花市同时治愈你`,color:`#7CB342`,gradient:`linear-gradient(135deg,#7CB342,#8BC34A,#1A2E1A)` },
   { id:`lasa`,name:`拉萨`,region:`西南`,desc:`离天空最近的城市，布达拉宫的白色宫墙在高原阳光下圣洁而宁静`,color:`#5D4037`,gradient:`linear-gradient(135deg,#5D4037,#795548,#1A1020)` },
   { id:`haerbin`,name:`哈尔滨`,region:`东北`,desc:`冰雪大世界的梦幻冰雕和中央大街的马迭尔冰棍，零下三十度的滚烫热情`,color:`#0288D1`,gradient:`linear-gradient(135deg,#0288D1,#03A9F4,#0A1A2E)` },
   { id:`xiamen`,name:`厦门`,region:`华东`,desc:`鼓浪屿的琴声和海风一起穿过凤凰木，沙茶面的香味从巷头飘到巷尾`,color:`#009688`,gradient:`linear-gradient(135deg,#009688,#26A69A,#0A2A2A)` }
];

const CARDS_PER_SLIDE = 3;
let hotCurrentSlide = 0;
let hotAutoTimer = null;

function renderHotDestinations() {
   const track = document.getElementById(`hotTrack`);
   const dots = document.getElementById(`hotDots`);
   if(!track||!dots) return;
   const slides = Math.ceil(hotDestinations.length / CARDS_PER_SLIDE);
   track.innerHTML = Array.from({length:slides},(_,s)=>`<div class="hot-carousel-slide">${hotDestinations.slice(s*CARDS_PER_SLIDE,(s+1)*CARDS_PER_SLIDE).map(c=>`<div class="hot-card"><div class="hot-card-bg" style="background:${c.gradient}"></div><div class="hot-card-content"><span class="hot-card-region">${c.region}</span><h3 class="hot-card-name">${c.name}</h3><p class="hot-card-desc">${c.desc}</p></div><div style="position:absolute;bottom:0;left:0;right:0;height:4px;background:${c.color};z-index:3"></div></div>`).join(``)}</div>`).join(``);
   dots.innerHTML = Array.from({length:slides},(_,i)=>`<button class="hot-dot${i===0?' active':''}" onclick="goToHotSlide(${i})" aria-label="第${i+1}页"></button>`).join(``);
   goToHotSlide(0);
   startHotAuto();
}

function goToHotSlide(idx) {
   const track=document.getElementById(`hotTrack`); if(!track) return;
   const slides=Math.ceil(hotDestinations.length/CARDS_PER_SLIDE);
   hotCurrentSlide=((idx%slides)+slides)%slides;
   track.style.transform=`translateX(-${hotCurrentSlide*100}%)`;
   document.querySelectorAll(`.hot-dot`).forEach((d,i)=>d.classList.toggle(`active`,i===hotCurrentSlide));
}

function startHotAuto() { stopHotAuto(); hotAutoTimer=setInterval(()=>goToHotSlide(hotCurrentSlide+1),4500); }
function stopHotAuto() { if(hotAutoTimer){clearInterval(hotAutoTimer);hotAutoTimer=null;} }

document.addEventListener(`DOMContentLoaded`,()=>{
   document.getElementById(`hotPrev`)?.addEventListener(`click`,()=>{goToHotSlide(hotCurrentSlide-1);startHotAuto()});
   document.getElementById(`hotNext`)?.addEventListener(`click`,()=>{goToHotSlide(hotCurrentSlide+1);startHotAuto()});
   document.getElementById(`hotCarousel`)?.addEventListener(`mouseenter`,stopHotAuto);
   document.getElementById(`hotCarousel`)?.addEventListener(`mouseleave`,startHotAuto);
   let touchX=0;
   document.getElementById(`hotCarousel`)?.addEventListener(`touchstart`,e=>{touchX=e.changedTouches[0].screenX});
   document.getElementById(`hotCarousel`)?.addEventListener(`touchend`,e=>{const d=touchX-e.changedTouches[0].screenX;if(Math.abs(d)>50){goToHotSlide(hotCurrentSlide+(d>0?1:-1));startHotAuto()}});
});

const travelTips = [
   { icon:`🎒`,title:`出行准备`,color:`#165DFF`,colorBg:`rgba(22,93,255,0.08)`,tips:[
       `提前1-2个月预订机票和酒店，旺季价格可能翻2-3倍`,
       `检查身份证/护照有效期，确保护照剩余有效期超过6个月`,
       `购买旅行保险，覆盖医疗、航班延误、财物丢失和行程取消`,
       `下载离线地图和翻译App，景区山区经常没有信号`,
       `准备常用药品包：感冒药、肠胃药、创可贴、晕车药、防蚊液`,
       `打印或截图酒店地址和预订确认单，以防手机没电`,
       `提前查好目的地天气，根据季节准备合适的衣物和雨具`,
       `开通手机漫游或购买当地SIM卡，保持通讯畅通`
   ] },
   { icon:`🚄`,title:`交通方式`,color:`#22C55E`,colorBg:`rgba(34,197,94,0.08)`,tips:[
       `高铁覆盖全国主要城市，12306 App提前15天购票，节假日记得定闹钟抢票`,
       `城市内优先地铁和公交，下载当地交通App或开通手机NFC刷卡`,
       `网约车比出租车价格透明，但深夜独行建议选正规出租车并分享行程`,
       `租车自驾需带齐驾照原件+翻译件，提前熟悉当地交通标志和限速`,
       `热门景区建议乘坐官方直通车，避免黑车宰客和停车难的烦恼`,
       `长途大巴选正规客运站购票，不要上路边揽客的黑车`,
       `景区内尽量乘坐官方摆渡车，既省力又环保`,
       `骑行游览时戴好头盔，遵守交通规则，夜骑务必装好车灯`
   ] },
   { icon:`🏨`,title:`住宿建议`,color:`#F59E0B`,colorBg:`rgba(245,158,11,0.08)`,tips:[
       `优先选择评分4.5+的酒店/民宿，重点看差评了解真实短板`,
       `位置比设施更重要：地铁站步行10分钟内、周边有便利店最佳`,
       `民宿预订后主动联系房东确认入住时间、密码和退房细节`,
       `连住2晚以上可直接联系酒店前台谈折扣，通常比平台便宜10-20%`,
       `携带一次性床单、毛巾、马桶垫等卫生用品，尤其亲子出行`,
       `旺季热门景区周边酒店建议提前1个月锁定，临期价格翻倍`,
       `青旅和胶囊酒店性价比高，适合独自旅行和预算有限的背包客`,
       `入住后先检查门窗锁、消防通道和摄像头，有异常立即换房`
   ] },
   { icon:`🛡️`,title:`安全提示`,color:`#EF4444`,colorBg:`rgba(239,68,68,0.08)`,tips:[
       `出发前将详细行程发给家人或好友，旅途中每天保持一次联系`,
        `避免夜间独自前往偏僻区域，尽量乘坐正规出租车或网约车`,
        `随身携带酒店名片和紧急联系人信息，手机设置紧急呼叫快捷方式`,
        `购买旅行意外险，几十块钱保几十万，别因小失大`,
        `重要证件（护照、身份证）拍照备份到云端，丢失时可快速补办`,
        `不随意接受陌生人的食物饮料，尤其在酒吧和夜店保持警惕`,
        `了解当地报警电话和急救电话，中国境外拨打+86-12308外交部热线`,
        `人多的地方背包背胸前，钱包手机不放外侧口袋`
    ] }
];

function renderTips(){
    const g=document.getElementById(`tipsGrid`);if(!g)return;
    const s=document.getElementById(`tipSkeleton`);if(s)s.classList.add(`loaded`);
    g.innerHTML=travelTips.map(cat=>`<div class="tip-card"><div class="tip-card-icon" style="background:${cat.colorBg};color:${cat.color}">${cat.icon}</div><h4 style="color:${cat.color}">${cat.title}</h4><ul>${cat.tips.map(t=>`<li>${t}</li>`).join(``)}</ul></div>`).join(``);
}

renderTips();

const aiPlans = {
    '北京':{spots:[`故宫博物院`,`八达岭长城`,`颐和园`,`天坛公园`,`天安门广场`,`798艺术区`,`南锣鼓巷`,`北海公园`,`鸟巢水立方`,`什刹海`,`雍和宫`,`恭王府`,`国家博物馆`,`景山公园`,`三里屯太古里`],foods:[`北京烤鸭（全聚德/便宜坊）`,`炸酱面（老北京炸酱面馆）`,`涮羊肉（东来顺）`,`豆汁焦圈`,`卤煮火烧`,`炒肝包子`,`炙子烤肉`,`宫廷奶酪`],hotels:[`四合院民宿（南锣鼓巷/后海附近，¥400-800/晚）`,`王府井商圈酒店（出行便利，¥500-1200/晚）`,`三里屯精品酒店（潮流聚集地，¥600-1500/晚）`],tips:[`故宫需提前7天预约，周一闭馆`,`长城建议去慕田峪段人少景美`,`地铁下载"亿通行"App扫码乘车`,`春秋早晚温差大，带薄外套`]},
    '上海':{spots:[`外滩·陆家嘴`,`上海迪士尼乐园`,`豫园·城隍庙`,`南京路步行街`,`田子坊`,`上海博物馆`,`朱家角古镇`,`新天地`,`武康路`,`上海中心大厦`,`静安寺`,`世博园`,`1933老场坊`,`衡山路`,`徐家汇天主教堂`],foods:[`小笼包（南翔馒头店）`,`生煎包（大壶春）`,`本帮红烧肉`,`葱油拌面`,`蟹粉豆腐`,`排骨年糕`,`蟹壳黄`,`白斩鸡`],hotels:[`外滩江景酒店（俯瞰黄浦江，¥800-2000/晚）`,`法租界老洋房民宿（梧桐树下，¥500-1000/晚）`,`陆家嘴商务酒店（金融中心，¥700-1500/晚）`],tips:[`外滩夜景最佳观赏时间18:30-22:00`,`迪士尼建议工作日去，下载官方App领FP`,`地铁用Metro大都会App`,`武康路适合骑行或步行游览`]},
    '成都':{spots:[`大熊猫繁育研究基地`,`宽窄巷子`,`锦里古街`,`武侯祠`,`杜甫草堂`,`都江堰`,`青城山`,`人民公园`,`春熙路`,`金沙遗址`,`文殊院`,`九眼桥`,`望江楼公园`,`IFS国际金融中心`,`东郊记忆`],foods:[`火锅（小龙坎/蜀大侠）`,`担担面`,`龙抄手`,`串串香`,`夫妻肺片`,`钵钵鸡`,`甜水面`,`蛋烘糕`],hotels:[`宽窄巷子民宿（老成都风情，¥300-700/晚）`,`春熙路商务酒店（购物便利，¥400-1000/晚）`,`青城山温泉度假酒店（周边游首选，¥600-1500/晚）`],tips:[`熊猫基地早上8点开园，建议早到看熊猫吃饭`,`火锅微辣=外地人中辣，量力而行`,`共享单车+地铁是最佳出行方式`,`人民公园鹤鸣茶社体验地道盖碗茶`]},
    '西安':{spots:[`兵马俑`,`大雁塔`,`西安城墙`,`回民街`,`钟鼓楼`,`华清宫`,`陕西历史博物馆`,`大唐不夜城`,`骊山`,`碑林博物馆`,`小雁塔`,`永兴坊`,`半坡博物馆`,`曲江池`,`大明宫遗址`],foods:[`羊肉泡馍`,`肉夹馍`,`凉皮`,`biangbiang面`,`葫芦头`,`贾三灌汤包`,`甑糕`,`柿子饼`],hotels:[`钟楼商圈酒店（市中心便利，¥300-800/晚）`,`大雁塔周边民宿（夜景优美，¥400-900/晚）`,`临潼温泉酒店（近兵马俑，¥500-1200/晚）`],tips:[`兵马俑离市区约1小时车程`,`城墙建议傍晚骑行看日落`,`陕博免费但需提前预约`,`回民街主街游客多，旁边小巷更地道`]},
    '杭州':{spots:[`西湖风景区`,`灵隐寺`,`雷峰塔`,`西溪湿地`,`河坊街`,`宋城`,`九溪烟树`,`龙井村`,`钱塘江大桥`,`胡雪岩故居`,`六和塔`,`岳王庙`,`满陇桂雨`,`梅家坞`,`中国美院象山校区`],foods:[`西湖醋鱼`,`东坡肉`,`龙井虾仁`,`葱包桧`,`片儿川`,`定胜糕`,`叫花鸡`,`藕粉`],hotels:[`西湖周边民宿（推窗见湖，¥400-1000/晚）`,`灵隐寺禅意酒店（清幽雅致，¥500-1200/晚）`,`钱江新城商务酒店（现代舒适，¥400-900/晚）`],tips:[`西湖环湖约15km，建议分段游览或骑行`,`灵隐寺需购买飞来峰+灵隐寺两张票`,`龙井村可体验采茶炒茶`,`杭州公共自行车小红车1小时内免费`]},
    '三亚':{spots:[`亚龙湾`,`天涯海角`,`南山文化旅游区`,`蜈支洲岛`,`三亚湾椰梦长廊`,`大东海`,`亚特兰蒂斯水世界`,`鹿回头`,`热带天堂森林公园`,`西岛`,`大小洞天`,`海棠湾免税店`,`槟榔谷`,`呀诺达雨林`,`后海村`],foods:[`清补凉`,`抱罗粉`,`椰子鸡`,`和乐蟹`,`海鲜烧烤`,`水果炒冰`,`陵水酸粉`,`椰子饭`],hotels:[`亚龙湾度假酒店（一线海景，¥800-2500/晚）`,`大东海民宿（性价比高，¥300-700/晚）`,`海棠湾奢华度假村（高端体验，¥1500-5000/晚）`],tips:[`11月-3月是三亚最佳旅游季节`,`防晒霜SPF50+必备`,`海鲜去第一市场买好再去加工`,`蜈支洲岛建议报一日游团更划算`]},
    '广州':{spots:[`广州塔（小蛮腰）`,`白云山`,`陈家祠`,`沙面岛`,`越秀公园`,`长隆野生动物世界`,`珠江夜游`,`上下九步行街`,`圣心大教堂`,`中山纪念堂`,`广东省博物馆`,`永庆坊`,`海珠湿地`,`沙湾古镇`,`北京路步行街`],foods:[`广式早茶（陶陶居/点都德）`,`煲仔饭`,`云吞面`,`白切鸡`,`肠粉`,`烧鹅`,`双皮奶`,`艇仔粥`],hotels:[`天河商圈酒店（市中心便利，¥400-1000/晚）`,`沙面岛精品酒店（欧陆风情，¥500-1200/晚）`,`长隆主题酒店（亲子首选，¥800-2000/晚）`],tips:[`早茶建议9点前去占位`,`地铁用羊城通或乘车码`,`白云山建议坐缆车上山`,`长隆建议非周末前往人少`]},
    '重庆':{spots:[`洪崖洞`,`解放碑`,`磁器口古镇`,`长江索道`,`南山一棵树`,`武隆天生三桥`,`鹅岭二厂`,`李子坝轻轨站`,`大足石刻`,`观音桥`,`山城步道`,`弹子石老街`,`南滨路`,`白象居`,`仙女山`],foods:[`重庆火锅（佩姐/珮姐）`,`重庆小面`,`酸辣粉`,`毛血旺`,`辣子鸡`,`豆花饭`,`陈麻花`,`冰粉凉虾`],hotels:[`解放碑商圈酒店（交通核心，¥300-800/晚）`,`南滨路江景酒店（夜景绝佳，¥500-1200/晚）`,`武隆仙女山度假酒店（周边游，¥400-1000/晚）`],tips:[`火锅微辣=外地人的中辣`,`轻轨是最佳出行方式`,`洪崖洞亮灯时间19:00-23:00`,`导航在重庆经常失灵，多问路`]},
    '昆明':{spots:[`滇池海埂公园`,`石林风景区`,`翠湖公园`,`官渡古镇`,`云南民族村`,`东川红土地`,`西山龙门`,`斗南花市`,`九乡风景区`,`大观楼`,`圆通山`,`金马碧鸡坊`,`世界园艺博览园`,`西山森林公园`,`抚仙湖`],foods:[`过桥米线`,`汽锅鸡`,`宜良烤鸭`,`烧饵块`,`野生菌火锅`,`豆花米线`,`破酥包`,`玫瑰鲜花饼`],hotels:[`翠湖周边民宿（文艺清新，¥300-700/晚）`,`市中心商务酒店（交通便利，¥300-800/晚）`,`滇池度假酒店（湖景宜人，¥500-1500/晚）`],tips:[`昆明年温差小日温差大，带薄外套`,`斗南花市傍晚去最热闹`,`石林离市区约1.5小时`,`冬季红嘴鸥飞到滇池过冬`]},
    '拉萨':{spots:[`布达拉宫`,`大昭寺`,`八廓街`,`纳木错`,`羊卓雍措`,`色拉寺`,`哲蚌寺`,`罗布林卡`,`西藏博物馆`,`药王山`,`甘丹寺`,`扎基寺`,`念青唐古拉山`,`拉鲁湿地`,`南山公园`],foods:[`藏面`,`甜茶`,`牦牛肉`,`糌粑`,`酥油茶`,`藏式酸奶`,`藏包子`,`青稞酒`],hotels:[`八廓街藏式客栈（体验藏文化，¥200-500/晚）`,`拉萨市区供氧酒店（防高反，¥400-1000/晚）`,`拉萨瑞吉/香格里拉（奢华体验，¥1000-3000/晚）`],tips:[`到达第一天不要洗澡洗头`,`布达拉宫需提前1天预约`,`高原反应准备红景天和氧气瓶`,`尊重当地宗教习俗，寺庙内不拍照`]},
    '哈尔滨':{spots:[`中央大街`,`冰雪大世界`,`圣索菲亚大教堂`,`太阳岛`,`松花江`,`哈尔滨极地馆`,`伏尔加庄园`,`老道外`,`果戈里大街`,`黑龙江省博物馆`,`东北虎林园`,`龙塔`,`防洪纪念塔`,`亚布力滑雪场`,`雪乡`],foods:[`锅包肉`,`马迭尔冰棍`,`红肠`,`大列巴`,`杀猪菜`,`酱骨架`,`铁锅炖`,`格瓦斯`],hotels:[`中央大街附近酒店（欧陆风情，¥300-800/晚）`,`冰雪大世界周边（冬季首选，¥400-1200/晚）`,`松北区度假酒店（温泉+滑雪，¥500-1500/晚）`],tips:[`冰雪大世界12月底才开放`,`冬季温度-20°C以下穿羽绒服+防滑鞋`,`中央大街的面包石路雨天会滑`,`马迭尔冰棍全年都能吃`]},
    '厦门':{spots:[`鼓浪屿`,`厦门大学`,`环岛路`,`南普陀寺`,`曾厝垵`,`中山路步行街`,`园林植物园`,`沙坡尾`,`集美学村`,`白城沙滩`,`湖里山炮台`,`铁路文化公园`,`五缘湾湿地`,`八市海鲜市场`,`日光岩`],foods:[`沙茶面`,`海蛎煎`,`土笋冻`,`花生汤`,`烧肉粽`,`姜母鸭`,`同安封肉`,`馅饼`],hotels:[`鼓浪屿特色民宿（听海浪入眠，¥400-1000/晚）`,`曾厝垵文艺客栈（小清新风，¥300-700/晚）`,`环岛路海景酒店（沙滩近在咫尺，¥500-1500/晚）`],tips:[`鼓浪屿需提前买船票`,`环岛路适合骑行约2小时`,`八市是本地人最爱菜市场`,`厦门大学需预约进校`]},
};
const defaultPlan={spots:[`城市地标景点`,`博物馆/展览馆`,`特色历史文化街区`,`自然风光/公园`,`购物商圈`,`夜市/美食街`,`周边古镇`,`网红打卡地`,`特色体验`,`休闲放松`,`城市观景台`,`艺术创意区`,`名人故居`,`主题乐园`,`滨水步道`],foods:[`当地招牌菜`,`特色小吃`,`网红餐厅`,`夜市美食`,`老字号餐馆`,`甜品饮品`,`地道早餐`,`宵夜推荐`],hotels:[`市中心舒适酒店（交通便利，¥300-800/晚）`,`特色民宿（本地风情，¥200-600/晚）`,`品牌连锁酒店（品质稳定，¥400-1000/晚）`],tips:[`提前查看天气预报`,`下载当地交通App`,`热门景点提前预约`,`准备舒适的步行鞋`]};

function generateItinerary(city,days,fromCity,budget,prefs){
    const plan=aiPlans[city]||defaultPlan;
    const prefsList=prefs.length>0?prefs:[`culture`,`nature`,`food`];
    const prefLabels={culture:`🏛`,nature:`🌿`,food:`🍜`,photo:`📸`,relax:`🧘`,family:`👨‍👩‍👧`};
    const activePrefs=prefsList.map(p=>prefLabels[p]||``).filter(Boolean);
    const daysData=[];
    let si=0,fi=0,hi=0;
    const themes={3:[`城市经典`,`深度探索`,`休闲收官`],5:[`初识之城`,`文化沉浸`,`自然风光`,`美食寻味`,`自由探索`],7:[`抵达·初印象`,`历史·文化`,`自然·风光`,`美食·探店`,`深度·体验`,`周边·漫游`,`告别·回味`],10:[`抵达·初印象`,`历史·文化`,`自然·风光`,`博物·艺术`,`美食·探店`,`深度·体验`,`周边·漫游`,`小众·秘境`,`休闲·购物`,`告别·回味`]};
    const th=themes[days]||Array.from({length:days},(_,i)=>`第${i+1}天`);
    for(let d=0;d<days;d++){
        const slots={morning:[],afternoon:[],evening:[]};
        for(const time of [`morning`,`afternoon`,`evening`]){
            const cnt=time===`evening`?1:2;
            for(let s=0;s<cnt&&si<plan.spots.length;s++){const icon=time===`morning`?`🏛`:time===`afternoon`?`🎯`:`🌆`;if(!slots[time].find(a=>a.name===plan.spots[si]))slots[time].push({icon,name:plan.spots[si]});si++}
            if(si>=plan.spots.length)si=0;
        }
        daysData.push({day:d+1,theme:th[d],slots,food:plan.foods[fi%plan.foods.length],hotel:plan.hotels[hi%plan.hotels.length]});
        fi++;hi++;
    }
    return {city,days,fromCity,budget,prefs:activePrefs,daysData,tips:plan.tips};
}

function renderItinerary(it){
    const ft=it.fromCity?`从${it.fromCity}出发`:``;
    const bt=it.budget?` · ${it.budget}`:``;
    const pt=it.prefs.length>0?` · ${it.prefs.join(` `)}`:``;
    const tr=it.travelers?` · ${it.travelers}`:``;
    const md=it.modes?` · ${it.modes.join(` `)}`:``;
    const src = it._fallback ? `本地数据` : `AI 实时生成`;
    const favs=getFavorites();const isFaved=favs.some(f=>(f.id||f.name)===it.city);
    const cityPages={北京:`beijing`,上海:`shanghai`,成都:`chengdu`,西安:`xian`,杭州:`hangzhou`,三亚:`sanya`,广州:`guangzhou`,重庆:`chongqing`,昆明:`kunming`,拉萨:`lhasa`,哈尔滨:`haerbin`,厦门:`xiamen`};
    const cityPage=cityPages[it.city];
    const detailLink=cityPage?`<a href="cities/${cityPage}.html" class="ai-detail-link" style="display:inline-flex;align-items:center;gap:4px;margin-top:8px;font-size:13px;color:#165DFF;font-weight:600;text-decoration:none">📖 查看完整攻略 →</a>`:``;
    return `<div id="aiResult"><div class="ai-itinerary-header"><div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px"><div><h3>🗺️ ${it.city} · ${it.days}天深度游</h3><div class="ai-meta">${ft}${tr}${md}${bt}${pt} · ${src}</div>${detailLink}</div><button class="ai-fav-btn${isFaved?` favorited`:``}" onclick="event.stopPropagation();toggleItineraryFav(this,'${it.city}')" aria-label="收藏行程" title="收藏此行程"><span class="ai-fav-icon">${isFaved?`❤️`:`🤍`}</span></button></div></div>
    ${it.daysData.map(day=>`<div class="ai-day-card reveal"><div class="ai-day-header"><span class="ai-day-badge">Day ${day.day}</span><span class="ai-day-title">${day.theme}</span></div>
    <div class="ai-day-grid">
        <div class="ai-slot"><div class="ai-slot-label">☀️ 上午行程</div><div class="ai-slot-items">${day.slots.morning.map(s=>`<div class="ai-day-item"><span class="ai-item-icon">${s.icon}</span><span>${s.name}</span></div>`).join(``)}</div></div>
        <div class="ai-slot"><div class="ai-slot-label">🌤️ 下午行程</div><div class="ai-slot-items">${day.slots.afternoon.map(s=>`<div class="ai-day-item"><span class="ai-item-icon">${s.icon}</span><span>${s.name}</span></div>`).join(``)}</div></div>
        <div class="ai-slot"><div class="ai-slot-label">🌙 晚上行程</div><div class="ai-slot-items">${day.slots.evening.map(s=>`<div class="ai-day-item"><span class="ai-item-icon">${s.icon}</span><span>${s.name}</span></div>`).join(``)}</div></div>
        <div class="ai-slot ai-slot-food"><div class="ai-slot-label">🍜 美食推荐</div><div class="ai-day-item"><span class="ai-item-icon">🍜</span><span>${day.food}</span></div></div>
        <div class="ai-slot ai-slot-hotel"><div class="ai-slot-label">🏨 住宿建议</div><div class="ai-day-item"><span class="ai-item-icon">🏨</span><span>${day.hotel}</span></div></div>
    </div></div>`).join(``)}
    <div class="ai-tip-box"><h4>💡 实用贴士</h4><ul>${it.tips.map(t=>`<li>${t}</li>`).join(``)}</ul></div>
    <div class="ai-actions"><button class="ai-action-btn ai-btn-copy" onclick="copyItinerary()"><span class="ai-action-icon">📋</span> 一键复制</button><button class="ai-action-btn ai-btn-md" onclick="saveMarkdown()"><span class="ai-action-icon">📝</span> 导出 Markdown</button><button class="ai-action-btn ai-btn-pdf" onclick="saveAsPDF()"><span class="ai-action-icon">📄</span> 打印 PDF</button></div>
    <div class="ai-action-feedback" id="aiFeedback"></div></div>`;
}

function initAIPlanner(){
    console.log('[AI] initAIPlanner 初始化开始');
    const form=document.getElementById(`aiPlannerForm`);
    const wrapper=document.getElementById(`aiResultWrapper`);
    const content=document.getElementById(`aiResultContent`);
    if(!form||!wrapper||!content){
        console.error('[AI] 初始化失败 - 缺少DOM元素:',{form:!!form,wrapper:!!wrapper,content:!!content});
        return;
    }
    console.log('[AI] DOM元素就绪，绑定submit事件');
    form.addEventListener(`submit`,async (e)=>{
        e.preventDefault();
        console.log('[AI] 表单提交开始');
        const btn=document.getElementById(`aiGenerateBtn`);
        const fromCity=document.getElementById(`aiFrom`).value.trim();
        const city=document.getElementById(`aiCity`).value;
        const days=parseInt(document.getElementById(`aiDays`).value);
        const budget=document.getElementById(`aiBudget`).value;
        console.log('[AI] 表单数据:',{fromCity,city,days,budget});
        const prefs=Array.from(document.querySelectorAll(`#aiPrefs input:checked`)).map(cb=>cb.value);
        const travelersVal=document.getElementById(`aiTravelers`)?.value||``;
        const modes=Array.from(document.querySelectorAll(`#aiModes input:checked`)).map(cb=>cb.value);
        if(!fromCity){showToast(`请填写出发城市`,`error`);console.warn('[AI] 缺少出发城市');return;}
        if(!city){showToast(`请选择目的地城市`,`error`);console.warn('[AI] 缺少目的地');return;}
        if(!days){showToast(`请选择旅行天数`,`error`);console.warn('[AI] 缺少天数');return;}
        if(days<1||days>30){showToast(`旅行天数请在1-30天之间`,`error`);return;}
        console.log('[AI] 验证通过，开始生成...');
        const fromLabel=fromCity||`你的城市`;
        const budgetLabel=budget||`预算不限`;
        const prefsMap={culture:`文化`,nature:`自然`,food:`美食`,photo:`打卡`,relax:`休闲`,family:`亲子`};
        const prefsLabel=prefs.length>0?prefs.map(p=>prefsMap[p]||p).join(`·`):`综合`;
        const travelersMap={ '1':`1人独行`, '2':`2人结伴`, '3-5':`3-5人`, '6+':`6人+` };
        const travelersLabel=travelersMap[travelersVal]||``;
        const modeIcons={free:`🚶`,selfdrive:`🚗`,public:`🚇`,group:`🚌`,bike:`🚲`};
        const modesLabel=modes.length>0?modes.map(m=>modeIcons[m]||m).join(``):`🚶`;
        if(btn){btn.disabled=true;btn.innerHTML=`<span class="ai-btn-icon">⏳</span>AI 思考中……`;}
        wrapper.style.display=`block`;
        content.innerHTML=`
            <div class="ai-loading ai-loading-enhanced">
                <div class="ai-loading-compass">
                    <div class="compass-needle"></div>
                    <div class="compass-ring"></div>
                </div>
                <p class="ai-loading-title">AI 正在为你规划 ${fromLabel} → ${city} 的旅程</p>
                <p class="ai-loading-sub">${days}天深度游 · ${travelersLabel}${travelersLabel?` · `:``}${budgetLabel} · ${prefsLabel}</p>
                <div class="ai-loading-dots"><span></span><span></span><span></span><span></span></div>
            </div>`;
        wrapper.scrollIntoView({behavior:`smooth`,block:`nearest`});
        let itinerary = null;
        let apiError = null;
        if(API_CONFIG.apiKey){
            itinerary = await fetchAIItinerary(city,days,fromCity,budget,prefs,travelersVal,modes);
            if(!itinerary) apiError = `AI 接口调用失败`;
        }
        if(!itinerary){
            itinerary = generateItinerary(city,days,fromCity,budgetLabel,prefs);
            if(apiError) itinerary._fallback = true;
        }
        itinerary.travelers = travelersLabel;
        itinerary.modes = modesLabel;
        console.log('[AI] 行程生成完成:',{city:itinerary.city,days:itinerary.days,fallback:itinerary._fallback||false});
        content.innerHTML = renderItinerary(itinerary);
        console.log('[AI] innerHTML 已写入，长度:',content.innerHTML.length);
        if(!API_CONFIG.apiKey){
            content.innerHTML += `
                <div class="ai-api-notice">
                    <div class="ai-api-notice-icon">🔧</div>
                    <div class="ai-api-notice-body">
                        <strong>启用 AI 实时生成</strong>
                        <p>配置 DeepSeek API Key 即可获得更个性化的行程，而非本地预置数据。</p>
                        <p>获取 Key：<a href="https://platform.deepseek.com/api_keys" target="_blank" rel="noopener">platform.deepseek.com/api_keys</a></p>
                        <button class="ai-retry-btn" onclick="showAPIKeyPrompt()">⚡ 现在配置</button>
                    </div>
                </div>`;
        }else if(itinerary._fallback){
            content.innerHTML += `
                <div class="ai-error-box">
                    <span class="ai-error-icon">⚠️</span>
                    <span>AI 生成失败，已使用本地预置数据。请检查 API Key 或网络后重试。</span>
                    <button class="ai-retry-btn" onclick="retryAIGeneration()">🔄 重试</button>
                </div>`;
        }
        content.querySelectorAll(`.reveal`).forEach(el=>{
            const obs=new IntersectionObserver((entries,o)=>{entries.forEach(en=>{if(en.isIntersecting){en.target.classList.add(`visible`);o.unobserve(en.target)}})},{threshold:0.1});
            obs.observe(el);setTimeout(()=>el.classList.add(`visible`),50);
        });
        const label = itinerary._fallback ? `（本地数据）` : `（AI 实时生成✨）`;
        showToast(`✅ ${city} ${days}天行程已生成！${label}`,`success`);
        if(btn){btn.disabled=false;btn.innerHTML=`<span class="ai-btn-icon">✨</span>生成我的专属攻略`;}
        window._lastAIQuery = {city,days,fromCity,budget,prefs,fromLabel,budgetLabel,prefsLabel,travelersVal,modes};
    });
}

async function retryAIGeneration(){
    const q = window._lastAIQuery;
    if(!q||!API_CONFIG.apiKey){showToast(`请先配置 API Key` ,`error`);return;}
    const content = document.getElementById(`aiResultContent`);
    if(!content) return;
    content.innerHTML=`<div class="ai-loading ai-loading-enhanced"><div class="ai-loading-compass"><div class="compass-needle"></div><div class="compass-ring"></div></div><p class="ai-loading-title">正在重试……</p><div class="ai-loading-dots"><span></span><span></span><span></span><span></span></div></div>`;
    const itinerary = await fetchAIItinerary(q.city,q.days,q.fromCity,q.budget,q.prefs,q.travelersVal,q.modes);
    if(itinerary){itinerary.travelers=q.travelersVal?{1:`1人独行`,2:`2人结伴`,'3-5':`3-5人`,'6+':`6人+`}[q.travelersVal]:``;const mi={free:`🚶`,selfdrive:`🚗`,public:`🚇`,group:`🚌`,bike:`🚲`};itinerary.modes=(q.modes||[]).length>0?q.modes.map(m=>mi[m]||m).join(``):`🚶`;content.innerHTML=renderItinerary(itinerary);showToast(`✅ AI 实时行程已生成！✨`,`success`)}
    else{const fallback=generateItinerary(q.city,q.days,q.fromCity,q.budgetLabel,q.prefs);fallback._fallback=true;content.innerHTML=renderItinerary(fallback);showToast(`⚠️ 重试失败，使用本地数据`,`info`)}
}

function showAPIKeyPrompt(){
    const key = prompt(`请输入你的 DeepSeek API Key（sk-xxx...）：`);
    if(!key) return;
    if(!key.startsWith(`sk-`)){showToast(`API Key 格式不正确，应以 sk- 开头`,`error`);return;};
    API_CONFIG.apiKey = key;
    try{localStorage.setItem(`ds_api_key`,key)}catch(e){}
    showToast(`✅ API Key 已配置！现在可以实时生成了`,`success`);
    retryAIGeneration();
}

(function(){
    try{const saved=localStorage.getItem(`ds_api_key`);if(saved)API_CONFIG.apiKey=saved}catch(e){}
})();

function adjustDays(delta){const i=document.getElementById(`aiDays`);if(!i)return;let v=parseInt(i.value)||1;v=Math.max(1,Math.min(30,v+delta));i.value=v;}
function showAIFeedback(msg,type){const el=document.getElementById(`aiFeedback`);if(!el)return;el.textContent=msg;el.className=`ai-action-feedback ai-fb-${type}`;el.style.display=`block`;setTimeout(()=>{el.style.display=`none`},4000);}
function copyItinerary(){const card=document.getElementById(`aiResult`);if(!card)return;const header=card.querySelector(`.ai-itinerary-header`)?card.querySelector(`.ai-itinerary-header`).textContent.trim():``;const meta=card.querySelector(`.ai-meta`)?card.querySelector(`.ai-meta`).textContent.trim():``;let text=`${header}\n${meta}\n${`─`.repeat(40)}\n`;card.querySelectorAll(`.ai-day-header,.ai-slot-label,.ai-day-item,.ai-tip-box li`).forEach(el=>{if(el.classList.contains(`ai-day-header`))text+=`\n${el.textContent.trim()}\n${`─`.repeat(30)}\n`;else if(el.classList.contains(`ai-slot-label`))text+=`\n${el.textContent.trim()}\n`;else if(el.classList.contains(`ai-day-item`)||el.tagName===`LI`)text+=`  • ${el.textContent.trim()}\n`});navigator.clipboard.writeText(text.trim()).then(()=>showAIFeedback(`✅ 攻略已复制到剪贴板！`,`success`)).catch(()=>showAIFeedback(`❌ 复制失败，请手动复制`,`error`));}
function saveAsPDF(){showAIFeedback(`📄 正在打开打印对话框`,`info`);setTimeout(()=>window.print(),300);}

function saveMarkdown(){
    const card=document.getElementById(`aiResult`);
    if(!card) return;
    const header=card.querySelector(`.ai-itinerary-header`)?.textContent.trim()||``;
    const meta=card.querySelector(`.ai-meta`)?.textContent.trim()||``;
    let md=`# ${header}\n> ${meta}\n\n---\n\n`;
    card.querySelectorAll(`.ai-day-card`).forEach(dayCard=>{
        const badge=dayCard.querySelector(`.ai-day-badge`)?.textContent.trim()||``;
        const title=dayCard.querySelector(`.ai-day-title`)?.textContent.trim()||``;
        md+=`## ${badge} — ${title}\n\n`;
        dayCard.querySelectorAll(`.ai-slot`).forEach(slot=>{
            const label=slot.querySelector(`.ai-slot-label`)?.textContent.trim()||``;
            md+=`### ${label}\n`;
            slot.querySelectorAll(`.ai-day-item span:last-child`).forEach(item=>{
                md+=`- ${item.textContent.trim()}\n`;
            });
            md+=`\n`;
        });
    });
    const tipBox=card.querySelector(`.ai-tip-box`);
    if(tipBox){
        md+=`## 💡 实用贴士\n\n`;
        tipBox.querySelectorAll(`li`).forEach(li=>md+=`- ${li.textContent.trim()}\n`);
    }
    const blob=new Blob([md],{type:`text/markdown;charset=utf-8`});
    const url=URL.createObjectURL(blob);
    const a=document.createElement(`a`);
    const cityName=(header.match(/[\u4e00-\u9fa5]+/g)||[]).join(``).slice(0,10)||`行程`;
    const date=new Date().toISOString().slice(0,10);
    a.href=url;a.download=`${cityName}_${date}_攻略.md`;
    document.body.appendChild(a);a.click();
    setTimeout(()=>{document.body.removeChild(a);URL.revokeObjectURL(url)},100);
    showAIFeedback(`✅ Markdown 已下载！`,`success`);
}

function loadExample(city){
    const examples={
        '北京':{from:`上海`,days:3,budget:`5000-10000`,prefs:[`culture`,`food`],travelers:`3-5`,modes:[`free`,`public`]},
        '成都':{from:`深圳`,days:4,budget:`3000-5000`,prefs:[`food`,`relax`,`photo`],travelers:`2`,modes:[`free`,`bike`]},
        '三亚':{from:`北京`,days:5,budget:`10000-20000`,prefs:[`nature`,`family`,`photo`],travelers:`3-5`,modes:[`free`,`selfdrive`]},
    };
    const ex=examples[city];
    if(!ex) return;
    document.getElementById(`aiFrom`).value=ex.from;
    document.getElementById(`aiCity`).value=city;
    document.getElementById(`aiDays`).value=ex.days;
    document.getElementById(`aiBudget`).value=ex.budget;
    document.getElementById(`aiTravelers`).value=ex.travelers;
    document.querySelectorAll(`#aiPrefs input[type=checkbox]`).forEach(cb=>cb.checked=false);
    ex.prefs.forEach(p=>{const cb=document.querySelector(`#aiPrefs input[value=${p}]`);if(cb)cb.checked=true});
    document.querySelectorAll(`#aiModes input[type=checkbox]`).forEach(cb=>cb.checked=false);
    ex.modes.forEach(m=>{const cb=document.querySelector(`#aiModes input[value=${m}]`);if(cb)cb.checked=true});
    document.getElementById(`ai-planner`)?.scrollIntoView({behavior:`smooth`,block:`start`});
    showToast(`✅ 已加载「${city}」示例配置，点击生成即可！`,`success`);
}

const foodData = [
    { name:'北京烤鸭', city:'北京', emoji:'🦆', desc:'枣木挂炉烤足一小时，鸭皮酥脆到咔嚓响。老师傅片鸭的刀工像一场表演，108片薄厚均匀。裹上甜面酱、葱丝、黄瓜条，一口下去——嗯，六百年帝都味儿。', price:'¥198/只', tags:['必吃招牌','老字号','宴客首选'] },
    { name:'成都火锅', city:'成都', emoji:'🫕', desc:'牛油锅底翻滚着二荆条和汉源花椒，空气里都是麻辣鲜香。毛肚涮七秒刚好脆弹，鹅肠在红汤里打个滚就熟。辣到冒汗喝一口唯怡豆奶——冰火两重天。', price:'¥120/人', tags:['无辣不欢','深夜食堂','市井烟火'] },
    { name:'西安羊肉泡馍', city:'西安', emoji:'🍲', desc:'自己动手把坨坨馍掰成黄豆粒大小，后厨用羊肉浓汤煮透。吸饱汤汁的馍粒软糯不失嚼劲，配上糖蒜和辣酱，一碗下肚暖到脚底。十三朝古都的过冬神器。', price:'¥38/碗', tags:['碳水快乐','冬日暖胃','千年老味'] },
    { name:'广州早茶', city:'广州', emoji:'🥟', desc:'虾饺皮透亮能看见粉嫩的虾仁，凤爪蒸得骨肉分离入口即化。一盅普洱配两件点心，阿公阿婆能坐一上午。在广州，没有什么是"得闲饮茶"解决不了的。', price:'¥80/人', tags:['一盅两件','慢生活','广式经典'] },
    { name:'上海小笼包', city:'上海', emoji:'🥟', desc:'皮薄到透光，轻轻一戳琥珀色的汤汁就涌出来。记住十二字口诀：轻轻提、慢慢移、先开窗、后喝汤。南翔馒头店门口的长队说明了一切。', price:'¥35/笼', tags:['爆汁警告','排队也值','海派经典'] },
    { name:'重庆小面', city:'重庆', emoji:'🍜', desc:'碗底铺着花椒面、油辣子、姜蒜水、榨菜粒，滚烫的骨头汤一冲香气四溢。二两面条在沸水里翻滚十几秒捞出，撒上葱花和酥黄豆。坐在马路边的塑料凳上呼噜呼噜吃完——这才叫重庆早晨。', price:'¥12/碗', tags:['街头灵魂','麻辣鲜香','早餐之王'] }
];

function renderFood(){
    const g=document.getElementById(`foodGrid`);if(!g)return;
    const s=document.getElementById(`foodSkeleton`);if(s)s.classList.add(`loaded`);
    const colors={北京:['#C62828','#FF8A65'],成都:['#E65100','#FFAB91'],西安:['#5D4037','#8D6E63'],广州:['#00695C','#4DB6AC'],上海:['#AD1457','#F48FB1'],重庆:['#1565C0','#64B5F6']};
    g.innerHTML=foodData.map(f=>{const[c1,c2]=colors[f.city]||['#1565C0','#64B5F6'];return`<div class="food-card"><div class="food-card-image"><div class="food-img-placeholder" style="background:linear-gradient(135deg,${c1},${c2});"><span class="food-img-emoji">${f.emoji}</span></div></div><div class="food-card-body"><span class="food-card-country">${f.city} · ${f.price}</span><h4 class="food-card-title">${f.name}</h4><p class="food-card-desc">${f.desc}</p><div class="food-card-tags">${f.tags.map(t=>`<span class="food-tag">${t}</span>`).join(``)}</div></div></div>`}).join(``);
}
renderFood();

function loadDemoItinerary(){const w=document.getElementById(`aiResultWrapper`),c=document.getElementById(`aiResultContent`);if(!w||!c)return;w.style.display=`block`;c.innerHTML=`<div class="ai-loading ai-loading-enhanced"><div class="ai-loading-compass"><div class="compass-needle"></div><div class="compass-ring"></div></div><p class="ai-loading-title">AI 正在生成示例攻略……</p><div class="ai-loading-dots"><span></span><span></span><span></span><span></span></div></div>`;w.scrollIntoView({behavior:`smooth`,block:`nearest`});setTimeout(()=>{const s={city:`北京`,days:3,fromCity:`上海`,budget:`¥5,000–10,000`,prefs:[`🏛`,`🍜`,`📸`],tips:[`故宫需提前7天预约`,`长城建议去慕田峪段`,`地铁下载亿通行App`,`春秋早晚温差大`],daysData:[{day:1,theme:`城市经典`,slots:{morning:[{icon:`🏛`,name:`天安门广场`},{icon:`🏛`,name:`故宫博物院`}],afternoon:[{icon:`🎯`,name:`景山公园`},{icon:`🎯`,name:`北海公园`}],evening:[{icon:`🌆`,name:`南锣鼓巷`}]},food:`北京烤鸭（全聚德/便宜坊）`,hotel:`四合院民宿（南锣鼓巷附近，¥400-800/晚）`},{day:2,theme:`皇城气韵`,slots:{morning:[{icon:`🏛`,name:`八达岭长城`},{icon:`🏛`,name:`颐和园`}],afternoon:[{icon:`🎯`,name:`天坛公园`},{icon:`🎯`,name:`雍和宫`}],evening:[{icon:`🌆`,name:`什刹海酒吧街`}]},food:`涮羊肉（东来顺）`,hotel:`王府井商圈酒店（出行便利，¥500-1200/晚）`},{day:3,theme:`文艺漫步`,slots:{morning:[{icon:`🏛`,name:`798艺术区`},{icon:`🏛`,name:`国家博物馆`}],afternoon:[{icon:`🎯`,name:`三里屯太古里`},{icon:`🎯`,name:`恭王府`}],evening:[{icon:`🌆`,name:`鸟巢水立方夜景`}]},food:`炸酱面（老北京炸酱面馆）`,hotel:`三里屯精品酒店（潮流聚集地，¥600-1500/晚）`}]};c.innerHTML=renderItinerary(s);showToast(`✅ 示例攻略已生成！`,`success`)},800);}

function getFavorites(){try{return JSON.parse(localStorage.getItem(`travelFavorites`)||`[]`)}catch(e){return[]}}
window.getFavorites=getFavorites;
function saveFavorites(favs){try{localStorage.setItem(`travelFavorites`,JSON.stringify(favs))}catch(e){}}
function toggleRankFav(btn, city) {
    const icon = btn.querySelector(`.rank-action-icon`);
    const count = btn.querySelector(`.rank-action-count`);
    const isFaved = icon.textContent === `❤️`;
    const favs=getFavorites();
    if(isFaved){
        icon.textContent = `🤍`;count.textContent = parseInt(count.textContent) - 1;
        const idx=favs.findIndex(f=>f.id===city||f.name===city);if(idx>=0)favs.splice(idx,1);
    }else{
        icon.textContent = `❤️`;icon.style.transform = `scale(1.4)`;
        setTimeout(() => icon.style.transform = `scale(1)`, 200);
        count.textContent = parseInt(count.textContent) + 1;
        favs.push({id:city,name:city,time:new Date().toISOString()});
        btn.style.animation = `heartBeat 0.4s ease`;setTimeout(() => btn.style.animation = ``, 400);
    }
    btn.classList.toggle(`favorited`,!isFaved);
    saveFavorites(favs);
}
(function restoreFavs(){
    const favs=getFavorites();
    if(favs.length===0)return;
    const favIds=new Set(favs.map(f=>f.id||f.name));
    document.querySelectorAll(`.rank-fav-btn`).forEach(btn=>{
        const onclick=btn.getAttribute(`onclick`)||``;
        const m=onclick.match(/toggleRankFav\(this,'([^']+)'\)/);
        if(m&&favIds.has(m[1])){const icon=btn.querySelector(`.rank-action-icon`);if(icon)icon.textContent=`❤️`;btn.classList.add(`favorited`)}
    });
})();
function toggleRankLike(btn, city) {
    const icon = btn.querySelector(`.rank-action-icon`);
    const count = btn.querySelector(`.rank-action-count`);
    const isLiked = icon.textContent === `👍🏻`;
    icon.textContent = isLiked ? `👍` : `👍🏻`;
    icon.style.transform = `scale(1.3)`;
    setTimeout(() => icon.style.transform = `scale(1)`, 200);
    count.textContent = isLiked ? parseInt(count.textContent) - 1 : parseInt(count.textContent) + 1;
}
function toggleItineraryFav(btn,city){
    const icon=btn.querySelector(`.ai-fav-icon`);if(!icon)return;
    const isFaved=icon.textContent===`❤️`;
    const favs=getFavorites();
    if(isFaved){
        icon.textContent=`🤍`;btn.classList.remove(`favorited`);
        const idx=favs.findIndex(f=>(f.id||f.name)===city);if(idx>=0)favs.splice(idx,1);
    }else{
        icon.textContent=`❤️`;btn.classList.add(`favorited`);
        favs.push({id:city,name:city,time:new Date().toISOString()});
        icon.style.transform=`scale(1.4)`;setTimeout(()=>icon.style.transform=`scale(1)`,200);
    }
    saveFavorites(favs);
    showToast(isFaved?`已取消收藏「${city}」`:`已收藏「${city}」行程`,isFaved?`info`:`success`);
}
document.addEventListener(`DOMContentLoaded`, () => {
    setTimeout(() => {
        document.querySelectorAll(`.rank-fav-btn .rank-action-count`).forEach(el => {
            el.textContent = Math.floor(Math.random() * 1500) + 200;
        });
        document.querySelectorAll(`.rank-like-btn .rank-action-count`).forEach(el => {
            el.textContent = Math.floor(Math.random() * 3000) + 500;
        });
    }, 200);
});

function initSearch(){
    const input=document.getElementById(`navSearchInput`);
    const results=document.getElementById(`navSearchResults`);
    if(!input||!results)return;
    const flat=[];
    regionData.forEach(r=>{flat.push({type:`region`,name:r.name,id:r.id,icon:r.icon});r.provinces.forEach(p=>{flat.push({type:`province`,name:p.name,region:r.id,regionName:r.name});p.cities.forEach(c=>{flat.push({type:`city`,name:c,region:r.id,regionName:r.name,province:p.name})})})});
    hotDestinations.forEach(d=>flat.push({type:`hot`,name:d.name,id:d.id}));
    Object.keys(aiPlans).forEach(city=>flat.push({type:`ai-city`,name:city,id:city}));
    countries.forEach(c=>flat.push({type:`country`,name:c.name,id:c.id}));
    input.addEventListener(`input`,()=>{
        const q=input.value.trim().toLowerCase();
        if(q.length<1){results.classList.remove(`active`);return;}
        const matches=flat.filter(item=>item.name.toLowerCase().includes(q)).slice(0,8);
        if(matches.length===0){results.classList.remove(`active`);return;}
        results.innerHTML=matches.map((m,i)=>{
            let icon=m.type===`region`?m.icon:m.type===`province`?`📍`:m.type===`city`?`🏙️`:m.type===`country`?`🌍`:m.type===`ai-city`?`🤖`:`🔥`;
            let sub=m.type===`province`?m.regionName:m.type===`city`?`${m.province} · ${m.regionName}`:m.type===`country`?`海外目的地`:m.type===`ai-city`?`AI智能规划`:m.type===`hot`?`热门目的地`:``;
            let tag=m.type===`region`?`地区`:m.type===`province`?`省份`:m.type===`city`?`城市`:m.type===`country`?`国家`:m.type===`ai-city`?`AI`:m.type===`hot`?`热门`:``;
            return`<div class="nav-search-item" data-id="${m.id||m.name}" data-type="${m.type}" data-index="${i}"><span class="nav-search-icon">${icon}</span><div><div class="nav-search-name">${m.name}<span class="nav-search-tag">${tag}</span></div>${sub?`<div class="nav-search-sub">${sub}</div>`:``}</div></div>`;
        }).join(``);
        results.classList.add(`active`);
    });
    results.addEventListener(`click`,(e)=>{
        const item=e.target.closest(`.nav-search-item`);
        if(!item)return;
        handleSearchItem(item);
        results.classList.remove(`active`);
        input.value=``;
    });
    input.addEventListener(`keydown`,(e)=>{
        const items=results.querySelectorAll(`.nav-search-item`);
        if(!items.length||!results.classList.contains(`active`))return;
        let curIdx=-1;
        items.forEach((el,i)=>{if(el.classList.contains(`active`))curIdx=i});
        if(e.key===`ArrowDown`){e.preventDefault();curIdx=(curIdx+1)%items.length;items.forEach(el=>el.classList.remove(`active`));items[curIdx].classList.add(`active`);items[curIdx].scrollIntoView({block:`nearest`});}
        else if(e.key===`ArrowUp`){e.preventDefault();curIdx=curIdx<=0?items.length-1:curIdx-1;items.forEach(el=>el.classList.remove(`active`));items[curIdx].classList.add(`active`);items[curIdx].scrollIntoView({block:`nearest`});}
        else if(e.key===`Enter`){e.preventDefault();if(curIdx>=0){handleSearchItem(items[curIdx]);results.classList.remove(`active`);input.value=``;}}
        else if(e.key===`Escape`){results.classList.remove(`active`);input.blur();}
    });
    function handleSearchItem(item){
        const type=item.dataset.type,id=item.dataset.id;
        if(type===`region`){
            const panel=document.querySelector(`.region-panel[data-region="${id}"]`);
            if(panel&&!panel.classList.contains(`open`)) toggleRegion(id);
            setTimeout(()=>{const h=document.querySelector(`.region-header[onclick*="${id}"]`);if(h)h.scrollIntoView({behavior:`smooth`,block:`start`})},350);
        }else if(type===`city`||type===`hot`||type===`ai-city`){
            document.getElementById(`aiCity`).value=id;
            document.getElementById(`ai-planner`)?.scrollIntoView({behavior:`smooth`});
        }else if(type===`province`){
            document.getElementById(`regions`)?.scrollIntoView({behavior:`smooth`});
        }else if(type===`country`){
            window.location.href=`countries/${id}.html`;
        }
    }
    document.addEventListener(`click`, (e) => { if(!input.contains(e.target)&&!results.contains(e.target)) results.classList.remove(`active`); });
}


function updateNavbar(){const n=document.getElementById(`navbar`);if(!n)return;n.classList.toggle(`scrolled`,window.scrollY>50);}
function updateActiveNavLink(){const ss=document.querySelectorAll(`section[id]`);const nl=document.querySelectorAll(`.nav-link:not(.nav-dropdown-toggle)`);let cur=`home`;ss.forEach(s=>{if(window.scrollY>=s.offsetTop-120)cur=s.getAttribute(`id`)});nl.forEach(l=>l.classList.toggle(`active`,l.getAttribute(`href`)===`#`+cur));}
function updateBackToTop(){const b=document.getElementById(`backToTop`);if(b)b.classList.toggle(`visible`,window.scrollY>300);}
function updateScrollProgress(){const p=document.getElementById(`scroll-progress`);if(!p)return;const h=document.documentElement.scrollHeight-window.innerHeight;p.style.width=h>0?Math.min((window.scrollY/h)*100,100)+`%`:`0%`;}
function initHamburger(){const h=document.getElementById(`hamburger`),m=document.getElementById(`navMenu`);if(!h||!m)return;h.addEventListener(`click`,()=>{const a=m.classList.toggle(`active`);h.classList.toggle(`active`);document.body.style.overflow=a?`hidden`:``});m.querySelectorAll(`.nav-link,.dropdown-link`).forEach(l=>l.addEventListener(`click`,()=>{m.classList.remove(`active`);h.classList.remove(`active`);document.body.style.overflow=``}));}
function initDropdown(){const d=document.getElementById(`region-menu`),t=document.getElementById(`regionToggle`);if(!d||!t)return;t.addEventListener(`click`,(e)=>{e.preventDefault();e.stopPropagation();d.classList.toggle(`open`)});document.addEventListener(`click`,(e)=>{if(!d.contains(e.target))d.classList.remove(`open`)});d.querySelectorAll(`.dropdown-link`).forEach(l=>l.addEventListener(`click`,()=>d.classList.remove(`open`)));}
window.addEventListener(`scroll`,()=>{updateNavbar();updateActiveNavLink();updateBackToTop();updateScrollProgress()},{passive:true});
document.getElementById(`backToTop`)?.addEventListener(`click`,()=>window.scrollTo({top:0,behavior:`smooth`}));
animateCounters();
const planForm=document.getElementById('planForm');
if(planForm){planForm.addEventListener('submit',function(e){e.preventDefault();const dest=document.getElementById('planDestination')?.value;const days=document.getElementById('planDays')?.value;const budget=document.getElementById('planBudget')?.value;const date=document.getElementById('planDate')?.value;const notes=document.getElementById('planNotes')?.value;if(!dest||!days||!budget){showToast('请填写目的地、天数和预算','error');return} const planCard=document.getElementById('planCard');const planResult=document.getElementById('planResult');if(!planCard||!planResult)return;const destName=document.getElementById('planDestination')?.selectedOptions[0]?.text||dest;const dayNum=parseInt(days);let html=`<h3>✈️ ${destName} · ${days}天行程</h3><div class="plan-header-card"><div class="plan-header-top"><span class="plan-header-flag">🗺️</span><div><div class="plan-header-title">${destName}</div><div class="plan-header-meta"><span>📅 ${days}天</span><span>💰 ${budget==='budget'?'经济型':budget==='mid'?'舒适型':'豪华型'}</span>${date?`<span>📆 ${date}</span>`:''}</div></div></div>${notes?`<div class="plan-notes">💬 ${notes}</div>`:''}</div>`;const spots=['城市地标','博物馆','历史文化街区','自然风光','购物商圈','夜市美食街','周边古镇','网红打卡地'];for(let d=1;d<=dayNum;d++){const spot1=spots[(d-1)%spots.length];const spot2=spots[(d+1)%spots.length];const spot3=spots[(d+2)%spots.length];html+=`<div class="plan-day"><h4>📋 第${d}天</h4><div class="plan-day-schedule"><div class="plan-time-block"><span class="plan-time-icon">🌅</span><span class="plan-time-label">上午</span><span class="plan-time-content">${spot1}</span></div><div class="plan-time-block"><span class="plan-time-icon">☀️</span><span class="plan-time-label">下午</span><span class="plan-time-content">${spot2}</span></div><div class="plan-time-block"><span class="plan-time-icon">🌙</span><span class="plan-time-label">晚上</span><span class="plan-time-content">${spot3}</span></div></div></div>`}html+=`<div class="plan-summary-section"><h4>📝 温馨提示</h4><p>提前查看天气预报，下载当地交通App，热门景点提前预约，准备舒适的步行鞋。</p></div>`;planCard.innerHTML=html;planResult.style.display='block';planResult.scrollIntoView({behavior:'smooth',block:'center'});showToast('✅ 旅行计划已生成！','success')})}
const msgForm=document.getElementById('messageForm');if(msgForm){const charCount=document.getElementById('charCount');const msgContent=document.getElementById('msgContent');if(msgContent&&charCount){msgContent.addEventListener('input',function(){const len=this.value.length;charCount.textContent=len;charCount.parentElement.classList.toggle('warning',len>400);charCount.parentElement.classList.toggle('danger',len>480)})}msgForm.addEventListener('submit',function(e){const name=document.getElementById('msgName')?.value.trim();const msg=document.getElementById('msgContent')?.value.trim();if(!name){e.preventDefault();showToast('请填写昵称','error');return}if(!msg){e.preventDefault();showToast('请填写留言内容','error');return}if(msg.length<2){e.preventDefault();showToast('留言内容至少2个字符','error');return}showToast('✅ 留言发布成功！','success')})}

function showToast(msg,type){const c=document.getElementById(`toastContainer`);if(!c)return;const t=document.createElement(`div`);t.className=`toast ${type||``}`;t.textContent=msg;c.appendChild(t);setTimeout(()=>{if(t.parentNode)t.remove()},3100);}
function animateCounters(){const nums=document.querySelectorAll('.stat-number[data-target]');if(!nums.length)return;const observer=new IntersectionObserver((entries)=>{entries.forEach(entry=>{if(entry.isIntersecting){const el=entry.target;const target=parseInt(el.getAttribute('data-target'));const suffix=el.getAttribute('data-suffix')||'';const duration=2000;const start=performance.now();function update(now){const elapsed=now-start;const progress=Math.min(elapsed/duration,1);const eased=1-Math.pow(1-progress,3);el.textContent=Math.floor(eased*target)+suffix;if(progress<1)requestAnimationFrame(update);else el.textContent=target+suffix}requestAnimationFrame(update);observer.unobserve(el)}})},{threshold:0.5});nums.forEach(n=>observer.observe(n))}

(function(){
    const obs=new IntersectionObserver((es)=>{es.forEach(e=>{if(e.isIntersecting){const t=e.target;t.classList.add(`visible`);if(t.classList.contains(`reveal`))t.classList.add(`revealed`);obs.unobserve(t)}})},{threshold:0.12,rootMargin:`0px 0px -30px 0px`});
    function observe(){
        document.querySelectorAll(`.section-header,.region-panel,.hot-card,.city-card,.tip-card,.contact-info-card`).forEach((el,i)=>{
            if(!el.classList.contains(`reveal`)){el.classList.add(`reveal`);const p=el.parentElement;if(p&&(p.classList.contains(`hot-carousel-slide`)||p.classList.contains(`tips-grid`)||p.classList.contains(`cities-grid`))){const idx=Array.from(p.children).indexOf(el);el.classList.add(`reveal-delay-${(idx%3)+1}`)}}
            obs.observe(el);
        });
        document.querySelectorAll(`.reveal:not(.visible)`).forEach(el=>{obs.observe(el)});
        document.querySelectorAll(`.section-header:not(.reveal)`).forEach(el=>{el.classList.add(`reveal`);obs.observe(el)});
        const revealParents=document.querySelectorAll(`.ai-day-grid,.foodGrid,.regionsAccordion`);
        revealParents.forEach(p=>{
            const children=p.querySelectorAll(`:scope > .reveal`);
            children.forEach((el,i)=>{el.style.transitionDelay=`${i*0.08}s`});
        });
    }
    observe();
    const mo=new MutationObserver(()=>observe());mo.observe(document.body,{childList:true,subtree:true});
})();

function toggleTheme(){const b=document.documentElement;const isDark=b.getAttribute(`data-theme`)===`dark`;b.setAttribute(`data-theme`,isDark?``:`dark`);const btn=document.getElementById(`themeToggle`);if(btn)btn.textContent=isDark?`🌙`:`☀️`;try{localStorage.setItem(`theme`,isDark?`light`:`dark`)}catch(e){}}
(function(){try{const t=localStorage.getItem(`theme`);if(t===`dark`)document.documentElement.setAttribute(`data-theme`,`dark`);const btn=document.getElementById(`themeToggle`);if(btn)btn.textContent=document.documentElement.getAttribute(`data-theme`)===`dark`?`☀️`:`🌙`}catch(e){}})();

document.addEventListener(`DOMContentLoaded`,()=>{
    initHamburger();
    initDropdown();
    initAIPlanner();
    initSearch();
});
