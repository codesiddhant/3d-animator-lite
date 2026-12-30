import * as THREE from 'three';
import './style.css';

const viewport = document.querySelector('#viewport');
const scene = new THREE.Scene();
scene.background = new THREE.Color('#17233c');
scene.fog = new THREE.Fog('#17233c', 10, 28);
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
camera.position.set(0, 4.2, 10);
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
viewport.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xb9d8ff, 0x293047, 1.5));
const keyLight = new THREE.DirectionalLight(0xffd0a1, 2.2);
keyLight.position.set(-4, 8, 5); scene.add(keyLight);
const fillLight = new THREE.PointLight(0x6d9dff, 22, 22);
fillLight.position.set(4, 3, -3); scene.add(fillLight);

const world = new THREE.Group(); scene.add(world);
const clock = new THREE.Clock();
let elapsed = 0, playing = true, speed = 1, activeScene = 'ocean';
let drag = false, lastX = 0, lastY = 0, targetRotY = 0, targetRotX = 0, zoom = 1;
const makeMat = (color, roughness=.8, metalness=0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const mat = {
  ocean: makeMat('#267c9a', .34, .12), foam: makeMat('#c5e9e8', .5),
  sand: makeMat('#d69d79'), cloud: makeMat('#e4e9f3'), rain: makeMat('#8ad5e8', .35),
  planet: makeMat('#df8d70', .55), ring: makeMat('#e8c69a', .35, .5), dark: makeMat('#26365d')
};
const groundGeo = new THREE.PlaneGeometry(18, 18, 70, 70);
const ground = new THREE.Mesh(groundGeo, mat.ocean);
ground.rotation.x = -Math.PI/2; ground.position.y = -.8; world.add(ground);
const basePositions = groundGeo.attributes.position.array.slice();

function clearWorld() {
  for (const obj of [...world.children]) {
    if (obj !== ground) { world.remove(obj); obj.geometry?.dispose(); }
  }
  world.add(ground);
}
function addCloud(x,y,z,scale=1) {
  const group = new THREE.Group();
  [[0,0,0,.62],[.48,.08,0,.48],[-.45,.04,.02,.42],[.12,.27,0,.46]].forEach(([px,py,pz,s]) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(s, 14, 10), mat.cloud);
    mesh.position.set(px,py,pz); mesh.scale.set(1,.75,.8); group.add(mesh);
  });
  group.position.set(x,y,z); group.scale.setScalar(scale); world.add(group); return group;
}
let movers = [];
function buildScene(type) {
  clearWorld(); movers = []; activeScene = type; ground.visible = false;
  scene.background = new THREE.Color(type === 'rain' ? '#18243b' : type === 'clouds' ? '#8b9fc0' : type === 'orbit' ? '#10172f' : '#d98e83');
  scene.fog.color.copy(scene.background);
  if (type === 'ocean') {
    ground.visible = true; ground.material = mat.ocean; ground.position.y = -.75;
    const sun = new THREE.Mesh(new THREE.SphereGeometry(.72,24,16), new THREE.MeshBasicMaterial({color:'#ffd7a0'}));
    sun.position.set(-3,2.4,-7); world.add(sun);
    const horizon = new THREE.Mesh(new THREE.PlaneGeometry(18,3), new THREE.MeshBasicMaterial({color:'#e8a18e'}));
    horizon.position.set(0,.65,-8); world.add(horizon);
    const island = new THREE.Mesh(new THREE.ConeGeometry(1.3,1.5,5),mat.sand);
    island.position.set(3,-.05,-3); island.rotation.y=.5; world.add(island);
    for(let i=0;i<8;i++){const ring=new THREE.Mesh(new THREE.TorusGeometry(.3+i*.12,.018,5,48),mat.foam);ring.rotation.x=-Math.PI/2;ring.position.set(-3+i*.9,-.68,-1-i*.65);world.add(ring);movers.push({obj:ring,kind:'wave',phase:i*.7});}
  } else if (type === 'clouds') {
    for(let i=0;i<11;i++){const c=addCloud((i%4-1.5)*2.4,Math.floor(i/4)*1.25-1,(Math.floor(i/4)-1)*-2.5,.8+Math.random()*.45);movers.push({obj:c,kind:'cloud',phase:i,origin:c.position.x});}
    const sun=new THREE.Mesh(new THREE.SphereGeometry(1,24,16),new THREE.MeshBasicMaterial({color:'#ffe0ad'}));sun.position.set(-3,2.7,-7);world.add(sun);
  } else if (type === 'rain') {
    const floor=new THREE.Mesh(new THREE.PlaneGeometry(18,18),mat.dark);floor.rotation.x=-Math.PI/2;floor.position.y=-.8;world.add(floor);
    for(let i=0;i<150;i++){const drop=new THREE.Mesh(new THREE.CylinderGeometry(.012,.012,.32,5),mat.rain);drop.position.set((Math.random()-.5)*13,Math.random()*8-1,(Math.random()-.5)*12);world.add(drop);movers.push({obj:drop,kind:'drop'});}
    for(let i=0;i<5;i++)addCloud((i-2)*2.5,2.8+(i%2)*.4,-3,.9);
    const flash=new THREE.PointLight(0x9fcfff,0,20);flash.position.set(1,4,-2);world.add(flash);movers.push({obj:flash,kind:'flash'});
  } else {
    const stars=new THREE.Group();world.add(stars);
    for(let i=0;i<90;i++){const s=new THREE.Mesh(new THREE.SphereGeometry(.025+Math.random()*.025,6,6),new THREE.MeshBasicMaterial({color:'#c6d8ff'}));s.position.set((Math.random()-.5)*15,(Math.random()-.5)*9,(Math.random()-.5)*10);stars.add(s);}
    const planet=new THREE.Mesh(new THREE.SphereGeometry(1.25,40,28),mat.planet);world.add(planet);
    const ring=new THREE.Mesh(new THREE.TorusGeometry(2,.075,10,100),mat.ring);ring.rotation.x=1.18;ring.rotation.y=.25;world.add(ring);movers.push({obj:planet,kind:'planet'},{obj:ring,kind:'ring'});
    const moon=new THREE.Mesh(new THREE.SphereGeometry(.28,20,14),mat.cloud);world.add(moon);movers.push({obj:moon,kind:'moon'});
  }
}
buildScene('ocean');

