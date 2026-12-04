---
id: agent-portal
lang: en-US
showmd: v1
speechWait: explicit
title: Agent Portal
period: 2025–2026
projectId: projects/agent-portal
chat: Showing Agent Portal: the executable kanban, resource groups, and a gallery of the live interface.
---

## [agent-portal | mode=read] Agent Portal
@audio ../../../copy-cv-show-audio/barzana-2/28b1d465f2584e03ca35ce9b026f2f3c9fe87623d60b7e925a1a5272cad81e80/clips/15-short-agent-portal-c7a441a86e48.opus
@align ../../../copy-cv-show-audio/barzana-2/28b1d465f2584e03ca35ce9b026f2f3c9fe87623d60b7e925a1a5272cad81e80/aligned/15-short-agent-portal.json

<!-- @go projects/agent-portal -->When I started Agent Portal, there was no suitable solution yet for orchestrating different agent harnesses in a single process.
That's how the open project appeared: a "harness over harnesses" that combines Project Graph, Agent Pool, and long-term memory into <!-- @show article.agent-portal.workspace -->a single working loop.
At the center of the system is an <!-- @select article.agent-portal.kanban-board text:"executable kanban board" -->executable kanban:<!-- /select --> every column is tied to its own agent, model, skills, and harness.
As a task moves forward, the system switches executors automatically and makes flexible use of the available subscriptions.
This <!-- @show media/agent-portal/image/process-illustration -->diagram shows the whole cycle: an isolated code branch, review by another agent, and <!-- @select article.agent-portal.human-decision text:"A conflict returns the card to a human decision" -->handoff to a person when something is in dispute.<!-- /select -->
And in the <!-- @do media/agent-portal/ims/gallery click final:3 hold:1000 frames:1,2,3 mode:short-muted-montage safe:agent-portal-three-frame-gallery-sequence -->interface gallery you can see real screens of the portal: resource setup, columns, and cards moving.
Gradually the portal is moving to the format of a Symbiote Workspace configuration.
