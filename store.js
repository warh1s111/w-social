'use strict';
window.createCloud = async function (notify) {
  const {url,anonKey}=window.W_CONFIG
  // Return to the project's exact subdirectory, including its trailing slash.
  const redirectTo=new URL('./',window.location.href).href
  const pageFetch=(input,init={})=>{
    const path=new URL(typeof input==='string'?input:input.url||input).pathname
    if(!path.startsWith('/rest/v1/'))return fetch(input,init)
    const timeout=AbortSignal.timeout?.(25000)
    const signal=init.signal&&timeout&&AbortSignal.any?AbortSignal.any([init.signal,timeout]):init.signal||timeout
    return fetch(input,{...init,signal})
  }
  const db=window.supabase.createClient(url,anonKey,{global:{fetch:pageFetch}})
  const media=db.storage.from('media')
  const result=async request=>{
    const {data,error}=await request
    if(error) throw error
    return data
  }
  const session=(await result(db.auth.getSession())).session
  const uid=session?.user.id
  const profile=async handle=>result(db.from('w_social').select('*').eq('handle',handle).maybeSingle())
  const me=uid?await result(db.from('profiles').select('*').eq('id',uid).single()):null
  const chat=db.storage.from('w-chat')
  const blocked=async()=>await result(db.from('w_blocks').select('user_id,reason').eq('user_id',uid).maybeSingle())
  const wall=db.storage.from('w-wall')
  const restricted=uid&&!me.is_owner&&await blocked()
  if(uid){
    const role=await result(db.from('w_admin_mode').select('enabled').eq('user_id',uid).maybeSingle())
    me.staff=!!role
    me.admin=!!role?.enabled
  }
  if(uid&&!me.is_owner&&!restricted){
    const recheck=()=>{if(!document.hidden)blocked().then(b=>{if(b)location.reload()}).catch(()=>{})}
    document.addEventListener('visibilitychange',recheck)
    setInterval(recheck,60000)
  }
  db.auth.onAuthStateChange((event,updated)=>{
    if (event!=='INITIAL_SESSION' && updated?.user.id!==uid) location.reload()
  })
  const logout=()=>result(db.auth.signOut({scope:'local'}))
  if(restricted)return {me,restricted,logout}
  const stream=db.channel('w-public')
  for(const name of ['w_signals','w_pin']){
    stream.on('postgres_changes',{event:'*',schema:'public',table:name},
      msg=>notify({table:name,event:msg.eventType,row:msg.new}))
  }
  for(const table of ['posts','likes','comments','follows']) {
    stream.on('postgres_changes',{event:'*',schema:'public',table},msg=>{
      const row=msg.eventType==='DELETE'?msg.old:msg.new
      if(table==='posts' && msg.eventType==='INSERT' && row.user_id===uid) return
      notify({table,event:msg.eventType,row})
    })
  }
  let connected=false,mailConnected=!uid
  stream.subscribe(state=>{connected=state==='SUBSCRIBED'})
  if(uid){
    const inbox=db.channel('w-messages-'+uid)
    for(const field of ['recipient_id','sender_id']){
      for(const event of ['INSERT','UPDATE']){
        inbox.on('postgres_changes',{event,schema:'public',table:'direct_messages',filter:field+'=eq.'+uid},
          ({new:row})=>notify({table:'direct_messages',event,row}))
      }
    }
    for(const event of ['INSERT','UPDATE']){
      inbox.on('postgres_changes',{event,schema:'public',table:'w_alerts',filter:'recipient=eq.'+uid},
        ({new:row})=>notify({table:'w_alerts',event,row}))
    }
    for(const [table,key] of [['w_typing','recipient_id'],['w_dm_removed','user_id']]){
      inbox.on('postgres_changes',{event:'*',schema:'public',table,filter:key+'=eq.'+uid},
        msg=>notify({table,event:msg.eventType,row:msg.new}))
    }
    inbox.subscribe(status=>{
      mailConnected=status==='SUBSCRIBED'
      if(status==='SUBSCRIBED'){notify({table:'direct_messages',event:'SYNC'});notify({table:'w_alerts',event:'SYNC'})}
    })
  }
  // A missed WebSocket should not make new posts and messages invisible.
  let running=false
  async function check(force=false){
    if(document.hidden||running)return
    running=true
    try{
      if(uid&&(force||!mailConnected)){
        notify({table:'direct_messages',event:'SYNC'})
        notify({table:'w_alerts',event:'SYNC'})
      }
      if(force||!connected)await notify({table:'check-feed'})
    }finally{running=false}
  }
  setInterval(()=>check().catch(()=>{}),15000)
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)check(true).catch(()=>{})})
  window.addEventListener('online',()=>check(true).catch(()=>{}))
  const filePath=post=>{
    if(!post.media_url)return
    const owner=post.user_id||uid
    const prefix=media.getPublicUrl(owner+'/').data.publicUrl
    const name=post.media_url.slice(prefix.length)
    if(post.media_url.startsWith(prefix) && /^[a-f0-9-]+\.(jpg|png|gif|webp|mp4|webm)$/.test(name))return owner+'/'+name
  }
  return {
    me,profile,
    async accountState(){return result(db.from('w_account_state').select('*').eq('user_id',uid).maybeSingle())},
    welcomeDone:()=>result(db.from('w_account_state').update({recommend:false}).eq('user_id',uid)),
    decision:(target,kind,reason,seconds=null)=>result(db.from('w_decisions').insert({target,kind,reason,seconds})),
    sanction:target=>result(db.from('w_blocks').select('user_id,reason').eq('user_id',target).maybeSingle()),
    async directory(kind,term='',start=0){
      const fields='id,handle,username,avatar_url,is_verified,is_owner,is_moderator,member_no,provider'
      let query
      if(kind==='requests')query=db.from('w_requests').select('person:profiles!w_requests_applicant_fkey!inner('+fields+')').eq('target',uid).order('created_at',{ascending:false}).order('applicant')
      else if(kind==='ignored')query=db.from('w_ignore').select('person:profiles!w_ignore_peer_fkey!inner('+fields+')').eq('actor',uid).order('peer')
      else if(kind==='verified')query=db.from('w_verified').select('*').order('is_owner',{ascending:false}).order('member_no')
      else query=db.from('profiles').select(fields).order('member_no')
      const nested=kind==='requests'||kind==='ignored'
      const q=term.trim().replace(/^@/,'').toLowerCase()
      if(q){
        if(!/^[a-z0-9_]+$/.test(q))return []
        query=query.like(nested?'person.handle':'handle',q.replaceAll('_','\\_')+'%')
      }
      const rows=await result(query.range(start,start+23))
      if(kind==='verified'&&uid&&rows.length){
        const sent=await result(db.from('w_requests').select('target').eq('applicant',uid).in('target',rows.map(p=>p.id)))
        const pending=new Set(sent.map(r=>r.target))
        rows.forEach(p=>p.pending=pending.has(p.id))
      }
      return nested?rows.map(r=>r.person):rows
    },
    async requestCount(){
      const {count,error}=await db.from('w_requests').select('applicant',{head:true,count:'exact'}).eq('target',uid)
      if(error)throw error
      return count
    },
    async relationships(id){
      const [ignored,requested]=await Promise.all([
        result(db.from('w_ignore').select('peer').match({actor:uid,peer:id}).maybeSingle()),
        result(db.from('w_requests').select('target').match({applicant:uid,target:id}).maybeSingle())
      ])
      return {ignored:!!ignored,requested:!!requested}
    },
    async countPeople(){
      const {count,error}=await db.from('profiles').select('id',{head:true,count:'exact'}).neq('id',uid)
      if(error)throw error
      return count
    },
    names:ids=>ids.length?result(db.from('profiles').select('id,handle').in('id',ids)):Promise.resolve([]),
    signed:path=>result(wall.createSignedUrl(path,600)).then(v=>v.signedUrl),
    peoplePlus:(offset=0)=>result(db.from('profiles').select('id,handle,username,avatar_url,is_verified,is_owner,member_no,provider').order('member_no').range(offset,offset+499)),
    async visit(visitor){await db.from('w_visits').insert({visitor})},
    stats:()=>result(db.from('w_visit_totals').select('*').order('day',{ascending:false})),
    totals:(person,month_offset)=>result(db.rpc('w_totals',{person,month_offset})),
    activity:()=>result(db.from('w_audit').select('*').order('id',{ascending:false}).limit(150)),
    words:()=>result(db.from('w_words').select('*').order('word')),
    word:(word,on)=>result(on?db.from('w_words').insert({word}):db.from('w_words').delete().eq('word',word)),
    staff:()=>result(db.from('w_admin_mode').select('user_id')),
    assign:(table,user_id,on)=>result((on?db.from(table).insert({user_id}):db.from(table).delete().eq('user_id',user_id)).select('user_id').single()),
    broadcast:async(notice,ids)=>result(db.from('w_alerts').insert(ids.map(recipient=>({actor:uid,recipient,notice,kind:'system'})))),
    live:()=>result(db.from('w_live').select('user_id,login,started_at,category,person:profiles!inner(id,handle,username,avatar_url,is_verified,is_owner,is_moderator,member_no,provider)')
      .order('started_at',{ascending:false,nullsFirst:false}).order('user_id')),
    syncLive:()=>result(db.functions.invoke('w-twitch-live',{body:{}})),
    extras:id=>result(db.from('w_extras').select('*').eq('user_id',id).maybeSingle()),
    async updateExtras(values){
      const extras=db.from('w_profile_extras')
      const row=await result(extras.select('user_id').eq('user_id',uid).maybeSingle())
      const op=row?extras.update(values).eq('user_id',uid):extras.insert({user_id:uid,...values})
      return result(op.select('user_id').single())
    },
    ignore:(peer,on)=>result(on?db.from('w_ignore').insert({peer}):db.from('w_ignore').delete().eq('peer',peer)),
    ignored:()=>result(db.from('w_ignore').select('peer,person:profiles!w_ignore_peer_fkey(id,handle,username,avatar_url)')),
    requests:()=>result(db.from('w_requests').select('applicant,person:profiles!w_requests_applicant_fkey(id,handle,username,avatar_url)').eq('target',uid)),
    requested:()=>result(db.from('w_requests').select('target').eq('applicant',uid)),
    request:(target,on)=>result(on?db.from('w_requests').insert({target}):db.from('w_requests').delete().match({target,applicant:uid})),
    accept:(applicant,on)=>result(on?db.from('follows').insert({follower_id:applicant,following_id:uid}):db.from('w_requests').delete().match({applicant,target:uid})),
    lastSeen:user_id=>result(db.from('w_presence').select('touched_at').eq('user_id',user_id).maybeSingle()),
    chatPin:peer=>result(db.from('w_chat_pins').select('peer').eq('peer',peer).maybeSingle()),
    setChatPin:(peer,on)=>result(on?db.from('w_chat_pins').insert({peer}):db.from('w_chat_pins').delete().eq('peer',peer)),
    editPost:(id,content)=>result(db.from('posts').update({content}).eq('id',id).eq('user_id',uid).select('id').single()),
    updateDM:(id,patch)=>result(db.from('direct_messages').update(patch).eq('id',id).select().single()),
    getDM:id=>result(db.from('direct_messages').select('*').eq('id',id).maybeSingle()),
    online:ids=>ids.length?result(db.from('w_presence').select('user_id,touched_at').in('user_id',ids).gt('touched_at',new Date(Date.now()-75000).toISOString())):Promise.resolve([]),
    heartbeat:()=>result(db.from('w_presence').upsert({user_id:uid})),
    typing:(recipient_id,typing)=>result(db.from('w_typing').upsert({sender_id:uid,recipient_id,typing})),
    peerTyping:sender_id=>result(db.from('w_typing').select('sender_id,recipient_id,typing,touched_at').match({sender_id,recipient_id:uid,typing:true}).maybeSingle()),
    removed:ids=>result(db.from('w_dm_removed').select('message_id').eq('user_id',uid).in('message_id',ids)),
    async removeMessage(msg,everyone){
      if(!everyone)return result(db.from('w_dm_removed').insert({message_id:msg.id}))
      await result(db.from('direct_messages').delete().match({id:msg.id,sender_id:uid}).select('id').single())
      if(msg.attachment)await chat.remove([msg.attachment])
    },
    friends:q=>{
      const term=q.replace(/[^\p{L}\d_ -]/gu,'').trim().slice(0,80)
      const contacts=db.from('w_social').select('*').match({followed:true,follows_me:true,accept_messages:true})
      if(term)contacts.or('handle.ilike.*'+term+'*,username.ilike.*'+term+'*')
      return result(contacts.order('handle').limit(50))
    },
    myMute:()=>result(db.from('w_mutes').select('until_at,reason').eq('user_id',uid).maybeSingle()),
    async pinned(){
      const pin=await result(db.from('w_pin').select('post_id').maybeSingle())
      return pin?.post_id?result(db.from('w_feed').select('*').eq('id',pin.post_id).maybeSingle()):null
    },
    setPin:post_id=>result(db.from('w_pin').upsert({slot:1,post_id})),
    vote:(post_id,choice)=>result(db.from('w_votes').insert({post_id,choice})),
    report:(kind,subject,reason,explanation)=>result(db.from('w_reports').insert({kind,subject,reason,explanation})),
    review:(offset=0)=>result(db.from('w_review').select('*').order('changed_at',{ascending:false}).order('subject').range(offset,offset+24)),
    restore:(kind,subject)=>result(db.from('w_cases').update({state:'approved'}).match({kind,subject}).select('subject').single()),
    mutes:(offset=0)=>result(db.from('w_mutes').select('user_id,until_at,reason,person:profiles(handle)').gt('until_at',new Date().toISOString()).order('until_at',{ascending:false}).order('user_id').range(offset,offset+24)),
    lift:user_id=>result(db.from('w_mutes').delete().eq('user_id',user_id)),
    async setMode(enabled){
      const mode=await result(db.from('w_admin_mode').update({enabled}).eq('user_id',uid).select('enabled').single())
      me.admin=mode.enabled
    },
    blocks:(offset=0)=>result(db.from('w_blocks').select('user_id,reason,created_at,person:profiles(*)').order('created_at',{ascending:false}).order('user_id').range(offset,offset+24)),
    unblock:user_id=>result(db.from('w_blocks').delete().eq('user_id',user_id).select('user_id').single()),
    alerts:offset=>result(db.from('w_alerts').select('*,person:profiles!w_alerts_actor_fkey(*),post:posts(content),reply:comments(content)').neq('kind','request').order('created_at',{ascending:false}).order('id',{ascending:false}).range(offset,offset+29)),
    async alertCount(){
      const {count,error}=await db.from('w_alerts').select('id',{count:'exact',head:true}).eq('is_read',false).neq('kind','request')
      if(error)throw error
      return count
    },
    readAlerts:ids=>result(db.from('w_alerts').update({is_read:true}).eq('recipient',uid).in('id',ids)),
    mentions:async q=>result(db.rpc('w_contacts',{q})),
    social:id=>result(db.from('w_social').select('*').eq('id',id).maybeSingle()),
    suggestions:()=>result(db.from('w_social').select('*').eq('followed',false).neq('id',uid).order('created_at',{ascending:false}).limit(5)),
    connections:(profile_id,list_kind,start_at)=>result(db.rpc('w_connections',{profile_id,list_kind,start_at})),
    async follow(following_id,active){
      const pair={follower_id:uid,following_id}
      if(!active)return result(db.from('follows').delete().match(pair))
      const {error}=await db.from('follows').insert(pair)
      if(error&&error.code!=='23505')throw error
    },
    isFollowing:async following_id=>!!await result(db.from('follows').select('following_id').match({follower_id:uid,following_id}).maybeSingle()),
    nameStatus:()=>result(db.from('w_my_names').select('*').single()),
    async saveProfile(changes,avatar,cover,avatarStill){
      const patch={...changes},fresh=[],obsolete=[]
      let saved
      try{
        for(const [key,folder,blob] of [['avatar_url','avatars',avatar],['cover_url','covers',cover]]){
          if(blob===undefined)continue
          const prefix=uid+'/'+folder+'/',base=media.getPublicUrl(prefix).data.publicUrl
          const previous=me[key]?.startsWith(base)?me[key].slice(base.length):null
          if(previous&&/^[a-f0-9-]+\.(webp|gif)$/.test(previous))obsolete.push(prefix+previous)
          if(key==='avatar_url'&&/^[a-f0-9-]{36}-gif\.webp$/.test(previous)){
            obsolete.push(prefix+previous,prefix+previous.replace('-gif.webp','.gif'))
          }
          patch[key]=null
          if(blob){
            const stem=prefix+crypto.randomUUID()
            let path=stem+(blob.type==='image/gif'?'.gif':'.webp')
            await result(media.upload(path,blob,{contentType:blob.type,upsert:false}))
            fresh.push(path)
            if(key==='avatar_url'&&blob.type==='image/gif'&&avatarStill){
              path=stem+'-gif.webp'
              await result(media.upload(path,avatarStill,{contentType:'image/webp',upsert:false}))
              fresh.push(path)
            }
            patch[key]=media.getPublicUrl(path).data.publicUrl
          }
        }
        saved=await result(db.from('profiles').update(patch).eq('id',uid).select().single())
      }catch(err){
        if(fresh.length&&(err.code||err.statusCode))await media.remove(fresh)
        throw err
      }
      Object.assign(me,saved)
      if(obsolete.length&&(await media.remove(obsolete)).error)return 'Профиль обновлён. Не удалось убрать прежнее фото из хранилища.'
    },
    contact:id=>result(db.from('profiles').select('*').eq('id',id).maybeSingle()),
    contacts:q=>result(db.rpc('w_contacts',{q})),
    conversations:offset=>result(db.from('w_inbox').select('*').order('pinned',{ascending:false}).order('created_at',{ascending:false}).order('other_id').range(offset,offset+39)),
    async unread(){
      const {count,error}=await db.from('direct_messages').select('id',{count:'exact',head:true}).eq('recipient_id',uid).eq('is_read',false)
      if(error)throw error
      return count
    },
    thread:(peer_id,before)=>result(db.rpc('w_thread',{peer_id,before_date:before?.created_at??null,before_id:before?.id??null})),
    attachment:path=>result(chat.download(path)),
    async sendMessage(recipient_id,body,file,shared_post=null,reply_to=null){
      let attachment=null,kind=null
      if(file){
        const type=file.type.split(';')[0]
        const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','audio/webm':'webm','audio/ogg':'ogg','audio/mp4':'mp4'}[type]
        if(!ext)throw Error('file')
        kind=type.startsWith('image/')?'image':'voice'
        attachment=uid+'/'+recipient_id+'/'+crypto.randomUUID()+'.'+ext
        await result(chat.upload(attachment,file.slice(0,file.size,type),{contentType:type,upsert:false}))
      }
      try{
        return await result(db.from('direct_messages').insert({sender_id:uid,recipient_id,body,attachment,kind,shared_post,reply_to}).select().single())
      }catch(err){
        if(attachment&&err.code)await chat.remove([attachment])
        throw err
      }
    },
    markRead:(sender_id,ids)=>result(db.from('direct_messages').update({is_read:true}).match({sender_id,recipient_id:uid,is_read:false}).in('id',ids)),
    sendLink:email=>result(db.auth.signInWithOtp({
      email,options:{emailRedirectTo:redirectTo}
    })),
    async login(provider) {
      if(!['google','twitch'].includes(provider)) return
      await result(db.auth.signInWithOAuth({provider,options:{redirectTo}}))
    },
    async logout(){
      if(uid)await db.from('w_presence').upsert({user_id:uid})
      return logout()
    },
    feed: (route,last)=>route.popular?result(db.rpc('w_popular',{skip_count:last?.offset||0})):route.following
      ?result(db.rpc('w_following_feed',{p_before:last?.created_at??null,p_cursor:last?.id??null}))
      :result(db.rpc('read_feed',{
      p_mode:route.mode,p_handle:route.handle||'',p_search:route.q||'',p_video:route.video||false,
      p_post:route.post||null,p_before:last?.created_at??null,p_cursor:last?.id??null,p_pin:last?.is_pinned??false
    })),
    tags:()=>result(db.rpc('trending_tags')),
    people:()=>result(db.from('profiles').select('id,username,handle,avatar_url,provider,is_verified,is_owner,is_moderator,member_no').order('created_at',{ascending:false}).limit(15)),
    views:id=>result(db.rpc('increment_views',{post_id:id})),
    card:id=>result(db.from('w_feed').select('*').eq('id',id).maybeSingle()),
    async create(content,file,repost_of=null,poll_options=null,other=[]) {
      const paths=[]
      try{
        for(const blob of [file,...other].filter(Boolean)){
          const path=uid+'/'+crypto.randomUUID()+'.'+blob.type.split('/')[1].replace('jpeg','jpg')
          await result(wall.upload(path,blob,{contentType:blob.type}))
          paths.push(path)
        }
        const media_type=file?(file.type.startsWith('video/')?'video':'image'):null
        const media_url=paths.length?'wall/'+paths[0]:null,gallery=paths.slice(1).map(s=>'wall/'+s)
        return await result(db.from('posts').insert({user_id:uid,content,repost_of,media_url,media_type,poll_options,gallery}).select().single())
      }catch(err){
        if(paths.length&&(err.code||err.statusCode))await wall.remove(paths)
        throw err
      }
    },
    async remove(post) {
      await result(db.from('posts').delete().eq('id',post.id).select('id').single())
      if(post.media_url?.startsWith('wall/')){
        if(post.user_id===uid)await wall.remove([post.media_url,...(post.gallery||[])].map(p=>p.slice(5)))
        return
      }
      const path=filePath(post)
      if(path) {
        const {error}=await media.remove([path])
        if(error) return 'Пост удалён. Не удалось удалить файл из Storage.'
      }
    },
    pin:(id,value)=>result(db.from('posts').update({is_pinned:value}).eq('id',id).eq('user_id',uid).select('id').single()),
    react:(table,post_id,active)=>{
      const pair={post_id,user_id:uid}
      return result(active?db.from(table).insert(pair):db.from(table).delete().match(pair))
    },
    comments:async(id,offset=0,focus=null)=>{
      const rows=await result(db.rpc('w_discussion',{target_post:id,start_at:offset,focus_id:focus}))
      return rows.map(({item,in_page})=>({...item,in_page}))
    },
    reply:(post_id,content,parent_id=null)=>result(db.from('comments').insert({user_id:uid,post_id,content,parent_id}).select('id').single()),
    removeReply:id=>result(db.from('comments').delete().eq('id',id).select('id').single())
  }
}
