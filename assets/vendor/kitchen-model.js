// All dimensions in cm. Local +y is the front of a unit, rotation clockwise.
window.Kitchen = (() => {
  const catalog = {
    base:['Тумба',60,60,90,9800], drawers:['Ящики',60,60,90,12500],
    upper:['Верхний шкаф',60,35,80,7800],upperCorner:['Верхний угловой 90°',68,68,80,12600], corner:['Угловой модуль 90°',60,60,90,11800],
    tall:['Пенал с СВЧ',60,60,225,19900],fridge:['Холодильник',60,60,225,18500],
    hob:['Духовка и плита',60,60,90,10200],sink:['Мойка',60,60,90,11600],
    dishwasher:['Посудомойка',60,60,90,5600],island:['Остров',130,75,90,29500],
    bar:['Барная стойка',120,45,106,9800],table:['Стол',110,72,76,10800],
    chair:['Стул',45,46,87,3700],stool:['Барный стул',40,40,77,4300],
    lamp:['Подвес',30,30,70,2600],window:['Окно',135,10,125,0],door:['Дверь',85,10,210,0]
  }
  const layouts = {straight:'Прямая',corner:'Угловая',u:'П-образная',island:'С островом'}
  const shades = {'#403f3c':'Графит','#c5b7a7':'Кашемир','#eee9db':'Лён','#b38a62':'Дуб','#805538':'Орех','#969d84':'Шалфей','#d2b58c':'Ясень','#e3d6c3':'Травертин','#dcdcd7':'Мрамор','#424345':'Базальт','#a86650':'Глина','#203e3d':'Хвоя'}
  const initial = () => ({w:400,d:300,h:270,items:[],upper:'#b38a62',lower:'#403f3c',top:'#e3d6c3',apron:'#e3d6c3',floor:'#ceb492',light:true,soft:true,glass:false,handles:false,material:'mdf',hardware:'basic',layout:'corner',budget:0,selected:null})
  const uid=()=>Math.random().toString(36).slice(2,11)
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n))
  const opening=i=>['window','door'].includes(i.type)
  const wall=i=>['upper','upperCorner'].includes(i.type)
  const doors=i=>wall(i)||['base','drawers','tall','sink','fridge','island','corner'].includes(i.type)
  function unit(p,type,x,y,rot=0,w=catalog[type][1]){
    return {id:uid(),type,x,y,w,d:catalog[type][2],h:catalog[type][3],rot,soft:p.soft,lift:type==='upper',cornerSink:false}
  }
  function box(i){
    const [w,d]=i.rot%180?[i.d,i.w]:[i.w,i.d]
    return {x:i.x-w/2,y:i.y-d/2,r:i.x+w/2,b:i.y+d/2,w,d}
  }
  function overlap(a,b) {
    return a.x<b.r-.01&&a.r>b.x+.01&&a.y<b.b-.01&&a.b>b.y+.01
  }
  function conflict(a,b) {
    if(a.id===b.id||!overlap(box(a),box(b)))return false
    if(a.type==='lamp'||b.type==='lamp')return a.type===b.type
    if(a.type==='window'||b.type==='window')return ['window','door','upper','upperCorner','fridge','tall'].includes((a.type==='window'?b:a).type)
    if(wall(a)||wall(b))return ['upper','upperCorner','fridge','tall','door'].includes((wall(a)?b:a).type)
    return true
  }
  function position(p,i,x,y,snap=true){
    if(i.type==='corner'){
      const right=x>p.w/2
      i.rot=0;i.x=right?p.w-i.w/2:i.w/2;i.y=i.d/2
    }else if(i.type==='upperCorner'){
      const right=x>p.w/2,bottom=y>p.d/2
      i.rot=bottom?(right?180:270):(right?90:0)
      i.x=right?p.w-34:34;i.y=bottom?p.d-34:34
    }else if(opening(i)){
      const edges=[y,p.w-x,p.d-y,x]
      if(snap)i.rot=edges.indexOf(Math.min(...edges))*90
      const t=i.w/2
      i.x=i.rot%180?(i.rot===90?p.w:0):clamp(x,t,p.w-t)
      i.y=i.rot%180?clamp(y,t,p.d-t):(i.rot===0?0:p.d)
    }else{
      const {w,d}=box(i)
      i.x=clamp(x,w/2,p.w-w/2)
      i.y=clamp(y,d/2,p.d-d/2)
      if(snap){
        const xs=[w/2,p.w-w/2],ys=[d/2,p.d-d/2]
        for(const other of p.items){
          if(other.id===i.id||opening(other))continue
          const a=box(other)
          xs.push(a.x-w/2,a.r+w/2,a.x+w/2,a.r-w/2)
          ys.push(a.y-d/2,a.b+d/2,a.y+d/2,a.b-d/2)
        }
        const near=(values,n)=>values.reduce((v,k)=>Math.abs(k-n)<Math.min(5,Math.abs(v-n)+.0001)?k:v,n+5)
        const nx=near(xs,i.x),ny=near(ys,i.y)
        if(Math.abs(nx-i.x)<5)i.x=clamp(nx,w/2,p.w-w/2)
        if(Math.abs(ny-i.y)<5)i.y=clamp(ny,d/2,p.d-d/2)
      }
    }
    return valid(p,i)
  }
  function valid(p,i){
    const b=box(i)
    return b.w<=p.w && b.d<=p.d && !p.items.some(o=>conflict(i,o))
  }
  function add(p,type,copy){
    const i=copy?{...copy,id:uid()}:unit(p,type,0,0)
    const points=[]
    if(type==='corner'){
      points.push([p.w,0,0],[0,0,0])
    }else if(type==='upperCorner'){
      points.push([p.w,0,90],[0,0,0],[p.w,p.d,180],[0,p.d,270])
    }else if(type==='upper'){
      for(const rot of [0,90,270,180]){
        const end=rot%180?p.d:p.w
        for(let x=i.w/2;x<=end-i.w/2;x++){
          points.push([rot%180?(rot===90?p.w:0):x,rot%180?x:(rot===180?p.d:0),rot])
        }
      }
    }else if(opening(i)){
      for(const rot of [0,90,180,270]){
        const end=rot%180?p.d:p.w
        for(let a=end/2;a<end+i.w/2;a+=5)points.push([a,a,rot],[end-a,end-a,rot])
      }
    }else{
      const {w,d}=box(i)
      if(copy)points.push([i.x+w,i.y,i.rot],[i.x-w,i.y,i.rot])
      if(['lamp','table','island','chair','stool','bar'].includes(type))points.push([p.w/2,p.d/2,i.rot])
      if(type==='lamp')for(const o of p.items)if(['bar','table','island'].includes(o.type))points.unshift([o.x,o.y,0])
      for(const o of p.items)if(!opening(o))points.push([box(o).r+w/2,o.y,i.rot],[o.x,box(o).b+d/2,i.rot])
      for(let x=w/2;x<=p.w;x+=10)points.push([x,d/2,i.rot])
      for(let y=d/2;y<=p.d;y+=10)points.push([p.w-w/2,y,copy?i.rot:90],[w/2,y,copy?i.rot:270])
      for(let y=d/2;y<=p.d;y+=10)for(let x=w/2;x<=p.w;x+=10)points.push([x,y,i.rot])
    }
    for(const [x,y,r] of points){
      i.rot=r
      if(position(p,i,x,y,false)){
        p.items.push(i);p.selected=i.id;return i
      }
    }
  }
  function arrange(p,layout=p.layout){
    p.layout=layout;p.selected=null;p.items=[];p.custom=false
    const {w,d}=p
    const put=(...args)=>{const i=unit(p,...args);p.items.push(i);return i}
    if(!layout)return
    const right=layout==='corner'||layout==='u',left=layout==='u'
    if(right)put('corner',w-30,30)
    if(left)put('corner',30,30)
    const start=left?60:0
    const len=Math.min(left?w:360,w-start-(right?60:0))
    let used=0
    const top=(type,n)=>{
      const x=w-(right?60:0)-len+used+n/2
      put(type,x,30,0,n)
      used+=n
    }
    if(!left&&len>=180)top('fridge',60)
    if(!right)top('sink',60)
    const extra=len-used-60
    const count=Math.ceil(extra/85)
    for(let k=0;k<count;k++){
      if(k===Math.ceil(count/2))top('hob',60)
      top(k%2?'base':'drawers',Math.round((k+1)*extra/count)-Math.round(k*extra/count))
    }
    if(count<=1)top('hob',60)
    if(right){
      const size=d<220?120:Math.min(180,d-60)
      const sinkY=size>=160?150:90
      for(let y=60;y<60+size;){
        const n=Math.min(60,60+size-y)
        put(y+30===sinkY?'sink':y===60||sinkY===90&&y===120?'dishwasher':'base',w-30,y+n/2,90,n)
        y+=n
      }
      put('window',w,Math.max(138,sinkY),90,Math.min(122,2*(d-Math.max(138,sinkY))-10))
    }else put('window',w,d/2,90,Math.min(d-90,140))
    if(left){
      put('drawers',30,90,270)
      if(d>=260)put('base',30,150,270)
      const y=d>=260?210:150
      put('fridge',30,y,270).hinge='left'
      if(d>=260){
        put('upper',17.5,96,270,56).hinge='right'
        put('upper',17.5,152,270,56).lift=false
      }else put('upper',17.5,94,270,52).hinge='right'
    }
    if(left)put('upperCorner',34,34).hinge='right'
    if(right)put('upperCorner',w-34,34,90).hinge='left'
    const first=left?68:w-(right?60:0)-len+(len>=180?60:0)
    const last=w-(right?68:0),span=last-first
    const sections=Math.ceil(span/82)
    for(let k=0;k<sections;k++){
      const a=first+Math.round(k*span/sections),b=first+Math.round((k+1)*span/sections)
      const u=put('upper',(a+b)/2,17.5,0,b-a)
      u.lift=sections===1||k===Math.floor(sections/2)||b-a>=72&&k>0
      u.hinge=k<sections/2?'right':'left'
    }
    put('door',left?Math.min(w/2,130):65,d,180)
    if(layout==='island'){
      put('island',w/2,(d+60)/2)
      put('lamp',w/2,(d+60)/2)
      if(d>=350){put('stool',w/2-35,(d+60)/2+72,180);put('stool',w/2+35,(d+60)/2+72,180)}
    }
  }
  function estimate(p){
    const hardware={basic:1,hettich:1.13,blum:1.25}[p.hardware]
    const items=p.items.filter(i=>catalog[i.type][4]).map(i=>{
      const [name,w,,,cost]=catalog[i.type]
      const cabinet=!['lamp','chair','stool','table','bar'].includes(i.type)
      let price=cost*(.4+.6*i.w/w)
      if(i.type==='corner'&&i.cornerSink)price+=9600
      if(cabinet){
        price*=hardware*(p.material==='mdf'?1.11:.86)
        if(i.soft&&doors(i))price+=750
        if(wall(i))price+=(i.lift?1500:0)+(p.glass?2300:0)
        if(['#805538','#b38a62','#d2b58c'].includes(wall(i)?p.upper:p.lower))price*=1.05
        if(p.handles)price+=350
      }
      return {name:name+(i.type==='corner'&&i.cornerSink?' + мойка в углу':'')+' · '+i.w+' см',price:Math.round(price/100)*100}
    })
    const length=p.items.reduce((s,i)=>s+(['base','drawers','sink','hob','dishwasher','corner','island'].includes(i.type)?i.w:0),0)
    if(length)items.push({name:'Столешница и фартук',price:100*Math.round(length*((p.top==='#d2b58c'?15:32)+(p.apron==='#dcdcd7'?12:19))/100)})
    const total=items.reduce((s,x)=>s+x.price,0)
    return {items,total,low:Math.floor(total*.92/1000)*1000,high:Math.ceil(total*1.08/1000)*1000}
  }
  function fit(p){
    const variants=[]
    for(const layout of new Set([p.layout||'straight','straight'])){
      for(const material of ['mdf','ldsp'])for(const hardware of ['blum','hettich','basic'])for(const soft of [true,false]){
        const q=structuredClone(p)
        if(layout!==p.layout)arrange(q,layout)
        Object.assign(q,{material,hardware,soft})
        q.items.forEach(i=>i.soft=soft)
        if(estimate(q).high>q.budget){
          q.glass=false;q.handles=false;q.top='#d2b58c';q.apron='#dcdcd7'
          q.items.forEach(i=>i.lift=false)
        }
        variants.push(q)
      }
    }
    return variants.find(q=>estimate(q).high<=q.budget)||variants.sort((a,b)=>estimate(a).high-estimate(b).high)[0]
  }
  return {catalog,layouts,shades,initial,opening,doors,unit,box,position,valid,add,arrange,estimate,fit,wall}
})()



