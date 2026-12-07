# OmniArena — DAG Tournament Bracket Engine (FYP)

A **Directed Acyclic Graph (DAG)** tournament bracket generator, progression engine, and interactive visualizer built for arm wrestling tournaments (Final Year Project).

Supports **Single Elimination** and **True Double Elimination** (with the 2-Loss Guarantee & Grand Finals Bracket Reset) for any arbitrary number of competitors ($N \ge 2$).

---

## Key Features

- **Dynamic $N$-Player Bracket Generation**: Normalizes any competitor count $N$ to $P = 2^{\lceil \log_2 N \rceil}$ slots with standard recursive seeding ($1 \text{ vs } P, 2 \text{ vs } P-1, \dots$) and $P - N$ byes assigned strictly to top seeds.
- **True Double Elimination (2-Loss Guarantee)**:
  - Every competitor must lose **twice** to be eliminated.
  - **Grand Finals Bracket Reset**: If the Losers Bracket champion (1 loss) defeats the undefeated Winners Bracket champion (0 losses) in Match 1, a rematch decider (`grand_final_reset`) is automatically triggered. If the WB champion wins Match 1, the reset match is marked `SKIPPED`.
- **Topological Bye & Dead-Slot Resolution**: Automatically propagates Round 1 byes and dead-slot placeholders (`NO player` / `DEAD_BYE`) across both Winners and Losers brackets without deadlock.
- **Multi-Source Slot Isolation**: Tracks `player1SourceMatchId` and `player2SourceMatchId` so rolling back an upstream match never overwrites an unrelated feeder slot.
- **Safe Score Overrides with DFS Guardrail**: Traverses downstream matches recursively (`getDownstreamMatches`) and blocks overrides (`OVERRIDE_BLOCKED`) if any downstream match has reached `ON_DECK`, `IN_PROGRESS`, or `COMPLETED`.
- **Interactive HTML Visualizer**: Browser-based visualizer with live match pinning, SVG edge overlays, node inspection, and score override testing.

---

## How the DAG Algorithm Works (Simple Overview)

Every match is modeled as a **node** with two pre-wired outgoing **directed edges**:
- **Win edge (`nextWinMatchId`)** — routes the winner forward.
- **Loss edge (`nextLossMatchId`)** — drops the loser into the Losers Bracket.

All nodes and edges are generated up front before Match 1 is played.

### 1. Bracket Sizing (Powers of 2)
For any $N$ competitors, the bracket size rounds up to the next power of 2:
$$P = 2^{\lceil \log_2 N \rceil}$$
Total matches in True Double Elimination is **$2P - 1$** ($P - 1$ Winners Bracket matches + $P - 2$ Losers Bracket matches + Grand Final + Grand Final Reset). For example, 8 players yields 15 matches; 21 players rounds up to $P = 32$ and yields 63 matches.

### 2. Byes (`NO player` Propagation)
Empty slots (`NO player`) are only inserted in **Winners Bracket Round 1** ($P - N$ of them, paired against top seeds). When a Round 1 BYE resolves, the real competitor advances along the win edge while `NO player` flows down the loss edge into Losers Bracket Round 1. Whenever a real competitor meets `NO player` downstream, they receive an automatic BYE; when two `NO player` tokens meet, the node resolves as `DEAD_BYE`.

### 3. How the Losers Bracket Matches Players
The Losers Bracket alternates in a **2-round rhythm**:
- **Odd / Minor Rounds (LB R1, R3, R5, ...):** Players already in the Losers Bracket play **each other**, cutting the LB pool in half so the number of survivors matches the incoming WB drop-downs. *(LB R1 pairs the WB R1 losers 2-to-1.)*
- **Even / Major Rounds (LB R2, R4, R6, ...):** Each **LB survivor (Slot 1)** plays a **fresh loser dropping from WB Round $r$ (Slot 2)**, where WB Round $r$ ($r \ge 2$) feeds into LB Round $2(r - 1)$.

#### Example Flow (8 Players)

| Stage | Players Entering | Matches | Routing |
| :--- | :--- | :--- | :--- |
| **WB Round 1** | 8 undefeated | 4 | 4 winners → WB R2; 4 losers → **LB R1** |
| **LB Round 1 (Odd)** | 4 WB R1 losers | 2 | 2 survivors → **LB R2 (Slot 1)**; 2 eliminated |
| **WB Round 2** | 4 undefeated | 2 | 2 winners → WB Final; 2 losers → **LB R2 (Slot 2)** |
| **LB Round 2 (Even)** | 2 LB R1 survivors vs 2 WB R2 losers | 2 | 2 survivors → **LB R3**; 2 eliminated |
| **LB Round 3 (Odd)** | 2 LB R2 survivors | 1 | 1 survivor → **LB R4 (Slot 1)**; 1 eliminated |
| **WB Final (WB R3)** | 2 undefeated | 1 | 1 winner → Grand Final (Slot 1); 1 loser → **LB R4 (Slot 2)** |
| **LB Final (LB R4, Even)** | 1 LB R3 survivor vs 1 WB Final loser | 1 | 1 LB Champion → **Grand Final (Slot 2)**; 1 eliminated |
| **Grand Final (+ Reset)** | WB Champ (0 losses) vs LB Champ (1 loss) | 1 or 2 | If LB Champ wins Match 1, both have 1 loss → **Reset Match** |

---

## Project Structure

| File | Description |
| :--- | :--- |
| `dagEngine.js` | Core `DagBracketEngine` class implementing DAG routing, bye auto-advancement, dead-slot handling, Grand Finals reset, and safe score overrides. |
| `bracketGenerator.js` | Dynamic $N$-player DAG bracket generator (`generateTournamentDAG`, `getBracketSeeds`) for Single and Double Elimination. |
| `dag-bracket-visualizer.html` | Standalone interactive web UI to generate, inspect, and simulate brackets for any player count. |
| `demo-dag.js` | Step-by-step Node.js CLI demonstration script accepting any player count. |
| `test-dag.js` | Unit test suite (13 test cases covering routing, overrides, slot isolation, byes, dead-slot propagation, and Grand Finals reset). |
| `DAG_BRACKET_GENERATOR_PSEUDOCODE.md` | Formal pseudocode and mathematical specification for the DAG bracket algorithms. |

---

## Quick Start

### 1. Open the Interactive Visualizer
Open `dag-bracket-visualizer.html` directly in any modern browser:

```bash
open dag-bracket-visualizer.html
```

### 2. Run the Unit Test Suite
Requires [Node.js](https://nodejs.org/):

```bash
node test-dag.js
```

### 3. Run the CLI Simulation
Pass any player count and bracket format (`DOUBLE_ELIM` or `SINGLE_ELIM`):

```bash
node demo-dag.js 21 DOUBLE_ELIM
```
