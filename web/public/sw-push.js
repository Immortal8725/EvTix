/* Azantix Web Push handlers. Loaded by /sw.js (importScripts) so the offline shell keeps working.
   Shows a notification for each push and opens the linked Azantix page when it is tapped. */
(function () {
  function safePath(link) {
    if (typeof link !== "string" || !link.startsWith("/") || link.startsWith("//")) return "/account/notifications";
    return link;
  }

  self.addEventListener("push", function (event) {
    var data = {};
    try {
      data = event.data ? event.data.json() : {};
    } catch (e) {
      data = { body: event.data ? event.data.text() : "" };
    }
    var title = typeof data.title === "string" && data.title ? data.title : "Azantix";
    var link = safePath(data.link);
    var options = {
      body: typeof data.body === "string" ? data.body : "",
      icon: "/azantix-icon-192.png",
      badge: "/azantix-icon-192.png",
      tag: link,
      data: { link: link },
    };
    event.waitUntil(self.registration.showNotification(title, options));
  });

  self.addEventListener("notificationclick", function (event) {
    event.notification.close();
    var link = safePath(event.notification.data && event.notification.data.link);
    event.waitUntil(
      self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
        for (var i = 0; i < list.length; i++) {
          var client = list[i];
          if ("focus" in client) {
            if ("navigate" in client) {
              return client.navigate(link).then(function (c) { return c ? c.focus() : undefined; }).catch(function () { return client.focus(); });
            }
            return client.focus();
          }
        }
        return self.clients.openWindow(link);
      }),
    );
  });
})();
