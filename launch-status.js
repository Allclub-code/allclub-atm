/* Public service availability only; never reads account details. */
(() => {
  'use strict';
  let pending=null;
  const nodes=()=>document.querySelectorAll('[data-bank-status]');
  const render=(p,error=false)=>{
    for(const el of nodes()){
      const scope=el.dataset.bankStatus;
      let state='ready', label='Online';
      if(error){state='error';label='Connection unavailable';}
      else if(!p){state='checking';label='Checking connection…';}
      else if(!p.initialized){state='error';label='Setup required';}
      else if(p.bankLocked || (scope!=='all' && p.campuses[scope]) || (scope==='all' && p.campuses.main && p.campuses.west)){state='paused';label='Maintenance';}
      else if(scope==='all'&&(p.campuses.main||p.campuses.west)){state='paused';label='One campus paused';}
      el.dataset.state=state;
      el.textContent=label;
    }
  };
  const check=()=>{
    if(pending)return pending;
    let timer;
    pending=Promise.race([
      window.allclubAPI.call('public'),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Connection timed out.')),10000);})
    ]).then(p=>{
      if(!p||typeof p.initialized!=='boolean'||typeof p.bankLocked!=='boolean'||!p.campuses||
        typeof p.campuses.main!=='boolean'||typeof p.campuses.west!=='boolean')throw new Error('Invalid server response.');
      render(p);return p;
    }).catch(e=>{render(null,true);throw e;}).finally(()=>{clearTimeout(timer);pending=null;});
    return pending;
  };
  window.allclubStatus={check};
  if(document.body.hasAttribute('data-status-autostart')){
    const refresh=()=>{if(!document.hidden)check().catch(()=>{});};
    refresh();setInterval(refresh,60000);
    document.addEventListener('visibilitychange',refresh);
    window.addEventListener('online',refresh);
    window.addEventListener('offline',()=>render(null,true));
  }
})();