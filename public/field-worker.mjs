import {buildCutFields} from './renderer.mjs';
self.onmessage=e=>{try{const result=buildCutFields(e.data.cuts,e.data.size||448,e.data.shape);self.postMessage({...result,id:e.data.id},result.fields.map(f=>f.buffer))}catch(error){self.postMessage({id:e.data.id,error:String(error)})}};
