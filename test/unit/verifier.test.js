import assert from 'node:assert/strict';
import test from 'node:test';
import projectConfig from '../../project.cfg.js';
import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { CV_SHOW_AUDIO_RELEASE } from '../../src/static-pages/data/cvShowPresentationProject.js';
import { CV_SHOW_WEB_AUDIO_RELEASE } from '../../src/static-pages/data/cvShowWebAudioRelease.js';
import { CV_SHOW_WEB_AUDIO_RELEASE_EN } from '../../src/static-pages/data/cvShowWebAudioReleaseEn.js';
import { CV_SHOW_WEB_AUDIO_RELEASE_ES } from '../../src/static-pages/data/cvShowWebAudioReleaseEs.js';
import {
  resolveScriptPath,
  verifyHtmlContent,
  verifyCssContent,
  verifyJsMetafile,
  verifyMainBundleSize,
  verifyRuntimeMarkdownAssetSeparation,
  verifyRuntimeTourAssetSeparation,
  verifyPortfolioSocialMetadata,
  verifyCvShowWebAudioMasterCompatibility,
  verifyCvShowWebAudioPublication,
  verifyNoPublicWavArtifacts,
  runVerification,
  EXECUTABLE_ASSET_ALLOWLIST,
  MAIN_JS_SIZE_LIMITS,
} from '../../scripts/verify-production-build.js';

test('verifier requires matching 1200x630 social metadata on public portfolio pages', () => {
  let distDir = '/mock/dist';
  let htmlPath = '/mock/dist/projects/alpha/index.html';
  let valid = `
    <meta property="og:image" content="https://MakerDrive.github.io/cv/social-cards/projects-alpha.png">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta name="twitter:image" content="https://MakerDrive.github.io/cv/social-cards/projects-alpha.png">
  `;

  assert.equal(verifyPortfolioSocialMetadata(valid, htmlPath, distDir), true);
  assert.throws(
    () => verifyPortfolioSocialMetadata(valid, '/mock/dist/skills/agentic-ai/index.html', distDir),
    /must reference its own generated social card/,
  );
  assert.throws(
    () => verifyPortfolioSocialMetadata(
      valid.replace('content="630"', 'content="720"'),
      htmlPath,
      distDir,
    ),
    /must declare a 1200x630 social image/,
  );
  assert.equal(
    verifyPortfolioSocialMetadata(
      `${valid}<meta name="robots" content="noindex, follow">`,
      '/mock/dist/pulse/retired/index.html',
      distDir,
    ),
    false,
  );
});

test('verifier resolveScriptPath handles absolute and relative paths', () => {
  const distDir = '/mock/dist';
  const htmlPath = '/mock/dist/projects/agent-portal/index.html';

  assert.equal(
    resolveScriptPath('/cv/js/index.js', htmlPath, distDir),
    'js/index.js'
  );

  assert.equal(
    resolveScriptPath('/js/ForceWorker.js', htmlPath, distDir),
    'js/ForceWorker.js'
  );

  assert.equal(
    resolveScriptPath('../../js/index.js?v=123', htmlPath, distDir),
    'js/index.js'
  );
});

test('verifier verifyHtmlContent rejects importmap with quoted or unquoted attributes', () => {
  const distDir = '/mock/dist';
  const htmlPath = '/mock/dist/index.html';

  assert.throws(
    () => verifyHtmlContent('<script type="importmap">{"imports": {}}</script>', htmlPath, distDir),
    /contains an importmap/
  );

  assert.throws(
    () => verifyHtmlContent('<script type=importmap>{"imports": {}}</script>', htmlPath, distDir),
    /contains an importmap/
  );
});

test('verifier verifyHtmlContent rejects Google Fonts', () => {
  const distDir = '/mock/dist';
  const htmlPath = '/mock/dist/index.html';

  assert.throws(
    () => verifyHtmlContent('<link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined" rel="stylesheet">', htmlPath, distDir),
    /contains external Google Fonts/
  );
});

test('verifier verifyHtmlContent rejects external CDN script tags', () => {
  const distDir = '/mock/dist';
  const htmlPath = '/mock/dist/index.html';

  assert.throws(
    () => verifyHtmlContent('<script src="https://cdn.jsdelivr.net/npm/@symbiotejs/symbiote/core/index.js"></script>', htmlPath, distDir),
    /contains CDN script src/
  );
});

