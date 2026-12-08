import { Platform } from 'react-native';

export async function copiarTexto(texto: string): Promise<boolean> {
  const valor = texto.trim();
  if (!valor) return false;

  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(valor);
      return true;
    } catch {
      /* tenta o fallback abaixo */
    }
  }

  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const area = document.createElement('textarea');
    area.value = valor;
    area.setAttribute('readonly', 'true');
    area.style.position = 'fixed';
    area.style.top = '0';
    area.style.left = '0';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.focus();
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    if (ok) return true;
  }

  return false;
}
