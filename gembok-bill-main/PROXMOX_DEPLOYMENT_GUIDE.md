# 📖 Panduan Lengkap Deployment Gembok-Bill di Proxmox

Dokumen ini adalah panduan lengkap dan sangat detail untuk menjalankan aplikasi Gembok-Bill di Proxmox. Panduan ini dibuat berdasarkan dokumentasi resmi aplikasi (DEPLOY_README.md, DEPLOYMENT_GUIDE.md, deploy.sh, dan Dockerfile).

Aplikasi Gembok-Bill adalah sistem billing ISP berbasis Node.js dengan fitur WhatsApp bot, monitoring Mikrotik, GenieACS integration, dan network mapping. Deployment di Proxmox bisa dilakukan dengan dua cara:
- **Menggunakan VM Ubuntu** (direkomendasikan untuk pemula, lebih stabil).
- **Menggunakan Docker Container** (lebih ringan, tapi memerlukan pengetahuan Docker).

**Waktu estimasi:** 30-60 menit untuk deployment pertama kali.

## 📋 Prasyarat
Sebelum mulai, pastikan Anda memiliki:
- **Akses ke Proxmox VE** (versi 7.x atau lebih baru) dengan hak admin.
- **Koneksi internet stabil** di server Proxmox.
- **Spesifikasi minimal VM:**
  - CPU: 2 core
  - RAM: 4 GB
  - Storage: 50 GB (untuk data dan backup)
  - Network: Bridge mode (untuk akses eksternal).
- **Pengetahuan dasar:** SSH, command line Linux.
- **Akun WhatsApp Business** (untuk bot).
- **IP Address statis** untuk server Proxmox/VM (contoh: 103.145.34.200).
- **Kredensial tambahan:** Username/password Mikrotik router dan GenieACS (jika digunakan).

**Catatan Keamanan:**
- Gunakan password kuat untuk semua akun.
- Buka hanya port yang diperlukan di firewall Proxmox (3003 untuk aplikasi, 8728 untuk Mikrotik API).
- Backup data secara rutin.

## 🔍 Langkah 0: Mengetahui IP Address Server Proxmox Anda
Sebelum mulai deployment, Anda perlu tahu IP address server Proxmox untuk akses web interface dan konfigurasi VM.

### Cara Melihat IP Proxmox dari Server Fisik:
1. **Login ke server Proxmox** via monitor/keyboard langsung atau SSH.
2. **Jalankan command:**
   ```bash
   ip addr show  # Atau ip a
   ```
   - Cari interface network (biasanya `enp0s0`, `eth0`, atau `vmbr0`).
   - Lihat bagian `inet` untuk IP address (contoh: `192.168.1.10/24`).

3. **Atau gunakan hostname:**
   ```bash
   hostname -I  # Menampilkan semua IP
   ```

4. **Atau cek via web interface** (jika sudah akses):
   - Buka browser: `https://IP_PROXMOX:8006`
   - Di dashboard Proxmox, lihat **Network** > **IP Address**.

### Jika Lupa IP Proxmox:
- **Dari router:** Login ke router (biasanya 192.168.1.1), cek DHCP leases untuk device Proxmox.
- **Scan network:** Dari komputer lain: `nmap -sn 192.168.1.0/24` (install nmap dulu).
- **Reset jika perlu:** Jika tidak bisa akses, reset Proxmox ke default (lihat dokumentasi Proxmox).

**Contoh output `ip addr show`:**
```
2: enp0s0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc pfifo_fast state UP group default qlen 1000
    link/ether 00:11:22:33:44:55 brd ff:ff:ff:ff:ff:ff
    inet 10.0.200.2/24 brd 10.0.200.255 scope global enp0s0
       valid_lft forever preferred_lft forever
```
IP Proxmox Anda adalah `10.0.200.2`.

**Catatan:** Pastikan IP ini bisa diakses dari jaringan Anda. Jika menggunakan bridge, pastikan VM mendapat IP dari range yang sama.

## 🖥️ Langkah 1: Buat Virtual Machine (VM) di Proxmox
Proxmox menggunakan VM untuk menjalankan OS. Kita akan buat VM Ubuntu 22.04 sebagai host aplikasi.

1. **Login ke Web Interface Proxmox:**
   - Buka browser: `https://10.0.200.2:8006` (ganti dengan IP Proxmox Anda jika berbeda).
   - Login dengan kredensial Proxmox (default: root, password yang Anda set saat install Proxmox).

