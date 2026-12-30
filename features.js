'use strict'
window.WReason=err=>({
  w_denied:'Это действие недоступно для вашей роли.',
  w_cooldown:'Между публикациями должно пройти 7 минут. Черновик сохранён.',
  w_word:'Текст содержит запрещённое слово. Измените формулировку.',
  w_mutual:'Для отправки нужна взаимная подписка.',
  w_muted:'Отправка временно ограничена модерацией. Попробуйте позже.',
  w_abuse:'Уберите угрозы и оскорбления из текста.',
  w_spam:'Похоже на спам. Проверьте текст и количество ссылок.',
  w_danger:'Уберите опасные предложения или чужие личные данные.',
  w_tags:'В одной записи можно отметить до 8 человек.',
  w_duplicate:'Вы недавно отправляли похожий текст. Подождите пару минут.',
  w_rate:'Слишком много сообщений подряд. Попробуйте чуть позже.',
  w_report_rate:'Лимит жалоб на сегодня исчерпан.',
  w_poll:'Добавьте вопрос и от 2 до 4 разных вариантов ответа.',
  w_media:'Не удалось проверить файл. Прикрепите его заново.',
  w_unavailable:'Материал уже скрыт или недоступен.',
  w_reviewed:'Модератор уже проверил этот материал.'
})[err?.message]
window.WFeatures=function({db,me,plus,modal,dialog,escape,ava,info,btn,toast,fail,go,route,media,updateForm,discard,needLogin}){
  const $=(s,r=document)=>r.querySelector(s)
  const all=(s,r=document)=>[...r.querySelectorAll(s)]
  const protect=fn=>async e=>{try{await fn(e)}catch(err){dialog.close();fail(err)}}
  const pin=document.createElement('div')
  pin.id='announcement'
  $('#quick').after(pin)
  let current=null,serial=0,online=new Set()
  async function presence(){
    if(document.hidden)return
    if(me)await db.heartbeat().catch(()=>{})
    const ids=[...new Set(all('.avatar[data-person]').filter(el=>{const r=el.getBoundingClientRect();return r.width&&r.bottom>-300&&r.top<innerHeight+300}).map(el=>el.dataset.person).filter(Boolean))]
    const now=await db.online(ids.slice(0,100))
    online=new Set(now.map(u=>u.user_id))
    all('.avatar[data-person]').forEach(a=>a.classList.toggle('is-online',online.has(a.dataset.person)))
  }
  const beat=()=>presence().catch(()=>{})
  beat()
  if(me&&db.myMute){
    const note=document.createElement('div')
    note.className='mute-note'
    note.setAttribute('role','status')
    $('#head').after(note)
    const check=async()=>{
      if(document.hidden)return
      const mute=await db.myMute()
      const date=new Date(mute?.until_at)
      note.textContent=date>Date.now()?'Мут до '+date.toLocaleString('ru')+' · '+(mute.reason||'Повторные жалобы'):''
    }
    const refresh=()=>check().catch(()=>{})
    refresh();setInterval(refresh,60000);document.addEventListener('visibilitychange',refresh)
  }
  if(!db.demo){
    setInterval(beat,30000)
    document.addEventListener('visibilitychange',beat)
  }
  function drawPin(){
    pin.innerHTML=''
    if(!current||route().mode!=='home'||route().video||route().popular||route().following)return
    const compact=localStorage.getItem('w-collapsed-pin')===current.id
    pin.innerHTML=`<div class="pinned-row ${compact?'collapsed':''}">
      <button data-act="open" data-val="${current.id}">${icon('pin',17)}<b>Закреплено</b>${compact?'':`<span>${escape(current.content||'Медиа от основателя W')}</span>`}</button>
      ${btn('collapsePin',compact?'Развернуть':'Свернуть','down',17)}</div>`
  }
  async function reloadPin(){
    const n=++serial,p=await db.pinned()
    if(n===serial){current=p;drawPin()}
  }
  const loadPin=()=>reloadPin().catch(()=>{})
  loadPin()
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)loadPin()})
  function collapse(){
    if(!current)return
    localStorage.setItem('w-collapsed-pin',localStorage.getItem('w-collapsed-pin')===current.id?'':current.id)
    drawPin()
  }
  async function pinPost(post){
    if(!me?.is_owner||post.user_id!==me.id||post.repost_of)return
    const id=current?.id===post.id?null:post.id
    await db.setPin(id);await reloadPin()
    toast(id?'Пост закреплён над общей лентой':'Закрепление снято')
  }
  function editPoll(form){
    const old=$('.poll-editor',form)
    if(old){old.remove();$('textarea',form).placeholder='Что нового?';updateForm(form);return}
    $('textarea',form).placeholder='Задайте вопрос…'
    const node=document.createElement('div')
    node.className='poll-editor'
    node.innerHTML=`<div class="poll-heading">${icon('poll',18)}<b>Опрос</b>${btn('makePoll','Убрать опрос','close',17)}</div>
      <div class="choices"></div><button type="button" class="poll-add">${icon('plus',15)} Добавить вариант</button>`
    $('.preview',form).after(node)
    const add=$('.poll-add',node),box=$('.choices',node)
    const layout=()=>{
      const rows=all('.choice-row',box)
      rows.forEach((r,i)=>{
        const input=$('input',r)
        input.placeholder='Вариант '+(i+1)
        input.setAttribute('aria-label',input.placeholder)
        $('button',r).hidden=rows.length===2
      })
      add.hidden=rows.length===4
      updateForm(form)
    }
    function option(){
      if(box.children.length===4)return
      const r=document.createElement('div')
      r.className='choice-row'
      r.innerHTML=`<input type="text" maxlength="80" autocomplete="off" required><button type="button" aria-label="Убрать вариант">${icon('close',16)}</button>`
      $('button',r).onclick=()=>{r.remove();layout()}
      box.append(r);layout()
      $('input',r).focus()
    }
    add.onclick=option
    option();option()
    if(!$('textarea',form).value)$('textarea',form).focus()
    else $('input',box).focus()
  }
  function options(form){
    if(!$('.poll-editor',form))return null
    const choices=all('.choices input',form).map(n=>n.value.trim())
    if(!$('textarea',form).value.trim()||choices.length<2||choices.length>4||choices.some(s=>!s)||new Set(choices.map(x=>x.toLowerCase())).size!==choices.length)throw Error('w_poll')
    return choices
  }
  function poll(p){
    if(!p.poll_options)return ''
    const voted=!!p.my_vote,counts=p.poll_counts||[],total=counts.reduce((sum,n)=>sum+n,0)
    return `<div class="poll" data-poll="${escape(p.id)}">${p.poll_options.map((option,i)=>{
      const percent=total?Math.round((counts[i]||0)*100/total):0,mine=p.my_vote===i+1
      return voted?`<div class="poll-result ${mine?'chosen':''}" style="--pct:${percent}%"><span>${escape(option)} ${mine?icon('check',15):''}</span><b>${percent}%</b></div>`:
        `<button type="button" data-act="vote" data-val="${i+1}">${escape(option)}</button>`
    }).join('')}<small>${voted?'Ваш голос учтён':'Выберите один вариант'} · Голосов ${total}</small></div>`
  }
  function repaint(post){
    for(const node of all('[data-poll="'+post.id+'"]'))node.outerHTML=poll(post)
  }
  async function vote(el){
    if(needLogin())return
    const node=el.closest('[data-poll]'),id=node.dataset.poll
    if(node.busy)return
    node.busy=true
    try{
      await db.vote(id,Number(el.dataset.val)).catch(e=>{if(e.code!=='23505')throw e})
      const row=await db.card(id)
      if(row)repaint(row)
    }finally{node.busy=false}
  }
  function forward(post){
    if(needLogin())return
    modal('Переслать в ЛС',`<p class="forward-caption">@${escape(post.author.handle)} · ${escape((post.content||'Медиа в W').slice(0,115))}</p>
      <input class="friend-filter" placeholder="Поиск по @нику" aria-label="Поиск по нику"><div class="friends"></div>`,'social-modal')
    const box=$('.friends',dialog),field=$('.friend-filter',dialog)
    let query=0,busy=false
    const search=protect(async()=>{
      const n=++query
      const peers=await db.friends(field.value.trim().replace(/^@/,''))
      if(n!==query||!box.isConnected)return
      box.innerHTML=peers.map(a=>`<button class="send-peer" data-peer="${escape(a.id)}">${ava(a,40)}${info(a)}${icon('send',18)}</button>`).join('')||'<p class="dm-empty">Нужна взаимная подписка и открытые ЛС.</p>'
      all('.send-peer',box).forEach(b=>b.onclick=protect(async()=>{
        if(busy)return
        busy=true;b.disabled=true
        await db.sendMessage(b.dataset.peer,'Публикация W',null,post.id)
        if(box.isConnected)dialog.close()
        toast('Пост отправлен в ЛС')
      }))
    })
    field.oninput=search;search()
  }
  const reasons={spam:'Спам или мошенничество',abuse:'Оскорбления или травля',danger:'Угрозы или опасный контент',media:'Недопустимое фото или видео',politics:'Политические высказывания',other:'Другое'}
  function report(kind,subject){
    if(needLogin())return
    const title=kind==='post'?'Жалоба на пост':'Жалоба на ответ'
    modal(title,`<div class="dm-options report-options">${Object.entries(reasons).map(([v,label])=>`<button data-reason="${v}">${icon('flag',17)}${label}${icon('next',16)}</button>`).join('')}</div>`,'confirm-box')
    for(const choice of all('[data-reason]',dialog))choice.onclick=()=>{
      const reason=choice.dataset.reason
      modal(title,`<div class="plus-body report-sheet"><strong>${reasons[reason]}</strong><label>Что произошло?<textarea rows="4" maxlength="600" placeholder="Объясните, в чём нарушение"></textarea></label>
       <small>Пояснение увидят только модераторы. От 3 до 600 символов.</small>
       <small role="alert"></small><footer><button data-prev class="subtle">Назад</button><button class="primary" data-file-report disabled>Отправить жалобу</button></footer></div>`,'plus-modal report-modal')
      const box=$('.report-sheet',dialog),field=$('textarea',box),submit=$('[data-file-report]',box)
      field.focus()
      field.oninput=()=>submit.disabled=[...field.value.trim()].length<3
      $('[data-prev]',box).onclick=()=>report(kind,subject)
      submit.onclick=async()=>{
        submit.disabled=true
        try{
          await db.report(kind,subject,reason,field.value.trim())
          if(box.isConnected)dialog.close()
          toast(db.demo?'Демо · Жалоба сохранена локально':'Жалоба отправлена модератору')
        }catch(e){$('[role=alert]',box).textContent=e.code==='23505'?'Вы уже отправили жалобу на эту запись.':window.WReason(e)||'Не удалось отправить жалобу.';submit.disabled=false}
      }
    }
  }
  async function discipline(id,start='warn'){
    if(!me?.admin||id===me.id)return
    const [a,ban]=await Promise.all([db.contact(id),db.sanction(id)])
    if(!a||a.is_owner||a.is_moderator&&!me.is_owner)return toast('Этот аккаунт защищён от модерации.',true)
    const actions=ban?{restore:'Разблокировать'}:{warn:'Предупредить',mute:'Выдать мут',ban:'Заблокировать'}
    modal('Модерация аккаунта',`<div class="plus-body decision">
     <header>${ava(a,44)}${info(a,null,false)}</header>
     <div class="decision-actions">${Object.entries(actions).map(([key,label])=>`<button data-sanction="${key}">${label}</button>`).join('')}</div>
     <p class="decision-hint"></p>
     <div class="duration"><input aria-label="Длительность" type="number" step="1" min="1" value="15"><select aria-label="Единица времени"><option value="1">секунд</option><option value="60" selected>минут</option><option value="3600">часов</option><option value="86400">дней</option><option value="604800">недель</option></select></div>
     <label>Причина для участника<textarea rows="3" maxlength="350" placeholder="Что произошло и какое правило нарушено?"></textarea></label>
     <small class="deadline"></small><small role="alert"></small>
     <footer><button data-act="close" class="subtle">Отмена</button><button class="primary" data-apply></button></footer></div>`,'plus-modal decision-modal')
    const box=$('.decision',dialog),field=$('textarea',box),apply=$('[data-apply]',box),duration=$('.duration',box),msg=$('[role=alert]',box)
    let kind=ban?'restore':start
    const seconds=()=>Number($('input',box).value)*Number($('select',box).value)
    const valid=()=>Number.isInteger(Number($('input',box).value))&&seconds()>0&&seconds()<=31536000
    function update(){
      for(const b of all('[data-sanction]',box))b.setAttribute('aria-pressed',String(b.dataset.sanction===kind))
      duration.hidden=kind!=='mute';field.parentElement.hidden=!!ban
      $('.decision-hint',box).textContent=ban?'Причина блокировки · '+(ban.reason||'Не указана'):{warn:'Участник получит предупреждение без ограничений.',mute:'До окончания мута участник не сможет публиковать посты, отвечать и писать в ЛС.',ban:'Доступ к аккаунту будет ограничен до ручной разблокировки.'}[kind]
      $('.deadline',box).textContent=kind==='mute'?valid()?'До '+new Date(Date.now()+seconds()*1000).toLocaleString('ru'):'Укажите целое число. Максимум — 365 дней.':''
      apply.textContent=actions[kind]
      apply.disabled=!ban&&([...field.value.trim()].length<3||kind==='mute'&&!valid())
    }
    for(const b of all('[data-sanction]',box))b.onclick=()=>{kind=b.dataset.sanction;update()}
    box.oninput=update;update()
    apply.onclick=async()=>{
      if(apply.disabled)return
      apply.disabled=true
      try{
        if(ban)await db.unblock(id)
        else await db.decision(id,kind,field.value.trim(),kind==='mute'?seconds():null)
        if(box.isConnected)dialog.close()
        toast({restore:'Аккаунт разблокирован',warn:'Предупреждение отправлено',mute:'Мут выдан',ban:'Аккаунт заблокирован'}[kind])
      }catch(err){msg.textContent=window.WReason(err)||'Не удалось применить действие. Проверьте права.';apply.disabled=false}
    }
  }
  async function review(tab='cases',offset=0){
    if(!me?.is_owner&&!me?.staff)return
    const owner=me.is_owner===true
    const role=owner?'Владелец W':'Модератор'
    const badge=`<span class="staff-role ${owner?'role-owner':'role-mod'}">${icon(owner?'owner':'sword',18)}${role}</span>`
    if(!me.admin){
      modal('Панель модератора',`<header class="review-toolbar">${badge}</header><p>Включите режим модерации, чтобы просматривать жалобы и принимать решения.</p><div class="confirm"><button class="primary" data-enable>Включить модерацию</button></div>`,'confirm-box')
      $('[data-enable]',dialog).onclick=protect(async e=>{
        e.currentTarget.disabled=true
        await db.setMode(true)
        await go({mode:'profile',handle:me.handle})
        await review(tab,offset)
      })
      return
    }
    const tabs={cases:'Жалобы',people:'Участники',mutes:'Муты',blocks:'Блокировки'}
    modal('Панель модератора',`<div class="review-body">
     <header class="review-toolbar">${badge}${owner?plus.button("admin","Управление W · галочки и роли"):""}</header>
     <nav class="review-tabs">${Object.entries(tabs).map(([key,title])=>`<button data-review="${key}" aria-pressed="${tab===key}">${title}</button>`).join('')}</nav>
     <div class="review-content"><div class="loader"></div></div></div>`,'review-modal')
    const box=$('.review-content',dialog)
    for(const b of all('[data-review]',dialog))b.onclick=protect(()=>review(b.dataset.review))
    const actions=a=>a.id===me.id||a.is_owner||a.is_moderator&&!me.is_owner?'':`<button class="profile-button" data-act="discipline" data-val="${a.id}">Действия</button>`
    if(tab==='people'){
      plus.browse(box,'roles',a=>`<div class="plus-row">${ava(a,36)}<button class="by" data-act="author" data-val="${escape(a.handle)}">${info(a,null,false)}</button>${actions(a)}</div>`)
      return
    }
    const rows=await (tab==='cases'?db.review(offset):tab==='mutes'?db.mutes(offset):db.blocks(offset))
    if(!box.isConnected)return
    if(tab==='cases'){
      const cases=rows
      box.innerHTML=`<p>Три жалобы скрывают запись. Два скрытия за сутки дают автоматический мут на час.</p>
        ${cases.map((r,i)=>`<section class="review-item" data-index="${i}"><strong>${r.kind==='post'?'Пост':'Ответ'} · @${escape(r.handle)}</strong>
          <small>${r.state==='hidden'?'Скрыто':'На проверке'} · Жалоб ${r.total}</small>
          <div class="review-reasons">${(r.feedback||r.reasons.map(reason=>({reason}))).map(f=>`<div><b>${escape(reasons[f.reason]||'Другое')}</b>${f.text?`<p>${escape(f.text)}</p>`:''}</div>`).join('')}</div>
          <div class="text">${escape(r.content)} ${escape(r.poll_options?.join(' / '))}</div>
          ${r.media_url?`<details><summary>Посмотреть вложение</summary>${media(r)}</details>`:''}
          <div class="review-actions"><button data-decision="ok" class="profile-button">${r.state==='hidden'?'Вернуть':'Отклонить жалобы'}</button>
           <button data-decision="delete" class="profile-button">Удалить</button>
           ${r.author_id!==me.id?`<button class="subtle" data-act="discipline" data-val="${r.author_id}">Меры к автору</button>`:''}</div></section>`).join('')||'<p class="dm-empty">Нет открытых жалоб</p>'}`
      all('[data-decision]',box).forEach(b=>b.onclick=protect(async()=>{
        const row=cases[b.closest('section').dataset.index]
        if(b.dataset.decision==='delete'){
          if(!b.dataset.again){b.dataset.again='1';b.textContent='Подтвердить удаление';return}
          b.disabled=true
          if(row.kind==='post'){
            const warning=await db.remove({...row,id:row.subject,user_id:row.author_id})
            if(warning)toast(warning,true)
            discard(row.subject)
          }else{
            await db.removeReply(row.subject)
            all('[data-cid="'+row.subject+'"]').forEach(n=>n.remove())
          }
        }else{b.disabled=true;await db.restore(row.kind,row.subject)}
        await review(tab,offset)
      }))
    }else{
      const muted=tab==='mutes'
      box.innerHTML=rows.map((r,i)=>`<div class="decision-row"><div><strong>@${escape(r.person?.handle)}</strong>
       <small>${muted?'Мут до ':'Блокировка от '}${new Date(r.until_at||r.created_at).toLocaleString('ru')}</small>
       <p>${escape(r.reason||(muted?'Автоматический мут после жалоб':'Причина не указана'))}</p></div>
       ${muted?`<button class="profile-button" data-lift="${i}">Снять мут</button>`:`<button class="profile-button" data-act="discipline" data-val="${r.user_id}">Разблокировать</button>`}</div>`).join('')||'<p class="dm-empty">Активных ограничений нет</p>'
      for(const b of all('[data-lift]',box))b.onclick=protect(async()=>{b.disabled=true;await db.lift(rows[b.dataset.lift].user_id);await review(tab,offset)})
    }
    if(offset||rows.length===25){
      box.insertAdjacentHTML('beforeend',`<footer><button class="subtle" data-page="-1" ${!offset?'disabled':''}>Назад</button><button class="subtle" data-page="1" ${rows.length<25?'disabled':''}>Далее</button></footer>`)
      for(const b of all('[data-page]',box))b.onclick=protect(()=>review(tab,offset+25*Number(b.dataset.page)))
    }
  }
  async function validate(file){
    if(!file)return
    const bytes=new Uint8Array(await file.slice(0,32).arrayBuffer())
    const matches=(a,i=0)=>a.every((b,j)=>bytes[i+j]===b)
    const label=(s,i=0)=>matches([...s].map(c=>c.charCodeAt(0)),i)
    const valid={'image/png':matches([137,80,78,71,13,10,26,10]),'image/jpeg':matches([255,216,255]),
      'image/webp':label('RIFF')&&label('WEBP',8),'image/gif':label('GIF87a')||label('GIF89a'),
      'video/mp4':label('ftyp',4),'video/webm':matches([26,69,223,163])}
    if(!valid[file.type])throw Error('w_media')
    if(file.type.startsWith('image/')){
      const img=new Image(),url=URL.createObjectURL(file)
      try{
        img.src=url
        await img.decode()
        if(!img.naturalWidth||img.naturalWidth*img.naturalHeight>50000000)throw Error('w_media')
      }catch{throw Error('w_media')}finally{URL.revokeObjectURL(url)}
    }
  }
  return {drawPin,loadPin,collapse,pinPost,isPinned:id=>id===current?.id,online:id=>online.has(id),editPoll,options,poll,repaint,vote,forward,report,review,discipline,validate}
}
