<div align="center">

# 🔎 Search Highlighter

Highlights the words and phrases you searched for in Discord's message search, with a rounded highlight that follows your theme.

![Valenced](https://img.shields.io/badge/Valenced-plugin-5865F2?logo=discord&logoColor=white)
![Version](https://img.shields.io/badge/version-1.0.0-2ea44f)
![Type](https://img.shields.io/badge/type-JavaScript%20%2B%20Kotlin-7F52FF?logo=kotlin&logoColor=white)
![License](https://img.shields.io/badge/license-GPL--3.0-blue)

</div>

---

## 💡 Why it exists

Discord's mobile message search lists results but does not mark what matched, so you have to re-read every message to find your words. Search Highlighter marks them for you.

## ✨ Usage

Nothing to set up: search as usual and the matches are highlighted.

- Highlights appear in the results list and in the message preview opened from a result.
- They disappear when you tap **Jump to message**, go back, or leave the search.
- Text in quotes is matched as an exact phrase. Without quotes, the whole phrase is tried first, and single words only when the phrase is not in the message.
- Matching ignores case and accents, and works across bold, italic and other formatting.
- Covers message text, embeds (title, description, author, fields, footer), inline code, code blocks and Components V2 text, from any sender.
- Search filters (such as `from:`) are ignored: only your words are highlighted.

In **Settings > Valenced > Plugins > Search Highlighter** you can change:

| Setting | Default | What it does |
|---|---|---|
| Color | Theme color | Highlight color, kept separately for light and dark themes. |
| Intensity | `32%` | How strong the highlight is. |

The group for your current theme is shown first, with a sample. *Reset to theme color* goes back to the default.

## 🧠 How it works

The plugin never changes stored messages. When a search result row is built, it adds invisible markers around the matches in a copy of the text. A small native hook turns those markers into rounded highlight spans and removes the markers, so nothing extra is shown.

<details>
<summary><b>🔧 Technical details</b></summary>

- Rows: `RowManager.prototype.generate` is patched. Only search results and the opened preview are marked, recognized through `NativeMessageChannelRowPreview` and `MessagePreviewStore`. Normal chat uses other message objects and is never touched.
- Query: read from `NativeSearchQueryStore` and cleaned with Discord's own search utilities.
- Marking is copy-on-write, because Discord shares and caches parsed messages.
- Drawing (Kotlin): hooks on `TextView.setText` and the Drawee span view. Highlights are drawn per line with rounded corners.
- Color: the theme accent resolved with Discord's tokens, or your picked HEX, sent to the native side only when it changes.
- Turning the plugin off removes every patch, hook and highlight.

</details>

## ⚠️ Limitations

- Results are line-clamped by Discord, so a match can be in the hidden part of a message.
- No stemming: plurals and word variations are not matched.
- Poll text and attachment names are not highlighted.
- Two search screens open at the same time may mix queries.
- Mixed right-to-left text may be misaligned.
- **Major updates may require a plugin update.** It depends on internal Discord parts. Requires Discord 352.2 or newer.

## 🗂️ Project files

| File | Purpose |
|---|---|
| `manifest.json` | Plugin identity: ID, version, author and dependencies |
| `js/index.ts` | Plugin entry: patches, query and color sync |
| `js/matching.ts` | Query parsing and match finding |
| `js/marking.ts` | Inserts the invisible markers in messages |
| `js/shared.ts` | Settings type, defaults and color helpers |
| `js/tokens.ts` | Discord color tokens |
| `js/settings.tsx` | The plugin's settings screen |
| `js/colorPicker.tsx` | Opens Discord's color picker (with a built-in fallback) |
| `js/slider.ts` | Slider props |
| `src/main/kotlin/axonyum/` | Native highlight drawing |
| `tsconfig.json` | Type-checking configuration |

## 🏷️ Plugin information

| Field | Value |
|---|---|
| ID | `axonyum.search-highlighter` |
| Version | `1.0.0` |
| Type | JavaScript + Kotlin |
| Dependencies | `valenced.api` (`>=1 <2`), `discord` (`>=352.2`) |

---

<div align="center">

[⬅️ Back to repository](https://github.com/ApollyxnHashed/Valenced-Plugins)

</div>
