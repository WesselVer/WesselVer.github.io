# Pianostemmer

A small web app for touching up a piano that is already roughly in tune. It listens through the microphone, recognises the key you play and shows which way to turn the tuning pin.

Live: https://wesselver.github.io/piano/ (interface in Dutch)

## What it does

- Recognises all 88 keys and shows the deviation in cents (100 cents is one semitone).
- Shows the direction: clockwise is tighter and higher, counterclockwise is looser and lower.
- Keeps an overview of every measured key, so you only touch the ones that are off.
- Tunes to A4 = 440 Hz, or to the average pitch of your own piano ("Volg mijn piano").
- Compares two strings of the same key ("Zweving"): shows the beating as a wave and which way to turn the second string.
- Guides you through the job with a step-by-step checklist, including the next key that needs work.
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
| `beat.js` | Beat meter: finds the difference between two strings sounding together |
| `recorder.js` | Passes live microphone audio to the beat meter |
| `icon.png` | Home screen icon |

No build step and no dependencies, apart from the Archivo font from Google Fonts.

## How the pitch detection works

1. An FFT of the last 32768 samples (about 0.7 seconds) gives the peaks in the sound.
2. Each key is compared with those peaks. Piano strings are stiff, so their overtones are slightly sharp: the model accounts for that.
3. The fundamental is measured directly, or for bass notes calculated from the overtones.
4. The target includes an average octave stretch, as piano tuners apply.

## How the beat meter works

1. The app remembers the overtones of the string you tuned on its own.
2. With a second string added, every overtone holds two frequencies very close together. For up to four overtones, two decaying vibrations are fitted to the last few seconds of sound.
3. The one that does not match the remembered string is the string to turn. If that is unclear, no direction is shown.

When changing a script, raise the `?v=` number in `index.html` so phones do not mix old and new files.

## Limits

- Tested with synthesised piano tones, not yet checked against a professional tuner.
- The octave stretch is an average, not measured for your piano. Trust your ears in the lowest and highest octaves.
- Tune the first string of a key with its neighbours muted: most keys have up to three strings.
- A difference of about 1 cent or less counts as equal. If you still hear beating, trust your ears.

## Privacy

Audio is analysed on the device and is never saved or sent: only the last four seconds are held in memory. Measurements are stored in the browser only.
