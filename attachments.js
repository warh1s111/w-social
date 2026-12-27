'use strict'
// A per-conversation lifetime for recordings, local previews and private downloads.
window.WAttachments=function({db,form,timeline,resize}){
  let closed=false,recorder,stream,clock,preview,recording=false,waiting=false,file=null
  const loaded=new Map(),fetching=new Map()
  const draft=form?.querySelector('.dm-draft'),warning=form?.querySelector('.form-warning')
  const mic=form?.querySelector('.voice'),browse=form?.querySelector('.pick-image'),picker=form?.querySelector('[type=file]')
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
    if(preview)URL.revokeObjectURL(preview)
    preview=null
    if(draft)draft.replaceChildren()
    if(!closed&&form)resize()
  }
  function close(){
    closed=true;stop();reset()
    for(const url of loaded.values())URL.revokeObjectURL(url)
    loaded.clear()
    document.removeEventListener('paste',paste)
    window.removeEventListener('pagehide',stop)
  }
  function show(blob){
    reset()
    if(!blob?.size||blob.size>8388608){warning.textContent='Выберите непустой файл до 8 МБ.';return}
    warning.textContent=''
    file=blob;preview=URL.createObjectURL(blob)
    draft.innerHTML=`${blob.type.startsWith('image/')?'<img alt="Вложение">':'<audio controls></audio>'}<button type="button" class="icon-btn" title="Убрать вложение" aria-label="Убрать вложение">${icon('close')}</button>`
    draft.firstElementChild.src=preview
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
  async function record(){
    if(form.busy||waiting||closed)return
    if(recording){stop();return}
    if(file){warning.textContent='Сначала отправьте или уберите текущее вложение.';return}
    if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){
      warning.textContent='Для записи голоса откройте сайт по HTTPS в браузере с поддержкой микрофона.';return
    }
    warning.textContent=''
    waiting=true;resize()
    try{
      const live=await navigator.mediaDevices.getUserMedia({audio:true})
      if(closed||!form.isConnected){live.getTracks().forEach(t=>t.stop());return}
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
        mic.classList.remove('recording')
        if(!failed)show(new Blob(chunks,{type:type.split(';')[0]}))
        else reset()
      }
      recorder.start()
      recording=true
      mic.innerHTML=icon('stop',20);mic.title='Остановить запись';mic.setAttribute('aria-label',mic.title)
      mic.classList.add('recording')
      draft.innerHTML='<span class="rec-clock"></span><button type="button" class="subtle">Отменить</button>'
      draft.lastElementChild.onclick=()=>{failed=true;stop()}
      const started=Date.now()
      const tick=()=>{
        const s=Math.floor((Date.now()-started)/1000)
        draft.firstElementChild.textContent='Запись  '+Math.floor(s/60)+':'+String(s%60).padStart(2,'0')+' / 2:00'
        if(s>=120)stop()
      }
      tick();clock=setInterval(tick,250)
    }catch(err){
      tracksOff();recording=false
      warning.textContent=err.name==='NotAllowedError'?'Разрешите сайту доступ к микрофону в браузере.':'Запись недоступна. Проверьте микрофон и поддержку записи в браузере.'
    }finally{waiting=false;if(!closed)resize()}
  }
  if(form){
    browse.onclick=()=>picker.click()
    picker.onchange=()=>{if(picker.files[0])image(picker.files[0]);picker.value=''}
    document.addEventListener('paste',paste)
    mic.onclick=record
    window.addEventListener('pagehide',stop)
  }
  async function fill(node,row){
    const path=row.attachment
    if(!path||closed||node.firstElementChild?.matches('button.photo,audio'))return
    try{
      if(!loaded.has(path)){
        if(!fetching.has(path))fetching.set(path,db.attachment(path).then(blob=>{
          if(!closed)loaded.set(path,URL.createObjectURL(blob))
        }).finally(()=>fetching.delete(path)))
        await fetching.get(path)
      }
      if(closed||!node.isConnected)return
      const bottom=timeline.scrollHeight-timeline.clientHeight-timeline.scrollTop<80
      const follow=()=>{if(bottom&&!closed)timeline.scrollTop=timeline.scrollHeight}
      if(row.kind==='voice'){
        node.innerHTML='<audio controls preload="metadata" aria-label="Голосовое сообщение"></audio>'
        node.firstChild.src=loaded.get(path)
      }else{
        node.innerHTML='<button class="photo" data-act="light" title="Открыть изображение"><img alt="Изображение в сообщении"></button>'
        const img=node.querySelector('img')
        img.onload=follow;img.src=loaded.get(path)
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
      mic.disabled=busy||waiting
      const remove=draft.querySelector('button')
      if(remove)remove.disabled=busy
    }}
}
