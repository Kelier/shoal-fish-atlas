---
name: shoal-fish-atlas
description: 维护洄游图鉴的游动、屏内外渲染、物种检索与图文教学。
---

用户要求调整游姿时，从 src/ecology.ts 修改对应物种；调整成像时，通过 optics.ts 与 tide.ts 保持屏内外同一轮廓。图版、搜索和百科分别由 screenprint.ts、catalog.ts 和 immersion.ts 管理。补充资料时保留 FishBase 编号、观察照片署名与许可。

运行 npm run verify，从 site/index.html 验证搜索、换鱼、暂停、粒度和百科原图切换。更新既有画布时使用该画布卡片的更新工具。