# 踏云杯

3 对 3 醒狮足球，手机横屏玩。单人对电脑，或者和朋友联机，最多 6 人。

打开就能玩：https://yyt56.github.io/tayun/

联机：一个人点「和朋友联机」→「创建房间」，把链接、二维码或四位房号发给朋友，朋友点开链接就直接进房。两部手机先尝试直接相连；连不通时，会经公共的 MQTT 服务器（HiveMQ、EMQX）转发昵称、选人和操作。

## 用到的开源项目

- [three.js](https://threejs.org) r180，MIT，© three.js authors
- [PeerJS](https://peerjs.com) 1.5.5，MIT，© Michelle Bu, Eric Zhang and contributors
- [得意黑 Smiley Sans](https://github.com/atelier-anchor/smiley-sans)，SIL OFL 1.1，© atelierAnchor，这里是改名为 TayunHead 的子集

许可证原文在 LICENSES.txt。
