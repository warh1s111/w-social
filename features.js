'use strict'
window.WReason=err=>({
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
    const now=await db.online()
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
      note.textContent=date>Date.now()?'Отправка постов, ответов и ЛС ограничена до '+date.toLocaleTimeString('ru',{hour:'2-digit',minute:'2-digit'})+' после жалоб.':''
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
  const reasons={spam:'Спам или мошенничество',abuse:'Оскорбления или травля',danger:'Угрозы или опасный контент',media:'Недопустимое фото или видео',other:'Другое'}
  function report(kind,subject){
    if(needLogin())return
    modal(kind==='post'?'Жалоба на пост':'Жалоба на ответ',`<div class="dm-options">${Object.entries(reasons).map(([v,label])=>`<button data-reason="${v}">${icon('flag',17)}${label}</button>`).join('')}</div>`,'confirm-box')
    for(const b of all('[data-reason]',dialog))b.onclick=protect(async()=>{
      dialog.close()
      try{await db.report(kind,subject,b.dataset.reason);toast(db.demo?'Демо · Жалоба сохранена локально':'Жалоба отправлена модератору')}
      catch(e){if(e.code==='23505')toast('Вы уже пожаловались на этот материал');else throw e}
    })
  }
  async function review(){
    if(!me?.is_owner&&!me?.staff)return
    if(!me.admin){
      modal('Панель модератора','<p>Для просмотра жалоб включите режим админа.</p><div class="confirm"><button class="primary" data-enable>Включить режим админа</button></div>','confirm-box')
      $('[data-enable]',dialog).onclick=protect(async e=>{
        e.currentTarget.disabled=true
        await db.setMode(true)
        await go({mode:'profile',handle:me.handle})
        await review()
      })
      return
    }
    modal('Панель модератора','<div class="review-body"><div class="loader"></div></div>','review-modal')
    const box=$('.review-body',dialog)
    const [cases,mutes]=await Promise.all([db.review(),db.mutes()])
    if(!box.isConnected)return
    const render=()=>{
      box.innerHTML=`${me.is_owner?plus.button("admin","Управление W · галочки и роли"):""}<div class="review-stats"><strong>Жалобы · ${cases.length}</strong><button class="subtle" data-act="blocks">Блокировки</button></div>
        <p>3 жалобы скрывают материал. Два скрытия за сутки ограничивают отправку на час.</p>
        ${mutes.map((m,i)=>`<div class="muted-row"><span>@${escape(m.person.handle)} · мут до ${new Date(m.until_at).toLocaleTimeString('ru',{hour:'2-digit',minute:'2-digit'})}</span><button class="subtle" data-lift="${i}">Снять мут</button></div>`).join('')}
        ${cases.map((r,i)=>`<section class="review-item" data-index="${i}"><strong>${r.kind==='post'?'Пост':'Ответ'} · @${escape(r.handle)}</strong>
          <small>${r.state==='hidden'?'Скрыто':'На проверке'} · Жалоб ${r.total}</small>
          <div class="review-reasons">${[...new Set(r.reasons)].map(k=>reasons[k]).join(' · ')}</div>
          <div class="text">${escape(r.content)} ${escape(r.poll_options?.join(' / '))}</div>
          ${r.media_url?`<details><summary>Посмотреть вложение</summary>${media(r)}</details>`:''}
          <div class="review-actions"><button data-decision="ok" class="profile-button">${r.state==='hidden'?'Вернуть':'Отклонить жалобы'}</button>
           <button data-decision="delete" class="profile-button">Удалить</button>
           ${r.author_id!==me.id?`<button class="subtle" data-act="block" data-val="${r.author_id}">Блокировка</button>`:''}</div></section>`).join('')||'<p class="dm-empty">Новых жалоб нет</p>'}`
      all('[data-lift]',box).forEach(b=>b.onclick=protect(async()=>{b.disabled=true;await db.lift(mutes[b.dataset.lift].user_id);await review()}))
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
        await review()
      }))
    }
    render()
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
  return {drawPin,loadPin,collapse,pinPost,isPinned:id=>id===current?.id,online:id=>online.has(id),editPoll,options,poll,repaint,vote,forward,report,review,validate}
}
