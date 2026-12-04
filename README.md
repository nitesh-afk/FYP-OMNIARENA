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
