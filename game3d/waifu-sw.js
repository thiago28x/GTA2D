// Notification-only worker. No caching, fetch interception, credentials, or
// sensitive content in the lock-screen notification.
self.addEventListener("push", event=>{
  let title="New message in Turbo Vice", npc=null;
  try {
    const payload=event.data?.json();
    if (typeof payload?.title==="string" && payload.title.length<=80) title=payload.title;
    if (typeof payload?.npc==="string" && payload.npc.length<=240) npc=payload.npc;
  } catch {}
  event.waitUntil(self.registration.showNotification(title,{
    tag:"turbovice-waifu", body:"Turbo Vice", icon:"/assets/brand/turbo-vice-logo.png",data:{npc},
  }));
});
self.addEventListener("notificationclick", event=>{
  event.notification.close();
  event.waitUntil((async()=>{
    const npc=event.notification.data?.npc;
    const windows=await self.clients.matchAll({type:"window",includeUncontrolled:true});
    for (const client of windows) {
      const url=new URL(client.url);
      if (url.origin===self.location.origin && url.pathname==="/game.html" && client.focus) {
        await client.focus();
        client.postMessage({type:"turbovice-waifu-open",npc});
        return;
      }
    }
    await self.clients.openWindow("/lobby.html?waifu=1"+(npc?"#waifu="+encodeURIComponent(npc):""));
  })());
});
