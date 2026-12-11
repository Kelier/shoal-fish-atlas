import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';

/** 只在桌面显示已有的金属机身。无 WebGL 时水面、搜索与百科均可独立工作。 */
export async function renderDevice(canvas:HTMLCanvasElement):Promise<void>{
  const mobile=matchMedia('(max-width:600px)');
  let renderer:THREE.WebGLRenderer|undefined,scene:THREE.Scene|undefined,camera:THREE.OrthographicCamera|undefined,started=false;
  /** 手机上省去外壳；桌面尺寸变化时单帧重绘。 */
  async function layout():Promise<void>{
    if(mobile.matches||!canvas.clientWidth||canvas.closest('.dived'))return;
    if(!started){
      started=true;
      try{
        const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:true});if(!gl)return;
        renderer=new THREE.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});renderer.setClearColor(0,0);renderer.toneMapping=THREE.ACESFilmicToneMapping;
        const world=new THREE.Scene();const eye=new THREE.OrthographicCamera(-.93,.93,1.90,-1.90,.01,20);eye.position.z=5;
        const pmrem=new THREE.PMREMGenerator(renderer),room=new RoomEnvironment(),environment=pmrem.fromScene(room,.035);world.environment=environment.texture;world.environmentIntensity=.73;room.dispose();pmrem.dispose();
        const key=new THREE.DirectionalLight(0xffedd0,2.15),fill=new THREE.DirectionalLight(0xaad2d2,1.1);
        key.position.set(-3,4,2);fill.position.set(3,0,2);world.add(key,fill,new THREE.AmbientLight(0x849981,.45));
        const data=Uint8Array.from(atob(document.getElementById('deviceData')!.textContent!.trim()),ch=>ch.charCodeAt(0));
        const asset=await new GLTFLoader().parseAsync(data.buffer,'');world.add(asset.scene);scene=world;camera=eye;
      }catch{return;}
    }
    if(!renderer||!scene||!camera)return;
    renderer.setPixelRatio(Math.min(2,devicePixelRatio||1));renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);renderer.render(scene,camera);canvas.parentElement?.classList.add('hardware-ready');
  }
  new ResizeObserver(()=>void layout()).observe(canvas);
  mobile.addEventListener('change',()=>void layout());await layout();
}
