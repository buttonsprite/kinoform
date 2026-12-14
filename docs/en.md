# KinoForm

[Open the editor](https://buttonsprite.github.io/kinoform/) · [Browse effects](https://buttonsprite.github.io/kinoform/effects.html) · [中文](../README.md)

KinoForm is a local-first video editor for creators and coding agents. Give your agent a reference and your own footage. Keep an editable project, an MP4 and a reusable style. The current interface is in Chinese.

Try [a railway mystery](https://buttonsprite.github.io/kinoform/?demo=case) or [a four-chapter comedy](https://buttonsprite.github.io/kinoform/?demo=chapter) with the same live-action train clips. Select an incoming shot to change its transition and duration. The hosted editor downloads the four sample files on demand. See [sources and timing](./rail.md).

In desktop Chrome, open [Who took the pudding?](https://buttonsprite.github.io/kinoform/?demo=comedy) to edit four shots on the main timeline. Switch between comedy, investigation, symmetrical chapters and graphic cuts. Save the project to keep the footage references and text, or export the style to reuse timing and sound decisions. For a new project, select your own media and check shot roles before reordering. See [directions](./directions.md).

[After the last train](https://buttonsprite.github.io/kinoform/night.html) has a separate pixel editor. Its project JSON contains imported files. Keep it private. **加入时间线** renders this sample to an MP4 and splits it at the shot boundaries. Save the MP4 alongside the main project. The editor processes media in the browser. Check the privacy settings of any external agent you use.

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
