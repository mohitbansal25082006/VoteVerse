import { loadFixture, time } from "@nomicfoundation/hardhat-network-helpers";
import { expect } from "chai";
import { ethers } from "hardhat";
// ================================================================
// VoteVerse.test.ts – Complete Test Suite (Part 3 – with NFT Tests)
// ================================================================
//
// WHAT'S NEW IN PART 3 vs PART 1 TESTS:
// ✅ ERC-721 standard compliance (name, symbol, balanceOf, ownerOf)
// ✅ NFT minted automatically on castVote()
// ✅ tokenURI returns valid base64 JSON + embedded SVG
// ✅ getBadgesOfVoter / getBadgeInfo / voterBadgeToken
// ✅ Token transferability (NFT can move between wallets)
// ✅ totalTokensMinted counter tracks correctly
// ✅ Multiple voters get separate token IDs
//
// HOW TO RUN:
// npx hardhat compile ← must run first (generates typechain-types)
// npx hardhat test ← runs all ~55 tests
// npx hardhat test --grep "NFT" ← only NFT tests
// ================================================================
import type { BaseContract, ContractTransactionResponse } from "ethers";
// ---- Minimal TypeScript type for VoteVerse contract ----
// This mirrors the contract's public interface so TypeScript is happy
// BEFORE the typechain-types folder is generated.
// After "npx hardhat compile" runs, you can also import:
// import { VoteVerse } from "../typechain-types";
interface VoteVerseContract extends BaseContract {
  // Admin / setup
  admin(): Promise<string>;
  electionCount(): Promise<bigint>;
  totalTokensMinted(): Promise<bigint>;
  createElection(title: string, desc: string, start: bigint, end: bigint, reg: boolean): Promise<ContractTransactionResponse>;
  addCandidate(electionId: bigint, name: string, desc: string, img: string): Promise<ContractTransactionResponse>;
  registerVoter(electionId: bigint, voter: string): Promise<ContractTransactionResponse>;
  batchRegisterVoters(electionId: bigint, voters: string[]): Promise<ContractTransactionResponse>;
  finalizeElection(electionId: bigint): Promise<ContractTransactionResponse>;
  // Voting
  castVote(electionId: bigint, candidateId: bigint): Promise<ContractTransactionResponse>;
  hasVoted(electionId: bigint, voter: string): Promise<boolean>;
  voterChoice(electionId: bigint, voter: string): Promise<bigint>;
  getVoterInfo(electionId: bigint, voter: string): Promise<[boolean, bigint]>;
  requiresRegistration(electionId: bigint): Promise<boolean>;
  registeredVoters(electionId: bigint, voter: string): Promise<boolean>;
  // Read
  getElection(id: bigint): Promise<any>;
  getAllElections(): Promise<any[]>;
  getCandidate(electionId: bigint, candidateId: bigint): Promise<any>;
  getAllCandidates(electionId: bigint): Promise<any[]>;
  getResults(electionId: bigint): Promise<[string[], bigint[], bigint]>;
  getWinner(electionId: bigint): Promise<bigint>;
  getElectionStatus(electionId: bigint): Promise<string>;
  isElectionOpen(electionId: bigint): Promise<boolean>;
  getRemainingTime(electionId: bigint): Promise<bigint>;
  // NFT (ERC-721 + VoteVerse extras)
  name(): Promise<string>;
  symbol(): Promise<string>;
  totalTokensMinted(): Promise<bigint>;
  balanceOf(owner: string): Promise<bigint>;
  ownerOf(tokenId: bigint): Promise<string>;
  tokenURI(tokenId: bigint): Promise<string>;
  getBadgesOfVoter(voter: string): Promise<bigint[]>;
  getBadgeInfo(tokenId: bigint): Promise<any>;
  voterBadgeToken(electionId: bigint, voter: string): Promise<bigint>;
  approve(to: string, tokenId: bigint): Promise<ContractTransactionResponse>;
  transferFrom(from: string, to: string, tokenId: bigint): Promise<ContractTransactionResponse>;
  getApproved(tokenId: bigint): Promise<string>;
  isApprovedForAll(owner: string, operator: string): Promise<boolean>;
  setApprovalForAll(operator: string, approved: boolean): Promise<ContractTransactionResponse>;
  connect(signer: any): VoteVerseContract;
}
// ================================================================
// SECTION 1: FIXTURES
// A "fixture" is a reusable setup function.
// loadFixture() re-uses the result if called multiple times –
// this dramatically speeds up tests by only deploying once.
// ================================================================
async function deployVoteVerseFixture() {
  const [owner, voter1, voter2, voter3, nonAdmin] = await ethers.getSigners();
  const VoteVerseFactory = await ethers.getContractFactory("VoteVerse");
  const voteVerse = (await VoteVerseFactory.deploy()) as unknown as VoteVerseContract;
  // Timestamps: start 1 hour from "now" (Hardhat's simulated time), end in 7 days
  const now = BigInt(await time.latest());
  const startTime = now + 3600n; // 1 hour from now
  const endTime = now + 604800n; // 7 days from now
  return { voteVerse, owner, voter1, voter2, voter3, nonAdmin, startTime, endTime };
}
async function deployWithElectionFixture() {
  const base = await deployVoteVerseFixture();
  const { voteVerse, startTime, endTime } = base;
  await voteVerse.createElection("Test Election", "Test desc", startTime, endTime, false);
  const electionId = 1n;
  await voteVerse.addCandidate(electionId, "Alice", "Candidate A", "");
  await voteVerse.addCandidate(electionId, "Bob", "Candidate B", "");
  await voteVerse.addCandidate(electionId, "Charlie", "Candidate C", "");
  return { ...base, electionId };
}
async function deployWithVotesFixture() {
  const base = await deployWithElectionFixture();
  const { voteVerse, voter1, voter2, voter3, startTime, electionId } = base;
  // Fast-forward time so election is open
  await time.increaseTo(Number(startTime) + 1);
  await voteVerse.connect(voter1).castVote(electionId, 1n); // Alice
  await voteVerse.connect(voter2).castVote(electionId, 1n); // Alice
  await voteVerse.connect(voter3).castVote(electionId, 2n); // Bob
  return { ...base };
}
// ================================================================
// SECTION 2: DEPLOYMENT TESTS
// ================================================================
describe("Deployment", function () {
  it("Should set the deployer as admin", async function () {
    const { voteVerse, owner } = await loadFixture(deployVoteVerseFixture);
    expect(await voteVerse.admin()).to.equal(owner.address);
  });
  it("Should start with zero elections", async function () {
    const { voteVerse } = await loadFixture(deployVoteVerseFixture);
    expect(await voteVerse.electionCount()).to.equal(0n);
  });
  it("Should start with zero NFTs minted", async function () {
    const { voteVerse } = await loadFixture(deployVoteVerseFixture);
    expect(await voteVerse.totalTokensMinted()).to.equal(0n);
  });
  it("Should have correct NFT name and symbol", async function () {
    const { voteVerse } = await loadFixture(deployVoteVerseFixture);
    expect(await voteVerse.name()).to.equal("VoteVerse Voter Badge");
    expect(await voteVerse.symbol()).to.equal("VVBADGE");
  });
});
// ================================================================
// SECTION 3: ELECTION CREATION
// ================================================================
describe("Creating Elections", function () {
  it("Admin can create an election and electionCount increments", async function () {
    const { voteVerse, startTime, endTime } = await loadFixture(deployVoteVerseFixture);
    await voteVerse.createElection("My Election", "Description", startTime, endTime, false);
    expect(await voteVerse.electionCount()).to.equal(1n);
  });
  it("Created election has correct data", async function () {
    const { voteVerse, startTime, endTime } = await loadFixture(deployVoteVerseFixture);
    await voteVerse.createElection("Council Vote", "Pick a leader", startTime, endTime, false);
    const elec = await voteVerse.getElection(1n);
    expect(elec.title).to.equal("Council Vote");
    expect(elec.description).to.equal("Pick a leader");
    expect(elec.startTime).to.equal(startTime);
    expect(elec.endTime).to.equal(endTime);
    expect(elec.isActive).to.be.true;
    expect(elec.resultsFinalized).to.be.false;
    expect(elec.totalVotes).to.equal(0n);
    expect(elec.candidateCount).to.equal(0n);
  });
  it("Non-admin cannot create an election", async function () {
    const { voteVerse, nonAdmin, startTime, endTime } = await loadFixture(deployVoteVerseFixture);
    await expect(
      voteVerse.connect(nonAdmin).createElection("Hack", "", startTime, endTime, false)
    ).to.be.revertedWith("VoteVerse: Only admin can perform this action");
  });
  it("Rejects empty title", async function () {
    const { voteVerse, startTime, endTime } = await loadFixture(deployVoteVerseFixture);
    await expect(
      voteVerse.createElection("", "desc", startTime, endTime, false)
    ).to.be.revertedWith("VoteVerse: Title cannot be empty");
  });
  it("Rejects end time before start time", async function () {
    const { voteVerse, startTime } = await loadFixture(deployVoteVerseFixture);
    await expect(
      voteVerse.createElection("Bad", "desc", startTime, startTime - 1n, false)
    ).to.be.revertedWith("VoteVerse: End time must be after start time");
  });
  it("Emits ElectionCreated event", async function () {
    const { voteVerse, startTime, endTime } = await loadFixture(deployVoteVerseFixture);
    await expect(
      voteVerse.createElection("Event Test", "desc", startTime, endTime, false)
    ).to.emit(voteVerse, "ElectionCreated").withArgs(1n, "Event Test", startTime, endTime);
  });
  it("Multiple elections get sequential IDs", async function () {
    const { voteVerse, startTime, endTime } = await loadFixture(deployVoteVerseFixture);
    await voteVerse.createElection("E1", "d", startTime, endTime, false);
    await voteVerse.createElection("E2", "d", startTime, endTime, false);
    await voteVerse.createElection("E3", "d", startTime, endTime, false);
    expect(await voteVerse.electionCount()).to.equal(3n);
    const all = await voteVerse.getAllElections();
    expect(all.length).to.equal(3);
    expect(all[2].title).to.equal("E3");
  });
});
// ================================================================
// SECTION 4: CANDIDATE MANAGEMENT
// ================================================================
describe("Adding Candidates", function () {
  it("Admin can add candidates", async function () {
    const { voteVerse, electionId } = await loadFixture(deployWithElectionFixture);
    const elec = await voteVerse.getElection(electionId);
    expect(elec.candidateCount).to.equal(3n);
  });
  it("Candidate data is stored correctly", async function () {
    const { voteVerse, electionId } = await loadFixture(deployWithElectionFixture);
    const c = await voteVerse.getCandidate(electionId, 1n);
    expect(c.name).to.equal("Alice");
    expect(c.description).to.equal("Candidate A");
    expect(c.voteCount).to.equal(0n);
  });
  it("getAllCandidates returns all candidates", async function () {
    const { voteVerse, electionId } = await loadFixture(deployWithElectionFixture);
    const cands = await voteVerse.getAllCandidates(electionId);
    expect(cands.length).to.equal(3);
    expect(cands[0].name).to.equal("Alice");
    expect(cands[1].name).to.equal("Bob");
    expect(cands[2].name).to.equal("Charlie");
  });
  it("Non-admin cannot add candidate", async function () {
    const { voteVerse, nonAdmin, electionId } = await loadFixture(deployWithElectionFixture);
    await expect(
      voteVerse.connect(nonAdmin).addCandidate(electionId, "Hack", "", "")
    ).to.be.revertedWith("VoteVerse: Only admin can perform this action");
  });
  it("Rejects empty candidate name", async function () {
    const { voteVerse, electionId } = await loadFixture(deployWithElectionFixture);
    await expect(
      voteVerse.addCandidate(electionId, "", "desc", "")
    ).to.be.revertedWith("VoteVerse: Candidate name cannot be empty");
  });
  it("Emits CandidateAdded event", async function () {
    const { voteVerse, startTime, endTime } = await loadFixture(deployVoteVerseFixture);
    await voteVerse.createElection("E", "d", startTime, endTime, false);
    await expect(voteVerse.addCandidate(1n, "Dave", "desc", ""))
      .to.emit(voteVerse, "CandidateAdded").withArgs(1n, 1n, "Dave");
  });
});
// ================================================================
// SECTION 5: VOTING LOGIC
// ================================================================
describe("Voting", function () {
  it("Voter can cast a valid vote", async function () {
    const { voteVerse, voter1, startTime, electionId } = await loadFixture(deployWithElectionFixture);
    await time.increaseTo(Number(startTime) + 1);
    await voteVerse.connect(voter1).castVote(electionId, 1n);
    expect(await voteVerse.hasVoted(electionId, voter1.address)).to.be.true;
  });
  it("Vote count increments correctly", async function () {
    const { voteVerse, voter1, startTime, electionId } = await loadFixture(deployWithElectionFixture);
    await time.increaseTo(Number(startTime) + 1);
    await voteVerse.connect(voter1).castVote(electionId, 1n);
    const c = await voteVerse.getCandidate(electionId, 1n);
    expect(c.voteCount).to.equal(1n);
    const elec = await voteVerse.getElection(electionId);
    expect(elec.totalVotes).to.equal(1n);
  });
  it("getVoterInfo returns correct data after voting", async function () {
    const { voteVerse, voter1, startTime, electionId } = await loadFixture(deployWithElectionFixture);
    await time.increaseTo(Number(startTime) + 1);
    await voteVerse.connect(voter1).castVote(electionId, 2n);
    const [voted, candId] = await voteVerse.getVoterInfo(electionId, voter1.address);
    expect(voted).to.be.true;
    expect(candId).to.equal(2n);
  });
  it("Prevents double voting", async function () {
    const { voteVerse, voter1, startTime, electionId } = await loadFixture(deployWithElectionFixture);
    await time.increaseTo(Number(startTime) + 1);
    await voteVerse.connect(voter1).castVote(electionId, 1n);
    await expect(
      voteVerse.connect(voter1).castVote(electionId, 2n)
    ).to.be.revertedWith("VoteVerse: You have already voted in this election");
  });
  it("Cannot vote before election starts", async function () {
    const { voteVerse, voter1, electionId } = await loadFixture(deployWithElectionFixture);
    await expect(
      voteVerse.connect(voter1).castVote(electionId, 1n)
    ).to.be.revertedWith("VoteVerse: Election has not started yet");
  });
  it("Cannot vote after election ends", async function () {
    const { voteVerse, voter1, endTime, electionId } = await loadFixture(deployWithElectionFixture);
    await time.increaseTo(Number(endTime) + 1);
    await expect(
      voteVerse.connect(voter1).castVote(electionId, 1n)
    ).to.be.revertedWith("VoteVerse: Election has ended");
  });
  it("Emits VoteCast event", async function () {
    const { voteVerse, voter1, startTime, electionId } = await loadFixture(deployWithElectionFixture);
    await time.increaseTo(Number(startTime) + 1);
    await expect(voteVerse.connect(voter1).castVote(electionId, 1n))
      .to.emit(voteVerse, "VoteCast").withArgs(electionId, 1n, voter1.address);
  });
  it("Multiple voters can vote for different candidates", async function () {
    const { voteVerse, voter1, voter2, voter3, startTime, electionId } = await loadFixture(deployWithElectionFixture);
    await time.increaseTo(Number(startTime) + 1);
    await voteVerse.connect(voter1).castVote(electionId, 1n);
    await voteVerse.connect(voter2).castVote(electionId, 2n);
    await voteVerse.connect(voter3).castVote(electionId, 1n);
    const elec = await voteVerse.getElection(electionId);
    expect(elec.totalVotes).to.equal(3n);
    const alice = await voteVerse.getCandidate(electionId, 1n);
    const bob = await voteVerse.getCandidate(electionId, 2n);
    expect(alice.voteCount).to.equal(2n);
    expect(bob.voteCount).to.equal(1n);
  });
  it("Rejects invalid candidate ID 0", async function () {
    const { voteVerse, voter1, startTime, electionId } = await loadFixture(deployWithElectionFixture);
    await time.increaseTo(Number(startTime) + 1);
    await expect(
      voteVerse.connect(voter1).castVote(electionId, 0n)
    ).to.be.revertedWith("VoteVerse: Invalid candidate ID");
  });
  it("Rejects out-of-range candidate ID", async function () {
    const { voteVerse, voter1, startTime, electionId } = await loadFixture(deployWithElectionFixture);
    await time.increaseTo(Number(startTime) + 1);
    await expect(
      voteVerse.connect(voter1).castVote(electionId, 999n)
    ).to.be.revertedWith("VoteVerse: Invalid candidate ID");
  });
});
// ================================================================
// SECTION 6: RESULTS & WINNER
// ================================================================
describe("Results & Winner", function () {
  it("getResults returns correct names, counts and total", async function () {
    const { voteVerse, electionId } = await loadFixture(deployWithVotesFixture);
    const [names, counts, total] = await voteVerse.getResults(electionId);
    expect(names[0]).to.equal("Alice");
    expect(names[1]).to.equal("Bob");
    expect(Number(counts[0])).to.equal(2);
    expect(Number(counts[1])).to.equal(1);
    expect(Number(total)).to.equal(3);
  });
  it("getWinner identifies candidate with most votes", async function () {
    const { voteVerse, electionId } = await loadFixture(deployWithVotesFixture);
    const winnerId = await voteVerse.getWinner(electionId);
    expect(winnerId).to.equal(1n); // Alice has 2 votes
  });
});
// ================================================================
// SECTION 7: ELECTION STATUS & TIME
// ================================================================
describe("Election Status", function () {
  it("Status is 'Upcoming' before start", async function () {
    const { voteVerse, electionId } = await loadFixture(deployWithElectionFixture);
    expect(await voteVerse.getElectionStatus(electionId)).to.equal("Upcoming");
  });
  it("Status is 'Active' during voting window", async function () {
    const { voteVerse, startTime, electionId } = await loadFixture(deployWithElectionFixture);
    await time.increaseTo(Number(startTime) + 1);
    expect(await voteVerse.getElectionStatus(electionId)).to.equal("Active");
  });
  it("Status is 'Ended - Awaiting Finalization' after end", async function () {
    const { voteVerse, endTime, electionId } = await loadFixture(deployWithElectionFixture);
    await time.increaseTo(Number(endTime) + 1);
    expect(await voteVerse.getElectionStatus(electionId)).to.equal("Ended - Awaiting Finalization");
  });
  it("Status is 'Finalized' after finalizeElection", async function () {
    const { voteVerse, endTime, electionId } = await loadFixture(deployWithElectionFixture);
    await time.increaseTo(Number(endTime) + 1);
    await voteVerse.finalizeElection(electionId);
    expect(await voteVerse.getElectionStatus(electionId)).to.equal("Finalized");
  });
  it("isElectionOpen returns true only during active window", async function () {
    const { voteVerse, startTime, endTime, electionId } = await loadFixture(deployWithElectionFixture);
    expect(await voteVerse.isElectionOpen(electionId)).to.be.false;
    await time.increaseTo(Number(startTime) + 1);
    expect(await voteVerse.isElectionOpen(electionId)).to.be.true;
    await time.increaseTo(Number(endTime) + 1);
    expect(await voteVerse.isElectionOpen(electionId)).to.be.false;
  });
  it("getRemainingTime decreases over time", async function () {
    const { voteVerse, startTime, electionId } = await loadFixture(deployWithElectionFixture);
    await time.increaseTo(Number(startTime) + 1);
    const t1 = await voteVerse.getRemainingTime(electionId);
    await time.increase(3600); // advance 1 hour
    const t2 = await voteVerse.getRemainingTime(electionId);
    expect(t1 > t2).to.be.true;
  });
});
// ================================================================
// SECTION 8: FINALIZATION
// ================================================================
describe("Finalization", function () {
  it("Admin can finalize a ended election", async function () {
    const { voteVerse, endTime, electionId } = await loadFixture(deployWithElectionFixture);
    await time.increaseTo(Number(endTime) + 1);
    await voteVerse.finalizeElection(electionId);
    const elec = await voteVerse.getElection(electionId);
    expect(elec.resultsFinalized).to.be.true;
    expect(elec.isActive).to.be.false;
  });
  it("Emits ResultsFinalized event with winner ID", async function () {
    const { voteVerse, voter1, startTime, endTime, electionId } = await loadFixture(deployWithElectionFixture);
    await time.increaseTo(Number(startTime) + 1);
    await voteVerse.connect(voter1).castVote(electionId, 2n);
    await time.increaseTo(Number(endTime) + 1);
    await expect(voteVerse.finalizeElection(electionId))
      .to.emit(voteVerse, "ResultsFinalized").withArgs(electionId, 2n);
  });
  it("Cannot finalize an already-finalized election", async function () {
    const { voteVerse, endTime, electionId } = await loadFixture(deployWithElectionFixture);
    await time.increaseTo(Number(endTime) + 1);
    await voteVerse.finalizeElection(electionId);
    await expect(
      voteVerse.finalizeElection(electionId)
    ).to.be.revertedWith("VoteVerse: Results already finalized");
  });
  it("Non-admin cannot finalize", async function () {
    const { voteVerse, nonAdmin, endTime, electionId } = await loadFixture(deployWithElectionFixture);
    await time.increaseTo(Number(endTime) + 1);
    await expect(
      voteVerse.connect(nonAdmin).finalizeElection(electionId)
    ).to.be.revertedWith("VoteVerse: Only admin can perform this action");
  });
});
// ================================================================
// SECTION 9: WHITELIST ELECTIONS
// ================================================================
describe("Whitelist Elections", function () {
  async function deployWhitelistFixture() {
    const base = await deployVoteVerseFixture();
    const { voteVerse, startTime, endTime } = base;
    await voteVerse.createElection("Whitelist Election", "Only registered can vote", startTime, endTime, true);
    const electionId = 1n;
    await voteVerse.addCandidate(electionId, "Alice", "Candidate A", "");
    return { ...base, electionId };
  }
  it("Unregistered voter cannot vote", async function () {
    const { voteVerse, voter1, startTime, electionId } = await loadFixture(deployWhitelistFixture);
    await time.increaseTo(Number(startTime) + 1);
    await expect(
      voteVerse.connect(voter1).castVote(electionId, 1n)
    ).to.be.revertedWith("VoteVerse: You are not registered to vote in this election");
  });
  it("Registered voter can vote", async function () {
    const { voteVerse, voter1, startTime, electionId } = await loadFixture(deployWhitelistFixture);
    await voteVerse.registerVoter(electionId, voter1.address);
    await time.increaseTo(Number(startTime) + 1);
    await voteVerse.connect(voter1).castVote(electionId, 1n);
    expect(await voteVerse.hasVoted(electionId, voter1.address)).to.be.true;
  });
  it("Emits VoterRegistered event", async function () {
    const { voteVerse, voter1, electionId } = await loadFixture(deployWhitelistFixture);
    await expect(voteVerse.registerVoter(electionId, voter1.address))
      .to.emit(voteVerse, "VoterRegistered").withArgs(electionId, voter1.address);
  });
  it("Cannot register same voter twice", async function () {
    const { voteVerse, voter1, electionId } = await loadFixture(deployWhitelistFixture);
    await voteVerse.registerVoter(electionId, voter1.address);
    await expect(
      voteVerse.registerVoter(electionId, voter1.address)
    ).to.be.revertedWith("VoteVerse: Voter already registered");
  });
  it("Batch registration works", async function () {
    const { voteVerse, voter1, voter2, voter3, electionId } = await loadFixture(deployWhitelistFixture);
    await voteVerse.batchRegisterVoters(electionId, [voter1.address, voter2.address, voter3.address]);
    expect(await voteVerse.registeredVoters(electionId, voter1.address)).to.be.true;
    expect(await voteVerse.registeredVoters(electionId, voter2.address)).to.be.true;
    expect(await voteVerse.registeredVoters(electionId, voter3.address)).to.be.true;
  });
  it("requiresRegistration flag is set correctly", async function () {
    const { voteVerse, electionId } = await loadFixture(deployWhitelistFixture);
    expect(await voteVerse.requiresRegistration(electionId)).to.be.true;
  });
});
// ================================================================
// SECTION 10: NFT VOTER BADGE – CORE TESTS
// ================================================================
describe("NFT Voter Badge – Core", function () {
  it("castVote automatically mints a badge NFT to the voter", async function () {
    const { voteVerse, voter1, startTime, electionId } = await loadFixture(deployWithElectionFixture);
    await time.increaseTo(Number(startTime) + 1);
    expect(await voteVerse.balanceOf(voter1.address)).to.equal(0n);
    await voteVerse.connect(voter1).castVote(electionId, 1n);
    // Now voter1 should own 1 NFT
    expect(await voteVerse.balanceOf(voter1.address)).to.equal(1n);
  });
  it("Minted NFT has token ID 1 for first vote", async function () {
    const { voteVerse, voter1, startTime, electionId } = await loadFixture(deployWithElectionFixture);
    await time.increaseTo(Number(startTime) + 1);
    await voteVerse.connect(voter1).castVote(electionId, 1n);
    // The first ever minted token has ID = 1
    expect(await voteVerse.ownerOf(1n)).to.equal(voter1.address);
  });
  it("totalTokensMinted increments after each vote", async function () {
    const { voteVerse, voter1, voter2, voter3, startTime, electionId } = await loadFixture(deployWithElectionFixture);
    await time.increaseTo(Number(startTime) + 1);
    expect(await voteVerse.totalTokensMinted()).to.equal(0n);
    await voteVerse.connect(voter1).castVote(electionId, 1n);
    expect(await voteVerse.totalTokensMinted()).to.equal(1n);
    await voteVerse.connect(voter2).castVote(electionId, 1n);
    expect(await voteVerse.totalTokensMinted()).to.equal(2n);
    await voteVerse.connect(voter3).castVote(electionId, 2n);
    expect(await voteVerse.totalTokensMinted()).to.equal(3n);
  });
  it("Each voter gets a unique token ID", async function () {
    const { voteVerse, voter1, voter2, voter3, startTime, electionId } = await loadFixture(deployWithElectionFixture);
    await time.increaseTo(Number(startTime) + 1);
    await voteVerse.connect(voter1).castVote(electionId, 1n);
    await voteVerse.connect(voter2).castVote(electionId, 1n);
    await voteVerse.connect(voter3).castVote(electionId, 2n);
    // Each has their own token
    expect(await voteVerse.ownerOf(1n)).to.equal(voter1.address);
    expect(await voteVerse.ownerOf(2n)).to.equal(voter2.address);
    expect(await voteVerse.ownerOf(3n)).to.equal(voter3.address);
  });
  it("Emits VoterBadgeMinted event with correct args", async function () {
    const { voteVerse, voter1, startTime, electionId } = await loadFixture(deployWithElectionFixture);
    await time.increaseTo(Number(startTime) + 1);
    await expect(voteVerse.connect(voter1).castVote(electionId, 1n))
      .to.emit(voteVerse, "VoterBadgeMinted")
      .withArgs(1n, electionId, voter1.address);
  });
  it("voterBadgeToken maps electionId+voter to token ID", async function () {
    const { voteVerse, voter1, startTime, electionId } = await loadFixture(deployWithElectionFixture);
    await time.increaseTo(Number(startTime) + 1);
    // Before voting: mapping returns 0 (no badge)
    expect(await voteVerse.voterBadgeToken(electionId, voter1.address)).to.equal(0n);
    await voteVerse.connect(voter1).castVote(electionId, 1n);
    // After voting: mapping returns 1 (token ID 1)
    expect(await voteVerse.voterBadgeToken(electionId, voter1.address)).to.equal(1n);
  });
});
// ================================================================
// SECTION 11: NFT VOTER BADGE – METADATA TESTS
// ================================================================
describe("NFT Voter Badge – Metadata", function () {
  it("tokenURI returns a valid data URI string", async function () {
    const { voteVerse, voter1, startTime, electionId } = await loadFixture(deployWithElectionFixture);
    await time.increaseTo(Number(startTime) + 1);
    await voteVerse.connect(voter1).castVote(electionId, 1n);
    const uri = await voteVerse.tokenURI(1n);
    // Must start with the data URI prefix
    expect(uri).to.match(/^data:application\/json;base64,/);
  });
  it("tokenURI decodes to valid JSON with required fields", async function () {
    const { voteVerse, voter1, startTime, electionId } = await loadFixture(deployWithElectionFixture);
    await time.increaseTo(Number(startTime) + 1);
    await voteVerse.connect(voter1).castVote(electionId, 1n);
    const uri = await voteVerse.tokenURI(1n);
    // Strip prefix and base64-decode
    const base64Part = uri.replace("data:application/json;base64,", "");
    const jsonStr = Buffer.from(base64Part, "base64").toString("utf-8");
    const metadata = JSON.parse(jsonStr);
    // Check required ERC-721 metadata fields
    expect(metadata).to.have.property("name");
    expect(metadata).to.have.property("description");
    expect(metadata).to.have.property("image");
    expect(metadata).to.have.property("attributes");
    expect(metadata.attributes).to.be.an("array").with.length.greaterThan(0);
  });
  it("Metadata name contains the token ID", async function () {
    const { voteVerse, voter1, startTime, electionId } = await loadFixture(deployWithElectionFixture);
    await time.increaseTo(Number(startTime) + 1);
    await voteVerse.connect(voter1).castVote(electionId, 1n);
    const uri = await voteVerse.tokenURI(1n);
    const json = JSON.parse(Buffer.from(uri.split(",")[1], "base64").toString());
    expect(json.name).to.include("#1");
  });
  it("Image is a base64-encoded SVG data URI", async function () {
    const { voteVerse, voter1, startTime, electionId } = await loadFixture(deployWithElectionFixture);
    await time.increaseTo(Number(startTime) + 1);
    await voteVerse.connect(voter1).castVote(electionId, 1n);
    const uri = await voteVerse.tokenURI(1n);
    const json = JSON.parse(Buffer.from(uri.split(",")[1], "base64").toString());
    // image must be an SVG data URI
    expect(json.image).to.match(/^data:image\/svg\+xml;base64,/);
    // Decode the SVG and confirm it contains an <svg> tag
    const svgStr = Buffer.from(json.image.split(",")[1], "base64").toString();
    expect(svgStr).to.include("<svg");
    expect(svgStr).to.include("</svg>");
  });
  it("Metadata attributes include election title and candidate name", async function () {
    const { voteVerse, voter1, startTime, electionId } = await loadFixture(deployWithElectionFixture);
    await time.increaseTo(Number(startTime) + 1);
    await voteVerse.connect(voter1).castVote(electionId, 1n);
    const uri = await voteVerse.tokenURI(1n);
    const json = JSON.parse(Buffer.from(uri.split(",")[1], "base64").toString());
    const attrs = json.attributes as Array<{trait_type: string; value: string}>;
    const elecAttr = attrs.find(a => a.trait_type === "Election");
    const candAttr = attrs.find(a => a.trait_type === "Voted For");
    expect(elecAttr).to.not.be.undefined;
    expect(elecAttr!.value).to.equal("Test Election");
    expect(candAttr).to.not.be.undefined;
    expect(candAttr!.value).to.equal("Alice");
  });
  it("tokenURI reverts for non-existent token", async function () {
    const { voteVerse } = await loadFixture(deployVoteVerseFixture);
    await expect(voteVerse.tokenURI(999n))
      .to.be.revertedWith("ERC721: invalid token ID");
  });
});
// ================================================================
// SECTION 12: NFT VOTER BADGE – BADGE INFO HELPERS
// ================================================================
describe("NFT Voter Badge – Badge Info Helpers", function () {
  it("getBadgeInfo returns correct election/candidate data", async function () {
    const { voteVerse, voter1, startTime, electionId } = await loadFixture(deployWithElectionFixture);
    await time.increaseTo(Number(startTime) + 1);
    await voteVerse.connect(voter1).castVote(electionId, 2n); // Bob
    const info = await voteVerse.getBadgeInfo(1n);
    expect(info.electionId).to.equal(electionId);
    expect(info.candidateId).to.equal(2n);
    expect(info.electionTitle).to.equal("Test Election");
    expect(info.candidateName).to.equal("Bob");
    expect(info.mintedAt).to.be.greaterThan(0n);
  });
  it("getBadgesOfVoter returns correct token IDs", async function () {
    const { voteVerse, voter1, voter2, startTime, electionId } = await loadFixture(deployWithElectionFixture);
    await time.increaseTo(Number(startTime) + 1);
    await voteVerse.connect(voter1).castVote(electionId, 1n); // token 1
    await voteVerse.connect(voter2).castVote(electionId, 2n); // token 2
    const v1Badges = await voteVerse.getBadgesOfVoter(voter1.address);
    const v2Badges = await voteVerse.getBadgesOfVoter(voter2.address);
    expect(v1Badges.length).to.equal(1);
    expect(v1Badges[0]).to.equal(1n);
    expect(v2Badges.length).to.equal(1);
    expect(v2Badges[0]).to.equal(2n);
  });
  it("Voter with no badges returns empty array", async function () {
    const { voteVerse, voter1 } = await loadFixture(deployVoteVerseFixture);
    const badges = await voteVerse.getBadgesOfVoter(voter1.address);
    expect(badges.length).to.equal(0);
  });
  it("Multiple badges in multiple elections tracked separately", async function () {
    const { voteVerse, voter1, owner, startTime, endTime } = await loadFixture(deployVoteVerseFixture);
    // Create two elections
    await voteVerse.createElection("Election A", "desc", startTime, endTime, false);
    await voteVerse.createElection("Election B", "desc", startTime, endTime, false);
    await voteVerse.addCandidate(1n, "Alice", "", "");
    await voteVerse.addCandidate(2n, "Bob", "", "");
    await time.increaseTo(Number(startTime) + 1);
    // voter1 votes in both elections → gets 2 NFTs
    await voteVerse.connect(voter1).castVote(1n, 1n); // token 1
    await voteVerse.connect(voter1).castVote(2n, 1n); // token 2
    expect(await voteVerse.balanceOf(voter1.address)).to.equal(2n);
    const badges = await voteVerse.getBadgesOfVoter(voter1.address);
    expect(badges.length).to.equal(2);
    // Check badge 1 maps to election 1, badge 2 to election 2
    const b1 = await voteVerse.getBadgeInfo(1n);
    const b2 = await voteVerse.getBadgeInfo(2n);
    expect(b1.electionTitle).to.equal("Election A");
    expect(b2.electionTitle).to.equal("Election B");
  });
});
// ================================================================
// SECTION 13: NFT VOTER BADGE – ERC-721 STANDARD COMPLIANCE
// ================================================================
describe("NFT Voter Badge – ERC-721 Compliance", function () {
  it("ownerOf returns correct owner", async function () {
    const { voteVerse, voter1, startTime, electionId } = await loadFixture(deployWithElectionFixture);
    await time.increaseTo(Number(startTime) + 1);
    await voteVerse.connect(voter1).castVote(electionId, 1n);
    expect(await voteVerse.ownerOf(1n)).to.equal(voter1.address);
  });
  it("ownerOf reverts for non-existent token", async function () {
    const { voteVerse } = await loadFixture(deployVoteVerseFixture);
    await expect(voteVerse.ownerOf(999n))
      .to.be.revertedWith("ERC721: invalid token ID");
  });
  it("balanceOf returns 0 before voting", async function () {
    const { voteVerse, voter1 } = await loadFixture(deployVoteVerseFixture);
    expect(await voteVerse.balanceOf(voter1.address)).to.equal(0n);
  });
  it("NFT is transferable – owner can transfer to another address", async function () {
    const { voteVerse, voter1, voter2, startTime, electionId } = await loadFixture(deployWithElectionFixture);
    await time.increaseTo(Number(startTime) + 1);
    await voteVerse.connect(voter1).castVote(electionId, 1n);
    // voter1 transfers token 1 to voter2
    await voteVerse.connect(voter1).transferFrom(voter1.address, voter2.address, 1n);
    expect(await voteVerse.ownerOf(1n)).to.equal(voter2.address);
    expect(await voteVerse.balanceOf(voter1.address)).to.equal(0n);
    expect(await voteVerse.balanceOf(voter2.address)).to.equal(1n);
  });
  it("approve and transferFrom work correctly", async function () {
    const { voteVerse, voter1, voter2, voter3, startTime, electionId } = await loadFixture(deployWithElectionFixture);
    await time.increaseTo(Number(startTime) + 1);
    await voteVerse.connect(voter1).castVote(electionId, 1n);
    // voter1 approves voter2 to spend token 1
    await voteVerse.connect(voter1).approve(voter2.address, 1n);
    expect(await voteVerse.getApproved(1n)).to.equal(voter2.address);
    // voter2 transfers token 1 to voter3 (on behalf of voter1)
    await voteVerse.connect(voter2).transferFrom(voter1.address, voter3.address, 1n);
    expect(await voteVerse.ownerOf(1n)).to.equal(voter3.address);
  });
  it("setApprovalForAll and isApprovedForAll work", async function () {
    const { voteVerse, voter1, voter2 } = await loadFixture(deployVoteVerseFixture);
    await voteVerse.connect(voter1).setApprovalForAll(voter2.address, true);
    expect(await voteVerse.isApprovedForAll(voter1.address, voter2.address)).to.be.true;
    await voteVerse.connect(voter1).setApprovalForAll(voter2.address, false);
    expect(await voteVerse.isApprovedForAll(voter1.address, voter2.address)).to.be.false;
  });
  it("Transfer emits ERC-721 Transfer event", async function () {
    const { voteVerse, voter1, voter2, startTime, electionId } = await loadFixture(deployWithElectionFixture);
    await time.increaseTo(Number(startTime) + 1);
    await voteVerse.connect(voter1).castVote(electionId, 1n);
    await expect(voteVerse.connect(voter1).transferFrom(voter1.address, voter2.address, 1n))
      .to.emit(voteVerse, "Transfer")
      .withArgs(voter1.address, voter2.address, 1n);
  });
});
// ================================================================
// SECTION 14: EDGE CASES
// ================================================================
describe("Edge Cases", function () {
  it("Rejects getElection for invalid ID", async function () {
    const { voteVerse } = await loadFixture(deployVoteVerseFixture);
    await expect(voteVerse.getElection(999n))
      .to.be.revertedWith("VoteVerse: Invalid election ID");
  });
  it("Rejects getCandidate for invalid candidate ID", async function () {
    const { voteVerse, electionId } = await loadFixture(deployWithElectionFixture);
    await expect(voteVerse.getCandidate(electionId, 99n))
      .to.be.revertedWith("VoteVerse: Invalid candidate ID");
  });
  it("getAllElections returns all created elections", async function () {
    const { voteVerse, startTime, endTime } = await loadFixture(deployVoteVerseFixture);
    await voteVerse.createElection("E1", "d", startTime, endTime, false);
    await voteVerse.createElection("E2", "d", startTime, endTime, false);
    const all = await voteVerse.getAllElections();
    expect(all.length).to.equal(2);
    expect(all[0].title).to.equal("E1");
    expect(all[1].title).to.equal("E2");
  });
  it("Batch register rejects empty array", async function () {
    const { voteVerse, startTime, endTime } = await loadFixture(deployVoteVerseFixture);
    await voteVerse.createElection("Whitelist", "d", startTime, endTime, true);
    await expect(voteVerse.batchRegisterVoters(1n, []))
      .to.be.revertedWith("VoteVerse: Empty voter list");
  });
});