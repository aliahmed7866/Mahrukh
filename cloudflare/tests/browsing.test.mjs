import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {defaults,validateDocument} from '../content.mjs';
import {renderPage} from '../render.mjs';
import {words} from '../locale.mjs';
import {OPTIONS,emptyProduct,chooseType,productFacts} from '../public/product-builder.mjs';
import {FILTER_KEYS,normalizeSearch,comparePrices,searchText} from '../public/catalogue.mjs';
import worker from '../worker.mjs';
import {localDB} from '../local-db.mjs';

function catalogue(){
 const doc=structuredClone(defaults);doc.mode='catalogue';doc.whatsapp='923001234567';doc.copy.en.delivery='Confirm delivery costs.';doc.copy.en.returns='Ask before ordering.';
 const product={...chooseType({...emptyProduct(),group:'sets'},'shalwar-kameez'),colour:'emerald',work:'embroidered',sizes:['S','M'],measurements:'M: chest 20 inches flat.'};
 doc.items=['first','second','unknown'].map((id,i)=>({...doc.items[0],id,title:'Test '+id,titleUr:i===0?'زمردی لباس':'',summaryUr:i===0?'سبز کڑھائی':'',storyUr:'',kind:'piece',category:'Clothing',image:'/media/00000000-0000-0000-0000-000000000000',price:[5000,2000,0][i],status:i===1?'Sold out':'Available',sizes:'S, M',fabric:'Cotton',fabricUr:'سوتی کپڑا',includes:'Kameez and shalwar',care:'Follow label',product}));return doc;
}
function dom(path='/collection',query='',lang='en') {return new JSDOM(renderPage(catalogue(),{path,lang,params:new URLSearchParams(query)}).html,{url:'https://mahrukh.test'+path+(query?'?'+query:''),runScripts:'outside-only'});}
function activate(window){window.FILTER_KEYS=FILTER_KEYS;window.normalizeSearch=normalizeSearch;window.comparePrices=comparePrices;window.eval(readFileSync(new URL('../public/site.js',import.meta.url),'utf8').replace(/^import .*;\n/,''));}
const shown=document=>[...document.querySelectorAll('.collection .piece-card:not([hidden])')].map(x=>x.dataset.id);

