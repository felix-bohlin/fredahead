# Agent instructions

## Git workflow

Work directly on `main`: commit there and push to `origin main`. Don't create feature branches or pull requests, even if the session started on a `claude/...` branch. This holds until the repo owner says otherwise.

Push once, when the session's work is done, not after each commit: every push to `main` runs CI and a deploy on the account's Actions minutes.

## OPUI upstream log

Fredahead doubles as a stress test of Open Props UI (`opui-css`), and [`docs/opui-log.md`](docs/opui-log.md) is the log of what it teaches. Whenever you learn something that could go upstream (a bug, a gap, a workaround, a component or fix worth porting), in the same session:

1. Add an entry to the log: what happened, the workaround in Fredahead and a suggestion.
2. Vet the entry with the `opui-vet` agent (`.claude/agents/opui-vet.md`), and write its `Checked` line and refined suggestion under the entry. The agent reads the library's source, so add `felix-bohlin/ui` to the session first if it isn't attached.
3. When an entry is added, retitled, resolved or withdrawn, write the output of `node scripts/opui-index.ts` to the body of [felix-bohlin/ui#443](https://github.com/felix-bohlin/ui/issues/443). That issue is the library's index of the open entries.

## Copy

All UI text (`messages/sv.json`, `messages/en.json`) is written in Fredahead's playful early-2000s voice. Write new or changed copy the same way: see `docs/voice.md`.
