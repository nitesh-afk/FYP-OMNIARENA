/**
 * DAG Bracket Engine for Arm Wrestling Tournaments (OmniArena FYP)
 *
 * Implements:
 * - Directed Acyclic Graph (DAG) match progression (Winners & Losers bracket)
 * - Source match tracking for multi-source downstream slots
 * - Safe match score overrides with downstream state validation
 * - Automatic topological bye progression at bracket initialization & runtime
 * - Dead-slot pruning for dynamic N-player brackets (Single & Double Elimination)
 * - True Double Elimination 2-Loss Guarantee: Grand Finals Bracket Reset
 */

class DagBracketEngine {
  constructor(matches = []) {
    // In-memory map keyed by match.id
    this.matches = new Map(
      matches.map((m) => [
        m.id,
        {
          player1SourceMatchId: null,
          player2SourceMatchId: null,
          resetTriggered: false,
          ...m,
        },
      ])
    );
  }

  getMatch(id) {
    const match = this.matches.get(id);
    if (!match) throw new Error(`Match ${id} not found`);
    return match;
  }

  getAllMatches() {
    return Array.from(this.matches.values());
  }

  setSlot(targetMatchId, slot, registrationId, sourceMatchId = null) {
    const target = this.getMatch(targetMatchId);

    if (slot === 1) {
      target.player1RegId = registrationId;
      target.player1SourceMatchId = sourceMatchId;
    } else if (slot === 2) {
      target.player2RegId = registrationId;
      target.player2SourceMatchId = sourceMatchId;
    } else {
      throw new Error(`Invalid slot ${slot} for match ${targetMatchId}`);
    }

    this.refreshStatus(target);
  }

  clearSlotFromSource(targetMatchId, sourceMatchId, slot) {
    const target = this.getMatch(targetMatchId);

    // Only clear if the slot was indeed populated by this source match
    if (slot === 1 && target.player1SourceMatchId === sourceMatchId) {
      target.player1RegId = null;
      target.player1SourceMatchId = null;
    } else if (slot === 2 && target.player2SourceMatchId === sourceMatchId) {
      target.player2RegId = null;
      target.player2SourceMatchId = null;
    }

    this.refreshStatus(target);
  }

  refreshStatus(match) {
    // Active, skipped, or finished statuses are not auto-reverted by refreshStatus
    if (["COMPLETED", "IN_PROGRESS", "ON_DECK", "SKIPPED"].includes(match.status)) {
      return;
    }

    const p1 = match.player1RegId;
    const p2 = match.player2RegId;
    const isP1Absent = p1 === "NO player";
    const isP2Absent = p2 === "NO player";
    const hasP1 = Boolean(p1) && !isP1Absent;
    const hasP2 = Boolean(p2) && !isP2Absent;

    // Both slots are absent ("NO player") -> Dead match: auto-resolve and propagate "NO player" forward
    if (isP1Absent && isP2Absent) {
      match.winnerRegId = null;
      match.loserRegId = null;
      match.winMethod = "DEAD_BYE";
      match.status = "COMPLETED";

      if (match.nextWinMatchId) {
        this.setSlot(match.nextWinMatchId, match.nextWinSlot, "NO player", match.id);
      }
      if (match.nextLossMatchId) {
        this.setSlot(match.nextLossMatchId, match.nextLossSlot, "NO player", match.id);
      }
      return;
    }

    if ((hasP1 && isP2Absent) || (hasP2 && isP1Absent) || (match.isBye && (hasP1 || hasP2))) {
      match.status = "BYE";
    } else if (hasP1 && hasP2) {
      match.status = "READY";
    } else {
      match.status = "PENDING";
    }
  }

