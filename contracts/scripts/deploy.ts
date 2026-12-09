import { ethers } from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main() {
  const entryFeeEth = process.env.ENTRY_FEE_ETH || "0.0001";
  const roundDuration = Number(process.env.ROUND_DURATION_SECONDS || "600"); // 10 min default for testnet

  const entryFee = ethers.parseEther(entryFeeEth);
  const [deployer] = await ethers.getSigners();
  const network = await ethers.provider.getNetwork();

  console.log("Deploying RandomfiGame...");
  console.log("  Network:", network.name, `(chainId: ${network.chainId})`);
  console.log("  Deployer:", deployer.address);
  console.log("  Entry Fee:", entryFeeEth, "ETH");
  console.log("  Round Duration:", roundDuration, "seconds");

  const Factory = await ethers.getContractFactory("RandomfiGame");
  const game = await Factory.deploy(entryFee, roundDuration);
  await game.waitForDeployment();

  const address = await game.getAddress();
  console.log("\nRandomfiGame deployed to:", address);

  // Save deployment info for frontend consumption
  const deploymentInfo = {
    network: network.name,
    chainId: Number(network.chainId),
    contractAddress: address,
    entryFeeEth,
    roundDuration,
    deployedAt: new Date().toISOString(),
  };

  const outPath = path.join(__dirname, "..", "deployments.json");
  fs.writeFileSync(outPath, JSON.stringify(deploymentInfo, null, 2));
  console.log("Saved deployment metadata to:", outPath);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
