import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  createPresentationAuthoringProject,
  createPresentationAuthoringProjectHashes,
  createPresentationAuthoringTimelineProjection,
  validatePresentationAuthoringProject,
} from 'symbiote-workspace';
import {
  CV_SHOW_AUDIO_RELEASE,
  CV_SHOW_AUTHORING_PROJECT_INPUT,
  CV_SHOW_MEDIA_BINDINGS,
  CV_SHOW_PRESENTATION_PROJECT,
  CV_SHOW_PRESENTATION_PROJECT_HASHES,
  CV_SHOW_PRESENTATION_TIMELINE,
  CV_SHOW_STORY,
  projectCvShowStory,
} from '../../src/static-pages/data/cvShowPresentationProject.js';
import {
  TOUR_LOCAL_AUDIO_CONFIG,
} from '../../src/static-pages/data/tourManifest.js';
import {
  CV_SHOW_WEB_AUDIO_RELEASE,
} from '../../src/static-pages/data/cvShowWebAudioRelease.js';
import { parsePortfolioArticleBlocks } from '../../src/static-pages/data/portfolioArticleMedia.js';
import { loadProjectContent } from '../../src/static-pages/data/projects.js';
import {
  createCvShowMediaBindingRegistry,
  createCvShowEntryProject,
  createCvShowEntryTuple,
  projectCvShowScheduleDuration,
  validateCvShowMasterProject,
  validateCvShowRuntimeAdmission,
} from '../../src/static-pages/js/tour-player/presentationProjectAdapter.js';
import { createCvShowRuntimeAuthority } from '../../src/static-pages/js/tour-player/cvShowRuntimeAuthority.js';
import { createCvShowAlignmentController } from '../../src/static-pages/js/tour-player/showAlignmentAdapter.js';
import {
  isCvShowQuietRestoreActive,
} from '../../src/static-pages/js/tour-player/presentationQuietRestore.js';
import {
  clearCvShowWebAudioReleaseCache,
  projectCvShowWebAudioReleaseConfig,
} from '../../src/static-pages/js/tour-player/webAudioRelease.js';
import { CV_SHOW_STRUCTURAL_MEDIA_FIXTURE } from '../fixtures/cvShowStructuralMedia.js';

const STRUCTURAL_MEDIA = CV_SHOW_STRUCTURAL_MEDIA_FIXTURE;
const STRUCTURAL_PROJECT = STRUCTURAL_MEDIA.project;

test('Megavisor and PhotoPizza are distinct scenes with matching article quotes', async () => {
  let megavisor = CV_SHOW_STORY.scenes.find(({ id }) => id === 'megavisor');
  let photopizza = CV_SHOW_STORY.scenes.find(({ id }) => id === 'photopizza');
  let opening = megavisor.directives.find(({ id }) => id === 'megavisor.01');
  let origin = megavisor.directives.find(({ id }) => id === 'megavisor.03');
  let nextOpening = photopizza.directives.find(({ id }) => id === 'photopizza.01');
  assert.equal(opening.target, 'projects/megavisor');
  assert.equal(origin.target, 'article.megavisor.capture-rnd');
  let content = await loadProjectContent('megavisor', 'ru');
  assert.ok(content.includes(origin.quote), 'selection quote belongs to the displayed article');
  assert.equal(nextOpening.target, 'projects/photopizza');
});

function base(project) {
  return { revision: project.revision, authoringProjectHash: project.hash };
}

async function createTestAuthoringSession(project) {
  const authority = createCvShowRuntimeAuthority({ seedProject: project });
  let snapshot = authority.read();
  const transport = {
    async handshake({ capability }) {
      assert.deepEqual(capability, {
        local: true,
        authorized: true,
        sessionId: 'cv-show-unit-session',
      });
      return {
        schemaVersion: 'cv-show-authoring-handshake-receipt-v1',
        status: 'authorized',
        sessionId: 'cv-show-unit-session',
      };
    },
    async load() {
      return {
        schemaVersion: 'cv-show-authoring-load-receipt-v1',
        status: 'loaded',
        snapshot,
        dirty: false,
        materialized: false,
      };
    },
    async transact({ base: currentBase, candidateSnapshotIdentity, snapshot: candidate }) {
      const currentIdentity = createCvShowAuthoringSnapshotIdentity(snapshot);
      assert.deepEqual(currentBase, {
        revision: snapshot.project.revision,
        authoringProjectHash: snapshot.project.hash,
        snapshotIdentity: currentIdentity.snapshot,
      });
      assert.equal(
        candidateSnapshotIdentity,
        createCvShowAuthoringSnapshotIdentity(candidate).snapshot,
      );
      snapshot = candidate;
      const committedIdentity = createCvShowAuthoringSnapshotIdentity(snapshot);
      return {
        schemaVersion: 'cv-show-authoring-commit-receipt-v1',
        status: 'committed',
        commitId: `cv-show-unit-${candidate.project.revision}`,
        candidateSnapshotIdentity,
        snapshotIdentity: committedIdentity.snapshot,
        snapshot,
        dirty: true,
        materialized: false,
      };
    },
  };
  const unavailable = () => {
    throw Object.assign(new Error('regeneration unavailable'), {
      code: 'CV_SHOW_REGENERATION_UNAVAILABLE',
    });
  };
  await authority.enableLocal({
    capability: Object.freeze({
      local: true,
      authorized: true,
      sessionId: 'cv-show-unit-session',
    }),
    transport,
    regeneration: { request: unavailable, inspect: unavailable },
  });
  return authority;
}

const TEST_PROVIDER_RECEIPT = Object.freeze({
  version: 'cv-show-test-provider-receipt-v1',
});

function operationObservation() {
  return Object.freeze({
    domain: 'performance',
    timeOriginMs: globalThis.performance.timeOrigin,
    monotonicTimeMs: globalThis.performance.now(),
  });
}

function requiresProviderAdmission(operation) {
  return operation.kind === 'attention'
    || operation.projectCell.cue?.interaction?.type === 'select';
}

function testProviderAdmission(operation) {
  let targetId = operation.scheduleCell.targetId;
  let budgetMs = operation.scheduleCell.gesture.endMs
    - operation.scheduleCell.gesture.startMs;
  return Object.freeze({
    version: 'show-attention-admission-v2',
    status: 'admitted',
    provider: Object.freeze({
      id: 'symbiote-ui/show-attention',
      version: 'show-attention-provider-v1',
    }),
    effect: Object.freeze({ mode: 'frame', gestureId: operation.projectCell.id }),
    target: Object.freeze({
      id: targetId,
      identity: `test-target:${targetId}`,
      layoutIdentity: `test-layout:${targetId}`,
      geometryIdentity: `test-geometry:${targetId}`,
      geometry: null,
    }),
    budget: Object.freeze({ limitMs: budgetMs, plannedDurationMs: 0 }),
    plan: Object.freeze({
      version: 'cv-show-test-plan-v1',
      identity: `test-plan:${operation.projectCell.id}`,
      normalizedPathHash: `test-path:${operation.projectCell.id}`,
      motion: null,
      evidence: null,
    }),
    reason: Object.freeze({
      code: 'within-budget',
      message: 'the test provider plan fits the authored hard budget',
      provider: null,
    }),
  });
}

function reportOperationReceipts(operation) {
  if (requiresProviderAdmission(operation)) {
    operation.reportAdmission(Object.freeze({
      providerAdmission: testProviderAdmission(operation),
    }));
  }
  let statuses = operation.kind === 'interaction'
    ? ['acted', 'settled']
    : operation.kind === 'attention' ? ['first-frame', 'settled'] : ['ready'];
  let observedAt = operationObservation();
  for (let status of statuses) {
    operation.reportReceipt(Object.freeze({
      status,
      observedAt,
      providerReceipt: TEST_PROVIDER_RECEIPT,
    }));
  }
  return undefined;
}

function immediateAdapter(operations = []) {
  const run = async (operation, kind) => {
    const typedOperation = Object.freeze({ ...operation, kind });
    operations.push(typedOperation);
    return reportOperationReceipts(typedOperation);
  };
  return {
    playAudioClip: (operation) => {
      operation.reportReceipt(Object.freeze({
        status: 'ended',
        observedAt: operationObservation(),
        providerReceipt: Object.freeze({
          clipId: operation.projectCell.id,
          assetId: operation.projectCell.audio.assetId,
          sourceContentHash: operation.sourceAsset.contentHash,
          sourceInMs: operation.projectCell.audio.sourceInMs,
          sourceOutMs: operation.projectCell.audio.sourceOutMs,
        }),
      }));
    },
    runInteraction: (operation) => run(operation, 'interaction'),
    runAttention: (operation) => run(operation, 'attention'),
    waitForState: (operation) => run(operation, 'state'),
  };
}

function structuralAlignmentManifest() {
  return structuredClone(STRUCTURAL_MEDIA.alignmentManifest);
}

function structuralAudioManifest() {
  return structuredClone(STRUCTURAL_MEDIA.audioManifest);
}

function structuralWebManifest() {
  return structuredClone(STRUCTURAL_MEDIA.webManifest);
}

function structuralSequence(entryId) {
  return STRUCTURAL_MEDIA.sequence(entryId);
}

function structuralSequenceJson(entryId) {
  return STRUCTURAL_MEDIA.sequenceJson(entryId);
}

function structuralWebHarness(manifest = structuralWebManifest()) {
  let raw = `${JSON.stringify(manifest)}\n`;
  let selector = {
    schemaVersion: 'cv-show-web-audio-selector-v1',
    releaseId: manifest.releaseId,
    sourceMasterReleaseId: manifest.source.masterReleaseId,
    voiceId: manifest.voiceId,
    locale: manifest.locale,
    revision: manifest.revision,
    manifest: {
      path: `${manifest.voiceId}/${manifest.revision}/manifest.json`,
      sha256: createHash('sha256').update(raw).digest('hex'),
      bytes: new TextEncoder().encode(raw).byteLength,
    },
  };
  return {
    appConfig: projectCvShowWebAudioReleaseConfig(selector),
    manifest,
    raw,
  };
}

function textForEntry(entryId) {
  return CV_SHOW_STORY.scenes.find(({ id }) => id === entryId)?.speech
    || CV_SHOW_STORY.branches[entryId]?.speech;
}

