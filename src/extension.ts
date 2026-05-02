import * as vscode from 'vscode';
import { AIServiceManager, ChatMessage as AIChatMessage } from './aiServiceManager';

// 消息类型定义
interface LocalChatMessage {
    role: 'user' | 'assistant';
    content: string;
    timestamp: number;
}

// 聊天会话类
class ChatSession {
    private messages: LocalChatMessage[] = [];
    private panel?: vscode.WebviewPanel;
    private view?: vscode.WebviewView;
    
    constructor() {}
    
    addMessage(role: 'user' | 'assistant', content: string) {
        this.messages.push({
            role,
            content,
            timestamp: Date.now()
        });
    }
    
    /**
     * 更新最后一条助手消息（用于流式响应）
     */
    updateLastAssistantMessage(content: string) {
        if (this.messages.length > 0) {
            const lastMessage = this.messages[this.messages.length - 1];
            if (lastMessage.role === 'assistant') {
                // 如果最后一条已经是 assistant 消息，更新它
                lastMessage.content = content;
            } else {
                // 否则添加新的 assistant 消息
                this.addMessage('assistant', content);
            }
        } else {
            // 如果没有任何消息，添加新的
            this.addMessage('assistant', content);
        }
    }
    
    getMessages(): LocalChatMessage[] {
        return [...this.messages];
    }
    
    clearMessages() {
        this.messages = [];
    }
    
    setPanel(panel: vscode.WebviewPanel) {
        this.panel = panel;
    }
    
    getPanel(): vscode.WebviewPanel | undefined {
        return this.panel;
    }
    
    setView(view: vscode.WebviewView) {
        this.view = view;
    }
    
    getView(): vscode.WebviewView | undefined {
        return this.view;
    }
}

// 侧边栏视图提供者类
class ChatViewProvider implements vscode.WebviewViewProvider {
    public static readonly viewType = 'aiAssistantChat';
    
    private _view?: vscode.WebviewView;
    private _chatSession: ChatSession;
    private _aiService: AIServiceManager;
    
    constructor(
        private readonly _extensionUri: vscode.Uri,
        chatSession: ChatSession,
        aiService: AIServiceManager
    ) {
        this._chatSession = chatSession;
        this._aiService = aiService;
    }
    
    public resolveWebviewView(
        webviewView: vscode.WebviewView,
        context: vscode.WebviewViewResolveContext,
        _token: vscode.CancellationToken
    ) {
        this._view = webviewView;
        this._chatSession.setView(webviewView);
        
        webviewView.webview.options = {
            enableScripts: true,
            localResourceRoots: [this._extensionUri]
        };
        
        // 更新 Webview 内容
        this._updateWebview();
        
        // 处理来自 Webview 的消息
        webviewView.webview.onDidReceiveMessage(async (message) => {
            switch (message.command) {
                case 'sendMessage':
                    await this._handleUserMessage(message.text);
                    break;
                case 'clearChat':
                    this._chatSession.clearMessages();
                    this._updateWebview();
                    vscode.window.showInformationMessage('✅ 聊天记录已清空');
                    break;
                case 'copyCode':
                    await vscode.env.clipboard.writeText(message.code);
                    vscode.window.showInformationMessage('📋 代码已复制到剪贴板');
                    break;
                case 'applyCode':
                    await applyCodeToEditor(message.code);
                    break;
            }
        });
    }
    