2. **Download ISO Ubuntu:**
   - Di Proxmox, pilih node server > **local** (storage) > **ISO Images** > **Upload**.
   - Download ISO Ubuntu 22.04 LTS dari [ubuntu.com/download/server](https://ubuntu.com/download/server) (file: ubuntu-22.04.3-live-server-amd64.iso, ~1.4GB).
   - Upload ISO tersebut ke Proxmox.

3. **Buat VM Baru:**
   - Klik **Create VM** di kanan atas.
   - **General Tab:**
     - Node: Pilih node Proxmox Anda (biasanya satu node saja).
     - VM ID: 100 (atau biarkan auto).
     - Name: `gembok-bill-vm`.
   - **OS Tab:**
     - ISO Image: Pilih Ubuntu ISO yang diupload.
     - Guest OS: Linux 6.x atau lebih baru.
   - **System Tab:** Biarkan default (BIOS: SeaBIOS, Machine: q35, SCSI Controller: VirtIO SCSI).
   - **Hard Disk Tab:**
     - Bus/Device: VirtIO Block (lebih cepat).
     - Storage: local-lvm atau local (pilih yang punya space cukup).
     - Size: 50 GB (untuk aplikasi + data + backup).
     - Discard: Centang (untuk SSD).
   - **CPU Tab:** Cores: 2 (sockets: 1, cores: 2).
   - **Memory Tab:** Memory: 4096 MB (4GB).
   - **Network Tab:**
     - Model: VirtIO (paravirtualized, lebih efisien).
     - Bridge: vmbr0 (untuk akses internet, pastikan bridge sudah ada di Proxmox).
     - VLAN Tag: Kosongkan (kecuali ada VLAN khusus).
   - **Confirm:** Klik **Finish**. VM akan dibuat tapi belum start.

4. **Start VM dan Install Ubuntu:**
   - Di list VM, klik VM baru > **Start**.
   - Klik **Console** (noVNC) untuk buka virtual console.
   - Ikuti wizard instalasi Ubuntu:
     - **Language:** English (atau Indonesian jika mau).
     - **Keyboard:** Indonesian.
     - **Network:** DHCP (otomatis dapat IP dari router) ATAU set manual:
       - Subnet: 10.0.200.0/24
       - Address: 10.0.200.3 (IP untuk VM, pastikan tidak konflik)
       - Gateway: 10.0.200.1 (IP router)
       - DNS: 8.8.8.8, 1.1.1.1
     - **Proxy:** Kosongkan.
     - **Ubuntu archive mirror:** Default (Indonesia jika dekat).
     - **Storage:** Use entire disk (50GB yang kita set).
     - **Profile Setup:**
       - Your name: Ubuntu Server
       - Server name: gembok-bill
       - Username: ubuntu (mudah diingat)
       - Password: Buat password kuat (minimal 8 karakter, campur huruf/angka/simbol).
     - **SSH Setup:** Install OpenSSH server (untuk akses remote via SSH).
     - **Featured Server Snaps:** Pilih yang dibutuhkan atau skip.
   - Tunggu instalasi selesai (5-10 menit), lalu **Reboot** VM.

   **Alternatif: Akses Console VM via SSH ke Proxmox (Tanpa Web Interface)**
   - Jika Anda tidak ingin atau tidak bisa membuka web interface Proxmox (misal akses remote via PuTTY atau terminal SSH), Anda bisa akses console VM langsung dari command line Proxmox.
   - **Persyaratan:** Akses SSH ke server Proxmox sebagai root (atau user dengan hak sudo).
   - **Langkah-langkah:**
     1. **SSH ke Proxmox server:** Dari komputer Anda, gunakan PuTTY atau terminal: `ssh root@10.0.200.2` (ganti dengan IP Proxmox Anda, password root Proxmox).
        - **Troubleshooting jika Connection Timed Out (seperti error PuTTY "Network error: Connection timed out"):**
          - **Cek koneksi network:** Pastikan komputer Anda bisa ping IP Proxmox: `ping 10.0.200.2`. Jika gagal, cek kabel/router/firewall jaringan.
          - **Firewall Proxmox:** SSH ke server fisik Proxmox (jika punya akses langsung) dan jalankan `iptables -L | grep 22` atau `ufw status`. Buka port SSH: `sudo ufw allow 22` atau `iptables -A INPUT -p tcp --dport 22 -j ACCEPT`.
          - **SSH service Proxmox:** Di server Proxmox (via console fisik atau recovery mode): `systemctl status ssh` (harus active). Jika mati: `systemctl start ssh && systemctl enable ssh`.
          - **IP benar?** Konfirmasi IP Proxmox dengan `ip addr show` di server fisik.
          - **Port SSH custom:** Jika SSH bukan port 22, tambahkan `-p PORT` di command, misal `ssh -p 2222 root@10.0.200.2`.
          - **Timeout lebih lama:** Di PuTTY, set Connection > Seconds between keepalives: 30. Atau di terminal: `ssh -o ConnectTimeout=60 root@10.0.200.2`.
          - **Jaringan eksternal:** Jika akses dari luar LAN, pastikan port 22 forwarded di router ke IP Proxmox dan firewall router allow.
          - **Test dari device lain:** Coba SSH dari komputer lain untuk isolasi masalah.
     2. **Start VM jika belum start:** `qm start 100` (ganti 100 dengan VM ID Anda, cek dengan `qm list` untuk lihat VM ID).
     3. **Akses console VM:** `qm terminal 100` (ganti 100 dengan VM ID). Ini akan membuka terminal interaktif ke VM, seperti console noVNC.
        - Jika `qm terminal` tidak tersedia (versi Proxmox lama), gunakan `qm console 100` untuk serial console (tekan Enter beberapa kali jika blank).
     4. **Ikuti instalasi Ubuntu:** Sama seperti di atas, wizard instalasi akan muncul dapi terminal SSH Anda.
     5. **Keluar console:** Tekan Ctrl+C atau Ctrl+] untuk keluar dari console VM, kembali ke terminal Proxmox.
   - **Tips:** Jika koneksi lambat atau lag, gunakan web interface jika memungkinkan. Pastikan VM sudah start sebelum akses console.

