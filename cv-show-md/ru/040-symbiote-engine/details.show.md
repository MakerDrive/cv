---
id: symbiote-engine-details
lang: ru-RU
showmd: v1
chat: Подробная ветка: Symbiote Engine.
---

## [symbiote-engine-details | mode=read] symbiote-engine-details
@audio ../../../copy-cv-show-audio/barzana-2/28e4b6f981c84e043c5bcdac434df78016e91cd38305cf80961a1e6eb8ad5bcd/clips/19-detail-symbiote-engine-details-28b9fe41bc68.opus
@align ../../../copy-cv-show-audio/barzana-2/28e4b6f981c84e043c5bcdac434df78016e91cd38305cf80961a1e6eb8ad5bcd/aligned/19-detail-symbiote-engine-details.json

<!-- @show article.symbiote-engine.layer-diagram until:turn-end -->Symbiote Engine предоставляет компонуемые серверные примитивы.
Это обработчики, команды, графы выполнения и хранение состояния.
Идея здесь похожа на Symbiote UI.
Я не хочу жёстко зашивать всю серверную логику внутрь одного продукта.
<!-- @select article.symbiote-engine.readonly-graph-demo text:"компонуемые серверные примитивы" -->Продукт может собрать свой процесс<!-- /select --> из небольших функциональных блоков.
<!-- @do article.symbiote-engine.readonly-graph-demo click safe:open-readonly-execution policy:optional -->Workspace затем связывает этот процесс с интерфейсом и переносимой конфигурацией.
Получается отдельный визуальный слой, отдельный исполнительный слой и понятный контракт между ними.
Я специально сохраняю это разделение.
<!-- @show article.symbiote-engine.workspace-join -->Engine должен оставаться пригодным не только для Workspace.
Его можно использовать в разных сервисах и рабочих средах, где нужен граф исполнения, состояние и управляемая автоматизация.
