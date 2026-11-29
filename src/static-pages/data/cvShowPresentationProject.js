import {
  createPresentationAuthoringProject,
  createPresentationAuthoringProjectHashes,
  createPresentationAuthoringTimelineProjection,
  validatePresentationAuthoringProject,
} from 'symbiote-workspace/browser';

import { CV_SHOW_COMPILED_PROJECT_INPUT } from './cvShowCompiledProject.js';

function freezeDeep(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  for (let child of Object.values(value)) freezeDeep(child);
  return Object.freeze(value);
}

// The project is compiled from the ShowMD catalog (src/static-pages/copy-cv-show-md) by scripts/cv-show-md-build.js;
// docs/showmd-format.md, section 0. The generated module is not kept in Git.
export const CV_SHOW_AUTHORING_PROJECT_INPUT = freezeDeep(CV_SHOW_COMPILED_PROJECT_INPUT);

export const CV_SHOW_AUDIO_RELEASE = freezeDeep(
/* CV_SHOW_AUDIO_RELEASE_INPUT:START */
{
  "acceptedProvenance": {
    "alignerContractHash": "cv-show-aligner-contract-v1:sha256-WqPoIYWG+cGu1rccIYRUR/xoDVPRH+5wau/SDrzOuwQ=",
    "asrProfileHash": "cv-show-asr-profile-v1:sha256-LbWAitNz77QEwRGNo8QCR0FBI9KJw9bWz6jDOxDUsDw=",
    "entries": [
      {
        "anchorContractHash": "cv-show-anchor-contract-v1:sha256-Z3RBM9ZJWfG1mkC3hhNZZyo8WBBsgtmkrEZbNIQjyZs=",
        "attentionContractHash": "cv-show-attention-contract-v1:sha256-ctRBiieen1Vn2yNcnh07aNw4dgnsuzuXxMVGLkxXGlQ=",
        "entryId": "positioning",
        "entryProjectionHash": "cv-show-entry-projection-v1:sha256-6vGm/JB7HL8NBP23XafBvkZbYHfg7k9Z8m/PogL4l6c=",
        "narrationInputHash": "cv-show-narration-input-v1:sha256-vnpNfkPIsLEK5xqsQxmLy2NNj2AgL8WLAkJ0nbiMw3g=",
        "sourceCellIds": [
          "cv-show:narration:positioning",
          "cv-show:cue:positioning.tenure-marker:scroll",
          "cv-show:cue:positioning.tenure-marker",
          "cv-show:cue:positioning.workspace-transition:scroll",
          "cv-show:cue:positioning.workspace-transition",
          "cv-show:cue:positioning.open",
          "cv-show:audio-clip:positioning:01"
        ],
        "synthesisInputHash": "cv-show-synthesis-input-v1:sha256-0KJ8QavG0byvlpzW983XXdS8BRTuJR5KcbzbMwh2FDE="
      },
      {
        "anchorContractHash": "cv-show-anchor-contract-v1:sha256-SgDJ9uz+swfDCA61KFTVO3CMV6/QRdIbJUgztXbac0A=",
        "attentionContractHash": "cv-show-attention-contract-v1:sha256-D9MErhYpgv9PhRBkQ1nCH4GGZauH4NMR5BaJYuGMiac=",
        "entryId": "symbiote-workspace",
        "entryProjectionHash": "cv-show-entry-projection-v1:sha256-84dpfHW8XcLDM+IdrzHoGupfBG4Vfe0bmruKXt/elCo=",
        "narrationInputHash": "cv-show-narration-input-v1:sha256-yMDwqWitxBGefF+kLgklF+hJeywZI/SK+2AYT7P7Ue0=",
        "sourceCellIds": [
          "cv-show:narration:symbiote-workspace",
          "cv-show:cue:workspace.open",
          "cv-show:cue:workspace.intro-frame:scroll",
          "cv-show:cue:workspace.intro-frame",
          "cv-show:cue:symbiote-workspace.illustration-task:scroll",
          "cv-show:cue:symbiote-workspace.illustration-task",
          "cv-show:cue:symbiote-workspace.video-agentic:scroll",
          "cv-show:cue:symbiote-workspace.video-agentic",
          "cv-show:cue:workspace.portable-config:scroll",
          "cv-show:cue:workspace.portable-config",
          "cv-show:cue:workspace.agent-portal-card:scroll",
          "cv-show:cue:workspace.agent-portal-card",
          "cv-show:audio-clip:symbiote-workspace:01"
        ],
        "synthesisInputHash": "cv-show-synthesis-input-v1:sha256-TKG2nzqsScOKlp7PXJ4R5C5zcUyvfQG2EKzXTd9BGTo="
      },
      {
        "anchorContractHash": "cv-show-anchor-contract-v1:sha256-Ud8Kx6f/yKTsX+MvswrdfE+EckKQW6d5fF68SYYhHmU=",
        "attentionContractHash": "cv-show-attention-contract-v1:sha256-/Pg7ZUViM5rlr1YD37hFRq/r2XeE7EW79tBUufsVxr8=",
        "entryId": "symbiote-ui",
        "entryProjectionHash": "cv-show-entry-projection-v1:sha256-Bpx0C+ZJQb1Jfx97Y68MBg6iyh21NhFkINatM2muTCc=",
        "narrationInputHash": "cv-show-narration-input-v1:sha256-MkVA2BloN9R/VlYGROLp1wB4CSngv7vmUNF7YDCiCJ8=",
        "sourceCellIds": [
          "cv-show:narration:symbiote-ui",
          "cv-show:cue:symbiote-ui.open",
          "cv-show:cue:symbiote-ui.graph-tooling:scroll",
          "cv-show:cue:symbiote-ui.graph-tooling",
          "cv-show:cue:symbiote-ui.illustration-components:scroll",
          "cv-show:cue:symbiote-ui.illustration-components",
          "cv-show:cue:symbiote-ui.current-show:scroll",
          "cv-show:cue:symbiote-ui.current-show",
          "cv-show:cue:symbiote-ui.show-player-pointer:scroll",
          "cv-show:cue:symbiote-ui.show-player-pointer",
          "cv-show:cue:symbiote-ui.github-link:scroll",
          "cv-show:cue:symbiote-ui.github-link",
          "cv-show:cue:symbiote-ui.details-pointer:scroll",
          "cv-show:cue:symbiote-ui.details-pointer",
          "cv-show:audio-clip:symbiote-ui:01"
        ],
        "synthesisInputHash": "cv-show-synthesis-input-v1:sha256-DmJ1PnXko6AY1TM0UQwYy6t4nqW5L6EOaYmxeoHWArQ="
      },
      {
        "anchorContractHash": "cv-show-anchor-contract-v1:sha256-AgMS9nVSLZ9A2d9mnvGgUrL2TrJLYTjEg9r/XnPioJw=",
        "attentionContractHash": "cv-show-attention-contract-v1:sha256-Onl367u/5jLdn2pNOYvB2GdGlFy8jHbKMb7V745FnuM=",
        "entryId": "symbiote-engine",
        "entryProjectionHash": "cv-show-entry-projection-v1:sha256-X4qWF8quuvg9Pwbr6qZsGCTd3PgA0sVhUzk7Cs3v8sM=",
        "narrationInputHash": "cv-show-narration-input-v1:sha256-dRQLaIUeoXkmV0EEH0g0D8MXc8oDRoUlm4seBmFI/q4=",
        "sourceCellIds": [
          "cv-show:narration:symbiote-engine",
          "cv-show:cue:symbiote-engine.open",
          "cv-show:cue:symbiote-engine.illustration-execution:scroll",
          "cv-show:cue:symbiote-engine.illustration-execution",
          "cv-show:cue:symbiote-engine.intro:scroll",
          "cv-show:cue:symbiote-engine.intro",
          "cv-show:cue:symbiote-engine.workspace-join:scroll",
          "cv-show:cue:symbiote-engine.workspace-join",
          "cv-show:audio-clip:symbiote-engine:01"
        ],
        "synthesisInputHash": "cv-show-synthesis-input-v1:sha256-ayF5G/HYSmfK2N3TuTQLR9lNUKc2k2Jyn/N+HGvxGuE="
      },
      {
        "anchorContractHash": "cv-show-anchor-contract-v1:sha256-RtBLzylgHDZKfmoYW+ka1vygtL8Ta5OFKdDEcff26bs=",
        "attentionContractHash": "cv-show-attention-contract-v1:sha256-TmFuceZPZHBlQdyZ/LwhPiY4U1WUhmImTr2mb2HkYLU=",
        "entryId": "agent-portal",
        "entryProjectionHash": "cv-show-entry-projection-v1:sha256-M96p7qB+p2F3LorV+uMYFBFCi5bL2HNEUg6gpdQ9W/Y=",
        "narrationInputHash": "cv-show-narration-input-v1:sha256-U5xYPd6+RKhH3kn0pN0sJzHMJTi32vKUQ0WTnAvZ6GU=",
        "sourceCellIds": [
          "cv-show:narration:agent-portal",
          "cv-show:cue:agent-portal.open",
          "cv-show:cue:agent-portal.path:scroll",
          "cv-show:cue:agent-portal.path",
          "cv-show:cue:agent-portal.illustration-process:scroll",
          "cv-show:cue:agent-portal.illustration-process",
          "cv-show:cue:agent-portal.human-decision:scroll",
          "cv-show:cue:agent-portal.human-decision",
          "cv-show:cue:agent-portal.open-source:scroll",
          "cv-show:cue:agent-portal.open-source",
          "cv-show:cue:agent-portal.github-link:scroll",
          "cv-show:cue:agent-portal.github-link",
          "cv-show:cue:agent-portal.demo-link:scroll",
          "cv-show:cue:agent-portal.demo-link",
          "cv-show:audio-clip:agent-portal:01"
        ],
        "synthesisInputHash": "cv-show-synthesis-input-v1:sha256-Ec51w0d021JETTpqHSSkay/WqAeac2D9jJP2i8jodJs="
      },
      {
        "anchorContractHash": "cv-show-anchor-contract-v1:sha256-bqotYVDBbxkzMLwaC3GfR2pafgALr2OHT7HKuS9xP4I=",
        "attentionContractHash": "cv-show-attention-contract-v1:sha256-tQAVN8aS83cCBnLT7HNIBiu7oycDjHguv4ZONW32+HU=",
        "entryId": "symbiote-video-studio",
        "entryProjectionHash": "cv-show-entry-projection-v1:sha256-ZfThLgZ4ELpIDALPr9Tsx79ZrGWZyFiZuT/j0FBnqME=",
        "narrationInputHash": "cv-show-narration-input-v1:sha256-A1CHbKPpHChO7RbFbgpGby+4A/grHEOoZc0TA24m3Rg=",
        "sourceCellIds": [
          "cv-show:narration:symbiote-video-studio",
          "cv-show:cue:video-studio.open",
          "cv-show:cue:symbiote-video-studio.illustration-composition:scroll",
          "cv-show:cue:symbiote-video-studio.illustration-composition",
          "cv-show:cue:video-studio.visible-process:scroll",
          "cv-show:cue:video-studio.visible-process",
          "cv-show:cue:video-studio.demo:scroll",
          "cv-show:cue:video-studio.demo",
          "cv-show:audio-clip:symbiote-video-studio:01"
        ],
        "synthesisInputHash": "cv-show-synthesis-input-v1:sha256-JC/dtWwy5bGGInorBUZ8A63ndsU3AZYRo0Y0SXIWfwg="
      },
      {
        "anchorContractHash": "cv-show-anchor-contract-v1:sha256-83e5smty/m0ENfzF2FbcCVWNoxIcWRf6LeQ1jG3AVC4=",
        "attentionContractHash": "cv-show-attention-contract-v1:sha256-K4Q5laePNUuvp0n3Wjg+zfons76VSvlishb71UxIHf4=",
        "entryId": "adaptive-maximo-workbench",
        "entryProjectionHash": "cv-show-entry-projection-v1:sha256-UiNfgDoiHZWRbrNybjGb2bq95qZ/BJuvUEwGr1Kg7/w=",
        "narrationInputHash": "cv-show-narration-input-v1:sha256-7yUdHVBVXifkCLq2r/3qWsCvNQuphlTVQM1SVntZ/1g=",
        "sourceCellIds": [
          "cv-show:narration:adaptive-maximo-workbench",
          "cv-show:cue:maximo.open",
          "cv-show:cue:adaptive-maximo-workbench.illustration-context:scroll",
          "cv-show:cue:adaptive-maximo-workbench.illustration-context",
          "cv-show:cue:maximo.work-orders:scroll",
          "cv-show:cue:maximo.work-orders",
          "cv-show:cue:adaptive-maximo-workbench.illustration-asset:scroll",
          "cv-show:cue:adaptive-maximo-workbench.illustration-asset",
          "cv-show:cue:maximo.asset-context:scroll",
          "cv-show:cue:maximo.asset-context",
          "cv-show:cue:maximo.agentic-demo:scroll",
          "cv-show:cue:maximo.agentic-demo",
          "cv-show:cue:maximo.xr-demo:scroll",
          "cv-show:cue:maximo.xr-demo",
          "cv-show:cue:adaptive-maximo-workbench.illustration-inspection:scroll",
          "cv-show:cue:adaptive-maximo-workbench.illustration-inspection",
          "cv-show:audio-clip:adaptive-maximo-workbench:01"
        ],
        "synthesisInputHash": "cv-show-synthesis-input-v1:sha256-lPbMPmrAQcFz/S2ax7udH2bWpD0aK1WDZoSdN37MAlI="
      },
      {
        "anchorContractHash": "cv-show-anchor-contract-v1:sha256-PDtQy/hsBtKL5FFyWntuWs031mhC4sAy/QKTkzqRSgU=",
        "attentionContractHash": "cv-show-attention-contract-v1:sha256-3MIc/Zsc+Zlw3WxX7StyS71at2t36810q9R7smvv4GY=",
        "entryId": "agent-pool-mcp",
        "entryProjectionHash": "cv-show-entry-projection-v1:sha256-wMBBG32HbV/Cjf5+ofM1fV7890RV0LJrNR5f3gOSVPM=",
        "narrationInputHash": "cv-show-narration-input-v1:sha256-C6G5YP4/VzBXQXs+xboagYm8ao3+0nuV3sm1poTWr74=",
        "sourceCellIds": [
          "cv-show:narration:agent-pool-mcp",
          "cv-show:cue:agent-pool.open",
          "cv-show:cue:agent-pool-mcp.illustration-dispatch:scroll",
          "cv-show:cue:agent-pool-mcp.illustration-dispatch",
          "cv-show:cue:agent-pool.flow:scroll",
          "cv-show:cue:agent-pool.flow",
          "cv-show:audio-clip:agent-pool-mcp:01"
        ],
        "synthesisInputHash": "cv-show-synthesis-input-v1:sha256-AoTIBM8mXBGXZDJmqp7ieUVsXl54JhoVCAEWIOj1Ikk="
      },
      {
        "anchorContractHash": "cv-show-anchor-contract-v1:sha256-Wc2bXWZucKaQGAkejMXFWH8X0JoHV+Q6rp6MgWAHruk=",
        "attentionContractHash": "cv-show-attention-contract-v1:sha256-ULVUxA4W0aSqM+OSikN6ifvFiANMf4LM30RetHsmN/4=",
        "entryId": "project-graph-mcp",
        "entryProjectionHash": "cv-show-entry-projection-v1:sha256-Kp+979Lc5daYTqtgD08TWR3wzMkJjGv2RkQJCQnXML8=",
        "narrationInputHash": "cv-show-narration-input-v1:sha256-+EC8nBmFju1m+frEr0dnj5HiwOCvRdpQCaHdpylgeGs=",
        "sourceCellIds": [
          "cv-show:narration:project-graph-mcp",
          "cv-show:cue:project-graph.open",
          "cv-show:cue:project-graph-mcp.illustration-repository:scroll",
          "cv-show:cue:project-graph-mcp.illustration-repository",
          "cv-show:cue:project-graph.example:scroll",
          "cv-show:cue:project-graph.example",
          "cv-show:cue:project-graph-mcp.illustration-retrieval:scroll",
          "cv-show:cue:project-graph-mcp.illustration-retrieval",
          "cv-show:cue:project-graph.context:scroll",
          "cv-show:cue:project-graph.context",
          "cv-show:cue:project-graph.node:scroll",
          "cv-show:cue:project-graph.node",
          "cv-show:audio-clip:project-graph-mcp:01"
        ],
        "synthesisInputHash": "cv-show-synthesis-input-v1:sha256-dBz8MZ3vphUctIVP0wiTnETURnSe3GIqHcAYipAXzXE="
      },
      {
        "anchorContractHash": "cv-show-anchor-contract-v1:sha256-8rLIX9rqi+AvPN70GW4ZRPTiUr+JWyXjAteUoj2Ftcs=",
        "attentionContractHash": "cv-show-attention-contract-v1:sha256-8XJMAcof/S3VpB5hQn79mRaYMwHdvMF40OQlvwDw8h0=",
        "entryId": "lifecycle-messaging-platform",
        "entryProjectionHash": "cv-show-entry-projection-v1:sha256-dHD6E985GDBg79ihlBjBqnykMGhrkOiu7SbPFoP70eM=",
        "narrationInputHash": "cv-show-narration-input-v1:sha256-rd5XWahbXiMfsBFby0WhdeIdDSlev4fN7pto/tAG5jc=",
        "sourceCellIds": [
          "cv-show:narration:lifecycle-messaging-platform",
          "cv-show:cue:lifecycle.open",
          "cv-show:cue:lifecycle.scope:scroll",
          "cv-show:cue:lifecycle.scope",
          "cv-show:cue:lifecycle.product-number:scroll",
          "cv-show:cue:lifecycle.product-number",
          "cv-show:cue:lifecycle-messaging-platform.illustration-delivery:scroll",
          "cv-show:cue:lifecycle-messaging-platform.illustration-delivery",
          "cv-show:cue:lifecycle.runtime-number:scroll",
          "cv-show:cue:lifecycle.runtime-number",
          "cv-show:cue:lifecycle.digital-twin:scroll",
          "cv-show:cue:lifecycle.digital-twin",
          "cv-show:audio-clip:lifecycle-messaging-platform:01"
        ],
        "synthesisInputHash": "cv-show-synthesis-input-v1:sha256-4JfVyYJ09h2m3JHlptnILUMemtNCz0QWEDCYmgsRXmo="
      },
      {
        "anchorContractHash": "cv-show-anchor-contract-v1:sha256-YH/sLphFvWRVmfgyh3nsHfACP0r3A9QV7GrrSllAf/g=",
        "attentionContractHash": "cv-show-attention-contract-v1:sha256-8uY8f7kEz+dsXZYPgPwEHMtZM+KwTk3ZdnKQzJ9cqbA=",
        "entryId": "mobile-smm-platform",
        "entryProjectionHash": "cv-show-entry-projection-v1:sha256-4P2YCzUq6gNTwv3vOJBcH7fNU7QSpPgtk+cWDvHhS/E=",
        "narrationInputHash": "cv-show-narration-input-v1:sha256-P2WmeWKJfAQnXps50oD3UDAWv75HHICC0MSl5PMwnxw=",
        "sourceCellIds": [
          "cv-show:narration:mobile-smm-platform",
          "cv-show:cue:mobile-smm.open",
          "cv-show:cue:mobile-smm.overview:scroll",
          "cv-show:cue:mobile-smm.overview",
          "cv-show:cue:mobile-smm.stable-path:scroll",
          "cv-show:cue:mobile-smm.stable-path",
          "cv-show:cue:mobile-smm.agent-update:scroll",
          "cv-show:cue:mobile-smm.agent-update",
          "cv-show:cue:mobile-smm-platform.illustration-review:scroll",
          "cv-show:cue:mobile-smm-platform.illustration-review",
          "cv-show:audio-clip:mobile-smm-platform:01"
        ],
        "synthesisInputHash": "cv-show-synthesis-input-v1:sha256-Vvmgz+hNTyoF1WYXS4CV0JOYt8UAGiWUNUk7HJbz3z8="
      },
      {
        "anchorContractHash": "cv-show-anchor-contract-v1:sha256-yuQwkKSMqw6vZZ8qNNgXUjnerqRndY7HogehPkHOZvQ=",
        "attentionContractHash": "cv-show-attention-contract-v1:sha256-gS/EGPL2s/ZI+OZYqJETaLfwS9fyk3X/TGT4tcIIUec=",
        "entryId": "f360-studio",
        "entryProjectionHash": "cv-show-entry-projection-v1:sha256-BfCGSNcWbS+XzImQ+YpXQEZ96N6V/ccFAFRcoEZAdEQ=",
        "narrationInputHash": "cv-show-narration-input-v1:sha256-U8EiRM/sIoPO05j/lKdnVrop5MrQKLh5VcqW/kyYaW8=",
        "sourceCellIds": [
          "cv-show:narration:f360-studio",
          "cv-show:cue:f360.open",
          "cv-show:cue:f360-studio.illustration-capture:scroll",
          "cv-show:cue:f360-studio.illustration-capture",
          "cv-show:cue:f360.process:scroll",
          "cv-show:cue:f360.process",
          "cv-show:cue:f360.result:scroll",
          "cv-show:cue:f360.result",
          "cv-show:audio-clip:f360-studio:01"
        ],
        "synthesisInputHash": "cv-show-synthesis-input-v1:sha256-0u9zLsQQnlhRnkiePQu5Ywr1vFHWgcQP0wjGCxDmveo="
      },
      {
        "anchorContractHash": "cv-show-anchor-contract-v1:sha256-zD+sUaZI0otAlmwQg3KtkTWWK1d3tLpEzdmVfOdldfU=",
        "attentionContractHash": "cv-show-attention-contract-v1:sha256-5naBexW6QmPQI4Zl91RS3nv0sHG72Lx0UUEIUUpw920=",
        "entryId": "autobox",
        "entryProjectionHash": "cv-show-entry-projection-v1:sha256-7dvJvidpC1O5/9IzrDVxF3ZKZJMRr+lekLosmGFfAHI=",
        "narrationInputHash": "cv-show-narration-input-v1:sha256-zKo9rXu/DgjzJEak34ri0gwsr7cki8v1hLqyHx49Cv0=",
        "sourceCellIds": [
          "cv-show:narration:autobox",
          "cv-show:cue:autobox.open",
          "cv-show:cue:autobox.illustration-object:scroll",
          "cv-show:cue:autobox.illustration-object",
          "cv-show:cue:autobox.spinner:scroll",
          "cv-show:cue:autobox.spinner",
          "cv-show:cue:autobox.video-01:scroll",
          "cv-show:cue:autobox.video-01",
          "cv-show:cue:autobox.video-02:scroll",
          "cv-show:cue:autobox.video-02",
          "cv-show:cue:autobox.video-03:scroll",
          "cv-show:cue:autobox.video-03",
          "cv-show:cue:autobox.video-04:scroll",
          "cv-show:cue:autobox.video-04",
          "cv-show:cue:autobox.video-05:scroll",
          "cv-show:cue:autobox.video-05",
          "cv-show:cue:autobox.video-06:scroll",
          "cv-show:cue:autobox.video-06",
          "cv-show:cue:autobox.video-07:scroll",
          "cv-show:cue:autobox.video-07",
          "cv-show:cue:autobox.video-08:scroll",
          "cv-show:cue:autobox.video-08",
          "cv-show:cue:autobox.video-09:scroll",
          "cv-show:cue:autobox.video-09",
          "cv-show:audio-clip:autobox:01"
        ],
        "synthesisInputHash": "cv-show-synthesis-input-v1:sha256-NS8/0C8QmQIF885ZC1pTOM6SjbZw/Z7yjKP0BFzb9D4="
      },
      {
        "anchorContractHash": "cv-show-anchor-contract-v1:sha256-ZYB8fDbZ7+XNyMSx/0UVh8FDKi4uJklaAt9Qhn+KuzE=",
        "attentionContractHash": "cv-show-attention-contract-v1:sha256-i9Rmy10mUkogD3mB/vk5lXvVAYiedHGiwzWTSwS88qw=",
        "entryId": "complexscan",
        "entryProjectionHash": "cv-show-entry-projection-v1:sha256-078tjGgRq9PacvcHFw/CIj9AlfU0nP49RxAKfpyz5aw=",
        "narrationInputHash": "cv-show-narration-input-v1:sha256-rhyJ4LVfNnvCNFNEKii6VVj7xw8suzlkPUb0BygA5Rc=",
        "sourceCellIds": [
          "cv-show:narration:complexscan",
          "cv-show:cue:complexscan.open",
          "cv-show:cue:complexscan.line:scroll",
          "cv-show:cue:complexscan.line",
          "cv-show:cue:complexscan.illustration-lighting:scroll",
          "cv-show:cue:complexscan.illustration-lighting",
          "cv-show:cue:complexscan.video-01:scroll",
          "cv-show:cue:complexscan.video-01",
          "cv-show:cue:complexscan.video-02:scroll",
          "cv-show:cue:complexscan.video-02",
          "cv-show:cue:complexscan.delivery:scroll",
          "cv-show:cue:complexscan.delivery",
          "cv-show:cue:complexscan.boothbot-open:scroll",
          "cv-show:cue:complexscan.boothbot-open",
          "cv-show:cue:complexscan.illustration-warehouse:scroll",
          "cv-show:cue:complexscan.illustration-warehouse",
          "cv-show:cue:complexscan.boothbot-gallery:scroll",
          "cv-show:cue:complexscan.boothbot-gallery",
          "cv-show:cue:complexscan.boothbot-catalog-ready:scroll",
          "cv-show:cue:complexscan.boothbot-catalog-ready",
          "cv-show:audio-clip:complexscan:01"
        ],
        "synthesisInputHash": "cv-show-synthesis-input-v1:sha256-dVSounSl836U/c5KphgeRHPpYedRo1TmO8r9VrOIS2A="
      },
      {
        "anchorContractHash": "cv-show-anchor-contract-v1:sha256-rdBk+tzKL0YGtRc+FEFvWXiw+NlVf4F5OfSZxxmaIcM=",
        "attentionContractHash": "cv-show-attention-contract-v1:sha256-av7kaFwioVQDiXJAg0+d/auU0Huwg6cyUA4607mK70E=",
        "entryId": "photopizza",
        "entryProjectionHash": "cv-show-entry-projection-v1:sha256-zEMMWAyyHPyO7LrbSSWkQx7ZoXo/RTA8s86gPnFkF7A=",
        "narrationInputHash": "cv-show-narration-input-v1:sha256-q9rQV2coScSj990b6Lp1L4A7yuDd/OmXm0FH9b+zYE4=",
        "sourceCellIds": [
          "cv-show:narration:photopizza",
          "cv-show:cue:photopizza.open",
          "cv-show:cue:photopizza.origin:scroll",
          "cv-show:cue:photopizza.origin",
          "cv-show:cue:photopizza.illustration-panorama:scroll",
          "cv-show:cue:photopizza.illustration-panorama",
          "cv-show:cue:photopizza.megavisor-promo:scroll",
          "cv-show:cue:photopizza.megavisor-promo",
          "cv-show:cue:photopizza.illustration-capture-team:scroll",
          "cv-show:cue:photopizza.illustration-capture-team",
          "cv-show:cue:photopizza.page-open:scroll",
          "cv-show:cue:photopizza.page-open",
          "cv-show:cue:photopizza.video-01:scroll",
          "cv-show:cue:photopizza.video-01",
          "cv-show:cue:photopizza.video-02:scroll",
          "cv-show:cue:photopizza.video-02",
          "cv-show:cue:photopizza.illustration-portable-hardware:scroll",
          "cv-show:cue:photopizza.illustration-portable-hardware",
          "cv-show:cue:photopizza.mechanics:scroll",
          "cv-show:cue:photopizza.mechanics",
          "cv-show:cue:photopizza.illustration-controller:scroll",
          "cv-show:cue:photopizza.illustration-controller",
          "cv-show:cue:photopizza.controller:scroll",
          "cv-show:cue:photopizza.controller",
          "cv-show:cue:photopizza.video-03:scroll",
          "cv-show:cue:photopizza.video-03",
          "cv-show:cue:photopizza.video-04:scroll",
          "cv-show:cue:photopizza.video-04",
          "cv-show:cue:photopizza.video-05:scroll",
          "cv-show:cue:photopizza.video-05",
          "cv-show:cue:photopizza.spinner:scroll",
          "cv-show:cue:photopizza.spinner",
          "cv-show:audio-clip:photopizza:01"
        ],
        "synthesisInputHash": "cv-show-synthesis-input-v1:sha256-YkgrejvthJv0Z1viB3PfYvdff51xSAVceFJrwhJycS8="
      },
      {
        "anchorContractHash": "cv-show-anchor-contract-v1:sha256-ka9L2F5QmPRL6hOLwEoGI3NU5zejykdp6tv2XII1QzA=",
        "attentionContractHash": "cv-show-attention-contract-v1:sha256-112EvSMg9bl0EjRnEfQVLaiW0hIF9D9eld4BL+6pPtA=",
        "entryId": "finale",
        "entryProjectionHash": "cv-show-entry-projection-v1:sha256-HR7NCmR1QaqTDCEuRFzAdiJMjfFR4KeBqoh3XKlie0I=",
        "narrationInputHash": "cv-show-narration-input-v1:sha256-2Q3zKvxa+VHQ5CGdCOG5QAhghQrurpEeHRV+45jGYTs=",
        "sourceCellIds": [
          "cv-show:narration:finale",
          "cv-show:cue:finale.map",
          "cv-show:cue:finale.history:scroll",
          "cv-show:cue:finale.history",
          "cv-show:cue:finale.scale-route:scroll",
          "cv-show:cue:finale.scale-route",
          "cv-show:cue:finale.workspace:scroll",
          "cv-show:cue:finale.workspace",
          "cv-show:cue:finale.actions:scroll",
          "cv-show:cue:finale.actions",
          "cv-show:cue:finale.contacts:scroll",
          "cv-show:cue:finale.contacts",
          "cv-show:audio-clip:finale:01"
        ],
        "synthesisInputHash": "cv-show-synthesis-input-v1:sha256-Zw2Im3DkJU9Ilex/p1Wjr/ubM/jup79n0gGTaYftLK8="
      },
      {
        "anchorContractHash": "cv-show-anchor-contract-v1:sha256-50zwX8cQtElV6OtHomeC4JWGj98Qh4QIaP1V1jN+Lp8=",
        "attentionContractHash": "cv-show-attention-contract-v1:sha256-bIuRCKQ8ilDxqC3DRqYpYSITUy6birvAnbsIneSQhV4=",
        "entryId": "workspace-details",
        "entryProjectionHash": "cv-show-entry-projection-v1:sha256-9nZjpaC2pto0RHkJxg2H+d1Cwn8TSyB05YG3Fd/J5sU=",
        "narrationInputHash": "cv-show-narration-input-v1:sha256-0+GskdT+d9TrDSahaSvn5xtbQ2XJopUaTXWmkQ6Q3Ns=",
        "sourceCellIds": [
          "cv-show:narration:workspace-details",
          "cv-show:cue:workspace-details.flow-frame",
          "cv-show:cue:workspace-details.flow-route:scroll",
          "cv-show:cue:workspace-details.flow-route",
          "cv-show:cue:workspace-details.artifact:scroll",
          "cv-show:cue:workspace-details.artifact",
          "cv-show:cue:workspace-details.hosts:scroll",
          "cv-show:cue:workspace-details.hosts",
          "cv-show:audio-clip:workspace-details:01"
        ],
        "synthesisInputHash": "cv-show-synthesis-input-v1:sha256-WRpz7bjj0v98wSW86S75BoL89D38auqKBjsYDndfPbk="
      },
      {
        "anchorContractHash": "cv-show-anchor-contract-v1:sha256-wynZRFWp9JWcnYLGgI1RlVNUag6DazM6CA2sFNkoyhI=",
        "attentionContractHash": "cv-show-attention-contract-v1:sha256-whYfl80RajkiQbAdx1AjlQc3CSVvq/2aoIzdKn/a+Fs=",
        "entryId": "symbiote-ui-details",
        "entryProjectionHash": "cv-show-entry-projection-v1:sha256-cV18LVb9tii9eCq1VoTYZJ0mQ02dn79FjS/2eeMZuf4=",
        "narrationInputHash": "cv-show-narration-input-v1:sha256-szFDkgKGCCAfIhojrbMFXU6owfyGREz7bPgrSFjF+uM=",
        "sourceCellIds": [
          "cv-show:narration:symbiote-ui-details",
          "cv-show:cue:symbiote-ui-details.composition",
          "cv-show:cue:symbiote-ui-details.catalog:scroll",
          "cv-show:cue:symbiote-ui-details.catalog",
          "cv-show:cue:symbiote-ui-details.manifest:scroll",
          "cv-show:cue:symbiote-ui-details.manifest",
          "cv-show:cue:symbiote-ui-details.workspace-route:scroll",
          "cv-show:cue:symbiote-ui-details.workspace-route",
          "cv-show:audio-clip:symbiote-ui-details:01"
        ],
        "synthesisInputHash": "cv-show-synthesis-input-v1:sha256-tP7ynST9i9g4PYIJiqupjKeYVuG4jH+8iJVqEGIksJw="
      },
      {
        "anchorContractHash": "cv-show-anchor-contract-v1:sha256-AqFnLkNA/gDkWdlbcdjp+O+9gqMzZLdCSjWiJk3jq4I=",
        "attentionContractHash": "cv-show-attention-contract-v1:sha256-kyQ1czJy2MQgfutnh1VRL4G6e/cV86Y/Pg59QCsL4oA=",
        "entryId": "symbiote-engine-details",
        "entryProjectionHash": "cv-show-entry-projection-v1:sha256-58wFu/09W0jK/OhcitVCoh9+MWIZ1DkdgbLGc+62I/w=",
        "narrationInputHash": "cv-show-narration-input-v1:sha256-bG1UB0qMT+LAB1I19GM9mku8xzhfpItO+axQ0AVN0X0=",
        "sourceCellIds": [
          "cv-show:narration:symbiote-engine-details",
          "cv-show:cue:symbiote-engine-details.layers",
          "cv-show:cue:symbiote-engine-details.execution:scroll",
          "cv-show:cue:symbiote-engine-details.execution",
          "cv-show:cue:symbiote-engine-details.demo:scroll",
          "cv-show:cue:symbiote-engine-details.demo",
          "cv-show:audio-clip:symbiote-engine-details:01"
        ],
        "synthesisInputHash": "cv-show-synthesis-input-v1:sha256-FEeoxiDin2wo2JHigCbVN4ooRb08OaOF+vg4O9XvQCY="
      },
      {
        "anchorContractHash": "cv-show-anchor-contract-v1:sha256-FS+VJDwJFfYszGhc43+G0DVJjIS7d2uxq8juO5/U0Sw=",
        "attentionContractHash": "cv-show-attention-contract-v1:sha256-d4Wk6Fad/Y+1CaaDpub70YYX2pz/WnmYDdkDxM69giA=",
        "entryId": "agent-portal-details",
        "entryProjectionHash": "cv-show-entry-projection-v1:sha256-1WXy/sM2bc5rmnSAwk6ne+r785lL5cD57lA1QzUeLU8=",
        "narrationInputHash": "cv-show-narration-input-v1:sha256-cA0CivFNUC2/8RMMk0Q7iLhQcUJOMyBEehY0hP1bs3o=",
        "sourceCellIds": [
          "cv-show:narration:agent-portal-details",
          "cv-show:cue:agent-portal-details.gallery",
          "cv-show:cue:agent-portal-details.board:scroll",
          "cv-show:cue:agent-portal-details.board",
          "cv-show:cue:agent-portal-details.settings:scroll",
          "cv-show:cue:agent-portal-details.settings",
          "cv-show:cue:agent-portal-details.architecture:scroll",
          "cv-show:cue:agent-portal-details.architecture",
          "cv-show:cue:agent-portal-details.resource-groups:scroll",
          "cv-show:cue:agent-portal-details.resource-groups",
          "cv-show:audio-clip:agent-portal-details:01"
        ],
        "synthesisInputHash": "cv-show-synthesis-input-v1:sha256-JQqu3CwPmoXRseVanImG1hbg/RHe2FjiZvG6mWIeJgA="
      },
      {
        "anchorContractHash": "cv-show-anchor-contract-v1:sha256-HTqvv1jk/8ppdLSW21p4iDUvaVYwEhda+9B9DnJ3gWc=",
        "attentionContractHash": "cv-show-attention-contract-v1:sha256-Hs4mVGom+3PoWKS9U+izdbxkz3gUaA8wRhD8/ft+PmU=",
        "entryId": "video-studio-details",
        "entryProjectionHash": "cv-show-entry-projection-v1:sha256-98H+RszlDhMi9fSigcXj92etGM/kfcs7BSPbMZITDxU=",
        "narrationInputHash": "cv-show-narration-input-v1:sha256-3BwwEdNVvjnSCpy++Z/apvxxoYPCZbWkUZ2tIrHNxXg=",
        "sourceCellIds": [
          "cv-show:narration:video-studio-details",
          "cv-show:cue:video-studio-details.flow",
          "cv-show:cue:video-studio-details.route:scroll",
          "cv-show:cue:video-studio-details.route",
          "cv-show:cue:video-studio-details.demo:scroll",
          "cv-show:cue:video-studio-details.demo",
          "cv-show:audio-clip:video-studio-details:01"
        ],
        "synthesisInputHash": "cv-show-synthesis-input-v1:sha256-d5Sqqub52jEYXL+y3xqlVL5ByBVEbkhLN4reUnPIaPQ="
      },
      {
        "anchorContractHash": "cv-show-anchor-contract-v1:sha256-GGIR5NDLFEwyH4oP4SGXRxlvLm2IzKzcUI8HHVoD8ro=",
        "attentionContractHash": "cv-show-attention-contract-v1:sha256-ovIXSDsC0c8sQqYCyGoBRfh9socR47mYsIi80MlZQWg=",
        "entryId": "maximo-workbench-details",
        "entryProjectionHash": "cv-show-entry-projection-v1:sha256-RXl/LXbnZsz9qcXxMcSgRAz5B2x7uYTVNTXCA0ZfaQk=",
        "narrationInputHash": "cv-show-narration-input-v1:sha256-I6KngwFvqUvNhMKsWmRhHRUIT0FPmZ4D4n9o7wywJqs=",
        "sourceCellIds": [
          "cv-show:narration:maximo-workbench-details",
          "cv-show:cue:maximo-details.work-order",
          "cv-show:cue:maximo-details.asset:scroll",
          "cv-show:cue:maximo-details.asset",
          "cv-show:cue:maximo-details.actions:scroll",
          "cv-show:cue:maximo-details.actions",
          "cv-show:cue:maximo-details.demo-1:scroll",
          "cv-show:cue:maximo-details.demo-1",
          "cv-show:cue:maximo-details.demo-xr:scroll",
          "cv-show:cue:maximo-details.demo-xr",
          "cv-show:audio-clip:maximo-workbench-details:01"
        ],
        "synthesisInputHash": "cv-show-synthesis-input-v1:sha256-eMedv1lcramvJ5rKvVw4KLokf3/uHlXnuHEsFamkfic="
      },
      {
        "anchorContractHash": "cv-show-anchor-contract-v1:sha256-vb7+jCe9xozucC5sy+XueN3RHFVf0I5HZ61bpVX8V98=",
        "attentionContractHash": "cv-show-attention-contract-v1:sha256-But1VG2MD44GGzgBqWekxHvL6rjvCwjfVqtQMwLzaWY=",
        "entryId": "agent-pool-details",
        "entryProjectionHash": "cv-show-entry-projection-v1:sha256-VzWR+JGOHbdXJ0SfzSjc7Q+6EYlOPUWmfQ6Hma6lio8=",
        "narrationInputHash": "cv-show-narration-input-v1:sha256-aRdam/AcgMIVFfn5F+7jAoZJrhkdX61Z6U9fY98W0wY=",
        "sourceCellIds": [
          "cv-show:narration:agent-pool-details",
          "cv-show:cue:agent-pool-details.runtime",
          "cv-show:cue:agent-pool-details.work:scroll",
          "cv-show:cue:agent-pool-details.work",
          "cv-show:cue:agent-pool-details.review:scroll",
          "cv-show:cue:agent-pool-details.review",
          "cv-show:cue:agent-pool-details.result:scroll",
          "cv-show:cue:agent-pool-details.result",
          "cv-show:audio-clip:agent-pool-details:01"
        ],
        "synthesisInputHash": "cv-show-synthesis-input-v1:sha256-x5AsSMEm8OgPVUDFKnd1D7YOj5MJh+scvNzKRob/rao="
      },
      {
        "anchorContractHash": "cv-show-anchor-contract-v1:sha256-04zHxYD7/Net9HZNWc0qTR+X9tYeYvYguUIVcFGbhL0=",
        "attentionContractHash": "cv-show-attention-contract-v1:sha256-899Sdhy3mayybCxX4wR6HKMt0b4uNDPQl/AzrvpnP/U=",
        "entryId": "project-graph-details",
        "entryProjectionHash": "cv-show-entry-projection-v1:sha256-d/MQFBidanRU2gqGpMAHaRfQY/P4TxJ7ZpDbtQoaiqs=",
        "narrationInputHash": "cv-show-narration-input-v1:sha256-kLikhFYOXjIN7lXfKEhiwZ/zvUuvGxPE647iP74m4KE=",
        "sourceCellIds": [
          "cv-show:narration:project-graph-details",
          "cv-show:cue:project-graph-details.root",
          "cv-show:cue:project-graph-details.skeleton:scroll",
          "cv-show:cue:project-graph-details.skeleton",
          "cv-show:cue:project-graph-details.fact:scroll",
          "cv-show:cue:project-graph-details.fact",
          "cv-show:cue:project-graph-details.focus:scroll",
          "cv-show:cue:project-graph-details.focus",
          "cv-show:audio-clip:project-graph-details:01"
        ],
        "synthesisInputHash": "cv-show-synthesis-input-v1:sha256-CBnTaKdRmf5T9ATld3K/KEMDJPe6d1YtPWPEfVM519o="
      },
      {
        "anchorContractHash": "cv-show-anchor-contract-v1:sha256-ut/GU6jLroudiLGplaf7eNx7qEvXtDcwlscu3IpsQ+Q=",
        "attentionContractHash": "cv-show-attention-contract-v1:sha256-CD9yb24P9Z4e0i7nlxRZ/G6qdMKlMnr3cko2ufU8aQk=",
        "entryId": "lifecycle-platform-details",
        "entryProjectionHash": "cv-show-entry-projection-v1:sha256-mGC12T1bImQeEg49fhbFCNRFXd+QyfRPcZggs3QuRTI=",
        "narrationInputHash": "cv-show-narration-input-v1:sha256-vulvX1OjIRTJi9ONkjNKnPbqcWNhAFchetqPBpqpniU=",
        "sourceCellIds": [
          "cv-show:narration:lifecycle-platform-details",
          "cv-show:cue:lifecycle-details.product",
          "cv-show:cue:lifecycle-details.runtime:scroll",
          "cv-show:cue:lifecycle-details.runtime",
          "cv-show:cue:lifecycle-details.delivery:scroll",
          "cv-show:cue:lifecycle-details.delivery",
          "cv-show:cue:lifecycle-details.route:scroll",
          "cv-show:cue:lifecycle-details.route",
          "cv-show:cue:lifecycle-details.twin:scroll",
          "cv-show:cue:lifecycle-details.twin",
          "cv-show:audio-clip:lifecycle-platform-details:01"
        ],
        "synthesisInputHash": "cv-show-synthesis-input-v1:sha256-B4uOGjtpNr8ByO8ls/uLfcdX5MwA/vaY1F9q77ry44U="
      },
      {
        "anchorContractHash": "cv-show-anchor-contract-v1:sha256-EUzPV+vL6zAjbUgqQ/2n39BGaI8XCSb3ZHZenz/Aoko=",
        "attentionContractHash": "cv-show-attention-contract-v1:sha256-MuDzvffrqFa9JCuELzHmb3KhB3YKglj7RTfWSmF3xwI=",
        "entryId": "mobile-smm-details",
        "entryProjectionHash": "cv-show-entry-projection-v1:sha256-hgigxAKVY/cS7FgDm/RB0xj6afSukd0y9DQ5zDN1DIo=",
        "narrationInputHash": "cv-show-narration-input-v1:sha256-f1hIr4M0XBVG7XNOKeHrJAQn4VFp2EUi9zJsarjL4dA=",
        "sourceCellIds": [
          "cv-show:narration:mobile-smm-details",
          "cv-show:cue:mobile-smm-details.gallery",
          "cv-show:cue:mobile-smm-details.schedule:scroll",
          "cv-show:cue:mobile-smm-details.schedule",
          "cv-show:cue:mobile-smm-details.queue:scroll",
          "cv-show:cue:mobile-smm-details.queue",
          "cv-show:cue:mobile-smm-details.ui-change:scroll",
          "cv-show:cue:mobile-smm-details.ui-change",
          "cv-show:cue:mobile-smm-details.draft:scroll",
          "cv-show:cue:mobile-smm-details.draft",
          "cv-show:cue:mobile-smm-details.approval:scroll",
          "cv-show:cue:mobile-smm-details.approval",
          "cv-show:audio-clip:mobile-smm-details:01"
        ],
        "synthesisInputHash": "cv-show-synthesis-input-v1:sha256-MXZW+aqYNojEEH7lfhWVDuXVueKlKwtARhHnX/cST5o="
      },
      {
        "anchorContractHash": "cv-show-anchor-contract-v1:sha256-FLswUr3jroK2TlcaU8RETHgavPETrOFyXz/0zxo/5f8=",
        "attentionContractHash": "cv-show-attention-contract-v1:sha256-n+00zZxJ3k2ftGh/oGtcr/9/J0cl1DV4Qk6aql8Uemo=",
        "entryId": "f360-details",
        "entryProjectionHash": "cv-show-entry-projection-v1:sha256-wee3mGnzgKDa1gNvgEFk6kkKLa0L+X0nVwZRtMsqeyk=",
        "narrationInputHash": "cv-show-narration-input-v1:sha256-Kd3mjaquAnS49it6mYsel9nNhuSvJ2VwERqzART4NLs=",
        "sourceCellIds": [
          "cv-show:narration:f360-details",
          "cv-show:cue:f360-details.path",
          "cv-show:cue:f360-details.result-one:scroll",
          "cv-show:cue:f360-details.result-one",
          "cv-show:cue:f360-details.period:scroll",
          "cv-show:cue:f360-details.period",
          "cv-show:audio-clip:f360-details:01"
        ],
        "synthesisInputHash": "cv-show-synthesis-input-v1:sha256-uMYMBCQrUNq1PjS1NUcklUpBgj8R4gk18z0juZms0IU="
      },
      {
        "anchorContractHash": "cv-show-anchor-contract-v1:sha256-SfethfxkdWJplTiNwQPQfXxyi/R635F2liXiK/ncfRQ=",
        "attentionContractHash": "cv-show-attention-contract-v1:sha256-EFMF1cD/C2Vdk/2jqrl3EApmLc5BPkNCeOs9DKJU8Co=",
        "entryId": "autobox-details",
        "entryProjectionHash": "cv-show-entry-projection-v1:sha256-n27xu5Ru564ZVIzjB7RrbWP5U/7UeAiDUVR7+qFXjUA=",
        "narrationInputHash": "cv-show-narration-input-v1:sha256-4lr+LnH/rwSVkJZ7O3+QPYD2iNOO9RA6AOeSlvvnfAM=",
        "sourceCellIds": [
          "cv-show:narration:autobox-details",
          "cv-show:cue:autobox-details.working-system",
          "cv-show:cue:autobox-details.working-route:scroll",
          "cv-show:cue:autobox-details.working-route",
          "cv-show:cue:autobox-details.video:scroll",
          "cv-show:cue:autobox-details.video",
          "cv-show:cue:autobox-details.bronze:scroll",
          "cv-show:cue:autobox-details.bronze",
          "cv-show:audio-clip:autobox-details:01"
        ],
        "synthesisInputHash": "cv-show-synthesis-input-v1:sha256-bHMkOS5U/6OLjjdVIYyDkkhGMkVMCigLTDqJV7lRoRk="
      },
      {
        "anchorContractHash": "cv-show-anchor-contract-v1:sha256-LNYDLP2BrYMWwRgWEkGvZ644NhAtwu98ctv9O360sug=",
        "attentionContractHash": "cv-show-attention-contract-v1:sha256-D6jUWjPnVd/LsYJ+mdNzn7kBxWfo6sOYbNTT2YgwrvM=",
        "entryId": "complexscan-details",
        "entryProjectionHash": "cv-show-entry-projection-v1:sha256-W5OZDl7Al/5ef+tJ6s9XV9jSZQPmgET9jLBF9kaOX4k=",
        "narrationInputHash": "cv-show-narration-input-v1:sha256-X3QmfQyYZAGvXb6ryUPLHN65BJQxFDEFevQwzn+DDwA=",
        "sourceCellIds": [
          "cv-show:narration:complexscan-details",
          "cv-show:cue:complexscan-details.platform",
          "cv-show:cue:complexscan-details.light:scroll",
          "cv-show:cue:complexscan-details.light",
          "cv-show:cue:complexscan-details.gallery:scroll",
          "cv-show:cue:complexscan-details.gallery",
          "cv-show:cue:complexscan-details.autobox:scroll",
          "cv-show:cue:complexscan-details.autobox",
          "cv-show:audio-clip:complexscan-details:01"
        ],
        "synthesisInputHash": "cv-show-synthesis-input-v1:sha256-t0XuJkZJfrFDOpcETVCjzn/wZigDzEwdKYvcPBv4CVQ="
      },
      {
        "anchorContractHash": "cv-show-anchor-contract-v1:sha256-3wsztHtvr3d0s1WyjWea8m0s39KLf/vCt+rvslrAl6M=",
        "attentionContractHash": "cv-show-attention-contract-v1:sha256-ZEc6vZeHt6obZ1ongAFs+Q9MqkR225knA68PJs/lMB8=",
        "entryId": "photopizza-details",
        "entryProjectionHash": "cv-show-entry-projection-v1:sha256-Ze3InWq+YuFNrHTjONzf4yV5SrcIu4dq8WLVcoNN65g=",
        "narrationInputHash": "cv-show-narration-input-v1:sha256-3Bm6He/hBCtIYbEtaJ+t+QZa3OfkgCVfTjMHKTiJ1AY=",
        "sourceCellIds": [
          "cv-show:narration:photopizza-details",
          "cv-show:cue:photopizza-details.origin",
          "cv-show:cue:photopizza-details.attribution:scroll",
          "cv-show:cue:photopizza-details.attribution",
          "cv-show:cue:photopizza-details.documentation:scroll",
          "cv-show:cue:photopizza-details.documentation",
          "cv-show:cue:photopizza-details.media:scroll",
          "cv-show:cue:photopizza-details.media",
          "cv-show:audio-clip:photopizza-details:01"
        ],
        "synthesisInputHash": "cv-show-synthesis-input-v1:sha256-iIeaM4QMx3ev9k5HLtQyzGTo9t2S58Vcdxuh3Jc/wig="
      }
    ],
    "hash": "cv-show-audio-provenance-v1:sha256-GBdmk54byuR0RlMWE+MovsviIEPXQ1sQ7Mxa2OimXFk=",
    "schemaVersion": "cv-show-audio-provenance-v1",
    "synthesisPolicyHash": "cv-show-synthesis-policy-v1:sha256-tmPYbXui+VSD22zqx0k1SGrZoagN9dmfs14QMmm/g2k=",
    "voiceIdentityHash": "cv-show-voice-identity-v1:sha256-hZR4zGbcS+1kKMC1Pado/SUj4i8PhLUSveMGP6Ox12E="
  },
  "artifactTreeHash": "cv-show-audio-artifact-tree-v1:cb1ed716e3b856bf99e9b20558a3044890f888f79454dbc96236ee781620de0f",
  "entryReleaseIds": [
    "cv-show-audio-entry-release-v1:7954166ef9c9b0fb737219d0b2fb725a2869ae35995dc6ab50f35e96f5a74815",
    "cv-show-audio-entry-release-v1:661e20b9f3e1f0f3fcb95a47a06dec14114d211dbeadd97c690cc0b36669c8b0",
    "cv-show-audio-entry-release-v1:17b9cdab6cdf7d1f4d5ee9d87d1e6a0fd068f751e6cbf32b54a17910b96822f0",
    "cv-show-audio-entry-release-v1:bc34267ae683ab8b94eb6265addbdf2cdf52f358ef2a52e32e10b7c60cb618fb",
    "cv-show-audio-entry-release-v1:f98d443ffd3573a6afbcd6e0c961a19ed4ac48075019731ceb107d569ec1c513",
    "cv-show-audio-entry-release-v1:d1ffa145d0804c9c318ba443e5b870e6668735f7b5baf26598ed905cc0eb20ef",
    "cv-show-audio-entry-release-v1:513ed550b28f23416d7ce7d14ad6cf9bad3b3675794811d347f30168c7b17dfd",
    "cv-show-audio-entry-release-v1:f4d5e99c71d68d2eeec9d19b3fff9a2accc345c564f69d2deab37ad256f25279",
    "cv-show-audio-entry-release-v1:6dfd31a21fcf6d56975009ec1e0a822b82103a1ef39fba64c2a8bf999cdb4df6",
    "cv-show-audio-entry-release-v1:b232dc1d3732bf086112ac5246d34d918738f408ed9dd06a48fe2b4790b8ff82",
    "cv-show-audio-entry-release-v1:a4dfd98d9803c89b13bb07de5d88692983416abfead112646ed54b528a9e1b25",
    "cv-show-audio-entry-release-v1:688153f135c08657dd4da6832c54ae56a3cfa7e547cb37ea1aa016ad0329cddf",
    "cv-show-audio-entry-release-v1:beeffd7f861574f49288512258ad1a166419b13435d0e18fbf22f51b6c06883b",
    "cv-show-audio-entry-release-v1:c3edb31414bd3af0fd2524bed90cefad952f776a077f42c8989bfeb7f65b7812",
    "cv-show-audio-entry-release-v1:62e73fb8949cd4a5bafa2a60d16b2c9cb5f784e873ac775f110158f247ce6056",
    "cv-show-audio-entry-release-v1:319d97a333f7143494e4ff75a109fc976807a1a576b27e7d527051840875b05f",
    "cv-show-audio-entry-release-v1:a32ca34358e61c487eb018b4b68e44248b084521e4f5b32ca66186ea7d0486be",
    "cv-show-audio-entry-release-v1:c063c8e2836ed4703e0cfaba385c5f5ea34fe2e5f67274dd94db5e2faf3d1360",
    "cv-show-audio-entry-release-v1:c2608348f7118a4fc82af6fbbe6e555d69f685794b0865b38ba39d749be105f0",
    "cv-show-audio-entry-release-v1:d8f6c2f415af491380ebb995f2ff1ccdb2147bef4a4ff3730cf087958fca0f29",
    "cv-show-audio-entry-release-v1:54221116ac10d48d6f5de4d4dceb6c581928b86d6e656ad9c15a3746f1b90f9f",
    "cv-show-audio-entry-release-v1:af71f9417b3bbbb6e0da785015472630d904a0522c0e770e4662a7f9d07341ae",
    "cv-show-audio-entry-release-v1:cb1688afcdc22a310f6f27ec384ebd05d22b64302e1d0973a4118e5e61e86a6e",
    "cv-show-audio-entry-release-v1:141965f21c85f2d4dd5881a6209fb42fc6c7c9db0db95d28c8dee59fff7c583a",
    "cv-show-audio-entry-release-v1:bb91d71f76da8a34ecba4346adac9fc317aeaa5ff9f783d5535b97c1c5c8414a",
    "cv-show-audio-entry-release-v1:4c533284ee6edc811f49384a2362f4f73eaae2dd750496ae020d497abcb0f69c",
    "cv-show-audio-entry-release-v1:40cfdcdd041fb2c6c8179ef9299bd159116117c83fc33666f5b74dfecde2e3bf",
    "cv-show-audio-entry-release-v1:ed12b4f6bbb5b1f4d9337f932d1fcae011d5a6c98eb85ac11613b066bc3df41e",
    "cv-show-audio-entry-release-v1:7ec1acb66734f166ab364964ccfba710c50c222d745668fc2b92e8727a6d3fd5",
    "cv-show-audio-entry-release-v1:df464cd8181ff0f3c6b2cf1db42507835e74c3137b38460a898503fdaaf059d8"
  ],
  "manifests": {
    "alignment": {
      "model": "large-v3-turbo",
      "path": "alignment/large-v3-turbo/f80297f608f75d47/manifest.json",
      "sha256": "e2c2f2d5a6d0f0e7e20661a06d55764861e43c5b620468b0fb1b1ef5e14db691",
      "size": 3834020
    },
    "audio": {
      "path": "manifest.json",
      "sha256": "3a83687d5259a6792d66df8ca8e1435cb245855d933af13c5d683c35eba4ab5f",
      "size": 80749
    },
    "directory": "cb1ed716e3b856bf99e9b20558a3044890f888f79454dbc96236ee781620de0f",
    "locale": "ru",
    "voice": "barzana-2"
  },
  "mediaCollectionIdentity": {
    "collectionId": "cv-show:34c3d40c1c53cd320362aff9888c1727c977b9b3c7dcfb0d3cc73683bcf29af9",
    "identity": "cv-show-authoring-media-collection-v1:sha256-TrsBvzt+Tu+NyqS/8aIFQeKDdRN6WbtEcx+/lbegGyQ=",
    "manifestHash": "cv-show-media-manifest-v1:sha256-/kqDiyeUMuC/S32LalHRYOB8eJa8XhSIVTCQo8qE/Bc=",
    "schemaVersion": "workspace-presentation-media-collection-v1"
  },
  "planId": "cv-show-audio-release-plan-v1:ef31b52c43ee792fb3fbd6de2a16c5c321708329f75111e16160e153afa592b3",
  "predecessorReleaseId": "cv-show-audio-release-v1:f5d91565551ba2d587245155f2b3bbb340ece17c55e9f6386aae7300f4f607f4",
  "profiles": {
    "alignerContractHash": "cv-show-aligner-contract-v1:sha256-WqPoIYWG+cGu1rccIYRUR/xoDVPRH+5wau/SDrzOuwQ=",
    "asrProfileHash": "cv-show-asr-profile-v1:sha256-LbWAitNz77QEwRGNo8QCR0FBI9KJw9bWz6jDOxDUsDw=",
    "synthesisPolicyHash": "cv-show-synthesis-policy-v1:sha256-tmPYbXui+VSD22zqx0k1SGrZoagN9dmfs14QMmm/g2k=",
    "voiceIdentityHash": "cv-show-voice-identity-v1:sha256-hZR4zGbcS+1kKMC1Pado/SUj4i8PhLUSveMGP6Ox12E="
  },
  "project": {
    "authoringProjectHash": "workspace-presentation-authoring-project-v2:sha256-xMw6dAcVjlHz7cS7gB88oqG0m+x8CjSvl84phSeX8zs=",
    "revision": 121
  },
  "releaseId": "cv-show-audio-release-v1:3d69d50fe49a5c3a635c770ddbf5127ca317bfddc9cede3ae7aa8ec8e9d61243",
  "schemaVersion": "cv-show-audio-release-v1",
  "verificationHash": "cv-show-audio-release-verification-v1:21e49e0f715f35a06293f32b58ce18b1b13619187d6d0c7aa3ea741897249458"
}
/* CV_SHOW_AUDIO_RELEASE_INPUT:END */
);

