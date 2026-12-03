import {
  createPresentationAuthoringProject,
  createPresentationAuthoringProjectHashes,
  createPresentationAuthoringTimelineProjection,
  validatePresentationAuthoringProject,
} from 'symbiote-workspace/browser';

import { CV_SHOW_COMPILED_PROJECT_INPUT } from './cvShowCompiledProject.js';
import { CV_SHOW_WEB_AUDIO_RELEASE } from './cvShowWebAudioRelease.js';

function freezeDeep(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  for (let child of Object.values(value)) freezeDeep(child);
  return Object.freeze(value);
}

// The project is compiled from the ShowMD catalog (src/static-pages/copy-cv-show-md) by scripts/cv-show-md-build.js;
// docs/showmd-format.md, section 0. The generated module is not kept in Git.
export const CV_SHOW_AUTHORING_PROJECT_INPUT = freezeDeep(CV_SHOW_COMPILED_PROJECT_INPUT);

export const CV_SHOW_AUDIO_RELEASE = freezeDeep({
  schemaVersion: 'cv-show-audio-release-v1',
  releaseId: CV_SHOW_WEB_AUDIO_RELEASE.sourceMasterReleaseId,
  manifests: {
    locale: CV_SHOW_WEB_AUDIO_RELEASE.locale,
    voice: CV_SHOW_WEB_AUDIO_RELEASE.voiceId,
  },
  project: {
    revision: CV_SHOW_AUTHORING_PROJECT_INPUT.revision,
  },
});

function cvShowMetadata(project) {
  let value = project.script.metadata?.cvShow;
  if (!value?.entries || !value?.directives) {
    throw new TypeError('CV Show presentation project metadata is invalid');
  }
  return value;
}

function directiveMetadataForTurn(project, entryId) {
  let cvShow = cvShowMetadata(project);
  let directives = cvShow.directives;
  let sourceOrder = cvShow.slice?.sourceCellIds;
  let cells = sourceOrder
    ? sourceOrder.map((cellId) => project.cells.find(({ id }) => id === cellId)).filter(Boolean)
    : project.cells;
  return cells
    .filter((cell) => (
      cell.kind === 'cue' && cell.turnId === entryId && !cell.id.endsWith(':scroll')
    ))
    .map((cell) => [cell.id, directives[cell.id] || { refinements: {} }]);
}

function directiveId(cellId) {
  return cellId.replace(/^cv-show:cue:/u, '');
}

function directiveType(cell, refinements) {
  if (cell.cue.kind === 'focus') return 'frame';
  if (cell.cue.kind === 'annotation') return 'marker';
  if (cell.cue.interaction?.type === 'navigate') return 'navigate';
  if (
    Object.hasOwn(refinements, 'mode')
    && (Object.hasOwn(refinements, 'action') || Array.isArray(refinements.frames))
  ) return 'media';
  if (cell.cue.interaction?.type === 'select') return 'native-selection';
  if (Array.isArray(refinements.actions)) return 'chat-action';
  return 'activate';
}

function projectSourceDirective(project, cellId) {
  let cell = project.cells.find(({ id }) => id === cellId);
  let value = cvShowMetadata(project).directives[cellId];
  if (!cell || !value) throw new TypeError(`Unknown CV Show directive cell: ${cellId}`);
  let refinements = structuredClone(value.refinements || {});
  let annotation = cell.cue.kind === 'annotation' ? cell.cue.annotation : null;
  if (Object.hasOwn(refinements, 'fromMilliseconds')) {
    refinements.startMs = refinements.fromMilliseconds;
    delete refinements.fromMilliseconds;
  }
  if (Object.hasOwn(refinements, 'toMilliseconds')) {
    refinements.endMs = refinements.toMilliseconds;
    delete refinements.toMilliseconds;
  }
  return freezeDeep({
    id: directiveId(cell.id),
    type: directiveType(cell, refinements),
    ...(cell.cue.targetId ? { target: cell.cue.targetId } : {}),
    policy: value.policy,
    ...refinements,
    ...(annotation ? {
      intent: annotation.intent,
      ...(annotation.marker ? { shape: annotation.marker } : {}),
      ...(annotation.label ? { label: annotation.label } : {}),
      ...(annotation.series ? { series: annotation.series } : {}),
      ...(annotation.quote ? { quote: annotation.quote } : {}),
      ...(annotation.occurrence ? { occurrence: annotation.occurrence } : {}),
    } : {}),
    timing: cell.timing.at.anchor === 'turn-start'
      ? { phase: 'setup' }
      : {
          phase: 'speech',
          anchor: cell.timing.at.anchor,
          quote: cell.timing.at.quote,
          occurrence: cell.timing.at.occurrence,
          edge: cell.timing.at.edge,
          offsetMs: -cell.timing.leadMs,
        },
  });
}