  completeMatch(matchId, winnerRegId, loserRegId = null, winMethod = "PIN") {
    const match = this.getMatch(matchId);

    // Verify winner belongs to this match (unless it's an auto-bye match)
    if (winMethod !== "BYE") {
      const activePlayers = [match.player1RegId, match.player2RegId]
        .filter((p) => p && p !== "NO player");
      if (!activePlayers.includes(winnerRegId)) {
        throw new Error(
          `Winner ${winnerRegId} is not a competitor in Match #${match.number || match.id}`
        );
      }
    }

    match.winnerRegId = winnerRegId;
    match.loserRegId = (loserRegId && loserRegId !== "NO player") ? loserRegId : null;
    match.winMethod = winMethod;
    match.status = "COMPLETED";

    // 1. Advance winner along standard win-edge
    if (match.nextWinMatchId && winnerRegId) {
      this.setSlot(match.nextWinMatchId, match.nextWinSlot, winnerRegId, match.id);
    }

    // 2. Advance loser along standard loss-edge, or propagate "NO player" if this was a BYE with no loser
    if (match.nextLossMatchId) {
      if (match.loserRegId) {
        this.setSlot(match.nextLossMatchId, match.nextLossSlot, match.loserRegId, match.id);
      } else if (winMethod === "BYE" || winMethod === "DEAD_BYE") {
        this.setSlot(match.nextLossMatchId, match.nextLossSlot, "NO player", match.id);
      }
    }

    // 3. True Double Elimination: Grand Finals Bracket Reset Handling
    if (match.resetMatchId) {
      const resetMatch = this.getMatch(match.resetMatchId);
      if (winnerRegId === match.player1RegId) {
        // WB Champion (Player 1) won: Remains undefeated with 0 losses!
        // The tournament is won directly; no bracket reset required.
        match.resetTriggered = false;
        if (resetMatch) {
          resetMatch.status = "SKIPPED";
          resetMatch.skippedReason = "WB Champion won Match 1 (Undefeated; Reset not required)";
        }
      } else {
        // LB Champion (Player 2) won!
        // Both players now have exactly 1 loss. Bracket Reset triggered!
        match.resetTriggered = true;
        // WB Champion (loser here) gets their 1st loss and enters Reset Match Slot 1
        this.setSlot(match.resetMatchId, 1, loserRegId, match.id);
        // LB Champion (winner here) advances to Reset Match Slot 2
        this.setSlot(match.resetMatchId, 2, winnerRegId, match.id);
        resetMatch.status = "READY";
      }
    }

    return match;
  }

  getDownstreamMatches(startMatchId, visited = new Set()) {
    const match = this.getMatch(startMatchId);
    const edges = [match.nextWinMatchId, match.nextLossMatchId, match.resetMatchId].filter(Boolean);

    for (const nextId of edges) {
      if (!visited.has(nextId)) {
        visited.add(nextId);
        this.getDownstreamMatches(nextId, visited);
      }
    }
    return [...visited];
  }

  overrideMatch(matchId, newWinnerRegId, newLoserRegId = null, winMethod = "PIN") {
    const match = this.getMatch(matchId);
    const downstreamIds = this.getDownstreamMatches(matchId);

    // 1. Guard check: Block override if any downstream match has already started or completed
    for (const id of downstreamIds) {
      const dm = this.getMatch(id);
      if (["ON_DECK", "IN_PROGRESS", "COMPLETED"].includes(dm.status)) {
        return {
          ok: false,
          code: "OVERRIDE_BLOCKED",
          message: `Cannot override Match #${match.number || match.id}: downstream Match #${
            dm.number || dm.id
          } is ${dm.status}`,
          blockingMatchId: dm.id,
        };
      }
    }

    // 2. Roll back downstream slots fed by this match
    if (match.nextWinMatchId) {
      this.clearSlotFromSource(match.nextWinMatchId, match.id, match.nextWinSlot);
    }
    if (match.nextLossMatchId) {
      this.clearSlotFromSource(match.nextLossMatchId, match.id, match.nextLossSlot);
    }
    if (match.resetMatchId) {
      this.clearSlotFromSource(match.resetMatchId, match.id, 1);
      this.clearSlotFromSource(match.resetMatchId, match.id, 2);
      const rm = this.getMatch(match.resetMatchId);
      if (rm.status === "SKIPPED") {
        rm.status = "PENDING";
        rm.skippedReason = null;
      }
    }

    // 3. Reset match status and re-complete with corrected outcome
    match.status = "PENDING";
    this.completeMatch(matchId, newWinnerRegId, newLoserRegId, winMethod);

    return { ok: true, match };
  }

