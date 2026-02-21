import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

// ================================================================
// VoteVerseModule.ts – Hardhat Ignition Deployment Module
// ================================================================
//
// CONCEPT: Hardhat Ignition
//
// Hardhat Ignition is a DECLARATIVE deployment system.
// Instead of writing step-by-step imperative scripts like:
//   "Deploy contract → wait → call function → wait → done"
//
// You DECLARE what you want deployed and what operations to run.
// Ignition figures out the optimal order, handles errors,
// retries on failure, and can RESUME from where it left off.
//
// KEY BENEFITS over plain deploy scripts:
//   ✅ Resumes interrupted deployments automatically
//   ✅ Tracks deployment state in ignition/deployments/
//   ✅ Sends independent transactions in parallel (faster)
//   ✅ Bumps gas automatically for stuck transactions
//   ✅ Works with --verify flag to auto-verify on Etherscan
//
// HOW TO USE:
//   Local:   npx hardhat ignition deploy ignition/modules/VoteVerseModule.ts --network localhost
//   Sepolia: npx hardhat ignition deploy ignition/modules/VoteVerseModule.ts --network sepolia --verify
// ================================================================

const VoteVerseModule = buildModule("VoteVerseModule", (m) => {
    // ----------------------------------------------------------------
    // Step 1: Declare the VoteVerse contract to deploy
    // m.contract() tells Ignition: "Deploy this contract"
    // ----------------------------------------------------------------
    const voteVerse = m.contract("VoteVerse");

    // ----------------------------------------------------------------
    // Step 2: Post-deployment setup using m.call()
    // m.call() tells Ignition: "After deploying, call this function"
    // Ignition automatically waits for the deploy before calling.
    //
    // We create a sample election with real timestamps.
    // Note: For Sepolia, we set start 5 minutes in the future (300s)
    // and end 7 days from now (604800s).
    //
    // Math.floor(Date.now() / 1000) = current Unix timestamp in seconds
    // ----------------------------------------------------------------

    const NOW = Math.floor(Date.now() / 1000);
    const START_TIME = NOW + 300;        // 5 minutes from now
    const END_TIME   = NOW + 604800;     // 7 days from now

    // Create the first election
    const createElectionCall = m.call(voteVerse, "createElection", [
        "VoteVerse Genesis Election",
        "The first official VoteVerse election on the Sepolia testnet! Vote for your favourite blockchain.",
        START_TIME,
        END_TIME,
        false, // Open election – anyone with a wallet can vote
    ], {
        id: "createGenesisElection",   // Unique ID for Ignition's journal
        after: [voteVerse],            // Run only after contract is deployed
    });

    // Add Candidate 1
    m.call(voteVerse, "addCandidate", [
        1n,
        "Ethereum",
        "The original smart contract platform powering Web3",
        "https://api.dicebear.com/7.x/shapes/svg?seed=Ethereum&backgroundColor=6366f1",
    ], {
        id: "addCandidate1",
        after: [createElectionCall],   // Run only after election is created
    });

    // Add Candidate 2
    m.call(voteVerse, "addCandidate", [
        1n,
        "Solana",
        "High-speed blockchain with sub-second finality",
        "https://api.dicebear.com/7.x/shapes/svg?seed=Solana&backgroundColor=9945ff",
    ], {
        id: "addCandidate2",
        after: [createElectionCall],
    });

    // Add Candidate 3
    m.call(voteVerse, "addCandidate", [
        1n,
        "Polygon",
        "Ethereum's favourite Layer-2 scaling solution",
        "https://api.dicebear.com/7.x/shapes/svg?seed=Polygon&backgroundColor=8247e5",
    ], {
        id: "addCandidate3",
        after: [createElectionCall],
    });

    // Add Candidate 4
    m.call(voteVerse, "addCandidate", [
        1n,
        "Avalanche",
        "Lightning-fast, low-cost, eco-friendly blockchain",
        "https://api.dicebear.com/7.x/shapes/svg?seed=Avalanche&backgroundColor=e84142",
    ], {
        id: "addCandidate4",
        after: [createElectionCall],
    });

    // ----------------------------------------------------------------
    // Return the contract so tests/scripts can access the deployed address
    // ----------------------------------------------------------------
    return { voteVerse };
});

export default VoteVerseModule;