const EXPECTED_TURNS = Object.freeze([
  'overview',
  'digital-employee',
  'web-automation',
  'mobile-smm-platform',
  'ai-infrastructure',
  'product-ui',
  'robla',
  'symbiote-ui',
  'symbiote-engine',
  'symbiote-workspace',
  'adaptive-maximo-workbench',
  'symbiote-video-studio',
  'project-graph-mcp',
  'agent-pool-mcp',
  'agent-portal',
  'lifecycle-messaging-platform',
  'megavisor',
  'photopizza',
  'complexscan',
  'boothbot',
  'autobox',
  'f360-studio',
  'finale',
]);

const EXPECTED_DETAIL_PARENTS = Object.freeze({});

test('provider dependencies are portable immutable repository identities', async () => {
  const packageJson = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));
  const packageLock = JSON.parse(await readFile(
    new URL('../../package-lock.json', import.meta.url),
    'utf8',
  ));
  const rootDependencies = packageLock.packages[''].dependencies;
  for (const [dependency, repository] of [
    ['robla', 'robla'],
    ['symbiote-ui', 'symbiote-ui'],
    ['symbiote-workspace', 'symbiote-workspace'],
  ]) {
    const spec = packageJson.dependencies?.[dependency];
    const match = spec?.match(new RegExp(
      `^(?:git\\+https://github\\.com/rnd-pro/${repository}\\.git#|https://codeload\\.github\\.com/rnd-pro/${repository}/tar\\.gz/)([0-9a-f]{40})$`,
    ));
    assert.ok(match, `${dependency} must use one immutable HTTPS repository identity`);
    assert.equal(rootDependencies[dependency], spec);
    const resolved = packageLock.packages[`node_modules/${dependency}`]?.resolved;
    assert.ok(
      resolved === spec
        || resolved === `git+ssh://git@github.com/rnd-pro/${repository}.git#${match[1]}`,
      `${dependency} lock must preserve the same repository and commit`,
    );
  }
  assert.equal(Object.values(packageJson.dependencies).some((value) => value.startsWith('file:')), false);
});

test('Workspace cue schema rejects policy so CV optionality is stored exactly once as metadata', () => {
  const unsupported = structuredClone(CV_SHOW_AUTHORING_PROJECT_INPUT);
  const cue = unsupported.cells.find(({ kind }) => kind === 'cue');
  cue.cue.policy = 'required';
  assert.throws(
    () => createPresentationAuthoringProject(unsupported),
    (error) => {
      assert.equal(error.code, 'PRESENTATION_AUTHORING_PROJECT_INVALID');
      assert.match(error.message, /policy is not supported/u);
      return true;
    },
  );
  for (let value of Object.values(
    CV_SHOW_PRESENTATION_PROJECT.script.metadata.cvShow.directives,
  )) {
    assert.deepEqual(Object.keys(value).sort(), ['policy', 'refinements']);
  }
});

