/** 从现有装配中提取真实机身的网格和金属材质，避免加载水域的旧鱼群。 */
export function deviceOnly(buffer){
  const jsonLength=buffer.readUInt32LE(12);
  const gltf=JSON.parse(buffer.subarray(20,20+jsonLength).toString());
  const bin=buffer.subarray(28+jsonLength);
  const result={asset:gltf.asset,scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],materials:[],accessors:[],bufferViews:[],buffers:[{byteLength:0}]};
  const chunks=[],materials=new Map(),accessors=new Map(),views=new Map();
  /** 将硬件访问器引用的二进制视图压成连续缓冲区。 */
  function takeAccessor(index){
    if(accessors.has(index))return accessors.get(index);
    const a={...gltf.accessors[index]};
    if(!views.has(a.bufferView)){
      const v=gltf.bufferViews[a.bufferView],offset=result.buffers[0].byteLength;
      const part=bin.subarray(v.byteOffset??0,(v.byteOffset??0)+v.byteLength),pad=Buffer.alloc((4-part.length%4)%4);
      chunks.push(part,pad);result.buffers[0].byteLength+=part.length+pad.length;
      views.set(a.bufferView,result.bufferViews.push({...v,buffer:0,byteOffset:offset})-1);
    }
    a.bufferView=views.get(a.bufferView);const id=result.accessors.push(a)-1;accessors.set(index,id);return id;
  }
  for(const node of gltf.nodes){
    if(node.mesh===undefined||node.name.startsWith('Model_'))continue;
    const mesh=gltf.meshes[node.mesh];
    const primitives=mesh.primitives.map(p=>{
      if(!materials.has(p.material))materials.set(p.material,result.materials.push(gltf.materials[p.material])-1);
      return {...p,indices:takeAccessor(p.indices),material:materials.get(p.material),attributes:Object.fromEntries(Object.entries(p.attributes).map(([k,v])=>[k,takeAccessor(v)]))};
    });
    const meshIndex=result.meshes.push({name:mesh.name,primitives})-1;
    result.scenes[0].nodes.push(result.nodes.push({...node,mesh:meshIndex})-1);
  }
  const json=Buffer.from(JSON.stringify(result)),padding=Buffer.alloc((4-json.length%4)%4,32),header=Buffer.alloc(20),binHead=Buffer.alloc(8);
  header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+json.length+padding.length+result.buffers[0].byteLength,8);
  header.writeUInt32LE(json.length+padding.length,12);header.write('JSON',16);
  binHead.writeUInt32LE(result.buffers[0].byteLength);binHead.write('BIN\0',4);
  return Buffer.concat([header,json,padding,binHead,...chunks]);
}
