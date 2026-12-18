# ytm-heos-bridge (YouTube Music Cast → Denon HEOS Bridge)

A lightweight, self-hosted Docker container that bridges the official **YouTube Music** (and YouTube) mobile app on Android/iOS to a **Denon / Marantz AVR with HEOS** (e.g. Denon AVR-X2600H).

The bridge advertises itself on your local network as a YouTube Cast receiver via **DIAL / YouTube Lounge API** (`yt-cast-receiver`), resolves selected tracks server-side with `yt-dlp`, transcodes audio via `ffmpeg` (FLAC, MP3 320 kbps, or AAC 256 kbps), and delivers the HTTP audio stream directly to your receiver over the **HEOS CLI (TCP port 1255)**.

---

## Features

- **YouTube Cast Receiver (`yt-cast-receiver`)**: Automatic local discovery in the Cast menu (SSDP/DIAL) plus manual **Link with TV code** pairing (ideal for VLANs or separate subnets). Includes the `screenIdSecret` YouTube Lounge API patch automatically applied during build.
- **Two Configurable Streaming Modes** (switchable in the Web UI):
  - **Gapless (Continuous Stream)** *(default)*: A single persistent HTTP endpoint (`/stream/live.flac|mp3|aac`) backed by an internal 44.1 kHz / 16-bit stereo PCM mixer. Track transitions, skip, and seek happen seamlessly without reconnecting HEOS. Silence frames keep the stream alive during pause until the configurable idle timeout stops the receiver for standby.
  - **Standard (Track-based)**: Generates a dedicated stream URL per song for minimal idle CPU usage and direct seeking (with a brief ~1–2 s buffer pause between tracks).
- **Next-Track Pre-Fetching**: Resolves the next queued song via `yt-dlp` in the background while the current track plays.
- **HEOS CLI Controller (TCP Port 1255)**: Automatic SSDP discovery (`urn:schemas-denon-com:device:ACT-Denon:1`), player (`pid`) selection, auto-reconnect, heartbeat, and bidirectional volume & mute synchronization.
- **Built-in Web UI (English / Deutsch / 日本語)**: Single-page dark-mode interface featuring Now Playing, TV pairing code, HEOS/Audio/Network settings, `cookies.txt` upload, one-click `yt-dlp` updates, and live SSE logs.

---

## Quick Start with Docker Compose

1. Clone the repository and enter the project directory:
   ```bash
   git clone <YOUR-REPO-URL> ytm-heos-bridge
   cd ytm-heos-bridge
   ```

2. Build and start the container:
   ```bash
   docker compose up -d --build
   ```

3. Open the Web UI in your browser:
   ```text
   http://<HOST-IP>:9090
   ```

> **Why `network_mode: host`?**  
> Both YouTube Cast discovery (DIAL/SSDP) and Denon HEOS discovery rely on UDP multicast (`239.255.255.250:1900`) on your local network. Running in host network mode allows multicast discovery to work out of the box.

### Proxmox / Portainer Note
When running Docker on a multi-interface host (such as a Proxmox VM/LXC with `docker0` / `br-*` bridges), set `PUBLIC_HOST_IP=<your-lan-ip>` in your Portainer stack environment variables (or configure **Host IP Override** in the Web UI under **Network & Cast**). This ensures both the DIAL server and the HEOS audio stream advertise your reachable LAN IP.

---

## Web UI Setup

1. **HEOS Tab**:
   - Click **Scan Network** (or enter your Denon receiver's IP manually) and save.
   - Once the status shows **Connected**, select your target receiver under **HEOS Player (PID)** and save.
2. **Network & Cast Tab**:
   - Set your desired **Cast Device Display Name** (e.g. `Denon X2600H`).
   - If needed, pick your LAN IP under **Host IP Override**.
3. **Audio & Stream Tab**:
   - Switch between **Gapless (Continuous Stream)** and **Standard (Track-based)**.
   - Choose your preferred output codec: **FLAC** (default, lossless), **MP3 (320 kbps)**, or **AAC (256 kbps)**.
4. **Optional — YouTube Cookies & `yt-dlp` Updates**:
   - Open the **YouTube / yt-dlp** tab to upload or paste a Netscape-format `cookies.txt` (enables YouTube Music Premium bitrates and helps prevent bot checks).
   - Click **Update yt-dlp Now** at any time to persist the latest `yt-dlp` binary into `/data/bin/yt-dlp`.

---

## Pairing with YouTube Music

### Option A: Automatic Cast Icon (Same Subnet)
1. Open the **YouTube Music** (or **YouTube**) app on Android or iOS.
2. Tap the **Cast** icon at the top.
3. Select your configured receiver name (e.g. `Denon X2600H`) and start playing music.

### Option B: Manual Pairing via TV Code (VLANs / Separate Subnets)
1. Open the **Dashboard** in the Web UI and note the 12-digit **TV Pairing Code**.
2. In the YouTube Music or YouTube app, tap **Cast icon → Link with TV code**.
3. Enter the code and confirm — the paired receiver stays saved in your app.

---

## Persistent Data (`/data`)

All configuration and runtime data is stored in the mounted `./data:/data` volume:

- `/data/config.json` — Bridge, HEOS, audio, and network configuration
- `/data/cast-store.json` — Persisted YouTube Lounge session & pairing credentials
- `/data/cookies.txt` — Optional YouTube cookies
- `/data/bin/yt-dlp` — Persisted `yt-dlp` binary updated from the Web UI

---

## Environment Variables (Initial Defaults)

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PORT` | `9090` | HTTP port for the Web UI and audio streaming server |
| `DIAL_PORT` | `8008` | Port for the DIAL discovery server |
| `PUBLIC_HOST_IP` | *(auto)* | Overrides the auto-detected host IP for HEOS stream URLs and DIAL binding |
| `LOG_LEVEL` | `info` | Backend log level (`debug`, `info`, `warn`, `error`) |
| `TZ` | `Europe/Berlin` | Timezone for log timestamps |
| `DATA_DIR` | `/data` | Directory for persistent data |
