# Snowline

[Play online](https://cold-smoke.chenqingfu886.workers.dev/) · [Development log](CHANGELOG.md) · [Screenshot gallery](preview/README.md)

Snowline is a browser skiing game adapted from Huisky's [Cold Smoke](https://github.com/huiskylabs/cold-smoke). Start in daylight, ski through a snow village and a conifer forest, and stay on the mountain as snow showers and thunderstorms give way to a rose-gold aurora. The repository and game interface are in English.

![Snowline title screen](preview/release-snowline-home.jpg)

## Controls

Press **Enter** to start, **← / →** or **A / D** to steer, **Space** to jump, **Shift** to tuck, and **V** to switch camera views. In Free Ski, press **T** to stop and look around, then press it again to resume. A translucent panel at the bottom of the screen keeps the controls in view. Switch between skis and a snowboard in Settings.

## Weather and terrain

**Menu → Weather → Auto** cycles through clear skies, light snow, heavy snow, and thunderstorms, even with the time of day set manually. The opening run starts clear. Light snow begins after about 24 metres, builds for about 24 seconds, holds for about 10 seconds, and eases back into light snow. Heavy snow returns later in shorter bursts. At the default pace, the first thunderstorm arrives after roughly two minutes. If sound is on, thunder follows the lightning with a delay based on distance.

Mount Cold Smoke opens in daylight. The first night and its rose-gold aurora appear after about five minutes of play, and the aurora fades by dawn. Choose **Thunderstorm** or **Aurora** in the Weather menu to see either right away.

Wind-sculpted textures cover the snow, and snow-covered ridges rise on either side of the original run. Conifers vary in size, branch shape, and snow cover. Brush past a branch to send loose snow falling. Inns, a clock tower, stone houses, and cabins line compacted snow streets near the start. Snow reflects daylight onto shaded walls, and windows glow more brightly during thunderstorms and at night.

Snowfall uses five layers based on the Three.js point-sprite example. Flakes respond to downhill speed and turns, then transition smoothly to the stationary view when you stop. Moving the pointer sweeps the flakes across that view. Flakes fade near terrain, the skier, trees, and buildings to blend into the scene.

## Build and test

Requires Node.js 18 or later. No package installation is needed.

```sh
MIN=0 node build.js
node --test
node tools/serve.js 8080
```

Open `http://127.0.0.1:8080/` to play locally. Multiplayer requires an internet connection.

## Credits and licenses

The game code uses the [MIT License](LICENSE) from Huisky's original project. The wind-sculpted snow and flanking ridges are adapted from ammosu's Rimefall. The snowfall is adapted from the Three.js `webgl_points_sprites` example. See [third-party licenses](licenses/) for components, building models, textures, and fonts, and [motion data credits](data/mocap/CREDITS.md) for the skiing reference footage.

The snow village uses buildings adapted from iray3d's [Christmas Village 2](https://sketchfab.com/3d-models/christmas-village-2-5de36adc6a6b4d57b6e7387a1137f401) and [Christmas Village Reality Capture](https://sketchfab.com/3d-models/christmas-village-reality-capture-0d9b8ff7f08c43eebbbc5bb172726af8), both licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We isolated the buildings from the scans, removed their display bases and backgrounds, simplified the meshes, and added lit windows and slope-following foundations. The foundations use [Poly Haven's Stone Wall](https://polyhaven.com/a/stone_wall) under CC0 1.0. See [building and texture credits](licenses/Chalets.txt).
