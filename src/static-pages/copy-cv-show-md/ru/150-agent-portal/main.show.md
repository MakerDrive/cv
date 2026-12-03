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
@audio ../../../copy-cv-show-audio/barzana-2/906e883775305963eba352b17989da37332df32fa1e7c4ef40baa86b87480d91/clips/15-short-agent-portal-06de1ea925bc.mp3
@align ../../../copy-cv-show-audio/barzana-2/906e883775305963eba352b17989da37332df32fa1e7c4ef40baa86b87480d91/aligned/15-short-agent-portal.json

<!-- @go projects/agent-portal -->Когда я начинал Agent Portal, подходящего решения для оркестрации разных агентных харнесов в одном процессе ещё не было.
Так появился открытый проект — «харнес над харнесами», объединяющий Project Graph, Agent Pool и долговременную память в <!-- @show article.agent-portal.workspace -->единый рабочий контур.
В центре системы — <!-- @select article.agent-portal.kanban-board text:"исполняемая канбан-доска" -->исполняемый канбан:<!-- /select --> каждая колонка связана со своим агентом, моделью, скиллами и харнесом.
По мере выполнения задачи система автоматически переключает исполнителей и гибко задействует доступные подписки.
На этой <!-- @show media/agent-portal/image/process-illustration -->схеме показан весь цикл — изолированная ветка кода, проверка другим агентом и <!-- @mark article.agent-portal.human-decision marker:oval series:agent-portal-hitl -->передача человеку при спорном вопросе.
А в <!-- @do media/agent-portal/ims/gallery click final:3 hold:1000 frames:1,2,3 mode:short-muted-montage safe:agent-portal-three-frame-gallery-sequence -->галерее интерфейса видны реальные экраны портала: настройка ресурсов, колонки и движение карточек.
Постепенно портал переходит в формат конфигурации Symbiote Workspace.
