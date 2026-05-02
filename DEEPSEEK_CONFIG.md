# DeepSeek 配置指南

## 📋 前置准备

### 1. 获取 DeepSeek API Key

1. 访问 [DeepSeek 开放平台](https://platform.deepseek.com)
2. 注册或登录账号
3. 进入控制台，找到 "API Keys" 或 "密钥管理"
4. 创建新的 API Key
5. 复制生成的 Key（格式类似：`sk-xxxxxxxxxxxxxxxx`）

⚠️ **重要提示**：
- 请妥善保管您的 API Key，不要泄露给他人
- API Key 有使用额度限制，请注意用量
- 如果 Key 泄露，请立即在控制台删除并重新生成

## 🔧 VS Code 配置步骤

### 方法一：通过设置界面

1. 打开 VS Code 设置
   - Windows/Linux: `Ctrl + ,`
   - Mac: `Cmd + ,`

2. 在搜索框中输入：`ai-assistant`

3. 配置以下选项：

   **选择模型提供商**
   - 找到 `Ai-assistant › Model Provider`
   - 从下拉菜单中选择 `deepseek`

   **输入 API Key**
   - 找到 `Ai-assistant › Deepseek Api Key`
   - 粘贴您从 DeepSeek 平台获取的 API Key

   **选择模型**（可选）
   - 找到 `Ai-assistant › Deepseek Model`
   - 选择您想使用的模型：
     - `deepseek-chat`: 通用对话（推荐，默认）
     - `deepseek-reasoner`: 推理增强

### 方法二：直接编辑 settings.json

1. 打开命令面板 (`Ctrl+Shift+P` 或 `Cmd+Shift+P`)
2. 输入 "Open Settings (JSON)"
3. 添加以下配置：

```json
{
  "ai-assistant.modelProvider": "deepseek",
  "ai-assistant.deepseekApiKey": "sk-your-api-key-here",
  "ai-assistant.deepseekModel": "deepseek-chat"
}
```

将 `sk-your-api-key-here` 替换为您的实际 API Key。

## ✅ 验证配置

1. 重启 VS Code 或重新加载窗口
2. 打开 AI Assistant 侧边栏
3. 发送一条测试消息
4. 如果收到回复，说明配置成功！

## ❓ 常见问题

### Q: 如何切换回 GitHub Copilot？
A: 在设置中将 `ai-assistant.modelProvider` 改为 `copilot` 或 `auto`

### Q: 出现 "API Key 未配置" 错误怎么办？
A: 请检查：
1. API Key 是否正确填写（没有多余空格）
2. 是否选择了 `deepseek` 作为模型提供商
3. API Key 是否有效（未在 DeepSeek 平台被禁用）

### Q: deepseek-chat 和 deepseek-reasoner 有什么区别？
A: 
- `deepseek-chat`: 通用对话模型，适合日常问答、代码解释等
- `deepseek-reasoner`: 推理增强模型，适合复杂逻辑推理、数学问题等

### Q: 如何查看 API 使用情况？
A: 登录 [DeepSeek 平台控制台](https://platform.deepseek.com)，在 "用量统计" 或 "账单" 中查看

## 💡 使用建议

1. **选择合适的模型**：
   - 日常编程助手 → `deepseek-chat`
   - 复杂算法问题 → `deepseek-reasoner`

2. **注意 Token 限制**：
   - DeepSeek API 有最大 token 限制
   - 超长代码可能会被截断

3. **利用上下文**：
   - 选中相关代码后再提问，AI 能给出更精准的回答

4. **清空历史**：
   - 开始新话题时，建议清空聊天记录

## 📞 获取帮助

如果遇到问题：
1. 检查 VS Code 的输出面板（View → Output）
2. 查看是否有错误信息
3. 确认 API Key 是否有效
4. 检查网络连接是否正常

---

**祝您使用愉快！** 🎉
