# DAG Tournament Bracket Generator — Pseudocode (OmniArena FYP)

This document defines the formal pseudocode for generating an arbitrary $N$-player Single or True Double Elimination tournament bracket modeled as a **Directed Acyclic Graph (DAG)**, corresponding to [`bracketGenerator.js`](./bracketGenerator.js) and [`dagEngine.js`](./dagEngine.js).

---

## Data Structure: Match Node

Each node $v \in V$ in the tournament DAG represents a single bout:

```text
STRUCT MatchNode:
    id                  : String           // Unique identifier (e.g., "wb_r1_m0", "lb_r2_m1", "grand_final")
    number              : Integer          // Sequential human-readable match number (1..|V|)
    bracket             : Enum             // WINNERS | LOSERS | FINALS
    round               : Integer          // Round index within its bracket
    player1             : String | NULL    // Competitor ID, "NO player", or NULL (waiting feeder)
    player2             : String | NULL    // Competitor ID, "NO player", or NULL (waiting feeder)
    player1SourceId     : String | NULL    // Upstream match ID that populated slot 1
    player2SourceId     : String | NULL    // Upstream match ID that populated slot 2
    isBye               : Boolean          // True if initialized with one absent opponent in WB Round 1
    status              : Enum             // PENDING | READY | BYE | ON_DECK | IN_PROGRESS | COMPLETED | SKIPPED
    winner              : String | NULL
    loser               : String | NULL
    winMethod           : Enum | NULL      // PIN | FOULS | WALKOVER | BYE | DEAD_BYE
    nextWinMatchId      : String | NULL    // Directed win-edge target node
    nextWinSlot         : 1 | 2 | NULL     // Target slot (1 or 2) in nextWinMatchId
    nextLossMatchId     : String | NULL    // Directed loss-edge target node (NULL in LB / Single Elim)
    nextLossSlot        : 1 | 2 | NULL     // Target slot (1 or 2) in nextLossMatchId
    resetMatchId        : String | NULL    // Grand Final Reset target (only on grand_final)
```

---

## Algorithm 1: Standard Recursive Bracket Seeding

Generates standard tournament seed pairings so that top seeds ($1, 2, \dots$) cannot meet until the latest possible rounds, and all byes are assigned strictly to the highest seeds in Round 1.

```text
FUNCTION GET_BRACKET_SEEDS(P):
    // Input:  P = power of 2 representing total Round 1 slots (P >= 2)
    // Output: Ordered list of seed numbers [s_1, s_2, ..., s_P] paired consecutively

    IF P <= 2 THEN
        RETURN [1, 2]
    END IF

    rounds <- log2(P) - 1
    seeds  <- [1, 2]

    FOR i <- 1 TO rounds DO
        next <- []
        sum  <- (2 * LENGTH(seeds)) + 1

        FOR EACH s IN seeds DO
            APPEND s TO next
            APPEND (sum - s) TO next
        END FOR

        seeds <- next
    END FOR

    RETURN seeds
END FUNCTION
```

**Example (`P = 8`):** `[1, 8, 4, 5, 2, 7, 3, 6]` $\rightarrow$ Matchups `(1 vs 8)`, `(4 vs 5)`, `(2 vs 7)`, `(3 vs 6)`.

---

## Algorithm 2: Dynamic DAG Bracket Generator

