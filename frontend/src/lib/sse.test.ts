import { describe, expect, it } from 'vitest';
import { createSseParser } from './sse';

function collect(chunks: string[], flush = true): string[] {
  const events: string[] = [];
  const parser = createSseParser((data) => events.push(data));
  chunks.forEach((chunk) => parser.push(chunk));
  if (flush) parser.flush();
  return events;
}

describe('createSseParser', () => {
  it('emits one event per blank-line-terminated block', () => {
    expect(collect(['data: one\n\ndata: two\n\n'])).toEqual(['one', 'two']);
  });

  it('reassembles events split across arbitrary chunk boundaries', () => {
    expect(collect(['da', 'ta: {"ty', 'pe":"x"}\n', '\ndata: y\n\n'])).toEqual(['{"type":"x"}', 'y']);
  });

  it('joins multi-line data fields with newlines', () => {
    expect(collect(['data: line one\ndata: line two\n\n'])).toEqual(['line one\nline two']);
  });

  it('accepts CRLF terminators and ignores comments and other fields', () => {
    expect(collect([': keep-alive\r\nevent: message\r\ndata: ok\r\n\r\n'])).toEqual(['ok']);
  });

  it('emits a trailing event that was not followed by a blank line once flushed', () => {
    expect(collect(['data: tail'], true)).toEqual(['tail']);
    expect(collect(['data: tail'], false)).toEqual([]);
  });
});
