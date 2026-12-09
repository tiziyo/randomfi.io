import { expect } from "chai";
import { ethers } from "hardhat";
import { time } from "@nomicfoundation/hardhat-toolbox/network-helpers";
import { RandomfiGame, RandomfiToken } from "../typechain-types";

describe("RandomfiToken & RandomfiGame (ERC-20 RFI)", function () {
  const FAUCET_AMOUNT = ethers.parseUnits("100", 18);
  const FAUCET_COOLDOWN = 86400; // 24 hours
  const ENTRY_FEE = ethers.parseUnits("10", 18);
  const ROUND_DURATION = 600; // 10 minutes

  async function deployFixture() {
    const [owner, alice, bob, carol, resolver] = await ethers.getSigners();

    const TokenFactory = await ethers.getContractFactory("RandomfiToken");
    const token = (await TokenFactory.deploy(
      FAUCET_AMOUNT,
      FAUCET_COOLDOWN
    )) as unknown as RandomfiToken;
    await token.waitForDeployment();

    const GameFactory = await ethers.getContractFactory("RandomfiGame");
    const game = (await GameFactory.deploy(
      await token.getAddress(),
      ENTRY_FEE,
      ROUND_DURATION
    )) as unknown as RandomfiGame;
    await game.waitForDeployment();

    // Give test players free faucet RFI and approve game contract
    const gameAddr = await game.getAddress();
    for (const player of [alice, bob, carol]) {
      await token.connect(player).claimDailyFaucet();
      await token.connect(player).approve(gameAddr, ethers.MaxUint256);
    }

    return { token, game, owner, alice, bob, carol, resolver };
  }

  it("mints 100 RFI from daily faucet, enforces cooldown, and supports standard ERC-20 transfer", async function () {
    const { token, alice, bob, resolver } = await deployFixture();

    expect(await token.symbol()).to.equal("RFI");
    expect(await token.balanceOf(alice.address)).to.equal(FAUCET_AMOUNT);
    expect(await token.canClaimFaucet(alice.address)).to.equal(false);

    // Cooldown active -> reverts
    await expect(token.connect(alice).claimDailyFaucet()).to.be.revertedWithCustomError(
      token,
      "FaucetCooldownActive"
    );

    // Standard ERC-20 transfer works freely (Option B)
    const transferAmt = ethers.parseUnits("25", 18);
    await token.connect(alice).transfer(resolver.address, transferAmt);
    expect(await token.balanceOf(resolver.address)).to.equal(transferAmt);
    expect(await token.balanceOf(alice.address)).to.equal(FAUCET_AMOUNT - transferAmt);

    // After 24h cooldown, bob can claim again
    await time.increase(FAUCET_COOLDOWN + 1);
    expect(await token.canClaimFaucet(bob.address)).to.equal(true);
    await token.connect(bob).claimDailyFaucet();
    expect(await token.balanceOf(bob.address)).to.equal(FAUCET_AMOUNT * 2n);
  });

  it("initializes Round #1 with RFI token and expected config", async function () {
    const { token, game } = await deployFixture();
    expect(await game.rfiToken()).to.equal(await token.getAddress());
    expect(await game.currentRoundId()).to.equal(1n);
    expect(await game.entryFee()).to.equal(ENTRY_FEE);
    expect(await game.roundDuration()).to.equal(BigInt(ROUND_DURATION));
  });

  it("calculates circular distance accurately across 0/99 boundary", async function () {
    const { game } = await deployFixture();
    expect(await game.getCircularDistance(0, 99)).to.equal(1);
    expect(await game.getCircularDistance(98, 2)).to.equal(4);
    expect(await game.getCircularDistance(10, 60)).to.equal(50);
    expect(await game.getCircularDistance(50, 50)).to.equal(0);
  });

  it("transfers RFI on enterRound, blocks duplicate entry and invalid guess", async function () {
    const { token, game, alice, bob } = await deployFixture();
    const balBefore = await token.balanceOf(alice.address);

    await expect(game.connect(alice).enterRound(42, 1))
      .to.emit(game, "Entered")
      .withArgs(1n, alice.address, 42, 1, ENTRY_FEE, 1n);

    expect(await token.balanceOf(alice.address)).to.equal(balBefore - ENTRY_FEE);
    expect(await token.balanceOf(await game.getAddress())).to.equal(ENTRY_FEE);

    await expect(game.connect(alice).enterRound(55, 0)).to.be.revertedWithCustomError(
      game,
      "AlreadyEntered"
    );

    await expect(game.connect(bob).enterRound(100, 0)).to.be.revertedWithCustomError(
      game,
      "InvalidGuess"
    );

    await game.connect(bob).enterRound(95, 2);
    const buckets = await game.getRoundBuckets(1);
    expect(buckets[4]).to.equal(1n);
    expect(buckets[9]).to.equal(1n);
    expect((await game.rounds(1)).totalPool).to.equal(ENTRY_FEE * 2n);
  });

  it("enforces round end time before resolution and allows permissionless resolve", async function () {
    const { game, alice, resolver } = await deployFixture();
    await game.connect(alice).enterRound(50, 0);

    await expect(game.connect(resolver).resolveRound(1)).to.be.revertedWithCustomError(
      game,
      "RoundNotEnded"
    );

    await time.increase(ROUND_DURATION + 1);
    await expect(game.connect(resolver).resolveRound(1)).to.emit(game, "RoundResolved");

    const round1 = await game.rounds(1);
    expect(round1.resolved).to.equal(true);
    expect(round1.resolver).to.equal(resolver.address);
    expect(await game.currentRoundId()).to.equal(2n);
  });

  it("auto-resolves expired round when a player enters the next round and increments streak", async function () {
    const { game, alice } = await deployFixture();
    await game.connect(alice).enterRound(25, 0);
    expect(await game.currentStreak(alice.address)).to.equal(1n);

    await time.increase(ROUND_DURATION + 5);
    await game.connect(alice).enterRound(75, 1);

    expect(await game.currentRoundId()).to.equal(2n);
    expect((await game.rounds(1)).resolved).to.equal(true);
    expect(await game.currentStreak(alice.address)).to.equal(2n);
    expect(await game.bestStreak(alice.address)).to.equal(2n);
  });

  it("distributes RFI rewards accurately to winners and prevents double-claim", async function () {
    const { token, game, alice, bob, carol } = await deployFixture();

    // Cover entire 0-99 space using Safe (±20) at 10, 50, 90 so at least one player always wins
    await game.connect(alice).enterRound(10, 0);
    await game.connect(bob).enterRound(50, 0);
    await game.connect(carol).enterRound(90, 0);

    await time.increase(ROUND_DURATION + 1);
    await game.resolveRound(1);

    const players = [alice, bob, carol];
    let claimedCount = 0;
    for (const p of players) {
      const won = await game.isWinner(1, p.address);
      const preview = await game.previewReward(1, p.address);
      if (won) {
        expect(preview).to.be.gt(0n);
        const balBefore = await token.balanceOf(p.address);
        await game.connect(p).claimReward(1);
        const balAfter = await token.balanceOf(p.address);
        expect(balAfter - balBefore).to.equal(preview);

        await expect(game.connect(p).claimReward(1)).to.be.revertedWithCustomError(
          game,
          "AlreadyClaimed"
        );
        claimedCount++;
      } else {
        expect(preview).to.equal(0n);
        await expect(game.connect(p).claimReward(1)).to.be.revertedWithCustomError(
          game,
          "NotAWinner"
        );
      }
    }
    expect(claimedCount).to.be.gte(1);
  });

  it("rolls over RFI prize pool to next round when nobody wins", async function () {
    const { game, alice } = await deployFixture();
    let sawRollover = false;

    for (let i = 0; i < 10; i++) {
      const roundId = await game.currentRoundId();
      await game.connect(alice).enterRound(0, 2); // Wild ±2
      await time.increase(ROUND_DURATION + 1);
      await game.resolveRound(roundId);

      const resolved = await game.rounds(roundId);
      if (resolved.rolledOver) {
        const nextRound = await game.rounds(roundId + 1n);
        expect(nextRound.rolledInAmount).to.equal(resolved.totalPool);
        expect(nextRound.totalPool).to.equal(resolved.totalPool);
        sawRollover = true;
        break;
      }
    }

    expect(sawRollover).to.equal(true);
  });
});