5. **Akses VM via SSH:**
   - Setelah instalasi Ubuntu selesai dan VM reboot, cek IP address VM:
     - Di Proxmox web: Pilih VM > **Summary** > Lihat **IP Address** (jika DHCP, akan otomatis tampil setelah boot).
     - Atau di VM Console (noVNC): Login sebagai ubuntu, jalankan `ip addr show` atau `hostname -I` untuk lihat IP (cari baris `inet 10.0.200.x/24` di interface eth0 atau ens3).
     - Jika set manual saat instalasi: Gunakan IP yang Anda tentukan (contoh: 10.0.200.3).
     - Jika DHCP: IP mungkin 10.0.200.3 atau serupa (dari range subnet 10.0.200.0/24).
   - Dari komputer Anda: `ssh ubuntu@10.0.200.3` (ganti 10.0.200.3 dengan IP VM aktual yang Anda dapatkan di atas).
     - Contoh: Jika IP VM adalah 10.0.200.5, gunakan `ssh ubuntu@10.0.200.5`.
     - Password: Yang Anda set saat instalasi Ubuntu.
   - Jika IP DHCP berubah, cek di Proxmox web > VM > Console atau router DHCP leases.
   - Update sistem:
     ```bash
     sudo apt update && sudo apt upgrade -y
     sudo apt install curl wget nano htop -y  # Tools tambahan
     ```

**Tips:** Jika console noVNC lambat, gunakan SSH untuk instalasi lebih cepat.

## 🗂️ Langkah Alternatif 1A: Buat LXC Container (CT) di Proxmox (Lebih Ringan dari VM)
Jika ingin deployment lebih efisien resource (tidak butuh ISO install manual, lebih cepat setup, dan konsumsi RAM/CPU lebih rendah), gunakan LXC Container (CT) dengan template Ubuntu siap pakai. CT adalah container ringan berbasis OS-level virtualization, lebih efisien daripada VM penuh tapi tetap memberikan isolasi proses dan file system yang baik. Cocok untuk aplikasi server headless seperti Gembok-Bill yang tidak memerlukan GUI atau kernel custom.

**Keuntungan CT vs VM:**
- Start lebih cepat (detik vs menit).
- Lebih hemat resource (tidak ada overhead hypervisor penuh).
- Mudah backup/restore via Proxmox.

**Kekurangan:** Tidak support driver proprietary atau kernel modifikasi; jika aplikasi butuh itu, gunakan VM.

**Catatan Penting:** Pastikan Proxmox VE versi 7.x+ dengan storage yang support CT (local-lvm direkomendasikan). Template Ubuntu harus didownload terlebih dahulu. Hostname CT adalah nama internal yang akan muncul di list Proxmox dan digunakan untuk identifikasi; pilih nama deskriptif untuk kemudahan manajemen.

