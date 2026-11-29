import { eventSchemas, type IdentifyEvent } from './schemas';

export function createSseParser(onEvent: (event: IdentifyEvent) => void) {
  let buffer = '';
  let name = '';
  let data: string[] = [];

  function line(value: string) {
    if (!value) {
      if (name && data.length && Object.hasOwn(eventSchemas, name)) {
        const event = name as IdentifyEvent['event'];
        const parsed = eventSchemas[event].parse(JSON.parse(data.join('\n')));
        onEvent({ event, data: parsed } as IdentifyEvent);
      }
      name = '';
      data = [];
      return;
    }
    if (value.startsWith(':')) return;
    const separator = value.indexOf(':');
    const field = separator < 0 ? value : value.slice(0, separator);
    const content = separator < 0 ? '' : value.slice(separator + 1).replace(/^ /, '');
    if (field === 'event') name = content;
    if (field === 'data') data.push(content);
  }

  function push(chunk: string, end = false) {
    buffer += chunk;
    let start = 0;
    for (let index = 0; index < buffer.length; index++) {
      const character = buffer[index];
      if (character !== '\n' && character !== '\r') continue;
      if (character === '\r' && index === buffer.length - 1 && !end) break;
      line(buffer.slice(start, index));
      if (character === '\r' && buffer[index + 1] === '\n') index++;
      start = index + 1;
    }
    buffer = buffer.slice(start);
    if (end) {
      if (buffer) line(buffer);
      line('');
      buffer = '';
    }
  }

  return { push, finish: () => push('', true) };
}
