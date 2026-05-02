# PT AI Assistant

一个功能强大的 VS Code AI 助手扩展，提供类似聊天窗口的交互界面，帮助您更高效地编写和理解代码。

## ✨ 功能特性

### 💬 聊天窗口模式
- **完整的对话界面**：类似即时通讯软件的聊天体验
- **多轮对话支持**：保留上下文历史，进行连续对话
- **流式响应**：实时显示 AI 回复内容
- **消息时间戳**：每条消息都显示发送时间
- **一键操作**：快速复制或应用 AI 生成的代码

### 🚀 快捷命令
- **快速提问**：通过输入框快速向 AI 提问
- **代码修复**：对选中的代码进行优化、修复、添加注释或解释
- **智能上下文**：自动使用当前文件或选中代码作为上下文

### 🎨 用户友好的界面
- **美观的聊天气泡**：区分用户和 AI 的消息
- **代码高亮显示**：自动格式化代码块
- **响应式设计**：自适应不同窗口大小
- **VS Code 主题集成**：完美匹配您的编辑器主题

## 📖 使用方法

### 打开聊天窗口
1. 使用快捷键 `Ctrl+Shift+C` (Mac: `Cmd+Shift+C`)
2. 或在命令面板中搜索 "AI Assistant: Open Chat Window"

### 在聊天窗口中交流
1. 在底部输入框中输入您的问题
2. 按 `Enter` 发送消息（`Shift+Enter` 换行）
3. AI 会实时显示回复
4. 如果回复中包含代码，可以点击按钮复制或应用到编辑器

### 快速提问（不打开聊天窗口）
- 快捷键：`Ctrl+Shift+A` (Mac: `Cmd+Shift+A`)
- 弹出输入框，输入问题后直接获得回答

### 代码快速修复
1. 选中要处理的代码
2. 右键选择 "AI Assistant: Quick Fix Selection"
3. 或使用快捷键 `Ctrl+Shift+F` (Mac: `Cmd+Shift+F`)
4. 选择操作类型：
   - 优化代码
   - 修复潜在问题
   - 添加注释
   - 解释代码

### 清空聊天记录
- 在聊天窗口顶部点击 "🗑️ 清空" 按钮
- 或在命令面板中搜索 "AI Assistant: Clear Chat History"

## ⚙️ 前置要求

### 必需配置
您需要配置以下任一 AI 模型提供商：

1. **GitHub Copilot**（推荐）
   - 在 VS Code 中登录 GitHub 账号
   - 安装并激活 GitHub Copilot 扩展
   - [查看文档](https://code.visualstudio.com/docs/editor/github-copilot)

2. **DeepSeek API**（新增支持）
   - 访问 [DeepSeek 开放平台](https://platform.deepseek.com) 注册账号
   - 在控制台创建 API Key
   - 在 VS Code 设置中配置 API Key（见下方"扩展设置"）

3. **其他语言模型提供商**
   - 在 VS Code 设置中配置其他支持的模型提供商

## 🔧 扩展设置

本扩展支持多种 AI 提供商，您可以在 VS Code 设置中进行配置：

### 配置步骤
1. 打开 VS Code 设置 (`Ctrl+,` 或 `Cmd+,`)
2. 搜索 "ai-assistant"
3. 配置以下选项：

#### 选择模型提供商
- **ai-assistant.modelProvider**: 选择 AI 提供商
  - `auto` (默认): 自动选择可用的模型
  - `copilot`: 使用 GitHub Copilot
  - `deepseek`: 使用 DeepSeek API

#### DeepSeek 配置（如果选择 deepseek）
- **ai-assistant.deepseekApiKey**: 输入您的 DeepSeek API Key
  - 从 [DeepSeek 平台](https://platform.deepseek.com) 获取
- **ai-assistant.deepseekModel**: 选择 DeepSeek 模型
  - `deepseek-chat`: 通用对话模型（默认）
  - `deepseek-reasoner`: 推理增强模型

### 示例配置
```json
{
  "ai-assistant.modelProvider": "deepseek",
  "ai-assistant.deepseekApiKey": "sk-xxxxxxxxxxxxxxxx",
  "ai-assistant.deepseekModel": "deepseek-chat"
}
```

## 📝 快捷键列表

| 快捷键 | 功能 |
|--------|------|
| `Ctrl+Shift+C` (Mac: `Cmd+Shift+C`) | 打开聊天窗口 |
| `Ctrl+Shift+A` (Mac: `Cmd+Shift+A`) | 快速提问 |
| `Ctrl+Shift+F` (Mac: `Cmd+Shift+F`) | 快速修复选中代码 |

## 💡 使用技巧

1. **利用上下文**：选中相关代码后再提问，AI 能给出更精准的回答
2. **多轮对话**：在聊天窗口中可以基于之前的对话继续提问
3. **代码应用**：AI 生成的代码可以直接应用到编辑器，无需手动复制粘贴
4. **清空历史**：开始新话题时，建议清空聊天记录以获得更好的体验

## 🐛 已知问题

- 首次使用时需要授权访问语言模型
- 如果未配置任何模型提供商，扩展将无法正常工作
- 超长代码可能会被截断（限制为 2000 字符）

## 📦 版本历史

### 0.0.1
- ✨ 初始版本发布
- 💬 实现聊天窗口功能
- 🚀 添加快速提问和代码修复命令
- 🎨 美化用户界面

## 🤝 贡献

欢迎提交问题和改进建议！

## 📄 许可证

本项目遵循 MIT 许可证。

---

**享受与 AI 助手的愉快对话吧！** 🎉