    private async _handleUserMessage(userMessage: string) {
        if (!this._view) return;
        
        console.log('🔵 [DEBUG] 收到用户消息:', userMessage.substring(0, 50));
        
        // 添加用户消息到会话
        this._chatSession.addMessage('user', userMessage);
        this._updateWebview();
        
        // 调用 AI
        try {
            // 显示加载状态
            this._updateWebview(true);
            
            console.log('🔵 [DEBUG] 开始构建消息历史...');
            
            // 构建消息历史（转换为 AI 服务管理器的格式）
            const messages: AIChatMessage[] = [];
            
            // 系统提示词
            const systemPrompt = `你是一个专业的 AI 编程助手，擅长多种编程语言。
你的回答应该准确、简洁、实用。
当用户要求修改代码时，直接返回修改后的完整代码块，使用 \`\`\` 标记语言类型。
当解释代码时，使用清晰的中文说明。`;
            
            messages.push({ role: 'system', content: systemPrompt });
            
            // 添加历史消息（最多保留最近 10 条）
            const recentMessages = this._chatSession.getMessages().slice(-10);
            for (const msg of recentMessages) {
                if (msg.role === 'user') {
                    messages.push({ role: 'user', content: msg.content });
                } else {
                    messages.push({ role: 'assistant', content: msg.content });
                }
            }
            
            console.log('🔵 [DEBUG] 消息历史构建完成，共', messages.length, '条消息');
            console.log('🔵 [DEBUG] 当前模型提供商:', this._aiService.getModelProvider());
            
            let fullResponse = '';

            // 如果有 AI 服务管理器，使用它；否则使用旧的 vscode.lm API
            if (this._aiService) {
                console.log('🔵 [DEBUG] 使用 AIServiceManager 发送请求...');
                
                // 检查 DeepSeek 配置
                if (this._aiService.getModelProvider() === 'deepseek') {
                    const isConfigured = this._aiService.checkDeepSeekConfig();
                    console.log('🔵 [DEBUG] DeepSeek 配置状态:', isConfigured ? '✅ 已配置' : '❌ 未配置');
                }
                
                // 先添加一条空的 assistant 消息
                if (this._chatSession) {
                    this._chatSession.addMessage('assistant', '');
                }
                
                console.log('🔵 [DEBUG] 开始接收流式响应...');
                let chunkCount = 0;
                
                await this._aiService.sendChatRequest(messages, (chunk) => {
                    fullResponse += chunk;
                    chunkCount++;
                    
                    // 每收到 10 个 chunk 输出一次调试信息
                    if (chunkCount % 10 === 0) {
                        console.log('🔵 [DEBUG] 已接收', chunkCount, '个数据块，当前长度:', fullResponse.length);
                    }
                    
                    // 更新最后一条 AI 回复并刷新视图
                    this._chatSession.updateLastAssistantMessage(fullResponse);
                    this._updateWebview();
                    
                    console.log('🔵 [DEBUG] 视图已更新，当前消息数:', this._chatSession.getMessages().length);
                });
                
                console.log('🔵 [DEBUG] ✅ 流式响应完成！总共接收', chunkCount, '个数据块');
                console.log('🔵 [DEBUG] 最终回复长度:', fullResponse.length, '字符');
            } else {
                // 旧的方式 - 直接使用 vscode.lm
                // 获取可用的语言模型
                let models = await vscode.lm.selectChatModels({});

                // 如果为空，尝试指定 vendor
                if (!models || models.length === 0) {
                    models = await vscode.lm.selectChatModels({ vendor: 'copilot' });
                }

                if (!models || models.length === 0) {
                    throw new Error('没有可用的语言模型');
                }

                // 转换为 VS Code 的消息格式
                const lmMessages: vscode.LanguageModelChatMessage[] = [];
                for (const msg of messages) {
                    if (msg.role === 'system' || msg.role === 'user') {
                        lmMessages.push(vscode.LanguageModelChatMessage.User(msg.content));
                    } else {
                        lmMessages.push(vscode.LanguageModelChatMessage.Assistant(msg.content));
                    }
                }

                // 使用第一个可用模型
                const model = models[0];
                
                // 发送请求并流式接收响应
                const response = await model.sendRequest(lmMessages, {}, new vscode.CancellationTokenSource().token);
                
                for await (const chunk of response.text) {
                    fullResponse += chunk;
                    
                    // 如果有聊天面板，实时更新
                    const panel = this._chatSession?.getPanel();
                    if (panel) {
                        this._chatSession!.addMessage('assistant', fullResponse);
                        this._updateWebview();
                    }
                }
            }
            
        } catch (error) {
            console.error('🔴 [DEBUG] ❌ AI 调用失败:', error);
            console.error('🔴 [DEBUG] 错误类型:', error instanceof Error ? error.constructor.name : typeof error);
            console.error('🔴 [DEBUG] 错误消息:', error instanceof Error ? error.message : String(error));
            console.error('🔴 [DEBUG] 错误堆栈:', error instanceof Error ? error.stack : 'N/A');
            
            const errorMsg = `❌ AI 请求失败: ${error instanceof Error ? error.message : String(error)}`;
            this._chatSession.addMessage('assistant', errorMsg);
            this._updateWebview();
            vscode.window.showErrorMessage(errorMsg);
        }
    }
    
    private _updateWebview(isLoading: boolean = false) {
        if (this._view) {
            console.log('🔵 [DEBUG] _updateWebview 被调用, isLoading:', isLoading, '消息数:', this._chatSession.getMessages().length);
            this._view.webview.html = getChatHtml(this._chatSession.getMessages(), isLoading);
            console.log('🔵 [DEBUG] Webview HTML 已更新');
        } else {
            console.warn('⚠️ [DEBUG] _updateWebview: this._view 为空，无法更新视图');
        }
    }
    
    public refresh() {
        this._updateWebview();
    }
}

