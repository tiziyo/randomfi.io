import { expect } from "chai";
import { ethers } from "hardhat";
import { time } from "@nomicfoundation/hardhat-toolbox/network-helpers";
import { RandomfiGame, RandomfiToken } from "../typechain-types";

describe("RandomfiToken (EIP-712 Hybrid) & RandomfiGame (ERC-20 RFI)", function () {
  const FAUCET_AMOUNT = ethers.parseUnits("100", 18);
  const FAUCET_COOLDOWN = 86400; // 24 hours
  const ENTRY_FEE = ethers.parseUnits("10", 18);
  const ROUND_DURATION = 600; // 10 minutes

  async function deployFixture() {
    const [owner, claimSigner, alice, bob, carol, resolver] = await ethers.getSigners();

    const TokenFactory = await ethers.getContractFactory("RandomfiToken");
    const token = (await TokenFactory.deploy(
      FAUCET_AMOUNT,
      FAUCET_COOLDOWN,
      claimSigner.address
    )) as unknown as RandomfiToken;
    await token.waitForDeployment();

    const GameFactory = await ethers.getContractFactory("RandomfiGame");
    const game = (await GameFactory.deploy(
      await token.getAddress(),
      ENTRY_FEE,
      ROUND_DURATION
    )) as unknown as RandomfiGame;
    await game.waitForDeployment();

    const gameAddr = await game.getAddress();
    for (const player of [alice, bob, carol]) {
      await token.connect(player).claimDailyFaucet();
      await token.connect(player).approve(gameAddr, ethers.MaxUint256);
    }

    return { token, game, owner, claimSigner, alice, bob, carol, resolver };
  }

  async function signClaimVoucher(
    token: RandomfiToken,
    signer: Awaited<ReturnType<typeof ethers.getSigners>>[number],
    recipient: string,
    amount: bigint,
    nonce: bigint,
    deadline: number
  ) {
    const network = await ethers.provider.getNetwork();
    const domain = {
      name: "RandomfiToken",
      version: "1",
      chainId: network.chainId,
      verifyingContract: await token.getAddress(),
    };
    const types = {
      Claim: [
        { name: "recipient", type: "address" },
        { name: "amount", type: "uint256" },
        { name: "nonce", type: "uint256" },
        { name: "deadline", type: "uint256" },
      ],
    };
    return signer.signTypedData(domain, types, {
      recipient,
      amount,
      nonce,
      deadline,
    });
  }

  it("allows gas-paid EIP-712 signature claim from DB to wallet and blocks replay/expiry/forgery", async function () {
    const { token, claimSigner, alice, bob } = await deployFixture();
    const amount = ethers.parseUnits("250", 18);
    const nonce = 1001n;
    const deadline = (await time.latest()) + 900;

    const sig = await signClaimVoucher(token, claimSigner, alice.address, amount, nonce, deadline);

    // Wrong caller (bob trying to steal alice's voucher) -> InvalidSignature
    await expect(
      token.connect(bob).claimWithSignature(amount, nonce, deadline, sig)
    ).to.be.revertedWithCustomError(token, "InvalidSignature");

    // Valid claim by alice
    const balBefore = await token.balanceOf(alice.address);
    await expect(token.connect(alice).claimWithSignature(amount, nonce, deadline, sig))
      .to.emit(token, "TokensClaimed")
      .withArgs(alice.address, amount, nonce);

    expect(await token.balanceOf(alice.address)).to.equal(balBefore + amount);
    expect(await token.usedNonces(nonce)).to.equal(true);

    // Replay attack -> NonceAlreadyUsed
    await expect(
      token.connect(alice).claimWithSignature(amount, nonce, deadline, sig)
    ).to.be.revertedWithCustomError(token, "NonceAlreadyUsed");

    // Expired voucher -> VoucherExpired
    const expiredDeadline = (await time.latest()) - 10;
    const expiredSig = await signClaimVoucher(
      token,
      claimSigner,
      alice.address,
      amount,
      1002n,
      expiredDeadline
    );
    await expect(
      token.connect(alice).claimWithSignature(amount, 1002n, expiredDeadline, expiredSig)
    ).to.be.revertedWithCustomError(token, "VoucherExpired");
  });

  it("mints 100 RFI from daily faucet, enforces cooldown, and supports standard ERC-20 transfer", async function () {
    const { token, alice, bob, resolver } = await deployFixture();

    expect(await token.symbol()).to.equal("RFI");
    expect(await token.balanceOf(alice.address)).to.equal(FAUCET_AMOUNT);
    expect(await token.canClaimFaucet(alice.address)).to.equal(false);

    await expect(token.connect(alice).claimDailyFaucet()).to.be.revertedWithCustomError(
      token,
      "FaucetCooldownActive"
    );

    const transferAmt = ethers.parseUnits("25", 18);
    await token.connect(alice).transfer(resolver.address, transferAmt);
    expect(await token.balanceOf(resolver.address)).to.equal(transferAmt);

    await time.increase(FAUCET_COOLDOWN + 1);
    await token.connect(bob).claimDailyFaucet();
    expect(await token.balanceOf(bob.address)).to.equal(FAUCET_AMOUNT * 2n);
  });

  it("initializes Round #1 with RFI token and expected config", async function () {
    const { token, game } = await deployFixture();
    expect(await game.rfiToken()).to.equal(await token.getAddress());
    expect(await game.currentRoundId()).to.equal(1n);
    expect(await game.entryFee()).to.equal(ENTRY_FEE);
  });

  it("calculates circular distance accurately across 0/99 boundary", async function () {
    const { game } = await deployFixture();
    expect(await game.getCircularDistance(0, 99)).to.equal(1);
    expect(await game.getCircularDistance(98, 2)).to.equal(4);
    expect(await game.getCircularDistance(10, 60)).to.equal(50);
  });

  it("transfers RFI on enterRound, blocks duplicate entry and invalid guess", async function () {
    const { token, game, alice, bob } = await deployFixture();
    const balBefore = await token.balanceOf(alice.address);

    await expect(game.connect(alice).enterRound(42, 1))
      .to.emit(game, "Entered")
      .withArgs(1n, alice.address, 42, 1, ENTRY_FEE, 1n);

    expect(await token.balanceOf(alice.address)).to.equal(balBefore - ENTRY_FEE);

    await expect(game.connect(alice).enterRound(55, 0)).to.be.revertedWithCustomError(
      game,
      "AlreadyEntered"
    );
    await expect(game.connect(bob).enterRound(100, 0)).to.be.revertedWithCustomError(
      game,
      "InvalidGuess"
    );
  });

  it("distributes RFI rewards accurately to winners and prevents double-claim", async function () {
    const { token, game, alice, bob, carol } = await deployFixture();

    await game.connect(alice).enterRound(10, 0);
    await game.connect(bob).enterRound(50, 0);
    await game.connect(carol).enterRound(90, 0);

    await time.increase(ROUND_DURATION + 1);
    await game.resolveRound(1);

    let claimedCount = 0;
    for (const p of [alice, bob, carol]) {
      const won = await game.isWinner(1, p.address);
      const preview = await game.previewReward(1, p.address);
      if (won) {
        const balBefore = await token.balanceOf(p.address);
        await game.connect(p).claimReward(1);
        expect((await token.balanceOf(p.address)) - balBefore).to.equal(preview);
        await expect(game.connect(p).claimReward(1)).to.be.revertedWithCustomError(
          game,
          "AlreadyClaimed"
        );
        claimedCount++;
      }
    }
    expect(claimedCount).to.be.gte(1);
  });

  it("rolls over RFI prize pool to next round when nobody wins", async function () {
    const { game, alice } = await deployFixture();
    let sawRollover = false;

    for (let i = 0; i < 10; i++) {
      const roundId = await game.currentRoundId();
      await game.connect(alice).enterRound(0, 2);
      await time.increase(ROUND_DURATION + 1);
      await game.resolveRound(roundId);

      const resolved = await game.rounds(roundId);
      if (resolved.rolledOver) {
        const nextRound = await game.rounds(roundId + 1n);
        expect(nextRound.rolledInAmount).to.equal(resolved.totalPool);
        sawRollover = true;
        break;
      }
    }
    expect(sawRollover).to.equal(true);
  });
});