test('verifier verifyHtmlContent rejects extra execution assets', () => {
  const distDir = '/mock/dist';
  const htmlPath = '/mock/dist/index.html';

  assert.throws(
    () => verifyHtmlContent('<script src="js/another-script.js"></script>', htmlPath, distDir),
    /loads extra\/undeclared execution asset/
  );
});

test('verifier verifyHtmlContent rejects any inline executable script except application/json', () => {
  const distDir = '/mock/dist';
  const htmlPath = '/mock/dist/index.html';

  // plain script
  assert.throws(
    () => verifyHtmlContent('<script>console.log("plain")</script>', htmlPath, distDir),
    /contains inline executable script/
  );

  // type=module
  assert.throws(
    () => verifyHtmlContent('<script type="module">import { something } from "somewhere";</script>', htmlPath, distDir),
    /contains inline executable script/
  );

  assert.throws(
    () => verifyHtmlContent("<script type='module'>import('something');</script>", htmlPath, distDir),
    /contains inline executable script/
  );

  // unquoted
  assert.throws(
    () => verifyHtmlContent("<script type=module>import('something');</script>", htmlPath, distDir),
    /contains inline executable script/
  );
});

test('verifier verifyHtmlContent accepts allowed execution assets and application/json scripts', () => {
  const distDir = '/mock/dist';
  const htmlPath = '/mock/dist/index.html';

  const goodHtml = `
    <!DOCTYPE html>
    <html>
      <head>
        <script src=js/index.js?v=abcdef></script>
        <script src="js/ForceWorker.js"></script>
        <script id="data" type=application/json>{"key": "value"}</script>
        <script type="application/json">{"imports":{}}</script>
        <script type='application/json'>{}</script>
      </head>
      <body></body>
    </html>
  `;

  // Should not throw
  verifyHtmlContent(goodHtml, htmlPath, distDir);
  assert.ok(true);
});

test('verifier verifyCssContent checks external font imports and remote @import', () => {
  const distDir = '/mock/dist';
  const cssPath = '/mock/dist/css/index.css';

  const badCss1 = `
    @import url('https://fonts.googleapis.com/css2?family=Roboto');
    body { font-family: Roboto; }
  `;
  assert.throws(
    () => verifyCssContent(badCss1, cssPath, distDir),
    /contains external Google Fonts/
  );

  const badCss2 = `
    @import url("http://example.com/style.css");
  `;
  assert.throws(
    () => verifyCssContent(badCss2, cssPath, distDir),
    /contains remote @import for http\/https/
  );

  const badCss3 = `
    @import "https://example.com/style.css";
  `;
  assert.throws(
    () => verifyCssContent(badCss3, cssPath, distDir),
    /contains remote @import for http\/https/
  );

  const goodCss = `
    @import url("./local-styles.css");
    body {}
  `;
  // Should not throw
  verifyCssContent(goodCss, cssPath, distDir);
  assert.ok(true);
});

test('verifier verifyCssContent checks material-symbols.css requirements', () => {
  const distDir = '/mock/dist';
  const fontCssPath = '/mock/dist/js/material-symbols.css';

  assert.throws(
    () => verifyCssContent(`@import url('https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined');`, fontCssPath, distDir),
    /contains external Google Fonts/
  );

  assert.throws(
    () => verifyCssContent(`.material-symbols-outlined { font-family: sans-serif; }`, fontCssPath, distDir),
    /missing local font asset reference/
  );

  assert.throws(
    () => verifyCssContent(`@import url('./other.css'); url('material-symbols-outlined-400.ttf')`, fontCssPath, distDir),
    /contains forbidden @import statements/
  );

  const goodFontCss = `
    @font-face {
      font-family: 'Material Symbols Outlined';
      src: url('./material-symbols-outlined-400.ttf') format('truetype');
    }
  `;

  verifyCssContent(goodFontCss, fontCssPath, distDir);
  assert.ok(true);
});

test('verifier verifyJsMetafile rejects any import record across all outputs', () => {
  const badMetafile = {
    outputs: {
      'dist/js/worker.js': {
        imports: [] // First output has no imports
      },
      'dist/js/index.js': {
        imports: [
          { path: '@symbiotejs/symbiote', kind: 'import-statement' }
        ]
      }
    }
  };

  assert.throws(
    () => verifyJsMetafile(badMetafile),
    /contains import record to: "@symbiotejs\/symbiote"/
  );

  const badMetafile2 = {
    outputs: {
      'dist/js/worker.js': {
        imports: []
      },
      'dist/js/index.js': {
        imports: [
          { path: 'blob:dynamic', kind: 'dynamic-import' }
        ]
      }
    }
  };

  assert.throws(
    () => verifyJsMetafile(badMetafile2),
    /contains import record to: "blob:dynamic"/
  );

  const goodMetafile = {
    outputs: {
      'dist/js/index.js': {
        imports: []
      },
      'dist/js/worker.js': {
        imports: []
      }
    }
  };

  verifyJsMetafile(goodMetafile);
  assert.ok(true);
});

