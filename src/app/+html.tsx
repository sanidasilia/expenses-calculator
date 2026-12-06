import { ScrollViewStyleReset } from 'expo-router/html';
import { type PropsWithChildren } from 'react';

export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="el">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, viewport-fit=cover"
        />
        <meta name="theme-color" content="#0B1120" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta
          name="apple-mobile-web-app-status-bar-style"
          content="default"
        />
        <meta
          name="apple-mobile-web-app-title"
          content="Expenses"
        />
        <meta
          name="description"
          content="Expenses Calculator – Made by Silia"
        />
        <link rel="manifest" href="./manifest.json" />
        <link
          rel="apple-touch-icon"
          href="./icons/apple-touch-icon.png"
        />
        <link
          rel="icon"
          type="image/png"
          href="./icons/icon-192.png"
        />
        <ScrollViewStyleReset />
        <style>{`
          html, body {
            margin: 0;
            padding: 0;
            width: 100%;
            height: 100%;
            background-color: #0B1120;
            overscroll-behavior: none;
          }
          #root {
            height: 100%;
            width: 100%;
            display: flex;
            flex-direction: column;
          }
        `}</style>
      </head>
      <body>
        {children}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if (
                'serviceWorker' in navigator &&
                location.hostname !== 'localhost' &&
                location.hostname !== '127.0.0.1'
              ) {
                window.addEventListener('load', function () {
                  navigator.serviceWorker.register('./sw.js')
                    .then(function (registration) {
                      console.log('PWA registered:', registration.scope);
                    })
                    .catch(function (error) {
                      console.warn('PWA registration failed:', error);
                    });
                });
              }
            `
          }}
        />
      </body>
    </html>
  );
}