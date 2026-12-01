# AI 协作规则（所有 AI 助手 / 工具必读）

本仓库用 Git 保证「原版永不丢失」：`main` 分支 = 验证过的稳定版本；任何改动都走实验分支，改坏即可一键回退。

## 必须遵守
1. 禁止直接在 `main` 分支上改文件、提交或强制推送。
2. 每次开工前：`git switch main && git pull`，然后 `git switch -c ai/<功能名>`。
3. 动文件前先确认 `git status` 干净；若工作区有未保存的改动，先提交一个「备份：改前原版」。
4. 改完后：`git add -A && git commit -m "AI: <一句话说明>"`，并输出改动文件清单和一句话总结。
5. 禁止 `git push --force`；禁止改写（rebase/amend）已经推送到远程的提交。
6. 只有人类明确说「合并 / 通过 / 可以进正式版」后，才允许把实验分支合并回 `main`，并在合并后打版本标签（v0.1、v0.2…）。
7. 改坏了怎么办：`git switch main` 立即回到原版；`git branch -D ai/<功能名>` 彻底丢弃实验。

## 回退速查
- 看 AI 改了什么：`git diff`
- 恢复单个文件到原版：`git restore <文件>`
- 恢复整个工作区：`git restore .`
- 回到某个标签版本：`git switch -c 还原 v0.1`
- 查看历史：`git log --oneline`
