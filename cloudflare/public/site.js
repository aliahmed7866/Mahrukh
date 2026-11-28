import {FILTER_KEYS,normalizeSearch,comparePrices} from './catalogue.mjs';

const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const messages=JSON.parse(document.body.dataset.messages||'{}');
const allowed=JSON.parse(document.body.dataset.saveableIds||'[]');
let saved=[];
try {const list=JSON.parse(localStorage.getItem('mahrukh-saved')||'[]');if(Array.isArray(list))saved=list.filter(id=>allowed.includes(id)).slice(0,60);}catch{}
let onlySaved=new URLSearchParams(location.search).get('saved')==='1';
function toast(text){const el=$('.toast');el.textContent=text;el.hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.hidden=true,2800);}
const form=$('.collection-tools');
const cards=$$('.collection .piece-card');
function currentParams(){return new URLSearchParams(location.search);}
function updateLinks(){
 const params=currentParams();
 $$('[data-language]').forEach(a=>{const next=new URL(a.href,location.href);next.search=params.toString();next.searchParams.set('lang',a.dataset.language);next.hash=location.hash;a.href=next.href;});
 $$('[data-piece-link]').forEach(a=>{const next=new URL(a.href,location.href);next.search=params.toString();a.href=next.href;});
}
function updateURL(){
 const url=new URL(location.href);
 if(form){for(const key of FILTER_KEYS){const value=form.elements.namedItem(key)?.value||'';if(value&&value!=='featured')url.searchParams.set(key,value);else url.searchParams.delete(key);}if(onlySaved)url.searchParams.set('saved','1');else url.searchParams.delete('saved');}
 history.replaceState(null,'',url.pathname+url.search+url.hash);updateLinks();
}
function filter(write=true){
 if(!form)return;
 const query=normalizeSearch(form.elements.search.value).split(/\s+/),category=form.elements.category.value;
 const status=form.elements.availability.value,sort=form.elements.sort?.value||'featured';let count=0;
 cards.forEach(card=>{const show=query.every(term=>card.dataset.search.includes(term))&&(!category||card.dataset.category===category)&&(!status||card.dataset.status===status)&&(!onlySaved||saved.includes(card.dataset.id));card.hidden=!show;if(show)count++;});
 const grid=$('.collection .pieces');
 [...cards].sort((a,b)=>sort==='featured'?Number(a.dataset.order)-Number(b.dataset.order):comparePrices({price:Number(a.dataset.price)},{price:Number(b.dataset.price)},sort)).forEach(card=>grid.append(card));
 $('#result-count').textContent=count;$('#empty-state').hidden=count>0;
 $('.saved-filter').setAttribute('aria-pressed',String(onlySaved));$('.saved-note').hidden=!onlySaved;
 if(write)updateURL();
}
function sync(){
 $$('[data-save]').forEach(b=>{const yes=saved.includes(b.dataset.save);b.hidden=false;b.setAttribute('aria-pressed',String(yes));const text=yes?messages.unsave:messages.save;b.setAttribute('aria-label',text);b.textContent=(yes?'♥':'♡')+(b.classList.contains('save-button')?'':' '+text);});
 $$('[data-saved-count]').forEach(x=>x.textContent=saved.length);filter(false);
}
$$('[data-save]').forEach(b=>b.addEventListener('click',()=>{const id=b.dataset.save,was=saved.includes(id);saved=was?saved.filter(x=>x!==id):[...saved,id].slice(-60);try{localStorage.setItem('mahrukh-saved',JSON.stringify(saved));toast(was?messages.savedRemoved:messages.savedAdded);}catch{toast(messages.savedLocal);}sync();}));
form?.addEventListener('submit',event=>{event.preventDefault();filter();});
form?.elements.search.addEventListener('input',()=>filter());
form?.querySelectorAll('select').forEach(el=>el.addEventListener('change',()=>filter()));
$('.saved-filter')?.addEventListener('click',()=>{onlySaved=!onlySaved;filter();});
$('#clear-filters')?.addEventListener('click',event=>{event.preventDefault();form.reset();for(const key of FILTER_KEYS){const field=form.elements.namedItem(key);if(field)field.value=key==='sort'?'featured':'';}onlySaved=false;filter();form.elements.search.focus();});
window.addEventListener('popstate',()=>{if(!form)return;const params=currentParams();for(const key of FILTER_KEYS){const field=form.elements.namedItem(key);if(field)field.value=params.get(key)||(key==='sort'?'featured':'');}onlySaved=params.get('saved')==='1';filter(false);updateLinks();});
window.addEventListener('hashchange',updateLinks);
window.addEventListener('storage',event=>{if(event.key!=='mahrukh-saved')return;try{const list=JSON.parse(event.newValue||'[]');saved=Array.isArray(list)?list.filter(id=>allowed.includes(id)).slice(0,60):[];sync();}catch{}});
$$('.filter-submit').forEach(button=>button.hidden=true);
$('.saved-filter')?.removeAttribute('hidden');

const menu=$('.menu-toggle'),panel=$('#mobile-menu'),language=$('.language-picker');
function closeMenu(restore=false){if(!panel)return;const wasOpen=!panel.hidden;panel.hidden=true;menu.setAttribute('aria-expanded','false');if(wasOpen&&restore)menu.focus();}
menu?.addEventListener('click',()=>{const open=menu.getAttribute('aria-expanded')==='true';panel.hidden=open;menu.setAttribute('aria-expanded',String(!open));if(!open)language.open=false;});
language?.addEventListener('toggle',()=>{if(language.open)closeMenu();});
panel?.addEventListener('click',event=>{if(event.target.closest('a'))closeMenu();});
document.addEventListener('keydown',event=>{if(event.key!=='Escape')return;closeMenu(true);if(language?.open){language.open=false;language.querySelector('summary').focus();}});
document.addEventListener('click',event=>{if(!event.target.closest('.header'))closeMenu();if(!event.target.closest('.language-picker'))language.open=false;});

const enquiry=$('[data-enquiry]'),size=$('#enquiry-size');
if(size&&enquiry){const base=new URL(enquiry.href);const initial=base.searchParams.get('text');const sizeLabel=document.documentElement.lang==='ur'?'سائز':'Size';
 size.addEventListener('change',()=>{const url=new URL(location.href);if(size.value)url.searchParams.set('size',size.value);else url.searchParams.delete('size');history.replaceState(null,'',url.pathname+url.search+url.hash);updateLinks();const lines=initial.split('\n').filter(line=>!line.startsWith(sizeLabel+': '));if(size.value)lines.splice(2,0,sizeLabel+': '+size.value);base.searchParams.set('text',lines.join('\n'));enquiry.href=base.href;});
}
const share=$('[data-share]');if(share){share.hidden=false;share.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(location.href);toast(messages.copied);}catch{toast(messages.copyHelp);}});}
const dialog=$('#lightbox');let zoomTrigger;
$('[data-zoom]')?.addEventListener('click',event=>{event.preventDefault();const src=event.currentTarget.querySelector('img'),img=dialog.querySelector('img');zoomTrigger=event.currentTarget;img.src=src.dataset.fullSrc||src.currentSrc||src.src;img.alt=src.alt;dialog.showModal();});
$('.lightbox-close')?.addEventListener('click',()=>dialog.close());
dialog?.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});
dialog?.addEventListener('close',()=>zoomTrigger?.focus());
const clearSaved=$('[data-clear-saved]');if(clearSaved){clearSaved.hidden=false;clearSaved.addEventListener('click',()=>{saved=[];try{localStorage.removeItem('mahrukh-saved');}catch{}sync();toast(messages.savedCleared);});}
sync();updateLinks();