function updateLighting(mode) {
  const settings={warm:{bg:'#d98e83',key:0xffd0a1,fill:0x6d9dff,exp:1.15},cool:{bg:'#526d91',key:0xc6e5ff,fill:0x77c9e8,exp:1.05},night:{bg:'#10172f',key:0x899bff,fill:0x9b80ff,exp:.85}}[mode];
  keyLight.color.setHex(settings.key); fillLight.color.setHex(settings.fill); renderer.toneMappingExposure=settings.exp;
  if(activeScene==='ocean' || activeScene==='clouds'){scene.background.set(settings.bg);scene.fog.color.set(settings.bg);}
  document.querySelector('#lightValue').textContent=mode[0].toUpperCase()+mode.slice(1);
  document.querySelectorAll('[data-light]').forEach(b=>b.classList.toggle('active',b.dataset.light===mode));
}
function resize(){const w=viewport.clientWidth,h=viewport.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
new ResizeObserver(resize).observe(viewport); resize();

function render(){
  requestAnimationFrame(render);
  const dt=Math.min(clock.getDelta(),.05);
  if(playing) elapsed += dt*speed;
  const t=elapsed;
  if(ground.visible){
    const p=groundGeo.attributes.position;
    for(let i=0;i<p.count;i++){const x=basePositions[i*3],z=basePositions[i*3+1];p.setZ(i,Math.sin(x*.85+t*1.2)*.12+Math.cos(z*.65+t)*.1);}
    p.needsUpdate=true;groundGeo.computeVertexNormals();
  }
  movers.forEach(({obj,kind,phase=0,origin=0})=>{
    if(kind==='wave'){obj.scale.setScalar(.75+Math.sin(t*1.7+phase)*.18);obj.material.opacity=.65;obj.material.transparent=true;}
    if(kind==='cloud')obj.position.x=origin+Math.sin(t*.18+phase)*.35;
    if(kind==='drop'){obj.position.y-=dt*(5+speed*2);if(obj.position.y<-.8)obj.position.y=6+Math.random()*2;}
    if(kind==='flash')obj.intensity=(Math.sin(t*2.1)>0.992)?18:0;
    if(kind==='planet')obj.rotation.y=t*.18;
    if(kind==='ring')obj.rotation.z=Math.sin(t*.2)*.08;
    if(kind==='moon'){const a=t*.35;obj.position.set(Math.cos(a)*3,Math.sin(a)*1.1,-Math.sin(a)*2);}
  });
  world.rotation.y += (targetRotY-world.rotation.y)*.06;
  world.rotation.x += (targetRotX-world.rotation.x)*.06;
  camera.position.set(0,4.2/zoom,10/zoom);camera.lookAt(0,0,0);
  renderer.render(scene,camera);
  const progress=(t%10)/10;
  document.querySelector('#timelineProgress').style.width=(progress*100)+'%';
  document.querySelector('#timelineHead').style.left=(progress*100)+'%';
  const secs=t%60;document.querySelector('#timecode').textContent=`${String(Math.floor(secs/60)).padStart(2,'0')}:${String(Math.floor(secs%60)).padStart(2,'0')}.${Math.floor((secs%1)*10)}`;
}
render();

const canvas=renderer.domElement;
canvas.addEventListener('pointerdown',e=>{drag=true;lastX=e.clientX;lastY=e.clientY;canvas.setPointerCapture(e.pointerId);});
canvas.addEventListener('pointermove',e=>{if(!drag)return;targetRotY+=(e.clientX-lastX)*.006;targetRotX=Math.max(-.5,Math.min(.5,targetRotX+(e.clientY-lastY)*.004));lastX=e.clientX;lastY=e.clientY;});
canvas.addEventListener('pointerup',()=>drag=false);canvas.addEventListener('pointercancel',()=>drag=false);
canvas.addEventListener('wheel',e=>{zoom=Math.max(.65,Math.min(1.7,zoom+(e.deltaY>0?-.06:.06)));},{passive:true});
let pinchStart=0;
canvas.addEventListener('touchstart',e=>{if(e.touches.length===2)pinchStart=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);},{passive:true});
canvas.addEventListener('touchmove',e=>{if(e.touches.length===2){const d=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);if(pinchStart)zoom=Math.max(.65,Math.min(1.7,zoom+(d-pinchStart)*.003));pinchStart=d;}},{passive:true});

