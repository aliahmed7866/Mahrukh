// One set of rules for server-rendered filters and browser enhancement.
import {productCategory,productFacts} from './product-builder.mjs';

export const FILTER_KEYS = ['search','category','availability','sort'];
export function normalizeSearch(value) {
  return String(value || '').normalize('NFKC').toLocaleLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').trim();
}
export const categoryKey = item => item.product?.group || item.category;
export function searchText(item) {
  return normalizeSearch([
    ...['title','titleUr','summary','summaryUr','story','storyUr','category','categoryUr','fabric','fabricUr','includes','includesUr','care','careUr'].map(k=>item[k]),
    productCategory(item.product),productCategory(item.product,'ur'),
    ...productFacts(item.product).flat(),...productFacts(item.product,'ur').flat()
  ].join(' '));
}
export function readFilters(params, mode='catalogue') {
  return {search:(params.get('search')||'').slice(0,160),category:(params.get('category')||'').slice(0,80),
    availability:['Available','By request','Sold out'].includes(params.get('availability'))?params.get('availability'):'',
    sort:mode==='catalogue'&&['price-asc','price-desc'].includes(params.get('sort'))?params.get('sort'):'featured'};
}
export function matches(item, filters) {
  return (!filters.category||categoryKey(item)===filters.category)&&
    (!filters.availability||item.status===filters.availability)&&
    normalizeSearch(filters.search).split(/\s+/).every(term=>searchText(item).includes(term));
}
export function comparePrices(a,b,sort) {
  if(sort==='featured')return 0;
  // Unknown prices always follow known prices, in either direction.
  if(!a.price||!b.price)return (a.price?0:1)-(b.price?0:1);
  return sort==='price-desc'?b.price-a.price:a.price-b.price;
}
export function enquiryMessage(item,lang,origin,size='') {
  const title=lang==='ur'&&item.titleUr?item.titleUr:item.title;
  return lang==='ur'
    ? `السلام علیکم ماہرخ! مجھے ${title} کے بارے میں معلومات چاہیے۔\nحوالہ: ${item.id}${size?'\nسائز: '+size:''}\n${origin}/piece/${item.id}?lang=ur\nبراہ کرم دستیابی، ناپ، قیمت اور ترسیل کی تصدیق کریں۔`
    : `Assalam-o-alaikum! I’m interested in ${title}.\nReference: ${item.id}${size?'\nSize: '+size:''}\n${origin}/piece/${item.id}?lang=en\nPlease confirm availability, measurements, price and delivery.`;
}
export function offeredSizes(item) {
  if(item.product?.stitching==='unstitched')return [];
  const sizes=item.product?.sizes?.length?item.product.sizes:(item.sizes||'').split(/[,/،]/);
  return [...new Set(sizes.map(x=>x.trim()).filter(x=>x&&x.length<=40))].slice(0,20);
}
