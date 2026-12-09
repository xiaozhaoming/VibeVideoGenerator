# 自定义热插拔 Skill 目录

在此目录下新增或修改任意 `*.md` 或 `<skill-id>/SKILL.md` 文件，后端将在无需重启且**完全不影响前端使用**的情况下热加载生效。

格式示例：

```markdown
---
id: my-custom-style
name: 自定义视觉与节奏 Skill
version: 1.0.0
description: 一句话说明该 Skill 的作用
targets:
  - chat
  - generate-mocks
  - generate-project
  - patch-scene
priority: 80
enabled: true
---
这里写具体给 AI 导演与分镜引擎注入的规则正文……
```