export function activate(context: vscode.ExtensionContext) {
    console.log('AI Assistant Prototype is now active!');
    
    // 创建全局聊天会话
    const chatSession = new ChatSession();
    
    // 初始化 AI 服务管理器
    const aiService = new AIServiceManager(context);
    
    // 注册侧边栏视图提供者
    const provider = new ChatViewProvider(context.extensionUri, chatSession, aiService);
    context.subscriptions.push(
        vscode.window.registerWebviewViewProvider(ChatViewProvider.viewType, provider)
    );

    // 注册命令：打开聊天窗口
    const openChatCommand = vscode.commands.registerCommand('ai-assistant-prototype.openChat', async () => {
        await createOrShowChatPanel(context, chatSession);
    });

    // 注册命令：在侧边栏输入框中提问
    const askChatCommand = vscode.commands.registerCommand('ai-assistant-prototype.askChat', async () => {
        // 1. 获取用户输入
        const userQuestion = await vscode.window.showInputBox({
            prompt: '💬 Ask AI about your code',
            placeHolder: '例如：解释这段代码的作用 / 如何优化这段代码',
            ignoreFocusOut: true
        });

        if (!userQuestion) return;

        // 2. 获取当前编辑器的代码上下文
        const editor = vscode.window.activeTextEditor;
        let codeContext = '';
        let contextRange: vscode.Range | undefined;

        if (editor) {
            const selection = editor.selection;
            if (!selection.isEmpty) {
                // 有选中代码：使用选中的代码
                codeContext = editor.document.getText(selection);
                contextRange = selection;
                vscode.window.showInformationMessage(`📝 使用选中的代码 (${codeContext.split('\n').length} 行)`);
            } else {
                // 无选中代码：获取整个文件（限制前 2000 字符避免超出 token 限制）
                const fullText = editor.document.getText();
                codeContext = fullText.slice(0, 2000);
                if (fullText.length > 2000) {
                    codeContext += '\n\n... (内容已截断)';
                }
                vscode.window.showInformationMessage(`📄 使用当前文件作为上下文`);
            }
        } else {
            vscode.window.showWarningMessage('没有打开的编辑器，将仅基于问题回答');
        }

        // 3. 获取可用的语言模型
        await askAI(userQuestion, codeContext, editor, contextRange, chatSession, aiService);
    });

    // 注册命令：快速修复（对选中的代码进行优化/修复）
    const quickFixCommand = vscode.commands.registerCommand('ai-assistant-prototype.quickFix', async () => {
        const editor = vscode.window.activeTextEditor;
        if (!editor) {
            vscode.window.showErrorMessage('请先打开一个文件');
            return;
        }

        const selection = editor.selection;
        if (selection.isEmpty) {
            vscode.window.showErrorMessage('请先选中要修复的代码');
            return;
        }

        const selectedCode = editor.document.getText(selection);
        
        // 让用户选择修复类型
        const fixType = await vscode.window.showQuickPick(
            ['优化代码', '修复潜在问题', '添加注释', '解释代码'],
            { placeHolder: '选择你想要的操作' }
        );

        if (!fixType) return;

        let prompt = '';
        switch (fixType) {
            case '优化代码':
                prompt = `请优化以下代码，提高性能、可读性和最佳实践。只返回优化后的代码，不要额外解释：\n\n\`\`\`\n${selectedCode}\n\`\`\``;
                break;
            case '修复潜在问题':
                prompt = `请分析以下代码中的潜在 bug、安全漏洞或性能问题，并给出修复后的完整代码。只返回修复后的代码：\n\n\`\`\`\n${selectedCode}\n\`\`\``;
                break;
            case '添加注释':
                prompt = `请为以下代码添加详细的中文注释，解释每部分的作用。返回带注释的代码：\n\n\`\`\`\n${selectedCode}\n\`\`\``;
                break;
            case '解释代码':
                prompt = `请用中文解释以下代码的功能、逻辑和关键部分：\n\n\`\`\`\n${selectedCode}\n\`\`\``;
                break;
        }

        await askAI(prompt, selectedCode, editor, selection, chatSession, aiService);
    });

    // 注册命令：清空聊天记录
    const clearChatCommand = vscode.commands.registerCommand('ai-assistant-prototype.clearChat', () => {
        chatSession.clearMessages();
        const view = chatSession.getView();
        if (view) {
            view.webview.html = getChatHtml(chatSession.getMessages(), false);
        }
        vscode.window.showInformationMessage('✅ 聊天记录已清空');
    });

    context.subscriptions.push(askChatCommand, quickFixCommand, openChatCommand, clearChatCommand);

	context.subscriptions.push(
		vscode.commands.registerCommand('catCoding.start', () => {
		// Create and show a new webview
		const panel = vscode.window.createWebviewPanel(
			'catCoding', // Identifies the type of the webview. Used internally
			'Cat Coding', // Title of the panel displayed to the user
			vscode.ViewColumn.Beside, // Editor column to show the new webview panel in.
			{} // Webview options. More on these later.
		);

		 // 设置 Webview 的 HTML 内容
		panel.webview.html = getWebviewContent('AI 思考中...');

		// 监听 Webview 发来的消息（如果需要交互）
		panel.webview.onDidReceiveMessage(
			async (message) => {
				switch (message.command) {
					case 'applyCode':
						// 用户点击了"应用代码"按钮
						
						break;
					case 'copyCode':
						// 用户点击了"复制代码"按钮
						await vscode.env.clipboard.writeText(message.code);
						vscode.window.showInformationMessage('📋 代码已复制');
						break;
				}
			},
			undefined,
			[]
		);

		})
	);
}

