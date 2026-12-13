(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const input = $('artist'), list = $('suggestions'), status = $('status'), card = $('card');
  const normalize = s => s.normalize('NFKC').trim().toLocaleLowerCase('ru').replace(/\s+/g, ' ');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  let artists = [], general = [], index = new Map(), suggestions = [], active = -1, current = null, last = '', rolling = false;
  let inputRevision = 0, pendingSearch = null, rollTimer = 0;
  const identity = (a,p) => `${a.id}:${p.id}:${p.quote}`;
  const randomIndex = length => {
    if (window.crypto?.getRandomValues) { const n = new Uint32Array(1); crypto.getRandomValues(n); return n[0] % length; }
    return Math.floor(Math.random() * length);
  };
  function close() { list.hidden = true; input.setAttribute('aria-expanded','false'); input.removeAttribute('aria-activedescendant'); active = -1; }
  function show(a, random = false, preserveQuery = false) {
    const pool = a.posts.filter(p => identity(a,p) !== last);
    const p = (pool.length ? pool : a.posts)[randomIndex(pool.length || a.posts.length)];
    current = a; last = identity(a,p);
    $('quote').textContent = p.quote; $('artist-name').textContent = a.name;
    $('artist-name').hidden = !!a.general; $('quote-position').hidden = !!a.general;
    if(p.kind === 'aphorism') card.dataset.kind='aphorism'; else delete card.dataset.kind;
    const marked = a.id === 'oxxxymiron';
    if (marked) { const star = document.createElement('sup'); star.textContent = '*'; star.setAttribute('aria-label','См. примечание об иностранном агенте'); $('artist-name').append(star); $('artist-name').setAttribute('aria-describedby','artist-notice'); } else $('artist-name').removeAttribute('aria-describedby');
    $('artist-notice').hidden = !marked;
    const year = Number.isInteger(p.year) && p.year >= 2000 && p.year <= 2100 ? p.year : null;
    $('quote-year').hidden = !year; $('quote-year').textContent = year ? String(year) : ''; if(year) { $('quote-year').dateTime=String(year); $('quote-year').title='Год публикации WARHOL'; }

    $('quote-position').textContent = `${a.posts.indexOf(p)+1} / ${a.posts.length}`;
    $('source').href = `tg://resolve?domain=warhol&post=${p.id}`; $('source').removeAttribute('target'); $('source-web').href=p.url; $('source-web').hidden=false; $('source').hidden = false;
    $('source').setAttribute('aria-label',a.general ? 'Читать пост WARHOL (в Telegram; ссылка «В браузере» рядом)' : `Читать пост WARHOL об артисте ${a.name} (в Telegram; ссылка «В браузере» рядом)`);
    $('next').hidden = !!a.general || a.posts.length < 2;
    card.setAttribute('aria-busy','false');
    card.classList.remove('changing'); void card.offsetWidth; card.classList.add('changing');
    if (!preserveQuery) { input.value = a.general ? '' : a.name; close(); }
    status.textContent = random ? 'Случай выбрал. Теперь можно послушать.' : `Из архива: ${a.name}.`;
    try { history.replaceState(null,'',a.general ? location.pathname + location.search : `#${encodeURIComponent(a.id)}`); } catch {}
  }
  function lookup(query) {
    const exact = index.get(normalize(query));
    if (exact?.length === 1) { show(exact[0]); return true; }
    renderSuggestions();
    if (normalize(query) && suggestions.length === 1 && (!exact || exact.length === 1)) { show(suggestions[0]); return true; }
    status.textContent = suggestions.length ? 'Выберите артиста из подсказок: точного совпадения пока нет.' : 'Такого имени пока нет в каталоге. Попробуйте другое написание или нажмите «Рандомная цитата».';
    return false;
  }
  function renderSuggestions() {
    const q = normalize(input.value); list.replaceChildren(); active = -1;
    input.removeAttribute('aria-activedescendant');
    if (!q) { suggestions = []; close(); return; }
    suggestions = artists.map(a => ({a, score: a.keys.some(k=>k===q)?0:a.keys.some(k=>k.startsWith(q))?1:a.keys.some(k=>k.includes(q))?2:9})).filter(x=>x.score<9).sort((a,b)=>a.score-b.score || a.a.name.localeCompare(b.a.name,'ru')).slice(0,7).map(x=>x.a);
    for (const [i,a] of suggestions.entries()) {
      const button = document.createElement('button'); button.type = 'button'; button.id = `suggestion-${i}`; button.setAttribute('role','option'); button.setAttribute('aria-selected','false'); button.tabIndex = -1;
      const name = document.createElement('span'), count = document.createElement('span'); name.textContent = a.name; count.textContent = `${a.posts.length} ${a.posts.length===1?'цитата':a.posts.length<5?'цитаты':'цитат'}`;
      button.append(name,count); button.addEventListener('click',()=>{ stopRoll(); show(a); }); list.append(button);
    }
    list.hidden = !suggestions.length; input.setAttribute('aria-expanded',String(!!suggestions.length));
  }
  input.addEventListener('input',()=>{ inputRevision++; pendingSearch = null; renderSuggestions(); });
  input.addEventListener('focus',()=>{ if (input.value) renderSuggestions(); });
  input.addEventListener('keydown',e=>{
    if (e.key==='Escape') { close(); return; }
    if ((e.key==='ArrowDown'||e.key==='ArrowUp') && suggestions.length) {
      e.preventDefault(); if(list.hidden) renderSuggestions();
      active = (active+(e.key==='ArrowDown'?1:-1)+suggestions.length)%suggestions.length;
      [...list.children].forEach((el,i)=>el.setAttribute('aria-selected',String(i===active)));
      input.setAttribute('aria-activedescendant',`suggestion-${active}`);
    }
    if(e.key==='Enter' && active>=0 && !list.hidden) { e.preventDefault(); stopRoll(); show(suggestions[active]); }
  });
  document.addEventListener('click',e=>{ if(!$('search').contains(e.target)) close(); });
  $('search').addEventListener('submit',e=>{
    e.preventDefault();
    if (!artists.length) { pendingSearch = input.value; return; }
    stopRoll(); lookup(input.value);
  });
  $('next').addEventListener('click',()=>{if(current&&!rolling)show(current);});
  $('quick').addEventListener('click',e=>{const b=e.target.closest('button[data-name]');if(b&&!rolling)lookup(b.dataset.name);});
  const roll = $('roll'), die = roll.querySelector('.die');
  let settledYaw = -26, dieFrame = 0;
  // Project the six faces into SVG. This avoids flattened CSS 3D layers in WebKit.
  const svg = (tag, attrs) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k,v] of Object.entries(attrs)) el.setAttribute(k, v);
    return el;
  };
  const corners = [[-.53,-.53],[.53,-.53],[-.53,.53],[.53,.53]];
  const faces = [
    [[0,0,1],[1,0,0],[0,1,0],[[0,0]],'#f7f5f0'],
    [[0,0,-1],[-1,0,0],[0,1,0],[...corners,[-.53,0],[.53,0]],'#f0e9de'],
    [[1,0,0],[0,0,-1],[0,1,0],[corners[0],[0,0],corners[3]],'#e8e1d5'],
    [[-1,0,0],[0,0,1],[0,1,0],corners,'#e8e1d5'],
    [[0,-1,0],[1,0,0],[0,0,1],[...corners,[0,0]],'#fffaf0'],
    [[0,1,0],[1,0,0],[0,0,-1],[corners[0],corners[3]],'#dddad2']
  ].map(([n,u,v,pips,color])=>{
    const g=svg('g',{'data-face':pips.length});
    g.append(svg('rect',{x:-1,y:-1,width:2,height:2,rx:.17,fill:color}));
    pips.forEach(([cx,cy])=>g.append(svg('circle',{cx,cy,r:.135})));
    die.append(g); return {g,n,u,v};
  });
  function drawDie(pitch,yaw) {
    const x=pitch*Math.PI/180,y=yaw*Math.PI/180, cx=Math.cos(x),sx=Math.sin(x),cy=Math.cos(y),sy=Math.sin(y);
    const rotate=([a,b,c])=>{const z=-a*sy+c*cy;return [a*cy+c*sy,b*cx-z*sx,b*sx+z*cx];};
    for (const {g,n,u,v} of faces) {
      const o=rotate(n), a=rotate(u), b=rotate(v), k=10.4;
      g.style.display=o[2]>.001?'':'none';
      if(o[2]>.001)g.setAttribute('transform',`matrix(${a[0]*k} ${a[1]*k} ${b[0]*k} ${b[1]*k} ${18+o[0]*k} ${18+o[1]*k})`);
    }
  }
  drawDie(-18,settledYaw);
  function turnDie(targetYaw) {
    if (reduce.matches) return;
    const start=performance.now(), from=settledYaw, distance=targetYaw-from;
    const step=now=>{
      if(!rolling)return;
      const t=Math.min(1,(now-start)/650), glide=1-Math.pow(1-t,2.1);
      drawDie(-18-22*Math.sin(Math.PI*t),from+distance*(glide-.1*Math.sin(2*Math.PI*t)*(1-t)));
      if(t<1)dieFrame=requestAnimationFrame(step);
    };
    dieFrame=requestAnimationFrame(step);
  }
  // Pointer-down feedback is visible before a touch is released; no hover dependency.
  roll.addEventListener('pointerdown',()=>{if(!rolling&&!roll.disabled)roll.classList.add('primed');});
  const unprime=()=>roll.classList.remove('primed');
  window.addEventListener('pointerup',unprime);
  window.addEventListener('pointercancel',unprime);
  roll.addEventListener('blur',unprime);
  roll.addEventListener('keydown',e=>{if((e.key===' '||e.key==='Enter')&&!rolling)roll.classList.add('primed');});
  roll.addEventListener('keyup',unprime);
  function stopRoll() {
    if (!rolling) return;
    clearTimeout(rollTimer); rollTimer = 0; rolling = false;
    cancelAnimationFrame(dieFrame); drawDie(-18,settledYaw);
    [$('next'),...$('quick').querySelectorAll('button')].forEach(x=>x.disabled=false);
    roll.classList.remove('rolling'); roll.removeAttribute('aria-busy'); card.setAttribute('aria-busy','false');
  }
  roll.addEventListener('click',()=>{
    if (rolling || !artists.length) return;
    const direction = randomIndex(2) ? 1 : -1;
    const targetYaw = settledYaw + direction * 90;
    rolling = true; unprime(); void roll.offsetWidth;
    [$('next'),...$('quick').querySelectorAll('button')].forEach(x=>x.disabled=true);
    roll.classList.add('rolling'); roll.setAttribute('aria-busy','true'); card.setAttribute('aria-busy','true'); close();
    turnDie(targetYaw);
    status.textContent='Кости брошены…';
    const choices = [...artists,...general.map((p,i)=>({id:`general-${i}`,name:'',general:true,posts:[p]}))];
    const alternatives = choices.filter(a=>a.id!==current?.id), pool = alternatives.length ? alternatives : choices;
    const a = pool[randomIndex(pool.length)], revision = inputRevision;
    rollTimer = window.setTimeout(()=>{
      settledYaw = (targetYaw + 360) % 360;
      stopRoll(); show(a, true, inputRevision !== revision);
    },reduce.matches?180:700);
  });
  document.documentElement.dataset.theme='dark';
  try { localStorage.removeItem('warhol-quotes-theme'); } catch {}
  async function load() {
    $('retry').hidden=true; status.textContent='Открываем архив…';
    try {
      const response=await fetch('assets/quotes.json?v=11');if(!response.ok)throw new Error('archive');
      const payload=await response.json(), raw=Array.isArray(payload)?payload:payload?.artists; if(!Array.isArray(raw))throw new Error('format');
      general=Array.isArray(payload?.general)?payload.general.filter(p=>p && p.kind==='aphorism' && Number.isSafeInteger(p.id)&&typeof p.quote==='string'&&p.quote.trim()&&p.quote.length<=420&&p.url===`https://t.me/warhol/${p.id}`):[];
      artists=raw.filter(a=>typeof a.name==='string' && typeof a.id==='string' && /^[a-z0-9-]+$/.test(a.id) && Array.isArray(a.posts)).map(a=>({...a,aliases:Array.isArray(a.aliases)?a.aliases.filter(x=>typeof x==='string'):[],posts:a.posts.filter(p=>Number.isSafeInteger(p.id)&&typeof p.quote==='string'&&p.quote.trim()&&p.quote.length<=420&&p.url===`https://t.me/warhol/${p.id}`)})).filter(a=>a.posts.length);
      if(!artists.length)throw new Error('empty'); index=new Map();
      for(const a of artists){a.keys=[a.name,...a.aliases].map(normalize);for(const k of new Set(a.keys)){const rows=index.get(k)||[];rows.push(a);index.set(k,rows);}}
      $('artist-count').textContent=artists.length.toLocaleString('ru');$('quote-count').textContent=(general.length+artists.reduce((n,a)=>n+a.posts.length,0)).toLocaleString('ru');
      [$('roll'),...$('quick').querySelectorAll('button')].forEach(x=>x.disabled=false);
      let id='';try{id=decodeURIComponent(location.hash.slice(1));}catch{}
      const initial=artists.find(a=>a.id===id || (Array.isArray(a.legacy_ids) && a.legacy_ids.includes(id)))||artists.find(a=>a.name==='Radiohead')||artists[0];
      const draft = inputRevision > 0;
      show(initial, false, draft);
      if (pendingSearch !== null) { const q = pendingSearch; pendingSearch = null; lookup(q); }
      else if (draft) renderSuggestions();
    } catch { status.textContent='Не удалось открыть архив. Проверьте соединение и попробуйте ещё раз.';card.setAttribute('aria-busy','false');$('retry').hidden=false; }
  }
  $('retry').addEventListener('click',load); load();
})();
