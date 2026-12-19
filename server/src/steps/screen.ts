// Step 3: the model writes the screen in OpenUI Lang, streamed. Lines go out only after they pass lint; a program
// that fails is dropped with `reset` and tried once more; after two failures the default screen goes out.
import type { ScreenEvent, ScreenRequest } from '../../../packages/api/src/index.ts';
import { defaultScreen, lint, promptFor, screenSystemPrompt } from '../../../packages/screen/src/index.ts';
import type { Known } from '../../../packages/screen/src/index.ts';
import type { Model } from '../model/index.ts';

const knownFor = ({ fn, groups }: ScreenRequest): Known => ({
  functionId: fn.id,
  groupIds: groups.map((group) => group.id),
  params: fn.params.map((param) => param.name),
});

/** One attempt. Yields the complete lines that pass the streaming check; returns the program when the whole passes lint. */
async function* attempt(model: Model, request: ScreenRequest, known: Known): AsyncGenerator<ScreenEvent, string | null> {
  let text = '';
  let sent = 0;
  try {
    for await (const piece of model.stream({ system: screenSystemPrompt, user: promptFor(request.fn, request.groups), effort: 'low' })) {
      text += piece;
      const end = text.lastIndexOf('\n') + 1;
      if (end <= sent) continue;
      // Leaving the loop cancels the model call; the full check below then fails on the same line.
      if (!lint(text.slice(0, end), known, { partial: true }).ok) break;
      yield { type: 'delta', text: text.slice(sent, end) };
      sent = end;
    }
  } catch (error) {
    console.error('screen: model call failed:', error instanceof Error ? error.message : error);
    text = '';
  }
  const result = lint(text, known);
  if (result.ok) {
    if (sent < text.length) yield { type: 'delta', text: text.slice(sent) };
    return text;
  }
  if (text) console.error('screen: program failed lint:', result.errors.slice(0, 5).join('; '));
  if (sent > 0) yield { type: 'reset' };
  return null;
}

/**
 * The events of one screen request: the remembered program, or up to two model attempts, or the default screen.
 * `remember` keeps a program that passed lint.
 */
export async function* screenEvents(
  model: Model | null,
  request: ScreenRequest,
  remembered: string | null,
  remember: (text: string) => Promise<void>,
): AsyncGenerator<ScreenEvent> {
  if (remembered !== null) {
    yield { type: 'delta', text: remembered };
    yield { type: 'done', cached: true, source: 'model' };
    return;
  }
  const known = knownFor(request);
  for (let i = 0; model && i < 2; i += 1) {
    const program = yield* attempt(model, request, known);
    if (program !== null) {
      await remember(program);
      yield { type: 'done', cached: false, source: 'model' };
      return;
    }
  }
  yield { type: 'delta', text: defaultScreen(request.fn, request.groups) };
  yield { type: 'done', cached: false, source: 'default' };
}

/** Server-sent events, one per ScreenEvent: `event: <type>` and `data: <the event as JSON>`. */
export function eventStream(events: AsyncGenerator<ScreenEvent>): Response {
  const encoder = new TextEncoder();
  const frame = (event: ScreenEvent) => encoder.encode(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const next = await events.next();
        if (next.done) controller.close();
        else controller.enqueue(frame(next.value));
      } catch (error) {
        console.error('screen: stream stopped:', error instanceof Error ? error.message : error);
        controller.enqueue(frame({ type: 'error', error: { code: 'upstream', message: 'The screen step stopped' } }));
        controller.close();
      }
    },
    async cancel() {
      await events.return(undefined);
    },
  });
  return new Response(body, { headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store' } });
}
