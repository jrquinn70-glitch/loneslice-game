export const $=id=>document.getElementById(id);
export function el(tag,attributes={},text){const node=document.createElement(tag);for(const [key,value]of Object.entries(attributes)){if(key==='class')node.className=value;else if(key.startsWith('on'))node.addEventListener(key.slice(2),value);else node.setAttribute(key,value)}if(text!==undefined)node.textContent=text;return node}
let timer;
export function toast(message){$('toast').textContent=message;$('toast').classList.add('show');clearTimeout(timer);timer=setTimeout(()=>$('toast').classList.remove('show'),3400)}
export function modal(title){$('modal-title').textContent=title;$('modal-body').replaceChildren();if(!$('modal').open)$('modal').showModal();return $('modal-body')}
export function download(blob,name){const a=el('a',{href:URL.createObjectURL(blob),download:name});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}
import {offline,preview,trackRequest} from './connection.mjs';
export {offline,preview};
let sessionReady=null;
async function request(path,options={}){const controller=new AbortController(),untrack=trackRequest(controller);try{let response;try{response=await fetch('/api'+path,{credentials:'same-origin',...options,signal:controller.signal,headers:{'Content-Type':'application/json',...(options.headers||{})}})}catch{throw Error(offline?'Offline play is on. Your design stays on the bench.':'The connection was interrupted. Your design is still on the bench. Try again.')}const body=await response.json().catch(()=>({error:'The service is unavailable. Your work is still on the bench.'}));if(!response.ok)throw Error(body.error||'The request could not finish.');return body}finally{untrack()}}
export async function api(path,options={}){if(preview)throw Error('Shared saving and voting open when this console is published. You can export your design here.');if(offline)throw Error('Switch Online on for saved designs, live availability, and community features.');if(!sessionReady)sessionReady=request('/session').catch(e=>{sessionReady=null;throw e});if(path==='/session')return sessionReady;await sessionReady;return request(path,options)}
