/* Shared PUBLIC catalog, used by the Crossroads app and the website library. No account/session access. */
window.cfPublicCatalog=(()=>{
'use strict';
const podcast={title:'Heartland Pastors Podcast',category:'Heartland Pastors Podcast',summary:'Conversations with Jon Beight and Will Hatfield, with practical ministry help and biblical encouragement.',links:[['Listen on Spotify','https://open.spotify.com/show/6BYqTkgXVW6X2cI5tHwE8U'],['Listen on Apple Podcasts','https://podcasts.apple.com/us/podcast/heartland-pastors/id6809927926'],['Watch on YouTube','https://www.youtube.com/channel/UCZzLCT6NFsQ2lcEtzWClwvA']]};
const originals=()=>[['Crossroads Healthy Church Playbook','Church Growth & Health','healthy-church-playbook.pdf','A shared pathway with practical Connect, Strengthen, and Multiply plays for churches growing in health and gospel reproduction.'],['Healthy Church Pathway','Church Growth & Health','pathway-booklet.pdf'],['Church Budget Health Worksheet','Church Administration','Budget'],...window.cfPublications.papers].map(p=>({title:p[0],category:p[1],local:p[2],summary:p[3]||'',code:p[4]||''})).concat(podcast);
const categories=[
 ['Church Administration','Administration','<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2M9 9h6M9 13h6M9 17h4"/>'],
 ['Church Growth & Health','Church Health','<path d="M3 12h4l3-8 4 16 3-8h4"/>'],
 ['Theological Issues','Theology','<path d="M12 5v16M12 5C8 2 4 3 2 4v15c3-1 6-1 10 2 4-3 7-3 10-2V4c-2-1-6-2-10 1Z"/>'],
 ['Discipleship','Discipleship','<circle cx="8" cy="7" r="3"/><circle cx="18" cy="9" r="2"/><path d="M2 21v-3a6 6 0 0 1 12 0v3M16 15a4 4 0 0 1 6 4v2"/>'],
 ['Leadership','Leadership','<path d="M6 22V3m0 1h13l-3 5 3 5H6"/>'],
 ['Church Multiplication & Cooperation','Multiplication','<circle cx="12" cy="4" r="2"/><circle cx="4" cy="20" r="2"/><circle cx="20" cy="20" r="2"/><path d="M12 6v5M4 18v-7h16v7M12 11v9m-3-3 3 3 3-3"/>'],
 ['Evangelism','Evangelism','<path d="m3 10 15-6v16L3 14Zm3 5 2 6h4l-2-5M21 9v6"/>'],
 ['Heartland Pastors Podcast','Heartland Pastors Podcast','<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4M8 22h8"/>']
];

const proposalTitle='Crossroads Constitution Changes 2027';
const proposalId='d29a6478-db53-4bea-8167-ce1b403723b0';
const publicPath='/rest/v1/resources?select=id,title,author_name,author_church,summary,document_path,document_mime,document_name,published_at,resource_categories(name)&status=eq.published&source_submission_id=not.is.null&order=published_at.desc,id&limit=200';
const allowedMime=new Set(['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document']);
const validDocumentPath=path=>typeof path==='string'&&/^[a-f0-9-]{36}\/[a-f0-9-]{36}\/manuscript\.(pdf|docx)$/.test(path);
function normalize(rows){
 if(!Array.isArray(rows))throw Error('Library response was not a list.');
 return rows.filter(r=>r&&r.id!==proposalId&&r.title!==proposalTitle&&validDocumentPath(r.document_path)&&allowedMime.has(r.document_mime)).map(r=>({...r,category:r.resource_categories?.name||'Ministry Articles'}));
}
function categoriesFor(items){
 return [...categories,...[...new Set(items.map(i=>i.category))].filter(c=>!categories.some(row=>row[0]===c)).sort().map(c=>[c,c,categories[2][2]])];
}
function search(items,category='',query=''){
 const q=query.trim().toLowerCase();
 return items.filter(i=>(!category||i.category===category)&&[i.title,i.category,i.summary,i.author_name,i.author_church,i.code].join(' ').toLowerCase().includes(q));
}
const latest=remote=>remote[0]||originals().filter(i=>i.code).at(-1);
async function loadPublished(request){return normalize(await request(publicPath));}
return Object.freeze({originals,categoriesFor,search,latest,loadPublished,normalize,validDocumentPath,publicPath});
})();
