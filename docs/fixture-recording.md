# 真机 fixture 录制

用于回答一个具体问题：原生 AEC 后残差是否保留语音包络（crest ≥ 7dB）。结论与阈值见 [ADR-0005](adr/0005-acoustic-regression-harness.md) / [ADR-0001](adr/0001-native-aec-primary.md)。

## 录制

1. 确认加载的是本地版本（控制台 `[dsh-voice] build=<hash>`）。
2. 打开录制，然后刷新页面：

```js
localStorage.setItem('dsh-voice-mode.record', 'meta') // 或 'full'（含 PCM 音轨）
```

3. 复现一次外放/耳机下的纯回声与开口打断；刷新后录制停止。
4. 录制文件在浏览器下载中；不要将真实录音提交到公开仓库。
5. 分析：`npm run analyze:fixture -- <fixture.json>`；离线基准：`npm run bench:echo-gate`。

录制器实现见 `src/fixture-recorder.ts`；实验结果如无留存记录，以 Git 历史为准。
