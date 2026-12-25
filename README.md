# Clicglove

[Français](README.fr.md) · [Website](https://likeur.github.io/clicglove/) · [Changelog](CHANGELOG.md)

A Chrome extension that records a tab and turns it into a demo: it zooms in on your clicks, replaces the cursor with a cartoon one and shows your camera in a bubble. Nothing leaves your computer.

[![A real demo made with Clicglove: the camera moves from side by side to a bubble, a column, then full screen](docs/video/demo.webp)](https://likeur.github.io/clicglove/)

## Highlights

- **Automatic zooms** that move in when you click and follow the mouse.
- **A cartoon cursor** with 20 shapes, picked to match the page.
- **Your camera and voice**, in a bubble, beside the page or full screen.
- **Pause and resume** while recording.
- **An editor** with cuts, zooms, scenes, six layouts and 18 backdrops.
- **MP4 export** with no watermark, account or time limit.

## Install

You need Chrome 116 or later, on a computer.

1. Download [clicglove.zip](https://likeur.github.io/clicglove/clicglove.zip) and unzip it.
2. Open `chrome://extensions` and turn on developer mode.
3. Click “Load unpacked” and choose the unzipped `clicglove` folder.

To update, replace the contents of that folder with the new version, then click the reload arrow on the Clicglove card.

## Recording

On any website, click the icon, choose camera and microphone, then “Record this tab”. Click the icon again for a small menu, which is never in the video:

| Action | Shortcut | On a Mac |
|---|---|---|
| Pause or resume | `Alt+Shift+P` | `⌥⇧P` |
| Stop and open the editor | `Alt+Shift+S` | `⌥⇧S` |

Nothing is recorded during a pause: no picture, voice or clicks. The editor starts a new clip each time you resume, so you can easily trim around a pause. Change the shortcuts in `chrome://extensions/shortcuts`.

## Editing

The editor opens when recording stops and remembers your work.

![The Clicglove editor: preview, layouts, backdrops and timeline](docs/images/editor.webp)

- `Space` plays, `C` splits, `S` starts a scene, `Z` adds a zoom, `Delete` removes or restores the selection.
- `←` `→` move one frame, or one second with `Shift`. `⌘Z` / `Ctrl+Z` undoes, and redoes with `Shift`.
- `1` to `6` change the layout of the scene under the playhead. You can also drag the bubble from corner to corner in the preview.
- Next to “Create video”, choose Smooth (60 frames per second) or Light (30, half the file size).
- Drag the light edges to trim, a purple block to move a zoom, or its edges to change its length.

## Known limits

- Tab audio isn't recorded, only the microphone.
- The cursor's style is set while recording: Chrome always films the real cursor, so Clicglove hides it in the page and draws its own.
- Starting takes a few seconds, while the camera and encoders get ready.
- Only the last recording is kept.
- Without access to all websites, offered on installation, mouse tracking stops when you move to another website and doesn't work inside content embedded from another one, such as a YouTube video.
- A cursor image supplied by the website is replaced by the fallback shape it declares.
- Resizing the window while recording distorts the framing.
- The preview may pause briefly when it skips a cut; the exported video doesn't.

## Development

There is no build step: `extension/` is the extension.

- `npm install`, then `npm test`. The tests drive a real Chromium; `CHROME=/path/to/chrome` chooses another one.
- `npm run pack` creates the Chrome Web Store package in `dist/` and the ZIP offered on the website.
- `npm run icons` and `npm run images` redraw the icons and the store images.
- `npm run site` rebuilds the website in `docs/` in both languages. Its styles and script are edited there directly.

## Contributing

Ideas, bug reports and pull requests are welcome.

- [Contributing guide](CONTRIBUTING.md): set up the project, find your way around the code, send a change.
- [Report a bug or suggest an idea](https://github.com/Likeur/clicglove/issues/new/choose).
- [Report a security problem](SECURITY.md) privately.
- [Code of conduct](CODE_OF_CONDUCT.md).

## Licence

[MIT](LICENSE). `extension/vendor/` contains [Mediabunny](https://mediabunny.dev) 1.66.8, unmodified, under [MPL-2.0](extension/vendor/mediabunny.LICENSE).

[Privacy policy](PRIVACY.md)
