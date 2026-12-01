# Playvora: Sonic Orbit

An audio-only YouTube player for iPhone and iPad, built with React Native and Expo SDK 58. No ads and no video. It always picks the best audio track an iPhone can play, and keeps playing in other apps and on the lock screen.

## What's in it

| Feature | How it works |
|---|---|
| **Orbital seek controller** | The ring around the artwork is the timeline. Drag the knob, or anywhere on the ring, to scrub. Tap the centre to play or pause. |
| **Reactive artwork** | The artwork disc and its glow swell with the music's real loudness, and the orbit lines turn while it plays. |
| **Waveform timeline** | Bar heights are the loudness Playvora measured while you listened. Unheard stretches show as dots and fill in the first time you play through them. It's saved per track, and you can tap or drag it to seek. |
| **Sound profile** | A live 16-band spectrum, computed with an FFT over the real audio samples. |
| **Session management** | **Save** in the queue stores the whole queue plus your track and position. Resume it from Library. |
| **Mood themes** | Midnight (default lavender), Aurora, Lagoon and Ember. These recolour the orbit, accents and controls. |
| **Smart queue** | Hold the grip and drag to reorder. Long-press for *Play next* or *Remove*. When the queue runs out, related tracks continue (you can turn this off). |
| **Focus mode** | Hides everything except the orbit, title, timeline and transport. |
| **Mini player** | Floats above the tabs, with a small progress orbit around the play button. |
| **Sleep timer** | 15 to 90 minutes or end of track. It fades out over the last 10 seconds. |
| **Timestamp bookmarks** | **Mark** saves the moment with an optional note. Jump to it from the studio or from Library › Bookmarks. |
| **Listening statistics** | Total time, last 7 days, top artists and most played. |
| **Ambient visualizer** | A full-screen radial spectrum around the artwork. The screen stays awake while it's open. |
| **Background and lock screen** | Plays in other apps and with the screen locked, with play/pause, ±15 s and scrubbing from the lock screen and Control Center. |
| **iPad** | Wide screens show the studio beside the queue, bookmarks and sound profile. |

## Audio quality, honestly

