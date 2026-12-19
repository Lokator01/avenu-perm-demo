/* Centimetres. Plan x,y -> world X,Z. Positive cabinet Z is the door side. */
window.createKitchenScene = function (host, callbacks = {}) {
  const T = window.THREE, canvas = document.createElement('canvas')
  let gl
  try {
    const context = canvas.getContext('webgl2', { antialias:true, preserveDrawingBuffer:true })
    if (!context) throw Error('WebGL2')
    gl = new T.WebGLRenderer({canvas, context, antialias:true, preserveDrawingBuffer:true})
  } catch {
    const note = document.createElement('p')
    note.textContent = 'Для 3D нужен WebGL 2. Проверьте аппаратное ускорение браузера. План кухни доступен и без 3D.'
    note.style.cssText = 'max-width:400px;margin:12% auto;padding:24px;line-height:1.6'
    host.append(note)
    const nothing = () => null
    return { update:nothing, resize:nothing, reset:nothing, mode:nothing, sit:nothing, snapshot:nothing, projectShots:()=>[], destroy:()=>note.remove() }
  }
  canvas.style.cssText='display:block;width:100%;height:100%;touch-action:none;position:absolute;inset:0;outline:none;cursor:grab'
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label','3D кухни. Проведите для осмотра, нажмите на шкаф, чтобы его открыть.')
  host.append(canvas)
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(54,1,.6,15000)
  scene.background = new T.Color(0xe9dfd1)
  const light = new T.HemisphereLight(0xfff9f2,0xdfb790,1.98)
  const sun = new T.DirectionalLight(0xffedcf,2.1)
  const fill = new T.DirectionalLight(0xfffdfa,.72)
  fill.position.set(-2,3,5)
  scene.add(light,sun,sun.target,fill)
  gl.shadowMap.enabled=true
  gl.shadowMap.type=T.PCFSoftShadowMap
  gl.shadowMap.autoUpdate=false
  sun.castShadow = true
  const touch=matchMedia('(pointer:coarse)').matches
  sun.shadow.mapSize.setScalar(touch?1024:2048)
  sun.shadow.normalBias = .3
  sun.shadow.bias = -.00022
  const V = T.Vector3, PI = Math.PI, rad=PI/180, clamp=T.MathUtils.clamp
  const controls = new AbortController()
  function on(el,evt,fn,opts={}) {el.addEventListener(evt,fn,{...opts,signal:controls.signal})}
  const out = s=>callbacks.message?.(s)
  let seed = 193542
  function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const textures = []
  function texture(w,h,paint) {
    const c=document.createElement('canvas')
    c.width=w;c.height=h
    paint(c.getContext('2d'),w,h)
    const t=new T.CanvasTexture(c)
    t.colorSpace=T.SRGBColorSpace
    t.wrapS=t.wrapT=T.RepeatWrapping
    t.anisotropy=Math.min(4,gl.capabilities.getMaxAnisotropy())
    textures.push(t)
    return t
  }
  // Seamless, band-limited value noise; grain follows the door's long axis.
  const grid=Float32Array.from({length:65536},()=>rnd()-.5)
  function noise(x,y) {
    let a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b
    u*=u*(3-2*u);v*=v*(3-2*v)
    const A=(a&255),B=((a+1)&255),C=(b&255)*256,D=((b+1)&255)*256
    return (grid[A+C]*(1-u)+grid[B+C]*u)*(1-v)+(grid[A+D]*(1-u)+grid[B+D]*u)*v
  }
  const wood = texture(512,512,(c,w,h)=>{
    const im=c.createImageData(w,h), data=im.data
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const n=x+5*noise(x/95,y/210)+2*noise(x/42,y/100)+3*Math.sin(y*.009+x*.006)
      const grain=38*noise(n/26,y/250)+28*noise(n/7,y/90)+30*noise(n/1.6,y/42)+12*noise(n,y/4)
      let k=218+grain+10*rnd()-25*Math.pow(Math.abs(Math.cos(n*.49)),18)
      const i=4*(y*w+x); data[i]=k;data[i+1]=k;data[i+2]=k;data[i+3]=255
    }
    c.putImageData(im,0,0)
  })
  const stone=texture(512,512,(c,w,h)=>{
    const im=c.createImageData(w,h),data=im.data
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const a=noise(x/60,y/36),b=noise(x/20,y/12),g=noise(x/5,y/2)
      const vein=Math.abs(noise(x/168+a*.14+b*.08,y/116+b*.09+g*.035)+.06*a+.015*rnd())
      const k=234+12*a+9*b+6*g+9*rnd()-38*Math.exp(-vein*90)-10*Math.exp(-vein*23)
      const i=4*(y*w+x);data[i]=k;data[i+1]=k;data[i+2]=k;data[i+3]=255
    }
    c.putImageData(im,0,0)
  })
  const floorTex=texture(1024,1024,(c,w,h)=>{
    c.fillStyle='#afa598';c.fillRect(0,0,w,h)
    for(let j=0;j<20;j++){
      const off=Math.floor(500*rnd())
      for(let i=-1;i<2;i++){
        c.save();c.translate(i*512+off,j*51.2+51);c.rotate(-PI/2);c.globalAlpha=.87
        c.drawImage(wood.image,Math.floor(rnd()*230),0,241,512,0,0,50.4,511)
        c.fillStyle='rgba(255,249,242,'+rnd()*.32+')';c.fillRect(0,0,50,511)
        c.restore()
      }
    }
  })
  // Panorama made once in atmospheric layers. Near foliage has individual limbs and leaves.
  const sky=texture(2048,1024,(c,w,h)=>{
    const fill=(x,y,a,b,col)=>{c.fillStyle=col;c.fillRect(x,y,a,b)}
    function path(points,col){
      c.fillStyle=col;c.beginPath()
      for(const [x,y] of points)c.lineTo(x,y)
      c.closePath();c.fill()
    }
    const sky=c.createLinearGradient(0,0,0,540)
    sky.addColorStop(0,'#76aada');sky.addColorStop(.61,'#bfdef5');sky.addColorStop(.98,'#fffae9')
    fill(0,0,w,h,sky)
    const clouds=c.getImageData(0,0,w,530)
    for(let y=0;y<530;y+=2)for(let x=0;x<w;x+=2){
      const k=Math.min(.91,Math.max(0,noise(x/240,y/65)+.72*noise(x/91,y/29)+.31*noise(x/27,y/13)+.14*noise(x/15,y/5)-.08))
      for(const j of [0,1,w,w+1])for(let n=0;n<3;n++){
        const idx=(x+w*y+j)*4+n
        clouds.data[idx]+=(255-clouds.data[idx])*k
      }
    }
    c.putImageData(clouds,0,0)
    for(let j=0;j<2;j++){
      const ridge=[[0,h]]
      for(let x=0;x<=w;x+=2)ridge.push([x,440+j*22+39*noise(x/202,j)+10*noise(x/44,j+13)+3*rnd()])
      path([...ridge,[w,h]],j?'#b8c5c6':'#d7e0e1')
    }
    function city(x,y,b,step,rows,paint){
      const ht=step*(rows+1),side=b*.26,r=step*.37
      fill(x,y,b,ht,paint);fill(x+b,y,side,ht,'#919596')
      fill(x,y-3,b+side,4,'#717c80');fill(x-2,y,b+side+4,2,'#ede7dc')
      fill(x+b*.5,y-step*.45,b*.25,step*.42,'#c9bfaf')
      fill(x+b*.11,y-step*.8,1,step*.8,'#7e7972')
      for(let j=0;j<rows;j++){
        const row=y+(j+.3)*step
        for(let l=x+r,t=0;l<x+b-step*.67;l+=step*.78,t++){
          const ch=t%4===0
          if(ch)fill(l-2,row-r*.25,r*1.72,step,'#544b411f')
          fill(l,row,r*1.13,r*1.52,'#fffaf1')
          fill(l+.4,row+.3,r,r*1.37,['#60717a','#748b96','#9caeb3','#616b73'][Math.floor(rnd()*4)])
          fill(l+r*.55,row,.7,r*1.35,'#d7d4c4')
          if(ch){
            fill(l-r*.42,row+r,r*1.88,r*.9,'#a29d91')
            fill(l-r*.42,row+r,r*1.88,1.3,'#fff7dd')
            fill(l-r*.42,row+r*1.9,r*1.88,2,'#6e6c63')
          }
        }
        fill(x+b+side*.4,row,side*.26,r*1.45,'#646f77')
      }
    }
    for(let x=0;x<w;){
      const b=30+rnd()*100
      city(x,380+rnd()*105,b,9,16,rnd()<.6?'#cec2b1':'#f3efe3')
      x+=b
    }
    fill(0,350,w,330,'#f3f5ef66')
    const colours=['#e5cbaf','#efe6cf','#ead6b9','#d0b499','#f1e7d4']
    for(let x=-80;x<w;){
      const b=108+rnd()*93
      city(x,420+rnd()*109,b,19,12,colours[Math.floor(rnd()*colours.length)])
      x+=b+28
    }
    fill(0,390,w,390,'#fff8e732')
    for(let x=-80;x<w;){
      const b=156+rnd()*143,y=562+rnd()*59
      city(x,y,b,34,10,colours[Math.floor(rnd()*colours.length)])
      path([[x-4,y],[x+36,y-36],[x+b-14,y-36],[x+b+8,y]],'#727f7c')
      path([[x+b+8,y],[x+b-14,y-36],[x+b*1.02,y-36],[x+b*1.26,y]],'#556468')
      fill(x+65,y-49,16,24,'#c49f82')
      fill(x+63,y-51,20,5,'#e1d7c6')
      x+=b*1.25
    }
    for(let i=0;i<198;i++){
      const x=w*rnd(),y=600+rnd()*480,r=22+rnd()*65,base=32+rnd()*21
      const hue=61+Math.round(rnd()*23)
      for(let j=0;j<80;j++){
        const a=PI*2*rnd(),radius=r*Math.sqrt(rnd()),dx=Math.cos(a)*radius,dy=Math.sin(a)*radius
        c.fillStyle='hsl('+hue+',33%,'+Math.round(base-dy/r*18+rnd()*14)+'%)'
        c.beginPath();c.arc(x+dx,y+dy,r*(.046+.175*rnd()),0,2*PI);c.fill()
      }
    }
    fill(0,360,w,h-360,'#fff8e427')
    function branch(x,y,ang,len,lvl){
      const x2=x+Math.sin(ang)*len,y2=y-Math.cos(ang)*len
      c.strokeStyle=lvl>2?'#665b44':'#7c794c'
      c.lineWidth=.85+lvl*lvl*.38
      c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+(x2-x)*.47+rnd()*len*.2,y-.5*len,x2,y2);c.stroke()
      if(lvl>0){
        for(const s of [-1,1])branch(x2,y2,ang+s*(.14+rnd()*.65),len*(.55+rnd()*.34),lvl-1)
      }else{
        const depth=rnd()*21
        for(let j=0;j<35;j++){
          const a=rnd()*PI*2,r=34*Math.sqrt(rnd()),dy=Math.sin(a)*r
          const tone=29+depth-dy*.4+rnd()*23
          c.fillStyle='hsla('+Math.round(51+rnd()*41)+',48%,'+Math.round(tone)+'%,.87)'
          c.beginPath();c.ellipse(x2+Math.cos(a)*r,y2+dy,1+rnd()*3,1+rnd()*5,a,0,PI*2);c.fill()
        }
      }
    }
    for(const [x,a,l] of [[80,.13,245],[615,-.24,164],[948,.24,137],[1450,-.29,221],[1770,.13,199],[1960,-.2,175]])branch(x,1070,a,l,7)
    const glow=c.createRadialGradient(1140,300,30,1140,300,820)
    glow.addColorStop(0,'#fff7d88a');glow.addColorStop(1,'#fffaf21a')
    fill(0,0,w,h,glow)
  })
  sky.wrapS=sky.wrapT=T.ClampToEdgeWrapping
  // Use world view direction in the local window frame.
  const viewOutside=new T.ShaderMaterial({
    uniforms:{panorama:{value:sky}},
    vertexShader:`
      varying vec3 ray;
      void main(){
        vec4 mv=modelViewMatrix*vec4(position,1.);
        ray=mv.xyz*mat3(modelViewMatrix);
        ray.xy/=vec2(length(modelViewMatrix[0].xyz),length(modelViewMatrix[1].xyz));
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      uniform sampler2D panorama;
      varying vec3 ray;
      void main(){
        vec3 dir=normalize(ray);
        vec2 screen=vec2(0.52+atan(dir.x,-dir.z)*0.32,0.5+asin(dir.y)*0.60);
        gl_FragColor=texture2D(panorama,screen);
        gl_FragColor.rgb*=1.24;
        #include <colorspace_fragment>
      }`
  })

  const fade = texture(128,128,(c,w,h)=>{
    const g=c.createRadialGradient(64,64,0,64,64,64)
    g.addColorStop(0,'#fff');g.addColorStop(.48,'#ffffffaa');g.addColorStop(1,'#ffffff00')
    c.fillStyle=g;c.fillRect(0,0,w,h)
  })
  const strip = texture(8,128,c=>{
    const g=c.createLinearGradient(0,0,0,128)
    g.addColorStop(0,'#fff');g.addColorStop(.25,'#ffffff70');g.addColorStop(1,'#ffffff00')
    c.fillStyle=g;c.fillRect(0,0,8,128)
  })
  const geos=new Map(), mats=new Map()
  mats.set('city',viewOutside)
  function geo(key,make) {
    if(!geos.has(key)) geos.set(key,make())
    return geos.get(key)
  }
  function mat(color,map=null,roughness=.76,metalness=0,extra={}) {
    const key=[color,map?.id,roughness,metalness,JSON.stringify(extra)].join('_')
    if(!mats.has(key)) mats.set(key,new T.MeshStandardMaterial({color,map,roughness,metalness,...extra}))
    return mats.get(key)
  }
  function flat(color,map=null,opacity=1,add=false){
    const key='flat'+[color,map?.id,opacity,add].join('_')
    if(!mats.has(key))mats.set(key,new T.MeshBasicMaterial({color,map,opacity,transparent:opacity<1,depthWrite:opacity===1,blending:add?T.AdditiveBlending:T.NormalBlending}))
    return mats.get(key)
  }
  const dark=mat('#1f1b18'),metal=mat('#b4b1a8',null,.27,.39),black=mat('#181817',null,.17,.22),white=mat('#faf9f2')
  const oak=mat('#d1a26d',wood),gold=mat('#ceaa73',null,.25,.36)
  const isWood = color => ['#b38a62','#805538','#d2b58c'].includes(color)
  const finish = (color,k=false) => {
    const map=isWood(color)?wood:k?stone:null
    return mat(new T.Color(color).multiplyScalar(map===wood?1.32:1.07).getHex(),map,.6)
  }
  function node(parent,x=0,y=0,z=0){
    const group=new T.Group();parent.add(group);group.position.set(x,y,z);return group
  }
  function mesh(parent,g,m,x,y,z,shadow=true){
    const o=new T.Mesh(g,m)
    parent.add(o);o.position.set(x,y,z)
    o.castShadow=shadow && !m.isMeshBasicMaterial
    o.receiveShadow=!m.isMeshBasicMaterial
    return o
  }
  function box(parent,x,y,z,w,h,d,m,shadow=true,bevel=0){
    const g=bevel?geo(['round',w,h,d,bevel].join(),()=>{
      const b=new T.BoxGeometry(w,h,d,3,3,3),pos=b.attributes.position,norm=b.attributes.normal,uv=b.attributes.uv
      const axis=[w/2,h/2,d/2]
      const r=Math.min(bevel,...axis)
      for(let i=0;i<pos.count;i++){
        const values=[pos.getX(i),pos.getY(i),pos.getZ(i)]
        const delta=values.map((v,j)=>Math.abs(v)>axis[j]*.8?Math.sign(v):0)
        const length=Math.hypot(...delta)||1
        const xyz=values.map((v,j)=>Math.sign(v)*(axis[j]-r)+r*delta[j]/length)
        const u=Math.abs(norm.getX(i))>.5?2:0, v=Math.abs(norm.getY(i))>.5?2:1
        uv.setXY(i,.5+xyz[u]/(axis[u]*2),.5+xyz[v]/(axis[v]*2))
        pos.setXYZ(i,...xyz)
        norm.setXYZ(i,...delta.map(v=>v/length))
      }
      return b
    }):geo('box',()=>new T.BoxGeometry())
    const obj=mesh(parent,g,m,x,y,z,shadow)
    if(!bevel)obj.scale.set(w,h,d)
    return obj
  }
  function cyl(parent,x,y,z,r,h,m,r2=r){
    const obj=mesh(parent,geo('c'+r2/r,()=>new T.CylinderGeometry(1,r2/r,1,24)),m,x,y,z)
    obj.scale.set(r,h,r);return obj
  }
  function ball(parent,x,y,z,rx,ry,rz,m){
    const o=mesh(parent,geo('sphere',()=>new T.SphereGeometry(1,14,10)),m,x,y,z)
    o.scale.set(rx,ry,rz);return o
  }
  function plane(parent,x,y,z,w,h,m,horizontal=false) {
    const o=mesh(parent,geo('quad',()=>new T.PlaneGeometry()),m,x,y,z,false)
    if(horizontal)o.rotation.x=-PI/2
    o.scale.set(w,h,1)
    o.raycast=()=>{}
    return o
  }
  function shade(parent,y,w,d,x=0,z=0,alpha=.42) {
    plane(parent,x,y,z,w*1.65,d*1.65,flat('#271606',fade,alpha),true)
  }
  let P,world,walls,solid=[],motions=[],offsets={},last='',pending=false
  const opened=new Set()
  const stopped=new Set()
  function closeAll(){
    stopped.clear()
    opened.clear()
    callbacks.openCount?.(0)
    redraw()
  }
  function door(parent,item,x,y,z,w,h,m,kind='swing',flip=1){
    const mid=kind==='fold'||kind==='down'
    const swing=kind==='swing'||kind==='down'
    const piv=node(parent,x-(mid?0:w*flip/2),y+(kind==='fold'?h/2:kind==='down'?-h/2:0),z+(swing?1:0))
    // A front can be opened independently, including each drawer and fridge section.
    const action=item.id+':'+motions.filter(m=>m.parent===item.id).length
    piv.userData.action=action
    const moving=node(piv,mid?0:w*flip/2,kind==='fold'?-h/2:kind==='down'?h/2:0)
    if(swing)moving.position.z=-1
    const glass=P.glass&&Kitchen.wall(item)
    const face=(g,c,h1)=>{
      if(kind==='down' && (item.type==='hob'||item.type==='tall')){
        // A glazed aperture through the door, with a second pane on the inner face.
        const rim=Math.min(5,w*.11), aperture=w-2*rim, paneHeight=h1-15
        for(const s of [-1,1])box(g,s*(w-rim)/2,c,0,rim,h1,2,m)
        box(g,0,c+h1/2-5,0,aperture,10,2,m)
        box(g,0,c-h1/2+2.5,0,aperture,5,2,m)
        const pane=mat('#33404a',null,.06,.24,{transparent:true,opacity:.48,depthWrite:false})
        box(g,0,c-2.5,.83,aperture,paneHeight,.28,pane,false)
        box(g,0,c-2.5,-.83,aperture,paneHeight,.28,pane,false)
      }else if(glass){
        for(const s of [-1,1]){
          box(g,s*(w/2-1.6),c,0,3.2,h1,2,m)
          box(g,0,c+s*(h1/2-1.6),0,w-6.4,3.2,2,m)
        }
        box(g,0,c,0,w-6.4,h1-6.4,.6,mat('#504b40',null,.08,.2,{transparent:true,opacity:.45,depthWrite:false}))
      }else {
        const front=box(g,0,c,0,w,h1,2,m,true,.29)
        if(m.map===wood){
          const base=front.geometry
          const tx=(item.x*.0053+item.y*.0031)%1
          front.geometry=geo('veneer'+base.id+'-'+Math.round(tx*23)+'-'+Math.sign(c),()=>{
            const clone=base.clone(),uv=clone.attributes.uv
            for(let j=0;j<uv.count;j++)uv.setXY(j,uv.getX(j)*.77+tx,uv.getY(j)*(kind==='fold'?.5:1)+(c>0?.5:0))
            return clone
          })
        }
      }
    }
    let lower
    if(kind==='fold'){
      face(moving,h/4,h/2-.44)
      lower=node(moving)
      face(lower,-h/4,h/2-.44)
      for(const s of [-1,1]) {
        cyl(moving,(w/2-2)*s,h*.24,-2,.75,h*.4,metal)
        cyl(lower,(w/2-2)*s,-h*.23,-2,.55,h*.4,metal)
      }
    }else face(moving,0,h)
    if(P.handles||kind==='down'){
      const gy=Kitchen.wall(item)?-h/2+6:h/2-6
      const len=Math.min(w*.67,kind==='down'?40:23),g=lower||moving
      box(g,0,gy,4,len,1.4,1.5,kind==='down'?metal:gold)
      for(const s of [-1,1])box(g,s*(len/2-1),gy,2.1,1.2,1.2,2.5,metal)
    }
    if(kind==='pull'){
      const depth=Math.min(48,item.d-7), span=w-4.4, height=h-4
      const bottom=-h/2+2, center=bottom+height/2
      box(moving,0,bottom+.7,-1-depth/2,span,1.4,depth,oak)
      box(moving,0,center+.7,-depth-.4,span,height-1.4,1.2,oak)
      for(const side of [-1,1]){
        box(moving,side*(span/2-.65),center+.7,-.4-depth/2,1.3,height-1.4,depth-1.2,metal)
        box(moving,side*(span/2+.24),bottom+2,-1-depth/2,.45,2,depth,dark)
      }
    }
    motions.push({id:action,parent:item.id,piv,soft:item.soft??P.soft,apply(t){
      if(kind==='pull')piv.position.z=z+40*t
      else if(kind==='fold'){piv.rotation.x=-1.38*t;lower.rotation.x=2.63*t}
      else if(kind==='down')piv.rotation.x=1.38*t
      else piv.rotation.y=-flip*t*1.46
    }})
    return moving
  }
  const centers=new Map()
  function crockery(g,x,y,z) {
    for(let i=0;i<3;i++) cyl(g,x,y+1+i*1.1,z,9,1.3,white,7)
    cyl(g,x,y+6,z,7,5,white,4)
  }
  function plant(g,x,y,z) {
    const pot=mat('#d4be9e',stone)
    ball(g,x,y+9,z,8,11,8,pot)
    cyl(g,x,y+18,z,4.2,5,pot,5)
    cyl(g,x,y+20.6,z,3.8,.4,dark)
    for(let i=0;i<7;i++){
      const branch=node(g,x,y+19,z)
      branch.rotation.order='YXZ'
      branch.rotation.y=i*2.4;branch.rotation.z=.1+i*.105
      const len=38-i*2.1
      cyl(branch,0,len/2,0,.17,len,mat('#534327'))
      for(let j=0;j<7;j++){
        const side=j%2?1:-1
        const leaf=ball(branch,side*2.5,len*(.44+j*.097),0,1.55,4.5,.44,mat(j%2?'#576236':'#828a4b'))
        leaf.rotation.z=-side*.86;leaf.rotation.y=i*.4;leaf.castShadow=false
      }
    }
  }
  function faucet(group,x,y,z) {
    cyl(group,x,y+11,z,1.38,22,metal)
    cyl(group,x,y+3,z,2.1,6,metal)
    cyl(group,x+2,y+5,z,1.48,5,metal).rotation.z=PI/2
    cyl(group,x+4,y+11,z,.55,13,metal)
    const ring=mesh(group,geo('spout',()=>new T.TorusGeometry(8,1.38,10,26,PI)),metal,x,y+22,z+8)
    ring.rotation.y=PI/2
    cyl(group,x,y+19,z+16,1.66,6,metal)
  }
  function sink(g,w,d,h,stoneTop,round){
    if(round){
      const r=Math.min(20,(w-5)/2,(d-10)/2)
      const counter=geo('roundSink'+w+':'+d,()=>{
        const outline=new T.Shape()
        outline.moveTo(-w/2,-d/2);outline.lineTo(-w/2,d/2)
        outline.lineTo(w/2,d/2);outline.lineTo(w/2,-d/2);outline.closePath()
        const cut=new T.Path()
        cut.absarc(0,0,r,0,2*PI,false);outline.holes.push(cut)
        const slab=new T.ExtrudeGeometry(outline,{depth:3.2,bevelEnabled:false,curveSegments:32})
        const uv=slab.attributes.uv
        for(let k=0;k<uv.count;k++)uv.setXY(k,.5+uv.getX(k)/w,.5+uv.getY(k)/d)
        return slab
      })
      mesh(g,counter,stoneTop,0,h-3.2,0).rotation.x=-PI/2
      const bowl=geo('bowl'+r,()=>new T.LatheGeometry([
        [0,-16],[r*.64,-16],[r*.79,-15.4],[r*.89,-13.6],[r-.65,-1],[r,-.15],
        [r+1.35,.02],[r+1.35,.35],[r,.5],[r-1,-.4],[r*.85,-13],[r*.76,-15],[0,-15.5]
      ].map(([x,y])=>new T.Vector2(x,y)),64))
      mesh(g,bowl,mat('#bcbab5',null,.28,.4,{side:T.DoubleSide}),0,h,0)
      cyl(g,0,h-15,0,Math.min(3,r*.6),.5,dark)
      cyl(g,0,h-14.65,0,Math.min(2.4,r*.5),.3,metal)
      faucet(g,0,h,-r-2.8)
      return
    }
    const sw=Math.min(46,w-7),sd=35,side=(w-sw)/2
    for(const s of [-1,1]){
      box(g,s*(w/2-side/2),h-1.6,0,side,3.2,d,stoneTop)
      box(g,0,h-1.6,s*(d/2-(d-sd)/4),sw,3.2,(d-sd)/2,stoneTop)
      box(g,s*(sw/2-.6),h-8,0,1.2,15,sd,metal)
      box(g,0,h-8,s*(sd/2-.6),sw,15,1.2,metal)
      box(g,s*(sw/2),h+.1,0,1.8,.2,sd+2,metal)
      box(g,0,h+.1,s*(sd/2),sw,.2,1.8,metal)
    }
    box(g,0,h-15,0,sw,1,sd,mat('#76736a',null,.41,.35))
    cyl(g,0,h-14,0,3,.4,dark)
    cyl(g,0,h-13.7,0,2.1,.3,metal)
    faucet(g,0,h,-sd/2-5)
  }
  const clockFace=texture(192,64,(ctx,w,h)=>{
    ctx.fillStyle='#141618';ctx.fillRect(0,0,w,h)
    ctx.font='bold 46px monospace';ctx.textAlign='center';ctx.fillStyle='#ffd2a1'
    ctx.fillText('12:00',w/2,49)
  })
  function oven(g,i,h,y,w,d,isTall) {
    const z=d/2-1.2
    const chamber=node(g,0,y-4,0)
    const inside=mat('#38393b',null,.33,.15),ch=h-8,span=w-8
    box(chamber,0,0,-d/2+3,w-4,ch,1.7,inside)
    for(const s of [-1,1]){
      box(chamber,s*(w/2-3),0,0,2,ch,d-6,black)
      box(chamber,0,s*(ch/2-1.1),0,span,2.2,d-6,inside)
    }
    if(isTall){
      cyl(chamber,0,-ch/2+3,0,Math.min(span,d-7)*.4,1.2,metal)
    }else{
      // Recessed convection fan, shelf rails, baking tray and wire rack.
      const rear=-d/2+4.4, radius=Math.min(9,span*.32)
      cyl(chamber,0,2,rear,radius,.9,black).rotation.x=PI/2
      for(const size of [.36,.63,.88]){
        const ring=geo('fan'+size,()=>new T.TorusGeometry(size,.024,5,32))
        mesh(chamber,ring,metal,0,2,rear+.54,false).scale.setScalar(radius)
      }
      for(const level of [-14,0,12]){
        for(const s of [-1,1])box(chamber,s*(span/2-.65),level,0,1.3,1,d-8,metal)
      }
      box(chamber,0,-12.7,0,span-.8,1.6,d-9,black,true,.5)
      for(let j=0;j<12;j++)box(chamber,(j/11-.5)*(span-1),.85,0,.4,.5,d-9,metal,false)
      for(const s of [-1,1])box(chamber,0,.85,s*(d/2-4.5),span-.5,.8,.8,metal)
    }
    door(g,i,0,y-4,z,w-.6,h-8.6,black,'down')
    box(g,0,y+h/2-4,z,w-.6,8,2,black)
    plane(g,0,y+h/2-4,z+1.14,Math.min(12,w*.37),4,flat('#ffffff',clockFace))
    for(const s of [-1,1]){
      cyl(g,s*w*.31,y+h/2-4,z+2,2.2,2.4,metal).rotation.x=PI/2
      box(g,s*w*.31,y+h/2-2.6,z+3.22,.19,1,.08,black)
    }
    if(!isTall){
      box(g,0,i.h+.55,0,w-4,1.1,d-11,black,true,.45)
      for(const s of [-1,1])for(const k of [-1,1]){
        const rr=mesh(g,geo('burner'+s*k,()=>new T.RingGeometry(s*k>0?9.8:7.8,s*k>0?10:8,40)),mat('#8c8a83'),s*w*.235,i.h+1.13,11*k)
        rr.rotation.x=-PI/2
      }
    }
  }
  function fridgeInterior(g,large,small,w,d,h){
    const glass=mat('#d4edff',null,.12,.08,{transparent:true,opacity:.43,depthWrite:false})
    const trim=mat('#cad8dc',null,.31,.15)
    const shelf=node(g,0,80,0)
    shelf.scale.set((w-4)/56,(h-80)/145,(d-6)/54)
    box(shelf,0,0,0,56,3,54,white)
    for(const s of [-1,1])box(shelf,s*27.4,72,0,1.2,142,54,white)
    box(shelf,0,140,-4,40,1.5,18,flat('#effaff'))
    for(const y of [28,56,84,112]){
      box(shelf,0,y,-6,53,.8,41,glass)
      box(shelf,0,y,14.7,53,1.5,1.5,trim)
    }
    box(shelf,0,14,-6,52,23,39,trim,true,1.7)
    box(shelf,0,14,14,51,21,.9,glass)
    box(shelf,0,23,15,49,1.8,1.5,white)
    for(const [x,color] of [[-16,'#748e62'],[-6,'#c38b35'],[4,'#a04d38']]){
      cyl(shelf,x,63,4,4,13,mat(color))
      cyl(shelf,x,70,4,4.2,1.5,gold)
      cyl(shelf,x,63,4,4.05,6,white)
    }
    crockery(shelf,11,84.6,-4)
    const racks=node(large,0,0,-1)
    racks.scale.copy(shelf.scale)
    for(const y of [-62,-20,18,52]){
      box(racks,1,y,-5,48,1.6,10,white)
      box(racks,1,y+5,-9.6,48,9,.8,glass)
      box(racks,1,y+9.5,-9.6,48,1,1,trim)
      for(const s of [-1,1])box(racks,1+s*23.5,y+5,-5,1,9,10,white)
    }
    for(const x of [-14,-5,4]){
      const shade=x===4?white:mat(x===-14?'#40604b':'#9a5837')
      cyl(racks,x,-52,-5,3.55,18,shade)
      cyl(racks,x,-41,-5,1.7,4,shade,3.55)
      cyl(racks,x,-37,-5,1.7,4,shade)
      cyl(racks,x,-34.5,-5,1.9,1.3,metal)
      cyl(racks,x,-51,-5,3.6,7,white)
    }
    const freezer=node(g)
    freezer.scale.set(shelf.scale.x,1,shelf.scale.z)
    for(const y of [23,45,67]){
      box(freezer,0,y,-2,53,20,47,trim,true,1)
      box(freezer,0,y,22.4,53,20,1.4,glass)
      box(freezer,0,y+7,23.5,49,2,1.3,white)
    }
    // Closed doors occlude the contents, so skip these draw calls.
    const reveal=(doorPanel,...parts)=>{
      const id=doorPanel.parent.userData.action
      const motion=motions.find(m=>m.id===id)
      const apply=motion.apply
      motion.apply=t=>{
        apply(t)
        for(const part of parts)part.visible=t>0
      }
    }
    reveal(large,shelf,racks)
    reveal(small,freezer)
  }
  function cabinet(g,i){
    const {w,d,h,type}=i, upper=type==='upper', tall=type==='tall',fridge=type==='fridge',island=type==='island'
    const counter=!upper&&!tall&&!fridge, base=upper?0:10, topH=counter?h-3.2:h
    const front=finish(upper?P.upper:P.lower), surface=finish(P.top,true)
    const z=d/2-1.05, bodyH=topH-base,mid=base+bodyH/2
    if(!upper){
      shade(g,.13,w,d)
      box(g,0,5,-2,w-.3,10,d-8,mat('#292521'))
      plane(g,0,.17,d/2+8,w,36,flat('#251712',strip,.78),true)
    }
    if(counter) {
      if(type==='sink')sink(g,w,d,h,surface,i.round)
      else box(g,0,h-1.6,0,w,3.2,d,surface)
      if(!['corner','island'].includes(type)) {
        box(g,0,h-1.6,d/2+.63,w,3.2,1.3,surface)
        plane(g,0,h-5,d/2+.02,w,4,flat('#160900',strip,.46))
      }
    }
    // A carcass with recessed shelves, sides and a rear panel.
    const liner=fridge?white:mat('#a18b71',wood)
    box(g,0,mid,-d/2+1,w-.04,bodyH,2,island?front:liner)
    for(const s of [-1,1]){
      box(g,s*(w/2-.91),mid,-.16,1.8,bodyH,d-3.98,front)
      if(type!=='sink'||s<0)box(g,0,mid+s*(bodyH/2-1),-1,w-.2,2,d-2.6,front)
    }
    if(type==='corner'){
      box(g,0,mid,0,w-.06,bodyH,d,front)
      return
    }
    if(!['hob','tall','sink','drawers','dishwasher','fridge'].includes(type)){
      const cnt=upper?2:1
      for(let j=1;j<=cnt;j++){
        const sy=base+bodyH*j/(cnt+1)
        box(g,0,sy,0,w-3.6,1.45,d-6,fridge?white:liner)
        if(upper&&j===1)crockery(g,0,sy+1,0)
      }
    }
    const panel=(start,end,kind,flip)=>door(g,i,0,(start+end)/2,z,w-.5,end-start-.55,front,kind,flip)
    if(tall){
      panel(base,98,'swing',1);panel(141,h,'swing',1)
      oven(g,i,43,119.5,w,d,true)
    }else if(fridge){
      box(g,0,80,d/2-3.1,w-4,2,1.8,dark)
      const sign=i.hinge==='right'?-1:1;const large=panel(80,topH,'swing',sign)
      const small=panel(base,80,'swing',sign)
      fridgeInterior(g,large,small,w,d,h)
      if(!P.handles)box(large,sign*(w/2-4),-23,2.6,1.65,46,3.25,metal,true,.56)
    }else if(type==='hob'){
      panel(base,topH-60,'pull');oven(g,i,60,topH-30,w,d,false)
    }else if(type==='dishwasher'){
      panel(base,topH-12,'down')
      box(g,0,topH-6,z+1,w-6,10,1.5,dark)
      box(g,0,topH-3.4,z+2.8,w-13,1.8,2.6,metal,true,.6)
      for(let k=0;k<4;k++)box(g,w*.22-k*5,topH-7.6,z+1.9,2.2,1.8,.7,flat(k===3?'#f3d18c':'#d7d4ca'))
      cyl(g,-w*.23,topH-7.6,z+2,1,1.1,flat('#8b9d87')).rotation.x=PI/2
    }else if(type==='drawers'){
      for(let j=1;j<=2;j++)box(g,0,base+j*bodyH/3,d/2-3.1,w-4,2,1.8,dark)
      for(let j=0;j<3;j++)panel(base+j*bodyH/3,base+(j+1)*bodyH/3,'pull')
    }else if(island||(!upper&&w>76)){
      for(const s of [-1,1])door(g,i,s*w/4,mid,z,w/2-.39,bodyH-.41,front,'swing',-s)
    }else panel(base,topH,upper&&i.lift?'fold':'swing',upper?(i.hinge==='right'?-1:1):i.rot===90?-1:1)
    if(upper){
      box(g,0,-.6,1,w-.15,1.2,1.2,P.light?flat('#ffedc5'):metal)
      if(P.light)plane(g,0,-27,-d/2+1.8,w,54,flat('#ffbc65',strip,.48,true))
      const hob=P.items.find(o=>o.type==='hob'&&o.rot===i.rot&&Math.abs((o.rot%180?o.y:o.x)-(i.rot%180?i.y:i.x))<(o.w+i.w)/2-4)
      if(hob)builtInHood(g,i,w,d)
    }
  }
  function angled(g,i){
    const front=finish(P.upper),liner=mat('#b69170',wood)
    const profile=new T.Shape()
    profile.moveTo(-34,-34);profile.lineTo(34,-34);profile.lineTo(34,1)
    profile.lineTo(1,34);profile.lineTo(-34,34);profile.closePath()
    const shelf=geo('cornerShelf',()=>new T.ExtrudeGeometry(profile,{depth:1.6,bevelEnabled:false}))
    for(const y of [0,26,52,78.4]){
      mesh(g,shelf,liner,0,y+1.6,0).rotation.x=Math.PI/2
    }
    box(g,0,40,-33,68,80,2,liner)
    box(g,-33,40,0,2,80,68,liner)
    box(g,33,40,-16.5,2,80,35,front)
    box(g,-16.5,40,33,35,80,2,front)
    crockery(g,-6,28,-6)
    const diagonal=node(g,18.3,40,18.3)
    diagonal.rotation.y=PI/4
    door(diagonal,i,0,0,0,45.4,79.4,front,'swing',i.hinge==='right'?-1:1)
  }
  function cornerSinkTop(g,i,topH,surface,sideDoorX){
    const {w,d}=i, sw=Math.min(40,w*.66), sd=Math.min(32,d*.54)
    const cx=sideDoorX*Math.min(9,w*.16), cz=Math.min(9,d*.17)
    const x0=cx-sw/2, x1=cx+sw/2, z0=cz-sd/2, z1=cz+sd/2
    const top=(a,b,c,e,y=topH-1.6,hh=3.2)=>{
      if(b-a>.02&&e-c>.02)box(g,(a+b)/2,y,(c+e)/2,b-a,hh,e-c,surface)
    }
    top(-w/2,x0,-d/2,d/2); top(x1,w/2,-d/2,d/2)
    top(x0,x1,-d/2,z0); top(x0,x1,z1,d/2)
    top(x0,x1,z0,z0+.8,topH-1.55,3.4); top(x0,x1,z1-.8,z1,topH-1.55,3.4)
    top(x0,x0+.8,z0,z1,topH-1.55,3.4); top(x1-.8,x1,z0,z1,topH-1.55,3.4)
    box(g,cx,topH-11,cz,sw-1.4,.8,sd-1.4,mat('#6e726d',null,.42,.34))
    box(g,cx,topH-13.4,cz,sw*.72,.8,sd*.72,mat('#7d817c',null,.34,.42))
    cyl(g,cx,topH-9,cz,3,.4,dark)
    cyl(g,cx,topH-8.6,cz,2.1,.3,metal)
    const fg=node(g,cx-sideDoorX*(sw/2+4),topH-1.6,cz-(sd/2+4))
    fg.rotation.y=Math.atan2(sideDoorX,1)
    faucet(fg,0,0,0)
  }
  function cornerUnit(g,i,upper){
    const {w,d,h}=i, top=upper?h:h, base=upper?0:10, mid=(base+top)/2
    const front=finish(upper?P.upper:P.lower), liner=mat('#a18b71',wood), surface=finish(P.top,true)
    const rx=Math.cos(i.rot*rad), rz=Math.sin(i.rot*rad)
    const sideDoorX=(rx*(P.w/2-i.x)+rz*(P.d/2-i.y))>=0?1:-1
    if(!upper)box(g,0,5,-1,w-.2,10,d-8,mat('#292521'))
    box(g,0,base+1,0,w-.2,2,d-2,liner)
    box(g,0,mid,-d/2+1,w-.2,top-base,2,liner)
    box(g,-sideDoorX*(w/2-1),mid,0,2,top-base,d-2,liner)
    if(upper)box(g,0,top-1,0,w-.2,2,d-2,liner)
    if(i.cornerSink&&!upper){
      box(g,0,base+20,0,w-4,1.4,d-4,liner)
      const bin=node(g,-sideDoorX*w*.2,base+17,-d*.16)
      cyl(bin,0,0,0,w*.12,28,mat('#80847e',null,.5,.2))
      cyl(bin,0,14.4,0,w*.13,1.6,mat('#4e514d',null,.5,.25))
      cyl(bin,0,16,0,2,.8,metal)
    }else{
      for(const fy of [base+(top-base)*.34,base+(top-base)*.67])box(g,0,fy,0,w-5,1.4,d-5,liner)
    }
    if(upper){
      box(g,0,top-1.8,1,w-10,1.2,1.2,P.light?flat('#ffe5ae'):metal)
      crockery(g,-sideDoorX*w*.18,base+2.8,-d*.2)
    }else{
      if(i.cornerSink)cornerSinkTop(g,i,top,surface,sideDoorX)
      else box(g,0,top-1.6,0,w,3.2,d,surface)
      if(!i.cornerSink){
        box(g,0,top-1.6,d/2+.63,w,3.2,1.3,surface)
        box(g,sideDoorX*(w/2+.63),top-1.6,0,1.3,3.2,d,surface)
      }
    }
    const dh=top-base-.6, py=(base+top)/2
    door(g,i,0,py,d/2-1.05,w-4,dh,front,'swing',sideDoorX)
    const side=node(g,sideDoorX*(w/2-1.05),py,0)
    side.rotation.y=sideDoorX*PI/2
    door(side,i,0,0,0,d-4,dh,front,'swing',-sideDoorX)
  }
  // Slim extractor built into the bottom of the wall cabinet above the hob.
  function builtInHood(g,i,w,d){
    const steel=mat('#b5b7b0',null,.3,.4), dark=mat('#2d302d',null,.5,.2)
    box(g,0,-1.7,d/2+1.2,w-6,4.2,d+1.4,steel,true,1.1)
    box(g,0,-4.7,d/2+1.8,w-9,1.5,Math.min(25,d+2),steel,true,.6)
    for(const s of [-1,1])box(g,s*w*.2,-5.55,d/2-1, w*.28,.7,Math.min(17,d-12),dark)
    box(g,0,-5.4,d/2+9,w-20,.35,1.6,flat('#fff0c3'))
    box(g,0,-2.4,d/2+3.1,w-18,2.5,.8,dark)
    for(const x of [-10,0,10])cyl(g,x,-2.4,d/2+3.6,.55,.24,metal).rotation.x=PI/2
  }
  function item(i){
    const {x,y,h,w,d,type,rot}=i
    const elevated=Kitchen.wall(i)?145:type==='lamp'?P.h-h:0
    const g=node(world,x,elevated,y);g.rotation.y=-rot*rad
    g.userData.uid=i.id;centers.set(i.id,g)
    if(type==='upperCorner'){cornerUnit(g,i,true);return}
    if(!['lamp','upper'].includes(type))solid.push(Kitchen.box(i))
    if(type==='corner'){cornerUnit(g,i,false);return}
    if(type==='lamp'){
      // Sculpted spun metal shade, brass collar and a recessed opal diffuser.
      const shadeHeight=Math.min(19,h*.53)
      const profile=geo('spun',()=>new T.LatheGeometry([
        [0,.9],[.16,.9],[.17,.77],[.23,.7],[.43,.65],[.63,.56],[.79,.44],
        [.91,.32],[.975,.19],[1,.06],[1,0],[.97,0],[.97,.055],[.95,.13],[0,.13]
      ].map(([x,y])=>new T.Vector2(x,y)),48))
      const metalShade=mesh(g,profile,mat('#2a2926',null,.34,.18,{side:T.DoubleSide}),0,2,0,false)
      metalShade.scale.set(w/2,shadeHeight,w/2)
      const neck=2+shadeHeight*.9
      cyl(g,0,h-1,0,5,2,dark)
      cyl(g,0,h-2,0,4.7,.34,gold)
      cyl(g,0,(h+neck)/2,0,.27,h-neck,dark)
      cyl(g,0,neck,0,w*.081,4,gold)
      cyl(g,0,neck+2.25,0,1.3,1,dark)
      cyl(g,0,2.1,0,w*.501,.58,gold)
      ball(g,0,2.16,0,w*.464,2.15,w*.464,P.light?flat('#fff5cc'):white)
      g.traverse(o=>{o.castShadow=false;o.receiveShadow=false})
      if(P.light){
        const lamp=new T.SpotLight(0xffdba6,15100,275,.89,.73,2)
        lamp.position.set(0,0,0);lamp.target.position.set(0,-100,0)
        g.add(lamp,lamp.target)
      }
    }else if(type==='bar'||type==='table'){
      const bar=type==='bar'
      shade(g,.16,w,d)
      box(g,0,h-2,0,w,4,d,bar?finish(P.top,true):oak,true,1.2)
      for(const s of [-1,1]){
        if(bar)box(g,s*(w/2-7),h/2-2,0,5,h-4,d-4,finish(P.lower))
        else for(const k of [-1,1])cyl(g,s*(w/2-9),h/2-2,k*(d/2-8),3.7,h-4,oak,2.55)
      }
      if(!bar)plant(g,0,h,0)
    }else if(['chair','stool'].includes(type)){
      const chair=type==='chair',seat=chair?46:h
      shade(g,.14,w,d)
      for(const s of [-1,1])for(const k of [-1,1]){
        const leg=cyl(g,s*w*.355,seat/2-1,k*d*.36,2,seat-2,oak,1.4)
        leg.rotation.z=s*.07;leg.rotation.x=-k*.07
      }
      box(g,0,seat-3,0,w,6,d,mat('#c9b392'),true,2.7)
      if(chair){
        for(const s of [-1,1])cyl(g,s*w*.41,(seat+h)/2,-d*.43,2.3,h-seat,oak)
        box(g,0,h-7,-d*.43,w,14,4,oak,true,1.8)
      }else box(g,0,23,15,w*.78,3,3,oak)
    }else{
      // A scribed filler keeps projecting pulls outside the perpendicular run.
      const cs=Math.round(Math.cos(rot*rad)),sn=Math.round(Math.sin(rot*rad))
      let a=0,b=0
      if(w>42&&['drawers','base','hob','dishwasher','sink','upper'].includes(type)){
        for(const other of P.items){
          const upper=type==='upper'
          if(upper?!['fridge','tall','upperCorner'].includes(other.type):other.type!=='corner')continue
          const dx=other.x-x,dy=other.y-y
          const along=cs*dx+sn*dy,cross=-sn*dx+cs*dy
          if(Math.abs(cross)>25||Math.abs(Math.abs(along)-w/2-(other.type==='upperCorner'?34:30))>.1)continue
          if(along<0)a=6;else b=6
        }
      }
      if(type==='fridge'&&w>=54){
        const edge=Kitchen.box(i)
        if((rot===0&&edge.x===0)||(rot===270&&edge.b===P.d))a=6
        if((rot===0&&edge.r===P.w)||(rot===90&&edge.b===P.d))b=6
      }
      if(a||b){
        const upper=type==='upper'
        for(const [side,gap] of [[-1,a],[1,b]])if(gap){
          const center=side*(w-gap)/2
          if(type==='fridge'){box(g,center,h/2,0,gap,h,d,finish(P.lower));continue}
          box(g,center,upper?h/2:48.4,0,gap,upper?h:76.8,d,finish(upper?P.upper:P.lower))
          if(!upper){
            box(g,center,h-1.6,0,gap,3.2,d,finish(P.top,true))
            box(g,center,5,-2,gap,10,d-8,mat('#292521'))
          }
        }
        cabinet(node(g,(a-b)/2),{...i,w:w-a-b})
      }else cabinet(g,i)
    }
  }
  function makeWall(index,x,y,length) {
    const wall=node(world,x,0,y)
    wall.rotation.y=-index*PI/2
    const plaster=mat('#f2ece1')
    const coordinate = i=>[i.x,i.y,P.w-i.x,P.d-i.y][index]
    const normal = i=>[i.y,P.w-i.x,P.d-i.y,i.x][index]
    const openings=P.items.filter(i=>['window','door'].includes(i.type)&&i.rot===index*90).sort((a,b)=>coordinate(a)-coordinate(b))
    const segment=(a,b,y0,y1)=>{
      if(b<=a||y1<=y0)return
      box(wall,(a+b)/2,(y0+y1)/2,-5,b-a,y1-y0,10,plaster,false)
      if(y0===0){
        box(wall,(a+b)/2,4,.65,b-a,8,1.3,white,false)
        plane(wall,(a+b)/2,.1,12,b-a,24,flat('#251712',strip,.21),true)
      }
      if(y1===P.h)plane(wall,(a+b)/2,P.h-16,.12,b-a,32,flat('#4c3522',strip,.13))
    }
    let prev=0
    for(const i of openings){
      const offset=coordinate(i)
      const win=i.type==='window',bottom=win?100:0
      const {w}=i,h=Math.min(i.h,P.h-bottom-2)
      segment(prev,offset-w/2,0,P.h)
      segment(offset-w/2,offset+w/2,0,bottom)
      segment(offset-w/2,offset+w/2,bottom+h,P.h)
      prev=offset+w/2
      const g=node(wall,offset,bottom,0)
      g.userData.uid=i.id;centers.set(i.id,g)
      const frame=win?white:mat('#f8ece0')
      box(g,0,h,-2,w+8,5,10,frame,false)
      for(const s of [-1,1])box(g,s*w/2,h/2,-2,6,h,10,frame,false)
      if(win){
        box(g,0,-1,0,w+8,3,17,white,false)
        box(g,0,h/2,-3,5,h,7,frame,false)
        plane(g,0,h/2,-9,w,h,viewOutside)
        for(const s of [-1,1]){
          box(g,s*4.5,h*.47,1,1.1,10,3,metal,false)
          box(g,s*w*.25,h*.5,0,w*.5-5,h-3,.12,mat('#fffce7',null,.08,.23,{transparent:true,opacity:.08,depthWrite:false}),false)
        }
        // soft folded roman blind
        for(let j=0;j<3;j++)box(g,0,h-j*4+4,j+2,w+12,9,3,mat('#d7c6af'),false,1.4)
      }else{
        box(g,0,h/2,-3,w-6,h-1,4,frame,false)
        box(g,w/2-14,h*.47,2,13,1.8,2,dark,false)
        box(g,w/2-8,h*.47,.45,2,3,4,dark,false)
        const spot=offset+w/2+14<length?offset+w/2+14:offset-w/2-14
        if(spot>5){
          const toggle=node(wall,spot,103,.8)
          toggle.userData.switch=true
          box(toggle,0,0,0,10,10,1.4,white,false,.46)
          box(toggle,0,0,.8,6.6,6.6,1,mat('#ccc7bf'),false,.36).rotation.x=P.light?.14:-.14
          box(toggle,0,1.2,1.4,2,.48,.12,flat(P.light?'#ffcd72':'#636363'),false)
        }
      }
    }
    segment(prev,length,0,P.h)
    // Only splash surfaces touching real worktops. Break below every window.
    const bottom=P.items.filter(i=>['sink','hob','drawers','base','corner','dishwasher'].includes(i.type)&&
      (i.type==='corner'||i.rot===index*90)&&normal(i)<=i.d/2+1)
    const strips=bottom.map(i=>[coordinate(i)-i.w/2,coordinate(i)+i.w/2]).sort((a,b)=>a[0]-b[0])
    const combined=[]
    for(const [a,b] of strips){
      const e=combined.at(-1)
      if(e&&e[1]>=a-.1)e[1]=Math.max(e[1],b)
      else combined.push([a,b])
    }
    const backsplash=finish(P.apron,true)
    for(const [start,end] of combined){
      const cuts=[start,end,...openings.flatMap(i=>[coordinate(i)-i.w/2,coordinate(i)+i.w/2]).filter(v=>v>start&&v<end)].sort((a,b)=>a-b)
      for(let j=0;j<cuts.length-1;j++){
        const a=cuts[j],b=cuts[j+1],m=(a+b)/2
        const short=openings.some(i=>Math.abs(coordinate(i)-m)<i.w/2)
        const bh=short?9:55
        box(wall,m,90+bh/2,.83,b-a,bh,1.5,backsplash,false)
        const shadow=plane(wall,m,90+bh*.25,1.62,b-a,bh*.5,flat('#291805',strip,.2))
        shadow.rotation.z=PI
      }
    }
    if(bottom.some(i=>i.type==='corner')&&index===0){
      const nr=bottom.find(i=>i.type==='corner')
      if(nr.w>=48){
        plant(wall,coordinate(nr),90,30)
        shade(wall,90.13,30,29,coordinate(nr),30,.55)
      }
    }
    const counter=bottom.find(i=>['base','drawers'].includes(i.type)&&i.w>=42)
    if(index===0&&counter){
      const cx=coordinate(counter)-8
      for(const s of [-1,1]){
        const ht=s===1?10:17
        cyl(wall,cx+7*s,90+ht/2,12,5,ht,white)
        cyl(wall,cx+7*s,91+ht,12,5,2,oak)
      }
      shade(wall,90.13,32,21,cx,12,.28)
      const jug=node(wall,cx+22,90,20)
      cyl(jug,7,8,0,5,16,mat('#e2d3bb',stone))
      for(let i=0;i<3;i++){
        const spoon=node(jug,7,12,0)
        spoon.rotation.z=(i-1)*.39
        cyl(spoon,0,7,0,.67,17,oak)
        ball(spoon,0,16,0,2.4,4,.7,oak)
      }
    }
    return wall
  }
  // Invisible solar mask stays in place even when a wall is cut away for orbit.
  function daylight(win,w,d,h) {
    sun.intensity=win?3.25:0
    if(!win)return
    const side=win.rot/90,length=side%2?d:w
    const pos=i=>[i.x,i.y,w-i.x,d-i.y][side]
    const mask=node(world,[0,w,w,0][side],0,[0,0,d,d][side])
    mask.rotation.y=-win.rot*rad
    const m=mat('#010101',null,1,0,{colorWrite:false,depthWrite:false,side:T.DoubleSide})
    const block=(x0,x1,y0,y1)=>{
      if(x1>x0&&y1>y0)box(mask,(x0+x1)/2,(y0+y1)/2,-2,x1-x0,y1-y0,.8,m).raycast=()=>{}
    }
    const top=5*(w+d+h)
    let begin=-top
    for(const i of P.items.filter(i=>i.type==='window'&&i.rot===win.rot).sort((a,b)=>pos(a)-pos(b))){
      const x=pos(i),a=x-i.w/2+3,b=x+i.w/2-3
      block(begin,a,-1,top);block(a,b,-1,100);block(a,b,100+i.h-9,top)
      block(x-2.7,x+2.7,100,100+i.h)
      begin=b
    }
    block(begin,top,-1,top)
    // Broad bounced light around the opening, independent of sun shadows.
    const soft=new T.PointLight(0xfff9ec,13900,450,2)
    soft.position.set(pos(win),175,6);mask.add(soft)
  }
  let ceiling
  function build() {
    if(world)scene.remove(world)
    world=node(scene);motions=[];solid=[];centers.clear()
    const {w,d,h}=P
    floorTex.repeat.set(w/390,d/390)
    box(world,w/2,-4,d/2,w+1,8,d+1,mat(new T.Color(P.floor).multiplyScalar(1.23).getHex(),floorTex),false)
    ceiling=node(world,w/2,h,d/2)
    box(ceiling,0,3,0,w,6,d,mat('#fffaf1'),false)
    for(let i=-1;i<2;i++) for(const s of [-1,1]){
      cyl(ceiling,i*w*.29,-.25,s*d*.26,5.6,.5,white)
      cyl(ceiling,i*w*.29,-.52,s*d*.26,4.7,.15,P.light?flat('#ffefce'):metal)
    }
    ceiling.traverse(o=>{o.castShadow=false;o.receiveShadow=false})
    walls=[makeWall(0,0,0,w),makeWall(1,w,0,d),makeWall(2,w,d,w),makeWall(3,0,d,d)]
    P.items.filter(i=>!['window','door'].includes(i.type)).forEach(item)
    const win=P.items.find(i=>i.type==='window')
    daylight(win,w,d,h)
    const yaw=win?.rot*rad||0
    const m=Math.max(w,d)
    const angle=win&&[win.x,win.y,w-win.x,d-win.y][win.rot/90]>(win.rot%180?d:w)*.5?-.28:.28
    sun.position.set(w/2+Math.sin(yaw)*m-Math.cos(yaw)*m*angle,h/2+m*.73,d/2-Math.cos(yaw)*m-Math.sin(yaw)*m*angle)
    sun.target.position.set(w/2,h*.46,d/2)
    const sc=sun.shadow.camera
    Object.assign(sc,{left:-m*.89,right:m*.89,top:m*.89,bottom:-m*.89,near:.5,far:m*4})
    sc.updateProjectionMatrix()
    light.intensity=P.light?1.98:1.36
    fill.intensity=P.light?.92:.63
    if(P.light){
      // Warm cove lighting over the worktop.
      const uppers=P.items.filter(i=>i.type==='upper'&&i.rot===0)
      if(uppers.length){
        const arr=uppers.sort((a,b)=>a.x-b.x)
        const start=arr[0].x-arr[0].w/2,end=arr.at(-1).x+arr.at(-1).w/2
        const count=Math.min(3,Math.max(1,Math.round((end-start)/94)))
        for(let i=0;i<count;i++){
          const led=new T.PointLight(0xffcf8d,1310,125,2)
          world.add(led);led.position.set(start+(end-start)*(i+.5)/count,138,29)
        }
      }
    }
    gl.shadowMap.needsUpdate=true
  }
  let view='orbit',home=true,dist=300,az=-.32,el=.145
  const target=new V(),walker=new V(),eye=new V(),direction=new V()
  let walkYaw=0,walkPitch=-.08,transition=null,seated=null,gyroBase=null
  const keys=new Set(), touchMove={x:0,y:0}
  const joystick=document.createElement('div')
  joystick.style.cssText='display:none;position:absolute;z-index:2;bottom:15%;left:5%;width:82px;height:82px;border:1px solid #fff9;border-radius:50%;background:#2725234f;touch-action:none;cursor:grab'
  joystick.setAttribute('aria-label','Перемещение по комнате')
  const stick=document.createElement('span')
  stick.style.cssText='pointer-events:none;position:absolute;inset:23px;background:#fff9ec;border-radius:50%;box-shadow:0 2px 6px #0002'
  joystick.append(stick);host.append(joystick)
  function startOrbit(){
    const {w,d}=P
    const front=P.items.filter(i=>i.rot===0&&i.y<=35&&!['window','door'].includes(i.type))
    const x0=front.length?Math.min(...front.map(i=>i.x-i.w/2)):0
    const x1=front.length?Math.max(...front.map(i=>i.x+i.w/2)):w
    const hasSide=P.items.some(i=>i.rot===90&&i.type!=='window'&&i.type!=='door')
    const island=P.items.some(i=>i.type==='island')
    az=hasSide?-.355:-.12
    el=island?.215:.142
    target.set((x0+x1)/2+(hasSide?.055:.01)*(x1-x0),113,island?d*.35:hasSide?64:44)
    dist=Math.max(270,(x1-x0)*1.265/camera.aspect,island?d*.94:0)
    if(camera.aspect<.82)dist=Math.min(dist,512)
    home=true
  }
  function resize(){
    const w=host.clientWidth,h=host.clientHeight
    if(!w||!h)return
    gl.setPixelRatio(Math.min(touch?1.45:1.75,devicePixelRatio||1,Math.sqrt(2350000/(w*h))))
    gl.setSize(w,h,false)
    camera.aspect=w/h
    if(P&&home&&view==='orbit')startOrbit()
    redraw()
  }
  function perspective(){
    if(view==='orbit'){
      camera.position.set(Math.sin(az)*Math.cos(el)*dist,Math.sin(el)*dist,Math.cos(az)*Math.cos(el)*dist).add(target)
      camera.lookAt(target)
      camera.fov=52
    }else{
      camera.position.copy(eye)
      camera.rotation.order='YXZ'
      camera.rotation.set(walkPitch,-walkYaw,0)
      camera.fov=74
    }
    camera.updateProjectionMatrix()
    const {x,y,z}=camera.position
    const visible=[z>2,x<P.w-2,z<P.d-2,x>2]
    walls.forEach((g,i)=>g.visible=visible[i])
    ceiling.visible=y<P.h-4&&visible.every(Boolean)
  }
  function collides(x,z) {
    return x<14||z<14||x>P.w-14||z>P.d-14||solid.some(b=>x>b.x-13&&x<b.r+13&&z>b.y-13&&z<b.b+13)
  }
  function spawnPoint() {
    const {w,d}=P
    for(const z of [.82,.68,.53,.39])for(const x of [.43,.52,.33,.72,.23,.81]){
      if(!collides(w*x,d*z))return new V(w*x,158,d*z)
    }
    for(let z=d-17;z>=17;z-=16)for(let x=17;x<=w-17;x+=16)if(!collides(x,z))return new V(x,158,z)
    return new V(w/2,158,d/2)
  }
  function toggleJoystick(){
    joystick.style.display=view==='walk'&&!seated&&(touch||navigator.maxTouchPoints)?'block':'none'
  }
  function clearMove(){
    keys.clear();touchMove.x=touchMove.y=0;stick.style.transform=''
  }
  const locked=()=>document.pointerLockElement===canvas
  let fallback=false, hover=null, releaseTime=-Infinity
  function release(){
    if(locked())document.exitPointerLock()
    clearMove()
  }
  function capture(){
    if(touch||view!=='walk'||locked())return
    canvas.focus({preventScroll:true})
    if(!canvas.requestPointerLock){fallback=true;return}
    try {canvas.requestPointerLock()?.catch(()=>{})} catch {fallback=true}
  }
  on(document,'pointerlockchange',()=>{
    if(locked()&&(view!=='walk'||document.querySelector('dialog[open]')))release()
    fallback=false
    pointers.clear();gesture=null;clearMove()
    if(!locked())releaseTime=performance.now()
    host.classList.toggle('aiming',locked())
    callbacks.lock?.(locked())
    redraw()
  })
  on(document,'pointerlockerror',()=>{
    if(view!=='walk')return
    fallback=true
    out('Свободная мышь недоступна. Потяните для обзора или нажмите на сцену ещё раз.')
  })
  function mode(name){
    if(!P)return
    clearMove()
    if(name!=='walk')release()
    if(name==='orbit') {
      seated=null;transition=null
    } else if(view==='orbit'){
      walker.copy(spawnPoint())
      eye.copy(walker)
      walkYaw=.08;walkPitch=-.025
    }
    view=name
    gyroBase=null
    toggleJoystick()
    if(view==='walk')capture()
    if(view==='gyro'&&touch){
      if(!window.DeviceOrientationEvent||!window.isSecureContext)out('Осмотр с одной точки. Для гироскопа нужен HTTPS и поддержка телефона.')
      else if(typeof DeviceOrientationEvent.requestPermission==='function'){
        DeviceOrientationEvent.requestPermission().then(result=>{
          if(result!=='granted')out('Можно осматривать комнату пальцем.')
        }).catch(()=>out('Доступ к гироскопу закрыт. Проведите пальцем для обзора.'))
      }
    }
    redraw()
  }
  function reset(){
    if(!P)return
    if(view==='orbit')startOrbit()
    else {
      transition=null;gyroBase=null;clearMove()
      if(view==='walk'){
        seated=null;walker.copy(spawnPoint());eye.copy(walker);toggleJoystick()
      }
      walkYaw=.08;walkPitch=-.025
    }
    redraw()
  }
  function sit(chair){
    if(!P)return
    if(view==='orbit')mode('walk')
    if(seated){
      seated=null
      transition={start:performance.now(),from:eye.clone(),to:walker.clone(),yaw:walkYaw,pitch:walkPitch,goalYaw:walkYaw,goalPitch:-.15}
      out('Вы встали')
    }else{
      const chairs=P.items.filter(i=>['chair','stool'].includes(i.type))
      const sq=i=>(walker.x-i.x)**2+(walker.z-i.y)**2
      const choice=chair?.type?chair:chairs.find(i=>i.id===P.selected)||chairs.sort((a,b)=>sq(a)-sq(b))[0]
      if(!choice)return out('Добавьте стул или барный стул на плане.')
      seated=choice.id
      const yaw=PI+choice.rot*rad
      const a=walkYaw+Math.atan2(Math.sin(yaw-walkYaw),Math.cos(yaw-walkYaw))
      transition={start:performance.now(),from:eye.clone(),to:new V(choice.x,choice.type==='chair'?119:148,choice.y),yaw:walkYaw,pitch:walkPitch,goalYaw:a,goalPitch:-.13}
      out('Чтобы встать, нажмите на кнопку ещё раз.')
    }
    toggleJoystick();clearMove();redraw()
  }
  function redraw(){
    if(!pending&&!dead){pending=true;raf=requestAnimationFrame(frame)}
  }
  // Use oriented boxes for the actual moving pieces, including projecting handles.
  function bounds(o){
    if(!o.geometry.boundingBox)o.geometry.computeBoundingBox()
    const b=o.geometry.boundingBox, matrix=o.matrixWorld
    const axes=[0,1,2].map(n=>new V().setFromMatrixColumn(matrix,n))
    const size=b.getSize(new V()).toArray().map((n,k)=>n*axes[k].length()*.5)
    axes.forEach(a=>a.normalize())
    return {axes,size,c:b.getCenter(new V()).applyMatrix4(matrix),aabb:b.clone().applyMatrix4(matrix)}
  }
  function intersects(a,b){
    if(!a.aabb.intersectsBox(b.aabb))return false
    const distance=a.c.clone().sub(b.c)
    const radius=(obj,v)=>obj.axes.reduce((n,k,j)=>n+Math.abs(v.dot(k))*obj.size[j],0)
    const separate=v=>v.lengthSq()>1e-8&&Math.abs(distance.dot(v))>=radius(a,v)+radius(b,v)-.025
    if(a.axes.some(separate)||b.axes.some(separate))return false
    for(const u of a.axes)for(const v of b.axes)if(separate(new V().crossVectors(u,v)))return false
    return true
  }
  let geometryChecks=[]
  function obstacles(){
    geometryChecks=[]
    world.updateMatrixWorld(true)
    for(const [id,g] of centers){
      g.traverse(o=>{
        if(!o.isMesh||o.geometry.type==='PlaneGeometry'||o.geometry.type==='ExtrudeGeometry')return
        let parent=o
        while(parent!==g&&!parent.userData.action)parent=parent.parent
        geometryChecks.push({id,o,action:parent.userData.action,b:bounds(o)})
      })
    }
    for(const m of motions)m.parts=geometryChecks.filter(part=>part.action===m.id)
  }
  function pose(m,t){
    m.apply(m.soft?t*t*(3-2*t):t)
    m.piv.updateWorldMatrix(true,true)
    for(const part of m.parts)part.b=bounds(part.o)
  }
  function blocked(m){
    for(const a of m.parts){
      if(!a.o.visible)continue
      const {min,max}=a.b.aabb
      if(min.x<-.05||min.z<-.05||max.x>P.w+.05||max.z>P.d+.05||max.y>P.h+.05)return true
      for(const b of geometryChecks){
        if(!b.o.visible||b.action===m.id||b.id===m.parent&&!b.action)continue
        if(intersects(a.b,b.b))return true
      }
    }
    return false
  }
  let prevTime=0,raf=0,dead=false
  function frame(time){
    pending=false
    if(!P||dead||!host.clientWidth||!host.clientHeight)return
    const dt=clamp((time-prevTime)/1000,.003,1/24)
    prevTime=time
    let again=false
    const applied=new Set()
    for(const m of motions){
      if(!applied.has(m.id)){
        const old=offsets[m.id]||0,goal=opened.has(m.id)?1:0
        const delta=dt/(m.soft?.68:.27)
        const next=clamp(old+Math.sign(goal-old)*delta,0,1)
        offsets[m.id]=old
        if(!stopped.has(m.id)&&old!==goal){
          const steps=Math.ceil(Math.abs(next-old)*80)
          for(let j=1;j<=steps;j++){
            const t=old+(next-old)*j/steps
            pose(m,t)
            if(blocked(m)){
              pose(m,offsets[m.id])
              stopped.add(m.id)
              if(offsets[m.id]===0){opened.delete(m.id);callbacks.openCount?.(opened.size)}
              out('Недостаточно места для хода фасада. Закройте соседнюю дверцу или смените сторону петель.')
              break
            }
            offsets[m.id]=t
          }
        }
        if(old!==offsets[m.id]) gl.shadowMap.needsUpdate=true
        if(offsets[m.id]!==goal&&!stopped.has(m.id))again=true
        applied.add(m.id)
      }
      const k=offsets[m.id]
      m.apply(m.soft?k*k*(3-2*k):k)
    }
    if(view!=='orbit'){
      if(transition){
        const q=transition,t=clamp((time-q.start)/850,0,1),k=t*t*(3-2*t)
        eye.lerpVectors(q.from,q.to,k)
        walkYaw=q.yaw+(q.goalYaw-q.yaw)*k
        walkPitch=q.pitch+(q.goalPitch-q.pitch)*k
        if(t===1){transition=null;gyroBase=null}
        else again=true
      }else if(!seated&&view==='walk') {
        const val=(a,b)=>keys.has(a)||keys.has(b)?1:0
        const lateral=touchMove.x+val('KeyD','ArrowRight')-val('KeyA','ArrowLeft')
        const forward=-touchMove.y+val('KeyW','ArrowUp')-val('KeyS','ArrowDown')
        if(lateral||forward){
          const speed=dt*116/Math.max(1,Math.hypot(lateral,forward))
          const x=walker.x+speed*(lateral*Math.cos(walkYaw)+forward*Math.sin(walkYaw))
          const z=walker.z+speed*(lateral*Math.sin(walkYaw)-forward*Math.cos(walkYaw))
          if(!collides(x,walker.z))walker.x=x
          if(!collides(walker.x,z))walker.z=z
          eye.copy(walker)
          again=true
        }
      }
    }
    perspective()
    gl.render(scene,camera)
    if(locked()){
      const aim=hit()
      const prompt=aim?.isSwitch?(P.light?'Выключить свет':'Включить свет'):
        aim?.chair?(seated?'Встать':'Сесть'):aim?.action?(opened.has(aim.action)?'Закрыть':'Открыть'):''
      callbacks.prompt?.(prompt)
    }
    if(again)redraw()
  }
  function update(project){
    if(!project)return
    const changedRoom=!P||P.w!==project.w||P.d!==project.d||P.layout!==project.layout
    P={...project,items:project.items.map(i=>({...i}))}
    const signature=JSON.stringify([P.w,P.d,P.h,P.items,P.upper,P.lower,P.top,P.floor,P.apron,P.light,P.soft,P.handles,P.glass,P.material])
    if(last!==signature){
      last=signature
      build()
      stopped.clear()
      obstacles()
      for(const m of motions){
        pose(m,offsets[m.id]||0)
        if(offsets[m.id]&&blocked(m)){offsets[m.id]=0;opened.delete(m.id);pose(m,0)}
      }
      const ids=new Set(motions.map(m=>m.id))
      for(const id of opened)if(!ids.has(id))opened.delete(id)
      for(const id in offsets)if(!ids.has(id))delete offsets[id]
      callbacks.openCount?.(opened.size)
      if(changedRoom)startOrbit()
      if(view!=='orbit'&&(changedRoom||collides(walker.x,walker.z)||seated&&!centers.has(seated))){
        seated=null;transition=null
        walker.copy(spawnPoint());eye.copy(walker);toggleJoystick()
      }
    }
    redraw()
  }

  const raycaster=new T.Raycaster()
  function hit(e){
    const r=canvas.getBoundingClientRect()
    raycaster.setFromCamera(e?{x:(e.clientX-r.left)/r.width*2-1,y:1-(e.clientY-r.top)/r.height*2}:{x:0,y:0},camera)
    for(const {object} of raycaster.intersectObject(world,true)){
      let obj=object,uid=null,visible=true,isSwitch=false,action=null
      while(obj){
        if(!obj.visible)visible=false
        uid=obj.userData.uid||uid
        action=obj.userData.action||action
        isSwitch=isSwitch||obj.userData.switch
        obj=obj.parent
      }
      if(!visible)continue
      if(isSwitch)return {isSwitch}
      if(uid){
        const i=P.items.find(i=>i.id===uid)
        const moving=motions.filter(m=>m.parent===uid)
        action??=moving.find(m=>opened.has(m.id))?.id??moving[0]?.id
        return {uid,action,chair:view==='walk'&&['chair','stool'].includes(i?.type)?i:null}
      }
      break
    }
  }
  function pick(e){
    const target=hit(e)
    if(target?.isSwitch){callbacks.light?.();return}
    if(target?.chair){sit(target.chair);return}
    const action=target?.action
    if(action){
      stopped.clear()
      if(!opened.delete(action))opened.add(action)
      callbacks.openCount?.(opened.size)
    }
    if(view==='orbit')callbacks.select?.(target?.uid||null)
    redraw()
  }

  const pointers=new Map()
  let gesture=null
  function gap(){
    const [a,b]=[...pointers.values()]
    return Math.hypot(a.x-b.x,a.y-b.y)
  }
  function zoom(factor){
    if(view!=='orbit')return
    home=false
    dist=clamp(dist*factor,55,Math.max(P.w,P.d)*2.8)
    redraw()
  }
  on(canvas,'wheel',e=>{
    e.preventDefault();e.stopPropagation()
    if(P)zoom(Math.exp(clamp(e.deltaY*(e.deltaMode===0?.0012:.025),-.45,.45)))
  },{passive:false})
  on(canvas,'contextmenu',e=>e.preventDefault())
  on(canvas,'pointerdown',e=>{
    if(!P)return
    if(locked()){
      if(e.button===0)pick()
      if(e.button===2)callbacks.panel?.()
      return
    }
    canvas.focus({preventScroll:true})
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
    gesture=pointers.size===1?{x:e.clientX,y:e.clientY,pan:e.button===2||e.shiftKey,moved:false}:{moved:true}
    canvas.style.cursor='grabbing'
  })
  on(canvas,'pointermove',e=>{
    if(locked())return
    hover=e
    const p=pointers.get(e.pointerId)
    if(!p||!gesture)return
    const dx=e.clientX-p.x,dy=e.clientY-p.y
    const spacing=pointers.size===2?gap():0
    p.x=e.clientX;p.y=e.clientY
    if(pointers.size>=2){
      if(spacing)zoom(spacing/Math.max(1,gap()))
      return
    }
    if(!gesture.moved&&Math.hypot(p.x-gesture.x,p.y-gesture.y)<4)return
    gesture.moved=true
    const scale=3.1/Math.max(host.clientWidth,host.clientHeight*.65)
    if(view==='orbit'){
      home=false
      if(gesture.pan){
        target.x=clamp(target.x-dx*dist*scale*.28*Math.cos(az),0,P.w)
        target.z=clamp(target.z+dx*dist*scale*.28*Math.sin(az),0,P.d)
        target.y=clamp(target.y+dy*dist*scale*.28,12,P.h)
      }else{
        az-=dx*scale
        el=clamp(el+dy*scale,-.25,1.52)
      }
    }else{
      walkYaw+=dx*scale
      walkPitch=clamp(walkPitch-dy*scale,-1.34,1.34)
      gyroBase=null
    }
    redraw()
  })
  function end(e){
    if(!pointers.has(e.pointerId))return
    pointers.delete(e.pointerId)
    if(!pointers.size){
      if(gesture&&!gesture.moved&&!gesture.pan&&e.type==='pointerup'){
        if(view==='walk'&&e.pointerType==='mouse'&&!touch){
          if(fallback)pick(e)
          capture()
        }else pick(e)
      }
      canvas.style.cursor='grab'
      gesture=null
    }
  }
  on(canvas,'pointerup',end);on(canvas,'pointercancel',end);on(canvas,'lostpointercapture',end)
  function moveStick(e){
    if(!joystick.hasPointerCapture(e.pointerId))return
    const r=joystick.getBoundingClientRect()
    const x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2
    const mag=Math.max(26,Math.hypot(x,y))
    touchMove.x=x/mag;touchMove.y=y/mag
    stick.style.transform='translate('+touchMove.x*26+'px,'+touchMove.y*26+'px)'
    redraw()
  }
  on(joystick,'pointerdown',e=>{joystick.setPointerCapture(e.pointerId);moveStick(e)})
  on(joystick,'pointermove',moveStick)
  on(joystick,'lostpointercapture',clearMove)
  on(canvas,'pointerleave',()=>{hover=null})
  on(document,'mousemove',e=>{
    if(!locked()||view!=='walk'||transition)return
    // Discard cursor warps when the browser recentres after pointer lock.
    if(Math.abs(e.movementX)>innerWidth*.35||Math.abs(e.movementY)>innerHeight*.35)return
    walkYaw+=e.movementX*.0021
    walkPitch=clamp(walkPitch-e.movementY*.0021,-1.42,1.42)
    redraw()
  })
  on(window,'blur',release)
  on(document,'focusin',e=>{if(e.target.matches('input,textarea,select,dialog')||e.target.closest('dialog'))release()})
  on(window,'keydown',e=>{
    if(!P||!host.clientWidth||!host.clientHeight||document.querySelector('dialog[open]')||e.target.matches('input,textarea,select,[contenteditable]')||e.metaKey||e.ctrlKey||e.altKey)return
    const r=canvas.getBoundingClientRect()
    if(r.bottom<0||r.top>innerHeight)return
    if(e.code==='KeyE'&&(locked()||hover||view==='walk')){
      e.preventDefault()
      if(!e.repeat)pick(locked()?null:hover)
      return
    }
    if(view!=='walk')return
    if(e.code==='KeyQ'&&opened.size){e.preventDefault();closeAll();return}
    if(e.code==='KeyP'||(locked()&&e.code==='Tab')){
      e.preventDefault()
      if(!e.repeat)callbacks.panel?.()
      return
    }
    if(!['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))return
    e.preventDefault();keys.add(e.code);redraw()
  })
  on(window,'keyup',e=>keys.delete(e.code))
  const sensorQ=new T.Quaternion(),north=new T.Quaternion().setFromAxisAngle(new V(1,0,0),-PI/2)
  on(window,'deviceorientation',e=>{
    if(view!=='gyro'||e.alpha==null||pointers.size||!host.clientWidth)return
    sensorQ.setFromEuler(new T.Euler(e.beta*rad,e.alpha*rad,-e.gamma*rad,'YXZ')).multiply(north)
    direction.set(0,0,-1).applyQuaternion(sensorQ)
    const a=Math.atan2(direction.x,-direction.z),p=Math.asin(clamp(direction.y,-1,1))
    if(!gyroBase)gyroBase={a,p,yaw:walkYaw,pitch:walkPitch}
    walkYaw=gyroBase.yaw+a-gyroBase.a
    walkPitch=clamp(gyroBase.pitch+p-gyroBase.p,-1.39,1.39)
    redraw()
  })
  const observer=new ResizeObserver(resize);observer.observe(host);resize()
  function snapshot(){
    if(!P)return null
    perspective();gl.render(scene,camera)
    return canvas.toDataURL('image/jpeg',.84)
  }
  function projectShots(){
    if(!P)return []
    const keep={az,el,dist,home,view,target:target.clone(),walkYaw,walkPitch}
    view='orbit';home=true;startOrbit()
    const base={az,el,dist,target:target.clone()},out=[]
    try{
      for(const [da,de,f] of [[0,0,1.02],[.72,.065,1.05],[-.58,.035,1.045]]){
        az=base.az+da;el=base.el+de;dist=base.dist*f;target.copy(base.target);perspective();gl.render(scene,camera)
        out.push(canvas.toDataURL('image/jpeg',.8))
      }
    }catch{}
    az=keep.az;el=keep.el;dist=keep.dist;home=keep.home;view=keep.view;target.copy(keep.target);walkYaw=keep.walkYaw;walkPitch=keep.walkPitch
    perspective();redraw()
    return out
  }
  function destroy(){
    dead=true;cancelAnimationFrame(raf);controls.abort();observer.disconnect()
    geos.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());textures.forEach(t=>t.dispose())
    sun.shadow.dispose();gl.dispose();canvas.remove();joystick.remove()
  }
  return { update, resize, reset, mode, sit, snapshot, projectShots, destroy, closeAll, capture, release,
    justReleased:()=>performance.now()-releaseTime<300 }
}
