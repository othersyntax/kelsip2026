# Dinner KELSIP - Checkered & Classy

## Mula
    cd app && npm install && node server.js
Terminal akan papar alamat. Laptop dan telefon tetamu mesti pada Wi-Fi yang sama.

- Skrin projektor : http://<IP-laptop>:3000/screen  (klik sekali untuk skrin penuh + bunyi)
- Panel admin     : http://<IP-laptop>:3000/admin   (PIN dalam data/config.json, lalai kelsip2026)
- QR kehadiran    : /hadir   |  QR undian : /undi (dipaparkan sendiri di skrin)

## Sebelum majlis
1. Admin > Kehadiran: tampal senarai nama (NAMA, L/P). Jantina menapis calon King/Queen.
2. Admin > Cabutan: tetapkan senarai 30 hadiah.
3. Letak lagu dalam public/media/audio/ (mp3/m4a). Montaj diskalakan ikut panjang lagu.
4. Latihan: butang "Data demo", kemudian Reset SEMUA.
5. Jika IP laptop berubah, tukar "Alamat QR" di admin.

## Ujian cepat montaj
/screen?nogate&play&t=50  (mula dari saat ke-50)

Gambar ditukar kepada JPG 1600px dalam public/media/photos (jalankan ./convert.sh jika tambah gambar).