// 创建或显示聊天面板（现在改为聚焦到侧边栏视图）
async function createOrShowChatPanel(context: vscode.ExtensionContext, chatSession: ChatSession) {
    // 聚焦到 AI Assistant 视图
    await vscode.commands.executeCommand('aiAssistantChat.focus');
}

// 处理用户消息
async function handleUserMessage(userMessage: string, chatSession: ChatSession) {
    const panel = chatSession.getPanel();
    if (!panel) return;

    // 添加用户消息到会话
    chatSession.addMessage('user', userMessage);
    updateChatWebview(panel.webview, chatSession.getMessages(), false);

    // 调用 AI
    try {
        // 显示加载状态
        updateChatWebview(panel.webview, chatSession.getMessages(), true);

        // 构建消息历史
        const messages: vscode.LanguageModelChatMessage[] = [];
        
        // 系统提示词
        const systemPrompt = `你是一个专业的 AI 编程助手，擅长多种编程语言。
你的回答应该准确、简洁、实用。
当用户要求修改代码时，直接返回修改后的完整代码块，使用 \`\`\` 标记语言类型。
当解释代码时，使用清晰的中文说明。`;
        
        messages.push(vscode.LanguageModelChatMessage.User(systemPrompt));
        
        // 添加历史消息（最多保留最近 10 条）
        const recentMessages = chatSession.getMessages().slice(-10);
        for (const msg of recentMessages) {
            if (msg.role === 'user') {
                messages.push(vscode.LanguageModelChatMessage.User(msg.content));
            } else {
                messages.push(vscode.LanguageModelChatMessage.Assistant(msg.content));
            }
        }

        // 获取模型
        let models = await vscode.lm.selectChatModels({});
        if (!models || models.length === 0) {
            models = await vscode.lm.selectChatModels({ vendor: 'copilot' });
        }

        if (!models || models.length === 0) {
            throw new Error('没有可用的语言模型');
        }

        const model = models[0];
        const response = await model.sendRequest(messages, {}, new vscode.CancellationTokenSource().token);
        
        let fullResponse = '';
        
        // 先添加一条空的 assistant 消息
        chatSession.addMessage('assistant', '');
        
        // 流式接收响应
        for await (const chunk of response.text) {
            fullResponse += chunk;
            // 实时更新最后一条 AI 回复
            chatSession.updateLastAssistantMessage(fullResponse);
            updateChatWebview(panel.webview, chatSession.getMessages(), false);
        }
        
    } catch (error) {
        console.error('AI 调用失败:', error);
        const errorMsg = `❌ AI 请求失败: ${error instanceof Error ? error.message : String(error)}`;
        chatSession.addMessage('assistant', errorMsg);
        updateChatWebview(panel.webview, chatSession.getMessages(), false);
        vscode.window.showErrorMessage(errorMsg);
    }
}

// 更新聊天 Webview
function updateChatWebview(webview: vscode.Webview, messages: LocalChatMessage[], isLoading: boolean) {
    webview.html = getChatHtml(messages, isLoading);
}

// 应用代码到编辑器
async function applyCodeToEditor(code: string) {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        vscode.window.showErrorMessage('没有打开的编辑器');
        return;
    }

    const selection = editor.selection;
    if (selection.isEmpty) {
        // 如果没有选中代码，则在光标位置插入
        await editor.edit(editBuilder => {
            editBuilder.insert(selection.active, code);
        });
    } else {
        // 替换选中的代码
        await editor.edit(editBuilder => {
            editBuilder.replace(selection, code);
        });
    }
    
    vscode.window.showInformationMessage('✅ 代码已应用到编辑器');
}

