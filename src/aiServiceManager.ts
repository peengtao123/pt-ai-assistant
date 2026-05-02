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

        switch (provider) {
            case 'deepseek':
                if (!this.checkDeepSeekConfig()) {
                    throw new Error('DeepSeek API Key 未配置，请在设置中配置 ai-assistant.deepseekApiKey');
                }
                await this.sendDeepSeekRequest(messages, onChunk);
                break;
            
            case 'copilot':
            case 'auto':
            default:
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
        // 转换为 VS Code 的消息格式
        const lmMessages: vscode.LanguageModelChatMessage[] = [];
        
        for (const msg of messages) {
            if (msg.role === 'system' || msg.role === 'user') {
                lmMessages.push(vscode.LanguageModelChatMessage.User(msg.content));
            } else {
                lmMessages.push(vscode.LanguageModelChatMessage.Assistant(msg.content));
            }
        }

        // 获取模型
        let models = await vscode.lm.selectChatModels({});
        
        // 如果指定使用 Copilot
        const provider = this.getModelProvider();
        if (provider === 'copilot' && (!models || models.length === 0)) {
            models = await vscode.lm.selectChatModels({ vendor: 'copilot' });
        }

        if (!models || models.length === 0) {
            throw new Error('没有可用的语言模型。请确保已安装并登录 GitHub Copilot，或在设置中选择其他模型提供商');
        }

        const model = models[0];
        const response = await model.sendRequest(
            lmMessages,
            {},
            new vscode.CancellationTokenSource().token
        );

        // 流式接收响应
        for await (const chunk of response.text) {
            onChunk(chunk);
        }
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

        if (!apiKey) {
            throw new Error('DeepSeek API Key 未配置');
        }

        try {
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

            // 处理流式响应
            return new Promise((resolve, reject) => {
                let fullContent = '';
                
                response.data.on('data', (chunk: Buffer) => {
                    const lines = chunk.toString().split('\n').filter(line => line.trim() !== '');
                    
                    for (const line of lines) {
                        if (line.startsWith('data: ')) {
                            const data = line.slice(6); // 移除 "data: " 前缀
                            
                            if (data === '[DONE]') {
                                resolve();
                                return;
                            }

                            try {
                                const parsed: DeepSeekStreamChunk = JSON.parse(data);
                                const content = parsed.choices[0]?.delta?.content || '';
                                
                                if (content) {
                                    fullContent += content;
                                    onChunk(content);
                                }
                            } catch (e) {
                                console.error('解析 DeepSeek 响应失败:', e);
                            }
                        }
                    }
                });

                response.data.on('end', () => {
                    resolve();
                });

                response.data.on('error', (error: Error) => {
                    reject(error);
                });
            });

        } catch (error) {
            if (axios.isAxiosError(error)) {
                const errorMsg = error.response?.data?.error?.message || error.message;
                throw new Error(`DeepSeek API 请求失败: ${errorMsg}`);
            }
            throw error;
        }
    }
}
