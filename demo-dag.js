/**
 * Interactive / Step-by-Step CLI Demonstration of DAG Bracket Engine
 * Supports ANY number of players and True Double Elimination (Grand Finals Bracket Reset):
 *   node demo-dag.js [playerCount] [type]
 *   Example: node demo-dag.js 21 DOUBLE_ELIM
 */

const { DagBracketEngine } = require("./dagEngine");
const { generateTournamentDAG } = require("./bracketGenerator");

function printBracketSummary(title, engine) {
  console.log(`\n============================================================`);
  console.log(` 📌 ${title}`);
  console.log(`============================================================`);
  const matches = engine.getAllMatches();
  const ready = matches.filter((m) => m.status === "READY").length;
  const pending = matches.filter((m) => m.status === "PENDING").length;
  const completed = matches.filter((m) => m.status === "COMPLETED").length;
  const skipped = matches.filter((m) => m.status === "SKIPPED").length;

  console.log(`Total Matches: ${matches.length} | Ready: ${ready} | Pending: ${pending} | Completed: ${completed} | Skipped: ${skipped}`);
}

function runDynamicDemo(playerCount = 21, type = "DOUBLE_ELIM") {
  console.log("\n============================================================");
  console.log(`   OMNIARENA FYP: DYNAMIC DAG BRACKET ENGINE DEMO           `);
  console.log(`   Generating Tournament for ${playerCount} Players (${type}) `);
  console.log("============================================================\n");

  // 1. Generate DAG
  const config = generateTournamentDAG(playerCount, type);
  console.log(`✔ Bracket generated dynamically:`);
  console.log(`   - Competitor Count (N): ${config.playerCount}`);
  console.log(`   - Bracket Size (P): ${config.bracketSize} (Power of 2)`);
  console.log(`   - Top Seed Byes (B): ${config.byesCount}`);
  console.log(`   - Total Graph Nodes (Matches): ${config.matches.length}`);

  const engine = new DagBracketEngine(config.matches);
  printBracketSummary("Step 1: Initial DAG Graph Structure", engine);

  // 2. Auto-advance Byes
  console.log("\n▶ [STEP 2] Executing topological autoAdvanceByes()...");
  const advancedByes = engine.autoAdvanceByes();
  console.log(`   ✔ Auto-advanced ${advancedByes} Bye match(es) across the DAG.`);
  printBracketSummary("Step 2: After Topological Bye Propagation", engine);

  // 3. Play first ready match and show edge routing
  const initialReady = engine.getAllMatches().filter((m) => m.status === "READY");
  const firstMatch = initialReady[0];
  console.log(`\n▶ [STEP 3] Simulating First Bout: Match #${firstMatch.number} (${firstMatch.label})`);
  console.log(`   Competitors: ${firstMatch.player1RegId} vs ${firstMatch.player2RegId}`);
  console.log(`   Result: ${firstMatch.player1RegId} wins by PIN!`);

  engine.completeMatch(firstMatch.id, firstMatch.player1RegId, firstMatch.player2RegId, "PIN");
  console.log(`   ✔ Winner routed to -> ${firstMatch.nextWinMatchId} (Slot ${firstMatch.nextWinSlot})`);
  if (firstMatch.nextLossMatchId) {
    console.log(`   ✔ Loser routed to  -> ${firstMatch.nextLossMatchId} (Slot ${firstMatch.nextLossSlot})`);
  }

  // 4. Safe Score Override Demonstration
  console.log(`\n▶ [STEP 4] Arbiters Review Bout: Video footage reveals foul; ${firstMatch.player2RegId} actually won!`);
  console.log(`   Executing engine.overrideMatch('${firstMatch.id}', '${firstMatch.player2RegId}', '${firstMatch.player1RegId}')...`);
  const overrideRes = engine.overrideMatch(firstMatch.id, firstMatch.player2RegId, firstMatch.player1RegId, "PIN");
  console.log(`   ✔ Override status: ${overrideRes.ok ? "SUCCESS (Safe Rollback & Re-route)" : "FAILED"}`);

  // 5. Downstream conflict lock test
  console.log(`\n▶ [STEP 5] Testing Downstream Conflict Prevention Guard:`);
  if (firstMatch.nextWinMatchId) {
    const downstreamMatch = engine.getMatch(firstMatch.nextWinMatchId);
    console.log(`   Simulating downstream Match #${downstreamMatch.number} starting table action (IN_PROGRESS)...`);
    downstreamMatch.status = "IN_PROGRESS";
    const blockedRes = engine.overrideMatch(firstMatch.id, firstMatch.player1RegId, firstMatch.player2RegId, "PIN");
    console.log(`   Attempting override on upstream Match #${firstMatch.number}:`);
    console.log(`   ✖ Result: ${blockedRes.ok ? "ALLOWED" : "BLOCKED"}`);
    console.log(`   ✖ Guardrail Code: ${blockedRes.code}`);
    console.log(`   ✖ Reason: ${blockedRes.message}`);
    downstreamMatch.status = "READY"; // Reset
  }

  // 6. Fast-forward through WB and LB up to Grand Finals
  console.log(`\n▶ [STEP 6] Fast-forwarding simulation up to the Grand Finals...`);
  let steps = 0;
  while (steps < 40) {
    steps++;
    engine.autoAdvanceByes();
    const ready = engine.getAllMatches().filter((m) => m.status === "READY" && m.id !== "grand_final" && m.id !== "grand_final_reset");
    if (ready.length === 0) break;
    for (const m of ready) {
      engine.completeMatch(m.id, m.player1RegId, m.player2RegId, "PIN");
    }
  }

  // 7. Demonstrate Grand Finals & Bracket Reset
  if (type === "DOUBLE_ELIM" && engine.matches.has("grand_final")) {
    const gf = engine.getMatch("grand_final");
    console.log("\n============================================================");
    console.log("   🏆 GRAND FINALS & TRUE DOUBLE ELIMINATION DEMO           ");
    console.log("============================================================");
    console.log(`Match 1: "${gf.player1RegId}" (WB Winner, 0 losses) vs "${gf.player2RegId}" (LB Winner, 1 loss)`);

    console.log("\n--- SCENARIO: LB Winner wins Match 1 (Forcing Bracket Reset) ---");
    console.log(`💥 "${gf.player2RegId}" pins "${gf.player1RegId}"!`);
    console.log(`   Rule: "${gf.player1RegId}" only had 0 losses, so they cannot be eliminated yet.`);
    console.log(`   Rule: Both competitors now have 1 loss each.`);

    engine.completeMatch("grand_final", gf.player2RegId, gf.player1RegId, "PIN");
    console.log(`   ✔ grand_final.resetTriggered: ${gf.resetTriggered}`);

    const gfr = engine.getMatch("grand_final_reset");
    console.log(`   ✔ grand_final_reset status: ${gfr.status}`);
    console.log(`   ✔ Slot 1: ${gfr.player1RegId} (from WB, suffered 1st loss)`);
    console.log(`   ✔ Slot 2: ${gfr.player2RegId} (from LB, won Match 1)`);

    console.log("\n--- DECIDER: Grand Final Reset (Match 2) ---");
    console.log(`🔥 In the rematch, "${gfr.player1RegId}" pins "${gfr.player2RegId}"!`);
    engine.completeMatch("grand_final_reset", gfr.player1RegId, gfr.player2RegId, "PIN");
    console.log(`   ✔ Decider Completed: ${gfr.winnerRegId} wins!`);
    console.log(`🏆 TOURNAMENT GRAND CHAMPION: ${gfr.winnerRegId}`);
    console.log(`🥈 RUNNER UP: ${gfr.loserRegId}`);
  }

  printBracketSummary("Tournament Completed", engine);
  console.log("============================================================\n");
}

const args = process.argv.slice(2);
const count = args[0] ? parseInt(args[0], 10) : 21;
const type = args[1] ? args[1].toUpperCase() : "DOUBLE_ELIM";

runDynamicDemo(count, type);
