import { ethers } from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main() {
  const faucetAmountRfi = process.env.FAUCET_AMOUNT_RFI || "100";
  const faucetCooldown = Number(process.env.FAUCET_COOLDOWN_SECONDS || "86400");
  const entryFeeRfi = process.env.ENTRY_FEE_RFI || "10";
  const roundDuration = Number(process.env.ROUND_DURATION_SECONDS || "600");

  const faucetAmount = ethers.parseUnits(faucetAmountRfi, 18);
  const entryFee = ethers.parseUnits(entryFeeRfi, 18);

  const [deployer] = await ethers.getSigners();
  const claimSigner = process.env.CLAIM_SIGNER_ADDRESS || deployer.address;
  const network = await ethers.provider.getNetwork();

  console.log("Deploying RandomfiToken (RFI + EIP-712) + RandomfiGame...");
  console.log("  Network:", network.name, `(chainId: ${network.chainId})`);
  console.log("  Deployer:", deployer.address);
  console.log("  Claim Signer:", claimSigner);
  console.log("  Daily Faucet:", faucetAmountRfi, "RFI /", faucetCooldown, "sec");
  console.log("  Entry Fee:", entryFeeRfi, "RFI");
  console.log("  Round Duration:", roundDuration, "seconds");

  const TokenFactory = await ethers.getContractFactory("RandomfiToken");
  const token = await TokenFactory.deploy(faucetAmount, faucetCooldown, claimSigner);
  await token.waitForDeployment();
  const tokenAddress = await token.getAddress();
  console.log("\nRandomfiToken (RFI) deployed to:", tokenAddress);

  const GameFactory = await ethers.getContractFactory("RandomfiGame");
  const game = await GameFactory.deploy(tokenAddress, entryFee, roundDuration);
  await game.waitForDeployment();
  const gameAddress = await game.getAddress();
  console.log("RandomfiGame deployed to:       ", gameAddress);

  const deploymentInfo = {
    network: network.name,
    chainId: Number(network.chainId),
    tokenAddress,
    contractAddress: gameAddress,
    claimSigner,
    faucetAmountRfi,
    faucetCooldown,
    entryFeeRfi,
    roundDuration,
    deployedAt: new Date().toISOString(),
  };

  const outPath = path.join(__dirname, "..", "deployments.json");
  fs.writeFileSync(outPath, JSON.stringify(deploymentInfo, null, 2));
  console.log("\nSaved deployment metadata to:", outPath);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