1. **Persiapan: Download Template Ubuntu untuk CT:**
   - Login ke web interface Proxmox (`https://10.0.200.2:8006`).
   - Pilih node server Anda di sidebar kiri > **local** (atau storage utama) > **CT Templates** > **Templates**.
   - Di daftar template, cari dan klik **Download** untuk "ubuntu-22.04-standard" (atau versi LTS terbaru seperti 24.04 jika tersedia; ukuran ~200-300MB).
   - Tunggu proses download selesai (lihat progress di task viewer bawah layar). Jika gagal, cek koneksi internet Proxmox atau coba template lain dari community (misal turnkey-core jika Ubuntu tidak ada).
   - **Troubleshooting Download:** Jika template tidak muncul, update repo Proxmox: SSH ke Proxmox > `pveam update` > refresh halaman.

2. **Buat CT Baru Langkah demi Langkah:**
   - Di dashboard Proxmox, klik tombol **Create CT** di panel atas kanan (atau right-click node > Create CT).
   - **General Tab:**
     - **Node:** Pilih node Proxmox Anda (jika multi-node, pilih yang punya resource cukup).
     - **CT ID:** Masukkan 101 (atau biarkan auto-generate; hindari konflik dengan VM ID seperti 100. ID unik di seluruh cluster).
     - **Hostname:** Isi dengan `gembok-bill-ct` (atau nama unik seperti "gembok-bill-ct-01" jika multiple instance. Ini akan jadi hostname sistem CT, muncul di list Proxmox, dan digunakan untuk DNS internal. Nama harus lowercase, tanpa spasi, gunakan hyphen untuk pemisah. Bisa diubah nanti di dalam CT dengan `hostnamectl set-hostname nama_baru` dan edit `/etc/hostname`).
     - **Password:** Buat password root yang kuat (minimal 8 karakter, campur huruf besar/kecil, angka, simbol; contoh: "P@ssw0rdG3mb0k2024"). Konfirmasi password.
     - **Unprivileged container:** Centang (direkomendasikan untuk keamanan; isolasi lebih baik).
     - Klik **Next**.
   - **Template Tab:**
     - **Storage:** Pilih storage yang sama dengan template (biasanya "local").
     - **Template:** Pilih "ubuntu-22.04-standard_22.04-1_amd64.tar.zst" (atau yang didownload).
     - Klik **Next**.
   - **Root Disk Tab:**
     - **Storage:** Pilih "local-lvm" (atau "local" jika LVM tidak ada; pastikan space >50GB).
     - **Disk size (GiB):** 50 (untuk OS, app, data, dan backup; bisa tambah nanti via resize).
     - Klik **Next**.
   - **CPU Tab:**
     - **Cores:** 2 (atau lebih jika resource server memadai; 1 socket default).
     - **Type:** host (untuk performa optimal).
     - Klik **Next**.
   - **Memory Tab:**
     - **Memory (MiB):** 4096 (4GB; minimum 2GB untuk app, tapi 4GB direkomendasikan untuk PM2 dan monitoring).
     - **Swap (MiB):** 2048 (setengah dari RAM untuk handling peak load).
     - Klik **Next**.
   - **Network Tab:**
     - **Name:** eth0 (default interface).
     - **Bridge:** vmbr0 (bridge utama untuk akses eksternal; pastikan sudah dikonfigurasi di Proxmox network settings).
     - **Model:** VirtIO (paravirtualized untuk efisiensi).
     - **VLAN Tag:** Kosongkan (kecuali setup VLAN khusus di network).
     - **IPv4:** Pilih **DHCP** (otomatis IP dari router) atau **Static**:
       - Address: 10.0.200.3/24 (ganti dengan IP bebas di subnet Proxmox, hindari konflik dengan host/VM lain).
       - Gateway (IPv4): 10.0.200.1 (IP router/gateway).
       - DNS Server: 8.8.8.8 (primary), 1.1.1.1 (secondary).
     - **IPv6:** Disable jika tidak perlu.
     - **Firewall:** Centang jika ingin firewall CT aktif.
     - Klik **Next**.
   - **DNS Tab:**
     - **DNS domain:** Kosongkan (atau isi domain lokal jika ada, misal "localdomain").
     - **DNS server:** 8.8.8.8, 1.1.1.1 (Google/Cloudflare DNS; atau DNS ISP jika lebih stabil).
     - Klik **Next**.
   - **Confirm:**
     - Review summary (pastikan hostname, ID, resource benar).
     - Centang **Start after created** jika ingin auto-start.
     - Klik **Finish**. Proxmox akan buat CT (lihat progress di task log). Waktu: 1-2 menit.

