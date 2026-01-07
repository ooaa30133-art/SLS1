// Solo Leveling System - Service Worker
// نظام التطوير الذاتي - عامل الخدمة

const CACHE_NAME = 'solo-leveling-v1';
const STATIC_CACHE = 'solo-leveling-static-v1';
const DYNAMIC_CACHE = 'solo-leveling-dynamic-v1';

// الملفات الأساسية للتخزين المؤقت
const STATIC_ASSETS = [
    './',
    './index.html',
    './manifest.json',
    './icon-192.png',
    './icon-512.png'
];

// تثبيت عامل الخدمة
self.addEventListener('install', (event) => {
    console.log('[SW] جاري تثبيت عامل الخدمة...');
    
    event.waitUntil(
        caches.open(STATIC_CACHE)
            .then((cache) => {
                console.log('[SW] جاري تخزين الملفات الأساسية مؤقتاً...');
                return cache.addAll(STATIC_ASSETS);
            })
            .then(() => {
                console.log('[SW] تم تخزين جميع الملفات الأساسية بنجاح');
                return self.skipWaiting();
            })
            .catch((error) => {
                console.error('[SW] خطأ في تخزين الملفات:', error);
            })
    );
});

// تفعيل عامل الخدمة
self.addEventListener('activate', (event) => {
    console.log('[SW] جاري تفعيل عامل الخدمة...');
    
    event.waitUntil(
        caches.keys()
            .then((cacheNames) => {
                return Promise.all(
                    cacheNames
                        .filter((cacheName) => {
                            return cacheName.startsWith('solo-leveling-') && 
                                   cacheName !== STATIC_CACHE &&
                                   cacheName !== DYNAMIC_CACHE;
                        })
                        .map((cacheName) => {
                            console.log('[SW] جاري حذف الكاش القديم:', cacheName);
                            return caches.delete(cacheName);
                        })
                );
            })
            .then(() => {
                console.log('[SW] تم تفعيل عامل الخدمة بنجاح');
                return self.clients.claim();
            })
    );
});

// استجابة لطلبات الشبكة
self.addEventListener('fetch', (event) => {
    const { request } = event;
    const url = new URL(request.url);

    // تجاوز طلبات البيانات (localStorage, API, إلخ)
    if (url.protocol === 'chrome-extension:' || 
        url.hostname === 'localhost' ||
        request.method !== 'GET') {
        return;
    }

    // استراتيجية: Cache First, ثم Network
    event.respondWith(
        caches.match(request)
            .then((cachedResponse) => {
                if (cachedResponse) {
                    console.log('[SW] تم العثور على استجابة في الكاش:', request.url);
                    
                    // تحديث الكاش في الخلفية
                    event.waitUntil(
                        fetch(request)
                            .then((networkResponse) => {
                                if (networkResponse && networkResponse.status === 200) {
                                    caches.open(DYNAMIC_CACHE)
                                        .then((cache) => {
                                            cache.put(request, networkResponse.clone());
                                        });
                                }
                            })
                            .catch(() => {
                                // لا شيء إذا فشل الاتصال
                            })
                    );
                    
                    return cachedResponse;
                }

                // إذا لم توجد في الكاش، جلب من الشبكة
                console.log('[SW] جلب من الشبكة:', request.url);
                return fetch(request)
                    .then((networkResponse) => {
                        // التحقق من صحة الاستجابة
                        if (!networkResponse || networkResponse.status !== 200 || 
                            networkResponse.type !== 'basic') {
                            return networkResponse;
                        }

                        // تخزين الاستجابة في الكاش الديناميكي
                        const responseToCache = networkResponse.clone();
                        caches.open(DYNAMIC_CACHE)
                            .then((cache) => {
                                cache.put(request, responseToCache);
                            });

                        return networkResponse;
                    })
                    .catch((error) => {
                        console.log('[SW] خطأ في الشبكة:', error);
                        
                        // إرجاع صفحة HTML مناسبة إذا كانت موجودة
                        if (request.mode === 'navigate') {
                            return caches.match('./index.html');
                        }
                        
                        return new Response('خطأ في الاتصال', {
                            status: 503,
                            statusText: 'Service Unavailable'
                        });
                    });
            })
    );
});

// معالجة رسائل الإشعارات
self.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }
});

// معالجة الإشعارات الفورية (Push Notifications)
self.addEventListener('push', (event) => {
    console.log('[SW] استلام إشعار فوري');
    
    let data = { title: 'Solo Leveling System', body: 'لديك مهمة جديدة!', icon: 'icon-192.png' };
    
    if (event.data) {
        try {
            data = event.data.json();
        } catch (e) {
            data.body = event.data.text();
        }
    }

    const options = {
        body: data.body || body || 'لديك مهمة جديدة!',
        icon: data.icon || 'icon-192.png',
        badge: 'icon-192.png',
        vibrate: [100, 50, 100],
        data: {
            dateOfArrival: Date.now(),
            url: data.url || './index.html'
        },
        actions: [
            { action: 'view', title: 'عرض' },
            { action: 'close', title: 'إغلاق' }
        ],
        tag: 'solo-leveling-notification',
        renotify: true,
        requireInteraction: true
    };

    event.waitUntil(
        self.registration.showNotification(data.title || 'Solo Leveling System', options)
    );
});

// معالجة النقر على الإشعارات
self.addEventListener('notificationclick', (event) => {
    console.log('[SW] تم النقر على الإشعار:', event.action);
    
    event.notification.close();

    if (event.action === 'close') {
        return;
    }

    const urlToOpen = event.notification.data?.url || './index.html';

    event.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true })
            .then((windowClients) => {
                // التحقق إذا كان التطبيق مفتوحاً
                for (let client of windowClients) {
                    if (client.url.includes('./index.html') && 'focus' in client) {
                        return client.focus();
                    }
                }
                // فتح نافذة جديدة إذا لم يكن مفتوحاً
                if (clients.openWindow) {
                    return clients.openWindow(urlToOpen);
                }
            })
    );
});

// مزامنة البيانات في الخلفية (Background Sync)
self.addEventListener('sync', (event) => {
    console.log('[SW] جاري مزامنة البيانات:', event.tag);
    
    if (event.tag === 'sync-data') {
        event.waitUntil(syncData());
    }
});

// دالة مزامنة البيانات
async function syncData() {
    try {
        // يمكن إضافة منطق المزامنة هنا
        console.log('[SW] جاري مزامنة البيانات...');
        return true;
    } catch (error) {
        console.error('[SW] خطأ في المزامنة:', error);
        return false;
    }
}

// حذف البيانات المخزنة عند الحاجة
self.addEventListener('message', (event) => {
    if (event.data && event.data.action === 'clear-cache') {
        event.waitUntil(
            caches.keys().then((cacheNames) => {
                return Promise.all(
                    cacheNames.map((cacheName) => caches.delete(cacheName))
                );
            }).then(() => {
                console.log('[SW] تم حذف جميع البيانات المخزنة');
                return event.ports[0].postMessage({ success: true });
            })
        );
    }
});

console.log('[SW] تم تحميل Solo Leveling Service Worker بنجاح');
