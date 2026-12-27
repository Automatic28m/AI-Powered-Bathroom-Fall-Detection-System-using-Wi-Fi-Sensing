# PR guard

Keeps keys, private data and unknown authors out of this public repository.

| Layer | When | What |
|---|---|---|
| `pre-push` hook | before anything leaves your computer | `pr_guard.py`, and Gitleaks if it is installed |
| GitHub push protection | during the push | known key formats |
| `pr-guard.yml` | on every PR | `pr_guard.py` and Gitleaks |

The PR check runs after the push, so it stops the merge but cannot take data back. Install the hook.

## Setup (each member, once per clone)

1. Run `python tools/pr-guard/pr_guard.py --install`.
2. Install [Gitleaks](https://github.com/gitleaks/gitleaks).
3. Optional: put your own blocked words in `.git/info/blocked-terms`, one regular expression per line. The file is never published.

Run step 1 again after `pr_guard.py` or `config.json` changes.

## What is blocked

- An author or committer who is not in `config.json`
- A `...-by:` line or a note of a generator tool in a commit message, PR title or PR description
- Hidden files and folders, and new files in the top folder, that are not in `config.json`
- Data, model, key and archive files
- PDF and Office files that nobody approved
- Tailscale and LAN addresses, phone numbers, student IDs and URLs with a password
- Keys and tokens (Gitleaks)

## When a check fails

- **A key or password:** revoke it first. Removing the commit is not enough.
- **Private data in a commit that was pushed:** tell the team. A new commit that deletes the file does not remove it from the history.
- **A PDF or Office file that is fine:** look inside for signatures, names and IDs, then add its path to `approved_files`. The reviewer checks the file again.
- **A false alarm:** add the example value to `example_values`.

Images are let through without a check, so the reviewer must look for signatures, names and IDs in
them. The guard also cannot read text inside PDF files or recognise names of people.

## Tests

`python -m unittest discover -s tools/pr-guard/tests -v`
