'use strict'
window.WCommunity=function({db,me,feed,dialog,modal,escape,ava,info,when,go,toast,fail,route}){
  let unread=0,version=0,serial=0,refreshTimer,countTimer,lookupTimer,active,blocks=[],page=null
  const $=(s,node=document)=>node.querySelector(s)
  const kinds={
    system:['alerts','Сообщение W'],accepted:['check','Заявка принята'],
    like:['heart','Лайк на ваш пост'],follow:['users','Новая подписка на вас'],
    reply:['chat','Ответ в обсуждении'],repost:['repeat','Репост вашей записи'],mention:['mention','Вас упомянули']
  }
  function badge(){
    const n=$('#alert-count')
    if(!n)return
    n.hidden=!unread;n.textContent=unread>99?'99+':unread
    n.parentElement.setAttribute('aria-label',unread?'Уведомления, непрочитанных '+unread:'Уведомления')
  }
  async function count(){
    if(!me)return
    const token=++serial,value=await db.alertCount()
    if(token===serial){unread=value;badge()}
  }
  function row(a){
    const who=a.person,[shape,label]=kinds[a.kind]
    const preview=a.notice||a.reply?.content||a.post?.content||''
    return `<div class="activity ${a.is_read?'':'new'}" data-alert="${a.id}">
      <button class="actor" data-act="author" data-val="${escape(who.handle)}" aria-label="Профиль @${escape(who.handle)}">${ava(who,43)}<i class="kind-${a.kind}">${icon(shape,14)}</i></button>
      <button class="activity-link ${a.kind==='system'?'notice-full':''}" data-act="${a.post_id?'alertPost':'author'}" data-val="${escape(a.post_id||who.handle)}" data-comment="${escape(a.comment_id)}">
        ${info(who,a.created_at,false)}<span>${label}</span>${preview?`<small>${escape(preview)}</small>`:''}
      </button></div>`
  }
  async function alerts(append=false){
    const here=route()
    if(here.mode!=='alerts')return
    const token=++version,offset=append&&page?.here===here?page.offset:0
    if(!offset&&!feed.children.length)feed.innerHTML='<div class="loader"></div>'
    const list=await db.alerts(offset)
    if(token!==version||route()!==here)return
    page={here,offset:offset+list.length}
    if(!offset)feed.innerHTML=''
    $('.more-alerts',feed)?.remove()
    feed.insertAdjacentHTML('beforeend',list.filter(a=>!$('[data-alert="'+a.id+'"]',feed)).map(row).join(''))
    if(!offset&&!list.length)feed.innerHTML=`<div class="dm-empty">${icon('alerts',32)}<h2>Пока нет уведомлений</h2><p>Здесь появятся лайки, подписки, упоминания, репосты и ответы.</p></div>`
    if(list.length===30)feed.insertAdjacentHTML('beforeend','<button class="subtle more-alerts" data-act="moreAlerts">Показать ещё</button>')
    const ids=list.filter(a=>!a.is_read).map(a=>a.id)
    if(ids.length&&!document.hidden)await db.readAlerts(ids)
    await count()
  }
  function changed(event){
    if(!me)return
    if(event==='UPDATE'){clearTimeout(countTimer);countTimer=setTimeout(()=>count().catch(fail),200);return}
    clearTimeout(refreshTimer)
    refreshTimer=setTimeout(()=>{(route().mode==='alerts'&&!document.hidden?alerts():count()).catch(fail)},220)
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)changed('SYNC')})
  count().catch(fail)

  function clear(){
    clearTimeout(lookupTimer)
    active?.box.remove();active=null
  }
  function suggest(input){
    clear()
    if(!me||input.selectionStart!==input.selectionEnd)return
    const end=input.selectionStart,match=input.value.slice(0,end).match(/(?<![\p{L}\d_])@([a-z0-9_]{0,40})$/iu)
    if(!match)return
    const box=document.createElement('div')
    box.className='mention-list'
    const state=active={box,input,end,start:end-match[0].length,index:0}
    lookupTimer=setTimeout(async()=>{
      try{
        const results=await db.mentions(match[1].toLowerCase())
        if(active!==state||!input.isConnected||input.selectionStart!==end||!results.length)return
        box.innerHTML=results.slice(0,5).map(a=>`<button type="button" data-act="pickMention" data-val="${escape(a.handle)}">${ava(a,30)}${info(a,null,false)}</button>`).join('')
        const f=input.form
        if(f.matches('.composer'))$('.write',f).after(box)
        else f.after(box)
        box.firstChild.classList.add('current')
        box.onmousedown=e=>e.preventDefault()
      }catch{if(active===state)clear()}
    },140)
  }
  function pick(handle){
    if(!active)return
    const {input,start,end}=active
    clear()
    input.setRangeText('@'+handle+' ',start,end,'end')
    input.focus();input.dispatchEvent(new Event('input',{bubbles:true}))
  }
  document.addEventListener('keydown',e=>{
    if(!active||active.input!==e.target||!active.box.children.length||e.isComposing)return
    if(!['ArrowUp','ArrowDown','Enter','Escape'].includes(e.key)||e.ctrlKey||e.shiftKey)return
    e.preventDefault();e.stopPropagation()
    if(e.key==='Escape'){clear();return}
    const nodes=active.box.children
    if(e.key==='Enter'){pick(nodes[active.index].dataset.val);return}
    nodes[active.index].classList.remove('current')
    active.index=(active.index+(e.key==='ArrowDown'?1:-1)+nodes.length)%nodes.length
    nodes[active.index].classList.add('current')
    nodes[active.index].scrollIntoView({block:'nearest'})
  },true)
  document.addEventListener('pointerdown',e=>{if(active&&!active.box.contains(e.target))clear()},true)

  function controls(a){
    if(!me?.is_owner&&!me?.staff)return ''
    const badge=me.is_owner?'owner':'sword'
    if(me.id===a.id)return `<div class="owner-tools">${icon(badge,19)}<span>${me.is_owner?'Владелец W':'Модератор'}</span>
      <button class="block-list" data-act="review">Панель модератора</button>
      ${me.admin?'<button class="block-list" data-act="blocks">Блокировки</button>':''}
      <button class="mode-switch" role="switch" aria-label="Режим модерации" title="Режим модерации" aria-checked="${!!me.admin}" data-act="mode"></button></div>`
    if(!me.admin||a.is_owner||a.is_moderator&&!me.is_owner)return ''
    return `<div class="owner-tools">${icon(badge,18)}<span>Модерация</span>
      <button data-act="discipline" data-val="${a.id}" class="block-person">Выбрать действие</button></div>`
  }
  async function mode(el){
    el.disabled=true
    try{
      await db.setMode(!me.admin)
      await go({mode:'profile',handle:me.handle},'replaceState')
      toast(me.admin?'Режим модерации включён':'Режим модерации выключен')
    }finally{el.disabled=false}
  }
  return {badge,alerts,changed,clear,suggest,pick,controls,mode}
}
