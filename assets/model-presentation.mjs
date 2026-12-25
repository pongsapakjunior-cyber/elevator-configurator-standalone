// Viewer-only state: none of these controls participate in customer URLs or QR.
export function createModelPresentation(THREE, stage, realism, light) {
  const viewport = stage.parentElement;
  const modes = {system:['Assembly','Your elevator','Cut-away view · drag to turn, scroll to zoom'],cabin:['Cabin','Your cabin','Near wall and ceiling removed · drag to turn'],plan:['Plan','Shaft plan','Top view · cabin, entrances and counterweight']};
  const dock = document.createElement('div'); dock.className = 'model-dock'; viewport.append(dock);
  const toolbar = document.createElement('div'); toolbar.className='model-tools'; toolbar.setAttribute('role','group'); toolbar.setAttribute('aria-label','Model views');
  for (const [key, item] of Object.entries(modes)) {const button=document.createElement('button');button.type='button';button.dataset.modelView=key;button.textContent=item[0];button.setAttribute('aria-pressed',String(key==='system'));toolbar.append(button);}
  const reset=document.createElement('button');reset.type='button';reset.className='model-reset';reset.textContent='↺';reset.setAttribute('aria-label','Reset model camera');toolbar.append(reset);dock.append(toolbar);
  const caption=document.createElement('div');caption.className='model-caption';caption.innerHTML='<b></b><span></span>';const head=viewport.querySelector('.viewport-head')||viewport;head.append(caption);
  const journey=document.createElement('div');journey.className='model-journey';journey.innerHTML='<div class="model-floor-line"><span>Floor</span><div class="model-floor-buttons" role="group" aria-label="Go to floor"></div><button type="button" class="model-walls" aria-pressed="true" data-wall-mode="dark" aria-label="Shaft wall mode: dark">Walls · solid</button></div><output class="model-floor-status" aria-live="polite"></output>';dock.append(journey);
  const floorButtons=journey.querySelector('.model-floor-buttons'),wallButton=journey.querySelector('.model-walls'),floorStatus=journey.querySelector('output');
  let model, dimensions, labelLayer, mode='system', dimensionPreference=true, wallMode='dark', lastFloorState='',lastY=0;
  const perspective=stage._camera;
  const orthographic=new THREE.OrthographicCamera(-2,2,2,-2,.01,500);
  const Controls=stage._controls.constructor;
  // On a phone held sideways the lift fills the screen: swiping up moves the page, swiping sideways turns the lift.
  const sideways=matchMedia('(max-width:900px) and (max-height:500px)'),swipe=()=>{stage._renderer.domElement.style.touchAction=sideways.matches?'pan-y':'none';};
  sideways.addEventListener('change',swipe);swipe();
  function selectCamera(next=mode==='plan'?orthographic:perspective){
    if(stage._camera===next)return;
    stage._controls.dispose();stage._camera=next;
    stage._controls=new Controls(next,stage._renderer.domElement);swipe();
    stage._controls.enableDamping=true;stage._controls.dampingFactor=.08;
    stage._controls.enableRotate=mode!=='plan';
    next.aspect=stage.clientWidth/stage.clientHeight;
  }
  const darkShell=realism.shell; // concrete in the shaft, painted wall on the landing side
  const tintedShell=new THREE.MeshPhysicalMaterial({color:0x9db4ae,roughness:.12,metalness:0,transparent:true,opacity:.2,depthWrite:false,side:THREE.DoubleSide});
  darkShell.userData.sharedPresentation=tintedShell.userData.sharedPresentation=true;
  const concreteNames=/^(wall_|front_wall_|rear_wall_)/;
  // Most light comes from the surroundings; the lamps only add direction.
  stage._renderer.toneMapping=THREE.NeutralToneMapping;stage._renderer.toneMappingExposure=1;
  const ambient=stage._scene.children.find(lamp=>lamp.isHemisphereLight);
  for(const lamp of stage._scene.children)if(lamp.isHemisphereLight)lamp.intensity=.18;else if(lamp.isDirectionalLight)lamp.intensity=lamp===stage._key?1.55:.12;stage._key.color.set('#fff0dc');
  const front=new THREE.DirectionalLight(0xffffff,.45);front.position.set(2,3,8);stage._scene.add(front);stage._scene.add(front.target);
  const rootVisible=(mesh,r,d)=>{
    if(mode==='system')return true;
    if(mode==='cabin')return mesh===r.car;
    if(mode==='plan')return mesh===r.car||mesh===r.cwt||mesh.name==='model_plan_outline';
    return true;
  };
  function apply(){
    if(!model)return;const r=model.userData.rig,d=r.dims;
    model.traverse(mesh=>{if(mesh.userData.presentationOriginalVisible===undefined)mesh.userData.presentationOriginalVisible=mesh.visible;mesh.visible=mesh.userData.presentationOriginalVisible;});
    for(const mesh of model.children)mesh.visible=mesh.visible&&rootVisible(mesh,r,d);
    model.traverse(mesh=>{if(concreteNames.test(mesh.name)){mesh.visible=mesh.visible&&wallMode!=='off';mesh.material=wallMode==='tinted'?tintedShell:darkShell;}});
    const wallLabels={dark:'Walls · solid',tinted:'Walls · glass',off:'Walls · off'};
    wallButton.dataset.wallMode=wallMode;wallButton.setAttribute('aria-pressed',String(wallMode!=='off'));wallButton.setAttribute('aria-label',`Shaft wall mode: ${wallMode}`);wallButton.textContent=wallLabels[wallMode];
    // Open a face for close inspection, while keeping the true interior envelope.
    if(mode==='cabin'||mode==='plan')r.car.traverse(mesh=>{
      if(mode==='cabin'&&/^(cab_wall_right|cab_ceiling$|cab_ceiling_diffuser|cab_downlight_|cab_ceiling_frame_|cab_ceiling_finish$)/.test(mesh.name))mesh.visible=false;
      if(mode==='plan'&&!/^(real_(?!.*operator)|car$|car_platform$|cab_floor|cab_wall_|cab_return_|cab_rear_return_|cab_skirting_|car_door_\d|rear_car_door_\d|car_sill$|cab_rear_sill$|cab_handrail|cab_dressing$|cab_panel$)/.test(mesh.name))mesh.visible=false;
    });
    // Assembly is a section drawing: the near cabin wall is cut away with the shaft wall.
    if(mode==='system')r.car.traverse(mesh=>{if(mesh.name==='cab_wall_right')mesh.visible=false;});
    realism.setIndoors(mode==='system');light.setOn(mode!=='plan');light.refresh();
    // Seen from straight above, metal would only mirror the bright studio ceiling, so the plan uses flat light.
    stage._scene.environmentIntensity=mode==='plan'?.3:1;ambient.intensity=mode==='plan'?1.5:.18;stage._key.intensity=mode==='cabin'?1:1.55;
    if(mode==='plan')r.cwt.visible=true;
    const plan=model.getObjectByName('model_plan_outline');if(plan)plan.visible=mode==='plan';
    stage._ground.visible=mode==='system';
    if(dimensions)dimensions.visible=dimensionPreference&&mode==='system';
    if(labelLayer)labelLayer.style.display=dimensionPreference&&mode==='system'?'':'none';
    toolbar.querySelectorAll('[data-model-view]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.modelView===mode)));
    caption.firstElementChild.textContent=modes[mode][1];caption.lastElementChild.textContent=mode==='plan'?(({shaftW,shaftD,carW,carD})=>`Shaft ${shaftW} × ${shaftD} · Car ${carW} × ${carD} mm`)(r.params.given||r.params):modes[mode][2];
    model.userData.presentationView=mode;
  }
  /** Corners the view must contain: the building in Assembly, the car in Cabin. */
  function outline(){
    const r=model.userData.rig,d=r.dims,box=new THREE.Box3(),points=[],y0=model.position.y,add=(x0,x1,ya,yb,z0,z1)=>{for(const x of [x0,x1])for(const y of [ya,yb])for(const z of [z0,z1])points.push(new THREE.Vector3(x,y+y0,z));};
    if(mode==='cabin'){const y=r.yc+r.car.position.y;add(-d.cw/2-.1,d.cw/2+.1,y-.8,y+d.CH+.62,d.zc-d.cd/2-.05,d.zc+d.cd/2+.15);}
    else{
      const facade=d.sw/2+.6,cut=Math.max(d.sw/2+.02,d.dw/2+.74),roof=r.params.elevatorType==='mrl'?d.TOP+.1:d.TOP+2.35,slab=Math.max(d.sw+.4,2.8)/2,back=d.zB-(r.params.entrances===2?1.2:.2);
      add(-facade,cut,r.floors[0]-.3,r.floors.at(-1)+d.dh,d.zF,d.zF+1.4);add(-d.sw/2-.2,d.sw/2+.2,-.3,d.TOP,back,d.zF);add(-slab,slab,d.TOP,roof,d.zB,d.zF+.9);
    }
    return {points,box:box.setFromPoints(points)};
  }
  /** Fit those corners into the part of the picture that no control or label covers. */
  function reframe(){
    if(!model)return;selectCamera();const r=model.userData.rig,d=r.dims,cam=stage._camera,ctl=stage._controls,W=stage.clientWidth||800,H=stage.clientHeight||600,small=W<600;
    model.updateMatrixWorld(true);
    const labelled=mode==='system'&&dimensionPreference,side=labelled?(small?[72,118]:[128,206]):[24,24],top=Math.min(H*.24,(small?head.offsetTop+head.offsetHeight:56)+8),bottom=Math.min(H*.34,H-dock.offsetTop+(labelled?small?62:52:14));
    const freeW=Math.max(120,W-side[0]-side[1]),freeH=Math.max(160,H-top-bottom),fx=side[0]+freeW/2,fy=top+freeH/2;
    const {points,box}=outline(),center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3());
    if(mode==='plan'){
      center.set(0,r.yc+.3,0);const half=Math.max(d.sd/freeH*H,(d.sw/freeW)*W/(W/H))*.53;
      Object.assign(cam,{left:-half*W/H,right:half*W/H,top:half,bottom:-half,zoom:1,near:.1,far:Math.max(50,r.top+20)});
      cam.position.copy(center).add(new THREE.Vector3(0,r.top+10,.00001*(r.top+10)));cam.setViewOffset(W,H,W/2-fx,H/2-fy,W,H);
    }else{
      const direction=(mode==='cabin'?new THREE.Vector3(.8,.36,1):new THREE.Vector3(1.22,.2,1)).normalize(),right=new THREE.Vector3(direction.z,0,-direction.x).normalize(),up=direction.clone().cross(right);
      cam.fov=mode==='cabin'?34:22;cam.aspect=W/H;const scale=H/2/Math.tan(cam.fov*Math.PI/360),q=new THREE.Vector3();
      const extent=distance=>{let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;for(const p of points){q.copy(p).sub(center);const depth=Math.max(.05,distance-q.dot(direction)),x=q.dot(right)/depth*scale,y=q.dot(up)/depth*scale;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}return {x0,x1,y0,y1};};
      let near=size.length()/2,far=near*60;for(let i=0;i<40;i++){const middle=(near+far)/2,e=extent(middle);if(e.x1-e.x0>freeW||e.y1-e.y0>freeH)near=middle;else far=middle;}
      const e=extent(far);cam.position.copy(center).addScaledVector(direction,far);cam.near=Math.max(.05,far/400);cam.far=far*4+size.length();
      cam.setViewOffset(W,H,W/2+(e.x0+e.x1)/2-fx,H/2-(e.y0+e.y1)/2-fy,W,H);
    }
    ctl.target.copy(center);cam.updateProjectionMatrix();ctl.minDistance=.25;
    const damping=ctl.enableDamping;ctl.enableDamping=false;ctl.update();ctl.enableDamping=damping;
    stage._key.position.set(center.x+7,center.y+10,center.z+8);stage._key.target.position.copy(center);stage._scene.add(stage._key.target);
    front.position.copy(center).add(new THREE.Vector3(1,2,6));front.target.position.copy(center);
  }
  toolbar.addEventListener('click',event=>{const button=event.target.closest('[data-model-view]');if(button){mode=button.dataset.modelView;viewport.dispatchEvent(new CustomEvent('model-view-change',{bubbles:true,detail:{mode}}));apply();}reframe();});
  reset.addEventListener('click',reframe);
  wallButton.addEventListener('click',()=>{wallMode=wallMode==='dark'?'tinted':wallMode==='tinted'?'off':'dark';if(mode!=='system')mode='system';apply();reframe();});
  floorButtons.addEventListener('click',event=>{const button=event.target.closest('[data-go-floor]');if(button)viewport.dispatchEvent(new CustomEvent('model-floor-request',{bubbles:true,detail:{floor:Number(button.dataset.goFloor)}}));});
  return {
    attach(next,dims,labels){
      model=next;dimensions=dims;labelLayer=labels;
      model.traverse(mesh=>{if(mesh.isMesh&&concreteNames.test(mesh.name)){mesh.material=darkShell;mesh.castShadow=false;}});
      const d=model.userData.rig.dims,y=model.userData.rig.yc+.32;
      const pts=[[-d.sw/2,y,-d.sd/2],[-d.sw/2,y,d.sd/2],[d.sw/2,y,d.sd/2],[d.sw/2,y,-d.sd/2],[-d.sw/2,y,-d.sd/2]].map(p=>new THREE.Vector3(...p));
      const outline=new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color:0x1b6f4d}));outline.name='model_plan_outline';outline.visible=false;model.add(outline);
      floorButtons.replaceChildren();lastFloorState='';
      model.userData.rig.floors.forEach((height,index)=>{const button=document.createElement('button');button.type='button';button.dataset.goFloor=String(index);button.textContent=String(index+1);button.setAttribute('aria-label',`Go to floor ${index+1}`);floorButtons.append(button);});
      apply();
    },
    reframe,
    beforeBuild(){selectCamera(perspective);},
    setMode(value){if(!modes[value])return;mode=value;apply();reframe();},
    setDimensions(value){dimensionPreference=value;apply();},
    updateTravel(pose,{targetIndex=null,pendingIndex=null,running=false}={}){
      if(!model||!pose)return;const floor=model.userData.rig.floors.findIndex(y=>Math.abs(y-pose.y)<.015);
      const state={floor,targetIndex,pendingIndex,running,doorsOpen:pose.door>.95};model.userData.travelState=state;
      const nearest=model.userData.rig.floors.reduce((best,y,i,all)=>Math.abs(y-pose.y)<Math.abs(all[best]-pose.y)?i:best,0);realism.followCar(pose.y+model.position.y);realism.showFloor(nearest+1,floor<0?Math.sign(pose.y-lastY):0);lastY=pose.y;
      const key=JSON.stringify(state);if(key===lastFloorState)return;lastFloorState=key;
      floorButtons.querySelectorAll('button').forEach(button=>{const i=Number(button.dataset.goFloor);button.setAttribute('aria-current',i===floor?'true':'false');button.setAttribute('aria-pressed',String(i===targetIndex||i===pendingIndex));});
      const target=pendingIndex??targetIndex;
      floorStatus.textContent=target!==null&&floor!==target?`${running?'Going to':'Paused · destination'} floor ${target+1}${pendingIndex!==null?' · queued':''}`:floor>=0?`Floor ${floor+1}${pose.door>.95?' · doors open':''}`:running?'Travelling':'Paused between floors';
    },
    get mode(){return mode;},
    get controlsTop(){return dock.offsetTop;},
    get wallMode(){return wallMode;},
    refreshVisibility:apply,
  };
}
