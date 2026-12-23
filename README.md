# Snapscape

> Snap your fingers. Be somewhere else.

[![Snapscape demo: snapping to move between holiday scenes](media/demo.gif)](media/demo.mp4)

[Watch the 17-second demo with sound](media/demo.mp4)

A browser toy that shows off your pictures by putting you inside them. Your
webcam is a mirror. Snap, and a shockwave spreads from your hand, leaving you
standing in one of your photos.

## What you can do

| Do this | What happens |
|---|---|
| Snap your fingers | Go to the next picture |
| Snap twice quickly | Go back to your real room |
| Swipe an open hand left or right | Next or previous picture |
| Press Space | Fake a snap, to see the effect |
| Press D | Show what the app sees and hears, for tuning |

Your hands glow while they are on camera, with a label for the gesture the app
thinks you are making.

## Run it

There is nothing to install or build. Clone the repo, then in its folder:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open <http://127.0.0.1:8000> in Chrome and allow the camera and microphone.
Without a microphone, swiping still works.

## Use your own pictures

Click **Choose your own pictures**, or drop image files anywhere on the page.
Wide pictures fill the screen. Tall ones are shown whole, over a blurred copy of
themselves. Pictures the browser cannot open are skipped.

## Privacy

Camera, microphone and pictures are processed inside the page. Nothing is
recorded or uploaded.

MediaPipe, the library that does the tracking, normally sends Google metrics
about its performance and usage (see its
[notice](vendor/mediapipe/NOTICE)). Snapscape blocks that with the
`Content-Security-Policy` line in `index.html`. Keep that line if you reuse the
code.

## How it works

- **Cutting you out:** a segmentation model marks which pixels are you. A WebGL
  shader draws the picture behind, tints you with its main colour, and lets its
  light wrap around your edges.
- **Hearing a snap:** a snap is too fast for a webcam alone, so three things must
  happen in order: thumb and middle finger touch, the microphone hears a short
  click, and the fingers come apart.
- **Seeing a swipe:** an open hand must cross a fifth of the screen in about a
  third of a second. Bringing your hand back is ignored.

The settings for all of this are at the top of `app.js`.

## Status

An experiment. The demo shows real snaps and swipes working for one person in
one room. Gesture detection has not been tuned across many hands, rooms or
microphones. If snaps are missed, press D to see which half is not registering.

## Credits

**Included in this repo**

- [MediaPipe Tasks Vision](https://www.npmjs.com/package/@mediapipe/tasks-vision)
  1.4.0 by Google, unmodified, Apache License 2.0
  ([licence](vendor/mediapipe/LICENSE), [notice](vendor/mediapipe/NOTICE)).
- MediaPipe models by Google, Apache License 2.0 according to their model cards:
  [Hand Landmarker](https://storage.googleapis.com/mediapipe-assets/Model%20Card%20Hand%20Tracking%20(Lite_Full)%20with%20Fairness%20Oct%202021.pdf)
  and [Selfie Segmentation](https://storage.googleapis.com/mediapipe-assets/Model%20Card%20MediaPipe%20Selfie%20Segmentation.pdf).
- Sample pictures from [Unsplash](https://unsplash.com/license), found through
  [Lorem Picsum](https://picsum.photos):
  [snow camp](https://unsplash.com/photos/yOujaSETXlo) by Wolfgang Lutz,
  [pink peak](https://unsplash.com/photos/9RqA6tnT0gA) by Samuel Zeller,
  [waterfall](https://unsplash.com/photos/VB-w_3dnyvI) by Andrew Coelho and
  [canal](https://unsplash.com/photos/agkblvPff5U) by Linh Nguyen.

**Referred to while making it** (no code was copied from these)

- [Background Features in Google Meet, Powered by Web ML](https://research.google/blog/background-features-in-google-meet-powered-by-web-ml/)
  by Tingbo Hou and Tyler Mullen, for wrapping the background's light around a
  person's edges.
- Google's guides to
  [gesture recognition](https://developers.google.com/edge/mediapipe/solutions/vision/gesture_recognizer/web_js)
  and [image segmentation](https://developers.google.com/edge/mediapipe/solutions/vision/image_segmenter).
- Earlier hand-controlled projects, looked at for what had already been done:
  [Bolt's particle cloud and photo gallery](https://bolt.new/blog/build-rebuilds-interactive-particle-effects-with-hand-tracking)
  by Jakub Skrzypczak, and the
  [particle simulator featured on 80.lv](https://80.lv/articles/impressive-particle-simulator-controlled-by-hand-gestures).

## Licence

[MIT](LICENSE) for Snapscape's own code. The items under "Included in this repo"
keep their own licences.