function toast(msg){const el=document.querySelector('#toast');el.textContent=msg;el.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove('show'),2200);}
function selectScene(type){buildScene(type);targetRotX=0;targetRotY=0;zoom=1;document.querySelectorAll('[data-scene]').forEach(b=>b.classList.toggle('active',b.dataset.scene===type));}
document.querySelectorAll('[data-scene]').forEach(b=>b.addEventListener('click',()=>selectScene(b.dataset.scene)));
document.querySelectorAll('[data-light]').forEach(b=>b.addEventListener('click',()=>updateLighting(b.dataset.light)));
document.querySelector('#speedSlider').addEventListener('input',e=>{speed=Number(e.target.value);document.querySelector('#speedValue').textContent=speed.toFixed(1)+'×';});
document.querySelector('#playBtn').addEventListener('click',e=>{playing=!playing;e.currentTarget.textContent=playing?'Ⅱ':'▶';e.currentTarget.setAttribute('aria-label',playing?'Pause animation':'Play animation');});
function savePNG(){const link=document.createElement('a');link.download=`animator-lite-${activeScene}.png`;link.href=renderer.domElement.toDataURL('image/png');link.click();toast('PNG saved to your device');}
document.querySelector('#captureBtn').addEventListener('click',savePNG);document.querySelector('#exportBtn').addEventListener('click',savePNG);
document.querySelector('#fullscreenBtn').addEventListener('click',async()=>{try{if(!document.fullscreenElement)await document.documentElement.requestFullscreen();else await document.exitFullscreen();}catch{toast('Full screen is not available in this browser');}});
document.querySelector('#applyPromptBtn').addEventListener('click',()=>{
  const p=document.querySelector('#promptInput').value.toLowerCase();
  if(!p.trim()){toast('Type a scene idea first');return;}
  const type=/rain|storm|lightning|thunder/.test(p)?'rain':/cloud|sky|mist|fog/.test(p)?'clouds':/planet|space|orbit|moon|galaxy/.test(p)?'orbit':'ocean';
  selectScene(type);toast(`Created a ${type} starter scene from your prompt`);
});
updateLighting('warm');
