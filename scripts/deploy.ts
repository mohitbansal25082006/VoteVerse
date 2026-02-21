import { ethers } from "hardhat";

// ================================================================
// deploy.ts – VoteVerse Deployment Script
// ================================================================
// This script:
// 1. Deploys the VoteVerse smart contract to the blockchain
// 2. Creates a sample election with candidates
// 3. Prints deployment info
// ================================================================

async function main() {
  console.log("🚀 Starting VoteVerse deployment...\n");

  // ============================================================
  // Get deployer account
  // ============================================================
  // "signers" are the accounts available to sign transactions
  // The first one is the default deployer
  const [deployer] = await ethers.getSigners();

  console.log("📋 Deploying with account:", deployer.address);

  // Check deployer's balance
  const balance = await ethers.provider.getBalance(deployer.address);
  console.log("💰 Account balance:", ethers.formatEther(balance), "ETH\n");

  // ============================================================
  // Deploy VoteVerse Contract
  // ============================================================
  // "getContractFactory" loads the compiled contract
  // "deploy" actually sends the deployment transaction
  console.log("📦 Deploying VoteVerse contract...");

  const VoteVerse = await ethers.getContractFactory("VoteVerse");
  const voteVerse = await VoteVerse.deploy();

  // Wait for deployment to be confirmed on the blockchain
  await voteVerse.waitForDeployment();

  const contractAddress = await voteVerse.getAddress();
  console.log("✅ VoteVerse deployed to:", contractAddress);

  // ============================================================
  // Create a Sample Election
  // ============================================================
  console.log("\n🗳️  Creating sample election...");

  // Get current time + set voting window
  const currentTime = Math.floor(Date.now() / 1000); // Convert ms to seconds
  const startTime = currentTime + 60;                  // Starts in 1 minute
  const endTime = currentTime + 60 * 60 * 24;         // Ends in 24 hours

  const createTx = await voteVerse.createElection(
    "VoteVerse Student Council Election 2025",
    "Vote for your student council president!",
    startTime,
    endTime,
    false  // No registration required (open election)
  );

  await createTx.wait();
  console.log("✅ Sample election created! (ID: 1)");

  // ============================================================
  // Add Sample Candidates
  // ============================================================
  console.log("\n👤 Adding candidates...");

  const candidatesData = [
    {
      name: "Alex Johnson",
      description: "Fighting for better campus facilities and more scholarships",
      imageUrl: "https://api.dicebear.com/7.x/avataaars/svg?seed=Alex",
    },
    {
      name: "Maya Patel",
      description: "Advocating for mental health resources and inclusive events",
      imageUrl: "https://api.dicebear.com/7.x/avataaars/svg?seed=Maya",
    },
    {
      name: "Carlos Rivera",
      description: "Pushing for greener campus and tech innovation programs",
      imageUrl: "https://api.dicebear.com/7.x/avataaars/svg?seed=Carlos",
    },
    {
      name: "Priya Singh",
      description: "Committed to diversity, inclusion, and student welfare",
      imageUrl: "https://api.dicebear.com/7.x/avataaars/svg?seed=Priya",
    },
  ];

  for (const candidate of candidatesData) {
    const tx = await voteVerse.addCandidate(
      1, // Election ID
      candidate.name,
      candidate.description,
      candidate.imageUrl
    );
    await tx.wait();
    console.log(`  ✅ Added candidate: ${candidate.name}`);
  }

  // ============================================================
  // Print Summary
  // ============================================================
  console.log("\n" + "=".repeat(60));
  console.log("🎉 DEPLOYMENT COMPLETE!");
  console.log("=".repeat(60));
  console.log("📍 Contract Address:", contractAddress);
  console.log("👑 Admin Address:", deployer.address);
  console.log("🗳️  Elections Created: 1");
  console.log("👥 Candidates Added: 4");
  console.log("=".repeat(60));
  console.log("\n💡 TIP: Save the contract address above!");
  console.log("    You'll need it for the frontend (Part 2).\n");

  // ============================================================
  // Save deployment info to a JSON file (useful for frontend)
  // ============================================================
  const fs = await import("fs");
  const deploymentInfo = {
    network: "localhost",
    contractAddress: contractAddress,
    deployer: deployer.address,
    deployedAt: new Date().toISOString(),
    electionCount: 1,
  };

  fs.writeFileSync(
    "./deployment-info.json",
    JSON.stringify(deploymentInfo, null, 2)
  );

  console.log("📄 Deployment info saved to: deployment-info.json");
}

// Standard pattern: run main() and handle errors
main().catch((error) => {
  console.error("❌ Deployment failed:", error);
  process.exitCode = 1;
});