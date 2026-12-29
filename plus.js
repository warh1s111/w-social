'use strict'
window.WPlus=function({db,me,demo,ava,escape:esc,dialog,modal,toast,fail,go,route,updateForm,postLimit,when}){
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
    if(!me)return
    const [blocks,requests]=await Promise.all([db.ignored(),db.requested()])
    ignored=new Map(blocks.map(x=>[x.peer,x.person]))
    requested=new Set(requests.map(x=>x.target))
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
    async function refreshLive(){
      if(document.hidden)return
      try{
        await db.syncLive().catch(()=>{})
        live=new Map((await db.live()).filter(r=>/^[a-z0-9_]{1,40}$/.test(r.login)).map(r=>[r.user_id,r.login]))
      }catch{live.clear()}
      for(const node of all('.avatar[data-person]'))setLive(node)
    }
    function setLive(node){
      const login=live.get(node.dataset.person)
      node.classList.toggle('on-air',!!login)
      node.querySelector('.air-label')?.remove()
      if(login)node.insertAdjacentHTML('beforeend',liveTag(node.dataset.person))
    }
    refreshLive()
    setInterval(refreshLive,60000)
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshLive()})
  }
  function liveTag(id){
    const login=live.get(id)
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
      const url=await signed(n.dataset.wall)
      if(n.isConnected)n.src=url
    }catch{n.replaceWith('Вложение недоступно')}
  }),{rootMargin:'500px'})
  new MutationObserver(records=>{
    for(const r of records){
      for(const n of r.removedNodes)if(n.nodeType===1)all('[data-wall]',n).forEach(el=>lazy.unobserve(el))
      for(const n of r.addedNodes)if(n.nodeType===1)all('[data-wall]',n).forEach(el=>lazy.observe(el))
    }
  }).observe(document.body,{childList:true,subtree:true})
  function prefs(){
    return `<fieldset class="accent-choice"><legend>Цвет профиля</legend>${colors.map((c,i)=>`<label style="--swatch:${c}"><input type="radio" name="accent" value="${c}" aria-label="${['Красный','Оранжевый','Розовый','Фиолетовый','Синий','Зелёный'][i]}" ${tint(me.accent)===c?'checked':''}><i></i></label>`).join('')}</fieldset>
      <label class="privacy"><span>Закрытый аккаунт<small>Посты, статус и музыка видны одобренным подписчикам. Нынешние подписчики останутся. Имя, фото, обложка и описание публичны. Старые прямые ссылки на файлы могут работать.</small></span><input type="checkbox" name="privateAccount" role="switch" ${me.private_account?'checked':''}></label>`
  }
  function badge(a){
    return a.member_no>0&&a.member_no<=100?`<span class="og-mark" title="W OG · в первой сотне участников" aria-label="W OG">OG</span>`:''
  }
  function renderStatus(node,x){
    node.replaceChildren()
    const left=Date.parse(x?.status_until)-Date.now()
    if(left>0&&x.status_text){
      const st=document.createElement('span')
      st.className='status-text';st.textContent=x.status_text
      st.title='W Status · до '+new Date(x.status_until).toLocaleString('ru-RU')
      node.append(st)
      setTimeout(()=>st.remove(),left+100)
    }
    if(x?.music){
      node.insertAdjacentHTML('beforeend',`<div class="profile-song"><strong>♫ &nbsp;${esc(x.track||'Музыка профиля')}</strong><audio aria-label="Музыка профиля" controls preload="none"></audio></div>`)
      const player=$('audio',node)
      signed(x.music).then(url=>{player.src=url}).catch(()=>player.replaceWith('Трек недоступен'))
    }
  }
  function profile(a,root){
    const card=$('.profile-card',root)
    card.style.setProperty('--tint',tint(a.accent))
    const mine=me?.id===a.id,hidden=locked(a)
    const buttons=mine?button('status','Статус и музыка')+button('wrapped','W Wrapped')+button('requests','Заявки')+button('ignored','Чёрный список'):me?button('ignore',ignored.has(a.id)?'Разблокировать':'В чёрный список',a.id):''
    if(ignored.has(a.id))$('.profile-controls',card).replaceChildren()
    $('.profile-identity',card).insertAdjacentHTML('afterend',`<div class="member-info">${a.private_account?'Закрытый профиль · ':''}${a.member_no?'Участник №'+Number(a.member_no)+' · ':''}В W с ${fmt(a.created_at)}</div><div class="status-holder"></div>`)
    $('.social-counts',card).insertAdjacentHTML('afterend',`<div class="plus-links">${buttons}${!hidden?button('achieve','Достижения',a.id):''}</div>${hidden?'<p class="locked-wall">'+(ignored.has(a.id)?'Пользователь в чёрном списке':'Для просмотра постов отправьте заявку на подписку.')+'</p>':''}`)
    if(!hidden)db.extras(a.id).then(x=>{if(card.isConnected)renderStatus($('.status-holder',card),x)}).catch(()=>{})
    if(mine)db.requests().then(rows=>{if(card.isConnected&&rows.length)$('[data-plus=requests]',card).textContent+=' · '+rows.length}).catch(()=>{})
  }
  const locked=a=>a.id!==me?.id&&(ignored.has(a.id)||a.private_account&&!a.followed)
  async function status(){
    const x=await db.extras(me.id)||{}
    modal('Статус и музыка',`<div class="plus-body">
    <label>W Status <small>Исчезнет через 24 часа</small><textarea rows="2" maxlength="120" placeholder="Что сейчас происходит?">${esc(Date.parse(x.status_until)>Date.now()?x.status_text:'')}</textarea></label>
    <div><strong>Музыка профиля</strong><p>Загрузите свой трек. MP3, M4A или OGG до 15 МБ. Воспроизведение по нажатию.</p>
    ${x.music?`<label class="clear-track"><input type="checkbox"> Убрать ${esc(x.track)}</label>`:''}
    <input type="file" accept="audio/mpeg,audio/mp4,audio/ogg"></div><small role="alert"></small>
    <button class="primary" data-save>Сохранить</button></div>`,'plus-modal')
    const box=$('.plus-body',dialog)
    $('[data-save]',box).onclick=async e=>{
      const b=e.currentTarget;b.disabled=true
      try{
        const file=$('[type=file]',box).files[0],value=$('textarea',box).value.trim()
        if(file&&(!['audio/mpeg','audio/mp4','audio/ogg'].includes(file.type)||!file.size||file.size>15728640))throw Error('w_media')
        const remove=$('[type=checkbox]',box)?.checked
        await db.updateExtras({status_text:value,...(remove?{music:null,track:null}:{})},file)
        dialog.close();await reload()
      }catch(err){$('[role=alert]',box).textContent=window.WReason(err)||'Не удалось сохранить. Проверьте файл и подключение.'}
      finally{b.disabled=false}
    }
  }
  function person(p,actions){
    return `<div class="plus-row">${ava(p,36)}<button class="plus-person" data-act="author" data-val="${esc(p.handle)}"><strong>${esc(p.username)}</strong><small>@${esc(p.handle)}</small></button>${actions}</div>`
  }
  async function list(type){
    const requests=type==='requests'
    let rows
    if(requests)rows=(await db.requests()).map(({person:p})=>person(p,button('accept','Принять',p.id)+button('reject','Отклонить',p.id,'subtle')))
    else{await loadLinks();rows=Array.from(ignored.values(),p=>person(p,button('unignore','Разблокировать',p.id)))}
    modal(requests?'Заявки на подписку':'Чёрный список',`<div class="plus-body">${rows.join('')||'<p>'+(requests?'Новых заявок нет':'Список пуст')+'</p>'}</div>`,'plus-modal')
  }
  async function insight(id,month){
    const x=await db.totals(id,month)
    if(!x)return toast('Статистика недоступна')
    if(month===-1){
      const goals=[['posts',1,'Первый пост'],['likes',10,'Первая десятка лайков'],['replies',25,'В центре обсуждения'],['followers',50,'Своя аудитория'],['reposts',10,'На репосте'],['posts',100,'Автор сотни']]
      modal('Достижения W',`<div class="plus-body goals">${goals.map(([key,n,label])=>`<div class="${x[key]>=n?'done':''}">${icon(x[key]>=n?'check':'chart',20)}<strong>${label}</strong><small>${x[key]} / ${n}</small><progress max="${n}" value="${x[key]}"></progress></div>`).join('')}</div>`,'plus-modal')
    }else{
      const now=new Date(),date=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-month,1))
      modal('W Wrapped',`<div class="plus-body wrapped"><div>${button('previous','Предыдущий месяц','','subtle')} ${button('current','Этот месяц','','subtle')}</div>
        <section style="--tint:${tint(me.accent)}"><p>${date.toLocaleDateString('ru',{month:'long',year:'numeric',timeZone:'UTC'})} · @${esc(me.handle)}</p>
        ${Object.entries(numbers).map(([k,label])=>`<div><strong>${x[k]}</strong><small>${label}</small></div>`).join('')}</section>
        <small>Считаем сохранившиеся записи, реакции и подписки за месяц по UTC. Эту сводку видите только вы.</small></div>`,'plus-modal')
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
    if(['people','log','notice'].includes(tab)){
      do{
        const batch=await db.peoplePlus(people.length)
        people.push(...batch)
        if(batch.length<500)break
      }while(box.isConnected)
    }
    if(!box.isConnected)return
    if(tab==='people'){
      const roles=new Set((await db.staff()).map(a=>a.user_id))
      box.innerHTML=`<p>W Live доступен владельцу с золотой галочкой и участникам с синей при входе через Twitch. Права модератора выдаются отдельно. Модератор может проверять жалобы, удалять публикации и блокировать участников.</p><input type="search" placeholder="Поиск по имени или @нику"><div class="roster"></div>`
      const input=$('input',box),roster=$('.roster',box)
      function draw(){
        const q=input.value.replace(/^@/,'').toLowerCase()
        roster.innerHTML=people.filter(p=>(p.handle+' '+p.username).toLowerCase().includes(q)).map(p=>person(p,p.is_owner?`<span class="badge gold" title="Владелец W">${icon('owner',18)}</span><strong>Владелец · W Live</strong>`:button('badge',p.is_verified?'Снять галочку':'Выдать галочку',p.id,p.is_verified?'profile-button blue':'profile-button')+
          button('staff',roles.has(p.id)?'Снять роль':'Назначить модератором',p.id))).join('')||'<p>Никого не нашли</p>'
      }
      input.oninput=draw;draw()
      roster.onclick=protect(async e=>{
        const b=e.target.closest('button[data-plus]')
        if(!b)return
        const p=people.find(u=>u.id===b.dataset.key),isBadge=b.dataset.plus==='badge',on=!(isBadge?p.is_verified:roles.has(p.id))
        if(!confirm((isBadge?(on?'Выдать синюю галочку':'Снять синюю галочку'):(on?'Назначить модератором':'Снять роль модератора'))+' · @'+p.handle+'?'))return
        b.disabled=true
        try{
          await db.assign(isBadge?'w_badges':'w_admin_mode',p.id,on)
          if(isBadge){p.is_verified=on;if(!on)live.delete(p.id)}
          else if(on)roles.add(p.id);else roles.delete(p.id)
          draw()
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
      const names=new Map(people.map(p=>[p.id,'@'+p.handle]))
      box.innerHTML=(await db.activity()).map(r=>`<div class="audit-line"><small>${new Date(r.at_time).toLocaleString('ru')} · ${esc(names.get(r.actor)||'Модератор')}</small>${esc(auditLabels[r.action]||r.action)} · ${esc(names.get(r.target)||r.target)}</div>`).join('')||'<p>Журнал пока пуст</p>'
    }
    if(tab==='notice'){
      const ids=people.filter(a=>a.id!==me.id).map(a=>a.id)
      box.innerHTML=`<p>Сообщение появится в уведомлениях всех остальных участников. Получателей — ${ids.length}.</p><textarea maxlength="500" rows="5" placeholder="Текст уведомления"></textarea><button class="primary">Отправить всем</button>`
      $('button',box).onclick=protect(async e=>{
        const notice=$('textarea',box).value.trim(),b=e.currentTarget
        if(!notice||!ids.length||!confirm('Отправить всем участникам W?\n\n'+notice))return
        b.disabled=true
        try{await db.broadcast(notice,ids);dialog.close();toast('Уведомления отправлены')}finally{b.disabled=false}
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
        case 'accept':case 'reject':
          await db.accept(id,k==='accept');await list('requests')
          dialog.addEventListener('close',()=>reload().catch(fail),{once:true});break
        case 'ignore':case 'unignore':{
          const on=!ignored.has(id)
          if(on&&!confirm('Добавить в чёрный список? Взаимные подписки и заявки будут отменены. Переписка останется.'))return
          await db.ignore(id,on);await loadLinks()
          if(k==='unignore')return await list('ignored')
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
  return {init,prefs,profile,badge,locked,requested:id=>requested.has(id),liveTag,onAir:id=>live.has(id),
    request:async(id,on)=>{await db.request(id,on);await loadLinks()},
    editPost:p=>edit('Изменить пост',p.content,postLimit(),async v=>{await db.editPost(p.id,v);await reload()}),
    edit,button,persist,restore,clearDraft}
}