3. **Konfigurasi Awal CT Secara Detail:**
   - Setelah created, CT akan muncul di list (status "running" jika auto-start).
   - Klik CT > **Console** (pilih noVNC untuk browser atau xterm.js untuk terminal sederhana).
   - Login: Username `root`, password yang diset di step 2.
   - **Update Sistem dan Install Package Esensial:**
     ```bash
     apt update  # Update repo list (bisa lama jika pertama kali)
     apt upgrade -y  # Upgrade package existing
     apt install openssh-server curl wget nano htop git build-essential -y  # SSH untuk remote, tools umum, compiler untuk npm
     systemctl enable ssh --now  # Enable dan start SSH service
     systemctl status ssh  # Verifikasi: harus active (running)
     ```
     - **Common Error:** Jika "apt update" gagal (no internet), cek network di step 2; jalankan `ip addr show eth0` untuk konfirm IP.
   - **Buat User Non-Root (Rekomendasi Keamanan, Mirip VM):**
     ```bash
     adduser ubuntu  # Buat user 'ubuntu', ikuti prompt (password kuat, nama full opsional)
     usermod -aG sudo ubuntu  # Tambah ke grup sudo
     echo 'ubuntu ALL=(ALL:ALL) NOPASSWD:ALL' >> /etc/sudoers.d/ubuntu  # Opsional: sudo tanpa password (hati-hati)
     ```
     - Logout root dan login sebagai ubuntu untuk test: `su - ubuntu`.
   - **Konfigurasi Tambahan (Opsional):**
     - Set timezone: `timedatectl set-timezone Asia/Jakarta`.
     - Disable password auth SSH (gunakan key jika advanced): Edit `/etc/ssh/sshd_config` > `PasswordAuthentication no` > `systemctl restart ssh`.
   - **Reboot CT untuk Apply Changes:**
     ```bash
     reboot
     ```
     - Tunggu 10-20 detik, CT akan restart otomatis.

4. **Akses CT via SSH dan Verifikasi:**
   - **Cek IP CT:**
     - Di Proxmox web: Pilih CT > **Summary** > Lihat **IP Address** (muncul setelah boot jika DHCP).
     - Atau di Console CT: Login root/ubuntu > `ip addr show` (cari `inet 10.0.200.x/24` di eth0) atau `hostname -I`.
     - Jika static IP: Gunakan yang diset di step 2 (contoh: 10.0.200.3).
     - **Troubleshooting IP Tidak Muncul:** Cek bridge vmbr0 di Proxmox > Node > Network; restart CT atau set manual di CT: `nano /etc/netplan/01-netcfg.yaml` > apply dengan `netplan apply`.
   - **SSH ke CT:**
     - Dari komputer lokal: `ssh root@10.0.200.3` (ganti IP; port 22 default) atau `ssh ubuntu@IP_CT` jika buat user ubuntu.
     - Password: Yang diset di step 2 (root) atau saat adduser (ubuntu).
     - **Test Koneksi:** Jika "Connection refused", cek SSH service di CT console: `systemctl start ssh`. Jika timeout, verifikasi IP/firewall Proxmox (buka port 22 untuk CT).
     - **Advanced:** Generate SSH key di lokal (`ssh-keygen`), copy ke CT (`ssh-copy-id root@IP`), edit `/etc/ssh/sshd_config` untuk key-only.
   - **Verifikasi Setup:** Di SSH session: `free -h` (cek RAM), `df -h` (cek disk 50GB), `ping google.com` (cek internet).
   - Lanjut ke **Langkah 2 (Deployment Script)** – sama persis seperti VM, karena CT berbasis Ubuntu.

**Tips CT Tambahan:**
- **Start/Stop CT:** Di Proxmox: CT > Start/Stop, atau via CLI Proxmox: `pct start 101` / `pct stop 101`.
- **Backup CT:** Proxmox > CT > Backup > Now (otomatis ke storage; restore jika perlu).
- **Akses Console CT via SSH Proxmox (Tanpa Web):** SSH ke Proxmox root > `pct enter 101` (ganti 101 ID; masuk shell CT langsung). Keluar: `exit`.
- **Resize Resource:** Jika perlu tambah RAM/disk: Stop CT > Options > edit > Start.
- **Common Pitfall:** Jika CT freeze, cek resource host Proxmox (`pveperf` di CLI). Gunakan VM jika CT tidak kompatibel dengan app (jarang untuk Node.js).
- **Migrasi dari VM ke CT:** Backup VM > Convert ke template > Buat CT baru, tidak langsung migrasi.

## 🚀 Langkah 2: Deployment Menggunakan Script Otomatis (Direkomendasikan)
Metode ini menggunakan script `deploy.sh` yang sudah disediakan, otomatis install semuanya.

