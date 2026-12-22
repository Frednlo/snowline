# Snowline

[在线试玩](https://cold-smoke.chenqingfu886.workers.dev/) · [修改过程](CHANGELOG.md) · [各阶段截图](preview/README.md)

Snowline 是基于 Huisky 的 [Cold Smoke](https://github.com/huiskylabs/cold-smoke) 改编的浏览器滑雪游戏。从白天出发，穿过雪村和针叶林，沿途遇到飘雪和雷暴，入夜后还能滑过粉金极光下的雪道。游戏默认显示英文。

![Snowline 首页](preview/release-snowline-home.jpg)

打开在线试玩页，或按下方步骤在本地运行。按回车开始，左右方向键或 A / D 转弯，空格起跳，Shift 加速，V 切换视角。自由滑时按 T 驻足观景，再按一次继续滑。滑行画面下方始终显示半透明按键提示，单板和双板可在设置中切换。

自动天气从晴天开始，沿坡滑出约 24 米后飘小雪，约 24 秒后达到最密，维持约 10 秒，再逐渐退回小雪。之后大雪以短阵雪出现，晴天和小雪持续更久。固定日照时间时，自动天气仍会变化。空中雪花使用 Three.js 点精灵示例的五层贴图、随机点分布、粒径、旋转速度和加法混合。快速反向转弯相当于把鼠标扫到另一侧。直滑时，雪花随实际下坡位移从前方迎来，往画面两侧掠过。滑得越快，后掠越快。按 T 驻足后，雪花继续旋转，投影平滑过渡到 Three.js 演示的方式。无需按住鼠标键，移动指针就能让雪花随之扫动。 每片雪花按距离与赛道、人物、树林和房屋做遮挡判断，贴近物体表面时会平滑淡出。

雪面保留 Rimefall 的风蚀雪纹。赛道两侧接入 Rimefall 的山脊地形与岩面覆雪，原有赛道和近处的树林缓坡地形保留。树林有高矮不一的针叶树、弯曲的枝条和厚薄不一的积雪。滑过时碰到树枝，枝条会抖落松散雪粉和雪块。

「菜单 → 天气 → 自动」会在晴天、小雪、大雪和雷暴之间切换。寒烟山按默认速度游玩约两分钟会遇到第一场雷暴，随后乌云散去，入夜后可看到首夜粉金极光。也可在菜单中直接选择「雷暴」。开启声音后会听到风声，以及随闪电距离延迟传来的雷声。

寒烟山从白天开场，游玩约 5 分钟后入夜并出现粉金极光，次日黎明恢复原来的天空。可在「菜单 → 天气 → 极光」随时体验粉金极光夜景。

寒烟山开场后的雪道两侧是沿坡延伸的雪镇。旅店、钟楼、石屋和小木屋沿压雪街道成排分布，短巷从雪道边通向镇内。屋顶保留斑驳积雪，白天的雪地反光照亮背光墙面。暖窗全天亮着，天黑或进入雷暴时会更亮。

## 构建和测试

需要 Node.js 18 或以上，无需安装依赖。

```sh
MIN=0 node build.js
node --test
node tools/serve.js 8080
```

服务器运行在 `http://127.0.0.1:8080/`。使用原版联机功能时仍需要网络。

## 源码与许可

游戏代码沿用 Huisky 原作的 [MIT 许可](LICENSE)。雪面纹理、两侧山脊和岩面覆雪改编自 ammosu 的 Rimefall。空中雪花改编自 Three.js 的 `webgl_points_sprites` 示例。第三方组件、雪村素材和字体各自的许可见 [licenses/](licenses/)，动作数据署名见 [data/mocap/CREDITS.md](data/mocap/CREDITS.md)。

雪村建筑改编自 iray3d 的 [Christmas Village 2](https://sketchfab.com/3d-models/christmas-village-2-5de36adc6a6b4d57b6e7387a1137f401) 和 [Christmas Village Reality Capture](https://sketchfab.com/3d-models/christmas-village-reality-capture-0d9b8ff7f08c43eebbbc5bb172726af8)，均采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。各栋建筑从扫描中独立分离，去除展台和背景后简化网格，并增加窗灯贴图和随坡地基。

村庄地基采用 [Poly Haven 的 Stone Wall](https://polyhaven.com/a/stone_wall)（CC0 1.0），详情见 `licenses/Chalets.txt`。
