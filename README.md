# Film studio

A little browser app for filming app screenshots like almonk's Rex trailer: screens lying on a dark
stage, a virtual camera with real depth of field, a macro shot down to the screen's sub-pixels, and
film touches (exposure, bloom, vignette, grain, colour fringe). Keyframe the camera on a timeline,
fine-tune everything in the inspector, and render a frame-exact MP4.

Open it through the portfolio server: <http://localhost:8001/film-studio/>
(it loads the weif screenshots from `../weif-assets/`, and three.js from a CDN, so it needs the internet).

## Using it

- **Timeline:** each diamond is a camera keyframe. Click one to jump to it and edit it; drag it to
  retime (snaps to frames, hold Alt for free). Click or drag the ruler to scrub. Double-click the lane to
  add a key there.
- **Steering the camera:** drag in the viewport to orbit, right-drag (or two fingers) to pan, scroll to
  dolly. On a key, this moves that key's camera. Between keys you get a *free camera*: press **K** to keep
  it as a new key.
- **Focus:** shift-click anything in the viewport to focus on it (the orange ring shows the focus point).
  "Focus on target" makes the focus follow where the camera looks.
- **Shot panel:** name, time, lens (field of view), blur amount (≈ f-stop), and how it moves into the next
  key: smooth, linear, ease in/out, or hold-then-cut.
- **Lens / Film / Stage & light / Phones:** every look setting, live.
- **Screens:** rename, reorder, replace or remove; add more with the button or by dropping images on the
  window. Any phone size works.
- **Output:** size (720p to 4K, square, 4:5, 9:16, 21:9), frame rate, quality, film length, preview quality.
- **Render video** renders every frame at full size and encodes an H.264 MP4 in the browser (WebCodecs:
  Chrome, Edge, Safari 17+). It isn't real-time, so heavy settings just take longer, never drop frames.
  **Snapshot** saves the current frame as a PNG at output size.
- **Save / Open** download and load the whole project as a `.json` file (including dropped-in images).
  The project also autosaves in this browser. **Reset** (click twice) goes back to the default film.

## Keys

| Key | |
|---|---|
| Space | Play / pause |
| K | Add a key here with the current camera (or update the key you're on) |
| ← → | Step one frame |
| Shift ← → | Previous / next key |
| Home / End | Start / end |
| Delete | Delete the selected key |
| G | Guides (thirds, safe frame, focus point) |

## Files

- `index.html`: layout and styles
- `studio.js`: the scene, camera path (centripetal spline between keys), depth-of-field and film passes,
  the timeline, inspector and the MP4 render
