/**
 * Test Suite for DAG Bracket Progression & Score Override Logic
 * Run directly with: node test-dag.js
 */

const assert = require("assert");
const { DagBracketEngine } = require("./dagEngine");

function runAllTests() {
  console.log("============================================================");
  console.log("   RUNNING DAG BRACKET ENGINE TEST SUITE (Node.js)          ");
  console.log("============================================================\n");

  let passedTests = 0;
  let totalTests = 0;

  function test(name, fn) {
    totalTests++;
    try {
      fn();
      console.log(`✅ [PASS] ${name}`);
      passedTests++;
    } catch (err) {
      console.error(`❌ [FAIL] ${name}`);
      console.error(err);
      process.exitCode = 1;
    }
  }

  // --------------------------------------------------------------------------
  // TEST 1: Normal Completion and Propagation along DAG Edges
  // --------------------------------------------------------------------------
  test("Test 1: Normal match completion routes winner & loser to correct downstream slots", () => {
    const engine = new DagBracketEngine([
      {
        id: "m14",
        number: 14,
        player1RegId: "REG_ROHAN",
        player2RegId: "REG_ANISH",
        status: "READY",
        nextWinMatchId: "m22",
        nextWinSlot: 1,
        nextLossMatchId: "m18",
        nextLossSlot: 1,
      },
      {
        id: "m18",
        number: 18,
        player1RegId: null,
        player2RegId: "REG_PREM",
        status: "PENDING",
        nextWinMatchId: "m26",
        nextWinSlot: 1,
        nextLossMatchId: null,
        nextLossSlot: null,
      },
      {
        id: "m22",
        number: 22,
        player1RegId: null,
        player2RegId: "REG_SUMAN",
        status: "PENDING",
        nextWinMatchId: null,
        nextWinSlot: null,
        nextLossMatchId: null,
        nextLossSlot: null,
      },
      {
        id: "m26",
        number: 26,
        player1RegId: null,
        player2RegId: null,
        status: "PENDING",
        nextWinMatchId: null,
        nextWinSlot: null,
        nextLossMatchId: null,
        nextLossSlot: null,
      },
    ]);

    // Complete m14: Rohan pins Anish
    engine.completeMatch("m14", "REG_ROHAN", "REG_ANISH", "PIN");

    const m14 = engine.getMatch("m14");
    const m22 = engine.getMatch("m22");
    const m18 = engine.getMatch("m18");

    assert.strictEqual(m14.status, "COMPLETED");
    assert.strictEqual(m14.winnerRegId, "REG_ROHAN");
    assert.strictEqual(m14.loserRegId, "REG_ANISH");

    // Winner Rohan placed in m22 slot 1
    assert.strictEqual(m22.player1RegId, "REG_ROHAN");
    assert.strictEqual(m22.player1SourceMatchId, "m14");
    // Both slots now filled in m22 -> READY
    assert.strictEqual(m22.status, "READY");

    // Loser Anish placed in m18 slot 1
    assert.strictEqual(m18.player1RegId, "REG_ANISH");
    assert.strictEqual(m18.player1SourceMatchId, "m14");
    // Both slots now filled in m18 -> READY
    assert.strictEqual(m18.status, "READY");
  });

  // --------------------------------------------------------------------------
  // TEST 2: Safe Score Override (Downstream matches are READY or PENDING)
  // --------------------------------------------------------------------------
  test("Test 2: Safe score override when downstream matches have not started", () => {
    const engine = new DagBracketEngine([
      {
        id: "m14",
        number: 14,
        player1RegId: "REG_ROHAN",
        player2RegId: "REG_ANISH",
        status: "READY",
        nextWinMatchId: "m22",
        nextWinSlot: 1,
        nextLossMatchId: "m18",
        nextLossSlot: 1,
      },
      {
        id: "m18",
        number: 18,
        player1RegId: null,
        player2RegId: "REG_PREM",
        status: "PENDING",
        nextWinMatchId: null,
        nextWinSlot: null,
        nextLossMatchId: null,
        nextLossSlot: null,
      },
      {
        id: "m22",
        number: 22,
        player1RegId: null,
        player2RegId: "REG_SUMAN",
        status: "PENDING",
        nextWinMatchId: null,
        nextWinSlot: null,
        nextLossMatchId: null,
        nextLossSlot: null,
      },
    ]);

    // Initial result: Rohan won
    engine.completeMatch("m14", "REG_ROHAN", "REG_ANISH", "PIN");

    // Arbiter / Director corrects score: Anish actually won!
    const overrideResult = engine.overrideMatch("m14", "REG_ANISH", "REG_ROHAN", "PIN");

    assert.strictEqual(overrideResult.ok, true);

    const m14 = engine.getMatch("m14");
    const m22 = engine.getMatch("m22");
    const m18 = engine.getMatch("m18");

    // M14 updated
    assert.strictEqual(m14.winnerRegId, "REG_ANISH");
    assert.strictEqual(m14.loserRegId, "REG_ROHAN");

    // M22 (winner bracket) now receives Anish instead of Rohan
    assert.strictEqual(m22.player1RegId, "REG_ANISH");
    assert.strictEqual(m22.player1SourceMatchId, "m14");
    assert.strictEqual(m22.status, "READY");

    // M18 (loser bracket) now receives Rohan instead of Anish
    assert.strictEqual(m18.player1RegId, "REG_ROHAN");
    assert.strictEqual(m18.player1SourceMatchId, "m14");
    assert.strictEqual(m18.status, "READY");
  });

  // --------------------------------------------------------------------------
  // TEST 3: Blocked Override When Downstream Match is ON_DECK, IN_PROGRESS, or COMPLETED
  // --------------------------------------------------------------------------
  test("Test 3: Block override if ANY downstream match has started (ON_DECK / IN_PROGRESS / COMPLETED)", () => {
    const engine = new DagBracketEngine([
      {
        id: "m14",
        number: 14,
        player1RegId: "REG_ROHAN",
        player2RegId: "REG_ANISH",
        status: "READY",
        nextWinMatchId: "m22",
        nextWinSlot: 1,
        nextLossMatchId: "m18",
        nextLossSlot: 1,
      },
      {
        id: "m18",
        number: 18,
        player1RegId: null,
        player2RegId: "REG_PREM",
        status: "PENDING",
      },
      {
        id: "m22",
        number: 22,
        player1RegId: null,
        player2RegId: "REG_SUMAN",
        status: "PENDING",
        nextWinMatchId: "m30",
        nextWinSlot: 1,
      },
      {
        id: "m30",
        number: 30,
        player1RegId: null,
        player2RegId: null,
        status: "PENDING",
      },
    ]);

    engine.completeMatch("m14", "REG_ROHAN", "REG_ANISH", "PIN");

    // Case A: Downstream match is ON_DECK
    engine.getMatch("m22").status = "ON_DECK";
    let blockedResult = engine.overrideMatch("m14", "REG_ANISH", "REG_ROHAN", "PIN");
    assert.strictEqual(blockedResult.ok, false);
    assert.strictEqual(blockedResult.code, "OVERRIDE_BLOCKED");
    assert.ok(blockedResult.message.includes("is ON_DECK"));

    // Case B: Downstream match is IN_PROGRESS
    engine.getMatch("m22").status = "IN_PROGRESS";
    blockedResult = engine.overrideMatch("m14", "REG_ANISH", "REG_ROHAN", "PIN");
    assert.strictEqual(blockedResult.ok, false);
    assert.strictEqual(blockedResult.code, "OVERRIDE_BLOCKED");
    assert.ok(blockedResult.message.includes("is IN_PROGRESS"));

    // Case C: Multi-tier downstream: m22 completed and m30 is IN_PROGRESS
    engine.getMatch("m22").status = "COMPLETED";
    engine.getMatch("m30").status = "IN_PROGRESS";
    blockedResult = engine.overrideMatch("m14", "REG_ANISH", "REG_ROHAN", "PIN");
    assert.strictEqual(blockedResult.ok, false);
    assert.strictEqual(blockedResult.code, "OVERRIDE_BLOCKED");
  });

  // --------------------------------------------------------------------------
  // TEST 4: Multi-Source Slot Clearing Protection
  // --------------------------------------------------------------------------
  test("Test 4: Multi-Source Slot Clearing ensures rolling back one match does NOT wipe out another match's feeder", () => {
    // Two matches (m14 and m15) feed into m22 slots 1 and 2 respectively
    const engine = new DagBracketEngine([
      {
        id: "m14",
        number: 14,
        player1RegId: "REG_ROHAN",
        player2RegId: "REG_ANISH",
        status: "READY",
        nextWinMatchId: "m22",
        nextWinSlot: 1,
      },
      {
        id: "m15",
        number: 15,
        player1RegId: "REG_SUMAN",
        player2RegId: "REG_BIKRAM",
        status: "READY",
        nextWinMatchId: "m22",
        nextWinSlot: 2,
      },
      {
        id: "m22",
        number: 22,
        player1RegId: null,
        player2RegId: null,
        status: "PENDING",
      },
    ]);

    // 1. M15 finishes first: Suman wins over Bikram -> feeds M22 slot 2
    engine.completeMatch("m15", "REG_SUMAN", "REG_BIKRAM", "PIN");
    const m22AfterM15 = engine.getMatch("m22");
    assert.strictEqual(m22AfterM15.player1RegId, null);
    assert.strictEqual(m22AfterM15.player2RegId, "REG_SUMAN");
    assert.strictEqual(m22AfterM15.player2SourceMatchId, "m15");
    assert.strictEqual(m22AfterM15.status, "PENDING");

    // 2. M14 finishes: Rohan wins over Anish -> feeds M22 slot 1
    engine.completeMatch("m14", "REG_ROHAN", "REG_ANISH", "PIN");
    const m22AfterM14 = engine.getMatch("m22");
    assert.strictEqual(m22AfterM14.player1RegId, "REG_ROHAN");
    assert.strictEqual(m22AfterM14.player1SourceMatchId, "m14");
    assert.strictEqual(m22AfterM14.player2RegId, "REG_SUMAN");
    assert.strictEqual(m22AfterM14.player2SourceMatchId, "m15");
    assert.strictEqual(m22AfterM14.status, "READY");

    // 3. M14 is overridden! (Anish is the actual winner)
    const override = engine.overrideMatch("m14", "REG_ANISH", "REG_ROHAN", "PIN");
    assert.strictEqual(override.ok, true);

    const m22AfterOverride = engine.getMatch("m22");
    // CRITICAL ASSERTION: Slot 2 (Suman from m15) MUST NOT be wiped out!
    assert.strictEqual(m22AfterOverride.player2RegId, "REG_SUMAN");
    assert.strictEqual(m22AfterOverride.player2SourceMatchId, "m15");

    // Slot 1 is now Anish
    assert.strictEqual(m22AfterOverride.player1RegId, "REG_ANISH");
    assert.strictEqual(m22AfterOverride.player1SourceMatchId, "m14");
    assert.strictEqual(m22AfterOverride.status, "READY");
  });

  // --------------------------------------------------------------------------
  // TEST 5: Auto-advancing Byes at Bracket Creation
  // --------------------------------------------------------------------------
  test("Test 5: Byes auto-advance seeded players immediately without table assignment", () => {
    // 3 competitors in a 4-bracket: Top seed REG_PRABIN gets a bye in m1
    const engine = new DagBracketEngine([
      {
        id: "m1",
        number: 1,
        player1RegId: "REG_PRABIN",
        player2RegId: null,
        isBye: true,
        status: "PENDING",
        nextWinMatchId: "m3",
        nextWinSlot: 1,
        nextLossMatchId: null, // Byes have no losers bracket drop
        nextLossSlot: null,
      },
      {
        id: "m2",
        number: 2,
        player1RegId: "REG_KIRAN",
        player2RegId: "REG_DINESH",
        isBye: false,
        status: "READY",
        nextWinMatchId: "m3",
        nextWinSlot: 2,
        nextLossMatchId: "m4",
        nextLossSlot: 1,
      },
      {
        id: "m3",
        number: 3,
        player1RegId: null,
        player2RegId: null,
        status: "PENDING",
      },
      {
        id: "m4",
        number: 4,
        player1RegId: null,
        player2RegId: null,
        status: "PENDING",
      },
    ]);

    // Run auto-advance on bracket initialization
    const advanced = engine.autoAdvanceByes();
    assert.strictEqual(advanced, 1);

    const m1 = engine.getMatch("m1");
    assert.strictEqual(m1.status, "COMPLETED");
    assert.strictEqual(m1.winnerRegId, "REG_PRABIN");
    assert.strictEqual(m1.loserRegId, null);
    assert.strictEqual(m1.winMethod, "BYE");

    // Verify Prabin advanced to m3 Slot 1
    const m3 = engine.getMatch("m3");
    assert.strictEqual(m3.player1RegId, "REG_PRABIN");
    assert.strictEqual(m3.player1SourceMatchId, "m1");
    // Waiting for M2 winner -> status should still be PENDING
    assert.strictEqual(m3.status, "PENDING");

    // When M2 finishes, M3 becomes READY
    engine.completeMatch("m2", "REG_KIRAN", "REG_DINESH", "PIN");
    assert.strictEqual(m3.player2RegId, "REG_KIRAN");
    assert.strictEqual(m3.status, "READY");
  });

  // --------------------------------------------------------------------------
  // TEST 6: Chained / Cascading Byes
  // --------------------------------------------------------------------------
  test("Test 6: Transitive / Chained Byes propagate through multiple rounds", () => {
    // In deep brackets, high seed might receive a bye in R1 and R2
    const engine = new DagBracketEngine([
      {
        id: "m1",
        number: 1,
        player1RegId: "REG_CHAMP",
        player2RegId: null,
        isBye: true,
        status: "PENDING",
        nextWinMatchId: "m2",
        nextWinSlot: 1,
      },
      {
        id: "m2",
        number: 2,
        player1RegId: null,
        player2RegId: null,
        isBye: true, // Also a bye round
        status: "PENDING",
        nextWinMatchId: "m3",
        nextWinSlot: 1,
      },
      {
        id: "m3",
        number: 3,
        player1RegId: null,
        player2RegId: "REG_CHALLENGER",
        status: "PENDING",
      },
    ]);

    const advanced = engine.autoAdvanceByes();
    assert.strictEqual(advanced, 2);

    assert.strictEqual(engine.getMatch("m1").status, "COMPLETED");
    assert.strictEqual(engine.getMatch("m2").status, "COMPLETED");

    // Champ propagated directly to m3
    const m3 = engine.getMatch("m3");
    assert.strictEqual(m3.player1RegId, "REG_CHAMP");
    assert.strictEqual(m3.player2RegId, "REG_CHALLENGER");
    assert.strictEqual(m3.status, "READY");
  });

  // --------------------------------------------------------------------------
  // TEST 7: Input Validation and Integrity Guardrails
  // --------------------------------------------------------------------------
  test("Test 7: Prevents completing match with a winner not assigned to the match", () => {
    const engine = new DagBracketEngine([
      {
        id: "m1",
        number: 1,
        player1RegId: "REG_ROHAN",
        player2RegId: "REG_ANISH",
        status: "READY",
      },
    ]);

    assert.throws(
      () => {
        engine.completeMatch("m1", "REG_UNKNOWN_IMPOSTOR", "REG_ANISH", "PIN");
      },
      /Winner REG_UNKNOWN_IMPOSTOR is not a competitor in Match/
    );
  });

  // --------------------------------------------------------------------------
  // TEST 8: Re-verifying Status when Slot is Cleared Back to PENDING
  // --------------------------------------------------------------------------
  test("Test 8: Downstream match correctly reverts to PENDING if feeder match is rolled back", () => {
    const engine = new DagBracketEngine([
      {
        id: "m1",
        number: 1,
        player1RegId: "REG_A",
        player2RegId: "REG_B",
        status: "READY",
        nextWinMatchId: "m2",
        nextWinSlot: 1,
      },
      {
        id: "m2",
        number: 2,
        player1RegId: null,
        player2RegId: "REG_C", // Waiting for winner of m1
        status: "PENDING",
      },
    ]);

    // M1 completes -> M2 gets player 1 and becomes READY
    engine.completeMatch("m1", "REG_A", "REG_B", "PIN");
    assert.strictEqual(engine.getMatch("m2").status, "READY");

    // Manually clear feeder or simulate roll back before new winner set
    engine.clearSlotFromSource("m2", "m1", 1);
    assert.strictEqual(engine.getMatch("m2").player1RegId, null);
    assert.strictEqual(engine.getMatch("m2").status, "PENDING");
  });

  // --------------------------------------------------------------------------
  // TEST 9: Grand Finals Scenario A - WB Champion Wins (No Reset Needed)
  // --------------------------------------------------------------------------
  test("Test 9: Grand Finals Scenario A: WB Champion wins Match 1 -> Tournament Ends (Reset SKIPPED)", () => {
    const engine = new DagBracketEngine([
      {
        id: "grand_final",
        number: 1,
        label: "Grand Final Match 1",
        bracket: "FINALS",
        player1RegId: "REG_UNDFEATED_WB",
        player2RegId: "REG_CHALLENGER_LB",
        status: "READY",
        resetMatchId: "grand_final_reset",
      },
      {
        id: "grand_final_reset",
        number: 2,
        label: "Grand Final Reset",
        bracket: "FINALS",
        isResetMatch: true,
        player1RegId: null,
        player2RegId: null,
        status: "PENDING",
      },
    ]);

    // WB Champion wins Match 1
    engine.completeMatch("grand_final", "REG_UNDFEATED_WB", "REG_CHALLENGER_LB", "PIN");

    const gf = engine.getMatch("grand_final");
    const gfr = engine.getMatch("grand_final_reset");

    assert.strictEqual(gf.status, "COMPLETED");
    assert.strictEqual(gf.winnerRegId, "REG_UNDFEATED_WB");
    assert.strictEqual(gf.resetTriggered, false);

    // Reset match is marked SKIPPED because WB champion was undefeated
    assert.strictEqual(gfr.status, "SKIPPED");
    assert.ok(gfr.skippedReason.includes("Reset not required"));
  });

  // --------------------------------------------------------------------------
  // TEST 10: Grand Finals Scenario B - LB Champion Wins Match 1 (Bracket Reset Triggered)
  // --------------------------------------------------------------------------
  test("Test 10: Grand Finals Scenario B: LB Champion wins Match 1 -> Triggers Bracket Reset Rematch", () => {
    const engine = new DagBracketEngine([
      {
        id: "grand_final",
        number: 1,
        label: "Grand Final Match 1",
        bracket: "FINALS",
        player1RegId: "REG_UNDFEATED_WB",
        player2RegId: "REG_CHALLENGER_LB",
        status: "READY",
        resetMatchId: "grand_final_reset",
      },
      {
        id: "grand_final_reset",
        number: 2,
        label: "Grand Final Reset",
        bracket: "FINALS",
        isResetMatch: true,
        player1RegId: null,
        player2RegId: null,
        status: "PENDING",
      },
    ]);

    // LB Champion defeats WB Champion in Match 1!
    engine.completeMatch("grand_final", "REG_CHALLENGER_LB", "REG_UNDFEATED_WB", "PIN");

    const gf = engine.getMatch("grand_final");
    const gfr = engine.getMatch("grand_final_reset");

    assert.strictEqual(gf.status, "COMPLETED");
    assert.strictEqual(gf.resetTriggered, true);

    // Bracket Reset is triggered! Both enter with 1 loss each
    assert.strictEqual(gfr.status, "READY");
    assert.strictEqual(gfr.player1RegId, "REG_UNDFEATED_WB"); // Suffered 1st loss
    assert.strictEqual(gfr.player2RegId, "REG_CHALLENGER_LB"); // Won Match 1

    // Now play the Decider Match 2: WB Champion recovers and wins Decider
    engine.completeMatch("grand_final_reset", "REG_UNDFEATED_WB", "REG_CHALLENGER_LB", "PIN");
    assert.strictEqual(gfr.status, "COMPLETED");
    assert.strictEqual(gfr.winnerRegId, "REG_UNDFEATED_WB");
  });

  // --------------------------------------------------------------------------
  // TEST 11: Score Override on Grand Finals with Reset Rollback
  // --------------------------------------------------------------------------
  test("Test 11: Score override on Grand Finals Match 1 safely rolls back the reset match", () => {
    const engine = new DagBracketEngine([
      {
        id: "grand_final",
        number: 1,
        label: "Grand Final Match 1",
        bracket: "FINALS",
        player1RegId: "REG_WB",
        player2RegId: "REG_LB",
        status: "READY",
        resetMatchId: "grand_final_reset",
      },
      {
        id: "grand_final_reset",
        number: 2,
        label: "Grand Final Reset",
        bracket: "FINALS",
        isResetMatch: true,
        player1RegId: null,
        player2RegId: null,
        status: "PENDING",
      },
    ]);

    // 1. Initial result: LB wins Match 1 -> Reset is READY
    engine.completeMatch("grand_final", "REG_LB", "REG_WB", "PIN");
    assert.strictEqual(engine.getMatch("grand_final_reset").status, "READY");

    // 2. Video review correction: WB actually won Match 1!
    const override = engine.overrideMatch("grand_final", "REG_WB", "REG_LB", "PIN");
    assert.strictEqual(override.ok, true);

    // 3. Reset match should now be SKIPPED instead of READY
    assert.strictEqual(engine.getMatch("grand_final").winnerRegId, "REG_WB");
    assert.strictEqual(engine.getMatch("grand_final_reset").status, "SKIPPED");
  });

  // --------------------------------------------------------------------------
  // TEST 12: WB R1 BYE propagates "NO player" to LB R1 -> LB R1 becomes BYE
  // --------------------------------------------------------------------------
  test("Test 12: WB R1 BYE propagates 'NO player' to LB R1 so paired loser gets BYE status to advance", () => {
    const engine = new DagBracketEngine([
      {
        id: "wb_r1_m0",
        number: 1,
        player1RegId: "Competitor 1",
        player2RegId: "NO player",
        isBye: true,
        status: "BYE",
        nextWinMatchId: "wb_r2_m0",
        nextWinSlot: 1,
        nextLossMatchId: "lb_r1_m0",
        nextLossSlot: 1,
      },
      {
        id: "wb_r1_m1",
        number: 2,
        player1RegId: "Competitor 8",
        player2RegId: "Competitor 9",
        isBye: false,
        status: "READY",
        nextWinMatchId: "wb_r2_m0",
        nextWinSlot: 2,
        nextLossMatchId: "lb_r1_m0",
        nextLossSlot: 2,
      },
      {
        id: "wb_r2_m0",
        number: 9,
        player1RegId: null,
        player2RegId: null,
        status: "PENDING",
      },
      {
        id: "lb_r1_m0",
        number: 16,
        player1RegId: null,
        player2RegId: null,
        status: "PENDING",
        nextWinMatchId: "lb_r2_m0",
        nextWinSlot: 1,
      },
      {
        id: "lb_r2_m0",
        number: 20,
        player1RegId: null,
        player2RegId: null,
        status: "PENDING",
      },
    ]);

    // 1. Advance WB R1 M1 BYE -> Slot 1 of LB R1 M1 gets "NO player" (still PENDING waiting on M2)
    engine.completeMatch("wb_r1_m0", "Competitor 1", null, "BYE");
    const lb1 = engine.getMatch("lb_r1_m0");
    assert.strictEqual(lb1.player1RegId, "NO player");
    assert.strictEqual(lb1.player1SourceMatchId, "wb_r1_m0");
    assert.strictEqual(lb1.status, "PENDING");

    // 2. Complete WB R1 M2 (Competitor 8 pins Competitor 9) -> LB R1 M1 becomes BYE!
    engine.completeMatch("wb_r1_m1", "Competitor 8", "Competitor 9", "PIN");
    assert.strictEqual(lb1.player1RegId, "NO player");
    assert.strictEqual(lb1.player2RegId, "Competitor 9");
    assert.strictEqual(lb1.status, "BYE");

    // 3. Safe override on WB R1 M2 before LB R1 M1 advances -> preserves "NO player" and swaps to Competitor 8
    const ov = engine.overrideMatch("wb_r1_m1", "Competitor 9", "Competitor 8", "PIN");
    assert.strictEqual(ov.ok, true);
    assert.strictEqual(lb1.player1RegId, "NO player");
    assert.strictEqual(lb1.player2RegId, "Competitor 8");
    assert.strictEqual(lb1.status, "BYE");

    // 4. Advance LB R1 M1 BYE -> Competitor 8 moves to LB R2 M1 Slot 1
    engine.completeMatch("lb_r1_m0", "Competitor 8", null, "BYE");
    assert.strictEqual(lb1.status, "COMPLETED");
    assert.strictEqual(engine.getMatch("lb_r2_m0").player1RegId, "Competitor 8");
  });

  // --------------------------------------------------------------------------
  // TEST 13: Double "NO player" in LB R1 auto-resolves & propagates "NO player" to LB R2
  // --------------------------------------------------------------------------
  test("Test 13: Double 'NO player' in LB R1 auto-resolves as DEAD_BYE and makes LB R2 a BYE", () => {
    const engine = new DagBracketEngine([
      {
        id: "wb_r1_m2",
        number: 3,
        player1RegId: "Competitor 4",
        player2RegId: "NO player",
        isBye: true,
        status: "BYE",
        nextWinMatchId: "wb_r2_m1",
        nextWinSlot: 1,
        nextLossMatchId: "lb_r1_m1",
        nextLossSlot: 1,
      },
      {
        id: "wb_r1_m3",
        number: 4,
        player1RegId: "Competitor 5",
        player2RegId: "NO player",
        isBye: true,
        status: "BYE",
        nextWinMatchId: "wb_r2_m1",
        nextWinSlot: 2,
        nextLossMatchId: "lb_r1_m1",
        nextLossSlot: 2,
      },
      {
        id: "wb_r2_m1",
        number: 10,
        player1RegId: null,
        player2RegId: null,
        status: "PENDING",
        nextLossMatchId: "lb_r2_m1",
        nextLossSlot: 2,
      },
      {
        id: "lb_r1_m1",
        number: 17,
        player1RegId: null,
        player2RegId: null,
        status: "PENDING",
        nextWinMatchId: "lb_r2_m1",
        nextWinSlot: 1,
      },
      {
        id: "lb_r2_m1",
        number: 21,
        player1RegId: null,
        player2RegId: null,
        status: "PENDING",
      },
    ]);

    // Both WB R1 byes advance -> LB R1 M2 gets "NO player" in both slots
    engine.completeMatch("wb_r1_m2", "Competitor 4", null, "BYE");
    engine.completeMatch("wb_r1_m3", "Competitor 5", null, "BYE");

    const lb1 = engine.getMatch("lb_r1_m1");
    const lb2 = engine.getMatch("lb_r2_m1");

    // LB R1 M2 auto-resolved as DEAD_BYE and propagated "NO player" into LB R2 M2 Slot 1
    assert.strictEqual(lb1.status, "COMPLETED");
    assert.strictEqual(lb1.winMethod, "DEAD_BYE");
    assert.strictEqual(lb2.player1RegId, "NO player");
    assert.strictEqual(lb2.status, "PENDING");

    // WB R2 M2 completes -> loser drops into LB R2 M2 Slot 2 -> LB R2 M2 immediately becomes BYE!
    engine.completeMatch("wb_r2_m1", "Competitor 4", "Competitor 5", "PIN");
    assert.strictEqual(lb2.player1RegId, "NO player");
    assert.strictEqual(lb2.player2RegId, "Competitor 5");
    assert.strictEqual(lb2.status, "BYE");
  });

  console.log("------------------------------------------------------------");
  console.log(`Results: ${passedTests}/${totalTests} tests passed successfully.`);
  console.log("============================================================\n");
}

runAllTests();