function cvShowMetadata(project) {
  const value = project.script.metadata?.cvShow;
  if (!value?.entries || !value?.directives) {
    throw new TypeError('CV Show presentation project metadata is invalid');
  }
  return value;
}

function directiveMetadataForTurn(project, entryId) {
  const cvShow = cvShowMetadata(project);
  const directives = cvShow.directives;
  const sourceOrder = cvShow.slice?.sourceCellIds;
  const cells = sourceOrder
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
  const cell = project.cells.find(({ id }) => id === cellId);
  const value = cvShowMetadata(project).directives[cellId];
  if (!cell || !value) throw new TypeError(`Unknown CV Show directive cell: ${cellId}`);
  const refinements = structuredClone(value.refinements || {});
  const annotation = cell.cue.kind === 'annotation' ? cell.cue.annotation : null;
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
  const project = validatePresentationAuthoringProject(projectInput);
  return freezeDeep(Object.fromEntries(
    Object.keys(cvShowMetadata(project).entries).map((entryId) => {
      const directives = directiveMetadataForTurn(project, entryId);
      const setup = directives.find(([cellId]) => (
        project.cells.find(({ id }) => id === cellId)?.timing.at.anchor === 'turn-start'
      ));
      const speech = Object.fromEntries(directives
        .filter(([cellId]) => (
          project.cells.find(({ id }) => id === cellId)?.timing.at.anchor === 'speech'
        ))
        .map(([cellId]) => {
          const cell = project.cells.find(({ id }) => id === cellId);
          return [directiveId(cellId), { quote: cell.timing.at.quote, leadMs: cell.timing.leadMs }];
        }));
      return [entryId, { setup: setup ? directiveId(setup[0]) : '', speech }];
    }),
  ));
}

export function projectCvShowStory(projectInput) {
  const project = validatePresentationAuthoringProject(projectInput);
  const timeline = createPresentationAuthoringTimelineProjection(project);
  const cvShow = cvShowMetadata(project);
  const entries = timeline.turns.map((turn) => {
    const value = cvShow.entries[turn.id];
    if (!value) throw new TypeError(`Unknown CV Show entry: ${turn.id}`);
    const parent = turn.replyTo || (cvShow.slice?.turnId === turn.id ? cvShow.slice.parent : null);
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
  const scenes = entries.filter((entry) => !entry.sceneId);
  const branches = Object.fromEntries(entries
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
  });
}

const validatedProjectCache = new WeakMap();

export function projectCvShowDirective(projectCell, projectInput) {
  let project = validatedProjectCache.get(projectInput);
  if (!project) {
    project = validatePresentationAuthoringProject(projectInput);
    validatedProjectCache.set(projectInput, project);
  }
  const cellId = projectCell.id.endsWith(':scroll')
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
