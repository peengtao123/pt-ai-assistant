// 'vscode' 模块包含 VS Code 扩展性 API
// 导入该模块并在下面的代码中使用别名 vscode 引用它
import * as vscode from 'vscode';

// 当你的扩展被激活时调用此方法
// 你的扩展在命令首次执行时被激活
export function activate(context: vscode.ExtensionContext) {

	// 使用控制台输出诊断信息 (console.log) 和错误 (console.error)
	// 这行代码只会在你的扩展激活时执行一次
	console.log('恭喜，你的扩展 "pt-ai-assistant" 现已激活！');

	// 命令已在 package.json 文件中定义
	// 现在通过 registerCommand 提供命令的实现
	// commandId 参数必须与 package.json 中的 command 字段匹配
	const disposable = vscode.commands.registerCommand('pt-ai-assistant.helloWorld', () => {
		// 你在这里放置的代码将在每次执行命令时运行
		// 向用户显示消息框
		vscode.window.showInformationMessage('Hello World from aaap!');
	});

	context.subscriptions.push(disposable);
}

// 当你的扩展被停用时调用此方法
export function deactivate() {}
