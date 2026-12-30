'use strict'
window.WFollows=function({db,me,plus,dialog,modal,ava,author,info,rich,escape,toast,fail,safeURL,community,refreshTimeline}){
  const root=document.querySelector('#profile')
  const labels={following:'Подписки',followers:'Подписчики'}
  const pending=new Set()
  let person=null,listing=null,serial=0,refreshTimer,feedTimer
  function leave(){
    person=null;listing=null;serial++
    clearTimeout(refreshTimer);clearTimeout(feedTimer)
  }
  function followButton(a){
    if(me?.id===a.id)return ''
    const label=a.followed?'Отписаться':a.private_account?(plus.requested(a.id)?'Отменить заявку':'Отправить заявку'):'Подписаться'
    const title=label+' · @'+escape(a.handle)
    return `<button type="button" class="follow-button ${a.followed?'is-followed':'primary'}" data-act="follow" data-private="${!!a.private_account}" data-val="${escape(a.id)}" aria-pressed="${!!a.followed}" aria-label="${title}" title="${title}">
      ${a.followed?`<span class="subscribed">${icon('check',15)} Вы подписаны</span><span class="unfollow">Отписаться</span>`:label}
    </button>`
  }
  function showProfile(a){
    person=a
    if(!a){root.innerHTML='<div class="panel empty">Профиль не найден</div>';return}
    const mine=me?.id===a.id
    const contact=a.accept_messages===false?'':`<button class="profile-button contact-author" data-act="contact" data-val="${escape(a.id)}" title="Написать" aria-label="Написать">${icon('messages',17)}<span>Написать</span></button>`
    const control=mine?'<button class="profile-button" data-act="settings">Редактировать профиль</button>':contact+followButton(a)
    const stat=(kind,n)=>{
      const words=kind==='following'?['подписка','подписки','подписок']:['подписчик','подписчика','подписчиков']
      const form=n%100>=11&&n%100<=14?2:n%10===1?0:[2,3,4].includes(n%10)?1:2
      return `<button data-act="connections" data-val="${kind}" aria-label="${labels[kind]} · ${Number(n)}"><strong>${Number(n).toLocaleString('ru-RU')}</strong> ${words[form]}</button>`
    }
    root.innerHTML=`<section class="panel profile-card">
      <div class="cover">${safeURL(a.cover_url)?`<img src="${escape(safeURL(a.cover_url))}" alt="Обложка профиля" referrerpolicy="no-referrer">`:''}</div>
      <div class="profile-actions">${ava(a,78,true)}<div class="profile-controls">${control}</div></div>
      <div class="profile-identity">${info(a)}</div>
      ${!mine&&a.accept_messages===false?'<span class="dm-closed">Личные сообщения закрыты</span>':!mine&&me&&!(a.followed&&a.follows_me)?'<span class="dm-closed">Написать можно после взаимной подписки</span>':''}
      <div class="text">${rich(a.bio)}</div>
      <div class="social-counts">${stat('following',a.following_count)}${stat('followers',a.follower_count)}</div>
      ${community.controls(a)}
    </section>`
    plus.profile(a,root)
    if(a.follows_me)root.querySelector('.meta').insertAdjacentHTML('beforeend','<span class="follows-me">Читает вас</span>')
  }
  function personRow(a){
    return `<div class="social-row">${author(a,null,42,false)}${followButton(a)}</div>`
  }
  async function suggest(node){
    const peers=await db.suggestions()
    if(node?.isConnected&&peers.length)node.innerHTML='<h2>Кого читать</h2>'+peers.map(personRow).join('')
  }
  function list(kind){
    if(!person||!Object.hasOwn(labels,kind))return
    const tabs=Object.entries(labels).map(([key,title])=>`<button data-act="connections" data-val="${key}" aria-pressed="${key===kind}">${title}</button>`).join('')
    modal('@'+escape(person.handle),`<div class="tabs">${tabs}</div><div class="social-list"></div><div class="social-status" role="status"></div>`,'social-modal')
    listing={kind,owner:person.id,items:[],box:dialog.querySelector('.social-list'),status:dialog.querySelector('.social-status')}
    return more()
  }
  function visible(l){
    return l&&listing===l&&dialog.open&&l.box.isConnected
  }
  function renderList(l,hasMore){
    if(!visible(l))return
    const empty=l.kind==='following'?'Пока нет подписок':'Пока нет подписчиков'
    l.box.innerHTML=l.items.map(personRow).join('')||`<div class="empty">${icon('users',28)}<p>${empty}</p></div>`
    l.status.innerHTML=hasMore?'<button class="subtle" data-act="moreConnections">Показать ещё</button>':''
  }
  async function more(){
    const l=listing
    if(!visible(l)||l.busy)return
    l.busy=true
    l.status.innerHTML='<div class="loader"></div>'
    try{
      const data=await db.connections(l.owner,l.kind,l.items.length)
      if(!visible(l))return
      l.items=l.items.concat(data.filter(a=>!l.items.some(p=>p.id===a.id)))
      renderList(l,data.length===25)
    }catch{
      l.status.innerHTML='<button class="subtle" data-act="moreConnections">Не удалось загрузить. Повторить</button>'
    }finally{l.busy=false}
  }
  async function refresh(){
    if(!person)return
    const token=++serial
    const a=await db.social(person.id)
    if(token!==serial)return
    showProfile(a)
    const l=listing
    if(!visible(l))return
    const height=l.box.scrollTop
    let rows=[],hasMore
    do{
      const batch=await db.connections(l.owner,l.kind,rows.length)
      if(!visible(l)||token!==serial)return
      rows.push(...batch);hasMore=batch.length===25
    }while(hasMore&&rows.length<l.items.length)
    l.items=rows;renderList(l,hasMore);l.box.scrollTop=height
  }
  async function toggle(button){
    const id=button.dataset.val
    if(!me||id===me.id||pending.has(id))return
    const enable=button.getAttribute('aria-pressed')!=='true'
    pending.add(id)
    button.disabled=true
    try{
      if(enable&&button.dataset.private==='true'){
        const send=!plus.requested(id)
        await plus.request(id,send)
        button.textContent=send?'Отменить заявку':'Отправить заявку'
        toast(send?'Заявка отправлена':'Заявка отменена');await refresh();return
      }
      await db.follow(id,enable)
      if(!dialog.open)toast(enable?'Подписка оформлена':'Вы отписались')
      await Promise.all([refresh(),refreshTimeline()])
    }catch(error){
      if(visible(listing))listing.status.textContent='Не удалось обновить подписку. Попробуйте ещё раз.'
      else fail(error)
    }finally{
      pending.delete(id);button.disabled=false
    }
  }
  function changed(row){
    if(!row)return
    if(row.follower_id===me?.id){
      if(pending.has(row.following_id))return
      clearTimeout(feedTimer)
      feedTimer=setTimeout(()=>Promise.resolve(refreshTimeline()).catch(fail),150)
    }
    if(person&&([row.follower_id,row.following_id].includes(person.id)||row.follower_id===me?.id)){
      clearTimeout(refreshTimer)
      refreshTimer=setTimeout(()=>refresh().catch(fail),160)
    }
  }
  return {leave,showProfile,suggest,list,more,toggle,changed}
}