1. **Clone Repository:**
   ```bash
   cd /home/ubuntu  # Pastikan di home directory
   git clone https://github.com/alijayanet/gembok-bill
   cd gembok-bill
   ls -la  # Cek file ada: app.js, package.json, deploy.sh, dll.
   ```

2. **Jalankan Script Deployment:**
   ```bash
   chmod +x deploy.sh  # Beri permission execute
   ./deploy.sh
   ```

   **Apa yang dilakukan script ini secara detail?**
   - **Update sistem:** `sudo apt update && sudo apt upgrade -y`.
   - **Install dependencies sistem:** Node.js 20.x, npm, build-essential, python3-dev, libsqlite3-dev, curl, git.
   - **Pull code terbaru:** `git pull origin main`.
   - **Install dependencies Node.js:** `npm install` (install semua package dari package.json).
   - **Rebuild native modules:** `npm rebuild` (untuk SQLite yang butuh compile).
   - **Buat direktori:** `mkdir -p data/backup logs whatsapp-session`.
   - **Set permissions:** `chmod 755 data/ logs/ whatsapp-session/` dan `chmod 644 settings.json`.
   - **Test aplikasi:** Jalankan `npm start` selama 5 detik untuk cek error.
   - **Install PM2:** `sudo npm install -g pm2` (process manager untuk Node.js).
   - **Start aplikasi:** `pm2 start app.js --name gembok-bill`.
   - **Setup auto-start:** `pm2 startup` dan `pm2 save` (aplikasi start otomatis saat VM boot).

   **Output sukses akan menampilkan:**
   ```
   🌐 Application URLs:
     - Admin Portal: http://YOUR_IP:3002/admin/login
     - Customer Portal: http://YOUR_IP:3002
   🔧 Management Commands:
     - Check status: pm2 status gembok-bill
     - View logs: pm2 logs gembok-bill
     - Restart: pm2 restart gembok-bill
   ```
   **Catatan:** Script menggunakan port 3002 di output, tapi aplikasi default 3003 (akan kita perbaiki di settings).

3. **Konfigurasi Settings.json:**
   - Script akan copy `settings.server.template.json` ke `settings.json` jika belum ada.
   - Edit file:
     ```bash
     nano settings.json  # Atau gunakan editor favorit Anda
     ```

   **Ubah bagian penting (ganti dengan nilai Anda):**
   ```json
   {
     "admins.0": "6281947215703",  // Nomor WA admin (format internasional tanpa +)
     "admin_username": "admin",
     "admin_password": "password_baru_anda",  // UBAH dari default 'admin'!
 "server_host": "10.0.200.3",  // IP VM/CT Proxmox (yang didapat di Langkah 1/1A)
     "server_port": "3003",  // Port aplikasi (default)
 "genieacs_url": "http://10.0.200.3:7557",  // Jika pakai GenieACS di VM/CT yang sama
     "genieacs_username": "admin",
     "genieacs_password": "password_genieacs",
 "mikrotik_host": "IP_MIKROTIK_ANDA",     // IP Mikrotik router
     "mikrotik_port": "8728",  // Port API Mikrotik
     "mikrotik_user": "admin",
     "mikrotik_password": "password_mikrotik",
     "main_interface": "ether1-ISP",  // Interface Mikrotik untuk monitoring
     "pppoe_monitor_enable": true,  // Enable monitoring PPPoE
     "technician_numbers.0": "62838076656",  // Nomor WA teknisi
     "technician_group_id": "120363031495796203@g.us",  // ID grup WA teknisi
     "whatsapp_keep_alive": true,  // Keep WA connection alive
     "rx_power_warning": "-35",  // Threshold RX power warning (dBm)
     "rx_power_critical": "-37",  // Threshold RX power critical (dBm)
     "company_header": "Nama Perusahaan Anda",  // Nama perusahaan
     "footer_info": "Info Hubungi : 081947215703",
     "contact_whatsapp": "081947215703",  // Nomor support WA
     "hotspot_config": {
       "wifi_name": "GEMBOK-WIFI",  // Nama hotspot
     "hotspot_url": "http://10.0.200.3",  // URL hotspot
     "hotspot_ip": "10.0.200.3"  // IP hotspot
     },
     "payment_gateway": {
       "active": "midtrans",  // midtrans, xendit, atau tripay
       "midtrans": {
         "enabled": true,
         "production": false,  // false untuk testing
         "server_key": "SB-Mid-server-XXXXXXXXXXXXXXXXXXXXXXXX",
         "client_key": "SB-Mid-client-XXXXXXXXXXXXXXXXXXXXXXXX"
       }
     }
   }
   ```

   - Simpan (Ctrl+O, Enter, Ctrl+X).
   - Restart aplikasi: `pm2 restart gembok-bill`.

