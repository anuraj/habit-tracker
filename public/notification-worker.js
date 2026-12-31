self.addEventListener('notificationclick', event => {
  event.notification.close();
  if (event.action === 'dismiss') return;

  event.waitUntil((async () => {
    const data = event.notification.data;
    const url = new URL(self.registration.scope);
    if (data && typeof data.habitId === 'string' && typeof data.day === 'string') {
      url.searchParams.set('reminderHabit', data.habitId);
      url.searchParams.set('reminderDay', data.day);
      url.searchParams.set('reminderAction', event.action === 'check-in' ? 'check-in' : 'open');
    }
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = windows.find(client => {
      const current = new URL(client.url);
      return current.origin === url.origin && current.pathname.startsWith(url.pathname);
    });
    if (existing) {
      try {
        const client = await existing.focus();
        const delivered = await new Promise(resolve => {
          const channel = new MessageChannel();
          const timeout = setTimeout(() => { channel.port1.close(); resolve(false); }, 1000);
          channel.port1.onmessage = () => { clearTimeout(timeout); channel.port1.close(); resolve(true); };
          client.postMessage({ type: 'daymark-notification', url: url.href }, [channel.port2]);
        });
        if (delivered) return;
      } catch (error) {
        console.warn('Could not focus the existing Daymark window:', error);
      }
    }
    await self.clients.openWindow(url.href);
  })());
});
