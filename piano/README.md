# Pianostemmer

A small web app for touching up a piano that is already roughly in tune. It listens through the microphone, recognises the key you play and shows which way to turn the tuning pin.

Live: https://wesselver.github.io/piano/ (interface in Dutch)

## What it does

- Recognises all 88 keys and shows the deviation in cents (100 cents is one semitone).
- Shows the direction: clockwise is tighter and higher, counterclockwise is looser and lower.
- Keeps an overview of every measured key, so you only touch the ones that are off.
- Tunes to A4 = 440 Hz, or to the average pitch of your own piano ("Volg mijn piano").
- Plays the target tone as a reference ("Hoor toon").

## Add it to an iPhone home screen

1. Open the live link in Safari.
2. Tap Share, then "Add to Home Screen". Keep "Open as Web App" on if it is shown.
3. Open "Stemmer" from the home screen and allow the microphone.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Interface, styling and app logic |
| `engine.js` | Pitch detection: finds the key and its frequency from a piece of audio |
| `icon.png` | Home screen icon |

No build step and no dependencies, apart from the Archivo font from Google Fonts.

## How the pitch detection works

1. An FFT of the last 32768 samples (about 0.7 seconds) gives the peaks in the sound.
2. Each key is compared with those peaks. Piano strings are stiff, so their overtones are slightly sharp: the model accounts for that.
3. The fundamental is measured directly, or for bass notes calculated from the overtones.
4. The target includes an average octave stretch, as piano tuners apply.

## Limits

- Tested with synthesised piano tones, not yet checked against a professional tuner.
- The octave stretch is an average, not measured for your piano. Trust your ears in the lowest and highest octaves.
- Mute the neighbouring strings: most keys have up to three, and the app needs to hear one at a time.

## Privacy

Audio is analysed on the device and is never recorded or sent. Measurements are stored in the browser only.
