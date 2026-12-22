# Snowline 修改过程

下面按开发阶段记录这次网页改版。开发时保留了实机截图、对照图和部分网页构建。早期迭代没有逐次 Git 提交，仓库从整理后的源码开始记录。图集标注了使用保留构建补拍的画面。

| 阶段 | 修改过程 | 改动后画面 |
| --- | --- | --- |
| 2026-12-19 · 雪面与天空 | 在原版雪道上接入 Rimefall 风蚀雪纹。试验了滑行中的飘雪和粉色夜空。 | [滑行中的雪花](preview/snow-in-motion.jpg) |
| 2026-12-20 · 针叶林 | 由第一批雪树改到更丰满的树冠，再调整枝条、覆雪材质和大小树的比例。日光下检查了远景、近景和侧面。 | [树冠对照](preview/winter-forest-comparison.jpg) |
| 2026-12-20 · 五层降雪 | 接入 Three.js 点精灵示例的五层雪花。先调晴天、轻雪和密雪的表现，再对照驻足、转弯和直滑时的运动。 | [密雪](preview/three-snow-heavy.jpg) |
| 2026-12-20 · 雪村初版 | 把木屋和积雪地基放到雪道两侧，检查移动视角、白天材质和黄昏暖窗。 | [雪村对照](preview/village-comparison.jpg) |
| 2026-12-21 · 降雪遮挡与日夜 | 让雪花在靠近雪面、人物、树和建筑时逐渐淡出。寒烟山从白天开场，首夜出现粉金极光，曙光后淡出。 | [遮挡对照](preview/falling-snow-depth-comparison.jpg) · [首夜天空](preview/first-night-rose-nebula.jpg) |
| 2026-12-21 · 雷暴与雪村更新 | 将雷暴加到自动循环里，并加入错开的闪电和延时雷声。把扫描建筑拆成独立房屋，沿雪街排布，并增强雷雨中的窗灯。 | [雷暴](preview/thunderstorm.jpg) · [改版雪村](preview/village-scans-day.jpg) |
| 2026-12-21 · 两侧山脊与白昼行星 | 在原雪道外接入 Rimefall 山脊和岩面覆雪。日间天空加入行星和细碎星尘。 | [山谷](preview/rimefall-valley.jpg) · [白昼行星](preview/day-planet.jpg) |
| 2026-12-21 · 横屏实机展示 | 从样片调整到约 40 秒高清横屏。保留白天和跳跃镜头，雷雨后接降雪、夕阳转弯和极光滑行。 | [横屏第一视角](preview/film-landscape-first-person.jpg) · [最终剪辑夕阳段](preview/film-final-sunset-turn.jpg) |
| 2026-12-22 · 极光入口与菜单精简 | 在天气中增加手动极光，保留晴天、轻雪、重雪和雷暴。移除首页的雪山入口，以及公开菜单里的雪地场景、滑过的山入口。 | [精简后的天气菜单](preview/release-weather-menu.jpg) · [极光实景](preview/release-snowline-aurora.jpg) |
| 2026-12-22 · 常驻操作提示 | 滑行画面底部增加半透明操作框，提示方向键、空格、Shift 和 T。自由滑时按 T 驻足，再按一次继续。 | [中文按键框](preview/release-chinese-hud.jpg) |
| 2026-12-22 · 英文化 | 把首页、天气、挑战、滑行提示及新生成路线卡的界面文案改为默认英文。 | [英文首页](preview/release-english-menu.jpg) · [英文按键框](preview/release-english-hud.jpg) |
| 2026-12-22 · 上线与改名 | 发布英文版，随后将首页、浏览器标签页和新生成的路线卡字标改为 Snowline。 | [Snowline 首页](preview/release-snowline-home.jpg) · [在线试玩](https://cold-smoke.chenqingfu886.workers.dev/) |

[查看关键节点图集](preview/README.md)