test('verifier enforces the main bundle budget and runtime Markdown asset boundary', () => {
  // The literal is pinned on purpose: a budget change must be a conscious act
  // in MAIN_JS_SIZE_LIMITS *and* here, or the raise is invisible in review.
  assert.deepStrictEqual(MAIN_JS_SIZE_LIMITS, {
    raw: 2000000,
    gzip: 490000,
  });

  let measured = verifyMainBundleSize('small bundle', { raw: 100, gzip: 100 });
  assert.equal(measured.raw, 12);
  assert.ok(measured.gzip > 0 && measured.gzip <= 100);
  assert.throws(
    () => verifyMainBundleSize('too large', { raw: 1, gzip: 100 }),
    /bytes raw; limit is 1/,
  );
  assert.throws(
    () => verifyMainBundleSize('too compressed', { raw: 100, gzip: 1 }),
    /bytes gzip; limit is 1/,
  );

  verifyRuntimeMarkdownAssetSeparation(
    'const asset = "js/markdown-viewer/index.js";',
    'const markedHighlight = true; const message = "Markdown source is missing.";',
  );
  verifyRuntimeTourAssetSeparation(
    'const asset = "js/tour-player/index.js";',
    'const events = ["portfolio-show-start", "portfolio-show-phase"];',
  );
  assert.throws(
    () => verifyRuntimeMarkdownAssetSeparation(
      'const asset = "js/markdown-viewer/index.js"; const markedHighlight = true;',
      'const markedHighlight = true; const message = "Markdown source is missing.";',
    ),
    /contains the Markdown renderer implementation/,
  );
});

