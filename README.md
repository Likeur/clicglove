# Clicglove

[Français](README.fr.md)

A Chrome extension that records a tab and turns it into a demo: it zooms in on your clicks, replaces the cursor with a cartoon one and shows your camera in a bubble. Nothing leaves your computer.

![The Clicglove editor](store/en/1-editor.png)

## Try it

1. Download this repository, open `chrome://extensions` and turn on developer mode.
2. Click “Load unpacked” and choose the `extension/` folder.
3. On any website, click the icon, choose camera and microphone, then “Record this tab”. Click the icon again to stop.

## Editing

The editor opens when recording stops and remembers your work.

- `Space` plays, `C` splits, `Z` adds a zoom, `Delete` removes or restores the selection.
- `←` `→` move one frame, or one second with `Shift`. `⌘Z` / `Ctrl+Z` undoes, and redoes with `Shift`.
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

There is no build step: `extension/` is the extension. Comments in the code are in French.

- `npm install`, then `npm test`. The tests drive a real Chromium; `CHROME=/path/to/chrome` chooses another one.
- `npm run pack` creates the Chrome Web Store package in `dist/`.
- `npm run icons` and `npm run images` redraw the icons and the store images.

## Licence

[MIT](LICENSE). `extension/vendor/` contains [Mediabunny](https://mediabunny.dev) 1.66.8, unmodified, under [MPL-2.0](extension/vendor/mediabunny.LICENSE).

[Privacy policy](PRIVACY.md)