// 核心 AI 调用函数（保留原有功能）
async function askAI(
    userQuestion: string, 
    codeContext: string, 
    editor?: vscode.TextEditor,
    targetRange?: vscode.Range,
    chatSession?: ChatSession,
    aiService?: AIServiceManager
) {
    try {
        // 显示加载状态
        const statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
        statusBarItem.text = "$(sync~spin) AI 思考中...";
        statusBarItem.show();

        // 构建消息（转换为 AI 服务管理器的格式）
        const messages: AIChatMessage[] = [];
        
        // 系统提示词
        const systemPrompt = `你是一个专业的 AI 编程助手，擅长多种编程语言。
你的回答应该准确、简洁、实用。
当用户要求修改代码时，直接返回修改后的完整代码块，使用 \`\`\` 标记语言类型。
当解释代码时，使用清晰的中文说明。`;
        
        messages.push({ role: 'system', content: systemPrompt });
        
        // 添加代码上下文
        if (codeContext) {
            messages.push({ role: 'user', content: `以下是相关的代码上下文：\n\n\`\`\`\n${codeContext}\n\`\`\`` });
        }
        
        // 添加用户问题
        messages.push({ role: 'user', content: userQuestion });

        // 如果有聊天会话，添加到会话中
        if (chatSession) {
            chatSession.addMessage('user', userQuestion);
        }

        let fullResponse = '';

        // 如果有 AI 服务管理器，使用它；否则使用旧的 vscode.lm API
        if (aiService) {
            await aiService.sendChatRequest(messages, (chunk) => {
                fullResponse += chunk;
                
                // 如果有聊天面板，实时更新
                const panel = chatSession?.getPanel();
                if (panel) {
                    chatSession!.addMessage('assistant', fullResponse);
                    updateChatWebview(panel.webview, chatSession!.getMessages(), false);
                }
            });
        } else {
            // 旧的方式 - 直接使用 vscode.lm
            // 获取可用的语言模型
            let models = await vscode.lm.selectChatModels({});

            // 如果为空，尝试指定 vendor
            if (!models || models.length === 0) {
                models = await vscode.lm.selectChatModels({ vendor: 'copilot' });
            }

            if (!models || models.length === 0) {
                statusBarItem.dispose();
                const action = await vscode.window.showErrorMessage(
                    '没有可用的语言模型。请确保：\n1. 已登录 GitHub Copilot\n2. 或已在 VS Code 设置中配置了其他模型提供商',
                    '查看文档'
                );
                if (action === '查看文档') {
                    vscode.env.openExternal(vscode.Uri.parse('https://code.visualstudio.com/docs/editor/github-copilot'));
                }
                return;
            }

            // 转换为 VS Code 的消息格式
            const lmMessages: vscode.LanguageModelChatMessage[] = [];
            for (const msg of messages) {
                if (msg.role === 'system' || msg.role === 'user') {
                    lmMessages.push(vscode.LanguageModelChatMessage.User(msg.content));
                } else {
                    lmMessages.push(vscode.LanguageModelChatMessage.Assistant(msg.content));
                }
            }

            // 使用第一个可用模型
            const model = models[0];
            
            // 发送请求并流式接收响应
            const response = await model.sendRequest(lmMessages, {}, new vscode.CancellationTokenSource().token);
            
            // 先添加一条空的 assistant 消息
            if (chatSession) {
                chatSession.addMessage('assistant', '');
            }
            
            for await (const chunk of response.text) {
                fullResponse += chunk;
                
                // 如果有聊天面板，实时更新
                const panel = chatSession?.getPanel();
                if (panel && chatSession) {
                    chatSession.updateLastAssistantMessage(fullResponse);
                    updateChatWebview(panel.webview, chatSession.getMessages(), false);
                }
            }
        }
        
        statusBarItem.dispose();

        // 可选：如果响应中包含代码块，询问是否应用到编辑器
        if (editor && targetRange && fullResponse.includes('```')) {
            const applyAction = await vscode.window.showInformationMessage(
                'AI 生成了代码建议，是否应用到编辑器？',
                '应用',
                '不应用'
            );
            
            if (applyAction === '应用') {
                // 提取代码块中的代码
                const codeMatch = fullResponse.match(/```(?:\w+)?\n([\s\S]*?)```/);
                if (codeMatch && codeMatch[1]) {
                    const suggestedCode = codeMatch[1];
                    await editor.edit(editBuilder => {
                        editBuilder.replace(targetRange, suggestedCode);
                    });
                    vscode.window.showInformationMessage('✅ 代码已应用');
                } else {
                    vscode.window.showWarningMessage('未能从响应中提取有效代码');
                }
            }
        }
        
    } catch (error) {
        console.error('AI 调用失败:', error);
        vscode.window.showErrorMessage(`AI 请求失败: ${error instanceof Error ? error.message : String(error)}`);
    }
}

// 简单的 Markdown 格式化（用于 Webview）
function formatMarkdown(text: string): string {
    // 转义 HTML
    let html = text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    
    // 代码块
    html = html.replace(/```(\w+)?\n([\s\S]*?)```/g, (_, lang, code) => {
        return `<pre><code class="language-${lang || 'plaintext'}">${code.trim()}</code></pre>`;
    });
    
    // 行内代码
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
    
    // 粗体
    html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    
    // 换行转段落
    html = html.split('\n\n').map(para => `<p>${para.replace(/\n/g, '<br>')}</p>`).join('');
    
    return html;
}

