<div align="center">

# 🎬 Better Medias

Videos, audio files and voice messages keep playing in the background, with notification controls and Picture-in-Picture.

![Valenced](https://img.shields.io/badge/Valenced-plugin-5865F2?logo=discord&logoColor=white)
![Version](https://img.shields.io/badge/version-1.0.0-2ea44f)
![Type](https://img.shields.io/badge/type-JavaScript%20%2B%20Java-ED8B00?logo=openjdk&logoColor=white)
![License](https://img.shields.io/badge/license-GPL--3.0-blue)

</div>

---

## 💡 Why it exists

Discord on Android stops whatever is playing as soon as you leave the app, lock the screen or open another chat, and it only plays one thing at a time. Better Medias keeps media going and gives you real controls for it.

## ✨ Usage

Open **Settings > Valenced > Plugins > Better Medias**. Every feature has its own switch.

| Setting | What happens |
|---|---|
| **Videos** | Videos keep playing, with sound, when you leave Discord or lock the screen. A playing video also goes to a floating **Picture-in-Picture** window. Picture-in-Picture has no switch of its own: it comes with this one. |
| **Audio files** | Audio attachments keep playing in the background. |
| **Voice messages** | Voice messages keep playing in the background. |
| **Play several at once** | Videos, audio and voice messages play side by side while Discord is open. When you leave, only the newest keeps playing. |
| **Keep videos playing across chats** | A video you leave while it plays carries on in a small player you can drag, tap to pause, or close. |
| **Notification controls** | Android's media notification: play/pause, back and forward 10 seconds, a seek bar, the position and the length. |
| **Copy report** | Copies what the plugin found on your phone, for when something does not work. |

Pausing inside Discord removes the notification, and so does Discord stopping a video by itself (scrolled past, or its chat left). It stays for media paused while Discord is in the background.

## 🧠 How it works

```mermaid
flowchart LR
    A[Discord players] --> B[JavaScript half tracks each video and sound]
    B --> C[Settings and state sent to the native half]
    C --> D[Notification]
    C --> E[Small player]
    C --> F[Picture-in-Picture]
    D --> G[Play, pause and seek come back to the JavaScript half]
```

<details>
<summary><b>🔧 Technical details</b></summary>

- `js/audio.ts`: media inside chats play through Discord's native `MediaPlayerManager`, which reports times in milliseconds. Its events feed the notification, Discord's "pause everything" on chat change is skipped, and voice messages' own "pause on leave" listener is replaced.
- `js/videos.tsx`: Discord's video switch (`modules/media_playback/native/Video.tsx`) gets its background and play-alongside switches turned on, and each video is tracked for the notification, Picture-in-Picture and the small player. On older builds without that switch, react-native-video is hooked instead, and that hook is dropped as soon as the switch is found.
- The native half (`source/android/`, built to `android/better-medias.jar`) is Java: the notification (Android's MediaSession), the small player, Picture-in-Picture, and the hooks that keep Discord's chat player out of React Native's "app went to the background" call, skip its pause-all on chat change, and find its player so the notification can seek.
- Settings are sent to the native half only when they change, and again if the native half loads late. Picture-in-Picture is sent as on or off together with **Videos**.
- Every hook is guarded. If Discord changes and something is not found, that part stops working, the report says why, and Discord carries on.

</details>

## ⚠️ Limitations

- **Restart Discord after installing**, so the native part loads. The status line in the settings tells you whether it did.
- **Disable any other Better Medias plugin** before using this one: they use the same native names and get in each other's way.
- **Major updates may require a plugin update.** The plugin depends on internal Discord modules (the media player manager and the video switch).
- Very short clips (GIF-like videos) are left alone by the side-by-side and small-player features.

## 🗂️ Project files

| File | Purpose |
|---|---|
| `manifest.json` | Plugin identity: ID, version, author, contributors and dependencies |
| `js/index.tsx` | Plugin entry, settings sync and notification commands |
| `js/audio.ts` | Audio files and voice messages, and the chat player's events |
| `js/videos.tsx` | Tracking and background switches for videos |
| `js/native.ts` | Calls to the native half |
| `js/config.ts` | Settings type, defaults and storage access |
| `js/Settings.tsx` | The plugin's settings screen |
| `js/report.ts` | The "Copy report" text |
| `js/diag.ts` | Small diagnostics log used by the report |
| `android/better-medias.jar` | The compiled native half |
| `source/android/` | Native source (Java) and its build script |
| `tsconfig.json` | Type-checking configuration |

## 📝 Changelog

- **1.0.0**: first release in this repository, based on the Better Medias plugin by MarkLong0467. Picture-in-Picture now comes with the **Videos** switch. Fewer hooks and less work while playing: the older-builds video hook is dropped when not needed, the playback check runs only while something plays, settings reach the native half only when they change, and progress updates do less work.

## 🏷️ Plugin information

| Field | Value |
|---|---|
| ID | `axonyum.better-medias` |
| Version | `1.0.0` |
| Type | JavaScript + Java |
| Dependencies | `valenced.api` (`>=1 <2`), `discord` (any version) |

---

<div align="center">

[⬅️ Back to repository](https://github.com/ApollyxnHashed/Valenced-Plugins)

</div>
