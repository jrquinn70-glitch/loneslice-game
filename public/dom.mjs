export const $=id=>document.getElementById(id);
export function el(tag,attributes={},text){const node=document.createElement(tag);for(const [key,value]of Object.entries(attributes)){if(key==='class')node.className=value;else if(key.startsWith('on'))node.addEventListener(key.slice(2),value);else node.setAttribute(key,value)}if(text!==undefined)node.textContent=text;return node}
let timer;
export function toast(message){$('toast').textContent=message;$('toast').classList.add('show');clearTimeout(timer);timer=setTimeout(()=>$('toast').classList.remove('show'),3400)}
export function modal(title){$('modal-title').textContent=title;$('modal-body').replaceChildren();if(!$('modal').open)$('modal').showModal();return $('modal-body')}
export function download(blob,name){const a=el('a',{href:URL.createObjectURL(blob),download:name});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}
export const offline=location.protocol==='file:'||Boolean(window.__LONESLICE_OFFLINE__);
let sessionReady=null;
async function request(path,options={}){let response;try{response=await fetch('/api'+path,{credentials:'same-origin',...options,headers:{'Content-Type':'application/json',...(options.headers||{})}})}catch{throw Error('The connection was interrupted. Your design is still on the bench. Try again.')}const body=await response.json().catch(()=>({error:'The service is unavailable. Your work is still on the bench.'}));if(!response.ok)throw Error(body.error||'The request could not finish.');return body}
export async function api(path,options={}){if(offline)throw Error('Shared saving and voting open when this console is published. You can export your design here.');if(!sessionReady)sessionReady=request('/session').catch(e=>{sessionReady=null;throw e});if(path==='/session')return sessionReady;await sessionReady;return request(path,options)}
