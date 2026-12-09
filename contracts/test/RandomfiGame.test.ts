import { expect } from "chai";
import { ethers } from "hardhat";
import { time } from "@nomicfoundation/hardhat-toolbox/network-helpers";
import { RandomfiGame } from "../typechain-types";

describe("RandomfiGame", function () {
  const ENTRY_FEE = ethers.parseEther("0.0001");
  const ROUND_DURATION = 600; // 10 minutes

  async function deployFixture() {
    const [owner, alice, bob, carol, resolver] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("RandomfiGame");
    const game = (await Factory.deploy(ENTRY_FEE, ROUND_DURATION)) as unknown as RandomfiGame;
    await game.waitForDeployment();
    return { game, owner, alice, bob, carol, resolver };
  }

  it("initializes Round #1 with expected config", async function () {
    const { game } = await deployFixture();
    expect(await game.currentRoundId()).to.equal(1n);
    expect(await game.entryFee()).to.equal(ENTRY_FEE);
    expect(await game.roundDuration()).to.equal(BigInt(ROUND_DURATION));

    const round = await game.rounds(1);
    expect(round.totalPool).to.equal(0n);
    expect(round.resolved).to.equal(false);
  });

  it("calculates circular distance accurately across 0/99 boundary", async function () {
    const { game } = await deployFixture();
    expect(await game.getCircularDistance(0, 99)).to.equal(1);
    expect(await game.getCircularDistance(98, 2)).to.equal(4);
    expect(await game.getCircularDistance(10, 60)).to.equal(50);
    expect(await game.getCircularDistance(50, 50)).to.equal(0);
  });

  it("allows players to enter once per round, updates buckets and streaks", async function () {
    const { game, alice, bob } = await deployFixture();

    await expect(game.connect(alice).enterRound(42, 1, { value: ENTRY_FEE }))
      .to.emit(game, "Entered")
      .withArgs(1n, alice.address, 42, 1, ENTRY_FEE, 1n);

    await expect(game.connect(alice).enterRound(55, 0, { value: ENTRY_FEE }))
      .to.be.revertedWithCustomError(game, "AlreadyEntered");

    await expect(game.connect(bob).enterRound(100, 0, { value: ENTRY_FEE }))
      .to.be.revertedWithCustomError(game, "InvalidGuess");

    await expect(game.connect(bob).enterRound(15, 2, { value: ethers.parseEther("0.0002") }))
      .to.be.revertedWithCustomError(game, "InvalidEntryFee");

    await game.connect(bob).enterRound(95, 2, { value: ENTRY_FEE });

    const buckets = await game.getRoundBuckets(1);
    expect(buckets[4]).to.equal(1n); // 42 -> bucket 4
    expect(buckets[9]).to.equal(1n); // 95 -> bucket 9

    const round = await game.rounds(1);
    expect(round.totalParticipants).to.equal(2n);
    expect(round.totalPool).to.equal(ENTRY_FEE * 2n);
  });

  it("enforces round end time before resolution and allows permissionless resolve", async function () {
    const { game, alice, resolver } = await deployFixture();
    await game.connect(alice).enterRound(50, 0, { value: ENTRY_FEE });

    await expect(game.connect(resolver).resolveRound(1))
      .to.be.revertedWithCustomError(game, "RoundNotEnded");

    await time.increase(ROUND_DURATION + 1);

    await expect(game.connect(resolver).resolveRound(1))
      .to.emit(game, "RoundResolved");

    const round1 = await game.rounds(1);
    expect(round1.resolved).to.equal(true);
    expect(round1.resolver).to.equal(resolver.address);
    expect(await game.currentRoundId()).to.equal(2n);
  });

  it("auto-resolves expired round when a player enters the next round and increments streak", async function () {
    const { game, alice } = await deployFixture();
    await game.connect(alice).enterRound(25, 0, { value: ENTRY_FEE });
    expect(await game.currentStreak(alice.address)).to.equal(1n);

    await time.increase(ROUND_DURATION + 5);

    // Entering after expiry auto-resolves Round 1 and enters Round 2
    await game.connect(alice).enterRound(75, 1, { value: ENTRY_FEE });
    expect(await game.currentRoundId()).to.equal(2n);
    expect((await game.rounds(1)).resolved).to.equal(true);
    expect(await game.currentStreak(alice.address)).to.equal(2n);
    expect(await game.bestStreak(alice.address)).to.equal(2n);
  });

  it("distributes rewards accurately to winners and prevents double-claim", async function () {
    const { game, alice, bob, carol } = await deployFixture();

    // Cover entire 0-99 space using Safe (±20) at 10, 50, 90 so at least one player always wins
    await game.connect(alice).enterRound(10, 0, { value: ENTRY_FEE });
    await game.connect(bob).enterRound(50, 0, { value: ENTRY_FEE });
    await game.connect(carol).enterRound(90, 0, { value: ENTRY_FEE });

    await time.increase(ROUND_DURATION + 1);
    await game.resolveRound(1);

    const round1 = await game.rounds(1);
    expect(round1.totalWinningWeight).to.be.gt(0n);

    const players = [alice, bob, carol];
    let claimedCount = 0;
    for (const p of players) {
      const won = await game.isWinner(1, p.address);
      const preview = await game.previewReward(1, p.address);
      if (won) {
        expect(preview).to.be.gt(0n);
        const balBefore = await ethers.provider.getBalance(p.address);
        const tx = await game.connect(p).claimReward(1);
        const receipt = await tx.wait();
        const gasCost = receipt!.gasUsed * receipt!.gasPrice;
        const balAfter = await ethers.provider.getBalance(p.address);
        expect(balAfter - balBefore + gasCost).to.equal(preview);

        // Double claim blocked
        await expect(game.connect(p).claimReward(1))
          .to.be.revertedWithCustomError(game, "AlreadyClaimed");
        claimedCount++;
      } else {
        expect(preview).to.equal(0n);
        await expect(game.connect(p).claimReward(1))
          .to.be.revertedWithCustomError(game, "NotAWinner");
      }
    }
    expect(claimedCount).to.be.gte(1);
  });

  it("rolls over prize pool to next round when nobody wins", async function () {
    // Use a loop over rounds with a single Wild bet (5% win chance) until rollover occurs
    const { game, alice } = await deployFixture();
    let sawRollover = false;

    for (let i = 0; i < 10; i++) {
      const roundId = await game.currentRoundId();
      await game.connect(alice).enterRound(0, 2, { value: ENTRY_FEE }); // Wild ±2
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