export function projectCvShowAttentionTimelines(projectInput) {
  let project = validatePresentationAuthoringProject(projectInput);
  return freezeDeep(Object.fromEntries(
    Object.keys(cvShowMetadata(project).entries).map((entryId) => {
      let directives = directiveMetadataForTurn(project, entryId);
      let setup = directives.find(([cellId]) => (
        project.cells.find(({ id }) => id === cellId)?.timing.at.anchor === 'turn-start'
      ));
      let speech = Object.fromEntries(directives
        .filter(([cellId]) => (
          project.cells.find(({ id }) => id === cellId)?.timing.at.anchor === 'speech'
        ))
        .map(([cellId]) => {
          let cell = project.cells.find(({ id }) => id === cellId);
          return [directiveId(cellId), { quote: cell.timing.at.quote, leadMs: cell.timing.leadMs }];
        }));
      return [entryId, { setup: setup ? directiveId(setup[0]) : '', speech }];
    }),
  ));
}

export function projectCvShowStory(projectInput) {
  let project = validatePresentationAuthoringProject(projectInput);
  let timeline = createPresentationAuthoringTimelineProjection(project);
  let cvShow = cvShowMetadata(project);
  let entries = timeline.turns.map((turn) => {
    let value = cvShow.entries[turn.id];
    if (!value) throw new TypeError(`Unknown CV Show entry: ${turn.id}`);
    let parent = turn.replyTo || (cvShow.slice?.turnId === turn.id ? cvShow.slice.parent : null);
    return freezeDeep({
      id: turn.id,
      ...(parent ? { sceneId: parent } : {}),
      ...(value.period ? { period: value.period } : {}),
      ...(value.projectId ? { projectId: value.projectId } : {}),
      directives: directiveMetadataForTurn(project, turn.id)
        .map(([cellId]) => projectSourceDirective(project, cellId)),
      ...(value.branchId ? { branchId: value.branchId } : {}),
      ...(value.return ? { return: structuredClone(value.return) } : {}),
      ...(value.title ? { title: value.title } : {}),
      subtitle: value.subtitle,
      speech: turn.text,
      chat: structuredClone(value.chat),
    });
  });
  let scenes = entries.filter((entry) => !entry.sceneId);
  let branches = Object.fromEntries(entries
    .filter((entry) => entry.sceneId)
    .map((entry) => [entry.id, entry]));
  return freezeDeep({
    version: cvShow.storyVersion,
    contractRevision: cvShow.contractRevision,
    conversationRevision: cvShow.conversationRevision,
    narrationLocale: cvShow.narrationLocale,
    runtimePolicy: structuredClone(cvShow.runtimePolicy),
    short: scenes.map(({ id }) => id),
    scenes,
    branches,
    ...(cvShow.durations ? { durations: structuredClone(cvShow.durations) } : {}),
  });
}

const validatedProjectCache = new WeakMap();

export function projectCvShowDirective(projectCell, projectInput) {
  let project = validatedProjectCache.get(projectInput);
  if (!project) {
    project = validatePresentationAuthoringProject(projectInput);
    validatedProjectCache.set(projectInput, project);
  }
  let cellId = projectCell.id.endsWith(':scroll')
    ? projectCell.id.slice(0, -':scroll'.length)
    : projectCell.id;
  return projectSourceDirective(project, cellId);
}

export const CV_SHOW_PRESENTATION_PROJECT = createPresentationAuthoringProject(
  CV_SHOW_AUTHORING_PROJECT_INPUT,
);
export const CV_SHOW_MEDIA_BINDINGS = freezeDeep(Object.fromEntries(Object.entries(
  cvShowMetadata(CV_SHOW_PRESENTATION_PROJECT).entries,
).map(([entryId, value]) => [entryId, structuredClone(value.media)])));
export const CV_SHOW_PRESENTATION_TIMELINE = createPresentationAuthoringTimelineProjection(
  CV_SHOW_PRESENTATION_PROJECT,
);
export const CV_SHOW_PRESENTATION_PROJECT_HASHES = createPresentationAuthoringProjectHashes(
  CV_SHOW_PRESENTATION_PROJECT,
);
export const CV_SHOW_STORY = projectCvShowStory(CV_SHOW_PRESENTATION_PROJECT);
export const CV_SHOW_ATTENTION_TIMELINES = projectCvShowAttentionTimelines(
  CV_SHOW_PRESENTATION_PROJECT,
);