test('CV Show master is one stable 23-turn Authoring Project', async () => {
  const project = validatePresentationAuthoringProject(CV_SHOW_PRESENTATION_PROJECT);
  const timeline = createPresentationAuthoringTimelineProjection(project);
  const narrationCells = project.cells.filter(({ kind }) => kind === 'narration');
  const cueCells = project.cells.filter(({ kind }) => kind === 'cue');
  const audioClipCells = project.cells.filter(({ kind }) => kind === 'audio-clip');
  const setupCells = cueCells.filter(({ id }) => !id.endsWith(':scroll') && (
    project.cells.find((cell) => cell.id === id)?.timing.at.anchor === 'turn-start'
  ));
  const groups = cueCells.filter(({ id, timing }) => (
    !id.endsWith(':scroll') && timing.at.anchor === 'speech'
  ));

  assert.equal(project.schemaVersion, 'workspace-presentation-authoring-project-v2');
  assert.equal(project.id, 'cv-show');
  assert.deepEqual(narrationCells.map(({ turnId }) => turnId), EXPECTED_TURNS);
  assert.equal(timeline.turns.length, EXPECTED_TURNS.length);
  assert.equal(timeline.turns.filter(({ replyTo }) => !replyTo).length, EXPECTED_TURNS.length);
  assert.deepEqual(
    Object.fromEntries(timeline.turns.filter(({ replyTo }) => replyTo).map(({ id, replyTo }) => [id, replyTo])),
    EXPECTED_DETAIL_PARENTS,
  );
  assert.equal(setupCells.length, EXPECTED_TURNS.length);
  assert.ok(groups.length > 0, 'the Show contains speech-linked attention');
  assert.equal(cueCells.length, setupCells.length + (groups.length * 2));
  // Speech ranges of one recording per entry: a range ends at each anchor word speech waits for.
  const waitingScrolls = cueCells.filter((cell) => (
    cell.id.endsWith(':scroll')
    && cell.dependsOn.some(({ barrier, cellId }) => barrier === 'ended' && cellId.startsWith('cv-show:audio-clip:'))
  ));
  assert.equal(audioClipCells.length, EXPECTED_TURNS.length + waitingScrolls.length);
  assert.equal(project.assets.length, EXPECTED_TURNS.length);
  assert.deepEqual(
    new Set(audioClipCells.map(({ turnId }) => turnId)),
    new Set(EXPECTED_TURNS),
  );
  assert.deepEqual(project.layers.map(({ id }) => id), [
    'cv-show:layer:narration',
    'cv-show:layer:focus',
    'cv-show:layer:annotation',
    'cv-show:layer:interaction',
    'cv-show:layer:state',
    'cv-show:layer:audio',
  ]);
  assert.deepEqual(CV_SHOW_PRESENTATION_PROJECT_HASHES, createPresentationAuthoringProjectHashes(project));
  assert.equal(CV_SHOW_PRESENTATION_TIMELINE.hash, timeline.hash);
  const manifestSource = await readFile(
    new URL('../../src/static-pages/data/tourManifest.js', import.meta.url),
    'utf8',
  );
  const scriptsSource = await readFile(
    new URL('../../src/static-pages/data/tourScripts.js', import.meta.url),
    'utf8',
  );
  const projectSource = await readFile(
    new URL('../../src/static-pages/data/cvShowPresentationProject.js', import.meta.url),
    'utf8',
  );
  assert.doesNotMatch(manifestSource, /TOUR_ATTENTION_TIMELINES\s*=\s*freezeDeep/u);
  assert.doesNotMatch(scriptsSource, /CV_SHOW_STORY\s*=\s*freezeDeep\(\{[\s\S]*scenes,/u);
  assert.match(projectSource, /CV_SHOW_AUTHORING_PROJECT_INPUT\s*=\s*freezeDeep/u);
  assert.doesNotMatch(projectSource, /CV_SHOW_AUTHORING_STORY/u);
  assert.equal(
    scriptsSource.trim(),
    "export { CV_SHOW_STORY } from './cvShowPresentationProject.js';",
  );
});

test('the structural fixture joins all 23 Project entries without media authority', () => {
  // Compiled timing defaults settle every gesture before its spoken word (docs/showmd-format.md, section 0).
  // Gallery montages play their still frames across narration by design.
  const speechOverlappingRuntimeActions = new Map([
    ['cv-show:cue:agent-portal.06', 4_650],
    ['cv-show:cue:boothbot.04', 8_450],
    ['cv-show:cue:product-ui.04', 14_150],
  ]);
  const audioManifest = structuralAudioManifest();
  const alignmentManifest = structuralAlignmentManifest();
  const webManifest = structuralWebManifest();
  assert.equal(audioManifest.fixture.artifactAuthority, false);
  assert.equal(alignmentManifest.fixture.artifactAuthority, false);
  assert.equal(audioManifest.voiceSelection.id, 'custom-user');
  assert.equal(audioManifest.story.contractRevision, CV_SHOW_STORY.contractRevision);
  assert.equal(alignmentManifest.story.contractRevision, CV_SHOW_STORY.contractRevision);
  assert.deepEqual(audioManifest.clips.map(({ id }) => id), EXPECTED_TURNS);
  assert.deepEqual(alignmentManifest.clips.map(({ id }) => id), EXPECTED_TURNS);
  assert.deepEqual(webManifest.clips.map(({ id }) => id), EXPECTED_TURNS);
  assert.equal(Object.keys(CV_SHOW_MEDIA_BINDINGS).length, EXPECTED_TURNS.length);
  assert.equal(Object.keys(STRUCTURAL_MEDIA.mediaBindings).length, EXPECTED_TURNS.length);
  assert.deepEqual(projectCvShowStory(STRUCTURAL_PROJECT), CV_SHOW_STORY);
  const narrationHashes = new Map(createPresentationAuthoringProjectHashes(STRUCTURAL_PROJECT)
    .cellHashes
    .filter(({ cellId }) => cellId.startsWith('cv-show:narration:'))
    .map(({ cellId, hash }) => [cellId.replace('cv-show:narration:', ''), hash]));
  const tupleCoverage = [];
  const anchorDispositions = {};

  for (let [index, clip] of alignmentManifest.clips.entries()) {
    const audioClip = audioManifest.clips[index];
    const webClip = webManifest.clips[index];
    const rawSequence = structuralSequenceJson(clip.id);
    const sequence = JSON.parse(rawSequence);
    const media = STRUCTURAL_MEDIA.mediaBindings[clip.id];
    assert.equal(createHash('sha256').update(rawSequence).digest('hex'), clip.alignedSequenceSha256);
    assert.equal(audioClip.id, clip.id);
    assert.equal(webClip.id, clip.id);
    assert.equal(webClip.masterWavSha256, audioClip.sha256);
    assert.notEqual(webClip.deliverySha256, webClip.masterWavSha256);
    assert.equal(audioClip.speech, textForEntry(clip.id));
    assert.deepEqual(media, {
      durationMilliseconds: clip.mediaDurationMs,
      sourceAlignedSequenceHash: clip.alignedSequenceHash,
      sourceAlignmentFileHash: `sha256:${clip.alignedSequenceSha256}`,
      sourceNarrationCellHash: CV_SHOW_MEDIA_BINDINGS[clip.id].sourceNarrationCellHash,
      sourceTimelineHash: clip.timelineHash,
      wavHash: `sha256:${audioClip.sha256}`,
    });
    assert.equal(
      media.sourceNarrationCellHash,
      narrationHashes.get(clip.id),
      `${clip.id}: structural media joins the exact current narration cell`,
    );
    assert.equal(validateCvShowRuntimeAdmission(STRUCTURAL_PROJECT, clip.id, {
      audioClip: webClip,
      alignmentClip: webClip,
      sourceSequence: sequence,
    }).entryId, clip.id);
    const tuple = createCvShowEntryTuple(
      STRUCTURAL_PROJECT,
      clip.id,
      sequence,
      { adapter: immediateAdapter() },
    );
    const sourceEntry = CV_SHOW_STORY.scenes.find(({ id }) => id === clip.id)
      || CV_SHOW_STORY.branches[clip.id];
    assert.equal(
      sourceEntry.subtitle,
      CV_SHOW_PRESENTATION_PROJECT.script.metadata.cvShow.entries[clip.id].subtitle,
    );
    const projected = projectCvShowStory(tuple.project);
    const projectedEntry = projected.scenes[0] || Object.values(projected.branches)[0];
    const speechGroups = sourceEntry.directives.filter(({ timing }) => timing.phase === 'speech');
    const entryAudioClipCount = tuple.project.cells.filter(
      ({ kind }) => kind === 'audio-clip',
    ).length;
    assert.equal(tuple.project.cells.filter(({ kind }) => kind === 'narration').length, 1);
    assert.ok(entryAudioClipCount > 0, `${clip.id}: projected audio clips`);
    assert.equal(
      tuple.project.cells.length,
      2 + (speechGroups.length * 2) + entryAudioClipCount,
    );
    assert.equal(tuple.timeline.turns[0].id, clip.id);
    assert.equal(tuple.timeline.turns[0].replyTo, undefined);
    assert.equal(tuple.alignedSequence.media.hash, `sha256:${clip.sourceAudioSha256}`);
    assert.equal(tuple.alignedSequence.media.durationMs, clip.mediaDurationMs);
    for (let event of tuple.alignedSequence.events) {
      anchorDispositions[event.resolution] = (anchorDispositions[event.resolution] || 0) + 1;
    }
    assert.deepEqual(projectedEntry, sourceEntry);
    assert.deepEqual(tuple.includedSpeechDirectiveIds, speechGroups.map(({ id }) => id));
    const effectCells = tuple.schedule.cells.filter(({ kind }) => kind !== 'narration');
    assert.equal(
      effectCells.length,
      1 + (speechGroups.length * 2) + entryAudioClipCount,
    );
    const visualCells = effectCells.filter(({ gesture }) => gesture !== null);
    const effectCellById = new Map(effectCells.map((cell) => [cell.cellId, cell]));
    const hasAudioAncestor = (cell, seen = new Set()) => cell.dependsOn.some((dependency) => {
      if (seen.has(dependency.cellId)) return false;
      const owner = effectCellById.get(dependency.cellId);
      if (!owner) return false;
      if (owner.kind === 'audio-clip' && dependency.barrier === 'ended') return true;
      const nextSeen = new Set(seen).add(dependency.cellId);
      return hasAudioAncestor(owner, nextSeen);
    });
    for (let [index, cell] of visualCells.entries()) {
      const audioGate = cell.dependsOn
        .map((dependency) => ({
          dependency,
          owner: tuple.schedule.cells.find(({ cellId }) => cellId === dependency.cellId),
        }))
        .find(({ dependency, owner }) => (
          dependency.barrier === 'ended' && owner?.kind === 'audio-clip'
        ));
      if (cell.gesture.endMs <= cell.anchorMs) {
        assert.ok(cell.gesture.endMs <= cell.anchorMs, `${clip.id}/${cell.cellId}: margin`);
      } else if (hasAudioAncestor(cell)) {
        if (audioGate) {
          assert.ok(
            cell.startMs >= audioGate.owner.audio.endMs,
            `${clip.id}/${cell.cellId}: visual effect starts only after its audio gate`,
          );
        }
      } else if (cell.plannedDependencyReadyMs >= cell.anchorMs) {
        assert.ok(cell.dependsOn.length > 0, `${clip.id}/${cell.cellId}: graph-delayed effect`);
        assert.equal(
          cell.startMs,
          cell.plannedDependencyReadyMs,
          `${clip.id}/${cell.cellId}: Project graph owns the delayed start`,
        );
      } else {
        assert.equal(
          speechOverlappingRuntimeActions.has(cell.cellId),
          true,
          `${clip.id}/${cell.cellId}: explicitly admitted speech overlap`,
        );
        assert.equal(
          cell.gesture.endMs - cell.anchorMs,
          speechOverlappingRuntimeActions.get(cell.cellId),
          `${clip.id}/${cell.cellId}: overlap`,
        );
      }
      if (index > 0) {
        assert.ok(visualCells[index - 1].startMs < cell.startMs, `${clip.id}/${cell.cellId}: monotonic`);
      }
    }
    for (const cell of effectCells) {
      for (let dependency of cell.dependsOn) {
        const owner = tuple.schedule.cells.find(({ cellId }) => cellId === dependency.cellId);
        assert.ok(owner, `${clip.id}/${cell.cellId}: dependency owner`);
        assert.ok(
          owner.plannedBarriers[dependency.barrier] <= cell.startMs,
          `${clip.id}/${cell.cellId}: dependency margin`,
        );
      }
    }
    tupleCoverage.push(Object.freeze({
      id: clip.id,
      parent: sourceEntry.sceneId || null,
      projectHash: tuple.project.hash,
      timelineHash: tuple.timeline.hash,
      alignedSequenceHash: tuple.alignedSequence.hash,
      scheduleHash: tuple.schedule.hash,
      speechGroupCount: speechGroups.length,
    }));
  }

  assert.equal(tupleCoverage.length, EXPECTED_TURNS.length);
  assert.equal(new Set(tupleCoverage.map(({ projectHash }) => projectHash)).size, EXPECTED_TURNS.length);
  assert.equal(
    tupleCoverage.reduce((total, item) => total + item.speechGroupCount, 0),
    STRUCTURAL_PROJECT.cells.filter((cell) => (
      cell.kind === 'cue' && cell.timing.at.anchor === 'speech' && !cell.id.endsWith(':scroll')
    )).length,
  );
  assert.deepEqual(anchorDispositions, {
    exact: STRUCTURAL_PROJECT.cells.filter(({ kind }) => kind === 'cue').length,
  });
});

test('a filtered presentation directive keeps the narration transport in the entry slice', () => {
  const release = structuralWebManifest();
  const clip = release.clips.find(({ id }) => id === 'finale');
  const sequence = structuralSequence(clip.id);
  const full = createCvShowEntryTuple(
    STRUCTURAL_PROJECT,
    clip.id,
    sequence,
    { adapter: immediateAdapter() },
  );
  const fullClip = full.playbackPlan.clips[0];
  assert.ok(fullClip, 'the finale owns a narration transport');
  const speechDirectiveId = full.includedSpeechDirectiveIds[0];
  // A deferred directive (the closed map panel) filters one directive out of
  // the entry, exactly as the runtime filter does in the browser.
  const filtered = createCvShowEntryTuple(
    STRUCTURAL_PROJECT,
    clip.id,
    sequence,
    { adapter: immediateAdapter(), speechDirectiveIds: [speechDirectiveId] },
  );
  assert.equal(
    filtered.playbackPlan.clips.length,
    1,
    'the filtered entry still owns its narration transport',
  );
  const checkpointMs = fullClip.span.startMs + 1_000;
  const checkpointed = createCvShowEntryTuple(
    STRUCTURAL_PROJECT,
    clip.id,
    sequence,
    {
      adapter: immediateAdapter(),
      speechDirectiveIds: [speechDirectiveId],
      checkpointMs,
    },
  );
  assert.equal(
    checkpointed.playbackCheckpoint.phase,
    'clip',
    'a paused checkpoint maps into the narration clip',
  );
  assert.equal(checkpointed.playbackCheckpoint.projectTimeMs, checkpointMs);
  assert.ok(
    checkpointed.playbackCheckpoint.sourceTimeMs > 0,
    'the checkpoint restores a position inside the delivered clip',
  );
  assert.equal(
    checkpointed.playbackPlan.clips.length,
    1,
    'the checkpointed entry keeps the transport that has to play the rest',
  );
});

test('runtime admission joins Project master ancestry without treating delivery bytes as WAV', () => {
  const release = structuralWebManifest();
  const audioClip = release.clips[0];
  const alignmentClip = release.clips[0];
  const sourceSequence = structuralSequence(alignmentClip.id);
  const adapter = immediateAdapter();
  const changeHex = (value) => `${value[0] === '0' ? '1' : '0'}${value.slice(1)}`;
  const create = ({ audio = audioClip, alignment = alignmentClip, sequence = sourceSequence } = {}) => (
    createCvShowEntryTuple(STRUCTURAL_PROJECT, audioClip.id, sequence, {
      adapter,
      mediaAdmission: { audioClip: audio, alignmentClip: alignment },
    })
  );
  assert.doesNotThrow(() => create());
  assert.throws(
    () => createCvShowEntryTuple(STRUCTURAL_PROJECT, audioClip.id, sourceSequence, {
      adapter,
      mediaAncestry: {
        schemaVersion: 'workspace-presentation-media-ancestry-v1',
        audio: { hash: null, status: 'missing' },
        alignment: { hash: null, status: 'missing' },
        render: { hash: null, status: 'missing' },
        playable: false,
      },
    }),
    (error) => error.code === 'CV_SHOW_MEDIA_ANCESTRY_STALE'
      && error.details.executionCreated === false,
  );
  let changedDeliveryHash = changeHex(audioClip.deliverySha256);
  assert.doesNotThrow(() => create({
    audio: { ...audioClip, deliverySha256: changedDeliveryHash },
  }), 'delivery identity is authenticated by the release, not compared with Project wavHash');

  const mutations = [
    ['audioMasterWavSha256', {
      audio: { ...audioClip, masterWavSha256: changeHex(audioClip.masterWavSha256) },
    }],
    ['audioMasterDurationMs', {
      audio: { ...audioClip, masterDurationMs: audioClip.masterDurationMs + 1 },
    }],
    ['alignmentMasterWavSha256', {
      alignment: {
        ...alignmentClip,
        masterWavSha256: changeHex(alignmentClip.masterWavSha256),
      },
    }],
    ['alignedSequenceHash', {
      alignment: { ...alignmentClip, alignedSequenceHash: `${alignmentClip.alignedSequenceHash}x` },
    }],
    ['alignedSequenceSha256', {
      alignment: {
        ...alignmentClip,
        alignedSequenceSha256: changeHex(alignmentClip.alignedSequenceSha256),
      },
    }],
    ['timelineHash', { alignment: { ...alignmentClip, timelineHash: `${alignmentClip.timelineHash}x` } }],
    ['alignmentMasterDurationMs', {
      alignment: { ...alignmentClip, masterDurationMs: alignmentClip.masterDurationMs + 1 },
    }],
    ['loaded-sequence', {
      sequence: { ...sourceSequence, media: { ...sourceSequence.media, durationMs: sourceSequence.media.durationMs + 1 } },
    }],
    ['loaded-sequence', { sequence: { ...sourceSequence, hash: `${sourceSequence.hash}x` } }],
  ];
  for (let [reason, mutation] of mutations) {
    assert.throws(
      () => create(mutation),
      (error) => {
        assert.equal(error.code, 'CV_SHOW_RUNTIME_MEDIA_ADMISSION_REJECTED');
        assert.equal(error.details.reason, reason);
        assert.equal(error.details.executionCreated, false);
        return true;
      },
      reason,
    );
  }
});

test('tuple admission rejects malformed Project bindings and incomplete supplied CV ancestry', () => {
  const alignmentManifest = structuralAlignmentManifest();
  const clip = alignmentManifest.clips.find(({ id }) => id === 'overview');
  const sequence = structuralSequence(clip.id);
  const malformedInput = structuredClone(STRUCTURAL_PROJECT);
  delete malformedInput.hash;
  delete malformedInput.script.metadata.cvShow.entries.overview.media.durationMilliseconds;
  const malformedProject = createPresentationAuthoringProject(malformedInput);
  let executionCount = 0;
  const adapter = {
    runInteraction: async () => { executionCount += 1; return undefined; },
    runAttention: async () => { executionCount += 1; return undefined; },
    waitForState: async () => { executionCount += 1; return undefined; },
  };
  assert.throws(
    () => createCvShowEntryTuple(malformedProject, 'overview', sequence, { adapter }),
    (error) => error.code === 'CV_SHOW_MEDIA_ANCESTRY_STALE'
      && error.details.executionCreated === false,
  );

  const incompleteRegistry = structuredClone(
    createCvShowMediaBindingRegistry(STRUCTURAL_PROJECT),
  );
  delete incompleteRegistry.entries.overview.audio;
  assert.throws(
    () => createCvShowEntryTuple(STRUCTURAL_PROJECT, 'overview', sequence, {
      adapter,
      mediaAncestry: incompleteRegistry,
    }),
    (error) => error.code === 'CV_SHOW_MEDIA_ANCESTRY_STALE'
      && error.details.executionCreated === false,
  );
  assert.equal(executionCount, 0);
});

test('aligned sequence admission rejects semantically equal JSON with different raw bytes', async () => {
  let { appConfig, manifest, raw: releaseRaw } = structuralWebHarness();
  clearCvShowWebAudioReleaseCache();
  const clip = manifest.clips[0];
  const raw = structuralSequenceJson(clip.id);
  const alternateBytes = JSON.stringify(JSON.parse(raw));
  assert.notEqual(alternateBytes, raw);
  const fetchImpl = async (url) => {
    if (String(url).endsWith(clip.alignedSequenceFile)) {
      return new Response(alternateBytes, { headers: { 'content-type': 'application/json' } });
    }
    return new Response(releaseRaw, {
      headers: { 'content-type': 'application/json' },
    });
  };
  const controller = createCvShowAlignmentController({
    url: 'https://portfolio.example/cv/?showAudio=local',
    baseUrl: 'https://portfolio.example/cv/',
    appConfig,
    fetchImpl,
  });
  await controller.prepare(CV_SHOW_STORY);
  let operationCount = 0;
  await assert.rejects(
    controller.createEntryRuntime({
      entry: CV_SHOW_STORY.scenes[0],
      media: new EventTarget(),
      audioClip: manifest.clips[0],
      runPresentationOperation: async () => { operationCount += 1; },
    }),
    (error) => error.code === 'CV_SHOW_AUDIO_ALIGNMENT_INVALID'
      && /raw aligned sequence hash/u.test(error.message),
  );
  assert.equal(operationCount, 0);
});

test('aligned sequence admission rejects text-only responses before JSON parsing', async () => {
  let { appConfig, manifest, raw: releaseRaw } = structuralWebHarness();
  clearCvShowWebAudioReleaseCache();
  const clip = manifest.clips[0];
  const raw = structuralSequenceJson(clip.id);
  const fetchImpl = async (url) => {
    if (String(url).endsWith(clip.alignedSequenceFile)) {
      return {
        ok: true,
        status: 200,
        text: async () => raw,
      };
    }
    return new Response(releaseRaw, {
      headers: { 'content-type': 'application/json' },
    });
  };
  const controller = createCvShowAlignmentController({
    url: 'https://portfolio.example/cv/?showAudio=local',
    baseUrl: 'https://portfolio.example/cv/',
    appConfig,
    fetchImpl,
  });
  await controller.prepare(CV_SHOW_STORY);
  let operationCount = 0;
  await assert.rejects(
    controller.createEntryRuntime({
      entry: CV_SHOW_STORY.scenes[0],
      media: new EventTarget(),
      audioClip: manifest.clips[0],
      runPresentationOperation: async () => { operationCount += 1; },
    }),
    (error) => error.code === 'CV_SHOW_AUDIO_ALIGNMENT_INVALID'
      && /raw aligned sequence bytes/u.test(error.message),
  );
  assert.equal(operationCount, 0);
});

test('alignment verifies master hash, duration, internal hash, and timeline independently', async () => {
  let flipHex = (value) => `${value[0] === '0' ? '1' : '0'}${value.slice(1)}`;
  let flipIntegrity = (value) => {
    let index = value.indexOf('sha256-') + 'sha256-'.length;
    return `${value.slice(0, index)}${value[index] === 'A' ? 'B' : 'A'}${value.slice(index + 1)}`;
  };
  let cases = [
    ['master hash', (clip) => { clip.masterWavSha256 = flipHex(clip.masterWavSha256); }],
    ['master duration', (clip) => { clip.masterDurationMs += 1; }],
    ['internal hash', (clip) => {
      clip.alignedSequenceHash = flipIntegrity(clip.alignedSequenceHash);
    }],
    ['timeline', (clip) => { clip.timelineHash = flipIntegrity(clip.timelineHash); }],
  ];
  for (let [name, mutate] of cases) {
    let candidate = structuralWebManifest();
    mutate(candidate.clips[0]);
    let { appConfig, manifest, raw: releaseRaw } = structuralWebHarness(candidate);
    clearCvShowWebAudioReleaseCache();
    let clip = manifest.clips[0];
    let fetchImpl = async (url) => new Response(
      String(url).endsWith(clip.alignedSequenceFile)
        ? structuralSequenceJson(clip.id)
        : releaseRaw,
      { headers: { 'content-type': 'application/json' } },
    );
    let controller = createCvShowAlignmentController({
      url: 'https://portfolio.example/cv/?showAudio=local',
      baseUrl: 'https://portfolio.example/cv/',
      appConfig,
      fetchImpl,
    });
    assert.equal((await controller.prepare(CV_SHOW_STORY)).available, true, name);
    let operationCount = 0;
    await assert.rejects(controller.createEntryRuntime({
      entry: CV_SHOW_STORY.scenes[0],
      media: new EventTarget(),
      audioClip: clip,
      runPresentationOperation: async () => { operationCount += 1; },
    }), (error) => error.code === 'CV_SHOW_AUDIO_ALIGNMENT_INVALID'
      && /provenance overview/u.test(error.message), name);
    assert.equal(operationCount, 0, name);
    controller.cancel();
  }
});

test('overview introduces experience with the authored marker gesture', () => {
  const overview = CV_SHOW_STORY.scenes.find(({ id }) => id === 'overview');
  const experienceAttention = overview.directives
    .filter(({ type, target }) => type === 'marker' && String(target || '').startsWith('profile.experience'))
    .map(({ id, type, target, timing }) => ({
      id,
      type,
      target,
      quote: timing.quote,
    }));

  assert.deepEqual(experienceAttention, [{
    id: 'overview.02',
    type: 'marker',
    target: 'profile.experience.15-plus',
    quote: 'опыт объединяет full-stack разработку',
  }]);
});

test('Short media choreography frames video and 360 blocks while preserving the gallery montage recipes at one-second holds', () => {
  const directives = CV_SHOW_STORY.scenes.flatMap(({ directives: sceneDirectives }) => (
    sceneDirectives
  ));
  const youtube = directives.filter(({ target }) => /\/youtube\//u.test(String(target || '')));
  assert.equal(youtube.length, 11);
  for (const directive of youtube) {
    assert.equal(directive.type, 'frame', directive.id);
    assert.equal(directive.mode, undefined, directive.id);
    assert.equal(directive.action, undefined, directive.id);
    assert.equal(directive.segments, undefined, directive.id);
    assert.equal(directive.segmentDurationMs, undefined, directive.id);
  }

  const gallery = directives.find(({ id }) => id === 'boothbot.04');
  const galleryCell = CV_SHOW_PRESENTATION_PROJECT.cells.find(
    ({ id }) => id === 'cv-show:cue:boothbot.04',
  );
  assert.equal(
    galleryCell.cue.interaction.type,
    'click',
    'media choreography must not inherit select-only attention admission',
  );
  assert.deepEqual({
    type: gallery.type,
    mode: gallery.mode,
    frames: gallery.frames,
    frameHoldMs: gallery.frameHoldMs,
    finalFrame: gallery.finalFrame,
  }, {
    type: 'media',
    mode: 'short-muted-montage',
    frames: [1, 2, 3, 4, 5],
    frameHoldMs: 1_000,
    finalFrame: 5,
  });
  const montageWallMs = gallery.frames.length * gallery.frameHoldMs;
  assert.equal(montageWallMs, 5_000);
  assert.ok(
    galleryCell.timing.gestureDurationMs > montageWallMs,
    'gesture budget covers the authored holds with travel/settle margin',
  );
  assert.equal(galleryCell.timing.gestureDurationMs, 9_500);
  assert.equal(
    directives.some(({ type, target }) => (
      type === 'marker' && target === 'media/boothbot/ims/gallery'
    )),
    false,
  );

  const portalGallery = directives.find(({ id }) => id === 'agent-portal.06');
  const portalGalleryCell = CV_SHOW_PRESENTATION_PROJECT.cells.find(
    ({ id }) => id === 'cv-show:cue:agent-portal.06',
  );
  assert.equal(portalGalleryCell.cue.interaction.type, 'click');
  assert.deepEqual({
    type: portalGallery.type,
    mode: portalGallery.mode,
    frames: portalGallery.frames,
    frameHoldMs: portalGallery.frameHoldMs,
    finalFrame: portalGallery.finalFrame,
  }, {
    type: 'media',
    mode: 'short-muted-montage',
    frames: [1, 2, 3],
    frameHoldMs: 1_000,
    finalFrame: 3,
  });
  assert.equal(portalGalleryCell.timing.gestureDurationMs, 5_700);

  const spinner = directives.find(({ id }) => id === 'photopizza.05');
  assert.deepEqual({
    type: spinner.type,
    mode: spinner.mode,
    keepPlayingDuringQuote: spinner.keepPlayingDuringQuote,
  }, {
    type: 'frame',
    mode: undefined,
    keepPlayingDuringQuote: undefined,
  });
});

test('canonical Project and hidden Show projection share the exact marker payload', () => {
  const projected = new Map([
    ...CV_SHOW_STORY.scenes,
    ...Object.values(CV_SHOW_STORY.branches),
  ].flatMap(({ directives }) => directives.map((directive) => [
    `cv-show:cue:${directive.id}`,
    directive,
  ])));
  const markerKeys = ['intent', 'shape', 'label', 'series', 'quote', 'occurrence'];

  for (const cell of CV_SHOW_PRESENTATION_PROJECT.cells.filter(
    ({ kind, cue }) => kind === 'cue' && cue.kind === 'annotation',
  )) {
    const annotation = cell.cue.annotation;
    const directive = projected.get(cell.id);
    const expected = {
      intent: annotation.intent,
      shape: annotation.marker,
      label: annotation.label,
      series: annotation.series,
      quote: annotation.quote,
      occurrence: annotation.occurrence,
    };
    assert.deepEqual(
      Object.fromEntries(markerKeys.map((key) => [key, directive?.[key]])),
      expected,
      cell.id,
    );
    assert.equal(
      annotation.intent,
      annotation.marker === 'arrow' ? 'pointer' : 'emphasize',
      cell.id,
    );
    const refinements = CV_SHOW_PRESENTATION_PROJECT.script.metadata.cvShow
      .directives[cell.id].refinements;
    assert.deepEqual(
      Object.keys(refinements).filter((key) => (
        ['shape', 'text', 'label', 'series', 'quote', 'occurrence'].includes(key)
      )),
      [],
      cell.id,
    );
  }
});

test('Short Symbiote UI and Agent Portal expose the required semantic accents', () => {
  const byId = new Map(CV_SHOW_STORY.scenes.flatMap(({ directives }) => (
    directives.map((directive) => [directive.id, directive])
  )));
  // The compiler quotes up to four words from the anchor word; the accent is placed on the phrase start.
  const accent = (id, { type, target, shape, phrase }) => {
    const directive = byId.get(id);
    assert.deepEqual(
      { type: directive?.type, target: directive?.target, shape: directive?.shape },
      { type, target, shape },
      id,
    );
    const quote = directive?.timing?.quote || '';
    assert.ok(phrase.startsWith(quote) || quote.startsWith(phrase), `${id}: speech quote "${quote}"`);
  };

  accent('symbiote-ui.04', {
    type: 'marker',
    target: 'article.symbiote-ui.provider-catalog',
    shape: 'oval',
    phrase: 'назначение, состояние и доступные',
  });
  accent('symbiote-ui.06', {
    type: 'frame',
    target: 'article.symbiote-ui.workspace-link',
    shape: undefined,
    phrase: 'Сама эта страница построена',
  });
  accent('agent-portal.05', {
    type: 'native-selection',
    target: 'article.agent-portal.human-decision',
    shape: undefined,
    phrase: 'передача человеку при спорном',
  });
  accent('agent-portal.06', {
    type: 'media',
    target: 'media/agent-portal/ims/gallery',
    shape: undefined,
    phrase: 'галерее интерфейса видны реальные',
  });
});

test('expiring one speech visual cue does not cascade-block later visual cues in the same scene', async () => {
  let clip = structuralAlignmentManifest().clips.find(({ id }) => id === 'symbiote-workspace');
  let sequence = structuralSequence(clip.id);
  let executed = [];
  let receipts = [];
  let tuple = createCvShowEntryTuple(STRUCTURAL_PROJECT, clip.id, sequence, {
    adapter: {
      playAudioClip: async () => undefined,
      runInteraction: async (operation) => {
        executed.push(operation.projectCell.id);
        let at = { domain: 'performance', timeOriginMs: performance.timeOrigin, monotonicTimeMs: performance.now() };
        if (operation.projectCell.cue?.interaction?.type === 'select') {
          operation.reportAdmission({
            providerAdmission: {
              version: 'show-attention-admission-v2',
              status: 'admitted',
              provider: { id: 'symbiote-ui/show-attention', version: 'show-attention-provider-v1' },
              effect: { mode: 'native-selection', gestureId: operation.projectCell.id },
              target: {
                id: operation.projectCell.cue.targetId,
                identity: operation.projectCell.cue.targetId,
                layoutIdentity: 'layout:1',
                geometryIdentity: 'geometry:1',
                geometry: null,
              },
              budget: { limitMs: operation.projectCell.timing.gestureDurationMs, plannedDurationMs: 250 },
              plan: { version: 'p1', identity: 'plan:1', normalizedPathHash: 'h1', motion: null, evidence: null },
              reason: { code: 'within-budget', message: 'ok', provider: null },
            },
          });
        }
        operation.reportReceipt({ status: 'acted', observedAt: at, providerReceipt: {} });
        operation.reportReceipt({ status: 'settled', observedAt: at, providerReceipt: {} });
      },
      runAttention: async (operation) => {
        executed.push(operation.projectCell.id);
        let at = { domain: 'performance', timeOriginMs: performance.timeOrigin, monotonicTimeMs: performance.now() };
        operation.reportAdmission({
          providerAdmission: {
            version: 'show-attention-admission-v2',
            status: 'admitted',
            provider: { id: 'symbiote-ui/show-attention', version: 'show-attention-provider-v1' },
            effect: { mode: operation.projectCell.cue?.kind === 'annotation' ? 'marker' : 'frame', gestureId: operation.projectCell.id },
            target: {
              id: operation.projectCell.cue.targetId,
              identity: operation.projectCell.cue.targetId,
              layoutIdentity: 'layout:1',
              geometryIdentity: 'geometry:1',
              geometry: null,
            },
            budget: { limitMs: operation.projectCell.timing.gestureDurationMs, plannedDurationMs: 250 },
            plan: { version: 'p1', identity: 'plan:1', normalizedPathHash: 'h1', motion: null, evidence: null },
            reason: { code: 'within-budget', message: 'ok', provider: null },
          },
        });
        operation.reportReceipt({ status: 'first-frame', observedAt: at, providerReceipt: {} });
        operation.reportReceipt({ status: 'settled', observedAt: at, providerReceipt: {} });
      },
      waitForState: async () => undefined,
    },
    onReceipt: (receipt) => receipts.push(receipt),
  });

  // Settle scene setup, then jump straight past cue 04 expiry without running 04.
  tuple.execution.sample({ mediaTimeMs: 0, reason: 'setup' });
  await tuple.execution.whenIdle();
  let cue04 = tuple.schedule.cells.find(({ cellId }) => cellId === 'cv-show:cue:symbiote-workspace.04');
  let cue05Scroll = tuple.schedule.cells.find(({ cellId }) => cellId === 'cv-show:cue:symbiote-workspace.05:scroll');
  let cue05 = tuple.schedule.cells.find(({ cellId }) => cellId === 'cv-show:cue:symbiote-workspace.05');
  tuple.execution.sample({ mediaTimeMs: cue04.gesture.endMs + 100, reason: 'skip-04' });
  await tuple.execution.whenIdle();
  tuple.execution.sample({ mediaTimeMs: cue05Scroll.startMs, reason: 'scroll-05' });
  await tuple.execution.whenIdle();
  tuple.execution.sample({ mediaTimeMs: cue05.startMs, reason: 'focus-05' });
  await tuple.execution.whenIdle();

  assert.equal(
    receipts.some(({ cellId, status }) => cellId === 'cv-show:cue:symbiote-workspace.04' && status === 'skipped'),
    true,
    'cue 04 expires when missed',
  );
  assert.ok(executed.includes('cv-show:cue:symbiote-workspace.05:scroll'), 'guide scroll still executes');
  assert.ok(executed.includes('cv-show:cue:symbiote-workspace.05'), 'guide highlight still executes');
});

test('Show runtime policy keeps video blocks static in short and detail modes', () => {
  assert.deepEqual(CV_SHOW_STORY.runtimePolicy.audio, {
    detailVideo: 'static-frame-with-tour-speech',
    exclusive: true,
    shortVideo: 'static-frame-with-tour-speech',
  });

  const mediaDirectives = CV_SHOW_STORY.scenes.flatMap(({ directives }) => (
    directives.filter(({ target }) => String(target || '').startsWith('media/'))
  ));
  const passiveVideoDirectives = mediaDirectives.filter(({ target }) => (
    target.includes('/youtube/') || target.endsWith('/ims/spinner')
  ));
  assert.equal(passiveVideoDirectives.length, 14);
  assert.deepEqual(
    [...new Set(passiveVideoDirectives.map(({ type }) => type))],
    ['frame'],
    'YouTube and 360 media must only be framed; the tour must not play or seek them',
  );
  assert.deepEqual(
    mediaDirectives.filter(({ type }) => type === 'media').map(({ target, frames }) => ({
      target,
      frames,
    })),
    [
      {
        target: 'media/product-ui/ims/gallery',
        frames: [1, 2, 3, 4, 5, 6, 7, 8],
      },
      {
        target: 'media/agent-portal/ims/gallery',
        frames: [1, 2, 3],
      },
      {
        target: 'media/boothbot/ims/gallery',
        frames: [1, 2, 3, 4, 5],
      },
    ],
    'still gallery montages are the only active media sequences',
  );
});

test('slice identity binds ordered source cells without master or media state', () => {
  const entryId = 'overview';
  const allSpeechDirectiveIds = [
    'overview.02',
    'overview.03',
  ];
  const variants = [
    null,
    allSpeechDirectiveIds.slice(1),
    allSpeechDirectiveIds.slice(2),
  ].map((speechDirectiveIds) => {
    const options = speechDirectiveIds === null ? {} : { speechDirectiveIds };
    return [
      createCvShowEntryProject(CV_SHOW_PRESENTATION_PROJECT, entryId, options),
      createCvShowEntryProject(CV_SHOW_PRESENTATION_PROJECT, entryId, options),
    ];
  });
  for (let [slice, repeated] of variants) {
    const ancestry = slice.script.metadata.cvShow.slice;
    assert.equal(repeated.id, slice.id);
    assert.equal(repeated.hash, slice.hash);
    assert.match(slice.id, /^cv-show\/slice\/overview\/[0-9a-f]{64}$/u);
    assert.equal(slice.revision, 0);
    assert.equal(ancestry.schemaVersion, 'cv-show-entry-slice-v1');
    assert.equal(Object.hasOwn(ancestry, 'masterProjectHash'), false);
    assert.equal(Object.hasOwn(ancestry, 'masterRevision'), false);
    assert.equal(Object.hasOwn(ancestry, 'media'), false);
    assert.equal(
      Object.hasOwn(slice.script.metadata.cvShow.entries[entryId], 'media'),
      false,
    );
    const sliceCellIds = new Set(slice.cells.map(({ id }) => id));
    assert.deepEqual(
      ancestry.sourceCellIds,
      CV_SHOW_PRESENTATION_PROJECT.cells
        .filter(({ id }) => sliceCellIds.has(id))
        .map(({ id }) => id),
    );
    assert.match(ancestry.entryProjectionHash, /^cv-show-entry-projection-v1:sha256-/u);
    assert.match(ancestry.narrationInputHash, /^cv-show-narration-input-v1:sha256-/u);
    assert.match(ancestry.anchorContractHash, /^cv-show-anchor-contract-v1:sha256-/u);
    assert.match(ancestry.attentionContractHash, /^cv-show-attention-contract-v1:sha256-/u);
  }
  assert.equal(new Set(variants.map(([slice]) => slice.id)).size, variants.length);
  assert.equal(new Set(variants.map(([slice]) => slice.hash)).size, variants.length);
});

test('entry slices keep narration continuous while speech-timed visuals use an independent layer', () => {
  const entryId = 'symbiote-ui';
  const slice = createCvShowEntryProject(CV_SHOW_PRESENTATION_PROJECT, entryId);
  const sourceAsset = CV_SHOW_PRESENTATION_PROJECT.assets.find(
    ({ id }) => id === `cv-show:audio:${entryId}`,
  );
  const audioClips = slice.cells.filter(({ kind }) => kind === 'audio-clip');
  const speechVisuals = slice.cells.filter((cell) => (
    cell.kind === 'cue' && cell.timing.at.anchor === 'speech'
  ));

  assert.equal(audioClips.length, 1, 'a visual accent must not split the narration');
  assert.deepEqual(audioClips[0].audio, {
    assetId: sourceAsset.id,
    sourceInMs: 0,
    sourceOutMs: sourceAsset.durationMs,
  });
  assert.ok(
    speechVisuals.every((cell) => cell.dependsOn.every(({ cellId }) => (
      !cellId.startsWith(`cv-show:audio-clip:${entryId}:`)
    ))),
    'speech-timed visuals must not wait for an audio boundary',
  );
  const setup = slice.cells.find((cell) => (
    cell.kind === 'cue' && cell.timing.at.anchor === 'turn-start'
  ));
  assert.deepEqual(audioClips[0].dependsOn, [
    { cellId: setup.id, barrier: 'settled' },
  ], 'continuous narration waits only for the pre-speech scene setup');
});

test('every exported master consumer rejects reordered canonical narration before admission', () => {
  const release = structuralWebManifest();
  const entryId = 'overview';
  const audioClip = release.clips.find(({ id }) => id === entryId);
  const alignmentClip = release.clips.find(({ id }) => id === entryId);
  const sequence = structuralSequence(alignmentClip.id);
  const reorderedInput = structuredClone(STRUCTURAL_PROJECT);
  delete reorderedInput.hash;
  const narrationIndexes = reorderedInput.cells
    .map((cell, index) => cell.kind === 'narration' ? index : -1)
    .filter((index) => index >= 0);
  [reorderedInput.cells[narrationIndexes[0]], reorderedInput.cells[narrationIndexes[1]]] = [
    reorderedInput.cells[narrationIndexes[1]],
    reorderedInput.cells[narrationIndexes[0]],
  ];
  const reorderedProject = createPresentationAuthoringProject(reorderedInput);
  assert.notEqual(reorderedProject.hash, STRUCTURAL_PROJECT.hash);
  let operationCount = 0;
  const adapter = {
    runInteraction: async () => { operationCount += 1; return undefined; },
    runAttention: async () => { operationCount += 1; return undefined; },
    waitForState: async () => { operationCount += 1; return undefined; },
  };
  const calls = [
    () => createCvShowMediaBindingRegistry(reorderedProject),
    () => createCvShowEntryProject(reorderedProject, entryId),
    () => validateCvShowRuntimeAdmission(reorderedProject, entryId, {
      audioClip,
      alignmentClip,
      sourceSequence: sequence,
    }),
    () => createCvShowEntryTuple(reorderedProject, entryId, sequence, {
      adapter,
      mediaAdmission: { audioClip, alignmentClip },
    }),
  ];
  const observedCodes = calls.map((call) => {
    try {
      call();
      return null;
    } catch (error) {
      return error.code;
    }
  });
  assert.deepEqual(
    observedCodes,
    calls.map(() => 'CV_SHOW_PRESENTATION_PROJECT_INVALID'),
  );
  assert.equal(operationCount, 0);
});

test('Execution v1 has one active effect, no queue/autodrain, actual receipts, and typed expiry', async () => {
  const manifest = structuralAlignmentManifest();
  const clip = manifest.clips[0];
  const sequence = structuralSequence(clip.id);
  let releaseSetup;
  const setupGate = new Promise((resolve) => { releaseSetup = resolve; });
  const operations = [];
  const emitted = [];
  const delayed = async (operation) => {
    const typedOperation = Object.freeze({ ...operation, kind: 'interaction' });
    operations.push(typedOperation);
    await setupGate;
    return reportOperationReceipts(typedOperation);
  };
  const immediate = immediateAdapter(operations);
  const tuple = createCvShowEntryTuple(STRUCTURAL_PROJECT, clip.id, sequence, {
    adapter: {
      playAudioClip: immediateAdapter().playAudioClip,
      runInteraction: delayed,
      runAttention: immediate.runAttention,
      waitForState: immediate.waitForState,
    },
    onReceipt: (value) => emitted.push(value),
  });
  let snapshot = tuple.execution.sample({ mediaTimeMs: 0, reason: 'setup' });
  assert.equal(snapshot.activeCount, 1);
  assert.equal(snapshot.pendingCount, 0);
  snapshot = tuple.execution.sample({ mediaTimeMs: 0, reason: 'busy-sample' });
  assert.equal(snapshot.activeCount, 1);
  assert.equal(snapshot.pendingCount, 0);
  assert.equal(snapshot.busySampleCount, 1);
  assert.equal(operations.length, 1, 'busy sample must not auto-drain another effect');
  releaseSetup();
  snapshot = await tuple.execution.whenIdle();
  assert.equal(snapshot.activeCount, 0);
  assert.deepEqual(emitted.map(({ status }) => status), ['acted', 'settled']);

  const expired = [];
  const expiryTuple = createCvShowEntryTuple(STRUCTURAL_PROJECT, clip.id, sequence, {
    adapter: immediateAdapter(),
    onReceipt: (value) => expired.push(value),
  });
  snapshot = expiryTuple.execution.sample({
    mediaTimeMs: expiryTuple.schedule.totalDurationMs,
    reason: 'expired-checkpoint',
  });
  assert.equal(snapshot.activeCount, 0);
  assert.equal(snapshot.pendingCount, 0);
  const skipped = expired.filter(({ status }) => status === 'skipped');
  assert.ok(skipped.length > 0);
  assert.equal(skipped.every(({ reason }) => (
    reason.code === 'PRESENTATION_EFFECT_EXPIRED'
      && reason.details.cause === 'expired'
  )), true);
  assert.equal(expired.some(({ status, kind }) => status === 'ended' && kind === 'narration'), true);
});

test('checkpoint omits completed one-shot attention and preserves the remaining Project graph', async () => {
  const manifest = structuralAlignmentManifest();
  const clip = manifest.clips[0];
  const sequence = structuralSequence(clip.id);
  const full = createCvShowEntryTuple(STRUCTURAL_PROJECT, clip.id, sequence, {
    adapter: immediateAdapter(),
  });
  const attentionCells = full.schedule.cells.filter(({ cellId }) => (
    !cellId.endsWith(':scroll')
    && STRUCTURAL_PROJECT.cells.find(({ id }) => id === cellId)?.timing?.at.anchor === 'speech'
  ));
  const heldAttention = attentionCells[0];
  const checkpointMs = heldAttention.gesture.endMs + 1;
  const checkpointScheduleMs = checkpointMs;
  const completedScroll = full.schedule.cells.find(
    ({ cellId }) => cellId === `${heldAttention.cellId}:scroll`,
  );
  assert.equal(completedScroll.gesture.endMs < checkpointScheduleMs, true);
  assert.equal(heldAttention.gesture.endMs < checkpointScheduleMs, true);
  assert.equal(heldAttention.visibility, null, 'the marker is explicitly one-shot in Project v2');
  const operations = [];
  const filtered = createCvShowEntryTuple(STRUCTURAL_PROJECT, clip.id, sequence, {
    checkpointMs,
    adapter: immediateAdapter(operations),
  });
  assert.equal(filtered.includedSpeechDirectiveIds.includes('overview.02'), false);
  assert.equal(
    filtered.project.cells.some(({ id }) => id === 'cv-show:cue:overview.02:scroll'),
    false,
    'the already-past scroll must not replay at a direct checkpoint',
  );
  assert.equal(
    filtered.project.cells.some(({ id }) => id === 'cv-show:cue:overview.02'),
    false,
    'completed one-shot attention must not be projected as held state',
  );
  assert.equal(filtered.project.script.metadata.cvShow.slice.parent, null);
  assert.deepEqual(filtered.project.cells.find(({ id }) => id.endsWith(':scroll')).dependsOn, [{
    cellId: 'cv-show:cue:overview.01',
    barrier: 'settled',
  }], 'the next scroll remains on the visual layer after scene setup');

  filtered.execution.sample({ mediaTimeMs: 0, reason: 'branch-setup' });
  await filtered.execution.whenIdle();
  for (let cell of filtered.schedule.cells.filter(({ kind }) => kind !== 'narration')) {
    if (cell.startMs === 0) continue;
    filtered.execution.sample({ mediaTimeMs: cell.startMs, reason: 'branch-future' });
    await filtered.execution.whenIdle();
  }
  assert.equal(operations.filter(({ projectCell }) => projectCell.id === 'cv-show:cue:overview.01').length, 1);
  assert.equal(
    operations.filter(({ projectCell }) => projectCell.id === 'cv-show:cue:overview.02').length,
    0,
    'completed one-shot attention cannot replay',
  );
  assert.equal(
    operations.some(({ projectCell }) => projectCell.id === 'cv-show:cue:overview.02:scroll'),
    false,
    'restoring held attention cannot replay its completed scroll',
  );
  for (let id of filtered.includedSpeechDirectiveIds) {
    assert.equal(operations.filter(({ projectCell }) => (
      projectCell.id === `cv-show:cue:${id}` || projectCell.id === `cv-show:cue:${id}:scroll`
    )).length, 2, id);
  }
});

test('speech directive projection removes a map group and keeps the remaining execution slice valid', async () => {
  const manifest = structuralAlignmentManifest();
  const clip = manifest.clips[0];
  const sequence = structuralSequence(clip.id);
  const full = createCvShowEntryTuple(STRUCTURAL_PROJECT, clip.id, sequence, {
    adapter: immediateAdapter(),
  });
  assert.ok(full.includedSpeechDirectiveIds.length > 1);
  const omittedId = full.includedSpeechDirectiveIds[0];
  const retainedIds = full.includedSpeechDirectiveIds.slice(1);
  const operations = [];
  const filtered = createCvShowEntryTuple(STRUCTURAL_PROJECT, clip.id, sequence, {
    speechDirectiveIds: retainedIds,
    adapter: immediateAdapter(operations),
  });

  assert.deepEqual(filtered.includedSpeechDirectiveIds, retainedIds);
  assert.equal(
    filtered.project.cells.some(({ id }) => id === `cv-show:cue:${omittedId}`),
    false,
  );
  assert.equal(
    filtered.project.cells.some(({ id }) => id === `cv-show:cue:${omittedId}:scroll`),
    false,
  );
  assert.equal(
    filtered.project.cells.some(({ id }) => id === `cv-show:cue:${retainedIds[0]}`),
    true,
  );

  filtered.execution.sample({ mediaTimeMs: 0, reason: 'speech-filter-test' });
  await filtered.execution.whenIdle();
  filtered.execution.sample({
    mediaTimeMs: filtered.schedule.totalDurationMs,
    reason: 'speech-filter-test-complete',
  });
  await filtered.execution.whenIdle();
  assert.equal(
    operations.some(({ projectCell }) => projectCell.id === `cv-show:cue:${omittedId}`),
    false,
  );
});

test('checkpoint held attention restores its state without replaying the completed scroll', () => {
  const entryId = 'symbiote-workspace';
  const attentionCellId = 'cv-show:cue:symbiote-workspace.02';
  const projectInput = structuredClone(STRUCTURAL_PROJECT);
  delete projectInput.hash;
  projectInput.cells.find(({ id }) => id === attentionCellId).timing.until = {
    anchor: 'turn-end',
    offsetMs: 0,
  };
  const project = createPresentationAuthoringProject(projectInput);
  const sequence = structuralSequence(entryId);
  const full = createCvShowEntryTuple(project, entryId, sequence, {
    adapter: immediateAdapter(),
  });
  const attention = full.schedule.cells.find(({ cellId }) => cellId === attentionCellId);
  const checkpointMs = attention.gesture.endMs + 1;
  assert.ok(checkpointMs < attention.visibility.endMs);

  const restored = createCvShowEntryTuple(project, entryId, sequence, {
    checkpointMs,
    adapter: immediateAdapter(),
  });
  assert.equal(
    projectCvShowScheduleDuration(restored),
    full.schedule.totalDurationMs,
    'checkpoint schedules retain the canonical Project duration for public transport UI',
  );
  assert.deepEqual(restored.heldAttentionDirectiveIds, ['symbiote-workspace.02']);
  assert.equal(
    restored.project.cells.some(({ id }) => id === `${attentionCellId}:scroll`),
    false,
    'the completed companion scroll cannot survive checkpoint projection',
  );
  assert.equal(
    restored.project.cells.filter(({ id }) => id === attentionCellId).length,
    1,
    'held attention is restored exactly once',
  );
});

test('branch filtering uses the earliest group start at every checkpoint boundary', async () => {
  const manifest = structuralAlignmentManifest();
  const clip = manifest.clips.find(({ id }) => id === 'symbiote-workspace');
  const sequence = structuralSequence(clip.id);
  const full = createCvShowEntryTuple(STRUCTURAL_PROJECT, clip.id, sequence, {
    adapter: immediateAdapter(),
  });
  const allGroups = [...full.includedSpeechDirectiveIds];
  const firstCellId = `cv-show:cue:${allGroups[0]}`;
  const firstCells = full.schedule.cells.filter(({ cellId }) => (
    cellId === firstCellId || cellId === `${firstCellId}:scroll`
  ));
  const firstStartMs = Math.min(...firstCells.map(({ startMs }) => startMs));
  const firstAnchorMs = firstCells.find(({ cellId }) => cellId === firstCellId).anchorMs;
  const firstEndMs = Math.max(...firstCells.map((cell) => (
    cell.gesture?.endMs ?? cell.visibility?.endMs
  )));
  const boundaries = [
    { name: 'before-start', checkpointMs: firstStartMs - 1, expected: allGroups },
    { name: 'at-start', checkpointMs: firstStartMs, expected: allGroups },
    { name: 'inside-lead', checkpointMs: firstStartMs + 1, expected: allGroups.slice(1) },
    { name: 'at-anchor', checkpointMs: firstAnchorMs, expected: allGroups.slice(1) },
    { name: 'after-group', checkpointMs: firstEndMs + 1, expected: allGroups.slice(1) },
  ];

  for (let boundary of boundaries) {
    const operations = [];
    const receipts = [];
    const options = {
      checkpointMs: boundary.checkpointMs,
      adapter: immediateAdapter(operations),
      onReceipt: (value) => receipts.push(value),
    };
    const tuple = createCvShowEntryTuple(
      STRUCTURAL_PROJECT,
      clip.id,
      sequence,
      options,
    );
    const repeated = createCvShowEntryTuple(
      STRUCTURAL_PROJECT,
      clip.id,
      sequence,
      { ...options, adapter: immediateAdapter() },
    );
    assert.deepEqual(tuple.includedSpeechDirectiveIds, boundary.expected, boundary.name);
    for (const excludedId of allGroups.filter((id) => !boundary.expected.includes(id))) {
      assert.equal(
        tuple.project.cells.some(({ id }) => (
          id === `cv-show:cue:${excludedId}` || id === `cv-show:cue:${excludedId}:scroll`
        )),
        false,
        `${boundary.name}: excluded group ${excludedId} must not remain in the runtime graph`,
      );
    }
    assert.equal(tuple.project.id, repeated.project.id, boundary.name);
    assert.equal(tuple.project.hash, repeated.project.hash, boundary.name);
    const firstRetainedScroll = tuple.project.cells.find(({ id }) => id.endsWith(':scroll'));
    assert.equal(firstRetainedScroll.dependsOn.length, 1, boundary.name);
    const dependency = firstRetainedScroll.dependsOn[0];
    const dependencyOwner = tuple.project.cells.find(({ id }) => id === dependency.cellId);
    assert.ok(dependencyOwner, `${boundary.name}: retained dependency owner`);
    assert.equal(
      dependency.barrier,
      dependencyOwner.kind === 'audio-clip' ? 'ended' : 'settled',
      `${boundary.name}: future work follows the retained Project graph`,
    );

    tuple.execution.sample({ mediaTimeMs: 0, reason: `${boundary.name}-setup` });
    await tuple.execution.whenIdle();
    tuple.execution.sample({
      mediaTimeMs: tuple.schedule.presentationStartMs,
      reason: `${boundary.name}-checkpoint`,
    });
    await tuple.execution.whenIdle();
    for (let cell of tuple.schedule.cells.filter(({ kind, startMs }) => (
      kind !== 'narration' && startMs > tuple.schedule.presentationStartMs
    ))) {
      tuple.execution.sample({ mediaTimeMs: cell.startMs, reason: `${boundary.name}-future` });
      await tuple.execution.whenIdle();
    }
    const expectedCueCellIds = new Set(boundary.expected.flatMap((groupId) => [
      `cv-show:cue:${groupId}:scroll`,
      `cv-show:cue:${groupId}`,
    ]));
    assert.equal(
      receipts.some(({ cellId, status, reason }) => (
        expectedCueCellIds.has(cellId)
          && status === 'skipped'
          && reason.code === 'PRESENTATION_EFFECT_EXPIRED'
          && reason.details.cause === 'expired'
      )),
      false,
      boundary.name,
    );
    for (let groupId of boundary.expected) {
      assert.equal(
        operations.filter(({ projectCell }) => projectCell.id === `cv-show:cue:${groupId}:scroll`).length,
        1,
        `${boundary.name}/${groupId}:scroll`,
      );
      assert.equal(
        operations.filter(({ projectCell }) => projectCell.id === `cv-show:cue:${groupId}`).length,
        1,
        `${boundary.name}/${groupId}`,
      );
    }
    for (let groupId of allGroups.filter((id) => !boundary.expected.includes(id))) {
      assert.equal(
        operations.some(({ projectCell }) => (
          projectCell.id === `cv-show:cue:${groupId}:scroll`
            || projectCell.id === `cv-show:cue:${groupId}`
        )),
        false,
        `${boundary.name}/${groupId}: excluded group cannot execute`,
      );
    }
  }
});

test('aligned media waits for physical playback and completes preroll before narration', async (t) => {
  let { appConfig, manifest, raw: releaseRaw } = structuralWebHarness();
  clearCvShowWebAudioReleaseCache();
  const authority = createCvShowRuntimeAuthority({
    seedProject: STRUCTURAL_PROJECT,
  });
  const fetchImpl = async (url) => {
    const clip = manifest.clips.find(({ alignedSequenceFile }) => (
      String(url).endsWith(alignedSequenceFile)
    ));
    return new Response(
      clip ? structuralSequenceJson(clip.id) : releaseRaw,
      { headers: { 'content-type': 'application/json' } },
    );
  };
  const controller = createCvShowAlignmentController({
    url: 'https://portfolio.example/cv/?showAudio=local',
    baseUrl: 'https://portfolio.example/cv/',
    appConfig,
    fetchImpl,
    getAuthoringView: () => authority.getView(),
  });
  t.after(() => {
    controller.cancel();
  });
  await controller.prepare(CV_SHOW_STORY);
  let markPostPrerollResumed;
  const postPrerollResumed = new Promise((resolve) => { markPostPrerollResumed = resolve; });

  class FakeMedia extends EventTarget {
    #currentTime = 0;
    #src = '';
    paused = true;
    ended = false;
    error = null;
    readyState = 0;
    preload = '';
    loadCount = 0;
    playCount = 0;
    muted = false;
    seekable = { length: 1, start: () => 0, end: () => 60 };

    get currentTime() { return this.#currentTime; }
    set currentTime(value) {
      this.#currentTime = Number(value) || 0;
      this.dispatchEvent(new Event('seeking'));
      this.dispatchEvent(new Event('seeked'));
    }
    get src() { return this.#src; }
    set src(value) { this.#src = String(value); }
    get currentSrc() { return this.#src; }
    pause() {
      this.paused = true;
      this.dispatchEvent(new Event('pause'));
      queueMicrotask(() => this.dispatchEvent(new Event('timeupdate')));
    }
    play() {
      this.playCount += 1;
      this.paused = false;
      if (this.playCount === 1) this.#currentTime = 0.417;
      if (this.playCount === 2) markPostPrerollResumed();
      this.dispatchEvent(new Event('play'));
      this.dispatchEvent(new Event('playing'));
      return Promise.resolve();
    }
    load() {
      this.loadCount += 1;
      this.dispatchEvent(new Event('loadstart'));
      this.readyState = 1;
      this.dispatchEvent(new Event('loadedmetadata'));
      this.readyState = 2;
      this.dispatchEvent(new Event('loadeddata'));
    }
  }

  const entry = CV_SHOW_STORY.scenes.find(({ id }) => id === 'overview');
  const media = new FakeMedia();
  media.muted = true;
  const operations = [];
  const aligned = await controller.createEntryRuntime({
    entry,
    media,
    audioClip: manifest.clips.find(({ id }) => id === entry.id),
    deferPresentationUntilPlayback: true,
    beforeDeferredPresentation: async () => {
      operations.push(Object.freeze({
        id: 'historical-owner',
        mediaPaused: media.paused,
        mediaMuted: media.muted,
        mediaTimeMs: Math.round(media.currentTime * 1_000),
      }));
    },
    runPresentationOperation: async (operation) => {
      operations.push(Object.freeze({
        id: operation.projectCell.id,
        mediaPaused: media.paused,
        mediaMuted: media.muted,
        mediaTimeMs: Math.round(media.currentTime * 1_000),
      }));
      if (operation.projectCell.id === 'cv-show:cue:overview.01') {
        assert.equal(isCvShowQuietRestoreActive(), false, 'fresh preroll navigation is visible');
        if (requiresProviderAdmission(operation)) {
          operation.reportAdmission(Object.freeze({
            providerAdmission: testProviderAdmission(operation),
          }));
        }
        const observedAt = operationObservation();
        operation.reportReceipt(Object.freeze({
          status: 'acted',
          observedAt,
          providerReceipt: TEST_PROVIDER_RECEIPT,
        }));
        operation.reportReceipt(Object.freeze({
          status: 'settled',
          observedAt,
          providerReceipt: TEST_PROVIDER_RECEIPT,
        }));
        return undefined;
      }
      return reportOperationReceipts(operation);
    },
  });
  t.after(() => aligned.runtime.dispose());

  const generation = await aligned.runtime.loadAndRestorePlayback({
    source: 'https://portfolio.example/cv/overview.mp3',
    positionMs: 0,
    paused: true,
    preload: 'auto',
  }, { reason: 'alignment-ready' });
  assert.equal(generation.status, 'completed');
  assert.equal(media.loadCount, 1);
  assert.equal(media.playCount, 0);
  assert.equal(media.paused, true);
  assert.deepEqual(operations, [], 'showPlay=0 cannot admit presenter work');
  assert.equal(aligned.execution.snapshot.state, 'paused');

  await Promise.resolve(aligned.runtime.resume());
  await postPrerollResumed;

  assert.deepEqual(operations.slice(0, 2), [
    {
      id: 'historical-owner',
      mediaPaused: true,
      mediaMuted: true,
      mediaTimeMs: 0,
    },
    {
      id: 'cv-show:cue:overview.01',
      mediaPaused: true,
      mediaMuted: true,
      mediaTimeMs: 0,
    },
  ]);
  assert.ok(
    operations.slice(2).every(({ mediaMuted }) => mediaMuted === false),
    'only preroll operations may run while media is muted before narration begins',
  );
  assert.equal(media.playCount, 2, 'one admitted play is followed by one post-preroll resume');
  assert.equal(media.paused, false);
  assert.equal(media.muted, false);
  assert.equal(media.currentTime, 0);
  assert.equal(
    aligned.execution.snapshot.terminal
      .filter(({ cellId }) => cellId === 'cv-show:cue:overview.01')
      .every(({ status }) => status === 'completed'),
    true,
  );
});

test('fresh scene setup stays visible while seek restoration remains quiet', async (t) => {
  let { appConfig, manifest, raw: releaseRaw } = structuralWebHarness();
  clearCvShowWebAudioReleaseCache();
  const authority = createCvShowRuntimeAuthority({
    seedProject: STRUCTURAL_PROJECT,
  });
  const fetchImpl = async (url) => {
    const clip = manifest.clips.find(({ alignedSequenceFile }) => (
      String(url).endsWith(alignedSequenceFile)
    ));
    return new Response(
      clip ? structuralSequenceJson(clip.id) : releaseRaw,
      { headers: { 'content-type': 'application/json' } },
    );
  };
  const controller = createCvShowAlignmentController({
    url: 'https://portfolio.example/cv/?showAudio=local',
    baseUrl: 'https://portfolio.example/cv/',
    appConfig,
    fetchImpl,
    getAuthoringView: () => authority.getView(),
  });
  t.after(() => {
    controller.cancel();
  });
  await controller.prepare(CV_SHOW_STORY);

  class FakeMedia extends EventTarget {
    #currentTime = 0;
    #src = '';
    paused = true;
    ended = false;
    error = null;
    readyState = 0;
    preload = '';
    muted = false;
    seekable = { length: 1, start: () => 0, end: () => 60 };

    get currentTime() { return this.#currentTime; }
    set currentTime(value) {
      this.#currentTime = Number(value) || 0;
      this.dispatchEvent(new Event('seeking'));
      this.dispatchEvent(new Event('seeked'));
      queueMicrotask(() => this.dispatchEvent(new Event('timeupdate')));
    }
    get src() { return this.#src; }
    set src(value) { this.#src = String(value); }
    get currentSrc() { return this.#src; }
    pause() {
      this.paused = true;
      this.dispatchEvent(new Event('pause'));
      queueMicrotask(() => this.dispatchEvent(new Event('timeupdate')));
    }
    play() {
      this.paused = false;
      this.dispatchEvent(new Event('play'));
      this.dispatchEvent(new Event('playing'));
      return Promise.resolve();
    }
    load() {
      this.dispatchEvent(new Event('loadstart'));
      this.readyState = 1;
      this.dispatchEvent(new Event('loadedmetadata'));
      this.readyState = 2;
      this.dispatchEvent(new Event('loadeddata'));
    }
  }

  // One shared FakeMedia; seek events are avoided by exposing currentTime
  // writes as silent, and the pump samples from explicit timeupdates only.
  const entry = CV_SHOW_STORY.scenes.find(({ id }) => id === 'overview');
  const media = new FakeMedia();
  const observed = [];
  const aligned = await controller.createEntryRuntime({
    entry,
    media,
    audioClip: manifest.clips.find(({ id }) => id === entry.id),
    deferPresentationUntilPlayback: false,
    runPresentationOperation: async (operation) => {
      observed.push(Object.freeze({
        id: operation.projectCell.id,
        quiet: isCvShowQuietRestoreActive(),
        state: aligned.execution.snapshot.state,
      }));
      return reportOperationReceipts(operation);
    },
  });
  t.after(() => aligned.runtime.dispose());

  const generation = await aligned.runtime.loadAndRestorePlayback({
    source: 'https://portfolio.example/cv/overview.mp3',
    positionMs: 0,
    paused: true,
    preload: 'auto',
  }, { reason: 'alignment-ready' });
  assert.equal(generation.status, 'completed');
  const setupOps = observed.filter(({ id }) => id === 'cv-show:cue:overview.01');
  assert.ok(setupOps.length >= 1, 'the scene opens as a setup replay');
  assert.ok(
    setupOps.every(({ quiet }) => quiet === false),
    'fresh scene navigation remains visible',
  );
  assert.equal(isCvShowQuietRestoreActive(), false, 'flag released after restore');

  observed.length = 0;
  const restored = await aligned.runtime.loadAndRestorePlayback({
    source: 'https://portfolio.example/cv/overview.mp3',
    positionMs: 20_000,
    paused: true,
    preload: 'auto',
  }, { reason: 'test-seek' });
  assert.equal(restored.status, 'completed');
  assert.equal(isCvShowQuietRestoreActive(), false, 'flag released after seek restore');
  const seekReplayOps = observed.filter(({ id }) => id.startsWith('cv-show:cue:'));
  assert.ok(seekReplayOps.every(({ quiet }) => quiet === true),
    'seek restore replays state quietly');
});
