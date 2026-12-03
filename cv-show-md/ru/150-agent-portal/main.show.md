---
id: agent-portal
lang: ru-RU
showmd: v1
speechWait: explicit
title: Agent Portal
period: 2025–2026
projectId: projects/agent-portal
chat: Показываю Agent Portal: исполняемый канбан, группы ресурсов и галерею живого интерфейса.
---

## [agent-portal | mode=read] Agent Portal
@audio ../../../copy-cv-show-audio/barzana-2/9ac42f6cad7aaa9f4a9e650b32223dbc960025e6f67dd11a77284e28cb28a589/clips/15-short-agent-portal-70feed65be95.opus
@align ../../../copy-cv-show-audio/barzana-2/9ac42f6cad7aaa9f4a9e650b32223dbc960025e6f67dd11a77284e28cb28a589/aligned/15-short-agent-portal.json

<!-- @go projects/agent-portal -->Когда я начинал Agent Portal, подходящего решения для оркестрации разных агентных харнесов в одном процессе ещё не было.
Так появился открытый проект — «харнес над харнесами», объединяющий Project Graph, Agent Pool и долговременную память в <!-- @show article.agent-portal.workspace -->единый рабочий контур.
В центре системы — <!-- @select article.agent-portal.kanban-board text:"исполняемая канбан-доска" -->исполняемый канбан:<!-- /select --> каждая колонка связана со своим агентом, моделью, скиллами и харнесом.
По мере выполнения задачи система автоматически переключает исполнителей и гибко задействует доступные подписки.
На этой <!-- @show media/agent-portal/image/process-illustration -->схеме показан весь цикл — изолированная ветка кода, проверка другим агентом и <!-- @mark article.agent-portal.human-decision marker:oval series:agent-portal-hitl -->передача человеку при спорном вопросе.
А в <!-- @do media/agent-portal/ims/gallery click final:3 hold:1000 frames:1,2,3 mode:short-muted-montage safe:agent-portal-three-frame-gallery-sequence -->галерее интерфейса видны реальные экраны портала: настройка ресурсов, колонки и движение карточек.
Постепенно портал переходит в формат конфигурации Symbiote Workspace.
