---
id: ai-infrastructure
lang: en-US
showmd: v1
speechWait: explicit
title: AI infrastructure
period: Applied AI
chat: Showing the options for placing AI infrastructure: local, on-premise, and in the cloud.
---

## [ai-infrastructure | mode=read] AI infrastructure
@audio ../../../copy-cv-show-audio/barzana-2/28b1d465f2584e03ca35ce9b026f2f3c9fe87623d60b7e925a1a5272cad81e80/clips/05-short-ai-infrastructure-7de9be1cb683.opus
@align ../../../copy-cv-show-audio/barzana-2/28b1d465f2584e03ca35ce9b026f2f3c9fe87623d60b7e925a1a5272cad81e80/aligned/05-short-ai-infrastructure.json

<!-- @go directions/ai-infrastructure -->AI doesn't always need huge servers.
The <!-- @show article.ai-infrastructure.diagram -->diagram shows different placement options: sometimes a single computer with a local model is enough, while other tasks call for the cloud, a hybrid setup, or your own cluster.
I <!-- @select article.ai-infrastructure.practice text:"Choose placement based on the workload, budget, and rules for the data" -->design this kind of infrastructure around specific tasks, budget, and data requirements.<!-- /select -->
For example, confidential documents stay inside the company, and external models are connected only where the rules allow it and it's really needed.
As a result, you control where services run, who has access, what you can observe, and where the boundaries for data transfer lie.
