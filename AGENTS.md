# Agent instructions

## Git workflow

Work directly on `main`: commit there and push to `origin main`. Don't create feature branches or pull requests, even if the session started on a `claude/...` branch. This holds until the repo owner says otherwise.

## OPUI upstream log

Fredahead doubles as a stress test of Open Props UI (`opui-css`), and the body of [felix-bohlin/ui#443](https://github.com/felix-bohlin/ui/issues/443) is the log of what it teaches. Whenever you learn something that could go upstream (a bug, a gap, a workaround, a component or fix worth porting), edit that issue body in the same session to add it, so the log stays current. If `felix-bohlin/ui` isn't attached to the session, add it first.

The repo owner edits that body by hand too, and every write replaces the whole body. So make each edit a splice:

1. Fetch the body right before you write. A copy from earlier in the session may be missing the owner's latest edits.
2. Save it to a scratch file, copy it, and make your change in the copy with exact string edits. Touch only the entries your news is about (add one, update one, move one to Resolved). Keep every other line as you found it, wording, order and formatting included, even where you'd write it differently.
3. Just before writing, check the issue's `updated_at` against step 1's; if it changed, start again from step 1. Then write the copy, fetch the body again and diff it against the saved original. Done when the diff holds only your change; if anything else moved, put it back.

## Copy

All UI text (`messages/sv.json`, `messages/en.json`) is written in Fredahead's playful early-2000s voice. Write new or changed copy the same way: see `docs/voice.md`.
