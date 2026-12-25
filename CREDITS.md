# Credits

## In this project

| What | From | Licence |
| --- | --- | --- |
| Base models of Byte Ronin, Orbit, Toofan, Chhaya, Angaar, Dev, Zoya, Raag | [Grab3D](https://grab3d.com/models/characters/): samurai, space-marine, armored-knight, kunoichi, barbarian, man, woman, guitarist. Grab3D says they are AI-assisted (made with Meshy, reworked in Blender). | CC0 1.0 |
| Bijli, Samay | Sculpted for Deskling in Blender with `tools/blender`, on a body from [MakeHuman / MPFB](https://extensions.blender.org/add-ons/mpfb/) | Body and skin assets CC0 1.0 |
| Movements in `assets/motions.bin` | Universal Animation Library 1 and 2 by [Quaternius](https://quaternius.com) | CC0 1.0 |
| Face and hand tracking in `models/vision` | Google [MediaPipe](https://ai.google.dev/edge/mediapipe) | Apache 2.0 |
| 3D engine, app shell | [three.js](https://threejs.org), [Electron](https://www.electronjs.org) | MIT |

## Downloaded on first use

| What | From | Licence |
| --- | --- | --- |
| Ears | OpenAI Whisper small through [Transformers.js](https://github.com/huggingface/transformers.js) | Apache 2.0 |
| Indian voices | [Indic Tiny TTS](https://huggingface.co/sulabhkatiyar) by Sulabh Katiyar. The card of the English voice says that the speaker's consent to a public voice model is not documented. | CC BY 4.0 |
| Vocoder | Vocos | MIT |
| World voices | Supertonic 3 through [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) (Apache 2.0) | OpenRAIL-M: has rules on how it may be used |

## Installed separately

[Ollama](https://ollama.com) (MIT) with Gemma 4 E2B or Qwen3.5 2B (Apache 2.0).

## Asked over the internet, only when you ask the hero

- Weather: [Open-Meteo.com](https://open-meteo.com), CC BY 4.0, free for non-commercial use only
- News and answers: [Wikipedia](https://www.wikipedia.org), CC BY-SA
- Quiz questions: [Open Trivia Database](https://opentdb.com), CC BY-SA 4.0

The Grab3D models were made lighter with `tools/prepare-model.py`, and the movements packed with `tools/build-motions.mjs`. Names, personalities, colours, powers, faces and gestures were made for Deskling. If a store asks about AI-generated content, the base models count.
