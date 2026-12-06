# POA PKD Yan — GitHub Pages

`index.html` sudah dimuatkan dengan reka bentuk borang/dashboard dan akan membaca 12 rekod POA serta 13 SWOT daripada `seed-data.json` pada kunjungan pertama.

## Penting: simpanan bersama

GitHub Pages ialah laman statik. Ia **tidak boleh menyimpan borang untuk semua orang** tanpa pangkalan data. Versi ini menggunakan Firebase Firestore supaya rekod yang dihantar oleh seorang pengguna boleh dipaparkan kepada pengguna lain secara masa nyata.

1. Cipta projek dalam [Firebase Console](https://console.firebase.google.com/), kemudian tambah aplikasi **Web**.
2. Aktifkan **Firestore Database** (Production mode) dan **Authentication > Sign-in method > Google**.
3. Dalam Authentication > Settings > Authorized domains, tambah domain GitHub Pages anda, contohnya `nama-akaun.github.io`.
4. Gantikan `window.FIREBASE_CONFIG = null;` dalam `firebase-config.js` dengan konfigurasi web yang Firebase beri, contohnya:

   ```js
   window.FIREBASE_CONFIG = {
     apiKey: "...",
     authDomain: "projek-anda.firebaseapp.com",
     projectId: "projek-anda",
     storageBucket: "projek-anda.firebasestorage.app",
     messagingSenderId: "...",
     appId: "..."
   };
   ```

5. Dalam Firestore Rules, gunakan peraturan berikut dahulu dan gantikan domain/e-mel dengan kumpulan staf yang dibenarkan. Ini memastikan hanya staf yang dilog masuk boleh membaca atau mengubah data.

   ```text
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       function staff() {
         return request.auth != null
           && request.auth.token.email.matches('.*@moh\\.gov\\.my');
       }
       match /poaRecords/{id} { allow read, write: if staff(); }
       match /poaSwots/{id} { allow read, write: if staff(); }
       match /poaSystem/{id} { allow read, write: if staff(); }
     }
   }
   ```

   Jika staf menggunakan domain lain, ubah ekspresi tersebut atau senaraikan e-mel yang dibenarkan. Jangan guna `allow read, write: if true` untuk data organisasi.

6. Muat naik **semua** fail dalam folder ini ke akar repositori GitHub, hidupkan GitHub Pages daripada branch tersebut, dan buka pautan laman.

Pada log masuk pertama, aplikasi akan memasukkan `seed-data.json` ke Firestore sekali sahaja. Selepas itu, semua pengguna yang sah akan melihat rekod yang sama. Sebelum Firebase disediakan, aplikasi masih boleh digunakan secara setempat pada satu pelayar sahaja.

## Fail

- `index.html` — laman borang dan dashboard.
- `app.js` — logik penapisan, eksport/import, Firestore dan log masuk Google.
- `seed-data.json` — sandaran yang dibekalkan sebagai data permulaan.
- `firebase-config.js` — tempat meletakkan konfigurasi Firebase.
