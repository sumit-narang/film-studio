# Film studio

Turn app screenshots into a short cinematic film, in the browser.

Your screens lie on a dark stage and a virtual camera films them: an extreme macro shot down to the
display's red, green and blue sub-pixels, a pull back, a rack of focus from one screen to the next. Real
depth of field, bloom, vignette, grain and colour fringing give it a filmed look. You keyframe the camera on
a timeline, tune everything live, and export a frame-exact MP4.

Inspired by [almonk's behind-the-scenes post](https://x.com/almonk/status/2128782424326738428) on the
Rex launch video.

## Run it

It's plain HTML and JavaScript with no build step, but it has to be served over HTTP (browsers block
ES modules from `file://`). From this folder:

```sh
python3 -m http.server 8000
# or: npx serve
```

Then open <http://localhost:8000>.

**Requirements:**

- An internet connection, because [three.js](https://threejs.org) and
  [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) load from a CDN.
- A browser with WebCodecs to export video: Chrome, Edge, or Safari 17+. Everything else works in any
  modern browser.

## Add your screenshots

Drop images anywhere on the window, or use **Screens → Add screenshots…**. Any phone size works. Until
you add some, the phones show placeholder screens.

By default the project looks for five screenshots in `../weif-assets/` (the app it was first made for). To
start from your own, add them and remove the placeholders, then **Save** the project.

## Using it

- **Timeline:** each diamond is a camera keyframe.
  - Click one to jump to it and edit it.
  - Drag it to retime (it snaps to frames; hold Alt for free movement).
  - Click or drag the ruler to scrub.
  - Double-click the lane to add a key there.
- **Steering the camera:** drag in the viewport to orbit, right-drag to pan, and scroll to dolly.
  - On a key, this moves that key's camera.
  - Between keys you get a *free camera*: press **K** to keep it as a new key.
- **Focus:** shift-click anything in the viewport to focus on it; the orange ring marks the focus point.
  **Focus on target** makes the focus follow where the camera looks.
- **Shot panel:** name, time, lens (field of view), blur amount (shown as a rough f-stop), and how it moves
  into the next key: smooth, linear, ease in, ease out, or hold then cut.
- **Lens, Film, Stage & light, Phones:** every look setting, live.
- **Output:**
  - size: 720p to 4K, square, 4:5, 9:16 or 21:9;
  - frame rate;
  - quality;
  - length;
  - preview quality.
- **Render video:** renders every frame at full size and encodes an MP4 in the browser. It isn't real-time,
  so heavy settings just take longer and never drop frames. It uses H.264, or VP9/AV1 if the browser has no
  H.264 encoder.
- **Snapshot:** saves the current frame as a PNG at output size.
- **Save / Open:** download and load the whole project as a `.json` file, including any images you dropped
  in. Projects also autosave in the browser.
- **Reset:** click it twice to go back to the default film.

## Keyboard

| Key | Action |
|---|---|
| Space | Play / pause |
| K | Add a key with the current camera (or update the key you're on) |
| ← → | Step one frame |
| Shift ← → | Previous / next key |
| Home / End | Jump to start / end |
| Delete | Delete the selected key |
| G | Toggle guides (thirds, safe frame, focus point) |

## How it works

- **Scene:** each screenshot is a textured plane with a rounded bezel and a soft contact shadow, on a floor
  lit by a soft pool of light. When the camera gets close enough to see single pixels, the screen shader
  swaps in red, green and blue sub-pixel stripes.
- **Camera:** it follows a centripetal Catmull-Rom spline through the keys, with per-key easing. Lens,
  blur and focus point blend between keys.
- **Post:** the scene renders to a target with a depth texture. A depth-of-field pass then gathers a
  golden-angle spiral of samples sized by each pixel's circle of confusion. A last film pass adds colour
  fringe, bloom, exposure, vignette and grain.
- **Export:** frames are rendered one at a time, encoded with WebCodecs `VideoEncoder`, and muxed into an
  MP4 with mp4-muxer.

| File | What's in it |
|---|---|
| `index.html` | Layout and styles |
| `studio.js` | Scene, camera path, post passes, timeline, inspector, export |
