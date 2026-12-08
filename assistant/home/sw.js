/* The Traverse home as an app (8 Dec 2026). This worker only lets the browser install the page as an app. It keeps nothing: nothing is
   stored on the device and every request goes to the server as before. */
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function () {});
