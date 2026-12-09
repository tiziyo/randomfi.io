// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title RandomfiGame
 * @notice Daily on-chain number arena powered by the RFI ERC-20 token on Base.
 *         Players claim free RFI from the faucet, pick a number (0-99) and a risk tier
 *         (Safe / Balanced / Wild) once per round.
 *         When a round ends, anyone can trigger permissionless resolution.
 *         Winners share the round's RFI prize pool weighted by their risk tier.
 *         If nobody wins, the entire prize pool rolls over into the next round as a jackpot!
 * @dev    Uses O(1) settlement via guessTierCounts so gas remains constant regardless of player count.
 *         _generateRandomNumber is virtual so Pyth Entropy / Chainlink VRF can be plugged in for mainnet.
 */
contract RandomfiGame is ReentrancyGuard, Ownable {
    using SafeERC20 for IERC20;

    enum Tier {
        Safe,      // ±20 circular range (41/100 chance), weight 1x
        Balanced,  // ±8  circular range (17/100 chance), weight 3x
        Wild       // ±2  circular range (5/100  chance), weight 10x
    }

    struct Round {
        uint256 startTime;
        uint256 endTime;
        uint256 totalPool;
        uint256 rolledInAmount;
        uint256 totalParticipants;
        uint256 totalWinningWeight;
        address resolver;
        uint8 winningNumber;
        bool resolved;
        bool rolledOver;
    }

    struct Entry {
        uint8 guess;
        Tier tier;
        bool claimed;
        bool exists;
    }

    uint8 public constant SAFE_TOLERANCE = 20;
    uint8 public constant BALANCED_TOLERANCE = 8;
    uint8 public constant WILD_TOLERANCE = 2;

    uint256 public constant SAFE_WEIGHT = 1;
    uint256 public constant BALANCED_WEIGHT = 3;
    uint256 public constant WILD_WEIGHT = 10;

    IERC20 public immutable rfiToken;
    uint256 public entryFee;
    uint256 public roundDuration;
    uint256 public currentRoundId;

    mapping(uint256 => Round) public rounds;
    mapping(uint256 => uint256[10]) private roundBuckets;
    mapping(uint256 => mapping(uint8 => uint256[3])) public guessTierCounts;
    mapping(uint256 => mapping(address => Entry)) public entries;

    mapping(address => uint256) public currentStreak;
    mapping(address => uint256) public bestStreak;
    mapping(address => uint256) public lastPlayedRound;
    mapping(address => uint256) public totalWins;

    event RoundStarted(uint256 indexed roundId, uint256 startTime, uint256 endTime, uint256 rolledInAmount);
    event Entered(uint256 indexed roundId, address indexed player, uint8 guess, Tier tier, uint256 amount, uint256 streak);
    event RoundResolved(
        uint256 indexed roundId,
        uint8 winningNumber,
        uint256 totalPool,
        uint256 totalWinningWeight,
        bool rolledOver,
        address indexed resolver
    );
    event RewardClaimed(uint256 indexed roundId, address indexed player, uint256 amount);
    event ConfigUpdated(uint256 entryFee, uint256 roundDuration);

    error InvalidTokenAddress();
    error InvalidGuess();
    error AlreadyEntered();
    error RoundNotEnded();
    error RoundAlreadyResolved();
    error RoundNotResolved();
    error NoEntryFound();
    error AlreadyClaimed();
    error NotAWinner();
    error InvalidConfig();

    constructor(address _rfiToken, uint256 _entryFee, uint256 _roundDuration) Ownable(msg.sender) {
        if (_rfiToken == address(0)) revert InvalidTokenAddress();
        if (_entryFee == 0 || _roundDuration < 60) revert InvalidConfig();
        rfiToken = IERC20(_rfiToken);
        entryFee = _entryFee;
        roundDuration = _roundDuration;
        _startNewRound(0);
    }

    /**
     * @notice Enter the active round with a guess (0-99) and risk tier using RFI ERC-20 tokens.
     *         Caller must approve this contract for at least `entryFee` RFI beforehand.
     *         If the current round has passed its endTime, it is automatically resolved first.
     */
    function enterRound(uint8 guess, Tier tier) external nonReentrant {
        if (guess > 99) revert InvalidGuess();

        // Auto-resolve expired round so gameplay never stalls
        if (block.timestamp >= rounds[currentRoundId].endTime && !rounds[currentRoundId].resolved) {
            _resolveRound(currentRoundId);
        }

        uint256 roundId = currentRoundId;
        if (entries[roundId][msg.sender].exists) revert AlreadyEntered();

        uint256 fee = entryFee;
        rfiToken.safeTransferFrom(msg.sender, address(this), fee);

        entries[roundId][msg.sender] = Entry({
            guess: guess,
            tier: tier,
            claimed: false,
            exists: true
        });

        Round storage r = rounds[roundId];
        r.totalPool += fee;
        r.totalParticipants += 1;

        roundBuckets[roundId][guess / 10] += 1;
        guessTierCounts[roundId][guess][uint8(tier)] += 1;

        // Update daily/round streak
        uint256 lastRound = lastPlayedRound[msg.sender];
        if (lastRound > 0 && lastRound + 1 == roundId) {
            currentStreak[msg.sender] += 1;
        } else {
            currentStreak[msg.sender] = 1;
        }
        if (currentStreak[msg.sender] > bestStreak[msg.sender]) {
            bestStreak[msg.sender] = currentStreak[msg.sender];
        }
        lastPlayedRound[msg.sender] = roundId;

        emit Entered(roundId, msg.sender, guess, tier, fee, currentStreak[msg.sender]);
    }

    /**
     * @notice Permissionless round resolution. Anyone can call this once endTime is reached.
     */
    function resolveRound(uint256 roundId) external nonReentrant {
        if (roundId == 0 || roundId > currentRoundId) revert RoundNotEnded();
        Round storage r = rounds[roundId];
        if (r.resolved) revert RoundAlreadyResolved();
        if (block.timestamp < r.endTime) revert RoundNotEnded();

        _resolveRound(roundId);
    }

    /**
     * @notice Claim RFI token reward for a resolved winning round (Pull-Payment pattern).
     */
    function claimReward(uint256 roundId) external nonReentrant {
        Round storage r = rounds[roundId];
        if (!r.resolved) revert RoundNotResolved();

        Entry storage e = entries[roundId][msg.sender];
        if (!e.exists) revert NoEntryFound();
        if (e.claimed) revert AlreadyClaimed();

        if (!_isWinningGuess(e.guess, r.winningNumber, e.tier)) revert NotAWinner();
        if (r.totalWinningWeight == 0) revert NotAWinner();

        uint256 weight = tierWeight(e.tier);
        uint256 reward = (r.totalPool * weight) / r.totalWinningWeight;

        e.claimed = true;
        totalWins[msg.sender] += 1;

        rfiToken.safeTransfer(msg.sender, reward);

        emit RewardClaimed(roundId, msg.sender, reward);
    }

    /**
     * @notice Owner can update entryFee (in RFI wei) and roundDuration for future rounds.
     *         Does not alter the currently running round's endTime.
     */
    function updateConfig(uint256 _entryFee, uint256 _roundDuration) external onlyOwner {
        if (_entryFee == 0 || _roundDuration < 60) revert InvalidConfig();
        entryFee = _entryFee;
        roundDuration = _roundDuration;
        emit ConfigUpdated(_entryFee, _roundDuration);
    }

    // ---- View Helpers ----

    function getRoundBuckets(uint256 roundId) external view returns (uint256[10] memory) {
        return roundBuckets[roundId];
    }

    function getPlayerEntry(uint256 roundId, address player) external view returns (Entry memory) {
        return entries[roundId][player];
    }

    function getCircularDistance(uint8 a, uint8 b) public pure returns (uint8) {
        uint8 diff = a >= b ? a - b : b - a;
        return diff <= 50 ? diff : 100 - diff;
    }

    function tierTolerance(Tier tier) public pure returns (uint8) {
        if (tier == Tier.Safe) return SAFE_TOLERANCE;
        if (tier == Tier.Balanced) return BALANCED_TOLERANCE;
        return WILD_TOLERANCE;
    }

    function tierWeight(Tier tier) public pure returns (uint256) {
        if (tier == Tier.Safe) return SAFE_WEIGHT;
        if (tier == Tier.Balanced) return BALANCED_WEIGHT;
        return WILD_WEIGHT;
    }

    function isWinner(uint256 roundId, address player) external view returns (bool) {
        Round storage r = rounds[roundId];
        Entry storage e = entries[roundId][player];
        if (!r.resolved || !e.exists) return false;
        return _isWinningGuess(e.guess, r.winningNumber, e.tier);
    }

    function previewReward(uint256 roundId, address player) external view returns (uint256) {
        Round storage r = rounds[roundId];
        Entry storage e = entries[roundId][player];
        if (!r.resolved || !e.exists || e.claimed || r.totalWinningWeight == 0) return 0;
        if (!_isWinningGuess(e.guess, r.winningNumber, e.tier)) return 0;
        return (r.totalPool * tierWeight(e.tier)) / r.totalWinningWeight;
    }

    // ---- Internal Logic ----

    function _isWinningGuess(uint8 guess, uint8 winningNumber, Tier tier) internal pure returns (bool) {
        return getCircularDistance(guess, winningNumber) <= tierTolerance(tier);
    }

    function _resolveRound(uint256 roundId) internal {
        Round storage r = rounds[roundId];
        uint8 winNum = _generateRandomNumber(roundId);
        r.winningNumber = winNum;
        r.resolved = true;
        r.resolver = msg.sender;

        // O(1) settlement: sum weights across the 41 numbers within ±20 circular range
        uint256 winningWeight = 0;
        for (int256 offset = -20; offset <= 20; offset++) {
            uint8 candidate = uint8(uint256((int256(uint256(winNum)) + 100 + offset) % 100));
            uint256 dist = uint256(offset < 0 ? -offset : offset);

            uint256 safeCount = guessTierCounts[roundId][candidate][uint8(Tier.Safe)];
            if (safeCount > 0) {
                winningWeight += safeCount * SAFE_WEIGHT;
            }
            if (dist <= BALANCED_TOLERANCE) {
                uint256 balancedCount = guessTierCounts[roundId][candidate][uint8(Tier.Balanced)];
                if (balancedCount > 0) {
                    winningWeight += balancedCount * BALANCED_WEIGHT;
                }
            }
            if (dist <= WILD_TOLERANCE) {
                uint256 wildCount = guessTierCounts[roundId][candidate][uint8(Tier.Wild)];
                if (wildCount > 0) {
                    winningWeight += wildCount * WILD_WEIGHT;
                }
            }
        }

        r.totalWinningWeight = winningWeight;

        uint256 rolloverAmount = 0;
        if (winningWeight == 0 && r.totalPool > 0) {
            r.rolledOver = true;
            rolloverAmount = r.totalPool;
        }

        emit RoundResolved(roundId, winNum, r.totalPool, winningWeight, r.rolledOver, msg.sender);

        if (roundId == currentRoundId) {
            _startNewRound(rolloverAmount);
        }
    }

    function _startNewRound(uint256 rolloverAmount) internal {
        currentRoundId += 1;
        uint256 start = block.timestamp;
        uint256 end = start + roundDuration;

        rounds[currentRoundId] = Round({
            startTime: start,
            endTime: end,
            totalPool: rolloverAmount,
            rolledInAmount: rolloverAmount,
            totalParticipants: 0,
            totalWinningWeight: 0,
            resolver: address(0),
            winningNumber: 0,
            resolved: false,
            rolledOver: false
        });

        emit RoundStarted(currentRoundId, start, end, rolloverAmount);
    }

    /**
     * @dev MVP pseudo-randomness using prevrandao + previous blockhash + round entropy.
     *      Override this function to integrate Pyth Entropy or Chainlink VRF for mainnet.
     */
    function _generateRandomNumber(uint256 roundId) internal view virtual returns (uint8) {
        Round storage r = rounds[roundId];
        uint256 seed = uint256(
            keccak256(
                abi.encodePacked(
                    block.prevrandao,
                    blockhash(block.number - 1),
                    block.timestamp,
                    roundId,
                    r.totalParticipants,
                    r.totalPool
                )
            )
        );
        return uint8(seed % 100);
    }
}
