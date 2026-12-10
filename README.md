# Steam Profile CS Stats

Show Leetify and FACEIT statistics directly on Steam Community profiles. Built for Steam through Millennium + Extendium; also loadable as an unpacked Chromium extension.

![Leetify and FACEIT stats on a Steam profile](docs/steam-profile-preview.png)

## Features

- Leetify aim, preaim and time-to-damage comparisons against tracked professional players, with distribution bars and individual pro values on hover.
- KD, headshot kills, accuracy, KAST, utility, positioning, rating and other available statistics.
- FACEIT profile information, ELO, peak ELO and match statistics.
- A shortcut to the full statistics page on csst.at.
- Explicit loading of the extra Leetify metrics, visible errors and retry support.
- Bundled provider styling so a blocked stylesheet-discovery request does not break the cards.

## Install in Steam

1. Install [Millennium](https://steambrew.app/) and [Extendium](https://github.com/BossSloth/Extendium).
2. Download this repository as a ZIP and extract it to a permanent folder.
3. In Steam, open Extendium's extension manager and choose **Advanced extension management**.
4. Enable **Developer mode**, select **Load unpacked**, and choose the folder containing `manifest.json`.
5. Open or refresh a Steam Community profile.

For an existing installation, replace the extension files, click **Reload** on its card in the extension manager, then refresh the profile.

## Install in Chrome / Chromium

Open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select the extracted folder. Open a Steam Community profile. Click the extension's toolbar action to toggle the panels.

## API key setup

A csst.at API key with Leetify and FACEIT access is required for API-backed stats. Follow the [csst.at API access instructions](https://csst.at/api) to request a key. The provider recommends server-side key storage. Confirm with the operator that your key is approved for browser-side use before using these extension settings.

1. In Chrome, open **Steam Profile CS Stats → Extension options**.
2. Enter your key in **csst.at API key** and click **Save for this session**.
3. Refresh the Steam profile. Re-enter the key after Chrome restarts or the extension reloads.

The key lives in Chrome session storage. The background worker sends it as a bearer token over HTTPS to the documented [csst.at API](https://api.csst.at/docs). It calls **GET /{steam_identifier}/leetify** and **GET /{steam_identifier}/faceit**. Never put a real key in the repository or extension files.

## Privacy and data sources

Statistics are fetched from public [csst.at](https://csst.at/) profile fragments. The extension requests storage access for its on/off setting and network access to csst.at. It does not read Steam cookies or use API keys. Remote HTML is sanitized and remote JavaScript is not executed. Provider images and outbound links may use other HTTPS hosts.

Leetify and FACEIT names, logos and statistics belong to their respective providers. `provider.css` is a bundled snapshot of the public csst.at stylesheet, retrieved on 21 November 2026; its original rights remain with its owners. This project is not affiliated with Valve, Leetify, FACEIT or csst.at.

## Version 1.3.0

- Render pro comparisons locally from embedded `data-pro-distribution` data.
- Always request `/<profile>/leetify-extra` for metrics that may be missing from the initial card.
- Apply out-of-band metric replacements by ID or explicit target selector.
- Replace unresolved loading placeholders with unavailable markers and provide a retry action on request failure.
- Preserve the sandboxed frame integration needed by Steam/Extendium.

Validated with JavaScript syntax checks, browser fixtures covering cold/prefilled data and request failure/retry, and a live Steam profile check. Availability and freshness of statistics depend on the upstream providers.


