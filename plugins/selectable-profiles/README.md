<div align="center">

# ✏️ Selectable Profiles

Long-press profile text to select and copy it: display name, pronouns, custom status, Rich Presence and bio.

![Valenced](https://img.shields.io/badge/Valenced-plugin-5865F2?logo=discord&logoColor=white)
![Version](https://img.shields.io/badge/version-1.0.2-2ea44f)
![Type](https://img.shields.io/badge/type-JavaScript-F7DF1E?logo=javascript&logoColor=black)
![License](https://img.shields.io/badge/license-GPL--3.0-blue)

</div>

---

## 💡 Why it exists

In the Discord mobile app, profile text can't be selected. Copying a pronoun, a status, a game or song name, or a bio means retyping it. This plugin makes those texts selectable.

## ✨ Usage

1. Open a user's profile.
2. Long-press the text you want to copy.
3. Adjust the selection and use the copy option in the menu that appears.

| Field | When it is selectable |
|---|---|
| Display name | While the profile is open |
| Pronouns | While the profile is open |
| Custom status | While the profile is open |
| Rich Presence | While the profile is open |
| Bio | Whenever the bio is shown |

Selection stops as soon as the profile closes.

**Rich Presence** covers the texts of the activity cards (games, music, streams...): the card title, the activity name, the details and state lines, the large image text and custom button labels. It is separate from **Custom status**: each has its own switch. Spotify cards are not supported. Two other things on the cards are not selectable: the elapsed/total time (it changes every second, which would clear the selection) and texts Discord builds itself, such as "2 of 4" party sizes. Tapping the card, links and buttons keeps working, because the plugin never adds a press handler to these texts.

If you enable the plugin while the app is already open, Valenced asks you to reload the app once.

## ⚙️ Settings

Each field has its own switch, labeled as in the app: **Display name**, **Pronouns**, **Custom status**, **Rich Presence** and **Bio**. Changes apply the next time you open a profile.

## 🧠 How it works

Discord does not expose a stable component for the display name, pronouns, status and activity cards. The plugin therefore learns these values whenever a profile is read. When text on screen matches one of those values and the profile is open, that text becomes selectable. The bio is handled separately, in the component that displays it.

<details>
<summary><b>🔧 Technical details</b></summary>

- Values read for each user are kept for up to 30 minutes after the last read.
- An open profile is detected through an anchor line: the username, followed by the pronouns when the user has them.
- The bio uses a patch on the `BioText` component, based on the same technique as the community plugin "Selectable Bios".
- Rich Presence texts are read from `PresenceStore.getActivities(userId)`, the same list the profile uses for its activity cards (every activity except custom status and hang status). The card title is recognised by the activity name it contains.
- Display name, pronouns, status and Rich Presence use a patch on `UserProfileStore` (`getUserProfile` and `getGuildMemberProfile`) and `insteadJSX` on `Text` components.
- Disabling the plugin clears the stored values and removes the patches.

</details>

## ⚠️ Limitations

- The plugin matches text by content. Text that differs a lot from the values read from the profile may not become selectable.
- The plugin depends on internal Discord components (`BioText` and `UserProfileStore`). A major app update may require a plugin update.

## 🗂️ Project files

| File | Purpose |
|---|---|
| `manifest.json` | Plugin identity: ID, version, author and dependencies |
| `index.tsx` | Entry point: lifecycle, and hooking everything together |
| `bio.ts` | Bio patch (`BioText` component) |
| `profiles.ts` | Learns which users have a profile on screen and their display name, pronouns, status and activity texts |
| `matching.ts` | Matches text on screen against those values |
| `gate.tsx` | Makes matching text selectable while the profile is open, and detects when it closes |
| `storage.ts` | Access to the saved settings |
| `shared.ts` | Types, default values and labels for the settings |
| `settings.tsx` | Settings screen with one switch per field |
| `tsconfig.json` | Type-checking configuration |

## 🏷️ Plugin information

| Field | Value |
|---|---|
| ID | `axonyum.selectable-profiles` |
| Version | `1.0.2` |
| Type | JavaScript |
| Dependencies | `valenced.api` (`>=1 <2`), `discord` (any version) |

## 🙏 Credits

- The bio technique is based on the community plugin **Selectable Bios**.

---

<div align="center">

[⬅️ Back to repository](https://github.com/ApollyxnHashed/Valenced-Plugins)

</div>
