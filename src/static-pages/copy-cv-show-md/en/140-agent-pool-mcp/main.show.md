---
id: agent-pool-mcp
lang: en-US
showmd: v1
speechWait: explicit
title: Agent Pool MCP
period: 2025–2026
projectId: projects/agent-pool-mcp
chat: Showing Agent Pool MCP: distributing tasks between agents and models, and cross-model review.
---

## [agent-pool-mcp | mode=read] Agent Pool MCP
@audio ../../../copy-cv-show-audio/barzana-2/28b1d465f2584e03ca35ce9b026f2f3c9fe87623d60b7e925a1a5272cad81e80/clips/14-short-agent-pool-mcp-50defb066645.opus
@align ../../../copy-cv-show-audio/barzana-2/28b1d465f2584e03ca35ce9b026f2f3c9fe87623d60b7e925a1a5272cad81e80/aligned/14-short-agent-pool-mcp.json

<!-- @go projects/agent-pool-mcp -->When several different models and subscriptions are involved at once, managing them by hand quickly becomes impossible.
<!-- @show article.agent-pool-mcp.intro -->Agent Pool MCP is an independent execution layer that distributes tasks between agents based on the available models, accounts, and limits.
This <!-- @show media/agent-pool-mcp/image/process-illustration -->diagram shows the logic of the pool: the system starts background workers, tracks the state of processes, and lets you separate execution from <!-- @select article.agent-pool-mcp.review-branch text:"Cross-model consensus" -->independent cross-model review.<!-- /select --> As a result, strong models focus on <!-- @mark article.agent-pool-mcp.result marker:underline series:agent-pool-result -->decisions while fast ones take on the routine, and the same pool becomes the execution foundation for Agent Portal.