4. **Setup Database:**
   - Database SQLite dibuat otomatis di `data/billing.db` saat aplikasi pertama start.
   - Jalankan migrasi database (untuk tabel terbaru): `npm run run-sql-migrations`.
   - Backup otomatis: Aplikasi backup ke `data/backup/` setiap hari.
   - Jika ada data lama: Copy file `billing.db` ke `data/billing.db`.

5. **Setup WhatsApp Bot:**
   - Jalankan aplikasi: `pm2 start gembok-bill` (jika belum running).
   - Cek status: `pm2 status gembok-bill` (harus online).
   - Cek log: `pm2 logs gembok-bill --lines 20`.
   - QR code akan muncul di log terminal. Buka WhatsApp di HP > Linked Devices > Link a Device > Scan QR.
   - Setelah scan, bot akan connect dan session tersimpan di `whatsapp-session/`.
   - Test: Kirim `/help` ke nomor bot, harus ada response.
   - Jika error: Hapus session `rm -rf whatsapp-session/` dan restart `pm2 restart gembok-bill`.

## 🐳 Langkah Alternatif: Deployment Menggunakan Docker
Jika ingin isolasi lebih baik atau testing, gunakan Docker di VM Ubuntu.

1. **Install Docker:**
   ```bash
   sudo apt install docker.io -y
   sudo systemctl start docker
   sudo systemctl enable docker
   sudo usermod -aG docker ubuntu  # Tambah user ubuntu ke grup docker
   # Logout SSH dan login ulang agar grup aktif
   ```

2. **Build Image:**
   ```bash
   cd /home/ubuntu/gembok-bill
   docker build -t gembok-bill .  # Build image dari Dockerfile
   ```

3. **Run Container:**
   ```bash
   docker run -d \
     --name gembok-bill \
     -p 3003:3003 \  # Map port host:container (3003 di host -> 3003 di container)
     -v $(pwd)/data:/app/data \  # Mount database (persist data)
     -v $(pwd)/settings.json:/app/settings.json \  # Mount config
     -v $(pwd)/whatsapp-session:/app/whatsapp-session \  # Mount WA session
     --restart unless-stopped \  # Auto restart jika crash
     gembok-bill
   ```

4. **Verifikasi Docker:**
   ```bash
   docker ps  # Cek container running
   docker logs gembok-bill  # Cek log
   docker exec -it gembok-bill bash  # Masuk container untuk debug
   ```

**Catatan Docker:** Dockerfile expose port 3002, tapi kita map ke 3003. Jika perlu ubah, edit Dockerfile lalu rebuild.

## 🔍 Langkah 3: Verifikasi dan Testing Lengkap
1. **Akses Aplikasi:**
- Admin: `http://10.0.200.3:3003/admin/login` (Username: admin, Password: dari settings.json).
- Customer: `http://10.0.200.3:3003`.
   - Health Check: `http://10.0.200.3:3003/health` (akan return JSON status).

2. **Test Fitur Utama:**
   - **Login Admin:** Buat user admin pertama jika kosong.
   - **Dashboard:** Cek traffic, PPPoE status, RX power.
   - **WhatsApp:** Kirim pesan `/help`, `/status`, `/customers` ke bot.
   - **Mikrotik:** Pastikan koneksi (cek log untuk "Mikrotik connected").
   - **Database:** Admin > Customers > Add customer test.
   - **Export:** Admin > Reports > Export Excel.
   - **Network Mapping:** Admin > Cable Network > Add ODP.
   - **Trouble Report:** Customer portal > Buat laporan gangguan.

3. **Firewall Proxmox:**
   - Di Proxmox web: Pilih VM > Firewall > Add rule:
     - Direction: in
     - Action: ACCEPT
     - Protocol: tcp
     - Destination port: 3003
   - Atau via SSH VM: `sudo ufw allow 3003` (jika UFW aktif).

4. **Backup dan Restore:**
   - Backup manual: `cp data/billing.db data/backup/manual-$(date +%Y%m%d).db`
   - Restore: `cp data/backup/latest.db data/billing.db && pm2 restart gembok-bill`

## ⚠️ Troubleshooting (Pemecahan Masalah Detail)
### 1. **Port 3003 Tidak Bisa Diakses**
   - **Cek aplikasi listening:** `netstat -tuln | grep 3003` (harus ada LISTEN).
   - **Cek PM2:** `pm2 status` (harus online).
   - **Firewall VM/CT:** `sudo ufw status` dan `sudo ufw allow 3003`.
   - **Firewall Proxmox:** Di web Proxmox > VM/CT > Firewall > Add rule TCP 3003.
   - **IP VM/CT:** `ip addr show` (pastikan IP benar dan reachable, misal 10.0.200.3).

