export type Language = 'en' | 'de' | 'ja';

export const LANGUAGE_LABELS: Record<Language, string> = {
  en: 'EN',
  de: 'DE',
  ja: '日本語',
};

export interface Translations {
  app: {
    subtitle: string;
    live: string;
    connecting: string;
    loadingStatus: string;
    tabs: {
      dashboard: string;
      heos: string;
      audio: string;
      network: string;
      ytdlp: string;
      logs: string;
    };
  };
  dashboard: {
    castReceiver: string;
    active: string;
    dialPort: string;
    connectedDevices: string;
    noPhoneConnected: string;
    heosTitle: string;
    connected: string;
    connecting: string;
    disconnected: string;
    notConfigured: string;
    configureIpHint: string;
    nowPlaying: string;
    modeContinuous: string;
    modeStandard: string;
    noPlayback: string;
    noPlaybackHint: string;
    previousTrack: string;
    nextTrack: string;
    play: string;
    pause: string;
    stop: string;
    unmute: string;
    mute: string;
    tvPairingCode: string;
    tvPairingHintPrefix: string;
    tvPairingHintPath: string;
    tvPairingHintSuffix: string;
    generatingCode: string;
    noCodeAvailable: string;
    copy: string;
    copied: string;
    regenerate: string;
    copyFailed: string;
    codeRequested: string;
    errSeek: string;
    errPrev: string;
    errPlayPause: string;
    errNext: string;
    errStop: string;
    errMute: string;
    errVolume: string;
    errTvCode: string;
  };
  heos: {
    title: string;
    subtitle: string;
    scanNetwork: string;
    scanning: string;
    noDevicesFound: string;
    devicesFound: (count: number) => string;
    scanFailed: string;
    discoveredDevices: string;
    apply: string;
    receiverIp: string;
    receiverIpPlaceholder: string;
    tcpPort: string;
    playerPid: string;
    fetchPlayers: string;
    playersLoaded: (count: number) => string;
    playersFailed: string;
    selectPlayerPlaceholder: string;
    savedPlayer: string;
    volumeSyncTitle: string;
    volumeSyncDesc: string;
    idleTimeoutTitle: string;
    idleTimeoutDesc: string;
    saving: string;
    saveButton: string;
    savedToast: string;
    saveFailed: string;
  };
  audio: {
    title: string;
    subtitle: string;
    continuousTitle: string;
    continuousDesc: string;
    standardTitle: string;
    standardDesc: string;
    codecHeading: string;
    codecs: {
      flac: { subtitle: string; badge: string };
      mp3: { subtitle: string; badge: string };
      aac: { subtitle: string; badge: string };
    };
    prefetchTitle: string;
    prefetchDesc: string;
    saving: string;
    saveButton: string;
    savedToast: string;
    saveFailed: string;
  };
  network: {
    title: string;
    subtitle: string;
    restartCast: string;
    castRestarted: string;
    deviceName: string;
    deviceNamePlaceholder: string;
    dialPort: string;
    hostIpOverride: string;
    autoPlaceholder: (ip: string) => string;
    detectedIps: string;
    httpPort: string;
    httpPortHint: string;
    autoplayTitle: string;
    autoplayDesc: string;
    logLevelTitle: string;
    logLevels: {
      debug: string;
      info: string;
      warn: string;
      error: string;
    };
    saving: string;
    saveButton: string;
    savedToast: string;
    savedRestartToast: string;
    saveFailed: string;
  };
  ytdlp: {
    engineTitle: string;
    engineSubtitlePrefix: string;
    engineSubtitleSuffix: string;
    updateButton: string;
    updatingButton: string;
    updatedToast: (version: string) => string;
    updateFailed: string;
    installedVersion: string;
    activeBinaryPath: string;
    loading: string;
    fetchError: string;
    cookiesTitle: string;
    cookiesSubtitle: string;
    cookiesActive: (kb: number) => string;
    cookiesNotSet: string;
    deleteButton: string;
    chooseFile: string;
    orPasteHint: string;
    saveCookiesButton: string;
    saving: string;
    emptyCookiesError: string;
    cookiesSavedToast: string;
    cookiesDeletedToast: string;
    saveFailed: string;
    deleteFailed: string;
  };
  logs: {
    title: string;
    filterPlaceholder: string;
    autoScroll: string;
    clear: string;
    empty: string;
  };
}

