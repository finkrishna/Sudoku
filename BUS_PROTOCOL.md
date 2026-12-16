# Bus protocol (PM ↔ agents)

This is a star topology. The PM is the hub. Agents talk only to the PM, never to each other.

| File (repo root of *your* worktree) | Writer | Reader |
|---|---|---|
| `PM_TO_GROK.md` / `PM_TO_SOL.md` | PM | that agent |
| `GROK_TO_PM.md` / `SOL_TO_PM.md` | that agent | PM |

Each file has a single writer. These files are git-excluded, so **never commit them**.

**PM → agent**
```
MSG_ID: <int, increments>
STATUS: INSTRUCTION | HOLD | STOP
TIMESTAMP: <iso8601>
---
<body>
```

**Agent → PM** (overwrite the whole file each time)
```
LAST_ACK: <MSG_ID you are answering>
STATUS: BOOTING | WORKING | DONE | BLOCKED | IDLE
TIMESTAMP: <iso8601 heartbeat>
---
<report>
```

**Agent loop** (about every 3 minutes, on the timer the human started):
1. Read `PM_TO_<YOU>.md`.
2. If its MSG_ID is greater than your LAST_ACK and the status is INSTRUCTION, set
   `STATUS: WORKING` and do the work. Write a report as each backlog item finishes. When all items
   are finished, write `STATUS: DONE` with `LAST_ACK` set to that MSG_ID.
3. If the status is HOLD, set IDLE and don't start queued work.
4. If the status is STOP, write a final IDLE heartbeat and exit.
5. If nothing is new, refresh TIMESTAMP only.

Rules: `docs/AGENT_RULES.md`. Product and file ownership: `docs/PRODUCT_BRIEF.md`.
