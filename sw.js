
const PREFIX = 'expenses-calculator-';
const CACHE = PREFIX + '42718bd56d69ac6d';
const BASE = self.registration.scope;
const ROOT = new URL('./index.html', BASE).href;
const ASSETS = ["./_expo/static/css/global-87fd0564cfa78f37afcb8d7603e15d75.css","./_expo/static/js/web/__common-8c02f3dac6101fa516e3ceba1b7569c3.js","./_expo/static/js/web/__expo-metro-runtime-bb21d83bfcba176144b133f9db5631d8.js","./_expo/static/js/web/_layout-a4d3e3ea2fddc7873e1568866e18a1ae.js","./_expo/static/js/web/add-expense-22d77416f6bd0bf122fb946c372796d0.js","./_expo/static/js/web/analytics-becb6474fdbede5a672e1d51c731e7ec.js","./_expo/static/js/web/budgets-c2fac68ac675801ef87f85aaf7e68705.js","./_expo/static/js/web/categories-ed36ad7fca397c9de66fd3bc53d16794.js","./_expo/static/js/web/edit-expense-9f6bb283025b2298804d28f514cf315c.js","./_expo/static/js/web/entry-f5c101846fe7071cbfb9e96e261d9b24.js","./_expo/static/js/web/explore-c69ce90bfe44073d1b2cd3045de6e91b.js","./_expo/static/js/web/history-f25e241c2ddcf1108a4b1a625fe8018a.js","./_expo/static/js/web/index-fa58a2d6026da5cdc22f0aa28d0271ec.js","./_expo/static/js/web/login-ab2ae1a4350f9f3bf8402fdf84f4d1b2.js","./_expo/static/js/web/recurring-dfd6b66c37058b70c5bf60b948a713d1.js","./_expo/static/js/web/register-ec26ccf6ce1d886b3f75b5114934124d.js","./_expo/static/js/web/savings-9e9635dd14538c63368c415beff4fc90.js","./_expo/static/js/web/settings-233cc039742f9301e64fbd9587aaecad.js","./assets/assets/images/expo-badge-white.02efb8472f161bcf8afc8c8489a28fca.png","./assets/assets/images/expo-badge.6b0da8ec880685d1bd053c0f5ea9d09d.png","./assets/assets/images/react-logo.d883906de993aa65bf0ef0d1bc2ff6ad.png","./assets/assets/images/react-logo.d883906de993aa65bf0ef0d1bc2ff6ad%402x.png","./assets/assets/images/react-logo.d883906de993aa65bf0ef0d1bc2ff6ad%403x.png","./assets/assets/images/tutorial-web.c62d22797f3002396754d8cc55b0ae1a.png","./assets/node_modules/%40expo-google-fonts/material-symbols/400Regular/MaterialSymbols_400Regular.972c2d6e182c5214d505d77c956b49f0.ttf","./assets/node_modules/%40expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/AntDesign.3f78af31cca60105799838a1a7a59fbd.ttf","./assets/node_modules/%40expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Entypo.31b5ffea3daddc69dd01a1f3d6cf63c5.ttf","./assets/node_modules/%40expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/EvilIcons.140c53a7643ea949007aa9a282153849.ttf","./assets/node_modules/%40expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Feather.ca4b48e04dc1ce10bfbddb262c8b835f.ttf","./assets/node_modules/%40expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/FontAwesome.b06871f281fee6b241d60582ae9369b9.ttf","./assets/node_modules/%40expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/FontAwesome5_Brands.3b89dd103490708d19a95adcae52210e.ttf","./assets/node_modules/%40expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/FontAwesome5_Regular.1f77739ca9ff2188b539c36f30ffa2be.ttf","./assets/node_modules/%40expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/FontAwesome5_Solid.605ed7926cf39a2ad5ec2d1f9d391d3d.ttf","./assets/node_modules/%40expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/FontAwesome6_Brands.56c8d80832e37783f12c05db7c8849e2.ttf","./assets/node_modules/%40expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/FontAwesome6_Regular.370dd5af19f8364907b6e2c41f45dbbf.ttf","./assets/node_modules/%40expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/FontAwesome6_Solid.adec7d6f310bc577f05e8fe06a5daccf.ttf","./assets/node_modules/%40expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Fontisto.b49ae8ab2dbccb02c4d11caaacf09eab.ttf","./assets/node_modules/%40expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Foundation.e20945d7c929279ef7a6f1db184a4470.ttf","./assets/node_modules/%40expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Ionicons.b4eb097d35f44ed943676fd56f6bdc51.ttf","./assets/node_modules/%40expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/MaterialCommunityIcons.6e435534bd35da5fef04168860a9b8fa.ttf","./assets/node_modules/%40expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/MaterialIcons.4e85bc9ebe07e0340c9c4fc2f6c38908.ttf","./assets/node_modules/%40expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Octicons.871378c6eab492a3e689a9385dc45a12.ttf","./assets/node_modules/%40expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/SimpleLineIcons.d2285965fe34b05465047401b8595dd0.ttf","./assets/node_modules/%40expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Zocial.1681f34aaca71b8dfb70756bca331eb2.ttf","./assets/node_modules/expo-router/assets/arrow_down.017bc6ba3fc25503e5eb5e53826d48a8.png","./assets/node_modules/expo-router/assets/error.d1ea1496f9057eb392d5bbf3732a61b7.png","./assets/node_modules/expo-router/assets/file.19eeb73b9593a38f8e9f418337fc7d10.png","./assets/node_modules/expo-router/assets/forward.d8b800c443b8972542883e0b9de2bdc6.png","./assets/node_modules/expo-router/assets/pkg.ab19f4cbc543357183a20571f68380a3.png","./assets/node_modules/expo-router/assets/react-navigation/elements/back-icon-mask.0a328cd9c1afd0afe8e3b1ec5165b1b4.png","./assets/node_modules/expo-router/assets/react-navigation/elements/back-icon.35ba0eaec5a4f5ed12ca16fabeae451d.png","./assets/node_modules/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55.png","./assets/node_modules/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55%402x.png","./assets/node_modules/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55%403x.png","./assets/node_modules/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae0cdd9f15de1fcb9e5e55%404x.png","./assets/node_modules/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7.png","./assets/node_modules/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7%402x.png","./assets/node_modules/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7%403x.png","./assets/node_modules/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53114ec2838071a7e6daa7%404x.png","./assets/node_modules/expo-router/assets/react-navigation/elements/search-icon.286d67d3f74808a60a78d3ebf1a5fb57.png","./assets/node_modules/expo-router/assets/sitemap.412dd9275b6b48ad28f5e3d81bb1f626.png","./assets/node_modules/expo-router/assets/unmatched.20e71bdf79e3a97bf55fd9e164041578.png","./favicon.ico","./icons/apple-touch-icon.png","./icons/icon-192.png","./icons/icon-512.png","./index.html","./manifest.json","./metadata.json"]
  .map(file => new URL(file, BASE).href);

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(ASSETS))
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key =>
          key.startsWith(PREFIX) && key !== CACHE
        ).map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  if (!request.url.startsWith(BASE)) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      caches.open(CACHE).then(async cache =>
        (await cache.match(ROOT)) || fetch(request)
      )
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE).then(async cache => {
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok && response.type === 'basic') {
        await cache.put(request, response.clone());
      }
      return response;
    })
  );
});
