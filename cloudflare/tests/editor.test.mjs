import * as productBuilder from '../public/product-builder.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {renderStudio} from '../render.mjs';
import {defaults} from '../content.mjs';
import worker,{hash} from '../worker.mjs';
import {localDB} from '../local-db.mjs';
import {renderPage} from '../render.mjs';
async function editor(){const DB=localDB();DB.raw.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));DB.raw.prepare('INSERT INTO site(id,draft,published) VALUES(1,?,?)').run(JSON.stringify(defaults),JSON.stringify(defaults));const raw='c'.repeat(64),csrf='test-csrf';DB.raw.prepare('INSERT INTO sessions VALUES(?,?,?)').run(await hash(raw),csrf,Date.now()+60000);const dom=new JSDOM(renderStudio(),{url:'https://mahrukh.test/studio',runScripts:'outside-only'});const w=dom.window;w.structuredClone=structuredClone;w.productBuilder=productBuilder;w.confirm=()=>true;w.fetch=(path,options={})=>worker.fetch(new Request(new URL(path,w.location.href),{...options,headers:{Origin:w.location.origin,Cookie:'__Host-mahrukh='+raw,...options.headers}}),{DB,AUTH_PEPPER:'test'});w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};let opened=[];w.open=url=>{const handle={location:url,opener:w,closed:false,close(){this.closed=true;}};opened.push(handle);return handle;};Object.defineProperty(w,'crypto',{value:crypto});await new vm.Script('(async()=>{'+readFileSync(new URL('../public/studio.js',import.meta.url),'utf8').replace(/^import \{([^}]+)\} from '\.\/product-builder\.mjs';/,'const {$1}=window.productBuilder;')+'})()').runInContext(dom.getInternalVMContext());const $=s=>w.document.querySelector(s),click=s=>{const el=$(s);assert.ok(el,s);el.click();},fill=(s,value)=>{const el=$(s);assert.ok(el,s);el.value=value;el.dispatchEvent(new w.Event('input',{bubbles:true}));};const tick=()=>new Promise(resolve=>setTimeout(resolve,20));return {w,DB,$,click,fill,tick,opened};}
test('editor retains words across tabs and reordering never overwrites another item',async()=>{const c=await editor();c.click('[data-tab=words]');c.fill('[data-field="copy.en.title"]','My own welcome');c.click('[data-tab=collection]');c.click('[data-edit="indigo-stories"]');c.fill('[data-field="items.0.title"]','A renamed indigo story');c.click('[data-item-move="1"]');assert.equal(c.$('[data-field="items.1.title"]').value,'A renamed indigo story');c.click('[data-save-action=save]');await c.tick();const row=c.DB.raw.prepare('SELECT * FROM site').get();const doc=JSON.parse(row.draft);assert.equal(doc.copy.en.title,'My own welcome');assert.equal(doc.items[0].title,'Chai & conversation');assert.equal(doc.items[1].title,'A renamed indigo story');assert.equal(JSON.parse(row.published).copy.en.title,defaults.copy.en.title);assert.match(c.$('#studio-status').textContent,/Draft saved privately/);});
test('mode changes require explicit publishing and server validation keeps unsaved edits',async()=>{const c=await editor();c.click('[data-mode=catalogue]');assert.equal(JSON.parse(c.DB.raw.prepare('SELECT published FROM site').get().published).mode,'portfolio');c.click('[data-save-action=publish]');assert.ok(c.$('.publish-dialog[open]'));c.click('#confirm-publish');await c.tick();assert.match(c.$('#studio-status').textContent,/WhatsApp/);assert.match(c.$('#save-status').textContent,/Unsaved/);c.click('[data-tab=contact]');c.fill('[data-field=whatsapp]','923001234567');c.fill('[data-field="copy.en.delivery"]','Delivery agreed before ordering.');c.fill('[data-field="copy.en.returns"]','Returns agreed before ordering.');c.click('[data-save-action=publish]');c.click('#confirm-publish');await c.tick();assert.match(c.$('#studio-status').textContent,/Published/);const doc=JSON.parse(c.DB.raw.prepare('SELECT published FROM site').get().published);assert.equal(doc.mode,'catalogue');assert.equal(doc.whatsapp,'923001234567');});
test('appearance order, hidden entries and preview are saved as a private draft',async()=>{const c=await editor();c.click('[data-tab=appearance]');assert.match(c.$('[data-art=festive] img').src,/threads.svg$/);assert.match(c.$('[data-art="courtyard-vector"] img').src,/courtyard.svg$/);c.click('[data-art=festive]');c.click('[data-section=roots]');c.click('[data-move=contact][data-delta="-1"]');c.click('[data-tab=collection]');c.click('[data-edit=indigo-stories]');c.$('[data-field="items.0.visible"]').checked=false;c.$('[data-field="items.0.visible"]').dispatchEvent(new c.w.Event('input'));c.click('#preview-draft');await c.tick();const row=c.DB.raw.prepare('SELECT * FROM site').get(),doc=JSON.parse(row.draft);assert.equal(doc.heroArt,'festive');assert.deepEqual(doc.sections,['collection','contact','story']);assert.equal(doc.items[0].visible,false);assert.equal(JSON.parse(row.published).items[0].visible,true);assert.equal(c.opened.length,1);assert.equal(c.opened[0].location,'/preview');assert.equal(c.opened[0].opener,null);});
test('older revision restores into editor without publishing',async()=>{const c=await editor();c.click('[data-tab=words]');c.fill('[data-field="copy.en.title"]','A later revision');c.click('[data-save-action=save]');await c.tick();c.click('[data-tab=history]');await c.tick();c.click('[data-restore="1"]');c.click('[data-tab=words]');assert.equal(c.$('[data-field="copy.en.title"]').value,defaults.copy.en.title);assert.equal(JSON.parse(c.DB.raw.prepare('SELECT draft FROM site').get().draft).copy.en.title,'A later revision');assert.match(c.$('#save-status').textContent,/Unsaved/);});
test('catalogue setup reports zero products and publishing a photographed piece makes it appear',async()=>{
 const c=await editor();
 assert.match(c.$('.collection-status').textContent,/0 clothing pieces ready.*4 editorial notes/);
 c.click('[data-mode=catalogue]');c.click('[data-tab=contact]');
 c.fill('[data-field=whatsapp]','923001234567');
 c.fill('[data-field="copy.en.delivery"]','Delivery agreed before ordering.');
 c.fill('[data-field="copy.en.returns"]','Returns agreed before ordering.');
 c.click('[data-tab=collection]');c.click('[data-add=piece]');
 assert.equal(c.$('[data-field="items.4.kind"]').value,'piece');
 assert.equal(c.$('[data-field="items.4.visible"]').checked,false);
 c.fill('[data-field="items.4.title"]','Emerald cotton suit');
 c.fill('[data-field="items.4.price"]','4500');
 c.click('[data-save-action=save]');await c.tick();
 assert.match(c.$('#studio-status').textContent,/Draft saved privately/);
 c.click('[data-save-action=publish]');
 assert.match(c.$('.publish-dialog').textContent,/0 clothing pieces ready.*4 editorial notes/);
 assert.match(c.$('.publish-dialog').textContent,/1 clothing piece\(s\) are hidden/);
 c.click('#confirm-publish');await c.tick();
 let published=JSON.parse(c.DB.raw.prepare('SELECT published FROM site').get().published);
 assert.match(renderPage(published).html,/Clothing pieces are coming soon/);
 assert.doesNotMatch(renderPage(published).html,/Emerald cotton suit/);
 const photo=crypto.randomUUID(),bytes=readFileSync(new URL('./fixtures/photo.jpg',import.meta.url));
 c.DB.raw.prepare('INSERT INTO media(id,bytes,size) VALUES(?,?,?)').run(photo,bytes,bytes.length);
 c.click('[data-media]');await c.tick();c.click(`[data-pick="${photo}"]`);
 c.click('[data-field="items.4.visible"]');
 c.click('[data-save-action=publish]');
 assert.match(c.$('.publish-dialog').textContent,/1 clothing pieces ready/);
 c.click('#confirm-publish');await c.tick();
 published=JSON.parse(c.DB.raw.prepare('SELECT published FROM site').get().published);
 assert.match(renderPage(published).html,/Emerald cotton suit/);
 assert.match(renderPage(published).html,/PKR 4,500/);
 assert.doesNotMatch(renderPage(published).html,/Clothing pieces are coming soon/);
 assert.equal((renderPage(published).html.match(/class="piece-card"/g)||[]).length,1);
 assert.match(c.$('#studio-status').textContent,/1 clothing pieces and 4 editorial notes are live/);
});
test('catalogue switch reveals the collection section and review explains when it is hidden',async()=>{
 const c=await editor();c.click('[data-tab=appearance]');c.click('[data-section=collection]');
 c.click('[data-tab=overview]');assert.match(c.$('.collection-status').textContent,/hidden on the homepage/);
 c.click('[data-mode=catalogue]');assert.doesNotMatch(c.$('.collection-status').textContent,/hidden on the homepage/);
 c.click('[data-tab=appearance]');c.click('[data-section=collection]');
 c.click('[data-save-action=publish]');assert.match(c.$('.publish-dialog').textContent,/hidden on the homepage/);
 c.click('#cancel-publish');c.click('[data-tab=collection]');c.click('[data-show-collection]');
 assert.doesNotMatch(c.$('.collection-status').textContent,/hidden on the homepage/);
});
function choose(c,key,value){const el=c.$(`[data-product="${key}"]`);assert.ok(el,key);el.value=value;el.dispatchEvent(new c.w.Event('change',{bubbles:true}));}
function startProduct(c,group,type){c.click('[data-tab=collection]');c.click('[data-add=piece]');choose(c,'group',group);choose(c,'type',type);}
test('guided suit builder fills details, saves structured choices and publishes a real product',async()=>{
 const c=await editor();startProduct(c,'sets','shalwar-kameez');choose(c,'stitching','ready');choose(c,'fabric','lawn');choose(c,'colour','emerald');choose(c,'work','embroidered');
 c.click('[data-product=components][value=dupatta]');c.click('[data-product=sizes][value=M]');
 assert.match(c.$('#description-preview').textContent,/3-piece set/);c.click('[data-apply-description]');
 assert.equal(c.$('[data-field="items.4.title"]').value,'Emerald Embroidered Shalwar kameez suit');
 assert.match(c.$('[data-field="items.4.includes"]').value,/3-piece set/);
 c.click('[data-save-action=save]');await c.tick();
 let row=c.DB.raw.prepare('SELECT draft,published FROM site').get();assert.equal(JSON.parse(row.draft).items[4].product.type,'shalwar-kameez');assert.equal(JSON.parse(row.published).items.length,4);
 c.click('[data-tab=overview]');c.click('[data-tab=collection]');const id=JSON.parse(row.draft).items[4].id;c.click(`[data-edit="${id}"]`);
 assert.equal(c.$('[data-product=fabric]').value,'lawn');assert.ok(c.$('[data-product=components][value=dupatta]').checked);
 const photo=crypto.randomUUID(),bytes=readFileSync(new URL('./fixtures/photo.jpg',import.meta.url));c.DB.raw.prepare('INSERT INTO media(id,bytes,size) VALUES(?,?,?)').run(photo,bytes,bytes.length);
 c.click('[data-media]');await c.tick();c.click(`[data-pick="${photo}"]`);c.click('[data-field="items.4.visible"]');
 c.click('[data-save-action=publish]');c.click('#confirm-publish');await c.tick();
 const published=JSON.parse(c.DB.raw.prepare('SELECT published FROM site').get().published);assert.equal(published.items[4].product.components.length,3);assert.match(renderPage(published).html,/Suits &amp; sets/);assert.match(renderPage(published,{path:'/piece/'+id}).html,/3-piece set/);
});
test('builder preserves manual text and Urdu; replacement and undo are explicit',async()=>{
 const c=await editor();startProduct(c,'upperwear','kurta');
 c.fill('[data-field="items.4.title"]','My own name');c.fill('[data-field="items.4.story"]','My personal description.');c.fill('[data-field="items.4.titleUr"]','میرا لباس');
 c.click('[data-apply-description]');assert.equal(c.$('[data-field="items.4.title"]').value,'My own name');assert.equal(c.$('[data-field="items.4.story"]').value,'My personal description.');
 c.click('#replace-copy');c.click('[data-apply-description]');assert.equal(c.$('[data-field="items.4.title"]').value,'Kurta');assert.equal(c.$('[data-field="items.4.titleUr"]').value,'میرا لباس');
 c.click('[data-undo-description]');assert.equal(c.$('[data-field="items.4.title"]').value,'My own name');assert.equal(c.$('[data-field="items.4.story"]').value,'My personal description.');
});
test('changing to a standalone bottom clears suit contents and unrelated styling',async()=>{
 const c=await editor();startProduct(c,'sets','kurta-pajama');choose(c,'sleeves','full');c.click('[data-product=components][value=dupatta]');
 choose(c,'group','lowerwear');choose(c,'type','pajama');
 assert.equal(c.$('[data-product=sleeves]'),null);assert.match(c.$('#description-preview').textContent,/only/);assert.doesNotMatch(c.$('#description-preview').textContent,/Kurta|Dupatta|Full sleeves/);
 choose(c,'stitching','unstitched');assert.equal(c.$('[data-product=sizes]'),null);assert.match(c.$('#description-preview').textContent,/stitching is not included/);
});
test('adding a similar piece keeps its details but starts hidden with a new ID',async()=>{
 const c=await editor();startProduct(c,'lowerwear','shalwar');c.click('[data-apply-description]');c.click('[data-duplicate]');
 assert.match(c.$('[data-field="items.5.title"]').value,/copy/);assert.equal(c.$('[data-field="items.5.visible"]').checked,false);assert.equal(c.$('[data-product=type]').value,'shalwar');
 c.click('[data-save-action=save]');await c.tick();const doc=JSON.parse(c.DB.raw.prepare('SELECT draft FROM site').get().draft);assert.notEqual(doc.items[4].id,doc.items[5].id);assert.equal(doc.items[5].visible,false);
});

