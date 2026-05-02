import * as vscode from 'vscode';
import axios from 'axios';

// AI 提供商类型
export type ModelProvider = 'auto' | 'copilot' | 'deepseek';

// 消息接口
export interface ChatMessage {
    role: 'system' | 'user' | 'assistant';
    content: string;
}

// DeepSeek API 响应接口
interface DeepSeekResponse {
    id: string;
    object: string;
    created: number;
    model: string;
    choices: Array<{
        index: number;
        message: {
            role: string;
            content: string;
        };
        finish_reason: string;
    }>;
    usage: {
        prompt_tokens: number;
        completion_tokens: number;
        total_tokens: number;
    };
}

// DeepSeek 流式响应块
interface DeepSeekStreamChunk {
    id: string;
    object: string;
    created: number;
    model: string;
    choices: Array<{
        index: number;
        delta: {
            role?: string;
            content?: string;
        };
        finish_reason: string | null;
    }>;
}

/**
 * AI 服务管理器 - 统一管理多个 AI 提供商
 */
export class AIServiceManager {
    private context: vscode.ExtensionContext;

    constructor(context: vscode.ExtensionContext) {
        this.context = context;
    }

    /**
     * 获取当前配置的模型提供商
     */
    getModelProvider(): ModelProvider {
        const config = vscode.workspace.getConfiguration('ai-assistant');
        return config.get<ModelProvider>('modelProvider', 'auto');
    }

    /**
     * 检查 DeepSeek 配置是否完整
     */
    checkDeepSeekConfig(): boolean {
        const config = vscode.workspace.getConfiguration('ai-assistant');
        const apiKey = config.get<string>('deepseekApiKey', '');
        return apiKey.length > 0;
    }

    /**
     * 发送聊天请求（统一接口）
     * @param messages 消息历史
     * @param onChunk 流式响应回调函数
     */
    async sendChatRequest(
        messages: ChatMessage[],
        onChunk: (chunk: string) => void
    ): Promise<void> {
        const provider = this.getModelProvider();
        
        console.log('🔵 [AIServiceManager] 当前选择的提供商:', provider);

        switch (provider) {
            case 'deepseek':
                console.log('🔵 [AIServiceManager] 使用 DeepSeek API');
                if (!this.checkDeepSeekConfig()) {
                    console.error('🔴 [AIServiceManager] ❌ DeepSeek API Key 未配置');
                    throw new Error('DeepSeek API Key 未配置，请在设置中配置 ai-assistant.deepseekApiKey');
                }
                console.log('🔵 [AIServiceManager] ✅ DeepSeek API Key 已配置');
                await this.sendDeepSeekRequest(messages, onChunk);
                break;
            
            case 'copilot':
                console.log('🔵 [AIServiceManager] 使用 GitHub Copilot');
            case 'auto':
            default:
                console.log('🔵 [AIServiceManager] 使用 VS Code Language Model API');
                await this.sendVsCodeLmRequest(messages, onChunk);
                break;
        }
    }

    /**
     * 使用 VS Code Language Model API 发送请求
     */
    private async sendVsCodeLmRequest(
        messages: ChatMessage[],
        onChunk: (chunk: string) => void
    ): Promise<void> {
        console.log('🔵 [VSCode LM] 准备发送请求...');
        console.log('🔵 [VSCode LM] 消息数量:', messages.length);
        
        // 转换为 VS Code 的消息格式
        const lmMessages: vscode.LanguageModelChatMessage[] = [];
        
        for (const msg of messages) {
            if (msg.role === 'system' || msg.role === 'user') {
                lmMessages.push(vscode.LanguageModelChatMessage.User(msg.content));
            } else {
                lmMessages.push(vscode.LanguageModelChatMessage.Assistant(msg.content));
            }
        }

        console.log('🔵 [VSCode LM] 正在获取可用模型...');
        
        // 获取模型
        let models = await vscode.lm.selectChatModels({});
        
        console.log('🔵 [VSCode LM] 第一次查询结果:', models?.length || 0, '个模型');
        
        // 如果指定使用 Copilot
        const provider = this.getModelProvider();
        if (provider === 'copilot' && (!models || models.length === 0)) {
            console.log('🔵 [VSCode LM] 尝试指定查询 Copilot...');
            models = await vscode.lm.selectChatModels({ vendor: 'copilot' });
            console.log('🔵 [VSCode LM] Copilot 查询结果:', models?.length || 0, '个模型');
        }

        if (!models || models.length === 0) {
            console.error('🔴 [VSCode LM] ❌ 没有可用的语言模型');
            throw new Error('没有可用的语言模型。请确保已安装并登录 GitHub Copilot，或在设置中选择其他模型提供商');
        }

        const model = models[0];
        console.log('🔵 [VSCode LM] ✅ 选择模型:', model.name || model.id || 'unknown');
        console.log('🔵 [VSCode LM] 正在发送请求...');
        
        const response = await model.sendRequest(
            lmMessages,
            {},
            new vscode.CancellationTokenSource().token
        );

        console.log('🔵 [VSCode LM] ✅ 请求成功，开始接收流式响应...');

        // 流式接收响应
        let chunkCount = 0;
        for await (const chunk of response.text) {
            chunkCount++;
            
            // 每 20 个 chunk 输出一次调试信息
            if (chunkCount % 20 === 0) {
                console.log('🔵 [VSCode LM] 已接收', chunkCount, '个数据块');
            }
            
            onChunk(chunk);
        }
        
        console.log('🔵 [VSCode LM] ✅ 流式响应完成！总共接收', chunkCount, '个数据块');
    }