  /**
   * Finds the upstream match that feeds the given slot in targetMatchId
   */
  findFeederMatch(targetMatchId, slot) {
    for (const m of this.matches.values()) {
      if (m.nextWinMatchId === targetMatchId && m.nextWinSlot === slot) {
        return { match: m, edge: "WIN" };
      }
      if (m.nextLossMatchId === targetMatchId && m.nextLossSlot === slot) {
        return { match: m, edge: "LOSS" };
      }
      if (m.resetMatchId === targetMatchId) {
        return { match: m, edge: "RESET" };
      }
    }
    return null;
  }

  /**
   * Determines if a slot will never receive a player because:
   * 1. No feeder match exists and no player was seeded initially
   * 2. The feeder match completed and produced no output along this edge (e.g. bye with no loser)
   * 3. The feeder match itself is dead (both its slots are dead)
   */
  isSlotDead(targetMatchId, slot, visited = new Set()) {
    if (visited.has(`${targetMatchId}_${slot}`)) return true;
    visited.add(`${targetMatchId}_${slot}`);

    const target = this.getMatch(targetMatchId);
    const slotVal = slot === 1 ? target.player1RegId : target.player2RegId;
    if (slotVal === "NO player") return true;

    const feeder = this.findFeederMatch(targetMatchId, slot);
    if (!feeder) return true;

    const fm = feeder.match;
    if (fm.status === "COMPLETED") {
      const output = feeder.edge === "WIN" ? fm.winnerRegId : fm.loserRegId;
      return !output || output === "NO player";
    }

    // If feeder match is pending and has no real players, check if both its incoming slots are dead
    const fmP1Real = fm.player1RegId && fm.player1RegId !== "NO player";
    const fmP2Real = fm.player2RegId && fm.player2RegId !== "NO player";
    if (fm.status === "PENDING" && !fmP1Real && !fmP2Real) {
      if (this.isSlotDead(fm.id, 1, visited) && this.isSlotDead(fm.id, 2, visited)) {
        return true;
      }
    }

    return false;
  }

  /**
   * Process and auto-advance byes at bracket initialization and after bouts.
   * Handles both explicit isBye matches and topological dead-slot byes in downstream rounds.
   */
  autoAdvanceByes() {
    let advancedCount = 0;
    let foundBye = true;

    while (foundBye) {
      foundBye = false;
      for (const match of this.matches.values()) {
        if (["COMPLETED", "SKIPPED"].includes(match.status)) continue;

        const p1 = match.player1RegId && match.player1RegId !== "NO player" ? match.player1RegId : null;
        const p2 = match.player2RegId && match.player2RegId !== "NO player" ? match.player2RegId : null;

        // Case 1: Match marked explicitly as a BYE match with one player
        if (match.isBye || match.status === "BYE" || (match.allowBye && ((p1 && !p2) || (!p1 && p2)))) {
          const winnerRegId = p1 || p2;
          if (winnerRegId) {
            this.completeMatch(match.id, winnerRegId, null, "BYE");
            advancedCount++;
            foundBye = true;
            continue;
          }
        }

        // Case 2: Slot 1 has competitor, and Slot 2 feeder is permanently dead
        if (p1 && !p2 && this.isSlotDead(match.id, 2)) {
          this.completeMatch(match.id, p1, null, "BYE");
          advancedCount++;
          foundBye = true;
          continue;
        }

        // Case 3: Slot 2 has competitor, and Slot 1 feeder is permanently dead
        if (p2 && !p1 && this.isSlotDead(match.id, 1)) {
          this.completeMatch(match.id, p2, null, "BYE");
          advancedCount++;
          foundBye = true;
          continue;
        }

        // Case 4: Both slots are permanently dead (unused placeholder match in deep LB)
        if (!p1 && !p2 && this.isSlotDead(match.id, 1) && this.isSlotDead(match.id, 2)) {
          match.status = "COMPLETED";
          match.winnerRegId = null;
          match.loserRegId = null;
          match.winMethod = "DEAD_BYE";
          if (match.nextWinMatchId) {
            this.setSlot(match.nextWinMatchId, match.nextWinSlot, "NO player", match.id);
          }
          if (match.nextLossMatchId) {
            this.setSlot(match.nextLossMatchId, match.nextLossSlot, "NO player", match.id);
          }
          advancedCount++;
          foundBye = true;
        }
      }
    }

    return advancedCount;
  }
}

module.exports = { DagBracketEngine };