test('Urdu product facts and policies save privately and keep RTL editor controls',async()=>{
 const c=await editor();startProduct(c,'layers','abaya');
 for(const [key,value] of Object.entries({fabricUr:'سوتی کپڑا',includesUr:'صرف عبایا',careUr:'لیبل کے مطابق دھوئیں',measurementsUr:'لمبائی کی تصدیق کریں',altUr:'عبایا کی سامنے سے تصویر'})){
  const selector=`[data-field="items.4.${key}"]`;c.fill(selector,value);assert.equal(c.$(selector).dir,'rtl');assert.equal(c.$(selector).lang,'ur');
 }
 c.click('[data-tab=contact]');c.fill('[data-field="copy.ur.delivery"]','ترسیل کا خرچ پہلے معلوم کریں۔');c.fill('[data-field="copy.ur.returns"]','واپسی کی شرائط پہلے معلوم کریں۔');
 c.click('[data-save-action=save]');await c.tick();const row=c.DB.raw.prepare('SELECT draft,published FROM site').get(),draft=JSON.parse(row.draft);
 assert.equal(draft.items[4].fabricUr,'سوتی کپڑا');assert.equal(draft.items[4].product.type,'abaya');assert.equal(draft.copy.ur.delivery,'ترسیل کا خرچ پہلے معلوم کریں۔');assert.equal(JSON.parse(row.published).items.length,4);
});
