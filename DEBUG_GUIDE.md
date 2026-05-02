# 调试指南

## 📋 如何查看调试信息

### 方法一：VS Code 开发者工具（推荐）

1. **打开开发者工具**
   - 按 `Ctrl+Shift+I` (Windows/Linux) 或 `Cmd+Option+I` (Mac)
   - 或者：帮助 → 切换开发者工具

2. **切换到 Console 标签**
   - 在开发者工具中点击 "Console" 标签页

3. **发送消息测试**
   - 在 AI Assistant 聊天窗口发送一条消息
   - 观察控制台输出的调试信息

### 方法二：输出面板

1. **打开输出面板**
   - 按 `Ctrl+Shift+U` 或 视图 → 输出

2. **选择扩展日志**
   - 在右上角下拉菜单中选择 "AI Assistant" 或相关扩展

---

## 🔍 调试信息说明

### 正常的调试流程

当您发送消息时，应该看到以下调试信息：

```
🔵 [DEBUG] 收到用户消息: 你好
🔵 [DEBUG] 开始构建消息历史...
🔵 [DEBUG] 消息历史构建完成，共 X 条消息
🔵 [DEBUG] 当前模型提供商: deepseek
🔵 [AIServiceManager] 当前选择的提供商: deepseek
🔵 [AIServiceManager] 使用 DeepSeek API
🔵 [AIServiceManager] ✅ DeepSeek API Key 已配置
🔵 [DeepSeek] 准备发送请求...
🔵 [DeepSeek] 模型: deepseek-chat
🔵 [DeepSeek] API Key 长度: XX
🔵 [DeepSeek] 消息数量: X
🔵 [DeepSeek] 正在发送 HTTP 请求到 DeepSeek API...
🔵 [DeepSeek] ✅ HTTP 请求成功，状态码: 200
🔵 [DeepSeek] 开始接收流式响应...
🔵 [DeepSeek] 设置流式响应处理器...
🔵 [DeepSeek] 已接收 20 个数据块，当前长度: XXX
🔵 [DeepSeek] 已接收 40 个数据块，当前长度: XXX
...
🔵 [DeepSeek] ✅ 收到 [DONE] 信号，流式响应结束
🔵 [DeepSeek] 总共接收 XX 个有效数据块
🔵 [DeepSeek] 最终内容长度: XXX 字符
🔵 [DEBUG] ✅ 流式响应完成！总共接收 XX 个数据块
🔵 [DEBUG] 最终回复长度: XXX 字符
```

### 常见错误及解决方案

#### ❌ 错误 1: "DeepSeek API Key 未配置"

**调试信息：**
```
🔴 [AIServiceManager] ❌ DeepSeek API Key 未配置
```

**解决方案：**
1. 打开 VS Code 设置 (`Ctrl+,`)
2. 搜索 `ai-assistant.deepseekApiKey`
3. 输入您的 DeepSeek API Key
4. 重新加载窗口

---

#### ❌ 错误 2: "没有可用的语言模型"

**调试信息：**
```
🔴 [VSCode LM] ❌ 没有可用的语言模型
```

**解决方案：**
1. 安装 GitHub Copilot 扩展
2. 登录 GitHub 账号
3. 或者在设置中将 `modelProvider` 改为 `deepseek`

---

#### ❌ 错误 3: HTTP 请求失败

**调试信息：**
```
🔴 [DeepSeek] ❌ 请求失败
🔴 [DeepSeek] Axios 错误详情:
  - 状态码: 401
  - 状态文本: Unauthorized
  - 错误消息: Invalid API key
```

**解决方案：**
- **401 错误**: API Key 无效，请检查是否正确复制
- **403 错误**: API Key 被禁用或额度用尽
- **429 错误**: 请求频率超限，请稍后重试
- **500 错误**: DeepSeek 服务器错误，稍后重试

---

#### ❌ 错误 4: 一直显示 "AI 正在思考中..."

**可能原因：**
1. 网络问题导致请求超时
2. API Key 配置错误但未正确报错
3. 流式响应卡住

**调试步骤：**
1. 打开开发者工具查看控制台
2. 检查是否有错误信息
3. 如果没有任何输出，可能是网络问题
4. 尝试切换到其他模型提供商

---

## 🛠️ 调试技巧

### 1. 清除缓存重新加载

如果遇到问题，可以尝试：
1. 按 `F1` 或 `Ctrl+Shift+P`
2. 输入 "Developer: Reload Window"
3. 重新加载 VS Code 窗口

### 2. 检查网络连接

确保您的网络可以访问：
- DeepSeek API: `https://api.deepseek.com`
- GitHub Copilot (如果使用)

### 3. 验证 API Key

在 DeepSeek 平台测试 API Key 是否有效：
```bash
curl https://api.deepseek.com/v1/chat/completions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -d '{
    "model": "deepseek-chat",
    "messages": [{"role": "user", "content": "你好"}],
    "stream": false
  }'
```

### 4. 查看详细错误堆栈

如果出现未捕获的错误，控制台会显示完整的错误堆栈，包括：
- 错误类型
- 错误消息
- 调用堆栈
- 出错的文件和行号

---

## 📊 性能监控

通过调试信息可以监控：

1. **响应时间**
   - 从 "正在发送 HTTP 请求" 到 "HTTP 请求成功" 的时间
   
2. **数据传输速度**
   - 观察 "已接收 X 个数据块" 的频率
   
3. **消息大小**
   - 查看 "最终内容长度" 了解回复大小

---

## 🆘 获取帮助

如果问题仍未解决：

1. **收集调试信息**
   - 复制控制台中的所有 🔵 和 🔴 日志
   - 记录错误发生的具体步骤

2. **检查常见问题**
   - API Key 是否正确
   - 网络是否正常
   - 扩展是否为最新版本

3. **联系支持**
   - 提供完整的调试日志
   - 说明使用的模型提供商
   - 描述问题的具体表现

---

**祝您调试顺利！** 🎉
