// 发布门完整性：tag 必须在 origin/main 祖先链上（防止从旁支/未合并提交发布）。
// 只读 `.github/workflows/release.yml`，不改工作区。
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const wf = readFileSync(new URL('../../../.github/workflows/release.yml', import.meta.url), 'utf8')

const stepAt = wf.indexOf('      - name: Verify tag commit is on origin/main')
assert.ok(stepAt >= 0, 'release.yml 缺少「Verify tag commit is on origin/main」步骤')
const stepBody = wf.slice(stepAt, wf.indexOf('      - uses:', stepAt))
assert.ok(stepBody.includes('git merge-base --is-ancestor'), '缺少 git merge-base --is-ancestor 祖先校验')
assert.match(stepBody, /origin\/main|refs\/remotes\/origin\/main/, '未对比 origin/main')
assert.match(stepBody, /git fetch[^\n]*origin[^\n]*main|refs\/heads\/main/, '未先抓取 origin/main')

const gateAt = wf.indexOf('Verify tag commit is on origin/main')
const publishAt = wf.indexOf('Publish to npm')
assert.ok(gateAt >= 0 && publishAt > gateAt, 'tag 祖先校验必须在 npm publish 之前')

console.log('release-workflow-gate：通过')
