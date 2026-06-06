import * as vscode from 'vscode';

const SECRET_SESSION_KEY = 'claudeCounter.sessionKey';
const SECRET_ORG_ID_KEY = 'claudeCounter.orgId';

export class AuthManager {
  constructor(private secrets: vscode.SecretStorage) {}

  async getSessionKey(): Promise<string | undefined> {
    return this.secrets.get(SECRET_SESSION_KEY);
  }

  async getOrgId(): Promise<string | undefined> {
    return this.secrets.get(SECRET_ORG_ID_KEY);
  }

  async saveCredentials(sessionKey: string, orgId: string): Promise<void> {
    await this.secrets.store(SECRET_SESSION_KEY, sessionKey);
    await this.secrets.store(SECRET_ORG_ID_KEY, orgId);
  }

  async clearCredentials(): Promise<void> {
    await this.secrets.delete(SECRET_SESSION_KEY);
    await this.secrets.delete(SECRET_ORG_ID_KEY);
  }

  async hasCredentials(): Promise<boolean> {
    const key = await this.getSessionKey();
    const org = await this.getOrgId();
    return !!key && !!org;
  }

  async promptAndSave(): Promise<boolean> {
    const sessionKey = await vscode.window.showInputBox({
      title: 'Claude Counter — Session Token',
      prompt: 'Cole o valor do cookie "sessionKey" do claude.ai',
      placeHolder: 'sk-ant-...',
      password: true,
      ignoreFocusOut: true,
      validateInput: (v) => (v.trim().length < 10 ? 'Token inválido' : null),
    });

    if (!sessionKey) {
      return false;
    }

    vscode.window.showInformationMessage('Claude Counter: Verificando credenciais...');

    try {
      const orgId = await this.discoverOrgId(sessionKey.trim());
      await this.saveCredentials(sessionKey.trim(), orgId);
      vscode.window.showInformationMessage(`Claude Counter: Conectado! (org: ${orgId.slice(0, 8)}...)`);
      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      vscode.window.showErrorMessage(`Claude Counter: Falha na autenticação — ${msg}`);
      return false;
    }
  }

  private async discoverOrgId(sessionKey: string): Promise<string> {
    const url = 'https://claude.ai/api/organizations';
    const res = await fetch(url, {
      headers: buildHeaders(sessionKey),
    });

    if (res.status === 401 || res.status === 403) {
      throw new Error('Token inválido ou expirado. Copie o cookie sessionKey novamente do browser.');
    }
    if (!res.ok) {
      throw new Error(`API retornou status ${res.status}`);
    }

    const data = (await res.json()) as Array<{ uuid: string; name?: string }>;
    if (!Array.isArray(data) || data.length === 0) {
      throw new Error('Nenhuma organização encontrada. Verifique se está logado no claude.ai.');
    }

    return data[0].uuid;
  }
}

export function buildHeaders(sessionKey: string): Record<string, string> {
  return {
    'Cookie': `sessionKey=${sessionKey}`,
    'Accept': 'application/json',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Referer': 'https://claude.ai/',
    'Origin': 'https://claude.ai',
    'anthropic-client-platform': 'web',
  };
}
