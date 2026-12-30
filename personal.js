'use strict'
window.WPersonal=function({db,me,plus,demo,dialog,modal,feed,ava,author,info,btn,toast,escape,fail,go,when,saved,safeURL}){
  const $=(selector,root=document)=>root.querySelector(selector)
  const size=value=>[...value].length
  const head=$('#head'),main=$('main')
  let page=null,counter=0,ticket=0,refreshTimer
  const guarded=fn=>async(...args)=>{try{await fn(...args)}catch(error){fail(error)}}
  const stamp=iso=>new Date(iso).toLocaleTimeString('ru',{hour:'2-digit',minute:'2-digit'})
  const dateLabel=iso=>new Date(iso).toLocaleDateString('ru',{day:'numeric',month:'long',year:'numeric'})
  function badge(){
    const node=$('#unread')
    if(!node)return
    node.hidden=!counter
    node.textContent=counter>99?'99+':counter
    node.parentElement.setAttribute('aria-label',counter?'Сообщения, непрочитанных '+counter:'Сообщения')
  }
  async function unread(){
    const t=++ticket,n=await db.unread()
    if(t===ticket){counter=n;badge()}
  }

  // Keep the original GIF only for the profile. Lists use a small square still.
  async function crop(file,ratio=1){
    const gif=ratio===1&&file.type==='image/gif'
    if((!gif&&!['image/png','image/jpeg','image/webp'].includes(file.type))||!file.size||file.size>5242880)throw Error('type')
    const photo=await createImageBitmap(file)
    try{
      if(gif&&photo.width*photo.height>12000000)throw Error('size')
      const width=Math.min(photo.width,photo.height*ratio),height=width/ratio
      const canvas=document.createElement('canvas')
      canvas.width=Math.min(gif?192:ratio===1?512:1500,width);canvas.height=Math.max(1,Math.round(canvas.width/ratio))
      const ctx=canvas.getContext('2d')
      ctx.imageSmoothingQuality='high'
      ctx.drawImage(photo,(photo.width-width)/2,(photo.height-height)/2,width,height,0,0,canvas.width,canvas.height)
      return await new Promise((ok,bad)=>canvas.toBlob(b=>b&&b.type==='image/webp'?ok(b):bad(Error('image')),'image/webp',.9))
    }finally{photo.close()}
  }
  function settings(){
    modal('Настройки профиля',`<form class="settings-form">
      <div class="cover-editor">
        <div class="cover-view">${safeURL(me.cover_url)?`<img src="${escape(safeURL(me.cover_url))}" alt="Обложка">`:''}</div>
        <div class="cover-tools"><button type="button" class="profile-button upload-cover">${icon('camera',17)} Сменить обложку</button>
        <button type="button" class="icon-btn remove-cover" title="Убрать обложку" aria-label="Убрать обложку">${icon('close',18)}</button></div>
        <input hidden name="banner" type="file" accept="image/jpeg,image/png,image/webp" aria-label="Обложка профиля">
      </div>
      <div class="avatar-editor">
        <div class="avatar-view">${ava(me,78)}</div>
        <div><div class="avatar-controls">
          <button type="button" class="profile-button upload-avatar">${icon('camera',17)} Сменить фото</button>
          <button type="button" class="remove-avatar">Убрать</button>
        </div><small>JPG, PNG, GIF или WebP до 5 МБ. GIF оживает только в шапке профиля.</small></div>
        <input hidden name="photo" type="file" accept="image/jpeg,image/png,image/webp,image/gif" aria-label="Фото профиля">
      </div>
      <label>Отображаемое имя<input name="username" autocomplete="off" value="${escape(me.username)}" placeholder="Как вас называть?" aria-describedby="hint-username" readonly required>
        <small id="hint-username">Проверяем дату смены…</small></label>
      <label>Ник<span class="handle-edit"><span>@</span><input name="handle" autocapitalize="off" autocomplete="off" spellcheck="false" required readonly aria-describedby="hint-handle" value="${escape(me.handle)}"></span>
        <small id="hint-handle">Проверяем дату смены…</small>
      </label>
      <label>О себе<textarea name="bio" rows="3" placeholder="Расскажите о себе">${escape(me.bio)}</textarea><small class="bio-limit"></small></label>
      ${plus.prefs()}
      <label class="privacy"><span>Принимать личные сообщения<small>Только от взаимных подписчиков. При отключении история сохранится.</small></span><input role="switch" type="checkbox" name="receive" ${me.accept_messages===false?'':'checked'}></label>
      <div class="form-warning" role="status"></div>
      <div class="settings-buttons"><button type="button" data-act="close">Отмена</button><button type="submit" class="primary">Сохранить</button></div>
    </form>`,'settings-modal')
    const f=$('.settings-form',dialog),fields=f.elements
    const warn=$('.form-warning',f),submit=$('[type=submit]',f),view=$('.avatar-view',f)
    let avatar,avatarStill,cover,processing=false,busy=false
    const identity={username:me.username,handle:me.handle}
    const hints={username:'Раз в 7 дней · до 80 символов',handle:'Раз в 30 дней · до 40 символов, a–z, цифры и _'}
    let unlockTimer
    async function refreshNames(){
      clearTimeout(unlockTimer)
      try{
        const state=await db.nameStatus()
        if(!f.isConnected||!dialog.open)return
        const serverTime=Date.parse(state.server_time),start=performance.now()
        for(const key of Object.keys(hints)){
          if(fields[key].value===identity[key]||Date.parse(state[key+'_after'])>serverTime)fields[key].value=state[key]
          identity[key]=state[key]
        }
        function updateDates(){
          if(!f.isConnected||!dialog.open)return
          let next=Infinity
          for(const key of Object.keys(hints)){
            const until=Date.parse(state[key+'_after'])
            const left=until-serverTime-(performance.now()-start)
            const hint=$('#hint-'+key,f),input=fields[key]
            input.readOnly=left>0
            input.closest('label').classList.toggle('locked-name',left>0)
            if(left>0){
              const date=new Date(Math.ceil(until/60000)*60000)
              hint.textContent='Смена доступна '+date.toLocaleString('ru-RU',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'})
              next=Math.min(next,left)
            }else hint.textContent=hints[key]
          }
          if(Number.isFinite(next))unlockTimer=setTimeout(updateDates,Math.min(next+50,86400000))
        }
        updateDates()
      }catch{
        for(const key of Object.keys(hints)){
          fields[key].readOnly=true
          $('#hint-'+key,f).textContent='Не удалось проверить дату. Откройте настройки снова.'
        }
      }
    }
    dialog.addEventListener('close',()=>clearTimeout(unlockTimer),{once:true})
    refreshNames()
    for(const key of Object.keys(hints))fields[key].oninput=()=>{
      fields[key].removeAttribute('aria-invalid')
      warn.textContent=''
      $('.settings-buttons',f).before(warn)
    }
    const bio=()=>{$('.bio-limit',f).textContent=size(fields.bio.value)+' / 300'}
    bio()
    fields.bio.oninput=bio
    function editor(kind,input,view,exists,ratio,save){
      const remove=$('.remove-'+kind,f)
      remove.hidden=!exists
      remove.onclick=()=>{
        if(busy||processing)return
        save(null);warn.textContent=''
        view.innerHTML=ratio===1?ava({username:fields.username.value},78):''
        remove.hidden=true
      }
      $('.upload-'+kind,f).onclick=()=>{if(!busy&&!processing)input.click()}
      input.onchange=async()=>{
        const file=input.files[0]
        if(!file||busy||processing)return
        input.value='';processing=true;submit.disabled=true;warn.textContent=''
        try{
          const blob=await crop(file,ratio)
          if(!f.isConnected)return
          if(ratio===1&&file.type==='image/gif')save(file,blob)
          else save(blob)
          const url=URL.createObjectURL(blob),pic=new Image()
          pic.alt=ratio===1?'Новое фото профиля':'Новая обложка'
          pic.onload=pic.onerror=()=>URL.revokeObjectURL(url)
          pic.src=url;view.replaceChildren(pic);remove.hidden=false
        }catch{warn.textContent=ratio===1?'Выберите JPG, PNG, GIF или WebP до 5 МБ. Для GIF максимум 12 Мп.':'Выберите корректное изображение JPG, PNG или WebP до 5 МБ.'}
        finally{processing=false;submit.disabled=false}
      }
    }
    editor('avatar',fields.photo,view,me.avatar_url||Number.isInteger(me.portrait),1,(b,still)=>{avatar=b;avatarStill=still})
    editor('cover',fields.banner,$('.cover-view',f),me.cover_url,4,b=>cover=b)
    f.onsubmit=async e=>{
      e.preventDefault()
      if(busy||processing)return
      $('.settings-buttons',f).before(warn)
      const username=fields.username.value===identity.username?identity.username:fields.username.value.trim().normalize('NFC').replace(/\s+/g,' ')
      const handle=fields.handle.value.trim().replace(/^@/,'').toLowerCase()
      const bio=fields.bio.value.trim()
      if(!username||size(username)>80){warn.textContent='Укажите имя длиной от 1 до 80 символов.';return}
      if(!/^[a-z0-9_]{1,40}$/.test(handle)){warn.textContent='Проверьте ник. Разрешены только a–z, цифры и знак подчёркивания.';return}
      if(size(bio)>300){warn.textContent='Сократите описание до 300 символов.';return}
      busy=true;submit.disabled=true;submit.textContent='Сохраняем…';warn.textContent=''
      try{
        const changes={bio,accept_messages:fields.receive.checked,accent:fields.accent.value,private_account:fields.privateAccount.checked}
        if(!fields.username.readOnly&&username!==identity.username)changes.username=username
        if(!fields.handle.readOnly&&handle!==identity.handle)changes.handle=handle
        const result=await db.saveProfile(changes,avatar,cover,avatarStill)
        if(f.isConnected&&dialog.open)dialog.close()
        toast(result||'Профиль обновлён',!!result)
        await saved().catch(fail)
      }catch(err){
        const code=err.code==='23505'?'w_handle_taken':err.message
        const errors={
          w_username_taken:'Это имя уже занято. Выберите другое.',
          w_handle_taken:'Этот ник уже занят. Выберите другой.',
          w_username_invalid:'Укажите видимое имя, без пустых символов.',
          w_username_wait:'Имя можно менять раз в 7 дней.',
          w_handle_wait:'Ник можно менять раз в 30 дней.'
        }
        if(Object.hasOwn(errors,code)){
          const field=fields[code.startsWith('w_username')?'username':'handle']
          if(code.endsWith('_wait'))await refreshNames()
          else field.setAttribute('aria-invalid','true')
          warn.textContent=errors[code]
          field.closest('label').append(warn)
          field.focus()
        }else warn.textContent=window.WReason(err)||'Не удалось сохранить профиль. Проверьте подключение и повторите.'
      }finally{busy=false;submit.disabled=false;submit.textContent='Сохранить'}
    }
  }

  function leave(){
    if(page){stopTyping(page);clearTimeout(page.timer);clearTimeout(page.typingExpiry);clearInterval(page.check);page.media?.close()}
    page=null
    main.classList.remove('in-thread','in-inbox')
  }
  function newContactRow(a){
    return `<button type="button" data-act="contact" data-val="${escape(a.id)}" class="dm-contact">${ava(a,42)}${info(a,null,false)}${a.accept_messages===false?'<small>ЛС закрыты</small>':icon('messages',18)}</button>`
  }
  function conversation(c){
    const who=c.peer
    return `<button type="button" class="conversation ${Number(c.unread)>0?'has-unread':''}" data-act="contact" data-val="${escape(who.id)}">
      ${ava(who,46)}
      <span class="dm-summary">${info(who,null,false)}<span class="snippet">${c.sender_id===me.id?'Вы · ':''}${escape(c.body||(c.kind==='image'?'Фотография':'Голосовое сообщение'))}</span></span>
      <span class="dm-activity">${c.pinned?icon("pin",14):""} ${when(c.created_at)}${Number(c.unread)?`<b>${c.unread}</b>`:''}</span>
    </button>`
  }
  async function drawList(p,append=false){
    if(page!==p)return
    const q=p.box.value.trim().replace(/^@/,'')
    const iteration=++p.listVersion
    const offset=append?p.offset:0
    const list=p.results
    if(q||p.newChat){
      const peers=await db.friends(q)
      if(page!==p||iteration!==p.listVersion)return
      list.innerHTML=peers.length?`<h3>Взаимные подписки</h3>`+peers.map(newContactRow).join(''):'<p class="dm-empty">Никого не нашли. Для новых сообщений нужна взаимная подписка и открытые ЛС.</p>'
      return
    }
    const rows=await db.conversations(offset)
    if(page!==p||iteration!==p.listVersion)return
    if(!append)list.innerHTML=''
    if(!rows.length&&!offset){
      list.innerHTML=`<div class="dm-empty">${icon('messages',32)}<h2>Пока нет диалогов</h2><p>Найдите собеседника по имени или нику.</p><button class="primary" data-act="newChat">Написать сообщение</button></div>`
      return
    }
    $('.load-dms',list)?.remove()
    list.insertAdjacentHTML('beforeend',rows.map(conversation).join(''))
    p.offset=offset+rows.length
    if(rows.length===40){
      list.insertAdjacentHTML('beforeend','<button class="subtle load-dms">Показать ещё</button>')
      $('.load-dms',list).onclick=guarded(()=>drawList(p,true))
    }
  }
  function newChat(){
    if(!page?.box)return
    const p=page
    p.newChat=!p.newChat;p.box.value=''
    const el=$('[data-act="newChat"]',head)
    el.innerHTML=p.newChat?'Отмена':icon('pen',17)+' Написать'
    if(p.newChat)p.box.focus()
    return drawList(p)
  }
  async function inbox(p){
    main.classList.add('in-inbox')
    head.innerHTML=`<div class="page-title dm-heading"><h1>Сообщения</h1><button class="profile-button" data-act="newChat">${icon('pen',17)} Написать</button></div>`
    feed.innerHTML=`<div class="dm-search">${icon('search',18)}<input type="search" autocomplete="off" maxlength="80" placeholder="Найти по имени или @нику" aria-label="Поиск собеседника"></div>${demo?'<p class="dm-demo">Демо · Сообщения сохраняются только в этом браузере</p>':''}${me.accept_messages===false?'<button data-act="settings" class="dm-demo">Входящие закрыты · Настроить</button>':''}<div class="dm-results"><div class="loader"></div></div>`
    p.box=$('.dm-search input',feed);p.results=$('.dm-results',feed);p.listVersion=0
    p.box.oninput=()=>{
      clearTimeout(p.timer)
      p.listVersion++
      p.results.innerHTML='<div class="loader"></div>'
      p.timer=setTimeout(guarded(()=>drawList(p)),180)
    }
    await drawList(p)
  }

  async function receipts(p){
    if(p!==page||!p.timeline||document.hidden||p.reading||dialog.open)return
    const box=p.timeline,bb=box.getBoundingClientRect()
    const ids=[...box.querySelectorAll('[data-unseen]')].filter(el=>{
      const r=el.getBoundingClientRect()
      return r.top<bb.bottom&&r.bottom>bb.top
    }).map(el=>el.dataset.id)
    if(!ids.length)return
    p.reading=true
    try{
      await db.markRead(p.peer,ids)
      for(const id of ids){
        if(p.items.has(id))p.items.get(id).is_read=true
        box.querySelector('[data-id="'+id+'"]')?.removeAttribute('data-unseen')
      }
      await unread()
    }finally{p.reading=false}
  }
  const reactions=['❤️','🔥','😂','👍','😢','😮']
  const short=m=>m?(m.body||({voice:'Голосовое сообщение',image:'Фото'}[m.kind])||'Пересланный пост').slice(0,100):'Сообщение недоступно'
  function quoted(p,m){
    if(!m.reply_to)return ''
    const ref=p.items.get(m.reply_to)
    return `<button type="button" class="dm-quote" data-source="${escape(m.reply_to)}"><b>${ref?escape(ref.sender_id===me.id?'Вы':p.person.username):'Ответ'}</b><span>${escape(short(ref))}</span></button>`
  }
  function likes(m){
    const values=Object.values(m.reactions||{})
    return values.length?`<div class="dm-reacts">${reactions.filter(e=>values.includes(e)).map(e=>`<button data-react="${e}" aria-pressed="${m.reactions[me.id]===e}">${e}${values.filter(x=>x===e).length>1?' 2':''}</button>`).join('')}</div>`:''
  }
  function reply(p,m){
    const form=$('.dm-form',feed)
    if(!p.allowed||!form)return
    p.reply=m?.id||null
    const node=$('.dm-replying',form)
    node.innerHTML=m?`<div><b>В ответ · ${escape(m.sender_id===me.id?'Вы':p.person.username)}</b><span>${escape(short(m))}</span></div><button type="button" aria-label="Отменить ответ">${icon('close',17)}</button>`:''
    if(m){$('button',node).onclick=()=>reply(p,null);$('textarea',form).focus()}
  }
  async function react(p,m,emoji){
    if(!m||!p.allowed||p.reacting)return
    p.reacting=true
    try{paint(p,[await db.updateDM(m.id,{react_with:emoji})])}finally{p.reacting=false}
  }
  function gestures(p){
    const t=p.timeline
    const read=n=>p.items.get(n?.closest('.bubble')?.dataset.id)
    let drag,lastTouch=0,lastId
    t.onclick=guarded(async e=>{
      const b=e.target.closest('button')
      if(b?.dataset.react)await react(p,read(b),b.dataset.react)
      if(b?.dataset.source){
        const id=b.dataset.source
        let n=$('.bubble[data-id="'+id+'"]',t)
        if(n){n.scrollIntoView({block:'center',behavior:'smooth'});n.animate([{outline:'2px solid #fff'},{outline:'2px solid transparent'}],{duration:1300});return}
        const m=await db.getDM(id)
        if(page===p&&m)modal('Исходное сообщение',`<p class="text">${escape(m.body||short(m))}</p>`,'confirm-box')
      }
    })
    t.ondblclick=guarded(async e=>{
      if(Date.now()-lastTouch<650||e.target.closest('button,a,input,video'))return
      await react(p,read(e.target),'❤️')
    })
    t.addEventListener('touchstart',e=>{
      const el=e.target.closest('.bubble'),a=e.touches[0]
      drag=el&&p.allowed&&e.touches.length===1&&!e.target.closest('button,input,video,a')?{el,x:a.clientX,y:a.clientY,dx:0,time:Date.now()}:null
    },{passive:true})
    t.addEventListener('touchmove',e=>{
      if(!drag)return
      const a=e.touches[0],x=a.clientX-drag.x,y=a.clientY-drag.y
      if(Math.abs(y)>Math.abs(x)&&Math.abs(y)>9){drag.el.style.transform='';drag=null;return}
      drag.dx=x
      if(Math.abs(x)>8){e.preventDefault();drag.el.style.transform='translateX('+Math.min(65,Math.max(-65,x))+'px)'}
    },{passive:false})
    t.addEventListener('touchcancel',()=>{if(drag)drag.el.style.transform='';drag=null})
    t.addEventListener('touchend',guarded(async()=>{
      if(!drag)return
      const {el,dx,time}=drag,m=read(el)
      drag=null;el.style.transform=''
      if(!m)return
      if(Math.abs(dx)>=46){reply(p,m);return}
      if(Math.abs(dx)>9||Date.now()-time>330)return
      const twice=lastId===m.id&&Date.now()-lastTouch<330
      lastTouch=Date.now();lastId=twice?null:m.id
      if(twice)await react(p,m,'❤️')
    }))
  }
  async function peerState(p){
    if(!db.lastSeen||page!==p||!p.canSeeTyping)return
    const row=await db.lastSeen(p.peer),node=$('.last-seen',head)
    if(!node||page!==p||!row)return
    const ago=Math.floor((Date.now()-Date.parse(row.touched_at))/60000)
    node.textContent=Date.now()-Date.parse(row.touched_at)<75000?'В сети':'Был в сети '+(ago<60?Math.max(1,ago)+' мин. назад':ago<1440?Math.floor(ago/60)+' ч. назад':new Date(row.touched_at).toLocaleDateString('ru'))
  }
  function paint(p,rows,{older=false,force=false}={}){
    if(page!==p||!p.timeline)return
    const box=p.timeline,oldTop=box.scrollTop,oldHeight=box.scrollHeight
    const bottom=oldHeight-oldTop-box.clientHeight<70
    for(const row of rows){
      if(p.removed.has(row.id))continue
      const other=row.sender_id===me.id?row.recipient_id:row.sender_id
      if(other!==p.peer)continue
      const old=p.items.get(row.id)
      p.items.set(row.id,{...row,is_read:row.is_read||!!old?.is_read})
    }
    const items=Array.from(p.items.values()).sort((a,b)=>a.created_at.localeCompare(b.created_at)||a.id.localeCompare(b.id))
    p.oldest=items[0]
    let prev='',html=p.hasOlder?'<button type="button" class="earlier subtle">Показать предыдущие</button>':''
    if(!items.length)html+=`<div class="dm-empty">${ava(p.person,62)}<h2>${escape(p.person.username)}</h2><p>${p.person.accept_messages===false?'Этот пользователь закрыл личные сообщения.':'Здесь начнётся ваш диалог.'}</p></div>`
    for(const msg of items){
      const mine=msg.sender_id===me.id,day=dateLabel(msg.created_at)
      if(day!==prev)html+=`<div class="dm-date">${escape(day)}</div>`
      prev=day
      const voice=msg.kind==='voice'&&msg.attachment
      html+=`<div class="bubble ${mine?'mine':'theirs'}${voice?' has-voice':''}${msg.body?' has-caption':''}" data-id="${escape(msg.id)}" ${!mine&&!msg.is_read?'data-unseen':''}>
        ${quoted(p,msg)}${msg.attachment?'<div class="dm-asset">Загрузка…</div>':''}${msg.shared_post?`<button class="shared-post" data-act="open" data-val="${escape(msg.shared_post)}">${icon('feed',20)}<span>Пост в W</span>${icon('next',16)}</button>`:`<span>${escape(msg.body)}</span>`}
        ${likes(msg)}<small>${msg.edited_at?'Изменено · ':''}${stamp(msg.created_at)}${mine?`<span class="receipt" title="${msg.is_read?'Прочитано':'Отправлено'}">${icon('check',13)}${msg.is_read?icon('check',13):''}</span>`:''}</small>
        ${btn('messageMenu','Действия с сообщением','more',18,'dm-more','aria-haspopup="dialog"')}
      </div>`
    }
    const assets=new Map([...box.querySelectorAll('.dm-asset')].map(n=>[n.parentElement.dataset.id,n]))
    const playing=[...box.querySelectorAll('audio')].find(a=>!a.paused)
    box.innerHTML=html
    for(const node of box.querySelectorAll('.dm-asset')){
      const id=node.parentElement.dataset.id,old=assets.get(id)
      if(old)node.replaceWith(old)
      p.media.fill(old||node,p.items.get(id))
    }
    if(playing?.isConnected&&playing.paused)playing.play().catch(()=>{})
    for(const node of box.querySelectorAll('.shared-post')){
      const id=node.dataset.val
      if(!p.cards.has(id))p.cards.set(id,db.card(id).catch(()=>null))
      p.cards.get(id).then(post=>{
        if(!node.isConnected)return
        node.disabled=!post
        $('span',node).textContent=post?'@'+post.author.handle+' · '+(post.content||'Медиа в W').slice(0,115):'Публикация недоступна'
      })
    }
    for(const node of box.querySelectorAll('[data-source]')){
      const id=node.dataset.source
      if(p.items.has(id)||p.removed.has(id))continue
      db.getDM(id).then(m=>{
        if(!m||!node.isConnected||p.removed.has(id))return
        $('b',node).textContent=m.sender_id===me.id?'Вы':p.person.username
        $('span',node).textContent=short(m)
      }).catch(()=>{})
    }
    if(p.hasOlder)$('.earlier',box).onclick=guarded(async()=>{
      if(p.loading)return
      p.loading=true
      try{
        const batch=await db.thread(p.peer,p.oldest)
        p.hasOlder=batch.length===40
        paint(p,batch,{older:true})
      }finally{p.loading=false}
    })
    box.scrollTop=older?oldTop+box.scrollHeight-oldHeight:force||bottom?box.scrollHeight:oldTop
    requestAnimationFrame(guarded(()=>receipts(p)))
  }
  async function chat(p){
    main.classList.add('in-thread')
    head.innerHTML=`<div class="dm-header">${btn('messages','К диалогам','back')}<h1>Сообщения</h1></div>`
    feed.innerHTML='<div class="loader"></div>'
    const [person,rows]=await Promise.all([db.social(p.peer),db.thread(p.peer)])
    if(page!==p)return
    if(!person||person.id===me.id){feed.innerHTML='<p class="dm-empty">Собеседник не найден</p>';return}
    p.person=person
    head.innerHTML=`<div class="dm-header">${btn('messages','К диалогам','back')}${author(person,null,40,false)}</div>`
    $('.dm-header .identity',head).insertAdjacentHTML('beforeend','<span class="typing-status" role="status" aria-live="polite"></span>')
    p.allowed=person.accept_messages!==false&&person.followed&&person.follows_me
    $('.dm-header .identity',head).insertAdjacentHTML('beforeend','<span class="last-seen"></span>')
    const pin=document.createElement('button')
    pin.className='icon-btn pin-chat'
    pin.innerHTML=icon('pin',19)
    $('.dm-header',head).append(pin)
    const pinned=on=>{
      pin.setAttribute('aria-pressed',String(on))
      pin.title=on?'Открепить диалог':'Закрепить диалог'
      pin.setAttribute('aria-label',pin.title)
    }
    pin.disabled=true
    db.chatPin(p.peer).then(r=>{pinned(!!r);pin.disabled=false}).catch(()=>pin.remove())
    pin.onclick=guarded(async()=>{
      const on=pin.getAttribute('aria-pressed')!=='true'
      pin.disabled=true
      try{await db.setChatPin(p.peer,on);pinned(on);toast(on?'Диалог закреплён':'Диалог откреплён')}finally{pin.disabled=false}
    })
    p.canSeeTyping=!!(person.followed&&person.follows_me&&me.accept_messages!==false)
    if(p.canSeeTyping&&db.peerTyping){
      db.peerTyping(p.peer).then(row=>{
        if(!row||page!==p||p.typingSeen)return
        const ttl=4500-Math.max(0,Date.now()-Date.parse(row.touched_at))
        if(ttl>0)showTyping(row,ttl)
      }).catch(()=>{})
    }
    p.cards=new Map();p.removed=new Set()
    feed.innerHTML=`<div class="timeline" role="log" aria-label="Переписка"></div>
      ${!p.allowed?`<p class="dm-disabled">${person.accept_messages===false?'Собеседник закрыл личные сообщения':'Для отправки нужна взаимная подписка'} · <button class="subtle" data-act="author" data-val="${escape(person.handle)}">Профиль</button></p>`:`<form class="dm-form">
        <div class="dm-replying"></div><div class="dm-draft" aria-live="polite"></div><div class="dm-input">
        <input hidden type="file" accept="image/png,image/webp,image/jpeg">
        <button type="button" class="icon-btn pick-image" title="Прикрепить скриншот" aria-label="Прикрепить скриншот">${icon('image',20)}</button>
        <textarea rows="1" autocomplete="off" placeholder="Сообщение…" aria-label="Сообщение"></textarea><small></small>
        <button type="button" class="icon-btn voice" title="Записать голосовое" aria-label="Записать голосовое">${icon('mic',20)}</button>
        <button type="submit" class="primary" aria-label="Отправить" title="Отправить" disabled>${icon('send',20)}</button></div><div class="form-warning" role="status"></div>
      </form>`}`
    p.timeline=$('.timeline',feed)
    p.items=new Map()
    gestures(p);peerState(p).catch(()=>{})
    p.hasOlder=rows.length===40
    p.timeline.onscroll=()=>{
      clearTimeout(p.timer)
      p.timer=setTimeout(guarded(()=>receipts(p)),120)
    }
    const form=$('.dm-form',feed)
    p.media=window.WAttachments({db,form,timeline:p.timeline,resize:()=>resize(),
      senderAvatar:row=>ava(!row||row.sender_id===me.id?me:p.person,42)})
    paint(p,rows,{force:true})
    p.check=setInterval(()=>{if(!document.hidden){reconcile(p).catch(()=>{});peerState(p).catch(()=>{})}},20000)
    if(p.waiting)sync(p).catch(fail)
    if(!form||page!==p)return
    const input=$('textarea',form),btnSend=$('[type=submit]',form),remaining=$('small',form),warn=$('.form-warning',form)
    const resize=()=>{
      const n=size(input.value)
      p.media.sync(!!p.sending)
      btnSend.disabled=p.sending||p.media.busy||(!input.value.trim()&&!p.media.file)||n>2000
      remaining.textContent=n>1850?2000-n:''
      input.style.height='auto'
      input.style.height=Math.min(134,input.scrollHeight)+'px'
    }
    input.oninput=()=>{resize();if(input.value.trim())typing(p);else stopTyping(p)}
    input.onblur=()=>stopTyping(p)
    input.onkeydown=e=>{
      if(e.key==='Enter'&&!e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.isComposing){
        e.preventDefault()
        if(!btnSend.disabled)form.requestSubmit()
      }
    }
    form.onsubmit=async e=>{
      e.preventDefault()
      const text=input.value.trim()
      if((!text&&!p.media.file)||p.media.busy||size(input.value)>2000||p.sending||page!==p)return
      stopTyping(p);p.sending=true;resize();warn.textContent=''
      const draft=input.value
      try{
        const msg=await db.sendMessage(p.peer,text,p.media.file,null,p.reply||null)
        if(page!==p)return
        p.media.reset();reply(p,null)
        if(input.value===draft)input.value=''
        paint(p,[msg],{force:true})
        input.focus({preventScroll:true})
      }catch(err){
        warn.textContent=window.WReason(err)||(err.code==='42501'?'Проверьте взаимную подписку и настройки ЛС.':'Сообщение не отправлено. Проверьте подключение.')
      }finally{p.sending=false;resize()}
    }
  }
  function typing(p){
    if(!p.lastType||Date.now()-p.lastType>1800){
      p.lastType=Date.now();db.typing(p.peer,true).catch(()=>{})
    }
    clearTimeout(p.typeTimer)
    p.typeTimer=setTimeout(()=>stopTyping(p),3200)
  }
  function stopTyping(p){
    clearTimeout(p.typeTimer)
    if(p.lastType){p.lastType=0;db.typing(p.peer,false).catch(()=>{})}
  }
  function showTyping(row,ttl=4500){
    const p=page,node=$('.typing-status',head)
    if(!p?.canSeeTyping||p.peer!==row.sender_id||!node||row.recipient_id!==me.id)return
    p.typingSeen=true
    clearTimeout(p.typingExpiry)
    if(!row.typing){node.replaceChildren();return}
    if(!node.hasChildNodes())node.innerHTML='печатает<span aria-hidden="true"><i></i><i></i><i></i></span>'
    p.typingExpiry=setTimeout(()=>node.replaceChildren(),ttl)
  }
  function drop(p,id){
    if(!p?.items||p!==page)return
    p.removed.add(id)
    if(p.reply===id)reply(p,null)
    if(p.items.delete(id)||[...p.items.values()].some(m=>m.reply_to===id)){
      const audio=$('[data-id="'+id+'"] audio',p.timeline)
      audio?.pause()
      paint(p,[])
    }
  }
  async function reconcile(p){
    if(!p?.items||page!==p)return
    const ids=[...p.items.keys()]
    for(let i=0;i<ids.length;i+=75){
      const gone=await db.removed(ids.slice(i,i+75))
      for(const row of gone)drop(p,row.message_id)
    }
    await permissions()
  }
  async function permissions(){
    const p=page
    if(!p?.timeline)return
    const a=await db.social(p.peer)
    if(page===p&&a&&p.allowed!==(a.accept_messages!==false&&a.followed&&a.follows_me))await go({mode:'messages',peer:p.peer},null)
  }
  function messageMenu(el){
    const p=page,msg=p?.items.get(el.closest('.bubble').dataset.id)
    if(!msg)return
    const mine=msg.sender_id===me.id
    const label=msg.shared_post?'Пересланный пост':msg.kind==='voice'?'Голосовое сообщение':msg.body||'Фото'
    modal('Сообщение',`<div class="dm-sample">
        ${ava(mine?me:p.person,34)}
        <div><strong>${mine?'Вы':escape(p.person.username)}</strong><span>${escape(label)}</span></div>
        <time>${stamp(msg.created_at)}</time>
      </div>
      ${p.allowed?`<div class="emoji-bar">${reactions.map(x=>`<button data-react="${x}" aria-pressed="${msg.reactions?.[me.id]===x}">${x}</button>`).join('')}</div>`:''}
      <div class="dm-options">
        ${p.allowed?`<button data-answer><span class="scope-icon">${icon('chat',19)}</span><span>Ответить</span></button>`:''}
        ${p.allowed&&mine&&!msg.shared_post&&msg.body?`<button data-edit><span class="scope-icon">${icon('pen',19)}</span><span>Изменить</span></button>`:''}
        <button data-scope="self"><span class="scope-icon">${icon('profile',19)}</span><span>Удалить у меня<small>У собеседника сообщение останется</small></span></button>
        ${mine?`<button data-scope="both"><span class="scope-icon">${icon('trash',19)}</span><span>Удалить у всех<small>Исчезнет у вас и у собеседника</small></span></button>`:''}
        <button data-act="close">Отмена</button>
      </div>`,'dm-delete')
    for(const b of dialog.querySelectorAll('[data-react]'))b.onclick=guarded(async()=>{dialog.close();await react(p,msg,b.dataset.react)})
    const answer=$('[data-answer]',dialog),edit=$('[data-edit]',dialog)
    if(answer)answer.onclick=()=>{dialog.close();reply(p,msg)}
    if(edit)edit.onclick=()=>plus.edit('Изменить сообщение',msg.body,2000,async body=>paint(p,[await db.updateDM(msg.id,{body})]))
    for(const button of dialog.querySelectorAll('[data-scope]'))button.onclick=guarded(async()=>{
      const both=button.dataset.scope==='both'
      dialog.close()
      await db.removeMessage(msg,both)
      drop(p,msg.id);await unread()
      toast(both?'Удалено у всех':'Удалено у вас')
    })
  }
  async function open(peer){
    const p=page={peer}
    try{if(peer)await chat(p);else await inbox(p)}
    catch(err){
      if(page===p){
        feed.innerHTML=`<div class="dm-empty"><h2>Не удалось загрузить сообщения</h2><button class="subtle" data-act="messages">Повторить</button></div>`
        fail(err)
      }
    }
  }
  async function sync(p){
    if(!p||p!==page)return
    if(!p.peer){if(p.box&&!p.box.value&&!p.newChat)await drawList(p);return}
    if(!p.timeline){p.waiting=true;return}
    const rows=await db.thread(p.peer)
    await reconcile(p)
    paint(p,rows)
  }
  function change(event,row){
    const p=page
    if(event==='REMOVE'){drop(p,row.id)}
    else if(p?.timeline&&row&&(row.sender_id===p.peer||row.recipient_id===p.peer)){
      if(event==='INSERT'&&row.sender_id===p.peer)showTyping({...row,typing:false})
      paint(p,[row])
    }else if(p?.peer&&!p.timeline)p.waiting=true
    clearTimeout(refreshTimer)
    refreshTimer=setTimeout(guarded(async()=>{
      await unread()
      if(event==='SYNC'||!page?.peer)await sync(page)
    }),120)
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)change('SYNC')})
  dialog.addEventListener('close',()=>{if(page?.timeline)receipts(page).catch(fail)})
  unread().catch(fail)
  return {settings,open,newChat,leave,change,badge,showTyping,permissions,messageMenu}
}
