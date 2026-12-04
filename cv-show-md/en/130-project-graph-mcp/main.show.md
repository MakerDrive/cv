---
id: project-graph-mcp
lang: en-US
showmd: v1
speechWait: explicit
title: Project Graph MCP
period: 2025–2026
projectId: projects/project-graph-mcp
chat: Showing Project Graph MCP, a compact map of a codebase and compressed context for agents.
---

## [project-graph-mcp | mode=read] Project Graph MCP
@audio ../../../copy-cv-show-audio/barzana-2/28b1d465f2584e03ca35ce9b026f2f3c9fe87623d60b7e925a1a5272cad81e80/clips/13-short-project-graph-mcp-3887af6104b6.opus
@align ../../../copy-cv-show-audio/barzana-2/28b1d465f2584e03ca35ce9b026f2f3c9fe87623d60b7e925a1a5272cad81e80/aligned/13-short-project-graph-mcp.json

<!-- @go projects/project-graph-mcp -->When working with large codebases, AI agents spend an enormous number of tokens just reading source code.
To solve this problem I <!-- @show article.project-graph-mcp.repository-root -->built Project Graph, an open MCP server that creates a compact map of a project, its components, and dependencies.
The <!-- @show media/project-graph-mcp/image/process-illustration -->illustration shows how, instead of loading the whole repository, <!-- @select article.project-graph-mcp.compact-context text:"compact structured context for engineering agents" -->the agent gets only the area it needs,<!-- /select --> its connections, and structured documentation.
And in a special compact mode it can <!-- @select article.project-graph-mcp.focus-zone text:"10-50x context reduction for structural project data" -->read and edit compressed code, saving a lot of context while keeping the big picture.<!-- /select -->