test('full verifier success and failure scenarios', async () => {
  const rootDir = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cv-native-build-dist-'));
  try {
    await fs.mkdir(path.join(tmpDir, 'js'), { recursive: true });
    await fs.mkdir(path.join(tmpDir, 'css'), { recursive: true });

    const writeSuccessFiles = async () => {
      await fs.writeFile(path.join(tmpDir, 'index.html'), '<script src="js/index.js"></script>');
      await fs.writeFile(path.join(tmpDir, '404.html'), '<script src="js/index.js"></script>');
      await fs.writeFile(path.join(tmpDir, 'robots.txt'), 'User-agent: *');
      await fs.writeFile(path.join(tmpDir, 'css/index.css'), 'body {}');
      await fs.writeFile(
        path.join(tmpDir, 'js/index.js'),
        'const markdown = "js/markdown-viewer/index.js"; const tour = "js/tour-player/index.js";',
      );
      await fs.mkdir(path.join(tmpDir, 'js/notchset-theme'), { recursive: true });
      await fs.writeFile(path.join(tmpDir, 'js/notchset-theme/index.js'), 'export default () => {};');
      await fs.mkdir(path.join(tmpDir, 'js/markdown-viewer'), { recursive: true });
      await fs.writeFile(
        path.join(tmpDir, 'js/markdown-viewer/index.js'),
        'const markedHighlight = true; const message = "Markdown source is missing.";',
      );
      await fs.mkdir(path.join(tmpDir, 'js/tour-player'), { recursive: true });
      await fs.writeFile(
        path.join(tmpDir, 'js/tour-player/index.js'),
        'const events = ["portfolio-show-start", "portfolio-show-phase"];',
      );
      await fs.mkdir(path.join(tmpDir, 'js/live-observation'), { recursive: true });
      await fs.writeFile(
        path.join(tmpDir, 'js/live-observation/index.js'),
        'const live = "js/live-observation/index.js";',
      );
      await fs.mkdir(path.join(tmpDir, 'js/show-log'), { recursive: true });
      await fs.writeFile(path.join(tmpDir, 'js/show-log/index.js'), 'export const getShowLog = () => ({});');
      await fs.writeFile(path.join(tmpDir, 'js/ForceWorker.js'), 'console.log("hello worker");');
      await fs.writeFile(path.join(tmpDir, 'js/icons-ready.js'), 'document.documentElement.setAttribute("data-icons-ready", "");');
      await fs.writeFile(path.join(tmpDir, 'js/material-symbols.css'), 'url("material-symbols-outlined-400.ttf")');
      await fs.writeFile(path.join(tmpDir, 'js/material-symbols-outlined-400.ttf'), 'fontdata');
      try {
        await fs.stat(path.join(tmpDir, 'cv-show-audio'));
      } catch {
        await fs.cp(
          path.join(rootDir, 'src/static-pages/copy-cv-show-audio'),
          path.join(tmpDir, 'cv-show-audio'),
          { recursive: true },
        );
      }
    };

    // 1. Success
    await writeSuccessFiles();
    await runVerification(tmpDir);
    assert.ok(true);

    // 2. Missing asset
    await fs.unlink(path.join(tmpDir, '404.html'));
    await assert.rejects(runVerification(tmpDir), /required file "404.html" is missing/);
    await writeSuccessFiles();

    // 3. Import map with minified unquoted attributes
    await fs.writeFile(path.join(tmpDir, 'index.html'), '<script type=importmap>{"imports":{}}</script>');
    await assert.rejects(runVerification(tmpDir), /contains an importmap script tag/);
    await writeSuccessFiles();

    // 4. Unexpected unreferenced JS
    await fs.writeFile(path.join(tmpDir, 'js/extra.js'), 'console.log("extra");');
    await assert.rejects(runVerification(tmpDir), /extra unreferenced JS file found/);
    await fs.unlink(path.join(tmpDir, 'js/extra.js'));

    // 5. Raw package tree
    await fs.mkdir(path.join(tmpDir, 'node_modules'));
    await fs.writeFile(path.join(tmpDir, 'node_modules/index.js'), 'console.log("bad");');
    await assert.rejects(runVerification(tmpDir), /forbidden raw package path segment "node_modules"/);
    await fs.rm(path.join(tmpDir, 'node_modules'), { recursive: true, force: true });

    // 6. External font CSS
    await fs.writeFile(path.join(tmpDir, 'css/index.css'), '@import url("https://fonts.googleapis.com/css2?family=Roboto");');
    await assert.rejects(runVerification(tmpDir), /contains external Google Fonts/);
    await writeSuccessFiles();

    // 7. Parser-visible static import
    await fs.writeFile(
      path.join(tmpDir, 'js/index.js'),
      'const markdown = "js/markdown-viewer/index.js"; const tour = "js/tour-player/index.js"; import { foo } from "./foo.js";',
    );
    await assert.rejects(runVerification(tmpDir), /contains import record to: "\.\/foo\.js"/);
    await writeSuccessFiles();

    // 8. Parser-visible dynamic import
    await fs.writeFile(
      path.join(tmpDir, 'js/index.js'),
      'const markdown = "js/markdown-viewer/index.js"; const tour = "js/tour-player/index.js"; const mod = await import("./foo.js");',
    );
    await assert.rejects(runVerification(tmpDir), /contains import record to: "\.\/foo\.js"/);

    // 9. Public builds never contain source WAVs.
    await writeSuccessFiles();
    await fs.writeFile(path.join(tmpDir, 'source-master.wav'), 'private master');
    await assert.rejects(runVerification(tmpDir), /forbidden WAV asset/);
    await fs.unlink(path.join(tmpDir, 'source-master.wav'));

    // 10. Only the selected immutable 61-file audio release may be copied.
    await fs.writeFile(path.join(tmpDir, 'cv-show-audio', 'unexpected.txt'), 'extra release state');
    await assert.rejects(runVerification(tmpDir), /public CV Show audio tree contains unexpected files/);
    await fs.unlink(path.join(tmpDir, 'cv-show-audio', 'unexpected.txt'));

    // 11. Source and dist must retain exact content-addressed delivery bytes.
    let releaseRoot = path.join(
      tmpDir,
      'cv-show-audio',
      path.dirname(CV_SHOW_WEB_AUDIO_RELEASE.manifest.path),
    );
    let releaseManifest = JSON.parse(await fs.readFile(path.join(releaseRoot, 'manifest.json')));
    await fs.appendFile(path.join(releaseRoot, releaseManifest.clips[0].deliveryFile), 'diverged');
    await assert.rejects(runVerification(tmpDir), /does not match its manifest identity/);

  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('build script hygiene and rename contracts', async () => {
  const rootDir = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
  const pkgStr = await fs.readFile(path.join(rootDir, 'package.json'), 'utf8');
  const pkg = JSON.parse(pkgStr);

  assert.equal(pkg.scripts['copy-force-worker'], undefined, 'copy-force-worker script should be removed');
  assert.equal(pkg.scripts['write-material-symbols-css'], undefined, 'write-material-symbols-css script should be removed');

  assert.equal(pkg.scripts['copy-material-symbols-assets'], undefined, 'copy-material-symbols-assets script should be removed');
  assert.deepEqual(projectConfig.static.copy, [
    {
      from: './node_modules/symbiote-ui/icons/material-symbols.css',
      to: './js/material-symbols.css',
    },
    {
      from: './node_modules/symbiote-ui/icons/material-symbols-outlined-400.ttf',
      to: './js/material-symbols-outlined-400.ttf',
    },
    {
      from: './src/static-pages/icons-ready.js',
      to: './js/icons-ready.js',
    },
  ], 'JSDA must copy Material Symbols assets (and the icon-ready marker) for build and SSG preview');
  // The social card render + copy are extracted into 'build:content' so the
  // publish chain can compose them with a single render pass.
  assert.match(pkg.scripts['build'], /npm run render-social-cards && npm run build:content$/, 'build = render then content');
  assert.match(pkg.scripts['build:content'], /npm run copy-social-cards/, 'content copy should copy social cards');
  assert.match(pkg.scripts['build:content'], /npm run build-force-worker/, 'content should call build-force-worker');
  assert.match(pkg.scripts['build:content'], /npm run verify-production-build$/, 'verification must be last in the content chain');
  assert.equal(
    pkg.scripts['publish-social-cards'],
    'npm run render-social-cards && npm run sync-social-cards && npm run build:content',
    'publish composes one render against content (no second render)',
  );
  assert.equal(
    pkg.scripts['verify:cv-show-web-audio'],
    'node ./scripts/verify-cv-show-web-audio.js',
    'the accepted web-audio release must have an explicit owning verifier',
  );
  assert.match(
    pkg.scripts['build:content'],
    /npm run clean && npm run cv-show:build && npx jsda build/u,
    'the show is compiled from its ShowMD catalog before the site build',
  );

  const workerJs = await fs.readFile(path.join(rootDir, 'scripts/build-force-worker.js'), 'utf8');
  assert.match(workerJs, /import\s+\{\s*jsBuild\s*\}\s+from\s+['"]jsda-kit\/server\/build-asset\.js['"]/, 'must import jsBuild');
  assert.match(workerJs, /fileURLToPath/, 'must use fileURLToPath');
  assert.doesNotMatch(workerJs, /console\.log/, 'must not have console.log');
});

test('production verifier binds the exact selected public audio tree without media subprocesses', async (t) => {
  const rootDir = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'cv-web-audio-dist-'));
  t.after(() => fs.rm(temporary, { recursive: true, force: true }));
  await fs.cp(
    path.join(rootDir, 'src/static-pages/copy-cv-show-audio'),
    path.join(temporary, 'cv-show-audio'),
    { recursive: true },
  );
  let result = await verifyCvShowWebAudioPublication({ rootDir, distDir: temporary });
  assert.deepEqual(result, {
    releaseId: CV_SHOW_WEB_AUDIO_RELEASE.releaseId,
    revision: CV_SHOW_WEB_AUDIO_RELEASE.revision,
    files: 47,
    clips: 23,
    alignedSequences: 23,
    mediaProbed: false,
    translatedReleaseIds: [CV_SHOW_WEB_AUDIO_RELEASE_ES.releaseId, CV_SHOW_WEB_AUDIO_RELEASE_EN.releaseId],
  });
  let manifest = JSON.parse(await fs.readFile(path.join(
    rootDir,
    'src/static-pages/copy-cv-show-audio',
    CV_SHOW_WEB_AUDIO_RELEASE.manifest.path,
  ), 'utf8'));
  assert.equal(verifyCvShowWebAudioMasterCompatibility({
    selector: CV_SHOW_WEB_AUDIO_RELEASE,
    manifest,
  }), true);
  assert.throws(() => verifyCvShowWebAudioMasterCompatibility({
    selector: CV_SHOW_WEB_AUDIO_RELEASE,
    manifest,
    release: {
      ...CV_SHOW_AUDIO_RELEASE,
      manifests: { ...CV_SHOW_AUDIO_RELEASE.manifests, voice: 'wrong-voice' },
    },
  }), /not artifact-equivalent/u);
  assert.doesNotThrow(() => verifyNoPublicWavArtifacts([
    path.join(temporary, 'cv-show-audio', 'clip.opus'),
  ], temporary));
  assert.throws(
    () => verifyNoPublicWavArtifacts([path.join(temporary, 'private.WAV')], temporary),
    /forbidden WAV asset/,
  );
});
