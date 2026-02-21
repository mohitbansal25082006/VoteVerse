import { HardhatUserConfig } from "hardhat/config";
import "@nomicfoundation/hardhat-toolbox";
import "@nomicfoundation/hardhat-ethers";
import "hardhat-gas-reporter";
import "solidity-coverage";
import * as dotenv from "dotenv";

dotenv.config();

// ================================================================
// SAFE private key loader
// Only include the accounts array if PRIVATE_KEY is a valid 64-char
// hex string (32 bytes). Otherwise fall back to an empty array so
// Hardhat doesn't crash when you haven't filled in .env yet.
// ================================================================
const PRIVATE_KEY = process.env.PRIVATE_KEY ?? "";
const isValidKey = /^[0-9a-fA-F]{64}$/.test(PRIVATE_KEY); // exactly 64 hex chars = 32 bytes

const config: HardhatUserConfig = {
  // ============================================================
  // Solidity compiler
  // ============================================================
  solidity: {
    version: "0.8.28",
    settings: {
      optimizer: {
        enabled: true,
        runs: 200,
      },
      viaIR: true,
    },
  },

  // ============================================================
  // Networks
  // ============================================================
  networks: {
    // Local Hardhat Network – always works, no key needed
    hardhat: {
      chainId: 31337,
    },

    // Sepolia Testnet – only activated when you have a real key in .env
    sepolia: {
      url: process.env.SEPOLIA_RPC_URL || "",
      // Only pass accounts when the key is valid; otherwise leave empty
      accounts: isValidKey ? [`0x${PRIVATE_KEY}`] : [],
      chainId: 11155111,
    },
  },

  // ============================================================
  // Paths
  // ============================================================
  paths: {
    sources:   "./contracts",
    tests:     "./test",
    cache:     "./cache",
    artifacts: "./artifacts",
  },

  // ============================================================
  // TypeChain – generates TypeScript types for your contracts
  // ============================================================
  typechain: {
    outDir: "typechain-types",
    target: "ethers-v6",
  },

  // ============================================================
  // Gas reporter
  // ============================================================
  gasReporter: {
    enabled: process.env.REPORT_GAS === "true",
    currency: "USD",
  },

  // ============================================================
  // Etherscan verification (Part 3)
  // ============================================================
  etherscan: {
    apiKey: process.env.ETHERSCAN_API_KEY || "",
  },
};

export default config;