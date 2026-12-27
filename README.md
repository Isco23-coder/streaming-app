# Matchday

A personal football streaming player that runs in the browser and installs to a phone's home screen.
You supply the stream links; none are bundled except public test streams.

## Run

    npm install
    npm run dev      # also prints an address your phone can open on the same Wi-Fi
    npm test
    npm run build    # static site in dist/

## Adding a match

Tap **Add match** and paste sources, one `Name | URL` per line, or the contents of an M3U playlist.
Each source becomes a button under the player. HLS (`.m3u8`) and ordinary video files (`.mp4`, `.webm`) work.
Matches are stored only in that browser.

## Limits

- The stream's server must allow playback from other sites (CORS).
- DRM-protected streams, which most official broadcasters use, only play in the broadcaster's own app or site.
- If the app is served over `https`, `http` streams are blocked by the browser.

## Player

Double tap the sides to skip 10 seconds. Keyboard: space, arrows, `m` mute, `f` full screen.