```text
FUNCTION GENERATE_TOURNAMENT_DAG(players, type):
    // Input:  players = ordered list of N competitors (seeded 1..N, where N >= 2)
    //         type    = "DOUBLE_ELIM" or "SINGLE_ELIM"
    // Output: TournamentDAG { playerCount, bracketSize, byesCount, totalRoundsWB, totalRoundsLB, matches }

    N <- LENGTH(players)
    IF N < 2 THEN
        THROW Error("Tournament requires at least 2 competitors")
    END IF

    // 1. Power-of-2 Normalization
    P         <- 2 ^ CEIL(log2(N))        // Total Round 1 bracket slots
    R         <- log2(P)                  // Number of Winners Bracket rounds
    byesCount <- P - N                    // Number of Round 1 top-seed byes
    seeds     <- GET_BRACKET_SEEDS(P)
    matches   <- []
    matchNum  <- 1

    // =========================================================================
    // PHASE 1: WINNERS BRACKET — ROUND 1 (Entry Round & Top-Seed Bye Assignment)
    // =========================================================================
    r1Count <- P / 2
    FOR i <- 0 TO (r1Count - 1) DO
        s1 <- seeds[2 * i]
        s2 <- seeds[2 * i + 1]

        // Seeds > N represent absent slots ("NO player")
        p1    <- (s1 <= N) ? players[s1 - 1] : "NO player"
        p2    <- (s2 <= N) ? players[s2 - 1] : "NO player"
        isBye <- (s1 <= N AND s2 > N) OR (s1 > N AND s2 <= N)

        // Directed Win Edge
        IF R > 1 THEN
            nextWinId   <- "wb_r2_m" + FLOOR(i / 2)
            nextWinSlot <- (i MOD 2) + 1
        ELSE
            nextWinId   <- (type == "DOUBLE_ELIM") ? "grand_final" : NULL
            nextWinSlot <- 1
        END IF

        // Directed Loss Edge (Double Elimination only)
        nextLossId   <- NULL
        nextLossSlot <- NULL
        IF type == "DOUBLE_ELIM" THEN
            IF R > 1 THEN
                nextLossId   <- "lb_r1_m" + FLOOR(i / 2)
                nextLossSlot <- (i MOD 2) + 1
            ELSE
                nextLossId   <- "grand_final"
                nextLossSlot <- 2
            END IF
        END IF

        initialStatus <- isBye ? "BYE"
                       : (p1 != "NO player" AND p2 != "NO player") ? "READY"
                       : "PENDING"

        APPEND MatchNode(
            id              = "wb_r1_m" + i,
            number          = matchNum++,
            bracket         = WINNERS,
            round           = 1,
            player1         = p1,
            player2         = p2,
            isBye           = isBye,
            status          = initialStatus,
            nextWinMatchId  = nextWinId,
            nextWinSlot     = nextWinSlot,
            nextLossMatchId = nextLossId,
            nextLossSlot    = nextLossSlot
        ) TO matches
    END FOR

    // =========================================================================
    // PHASE 2: WINNERS BRACKET — ROUNDS 2 TO R (Binary Tree Reduction)
    // =========================================================================
    FOR r <- 2 TO R DO
        roundMatches <- P / (2 ^ r)
        isWbFinal    <- (r == R)

        FOR i <- 0 TO (roundMatches - 1) DO
            // Directed Win Edge
            IF NOT isWbFinal THEN
                nextWinId   <- "wb_r" + (r + 1) + "_m" + FLOOR(i / 2)
                nextWinSlot <- (i MOD 2) + 1
            ELSE
                nextWinId   <- (type == "DOUBLE_ELIM") ? "grand_final" : NULL
                nextWinSlot <- 1
            END IF

            // Directed Loss Edge: WB Round r drops into LB Major Round 2*(r - 1), Slot 2
            nextLossId   <- NULL
            nextLossSlot <- NULL
            IF type == "DOUBLE_ELIM" THEN
                nextLossId   <- "lb_r" + (2 * (r - 1)) + "_m" + i
                nextLossSlot <- 2
            END IF

            APPEND MatchNode(
                id              = "wb_r" + r + "_m" + i,
                number          = matchNum++,
                bracket         = WINNERS,
                round           = r,
                player1         = NULL,
                player2         = NULL,
                isBye           = FALSE,
                status          = PENDING,
                nextWinMatchId  = nextWinId,
                nextWinSlot     = nextWinSlot,
                nextLossMatchId = nextLossId,
                nextLossSlot    = nextLossSlot
            ) TO matches
        END FOR
    END FOR

    // =========================================================================
    // PHASE 3: LOSERS BRACKET — INTERLEAVED MINOR & MAJOR ROUNDS (Double Elim)
    // =========================================================================
    IF type == "DOUBLE_ELIM" THEN
        IF R > 1 THEN
            FOR k <- 1 TO (R - 1) DO
                M <- P / (2 ^ (k + 1))    // Match count shared by Minor (2k-1) & Major (2k) rounds

                // --- 3A. LB Minor Round (2k - 1): Survivors play each other ---
                // Advances 1-to-1 into Slot 1 of the corresponding LB Major Round (2k)
                FOR i <- 0 TO (M - 1) DO
                    APPEND MatchNode(
                        id              = "lb_r" + (2 * k - 1) + "_m" + i,
                        number          = matchNum++,
                        bracket         = LOSERS,
                        round           = (2 * k) - 1,
                        player1         = NULL,
                        player2         = NULL,
                        status          = PENDING,
                        nextWinMatchId  = "lb_r" + (2 * k) + "_m" + i,
                        nextWinSlot     = 1,
                        nextLossMatchId = NULL,       // 2nd loss = Eliminated
                        nextLossSlot    = NULL
                    ) TO matches
                END FOR

                // --- 3B. LB Major Round (2k): LB Minor winners (Slot 1) vs WB dropouts (Slot 2) ---
                isLbFinal <- (k == R - 1)
                FOR i <- 0 TO (M - 1) DO
                    IF NOT isLbFinal THEN
                        nextWinId   <- "lb_r" + (2 * k + 1) + "_m" + FLOOR(i / 2)
                        nextWinSlot <- (i MOD 2) + 1
                    ELSE
                        nextWinId   <- "grand_final"
                        nextWinSlot <- 2
                    END IF

                    APPEND MatchNode(
                        id              = "lb_r" + (2 * k) + "_m" + i,
                        number          = matchNum++,
                        bracket         = LOSERS,
                        round           = 2 * k,
                        player1         = NULL,
                        player2         = NULL,
                        status          = PENDING,
                        nextWinMatchId  = nextWinId,
                        nextWinSlot     = nextWinSlot,
                        nextLossMatchId = NULL,       // 2nd loss = Eliminated
                        nextLossSlot    = NULL
                    ) TO matches
                END FOR
            END FOR
        END IF

        // =====================================================================
        // PHASE 4: GRAND FINALS & TRUE DOUBLE ELIMINATION BRACKET RESET
        // =====================================================================
        // Slot 1: WB Champion (0 losses) | Slot 2: LB Champion (1 loss)
        APPEND MatchNode(
            id              = "grand_final",
            number          = matchNum++,
            bracket         = FINALS,
            player1         = NULL,
            player2         = NULL,
            status          = PENDING,
            resetMatchId    = "grand_final_reset",
            nextWinMatchId  = NULL,
            nextLossMatchId = NULL
        ) TO matches

        // Played ONLY if LB Champion wins grand_final (giving WB Champion their 1st loss)
        APPEND MatchNode(
            id              = "grand_final_reset",
            number          = matchNum++,
            bracket         = FINALS,
            player1         = NULL,
            player2         = NULL,
            status          = PENDING,
            nextWinMatchId  = NULL,
            nextLossMatchId = NULL
        ) TO matches
    END IF

    RETURN {
        playerCount   : N,
        bracketSize   : P,
        byesCount     : byesCount,
        totalRoundsWB : R,
        totalRoundsLB : (type == "DOUBLE_ELIM" AND R > 1) ? 2 * (R - 1) : 0,
        type          : type,
        matches       : matches
    }
END FUNCTION
```

