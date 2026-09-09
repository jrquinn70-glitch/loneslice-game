export const preview=location.protocol==='file:'||Boolean(window.__LONESLICE_OFFLINE__);
let preference;try{preference=localStorage.getItem('loneslice-online-mode')}catch{}
let enabled=preference?preference==='online':!preview;
export let offline=!enabled||navigator.onLine===false;
const active=new Set();
export function trackRequest(controller){active.add(controller);return()=>active.delete(controller)}
export function setOnlineMode(value){enabled=Boolean(value);try{localStorage.setItem('loneslice-online-mode',enabled?'online':'offline')}catch{}refresh()}
function refresh(){offline=!enabled||navigator.onLine===false;if(offline){for(const c of active)c.abort();active.clear()}window.dispatchEvent(new CustomEvent('loneslice-connection',{detail:{offline,enabled,preview}}))}
export function setupConnection(){const input=document.getElementById('online-mode'),label=document.getElementById('connection-label'),note=document.getElementById('connection-note');
 const sync=()=>{input.checked=enabled;label.textContent=offline?'Offline play':'Online';note.textContent=offline?'Play and design without live updates.':preview?'Online links available · review copy':'Live collection & community available';input.setAttribute('aria-checked',String(enabled));document.querySelectorAll('video').forEach(video=>{if(offline){video.pause();video.removeAttribute('src');video.querySelectorAll('source').forEach(s=>s.removeAttribute('src'));video.load()}})};
 input.onchange=()=>setOnlineMode(input.checked);window.addEventListener('online',refresh);window.addEventListener('offline',refresh);window.addEventListener('loneslice-connection',sync);
 document.addEventListener('click',e=>{const a=e.target.closest?.('a[href]');if(!a||!offline||a.getAttribute('href').startsWith('#'))return;const url=new URL(a.href,location.href);if(['http:','https:'].includes(url.protocol)){e.preventDefault();document.getElementById('connection-note').textContent='Switch Online on to open websites or play videos.';input.focus()}},true);sync();
}
