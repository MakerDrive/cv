When interactive guided tours started living inside this portfolio, every part of the authoring pipeline was tied directly to site scripts: a hardcoded 30-clip release count, Ubuntu-specific Opus transcoding checks, and scene-start pauses before every visual cue.

Moving the authoring toolchain into `rnd-pro/robla` separated generic ShowMD v1 concerns from host-site registries:

- **Format and compilation:** Markdown scenes (`NNN-id/main.show.md`) parse into deterministic presentation timelines with explicit speech-pause semantics (`speechWait: explicit`), so cues animate alongside voiceover unless a pause is requested.
- **Audio alignment:** Recorded `.mp3` or `.opus` voiceovers align at word level through OpenRouter (`elevenlabs/scribe-v2`) into canonical `workspace-aligned-sequence-v3` JSON files with self-verifying release manifests.
- **Static rhythm checks:** Before opening a browser, `robla rhythm` flags tight cue windows, long unillustrated spans, service-word anchors, and page backtracks.

This site now consumes `robla` as an external package while keeping its own target registry (`projects/*`, `directions/*`, article blocks, and media catalog) inside the host repository.
