'use strict'
window.WPlus=function({db,me,demo,ava,info,refreshMembers,escape:esc,dialog,modal,toast,fail,go,needLogin,route,updateForm,postLimit,when}){
  const $=(s,r=document)=>r.querySelector(s),all=(s,r=document)=>[...r.querySelectorAll(s)]
  const protect=fn=>async e=>{try{await fn(e)}catch(err){fail(err)}}
  const colors=['#ef4444','#fe7f45','#ef659e','#9e83ff','#5199ff','#16b99b']
  const tint=c=>colors.includes(c)?c:colors[0]
  const fmt=d=>new Date(d).toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'})
  const mod=()=>!!(me?.admin&&me.is_owner)
  const button=(act,label,value='',cls='profile-button')=>`<button type="button" class="${cls}" data-plus="${act}" data-key="${esc(value)}">${label}</button>`
  const numbers={posts:'Посты',likes:'Получено лайков',replies:'Ответы',followers:'Новые подписчики',reposts:'Репосты ваших записей'}
  let ignored=new Map(),requested=new Set(),live=new Map()
  const reload=()=>go(route(),null)
  async function loadLinks(){
    if(!me||db.relationships)return
    const [blocks,requests]=await Promise.all([db.ignored(),db.requested()])
    ignored=new Map(blocks.map(x=>[x.peer,x.person]))
    requested=new Set(requests.map(x=>x.target))
  }
  async function prepare(a){
    if(!me||!a||a.id===me.id||!db.relationships)return
    const rel=await db.relationships(a.id)
    if(rel.ignored)ignored.set(a.id,a);else ignored.delete(a.id)
    if(rel.requested)requested.add(a.id);else requested.delete(a.id)
  }
  async function init(){
    await loadLinks().catch(()=>{})
    if(demo)return
    try{
      const k='w-day-'+new Date().toISOString().slice(0,10)
      if(!localStorage[k]){
        const v=crypto.randomUUID()
        localStorage[k]=v
        for(const key of Object.keys(localStorage))if(key.startsWith('w-day-')&&key!==k)localStorage.removeItem(key)
        db.visit(v).catch(()=>{})
      }
    }catch{}
    refreshLive()
    setInterval(refreshLive,60000)
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshLive()})
  }

  // The navigation, stream list and avatar rings share one visibility-filtered snapshot.
  let updating=null,loaded=false,liveError=false,checked=0
  function liveCount(){
    for(const n of all('.stream-count')){
      n.hidden=!live.size
      n.textContent=live.size>99?'99+':String(live.size)
      n.parentElement.setAttribute('aria-label',live.size?'В эфире · '+live.size:'В эфире')
    }
  }
  function showLive(){
    liveCount()
    for(const node of all('.avatar[data-person]')){
      const login=live.get(node.dataset.person)?.login
      const tag=$('.air-label',node)
      node.classList.toggle('on-air',!!login)
      if(tag&&tag.dataset.live!==login)tag.remove()
      if(login&&tag?.dataset.live!==login)node.insertAdjacentHTML('beforeend',liveTag(node.dataset.person))
    }
    renderStreams()
  }
  async function fetchLive(){
    const status=await db.syncLive().catch(()=>({state:'unavailable'}))
    const rows=await db.live()
    const streams=new Map()
    for(const r of rows){
      const a=r.person
      if(a?.id===r.user_id&&(a?.is_owner||a?.is_verified)&&typeof r.login==='string'&&/^[a-z0-9_]{1,40}$/.test(r.login))streams.set(r.user_id,r)
    }
    live=streams
    liveError=status?.state==='unavailable'
  }
  function refreshLive(){
    if(document.hidden||demo)return
    if(updating)return updating
    updating=fetchLive().catch(()=>{live.clear();liveError=true}).finally(()=>{
      checked=Date.now();loaded=true;updating=null
      showLive()
    })
    renderStreams()
    return updating
  }
  function streams(){
    $('#feed').innerHTML='<div class="stream-list" aria-live="polite"></div>'
    renderStreams()
    if(!demo&&(!loaded||Date.now()-checked>15000||liveError))return refreshLive()
  }
  function streamNotice(r){
    const a=r.person,d=new Date(r.started_at)
    let stamp=''
    if(r.started_at&&Number.isFinite(d.getTime())){
      const sameDay=d.toDateString()===new Date().toDateString()
      const clock=d.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})
      stamp=sameDay?'с '+clock:'с '+d.toLocaleDateString('ru-RU',{day:'numeric',month:'short'})+', '+clock
    }
    return `<li class="stream-notice">
      <div class="stream-portrait">${ava(a,52)}</div>
      <div class="stream-copy">
        <button class="by" data-act="author" data-val="${esc(a.handle)}" aria-label="Профиль @${esc(a.handle)}">${info(a,null,false)}</button>
        <p>В эфире${stamp?' '+esc(stamp):' на Twitch'}</p>
        ${r.category?`<div class="stream-game">${esc(r.category)}</div>`:''}
      </div>
      <a class="stream-watch" target="_blank" rel="noopener noreferrer" href="https://www.twitch.tv/${r.login}" aria-label="Смотреть @${esc(a.handle)} на Twitch в новой вкладке">Смотреть на Twitch ${icon('streamLink',16)}</a>
    </li>`
  }
  function renderStreams(){
    const box=$('#feed .stream-list')
    if(!box||route().mode!=='live')return
    const refresh=$('.stream-refresh')
    if(refresh)refresh.disabled=!!updating
    let body
    if(!loaded&&!demo)body='<div class="loader" role="status" aria-label="Проверяем эфиры"></div>'
    else if(live.size)body=(liveError?'<p class="stream-warning">Twitch не ответил. Показаны последние доступные эфиры.</p>':'')+
      '<ul>'+Array.from(live.values(),streamNotice).join('')+'</ul>'
    else body=`<div class="stream-empty">
      <span class="stream-symbol">${icon('live',38)}</span>
      <h2>${liveError?'Не удалось проверить эфиры':'Сейчас никто не в эфире'}</h2>
      <p>${liveError?'Попробуйте обновить список через минуту.':'Когда стример с синей или золотой галочкой запустит трансляцию на Twitch, она появится здесь.'}</p>
      ${liveError?'<button class="profile-button" data-act="refreshLive">Повторить</button>':'<button class="profile-button" data-act="home">К постам</button>'}
    </div>`
    if(box.lastStreams!==body){box.innerHTML=body;box.lastStreams=body}
  }
  function liveTag(id){
    const login=live.get(id)?.login
    return login?`<span class="air-label" role="link" tabindex="0" data-live="${login}" title="Открыть эфир на Twitch">LIVE</span>`:''
  }
  function openLive(e){
    const node=e.target.closest('[data-live]')
    if(!node||!live.has(node.closest('[data-person]')?.dataset.person))return
    e.stopPropagation();e.preventDefault()
    window.open('https://www.twitch.tv/'+node.dataset.live,'_blank','noopener,noreferrer')
  }
  document.addEventListener('click',openLive,true)
  document.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' ')openLive(e)},true)

  const mediaCache=new Map()
  // Only for old GIF avatars. Keep small, inert frames, never live image elements.
  const avatars=new Map()
  async function firstFrame(src,avatar){
    if(!src)throw Error('Missing GIF')
    const img=new Image()
    img.referrerPolicy='no-referrer'
    img.src=src
    await img.decode()
    const w=img.naturalWidth,h=img.naturalHeight
    const scale=Math.min(1,(avatar?192:1440)/Math.max(w,h))
    const still=document.createElement('canvas')
    still.width=Math.max(1,Math.round(w*scale));still.height=Math.max(1,Math.round(h*scale))
    const ctx=still.getContext('2d')
    ctx.imageSmoothingQuality='high'
    ctx.drawImage(img,0,0,still.width,still.height)
    return still
  }
  function avatarFrame(url){
    if(!avatars.has(url)){
      if(avatars.size>=64)avatars.delete(avatars.keys().next().value)
      const request=firstFrame(url,true).catch(e=>{avatars.delete(url);throw e})
      avatars.set(url,request)
    }
    return avatars.get(url)
  }
  const signed=async path=>{
    let item=mediaCache.get(path)
    if(!item||item.until<Date.now()){
      item={until:Date.now()+480000,url:db.signed(path)}
      mediaCache.set(path,item)
    }
    try{return await item.url}catch(e){mediaCache.delete(path);throw e}
  }
  const lazy=new IntersectionObserver(events=>events.forEach(async({target:n,isIntersecting})=>{
    if(!isIntersecting||!n.isConnected)return
    lazy.unobserve(n)
    try{
      const url=n.dataset.wall?await signed(n.dataset.wall):n.dataset.still
      if(!n.isConnected)return
      if(n.tagName!=='CANVAS'){n.src=url;return}
      const frame=await (n.closest('.avatar')?avatarFrame(url):firstFrame(url,false))
      if(!n.isConnected)return
      n.width=frame.width;n.height=frame.height
      n.getContext('2d').drawImage(frame,0,0)
      n.dataset.ready='1'
    }catch{if(n.closest('.avatar'))n.remove();else n.replaceWith('Вложение недоступно')}
  }),{rootMargin:'500px'})
  const lazyMedia='[data-wall],canvas[data-still]'
  function observeMedia(nodes,added){
    const change=el=>added?lazy.observe(el):lazy.unobserve(el)
    for(const node of nodes)if(node.nodeType===1){
      if(node.matches(lazyMedia))change(node)
      all(lazyMedia,node).forEach(change)
    }
  }
  new MutationObserver(records=>{
    for(const r of records){
      observeMedia(r.removedNodes,false)
      observeMedia(r.addedNodes,true)
    }
  }).observe(document.body,{childList:true,subtree:true})
  function prefs(){
    return `<fieldset class="accent-choice"><legend>Цвет профиля</legend>${colors.map((c,i)=>`<label style="--swatch:${c}"><input type="radio" name="accent" value="${c}" aria-label="${['Красный','Оранжевый','Розовый','Фиолетовый','Синий','Зелёный'][i]}" ${tint(me.accent)===c?'checked':''}><i></i></label>`).join('')}</fieldset>
      <label class="privacy"><span>Закрытый аккаунт<small>Посты, статус и музыка видны одобренным подписчикам. Нынешние подписчики останутся. Имя, фото, обложка и описание публичны. Старые прямые ссылки на файлы могут работать.</small></span><input type="checkbox" name="privateAccount" role="switch" ${me.private_account?'checked':''}></label>`
  }
  function badge(a){
    return (a.is_moderator?`<span class="badge mod-sword" title="Модератор W" aria-label="Модератор W">${icon('sword',17)}</span>`:'')+(a.member_no>0&&a.member_no<=100?`<span class="og-mark" title="W OG · в первой сотне участников" aria-label="W OG">OG</span>`:'')
  }
  function trackLink(input){
    if(!input)return null
    try{
      const u=new URL(input),path=u.pathname
      if(u.protocol!=='https:'||u.port||u.username||u.password||input.length>512)return null
      u.hash=''
      let label=''
      if(u.hostname==='open.spotify.com'&&/^\/(?:intl-[a-z-]+\/)?track\/[A-Za-z0-9]{22}\/?$/.test(path)){
        u.pathname=path.replace(/^\/intl-[a-z-]+\//,'/');u.search='';label='Spotify'
      }else if(u.hostname==='music.apple.com'&&/^\/[a-z]{2}\/(song|album)\/.+\/\d+\/?$/.test(path)){
        const id=u.searchParams.get('i')
        if(path.includes('/album/')&&!/^\d+$/.test(id||''))return null
        u.search=id&&/^\d+$/.test(id)?'?i='+id:'';label='Apple Music'
      }else if(['music.yandex.ru','music.yandex.com'].includes(u.hostname)&&/^\/(album\/\d+\/)?track\/\d+\/?$/.test(path)){
        u.search='';label='Яндекс Музыка'
      }else if(u.hostname==='soundcloud.com'&&/^\/[a-z\d_-]+\/[a-z\d_-]+\/?$/i.test(path)){
        u.search='';label='SoundCloud'
      }else if(u.hostname==='music.youtube.com'&&path==='/watch'&&/^[\w-]{11}$/.test(u.searchParams.get('v')||'')){
        u.search='?v='+u.searchParams.get('v');label='YouTube Music'
      }
      return label?{href:u.href,label}:null
    }catch{return null}
  }
  function renderStatus(node,x){
    node.replaceChildren()
    const until=Date.parse(x?.status_until)
    if(until>Date.now()&&x.status_text){
      const st=document.createElement('span')
      st.className='status-text';st.textContent=x.status_text
      st.title='W Status · до '+new Date(until).toLocaleString('ru-RU')
      node.append(st)
      const expire=()=>{if(!st.isConnected)return;if(Date.now()>=until)st.remove();else setTimeout(expire,Math.min(until-Date.now()+100,3600000))}
      expire()
    }
    const link=trackLink(x?.track_url)
    if(link)node.insertAdjacentHTML('beforeend',`<a class="track-link" target="_blank" rel="noopener noreferrer nofollow" href="${esc(link.href)}"><i>${icon('note',19)}</i><span><strong>${esc(x.track||'Музыка профиля')}</strong><small>Открыть в ${link.label}</small></span>${icon('streamLink',16)}</a>`)
  }
  function profile(a,root){
    const listed=previousList?.rows.find(p=>p.id===a.id)
    if(listed){
      if(!(a.is_owner||a.is_verified)||ignored.has(a.id))previousList=null
      else Object.assign(listed,a,{pending:requested.has(a.id)})
    }
    const card=$('.profile-card',root)
    card.style.setProperty('--tint',tint(a.accent))
    const mine=me?.id===a.id,hidden=locked(a)
    const buttons=mine?button('status','Статус и музыка')+button('wrapped','W Wrapped')+button('requests','Заявки')+button('ignored','Чёрный список'):me?button('ignore',ignored.has(a.id)?'Разблокировать':'В чёрный список',a.id):''
    if(ignored.has(a.id))$('.profile-controls',card).replaceChildren()
    $('.profile-identity',card).insertAdjacentHTML('afterend',`<div class="member-info">${a.private_account?'Закрытый профиль · ':''}${a.member_no?'Участник №'+Number(a.member_no)+' · ':''}В W с ${fmt(a.created_at)}</div><div class="status-holder"></div>`)
    $('.social-counts',card).insertAdjacentHTML('afterend',`<div class="plus-links">${buttons}${!hidden?button('achieve','Достижения',a.id):''}</div>${hidden?'<p class="locked-wall">'+(ignored.has(a.id)?'Пользователь в чёрном списке':'Для просмотра постов отправьте заявку на подписку.')+'</p>':''}`)
    if(!hidden)db.extras(a.id).then(x=>{if(card.isConnected)renderStatus($('.status-holder',card),x)}).catch(()=>{})
    if(mine)updateRequests().catch(()=>{})
    if(/^[a-z0-9_]{1,40}$/.test(a.twitch_login||'')){
      const avatar=$('.profile-actions>.avatar',card)
      avatar.tabIndex=0;avatar.setAttribute('role','link')
      avatar.title='Перейти на Twitch · '+a.twitch_login
      avatar.setAttribute('aria-label',avatar.title)
      avatar.onclick=()=>window.open('https://www.twitch.tv/'+a.twitch_login,'_blank','noopener,noreferrer')
      avatar.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();avatar.click()}}
    }
  }
  const locked=a=>a.id!==me?.id&&(ignored.has(a.id)||a.private_account&&!a.followed)
  async function status(){
    const x=await db.extras(me.id)||{}
    modal('Статус и музыка',`<div class="plus-body status-settings">
      <label>W Status<textarea rows="2" maxlength="120" placeholder="Что сейчас происходит?">${esc(Date.parse(x.status_until)>Date.now()?x.status_text:'')}</textarea></label>
      <fieldset class="status-time"><legend>Показывать статус</legend>${[1,7,14,30].map(n=>`<label><input type="radio" name="days" value="${n}" ${(x.days||1)===n?'checked':''}><span>${n===1?'24 часа':n+' дней'}</span></label>`).join('')}</fieldset>
      <label>Музыка профиля<input type="url" name="song" maxlength="512" value="${esc(x.track_url)}" placeholder="Вставьте ссылку на трек"></label>
      <small>Spotify, Apple Music, Яндекс Музыка, SoundCloud или YouTube Music. Трек откроется на выбранной площадке.</small>
      <input type="text" name="title" placeholder="Название трека и исполнитель" maxlength="96" aria-label="Название трека" value="${esc(x.track_url?x.track:'')}">
      <small role="alert"></small><button class="primary" data-save>Сохранить</button></div>`,'plus-modal')
    const box=$('.plus-body',dialog)
    box.oninput=()=>{$('[role=alert]',box).textContent=''}
    $('[data-save]',box).onclick=async e=>{
      const b=e.currentTarget,raw=$('[name=song]',box).value.trim(),link=trackLink(raw)
      const warning=$('[role=alert]',box)
      if(raw&&!link){warning.textContent='Нужна прямая ссылка на трек с одной из указанных площадок.';return}
      b.disabled=true
      try{
        await db.updateExtras({status_text:$('textarea',box).value.trim(),days:Number($('input:checked',box).value),track_url:link?.href||null,track:link?$('input[name=title]',box).value.trim()||'Музыка профиля':null})
        if(box.isConnected){dialog.close();await reload()}
      }catch(err){warning.textContent=window.WReason(err)||'Не удалось сохранить статус и музыку.'}
      finally{b.disabled=false}
    }
  }
  function person(p,actions){
    return `<div class="plus-row">${ava(p,36)}<button class="plus-person" data-act="author" data-val="${esc(p.handle)}">${info(p,null,false)}</button>${actions}</div>`
  }
  // Page and filter on the server. Ignore older responses when a search changes.
  function browse(box,type,row,pageReady=()=>{},opts={}){
    box.innerHTML=`<label class="member-search">${icon('search',18)}<input type="search" maxlength="40" placeholder="Поиск по @нику" aria-label="Поиск по имени пользователя" autocomplete="off"></label><div class="people-page"></div><button class="subtle more-people" hidden>Показать ещё</button>`
    const input=$('input',box),out=$('.people-page',box),more=$('.more-people',box)
    let serial=0,timer,rows=[],offset=0
    const seen=new Set()
    input.value=opts.term||''
    const observer=opts.scroll&&'IntersectionObserver' in window?new IntersectionObserver(entries=>{
      if(entries.some(entry=>entry.isIntersecting)&&more.isConnected&&!more.disabled&&!more.hidden)fetchPage(true)
    },{rootMargin:'360px'}):null
    function renderPage(data,append){
      const added=[]
      for(const p of data)if(!seen.has(p.id)){seen.add(p.id);added.push(p)}
      offset+=data.length
      rows.push(...added)
      pageReady(rows)
      if(append)out.insertAdjacentHTML('beforeend',added.map(row).join(''))
      else draw()
      more.textContent='Показать ещё'
      more.hidden=data.length<24
      if(!more.hidden)observer?.observe(more)
    }
    const draw=()=>{out.innerHTML=rows.map(row).join('')||'<p class="directory-empty">'+(input.value?'Никого не нашли':({requests:'Новых заявок нет',ignored:'Список пуст',verified:'Пока нет подтверждённых профилей'}[type]||'Участников нет'))+'</p>'}
    async function fetchPage(append=false){
      if(!box.isConnected)return
      const id=++serial
      observer?.disconnect()
      more.disabled=true
      out.setAttribute('aria-busy','true')
      if(!append){rows=[];offset=0;seen.clear();out.innerHTML='<div class="loader"></div>';more.hidden=true}
      else more.textContent='Загружаем…'
      try{
        const data=await db.directory(type,input.value,offset)
        if(id!==serial||!box.isConnected)return
        renderPage(data,append)
      }catch(e){if(id===serial&&box.isConnected){if(!append)out.innerHTML='<p class="directory-empty">Не удалось загрузить список</p>';more.textContent='Повторить загрузку';more.hidden=false;fail(e)}}
      finally{if(id===serial){more.disabled=false;out.setAttribute('aria-busy','false')}}
    }
    input.oninput=()=>{
      serial++;clearTimeout(timer);observer?.disconnect();more.disabled=true
      opts.onFilter?.(input.value)
      timer=setTimeout(()=>fetchPage(),250)
    }
    more.onclick=()=>fetchPage(rows.length>0)
    if(opts.restore){
      renderPage(opts.restore.rows,false)
      offset=opts.restore.offset;more.hidden=opts.restore.done
      window.scrollTo(0,opts.restore.y)
    }else fetchPage()
    return {draw,reset:()=>fetchPage(),rows:()=>rows,leave(){
      serial++;clearTimeout(timer);observer?.disconnect()
      if(rows.length&&!more.disabled)return {rows,offset,done:more.hidden,y:scrollY,term:input.value,at:Date.now()}
    }}
  }
  function list(type){
    const requests=type==='requests'
    modal(requests?'Заявки на подписку':'Чёрный список','<div class="plus-body member-list"></div>','plus-modal')
    const box=$('.member-list',dialog)
    const page=browse(box,type,p=>person(p,requests?button('accept','Принять',p.id)+button('reject','Отклонить',p.id,'subtle'):button('unignore','Разблокировать',p.id)))
    box.onclick=protect(async e=>{
      const b=e.target.closest('[data-plus]')
      if(!b)return
      e.stopPropagation()
      const id=b.dataset.key
      b.disabled=true
      try{
        if(requests)await db.accept(id,b.dataset.plus==='accept')
        else{await db.ignore(id,false);previousList=null;ignored.delete(id)}
        if(box.isConnected){await page.reset();updateRequests()}
      }finally{b.disabled=false}
    })
  }
  async function updateRequests(){
    const n=$('.profile-card [data-plus=requests]')
    if(n&&me){
      const count=await db.requestCount()
      if(n.isConnected)n.textContent='Заявки'+(count?' · '+count:'')
    }
  }
  let directoryPage,previousList
  function leaveDirectory(remember){
    if(directoryPage)previousList=directoryPage.leave()
    if(!remember&&route().mode!=='profile')previousList=null
    directoryPage=null
  }
  function directory(welcome=false,back=false,onFilter){
    if(welcome){
      modal('На кого подписаться?',`<div class="plus-body directory">
       <p>Выберите авторов для своей ленты. Подписки можно изменить в профиле.</p>
       <div class="member-list"></div>
       <div class="dir-finish"><button class="subtle" data-act="close">Пропустить</button><button class="primary" data-act="close">Готово</button></div></div>`,'plus-modal directory-modal')
    }else $('#feed').innerHTML='<div class="directory directory-feed"><div class="member-list"></div></div>'
    const box=$('.member-list',welcome?dialog:$('#feed'))
    const term=welcome?'':route().nick||''
    // Keep the search and scroll position for a quick visit to a profile.
    const restore=back&&previousList?.term===term&&Date.now()-previousList.at<90000?previousList:null
    const subscribe=a=>{
      if(a.id===me?.id)return '<span class="directory-self">Вы</span>'
      const label=a.followed?'Подписаны':a.pending?'Заявка отправлена':a.private_account?'Запросить':'Подписаться'
      const hint=a.followed?'Отписаться от':a.pending?'Отменить заявку для':a.private_account?'Запросить подписку на':'Подписаться на'
      return `<button data-sub="${esc(a.id)}" title="${hint} @${esc(a.handle)}" aria-label="${hint} @${esc(a.handle)}" class="profile-button ${a.followed||a.pending?'':'new-follow'}">${label}</button>`
    }
    const page=browse(box,'verified',a=>`<div class="plus-row${a.is_owner?' founder-row':''}">
      <button class="by" data-act="author" data-val="${esc(a.handle)}">${ava(a,welcome?40:48)}${info(a)}</button>
      ${subscribe(a)}</div>`,undefined,{term,restore,scroll:!welcome,onFilter})
    if(!welcome){
      previousList=null
      directoryPage=page
      $('.member-search input',box).placeholder='Найти участника по @нику'
    }
    box.onclick=protect(async e=>{
      const b=e.target.closest('[data-sub]')
      if(!b)return
      if(needLogin())return
      const a=page.rows().find(p=>p.id===b.dataset.sub)
      if(!a)return
      b.disabled=true
      try{
        if(a.private_account&&!a.followed){
          const send=!a.pending
          await db.request(a.id,send)
          a.pending=send
          if(send)requested.add(a.id);else requested.delete(a.id)
        }else{await db.follow(a.id,!a.followed);a.followed=!a.followed}
        if(b.isConnected)b.outerHTML=subscribe(a)
      }finally{b.disabled=false}
    })
  }
  function guide(recommend=false){
    const steps=[
      ['home','Лента под рукой','Читайте свежие посты, загляните в «Популярное» или выберите «Подписки», чтобы видеть своих авторов.'],
      ['pen','Что нового?','Нажмите «Запостить». Можно прикрепить фото, добавить опрос или вставить скриншот через Ctrl + V.'],
      ['live','Свои люди в эфире','Раздел «В эфире» ведёт на Twitch. В «С галочкой» собраны подтверждённые участники.'],
      ['messages','Общение в W','Для переписки подпишитесь друг на друга. Заявки в закрытый профиль ждут в разделе «Заявки».']
    ]
    let i=0
    const finish=()=>{
      try{localStorage.setItem('w-tour-seen','1')}catch{}
      dialog.removeEventListener('close',finish)
      if(recommend){
        directory(true)
        db.welcomeDone().catch(fail)
      }else if(dialog.open)dialog.close()
    }
    const draw=()=>{
      const [symbol,title,body]=steps[i]
      modal('Знакомство с W',`<div class="tour">
        <div class="tour-art">${icon(symbol,48)}<small>${i+1} / ${steps.length}</small></div>
        <h2>${title}</h2><p>${body}</p>
        <div class="tour-dots">${steps.map((_,n)=>`<i class="${i===n?'on':''}"></i>`).join('')}</div>
        <footer><button class="subtle" data-skip>Пропустить</button><button class="primary" data-step>${i===steps.length-1?'Готово':'Далее'} ${icon('next',16)}</button></footer></div>`,'tour-modal')
      $('[data-step]',dialog).onclick=()=>++i===steps.length?finish():draw()
      $('[data-skip]',dialog).onclick=finish
    }
    draw();dialog.addEventListener('close',finish,{once:true})
  }
  function welcome(state){
    if(demo||dialog.open)return
    let seen=false
    try{seen=!!localStorage.getItem('w-tour-seen')}catch{}
    if(me&&state?.recommend){
      if(seen){directory(true);db.welcomeDone().catch(fail)}
      else guide(true)
    }else if(!me&&!seen&&route().mode==='home'&&!route().following&&!route().video&&!route().popular)guide()
  }
  async function insight(id,month){
    const x=await db.totals(id,month)
    if(!x)return toast('Статистика недоступна')
    if(month===-1){
      const goals=[['posts',1,'Первый пост'],['likes',10,'Первая десятка лайков'],['replies',25,'В центре обсуждения'],['followers',50,'Своя аудитория'],['reposts',10,'На репосте'],['posts',100,'Автор сотни']]
      modal('Достижения W',`<div class="plus-body goals">${goals.map(([key,n,label])=>`<div class="${x[key]>=n?'done':''}">${icon(x[key]>=n?'check':'chart',20)}<strong>${label}</strong><small>${x[key]} / ${n}</small><progress max="${n}" value="${x[key]}"></progress></div>`).join('')}</div>`,'plus-modal')
    }else{
      const now=new Date(),date=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-month,1))
      const stats=Object.entries(numbers)
      const shapes=['pen','heart','chat','users','repeat']
      const num=n=>Number(n||0).toLocaleString('ru-RU')
      const period=date.toLocaleDateString('ru',{month:'long',year:'numeric',timeZone:'UTC'})
      modal('W Wrapped',`<div class="plus-body wrapped recap">
       <div class="recap-switch">${button('previous','Прошлый месяц','',month?'chosen':'')+button('current','Этот месяц','',month?'':'chosen')}</div>
       <section style="--tint:${tint(me.accent)}">
        <header>${ava(me,40)}<span>@${esc(me.handle)}</span><b>W</b></header>
        <h3>${period}</h3>
        <div class="recap-hero"><strong>${num(x.posts)}</strong><span>${new Intl.PluralRules('ru').select(Number(x.posts))==='one'?'пост':new Intl.PluralRules('ru').select(Number(x.posts))==='few'?'поста':'постов'}</span></div>
        <div class="recap-grid">${stats.slice(1).map(([k,label],i)=>`<div>${icon(shapes[i+1],18)}<strong>${num(x[k])}</strong><small>${label}</small></div>`).join('')}</div>
       </section>
       <small>Только для вас · Данные за месяц по UTC. Учитываются сохранившиеся записи, реакции и подписки.</small></div>`,'plus-modal recap-modal')
    }
  }
  function edit(title,body,cap,commit){
    modal(title,`<div class="plus-body"><textarea rows="5" aria-label="Новый текст">${esc(body)}</textarea><small role="alert"></small><button class="primary" data-save>Сохранить</button></div>`,'plus-modal')
    const box=$('.plus-body',dialog),field=$('textarea',box),b=$('[data-save]',box)
    field.focus()
    b.onclick=async()=>{
      const value=field.value.trim()
      if(!value||[...value].length>cap){$('[role=alert]',box).textContent='Укажите текст до '+cap+' символов.';return}
      b.disabled=true
      try{await commit(value);if(box.isConnected)dialog.close()}
      catch(e){$('[role=alert]',box).textContent=window.WReason(e)||'Не удалось сохранить изменения.'}
      finally{b.disabled=false}
    }
  }

  const sections={people:'Галочки и роли',stats:'Посещаемость',words:'Стоп-слова',log:'Журнал',notice:'Объявление'}
  const auditLabels={
    'w_admin_mode.INSERT':'Назначен модератор','w_admin_mode.DELETE':'Снята роль модератора','w_badges.INSERT':'Выдана синяя галочка','w_badges.DELETE':'Снята синяя галочка',
    'w_words.INSERT':'Добавлено слово','w_words.DELETE':'Удалено слово','w_blocks.INSERT':'Блокировка','w_blocks.DELETE':'Разблокировка',
    'w_cases.UPDATE':'Жалоба отклонена','w_mutes.DELETE':'Мут снят','w_alerts.INSERT':'Уведомление отправлено','posts.DELETE':'Пост удалён','comments.DELETE':'Ответ удалён'
  }
  async function admin(tab='people'){
    if(!mod())return
    const people=[]
    modal('Управление W',`<div class="plus-body"><nav class="staff-nav">${Object.entries(sections).map(([k,label])=>`<button data-section="${k}" aria-pressed="${k===tab}">${label}</button>`).join('')}</nav><div class="staff-main"><div class="loader"></div></div></div>`,'plus-modal staff-modal')
    const box=$('.staff-main',dialog)
    for(const b of all('[data-section]',dialog))b.onclick=protect(()=>admin(b.dataset.section))
    if(tab==='people'){
      box.innerHTML=`<p>Синяя галочка открывает W Live. Роль модератора даёт доступ к жалобам и ограничениям.</p><div class="roster"></div>`
      const roster=$('.roster',box)
      const page=browse(roster,'roles',p=>person(p,p.is_owner?'<strong class="owner-label">Владелец · W Live</strong>':
        button('badge',p.is_verified?'Снять галочку':'Выдать галочку',p.id,p.is_verified?'profile-button blue':'profile-button')+
        button('staff',p.is_moderator?'Снять роль':'Назначить модератором',p.id)))
      roster.onclick=protect(async e=>{
        const b=e.target.closest('button[data-plus]')
        if(!b)return
        const p=page.rows().find(u=>u.id===b.dataset.key),isBadge=b.dataset.plus==='badge',key=isBadge?'is_verified':'is_moderator',on=!p[key]
        if(!confirm((isBadge?(on?'Выдать синюю галочку':'Снять синюю галочку'):(on?'Назначить модератором':'Снять роль модератора'))+' · @'+p.handle+'?'))return
        b.disabled=true
        try{
          await db.assign(isBadge?'w_badges':'w_admin_mode',p.id,on)
          p[key]=on;previousList=null
          if(isBadge&&!on&&live.delete(p.id))showLive()
          page.draw();refreshMembers()
          if(!dialog.dataset.pendingRoles){
            dialog.dataset.pendingRoles='1'
            dialog.addEventListener('close',()=>{delete dialog.dataset.pendingRoles;reload().catch(fail)},{once:true})
          }
        }finally{b.disabled=false}
      })
    }
    if(tab==='stats'){
      const data=await db.stats(),days=Array.from({length:30},(_,i)=>new Date(Date.now()-(29-i)*86400000).toISOString().slice(0,10))
      const counts=days.map(d=>Number(data.find(r=>r.day===d)?.visitors||0)),max=Math.max(1,...counts)
      box.innerHTML=`<h3>${counts.at(-1)} сегодня · ${counts.at(-2)} вчера</h3><div class="visit-chart">${counts.map((n,i)=>`<i title="${days[i]} · ${n}" style="height:${n/max*100}%"></i>`).join('')}</div>
        <p>Уникальные браузеры за сутки по UTC с момента обновления. При смене устройства посетитель учитывается ещё раз.</p>${data.map(r=>`<div class="plus-row">${fmt(r.day+'T12:00:00')} <b>${Number(r.visitors)}</b></div>`).join('')}`
    }
    if(tab==='words'){
      const words=await db.words()
      box.innerHTML=`<p>Фильтр ищет совпадения внутри слов без учёта регистра. Действует на новые тексты и правки в постах, ответах, ЛС и профилях.</p><div class="plus-row"><input placeholder="Слово или фраза" maxlength="64"><button class="primary">Добавить</button></div>${words.map(({word})=>`<div class="plus-row"><strong>${esc(word)}</strong>${button('dropWord','Убрать',word,'subtle')}</div>`).join('')}`
      box.onclick=protect(async e=>{
        const b=e.target.closest('button')
        if(!b)return
        const word=b.dataset.key||$('input',box).value.trim().toLowerCase()
        if(word.length<2)return toast('Нужно хотя бы два символа')
        await db.word(word,!b.dataset.key);await admin('words')
      })
    }
    if(tab==='log'){
      const events=await db.activity()
      const keys=[...new Set(events.flatMap(r=>[r.actor,r.target]).filter(k=>/^[a-f\d]{8}-[a-f\d-]{27}$/i.test(k)))]
      for(let i=0;i<keys.length;i+=40)people.push(...await db.names(keys.slice(i,i+40)))
      const names=new Map(people.map(p=>[p.id,'@'+p.handle]))
      box.innerHTML=events.map(r=>`<div class="audit-line"><small>${new Date(r.at_time).toLocaleString('ru')} · ${esc(names.get(r.actor)||'Модератор')}</small>${esc(r.details||auditLabels[r.action]||r.action)} · ${esc(names.get(r.target)||r.target)}</div>`).join('')||'<p>Журнал пока пуст</p>'
    }
    if(tab==='notice'){
      const count=await db.countPeople()
      box.innerHTML=`<p>Сообщение появится в уведомлениях всех остальных участников. Получателей — ${count}.</p><textarea maxlength="500" rows="5" placeholder="Текст уведомления"></textarea><button class="primary">Отправить всем</button>`
      $('button',box).onclick=protect(async e=>{
        const notice=$('textarea',box).value.trim(),b=e.currentTarget
        if(!notice||!count||!confirm('Отправить всем участникам W?\n\n'+notice))return
        b.disabled=true
        try{
          let offset=0
          do{
            const batch=await db.peoplePlus(offset)
            const ids=batch.filter(a=>a.id!==me.id).map(a=>a.id)
            if(ids.length)await db.broadcast(notice,ids)
            offset+=batch.length
            if(batch.length<500)break
          }while(offset<=count)
          dialog.close();toast('Уведомления отправлены')
        }finally{b.disabled=false}
      })
    }
  }
  document.addEventListener('click',protect(async e=>{
    const b=e.target.closest('[data-plus]')
    if(!b||!me&&b.dataset.plus!=='achieve')return
    const {plus:k,key:id}=b.dataset
    if(['badge','staff','dropWord'].includes(k))return
    b.disabled=true
    try{
      switch(k){
        case 'status':return await status()
        case 'wrapped':case 'current':case 'previous':return await insight(me.id,k==='previous'?1:0)
        case 'achieve':return await insight(id,-1)
        case 'admin':return await admin()
        case 'ignored':case 'requests':return await list(k)
        case 'ignore':{
          const on=!ignored.has(id)
          if(on&&!confirm('Добавить в чёрный список? Взаимные подписки и заявки будут отменены. Переписка останется.'))return
          await db.ignore(id,on);previousList=null;await loadLinks()
          if(on)ignored.set(id,true);else ignored.delete(id)
          return await reload()
        }
      }
    }finally{b.disabled=false}
  }))
  const draftKey=f=>'w-post-v2-'+me?.id+'-'+(f.dataset.ref||'home')
  function persist(f){
    if(!me||!f?.isConnected||f.restoring||f.sending)return
    const data={body:$('textarea',f).value,choices:all('.choices input',f).map(n=>n.value)}
    try{
      if(data.body||data.choices.length)localStorage.setItem(draftKey(f),JSON.stringify(data))
      else localStorage.removeItem(draftKey(f))
      $('.draft-label',f).textContent=data.body||data.choices.length?'Черновик сохранён'+(f.file?' · без файлов':''):''
    }catch{$('.draft-label',f).textContent='Черновик не сохранён'}
  }
  function restore(f,poll){
    if(!me||!f)return
    f.restoring=true
    try{
      const data=JSON.parse(localStorage.getItem(draftKey(f))||'null')
      $('textarea',f).value=data?.body||''
      $('.poll-editor',f)?.remove()
      if(data?.choices?.length){
        poll(f)
        for(let i=2;i<data.choices.length&&i<4;i++)$('.poll-add',f).click()
        all('.choices input',f).forEach((n,i)=>n.value=data.choices[i])
      }
      $('.draft-label',f).textContent=data?'Черновик восстановлен':''
      updateForm(f)
    }catch{}finally{f.restoring=false}
  }
  function clearDraft(f){
    try{localStorage.removeItem(draftKey(f))}catch{}
    $('.draft-label',f).textContent=''
  }
  return {init,guide,welcome,prepare,directory,leaveDirectory,browse,streams,refreshLive,liveCount,prefs,profile,badge,locked,signed,requested:id=>requested.has(id),liveTag,onAir:id=>live.has(id),
    request:async(id,on)=>{await db.request(id,on);if(on)requested.add(id);else requested.delete(id)},
    editPost:p=>edit('Изменить пост',p.content,postLimit(),async v=>{await db.editPost(p.id,v);await reload()}),
    edit,button,persist,restore,clearDraft}
}
