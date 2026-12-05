# Dinner KELSIP: GitHub + Netlify + Google Sheets
Laman statik (HTML/JS/CSS) dihoskan di Netlify dari GitHub. Data kehadiran, undian dan cabutan disimpan dalam Google Sheets melalui Google Apps Script.

## 1. Sediakan Google Sheets (sekali sahaja, ±5 minit)
1. Buat Google Sheet baharu (contoh: "Dinner KELSIP DB"). Tab `guests`, `votes`, `prizes`, `state` dicipta automatik.
2. Extensions > Apps Script. Padam kod sedia ada, tampal seluruh isi `apps-script/Code.gs`, Save.
3. Project Settings (gear) > Script properties > Add: `ADMIN_PIN` = PIN pilihan anda (ini PIN login admin).
4. Deploy > New deployment > jenis **Web app**.
   - Execute as: **Me**
   - Who has access: **Anyone**
   Klik Deploy, benarkan kebenaran (Advanced > Go to project), salin **Web app URL** (berakhir `/exec`).
5. Buka `config.js`, ganti `ISI_URL_WEB_APP` dengan URL tadi.
> Jika ubah `Code.gs` kemudian: Deploy > Manage deployments > edit > Version: New version. URL kekal sama.

## 2. GitHub
Dari folder `web`:

    git init
    git add .
    git commit -m "Dinner KELSIP"
    git branch -M main
    git remote add origin https://github.com/NAMA_ANDA/dinner-kelsip.git
    git push -u origin main

## 3. Netlify
1. Netlify > Add new site > Import an existing project > GitHub > pilih repo.
2. Build command: kosongkan. Publish directory: `.` (netlify.toml sudah tetapkan). Deploy.
3. Setiap `git push` akan deploy semula secara automatik.

## 4. Alamat
| Halaman | Alamat |
|---|---|
| Skrin projektor | `/screen.html` |
| Admin | `/admin.html` |
| QR Kehadiran / Undian | dijana di skrin projektor |

## 5. Sebelum majlis
1. Admin > Kehadiran: tampal senarai nama (`NAMA, L/P`). Anda juga boleh edit terus tab `guests` dalam Sheet (data dibaca semula dalam ±15 saat).
2. Admin > Cabutan: tetapkan senarai hadiah.
3. Lagu: letak fail dalam `media/audio/`, tulis nama dalam `audio.json`.
4. Latihan: "Data demo", kemudian "Reset SEMUA".

## Had yang perlu tahu
- Tiada sambungan masa nyata. Skrin dan admin tarik data setiap ±2.5 saat; telefon tetamu setiap ±10 saat. Perubahan di admin sampai ke skrin dalam 2 hingga 5 saat.
- Apps Script menerima kira-kira 30 permintaan serentak. Untuk ratusan tetamu mendaftar serentak, minta tetamu imbas QR berperingkat.
- Halaman undi dan hadir hanya menghantar ke pelayan, jadi PIN admin tidak terdedah dalam kod di GitHub.
- Folder `media/photos` ±290 MB (644 fail). Muat naik ke GitHub boleh (setiap fail di bawah 100 MB) tetapi lambat. Kecilkan gambar jika mahu.
- Selepas majlis: Deploy > Manage deployments > Archive, atau padam skrip.