- Playvora asks the server for every audio track and picks the **highest-bitrate AAC track**, usually **AAC 128 kbps stereo** (YouTube's itag 140). That's the best YouTube offers that iOS can decode. YouTube's ~160 kbps Opus tracks come in WebM, which iPhones can't play.
- If a server offers no audio-only track, the app plays the sound of YouTube's combined stream (about **96 kbps AAC**). The badge in the studio turns **pink** and says so, and tapping the badge explains it.
- In public-server mode the app races several servers and prefers one that offers the full 128 kbps track, waiting up to 2.5 s for it before settling.
- **There's no equalizer.** Expo's audio player can't apply effects to streamed audio. The engine does stream real audio samples, which drive the reactive artwork, waveform, spectrum and visualizer, but sound processing would need a custom native module (AVAudioEngine with AVAudioUnitEQ).

## Servers: read this first

Playvora gets YouTube audio through [Piped](https://github.com/TeamPiped/Piped) or [Invidious](https://invidious.io), open-source servers that fetch YouTube without ads or tracking. **YouTube blocks public servers often.** During testing, a public server that worked one moment was answering "Sign in to confirm you're not a bot" a few minutes later, and it was only offering 96 kbps sound.

For reliable, full-quality playback, **self-host Piped** (Docker, about 10 minutes on a small VPS or home server, ideally behind Tailscale) and enter its API address under **Settings › My Piped server**. A server only you use rarely gets blocked.

## Install on your iPhone, free, with SideStore

A free Apple ID signs apps for only 7 days. [SideStore](https://sidestore.io) re-signs them in the background for you, so you never have to think about it. Official docs: <https://docs.sidestore.io>.

### Step 1: Build `Playvora.ipa`

**Option A: GitHub, no Mac needed**
1. Put this folder in a GitHub repository (public repos build for free; private repos use your monthly Actions minutes, about 20–30 per build).
2. Go to **Actions › Build iPhone app › Run workflow**. It also runs on every push to `main`.
3. When it's green, open **Releases › Playvora (latest build)**. `Playvora.ipa` is there.

**Option B: your own Mac** (Xcode + CocoaPods installed)
```bash
npm run ipa        # → build/Playvora.ipa
```

### Step 2: Install SideStore (once, with a computer)
1. On the iPhone: install **LocalDevVPN** from the App Store, open it and tap **Connect**.
2. On the computer: install **iloader** (<https://github.com/nab138/iloader>). On Windows, also install iTunes from Apple's website for the USB drivers.
3. Plug the iPhone in with a cable, open iloader, sign in with your Apple ID and choose **Install SideStore**. iloader also sets up the pairing file for you.
4. On the iPhone: **Settings › Privacy & Security › Developer Mode › On**, then restart.
5. **Settings › General › VPN & Device Management**: tap your Apple ID and choose **Trust**.
6. Open SideStore and sign in with the same Apple ID.

### Step 3: Install Playvora
1. Download `Playvora.ipa` on the iPhone (from the GitHub release, AirDrop or Files).
2. Make sure LocalDevVPN is **connected**.
3. Open SideStore › **My Apps** › **+** and pick `Playvora.ipa`, or share the file to SideStore.

### Keeping it alive
SideStore refreshes your apps in the background while LocalDevVPN is connected. To make it bulletproof, add a daily automation in the **Shortcuts** app: *Connect LocalDevVPN → SideStore "Refresh All"*. If an app ever shows as expired, open SideStore and tap **Refresh All**. Your data is kept.

Limits of a free Apple ID: 3 sideloaded apps at once (SideStore counts as one), and SideStore may change the bundle ID, which is fine.

### Updating Playvora
Push changes (or re-run the workflow), download the new `.ipa`, and install it over the old one in SideStore. Your library, sessions and stats are kept.

### Paid alternative
With the $99/year Apple Developer Program you can skip SideStore: `npx eas-cli@latest device:create`, then `npx eas-cli@latest build -p ios --profile preview`. That install lasts a year.

Apple won't accept this app on the App Store, because it bypasses YouTube's player and terms, so it's for personal sideloading.

## Design system (from the concept)

| Token | Value |
|---|---|
| Obsidian (background) | `#0B0C12` |
| Carbon (panels) | `#16151F` |
| Electric Lavender (accent) | `#B69AF9` |
| Deep Violet | `#7254FF` |
| Aurora Pink | `#F08DBB` |
| Moonlight (text) | `#F7F5FF` |
| Headings / UI / timestamps | Space Grotesk / Inter / JetBrains Mono |
| Icons | Lucide, with per-icon imports to keep the bundle small |
| Corners | 12–16 px |

All tokens live in `src/theme/tokens.ts`. Moods swap the accent set.

## Project layout

```
src/
  app/
    (tabs)/index.tsx      Discover: search, suggestions, results, jump back in
    (tabs)/library.tsx    Your collection + saved sessions
    (tabs)/studio.tsx     Listening studio: orbit, waveform, tools, queue, sound profile
    (tabs)/_layout.tsx    Tab bar + floating mini player
    collection/[kind].tsx Recently played, liked tracks, bookmarks
    stats.tsx             Listening statistics
    visualizer.tsx        Ambient visualizer
    settings.tsx          Audio source, autoplay, mood
  api/                    Piped + Invidious clients, best-audio picking, server racing
  player/engine.tsx       expo-audio engine: queue, prefetch, quality fallback chain,
                          expired-link recovery, lock screen, sleep fade, stats, waveform capture
  player/levels.ts        Live loudness + 16-band FFT from real audio samples
  store/store.ts          Small persisted store (AsyncStorage)
  ui/                     Orbit, Waveform, Spectrum, QueueList, MiniPlayer, TrackRow, Sheet
```

```bash
npm run typecheck
npx expo lint
npx expo-doctor
```
