# 📘 Panduan Deployment Profesional: Proxmox LXC (Debian)

Dokumen ini adalah panduan **End-to-End** untuk men-deploy aplikasi Gembok Bill ke server **Proxmox Virtual Environment** menggunakan container **LXC Debian 11/12**. Metode ini menggunakan **GitHub** sebagai perantara agar proses update di masa depan sangat mudah (`git pull`).

---

## �️ BAGIAN 1: Persiapan di Windows (Komputer Lokal)

Sebelum upload ke server, kita harus memastikan kode siap di-push ke GitHub.

### 1.1. Cek File `.gitignore` (Wajib Aman)
File `.gitignore` sudah kami konfigurasi agar **TIDAK** meng-upload:
*   ❌ `.env` (Kunci rahasia jangan sampai bocor ke publik)
*   ❌ `node_modules` (Folder berat, nanti di-install ulang di server)
*   ❌ `data/*.db` (Database lokal jangan menimpa database server nanti)
*   ❌ `whatsapp-session` (Sesi WA tidak boleh dipindah sembarangan)

### 1.2. Upload ke GitHub
1.  Buat **Repository Baru** di GitHub (Pilih "Private" jika tidak ingin dilihat orang lain).
2.  Buka terminal/CMD di folder `gembok-bill-main` di komputer Anda.
3.  Jalankan perintah berikut:

```bash
# Inisialisasi Git (jika belum)
git init

# Tambahkan semua file (kecuali yang di-ignore)
git add .

# Simpan perubahan
git commit -m "Versi Final Production Ready"

# Hubungkan ke GitHub (ganti URL dengan repo Anda)
git remote add origin https://github.com/USERNAME_ANDA/NAMA_REPO.git

# Upload
git branch -M main
git push -u origin main
```
✅ **Hasil**: Source code Anda sekarang aman di GitHub.

---

## 🐧 BAGIAN 2: Persiapan Server (Proxmox LXC Debian)

Sekarang buka Console (Shell) di Proxmox Container (CT) Anda.

### 2.1. Update Sistem & Install Dasar
Pastikan sistem Debian terbaru.
```bash
apt update && apt upgrade -y
apt install -y curl git sqlite3 build-essential python3
```

### 2.2. Install Node.js (Versi 18 LTS)
Debian bawaan seringkali Node.js-nya jadul. Kita pakai NodeSource.
```bash
# Download setup script
curl -fsSL https://deb.nodesource.com/setup_18.x | release=-1 bash -

# Install Node.js
apt install -y nodejs

# Cek versi (Harus v18.x.x)
node -v
```

### 2.3. Install Process Manager (PM2)
PM2 berguna agar aplikasi tetap jalan walau server restart.
```bash
npm install -g pm2
```

---

## 🚀 BAGIAN 3: Deployment (Menjalankan Aplikasi)

### 3.1. Clone dari GitHub
Kita tarik kode dari GitHub ke server.
```bash
# Masuk ke folder home (atau folder tujuan lain)
cd /opt

# Clone (nanti akan diminta username/password GitHub)
git clone https://github.com/USERNAME_ANDA/NAMA_REPO.git gembok-bill

# Masuk folder
cd gembok-bill
```

### 3.2. Install Dependencies
Install library aplikasi di server.
```bash
npm install --production
```
*Catatan: `--production` menghemat ruang dengan tidak menginstall tool development.*

### 3.3. Konfigurasi Rahasia (`.env`)
Karena `.env` tidak di-upload ke GitHub, kita buat manual di server.
```bash
# Copy contoh
cp .env.example .env

# Edit file
nano .env
```
Isi dengan konfigurasi Production Anda:
```ini
SESSION_SECRET=PasswordAcakSangatPanjang_ServerProduction_2025
WHATSAPP_SECRET_KEY=KunciWADiServer
NODE_ENV=production
PORT=4555
```
*Tekan `Ctrl+X`, lalu `Y`, lalu `Enter` untuk save.*

### 3.4. Jalankan Aplikasi
```bash
# Start dengan PM2
pm2 start app.js --name "gembok-bill"

# Simpan agar otomatis jalan saat booting
pm2 startup
# (Copy paste perintah yang muncul di layar, lalu enter)
pm2 save
```

🎉 **Selamat!** Aplikasi sekarang berjalan di `http://IP_PROXMOX_CT:4555`

---

## 🛡️ BAGIAN 4: Optimasi Profesional (Nginx Reverse Proxy)
*Opsional tapi Sangat Disarankan.*

Agar akses lebih profesional (tanpa port :4555) dan aman.

### 4.1. Install Nginx
```bash
apt install -y nginx
```

### 4.2. Buat Konfigurasi Proxy
```bash
nano /etc/nginx/sites-available/gembok-bill
```
Isi dengan:
```nginx
server {
    listen 80;
    server_name domain-anda.com; # Atau IP address jika belum punya domain

    location / {
        proxy_pass http://localhost:4555;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

### 4.3. Aktifkan
```bash
ln -s /etc/nginx/sites-available/gembok-bill /etc/nginx/sites-enabled/
rm /etc/nginx/sites-enabled/default
nginx -t
systemctl restart nginx
```
Sekarang aplikasi bisa dibuka langsung di `http://IP_PROXMOX_CT` (tanpa port).

---

## 🔄 Cara Maintenance (Update Aplikasi)

Jika Anda mengedit kode di komputer lokal:
1.  **Lokal**: `git add .`, `git commit`, `git push`.
2.  **Server**:
    ```bash
    cd /opt/gembok-bill
    git pull
    npm install # (Hanya jika ada library baru)
    pm2 restart gembok-bill
    ```
