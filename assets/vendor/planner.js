(() => {
'use strict'
const K=Kitchen, key='avenu-studio-v1', clone=structuredClone
let frame=0
const modal=document.querySelector('#studio')
const planner=document.querySelector('#planner')
let active=false
const $=s=>modal.querySelector(s)
const paths={
 back:'M20 12H4 M11 5l-7 7 7 7', undo:'M3 10h11a6 6 0 010 12H8M9 4l-6 6 6 6',
 redo:'M21 10H10a6 6 0 000 12h6M15 4l6 6-6 6', close:'M5 5l14 14M19 5L5 19',
 light:'M9 17c0-4-4-4-4-9a7 7 0 0114 0c0 5-4 5-4 9zM10 21h4',
 full:'M3 9V3h6M15 3h6v6M3 15v6h6M21 15v6h-6', reset:'M4 10a8.5 8.5 0 118 11 8 8 0 01-7-4M4 3v7h7',
 save:'M4 2h13l4 4v16H3V2zM8 2v7h8V2M7 22v-8h10v8', remove:'M3 6h18M6 6l1 15h10l1-15M10 3h4M10 10v7m4-7v7',
 copy:'M3 15V3h12v4M8 8h13v13H8z', plus:'M3 12h18M12 3v18',rotate:'M3 6v6h6M3 12A9 9 0 1112 21',
 panel:'M2 4h20v16H2zM15 4v16',walk:'M14 4a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3M5 13l2-5 5-2 4 5 4 1M12 6l-2 8 5 3 1 5M10 14l-2 5-4 3',
 phone:'M9 3h7v17H8V3zM2 14a10 10 0 004 7M22 10a10 10 0 00-4-7'
}
const icon=n=>`<svg class="ki" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[n]}"/></svg>`
const btn=(a,t,cls='',attrs='')=>`<button type="button" class="${cls}" data-a="${a}" ${attrs}>${t}</button>`
const ib=(n,title)=>btn(n,icon(n),'k-icon',`title="${title}" aria-label="${title}"`)
const money=n=>n.toLocaleString('ru-RU')
const range=e=>e.high?`${money(e.low)} – ${money(e.high)} ₽`:'Нет модулей'
const tabs=(dict,current,act)=>`<div class="k-tabs">${Object.entries(dict).map(([v,t])=>btn(act+':'+v,t,current===v?'on':'')).join('')}</div>`
modal.innerHTML=`
<div class="k-head">
 <div class="k-head-left">
  <div class="k-brand"><b>АВЕНЮ</b><span>планировщик кухни</span></div>
 </div>
 <div class="k-views">${tabs({plan:'План',scene:'3D',split:'План + 3D'},'plan','view')}</div>
 <div class="k-head-tools">${ib('undo','Отменить')}${ib('redo','Повторить')}${ib('save','Сохранить или открыть проект')}<span id="saved"></span></div>
</div>
<div class="k-work">
 <div class="k-desks">
  <div class="k-paper">
    <div id="k-tip">${icon('phone')} В 3D удобнее повернуть телефон ${ib('close','Закрыть подсказку')}</div>
    <div class="k-layer"></div>
    <svg id="k-map" aria-label="План комнаты, вид сверху"></svg>
    <div class="k-mapbar">${btn('zoom:-1','−')}<button data-a="zoom:0">100%</button>${btn('zoom:1','+')}</div>
    <div class="k-hint">Потяните за модуль, чтобы переместить</div>
  </div>
  <div class="k-viewport">
    <div id="k-canvas"></div>
    <button class="k-mini" data-a="view:plan" title="Открыть план"><svg aria-hidden="true"></svg><span>План</span></button>
    <div class="k-tools">${ib('light','Переключить освещение')}${ib('reset','Исходный ракурс')}${ib('full','На весь экран')}${ib('panel','Свернуть или раскрыть настройки')}</div>
    <div class="k-aim" aria-hidden="true"><span></span></div>
    <div class="k-guide"></div>
    <div class="k-walk">${btn('walk',icon('walk')+'Прогулка')}${btn('gyro','Обзор 360°')}${btn('sit','Сесть / встать')}</div>
    <button data-a="shut" hidden>Закрыть всё</button>
  </div>
 </div>
 <div class="k-side">
   <div class="k-nav">${tabs({room:'Комната',add:'Модули',finish:'Отделка',cost:'Смета'},'room','tab')}</div>
   <div class="k-content"></div>
   <div class="k-bottom">
     <button class="k-sum" data-a="tab:cost"><small>Ориентировочно <span class="k-badge">Подобрать по бюджету</span></small><strong></strong></button>
     <button class="k-primary" id="k-next"></button>
   </div>
 </div>
</div><div class="k-toast" role="status" hidden></div>
<dialog id="k-pop"></dialog>`
const pop=$('#k-pop'),paper=$('#k-map'),content=$('.k-content')
let p=K.initial(),scene,mode='plan',tab='room',surface='lower',layer='base',zoom=1,pan={x:0,y:0},drag,preview,toastTimer,walk='orbit'
const undo=[],redo=[]
try{
  const saved=JSON.parse(localStorage.getItem(key))
  if(saved&&saved.items){p=saved;if(!p.revision&&!p.custom&&p.layout)K.arrange(p)}
  else K.arrange(p)
}catch{K.arrange(p)}
let openedProject=false
try{
  const projectId=new URLSearchParams(location.search).get('project')
  if(projectId){
    const pending=JSON.parse(localStorage.getItem('avenu-pending-project')||'null')
    if(pending&&pending.id===projectId&&pending.config&&Array.isArray(pending.config.items)){
      const q=pending.config,clean=K.initial()
      for(const k of Object.keys(clean))if(typeof q[k]===typeof clean[k]&&k!=='items')clean[k]=q[k]
      clean.floor='#ceb492';clean.selected=null;clean.custom=!!q.custom
      clean.items=q.items.map(i=>({...K.unit(clean,i.type,i.x,i.y,i.rot,i.w),d:i.d,h:i.h,soft:!!i.soft,lift:i.type==='upper'&&!!i.lift,hinge:i.hinge==='right'?'right':'left',round:!!i.round,cornerSink:i.type==='corner'&&!!i.cornerSink}))
      p=clean;localStorage.setItem(key,JSON.stringify(p));openedProject=true
    }
    localStorage.removeItem('avenu-pending-project')
  }
}catch{}
const picked=()=>p.items.find(i=>i.id===p.selected)
function message(t){
  const toast=$('.k-toast')
  toast.textContent=t;toast.hidden=false;clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>toast.hidden=true,3200)
}
function persist(){
  try{p.revision=2;localStorage.setItem(key,JSON.stringify(p));$('#saved').textContent='Сохранено'}
  catch{$('#saved').textContent='Без сохранения'}
}
function log(old){
  undo.push(old);if(undo.length>60)undo.shift()
  redo.length=0;persist()
}
function mutate(fn,keep=true){
  const old=clone(p)
  if(fn()===false){p=old;render();return}
  log(old);render(keep)
}
function select(id){
  p.selected=id
  tab=picked()?'item':mode==='plan'?'room':'finish'
  render()
}
function showPop(title,html){
  pop.innerHTML=`<div class="k-poptitle"><b>${title}</b>${ib('close','Закрыть')}</div>${html}`
  if(!pop.open)pop.showModal()
}
function resetZoom(){zoom=1;pan={x:0,y:0}}
const glyph={
 hob:'<circle cx="27" cy="27" r="13"/><circle cx="73" cy="27" r="15"/><circle cx="27" cy="73" r="16"/><circle cx="73" cy="73" r="12"/>',
 sink:'<rect x="14" y="20" width="72" height="65" rx="8"/><circle cx="50" cy="57" r="5"/><path d="M50 10v25"/>',
 fridge:'<path d="M50 25v50M29 38l42 24M29 62l42-24M43 32l7 7 7-7m-14 36 7-7 7 7M20 91h60"/>',
 dishwasher:'<path d="M17 85h66M28 34q12-9 22 0t22 0M28 48q12-9 22 0t22 0M28 62q12-9 22 0t22 0"/>',
 drawers:'<path d="M30 88h40M30 80h40M30 72h40"/>',base:'<path d="M31 91h38"/>',
 tall:'<rect x="17" y="26" width="66" height="48"/><path d="M65 26v48"/>',
 upperCorner:'<path d="M0 0V100H100M0 46H54V100"/>',upper:'<path d="M0 0l50 100L100 0"/>',corner:'<path d="M0 0V100H100M0 46H54V100"/>',
 chair:'<path d="M5 14h90M8 25v60h84V25"/>',lamp:'<circle cx="50" cy="50" r="37"/><path d="M22 22l56 56M78 22L22 78"/>',
 stool:'<circle cx="50" cy="50" r="35"/>',island:'<rect x="5" y="8" width="90" height="84"/>',
 bar:'<path d="M12 0v100M88 0v100"/>',table:'<rect x="5" y="7" width="90" height="86" rx="6"/>',
 window:'<path d="M0 50h100M50 0v100"/>',door:'<path d="M0 50h100"/>'
}
function drawing(i){
  const open=K.opening(i), selected=i.id===p.selected
  const w=i.w,d=i.d
  const upper=K.wall(i),dim=layer==='upper'&&!upper&&!open
  const fill=open?'#fffdf8':selected?'#f1ad93':upper?'#d8c2ab':['table','bar','chair','stool','island'].includes(i.type)?'#dcb893':'#eadccb'
  return `<g data-id="${i.id}" transform="translate(${i.x} ${i.y}) rotate(${i.rot}) translate(${-w/2} ${-d/2})" opacity="${dim?.42:1}">
    <title>${K.catalog[i.type][0]} · ${w} см</title>
    ${i.type==='door'?`<path d="M0 5v${w}a${w} ${w} 0 0 0 ${w} ${-w}" fill="none" stroke="#8c7e70"/>`:''}
    <rect width="${w}" height="${d}" rx="${i.type==='lamp'||i.type==='stool'?w/2:0}" fill="${fill}" stroke="${selected?'#d94e2d':'#6d6154'}" stroke-width="${selected?3:1.1}" vector-effect="non-scaling-stroke"/>
    <g transform="scale(${w/100} ${d/100})" fill="none" stroke="#51463c" stroke-width="2">${i.type==='sink'&&i.round?'<circle cx="50" cy="52" r="34"/><path d="M50 10v24"/>':glyph[i.type]}${i.type==='corner'&&i.cornerSink?`<rect x="${i.x>p.w/2?18:42}" y="46" width="40" height="32" rx="7"/><circle cx="${i.x>p.w/2?36:64}" cy="62" r="4"/><path d="M${i.x>p.w/2?56:44} 42v19"/>`:''}</g></g>`
}
function draw(){
  const {w,d}=p
  const s=Math.max(w,d)/400
  const vb=[-68*s+pan.x,-64*s+pan.y,w+105*s,d+112*s]
  for(let k=0;k<2;k++){vb[k]+=vb[k+2]*(1-1/zoom)/2;vb[k+2]/=zoom}
  paper.setAttribute('viewBox',vb.join(' '))
  const list=p.items.filter(i=>!K.wall(i)||layer==='upper')
  const order=i=>K.opening(i)?4:i.type==='lamp'?3:K.wall(i)?2:1
  list.sort((a,b)=>order(a)-order(b))
  paper.innerHTML=`<g font-family="Onest,Arial,sans-serif" text-anchor="middle" fill="#2b2722" font-size="${16*s}">
    <rect width="${w}" height="${d}" fill="#fffdf8" stroke="#332d28" stroke-width="${6*s}"/>
    <path d="M0 ${-20*s}h${w} M${-20*s} 0v${d} M0 ${-26*s}v${12*s}M${w} ${-26*s}v${12*s}M${-26*s} 0h${12*s}M${-26*s} ${d}h${12*s}" stroke="#a29180" stroke-width="${s}"/>
    <text x="${w/2}" y="${-31*s}">${w} см</text>
    <text transform="translate(${-32*s} ${d/2}) rotate(-90)">${d} см</text>
    <text x="${w/2}" y="${d+32*s}">${money(+(w*d/10000).toFixed(2))} м²</text>
    ${list.map(drawing).join('')}</g>`
  const mini=$('.k-mini svg')
  mini.setAttribute('viewBox',[-5,-5,w+10,d+10].join(' '))
  mini.innerHTML=paper.innerHTML
  mini.querySelectorAll('text').forEach(t=>t.remove())
  $('[data-a="zoom:0"]').textContent=Math.round(zoom*100)+'%'
  $('.k-layer').innerHTML=tabs({base:'Низ',upper:'Верх'},layer,'layer')
}
function point(e){
  return new DOMPoint(e.clientX,e.clientY).matrixTransform(paper.getScreenCTM().inverse())
}
paper.onpointerdown=e=>{
  if(drag||e.button!==0)return
  const id=e.target.closest('[data-id]')?.dataset.id||null
  paper.setPointerCapture(e.pointerId)
  const old=clone(p),pt=point(e)
  p.selected=id
  drag={id,old,pt,pan:{...pan},pointer:e.pointerId,changed:false}
  if(id){tab='item';ui();draw()}
}
paper.onpointermove=e=>{
  if(!drag||drag.pointer!==e.pointerId)return
  const pt=point(e)
  const dx=Math.round(pt.x-drag.pt.x),dy=Math.round(pt.y-drag.pt.y)
  if(!dx&&!dy)return
  drag.changed=true
  if(!drag.id){
    if(zoom>1){
      pan.x=Math.max(-p.w/2,Math.min(p.w/2,pan.x-dx))
      pan.y=Math.max(-p.d/2,Math.min(p.d/2,pan.y-dy));draw()
    }
    return
  }
  const i=picked(),old=drag.old.items.find(o=>o.id===drag.id)
  const next={...i}
  const possible=K.position(p,next,old.x+dx,old.y+dy)
  paper.classList.toggle('blocked',!possible)
  if(possible){
    Object.assign(i,next);draw()
    if(!frame && mode==='split')frame=requestAnimationFrame(()=>{frame=0;syncScene()})
  }
}
function endDrag(e){
  if(!drag||drag.pointer!==e.pointerId)return
  if(paper.classList.contains('blocked'))message('Здесь уже стоит мебель')
  paper.classList.remove('blocked')
  if(drag.id&&drag.changed){p.custom=true;log(drag.old)}
  if(!drag.id&&!drag.changed)tab='room'
  drag=null;render()
}
paper.onpointerup=paper.onpointercancel=endDrag
function magnify(n){
  if(n===0)resetZoom()
  else zoom=Math.max(.65,Math.min(3,zoom*1.16**n))
  if(zoom<=1)pan={x:0,y:0}
  draw()
}
paper.addEventListener('wheel',e=>{e.preventDefault();magnify(-Math.sign(e.deltaY))},{passive:false})
const field=(key,label,value,min,max,step=1)=>`<label class="k-field">${label}<input type="number" inputmode="${step<1?'decimal':'numeric'}" data-field="${key}" min="${min}" max="${max}" step="${step}" value="${value}"></label>`
const toggle=(key,t,val=p[key])=>btn('toggle:'+key,`${t}<span></span>`,'k-switch',`role="switch" aria-checked="${!!val}"`)
const layoutPaths={straight:'M3 4H43V11H3Z',corner:'M3 4H43V32H36V11H3Z',u:'M3 4H43V32H36V11H10V32H3Z',island:'M3 4H43V11H3Z M12 20H34V29H12Z'}
const surfaces={upper:'Верх',lower:'Низ',top:'Столешница',apron:'Фартук'}
const hardwareNames={basic:'Стандарт',blum:'Blum',hettich:'Hettich'}
const summary=q=>[q.material.toUpperCase()==='MDF'?'МДФ':'ЛДСП',hardwareNames[q.hardware],...Object.entries(surfaces).map(([v,n])=>n+' — '+K.shades[q[v]]),q.glass?'Стекло':'Глухие фасады',q.handles?'Ручки':'Без ручек',q.items.filter(i=>i.soft&&K.doors(i)).length+' с доводчиками',q.items.filter(i=>i.type==='upper'&&i.lift).length+' с подъёмниками',...(q.items.some(i=>i.cornerSink)?['мойка в углу 90°']:[])].join(' · ')
function room(){
  return `<h2>Комната</h2>
  <div class="k-grid">${field('w','Длина, см',p.w,200,1200)}${field('d','Ширина, см',p.d,200,1200)}
  ${field('area','Площадь, м²',+(p.w*p.d/10000).toFixed(2),4,144,.01)}${field('h','Высота, см',p.h,230,450)}</div>
  <h3>Планировка</h3><div class="k-options">${Object.entries(K.layouts).map(([id,t])=>btn('layout:'+id,`<svg viewBox="0 0 46 36"><path d="${layoutPaths[id]}"/></svg>${t}`,id===p.layout?'on':'')).join('')}</div>
  <div class="k-row">${btn('add:window','＋ Окно')+btn('add:door','＋ Дверь')}</div>
  ${btn('tab:add','＋ Добавить мебель','k-border')}
  ${btn('clear','Очистить комнату','k-link')}`
}
const groups=[['Кухня','base','drawers','upper','upperCorner','corner','tall','fridge','sink','dishwasher','hob'],['Обеденная зона','island','bar','table','chair','stool','lamp'],['Проёмы','window','door']]
function library(){
  return groups.map(([title,...types])=>`<h3>${title}</h3><div class="k-library">${types.map(t=>btn('add:'+t,`<svg viewBox="-4 -4 108 108"><rect width="100" height="100" rx="4" fill="#efe6d9"/>${glyph[t]}</svg><span>${K.catalog[t][0]}</span>＋`)).join('')}</div>`).join('')+`<h3>Угловая мойка</h3>${btn('cornerSinkAdd','Поставить мойку в угловой модуль 90°','k-border')}<p>Мойка встанет в угловой модуль со смещением к рабочему краю — под ней останется место для хранения.</p>`
}
function finish(){
  const colors=['upper','lower'].includes(surface)?Object.keys(K.shades).filter(c=>!['#e3d6c3','#dcdcd7','#424345'].includes(c)):['#e3d6c3','#dcdcd7','#424345','#d2b58c','#805538','#b38a62']
  return `<h2>Материалы</h2>${tabs(surfaces,surface,'surface')}
    <div class="k-palette">${colors.map(c=>btn('color:'+c,`<span class="${['#b38a62','#805538','#d2b58c'].includes(c)?'wood':['apron','top'].includes(surface)?'stone':''}" style="background-color:${c}"></span>${K.shades[c]}`,c===p[surface]?'on':'')).join('')}</div>
    ${tabs({mdf:'МДФ',ldsp:'ЛДСП'},p.material,'material')}
    ${toggle('soft','Доводчики')+toggle('glass','Стеклянный верх')+toggle('handles','Ручки')}
    <h3>Фурнитура</h3>${tabs(hardwareNames,p.hardware,'hardware')}
    ${btn('tab:cost','Подобрать по бюджету','k-link')}`
}
function itemEditor(i){
  if(!i)return library()
  const t=i.type
  return `<h2 class="k-item-title">${K.catalog[t][0]}</h2>
    ${['base','drawers','sink','hob','dishwasher'].includes(t)?'<label class="k-field">Заменить модуль<select id="k-replace">'+['base','drawers','sink','hob','dishwasher'].map(v=>'<option value="'+v+'" '+(v===t?'selected':'')+'>'+K.catalog[v][0]+'</option>').join('')+'</select></label>':''}
    <div class="k-row">${(['corner','upperCorner'].includes(t)?'':ib('rotate','Повернуть'))+ib('copy','Дублировать')+ib('remove','Удалить')}</div>
    ${t==='upperCorner'?'<p>68 × 68 см · Перетащите в свободный угол.</p>':`<div class="k-grid">${field('iw','Ширина, см',i.w,20,260)}
      ${K.opening(i)?'':field('id','Глубина, см',i.d,20,160)}
      ${field('ix','Центр X, см',i.x,0,p.w,.5)+field('iy','Центр Y, см',i.y,0,p.d,.5)}
    </div>`}
    ${K.doors(i)?toggle('one','Доводчик',i.soft):''}
    ${t==='corner'?`${toggle('cornerSink','Мойка в углу 90°',i.cornerSink??false)}<p>Мойка ставится со смещением к внешнему углу. Внутри остаётся место для мусорного ведра и хранения.</p>`:''}
    ${t==='upper'||t==='fridge'||t==='tall'?`<h3>Открывание</h3>${tabs({left:'Петли слева',right:'Петли справа',...(t==='upper'?{lift:'Вверх'}:{})},i.lift?'lift':i.hinge||'left','hinge')}${i.lift?'<p>Складной подъёмник</p>':''}`:''}
    ${t==='sink'?tabs({rect:'Прямоугольная',round:'Круглая'},i.round?'round':'rect','bowl')+(p.items.some(o=>o.type==='corner'&&!o.cornerSink)?btn('sinkToCorner','Перенести мойку в угол 90°','k-border'):''):''}
    <p>${K.opening(i)?'Перетащите проём на любую стену.':'Перетаскивайте на плане. В 3D нажмите на дверцу, чтобы открыть её.'}</p>
    ${btn('tab:add','＋ Ещё модули','k-border')+btn('tab:finish','Выбрать отделку','k-link')}`
}
function cost(){
  const e=K.estimate(p)
  return `<h2>Бюджет и смета</h2>${field('budget','Сумма, ₽',p.budget||'',1,99999999)}
    ${btn('fit','Подобрать по бюджету','k-border')}
    <p>Демо-расчёт и ориентир стоимости, не оферта. Точную цену Дмитрий подтвердит после замера. Встроенная техника показана для примера и в расчёт не входит.</p>
    <h3>Состав проекта</h3>${e.items.map(i=>`<div class="k-line"><span>${i.name}</span><b>${money(i.price)} ₽</b></div>`).join('')||'Добавьте мебель для расчёта'}
    ${btn('lead','Отправить проект Дмитрию','k-link')}`
}
function ui(keep=false){
  const scroll=keep?content.scrollTop:0
  content.innerHTML=tab==='room'?room():tab==='add'?library():tab==='finish'?finish():tab==='cost'?cost():itemEditor(picked())
  content.scrollTop=scroll
  modal.querySelectorAll('.k-head [data-a^="view:"],.k-nav button').forEach(b=>b.classList.toggle('on',[mode,tab==='item'?'add':tab].includes(b.dataset.a.split(':')[1])))
  $('.k-sum strong').textContent=range(K.estimate(p))
  $('#k-next').textContent=mode==='plan'&&tab!=='cost'?'Смотреть в 3D':'Отправить заявку'
  $('#k-next').dataset.a=mode==='plan'&&tab!=='cost'?'view:scene':'lead'
  $('[data-a=undo]').disabled=!undo.length
  $('[data-a=redo]').disabled=!redo.length
  $('[data-a=light]').classList.toggle('on',p.light)
  $('[data-a=walk]').classList.toggle('on',walk==='walk')
  $('[data-a=gyro]').classList.toggle('on',walk==='gyro')
  hud()
}
function hud(){
  const walking=walk==='walk', gyro=walk==='gyro', full=modal.classList.contains('focus')
  const locked=!!document.pointerLockElement
  modal.classList.toggle('locked',locked)
  modal.classList.toggle('panorama',gyro)
  $('[data-a=walk]').innerHTML=icon('walk')+(walking?'Выйти из прогулки':'Прогулка')
  $('[data-a=gyro]').textContent=gyro?'Завершить обзор':'360° с места'
  $('[data-a=gyro]').title='Осмотреть кухню с одной точки'
  $('[data-a=walk]').title='Свободно ходить по кухне и открывать шкафы'
  $('[data-a=walk]').setAttribute('aria-pressed',walking)
  $('[data-a=gyro]').setAttribute('aria-pressed',gyro)
  $('[data-a=panel]').setAttribute('aria-expanded',!modal.classList.contains('slim'))
  const expand=$('[data-a=full]')
  expand.title=full?'Вернуться на страницу':'На весь экран'
  expand.setAttribute('aria-label',expand.title)
  expand.innerHTML=icon(full?'close':'full')
  const touch=matchMedia('(pointer:coarse)').matches
  $('.k-guide').textContent=gyro?'Осмотр с одной точки · '+(touch?'Поверните телефон или проведите пальцем':'Потяните мышью для обзора'):
    !walking?'':touch?'Джойстик — ходьба · Свайп — обзор':
    locked?'WASD — движение · E — действие · P или ПКМ — настройки · Esc — курсор':
    'Клик по кухне — обзор мышью · E — действие · P — настройки'
}
function syncScene(){
  if(mode==='plan'||!active)return
  try{
    if(!scene)scene=window.createKitchenScene($('#k-canvas'),{
      select:id=>{if(walk==='orbit')select(id)},message,
      light:()=>mutate(()=>{p.light=!p.light}),
      panel:()=>action('panel'),lock:hud,
      prompt:text=>{const el=$('.k-aim span');const next=text?'E  ·  '+text:'';if(el.textContent!==next)el.textContent=next},
      openCount:n=>{const b=$('[data-a=shut]');b.hidden=!n;b.textContent='Закрыть всё · '+n}
    })
    scene.update(p)
  }catch(err){
    console.error(err)
    mode='plan';modal.dataset.view='plan';tab='room';ui()
    message('Не удалось запустить 3D. Проверьте поддержку WebGL 2 в браузере.')
  }
}
function render(keep=false){
  if(!picked()&&tab==='item')tab='add'
  modal.dataset.view=mode
  draw();ui(keep);syncScene()
}
function orbit(){
  walk='orbit';scene?.mode('orbit')
  modal.classList.remove('focus','walking','panorama','slim')
}
function view(v){
  orbit();mode=v;tab=v==='plan'?'room':'finish';p.selected=null
  modal.classList.toggle('slim',v==='split'&&innerWidth<980)
  render()
}
function warning(label,text,act){
  showPop(label,`<p>${text}</p>${btn(act,label,'k-primary')}`)
}
function arrange(layout){
  if((layout==='island'&&Math.min(p.w,p.d)<300)||(layout==='u'&&p.w<240))return message(layout==='u'?'Для этой формы нужна длина от 240 см':'Для острова в этом примере нужны стороны от 300 см')
  mutate(()=>{K.arrange(p,layout);layer='base';resetZoom()})
}
function fit(){
  if(!p.budget){message('Введите бюджет');return}
  preview=K.fit(p)
  const e=K.estimate(preview),over=e.high>p.budget
  showPop(over?'Ближайший вариант':'В пределах бюджета',`<p>${K.layouts[preview.layout]||'Своя'} · ${range(e)}</p>
    ${over?`<p>Верхняя граница выше бюджета на ${money(e.high-p.budget)} ₽.</p>`:''}
    <p>${summary(preview)}</p>
    ${preview.layout!==p.layout?'<p>Будет заменена вся расстановка мебели. Можно отменить.</p>':''}
    ${btn('apply','Применить вариант','k-primary')}${btn('lead','Отправить текущий проект со своим бюджетом','k-link')}`)
}
function exportProject(){
  const q=clone(p)
  q.summary=summary(p)
  q.items.forEach(i=>i.name=K.catalog[i.type][0])
  q.selected=null
  return q
}
function save(){
  persist()
  showPop('Мой проект',`<p>${$('#saved').textContent==='Сохранено'?'Изменения автоматически сохраняются в этом браузере.':'Локальное сохранение недоступно.'} Скачайте проект, чтобы открыть его на другом устройстве.</p>
    ${btn('download','Скачать проект','k-primary')}
    <label class="k-link">Открыть файл проекта<input type="file" accept=".json" hidden></label>`)
  pop.querySelector('input').onchange=async e=>{
    const f=e.target.files[0];if(!f)return
    try{
      if(f.size>500000)throw Error()
      const q=JSON.parse(await f.text())
      q.budget??=0
      const num=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max
      if(!num(q.w,200,2000)||!num(q.d,200,2000)||!num(q.h,230,450)||!num(q.budget,0,99999999)||!Object.hasOwn(hardwareNames,q.hardware)||!['ldsp','mdf'].includes(q.material)||!Array.isArray(q.items)||q.items.length>300)throw Error()
      if(!Object.keys(surfaces).every(k=>typeof q[k]==='string'&&Object.hasOwn(K.shades,q[k]))||!(q.layout===''||Object.hasOwn(K.layouts,q.layout)))throw Error()
      if(!q.items.every(i=>typeof i.type==='string'&&Object.hasOwn(K.catalog,i.type)&&num(i.x,0,q.w)&&num(i.y,0,q.d)&&num(i.w,1,300)&&num(i.d,1,200)&&num(i.h,1,450)&&[0,90,180,270].includes(i.rot)))throw Error()
      const clean=K.initial()
      for(const k of Object.keys(clean))if(typeof q[k]===typeof clean[k]&&k!=='items')clean[k]=q[k]
      clean.floor='#ceb492';clean.selected=null;clean.custom=!!q.custom
      clean.items=q.items.map(i=>({...K.unit(clean,i.type,i.x,i.y,i.rot,i.w),d:i.d,h:i.h,soft:!!i.soft,lift:i.type==='upper'&&!!i.lift,hinge:i.hinge==='right'?'right':'left',round:!!i.round,cornerSink:i.type==='corner'&&!!i.cornerSink}))
      pop.close();mutate(()=>{p=clean;tab='room';resetZoom()});scene?.reset()
    }catch{message('Не удалось открыть файл проекта');pop.close()}
  }
}
function edit(i,values){
  const next={...i,...values}
  if(!K.position(p,next,next.x,next.y,false)){
    message('Не хватает места. Освободите участок на плане.');return false
  }
  Object.assign(i,next)
}
function changeSize(k,n){
  if(k==='h'){mutate(()=>{p.h=n});return}
  let {w,d}=p
  if(k==='area'){
    const a=n*10000
    w=Math.round(Math.max(200,a/1200,Math.min(1200,a/200,Math.sqrt(a*w/d))));d=Math.round(a/w)
  }else if(k==='w')w=n
  else d=n
  mutate(()=>{
    const old=clone(p)
    p.w=w;p.d=d
    const tooSmall=p.layout==='island'&&Math.min(w,d)<300||p.layout==='u'&&w<240
    if(!p.custom&&!tooSmall&&p.layout){
      K.arrange(p);resetZoom();return
    }
    for(const i of p.items){
      const b=K.box(i)
      K.position(p,i,i.x+(b.r===old.w?w-old.w:0),i.y+(b.b===old.d?d-old.d:0),false)
    }
    const invalid=p.items.some(i=>!K.valid(p,i))
    if(invalid||tooSmall){
      if(p.custom){
        p=old
        warning('Расставить заново','Модули не помещаются. Сбросить расстановку под новые размеры?','resize:'+w+','+d)
        return false
      }
      K.arrange(p,'straight');message('Для этих размеров выбрана прямая кухня')
    }
    resetZoom()
  })
}
content.onchange=e=>{
  const f=e.target,k=f.dataset.field
  if(f.id==='k-replace'){
    const i=picked()
    if(['sink','hob','dishwasher'].includes(f.value)&&(i.w<45||i.d<45)){
      message('Для техники выберите тумбу от 45 × 45 см');f.value=i.type;return
    }
    mutate(()=>{i.type=f.value;p.custom=true});return
  }
  if(!k)return
  let n=f.valueAsNumber
  if(!f.value&&k==='budget')n=0
  if(!Number.isFinite(n)||!f.validity.valid){
    message('Допустимо от '+f.min+' до '+f.max);ui(true);return
  }
  if(k==='budget'){p.budget=n;persist();return}
  if(k[0]==='i')mutate(()=>{p.custom=true;return edit(picked(),{[k.slice(1)]:n})})
  else changeSize(k,n)
}
function action(a,v){
  const i=picked()
  switch(a){
    case 'shut':scene?.closeAll?.();break
    case 'view':view(v);break
    case 'tab':tab=v;p.selected=null;render();break
    case 'layer':layer=v;p.selected=null;tab='room';render();break
    case 'undo':case 'redo':{
      const [from,to]=a==='undo'?[undo,redo]:[redo,undo]
      if(!from.length)return
      to.push(p);p=from.pop();persist();render();break
    }
    case 'layout':if(p.custom)warning('Применить планировку','Текущая расстановка будет заменена. Действие можно отменить.','arrange:'+v)
      else arrange(v);break
    case 'resize':case 'arrange':
      pop.close()
      mutate(()=>{
        if(a==='resize'){[p.w,p.d]=v.split(',').map(Number);v='straight'}
        if(v==='island'&&Math.min(p.w,p.d)<300||v==='u'&&p.w<240){message('Не хватает места');return false}
        K.arrange(p,v);layer='base';resetZoom()
      });break
    case 'clear':warning('Убрать все модули','Размеры комнаты сохранятся. Действие можно отменить.','empty');break
    case 'empty':pop.close();mutate(()=>{K.arrange(p,'');tab='add'});break
    case 'add':case 'copy':
      mutate(()=>{
        const obj=K.add(p,v||i.type,a==='copy'?i:null)
        if(!obj){message('Нет свободного места для модуля');return false}
        p.custom=true;layer=K.wall(obj)?'upper':'base';tab='item'
      },false);break
    case 'hinge':mutate(()=>{i.hinge=v==='right'?'right':'left';i.lift=v==='lift';p.custom=true});break
    case 'cornerSinkAdd':{
      const corner=p.items.find(o=>o.type==='corner'&&!o.cornerSink)
      if(!corner){message('Свободного углового модуля 90° нет. Добавьте его или выберите угловую планировку');break}
      p.selected=corner.id;tab='item'
      mutate(()=>{corner.cornerSink=true;p.custom=true})
      message('Мойка установлена в угловой модуль 90°');break
    }
    case 'sinkToCorner':{
      if(!i||i.type!=='sink')break
      const corner=p.items.find(o=>o.type==='corner'&&!o.cornerSink)
      if(!corner){message('Свободного углового модуля 90° нет');break}
      const sink=i;p.selected=corner.id;tab='item'
      mutate(()=>{p.items=p.items.filter(o=>o!==sink);corner.cornerSink=true;p.custom=true})
      message('Мойка перенесена в угловой модуль 90°');break
    }
    case 'bowl':mutate(()=>{i.round=v==='round';p.custom=true});break
    case 'rotate':if(i)mutate(()=>{p.custom=true;return edit(i,{rot:(i.rot+90)%360})});break
    case 'remove':if(i)mutate(()=>{p.items=p.items.filter(o=>o!==i);p.custom=true;p.selected=null;tab='add'},false);break
    case 'toggle':mutate(()=>{
      if(v==='cornerSink'){i.cornerSink=!i.cornerSink;p.custom=true}
      else if(v==='lift'){i.lift=!i.lift;p.custom=true}
      else if(v==='one'){p.custom=true;i.soft=!i.soft;p.soft=p.items.filter(K.doors).every(o=>o.soft)}
      else{p[v]=!p[v];if(v==='soft')p.items.forEach(o=>o.soft=p.soft)}
    });break
    case 'surface':surface=v;ui(true);break
    case 'material':case 'hardware':mutate(()=>{p[a]=v});break
    case 'color':mutate(()=>{p[surface]=v});break
    case 'light':mutate(()=>{p.light=!p.light});break
    case 'zoom':magnify(+v);break
    case 'panel':
      if(modal.classList.toggle('slim')){
        if(walk==='walk')scene?.capture?.()
      }else{
        scene?.release?.()
        if(walk!=='orbit'&&tab==='item'){tab='finish';ui()}
      }
      hud()
      break
    case 'full':
      if(modal.classList.contains('focus')){orbit();ui(true);syncScene()}
      else focusPlanner()
      break
    case 'walk':case 'gyro':
      if(walk===a)orbit()
      else{
        walk=a
        modal.classList.add('walking','focus','slim')
        scene.mode(a)
      }
      ui(true);break
    case 'sit':scene.sit();break
    case 'reset':scene.reset();break
    case 'fit':fit();break
    case 'apply':pop.close();mutate(()=>{p=preview;tab='finish'},false);if(mode==='plan')view('scene');message('Вариант применён · '+range(K.estimate(p)));break
    case 'close':if(pop.open)pop.close();else $('#k-tip').hidden=true;break
    case 'save':save();break
    case 'download':{
      const link=document.createElement('a')
      link.href=URL.createObjectURL(new Blob([JSON.stringify(exportProject())],{type:'application/json'}))
      link.download='Кухня-Авеню.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000);break
    }
    case 'lead':
      pop.close()
      window.openLead(exportProject(),K.estimate(p),scene?.projectShots?.()||[],{type:'kitchen',workId:null,title:'Кухня из 3D-планировщика'});break
  }
}
modal.onclick=e=>{
  const button=e.target.closest('[data-a]')
  if(button)action(...button.dataset.a.split(':'))
}
modal.addEventListener('wheel',e=>{
  if(e.target.closest('#k-pop'))return
  const contentBox=e.target.closest('.k-content')
  if(contentBox){
    const unit=e.deltaMode===1?18:e.deltaMode===2?contentBox.clientHeight:1
    contentBox.scrollTop+=e.deltaY*unit
  }
  e.preventDefault()
},{passive:false})
modal.onkeydown=e=>{
  if(pop.open||e.target.matches('input,select,textarea'))return
  if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();action('remove')}
  if((e.ctrlKey||e.metaKey)&&e.code==='KeyZ'){e.preventDefault();action(e.shiftKey?'redo':'undo')}
}
document.addEventListener('keydown',e=>{
  if(e.code==='Escape'&&!document.querySelector('dialog[open]')&&modal.classList.contains('focus')&&!document.pointerLockElement&&!scene?.justReleased?.()&&!e.repeat){
    orbit();ui(true)
  }
})
const compact=matchMedia('(max-width:980px)')
compact.addEventListener('change',e=>{
  if(e.matches&&mode==='split'){mode='scene';render(true)}
})
function activate(){
  if(active)return
  active=true;syncScene()
}
function focusPlanner(){
  activate()
  if(mode==='plan')view('scene')
  else orbit()
  modal.classList.add('focus')
  ui(true)
  syncScene()
}
new IntersectionObserver(([entry])=>{
  if(entry.isIntersecting)activate()
},{rootMargin:'350px 0px'}).observe(planner)
new IntersectionObserver(([entry])=>{
  document.body.classList.toggle('in-studio',entry.isIntersecting)
}).observe(planner)
window.openStudio=opts=>{
  activate()
  if(!modal.classList.contains('focus'))planner.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})
  if(opts&&opts.fullscreen)focusPlanner()
}
window.AVENU_PLANNER={open:window.openStudio,focus:focusPlanner,leave:()=>{orbit();ui(true);syncScene()}}
view(compact.matches?'scene':'split')
if(!$('#saved').textContent)persist()
if(openedProject)focusPlanner()
})()
