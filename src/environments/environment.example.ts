// Plantilla de configuración del front. Los archivos reales no se versionan (.gitignore):
//   environment.ts       → ng serve / ng build --configuration development
//   environment.prod.ts  → ng build --configuration production (la imagen de nginx)
// Cópiala con esos nombres y rellena los valores. Detalle de cada variable:
// ../docs/VARIABLES-DE-ENTORNO.md (repositorio raíz).

export const environment = {
  production: false,                       // true en environment.prod.ts

  // ms-security y ms-clasificator. Detrás de nginx (Docker): '/api/security' y '/api/clasificator'.
  // En local, la URL de cada servicio (por ejemplo 'http://127.0.0.1:8080' y 'http://127.0.0.1:8081').
  url_backend: '/api/security',
  url_backend_clasificator: '/api/clasificator',

  // Proyecto de Firebase para el login con Google, GitHub y Microsoft (consola de Firebase → configuración web).
  firebase: {
    apiKey: '<FIREBASE_API_KEY>',
    authDomain: '<proyecto>.firebaseapp.com',
    projectId: '<proyecto>',
    storageBucket: '<proyecto>.firebasestorage.app',
    messagingSenderId: '<FIREBASE_MESSAGING_SENDER_ID>',
    appId: '<FIREBASE_APP_ID>',
  },

  // Clave pública (site key) de reCAPTCHA v3 (invisible, acción "login"). La secreta va en ms-security, nunca aquí.
  captchatkey: '<RECAPTCHA_SITE_KEY>',
};
