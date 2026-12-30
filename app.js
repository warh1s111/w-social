'use strict';
(async () => {
  const $=(sel,root=document)=>root.querySelector(sel)
  const all=(sel,root=document)=>[...root.querySelectorAll(sel)]
  const feed=$('#feed'), dialog=$('#dialog'), menu=$('#popup'), search=$('#search')
  const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
  const count=v=>[...v].length
  const postLimit=()=>me?.is_owner?20000:500
  const fmt=n=>n>=1000000?(n/1000000).toFixed(1).replace('.0','').replace('.',',')+' млн':n>=1000?(n/1000).toFixed(1).replace('.0','').replace('.',',')+' тыс.':String(n||0)
  const noun=n=>n%100>10&&n%100<15?'постов':n%10===1?'пост':[2,3,4].includes(n%10)?'поста':'постов'
  const when=dt=>{
    const mins=Math.floor((Date.now()-Date.parse(dt))/60000)
    return mins<1?'сейчас':mins<60?mins+'м':mins<1440?Math.floor(mins/60)+'ч':mins<10080?Math.floor(mins/1440)+'д':new Date(dt).toLocaleDateString('ru',{day:'numeric',month:'short'})
  }
  const time=dt=>`<time datetime="${escape(dt)}" title="${escape(new Date(dt).toLocaleString('ru'))}">${when(dt)}</time>`
  const btn=(act,title,shape,size=20,cls='icon-btn',attr='')=>`<button type="button" class="${cls}" data-act="${act}" aria-label="${escape(title)}" title="${escape(title)}" ${attr}>${icon(shape,size)}</button>`
  const demo=location.protocol==='file:'||new URLSearchParams(location.search).has('demo')
  const liveHref=location.protocol==='file:'?'http://localhost:3000/':new URL('./',location.href).href
  const idPattern=/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i
  const authRoute=()=>new URLSearchParams(location.hash.slice(1)).get('error_description')
  const oauthError=authRoute()||new URLSearchParams(location.search).get('error_description')
  const labels={directory:'С галочкой',live:'В эфире',alerts:'Уведомления',home:'Главная',media:'Обзор / Медиа',messages:'Сообщения',settings:'Настройки',bookmarks:'Закладки',profile:'Профиль',search:'Поиск',post:'Пост'}
  let personal,follows,community,extra,plus
  let route={},db,me,timer,epoch=0,last=null,busy=false,more=false,lookupTimer,sidebarTimer
  let tags=[],members=[],expanded=new Set(),pending=new Set(),posts=new Map(),modeBeforeSearch=null
  function toast(message,error=false){
    clearTimeout(timer)
    const n=$('#notice')
    n.innerHTML=icon(error?'close':'check',18)+escape(message)
    n.className=error?'show error':'show'
    timer=setTimeout(()=>n.className='',3600)
  }
  function fail(err) {
    const messages={
      w_post_too_long:'Максимум символов в посте — '+postLimit().toLocaleString('ru')+'.',
      w_abuse:'Уберите угрозы и оскорбления из текста.',
      w_spam:'Похоже на спам. Проверьте текст и количество ссылок.',
      w_tags:'В одной записи можно отметить до 8 человек.',
      w_duplicate:'Вы недавно отправляли такой текст. Подождите пару минут.',
      w_rate:'Слишком много публикаций за минуту. Попробуйте чуть позже.',
      wrong_parent:'Исходный ответ удалён. Отмените выбор и напишите новый ответ.'
    }
    const reason=window.WReason(err)||(Object.hasOwn(messages,err?.message)&&messages[err.message])
    if(reason){
      const warning=dialog.open&&$('.composer .form-warning',dialog)
      if(warning)warning.textContent=reason
      else toast(reason,true)
      return
    }
    console.error(err)
    if(dialog.open&&$('.composer .form-warning',dialog)){
      $('.composer .form-warning',dialog).textContent='Не удалось опубликовать. Проверьте подключение и повторите.'
      return
    }
    toast(err?.code==='23505'?'Эта запись уже существует':err?.message?.startsWith('Вход через')?err.message:'Не удалось выполнить действие. Проверьте подключение.',true)
  }
  const safeURL=u=>{
    if(!u)return ''
    if(demo&&/^data:image\/(gif|webp);base64,/.test(u))return u
    if(demo&&(/^((tokyo.jpg|wave.mp4)|blob:)/.test(u)||/^data:(image\/jpeg|video\/mp4);base64,/.test(u)))return u
    try {
      const url=new URL(u)
      if(url.protocol==='https:')return url.href
    }catch{}
    return ''
  }
  function rich(raw='',mentions=null){
    const re=/https?:\/\/[^\s<>"']+|(?<![\p{L}\d_])(?:#[\p{L}\d_]+|@[a-z\d_]+)/giu
    let pos=0,html=''
    for(const hit of (raw||'').matchAll(re)){
      html+=escape(raw.slice(pos,hit.index))
      const token=hit[0].replace(/[.,!?;:)\]]+$/,'')
      const v=escape(token), data=escape(token.slice(1))
      if(token[0]==='#')html+=`<button class="inline-link" data-act="tag" data-val="${data}">${v}</button>`
      else if(token[0]==='@'){
        const key=token.slice(1).toLowerCase(),id=mentions&&Object.hasOwn(mentions,key)&&mentions[key]
        html+=id?`<button class="inline-link" data-act="mentioned" data-val="${escape(id)}">${v}</button>`:mentions?v:`<button class="inline-link" data-act="author" data-val="${data}">${v}</button>`
      }
      else html+=`<a href="${v}" target="_blank" rel="noopener noreferrer nofollow">${v}</a>`
      pos=hit.index+token.length
    }
    return html+escape(raw?.slice(pos))
  }
  const isGif=src=>/^data:image\/gif[;,]|\.gif(?:[?#]|$)|[?&](?:format|fm)=gif(?:&|$)/i.test(src)
  function avatarImage(src,profile){
    if(!src)return ''
    // Older uploads have only a GIF. Never put an animated image in a list.
    if(!profile&&isGif(src))return `<canvas data-still="${escape(src)}" aria-hidden="true"></canvas>`
    const full=profile?src.replace(/(\/avatars\/[a-f0-9-]{36})-gif\.webp(?=[?#]|$)/i,'$1.gif'):src
    const fallback=full!==src?`data-fallback="${escape(src)}"`:''
    return `<img src="${escape(full)}" ${fallback} referrerpolicy="no-referrer" decoding="async" loading="${profile?'eager':'lazy'}" alt="">`
  }
  function ava(a,size=44,profile=false){
    const src=safeURL(a?.avatar_url),i=a?.portrait
    const bg=Number.isInteger(i)?`background-position:${i%3*50}% ${Math.floor(i/3)*50}%`:''
    return `<span data-person="${escape(a?.id)}" class="avatar ${plus?.onAir(a?.id)?'on-air':''} ${bg?'sample':''} ${extra?.online(a?.id)?'is-online':''}" style="--s:${size}px;${bg}">${bg?'':escape(a?.username?.[0]?.toUpperCase()||'W')}${avatarImage(src,profile)}<i class="online-mark" title="В сети" aria-label="В сети"></i>${plus?.liveTag(a?.id)||''}</span>`
  }
  document.addEventListener('error',e=>{
    const img=e.target
    if(!img.matches?.('.avatar img'))return
    if(!img.dataset.fallback){img.remove();return}
    img.src=img.dataset.fallback
    delete img.dataset.fallback
  },true)
  const verified=a=>(a.is_owner?`<span class="badge gold" title="Владелец W" aria-label="Владелец W">${icon('owner',18)}</span>`:'')+(a.is_verified?`<span class="badge blue" title="Подтверждённый профиль">${icon('verified',17)}</span>`:'')+(plus?.badge(a)||'')
  function platform({provider}){
    if(provider!=='google'&&provider!=='twitch')return ''
    const name=provider==='google'?'Google':'Twitch'
    return `<span class="badge" role="img" title="${name}" aria-label="Вход через ${name}">${icon(provider,15)}</span>`
  }
  const info=(a,dt,platformIcon=true)=>`<span class="identity"><span class="person-name"> <strong>${escape(a.username)}</strong>${verified(a)}${platformIcon||a.is_owner?platform(a):''}</span><span class="meta"><span class="handle">@${escape(a.handle)}</span>${dt?' <span class="dot">·</span> '+time(dt):''}</span></span>`
  const author=(a,dt,size,show=true)=>`<button class="by" data-act="author" data-val="${escape(a.handle)}">${ava(a,size)}${info(a,dt,show)}</button>`
  const plain=p=>!!p.original&&!p.content&&!p.media_url
  function media(p){
    if(!p.media_url)return ''
    const src=u=>u?.startsWith('wall/')?'data-wall="'+escape(u.slice(5))+'"':safeURL(u)?'src="'+escape(safeURL(u))+'"':''
    const url=escape(safeURL(p.media_url))
    if(p.media_type==='image'){
      const photos=[p.media_url,...(p.gallery||[])]
      const items=photos.map((u,i)=>{
        if(isGif(u)){
          const source=u.startsWith('wall/')?'data-wall="'+escape(u.slice(5))+'"':'data-still="'+escape(safeURL(u))+'"'
          return `<button class="photo still-gif" data-act="light" aria-label="Открыть GIF" title="Открыть GIF"><canvas ${source}></canvas><span>GIF</span></button>`
        }
        return `<button class="photo" data-act="light" title="Открыть фотографию"><img ${src(u)} alt="Фото ${i+1} · @${escape(p.author?.handle||p.handle)}" loading="lazy" referrerpolicy="no-referrer"></button>`
      }).join('')
      return photos.length===1?items:`<div class="gallery count-${photos.length}">${items}</div>`
    }
    return `<div class="movie"><video playsinline controls preload="metadata" ${url==='wave.mp4'||url.startsWith('data:video/')?'poster="wave.jpg"':''} ${src(p.media_url)}></video>${btn('videoLight','Развернуть видео','expand',18)}</div>`
  }
  function postText(p,full=false){
    if(!p.content)return ''
    const body=rich(p.content,p.mentions)+(p.edited_at?'<small class="edited">Изменено</small>':'')
    if(full||count(p.content)<=500)return `<div class="text">${body}</div>`
    const short=[...p.content].slice(0,480).join('').split('\n',9).join('\n').trimEnd()
    return `<div class="text"><span class="excerpt">${escape(short)}…</span><span class="full-text" hidden>${body}</span><button type="button" class="subtle" data-act="toggleText" aria-expanded="false">Показать полностью</button></div>`
  }
  function quote(p){
    return `<div class="quote" data-quote="${p.id}">${author(p.author,p.created_at,32)}${postText(p)}${media(p)}${extra.poll(p)}<button type="button" class="subtle" data-act="open" data-val="${p.id}">Открыть пост ${icon('next',14)}</button></div>`
  }
  function metrics(p){
    const counter=(act,title,ico,n,active)=>`<button class="metric ${act} ${active?'active':''}" data-act="${act}" title="${title}" aria-label="${title}" ${active!=null?'aria-pressed="'+!!active+'"':''}>${icon(ico,20)}<span>${fmt(n)}</span></button>`
    return `${counter('reply','Ответить','chat',p.replies)}
      ${counter('repost','Репост','repeat',p.reposts,!!p.my_repost)}
      ${counter('like','Нравится','heart',p.likes,!!p.liked)}
      <span class="metric views" title="Просмотры">${icon('chart',19)}<span>${fmt(p.views_count)}</span></span>
      ${btn('save',p.saved?'Убрать из закладок':'В закладки','bookmarks',20,'metric save '+(p.saved?'active':''),'aria-pressed="'+!!p.saved+'"')}
      ${btn('share','Поделиться','share',20,'metric share')}`
  }
  function render(row){
    const repost=plain(row),p=repost?row.original:row
    posts.set(row.id,row);posts.set(p.id,p)
    return `<article class="panel post" data-row="${row.id}" data-id="${p.id}">
      ${route.mode==='profile'&&row.is_pinned?`<div class="caption">${icon('pin',15)} Закреплено</div>`:''}
      ${repost?`<button class="caption" data-act="author" data-val="${escape(row.author.handle)}">${icon('repeat',16)} Репостнул @${escape(row.author.handle)}</button>`:''}
      <div class="posthead">${author(p.author,p.created_at)}${btn('more','Меню поста','more',23)}</div>
      ${postText(p,route.mode==='post')}
      ${media(p)}${extra.poll(p)}${p.original?quote(p.original):''}
      <div class="metrics">${metrics(p)}</div>
      <section class="thread" hidden></section>
    </article>`
  }
  function reflect(p,animate=false){
    if(p.poll_options)extra.repaint(p)
    posts.set(p.id,p)
    for(const card of all('article[data-id="'+p.id+'"]')){
      $('.metrics',card).innerHTML=metrics(p)
      if(animate)$('.like',card).classList.add('pop')
    }
  }
  async function refresh(id){
    if(!id||!posts.has(id))return
    const row=await db.card(id)
    if(row&&!plain(row))reflect(row)
  }
  function graph(series,i){
    const trend=[]
    for (const n of series)trend.push((trend.at(-1)||0)*.62+Number(n))
    const max=Math.max(...trend,1)
    const coords=trend.map((v,j)=>[j*6,28-23*v/max])
    let path='M'+coords[0]
    for(let k=1;k<coords.length;k++){
      const [x,y]=coords[k],[a,b]=coords[k-1]
      path+=` C${a+3} ${b} ${x-3} ${y} ${x} ${y}`
    }
    return `<svg class="graph" viewBox="0 0 78 32" aria-hidden="true"><defs><linearGradient id="spark${i}" x2="0" y2="1"><stop stop-color="#ef4444" stop-opacity=".35"/><stop offset="1" stop-color="#ef4444" stop-opacity="0"/></linearGradient></defs><path d="${path} V32H0Z" fill="url(#spark${i})"/><path d="${path}" stroke="#f34b4f" stroke-width="1.6" fill="none"/></svg>`
  }
  function sidebar() {
    const section=(id,title,shape,data,limit,markup,empty)=>{
      const open=expanded.has(id)
      $('#'+id).innerHTML=`<h2>${icon(shape,22)}${title}</h2><div class="side-list">${data.length?data.slice(0,open?data.length:limit).map(markup).join(''):`<p class="muted">${empty}</p>`}</div>${data.length>limit?`<button class="extend ${open?'expanded':''}" data-act="expand" data-val="${id}">${open?'Свернуть':'Показать ещё'}${icon('down',16)}</button>`:''}`
    }
    section('trends','Актуальные хештеги','trending',tags,5,(t,i)=>`<button class="trend" data-act="tag" data-val="${escape(t.tag)}"><span><strong>#${escape(t.tag)}</strong><small>${fmt(t.total)} ${noun(Number(t.total))}</small></span>${graph(t.activity,i)}</button>`,'Хештеги появятся с первыми постами.')
    section('members','Новые участники','users',members,3,a=>`<button class="by member" data-act="author" data-val="${escape(a.handle)}">${ava(a,40)}${info(a)}${icon('next',18)}</button>`,'Здесь будут новые участники W.')
  }
  let memberRequest=0
  async function loadMembers(){
    const request=++memberRequest
    const rows=await db.people()
    if(request!==memberRequest||JSON.stringify(rows)===JSON.stringify(members))return false
    members=rows
    return true
  }
  async function loadSide(){
    ;[tags]=await Promise.all([db.tags(),loadMembers()])
    sidebar()
  }
  // Registrations can arrive without a new post. Keep the last list on a network hiccup.
  function refreshMembers(){
    if(document.hidden||!$('#members')?.getClientRects().length)return
    loadMembers().then(changed=>{if(changed)sidebar()}).catch(()=>{})
  }
  function updateSide(){
    clearTimeout(sidebarTimer)
    sidebarTimer=setTimeout(()=>loadSide().catch(fail),400)
  }
  function chrome(){
    const items=['home','media','live','directory','alerts','messages','bookmarks','profile']
    const navIcon=k=>k==='review'&&!me?.is_owner?'sword':k
    if(me)items.push('settings')
    if(me?.staff||me?.is_owner){items.push('review');labels.review='Модерация'}
    document.body.classList.toggle('admin-active',!!me?.admin)
    document.body.classList.toggle('moderator',!!me?.staff&&!me.is_owner)
    document.querySelector('main').dataset.page=route.mode
    $('#navigation').innerHTML=items.map(k=>`<button data-act="${k}" aria-label="${labels[k]}" title="${labels[k]}" ${route.mode===k?'aria-current="page"':''}>${icon(navIcon(k),24)}<span>${labels[k]}</span>${k==='live'?'<b class="stream-count" hidden></b>':k==='alerts'?'<b id="alert-count" hidden></b>':k==='messages'?'<b id="unread" hidden></b>':''}</button>`).join('')
    personal?.badge();community?.badge()
    $('.compose-button').innerHTML=icon('pen',22)+icon('plus',26)+'<span>Запостить</span>'
    $('#magnifier').innerHTML=icon('search',21)
    $('#mobile-title').textContent=labels[route.mode]
    const airButton=route.mode==='live'?'':`<button data-act="live" class="stream-shortcut" aria-label="В эфире">${icon('live',18)}В эфире<b class="stream-count" hidden></b></button>`
    $('#mobile-actions').innerHTML=airButton+btn('directory','С галочкой','directory',21,'icon-btn mobile-directory')+btn('find','Поиск','search',22)+`<button data-act="account" aria-label="Аккаунт">${ava(me,33)}</button>`
    if(route.mode==='directory')$('.mobile-directory').setAttribute('aria-current','page')
    const identity=me?.admin?(me.is_owner?'Владелец W':'Модератор'):demo?'Демо-режим':'Аккаунт W'
    $('#account').innerHTML=`<div class="session-box">${me?author(me,null,40,false)+btn('logout','Выйти','exit',19):`<button class="primary" data-act="login">Войти в W</button>`}</div><button class="mode-label" data-act="account"><i></i>${identity}</button>`
    const tabs=[['all','Все посты'],['video','Только видео']]
    if(route.mode==='home')tabs.push(['popular','Популярное'],['following','Подписки'])
    const active=route.popular?'popular':route.following?'following':route.video?'video':'all'
    const heading=['home','media'].includes(route.mode)?`<div class="tabs">${tabs.map(([key,label])=>`<button data-act="tab" data-val="${key}" aria-pressed="${active===key}">${label}</button>`).join('')}</div>`:`<div class="page-title">${btn('back','Назад','back',22)}<h1>${escape(route.q?'Поиск «'+route.q+'»':labels[route.mode])}</h1></div>`
    $('#head').innerHTML=heading+(route.popular?'<div class="popular-hint">За 24 часа · по лайкам, ответам и репостам</div>':'')
    if(route.mode==='live')$('.page-title').insertAdjacentHTML('beforeend',btn('refreshLive','Обновить эфиры','retryLive',19,'icon-btn stream-refresh'))
    if(route.mode==='directory')$('.page-title').insertAdjacentHTML('beforeend',btn('refreshDirectory','Обновить список','retryLive',19,'icon-btn stream-refresh'))
    plus.liveCount()
    feed.setAttribute('aria-label',route.mode==='live'?'Трансляции Twitch':route.mode==='directory'?'Подтверждённые участники':'Публикации')
    document.title=(route.following?'Подписки':labels[route.mode])+' — W'
    if(document.activeElement!==search)search.value=route.q||''
    $('#quick').hidden=route.mode!=='home'||!!route.following||!!route.popular
    extra.drawPin()
  }

  function popupClose(){menu.hidden=true;menu.innerHTML='';$('.inline-emoji')?.remove()}
  function popup(anchor,html){
    menu.innerHTML=html;menu.hidden=false
    dialog.open?dialog.append(menu):document.body.append(menu)
    const b=anchor.getBoundingClientRect(),width=menu.offsetWidth,height=menu.offsetHeight
    menu.style.left=Math.max(8,Math.min(innerWidth-width-8,b.right-width+12))+'px'
    menu.style.top=Math.max(8,b.bottom+height+14>innerHeight?b.top-height-8:b.bottom+7)+'px'
  }
  function cleanDialog(){
    popupClose()
    document.body.append(menu)
    const f=$('.composer',dialog)
    if(f){
      for(const src of f.urls||[])URL.revokeObjectURL(src)
      if(!f.dataset.ref&&!f.sending&&$('#quick form'))plus.restore($('#quick form'),extra.editPoll)
    }
    dialog.innerHTML=''
  }
  function modal(title,html,cls=''){
    cleanDialog()
    dialog.className=cls
    dialog.innerHTML=`<div class="modal-head"><h2>${title}</h2>${btn('close','Закрыть','close',23)}</div>${html}`
    if(!dialog.open)dialog.showModal()
  }
  dialog.onclose=()=>{if(!dialog.open)cleanDialog()}
  dialog.addEventListener('click',e=>{if(e.target===dialog){
    if(dialog.classList.contains('lightbox')){dialog.close();return}
    const r=dialog.getBoundingClientRect()
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()
  }})
  function auth(){
    const providers=['google','twitch'].map(p=>`<button class="auth-option" data-act="oauth" data-val="${p}">${icon(p,23)}Войти через ${p==='google'?'Google':'Twitch'}</button>`).join('')
    modal(me?'Аккаунт':'Войти в W',`<div class="auth-body">${me?author(me,null,50):'<img class="auth-logo" src="w.svg" alt="W">'}
      ${demo?'<p>Это демо. Все изменения видны только в этом браузере. Для входа в общую ленту откройте сайт через сервер.</p>':''}
      ${me?`<button class="auth-option" data-act="settings">${icon('settings',20)} Настройки профиля</button><button class="auth-option" data-act="logout">Выйти из аккаунта</button>`:demo?'<button class="primary" data-act="demoLogin">Войти в демо</button>':providers}
      ${!me&&!demo?`<details class="mail"><summary>Войти по ссылке из письма</summary>
        <form class="mail-form"><input type="email" placeholder="Адрес электронной почты" aria-label="Адрес электронной почты" autocomplete="email" required>
        <button type="submit" class="primary">Получить ссылку</button>
        <small>Без почтового сервера Supabase отправляет письма только участникам команды проекта.</small></form></details>`:''}
      ${demo?`<a href="${escape(liveHref)}" class="subtle">Перейти к общей ленте ${icon('next',16)}</a>`:!me?'<a class="subtle" href="?demo=1">Попробовать демо</a>':''}
      ${location.protocol==='file:'?'<small>Для входа откройте опубликованный сайт W.</small>':''}
      <button class="subtle tour-open" data-act="guide">${icon('info',17)} Как пользоваться W</button>
      <p class="auth-note" role="status"></p></div>`,'auth-modal')
  }
  function needLogin(){if(me)return false;auth();return true}
  function composer(quoted){
    return `<form class="composer panel" data-ref="${quoted?.id||''}">
      <div class="write">${ava(me,44)}<textarea aria-label="Текст поста" aria-description="Можно вставить картинку из буфера обмена" placeholder="Что нового?" rows="1" ${me?'':'readonly'}></textarea></div>
      <div class="preview"></div><small class="post-clock"></small><small class="draft-label" aria-live="polite"></small>${quoted?quote(quoted):''}
      <div class="tools">
        ${btn('uploadImage','Добавить фото','image',21)}
        <button type="button" class="icon-btn gif-pick" data-act="uploadGif" title="Добавить GIF" aria-label="Добавить GIF"><span>GIF</span></button>
        ${btn('uploadVideo','Добавить видео','video',22)}
        ${quoted?'':btn('makePoll','Добавить опрос','poll',21)}
        ${btn('emoji','Вставить эмодзи','smile',21)}
        <input hidden multiple type="file" accept="image/jpeg,image/png,image/webp,image/gif">
        <input hidden type="file" accept="video/mp4,video/webm">
        <input hidden type="file" accept="image/gif" name="gif">
        <small class="remaining"></small><span class="meter" role="meter" aria-label="Символов" aria-valuenow="0" aria-valuemin="0" aria-valuemax="${postLimit()}" title="0 / ${postLimit()}"></span>
        <span class="rule"></span><button class="primary send" type="submit" ${me?'disabled':''}>Запостить</button>
      </div><div class="form-warning" role="status"></div></form>`
  }
  function compose(quoted) {
    if(needLogin())return
    modal(quoted?'Цитировать':'Новый пост',composer(quoted),'editor')
    plus.restore($('.composer',dialog),extra.editPoll)
    $('textarea',dialog).focus()
  }
  let deadline=0,clockTimer
  const exempt=()=>!me||me.staff||me.is_owner||me.is_verified
  const remaining=()=>exempt()?0:Math.max(0,Math.ceil((deadline-Date.now())/1000))
  function updateClock(f){
    const t=$('.post-clock',f),left=remaining()
    if(t)t.textContent=left?'Следующий пост через '+Math.floor(left/60)+':'+String(left%60).padStart(2,'0'):''
    return !!left
  }
  function cooldown(time){
    deadline=time||0
    clearInterval(clockTimer)
    const tick=()=>{
      for(const f of all('form.composer')){
        const send=$('button[type=submit]',f)
        if(updateClock(f))send.disabled=true
        else if(!f.sending)updateForm(f)
      }
      if(!remaining())clearInterval(clockTimer)
    }
    clockTimer=setInterval(tick,1000);tick()
  }
  function updateForm(f) {
    const field=$('textarea',f),len=count(field.value),cap=f.matches('.composer')?postLimit():300
    field.style.height='auto'
    field.style.height=field.scrollHeight+'px'
    const canPost=!!field.value.trim()||!!f.file
    $('button[type=submit]',f).disabled=!!me&&(len>cap||!canPost||!!f.sending||f.matches('.composer')&&!!remaining())
    if(f.matches('.composer'))updateClock(f)
    const meter=$('.meter',f)
    if(meter){
      meter.setAttribute('aria-valuenow',Math.min(cap,len))
      meter.style.setProperty('--value',Math.min(1,len/cap)+'turn')
      meter.style.setProperty('--ink',len>=cap-20?'#ef4444':len>=cap-60?'#eab308':'#aaaab4')
      meter.title=len+' / '+cap
    }
    const counter=$('.remaining',f)
    counter.textContent=len>=cap-60||(cap>500&&len>0)?cap-len:''
    counter.title='Осталось символов: '+(cap-len)
    counter.style.color=len>cap?'#ef4444':''
  }
  function attach(f,file){
    const warning=$('.form-warning',f)
    if(file&&(!['image/jpeg','image/webp','image/gif','image/png','video/mp4','video/webm'].includes(file.type)||file.size>30*1024*1024||file.size===0)){
      warning.textContent='Выберите изображение PNG, JPEG, WebP, GIF или видео MP4, WebM до 30 МБ.'
      return
    }
    warning.textContent=''
    const files=file?[...(f.filesList||[]),file]:[]
    if(files.length>4||files.length>1&&files.some(v=>v.type.startsWith('video'))){
      warning.textContent='Выберите до четырёх фотографий или одно видео.';return
    }
    previewFiles(f,files)
  }
  function previewFiles(f,files){
    for(const src of f.urls||[])URL.revokeObjectURL(src)
    f.filesList=files;f.file=files[0]||null
    f.urls=files.map(file=>URL.createObjectURL(file))
    const preview=$('.preview',f)
    preview.classList.toggle('many',files.length>1)
    preview.innerHTML=files.map((file,i)=>{
      const url=f.urls[i]
      const item=file.type==='image/gif'?`<canvas data-still="${url}" aria-label="Предпросмотр GIF"></canvas>`:
        file.type.startsWith('video')?`<video controls playsinline src="${url}"></video>`:`<img alt="Предпросмотр" src="${url}">`
      return `<div class="preview-one">${item}${btn('clear','Убрать файл','close',18,'icon-btn','data-val="'+i+'"')}</div>`
    }).join('')
    updateForm(f);plus.persist(f)
  }
  document.addEventListener('change',e=>{
    if(e.target.type!=='file'||!e.target.files.length||!e.target.closest('.composer'))return
    for(const file of e.target.files)attach(e.target.form,file);e.target.value=''
  })
  document.addEventListener('paste',e=>{
    if(e.defaultPrevented||!me||!e.target.matches?.('.composer textarea'))return
    const f=e.target.form,data=e.clipboardData
    if(!data||f.sending||e.target.readOnly)return
    const files=Array.from(data.files||[]).filter(file=>file.type.startsWith('image/'))
    if(files.length>1){e.preventDefault();for(const image of files)attach(f,image);return}
    const image=files[0]
      ||Array.from(data.items||[]).find(item=>item.kind==='file'&&item.type.startsWith('image/'))?.getAsFile()
    if(!image)return
    e.preventDefault()
    attach(f,image)
  })
  document.addEventListener('input',e=>{if(e.target.matches('.composer textarea,.reply-form textarea')){updateForm(e.target.form);community.suggest(e.target);const warn=$('.form-warning',e.target.form);if(warn)warn.textContent=''}})
  document.addEventListener('input',e=>{const f=e.target.closest('.composer');if(f)plus.persist(f)})
  document.addEventListener('click',e=>{const f=e.target.closest('.composer');if(f&&e.target.closest('.poll-editor button,[data-act=makePoll],[data-act=insertEmoji]'))queueMicrotask(()=>plus.persist(f))})
  document.addEventListener('submit',async e=>{
    e.preventDefault()
    const f=e.target
    if(f.matches('.settings-form,.dm-form'))return
    if(f.matches('.mail-form')){
      const note=$('.auth-note',dialog),button=$('button',f)
      if(button.disabled)return
      button.disabled=true
      note.textContent='Отправляем ссылку…'
      try{
        await db.sendLink($('input',f).value.trim())
        note.textContent='Откройте ссылку из письма в этом браузере.'
      }catch(err){
        note.textContent=err.status===429?'Слишком много попыток. Попробуйте позже.':'Письмо не отправлено. Проверьте адрес и настройки почты Supabase.'
        button.disabled=false
      }
      return
    }
    if(needLogin()||f.sending)return
    const input=$('textarea',f),body=input.value.trim(),reply=f.matches('.reply-form')
    if(!reply&&remaining()){updateForm(f);return}
    if((!body&&!f.file)||count(input.value)>(reply?300:postLimit()))return
    community.clear();popupClose()
    f.sending=true;updateForm(f)
    const button=$('[type=submit]',f),label=button.textContent
    button.textContent='Отправка…'
    try {
      if(reply) {
        const card=f.closest('article')
        const created=await db.reply(card.dataset.id,body,f.dataset.parent||null)
        input.value='';resetParent(f)
        await Promise.all([showReplies(card,false,false,created.id),refresh(card.dataset.id)])
      } else {
        const ref=f.dataset.ref||null
        const poll=extra.options(f),file=f.file
        const images=f.filesList||[]
        for(const blob of images)await extra.validate(blob)
        const post=await db.create(body,file,ref,poll,images.slice(1))
        if(!exempt())cooldown(Date.now()+420000)
        plus.clearDraft(f)
        $('.poll-editor',f)?.remove()
        input.placeholder='Что нового?'
        input.value='';attach(f,null)
        if(dialog.open)dialog.close()
        if(f!==$('#quick form')&&!ref)plus.restore($('#quick form'),extra.editPoll)
        await go({mode:'home'})
        if(!posts.has(post.id))await go({mode:'post',post:post.id})
        updateSide()
        toast('Пост опубликован')
      }
    } catch(err){
      if(err.message==='w_cooldown')cooldown(Date.now()+Math.max(1,Number(err.details)||420)*1000)
      fail(err)
    }
    finally{f.sending=false;button.textContent=label;updateForm(f)}
  })
  function noPosts(){
    if(route.popular)return `<div class="empty following-empty">${icon('trending',32)}<h2>За последние сутки постов нет</h2><p>Здесь появятся свежие записи с наибольшим числом реакций.</p><button class="subtle" data-act="home">Ко всем постам</button></div>`
    if(route.following)return `<div class="empty following-empty">${icon('users',32)}<h2>Пока нет публикаций</h2><p>Здесь появятся посты и репосты авторов, на которых вы подписаны.</p><button class="subtle" data-act="home">Смотреть все посты</button></div><div class="suggestions"></div>`
    if(!me&&!demo&&route.mode==='home'&&!route.video){
      return '<div class="panel welcome"><div><h2>Ваша первая запись в W</h2><p>Войдите, чтобы написать пост, поделиться фото или загрузить видео.</p><div class="welcome-actions"><button class="primary" data-act="login">Войти в W</button><a href="?demo=1" class="subtle">Посмотреть демо</a></div></div></div>'
    }
    const label=route.mode==='bookmarks'?'Пока нет закладок':route.mode==='post'?'Пост не найден':route.q?'Ничего не найдено':route.video?'Видео пока нет':route.mode==='home'?'Здесь появятся первые посты':'Публикаций пока нет'
    return `<div class="empty panel">${icon(route.mode==='bookmarks'?'bookmarks':route.q?'search':'feed',32)}<h2>${label}</h2>
      ${route.mode==='home'&&!route.video?`<button class="primary" data-act="compose">${me?'Создать пост':'Войти в W'}</button>${!me&&!demo?'<a href="?demo=1" class="subtle">Посмотреть демо</a>':''}`:'<button class="subtle" data-act="home">На главную</button>'}</div>`
  }
  function readRoute(){
    const params=new URLSearchParams(location.search)
    if(params.get('page')==='messages'){
      const peer=params.get('with')
      return {mode:'messages',peer:(demo?/^local-\d+$/.test(peer):idPattern.test(peer))?peer:null}
    }
    if(idPattern.test(params.get('post')))return {mode:'post',post:params.get('post'),comment:idPattern.test(params.get('comment'))?params.get('comment'):null}
    if(params.get('user'))return {mode:'profile',handle:params.get('user').replace(/^@/,'').toLowerCase()}
    if(params.get('q'))return {mode:'search',q:params.get('q').slice(0,120)}
    if(params.get('page')==='popular')return {mode:'home',popular:true}
    if(params.get('page')==='following')return {mode:'home',following:true}
    if(params.get('page')==='directory')return {mode:'directory',nick:(params.get('nick')||'').slice(0,40)}
    return {mode:['alerts','bookmarks','media','live'].includes(params.get('page'))?params.get('page'):'home',video:params.has('video')}
  }
  function href(r) {
    const path=new URL(location.href)
    path.search='';path.hash=''
    if(demo&&location.protocol!=='file:')path.searchParams.set('demo','1')
    if(r.handle)path.searchParams.set('user',r.handle)
    if(r.post)path.searchParams.set('post',r.post)
    if(r.comment)path.searchParams.set('comment',r.comment)
    if(r.q)path.searchParams.set('q',r.q)
    if(['alerts','bookmarks','media','messages','live','directory'].includes(r.mode))path.searchParams.set('page',r.mode)
    if(r.mode==='directory'&&r.nick)path.searchParams.set('nick',r.nick)
    if(r.mode==='messages'&&r.peer)path.searchParams.set('with',r.peer)
    if(r.video)path.searchParams.set('video','1')
    if(r.popular)path.searchParams.set('page','popular')
    if(r.following)path.searchParams.set('page','following')
    return path.href
  }
  const watched=new Set()
  const observer=new IntersectionObserver(entries=>{
    for(const entry of entries){
      const el=entry.target
      if(el.matches('video')){
        if(!entry.isIntersecting)el.pause()
        continue
      }
      const id=el.dataset.id
      if(!entry.isIntersecting||!el.isConnected||watched.has(id))continue
      watched.add(id);observer.unobserve(el)
      db.views(id).then(n=>{
        if(n==null)return
        const p=posts.get(id)
        if(p)p.views_count=n
        for(const v of all('article[data-id="'+id+'"] .views span'))v.textContent=fmt(n)
      }).catch(()=>watched.delete(id))
    }
  })
  document.addEventListener('visibilitychange',()=>{if(document.hidden)all('video').forEach(v=>v.pause())})
  const pager=new IntersectionObserver(entries=>{
    if(entries.some(e=>e.isIntersecting)&&more&&!busy)loadPage().catch(fail)
  },{rootMargin:'350px'})
  async function loadPage(){
    const turn=epoch
    busy=true;pager.disconnect()
    const next=$('#next')
    next.innerHTML='<div class="loader" aria-label="Загрузка"></div>'
    try{
      const data=await db.feed(route,last)
      if(turn!==epoch)return
      if(!last)feed.innerHTML=''
      for(const row of data){
        if($('article[data-row="'+row.id+'"]'))continue
        feed.insertAdjacentHTML('beforeend',render(row))
        const article=feed.lastElementChild
        observer.observe(article)
        all('video',article).forEach(v=>observer.observe(v))
        if(route.post)showReplies(article,false).catch(fail)
      }
      if(!feed.children.length){
        feed.innerHTML=noPosts()
        if(route.following)follows.suggest($('.suggestions',feed)).catch(fail)
      }
      const offset=(last?.offset||0)+data.length
      last=data.at(-1);if(last)last.offset=offset
      more=data.length===12
      next.innerHTML=more?'<button class="subtle" data-act="next">Загрузить ещё</button>':''
      if(more)pager.observe(next)
    } catch(err){
      if(turn===epoch)next.innerHTML='<p style="text-align:center">Лента не загрузилась. Проверьте подключение к Supabase.</p><button data-act="next" class="subtle">Повторить загрузку</button>'
      throw err
    } finally{if(turn===epoch)busy=false}
  }
  async function go(r,method='pushState'){
    clearTimeout(lookupTimer);popupClose()
    if(dialog.open)dialog.close()
    if((r.following||['alerts','bookmarks','messages'].includes(r.mode))&&!me){auth();return}
    community.clear();personal?.leave()
    plus.leaveDirectory(r.mode==='profile')
    follows?.leave()
    if(method&&href(r)!==location.href){
      try{history[method]({w:true},'',href(r))}catch{}
    }
    const turn=++epoch
    route=r;last=null;busy=false;more=false
    observer.disconnect();pager.disconnect();pending.clear();posts.clear()
    $('#updates').innerHTML='';$('#profile').innerHTML='';feed.innerHTML='';$('#next').innerHTML=''
    chrome()
    window.scrollTo(0,0)
    if(r.mode==='live')return plus.streams()
    if(r.mode==='directory')return plus.directory(false,method===null,nick=>{
      r.nick=nick
      try{history.replaceState(history.state,'',href(r))}catch{}
    })
    if(r.mode==='alerts')return community.alerts()
    if(r.mode==='messages')return personal.open(r.peer)
    if(r.mode==='profile'){
      const a=await db.profile(r.handle)
      await plus.prepare(a)
      if(turn!==epoch)return
      follows.showProfile(a)
      if(!a||plus.locked(a))return
    }
    await loadPage()
  }
  function resetParent(f){
    delete f.dataset.parent
    $('.reply-target',f.parentElement).replaceChildren()
  }
  async function showReplies(card,focus=true,append=false,highlight=null){
    const t=$('.thread',card),id=card.dataset.id
    if(!t.firstElementChild)t.innerHTML=`<div class="reply-target"></div><form class="reply-form"><textarea rows="1" placeholder="Напишите ответ…" aria-label="Ваш ответ" ${me?'':'readonly'}></textarea><small class="remaining"></small><button type="submit" class="primary" ${me?'disabled':''}>Ответить</button></form><div class="answers"></div><div class="older"></div>`
    t.hidden=false
    if(focus){
      $('textarea',t).focus({preventScroll:true})
      $('form',t).scrollIntoView({block:'nearest',behavior:'smooth'})
    }
    const token=t.load=(t.load||0)+1
    const focusId=highlight||route.comment||null
    let offset=append?t.offset||0:0,more
    const items=append?t.items||new Map():new Map()
    do{
      const rows=await db.comments(id,offset,focusId)
      if(!card.isConnected||t.load!==token)return
      rows.forEach(r=>items.set(r.id,r))
      const n=rows.filter(c=>c.in_page!==false).length
      offset+=n;more=n===30
    }while(more&&offset<(t.offset||0))
    t.items=items;t.offset=offset
    const branches=new Map()
    for(const c of items.values()){
      const parent=items.has(c.parent_id)?c.parent_id:null
      if(!branches.has(parent))branches.set(parent,[])
      branches.get(parent).push(c)
    }
    const recent=(a,b)=>b.created_at.localeCompare(a.created_at)||b.id.localeCompare(a.id)
    const stack=(branches.get(null)||[]).sort(recent).reverse().map(c=>[c,0])
    let html=''
    while(stack.length){
      const [c,depth]=stack.pop(),parent=items.get(c.parent_id)
      const admin=me?.admin&&c.user_id!==me.id
      html+=`<div class="answer ${depth?'nested':''} ${c.id===focusId?'highlight':''}" data-cid="${c.id}" style="--level:${Math.min(depth,3)}">
        <div class="posthead">${author(c.author,c.created_at,33,false)}
        ${c.user_id===me?.id?btn('delReply','Удалить ответ','trash',16,'icon-btn','data-val="'+c.id+'"'):btn('replyMenu','Действия с ответом','more',18,'icon-btn','data-val="'+c.id+'"')}</div>
        ${parent?`<button class="reply-ref" data-act="jumpReply" data-val="${parent.id}">В ответ @${escape(parent.author.handle)}</button>`:''}
        <div class="text">${rich(c.content,c.mentions)}</div>
        <button class="answer-back" data-act="replyTo" data-val="${c.id}">${icon('chat',14)} Ответить</button>
        </div>`
      for(const child of (branches.get(c.id)||[]).sort(recent))stack.push([child,depth+1])
    }
    $('.answers',t).innerHTML=html
    $('.older',t).innerHTML=more?'<button class="subtle" data-act="older">Ранние ответы</button>':''
    if(focusId&&t.lastFocus!==focusId){
      t.lastFocus=focusId
      $('.highlight',t)?.scrollIntoView({block:'center'})
    }
  }

  const locks=new Set()
  async function react(p,like) {
    const field=like?'liked':'saved',key=field+p.id
    if(locks.has(key))return
    locks.add(key)
    const active=!p[field]
    p[field]=active
    if(like)p.likes=Number(p.likes)+(active?1:-1)
    reflect(p,like&&active)
    try{
      await db.react(like?'likes':'bookmarks',p.id,active)
      if(!like){
        toast(active?'Добавлено в закладки':'Убрано из закладок')
        if(!active&&route.mode==='bookmarks')discard(p.id)
      }
    } catch(err){
      p[field]=!active
      if(like)p.likes+=(active?-1:1)
      reflect(p);throw err
    } finally{locks.delete(key)}
  }
  function discard(id){
    for(const el of all(`article[data-row="${id}"],article[data-id="${id}"],[data-quote="${id}"]`,feed)){
      const article=el.closest('article')
      if(article){observer.unobserve(article);article.remove()}
    }
    if(!feed.children.length)feed.innerHTML=noPosts()
  }
  async function copy(value,message){
    try{await navigator.clipboard.writeText(value)}
    catch{
      const tmp=document.createElement('textarea')
      tmp.value=value;document.body.append(tmp);tmp.select()
      const done=document.execCommand('copy');tmp.remove()
      if(!done){modal('Скопируйте вручную',`<textarea readonly>${escape(value)}</textarea>`);return}
    }
    toast(message)
  }
  const action=(act,label,shape,val='',cls='')=>`<button data-act="${act}" data-val="${escape(val)}" class="${cls}">${icon(shape,18)}${label}</button>`
  function finder(){
    modal('Поиск',`<input type="search" class="modal-search" placeholder="Поиск по W" maxlength="120" aria-label="Поиск" value="${escape(route.q)}"><div class="hits"></div>`,'finder')
    const box=$('.modal-search'),hits=$('.hits')
    let token=0
    const lookup=async()=>{
      const q=box.value.trim(),seq=++token
      if(!q){
        hits.innerHTML=tags.slice(0,8).map(t=>action('tag','#'+escape(t.tag),'trending',t.tag)).join('')+
          members.slice(0,5).map(a=>author(a,null,32)).join('')
        return
      }
      const rows=await db.feed({mode:'search',q})
      if(token!==seq)return
      hits.innerHTML=action('search','Все результаты по запросу «'+escape(q)+'»','search',q)+rows.slice(0,6).map(p=>`<button data-act="open" data-val="${p.id}">${ava(p.author,34)}<span>@${escape(p.author.handle)}<small>${escape((p.content||p.original?.content||'Медиа').slice(0,85))}</small></span></button>`).join('')
    }
    box.focus()
    box.oninput=()=>{clearTimeout(lookupTimer);lookupTimer=setTimeout(()=>lookup().catch(fail),220)}
    box.onkeydown=e=>{if(e.key==='Enter'&&box.value.trim())go({mode:'search',q:box.value.trim()}).catch(fail)}
    lookup().catch(fail)
  }
  function searchPage(q){
    if(q&&route.mode!=='search')modeBeforeSearch=route
    const method=route.mode==='search'?'replaceState':'pushState'
    return go(q?{mode:'search',q}:modeBeforeSearch||{mode:'home'},method)
  }
  search.oninput=()=>{
    clearTimeout(lookupTimer)
    lookupTimer=setTimeout(()=>searchPage(search.value.trim()).catch(fail),250)
  }
  search.onkeydown=e=>{
    if(e.key==='Enter'){clearTimeout(lookupTimer);searchPage(search.value.trim()).catch(fail);search.blur()}
  }
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&(!menu.hidden||$('.inline-emoji'))){e.preventDefault();popupClose();return}
    if(e.target.matches('input,textarea')){
      if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&e.target.form)e.target.form.requestSubmit()
      return
    }
    if(e.key==='/'&&!dialog.open){
      e.preventDefault()
      if(route.mode==='directory')return $('#feed .member-search input')?.focus()
      search.offsetWidth?search.focus():finder()
    }
  })
  let selected,emojiField
  async function act(el){
    const {act:k,val:v}=el.dataset
    const card=el.closest('article'),f=el.closest('form')
    const p=card?posts.get(card.dataset.id):selected
    const row=card?posts.get(card.dataset.row):null
    if(['like','save','repost','compose','uploadImage','uploadVideo','emoji','bookmarks','profile','quote','redo','settings','messages','contact'].includes(k)&&needLogin())return
    switch(k) {
      case 'editPost':return plus.editPost(p)
      case 'makePoll':if(!needLogin())extra.editPoll(f);break
      case 'vote':return extra.vote(el)
      case 'globalPin':return extra.pinPost(p)
      case 'collapsePin':return extra.collapse()
      case 'review':return extra.review()
      case 'directory':return go({mode:'directory'})
      case 'refreshDirectory':return go(route,'replaceState')
      case 'guide':return plus.guide()
      case 'discipline':return extra.discipline(v)
      case 'messageMenu':return personal?.messageMenu(el)
      case 'reportPost':return extra.report('post',v)
      case 'reportReply':return extra.report('comment',v)
      case 'replyMenu':
        selected=p
        popup(el,action('reportReply','Пожаловаться','flag',v)+(me?.admin?action('moderateReply','Удалить ответ','trash',v,'danger'):''))
        break
      case 'alerts':return go({mode:'alerts'})
      case 'moreAlerts':return community.alerts(true)
      case 'alertPost':return go({mode:'post',post:v,comment:el.dataset.comment||null})
      case 'pickMention':return community.pick(v)
      case 'mentioned':{
        const person=await db.contact(v)
        if(person)return go({mode:'profile',handle:person.handle})
        toast('Участник не найден',true);break
      }
      case 'mode':return community.mode(el)
      case 'blocks':return extra.review('blocks')
      case 'block':return extra.discipline(v,'ban')
      case 'jumpReply':{
        const node=$('[data-cid="'+v+'"]',card)
        node?.scrollIntoView({block:'center',behavior:'smooth'})
        node?.animate([{background:'#ef444428'},{background:'transparent'}],{duration:1400})
        break
      }
      case 'replyTo':{
        if(needLogin())return
        const t=$('.thread',card),reply=$('form',t),c=t.items.get(v)
        reply.dataset.parent=v
        $('.reply-target',t).innerHTML=`<span>В ответ @${escape(c.author.handle)}</span>${btn('cancelReply','Отменить ответ','close',16)}`
        $('textarea',reply).focus({preventScroll:true})
        reply.scrollIntoView({block:'center',behavior:'smooth'})
        break
      }
      case 'cancelReply':resetParent($('.reply-form',card));break
      case 'moderateReply':{
        const post=p,thread=card||$('article[data-id="'+post.id+'"]')
        modal('Удалить чужой ответ?','<p>Вложенные ответы сохранятся.</p><div class="confirm"><button class="subtle" data-act="close">Отмена</button><button class="primary confirm-reply">Удалить</button></div>','confirm-box')
        $('.confirm-reply',dialog).onclick=async()=>{
          dialog.close()
          try{await db.removeReply(v);if(thread)await showReplies(thread,false);await refresh(post.id)}catch(err){fail(err)}
        }
        break
      }
      case 'refreshLive':return plus.refreshLive()
      case 'live':case 'home':case 'media':case 'bookmarks':return go({mode:k})
      case 'messages':return go({mode:'messages'})
      case 'newChat':return personal?.newChat()
      case 'contact':return go({mode:'messages',peer:v})
      case 'settings':return personal.settings()
      case 'profile':return go({mode:k,handle:me.handle})
      case 'author':return go({mode:'profile',handle:v.toLowerCase()})
      case 'toggleText':{
        const box=el.closest('.text'),expand=el.getAttribute('aria-expanded')!=='true'
        $('.excerpt',box).hidden=expand
        $('.full-text',box).hidden=!expand
        el.setAttribute('aria-expanded',String(expand))
        el.textContent=expand?'Свернуть':'Показать полностью'
        if(!expand&&box.getBoundingClientRect().top<0)box.scrollIntoView({block:'center'})
        break
      }
      case 'open':return go({mode:'post',post:v})
      case 'back':if(history.state?.w)return history.back();return go({mode:'home'})
      case 'tab':return go({...route,popular:v==='popular',video:v==='video',following:v==='following'})
      case 'follow':if(!needLogin())return follows.toggle(el);break
      case 'connections':return follows.list(v)
      case 'moreConnections':return follows.more()
      case 'next':if(!busy)return loadPage();break
      case 'expand':expanded.has(v)?expanded.delete(v):expanded.add(v);sidebar();break
      case 'tag':return searchPage('#'+v)
      case 'search':return searchPage(v)
      case 'find':return finder()
      case 'fresh':return go(route)
      case 'account':case 'login':return auth()
      case 'logout':return db.logout()
      case 'demoLogin':return db.login()
      case 'oauth':
        el.disabled=true
        try{await db.login(v)}catch(err){$('.auth-note',dialog).textContent=err.message;el.disabled=false}
        break
      case 'close':dialog.close();break
      case 'compose':return compose()
      case 'uploadGif':if(!needLogin())$('input[name=gif]',f).click();break
      case 'uploadImage':case 'uploadVideo':all('input[type=file]',f)[k==='uploadVideo'?1:0].click();break
      case 'clear':previewFiles(f,f.filesList.filter((_,i)=>i!==Number(v)));break
      case 'emoji':
        emojiField=$('textarea',f)
        f.insertAdjacentHTML('beforeend','<div class="emoji-grid inline-emoji">'+['🔥','❤️','🚀','😂','😍','🤯','👌','👏','👀','😎','🎉','💯','👍','🙌','🥹','🤔','🌙','✨','🎮','💜'].map(e=>`<button type="button" data-act="insertEmoji" data-val="${e}">${e}</button>`).join('')+'</div>')
        $('.inline-emoji',f).scrollIntoView({block:'nearest'})
        break
      case 'insertEmoji':
        emojiField.setRangeText(v,emojiField.selectionStart,emojiField.selectionEnd,'end')
        emojiField.focus();updateForm(emojiField.form);break
      case 'reply':{
        const t=$('.thread',card)
        if(t.hidden)return showReplies(card)
        t.hidden=true;break
      }
      case 'older':return showReplies(card,false,true)
      case 'delReply':await db.removeReply(v);await showReplies(card,false);return refresh(p.id)
      case 'like':case 'save':return react(p,k==='like')
      case 'share':
        selected=p
        popup(el,action('forward','Переслать в ЛС','messages')+action('copyLink','Скопировать ссылку','copy'))
        break
      case 'forward':return extra.forward(p)
      case 'repost':
        selected=p
        popup(el,action('redo',p.my_repost?'Отменить репост':'Сделать репост','repeat')+action('quote','Цитировать','quote'))
        break
      case 'redo':{
        if(locks.has(p.id))return
        locks.add(p.id)
        try{
          if(p.my_repost){
            await db.remove({id:p.my_repost})
            discard(p.my_repost)
            toast('Репост отменён')
          } else {
            await db.create('',null,p.id)
            toast('Репост опубликован')
            if(route.mode==='home')await go(route)
          }
          await refresh(p.id);updateSide()
        } finally {locks.delete(p.id)}
        break
      }
      case 'quote':compose(p);break
      case 'more':{
        selected=row.user_id===me?.id?row:p
        const mine=selected.user_id===me?.id
        const options=mine? action('pin',selected.is_pinned?'Открепить от профиля':'Закрепить в профиле','pin')+action('delete','Удалить пост','trash','','danger')
          :(p.content?action('copyText','Скопировать текст','copy'):action('copyLink','Скопировать ссылку','copy'))+action('author','Перейти к автору','profile',p.author.handle)
        const global=mine&&me?.is_owner&&!selected.repost_of?action('globalPin',extra.isPinned(selected.id)?'Открепить от общей ленты':'Закрепить в общей ленте','pin'):''
        popup(el,(mine&&!plain(selected)?action('editPost','Изменить пост','pen'):'')+global+options+(!mine?action('reportPost','Пожаловаться','flag',selected.id):'')+(!mine&&me?.admin?action('delete','Удалить пост','trash','','danger')+action('discipline','Модерация автора','shield',selected.user_id):''))
        break
      }
      case 'copyText':return copy(p.content,'Текст скопирован')
      case 'copyLink':return copy(href({post:p.id}),'Ссылка скопирована')
      case 'pin':
        await db.pin(p.id,!p.is_pinned)
        p.is_pinned=!p.is_pinned
        toast(p.is_pinned?'Пост закреплён в профиле':'Пост откреплён')
        if(route.mode==='profile')return go(route)
        break
      case 'delete':
        modal('Удалить пост?',`<p>Пост, его ответы и репосты будут удалены без возможности восстановления.</p><div class="confirm"><button class="subtle" data-act="close">Отмена</button><button class="primary" data-act="confirmDelete">Удалить</button></div>`,'confirm-box')
        break
      case 'confirmDelete':{
        el.disabled=true
        try{
          const warning=await db.remove(p)
          dialog.close();discard(p.id)
          if(p.repost_of)await refresh(p.repost_of)
          updateSide()
          toast(warning||'Пост удалён',!!warning)
        }finally{el.disabled=false}
        break
      }
      case 'videoLight':{
        const from=$('video',el.parentElement),position=from.currentTime
        from.pause()
        modal('Видео',`<video src="${escape(from.src)}" controls autoplay playsinline></video>`,'lightbox')
        const player=$('video',dialog)
        player.currentTime=position
        dialog.addEventListener('close',()=>{if(from.isConnected)from.currentTime=player.currentTime},{once:true})
        break
      }
      case 'light':{
        if(el.matches('.still-gif')){
          const frame=$('canvas',el)
          if(!frame?.dataset.ready)return
          modal('GIF','<canvas aria-label="Первый кадр GIF"></canvas><button type="button" class="play-gif primary">Воспроизвести GIF</button>','lightbox')
          const copy=$('canvas',dialog),play=$('.play-gif',dialog)
          copy.width=frame.width;copy.height=frame.height
          copy.getContext('2d').drawImage(frame,0,0)
          play.onclick=async()=>{
            play.disabled=true
            try{
              const src=frame.dataset.wall?await plus.signed(frame.dataset.wall):frame.dataset.still
              if(!play.isConnected)return
              const img=new Image()
              img.alt='GIF';img.referrerPolicy='no-referrer'
              img.onerror=()=>{img.replaceWith(copy);play.hidden=false;play.disabled=false;toast('Не удалось открыть GIF',true)}
              img.src=src;copy.replaceWith(img);play.hidden=true
            }catch(err){play.disabled=false;fail(err)}
          }
          break
        }
        const src=$('img',el).src
        modal('Фотография',`<img src="${escape(src)}" alt="Фотография в полном размере" referrerpolicy="no-referrer">`,'lightbox')
        break
      }
    }
  }
  document.addEventListener('click',e=>{
    const el=e.target.closest('[data-act]')
    if(!menu.hidden||$('.inline-emoji'))popupClose()
    if(el){e.preventDefault();act(el).catch(fail)}
    else if(e.target.matches('textarea[readonly]')&&!me)auth()
  })
  window.addEventListener('scroll',()=>{if(!menu.hidden)popupClose()},{passive:true})
  window.addEventListener('resize',()=>{if(!menu.hidden)popupClose()})
  function banner(){
    $('#updates').innerHTML=pending.size?`<button data-act="fresh" class="primary">${icon('up',17)}Показать новые посты (${pending.size})</button>`:''
  }
  const queue=new Map()
  function change({table,event,row}){
    if(table==='w_pin'){extra?.loadPin();return}
    if(table==='w_signals'){
      extra?.loadPin()
      if(row.topic==='post'&&$('article[data-id="'+row.subject+'"],[data-quote="'+row.subject+'"]')){
        db.card(row.subject).then(post=>{if(!post)discard(row.subject)}).catch(fail)
      }
      if(row.topic==='comment')for(const el of all('.answer[data-cid="'+row.subject+'"]')){
        const card=el.closest('article')
        showReplies(card,false).catch(fail);refresh(card.dataset.id).catch(fail)
      }
      return
    }
    if(table==='w_dm_removed'){personal?.change('REMOVE',{id:row.message_id});return}
    if(table==='w_typing'){personal?.showTyping(row);return}
    if(table==='check-feed'){
      if(!db||busy||route.mode!=='home'||route.popular)return
      const turn=epoch
      return db.feed(route,null).then(rows=>{
        if(turn!==epoch)return
        for(const row of rows){
          if(!posts.has(row.id))pending.add(row.id)
          else if(!plain(row))reflect(row)
        }
        banner()
      })
    }
    if(table==='w_alerts'){community?.changed(event);return}
    if(table==='follows'){follows?.changed(row);personal?.permissions().catch(fail);return}
    if(table==='direct_messages'){personal?.change(event,row);return}
    if(table==='posts'){
      if(event==='INSERT'){
        updateSide()
        if(route.mode==='home'&&!route.popular&&!posts.has(row.id)&&(!route.video||row.media_type==='video'||row.repost_of)){
          if(route.following){
            const turn=epoch
            db.isFollowing(row.user_id).then(matches=>{
              if(matches&&turn===epoch&&!posts.has(row.id)){pending.add(row.id);banner()}
            }).catch(fail)
          }else{pending.add(row.id);banner()}
        }
        if(row.repost_of)refresh(row.repost_of).catch(fail)
      } else if(event==='DELETE'){
        pending.delete(row.id);banner()
        const removed=posts.get(row.id)
        if(removed){discard(row.id);if(removed.repost_of)refresh(removed.repost_of).catch(fail)}
        updateSide()
      } else if(event==='UPDATE'&&posts.has(row.id)){
        const p=posts.get(row.id)
        if(p.poll_options&&row.poll_counts){p.poll_counts=row.poll_counts;extra.repaint(p)}
        if(row.edited_at&&p.edited_at!==row.edited_at){
          Object.assign(p,{content:row.content,mentions:row.mentions,edited_at:row.edited_at})
          for(const node of all('article[data-id="'+row.id+'"] > .text,[data-quote="'+row.id+'"] > .text'))node.outerHTML=postText(p,route.mode==='post')
        }
        p.views_count=row.views_count
        all(`article[data-id="${row.id}"] .views span`).forEach(n=>n.textContent=fmt(row.views_count))
      }
      return
    }
    const ids=row.post_id?[row.post_id]:[...new Set(all('article').map(el=>el.dataset.id))]
    for(const id of ids){
      if(!posts.has(id))continue
      clearTimeout(queue.get(id))
      queue.set(id,setTimeout(async()=>{
        queue.delete(id)
        try{
          await refresh(id)
          for(const card of all(`article[data-id="${id}"]`))if(!$('.thread',card).hidden)await showReplies(card,false)
        }catch(err){fail(err)}
      },180))
    }
  }
  try{
    db=await (demo?window.createDemo:window.createCloud)(change)
    document.getElementById('startup')?.remove()
    me=db.me
    if(db.restricted){
      document.querySelector('.shell').innerHTML='<section class="blocked-wall"><img src="w.svg" width="48" alt="W"><h1>Аккаунт заблокирован</h1><p>Доступ к публикациям и личным сообщениям ограничен владельцем W.</p><button class="primary" data-act="logout">Выйти</button></section>'
      if(db.restricted.reason)document.querySelector('.blocked-wall p').textContent='Причина блокировки · '+db.restricted.reason
      return
    }
    const state=me&&db.accountState?await db.accountState().catch(()=>null):null
    plus=window.WPlus({db,me,demo,ava,info,refreshMembers,escape,dialog,modal,toast,fail,go,needLogin,route:()=>route,updateForm,postLimit,when})
    await plus.init()
    extra=window.WFeatures({db,me,plus,modal,dialog,escape,ava,info,btn,toast,fail,go,route:()=>route,media,updateForm,discard,needLogin})
    community=window.WCommunity({db,me,feed,dialog,modal,escape,ava,info,when,go,toast,fail,route:()=>route})
    follows=window.WFollows({db,me,plus,dialog,modal,ava,author,info,rich,escape,toast,fail,safeURL,community,
      refreshTimeline:()=>{if(route.following||route.mode==='profile'&&!dialog.open)return go(route,null)}})
    if(me){
      personal=window.WPersonal({db,me,plus,demo,dialog,modal,feed,ava,author,info,btn,toast,escape,fail,go,when,safeURL,
        saved:async()=>{
          $('#quick .write .avatar').outerHTML=ava(me,44)
          await go({mode:'profile',handle:me.handle},'replaceState')
          updateSide()
        }})
    }
    $('#quick').innerHTML=composer()
    plus.restore($('#quick form'),extra.editPoll)
    window.addEventListener('popstate',()=>go(readRoute(),null).catch(fail))
    let initial=readRoute()
    const loginRequired=(initial.following||['alerts','bookmarks','messages'].includes(initial.mode))&&!me
    if(loginRequired)initial={mode:'home'}
    await Promise.all([go(initial,'replaceState'),loadSide()])
    if(!demo){
      setInterval(refreshMembers,30000)
      document.addEventListener('visibilitychange',refreshMembers)
    }
    if(state?.next_post&&!exempt())cooldown(Date.parse(state.next_post))
    if(loginRequired)auth()
    else if(!oauthError)plus.welcome(state)
    if(oauthError)toast('Не удалось войти. Попробуйте ещё раз.',true)
    setInterval(()=>all('time').forEach(t=>t.textContent=when(t.dateTime)),30000)
  } catch(err){
    console.error(err)
    document.getElementById('startup')?.remove()
    if(!feed.children.length&&!$('#next button'))feed.innerHTML=`<div class="panel empty"><h2>Не удалось открыть ленту</h2><p>Проверьте подключение и доступ к хранилищу браузера.</p><a class="subtle" href="">Повторить</a>${demo?'':'<a class="subtle" href="?demo=1">Открыть демо</a>'}</div>`
  }
})();
