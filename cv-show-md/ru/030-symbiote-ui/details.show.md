---
id: symbiote-ui-details
lang: ru-RU
showmd: v1
chat: Подробная ветка: Symbiote UI.
---

## [symbiote-ui-details | mode=read] symbiote-ui-details
@audio ../../../copy-cv-show-audio/barzana-2/28e4b6f981c84e043c5bcdac434df78016e91cd38305cf80961a1e6eb8ad5bcd/clips/18-detail-symbiote-ui-details-6a21c91a79b6.opus
@align ../../../copy-cv-show-audio/barzana-2/28e4b6f981c84e043c5bcdac434df78016e91cd38305cf80961a1e6eb8ad5bcd/aligned/18-detail-symbiote-ui-details.json

<!-- @select article.symbiote-ui.programmatic-composition text:"интерфейсы должны быть компонуемыми программно" -->Я<!-- /select --> развиваю Symbiote UI как библиотеку нейтральных интерфейсных блоков.
Главная идея в том, что интерфейсы должны быть компонуемыми программно.
Компонент при этом представляет собой не только визуальный элемент.
Он может <!-- @show article.symbiote-ui.provider-catalog -->публиковать свою роль, состояние и безопасные действия.
Для этого используются <!-- @do article.symbiote-ui.manifest-demo click safe:open-readonly-manifest -->манифесты и семантические контракты.
В том числе Веб эм си пи контракты.
Так агент получает не набор пикселей, а понятную модель возможностей интерфейса.
Например, он может знать, что перед ним список заявок, какая заявка выбрана, какие действия разрешены и какие данные связаны с текущим состоянием.
<!-- @mark article.symbiote-ui.workspace-link marker:arrow series:symbiote-ui-workspace -->Workspace использует этот каталог, когда собирает конкретную рабочую среду.
Продуктовый смысл появляется уже на уровне конфигурации.
Один и тот же нейтральный блок может использоваться в совершенно разных предметных областях.
Для меня это принципиальное разделение.
<!-- @mark project-link.symbiote-ui.github marker:arrow -->Библиотека предоставляет переиспользуемые возможности.
А конкретный продукт или рабочий процесс придаёт им смысл.
И за счёт того, что эти возможности описаны семантически, агент может работать с интерфейсом на том же уровне, на котором с ним работает человек.
