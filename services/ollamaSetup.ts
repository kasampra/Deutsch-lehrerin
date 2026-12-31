import { AIError } from './aiProvider';

/** Asks the learner's own Ollama to download a model. Ollama keeps finished parts, so a retry continues. */
export async function downloadOllamaModel(
  model: string,
  onProgress: (loaded: number, total: number) => void,
  signal: AbortSignal,
  baseUrl = 'http://localhost:11434',
): Promise<void> {
  const response = await fetch(`${baseUrl}/api/pull`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model }),
    signal,
  });
  if (!response.ok) throw new AIError(`Ollama error: ${response.status} ${response.statusText}`, response.status);

  // One JSON object per line. The model comes in several parts, each with its own size.
  const parts = new Map<string, { completed: number; total: number }>();
  let finished = false;
  const readLine = (line: string) => {
    if (!line.trim()) return;
    const event = JSON.parse(line);
    if (event.error) throw new Error(event.error);
    if (event.status === 'success') finished = true;
    if (event.digest && event.total) {
      parts.set(event.digest, { completed: event.completed ?? 0, total: event.total });
      const sum = (key: 'completed' | 'total') => [...parts.values()].reduce((all, part) => all + part[key], 0);
      onProgress(sum('completed'), sum('total'));
    }
  };

  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  let rest = '';
  for (;;) {
    const { done, value } = await reader.read();
    rest += decoder.decode(value, { stream: !done });
    const lines = rest.split('\n');
    rest = lines.pop()!;
    lines.forEach(readLine);
    if (done) break;
  }
  readLine(rest);
  if (!finished) throw new Error('The download stopped early.');
}
