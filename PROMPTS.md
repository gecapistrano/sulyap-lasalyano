# Ready-to-use token-saving prompts

## 1. Start of a task (paste at the top)
Task: <what you want>. Files: @file1 @file2. Only touch these unless you must; if you need another file, say which and why first. Minimal diff, no explanations, no new files.

## 2. Bug fix
Fix this error: <paste only the relevant error lines>. Likely in @file. Find the root cause, apply the smallest fix, and reply with 1 sentence on what was wrong. Don't refactor anything else.

## 3. New feature (plan first, cheap)
Before coding: give me a plan in 5 bullets max for <feature>, listing exact files to change. Wait for my "go". Don't write code yet.

## 4. After you approve the plan
Go. Implement the plan exactly. Minimal diffs, no extra files, no summary at the end.

## 5. Quick question (use Ask mode, not Agent)
In 2 sentences max: <question>. Don't read files unless necessary.

## 6. When the agent is looping / going off track
Stop. Don't retry. In 3 bullets: what you tried, why it failed, what you need from me.

## 7. Before starting a new chat (carry context cheaply)
Summarize this session in 6 bullets max: goal, what's done, files changed, what's left, known issues. I'll paste it into a new chat.

## 8. Resume in a new chat
Context from last session: <paste the 6 bullets>. Continue with: <next step>. Don't re-read files you don't need.

## 9. Review before commit
Review only the uncommitted diff for bugs. List real issues only, max 5, one line each. No style nitpicks.
