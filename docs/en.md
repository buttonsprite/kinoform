# KinoForm

[Open the editor](https://buttonsprite.github.io/kinoform/) · [Browse effects](https://buttonsprite.github.io/kinoform/samples.html) · [中文](../README.md)

KinoForm is a local-first video editor for creators and coding agents. Give your agent a reference and your own footage. Keep an editable project, an MP4 and a reusable style. The current interface is in Chinese.

In desktop Chrome, start with [接个梗](https://buttonsprite.github.io/kinoform/samples.html) to rewrite a comedy short or [末班车之后](https://buttonsprite.github.io/kinoform/night.html) to make a vertical pixel story. Each sample saves its own editable JSON. Pixel projects include any imported media. Keep them private. From the main editor, **加入时间线** renders a sample into a single MP4 and splits it at the scene boundaries. Save that source alongside your timeline project. **选择素材** imports media, **保存工程** saves a project and **导出 MP4** exports a movie. Files stay in your browser. Check the data settings of any external agent you use.

For local automation, install Node.js 24, Chrome, FFmpeg and ffprobe. Run the following commands from the project root.

```sh
npm ci
npm run doctor
npm run build
node src/cli.ts film init first.film.json recording.mp4
node src/cli.ts film tracks reference.mp4 reference.tracks.json
node src/cli.ts film render first.film.json first.mp4
```

A project references source files by name. Keep the original media beside the project. Have your agent read the [editing skill](../.agents/skills/edit-local-film/SKILL.md) to create an edit. The CLI uses the same compositor as the browser. With only an exported reference, track detection is approximate and needs review.

To animate a photo returning to a matching thumbnail in the recording, use the following commands. Check the returned applied flag and the landing frame. If matching fails, use a [manual target](../examples/dock.json) instead of auto.

```sh
node src/cli.ts film scene first.film.json photo.png auto bound.film.json
node src/cli.ts film render bound.film.json result.mp4
node src/cli.ts film learn bound.film.json album.form.json
```

Use the style with another recording and a new photo. The style stores timing and motion, leaving source images and absolute target coordinates in the original project. macOS users can optionally pre-render shots via Metal. See [contributing](../CONTRIBUTING.md) for the test suite and [third-party notices](../THIRD_PARTY_NOTICES.md) for dependency licenses.

## Cue-based editing

Use the [sequence guide](./sequence.md) to place independent voice clips, image reactions, callouts and editorial titles. The optional Mac tools read text and face positions and transcribe Mandarin speech with installed system resources. Review all candidate labels before reusing them. A portable HTML project includes the referenced media in full, including material outside the edit.
