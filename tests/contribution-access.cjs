const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const account={signedIn:false,profile:null},context={window:{cfAccount:account}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../publications.js'),'utf8'),context);
const publications=context.window.cfPublications;
for(const state of [{signedIn:false,profile:null},{signedIn:true,profile:null},{signedIn:false,profile:{id:'stale'}}]){
 Object.assign(account,state);assert.equal(publications.canContribute,false);assert.equal(publications.highlight,'');assert.ok(!publications.invitation.includes('Upload and submit an article'));assert.ok(!publications.invitation.includes("Share What You're Learning"));assert.ok(publications.invitation.includes('Open My Account'));
}
for(const approved of [false,true]){Object.assign(account,{signedIn:true,profile:{id:'registered',approved}});assert.equal(publications.canContribute,true);assert.ok(publications.highlight.includes("Share What You're Learning"));assert.ok(publications.invitation.includes('Upload and submit an article'))}
Object.assign(account,{signedIn:false,profile:null});assert.equal(publications.highlight,'');assert.equal(publications.papers.length,15);
console.log('PASS: guest, unverified session, stale profile, registered account, approved account, and sign-out visibility.');
