'use strict'
// A per-conversation lifetime for recordings, local previews and private downloads.
window.WAttachments=function({db,form,timeline,resize,senderAvatar}){
  let closed=false,recorder,stream,clock,preview,recording=false,waiting=false,file=null
  const loaded=new Map(),fetching=new Map()
  const draft=form?.querySelector('.dm-draft'),warning=form?.querySelector('.form-warning')
  const mic=form?.querySelector('.voice'),browse=form?.querySelector('.pick-image'),picker=form?.querySelector('[type=file]')
  let active=null,decodeQueue=Promise.resolve()
  const pending=new WeakMap()
  const clockLabel=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0')
  const visible=window.IntersectionObserver&&new IntersectionObserver(entries=>{
    for(const entry of entries)if(entry.isIntersecting)analyze(entry.target)
  },{rootMargin:'140px'})
  function analyze(card){
    const task=pending.get(card)
    if(!task)return
    pending.delete(card)
    visible?.unobserve(card)
    // Decode one visible clip at a time. Only the small array of peaks survives.
    decodeQueue=decodeQueue.then(async()=>{
      if(closed||!card.isConnected)return
      const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext
      if(!Offline)return
      const ctx=new Offline(1,1,16000)
      const sound=await ctx.decodeAudioData(await task.blob.arrayBuffer())
      if(closed||!card.isConnected)return
      const data=sound.getChannelData(0),peaks=[]
      const count=48
      for(let i=0;i<count;i++){
        const from=Math.floor(i*data.length/count),to=Math.floor((i+1)*data.length/count)
        let energy=0,peak=0
        for(let j=from;j<to;j++){
          const value=Math.abs(data[j])
          energy+=value*value
          if(value>peak)peak=value
        }
        peaks.push(.78*Math.sqrt(energy/Math.max(1,to-from))+.22*peak)
      }
      const max=Math.max(.001,...peaks)
      task.finish(sound.duration,peaks.map(x=>Math.pow(x/max,.75)))
    }).catch(()=>{}) // Some browsers can play a codec but cannot decode it offline.
  }
  function voicePlayer(host,blob,src,row){
    const card=document.createElement('div')
    card.className='voice-note'
    card.setAttribute('role','group')
    card.setAttribute('aria-label',row?'Голосовое сообщение':'Прослушать перед отправкой')
    card.innerHTML=`<audio hidden preload="metadata" playsinline></audio>
      <button type="button" class="vn-toggle" aria-label="Воспроизвести голосовое">
        <svg aria-hidden="true" viewBox="0 0 24 24" width="23" height="23" fill="currentColor">
          <path class="vn-play" d="M7 4.8a1.6 1.6 0 0 1 2.45-1.36l11.2 7.2a1.6 1.6 0 0 1 0 2.72l-11.2 7.2A1.6 1.6 0 0 1 7 19.2Z"/>
          <path class="vn-pause" d="M5 5a2 2 0 0 1 2-2h1a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2Zm9 0a2 2 0 0 1 2-2h1a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2Z"/>
        </svg>
      </button>
      <div class="vn-wave">
        <svg viewBox="0 0 192 32" width="100%" height="32" preserveAspectRatio="none" aria-hidden="true"><path/></svg>
        <svg viewBox="0 0 192 32" width="100%" height="32" preserveAspectRatio="none" aria-hidden="true"><path/></svg>
        <input type="range" min="0" max="1" value="0" step="0.01" disabled aria-label="Перемотка голосового сообщения">
      </div>
      <span class="vn-face" aria-hidden="true">${senderAvatar(row)}<i>${icon('mic',12)}</i></span>
      <div class="vn-meta"><span class="vn-time">–:––</span><button type="button" class="vn-speed" aria-label="Скорость воспроизведения 1×">1×</button></div>`
    host.append(card)
    const audio=card.querySelector('audio'),toggle=card.querySelector('.vn-toggle')
    const slider=card.querySelector('input'),time=card.querySelector('.vn-time'),rate=card.querySelector('.vn-speed')
    let length=0,frame=0,decoded=0,hasError=false
    function draw(peaks){
      const d=peaks.map((v,i)=>{
        const half=Number((.25+v*13.8).toFixed(2))
        return 'M'+(i*4+2)+' '+(16-half)+'V'+(16+half)
      }).join('')
      card.querySelectorAll('.vn-wave path').forEach(path=>path.setAttribute('d',d))
    }
    draw(Array(48).fill(0))
    function update(){
      if(hasError)return
      const t=audio.ended?0:Math.min(length,audio.currentTime||0)
      if(!length){if(audio.currentTime)time.textContent=clockLabel(audio.currentTime);return}
      card.style.setProperty('--played',(100*t/length).toFixed(2)+'%')
      slider.value=String(t)
      const total=clockLabel(Math.max(1,Math.round(length)))
      const text=(t||!audio.paused)?clockLabel(t)+' / '+total:total
      if(time.textContent!==text)time.textContent=text
      const progress=clockLabel(t)+' из '+total
      if(slider.getAttribute('aria-valuetext')!==progress)slider.setAttribute('aria-valuetext',progress)
    }
    function metadata(){
      const native=audio.duration
      const duration=Number.isFinite(native)&&native>0?native:decoded
      if(duration>0){
        length=duration
        slider.max=String(duration)
        slider.disabled=false
      }
      update()
    }
    function animate(){
      update()
      if(!closed&&!audio.paused&&card.isConnected)frame=requestAnimationFrame(animate)
    }
    function state(){
      cancelAnimationFrame(frame)
      const playing=!hasError&&!audio.paused&&!audio.ended
      card.classList.toggle('is-playing',playing)
      toggle.title=hasError?'Повторить воспроизведение':playing?'Пауза':'Воспроизвести голосовое'
      toggle.setAttribute('aria-label',toggle.title)
      if(playing)animate()
      else update()
    }
    function failed(){
      if(!closed&&card.isConnected){
        hasError=true
        state()
        time.textContent='Ошибка аудио'
        rate.hidden=true
      }
    }
    audio.onplay=()=>{
      if(active!==audio)active?.pause()
      active=audio
      hasError=false
      rate.hidden=false
      state()
    }
    audio.onpause=audio.onended=state
    audio.onloadedmetadata=audio.ondurationchange=metadata
    audio.ontimeupdate=audio.onseeked=update
    audio.onerror=failed
    toggle.onclick=()=>{
      if(!audio.paused&&!hasError){audio.pause();return}
      if(recording||waiting)return
      if(audio.ended)audio.currentTime=0
      if(audio.error)audio.load()
      audio.play().catch(e=>{if(e.name!=='AbortError')failed()})
    }
    slider.oninput=()=>{
      if(!length)return
      audio.currentTime=Number(slider.value)
      update()
    }
    slider.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(e.key))return
      e.preventDefault()
      const delta=Math.min(5,length/10)*(['ArrowRight','ArrowUp'].includes(e.key)?1:-1)
      audio.currentTime=Math.max(0,Math.min(length,audio.currentTime+delta))
      update()
    }
    rate.onclick=()=>{
      audio.playbackRate=audio.playbackRate===1?1.5:audio.playbackRate===1.5?2:1
      rate.textContent=String(audio.playbackRate).replace('.',',')+'×'
      rate.setAttribute('aria-label','Скорость воспроизведения '+rate.textContent)
      rate.classList.toggle('is-fast',audio.playbackRate!==1)
    }
    rate.title='Изменить скорость'
    state()
    audio.src=src
    pending.set(card,{blob,finish:(seconds,peaks)=>{decoded=seconds;draw(peaks);metadata()}})
    if(visible)visible.observe(card)
    else analyze(card)
  }
  function tracksOff(){
    clearInterval(clock)
    stream?.getTracks().forEach(track=>track.stop())
    stream=null
  }
  function stop(){
    if(recorder?.state==='recording')recorder.stop()
    tracksOff()
  }
  function reset(){
    file=null
    const old=draft?.querySelector('.voice-note')
    if(old){
      visible?.unobserve(old)
      const audio=old.querySelector('audio')
      audio.pause()
      if(active===audio)active=null
    }
    if(preview)URL.revokeObjectURL(preview)
    preview=null
    if(draft)draft.replaceChildren()
    if(!closed&&form)resize()
  }
  function close(){
    closed=true;stop();reset()
    active?.pause();active=null
    visible?.disconnect()
    for(const {url} of loaded.values())URL.revokeObjectURL(url)
    loaded.clear()
    document.removeEventListener('paste',paste)
    window.removeEventListener('pagehide',leavePage)
    document.removeEventListener('visibilitychange',hidden)
  }
  function show(blob){
    reset()
    if(!blob?.size||blob.size>8388608){warning.textContent='Выберите непустой файл до 8 МБ.';return}
    warning.textContent=''
    file=blob;preview=URL.createObjectURL(blob)
    if(blob.type.startsWith('image/')){
      draft.innerHTML='<img alt="Вложение">'
      draft.firstElementChild.src=preview
    }else voicePlayer(draft,blob,preview,null)
    draft.insertAdjacentHTML('beforeend',`<button type="button" class="icon-btn remove-draft" title="Убрать вложение" aria-label="Убрать вложение">${icon('close')}</button>`)
    draft.lastElementChild.onclick=()=>{if(!form.busy)reset()}
    resize()
  }
  function image(blob){
    if(form.busy||waiting||recording||closed)return
    if(!['image/png','image/jpeg','image/webp'].includes(blob.type)){warning.textContent='Нужен скриншот в формате PNG, JPG или WebP.';return}
    show(blob)
  }
  function paste(e){
    if(document.querySelector('dialog[open]')||e.target.matches('input:not([type=file])'))return
    const pic=[...e.clipboardData.files].find(f=>f.type.startsWith('image/'))
    if(pic){e.preventDefault();image(pic)}
  }
  let hold=null,locked=false,cancelled=false
  function state(){
    if(!mic)return
    mic.classList.toggle('is-held',!!hold&&!locked)
    mic.classList.toggle('is-locked',locked)
    const hint=draft.querySelector('.rec-hint')
    if(hint)hint.textContent=locked?'Без удержания':'Потяните вверх'
  }
  function finishHold(e,aborted=false){
    if(!hold||e.pointerId!==hold.id)return
    const tap=performance.now()-hold.at<300
    hold=null
    if(aborted){cancelled=true;locked=false;stop()}
    else if(locked||tap)locked=true
    else{if(waiting)cancelled=true;stop()}
    state()
  }
  function press(e){
    if(!e.isPrimary||e.button!==0||form.busy||waiting||closed)return
    e.preventDefault()
    if(recording){stop();return}
    if(file){warning.textContent='Сначала отправьте или уберите текущее вложение.';return}
    mic.setPointerCapture(e.pointerId)
    hold={id:e.pointerId,y:e.clientY,at:performance.now()}
    locked=false;state();record()
  }
  function leavePage(){
    if(hold||waiting||recording){
      hold=null;locked=false;cancelled=true
      stop();state()
    }
  }
  function hidden(){if(document.hidden)leavePage()}
  async function record(){
    if(form.busy||waiting||closed)return
    if(recording){stop();return}
    if(file){warning.textContent='Сначала отправьте или уберите текущее вложение.';return}
    if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){
      warning.textContent='Для записи голоса откройте сайт по HTTPS в браузере с поддержкой микрофона.';return
    }
    cancelled=false
    warning.textContent=''
    active?.pause()
    waiting=true;resize()
    try{
      const live=await navigator.mediaDevices.getUserMedia({audio:true})
      if(cancelled||closed||!form.isConnected){live.getTracks().forEach(t=>t.stop());return}
      stream=live
      const type=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus','audio/webm'].find(t=>MediaRecorder.isTypeSupported(t))
      if(!type)throw Error('format')
      recorder=new MediaRecorder(stream,{mimeType:type,audioBitsPerSecond:64000})
      const chunks=[]
      let failed=false
      recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
      recorder.onerror=()=>{failed=true;stop();warning.textContent='Не удалось записать голос.'}
      recorder.onstop=()=>{
        recording=false;tracksOff()
        if(closed)return
        mic.innerHTML=icon('mic',20);mic.title='Записать голосовое';mic.setAttribute('aria-label',mic.title)
        hold=null;locked=false;state();mic.classList.remove('recording')
        if(!failed&&!cancelled)show(new Blob(chunks,{type:type.split(';')[0]}))
        else reset()
      }
      recorder.start()
      recording=true
      mic.innerHTML=icon('stop',20);mic.title='Остановить запись';mic.setAttribute('aria-label',mic.title)
      mic.classList.add('recording')
      draft.innerHTML='<span class="rec-clock"></span><span class="rec-hint"></span><button type="button" class="subtle">Отменить</button>'
      state()
      draft.lastElementChild.onclick=()=>{failed=true;stop()}
      const started=Date.now()
      const tick=()=>{
        const s=Math.floor((Date.now()-started)/1000)
        draft.firstElementChild.textContent=Math.floor(s/60)+':'+String(s%60).padStart(2,'0')+' / 2:00'
        if(s>=120)stop()
      }
      tick();clock=setInterval(tick,250)
    }catch(err){
      tracksOff();recording=false;hold=null;locked=false;state()
      warning.textContent=err.name==='NotAllowedError'?'Разрешите сайту доступ к микрофону в браузере.':'Запись недоступна. Проверьте микрофон и поддержку записи в браузере.'
    }finally{waiting=false;if(!closed)resize()}
  }
  if(form){
    browse.onclick=()=>picker.click()
    picker.onchange=()=>{if(picker.files[0])image(picker.files[0]);picker.value=''}
    document.addEventListener('paste',paste)
    mic.title='Удерживайте для записи или нажмите один раз. Вверх — закрепить.'
    mic.insertAdjacentHTML('afterend',`<span class="rec-lock" aria-hidden="true">${icon('lock',17)}${icon('up',14)}</span>`)
    mic.onpointerdown=press
    mic.onpointermove=e=>{
      if(!hold||e.pointerId!==hold.id||locked)return
      if(hold.y-e.clientY>=54){locked=true;state()}
    }
    mic.onpointerup=e=>finishHold(e)
    mic.onpointercancel=mic.onlostpointercapture=e=>finishHold(e,true)
    mic.oncontextmenu=e=>e.preventDefault()
    mic.onclick=e=>{if(e.detail===0&&!waiting){locked=true;record()}}
    document.addEventListener('visibilitychange',hidden)
    window.addEventListener('pagehide',leavePage)
  }
  async function fill(node,row){
    const path=row.attachment
    if(!path||closed||node.firstElementChild?.matches('button.photo,.voice-note'))return
    try{
      if(!loaded.has(path)){
        if(!fetching.has(path))fetching.set(path,db.attachment(path).then(blob=>{
          if(!closed)loaded.set(path,{blob,url:URL.createObjectURL(blob)})
        }).finally(()=>fetching.delete(path)))
        await fetching.get(path)
      }
      if(closed||!node.isConnected||node.firstElementChild?.matches('button.photo,.voice-note'))return
      const {blob,url}=loaded.get(path)
      const bottom=timeline.scrollHeight-timeline.clientHeight-timeline.scrollTop<80
      const follow=()=>{if(bottom&&!closed)timeline.scrollTop=timeline.scrollHeight}
      if(row.kind==='voice'){
        node.replaceChildren()
        voicePlayer(node,blob,url,row)
      }else{
        node.innerHTML='<button class="photo" data-act="light" title="Открыть изображение"><img alt="Изображение в сообщении"></button>'
        const img=node.querySelector('img')
        img.onload=follow;img.src=url
      }
      follow()
    }catch{
      node.innerHTML='<button class="retry-media">Повторить загрузку</button>'
      node.firstChild.onclick=()=>fill(node,row)
    }
  }
  return {close,reset,fill,get file(){return file},get busy(){return recording||waiting},
    sync(busy){
      form.busy=busy
      browse.disabled=busy||recording||waiting
      mic.disabled=busy||waiting&&!hold
      const remove=draft.querySelector('.remove-draft,.rec-hint + button')
      if(remove)remove.disabled=busy
    }}
}
