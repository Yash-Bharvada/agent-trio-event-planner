/**
 * Incremental parser for text/event-stream. Chunks may split lines or events anywhere,
 * so input is buffered until a line terminator arrives. Only `data:` fields are used.
 */
export interface SseParser {
  push(chunk: string): void;
  flush(): void;
}

export function createSseParser(onData: (data: string) => void): SseParser {
  let buffer = '';
  let dataLines: string[] = [];

  const dispatch = () => {
    if (dataLines.length === 0) return;
    onData(dataLines.join('\n'));
    dataLines = [];
  };

  const handleLine = (line: string) => {
    if (line === '') {
      dispatch();
      return;
    }
    if (line.startsWith(':')) return;

    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    const rawValue = colon === -1 ? '' : line.slice(colon + 1);
    const value = rawValue.startsWith(' ') ? rawValue.slice(1) : rawValue;

    if (field === 'data') dataLines.push(value);
  };

  return {
    push(chunk) {
      buffer += chunk;
      const lines = buffer.split(/\r\n|\n|\r/);
      buffer = lines.pop() ?? '';
      lines.forEach(handleLine);
    },
    flush() {
      if (buffer !== '') handleLine(buffer);
      buffer = '';
      dispatch();
    },
  };
}