// Webview HTML 模板（旧版）
function getWebviewContent(content: string): string {
    return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <style>
        body {
            font-family: var(--vscode-font-family);
            padding: 20px;
            line-height: 1.6;
            color: var(--vscode-foreground);
            background-color: var(--vscode-editor-background);
        }
        pre {
            background-color: var(--vscode-textCodeBlock-background);
            padding: 12px;
            border-radius: 6px;
            overflow-x: auto;
        }
        code {
            font-family: var(--vscode-editor-font-family);
            font-size: 0.9em;
            background-color: var(--vscode-textCodeBlock-background);
            padding: 2px 4px;
            border-radius: 3px;
        }
        pre code {
            background-color: transparent;
            padding: 0;
        }
        p {
            margin: 0 0 12px 0;
        }
        .loading {
            text-align: center;
            padding: 40px;
            color: var(--vscode-descriptionForeground);
        }
    </style>
</head>
<body>
    ${content === '正在加载...' 
        ? '<div class="loading">🤖 AI 正在思考中...<br><br>请稍候</div>' 
        : content}
</body>
</html>`;
}

// 聊天界面的 HTML 模板
function getChatHtml(messages: LocalChatMessage[], isLoading: boolean): string {
    console.log('🔵 [DEBUG] getChatHtml 被调用, 消息数:', messages.length, 'isLoading:', isLoading);
    
    const messagesHtml = messages.map((msg, index) => {
        const isUser = msg.role === 'user';
        const avatar = isUser ? '👤' : '🤖';
        const bgColor = isUser ? 'var(--vscode-input-background)' : 'var(--vscode-editor-background)';
        const align = isUser ? 'flex-end' : 'flex-start';
        const formattedContent = formatMessageContent(msg.content);
        
        console.log(`🔵 [DEBUG] 渲染消息 ${index + 1}/${messages.length}: role=${msg.role}, content长度=${msg.content.length}`);
        
        return `
            <div class="message ${msg.role}" style="align-self: ${align};">
                <div class="message-header">
                    <span class="avatar">${avatar}</span>
                    <span class="role">${isUser ? 'You' : 'AI Assistant'}</span>
                    <span class="time">${new Date(msg.timestamp).toLocaleTimeString()}</span>
                </div>
                <div class="message-content">${formattedContent}</div>
                ${!isUser && msg.content.includes('```') ? `
                    <div class="message-actions">
                        <button onclick="copyCode(this)" data-code="${encodeURIComponent(extractCode(msg.content))}">📋 复制代码</button>
                        <button onclick="applyCode(this)" data-code="${encodeURIComponent(extractCode(msg.content))}">✨ 应用到编辑器</button>
                    </div>
                ` : ''}
            </div>
        `;
    }).join('');

    console.log('🔵 [DEBUG] messagesHtml 生成完成，长度:', messagesHtml.length);

    return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>AI Assistant Chat</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        
        body {
            font-family: var(--vscode-font-family);
            background-color: var(--vscode-sideBar-background);
            color: var(--vscode-foreground);
            height: 100vh;
            display: flex;
            flex-direction: column;
        }
        
        .chat-container {
            flex: 1;
            overflow-y: auto;
            padding: 20px;
            display: flex;
            flex-direction: column;
            gap: 16px;
        }
        
        .message {
            max-width: 85%;
            padding: 12px 16px;
            border-radius: 12px;
            box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
        }
        
        .message.user {
            background-color: var(--vscode-button-background);
            color: var(--vscode-button-foreground);
        }
        
        .message.assistant {
            background-color: var(--vscode-editor-background);
            border: 1px solid var(--vscode-widget-border);
        }
        
        .message-header {
            display: flex;
            align-items: center;
            gap: 8px;
            margin-bottom: 8px;
            font-size: 0.85em;
            opacity: 0.8;
        }
        
        .avatar {
            font-size: 1.2em;
        }
        
        .role {
            font-weight: 600;
        }
        
        .time {
            margin-left: auto;
            font-size: 0.75em;
            opacity: 0.6;
        }
        
        .message-content {
            line-height: 1.6;
            white-space: pre-wrap;
            word-wrap: break-word;
        }
        
        .message-content pre {
            background-color: var(--vscode-textCodeBlock-background);
            padding: 12px;
            border-radius: 6px;
            overflow-x: auto;
            margin: 8px 0;
        }
        
        .message-content code {
            font-family: var(--vscode-editor-font-family);
            font-size: 0.9em;
            background-color: var(--vscode-textCodeBlock-background);
            padding: 2px 4px;
            border-radius: 3px;
        }
        
        .message-content pre code {
            background-color: transparent;
            padding: 0;
        }
        
        .message-actions {
            margin-top: 8px;
            display: flex;
            gap: 8px;
        }
        
        .message-actions button {
            background-color: var(--vscode-button-secondaryBackground);
            color: var(--vscode-button-secondaryForeground);
            border: none;
            padding: 6px 12px;
            border-radius: 4px;
            cursor: pointer;
            font-size: 0.85em;
            transition: background-color 0.2s;
        }
        
        .message-actions button:hover {
            background-color: var(--vscode-button-secondaryHoverBackground);
        }
        
        .input-container {
            padding: 16px;
            background: linear-gradient(to bottom, var(--vscode-editor-background), var(--vscode-sideBar-background));
            border-top: 1px solid var(--vscode-widget-border);
            box-shadow: 0 -2px 8px rgba(0, 0, 0, 0.05);
        }
        
        .input-wrapper {
            display: flex;
            gap: 10px;
            align-items: flex-end;
            position: relative;
        }
        
        #messageInput {
            flex: 1;
            min-height: 60px;
            max-height: 150px;
            padding: 14px 16px;
            border: 2px solid var(--vscode-input-border);
            border-radius: 12px;
            background-color: var(--vscode-input-background);
            color: var(--vscode-input-foreground);
            font-family: var(--vscode-font-family);
            font-size: 14px;
            line-height: 1.5;
            resize: vertical;
            outline: none;
            transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
            box-shadow: 0 2px 4px rgba(0, 0, 0, 0.05);
        }
        
        #messageInput:hover {
            border-color: var(--vscode-button-background);
            box-shadow: 0 4px 8px rgba(0, 0, 0, 0.1);
        }
        
        #messageInput:focus {
            border-color: var(--vscode-focusBorder);
            box-shadow: 0 0 0 3px rgba(var(--vscode-focusBorder-rgb, 0, 120, 212), 0.2), 0 4px 12px rgba(0, 0, 0, 0.15);
            transform: translateY(-1px);
        }
        
        #messageInput::placeholder {
            color: var(--vscode-descriptionForeground);
            opacity: 0.7;
        }
        
        #messageInput:disabled {
            opacity: 0.6;
            cursor: not-allowed;
            background-color: var(--vscode-disabledBackground);
        }
        
        #sendButton {
            padding: 14px 24px;
            background: linear-gradient(135deg, var(--vscode-button-background) 0%, var(--vscode-button-hoverBackground) 100%);
            color: var(--vscode-button-foreground);
            border: none;
            border-radius: 12px;
            cursor: pointer;
            font-size: 14px;
            font-weight: 600;
            letter-spacing: 0.5px;
            transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
            white-space: nowrap;
            box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
            position: relative;
            overflow: hidden;
            min-width: 90px;
            height: fit-content;
        }
        
        #sendButton::before {
            content: '';
            position: absolute;
            top: 50%;
            left: 50%;
            width: 0;
            height: 0;
            border-radius: 50%;
            background: rgba(255, 255, 255, 0.3);
            transform: translate(-50%, -50%);
            transition: width 0.6s, height 0.6s;
        }
        
        #sendButton:hover:not(:disabled) {
            transform: translateY(-2px);
            box-shadow: 0 6px 12px rgba(0, 0, 0, 0.2);
            background: linear-gradient(135deg, var(--vscode-button-hoverBackground) 0%, var(--vscode-button-background) 100%);
        }
        
        #sendButton:hover:not(:disabled)::before {
            width: 300px;
            height: 300px;
        }
        
        #sendButton:active:not(:disabled) {
            transform: translateY(0);
            box-shadow: 0 2px 4px rgba(0, 0, 0, 0.15);
        }
        
        #sendButton:disabled {
            opacity: 0.5;
            cursor: not-allowed;
            transform: none;
            box-shadow: none;
            background: var(--vscode-disabledBackground);
        }
        
        /* 发送按钮图标动画 */
        #sendButton:not(:disabled)::after {
            content: ' ➤';
            display: inline-block;
            transition: transform 0.3s ease;
        }
        
        #sendButton:hover:not(:disabled)::after {
            transform: translateX(3px);
        }

        .toolbar {
            padding: 8px 16px;
            background-color: var(--vscode-editor-background);
            border-bottom: 1px solid var(--vscode-widget-border);
            display: flex;
            justify-content: space-between;
            align-items: center;
        }
        
        .toolbar-title {
            font-weight: 600;
            font-size: 1.1em;
        }
        
        .toolbar-actions {
            display: flex;
            gap: 8px;
        }
        
        .toolbar-actions button {
            background-color: transparent;
            border: 1px solid var(--vscode-button-border);
            color: var(--vscode-foreground);
            padding: 4px 12px;
            border-radius: 4px;
            cursor: pointer;
            font-size: 0.85em;
            transition: all 0.2s;
        }
        
        .toolbar-actions button:hover {
            background-color: var(--vscode-button-hoverBackground);
        }
        
        .loading-indicator {
            text-align: center;
            padding: 20px;
            color: var(--vscode-descriptionForeground);
            font-style: italic;
        }
        
        .empty-state {
            text-align: center;
            padding: 60px 20px;
            color: var(--vscode-descriptionForeground);
        }
        
        .empty-state-icon {
            font-size: 4em;
            margin-bottom: 16px;
        }
        
        .empty-state-text {
            font-size: 1.1em;
            margin-bottom: 8px;
        }
        
        .empty-state-hint {
            font-size: 0.9em;
            opacity: 0.7;
        }
    </style>
</head>
<body>
    <div class="toolbar">
        <div class="toolbar-title">💬 AI Assistant</div>
        <div class="toolbar-actions">
            <button onclick="clearChat()">🗑️ 清空</button>
        </div>
    </div>
    
    <div class="chat-container" id="chatContainer">
        ${messages.length === 0 ? `
            <div class="empty-state">
                <div class="empty-state-icon">🤖</div>
                <div class="empty-state-text">欢迎使用 AI Assistant！</div>
                <div class="empty-state-hint">在下方输入框中输入您的问题，开始对话吧~</div>
            </div>
        ` : messagesHtml}
        ${isLoading ? '<div class="loading-indicator">🤖 AI 正在思考中...</div>' : ''}
    </div>
    
    <div class="input-container">
        <div class="input-wrapper">
            <textarea 
                id="messageInput" 
                placeholder="✨ 输入您的问题... (按 Enter 发送，Shift+Enter 换行)"
                onkeydown="handleKeyDown(event)"
                rows="3"
            ></textarea>
            <button id="sendButton" onclick="sendMessage()" ${isLoading ? 'disabled' : ''}>
                ${isLoading ? '⏳ 发送中...' : '🚀 发送'}
            </button>
        </div>
    </div>
    
    <script>
        const vscode = acquireVsCodeApi();
        const chatContainer = document.getElementById('chatContainer');
        const messageInput = document.getElementById('messageInput');
        const sendButton = document.getElementById('sendButton');
        
        // 自动滚动到底部
        setTimeout(() => {
            chatContainer.scrollTop = chatContainer.scrollHeight;
        }, 100);
        
        // 自动调整文本框高度
        function autoResizeTextarea() {
            messageInput.style.height = 'auto';
            messageInput.style.height = Math.min(messageInput.scrollHeight, 150) + 'px';
        }
        
        // 监听输入事件
        messageInput.addEventListener('input', autoResizeTextarea);
        
        // 处理键盘事件
        function handleKeyDown(event) {
            if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                sendMessage();
            }
        }
        
        // 发送消息
        function sendMessage() {
            const message = messageInput.value.trim();
            if (!message) return;
            
            // 添加发送动画效果
            sendButton.style.transform = 'scale(0.95)';
            setTimeout(() => {
                sendButton.style.transform = '';
            }, 150);
            
            // 禁用输入框和按钮
            messageInput.disabled = true;
            sendButton.disabled = true;
            sendButton.innerHTML = '⏳ 发送中...';
            messageInput.value = '';
            messageInput.style.height = 'auto';
            
            // 发送消息到扩展
            vscode.postMessage({
                command: 'sendMessage',
                text: message
            });
        }
        
        // 清空聊天
        function clearChat() {
            if (confirm('确定要清空所有聊天记录吗？')) {
                vscode.postMessage({
                    command: 'clearChat'
                });
            }
        }
        
        // 复制代码
        function copyCode(button) {
            const code = decodeURIComponent(button.getAttribute('data-code'));
            vscode.postMessage({
                command: 'copyCode',
                code: code
            });
        }
        
        // 应用代码
        function applyCode(button) {
            const code = decodeURIComponent(button.getAttribute('data-code'));
            vscode.postMessage({
                command: 'applyCode',
                code: code
            });
        }
        
        // 启用输入框（当收到新消息后）
        window.addEventListener('message', event => {
            const message = event.data;
            if (message.command === 'enableInput') {
                messageInput.disabled = false;
                sendButton.disabled = false;
                sendButton.innerHTML = '🚀 发送';
                messageInput.focus();
            }
        });

    </script>
</body>
</html>`;
}

// 格式化消息内容
function formatMessageContent(content: string): string {
    // 转义 HTML
    let html = content
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    
    // 代码块
    html = html.replace(/```(\w+)?\n([\s\S]*?)```/g, (_, lang, code) => {
        return `<pre><code class="language-${lang || 'plaintext'}">${escapeHtml(code.trim())}</code></pre>`;
    });
    
    // 行内代码
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
    
    // 粗体
    html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    
    // 斜体
    html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    
    // 换行
    html = html.replace(/\n/g, '<br>');
    
    return html;
}

// 转义 HTML
function escapeHtml(text: string): string {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

// 提取代码块中的代码
function extractCode(content: string): string {
    const codeMatch = content.match(/```(?:\w+)?\n([\s\S]*?)```/);
    return codeMatch ? codeMatch[1] : content;
}

export function deactivate() {}
