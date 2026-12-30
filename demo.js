'use strict';
// Local sample data stays in this browser. Live mode never calls this adapter.
window.createDemo = async function(notify) {
  const people=[
    ['Макс Ветров','maxwave','twitch','Снимаю город, слушаю электронику и собираю плейлисты.'],
    ['Кирилл Волков','kirillv','google','Ночная фотография, улицы и японские машины. Сейчас в Токио.'],
    ['Лера Неон','neonlera','twitch','Стримы, 3D и немного закулисья.'],
    ['Артём Белов','artbelov','google','Дизайнер интерфейсов. Люблю простые вещи.'],
    ['Алиса Рэй','alice_ray','twitch','Иллюстрация и кино.'],
    ['Kaito','kaito','twitch','Рисую персонажей и окружение.'],
    ['Денис Ким','deniskim','google','Кофе, скейт, фото.'],
    ['Пиксель','pixelcat','google','Мурчу на частоте 50 Гц.'],
    ['Соня Ли','sonya_li','google','Путешествую налегке.']
  ].map(([username,handle,provider,bio],i)=>({id:'local-'+i,username,handle,provider,bio,is_verified:[1,2,5].includes(i),portrait:i}))
  const accountKey='w-demo-profile-v1',dialogKey='w-demo-messages-v1'
  Object.assign(people[0],{accept_messages:true},JSON.parse(localStorage.getItem(accountKey)||'{}'))
  const me=localStorage.getItem('w-guest')?null:people[0]
  const key='w-sample-v4'
  const stamp=mins=>new Date(Date.now()-mins*60000).toISOString()
  const uuid=i=>'11111111-1234-4321-8888-'+String(i).padStart(12,'0')
  function seed(){
    const posts=[
      [1,'Ночной Токио после дождя. Лучший свет для съёмки. 🔥\n#Фотография #JDM #Tokyo',2,'tokyo.jpg','image',248,32,3841],
      [2,'Собрала новую заставку для стрима. Как вам такой вайб? 💜\n#Стримы #Дизайн',14,'wave.mp4','video',127,18,1620],
      [3,'Сколько вариантов обычно делаете до финала? Нашёл у себя файл «финал_точно_17». Кажется, это рекорд. #Дизайн',38],
      [4,'Как поймать туман у реки? Встать в пять, взять термос и уговорить @kirillv пойти с тобой. #Фотография',78],
      [5,'Любимая часть рисования — момент, когда одной тенью вдруг появляется объём. #Дизайн #Арт',136],
      [6,'Вечером крутим пластинки в мастерской. Начну с японского джаза. #Музыка',203],
      [0,'Две недели учусь снимать на плёнку. Сегодня забрал первый ролик. Из 36 кадров нравятся три, и это уже победа. #Фотография',316],
      [8,'Последний поезд ушёл, зато сколько всего увидели по дороге домой. #Tokyo #Фотография',740],
      [2,'Завтра в 19:00 рисуем неоновые вывески с @kaito в прямом эфире. #Стримы #Дизайн',800],
      [4,'Оставила в макете только два цвета. Наконец можно спокойно прочитать заголовок. #Дизайн',910],
      [1,'Утром у порта встретили целую колонну старых купе. #JDM #Фотография',1030],
      [5,'Провёл полдня за подбором шрифта, а потом нарисовал буквы сам. #Дизайн',1520],
      [7,'Клавиатура занята. Все созвоны перенесены на время после ужина. 🐾 #Стримы',1600],
      [3,'Сложнее всего в логотипе оказалась точка. #Дизайн #Арт',2100],
      [8,'В дождь здешние переходы похожи на декорации к детективу. #Tokyo #Фотография',2470],
      [2,'Кто знает хороший компактный микрофон для записи с улицы? #Стримы #Музыка',3000],
      [0,'Сохраню здесь цвет ночного асфальта из проекта @artbelov — почти чистый чёрный. #Дизайн',3080],
      [1,'С утра пораньше на парковке пусто. Только я и старый синий купе. #JDM',3234],
      [6,'Напечатал первую маленькую фотокнигу. Бумага оказалась важнее обложки. #Фотография #Дизайн',3701],
      [5,'Взял с собой на пленэр только красный маркер. #Арт',4300],
      [3,'Фотографы, какие объективы берёте в поездку на выходные? #Фотография',4900],
      [6,'Новый сет записали за один дубль. #Стримы #Музыка',5200],
      [4,'В закатный час окна напротив превращаются в палитру. #Фотография #Арт',5252],
      [0,'В пятницу иду на встречу владельцев старых японских авто. Кто со мной? #JDM',5320],
      [2,'Покажу, как делаю переходы между сценами, если интересно. #Стримы #Дизайн',6510],
      [8,'У меня теперь традиция встречать рассвет в каждом новом городе. #Фотография',6770],
      [6,'Выбрался с камерой на местный автодром. Шум до сих пор в ушах. #JDM #Фотография',6800],
      [4,'Мой любимый инструмент для набросков интерфейса — толстый чёрный фломастер. #Дизайн',7000],
      [7,'Рецепт удачного эфира прост. Кот в кадре. #Стримы',7910],
      [5,'Получился целый альбом набросков за поездку. #Дизайн #Tokyo',8400],
      [1,'Всегда проверяйте карту памяти до выхода из дома. #Фотография #JDM',8500],
      [3,'Почти доделал набор пиктограмм, осталось всего сто штук. #Дизайн',9610],
      [8,'Начинаю с чистого листа. Привет, W! #Фотография',9690]
    ].map(([i,content,mins,media_url,media_type,likes,reposts,views],j)=>({
      id:uuid(j+1),user_id:people[i].id,content,media_url,media_type,created_at:stamp(mins),
      likes:likes??(13*j)%112,reposts:reposts??j%9,views_count:views??j*55,liked:j===1,saved:j===2
    }))
    const comments=[]
    const samples=[
      ['Как из кино!','Цвет просто огонь 🔥','Это Синдзюку?','Да, успел до последнего поезда.','Сколько ждал, пока улица будет пустая?','Минут сорок. Заодно переждал ливень.','Красный на мокром асфальте — идеально.','Обожаю этот кузов.','Можно на обои?','Конечно!','Ждём ещё кадров с этой серии.','Как раз монтирую небольшой ролик.'],
      ['Оставляй этот вариант!','Оттенки очень красивые.','Ещё бы зациклить.','Уже зациклила :)','Как раз под твою музыку.','Сколько времени занял рендер?','Чуть меньше часа.','Жду эфир!']
    ]
    samples.forEach((list,k)=>list.forEach((content,j)=>comments.push({
      id:uuid(200+k*20+j),post_id:posts[k].id,content,user_id:people[j%2&&j>=3?k+1:3+j%6].id,created_at:stamp((k?12:1.9)*(1-j/list.length))
    })))
    return {posts,comments}
  }
  if(!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(seed()))
  const read=()=>JSON.parse(localStorage.getItem(key))
  const bus=typeof BroadcastChannel==='function'?new BroadcastChannel(key):null
  if(bus) bus.onmessage=e=>notify(e.data)
  function write(data,table,event,row) {
    localStorage.setItem(key,JSON.stringify(data))
    bus?.postMessage({table,event,row})
  }
  const who=id=>people.find(p=>p.id===id)
  const followKey='w-demo-follows-v1'
  if(!localStorage.getItem(followKey)){
    const seed=[[0,1],[0,2],[2,0],[0,4],[1,0],[4,0],[6,0],[8,0],[1,5],[2,1],[2,3],[2,5],[3,1],[4,1],[6,1],[7,2],[8,2],[3,6],[1,2],[1,4],[5,1]]
    localStorage.setItem(followKey,JSON.stringify(seed.map(([from,to])=>[people[from].id,people[to].id])))
  }
  const links=()=>JSON.parse(localStorage.getItem(followKey)||'[]')
  const social=(p,graph=links())=>p&&({...p,
    follower_count:graph.filter(pair=>pair[1]===p.id).length,
    following_count:graph.filter(pair=>pair[0]===p.id).length,
    followed:graph.some(([from,to])=>from===me?.id&&to===p.id),
    follows_me:graph.some(([from,to])=>from===p.id&&to===me?.id)})
  if(!localStorage.getItem(dialogKey)){
    const sample=(n,from,to,body,ago,is_read=true)=>({id:uuid(800+n),sender_id:people[from].id,recipient_id:people[to].id,body,created_at:stamp(ago),is_read})
    localStorage.setItem(dialogKey,JSON.stringify([
      sample(1,1,0,'Привет! Ты на какую камеру снимаешь?',80),
      sample(2,0,1,'Привет! На плёнку, у меня старая механика.',73),
      sample(3,1,0,'Пойдём в субботу снимать город на закате?',9,false),
      sample(4,2,0,'Спасибо за идею с градиентом!',128)
    ]))
  }
  const dm=()=>JSON.parse(localStorage.getItem(dialogKey)||'[]').filter(m=>me&&[m.recipient_id,m.sender_id].includes(me.id))
    .sort((a,b)=>b.created_at.localeCompare(a.created_at)||b.id.localeCompare(a.id))
  function storeDM(rows,event,row){
    localStorage.setItem(dialogKey,JSON.stringify(rows))
    bus?.postMessage({table:'direct_messages',event,row})
  }
  const files=async (op,id,blob)=>new Promise((resolve,reject)=>{
    const req=indexedDB.open('w-files',1)
    req.onupgradeneeded=()=>req.result.createObjectStore('files')
    req.onerror=()=>reject(req.error)
    req.onsuccess=()=>{
      const db=req.result,tx=db.transaction('files',op==='get'?'readonly':'readwrite'),s=tx.objectStore('files')
      const q=op==='put'?s.put(blob,id):s[op](id)
      tx.oncomplete=()=>{db.close();resolve(q.result)}
      tx.onabort=()=>reject(tx.error)
    }
  })
  const activityKey='w-demo-activity-v1'
  if(!localStorage.getItem(activityKey)){
    const sample=[['like',1,7],['follow',4,null],['reply',2,17],['repost',3,7],['mention',5,17]]
    localStorage.setItem(activityKey,JSON.stringify(sample.map(([kind,user,n],i)=>({
      id:uuid(i+900),person:who('local-'+user),kind,post_id:n?uuid(n):null,
      created_at:stamp([2,26,45,95,260][i]),is_read:i>1,post:{content:read().posts.find(p=>p.id===uuid(n))?.content}
    }))))
  }
  const activity=()=>JSON.parse(localStorage.getItem(activityKey))
  function resolve(text){
    if(/я тебя убью|ты мразь|kill yourself/i.test(text))throw Error('w_abuse')
    if(/free nitro|удвою деньги/i.test(text)||(text.match(/https?:\/\//gi)||[]).length>3)throw Error('w_spam')
    const tags=[...text.matchAll(/(?<![\p{L}\d_])@([a-z0-9_]+)/giu)]
    if(tags.length>8)throw Error('w_tags')
    const matches=tags.map(t=>people.find(p=>p.handle===t[1].toLowerCase())).filter(Boolean)
    return Object.fromEntries(matches.map(p=>[p.handle,p.id]))
  }
  const urls=new Map()
  const localMedia=file=>URL.createObjectURL(file)+(file.type==='image/gif'?'#image.gif':'')
  async function expand(d,p,nested=false) {
    if(!p) return null
    if(p.file && !urls.has(p.id)){
      const blob=await files('get',p.id)
      if(blob) urls.set(p.id,localMedia(blob))
    }
    const related=d.posts.filter(r=>r.repost_of===p.id)
    const gallery=[]
    for(const id of p.files||[]){
      if(!urls.has(id)){const item=await files('get',id);if(item)urls.set(id,localMedia(item))}
      if(urls.has(id))gallery.push(urls.get(id))
    }
    return {...p,gallery,author:who(p.user_id),media_url:p.file?urls.get(p.id):window.W_SAMPLE_MEDIA?.[p.media_url]||p.media_url,
      liked:!!me&&!!p.liked,saved:!!me&&!!p.saved,
      replies:d.comments.filter(c=>c.post_id===p.id).length,
      reposts:p.reposts+related.length,
      my_repost:related.find(r=>r.user_id===me?.id&&!r.content&&!r.file)?.id,
      original:!nested&&p.repost_of?await expand(d,d.posts.find(o=>o.id===p.repost_of),true):null}
  }
  people.forEach((p,i)=>{p.member_no=i+1;p.created_at=p.created_at||stamp(1440*(72-i))})
  const prefs=()=>JSON.parse(localStorage.getItem('w-demo-extra')||'{}')
  const savePrefs=p=>localStorage.setItem('w-demo-extra',JSON.stringify({...prefs(),...p}))
  const flag=(k,id,on)=>savePrefs({[k]:[...(prefs()[k]||[]).filter(n=>n!==id),...(on?[id]:[])]})
  return {
    me,
    demo:true,online:async()=>me?[{user_id:me.id}]:[],
    extras:async id=>id===me?.id?prefs().profile:null,
    async updateExtras(values){
      const x={...prefs().profile,...values}
      if(x.status_text!==prefs().profile?.status_text||x.days!==prefs().profile?.days||Date.parse(x.status_until)<=Date.now())x.status_until=new Date(Date.now()+(x.days||1)*86400000).toISOString()
      savePrefs({profile:x})
    },
    requestCount:async()=>0,
    directory:async(type,q='',offset=0)=>people.filter(p=>type==='requests'?false:type==='ignored'?(prefs().ignore||[]).includes(p.id):type==='verified'?p.is_owner||p.is_verified:true)
      .filter(p=>p.handle.startsWith(q.trim().replace(/^@/,'').toLowerCase())).map(p=>social(p)).slice(offset,offset+24),
    signed:async path=>URL.createObjectURL(await files('get',path)),
    requests:async()=>[],requested:async()=>[],
    ignored:async()=>(prefs().ignore||[]).map(peer=>({peer,person:who(peer)})),
    async ignore(id,on){
      flag('ignore',id,on)
      if(on)localStorage.setItem(followKey,JSON.stringify(links().filter(pair=>!(pair.includes(me.id)&&pair.includes(id)))))
    },
    editPost:async(id,content)=>{
      const d=read(),p=d.posts.find(x=>x.id===id&&x.user_id===me.id)
      if(!p)throw Error('w_denied')
      Object.assign(p,{content,edited_at:stamp(0),mentions:resolve(content)})
      write(d,'posts','UPDATE',p)
    },
    lastSeen:async()=>({touched_at:stamp(5)}),
    chatPin:async id=>prefs().pins?.includes(id),
    setChatPin:async(id,on)=>flag('pins',id,on),
    getDM:async id=>dm().find(m=>m.id===id),
    async updateDM(id,{react_with,body}){
      const rows=dm(),m=rows.find(m=>m.id===id)
      if(react_with){
        m.reactions=m.reactions||{}
        if(m.reactions[me.id]===react_with)delete m.reactions[me.id]
        else m.reactions[me.id]=react_with
      }
      if(body&&m.sender_id===me.id){m.body=body;m.edited_at=stamp(0)}
      storeDM(rows,'UPDATE',m);return m
    },
    async totals(id,offset){
      const d=read(),now=new Date(),date=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-offset,1)).toISOString().slice(0,7)
      const match=p=>p.user_id===id&&(offset===-1||p.created_at.startsWith(date))
      const own=d.posts.filter(match)
      return {posts:own.length,replies:d.comments.filter(match).length,likes:own.reduce((n,p)=>p.likes+n,0),reposts:own.reduce((n,p)=>p.reposts+n,0),followers:offset===1?0:social(who(id)).follower_count}
    },
    heartbeat:async()=>{},typing:async()=>{},
    removed:async ids=>ids.filter(id=>!dm().some(m=>m.id===id)).map(message_id=>({message_id})),
    async removeMessage(msg,everyone){
      if(everyone&&msg.sender_id!==me.id)throw Error('w_denied')
      storeDM(dm().filter(m=>m.id!==msg.id),'REMOVE',msg)
      if(everyone&&msg.attachment)await files('delete',msg.attachment)
    },
    friends:async q=>people.map(a=>social(a)).filter(a=>a.followed&&a.follows_me&&a.handle.includes(q.toLowerCase())),
    pinned:async()=>{const d=read();return expand(d,d.posts.find(p=>p.id===d.pin))},
    setPin:async id=>{if(me?.is_owner)write({...read(),pin:id},'w_pin','UPDATE',{})},
    async vote(id,choice){
      const d=read(),p=d.posts.find(item=>item.id===id)
      if(!p||p.my_vote||!p.poll_options?.[choice-1])throw Error('w_poll')
      p.poll_counts[choice-1]++;p.my_vote=choice;write(d,'posts','UPDATE',p)
    },
    async report(kind,subject,reason,explanation){
      const d=read()
      d.reports??=[]
      if(d.reports.some(r=>r.subject===subject))throw Object.assign(Error(),{code:'23505'})
      d.reports.push({kind,subject,reason,explanation})
      localStorage.setItem(key,JSON.stringify(d))
    },
    review:async()=>[],mutes:async()=>[],
    alertCount:async()=>activity().filter(a=>!a.is_read).length,
    alerts:async offset=>activity().slice(offset,offset+30),
    readAlerts:async ids=>localStorage.setItem(activityKey,JSON.stringify(activity().map(a=>ids.includes(a.id)?{...a,is_read:true}:a))),
    mentions:async q=>people.filter(p=>p.id!==me.id&&(p.handle+' '+p.username).toLowerCase().includes(q)),
    social:async id=>social(who(id)),
    suggestions:async()=>people.filter(a=>a.id!==me?.id).map(a=>social(a)).filter(a=>!a.followed).slice(0,5),
    isFollowing:async id=>social(who(id))?.followed||false,
    async follow(id,active){
      if(!me||id===me.id||!who(id))throw Error('Invalid follow')
      const rows=links().filter(([from,to])=>from!==me.id||to!==id)
      if(active)rows.unshift([me.id,id])
      localStorage.setItem(followKey,JSON.stringify(rows))
      bus?.postMessage({table:'follows',event:active?'INSERT':'DELETE',row:{follower_id:me.id,following_id:id}})
    },
    async connections(id,kind,offset){
      const graph=links(),side=kind==='followers'?1:0
      return graph.filter(pair=>pair[side]===id).slice(offset,offset+25).map(pair=>social(who(pair[1-side]),graph))
    },
    nameStatus:async()=>({...me,...JSON.parse(localStorage.getItem(accountKey)||'{}'),server_time:new Date().toISOString()}),
    async saveProfile(changes,avatar,cover){
      const current=JSON.parse(localStorage.getItem(accountKey)||'{}')
      const saved={username:me.username,handle:me.handle,portrait:me.portrait,avatar_url:me.avatar_url,cover_url:me.cover_url,...current,...changes}
      const key=v=>v.normalize('NFKC').replace(/[\u00ad\u034f\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufe0e\ufe0f\ufeff]/g,'').trim().replace(/\s+/g,' ').replace(/^[@ ]+/,'').toLowerCase()
      for(const field of ['username','handle']){
        if(saved[field]===(current[field]??me[field]))continue
        if(Date.parse(current[field+'_after'])>Date.now())throw Error('w_'+field+'_wait')
        const k=key(saved[field])
        if(!k)throw Error('w_username_invalid')
        if(people.some(p=>p.id!==me.id&&(key(p.username)===k||p.handle===k)))throw Error('w_'+field+'_taken')
        saved[field+'_after']=new Date(Date.now()+(field==='username'?7:30)*86400000).toISOString()
      }
      if(cover!==undefined)saved.cover_url=cover?await new Promise((ok,bad)=>{
        const r=new FileReader()
        r.onload=()=>ok(r.result);r.onerror=()=>bad(r.error);r.readAsDataURL(cover)
      }):null
      if(avatar!==undefined){
        saved.portrait=null
        saved.avatar_url=avatar?await new Promise((resolve,reject)=>{
          const r=new FileReader()
          r.onload=()=>resolve(r.result)
          r.onerror=()=>reject(r.error)
          r.readAsDataURL(avatar)
        }):null
      }
      localStorage.setItem(accountKey,JSON.stringify(saved))
      Object.assign(me,saved)
    },
    contact:async id=>who(id),
    contacts:async q=>people.filter(p=>p.id!==me.id&&(p.handle+' '+p.username).toLowerCase().includes(q.toLowerCase())),
    async conversations(offset){
      const rows=new Map()
      for(const m of dm()){
        const id=m.sender_id===me.id?m.recipient_id:m.sender_id
        if(!rows.has(id))rows.set(id,{...m,other_id:id,peer:who(id),unread:0})
        if(!m.is_read&&m.recipient_id===me.id)rows.get(id).unread++
      }
      return [...rows.values()].map(m=>({...m,pinned:!!prefs().pins?.includes(m.other_id)})).sort((a,b)=>Number(b.pinned)-Number(a.pinned)).slice(offset,offset+40)
    },
    unread:async()=>dm().filter(m=>m.recipient_id===me.id&&!m.is_read).length,
    async thread(id,before){
      const rows=dm().filter(m=>m.sender_id===id||m.recipient_id===id)
      const start=before?rows.findIndex(m=>m.id===before.id)+1:0
      return rows.slice(start,start+40)
    },
    attachment:path=>files('get',path),
    async sendMessage(recipient_id,body,file,shared_post=null,reply_to=null){
      const peer=social(who(recipient_id))
      if(!peer?.followed||!peer.follows_me)throw Error('w_mutual')
      if(recipient_id===me.id||!who(recipient_id)||(!file&&!body.trim())||[...body].length>2000)throw Error('message')
      const row={id:crypto.randomUUID(),sender_id:me.id,recipient_id,body,created_at:stamp(0),is_read:false,shared_post,reply_to}
      if(file){
        row.attachment='dm-'+row.id;row.kind=file.type.startsWith('image/')?'image':'voice'
        await files('put',row.attachment,file)
      }
      storeDM([...dm(),row],'INSERT',row)
      return row
    },
    async markRead(sender,ids){
      const rows=dm(),changed=rows.filter(m=>m.sender_id===sender&&m.recipient_id===me.id&&ids.includes(m.id)&&!m.is_read)
      for(const m of changed)m.is_read=true
      if(changed.length)storeDM(rows,'UPDATE',changed[0])
    },
    login:async()=>{localStorage.removeItem('w-guest');location.reload()},
    logout:async()=>{localStorage.setItem('w-guest','1');location.reload()},
    profile:async handle=>social(people.find(p=>p.handle===handle)),
    people:async()=>people.slice(3).concat(people.slice(1,3)),
    async feed(r,last) {
      const d=read()
      const followed=r.following?new Set(links().filter(([from])=>from===me?.id).map(([,to])=>to)):null
      let rows=d.posts.filter(p=>{
        if(prefs().ignore?.includes(p.user_id)||r.popular&&Date.now()-Date.parse(p.created_at)>86400000)return false
        if(followed&&!followed.has(p.user_id))return false
        const origin=d.posts.find(o=>o.id===p.repost_of)
        if(r.post&&p.id!==r.post)return false
        if(r.mode==='profile'&&who(p.user_id).handle!==r.handle)return false
        if(r.mode==='bookmarks'&&(!me||!p.saved))return false
        if(r.mode==='media'&&!p.media_type&&!origin?.media_type)return false
        if(r.video&&p.media_type!=='video'&&origin?.media_type!=='video')return false
        return !r.q||[p,origin].filter(Boolean).some(x=>(x.content+' @'+who(x.user_id).handle+' '+who(x.user_id).username).toLowerCase().includes(r.q.toLowerCase()))
      })
      if(r.popular){
        const score=p=>p.likes+3*p.reposts+2*d.comments.filter(c=>c.post_id===p.id).length
        rows.sort((a,b)=>score(b)-score(a))
      }
      if(r.mode==='profile')rows.sort((a,b)=>Number(!!b.is_pinned)-Number(!!a.is_pinned))
      const pos=last?rows.findIndex(x=>x.id===last.id)+1:0
      return Promise.all(rows.slice(pos,pos+12).map(p=>expand(d,p)))
    },
    async tags() {
      const tags=new Map()
      for(const post of read().posts){
        const bin=13-Math.floor((Date.now()-Date.parse(post.created_at))/43200000)
        if(bin<0)continue
        for(const tag of new Set(post.content?.match(/#[\p{L}\d_]+/gu)||[])){
          const id=tag.toLowerCase()
          const t=tags.get(id)||{tag:tag.slice(1),total:0,activity:Array(14).fill(0)}
          t.total++;t.activity[Math.min(13,bin)]++;tags.set(id,t)
        }
      }
      return [...tags.values()].sort((a,b)=>b.total-a.total)
    },
    async card(id){const d=read();return expand(d,d.posts.find(p=>p.id===id))},
    async views(id) {
      const d=read(),p=d.posts.find(x=>x.id===id)
      if(!p)return
      p.views_count++;write(d,'posts','UPDATE',p)
      return p.views_count
    },
    async create(content,file,repost_of=null,poll_options=null,other=[]) {
      const d=read()
      const p={id:crypto.randomUUID(),user_id:me.id,mentions:resolve(content),content,created_at:stamp(0),repost_of,views_count:0,likes:0,reposts:0}
      if(file) {
        p.file=true;p.media_type=file.type.startsWith('video/')?'video':'image'
        await files('put',p.id,file)
        p.files=[]
        for(const blob of other){const id=crypto.randomUUID();await files('put',id,blob);p.files.push(id)}
      }
      if(poll_options){p.poll_options=poll_options;p.poll_counts=poll_options.map(()=>0)}
      d.posts.unshift(p)
      write(d,'posts','INSERT',p)
      return p
    },
    async remove(post) {
      const d=read()
      if(!d.posts.some(x=>x.id===post.id&&x.user_id===me.id)) throw Error('Нет доступа')
      const ids=new Set([post.id])
      for(const p of d.posts.slice().reverse()) if(ids.has(p.repost_of))ids.add(p.id)
      for(const p of d.posts.filter(p=>ids.has(p.id)&&p.file)){
        for(const id of [p.id,...(p.files||[])]){
          await files('delete',id)
          if(urls.has(id))URL.revokeObjectURL(urls.get(id).split('#')[0])
          urls.delete(id)
        }
      }
      d.posts=d.posts.filter(p=>!ids.has(p.id));d.comments=d.comments.filter(c=>!ids.has(c.post_id))
      write(d,'posts','DELETE',{id:post.id})
    },
    async pin(id,value){
      const d=read(),p=d.posts.find(p=>p.id===id&&p.user_id===me.id)
      p.is_pinned=value;write(d,'posts','UPDATE',p)
    },
    async react(table,id,active){
      const d=read(),p=d.posts.find(p=>p.id===id)
      if(table==='likes'){p.likes+=Number(active)-Number(!!p.liked);p.liked=active}
      else p.saved=active
      write(d,table,active?'INSERT':'DELETE',{post_id:id})
    },
    async comments(id,offset=0){
      return read().comments.filter(c=>c.post_id===id).sort((a,b)=>b.created_at.localeCompare(a.created_at))
        .slice(offset,offset+30).map(c=>({...c,author:who(c.user_id)}))
    },
    async reply(post_id,content,parent_id=null){
      const d=read(),c={id:crypto.randomUUID(),post_id,parent_id,mentions:resolve(content),user_id:me.id,created_at:stamp(0),content}
      d.comments.unshift(c);write(d,'comments','INSERT',c);return c
    },
    async removeReply(id){
      const d=read(),c=d.comments.find(x=>x.id===id&&x.user_id===me.id)
      d.comments=d.comments.filter(x=>x!==c);for(const r of d.comments)if(r.parent_id===id)r.parent_id=null;write(d,'comments','DELETE',c)
    }
  }
}
