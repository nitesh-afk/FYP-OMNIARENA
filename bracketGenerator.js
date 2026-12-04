/**
 * Bracket Generator for DAG Bracket Engine (OmniArena FYP)
 * Generates arbitrary N-player tournament brackets (Single & Double Elimination)
 * with mathematically sound seeding, bye assignment, directed edge routing,
 * and Grand Finals Bracket Reset support (True Double Elimination).
 */

function getBracketSeeds(numSlots) {
  if (numSlots <= 2) return [1, 2];
  let rounds = Math.log2(numSlots) - 1;
  let seeds = [1, 2];
  for (let i = 0; i < rounds; i++) {
    const next = [];
    const sum = seeds.length * 2 + 1;
    for (const s of seeds) {
      next.push(s);
      next.push(sum - s);
    }
    seeds = next;
  }
  return seeds;
}

/**
 * Generates a complete DAG tournament structure for N competitors.
 *
 * @param {Array<string>|number} playersOrCount - Array of player names or player count integer
 * @param {string} type - "DOUBLE_ELIM" or "SINGLE_ELIM"
 */
function generateTournamentDAG(playersOrCount, type = "DOUBLE_ELIM") {
  let playerList = [];
  let N = 0;

  if (typeof playersOrCount === "number") {
    N = Math.max(2, Math.floor(playersOrCount));
    for (let i = 1; i <= N; i++) {
      playerList.push(`Competitor ${i}`);
    }
  } else if (Array.isArray(playersOrCount)) {
    playerList = playersOrCount.filter((p) => typeof p === "string" && p.trim().length > 0);
    N = playerList.length;
    if (N < 2) {
      throw new Error("Tournament requires at least 2 competitors");
    }
  } else {
    throw new Error("Invalid players argument: expected number or array of strings");
  }

  // Calculate smallest power of 2 >= N
  const P = Math.pow(2, Math.ceil(Math.log2(N)));
  const R = Math.log2(P);
  const byesCount = P - N;
  const matches = [];

  const seeds = getBracketSeeds(P);
  let matchCounter = 1;

  // --------------------------------------------------------------------------
  // WINNERS BRACKET (WB) - Round 1
  // --------------------------------------------------------------------------
  const r1Count = P / 2;
  for (let i = 0; i < r1Count; i++) {
    const s1 = seeds[2 * i];
    const s2 = seeds[2 * i + 1];

    const p1 = s1 <= N ? playerList[s1 - 1] : "NO player";
    const p2 = s2 <= N ? playerList[s2 - 1] : "NO player";
    const isBye = (s1 <= N && s2 > N) || (s1 > N && s2 <= N);

    let nextWinId = null;
    let nextWinSlot = null;
    if (R > 1) {
      nextWinId = `wb_r2_m${Math.floor(i / 2)}`;
      nextWinSlot = (i % 2) + 1;
    } else {
      nextWinId = type === "DOUBLE_ELIM" ? "grand_final" : null;
      nextWinSlot = 1;
    }

    let nextLossId = null;
    let nextLossSlot = null;
    if (type === "DOUBLE_ELIM") {
      if (R > 1) {
        nextLossId = `lb_r1_m${Math.floor(i / 2)}`;
        nextLossSlot = (i % 2) + 1;
      } else {
        nextLossId = "grand_final";
        nextLossSlot = 2;
      }
    }

    matches.push({
      id: `wb_r1_m${i}`,
      number: matchCounter++,
      label: R === 1 ? "Championship Match" : `WB Round 1 - Match ${i + 1}`,
      round: 1,
      roundName: R === 1 ? "Final" : "WB Round 1",
      bracket: "WINNERS",
      player1RegId: p1,
      player2RegId: p2,
      player1Seed: s1 <= N ? s1 : null,
      player2Seed: s2 <= N ? s2 : null,
      isBye: isBye,
      allowBye: false,
      status: isBye ? "BYE" : (p1 !== "NO player" && p2 !== "NO player" ? "READY" : "PENDING"),
      nextWinMatchId: nextWinId,
      nextWinSlot: nextWinSlot,
      nextLossMatchId: nextLossId,
      nextLossSlot: nextLossSlot,
    });
  }

  // --------------------------------------------------------------------------
  // WINNERS BRACKET (WB) - Rounds 2 to R
  // --------------------------------------------------------------------------
  for (let r = 2; r <= R; r++) {
    const count = P / Math.pow(2, r);
    for (let i = 0; i < count; i++) {
      const isWbFinal = r === R;
      let nextWinId = null;
      let nextWinSlot = null;

      if (!isWbFinal) {
        nextWinId = `wb_r${r + 1}_m${Math.floor(i / 2)}`;
        nextWinSlot = (i % 2) + 1;
      } else {
        nextWinId = type === "DOUBLE_ELIM" ? "grand_final" : null;
        nextWinSlot = 1;
      }

      let nextLossId = null;
      let nextLossSlot = null;
      if (type === "DOUBLE_ELIM") {
        nextLossId = `lb_r${2 * (r - 1)}_m${i}`;
        nextLossSlot = 2;
      }

      matches.push({
        id: `wb_r${r}_m${i}`,
        number: matchCounter++,
        label: isWbFinal ? "Winners Final" : `WB Round ${r} - Match ${i + 1}`,
        round: r,
        roundName: isWbFinal ? "Winners Final" : `WB Round ${r}`,
        bracket: "WINNERS",
        player1RegId: null,
        player2RegId: null,
        player1Seed: null,
        player2Seed: null,
        isBye: false,
        allowBye: false,
        status: "PENDING",
        nextWinMatchId: nextWinId,
        nextWinSlot: nextWinSlot,
        nextLossMatchId: nextLossId,
        nextLossSlot: nextLossSlot,
      });
    }
  }

  // --------------------------------------------------------------------------
  // LOSERS BRACKET (LB) - Only for Double Elimination
  // --------------------------------------------------------------------------
  if (type === "DOUBLE_ELIM") {
    if (R > 1) {
      for (let k = 1; k <= R - 1; k++) {
        const M = P / Math.pow(2, k + 1);

        // LB Round 2k - 1 (Minor Round)
        for (let i = 0; i < M; i++) {
          matches.push({
            id: `lb_r${2 * k - 1}_m${i}`,
            number: matchCounter++,
            label: `LB Round ${2 * k - 1} - Match ${i + 1}`,
            round: 2 * k - 1,
            roundName: `LB Round ${2 * k - 1}`,
            bracket: "LOSERS",
            player1RegId: null,
            player2RegId: null,
            isBye: false,
            allowBye: false,
            status: "PENDING",
            nextWinMatchId: `lb_r${2 * k}_m${i}`,
            nextWinSlot: 1,
            nextLossMatchId: null,
            nextLossSlot: null,
          });
        }

        // LB Round 2k (Major Round)
        const isLbFinal = k === R - 1;
        for (let i = 0; i < M; i++) {
          let nextWinId = null;
          let nextWinSlot = null;

          if (!isLbFinal) {
            nextWinId = `lb_r${2 * k + 1}_m${Math.floor(i / 2)}`;
            nextWinSlot = (i % 2) + 1;
          } else {
            nextWinId = "grand_final";
            nextWinSlot = 2;
          }

          matches.push({
            id: `lb_r${2 * k}_m${i}`,
            number: matchCounter++,
            label: isLbFinal ? "Losers Final" : `LB Round ${2 * k} - Match ${i + 1}`,
            round: 2 * k,
            roundName: isLbFinal ? "Losers Final" : `LB Round ${2 * k}`,
            bracket: "LOSERS",
            player1RegId: null,
            player2RegId: null,
            isBye: false,
            allowBye: false,
            status: "PENDING",
            nextWinMatchId: nextWinId,
            nextWinSlot: nextWinSlot,
            nextLossMatchId: null,
            nextLossSlot: null,
          });
        }
      }
    }

    // ------------------------------------------------------------------------
    // GRAND FINAL MATCH 1
    // Slot 1: WB Champion (0 losses)
    // Slot 2: LB Champion (1 loss)
    // ------------------------------------------------------------------------
    matches.push({
      id: "grand_final",
      number: matchCounter++,
      label: "Grand Championship (Match 1)",
      roundName: "Grand Final",
      bracket: "FINALS",
      player1RegId: null,
      player2RegId: null,
      isBye: false,
      allowBye: false,
      status: "PENDING",
      resetMatchId: "grand_final_reset",
      nextWinMatchId: null,
      nextLossMatchId: null,
    });

    // ------------------------------------------------------------------------
    // GRAND FINAL RESET (DECIDER MATCH 2)
    // Played ONLY IF LB Champion wins Match 1 (giving WB Champion their 1st loss).
    // Both competitors enter this decider with 1 loss each.
    // ------------------------------------------------------------------------
    matches.push({
      id: "grand_final_reset",
      number: matchCounter++,
      label: "Grand Final Reset (Decider - If Needed)",
      roundName: "Grand Final Reset",
      bracket: "FINALS",
      isResetMatch: true,
      player1RegId: null,
      player2RegId: null,
      isBye: false,
      allowBye: false,
      status: "PENDING",
      nextWinMatchId: null,
      nextLossMatchId: null,
    });
  }

  return {
    playerCount: N,
    bracketSize: P,
    byesCount: byesCount,
    totalRoundsWB: R,
    totalRoundsLB: type === "DOUBLE_ELIM" && R > 1 ? 2 * (R - 1) : 0,
    type: type,
    matches: matches,
  };
}

module.exports = {
  getBracketSeeds,
  generateTournamentDAG,
};