    /**
     * 使用 DeepSeek API 发送请求
     */
    private async sendDeepSeekRequest(
        messages: ChatMessage[],
        onChunk: (chunk: string) => void
    ): Promise<void> {
        const config = vscode.workspace.getConfiguration('ai-assistant');
        const apiKey = config.get<string>('deepseekApiKey', '');
        const model = config.get<string>('deepseekModel', 'deepseek-chat');

        console.log('🔵 [DeepSeek] 准备发送请求...');
        console.log('🔵 [DeepSeek] 模型:', model);
        console.log('🔵 [DeepSeek] API Key 长度:', apiKey.length);
        console.log('🔵 [DeepSeek] 消息数量:', messages.length);

        if (!apiKey) {
            console.error('🔴 [DeepSeek] ❌ API Key 为空');
            throw new Error('DeepSeek API Key 未配置');
        }

        try {
            console.log('🔵 [DeepSeek] 正在发送 HTTP 请求到 DeepSeek API...');
            
            const response = await axios.post(
                'https://api.deepseek.com/v1/chat/completions',
                {
                    model: model,
                    messages: messages,
                    stream: true, // 启用流式响应
                    temperature: 0.7,
                    max_tokens: 2000
                },
                {
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${apiKey}`
                    },
                    responseType: 'stream'
                }
            );

            console.log('🔵 [DeepSeek] ✅ HTTP 请求成功，状态码:', response.status);
            console.log('🔵 [DeepSeek] 开始接收流式响应...');

            // 处理流式响应
            return new Promise((resolve, reject) => {
                let fullContent = '';
                let chunkCount = 0;
                
                console.log('🔵 [DeepSeek] 设置流式响应处理器...');
                
                response.data.on('data', (chunk: Buffer) => {
                    const lines = chunk.toString().split('\n').filter(line => line.trim() !== '');
                    
                    for (const line of lines) {
                        if (line.startsWith('data: ')) {
                            const data = line.slice(6); // 移除 "data: " 前缀
                            
                            if (data === '[DONE]') {
                                console.log('🔵 [DeepSeek] ✅ 收到 [DONE] 信号，流式响应结束');
                                console.log('🔵 [DeepSeek] 总共接收', chunkCount, '个有效数据块');
                                console.log('🔵 [DeepSeek] 最终内容长度:', fullContent.length, '字符');
                                resolve();
                                return;
                            }

                            try {
                                const parsed: DeepSeekStreamChunk = JSON.parse(data);
                                const content = parsed.choices[0]?.delta?.content || '';
                                
                                if (content) {
                                    chunkCount++;
                                    fullContent += content;
                                    
                                    // 每 20 个 chunk 输出一次调试信息
                                    if (chunkCount % 20 === 0) {
                                        console.log('🔵 [DeepSeek] 已接收', chunkCount, '个数据块，当前长度:', fullContent.length);
                                    }
                                    
                                    onChunk(content);
                                }
                            } catch (e) {
                                console.error('🔴 [DeepSeek] 解析响应失败:', e);
                            }
                        }
                    }
                });

                response.data.on('end', () => {
                    console.log('🔵 [DeepSeek] 流结束事件触发');
                    resolve();
                });

                response.data.on('error', (error: Error) => {
                    console.error('🔴 [DeepSeek] ❌ 流式响应错误:', error);
                    reject(error);
                });
            });

        } catch (error) {
            console.error('🔴 [DeepSeek] ❌ 请求失败:', error);
            
            if (axios.isAxiosError(error)) {
                console.error('🔴 [DeepSeek] Axios 错误详情:');
                console.error('  - 状态码:', error.response?.status);
                console.error('  - 状态文本:', error.response?.statusText);
                console.error('  - 错误消息:', error.response?.data?.error?.message);
                console.error('  - 请求 URL:', error.config?.url);
                
                const errorMsg = error.response?.data?.error?.message || error.message;
                throw new Error(`DeepSeek API 请求失败: ${errorMsg}`);
            }
            
            console.error('🔴 [DeepSeek] 非 Axios 错误:', error);
            throw error;
        }
    }
}
