import * as vscode from 'vscode';
import { AuthManager } from './authManager';
import { ClaudeStatusBar } from './statusBar';
import { fetchUsage, AuthError, UsageData, formatCountdown } from './usageClient';

let pollingTimer: ReturnType<typeof setInterval> | undefined;
let countdownTimer: ReturnType<typeof setInterval> | undefined;
let lastData: UsageData | undefined;
let outputChannel: vscode.OutputChannel;

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  outputChannel = vscode.window.createOutputChannel('Claude Counter');
  context.subscriptions.push(outputChannel);

  const auth = new AuthManager(context.secrets);
  const bar = new ClaudeStatusBar();
  context.subscriptions.push(bar);

  const log = (msg: string) => {
    outputChannel.appendLine(`[${new Date().toLocaleTimeString()}] ${msg}`);
  };

  // Comando: configurar token
  context.subscriptions.push(
    vscode.commands.registerCommand('claudeCounter.setSessionToken', async () => {
      const ok = await auth.promptAndSave();
      if (ok) {
        await doRefresh(auth, bar, log);
        startPolling(auth, bar, log, context);
      }
    })
  );

  // Comando: atualizar agora
  context.subscriptions.push(
    vscode.commands.registerCommand('claudeCounter.refresh', async () => {
      if (!(await auth.hasCredentials())) {
        vscode.window.showInformationMessage('Claude Counter não configurado.', 'Configurar Agora')
          .then((sel) => {
            if (sel === 'Configurar Agora') {
              vscode.commands.executeCommand('claudeCounter.setSessionToken');
            }
          });
        return;
      }
      await doRefresh(auth, bar, log);
    })
  );

  // Comando: limpar credenciais
  context.subscriptions.push(
    vscode.commands.registerCommand('claudeCounter.clearCredentials', async () => {
      await auth.clearCredentials();
      stopPolling();
      bar.showUnconfigured();
      vscode.window.showInformationMessage('Claude Counter: Credenciais removidas.');
    })
  );

  // Comando: mostrar detalhes / log de depuração
  context.subscriptions.push(
    vscode.commands.registerCommand('claudeCounter.showDetails', () => {
      if (lastData) {
        showDetailsPanel(lastData, outputChannel);
      }
      outputChannel.show(true);
    })
  );

  // Inicialização
  if (await auth.hasCredentials()) {
    bar.showLoading();
    await doRefresh(auth, bar, log);
    startPolling(auth, bar, log, context);
  } else {
    bar.showUnconfigured();
  }
}

async function doRefresh(
  auth: AuthManager,
  bar: ClaudeStatusBar,
  log: (msg: string) => void
): Promise<void> {
  bar.showLoading();

  const sessionKey = await auth.getSessionKey();
  const orgId = await auth.getOrgId();

  if (!sessionKey || !orgId) {
    bar.showUnconfigured();
    return;
  }

  try {
    const data = await fetchUsage(orgId, sessionKey, log);
    lastData = data;
    bar.update(data);
    scheduleWindowRefresh(auth, bar, log, data);
  } catch (err) {
    if (err instanceof AuthError) {
      log(`[doRefresh] AuthError: ${err.message}`);
      bar.showError('Token expirado — clique para reconfigurar');
      vscode.window.showWarningMessage(`Claude Counter: ${err.message}`, 'Reconfigurar')
        .then((sel) => {
          if (sel === 'Reconfigurar') {
            vscode.commands.executeCommand('claudeCounter.setSessionToken');
          }
        });
    } else {
      const msg = err instanceof Error ? err.message : String(err);
      log(`[doRefresh] Erro: ${msg}`);
      bar.showError(`Erro: ${msg}`);
    }
  }
}

function startPolling(
  auth: AuthManager,
  bar: ClaudeStatusBar,
  log: (msg: string) => void,
  context: vscode.ExtensionContext
): void {
  stopPolling();

  const config = vscode.workspace.getConfiguration('claudeCounter');
  const intervalSec = config.get<number>('refreshIntervalSeconds', 60);

  log(`[polling] iniciando com intervalo de ${intervalSec}s`);

  pollingTimer = setInterval(async () => {
    if (await auth.hasCredentials()) {
      await doRefresh(auth, bar, log);
    }
  }, intervalSec * 1000);

  countdownTimer = setInterval(() => {
    if (lastData) {
      bar.update(lastData);
    }
  }, 30_000);

  context.subscriptions.push({ dispose: stopPolling });
}

function stopPolling(): void {
  if (pollingTimer !== undefined) {
    clearInterval(pollingTimer);
    pollingTimer = undefined;
  }
  if (countdownTimer !== undefined) {
    clearInterval(countdownTimer);
    countdownTimer = undefined;
  }
}

function scheduleWindowRefresh(
  auth: AuthManager,
  bar: ClaudeStatusBar,
  log: (msg: string) => void,
  data: UsageData
): void {
  for (const w of [data.session, data.weekly]) {
    if (!w) continue;
    const msUntilReset = w.resetsAt.getTime() - Date.now();
    if (msUntilReset > 0 && msUntilReset < 8 * 60 * 60 * 1000) {
      setTimeout(() => doRefresh(auth, bar, log), msUntilReset + 5000);
    }
  }
}

function showDetailsPanel(data: UsageData, channel: vscode.OutputChannel): void {
  channel.appendLine('');
  channel.appendLine('═══════════════════════════════════════');
  channel.appendLine('         CLAUDE COUNTER — DETALHES     ');
  channel.appendLine('═══════════════════════════════════════');

  if (data.session) {
    channel.appendLine(`SESSÃO (5h): ${data.session.percentUtilized.toFixed(2)}%`);
    channel.appendLine(`  Reset em: ${formatCountdown(data.session.resetsAt)}`);
    channel.appendLine(`  Reset às: ${data.session.resetsAt.toLocaleString()}`);
  } else {
    channel.appendLine('SESSÃO: não disponível');
  }

  if (data.weekly) {
    channel.appendLine(`SEMANAL (7d): ${data.weekly.percentUtilized.toFixed(2)}%`);
    channel.appendLine(`  Reset em: ${formatCountdown(data.weekly.resetsAt)}`);
    channel.appendLine(`  Reset às: ${data.weekly.resetsAt.toLocaleString()}`);
  } else {
    channel.appendLine('SEMANAL: não disponível');
  }

  channel.appendLine(`Atualizado: ${data.fetchedAt.toLocaleString()}`);

  if (data.rawResponse) {
    channel.appendLine('');
    channel.appendLine('--- Resposta bruta da API ---');
    channel.appendLine(JSON.stringify(data.rawResponse, null, 2));
  }

  channel.appendLine('═══════════════════════════════════════');
}

export function deactivate(): void {
  stopPolling();
}
