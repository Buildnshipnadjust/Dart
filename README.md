# Dart Traveler

Throw a dart at the world and find your next trip.

**Play it:** https://buildnshipnadjust.github.io/Dart/ (works once GitHub Pages is switched on, see below)

## What's in v6.0

- **You aim the dart.** Hold the button, your hand steadies, then tires. Let go when the crosshair crosses the middle.
  A bullseye sends the dart to your best matches. Missing the board sends it somewhere wild.
- **Passport.** Every place the dart finds becomes a stamp. Places are Classic, Uncommon, Rare or Legendary, and rarer ones score more.
- **Points and levels.** Match + aim + rarity + new stamp. Levels unlock new darts (Lagoon, Toucan, Paper plane, Comet…).
- **Golden darts.** Earned only, never sold: a guaranteed bullseye somewhere you have never been.
- **Daily missions.** Three a day. Finish all three for a golden dart.
- **Mystery dart.** One country a day, the same for everyone. Six guesses, with distance and direction hints.
- **Challenges.** Send your score as a link. Your friend gets one dart to beat it and can send it back.
- **Streaks** forgive one missed day a week.
- Everything from v5.7 still works, and v5.7 saves carry over.

## Testing on several phones and PCs

1. Open the link above on each device.
2. **iPhone:** in Safari, tap Share → **Add to Home Screen**.
   **Android:** in Chrome, tap ⋮ → **Install app** (or **Add to Home screen**).
3. Each device keeps its own progress. Nothing is uploaded.

When a new version is pushed, close and reopen the app. The newest version loads whenever you are online.

## Switching on the test link (once)

On github.com, in the `Dart` repo, first make it public (**Settings → General → Danger Zone → Change visibility → Public**; free accounts can only publish public repos). Then **Settings → Pages → Build and deployment → Source: Deploy from a branch →
Branch: `main`, folder `/ (root)` → Save**. The link is live about a minute later.

## Files

| Path | What it is |
|---|---|
| `index.html` | The app, built into one file. This is what people open. |
| `versions/` | Every release as its own file, so you can always go back (`versions/v5.7.html`, `versions/v6.0.0.html`). |
| `src/` | The source, split into parts. Edit these, not `index.html`. |
| `tools/build.py` | Rebuilds `index.html` from `src/`: `python tools/build.py` |
| `tests/smoke.js` | Throws every kind of dart and opens every screen in a headless browser. |
| `sw.js`, `manifest.webmanifest`, `icons/` | Make it installable and let it work offline. |

Map outlines for the stamps and the mystery come from [Natural Earth](https://www.naturalearthdata.com/) (public domain).
Map tiles © Esri. Flags from flagcdn.com.
