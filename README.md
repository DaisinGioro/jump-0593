# 0593 · 跳一跳

在线玩：<https://daisingioro.github.io/jump-0593/> （手机浏览器需要支持 WebGL 2）

短链：<https://is.gd/I3aW65>

也可以直接打开仓库里的 `play.html`，不需要启动服务器或联网。游戏内嵌 `jump-0593-v3/player.glb`，不修改原模型。

- 按住游戏画面（桌面可按空格），松手跳向下一台。按得越久跳得越远，1.05 秒蓄满。踩上下一台才计分；还在本台可以再跳，掉进空隙或跳过头则可重来。
- 绿色「原地跳」按钮（键盘 J）蓄力只往上跳，从哪里起跳就落回哪里，不计过台分。两种跳法都保留身体抢先压扁和长脖子果冻动作。
- 开启自由视角后，画面手势用于旋转和缩放，蓝色按钮（空格）可跳台，绿色按钮（J）仍可原地跳。镜头保留已调整的角度和缩放，随角色平移。

- 音效由 Web Audio 离线合成。右上角可静音；原地跳与跳台有不同起跳音，台面和得分音有多种变化。

## 构建

安装 Node.js 和 Python 3 后，在仓库根目录运行：

```sh
npm ci
npm run build
```

这会从 `src/` 和 `assets/` 重新生成 `play.html`。可用 `ESBUILD` 和 `JUMP_ASSETS` 覆盖打包工具或素材路径。

## 许可证

项目自有源码和文档采用 [MIT 许可证](LICENSE)。角色模型、照片贴图和三视图（包括内嵌在 `play.html` 里的副本）不在 MIT 授权范围内，请勿转载或再分发。Three.js 依其原许可分发，见 [`third-party/three-LICENSE.txt`](third-party/three-LICENSE.txt)。

本仓库已公开，可直接在 GitHub Pages 上在线游玩；`play.html` 是完整的离线版，下载后双击即可打开。
