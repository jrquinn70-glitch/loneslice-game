import {STORE} from './store-config.mjs';
import {el,modal} from './dom.mjs';

export function setupHeader(){
 const logo=document.getElementById('brand-medallion');logo.src=STORE.medallion;
 document.getElementById('header-sammy-image').src=STORE.sammy.image;
 const menu=document.getElementById('quick-menu'),toggle=menu.querySelector('summary');
 const close=()=>{menu.open=false;toggle.setAttribute('aria-expanded','false')};
 menu.addEventListener('toggle',()=>toggle.setAttribute('aria-expanded',String(menu.open)));
 document.addEventListener('pointerdown',event=>{if(menu.open&&!menu.contains(event.target))close()});
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&menu.open){close();toggle.focus();event.preventDefault()}});
 menu.querySelectorAll('a,button').forEach(item=>item.addEventListener('click',close));
 document.querySelectorAll('[data-assistant-link]').forEach(link=>{
  if(STORE.sammy.url){link.href=STORE.sammy.url;link.target='_blank';link.rel='noopener';return}
  link.setAttribute('aria-haspopup','dialog');
  link.addEventListener('click',event=>{
   event.preventDefault();const body=modal('Bake with Sourdough Sammy');
   body.append(el('img',{src:STORE.sammy.image,alt:'Sourdough Sammy',class:'assistant-portrait'}),el('p',{},'Sammy’s baking assistant is not connected to this console yet.'));
  });
 });
}