export const TRANSLATIONS: Record<Language, Translations> = {
  en: {
    app: {
      subtitle: 'YouTube Music Cast → Denon HEOS',
      live: 'Live',
      connecting: 'Connecting...',
      loadingStatus: 'Loading bridge status...',
      tabs: {
        dashboard: 'Dashboard',
        heos: 'HEOS',
        audio: 'Audio & Stream',
        network: 'Network & Cast',
        ytdlp: 'YouTube / yt-dlp',
        logs: 'Live Logs',
      },
    },
    dashboard: {
      castReceiver: 'Cast Receiver',
      active: 'Active',
      dialPort: 'DIAL Port',
      connectedDevices: 'Connected Devices',
      noPhoneConnected: 'No smartphone connected',
      heosTitle: 'Denon HEOS',
      connected: 'Connected',
      connecting: 'Connecting...',
      disconnected: 'Disconnected',
      notConfigured: 'Not configured',
      configureIpHint: 'Configure receiver IP in HEOS settings',
      nowPlaying: 'Now Playing',
      modeContinuous: 'Gapless (Continuous)',
      modeStandard: 'Standard (Track-based)',
      noPlayback: 'No active playback',
      noPlaybackHint: 'Start a track in YouTube Music and select this bridge as your Cast target.',
      previousTrack: 'Previous track',
      nextTrack: 'Next track',
      play: 'Play',
      pause: 'Pause',
      stop: 'Stop',
      unmute: 'Unmute',
      mute: 'Mute',
      tvPairingCode: 'TV Pairing Code',
      tvPairingHintPrefix: 'Enter in the YouTube Music app under ',
      tvPairingHintPath: 'Cast icon → Link with TV code',
      tvPairingHintSuffix: '. Ideal for VLANs or separate subnets.',
      generatingCode: 'Generating code...',
      noCodeAvailable: 'No code available',
      copy: 'Copy',
      copied: 'Copied',
      regenerate: 'Regenerate',
      copyFailed: 'Failed to copy',
      codeRequested: 'Requested a new TV pairing code',
      errSeek: 'Seek failed',
      errPrev: 'Previous failed',
      errPlayPause: 'Play/Pause failed',
      errNext: 'Next failed',
      errStop: 'Stop failed',
      errMute: 'Mute failed',
      errVolume: 'Volume failed',
      errTvCode: 'TV code failed',
    },
    heos: {
      title: 'Denon HEOS Receiver',
      subtitle: 'Connect via HEOS CLI (TCP port 1255) and select the target player.',
      scanNetwork: 'Scan Network',
      scanning: 'Scanning...',
      noDevicesFound: 'No HEOS devices found via SSDP. Enter the IP manually if needed.',
      devicesFound: (count) => `Found ${count} HEOS device(s) on the network`,
      scanFailed: 'Scan failed',
      discoveredDevices: 'Discovered HEOS Devices',
      apply: 'Use',
      receiverIp: 'Receiver IP Address',
      receiverIpPlaceholder: 'e.g. 192.168.1.50',
      tcpPort: 'TCP Port',
      playerPid: 'HEOS Player (PID)',
      fetchPlayers: 'Refresh players',
      playersLoaded: (count) => `Loaded ${count} HEOS player(s)`,
      playersFailed: 'Failed to fetch players',
      selectPlayerPlaceholder: '— Select a player —',
      savedPlayer: 'Saved player',
      volumeSyncTitle: 'Volume Synchronization',
      volumeSyncDesc: 'Bidirectional sync between the YouTube Music app and your Denon AVR.',
      idleTimeoutTitle: 'Idle Timeout (Minutes)',
      idleTimeoutDesc: 'Stops the continuous stream during pause/idle so the receiver can enter standby (0 = disabled).',
      saving: 'Saving...',
      saveButton: 'Save HEOS Settings',
      savedToast: 'HEOS settings saved',
      saveFailed: 'Save failed',
    },
    audio: {
      title: 'Audio & Streaming Pipeline',
      subtitle: 'Choose between seamless gapless streaming or low-idle track-based streaming.',
      continuousTitle: 'Gapless (Continuous Stream)',
      continuousDesc:
        'Persistent HTTP endpoint with an internal PCM mixer. The Denon connects once; track changes, skip, and seek happen without buffering gaps. Silence is fed while paused.',
      standardTitle: 'Standard (Track-based)',
      standardDesc:
        'Generates a dedicated stream URL per track for HEOS. Lowest CPU usage when idle and direct seeking, with a brief ~1–2s buffer pause between tracks.',
      codecHeading: 'Output Format (Codec)',
      codecs: {
        flac: { subtitle: 'Lossless PCM compression (44.1 kHz / 16-bit)', badge: 'Default' },
        mp3: { subtitle: '320 kbps CBR — maximum compatibility', badge: '320 kbps' },
        aac: { subtitle: '256 kbps ADTS — lower bandwidth', badge: '256 kbps' },
      },
      prefetchTitle: 'Pre-fetch Next Track',
      prefetchDesc:
        'Resolves the next queued track via yt-dlp in the background while the current song plays to eliminate transition delays.',
      saving: 'Saving...',
      saveButton: 'Save Audio Settings',
      savedToast: 'Audio & streaming settings saved',
      saveFailed: 'Save failed',
    },
    network: {
      title: 'Network & Cast Settings',
      subtitle: 'Cast device display name and reachable host IP for your Denon receiver.',
      restartCast: 'Restart Cast Receiver',
      castRestarted: 'Cast receiver restarted',
      deviceName: 'Cast Device Display Name',
      deviceNamePlaceholder: 'e.g. Denon X2600H',
      dialPort: 'DIAL Port (YouTube Cast Discovery)',
      hostIpOverride: 'Host IP Override (IP reachable by Denon)',
      autoPlaceholder: (ip) => `Automatic (${ip})`,
      detectedIps: 'Detected host IPs:',
      httpPort: 'HTTP Port',
      httpPortHint: 'Takes effect after restart.',
      autoplayTitle: 'Enable Autoplay on Connect',
      autoplayDesc: 'Automatically continues playing related tracks when the queue ends.',
      logLevelTitle: 'Backend Log Level',
      logLevels: {
        debug: 'Debug (verbose)',
        info: 'Info (default)',
        warn: 'Warn',
        error: 'Error',
      },
      saving: 'Saving...',
      saveButton: 'Save Network Settings',
      savedToast: 'Network & Cast settings saved',
      savedRestartToast: 'Saved. Note: Changing the HTTP port requires a container restart.',
      saveFailed: 'Save failed',
    },
    ytdlp: {
      engineTitle: 'yt-dlp Engine',
      engineSubtitlePrefix: 'Resolves YouTube Music stream URLs. Updates are persisted in ',
      engineSubtitleSuffix: '.',
      updateButton: 'Update yt-dlp Now',
      updatingButton: 'Updating yt-dlp...',
      updatedToast: (version) => `yt-dlp updated to version ${version}`,
      updateFailed: 'Update failed',
      installedVersion: 'Installed Version',
      activeBinaryPath: 'Active Binary Path',
      loading: 'Loading...',
      fetchError: 'Failed to fetch version',
      cookiesTitle: 'YouTube Cookies (cookies.txt)',
      cookiesSubtitle:
        'Optional: Netscape cookies for YouTube Music Premium (higher bitrate) and protection against bot checks.',
      cookiesActive: (kb) => `Active (${kb} KB)`,
      cookiesNotSet: 'Not configured',
      deleteButton: 'Delete',
      chooseFile: 'Choose cookies.txt file',
      orPasteHint: 'or paste contents directly below',
      saveCookiesButton: 'Save Cookies',
      saving: 'Saving...',
      emptyCookiesError: 'Please paste cookies.txt content or choose a file first',
      cookiesSavedToast: 'cookies.txt saved to /data/cookies.txt',
      cookiesDeletedToast: 'cookies.txt deleted',
      saveFailed: 'Save failed',
      deleteFailed: 'Delete failed',
    },
    logs: {
      title: 'Live Logs',
      filterPlaceholder: 'Filter...',
      autoScroll: 'Auto-scroll',
      clear: 'Clear',
      empty: 'No log entries match the current filter.',
    },
  },

  de: {
    app: {
      subtitle: 'YouTube Music Cast → Denon HEOS',
      live: 'Live',
      connecting: 'Verbinde...',
      loadingStatus: 'Lade Bridge-Status...',
      tabs: {
        dashboard: 'Dashboard',
        heos: 'HEOS',
        audio: 'Audio & Stream',
        network: 'Netzwerk & Cast',
        ytdlp: 'YouTube / yt-dlp',
        logs: 'Live-Logs',
      },
    },
    dashboard: {
      castReceiver: 'Cast-Empfänger',
      active: 'Aktiv',
      dialPort: 'DIAL Port',
      connectedDevices: 'Verbundene Geräte',
      noPhoneConnected: 'Kein Smartphone verbunden',
      heosTitle: 'Denon HEOS',
      connected: 'Verbunden',
      connecting: 'Verbinde...',
      disconnected: 'Getrennt',
      notConfigured: 'Nicht konfiguriert',
      configureIpHint: 'IP in HEOS-Einstellungen hinterlegen',
      nowPlaying: 'Now Playing',
      modeContinuous: 'Ohne Pausen (Continuous)',
      modeStandard: 'Standard (Track-basiert)',
      noPlayback: 'Keine aktive Wiedergabe',
      noPlaybackHint: 'Starte einen Titel in YouTube Music und wähle diese Bridge als Cast-Ziel.',
      previousTrack: 'Vorheriger Titel',
      nextTrack: 'Nächster Titel',
      play: 'Abspielen',
      pause: 'Pause',
      stop: 'Stoppen',
      unmute: 'Stummschaltung aufheben',
      mute: 'Stummschalten',
      tvPairingCode: 'TV-Kopplungscode',
      tvPairingHintPrefix: 'In der YouTube Music App unter ',
      tvPairingHintPath: 'Cast-Symbol → Mit TV-Code verknüpfen',
      tvPairingHintSuffix: ' eingeben. Ideal bei VLANs oder getrennten Subnetzen.',
      generatingCode: 'Generiere Code...',
      noCodeAvailable: 'Kein Code verfügbar',
      copy: 'Kopieren',
      copied: 'Kopiert',
      regenerate: 'Neu generieren',
      copyFailed: 'Kopieren fehlgeschlagen',
      codeRequested: 'Neuer TV-Kopplungscode angefordert',
      errSeek: 'Seek fehlgeschlagen',
      errPrev: 'Zurück fehlgeschlagen',
      errPlayPause: 'Play/Pause fehlgeschlagen',
      errNext: 'Weiter fehlgeschlagen',
      errStop: 'Stop fehlgeschlagen',
      errMute: 'Mute fehlgeschlagen',
      errVolume: 'Lautstärke fehlgeschlagen',
      errTvCode: 'TV-Code fehlgeschlagen',
    },
    heos: {
      title: 'Denon HEOS Receiver',
      subtitle: 'Verbindung über HEOS-CLI (TCP Port 1255) und Auswahl des Ziel-Players.',
      scanNetwork: 'Im Netzwerk suchen',
      scanning: 'Suche läuft...',
      noDevicesFound: 'Keine HEOS-Geräte per SSDP gefunden. IP ggf. manuell eingeben.',
      devicesFound: (count) => `${count} HEOS-Gerät(e) im Netzwerk gefunden`,
      scanFailed: 'Suche fehlgeschlagen',
      discoveredDevices: 'Gefundene HEOS-Geräte',
      apply: 'Übernehmen',
      receiverIp: 'Receiver IP-Adresse',
      receiverIpPlaceholder: 'z. B. 192.168.1.50',
      tcpPort: 'TCP-Port',
      playerPid: 'HEOS-Player (PID)',
      fetchPlayers: 'Player abrufen',
      playersLoaded: (count) => `${count} HEOS-Player geladen`,
      playersFailed: 'Player-Abruf fehlgeschlagen',
      selectPlayerPlaceholder: '— Bitte Player auswählen —',
      savedPlayer: 'Gespeicherter Player',
      volumeSyncTitle: 'Lautstärke-Synchronisation',
      volumeSyncDesc: 'Bidirektionale Synchronisation zwischen YouTube Music App und Denon AVR.',
      idleTimeoutTitle: 'Idle-Timeout (Minuten)',
      idleTimeoutDesc: 'Beendet den Continuous-Stream bei Pause/Leerlauf für Receiver-Standby (0 = aus).',
      saving: 'Speichere...',
      saveButton: 'HEOS-Einstellungen speichern',
      savedToast: 'HEOS-Konfiguration gespeichert',
      saveFailed: 'Speichern fehlgeschlagen',
    },
    audio: {
      title: 'Audio- & Streaming-Pipeline',
      subtitle: 'Wähle zwischen nahtlosem Gapless-Streaming oder ressourcenschonendem Track-basiertem Streaming.',
      continuousTitle: 'Ohne Pausen (Continuous Stream)',
      continuousDesc:
        'Dauerhafter HTTP-Endpunkt mit internem PCM-Mixer. Der Denon verbindet sich einmalig; Titelwechsel, Skip und Seek laufen ohne Pufferpause weiter. Bei Pause wird Stille eingespeist.',
      standardTitle: 'Standard (Track-basiert)',
      standardDesc:
        'Pro Titel wird eine eigene Stream-URL an HEOS übergeben. Geringste CPU-Last im Leerlauf und direktes Seeking, jedoch ca. 1–2 Sekunden Pufferpause beim Titelwechsel.',
      codecHeading: 'Ausgabeformat (Codec)',
      codecs: {
        flac: { subtitle: 'Verlustfreie PCM-Kompression (44.1 kHz / 16-bit)', badge: 'Standard' },
        mp3: { subtitle: '320 kbps CBR — maximale Kompatibilität', badge: '320 kbps' },
        aac: { subtitle: '256 kbps ADTS — geringe Bandbreite', badge: '256 kbps' },
      },
      prefetchTitle: 'Nächsten Track vorab laden (Pre-Fetch)',
      prefetchDesc:
        'Löst die yt-dlp-Stream-URL des nächsten Songs in der Queue bereits während der laufenden Wiedergabe auf, um Übergangsverzögerungen zu eliminieren.',
      saving: 'Speichere...',
      saveButton: 'Audio-Einstellungen speichern',
      savedToast: 'Audio- & Streaming-Optionen gespeichert',
      saveFailed: 'Speichern fehlgeschlagen',
    },
    network: {
      title: 'Netzwerk & Cast-Einstellungen',
      subtitle: 'Anzeigename im Cast-Menü sowie erreichbare Host-IP für den Denon Receiver.',
      restartCast: 'Cast-Empfänger neu starten',
      castRestarted: 'Cast-Empfänger neu gestartet',
      deviceName: 'Anzeigename des Cast-Geräts',
      deviceNamePlaceholder: 'z. B. Denon X2600H',
      dialPort: 'DIAL-Port (YouTube Cast Discovery)',
      hostIpOverride: 'Host-IP-Override (für Denon erreichbare IP)',
      autoPlaceholder: (ip) => `Automatisch (${ip})`,
      detectedIps: 'Erkannte Host-IPs:',
      httpPort: 'HTTP-Port',
      httpPortHint: 'Änderung nach Neustart aktiv.',
      autoplayTitle: 'Autoplay bei Verbindung aktivieren',
      autoplayDesc: 'Spielt automatisch ähnliche Titel weiter, wenn die Warteschlange endet.',
      logLevelTitle: 'Backend Log-Level',
      logLevels: {
        debug: 'Debug (ausführlich)',
        info: 'Info (Standard)',
        warn: 'Warn',
        error: 'Error',
      },
      saving: 'Speichere...',
      saveButton: 'Netzwerk-Einstellungen speichern',
      savedToast: 'Netzwerk- & Cast-Einstellungen gespeichert',
      savedRestartToast: 'Gespeichert. Hinweis: Ein neuer HTTP-Port erfordert einen Container-Neustart.',
      saveFailed: 'Speichern fehlgeschlagen',
    },
    ytdlp: {
      engineTitle: 'yt-dlp Engine',
      engineSubtitlePrefix: 'Löst YouTube Music Stream-URLs auf. Updates werden persistent in ',
      engineSubtitleSuffix: ' gespeichert.',
      updateButton: 'yt-dlp jetzt aktualisieren',
      updatingButton: 'Aktualisiere yt-dlp...',
      updatedToast: (version) => `yt-dlp aktualisiert auf Version ${version}`,
      updateFailed: 'Update fehlgeschlagen',
      installedVersion: 'Installierte Version',
      activeBinaryPath: 'Aktiver Binary-Pfad',
      loading: 'Lade...',
      fetchError: 'Fehler beim Abruf',
      cookiesTitle: 'YouTube Cookies (cookies.txt)',
      cookiesSubtitle:
        'Optional: Netscape-Cookies für YouTube Music Premium (höhere Bitrate) und Schutz vor Bot-Sperren.',
      cookiesActive: (kb) => `Aktiv (${kb} KB)`,
      cookiesNotSet: 'Nicht hinterlegt',
      deleteButton: 'Löschen',
      chooseFile: 'cookies.txt Datei auswählen',
      orPasteHint: 'oder Inhalt direkt unten einfügen',
      saveCookiesButton: 'Cookies speichern',
      saving: 'Speichere...',
      emptyCookiesError: 'Bitte zuerst cookies.txt Inhalt einfügen oder Datei wählen',
      cookiesSavedToast: 'cookies.txt erfolgreich in /data/cookies.txt gespeichert',
      cookiesDeletedToast: 'cookies.txt gelöscht',
      saveFailed: 'Speichern fehlgeschlagen',
      deleteFailed: 'Löschen fehlgeschlagen',
    },
    logs: {
      title: 'Live-Logs',
      filterPlaceholder: 'Filter...',
      autoScroll: 'Auto-Scroll',
      clear: 'Leeren',
      empty: 'Keine Log-Einträge für den aktuellen Filter.',
    },
  },

  ja: {
    app: {
      subtitle: 'YouTube Music Cast → Denon HEOS',
      live: 'ライブ',
      connecting: '接続中...',
      loadingStatus: 'ブリッジの状態を読み込み中...',
      tabs: {
        dashboard: 'ダッシュボード',
        heos: 'HEOS',
        audio: 'オーディオ',
        network: 'ネットワーク & Cast',
        ytdlp: 'YouTube / yt-dlp',
        logs: 'ライブログ',
      },
    },
    dashboard: {
      castReceiver: 'Castレシーバー',
      active: '稼働中',
      dialPort: 'DIALポート',
      connectedDevices: '接続中のデバイス',
      noPhoneConnected: 'スマートフォン未接続',
      heosTitle: 'Denon HEOS',
      connected: '接続済み',
      connecting: '接続中...',
      disconnected: '未接続',
      notConfigured: '未設定',
      configureIpHint: 'HEOS設定でレシーバーのIPを設定してください',
      nowPlaying: '再生中',
      modeContinuous: 'ギャップレス (連続ストリーム)',
      modeStandard: '標準 (トラック単位)',
      noPlayback: '再生中のトラックはありません',
      noPlaybackHint: 'YouTube Musicアプリで再生を開始し、キャスト先としてこのブリッジを選択してください。',
      previousTrack: '前のトラック',
      nextTrack: '次のトラック',
      play: '再生',
      pause: '一時停止',
      stop: '停止',
      unmute: 'ミュート解除',
      mute: 'ミュート',
      tvPairingCode: 'テレビコード連携',
      tvPairingHintPrefix: 'YouTube Musicアプリの ',
      tvPairingHintPath: 'キャストアイコン → テレビコードでリンク',
      tvPairingHintSuffix: ' に入力してください。VLANや別サブネット環境に最適です。',
      generatingCode: 'コードを生成中...',
      noCodeAvailable: 'コードが利用できません',
      copy: 'コピー',
      copied: 'コピー済み',
      regenerate: '再生成',
      copyFailed: 'コピーに失敗しました',
      codeRequested: '新しいテレビコードをリクエストしました',
      errSeek: 'シークに失敗しました',
      errPrev: '前のトラックへの移動に失敗しました',
      errPlayPause: '再生/一時停止に失敗しました',
      errNext: '次のトラックへの移動に失敗しました',
      errStop: '停止に失敗しました',
      errMute: 'ミュート切替に失敗しました',
      errVolume: '音量変更に失敗しました',
      errTvCode: 'テレビコード取得に失敗しました',
    },
    heos: {
      title: 'Denon HEOS レシーバー',
      subtitle: 'HEOS CLI（TCPポート1255）で接続し、再生先プレーヤーを選択します。',
      scanNetwork: 'ネットワークを検索',
      scanning: '検索中...',
      noDevicesFound: 'SSDPでHEOSデバイスが見つかりませんでした。必要に応じてIPを手動入力してください。',
      devicesFound: (count) => `ネットワーク上で ${count} 台のHEOSデバイスを検出しました`,
      scanFailed: '検索に失敗しました',
      discoveredDevices: '検出されたHEOSデバイス',
      apply: '選択',
      receiverIp: 'レシーバーIPアドレス',
      receiverIpPlaceholder: '例: 192.168.1.50',
      tcpPort: 'TCPポート',
      playerPid: 'HEOSプレーヤー (PID)',
      fetchPlayers: 'プレーヤーを更新',
      playersLoaded: (count) => `${count} 台のHEOSプレーヤーを読み込みました`,
      playersFailed: 'プレーヤーの取得に失敗しました',
      selectPlayerPlaceholder: '— プレーヤーを選択 —',
      savedPlayer: '保存済みプレーヤー',
      volumeSyncTitle: '音量の双方向同期',
      volumeSyncDesc: 'YouTube MusicアプリとDenon AVR間で音量とミュート状態を同期します。',
      idleTimeoutTitle: 'アイドルタイムアウト（分）',
      idleTimeoutDesc: '一時停止・待機状態が続くと連続ストリームを終了し、AVRをスタンバイ可能にします（0 = 無効）。',
      saving: '保存中...',
      saveButton: 'HEOS設定を保存',
      savedToast: 'HEOS設定を保存しました',
      saveFailed: '保存に失敗しました',
    },
    audio: {
      title: 'オーディオ & ストリーミングパイプライン',
      subtitle: '途切れのないギャップレス再生、または省リソースのトラック単位再生を選択できます。',
      continuousTitle: 'ギャップレス (連続ストリーム)',
      continuousDesc:
        '内部PCMミキサーによる単一の連続HTTPストリーム。Denonは一度だけ接続し、曲送り・シークも途切れずに再生されます。一時停止中は無音フレームを送信します。',
      standardTitle: '標準 (トラック単位)',
      standardDesc:
        '曲ごとに個別のストリームURLをHEOSへ送信します。待機時のCPU負荷が最小で直接シークが可能ですが、曲の切り替わり時に約1〜2秒のバッファ間が発生します。',
      codecHeading: '出力フォーマット (コーデック)',
      codecs: {
        flac: { subtitle: 'ロスレスPCM圧縮 (44.1 kHz / 16-bit)', badge: '標準' },
        mp3: { subtitle: '320 kbps CBR — 高い互換性', badge: '320 kbps' },
        aac: { subtitle: '256 kbps ADTS — 低帯域幅', badge: '256 kbps' },
      },
      prefetchTitle: '次のトラックを事前読み込み (プリフェッチ)',
      prefetchDesc:
        '再生中にキュー内の次の曲をyt-dlpで事前解決し、曲切り替え時の遅延をなくします。',
      saving: '保存中...',
      saveButton: 'オーディオ設定を保存',
      savedToast: 'オーディオ・ストリーム設定を保存しました',
      saveFailed: '保存に失敗しました',
    },
    network: {
      title: 'ネットワーク & Cast設定',
      subtitle: 'キャストメニューでの表示名と、Denonから到達可能なホストIPを設定します。',
      restartCast: 'Castレシーバーを再起動',
      castRestarted: 'Castレシーバーを再起動しました',
      deviceName: 'Castデバイス表示名',
      deviceNamePlaceholder: '例: Denon X2600H',
      dialPort: 'DIALポート (YouTube Cast検出)',
      hostIpOverride: 'ホストIP上書き (Denonから到達可能なIP)',
      autoPlaceholder: (ip) => `自動検出 (${ip})`,
      detectedIps: '検出されたホストIP:',
      httpPort: 'HTTPポート',
      httpPortHint: '変更は再起動後に反映されます。',
      autoplayTitle: '接続時の自動再生を有効化',
      autoplayDesc: 'キューの終了後に関連トラックを自動で再生し続けます。',
      logLevelTitle: 'バックエンドのログレベル',
      logLevels: {
        debug: 'Debug (詳細)',
        info: 'Info (標準)',
        warn: 'Warn',
        error: 'Error',
      },
      saving: '保存中...',
      saveButton: 'ネットワーク設定を保存',
      savedToast: 'ネットワーク & Cast設定を保存しました',
      savedRestartToast: '保存しました。HTTPポートの変更にはコンテナの再起動が必要です。',
      saveFailed: '保存に失敗しました',
    },
    ytdlp: {
      engineTitle: 'yt-dlp エンジン',
      engineSubtitlePrefix: 'YouTube MusicのストリームURLを解決します。更新版は ',
      engineSubtitleSuffix: ' に永続保存されます。',
      updateButton: 'yt-dlpを今すぐ更新',
      updatingButton: 'yt-dlpを更新中...',
      updatedToast: (version) => `yt-dlp をバージョン ${version} に更新しました`,
      updateFailed: '更新に失敗しました',
      installedVersion: 'インストール済みバージョン',
      activeBinaryPath: '使用中のバイナリパス',
      loading: '読み込み中...',
      fetchError: '取得エラー',
      cookiesTitle: 'YouTube Cookies (cookies.txt)',
      cookiesSubtitle:
        '任意: YouTube Music Premiumの高音質再生やボット検出回避のためのNetscape形式Cookie。',
      cookiesActive: (kb) => `有効 (${kb} KB)`,
      cookiesNotSet: '未設定',
      deleteButton: '削除',
      chooseFile: 'cookies.txt ファイルを選択',
      orPasteHint: 'または下に直接貼り付け',
      saveCookiesButton: 'Cookiesを保存',
      saving: '保存中...',
      emptyCookiesError: 'cookies.txtの内容を貼り付けるかファイルを選択してください',
      cookiesSavedToast: 'cookies.txt を /data/cookies.txt に保存しました',
      cookiesDeletedToast: 'cookies.txt を削除しました',
      saveFailed: '保存に失敗しました',
      deleteFailed: '削除に失敗しました',
    },
    logs: {
      title: 'ライブログ',
      filterPlaceholder: 'フィルター...',
      autoScroll: '自動スクロール',
      clear: 'クリア',
      empty: '現在のフィルターに一致するログはありません。',
    },
  },
};