---

## Companion Runtime Rules (How the Generated DAG Executes)

Once generated, the DAG Engine transitions match states using three core operations:

```text
FUNCTION COMPLETE_MATCH(matchId, winner, loser, method):
    m <- GET_MATCH(matchId)
    m.winner <- winner
    m.loser  <- (loser != "NO player") ? loser : NULL
    m.status <- COMPLETED

    IF m.nextWinMatchId != NULL AND winner != NULL THEN
        SET_SLOT(m.nextWinMatchId, m.nextWinSlot, winner, source = m.id)
    END IF

    IF m.nextLossMatchId != NULL THEN
        IF m.loser != NULL THEN
            SET_SLOT(m.nextLossMatchId, m.nextLossSlot, m.loser, source = m.id)
        ELSE IF method == "BYE" OR method == "DEAD_BYE" THEN
            // Propagate absent slot to LB so paired loser receives a BYE
            SET_SLOT(m.nextLossMatchId, m.nextLossSlot, "NO player", source = m.id)
        END IF
    END IF

    // True Double Elimination Bracket Reset Check
    IF m.resetMatchId != NULL THEN
        IF winner == m.player1 THEN
            MARK_SKIPPED(m.resetMatchId)   // WB Champion undefeated (0 losses) -> Champion
        ELSE
            SET_SLOT(m.resetMatchId, 1, loser,  source = m.id)
            SET_SLOT(m.resetMatchId, 2, winner, source = m.id)
            SET_STATUS(m.resetMatchId, READY)
        END IF
    END IF
END FUNCTION


FUNCTION REFRESH_STATUS(m):
    IF m.status IN {COMPLETED, IN_PROGRESS, ON_DECK, SKIPPED} THEN RETURN

    IF m.player1 == "NO player" AND m.player2 == "NO player" THEN
        // Dead double-bye match: auto-resolve & propagate "NO player" forward
        m.status <- COMPLETED; m.winMethod <- DEAD_BYE
        IF m.nextWinMatchId != NULL THEN
            SET_SLOT(m.nextWinMatchId, m.nextWinSlot, "NO player", source = m.id)
        END IF
    ELSE IF (one slot is a real player AND the other slot is "NO player") THEN
        m.status <- BYE
    ELSE IF (both slots are real players) THEN
        m.status <- READY
    ELSE
        m.status <- PENDING
    END IF
END FUNCTION
```

---

## Complexity Analysis

| Metric | Single Elimination | True Double Elimination |
| :--- | :---: | :---: |
| **Bracket Size ($P$)** | $2^{\lceil \log_2 N \rceil}$ | $2^{\lceil \log_2 N \rceil}$ |
| **Total Graph Nodes ($\|V\|$)** | $P - 1$ | $2P - 1$ (including Reset node) |
| **Winners Rounds ($R$)** | $\log_2 P$ | $\log_2 P$ |
| **Losers Rounds** | $0$ | $2(R - 1)$ |
| **Generation Time Complexity** | $O(P) = O(N)$ | $O(P) = O(N)$ |
| **Generation Space Complexity** | $O(P) = O(N)$ | $O(P) = O(N)$ |
| **Single Match Advancement** | $O(1)$ | $O(1)$ |
| **Score Override Validation (DFS)** | $O(\|V\| + \|E\|)$ | $O(\|V\| + \|E\|)$ |
