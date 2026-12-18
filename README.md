# ytm-heos-bridge (YouTube Music Cast → Denon HEOS Bridge)

Leichtgewichtiger, selbstgehosteter Docker-Container, der als Brücke zwischen der offiziellen **YouTube Music App** (Android / iOS) und einem **Denon / Marantz AVR mit HEOS** (z. B. Denon AVR-X2600H) fungiert.

Die Bridge meldet sich per **DIAL / YouTube Lounge API** (`yt-cast-receiver`) als Cast-Empfänger im LAN an, löst ausgewählte Titel serverseitig mit `yt-dlp` auf, transkodiert sie per `ffmpeg` (FLAC, MP3 320 kbps oder AAC 256 kbps) und spielt den HTTP-Audiostream direkt über die **HEOS-CLI (TCP Port 1255)** auf dem Receiver ab.

---

## Features

- **YouTube Music Cast-Empfänger (`yt-cast-receiver`)**: Automatische Erkennung im Cast-Menü (SSDP/DIAL) und manuelle Kopplung per **TV-Code** (ideal bei VLANs/getrennten Subnetzen).
- **Zwei Streaming-Modi** (in der Web-UI umschaltbar):
  - **Ohne Pausen (Continuous / Gapless Stream)**: Ein durchgehender HTTP-Stream (`/stream/live.flac|mp3|aac`) mit internem 44.1 kHz / 16-bit PCM-Mixer. Titelwechsel, Skip und Seek laufen ohne Unterbrechung weiter. Bei Pause/Leerlauf wird Stille gesendet, bis nach dem konfigurierbaren Idle-Timeout der Receiver sauber gestoppt wird.
  - **Standard (Track-basiert)**: Eigene Stream-URL pro Song, geringste Leerlauf-Last, direktes Seeking.
- **Pre-Fetching**: Löst die Stream-URL des nächsten Songs in der Queue bereits vorab auf.
- **HEOS-CLI-Controller (Port 1255)**: Automatische SSDP-Erkennung (`ACT-Denon`), Player-Auswahl (`pid`), Auto-Reconnect, Heartbeat und bidirektionale Lautstärke-/Mute-Synchronisation.
- **Integrierte Web-UI**: Dashboard mit Now Playing, TV-Kopplungscode, HEOS-/Audio-/Netzwerk-Konfiguration, `cookies.txt`-Upload, In-App-Update für `yt-dlp` und Live-Logs per SSE.

---

## Schnellstart mit Docker Compose

1. Repository klonen oder in das Projektverzeichnis wechseln:
   ```bash
   cd yt-heos-bridge
   ```

2. Container bauen und starten:
   ```bash
   docker compose up -d --build
   ```

3. Web-Oberfläche im Browser öffnen:
   ```text
   http://<HOST-IP>:8080
   ```

> **Hinweis zu `network_mode: host`**: Im `docker-compose.yml` ist `network_mode: host` aktiviert, da sowohl die YouTube-Cast-Erkennung (DIAL/SSDP) als auch die Denon-HEOS-Suche auf UDP-Multicast (`239.255.255.250:1900`) im lokalen Netzwerk basieren.

---

## Einrichtung in der Web-UI

1. **HEOS-Tab öffnen**:
   - Auf **„Im Netzwerk suchen“** klicken (oder die IP des Denon Receivers manuell eingeben) und speichern.
   - Sobald der Status auf **Verbunden** steht, unter **HEOS-Player (PID)** den gewünschten Receiver auswählen und speichern.
2. **Netzwerk & Cast-Tab prüfen**:
   - Gewünschten **Anzeigenamen** vergeben (z. B. `Denon X2600H`).
   - Falls der Docker-Host mehrere Netzwerkkarten besitzt (z. B. Proxmox/VLANs), unter **Host-IP-Override** die IP-Adresse wählen, unter der der Denon Receiver den Host erreichen kann.
3. **Audio & Stream-Tab**:
   - Zwischen **„Ohne Pausen (Continuous Stream)“** (Standard) und **„Standard (Track-basiert)“** wählen.
   - Ausgabeformat festlegen: **FLAC** (Standard, verlustfrei), **MP3 (320 kbps)** oder **AAC (256 kbps)**.
4. **Optional – YouTube Cookies (`cookies.txt`)**:
   - Im Tab **YouTube / yt-dlp** eine Netscape-`cookies.txt` hochladen oder einfügen, um YouTube Music Premium (höhere Audio-Bitrate) zu nutzen und Bot-Sperren zu vermeiden.
   - Mit **„yt-dlp jetzt aktualisieren“** kann `yt-dlp` jederzeit direkt im `/data`-Volume aktualisiert werden.

---

## Kopplung mit der YouTube Music App

### Variante A: Automatisches Cast-Icon (gleiches Subnetz)
1. YouTube Music App auf Android oder iOS öffnen.
2. Oben auf das **Cast-Symbol** tippen.
3. Den konfigurierten Gerätenamen (z. B. `Denon X2600H`) auswählen und Musik abspielen.

### Variante B: Manuelle Kopplung per TV-Code (VLANs / getrennte Subnetze)
1. In der Web-UI auf dem **Dashboard** den angezeigten **TV-Kopplungscode** ablesen.
2. In der YouTube Music App auf **Cast-Symbol → Mit TV-Code verknüpfen** tippen.
3. Code eingeben und bestätigen – das Gerät bleibt danach gespeichert.

---

## Persistente Daten (`/data`)

Alle Einstellungen und Daten werden im gemounteten Volume `./data:/data` abgelegt:

- `/data/config.json` – Bridge-, HEOS-, Audio- und Netzwerkkonfiguration
- `/data/cast-store.json` – Persistierte YouTube-Lounge-Session & Kopplungsdaten
- `/data/cookies.txt` – Optionale YouTube-Cookies
- `/data/bin/yt-dlp` – Persistierte `yt-dlp`-Updates aus der Web-UI

---

## Umgebungsvariablen (Initial-Defaults)

| Variable | Standard | Beschreibung |
| :--- | :--- | :--- |
| `PORT` | `8080` | HTTP-Port für Web-UI und Audio-Stream-Server |
| `DIAL_PORT` | `8008` | Port für den DIAL-Discovery-Server |
| `PUBLIC_HOST_IP` | *(auto)* | Überschreibt die automatisch erkannte Host-IP für HEOS-Stream-URLs |
| `LOG_LEVEL` | `info` | Log-Stufe (`debug`, `info`, `warn`, `error`) |
| `TZ` | `Europe/Berlin` | Zeitzone für Zeitstempel in den Logs |
| `DATA_DIR` | `/data` | Verzeichnis für persistente Daten |