test('both language dictionaries cover the same customer interface and help keys',()=>{
 assert.deepEqual(Object.keys(words.en).sort(),Object.keys(words.ur).sort());
 for(const [key,value] of Object.entries(words.ur))assert.ok(value?.length,'Missing Urdu: '+key);
 for(const list of Object.values(OPTIONS))for(const option of list)assert.ok(option.ur,'Missing option: '+option.value);
 assert.match(productFacts(catalogue().items[0].product,'ur').flat().join(' '),/زمردی|کڑھائی/);
});
test('legacy documents accept optional Urdu facts without changing inventory identity',()=>{
 const doc=catalogue();for(const item of doc.items)for(const key of ['altUr','fabricUr','careUr','includesUr','measurementsUr'])delete item[key];
 const valid=validateDocument(doc);assert.equal(valid.items[0].fabric,'Cotton');assert.equal(valid.items[0].fabricUr,'');assert.equal(valid.items[0].price,5000);
 doc.items[0].careUr='الگ دھوئیں';assert.equal(validateDocument(doc).items[0].careUr,'الگ دھوئیں');
 doc.items[0].careUr='x'.repeat(601);assert.throws(()=>validateDocument(doc),/careUr/);
});
test('server filters search both scripts, availability and stable categories without JavaScript',()=>{
 const view=dom('/collection','search=كڑھائی سبز&category=sets&availability=Available','ur');
 assert.deepEqual(shown(view.window.document),['first']);
 const link=new URL(view.window.document.querySelector('[data-language=en]').href);
 assert.equal(link.searchParams.get('category'),'sets');assert.equal(link.searchParams.get('search'),'كڑھائی سبز');
 assert.equal(view.window.document.querySelector('form[role=search]').method,'get');
 view.window.close();
});
test('price sorting leaves unknown prices last in both directions and ignores prices in portfolio mode',()=>{
 for(const [sort,expected] of [['price-asc',['second','first','unknown']],['price-desc',['first','second','unknown']]]){
 const view=dom('/collection','sort='+sort);assert.deepEqual(shown(view.window.document),expected);view.window.close();}
 const doc=catalogue();doc.mode='portfolio';const html=renderPage(doc,{params:new URLSearchParams('sort=price-asc')}).html;assert.doesNotMatch(html,/name="sort"|PKR 5,000|data-price="5000"/);
});
test('empty server results remain recoverable and malicious queries are escaped',()=>{
 const view=dom('/collection','search='+encodeURIComponent('"><script>alert(1)</script>'));
 assert.equal(shown(view.window.document).length,0);assert.equal(view.window.document.querySelector('#empty-state').hidden,false);
 assert.equal(view.window.document.querySelector('input[name=search]').value,'"><script>alert(1)</script>');
 assert.equal(view.window.document.querySelectorAll('script').length,1);view.window.close();
});
test('Urdu help, privacy and error pages have translated headings and accessibility labels',()=>{
 for(const path of ['/fabric-and-fit','/privacy','/missing']){
 const view=dom(path,'','ur'),document=view.window.document;
 assert.equal(document.documentElement.dir,'rtl');assert.match(document.querySelector('h1').textContent,/[\u0600-\u06ff]/);
 assert.equal(document.querySelector('.skip-link').textContent,words.ur.skip);assert.match(document.querySelector('footer a[href*="privacy"]').href,/lang=ur/);view.window.close();}
});
test('seller English fallbacks have labels and language markup; metadata stays plain text',()=>{
 const view=dom('/piece/second','','ur'),document=view.window.document;
 assert.equal(document.querySelector('h1 [lang=en]').textContent,'EnglishTest second');
 assert.match(document.querySelector('.detail-copy dl').textContent,/سوتی کپڑا/);
 assert.equal(document.querySelector('meta[name=description]').content,catalogue().copy.ur.intro);
 const doc=catalogue();doc.copy.ur.intro='';const fallback=new JSDOM(renderPage(doc,{lang:'ur'}).html);
 assert.equal(fallback.window.document.querySelector('meta[name=description]').content,doc.copy.en.intro);view.window.close();fallback.window.close();
});
test('Urdu enquiry preserves reference and validated size; sold-out products cannot enquire',()=>{
 const view=dom('/piece/first','size=M&category=sets','ur'),document=view.window.document;
 const draft=new URL(document.querySelector('[data-enquiry]').href).searchParams.get('text');assert.match(draft,/السلام علیکم/);assert.match(draft,/حوالہ: first/);assert.match(draft,/سائز: M/);
 assert.equal(new URL(document.querySelector('[data-language=en]').href).searchParams.get('size'),'M');
 assert.equal(document.querySelector('[name=size]').value,'M');view.window.close();
 const sold=dom('/piece/second');assert.equal(sold.window.document.querySelector('[data-enquiry]'),null);sold.window.close();
 const invalid=dom('/piece/first','size=INVENTED');assert.equal(invalid.window.document.querySelector('[name=size]').value,'');invalid.window.close();
});
test('client filters, saved pieces, URL state and language links stay together',()=>{
 const view=dom(),w=view.window,d=w.document;activate(w);
 d.querySelector('[data-save=first]').click();assert.deepEqual(JSON.parse(w.localStorage.getItem('mahrukh-saved')),['first']);
 d.querySelector('.saved-filter').click();assert.deepEqual(shown(d),['first']);
 const search=d.querySelector('[name=search]');search.value='زمردی';search.dispatchEvent(new w.Event('input'));
 const link=new URL(d.querySelector('[data-language=ur]').href);assert.equal(link.searchParams.get('saved'),'1');assert.equal(link.searchParams.get('search'),'زمردی');
 const pieceLink=new URL(d.querySelector('[data-piece-link]').href);assert.equal(pieceLink.searchParams.get('saved'),'1');
 d.querySelector('#clear-filters').click();assert.equal(shown(d).length,3);assert.equal(w.location.search,'');assert.equal(d.activeElement,search);view.window.close();
});
test('remembered saved filtering survives language navigation',()=>{
 const view=dom('/collection','lang=ur&saved=1','ur');view.window.localStorage.setItem('mahrukh-saved','["first","hidden-private"]');activate(view.window);
 assert.deepEqual(shown(view.window.document),['first']);assert.equal(view.window.document.querySelector('[data-saved-count]').textContent,'1');view.window.close();
});
test('size changes update the enquiry and language URL without sending a message',()=>{
 const view=dom('/piece/first','lang=ur','ur'),w=view.window,d=w.document;activate(w);const size=d.querySelector('[name=size]');
 size.value='M';size.dispatchEvent(new w.Event('change'));let draft=new URL(d.querySelector('[data-enquiry]').href).searchParams.get('text');assert.match(draft,/سائز: M/);
 assert.equal(new URL(d.querySelector('[data-language=en]').href).searchParams.get('size'),'M');
 size.value='S';size.dispatchEvent(new w.Event('change'));draft=new URL(d.querySelector('[data-enquiry]').href).searchParams.get('text');assert.match(draft,/سائز: S/);assert.doesNotMatch(draft,/سائز: M/);view.window.close();
});
test('blocked browser storage does not break Urdu saved feedback or filtering',()=>{
 const view=dom('/collection','','ur'),w=view.window;Object.defineProperty(w,'localStorage',{get(){throw Error('blocked');}});activate(w);
 w.document.querySelector('[data-save=first]').click();assert.equal(w.document.querySelector('.toast').textContent,words.ur.savedLocal);w.document.querySelector('.saved-filter').click();assert.deepEqual(shown(w.document),['first']);w.close();
});
test('language dropdown and mobile menu close with Escape and restore keyboard focus',()=>{
 const view=dom(),w=view.window,d=w.document;activate(w);const menu=d.querySelector('.menu-toggle');menu.click();assert.equal(menu.getAttribute('aria-expanded'),'true');d.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape'}));assert.equal(menu.getAttribute('aria-expanded'),'false');assert.equal(d.activeElement,menu);
 const picker=d.querySelector('.language-picker');picker.open=true;d.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape'}));assert.equal(picker.open,false);assert.equal(d.activeElement,picker.querySelector('summary'));w.close();
});
function fixture(){const DB=localDB();DB.raw.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));DB.raw.prepare('INSERT INTO site(id,draft,published) VALUES(1,?,?)').run(JSON.stringify(defaults),JSON.stringify(catalogue()));return {DB};}
test('language cookie survives reloads without altering studio sessions or database content',async()=>{
 const env=fixture();const before=env.DB.raw.prepare('SELECT * FROM site').get();
 const selected=await worker.fetch(new Request('https://mahrukh.test/collection?lang=ur'),env);
 assert.match(selected.headers.get('Set-Cookie'),/^mahrukh_language=ur;.*HttpOnly; Secure; SameSite=Lax/);
 assert.equal(selected.headers.get('Cache-Control'),'no-store');assert.equal(selected.headers.get('Content-Language'),'ur');
 const next=await worker.fetch(new Request('https://mahrukh.test/privacy',{headers:{Cookie:'__Host-mahrukh='+'a'.repeat(64)+'; mahrukh_language=ur'}}),env);
 assert.match(await next.text(),/lang="ur" dir="rtl"/);assert.equal(next.headers.get('Set-Cookie'),null);
 const explicit=await worker.fetch(new Request('https://mahrukh.test/privacy?lang=en',{headers:{Cookie:'mahrukh_language=ur'}}),env);assert.equal(explicit.headers.get('Content-Language'),'en');assert.deepEqual(env.DB.raw.prepare('SELECT * FROM site').get(),before);env.DB.raw.close();
});
test('asset revalidation returns no body and public headers without querying private state',async()=>{
 const env={DB:{prepare(){throw Error('Assets must not query D1');}}};const first=await worker.fetch(new Request('https://mahrukh.test/site.css'),env);
 const cached=await worker.fetch(new Request('https://mahrukh.test/site.css',{headers:{'If-None-Match':first.headers.get('ETag')}}),env);
 assert.equal(cached.status,304);assert.equal(await cached.text(),'');assert.equal(cached.headers.get('X-Content-Type-Options'),'nosniff');
});
