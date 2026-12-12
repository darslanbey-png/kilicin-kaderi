# Kılıcın Kaderi — The Fate of the Blade

> “Bir kılıcın keskinliği, sahibinin kaderini belirlemez.”

16. yüzyıl Sengoku Japonya'sında geçen; **gerçek zamanlı, çok oyunculu, sunucu otoriteli**, hikâye ve seçim odaklı bir tarayıcı RPG'si.
2D izometrik dünya masaüstünde ve mobil tarayıcılarda çalışır. Farklı cihazlardan bağlanan gerçek oyuncular aynı dünyada birbirini görür, konuşur, dost ya da düşman olur, ticaret yapar, düello eder ve birbirine ihanet edebilir. Herkesin kendi hikâyesi, gizli özellikleri ve kaderi vardır. Sekiz sonun yedisi kalıcı ölümle biter.

---

## İçindekiler
1. [Hızlı başlangıç (yerel + iki cihazla test)](#1-hızlı-başlangıç)
2. [Neler çalışıyor](#2-neler-çalışıyor)
3. [Mimari](#3-mimari)
4. [Ağ protokolü](#4-ağ-protokolü)
5. [Veri tabanı](#5-veri-tabanı)
6. [Hile önleme ve güvenlik](#6-hile-önleme-ve-güvenlik)
7. [Yapılandırma (ortam değişkenleri)](#7-yapılandırma)
8. [Yayınlama: VPS, Docker, Fly.io, Render](#8-yayınlama)
9. [Yedekleme ve bakım](#9-yedekleme-ve-bakım)
10. [Testler](#10-testler)
11. [Hikâye ve kader sistemi (spoiler)](#11-hikâye-ve-kader-sistemi-spoiler)
12. [Yol haritası](#12-yol-haritası)

---

## 1. Hızlı başlangıç

**Gereken:** Node.js **22.13 veya üstü** (yerleşik `node:sqlite` kullanılır; derleme gerektiren yerel modül yoktur).

```bash
cd kilicin-kaderi
npm install
npm start
# ⚔  Kılıcın Kaderi sunucusu çalışıyor: http://localhost:3000
```

Tarayıcıda `http://localhost:3000` adresini aç → **Kayıt ol** → adını yaz (soyadı yok) → **Yeni bir hayat başlat**.

### İki farklı cihazla test (aynı Wi-Fi)
1. Sunucunun çalıştığı bilgisayarın yerel IP adresini bul:
   - Windows: `ipconfig` → “IPv4 Address” (ör. `192.168.1.42`)
   - macOS: `ipconfig getifaddr en0` · Linux: `hostname -I`
2. Telefonda `http://192.168.1.42:3000` adresini aç, **farklı bir kullanıcı adıyla** kayıt ol.
3. Bilgisayarda da başka bir hesapla gir. İki karakter Takeshi'nin evinin önünde doğar; birbirinizi görürsünüz.
4. Test edilecekler: yürü (WASD / dokun-sürükle), `Enter` ile yerel sohbet (karakterin üstünde konuşma balonu çıkar), diğer oyuncuya tıklayıp **selamla / dostluk / düello / ticaret**, sayfayı yenile veya Wi-Fi'yi kapat-aç (otomatik yeniden bağlanma, aynı konumdan devam).

> Bağlanamıyorsan: işletim sisteminin güvenlik duvarında 3000 numaralı porta izin ver. Aynı hesapla ikinci cihazdan girersen ilk cihaz bilerek düşürülür (bir karakter = bir bağlantı).

İnternet üzerinden arkadaşlarla test için [Yayınlama](#8-yayınlama) bölümüne bak (HTTPS + `wss://`).

### Kontroller
| | Masaüstü | Mobil |
|---|---|---|
| Hareket | WASD / ok tuşları, yere tıkla | ekranda parmağını sürükle (sanal çubuk), yere dokun |
| Konuş | NPC'ye tıkla ya da yakınında **E** | NPC'ye dokun ya da **Konuş** düğmesi |
| Seçim | tıkla ya da **1–6** | dokun |
| Oyuncu menüsü | oyuncuya tıkla | oyuncuya dokun |
| Sohbet | **Enter** · `/f isim mesaj` özel · `/k mesaj` klan · `/y mesaj` yerel | ✉ düğmesi |
| Yakınlaştır | fare tekerleği | — |

Altın **◆** işareti hikâyede kimi araman gerektiğini gösterir; mini haritada da görünür.

---

## 2. Neler çalışıyor

### Aşama 1 — Çok oyunculu MVP ✅
- Hesap kaydı/girişi (scrypt ile hash'lenmiş şifre, 30 günlük oturum belirteçleri; belirteçler veri tabanında SHA-256 ile saklanır).
- Karakter oluşturma (yalnızca ad; her hesabın aynı anda tek bir yaşayan karakteri olur).
- WebSocket üzerinden **sunucu otoriteli** hareket: istemci yalnızca yön gönderir, konumu sunucu hesaplar (20 Hz simülasyon, 15 Hz durum yayını).
- İstemci tarafı tahmin + uzlaştırma (kendi karakterin gecikmesiz), diğer varlıklar için 110 ms ara değerleme (akıcı hareket).
- İlgi alanı yönetimi: her oyuncuya yalnızca 24 karo yarıçapındaki varlıklar gönderilir.
- Yerel sohbet (14 karo, konuşma balonu), özel mesaj, klan sohbeti, dünya duyuruları.
- Bağlantı koparsa karakter 15 sn dünyada kalır (“z z”), otomatik yeniden bağlanma (üstel bekleme) ile aynı yerden devam.
- Gerçek zamandan türetilen **gece-gündüz döngüsü, mevsimler ve hava durumu** (kiraz yağmuru, yağmur, fırtına, sis, yaprak rüzgârı, kar). Dünya saati sunucu kapalıyken bile akar.
- NPC'ler gündüz işlerinde, gece evlerinde; oyuncu yokken de dünyada yaşarlar.
- Kalıcı veri: hesaplar, karakterler, envanter, konum, hikâye ilerlemesi, NPC hafızası, oyuncu ilişkileri, kronik, mezarlar, dünya durumu (SQLite/WAL).
- Masaüstü + mobil arayüz (dokunmatik çubuk, güvenli alan desteği).

### Aşama 2 — Hikâye ve kader ✅
- Yedi bölümün tamamı (yaş 7 → 22), 20 sahne, sahne başına 2–6 seçim, NPC ve bölüm kartları.
- Altı **gizli özellik** (Onur, Sadakat, Merhamet, Disiplin, Hırs, Bilgelik): istemciye asla gönderilmez; oyuncu kim olduğunu NPC'lerin değişen davranışlarından anlar.
- **NPC hafızası:** Takeshi yıllar önce verdiğin cevabı sana aynen geri söyler; Ren çocukken onu babana şikâyet ettiğini hatırlar; Yuki pazarda ona ne yaptığını unutmaz.
- **Sekiz son**, gizli kader koşulları, kalıcı ölüm, mezar taşı, hesap başına sekiz kiraz çiçeği (soluk = ölüm, canlı = hayatta kalınan son).
- Hayatta kalan oyuncu ronin olarak açık dünyada yaşamaya devam eder.
- Saman kuklada antrenman (dönem başına sınırlı), pazarcıdan alışveriş, Aiko'dan yiyecek, Hana'ya sargı bezi gibi küçük ama hikâyeye dokunan etkileşimler.

### Aşama 3 — Oyuncular arası sistemler ✅ (ilk sürüm)
- Selamlaşma, dostluk, ittifak, koruma, **ihanet**, düşmanlık ilanı, barış teklifi — hepsi kalıcı ve yönlü (A'nın B'ye bakışı ≠ B'nin A'ya bakışı): yakınlık, güven, düşmanlık puanları.
- **Düello:** eş zamanlı gizli hamle (Saldırı › Aldatma › Savunma › Saldırı), hasar disipline bağlı, müttefik koruması hasarı azaltır, teslim olma, bağlantısı kopan çekilmiş sayılır. Düellolar öldürmez — ölüm yalnızca kaderden gelir.
- **Ticaret:** teklif/kabul, iki taraf da yeniden doğrulanır, tek işlemde (transaction) takas.
- **İtibar:** oyunculara görünen unvan (Bilinmeyen, Tanınan, Saygın, Efsanevi / Şüpheli, Kötü şöhretli, Hain).
- **Klanlar:** Kageyama, Kurogane; hikâyeye göre klan değiştirme ya da ronin olma; klan sohbeti; klanlar arası düellolar klan nüfuzunu artırır.
- **Gerçek oyuncular kaderi etkiler:**
  - Sana güvenen gerçek dostlar (güven ≥ 3) son bölümde “yardım edenler” olarak sayılır ve hikâye metninde isimleriyle görünür.
  - Sana kin besleyen gerçek oyuncular düşman sayılır; yardım edenler düşmanlardan fazla değilse hayatta kalamazsın.
  - Gerçek bir oyuncuya ihanet etmek bir gün ortaya çıkar (Son 2'ye götürür, hayatta kalınan sonu kapatır).
  - Bir oyuncu Kawamura'yı yakarsa köy **herkes için** iki saat boyunca kömür karası kalır, duman tüter; sonradan gelen oyuncuların hikâye metni bunu adıyla anlatır.

### Nesiller boyu süren dünya ✅
- Ölen her karakter mezarlıkta isimli bir taş bırakır (`Ad — “Son”` ve vecizesi).
- **Kronik**: doğumlar, genpuku, köy olayları, ittifaklar, ihanetler, kan davası düelloları, sonlar oyun tarihiyle kaydedilir.
- **Yaşlı Fuku** (köy meydanı) bu hikâyeleri yeni gelenlere anlatır. Yıllar önce ölmüş bir hainin hikâyesi, bugün başlayan bir oyuncuya anlatılır.
- Yeni karakter eskisinin “ruhunu taşıdığı fısıldanan çocuk” olarak kroniğe girer; eski karakterin ilişkileri ve izi silinmez.

---

## 3. Mimari

```
tarayıcı (masaüstü/mobil)                         Node.js sunucusu (tek süreç)
┌──────────────────────────┐   HTTPS (REST)    ┌──────────────────────────────────────┐
│ main.js  arayüz + döngü  │ ───────────────▶ │ http.js   kayıt/giriş/karakter/kronik│
│ render.js izometrik çizim│                   │                                      │
│ input.js klavye/dokunma  │   WebSocket /ws   │ game.js   20 Hz simülasyon,          │
│ net.js   yeniden bağlanma│ ◀──────────────▶ │           15 Hz ilgi alanlı yayın    │
│                          │  niyet ▶ ◀ durum  │ social.js ilişki/düello/ticaret      │
│ /shared/map.js  ◀────────┼── aynı kod ──────▶│ story/    hikâye motoru, 8 son       │
│ /shared/constants.js     │                   │ npcs.js   NPC programları            │
└──────────────────────────┘                   │ db.js     SQLite (WAL) kalıcılık     │
                                               └──────────────────────────────────────┘
```

- **Sunucu otoritesi:** istemci yalnızca *niyet* gönderir (`yön`, `konuş`, `seç`, `teklif et`). Konum, hikâye, envanter, ilişkiler ve kader yalnızca sunucuda değişir.
- **Paylaşılan kod:** harita üretimi ve çarpışma (`shared/map.js`) hem sunucuda hem istemcide çalışır. Böylece istemci tahmini sunucuyla aynı duvarlara çarpar.
- **Kişisel hikâye katmanı + ortak dünya:** herkes aynı Takeshi'yi görür; ama Takeshi her oyuncuyla o oyuncunun bölümüne ve geçmişine göre konuşur. Dünya olayları (köyün yanması, mezarlar, kronik) ise herkes için ortaktır.
- **Kapasite:** tek süreç, hedeflenen 10–20 eş zamanlı oyuncuyu rahatça taşır (varsayılan üst sınır `MAX_PLAYERS=200`). Ölçekleme yolu için [Yol haritası](#12-yol-haritası).

### Dosyalar
```
server/index.js        HTTP + WebSocket sunucusu, kapanışta kayıt
server/game.js         dünya döngüsü, bağlantılar, sohbet, hikâye entegrasyonu, sonlar
server/social.js       ilişkiler, düello, ticaret
server/npcs.js         NPC tanımları ve gece/gündüz programları
server/story/content.js   7 bölüm, sahneler, seçimler (yalnız sunucu)
server/story/ambient.js   bölüm dışı NPC konuşmaları (davranışa göre değişir)
server/story/endings.js   8 son + gizli kader koşulları
server/story/engine.js    diyalog açma, seçim doğrulama, bölüm geçişi
server/http.js         REST API + statik dosyalar + güvenlik başlıkları
server/db.js           şema ve sorgular
shared/                harita, çarpışma, sabitler, oyun saati/hava
public/                istemci (HTML/CSS/ES modülleri, derleme adımı yok)
test/                  uçtan uca + kader testleri
deploy/                nginx, systemd, fly.io örnekleri
```

---

## 4. Ağ protokolü

Tüm mesajlar JSON. Bağlantıdan sonraki ilk mesaj `{"t":"auth","token":"…"}` olmalıdır (10 sn içinde).

**İstemci → sunucu**
| `t` | alanlar | açıklama |
|---|---|---|
| `in` | `dx, dy, s` | yön vektörü (birimden uzunsa sunucu kırpar), sıra no |
| `chat` | `ch: local\|whisper\|clan, text, to?` | 200 karakter, hız sınırlı |
| `interact` | `id` | NPC ile konuş (≤ 2,6 karo) |
| `choose` | `id` | yalnızca sunucunun o an sunduğu seçenek kimliği |
| `social` | `a: bow\|friend\|ally\|protect\|enemy\|betray\|reconcile\|duel\|accept\|decline, target, kind?, from?` | ≤ 8 karo |
| `inspect` | `target` | oyuncu menüsü bilgisi |
| `duel_move` / `duel_yield` | `move: strike\|guard\|feint` | |
| `trade_offer` / `trade_answer` | `target, give{item,qty}, ask{item,qty}` / `id, accept` | |
| `ping` | `c` | RTT ölçümü |

**Sunucu → istemci**
`welcome` (kendin, dünya saati çapası, mezarlar, köy durumu) · `s` (anlık görüntü: `e:[[eid,x,y,yön,hareket,eylem]]`, yeni varlık bilgileri `m`, görüşten çıkanlar `g`, onaylanan girdi `ack`) · `you` · `objective` · `dlg` / `dlg_reply` / `dlg_end` · `chapter` · `ending` · `chat` · `notice` · `roster` · `request` · `inspect` · `duel_*` · `trade_offer` · `inv` · `grave` · `world` · `error`.

Kapanış kodları: `4001` başka cihazdan bağlanıldı · `4003` oturum geçersiz · `4004` yaşayan karakter yok · `4005` dünya dolu · `4008` mesaj seli · `4100` karakter öldü.

REST: `POST /api/register` · `POST /api/login` · `POST /api/logout` · `GET /api/me` · `POST /api/character` · `GET /api/legends` · `GET /api/status` · `GET /healthz`.

---

## 5. Veri tabanı

SQLite (WAL kipi), tek dosya: varsayılan `data/kilic.db`. Şema sunucu açılışında otomatik oluşur.

| tablo | içerik |
|---|---|
| `accounts` | kullanıcı adı, scrypt hash, açılmış sonlar (kiraz çiçekleri) |
| `sessions` | SHA-256 ile saklanan oturum belirteçleri, bitiş zamanı |
| `characters` | ad, nesil, yaşıyor mu, statü, klan, bölüm/adım, **gizli özellikler**, bayraklar, NPC hafızası, envanter, itibar, konum, son, vecize |
| `relations` | yönlü oyuncu ilişkileri: yakınlık, güven, düşmanlık, durum |
| `chronicle` | köyün tarihi (oyun tarihiyle) |
| `graves` | mezar taşları (konum, son, vecize) |
| `world_state` | dünya saatinin çapası, Kawamura durumu, klan nüfuzu |

Ölen karakterlerin satırları silinmez (`alive=0`), ilişkileri ve kronik kayıtları kalır.

---

## 6. Hile önleme ve güvenlik

- **Hareket:** istemci konum göndermez; yön vektörü sunucuda birim uzunluğa kırpılır, hız ve çarpışma sunucuda uygulanır (ışınlanma / hız hilesi imkânsız). 600 ms girdi gelmezse karakter durur.
- **Hikâye:** sunucu, oyuncuya sunduğu seçenek nesnelerini saklar; yalnızca bunlardan birinin kimliği kabul edilir. Koşullar seçim anında yeniden doğrulanır (ör. eşya ticaretle gittiyse). Gizli özellikler ve kader koşulları istemciye hiç gönderilmez.
- **Mesafe kontrolleri:** NPC ile konuşma, sosyal eylemler, düello ve ticaret sunucuda mesafeyle doğrulanır.
- **Ticaret:** iki tarafın envanteri kabul anında yeniden kontrol edilir; takas tek veri tabanı işleminde yapılır.
- **Hız sınırları:** her bağlantı için belirteç kovası (saniyede ~45 mesaj, aşırısı atılır, sürekli selde bağlantı kesilir), sohbet için ayrı sınır, kayıt/giriş için IP başına sınır, `maxPayload` 4 KB.
- **Kimlik:** scrypt (N=16384), sabit zamanlı karşılaştırma, belirteçlerin yalnızca hash'i saklanır, bir karakter = tek etkin bağlantı.
- **İstemci:** bütün kullanıcı metinleri `textContent` ile basılır (XSS yok); sıkı **CSP**, `X-Frame-Options: DENY`, `nosniff`; statik dosyalarda dizin dışına çıkma engeli.
- **Üretimde:** `ALLOWED_ORIGINS` ile WebSocket Origin kontrolü, ters vekil arkasında `TRUST_PROXY=1`, mutlaka HTTPS/`wss://`.

---

## 7. Yapılandırma

| değişken | varsayılan | açıklama |
|---|---|---|
| `PORT` | `3000` | dinlenecek port |
| `HOST` | `0.0.0.0` | ters vekil arkasında `127.0.0.1` önerilir |
| `DB_FILE` | `./data/kilic.db` | SQLite dosyası (kalıcı diskte olmalı) |
| `MS_PER_GAME_HOUR` | `60000` | 1 oyun saati = 1 gerçek dakika → 1 gün 24 dk, 1 mevsim ≈ 2,8 saat, 1 yıl ≈ 11 saat |
| `ALLOWED_ORIGINS` | *(boş)* | virgülle ayrılmış, ör. `https://oyun.ornek.com`; boşsa kontrol yok (LAN testi) |
| `TRUST_PROXY` | otomatik | Railway/Fly/Render algılanırsa kendiliğinden açılır; nginx arkasında `1`, kapatmak için `0`. Kapalıyken tüm oyuncular tek IP sayılır ve kayıt/giriş hız sınırına takılır |
| `MAX_PLAYERS` | `200` | eş zamanlı oyuncu üst sınırı |
| `SESSION_DAYS` | `30` | oturum süresi |
| `VILLAGE_REBUILD_MS` | `7200000` | yakılan köyün yeniden kurulma süresi |
| `TRAINING_COOLDOWN_MS` | `180000` | saman kukla bekleme süresi |

---

## 8. Yayınlama

> WebSocket sunucusu sürekli çalışan bir süreç ve **kalıcı disk** ister. Vercel/Netlify gibi sunucusuz (serverless) platformlar uygun değildir.

### A) Ubuntu VPS (önerilen; Hetzner, DigitalOcean, vb.)
```bash
# 1. Node 22
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs nginx
# 2. Kod ve kullanıcı
sudo useradd --system --home /opt/kilicin-kaderi kilic
sudo mkdir -p /opt/kilicin-kaderi /var/lib/kilic && sudo chown kilic: /var/lib/kilic
sudo cp -r ./* /opt/kilicin-kaderi/ && cd /opt/kilicin-kaderi && sudo npm ci --omit=dev
# 3. Servis (deploy/kilic.service içindeki alan adını düzenle)
sudo cp deploy/kilic.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now kilic
journalctl -u kilic -f        # günlükler
# 4. nginx + HTTPS (deploy/nginx.conf içindeki alan adını düzenle)
sudo cp deploy/nginx.conf /etc/nginx/sites-available/kilic
sudo ln -s /etc/nginx/sites-available/kilic /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo apt-get install -y certbot python3-certbot-nginx && sudo certbot --nginx -d oyun.ornek.com
```
Alan adının DNS `A` kaydını sunucunun IP'sine yönlendir. nginx yapılandırmasındaki `Upgrade`/`Connection` başlıkları WebSocket için **zorunludur**.

### B) Docker
```bash
docker build -t kilicin-kaderi .
docker run -d --name kilic -p 3000:3000 -v kilic_data:/app/data --restart unless-stopped \
  -e ALLOWED_ORIGINS=https://oyun.ornek.com -e TRUST_PROXY=1 kilicin-kaderi
```
Önüne yine HTTPS sağlayan bir ters vekil (nginx, Caddy, Traefik) koy.

### C) Fly.io
```bash
cp deploy/fly.toml .            # app adını değiştir
fly launch --no-deploy --copy-config
fly volumes create kilic_data --size 1 --region fra
fly secrets set ALLOWED_ORIGINS=https://<uygulama>.fly.dev
fly deploy
```
`auto_stop_machines = "off"` ve `min_machines_running = 1` dünyanın oyuncu yokken de yaşaması içindir. **Tek makine** çalıştır (SQLite tek yazıcılıdır).

### D) Render
New → Web Service → bu depoyu bağla → Runtime: Docker → **Disk** ekle (mount path `/app/data`, 1 GB) → ortam değişkenleri: `TRUST_PROXY=1`, `ALLOWED_ORIGINS=https://<servis>.onrender.com`. Ücretsiz planda disk ve sürekli çalışma olmadığından ücretli bir plan gerekir.

---

## 9. Yedekleme ve bakım
```bash
# Sunucu çalışırken tutarlı yedek (sqlite3 CLI)
sqlite3 /var/lib/kilic/kilic.db ".backup '/var/backups/kilic-$(date +%F).db'"
# Günlük cron örneği
0 4 * * * sqlite3 /var/lib/kilic/kilic.db ".backup '/var/backups/kilic-$(date +\%F).db'" && find /var/backups -name 'kilic-*.db' -mtime +14 -delete
```
- Sunucu `SIGTERM`/`SIGINT` ile kapanırken tüm karakterleri kaydeder; konumlar ayrıca 10 sn'de bir, hikâye değişiklikleri anında kaydedilir.
- Güncelleme: kodu değiştir → `sudo systemctl restart kilic`. Oyuncular otomatik yeniden bağlanır.
- Dünya saatini sıfırlamak için `world_state` tablosundaki `epoch` anahtarını sil.

---

## 10. Testler
```bash
npm test
```
- `test/fate.js` — 13 kader senaryosu; sekiz sonun hepsinin ulaşılabildiğini, gerçek dost/düşmanların ve ihanetin kaderi değiştirdiğini doğrular.
- `test/smoke.js` — bellek içi veri tabanıyla gerçek bir sunucu açar, **iki gerçek WebSocket istemcisi** bağlar ve 34 senaryoyu doğrular: kayıt, görünürlük, hareket senkronizasyonu, hız hilesi engeli, üç sohbet kanalı, dostluk, atomik ticaret, düello, yeniden bağlanma, hikâyenin baştan sona oynanması (hayatta kalınan son), ölüm → mezar → kiraz çiçeği → 2. nesil, kronik ve Yaşlı Fuku'nun anlattıkları, sunulmamış seçenek ve uzaktan etkileşim reddi.

---

## 11. Hikâye ve kader sistemi (spoiler)

<details>
<summary>Açmak için tıkla — oyunun gizli kurallarını içerir</summary>

**Bölümler:** I Ait Olmadığın Ev (Takeshi, Ren, Aiko) · II Tahta Kılıç (3 boş zaman: Takeshi/Aiko/Akira/Hana; aç çocuk Yuki) · III İlk Gerçek Kılıç (Ren ile sınav, Takeshi'nin sorusu, Genpuku) · IV Kanla Yazılan Emir (Kawamura) · V Babanın Sırrı (Akira, Takeshi; “araştır” yolu Aiko ve Akira'yı da dinletir) · VI Efendisiz Kalanlar (klanı savun / Kurogane / ronin / isyancılarla anlaş; Ren; Hana) · VII Sonbaharın Son Günü (Yuki geri döner; son seçim).

**Son seçimler:** efendinin yanında savaş · tahtı al · intikam · Hana ile git · kılıcı kınına koy, kendi yolunu seç · yalnız git (bazıları yalnızca koşullar varsa görünür).

**Hayatta kalmak (Son 8) için “kendi yolunu seç” gerekir ve şunların hepsi:**
1. Ren ile düşmanlık kalıcı değil (bağ > −3, düşman bayrağı yok)
2. Takeshi'nin bütün gerçeği öğrenildi (Bölüm V'te araştırma yolu)
3. En az bir masum karşılıksız kurtarıldı (Yuki, Kawamura)
4. Akira'nın öğretileri dinlendi (en az 2 kez)
5. Yeterli eğitim (Disiplin ≥ 6 — saman kukla burada önemli)
6. İntikam seçilmedi
7. Yanlış emirler sorgulandı (en az 2 kez)
8. İktidardan vazgeçildi (isyana katılmadı, aşırı hırslı değil)
9. *(çok oyunculu)* Yardım edenler (Yuki, kurtarılan köy, güvenen gerçek dostlar) gerçek düşmanlardan fazla
10. *(çok oyunculu)* Ortaya çıkacak bir ihanet yok (gizli itaatsizliği Ren saklamadıysa, gerçek bir oyuncuya ihanet ettiysen, isyana katıldıysan)

Koşullar tutmazsa “kendi yolunu seç” bile ölüme götürür: Ren düşmansa Son 7, ihanet ortaya çıkarsa Son 2, intikam varsa Son 5, aksi halde Son 4.
</details>

---

## 12. Yol haritası

**Sıradaki adımlar**
- Gerçek zamanlı savaş (kılıç vuruşları, okçuluk, at) ve düşman NPC devriyeleri; şu anki tur tabanlı düello bunun ilk adımı.
- Klan savaşları: bölge kontrolü, kuşatma olayları, klan liderliği ve gerçek oyuncu lordlar.
- Oyuncu kaynaklı efsaneler: ozan NPC'lerin kronikten yeni şarkılar üretmesi, yer adlarının oyuncu eylemleriyle değişmesi (ör. “Kenji'nin köprüsü”).
- Hikâyenin dallanmasını oyuncu ilişkilerine daha fazla bağlama: gerçek bir oyuncunun Ren'in yerini alabildiği “kardeşin kılıcı” düellosu.
- Ses, animasyon atlası (sprite), daha büyük harita ve parçalı (chunk) yükleme.
- Moderasyon: sohbet filtresi, şikâyet, yönetici paneli; PWA (ana ekrana ekle).

**Ölçekleme (yüzlerce → binlerce oyuncu)**
1. SQLite → PostgreSQL (aynı sorgu katmanı, `db.js`).
2. Dünyayı bölgelere ayırıp her bölgeyi ayrı süreçte çalıştırmak; bölge geçişinde oyuncu devri.
3. Sohbet, roster ve dünya olayları için Redis pub/sub.
4. Mesajlar için ikili kodlama (ör. MessagePack) ve delta sıkıştırma.