### 2. **Aplikasi Crash Saat Start**
   - **Log detail:** `pm2 logs gembok-bill --lines 100`.
   - **Error SQLite:** `npm rebuild sqlite3` atau `npm install sqlite3 --build-from-source`.
   - **Dependencies hilang:** `rm -rf node_modules && npm install`.
   - **Port conflict:** `lsof -i :3003` (cek apa yang pakai port).
   - **Memory:** `free -h` (pastikan RAM cukup).

### 3. **WhatsApp QR Tidak Muncul/Error**
   - **Log WA:** `pm2 logs gembok-bill | grep -i whatsapp`.
   - **Session corrupt:** `rm -rf whatsapp-session/`.
   - **Nomor WA:** Pastikan belum login di device lain (logout dulu).
   - **Network:** `ping google.com` (cek internet VM).
   - **Restart:** `pm2 restart gembok-bill`.

### 4. **Database Error ("no such column")**
   - **Jalankan migrasi:** `npm run run-sql-migrations`.
   - **Cek file migrasi:** `ls migrations/` (ada file .sql).
   - **Restore backup:** `cp data/backup/latest.db data/billing.db`.
   - **Permissions:** `chmod 644 data/billing.db`.

### 5. **Mikrotik Tidak Connect**
   - **Test koneksi:** `telnet IP_MIKROTIK_ANDA 8728` (harus connect).
   - **Settings:** Cek `mikrotik_host`, `mikrotik_user`, `mikrotik_password` di settings.json.
   - **API Mikrotik:** Di router, pastikan IP > Services > API aktif.
   - **Firewall:** Buka port 8728 di router Mikrotik.
   - **Log:** `pm2 logs gembok-bill | grep -i mikrotik`.

### 6. **Docker Container Stop**
   - **Log:** `docker logs gembok-bill`.
   - **Restart:** `docker restart gembok-bill`.
   - **Volume:** `ls -la data/` (pastikan file ada di host).
   - **Memory:** `docker stats` (cek resource usage).
   - **Rebuild:** `docker build -t gembok-bill . && docker run ...`

### 7. **Update Aplikasi**
   ```bash
   cd /home/ubuntu/gembok-bill
   git pull origin main  # Pull update
   npm install  # Install dependencies baru
   npm run run-sql-migrations  # Jalankan migrasi DB
   pm2 restart gembok-bill  # Restart aplikasi
   ```

### 8. **VM Tidak Bisa SSH**
   - **IP berubah:** Cek DHCP di router atau Proxmox VM console.
   - **SSH service:** `sudo systemctl status ssh`.
   - **Firewall VM:** `sudo ufw allow ssh`.
   - **Password:** Reset via Proxmox console jika lupa.

### 9. **Proxmox Tidak Bisa Akses Web**
   - **Service:** `systemctl status pveproxy`.
   - **Port:** `netstat -tuln | grep 8006`.
   - **Firewall:** `iptables -L` (buka port 8006).

## 📊 Fitur Lengkap yang Tersedia
- **Admin Panel:** Dashboard traffic, manajemen customers/billing/voucher, network mapping, settings.
- **WhatsApp Bot:** Command admin (/status, /customers), teknisi (/odp, /trouble), customer (/tagihan, /help).
- **Monitoring:** PPPoE connections, RX power, offline devices, auto notifications.
- **Billing:** Invoice, payment gateway (Midtrans/Xendit/Tripay), auto suspension.
- **Network:** ODP management, cable routing, technician access.
- **Security:** Role system (admin, technician, collector), session management.
- **Export:** Excel reports, database backup, financial reports.

## 📞 Support dan Dokumentasi
- **Dokumentasi Lengkap:** README.md, DEPLOYMENT_GUIDE.md di repo.
- **GitHub Issues:** [github.com/alijayanet/gembok-bill/issues](https://github.com/alijayanet/gembok-bill/issues).
- **Kontak Developer:** 081947215703 (WhatsApp).
- **Versi Saat Ini:** 2.1.1 (WhatsApp Modular + Role System + Network Mapping).
- **Update Notes:** Lihat update.md untuk changelog.

**Selamat!** Aplikasi Gembok-Bill sekarang fully deployed di Proxmox. Monitor log PM2 secara rutin dan backup data. Jika ada error, sertakan log lengkap saat minta bantuan.

**Terakhir Update Panduan:** Desember 2024
