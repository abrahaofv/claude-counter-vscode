import * as vscode from 'vscode';
import { UsageData, WindowUsage, formatCountdown } from './usageClient';

const BAR_WIDTH = 12;

function buildBar(pct: number): string {
  const filled = Math.round((pct / 100) * BAR_WIDTH);
  const empty = BAR_WIDTH - filled;
  return `[${'█'.repeat(filled)}${'░'.repeat(empty)}]`;
}

function windowColor(pct: number): vscode.ThemeColor {
  if (pct >= 90) return new vscode.ThemeColor('statusBarItem.errorBackground');
  if (pct >= 75) return new vscode.ThemeColor('statusBarItem.warningBackground');
  return new vscode.ThemeColor('statusBarItem.remoteBackground');
}

function formatWindow(label: string, w: WindowUsage): string {
  const bar = buildBar(w.percentUtilized);
  const countdown = formatCountdown(w.resetsAt);
  return `${label}: ${w.percentUtilized.toFixed(1)}% ${bar} resets in ${countdown}`;
}

function buildTooltip(data: UsageData): vscode.MarkdownString {
  const md = new vscode.MarkdownString('', true);
  md.isTrusted = true;

  md.appendMarkdown('## Claude Usage\n\n');

  if (data.session) {
    const s = data.session;
    md.appendMarkdown(`**Sessão (5h):** ${s.percentUtilized.toFixed(2)}%\n`);
    md.appendMarkdown(`Reset: ${s.resetsAt.toLocaleTimeString()}\n\n`);
  }

  if (data.weekly) {
    const w = data.weekly;
    md.appendMarkdown(`**Semanal (7d):** ${w.percentUtilized.toFixed(2)}%\n`);
    md.appendMarkdown(`Reset: ${w.resetsAt.toLocaleDateString()} ${w.resetsAt.toLocaleTimeString()}\n\n`);
  }

  md.appendMarkdown(`*Atualizado: ${data.fetchedAt.toLocaleTimeString()}*\n\n`);
  md.appendMarkdown(`[Atualizar agora](command:claudeCounter.refresh)`);

  return md;
}

export class ClaudeStatusBar implements vscode.Disposable {
  private sessionItem: vscode.StatusBarItem;
  private weeklyItem: vscode.StatusBarItem;

  constructor() {
    // Priority alta para ficar visível, lado direito
    this.sessionItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 110);
    this.weeklyItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 109);

    this.sessionItem.command = 'claudeCounter.refresh';
    this.weeklyItem.command = 'claudeCounter.showDetails';

    this.showUnconfigured();
  }

  showUnconfigured(): void {
    this.sessionItem.text = '$(key) Claude Counter';
    this.sessionItem.tooltip = 'Clique para configurar o session token do Claude';
    this.sessionItem.command = 'claudeCounter.setSessionToken';
    this.sessionItem.backgroundColor = undefined;
    this.sessionItem.show();
    this.weeklyItem.hide();
  }

  showLoading(): void {
    this.sessionItem.text = '$(loading~spin) Claude...';
    this.sessionItem.tooltip = 'Carregando dados de uso...';
    this.sessionItem.command = 'claudeCounter.refresh';
    this.sessionItem.backgroundColor = undefined;
    this.sessionItem.show();
    this.weeklyItem.hide();
  }

  showError(message: string): void {
    this.sessionItem.text = '$(warning) Claude Counter';
    this.sessionItem.tooltip = message;
    this.sessionItem.command = 'claudeCounter.setSessionToken';
    this.sessionItem.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
    this.sessionItem.show();
    this.weeklyItem.hide();
  }

  update(data: UsageData): void {
    const tooltip = buildTooltip(data);
    const hasAny = data.session || data.weekly;

    if (data.session) {
      this.sessionItem.text = formatWindow('Session', data.session);
      this.sessionItem.backgroundColor = windowColor(data.session.percentUtilized);
      this.sessionItem.tooltip = tooltip;
      this.sessionItem.command = 'claudeCounter.refresh';
      this.sessionItem.show();
    } else if (!hasAny) {
      // Conectado mas sem dados de uso — mostra fallback em vez de sumir
      this.sessionItem.text = '$(pulse) Claude: conectado';
      this.sessionItem.tooltip = 'Dados de uso não disponíveis. Clique em "Mostrar Detalhes" para depurar.';
      this.sessionItem.command = 'claudeCounter.showDetails';
      this.sessionItem.backgroundColor = undefined;
      this.sessionItem.show();
    } else {
      this.sessionItem.hide();
    }

    if (data.weekly) {
      this.weeklyItem.text = formatWindow('Weekly', data.weekly);
      this.weeklyItem.backgroundColor = windowColor(data.weekly.percentUtilized);
      this.weeklyItem.tooltip = tooltip;
      this.weeklyItem.command = 'claudeCounter.showDetails';
      this.weeklyItem.show();
    } else {
      this.weeklyItem.hide();
    }
  }

  dispose(): void {
    this.sessionItem.dispose();
    this.weeklyItem.dispose();
  }
}
