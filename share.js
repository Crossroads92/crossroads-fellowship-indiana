/* Share only the public app address, never an account or password-reset URL. */
(()=>{
 const url='https://crossroads-fellowship-indiana.vercel.app/';
 const button=document.getElementById('share-app');
 const dialog=document.getElementById('share-app-dialog');
 const link=document.getElementById('share-app-link');
 const status=document.getElementById('share-app-status');
 const copy=document.getElementById('copy-app-link');
 const native=document.getElementById('native-app-share');
 native.hidden=typeof navigator.share!=='function';
 link.value=url;
 const showLink=()=>{status.textContent='';if(!dialog.open)dialog.showModal()};
 button.onclick=showLink;
 native.onclick=async()=>{
  if(native.disabled)return;
  native.disabled=true;status.textContent='';
  try{await navigator.share({title:'Crossroads Fellowship Indiana',text:'Connect with Crossroads Fellowship: resources, events, and encouragement for our churches.',url});dialog.close()}
  catch(error){if(error?.name!=='AbortError')status.textContent='Sharing is unavailable here. Use Copy link below.'}
  finally{native.disabled=false}
 };
 copy.onclick=async()=>{
  copy.disabled=true;status.textContent='';
  try{
   if(!navigator.clipboard?.writeText)throw Error('Clipboard unavailable');
   await navigator.clipboard.writeText(url);status.textContent='Link copied. Paste it into a text message or email.';
  }catch{
   link.focus();link.select();link.setSelectionRange(0,url.length);
   status.textContent='Select and copy the link above, then paste it into a text message or email.';
  }finally{copy.disabled=false}
 };
 document.getElementById('close-app-share').onclick=()=>dialog.close();
})();
